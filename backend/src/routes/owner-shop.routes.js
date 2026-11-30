const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const upload = require('../middleware/product-upload.middleware');
const controller = require('../controllers/owner-shop.controller');
const { updateOwnerShopSchema, acceptanceSchema, analyticsSchema } = require('../validators/owner-shop.validators');

const router = Router();
router.use(authenticate, authorize('shop_owner'));
router.get('/', asyncHandler(controller.dashboard));
router.get('/analytics', validate(analyticsSchema), asyncHandler(controller.analytics));
router.patch('/', upload.single('image'), validate(updateOwnerShopSchema), asyncHandler(controller.updateProfile));
router.patch('/order-acceptance', validate(acceptanceSchema), asyncHandler(controller.updateAcceptance));
module.exports = router;
