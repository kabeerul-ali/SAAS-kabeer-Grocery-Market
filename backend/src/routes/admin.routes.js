const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/admin-shop.controller');
const orderController = require('../controllers/admin-order.controller');
const { listShopsSchema, approveShopSchema, rejectShopSchema } = require('../validators/admin.validators');
const { adminOrderListSchema, ownerOrderStatusSchema } = require('../validators/order-management.validators');
const platformController = require('../controllers/admin-platform.controller');
const platformValidators = require('../validators/admin-platform.validators');
const deliveryController = require('../controllers/admin-delivery.controller');
const deliveryValidators = require('../validators/delivery.validators');

const router = Router();
router.use(authenticate, authorize('admin'));
router.get('/overview', asyncHandler(platformController.overview));
router.get('/users', validate(platformValidators.userListSchema), asyncHandler(platformController.users));
router.patch('/users/:userId/status', validate(platformValidators.userStatusSchema), asyncHandler(platformController.userStatus));
router.get('/products', validate(platformValidators.productListSchema), asyncHandler(platformController.products));
router.patch('/products/:productId/status', validate(platformValidators.productStatusSchema), asyncHandler(platformController.productStatus));
router.get('/payments', validate(platformValidators.paymentListSchema), asyncHandler(platformController.payments));
router.get('/audit-logs', validate(platformValidators.auditListSchema), asyncHandler(platformController.auditLogs));
router.get('/reports', validate(platformValidators.reportSchema), asyncHandler(platformController.reports));
router.get('/settings', asyncHandler(platformController.settings));
router.patch('/shops/:shopId/status', validate(platformValidators.shopStatusSchema), asyncHandler(platformController.shopStatus));
router.get('/shops/summary', asyncHandler(controller.summary));
router.get('/shops', validate(listShopsSchema), asyncHandler(controller.list));
router.patch('/shops/:shopId/approve', validate(approveShopSchema), asyncHandler(controller.approve));
router.patch('/shops/:shopId/reject', validate(rejectShopSchema), asyncHandler(controller.reject));
router.get('/delivery-boys', validate(deliveryValidators.listDeliveryBoysSchema), asyncHandler(deliveryController.list));
router.post('/delivery-boys', validate(deliveryValidators.createDeliveryBoySchema), asyncHandler(deliveryController.create));
router.get('/orders', validate(adminOrderListSchema), asyncHandler(orderController.list));
// Emergency support-only override; normal dispatch is fully automatic.
router.post('/orders/:shopOrderId/assign-delivery', validate(deliveryValidators.assignDeliverySchema), asyncHandler(deliveryController.assign));
router.patch('/orders/:shopOrderId/status', validate(ownerOrderStatusSchema), asyncHandler(orderController.updateStatus));

module.exports = router;
