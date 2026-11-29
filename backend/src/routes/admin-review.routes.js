const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/review.controller');
const { adminReviewListSchema, moderationSchema } = require('../validators/review.validators');

const router = Router();
router.use(authenticate, authorize('admin'));
router.get('/', validate(adminReviewListSchema), asyncHandler(controller.adminList));
router.patch('/:reviewId/moderation', validate(moderationSchema), asyncHandler(controller.moderate));
module.exports = router;
