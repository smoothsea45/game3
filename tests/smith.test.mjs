import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { KILN, SMITHY, BELLOWS, FORGE, RECIPES, QUALITY, SMELT_HAND } from '../data.mjs';

const fresh = () => { const s = S.createState(4); s.money = 5000; return s; };
const lump = (s, item, w, p) => s.ores.push({ id: s.nextId++, item, w, p });
// 불을 지피고 풀무 뒤에 설 때까지
const toBellows = (s) => { S.workPress(s); for (let i = 0; i < 200 && (s.work.hand || s.work.step || s.work.stage !== 'burn'); i++) S.tick(s, 0.02); assert.equal(s.work.stage, 'burn'); };
// 사람처럼 하는 쇠부리·벼리기: 반응이 react초 늦다. 풀무는 1초에 한 번꼴로 고르게 밟고(rest = 뚜껑을 든 채 더 쉬는 초), 불이 너무 세면 한 박자 쉰다. over면 쉬지 않고 밟는다
function play(s, { react = 0.2, over = 0, lazy = false, rest = 0, ready = FORGE.ready, dt = 1 / 30, max = 400 } = {}) {
  const log = { t: 0, did: {}, strikes: 0, heats: 0, blows: 0, hotT: 0 };
  let wait = 0, last = null, up = null, next = 0;
  const pump = (hot) => { if (up != null) { if (log.t >= up) { S.workRelease(s); up = null; next = log.t + BELLOWS.lift + rest + (over ? 0 : react * 0.4); } } else if (log.t >= next && !hot) { const r = S.workPress(s); log.did[r.did] = (log.did[r.did] || 0) + 1; log.blows++; up = log.t + BELLOWS.push + (over ? 0 : react * 0.2); } };
  while (s.work && log.t < max) {
    const w = s.work;
    s.stamina = 900; s.full = 100;
    S.tick(s, dt); log.t += dt; wait -= dt;
    if (!s.work) break;
    if (w.stage !== last) { last = w.stage; wait = react; up = null; if (last === 'heat') log.heats++; }
    if (wait > 0) continue;
    const press = () => { const r = S.workPress(s); log.did[r.did] = (log.did[r.did] || 0) + 1; wait = react; return r; };
    if (w.stage === 'burn') {
      const hi = S.smeltBand(w)[1]; if (w.T > hi) log.hotT += dt;
      pump(!over && w.T > hi - 0.05);
    } else if (w.stage === 'heat') {
      // 불빛을 보며 풀무질하고, 덜 단 마디를 불 한가운데로 민다. 다 노래지면 모루로
      const cool = w.seg.indexOf(Math.min(...w.seg)), N = w.seg.length;
      S.workSlide(s, Math.max(-1, Math.min(1, ((cool + 0.5) / N - w.hx) * 6)), dt);
      if (Math.min(...w.seg) >= ready && !over) { S.workCarry(s); log.carry = (log.carry || 0) + 1; wait = react; }
      else if (over && Math.max(...w.seg) > FORGE.burn + 0.01 && w.over > 1.3) { S.workCarry(s); wait = react; }
      else pump(!over && w.F > 1);
    } else if (w.stage === 'strike') {
      const N = w.seg.length, row = w.cells[w.side];
      if (S.forgeCold(w) || Math.max(...w.seg.filter((_, q) => w.cells[0][q].left + w.cells[1][q].left > 0)) < FORGE.good) { S.workCarry(s); wait = react; continue; }
      if (S.sideDone(w)) { S.workFlip(s); log.flips = (log.flips || 0) + 1; wait = react; continue; }
      const li = w.last && !lazy ? Math.floor(w.last.x * N) : -1;
      const c = row.map((b, q) => ({ q, v: b.left > 0 ? b.left + w.seg[q] - (q === li ? 9 : 0) : -99 })).sort((a, b) => b.v - a.v)[0].q, at = (c + 0.5) / N;
      if (Math.abs(at - w.hx) > 0.03) S.workSlide(s, Math.sign(at - w.hx), dt);
      else if (s.player.cool <= 0) { log.strikes++; const r = S.workPress(s); log.good = (log.good || 0) + (r.good ? 1 : 0); log.run = Math.max(log.run || 0, r.run || 0); }
    } else if (w.stage === 'quench') { if (w.T < 0.6) press(); }
    else press();
  }
  return log;
}

