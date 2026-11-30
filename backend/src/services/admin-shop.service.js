const Shop = require('../models/shop.model');
const AuditLog = require('../models/audit-log.model');
const AppError = require('../utils/app-error');
const notificationService = require('./notification.service');

async function getShopSummary() {
  const [counts] = await Shop.aggregate([{
    $group: {
      _id: null,
      total: { $sum: 1 },
      pending: { $sum: { $cond: [{ $eq: ['$registrationStatus', 'pending_approval'] }, 1, 0] } },
      active: { $sum: { $cond: [{ $eq: ['$registrationStatus', 'active'] }, 1, 0] } },
      rejected: { $sum: { $cond: [{ $eq: ['$registrationStatus', 'rejected'] }, 1, 0] } },
      disabled: { $sum: { $cond: [{ $eq: ['$registrationStatus', 'disabled'] }, 1, 0] } },
      suspended: { $sum: { $cond: [{ $eq: ['$registrationStatus', 'suspended'] }, 1, 0] } },
    },
  }]);
  return counts || { total: 0, pending: 0, active: 0, rejected: 0, disabled: 0, suspended: 0 };
}

async function listShops({ status, page, limit, search }) {
  const filter = status === 'all' ? {} : { registrationStatus: status };
  if (search) {
    filter.$or = [
      { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
      { ownerName: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
      { ownerEmail: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
    ];
  }
  const [shops, total] = await Promise.all([
    Shop.find(filter)
      .select('name address location ownerName ownerEmail ownerPhone gstNumber registrationStatus isActive isAcceptingOrders createdAt approvedAt rejectedAt rejectionReason')
      .populate('registrationPayment', 'amount currency status capturedAt')
      .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Shop.countDocuments(filter),
  ]);
  return { shops, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

async function writeAuditOrRollback({ shop, previousStatus, actorId, action, details, ipAddress }) {
  try {
    await AuditLog.create({
      actor: actorId,
      action,
      resourceType: 'Shop',
      resourceId: shop._id,
      details,
      ipAddress,
    });
  } catch (error) {
    await Shop.findOneAndUpdate(
      { _id: shop._id, registrationStatus: action === 'shop.approved' ? 'active' : 'rejected' },
      {
        $set: {
          registrationStatus: previousStatus,
          isActive: false,
          isAcceptingOrders: false,
        },
        $unset: action === 'shop.approved'
          ? { approvedAt: 1, approvedBy: 1 }
          : { rejectedAt: 1, rejectedBy: 1, rejectionReason: 1 },
      },
    );
    throw error;
  }
}

async function approveShop({ shopId, actor, ipAddress }) {
  const shop = await Shop.findOneAndUpdate(
    { _id: shopId, registrationStatus: 'pending_approval', isActive: false },
    {
      $set: {
        registrationStatus: 'active',
        isActive: true,
        isAcceptingOrders: true,
        approvedAt: new Date(),
        approvedBy: actor.id,
      },
    },
    { new: true },
  );
  if (!shop) throw new AppError('Shop not found or is no longer awaiting approval', 409);

  await writeAuditOrRollback({
    shop, previousStatus: 'pending_approval', actorId: actor.id,
    action: 'shop.approved', details: { shopName: shop.name, ownerEmail: shop.ownerEmail }, ipAddress,
  });
  notificationService.notifyUser({
    userId: shop.owner, type: 'shop_approved', title: 'Your shop is approved',
    message: `Your shop "${shop.name}" has been approved and is now active on FreshLocal.`,
    metadata: { shopId: String(shop._id) }, dedupeKey: `shop:${String(shop._id)}:approved`,
  }).catch((error) => console.error('Shop approval notification failed:', error.message));
  return { shop: { id: shop.id, name: shop.name, registrationStatus: shop.registrationStatus, isActive: shop.isActive } };
}

async function rejectShop({ shopId, actor, reason, ipAddress }) {
  const shop = await Shop.findOneAndUpdate(
    { _id: shopId, registrationStatus: 'pending_approval', isActive: false },
    {
      $set: {
        registrationStatus: 'rejected',
        isActive: false,
        isAcceptingOrders: false,
        rejectedAt: new Date(),
        rejectedBy: actor.id,
        rejectionReason: reason,
      },
    },
    { new: true },
  );
  if (!shop) throw new AppError('Shop not found or is no longer awaiting approval', 409);

  await writeAuditOrRollback({
    shop, previousStatus: 'pending_approval', actorId: actor.id,
    action: 'shop.rejected', details: { shopName: shop.name, ownerEmail: shop.ownerEmail, reason }, ipAddress,
  });
  notificationService.notifyUser({
    userId: shop.owner, type: 'shop_rejected', title: 'Shop registration update',
    message: `Your shop "${shop.name}" was not approved. Reason: ${reason}`,
    metadata: { shopId: String(shop._id) }, dedupeKey: `shop:${String(shop._id)}:rejected`,
  }).catch((error) => console.error('Shop rejection notification failed:', error.message));
  return { shop: { id: shop.id, name: shop.name, registrationStatus: shop.registrationStatus, isActive: shop.isActive } };
}

module.exports = { getShopSummary, listShops, approveShop, rejectShop };
