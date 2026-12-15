// 의식주 — 광산 규칙 (순수: DOM·Three.js 없음)
import {
  ITEMS, ORES, PICKS, BAGS, STAMINA_MAX, SWING_COST, SWING_TIME, SPEED, REACH, RADIUS, NODE_RADIUS, CHECKPOINT,
} from './data.mjs';
import { VILLAGE, genFloor, hash, isWall, rng } from './world.mjs';

export function createState(seed = 1) {
  const s = {
    v: 1,
    seed: seed >>> 0,
    roll: 0,
    money: 0,
    inv: {},
    pick: 1,
    bag: 1,
    stamina: STAMINA_MAX,
    deepest: 1,
    visits: 0,
    where: 'village',
    floor: 0,
    map: null,
    stations: [],
    nodes: [],
    player: { x: 0, z: 0, face: Math.PI, cool: 0 },
    nextId: 1,
    stats: { mined: 0, swings: 0, earned: 0 },
  };
  goVillage(s, true);
  return s;
}

// 상태 안에 저장되는 난수 (저장·불러오기 뒤에도 같은 흐름)
export function rand(s) {
  return rng(hash(s.seed, 0x5eed, s.roll++))();
}

export const pickOf = (s) => PICKS[s.pick - 1];
export const bagOf = (s) => BAGS[s.bag - 1];
export const bagCount = (s) => Object.values(s.inv).reduce((a, b) => a + b, 0);
export const bagSpace = (s) => bagOf(s).size - bagCount(s);

// ---- 장소 이동 ----
export function goVillage(s, start = false) {
  s.where = 'village';
  s.floor = 0;
  s.map = VILLAGE.map;
  s.stations = VILLAGE.stations.map((x) => ({ ...x }));
  s.nodes = [];
  const p = start ? VILLAGE.spawn : VILLAGE.mineFront;
  Object.assign(s.player, { x: p.x, z: p.z, face: start ? Math.PI : 0, cool: 0 });
}

export function checkpoints(s) {
  const out = [1];
  for (let f = CHECKPOINT; f <= s.deepest; f += CHECKPOINT) out.push(f);
  return out;
}

export function enterFloor(s, floor) {
  const f = genFloor(hash(s.seed, s.visits++), floor);
  s.where = 'mine';
  s.floor = floor;
  s.deepest = Math.max(s.deepest, floor);
  s.map = f.map;
  s.stations = f.stations;
  s.nodes = f.nodes.map((n) => ({ ...n, id: s.nextId++ }));
  Object.assign(s.player, { x: f.spawn.x, z: f.spawn.z, face: 0, cool: 0 });
}

export function enterMine(s, floor = 1) {
  if (!checkpoints(s).includes(floor)) return { ok: false, reason: '아직 못 가는 층' };
  enterFloor(s, floor);
  return { ok: true };
}

export function descend(s) {
  if (s.where !== 'mine') return { ok: false };
  enterFloor(s, s.floor + 1);
  return { ok: true };
}

// ---- 움직임 ----
function hitsWall(map, x, z) {
  const x0 = Math.floor(x - RADIUS), x1 = Math.floor(x + RADIUS);
  const z0 = Math.floor(z - RADIUS), z1 = Math.floor(z + RADIUS);
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
    if (!isWall(map, cx, cz)) continue;
    const nx = Math.max(cx, Math.min(x, cx + 1)), nz = Math.max(cz, Math.min(z, cz + 1));
    if ((x - nx) ** 2 + (z - nz) ** 2 < RADIUS * RADIUS) return true;
  }
  return false;
}

function solids(s) {
  const out = s.nodes.map((n) => ({ x: n.x, z: n.z, r: NODE_RADIUS }));
  for (const st of s.stations) if (st.r) out.push(st);
  return out;
}

export function blocked(s, x, z) {
  if (hitsWall(s.map, x, z)) return true;
  return solids(s).some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + RADIUS) ** 2);
}

export function move(s, dx, dz, dt) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const p = s.player;
  const step = Math.min(SPEED * dt, 0.3);
  const mx = (dx / len) * step, mz = (dz / len) * step;
  p.face = Math.atan2(mx, mz);
  let moved = false;
  if (!blocked(s, p.x + mx, p.z)) { p.x += mx; moved = true; }
  if (!blocked(s, p.x, p.z + mz)) { p.z += mz; moved = true; }
  return moved;
}

