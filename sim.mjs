// 의식주 — 광산 규칙 (순수: DOM·Three.js 없음)
import {
  ITEMS, ORES, PICKS, BAGS, QUALITY, FACE, DIG, SPEED, REACH, RADIUS, NODE_RADIUS, CHECKPOINT,
  xpNeed, levelBonus,
} from './data.mjs';
import { VILLAGE, genFloor, hash, isWall, rng, oreTable } from './world.mjs';

export function createState(seed = 1) {
  const s = {
    v: 6,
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
  if (s.stamina < DIG.strikeCost[1]) return 'tired';
  if (bagSpace(s) <= 0) return 'full';
  return null;
}

// ---- 채굴: 자연 암벽을 곡괭이로 깎아 원석을 드러내고, 지렛대로 떼어낸다 ----
// 암벽 면은 FACE.w × FACE.h(m), 두께 t를 촘촘한 점(gw×gh)으로 기억한다(화면에 칸으로 보이지 않음).
// 원석 덩이(lump)는 바닥에 박힌 둥근 혹. 내려친 자리가 힘만큼 움푹 파이고, 단단한 바위일수록 덜 파인다.
// 원석 가까이서 세게(DIG.safePower 초과) 치면 원석에 금이 간다. 충분히 드러나면 지렛대로 떼어낸다.
export const digNode = (s) => (s.dig ? s.nodes.find((n) => n.id === s.dig.id) || null : null);
const gx = (i) => ((i % FACE.gw) + 0.5) * (FACE.w / FACE.gw);
const gy = (i) => (((i / FACE.gw) | 0) + 0.5) * (FACE.h / FACE.gh);
// 그 점의 바닥 높이: 원석 위면 원석 윗면(둥근 혹), 아니면 암반
export function floorAt(f, i) {
  let fl = 0.02, own = -1;
  f.lumps.forEach((l, k) => {
    if (l.got) return;
    const d = Math.hypot(gx(i) - l.x, gy(i) - l.y);
    if (d < l.r) { const h = l.top * Math.sqrt(1 - (d / l.r) ** 2); if (h > fl) { fl = h; own = k; } }
  });
  return [fl, own];
}
function makeFace(s, n) {
  const o = ORES[n.type];
  const range = (a) => a[0] + rand(s) * (a[1] - a[0]);
  const lumps = [];
  const want = Math.round(o.lumps[0] + rand(s) * (o.lumps[1] - o.lumps[0])) + (n.big ? 2 : 0);
  for (let tries = 0; lumps.length < want && tries < 200; tries++) {
    const r = range(o.size) + (n.big ? 0.03 : 0);
    const x = 0.4 + rand(s) * (FACE.w - 0.8), y = 0.4 + rand(s) * (FACE.h - 0.8);
    if (lumps.some((l) => Math.hypot(l.x - x, l.y - y) < l.r + r + 0.12)) continue;
    lumps.push({ x, y, r, top: r * 0.9, dmg: 0, got: false, exposed: 0, loose: false });
  }
  // 바위 두께: 큰 굴곡 몇 개
  const bumps = Array.from({ length: 5 }, () => ({ x: rand(s) * FACE.w, y: rand(s) * FACE.h, a: (rand(s) - 0.5) * 0.12, r: 0.4 + rand(s) * 0.6 }));
  const t = [];
  for (let i = 0; i < FACE.gw * FACE.gh; i++) {
    let v = FACE.rock;
    for (const b of bumps) v += b.a * Math.exp(-((gx(i) - b.x) ** 2 + (gy(i) - b.y) ** 2) / (b.r * b.r));
    t.push(Math.max(0.2, v));
  }
  return { t, lumps };
}
function exposure(f, k) {
  const l = f.lumps[k];
  let all = 0, open = 0;
  for (let i = 0; i < f.t.length; i++) {
    if (Math.hypot(gx(i) - l.x, gy(i) - l.y) >= l.r) continue;
    all++;
    if (f.t[i] <= floorAt(f, i)[0] + 0.012) open++;
  }
  return all ? open / all : 1;
}

// 덩이 앞에서 채굴을 시작한다 (아직 아무것도 얻지 않음)
export function beginDig(s, id = null) {
  const p = s.player;
  const n = id != null ? s.nodes.find((x) => x.id === id && inReach(s, x)) || null : targetNode(s);
  if (!n) return { type: 'miss' };
  p.face = Math.atan2(n.x - p.x, n.z - p.z);
  const why = canMine(s, n);
  if (why) return { type: why, node: n };
  if (!n.face || !n.face.lumps) n.face = makeFace(s, n);
  s.dig = { id: n.id, pry: null };
  return { type: 'start', node: n };
}

export function cancelDig(s) { s.dig = null; }

// 곡괭이로 (x, y) 자리를 power(0~1) 힘으로 내려친다
export function digStrike(s, x, y, power) {
  const n = digNode(s);
  if (!n) return { type: 'none' };
  if (s.dig.pry) return { type: 'none' };
  if (s.player.cool > 0) return { type: 'cool' };
  power = Math.max(0.05, Math.min(1, power));
  const cost = DIG.strikeCost[0] + (DIG.strikeCost[1] - DIG.strikeCost[0]) * power;
  if (s.stamina < cost) return { type: 'tired', node: n };
  if (bagSpace(s) <= 0) return { type: 'full', node: n };
  s.player.cool = DIG.strikeCool;
  s.stamina -= cost;
  s.stats.swings += 1;
  const f = n.face, o = ORES[n.type];
  const R = 0.06 + 0.08 * power;
  const D0 = (0.065 * Math.pow(pickOf(s).power, 0.6) * (0.25 + Math.pow(power, 1.5))) / o.hard;
  // 내려친 한가운데가 원석 바로 위인데 남은 바위보다 세게 치면 원석에 금이 간다 (옆을 치거나 살살 치면 안전)
  const ci = Math.min(FACE.gw - 1, Math.max(0, Math.floor(x / (FACE.w / FACE.gw)))) + FACE.gw * Math.min(FACE.gh - 1, Math.max(0, Math.floor(y / (FACE.h / FACE.gh))));
  const [cf, co] = floorAt(f, ci);
  const hit0 = [D0 - (f.t[ci] - cf), co];
  const over = new Map();
  let removed = 0, oreHit = false;
  for (let i = 0; i < f.t.length; i++) {
    const dd = Math.hypot(gx(i) - x, gy(i) - y);
    if (dd >= R) continue;
    const d = D0 * (1 - (dd / R) ** 2) ** 2;
    const [fl, own] = floorAt(f, i);
    if (f.t[i] - d < fl) {
      if (own >= 0) { oreHit = true; over.set(own, (over.get(own) || 0) + d - (f.t[i] - fl)); }
      removed += Math.max(0, f.t[i] - fl);
      f.t[i] = fl;
    } else { f.t[i] -= d; removed += d; }
  }
  const cl = co >= 0 ? f.lumps[co] : null; // 원석 가장자리를 스치면 미끄러진다
  const hurt = power > DIG.safePower && cl && hit0[0] > 0.02 && Math.hypot(cl.x - x, cl.y - y) < cl.r * 0.7 ? [co] : [];
  for (const k of hurt) f.lumps[k].dmg += 1;
  const loosened = [];
  f.lumps.forEach((l, k) => {
    if (l.got) return;
    l.exposed = exposure(f, k);
    if (!l.loose && l.exposed >= DIG.looseAt) { l.loose = true; loosened.push(k); }
  });
  return { type: 'hit', node: n, x, y, power, removed, oreHit, damaged: hurt, loosened };
}

// 지렛대: 드러난 원석(k)을 누르고 있으면 힘이 오르고(tick), 놓을 때 초록 칸이면 깔끔하게 떨어진다
export function pryHold(s, k, on) {
  const n = digNode(s);
  if (!n) return { type: 'none' };
  const f = n.face, d = s.dig;
  if (on) {
    const l = f.lumps[k];
    if (!l || l.got || !l.loose || d.pry) return { type: 'none' };
    if (s.stamina < DIG.pryCost) return { type: 'tired', node: n };
    s.stamina -= DIG.pryCost;
    const w = Math.max(0.1, 0.18 - (ORES[n.type].tier - 1) * 0.025);
    const a = 0.5 + rand(s) * (0.86 - w - 0.5);
    d.pry = { k, p: 0, zone: [a, a + w], rate: 0.45 + rand(s) * 0.2 };
    return { type: 'press', node: n, k };
  }
  if (!d.pry) return { type: 'none' };
  const pr = d.pry;
  d.pry = null;
  if (pr.p < pr.zone[0]) return { type: 'early', node: n, k: pr.k };
  if (pr.p > pr.zone[1]) f.lumps[pr.k].dmg += 1;
  return extract(s, n, pr.k, pr.p > pr.zone[1] ? 'rough' : 'clean');
}
function extract(s, n, k, how) {
  const f = n.face, l = f.lumps[k], o = ORES[n.type];
  l.got = true;
  const q = Math.min(QUALITY.length - 1, l.dmg);
  const size = Math.max(2, Math.round(l.r * 35));
  const count = Math.max(1, Math.round(size * QUALITY[q].mult));
  const got = addItem(s, o.item, count);
  const res = { type: 'got', how, node: n, k, item: o.item, size, quality: q, count: got, lost: count - got, value: got * ITEMS[o.item].value };
  res.levelUp = gainXp(s, Math.ceil(o.xp * size * (q === 0 ? 1.5 : 1) / 3));
  if (f.lumps.every((x) => x.got)) {
    res.done = true;
    s.nodes = s.nodes.filter((x) => x !== n);
    s.dig = null;
    s.stats.mined += 1;
  }
  return res;
}

// 화면에 그릴 채굴 상태 (face는 그대로 읽기만)
export function digView(s) {
  const n = digNode(s);
  if (!n) return null;
  const f = n.face;
  return { id: n.id, type: n.type, face: f, pry: s.dig.pry, cool: s.player.cool, left: f.lumps.filter((l) => !l.got).length, total: f.lumps.length };
}

// ---- 시간 흐름 ----
export function tick(s, dt) {
  s.player.cool = Math.max(0, s.player.cool - dt);
  const ev = [];
  if (s.dig && !digNode(s)) s.dig = null;
  const pr = s.dig && s.dig.pry;
  if (pr) {
    pr.p += dt * pr.rate * (0.45 + pr.p * 1.6);
    if (pr.p >= 1) {
      // 힘이 넘쳐 원석이 쩍 갈라진다
      const n = digNode(s);
      s.dig.pry = null;
      n.face.lumps[pr.k].dmg += 2;
      ev.push({ ...extract(s, n, pr.k, 'snap'), snapped: true });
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
  if (!s || !s.player || ![1, 2, 3, 4, 5, 6].includes(s.v)) throw new Error('지원하지 않는 저장');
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
  if (s.v === 3) s.v = 4;
  if (s.v === 4) {
    // 5판: 돌 덩이가 없고, 덩이마다 암벽 면(face)을 판다
    s.nodes = s.nodes.filter((n) => ORES[n.type]);
    for (const n of s.nodes) for (const k of ['hp', 'maxHp', 'flaws', 'perfects', 'snaps', 'open', 'pries']) delete n[k];
    s.v = 5;
  }
  if (s.v === 5) {
    // 6판: 기력이 크고, 암벽은 칸 없이 깎는다
    for (const n of s.nodes) delete n.face;
    s.stamina = maxStamina(s);
    s.v = 6;
  }
  s.dig = null;
  fillOrders(s);
  return s;
}
