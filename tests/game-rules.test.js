const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../game-rules.js');

test('an officer acts once in a strategic month and is available next month', () => {
  const officer = {};
  assert.equal(rules.canAct(officer, 1), true);
  assert.equal(rules.markActed(officer, 1), true);
  assert.equal(rules.canAct(officer, 1), false);
  assert.equal(rules.markActed(officer, 1), false);
  assert.equal(rules.canAct(officer, 2), true);
  assert.equal(rules.markActed(officer, 2), true);
});

test('January taxes and June harvests are development based and idempotent', () => {
  const state = {
    p: 0,
    month: 13,
    city: [{ f: 0, gold: 100, food: 400, dev: 50, taxYear: 200, harvestYear: 200 },
      { f: 1, gold: 200, food: 0, dev: 20, taxYear: 200, harvestYear: 200 },
      { f: 4, gold: 0, food: 0, dev: 50, taxYear: 200, harvestYear: 200 }]
  };
  assert.deepEqual(rules.collectEconomy(state), { taxes: 2000, harvest: 0 });
  assert.deepEqual(rules.collectEconomy(state), { taxes: 0, harvest: 0 });
  assert.deepEqual(state.city.map(city => city.gold), [2100, 1000, 0]);
  state.month = 18;
  assert.deepEqual(rules.collectEconomy(state), { taxes: 0, harvest: 2500 });
  assert.deepEqual(rules.collectEconomy(state), { taxes: 0, harvest: 0 });
  assert.deepEqual(state.city.map(city => city.food), [2900, 1000, 0]);
});

test('recruitment scales with city development and respects capacity', () => {
  assert.equal(rules.recruitmentAmount(0, 1, 0), 1000);
  assert.equal(rules.recruitmentAmount(50, 1, 0), 1500);
  assert.equal(rules.recruitmentAmount(100, 1, 0), 2000);
  assert.equal(rules.recruitmentAmount(500, 1, 5900), 100);
  assert.equal(rules.recruitmentAmount(50, 1, 6000), 0);
});

test('deployment provisions are deducted once and consumed by battle days', () => {
  const units = [{ troops: 2000 }, { troops: 3000 }];
  const city = { food: 12000 };
  const packed = rules.deploymentFood(city, units);
  city.food -= packed;
  assert.equal(packed, 10000);
  assert.equal(city.food, 2000);
  const day = rules.consumeBattleDay(packed, units);
  assert.deepEqual(day, {
    provisions: 9500, foodUsed: 500, ration: 500, short: false, casualties: [0, 0]
  });
  const partial = rules.consumeBattleDay(100, units);
  assert.equal(partial.provisions, 0);
  assert.equal(partial.foodUsed, 100);
  assert.equal(partial.short, true);
  assert.deepEqual(partial.casualties, [100, 150]);
});

test('legacy saves migrate without replacing existing data or granting duplicate income', () => {
  const old = { p: 0, month: 6, ap: 2, o: [{ n: 'general', done: 1 }], city: [
    { f: 0, gold: 1234, dev: 30, legacy: 'kept' }, { f: 4, gold: 0, dev: 50 }
  ], extra: 'kept' };
  rules.migrate(old, 3);
  assert.equal(old.city.length, 3);
  assert.equal(old.city[0].gold, 1234);
  assert.equal(old.city[0].food, 5000);
  assert.equal(old.city[0].legacy, 'kept');
  assert.equal(old.o[0].actionMonth, 6);
  assert.equal(old.ap, 2);
  assert.equal(old.extra, 'kept');
  assert.deepEqual(rules.collectEconomy(old), { taxes: 0, harvest: 0 });
  const modern = { p: 0, month: 7, ap: 3, o: [{ actionMonth: 5 }], city: [
    { f: 0, gold: 100, dev: 50, food: 777, taxYear: 200, harvestYear: 200 }
  ] };
  rules.migrate(modern, 1);
  assert.equal(modern.city[0].food, 777);
  assert.equal(modern.city[0].taxYear, 200);
  assert.equal(modern.o[0].actionMonth, 5);
});

test('old and current JSON saves decode while preserving fields and seasonal markers', () => {
  const oldSave = JSON.stringify({
    p: 0, month: 1, o: [{ n: 'legacy', done: 1 }], city: [{ f: 0, gold: 765, dev: 25, tag: 'keep' }]
  });
  const legacy = rules.decodeSave(oldSave, 2);
  assert.equal(legacy.city[0].gold, 765);
  assert.equal(legacy.city[0].food, 5000);
  assert.equal(legacy.city[0].tag, 'keep');
  assert.equal(legacy.o[0].actionMonth, 1);
  assert.deepEqual(rules.collectEconomy(legacy), { taxes: 0, harvest: 0 });
  const current = JSON.stringify({
    p: 0, month: 18, ap: 4, o: [{ actionMonth: 18 }], city: [
      { f: 0, gold: 900, dev: 20, food: 1234, taxYear: 201, harvestYear: 201 }
    ]
  });
  const modern = rules.decodeSave(current, 1);
  assert.equal(modern.ap, 4);
  assert.equal(modern.city[0].food, 1234);
  assert.deepEqual(rules.collectEconomy(modern), { taxes: 0, harvest: 0 });
  assert.throws(() => rules.decodeSave('{"month":1}', 1), /Invalid saved game/);
});

test('battle ration requirements round up each unit and zero-food deployments carry none', () => {
  assert.equal(rules.dailyRation([{ troops: 1 }, { troops: 1000 }]), 101);
  assert.equal(rules.deploymentFood({ food: 0 }, [{ troops: 1000 }]), 0);
  assert.equal(rules.deploymentFood({ food: 50 }, [{ troops: 1000 }]), 50);
});

test('battle outcomes return unused provisions to the captured city or retreat source', () => {
  const units = [{ troops: 1000 }];
  const victory = rules.settleBattle({
    provisions: 1000, units, dayConsumed: false, victory: true, sourceFood: 2000, destinationFood: 300
  });
  assert.equal(victory.provisions, 900);
  assert.equal(victory.destinationFood, 1200);
  assert.equal(victory.sourceFood, 2000);
  const retreat = rules.settleBattle({
    provisions: 1000, units, dayConsumed: false, victory: false, sourceFood: 2000, destinationFood: 300
  });
  assert.equal(retreat.sourceFood, 2900);
  assert.equal(retreat.destinationFood, 300);
  const afterEndDay = rules.settleBattle({
    provisions: 900, units, dayConsumed: true, victory: true, sourceFood: 2000, destinationFood: 300
  });
  assert.equal(afterEndDay.foodUsed, 0);
  assert.equal(afterEndDay.destinationFood, 1200);
});
