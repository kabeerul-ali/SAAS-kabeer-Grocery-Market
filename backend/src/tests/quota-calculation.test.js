const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateResetFeePaise, quotaView } = require('../services/quota.service');

test('quota reset fee uses integer paise and rounds to the nearest paise', () => {
  assert.equal(calculateResetFeePaise(100000, 2), 2000);
  assert.equal(calculateResetFeePaise(12345, 2), 247);
  assert.equal(calculateResetFeePaise(1, 2), 0);
});
test('quota reset fee rejects invalid sales and percentages', () => {
  assert.throws(() => calculateResetFeePaise(-1, 2));
  assert.throws(() => calculateResetFeePaise(100, 0));
  assert.throws(() => calculateResetFeePaise(100, 101));
});
test('quota summary never reports negative remaining quota and caps usage at 100 percent', () => {
  const view = quotaView({
    _id: 'shop', name: 'Demo', quotaLimitPaise: 10000,
    quotaConsumedPaise: 12500, isAcceptingOrders: false,
  }, 50000);
  assert.equal(view.remainingQuota, 0);
  assert.equal(view.usagePercent, 100);
  assert.equal(view.isExhausted, true);
  assert.equal(view.resetFee, 10);
});

test('quota reset becomes eligible at 40 percent usage, not before', () => {
  const shop = {
    _id: 'shop', name: 'Demo', quotaLimitPaise: 10000,
    quotaConsumedPaise: 3999, isAcceptingOrders: true,
  };
  assert.equal(quotaView(shop, 50000).isResetEligible, false);
  shop.quotaConsumedPaise = 4000;
  const eligible = quotaView(shop, 50000);
  assert.equal(eligible.isResetEligible, true);
  assert.equal(eligible.resetThresholdPercent, 40);
  assert.equal(eligible.resetFee, 10);
});
