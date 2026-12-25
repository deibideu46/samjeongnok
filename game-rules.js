(function (root) {
  const MONTHS_PER_YEAR = 12;
  const TAX_MONTH = 1;
  const HARVEST_MONTH = 6;
  const TAX_PER_DEVELOPMENT = 40;
  const FOOD_PER_DEVELOPMENT = 50;
  const STARTING_FOOD = 5000;
  const FOOD_PER_THOUSAND_TROOPS_PER_DAY = 100;
  const BATTLE_DAYS = 20;

  function calendar(month) {
    const value = Math.max(1, Math.floor(Number(month) || 1));
    return {
      year: 200 + Math.floor((value - 1) / MONTHS_PER_YEAR),
      month: (value - 1) % MONTHS_PER_YEAR + 1
    };
  }

  function canAct(officer, month) {
    return !!officer && officer.actionMonth !== month;
  }

  function markActed(officer, month) {
    if (!canAct(officer, month)) return false;
    officer.actionMonth = month;
    officer.done = 1;
    return true;
  }

  function recruitmentAmount(development, level, troops) {
    const remaining = Math.max(0, 5000 + Math.max(1, Number(level) || 1) * 1000 - (Number(troops) || 0));
    const base = 1000 + Math.floor(Math.max(0, Math.min(100, Number(development) || 0)) * 10);
    return Math.min(2000, base, remaining);
  }

  function dailyRation(units) {
    return units.reduce((sum, unit) => {
      const troops = Math.max(0, Number(unit.troops) || 0);
      return sum + Math.ceil(troops * FOOD_PER_THOUSAND_TROOPS_PER_DAY / 1000);
    }, 0);
  }

  function deploymentFood(city, units) {
    const needed = dailyRation(units) * BATTLE_DAYS;
    return Math.min(Math.max(0, Math.floor(Number(city.food) || 0)), needed);
  }

  function consumeBattleDay(provisions, units) {
    const ration = dailyRation(units);
    const carried = Math.max(0, Math.floor(Number(provisions) || 0));
    const foodUsed = Math.min(carried, ration);
    const short = carried < ration;
    const casualties = [];
    if (short) {
      units.forEach(unit => {
        const troops = Math.max(0, Number(unit.troops) || 0);
        casualties.push(troops ? Math.min(troops, Math.max(1, Math.ceil(troops * 0.05))) : 0);
      });
    } else {
      units.forEach(() => casualties.push(0));
    }
    return { provisions: carried - foodUsed, foodUsed, ration, short, casualties };
  }

  function settleBattle({ provisions, units, dayConsumed, victory, sourceFood, destinationFood }) {
    const day = dayConsumed
      ? { provisions: Math.max(0, Math.floor(Number(provisions) || 0)), foodUsed: 0, ration: dailyRation(units), short: false, casualties: units.map(() => 0) }
      : consumeBattleDay(provisions, units);
    const leftovers = day.provisions;
    return {
      ...day,
      sourceFood: Math.max(0, Number(sourceFood) || 0) + (victory ? 0 : leftovers),
      destinationFood: Math.max(0, Number(destinationFood) || 0) + (victory ? leftovers : 0),
      leftovers
    };
  }

  function migrate(state, cityCount) {
    const date = calendar(state.month);
    while (state.city.length < cityCount) {
      state.city.push({ f: 4, gold: 1500, dev: 50 });
    }
    state.city.forEach(city => {
      city.dev = Number.isFinite(Number(city.dev)) ? Number(city.dev) : 50;
      city.gold = Number.isFinite(Number(city.gold)) ? Number(city.gold) : 1500;
      if (!Number.isFinite(Number(city.food))) city.food = city.f === 4 ? 0 : STARTING_FOOD;
      if (!Number.isFinite(Number(city.taxYear))) {
        city.taxYear = date.month === TAX_MONTH ? date.year : date.year - 1;
      }
      if (!Number.isFinite(Number(city.harvestYear))) {
        city.harvestYear = date.month === HARVEST_MONTH ? date.year : date.year - 1;
      }
    });
    state.o.forEach(officer => {
      if (officer.actionMonth === undefined && officer.done) officer.actionMonth = state.month;
    });
    state.ap = Number.isFinite(Number(state.ap)) ? Math.max(0, Math.min(5, Number(state.ap))) : 5;
    return state;
  }

  function decodeSave(serialized, cityCount) {
    const state = JSON.parse(serialized);
    if (!state || !Array.isArray(state.city) || !Array.isArray(state.o) ||
        !Number.isFinite(Number(state.month)) || !Number.isFinite(Number(state.p))) {
      throw new Error('Invalid saved game');
    }
    return migrate(state, cityCount);
  }

  function collectEconomy(state) {
    const date = calendar(state.month);
    let taxes = 0;
    let harvest = 0;
    state.city.forEach(city => {
      if (city.f === 4) return;
      if (date.month === TAX_MONTH && city.taxYear < date.year) {
        const amount = Math.max(0, Math.floor(city.dev * TAX_PER_DEVELOPMENT));
        city.gold += amount;
        city.taxYear = date.year;
        if (city.f === state.p) taxes += amount;
      }
      if (date.month === HARVEST_MONTH && city.harvestYear < date.year) {
        const amount = Math.max(0, Math.floor(city.dev * FOOD_PER_DEVELOPMENT));
        city.food += amount;
        city.harvestYear = date.year;
        if (city.f === state.p) harvest += amount;
      }
    });
    return { taxes, harvest };
  }

  root.GameRules = Object.freeze({
    MONTHS_PER_YEAR,
    TAX_MONTH,
    HARVEST_MONTH,
    TAX_PER_DEVELOPMENT,
    FOOD_PER_DEVELOPMENT,
    STARTING_FOOD,
    FOOD_PER_THOUSAND_TROOPS_PER_DAY,
    BATTLE_DAYS,
    calendar,
    canAct,
    markActed,
    recruitmentAmount,
    dailyRation,
    deploymentFood,
    consumeBattleDay,
    settleBattle,
    migrate,
    decodeSave,
    collectEconomy
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.GameRules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
