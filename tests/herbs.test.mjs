import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as G from '../gather.mjs';
import * as HB from '../herbs.mjs';
import * as ST from '../story.mjs';
import { HERBS, HERB } from '../data.mjs';

const fresh = (seed = 7) => { const s = ST.beginStory(S.createState(seed)); s.stamina = 900; s.full = 100; return s; };
const plant = (s, k) => s.herbs.find((h) => h.k === k && HB.ready(h));
/** 곁에 서서 무릎 꿇는다 */
function kneel(s, h) { s.player.x = h.x + 0.6; s.player.z = h.z + 0.4; const r = G.startGather(s, h.id); assert.ok(r.ok, r.why); for (let i = 0; i < 200 && !s.gather.there; i++) G.gatherTick(s, 1 / 30); assert.ok(s.gather.there); return h; }
/** 낱개 i를 u 높이에서 떨어질 때까지 쥔다 → { t 초, e 일어난 일 } */
function take(s, i, u, max = 6) { assert.ok(G.grip(s, i, u).ok); for (let t = 0; t < max; t += 1 / 30) { const e = G.gatherTick(s, 1 / 30).find((q) => q.type === 'off'); if (e) return { t, e }; } return null; }
// 드러난 뿌리를 보며 끝 쪽으로 이어 판다. 뿌리 곁은 살살(care), 아니면 늘 힘껏
function digOut(pit, R, care, k = 1) {
  const hero = [0, -HERB.standDig]; let n = 0, a = 5; const rnd = () => (a = (a * 16807 + 11) % 2147483647) / 2147483647;
  while (n < 90 && HB.rootHold(pit, R) >= HERB.loose * 0.95) {
    n++; const ex = HB.rootOpen(pit, R); let i = ex.findIndex((e) => e < 0.6); if (i < 0) i = 12; const p = R.pts[Math.min(HB.NP - 1, i + 1)], x = p.x + (rnd() - 0.5) * (care ? 0.09 : 0.17), z = p.z + (rnd() - 0.5) * (care ? 0.09 : 0.17), vis = R.pts.filter((_, j) => ex[j] > 0.15), near = vis.length ? Math.min(...vis.map((q) => Math.hypot(q.x - x, q.z - z))) : 1;
    HB.hoe(pit, R, x, z, care ? (near < 0.045 ? 0.25 : near < 0.08 ? 0.5 : 0.9) : 0.85, hero, k);
  }
  return n;
}

test('약초 자리: 같은 씨앗은 같은 자리, 다섯 가지가 다 나고, 서서 딸 자리가 늘 있다', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const s = fresh(seed), again = fresh(seed); assert.deepEqual(s.herbs, again.herbs);
    for (const k of Object.keys(HERBS)) assert.ok(s.herbs.some((h) => h.k === k), `${seed} ${k}`);
    for (const h of s.herbs) {
      for (const t of s.trees) assert.ok(Math.hypot(t.x - h.x, t.z - h.z) > t.dia / 2, `${seed} ${h.k}: 나무 속`);
      const q = G.stanceOf(s, h); assert.ok(!S.blockedFor({ ...s, trees: [], herbs: [] }, q.x, q.z, 0.1), `${seed} ${h.k}: 막힌 자리`); assert.ok(s.trees.every((t) => Math.hypot(t.x - q.x, t.z - q.z) > t.dia / 2 + 0.1), `${seed} ${h.k}: 나무에 끼었다`);
    }
    assert.ok(plant(s, 'gosari') && plant(s, 'pyogo') && plant(s, 'deodeok') && plant(s, 'doraji') && plant(s, 'chwi'), `${seed}: 첫날부터 다 만날 수 있다`);
  }
});

