import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as S from '../sim.mjs';
import { beginStory } from '../story.mjs';
import { trialState } from '../trial.mjs';
import { coin, uncoin, sums, KEEP } from '../book.mjs';
import * as K from '../stock.mjs';
import * as F from '../family.mjs';
import { night } from '../night.mjs';
import { addHerb, herbG } from '../gather.mjs';
import { ITEMS, HERBS, DISHES, METALS, RECIPES, PANTRY, FAMILY, LIVING, SMITHY, seasonOf } from '../data.mjs';

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.02, `${m || ''} ${a} ≠ ${b}`);
const home = (o = {}) => { const s = beginStory(S.createState(7)); s.family = F.newFamily([{ id: 'a', earn: o.a ?? 0 }, { id: 'b', earn: o.b ?? 0 }, { id: 'c' }], o.money ?? 0); return s; };

// ---- 돈 장부 ----
test('돈은 장부를 거쳐서만 바뀐다 (옛 저장을 바꾸는 곳만 빼고)', () => {
  const dir = new URL('../', import.meta.url), bad = [];
  for (const f of readdirSync(dir).filter((n) => /\.m?js$/.test(n) && n !== 'book.mjs')) { let t = readFileSync(new URL(f, dir), 'utf8'); if (f === 'sim.mjs') t = t.slice(0, t.indexOf('export function deserialize')); for (const m of t.matchAll(/\b(s|state)\.money\s*([-+]?=(?!=)|\+\+|--)/g)) bad.push(`${f}: ${t.slice(m.index, m.index + 40)}`); }
  assert.deepEqual(bad, []);
});
test('장부의 들고 남은 돈의 움직임과 맞고, 오래된 날은 잊는다', () => {
  const s = S.createState(3), m0 = s.money; S.addLump(s, 'copper', 5, 1); S.sellAll(s); S.eatHome(s); S.buyRice(s); night(s);
  const B = sums(s, 7); assert.equal(s.money - m0, B.got - B.spent); assert.deepEqual(B.in[0][0], 'ore'); assert.equal(Object.fromEntries(B.out).live, LIVING.rent + LIVING.oil);
  for (let i = 0; i < 30; i++) { coin(s, 5, 'etc'); s.day++; } assert.equal(s.book.length, KEEP); assert.equal(sums(s, 7).got, 30, '오늘까지 이레: 오늘은 아직 비었다');
  assert.throws(() => coin(s, NaN, 'etc')); assert.throws(() => coin(s, 1, 'zzz'));
});
test('버린 대장일의 삯은 번 돈이 아니라 무른 지출이다', () => {
  const s = S.createState(3), m = s.money; coin(s, -SMITHY.fee, 'smith'); s.day++; uncoin(s, SMITHY.fee, 'smith'); assert.equal(s.money, m); const B = sums(s, 7); assert.equal(B.got, 0); assert.equal(B.spent, 0);
});

