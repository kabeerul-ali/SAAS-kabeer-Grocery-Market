const service = require('../services/order-management.service');

async function list(req, res) {
  res.json({ success: true, data: await service.listAdminOrders(req.validated.query) });
}
module.exports = { list };
