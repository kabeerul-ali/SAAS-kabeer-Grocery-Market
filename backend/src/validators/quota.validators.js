const { z } = require('zod');
const request = (body, params = z.object({}), query = z.object({})) => z.object({
  body,
  params: params.default({}),
  query: query.default({}),
});
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');

const createResetOrderSchema = request(
  z.object({}).optional(),
  z.object({}),
);
const verifyResetPaymentSchema = request(
  z.object({
    razorpay_order_id: z.string().min(5).max(100),
    razorpay_payment_id: z.string().min(5).max(100),
    razorpay_signature: z.string().regex(/^[a-f\d]{64}$/i),
  }),
  z.object({}),
);
const shopQuotaSchema = request(z.object({}).optional(), z.object({ shopId: objectId }));
const adminQuotaListSchema = request(
  z.object({}).optional(),
  z.object({}),
  z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    status: z.enum(['all', 'exhausted', 'available']).default('all'),
  }),
);

module.exports = { createResetOrderSchema, verifyResetPaymentSchema, shopQuotaSchema, adminQuotaListSchema };
