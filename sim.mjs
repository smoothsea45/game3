// 의식주 — 광산 규칙 (순수: DOM·Three.js 없음)
import {
  ITEMS, ORES, HOSTS, PICKS, BAGS, FACE, DIG, SPEED, REACH, RADIUS, NODE_RADIUS, CHECKPOINT, LIVING, FOOD, HUNGER, DEBT_RATE, START_MONEY,
  xpNeed, levelBonus, depthScale,
} from './data.mjs';
import { VILLAGE, genFloor, hash, isWall, rng, oreTable } from './world.mjs';

export function createState(seed = 1) {
  const s = {
    v: 13,
    dig: null,
    seed: seed >>> 0,
    roll: 0,
    money: START_MONEY,
    day: 1,
    debt: 0,
    full: HUNGER.start,   // 배 부른 정도 0~100
    rice: 0,              // 들고 다니는 주먹밥
    ores: [],   // 가방 속 원석 덩이: { id, item, w(덩이 전체 kg), p(순도: 광물 비율, 나머지는 잡석) }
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
// 무게는 0.1kg 단위
export const kg1 = (x) => Math.round(x * 10) / 10;
export const bagCount = (s) => kg1(s.ores.reduce((a, L) => a + L.w, 0));
export const bagSpace = (s) => kg1(bagOf(s).size - bagCount(s));
export const maxStamina = (s) => levelBonus(s.level).stamina;

// ---- 가방 속 원석 덩이: 덩이마다 무게와 순도. 값·의뢰·재료는 순도만큼(광물 kg)만 친다 ----
export const pure = (L) => L.w * L.p;
export const oreKg = (s, item) => kg1(s.ores.reduce((a, L) => a + (L.item === item ? pure(L) : 0), 0));
export const lumpValue = (L) => Math.round(pure(L) * ITEMS[L.item].value);
// 덩이는 쪼개지 않고 통째로 넣는다 (가방이 넘치면 더 캐지 못한다)
export function addLump(s, item, w, p) {
  const L = { id: s.nextId++, item, w: kg1(Math.max(0.1, w)), p: Math.round(Math.max(0.05, Math.min(1, p)) * 1e4) / 1e4 };
  s.ores.push(L);
  return L;
}
// 광물 kg만큼 덩이에서 떼어 쓴다: 순도 높은 덩이부터, 마지막 덩이는 쓴 만큼 줄어든다
function takeOre(s, item, kg) {
  let need = kg;
  for (const L of s.ores.filter((q) => q.item === item).sort((a, b) => b.p - a.p)) {
    if (need <= 1e-9) break;
    const use = Math.min(need, pure(L));
    L.w = kg1(L.w - use / L.p);
    need -= use;
  }
  s.ores = s.ores.filter((L) => L.w >= 0.1);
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
  s.nodes = f.nodes.map((n) => ({ ...n, id: s.nextId++, fl: floor }));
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

// ---- 채굴: 갱도 막장을 가로지르는 광맥을 곡괭이로 깨고(금), 정으로 깎아 원석을 얻는다 ----
// 막장 면은 FACE.w × FACE.h(m). 점(gw×gh)마다 판 깊이 d(m)·금 c(0~1)를 기억한다(화면에 칸으로 보이지 않음).
// 광맥은 면을 비스듬히 가로지르는 띠(veinAt)로, 겉면에서 안쪽 vd(m)까지 이어진다.
// 곡괭이: 넓게 깨진다. 암반은 파이고, 광맥은 금이 가며 조금 부서져 나간다(부서진 광맥은 잃는다).
// 정: 좁게 깎는다. 금 간 광맥일수록 잘 깎이고, 깎아낸 광맥이 쌓이면 원석 1kg이 나온다. 깎을수록 금은 줄어든다.
export const digNode = (s) => (s.dig ? s.nodes.find((n) => n.id === s.dig.id) || null : null);
const CW = FACE.w / FACE.gw, CHh = FACE.h / FACE.gh, CA = CW * CHh;
const gx = (i) => ((i % FACE.gw) + 0.5) * CW;
const gy = (i) => (((i / FACE.gw) | 0) + 0.5) * CHh;
export const cellAt = (x, y) => Math.min(FACE.gw - 1, Math.max(0, Math.floor(x / CW))) + FACE.gw * Math.min(FACE.gh - 1, Math.max(0, Math.floor(y / CHh)));
const r4 = (v) => Math.round(v * 1e4) / 1e4;
// 광맥 띠: 가운데 줄 cy(x), 반폭 hw(x). 안쪽 70%는 온전한 광맥, 가장자리는 옅어진다 (0~1)
export function veinAt(f, x, y) {
  const v = f.vein;
  const cy = v.y0 + v.slope * (x - FACE.w / 2) + v.amp * Math.sin(v.freq * x + v.ph);
  const hw = v.hw * (1 + v.wa * Math.sin(v.wf * x + v.wp));
  return Math.max(0, Math.min(1, (hw - Math.abs(y - cy)) / (hw * 0.3)));
}
// 남은 광맥 부피(m³)
function veinLeft(f) {
  let v = 0;
  for (let i = 0; i < f.d.length; i++) {
    const m = veinAt(f, gx(i), gy(i));
    if (m > 0) v += m * Math.max(0, f.vd - f.d[i]) * CA;
  }
  return v;
}
// 덩이마다 정해진 막장: 덩이 번호·자리로 씨앗을 정해 언제 만들어도 같다 (광산 화면 미리보기와 채굴 화면이 같은 광맥)
export function previewFace(n) {
  const o = ORES[n.type];
  const rr = rng(hash(n.id, 9173, Math.floor(n.x * 4), Math.floor(n.z * 4)));
  const range = (a) => a[0] + rr() * (a[1] - a[0]);
  const vein = {
    y0: 0.75 + rr() * 0.6, slope: (rr() - 0.5) * 0.6, amp: 0.04 + rr() * 0.08, freq: 1.5 + rr() * 2, ph: rr() * 6.28,
    hw: range(o.vein) + (n.big ? 0.03 : 0), wa: 0.2 + rr() * 0.25, wf: 2 + rr() * 3, wp: rr() * 6.28,
  };
  const bumps = Array.from({ length: 5 }, () => ({ x: r4(rr() * FACE.w), y: r4(rr() * FACE.h), a: r4((rr() - 0.5) * 0.12), r: r4(0.4 + rr() * 0.6) }));
  // 모암: 광석마다 나오는 바위가 다르다
  let host = 'granite', roll = rr();
  for (const [k, w] of Object.entries(o.host || { granite: 1 })) { if (roll < w) { host = k; break; } roll -= w; }
  const N = FACE.gw * FACE.gh;
  const f = { vein, vd: r4(range(o.depth)), bumps, host, d: new Array(N).fill(0), c: new Array(N).fill(0), taken: 0 };
  f.v0 = veinLeft(f);
  const ds = depthScale(Math.max(0, (n.fl ?? o.floor) - o.floor));
  f.hm = r4(ds.hard);
  f.n = Math.max(1, Math.round(range(o.yield) * ds.yield * (n.big ? 1.4 : 1)));
  f.rem = f.v0;
  // 원석 덩이: 광맥 띠 속에 크기가 제각각(무게 w kg)으로 박혀 있다. 크기(반지름)는 무게의 세제곱근에 비례.
  // 몇은 겉으로 조금 비어져 나와 있고, 나머지는 깎아 들어가야 보인다. 보석·석영은 작은 결정이 많다
  const r1kg = Math.max(0.03, Math.min(0.045, vein.hw * 0.6)), avg = o.glow ? 0.35 : 1;
  const ws = [];
  let sum = 0;
  while (sum < f.n - 0.05) { const w = kg1(Math.min(f.n - sum, Math.max(0.1, avg * Math.exp((rr() - 0.5) * 1.8)))); ws.push(w); sum += w; }
  f.n = kg1(sum);
  f.lumps = ws.map((w, i) => {
    const r = r4(r1kg * Math.cbrt(w)), x = 0.2 + ((i + 0.5 + (rr() - 0.5) * 0.5) / ws.length) * (FACE.w - 0.4);
    return { x: r4(x), y: r4(veinCy(vein, x) + (rr() - 0.5) * vein.hw * 0.6), z: r4(r * 0.5 + rr() * Math.max(0, Math.min(f.vd, 0.17) - r * 1.1)), r, w, w0: w, t: 0 };
  });
  return f;
}
const veinCy = (v, x) => v.y0 + v.slope * (x - FACE.w / 2) + v.amp * Math.sin(v.freq * x + v.ph);
// 원석 덩이가 드러난 정도(0~1): 둘레를 덩이 한가운데 깊이까지 깎아 내면 1
export function lumpExposure(f, L) {
  const R = L.r + 0.025, top = L.z - L.r;
  let sum = 0, cnt = 0;
  const i0 = Math.max(0, Math.floor((L.x - R) / CW)), i1 = Math.min(FACE.gw - 1, Math.floor((L.x + R) / CW));
  const j0 = Math.max(0, Math.floor((L.y - R) / CHh)), j1 = Math.min(FACE.gh - 1, Math.floor((L.y + R) / CHh));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = j * FACE.gw + i;
    if (Math.hypot(gx(c) - L.x, gy(c) - L.y) > R) continue;
    sum += Math.max(0, Math.min(1, (f.d[c] - top) / L.r));
    cnt++;
  }
  return cnt ? sum / cnt : 0;
}
// 광맥이 단단한 정도: 귀한 광석일수록 가파르게 단단하다 (연장·숙련도가 같으면 다이아몬드는 구리보다 몇 배 더 든다)
const veinHard = (o, f) => Math.pow(o.hard * (f.hm || 1), 1.6);
const FREE_AT = 0.75;   // 이만큼 드러나면 덩이가 빠져나온다
const PRY_AT = 0.35;    // 이만큼 드러난 덩이는 곡괭이로 쳐서 통째로 떼어낼 수 있다 (덜 드러난 만큼 바위가 붙어 나옴)
const PICK_DIG = 0.16;   // 곡괭이 한 번에 광맥이 파이는 깊이 계수 (금 간 자리 한가운데 1~3cm)
const PRY = 1.5;         // 곡괭이로 덩이를 떼어내는 힘 계수 (1이 쌓이면 떨어진다)
// 다 드러난 덩이(또는 곡괭이로 떼어낸 덩이 pried)를 가방에 넣는다
function freeLumps(s, n, res, pried = [], exBefore = null) {
  const f = n.face, o = ORES[n.type];
  const nearlyGone = f.rem < f.v0 * 0.06;   // 광맥이 거의 다 깎였으면 남은 덩이도 빠진다
  const freed = [];
  res.lumps = [];
  f.lumps.forEach((L, i) => {
    if (L.t) return;
    const ex = lumpExposure(f, L);
    if (!(nearlyGone || ex >= FREE_AT || pried.includes(i))) return;
    L.t = 1; L.at = f.taken + freed.length * 0.001 + 0.0001; freed.push(i);
    // 곡괭이로 떼어 내면 치기 전에 아직 묻혀 있던 쪽 바위가 같이 깨져 나온다. 정으로 다 드러내 떼면 깨끗하다
    const exU = exBefore && exBefore.has(i) ? Math.min(ex, exBefore.get(i)) : ex;
    const waste = L.w * wasteFrac(exU, nearlyGone);
    const tw = kg1(L.w + waste);   // 덩이 무게는 0.1kg 단위, 순도는 든 광물이 그대로 남게
    const B = addLump(s, o.item, tw, L.w / tw);
    L.p = B.p;
    res.lumps.push({ i, id: B.id, w: B.w, p: B.p, pried: exU < FREE_AT && !nearlyGone });
  });
  res.freed = freed;
  res.ore = 0; res.item = o.item; res.value = 0; res.waste = 0;
  if (!freed.length) return;
  const w = kg1(freed.reduce((a, i) => a + f.lumps[i].w, 0));
  f.taken = kg1(f.taken + w);
  res.ore = w;
  res.waste = kg1(res.lumps.reduce((a, b) => a + b.w, 0) - w);
  res.value = Math.round(w * ITEMS[o.item].value);
  res.levelUp = gainXp(s, Math.ceil(o.xp * 0.45 * w));
}
// 잡석 비율(원석 무게에 대해): 다 드러내 떼면 6%, 덜 드러난 만큼 바위가 붙는다 (35%만 드러난 채 떼면 86%)
export const WASTE = [0.06, 2.0];
export const wasteFrac = (ex, loose = false) => WASTE[0] + (loose ? 0 : Math.max(0, FREE_AT - ex) * WASTE[1]);
// (x, y) 둘레 R을 곡괭이로 치면 덩이를 덜 드러난 채 깨 낼 정도(0~1): 덩이 3cm 앞부터 차오르고, 정으로 다 드러낼수록 줄어든다
export function pryRisk(f, x, y, R) {
  let risk = 0;
  for (const L of f.lumps) {
    if (L.t || Math.hypot(L.x - x, L.y - y) > R + L.r) continue;
    const Rl = L.r + 0.025, top = L.z - L.r;
    let sum = 0, cnt = 0;
    const i0 = Math.max(0, Math.floor((L.x - Rl) / CW)), i1 = Math.min(FACE.gw - 1, Math.floor((L.x + Rl) / CW));
    const j0 = Math.max(0, Math.floor((L.y - Rl) / CHh)), j1 = Math.min(FACE.gh - 1, Math.floor((L.y + Rl) / CHh));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * FACE.gw + i;
      if (Math.hypot(gx(c) - L.x, gy(c) - L.y) > Rl) continue;
      sum += f.d[c]; cnt++;
    }
    const near = clamp01(1 - (top - (cnt ? sum / cnt : 0)) / 0.03);
    risk = Math.max(risk, near * clamp01((FREE_AT - lumpExposure(f, L)) / 0.3));
  }
  return risk;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// 겉면 높이(기본 굴곡): 화면이 같은 값을 쓴다
export function faceBase(f, x, y) {
  let v = FACE.rock;
  for (const b of f.bumps) v += b.a * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (b.r * b.r));
  return v;
}

// 덩이 앞에서 채굴을 시작한다 (아직 아무것도 얻지 않음)
export function beginDig(s, id = null) {
  const p = s.player;
  const n = id != null ? s.nodes.find((x) => x.id === id && inReach(s, x)) || null : targetNode(s);
  if (!n) return { type: 'miss' };
  p.face = Math.atan2(n.x - p.x, n.z - p.z);
  const why = canMine(s, n);
  if (why) return { type: why, node: n };
  if (!n.face || !n.face.lumps || n.face.lumps.some((L) => L.w == null)) n.face = previewFace(n);
  s.dig = { id: n.id };
  return { type: 'start', node: n };
}

export function cancelDig(s) { s.dig = null; }

function readyToHit(s, cost) {
  const n = digNode(s);
  if (!n) return { type: 'none' };
  if (s.player.cool > 0) return { type: 'cool' };
  if (s.stamina < cost) return { type: 'tired', node: n };
  if (bagSpace(s) <= 0) return { type: 'full', node: n };
  return null;
}

// 곡괭이로 (x, y) 자리를 power(0~1) 힘으로 내려친다: 암반은 파이고 광맥은 금이 간다 (원석은 안 나온다)
export function digStrike(s, x, y, power) {
  power = Math.max(0.05, Math.min(1, power));
  const cost = DIG.strikeCost[0] + (DIG.strikeCost[1] - DIG.strikeCost[0]) * power;
  const no = readyToHit(s, cost);
  if (no) return no;
  const n = digNode(s), f = n.face, o = ORES[n.type];
  s.player.cool = DIG.strikeCool;
  spend(s, cost);
  s.stats.swings += 1;
  const R = 0.09 + 0.1 * power;   // 곡괭이는 넓게 판다
  // 좋은 곡괭이일수록, 팔 힘(숙련도)이 셀수록 광맥에 금이 빨리 가고 깊이 파인다
  const pk = pickOf(s), arm = levelBonus(s.level).arm * hungerK(s), sw = 0.085 * (0.35 + power);
  const D0 = 0.85 * sw * Math.pow(pk.power, 0.9) * arm / veinHard(o, f);
  const P0 = PICK_DIG * sw * Math.pow(pk.power, 0.7) * arm / Math.pow(o.hard * (f.hm || 1), 1.2);
  const DH = sw * Math.pow(pk.power, 0.6) * Math.sqrt(arm) / HOSTS[f.host].hard;
  let removed = 0, cracked = 0, veinHit = false;
  const exBefore = new Map();
  f.lumps.forEach((L, i) => { if (!L.t && Math.hypot(L.x - x, L.y - y) <= R + L.r + 0.025) exBefore.set(i, lumpExposure(f, L)); });
  for (let i = 0; i < f.d.length; i++) {
    const dd = Math.hypot(gx(i) - x, gy(i) - y);
    if (dd >= R) continue;
    const k = (1 - (dd / R) ** 2) ** 1.5;
    const a = D0 * k;
    const m = veinAt(f, gx(i), gy(i));
    let rem;
    if (m > 0.05 && f.d[i] < f.vd) {
      // 광맥: 금이 가고 부서져 나간다. 금속 광석은 깨져도 그만이라 곡괭이로 크게 떼어내도 된다
      veinHit = true;
      const c0 = f.c[i];
      f.c[i] = r4(Math.min(1, f.c[i] + a * 7));
      if (f.c[i] > c0 + 0.02) cracked++;
      rem = P0 * k * (0.55 + 0.45 * c0);   // 금 간 광맥은 덩어리째 떨어져 깊게 파인다 (단단할수록 덜)
    } else {
      // 모암: 무른 바위는 크게, 단단한 바위는 조금 파인다
      rem = DH * k;
      f.c[i] = r4(Math.min(1, f.c[i] + rem * 3));
    }
    rem = Math.min(rem, FACE.maxDig - f.d[i]);
    if (rem <= 0) continue;
    f.d[i] = r4(f.d[i] + rem);
    removed += rem;
  }
  f.rem = veinLeft(f);
  const res = { type: 'hit', tool: 'pick', node: n, x, y, power, removed: removed * CA / 0.0025, veinHit, cracked, shattered: [], pry: [] };
  // 보석·석영 결정: 드러난 결정을 곡괭이로 치면 깨져 일부가 가루가 된다 (금속 광석은 깨져도 그만)
  if (o.glow) f.lumps.forEach((L, i) => {
    if (L.t || Math.hypot(L.x - x, L.y - y) > R + L.r || lumpExposure(f, L) < 0.15) return;
    const lost = kg1(Math.max(0.1, L.w * (0.2 + 0.3 * power)));
    L.w = kg1(L.w - lost);
    if (L.w < 0.1) { L.w = 0; L.t = 2; }
    res.shattered.push({ i, lost: kg1(lost + Math.min(0, L.w)), gone: L.t === 2 });
  });
  // 반쯤 드러난 덩이를 곡괭이로 치면 들썩이다가 통째로 떨어져 나온다 (바위가 붙은 채로)
  const pried = [];
  f.lumps.forEach((L, i) => {
    if (L.t) return;
    const dd = Math.hypot(L.x - x, L.y - y);
    if (dd > L.r + R * 0.6) return;
    const ex = lumpExposure(f, L);
    if (ex < PRY_AT) return;
    const hitK = 1 - dd / (L.r + R * 0.6);
    L.pry = r4((L.pry || 0) + PRY * (0.3 + power) * Math.pow(pk.power, 0.6) * arm * hitK * (0.4 + ex) / Math.pow(o.hard * (f.hm || 1), 0.8));
    res.pry.push({ i, k: Math.min(1, L.pry) });
    if (L.pry >= 1) pried.push(i);
  });
  freeLumps(s, n, res, pried, exBefore);
  return finishIfDone(s, n, res);
}

// 정을 (x, y)에 대고 망치로 한 번 친다: 금 간 광맥이 깎여 나오고, 쌓이면 원석 1kg
export function digChisel(s, x, y) {
  const no = readyToHit(s, DIG.chiselCost);
  if (no) return no;
  const n = digNode(s), f = n.face, o = ORES[n.type];
  s.player.cool = DIG.chiselCool;
  spend(s, DIG.chiselCost);
  s.stats.swings += 1;
  const R = 0.07;
  // 정 한 번에 몇 mm씩: 금 간 자리라야 깎인다
  // 정은 날 끝에 힘이 모여 단단한 광맥일수록 곡괭이보다 낫다 (단단함에 덜 휘둘림)
  const C1 = 0.0075 * levelBonus(s.level).chisel * hungerK(s), C0 = C1 / Math.pow(o.hard * (f.hm || 1), 0.9), host = HOSTS[f.host];
  let removed = 0, veinHit = false, cmax = 0, softHost = false;
  for (let i = 0; i < f.d.length; i++) {
    const dd = Math.hypot(gx(i) - x, gy(i) - y);
    if (dd >= R) continue;
    const k = 1 - (dd / R) ** 2;
    const a = C0 * k;
    const m = veinAt(f, gx(i), gy(i));
    let rem;
    if (m > 0.05 && f.d[i] < f.vd) {
      veinHit = true;
      if (k > 0.5) cmax = Math.max(cmax, f.c[i]);
      rem = Math.min(a * (0.4 + 0.6 * f.c[i]), f.vd - f.d[i]);
      f.c[i] = r4(Math.max(0, f.c[i] - rem * 12));   // 금 간 켜를 깎아내면 다시 단단한 속이 나온다
    } else if (!host.chisel) {
      rem = 0;   // 무른 바위를 정으로 잘게 쪼아봐야 소용없다 → 곡괭이로
      softHost = true;
    } else {
      rem = Math.min(C1 / host.hard * k * 0.6 * (0.3 + 0.7 * f.c[i]), FACE.maxDig - f.d[i]);
    }
    if (rem <= 0) continue;
    f.d[i] = r4(f.d[i] + rem);
    removed += rem;
  }
  f.rem = veinLeft(f);
  const res = { type: 'hit', tool: 'chisel', node: n, x, y, removed: removed * CA / 0.0025, veinHit, hard: veinHit && cmax < 0.2, softHost: softHost && !veinHit };
  freeLumps(s, n, res);
  return finishIfDone(s, n, res);
}
// 원석 덩이를 다 떼어 내면 이 막장은 끝난다
function finishIfDone(s, n, res) {
  const f = n.face;
  if (f.lumps.some((L) => !L.t)) return res;
  res.done = true;
  s.nodes = s.nodes.filter((x) => x !== n);
  s.dig = null;
  s.stats.mined += 1;
  return res;
}

// 화면에 그릴 채굴 상태 (face는 그대로 읽기만)
export function digView(s) {
  const n = digNode(s);
  if (!n) return null;
  const f = n.face;
  return { id: n.id, type: n.type, face: f, cool: s.player.cool, left: f.v0 ? f.rem / f.v0 : 0, taken: f.taken, total: f.n };
}

// ---- 시간 흐름 ----
export function tick(s, dt) {
  s.player.cool = Math.max(0, s.player.cool - dt);
  if (s.dig && !digNode(s)) s.dig = null;
  return [];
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

// 오늘 밤 낼 살림값
export const livingCost = () => LIVING.rent + LIVING.oil;
// ---- 배 ----
// 기력을 쓴 만큼 배가 꺼진다
function spend(s, n) {
  s.stamina -= n;
  s.full = r4(Math.max(0, s.full - n * HUNGER.perStamina));
}
// 배가 고프면 연장 힘이 빠진다 (1 = 제 힘)
export const hungerK = (s) => (s.full >= HUNGER.weak ? 1 : HUNGER.weakMin + (1 - HUNGER.weakMin) * s.full / HUNGER.weak);
// 잘 때 배가 고프면 기력이 덜 찬다
export const restK = (s) => HUNGER.restMin + (1 - HUNGER.restMin) * Math.min(1, s.full / HUNGER.restFull);
// 집밥: 집에서 돈 내고 먹는다
export function eatHome(s) {
  const F = FOOD.home;
  if (s.full >= 100) return { ok: false, why: 'full' };
  if (s.money < F.price) return { ok: false, why: 'money' };
  s.money -= F.price;
  s.full = Math.min(100, s.full + F.full);
  return { ok: true, full: s.full };
}
// 주먹밥: 상점에서 사 두었다가 아무 데서나 꺼내 먹는다
export function buyRice(s) {
  if (s.rice >= HUNGER.carry) return { ok: false, why: 'carry' };
  if (s.money < FOOD.rice.price) return { ok: false, why: 'money' };
  s.money -= FOOD.rice.price;
  s.rice += 1;
  return { ok: true };
}
export function eatRice(s) {
  if (s.rice <= 0) return { ok: false, why: 'none' };
  if (s.full >= 100) return { ok: false, why: 'full' };
  s.rice -= 1;
  s.full = Math.min(100, s.full + FOOD.rice.full);
  return { ok: true, full: s.full };
}
// 자고 일어난다: 하루가 가고 살림값을 낸다. 끼니를 못 사면 굶어 기력이 덜 차고, 못 낸 방세·기름은 빚(하루 이자)
export function rest(s) {
  const r = { ok: true, day: s.day + 1, paid: 0, unpaid: 0, hungry: false, interest: 0, repaid: 0 };
  if (s.debt > 0) { r.interest = Math.ceil(s.debt * DEBT_RATE); s.debt += r.interest; }
  // 배가 고픈 채 자면 기력이 덜 차고, 밤새 배가 더 꺼진다
  r.rest = restK(s);
  r.hungry = r.rest < 1;
  for (const k of ['rent', 'oil']) {
    const pay = Math.min(s.money, LIVING[k]);
    s.money -= pay; r.paid += pay;
    r.unpaid += LIVING[k] - pay;
  }
  s.debt += r.unpaid;
  // 돈이 남으면 빚부터 갚는다
  r.repaid = Math.min(s.money, s.debt);
  s.money -= r.repaid; s.debt -= r.repaid;
  r.debt = s.debt;
  s.day += 1;
  s.stamina = Math.round(maxStamina(s) * r.rest);
  s.full = r4(Math.max(0, s.full - HUNGER.night));
  r.full = s.full;
  return r;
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
    // 상자 속 원석 덩이: 누가 대충 떼어 둔 것이라 잡석이 섞여 있다
    const B = addLump(s, item, 1 + Math.floor(rand(s) * 3), 0.55 + rand(s) * 0.35);
    items[item] = kg1((items[item] || 0) + B.w);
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
  if (oreKg(s, o.item) < o.n) return { ok: false, reason: `${ITEMS[o.item].name}이(가) 모자람` };
  takeOre(s, o.item, o.n);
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
// 덩이 하나를 판다: 값은 순도만큼(광물 kg × kg당 값), 잡석은 값이 없다
export function sell(s, id) {
  const L = s.ores.find((q) => q.id === id);
  if (!L) return { ok: false, reason: '팔 것이 없음' };
  const gain = lumpValue(L);
  s.ores = s.ores.filter((q) => q !== L);
  s.money += gain;
  s.stats.earned += gain;
  return { ok: true, gain };
}
// 한 종류(item) 또는 전부 판다
export function sellAll(s, item = null) {
  let gain = 0;
  for (const L of s.ores.filter((q) => !item || q.item === item)) gain += sell(s, L.id).gain;
  return { ok: gain > 0, gain };
}

export function afford(s, cost) {
  return Object.entries(cost).every(([k, v]) => (k === 'money' ? s.money : oreKg(s, k)) >= v);
}

function pay(s, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'money') s.money -= v;
    else takeOre(s, k, v);
  }
}

export const nextPick = (s) => PICKS[s.pick] || null;
export const nextBag = (s) => BAGS[s.bag] || null;

export function upgradePick(s) {
  const nx = nextPick(s);
  if (!nx) return { ok: false, reason: '최고 곡괭이' };
  if (s.level < (nx.need || 1)) return { ok: false, reason: `힘이 모자람 (숙련도 ${nx.need} 필요)` };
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
  if (!s || !s.player || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].includes(s.v)) throw new Error('지원하지 않는 저장');
  if (s.v < 11 && !s.inv) s.inv = {};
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
  if (s.v === 6) {
    // 7판: 묻힌 원석 덩이 대신 광맥 띠를 곡괭이·정으로 캔다
    for (const n of s.nodes) if (n.face && !n.face.vein) delete n.face;
    s.v = 7;
  }
  if (s.v === 7) {
    // 8판: 막장마다 모암이 있다 (옛 막장은 새로). 은·월광석은 없어졌다: 옛 값으로 쳐서 돈으로
    for (const n of s.nodes) if (n.face && !n.face.host) delete n.face;
    s.nodes = s.nodes.filter((n) => ORES[n.type]);
    for (const [k, v] of Object.entries({ silver: 130, moonstone: 950 })) if (s.inv[k]) { s.money += s.inv[k] * v; delete s.inv[k]; }
    s.orders = (s.orders || []).filter((o) => ITEMS[o.item]);
    s.v = 8;
  }
  if (s.v === 8) {
    // 9판: 원석이 광맥 속 덩이로 박혀 있다 (옛 막장은 새로)
    for (const n of s.nodes) if (n.face && !n.face.lumps) delete n.face;
    s.v = 9;
  }
  if (s.v === 9) {
    // 10판: 원석 덩이 무게가 제각각(w)
    for (const n of s.nodes) if (n.face && n.face.lumps && n.face.lumps.some((L) => L.w == null)) delete n.face;
    s.v = 10;
  }
  if (s.v === 10) {
    // 11판: 가방에 kg 합계 대신 원석 덩이(무게·순도)가 든다. 옛 원석은 2kg 이하 순수 덩이로, 잡석은 kg당 1로 쳐서 돈으로
    s.ores = [];
    for (const [k, v] of Object.entries(s.inv || {})) {
      if (k === 'stone' || !ITEMS[k]) { s.money += Math.round(v * (ITEMS[k] ? ITEMS[k].value : 0)); continue; }
      for (let left = kg1(v); left >= 0.1; left = kg1(left - 2)) addLump(s, k, Math.min(2, left), 1);
    }
    delete s.inv;
    s.v = 11;
  }
  if (s.v === 11) {
    // 12판: 날짜와 하루 살림값·빚
    s.day = 1; s.debt = 0;
    s.v = 12;
  }
  if (s.v === 12) {
    // 13판: 끼니값 대신 배 게이지
    s.full = HUNGER.start; s.rice = 0;
    s.v = 13;
  }
  s.dig = null;
  fillOrders(s);
  return s;
}
