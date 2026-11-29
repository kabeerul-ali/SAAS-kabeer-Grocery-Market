const { z } = require('zod');

const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });
const objectId = z.string().regex(/^[a-f\\d]{24}$/i, 'Invalid identifier');

const ownerOrderListSchema = request(
  z.object({}).optional(),
  z.object({}),
  z.object({
    status: z.enum(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
);
const ownerOrderStatusSchema = request(
  z.object({ status: z.enum(['confirmed', 'shipped', 'delivered', 'cancelled']) }),
  z.object({ shopOrderId: objectId }),
);
const ownerOrderIdSchema = request(
  z.object({}).optional(),
  z.object({ shopOrderId: objectId }),
);
const adminOrderListSchema = request(
  z.object({}).optional(),
  z.object({}),
  z.object({
    status: z.enum(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']).optional(),
    paymentStatus: z.enum(['pending', 'partially_collected', 'collected']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
);

module.exports = { ownerOrderListSchema, ownerOrderStatusSchema, ownerOrderIdSchema, adminOrderListSchema };
