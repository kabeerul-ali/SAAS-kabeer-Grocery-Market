const service = require('../services/public-shop.service');

async function nearby(req, res) {
  const data = await service.findNearbyShops(req.validated.query);
  res.status(200).json({ success: true, data });
}

async function detail(req, res) {
  const data = await service.getPublicShop(req.validated.params.shopId);
  res.status(200).json({ success: true, data });
}

module.exports = { nearby, detail };
