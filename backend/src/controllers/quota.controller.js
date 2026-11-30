const service = require('../services/quota.service');

async function ownerSummary(req, res) {
  const data = await service.getOwnerQuota(req.user.id);
  res.status(200).json({ success: true, data });
}
async function createResetOrder(req, res) {
  const data = await service.createResetPaymentOrder(req.user.id);
  res.status(201).json({ success: true, data });
}
async function verifyReset(req, res) {
  const data = await service.verifyResetPayment(req.validated.body, req.user.id);
  res.status(200).json({ success: true, data, message: 'Quota reset payment verified.' });
}
async function adminList(req, res) {
  const data = await service.listAdminQuotas(req.validated.query);
  res.status(200).json({ success: true, data });
}
module.exports = { ownerSummary, createResetOrder, verifyReset, adminList };
