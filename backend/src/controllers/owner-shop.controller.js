const service = require('../services/owner-shop.service');

async function dashboard(req, res) {
  res.json({ success: true, data: await service.getOwnerDashboard(req.user.id) });
}
async function analytics(req, res) {
  res.json({ success: true, data: await service.getOwnerAnalytics(req.user.id, req.validated.query.days) });
}
async function updateProfile(req, res) {
  const shop = await service.updateOwnerShop(req.user.id, req.validated.body, req.file);
  res.json({ success: true, data: shop, message: 'Shop profile updated.' });
}
async function updateAcceptance(req, res) {
  const shop = await service.updateOrderAcceptance(req.user.id, req.validated.body.isAcceptingOrders);
  res.json({ success: true, data: shop, message: shop.isAcceptingOrders ? 'Your shop is now accepting orders.' : 'Your shop is temporarily not accepting orders.' });
}
module.exports = { dashboard, analytics, updateProfile, updateAcceptance };
