// 의식주 — 광산 규칙 (순수: DOM·Three.js 없음)
import {
  ITEMS, ORES, PICKS, BAGS, GRADES, SWING_COST, PRY_COST, SWING_TIME, SPEED, REACH, RADIUS, NODE_RADIUS, CHECKPOINT,
  SEAM_WIDTH, NEEDLE_SPEED, PERFECT_PART, xpNeed, levelBonus,
} from './data.mjs';
import { VILLAGE, genFloor, hash, isWall, rng, oreTable } from './world.mjs';

export function createState(seed = 1) {
  const s = {
    v: 4,
    dig: null,
    seed: seed >>> 0,
    roll: 0,
    money: 0,
    inv: {},
    pick: 1,
    bag: 1,
    level: 1,
    xp: 0,
    stamina: levelBonus(1).stamina,
    deepest: 1,
    visits: 0,
    where: 'village',
    floor: 0,
    map: null,
    stations: [],
    nodes: [],
    orders: [],
    player: { x: 0, z: 0, face: Math.PI, cool: 0 },
    nextId: 1,
    stats: { mined: 0, swings: 0, earned: 0, chests: 0, orders: 0 },
  };
  goVillage(s, true);
  fillOrders(s);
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
export const maxStamina = (s) => levelBonus(s.level).stamina;

function addItem(s, item, n) {
  const got = Math.max(0, Math.min(n, bagSpace(s)));
  if (got) s.inv[item] = (s.inv[item] || 0) + got;
  return got;
}

// 경험치를 얻고 오른 레벨 수를 돌려준다
export function gainXp(s, n) {
  s.xp += n;
  let ups = 0;
  while (s.xp >= xpNeed(s.level)) {
    s.xp -= xpNeed(s.level);
    s.level += 1;
    ups += 1;
    s.stamina = Math.min(maxStamina(s), s.stamina + 20);
  }
  return ups;
}

// ---- 장소 이동 ----
export function goVillage(s, start = false, at = null) {
  s.dig = null;
  s.where = 'village';
  s.floor = 0;
  s.map = VILLAGE.map;
  s.stations = VILLAGE.stations.map((x) => ({ ...x }));
  s.nodes = [];
  const p = at || (start ? VILLAGE.spawn : VILLAGE.mineFront);
  Object.assign(s.player, { x: p.x, z: p.z, face: start ? Math.PI : 0, cool: 0 });
}

export function checkpoints(s) {
  const out = [1];
  for (let f = CHECKPOINT; f <= s.deepest; f += CHECKPOINT) out.push(f);
  return out;
}

export function enterFloor(s, floor) {
  s.dig = null;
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
function hitsWall(map, x, z, rad) {
  const x0 = Math.floor(x - rad), x1 = Math.floor(x + rad);
  const z0 = Math.floor(z - rad), z1 = Math.floor(z + rad);
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
    if (!isWall(map, cx, cz)) continue;
    const nx = Math.max(cx, Math.min(x, cx + 1)), nz = Math.max(cz, Math.min(z, cz + 1));
    if ((x - nx) ** 2 + (z - nz) ** 2 < rad * rad) return true;
  }
  return false;
}

function solids(s) {
  const out = s.nodes.map((n) => ({ x: n.x, z: n.z, r: NODE_RADIUS }));
  for (const st of s.stations) if (st.r) out.push(st);
  return out;
}

function blockedFor(s, x, z, rad) {
  if (hitsWall(s.map, x, z, rad)) return true;
  return solids(s).some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + rad) ** 2);
}

export const blocked = (s, x, z) => blockedFor(s, x, z, RADIUS);

// 벽·덩이에 미끄러지며 옮긴다
function slide(s, body, mx, mz, rad) {
  let moved = false;
  if (!blockedFor(s, body.x + mx, body.z, rad)) { body.x += mx; moved = true; }
  if (!blockedFor(s, body.x, body.z + mz, rad)) { body.z += mz; moved = true; }
  return moved;
}

export function move(s, dx, dz, dt) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const p = s.player;
  const step = Math.min(SPEED * dt, 0.3);
  const mx = (dx / len) * step, mz = (dz / len) * step;
  p.face = Math.atan2(mx, mz);
  return slide(s, p, mx, mz, RADIUS);
}

