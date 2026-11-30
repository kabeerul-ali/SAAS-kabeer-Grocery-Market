const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/owner-order.controller');
const {
  ownerOrderListSchema, ownerOrderStatusSchema, ownerOrderIdSchema,
} = require('../validators/order-management.validators');

const router = Router();
router.use(authenticate, authorize('shop_owner'));
router.get('/', validate(ownerOrderListSchema), asyncHandler(controller.list));
router.patch('/:shopOrderId/status', validate(ownerOrderStatusSchema), asyncHandler(controller.updateStatus));
router.patch('/:shopOrderId/cod-collection', validate(ownerOrderIdSchema), asyncHandler(controller.collectCod));
module.exports = router;
