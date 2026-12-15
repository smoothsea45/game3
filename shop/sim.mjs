// 의식주 — 순수 규칙 모듈 (DOM·Three.js 없음, node --test로 검증)
// 좌표: 칸 (x, z) 의 중심은 (x + 0.5, z + 0.5). 마을 문은 남쪽 가장자리 밖.

export const GRID = 12;
export const DAY = 120;            // 하루 길이(초)
export const NIGHT_FROM = 0.7;     // 하루 중 이 비율부터 밤
export const GATE = { x: GRID / 2, z: GRID + 1.5 };
export const WALK = 1.6;           // 손님 걸음(칸/초)
export const MAX_LEVEL = 3;

export const RES = {
  grain: '곡식',
  cotton: '목화',
  wood: '목재',
};

export const NEEDS = {
  food: { name: '식', label: '배고픔', icon: '🍞' },
  cloth: { name: '의', label: '옷', icon: '👕' },
  rest: { name: '주', label: '잠자리', icon: '🛏️' },
};

export const BUILDINGS = {
  field:  { name: '밭',     group: '재료', cost: { gold: 20 },           makes: 'grain',  every: 6,  amount: 2, upkeep: 1 },
  cotton: { name: '목화밭', group: '재료', cost: { gold: 30 },           makes: 'cotton', every: 8,  amount: 2, upkeep: 1 },
  lumber: { name: '벌목장', group: '재료', cost: { gold: 40 },           makes: 'wood',   every: 10, amount: 2, upkeep: 2 },
  diner:  { name: '식당',   group: '식',   cost: { gold: 60, wood: 4 },  need: 'food',  uses: { grain: 1 },  price: 6,  serve: 3,  slots: 2, upkeep: 3 },
  tailor: { name: '옷가게', group: '의',   cost: { gold: 80, wood: 4 },  need: 'cloth', uses: { cotton: 2 }, price: 15, serve: 5,  slots: 1, upkeep: 3 },
  inn:    { name: '여관',   group: '주',   cost: { gold: 100, wood: 8 }, need: 'rest',  uses: {},            price: 10, serve: 18, slots: 2, upkeep: 4 },
};

export const FOLK = [
  { kind: 'human',  name: '사람',   height: 1.0 },
  { kind: 'elf',    name: '요정',   height: 1.1 },
  { kind: 'dwarf',  name: '난쟁이', height: 0.75 },
  { kind: 'goblin', name: '도깨비', height: 0.9 },
];

export const GOALS = [
  { text: '밭과 식당을 하나씩 짓기', done: (s) => has(s, 'field') && has(s, 'diner'), reward: 40 },
  { text: '손님 10명 대접하기', done: (s) => s.stats.served >= 10, reward: 60 },
  { text: '목화밭과 옷가게 짓기', done: (s) => has(s, 'cotton') && has(s, 'tailor'), reward: 80 },
  { text: '여관 짓기', done: (s) => has(s, 'inn'), reward: 100 },
  { text: '평판 40 올리기', done: (s) => s.rep >= 40, reward: 150 },
  { text: '건물 하나를 3단계로 올리기', done: (s) => s.buildings.some((b) => b.level >= MAX_LEVEL), reward: 200 },
  { text: '금화 1000 모으기', done: (s) => s.gold >= 1000, reward: 0 },
];

// 받침에 맞는 조사: j('식당', '이', '가') → '식당이'
export function j(word, withFinal, without) {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (c >= 0 && c < 11172 && c % 28 ? withFinal : without);
}

const has = (s, type) => s.buildings.some((b) => b.type === type);

export function createState(seed = 1) {
  return {
    v: 1,
    t: 0,
    day: 1,
    rng: seed >>> 0 || 1,
    gold: 150,
    stock: { grain: 4, cotton: 4, wood: 10 },
    rep: 10,
    buildings: [],
    villagers: [],
    nextId: 1,
    spawnIn: 3,
    goal: 0,
    log: [],
    stats: { served: 0, lost: 0, earned: 0 },
  };
}

export function rand(s) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}

export function dayFraction(s) {
  return (s.t % DAY) / DAY;
}

export function isNight(s) {
  return dayFraction(s) >= NIGHT_FROM;
}

export function log(s, text) {
  const last = s.log[s.log.length - 1];
  if (last && last.text === text && last.day === s.day) { last.n = (last.n || 1) + 1; return; }
  s.log.push({ day: s.day, text });
  if (s.log.length > 40) s.log.shift();
}

// ---- 건물 ----

