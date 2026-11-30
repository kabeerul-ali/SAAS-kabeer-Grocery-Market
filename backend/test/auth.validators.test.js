const test = require('node:test');
const assert = require('node:assert/strict');
const {
  registrationOtpRequestSchema,
  verifyRegistrationOtpSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} = require('../src/validators/auth.validators');

test('customer registration accepts valid data and normalizes email', () => {
  const result = registrationOtpRequestSchema.safeParse({
    body: { name: 'Test Customer', email: 'TEST@example.com ', phone: '9876543210', password: 'StrongPass123' },
  });
  assert.equal(result.success, true);
  assert.equal(result.data.body.email, 'test@example.com');
});

test('customer registration rejects short passwords and invalid email', () => {
  const result = registerSchema.safeParse({
    body: { name: 'A', email: 'not-an-email', password: '123' },
  });
  assert.equal(result.success, false);
});

test('login requires an email and password', () => {
  assert.equal(loginSchema.safeParse({ body: { email: 'customer@example.com', password: 'password123' } }).success, true);
  assert.equal(loginSchema.safeParse({ body: { email: 'customer@example.com' } }).success, false);
});

test('forgot password validates email format', () => {
  assert.equal(forgotPasswordSchema.safeParse({ body: { email: 'customer@example.com' } }).success, true);
  assert.equal(forgotPasswordSchema.safeParse({ body: { email: 'bad' } }).success, false);
});

test('password reset requires a six digit OTP and a valid new password', () => {
  assert.equal(resetPasswordSchema.safeParse({
    body: { email: 'customer@example.com', otp: '123456', newPassword: 'NewStrongPass123' },
  }).success, true);
  assert.equal(resetPasswordSchema.safeParse({
    body: { email: 'customer@example.com', otp: '123', newPassword: 'NewStrongPass123' },
  }).success, false);
});

test('customer signup OTP verification requires a normalized email and six digits', () => {
  assert.equal(verifyRegistrationOtpSchema.safeParse({ body: { email: 'TEST@example.com', otp: '123456' } }).success, true);
  assert.equal(verifyRegistrationOtpSchema.safeParse({ body: { email: 'customer@example.com', otp: '123' } }).success, false);
});
