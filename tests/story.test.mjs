import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as ST from '../story.mjs';
import * as N from '../npc.mjs';
import * as CL from '../cloth.mjs';
import { HOUSE, CLOCK } from '../data.mjs';

const fresh = () => ST.beginStory(S.createState(7));
// 대화를 끝까지 넘긴다. pick(마디) = 고를 말 번호(기본: 마지막)
function talk(s, id, pick = (o) => o.length - 1) {
  const t = ST.startTalk(s, id); let node = t.node; const seen = [], ev = [];
  for (let i = 0; node && i < 30; i++) {
    for (const l of node.say) { const x = ST.lineOf(s, l); assert.equal(typeof x, 'string'); seen.push(x); }
    const o = ST.optsOf(s, node), r = ST.endNode(s, node, node.opt ? pick(o) : -1); ev.push(...r.ev); node = r.next ? ST.nodeOf(r.next) : null;
  }
  return { key: t.key, seen, ev };
}

test('대화 자료: 이어지는 마디·하는 일·사람이 모두 있다', () => {
  for (const [k, n] of Object.entries(ST.T)) {
    assert.ok(n.say.length, k); if (n.who) assert.ok(ST.FOLK[n.who], `${k} ${n.who}`);
    if (n.go) assert.ok(ST.T[n.go], `${k} → ${n.go}`);
    for (const o of n.opt || []) if (o[1]) assert.ok(ST.T[o[1]], `${k} → ${o[1]}`);
    if (n.opt) assert.ok(n.opt.some((o) => !o[3]), `${k}: 늘 고를 수 있는 말이 하나는 있어야 한다`);
  }
  for (const q of ST.STEPS) { if (typeof q.talk === 'string') assert.ok(ST.T[q.talk], q.id); assert.ok(q.id === 'free' || q.ok || q.talk, `${q.id}: 넘어갈 길이 없다`); }
});

