const service = require('../services/order-management.service');
async function cancel(req, res) {
  const { orderId, shopOrderId } = req.validated.params;
  const data = await service.cancelCustomerShopOrder(req.user.id, orderId, shopOrderId);
  res.json({ success: true, data, message: 'Shop order cancelled. Inventory and quota have been restored.' });
}
module.exports = { cancel };
