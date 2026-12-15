// 의식주 — 광산 규칙 (순수: DOM·Three.js 없음)
import {
  ITEMS, ORES, PICKS, BAGS, MONSTERS, SWING_COST, SWING_TIME, SPEED, REACH, RADIUS, NODE_RADIUS, CHECKPOINT,
  HURT_TIME, CRIT_MULT, xpNeed, levelBonus,
} from './data.mjs';
import { VILLAGE, genFloor, hash, isWall, rng, oreTable } from './world.mjs';

export function createState(seed = 1) {
  const s = {
    v: 2,
    seed: seed >>> 0,
    roll: 0,
    money: 0,
    inv: {},
    pick: 1,
    bag: 1,
    level: 1,
    xp: 0,
    stamina: levelBonus(1).stamina,
    hp: levelBonus(1).hp,
    deepest: 1,
    visits: 0,
    where: 'village',
    floor: 0,
    map: null,
    stations: [],
    nodes: [],
    monsters: [],
    orders: [],
    player: { x: 0, z: 0, face: Math.PI, cool: 0, hurt: 0 },
    nextId: 1,
    stats: { mined: 0, swings: 0, earned: 0, kills: 0, faints: 0, chests: 0, orders: 0 },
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
export const maxHp = (s) => levelBonus(s.level).hp;
export const critChance = (s) => levelBonus(s.level).crit;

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
    s.hp = maxHp(s);
    s.stamina = Math.min(maxStamina(s), s.stamina + 20);
  }
  return ups;
}

// ---- 장소 이동 ----
export function goVillage(s, start = false, at = null) {
  s.where = 'village';
  s.floor = 0;
  s.map = VILLAGE.map;
  s.stations = VILLAGE.stations.map((x) => ({ ...x }));
  s.nodes = [];
  s.monsters = [];
  const p = at || (start ? VILLAGE.spawn : VILLAGE.mineFront);
  Object.assign(s.player, { x: p.x, z: p.z, face: start ? Math.PI : 0, cool: 0, hurt: 0 });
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
  s.monsters = f.monsters.map((m) => ({ ...m, id: s.nextId++, hp: MONSTERS[m.type].hp, stun: 0, dirT: 0, dx: 0, dz: 0, chase: false }));
  Object.assign(s.player, { x: f.spawn.x, z: f.spawn.z, face: 0, cool: 0, hurt: 0 });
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

function blockedFor(s, x, z, rad, ghost = false) {
  if (hitsWall(s.map, x, z, rad)) return true;
  if (ghost) return false;
  return solids(s).some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + rad) ** 2);
}

export const blocked = (s, x, z) => blockedFor(s, x, z, RADIUS);

// 몸 하나를 벽·덩이에 미끄러지며 옮긴다
function slide(s, body, mx, mz, rad, ghost) {
  let moved = false;
  if (!blockedFor(s, body.x + mx, body.z, rad, ghost)) { body.x += mx; moved = true; }
  if (!blockedFor(s, body.x, body.z + mz, rad, ghost)) { body.z += mz; moved = true; }
  return moved;
}

export function move(s, dx, dz, dt) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const p = s.player;
  const step = Math.min(SPEED * dt, 0.3);
  const mx = (dx / len) * step, mz = (dz / len) * step;
  p.face = Math.atan2(mx, mz);
  return slide(s, p, mx, mz, RADIUS, false);
}

// ---- 캐기·싸우기 ----
export function distTo(s, o) {
  return Math.hypot(o.x - s.player.x, o.z - s.player.z);
}

export function inReach(s, n) {
  return distTo(s, n) <= REACH + NODE_RADIUS * 0.5;
}

const monReach = (s, m) => distTo(s, m) <= REACH + MONSTERS[m.type].radius;

function facingScore(s, o) {
  const p = s.player;
  const a = Math.atan2(o.x - p.x, o.z - p.z);
  let diff = Math.abs(a - p.face) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return distTo(s, o) + diff * 0.8;
}

// 손이 닿는 것 중 바라보는 쪽에 가까운 것. 몬스터를 먼저 노린다.
export function targetMonster(s) {
  let best = null, bs = Infinity;
  for (const m of s.monsters) {
    if (!monReach(s, m)) continue;
    const sc = facingScore(s, m);
    if (sc < bs) { best = m; bs = sc; }
  }
  return best;
}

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

function damage(s) {
  const crit = rand(s) < critChance(s);
  return { dmg: Math.ceil(pickOf(s).power * (crit ? CRIT_MULT : 1)), crit };
}

export function swing(s, id = null) {
  const p = s.player;
  if (p.cool > 0) return { type: 'cool' };
  let m = null, n = null;
  if (id != null) {
    m = s.monsters.find((x) => x.id === id && monReach(s, x)) || null;
    if (!m) n = s.nodes.find((x) => x.id === id && inReach(s, x)) || null;
    if (!m && !n) m = targetMonster(s);
  } else {
    m = targetMonster(s);
    if (!m) n = targetNode(s);
  }
  p.cool = SWING_TIME;
  if (m) return hitMonster(s, m);
  if (!n) return { type: 'miss' };
  p.face = Math.atan2(n.x - p.x, n.z - p.z);
  const why = canMine(s, n);
  if (why) return { type: why, node: n };
  s.stamina -= SWING_COST;
  s.stats.swings += 1;
  const { dmg, crit } = damage(s);
  n.hp -= dmg;
  if (n.hp > 0) return { type: 'hit', node: n, crit };
  const o = ORES[n.type];
  let count = o.drop[0] + Math.floor(rand(s) * (o.drop[1] - o.drop[0] + 1));
  if (n.big) count *= 4;
  const got = addItem(s, o.item, count);
  s.nodes = s.nodes.filter((x) => x !== n);
  s.stats.mined += 1;
  const levelUp = gainXp(s, o.xp * (n.big ? 3 : 1));
  return { type: 'break', node: n, item: o.item, count: got, lost: count - got, crit, levelUp };
}

