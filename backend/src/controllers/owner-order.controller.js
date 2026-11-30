const service = require('../services/order-management.service');

async function list(req, res) {
  res.json({ success: true, data: await service.listOwnerOrders(req.user.id, req.validated.query) });
}
async function updateStatus(req, res) {
  const data = await service.updateOwnerOrderStatus(
    req.user.id, req.validated.params.shopOrderId, req.validated.body.status,
  );
  res.json({ success: true, data, message: 'Order status updated.' });
}
async function collectCod(req, res) {
  const data = await service.markCodCollected(req.user.id, req.validated.params.shopOrderId);
  res.json({ success: true, data, message: 'Cash collection recorded.' });
}
module.exports = { list, updateStatus, collectCod };