test('숯가마: 쪼갠 장작을 쌓고 불을 지피면 하룻밤 뒤 나무 무게의 20% 숯', () => {
  const s = fresh();
  assert.ok(!s.trees.some((t) => Math.hypot(t.x - KILN.x, t.z - KILN.z) < 3), '가마 둘레는 비어 있다');
  s.kiln = { kg: 20, lit: null };
  assert.equal(S.lightKiln(s).why, 'few', '몇 개비로는 못 굽는다');
  s.kiln.kg = 250;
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
  for (const [metal, opt, max] of [['iron', {}, 45], ['iron', { rest: 0.35 }, 45], ['copper', {}, 45], ['copper', { over: 1 }, 60], ['gold', { over: 1 }, 60]]) {
    const s = fresh();
    for (let i = 0; i < 15; i++) lump(s, metal, 2, 0.6);
    s.charcoal = 60;
    const P = S.smeltPlan(s, metal);
    S.startSmelt(s, metal);
    const L = play(s, opt);
    assert.equal(s.work, null);
    assert.ok(L.t < max, `${metal} ${L.t.toFixed(0)}초`);
    assert.ok(s.metal[metal] >= P.out * 0.79, `${s.metal[metal]}/${P.out}`);
    if (opt.over) assert.ok(s.metal[metal] < P.out); else assert.equal(s.metal[metal], P.out, `고르게 밟으면 안 탄다 (${metal})`);
  }
});

test('풀무질: 누르면 끝까지 밀고 놓으면 들린다. 바람은 밀 때만 나고, 눌러 둔 채로는 불이 식는다', () => {
  const s = fresh(); lump(s, 'iron', 4, 0.7); s.charcoal = 20; S.startSmelt(s, 'iron'); toBellows(s); s.work.need = 999;
  const run = (sec) => { let n = 0, air = 0; for (let t = 0; t < sec; t += 0.02) { for (const e of S.tick(s, 0.02)) if (e.type === 'bellows' && e.push) n++; if (s.work.on) air += 0.02; } return { n, air }; };
  const tap = () => { S.workPress(s); const a = run(0.04); S.workRelease(s); const b = run(BELLOWS.push + BELLOWS.lift); return { n: a.n + b.n, air: a.air + b.air }; };
  const a = tap(); assert.equal(a.n, 1); assert.ok(Math.abs(a.air - BELLOWS.push) < 0.06, `살짝 눌러도 한 번은 끝까지 민다 (${a.air.toFixed(2)})`);
  for (let i = 0; i < 8; i++) tap(); const T = s.work.T; assert.ok(T > 0.6, `${T}`);
  S.workPress(s); const st = s.stamina, h = run(4); assert.equal(h.n, 1); assert.ok(h.air < BELLOWS.push + 0.06, '누르고만 있으면 한 번뿐');
  assert.ok(s.work.T < T, '바람이 끊기면 식는다'); assert.ok(st - s.stamina <= BELLOWS.cost + 0.01);
});

test('가마 앞 손일: 몸을 움직이는 동안 일이 되고, 그동안 누른 것은 첫 풀무질로 이어진다', () => {
  const s = fresh(); lump(s, 'iron', 4, 0.7); s.charcoal = 20; S.startSmelt(s, 'iron'); const w = s.work, log = [];
  const run = (sec) => { for (let t = 0; t < sec - 1e-6 && s.work; t += 0.02) for (const e of S.tick(s, 0.02)) log.push(e.type === 'bellows' ? (e.push ? 'push' : 'lift') : e.type + (e.k ? ':' + e.k : '')); };
  run(0.5); assert.equal(S.workPress(s).did, 'light'); run(SMELT_HAND.light.at - 0.1); assert.ok(w.T < 0.3 && !log.length, '아직 불이 안 붙었다'); run(0.2); assert.ok(w.T >= 0.3); assert.deepEqual(log, ['workHand:light']); assert.equal(w.stage, 'cold');
  assert.equal(S.workPress(s).did, 'wait'); S.workRelease(s); run(SMELT_HAND.light.T); assert.equal(w.stage, 'burn'); assert.ok(Math.hypot(s.player.x - SMITHY.bellowsAt.x, s.player.z - SMITHY.bellowsAt.z) < 0.02, '풀무 뒤에 섰다'); run(1); assert.deepEqual(log.slice(1), ['push', 'lift'], '손이 바쁠 때 누른 한 번이 첫 풀무질이 된다');
  // 넣기 전에 떠나면 그 일부터 다시, 넣은 다음이면 풀무질부터
  for (const [k, stage, part, next] of [['charge', 'charge', 0.5, 'charge'], ['charge', 'charge', 1.2, 'burn'], ['slag', 'slag', 0.5, 'slag'], ['slag', 'slag', 1.3, 'burn'], ['pull', 'pull', 1.5, 'pull']]) {
    Object.assign(w, { stage, hand: null, fed: false, tapped: false, away: false, step: true, prog: 1 }); Object.assign(s.player, SMITHY.bellowsAt); run(0.6); assert.equal(S.workPress(s).did, k); run(SMELT_HAND[k].at * part); s.player.x = 5; run(0.1); assert.equal(w.stage, next, `${k} ${part}`); assert.ok(!w.hand && w.away); }
  // 꺼내기: 다 끌어낸 다음에야 쇠가 생긴다. 하다가 닫았다 열어도 잃지 않는다
  Object.assign(s.player, SMITHY.furnaceAt); w.away = false; w.stage = 'pull'; S.workPress(s); run(SMELT_HAND.pull.T - 0.3); assert.ok(s.work && !s.metal.iron); const t = S.deserialize(S.serialize(s)); assert.equal(t.work.stage, 'pull'); assert.ok(!t.work.hand); log.length = 0; run(0.6); assert.equal(s.work, null); assert.equal(s.metal.iron, w.out); assert.ok(log.includes('workDone'));
});

