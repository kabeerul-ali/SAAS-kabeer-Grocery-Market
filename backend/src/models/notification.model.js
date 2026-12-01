const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: {
    type: String,
    enum: [
      'welcome', 'shop_registration_paid', 'shop_approved', 'shop_rejected',
      'order_placed', 'order_status', 'order_cancelled', 'cod_collected', 'delivery_assigned',
      'quota_exhausted', 'quota_reset', 'delivery_offer', 'delivery_offer_closed',
    ],
    required: true,
  },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 1000 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  dedupeKey: { type: String, unique: true, sparse: true, maxlength: 220 },
  readAt: { type: Date, default: null, index: true },
  emailStatus: { type: String, enum: ['not_requested', 'pending', 'sent', 'failed'], default: 'not_requested' },
}, { timestamps: true, versionKey: false });

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
