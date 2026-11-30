const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createReviewSchema, updateReviewSchema, publicProductReviewsSchema,
  adminReviewListSchema, moderationSchema,
} = require('../validators/review.validators');

const id = '507f1f77bcf86cd799439011';

test('product review requires a delivered shop-order reference, product and integer rating', () => {
  assert.equal(createReviewSchema.safeParse({ body: {
    shopOrderId: id, type: 'product', productId: id, rating: 5, text: 'Fresh quality',
  } }).success, true);
  assert.equal(createReviewSchema.safeParse({ body: {
    shopOrderId: id, type: 'product', rating: 5,
  } }).success, false);
  assert.equal(createReviewSchema.safeParse({ body: {
    shopOrderId: id, type: 'product', productId: id, rating: 5.5,
  } }).success, false);
});

test('shop review does not require a product reference', () => {
  assert.equal(createReviewSchema.safeParse({ body: {
    shopOrderId: id, type: 'shop', rating: 4,
  } }).success, true);
});

test('review updates require at least one valid editable field', () => {
  assert.equal(updateReviewSchema.safeParse({ params: { reviewId: id }, body: { rating: 3 } }).success, true);
  assert.equal(updateReviewSchema.safeParse({ params: { reviewId: id }, body: {} }).success, false);
  assert.equal(updateReviewSchema.safeParse({ params: { reviewId: 'invalid' }, body: { text: 'Useful' } }).success, false);
});

test('public review pagination is bounded and defaults correctly', () => {
  const result = publicProductReviewsSchema.safeParse({ params: { productId: id }, query: {} });
  assert.equal(result.success, true);
  assert.equal(result.data.query.page, 1);
  assert.equal(result.data.query.limit, 20);
  assert.equal(publicProductReviewsSchema.safeParse({ params: { productId: id }, query: { limit: '1000' } }).success, false);
});

test('admin review filters and moderation actions accept only supported values', () => {
  assert.equal(adminReviewListSchema.safeParse({ query: { status: 'hidden', type: 'shop', page: '1' } }).success, true);
  assert.equal(adminReviewListSchema.safeParse({ query: { status: 'pending' } }).success, false);
  assert.equal(moderationSchema.safeParse({ params: { reviewId: id }, body: { status: 'hidden', reason: 'Personal information' } }).success, true);
  assert.equal(moderationSchema.safeParse({ params: { reviewId: id }, body: { status: 'approved' } }).success, false);
});
