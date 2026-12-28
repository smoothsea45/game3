import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as G from '../gather.mjs';
import * as K from '../cook.mjs';
import * as ST from '../story.mjs';
import { DISHES, COOK, PANTRY, MEAL_FX, KITCHEN } from '../data.mjs';
import { rng, VILLAGE } from '../world.mjs';

const dt = 1 / 30, HERB5 = ['gosari', 'chwi', 'pyogo', 'deodeok', 'doraji'], jit = (r, a) => (r() - 0.5) * 2 * a;
/** 솥이 길들고 재료가 넉넉한 부엌에 앉기 전 */
function kitchen(lv = 1, seed = 7) { const s = ST.beginStory(S.createState(seed)); s.where = 'village'; s.stamina = 900; s.full = 50; s.player.x = 2.1; s.player.z = 9.0; for (const k of HERB5) G.addHerb(s, k, 400, 0.9); s.kitchen.pot = 1; s.kitchen.hold = { rice: 10, jang: 10, salt: 10, oil: 10, honey: 10 }; s.skills.cook.lv = lv; return s; }
/** 앉아서 일할 때까지 흘린다 */
function sit(s, key) { const r = K.startCook(s, key, 0); assert.ok(r.ok, `${key} ${r.why}`); for (let i = 0; i < 120 && !(s.kitchen.on.there && s.kitchen.on.wait <= 0); i++) K.cookTick(s, dt); assert.ok(s.kitchen.on.there); return s.kitchen.on; }
/** 이만큼(초) 흘린다. I = 겨눈 자리 */
function run(s, sec, each, I = {}) { const ev = []; for (let t = 0; t < sec; t += dt) { ev.push(...K.cookTick(s, dt, I)); if (!s.kitchen.on || s.kitchen.on.res) break; if (each && each(s.kitchen.on.st, s.kitchen.on) === false) break; } return ev; }
/** 음식 하나를 끝까지: 'good' 눈치 빠른 손, 'lazy' 아무 때나 아무 데나 누르는 손 */
function play(s, key, how, r) {
  const res = K.startCook(s, key, 0); assert.ok(res.ok, `${key} ${res.why}`); const C = s.kitchen.on, I = { x: 0, y: 0 }; let t = 0, held = false, holdT = 0, think = 0, aim = 0;
  const press = () => { K.cookPress(s, I); held = true; holdT = 0; }, rel = () => { K.cookRelease(s, I); held = false; }, tap = () => { press(); rel(); };
  while (t < 260 && s.kitchen.on && !C.res) {
    t += dt; K.cookTick(s, dt, I); if (C.res || !s.kitchen.on) break; if (held) holdT += dt; think -= dt; if (C.wait > 0 || !C.there) { if (held) rel(); continue; } const st = C.st, v = K.cookVerb(s);
    if (how === 'lazy') { if (think <= 0) { think = 0.35 + r() * 1.2; I.x = jit(r, 0.12); I.y = jit(r, 0.07); if (held) rel(); else if (r() < 0.8) press(); if (v.alt && r() < 0.12) K.cookAlt(s, I); } continue; }
    const F = C.F, wood = (n) => { if (think > 0) return; const L = F.L.filter((l) => l.f > 0.2).length; if (L < n) { K.addLog(s); think = 0.5; } else if (L > n) { K.pullLog(s); think = 0.4; } };
    if (st.k === 'cut') { const q = COOK.cut[st.h], it = st.it[st.j], last = it.c.length ? it.c[it.c.length - 1] : 0; if (held) rel(); if (st.x - last >= q.w * (1 + (aim ||= jit(r, 0.12)))) { press(); aim = 0; } }
    else if (st.k === 'soup') { wood(C.P.T < 0.97 ? 4 : 2); if (!st.in) { if (C.P.T > 0.97) tap(); } else if (st.salt < 0.95) { if (!held) press(); } else { if (held) rel(); if (st.done >= 1) K.cookAlt(s, I); } }
    else if (st.k === 'toen') { wood(C.P.T < 0.97 ? 4 : 2); if (!st.jang) tap(); else if (st.mix < 1) { if (!held) press(); } else if (!st.in) { if (held) rel(); if (C.P.T > 0.98) tap(); } else if (st.done > 0.95) K.cookAlt(s, I); }
    else if (st.k === 'blanch') { wood(C.P.T < 0.97 ? 4 : 3); if (!st.in) { if (C.P.T > 0.98) tap(); } else if (st.done > 1) tap(); }
    else if (st.k === 'bap') { if (st.open) { if (!held) press(); } else if (C.P.T < 0.985) wood(4); else if (st.ab < 1) wood(2); else if (!st.in) tap(); else if (st.stm < 1) wood(0); else tap(); }
    else if (st.k === 'grill') { if (held) rel(); if (think <= 0) { const p = st.P.find((q) => q.on && q.fl <= 0 && (q.c[q.dn] > 0.9 || (q.c[0] > 0.8 && q.c[1] > 0.8))); if (p) { I.x = p.x; I.y = p.y; press(); think = 0.30; } else if (st.P.some((q) => q.on && q.o < 1 && q.c[q.dn ^ 1] > 0.5) && st.cd <= 0) { K.cookAlt(s, I); think = 0.4; } } }
    else if (st.k === 'rub') { if (held) { if (st.g > 0.95) rel(); } else if (st.cd <= 0) press(); }
    else if (st.k === 'fry') { wood(2); if (!st.oil) { if (st.pt > 0.45) tap(); } else if (!st.in) tap(); else if (st.done > 1) K.cookAlt(s, I); else if (st.st > 0.62) tap(); }
    else if (st.k === 'scrub') { if (!held) press(); } else if (st.k === 'season') { if (st.pt < 0.55 && !held) wood(2); else if (!held) press(); }
  }
  return { t, C, res: C.res };
}

