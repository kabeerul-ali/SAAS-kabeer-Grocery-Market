const service = require('../services/notification.service');

async function list(req, res) {
  res.json({ success: true, data: await service.listForUser(req.user.id, req.validated.query) });
}
async function unreadCount(req, res) {
  res.json({ success: true, data: { unreadCount: await service.unreadCount(req.user.id) } });
}
async function markRead(req, res) {
  const data = await service.markRead(req.user.id, req.validated.params.notificationId);
  if (!data) return res.status(404).json({ success: false, message: 'Notification not found.' });
  return res.json({ success: true, data, message: 'Notification marked as read.' });
}
async function markAllRead(req, res) {
  res.json({ success: true, data: await service.markAllRead(req.user.id), message: 'All notifications marked as read.' });
}
module.exports = { list, unreadCount, markRead, markAllRead };