test('쇠는 쉬지 않고 밟고, 구리·금은 쉬엄쉬엄 밟아도 된다', () => {
  const run = (metal, rest) => { const s = fresh(); lump(s, metal, 8, 0.7); s.charcoal = 30; S.startSmelt(s, metal); return play(s, { rest }).t; };
  assert.ok(run('iron', 0.7) > run('iron', 0) * 1.5, '쇠는 느리면 오래 걸린다'); assert.ok(run('gold', 0.7) < run('gold', 0) * 1.35);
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
  toBellows(s); assert.equal(S.workPress(s).did, 'blow');
  for (let i = 0; i < 80; i++) { if (i % 9 === 0) S.workPress(s); if (i % 9 === 5) S.workRelease(s); S.tick(s, 0.1); }
  const T = s.work.T, prog = s.work.prog;
  assert.ok(T > 0.6);
  s.player.x = 5;
  for (let i = 0; i < 100; i++) S.tick(s, 0.1);
  assert.ok(!s.work.on && s.work.T < T && s.work.prog === prog);
});

test('벼리기: 고루 달궈 앞뒤로 친다 — 못은 25초, 곡괭이는 1분 안팎', () => {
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
  L = play(s, { react: 0.3 });
  assert.equal(s.pick, 3);
  assert.ok(L.t < 75, `철 곡괭이 ${L.t.toFixed(0)}초`);
  assert.ok(L.carry >= 1 && L.carry <= 5, `달구기 ${L.carry}번`);
  assert.ok(L.flips >= 1, '뒤집어 친다');
  assert.ok(L.strikes >= 10 && L.strikes <= 34, `망치질 ${L.strikes}번`);
});

test('화덕: 불 한가운데에 놓인 데가 먼저 달고, 밀어 주면 고루 단다', () => {
  const heat = (move) => {
    const s = fresh(); s.metal.iron = 1; S.startForge(s, 'sickle'); S.workPress(s);
    for (let i = 0; i < 230; i++) { if (i % 30 === 0) S.workPress(s); if (i % 30 === 18) S.workRelease(s); if (move) S.workAimAt(s, 0.5 + 0.45 * Math.sin(i * 0.12)); else S.workAimAt(s, 0.1); S.tick(s, 0.03); }
    return s.work.seg;
  };
  const a = heat(false), b = heat(true);
  assert.ok(a[0] > a[4] + 0.15, `${a}`);
  assert.ok(Math.max(...b) - Math.min(...b) < Math.max(...a) - Math.min(...a), `${b}`);
});

test('모루: 같은 자리를 거푸 치면 둔하고, 옮겨 치면 제대로 먹힌다. 가락이 맞으면 더 잘 펴진다', () => {
  const s = fresh(); s.metal.iron = 4; s.level = 6; s.pick = 2; S.startForge(s, 'ipick');
  s.work.stage = 'strike'; s.work.seg.fill(0.9);
  const hit = (x) => { for (let i = 0; i < 12; i++) S.tick(s, 0.04); S.workAimAt(s, x); return S.workPress(s); };
  assert.ok(hit(0.1).good);
  const dull = hit(0.12);
  assert.ok(dull.same && !dull.good);
  const a = hit(0.5), b = hit(0.9), c = hit(0.3);
  assert.ok(a.good && b.good && c.good && c.run > a.run);
  assert.ok(S.workFlip(s).ok && s.work.side === 1);
  assert.ok(s.work.cells[1].every((q) => q.left === q.n), '뒤쪽은 아직 그대로다');
});

