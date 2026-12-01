const { z } = require('zod');

const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const phone = z.string().trim().max(20).refine((value) => value.length === 0 || value.length >= 7, 'Phone number must contain at least 7 characters').optional();
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

const createDeliveryBoySchema = request(z.object({
  name: z.string().trim().min(2).max(100),
  email,
  phone,
}));
const listDeliveryBoysSchema = request(z.object({}).optional(), z.object({}), z.object({
  status: z.enum(['all', 'active', 'inactive']).default('all'),
  search: z.string().trim().max(100).optional(),
  ...pagination,
}));
const assignDeliverySchema = request(
  z.object({ deliveryBoyId: objectId }),
  z.object({ shopOrderId: objectId }),
);
const deliveryOrderListSchema = request(z.object({}).optional(), z.object({}), z.object({
  status: z.enum(['active', 'completed', 'all']).default('active'),
}));
const verifyDeliverySchema = request(
  z.object({ otp: z.string().regex(/^\d{6}$/, 'Delivery OTP must contain 6 digits') }),
  z.object({ shopOrderId: objectId }),
);
const updateDeliveryProfileSchema = request(z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(20).optional(),
}));
const changeDeliveryPasswordSchema = request(z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72),
}));

module.exports = {
  createDeliveryBoySchema, listDeliveryBoysSchema, assignDeliverySchema,
  deliveryOrderListSchema, verifyDeliverySchema,
  updateDeliveryProfileSchema, changeDeliveryPasswordSchema,
};
