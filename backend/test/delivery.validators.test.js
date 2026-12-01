const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createDeliveryBoySchema, listDeliveryBoysSchema, assignDeliverySchema,
  deliveryOrderListSchema, verifyDeliverySchema,
} = require('../src/validators/delivery.validators');

const id = '507f1f77bcf86cd799439011';
const validRequest = (body = {}, params = {}, query = {}) => ({ body, params, query });
const { ownerOrderStatusSchema } = require('../src/validators/order-management.validators');

test('delivery partner creation normalizes email and accepts optional phone', () => {
  const result = createDeliveryBoySchema.safeParse(validRequest({ name: 'Delivery Partner', email: 'PARTNER@EXAMPLE.COM ' }));
  assert.equal(result.success, true);
  assert.equal(result.data.body.email, 'partner@example.com');
});

test('delivery partner creation rejects invalid email and short name', () => {
  assert.equal(createDeliveryBoySchema.safeParse(validRequest({ name: 'A', email: 'bad' })).success, false);
});

test('admin delivery assignment requires valid shop order and delivery boy ids', () => {
  assert.equal(assignDeliverySchema.safeParse({ body: { deliveryBoyId: id }, params: { shopOrderId: id }, query: {} }).success, true);
  assert.equal(assignDeliverySchema.safeParse({ body: { deliveryBoyId: 'bad' }, params: { shopOrderId: id }, query: {} }).success, false);
});

test('delivery list accepts only supported delivery tabs', () => {
  assert.equal(deliveryOrderListSchema.safeParse({ body: {}, params: {}, query: { status: 'active' } }).success, true);
  assert.equal(deliveryOrderListSchema.safeParse({ body: {}, params: {}, query: { status: 'cancelled' } }).success, false);
});

test('delivery confirmation requires exactly six numeric digits', () => {
  assert.equal(verifyDeliverySchema.safeParse({ body: { otp: '012345' }, params: { shopOrderId: id }, query: {} }).success, true);
  assert.equal(verifyDeliverySchema.safeParse({ body: { otp: '12AB45' }, params: { shopOrderId: id }, query: {} }).success, false);
  assert.equal(verifyDeliverySchema.safeParse({ body: { otp: '12345' }, params: { shopOrderId: id }, query: {} }).success, false);
});


test('delivery partner phone is optional and may be left blank', () => {
  assert.equal(createDeliveryBoySchema.safeParse(validRequest({ name: 'Delivery Partner', email: 'partner@example.com', phone: '' })).success, true);
});

test('owner/admin order status validator does not permit direct delivered status', () => {
  assert.equal(ownerOrderStatusSchema.safeParse({
    body: { status: 'shipped' }, params: { shopOrderId: id }, query: {},
  }).success, true);
  assert.equal(ownerOrderStatusSchema.safeParse({
    body: { status: 'delivered' }, params: { shopOrderId: id }, query: {},
  }).success, false);
});
