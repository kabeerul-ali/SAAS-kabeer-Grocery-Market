const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  label: { type: String, trim: true, maxlength: 40, default: 'Home' },
  recipientName: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  line1: { type: String, required: true, trim: true, maxlength: 180 },
  line2: { type: String, trim: true, maxlength: 180, default: '' },
  landmark: { type: String, trim: true, maxlength: 120, default: '' },
  city: { type: String, required: true, trim: true, maxlength: 80 },
  state: { type: String, required: true, trim: true, maxlength: 80 },
  postalCode: { type: String, required: true, trim: true, match: /^\\d{6}$/ },
  isDefault: { type: Boolean, default: false },
}, { timestamps: true, versionKey: false });

addressSchema.index({ customer: 1, isDefault: -1, createdAt: -1 });
module.exports = mongoose.model('Address', addressSchema);
