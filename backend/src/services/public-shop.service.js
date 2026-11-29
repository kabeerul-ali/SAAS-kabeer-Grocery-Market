const Shop = require('../models/shop.model');
const Review = require('../models/review.model');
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
        name: 1, address: 1, location: 1, ownerPhone: 1, image: 1,
        isAcceptingOrders: 1, distanceMeters: 1,
      },
    },
  ]);

  const shopIds = shops.map((shop) => shop._id);
  const ratings = await Review.aggregate([
    { $match: { type: 'shop', status: 'visible', shop: { $in: shopIds } } },
    { $group: { _id: '$shop', averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
  ]);
  const ratingMap = new Map(ratings.map((item) => [String(item._id), item]));
  return {
    radiusKm,
    shops: shops.map((shop) => {
      const rating = ratingMap.get(String(shop._id));
      return {
        id: String(shop._id),
        name: shop.name,
        address: shop.address,
        image: shop.image || null,
        phone: shop.ownerPhone,
        location: shop.location,
        isAcceptingOrders: shop.isAcceptingOrders,
        distanceKm: Math.round((shop.distanceMeters / 1000) * 100) / 100,
        ratingSummary: {
          averageRating: rating ? Math.round(rating.averageRating * 10) / 10 : 0,
          reviewCount: rating?.reviewCount || 0,
        },
      };
    }),
  };
}

async function getPublicShop(shopId) {
  const shop = await Shop.findOne({
    _id: shopId,
    registrationStatus: 'active',
    isActive: true,
  }).select('name address location ownerPhone image isAcceptingOrders createdAt').lean();

  if (!shop) throw new AppError('Shop not found.', 404);
  const [rating] = await Review.aggregate([
    { $match: { type: 'shop', status: 'visible', shop: shop._id } },
    { $group: { _id: null, averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
  ]);
  return {
    id: String(shop._id),
    name: shop.name,
    address: shop.address,
    image: shop.image || null,
    phone: shop.ownerPhone,
    location: shop.location,
    isAcceptingOrders: shop.isAcceptingOrders,
    createdAt: shop.createdAt,
    ratingSummary: { averageRating: rating ? Math.round(rating.averageRating * 10) / 10 : 0, reviewCount: rating?.reviewCount || 0 },
  };
}

module.exports = { findNearbyShops, getPublicShop, configuredRadiusKm };
