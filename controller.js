// Objective-first Armor controller for battle.training Season 3.
// Original implementation prepared with AI assistance for the promotedby.ai bot bounty.

const FP = 65536;
const FULL = 4096;
const INF = 65535;

let rules, map, side, spawn, objectives, fields;

function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
function distance(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function angleTo(ax, ay, bx, by) {
  return Math.round(Math.atan2(by - ay, bx - ax) * FULL / (2 * Math.PI)) & (FULL - 1);
}
function angleDiff(from, to) {
  let value = (to - from) & (FULL - 1);
  return value > FULL / 2 ? value - FULL : value;
}
function tileIndex(x, y) { return y * map.width + x; }
function openTile(x, y) {
  return x >= 0 && y >= 0 && x < map.width && y < map.height
    && (rules.terrainSpeed[map.terrain[tileIndex(x, y)]] || 0) > 0;
}

function buildField(target) {
  const result = new Uint16Array(map.width * map.height);
  result.fill(INF);
  let tx = clamp(Math.floor(target.x / FP), 0, map.width - 1);
  let ty = clamp(Math.floor(target.y / FP), 0, map.height - 1);
  if (!openTile(tx, ty)) {
    outer: for (let radius = 1; radius <= 5; radius++) {
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        if (openTile(tx + dx, ty + dy)) { tx += dx; ty += dy; break outer; }
      }
    }
  }
  const queue = new Int32Array(map.width * map.height);
  let head = 0, tail = 0;
  const start = tileIndex(tx, ty);
  result[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const at = queue[head++], x = at % map.width, y = Math.floor(at / map.width);
    const nextDistance = result[at] + 1;
    const neighbors = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of neighbors) {
      if (!openTile(nx, ny)) continue;
      const ni = tileIndex(nx, ny);
      if (result[ni] !== INF) continue;
      result[ni] = nextDistance;
      queue[tail++] = ni;
    }
  }
  return result;
}

function waypoint(unit, objectiveIndex) {
  const field = fields[objectiveIndex];
  const x = clamp(Math.floor(unit.x / FP), 0, map.width - 1);
  const y = clamp(Math.floor(unit.y / FP), 0, map.height - 1);
  let bestX = x, bestY = y, best = field[tileIndex(x, y)];
  const candidates = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
  for (const [nx, ny] of candidates) {
    if (!openTile(nx, ny)) continue;
    const value = field[tileIndex(nx, ny)];
    if (value < best) { best = value; bestX = nx; bestY = ny; }
  }
  return [(bestX + 0.5) * FP, (bestY + 0.5) * FP];
}

function chooseObjective(unit, tick, unitIndex) {
  let bestIndex = unitIndex % objectives.length;
  let bestScore = -Infinity;
  const tx = clamp(Math.floor(unit.x / FP), 0, map.width - 1);
  const ty = clamp(Math.floor(unit.y / FP), 0, map.height - 1);
  const at = tileIndex(tx, ty);
  for (let i = 0; i < objectives.length; i++) {
    const objective = objectives[i];
    const live = objective.live;
    let weight = live.weight;
    const isCentre = distance(live.x, live.y, map.width * FP / 2, map.height * FP / 2) < 4 * FP;
    if (isCentre && tick < (rules.objectives?.centreOpensAt || 0) - 60) weight *= 0.05;
    if (live.owner === side && live.state === "held") weight *= unit.kind === "scout" ? 0.12 : 0.35;
    const path = fields[i][at];
    if (path === INF) continue;
    let score = weight * 1000 / (8 + path);
    if ((unitIndex % objectives.length) === i) score *= 1.18;
    if (score > bestScore) { bestScore = score; bestIndex = i; }
  }
  return bestIndex;
}

function leadPoint(unit, contact, gun) {
  const range = distance(unit.x, unit.y, contact.x, contact.y);
  const flight = gun.shellSpeed > 0 ? Math.min(30, range / gun.shellSpeed) : 0;
  const radians = contact.heading * 2 * Math.PI / FULL;
  const led = [
    Math.round(contact.x + Math.cos(radians) * contact.speed * flight),
    Math.round(contact.y + Math.sin(radians) * contact.speed * flight),
  ];
  return distance(unit.x, unit.y, led[0], led[1]) <= gun.maxRange
    ? led : [contact.x, contact.y];
}

