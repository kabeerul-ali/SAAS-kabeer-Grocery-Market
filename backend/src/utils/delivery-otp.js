const crypto = require('node:crypto');

function generateDeliveryOtp() {
  return crypto.randomInt(0, 1000000).toString().padStart(6, '0');
}

function hashDeliveryOtp(shopOrderId, otp, secret = process.env.JWT_SECRET) {
  if (!secret || secret.length < 32) throw new Error('A strong JWT_SECRET is required to hash delivery OTPs.');
  return crypto.createHmac('sha256', secret)
    .update(`${String(shopOrderId)}:${String(otp)}`)
    .digest('hex');
}

function verifyDeliveryOtp(shopOrderId, otp, expectedHash, secret = process.env.JWT_SECRET) {
  if (!expectedHash || !/^\d{6}$/.test(String(otp))) return false;
  const candidate = hashDeliveryOtp(shopOrderId, otp, secret);
  const expected = Buffer.from(expectedHash, 'hex');
  const actual = Buffer.from(candidate, 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

module.exports = { generateDeliveryOtp, hashDeliveryOtp, verifyDeliveryOtp };
