const test = require('node:test');
const assert = require('node:assert/strict');
const { transitions, deriveParentStatus } = require('../src/services/order-management.service');

test('shop owners and admins cannot transition shipped orders directly to delivered', () => {
  assert.deepEqual(transitions.shipped, []);
  assert.equal(transitions.confirmed.includes('shipped'), true);
  assert.equal(transitions.pending.includes('confirmed'), true);
});

test('parent order status is derived from independent shop orders', () => {
  assert.equal(deriveParentStatus([{ status: 'delivered' }, { status: 'delivered' }]), 'delivered');
  assert.equal(deriveParentStatus([{ status: 'delivered' }, { status: 'shipped' }]), 'shipped');
  assert.equal(deriveParentStatus([{ status: 'confirmed' }, { status: 'pending' }]), 'pending');
  assert.equal(deriveParentStatus([{ status: 'cancelled' }, { status: 'delivered' }]), 'delivered');
  assert.equal(deriveParentStatus([{ status: 'cancelled' }, { status: 'cancelled' }]), 'cancelled');
});
