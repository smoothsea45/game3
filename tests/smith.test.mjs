import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { KILN, SMITHY, FORGE, RECIPES } from '../data.mjs';

const fresh = () => { const s = S.createState(4); s.money = 5000; return s; };
const lump = (s, item, w, p) => s.ores.push({ id: s.nextId++, item, w, p });
// 사람처럼 하는 쇠부리·벼리기: 반응이 react초 늦다. sloppy면 띠를 넘기도록 오래 누른다
function play(s, { react = 0.2, over = 0, aim = 0.5, dt = 1 / 30, max = 400 } = {}) {
  const log = { t: 0, did: {}, strikes: 0, heats: 0 };
  let wait = 0, last = null;
  while (s.work && log.t < max) {
    const w = s.work;
    s.stamina = 900; s.full = 100;
    S.tick(s, dt); log.t += dt; wait -= dt;
    if (!s.work) break;
    if (w.stage !== last) { last = w.stage; wait = react; if (last === 'heat') log.heats++; }
    if (wait > 0) continue;
    const press = () => { const r = S.workPress(s); log.did[r.did] = (log.did[r.did] || 0) + 1; wait = react; return r; };
    if (w.stage === 'burn') {
      const [lo, hi] = S.smeltBand(w), mid = (lo + hi) / 2;
      if (!w.on && w.T < mid - 0.04) press();
      else if (w.on && w.T > (over ? hi + over : mid + 0.02)) { S.workRelease(s); wait = react; }
    } else if (w.stage === 'heat') {
      if (!w.on) press(); else if (w.T >= FORGE.take + 0.06 + over) { S.workRelease(s); wait = react; }
    } else if (w.stage === 'strike') {
      const N = w.bar.length, u = S.forgeAt(w) * N, k = Math.min(N - 1, Math.floor(u));
      if (w.bar[k].left > 0 && Math.abs(u - k - 0.5) * 2 < aim) { log.strikes++; press(); }
    } else if (w.stage === 'quench') { if (w.T < 0.6) press(); }
    else press();
  }
  return log;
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

test('쇠부리: 불 지피기 → 풀무질 → 더 넣기 → 쇠똥 빼기 → 꺼내기, 광물 kg × 35% 구리', () => {
  const s = fresh();
  lump(s, 'copper', 2, 0.5); lump(s, 'copper', 3, 0.6); lump(s, 'iron', 2, 0.5);
  const P = S.smeltPlan(s, 'copper');
  assert.equal(P.out, Math.round((1 + 1.8) * 0.35 * 10) / 10);
  assert.equal(S.startSmelt(s, 'copper').why, 'char');
  s.charcoal = 20;
  const money = s.money;
  assert.ok(S.startSmelt(s, 'copper').ok);
  assert.equal(s.money, money - SMITHY.fee);
  assert.equal(s.charcoal, 20 - 6);
  assert.deepEqual(s.ores.map((L) => L.item), ['iron']);
  assert.ok(S.atWork(s), '시작하면 바로 일하는 자리에 선다');
  const L = play(s);
  assert.equal(s.work, null);
  for (const k of ['light', 'charge', 'slag', 'pull']) assert.equal(L.did[k], 1, k);
  assert.equal(s.metal.copper, P.out, '안 태우면 다 남는다');
  assert.ok(L.t > 10 && L.t < 30, `${L.t.toFixed(0)}초`);
});

test('쇠부리: 30kg을 가득 넣어도 1분 안, 서툴러도 끝나고 태워도 20%까지만 잃는다', () => {
  for (const [opt, max] of [[{}, 45], [{ react: 0.45, over: 0.05 }, 60]]) {
    const s = fresh();
    for (let i = 0; i < 15; i++) lump(s, 'iron', 2, 0.6);
    s.charcoal = 60;
    const P = S.smeltPlan(s, 'iron');
    S.startSmelt(s, 'iron');
    const L = play(s, opt);
    assert.equal(s.work, null);
    assert.ok(L.t < max, `${L.t.toFixed(0)}초`);
    assert.ok(s.metal.iron >= P.out * 0.79, `${s.metal.iron}/${P.out}`);
    if (opt.over) assert.ok(s.metal.iron < P.out);
  }
});

test('안내가 뜨는 자리면 어디서든 풀무질이 되고, 멀어지면 멈췄다가 돌아와 이어 한다', () => {
  const s = fresh();
  lump(s, 'iron', 4, 0.7); s.charcoal = 20;
  S.startSmelt(s, 'iron');
  for (const [type, kind] of [['furnace', 'smelt'], ['hearth', 'forge'], ['anvil', 'forge']]) {
    const st = s.stations.find((q) => q.type === type), keep = s.work;
    if (kind === 'forge') s.work = { ...keep, kind: 'forge' };
    for (let a = 0; a < 6.28; a += 0.3) {
      s.player.x = st.x + Math.cos(a) * (st.r + 1.28); s.player.z = st.z + Math.sin(a) * (st.r + 1.28);
      if (S.nearStation(s) === st) assert.ok(S.atWork(s), `${type} ${a.toFixed(1)}`);
    }
    s.work = keep;
  }
  s.player.x = 5; s.player.z = 12;
  assert.equal(S.workPress(s).why, 'far');
  Object.assign(s.player, SMITHY.furnaceAt);
  S.workPress(s); assert.equal(S.workPress(s).did, 'blow');
  for (let i = 0; i < 30; i++) S.tick(s, 0.1);
  const T = s.work.T, prog = s.work.prog;
  assert.ok(T > 0.6);
  s.player.x = 5;
  for (let i = 0; i < 100; i++) S.tick(s, 0.1);
  assert.ok(!s.work.on && s.work.T < T && s.work.prog === prog);
});

test('벼리기: 달구고 두꺼운 마디를 치고 굳으면 다시 달군다 — 못은 20초, 곡괭이는 1분 안', () => {
  const s = fresh();
  s.level = 6; s.pick = 2;
  assert.equal(S.startForge(s, 'ipick').why, 'metal');
  s.metal.iron = 5;
  assert.ok(S.startForge(s, 'nails').ok);
  assert.equal(S.startForge(s, 'hoe').why, 'busy');
  let L = play(s);
  assert.equal(s.goods.nails, 1);
  assert.ok(L.t < 25, `못 ${L.t.toFixed(0)}초`);
  S.startForge(s, 'ipick');
  L = play(s, { aim: 0.9, react: 0.3 });
  assert.equal(s.pick, 3);
  assert.ok(L.t < 75, `철 곡괭이 ${L.t.toFixed(0)}초`);
  assert.ok(L.heats >= 2 && L.heats <= 6, `달구기 ${L.heats}번`);
  assert.ok(L.strikes >= 10 && L.strikes <= 30, `망치질 ${L.strikes}번`);
});

test('벼리기: 덜 달면 꺼내지지 않고, 식은 쇠를 쳐도 벌이 없이 다시 달구러 간다', () => {
  const s = fresh();
  s.metal.iron = 1;
  S.startForge(s, 'hoe');
  assert.equal(S.workPress(s).did, 'light');
  S.workPress(s); S.tick(s, 0.2);
  assert.equal(S.workRelease(s).did, 'rest');
  assert.equal(s.work.stage, 'heat');
  S.workPress(s);
  for (let i = 0; i < 80 && s.work.T < 0.85; i++) S.tick(s, 0.05);
  assert.equal(S.workRelease(s).did, 'take');
  const p = S.forgeProg(s.work);
  for (let i = 0; i < 400 && s.work.stage === 'strike'; i++) S.tick(s, 0.05);
  assert.equal(s.work.stage, 'heat');
  assert.equal(S.forgeProg(s.work), p);
});

test('잘 벼린 것은 25% 더 받고, 담금질을 놓치거나 태우면 보통 물건', () => {
  const s = fresh();
  s.metal.iron = 2;
  S.startForge(s, 'sickle'); play(s, { aim: 0.35 });
  assert.equal(s.fine.sickle, 1);
  S.startForge(s, 'sickle'); s.work.over = 1; play(s, { aim: 0.35 });   // 태웠다
  assert.equal(s.goods.sickle, 2);
  assert.equal(s.fine.sickle, 1);
  assert.equal(S.goodsValue(s, 'sickle'), Math.round(RECIPES.sickle.sell * 2.25));
});

test('숯은 살 수 있다. 불을 지피기 전에 그만두면 모두 돌려받는다', () => {
  const s = fresh();
  assert.ok(S.buyCharcoal(s).ok);
  assert.equal(s.charcoal, 5);
  lump(s, 'iron', 2, 0.7);
  const m = s.money;
  S.startSmelt(s, 'iron');
  assert.ok(S.abandonWork(s).back);
  assert.deepEqual([s.money, s.charcoal, s.ores.length], [m, 5, 1]);
});

test('옛 방식으로 하던 대장간 일은 새 단계로 이어진다', () => {
  for (const work of [{ kind: 'smelt', metal: 'iron', w: 5, out: 2, T: 0.7, prog: 17, need: 35, loss: 0 }, { kind: 'forge', key: 'ipick', T: 0.5, prog: 30, work: 60 }]) {
    const s = fresh(); s.level = 6; s.work = work;
    const t = S.deserialize(JSON.stringify(s));
    Object.assign(t.player, work.kind === 'smelt' ? SMITHY.furnaceAt : SMITHY.forgeAt);
    play(t);
    assert.equal(t.work, null);
    assert.ok(work.kind === 'smelt' ? t.metal.iron === 2 : t.pick === 3);
  }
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

test('나가기: 하던 일이 남고, 돌아와 이어 하기를 눌러야 다시 시작한다. 버리면 쇠는 돌아온다', () => {
  const s = fresh();
  s.metal.iron = 1;
  S.startForge(s, 'hoe');
  S.workPress(s); S.workPress(s);
  assert.ok(S.leaveWork(s).ok);
  assert.ok(!S.atWork(s) && !s.work.on, '제자리에 서 있어도 나간 것');
  assert.equal(S.workPress(s).why, 'far');
  const p = S.forgeProg(s.work);
  for (let i = 0; i < 50; i++) S.tick(s, 0.1);
  assert.equal(S.forgeProg(s.work), p);
  const x = s.player.x; s.player.x = 5; S.tick(s, 0.1);
  assert.equal(S.resumeWork(s).why, 'far');
  s.player.x = x;
  assert.ok(!S.atWork(s), '저절로 다시 들어가지 않는다');
  assert.ok(S.resumeWork(s).ok && S.atWork(s));
  S.leaveWork(s); S.abandonWork(s);
  assert.equal(s.work, null);
  assert.equal(s.metal.iron, 1);
});
