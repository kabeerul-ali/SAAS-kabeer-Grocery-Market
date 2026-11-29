const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/quota.controller');
const {
  createResetOrderSchema, verifyResetPaymentSchema, adminQuotaListSchema,
} = require('../validators/quota.validators');

const ownerRouter = Router();
ownerRouter.use(authenticate, authorize('shop_owner'));
ownerRouter.get('/', asyncHandler(controller.ownerSummary));
ownerRouter.post('/reset/order', validate(createResetOrderSchema), asyncHandler(controller.createResetOrder));
ownerRouter.post('/reset/verify', validate(verifyResetPaymentSchema), asyncHandler(controller.verifyReset));

const adminRouter = Router();
adminRouter.use(authenticate, authorize('admin'));
adminRouter.get('/', validate(adminQuotaListSchema), asyncHandler(controller.adminList));

module.exports = { ownerRouter, adminRouter };
