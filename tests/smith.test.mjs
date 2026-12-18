import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { KILN, SMITHY, METALS, SMELT, FORGE, RECIPES } from '../data.mjs';

const fresh = () => { const s = S.createState(4); s.money = 5000; return s; };
const at = (s, p) => { s.player.x = p.x + 0.9; s.player.z = p.z + 0.4; };
const lump = (s, item, w, p) => s.ores.push({ id: s.nextId++, item, w, p });
// 박자를 맞춰 풀무질하며 띠 안에 붙잡아 둔다 (사람처럼: 띠 가운데보다 낮으면 한 번 더)
function tend(s, secs, dt = 0.1) {
  const ev = [];
  let beat = 0;
  for (let t = 0; t < secs && s.work; t += dt) {
    beat -= dt;
    const w = s.work, [lo, hi] = w.kind === 'smelt' ? S.smeltBand(w) : [0.9, 1];
    if (beat <= 0 && w.T < (lo + hi) / 2) { s.stamina = 900; S.bellows(s, 1); beat = 0.9; }
    ev.push(...S.tick(s, dt));
  }
  return ev;
}

test('숯가마: 통나무 썰매를 부리고 불을 지피면 하룻밤 뒤 나무 무게의 20% 숯', () => {
  const s = fresh();
  assert.ok(!s.trees.some((t) => Math.hypot(t.x - KILN.x, t.z - KILN.z) < 3), '가마 둘레는 비어 있다');
  s.sled = { kind: 'logs', logs: [{ sp: 'pine', kg: 150 }, { sp: 'pine', kg: 100 }], w: 250, value: 200, x: 30, z: 30, held: false };
  assert.equal(S.loadKiln(s).why, 'far');
  Object.assign(s.sled, { x: KILN.x + 1.5, z: KILN.z });
  assert.ok(S.loadKiln(s).ok);
  assert.equal(s.sled, null);
  assert.ok(!S.takeCharcoal(s).ok, '불도 안 지폈다');
  assert.ok(S.lightKiln(s).ok);
  assert.ok(!S.takeCharcoal(s).ok, '아직 타는 중');
  s.money = 5000;
  S.rest(s);
  const r = S.takeCharcoal(s);
  assert.ok(r.ok);
  assert.equal(r.kg, 50);
  assert.equal(s.charcoal, 50);
  assert.equal(s.kiln, null);
});

test('쇠부리: 숯이 모자라면 못 한다, 띠 안에 붙잡아 두면 광물 kg × 35% 구리가 나온다', () => {
  const s = fresh();
  lump(s, 'copper', 2, 0.5); lump(s, 'copper', 3, 0.6); lump(s, 'iron', 2, 0.5);
  const P = S.smeltPlan(s, 'copper');
  assert.equal(P.w, 5);
  assert.equal(P.out, Math.round((1 + 1.8) * 0.35 * 10) / 10);
  assert.equal(S.startSmelt(s, 'copper').why, 'char');
  s.charcoal = 20;
  const money = s.money;
  assert.ok(S.startSmelt(s, 'copper').ok);
  assert.equal(s.money, money - SMITHY.fee);
  assert.equal(s.charcoal, 20 - 6);
  assert.deepEqual(s.ores.map((L) => L.item), ['iron'], '구리 덩이만 가마에 들어갔다');
  // 가마에서 멀면 풀무질이 안 된다
  s.player.x = 5; s.player.z = 5;
  assert.equal(S.bellows(s, 1).why, 'far');
  at(s, SMITHY.furnace);
  const ev = tend(s, 200);
  const done = ev.find((e) => e.type === 'smelted');
  assert.ok(done, '다 녹았다');
  assert.ok(done.kg >= P.out * 0.85, `잘 지키면 거의 다 남는다 ${done.kg}/${P.out}`);
  assert.equal(s.metal.copper, done.kg);
  assert.equal(s.work, null);
});

