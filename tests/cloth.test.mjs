import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as C from '../cloth.mjs';
import * as ST from '../story.mjs';
import { CLOTH, SAE, YARD, DYE } from '../data.mjs';
import { rng, VILLAGE } from '../world.mjs';

const dt = 1 / 60;
/** 낫·베틀·염색통이 있고 바느질을 배운 마을 */
function yard(lv = 1, seed = 7) { const s = ST.beginStory(S.createState(seed)); s.where = 'village'; s.stamina = 5000; s.full = 80; s.clock = 10; s.skills.weave.lv = lv; s.tools.sickle = 1; Object.assign(s.cloth, { have: 1, vat: 1, sew: 1 }); s.player.x = 2.1; s.player.z = 7.7; return s; }
const cut = (s, n = 60, q = 0.9) => { s.cloth.cut = { n, q, d: s.day }; }, tae = (s, q = 0.9, w = 0.6) => { s.cloth.tae.push({ q, w, hang: 0, wet: 0 }); }, yarn = (s, sae = 0, q = 0.9, w = 0.7) => { s.cloth.yarn.push({ sae, q, w }); }, bolt = (s, o = {}) => { s.cloth.bolt.push({ id: 90 + s.cloth.bolt.length, sae: 0, q: 1, v: 0.6, w: 0.8, c: 0, u: 0, mom: 0, r: [], ...o }); };
/** 끝까지 해 본다. bot(s, C, st) → 누르고 있나(참) · 'alt' */
function play(s, k, arg, bot, max = 200) {
  const r = C.startCloth(s, k, arg); assert.ok(r.ok, `${k} ${r.why}`); let t = 0, held = false; const ev = [];
  while (t < max && C.working(s) && !C.working(s).res) { const W = C.working(s), w = W.there && W.wait <= 0 && !W.st.end ? bot(s, W, W.st) : false, on = w === true; if (on && !held) { ev.push(...C.clothPress(s)); held = true; } else if (!on && held) { ev.push(...C.clothRelease(s)); held = false; } if (w === 'alt' && !held) ev.push(...C.clothAlt(s)); ev.push(...C.clothTick(s, dt)); t += dt; }
  const W = C.working(s); assert.ok(W && W.res, `${k} 끝나지 않음`); return { t, ev, res: C.takeCloth(s), n: (type) => ev.filter((e) => e.type === type).length };
}
const GOOD = {
  reap: (s, W, st) => !(st.on && st.g >= Math.min(C.handful(s), s.cloth.stand[st.i].n) - 0.1),
  strip: (s, W, st) => { const lim = C.stripLim(s), n = st.R[st.j].nd.find((x) => x > st.x); return st.v < (n != null && n - st.x < 0.03 + Math.max(0, st.v - lim) * 0.2 ? lim * 0.9 : 0.95); },
  split: (s, W, st) => (st.ph === 'roll' ? st.roll < 1 : st.r < 0.5), weave: (s, W, st) => (!st.go ? true : st.t > 0.24 + st.F + 0.14 ? !st.on : !!st.on), sew: (s, W, st) => { const d = st.x - st.last; return st.on ? d < 1 : d >= 1; },
  dye: (s, W, st) => (st.dips >= 3 && st.ox >= 1 && st.y <= 0 ? 'alt' : st.on ? st.m < 1.4 : st.ox >= 1 && st.y <= 0),
};
const LAZY = (r) => { let on = true, t = 0, n = 0.5; return (s, W, st) => { t += dt; if (t > n) { on = !on; t = 0; n = 0.2 + r() * 1.3; } return st.k === 'dye' && st.dips >= 3 ? 'alt' : on; }; };

test('베기: 한 손에 잡히는 만큼 쥐고 당기면 곱게 베이고, 많이 쥐면 짓이겨진다. 어린 풀은 못 벤다', () => {
  const s = yard(), n0 = C.standing(s), a = play(s, 'reap', 0, GOOD.reap); assert.equal(a.res.n, n0); assert.equal(s.cloth.cut.n, n0); assert.ok(a.res.v > 0.95, `곱게 ${a.res.v}`); assert.ok(a.t < 60, `${a.t}초`); assert.equal(C.standing(s), 0); assert.equal(C.canDo(s, 'reap').why, 'young');
  const g = yard(), b = play(g, 'reap', 0, (q, W, st) => !(st.on && st.g >= 6.9)); assert.ok(b.res.v < a.res.v - 0.1, '한꺼번에 많이 쥐면 상한다'); g.tools.sickle = 0; assert.equal(C.canDo(g, 'reap').why, 'sickle');
  for (let i = 0; i < CLOTH.young; i++) { assert.equal(C.standing(s), 0); C.clothNight(s, true); } assert.ok(C.standing(s) > 0, '며칠 지나면 다시 벨 만큼 자란다'); assert.ok(C.ripeOf(s.cloth.stand[0]) < 0.6); for (let i = 0; i < 4; i++) C.clothNight(s, true); assert.equal(C.ripeOf(s.cloth.stand[0]), 1);
  const h = yard(10); h.tools.sickle = 3; assert.ok(C.handful(h) > C.handful(s) + 2, '숙련과 좋은 낫은 한 손에 더 많이 벤다');
});

