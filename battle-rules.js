(function (root) {
  const WIDTH = 12;
  const HEIGHT = 10;
  const TROOPS = Object.freeze({
    infantry: Object.freeze({ label: '보병', move: 2, range: 1, damage: 1 }),
    cavalry: Object.freeze({ label: '기병', move: 3, range: 1, damage: 1.15 }),
    archer: Object.freeze({ label: '궁병', move: 2, range: 3, damage: 0.85 })
  });

  function troop(type) {
    return TROOPS[type] || TROOPS.infantry;
  }

  function distance(from, to, width) {
    return Math.abs(from % width - to % width) + Math.abs(Math.floor(from / width) - Math.floor(to / width));
  }

  function movementAllowed({ from, to, width = WIDTH, height = HEIGHT, terrain = [], occupied = [], troopType = 'infantry', moved = false }) {
    if (moved || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= width * height || to >= width * height || from === to) return false;
    const blocked = new Set(occupied);
    if (blocked.has(to) || terrain[to] === 'w') return false;
    const maxSteps = troop(troopType).move;
    const queue = [[from, 0]];
    const visited = new Set([from]);
    while (queue.length) {
      const [position, steps] = queue.shift();
      if (steps >= maxSteps) continue;
      const x = position % width;
      const y = Math.floor(position / width);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const next = ny * width + nx;
        if (visited.has(next) || blocked.has(next) || terrain[next] === 'w') continue;
        if (next === to) return true;
        visited.add(next);
        queue.push([next, steps + 1]);
      }
    }
    return false;
  }

  function actionAllowed({ acted = false }) {
    return !acted;
  }

  function attackAllowed({ from, to, width = WIDTH, troopType = 'infantry', acted = false, targetAlive = true }) {
    return actionAllowed({ acted }) && targetAlive && Number.isInteger(from) && Number.isInteger(to) &&
      distance(from, to, width) <= troop(troopType).range;
  }

  const api = Object.freeze({ WIDTH, HEIGHT, TROOPS, troop, distance, movementAllowed, actionAllowed, attackAllowed });
  root.BattleRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
