// 붓기(도가니·거푸집)와 보석 갈기: 서툴러도 끝까지 되고, 끊지 않고 붓고 젖은 돌로 갈수록 잘 나온다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as C from '../craft.mjs';
import { RECIPES, SMITHY, BELLOWS, CAST, GRIND, METALS, QUALITY, metalText } from '../data.mjs';

const fresh = (lv = 6) => { const s = S.createState(4); s.money = 5000; s.skills.smith.lv = lv; Object.assign(s.metal, { copper: 5, tin: 5, silver: 0.5, gold: 0.1 }); return s; };
const gem = (s, k, w) => s.ores.push({ id: s.nextId++, item: k, w, p: 1 });
/** 사람처럼: 눈으로 보고 react초 뒤에 누른다. cut = 붓다가 손을 뗀 횟수, lazy = 물을 안 축인다, mash = 불을 쉬지 않고 */
function play(s, { react = 0.2, cut = 0, lazy = false, mash = false, max = 200 } = {}) {
  const L = { t: 0, ev: [], did: {}, dips: 0, blows: 0, strokes: 0 }, dt = 1 / 30; let wait = 0.4, last = null, held = null, cuts = cut;
  const press = () => { const r = S.workPress(s); L.did[r.did || r.why] = (L.did[r.did || r.why] || 0) + 1; return r; }, up = () => { S.workRelease(s); held = null; };
  while (s.work && L.t < max) {
    s.stamina = 900; s.full = 100; for (const e of S.tick(s, dt)) L.ev.push(e); L.t += dt; wait -= dt; const w = s.work; if (!w) break; if (w.stage !== last) { last = w.stage; if (held) up(); wait = react; } if (wait > 0) continue;
    if (w.stage === 'melt') { const hot = !mash && w.T > RECIPES[w.key].melt[0] + 0.24; if (held) { held -= dt; if (held <= 0) { up(); wait = BELLOWS.lift + (mash ? 0 : 0.06); } } else if (!hot) { press(); L.blows++; held = BELLOWS.push; } }
    else if (w.stage === 'pour') { if (!held) { press(); held = cuts ? 0.9 : 99; } else { held -= dt; if (held <= 0) { up(); cuts--; wait = 0.6; } } }
    else if (C.onStone(w)) { if (w.wet <= 0.01 && !lazy && !w.dip) { if (held) up(); if (C.wetStone(s).ok) L.dips++; wait = GRIND.dip; } else if (held) { held -= dt; if (held <= 0) { up(); wait = GRIND.pull; } } else { press(); L.strokes++; held = GRIND.push; } }
    else { press(); wait = react; }
  }
  return L;
}

