// 의식주 — 광산 규칙 (순수: DOM·Three.js 없음)
import {
  ITEMS, ORES, HOSTS, PICKS, BAGS, FACE, DIG, SPEED, RUN, RUN_COST, REACH, RADIUS, NODE_RADIUS, CHECKPOINT, LIVING, FOOD, HUNGER, DEBT_RATE, START_MONEY, STONES, BLOCKS, QUARRY, SLED,
  xpNeed, levelBonus, depthScale, TREES, FOREST, AXES, TOOLS, SKILLS, skillNeed, skillBonus, HOUSE, SUPPLY,
  BEAT, KILN, SMITHY, METALS, metalKg, BELLOWS, SMELT, SMELT_HAND, FORGE, QUALITY, IRONBAR, RECIPES, CHARCOAL, CLOCK } from './data.mjs';
import { newSaw, sawPress, sawRelease, sawStep } from './rhythm.mjs';
import { VILLAGE, genFloor, hash, isWall, openDir, rng, oreTable } from './world.mjs';
import * as FO from './forest.mjs';
import * as HO from './house.mjs';
import * as HB from './herbs.mjs';
import { newCloth } from './cloth.mjs';
import { newWood } from './woodyard.mjs';
import { newCraft, craftProg, craftPress, craftRelease, craftRest, craftTick, craftQuality } from './craft.mjs';
import { coin, uncoin } from './book.mjs';
import { LZ, NL, layerT, layerG, fragKey, cellOf, fragState, layerAt, fragDepth, fragPoly, fragTough } from './frag.mjs';