test('베다가 자리를 떠도 벤 만큼은 남는다', () => {
  const s = yard(); assert.ok(C.startCloth(s, 'reap').ok); let held = false, n = 0; for (let t = 0; t < 40 && n < 3; t += dt) { const W = C.working(s), w = W.there && W.wait <= 0 && GOOD.reap(s, W, W.st); if (w && !held) { C.clothPress(s); held = true; } else if (!w && held) { n += C.clothRelease(s).filter((e) => e.type === 'reap').length; held = false; } C.clothTick(s, dt); }
  const got = C.working(s).st.n; assert.ok(got >= 8); C.leaveCloth(s); assert.equal(s.cloth.on, null); assert.equal(s.cloth.cut.n, got); assert.equal(C.standing(s), YARD.patch.length * CLOTH.stalks - got);
});

test('훑기: 마디에서 늦추면 겉껍질이 한 줄로 벗겨지고, 내리 당기면 자국이 남는다. 마른 줄기는 더디다', () => {
  const s = yard(); cut(s); const a = play(s, 'strip', 0, GOOD.strip), b = play(s, 'strip', 0, () => true); assert.equal(s.cloth.tae.length, 2); assert.ok(a.res.q > 0.85 && a.res.curl > 0.95, JSON.stringify(a.res)); assert.ok(b.res.q < 0.3 && b.n('skip') === 20); assert.ok(a.t < 30 && b.t < 30); assert.ok(a.res.w > b.res.w, '깨끗이 훑을수록 희다'); assert.equal(s.cloth.cut.n, 20);
  const d = yard(); cut(d); d.day += 3; const c = play(d, 'strip', 0, GOOD.strip); assert.ok(c.res.q < a.res.q - 0.1, '묵히면 겉껍질이 말라붙는다'); assert.equal(C.canDo(yard(), 'strip').why, 'stalk');
});

test('바래기: 볕에 널수록 희어지고, 물을 축이면 더 빨리, 궂은 날은 더디다', () => {
  const run = (sun, wet) => { const s = yard(); tae(s, 0.9, 0.2); assert.equal(C.hangTae(s).n, 1); for (let i = 0; i < 3; i++) { if (wet) C.wetTae(s); C.clothNight(s, sun); } C.takeTae(s); return s.cloth.tae[0]; }; const a = run(true, true), b = run(true, false), c = run(false, true);
  assert.ok(a.w > b.w + 0.15 && b.w > c.w + 0.1, `${a.w} ${b.w} ${c.w}`); assert.ok(a.w >= 0.99, '맑은 날 물을 축여 사흘이면 눈처럼 희다'); assert.equal(a.hang, 0); const s = yard(); assert.equal(C.hangTae(s).ok, false); tae(s); C.hangTae(s); assert.equal(C.canDo(s, 'split', 0).why, 'tae', '널어 둔 것은 걷어야 쓴다');
});

test('째기·삼기: 갈라지는 자리를 가운데로 지키면 고른 실이 되고, 가늘수록 어렵다. 서툴러도 실은 나온다', () => {
  const a = yard(3); tae(a, 1); tae(a, 1); tae(a, 1); const g = play(a, 'split', 0, GOOD.split), h = play(a, 'split', 0, LAZY(rng(3))); assert.ok(g.res.q > 0.9 && g.t < 30, JSON.stringify([g.t, g.res])); assert.ok(h.res.q < g.res.q - 0.15 && h.t < 60, JSON.stringify([h.t, h.res])); assert.equal(g.n('joined'), CLOTH.slivers);
  assert.equal(C.canDo(a, 'split', 2).why, 'skill'); assert.ok(C.canDo(a, 'split', 1).ok); const idle = (sae, lv) => { const s = yard(lv); tae(s, 1); return play(s, 'split', sae, (q, W, st) => (st.ph === 'roll' ? st.roll < 1 : LZ(q, W, st))).res.q; }, r = rng(9); let LZ = LAZY(rng(11)); const k0 = idle(0, 7); LZ = LAZY(rng(11)); const k2 = idle(2, 7); assert.ok(k2 < k0, `가는 실이 더 어렵다 ${k0} ${k2}`);
});