test('처음부터 끝까지 이야기가 이어진다', () => {
  const s = fresh(), at = () => ST.stepOf(s).id, tick = () => ST.tickStory(s), chapters = [];
  const T = () => { for (const e of tick()) if (e.type === 'chapter') chapters.push(e.ch); };
  const go = (id, pick) => { const r = talk(s, id, pick); for (const e of r.ev) if (e.type === 'chapter') chapters.push(e.ch); T(); return r; };
  assert.equal(at(), 'maro1'); go('maro'); assert.equal(at(), 'beom1'); go('beom'); assert.equal(s.rice, 2); assert.equal(at(), 'mine1');
  S.addLump(s, 'copper', 5, 0.8); T(); assert.equal(at(), 'nuri1'); const r = go('nuri', () => 0); assert.ok(r.ev.some((e) => e.type === 'panel' && e.panel === 'shop')); assert.equal(at(), 'sell1');
  s.stats.earned = 100; s.ores = []; T(); assert.equal(at(), 'haemi1'); s.full = 20; go('haemi', () => 0); assert.equal(s.full, 100); assert.equal(at(), 'sleep1');
  S.goVillage(s, true); S.rest(s); T(); assert.equal(at(), 'dodam1'); assert.deepEqual(chapters, [2]);
  go('dodam', () => 0); go('hansol'); assert.equal(s.tools.axe, 1); assert.ok(s.tools.saw); assert.equal(at(), 'fell1');
  s.stats.trees = 1; T(); assert.equal(at(), 'kiln1'); s.kiln = { kg: 100, lit: s.day }; T(); assert.equal(at(), 'char1');
  assert.equal(ST.startTalk(s, 'dodam').key, 'char0'); s.charcoal = 12; go('dodam'); assert.equal(s.charcoal, 2); assert.equal(at(), 'forge1');
  s.stats.forged = 1; T(); go('dodam'); assert.equal(at(), 'maro2'); go('maro'); assert.equal(at(), 'garam1'); assert.ok(N.present(s).includes('garam'));
  s.money = 100; go('garam'); assert.equal(at(), 'loan1'); assert.equal(ST.startTalk(s, 'garam').key, 'loan0'); s.money = 400; go('garam', () => 0); assert.equal(s.story.loan, 0); assert.equal(s.money, 100); assert.equal(at(), 'plot1');
  s.house = { stage: 0, done: false }; T(); go('dolmi'); assert.equal(at(), 'build1'); s.house.done = true; s.house.stage = HOUSE.stages.length; T(); assert.equal(at(), 'maro3');
  const p = go('maro', () => 0); assert.ok(p.ev.some((e) => e.type === 'party')); assert.equal(at(), 'beom2'); assert.deepEqual(s.story.place, {});
  go('beom'); assert.equal(at(), 'deep1'); s.deepest = 5; T(); assert.equal(at(), 'deep2'); s.story.flags.lamp = 1; T(); go('beom', () => 0); assert.equal(at(), 'dodam3');
  go('dodam'); assert.equal(at(), 'mats1'); assert.equal(ST.startTalk(s, 'dodam').key, 'mats0'); s.metal.iron = 5; S.addLump(s, 'crystal', 4, 0.9); go('dodam'); assert.ok(Math.abs(s.metal.iron - 1) < 0.01); assert.equal(at(), 'wait1');
  S.rest(s); T(); assert.equal(at(), 'light1'); s.where = 'village'; Object.assign(s.player, { x: 12.7, z: 5.2 }); assert.ok(ST.lampReady(s)); s.clock = 12; assert.ok(!ST.lampHour(s)); s.clock = 18.5; assert.ok(ST.lampHour(s));
  // 끝맺음
  let node = ST.nodeOf('end1'), ev = []; for (let i = 0; node && i < 9; i++) { const e = ST.endNode(s, node, node.opt ? 0 : -1); ev.push(...e.ev); node = e.next ? ST.nodeOf(e.next) : null; }
  assert.ok(ev.some((e) => e.type === 'credits')); T(); assert.equal(at(), 'free'); assert.deepEqual(chapters, [2, 3, 4, 5, 6]);
});

test('갈 곳 표시: 걸음마다 마을에서 찾아갈 자리가 있다', () => {
  const s = fresh(); s.clock = 10;
  for (let i = 0; i < ST.STEPS.length - 1; i++) { s.story.step = i; s.story.ch = ST.STEPS[i].ch; s.story.garam = true; s.story.place = {}; const m = ST.markOf(s); assert.ok(m && Number.isFinite(m.x) && Number.isFinite(m.z), ST.STEPS[i].id); assert.equal(typeof ST.goalText(s), 'string'); }
});

test('찾아갈 사람이 마을에 없으면 다음에 만날 자리와 시각을 알린다', () => {
  const s = fresh(), at = (id, h) => { s.story.step = ST.STEPS.findIndex((q) => q.id === id); s.story.garam = true; s.story.place = {}; s.clock = h; return { m: ST.markOf(s), g: ST.goalText(s) }; };
  // 길드 서기는 저녁에 마을을 떠났다가 아침 9시에 게시판 앞으로 온다: 숲에서 사라진 자리가 아니라 게시판을 가리킨다
  for (const h of [20.5, 23, 2, 8.8]) { const { m, g } = at('garam1', h); assert.ok(m.in, `${h}시`); assert.deepEqual([m.x, m.z], N.SPOT.ledger.slice(0, 2)); assert.match(g, /아침 9시에 온다/); }
  // 나와 있을 때는 그 사람이 선 자리를 그대로 따라간다
  for (const h of [9.05, 9.2, 12, 17]) { const { m, g } = at('garam1', h), p = N.whereIs(s, 'garam'); assert.ok(!m.in); assert.deepEqual([m.x, m.z], [p.x, p.z]); assert.doesNotMatch(g, /시에/); }
  // 누구를 찾든, 없을 때 가리키는 곳은 만날 수 있는 자리이다
  for (const q of ST.STEPS) if (q.who && !q.st && !q.at) for (let h = 0; h < 24; h += 0.5) { const { m, g } = at(q.id, h); if (m.in) { assert.ok(Object.values(N.SPOT).some((p) => p[0] === m.x && p[1] === m.z && p[3] !== 'in'), `${q.id} ${h}시`); assert.match(g, /(아침|낮|저녁) \d+시에 (온다|나온다)/); } }
});