export const SAVE_V = 23;   // 저장 판
export function createState(seed = 1) {
  const s = {
    v: SAVE_V,
    dig: null,
    seed: seed >>> 0,
    roll: 0,
    money: START_MONEY,
    day: 1,
    clock: CLOCK.start,   // 시각(시). 자정을 넘기면 24 + 시
    debt: 0,
    full: HUNGER.start,   // 배 부른 정도 0~100
    rice: 0,              // 들고 다니는 주먹밥
    beds: {},             // 채석 면마다 지금 뜨고 있는 자리 (석재 종류 → 면)
    sled: null,           // 썰매 짐: 돌 { kind:'stone', stone, size, w, value, x, z, held } | 통나무 { kind:'logs', logs, w, value, x, z, held } | 장작 { kind:'fire', fire, w, value, x, z, held }
    trees: FO.genForest(seed),   // 숲 나무 (마을 남문 밖)
    logs: [],             // 땅에 놓인 통나무 토막 { id, sp, len, dia, kg, split, x, z, rot }
    house: null,          // 내 집터·집 { stage, started, prog[], mats: { stone, logs[], thatch, clay }, done }
    store: [],            // 집 광(창고)에 둔 원석 덩이
    tools: { axe: 0, saw: false, adze: false, hoe: 0, sickle: 0 },   // axe = AXES 몇 번째(0 = 없음), hoe·sickle = 0 없음 · 1 거친 것 ~ 4 명품
    skills: { fell: { lv: 1, xp: 0 }, carp: { lv: 1, xp: 0 }, smith: { lv: 1, xp: 0 }, herb: { lv: 1, xp: 0 }, cook: { lv: 1, xp: 0 }, weave: { lv: 1, xp: 0 } },
    herbs: [],            // 숲과 풀밭에 난 산나물·버섯·뿌리 (herbs.mjs)
    basket: [],           // 다래끼에 든 것 [{ k 종류, g 무게, q 상태 0~1, d 딴 날 }]
    gather: null,         // 지금 뜯고 캐는 포기 (gather.mjs)
    kitchen: { pot: 0, hold: {}, on: null, made: {}, pack: [] },   // 부엌(cook.mjs): 길든 솥 pot, 양념·보리 hold, 하던 요리 on, 해 본 요리 made, 싸 둔 음식 pack
    buff: null,           // 오늘 먹은 솥 음식의 기운 { k 음식, fx, v, q }
    cloth: null,          // 길쌈·옷 (cloth.mjs): 모시밭 stand, 벤 모시 cut, 태모시 tae, 실 yarn, 베틀 loom, 베 bolt, 옷 wear, 입은 옷 worn, 하던 일 on
    cool: 0,              // 입은 모시옷 덕에 한낮 바깥에서 덜 드는 기력
    charcoal: 0,          // 숯(kg) — 숯 자루에 따로 든다
    kiln: null,           // 숯가마 { kg: 쌓은 장작, lit: 불 지핀 날 | null }
    wood: newWood(),      // 장작터 (woodyard.mjs): 부려 놓은 토막 logs, 톱질대에 얹은 것 cut, 켠 도막 bolts, 모탕에 세운 것 on, 장작더미 fire
    metal: {},            // 제련한 금속 덩이(kg, 은·금은 1g까지): iron·copper·tin·silver·gold
    goods: {},            // 만든 팔 물건 (RECIPES 열쇠 → 개수)
    work: null,           // 대장간 일: { kind:'smelt', stage, metal, out, T, v, prog, need, hot } | { kind:'forge', stage, key, seg, cells… } | 붓기 { kind:'cast' }·보석 갈기 { kind:'grind' } (craft.mjs)
    book: [],             // 돈 장부 (book.mjs): 날마다 갈래별로 들어오고 나간 돈
    stocks: {},           // 주인마다의 재고 선반 (stock.mjs): home = 가족
    family: null,         // 가족 살림 (family.mjs)
    life: null,           // 누나의 집 이야기 (life.mjs). 없으면 옛 이야기 story
    job: null,            // 고용 (job.mjs)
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
  s.herbs = HB.genHerbs(s.seed, s.trees); s.cloth = newCloth();
  goVillage(s, true);
  fillOrders(s);
  return s;
}

// 상태 안에 저장되는 난수 (저장·불러오기 뒤에도 같은 흐름)
export function rand(s) {
  return rng(hash(s.seed, 0x5eed, s.roll++))();
}

// 손수 잘 벼린 곡괭이(pickQ 1~3)는 힘이 조금 더 좋다
export const pickOf = (s) => { const P = PICKS[s.pick - 1]; return s.pickQ ? { ...P, name: `${QUALITY[s.pickQ].name} ${P.name}`, power: Math.round(P.power * QUALITY[s.pickQ].pw * 100) / 100 } : P; };
export const bagOf = (s) => BAGS[s.bag - 1];
// 무게는 0.1kg 단위
export const kg1 = (x) => Math.round(x * 10) / 10;
export const bagCount = (s) => kg1(s.ores.reduce((a, L) => a + L.w, 0) + (s.job ? s.job.load.reduce((a, L) => a + L.w, 0) : 0));      // 광산의 광석을 지고 있으면 그것까지
export const bagSpace = (s) => kg1(bagOf(s).size - bagCount(s));
export const maxStamina = (s) => levelBonus(s.level).stamina;

// ---- 가방 속 원석 덩이: 덩이마다 무게와 순도. 값·의뢰·재료는 순도만큼(광물 kg)만 친다 ----
export const pure = (L) => L.w * L.p;
export const oreKg = (s, item) => kg1(s.ores.reduce((a, L) => a + (L.item === item ? pure(L) : 0), 0));
export const lumpValue = (L) => Math.round(pure(L) * ITEMS[L.item].value);
// 덩이는 쪼개지 않고 통째로 넣는다 (가방이 넘치면 더 캐지 못한다)
export function addLump(s, item, w, p) {
  const L = { id: s.nextId++, item, w: kg1(Math.max(0.1, w)), p: Math.round(Math.max(0.05, Math.min(1, p)) * 1e4) / 1e4 };
  (s.job && s.job.in && s.where === 'mine' ? s.job.load : s.ores).push(L);      // 고용되어 캔 것은 광산 것이다 (job.mjs)
  return L;
}
// 광물 kg만큼 덩이에서 떼어 쓴다: 순도 높은 덩이부터, 마지막 덩이는 쓴 만큼 줄어든다
export function takeOre(s, item, kg) {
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

/** 들머리에서 걸어서 가장 먼, 벽으로 둘러싸인 빈칸 */
export function deadEnd(map, from, avoid = []) {
  const { w, h } = map, D = new Int32Array(w * h).fill(-1), Q = [Math.floor(from.z) * w + Math.floor(from.x)]; D[Q[0]] = 0; let best = null, bs = -1;
  for (let i = 0; i < Q.length; i++) {
    const c = Q[i], x = c % w, z = (c / w) | 0; let walls = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const nx = x + dx, nz = z + dz, wall = isWall(map, nx, nz); if (wall) { walls++; continue; } if (dx && dz) continue; const n = nz * w + nx; if (D[n] < 0) { D[n] = D[c] + 1; Q.push(n); } }
    const near = avoid.some((o) => Math.hypot(o.x - x - 0.5, o.z - z - 0.5) < 1.6), k = D[c] + walls * 1.5; if (!near && walls >= 3 && k > bs) { bs = k; best = { x: x + 0.5, z: z + 0.5 }; }
  }
  return best;
}
export function enterFloor(s, floor) {
  s.dig = null;
  if (s.sled) s.sled.held = false;   // 썰매는 마을에 두고 내려간다
  const f = genFloor(hash(s.seed, s.visits++), floor);
  s.where = 'mine';
  s.floor = floor;
  s.deepest = Math.max(s.deepest, floor);
  s.map = f.map;
  s.stations = f.stations;
  s.nodes = f.nodes.map((n) => ({ ...n, id: s.nextId++, fl: floor }));
  if (floor === 8 && s.story && s.story.flags.seek && !s.story.flags.lamp) { const q = deadEnd(s.map, f.spawn, [...f.stations, ...s.nodes]); if (q) s.stations = [...s.stations, { type: 'relic', x: q.x, z: q.z, r: 0.35, name: '무너진 갱' }]; }
  const look = openDir(f.map, f.spawn.x, f.spawn.z);   // 트인 쪽을 보고 선다
  Object.assign(s.player, { x: f.spawn.x, z: f.spawn.z, face: Math.atan2(look[0], look[1]), cool: 0 });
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

// 얻어야 생기는 물건(베틀·쪽독): need = s.cloth에 그것이 있나
const standsHere = (s, o) => !o.need || !!(s.cloth && s.cloth[o.need]);
function solids(s) {
  const out = s.nodes.map((n) => ({ x: n.x, z: n.z, r: NODE_RADIUS }));
  for (const st of s.stations) if (st.r && !st.open && standsHere(s, st)) out.push(st);
  if (s.where === 'village') {
    for (const q of VILLAGE.props) if (standsHere(s, q)) out.push(q);
    for (const h of s.herbs || []) if (h.k === 'pyogo') for (const d of [-0.3, 0, 0.3]) out.push({ x: h.x + Math.cos(h.ry) * d, z: h.z + Math.sin(h.ry) * d, r: 0.12 });      // 버섯 난 통나무
    for (const t of s.trees || []) out.push({ x: t.x, z: t.z, r: t.dia / 2 + (t.st === 'up' || t.st === 'fall' ? 0.08 : 0.02) });      // 그루터기도 막는다. 누운 줄기는 넘어 다닌다
    // 세운 기둥
    if (s.house && s.house.stage >= 4) for (const p of HO.postSpots()) out.push({ x: p.x, z: p.z, r: 0.14 });
  }
  return out;
}
// 다 지은 집: 벽 안으로는 못 들어간다
const inHouse = (s, x, z, rad) => s.where === 'village' && s.house && s.house.done &&
  Math.abs(x - HOUSE.x) < HOUSE.w / 2 + rad && Math.abs(z - HOUSE.z) < HOUSE.d / 2 + rad;

export function blockedFor(s, x, z, rad) {
  if (hitsWall(s.map, x, z, rad)) return true;
  if (inHouse(s, x, z, rad)) return true;
  // 건물은 네모(hw×hd), 나머지는 둥글다
  return solids(s).some((o) => (o.hw
    ? Math.max(0, Math.abs(o.x - x) - o.hw) ** 2 + Math.max(0, Math.abs(o.z - z) - o.hd) ** 2 < rad * rad
    : (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + rad) ** 2));
}

export const blocked = (s, x, z) => blockedFor(s, x, z, RADIUS);

// 벽·덩이에 미끄러지며 옮긴다
function slide(s, body, mx, mz, rad) {
  let moved = false;
  if (blockedFor(s, body.x, body.z, rad) && !hitsWall(s.map, body.x + mx, body.z + mz, rad)) { body.x += mx; body.z += mz; return true; }   // 어쩌다 물건에 끼었으면 빠져나온다
  if (!blockedFor(s, body.x + mx, body.z, rad)) { body.x += mx; moved = true; }
  if (!blockedFor(s, body.x, body.z + mz, rad)) { body.z += mz; moved = true; }
  return moved;
}

export function move(s, dx, dz, dt, run = false) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const p = s.player;
  const sl = hauling(s) ? s.sled : null;
  const fast = run && !sl && s.stamina > 5 && s.full > 0;   // 달리기: 짐을 끌거나 지치고 굶었으면 못 뛴다
  let step = Math.min((fast ? RUN : SPEED) * dt, 0.3);
  if (sl) {
    // 썰매를 끌면 무게만큼 느려지고 1m마다 기력이 든다. 기력이 모자라면 꿈쩍도 안 한다
    step *= sledSpeedK(s);
    if (s.stamina < sl.w * SLED.perKgM * step) { s.player.stuck = 1; return false; }
  }
  s.player.stuck = 0;
  const mx = (dx / len) * step, mz = (dz / len) * step;
  p.face = Math.atan2(mx, mz);
  const x0 = p.x, z0 = p.z;
  const moved = slide(s, p, mx, mz, RADIUS);
  if (fast && moved) spend(s, RUN_COST * step);
  if (sl && moved) {
    spend(s, sl.w * SLED.perKgM * Math.hypot(p.x - x0, p.z - z0));
    // 썰매는 밧줄 길이만큼 뒤에서 따라온다
    const ddx = sl.x - p.x, ddz = sl.z - p.z, d = Math.hypot(ddx, ddz);
    if (d > SLED.rope) { sl.x = r4(p.x + ddx / d * SLED.rope); sl.z = r4(p.z + ddz / d * SLED.rope); }
  }
  return moved;
}

// ---- 썰매 ----
export const haulCap = (s) => SLED.cap0 + (s.level - 1) * SLED.capLv;
export const hauling = (s) => !!(s.sled && s.sled.held && s.where === 'village');
// 썰매 끄는 빠르기 배율: 가벼우면 0.75, 혼자 끌 수 있는 한계면 0.12
export const sledSpeedK = (s) => (hauling(s) ? Math.max(0.12, 0.75 * (1 - 0.85 * s.sled.w / haulCap(s))) : 1);
// 썰매 밧줄을 잡거나 놓는다 (기력이 다하면 놓고 쉬었다 와서 다시 끈다)
export function grabSled(s) {
  const sl = s.sled;
  if (!sl || s.where !== 'village') return { ok: false, why: 'none' };
  if (sl.held) { sl.held = false; return { ok: true, held: false }; }
  if (Math.hypot(sl.x - s.player.x, sl.z - s.player.z) > SLED.grab) return { ok: false, why: 'far' };
  if (sl.w > haulCap(s)) return { ok: false, why: 'heavy' };
  sl.held = true;
  return { ok: true, held: true };
}
// 석재·목재 마당에 썰매째 끌고 와서 판다 (돌·통나무)
export function sellStone(s) {
  const sl = s.sled, st = s.stations.find((q) => q.type === 'mason');
  if (!sl || !st) return { ok: false, why: 'none' };
  if (Math.hypot(sl.x - st.x, sl.z - st.z) > st.r + SLED.rope + 1.2) return { ok: false, why: 'far' };
  coin(s, sl.value, 'stone');
  s.stats.earned += sl.value;
  if (sl.kind === 'logs') s.stats.logs = (s.stats.logs || 0) + sl.logs.length;
  else if (sl.kind === 'fire') s.stats.firesold = kg1((s.stats.firesold || 0) + sl.w);
  else s.stats.stones = (s.stats.stones || 0) + 1;
  s.sled = null;
  return { ok: true, gain: sl.value };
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
  if (ORES[n.type] && pickOf(s).tier < ORES[n.type].tier) return 'weak';
  if (s.stamina < DIG.strikeCost[1]) return 'tired';
  if (bagSpace(s) <= 0) return 'full';
  return null;
}

// ---- 채굴: 갱도 막장을 가로지르는 광맥을 곡괭이로 깨고(금), 정으로 깎아 원석을 얻는다 ----
// 막장 면은 FACE.w × FACE.h(m). 점(gw×gh)마다 판 깊이 d(m)·금 c(0~1)를 기억한다(화면에 칸으로 보이지 않음).
// 광맥은 면을 비스듬히 가로지르는 띠(veinAt)로, 겉면에서 안쪽 vd(m)까지 이어진다.
// 곡괭이: 넓게 깨진다. 암반은 파이고, 광맥은 금이 가며 조금 부서져 나간다(부서진 광맥은 잃는다).
// 정: 좁게 깎는다. 금 간 광맥일수록 잘 깎이고, 깎아낸 광맥이 쌓이면 원석 1kg이 나온다. 깎을수록 금은 줄어든다.
export const digNode = (s) => (!s.dig ? null : s.dig.bed ? bedNode(s, s.dig.bed) : s.nodes.find((n) => n.id === s.dig.id) || null);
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
  // 모암: 광석마다 나는 바위가 정해져 있다 (그 층의 바위와 같다)
  const host = o.host; rr();
  const N = FACE.gw * FACE.gh;
  const f = { vein, vd: r4(range(o.depth)), bumps, host, d: new Array(N).fill(0), c: new Array(N).fill(0), taken: 0 };
  f.v0 = veinLeft(f);
  const ds = depthScale(Math.max(0, (n.fl ?? o.floor) - o.floor));
  f.hm = r4(ds.hard);
  { const w = range(o.yield) * ds.yield * (n.big ? 1.4 : 1); f.n = w < 1.5 ? Math.max(0.2, kg1(w)) : Math.round(w); }
  f.rem = f.v0;
  // 원석 덩이: 광맥 띠 속에 크기가 제각각(무게 w kg)으로 박혀 있다. 크기(반지름)는 무게의 세제곱근에 비례.
  // 모두 바위 속(겉에서 3cm 이상)에 묻혀 있어 깨 들어가야 보인다. 보석·석영은 작은 결정이 많다
  const r1kg = Math.max(0.03, Math.min(0.045, vein.hw * 0.6)), avg = o.lump || (o.glow ? 0.35 : 1);
  const ws = [];
  let sum = 0;
  while (sum < f.n - 0.05) { const w = kg1(Math.min(f.n - sum, Math.max(0.1, avg * Math.exp((rr() - 0.5) * 1.8)))); ws.push(w); sum += w; }
  f.n = kg1(sum);
  f.lumps = ws.map((w, i) => {
    const r = r4(r1kg * Math.cbrt(w)), x = 0.2 + ((i + 0.5 + (rr() - 0.5) * 0.5) / ws.length) * (FACE.w - 0.4);
    return { x: r4(x), y: r4(veinCy(vein, x) + (rr() - 0.5) * vein.hw * 0.6), z: r4(r + 0.03 + rr() * Math.max(0, Math.min(f.vd, 0.17) - r - 0.03)), r, w, w0: w, t: 0 };
  });
  return f;
}
const veinCy = (v, x) => v.y0 + v.slope * (x - FACE.w / 2) + v.amp * Math.sin(v.freq * x + v.ph);
// 원석 덩이가 드러난 정도(0~1): 둘레를 덩이 한가운데 깊이까지 깎아 내면 1
export function lumpExposure(f, L) {
  const R = L.r + 0.025, top = L.z - L.r;
  let sum = 0, cnt = 0;
  if (f.fr) {
    // 조각 막장: 켜가 떨어진 깊이를 촘촘히 본다
    for (let yy = L.y - R; yy <= L.y + R; yy += 0.01) for (let xx = L.x - R; xx <= L.x + R; xx += 0.01) {
      if (Math.hypot(xx - L.x, yy - L.y) > R) continue;
      sum += Math.max(0, Math.min(1, (fragDepth(f, xx, yy) - top) / L.r));
      cnt++;
    }
    return cnt ? sum / cnt : 0;
  }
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
const veinHard = (o, f) => Math.pow(o.hard * (o.bond || 1) * (f.hm || 1), 1.6);
const FREE_AT = 0.75;   // 이만큼 드러나면 덩이가 빠져나온다
const CHISEL = 0.026;   // 정 한 번에 파이는 깊이(m) 계수
const PICK_DIG = 0.16;   // 곡괭이 한 번에 광맥이 파이는 깊이 계수 (금 간 자리 한가운데 1~3cm)
const POP_AT = 0.4;      // 광석 덩이: 이만큼 드러나면 남은 켜가 깨지며 튀어나온다 (덩어리가 덩이 위로 떨어지거나 덩이를 치면 그 반쯤에서)
// 곡괭이 한 번: 둘레에 금이 쌓이고(금은 맞은 자리보다 넓게 번진다), 금 간 만큼 부스러기가 떨어진다.
// 금이 다 찬 자리들은 한 덩어리로 떨어져 나간다: 처음엔 작은 조각, 둘레에 금이 번져 갈수록 큰 덩어리.
// (현실: 되풀이 타격에 미세 균열이 자라고 이어져(coalescence) 큰 균열이 되며 조각이 떨어진다)
const FRAG = 6;   // 곡괭이 한 번에 조각에 가는 금 계수
const bite = (pk, arm) => Math.pow(pk.power, 0.55) * arm;      // 곡괭이와 팔 힘이 금으로 바뀌는 만큼
const oreHard = (o, f) => Math.pow(o.hard * (o.bond || 1) * (f.hm || 1), 1.1);
const SLAB = 0.5;  // 곡괭이가 박힌 조각이 떨어질 때 같이 무너지는 둘레 조각의 금
// 곡괭이 한 번(광석 막장): 맞은 자리 둘레 드러난 조각마다 금이 가고(가까울수록 많이), 곡괭이가 박힌 바로 그 조각이 다 갈라지면
// 금이 이어진 둘레까지 한꺼번에 무너진다. 그 전에는 다 갈라진 조각도 이웃에 물려 버틴다 → 쿵·쿵(금이 번진다)·와르르
// (현실: 되풀이 타격에 금이 자라다가 서로 이어지는 순간 한 판이 떨어진다). 떨어진 자리는 켜 두께만큼 패이고, 그 밑 켜에도 금이 미리 번져 있다.
function oreBlow(f, o, x, y, power, R, sw, pk, arm, chunks) {
  const fr = fragState(f);
  const hv = oreHard(o, f), hh = Math.max(HOSTS[f.host].hard, hv * 0.6);      // 단단한 광맥 둘레는 바위도 같이 굳어 있다 (현실: 석영이 스며든 규화대)
  const kD = FRAG * sw * bite(pk, arm);
  let cracked = 0, veinHit = false, removed = 0;
  // 맞은 둘레에서 드러난 조각들과 맞은 곳까지 가장 가까운 거리
  const hit = new Map(), st = 0.006;
  for (let yy = y - R; yy <= y + R; yy += st) for (let xx = x - R; xx <= x + R; xx += st) {
    if (xx < 0 || yy < 0 || xx > FACE.w || yy > FACE.h) continue;
    const dd = Math.hypot(xx - x, yy - y);
    if (dd > R) continue;
    const k = layerAt(f, xx, yy);
    if (k >= NL) continue;
    const c = cellOf(fr.s, xx, yy, k), key = fragKey(k, c.i, c.j);
    const h = hit.get(key);
    if (!h) hit.set(key, { k, i: c.i, j: c.j, dd });
    else if (dd < h.dd) h.dd = dd;
  }
  const fall = [], seen = []; let mid = null;
  for (const [key, h] of hit) {
    const { cx, cy } = fragPoly(fr.s, h.k, h.i, h.j);
    const vein = veinAt(f, cx, cy) > 0.05 && LZ[h.k] < f.vd;
    if (vein && h.dd < R * 0.6) veinHit = true;
    const kk = (1 - (h.dd / R) ** 2) ** 1.5, size = Math.pow(layerG(h.k) / layerG(0), 0.8);
    const d0 = fr.dmg[key] || 0;
    const d1 = Math.min(1, d0 + kD * kk / (vein ? hv : hh) / size / fragTough(fr.s, h.k, h.i, h.j));
    fr.dmg[key] = r4(d1);
    if (d1 > d0 + 0.02) cracked++;
    const q = { ...h, key, cx, cy, vein, d1 }; seen.push(q); if (!mid || h.dd < mid.dd) mid = q;
  }
  if (mid && mid.d1 >= 1) for (const q of seen) if (q === mid || q.d1 >= SLAB) fall.push(q);
  // 다 갈라진 조각이 떨어진다: 그 위에 남은 얇은 켜 조각도 같이, 밑 켜 조각엔 금이 번진다
  let box = null;
  for (const c of fall) {
    if (fr.gone[c.key]) continue;
    fr.gone[c.key] = 1;
    delete fr.dmg[c.key];
    const P = fragPoly(fr.s, c.k, c.i, c.j);
    const xs = P.poly.map((p) => p[0]), ys = P.poly.map((p) => p[1]);
    const b = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    box = box ? [Math.min(box[0], b[0]), Math.max(box[1], b[1]), Math.min(box[2], b[2]), Math.max(box[3], b[3])] : b;
    let area = 0;
    for (let yy = b[2]; yy <= b[3]; yy += st) for (let xx = b[0]; xx <= b[1]; xx += st) {
      const q = cellOf(fr.s, xx, yy, c.k);
      if (q.i !== c.i || q.j !== c.j) continue;
      area++;
      for (let j = 0; j < c.k; j++) { const u = cellOf(fr.s, xx, yy, j); fr.gone[fragKey(j, u.i, u.j)] = 1; }
      if (c.k + 1 < NL) { const u = cellOf(fr.s, xx, yy, c.k + 1), kb = fragKey(c.k + 1, u.i, u.j); fr.dmg[kb] = Math.max(fr.dmg[kb] || 0, 0.3); }
    }
    removed += area * st * st * layerT(c.k);
    chunks.push({ k: c.k, i: c.i, j: c.j, x: r4(P.cx), y: r4(P.cy), poly: P.poly.map((p) => [r4(p[0]), r4(p[1])]), r: r4(Math.sqrt(area * st * st / Math.PI)), t: layerT(c.k), vein: c.vein });
  }
  // 상태 점(d·c)도 맞춘다: 덩이 드러남·남은 광맥·화면 둘레가 쓴다
  const b = box || [x - R, x + R, y - R, y + R];
  for (let i = 0; i < f.d.length; i++) {
    const px = gx(i), py = gy(i);
    if (px < Math.min(b[0], x - R) - CW || px > Math.max(b[1], x + R) + CW || py < Math.min(b[2], y - R) - CHh || py > Math.max(b[3], y + R) + CHh) continue;
    f.d[i] = r4(fragDepth(f, px, py));
    const k = layerAt(f, px, py), c = k < NL ? cellOf(fr.s, px, py, k) : null;
    f.c[i] = c ? fr.dmg[fragKey(k, c.i, c.j)] || 0 : 0;
  }
  return { removed, cracked, veinHit, loose: mid ? mid.d1 : 1 };
}
// 예전 저장(조각이 없던 광석 막장): 판 깊이만큼 위 켜 조각은 떨어진 것으로 본다
function fragFromDepth(f) {
  if (f.fr) return;
  const fr = fragState(f);
  if (!f.d.some((v) => v > 0)) return;
  for (let yy = 0.005; yy < FACE.h; yy += 0.01) for (let xx = 0.005; xx < FACE.w; xx += 0.01) {
    const d = f.d[cellAt(xx, yy)];
    for (let k = 0; k < NL && LZ[k + 1] <= d + 0.003; k++) { const c = cellOf(fr.s, xx, yy, k); fr.gone[fragKey(k, c.i, c.j)] = 1; }
  }
}
// 다 드러난 덩이(또는 곡괭이로 떼어낸 덩이 pried)를 가방에 넣는다
function freeLumps(s, n, res, pried = []) {
  const f = n.face, o = ORES[n.type];
  const nearlyGone = f.rem < f.v0 * 0.06;   // 광맥이 거의 다 깎였으면 남은 덩이도 빠진다
  const freed = [];
  res.lumps = [];
  f.lumps.forEach((L, i) => {
    if (L.t) return;
    const ex = lumpExposure(f, L);
    if (!(nearlyGone || ex >= FREE_AT || pried.includes(i))) return;
    L.t = 1; L.at = f.taken + freed.length * 0.001 + 0.0001; freed.push(i);
    // 광석 덩이 순도는 처음부터 정해져 있다 (안쪽 깊이 묻힌 덩이일수록 높다). 보석은 순도 없음(1)
    const B = addLump(s, o.item, L.w, lumpGrade(o, L));
    L.p = B.p;
    res.lumps.push({ i, id: B.id, w: B.w, p: B.p, pried: pried.includes(i) });
  });
  res.freed = freed;
  res.ore = 0; res.item = o.item; res.value = 0; res.waste = 0;
  if (!freed.length) return;
  const w = kg1(freed.reduce((a, i) => a + f.lumps[i].w, 0));
  f.taken = kg1(f.taken + w);
  res.ore = w;
  res.value = res.lumps.reduce((a, b) => a + (b.value = Math.round(b.w * b.p * ITEMS[o.item].value)), 0);
  f.got = (f.got || 0) + res.value;
  res.levelUp = gainXp(s, Math.ceil(o.xp * 0.45 * w));
}
// 광석 덩이 순도(광물 비율, 나머지는 잡석): 겉 가까이는 낮고 안쪽 깊이(z) 묻힐수록 높다, 덩이마다 조금씩 다르다
// (현실: 겉 쪽은 풍화로 광물이 빠져나가고 그 아래 부화대가 가장 높다 — 막장 몇 cm 안에서 그렇게 갈리는 건 게임 편의)
export const GRADE = [0.3, 0.6, 0.3];
export function lumpGrade(o, L) {
  if (o.glow) return 1;
  const h = ((Math.sin(L.x * 127.1 + L.y * 311.7 + L.w * 74.7) * 43758.5453) % 1 + 1) % 1;
  return Math.round(Math.min(0.97, GRADE[0] + GRADE[1] * Math.min(1, L.z / 0.17) + (h - 0.5) * GRADE[2]) * 100) / 100 || 0.15;
}
// (x, y) 둘레 R을 곡괭이로 치면 드러나는 보석 결정을 깰 정도(0~1): 결정 3cm 앞부터 차오른다. 광석은 곡괭이로 캐도 그만이라 0
export function pickRisk(f, x, y, R, glow) {
  if (!glow) return 0;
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
    risk = Math.max(risk, clamp01(1 - (top - (cnt ? sum / cnt : 0)) / 0.03));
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
  if (!ORES[n.type].glow) fragFromDepth(n.face);   // 광석 막장은 켜·조각으로 깨진다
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

// 곡괭이 힘(0~1) → 바위에 실리는 일: 잘 먹히는 구간(sweet, 숙련도 따라 70~80% → 60~90%)에서 제일 크고, 끝까지 치켜들면 오히려 준다
// (게임 규칙: 한 번 치는 데 드는 시간·기력까지 따지면 그 구간이 가장 낫게 맞췄다)
export function pickWork(power, sweet = DIG.sweet0) {
  const [a, b] = sweet, p = Math.max(0, Math.min(1, power));
  if (p < a) return 0.35 + 0.45 * (p / a) ** 2;
  if (p <= b) return 1.15 + 0.2 * (p - a) / (b - a);
  return 1.35 - 0.6 * (p - b) / Math.max(0.05, 1 - b);
}
export const inSweet = (power, sweet = DIG.sweet0) => power >= sweet[0] && power <= sweet[1];
// 곡괭이로 (x, y) 자리를 power(0~1) 힘으로 내려친다: 암반은 파이고 광맥은 금이 간다. run = 잘 먹히는 힘으로 쉬지 않고 이어 친 가락(조금 더 먹힌다)
export function digStrike(s, x, y, power, run = 0) {
  if (s.dig && s.dig.bed) return quarryStrike(s, x, y, power, run);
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
  const lb = levelBonus(s.level), pk = pickOf(s), arm = lb.arm * hungerK(s), sw = 0.085 * pickWork(power, lb.sweet) * runK(run);
  const D0 = 0.85 * sw * Math.pow(pk.power, 0.9) * arm / veinHard(o, f);
  const P0 = PICK_DIG * sw * Math.pow(pk.power, 0.7) * arm / Math.pow(o.hard * (o.bond || 1) * (f.hm || 1), 1.2);
  const DH = sw * Math.pow(pk.power, 0.6) * Math.sqrt(arm) / HOSTS[f.host].hard;
  let removed = 0, cracked = 0, veinHit = false, loose = 0;
  const chunks = [];
  if (!o.glow) ({ removed, cracked, veinHit, loose } = oreBlow(f, o, x, y, power, R, sw, pk, arm, chunks));
  else for (let i = 0; i < f.d.length; i++) {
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
  f.rem = veinLeft(f); if (o.glow) loose = f.c[cellAt(x, y)] || 0;
  // loose = 곡괭이가 박힌 자리가 얼마나 들떴나(0 멀쩡 ~ 1 떨어짐): 화면·소리가 쓴다
  const res = { type: 'hit', tool: 'pick', node: n, x, y, power, run, loose: r4(loose), sweet: inSweet(power, lb.sweet), removed: removed * CA / 0.0025, veinHit, cracked, chunks, shattered: [], pry: [] };
  // 보석·석영 결정: 드러난 결정을 곡괭이로 치면 깨져 일부가 가루가 된다 (금속 광석은 깨져도 그만)
  if (o.glow) f.lumps.forEach((L, i) => {
    if (L.t || Math.hypot(L.x - x, L.y - y) > R + L.r || lumpExposure(f, L) < 0.05) return;
    const lost = kg1(Math.max(0.1, L.w * (0.35 + 0.4 * power) * (1 - 0.6 * lb.ctrl)));   // 숙련될수록 닿아도 덜 깨뜨린다
    L.w = kg1(L.w - lost);
    if (L.w < 0.1) { L.w = 0; L.t = 2; }
    res.shattered.push({ i, lost: kg1(lost + Math.min(0, L.w)), gone: L.t === 2 });
  });
  // 광석 덩이: 덮은 암반이 덩어리째 떨어져 덩이가 드러나면, 남은 켜가 깨지며 덩이가 튀어나온다
  const pried = [];
  if (!o.glow) f.lumps.forEach((L, i) => {
    if (L.t) return;
    const under = chunks.some((c) => Math.hypot(c.x - L.x, c.y - L.y) < c.r + L.r);
    const hit = Math.hypot(L.x - x, L.y - y) < L.r + R * 0.6;
    if (!under && !hit) return;
    // 덩이를 붙든 바위에도 금이 쌓인다: 다 차야 깨진다 (겉에 비어져 나온 덩이도 몇 번은 쳐야)
    const dd = Math.hypot(L.x - x, L.y - y), kk = Math.max(under ? 0.5 : 0, 1 - dd / (L.r + R));
    L.dmg = r4(Math.min(1, (L.dmg || 0) + FRAG * sw * bite(pk, arm) * kk / oreHard(o, f)));
    const ex = lumpExposure(f, L);
    if (L.dmg >= 1 && (ex >= POP_AT || (ex >= POP_AT * 0.55 && under))) pried.push(i);
  });
  freeLumps(s, n, res, pried);
  return finishIfDone(s, n, res);
}

// 정을 (x, y)에 대고 망치로 한 번 친다: 금 간 광맥이 깎여 나오고, 쌓이면 원석 1kg
export function digChisel(s, x, y) {
  if (s.dig && s.dig.bed) return quarryChisel(s, x, y);
  const no = readyToHit(s, DIG.chiselCost);
  if (no) return no;
  const n = digNode(s), f = n.face, o = ORES[n.type];
  if (!o.glow) return { type: 'nochisel', node: n };   // 광석은 곡괭이로만 캔다
  const lb = levelBonus(s.level);
  s.player.cool = lb.chiselCool;
  spend(s, DIG.chiselCost);
  s.stats.swings += 1;
  const R = 0.07;
  // 정 한 번에 몇 mm씩: 금 간 자리라야 깎인다
  // 정은 날 끝에 힘이 모여 단단한 광맥일수록 곡괭이보다 낫다 (단단함에 덜 휘둘림)
  const C1 = CHISEL * lb.chisel * hungerK(s), C0 = C1 / Math.pow(o.hard * (o.bond || 1) * (f.hm || 1), 0.9), host = HOSTS[f.host];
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
      rem = Math.min(a * (lb.edge + (1 - lb.edge) * f.c[i]), f.vd - f.d[i]);
      f.c[i] = r4(Math.max(0, f.c[i] - rem * 12));   // 금 간 켜를 깎아내면 다시 단단한 속이 나온다
    } else if (!host.chisel) {
      rem = 0;   // 무른 바위를 정으로 잘게 쪼아봐야 소용없다 → 곡괭이로
      softHost = true;
    } else {
      rem = Math.min(C1 / host.hard * k * 0.6 * (lb.edge + (1 - lb.edge) * f.c[i]), FACE.maxDig - f.d[i]);
    }
    if (rem <= 0) continue;
    f.d[i] = r4(f.d[i] + rem);
    removed += rem;
  }
  f.rem = veinLeft(f);
  const res = { type: 'hit', tool: 'chisel', node: n, x, y, removed: removed * CA / 0.0025, veinHit, hard: veinHit && cmax < 0.2 && lb.edge < 0.8, softHost: softHost && !veinHit };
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

// ---- 채석: 돌 덩어리 뜨기 ----
// 채석 면 하나 = 마을 밖 벼랑의 한 자리. 덩어리 크기를 골라 시작하면 면에 덩어리 테두리(먹줄)가 그어진다.
// 무른 돌: 곡괭이로 위·양옆 테두리 바깥에 홈을 판다 → 바닥 쐐기를 망치(정)로 고르게 박으면 떨어진다.
// 단단한 돌: 정으로 위·양옆 테두리를 따라 구멍을 뚫는다 → 구멍마다 쐐기를 고르게 박으면 쪼개진다.
// 테두리 안쪽(덩어리)을 곡괭이로 잘못 치면 그만큼 깨져 덩어리가 가벼워진다(값도 준다).
const bedNode = (s, key) => (s.beds && s.beds[key] ? { id: 9000 + Object.keys(STONES).indexOf(key), bed: key, stone: key, face: s.beds[key] } : null);
export const blockKg = (stone, size) => Math.round(STONES[stone].density * BLOCKS[size].w * BLOCKS[size].h * BLOCKS[size].d);
export function quarryFace(stone, size, seed) {
  const S0 = STONES[stone], B = BLOCKS[size], rr = rng(seed);
  const N = FACE.gw * FACE.gh;
  const x0 = r4(FACE.w / 2 - B.w / 2), x1 = r4(FACE.w / 2 + B.w / 2), y0 = QUARRY.top, y1 = r4(QUARRY.top + B.h);
  const bumps = Array.from({ length: 4 }, () => ({ x: r4(rr() * FACE.w), y: r4(rr() * FACE.h), a: r4((rr() - 0.5) * 0.05), r: r4(0.5 + rr() * 0.6) }));
  const q = { stone, size, x0, x1, y0, y1, need: r4(Math.min(0.4, B.d * 0.8)), phase: S0.soft ? 'cut' : 'drill', chips: 0, holes: [], wedges: [] };
  if (!S0.soft) {
    // 구멍 자리: 위 변과 양옆 변을 따라 고르게, 테두리 바로 바깥
    const o = 0.02, line = (ax, ay, bx, by) => { const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / QUARRY.holeGap)); for (let k = 0; k <= n; k++) q.holes.push({ x: r4(ax + (bx - ax) * k / n), y: r4(ay + (by - ay) * k / n), d: 0 }); };
    line(x0 - o, y0 - o, x1 + o, y0 - o);
    line(x0 - o, y0 - o + QUARRY.holeGap, x0 - o, y1);
    line(x1 + o, y0 - o + QUARRY.holeGap, x1 + o, y1);
  }
  // 새로 뜨는 면: 거의 평평한 채석 면 (광맥 없음)
  return { q, vein: { y0: -9, slope: 0, amp: 0, freq: 0, ph: 0, hw: 0.001, wa: 0, wf: 0, wp: 0 }, vd: 0, bumps, host: S0.host, d: new Array(N).fill(0), c: new Array(N).fill(0), lumps: [], taken: 0, n: 1, v0: 1, rem: 1, hm: 1 };
}
export function beginQuarry(s, key, size) {
  const st = s.stations.find((q) => q.type === 'bed' && q.key === key), S0 = STONES[key];
  if (!st || !S0 || !BLOCKS[size]) return { type: 'miss' };
  if (distTo(s, st) > st.r + 1.6) return { type: 'miss' };
  if (s.level < S0.need) return { type: 'skill', need: S0.need };
  if (s.sled) return { type: 'sled' };
  if (blockKg(key, size) > haulCap(s)) return { type: 'heavy', cap: haulCap(s) };
  if (s.stamina < DIG.strikeCost[1]) return { type: 'tired' };
  s.beds = s.beds || {};
  const f = s.beds[key];
  if (!f || f.q.size !== size) s.beds[key] = quarryFace(key, size, hash(s.seed, 4411, (s.stats.stones || 0) + 1, size));
  s.player.face = Math.atan2(st.x - s.player.x, st.z - s.player.z);
  s.dig = { bed: key };
  return { type: 'start', node: bedNode(s, key) };
}
const inBlock = (q, x, y, m = 0.025) => x > q.x0 + m && x < q.x1 - m && y > q.y0 + m && y < q.y1 - m;   // 테두리 2.5cm는 홈 여유
// 홈 자리: 위·양옆 테두리 바로 바깥 band 너비
function inBand(q, x, y) {
  const b = QUARRY.band;
  if (y >= q.y0 - b && y <= q.y0 && x >= q.x0 - b && x <= q.x1 + b) return 'top';
  if (y > q.y0 && y <= q.y1 && x >= q.x0 - b && x <= q.x0) return 'left';
  if (y > q.y0 && y <= q.y1 && x >= q.x1 && x <= q.x1 + b) return 'right';
  return null;
}
// 홈 파인 정도(0~1): 위·양옆 홈마다 평균 깊이 / 필요한 깊이, 가장 덜 파인 변
// 곡괭이로 (x, y)를 반지름 R로 치면 덩어리 안쪽(테두리 2.5cm 안)을 깰 정도(0~1): 조준 고리가 붉어진다
export function chipRisk(f, x, y, R) {
  const q = f.q;
  if (!q || q.phase !== 'cut') return 0;
  const m = 0.025, dx = Math.max(q.x0 + m - x, 0, x - (q.x1 - m)), dy = Math.max(q.y0 + m - y, 0, y - (q.y1 - m));
  return Math.max(0, Math.min(1, (R * 0.8 - Math.hypot(dx, dy)) / (R * 0.5)));
}
export function channelProgress(f) {
  const q = f.q, sum = { top: 0, left: 0, right: 0 }, cnt = { top: 0, left: 0, right: 0 };
  for (let i = 0; i < f.d.length; i++) { const e = inBand(q, gx(i), gy(i)); if (e) { sum[e] += Math.min(1, f.d[i] / q.need); cnt[e]++; } }
  const out = {};
  for (const e of ['top', 'left', 'right']) out[e] = cnt[e] ? r4(sum[e] / cnt[e]) : 1;
  out.min = Math.min(out.top, out.left, out.right);
  return out;
}
function setWedges(f) {
  const q = f.q;
  if (STONES[q.stone].soft) {
    const n = Math.max(2, Math.round((q.x1 - q.x0) / QUARRY.wedgeGap));
    q.wedges = Array.from({ length: n }, (_, k) => ({ x: r4(q.x0 + (q.x1 - q.x0) * (k + 0.5) / n), y: r4(q.y1 + 0.01), k: 0 }));
  } else q.wedges = q.holes.map((h) => ({ x: h.x, y: h.y, k: 0 }));
  q.phase = 'wedge';
}
function quarryStrike(s, x, y, power, run = 0) {
  power = Math.max(0.05, Math.min(1, power));
  const cost = DIG.strikeCost[0] + (DIG.strikeCost[1] - DIG.strikeCost[0]) * power;
  const n = digNode(s);
  if (s.player.cool > 0) return { type: 'cool' };
  if (s.stamina < cost) return { type: 'tired', node: n };
  const f = n.face, q = f.q, host = HOSTS[f.host], S0 = STONES[q.stone];
  s.player.cool = DIG.strikeCool;
  spend(s, cost);
  s.stats.swings += 1;
  const R = 0.09 + 0.1 * power;
  const lb = levelBonus(s.level), pk = pickOf(s), arm = lb.arm * hungerK(s), sw = 0.085 * pickWork(power, lb.sweet) * runK(run);
  const DH = sw * Math.pow(pk.power, 0.6) * Math.sqrt(arm) / host.hard;
  let removed = 0, chip = 0;
  for (let i = 0; i < f.d.length; i++) {
    const dd = Math.hypot(gx(i) - x, gy(i) - y);
    if (dd >= R) continue;
    const k = (1 - (dd / R) ** 2) ** 1.5;
    const rem = Math.min(DH * k, FACE.maxDig - f.d[i]);
    if (rem <= 0) continue;
    f.d[i] = r4(f.d[i] + rem);
    f.c[i] = r4(Math.min(1, f.c[i] + rem * 3));
    removed += rem;
    if (inBlock(q, gx(i), gy(i))) chip += rem * CA * S0.density;
  }
  const res = { type: 'hit', tool: 'pick', node: n, x, y, power, run, loose: q.need ? Math.min(1, (f.d[cellAt(x, y)] || 0) / q.need) : 0, sweet: inSweet(power, lb.sweet), removed: removed * CA / 0.0025, veinHit: false, quarry: true };
  chipBlock(s, q, chip, res);
  if (q.phase === 'cut') {
    res.progress = channelProgress(f);
    if (res.progress.min >= 0.92) { setWedges(f); res.phaseTo = 'wedge'; }
  }
  return res;
}
function chipBlock(s, q, kg, res) {
  if (kg <= 0) return;
  const full = blockKg(q.stone, q.size);
  const add = Math.min(kg, full * QUARRY.chipMax - q.chips);
  if (add <= 0) return;
  q.chips = r4(q.chips + add);
  res.chipped = Math.round(add);
}
function quarryChisel(s, x, y) {
  const n = digNode(s);
  if (s.player.cool > 0) return { type: 'cool' };
  if (s.stamina < DIG.chiselCost) return { type: 'tired', node: n };
  const f = n.face, q = f.q, host = HOSTS[f.host];
  s.player.cool = levelBonus(s.level).chiselCool;   // 숙련될수록 망치질이 빠르다 (보석 막장과 같게)
  spend(s, DIG.chiselCost);
  s.stats.swings += 1;
  const res = { type: 'hit', tool: 'chisel', node: n, x, y, removed: 0, veinHit: false, quarry: true };
  const near = (list) => { let b = null, bd = 0.03; for (const h of list) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; b = h; } } return b; };
  if (q.phase === 'drill') {
    // 구멍 뚫기: 정 끝이 구멍 자리에 닿아야 들어간다 (빗나가면 겉만 긁힌다)
    const h = near(q.holes);
    if (!h) { res.miss = true; return res; }
    const a = 0.0115 * levelBonus(s.level).chisel * hungerK(s) / host.hard;
    const before = h.d;
    h.d = r4(Math.min(QUARRY.holeDepth, h.d + a));
    res.removed = (h.d - before) * 8;
    res.hole = { x: h.x, y: h.y, k: h.d / QUARRY.holeDepth };
    const i = cellAt(h.x, h.y);
    f.d[i] = r4(Math.max(f.d[i], h.d * 0.3));
    if (q.holes.every((o) => o.d >= QUARRY.holeDepth)) { setWedges(f); res.phaseTo = 'wedge'; }
    return res;
  }
  if (q.phase === 'wedge') {
    // 쐐기 박기: 한 쐐기만 깊이 박히지 않는다 — 고르게 돌아가며 두드린다
    const w = near(q.wedges);
    if (!w) { res.miss = true; return res; }
    const lo = Math.min(...q.wedges.map((o) => o.k));
    const lim = Math.min(1, lo + QUARRY.wedgeLead);
    const a = 0.3 * levelBonus(s.level).chisel / 0.75 * hungerK(s) / Math.sqrt(host.hard);
    if (w.k >= lim - 1e-6) { res.tight = true; res.wedge = { x: w.x, y: w.y, k: w.k }; return res; }
    w.k = r4(Math.min(lim, w.k + a));
    res.wedge = { x: w.x, y: w.y, k: w.k };
    res.removed = 0.03;
    if (q.wedges.every((o) => o.k >= 1)) splitBlock(s, n, res);
    return res;
  }
  // 홈 파기 단계에 정: 무른 돌을 잘게 쪼아봐야 소용없다
  res.softHost = true;
  return res;
}
// 덩어리가 떨어져 썰매에 실린다
function splitBlock(s, n, res) {
  const q = n.face.q, S0 = STONES[q.stone];
  const w = Math.max(1, Math.round(blockKg(q.stone, q.size) - q.chips));
  const value = Math.round(w * S0.value);
  const st = s.stations.find((o) => o.type === 'bed' && o.key === q.stone);
  s.sled = { kind: 'stone', stone: q.stone, size: q.size, w, value, x: r4(s.player.x - 0.6), z: r4(s.player.z + 0.6), held: true };
  if (st) { s.sled.x = r4(st.x - st.r - 1.6); s.sled.z = st.z; }
  res.split = { w, value, stone: q.stone, chips: Math.round(q.chips) };
  res.levelUp = gainXp(s, Math.ceil(w * S0.xp));
  res.done = true;
  q.phase = 'done';
  delete s.beds[q.stone];
  s.dig = null;
}

