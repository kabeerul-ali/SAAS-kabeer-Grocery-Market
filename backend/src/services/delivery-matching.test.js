const test = require('node:test');
const assert = require('node:assert/strict');
const { distanceMeters, matchRadiusMeters } = require('./delivery.service');

test('delivery distance uses GeoJSON [longitude, latitude] coordinates', () => {
  const origin = { type: 'Point', coordinates: [77.0, 28.0] };
  assert.equal(distanceMeters(origin, origin), 0);
  const oneLatitudeDegree = distanceMeters(origin, { type: 'Point', coordinates: [77.0, 29.0] });
  assert.ok(oneLatitudeDegree > 111000 && oneLatitudeDegree < 111300);
});

test('delivery distance safely rejects missing or malformed coordinates', () => {
  assert.equal(distanceMeters(null, { coordinates: [77, 28] }), null);
  assert.equal(distanceMeters({ coordinates: [77] }, { coordinates: [77, 28] }), null);
  assert.equal(distanceMeters({ coordinates: [Number.NaN, 28] }, { coordinates: [77, 28] }), null);
  assert.equal(distanceMeters({ coordinates: [181, 28] }, { coordinates: [77, 28] }), null);
});

test('delivery matching radius defaults to five kilometres and clamps unsafe values', () => {
  const original = process.env.DELIVERY_MATCH_RADIUS_KM;
  delete process.env.DELIVERY_MATCH_RADIUS_KM;
  assert.equal(matchRadiusMeters(), 5000);
  process.env.DELIVERY_MATCH_RADIUS_KM = '2.5';
  assert.equal(matchRadiusMeters(), 2500);
  process.env.DELIVERY_MATCH_RADIUS_KM = '100';
  assert.equal(matchRadiusMeters(), 20000);
  if (original === undefined) delete process.env.DELIVERY_MATCH_RADIUS_KM;
  else process.env.DELIVERY_MATCH_RADIUS_KM = original;
});

test('delivery presence validation requires bounded GPS coordinates and an explicit state', () => {
  const { presenceSchema } = require('../validators/delivery.validators');
  const valid = { body: { latitude: 28.4, longitude: 77.3, availability: 'available' }, params: {}, query: {} };
  assert.equal(presenceSchema.parse(valid).body.availability, 'available');
  assert.throws(() => presenceSchema.parse({
    body: { latitude: 120, longitude: 77.3, availability: 'available' }, params: {}, query: {},
  }));
  assert.throws(() => presenceSchema.parse({
    body: { latitude: 28.4, longitude: 77.3, availability: 'busy' }, params: {}, query: {},
  }));
});
