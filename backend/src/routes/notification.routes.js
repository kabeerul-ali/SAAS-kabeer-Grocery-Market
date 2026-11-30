const { Router } = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/notification.controller');
const { listNotificationsSchema, notificationIdSchema } = require('../validators/notification.validators');

const router = Router();
router.use(authenticate);
router.get('/', validate(listNotificationsSchema), asyncHandler(controller.list));
router.get('/unread-count', asyncHandler(controller.unreadCount));
router.patch('/read-all', asyncHandler(controller.markAllRead));
router.patch('/:notificationId/read', validate(notificationIdSchema), asyncHandler(controller.markRead));
module.exports = router;
