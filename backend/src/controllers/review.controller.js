const service = require('../services/review.service');

async function create(req, res) {
  const data = await service.createReview(req.user.id, req.validated.body);
  res.status(201).json({ success: true, data, message: 'Your verified-purchase review was published.' });
}
async function update(req, res) {
  const data = await service.updateReview(req.user.id, req.validated.params.reviewId, req.validated.body);
  res.json({ success: true, data, message: 'Review updated.' });
}
async function remove(req, res) {
  const data = await service.removeReview(req.user.id, req.validated.params.reviewId);
  res.json({ success: true, data, message: 'Review removed.' });
}
async function mine(req, res) {
  res.json({ success: true, data: await service.listMyReviews(req.user.id) });
}
async function productReviews(req, res) {
  res.json({ success: true, data: await service.listProductReviews(req.validated.params.productId, req.validated.query.page, req.validated.query.limit) });
}
async function shopReviews(req, res) {
  res.json({ success: true, data: await service.listShopReviews(req.validated.params.shopId, req.validated.query.page, req.validated.query.limit) });
}
async function adminList(req, res) {
  res.json({ success: true, data: await service.listAdminReviews(req.validated.query) });
}
async function moderate(req, res) {
  const data = await service.moderateReview(req.user.id, req.validated.params.reviewId, req.validated.body, req.ip);
  res.json({ success: true, data, message: 'Review moderation decision saved.' });
}
module.exports = { create, update, remove, mine, productReviews, shopReviews, adminList, moderate };
