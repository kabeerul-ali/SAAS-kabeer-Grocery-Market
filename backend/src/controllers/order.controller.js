const service = require('../services/order.service');
async function checkout(req, res) {
  const result = await service.checkout(req.user.id, req.validated.body);
  res.status(result.alreadyProcessed ? 200 : 201).json({ success: true, data: result.order, alreadyProcessed: result.alreadyProcessed });
}
async function list(req, res) { res.json({ success: true, data: await service.listCustomerOrders(req.user.id) }); }
async function detail(req, res) { res.json({ success: true, data: await service.getCustomerOrder(req.user.id, req.validated.params.orderId) }); }
module.exports = { checkout, list, detail };
