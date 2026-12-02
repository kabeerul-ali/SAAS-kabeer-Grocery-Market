const test = require('node:test');
const assert = require('node:assert/strict');
const { distanceMeters, matchRadiusMeters } = require('./delivery.service');

test('delivery distance uses GeoJSON [longitude, latitude] coordinates', () => {
  const origin = { type: 'Point', coordinates: [77.0, 28.0] };
  assert.equal(distanceMeters(origin, origin), 0);
  const oneLatitudeDegree = distanceMeters(origin, { type: 'Point', coordinates: [77.0, 29.0] });
  assert.ok(oneLatitudeDegree > 111000 && oneLatitudeDegree < 111300);
});

test('delivery distance safely rejects missing or malformed coordinates', () => {
  assert.equal(distanceMeters(null, { coordinates: [77, 28] }), null);
  assert.equal(distanceMeters({ coordinates: [77] }, { coordinates: [77, 28] }), null);
  assert.equal(distanceMeters({ coordinates: [Number.NaN, 28] }, { coordinates: [77, 28] }), null);
  assert.equal(distanceMeters({ coordinates: [181, 28] }, { coordinates: [77, 28] }), null);
});

test('delivery matching radius defaults to five kilometres and clamps unsafe values', () => {
  const original = process.env.DELIVERY_MATCH_RADIUS_KM;
  delete process.env.DELIVERY_MATCH_RADIUS_KM;
  assert.equal(matchRadiusMeters(), 5000);
  process.env.DELIVERY_MATCH_RADIUS_KM = '2.5';
  assert.equal(matchRadiusMeters(), 2500);
  process.env.DELIVERY_MATCH_RADIUS_KM = '100';
  assert.equal(matchRadiusMeters(), 20000);
  if (original === undefined) delete process.env.DELIVERY_MATCH_RADIUS_KM;
  else process.env.DELIVERY_MATCH_RADIUS_KM = original;
});

test('delivery presence validation requires bounded GPS coordinates and an explicit state', () => {
  const { presenceSchema } = require('../validators/delivery.validators');
  const valid = { body: { latitude: 28.4, longitude: 77.3, availability: 'available' }, params: {}, query: {} };
  assert.equal(presenceSchema.parse(valid).body.availability, 'available');
  assert.throws(() => presenceSchema.parse({
    body: { latitude: 120, longitude: 77.3, availability: 'available' }, params: {}, query: {},
  }));
  assert.throws(() => presenceSchema.parse({
    body: { latitude: 28.4, longitude: 77.3, availability: 'busy' }, params: {}, query: {},
  }));
});

test('pending nearby orders are retried when a delivery partner comes online', async () => {
  const Shop = require('../models/shop.model');
  const ShopOrder = require('../models/shop-order.model');
  const User = require('../models/user.model');
  const notificationService = require('./notification.service');
  const deliveryService = require('./delivery.service');

  const originals = {
    shopFind: Shop.find,
    shopOrderFind: ShopOrder.find,
    shopOrderFindOne: ShopOrder.findOne,
    shopOrderUpdateOne: ShopOrder.updateOne,
    userFind: User.find,
    notifyUsers: notificationService.notifyUsers,
  };
  const location = { type: 'Point', coordinates: [77.3, 28.4] };
  const shopOrder = {
    _id: 'shop-order-test',
    shop: { _id: 'shop-test', name: 'Test Grocery', address: 'Test address', location },
    order: { orderNumber: 'TEST-001' },
    deliveryOfferStatus: 'waiting',
    deliveryOfferIds: [],
    deliveryOfferExpiresAt: null,
    items: [{ productName: 'Rice' }],
    subtotalPaise: 12000,
    deliveryAddress: {
      line1: '22 Test Road', landmark: 'Near Park',
      city: 'Faridabad', state: 'Haryana', postalCode: '121001',
    },
  };
  const partner = { _id: 'partner-test', location, activeAssignedOrders: 4 };
  const query = (value) => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    lean: async () => value,
  });
  let notifications = [];

  Shop.find = () => query([{ _id: 'shop-test' }]);
  ShopOrder.find = () => query([{ _id: 'shop-order-test' }]);
  ShopOrder.findOne = () => query(shopOrder);
  ShopOrder.updateOne = async () => ({ modifiedCount: 1 });
  User.find = () => query([partner]);
  notificationService.notifyUsers = async (entries) => {
    notifications = entries;
    return entries.map(() => ({ status: 'fulfilled', value: null }));
  };

  try {
    const result = await deliveryService.dispatchPendingForPartner(location);
    assert.deepEqual(result, {
      nearbyShops: 1, pendingOrders: 1, offered: 1, failures: 0,
    });
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].userId, partner._id);
    assert.equal(notifications[0].type, 'delivery_offer');
    assert.equal(notifications[0].metadata.shopOrderId, shopOrder._id);
    assert.equal(notifications[0].metadata.deliveryAddress, '22 Test Road, Near Park, Faridabad, Haryana, 121001');
    assert.match(notifications[0].message, /Deliver to: 22 Test Road/);
    assert.equal(notifications[0].sendEmail, false);
  } finally {
    Shop.find = originals.shopFind;
    ShopOrder.find = originals.shopOrderFind;
    ShopOrder.findOne = originals.shopOrderFindOne;
    ShopOrder.updateOne = originals.shopOrderUpdateOne;
    User.find = originals.userFind;
    notificationService.notifyUsers = originals.notifyUsers;
  }
});