test('잡담: 모두가 아침·저녁·비 오는 날 할 말이 있다', () => {
  const s = fresh(); s.story.step = ST.STEPS.length - 1; s.story.ch = 6; s.story.garam = true; Object.assign(s.story.side, { horse: 3, quartz: 3, mill: 3, herb: 3, loom: 3 });
  for (const id of N.present(s)) for (const h of [8, 15, 20]) for (const rain of [0, 0.6]) for (let i = 0; i < 6; i++) { s.clock = h; const t = ST.startTalk(s, id, { rain }); assert.equal(t.key, 'chat'); assert.ok(t.node.say.every((l) => typeof l === 'string' && l.length > 1), id); }
});

test('덤 이야기: 나무 그리핀·루멘석·맷돌', () => {
  const s = fresh(); s.story.step = 5; const r = talk(s, 'bori', () => 0); assert.equal(r.key, 'horse1'); assert.equal(s.story.side.horse, 1); s.floor = 1; assert.equal(ST.chestFind(s), null); s.floor = 3; assert.equal(ST.chestFind(s), '나무 그리핀');
  talk(s, 'bori'); assert.equal(s.story.side.horse, 3); assert.ok(S.oreKg(s, 'emerald') > 0);
  s.story.side.mill = 1; s.story.step = 20; const p = N.SPOT.pot; s.sled = { x: p[0] + 2, z: p[1], kind: 'stone', stone: 'granite', w: 100, value: 10 }; assert.equal(talk(s, 'haemi').key, 'mill2'); assert.equal(s.sled, null); assert.equal(ST.stewPrice(s), 20);
});

test('덤 이야기: 어머니의 베틀 — 짜다 만 천을 잇고, 옷을 짓고, 염색통을 돌려받는다', () => {
  const s = fresh(); s.story.step = 8; s.story.ch = 2; s.clock = 9; assert.ok(N.present(s).includes('f1')); const goal = () => ST.SIDES.loom.goal(s);
  assert.equal(talk(s, 'f1', () => 0).key, 'loom1'); assert.equal(s.story.side.loom, 1); assert.ok(s.tools.sickle >= 1 && s.cloth.have); const L = s.cloth.loom; assert.equal(L.rows.length, L.mom); assert.ok(L.N > L.mom && CL.loomReady(s)); assert.match(goal(), /은쐐기풀을 벤다/);
  s.cloth.cut = { n: 25, q: 1, d: s.day }; assert.match(goal(), /훑는다/); s.cloth.cut = null; s.cloth.tae.push({ q: 0.9, w: 0.3 }); assert.match(goal(), /실 한 타래/); s.cloth.tae = []; s.cloth.yarn.push({ sae: 0, q: 0.8, w: 0.5 }); assert.match(goal(), /마저 짠다/);
  assert.ok(CL.canDo(s, 'weave').ok, '어머니의 베에는 막실도 씨실이 된다'); assert.equal(talk(s, 'f1').key, 'chat'); L.weft = s.cloth.yarn.pop(); while (L.rows.length < L.N - 1) L.rows.push(0.9);
  s.stamina = 500; assert.ok(CL.startCloth(s, 'weave').ok); for (let t = 0; t < 20 && !CL.working(s).res; t += 1 / 30) { if (CL.working(s).there && !CL.working(s).st.go) CL.clothPress(s); CL.clothTick(s, 1 / 30); } CL.takeCloth(s); assert.ok(s.cloth.bolt[0].mom); assert.equal(CL.sellCloth(s, 'bolt', 0).ok, false, '어머니의 천은 팔지 않는다');
  assert.match(goal(), /보여 준다/); assert.equal(talk(s, 'f1').key, 'loom2'); assert.equal(s.cloth.sew, 1); assert.equal(s.story.side.loom, 2); assert.match(goal(), /짓는다/); s.cloth.wear.push({ id: 9, k: 'jeoksam', sae: 1, q: 1, w: 0.7, c: 0, u: 0, mom: 26 });
  assert.equal(talk(s, 'f1').key, 'loom3'); assert.ok(s.cloth.vat && s.story.side.loom === 3); assert.equal(talk(s, 'f1').key, 'chat');
});

