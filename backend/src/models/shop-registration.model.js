const mongoose = require('mongoose');

const shopRegistrationSchema = new mongoose.Schema({
  shopName: { type: String, required: true, trim: true, maxlength: 120 },
  shopAddress: { type: String, required: true, trim: true, maxlength: 500 },
  latitude: { type: Number, required: true, min: -90, max: 90 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
  ownerName: { type: String, required: true, trim: true, maxlength: 100 },
  ownerEmail: { type: String, required: true, lowercase: true, trim: true, unique: true, index: true },
  ownerPhone: { type: String, required: true, trim: true, maxlength: 20 },
  gstNumber: { type: String, trim: true, uppercase: true, default: null },
  passwordHash: { type: String, required: true, select: false },
  otpHash: { type: String, select: false },
  otpExpiresAt: Date,
  otpAttempts: { type: Number, default: 0, select: false },
  emailVerifiedAt: Date,
  status: {
    type: String,
    enum: ['pending_email_verification', 'email_verified', 'payment_pending', 'processing', 'pending_approval', 'expired'],
    default: 'pending_email_verification',
    index: true,
  },
  paymentOrderId: { type: String, default: null, index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', default: null },
}, { timestamps: true, versionKey: false });

shopRegistrationSchema.index({ ownerEmail: 1, status: 1 });

module.exports = mongoose.model('ShopRegistration', shopRegistrationSchema);
