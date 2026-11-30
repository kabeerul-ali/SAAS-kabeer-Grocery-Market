const { z } = require('zod');

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(8).max(72);
const request = (body) => z.object({ body });

const registrationOtpRequestSchema = request(z.object({
  name: z.string().trim().min(2).max(100),
  email,
  phone: z.string().trim().min(7).max(20).optional(),
  password,
}));
const verifyRegistrationOtpSchema = request(z.object({
  email,
  otp: z.string().regex(/^\d{6}$/, 'OTP must contain 6 digits'),
}));
const loginSchema = request(z.object({ email, password: z.string().min(1).max(72) }));
const forgotPasswordSchema = request(z.object({ email }));
const resetPasswordSchema = request(z.object({
  email,
  otp: z.string().regex(/^\d{6}$/, 'OTP must contain 6 digits'),
  newPassword: password,
}));

module.exports = {
  registrationOtpRequestSchema,
  verifyRegistrationOtpSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};
