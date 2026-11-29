const service = require('../services/admin-platform.service');

async function overview(_req, res) { res.json({ success: true, data: await service.getOverview() }); }
async function users(req, res) { res.json({ success: true, data: await service.listUsers(req.validated.query) }); }
async function userStatus(req, res) {
  const data = await service.setUserStatus({ ...req.validated.params, ...req.validated.body, actorId: req.user.id, ipAddress: req.ip });
  res.json({ success: true, data, message: 'Account status updated.' });
}
async function products(req, res) { res.json({ success: true, data: await service.listProducts(req.validated.query) }); }
async function productStatus(req, res) {
  const data = await service.setProductStatus({ ...req.validated.params, ...req.validated.body, actorId: req.user.id, ipAddress: req.ip });
  res.json({ success: true, data, message: 'Product status updated.' });
}
async function payments(req, res) { res.json({ success: true, data: await service.listPayments(req.validated.query) }); }
async function auditLogs(req, res) { res.json({ success: true, data: await service.listAuditLogs(req.validated.query) }); }
async function reports(req, res) { res.json({ success: true, data: await service.getReports(req.validated.query) }); }
async function settings(_req, res) { res.json({ success: true, data: service.getPlatformSettings() }); }
async function shopStatus(req, res) {
  const data = await service.setShopStatus({ ...req.validated.params, ...req.validated.body, actorId: req.user.id, ipAddress: req.ip });
  res.json({ success: true, data, message: 'Shop status updated.' });
}
module.exports = { overview, users, userStatus, products, productStatus, payments, auditLogs, reports, settings, shopStatus };