// ---- 캐기 ----
export function distTo(s, o) {
  return Math.hypot(o.x - s.player.x, o.z - s.player.z);
}

export function inReach(s, n) {
  return distTo(s, n) <= REACH + NODE_RADIUS * 0.5;
}

function facingScore(s, o) {
  const p = s.player;
  const a = Math.atan2(o.x - p.x, o.z - p.z);
  let diff = Math.abs(a - p.face) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return distTo(s, o) + diff * 0.8;
}

// 손이 닿는 덩이 중 바라보는 쪽에 가까운 것
export function targetNode(s) {
  let best = null, bs = Infinity;
  for (const n of s.nodes) {
    if (!inReach(s, n)) continue;
    const sc = facingScore(s, n);
    if (sc < bs) { best = n; bs = sc; }
  }
  return best;
}

export function canMine(s, n) {
  if (pickOf(s).tier < ORES[n.type].tier) return 'weak';
  if (s.stamina < SWING_COST) return 'tired';
  if (bagSpace(s) <= 0) return 'full';
  return null;
}

// ---- 채굴: 한 번에 얻지 못한다 ----
// 1) 내려치기: 바늘이 오가는 막대에서 "결"에 맞춰 친다. 빗나가면 원석에 흠이 남는다.
// 2) 떼어내기(돌 제외): 눌러 힘을 주다가 초록 칸에서 놓는다. 너무 세면 원석이 깨진다.
// 3) 등급: 흠·깨짐이 적을수록 높고, 근 수가 늘어난다.
const tri = (x) => { const m = x % 2; return m < 1 ? m : 2 - m; };
const tierIx = (n) => ORES[n.type].tier - 1;
export const digNode = (s) => (s.dig ? s.nodes.find((n) => n.id === s.dig.id) || null : null);

function newSeam(s, n) {
  const w = SEAM_WIDTH[tierIx(n)] + levelBonus(s.level).seam;
  const c = w / 2 + 0.04 + rand(s) * (1 - w - 0.08);
  s.dig.seam = [c - w / 2, c + w / 2];
}
function newZone(s, n) {
  const w = Math.max(0.09, 0.17 - tierIx(n) * 0.02 + levelBonus(s.level).seam * 0.5);
  const a = 0.5 + rand(s) * (0.88 - w - 0.5);
  s.dig.zone = [a, a + w];
  s.dig.p = 0;
  s.dig.hold = false;
  s.dig.rate = 0.5 + tierIx(n) * 0.08 + rand(s) * 0.15;
}
function openNode(s, n) {
  n.open = true;
  n.pries = n.pries ?? (ORES[n.type].tier >= 3 ? 2 : 1) + (n.big ? 1 : 0);
}

// 덩이 앞에서 채굴을 시작한다 (아직 아무것도 얻지 않음)
export function beginDig(s, id = null) {
  const p = s.player;
  const n = id != null ? s.nodes.find((x) => x.id === id && inReach(s, x)) || null : targetNode(s);
  if (!n) return { type: 'miss' };
  p.face = Math.atan2(n.x - p.x, n.z - p.z);
  const why = canMine(s, n);
  if (why) return { type: why, node: n };
  if (s.dig && s.dig.id === n.id) return { type: 'already', node: n };
  n.flaws = n.flaws || 0;
  n.perfects = n.perfects || 0;
  n.snaps = n.snaps || 0;
  n.maxHp = n.maxHp || n.hp;
  s.dig = { id: n.id, stage: n.open ? 'pry' : 'strike', t: rand(s) * 2, speed: NEEDLE_SPEED[tierIx(n)], seam: [0, 0], zone: [0, 0], p: 0, hold: false, rate: 0.5 };
  if (n.open) newZone(s, n); else newSeam(s, n);
  return { type: 'start', node: n };
}

export function cancelDig(s) { s.dig = null; }

export const needle = (s) => (s.dig ? tri(s.dig.t * s.dig.speed) : 0);

