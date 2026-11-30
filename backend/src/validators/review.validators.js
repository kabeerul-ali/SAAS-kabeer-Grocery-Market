const { z } = require('zod');
const request = (body, params = z.object({}), query = z.object({})) => z.object({
  body, params: params.default({}), query: query.default({}),
});
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');

const createReviewSchema = request(z.object({
  shopOrderId: objectId,
  type: z.enum(['product', 'shop']),
  productId: objectId.optional(),
  rating: z.coerce.number().int().min(1).max(5),
  text: z.string().trim().max(1200).optional().default(''),
}).refine((value) => value.type !== 'product' || Boolean(value.productId), {
  message: 'A product is required for product reviews.',
}));
const updateReviewSchema = request(z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  text: z.string().trim().max(1200).optional(),
}).refine((value) => value.rating !== undefined || value.text !== undefined, {
  message: 'Provide a rating or review text to update.',
}), z.object({ reviewId: objectId }));
const reviewIdSchema = request(z.object({}).optional(), z.object({ reviewId: objectId }));
const publicProductReviewsSchema = request(z.object({}).optional(), z.object({ productId: objectId }), z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}));
const publicShopReviewsSchema = request(z.object({}).optional(), z.object({ shopId: objectId }), z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}));
const adminReviewListSchema = request(z.object({}).optional(), z.object({}), z.object({
  status: z.enum(['visible', 'hidden', 'removed']).optional(),
  type: z.enum(['product', 'shop']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}));
const moderationSchema = request(z.object({
  status: z.enum(['visible', 'hidden', 'removed']),
  reason: z.string().trim().max(500).optional().default(''),
}), z.object({ reviewId: objectId }));

module.exports = {
  createReviewSchema, updateReviewSchema, reviewIdSchema,
  publicProductReviewsSchema, publicShopReviewsSchema, adminReviewListSchema, moderationSchema,
};
