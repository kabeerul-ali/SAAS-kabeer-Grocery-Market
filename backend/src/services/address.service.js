const Address = require('../models/address.model');
const AppError = require('../utils/app-error');

async function list(customerId) {
  return Address.find({ customer: customerId }).sort({ isDefault: -1, createdAt: -1 }).lean();
}
async function create(customerId, data) {
  if (data.isDefault) await Address.updateMany({ customer: customerId }, { $set: { isDefault: false } });
  const existing = await Address.exists({ customer: customerId });
  return Address.create({ ...data, customer: customerId, isDefault: data.isDefault ?? !existing });
}
async function update(customerId, addressId, data) {
  const address = await Address.findOne({ _id: addressId, customer: customerId });
  if (!address) throw new AppError('Delivery address not found.', 404);
  if (data.isDefault === true) await Address.updateMany({ customer: customerId, _id: { $ne: addressId } }, { $set: { isDefault: false } });
  Object.assign(address, data);
  await address.save();
  return address;
}
async function remove(customerId, addressId) {
  const address = await Address.findOneAndDelete({ _id: addressId, customer: customerId });
  if (!address) throw new AppError('Delivery address not found.', 404);
  if (address.isDefault) {
    const next = await Address.findOne({ customer: customerId }).sort({ createdAt: -1 });
    if (next) { next.isDefault = true; await next.save(); }
  }
  return { deleted: true };
}
module.exports = { list, create, update, remove };
