// craft.mjs — 붓기(도가니·거푸집)와 보석 갈기의 규칙 (순수). 벼리기처럼 s.work에 담기고, 누름 하나로 한다 (sim.mjs의 workPress·workRelease·workTick이 부른다)
// 붓기: 불 지피기 cold → 풀무질 melt → 찌꺼기 걷기 skim → 붓기 pour(누르고 있으면 기울인다) → 굳기 cool → 거푸집 깨기 break
// 갈기: 사암 rough → 금강사 fine → 가죽 polish(누르면 밀고 놓으면 당긴다. 물이 마르면 물 축이기) → 반지는 테두리 눌러 물리기 set
// 시간을 재거나 틀렸다고 하지 않는다. 끊지 않고 붓고, 젖은 돌로 갈수록 품질이 좋을 뿐 서툴러도 끝까지 된다
import { RECIPES, SMELT, CAST, GRIND, QUALITY } from './data.mjs';
import { newSaw, sawPress, sawRelease, sawStep } from './rhythm.mjs';
import { spend, skillOf, hungerK, blow, smithK } from './sim.mjs';

const r4 = (x) => Math.round(x * 1e4) / 1e4, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const howOf = (key) => RECIPES[key].how || 'forge';
const BOARDS = ['rough', 'fine', 'polish'];

/** 새 일감. base = 보석을 물릴 반지의 품질 */
export function newCraft(key, base = null) {
  const R = RECIPES[key];
  if (R.how === 'cast') return { kind: 'cast', stage: 'cold', key, T: 0.2, F: 0.25, v: 0, melt: 0, skin: 1, tilt: 0, fill: 0, cut: 0, run: false, over: 0, t: 0, taps: 0, held: false };
  const w = { kind: 'grind', stage: 'rough', key, base, left: 0, n: 0, wet: 1, dip: 0, swap: 0, turn: 0, good: 0, all: 0, taps: 0, t: 0 };
  return onBoard(w, 0) ? w : (toSet(w), w);
}
/** i번째 판에 돌을 얹는다. 오갈 것이 없는 판은 건너뛴다 */
function onBoard(w, i) {
  const P = RECIPES[w.key].pass; while (i < 3 && !P[i]) i++; if (i > 2) return false;
  w.stage = BOARDS[i]; w.left = w.n = P[i]; w.wet = 1; w.saw = null; return true;
}
const toSet = (w) => { w.stage = 'set'; w.saw = null; w.t = 0; };
export const onStone = (w) => w.kind === 'grind' && w.stage !== 'set';

/** 다 된 만큼 0~1 (띠에 보인다) */
export function craftProg(w) {
  if (w.kind === 'cast') return { cold: 0, melt: 0.05 + 0.4 * w.melt, skim: 0.45 + 0.1 * (1 - w.skin), pour: 0.55 + 0.25 * w.fill, cool: 0.8 + 0.06 * Math.min(1, w.t / CAST.set), break: 0.86 + 0.14 * w.taps / CAST.taps }[w.stage];
  const P = RECIPES[w.key].pass, S = RECIPES[w.key].base ? GRIND.set * 0.5 : 0, all = P[0] + P[1] + P[2] + S, i = BOARDS.indexOf(w.stage);
  return i < 0 ? 1 - S * (1 - w.taps / GRIND.set) / all : (P.slice(0, i).reduce((a, b) => a + b, 0) + w.n - w.left) / all;
}
/** 품질 0~3: 붓기는 끊기지 않았나·태우지 않았나, 갈기는 젖은 채로 간 몫. 숙련이 모자라면 높은 품질은 안 나온다. 반지는 물린 반지보다 한 단계까지만 */
export function craftQuality(w, lv) {
  const k = w.kind === 'cast' ? 1 - 0.24 * w.cut - (w.over > 1.2 ? 0.2 : 0) : w.all ? w.good / w.all : 1;
  let q = QUALITY.reduce((a, Q, i) => (k >= Q.at - 1e-6 ? i : a), 0);
  while (q > 0 && lv < QUALITY[q].lv) q--;
  return w.base == null ? q : Math.min(q, w.base + 1);
}
/** 녹은 쇳물이 굳기 시작했나 */
export const frozen = (w) => w.T < RECIPES[w.key].melt[0] - CAST.freeze;
/** 너무 달궈 주석이 타서 날아가나 */
export const scorched = (w) => w.T > RECIPES[w.key].melt[1];

