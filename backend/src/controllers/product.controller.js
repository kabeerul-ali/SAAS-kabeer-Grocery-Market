const service = require('../services/product.service');

async function create(req, res) {
  const data = await service.createProduct(req.user.id, req.validated.body, req.file);
  res.status(201).json({ success: true, data, message: 'Product created successfully.' });
}
async function update(req, res) {
  const data = await service.updateProduct(req.user.id, req.validated.params.productId, req.validated.body, req.file);
  res.status(200).json({ success: true, data, message: 'Product updated successfully.' });
}
async function adjustInventory(req, res) {
  const data = await service.adjustInventory(req.user.id, req.validated.params.productId, req.validated.body);
  res.status(200).json({ success: true, data, message: 'Inventory updated successfully.' });
}
async function deactivate(req, res) {
  const data = await service.deactivateProduct(req.user.id, req.validated.params.productId);
  res.status(200).json({ success: true, data, message: 'Product deactivated. Historical records are preserved.' });
}
async function ownerList(req, res) {
  const data = await service.listOwnerProducts(req.user.id, req.validated.query);
  res.status(200).json({ success: true, data });
}
async function inventory(req, res) {
  const data = await service.listInventory(req.user.id, req.validated.params.productId);
  res.status(200).json({ success: true, data });
}
async function publicList(req, res) {
  const data = await service.listPublicProducts(req.validated.query);
  res.status(200).json({ success: true, data });
}
async function publicDetail(req, res) {
  const data = await service.getPublicProduct(req.validated.params.productId);
  res.status(200).json({ success: true, data });
}
async function categories(_req, res) {
  const data = await service.listCategories();
  res.status(200).json({ success: true, data });
}
async function adminCategories(_req, res) {
  const data = await service.listAllCategories();
  res.status(200).json({ success: true, data });
}
async function createCategory(req, res) {
  const data = await service.createCategory(req.validated.body, req.user.id, req.ip);
  res.status(201).json({ success: true, data, message: 'Product category created.' });
}
async function updateCategory(req, res) {
  const data = await service.updateCategory(req.validated.params.categoryId, req.validated.body, req.user.id, req.ip);
  res.status(200).json({ success: true, data, message: 'Product category updated.' });
}

module.exports = {
  create, update, adjustInventory, deactivate, ownerList, inventory,
  publicList, publicDetail, categories, adminCategories, createCategory, updateCategory,
};
