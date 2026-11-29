const test = require('node:test');
const assert = require('node:assert/strict');
const { userListSchema, userStatusSchema, productListSchema, productStatusSchema, paymentListSchema, auditListSchema, reportSchema, shopStatusSchema } = require('../src/validators/admin-platform.validators');

test('admin user listing accepts only customer and owner roles', () => {
  assert.equal(userListSchema.safeParse({ body: {}, params: {}, query: { role: 'customer' } }).success, true);
  assert.equal(userListSchema.safeParse({ body: {}, params: {}, query: { role: 'admin' } }).success, false);
});
test('admin status changes require a boolean and valid resource id', () => {
  assert.equal(userStatusSchema.safeParse({ params: { userId: '507f1f77bcf86cd799439011' }, body: { isActive: false }, query: {} }).success, true);
  assert.equal(userStatusSchema.safeParse({ params: { userId: 'bad' }, body: { isActive: 'false' }, query: {} }).success, false);
  assert.equal(productStatusSchema.safeParse({ params: { productId: '507f1f77bcf86cd799439011' }, body: { isActive: true }, query: {} }).success, true);
});
test('admin list filters and report windows are bounded', () => {
  assert.equal(productListSchema.safeParse({ body: {}, params: {}, query: { status: 'inactive', page: '2', limit: '50' } }).success, true);
  assert.equal(paymentListSchema.safeParse({ body: {}, params: {}, query: { type: 'quota_reset', status: 'captured' } }).success, true);
  assert.equal(auditListSchema.safeParse({ body: {}, params: {}, query: { resourceType: 'Shop' } }).success, true);
  assert.equal(reportSchema.safeParse({ body: {}, params: {}, query: { days: '30' } }).success, true);
  assert.equal(reportSchema.safeParse({ body: {}, params: {}, query: { days: '365' } }).success, false);
  assert.equal(shopStatusSchema.safeParse({ params: { shopId: '507f1f77bcf86cd799439011' }, body: { status: 'disabled' }, query: {} }).success, true);
});