test('업적은 한 번만 뜬다', () => {
  const s = fresh(); s.stats.mined = 1; assert.equal(ST.tickStory(s).filter((e) => e.type === 'feat').length, 1); assert.equal(ST.tickStory(s).filter((e) => e.type === 'feat').length, 0); assert.ok(CLOCK.late > 24);
});

test('아버지의 등: 8층에서만, 이야기가 거기까지 갔을 때만, 걸어갈 수 있는 막다른 곳에 있다', () => {
  for (const seed of [1, 7, 23, 99]) {
    const s = ST.beginStory(S.createState(seed)); s.deepest = 8; S.enterFloor(s, 8); assert.ok(!s.stations.some((q) => q.type === 'relic'));
    s.story.step = ST.STEPS.findIndex((q) => q.id === 'deep1'); s.deepest = 5; ST.tickStory(s); assert.equal(ST.stepOf(s).id, 'deep2');
    S.enterFloor(s, 8); const r = s.stations.find((q) => q.type === 'relic'); assert.ok(r, `씨앗 ${seed}`); assert.equal(s.map.cells[Math.floor(r.z) * s.map.w + Math.floor(r.x)], '.');
    assert.ok(Math.hypot(r.x - s.player.x, r.z - s.player.z) > 4); const m = ST.markOf(s); assert.equal(m.type, 'relic');
    S.enterFloor(s, 7); assert.ok(!s.stations.some((q) => q.type === 'relic'));
  }
});

test('옛 저장: 이야기가 없으면 이어 붙이고, 이미 한 일은 지나간다', () => {
  const s = S.createState(3); s.stats.mined = 5; s.stats.earned = 400; ST.adopt(s); assert.equal(ST.stepOf(s).id, 'maro1'); assert.equal(s.story.place.maro, undefined);
  s.story.step = 2; ST.tickStory(s); assert.equal(ST.stepOf(s).id, 'nuri1'); const t = S.deserialize(S.serialize(s)); assert.equal(t.story.step, s.story.step);
});

test('가까운 장소: 바라보는 쪽을 고르고 등 뒤의 것은 안 고른다', () => {
  const s = S.createState(5), P = s.player; Object.assign(P, { x: 12, z: 4.4 }); assert.equal(S.nearStation(s, Math.PI).type, 'mine');
  Object.assign(P, { x: 12, z: 6.55 }); const q = S.nearStation(s, Math.PI); assert.ok(!q || q.type !== 'shop');
});

test('이미 물은 말은 다시 나오지 않는다: 늘 첫 줄만 골라도 대화가 끝난다', () => {
  for (const k of Object.keys(ST.T)) {
    const s = fresh(), seen = new Set(); let key = k, n = 0;
    for (; key && n < 20; n++) { seen.add(key); const node = ST.nodeOf(key), o = ST.optsOf(s, node, seen); assert.ok(!node.opt || o.length, k); key = (node.opt ? o[0][1] : node.go) || null; }
    assert.ok(n < 12, `${k}: 돌고 돈다`);
  }
});
