const crypto = require('node:crypto');
const mongoose = require('mongoose');
const Shop = require('../models/shop.model');
const ShopOrder = require('../models/shop-order.model');
const Payment = require('../models/payment.model');
const QuotaTransaction = require('../models/quota-transaction.model');
const AuditLog = require('../models/audit-log.model');
const AppError = require('../utils/app-error');
const { getRazorpay } = require('./razorpay.service');
const notificationService = require('./notification.service');

const RESET_THRESHOLD_PERCENT = 40;
function isResetEligible(shop) {
  return shop.quotaLimitPaise > 0
    && shop.quotaConsumedPaise * 100 >= shop.quotaLimitPaise * RESET_THRESHOLD_PERCENT;
}

function resetPercent() {
  const value = Number(process.env.SHOP_QUOTA_RESET_PERCENT || 2);
  if (!Number.isFinite(value) || value <= 0 || value > 100) throw new AppError('Invalid SHOP_QUOTA_RESET_PERCENT configuration.', 500);
  return value;
}
function calculateResetFeePaise(eligibleSalesPaise, percentage = resetPercent()) {
  if (!Number.isSafeInteger(eligibleSalesPaise) || eligibleSalesPaise < 0) throw new AppError('Eligible sales must be a non-negative integer amount in paise.', 400);
  if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) throw new AppError('Reset percentage must be greater than 0 and no more than 100.', 500);
  return Math.round(eligibleSalesPaise * percentage / 100);
}
function quotaView(shop, eligibleSalesPaise = 0) {
  const limit = shop.quotaLimitPaise;
  const consumed = shop.quotaConsumedPaise;
  return {
    shopId: String(shop._id), shopName: shop.name,
    quotaLimit: limit / 100, quotaConsumed: consumed / 100,
    remainingQuota: Math.max(0, limit - consumed) / 100,
    usagePercent: limit ? Math.min(100, Math.round((consumed / limit) * 10000) / 100) : 0,
    isExhausted: consumed >= limit,
    isResetEligible: isResetEligible(shop),
    resetThresholdPercent: RESET_THRESHOLD_PERCENT,
    isAcceptingOrders: shop.isAcceptingOrders,
    eligibleSales: eligibleSalesPaise / 100,
    resetPercent: resetPercent(),
    resetFee: calculateResetFeePaise(eligibleSalesPaise) / 100,
    periodStartedAt: shop.quotaPeriodStartedAt || shop.createdAt,
  };
}
async function getOwnerShop(ownerId, session) {
  const query = Shop.findOne({ owner: ownerId });
  if (session) query.session(session);
  const shop = await query;
  if (!shop) throw new AppError('Shop not found for this owner.', 404);
  if (shop.registrationStatus !== 'active' || !shop.isActive) throw new AppError('Only an approved, active shop can manage quota.', 403);
  return shop;
}
async function eligibleSales(shopId, periodStart) {
  const pipeline = [{ $match: { shop: shopId, status: 'delivered' } }];
  if (periodStart) {
    pipeline.push({
      $match: {
        $expr: {
          $gte: [{ $ifNull: ['$quotaPeriodStartedAt', '$createdAt'] }, periodStart],
        },
      },
    });
  }
  pipeline.push({
    $group: { _id: null, totalPaise: { $sum: '$subtotalPaise' }, count: { $sum: 1 } },
  });
  const [result] = await ShopOrder.aggregate(pipeline);
  return { totalPaise: result?.totalPaise || 0, count: result?.count || 0 };
}

