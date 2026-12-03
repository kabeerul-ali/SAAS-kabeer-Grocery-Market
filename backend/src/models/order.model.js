const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  idempotencyKey: { type: String, required: true },
  checkoutIdempotencyKeys: { type: [String], default: undefined },
  deliveryAddress: {
    label: String, recipientName: String, phone: String, line1: String,
    line2: String, landmark: String, city: String, state: String, postalCode: String,
  },
  paymentMethod: { type: String, enum: ['cod'], default: 'cod', immutable: true },
  paymentStatus: { type: String, enum: ['pending', 'partially_collected', 'collected'], default: 'pending' },
  status: { type: String, enum: ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'], default: 'pending', index: true },
  subtotalPaise: { type: Number, required: true, min: 0 },
  deliveryFeePaise: { type: Number, default: 0, min: 0 },
  totalPaise: { type: Number, required: true, min: 0 },
  shopOrderCount: { type: Number, required: true, min: 1 },
}, { timestamps: true, versionKey: false });

orderSchema.index({ customer: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ customer: 1, checkoutIdempotencyKeys: 1 }, { unique: true, partialFilterExpression: { checkoutIdempotencyKeys: { $exists: true } } });
orderSchema.index({ customer: 1, createdAt: -1 });
module.exports = mongoose.model('Order', orderSchema);
