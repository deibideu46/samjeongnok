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

test('class recruitment uses the selected castle garrison capacity without blocking starting reserves', () => {
  const officers = Array.from({ length: 7 }, () => ({ l: 1 }));
  assert.equal(rules.castleRecruitmentAmount(50, officers, {
    infantry: 21000, cavalry: 0, archer: 0
  }), 1500);
  assert.equal(rules.castleRecruitmentAmount(100, [{ l: 1 }], {
    infantry: 6000, cavalry: 0, archer: 0
  }), 0);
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

test('legacy officer troops migrate into class reserves exactly once', () => {
  const state = {
    p: 0, month: 4, o: [
      { n: 'horse', f: 0, c: 0, t: 1200, w: 90, i: 40 },
      { n: 'bow', f: 1, c: 1, t: 800, w: 50, i: 85 },
      { n: 'foot', f: 0, c: 0, t: 600, w: 50, i: 50 }
    ],
    city: [{ f: 0 }, { f: 1 }]
  };
  rules.migrate(state, 2);
  assert.deepEqual(state.city.map(city => city.reserves), [
    { infantry: 600, cavalry: 1200, archer: 0 },
    { infantry: 0, cavalry: 0, archer: 800 }
  ]);
  assert.deepEqual(state.o.map(officer => officer.t), [0, 0, 0]);
  rules.migrate(state, 2);
  assert.equal(rules.reserveTotal(state.city[0].reserves), 1800);
  assert.equal(state.troopSchema, 1);
});

test('castle reserves accept only nonnegative class counts and report casualties per class', () => {
  const reserves = { infantry: 200, cavalry: 0, archer: 75 };
  assert.equal(rules.adjustReserve(reserves, 'cavalry', 40), true);
  assert.equal(rules.adjustReserve(reserves, 'infantry', -201), false);
  assert.equal(rules.adjustReserve(reserves, 'archer', -25), true);
  assert.equal(rules.adjustReserve(reserves, 'unknown', 10), false);
  assert.equal(rules.adjustReserve(reserves, 'infantry', 1.5), false);
  assert.deepEqual(reserves, { infantry: 200, cavalry: 40, archer: 50 });
  assert.equal(rules.reserveTotal(reserves), 290);
  assert.deepEqual(rules.troopReturns(
    { infantry: 200, cavalry: 40, archer: 50 },
    { infantry: 180, cavalry: 0, archer: 55 }
  ), {
    infantry: { survivors: 180, casualties: 20 },
    cavalry: { survivors: 0, casualties: 40 },
    archer: { survivors: 50, casualties: 0 }
  });
});

test('local and foreign officer recruitment candidates are restricted to the selected castle and neighbors', () => {
  const local = { n: 'free', f: 4, c: 2 };
  const nearby = { n: 'neighbor', f: 1, c: 3, loy: 50 };
  const remote = { n: 'remote', f: 1, c: 8, loy: 50 };
  const ruler = { n: 'ruler', f: 1, c: 3, loy: 50 };
  assert.equal(rules.eligibleFreeOfficer(local, 2, 0, 0), true);
  assert.equal(rules.eligibleFreeOfficer(local, 3, 0, 0), false);
  assert.equal(rules.eligibleFreeOfficer(local, 2, 0, 1), false);
  assert.equal(rules.eligibleForeignOfficer(nearby, 0, [2, 3], 'lord'), true);
  assert.equal(rules.eligibleForeignOfficer(remote, 0, [2, 3], 'lord'), false);
  assert.equal(rules.eligibleForeignOfficer(local, 0, [2, 3], 'lord'), false);
  assert.equal(rules.eligibleForeignOfficer(ruler, 0, [2, 3], 'ruler'), false);
  assert.equal(rules.foreignRecruitmentChance({ h: 80 }, { loy: 50 }), 45);
  assert.equal(rules.foreignRecruitmentChance({ h: 100 }, { loy: 0 }), 70);
  assert.equal(rules.recruitmentSucceeds(45, () => 0.449), true);
  assert.equal(rules.recruitmentSucceeds(45, () => 0.45), false);
});

test('combat experience levels officers once per threshold and raises the documented stats', () => {
  const officer = { w: 80, i: 70, l: 1, x: 90 };
  assert.equal(rules.attackStat(officer), 41);
  assert.equal(rules.defenseStat(officer), 35);
  assert.equal(rules.gainExperience(officer, 10), 1);
  assert.deepEqual(officer, { w: 80, i: 70, l: 2, x: 0 });
  assert.equal(rules.attackStat(officer), 44);
  assert.equal(rules.defenseStat(officer), 38);
  assert.equal(rules.gainExperience(officer, 2000), 5);
  assert.deepEqual(officer, { w: 80, i: 70, l: 7, x: 0 });
  const veteran = { w: 10, i: 10, l: 50, x: 4990 };
  assert.equal(rules.gainExperience(veteran, 100), 0);
  assert.equal(veteran.x, 4999);
});

test('AI invasion threshold and class-specific conquest or defense losses are deterministic', () => {
  assert.equal(rules.aiInvasionWins(130, 100), false);
  assert.equal(rules.aiInvasionWins(131, 100), true);
  const captured = rules.resolveAiInvasion(
    { infantry: 100, cavalry: 40, archer: 20 },
    { infantry: 20, cavalry: 40, archer: 60 },
    true,
    true
  );
  assert.deepEqual(captured, {
    attackers: { infantry: 50, cavalry: 20, archer: 10 },
    defenders: { infantry: 42, cavalry: 17, archer: 8 },
    relief: { infantry: 10, cavalry: 20, archer: 30 }
  });
  const defended = rules.resolveAiInvasion(
    { infantry: 100, cavalry: 40, archer: 20 },
    { infantry: 20, cavalry: 40, archer: 60 },
    false,
    true
  );
  assert.deepEqual(defended, {
    attackers: { infantry: 70, cavalry: 28, archer: 14 },
    defenders: { infantry: 17, cavalry: 34, archer: 51 },
    relief: { infantry: 0, cavalry: 0, archer: 0 }
  });
});

test('AI monthly reinforcement restores its class reserves within the legacy per-officer cap', () => {
  const city = { reserves: { infantry: 7900, cavalry: 0, archer: 0 } };
  const officers = [
    { w: 50, i: 50, m: 60 },
    { w: 90, i: 30, m: 60 }
  ];
  assert.deepEqual(rules.regenerateAiReserves(city, officers), {
    infantry: 8000, cavalry: 300, archer: 0
  });
  assert.deepEqual(officers.map(officer => officer.m), [63, 63]);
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
