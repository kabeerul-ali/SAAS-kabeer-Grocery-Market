const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const ShopRegistration = require('../models/shop-registration.model');
const Payment = require('../models/payment.model');
const Shop = require('../models/shop.model');
const User = require('../models/user.model');
const AppError = require('../utils/app-error');
const { sendShopVerificationOtp } = require('./email.service');
const { getRazorpay } = require('./razorpay.service');

const otpHash = (otp) => crypto.createHash('sha256').update(otp).digest('hex');
const amountInPaise = () => {
  const amount = Number(process.env.SHOP_REGISTRATION_FEE || 2000);
  if (!Number.isFinite(amount) || amount <= 0) throw new AppError('Invalid SHOP_REGISTRATION_FEE configuration', 500);
  return Math.round(amount * 100);
};

async function startRegistration(input) {
  if (await User.exists({ email: input.ownerEmail })) {
    throw new AppError('An account with this email already exists. Please use another email.', 409);
  }
  const existingPending = await ShopRegistration.findOne({
    ownerEmail: input.ownerEmail,
    status: { $in: ['pending_email_verification', 'email_verified', 'payment_pending', 'processing', 'pending_approval'] },
  });
  if (existingPending) throw new AppError('A shop registration already exists for this email. Continue that registration or contact support.', 409);

  const otp = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
  const registration = await ShopRegistration.create({
    ...input,
    passwordHash: await bcrypt.hash(input.password, 12),
    otpHash: otpHash(otp),
    otpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
  try {
    await sendShopVerificationOtp(registration, otp);
  } catch (error) {
    await ShopRegistration.findByIdAndDelete(registration._id);
    throw error;
  }
  return { registrationId: registration._id.toString(), message: 'Verification code sent to the owner email. It expires in 10 minutes.' };
}

async function verifyEmail({ registrationId, otp }) {
  const registration = await ShopRegistration.findById(registrationId)
    .select('+otpHash +otpAttempts +passwordHash');
  if (!registration || registration.status !== 'pending_email_verification'
    || !registration.otpHash || !registration.otpExpiresAt || registration.otpExpiresAt < new Date()) {
    throw new AppError('Registration not found or verification code expired', 400);
  }
  if (registration.otpAttempts >= 5) throw new AppError('Too many incorrect attempts. Start registration again.', 429);

  const candidate = Buffer.from(otpHash(otp), 'hex');
  const stored = Buffer.from(registration.otpHash, 'hex');
  if (!crypto.timingSafeEqual(candidate, stored)) {
    registration.otpAttempts += 1;
    await registration.save();
    throw new AppError('Invalid verification code', 400);
  }

  registration.status = 'email_verified';
  registration.emailVerifiedAt = new Date();
  registration.otpHash = undefined;
  registration.otpExpiresAt = undefined;
  await registration.save();

  const registrationToken = jwt.sign(
    { purpose: 'shop_registration', registrationId: registration._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '30m' },
  );
  return { registrationToken, message: 'Email verified. Continue to registration payment.' };
}

async function createRegistrationPaymentOrder(registrationId) {
  const registration = await ShopRegistration.findById(registrationId);
  if (!registration || !registration.emailVerifiedAt
    || !['email_verified', 'payment_pending'].includes(registration.status)) {
    throw new AppError('Verify the owner email before creating a payment order', 400);
  }
  const amount = amountInPaise();
  const razorpay = getRazorpay();

  if (registration.paymentOrderId) {
    const existingPayment = await Payment.findOne({ providerOrderId: registration.paymentOrderId, status: 'created' });
    if (existingPayment && existingPayment.amount === amount) {
      return { orderId: existingPayment.providerOrderId, amount: existingPayment.amount, currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID };
    }
  }

  const order = await razorpay.orders.create({
    amount,
    currency: 'INR',
    receipt: `shopreg_${registration._id.toString().slice(-18)}`,
    notes: { registrationId: registration._id.toString(), purpose: 'shop_registration' },
  });
  await Payment.create({
    type: 'shop_registration',
    status: 'created',
    amount,
    currency: 'INR',
    providerOrderId: order.id,
    shopRegistration: registration._id,
  });
  registration.paymentOrderId = order.id;
  registration.status = 'payment_pending';
  await registration.save();

  return { orderId: order.id, amount, currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID };
}

async function finalizeRegistrationPayment({ orderId, paymentId, signatureVerified = false, webhook = false }) {
  const payment = await Payment.findOne({ providerOrderId: orderId, type: 'shop_registration' });
  if (!payment) throw new AppError('Registration payment order not found', 404);
  if (payment.status === 'captured') {
    const existingRegistration = await ShopRegistration.findById(payment.shopRegistration);
    return { status: existingRegistration?.status || 'pending_approval', shopId: existingRegistration?.shop || null, alreadyProcessed: true };
  }

  const razorpay = getRazorpay();
  let providerPayment;
  if (webhook) {
    providerPayment = await razorpay.payments.fetch(paymentId);
  } else {
    providerPayment = await razorpay.payments.fetch(paymentId);
  }
  if (providerPayment.order_id !== orderId || providerPayment.amount !== payment.amount
    || providerPayment.currency !== 'INR' || providerPayment.status !== 'captured') {
    throw new AppError('Payment is not captured or does not match the registration amount', 400);
  }

  if (!signatureVerified) {
    const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`).digest('hex');
    // Use constant-time comparison for the checkout signature.
    const expectedBuffer = Buffer.from(expected, 'hex');
    const suppliedBuffer = Buffer.from(arguments[0].signature || '', 'hex');
    if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
      throw new AppError('Invalid Razorpay payment signature', 400);
    }
  }

  const registration = await ShopRegistration.findById(payment.shopRegistration).select('+passwordHash');
  if (!registration) throw new AppError('Shop registration record not found', 404);
  if (registration.status === 'pending_approval' && registration.shop) {
    payment.status = 'captured';
    payment.providerPaymentId = paymentId;
    payment.capturedAt = new Date();
    await payment.save();
    return { status: registration.status, shopId: registration.shop, alreadyProcessed: true };
  }
  if (!['payment_pending', 'processing'].includes(registration.status)) {
    throw new AppError('Registration is not awaiting payment', 409);
  }

  const claimed = await ShopRegistration.findOneAndUpdate(
    { _id: registration._id, status: 'payment_pending' },
    { $set: { status: 'processing' } },
    { new: true },
  ).select('+passwordHash');
  if (!claimed) {
    const latest = await ShopRegistration.findById(registration._id);
    if (latest?.status === 'pending_approval' && latest.shop) {
      return { status: latest.status, shopId: latest.shop, alreadyProcessed: true };
    }
    throw new AppError('Registration payment is already being processed. Retry shortly.', 409);
  }

  try {
    let owner = await User.findOne({ email: claimed.ownerEmail });
    if (!owner) {
      owner = await User.create({
        name: claimed.ownerName,
        email: claimed.ownerEmail,
        phone: claimed.ownerPhone,
        password: claimed.passwordHash,
        role: 'shop_owner',
      });
    } else if (owner.role !== 'shop_owner') {
      throw new AppError('This email is already registered to a different account type', 409);
    }

    let shop = await Shop.findOne({ owner: owner._id });
    if (!shop) {
      shop = await Shop.create({
        name: claimed.shopName,
        owner: owner._id,
        address: claimed.shopAddress,
        location: { type: 'Point', coordinates: [claimed.longitude, claimed.latitude] },
        ownerName: claimed.ownerName,
        ownerEmail: claimed.ownerEmail,
        ownerPhone: claimed.ownerPhone,
        gstNumber: claimed.gstNumber || null,
        registrationStatus: 'pending_approval',
        isActive: false,
        isAcceptingOrders: false,
        registrationPayment: payment._id,
      });
    }

    payment.status = 'captured';
    payment.providerPaymentId = paymentId;
    payment.capturedAt = new Date();
    payment.shop = shop._id;
    await payment.save();

    claimed.owner = owner._id;
    claimed.shop = shop._id;
    claimed.status = 'pending_approval';
    claimed.passwordHash = undefined;
    await claimed.save();

    return { status: 'pending_approval', shopId: shop._id.toString(), message: 'Payment verified. Your shop registration is awaiting administrator approval.' };
  } catch (error) {
    await ShopRegistration.findByIdAndUpdate(claimed._id, { $set: { status: 'payment_pending' } });
    throw error;
  }
}

async function verifyRegistrationPayment(input) {
  const payment = await Payment.findOne({ providerOrderId: input.razorpay_order_id, type: 'shop_registration' });
  if (!payment) throw new AppError('Registration payment order not found', 404);
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
    .update(`${input.razorpay_order_id}|${input.razorpay_payment_id}`).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const suppliedBuffer = Buffer.from(input.razorpay_signature, 'hex');
  if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    throw new AppError('Invalid Razorpay payment signature', 400);
  }
  return finalizeRegistrationPayment({
    orderId: input.razorpay_order_id,
    paymentId: input.razorpay_payment_id,
    signatureVerified: true,
  });
}

async function handleRegistrationWebhook(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw new AppError('RAZORPAY_WEBHOOK_SECRET is not configured', 503);
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const suppliedBuffer = Buffer.from(signature || '', 'hex');
  if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    throw new AppError('Invalid Razorpay webhook signature', 400);
  }
  const event = JSON.parse(rawBody.toString('utf8'));
  if (event.event !== 'payment.captured') return { ignored: true };
  const entity = event.payload?.payment?.entity;
  if (!entity?.order_id || !entity?.id) return { ignored: true };
  return finalizeRegistrationPayment({
    orderId: entity.order_id,
    paymentId: entity.id,
    signatureVerified: true,
    webhook: true,
  });
}

module.exports = { startRegistration, verifyEmail, createRegistrationPaymentOrder, verifyRegistrationPayment, handleRegistrationWebhook };