// ---- 재고 장부 ----
test('물건마다 ID가 하나씩 있고, 모르는 물건은 적지 않는다', () => {
  for (const [k, o] of [['ore', ITEMS], ['herb', HERBS], ['metal', METALS], ['made', RECIPES]]) for (const id of Object.keys(o)) assert.ok(K.ware(`${k}:${id}`).name, `${k}:${id}`);
  for (const id of Object.keys(DISHES)) if (!DISHES[id].tame) assert.ok(K.ware(`dish:${id}`).ration > 0, id);
  assert.equal(K.ware('food:barley').name, PANTRY.rice.name); assert.equal(K.ware('food:bread').name, '여행빵'); for (const w of ['food:rice', 'ore:zzz', 'zzz', 'dish:zzz', 'fuel:zzz', 'cloth:zzz']) assert.equal(K.ware(w), null, w);
  assert.throws(() => K.put([], 'food:rice', 1, { d: 1 })); assert.throws(() => K.put([], 'food:bread', -1, { d: 1 })); assert.throws(() => K.put([], 'food:bread', NaN, { d: 1 }));
});
test('선반: 오래된 것부터 나가고, 모자라면 하나도 안 나간다', () => {
  const L = []; K.put(L, 'food:bread', 2, { d: 3 }); K.put(L, 'food:bread', 3, { d: 1 }); K.put(L, 'food:bread', 1, { d: 3 }); assert.equal(L.length, 2);
  assert.equal(K.take(L, 'food:bread', 7), null); assert.equal(K.countOf(L, 'food:bread'), 6); const out = K.take(L, 'food:bread', 4); assert.deepEqual(out.map((e) => [e.d, e.n]), [[1, 3], [3, 1]]); assert.equal(K.countOf(L, 'food:bread'), 2);
});
test('먹을 때는 먼저 상할 것부터 쓰고, 상한 것은 치운다', () => {
  const L = []; K.put(L, 'food:barley', 10, { d: 1 }); K.put(L, 'food:bread', 4, { d: 5 }); K.put(L, 'dish:guk', 1, { d: 5 });
  const r = K.use(L, 'ration', 1); near(r.got, 1); assert.deepEqual(r.used.map((u) => u.w).slice(0, 2), ['dish:guk', 'food:bread']); assert.equal(K.countOf(L, 'food:barley'), 10);
  assert.equal(K.spoil(L, 40).length, 1); assert.deepEqual(Object.keys(K.totals(L)), ['food:barley']); near(K.use(L, 'ration', 9).got, 1.8); assert.equal(L.length, 0);
});
test('지닌 것을 장부로 읽는다: 자리마다의 합이 맞고, 읽어도 상태는 그대로다', () => {
  const s = trialState(), was = S.serialize(s), M = K.mine(s), n = (w) => K.countOf(M, w); assert.equal(S.serialize(s), was);
  assert.equal(n('food:barley'), 8); assert.equal(n('fuel:pine'), 60); assert.equal(n('fuel:charcoal'), 30); near(n('ore:crystal'), S.oreKg(s, 'crystal')); assert.equal(n('herb:chwi'), herbG(s, 'chwi')); assert.equal(n('made:sring'), s.goods.sring); assert.equal(n('cloth:bolt'), s.cloth.bolt.length); assert.equal(n('metal:iron'), 6);
  for (const e of M) assert.ok(K.ware(e.w) && e.n > 0 && e.v >= 0 && Number.isFinite(e.q), JSON.stringify(e));
});
test('건네면 준 만큼만 옮겨 간다: 늘지도 줄지도 않고, 모자라면 그대로다', () => {
  const s = trialState(); s.rice = 3; s.kitchen.pack.push({ k: 'guk', q: 2, d: s.day }); const sum = (w) => K.countOf(K.mine(s), w) + K.countOf(K.shelf(s, 'home'), w);
  for (const [w, n] of [['food:barley', 3], ['food:bread', 2], ['fuel:pine', 12.5], ['fuel:charcoal', 4], ['herb:chwi', 120], ['dish:guk', 1]]) { const a = sum(w); assert.ok(K.give(s, 'home', w, n).ok, w); near(sum(w), a, w); near(K.countOf(K.shelf(s, 'home'), w), n, w); }
  const was = S.serialize(s); for (const [w, n] of [['food:bread', 9], ['dish:guk', 1], ['ore:crystal', 0.1], ['food:barley', 0.5], ['food:barley', -2], ['zzz', 1]]) assert.equal(K.give(s, 'home', w, n).ok, false, w); assert.equal(S.serialize(s), was);
});