// 내려치기
export function strike(s) {
  const d = s.dig, n = digNode(s);
  if (!d || !n) { s.dig = null; return { type: 'none' }; }
  if (d.stage !== 'strike') return { type: 'none' };
  if (s.player.cool > 0) return { type: 'cool' };
  const why = canMine(s, n);
  if (why) return { type: why, node: n };
  s.player.cool = SWING_TIME;
  s.stamina -= SWING_COST;
  s.stats.swings += 1;
  const x = needle(s);
  const [a, b] = d.seam;
  const c = (a + b) / 2, half = ((b - a) / 2) * PERFECT_PART;
  let type, dmg = 0;
  const power = pickOf(s).power;
  if (Math.abs(x - c) <= half) { type = 'perfect'; dmg = power * 2; n.perfects += 1; }
  else if (x >= a && x <= b) { type = 'good'; dmg = power; }
  else { type = 'bad'; n.flaws += 1; }
  n.hp -= dmg;
  d.speed *= 1.03;
  if (n.hp > 0) { newSeam(s, n); return { type, node: n, at: x }; }
  if (n.type === 'stone') return { ...finish(s, n), hit: type };
  openNode(s, n);
  d.stage = 'pry';
  newZone(s, n);
  return { type, node: n, at: x, opened: true };
}

// 떼어내기: 누르고 있는 동안 힘이 오른다 (tick), 놓으면 판정
export function pryHold(s, on) {
  const d = s.dig, n = digNode(s);
  if (!d || !n || d.stage !== 'pry') return { type: 'none' };
  if (on) {
    if (d.hold) return { type: 'none' };
    if (s.stamina < PRY_COST) return { type: 'tired', node: n };
    s.stamina -= PRY_COST;
    d.hold = true;
    d.p = 0;
    return { type: 'press', node: n };
  }
  if (!d.hold) return { type: 'none' };
  d.hold = false;
  const [a, b] = d.zone;
  if (d.p < a) { d.p = 0; return { type: 'early', node: n }; }
  if (d.p <= b) return pried(s, n, 'clean');
  n.snaps += 1;          // 초록을 넘겼다: 떨어지긴 하지만 금이 간다
  return pried(s, n, 'rough');
}
function pried(s, n, how) {
  n.pries -= 1;
  if (n.pries > 0) { newZone(s, n); return { type: how, node: n, left: n.pries }; }
  return { ...finish(s, n), pry: how };
}

export function gradeOf(n) {
  if (n.type === 'stone') return 1;
  let g = 2 - Math.floor(n.flaws / 2) - n.snaps;
  if (n.flaws === 0 && n.snaps === 0) g = n.perfects >= 2 ? 3 : 2;
  else if (n.flaws <= 1 && n.snaps === 0) g = Math.max(g, 2);
  return Math.max(0, Math.min(3, g));
}

function finish(s, n) {
  const o = ORES[n.type];
  const g = gradeOf(n);
  const base = o.drop[0] + Math.floor(rand(s) * (o.drop[1] - o.drop[0] + 1));
  const count = Math.max(1, Math.round(base * (n.type === 'stone' ? 1 : GRADES[g].mult) * (n.big ? 4 : 1)));
  const got = addItem(s, o.item, count);
  s.nodes = s.nodes.filter((x) => x !== n);
  s.dig = null;
  s.stats.mined += 1;
  const levelUp = gainXp(s, Math.ceil(o.xp * (n.big ? 3 : 1) * (0.6 + g * 0.3)));
  return { type: 'done', node: n, item: o.item, count: got, lost: count - got, grade: g, value: got * ITEMS[o.item].value, levelUp };
}

// 화면에 그릴 채굴 상태
export function digView(s) {
  const d = s.dig, n = digNode(s);
  if (!d || !n) return null;
  return { id: n.id, stage: d.stage, needle: needle(s), seam: d.seam, perfect: PERFECT_PART, p: d.p, hold: d.hold, zone: d.zone,
    progress: 1 - Math.max(0, n.hp) / n.maxHp, flaws: n.flaws, perfects: n.perfects, snaps: n.snaps, pries: n.pries || 0, grade: gradeOf(n), cool: s.player.cool };
}

// ---- 시간 흐름 ----
export function tick(s, dt) {
  s.player.cool = Math.max(0, s.player.cool - dt);
  const ev = [];
  const d = s.dig;
  if (d) {
    if (!digNode(s)) { s.dig = null; return ev; }
    d.t += dt;
    if (d.stage === 'pry' && d.hold) {
      d.p += dt * d.rate * (0.45 + d.p * 1.6);
      if (d.p >= 1) {
        // 힘이 넘쳐 원석이 쩍 갈라진다
        const n = digNode(s);
        d.hold = false;
        n.snaps += 1;
        ev.push({ ...pried(s, n, 'snap'), snapped: true });
      }
    }
  }
  return ev;
}

