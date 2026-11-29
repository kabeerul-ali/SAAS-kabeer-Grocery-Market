const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1200, default: '' },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductCategory', required: true, index: true },
  image: {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  pricePaise: { type: Number, required: true, min: 1, max: 100000000, validate: Number.isInteger },
  stockQuantity: { type: Number, required: true, min: 0, max: 1000000, default: 0 },
  unit: {
    type: String,
    enum: ['piece', 'packet', 'kg', 'g', 'litre', 'ml', 'dozen', 'other'],
    required: true,
  },
  customUnit: { type: String, trim: true, maxlength: 24, default: '' },
  isAvailable: { type: Boolean, default: true, index: true },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true, versionKey: false });

productSchema.index({ shop: 1, isActive: 1, createdAt: -1 });
productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ name: 'text', description: 'text' });

productSchema.pre('validate', function normalizeAvailability() {
  if (this.stockQuantity <= 0) this.isAvailable = false;
});

module.exports = mongoose.model('Product', productSchema);
