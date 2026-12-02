const mongoose = require('mongoose');

const customerRegistrationOtpSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  phone: { type: String, trim: true, maxlength: 20 },
  passwordHash: { type: String, required: true, select: false },
  otpHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, expires: 0 },
  attempts: { type: Number, default: 0 },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('CustomerRegistrationOtp', customerRegistrationOtpSchema);
