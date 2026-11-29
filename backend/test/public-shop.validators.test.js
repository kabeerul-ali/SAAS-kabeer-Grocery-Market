const test = require('node:test');
const assert = require('node:assert/strict');
const { nearbyShopsSchema, publicShopSchema } = require('../src/validators/public-shop.validators');

const shopId = '507f1f77bcf86cd799439011';

test('nearby shop search accepts valid latitude and longitude', () => {
  const result = nearbyShopsSchema.safeParse({
    body: {}, params: {}, query: { lat: '28.6139', lng: '77.2090' },
  });
  assert.equal(result.success, true);
  assert.equal(result.data.query.lat, 28.6139);
  assert.equal(result.data.query.lng, 77.209);
});

test('nearby shop search rejects missing or out-of-range coordinates', () => {
  assert.equal(nearbyShopsSchema.safeParse({ body: {}, params: {}, query: { lat: '91', lng: '77' } }).success, false);
  assert.equal(nearbyShopsSchema.safeParse({ body: {}, params: {}, query: { lat: '28' } }).success, false);
});

test('public shop detail requires a valid Mongo identifier', () => {
  assert.equal(publicShopSchema.safeParse({ body: {}, params: { shopId }, query: {} }).success, true);
  assert.equal(publicShopSchema.safeParse({ body: {}, params: { shopId: 'bad-id' }, query: {} }).success, false);
});
