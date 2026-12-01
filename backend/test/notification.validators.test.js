const test = require('node:test');
const assert = require('node:assert/strict');
const Notification = require('../src/models/notification.model');
const { listNotificationsSchema, notificationIdSchema } = require('../src/validators/notification.validators');

test('notification listing validates pagination and transforms unreadOnly', () => {
  const result = listNotificationsSchema.safeParse({
    body: {}, params: {}, query: { page: '2', limit: '10', unreadOnly: 'true' },
  });
  assert.equal(result.success, true);
  assert.equal(result.data.query.page, 2);
  assert.equal(result.data.query.limit, 10);
  assert.equal(result.data.query.unreadOnly, true);
  assert.equal(listNotificationsSchema.safeParse({ body: {}, params: {}, query: { limit: '100' } }).success, false);
});

test('notification read endpoint accepts only a Mongo resource id', () => {
  assert.equal(notificationIdSchema.safeParse({
    body: {}, params: { notificationId: '507f1f77bcf86cd799439011' }, query: {},
  }).success, true);
  assert.equal(notificationIdSchema.safeParse({
    body: {}, params: { notificationId: 'not-an-id' }, query: {},
  }).success, false);
});

test('notification model restricts event types and indexes idempotency keys', () => {
  const schema = Notification.schema;
  assert.deepEqual(schema.path('type').enumValues, [
    'welcome', 'shop_registration_paid', 'shop_approved', 'shop_rejected',
    'order_placed', 'order_status', 'order_cancelled', 'cod_collected',
    'delivery_assigned', 'quota_exhausted', 'quota_reset',
    'delivery_offer', 'delivery_offer_closed',
  ]);
  assert.equal(schema.path('dedupeKey').options.unique, true);
  assert.equal(schema.path('recipient').options.required, true);
});
