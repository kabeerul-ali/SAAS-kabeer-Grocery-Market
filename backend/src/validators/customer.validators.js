const { z } = require('zod');
const request = (body, params = z.object({})) => z.object({ body, params: params.default({}) });
const updateProfileSchema = request(z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).or(z.literal('')).optional(),
}));
const changePasswordSchema = request(z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72),
}).refine((value) => value.currentPassword !== value.newPassword, {
  message: 'Choose a password different from your current password.',
}));
const customerOrderCancelSchema = request(z.object({}).optional(), z.object({
  orderId: z.string().regex(/^[a-f\d]{24}$/i),
  shopOrderId: z.string().regex(/^[a-f\d]{24}$/i),
}));
module.exports = { updateProfileSchema, changePasswordSchema, customerOrderCancelSchema };
