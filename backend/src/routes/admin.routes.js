const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/admin-shop.controller');
const { listShopsSchema, approveShopSchema, rejectShopSchema } = require('../validators/admin.validators');

const router = Router();
router.use(authenticate, authorize('admin'));
router.get('/shops/summary', asyncHandler(controller.summary));
router.get('/shops', validate(listShopsSchema), asyncHandler(controller.list));
router.patch('/shops/:shopId/approve', validate(approveShopSchema), asyncHandler(controller.approve));
router.patch('/shops/:shopId/reject', validate(rejectShopSchema), asyncHandler(controller.reject));

module.exports = router;
