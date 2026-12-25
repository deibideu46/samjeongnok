window.runSyntheticGameBrowserSmoke = function () {
  const assert = (condition, message) => {
    if (!condition) {
      Math.random = originalRandom;
      throw new Error(message);
    }
  };
  const click = selector => {
    const element = document.querySelector(selector);
    assert(element && !element.disabled, `Expected an enabled UI control: ${selector}`);
    element.click();
  };
  const clickHandler = handler => {
    const element = [...document.querySelectorAll('#app button')].find(item => item.getAttribute('onclick') === handler);
    assert(element && !element.disabled, `Expected an enabled game command: ${handler}`);
    element.click();
  };
  const selectOfficer = name => {
    const row = [...document.querySelectorAll('.o')].find(item => item.textContent.includes(name));
    assert(row, `Could not find synthetic officer ${name}`);
    row.click();
  };
  const clickDialogChoice = name => {
    const button = [...document.querySelectorAll('body > div button')].find(item => item.textContent === name);
    assert(button, `Could not find dialog choice ${name}`);
    button.click();
  };

  const storageKeys = Object.keys(localStorage), originalRandom = Math.random;
  assert(storageKeys.length === 0, 'The named isolated browser context should start with empty storage.');
  const legacyCities = Array.from({ length: CITY.length }, () => ({ f: 4, gold: 1500, dev: 50 }));
  legacyCities[15] = { f: 0, gold: 1234, dev: 25, tag: 'synthetic-legacy' };
  const legacyFixture = {
    p: 0, month: 7, ap: 2, extra: 'synthetic-only',
    o: [{ n: 'Legacy Test', f: 0, c: 15, t: 1200, w: 90, i: 40, h: 50, m: 60, l: 1, done: 1 }],
    city: legacyCities
  };
  let migratedLegacy;
  try {
    localStorage.setItem('sjr', JSON.stringify(legacyFixture));
    load();
    assert(S.o[0].t === 0 && S.city[15].reserves.cavalry === 1200 &&
      S.city[15].gold === 1234 && S.city[15].tag === 'synthetic-legacy' &&
      S.city[15].food === 5000 && S.o[0].actionMonth === 7,
    'Loading a synthetic legacy save should migrate troops once and preserve existing fields.');
    migratedLegacy = JSON.stringify(S);
    save();
    load();
    assert(S.city[15].reserves.cavalry === 1200 && S.o[0].t === 0 &&
      S.extra === 'synthetic-only' && JSON.stringify(S) === migratedLegacy,
    'Saving and reloading the migrated synthetic fixture should not duplicate troops or lose fields.');
  } finally {
    localStorage.removeItem('sjr');
  }
  assert(localStorage.length === 0, 'Only the synthetic fixture may be removed from isolated storage.');
  const cities = Array.from({ length: CITY.length }, () => ({
    f: 4, gold: 1500, dev: 50, food: 0,
    reserves: { infantry: 0, cavalry: 0, archer: 0 }
  }));
  cities[15] = {
    f: 0, gold: 3000, dev: 50, food: 20000,
    reserves: { infantry: 0, cavalry: 0, archer: 0 }
  };
  cities[6] = {
    f: 1, gold: 1500, dev: 50, food: 5000,
    reserves: { infantry: 5000, cavalry: 0, archer: 0 }
  };
  S = {
    p: 0, month: 1, ap: 5, troopSchema: 1, kids: [],
    o: [
      { n: 'Monthly Test', f: 0, c: 15, w: 50, i: 50, h: 80, t: 0, m: 60, l: 1, done: 0, loy: 80 },
      { n: 'Recruit Test', f: 0, c: 15, w: 50, i: 50, h: 80, t: 0, m: 60, l: 1, done: 0, loy: 80 },
      { n: 'Commander Test', f: 0, c: 15, w: 50, i: 50, h: 80, t: 0, m: 60, l: 1, done: 0, loy: 80 },
      { n: 'Free Test', f: 4, c: 15, w: 60, i: 55, h: 40, t: 0, m: 50, l: 1, done: 0, loy: 80 },
      { n: 'Foreign Test', f: 1, c: 6, w: 55, i: 50, h: 40, t: 0, m: 50, l: 1, done: 0, loy: 20 },
      { n: 'Quartermaster Test', f: 0, c: 15, w: 50, i: 50, h: 40, t: 0, m: 60, l: 1, done: 0, loy: 80 },
      { n: 'Battle Commander Test', f: 0, c: 15, w: 50, i: 50, h: 80, t: 0, m: 60, l: 1, done: 0, loy: 80 }
    ],
    city: cities
  };
  city = 15;
  sel = 0;
  B = null;
  deployment = null;
  map();
  const portraitMarkup = [...document.querySelectorAll('.portrait')].map(item => item.innerHTML);
  assert(portraitMarkup.length === 5 && new Set(portraitMarkup).size === 5, 'Officer portraits should be visibly distinct SVGs.');
  assert(document.querySelector('#reserves').textContent.includes('보병 0'), 'Castle reserves should be visible.');
  assert(document.querySelectorAll('#app button[onclick="poach()"]').length === 1,
    'The adjacent-country recruitment command should appear once in the castle UI.');

  const monthlyOfficer = S.o[0];
  const originalAp = S.ap;
  const originalMorale = monthlyOfficer.m;
  clickHandler("cmd('train')");
  const trainedMorale = monthlyOfficer.m;
  const afterTrainingAp = S.ap;
  const afterTrainingGold = S.city[15].gold;
  assert(monthlyOfficer.actionMonth === 1 && monthlyOfficer.done === 1, 'Training should record both monthly action and turn state.');
  cmd('train');
  cmd('dev');
  assert(monthlyOfficer.m === trainedMorale && S.ap === afterTrainingAp &&
    S.city[15].gold === afterTrainingGold && S.city[15].dev === 50,
  'A repeat training and different action must both be rejected in the same month.');
  const sameMonthRejected = true;

  Math.random = () => 0.99;
  clickHandler('next()');
  Math.random = originalRandom;
  assert(S.month === 2 && S.ap === 5 && monthlyOfficer.done === 0 &&
    monthlyOfficer.actionMonth === 1, 'Month transition should refresh shared AP and turn done, not the officer monthly stamp.');
  clickHandler("cmd('train')");
  assert(monthlyOfficer.actionMonth === 2 && S.ap === 4 && monthlyOfficer.m > trainedMorale,
    'Training should be available to the same officer next month.');

  selectOfficer('Recruit Test');
  clickHandler("cmd('hire')");
  clickDialogChoice('Free Test');
  assert(S.o[3].f === 0 && S.o[3].c === 15 && S.o[3].t === 0,
    'Local recruitment should enroll an unaffiliated officer at the selected castle without inventing troops.');

  selectOfficer('Commander Test');
  const foreignRecruitGold = S.city[15].gold;
  Math.random = () => 0;
  clickHandler('poach()');
  clickDialogChoice('조조 Foreign Test');
  Math.random = originalRandom;
  assert(S.o[4].f === 0 && S.o[4].c === 15 && S.o[4].t === 0 &&
    S.o[4].actionMonth === 2 && S.city[15].gold === foreignRecruitGold - 500,
    'Successful foreign recruitment should only transfer the adjacent synthetic target.');
  assert(BattleRules.counterMultiplier('cavalry', 'infantry') === 1.25 &&
    BattleRules.counterMultiplier('infantry', 'archer') === 1.25 &&
    BattleRules.counterMultiplier('archer', 'cavalry') === 1.25 &&
    BattleRules.counterMultiplier('infantry', 'cavalry') === 0.8,
  'The player and AI combat rules should expose the expected counter cycle.');

  selectOfficer('Quartermaster Test');
  clickHandler("cmd('draft','archer')");
  const recruited = S.city[15].reserves.archer;
  assert(recruited > 1000 && S.city[15].reserves.infantry === 0,
    'Class recruitment should add troops to only the selected class reserve.');
  selectOfficer('Battle Commander Test');
  const enemyReserveRemainder = S.city[6].reserves.infantry - 5000;
  click('button[onclick="go(6)"]');
  const input = document.querySelector('#count-archer');
  assert(input && document.querySelector('#reserves') === null, 'Deployment should replace the castle screen with troop selection.');
  input.value = '1000';
  input.dispatchEvent(new Event('change', { bubbles: true }));
  click('button[onclick="confirmDeployment()"]');
  assert(B && B.U.some(unit => unit.p && unit.troopType === 'archer') &&
    S.city[15].reserves.archer === recruited - 1000 && S.ap === 0,
  'Deployment should subtract the selected class and one shared action.');
  const placeUnits = () => {
    const ally = B.U.find(unit => unit.p);
    const enemy = B.U.find(unit => !unit.p);
    ally.pos = 55;
    enemy.pos = 57;
    enemy.o.t = 5000;
    B.T[55] = '';
    B.T[57] = '';
    draw();
  };
  placeUnits();
  const scroll = document.querySelector('#battleScroll');
  scroll.scrollLeft = scroll.scrollWidth - scroll.clientWidth;
  const scrollBeforeAttack = scroll.scrollLeft;
  assert(scrollBeforeAttack > 0, 'The battlefield should be horizontally scrollable at the tested viewport.');
  const initialEnemyTroops = B.U.find(unit => !unit.p).o.t;
  document.querySelectorAll('#g > div')[55].click();
  document.querySelectorAll('#g > div')[57].click();
  const scrollAfterAttack = document.querySelector('#battleScroll')?.scrollLeft ?? -1;
  const enemyAfterAttack = B?.U.find(unit => !unit.p)?.o.t ?? -1;
  assert(B && B.U.find(unit => !unit.p).o.t < initialEnemyTroops &&
    scrollAfterAttack === scrollBeforeAttack && document.querySelectorAll('#g > div').length === 120,
  'A real battlefield attack should reduce troops and preserve horizontal scroll on the mobile-width board.');
  clickHandler("lose('퇴각했습니다.')");
  assert(S.city[15].reserves.archer === recruited && S.city[15].food === 19900 &&
    S.city[6].reserves.infantry === enemyAfterAttack + enemyReserveRemainder,
  `Retreat accounting mismatch: ${JSON.stringify({
    playerReserves: S.city[15].reserves.archer, recruited,
    sourceFood: S.city[15].food, enemyReserves: S.city[6].reserves.infantry,
    enemyAfterAttack, enemyReserveRemainder
  })}`);

  Math.random = () => 0.99;
  clickHandler('next()');
  Math.random = originalRandom;
  assert(S.ap === 5 && S.month === 3, 'The next month should refresh the shared action-point pool again.');
  selectOfficer('Commander Test');
  click('button[onclick="go(6)"]');
  const victoryInput = document.querySelector('#count-archer');
  victoryInput.value = '1000';
  victoryInput.dispatchEvent(new Event('change', { bubbles: true }));
  click('button[onclick="confirmDeployment()"]');
  placeUnits();
  B.U.find(unit => !unit.p).o.t = 1;
  draw();
  document.querySelectorAll('#g > div')[55].click();
  document.querySelectorAll('#g > div')[57].click();
  const battleCommander = S.o.find(officer => officer.n === 'Commander Test');
  assert(!B && S.city[6].f === 0 && S.city[6].reserves.archer === 1000 &&
    battleCommander.l === 2 && battleCommander.x === 0 &&
    S.city[6].food > 5000,
  'Battle completion should capture the castle, return surviving troops and provisions, and award strike, kill, and victory XP once.');

  S.city[6].f = 1;
  S.city[6].reserves = { infantry: 8000, cavalry: 0, archer: 0 };
  S.o.push({ n: 'AI General', f: 1, c: 6, w: 80, i: 50, h: 50, t: 0, m: 70, l: 1, done: 0 });
  Math.random = () => 0;
  clickHandler('next()');
  Math.random = originalRandom;
  assert(S.city[15].f === 1 && S.city[6].reserves.infantry === 4000 &&
    S.city[15].reserves.infantry === 3400,
  'A deterministic AI invasion should use class reserves and preserve its documented conquest casualty rules.');

  const previousMusic = music;
  music = () => {};
  start(0);
  music = previousMusic;
  assert(S.troopSchema === 1 && S.ap === 5 && S.city[15].food === 6000 &&
    S.o.every(officer => officer.t === 0) && GameRules.reserveTotal(S.city[15].reserves) === 21000,
  'Starting a new game should migrate its initial garrison to reserves without changing food or AP.');
  assert(Object.keys(localStorage).length === storageKeys.length &&
    storageKeys.every((key, index) => Object.keys(localStorage)[index] === key),
  'Browser save storage must remain unchanged throughout the synthetic test.');

  return {
    syntheticOnly: true,
    realSaveStorageTouched: false,
    storageEntryCount: localStorage.length,
    syntheticLegacySaveRoundTrip: 'passed',
    viewport: [innerWidth, innerHeight],
    distinctOriginalPortraits: portraitMarkup.length,
    monthlyTrainingRetryAndOtherActionRejected: sameMonthRejected,
    nextMonthActionAllowed: monthlyOfficer.actionMonth === 2,
    sharedApRefreshes: [originalAp, afterTrainingAp, 5, 1, 5],
    freeRecruitment: 'passed',
    adjacentForeignRecruitment: 'passed',
    troopCounterCycle: 'passed',
    recruitedArcherReserve: recruited,
    deploymentAndFoodDeduction: 'passed',
    battleAttackScroll: [scrollBeforeAttack, scrollAfterAttack],
    retreatClassAndFoodReturn: 'passed',
    victoryClassAndFoodReturn: 'passed',
    noDuplicateBattleExperience: [battleCommander.l, battleCommander.x],
    aiInvasionClassAccounting: 'passed',
    newGameInitialGarrisonAndEconomy: 'passed'
  };
};
