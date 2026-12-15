// 의식주 — 광산 규칙 (순수: DOM·Three.js 없음)
import {
  ITEMS, ORES, PICKS, BAGS, QUALITY, TOOLS, FACE_W, FACE_H, STAB_MAX, SPEED, REACH, RADIUS, NODE_RADIUS, CHECKPOINT,
  xpNeed, levelBonus,
} from './data.mjs';
import { VILLAGE, genFloor, hash, isWall, rng, oreTable } from './world.mjs';

export function createState(seed = 1) {
  const s = {
    v: 5,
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
  if (s.stamina < TOOLS.chisel.stamina) return 'tired';
  if (bagSpace(s) <= 0) return 'full';
  return null;
}

// ---- 채굴: 암벽 한 면을 한 겹씩 깎아 묻힌 원석을 파낸다 ----
// 면 = FACE_W × FACE_H 칸. 칸마다 암층 d겹(겉 풍화층은 1번, 아래 암반은 rockHp번 쳐야 한 겹 벗겨짐)
// 원석(piece)은 맨 아래에 묻혀 있고, 덮은 칸이 모두 벗겨지면 손에 들어온다.
// 도구: 두드리기(밑에 원석이 있는지 소리로 앎) · 정(한 칸 1씩, 원석을 안 다침) · 곡괭이(넓고 세지만 드러난 원석을 깨뜨림)
// 칠 때마다 균열(stab)이 쌓이고 STAB_MAX에 닿으면 무너져 남은 원석을 잃는다.
export const digNode = (s) => (s.dig ? s.nodes.find((n) => n.id === s.dig.id) || null : null);
const depthOf = (o) => (o.tier === 1 ? 2 : 3);
function layerHp(o, f, i) {
  const c = f.cells[i];
  if (c.d <= 0) return 0;
  const top = c.d === f.D;
  return (top ? 1 : o.rockHp) * (c.hard && !top ? 2 : 1);
}
function makeFace(s, n) {
  const o = ORES[n.type], W = FACE_W, H = FACE_H, D = depthOf(o);
  const f = { w: W, h: H, D, cells: [], owner: new Array(W * H).fill(-1), pieces: [], stab: 0, marks: {} };
  for (let i = 0; i < W * H; i++) f.cells.push({ d: D, hp: 1, hard: false });
  for (let k = 3 + Math.floor(rand(s) * 4); k > 0; k--) f.cells[Math.floor(rand(s) * W * H)].hard = true;
  const range = (a) => a[0] + Math.floor(rand(s) * (a[1] - a[0] + 1));
  const np = range(o.pieces) + (n.big ? 2 : 0);
  for (let p = 0, tries = 0; p < np && tries < 200; tries++) {
    const x = 1 + Math.floor(rand(s) * (W - 2)), y = 1 + Math.floor(rand(s) * (H - 2));
    const start = y * W + x;
    if (f.owner[start] >= 0) continue;
    const size = range(o.size) + (n.big ? 1 : 0);
    const cells = [start];
    f.owner[start] = p;
    for (let g = 0; cells.length < size && g < 40; g++) {
      const c = cells[Math.floor(rand(s) * cells.length)];
      const dir = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rand(s) * 4)];
      const nx = (c % W) + dir[0], ny = ((c / W) | 0) + dir[1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (f.owner[ni] >= 0) continue;
      f.owner[ni] = p;
      cells.push(ni);
    }
    f.pieces.push({ cells, dmg: 0, got: false });
    p++;
  }
  return f;
}

// 덩이 앞에서 채굴을 시작한다 (아직 아무것도 얻지 않음)
export function beginDig(s, id = null) {
  const p = s.player;
  const n = id != null ? s.nodes.find((x) => x.id === id && inReach(s, x)) || null : targetNode(s);
  if (!n) return { type: 'miss' };
  p.face = Math.atan2(n.x - p.x, n.z - p.z);
  const why = canMine(s, n);
  if (why) return { type: why, node: n };
  if (!n.face) n.face = makeFace(s, n);
  s.dig = { id: n.id };
  return { type: 'start', node: n };
}

export function cancelDig(s) { s.dig = null; }

const near8 = (f, i) => {
  const x = i % f.w, y = (i / f.w) | 0, out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < f.w && ny < f.h) out.push(ny * f.w + nx);
  }
  return out;
};
const near4 = (f, i) => near8(f, i).filter((j) => (j % f.w) === (i % f.w) || ((j / f.w) | 0) === ((i / f.w) | 0));

