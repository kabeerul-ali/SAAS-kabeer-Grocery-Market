const test = require('node:test');
const assert = require('node:assert/strict');
const { listShopsSchema, approveShopSchema, rejectShopSchema } = require('../src/validators/admin.validators');

test('admin shop list defaults to pending approvals and bounded pagination', () => {
  const result = listShopsSchema.safeParse({ body: {}, params: {}, query: {} });
  assert.equal(result.success, true);
  assert.equal(result.data.query.status, 'pending_approval');
  assert.equal(result.data.query.page, 1);
  assert.equal(result.data.query.limit, 20);
});

test('admin shop list rejects unsupported status and excessive page size', () => {
  assert.equal(listShopsSchema.safeParse({ body: {}, params: {}, query: { status: 'all' } }).success, true);
  assert.equal(listShopsSchema.safeParse({ body: {}, params: {}, query: { status: 'unknown' } }).success, false);
  assert.equal(listShopsSchema.safeParse({ body: {}, params: {}, query: { limit: '1000' } }).success, false);
});

test('admin approval requires a valid shop id', () => {
  assert.equal(approveShopSchema.safeParse({ body: {}, params: { shopId: '507f1f77bcf86cd799439011' }, query: {} }).success, true);
  assert.equal(approveShopSchema.safeParse({ body: {}, params: { shopId: 'invalid' }, query: {} }).success, false);
});

test('admin rejection requires a meaningful reason', () => {
  assert.equal(rejectShopSchema.safeParse({ body: { reason: 'Documents are incomplete' }, params: { shopId: '507f1f77bcf86cd799439011' }, query: {} }).success, true);
  assert.equal(rejectShopSchema.safeParse({ body: { reason: 'No' }, params: { shopId: '507f1f77bcf86cd799439011' }, query: {} }).success, false);
});