test('짜기: 날실은 하룻밤 걸고, 북이 다 건너간 뒤에 발을 바꾸면 고르다. 서두르면 북이 걸린다', () => {
  const s = yard(); assert.equal(C.canDo(s, 'weave').why, 'warp'); assert.equal(C.setWarp(s, 0).why, 'yarn'); yarn(s); assert.ok(C.setWarp(s, 0).ok); assert.equal(s.cloth.yarn.length, 0); yarn(s); assert.equal(C.canDo(s, 'weave').why, 'wait'); s.day++; const a = play(s, 'weave', 0, GOOD.weave), b = s.cloth.bolt[0]; assert.equal(b.r.length, CLOTH.rows); assert.ok(b.q >= 2, `솜씨 ${b.q}`); assert.ok(a.t < 40, `${a.t}초`); assert.equal(s.cloth.loom, null); assert.equal(s.cloth.yarn.length, 0, '씨실도 한 굿 든다');
  const g = yard(); yarn(g); yarn(g); C.setWarp(g, 0); g.day++; const c = play(g, 'weave', 0, (q, W, st) => { W.z = (W.z || 0) + dt; if (W.z > 0.3) { W.z = 0; W.y = !W.y; } return !!W.y; }); assert.ok(c.n('snag') > 10, '너무 빠르면 북이 걸린다'); assert.ok(g.cloth.bolt[0].v < b.v - 0.2); assert.ok(c.t < 60, `서툴러도 끝난다 ${c.t}`);
  const h = yard(), z = rng(5); yarn(h); yarn(h); C.setWarp(h, 0); h.day++; const d = play(h, 'weave', 0, LAZY(z)); assert.ok(d.t < 75 && h.cloth.bolt.length === 1);
});

test('짜다 만 베는 베틀에 그대로 남는다', () => {
  const s = yard(); yarn(s); yarn(s); C.setWarp(s, 0); s.day++; assert.ok(C.startCloth(s, 'weave').ok); let held = false; for (let t = 0; t < 12; t += dt) { const W = C.working(s), w = W.there && W.wait <= 0 && GOOD.weave(s, W, W.st); if (w !== held) { w ? C.clothPress(s) : C.clothRelease(s); held = w; } C.clothTick(s, dt); }
  const n = s.cloth.loom.rows.length; assert.ok(n > 5 && n < CLOTH.rows); C.leaveCloth(s); assert.equal(s.cloth.on, null); assert.equal(s.cloth.loom.rows.length, n); const o = S.deserialize(S.serialize(s)); assert.equal(o.cloth.loom.rows.length, n); play(o, 'weave', 0, GOOD.weave); assert.equal(o.cloth.bolt[0].r.length, CLOTH.rows);
});

test('하늘잎 물: 거듭 담글수록 짙어지고, 푸르러지기 전에 다시 담그면 얼룩진다', () => {
  const dips = (n) => { const s = yard(); bolt(s); const r = play(s, 'dye', 0, (q, W, st) => (st.dips >= n && st.ox >= 1 && st.y <= 0 ? 'alt' : st.on ? st.m < 1.4 : st.ox >= 1 && st.y <= 0)); return { ...r, b: s.cloth.bolt[0] }; }; const a = dips(1), b = dips(3), c = dips(6); assert.ok(a.b.c < b.b.c && b.b.c < c.b.c); assert.deepEqual([a, b, c].map((r) => C.dyeName(r.b.c)), ['새벽빛', '호수빛', '밤하늘빛']); assert.equal(c.b.u, 0); assert.ok(b.t < 30, `${b.t}`); assert.ok(C.boltValue(b.b) > C.boltValue(a.b));
  const s = yard(); bolt(s); play(s, 'dye', 0, (q, W, st) => (st.dips >= 4 && !st.on ? 'alt' : st.on ? st.m < 1 : st.y <= 0)); assert.ok(s.cloth.bolt[0].u > 0.3, `얼룩 ${s.cloth.bolt[0].u}`); assert.equal(DYE[0][0], 0);
});

test('바느질: 땀이 고르면 솜씨가 오르고, 천의 솜씨도 옷에 남는다', () => {
  const s = yard(5); bolt(s, { q: 3, v: 0.95, sae: 1, c: 0.55 }); const a = play(s, 'sew', 0, GOOD.sew); assert.equal(s.cloth.bolt.length, 0); const w = s.cloth.wear[0]; assert.equal(w.q, 3); assert.equal(C.wearName(w), '호수빛 잔올 은쐐기 튜닉'); assert.ok(a.t < 32, `${a.t}`); assert.equal(a.n('seam'), CLOTH.seams); assert.ok(a.res.first);
  const g = yard(5); bolt(g, { q: 3, v: 0.95 }); const b = play(g, 'sew', 0, () => false); assert.ok(g.cloth.wear[0].q <= 1, '손을 놓고 있으면 엉성한 옷'); assert.ok(b.t < 40); const h = yard(5); bolt(h, { q: 3, v: 0.95 }); play(h, 'sew', 0, () => true); assert.ok(h.cloth.wear[0].q <= 1);
  const n = yard(); n.cloth.sew = 0; bolt(n); assert.equal(C.canDo(n, 'sew').why, 'learn');
});

