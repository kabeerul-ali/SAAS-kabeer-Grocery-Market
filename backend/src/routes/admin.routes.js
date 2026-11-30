const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/admin-shop.controller');
const orderController = require('../controllers/admin-order.controller');
const { listShopsSchema, approveShopSchema, rejectShopSchema } = require('../validators/admin.validators');
const { adminOrderListSchema, ownerOrderStatusSchema } = require('../validators/order-management.validators');

const router = Router();
router.use(authenticate, authorize('admin'));
router.get('/shops/summary', asyncHandler(controller.summary));
router.get('/shops', validate(listShopsSchema), asyncHandler(controller.list));
router.patch('/shops/:shopId/approve', validate(approveShopSchema), asyncHandler(controller.approve));
router.patch('/shops/:shopId/reject', validate(rejectShopSchema), asyncHandler(controller.reject));
router.get('/orders', validate(adminOrderListSchema), asyncHandler(orderController.list));
router.patch('/orders/:shopOrderId/status', validate(ownerOrderStatusSchema), asyncHandler(orderController.updateStatus));

module.exports = router;
