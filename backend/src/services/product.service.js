const mongoose = require('mongoose');
const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const Product = require('../models/product.model');
const ProductCategory = require('../models/product-category.model');
const InventoryMovement = require('../models/inventory-movement.model');
const Shop = require('../models/shop.model');
const AuditLog = require('../models/audit-log.model');
const Review = require('../models/review.model');
const AppError = require('../utils/app-error');
const { uploadProductImage, deleteProductImage } = require('../config/cloudinary');

async function getOwnerShop(ownerId) {
  const shop = await Shop.findOne({ owner: ownerId }).select('_id name registrationStatus isActive isAcceptingOrders');
  if (!shop || shop.registrationStatus !== 'active' || !shop.isActive) {
    throw new AppError('An approved, active shop is required to manage products.', 403);
  }
  return shop;
}

async function requireActiveCategory(categoryId) {
  const category = await ProductCategory.findOne({ _id: categoryId, isActive: true }).select('_id');
  if (!category) throw new AppError('Select an active product category.', 400);
  return category;
}

async function createProduct(ownerId, data, file) {
  if (!file) throw new AppError('A product image is required.', 400);
  const shop = await getOwnerShop(ownerId);
  const category = await requireActiveCategory(data.categoryId);
  const image = await uploadProductImage(file);
  let product;
  try {
    product = await Product.create({
      shop: shop._id, owner: ownerId, name: data.name, description: data.description,
      category: category._id, image, pricePaise: Math.round(data.price * 100),
      stockQuantity: data.stockQuantity, unit: data.unit, customUnit: data.customUnit,
      isAvailable: data.stockQuantity > 0,
    });
    if (data.stockQuantity > 0) {
      await InventoryMovement.create({
        product: product._id, shop: shop._id, owner: ownerId, type: 'opening_stock',
        quantityChange: data.stockQuantity, quantityBefore: 0, quantityAfter: data.stockQuantity,
        reason: 'Initial product stock', actor: ownerId,
      });
    }
  } catch (error) {
    if (product) await Product.deleteOne({ _id: product._id });
    await deleteProductImage(image.publicId).catch(() => {});
    throw error;
  }
  const [ratedProduct] = await attachRatingSummaries([product.toObject()]);
  return productView(ratedProduct);
}

async function updateProduct(ownerId, productId, data, file) {
  const shop = await getOwnerShop(ownerId);
  const product = await Product.findOne({ _id: productId, shop: shop._id, owner: ownerId, isActive: true });
  if (!product) throw new AppError('Product not found.', 404);
  if (data.categoryId) await requireActiveCategory(data.categoryId);
  if (data.unit === 'other' && !(data.customUnit || product.customUnit)) throw new AppError('Enter the custom product unit.', 400);
  const previousImage = product.image?.publicId;
  let uploadedImage;
  if (file) uploadedImage = await uploadProductImage(file);

  if (data.name !== undefined) product.name = data.name;
  if (data.description !== undefined) product.description = data.description;
  if (data.categoryId !== undefined) product.category = data.categoryId;
  if (data.price !== undefined) product.pricePaise = Math.round(data.price * 100);
  if (data.unit !== undefined) product.unit = data.unit;
  if (data.customUnit !== undefined) product.customUnit = data.customUnit;
  if (data.isAvailable !== undefined) product.isAvailable = data.isAvailable && product.stockQuantity > 0;
  if (uploadedImage) product.image = uploadedImage;
  try {
    await product.save();
  } catch (error) {
    if (uploadedImage) await deleteProductImage(uploadedImage.publicId).catch(() => {});
    throw error;
  }
  if (uploadedImage && previousImage) deleteProductImage(previousImage).catch((error) => console.error('Old product image cleanup failed:', error.message));
  return productView(product);
}

