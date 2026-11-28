const service = require('../services/shop-registration.service');

async function start(req, res) {
  const result = await service.startRegistration(req.validated.body);
  res.status(201).json({ success: true, data: result });
}
async function verifyEmail(req, res) {
  const result = await service.verifyEmail(req.validated.body);
  res.status(200).json({ success: true, data: result });
}
async function createPaymentOrder(req, res) {
  const result = await service.createRegistrationPaymentOrder(req.shopRegistrationId);
  res.status(201).json({ success: true, data: result });
}
async function verifyPayment(req, res) {
  const result = await service.verifyRegistrationPayment(req.validated.body, req.shopRegistrationId);
  res.status(200).json({ success: true, data: result });
}
async function webhook(req, res) {
  if (!Buffer.isBuffer(req.rawBody)) {
    return res.status(400).json({ success: false, error: { message: 'A valid JSON webhook body is required' } });
  }
  const result = await service.handleRegistrationWebhook(req.rawBody, req.headers['x-razorpay-signature']);
  res.status(200).json({ success: true, data: result });
}

module.exports = { start, verifyEmail, createPaymentOrder, verifyPayment, webhook };
