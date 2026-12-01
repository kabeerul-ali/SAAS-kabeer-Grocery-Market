const mongoose = require('mongoose');
const User = require('../models/user.model');
const Shop = require('../models/shop.model');
const Product = require('../models/product.model');
const ProductCategory = require('../models/product-category.model');
const Order = require('../models/order.model');
const ShopOrder = require('../models/shop-order.model');
const Payment = require('../models/payment.model');
const Review = require('../models/review.model');
const AuditLog = require('../models/audit-log.model');
const AppError = require('../utils/app-error');

function safeRegex(value = '') {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}
function pageResult(page, limit, total) {
  return { page, limit, total, pages: Math.ceil(total / limit) };
}

async function getOverview() {
  const [shops, users, orders, shopOrders, payments, products, reviews] = await Promise.all([
    Shop.aggregate([{ $group: { _id: null, total: { $sum: 1 }, active: { $sum: { $cond: [{ $and: [{ $eq: ['$registrationStatus', 'active'] }, { $eq: ['$isActive', true] }] }, 1, 0] } }, pending: { $sum: { $cond: [{ $eq: ['$registrationStatus', 'pending_approval'] }, 1, 0] } }, disabled: { $sum: { $cond: [{ $in: ['$registrationStatus', ['disabled', 'suspended']] }, 1, 0] } } } }]),
    User.aggregate([{ $group: { _id: '$role', total: { $sum: 1 }, active: { $sum: { $cond: ['$isActive', 1, 0] } } } }]),
    Order.aggregate([{ $group: { _id: null, total: { $sum: 1 }, cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } } } }]),
    ShopOrder.aggregate([{ $group: { _id: null, delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } }, cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } } } }]),
    Payment.aggregate([{ $match: { status: 'captured', 'metadata.seed': { $ne: true } } }, { $group: { _id: '$type', totalPaise: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Product.countDocuments(),
    Review.countDocuments({ status: 'visible' }),
  ]);
  const paymentMap = Object.fromEntries(payments.map((item) => [item._id, item]));
  const userMap = Object.fromEntries(users.map((item) => [item._id, item]));
  const shop = shops[0] || { total: 0, active: 0, pending: 0, disabled: 0 };
  const order = orders[0] || { total: 0, cancelled: 0 };
  const shopOrder = shopOrders[0] || { delivered: 0, cancelled: 0 };
  const registration = paymentMap.shop_registration || { totalPaise: 0, count: 0 };
  const quota = paymentMap.quota_reset || { totalPaise: 0, count: 0 };
  return {
    revenue: { totalPaise: registration.totalPaise + quota.totalPaise, registrationPaise: registration.totalPaise, quotaResetPaise: quota.totalPaise },
    payments: { registrationCount: registration.count, quotaResetCount: quota.count },
    shops: shop,
    customers: userMap.customer || { total: 0, active: 0 },
    owners: userMap.shop_owner || { total: 0, active: 0 },
    orders: { total: order.total, deliveredShopOrders: shopOrder.delivered, cancelled: order.cancelled },
    products,
    visibleReviews: reviews,
  };
}

async function listUsers({ role, search, status, page, limit }) {
  const filter = { role };
  if (status !== 'all') filter.isActive = status === 'active';
  if (search) {
    const regex = safeRegex(search);
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).select('name email phone role isActive createdAt updatedAt').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const ownerIds = users.filter((item) => item.role === 'shop_owner').map((item) => item._id);
  const shops = ownerIds.length ? await Shop.find({ owner: { $in: ownerIds } }).select('owner name registrationStatus isActive quotaBlocked').lean() : [];
  const shopMap = new Map(shops.map((item) => [String(item.owner), item]));
  return { users: users.map((item) => ({ id: String(item._id), name: item.name, email: item.email, phone: item.phone || null, role: item.role, isActive: item.isActive, createdAt: item.createdAt, shop: shopMap.get(String(item._id)) || null })), pagination: pageResult(page, limit, total) };
}

async function setUserStatus({ userId, isActive, actorId, ipAddress }) {
  if (String(userId) === String(actorId)) throw new AppError('You cannot deactivate your own administrator account.', 409);
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const user = await User.findOne({ _id: userId, role: { $in: ['customer', 'shop_owner', 'delivery_boy'] } }).select('+tokenVersion').session(session);
      if (!user) throw new AppError('Account not found or role cannot be managed here.', 404);
      if (user.isActive === isActive) { result = user.toSafeObject(); return; }
      user.isActive = isActive;
      user.tokenVersion += 1;
      if (user.role === 'delivery_boy') {
        user.deliveryAvailability = 'offline';
        user.location = undefined;
        user.lastLocationAt = null;
      }
      await user.save({ session });
      let shop = null;
      if (user.role === 'shop_owner') {
        shop = await Shop.findOne({ owner: user._id }).session(session);
        if (shop) {
          if (!isActive) {
            shop.registrationStatus = 'disabled'; shop.isActive = false; shop.isAcceptingOrders = false;
          }
          await shop.save({ session });
        }
      }
      await AuditLog.create([{ actor: actorId, action: isActive ? 'admin.user.activated' : 'admin.user.deactivated', resourceType: 'User', resourceId: user._id, details: { role: user.role, email: user.email, shopId: shop?._id || null }, ipAddress }], { session });
      result = { ...user.toSafeObject(), shopStatus: shop?.registrationStatus || null };
    });
  } finally { await session.endSession(); }
  return result;
}

