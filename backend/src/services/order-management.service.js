const mongoose = require('mongoose');
const ShopOrder = require('../models/shop-order.model');
const Order = require('../models/order.model');
const Product = require('../models/product.model');
const Shop = require('../models/shop.model');
const InventoryMovement = require('../models/inventory-movement.model');
const AuditLog = require('../models/audit-log.model');
const QuotaTransaction = require('../models/quota-transaction.model');
const AppError = require('../utils/app-error');
const notificationService = require('./notification.service');

const transitions = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: [],
  delivered: [],
  cancelled: [],
};

function deriveParentStatus(children) {
  if (!children.length) return 'pending';
  if (children.every((child) => child.status === 'cancelled')) return 'cancelled';
  const active = children.filter((child) => child.status !== 'cancelled');
  if (active.length && active.every((child) => child.status === 'delivered')) return 'delivered';
  if (active.some((child) => child.status === 'pending')) return 'pending';
  if (active.some((child) => child.status === 'confirmed')) return 'confirmed';
  if (active.some((child) => child.status === 'shipped')) return 'shipped';
  return 'pending';
}

function derivePaymentStatus(children) {
  const active = children.filter((child) => child.status !== 'cancelled');
  if (!active.length) return 'pending';
  const collected = active.filter((child) => child.paymentStatus === 'collected').length;
  if (collected === 0) return 'pending';
  if (collected === active.length) return 'collected';
  return 'partially_collected';
}

async function syncParent(orderId, session) {
  const children = await ShopOrder.find({ order: orderId }).session(session).lean();
  await Order.updateOne({ _id: orderId }, {
    $set: {
      status: deriveParentStatus(children),
      paymentStatus: derivePaymentStatus(children),
    },
  }, { session });
}

