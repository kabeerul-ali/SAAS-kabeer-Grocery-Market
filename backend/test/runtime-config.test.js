const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseAllowedOrigins, isOriginAllowed, parseTrustProxy, validateRuntimeConfig,
} = require('../src/config/runtime');

test('development CORS permits configured origins and local Vite fallback ports', () => {
  const env = { NODE_ENV: 'development', FRONTEND_URL: 'http://localhost:5173' };
  assert.deepEqual(parseAllowedOrigins(env), ['http://localhost:5173']);
  assert.equal(isOriginAllowed('http://localhost:5174', env), true);
  assert.equal(isOriginAllowed('https://attacker.example', env), false);
  assert.equal(isOriginAllowed(undefined, env), true);
});

test('CORS origins reject paths, wildcards and malformed values', () => {
  for (const value of ['https://app.example.com/path', '*', 'not-a-url']) {
    assert.throws(() => parseAllowedOrigins({ NODE_ENV: 'production', FRONTEND_URL: value }));
  }
});

test('production CORS accepts only exact HTTPS frontend origins', () => {
  const env = { NODE_ENV: 'production', FRONTEND_URL: 'https://app.example.com,https://admin.example.com' };
  assert.equal(isOriginAllowed('https://app.example.com', env), true);
  assert.equal(isOriginAllowed('http://app.example.com', env), false);
  assert.equal(isOriginAllowed('https://evil.example', env), false);
});

test('trusted proxy configuration requires a bounded explicit hop count', () => {
  assert.equal(parseTrustProxy(undefined), false);
  assert.equal(parseTrustProxy('false'), false);
  assert.equal(parseTrustProxy('true'), 1);
  assert.equal(parseTrustProxy('2'), 2);
  assert.throws(() => parseTrustProxy('11'));
  assert.throws(() => parseTrustProxy('all'));
});

test('production runtime config requires HTTPS origin and external integrations', () => {
  const complete = {
    NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), MONGODB_URI: 'mongodb+srv://example',
    FRONTEND_URL: 'https://app.example.com',
    RAZORPAY_KEY_ID: 'rzp_live_x', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'webhook',
    CLOUDINARY_CLOUD_NAME: 'cloud', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret',
    EMAIL_HOST: 'smtp.example.com', EMAIL_PORT: '587', EMAIL_USER: 'mailer', EMAIL_PASS: 'secret',
    EMAIL_FROM: 'FreshLocal <no-reply@example.com>',
  };
  assert.equal(validateRuntimeConfig(complete), true);
  assert.throws(() => validateRuntimeConfig({ ...complete, FRONTEND_URL: 'http://app.example.com' }), /HTTPS/);
  assert.throws(() => validateRuntimeConfig({ ...complete, RAZORPAY_WEBHOOK_SECRET: '' }), /RAZORPAY_WEBHOOK_SECRET/);\n  assert.throws(() => validateRuntimeConfig({ ...complete, JWT_SECRET: 'replace_with_a_long_random_secret_at_least_32_characters' }), /placeholder/);\n  assert.throws(() => validateRuntimeConfig({ ...complete, MONGODB_URI: 'mongodb://127.0.0.1:27017/local' }), /localhost/);
});

test('runtime config always requires a strong JWT secret and MongoDB URI', () => {
  assert.throws(() => validateRuntimeConfig({ NODE_ENV: 'test', JWT_SECRET: 'short' }), /JWT_SECRET/);
});
