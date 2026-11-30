const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createProductSchema, updateProductSchema, inventoryAdjustmentSchema,
  listProductsSchema, categoryCreateSchema,
} = require('../src/validators/product.validators');

const categoryId = '507f1f77bcf86cd799439011';
const productId = '507f1f77bcf86cd799439012';

test('product creation accepts valid rupee price and decimal inventory', () => {
  const result = createProductSchema.safeParse({
    body: { name: 'Fresh Apples', categoryId, price: '120.50', stockQuantity: '2.5', unit: 'kg' },
    params: {}, query: {},
  });
  assert.equal(result.success, true);
  assert.equal(result.data.body.stockQuantity, 2.5);
});

test('product creation rejects missing image-independent fields and invalid unit', () => {
  const result = createProductSchema.safeParse({
    body: { name: 'A', categoryId, price: '-5', stockQuantity: '-1', unit: 'crate' },
    params: {}, query: {},
  });
  assert.equal(result.success, false);
});

test('other unit requires a custom unit label', () => {
  const result = createProductSchema.safeParse({
    body: { name: 'Special item', categoryId, price: 10, stockQuantity: 1, unit: 'other' },
    params: {}, query: {},
  });
  assert.equal(result.success, false);
});

test('inventory adjustment requires nonzero delta and a reason', () => {
  const good = inventoryAdjustmentSchema.safeParse({
    body: { adjustment: '-1.5', reason: 'Damaged stock' },
    params: { productId }, query: {},
  });
  const bad = inventoryAdjustmentSchema.safeParse({
    body: { adjustment: '0', reason: 'No change' },
    params: { productId }, query: {},
  });
  assert.equal(good.success, true);
  assert.equal(bad.success, false);
});

test('public product filters support the 100-item client catalog and bound pagination', () => {
  const good = listProductsSchema.safeParse({
    body: {}, params: {}, query: { page: '2', limit: '100', sort: 'price_asc' },
  });
  const bad = listProductsSchema.safeParse({
    body: {}, params: {}, query: { limit: '101', sort: 'unknown' },
  });
  assert.equal(good.success, true);
  assert.equal(bad.success, false);
});

test('public product search accepts coordinate pairs and rejects incomplete pairs', () => {
  const withLocation = listProductsSchema.safeParse({
    body: {}, params: {}, query: { lat: '28.6139', lng: '77.2090' },
  });
  const incomplete = listProductsSchema.safeParse({
    body: {}, params: {}, query: { lat: '28.6139' },
  });
  assert.equal(withLocation.success, true);
  assert.equal(incomplete.success, false);
});

test('category creation validates category names', () => {
  assert.equal(categoryCreateSchema.safeParse({
    body: { name: 'Fresh Vegetables' }, params: {}, query: {},
  }).success, true);
});

test('product updates accept explicit unavailable status and reject empty updates', () => {
  const good = updateProductSchema.safeParse({
    body: { isAvailable: 'false' }, params: { productId }, query: {},
  });
  const bad = updateProductSchema.safeParse({
    body: {}, params: { productId }, query: {},
  });
  assert.equal(good.success, true);
  assert.equal(good.data.body.isAvailable, false);
  assert.equal(bad.success, false);
});

test('category updates accept activation changes and reject invalid ids', () => {
  const { categoryUpdateSchema } = require('../src/validators/product.validators');
  const good = categoryUpdateSchema.safeParse({
    body: { isActive: 'false' }, params: { categoryId }, query: {},
  });
  const bad = categoryUpdateSchema.safeParse({
    body: { isActive: 'true' }, params: { categoryId: 'invalid' }, query: {},
  });
  assert.equal(good.success, true);
  assert.equal(good.data.body.isActive, false);
  assert.equal(bad.success, false);
});