export function buildingAt(s, x, z) {
  return s.buildings.find((b) => b.x === x && b.z === z) || null;
}

export function costOf(type, level = 1) {
  const base = BUILDINGS[type].cost;
  const out = {};
  for (const [k, v] of Object.entries(base)) out[k] = v * level;
  return out;
}

export function afford(s, cost) {
  return Object.entries(cost).every(([k, v]) => (k === 'gold' ? s.gold : s.stock[k] ?? 0) >= v);
}

function pay(s, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'gold') s.gold -= v;
    else s.stock[k] -= v;
  }
}

export function checkPlace(s, type, x, z) {
  if (!BUILDINGS[type]) return '모르는 건물';
  if (!Number.isInteger(x) || !Number.isInteger(z) || x < 0 || z < 0 || x >= GRID || z >= GRID) return '마을 밖';
  if (buildingAt(s, x, z)) return '이미 건물이 있음';
  if (!afford(s, costOf(type))) return '재료 부족';
  return null;
}

export function place(s, type, x, z) {
  const why = checkPlace(s, type, x, z);
  if (why) return { ok: false, reason: why };
  pay(s, costOf(type));
  const b = { id: s.nextId++, type, x, z, level: 1, timer: 0, using: 0 };
  s.buildings.push(b);
  log(s, `${j(BUILDINGS[type].name, '을', '를')} 지었다.`);
  return { ok: true, building: b };
}

export function upgradeCost(b) {
  return costOf(b.type, b.level + 1);
}

export function upgrade(s, id) {
  const b = s.buildings.find((x) => x.id === id);
  if (!b) return { ok: false, reason: '건물 없음' };
  if (b.level >= MAX_LEVEL) return { ok: false, reason: '최고 단계' };
  const cost = upgradeCost(b);
  if (!afford(s, cost)) return { ok: false, reason: '재료 부족' };
  pay(s, cost);
  b.level += 1;
  log(s, `${j(BUILDINGS[b.type].name, '을', '를')} ${b.level}단계로 올렸다.`);
  return { ok: true };
}

export function demolish(s, id) {
  const i = s.buildings.findIndex((x) => x.id === id);
  if (i < 0) return { ok: false, reason: '건물 없음' };
  const b = s.buildings[i];
  const refund = Math.floor(BUILDINGS[b.type].cost.gold * b.level / 2);
  s.gold += refund;
  s.buildings.splice(i, 1);
  for (const v of s.villagers) {
    if (v.target === id) { v.target = null; v.state = 'leave'; v.mood = v.mood || 'sad'; }
  }
  log(s, `${j(BUILDINGS[b.type].name, '을', '를')} 헐고 금화 ${refund}을 돌려받았다.`);
  return { ok: true, refund };
}

// 단계별 수치
export function stats(b) {
  const d = BUILDINGS[b.type];
  const L = b.level;
  if (d.makes) return { every: d.every, amount: d.amount * L };
  return {
    price: Math.round(d.price * (1 + 0.5 * (L - 1))),
    serve: d.serve,
    slots: d.slots + (L - 1) * (d.need === 'rest' ? 2 : 1),
  };
}

export function upkeepOf(s) {
  return s.buildings.reduce((sum, b) => sum + BUILDINGS[b.type].upkeep * b.level, 0);
}

// ---- 손님 ----

export function door(b) {
  return { x: b.x + 0.5, z: b.z + 1.05 };
}

export function spawnInterval(s) {
  const base = 8 - s.rep * 0.065;               // 평판 0: 8초, 100: 1.5초
  return Math.max(1.5, base) * (isNight(s) ? 1.6 : 1);
}

function pickNeed(s) {
  const w = isNight(s)
    ? [['food', 0.3], ['cloth', 0.1], ['rest', 0.6]]
    : [['food', 0.55], ['cloth', 0.3], ['rest', 0.15]];
  let r = rand(s);
  for (const [n, p] of w) { if ((r -= p) < 0) return n; }
  return 'food';
}

function pickShop(s, need, from) {
  let best = null, bestD = Infinity;
  for (const b of s.buildings) {
    if (BUILDINGS[b.type].need !== need) continue;
    const d = door(b);
    const dist = Math.hypot(d.x - from.x, d.z - from.z);
    if (dist < bestD) { best = b; bestD = dist; }
  }
  return best;
}

