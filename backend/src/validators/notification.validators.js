const { z } = require('zod');
const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });
const listNotificationsSchema = request(z.object({}).optional(), z.object({}), z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unreadOnly: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
}));
const notificationIdSchema = request(z.object({}).optional(), z.object({
  notificationId: z.string().regex(/^[a-f\\d]{24}$/i, 'Invalid notification id'),
}));
module.exports = { listNotificationsSchema, notificationIdSchema };