async function adjustInventory(ownerId, productId, { adjustment, reason }) {
  const shop = await getOwnerShop(ownerId);
  const filter = { _id: productId, shop: shop._id, owner: ownerId, isActive: true };
  const product = await Product.findOne(filter).select('stockQuantity isAvailable');
  if (!product) throw new AppError('Product not found.', 404);
  const before = product.stockQuantity;
  if (adjustment < 0 && before < Math.abs(adjustment)) {
    throw new AppError('Insufficient stock for this adjustment.', 409);
  }
  if (before + adjustment > 1000000) throw new AppError('Stock quantity exceeds the supported limit.', 400);
  const updated = await Product.findOneAndUpdate({
    ...filter,
    stockQuantity: before,
  }, {
    $inc: { stockQuantity: adjustment },
    $set: { isAvailable: before + adjustment > 0 && (product.isAvailable || before === 0) },
  }, { new: true, runValidators: true }).select('stockQuantity isAvailable name');
  if (!updated) throw new AppError('Inventory changed in another request or stock is insufficient. Refresh and try again.', 409);
  try {
    await InventoryMovement.create({
      product: productId, shop: shop._id, owner: ownerId,
      type: adjustment > 0 ? 'restock' : 'adjustment',
      quantityChange: adjustment, quantityBefore: before,
      quantityAfter: updated.stockQuantity, reason, actor: ownerId,
    });
  } catch (error) {
    await Product.updateOne({ ...filter, stockQuantity: updated.stockQuantity }, {
      $inc: { stockQuantity: -adjustment },
      $set: { isAvailable: product.isAvailable },
    });
    throw error;
  }
  return { productId, stockQuantity: updated.stockQuantity, isAvailable: updated.isAvailable };
}

async function deactivateProduct(ownerId, productId) {
  const shop = await getOwnerShop(ownerId);
  const product = await Product.findOneAndUpdate(
    { _id: productId, shop: shop._id, owner: ownerId, isActive: true },
    { $set: { isActive: false, isAvailable: false } },
    { new: true },
  );
  if (!product) throw new AppError('Product not found.', 404);
  return { productId: product._id, isActive: false };
}

