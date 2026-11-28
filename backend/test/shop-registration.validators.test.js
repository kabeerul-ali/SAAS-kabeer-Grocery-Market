const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startRegistrationSchema,
  verifyEmailSchema,
  verifyPaymentSchema,
} = require('../src/validators/shop-registration.validators');

const validRegistration = {
  shopName: 'Green Basket',
  shopAddress: '12 Market Road, Sector 15, Faridabad',
  latitude: 28.4089,
  longitude: 77.3178,
  ownerName: 'Shop Owner',
  ownerEmail: 'OWNER@EXAMPLE.COM',
  ownerPhone: '+91 9876543210',
  password: 'StrongPass123',
};

test('shop registration accepts required details and normalizes owner email', () => {
  const result = startRegistrationSchema.safeParse({ body: validRegistration });
  assert.equal(result.success, true);
  assert.equal(result.data.body.ownerEmail, 'owner@example.com');
});

test('shop registration rejects invalid coordinates, phone and password', () => {
  const result = startRegistrationSchema.safeParse({
    body: { ...validRegistration, latitude: 120, ownerPhone: '12', password: 'short' },
  });
  assert.equal(result.success, false);
});

test('shop registration accepts optional GST omission', () => {
  assert.equal(startRegistrationSchema.safeParse({ body: validRegistration }).success, true);
});

test('email verification requires a Mongo id and six digit code', () => {
  assert.equal(verifyEmailSchema.safeParse({
    body: { registrationId: '507f1f77bcf86cd799439011', otp: '123456' },
  }).success, true);
  assert.equal(verifyEmailSchema.safeParse({
    body: { registrationId: 'invalid', otp: '123' },
  }).success, false);
});

test('payment verification requires Razorpay order, payment and signature fields', () => {
  assert.equal(verifyPaymentSchema.safeParse({
    body: {
      razorpay_order_id: 'order_123456',
      razorpay_payment_id: 'pay_123456',
      razorpay_signature: 'a'.repeat(64),
    },
  }).success, true);
  assert.equal(verifyPaymentSchema.safeParse({
    body: { razorpay_order_id: 'order_123456' },
  }).success, false);
});
