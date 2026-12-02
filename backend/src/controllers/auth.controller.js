const authService = require('../services/auth.service');

async function requestRegistrationOtp(req, res) {
  await authService.requestCustomerRegistrationOtp(req.validated.body);
  res.status(200).json({ success: true, message: 'A verification code has been sent to your email.' });
}

async function verifyRegistrationOtp(req, res) {
  const result = await authService.verifyCustomerRegistrationOtp(req.validated.body);
  res.status(201).json({ success: true, data: result });
}

async function login(req, res) {
  const result = await authService.loginCustomer(req.validated.body);
  res.status(200).json({ success: true, data: result });
}

async function staffLogin(req, res) {
  const result = await authService.loginStaff(req.validated.body);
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

module.exports = { requestRegistrationOtp, verifyRegistrationOtp, login, staffLogin, me, logout, forgotPassword, resetPassword };
