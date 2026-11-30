const authService = require('../services/auth.service');

async function register(req, res) {
  const result = await authService.registerCustomer(req.validated.body);
  res.status(201).json({ success: true, data: result });
}

async function login(req, res) {
  const result = await authService.login(req.validated.body);
  res.status(200).json({ success: true, data: result });
}

async function me(req, res) {
  const user = await authService.getCurrentUser(req.user.id);
  res.status(200).json({ success: true, data: { user } });
}

async function logout(req, res) {
  await authService.logout(req.user.id);
  res.status(200).json({ success: true, message: 'Logged out successfully' });
}

async function forgotPassword(req, res) {
  await authService.requestPasswordReset(req.validated.body.email);
  res.status(200).json({ success: true, message: 'If an active account exists, a reset code has been sent.' });
}

async function resetPassword(req, res) {
  await authService.resetPassword(req.validated.body);
  res.status(200).json({ success: true, message: 'Password updated. Please sign in again.' });
}

module.exports = { requestRegistrationOtp, verifyRegistrationOtp, login, me, logout, forgotPassword, resetPassword };
