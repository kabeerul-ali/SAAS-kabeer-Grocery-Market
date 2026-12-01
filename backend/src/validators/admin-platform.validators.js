const { z } = require('zod');
const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid resource id');
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};
const userListSchema = request(z.object({}).optional(), z.object({}), z.object({
  role: z.enum(['customer', 'shop_owner', 'delivery_boy']), search: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'active', 'inactive']).default('all'), ...pagination,
}));
const userStatusSchema = request(z.object({ isActive: z.boolean() }), z.object({ userId: id }));
const productListSchema = request(z.object({}).optional(), z.object({}), z.object({
  search: z.string().trim().max(100).optional(), status: z.enum(['all', 'active', 'inactive']).default('all'), ...pagination,
}));
const productStatusSchema = request(z.object({ isActive: z.boolean() }), z.object({ productId: id }));
const paymentListSchema = request(z.object({}).optional(), z.object({}), z.object({
  type: z.enum(['all', 'shop_registration', 'quota_reset']).default('all'),
  status: z.enum(['all', 'created', 'captured', 'failed']).default('all'), ...pagination,
}));
const auditListSchema = request(z.object({}).optional(), z.object({}), z.object({
  action: z.string().trim().max(100).optional(), resourceType: z.string().trim().max(80).default('all'), ...pagination,
}));
const reportSchema = request(z.object({}).optional(), z.object({}), z.object({
  days: z.coerce.number().int().min(7).max(90).default(30),
}));
const shopStatusSchema = request(z.object({ status: z.enum(['active', 'disabled', 'suspended']) }), z.object({ shopId: id }));
module.exports = { userListSchema, userStatusSchema, productListSchema, productStatusSchema, paymentListSchema, auditListSchema, reportSchema, shopStatusSchema };
