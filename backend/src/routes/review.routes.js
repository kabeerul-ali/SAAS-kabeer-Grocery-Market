const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/review.controller');
const {
  createReviewSchema, updateReviewSchema, reviewIdSchema,
  publicProductReviewsSchema, publicShopReviewsSchema,
} = require('../validators/review.validators');

const router = Router();
router.get('/products/:productId', validate(publicProductReviewsSchema), asyncHandler(controller.productReviews));
router.get('/shops/:shopId', validate(publicShopReviewsSchema), asyncHandler(controller.shopReviews));
router.use(authenticate, authorize('customer'));
router.get('/mine', asyncHandler(controller.mine));
router.post('/', validate(createReviewSchema), asyncHandler(controller.create));
router.patch('/:reviewId', validate(updateReviewSchema), asyncHandler(controller.update));
router.delete('/:reviewId', validate(reviewIdSchema), asyncHandler(controller.remove));
module.exports = router;
