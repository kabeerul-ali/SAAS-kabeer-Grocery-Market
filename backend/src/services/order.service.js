const mongoose = require('mongoose');
const crypto = require('node:crypto');
const Address = require('../models/address.model');
const Cart = require('../models/cart.model');
const Product = require('../models/product.model');
const Shop = require('../models/shop.model');
const Order = require('../models/order.model');
const ShopOrder = require('../models/shop-order.model');
const InventoryMovement = require('../models/inventory-movement.model');
const QuotaTransaction = require('../models/quota-transaction.model');
const User = require('../models/user.model');
const AppError = require('../utils/app-error');
const notificationService = require('./notification.service');

const eligibleShop = { registrationStatus: 'active', isActive: true, isAcceptingOrders: true };
const addressSnapshot = (address) => ({
  label: address.label, recipientName: address.recipientName, phone: address.phone,
  line1: address.line1, line2: address.line2, landmark: address.landmark,
  city: address.city, state: address.state, postalCode: address.postalCode,
});

function matchesPhoneLast4(phone, candidate) {
  const digits = String(phone || '').replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(digits) && /^\d{4}$/.test(String(candidate || '')) && digits.slice(-4) === String(candidate);
}

function canAppendToPendingOrder(order, shopOrders) {
  return Boolean(order && order.status === 'pending' && shopOrders.every((entry) => entry.status === 'pending'));
}

function presentOrder(order, shopOrders = []) {
  const value = order.toObject ? order.toObject() : order;
  return {
    id: String(value._id), orderNumber: value.orderNumber, status: value.status,
    paymentMethod: value.paymentMethod, paymentStatus: value.paymentStatus,
    subtotal: value.subtotalPaise / 100, deliveryFee: value.deliveryFeePaise / 100,
    total: value.totalPaise / 100, shopOrderCount: value.shopOrderCount,
    deliveryAddress: value.deliveryAddress, createdAt: value.createdAt,
    shopOrders: shopOrders.map((entry) => ({
      id: String(entry._id), shopId: String(entry.shop?._id || entry.shop), shopName: entry.shop?.name || entry.shopName,
      status: entry.status, paymentStatus: entry.paymentStatus,
      deliveryAssignedAt: entry.deliveryAssignedAt || null,
      deliveryOtpEmailStatus: entry.deliveryOtpEmailStatus || 'not_sent',
      subtotal: entry.subtotalPaise / 100,
      items: entry.items.map((item) => ({
        productId: String(item.product), name: item.productName,
        image: item.productImage, quantity: item.quantity, unit: item.unit,
        customUnit: item.customUnit, unitPrice: item.unitPricePaise / 100,
        lineTotal: item.lineTotalPaise / 100,
      })),
    })),
  };
}

