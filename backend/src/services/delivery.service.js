const crypto = require('node:crypto');
const mongoose = require('mongoose');
const User = require('../models/user.model');
const ShopOrder = require('../models/shop-order.model');
const AuditLog = require('../models/audit-log.model');
const AppError = require('../utils/app-error');
const { generateDeliveryOtp, hashDeliveryOtp, verifyDeliveryOtp } = require('../utils/delivery-otp');
const { sendTransactionalEmail } = require('./email.service');
const notificationService = require('./notification.service');
const { syncParent } = require('./order-management.service');

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 24 * 60 * 60 * 1000;

function indiaDayStart(now = new Date()) {
  const india = new Date(now.getTime() + 330 * 60 * 1000);
  return new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth(), india.getUTCDate()) - 330 * 60 * 1000);
}

function safeRegex(value = '') {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

async function createDeliveryBoy({ name, email, phone, actorId, ipAddress }) {
  const temporaryPassword = crypto.randomBytes(32).toString('hex');
  const session = await mongoose.startSession();
  let user;
  try {
    await session.withTransaction(async () => {
      const existing = await User.findOne({ email }).session(session).select('_id');
      if (existing) throw new AppError('An account with this email already exists.', 409);
      [user] = await User.create([{
        name, email, phone, password: temporaryPassword, role: 'delivery_boy', isActive: true,
      }], { session });
      await AuditLog.create([{
        actor: actorId, action: 'admin.delivery_boy.created', resourceType: 'User',
        resourceId: user._id, details: { name, email, phone: phone || null }, ipAddress,
      }], { session });
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError('An account with this email already exists.', 409);
    throw error;
  } finally {
    await session.endSession();
  }

  let inviteEmailSent = false;
  try {
    await sendTransactionalEmail({
      to: user.email, name: user.name,
      subject: 'Your Kabeer Grocery Market delivery partner account',
      text: 'An administrator has created your delivery partner account. Open the marketplace sign-in page, choose Forgot password, and use the verification code sent to this email to set your own password. You can then sign in with this email address.',
    });
    inviteEmailSent = true;
  } catch (error) {
    console.error('Delivery boy invitation email failed:', error.message);
  }
  return { user: user.toSafeObject(), inviteEmailSent };
}

async function listDeliveryBoys({ status = 'all', search, page = 1, limit = 20 } = {}) {
  const filter = { role: 'delivery_boy' };
  if (status !== 'all') filter.isActive = status === 'active';
  if (search) {
    const regex = safeRegex(search);
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).select('name email phone role isActive createdAt').sort({ createdAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return {
    deliveryBoys: users.map((user) => ({
      id: String(user._id), name: user.name, email: user.email,
      phone: user.phone || null, isActive: user.isActive, createdAt: user.createdAt,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

async function assignDeliveryBoy({ actorId, shopOrderId, deliveryBoyId, ipAddress }) {
  const deliveryBoy = await User.findOne({ _id: deliveryBoyId, role: 'delivery_boy', isActive: true })
    .select('_id name email');
  if (!deliveryBoy) throw new AppError('Select an active delivery boy account.', 404);

  const session = await mongoose.startSession();
  let assignment;
  try {
    await session.withTransaction(async () => {
      const shopOrder = await ShopOrder.findById(shopOrderId).session(session);
      if (!shopOrder) throw new AppError('Shop order not found.', 404);
      if (shopOrder.status !== 'shipped') {
        throw new AppError('A shop order must be marked shipped before assigning a delivery boy.', 409);
      }
      const previousDeliveryBoy = shopOrder.deliveryBoy ? String(shopOrder.deliveryBoy) : null;
      const otp = generateDeliveryOtp();
      shopOrder.deliveryBoy = deliveryBoy._id;
      shopOrder.deliveryAssignedAt = new Date();
      shopOrder.deliveryOtpHash = hashDeliveryOtp(shopOrder._id, otp);
      shopOrder.deliveryOtpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      shopOrder.deliveryOtpAttempts = 0;
      shopOrder.deliveryOtpEmailStatus = 'not_sent';
      await shopOrder.save({ session });
      await AuditLog.create([{
        actor: actorId,
        action: previousDeliveryBoy ? 'delivery.assignment_reassigned' : 'delivery.assigned',
        resourceType: 'ShopOrder', resourceId: shopOrder._id,
        details: {
          orderId: String(shopOrder.order), previousDeliveryBoy,
          deliveryBoyId: String(deliveryBoy._id), otpExpiresAt: shopOrder.deliveryOtpExpiresAt,
        },
        ipAddress,
      }], { session });
      assignment = {
        id: String(shopOrder._id), orderId: String(shopOrder.order),
        customerId: String(shopOrder.customer), otp,
        assignedAt: shopOrder.deliveryAssignedAt,
      };
    });
  } finally {
    await session.endSession();
  }

  const customer = await User.findById(assignment.customerId).select('name email isActive').lean();
  let emailSent = false;
  if (customer?.isActive && customer.email) {
    try {
      await sendTransactionalEmail({
        to: customer.email, name: customer.name,
        subject: 'Your grocery order is out for delivery — verification code',
        text: `Your order is out for delivery. Share this one-time delivery code with the assigned delivery partner only after receiving your complete order: ${assignment.otp}. This code expires in 24 hours. Never share it over a call or before the order reaches you.`,
      });
      emailSent = true;
    } catch (error) {
      console.error('Delivery OTP email failed:', error.message);
    }
  }
  await ShopOrder.updateOne({ _id: assignment.id, deliveryBoy: deliveryBoy._id }, {
    $set: { deliveryOtpEmailStatus: emailSent ? 'sent' : 'failed' },
  });
  notificationService.notifyUsers([
    {
      userId: assignment.customerId, type: 'delivery_assigned',
      title: 'Your order is out for delivery',
      message: emailSent
        ? 'A delivery partner has been assigned. Your one-time verification code has been sent to your registered email. Share it only after receiving the order.'
        : 'A delivery partner has been assigned, but the verification email could not be sent. Please contact platform support before handover.',
      metadata: { shopOrderId: assignment.id, orderId: assignment.orderId },
      dedupeKey: `delivery-assigned:${assignment.id}:${assignment.assignedAt.getTime()}:customer`,
      sendEmail: false,
    },
    {
      userId: deliveryBoy._id, type: 'delivery_assigned',
      title: 'New delivery assigned',
      message: 'A new marketplace delivery has been added to your delivery dashboard.',
      metadata: { shopOrderId: assignment.id, orderId: assignment.orderId },
      dedupeKey: `delivery-assigned:${assignment.id}:${assignment.assignedAt.getTime()}:partner`,
      sendEmail: false,
    },
  ]).catch((error) => console.error('Delivery assignment notification failed:', error.message));

  return {
    shopOrderId: assignment.id,
    deliveryBoy: { id: String(deliveryBoy._id), name: deliveryBoy.name },
    assignedAt: assignment.assignedAt,
    customerNotified: emailSent,
    message: emailSent
      ? 'Delivery partner assigned and customer OTP emailed.'
      : 'Delivery partner assigned, but the customer email could not be sent. Reassign the same delivery partner to generate and resend a fresh OTP.',
  };
}

function presentDeliveryOrder(order) {
  return {
    id: String(order._id),
    orderId: String(order.order?._id || order.order),
    orderNumber: order.order?.orderNumber || '',
    status: order.status,
    shopName: order.shop?.name || 'Marketplace shop',
    customer: order.customer ? {
      name: order.customer.name,
      phone: order.customer.phone || order.deliveryAddress?.phone || null,
    } : null,
    deliveryAddress: order.deliveryAddress,
    items: order.items.map((item) => ({
      productName: item.productName, quantity: item.quantity,
      unit: item.unit, customUnit: item.customUnit,
    })),
    subtotal: order.subtotalPaise / 100,
    assignedAt: order.deliveryAssignedAt,
    deliveredAt: order.deliveredAt || null,
    otpExpiresAt: order.deliveryOtpExpiresAt || null,
  };
}

async function listAssignedDeliveries(deliveryBoyId, { status = 'active' } = {}) {
  const filter = { deliveryBoy: deliveryBoyId };
  if (status === 'active') filter.status = 'shipped';
  else if (status === 'completed') filter.status = 'delivered';
  else filter.status = { $in: ['shipped', 'delivered'] };
  const orders = await ShopOrder.find(filter)
    .select('+deliveryOtpExpiresAt')
    .populate('shop', 'name')
    .populate('customer', 'name phone')
    .populate('order', 'orderNumber')
    .sort({ status: 1, deliveryAssignedAt: -1 })
    .limit(100).lean();
  return orders.map(presentDeliveryOrder);
}

async function getDashboard(deliveryBoyId) {
  const start = indiaDayStart();
  const [active, completedToday, completedTotal, todayAssigned, deliveries] = await Promise.all([
    ShopOrder.countDocuments({ deliveryBoy: deliveryBoyId, status: 'shipped' }),
    ShopOrder.countDocuments({ deliveryBoy: deliveryBoyId, status: 'delivered', deliveredAt: { $gte: start } }),
    ShopOrder.countDocuments({ deliveryBoy: deliveryBoyId, status: 'delivered' }),
    ShopOrder.countDocuments({ deliveryBoy: deliveryBoyId, status: { $in: ['shipped', 'delivered'] }, deliveryAssignedAt: { $gte: start } }),
    listAssignedDeliveries(deliveryBoyId, { status: 'active' }),
  ]);
  return {
    summary: { activeDeliveries: active, todayAssigned, completedToday, completedTotal },
    deliveries,
  };
}

async function verifyDelivery({ deliveryBoyId, shopOrderId, otp, ipAddress }) {
  const current = await ShopOrder.findOne({
    _id: shopOrderId, deliveryBoy: deliveryBoyId, status: 'shipped',
  }).select('+deliveryOtpHash +deliveryOtpExpiresAt +deliveryOtpAttempts');
  if (!current) throw new AppError('This delivery is not assigned to your account or is already completed.', 404);
  if (!current.deliveryOtpHash || !current.deliveryOtpExpiresAt || current.deliveryOtpExpiresAt < new Date()) {
    throw new AppError('Delivery OTP has expired. Contact the administrator to issue a new code.', 410);
  }
  if (current.deliveryOtpAttempts >= MAX_OTP_ATTEMPTS) {
    throw new AppError('Too many incorrect OTP attempts. Contact the administrator.', 429);
  }
  if (!verifyDeliveryOtp(current._id, otp, current.deliveryOtpHash)) {
    const attempt = await ShopOrder.updateOne({
      _id: current._id, deliveryBoy: deliveryBoyId, status: 'shipped',
      deliveryOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
    }, { $inc: { deliveryOtpAttempts: 1 } });
    if (!attempt.modifiedCount) throw new AppError('Too many incorrect OTP attempts. Contact the administrator.', 429);
    throw new AppError('Incorrect delivery OTP. Please ask the customer to check their registered email.', 400);
  }

  const session = await mongoose.startSession();
  let completed;
  try {
    await session.withTransaction(async () => {
      const shopOrder = await ShopOrder.findOne({
        _id: shopOrderId, deliveryBoy: deliveryBoyId, status: 'shipped',
      }).select('+deliveryOtpHash +deliveryOtpExpiresAt +deliveryOtpAttempts').session(session);
      if (!shopOrder) throw new AppError('This delivery has already been completed or reassigned.', 409);
      if (!shopOrder.deliveryOtpHash || !shopOrder.deliveryOtpExpiresAt
        || shopOrder.deliveryOtpExpiresAt < new Date()
        || shopOrder.deliveryOtpAttempts >= MAX_OTP_ATTEMPTS
        || !verifyDeliveryOtp(shopOrder._id, otp, shopOrder.deliveryOtpHash)) {
        throw new AppError('Delivery OTP is no longer valid. Request a fresh code from the administrator.', 409);
      }
      shopOrder.status = 'delivered';
      shopOrder.deliveredAt = new Date();
      shopOrder.deliveryOtpHash = undefined;
      shopOrder.deliveryOtpExpiresAt = undefined;
      shopOrder.deliveryOtpAttempts = 0;
      await shopOrder.save({ session });
      await AuditLog.create([{
        actor: deliveryBoyId, action: 'delivery.otp_verified',
        resourceType: 'ShopOrder', resourceId: shopOrder._id,
        details: { orderId: String(shopOrder.order), shopId: String(shopOrder.shop) },
        ipAddress,
      }], { session });
      await syncParent(shopOrder.order, session);
      completed = {
        id: String(shopOrder._id), orderId: String(shopOrder.order),
        customerId: String(shopOrder.customer), ownerId: String(shopOrder.owner),
        amountPaise: shopOrder.subtotalPaise, deliveredAt: shopOrder.deliveredAt,
      };
    });
  } finally {
    await session.endSession();
  }

  const amount = (completed.amountPaise / 100).toFixed(2);
  notificationService.notifyUsers([
    {
      userId: completed.customerId, type: 'order_status', title: 'Order delivered',
      message: 'Your order has been delivered after successful OTP verification.',
      metadata: { orderId: completed.orderId, shopOrderId: completed.id, status: 'delivered' },
      dedupeKey: `shop-order:${completed.id}:status:delivered:customer`,
    },
    {
      userId: completed.ownerId, type: 'order_status', title: 'Shop order delivered',
      message: `A delivery partner completed your shop order. COD amount: ₹${amount}.`,
      metadata: { orderId: completed.orderId, shopOrderId: completed.id, status: 'delivered' },
      dedupeKey: `shop-order:${completed.id}:status:delivered:owner`,
    },
  ]).catch((error) => console.error('Delivery completion notification failed:', error.message));

  return { shopOrderId: completed.id, status: 'delivered', deliveredAt: completed.deliveredAt };
}

async function updateProfile(deliveryBoyId, data) {
  const user = await User.findOne({ _id: deliveryBoyId, role: 'delivery_boy', isActive: true });
  if (!user) throw new AppError('Delivery partner account not found.', 404);
  user.name = data.name;
  if (data.phone !== undefined) user.phone = data.phone;
  await user.save();
  return user.toSafeObject();
}

async function changePassword(deliveryBoyId, data) {
  const user = await User.findOne({ _id: deliveryBoyId, role: 'delivery_boy', isActive: true })
    .select('+password +tokenVersion');
  if (!user || !(await user.comparePassword(data.currentPassword))) {
    throw new AppError('Your current password is incorrect.', 400);
  }
  user.password = data.newPassword;
  user.tokenVersion += 1;
  await user.save();
  return { requiresLogin: true };
}

module.exports = {
  createDeliveryBoy, listDeliveryBoys, assignDeliveryBoy,
  listAssignedDeliveries, getDashboard, verifyDelivery,
  updateProfile, changePassword,
};
