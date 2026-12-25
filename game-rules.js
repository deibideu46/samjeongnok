(function (root) {
  const MONTHS_PER_YEAR = 12;
  const TAX_MONTH = 1;
  const HARVEST_MONTH = 6;
  const TAX_PER_DEVELOPMENT = 40;
  const FOOD_PER_DEVELOPMENT = 50;
  const STARTING_FOOD = 5000;
  const FOOD_PER_THOUSAND_TROOPS_PER_DAY = 100;
  const BATTLE_DAYS = 20;
  const TROOP_TYPES = Object.freeze(['infantry', 'cavalry', 'archer']);

  function officerTroopType(officer) {
    if (TROOP_TYPES.includes(officer && officer.troopType)) return officer.troopType;
    if (Number(officer && officer.w) >= 85) return 'cavalry';
    if (Number(officer && officer.i) >= 80) return 'archer';
    return 'infantry';
  }

  function normalizeReserves(city) {
    if (!city.reserves || typeof city.reserves !== 'object' || Array.isArray(city.reserves)) city.reserves = {};
    TROOP_TYPES.forEach(type => {
      const count = Number(city.reserves[type]);
      city.reserves[type] = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    });
    return city.reserves;
  }

  function reserveTotal(reserves) {
    return TROOP_TYPES.reduce((sum, type) => sum + Math.max(0, Math.floor(Number(reserves && reserves[type]) || 0)), 0);
  }

  function adjustReserve(reserves, type, amount) {
    if (!reserves || !TROOP_TYPES.includes(type) || !Number.isSafeInteger(amount) || amount === 0) return false;
    const current = Math.max(0, Math.floor(Number(reserves[type]) || 0));
    if (current + amount < 0) return false;
    reserves[type] = current + amount;
    return true;
  }

  function eligibleFreeOfficer(officer, castle, faction, castleOwner) {
    return !!officer && officer.f === 4 && officer.c === castle && castleOwner === faction;
  }

  function eligibleForeignOfficer(officer, faction, adjacentCities, rulerName) {
    return !!officer && Number.isInteger(officer.f) && officer.f >= 0 && officer.f < 4 &&
      officer.f !== faction &&
      officer.n !== rulerName && adjacentCities.includes(officer.c);
  }

  function foreignRecruitmentChance(officer, target) {
    const charm = Number(officer && officer.h);
    const loyalty = Number(target && target.loy);
    return Math.max(5, Math.min(70, ((Number.isFinite(charm) ? charm : 50) - (Number.isFinite(loyalty) ? loyalty : 50)) / 2 + 30));
  }

  function recruitmentSucceeds(chance, rng) {
    const roll = typeof rng === 'function' ? rng() : Math.random();
    return Number.isFinite(roll) && roll >= 0 && roll < 1 && roll * 100 < Math.max(0, Math.min(100, Number(chance) || 0));
  }

  function troopReturns(initial, survivors) {
    const result = {};
    TROOP_TYPES.forEach(type => {
      const sent = Math.max(0, Math.floor(Number(initial && initial[type]) || 0));
      const left = Math.max(0, Math.min(sent, Math.floor(Number(survivors && survivors[type]) || 0)));
      result[type] = { survivors: left, casualties: sent - left };
    });
    return result;
  }

  function attackStat(officer) {
    return Math.floor(10 + Number(officer.w) * 0.35 + (Number(officer.l) || 1) * 3);
  }

  function defenseStat(officer) {
    return Math.floor(10 + Number(officer.w) * 0.18 + Number(officer.i) * 0.12 + (Number(officer.l) || 1) * 3);
  }

  function gainExperience(officer, amount) {
    officer.l = Math.max(1, Number(officer.l) || 1);
    officer.x = Math.max(0, Number(officer.x) || 0) + Math.max(0, Math.floor(Number(amount) || 0));
    let levels = 0;
    while (officer.x >= 100 * officer.l && officer.l < 50) {
      officer.x -= 100 * officer.l;
      officer.l++;
      levels++;
    }
    if (officer.l >= 50) officer.x = Math.min(officer.x, 4999);
    return levels;
  }

  function aiInvasionWins(attackingPower, defendingPower) {
    return Number(attackingPower) > Number(defendingPower) * 1.3;
  }

  function resolveAiInvasion(attackerReserves, defenderReserves, captured, hasReliefCity) {
    const attackers = Object.fromEntries(TROOP_TYPES.map(type => [type, Math.max(0, Math.floor(Number(attackerReserves[type]) || 0))]));
    const defenders = Object.fromEntries(TROOP_TYPES.map(type => [type, Math.max(0, Math.floor(Number(defenderReserves[type]) || 0))]));
    const relief = Object.fromEntries(TROOP_TYPES.map(type => [type, 0]));
    if (!captured) {
      TROOP_TYPES.forEach(type => {
        attackers[type] = Math.round(attackers[type] * 0.7);
        defenders[type] = Math.round(defenders[type] * 0.85);
      });
      return { attackers, defenders, relief };
    }
    TROOP_TYPES.forEach(type => {
      const committed = Math.floor(attackers[type] / 2);
      attackers[type] -= committed;
      const routed = Math.floor(defenders[type] / 2);
      const survivors = Math.floor(committed * 0.85);
      defenders[type] = survivors;
      if (hasReliefCity) relief[type] = routed;
    });
    return { attackers, defenders, relief };
  }

  function regenerateAiReserves(city, officers) {
    const reserves = normalizeReserves(city);
    TROOP_TYPES.forEach(type => {
      const assigned = officers.filter(officer => officerTroopType(officer) === type).length;
      if (assigned) reserves[type] = Math.min(assigned * 8000, reserves[type] + assigned * 300);
    });
    officers.forEach(officer => { officer.m = Math.min(90, (Number(officer.m) || 0) + 3); });
    return reserves;
  }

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

  function castleRecruitmentAmount(development, officers, reserves) {
    const capacity = officers.reduce((sum, officer) => sum + 5000 + Math.max(1, Number(officer.l) || 1) * 1000, 0);
    const base = 1000 + Math.floor(Math.max(0, Math.min(100, Number(development) || 0)) * 10);
    return Math.min(2000, base, Math.max(0, capacity - reserveTotal(reserves)));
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
      normalizeReserves(city);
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
    if ((Number(state.troopSchema) || 0) < 1) {
      state.o.forEach(officer => {
        let cityIndex = Number(officer.c);
        const troops = Math.max(0, Math.floor(Number(officer.t) || 0));
        if (troops && (!Number.isInteger(cityIndex) || !state.city[cityIndex])) {
          cityIndex = state.city.findIndex(city => city.f === officer.f);
          if (cityIndex < 0 && state.city.length) cityIndex = 0;
        }
        if (troops && Number.isInteger(cityIndex) && state.city[cityIndex]) {
          const city = state.city[cityIndex];
          city.reserves[officerTroopType(officer)] += troops;
        }
        officer.t = 0;
      });
      state.troopSchema = 1;
    } else {
      state.o.forEach(officer => {
        officer.t = Math.max(0, Math.floor(Number(officer.t) || 0));
      });
    }
    state.o.forEach(officer => {
      if (officer.actionMonth === undefined && officer.done) officer.actionMonth = state.month;
    });
    if (!Array.isArray(state.kids)) state.kids = [];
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
    TROOP_TYPES,
    officerTroopType,
    normalizeReserves,
    reserveTotal,
    adjustReserve,
    eligibleFreeOfficer,
    eligibleForeignOfficer,
    foreignRecruitmentChance,
    recruitmentSucceeds,
    troopReturns,
    attackStat,
    defenseStat,
    gainExperience,
    aiInvasionWins,
    resolveAiInvasion,
    regenerateAiReserves,
    calendar,
    canAct,
    markActed,
    recruitmentAmount,
    castleRecruitmentAmount,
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