// 화면에 그릴 채굴 상태 (face는 그대로 읽기만)
export function digView(s) {
  const n = digNode(s);
  if (!n) return null;
  const f = n.face;
  if (n.bed) return { id: n.id, type: null, quarry: true, stone: n.stone, face: f, cool: s.player.cool, left: 1, taken: 0, total: 1 };
  return { id: n.id, type: n.type, face: f, cool: s.player.cool, left: f.v0 ? f.rem / f.v0 : 0, taken: f.taken, total: f.n };
}

// ---- 시간 흐름 ----
export function tick(s, dt) {
  s.player.cool = Math.max(0, s.player.cool - dt);
  if (s.dig && !digNode(s)) s.dig = null;
  const ev = [];
  // 넘어가는 나무: 땅에 닿는 순간 그 길에 서 있으면 맞는다
  for (const t of s.trees || []) {
    if (t.st !== 'fall') continue;
    t.ft = r4(t.ft + dt);
    if (t.ft < FOREST.fallT) continue;
    t.st = 'down';
    delete t.ft;
    t.next = 0; t.prog = 0; t.limb = 0;
    const hit = s.where === 'village' && FO.inFallPath(t, s.player.x, s.player.z);
    if (hit) {
      s.stamina = Math.max(0, s.stamina - FOREST.hit);
      // 옆으로 밀려 넘어진다
      const ux = Math.cos(t.dir), uz = Math.sin(t.dir), vx = s.player.x - t.x, vz = s.player.z - t.z;
      const side = Math.sign(vx * uz - vz * ux) || 1;
      slide(s, s.player, uz * side * 0.9, -ux * side * 0.9, RADIUS);
    }
    ev.push({ type: 'treeDown', id: t.id, hit, clean: t.clean });
  }
  workTick(s, dt, ev);
  return ev;
}

