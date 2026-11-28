const nodemailer = require('nodemailer');
const AppError = require('../utils/app-error');

let transporter;

function getTransporter() {
  if (transporter) return transporter;
  const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS } = process.env;
  if (!EMAIL_HOST || !EMAIL_PORT || !EMAIL_USER || !EMAIL_PASS) {
    throw new AppError('Email service is not configured. Set EMAIL_HOST, EMAIL_PORT, EMAIL_USER and EMAIL_PASS.', 503);
  }
  transporter = nodemailer.createTransport({
    host: EMAIL_HOST,
    port: Number(EMAIL_PORT),
    secure: String(process.env.EMAIL_SECURE).toLowerCase() === 'true',
    auth: { user: EMAIL_USER, pass: EMAIL_PASS },
  });
  return transporter;
}

async function sendPasswordResetOtp(user, otp) {
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  await getTransporter().sendMail({
    from,
    to: user.email,
    subject: 'Your Grocery Marketplace password reset code',
    text: `Hello ${user.name}, your password reset code is ${otp}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
  });
}

async function sendShopVerificationOtp(registration, otp) {
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  await getTransporter().sendMail({
    from,
    to: registration.ownerEmail,
    subject: 'Verify your FreshLocal shop owner email',
    text: `Hello ${registration.ownerName}, your shop registration verification code is ${otp}. It expires in 10 minutes. Do not share this code with anyone.`,
  });
}

module.exports = { sendPasswordResetOtp, sendShopVerificationOtp };
