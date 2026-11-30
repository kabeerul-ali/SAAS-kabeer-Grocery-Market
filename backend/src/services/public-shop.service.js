const Shop = require('../models/shop.model');
const AppError = require('../utils/app-error');

function configuredRadiusKm() {
  const configured = Number(process.env.SHOP_SEARCH_RADIUS_KM);
  return Number.isFinite(configured) && configured > 0 ? Math.min(configured, 50) : 5;
}

async function findNearbyShops({ lat, lng }) {
  const radiusKm = configuredRadiusKm();
  const shops = await Shop.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [lng, lat] },
        distanceField: 'distanceMeters',
        maxDistance: radiusKm * 1000,
        spherical: true,
        query: { registrationStatus: 'active', isActive: true },
      },
    },
    { $sort: { distanceMeters: 1 } },
    { $limit: 50 },
    {
      $project: {
        name: 1, address: 1, location: 1, ownerPhone: 1,
        isAcceptingOrders: 1, distanceMeters: 1,
      },
    },
  ]);

  return {
    radiusKm,
    shops: shops.map((shop) => ({
      id: String(shop._id),
      name: shop.name,
      address: shop.address,
      phone: shop.ownerPhone,
      location: shop.location,
      isAcceptingOrders: shop.isAcceptingOrders,
      distanceKm: Math.round((shop.distanceMeters / 1000) * 100) / 100,
    })),
  };
}

async function getPublicShop(shopId) {
  const shop = await Shop.findOne({
    _id: shopId,
    registrationStatus: 'active',
    isActive: true,
  }).select('name address location ownerPhone isAcceptingOrders createdAt').lean();

  if (!shop) throw new AppError('Shop not found.', 404);
  return {
    id: String(shop._id),
    name: shop.name,
    address: shop.address,
    phone: shop.ownerPhone,
    location: shop.location,
    isAcceptingOrders: shop.isAcceptingOrders,
    createdAt: shop.createdAt,
  };
}

module.exports = { findNearbyShops, getPublicShop, configuredRadiusKm };