test('야생 아스파라거스: 연한 데는 똑 꺾이고, 질긴 밑동은 오래 버티고 맛도 덜하다', () => {
  const s = fresh(), h = kneel(s, plant(s, 'gosari')), P = HB.piecesOf(h);
  const soft = take(s, 0, P[0].tough + 0.06), tough = take(s, 1, P[1].tough * 0.3), tip = take(s, 2, 0.95);
  assert.ok(soft.t < 0.8, `연한 데 ${soft.t}`); assert.ok(tough.t > soft.t * 1.8, `질긴 데 ${tough.t}`);
  assert.ok(soft.e.q > 0.95 && tough.e.q < soft.e.q - 0.1, `${soft.e.q} ${tough.e.q}`); assert.ok(tip.e.g < soft.e.g * 0.35, '끝만 꺾으면 얼마 안 된다');
  // 덜 됐을 때 놓으면 도로 서고, 벌은 없다
  G.grip(s, 3, 0.6); G.gatherTick(s, 1 / 30); G.letGo(s); assert.ok(!h.got.includes(3)); assert.equal(s.gather.grip, null);
  assert.ok(!G.grip(s, 0, 0.6).ok, '이미 꺾은 것'); assert.ok(G.herbG(s, 'gosari') > 0);
});

test('마늘냉이: 꽃대를 남기면 빨리, 다 뜯으면 늦게 난다', () => {
  const s = fresh(), a = kneel(s, plant(s, 'chwi')), P = HB.piecesOf(a); for (let i = 1; i < P.length; i++) take(s, i, 0.6); G.endGather(s); const slow0 = a.wait;
  const b = kneel(s, plant(s, 'chwi')); take(s, 1, 0.6); take(s, 2, 0.6); G.endGather(s); assert.equal(b.wait, HERBS.chwi.wait[0]); assert.ok(slow0 >= b.wait);
  const c = kneel(s, plant(s, 'chwi')), r = take(s, 0, 0.6); assert.ok(r.e.bud); G.endGather(s); assert.equal(c.wait, HERBS.chwi.wait[1]);
  for (let d = 0; d < HERBS.chwi.wait[0]; d++) HB.nightOver(b, false); assert.ok(HB.ready(b)); assert.equal(b.got.length, 0); assert.equal(b.gen, 1); assert.ok(!HB.ready(c));
  // 쇤 잎은 맛이 덜하다
  const old = P.findIndex((p) => p.old > 0.85), young = P.findIndex((p, i) => i && p.old < 0.3), t = { ...a, wait: 0, got: [] }; assert.ok(HB.pickPiece(t, young).q > HB.pickPiece(t, old).q);
});

test('느타리버섯: 비 온 뒤에 돋고, 날마다 피다가 스러진다', () => {
  const h = { id: 1, k: 'pyogo', x: 0, z: 0, ry: 0, seed: 77, gen: 0, got: [], wait: 1, age: 0 }; HB.nightOver(h, false); assert.ok(!HB.ready(h)); HB.nightOver(h, true); assert.ok(HB.ready(h));
  const mean = () => { const P = HB.piecesOf(h); return P.reduce((a, p) => a + p.open, 0) / P.length; }, d1 = mean(); HB.nightOver(h, false); const d2 = mean(); assert.ok(d2 > d1 + 0.15);
  for (let i = 0; i < HERB.rainFor; i++) HB.nightOver(h, false); assert.ok(!HB.ready(h), '며칠 지나면 스러진다');
  // 알맞게 핀 것이 가장 낫다
  const q = (open) => { const t = { ...h, wait: 0, got: [], age: 1 }, P = HB.piecesOf(t), was = P[0].open; P[0].open = open; const r = HB.pickPiece(t, 0).q; P[0].open = was; return r; }; assert.ok(q(0.65) > q(0.2) && q(0.65) > q(1.1));
});

