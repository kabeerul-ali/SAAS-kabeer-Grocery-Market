const { z } = require('zod');

const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const quantity = z.coerce.number().finite().min(0.001).max(1000000);
const request = (body, params = z.object({})) => z.object({ body, params, query: z.object({}) });

const addCartItemSchema = request(z.object({ productId: id, shopId: id, quantity }));
const updateCartItemSchema = request(z.object({ quantity }), z.object({ productId: id }));
const removeCartItemSchema = request(z.object({}).optional(), z.object({ productId: id }));
const mergeCartSchema = request(z.object({
  items: z.array(z.object({ productId: id, shopId: id, quantity })).max(100),
}));

module.exports = { addCartItemSchema, updateCartItemSchema, removeCartItemSchema, mergeCartSchema };
