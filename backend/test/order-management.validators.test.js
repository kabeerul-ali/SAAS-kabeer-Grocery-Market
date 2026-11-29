const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ownerOrderListSchema, ownerOrderStatusSchema, ownerOrderIdSchema, adminOrderListSchema,
} = require('../src/validators/order-management.validators');
const { transitions, deriveParentStatus, derivePaymentStatus } = require('../src/services/order-management.service');

const validId = '507f1f77bcf86cd799439011';
const validRequest = (body = {}, params = {}, query = {}) => ({ body, params, query });

test('owner order list accepts supported status and bounded pagination', () => {
  const result = ownerOrderListSchema.safeParse(validRequest({}, {}, { status: 'pending', page: '2', limit: '25' }));
  assert.equal(result.success, true);
  assert.equal(result.data.query.page, 2);
});

test('owner order list rejects unknown status and excessive page size', () => {
  assert.equal(ownerOrderListSchema.safeParse(validRequest({}, {}, { status: 'processing' })).success, false);
  assert.equal(ownerOrderListSchema.safeParse(validRequest({}, {}, { limit: '500' })).success, false);
});

test('owner status update accepts only permitted target statuses and valid identifiers', () => {
  assert.equal(ownerOrderStatusSchema.safeParse(validRequest({ status: 'confirmed' }, { shopOrderId: validId })).success, true);
  assert.equal(ownerOrderStatusSchema.safeParse(validRequest({ status: 'collected' }, { shopOrderId: validId })).success, false);
  assert.equal(ownerOrderStatusSchema.safeParse(validRequest({ status: 'delivered' }, { shopOrderId: 'bad' })).success, false);
});

test('COD collection endpoint validates shop order identifier', () => {
  assert.equal(ownerOrderIdSchema.safeParse(validRequest({}, { shopOrderId: validId })).success, true);
  assert.equal(ownerOrderIdSchema.safeParse(validRequest({}, { shopOrderId: 'bad' })).success, false);
});

test('admin order filters accept supported status and payment state', () => {
  assert.equal(adminOrderListSchema.safeParse(validRequest({}, {}, { status: 'shipped', paymentStatus: 'partially_collected' })).success, true);
  assert.equal(adminOrderListSchema.safeParse(validRequest({}, {}, { paymentStatus: 'failed' })).success, false);
});

test('shop order transition policy prevents skipping fulfillment steps', () => {
  assert.deepEqual(transitions.pending, ['confirmed', 'cancelled']);
  assert.deepEqual(transitions.confirmed, ['shipped', 'cancelled']);
  assert.deepEqual(transitions.shipped, ['delivered']);
  assert.deepEqual(transitions.delivered, []);
});

test('parent status derives from independent shop orders', () => {
  assert.equal(deriveParentStatus([{ status: 'delivered' }, { status: 'cancelled' }]), 'delivered');
  assert.equal(deriveParentStatus([{ status: 'cancelled' }, { status: 'cancelled' }]), 'cancelled');
  assert.equal(deriveParentStatus([{ status: 'confirmed' }, { status: 'pending' }]), 'pending');
  assert.equal(deriveParentStatus([]), 'pending');
});

test('parent COD state distinguishes unpaid, partially collected and fully collected', () => {
  assert.equal(derivePaymentStatus([{ paymentStatus: 'pending' }, { paymentStatus: 'pending' }]), 'pending');
  assert.equal(derivePaymentStatus([{ paymentStatus: 'collected' }, { paymentStatus: 'pending' }]), 'partially_collected');
  assert.equal(derivePaymentStatus([{ paymentStatus: 'collected' }, { paymentStatus: 'collected' }]), 'collected');
  assert.equal(derivePaymentStatus([{ status: 'delivered', paymentStatus: 'collected' }, { status: 'cancelled', paymentStatus: 'pending' }]), 'collected');
});