test('쇠부리: 풀무질을 안 하면 식어서 녹지 않고, 너무 달구면 쇠가 타서 덜 남는다', () => {
  const s = fresh();
  lump(s, 'iron', 4, 0.7); s.charcoal = 20;
  S.startSmelt(s, 'iron');
  for (let i = 0; i < 300; i++) S.tick(s, 0.1);
  assert.equal(s.work.prog, 0, '안 달구면 그대로');
  // 쉬지 않고 풀무질 → 띠 위로
  at(s, SMITHY.furnace);
  let ev = [];
  for (let i = 0; i < 4000 && s.work; i++) { if (i % 6 === 0) { s.stamina = 900; S.bellows(s, 1); } ev.push(...S.tick(s, 0.1)); }
  const done = ev.find((e) => e.type === 'smelted');
  assert.ok(done && done.lost > 0, '탄 만큼 잃는다');
});

test('단조: 화덕에서 달궈 모루에서 친다. 식은 쇠를 치면 금이 가 일이 줄고, 다 벼리면 곡괭이가 된다', () => {
  const s = fresh();
  s.level = 3;
  assert.equal(S.startForge(s, 'cpick').why, 'metal');
  s.metal.copper = 2;
  assert.ok(S.startForge(s, 'cpick').ok);
  assert.equal(s.metal.copper, 0.6);
  assert.equal(S.startForge(s, 'nails').why, 'busy');
  // 차가운 채로 모루에서 치면 금이 간다
  at(s, SMITHY.anvil);
  s.work.prog = 5;
  s.player.cool = 0; s.stamina = 900;
  const c = S.hammerStrike(s, 1);
  assert.ok(c.crack);
  assert.equal(s.work.prog, 5 - FORGE.crack);
  let strikes = 0, heats = 0;
  while (s.work && strikes < 400) {
    if (s.work.T < 0.5) {
      at(s, SMITHY.hearth); heats++;
      while (s.work.T < 0.98) { s.stamina = 900; S.bellows(s, 1); S.tick(s, 0.9); }
      at(s, SMITHY.anvil);
      S.tick(s, 1.5);   // 화덕에서 모루로 들고 가는 걸음
    }
    s.player.cool = 0; s.stamina = 900;
    const r = S.hammerStrike(s, 0.9);
    assert.ok(!r.crack, '뜨거울 때만 쳤다');
    strikes++;
    S.tick(s, 0.7);
  }
  assert.equal(s.pick, 2, '구리 곡괭이');
  assert.ok(strikes > 25 && strikes < 90, `망치질 ${strikes}번`);
  assert.ok(heats >= 4, `여러 번 다시 달군다 (${heats})`);
  assert.equal(S.canForge(s, 'cpick').why, 'have');
});

test('벼린 물건은 상점에 팔고, 하던 단조를 그만두면 쇠는 돌아온다', () => {
  const s = fresh();
  s.metal.iron = 1;
  S.startForge(s, 'sickle');
  assert.equal(s.metal.iron, 0.5);
  S.abandonWork(s);
  assert.equal(s.metal.iron, 1);
  s.goods = { sickle: 2, nails: 1 };
  const m = s.money;
  const r = S.sellGoods(s, 'sickle');
  assert.equal(r.gain, 2 * RECIPES.sickle.sell);
  assert.equal(s.money, m + r.gain);
  assert.equal(s.goods.sickle, undefined);
});

test('무거운 연장은 숙련도가 있어야 벼린다 (철 곡괭이 6)', () => {
  const s = fresh();
  s.metal.iron = 10; s.pick = 2;
  assert.equal(S.canForge(s, 'ipick').why, 'weak');
  s.level = 6;
  assert.ok(S.canForge(s, 'ipick').ok);
});

test('저장 15판 → 16판: 숯·금속·대장일 숙련이 생기고 숯가마 자리 나무는 치운다', () => {
  const s = S.createState(4);
  s.v = 15;
  for (const k of ['charcoal', 'kiln', 'metal', 'goods', 'work']) delete s[k];
  delete s.skills.smith;
  s.trees.push({ id: 999, sp: 'pine', x: KILN.x + 0.5, z: KILN.z, dia: 0.3, h: 10, cuts: [], st: 'up' });
  const t = S.deserialize(JSON.stringify(s));
  assert.equal(t.v, 16);
  assert.equal(t.charcoal, 0);
  assert.deepEqual(t.metal, {});
  assert.equal(t.skills.smith.lv, 1);
  assert.ok(!t.trees.some((q) => q.id === 999));
});
