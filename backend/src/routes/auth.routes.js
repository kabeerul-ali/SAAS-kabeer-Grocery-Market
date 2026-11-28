const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const controller = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const {
  registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema,
} = require('../validators/auth.validators');

const router = Router();
const sensitiveAuthLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { message: 'Too many attempts. Please try again later.' } },
});

router.post('/register', sensitiveAuthLimit, validate(registerSchema), asyncHandler(controller.register));
router.post('/login', sensitiveAuthLimit, validate(loginSchema), asyncHandler(controller.login));
router.post('/forgot-password', sensitiveAuthLimit, validate(forgotPasswordSchema), asyncHandler(controller.forgotPassword));
router.post('/reset-password', sensitiveAuthLimit, validate(resetPasswordSchema), asyncHandler(controller.resetPassword));
router.get('/me', authenticate, asyncHandler(controller.me));
router.post('/logout', authenticate, asyncHandler(controller.logout));

module.exports = router;