test('녹슨 솥: 길들이기 전에는 음식을 못 짓고, 녹을 벗기고 기름을 먹이면 쓸 수 있다', () => {
  const s = kitchen(); s.kitchen.pot = 0; assert.equal(K.canCook(s, 'guk').why, 'rust'); assert.ok(K.knows(s, 'season')); const C = sit(s, 'season'); assert.equal(s.kitchen.hold.oil, 9); assert.equal(C.F.L.length, 0, '불은 나중에 지핀다');
  assert.equal(K.cookVerb(s).main.t, '문지르기'); assert.equal(K.cookVerb(s).fire, false); K.cookPress(s); const ev = run(s, 8, (st) => st.k === 'scrub'); assert.ok(ev.some((e) => e.type === 'letters'), '녹 밑에서 글자가 드러난다');
  run(s, 1); assert.equal(K.cookVerb(s).main.t, '장작 넣기'); K.cookPress(s); K.cookPress(s); assert.equal(C.F.L.length, 2); run(s, 8, (st) => st.pt < 0.6); assert.equal(K.cookVerb(s).main.t, '기름 먹이기'); K.cookPress(s); let done = null; for (let i = 0; i < 600 && !done; i++) done = K.cookTick(s, dt).find((e) => e.type === 'tamed'); assert.ok(done);
  assert.equal(s.kitchen.pot, 1); assert.equal(s.kitchen.on, null); assert.equal(K.canCook(s, 'season').why, 'done'); assert.ok(K.canCook(s, 'guk').ok); assert.equal(s.stats.meals || 0, 0, '솥 일은 밥상에 안 센다');
});

test('눈치 빠른 손: 여섯 가지가 모두 40초 안에 맛깔나게 된다', () => {
  for (const key of K.MENU) for (let i = 0; i < 4; i++) { const s = kitchen(1, 7 + i), R = play(s, key, 'good', rng(i + 1)); assert.ok(R.res, key); assert.ok(R.t < 40, `${key} ${R.t.toFixed(0)}초`); assert.ok(R.res.q >= 2, `${key} ${R.res.q} ${JSON.stringify(R.C.sc)}`); }
});

test('서툰 손: 아무렇게나 눌러도 뒤로 가지 않고 끝까지 되고, 솜씨만 낮다', () => {
  let low = 0, n = 0; for (const key of K.MENU) for (let i = 0; i < 6; i++) { const s = kitchen(1, 20 + i), R = play(s, key, 'lazy', rng(i * 7 + 3)); assert.ok(R.res, `${key} 안 끝남 ${JSON.stringify(R.C.st).slice(0, 160)}`); n++; if (R.res.q < 3) low++; }
  assert.ok(low > n * 0.8);
});

test('드는 것: 다래끼와 찬장에서 꺼내 쓰고, 모자라면 못 벌인다', () => {
  const s = kitchen(), a = G.herbG(s, 'chwi'); sit(s, 'bap'); assert.equal(Math.round(a - G.herbG(s, 'chwi')), 40); assert.equal(s.kitchen.hold.rice, 8); assert.equal(s.kitchen.hold.oil, 9); assert.equal(K.canCook(s, 'guk').why, 'busy');
  const q = kitchen(); q.kitchen.hold = {}; assert.equal(K.canCook(q, 'guk').why, 'need'); assert.deepEqual(K.needOf(q, 'guk').map((n) => n.ok), [true, false]); q.money = 10; assert.ok(K.buyPantry(q, 'salt').ok); assert.equal(q.money, 10 - PANTRY.salt.cost); assert.equal(K.buyPantry(q, 'rice').why, 'money'); q.kitchen.hold.salt = COOK.hold; assert.equal(K.buyPantry(q, 'salt').why, 'full');
});

