const { Router } = require('express');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/public-shop.controller');
const { nearbyShopsSchema, publicShopSchema } = require('../validators/public-shop.validators');

const router = Router();
router.get('/nearby', validate(nearbyShopsSchema), asyncHandler(controller.nearby));
router.get('/:shopId', validate(publicShopSchema), asyncHandler(controller.detail));

module.exports = router;
