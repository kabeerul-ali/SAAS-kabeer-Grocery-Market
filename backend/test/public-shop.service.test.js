const test = require('node:test');
const assert = require('node:assert/strict');
const { configuredRadiusKm } = require('../src/services/public-shop.service');

test('marketplace radius defaults to five kilometres', () => {
  const previous = process.env.SHOP_SEARCH_RADIUS_KM;
  delete process.env.SHOP_SEARCH_RADIUS_KM;
  assert.equal(configuredRadiusKm(), 5);
  if (previous === undefined) delete process.env.SHOP_SEARCH_RADIUS_KM;
  else process.env.SHOP_SEARCH_RADIUS_KM = previous;
});

test('marketplace radius respects valid configuration and caps unsafe values', () => {
  const previous = process.env.SHOP_SEARCH_RADIUS_KM;
  try {
    process.env.SHOP_SEARCH_RADIUS_KM = '3.5';
    assert.equal(configuredRadiusKm(), 3.5);
    process.env.SHOP_SEARCH_RADIUS_KM = '100';
    assert.equal(configuredRadiusKm(), 50);
    process.env.SHOP_SEARCH_RADIUS_KM = 'invalid';
    assert.equal(configuredRadiusKm(), 5);
  } finally {
    if (previous === undefined) delete process.env.SHOP_SEARCH_RADIUS_KM;
    else process.env.SHOP_SEARCH_RADIUS_KM = previous;
  }
});
