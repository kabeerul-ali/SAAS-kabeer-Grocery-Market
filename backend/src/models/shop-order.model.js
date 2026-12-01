const mongoose = require('mongoose');

const shopOrderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  productImage: { url: String, publicId: String },
  quantity: { type: Number, required: true, min: 0.001 },
  unit: { type: String, required: true },
  customUnit: { type: String, default: '' },
  unitPricePaise: { type: Number, required: true, min: 1 },
  lineTotalPaise: { type: Number, required: true, min: 1 },
}, { _id: false });

const shopOrderSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: { type: [shopOrderItemSchema], required: true, validate: (v) => v.length > 0 },
  subtotalPaise: { type: Number, required: true, min: 1 },
  quotaPeriodStartedAt: { type: Date, default: null },
  deliveryAddress: {
    label: String, recipientName: String, phone: String, line1: String,
    line2: String, landmark: String, city: String, state: String, postalCode: String,
  },
  paymentMethod: { type: String, enum: ['cod'], default: 'cod' },
  paymentStatus: { type: String, enum: ['pending', 'collected', 'not_collected'], default: 'pending' },
  status: { type: String, enum: ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'], default: 'pending', index: true },
  deliveryBoy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  deliveryAssignedAt: { type: Date, default: null },
  deliveryOtpHash: { type: String, select: false },
  deliveryOtpExpiresAt: { type: Date, select: false },
  deliveryOtpAttempts: { type: Number, default: 0, select: false },
  deliveryOtpEmailStatus: { type: String, enum: ['not_sent', 'sent', 'failed'], default: 'not_sent' },
  deliveryOfferIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  deliveryOfferStatus: { type: String, enum: ['none', 'waiting', 'open', 'accepted', 'expired'], default: 'none', index: true },
  deliveryOfferExpiresAt: { type: Date, default: null, index: true },
  deliveryOfferedAt: { type: Date, default: null },
  deliveryOfferRadiusMeters: { type: Number, default: null },
  deliveredAt: Date,
  cancelledAt: Date,
}, { timestamps: true, versionKey: false });

shopOrderSchema.index({ shop: 1, createdAt: -1 });
shopOrderSchema.index({ owner: 1, status: 1, createdAt: -1 });
shopOrderSchema.index({ deliveryBoy: 1, status: 1, deliveryAssignedAt: -1 });
shopOrderSchema.index({ status: 1, deliveryBoy: 1, deliveryOfferStatus: 1, createdAt: 1 });
shopOrderSchema.index({ deliveryOfferIds: 1, status: 1, deliveryBoy: 1, deliveryOfferStatus: 1, deliveryOfferExpiresAt: 1 });
module.exports = mongoose.model('ShopOrder', shopOrderSchema);