test('맑은 국: 은근히 끓이면 맑고, 팔팔 끓이면 탁하다. 소금은 먹어 봐야 안다', () => {
  const cook = (logs) => { const s = kitchen(), C = sit(s, 'guk'); C.i = 1; C.st = K.STEP.soup.make(C); C.wait = 0; C.P.T = 1; K.cookPress(s); run(s, 14, (st, c) => { const L = c.F.L.filter((l) => l.f > 0.2).length; if (L < logs) K.addLog(s); else if (L > logs) K.pullLog(s); }); return { s, C }; };
  const a = cook(2), b = cook(4); assert.ok(a.C.st.cloud < 0.1, `${a.C.st.cloud}`); assert.ok(b.C.st.cloud > 0.4, `${b.C.st.cloud}`); K.cookPress(a.s); run(a.s, 0.5); const e = K.cookRelease(a.s).find((q) => q.type === 'taste'); assert.equal(e.t, '맹탕이다');
  K.cookPress(a.s); run(a.s, 2.0); assert.ok(K.cookRelease(a.s).find((q) => q.type === 'taste').ok, '알맞게 치면 간이 맞다');
});

test('넘치면 불이 죽지만 끝나지는 않는다', () => {
  const s = kitchen(), C = sit(s, 'bap'); let spill = 0; for (let i = 0; i < 40 / dt && !spill; i++) { if (C.F.L.filter((l) => l.f > 0.2).length < 5) K.addLog(s); const H = C.F.H; if (K.cookTick(s, dt).some((e) => e.type === 'spill')) { spill = 1; assert.ok(C.F.H < H * 0.6); } } assert.ok(spill); assert.ok(s.kitchen.on);
});

test('솥밥: 물이 잦은 뒤에도 불을 두면 바닥이 탄다. 빼면 누룽지에서 멎는다', () => {
  const cook = (out) => { const s = kitchen(), C = sit(s, 'bap'); run(s, 40, (st) => { const n = C.P.T < 0.985 ? 4 : st.ab < 1 ? 2 : out ? 0 : 3, L = C.F.L.filter((l) => l.f > 0.2).length; if (L < n) K.addLog(s); else if (L > n) K.pullLog(s); if (st.ab >= 1 && !st.in) K.cookPress(s); return st.stm < 1; }); run(s, 3); return C.st.sc; };
  const a = cook(true), b = cook(false); assert.ok(a < 0.6, `${a}`); assert.ok(b > a + 0.3, `${a} ${b}`);
});

test('파스닙: 길게 갈라 바로 굽는다. 굵기가 고르지 않아도 끝까지 된다', () => {
  const s = kitchen(), C = sit(s, 'gui'); assert.equal(C.st.k, 'cut'); assert.equal(C.st.h, 'deodeok'); let t = 0; run(s, 30, () => { if ((t += dt) > 1.6) { t = 0; K.cookPress(s); } return C.st.k === 'cut'; }); assert.equal(C.st.k, 'grill'); assert.ok(C.sc[0].v < 0.6, `늦게 썰면 굵다 ${C.sc[0].v}`); assert.ok(C.cut.length >= COOK.cut.deodeok.n);
});

test('석쇠: 두 쪽을 다 익혀야 집히고, 두면 탄다', () => {
  const s = kitchen(), C = sit(s, 'gui'); C.i = 1; C.st = K.STEP.grill.make(C, rng(3)); C.wait = 0; run(s, 1.2); const p = C.st.P[1], I = { x: p.x, y: p.y }; assert.ok(K.cookPress(s, I).some((e) => e.type === 'flip' && e.c < 0.55), '덜 익은 채 뒤집힌다'); run(s, 0.4); assert.equal(p.dn, 1); assert.ok(p.on); const ev = run(s, 14); assert.ok(ev.some((e) => e.type === 'burn')); K.cookPress(s, I); run(s, 6); K.cookPress(s, I); assert.equal(p.on, 0);
  assert.equal(K.cookPress(s, { x: 0.3, y: 0.3 }).length, 0, '빈 데를 누르면 아무 일도 없다');
});