async function getOwnerQuota(ownerId) {
  const shop = await getOwnerShop(ownerId);
  const sales = await eligibleSales(shop._id, shop.quotaPeriodStartedAt || shop.createdAt);
  const transactions = await QuotaTransaction.find({ shop: shop._id }).sort({ createdAt: -1 }).limit(50).lean();
  const [payments, registrationPayment] = await Promise.all([
    Payment.find({ shop: shop._id, type: 'quota_reset' }).sort({ createdAt: -1 }).limit(25).lean(),
    Payment.findById(shop.registrationPayment).lean(),
  ]);
  return {
    quota: quotaView(shop, sales.totalPaise),
    sales: { deliveredOrderCount: sales.count, eligibleSales: sales.totalPaise / 100 },
    transactions: transactions.map((item) => ({
      id: String(item._id), type: item.type, amount: item.amountPaise / 100,
      quotaBefore: item.quotaBeforePaise / 100, quotaAfter: item.quotaAfterPaise / 100,
      description: item.description, createdAt: item.createdAt,
    })),
    registrationPayment: registrationPayment ? {
      status: registrationPayment.status, amount: registrationPayment.amount / 100,
      providerPaymentId: registrationPayment.providerPaymentId || null,
      capturedAt: registrationPayment.capturedAt || null,
    } : null,
    payments: payments.map((item) => ({
      id: String(item._id), status: item.status, amount: item.amount / 100,
      providerPaymentId: item.providerPaymentId || null, createdAt: item.createdAt,
      capturedAt: item.capturedAt || null,
    })),
  };
}
async function createResetPaymentOrder(ownerId) {
  const shop = await getOwnerShop(ownerId);
  if (!isResetEligible(shop)) {
    throw new AppError(`Quota reset is available after ${RESET_THRESHOLD_PERCENT}% of the shop quota is consumed.`, 409);
  }
  const periodStart = shop.quotaPeriodStartedAt || shop.createdAt;
  const sales = await eligibleSales(shop._id, periodStart);
  const feePaise = calculateResetFeePaise(sales.totalPaise);
  if (feePaise < 1) throw new AppError('No eligible delivered sales are available for a quota reset fee.', 409);
  const idempotencyKey = `${String(shop._id)}:${new Date(periodStart).getTime()}`;
  const pending = await Payment.findOne({ idempotencyKey, type: 'quota_reset', status: 'created' });
  if (pending) {
    return { orderId: pending.providerOrderId, amount: feePaise, currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID };
  }
  const razorpay = getRazorpay();
  const order = await razorpay.orders.create({
    amount: feePaise, currency: 'INR',
    receipt: `quota_${String(shop._id).slice(-12)}_${Date.now().toString(36)}`,
    notes: { purpose: 'quota_reset', shopId: String(shop._id), ownerId: String(ownerId) },
  });
  try {
    await Payment.create({
      type: 'quota_reset', status: 'created', amount: feePaise, currency: 'INR',
      providerOrderId: order.id, shop: shop._id, idempotencyKey,
      metadata: {
        quotaConsumedPaise: shop.quotaConsumedPaise,
        quotaLimitPaise: shop.quotaLimitPaise,
        resetThresholdPercent: RESET_THRESHOLD_PERCENT,
        eligibleSalesPaise: sales.totalPaise,
        eligibleOrderCount: sales.count,
        resetPercent: resetPercent(),
        periodStartedAt: periodStart,
      },
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await Payment.findOne({ idempotencyKey, type: 'quota_reset', status: 'created' });
    if (!existing) throw error;
    return { orderId: existing.providerOrderId, amount: existing.amount, currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID };
  }
  return { orderId: order.id, amount: feePaise, currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID };
}
async function finalizeReset({ orderId, paymentId }) {
  const payment = await Payment.findOne({ providerOrderId: orderId, type: 'quota_reset' });
  if (!payment) throw new AppError('Quota reset payment order not found.', 404);
  if (payment.status === 'captured') {
    if (payment.providerPaymentId !== paymentId) throw new AppError('Payment order was already completed with a different payment reference.', 409);
    return { alreadyProcessed: true, shopId: String(payment.shop) };
  }
  const providerPayment = await getRazorpay().payments.fetch(paymentId);
  if (providerPayment.order_id !== orderId || providerPayment.amount !== payment.amount
    || providerPayment.currency !== 'INR' || providerPayment.status !== 'captured') {
    throw new AppError('Payment is not captured or does not match the quota reset amount.', 400);
  }
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const claimed = await Payment.findOneAndUpdate(
        { _id: payment._id, status: 'created' },
        { $set: { status: 'captured', providerPaymentId: paymentId, capturedAt: new Date() } },
        { new: true, session },
      );
      if (!claimed) {
        const latest = await Payment.findById(payment._id).session(session);
        if (latest?.status === 'captured' && latest.providerPaymentId === paymentId) {
          result = { alreadyProcessed: true, shopId: String(latest.shop) };
          return;
        }
        throw new AppError('Quota reset payment is already being processed.', 409);
      }
      const shop = await Shop.findOne({ _id: payment.shop }).session(session);
      if (!shop) throw new AppError('Shop not found for quota reset.', 404);
      if (shop.registrationStatus !== 'active' || !shop.isActive) throw new AppError('Disabled shops cannot reset quota.', 403);
      if (!isResetEligible(shop)) {
        throw new AppError(`Shop quota is below the ${RESET_THRESHOLD_PERCENT}% reset threshold. The payment cannot reset this quota.`, 409);
      }
      const before = shop.quotaConsumedPaise;
      const periodStart = shop.quotaPeriodStartedAt || shop.createdAt;
      shop.quotaConsumedPaise = 0;
      shop.quotaPeriodStartedAt = new Date();
      if (shop.quotaBlocked) {
        shop.quotaBlocked = false;
        shop.isAcceptingOrders = true;
      }
      await shop.save({ session });
      await QuotaTransaction.create([{
        shop: shop._id, owner: shop.owner, type: 'reset', amountPaise: payment.amount,
        quotaBeforePaise: before, quotaAfterPaise: 0, payment: payment._id,
        actor: shop.owner, description: 'Quota reset after verified Razorpay payment',
        metadata: { eligibleSalesPaise: payment.metadata.eligibleSalesPaise, periodStartedAt: periodStart },
      }], { session });
      await AuditLog.create([{
        actor: shop.owner, action: 'quota.reset_paid', resourceType: 'Shop',
        resourceId: shop._id,
        details: { paymentId: String(payment._id), amountPaise: payment.amount, quotaBeforePaise: before },
      }], { session });
      result = { alreadyProcessed: false, shopId: String(shop._id), quotaConsumed: 0, quotaLimit: shop.quotaLimitPaise / 100 };
    });
  } finally {
    await session.endSession();
  }
  if (!result.alreadyProcessed) {
    const shop = await Shop.findById(result.shopId).select('owner name').lean();
    if (shop) {
      notificationService.notifyUser({
        userId: shop.owner, type: 'quota_reset', title: 'Shop quota reset successful',
        message: `Your payment was verified and the order quota for ${shop.name} has been reset. You can continue accepting orders if your shop is active.`,
        metadata: { shopId: String(shop._id), paymentId: String(payment._id), amount: payment.amount / 100 },
        dedupeKey: `quota-payment:${String(payment._id)}:captured`,
      }).catch((error) => console.error('Quota reset notification failed:', error.message));
    }
  }
  return result;
}
async function verifyResetPayment(input, ownerId) {
  const payment = await Payment.findOne({ providerOrderId: input.razorpay_order_id, type: 'quota_reset' });
  if (!payment) throw new AppError('Quota reset payment order not found.', 404);
  const shop = await Shop.findOne({ _id: payment.shop, owner: ownerId });
  if (!shop) throw new AppError('Quota reset payment does not belong to this shop owner.', 404);
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
    .update(`${input.razorpay_order_id}|${input.razorpay_payment_id}`).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const suppliedBuffer = Buffer.from(input.razorpay_signature, 'hex');
  if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    throw new AppError('Invalid Razorpay payment signature.', 400);
  }
  return finalizeReset({ orderId: input.razorpay_order_id, paymentId: input.razorpay_payment_id });
}
async function handleQuotaResetWebhook(entity) {
  if (!entity?.order_id || !entity?.id) return { ignored: true };
  const payment = await Payment.findOne({ providerOrderId: entity.order_id, type: 'quota_reset' });
  if (!payment) return { ignored: true };
  if (entity.amount !== payment.amount || entity.currency !== 'INR' || entity.status !== 'captured') {
    throw new AppError('Webhook payment does not match quota reset payment.', 400);
  }
  return finalizeReset({ orderId: entity.order_id, paymentId: entity.id });
}
async function listAdminQuotas({ page, limit, status }) {
  const filter = {};
  if (status === 'exhausted') filter.$expr = { $gte: ['$quotaConsumedPaise', '$quotaLimitPaise'] };
  if (status === 'available') filter.$expr = { $lt: ['$quotaConsumedPaise', '$quotaLimitPaise'] };
  const [shops, total] = await Promise.all([
    Shop.find(filter).populate('owner', 'name email').populate('registrationPayment', 'status amount capturedAt').sort({ updatedAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    Shop.countDocuments(filter),
  ]);
  const shopIds = shops.map((shop) => shop._id);
  const salesRows = await ShopOrder.aggregate([
    { $match: { shop: { $in: shopIds }, status: 'delivered' } },
    { $lookup: { from: 'shops', localField: 'shop', foreignField: '_id', as: 'shopRecord' } },
    { $unwind: '$shopRecord' },
    { $match: { $expr: { $gte: [{ $ifNull: ['$quotaPeriodStartedAt', '$createdAt'] }, { $ifNull: ['$shopRecord.quotaPeriodStartedAt', '$shopRecord.createdAt'] }] } } },
    { $group: { _id: '$shop', eligibleSalesPaise: { $sum: '$subtotalPaise' }, deliveredOrders: { $sum: 1 } } },
  ]);
  const resetPaymentRows = await Payment.aggregate([
    { $match: { shop: { $in: shopIds }, type: 'quota_reset', status: 'captured' } },
    { $group: { _id: '$shop', totalPaise: { $sum: '$amount' }, paymentCount: { $sum: 1 } } },
  ]);
  const resetPaymentMap = new Map(resetPaymentRows.map((row) => [String(row._id), row]));
  const salesMap = new Map(salesRows.map((row) => [String(row._id), row]));
  return {
    shops: shops.map((shop) => ({
      ...quotaView(shop, salesMap.get(String(shop._id))?.eligibleSalesPaise || 0),
      owner: shop.owner ? { name: shop.owner.name, email: shop.owner.email } : null,
      deliveredOrderCount: salesMap.get(String(shop._id))?.deliveredOrders || 0,
      registrationStatus: shop.registrationStatus,
      registrationPayment: shop.registrationPayment ? {
        status: shop.registrationPayment.status,
        amount: shop.registrationPayment.amount / 100,
      } : null,
      quotaResetPaymentsTotal: (resetPaymentMap.get(String(shop._id))?.totalPaise || 0) / 100,
      quotaResetPaymentCount: resetPaymentMap.get(String(shop._id))?.paymentCount || 0,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}
module.exports = {
  getOwnerQuota, createResetPaymentOrder, verifyResetPayment,
  handleQuotaResetWebhook, listAdminQuotas, quotaView, calculateResetFeePaise,
};