async function listOwnerProducts(ownerId, { search = '', page = 1, limit = 20 }) {
  const shop = await getOwnerShop(ownerId);
  const filter = { shop: shop._id, owner: ownerId, isActive: true };
  if (search) filter.$text = { $search: search };
  const [products, total] = await Promise.all([
    Product.find(filter).populate('category', 'name slug').sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  return { products: products.map(productView), pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

async function attachRatingSummaries(products) {
  if (!products.length) return products;
  const productIds = products.map((item) => item._id);
  const shopIds = [...new Set(products.map((item) => String(item.shop?._id || item.shop)))].map((id) => new mongoose.Types.ObjectId(id));
  const [productRatings, shopRatings] = await Promise.all([
    Review.aggregate([
      { $match: { type: 'product', status: 'visible', product: { $in: productIds } } },
      { $group: { _id: '$product', averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
    ]),
    Review.aggregate([
      { $match: { type: 'shop', status: 'visible', shop: { $in: shopIds } } },
      { $group: { _id: '$shop', averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
    ]),
  ]);
  const productMap = new Map(productRatings.map((item) => [String(item._id), item]));
  const shopMap = new Map(shopRatings.map((item) => [String(item._id), item]));
  return products.map((item) => {
    const productRating = productMap.get(String(item._id));
    const shopId = String(item.shop?._id || item.shop);
    const shopRating = shopMap.get(shopId);
    const summary = (value) => ({
      averageRating: value ? Math.round(value.averageRating * 10) / 10 : 0,
      reviewCount: value?.reviewCount || 0,
    });
    return { ...item, ratingSummary: summary(productRating), shopRatingSummary: summary(shopRating) };
  });
}

async function listPublicProducts(query) {
  const eligibleShopFilter = {
    registrationStatus: 'active', isActive: true, isAcceptingOrders: true,
  };
  let eligibleShopIds;
  if (Number.isFinite(query.lat) && Number.isFinite(query.lng)) {
    const configuredRadius = Number(process.env.SHOP_SEARCH_RADIUS_KM);
    const radiusKm = Number.isFinite(configuredRadius) && configuredRadius > 0
      ? Math.min(configuredRadius, 50) : 5;
    const nearbyShops = await Shop.aggregate([{
      $geoNear: {
        near: { type: 'Point', coordinates: [query.lng, query.lat] },
        distanceField: 'distanceMeters',
        maxDistance: radiusKm * 1000,
        spherical: true,
        query: eligibleShopFilter,
      },
    }, { $project: { _id: 1 } }]);
    eligibleShopIds = nearbyShops.map((shop) => shop._id);
  } else {
    eligibleShopIds = await Shop.find(eligibleShopFilter).distinct('_id');
  }
  const filter = {
    isActive: true, isAvailable: true, stockQuantity: { $gt: 0 },
    shop: { $in: eligibleShopIds },
  };
  if (query.category) filter.category = query.category;
  if (query.shop) filter.shop = query.shop;
  if (query.search) filter.$text = { $search: query.search };
  const sort = { newest: { createdAt: -1 }, price_asc: { pricePaise: 1 }, price_desc: { pricePaise: -1 }, name: { name: 1 } }[query.sort];
  const [products, total] = await Promise.all([
    Product.find(filter).populate('category', 'name slug').populate('shop', 'name').sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    Product.countDocuments(filter),
  ]);
  const ratedProducts = await attachRatingSummaries(products);
  return { products: ratedProducts.map(productView), pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } };
}

async function getPublicProduct(productId) {
  const product = await Product.findOne({
    _id: productId, isActive: true, isAvailable: true, stockQuantity: { $gt: 0 },
  }).populate('category', 'name slug').populate('shop', 'name registrationStatus isActive isAcceptingOrders');
  if (!product || product.shop?.registrationStatus !== 'active' || !product.shop.isActive || !product.shop.isAcceptingOrders) {
    throw new AppError('Product is not available.', 404);
  }
  return productView(product);
}

async function listCategories() {
  return ProductCategory.find({ isActive: true }).select('name slug description').sort({ name: 1 }).lean();
}

async function listAllCategories() {
  return ProductCategory.find().select('name slug description isActive createdAt').sort({ name: 1 }).lean();
}

async function listInventory(ownerId, productId) {
  const shop = await getOwnerShop(ownerId);
  const product = await Product.findOne({ _id: productId, shop: shop._id, owner: ownerId }).select('_id');
  if (!product) throw new AppError('Product not found.', 404);
  return InventoryMovement.find({ product: productId, shop: shop._id }).sort({ createdAt: -1 }).limit(100).lean();
}

async function createCategory(data, actorId, ipAddress) {
  const name = data.name.trim();
  try {
    const category = await ProductCategory.create({ name, slug: slugify(name), description: data.description });
    try {
      await AuditLog.create({
        actor: actorId, action: 'product_category.created', resourceType: 'ProductCategory',
        resourceId: category._id, details: { name: category.name }, ipAddress,
      });
    } catch (error) {
      await ProductCategory.deleteOne({ _id: category._id });
      throw error;
    }
    return category;
  } catch (error) {
    if (error.code === 11000) throw new AppError('A category with this name already exists.', 409);
    throw error;
  }
}

async function updateCategory(categoryId, data, actorId, ipAddress) {
  const category = await ProductCategory.findById(categoryId);
  if (!category) throw new AppError('Category not found.', 404);
  const before = { name: category.name, slug: category.slug, description: category.description, isActive: category.isActive };
  if (data.name !== undefined) {
    category.name = data.name;
    category.slug = slugify(data.name);
  }
  if (data.description !== undefined) category.description = data.description;
  if (data.isActive !== undefined) category.isActive = data.isActive;
  try {
    await category.save();
    await AuditLog.create({
      actor: actorId, action: 'product_category.updated', resourceType: 'ProductCategory',
      resourceId: category._id, details: { before, after: { name: category.name, description: category.description, isActive: category.isActive } }, ipAddress,
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError('A category with this name already exists.', 409);
    Object.assign(category, before);
    await category.save().catch(() => {});
    throw error;
  }
  return category;
}

function productView(product) {
  const item = product.toObject ? product.toObject() : product;
  return {
    id: String(item._id),
    shopId: String(item.shop?._id || item.shop),
    shopName: item.shop?.name || undefined,
    name: item.name,
    description: item.description,
    category: item.category,
    image: item.image,
    price: item.pricePaise / 100,
    stockQuantity: item.stockQuantity,
    unit: item.unit,
    customUnit: item.customUnit,
    isAvailable: item.isAvailable && item.stockQuantity > 0,
    isActive: item.isActive,
    ratingSummary: item.ratingSummary || { averageRating: 0, reviewCount: 0 },
    shopRatingSummary: item.shopRatingSummary || { averageRating: 0, reviewCount: 0 },
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

module.exports = {
  createProduct, updateProduct, adjustInventory, deactivateProduct,
  listOwnerProducts, listPublicProducts, getPublicProduct, listCategories, listAllCategories,
  listInventory, createCategory, updateCategory,
};
