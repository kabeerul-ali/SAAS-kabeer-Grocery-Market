const mongoose = require('mongoose');
const Review = require('../models/review.model');
const ShopOrder = require('../models/shop-order.model');
const Product = require('../models/product.model');
const Shop = require('../models/shop.model');
const AuditLog = require('../models/audit-log.model');
const AppError = require('../utils/app-error');

function reviewView(review) {
  const value = review.toObject ? review.toObject() : review;
  return {
    id: String(value._id),
    shopOrderId: String(value.shopOrder?._id || value.shopOrder),
    productId: value.product ? String(value.product._id || value.product) : null,
    shopId: String(value.shop?._id || value.shop),
    type: value.type,
    rating: value.rating,
    text: value.text,
    status: value.status,
    verifiedPurchase: value.verifiedPurchase,
    customerName: value.customer?.name || 'Customer',
    productName: value.product?.name || undefined,
    shopName: value.shop?.name || undefined,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    moderationReason: value.moderationReason || '',
  };
}

async function createReview(customerId, data) {
  const shopOrder = await ShopOrder.findOne({
    _id: data.shopOrderId, customer: customerId, status: 'delivered',
  }).select('_id shop customer items');
  if (!shopOrder) throw new AppError('A delivered order belonging to your account is required to leave a review.', 403);

  let productId = null;
  if (data.type === 'product') {
    const purchased = shopOrder.items.some((item) => String(item.product) === data.productId);
    if (!purchased) throw new AppError('You can only review a product included in this delivered shop order.', 403);
    productId = data.productId;
  }

  const targetFilter = {
    customer: customerId, shopOrder: shopOrder._id, type: data.type,
    ...(data.type === 'product' ? { product: productId } : { shop: shopOrder.shop }),
  };
  const previousReview = await Review.findOne(targetFilter);
  if (previousReview) {
    if (previousReview.status !== 'removed') {
      throw new AppError('You have already reviewed this purchase. Edit your existing review instead.', 409);
    }
    if (previousReview.moderatedBy) {
      throw new AppError('This review was removed by an administrator and cannot be republished.', 403);
    }
    previousReview.rating = data.rating;
    previousReview.text = data.text;
    previousReview.status = 'visible';
    previousReview.moderatedBy = null;
    previousReview.moderatedAt = null;
    previousReview.moderationReason = '';
    await previousReview.save();
    return Review.findById(previousReview._id).populate('customer', 'name').populate('product', 'name').populate('shop', 'name').lean().then(reviewView);
  }

  try {
    const review = await Review.create({
      customer: customerId, shopOrder: shopOrder._id, shop: shopOrder.shop,
      product: productId, type: data.type, rating: data.rating, text: data.text,
      verifiedPurchase: true, status: 'visible',
    });
    return Review.findById(review._id).populate('customer', 'name').populate('product', 'name').populate('shop', 'name').lean().then(reviewView);
  } catch (error) {
    if (error.code === 11000) throw new AppError('You have already reviewed this purchase. Edit your existing review instead.', 409);
    throw error;
  }
}

async function updateReview(customerId, reviewId, data) {
  const review = await Review.findOne({ _id: reviewId, customer: customerId, status: { $ne: 'removed' } });
  if (!review) throw new AppError('Review not found.', 404);
  if (data.rating !== undefined) review.rating = data.rating;
  if (data.text !== undefined) review.text = data.text;
  await review.save();
  return Review.findById(review._id).populate('customer', 'name').populate('product', 'name').populate('shop', 'name').lean().then(reviewView);
}

async function removeReview(customerId, reviewId) {
  const review = await Review.findOneAndUpdate(
    { _id: reviewId, customer: customerId, status: { $ne: 'removed' } },
    { $set: { status: 'removed' } },
    { new: true },
  );
  if (!review) throw new AppError('Review not found.', 404);
  return { id: String(review._id), status: review.status };
}

async function publicReviews(filter, page, limit) {
  const aggregateFilter = { ...filter, status: 'visible' };
  if (aggregateFilter.product) aggregateFilter.product = new mongoose.Types.ObjectId(aggregateFilter.product);
  if (aggregateFilter.shop) aggregateFilter.shop = new mongoose.Types.ObjectId(aggregateFilter.shop);
  const [reviews, total, aggregate] = await Promise.all([
    Review.find({ ...filter, status: 'visible' })
      .populate('customer', 'name').populate('product', 'name').populate('shop', 'name')
      .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Review.countDocuments({ ...filter, status: 'visible' }),
    Review.aggregate([
      { $match: aggregateFilter },
      { $group: { _id: null, averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
    ]),
  ]);
  const summary = aggregate[0] || { averageRating: 0, reviewCount: 0 };
  return {
    reviews: reviews.map(reviewView),
    summary: { averageRating: Math.round(summary.averageRating * 10) / 10, reviewCount: summary.reviewCount },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

async function listProductReviews(productId, page, limit) {
  const product = await Product.findOne({ _id: productId, isActive: true }).select('_id');
  if (!product) throw new AppError('Product not found.', 404);
  return publicReviews({ type: 'product', product: productId }, page, limit);
}

async function listShopReviews(shopId, page, limit) {
  const shop = await Shop.findOne({ _id: shopId, registrationStatus: 'active', isActive: true }).select('_id');
  if (!shop) throw new AppError('Shop not found.', 404);
  return publicReviews({ type: 'shop', shop: shopId }, page, limit);
}

async function listMyReviews(customerId) {
  const reviews = await Review.find({ customer: customerId, status: { $ne: 'removed' } })
    .populate('product', 'name').populate('shop', 'name')
    .sort({ updatedAt: -1 }).limit(100).lean();
  return reviews.map(reviewView);
}

async function listAdminReviews(query) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.type) filter.type = query.type;
  const [reviews, total] = await Promise.all([
    Review.find(filter).populate('customer', 'name email').populate('product', 'name')
      .populate('shop', 'name').populate('shopOrder', 'order status')
      .sort({ createdAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    Review.countDocuments(filter),
  ]);
  return { reviews: reviews.map((item) => ({ ...reviewView(item), customerEmail: item.customer?.email || '' })), pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } };
}

async function moderateReview(actorId, reviewId, data, ipAddress) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const review = await Review.findById(reviewId).session(session);
      if (!review) throw new AppError('Review not found.', 404);
      const before = review.status;
      review.status = data.status;
      review.moderatedBy = actorId;
      review.moderatedAt = new Date();
      review.moderationReason = data.reason || '';
      await review.save({ session });
      await AuditLog.create([{
        actor: actorId, action: 'review.moderated', resourceType: 'Review',
        resourceId: review._id, details: { before, after: review.status, reason: review.moderationReason },
        ipAddress,
      }], { session });
      result = { id: String(review._id), status: review.status };
    });
  } finally {
    await session.endSession();
  }
  return result;
}

module.exports = {
  createReview, updateReview, removeReview, listProductReviews, listShopReviews,
  listMyReviews, listAdminReviews, moderateReview,
};
