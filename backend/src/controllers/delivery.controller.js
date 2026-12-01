const service = require('../services/delivery.service');

async function dashboard(req, res) {
  res.json({ success: true, data: await service.getDashboard(req.user.id) });
}
async function list(req, res) {
  res.json({ success: true, data: await service.listAssignedDeliveries(req.user.id, req.validated.query) });
}
async function presence(req, res) {
  const data = await service.updatePresence(req.user.id, req.validated.body);
  res.json({ success: true, data, message: data.availability === 'available' ? 'You are online and receiving nearby delivery offers.' : 'You are now offline.' });
}
async function acceptOffer(req, res) {
  const data = await service.acceptDeliveryOffer({
    deliveryBoyId: req.user.id,
    shopOrderId: req.validated.params.shopOrderId,
    ipAddress: req.ip,
  });
  res.json({ success: true, data, message: data.message });
}
async function verify(req, res) {
  const data = await service.verifyDelivery({
    deliveryBoyId: req.user.id,
    shopOrderId: req.validated.params.shopOrderId,
    otp: req.validated.body.otp,
    ipAddress: req.ip,
  });
  res.json({ success: true, data, message: 'Delivery confirmed. The order is now delivered.' });
}
async function updateProfile(req, res) {
  const user = await service.updateProfile(req.user.id, req.validated.body);
  res.json({ success: true, data: { user }, message: 'Profile updated.' });
}
async function changePassword(req, res) {
  const data = await service.changePassword(req.user.id, req.validated.body);
  res.json({ success: true, data, message: 'Password changed. Please sign in again.' });
}
module.exports = { dashboard, list, presence, acceptOffer, verify, updateProfile, changePassword };