// ---- 캐기 ----
export function distTo(s, o) {
  return Math.hypot(o.x - s.player.x, o.z - s.player.z);
}

export function inReach(s, n) {
  return distTo(s, n) <= REACH + NODE_RADIUS * 0.5;
}

// 손이 닿는 덩이 중 바라보는 쪽에 가까운 것
export function targetNode(s) {
  const p = s.player;
  let best = null, bestScore = Infinity;
  for (const n of s.nodes) {
    if (!inReach(s, n)) continue;
    const a = Math.atan2(n.x - p.x, n.z - p.z);
    let diff = Math.abs(a - p.face) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const score = distTo(s, n) + diff * 0.8;
    if (score < bestScore) { best = n; bestScore = score; }
  }
  return best;
}

export function canMine(s, n) {
  if (pickOf(s).tier < ORES[n.type].tier) return 'weak';
  if (s.stamina < SWING_COST) return 'tired';
  if (bagSpace(s) <= 0) return 'full';
  return null;
}

export function swing(s, nodeId = null) {
  const p = s.player;
  if (p.cool > 0) return { type: 'cool' };
  const n = nodeId != null ? s.nodes.find((x) => x.id === nodeId && inReach(s, x)) : targetNode(s);
  p.cool = SWING_TIME;
  if (!n) return { type: 'miss' };
  p.face = Math.atan2(n.x - p.x, n.z - p.z);
  const why = canMine(s, n);
  if (why) return { type: why, node: n };
  s.stamina -= SWING_COST;
  s.stats.swings += 1;
  n.hp -= pickOf(s).power;
  if (n.hp > 0) return { type: 'hit', node: n };
  const o = ORES[n.type];
  const count = o.drop[0] + Math.floor(rand(s) * (o.drop[1] - o.drop[0] + 1));
  const got = Math.min(count, bagSpace(s));
  s.inv[o.item] = (s.inv[o.item] || 0) + got;
  s.nodes = s.nodes.filter((x) => x !== n);
  s.stats.mined += 1;
  return { type: 'break', node: n, item: o.item, count: got, lost: count - got };
}

export function tick(s, dt) {
  s.player.cool = Math.max(0, s.player.cool - dt);
}

// ---- 장소에서 하는 일 ----
export function nearStation(s) {
  let best = null, bd = Infinity;
  for (const st of s.stations) {
    const d = distTo(s, st) - st.r;
    if (d < 1.3 && d < bd) { best = st; bd = d; }
  }
  return best;
}

export function rest(s) {
  s.stamina = STAMINA_MAX;
  return { ok: true };
}

export function sell(s, item, n = s.inv[item] || 0) {
  n = Math.min(n, s.inv[item] || 0);
  if (n <= 0) return { ok: false, reason: '팔 것이 없음' };
  const gain = ITEMS[item].value * n;
  s.inv[item] -= n;
  if (!s.inv[item]) delete s.inv[item];
  s.money += gain;
  s.stats.earned += gain;
  return { ok: true, gain };
}

export function sellAll(s) {
  let gain = 0;
  for (const item of Object.keys(s.inv)) gain += sell(s, item).gain || 0;
  return { ok: gain > 0, gain };
}

export function afford(s, cost) {
  return Object.entries(cost).every(([k, v]) => (k === 'money' ? s.money : s.inv[k] || 0) >= v);
}

function pay(s, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'money') s.money -= v;
    else { s.inv[k] -= v; if (!s.inv[k]) delete s.inv[k]; }
  }
}

export const nextPick = (s) => PICKS[s.pick] || null;
export const nextBag = (s) => BAGS[s.bag] || null;

export function upgradePick(s) {
  const nx = nextPick(s);
  if (!nx) return { ok: false, reason: '최고 곡괭이' };
  if (!afford(s, nx.cost)) return { ok: false, reason: '재료나 돈이 모자람' };
  pay(s, nx.cost);
  s.pick += 1;
  return { ok: true };
}

export function upgradeBag(s) {
  const nx = nextBag(s);
  if (!nx) return { ok: false, reason: '최고 가방' };
  if (!afford(s, nx.cost)) return { ok: false, reason: '돈이 모자람' };
  pay(s, nx.cost);
  s.bag += 1;
  return { ok: true };
}

// ---- 저장 ----
export const serialize = (s) => JSON.stringify(s);
export function deserialize(text) {
  const s = JSON.parse(text);
  if (!s || s.v !== 1 || !s.player) throw new Error('지원하지 않는 저장');
  return s;
}
