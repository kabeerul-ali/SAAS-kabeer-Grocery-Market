const test = require('node:test');
const assert = require('node:assert/strict');
const { generateDeliveryOtp, hashDeliveryOtp, verifyDeliveryOtp } = require('../src/utils/delivery-otp');

const secret = 'test-secret-with-more-than-thirty-two-characters';
const shopOrderId = '507f1f77bcf86cd799439011';

test('generated delivery OTP is always six numeric digits', () => {
  for (let index = 0; index < 20; index += 1) {
    assert.match(generateDeliveryOtp(), /^\d{6}$/);
  }
});

test('delivery OTP is stored as a keyed hash and verifies only for its order', () => {
  const otp = '012345';
  const hash = hashDeliveryOtp(shopOrderId, otp, secret);
  assert.notEqual(hash, otp);
  assert.match(hash, /^[a-f\d]{64}$/);
  assert.equal(verifyDeliveryOtp(shopOrderId, otp, hash, secret), true);
  assert.equal(verifyDeliveryOtp('507f1f77bcf86cd799439012', otp, hash, secret), false);
  assert.equal(verifyDeliveryOtp(shopOrderId, '999999', hash, secret), false);
  assert.equal(verifyDeliveryOtp(shopOrderId, '12345', hash, secret), false);
});