function hitMonster(s, m) {
  const p = s.player;
  p.face = Math.atan2(m.x - p.x, m.z - p.z);
  if (s.stamina < SWING_COST) return { type: 'tired', mon: m };
  s.stamina -= SWING_COST;
  s.stats.swings += 1;
  const { dmg, crit } = damage(s);
  m.hp -= dmg;
  m.stun = 0.5;
  const d = Math.max(0.01, distTo(s, m));
  const md = MONSTERS[m.type];
  slide(s, m, ((m.x - p.x) / d) * 0.7, ((m.z - p.z) / d) * 0.7, md.radius, md.fly);
  if (m.hp > 0) return { type: 'hitMon', mon: m, crit };
  s.monsters = s.monsters.filter((x) => x !== m);
  s.stats.kills += 1;
  const got = addItem(s, md.drop, 1);
  const levelUp = gainXp(s, md.xp);
  return { type: 'kill', mon: m, item: md.drop, count: got, lost: 1 - got, crit, levelUp };
}

// ---- 시간 흐름: 몬스터·맞기. 일어난 일을 돌려준다 ----
export function tick(s, dt) {
  const p = s.player;
  p.cool = Math.max(0, p.cool - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  const events = [];
  if (s.where !== 'mine') return events;
  for (const m of s.monsters) {
    const md = MONSTERS[m.type];
    if (m.stun > 0) { m.stun -= dt; continue; }
    const d = distTo(s, m);
    m.chase = d < md.sight;
    let dx, dz;
    if (m.chase) {
      dx = p.x - m.x; dz = p.z - m.z;
    } else {
      m.dirT -= dt;
      if (m.dirT <= 0) {
        m.dirT = 1 + rand(s) * 2;
        const a = rand(s) * Math.PI * 2;
        const idle = rand(s) < 0.4;
        m.dx = idle ? 0 : Math.cos(a); m.dz = idle ? 0 : Math.sin(a);
      }
      dx = m.dx; dz = m.dz;
    }
    const len = Math.hypot(dx, dz);
    if (len > 1e-6) {
      const sp = md.speed * (m.chase ? 1 : 0.5) * dt;
      if (!slide(s, m, (dx / len) * sp, (dz / len) * sp, md.radius, md.fly) && !m.chase) m.dirT = 0;
    }
    if (d < md.radius + RADIUS + 0.12 && p.hurt <= 0) {
      s.hp -= md.dmg;
      p.hurt = HURT_TIME;
      const k = Math.max(0.01, d);
      slide(s, p, ((p.x - m.x) / k) * 0.8, ((p.z - m.z) / k) * 0.8, RADIUS, false);
      m.stun = 0.6;
      events.push({ type: 'hurt', dmg: md.dmg, mon: m });
      if (s.hp <= 0) { events.push({ type: 'faint', lost: faint(s) }); break; }
    }
  }
  return events;
}

// 기절: 가방의 절반을 잃고 집 앞에서 깨어난다
export function faint(s) {
  const lost = {};
  for (const [k, n] of Object.entries(s.inv)) {
    const l = Math.ceil(n / 2);
    lost[k] = l;
    s.inv[k] = n - l;
    if (!s.inv[k]) delete s.inv[k];
  }
  s.stats.faints += 1;
  s.hp = maxHp(s);
  goVillage(s, false, { x: 5.5, z: 10 });
  return lost;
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
  s.hp = maxHp(s);
  return { ok: true };
}

export function openChest(s, st) {
  if (!st || st.type !== 'chest' || st.opened) return { ok: false };
  st.opened = true;
  s.stats.chests += 1;
  const money = 15 * s.floor + Math.floor(rand(s) * 10 * s.floor);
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
  const pool = [
    ...Object.values(ORES).filter((o) => o.item !== 'stone' && o.floor <= s.deepest).map((o) => o.item),
    ...Object.values(MONSTERS).filter((m) => m.floor <= s.deepest).map((m) => m.drop),
  ];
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
  if (!s || !s.player || (s.v !== 1 && s.v !== 2)) throw new Error('지원하지 않는 저장');
  if (s.v === 1) {
    // 1판 저장: 레벨·체력·몬스터·의뢰가 없다
    Object.assign(s, { v: 2, level: 1, xp: 0, hp: levelBonus(1).hp, monsters: [], orders: [] });
    s.player.hurt = 0;
    Object.assign(s.stats, { kills: 0, faints: 0, chests: 0, orders: 0 });
    if (s.where === 'mine') goVillage(s);
    else s.stations = VILLAGE.stations.map((x) => ({ ...x }));
    fillOrders(s);
  }
  return s;
}
