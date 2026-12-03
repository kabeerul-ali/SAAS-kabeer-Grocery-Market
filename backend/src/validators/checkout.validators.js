const { z } = require('zod');
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });

const createAddressSchema = request(z.object({
  label: z.string().trim().min(1).max(40).optional(),
  recipientName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  line1: z.string().trim().min(5).max(180),
  line2: z.string().trim().max(180).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  isDefault: z.boolean().optional(),
}));
const updateAddressSchema = request(createAddressSchema.shape.body.partial(), z.object({ addressId: id }));
const addressIdSchema = request(z.object({}).optional(), z.object({ addressId: id }));
const checkoutSchema = request(z.object({
  addressId: id,
  idempotencyKey: z.string().trim().min(16).max(100).regex(/^[a-zA-Z0-9_-]+$/),
  paymentMethod: z.literal('cod'),
  phoneLast4: z.string().regex(/^\\d{4}$/, 'Enter the last four digits of your phone number'),
  items: z.array(z.object({
    productId: id, shopId: id, quantity: z.number().positive().max(1000),
  })).min(1).max(50).optional(),
}));
const orderIdSchema = request(z.object({}).optional(), z.object({ orderId: id }));

module.exports = { createAddressSchema, updateAddressSchema, addressIdSchema, checkoutSchema, orderIdSchema };