test('괭이질: 살살 파면 온전히, 마구 파면 상하고, 안 파고 당기면 끊긴다', () => {
  const run = (care, k) => { let whole = 0, q = 0, n = 0; for (let i = 0; i < 20; i++) { const h = { id: 1, k: i % 2 ? 'deodeok' : 'doraji', seed: i * 771 + 5, gen: 0, got: [], wait: 0 }, R = HB.rootOf(h), pit = HB.newPit(); n += digOut(pit, R, care, k); const p = HB.pull(pit, R, 1), y = HB.rootYield(h, pit, p.at); whole += y.whole ? 1 : 0; q += y.q; assert.ok(y.g > 0); } return { whole: whole / 20, q: q / 20, n: n / 20 }; };
  const good = run(true, 1), better = run(true, 1.28), rough = run(false, 1);
  assert.ok(good.whole >= 0.85, `온전 ${good.whole}`); assert.ok(good.n < 32, `번수 ${good.n}`); assert.ok(better.n < good.n * 0.9, `좋은 괭이 ${better.n} / ${good.n}`); assert.ok(rough.whole < good.whole - 0.3 && rough.q < good.q, `마구 ${rough.whole} ${rough.q}`);
  const h = { id: 1, k: 'deodeok', seed: 9, gen: 0, got: [], wait: 0 }, R = HB.rootOf(h), pit = HB.newPit(); assert.equal(HB.pull(pit, R, 0.8), null, '힘을 다 써야 끊긴다'); const p = HB.pull(pit, R, 1); assert.ok(!p.whole); assert.ok(HB.rootYield(h, pit, p.at).g < R.g * 0.75);
});

test('구덩이: 흙은 무너져 비탈이 되고, 드러난 뿌리 곁에서만 다칠 낌새가 보인다', () => {
  const h = { id: 1, k: 'deodeok', seed: 3, gen: 0, got: [], wait: 0 }, R = HB.rootOf(h), pit = HB.newPit(), hero = [0, -HERB.standDig]; assert.equal(HB.hoeRisk(pit, R, 0, 0.02, 1, hero), 0, '묻힌 뿌리는 모른다');
  for (let i = 0; i < 6; i++) HB.hoe(pit, R, 0.02, 0.02, 0.3, hero); const N = HERB.grid, C = HERB.span / N; const steep = () => { let m = 0; for (let j = 0; j < N; j++) for (let i = 0; i + 1 < N; i++) m = Math.max(m, Math.abs(pit.d[j * N + i] - pit.d[j * N + i + 1]) / C); return m; }, now = steep(); assert.ok(now < HERB.slope * 1.6, `비탈 ${now}`); const copy = { ...pit, d: [...pit.d] }; HB.slump(copy, 80); pit.d = copy.d; assert.ok(steep() < HERB.slope * 1.08, `다 흘러내린 뒤 ${steep()}`);
  assert.ok(HB.hoeRisk(pit, R, 0, 0.02, 1, hero) > 0.4); assert.ok(HB.hoeRisk(pit, R, 0, 0.02, 0.25, hero) === 0, '살살 긁으면 괜찮다'); assert.ok(pit.d.every(Number.isFinite));
});

test('뿌리 캐기: 괭이가 있어야 하고, 하다 만 자리는 그대로 남는다', () => {
  const s = fresh(), h = plant(s, 'deodeok'); s.player.x = h.x + 0.6; s.player.z = h.z; assert.equal(G.startGather(s, h.id).why, 'nohoe'); s.tools.hoe = 1; kneel(s, h);
  const st0 = s.stamina; assert.ok(G.hoeAt(s, 0.02, 0.02, 0.4).ok); assert.equal(G.hoeAt(s, 0.02, 0.02, 0.4).why, 'cool'); assert.ok(s.stamina < st0); G.gatherTick(s, 0.5); G.endGather(s); assert.ok(h.pit && h.pit.n === 1 && HB.ready(h), '판 자리가 남는다');
  kneel(s, h); const R = HB.rootOf(h); digOut(h.pit, R, true); let out = null; for (let i = 0; i < 90 && !out; i++) out = G.gatherTick(s, 1 / 30, true).find((e) => e.type === 'out' || e.type === 'snap'); assert.equal(out.type, 'out'); assert.equal(G.herbG(s, 'deodeok'), out.g); G.endGather(s); assert.equal(h.wait, HERBS.deodeok.wait[1]); HB.nightOver(h, false); assert.ok(!h.pit, '밤새 메워진다');
});

