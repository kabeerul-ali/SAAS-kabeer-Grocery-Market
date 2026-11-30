const Shop = require('../models/shop.model');
const Product = require('../models/product.model');
const ShopOrder = require('../models/shop-order.model');
const { uploadShopImage, deleteShopImage } = require('../config/cloudinary');
const AppError = require('../utils/app-error');

function presentShop(shop) {
  return {
    id: String(shop._id), name: shop.name, address: shop.address,
    location: shop.location, ownerName: shop.ownerName, ownerEmail: shop.ownerEmail,
    ownerPhone: shop.ownerPhone, gstNumber: shop.gstNumber || '',
    image: shop.image || null, registrationStatus: shop.registrationStatus,
    isActive: shop.isActive, isAcceptingOrders: shop.isAcceptingOrders,
    quotaBlocked: shop.quotaBlocked, createdAt: shop.createdAt,
  };
}

async function findOwnerShop(ownerId) {
  const shop = await Shop.findOne({ owner: ownerId });
  if (!shop) throw new AppError('No shop is linked to this owner account.', 404);
  return shop;
}

async function getOwnerDashboard(ownerId) {
  const shop = await findOwnerShop(ownerId);
  const [productStats, orderStats] = await Promise.all([
    Product.aggregate([
      { $match: { shop: shop._id } },
      { $group: {
        _id: null, total: { $sum: 1 },
        active: { $sum: { $cond: ['$isActive', 1, 0] } },
        available: { $sum: { $cond: [{ $and: ['$isActive', '$isAvailable', { $gt: ['$stockQuantity', 0] }] }, 1, 0] } },
        outOfStock: { $sum: { $cond: [{ $lte: ['$stockQuantity', 0] }, 1, 0] } },
        lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$stockQuantity', 0] }, { $lte: ['$stockQuantity', 5] }, '$isActive'] }, 1, 0] } },
      } },
    ]),
    ShopOrder.aggregate([
      { $match: { shop: shop._id, owner: shop.owner } },
      { $group: {
        _id: null, total: { $sum: 1 },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
        confirmed: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
        shipped: { $sum: { $cond: [{ $eq: ['$status', 'shipped'] }, 1, 0] } },
        delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        deliveredSalesPaise: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$subtotalPaise', 0] } },
        pendingCodPaise: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'delivered'] }, { $ne: ['$paymentStatus', 'collected'] }] }, '$subtotalPaise', 0] } },
      } },
    ]),
  ]);
  return {
    shop: presentShop(shop),
    products: productStats[0] || { total: 0, active: 0, available: 0, outOfStock: 0, lowStock: 0 },
    orders: orderStats[0] || { total: 0, pending: 0, confirmed: 0, shipped: 0, delivered: 0, cancelled: 0, deliveredSalesPaise: 0, pendingCodPaise: 0 },
  };
}

async function getOwnerAnalytics(ownerId, days = 30) {
  const shop = await findOwnerShop(ownerId);
  const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await ShopOrder.aggregate([
    { $match: { shop: shop._id, owner: shop.owner, createdAt: { $gte: start } } },
    { $group: {
      _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } },
      orders: { $sum: 1 },
      deliveredOrders: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
      cancelledOrders: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
      deliveredSalesPaise: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$subtotalPaise', 0] } },
      codCollectedPaise: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'delivered'] }, { $eq: ['$paymentStatus', 'collected'] }] }, '$subtotalPaise', 0] } },
      codPendingPaise: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'delivered'] }, { $ne: ['$paymentStatus', 'collected'] }] }, '$subtotalPaise', 0] } },
    } },
    { $sort: { _id: 1 } },
  ]);
  const totals = rows.reduce((acc, row) => ({
    orders: acc.orders + row.orders,
    deliveredOrders: acc.deliveredOrders + row.deliveredOrders,
    cancelledOrders: acc.cancelledOrders + row.cancelledOrders,
    deliveredSalesPaise: acc.deliveredSalesPaise + row.deliveredSalesPaise,
    codCollectedPaise: acc.codCollectedPaise + row.codCollectedPaise,
    codPendingPaise: acc.codPendingPaise + row.codPendingPaise,
  }), { orders: 0, deliveredOrders: 0, cancelledOrders: 0, deliveredSalesPaise: 0, codCollectedPaise: 0, codPendingPaise: 0 });
  return {
    days, totals: {
      ...totals,
      deliveredSales: totals.deliveredSalesPaise / 100,
      codCollected: totals.codCollectedPaise / 100,
      codPending: totals.codPendingPaise / 100,
    },
    daily: rows.map((row) => ({
      date: row._id, orders: row.orders, deliveredOrders: row.deliveredOrders,
      cancelledOrders: row.cancelledOrders, deliveredSales: row.deliveredSalesPaise / 100,
      codCollected: row.codCollectedPaise / 100, codPending: row.codPendingPaise / 100,
    })),
  };
}

async function updateOwnerShop(ownerId, input, file) {
  const shop = await findOwnerShop(ownerId);
  if (shop.registrationStatus !== 'active' || !shop.isActive) {
    throw new AppError('Shop profile cannot be changed while the shop is not active.', 403);
  }
  const updates = {};
  for (const key of ['name', 'address', 'ownerName', 'ownerPhone', 'gstNumber']) {
    if (input[key] !== undefined) updates[key] = input[key] || null;
  }
  if (input.latitude !== undefined || input.longitude !== undefined) {
    const latitude = input.latitude === undefined ? shop.location.coordinates[1] : Number(input.latitude);
    const longitude = input.longitude === undefined ? shop.location.coordinates[0] : Number(input.longitude);
    updates.location = { type: 'Point', coordinates: [longitude, latitude] };
  }
  let uploaded = null;
  if (file) uploaded = await uploadShopImage(file);
  const oldPublicId = shop.image?.publicId;
  Object.assign(shop, updates);
  if (uploaded) shop.image = uploaded;
  try {
    await shop.save();
  } catch (error) {
    if (uploaded?.publicId) await deleteShopImage(uploaded.publicId).catch(() => {});
    throw error;
  }
  if (uploaded && oldPublicId) await deleteShopImage(oldPublicId).catch((error) => console.error('Old shop image cleanup failed:', error.message));
  return presentShop(shop);
}

async function updateOrderAcceptance(ownerId, isAcceptingOrders) {
  const shop = await findOwnerShop(ownerId);
  if (shop.registrationStatus !== 'active' || !shop.isActive) {
    throw new AppError('Only an approved active shop can change order acceptance.', 403);
  }
  if (isAcceptingOrders && shop.quotaBlocked) {
    throw new AppError('Quota is exhausted. Complete an eligible paid quota reset before accepting orders.', 409);
  }
  shop.isAcceptingOrders = isAcceptingOrders;
  await shop.save();
  return presentShop(shop);
}

module.exports = { getOwnerDashboard, getOwnerAnalytics, updateOwnerShop, updateOrderAcceptance };