test('솜씨: 숙련될수록 너그럽고, 재료가 싱싱할수록 낫다', () => {
  const v = (iq) => { const s = kitchen(); s.basket = []; G.addHerb(s, 'doraji', 200, iq); return play(s, 'dora', 'good', rng(5)).res.v; }; assert.ok(v(1) > v(0.3) + 0.1); const a = kitchen(1), b = kitchen(12); assert.ok(K.tasteOf(b, 0.8) !== '조금 싱겁다' || K.tasteOf(a, 0.8) === '조금 싱겁다'); assert.equal(K.tasteOf(a, 1), '간이 딱 맞다'); assert.equal(K.tasteOf(a, 2), '짜다');
});

test('자리 뜨기: 나갔다 와도 해 놓은 만큼 남고, 버리면 없던 일이 된다', () => {
  const s = kitchen(), C = sit(s, 'toen'); K.cookPress(s); run(s, 1); const n = C.cut.length + C.st.j; assert.ok(K.leaveCook(s)); assert.ok(!K.atCook(s)); assert.equal(K.cookTick(s, 1).length, 0); const saved = JSON.parse(JSON.stringify(s)); assert.equal(saved.kitchen.on.dish, 'toen'); assert.ok(K.resumeCook(s)); assert.ok(K.atCook(s)); assert.equal(C.cut.length + C.st.j, n); assert.ok(K.dropCook(s)); assert.equal(K.cooking(s), null);
});

test('먹기: 배가 차고 하루 기운이 돈다. 새 밥을 먹으면 갈아든다', () => {
  const s = kitchen(); s.full = 40; const r = K.eatDish(s, 'guk', 3); assert.ok(r.ok); assert.equal(Math.round(s.full), 40 + K.fullOf('guk', 3)); assert.equal(s.buff.fx, 'light'); const spent = (q) => { const a = q.stamina; S.spend(q, 100); return a - q.stamina; }; const plain = kitchen(); assert.ok(spent(s) < spent(plain) * 0.85);
  K.eatDish(s, 'dora', 2); assert.equal(s.buff.fx, 'breath'); const a = spent(s); s.where = 'mine'; assert.ok(spent(s) < a * 0.85, '람피온은 갱에서만 듣는다'); s.where = 'village';
  s.full = 80; const h0 = S.hungerK(s); K.eatDish(s, 'bap', 2); assert.ok(S.hungerK(s) > h0); s.full = 90; const f = s.full; K.eatDish(s, 'toen', 3); const g = s.full; S.spend(s, 200); const p2 = kitchen(); p2.full = g; S.spend(p2, 200); assert.ok(g - s.full < (g - p2.full) * 0.7, '배가 더디 꺼진다'); void f;
  s.stamina = 100; const m = S.maxStamina(s); K.eatDish(s, 'gui', 3); assert.equal(s.stamina, Math.round(100 + m * MEAL_FX.vigor.v[3])); assert.equal(s.buff, null); K.eatDish(s, 'gosa', 3); s.full = 100; S.rest(s); assert.ok(s.stamina > S.maxStamina(s)); assert.equal(s.buff, null, '하룻밤이면 가신다');
});

test('싸 두기: 세 그릇까지, 이틀이면 쉰다. 헤이젤이 사 준다', () => {
  const s = kitchen(), one = (k, how) => { const R = play(s, k, 'good', rng(9)); assert.ok(R.res); return K.takeDish(s, how); }; for (let i = 0; i < 3; i++) assert.ok(one('dora', 'pack').pack); assert.equal(one('dora', 'pack').why, 'full'); assert.ok(K.cooking(s), '못 싸면 그대로 있다'); assert.ok(K.takeDish(s, 'eat').ok); assert.equal(K.cooking(s), null); assert.equal(K.packed(s).length, 3);
  const m = s.money, r = K.sellPacked(s, 0); assert.ok(r.gain > 0); assert.equal(s.money, m + r.gain); assert.ok(K.dishValue('bap', 3) > K.dishValue('bap', 0) * 2); assert.ok(K.eatPacked(s, 0).ok); s.day++; K.kitchenNight(s); assert.equal(K.packed(s).length, 1); s.day++; K.kitchenNight(s); assert.equal(K.packed(s).length, 0);
});