// ---- 장소에서 하는 일 ----
export function nearStation(s) {
  let best = null, bd = Infinity;
  for (const st of s.stations) {
    if (st.type === 'chest' && st.opened) continue;
    const d = distTo(s, st) - st.r;
    if (d < 1.3 && d < bd) { best = st; bd = d; }
  }
  return best;
}

export function rest(s) {
  s.stamina = maxStamina(s);
  return { ok: true };
}

export function openChest(s, st) {
  if (!st || st.type !== 'chest' || st.opened) return { ok: false };
  st.opened = true;
  s.stats.chests += 1;
  const money = 40 * s.floor + Math.floor(rand(s) * 30 * s.floor);
  s.money += money;
  const table = oreTable(s.floor).filter(([t]) => t !== 'stone');
  const items = {};
  for (let i = 0; i < 2; i++) {
    const t = table[Math.floor(rand(s) * table.length)][0];
    const item = ORES[t].item;
    const got = addItem(s, item, 1 + Math.floor(rand(s) * 3));
    if (got) items[item] = (items[item] || 0) + got;
  }
  const levelUp = gainXp(s, 5);
  return { ok: true, money, items, levelUp };
}

// ---- 의뢰 ----
function makeOrder(s) {
  const pool = Object.values(ORES).filter((o) => o.item !== 'stone' && o.floor <= s.deepest).map((o) => o.item);
  const item = pool[Math.floor(rand(s) * pool.length)];
  const v = ITEMS[item].value;
  const n = Math.max(2, Math.min(15, Math.round(40 / v) + Math.floor(rand(s) * 4)));
  return { item, n, reward: Math.ceil((v * n * 1.6) / 5) * 5, xp: Math.ceil((v * n) / 10) + 2 };
}

export function fillOrders(s) {
  while (s.orders.length < 3) s.orders.push(makeOrder(s));
}

export function deliver(s, i) {
  const o = s.orders[i];
  if (!o) return { ok: false, reason: '의뢰 없음' };
  if ((s.inv[o.item] || 0) < o.n) return { ok: false, reason: `${ITEMS[o.item].name}이(가) 모자람` };
  s.inv[o.item] -= o.n;
  if (!s.inv[o.item]) delete s.inv[o.item];
  s.money += o.reward;
  s.stats.earned += o.reward;
  s.stats.orders += 1;
  const levelUp = gainXp(s, o.xp);
  s.orders.splice(i, 1);
  fillOrders(s);
  return { ok: true, reward: o.reward, levelUp };
}

export const REROLL_COST = 10;
export function rerollOrders(s) {
  if (s.money < REROLL_COST) return { ok: false, reason: '돈이 모자람' };
  s.money -= REROLL_COST;
  s.orders = [];
  fillOrders(s);
  return { ok: true };
}

// ---- 상점·대장간 ----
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
  if (!s || !s.player || ![1, 2, 3, 4].includes(s.v)) throw new Error('지원하지 않는 저장');
  if (s.v === 1) {
    // 1판: 레벨·의뢰가 없다
    Object.assign(s, { level: 1, xp: 0, orders: [] });
    Object.assign(s.stats, { chests: 0, orders: 0 });
    if (s.where === 'mine') goVillage(s);
    else s.stations = VILLAGE.stations.map((x) => ({ ...x }));
  }
  if (s.v <= 2) {
    // 2판: 몬스터·체력이 있었다. 몬스터 전리품은 값을 쳐서 돈으로 바꾼다
    const drops = { gel: 8, wing: 14, core: 60 };
    for (const [k, v] of Object.entries(drops)) if (s.inv[k]) { s.money += s.inv[k] * v; delete s.inv[k]; }
    s.orders = (s.orders || []).filter((o) => ITEMS[o.item]);
    delete s.monsters; delete s.hp; delete s.player.hurt;
    delete s.stats.kills; delete s.stats.faints;
    s.v = 3;
  }
  if (s.v === 3) s.v = 4;   // 4판: 채굴 단계(dig)·덩이 흠·등급
  s.dig = null;
  fillOrders(s);
  return s;
}
