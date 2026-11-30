const User = require('../models/user.model');
const AppError = require('../utils/app-error');

async function updateProfile(userId, data) {
  const user = await User.findOne({ _id: userId, role: 'customer', isActive: true });
  if (!user) throw new AppError('Customer account not found.', 404);
  user.name = data.name;
  if (data.phone !== undefined) user.phone = data.phone;
  await user.save();
  return user.toSafeObject();
}

async function changePassword(userId, data) {
  const user = await User.findOne({ _id: userId, role: 'customer', isActive: true })
    .select('+password +tokenVersion');
  if (!user || !(await user.comparePassword(data.currentPassword))) {
    throw new AppError('Your current password is incorrect.', 400);
  }
  user.password = data.newPassword;
  user.tokenVersion += 1;
  await user.save();
  return { requiresLogin: true };
}

module.exports = { updateProfile, changePassword };