test('입기: 한낮 바깥에서만 기력이 덜 들고, 팔면 벗는다', () => {
  const s = yard(); s.cloth.wear.push({ id: 5, k: 'jeoksam', sae: 2, q: 3, w: 1, c: 0.4, u: 0 }); const used = () => { const a = s.stamina; S.spend(s, 100); return Math.round((a - s.stamina) * 10) / 10; }; assert.equal(used(), 100); assert.ok(C.wearIt(s, 5).on); assert.ok(Math.abs(used() - (100 - 100 * C.coolOf(s.cloth.wear[0]))) < 0.2); s.clock = 21; assert.equal(used(), 100); s.clock = 12; s.where = 'mine'; assert.equal(used(), 100); s.where = 'village'; const m = s.money, v = C.wearValue(s.cloth.wear[0]); assert.ok(C.sellCloth(s, 'wear', 0).ok); assert.equal(s.money, m + v); assert.equal(s.cool, 0); assert.equal(C.wornOf(s), null); assert.equal(used(), 100);
});

test('하던 일: 자리를 뜨면 멈추고 이어 하면 그대로. 버리면 베는 돌아온다', () => {
  const s = yard(); cut(s); C.startCloth(s, 'strip'); for (let t = 0; t < 4; t += dt) { if (t > 2) C.clothPress(s); C.clothTick(s, dt); } const x = C.working(s).st.x; assert.ok(x > 0); C.leaveCloth(s); assert.ok(!C.atCloth(s)); for (let t = 0; t < 2; t += dt) C.clothTick(s, dt); assert.equal(C.working(s).st.x, x); assert.equal(C.canDo(s, 'split').why, 'busy'); const o = S.deserialize(S.serialize(s)); assert.ok(C.resumeCloth(o)); assert.ok(C.atCloth(o)); assert.equal(C.working(o).st.x, x); C.dropCloth(o); assert.equal(o.cloth.on, null);
  const b = yard(); bolt(b); C.startCloth(b, 'sew', 0); assert.equal(b.cloth.bolt.length, 0); C.dropCloth(b); assert.equal(b.cloth.bolt.length, 1);
});

test('서툰 손도 어떤 일이든 90초 안에 끝난다', () => {
  for (let i = 0; i < 6; i++) { const r = rng(40 + i), s = yard(1 + i * 2); for (const k of ['reap', 'strip', 'split', 'weave', 'dye', 'sew']) { cut(s); if (k === 'split') tae(s); if (k === 'weave') { yarn(s); yarn(s); C.setWarp(s, 0); s.day++; } if (k === 'dye' || k === 'sew') bolt(s); const q = play(s, k, 0, LAZY(r), 90); assert.ok(q.t < 90, `${k} ${q.t}`); s.cloth.tae = []; s.cloth.yarn = []; s.cloth.bolt = []; } }
});

test('마당 자리: 일하는 자리가 막혀 있지 않고, 저마다 가까이 서면 잡힌다. 베틀과 염색통은 얻어야 생긴다', () => {
  const s = yard(), at = (k, st = {}) => { const a = C.seatOf(k, st); s.player.x = a.x; s.player.z = a.z; return S.nearStation(s, a.face); }; for (const i of YARD.patch.keys()) { const a = C.seatOf('reap', { i }); assert.ok(!S.blocked(s, a.x, a.z), `포기 ${i}`); assert.equal(at('reap', { i }).type, 'patch', `포기 ${i}`); }
  assert.equal(at('weave').type, 'loom'); assert.equal(at('strip').type, 'bench'); assert.equal(at('dye').type, 'vat'); s.cloth.have = 0; s.cloth.vat = 0; const l = at('weave'); assert.ok(!l || l.type !== 'loom'); assert.ok(!S.blocked(s, YARD.loom.x, YARD.loom.z), '베틀이 없으면 빈 헛간'); assert.notEqual((at('dye') || {}).type, 'vat');
});

test('옛 저장(18판)은 길쌈이 없던 자리에 새로 생긴다', () => {
  const o = JSON.parse(S.serialize(yard())); o.v = 18; delete o.cloth; delete o.cool; delete o.tools.sickle; delete o.skills.weave; const s = S.deserialize(JSON.stringify(o)); assert.equal(s.v, S.SAVE_V); assert.equal(s.cloth.stand.length, YARD.patch.length); assert.equal(s.tools.sickle, 0); assert.equal(s.skills.weave.lv, 1); assert.equal(s.cool, 0);
});