test('다래끼: 무게가 차면 멈추고, 날마다 시들고, 오래된 것부터 꺼낸다', () => {
  const s = fresh(); G.addHerb(s, 'chwi', 100, 1, 1); s.day = 3; G.addHerb(s, 'chwi', 100, 1); const L = s.basket; assert.equal(L.length, 2); assert.ok(G.freshOf(s, L[0]) < G.freshOf(s, L[1]));
  const v = G.herbValue(s, 'chwi'), t = G.takeHerb(s, 'chwi', 120); assert.equal(t.g, 120); assert.ok(t.q < 1); assert.equal(G.herbG(s, 'chwi'), 80); assert.equal(s.basket.length, 1); assert.ok(G.herbValue(s, 'chwi') < v);
  assert.ok(G.addHerb(s, 'pyogo', 9999, 1).full); assert.equal(G.basketG(s), HERB.cap); const h = plant(s, 'gosari'); s.player.x = h.x + 0.5; s.player.z = h.z; assert.equal(G.startGather(s, h.id).why, 'full');
  const m = s.money, r = G.sellHerbs(s, 'pyogo'); assert.ok(r.ok && r.gain > 0); assert.equal(s.money, m + r.gain); assert.equal(G.herbG(s, 'pyogo'), 0); assert.ok(!G.sellHerbs(s, 'pyogo').ok);
  s.day += 30; G.basketNight(s); assert.equal(s.basket.length, 0);
});

test('벼린 괭이: 쥔 것보다 나을 때만 바꿔 쥔다', () => {
  const s = fresh(); assert.equal(G.useTool(s, 'hoe').why, 'none'); s.goods = { hoe: 2 }; s.qual = { hoe: [0, 1, 1, 0] }; s.tools.hoe = 1; const r = G.useTool(s, 'hoe'); assert.ok(r.ok); assert.equal(r.q, 2); assert.equal(s.tools.hoe, 3); assert.equal(s.goods.hoe, 1); assert.deepEqual(s.qual.hoe, [0, 1, 0, 0]); assert.equal(G.useTool(s, 'hoe').why, 'same');
  assert.ok(G.hoeOf(s) > HERB.hoeK[1]); s.tools.hoe = true; assert.equal(G.hoeOf(s), HERB.hoeK[1], '상점에서 산 괭이');
});

test('아이다의 부탁: 야생 아스파라거스 한 줌 → 약초괭이 → 뿌리 하나', () => {
  const s = fresh(), say = (id) => { const t = ST.startTalk(s, id); let n = t.node; while (n) { for (const l of n.say) assert.equal(typeof ST.lineOf(s, l), 'string'); const r = ST.endNode(s, n, n.opt ? 0 : -1); n = r.next ? ST.nodeOf(r.next) : null; } return t.key; };
  assert.equal(say('f2'), 'herb1'); assert.equal(s.story.side.herb, 1); assert.equal(say('f2'), 'chat'); G.addHerb(s, 'gosari', 70, 0.95); assert.equal(say('f2'), 'herb2'); assert.equal(+s.tools.hoe, 1); assert.equal(G.herbG(s, 'gosari'), 70, '보여 줄 뿐 빼앗지 않는다');
  assert.equal(say('f2'), 'chat'); G.addHerb(s, 'doraji', 60, 0.9); assert.equal(say('f2'), 'herb3'); assert.equal(s.story.side.herb, 3); assert.ok(ST.journal(s).sides.some((q) => q.key === 'herb' && q.done));
});

test('옛 저장(17판)에 약초가 생기고, 새 저장은 그대로 돌아온다', () => {
  const s = fresh(); const h = kneel(s, plant(s, 'gosari')); take(s, 0, 0.7); G.endGather(s); const back = S.deserialize(S.serialize(s)); assert.deepEqual(back.basket, s.basket); assert.deepEqual(back.herbs.find((q) => q.id === h.id).got, h.got);
  const o = JSON.parse(S.serialize(fresh())); o.v = 17; for (const k of ['herbs', 'basket', 'gather', 'kitchen']) delete o[k]; delete o.tools.hoe; delete o.skills.herb; delete o.skills.cook; const n = S.deserialize(JSON.stringify(o)); assert.equal(n.v, S.SAVE_V); assert.ok(n.herbs.length > 10); assert.deepEqual(n.basket, []); assert.equal(n.tools.hoe, 0); assert.equal(n.skills.herb.lv, 1);
});
