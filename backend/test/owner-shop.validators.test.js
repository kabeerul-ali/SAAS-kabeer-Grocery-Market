const test = require('node:test');
const assert = require('node:assert/strict');
const { updateOwnerShopSchema, acceptanceSchema, analyticsSchema } = require('../src/validators/owner-shop.validators');

test('owner shop profile accepts valid partial profile updates', () => {
  const result = updateOwnerShopSchema.safeParse({
    body: { name: 'Fresh Mart', ownerPhone: '+91 9876543210', latitude: '28.4', longitude: '77.1' },
  });
  assert.equal(result.success, true);
  assert.equal(result.data.body.latitude, 28.4);
  assert.equal(result.data.body.longitude, 77.1);
});

test('owner shop profile rejects invalid coordinates, phone and empty updates', () => {
  assert.equal(updateOwnerShopSchema.safeParse({ body: { latitude: '91' } }).success, false);
  assert.equal(updateOwnerShopSchema.safeParse({ body: { ownerPhone: 'abc' } }).success, false);
  assert.equal(updateOwnerShopSchema.safeParse({ body: {} }).success, false);
});

test('owner order acceptance requires an explicit boolean', () => {
  assert.equal(acceptanceSchema.safeParse({ body: { isAcceptingOrders: false } }).success, true);
  assert.equal(acceptanceSchema.safeParse({ body: { isAcceptingOrders: 'false' } }).success, false);
});

test('owner analytics period is restricted to supported windows', () => {
  const result = analyticsSchema.safeParse({ body: {}, params: {}, query: { days: '90' } });
  assert.equal(result.success, true);
  assert.equal(result.data.query.days, 90);
  assert.equal(analyticsSchema.safeParse({ body: {}, params: {}, query: { days: '365' } }).success, false);
});
