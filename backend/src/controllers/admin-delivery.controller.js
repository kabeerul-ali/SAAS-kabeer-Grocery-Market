const service = require('../services/delivery.service');

async function create(req, res) {
  const result = await service.createDeliveryBoy({
    ...req.validated.body, actorId: req.user.id, ipAddress: req.ip,
  });
  res.status(201).json({
    success: true, data: result,
    message: result.inviteEmailSent
      ? 'Delivery partner account created. Password setup instructions were emailed.'
      : 'Delivery partner account created, but the invitation email failed. Check SMTP configuration and ask the partner to use Forgot password.',
  });
}
async function list(req, res) {
  res.json({ success: true, data: await service.listDeliveryBoys(req.validated.query) });
}
async function assign(req, res) {
  const result = await service.assignDeliveryBoy({
    actorId: req.user.id,
    shopOrderId: req.validated.params.shopOrderId,
    deliveryBoyId: req.validated.body.deliveryBoyId,
    ipAddress: req.ip,
  });
  res.json({ success: true, data: result, message: result.message });
}
module.exports = { create, list, assign };
