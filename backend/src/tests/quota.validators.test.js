const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createResetOrderSchema, verifyResetPaymentSchema, adminQuotaListSchema,
} = require('../validators/quota.validators');

test('quota reset order request accepts an empty body', () => {
  assert.equal(createResetOrderSchema.safeParse({ body: {} }).success, true);
});
test('quota reset verification requires Razorpay identifiers and signature', () => {
  assert.equal(verifyResetPaymentSchema.safeParse({ body: {
    razorpay_order_id: 'order_12345', razorpay_payment_id: 'pay_12345', razorpay_signature: 'a'.repeat(64),
  } }).success, true);
  assert.equal(verifyResetPaymentSchema.safeParse({ body: {
    razorpay_order_id: 'order_12345', razorpay_payment_id: 'pay_12345', razorpay_signature: 'bad',
  } }).success, false);
});
test('admin quota filters accept only supported status and bounded pagination', () => {
  assert.equal(adminQuotaListSchema.safeParse({ query: { page: '1', limit: '50', status: 'exhausted' } }).success, true);
  assert.equal(adminQuotaListSchema.safeParse({ query: { page: '0', limit: '500', status: 'unknown' } }).success, false);
});
