const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  shopOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopOrder', required: true, index: true },
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null, index: true },
  type: { type: String, enum: ['product', 'shop'], required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  text: { type: String, trim: true, maxlength: 1200, default: '' },
  status: { type: String, enum: ['visible', 'hidden', 'removed'], default: 'visible', index: true },
  verifiedPurchase: { type: Boolean, default: true, immutable: true },
  moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  moderatedAt: Date,
  moderationReason: { type: String, trim: true, maxlength: 500, default: '' },
}, { timestamps: true, versionKey: false });

reviewSchema.index(
  { customer: 1, shopOrder: 1, product: 1 },
  { unique: true, partialFilterExpression: { type: 'product', product: { $type: 'objectId' } } },
);
reviewSchema.index(
  { customer: 1, shopOrder: 1, shop: 1 },
  { unique: true, partialFilterExpression: { type: 'shop' } },
);
reviewSchema.index({ product: 1, status: 1, createdAt: -1 });
reviewSchema.index({ shop: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);