test('delivery dispatch reports when no nearby partner is eligible', async () => {
  const ShopOrder = require('../models/shop-order.model');
  const User = require('../models/user.model');
  const deliveryService = require('./delivery.service');
  const originalFindOne = ShopOrder.findOne;
  const originalUserFind = User.find;
  const originalUpdateOne = ShopOrder.updateOne;
  const location = { type: 'Point', coordinates: [77.3, 28.4] };
  const shopOrder = {
    _id: 'shop-order-waiting',
    shop: { _id: 'shop-test', name: 'Test Grocery', address: 'Test address', location },
    order: { orderNumber: 'TEST-002' },
  };
  const query = (value) => ({
    populate() { return this; },
    select() { return this; },
    lean: async () => value,
  });
  let update;

  ShopOrder.findOne = () => query(shopOrder);
  User.find = () => query([]);
  ShopOrder.updateOne = async (filter, change) => {
    update = { filter, change };
    return { modifiedCount: 1 };
  };

  try {
    const result = await deliveryService.dispatchShopOrder(shopOrder._id);
    assert.deepEqual(result, { offered: 0, reason: 'no_nearby_partners' });
    assert.equal(update.change.$set.deliveryOfferStatus, 'waiting');
    assert.deepEqual(update.change.$set.deliveryOfferIds, []);
  } finally {
    ShopOrder.findOne = originalFindOne;
    User.find = originalUserFind;
    ShopOrder.updateOne = originalUpdateOne;
  }
});



test('delivery partners can stay online with existing active orders without a workload lock', async () => {
  const User = require('../models/user.model');
  const Shop = require('../models/shop.model');
  const ShopOrder = require('../models/shop-order.model');
  const deliveryService = require('./delivery.service');
  const originals = {
    findOneAndUpdate: User.findOneAndUpdate,
    shopFind: Shop.find,
    shopOrderCount: ShopOrder.countDocuments,
  };
  const location = { type: 'Point', coordinates: [77.3, 28.4] };
  let updateFilter;
  let updateDocument;
  const userQuery = {
    select() { return this; },
    lean: async () => ({ _id: 'partner-multi', deliveryAvailability: 'available', lastLocationAt: new Date() }),
  };
  const emptyQuery = {
    select() { return this; },
    sort() { return this; },
    lean: async () => [],
  };
  // Mongoose returns a chainable Query here, not a Promise; keep the mock's
  // shape aligned so production's .select().lean() chain is exercised.
  User.findOneAndUpdate = (filter, update) => {
    updateFilter = filter;
    updateDocument = update;
    return userQuery;
  };
  Shop.find = () => emptyQuery;
  ShopOrder.countDocuments = async () => {
    throw new Error('Active assigned-order count must not block online presence');
  };

  try {
    const result = await deliveryService.updatePresence('partner-multi', {
      latitude: 28.4, longitude: 77.3, availability: 'available',
    });
    assert.equal(result.availability, 'available');
    assert.equal(updateDocument.$set.deliveryAvailability, 'available');
    assert.equal(updateFilter.deliveryAvailability, undefined);
  } finally {
    User.findOneAndUpdate = originals.findOneAndUpdate;
    Shop.find = originals.shopFind;
    ShopOrder.countDocuments = originals.shopOrderCount;
  }
});

test('delivery dashboard lists more than one hundred active assigned shop orders', async () => {
  const ShopOrder = require('../models/shop-order.model');
  const deliveryService = require('./delivery.service');
  const originalFind = ShopOrder.find;
  const orders = Array.from({ length: 105 }, (_, index) => ({
    _id: 'shop-order-' + index,
    order: { orderNumber: 'ORDER-' + index },
    shop: { name: 'Shop ' + index, address: 'Pickup address' },
    customer: { name: 'Customer ' + index, phone: '9000000000' },
    deliveryAddress: { line1: 'Home ' + index, city: 'Faridabad' },
    items: [{ productName: 'Rice', quantity: 1, unit: 'kg' }],
    subtotalPaise: 10000,
    deliveryAssignedAt: new Date(),
    status: 'shipped',
  }));
  const query = {
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    lean: async () => orders,
  };
  ShopOrder.find = () => query;
  try {
    const deliveries = await deliveryService.listAssignedDeliveries('partner-multi', { status: 'active' });
    assert.equal(deliveries.length, 105);
    assert.equal(deliveries[104].id, 'shop-order-104');
  } finally {
    ShopOrder.find = originalFind;
  }
});