// ---- 장소에서 하는 일 ----
export function nearStation(s, face = null) {
  let best = null, bd = Infinity;
  for (const st of s.stations) {
    if ((st.type === 'chest' && st.opened) || !standsHere(s, st)) continue;
    const D = distTo(s, st), d = D - st.r;
    if (d >= 1.3) continue;
    let w = d;
    if (face != null && D > 0.35) {
      const c = ((st.x - s.player.x) * Math.sin(face) + (st.z - s.player.z) * Math.cos(face)) / D;
      if (c < -0.2 && d > 0.25) continue;
      w = d - c * 0.7;
    }
    if (w < bd) { best = st; bd = w; }
  }
  return best;
}

// 오늘 밤 낼 살림값
export const livingCost = (s) => (s && s.house && s.house.done ? 0 : LIVING.rent) + LIVING.oil;
// ---- 배 ----
// 기력을 쓴 만큼 배가 꺼진다
export function spend(s, n) {
  n *= 1 - mealK(s, 'light') - (s.where === 'mine' ? mealK(s, 'breath') : s.clock >= 8 && s.clock < 19 ? s.cool || 0 : 0);
  s.stamina -= n;
  s.full = r4(Math.max(0, s.full - n * HUNGER.perStamina * (1 - mealK(s, 'slow'))));
}
// 오늘 먹은 솥 음식의 기운 (cook.mjs의 eatDish가 s.buff에 적고, 자고 나면 사라진다)
export const mealK = (s, fx) => (s.buff && s.buff.fx === fx ? s.buff.v : 0);
// 배가 고프면 연장 힘이 빠진다 (1 = 제 힘)
export const hungerK = (s) => (s.full >= HUNGER.weak ? 1 : HUNGER.weakMin + (1 - HUNGER.weakMin) * s.full / HUNGER.weak) * (1 + mealK(s, 'arm'));
// 잘 때 배가 고프면 기력이 덜 찬다
export const restK = (s) => HUNGER.restMin + (1 - HUNGER.restMin) * Math.min(1, s.full / HUNGER.restFull);
// 집밥: 집에서 돈 내고 먹는다
export const homeMeal = (s) => (s.house && s.house.done ? FOOD.own : FOOD.home);
export function eatHome(s) {
  const F = homeMeal(s);
  if (s.full >= 100) return { ok: false, why: 'full' };
  if (s.money < F.price) return { ok: false, why: 'money' };
  coin(s, -F.price, 'food');
  s.full = Math.min(100, s.full + F.full);
  return { ok: true, full: s.full };
}
// 주먹밥: 상점에서 사 두었다가 아무 데서나 꺼내 먹는다
export function buyRice(s) {
  if (s.rice >= HUNGER.carry) return { ok: false, why: 'carry' };
  if (s.money < FOOD.rice.price) return { ok: false, why: 'money' };
  coin(s, -FOOD.rice.price, 'food');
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
  // 내 집이 있으면 방세가 없다
  for (const k of s.family ? [] : s.house && s.house.done ? ['oil'] : ['rent', 'oil']) {      // 가족과 살면 세와 기름은 집안 살림에서 낸다
    const pay = Math.min(s.money, LIVING[k]);
    coin(s, -pay, 'live'); r.paid += pay;
    r.unpaid += LIVING[k] - pay;
  }
  s.debt += r.unpaid;
  // 돈이 남으면 빚부터 갚는다
  r.repaid = Math.min(s.money, s.debt);
  coin(s, -r.repaid, 'debt'); s.debt -= r.repaid;
  r.debt = s.debt;
  s.day += 1;
  s.clock = CLOCK.wake;
  s.stamina = Math.round(maxStamina(s) * r.rest * (1 + mealK(s, 'sleep')));
  s.buff = null;
  // 그루터기 자리에 새 나무가 선다 (게임 편의). 숲에 흩어진 지 오래된 토막은 그대로 둔다
  s.trees = s.trees.map((t) => (t.st === 'stump' && s.day - t.day >= FOREST.regrow ? FO.makeTree(t.id, t.x, t.z, hash(s.seed, t.id, s.day)) : t));
  s.full = r4(Math.max(0, s.full - HUNGER.night));
  r.full = s.full;
  for (const h of s.herbs) HB.nightOver(h, wetDay(s.seed, s.day - 1) || wetDay(s.seed, s.day));
  return r;
}