async function listOwnerOrders(ownerId, { status, page, limit }) {
  const filter = { owner: ownerId };
  if (status) filter.status = status;
  const [orders, total] = await Promise.all([
    ShopOrder.find(filter).populate('shop', 'name').populate('customer', 'name email phone').populate('order', 'orderNumber').populate('deliveryBoy', 'name phone')
      .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ShopOrder.countDocuments(filter),
  ]);
  return {
    orders: orders.map((order) => ({
      id: String(order._id), orderId: String(order.order?._id || order.order),
      orderNumber: order.order?.orderNumber || '',
      shopName: order.shop?.name || 'Your shop', status: order.status,
      paymentMethod: order.paymentMethod, paymentStatus: order.paymentStatus,
      subtotal: order.subtotalPaise / 100, items: order.items,
      customer: order.customer ? { name: order.customer.name, email: order.customer.email, phone: order.customer.phone } : null,
      deliveryAddress: order.deliveryAddress, createdAt: order.createdAt,
      deliveryBoy: order.deliveryBoy ? { id: String(order.deliveryBoy._id), name: order.deliveryBoy.name, phone: order.deliveryBoy.phone || null } : null,
      deliveryOfferStatus: order.deliveryOfferStatus || 'none',
      deliveryOfferCount: (order.deliveryOfferIds || []).length,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

async function updateShopOrderStatus({ ownerId = null, actorId, shopOrderId, nextStatus }) {
  const session = await mongoose.startSession();
  let updatedOrder;
  try {
    await session.withTransaction(async () => {
      if (nextStatus === 'delivered') throw new AppError('Only the assigned delivery boy can complete delivery using the customer OTP.', 403);
      const filter = { _id: shopOrderId, ...(ownerId ? { owner: ownerId } : {}) };
      const shopOrder = await ShopOrder.findOne(filter).session(session);
      if (!shopOrder) throw new AppError('Order not found for this shop.', 404);
      if (!transitions[shopOrder.status]?.includes(nextStatus)) {
        throw new AppError(`Order cannot move from ${shopOrder.status} to ${nextStatus}.`, 409);
      }

      if (nextStatus === 'cancelled') {
        if (shopOrder.paymentStatus === 'collected') {
          throw new AppError('A COD-collected order cannot be cancelled.', 409);
        }
        const shop = await Shop.findById(shopOrder.shop).session(session);
        if (!shop) throw new AppError('Shop not found.', 404);
        for (const item of shopOrder.items) {
          const product = await Product.findOne({ _id: item.product, shop: shopOrder.shop, owner: shopOrder.owner }).session(session);
          if (!product) continue;
          const before = product.stockQuantity;
          const after = before + item.quantity;
          product.stockQuantity = after;
          product.isAvailable = product.isActive && after > 0;
          await product.save({ session });
          await InventoryMovement.create([{
            product: product._id, shop: shop._id, owner: shopOrder.owner, type: 'correction',
            quantityChange: item.quantity, quantityBefore: before, quantityAfter: after,
            reason: `Cancelled shop order ${shopOrder._id}`, actor: actorId,
          }], { session });
        }
        const currentPeriodStart = shop.quotaPeriodStartedAt || shop.createdAt;
        const orderPeriodStart = shopOrder.quotaPeriodStartedAt || shopOrder.createdAt;
        if (orderPeriodStart >= currentPeriodStart) {
          const quotaBefore = shop.quotaConsumedPaise;
          shop.quotaConsumedPaise = Math.max(0, quotaBefore - shopOrder.subtotalPaise);
          if (shop.quotaBlocked && shop.quotaConsumedPaise < shop.quotaLimitPaise
            && shop.registrationStatus === 'active' && shop.isActive) {
            shop.quotaBlocked = false;
            shop.isAcceptingOrders = true;
          }
          await shop.save({ session });
          await QuotaTransaction.create([{
            shop: shop._id, owner: shopOrder.owner, type: 'cancellation_reversal',
            amountPaise: Math.min(quotaBefore, shopOrder.subtotalPaise),
            quotaBeforePaise: quotaBefore, quotaAfterPaise: shop.quotaConsumedPaise,
            order: shopOrder.order, shopOrder: shopOrder._id, actor: actorId,
            description: `Quota reversed for cancelled shop order ${shopOrder._id}`,
          }], { session });
        }
        shopOrder.cancelledAt = new Date();
      }
      const previousStatus = shopOrder.status;
      shopOrder.status = nextStatus;
      if (nextStatus === 'delivered') shopOrder.deliveredAt = new Date();
      await shopOrder.save({ session });
      await AuditLog.create([{
        actor: actorId, action: nextStatus === 'cancelled' ? 'order.shop_cancelled' : 'order.shop_status_updated',
        resourceType: 'ShopOrder', resourceId: shopOrder._id,
        details: { orderId: String(shopOrder.order), from: previousStatus, to: nextStatus },
      }], { session });
      await syncParent(shopOrder.order, session);
      updatedOrder = shopOrder.toObject();
    });
  } finally {
    await session.endSession();
  }
  let deliveryDispatch = null;
  if (nextStatus === 'shipped') {
    const deliveryService = require('./delivery.service');
    try {
      // Complete the first matching attempt before acknowledging the owner's action.
      // A later partner dashboard refresh retries orders that had no eligible partner.
      deliveryDispatch = await deliveryService.dispatchShopOrder(updatedOrder._id);
    } catch (error) {
      console.error('Automatic nearby delivery dispatch failed:', error.message);
      deliveryDispatch = { offered: 0, reason: 'dispatch_failed', error: error.message };
    }
  }
  const notificationOrder = await ShopOrder.findById(updatedOrder._id)
    .populate('order', 'orderNumber').populate('shop', 'name').select('customer owner order shop status').lean();
  if (notificationOrder) {
    const cancelled = nextStatus === 'cancelled';
    const type = cancelled ? 'order_cancelled' : 'order_status';
    const title = cancelled ? 'Shop order cancelled' : 'Order status updated';
    const message = cancelled
      ? `The order ${notificationOrder.order?.orderNumber || ''} from ${notificationOrder.shop?.name || 'a shop'} was cancelled.`
      : `The order ${notificationOrder.order?.orderNumber || ''} from ${notificationOrder.shop?.name || 'a shop'} is now ${nextStatus}.`;
    const notificationEntries = [{
      userId: notificationOrder.customer, type, title, message,
      metadata: { orderId: String(notificationOrder.order?._id || notificationOrder.order), shopOrderId: String(updatedOrder._id), status: nextStatus },
      dedupeKey: `shop-order:${String(updatedOrder._id)}:status:${nextStatus}:customer`,
    }];
    if (!ownerId) {
      notificationEntries.push({
        userId: notificationOrder.owner, type, title, message,
        metadata: { orderId: String(notificationOrder.order?._id || notificationOrder.order), shopOrderId: String(updatedOrder._id), status: nextStatus },
        dedupeKey: `shop-order:${String(updatedOrder._id)}:status:${nextStatus}:owner`,
      });
    }
    notificationService.notifyUsers(notificationEntries)
      .catch((error) => console.error('Order status notification failed:', error.message));
  }
  return { id: String(updatedOrder._id), status: updatedOrder.status, cancelledAt: updatedOrder.cancelledAt || null, deliveryDispatch };
}

async function updateOwnerOrderStatus(ownerId, shopOrderId, nextStatus) {
  return updateShopOrderStatus({ ownerId, actorId: ownerId, shopOrderId, nextStatus });
}

async function updateAdminOrderStatus(actorId, shopOrderId, nextStatus) {
  return updateShopOrderStatus({ actorId, shopOrderId, nextStatus });
}

async function markCodCollected(ownerId, shopOrderId) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const shopOrder = await ShopOrder.findOne({ _id: shopOrderId, owner: ownerId }).session(session);
      if (!shopOrder) throw new AppError('Order not found for this shop.', 404);
      if (shopOrder.status !== 'delivered') {
        throw new AppError('COD can only be marked collected after delivery.', 409);
      }
      if (shopOrder.paymentStatus === 'collected') {
        throw new AppError('COD has already been marked as collected.', 409);
      }
      shopOrder.paymentStatus = 'collected';
      await shopOrder.save({ session });
      await AuditLog.create([{
        actor: ownerId, action: 'order.cod_collected', resourceType: 'ShopOrder',
        resourceId: shopOrder._id, details: { orderId: String(shopOrder.order), amountPaise: shopOrder.subtotalPaise },
      }], { session });
      await syncParent(shopOrder.order, session);
      result = { id: String(shopOrder._id), paymentStatus: shopOrder.paymentStatus, customerId: String(shopOrder.customer), orderId: String(shopOrder.order), amountPaise: shopOrder.subtotalPaise };
    });
  } finally {
    await session.endSession();
  }
  notificationService.notifyUser({
    userId: result.customerId, type: 'cod_collected', title: 'Cash payment collected',
    message: `The shop has recorded your COD payment of ₹${(result.amountPaise / 100).toFixed(2)} as collected.`,
    metadata: { orderId: result.orderId, shopOrderId: result.id },
    dedupeKey: `shop-order:${result.id}:cod-collected`,
  }).catch((error) => console.error('COD collection notification failed:', error.message));
  return { id: result.id, paymentStatus: result.paymentStatus };
}


async function cancelCustomerShopOrder(customerId, orderId, shopOrderId) {
  const shopOrder = await ShopOrder.findOne({
    _id: shopOrderId, order: orderId, customer: customerId,
  }).select('_id status');
  if (!shopOrder) throw new AppError('Order item not found in your account.', 404);
  if (shopOrder.status !== 'pending') {
    throw new AppError('You can cancel a shop order only before the shop confirms it.', 409);
  }
  return updateShopOrderStatus({
    actorId: customerId, shopOrderId, nextStatus: 'cancelled',
  });
}

async function listAdminOrders({ status, paymentStatus, page, limit }) {
  const filter = {};
  if (status) filter.status = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  const [orders, total] = await Promise.all([
    Order.find(filter).populate('customer', 'name email').sort({ createdAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  const ids = orders.map((order) => order._id);
  const children = await ShopOrder.find({ order: { $in: ids } }).populate('shop', 'name').populate('deliveryBoy', 'name phone')
    .populate('owner', 'name email').sort({ createdAt: -1 }).lean();
  const grouped = new Map();
  for (const child of children) {
    const key = String(child.order);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({
      id: String(child._id), shopName: child.shop?.name || 'Unknown shop',
      ownerName: child.owner?.name || '', ownerEmail: child.owner?.email || '',
      status: child.status, paymentStatus: child.paymentStatus,
      deliveryBoy: child.deliveryBoy ? { id: String(child.deliveryBoy._id), name: child.deliveryBoy.name, phone: child.deliveryBoy.phone || null } : null,
      deliveryOfferStatus: child.deliveryOfferStatus || 'none',
      deliveryOfferCount: (child.deliveryOfferIds || []).length,
      subtotal: child.subtotalPaise / 100,
    });
  }
  return {
    orders: orders.map((order) => ({
      id: String(order._id), orderNumber: order.orderNumber,
      customer: order.customer ? { name: order.customer.name, email: order.customer.email } : null,
      status: order.status, paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus, total: order.totalPaise / 100,
      createdAt: order.createdAt, shopOrders: grouped.get(String(order._id)) || [],
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

module.exports = {
  transitions, deriveParentStatus, derivePaymentStatus,
  listOwnerOrders, updateOwnerOrderStatus, updateAdminOrderStatus,
  markCodCollected, listAdminOrders, cancelCustomerShopOrder, syncParent,
};
