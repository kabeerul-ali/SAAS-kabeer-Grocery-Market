const test = require('node:test');
const assert = require('node:assert/strict');
const { userListSchema, userStatusSchema, productListSchema, productStatusSchema, paymentListSchema, auditListSchema, reportSchema, shopStatusSchema } = require('../src/validators/admin-platform.validators');

test('admin user listing accepts only customer and owner roles', () => {
  assert.equal(userListSchema.safeParse({ query: { role: 'customer' } }).success, true);
  assert.equal(userListSchema.safeParse({ query: { role: 'admin' } }).success, false);
});
test('admin status changes require a boolean and valid resource id', () => {
  assert.equal(userStatusSchema.safeParse({ params: { userId: '507f1f77bcf86cd799439011' }, body: { isActive: false } }).success, true);
  assert.equal(userStatusSchema.safeParse({ params: { userId: 'bad' }, body: { isActive: 'false' } }).success, false);
  assert.equal(productStatusSchema.safeParse({ params: { productId: '507f1f77bcf86cd799439011' }, body: { isActive: true } }).success, true);
});
test('admin list filters and report windows are bounded', () => {
  assert.equal(productListSchema.safeParse({ query: { status: 'inactive', page: '2', limit: '50' } }).success, true);
  assert.equal(paymentListSchema.safeParse({ query: { type: 'quota_reset', status: 'captured' } }).success, true);
  assert.equal(auditListSchema.safeParse({ query: { resourceType: 'Shop' } }).success, true);
  assert.equal(reportSchema.safeParse({ query: { days: '30' } }).success, true);
  assert.equal(reportSchema.safeParse({ query: { days: '365' } }).success, false);
  assert.equal(shopStatusSchema.safeParse({ params: { shopId: '507f1f77bcf86cd799439011' }, body: { status: 'disabled' } }).success, true);
});
