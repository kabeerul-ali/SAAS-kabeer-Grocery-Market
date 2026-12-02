const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const controller = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const {
  registrationOtpRequestSchema, verifyRegistrationOtpSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema,
} = require('../validators/auth.validators');

const router = Router();
const sensitiveAuthLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { message: 'Too many attempts. Please try again later.' } },
});

router.post('/register/request-otp', sensitiveAuthLimit, validate(registrationOtpRequestSchema), asyncHandler(controller.requestRegistrationOtp));
router.post('/register/verify-otp', sensitiveAuthLimit, validate(verifyRegistrationOtpSchema), asyncHandler(controller.verifyRegistrationOtp));
router.post('/login', sensitiveAuthLimit, validate(loginSchema), asyncHandler(controller.login));
router.post('/staff/login', sensitiveAuthLimit, validate(loginSchema), asyncHandler(controller.staffLogin));
router.post('/forgot-password', sensitiveAuthLimit, validate(forgotPasswordSchema), asyncHandler(controller.forgotPassword));
router.post('/reset-password', sensitiveAuthLimit, validate(resetPasswordSchema), asyncHandler(controller.resetPassword));
router.get('/me', authenticate, asyncHandler(controller.me));
router.post('/logout', authenticate, asyncHandler(controller.logout));

module.exports = router;