async function checkout(customerId, { addressId, idempotencyKey, paymentMethod, phoneLast4, items: individualItems }) {
  const existing = await Order.findOne({ customer: customerId, $or: [{ idempotencyKey }, { checkoutIdempotencyKeys: idempotencyKey }] }).lean();
  if (existing) {
    const children = await ShopOrder.find({ order: existing._id }).populate('shop', 'name').lean();
    return { order: presentOrder(existing, children), alreadyProcessed: true };
  }
  if (paymentMethod !== 'cod') throw new AppError('Only Cash on Delivery is available.', 400);

  const session = await mongoose.startSession();
  let createdOrderId;
  let alreadyProcessed = false;
  try {
    await session.withTransaction(async () => {
      const prior = await Order.findOne({ customer: customerId, $or: [{ idempotencyKey }, { checkoutIdempotencyKeys: idempotencyKey }] }).session(session);
      if (prior) { createdOrderId = prior._id; alreadyProcessed = true; return; }

      const address = await Address.findOne({ _id: addressId, customer: customerId }).session(session).lean();
      if (!address) throw new AppError('Select a valid delivery address from your account.', 400);
      const customer = await User.findById(customerId).select('phone').session(session).lean();
      const verifiedPhone = String(customer?.phone || address.phone || '').replace(/\D/g, '');
      if (!matchesPhoneLast4(verifiedPhone, phoneLast4)) {
        throw new AppError('The last four digits do not match your registered or selected delivery phone number.', 403);
      }
      const cart = individualItems?.length ? null : await Cart.findOne({ customer: customerId }).session(session).lean();
      const sourceItems = individualItems?.length
        ? individualItems.map((item) => ({ product: item.productId, shop: item.shopId, quantity: item.quantity }))
        : (cart?.items || []);
      if (!sourceItems.length) throw new AppError('Your cart is empty.', 400);

      const grouped = new Map();
      const uniqueCartItems = new Map();
      for (const item of sourceItems) {
        const key = `${String(item.product)}:${String(item.shop)}`;
        const existingItem = uniqueCartItems.get(key);
        if (existingItem) existingItem.quantity += item.quantity;
        else uniqueCartItems.set(key, { ...item });
      }
      for (const cartItem of uniqueCartItems.values()) {
        const product = await Product.findById(cartItem.product).session(session).lean();
        if (!product || String(product.shop) !== String(cartItem.shop)
          || !product.isActive || !product.isAvailable || product.stockQuantity < cartItem.quantity) {
          throw new AppError('A cart product is unavailable or its stock changed. Refresh your cart and try again.', 409);
        }
        const shop = await Shop.findOne({ _id: cartItem.shop, ...eligibleShop }).session(session);
        if (!shop) throw new AppError('A shop in your cart is no longer accepting orders.', 409);
        if (shop.quotaConsumedPaise >= shop.quotaLimitPaise) {
          throw new AppError('A shop in your cart has reached its order quota and cannot accept new orders.', 409);
        }
        const lineTotalPaise = Math.round(product.pricePaise * cartItem.quantity);
        if (!grouped.has(String(shop._id))) grouped.set(String(shop._id), { shop, items: [], subtotalPaise: 0 });
        const group = grouped.get(String(shop._id));
        group.items.push({
          product: product._id, productName: product.name, productImage: product.image,
          quantity: cartItem.quantity, unit: product.unit, customUnit: product.customUnit,
          unitPricePaise: product.pricePaise, lineTotalPaise,
        });
        group.subtotalPaise += lineTotalPaise;
      }

      const groups = [...grouped.values()];
      if (!groups.length) throw new AppError('Your cart has no purchasable items.', 400);
      const subtotalPaise = groups.reduce((sum, group) => sum + group.subtotalPaise, 0);
      const snapshot = addressSnapshot(address);
      const pendingMatches = [];
      let ambiguousPendingMatch = false;
      for (const group of groups) {
        const matches = await ShopOrder.find({
          customer: customerId, shop: group.shop._id, status: 'pending',
          'deliveryAddress.phone': snapshot.phone, 'deliveryAddress.recipientName': snapshot.recipientName,
          'deliveryAddress.line1': snapshot.line1,
          'deliveryAddress.line2': { $in: [snapshot.line2 || '', null] },
          'deliveryAddress.landmark': { $in: [snapshot.landmark || '', null] },
          'deliveryAddress.city': snapshot.city, 'deliveryAddress.state': snapshot.state,
          'deliveryAddress.postalCode': snapshot.postalCode,
        }).sort({ createdAt: -1 }).limit(2).session(session);
        if (matches.length === 1) pendingMatches.push(matches[0]);
        else if (matches.length > 1) ambiguousPendingMatch = true;
      }
      const matchingOrderIds = [...new Set(pendingMatches.map((entry) => String(entry.order)))];
      let order = !ambiguousPendingMatch && matchingOrderIds.length === 1
        ? await Order.findOne({ _id: matchingOrderIds[0], customer: customerId, status: 'pending' }).session(session)
        : null;
      if (order) {
        const progressed = await ShopOrder.countDocuments({ order: order._id, status: { $ne: 'pending' } }).session(session);
        if (!canAppendToPendingOrder(order, progressed ? [{ status: 'confirmed' }] : [])) order = null;
      }
      let newShopOrderCount = 0;
      const existingShopOrderCount = order?.shopOrderCount || 0;
      if (order) {
        order.checkoutIdempotencyKeys = [...(order.checkoutIdempotencyKeys || []), idempotencyKey];
      } else {
        const newOrderNumber = `FL-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        [order] = await Order.create([{
          orderNumber: newOrderNumber, customer: customerId, idempotencyKey,
          deliveryAddress: snapshot, paymentMethod: 'cod',
          status: 'pending', paymentStatus: 'pending',
          subtotalPaise: 0, deliveryFeePaise: 0, totalPaise: 0, shopOrderCount: groups.length,
        }], { session });
      }
      createdOrderId = order._id;
      const orderNumber = order.orderNumber;

      for (const group of groups) {
        const shop = group.shop;
        let shopOrder = pendingMatches.find((match) => String(match.order) === String(order._id) && String(match.shop) === String(shop._id)) || null;
        if (shopOrder) {
          shopOrder.items.push(...group.items);
          shopOrder.subtotalPaise += group.subtotalPaise;
          await shopOrder.save({ session });
        } else {
          [shopOrder] = await ShopOrder.create([{
            order: order._id, customer: customerId, shop: shop._id, owner: shop.owner,
            items: group.items, subtotalPaise: group.subtotalPaise,
            quotaPeriodStartedAt: shop.quotaPeriodStartedAt || shop.createdAt,
            deliveryAddress: snapshot, paymentMethod: 'cod',
            status: 'pending', paymentStatus: 'pending',
          }], { session });
          newShopOrderCount += 1;
        }

        for (const item of group.items) {
          const product = await Product.findById(item.product).session(session);
          if (!product || product.stockQuantity < item.quantity || !product.isActive || !product.isAvailable) {
            throw new AppError('Product stock changed while placing your order. Please retry.', 409);
          }
          const before = product.stockQuantity;
          const after = before - item.quantity;
          const updated = await Product.findOneAndUpdate(
            { _id: product._id, stockQuantity: before, isActive: true, isAvailable: true },
            { $inc: { stockQuantity: -item.quantity }, $set: { isAvailable: after > 0 } },
            { new: true, session },
          );
          if (!updated) throw new AppError('Product stock changed while placing your order. Please retry.', 409);
          await InventoryMovement.create([{
            product: product._id, shop: shop._id, owner: shop.owner, type: 'order',
            quantityChange: -item.quantity, quantityBefore: before, quantityAfter: after,
            reason: `Customer order ${orderNumber}`, actor: customerId,
          }], { session });
        }

        const quotaBefore = shop.quotaConsumedPaise;
        const nextQuota = quotaBefore + group.subtotalPaise;
        shop.quotaConsumedPaise = nextQuota;
        if (nextQuota >= shop.quotaLimitPaise) {
          shop.isAcceptingOrders = false;
          shop.quotaBlocked = true;
        }
        await shop.save({ session });
        await QuotaTransaction.create([{
          shop: shop._id, owner: shop.owner, type: 'consumption',
          amountPaise: group.subtotalPaise, quotaBeforePaise: quotaBefore,
          quotaAfterPaise: nextQuota, order: order._id, shopOrder: shopOrder._id,
          actor: customerId, description: `Quota consumed by order ${orderNumber}`,
        }], { session });
      }
      order.subtotalPaise += subtotalPaise;
      order.totalPaise += subtotalPaise;
      order.shopOrderCount = existingShopOrderCount + newShopOrderCount;
      await order.save({ session });
      if (!individualItems?.length) await Cart.updateOne({ customer: customerId }, { $set: { items: [] } }, { session });
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await Order.findOne({ customer: customerId, $or: [{ idempotencyKey }, { checkoutIdempotencyKeys: idempotencyKey }] }).lean();
      if (duplicate) { createdOrderId = duplicate._id; alreadyProcessed = true; }
      else throw error;
    } else throw error;
  } finally {
    await session.endSession();
  }
  const order = await Order.findOne({ _id: createdOrderId, customer: customerId }).lean();
  if (!order) throw new AppError('Order could not be confirmed. Please check your order history before retrying.', 500);
  const children = await ShopOrder.find({ order: order._id }).populate('shop', 'name').lean();
  if (!alreadyProcessed) {
    const notificationOrders = await ShopOrder.find({ order: order._id })
      .populate('shop', 'name quotaBlocked quotaPeriodStartedAt').lean();
    notificationService.notifyUser({
      userId: customerId, type: 'order_placed', title: 'Order placed successfully',
      message: `Your order ${order.orderNumber} has been placed. Each shop will process its items independently.`,
      metadata: { orderId: String(order._id), orderNumber: order.orderNumber },
      dedupeKey: `order:${String(order._id)}:placed:customer`,
    }).catch((error) => console.error('Order confirmation notification failed:', error.message));
    for (const child of notificationOrders) {
      const shopName = child.shop?.name || 'A shop';
      notificationService.notifyUser({
        userId: child.owner, type: 'order_placed', title: 'New shop order',
        message: `You received a new order ${order.orderNumber} for ${shopName}. Please review it in your owner dashboard.`,
        metadata: { orderId: String(order._id), shopOrderId: String(child._id), shopId: String(child.shop?._id || child.shop) },
        dedupeKey: `shop-order:${String(child._id)}:placed:owner:${idempotencyKey}`,
      }).catch((error) => console.error('New shop order notification failed:', error.message));
      if (child.shop?.quotaBlocked) {
        const period = child.shop.quotaPeriodStartedAt || child.createdAt;
        notificationService.notifyUser({
          userId: child.owner, type: 'quota_exhausted', title: 'Shop order quota exhausted',
          message: `Your shop ${shopName} has reached its order quota and is no longer accepting new orders. Existing orders can still be completed.`,
          metadata: { shopId: String(child.shop._id), orderId: String(order._id) },
          dedupeKey: `shop:${String(child.shop._id)}:quota-exhausted:${new Date(period).getTime()}`,
        }).catch((error) => console.error('Quota exhaustion notification failed:', error.message));
      }
    }
  }
  return { order: presentOrder(order, children), alreadyProcessed };
}

async function listCustomerOrders(customerId) {
  const orders = await Order.find({ customer: customerId }).sort({ createdAt: -1 }).limit(50).lean();
  if (!orders.length) return [];
  const ids = orders.map((order) => order._id);
  const children = await ShopOrder.find({ order: { $in: ids } }).populate('shop', 'name').lean();
  const byOrder = new Map();
  for (const child of children) {
    const key = String(child.order);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push(child);
  }
  return orders.map((order) => presentOrder(order, byOrder.get(String(order._id)) || []));
}

async function getCustomerOrder(customerId, orderId) {
  const order = await Order.findOne({ _id: orderId, customer: customerId }).lean();
  if (!order) throw new AppError('Order not found.', 404);
  const children = await ShopOrder.find({ order: order._id }).populate('shop', 'name').lean();
  return presentOrder(order, children);
}

module.exports = { checkout, listCustomerOrders, getCustomerOrder, matchesPhoneLast4, canAppendToPendingOrder };
