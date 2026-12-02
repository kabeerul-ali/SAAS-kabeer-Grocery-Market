const test = require('node:test');
const assert = require('node:assert/strict');
const { isAllowedLoginRole } = require('./auth.service');

test('customer login audience accepts only customer accounts', () => {
  assert.equal(isAllowedLoginRole('customer', 'customer'), true);
  assert.equal(isAllowedLoginRole('admin', 'customer'), false);
  assert.equal(isAllowedLoginRole('shop_owner', 'customer'), false);
  assert.equal(isAllowedLoginRole('delivery_boy', 'customer'), false);
});

test('staff login audience accepts admin, shop owner and delivery partner accounts', () => {
  assert.equal(isAllowedLoginRole('admin', 'staff'), true);
  assert.equal(isAllowedLoginRole('shop_owner', 'staff'), true);
  assert.equal(isAllowedLoginRole('delivery_boy', 'staff'), true);
  assert.equal(isAllowedLoginRole('customer', 'staff'), false);
});

test('unknown login audiences never authenticate any role', () => {
  for (const role of ['customer', 'admin', 'shop_owner', 'delivery_boy']) {
    assert.equal(isAllowedLoginRole(role, 'unknown'), false);
  }
});