test('아스파라거스: 펄펄 끓는 물에 잠깐 데쳐, 그 불에 바로 볶는다', () => {
  const s = kitchen(), C = sit(s, 'gosa'); assert.equal(C.st.k, 'blanch'); K.cookPress(s); assert.ok(C.st.in && C.st.cold, '찬물에 넣으면 풋내'); run(s, 30, (st) => st.k === 'blanch' && st.done < 1); K.cookPress(s); run(s, 1); assert.equal(C.st.k, 'fry'); assert.ok(C.F.L.length > 0, '불은 이어진다'); assert.equal(K.cookVerb(s).main.t, '호두기름 두르기');
  const soft = kitchen(), D = sit(soft, 'gosa'); D.P.T = 1; D.F.H = 0.8; K.cookPress(soft); run(soft, 40, (st) => { if (D.F.L.length < 4) K.addLog(soft); return st.done < 2; }); K.cookPress(soft); assert.ok(D.sc[0].v < 0.75, `오래 두면 무른다 ${D.sc[0].v}`);
});

test('옛 저장(20판): 우리던 순은 다래끼로 돌아오고, 없어진 요리는 남지 않는다', () => {
  const s = S.createState(9), g = G.herbG(s, 'gosari'); s.kitchen.pot = 1; s.kitchen.soak = { q: 0.8, day: 1 }; s.kitchen.made = { blanch: 2, guk: 1 }; s.kitchen.on = { dish: 'gui', at: 0, i: 1, st: { k: 'pound' }, sc: [], cut: [], res: null }; s.v = 20;
  const t = S.deserialize(JSON.stringify(s)); assert.equal(t.v, S.SAVE_V); assert.equal(t.kitchen.soak, undefined); assert.equal(t.kitchen.on, null); assert.deepEqual(t.kitchen.made, { guk: 1 }); assert.equal(G.herbG(t, 'gosari'), g + 80); assert.equal(G.herbG(t, 'deodeok'), 90);
  assert.ok(t.herbs.length > 10 && t.herbs.every((h) => !S.blocked(t, h.x, h.z) || h.k === 'pyogo')); assert.deepEqual(S.deserialize(S.serialize(t)).herbs, t.herbs);
});
test('요리책: 캐 본 약초로 할 수 있는 것만 적힌다', () => {
  const s = ST.beginStory(S.createState(3)); s.kitchen.pot = 1; assert.equal(K.MENU.filter((k) => K.knows(s, k)).length, 0); s.stats.herbK = { chwi: 1 }; assert.deepEqual(K.MENU.filter((k) => K.knows(s, k)), ['toen', 'bap']);
});

test('헤이젤의 부탁: 호두기름을 얻어 솥을 길들이고, 첫 그릇을 싸 가면 끝난다', () => {
  const s = kitchen(); s.kitchen.pot = 0; s.kitchen.hold = {}; const t = ST.startTalk(s, 'haemi'); assert.equal(t.key, 'cook1'); const a = ST.endNode(s, t.node, 0); assert.equal(a.next, 'cook1b'); const b = ST.endNode(s, ST.nodeOf('cook1b')); assert.equal(s.story.side.cook, 1); assert.ok(s.kitchen.hold.oil >= 2 && s.kitchen.hold.rice >= 2 && s.kitchen.hold.salt >= 1); assert.ok(b.notes.length >= 4); assert.match(ST.journal(s).sides.find((q) => q.key === 'cook').goal, /길들인다/);
  play(s, 'season', 'good', rng(1)); assert.equal(s.kitchen.pot, 1); assert.match(ST.journal(s).sides.find((q) => q.key === 'cook').goal, /싸 간다/); play(s, 'guk', 'good', rng(1)); K.takeDish(s, 'pack'); const u = ST.startTalk(s, 'haemi'); assert.equal(u.key, 'cook2'); for (const l of u.node.say) assert.ok(ST.lineOf(s, l).length > 0); const e = ST.endNode(s, u.node); assert.ok(/건넸다/.test(e.notes[0]), e.notes[0]); assert.equal(K.packed(s).length, 0); assert.equal(s.story.side.cook, 3);
  s.kitchen.pack.push({ k: 'dora', q: 1, d: s.day }); const c = ST.startTalk(s, 'haemi'); assert.ok(ST.optsOf(s, c.node).some((o) => o[2] === 'panel:dish'), '남은 음식을 살 수 있다');
});

test('솥 자리: 앉는 자리에서 일어나 걸어 나올 수 있다', () => {
  const s = kitchen(); sit(s, 'dora'); K.dropCook(s); const x = s.player.x, z = s.player.z; for (let i = 0; i < 60; i++) S.move(s, 0, -1, dt); assert.ok(Math.hypot(s.player.x - x, s.player.z - z) > 0.8, `${s.player.x.toFixed(2)},${s.player.z.toFixed(2)}`); assert.ok(VILLAGE.stations.some((q) => q.type === 'cook')); assert.equal(KITCHEN.at.length >= 1, true);
});
