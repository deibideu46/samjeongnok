const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../battle-rules.js');

const emptyField = () => Array(rules.WIDTH * rules.HEIGHT).fill('');

test('battlefield dimensions provide a larger 12 by 10 grid', () => {
  assert.equal(rules.WIDTH, 12);
  assert.equal(rules.HEIGHT, 10);
  assert.equal(emptyField().length, 120);
});

test('infantry and cavalry movement respect their per-turn movement limit', () => {
  const terrain = emptyField();
  assert.equal(rules.movementAllowed({ from: 13, to: 15, terrain, troopType: 'infantry' }), true);
  assert.equal(rules.movementAllowed({ from: 13, to: 16, terrain, troopType: 'infantry' }), false);
  assert.equal(rules.movementAllowed({ from: 13, to: 16, terrain, troopType: 'cavalry' }), true);
  assert.equal(rules.movementAllowed({ from: 13, to: 14, terrain, troopType: 'cavalry', moved: true }), false);
});

test('movement cannot cross or enter blocked terrain or occupied cells', () => {
  const terrain = emptyField();
  terrain[14] = 'w';
  assert.equal(rules.movementAllowed({ from: 13, to: 15, terrain }), false);
  terrain[14] = '';
  assert.equal(rules.movementAllowed({ from: 13, to: 14, terrain, occupied: [14] }), false);
  assert.equal(rules.movementAllowed({ from: 13, to: 13, terrain }), false);
});

test('troop types determine legal attack range and each unit acts once per turn', () => {
  assert.equal(rules.attackAllowed({ from: 13, to: 15, troopType: 'archer' }), true);
  assert.equal(rules.attackAllowed({ from: 13, to: 16, troopType: 'archer' }), true);
  assert.equal(rules.attackAllowed({ from: 13, to: 16, troopType: 'infantry' }), false);
  assert.equal(rules.attackAllowed({ from: 13, to: 14, troopType: 'infantry', acted: true }), false);
  assert.equal(rules.attackAllowed({ from: 13, to: 14, targetAlive: false }), false);
  assert.equal(rules.actionAllowed({ acted: false }), true);
  assert.equal(rules.actionAllowed({ acted: true }), false);
});

test('the counter triangle favors cavalry over infantry, infantry over archers, and archers over cavalry', () => {
  assert.equal(rules.counterMultiplier('cavalry', 'infantry'), 1.25);
  assert.equal(rules.counterMultiplier('infantry', 'archer'), 1.25);
  assert.equal(rules.counterMultiplier('archer', 'cavalry'), 1.25);
  assert.equal(rules.counterMultiplier('infantry', 'cavalry'), 0.8);
  assert.equal(rules.counterMultiplier('archer', 'infantry'), 0.8);
  assert.equal(rules.counterMultiplier('cavalry', 'archer'), 0.8);
  assert.equal(rules.counterMultiplier('archer', 'archer'), 1);
  assert.equal(rules.combatMultiplier('cavalry', 'infantry'), 1.15 * 1.25);
  assert.equal(rules.combatMultiplier('archer', 'infantry'), 0.85 * 0.8);
});
