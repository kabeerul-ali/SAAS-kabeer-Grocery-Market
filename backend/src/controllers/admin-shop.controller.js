const service = require('../services/admin-shop.service');

async function summary(_req, res) {
  const data = await service.getShopSummary();
  res.status(200).json({ success: true, data });
}

async function list(req, res) {
  const data = await service.listShops(req.validated.query);
  res.status(200).json({ success: true, data });
}

async function approve(req, res) {
  const data = await service.approveShop({
    shopId: req.validated.params.shopId,
    actor: req.user,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data, message: 'Shop approved and activated successfully.' });
}

async function reject(req, res) {
  const data = await service.rejectShop({
    shopId: req.validated.params.shopId,
    actor: req.user,
    reason: req.validated.body.reason,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data, message: 'Shop registration rejected.' });
}

module.exports = { summary, list, approve, reject };
