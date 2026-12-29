// 게시판에 붙는 마을 사람들의 부탁: 해 본 일만 부탁받고, 내주면 값과 솜씨를 얻는다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as A from '../asks.mjs';
import * as ST from '../story.mjs';
import * as CL from '../cloth.mjs';
import * as K from '../cook.mjs';
import { trialState } from '../trial.mjs';
import { addHerb, herbG } from '../gather.mjs';
import { boltValue, wearValue } from '../cloth.mjs';
import { dishValue } from '../cook.mjs';
import { HERBS, RECIPES } from '../data.mjs';

const town = (o = {}) => { const s = S.createState(7); Object.assign(s, { day: 6, money: 0 }, o); return s; };
const all = () => { const s = town(); s.stats.herbK = { gosari: 2, chwi: 5, pyogo: 1, deodeok: 1, doraji: 1 }; s.kitchen.made = { guk: 3, toen: 2, bap: 1 }; s.cloth.made = { bolt: 2, wear: 1 }; s.cloth.vat = 1; s.stats.forged = 3; s.skills.weave.lv = 4; return s; };

test('해 본 일이 없으면 부탁도 없다. 해 본 것만 부탁받는다', () => {
  const s = town(); assert.deepEqual(A.fillAsks(s), []); s.stats.herbK = { chwi: 3 }; const L = A.fillAsks(s); assert.equal(L.length, 1); assert.equal(L[0].id, 'chwi');
  assert.ok(!A.known(all()).some(([, id]) => id === 'season'), '솥 길들이기는 음식이 아니다');
});
test('갈래가 겹치지 않게 셋까지 붙고, 날이 다 되면 떨어진다', () => {
  const s = all(); A.fillAsks(s); assert.equal(s.asks.length, A.ASK.max); assert.equal(new Set(s.asks.map((a) => a.k)).size, 3); const was = JSON.stringify(s.asks);
  s.day += 1; A.fillAsks(s); assert.equal(JSON.stringify(s.asks), was, '안 묵은 것은 그대로'); s.day += 14; A.fillAsks(s); assert.equal(s.asks.length, 3); assert.ok(s.asks.every((a) => a.d === s.day)); assert.ok(A.ASK.days.wear > A.ASK.days.herb, '옷은 짓는 데 여러 날이 든다'); assert.ok(JSON.parse(S.serialize(s)).asks.length === 3);
});
test('부탁 글은 비지 않고, 값은 상점보다 낫다', () => {
  const s = all(), seen = new Set(); for (let i = 0; i < 400; i++) { s.day += 14; for (const a of A.fillAsks(s)) { seen.add(a.k + a.id); assert.ok(A.askName(a) && A.askWhy(a) && A.askThanks(a) && !/undefined|NaN/.test(A.askName(a) + A.askWhy(a) + A.askThanks(a) + a.reward + a.xp), JSON.stringify(a)); assert.ok(a.reward % 5 === 0 && a.reward > 0);
    if (a.k === 'herb') assert.ok(a.reward > HERBS[a.id].value * a.n / 100); if (a.k === 'dish') { assert.ok(a.reward > dishValue(a.id, a.q)); assert.ok(a.q <= s.kitchen.made[a.id] - 1, '지어 본 솜씨까지만 바란다'); } if (a.k === 'goods') assert.ok(a.reward > RECIPES[a.id].sell); if (a.k === 'bolt') assert.ok(a.reward > boltValue({ ...a, w: 0.8 })); if (a.k === 'wear') assert.ok(a.reward > wearValue({ ...a, w: 0.8 })); } }
  assert.ok(seen.size >= 5 + 3 + 2 + 3, [...seen].join());      // 낫은 샘·두레가 돌아온 다음에
});
test('내주면 물건이 줄고 값과 솜씨를 얻는다', () => {
  const s = all(); s.stats.orders = 0; s.asks = [{ k: 'herb', id: 'chwi', who: 'haemi', t: 0, d: 6, n: 100, reward: 40, xp: 2 }]; assert.equal(A.giveAsk(s, 0).ok, false); addHerb(s, 'chwi', 130, 0.9); const lv = s.skills.herb.xp, r = A.giveAsk(s, 0); assert.ok(r.ok); assert.ok(Math.abs(herbG(s, 'chwi') - 30) < 1); assert.equal(s.money, 40); assert.ok(s.skills.herb.xp > lv); assert.equal(s.stats.orders, 1); assert.equal(s.asks.length, 0);
  s.kitchen.pack = [{ k: 'guk', q: 3, d: 6 }, { k: 'guk', q: 1, d: 6 }, { k: 'bap', q: 2, d: 6 }]; s.asks = [{ k: 'dish', id: 'guk', who: 'beom', t: 0, d: 6, q: 1, reward: 60, xp: 2 }]; assert.ok(A.giveAsk(s, 0).ok); assert.deepEqual(s.kitchen.pack.map((e) => [e.k, e.q]), [['guk', 3], ['bap', 2]], '바라는 만큼만: 더 좋은 것은 남긴다');
  s.goods = { hoe: 2 }; s.qual = { hoe: [0, 1, 0, 1] }; s.asks = [{ k: 'goods', id: 'hoe', who: 'm1', t: 0, d: 6, q: 1, reward: 60, xp: 2 }]; assert.ok(A.giveAsk(s, 0).ok); assert.equal(s.goods.hoe, 1); assert.deepEqual(s.qual.hoe, [0, 0, 0, 1]);
});
test('입고 있는 옷과 어머니의 천은 내주지 않는다. 빛깔·굵기를 본다', () => {
  const s = all(), W = (o) => ({ id: s.cloth.next++, k: 'jeoksam', sae: 1, q: 2, v: 0.8, w: 0.8, c: 0, u: 0, ...o }), a = { k: 'wear', id: 'wear', who: 'haemi', t: 0, d: 6, sae: 1, q: 1, c: 0.5, reward: 700, xp: 4 }; s.asks = [a]; s.cloth.wear = [W({ c: 0.6 }), W({ c: 0.7, mom: 1 }), W({ c: 0.2 }), W({ c: 0.9, sae: 0 })]; s.cloth.worn = s.cloth.wear[0].id;
  assert.equal(A.haveAsk(s, a).ok, false); s.cloth.worn = 0; assert.equal(A.haveAsk(s, a).have, 1); assert.ok(A.giveAsk(s, 0).ok); assert.equal(s.cloth.wear.length, 3); assert.ok(s.cloth.wear.some((w) => w.mom));
});
test('부탁한 사람에게 말을 걸어 직접 건넬 수 있다', () => {
  const s = ST.adopt(all()); s.story.side.cook = 3; s.asks = [{ k: 'herb', id: 'chwi', who: 'haemi', t: 0, d: 6, n: 100, reward: 40, xp: 2 }]; const txt = () => { const q = ST.startTalk(s, 'haemi'); return q.key === 'chat' ? ST.optsOf(s, q.node).map((o) => o[0]) : null; };
  ST.startTalk(s, 'haemi'); assert.ok(!(txt() || []).some((t) => /가져왔습니다/.test(t) && /마늘냉이/.test(t))); addHerb(s, 'chwi', 130, 0.9); const q = ST.startTalk(s, 'haemi'), L = ST.optsOf(s, q.node), i = L.findIndex((o) => /마늘냉이 100g/.test(o[0])); assert.equal(i, 0, '맨 위에 뜬다');
  const m = s.money, r = ST.endNode(s, q.node, i); assert.equal(s.money, m + 40); assert.equal(r.next, 'thanks'); assert.ok(r.notes.some((n) => /40실버/.test(n))); assert.match(ST.lineOf(s, ST.nodeOf('thanks').say[0]), /솥이 끓어/); assert.equal(s.asks.length, 0);
});
test('맛보기(?try) 상태: 저장되고, 채집·요리·직조·벼리기·붓기·보석 갈기를 바로 시작할 수 있다', () => {
  const s = S.deserialize(S.serialize(trialState())); assert.equal(s.asks.length, 3); for (const k of ['reap', 'strip', 'split', 'weave', 'sew', 'dye']) { const r = CL.startCloth(s, k, 0); assert.ok(r.ok, `${k} ${r.why}`); CL.dropCloth(s); s.cloth.on = null; if (k === 'strip') s.cloth.cut = null; }
  for (const k of ['guk', 'toen', 'bap', 'gui', 'dora', 'gosa']) assert.ok(K.canCook(s, k).ok, k); for (const k of ['hoe', 'spoon', 'plate', 'bell', 'rstone', 'pane', 'rgarnet', 'remerald', 'rruby']) assert.ok(S.canForge(s, k).ok, `${k} ${S.canForge(s, k).why}`); assert.equal(S.blocked(s, s.player.x, s.player.z), false);
});
