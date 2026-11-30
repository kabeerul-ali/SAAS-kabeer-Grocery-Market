const Notification = require('../models/notification.model');
const User = require('../models/user.model');
const { sendTransactionalEmail } = require('./email.service');

async function notifyUser({
  userId, type, title, message, metadata = {}, dedupeKey, sendEmail = true,
}) {
  if (!userId) return null;
  const user = await User.findById(userId).select('name email isActive').lean();
  if (!user || !user.isActive) return null;

  let notification;
  try {
    notification = await Notification.create({
      recipient: user._id, type, title, message, metadata, dedupeKey,
      emailStatus: sendEmail ? 'pending' : 'not_requested',
    });
  } catch (error) {
    if (error.code === 11000 && dedupeKey) {
      return Notification.findOne({ dedupeKey }).lean();
    }
    throw error;
  }

  if (sendEmail && user.email) {
    try {
      await sendTransactionalEmail({
        to: user.email,
        name: user.name,
        subject: title,
        text: message,
      });
      await Notification.updateOne({ _id: notification._id }, { $set: { emailStatus: 'sent' } });
      notification.emailStatus = 'sent';
    } catch (error) {
      await Notification.updateOne({ _id: notification._id }, { $set: { emailStatus: 'failed' } });
      console.error('Transactional notification email failed:', error.message);
    }
  }
  return notification;
}

async function notifyUsers(entries) {
  return Promise.allSettled(entries.filter(Boolean).map((entry) => notifyUser(entry)));
}

async function listForUser(userId, { page = 1, limit = 20, unreadOnly = false } = {}) {
  const filter = { recipient: userId };
  if (unreadOnly) filter.readAt = null;
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: userId, readAt: null }),
  ]);
  return {
    notifications: notifications.map((item) => ({
      id: String(item._id), type: item.type, title: item.title, message: item.message,
      metadata: item.metadata || {}, readAt: item.readAt, createdAt: item.createdAt,
    })),
    unreadCount,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

async function markRead(userId, notificationId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: userId, readAt: null },
    { $set: { readAt: new Date() } },
    { new: true },
  ).lean();
  if (notification) return { id: String(notification._id), readAt: notification.readAt };
  const existing = await Notification.findOne({ _id: notificationId, recipient: userId }).select('_id readAt').lean();
  return existing ? { id: String(existing._id), readAt: existing.readAt } : null;
}

async function markAllRead(userId) {
  const result = await Notification.updateMany(
    { recipient: userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  return { modifiedCount: result.modifiedCount };
}

async function unreadCount(userId) {
  return Notification.countDocuments({ recipient: userId, readAt: null });
}

module.exports = { notifyUser, notifyUsers, listForUser, markRead, markAllRead, unreadCount };