export function spawn(s, need = pickNeed(s)) {
  const folk = FOLK[Math.floor(rand(s) * FOLK.length)];
  const v = {
    id: s.nextId++,
    folk: folk.kind,
    need,
    x: GATE.x + (rand(s) - 0.5) * 1.2,
    z: GATE.z,
    target: null,
    state: 'walk',
    timer: 0,
    mood: null,
  };
  const shop = pickShop(s, need, v);
  if (shop) v.target = shop.id;
  else turnAway(s, v, `${j(shopName(need), '이', '가')} 없어 ${NEEDS[need].label} 손님이 돌아갔다.`);
  s.villagers.push(v);
  return v;
}

function shopName(need) {
  return Object.values(BUILDINGS).find((d) => d.need === need).name;
}

function turnAway(s, v, text) {
  v.state = 'leave';
  v.mood = 'sad';
  v.target = null;
  s.rep = Math.max(0, s.rep - 1);
  s.stats.lost += 1;
  if (text) log(s, text);
}

function moveTo(v, p, dt) {
  const dx = p.x - v.x, dz = p.z - v.z;
  const d = Math.hypot(dx, dz);
  const step = WALK * dt;
  if (d <= step) { v.x = p.x; v.z = p.z; return true; }
  v.x += (dx / d) * step;
  v.z += (dz / d) * step;
  return false;
}

function arrive(s, v, b) {
  const d = BUILDINGS[b.type];
  const st = stats(b);
  if (b.using >= st.slots) {
    turnAway(s, v, `${j(d.name, '이', '가')} 꽉 차서 손님이 돌아갔다.`);
    return;
  }
  if (!afford(s, d.uses)) {
    const lack = Object.keys(d.uses).map((k) => RES[k]).join('·');
    turnAway(s, v, `${j(lack, '이', '가')} 떨어져 ${d.name} 손님이 돌아갔다.`);
    return;
  }
  pay(s, d.uses);
  b.using += 1;
  v.state = 'use';
  v.timer = st.serve;
}

function finish(s, v, b) {
  const st = stats(b);
  b.using = Math.max(0, b.using - 1);
  s.gold += st.price;
  s.stats.earned += st.price;
  s.stats.served += 1;
  s.rep = Math.min(100, s.rep + 0.5);
  v.mood = 'happy';
  v.state = 'leave';
  v.target = null;
}

// ---- 진행 ----

export function tick(s, dt) {
  while (dt > 1e-9) {
    const step = Math.min(dt, 0.25);
    stepOnce(s, step);
    dt -= step;
  }
}

function stepOnce(s, dt) {
  const before = Math.floor(s.t / DAY);
  s.t += dt;
  if (Math.floor(s.t / DAY) > before) newDay(s);

  for (const b of s.buildings) {
    const d = BUILDINGS[b.type];
    if (!d.makes) continue;
    b.timer += dt;
    const st = stats(b);
    if (b.timer >= st.every) {
      b.timer -= st.every;
      s.stock[d.makes] += st.amount;
    }
  }

  s.spawnIn -= dt;
  if (s.spawnIn <= 0) {
    spawn(s);
    s.spawnIn = spawnInterval(s);
  }

  for (const v of s.villagers) {
    if (v.state === 'walk') {
      const b = s.buildings.find((x) => x.id === v.target);
      if (!b) { turnAway(s, v, null); continue; }
      if (moveTo(v, door(b), dt)) arrive(s, v, b);
    } else if (v.state === 'use') {
      const b = s.buildings.find((x) => x.id === v.target);
      v.timer -= dt;
      if (!b) { v.state = 'leave'; continue; }
      if (v.timer <= 0) finish(s, v, b);
    } else if (v.state === 'leave') {
      if (moveTo(v, GATE, dt)) v.state = 'gone';
    }
  }
  s.villagers = s.villagers.filter((v) => v.state !== 'gone');

  const g = GOALS[s.goal];
  if (g && g.done(s)) {
    s.gold += g.reward;
    log(s, `목표 달성: ${g.text}${g.reward ? ` (보상 금화 ${g.reward})` : ''}`);
    s.goal += 1;
  }
}

function newDay(s) {
  s.day += 1;
  const cost = upkeepOf(s);
  s.gold -= cost;
  log(s, `${s.day}일째 아침. 유지비로 금화 ${cost}을 냈다.`);
  if (s.gold < 0) log(s, '금고가 비었다! 손님을 더 받거나 건물을 헐어야 한다.');
}

// ---- 저장 ----

export function serialize(s) {
  return JSON.stringify(s);
}

export function deserialize(text) {
  const s = JSON.parse(text);
  if (!s || s.v !== 1) throw new Error('지원하지 않는 저장');
  return s;
}