test('붓기: 불 지피기 → 풀무질 → 찌꺼기 걷기 → 붓기 → 굳기 → 거푸집 깨기, 1분 안에 물건이 된다', () => {
  for (const [k, max] of [['plate', 25], ['bell', 40]]) {
    const s = fresh(), m = { ...s.metal }; assert.ok(S.startForge(s, k).ok); for (const [a, kg] of Object.entries(RECIPES[k].metal)) assert.ok(Math.abs(m[a] - s.metal[a] - kg) < 1e-6);
    assert.equal(s.work.kind, 'cast'); assert.ok(S.atWork(s)); const L = play(s); assert.equal(s.work, null, k); assert.equal(s.goods[k], 1); assert.ok(L.t > 8 && L.t < max, `${k} ${L.t.toFixed(1)}초`);
    assert.equal(L.did.skim, CAST.skim); assert.equal(L.did.crack + L.did.open, CAST.taps); assert.deepEqual(L.ev.filter((e) => e.type === 'workStage').map((e) => e.stage), ['skim', 'pour', 'cool', 'break']);
    const d = L.ev.find((e) => e.type === 'workDone').r; assert.equal(d.done, k); assert.equal(d.q, 3, '끊지 않고 부으면 명품까지');
  }
});
test('붓기: 끊어 부으면 자국이 남아 품질이 내려가고, 태워도 끝까지 된다', () => {
  const q = (opt, lv = 6) => { const s = fresh(lv); S.startForge(s, 'bell'); play(s, opt); assert.equal(s.work, null); return s.qual.bell.findIndex((n) => n); };
  assert.equal(q({ cut: 1 }), 2); assert.equal(q({ cut: 3 }), 0); assert.ok(q({ mash: true }) < 3); assert.equal(q({}, 3), 2, '숙련 3이면 잘 만든 것까지');
});
test('붓기: 불에서 내려 놓고 한참 두면 굳기 시작해 다시 녹인다. 부은 만큼은 남는다', () => {
  const s = fresh(); S.startForge(s, 'bell'); const w = s.work; Object.assign(w, { stage: 'pour', T: 0.75, melt: 1, skin: 0, fill: 0.4 }); let t = 0; while (w.stage === 'pour' && t < 60) { S.tick(s, 0.05); t += 0.05; }
  assert.ok(t > 4, `${t}초`); assert.equal(w.stage, 'melt'); assert.equal(w.fill, 0.4); play(s); assert.equal(s.goods.bell, 1);
});
test('보석 갈기: 사암 → 금강사 → 가죽 → 물리기. 루비는 사암을 건너뛰고, 다이아몬드는 때만 벗겨 물린다', () => {
  const run = (k, g, base) => { const s = fresh(); gem(s, g, 0.6); if (base) S.addGood(s, base, 3); assert.ok(S.startForge(s, k).ok, k); assert.equal(s.work.kind, 'grind'); const L = play(s); assert.equal(s.work, null, k); assert.equal(s.goods[k], 1); assert.ok(L.t < 35, `${k} ${L.t.toFixed(1)}초`); return { s, L, st: L.ev.filter((e) => e.type === 'workStage').map((e) => e.stage) }; };
  const a = run('rstone', 'crystal'); assert.deepEqual(a.st, ['fine', 'polish']); assert.ok(Math.abs(S.oreKg(a.s, 'crystal') - 0.3) < 1e-6); assert.ok(a.L.t > 10); assert.ok(a.L.dips >= 1);
  const b = run('remerald', 'emerald', 'gring'); assert.deepEqual(b.st, ['fine', 'polish', 'set']); assert.equal(b.s.goods.gring, undefined, '물린 반지는 쓰였다'); assert.equal(b.L.did.press + b.L.did.set, GRIND.set);
  assert.deepEqual(run('rruby', 'ruby', 'gring').st, ['polish', 'set']); assert.deepEqual(run('rdiamond', 'diamond', 'gring').st, ['set']);
});
test('보석 갈기: 마른 돌로 갈면 더디고 품질이 낮다. 반지보다 두 단계 좋은 보석 반지는 없다', () => {
  const run = (opt, base) => { const s = fresh(); gem(s, 'garnet', 0.3); S.addGood(s, 'sring', base); S.startForge(s, 'rgarnet'); const L = play(s, opt); assert.equal(s.work, null); return { L, q: s.qual.rgarnet.findIndex((n) => n) }; };
  const wet = run({}, 3), dry = run({ lazy: true }, 3); assert.equal(wet.q, 3); assert.ok(dry.q < 2, `${dry.q}`); assert.ok(dry.L.t > wet.L.t); assert.equal(run({}, 0).q, 1);
});
test('모자라면 시작하지 못하고, 그만두면 금속과 반지는 돌아온다. 갈던 돌은 잃는다', () => {
  const s = fresh(1); assert.equal(S.canForge(s, 'plate').why, 'smith'); s.skills.smith.lv = 6; assert.deepEqual(S.canForge(s, 'rruby'), { ok: false, why: 'gem', item: 'ruby', need: 0.1 }); gem(s, 'ruby', 0.2); assert.deepEqual(S.canForge(s, 'rruby'), { ok: false, why: 'base', need: 'gring' });
  S.addGood(s, 'gring', 2); const m = s.money; assert.ok(S.startForge(s, 'rruby').ok); assert.equal(s.goods.gring, undefined); assert.ok(S.abandonWork(s).back); assert.equal(s.money, m); assert.ok(Math.abs(S.oreKg(s, 'ruby') - 0.2) < 1e-6); assert.deepEqual(s.qual.gring, [0, 0, 1, 0]);
  S.startForge(s, 'rruby'); S.workPress(s); for (let i = 0; i < 40; i++) S.tick(s, 0.05); assert.ok(!S.abandonWork(s).back); assert.ok(Math.abs(S.oreKg(s, 'ruby') - 0.1) < 1e-6); assert.equal(s.goods.gring, 1);
  const c = s.metal.copper; S.startForge(s, 'bell'); S.workPress(s); S.abandonWork(s); assert.equal(s.metal.copper, c);
});
test('나갔다 돌아오거나 닫았다 열어도 하던 만큼 이어진다', () => {
  for (const [k, stage] of [['bell', 'melt'], ['rstone', 'rough']]) {
    const s = fresh(); gem(s, 'crystal', 1); S.startForge(s, k); S.workPress(s); for (let i = 0; i < 60; i++) { if (i % 9 === 0) S.workPress(s); if (i % 9 === 5) S.workRelease(s); S.tick(s, 0.1); } if (s.work.stage !== stage) continue;
    S.workPress(s); S.leaveWork(s); const p = S.forgeProg(s.work); for (let i = 0; i < 50; i++) S.tick(s, 0.1); assert.equal(S.forgeProg(s.work), p); const t = S.deserialize(S.serialize(s)); assert.equal(t.work.stage, stage); Object.assign(t.player, k === 'bell' ? SMITHY.forgeAt : SMITHY.lapAt); assert.ok(S.resumeWork(t).ok); play(t); assert.equal(t.goods[k], 1);
  }
});
test('은·금은 g으로 센다. 은은 앵두빛까지만 달구고, 더 달구면 녹아 품질이 내려간다', () => {
  const s = fresh(); s.metal = { gold: 0.012, silver: 0.06 }; assert.ok(S.startForge(s, 'gring').ok); assert.equal(s.metal.gold, 0.002); assert.equal(metalText('gold', s.metal.gold), '2g'); S.abandonWork(s); assert.equal(s.metal.gold, 0.012);
  for (let i = 0; i < 4; i++) s.ores.push({ id: s.nextId++, item: 'gold', w: 1, p: 0.6 }); s.charcoal = 20; assert.equal(S.smeltPlan(s, 'gold').out, Math.round(2.4 * METALS.gold.frac * 1000) / 1000);
  S.startForge(s, 'spoon'); const w = s.work, H = S.warmOf(w); assert.ok(H.burn < 0.95 && H.good < 0.6); w.stage = 'strike'; w.seg.fill(0.5); S.workAimAt(s, 0.4); assert.ok(S.workPress(s).good, '검붉은 은도 잘 펴진다'); w.stage = 'heat'; w.F = 1.1; w.seg.fill(0.9); for (let i = 0; i < 40; i++) { w.F = 1.1; S.tick(s, 0.05); } assert.ok(w.over > 1.2);
});
test('값: 품과 재료보다 비싸게 팔리고, 보석 반지는 반지와 원석을 따로 판 것보다 낫다', () => {
  for (const [k, R] of Object.entries(RECIPES)) if (R.base) { const raw = Object.entries(R.gem).reduce((a, [m, kg]) => a + kg * { garnet: 150, emerald: 2000, sapphire: 2400, ruby: 3300, diamond: 5200 }[m], 0); assert.ok(R.sell > (RECIPES[R.base].sell + raw + SMITHY.fee) * 1.15, `${k} ${R.sell} / ${RECIPES[R.base].sell + raw}`); }
  assert.ok(QUALITY[3].k > 1.5);
});