function friendlyInLane(shooter, aim, units) {
  const vx = aim[0] - shooter.x, vy = aim[1] - shooter.y;
  const length2 = vx * vx + vy * vy;
  if (length2 <= 0) return true;
  for (const friend of units) {
    if (!friend.alive || friend.id === shooter.id || friend.kind === "drone") continue;
    const t = ((friend.x - shooter.x) * vx + (friend.y - shooter.y) * vy) / length2;
    if (t <= 0.05 || t >= 0.95) continue;
    const px = shooter.x + t * vx, py = shooter.y + t * vy;
    const radius = (rules.units[friend.kind].radius || FP / 2) + FP * 0.25;
    if (distance(px, py, friend.x, friend.y) < radius) return true;
  }
  return false;
}

function movementOrder(unit, goal, spec, tick) {
  const desired = angleTo(unit.x, unit.y, goal[0], goal[1]);
  const turn = angleDiff(unit.heading, desired);
  const order = {
    steer: clamp(Math.round(turn * FP / Math.max(1, spec.turnRate)), -FP, FP),
    throttle: Math.abs(turn) > 700 ? Math.round(FP * 0.15) : FP,
  };
  if (unit.blocked) {
    order.throttle = -FP;
    order.steer = ((unit.id + tick) & 1) ? FP : -FP;
  }
  return order;
}

globalThis.controller = {
  draft(h) {
    const pick = ["mbt", "mbt", "scout", "scout"];
    const cost = pick.reduce((sum, kind) => sum + (h.draft?.costs[kind] || 99), 0);
    return h.draft && cost <= h.draft.budget && pick.every(kind => h.draft.roster.includes(kind))
      ? pick : undefined;
  },

  hello(h) {
    rules = h.rules;
    map = h.map;
    side = h.side;
    spawn = [(map.spawns[side][0] + 0.5) * FP, (map.spawns[side][1] + 0.5) * FP];
    objectives = h.objectives.map(live => ({ live }));
    fields = objectives.map(objective => buildField(objective.live));
  },

  tick(observation) {
    for (let i = 0; i < objectives.length; i++) objectives[i].live = observation.objectives[i];

    const alive = observation.units.filter(unit => unit.alive);
    const orders = [];
    for (let index = 0; index < alive.length; index++) {
      const unit = alive[index], spec = rules.units[unit.kind];
      const order = { id: unit.id };
      let target = null, targetDistance = Infinity;
      for (const contact of observation.contacts) {
        const value = distance(unit.x, unit.y, contact.x, contact.y);
        if (value < targetDistance) { target = contact; targetDistance = value; }
      }

      let goal;
      if (unit.ammo === 0) goal = spawn;
      else {
        const incoming = observation.incoming.find(shell => distance(unit.x, unit.y, shell.x, shell.y) < 4 * FP);
        if (incoming) {
          const away = angleTo(incoming.x, incoming.y, unit.x, unit.y) + (unit.id & 1 ? 1024 : -1024);
          const radians = away * 2 * Math.PI / FULL;
          goal = [unit.x + Math.cos(radians) * 5 * FP, unit.y + Math.sin(radians) * 5 * FP];
        } else {
          const objectiveIndex = chooseObjective(unit, observation.tick, index);
          goal = waypoint(unit, objectiveIndex);
        }
      }

      if (observation.canMove) Object.assign(order, movementOrder(unit, goal, spec, observation.tick));

      if (target && spec.gun.mode === "direct" && targetDistance <= spec.gun.maxRange) {
        const aim = leadPoint(unit, target, spec.gun);
        order.aimAt = aim;
        const aimed = Math.abs(angleDiff(unit.turret, angleTo(unit.x, unit.y, aim[0], aim[1]))) <= spec.gun.aimTolerance;
        if (unit.kind === "mbt" && targetDistance < spec.gun.maxRange * 0.9) order.throttle = 0;
        if (unit.reload === 0 && unit.ammo !== 0 && aimed && !friendlyInLane(unit, aim, alive)) order.fire = aim;
      }
      orders.push(order);
    }
    return { units: orders };
  },
};
