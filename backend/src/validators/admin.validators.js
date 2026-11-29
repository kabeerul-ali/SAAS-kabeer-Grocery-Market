const { z } = require('zod');

const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });

const listShopsSchema = request(
  z.object({}).optional(),
  z.object({}),
  z.object({
    status: z.enum(['all', 'pending_approval', 'active', 'rejected', 'disabled', 'suspended']).default('pending_approval'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    search: z.string().trim().max(100).optional(),
  }),
);
const shopIdParams = z.object({ shopId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid shop id') });
const approveShopSchema = request(z.object({}).optional(), shopIdParams);
const rejectShopSchema = request(
  z.object({ reason: z.string().trim().min(5).max(500) }),
  shopIdParams,
);

module.exports = { listShopsSchema, approveShopSchema, rejectShopSchema };
