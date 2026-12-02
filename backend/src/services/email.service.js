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

async function sendCustomerRegistrationOtp(user, otp) {
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  await getTransporter().sendMail({
    from,
    to: user.email,
    subject: 'Verify your Kabeer Grocery Market account',
    text: `Hello ${user.name}, your signup verification code is ${otp}. It expires in 10 minutes. Do not share this code with anyone.`,
  });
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

async function sendShopApprovalNotice(shop, decision, reason = '') {
  const approved = decision === 'approved';
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  const subject = approved ? 'Your FreshLocal shop is approved' : 'Update on your FreshLocal shop registration';
  const text = approved
    ? `Hello ${shop.ownerName}, your shop "${shop.name}" has been approved and is now active on FreshLocal. You can sign in using your registered owner email.`
    : `Hello ${shop.ownerName}, your shop "${shop.name}" registration was not approved at this time. Reason: ${reason}. If you believe this is an error, please contact platform support.`;
  await getTransporter().sendMail({ from, to: shop.ownerEmail, subject, text });
}

async function sendTransactionalEmail({ to, name = 'there', subject, text }) {
  if (!to || !subject || !text) throw new AppError('A recipient, subject and message are required for transactional email.', 400);
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  await getTransporter().sendMail({
    from, to, subject,
    text: `Hello ${name},\n\n${text}\n\nRegards,\nFreshLocal`,
  });
}

module.exports = {
  sendCustomerRegistrationOtp, sendPasswordResetOtp, sendShopVerificationOtp, sendShopApprovalNotice, sendTransactionalEmail,
};