/** 누름. { ok, did } — did: light 불 지피기 · blow 풀무질 · skim · pour · crack 거푸집 치기 · open 거푸집이 벌어졌다 · grind · dip · press 물리기 · set 다 물렸다 · wait */
export function craftPress(s, w) {
  if (w.kind === 'cast') {
    if (w.stage === 'cold') { w.stage = 'melt'; w.F = 0.5; w.T = 0.28; return { ok: true, did: 'light' }; }
    if (w.stage === 'melt') { if (s.stamina < 1.1) return { ok: false, why: 'tired' }; sawPress(w.bel ||= newSaw()); return { ok: true, did: 'blow' }; }
    if (w.stage === 'skim') { if (w.t > 0) return { ok: true, did: 'wait' }; w.t = CAST.skimT; return { ok: true, did: 'skim' }; }
    if (w.stage === 'pour') { w.held = true; return { ok: true, did: 'pour' }; }
    if (w.stage === 'break') { if (w.t > 0) return { ok: false, why: 'cool' }; spend(s, Math.min(s.stamina, CAST.cost)); w.t = CAST.tapT; w.taps++; return { ok: true, did: w.taps >= CAST.taps ? 'open' : 'crack', n: w.taps }; }
    return { ok: true, did: 'wait' };
  }
  if (w.stage === 'set') { if (w.t > 0) return { ok: false, why: 'cool' }; w.t = GRIND.setT; w.taps++; return { ok: true, did: w.taps >= GRIND.set ? 'set' : 'press', n: w.taps }; }
  if (s.stamina < GRIND.cost) return { ok: false, why: 'tired' };
  sawPress(w.saw ||= newSaw()); return { ok: true, did: w.dip || w.swap ? 'wait' : 'grind' };
}
export function craftRelease(w) {
  if (w.kind === 'cast' && w.stage === 'pour' && w.held) { w.held = false; return { ok: true, did: 'level' }; }
  const q = w.kind === 'cast' ? w.bel : w.saw; if (!q || !q.held) return { ok: false }; sawRelease(q); return { ok: true, did: 'lift' };
}
/** 물 축이기: 사암과 금강사 판은 물, 가죽은 고운 가루를 새로 묻힌다 */
export function wetStone(s) {
  const w = s.work; if (!w || !onStone(w) || w.dip || w.swap || w.wet > 0.9) return { ok: false }; w.dip = GRIND.dip; return { ok: true, stage: w.stage };
}
/** 손을 뗐다: 붓다 말면 도가니가 선다 */
export function craftRest(w) { if (w.kind === 'cast') { w.held = false; w.bel = null; w.on = false; } else if (w.saw) w.saw = null; }