async function listProducts({ search, status, page, limit }) {
  const filter = {};
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  if (search) {
    const regex = safeRegex(search);
    filter.$or = [{ name: regex }, { description: regex }];
  }
  const [items, total] = await Promise.all([
    Product.find(filter).populate('shop', 'name registrationStatus isActive').populate('category', 'name').populate('owner', 'name email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  return { products: items.map((item) => ({ id: String(item._id), name: item.name, description: item.description, image: item.image, price: item.pricePaise / 100, stockQuantity: item.stockQuantity, unit: item.unit, isAvailable: item.isAvailable, isActive: item.isActive, shop: item.shop, category: item.category, owner: item.owner, createdAt: item.createdAt })), pagination: pageResult(page, limit, total) };
}

async function setProductStatus({ productId, isActive, actorId, ipAddress }) {
  const product = await Product.findById(productId);
  if (!product) throw new AppError('Product not found.', 404);
  if (isActive) {
    const [shop, category] = await Promise.all([
      Shop.findOne({ _id: product.shop, registrationStatus: 'active', isActive: true }),
      ProductCategory.findOne({ _id: product.category, isActive: true }),
    ]);
    if (!shop || !category) throw new AppError('Product cannot be restored until its shop and category are active.', 409);
  }
  const before = { isActive: product.isActive, isAvailable: product.isAvailable };
  product.isActive = isActive;
  await product.save();
  try {
    await AuditLog.create({ actor: actorId, action: isActive ? 'admin.product.activated' : 'admin.product.deactivated', resourceType: 'Product', resourceId: product._id, details: { before, after: { isActive: product.isActive, isAvailable: product.isAvailable }, name: product.name }, ipAddress });
  } catch (error) {
    product.isActive = before.isActive; product.isAvailable = before.isAvailable; await product.save().catch(() => {}); throw error;
  }
  return { id: String(product._id), isActive: product.isActive, isAvailable: product.isAvailable };
}

async function listPayments({ type, status, page, limit }) {
  const filter = { 'metadata.seed': { $ne: true } };
  if (type !== 'all') filter.type = type;
  if (status !== 'all') filter.status = status;
  const [payments, total] = await Promise.all([
    Payment.find(filter).populate('shop', 'name ownerName ownerEmail').populate('shopRegistration', 'ownerEmail shopName').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Payment.countDocuments(filter),
  ]);
  return { payments: payments.map((item) => ({ id: String(item._id), type: item.type, status: item.status, amountPaise: item.amount, currency: item.currency, providerOrderId: item.providerOrderId, providerPaymentId: item.providerPaymentId || null, shop: item.shop || null, registration: item.shopRegistration || null, createdAt: item.createdAt, capturedAt: item.capturedAt || null })), pagination: pageResult(page, limit, total) };
}

async function listAuditLogs({ action, resourceType, page, limit }) {
  const filter = {};
  if (action) filter.action = safeRegex(action);
  if (resourceType !== 'all') filter.resourceType = resourceType;
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).populate('actor', 'name email role').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return { logs: logs.map((item) => ({ id: String(item._id), actor: item.actor, action: item.action, resourceType: item.resourceType, resourceId: String(item.resourceId), details: item.details, ipAddress: item.ipAddress, createdAt: item.createdAt })), pagination: pageResult(page, limit, total) };
}

async function getReports({ days }) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const [paymentSeries, orderSeries] = await Promise.all([
    Payment.aggregate([{ $match: { status: 'captured', 'metadata.seed': { $ne: true }, capturedAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$capturedAt' } }, totalPaise: { $sum: '$amount' }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Order.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, orders: { $sum: 1 }, totalPaise: { $sum: '$totalPaise' } } }, { $sort: { _id: 1 } }]),
  ]);
  return { days, payments: paymentSeries.map((item) => ({ date: item._id, totalPaise: item.totalPaise, count: item.count })), orders: orderSeries.map((item) => ({ date: item._id, orders: item.orders, totalPaise: item.totalPaise })) };
}

function getPlatformSettings() {
  const number = (key, fallback) => {
    const value = Number(process.env[key]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  return {
    editable: false,
    source: 'environment',
    settings: {
      registrationFeeRupees: number('SHOP_REGISTRATION_FEE', 2000),
      initialOrderQuotaRupees: number('SHOP_ORDER_QUOTA', 10000),
      quotaResetPercent: number('SHOP_QUOTA_RESET_PERCENT', 2),
      shopSearchRadiusKm: number('SHOP_SEARCH_RADIUS_KM', 5),
      deliveryMatchRadiusKm: number('DELIVERY_MATCH_RADIUS_KM', 5),
    },
    note: 'These values are currently controlled by backend environment configuration. Changes require a server restart; database-backed audited settings are not enabled yet.',
  };
}

async function setShopStatus({ shopId, status, actorId, ipAddress }) {
  const allowed = ['active', 'disabled', 'suspended'];
  if (!allowed.includes(status)) throw new AppError('Unsupported shop status.', 400);
  const shop = await Shop.findById(shopId);
  if (!shop) throw new AppError('Shop not found.', 404);
  if (status === 'active') {
    const owner = await User.findById(shop.owner).select('isActive');
    if (!owner?.isActive) throw new AppError('Reactivate the shop owner account before enabling this shop.', 409);
  }
  if (shop.registrationStatus === 'pending_approval' || shop.registrationStatus === 'rejected') {
    throw new AppError('Pending or rejected registrations must use the approval workflow.', 409);
  }
  const before = { registrationStatus: shop.registrationStatus, isActive: shop.isActive, isAcceptingOrders: shop.isAcceptingOrders };
  shop.registrationStatus = status;
  shop.isActive = status === 'active';
  shop.isAcceptingOrders = status === 'active' && !shop.quotaBlocked;
  await shop.save();
  try {
    await AuditLog.create({ actor: actorId, action: 'admin.shop.status_changed', resourceType: 'Shop', resourceId: shop._id, details: { before, after: { registrationStatus: shop.registrationStatus, isActive: shop.isActive, isAcceptingOrders: shop.isAcceptingOrders } }, ipAddress });
  } catch (error) {
    Object.assign(shop, before); await shop.save().catch(() => {}); throw error;
  }
  return { id: String(shop._id), name: shop.name, registrationStatus: shop.registrationStatus, isActive: shop.isActive, isAcceptingOrders: shop.isAcceptingOrders };
}

module.exports = { getOverview, listUsers, setUserStatus, listProducts, setProductStatus, listPayments, listAuditLogs, getReports, getPlatformSettings, setShopStatus };
