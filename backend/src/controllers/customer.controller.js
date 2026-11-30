const service = require('../services/customer.service');
async function updateProfile(req, res) {
  const user = await service.updateProfile(req.user.id, req.validated.body);
  res.json({ success: true, data: { user }, message: 'Profile updated successfully.' });
}
async function changePassword(req, res) {
  const data = await service.changePassword(req.user.id, req.validated.body);
  res.json({ success: true, data, message: 'Password changed. Please sign in again.' });
}
module.exports = { updateProfile, changePassword };
