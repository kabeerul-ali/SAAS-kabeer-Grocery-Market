const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  type: { type: String, enum: ['shop_registration', 'quota_reset'], required: true, index: true },
  status: { type: String, enum: ['created', 'captured', 'failed'], default: 'created', index: true },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, enum: ['INR'], default: 'INR' },
  provider: { type: String, enum: ['razorpay'], default: 'razorpay' },
  providerOrderId: { type: String, required: true, unique: true },
  providerPaymentId: { type: String, unique: true, sparse: true },
  idempotencyKey: { type: String, unique: true, sparse: true },
  shopRegistration: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopRegistration', default: null },
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', default: null },
  capturedAt: Date,
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, versionKey: false });

paymentSchema.index({ type: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Payment', paymentSchema);