// ---- 가족의 하루 ----
test('하루 정산: 있는 것부터 먹고 모자란 만큼 사며, 돈의 앞뒤가 맞는다', () => {
  const s = home({ a: 300, b: 50, money: 100 }), L = K.shelf(s, 'home'); K.put(L, 'food:barley', 5, { d: 1 }); K.put(L, 'fuel:pine', 1.5, { d: 1 });
  const r = F.familyDay(s); near(r.food, 0.9); near(r.bought, 2.1); assert.equal(r.short, 0); near(r.fuel, 1.5); near(r.fuelBought, 2.5); assert.equal(r.cold, 0); near(s.family.money, 100 + 350 - r.spent); assert.equal(L.length, 0); assert.equal(r.fee, LIVING.rent + LIVING.oil);
});
test('돈이 없으면 끼니가 먼저고 세가 밀린다. 그래도 모자라면 굶은 만큼 남는다', () => {
  const s = home({ a: 160 }), r = F.familyDay(s); near(r.bought, 160 / FAMILY.price.food); near(r.short, 3 - 160 / FAMILY.price.food); assert.ok(r.cold > 0); assert.equal(s.family.owe, 110); assert.equal(s.family.money, 0); s.day++; F.familyDay(s); assert.equal(s.family.owe, 220);
});
test('밖에서 먹은 몫은 그날 하루만, 제 몫까지만 던다', () => {
  const s = home({ money: 9999 }); F.ateOut(s, 'a', 0.6); F.ateOut(s, 'a', 0.9); near(F.familyDay(s).bought, 2); s.day++; near(F.familyDay(s).bought, 3); assert.equal(F.ateOut(s, 'zzz', 1).ok, false);
});
test('보탠 돈과 물건은 그날 기록에 남고, 내 지갑과 장부에서 빠진다', () => {
  const s = home(), m = s.money; s.rice = 4; assert.ok(F.giveMoney(s, 50).ok); assert.ok(F.giveGoods(s, 'food:bread', 4).ok); assert.equal(s.money, m - 50); assert.equal(s.rice, 0); assert.equal(Object.fromEntries(sums(s).out).home, 50);
  const r = F.familyDay(s); assert.equal(r.gave.money, 50); near(r.gave.food, 0.92); assert.equal(s.family.gave.money, 0); for (const n of [0, -5, 1e9, 2.5]) assert.equal(F.giveMoney(s, n).ok, false);
});
test('주간 장부: 권하는 몫을 내면 이레를 굶지 않고 세도 밀리지 않으며, 덜 내면 모자란다', () => {
  for (const [k, ok] of [[1, true], [0.6, false]]) { const s = home({ a: 200 }), W = F.weekAhead(s); assert.ok(W.lack > 0 && W.share >= W.lack); s.money = 9999; F.giveMoney(s, Math.floor(W.share * k)); for (let i = 0; i < 7; i++) { F.familyDay(s); s.day++; } const P = F.weekPast(s); assert.equal(P.days, 7); assert.equal(P.short === 0 && s.family.owe === 0, ok, `${k}: ${P.short} ${s.family.owe}`); }
});
test('철마다 땔감이 다르다 (겨울에는 난방까지)', () => {
  assert.deepEqual([1, 14, 15, 29, 43, 56, 57].map(seasonOf), ['spring', 'spring', 'summer', 'autumn', 'winter', 'winter', 'spring']); const s = home(); assert.ok(F.needOf(s, 43).fuel > F.needOf(s, 1).fuel * 3);
});

// ---- 하룻밤과 저장 ----
test('하룻밤: 가족이 없으면 예전과 같고, 있으면 세를 두 번 내지 않는다', () => {
  const a = home({ a: 500 }), m = a.money; a.kitchen.pack.push({ k: 'guk', q: 1, d: -3 }); addHerb(a, 'chwi', 50, 1); const r = night(a); assert.equal(a.day, 2); assert.equal(a.money, m); assert.equal(r.family.fee, 110); assert.equal(a.kitchen.pack.length, 0, '쉰 음식은 치운다');
  const b = beginStory(S.createState(7)), n = b.money, q = night(b); assert.equal(q.family, null); assert.equal(q.paid, LIVING.rent + LIVING.oil); assert.equal(b.money, n - q.paid);
});
test('저장: 가족과 선반과 장부가 그대로 돌아오고, 21판은 빈 장부로 이어진다', () => {
  const s = home({ a: 300 }); s.rice = 2; F.giveGoods(s, 'food:bread', 2); night(s); const t = S.deserialize(S.serialize(s)); for (const k of ['family', 'stocks', 'book']) assert.deepEqual(t[k], s[k]);
  const o = JSON.parse(S.serialize(beginStory(S.createState(5)))); o.v = 21; for (const k of ['book', 'stocks', 'family']) delete o[k]; const p = S.deserialize(JSON.stringify(o)); assert.equal(p.v, S.SAVE_V); assert.deepEqual([p.book, p.stocks, p.family], [[], {}, null]); assert.equal(p.money, o.money); night(p); assert.ok(p.book.length);
});