test('굳은 쇠는 안 펴지고 벌도 없다. 다시 달구면 된다', () => {
  const s = fresh(); s.metal.iron = 1; S.startForge(s, 'hoe');
  s.work.stage = 'strike'; s.work.seg.fill(0.9); s.work.seg[0] = 0.3;
  S.workAimAt(s, 0.05);
  const p = S.forgeProg(s.work);
  assert.ok(S.workPress(s).cold);
  assert.equal(S.forgeProg(s.work), p);
  for (let i = 0; i < 400; i++) S.tick(s, 0.05);
  assert.ok(S.forgeCold(s.work));
  assert.equal(S.workPress(s).did, 'back', '다 굳었으면 버튼 하나로 화덕에 간다');
  assert.equal(s.work.stage, 'heat');
  assert.equal(S.forgeProg(s.work), p);
});

test('품질: 옮겨 가며 잘 치면 높고, 한 자리만 치거나 태우면 낮다. 명품은 숙련 6부터', () => {
  const run = (lv, opt) => { const s = fresh(); s.skills.smith.lv = lv; s.metal.iron = 1; S.startForge(s, 'sickle'); const L = play(s, opt); assert.equal(s.work, null); return { s, L, q: s.qual.sickle.findIndex((n) => n) }; };
  const top = run(6, {}), novice = run(1, {}), burnt = run(6, { over: 1 });
  assert.equal(top.q, 3, `${top.L.good}/${top.L.strikes}`);
  assert.equal(novice.q, 1);
  assert.ok(burnt.q < top.q);
  assert.equal(S.goodsValue(top.s, 'sickle'), Math.round(RECIPES.sickle.sell * QUALITY[3].k));
  const w = { hit: 10, good: 9, over: 0 };
  assert.equal(S.forgeQuality(w, 6, true), 3);
  assert.equal(S.forgeQuality(w, 6, false), 2, '담금질을 놓치면 한 단계');
  assert.equal(S.forgeQuality({ ...w, good: 3 }, 6), 0);
});

test('내 곡괭이도 잘 벼리면 힘이 더 좋고, 강철 날은 숯과 대장일 숙련이 든다', () => {
  const s = fresh(); s.level = 10; s.skills.smith.lv = 6; s.pick = 2; s.metal.iron = 10; s.charcoal = 20;
  S.startForge(s, 'ipick'); play(s);
  assert.ok(s.pickQ >= 2, `${s.pickQ}`);
  assert.ok(S.pickOf(s).power > 3 && S.pickOf(s).name.includes(QUALITY[s.pickQ].name));
  s.skills.smith.lv = 2;
  assert.equal(S.canForge(s, 'gpick').why, 'smith');
  s.skills.smith.lv = 3;
  assert.ok(S.startForge(s, 'gpick').ok);
  assert.equal(s.charcoal, 10);
  S.abandonWork(s);
  assert.equal(s.charcoal, 20);
  assert.ok(S.buyIron(s).ok);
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
  for (const work of [{ kind: 'smelt', metal: 'iron', w: 5, out: 2, T: 0.7, prog: 17, need: 35, loss: 0 }, { kind: 'forge', key: 'ipick', T: 0.5, prog: 30, work: 60 }, { kind: 'forge', stage: 'strike', key: 'ipick', T: 0.8, v: 0, bar: [{ n: 4, left: 0 }, { n: 4, left: 2 }], hit: 3, sure: 2, ph: 0.4 }]) {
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

test('옛 저장의 잘 벼린 물건은 품질로 옮긴다', () => {
  const s = fresh(); s.goods = { hoe: 2 }; s.fine = { hoe: 1 };
  const t = S.deserialize(JSON.stringify(s));
  assert.equal(t.fine, undefined);
  assert.equal(S.goodsValue(t, 'hoe'), Math.round(RECIPES.hoe.sell * (1 + QUALITY[2].k)));
});

test('저장 15판 → 16판: 숯·금속·대장일 숙련이 생기고 숯가마 자리 나무는 치운다', () => {
  const s = S.createState(4);
  s.v = 15;
  for (const k of ['charcoal', 'kiln', 'metal', 'goods', 'work']) delete s[k];
  delete s.skills.smith;
  s.trees.push({ id: 999, sp: 'pine', x: KILN.x + 0.5, z: KILN.z, dia: 0.3, h: 10, cuts: [], st: 'up' });
  const t = S.deserialize(JSON.stringify(s));
  assert.equal(t.v, S.SAVE_V);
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