/** 매 순간. 다 되면 true (sim이 물건을 내준다) */
export function craftTick(s, w, dt, ev) {
  if (w.kind === 'cast') return castTick(s, w, dt, ev);
  if (w.t > 0) w.t = Math.max(0, r4(w.t - dt));
  if (w.stage === 'set') return w.taps >= GRIND.set && w.t <= 0;
  if (w.swap) { w.swap = Math.max(0, r4(w.swap - dt)); return false; }
  if (w.dip) { w.dip = Math.max(0, r4(w.dip - dt)); if (!w.dip) { w.wet = 1; ev.push({ type: 'stoneWet', stage: w.stage }); } return false; }
  if (!w.saw) return false;
  const r = sawStep(w.saw, dt, GRIND.push, GRIND.pull); if (r.turn) ev.push({ type: 'grind', push: r.turn > 0, dry: w.wet <= 0, stage: w.stage, run: w.saw.run });
  if (!r.q) return false;
  // 숙련되고 가락이 붙을수록 더 먹힌다. 마른 돌은 헛갈린다
  const dry = w.wet <= 0, k = (0.85 + 0.25 * skillOf(s, 'smith').power + 0.03 * w.saw.run) * hungerK(s);
  spend(s, Math.min(s.stamina, GRIND.cost * r.q)); w.all = r4(w.all + r.q); if (!dry) w.good = r4(w.good + r.q);
  w.wet = Math.max(0, r4(w.wet - r.q / GRIND.wet)); w.turn = r4(w.turn + r.q); w.left = r4(w.left - r.q * k * (dry ? GRIND.dry : 1));
  if (s.stamina <= 0) { w.saw = null; ev.push({ type: 'workTired' }); }
  if (w.left > 0) return false;
  w.left = 0; const from = w.stage, held = !!(w.saw && w.saw.held);
  if (onBoard(w, BOARDS.indexOf(from) + 1)) { w.swap = GRIND.swap; ev.push({ type: 'workStage', stage: w.stage, from, held }); return false; }
  if (!RECIPES[w.key].base) return true;
  toSet(w); w.t = GRIND.swap; ev.push({ type: 'workStage', stage: 'set', from }); return false;
}
function castTick(s, w, dt, ev) {
  const M = RECIPES[w.key].melt[0], go = (stage) => { w.stage = stage; w.t = 0; w.bel = null; w.on = false; w.v = 0; ev.push({ type: 'workStage', stage }); };
  if (w.stage === 'cold') return false;
  const air = w.stage === 'melt' ? blow(s, w, dt, ev) : 0;
  if (w.stage === 'melt') {
    w.v += (air * SMELT.rise * smithK(s) - SMELT.leak * 0.8 * (w.T - 0.2) - w.v) * Math.min(1, dt * SMELT.lag);
    w.T = r4(clamp(w.T + w.v * dt, 0.2, 1.1)); w.F = r4(w.F + ((w.on ? 1.02 : 0.5 + 0.35 * w.T) - w.F) * Math.min(1, dt * 1.6));
    if (scorched(w)) w.over = r4(w.over + dt);
    w.melt = r4(Math.min(1, w.melt + dt / CAST.need * (w.T > M ? 0.75 + 1.1 * Math.min(0.5, w.T - M) : w.T > M - 0.12 ? CAST.slow : 0)));
    if (w.melt >= 1) { w.skin = 1; go('skim'); }
    return false;
  }
  w.F = r4(w.F + (0.42 - w.F) * Math.min(1, dt * 0.5));
  if (w.stage === 'skim') { w.T = r4(Math.max(M - 0.02, w.T - CAST.cool * dt)); if (w.t > 0) { const t = w.t; w.t = Math.max(0, r4(w.t - dt)); if (!w.t && t) { w.skin = r4(Math.max(0, w.skin - 1 / CAST.skim)); if (w.skin < 0.01) { w.skin = 0; go('pour'); } } } return false; }
  if (w.stage === 'pour') {
    // 누르고 있는 동안 기울고, 웬만큼 기울면 흐른다. 다 차기 전에 멈추면 끊긴 자리가 남는다
    w.tilt = r4(clamp(w.tilt + dt / (w.held ? CAST.tilt[0] : -CAST.tilt[1]))); const f = clamp((w.tilt - CAST.lip) / (1 - CAST.lip)), run = f > 0;
    w.T = r4(w.T - CAST.cool * dt * (run ? 1 : 1.4)); if (run) w.fill = r4(w.fill + dt * f / CAST.fill);
    if (run && !w.run) ev.push({ type: 'pour', on: true }); if (!run && w.run) { w.cut++; ev.push({ type: 'pour', on: false }); } w.run = run;
    if (w.fill >= 1) { w.fill = 1; w.held = false; w.run = false; go('cool'); return false; }
    if (!run && frozen(w)) { w.tilt = 0; w.melt = 0.6; w.held = false; w.F = 0.5; go('melt'); }
    return false;
  }
  w.tilt = r4(Math.max(0, w.tilt - dt / CAST.tilt[1]));
  if (w.stage === 'cool') { w.t = r4(w.t + dt); w.T = r4(Math.max(0.2, w.T - 0.18 * dt)); if (w.t >= CAST.set) go('break'); return false; }
  w.T = r4(Math.max(0.2, w.T - 0.12 * dt)); if (w.t > 0) w.t = Math.max(0, r4(w.t - dt));
  return w.taps >= CAST.taps && w.t <= 0;
}