// ---- 시계·날씨 ----
/** 시간이 흐른다. 깊은 밤(late)에서 멈춘다: 자야 다음 날이 온다 (벌은 없다) */
export function passTime(s, dt) { s.clock = Math.min(CLOCK.late, s.clock + dt / CLOCK.hour); }
/** 가게 문이 열려 있나 (상점·대장간·석재 마당). 나머지는 늘 쓴다 */
export const isOpen = (s, type) => !['shop', 'smith', 'mason'].includes(type) || (s.clock >= CLOCK.open && s.clock < CLOCK.close);
export const clockText = (s) => { const m = Math.floor((s.clock % 24) * 6) * 10; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 그날 날씨 { kind, cover 구름, rain 비, mist 안개 }: 씨앗과 날짜로 정해진다. 첫날은 맑다 */
export function weatherOf(seed, day, hour) {
  const r = rng(hash(seed, day, 4242)), k = day <= 1 ? 0 : r(), dawn = 1 - ramp(6.5, 9, hour);
  if (k < 0.52) return { kind: '맑음', cover: 0.44 + r() * 0.14, rain: 0, mist: 0.16 * dawn };
  if (k < 0.72) return { kind: '흐림', cover: 0.72 + r() * 0.12, rain: 0, mist: 0.10 * dawn };
  if (k < 0.88) {
    const a = 7 + r() * 9, b = a + 3 + r() * 5, on = ramp(a, a + 0.5, hour) * (1 - ramp(b, b + 0.7, hour));
    return { kind: on > 0.3 ? '비' : '흐림', cover: 0.62 + 0.32 * Math.max(on, ramp(a - 2, a, hour) * (1 - ramp(b, b + 3, hour))), rain: on, mist: 0.12 * dawn + 0.08 * on };
  }
  return { kind: dawn > 0.35 ? '안개' : '맑음', cover: 0.55, rain: 0, mist: 0.12 + 0.62 * (1 - ramp(7.5, 11.5, hour)) };
}

/** 그날 비가 오거나 안개가 짙었나 (버섯이 돋는다) */
export function wetDay(seed, day) { for (let h = 6; h <= 22; h++) { const w = weatherOf(seed, day, h); if (w.rain > 0.3 || w.mist > 0.4) return true; } return false; }

export function openChest(s, st) {
  if (!st || st.type !== 'chest' || st.opened) return { ok: false };
  st.opened = true;
  s.stats.chests += 1;
  const money = 40 * s.floor + Math.floor(rand(s) * 30 * s.floor);
  coin(s, money, 'find');
  const table = oreTable(s.floor);
  const items = {};
  for (let i = 0; i < 2; i++) {
    const o = ORES[table[Math.floor(rand(s) * table.length)][0]], item = o.item;
    // 상자 속 원석 덩이: 누가 대충 떼어 둔 것이라 광석에는 잡석이 섞여 있다. 귀한 것일수록 작다
    const p = o.glow ? 1 : 0.55 + rand(s) * 0.35, B = addLump(s, item, Math.min(3, (60 + 24 * s.floor) * (0.6 + rand(s) * 0.8) / (ITEMS[item].value * p)), p);
    items[item] = kg1((items[item] || 0) + B.w);
  }
  const levelUp = gainXp(s, 5);
  return { ok: true, money, items, levelUp };
}

// ---- 의뢰 ----
function makeOrder(s) {
  const pool = Object.values(ORES).filter((o) => o.floor <= s.deepest);
  const o = pool[Math.floor(rand(s) * pool.length)], item = o.item, v = ITEMS[item].value;
  // 한 막장에서 나오는 만큼 안팎
  const w = (o.yield[0] + o.yield[1]) / 2 * (o.glow ? 1 : 0.75) * (0.55 + rand(s) * 0.85), n = w < 2 ? Math.max(0.2, kg1(w)) : Math.round(w);
  return { item, n, reward: Math.ceil((v * n * 1.6) / 5) * 5, xp: Math.ceil((v * n) / 10) + 2 };
}

export function fillOrders(s) {
  while (!s.life && s.orders.length < 3) s.orders.push(makeOrder(s));      // 누나의 집 이야기에는 옛 의뢰가 없다
}

export function deliver(s, i) {
  const o = s.orders[i];
  if (!o) return { ok: false, reason: '의뢰 없음' };
  if (oreKg(s, o.item) < o.n) return { ok: false, reason: `${ITEMS[o.item].name}이(가) 모자람` };
  takeOre(s, o.item, o.n);
  coin(s, o.reward, 'ask');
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
  coin(s, -REROLL_COST, 'etc');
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
  coin(s, gain, 'ore');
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
    if (k === 'money') coin(s, -v, 'tool');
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
  s.pick += 1; s.pickQ = 0;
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

// ---- 생활 숙련 (벌목·목수) ----
export function gainSkill(s, key, n) {
  const k = s.skills[key];
  k.xp = r4(k.xp + n);
  let ups = 0;
  while (k.xp >= skillNeed(k.lv)) { k.xp = r4(k.xp - skillNeed(k.lv)); k.lv += 1; ups += 1; }
  return ups;
}
export const skillOf = (s, key) => skillBonus(s.skills[key].lv);

// ---- 연장 (도끼·톱·자귀) ----
export const axeOf = (s) => (s.tools.axe ? AXES[s.tools.axe - 1] : null);
export const nextAxe = (s) => AXES[s.tools.axe] || null;
export function buyAxe(s) {
  const nx = nextAxe(s);
  if (!nx) return { ok: false, reason: '최고 도끼' };
  if (s.level < nx.need) return { ok: false, reason: `힘이 모자람 (숙련도 ${nx.need} 필요)` };
  if (!afford(s, nx.cost)) return { ok: false, reason: '재료나 돈이 모자람' };
  pay(s, nx.cost);
  s.tools.axe += 1;
  return { ok: true };
}
export function buyTool(s, key) {
  const T = TOOLS[key];
  if (!T || s.tools[key]) return { ok: false, reason: '이미 있다' };
  if (!afford(s, T.cost)) return { ok: false, reason: '돈이 모자람' };
  pay(s, T.cost);
  s.tools[key] = true;
  return { ok: true };
}

// ---- 벌목 ----
export const treeById = (s, id) => (s.trees || []).find((t) => t.id === id) || null;
const treeReach = (s, t) => Math.hypot(t.x - s.player.x, t.z - s.player.z) <= t.dia / 2 + 1.25;
// 손 닿는 선 나무 (가장 가까운 것)
export function nearTree(s, st = 'up') {
  if (s.where !== 'village') return null;
  let best = null, bd = Infinity;
  for (const t of s.trees) {
    if (t.st !== st) continue;
    const d = Math.hypot(t.x - s.player.x, t.z - s.player.z) - t.dia / 2;
    if (d < 1.25 && d < bd) { best = t; bd = d; }
  }
  return best;
}
// 도끼를 휘두르는 거리: 팔을 뻗고 허리를 조금 굽혔을 때 날이 닿는 데 (사람 키에 맞춘 1.18m)
const AXE_D = 0.745;
// 도끼질하러 설 쪽(칸): 안 찍은 나무는 트인 쪽(선 나무·가마·숲 가장자리를 피해) 가운데 가까운 데, 홈이 알맞게 파였으면 그 반대쪽, 아니면 지금 선 쪽
export function fellSide(s, t) {
  const N = FOREST.sectors, i = FO.sectorOf(t, s.player.x, s.player.z), d = t.dia / 2 + AXE_D, free = (k) => { const [ux, uz] = FO.sectorDir(k); return !blockedFor(s, t.x + ux * d, t.z + uz * d, RADIUS); }, back = (k) => [6, 5, 7, 4, 8].map((q) => (k + q) % N).find(free);
  if (t.notch < 0) { const ok = [...Array(N).keys()].map((k) => [k, FO.layCost(t, k, s.trees) * 2 + FO.angDiff(k, i)]).filter(([k]) => free(k) && back(k) != null).sort((a, b) => a[1] - b[1]); return ok.length ? ok[0][0] : i; }
  return FO.notchDepth(t) >= FOREST.notchMin * t.dia && FO.angDiff(i, t.notch) < 4 ? back(t.notch) ?? i : i;
}
// 도끼질하는 자세의 자리: 날이 줄기에 닿을 만큼 떨어져 선다 (side = 설 쪽, 안 주면 지금 선 쪽 그대로)
export function fellStance(s, t, side = null) { const p = s.player, a = side == null || FO.sectorOf(t, p.x, p.z) === side ? Math.atan2(p.z - t.z, p.x - t.x) : side / FOREST.sectors * Math.PI * 2, d = t.dia / 2 + AXE_D; return { x: t.x + Math.cos(a) * d, z: t.z + Math.sin(a) * d, face: Math.atan2(-Math.cos(a), -Math.sin(a)) }; }
// 가락(run)이 붙은 만큼 조금 더 잘 먹힌다
export const runK = (run) => 1 + BEAT.gain * Math.max(0, Math.min(BEAT.max, run || 0));
// 도끼질: 선 쪽 줄기가 파인다. 힘은 0~1 (치켜든 만큼), run = 이어 친 가락
// dry = 되는지만 본다 (휘두르기 시작할 때 묻고, 날이 닿는 순간에 진짜로 부른다)
export function fellSwing(s, id, power, dry = false, run = 0) {
  const t = treeById(s, id);
  if (!t || t.st !== 'up' || s.where !== 'village') return { ok: false, why: 'none' };
  const ax = axeOf(s);
  if (!ax) return { ok: false, why: 'noaxe' };
  if (!treeReach(s, t)) return { ok: false, why: 'far' };
  if (s.player.cool > 0) return { ok: false, why: 'cool' };
  const cost = FOREST.swingCost[0] + (FOREST.swingCost[1] - FOREST.swingCost[0]) * power;
  if (s.stamina < cost) return { ok: false, why: 'tired' };
  if (dry) { const i = FO.sectorOf(t, s.player.x, s.player.z); return { ok: true, dry, tree: t, sector: i, beat: FO.beatOf(t, i) }; }
  spend(s, cost);
  s.player.cool = FOREST.cool;
  s.player.face = Math.atan2(t.x - s.player.x, t.z - s.player.z);
  const i = FO.sectorOf(t, s.player.x, s.player.z);
  const depth = FOREST.cutK * Math.pow(Math.max(0.05, power), 0.8) * ax.power * skillOf(s, 'fell').power * hungerK(s) * runK(run) / TREES[t.sp].hard;
  const beat = FO.cutSwing(t, i, depth);
  const res = { ok: true, tree: t, sector: i, depth: r4(depth), beat, chip: beat === 2 && power > 0.5, notch: i === t.notch };
  const ups = gainSkill(s, 'fell', 0.25 * power);
  const f = FO.fallCheck(t);
  if (f) {
    t.st = 'fall'; t.ft = 0; t.dir = r4(f.dir); t.clean = f.clean;
    res.fall = { dir: t.dir, clean: f.clean, toward: FO.inFallPath(t, s.player.x, s.player.z) };
    s.stats.trees = (s.stats.trees || 0) + 1;
    res.levelUp = gainXp(s, Math.round(t.dia * 20));
  }
  res.skillUp = ups;
  return res;
}
// 일할 데서 떨어져 있나: 일감이 팔에 안 닿고, 가장 가까이 설 수 있는 자리에도 가지 않았다
const offWork = (s, at, r, st) => Math.hypot(at.x - s.player.x, at.z - s.player.z) > r && Math.hypot(st.x - s.player.x, st.z - s.player.z) > 0.5;
// 누운 나무의 가지치기: 밑동 쪽 가지부터 하나씩. 힘이 모자라면 덜 끊긴다
export function limbSwing(s, id, power, dry = false) {
  const t = treeById(s, id);
  if (!t || t.st !== 'down' || !FO.limbsLeft(t)) return { ok: false, why: 'none' };
  if (!axeOf(s)) return { ok: false, why: 'noaxe' };
  const k = t.limb || 0, at = FO.limbPoint(t, k);
  if (offWork(s, at, 1.5, limbStance(s, t))) return { ok: false, why: 'far' };
  if (s.player.cool > 0) return { ok: false, why: 'cool' };
  if (s.stamina < FOREST.limbCost) return { ok: false, why: 'tired' };
  if (dry) return { ok: true, dry, tree: t, k, at };
  spend(s, FOREST.limbCost);
  s.player.cool = FOREST.cool;
  const cut = power >= 0.35;
  if (cut) t.limb = k + 1;
  return { ok: true, tree: t, k, at, cut, left: FO.limbsLeft(t), skillUp: gainSkill(s, 'fell', cut ? 0.12 : 0.02) };
}
// 줄기 옆에 서는 자리: 지금 선 쪽에서, 밑동에서 a m 되는 데
// 그쪽이 막혔으면(나무·바위·숲 가장자리) 줄기를 넘어 반대쪽, 그래도 막히면 밑동 쪽으로 비켜선 가장 가까운 자리
function besideTrunk(s, t, q, d) {
  const ux = Math.cos(t.dir), uz = Math.sin(t.dir), p = s.player, mine = (p.z - q.z) * ux - (p.x - q.x) * uz >= 0 ? 1 : -1, at = (side, a) => ({ x: q.x + ux * a - uz * side * d, z: q.z + uz * a + ux * side * d, face: Math.atan2(uz * side, -ux * side) });
  for (const a of [0, -0.35, 0.35, -0.7, -1.1, -1.6, -2.2, -3, -4, -5, -6, -7]) for (const side of [mine, -mine]) { const o = at(side, a); if (!blockedFor(s, o.x, o.z, RADIUS)) return o; } return at(mine, 0);
}
export const limbStance = (s, t) => besideTrunk(s, t, FO.limbPoint(t, t.limb || 0), FO.diaAt(t, FO.limbAt(t, t.limb || 0)) / 2 + 0.63);
// 누운 나무에서 다음에 톱질할 자리
export function sawSpot(s, t) {
  if (!t || t.st !== 'down') return null;
  const logs = FO.logsOf(t);
  if (t.next >= logs.length) return null;
  return { k: t.next, n: logs.length, ...FO.cutPoint(t, t.next), need: FO.strokesFor(t, t.next), prog: t.prog };
}
// 톱질하는 자세의 자리: 톱 자국 옆, 지금 선 쪽에서 줄기와 직각으로 선다
export function sawStance(s, t) {
  const sp = sawSpot(s, t);
  if (!sp) return null;
  return besideTrunk(s, t, sp, FO.diaAt(t, (t.next + 1) * FOREST.logLen) / 2 + 0.29);
}
// 일할 자리까지 가는 길: 곧장 못 가면 막는 것(나무·그루터기·바위·숲 가장자리)을 피해 0.25칸 격자에서 찾고, 곧은 데는 이어 붙인다
const routeTo = (s, at) => searchWay(s, at, RADIUS + 0.05) || searchWay(s, at, RADIUS + 0.01) || [at];      // 모서리에 걸리지 않게 조금 넉넉히, 좁으면 빠듯하게
function searchWay(s, at, R) {
  const p = s.player, O = solids(s), hit = (x, z) => hitsWall(s.map, x, z, R) || inHouse(s, x, z, R) || O.some((o) => (o.hw ? Math.max(0, Math.abs(o.x - x) - o.hw) ** 2 + Math.max(0, Math.abs(o.z - z) - o.hd) ** 2 < R * R : (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + R) ** 2));
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1); for (let i = 1; i < n; i++) if (hit(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
  if (clear(p, at)) return [at];
  const G = 0.25, M = 14, W = M * 2 + 1 + Math.ceil(Math.abs(at.x - p.x) / G), H = M * 2 + 1 + Math.ceil(Math.abs(at.z - p.z) / G), x0 = Math.min(p.x, at.x) - M * G, z0 = Math.min(p.z, at.z) - M * G, pos = (c) => ({ x: x0 + (c % W) * G, z: z0 + (c / W | 0) * G }), cell = (q) => Math.round((q.z - z0) / G) * W + Math.round((q.x - x0) / G);
  const from = new Int32Array(W * H).fill(-1), a = cell(at), b = cell(p), Q = [a]; from[a] = a;      // 갈 데서 거꾸로 퍼져 나온다
  for (let h = 0; h < Q.length && from[b] < 0; h++) { const c = Q[h], cx = c % W, cz = c / W | 0; for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + ox, nz = cz + oz, n = nz * W + nx; if (nx < 0 || nz < 0 || nx >= W || nz >= H || from[n] >= 0) continue; const q = pos(n); if (n !== b && hit(q.x, q.z)) continue; from[n] = c; Q.push(n); } }
  if (from[b] < 0) return null;
  const raw = []; for (let c = from[b]; c !== a; c = from[c]) raw.push(pos(c)); raw.push(at); const out = []; let me = p, i = 0; while (i < raw.length) { let j = i; for (let k = Math.min(raw.length - 1, i + 40); k > i; k--) if (clear(me, raw[k])) { j = k; break; } out.push(raw[j]); me = raw[j]; i = j + 1; } return out;
}
// 일할 자리로 걸음을 옮겨 선다 (막히면 그 자리에서). 다 왔으면 참
// w = {} 를 주면 찾은 길을 거기 적어 두고 따라 걷는다 (갈 자리가 바뀌면 다시 찾는다)
export function stepTo(s, at, dt, w = null) {
  const p = s.player; let g = at; if (w) { if (!w.way || Math.hypot(w.x - at.x, w.z - at.z) > 0.15) { w.x = at.x; w.z = at.z; w.way = routeTo(s, at); } while (w.way.length > 1 && Math.hypot(w.way[0].x - p.x, w.way[0].z - p.z) < 0.08) w.way.shift(); if (w.way.length > 1) g = w.way[0]; }
  const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz), k = Math.min(1, SPEED * dt / Math.max(d, 1e-6)); if (d > 0.01) slide(s, p, dx * k, dz * k, RADIUS);
  p.face = w && (g !== at || d > 0.45) ? Math.atan2(dx, dz) : at.face;
  return g === at && d <= 0.02;
}
// 곁에 누운 나무 (줄기 어디에 서든: 일을 잡으면 다음 자리로 걸어간다)
export function nearFallen(s) {
  if (s.where !== 'village') return null;
  let best = null, bd = 1.15;
  for (const t of s.trees) {
    if (!sawSpot(s, t)) continue;
    const ux = Math.cos(t.dir), uz = Math.sin(t.dir), vx = s.player.x - t.x, vz = s.player.z - t.z, a0 = FO.slip(t) + t.next * FOREST.logLen, a1 = t.h * 0.86, a = vx * ux + vz * uz;
    const d = Math.hypot(vx * uz - vz * ux, Math.max(0, a0 - a, a - a1));
    if (d < bd) { best = t; bd = d; }
  }
  return best;
}
// 톱질: q = 켠 만큼 (한 번 밀고 당기기 = 1, 날이 오간 만큼 나눠 불러도 된다). 다 켜면 토막이 떨어져 땅에 놓인다
export function sawStroke(s, id, q, run = 0) {
  const t = treeById(s, id), sp = sawSpot(s, t);
  if (!sp) return { ok: false, why: 'none' };
  if (!s.tools.saw) return { ok: false, why: 'nosaw' };
  if (FO.limbsLeft(t)) return { ok: false, why: 'limbs' };
  if (offWork(s, sp, 1.4, sawStance(s, t))) return { ok: false, why: 'far' };
  if (s.stamina < FOREST.sawCost) return { ok: false, why: 'tired' };
  q = Math.max(0, Math.min(1, q));
  spend(s, FOREST.sawCost * q);
  t.prog = r4(t.prog + q * skillOf(s, 'fell').saw * hungerK(s) * runK(run));
  const res = { ok: true, tree: t, prog: t.prog, need: sp.need, skillUp: gainSkill(s, 'fell', 0.06 * q) };
  if (t.prog >= sp.need) {
    const L = FO.logsOf(t)[t.next], at = FO.logPoint(t, t.next); while (FO.outside(at.x, at.z) > 0.7) { at.x -= Math.cos(t.dir) * 0.3; at.z -= Math.sin(t.dir) * 0.3; }      // 숲 밖으로 나간 토막은 손 닿는 데까지 끌어다 놓는다
    const log = { id: s.nextId++, ...L, x: r4(at.x), z: r4(at.z), rot: t.dir };
    s.logs.push(log);
    res.log = log;
    res.levelUp = gainXp(s, Math.max(1, Math.round(L.kg * TREES[L.sp].xp)));
    res.skillUp += gainSkill(s, 'fell', L.kg * TREES[L.sp].xp);
    t.next += 1; t.prog = 0;
    if (t.next >= FO.logsOf(t).length) { t.st = 'stump'; t.day = s.day; res.done = true; }
  }
  return res;
}
// 손 닿는 통나무 토막
export function nearLog(s) {
  if (s.where !== 'village') return null;
  let best = null, bd = 1.5;
  for (const L of s.logs) { const d = Math.hypot(L.x - s.player.x, L.z - s.player.z); if (d < bd) { best = L; bd = d; } }
  return best;
}
// 통나무를 썰매에 싣는다 (썰매가 없으면 그 자리에 썰매를 댄다. 있으면 썰매를 끌고 와야 한다)
export function loadLog(s, id) {
  const L = s.logs.find((q) => q.id === id);
  if (!L) return { ok: false, why: 'none' };
  const sl = s.sled;
  if (sl && sl.kind !== 'logs') return { ok: false, why: 'stone' };
  if (sl && Math.hypot(sl.x - L.x, sl.z - L.z) > 3.2) return { ok: false, why: 'sledfar' };
  if ((sl ? sl.w : 0) + L.kg > haulCap(s)) return { ok: false, why: 'heavy' };
  if (Math.hypot(L.x - s.player.x, L.z - s.player.z) > 1.6) return { ok: false, why: 'far' };
  s.logs = s.logs.filter((q) => q !== L);
  const { id: _i, x, z, rot, ...log } = L;
  if (!sl) s.sled = { kind: 'logs', logs: [log], w: log.kg, value: FO.logValue(log), x: L.x, z: L.z, held: false };
  else { sl.logs.push(log); sl.w += log.kg; sl.value += FO.logValue(log); }
  return { ok: true, sled: s.sled };
}
// 썰매 짐을 지금 자리에 내려놓는다 (통나무만)
export function dropLogs(s) {
  const sl = s.sled;
  if (!sl || sl.kind !== 'logs') return { ok: false };
  sl.logs.forEach((L, i) => s.logs.push({ id: s.nextId++, ...L, x: r4(sl.x + (i - (sl.logs.length - 1) / 2) * 0.45), z: sl.z, rot: 0 }));
  s.sled = null;
  return { ok: true };
}

// ---- 집터·집 짓기 ----
export function buyPlot(s) {
  if (s.house) return { ok: false, reason: '이미 내 땅' };
  if (s.money < HOUSE.price) return { ok: false, reason: '돈이 모자람' };
  coin(s, -HOUSE.price, 'build');
  s.house = { stage: 0, started: false, prog: [], mats: { stone: 0, logs: [], thatch: 0, clay: 0 }, done: false };
  return { ok: true };
}
// 썰매가 집터에 와 있나
export const sledAtPlot = (s) => !!(s.sled && s.house && Math.hypot(s.sled.x - HOUSE.x, s.sled.z - HOUSE.z) < 4.6);
// 썰매 짐을 집터에 부린다 (돌은 kg, 통나무는 그대로)
export function deliverToPlot(s) {
  if (!s.house) return { ok: false, why: 'noplot' };
  if (!sledAtPlot(s)) return { ok: false, why: 'far' };
  const sl = s.sled;
  if (sl.kind === 'fire') return { ok: false, why: 'fire' };      // 장작은 집 재료가 아니다
  if (sl.kind === 'logs') s.house.mats.logs.push(...sl.logs);
  else s.house.mats.stone = kg1(s.house.mats.stone + sl.w);
  s.sled = null;
  return { ok: true, kind: sl.kind || 'stone', w: sl.w };
}
// 상점에서 볏짚·진흙을 사서 집터로 날라 받는다
export function buySupply(s, key) {
  const S0 = SUPPLY[key];
  if (!S0 || !s.house) return { ok: false, reason: '집터가 없다' };
  const cost = S0.price * S0.pack;
  if (s.money < cost) return { ok: false, reason: '돈이 모자람' };
  coin(s, -cost, 'build');
  s.house.mats[key] = (s.house.mats[key] || 0) + S0.pack;
  return { ok: true };
}
export const houseStage = (s) => HO.stageOf(s.house);
export function houseSpots(s) {
  const st = houseStage(s);
  if (!st) return [];
  return HO.spotsOf(st.key).map((p, i) => ({ ...p, i, done: (s.house.prog[i] || 0) >= st.work, prog: s.house.prog[i] || 0 }));
}
// 지금 선 자리에서 할 수 있는 집 짓는 일 자리
export function nearSpot(s) {
  if (s.where !== 'village' || !s.house || s.house.done) return null;
  let best = null, bd = 1.1;
  for (const p of houseSpots(s)) {
    if (p.done) continue;
    const d = Math.hypot(p.x - s.player.x, p.z - s.player.z);
    if (d < bd) { best = p; bd = d; }
  }
  return best;
}
// 집 짓는 일 한 번: q = 잘한 정도(0~1). 기력은 잘하든 못하든 든다
export function buildWork(s, i, q, dry = false) {
  const h = s.house, st = houseStage(s);
  if (!st || h.done) return { ok: false, why: 'none' };
  const sp = HO.spotsOf(st.key)[i];
  if (!sp || Math.hypot(sp.x - s.player.x, sp.z - s.player.z) > 1.2) return { ok: false, why: 'far' };
  if (st.tool && !s.tools[st.tool]) return { ok: false, why: 'tool', tool: st.tool };
  if (!h.started) {
    const miss = HO.missing(h, st);
    if (Object.keys(miss).length) return { ok: false, why: 'mats', miss };
    if (dry) return { ok: true, dry };
    HO.consume(h, st);
    h.started = true;
    h.prog = HO.spotsOf(st.key).map(() => 0);
  }
  if ((h.prog[i] || 0) >= st.work) return { ok: false, why: 'done' };
  const cost = HOUSE.cost[st.how];
  if (s.stamina < cost) return { ok: false, why: 'tired' };
  if (dry) return { ok: true, dry };
  spend(s, cost);
  const gain = Math.max(0, Math.min(1, q)) * skillOf(s, 'carp').work * hungerK(s);
  h.prog[i] = r4(Math.min(st.work, (h.prog[i] || 0) + gain));
  const res = { ok: true, gain: r4(gain), prog: h.prog[i], work: st.work, skillUp: gainSkill(s, 'carp', 0.3 * q) };
  if (h.prog[i] >= st.work) {
    res.spotDone = true;
    if (h.prog.every((v) => v >= st.work)) {
      res.stageDone = st.key;
      res.levelUp = gainXp(s, 15 + h.stage * 8);
      h.stage += 1; h.started = false; h.prog = [];
      if (h.stage >= HOUSE.stages.length) { h.done = true; res.houseDone = true; }
    }
  }
  return res;
}
// 집 광: 가방 원석을 넣고 뺀다
export function storeAll(s) {
  if (!s.house || !s.house.done) return { ok: false };
  const n = s.ores.length;
  s.store.push(...s.ores);
  s.ores = [];
  return { ok: n > 0, n };
}
export function takeStore(s, id) {
  const i = s.store.findIndex((L) => L.id === id);
  if (i < 0) return { ok: false };
  if (bagSpace(s) < s.store[i].w) return { ok: false, reason: '가방이 찼다' };
  s.ores.push(s.store.splice(i, 1)[0]);
  return { ok: true };
}

// ---- 숯가마 ----
const dist = (s, p) => Math.hypot(p.x - s.player.x, p.z - s.player.z);
// 장작을 쌓는 일은 woodyard.mjs의 stack
export function lightKiln(s) {
  if (!s.kiln || s.kiln.lit != null) return { ok: false };
  if (!(s.kiln.kg >= KILN.min)) return { ok: false, why: 'few' };
  s.kiln.lit = s.day;
  return { ok: true };
}
export const kilnReady = (s) => !!(s.kiln && s.kiln.lit != null && s.day > s.kiln.lit);
export const kilnYield = (s) => (s.kiln ? kg1(s.kiln.kg * KILN.yield) : 0);
export function takeCharcoal(s) {
  if (!kilnReady(s)) return { ok: false };
  const kg = kilnYield(s);
  s.charcoal = kg1(s.charcoal + kg);
  s.kiln = null;
  return { ok: true, kg };
}

// ---- 대장간: 쇠부리(제련) ----
// 가방의 그 광석 덩이를 가마에 넣는다(한 번에 SMELT.cap kg까지, 무거운 것부터). 숯은 광석 kg × char
export function smeltPlan(s, metal) {
  const M = METALS[metal];
  if (!M) return null;
  const list = s.ores.filter((L) => L.item === M.ore).sort((a, b) => b.w - a.w);
  const take = [];
  let w = 0;
  for (const L of list) if (w + L.w <= SMELT.cap) { take.push(L); w += L.w; }
  const pureKg = take.reduce((a, L) => a + pure(L), 0);
  return { metal, take, w: kg1(w), out: metalKg(metal, pureKg * M.frac), char: kg1(w * M.char), need: Math.round(SMELT.need(w)) };
}
export function startSmelt(s, metal) {
  if (s.work) return { ok: false, why: 'busy' };
  const P = smeltPlan(s, metal);
  if (!P || !P.take.length) return { ok: false, why: 'none' };
  if (s.charcoal < P.char) return { ok: false, why: 'char', need: P.char };
  if (s.money < SMITHY.fee) return { ok: false, why: 'money' };
  coin(s, -SMITHY.fee, 'smith');
  s.charcoal = kg1(s.charcoal - P.char);
  const ids = new Set(P.take.map((L) => L.id));
  s.ores = s.ores.filter((L) => !ids.has(L.id));
  s.work = { kind: 'smelt', stage: 'cold', metal, w: P.w, out: P.out, char: P.char, lumps: P.take, T: 0.1, v: 0, prog: 0, need: P.need, hot: 0 };
  settle(s);
  return { ok: true, plan: P };
}
// 하던 일의 자리에 있나 (가마 둘레 / 화덕·모루 둘레 / 보석 작업대). 장소 안내가 뜨는 거리와 같게 잡는다
export const atWork = (s) => !!(s.work && !s.work.away && nearWork(s));
export function nearWork(s) {
  const w = s.work;
  if (!w || s.where !== 'village' || s.dig) return false;
  return w.kind === 'smelt' ? dist(s, SMITHY.furnace) <= 1.8 : w.kind === 'grind' ? dist(s, SMITHY.lap) <= 1.6 : dist(s, SMITHY.hearth) <= 1.85 || dist(s, SMITHY.anvil) <= 1.6;
}
// 나가기: 하던 일을 그대로 두고 손을 뗀다. 불은 식지만 해 놓은 만큼은 남는다. 돌아와 이어 한다
export function leaveWork(s) {
  if (!s.work) return { ok: false };
  rested(s.work); dropHand(s.work); s.work.away = true;
  return { ok: true };
}
export function resumeWork(s) {
  if (!nearWork(s)) return { ok: false, why: 'far' };
  s.work.away = false;
  settle(s);
  return { ok: true };
}
// 일하는 자리에 선다. 가마에서는 풀무 뒤 ↔ 가마 앞을 저절로 한 걸음 옮긴다(workTick)
const STAND = { cold: 'lightAt', burn: 'bellowsAt', charge: 'chargeAt', slag: 'furnaceAt', pull: 'furnaceAt' }, HAND = { cold: 'light', charge: 'charge', slag: 'slag', pull: 'pull' };
const standOf = (w) => SMITHY[w.kind === 'smelt' ? STAND[w.stage] : w.kind === 'grind' ? 'lapAt' : 'forgeAt'];
function settle(s) {
  const P = standOf(s.work), p = s.player;
  if (s.work.kind !== 'smelt' || Math.hypot(P.x - p.x, P.z - p.z) > 1.2) { p.x = P.x; p.z = P.z; } else s.work.step = true;
  faceWork(s);
}
function faceWork(s) {
  const w = s.work, P = w.kind === 'smelt' ? SMITHY.furnace : w.kind === 'grind' ? SMITHY.lap : w.stage === 'strike' || w.stage === 'quench' ? SMITHY.anvil : SMITHY.hearth;
  s.player.face = Math.atan2(P.x - s.player.x, P.z - s.player.z);
}
export const smeltBand = (w) => METALS[w.metal].band;
export const smithK = (s) => (0.9 + 0.1 * skillOf(s, 'smith').work) * hungerK(s);
export function buyIron(s) {
  if (s.money < IRONBAR.price) return { ok: false, why: 'money' };
  coin(s, -IRONBAR.price, 'smith');
  s.metal.iron = metalKg('iron', (s.metal.iron || 0) + IRONBAR.kg);
  return { ok: true };
}
/** 남는 숯 팔기: 한 번에 CHARCOAL.out kg */
export function sellCharcoal(s) {
  if (s.charcoal < CHARCOAL.out) return { ok: false, why: 'few' };
  s.charcoal = kg1(s.charcoal - CHARCOAL.out); coin(s, CHARCOAL.sell, 'char'); s.stats.earned += CHARCOAL.sell; return { ok: true, n: CHARCOAL.out, gain: CHARCOAL.sell };
}
export function buyCharcoal(s) {
  if (s.money < CHARCOAL.price) return { ok: false, why: 'money' };
  coin(s, -CHARCOAL.price, 'char');
  s.charcoal = kg1(s.charcoal + CHARCOAL.pack);
  return { ok: true };
}
const isCraft = (w) => w.kind === 'cast' || w.kind === 'grind';
// 누름 하나로 다 한다: 단계마다 하는 일이 다르다 (did = 한 일)
export function workPress(s) {
  const w = s.work;
  if (!w) return { ok: false, why: 'none' };
  if (!atWork(s)) return { ok: false, why: 'far' };
  settle(s);
  if (isCraft(w)) return craftPress(s, w);
  if (w.hand) { if (w.hand.k !== 'pull') sawPress(w.bel ||= newSaw()); return { ok: true, did: 'wait' }; }      // 손이 바쁠 때 누른 것은 첫 풀무질로 이어진다
  if (w.kind === 'smelt' && HAND[w.stage]) { w.hand = { k: HAND[w.stage], t: 0 }; return { ok: true, did: w.hand.k }; }
  if (w.stage === 'cold') { w.stage = 'heat'; w.T = Math.max(w.T, 0.3); w.F = 0.45; return { ok: true, did: 'light' }; }
  if (w.stage === 'burn' || w.stage === 'heat') {
    if (s.stamina < BELLOWS.cost) return { ok: false, why: 'tired' };
    sawPress(w.bel ||= newSaw());
    return { ok: true, did: 'blow' };
  }
  if (w.stage === 'strike') return hammerStrike(s);
  if (w.stage === 'quench') return finishForge(s, w.T >= FORGE.quench[0] && w.T <= FORGE.quench[1], 'quench');
  return { ok: false, why: 'none' };
}
// 가마 앞 손일(SMELT_HAND): 자리에 선 다음 몸을 움직이고, at에 그 일이 일어나고, 끝나면 풀무로 돌아간다. 꺼내기가 끝나면 쇳덩이를 얻는다
function handTick(s, w, dt, ev) {
  if (w.step) return;
  const k = w.hand.k, H = SMELT_HAND[k], t = w.hand.t; w.hand.t = r4(t + dt);
  if (t < H.at && w.hand.t >= H.at) { if (k === 'light') w.T = Math.max(w.T, 0.3); else if (k === 'charge') { w.fed = true; w.T = r4(Math.max(0.3, w.T - 0.1)); } else if (k === 'slag') w.tapped = true; ev.push({ type: 'workHand', k }); }
  if (w.hand.t < H.T) return;
  w.hand = null;
  if (k !== 'pull') { w.stage = 'burn'; w.step = true; return; }
  const kg = metalKg(w.metal, w.out * (1 - Math.min(SMELT.lossMax, SMELT.loss * w.hot / w.need)));
  s.metal[w.metal] = metalKg(w.metal, (s.metal[w.metal] || 0) + kg); s.work = null;
  ev.push({ type: 'workDone', r: { ok: true, did: 'pull', metal: w.metal, kg, lost: metalKg(w.metal, w.out - kg), levelUp: gainXp(s, Math.round(5 + w.w)), skillUp: gainSkill(s, 'smith', 1.5 + w.w * 0.08) } });
}
// 하던 손일을 놓는다. 이미 넣었거나 뺐으면 그것은 된 것이다
const dropHand = (w) => { if (w.hand && w.hand.k !== 'pull' && w.hand.t >= SMELT_HAND[w.hand.k].at) w.stage = 'burn'; w.hand = null; };
// 손을 뗀다: 풀무 뚜껑이 들려 올라가며 바람을 머금는다
export function workRelease(s) {
  const w = s.work;
  if (w && isCraft(w)) return craftRelease(w);
  if (!w || !w.bel || !w.bel.held) return { ok: false };
  sawRelease(w.bel);
  return { ok: true, did: 'lift' };
}
// 풀무에서 손을 놓았다. on = 지금 바람이 나가나
const rested = (w) => { w.on = false; w.bel = null; if (isCraft(w)) craftRest(w); };
/** 풀무질: 톱질처럼 오간다. dt 가운데 바람이 나간 몫(0~1)을 돌려준다 */
export function blow(s, w, dt, ev) {
  if (!w.bel) { w.on = false; return 0; }
  const r = sawStep(w.bel, dt, BELLOWS.push, BELLOWS.lift); w.on = r.fwd > 0;
  if (r.turn) ev.push({ type: 'bellows', push: r.turn > 0 });
  if (r.fwd) spend(s, Math.min(s.stamina, BELLOWS.cost * r.fwd));
  if (s.stamina <= 0) { rested(w); ev.push({ type: 'workTired' }); }
  return Math.min(1, (r.fwd * BELLOWS.push) / dt);
}
function workTick(s, dt, ev) {
  const w = s.work;
  if (!w) return;
  const here = atWork(s);
  if (!here) { rested(w); dropHand(w); w.away = true; w.step = false; }   // 걸어서 떠나도 나간 것
  if (w.step) { const P = standOf(w), p = s.player, d = Math.hypot(P.x - p.x, P.z - p.z), k = Math.min(1, (2.9 * dt) / Math.max(d, 1e-6)); p.x += (P.x - p.x) * k; p.z += (P.z - p.z) * k; if (k >= 1) w.step = false; faceWork(s); }
  if (isCraft(w)) { if (here && craftTick(s, w, dt, ev)) ev.push({ type: 'workDone', r: finishMake(s, craftQuality(w, s.skills.smith.lv), w.kind) }); return; }
  if (w.hand) return handTick(s, w, dt, ev);
  if (w.stage === 'cold') return;
  const air = (w.stage === 'burn' || w.stage === 'heat') && !w.step ? blow(s, w, dt, ev) : 0;
  if (w.stage === 'burn') {
    const want = air * SMELT.rise * smithK(s) - SMELT.leak * (w.T - 0.2);
    w.v += (want - w.v) * Math.min(1, dt * SMELT.lag);
    w.T = r4(Math.max(0.2, Math.min(1.1, w.T + w.v * dt)));
    const [lo, hi] = smeltBand(w), mid = (lo + hi) / 2, half = (hi - lo) / 2;
    const inn = w.T >= lo && w.T <= hi;
    if (here) w.prog = r4(Math.min(w.need, w.prog + dt * (inn ? (Math.abs(w.T - mid) < half * 0.45 ? SMELT.core : 1) : w.T > hi ? 1 : w.T < 0.45 ? 0 : SMELT.slow)));   // 너무 세도 빨리 녹기는 한다. 대신 탄다
    if (w.T > hi) w.hot = r4(w.hot + dt);
    const p = w.prog / w.need, next = p >= 1 ? 'pull' : p >= SMELT.slag && !w.tapped ? 'slag' : p >= SMELT.charge && !w.fed ? 'charge' : null;
    if (next) { w.stage = next; rested(w); w.v = 0; w.step = here; ev.push({ type: 'workStage', stage: next }); }
  } else if (w.stage === 'heat') {
    // 불: 풀무질하면 커지고 쉬면 가라앉는다. 쇠는 불 한가운데(hx)에 놓인 데부터 달고, 열이 옆으로 조금씩 번진다
    w.F = r4(Math.max(0.4, Math.min(1.12, w.F + (air * FORGE.fire * smithK(s) - FORGE.ash * (w.F - 0.4)) * dt)));
    const N = w.seg.length, was = w.seg.slice();
    w.seg = was.map((T, i) => {
      const d = (i + 0.5) / N - w.hx, g = 0.22 + 0.78 * Math.exp(-((d / FORGE.core) ** 2));
      const side = ((was[i - 1] ?? T) + (was[i + 1] ?? T)) / 2 - T;
      return r4(Math.max(0.2, T + ((w.F * 1.05 - T) * FORGE.soak * g * (w.F * 1.05 > T ? 1 : 0.15) + side * 0.35) * dt));
    });
    if (w.seg.some((T) => T > warmOf(w).burn)) w.over = r4(w.over + dt);
    w.T = segMean(w);
  } else if (w.stage === 'strike') {
    w.clock = r4(w.clock + dt);
    w.seg = w.seg.map((T) => r4(Math.max(0.2, T - FORGE.cool * (0.5 + 0.7 * T) * dt)));
    w.T = segMean(w);
  } else if (w.stage === 'quench') {
    w.T = r4(w.T - FORGE.quenchCool * dt);
    if (w.T < 0.3) ev.push({ type: 'workDone', r: finishForge(s, false, 'cooled') });
  }
}

// ---- 대장간: 단조·붓기·보석 갈기 (만드는 길은 RECIPES의 how) ----
const IRON = { min: FORGE.min, good: FORGE.good, ready: FORGE.ready, burn: FORGE.burn };
/** 이 일감의 쇠가 굳는 데·제대로 먹히는 데·모루로 가져갈 때·타거나 녹는 데 */
export const warmOf = (w) => { const m = Object.keys(RECIPES[w.key].metal)[0], a = METALS[m].warm; return a ? { min: a[0], good: a[1], ready: a[2], burn: a[3] } : IRON; };
export const canForge = (s, key) => {
  const R = RECIPES[key];
  if (!R) return { ok: false, why: 'none' };
  const g = R.gives || {};
  if (g.pick && s.pick >= g.pick) return { ok: false, why: 'have' };
  if (g.pick && s.level < PICKS[g.pick - 1].need) return { ok: false, why: 'weak', need: PICKS[g.pick - 1].need };
  if (R.smith && s.skills.smith.lv < R.smith) return { ok: false, why: 'smith', need: R.smith };
  if (g.axe && s.tools.axe >= g.axe) return { ok: false, why: 'have' };
  if (g.axe && s.level < AXES[g.axe - 1].need) return { ok: false, why: 'weak', need: AXES[g.axe - 1].need };
  for (const [m, kg] of Object.entries(R.metal || {})) if ((s.metal[m] || 0) < kg - 1e-9) return { ok: false, why: 'metal', metal: m };
  for (const [m, kg] of Object.entries(R.gem || {})) if (oreKg(s, m) < kg - 1e-9) return { ok: false, why: 'gem', item: m, need: kg };
  if (R.base && !(s.goods[R.base] > 0)) return { ok: false, why: 'base', need: R.base };
  if (R.char && s.charcoal < R.char) return { ok: false, why: 'char', need: R.char };
  if (s.money < SMITHY.fee) return { ok: false, why: 'money' };
  return { ok: true };
};
export function startForge(s, key) {
  if (s.work) return { ok: false, why: 'busy' };
  const c = canForge(s, key);
  if (!c.ok) return c;
  const R = RECIPES[key];
  coin(s, -SMITHY.fee, 'smith');
  for (const [m, kg] of Object.entries(R.metal || {})) s.metal[m] = metalKg(m, s.metal[m] - kg);
  for (const [m, kg] of Object.entries(R.gem || {})) takeOre(s, m, kg);
  if (R.char) s.charcoal = kg1(s.charcoal - R.char);
  s.work = R.how ? newCraft(key, R.base ? takeGood(s, R.base) : null) : newForge(key);
  settle(s);
  return { ok: true };
}
// 벼리는 쇠: 마디마다 열(seg)과, 앞뒤 두 면의 남은 두께(cells[면][마디] = 망치질 수). hx = 망치 자리(모루) 또는 불 한가운데에 놓인 자리(화덕), 0~1
const newForge = (key) => {
  const R = RECIPES[key], N = R.parts, n = (i) => r4((R.hits / N / 2) * (i % 2 ? 1.12 : 0.92));
  return { kind: 'forge', stage: 'cold', key, T: 0.2, F: 0.4, seg: new Array(N).fill(0.2), side: 0, hx: 0.5, clock: 0, last: null, run: 0, good: 0, hit: 0, over: 0,
    cells: [0, 1].map(() => Array.from({ length: N }, (_, i) => ({ n: n(i), left: n(i) }))) };
};
const segMean = (w) => r4(w.seg.reduce((a, b) => a + b, 0) / w.seg.length);
const sum = (a, f) => a.reduce((q, c) => q + f(c), 0);
export const forgeProg = (w) => (isCraft(w) ? craftProg(w) : 1 - sum(w.cells.flat(), (c) => c.left) / sum(w.cells.flat(), (c) => c.n));
export const sideDone = (w, k = w.side) => w.cells[k].every((c) => c.left === 0);
export const forgeCold = (w) => Math.max(...w.seg) < warmOf(w).min;   // 다 굳었다
// 망치 자리(모루)·쇠 놓는 자리(화덕)를 옮긴다: dx = -1~1
export function workSlide(s, dx, dt) { const w = s.work; if (w && w.kind === 'forge') workAimAt(s, w.hx + dx * FORGE.slide * dt); }
export function workAimAt(s, x) { const w = s.work; if (w && w.kind === 'forge') w.hx = r4(Math.max(0.02, Math.min(0.98, x))); }
// 화덕 ↔ 모루
export function workCarry(s) {
  const w = s.work;
  if (!w || w.kind !== 'forge' || !atWork(s) || !['heat', 'strike'].includes(w.stage)) return { ok: false };
  rested(w); w.last = null; w.run = 0;
  w.stage = w.stage === 'heat' ? 'strike' : 'heat';
  faceWork(s);
  return { ok: true, to: w.stage };
}
export function workFlip(s) {
  const w = s.work;
  if (!w || w.kind !== 'forge' || w.stage !== 'strike' || !atWork(s)) return { ok: false };
  w.side = 1 - w.side; w.last = null;
  return { ok: true, side: w.side };
}
// 망치질 한 번. 제대로(good) = 잘 단 곳을, 바로 앞 자리와 다른 데로, 아직 두꺼운 마디에
function hammerStrike(s) {
  const w = s.work;
  if (forgeCold(w)) { workCarry(s); return { ok: true, did: 'back' }; }
  if (s.player.cool > 0) return { ok: false, why: 'cool' };
  if (s.stamina < FORGE.cost) return { ok: false, why: 'tired' };
  spend(s, FORGE.cost);
  s.player.cool = FORGE.strikeCool;
  const N = w.seg.length, row = w.cells[w.side], i = Math.min(N - 1, Math.floor(w.hx * N)), b = row[i], T = w.seg[i], L = w.last, H = warmOf(w);
  const cold = T < H.min, flat = b.left <= 0;
  const only = row.every((c, j) => j === i || c.left === 0);   // 이 마디만 남았으면 거푸 쳐도 된다
  const same = !flat && !only && !!L && Math.abs(L.x - w.hx) * N < FORGE.same;
  const good = !cold && !flat && !same && T >= H.good && T <= H.burn;
  const gap = L ? w.clock - L.t : 0;
  w.run = good && gap >= FORGE.beat[0] && gap <= FORGE.beat[1] ? Math.min(6, w.run + 1) : 0;
  w.last = { x: w.hx, t: w.clock };
  w.hit++; if (good) w.good++;
  const res = { ok: true, did: 'strike', T, i, x: w.hx, good, cold, flat, same, run: w.run };
  w.seg[i] = r4(T - 0.012);
  if (!cold && !flat) {
    const gain = (good ? 1.25 + 0.06 * w.run : 0.6) * (0.5 + 0.55 * (T + FORGE.good - H.good)) * (0.8 + 0.3 * skillOf(s, 'smith').power) * hungerK(s);
    const hitCell = (c, g) => { if (!c || c.left <= 0) return; c.left = r4(Math.max(0, c.left - g)); if (c.left < 0.2) c.left = 0; };
    hitCell(b, gain);
    // 망치 면이 넓어 옆 마디도 조금 눌린다
    const u = w.hx * N - i; hitCell(row[u > 0.5 ? i + 1 : i - 1], gain * 0.3);
    res.partDone = b.left === 0;
  }
  res.skillUp = gainSkill(s, 'smith', good ? 0.2 : 0.06);
  if (sideDone(w)) {
    if (sideDone(w, 1 - w.side)) {
      if (RECIPES[w.key].metal.iron && !RECIPES[w.key].soft) { w.stage = 'quench'; w.T = Math.max(w.T, 0.88); w.seg.fill(w.T); res.shaped = true; }
      else Object.assign(res, finishForge(s, true, 'strike'));
    } else res.sideDone = true;
  }
  return res;
}
// 품질 0~3: 제대로 친 비율. 오래 태웠거나 담금질을 놓치면 한 단계씩 내려가고, 숙련이 모자라면 높은 품질은 안 나온다
export function forgeQuality(w, lv, quench = true) {
  const k = w.hit ? w.good / w.hit : 0;
  let q = QUALITY.reduce((a, Q, i) => (k >= Q.at ? i : a), 0) - (w.over > 1.2 ? 1 : 0) - (quench ? 0 : 1);
  while (q > 0 && lv < QUALITY[q].lv) q--;
  return Math.max(0, q);
}
const finishForge = (s, quench, did) => ({ ...finishMake(s, forgeQuality(s.work, s.skills.smith.lv, quench), did), quench });
/** 다 만들었다: 품질 q로 물건이나 내 연장이 된다 */
function finishMake(s, q, did) {
  const w = s.work, R = RECIPES[w.key], g = R.gives || {};
  if (g.pick) { s.pickQ = g.pick >= s.pick ? q : s.pickQ; s.pick = Math.max(s.pick, g.pick); }
  if (g.axe) s.tools.axe = Math.max(s.tools.axe, g.axe);
  if (R.sell) addGood(s, w.key, q);
  s.stats.forged = (s.stats.forged || 0) + 1; (s.stats.made ||= {})[w.key] = (s.stats.made[w.key] || 0) + 1;
  s.work = null;
  return { ok: true, did, done: w.key, q, levelUp: gainXp(s, Math.round(4 + R.hits / 2)), skillUp: gainSkill(s, 'smith', (1 + R.hits * 0.12) * (1 + q * 0.2)) };
}
/** 물건 넣고 꺼내기 (꺼낼 때는 가장 잘된 것부터, 그 품질을 돌려준다) */
export function addGood(s, key, q) { s.goods[key] = (s.goods[key] || 0) + 1; s.qual ||= {}; (s.qual[key] ||= [0, 0, 0, 0])[q]++; }
export function takeGood(s, key) {
  const Q = (s.qual && s.qual[key]) || []; let q = 3; while (q > 0 && !(Q[q] > 0)) q--; if (Q[q] > 0) Q[q]--;
  if (--s.goods[key] <= 0) { delete s.goods[key]; if (s.qual) delete s.qual[key]; } return q;
}
// 하던 일 그만두기: 벼리거나 붓던 쇠는 도로 덩이로, 물리려던 반지도 돌아온다. 갈던 돌은 잃는다(한 번도 안 갈았으면 돌아온다). 가마는 불을 지피기 전이면 넣은 것을 다 돌려받고, 지핀 뒤면 광석을 잃는다
export function abandonWork(s) {
  const w = s.work;
  if (!w) return { ok: false };
  const R = w.key ? RECIPES[w.key] : {}, back = w.kind === 'grind' ? !w.all && !w.taps : w.stage === 'cold';
  for (const [m, kg] of Object.entries(R.metal || {})) s.metal[m] = metalKg(m, (s.metal[m] || 0) + kg);
  if (R.base) addGood(s, R.base, w.base || 0); if (back) for (const [m, kg] of Object.entries(R.gem || {})) addLump(s, m, kg, 1);
  if (back) {
    uncoin(s, SMITHY.fee, 'smith');
    if (R.char) s.charcoal = kg1(s.charcoal + R.char);
    if (w.lumps) { s.ores.push(...w.lumps); s.charcoal = kg1(s.charcoal + w.char); }
  }
  s.work = null;
  return { ok: true, kind: w.kind, back };
}
// 벼린 물건 값: 품질만큼 (품질 기록이 없는 옛 물건은 거친 것으로 친다)
export const goodsValue = (s, key) => {
  const n = s.goods[key] || 0, Q = (s.qual && s.qual[key]) || [];
  let left = n, v = 0;
  for (let q = 3; q > 0; q--) { const c = Math.min(left, Q[q] || 0); v += c * QUALITY[q].k; left -= c; }
  return Math.round(RECIPES[key].sell * (v + left));
};
export function sellGoods(s, key) {
  const n = s.goods[key] || 0, R = RECIPES[key];
  if (!n || !R || !R.sell) return { ok: false };
  const gain = goodsValue(s, key);
  coin(s, gain, 'goods');
  s.stats.earned = (s.stats.earned || 0) + gain;
  delete s.goods[key];
  if (s.qual) delete s.qual[key];
  return { ok: true, gain, n };
}
// 옛 방식으로 하던 대장간 일을 새 단계로 옮긴다
function fixWork(s) {
  // 잘 벼린 것(옛 fine) → 품질 2
  if (s.fine) { s.qual = s.qual || {}; for (const [k, n] of Object.entries(s.fine)) s.qual[k] = [0, 0, n, 0]; delete s.fine; }
  const w = s.work;
  if (!w) return;
  rested(w); dropHand(w);
  if (isCraft(w)) return;
  if (w.kind === 'forge') {
    if (w.cells) return;
    const k = w.bar ? 1 - sum(w.bar, (b) => b.left) / sum(w.bar, (b) => b.n) : Math.min(1, w.prog / w.work);
    s.work = newForge(w.key);
    for (const c of s.work.cells.flat()) c.left = r4(c.left * (1 - k * 0.9));
    if (w.stage !== 'cold') Object.assign(s.work, { stage: 'heat', F: 0.45, away: w.away });
    return;
  }
  if (w.stage) return;
  const k = Math.min(1, w.prog / w.need), need = Math.round(SMELT.need(w.w));
  s.work = { kind: 'smelt', stage: 'burn', metal: w.metal, w: w.w, out: w.out, T: w.T, v: 0, prog: r4(k * need), need, hot: 0, fed: k >= SMELT.charge, tapped: k >= SMELT.slag };
}

// ---- 저장 ----
export const serialize = (s) => JSON.stringify(s);
export function deserialize(text) {
  const s = JSON.parse(text);
  if (!s || !s.player || !(Number.isInteger(s.v) && s.v >= 1 && s.v <= SAVE_V)) throw new Error('지원하지 않는 저장');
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
  if (s.v === 13) {
    // 14판: 채석장(마을 동쪽 밖)·썰매
    s.beds = {}; s.sled = null;
    s.v = 14;
  }
  if (s.v === 14) {
    // 15판: 숲(벌목)·집 짓기·연장·생활 숙련. 실려 있던 돌 썰매는 돌 짐
    if (s.sled) s.sled.kind = 'stone';
    Object.assign(s, { trees: FO.genForest(s.seed), logs: [], house: null, store: [], tools: { axe: 0, saw: false, adze: false }, skills: { fell: { lv: 1, xp: 0 }, carp: { lv: 1, xp: 0 } } });
    s.v = 15;
  }
  if (s.v === 15) {
    // 16판: 숯가마·제련·단조·대장일 숙련. 숯가마 자리의 나무는 치운다
    Object.assign(s, { charcoal: 0, kiln: null, metal: {}, goods: {}, work: null });
    s.skills.smith = { lv: 1, xp: 0 };
    s.trees = s.trees.filter((t) => !FO.nearKiln(t.x, t.z));
    s.logs = s.logs.filter((L) => !FO.nearKiln(L.x, L.z));
    s.v = 16;
  }
  if (s.v === 16) {
    // 17판: 하루 시계
    s.clock = CLOCK.start;
    s.v = 17;
  }
  if (s.v === 17) {
    // 18판: 산나물·버섯·뿌리 채집과 부엌
    Object.assign(s, { herbs: HB.genHerbs(s.seed, s.trees), basket: [], gather: null, kitchen: { pot: 0, hold: {}, on: null, made: {}, pack: [] }, buff: null });
    s.tools.hoe = 0; s.skills.herb = { lv: 1, xp: 0 }; s.skills.cook = { lv: 1, xp: 0 };
    s.v = 18;
  }
  if (s.v === 18) {
    // 19판: 길쌈(모시밭·베틀·옷). 모시밭과 평상 자리에 났던 도라지는 옆 풀밭으로
    s.cloth = newCloth(); s.cool = 0; s.tools.sickle = 0; s.skills.weave = { lv: 1, xp: 0 }; HB.moveOld(s.herbs);
    s.v = 19;
  }
  if (s.v === 19) {
    // 20판: 가지치기·장작터(짧게 켜고 쪼개 쌓기). 그 자리에 있던 나무·토막은 치우고 약초는 옮긴다. 가마에 쌓아 둔 통나무는 장작으로 친다
    s.wood = newWood();
    s.trees = s.trees.filter((t) => t.st === 'fall' || t.st === 'down' || !FO.nearYard(t.x, t.z));
    for (const t of s.trees) if (t.st === 'down') t.limb = FO.LIMBS[t.sp];
    for (const L of s.logs) if (FO.nearYard(L.x, L.z)) { L.x = r4(9.9 + (L.id % 5) * 0.5); L.z = 24.3; }
    HB.moveAside(s.herbs, s.trees);
    s.v = 20;
  }
  if (s.v === 20) {
    // 21판: 층마다 바위와 나는 것이 바뀌고(주석·은·석류석이 생겼다) 값도 바뀌었다. 지닌 원석·금덩이·벼린 물건은 옛 값만큼 남긴다: 싸진 것은 모자란 만큼 돈으로, 비싸진 것은 무게를 줄인다
    const OLD = { iron: 165, crystal: 220, gold: 600, emerald: 1200, ruby: 1400, sapphire: 1600, diamond: 3600 }, MADE = { nails: 150, hoe: 200, sickle: 250 };
    for (const L of [...s.ores, ...s.store]) {
      const a = OLD[L.item], b = ITEMS[L.item].value; if (!a) continue;
      const v = pure(L) * a; if (b > a) L.w = Math.max(0.1, kg1(L.w * a / b)); s.money += Math.max(0, Math.round(v - pure(L) * b));
    }
    for (const [k, v] of Object.entries(MADE)) s.money += (s.goods[k] || 0) * Math.max(0, v - RECIPES[k].sell);
    // 금은 이제 원석에서 아주 조금 나와 g으로 센다
    if (s.metal.gold) s.metal.gold = metalKg('gold', s.metal.gold * 0.024); if (s.work && s.work.metal === 'gold') s.work.out = metalKg('gold', s.work.out * 0.024);
    s.orders = [];
    // 순은 이제 우리지 않고 데쳐서 볶는다: 우리던 것과 하던 옛 요리는 다래끼로 돌려준다
    { const k = s.kitchen, back = (h, g) => s.basket.push({ k: h, g, q: 0.7, d: s.day }); if (k.soak) back('gosari', 80); delete k.soak; delete k.made.blanch;
      if (k.on && ['blanch', 'gosa', 'gui'].includes(k.on.dish)) { back(k.on.dish === 'gui' ? 'deodeok' : 'gosari', k.on.dish === 'gui' ? 90 : 80); k.on = null; } }
    s.herbs = HB.genHerbs(s.seed, s.trees);      // 파스닙은 볕 드는 빈터에 난다: 들풀이 제자리에 새로 돋는다
    if (s.where === 'mine') enterFloor(s, s.floor);      // 갱 안에서 저장했으면 그 층을 새로 판다
    s.v = 21;
  }
  if (s.v === 21) {
    // 22판: 돈 장부·재고 선반·가족 살림. 지닌 물건은 그대로 제자리에 둔다
    Object.assign(s, { book: [], stocks: {}, family: null });
    s.v = 22;
  }
  if (s.v === 22) {
    // 23판: 누나의 집 이야기와 고용. 옛 이야기를 하던 저장은 옛 이야기를 잇는다
    Object.assign(s, { life: null, job: null });
    s.v = 23;
  }
  // 나무꾼 자리에 나 있던 나무는 치운다 (예전 숲에는 그 자리를 비우는 규칙이 없었다)
  s.trees = s.trees.filter((t) => !((t.st === 'up' || t.st === 'stump') && FO.nearWork(t.x, t.z)));
  // 마을 지도는 저장하지 않은 최신 것으로 (채석장이 붙었다)
  if (s.where === 'village') {
    s.map = VILLAGE.map; s.stations = VILLAGE.stations.map((x) => ({ ...x }));
    // 새로 생긴 집·우물 자리에 서 있던 저장은 마을 한가운데로
    if (blocked(s, s.player.x, s.player.z)) Object.assign(s.player, VILLAGE.spawn);
  }
  s.dig = null; s.gather = null;
  fillOrders(s);
  fixWork(s);
  return s;
}
