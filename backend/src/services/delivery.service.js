const crypto = require('node:crypto');
const mongoose = require('mongoose');
const User = require('../models/user.model');
const ShopOrder = require('../models/shop-order.model');
const Shop = require('../models/shop.model');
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
    User.find(filter).select('name email phone role isActive deliveryAvailability lastLocationAt createdAt').sort({ createdAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return {
    deliveryBoys: users.map((user) => ({
      id: String(user._id), name: user.name, email: user.email,
      phone: user.phone || null, isActive: user.isActive,
      availability: user.isActive && user.deliveryAvailability === 'available'
        && user.lastLocationAt && Date.now() - new Date(user.lastLocationAt).getTime() < LOCATION_FRESH_MS
        ? 'available' : user.isActive && user.deliveryAvailability === 'busy' ? 'busy' : 'offline',
      lastLocationAt: user.lastLocationAt || null, createdAt: user.createdAt,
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
      const otherActiveAssignments = await ShopOrder.countDocuments({
        _id: { $ne: shopOrder._id }, deliveryBoy: deliveryBoy._id, status: 'shipped',
      }).session(session);
      if (otherActiveAssignments > 0) {
        throw new AppError('This delivery partner already has an active parcel.', 409);
      }
      const activePartner = await User.findOne({
        _id: deliveryBoy._id, role: 'delivery_boy', isActive: true,
      }).session(session);
      if (!activePartner) throw new AppError('Delivery partner account is no longer active.', 409);
      activePartner.deliveryAvailability = 'busy';
      await activePartner.save({ session });
      if (previousDeliveryBoy && previousDeliveryBoy !== String(deliveryBoy._id)) {
        const previousActiveAssignments = await ShopOrder.countDocuments({
          _id: { $ne: shopOrder._id }, deliveryBoy: previousDeliveryBoy, status: 'shipped',
        }).session(session);
        if (!previousActiveAssignments) {
          await User.updateOne({ _id: previousDeliveryBoy }, {
            $set: { deliveryAvailability: 'offline', lastLocationAt: null },
            $unset: { location: 1 },
          }, { session });
        }
      }
      const otp = generateDeliveryOtp();
      shopOrder.deliveryBoy = deliveryBoy._id;
      shopOrder.deliveryAssignedAt = new Date();
      shopOrder.deliveryOtpHash = hashDeliveryOtp(shopOrder._id, otp);
      shopOrder.deliveryOtpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      shopOrder.deliveryOtpAttempts = 0;
      shopOrder.deliveryOtpEmailStatus = 'not_sent';
      shopOrder.deliveryOfferStatus = 'accepted';
      shopOrder.deliveryOfferIds = [];
      shopOrder.deliveryOfferExpiresAt = null;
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


const OFFER_TTL_MS = Math.max(30, Math.min(300, Number(process.env.DELIVERY_OFFER_TTL_SECONDS) || 90)) * 1000;
const LOCATION_FRESH_MS = Math.max(60, Math.min(300, Number(process.env.DELIVERY_LOCATION_MAX_AGE_SECONDS) || 120)) * 1000;

function matchRadiusMeters() {
  const configured = Number(process.env.DELIVERY_MATCH_RADIUS_KM);
  const km = Number.isFinite(configured) && configured > 0 ? Math.min(configured, 20) : 5;
  return Math.round(km * 1000);
}

function formatAddress(address = {}) {
  return [
    address.line1, address.line2, address.landmark,
    address.city, address.state, address.postalCode,
  ].filter(Boolean).join(', ').slice(0, 350);
}

function distanceMeters(from, to) {
  if (!Array.isArray(from?.coordinates) || !Array.isArray(to?.coordinates)
    || from.coordinates.length < 2 || to.coordinates.length < 2) return null;
  const [lng1, lat1] = from.coordinates;
  const [lng2, lat2] = to.coordinates;
  const validCoordinate = (longitude, latitude) => (
    Number.isFinite(longitude) && Number.isFinite(latitude)
    && longitude >= -180 && longitude <= 180
    && latitude >= -90 && latitude <= 90
  );
  if (!validCoordinate(lng1, lat1) || !validCoordinate(lng2, lat2)) return null;
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const a = Math.min(1, Math.max(0,
    Math.sin(dLat / 2) ** 2
      + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2
  ));
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function dispatchShopOrder(shopOrderId) {
  const now = new Date();
  const shopOrder = await ShopOrder.findOne({
    _id: shopOrderId, status: 'shipped', deliveryBoy: null,
  }).populate('shop', 'name address location').populate('order', 'orderNumber').lean();
  if (!shopOrder) return { offered: 0, reason: 'order_not_dispatchable' };
  if (!shopOrder.shop?.location?.coordinates) return { offered: 0, reason: 'shop_location_missing' };
  const radius = matchRadiusMeters();
  const partners = await User.find({
    role: 'delivery_boy',
    isActive: true,
    deliveryAvailability: 'available',
    lastLocationAt: { $gte: new Date(now.getTime() - LOCATION_FRESH_MS) },
    location: { $near: { $geometry: shopOrder.shop.location, $maxDistance: radius } },
  }).select('_id location').lean();

  if (!partners.length) {
    await ShopOrder.updateOne({
      _id: shopOrder._id, status: 'shipped', deliveryBoy: null,
      $or: [
        { deliveryOfferStatus: { $ne: 'open' } },
        { deliveryOfferExpiresAt: { $lte: now } },
        { deliveryOfferExpiresAt: null },
      ],
    }, { $set: { deliveryOfferStatus: 'waiting', deliveryOfferIds: [], deliveryOfferExpiresAt: null } });
    return { offered: 0, reason: 'no_nearby_partners' };
  }

  const currentOfferValid = shopOrder.deliveryOfferStatus === 'open'
    && shopOrder.deliveryOfferExpiresAt > now;
  const alreadyOffered = new Set((currentOfferValid ? (shopOrder.deliveryOfferIds || []) : []).map(String));
  const freshPartners = partners.filter((partner) => !alreadyOffered.has(String(partner._id)));
  if (!freshPartners.length) return { offered: alreadyOffered.size, reason: 'partners_already_notified' };

  const offeredAt = currentOfferValid ? shopOrder.deliveryOfferedAt : now;
  const expiresAt = currentOfferValid ? shopOrder.deliveryOfferExpiresAt : new Date(now.getTime() + OFFER_TTL_MS);
  const offerFilter = {
    _id: shopOrder._id, status: 'shipped', deliveryBoy: null,
    ...(currentOfferValid
      ? { deliveryOfferStatus: 'open', deliveryOfferExpiresAt: { $gt: now } }
      : { $or: [{ deliveryOfferStatus: { $ne: 'open' } }, { deliveryOfferExpiresAt: { $lte: now } }, { deliveryOfferExpiresAt: null }] }),
  };
  const offerUpdate = {
    $set: {
      deliveryOfferStatus: 'open',
      deliveryOfferExpiresAt: expiresAt,
      deliveryOfferedAt: offeredAt,
      deliveryOfferRadiusMeters: radius,
      ...(!currentOfferValid ? { deliveryOfferIds: freshPartners.map((partner) => partner._id) } : {}),
    },
    ...(currentOfferValid ? { $addToSet: { deliveryOfferIds: { $each: freshPartners.map((partner) => partner._id) } } } : {}),
  };
  const saved = await ShopOrder.updateOne(offerFilter, offerUpdate);
  if (!saved.modifiedCount) return { offered: 0, reason: 'offer_changed_concurrently' };

  const notificationResults = await notificationService.notifyUsers(freshPartners.map((partner) => {
    const distance = distanceMeters(partner.location, shopOrder.shop.location);
    const distanceLabel = distance < 1000 ? distance + ' m' : (distance / 1000).toFixed(1) + ' km';
    return {
      userId: partner._id,
      type: 'delivery_offer',
      title: 'Nearby delivery available',
      message: 'Pickup: ' + String(shopOrder.shop.address || shopOrder.shop.name).slice(0, 350)
        + ' | Deliver to: ' + (formatAddress(shopOrder.deliveryAddress) || 'Address available in delivery dashboard')
        + ' | You are ' + distanceLabel + ' from pickup. Accept within '
        + Math.round(OFFER_TTL_MS / 1000) + ' seconds to claim it.',
      metadata: {
        shopOrderId: String(shopOrder._id), shopName: shopOrder.shop.name,
        shopAddress: shopOrder.shop.address || '',
        deliveryAddress: formatAddress(shopOrder.deliveryAddress),
        distanceMeters: distance, distanceType: 'partner_to_pickup',
        orderNumber: shopOrder.order?.orderNumber || '', expiresAt,
      },
      dedupeKey: 'delivery-offer:' + String(shopOrder._id) + ':' + offeredAt.getTime() + ':' + String(partner._id),
      sendEmail: false,
    };
  }));
  const notificationFailures = notificationResults.filter((result) => result.status === 'rejected');
  notificationFailures.forEach((result) => console.error('Delivery offer notification persistence failed:', result.reason?.message || result.reason));
  if (notificationFailures.length) {
    const failedPartnerIds = notificationResults.flatMap((result, index) => (
      result.status === 'rejected' ? [freshPartners[index]._id] : []
    ));
    // Release only failed recipients so the next GPS heartbeat can retry their
    // persisted notification without disturbing successful recipients or a claim.
    await ShopOrder.updateOne({
      _id: shopOrder._id, status: 'shipped', deliveryBoy: null, deliveryOfferStatus: 'open',
    }, { $pullAll: { deliveryOfferIds: failedPartnerIds } });
  }
  return {
    offered: alreadyOffered.size + freshPartners.length,
    newlyOffered: freshPartners.length,
    notificationFailures: notificationFailures.length,
    reason: notificationFailures.length ? 'notification_partial_failure' : 'offers_sent',
  };
}

async function dispatchPendingForPartner(location) {
  if (!location?.coordinates) return { nearbyShops: 0, pendingOrders: 0, offered: 0 };
  const radius = matchRadiusMeters();
  const nearbyShops = await Shop.find({
    location: { $near: { $geometry: location, $maxDistance: radius } },
  }).select('_id').lean();
  if (!nearbyShops.length) return { nearbyShops: 0, pendingOrders: 0, offered: 0 };
  const pending = await ShopOrder.find({
    shop: { $in: nearbyShops.map((shop) => shop._id) },
    status: 'shipped',
    deliveryBoy: null,
    $or: [
      { deliveryOfferStatus: { $in: ['waiting', 'open', 'expired', 'none'] } },
      { deliveryOfferStatus: { $exists: false } },
    ],
  }).sort({ createdAt: 1 }).lean();
  const results = await Promise.allSettled(pending.map((order) => dispatchShopOrder(order._id)));
  const offered = results.reduce((total, result) => total + (result.status === 'fulfilled' ? result.value.offered || 0 : 0), 0);
  const failures = results.filter((result) => result.status === 'rejected');
  failures.forEach((result) => console.error('Pending delivery match retry failed:', result.reason?.message || result.reason));
  return { nearbyShops: nearbyShops.length, pendingOrders: pending.length, offered, failures: failures.length };
}

async function updatePresence(deliveryBoyId, { latitude, longitude, availability }) {
  const activeCount = await ShopOrder.countDocuments({ deliveryBoy: deliveryBoyId, status: 'shipped' });
  if (availability === 'available' && activeCount > 0) {
    throw new AppError('Complete your current delivery before going available for another parcel.', 409);
  }
  const presenceUpdate = availability === 'available'
    ? { $set: {
      deliveryAvailability: 'available',
      location: { type: 'Point', coordinates: [longitude, latitude] },
      lastLocationAt: new Date(),
    } }
    : {
      $set: { deliveryAvailability: 'offline', lastLocationAt: null },
      $unset: { location: 1 },
    };
  const user = await User.findOneAndUpdate({
    _id: deliveryBoyId,
    role: 'delivery_boy',
    isActive: true,
    ...(availability === 'available' ? { deliveryAvailability: { $ne: 'busy' } } : {}),
  }, presenceUpdate, { new: true }).select('_id deliveryAvailability lastLocationAt').lean();
  if (!user) throw new AppError('Active delivery partner account not found.', 404);
  let matching = { nearbyShops: 0, pendingOrders: 0, offered: 0, failures: 0 };
  if (availability === 'available') {
    try {
      matching = await dispatchPendingForPartner({ type: 'Point', coordinates: [longitude, latitude] });
    } catch (error) {
      console.error('Nearby delivery matching failed:', error.message);
      matching = { ...matching, failures: 1 };
    }
  }
  return {
    availability: user.deliveryAvailability,
    lastLocationAt: user.lastLocationAt,
    matchingRadiusMeters: matchRadiusMeters(),
    matching,
  };
}

async function listDeliveryOffers(deliveryBoyId, knownPresence = null) {
  const now = new Date();
  const user = knownPresence || await User.findById(deliveryBoyId)
    .select('location deliveryAvailability lastLocationAt').lean();
  if (!user || user.deliveryAvailability !== 'available' || !user.lastLocationAt
    || Date.now() - new Date(user.lastLocationAt).getTime() >= LOCATION_FRESH_MS) return [];
  const offers = await ShopOrder.find({
    status: 'shipped', deliveryBoy: null, deliveryOfferStatus: 'open',
    deliveryOfferExpiresAt: { $gt: now }, deliveryOfferIds: deliveryBoyId,
  }).populate('shop', 'name address location').populate('order', 'orderNumber')
    .sort({ deliveryOfferedAt: -1 }).lean();
  return offers.map((order) => ({
    id: String(order._id), orderNumber: order.order?.orderNumber || '',
    shopName: order.shop?.name || 'Nearby shop', shopAddress: order.shop?.address || '',
    deliveryAddress: formatAddress(order.deliveryAddress),
    distanceMeters: distanceMeters(user.location, order.shop?.location),
    itemCount: order.items.length, subtotal: order.subtotalPaise / 100,
    expiresAt: order.deliveryOfferExpiresAt,
  }));
}

async function acceptDeliveryOffer({ deliveryBoyId, shopOrderId, ipAddress }) {
  const session = await mongoose.startSession();
  let accepted;
  let partner;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      partner = await User.findOneAndUpdate({
        _id: deliveryBoyId, role: 'delivery_boy', isActive: true,
        deliveryAvailability: 'available',
        lastLocationAt: { $gte: new Date(now.getTime() - LOCATION_FRESH_MS) },
      }, { $set: { deliveryAvailability: 'busy' } }, { new: true, session })
        .select('_id name email location');
      if (!partner) throw new AppError('You are no longer available. Turn on availability and refresh your location.', 409);

      const shopOrder = await ShopOrder.findOne({
        _id: shopOrderId, status: 'shipped', deliveryBoy: null,
        deliveryOfferStatus: 'open', deliveryOfferExpiresAt: { $gt: now },
        deliveryOfferIds: deliveryBoyId,
      }).session(session);
      if (!shopOrder) throw new AppError('Another delivery partner accepted first, or this offer has expired.', 409);

      const shop = await Shop.findById(shopOrder.shop).session(session).select('location');
      const liveDistance = distanceMeters(partner.location, shop?.location);
      if (!shop?.location || liveDistance === null || liveDistance > shopOrder.deliveryOfferRadiusMeters) {
        throw new AppError('You have moved outside this shop\'s delivery area. Refresh your location for new offers.', 409);
      }
      const otherPartnerIds = (shopOrder.deliveryOfferIds || []).filter((id) => String(id) !== String(deliveryBoyId));
      const otp = generateDeliveryOtp();
      shopOrder.deliveryBoy = partner._id;
      shopOrder.deliveryAssignedAt = now;
      shopOrder.deliveryOtpHash = hashDeliveryOtp(shopOrder._id, otp);
      shopOrder.deliveryOtpExpiresAt = new Date(now.getTime() + OTP_TTL_MS);
      shopOrder.deliveryOtpAttempts = 0;
      shopOrder.deliveryOtpEmailStatus = 'not_sent';
      shopOrder.deliveryOfferStatus = 'accepted';
      shopOrder.deliveryOfferIds = [];
      shopOrder.deliveryOfferExpiresAt = null;
      await shopOrder.save({ session });
      await AuditLog.create([{
        actor: partner._id, action: 'delivery.offer_accepted',
        resourceType: 'ShopOrder', resourceId: shopOrder._id,
        details: {
          orderId: String(shopOrder.order), shopId: String(shopOrder.shop),
          deliveryBoyId: String(partner._id), otherNotifiedPartnerCount: otherPartnerIds.length,
        },
        ipAddress,
      }], { session });
      accepted = {
        id: String(shopOrder._id), orderId: String(shopOrder.order),
        customerId: String(shopOrder.customer), otherPartnerIds, otp, assignedAt: now,
      };
    });
  } finally {
    await session.endSession();
  }

  const customer = await User.findById(accepted.customerId).select('name email isActive').lean();
  let emailSent = false;
  if (customer?.isActive && customer.email) {
    try {
      await sendTransactionalEmail({
        to: customer.email, name: customer.name,
        subject: 'Your grocery order is out for delivery — verification code',
        text: 'Your order is out for delivery. Share this one-time delivery code only after receiving your complete order: '
          + accepted.otp + '. It expires in 24 hours. Never share it over a call or before the order reaches you.',
      });
      emailSent = true;
    } catch (error) { console.error('Delivery OTP email failed:', error.message); }
  }
  await ShopOrder.updateOne({ _id: accepted.id, deliveryBoy: deliveryBoyId }, {
    $set: { deliveryOtpEmailStatus: emailSent ? 'sent' : 'failed' },
  });
  const closedOffers = accepted.otherPartnerIds.map((userId) => ({
    userId, type: 'delivery_offer_closed', title: 'Parcel already claimed',
    message: 'Another delivery partner accepted this parcel first. This offer is no longer available.',
    metadata: { shopOrderId: accepted.id },
    dedupeKey: 'delivery-offer-closed:' + accepted.id + ':' + accepted.assignedAt.getTime() + ':' + String(userId),
    sendEmail: false,
  }));
  await notificationService.notifyUsers([
    ...closedOffers,
    {
      userId: accepted.customerId, type: 'delivery_assigned',
      title: 'Your order is out for delivery',
      message: emailSent
        ? 'A delivery partner accepted your order. Your one-time verification code has been sent to your registered email.'
        : 'A delivery partner accepted your order, but the verification email could not be sent. Please contact platform support before handover.',
      metadata: { shopOrderId: accepted.id, orderId: accepted.orderId },
      dedupeKey: 'delivery-assigned:' + accepted.id + ':' + accepted.assignedAt.getTime() + ':customer',
      sendEmail: false,
    },
    {
      userId: partner._id, type: 'delivery_assigned', title: 'You claimed this delivery',
      message: 'The parcel is yours. Collect it from the shop and complete delivery using the customer OTP.',
      metadata: { shopOrderId: accepted.id, orderId: accepted.orderId },
      dedupeKey: 'delivery-assigned:' + accepted.id + ':' + accepted.assignedAt.getTime() + ':partner',
      sendEmail: false,
    },
  ]);
  return {
    shopOrderId: accepted.id, assignedAt: accepted.assignedAt,
    customerOtpEmailSent: emailSent,
    message: emailSent
      ? 'Parcel claimed successfully. Collect it from the shop and deliver it to the customer.'
      : 'Parcel claimed, but customer OTP email failed. Contact support before handover.',
  };
}

function presentDeliveryOrder(order) {
  return {
    id: String(order._id),
    orderId: String(order.order?._id || order.order),
    orderNumber: order.order?.orderNumber || '',
    status: order.status,
    shopName: order.shop?.name || 'Marketplace shop',
    shopAddress: order.shop?.address || '',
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
    .populate('shop', 'name address location')
    .populate('customer', 'name phone')
    .populate('order', 'orderNumber')
    .sort({ status: 1, deliveryAssignedAt: -1 })
    .limit(100).lean();
  return orders.map(presentDeliveryOrder);
}

async function getDashboard(deliveryBoyId) {
  const start = indiaDayStart();
  const presence = await User.findById(deliveryBoyId)
    .select('deliveryAvailability lastLocationAt location').lean();

  // A single dashboard request returns counters, assigned deliveries and offers.
  // Pending matching is retried by the partner's existing GPS heartbeat, not every
  // dashboard poll, keeping read traffic low while preserving automatic recovery.
  const [stats = {}, deliveries, offers] = await Promise.all([
    ShopOrder.aggregate([
      { $match: { deliveryBoy: new mongoose.Types.ObjectId(deliveryBoyId) } },
      { $facet: {
        active: [{ $match: { status: 'shipped' } }, { $count: 'count' }],
        completedToday: [{ $match: { status: 'delivered', deliveredAt: { $gte: start } } }, { $count: 'count' }],
        completedTotal: [{ $match: { status: 'delivered' } }, { $count: 'count' }],
        todayAssigned: [
          { $match: { status: { $in: ['shipped', 'delivered'] }, deliveryAssignedAt: { $gte: start } } },
          { $count: 'count' },
        ],
      } },
    ]).then((rows) => rows[0] || {}),
    listAssignedDeliveries(deliveryBoyId, { status: 'active' }),
    listDeliveryOffers(deliveryBoyId, presence),
  ]);
  const count = (items) => items?.[0]?.count || 0;
  return {
    summary: {
      activeDeliveries: count(stats.active),
      todayAssigned: count(stats.todayAssigned),
      completedToday: count(stats.completedToday),
      completedTotal: count(stats.completedTotal),
    },
    deliveries,
    offers,
    presence: presence ? {
      deliveryAvailability: presence.deliveryAvailability,
      lastLocationAt: presence.lastLocationAt,
    } : null,
    matchingRadiusMeters: matchRadiusMeters(),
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

  const partnerPresence = await User.findById(deliveryBoyId).select('lastLocationAt').lean();
  const nextAvailability = partnerPresence?.lastLocationAt
    && Date.now() - new Date(partnerPresence.lastLocationAt).getTime() < LOCATION_FRESH_MS ? 'available' : 'offline';
  await User.updateOne({ _id: deliveryBoyId, isActive: true, deliveryAvailability: 'busy' }, {
    $set: { deliveryAvailability: nextAvailability },
  });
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
  user.deliveryAvailability = 'offline';
  user.location = undefined;
  user.lastLocationAt = null;
  user.tokenVersion += 1;
  await user.save();
  return { requiresLogin: true };
}

module.exports = {
  createDeliveryBoy, listDeliveryBoys, assignDeliveryBoy,
  dispatchShopOrder, dispatchPendingForPartner, updatePresence, listDeliveryOffers, acceptDeliveryOffer, distanceMeters, matchRadiusMeters,
  listAssignedDeliveries, getDashboard, verifyDelivery,
  updateProfile, changePassword,
};
