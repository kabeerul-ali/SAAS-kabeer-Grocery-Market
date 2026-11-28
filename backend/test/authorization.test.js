const test = require('node:test');
const assert = require('node:assert/strict');
const { authorize } = require('../src/middleware/auth.middleware');

test('authorize allows a permitted role', () => {
  let passed = false;
  authorize('admin')({ user: { role: 'admin' } }, {}, (error) => {
    assert.equal(error, undefined);
    passed = true;
  });
  assert.equal(passed, true);
});

test('authorize rejects a role outside the allowlist', () => {
  let receivedError;
  authorize('admin')({ user: { role: 'customer' } }, {}, (error) => {
    receivedError = error;
  });
  assert.equal(receivedError.statusCode, 403);
});

test('authorize rejects unauthenticated requests', () => {
  let receivedError;
  authorize('customer')({}, {}, (error) => {
    receivedError = error;
  });
  assert.equal(receivedError.statusCode, 401);
});
