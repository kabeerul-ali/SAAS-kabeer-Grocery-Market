const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const controller = require('../controllers/shop-registration.controller');
const validate = require('../middleware/validate.middleware');
const authenticateShopRegistration = require('../middleware/shop-registration-auth.middleware');
const asyncHandler = require('../utils/async-handler');
const {
  startRegistrationSchema, verifyEmailSchema, verifyPaymentSchema,
} = require('../validators/shop-registration.validators');

const router = Router();
const registrationLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { message: 'Too many registration attempts. Please try again later.' } },
});
const paymentLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

router.post('/register', registrationLimit, validate(startRegistrationSchema), asyncHandler(controller.start));
router.post('/verify-email', registrationLimit, validate(verifyEmailSchema), asyncHandler(controller.verifyEmail));
router.post('/payment/order', authenticateShopRegistration, paymentLimit, asyncHandler(controller.createPaymentOrder));
router.post('/payment/verify', authenticateShopRegistration, paymentLimit, validate(verifyPaymentSchema), asyncHandler(controller.verifyPayment));
router.post('/payment/webhook', asyncHandler(controller.webhook));

module.exports = router;
