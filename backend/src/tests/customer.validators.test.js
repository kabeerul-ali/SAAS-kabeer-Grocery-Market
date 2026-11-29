const test = require('node:test');
const assert = require('node:assert/strict');
const {
  updateProfileSchema, changePasswordSchema, customerOrderCancelSchema,
} = require('../validators/customer.validators');

const id = '507f1f77bcf86cd799439011';

test('customer profile accepts a valid name and Indian phone or blank phone', () => {
  assert.equal(updateProfileSchema.safeParse({ body: { name: 'Kabeer Ali', phone: '9876543210' } }).success, true);
  assert.equal(updateProfileSchema.safeParse({ body: { name: 'Kabeer Ali', phone: '' } }).success, true);
  assert.equal(updateProfileSchema.safeParse({ body: { name: 'A', phone: '123' } }).success, false);
});

test('customer password change requires current and strong new password', () => {
  assert.equal(changePasswordSchema.safeParse({ body: { currentPassword: 'oldPassword1', newPassword: 'newPassword2' } }).success, true);
  assert.equal(changePasswordSchema.safeParse({ body: { currentPassword: 'samePassword', newPassword: 'samePassword' } }).success, false);
  assert.equal(changePasswordSchema.safeParse({ body: { currentPassword: 'old', newPassword: 'short' } }).success, false);
});

test('customer cancellation requires valid parent and shop order identifiers', () => {
  assert.equal(customerOrderCancelSchema.safeParse({ params: { orderId: id, shopOrderId: id } }).success, true);
  assert.equal(customerOrderCancelSchema.safeParse({ params: { orderId: id, shopOrderId: 'invalid' } }).success, false);
});
