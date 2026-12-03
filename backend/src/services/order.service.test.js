const test = require('node:test');
const assert = require('node:assert/strict');
const { matchesPhoneLast4, canAppendToPendingOrder } = require('./order.service');

test('checkout confirmation accepts only the exact last four digits of a 10-digit mobile number', () => {
  assert.equal(matchesPhoneLast4('9876543210', '3210'), true);
  assert.equal(matchesPhoneLast4('9876543210', '3211'), false);
  assert.equal(matchesPhoneLast4('123', '0123'), false);
  assert.equal(matchesPhoneLast4('', '3210'), false);
});

test('repeat checkout can append only while the parent and all shop orders remain pending', () => {
  assert.equal(canAppendToPendingOrder({ status: 'pending' }, [{ status: 'pending' }]), true);
  assert.equal(canAppendToPendingOrder({ status: 'confirmed' }, [{ status: 'pending' }]), false);
  assert.equal(canAppendToPendingOrder({ status: 'pending' }, [{ status: 'confirmed' }]), false);
  assert.equal(canAppendToPendingOrder(null, []), false);
});
