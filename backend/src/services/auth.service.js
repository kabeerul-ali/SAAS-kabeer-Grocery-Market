const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const AppError = require('../utils/app-error');
const { sendPasswordResetOtp } = require('./email.service');
const notificationService = require('./notification.service');

function createAccessToken(user) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new AppError('JWT_SECRET must be configured with at least 32 characters', 500);
  }
  return jwt.sign(
    { role: user.role, tokenVersion: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { subject: user._id.toString(), expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
  );
}

async function registerCustomer(input) {
  const existing = await User.findOne({ email: input.email }).lean();
  if (existing) throw new AppError('An account with this email already exists', 409);

  const user = await User.create({
    name: input.name,
    email: input.email,
    phone: input.phone,
    password: input.password,
    role: 'customer',
  });
  notificationService.notifyUser({
    userId: user._id, type: 'welcome', title: 'Welcome to FreshLocal',
    message: 'Your customer account is ready. Discover nearby shops and place your first COD order.',
    dedupeKey: `welcome:${String(user._id)}`,
  }).catch((error) => console.error('Welcome notification failed:', error.message));
  return { user: user.toSafeObject(), token: createAccessToken(user) };
}

async function login(input) {
  const user = await User.findOne({ email: input.email }).select('+password +tokenVersion');
  if (!user || !(await user.comparePassword(input.password))) {
    throw new AppError('Invalid email or password', 401);
  }
  if (!user.isActive) throw new AppError('This account has been disabled', 403);
  return { user: user.toSafeObject(), token: createAccessToken(user) };
}

async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user || !user.isActive) throw new AppError('Account not found or disabled', 404);
  return user.toSafeObject();
}

async function logout(userId) {
  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
}

async function requestPasswordReset(email) {
  const user = await User.findOne({ email }).select('+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetAttempts');
  // Keep the response identical for unknown accounts to prevent email enumeration.
  if (!user || !user.isActive) return;

  const otp = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
  user.passwordResetOtpHash = crypto.createHash('sha256').update(otp).digest('hex');
  user.passwordResetOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
  user.passwordResetAttempts = 0;
  await user.save();
  await sendPasswordResetOtp(user, otp);
}

async function resetPassword({ email, otp, newPassword }) {
  const user = await User.findOne({ email }).select('+password +passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetAttempts +tokenVersion');
  if (!user || !user.passwordResetOtpHash || !user.passwordResetOtpExpiresAt || user.passwordResetOtpExpiresAt < new Date()) {
    throw new AppError('Invalid or expired reset code', 400);
  }
  if (user.passwordResetAttempts >= 5) throw new AppError('Too many incorrect attempts. Request a new code.', 429);

  const candidateHash = crypto.createHash('sha256').update(otp).digest('hex');
  const valid = crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(user.passwordResetOtpHash, 'hex'));
  if (!valid) {
    user.passwordResetAttempts += 1;
    await user.save();
    throw new AppError('Invalid or expired reset code', 400);
  }

  user.password = newPassword;
  user.passwordResetOtpHash = undefined;
  user.passwordResetOtpExpiresAt = undefined;
  user.passwordResetAttempts = 0;
  user.tokenVersion += 1;
  await user.save();
}

module.exports = { registerCustomer, login, getCurrentUser, logout, requestPasswordReset, resetPassword };
