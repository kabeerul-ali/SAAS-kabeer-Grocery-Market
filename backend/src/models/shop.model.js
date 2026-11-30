const mongoose = require('mongoose');

const shopSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  address: { type: String, required: true, trim: true, maxlength: 500 },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: { type: [Number], required: true, validate: {
      validator: (value) => value.length === 2 && value.every(Number.isFinite)
        && value[0] >= -180 && value[0] <= 180 && value[1] >= -90 && value[1] <= 90,
      message: 'Location must contain valid longitude and latitude coordinates',
    } },
  },
  ownerName: { type: String, required: true, trim: true, maxlength: 100 },
  ownerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
  ownerPhone: { type: String, required: true, trim: true, maxlength: 20 },
  image: { url: { type: String, default: null }, publicId: { type: String, default: null } },
  gstNumber: { type: String, trim: true, uppercase: true, default: null },
  registrationStatus: {
    type: String,
    enum: ['pending_approval', 'active', 'rejected', 'disabled', 'suspended'],
    default: 'pending_approval',
    index: true,
  },
  isActive: { type: Boolean, default: false, index: true },
  isAcceptingOrders: { type: Boolean, default: false },
  quotaLimitPaise: { type: Number, required: true, min: 1, default: () => Math.round(Number(process.env.SHOP_ORDER_QUOTA || 10000) * 100) },
  quotaConsumedPaise: { type: Number, required: true, min: 0, default: 0 },
  quotaBlocked: { type: Boolean, default: false },
  quotaPeriodStartedAt: { type: Date, default: Date.now },
  registrationPayment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true },
  approvedAt: Date,
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rejectedAt: Date,
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rejectionReason: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true, versionKey: false });

shopSchema.index({ location: '2dsphere' });
shopSchema.index({ registrationStatus: 1, isActive: 1 });

module.exports = mongoose.model('Shop', shopSchema);