// 한 칸을 깎는다. rough = 곡괭이(드러난 원석이나 남은 힘이 원석에 닿으면 깨뜨림)
function chip(f, o, i, dmg, rough, res) {
  const c = f.cells[i], own = f.owner[i];
  const ore = own >= 0 && !f.pieces[own].got ? f.pieces[own] : null;
  if (c.d === 0) {
    if (rough && ore) { ore.dmg += 1; res.damaged.push(own); }
    return;
  }
  while (dmg > 0 && c.d > 0) {
    const k = Math.min(dmg, c.hp);
    c.hp -= k; dmg -= k;
    if (c.hp <= 0) { c.d -= 1; c.hp = layerHp(o, f, i); res.layers += 1; }
  }
  if (rough && dmg > 0 && ore) { ore.dmg += 1; res.damaged.push(own); }
  res.changed.push(i);
}

export function digHit(s, tool, x, y) {
  const n = digNode(s), T = TOOLS[tool];
  if (!n || !T) return { type: 'none' };
  const f = n.face, o = ORES[n.type];
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return { type: 'none' };
  if (s.player.cool > 0) return { type: 'cool' };
  if (s.stamina < T.stamina) return { type: 'tired', node: n };
  if (bagSpace(s) <= 0) return { type: 'full', node: n };
  const i = y * f.w + x;
  s.player.cool = T.cool;
  s.stamina -= T.stamina;
  s.stats.swings += 1;
  f.stab = Math.min(STAB_MAX, f.stab + T.shock * (1 - levelBonus(s.level).steady));
  const res = { type: 'hit', tool, x, y, node: n, changed: [], damaged: [], found: [], layers: 0, hard: f.cells[i].hard && f.cells[i].d < f.D };
  if (tool === 'tap') {
    const own = f.owner[i];
    const mark = own >= 0 && !f.pieces[own].got ? 'ore' : near8(f, i).some((j) => f.owner[j] >= 0 && !f.pieces[f.owner[j]].got) ? 'near' : 'none';
    f.marks[i] = mark;
    res.mark = mark;
  } else if (tool === 'chisel') {
    if (f.cells[i].d === 0) res.type = 'bare';
    else chip(f, o, i, 1, false, res);
  } else {
    const power = pickOf(s).power;
    chip(f, o, i, power + 1, true, res);
    for (const j of near4(f, i)) chip(f, o, j, Math.ceil(power / 2), true, res);
  }
  // 덮개가 모두 벗겨진 원석은 손에 넣는다
  f.pieces.forEach((pc, k) => {
    if (pc.got || pc.cells.some((c) => f.cells[c].d > 0)) return;
    pc.got = true;
    const q = Math.min(QUALITY.length - 1, pc.dmg);
    const count = Math.max(1, Math.round(pc.cells.length * QUALITY[q].mult));
    const got = addItem(s, o.item, count);
    res.found.push({ piece: k, item: o.item, size: pc.cells.length, quality: q, count: got, lost: count - got, value: got * ITEMS[o.item].value });
    res.levelUp = (res.levelUp || 0) + gainXp(s, Math.ceil(o.xp * pc.cells.length * (q === 0 ? 1.5 : 1)));
  });
  if (f.pieces.every((pc) => pc.got)) {
    res.done = true;
    s.nodes = s.nodes.filter((x) => x !== n);
    s.dig = null;
    s.stats.mined += 1;
  } else if (f.stab >= STAB_MAX) {
    res.collapse = true;
    res.lost = f.pieces.filter((pc) => !pc.got).length;
    s.nodes = s.nodes.filter((x) => x !== n);
    s.dig = null;
  }
  return res;
}

// 화면에 그릴 채굴 상태 (face는 그대로 읽기만)
export function digView(s) {
  const n = digNode(s);
  if (!n) return null;
  const f = n.face;
  return { id: n.id, type: n.type, face: f, stab: f.stab / STAB_MAX, cool: s.player.cool, left: f.pieces.filter((p) => !p.got).length, total: f.pieces.length };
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
  if (!s || !s.player || ![1, 2, 3, 4, 5].includes(s.v)) throw new Error('지원하지 않는 저장');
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
  s.dig = null;
  fillOrders(s);
  return s;
}
