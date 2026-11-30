const service = require('../services/order-management.service');

async function list(req, res) {
  res.json({ success: true, data: await service.listAdminOrders(req.validated.query) });
}
async function updateStatus(req, res) {
  const data = await service.updateAdminOrderStatus(
    req.user.id, req.validated.params.shopOrderId, req.validated.body.status,
  );
  res.json({ success: true, data, message: 'Shop order status updated by administrator.' });
}
module.exports = { list, updateStatus };
