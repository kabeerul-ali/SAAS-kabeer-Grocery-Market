const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/delivery.controller');
const {
  deliveryOrderListSchema, verifyDeliverySchema,
  updateDeliveryProfileSchema, changeDeliveryPasswordSchema,
} = require('../validators/delivery.validators');

const router = Router();
router.use(authenticate, authorize('delivery_boy'));
router.get('/dashboard', asyncHandler(controller.dashboard));
router.get('/orders', validate(deliveryOrderListSchema), asyncHandler(controller.list));
router.patch('/orders/:shopOrderId/verify', validate(verifyDeliverySchema), asyncHandler(controller.verify));
router.patch('/profile', validate(updateDeliveryProfileSchema), asyncHandler(controller.updateProfile));
router.patch('/password', validate(changeDeliveryPasswordSchema), asyncHandler(controller.changePassword));
module.exports = router;
