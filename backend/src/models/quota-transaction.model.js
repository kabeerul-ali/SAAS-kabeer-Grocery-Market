const mongoose = require('mongoose');

const quotaTransactionSchema = new mongoose.Schema({
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['consumption', 'cancellation_reversal', 'reset'], required: true },
  amountPaise: { type: Number, required: true, min: 0 },
  quotaBeforePaise: { type: Number, required: true, min: 0 },
  quotaAfterPaise: { type: Number, required: true, min: 0 },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
  shopOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopOrder', default: null },
  payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  description: { type: String, trim: true, maxlength: 300 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, versionKey: false });

quotaTransactionSchema.index({ shop: 1, createdAt: -1 });
quotaTransactionSchema.index({ owner: 1, createdAt: -1 });
quotaTransactionSchema.index({ shopOrder: 1, type: 1 }, { unique: true, partialFilterExpression: { type: 'consumption' } });
quotaTransactionSchema.index({ shopOrder: 1, type: 1 }, { unique: true, partialFilterExpression: { type: 'cancellation_reversal' } });

module.exports = mongoose.model('QuotaTransaction', quotaTransactionSchema);
