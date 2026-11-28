const { z } = require('zod');
const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/);
const password = z.string().min(8).max(72);
const request = (body) => z.object({ body });

const startRegistrationSchema = request(z.object({
  shopName: z.string().trim().min(2).max(120),
  shopAddress: z.string().trim().min(8).max(500),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  ownerName: z.string().trim().min(2).max(100),
  ownerEmail: email,
  ownerPhone: phone,
  gstNumber: z.string().trim().toUpperCase().max(15).optional().or(z.literal('')),
  password,
}));
const verifyEmailSchema = request(z.object({
  registrationId: z.string().regex(/^[a-f\d]{24}$/i),
  otp: z.string().regex(/^\d{6}$/),
}));
const verifyPaymentSchema = request(z.object({
  razorpay_order_id: z.string().min(5).max(100),
  razorpay_payment_id: z.string().min(5).max(100),
  razorpay_signature: z.string().min(20).max(256),
}));

module.exports = { startRegistrationSchema, verifyEmailSchema, verifyPaymentSchema };
