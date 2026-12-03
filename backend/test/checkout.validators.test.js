const test = require('node:test');
const assert = require('node:assert/strict');
const { createAddressSchema, updateAddressSchema, addressIdSchema, checkoutSchema, orderIdSchema } = require('../src/validators/checkout.validators');
const id = '507f1f77bcf86cd799439011';
const address = {
  recipientName: 'Test Customer', phone: '9876543210', line1: 'House 12, Sector 89',
  city: 'Faridabad', state: 'Haryana', postalCode: '121002',
};
const validRequest = (body, params = {}, query = {}) => ({ body, params, query });

test('delivery address accepts a valid Indian address and PIN', () => {
  assert.equal(createAddressSchema.safeParse(validRequest(address)).success, true);
});
test('delivery address rejects invalid phone and PIN codes', () => {
  assert.equal(createAddressSchema.safeParse(validRequest({ ...address, phone: '12345' })).success, false);
  assert.equal(createAddressSchema.safeParse(validRequest({ ...address, postalCode: '12100' })).success, false);
});
test('address update validates address identifier and partial fields', () => {
  assert.equal(updateAddressSchema.safeParse(validRequest({ label: 'Office' }, { addressId: id })).success, true);
  assert.equal(updateAddressSchema.safeParse(validRequest({ label: 'Office' }, { addressId: 'bad' })).success, false);
  assert.equal(addressIdSchema.safeParse(validRequest({}, { addressId: id })).success, true);
});
test('COD checkout requires address, idempotency key, COD method and phone confirmation', () => {
  const body = { addressId: id, idempotencyKey: 'checkout_request_123456', paymentMethod: 'cod', phoneLast4: '3210' };
  assert.equal(checkoutSchema.safeParse(validRequest(body)).success, true);
  assert.equal(checkoutSchema.safeParse(validRequest({ ...body, phoneLast4: undefined })).success, false);
  assert.equal(checkoutSchema.safeParse(validRequest({ ...body, phoneLast4: '123' })).success, false);
  assert.equal(checkoutSchema.safeParse(validRequest({ ...body, paymentMethod: 'razorpay' })).success, false);
  assert.equal(checkoutSchema.safeParse(validRequest({ ...body, idempotencyKey: 'short' })).success, false);
});
test('customer order detail validates Mongo identifier', () => {
  assert.equal(orderIdSchema.safeParse(validRequest({}, { orderId: id })).success, true);
  assert.equal(orderIdSchema.safeParse(validRequest({}, { orderId: 'bad' })).success, false);
});
