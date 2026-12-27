// 의식주 — 길쌈·바느질 화면과 손맛. 규칙은 cloth.mjs, 마당 그림은 loomkit.js, 몸짓은 actor.js(gather의 body·연장 자세)
// 막대 없이 일감을 보고 한다: 벗겨지는 겉껍질, 이쪽저쪽으로 흐르는 틈, 벌어지는 날실, 바람에 푸르러지는 물빛
import { Vector3 } from 'three';
import * as CL from './cloth.mjs';
import { CLOTH, SAE, CLOTH_Q } from './data.mjs';
import { KN, stripWay, seamAt } from './loomkit.js';
import { ic } from './ui.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, near = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-dt * r)), V3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const JOB = {
  reap: { name: '은쐐기풀 베기', icon: 'sickle', first: '누르고 있으면 줄기를 그러쥔다 · 한 손에 찰 만큼 쥐고 놓는다' },
  strip: { name: '은쐐기 훑기', icon: 'mosi', first: '누르고 있으면 가닥을 당긴다 · 거무스름한 마디 앞에서는 놓아 늦춘다' },
  split: { name: '가르기·잇기', icon: 'yarn', first: '누르면 틈이 오른쪽으로, 놓으면 왼쪽으로 흐른다 · 가운데를 지킨다' },
  weave: { name: '천 짜기', icon: 'loom', first: '누르면 발판을 밟고, 놓으면 되돌린다 · 북이 다 건너간 다음에 바꾼다' },
  sew: { name: '바느질', icon: 'needle', first: '누르면 바늘이 밑으로, 놓으면 위로 · 점 하나에 한 번씩' },
  dye: { name: '하늘잎 물들이기', icon: 'indigo', first: '누르는 동안 담근다 · 건져서 다 푸르러지면 다시 담근다' },
};
const SEAM = ['옆선', '소매', '깃'];
// 화면 잡기 (앉은이 틀, m): p 보는 자리, az 앞에서 왼쪽으로 돌아선 각, pitch 내려다보는 각, w·h 다 보여야 할 반폭·반높이
const VIEW = {
  reap: { p: [0.10, 0.62, 0.42], az: -1.7, pitch: 0.52, w: 0.60, h: 0.74 }, strip: { p: [0.03, 0.79, 0.08], az: 0.10, pitch: 0.26, w: 0.48, h: 0.47 }, split: { p: [0, 0.86, 0.12], az: 0, pitch: 0.08, w: 0.25, h: 0.33 }, roll: { p: [0.03, 0.80, 0.10], az: -0.10, pitch: 0.36, w: 0.36, h: 0.42 },
  weave: { p: [0, 0.74, 0.20], az: 1.12, pitch: 0.56, w: 0.47, h: 0.46 }, sew: { p: [0, 0.665, 0.06], az: -0.12, pitch: 0.68, w: 0.26, h: 0.265 }, dye: { p: [0, 0.60, 0.40], az: -0.98, pitch: 0.34, w: 0.42, h: 0.53 },
};
const SHOW = { strip: { p: [0, 0.86, 0.10], az: 0.16, pitch: 0.10, w: 0.30, h: 0.42 }, split: { p: [0, 0.86, 0.12], az: 0.16, pitch: 0.18, w: 0.28, h: 0.40 }, weave: { p: [0, 0.88, 0.10], az: 1.02, pitch: 0.24, w: 0.34, h: 0.42 }, sew: { p: [0, 0.82, 0.16], az: 0.10, pitch: 0.10, w: 0.40, h: 0.48 }, dye: { p: [0, 0.74, 0.34], az: -0.52, pitch: 0.12, w: 0.38, h: 0.50 } };
const BENCH = { clip: 'sit', t: 0.5, y: 0, lean: 0.08 };

export function createCloth({ get, scene, sfx, toast, teach, untip, save, floatText, touch, buzz, el, onEnd }) {
  const V = { hold: false, zoom: 1, t: 0, T: {}, note: '', noteT: 0, rest: 0, curls: 0, h: 0, r: 1, x: 0, z: 0, seat: 0, sl: 0, pull: 0, tog: 9, beat: 9, snd: 0, g: 0, L: V3(), R: V3(), M: V3(), E: V3(), H: V3(), arg: 0 }; let shown = false; const Y = () => scene.yard, tmp = V3(), look = V3();
  const job = () => CL.working(get()), active = () => CL.atCloth(get()), say = (t, sec = 1.6) => { V.note = t; V.noteT = sec; }, on = (k) => V.T[k] > 0, go = (k, sec) => { V.T[k] = V['_' + k] = sec; }, prog = (k) => (V.T[k] > 0 ? 1 - V.T[k] / V['_' + k] : 1), hump = (k) => (on(k) ? Math.sin(Math.PI * prog(k)) : 0);
  const here = (C) => C.there || (C.k === 'reap' && C.wt < 0 && V.from >= 0), seat = (C) => { if (C.st) Y().sit(C.k, C.k === 'reap' && here(C) && V.from >= 0 ? { i: V.from } : C.st); };
  const reset = () => { Object.assign(V, { hold: false, zoom: 1, T: {}, noteT: 0, rest: 0, curls: 0, h: 0, r: 1, x: -0.26, z: -0.03, seat: 0, sl: 0, pull: 0.06, tog: 9, beat: 9, snd: 0, g: 0, u: 0, end: 0, from: -1, az: -1.7, cut: null, ghost: null }); };

  const WHY = { sickle: '낫이 있어야 벤다', young: '아직 어리다. 며칠 더 자라야 한다', tired: '기력이 없다. 쉬었다 하자', sled: '썰매부터 놓자', stalk: `줄기가 모자란다 (${CLOTH.bunch}대)`, full: '더 둘 데가 없다. 쓰거나 팔고 오자', skill: '아직 그만큼 가늘게 가르지 못한다', tae: '걷어 온 속껍질이 없다', loom: '베틀이 없다', warp: '날실부터 걸어야 한다', wait: '풀 먹인 날실이 마르는 중이다. 내일 짠다', yarn: '같은 굵기의 실이 한 타래 더 있어야 한다', vat: '염색통이 없다', bolt: '천이 없다', learn: '아직 옷 짓는 법을 모른다', busy: '작업대에 하던 일이 남았다' };
  function start(k, arg = 0) { const s = get(), r = CL.startCloth(s, k, arg); if (!r.ok) { sfx.no(); toast(WHY[r.why] || '지금은 할 수 없다', 2400); return false; } reset(); V.arg = arg; sfx.cloth(); save(); return true; }
  function resume() { if (!CL.resumeCloth(get())) return false; reset(); sfx.cloth(); return true; }
  const off = () => { scene.rig.shot && scene.rig.shot.cook && (scene.rig.shot = null); V.hold = false; el.ckDish.hidden = true; save(); onEnd && onEnd(); };
  function quit() { const C = job(); if (!C || !active()) return; if (C.res) { take('keep'); return; } const k = C.k, ev = CL.leaveCloth(get()), d = ev.find((e) => e.type === 'done'); if (d && k === 'reap') reaped(d); else if (d && k === 'dye') toast(`${CL.boltName(d.res)} · 헹궈 두었다`, 2200); if (d && d.skillUp) skillUp(); off(); }
  function drop() { const C = job(); if (!C || !active() || C.res) return; CL.dropCloth(get()); sfx.thud(); toast(C.bolt ? '천을 도로 개어 두었다' : '하던 일감을 버렸다'); off(); }
  const reaped = (e) => { if (e.res && e.res.n) { sfx.rustle(1); toast(`은쐐기풀 ${e.res.n}대를 베었다`, 2400); } };
  const skillUp = () => setTimeout(() => toast(`직조 ${get().skills.weave.lv}레벨`, 2000), 1200);
  /** 다 된 것을 거둔다: keep 두기 · again 이어서 · wear 입기 */
  function take(how) {
    const s = get(), C = job(); if (!C || !C.res) return; const k = C.k, arg = V.arg, r = CL.takeCloth(s); el.ckDish.hidden = true; if (how === 'again') { if (CL.canDo(s, k, arg).ok) { off(); start(k, arg); return; } } if (how === 'wear') { CL.wearIt(s, r.id); sfx.cloth(); toast(`${CL.wearName(r)} · 입었다`, 2400); off(); dressUp(); return; } sfx.cloth(); off();
  }

  // ---- 입어 보기: 갈아입은 차림을 앞에서 한 바퀴 돌아 보여 준다 (움직이거나 누르면 그친다) ----
  const FIT = 4.6; let fit = null;
  function dressUp() { const p = get().player; if (get().where !== 'village') return; fit = { t: 0, w: 0, x: p.x, z: p.z, az: 0.55 }; const f = (a) => fitShot(a, 0); let best = -1; for (const a of [0.55, -0.55, 0.95, -0.95, 0.1, 1.5, -1.5]) { const q = f(a), k = scene.los(q.look, q.pos); if (k > best + 0.05) { best = k; fit.az = a; } if (k === Infinity) break; } }
  const fitEnd = () => { if (!fit) return false; fit = null; if (scene.rig.shot && scene.rig.shot.fit) scene.rig.shot = null; return true; };
  function fitShot(az, u) { const p = get().player, tall = innerWidth / innerHeight < 0.8, d = lerp(tall ? 1.95 : 1.62, tall ? 1.45 : 1.02, u), a = p.face + az * (1 - 0.72 * u), y = lerp(0.60, 0.80, u); return { look: new Vector3(p.x, y, p.z), pos: new Vector3(p.x + Math.sin(a) * d, y + lerp(0.10, 0.03, u), p.z + Math.cos(a) * d), fov: 40 }; }
  function fitTick(dt) {
    const p = get().player; if (active() || Math.hypot(p.x - fit.x, p.z - fit.z) > 0.05 || fit.t > FIT) { fitEnd(); return; } if (!scene.hero.dressed && fit.w < 5) fit.w += dt; else fit.t += dt;      // 옷 모형이 다 올 때까지는 서서 기다린다
    const q = fitShot(fit.az, ease((fit.t - 0.5) / 2.9)), o = scene.rig.shot && scene.rig.shot.fit ? scene.rig.shot : null; if (!o) { scene.rig.shot = { fit: true, gat: true, arc: true, ...q, k: 2.2, out: 2.2, focus: q.look.clone(), dof: 0.5 }; return; } o.pos.copy(q.pos); o.look.copy(q.look); o.focus.copy(q.look);
  }
  /** 눈길: 소매 → 앞섶 → 앞 */
  function fitLook() { const p = get().player, t = fit.t, s = Math.sin(p.face), c = Math.cos(p.face), at = (x, y, z) => look.set(p.x + (c * x + s * z) * 0.62, y * 0.62, p.z + (c * z - s * x) * 0.62); return t < 1.0 ? at(-0.42, 1.02, 0.36) : t < 1.75 ? at(0.42, 1.02, 0.36) : t < 2.9 ? at(0, 1.05, 0.42) : scene.rig.shot ? look.copy(scene.rig.shot.pos) : at(0, 1.4, 2); }
  /** 소매를 펴 보고, 깃을 여미고, 고개를 든다 */
  function fitAct() {
    const t = fit.t, a = ease((t - 0.15) / 0.5) * (1 - ease((t - 1.75) / 0.45)), b = ease((t - 1.75) / 0.5) * (1 - ease((t - 3.05) / 0.5)), w = Math.sin(t * 2.6), h = (e) => { const x = lerp(lerp(0.24, 0.40, a), 0.055, b), y = lerp(lerp(0.80, 1.05, a), 1.245, b), z = lerp(lerp(0.06, 0.24, a), 0.185, b); return { l: [e * x, y + 0.012 * w * a * e, z], fist: lerp(lerp(0.35, 0.10, a), 0.82, b), fast: 9, f: b > 0.4 ? [-e * 0.62, 0.62, 0.40] : a > 0.3 ? [e * 0.62, 0.05, 0.75] : [0, -1, 0.15], z: b > 0.4 ? [-e * 0.2, 0.55, -0.7] : a > 0.3 ? [e * 0.75, 0.35, -0.55] : [-e * 0.3, 0.1, 0.95], pinch: 0.03 * b }; };
    return { kind: 'gather', bare: true, glad: t > 2.9 ? 1 : 0, calm: 0.35 + 0.4 * a, tool: null, reach: 0.5, side: 0.16 * a * Math.sin(clamp((t - 0.4) / 1.3, 0, 1) * Math.PI * 2), body: { clip: 'idle', t: 0.4, lean: 0.03 * a, nod: 0.24 * a + 0.10 * b - 0.04, k: 6 }, left: h(1), right: h(-1) };
  }

  // ---- 화면 잡기 ----
  const SIDES = [-1.7, -2.1, 1.7, 2.1, -1.3, 1.3, -2.5, 2.5];
  /** 베는 자리마다 트인 쪽을 고른다 */
  function openSide(C) { V.az = SIDES[0]; let best = -1; for (const a of SIDES) { V.az = a; const q = shot(C), f = scene.los(q.look, q.pos); if (f > best + 0.05) { best = f; V.azB = a; } if (f === Infinity) break; } V.az = V.azB; }
  function shot(C) {
    const v = C.res ? SHOW[C.k] || VIEW[C.k] : C.st.ph === 'roll' ? VIEW.roll : VIEW[C.k], asp = innerWidth / innerHeight, tall = asp < 0.8, fov = 40, th = Math.tan(fov * Math.PI / 360), up = touch() ? (tall ? 0.085 : 0.03) : 0.05, d = Math.max(v.w / (th * asp * 0.94), v.h / (th * 0.90)) * V.zoom, cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), az = v === VIEW.reap ? V.az : v.az, sa = Math.sin(az), ca = Math.cos(az), k = -(up + (C.res ? (tall ? 0.07 : 0.06) : 0)) * 2 * th * d, x = v.p[0] - sa * sp * k, y = v.p[1] + cp * k, z = v.p[2] - ca * sp * k;
    return { look: Y().me(x, y, z), pos: Y().me(x + sa * cp * d, y + sp * d, z + ca * cp * d), fov };
  }
  function frameShot(dt) {
    const C = job(), q = shot(C), o = scene.rig.shot && scene.rig.shot.cook ? scene.rig.shot : null; if (!o) { scene.rig.shot = { cook: true, gat: true, arc: true, pos: q.pos, look: q.look, fov: q.fov, k: 1.6, out: 2.0, focus: q.look.clone(), dof: 0.45 }; return; }
    const e = 1 - Math.exp(-dt * (C.res ? 3.2 : 4.6)); o.pos.lerp(q.pos, e); o.look.lerp(q.look, e); o.fov = lerp(o.fov, q.fov, e); o.focus.lerp(q.look, e);
  }

  // ---- 누르기 ----
  function down() { const C = job(); if (!active()) return false; if (C.res) { if (V.rest <= 0) { const b = el.ckDish.querySelector('.main'); take(b ? b.dataset.h : 'keep'); } return true; } if (V.hold) return true; V.hold = true; run(CL.clothPress(get())); return true; }
  function up() { if (!V.hold) return; V.hold = false; if (active()) run(CL.clothRelease(get())); }
  function alt() { const C = job(); if (!active()) return; if (C.res) { if (V.rest <= 0) { const b = el.ckDish.querySelector('button:not(.main)'); if (b) take(b.dataset.h); } return; } run(CL.clothAlt(get())); }

  // ---- 있었던 일 → 소리·그림·말 ----
  const at = (x, y, z) => Y().me(x, y, z, tmp), crumbs = (p, c, n, r, kind = 'leaf') => scene.burst(p.x, p.y, p.z, c, n, r, kind);
  function run(ev) {
    const s = get(), C = job(); for (const e of ev) {
      if (e.type === 'there') { const k = C.k; teach(`cl_${k}`, JOB[k].first, 9); if (k === 'reap') { V.from = C.st.i; seat(C); openSide(C); } }
      else if (e.type === 'grab') { sfx.rustle(0.35); buzz(4, 0.1); }
      else if (e.type === 'reap') { go('cut', 0.36); V.cut = { i: e.i, n: e.n, from: e.left, t: 0.16 }; sfx.sickle(e.clean); buzz(16, 0.35); if (e.clean < 0.99) say('너무 많이 쥐어 짓이겨졌다', 1.8); else if (e.ripe < 0.95) say('덜 여문 줄기다', 1.4); if (!e.left) untip(); }
      else if (e.type === 'tired') { sfx.no(); toast('기력이 없다. 쉬었다 하자', 2200); }
      else if (e.type === 'node') { sfx.nick(0.5); buzz(5, 0.12); }
      else if (e.type === 'skip') { sfx.nick(1); buzz(24, 0.5); go('skip', 0.22); if (V.curlWas > 0.08) V.curls = Math.min(9, V.curls + 1); say('마디에서 칼이 튀었다', 1.5); crumbs(at(KN.x, KN.y, KN.z), 0x6a7a34, 4, 0.12); }
      else if (e.type === 'rib') { V.curls = Math.min(9, V.curls + 1); go('stow', 0.66); V.ghost = e.v; sfx.fiber(); if (e.v > 0.93) { say('겉껍질이 한 줄로 벗겨졌다', 1.8); sfx.ok(); } untip(); }
      else if (e.type === 'tear') { sfx.snap(1.3); buzz(26, 0.5); say('한쪽이 끊어졌다', 1.5); go('tear', 0.45); }
      else if (e.type === 'parted') { sfx.pluck(); buzz(10, 0.25); teach('cl_roll', '무릎에 대고 비벼 앞 실에 잇는다 · 꾹 눌렀다 놓는다', 7); }
      else if (e.type === 'twist') sfx.brush();
      else if (e.type === 'joined') { go('coil', 0.5); sfx.cloth(); if (e.v > 0.9) say('고르게 갈라졌다', 1.4); }
      else if (e.type === 'shed') { V.tog = 0; sfx.treadle(); }
      else if (e.type === 'throw') { sfx.shuttle(); }
      else if (e.type === 'catch') { sfx.catch(); buzz(5, 0.12); }
      else if (e.type === 'beat') { V.beat = 0; V.sl = 1; sfx.reed(e.v); buzz(11, 0.28); if (e.n === (s.cloth.loom && s.cloth.loom.mom ? s.cloth.loom.mom + 1 : -1)) say('어머니가 짜다 만 자리부터 잇는다', 3); if (e.run === 8) untip(); }
      else if (e.type === 'snag') { sfx.nick(0.9); buzz(30, 0.5); say('북이 다 건너가기 전이다', 1.5); }
      else if (e.type === 'stitch') { sfx.needle(e.under); buzz(4, 0.1); if (e.v < 0.45) say(e.auto ? '땀이 너무 길다' : e.d < 1 ? '땀이 촘촘하다' : '땀이 길다', 0.9); }
      else if (e.type === 'seam') { sfx.cloth(); if (e.v > 0.85) sfx.ok(); say(`${SEAM[e.j]}을 다 박았다`.replace('깃을', '깃을').replace('소매을', '소매를'), 1.5); go('turn', 1.0); untip(); }
      else if (e.type === 'dip') { sfx.dip(); buzz(12, 0.25); }
      else if (e.type === 'lift') { sfx.drip(); go('drip', 2.2); }
      else if (e.type === 'blue') { sfx.ok(); untip(); }
      else if (e.type === 'blotch') { say('덜 푸르러서 얼룩이 졌다', 2.0); }
      else if (e.type === 'done') { V.hold = false; if (e.skillUp) skillUp(); if (e.k === 'reap') { reaped(e); CL.takeCloth(s); off(); return; } V.rest = 0.9; go('show', 0.8); sfx.cloth(); if (e.res.v == null || e.res.v > 0.7) setTimeout(() => sfx.dish(e.res.v > 0.85 ? 2 : 1), 300); buzz(36, 0.45); save(); card(e); }
    }
  }

  // ---- 매 프레임 ----
  function tick(dt) {
    const s = get(), is = active(); if (is !== shown) { shown = is; document.body.classList.toggle('cooking', is); el.ck.hidden = el.ckPad.hidden = !is; if (!is) { el.ckDish.hidden = true; el.ckAlt.hidden = true; document.body.classList.remove('cookaim', 'cookfire', 'cookdone'); scene.rig.shot && scene.rig.shot.cook && (scene.rig.shot = null); } uiKey = ''; } if (!is || dt <= 0) return;
    seat(job()); V.dt = dt; V.t += dt; V.noteT -= dt; V.rest -= dt; V.tog += dt; V.beat += dt; for (const k in V.T) V.T[k] = Math.max(0, V.T[k] - dt); V.curlWas = (job().st && job().st.curl) || 0; run(CL.clothTick(s, dt)); const C = job(); if (!C || !active()) return; seat(C); if (here(C)) motion(dt, s, C); sound(dt, C); frameShot(dt); ui(s, C);
  }
  /** 손과 일감이 움직이는 길 (앉은이 틀) */
  function motion(dt, s, C) {
    const st = C.st, k = C.k, L = V.L, R = V.R; if (C.res) { show(C); return; }
    if (k === 'reap') {
      V.g = near(V.g, st.on ? 1 : 0, st.on ? 12 : 8, dt); const cut = on('cut') ? prog('cut') : 1, c = on('lay') ? prog('lay') : 1; if (V.cut && (V.cut.t -= dt) <= 0) { Y().lay(V.cut.i, V.cut.from, V.cut.n, Y().me(L.x, L.y, L.z)); V.cut = null; go('lay', 0.72); } const e = on('lay') ? Math.sin(Math.PI * Math.min(1, c * 1.05)) : 0;
      L.set(lerp(0.14, 0.150, V.g), lerp(0.62, 0.66, V.g), lerp(0.42, 0.60, V.g)); if (on('cut')) L.set(0.150, 0.66, 0.59); if (e > 0) L.lerp(tmp.set(0.52, 0.34, 0.50), e); const q = Math.pow(cut, 0.7); R.set(lerp(0.26, 0.04, on('cut') ? q : st.on ? 0 : 0.8), lerp(0.13, 0.17, on('cut') ? q : 0.6), lerp(0.86, 0.50, on('cut') ? q : st.on ? 0 : 0.7));
    } else if (k === 'strip') {
      const x = st.x, h = x < 0.5 ? x : x - 0.5, want = 0.055 + h * 0.86; V.pull = want < V.pull - 0.05 ? near(V.pull, want, 16, dt) : want; if (Math.abs(V.pull - want) < 0.03) V.pull = want; stripWay(V.pull, L); R.copy(KN); R.x -= 0.012 * hump('skip'); R.z += 0.02 * hump('skip');
      if (on('stow')) { const a = prog('stow'), e = Math.sin(Math.PI * Math.min(1, a * 1.02)); L.lerp(tmp.set(0.42, 0.56, -0.02), e); }
    } else if (k === 'split') {
      const h = head(); V.M.set(h.x, h.y - 0.048, h.z + 0.118); V.u = near(V.u || 0, st.u, 14, dt); const x = st.x, w = lerp(0.036, 0.150, x), y = lerp(0.775, 0.725, x), z = 0.235, t = hump('tear') * 0.03;
      if (st.ph === 'roll') { V.g = near(V.g, 1, 9, dt); R.set(-0.150, 0.640, lerp(-0.03, 0.150, st.roll)); L.set(0.085, 0.715, 0.150); } else { V.g = near(V.g, 0, 9, dt); L.set(w + 0.012 * V.u + t, y - 0.010 * V.u, z); R.set(-w + 0.012 * V.u - t, y + 0.010 * V.u, z); }
    } else if (k === 'weave') weaving(dt, s, st);
    else if (k === 'sew') {
      const a = clamp(st.x / CLOTH.stitch, 0, 1), dn = st.on ? 1 : 0; V.h = near(V.h, dn, 22, dt); const p = seamAt(a, tmp); V.R.set(p.x, p.y + lerp(0.011, -0.004, V.h) + 0.03 * hump('turn'), p.z); const q = seamAt(clamp(a + 0.30, 0.2, 1.02), tmp); L.set(q.x + 0.035, q.y + 0.006 + 0.05 * hump('turn'), q.z + 0.012);
    } else if (k === 'dye') {
      const y = lerp(0.735, 0.385, ease(st.y)), w = 0.135 + 0.012 * Math.sin(V.t * 1.4), kn = st.on && st.y > 0.8 ? 1 : 0, a = V.t * 6.4; L.set(w - 0.02 * st.y + kn * 0.016 * Math.sin(a), y + kn * 0.022 * Math.sin(a), 0.620 + kn * 0.012 * Math.cos(a)); R.set(-w + 0.02 * st.y + kn * 0.016 * Math.sin(a + 2.4), y + kn * 0.022 * Math.sin(a + 2.4), 0.620 - kn * 0.012 * Math.cos(a));
      if (on('drip') && (V.snd -= dt) <= 0) { V.snd = 0.10 + 0.25 * prog('drip'); const p = Y().me((Math.random() - 0.5) * 0.22, y - 0.40, 0.62 + (Math.random() - 0.5) * 0.05, tmp); scene.burst(p.x, p.y, p.z, 0x2a4a72, 1, 0.02, 'crumb'); }
    }
  }
  const head = () => { const A = scene.hero.actor; return A ? Y().toMe(A.bone('head').getWorldPosition(tmp), tmp) : tmp.set(0, 1.08, 0); };
  function weaving(dt, s, st) {
    V.seat = near(V.seat, 1, 7, dt); V.h = near(V.h, st.on, V.tog < 0.05 ? 0 : 24, dt); const b = V.beat; V.r = b < 0.075 ? 1 - ease(b / 0.075) : b < 0.11 ? 0 : ease((b - 0.11) / 0.20); if (b > 5) V.r = 1; V.sl = Math.max(0, V.sl - dt / 0.12);
    const RX = 0.262, sd = (k) => (k ? RX : -RX), t = st.go ? st.t : 9, f = clamp((t - 0.24) / st.F, 0, 1), k = 1 - Math.pow(1 - f, 1.7); V.run = !st.go ? 0 : t < 0.24 ? 0 : f < 1 ? 1 : 2; V.x = !st.go ? sd(st.side) : lerp(sd(1 - st.side), sd(st.side), k); V.z = -0.036 + 0.004 * Math.sin(f * 9); V.dy = 0.004 * Math.sin(Math.PI * f); V.yaw = 0.06 * Math.sin(f * 7) * (f < 1 ? 1 : 0); V.from = st.side ? -1 : 1; if (!st.go) V.from = st.side ? 1 : -1;
    // 북을 쥔 손과 바디를 치는 손
    const own = st.go && t < 0.24 ? 1 - st.side : st.side, y = Y().midY || 0.72, rz = lerp(-0.106, 0.052, V.r) + 0.33, hs = [V.R, V.L], sg = (i) => (i ? 1 : -1), th = st.go ? clamp((t - 0.20) / 0.10, 0, 1) : 1;
    for (const i of [0, 1]) { const H = hs[i], e = sg(i); let x, yy, z; const catchK = i === st.side && st.go ? ease((t - 0.13) / (st.F * 0.9)) : 0, toss = i !== st.side && st.go ? ease((t - 0.26) / 0.18) : 0; const S = [e * (RX + 0.062), y + 0.004, 0.300], B = [e * 0.085, 0.795, rz]; if (!st.go) { [x, yy, z] = i === own ? S : B; } else if (i === st.side) { x = lerp(B[0], S[0], catchK); yy = lerp(B[1], S[1], catchK); z = lerp(B[2], S[2], catchK); } else { const flick = t > 0.14 && t < 0.30 ? Math.sin((t - 0.14) / 0.16 * Math.PI) * 0.055 : 0; x = lerp(S[0] - e * flick, B[0], toss); yy = lerp(S[1], B[1], toss); z = lerp(S[2], B[2], toss); } H.x = near(H.x, x, 34, dt); H.y = near(H.y, yy, 34, dt); H.z = near(H.z, z, 40, dt); }
    void th;
  }
  /** 다 된 것을 든 손 */
  function show(C) {
    const a = ease(prog('show')), sw = 0.004 * Math.sin(V.t * 1.6), H = V.H; if (C.k === 'weave') { H.set(0, lerp(0.70, 0.815, a) + sw, lerp(0.24, 0.265, a)); V.L.set(0.125, H.y - 0.010, H.z - 0.01); V.R.set(-0.125, H.y - 0.010, H.z - 0.01); }
    else if (C.k === 'sew') { H.set(0, lerp(0.74, 0.985, a) + sw, lerp(0.22, 0.300, a)); V.L.set(0.172, H.y - 0.010, H.z); V.R.set(-0.172, H.y - 0.010, H.z); }
    else if (C.k === 'split') { H.set(0, lerp(0.62, 0.760, a) + sw, 0.250); V.L.set(0.112, H.y + 0.030, H.z); V.R.set(-0.112, H.y + 0.030, H.z); }
    else if (C.k === 'strip') { H.set(0, lerp(0.72, 0.900, a) + sw, 0.255); V.L.set(0.055, H.y + 0.006, H.z); V.R.set(-0.055, H.y + 0.006, H.z); }
    else if (C.k === 'dye') { V.L.set(0.185, lerp(0.735, 0.80, a) + sw, 0.60); V.R.set(-0.185, lerp(0.735, 0.80, a) - sw, 0.60); }
  }
  /** 이어지는 소리: 훑는 소리·갈라지는 소리·주무르는 물소리 */
  function sound(dt, C) {
    const st = C.st; if (C.res || !C.there || !st) return; if (st.k === 'strip' && st.v > 0.05) { V.snd -= dt * (0.5 + st.v); if (V.snd <= 0) { V.snd = 0.115; sfx.scrape(0.35 + 0.65 * st.v); } } else if (st.k === 'split' && st.ph === 'split' && C.wait <= 0) { V.snd -= dt; if (V.snd <= 0) { V.snd = 0.20; sfx.part(0.5); } } else if (st.k === 'dye' && st.on && st.y > 0.8) { V.snd -= dt; if (V.snd <= 0) { V.snd = 0.46; sfx.wring(0.5); } }
  }

  // ---- 화면 글 ----
  let uiKey = '';
  const stepOf = (s, C) => { const st = C.st; return C.res || !st ? '' : st.k === 'reap' ? (st.n ? `${st.n}대` : '') : st.k === 'strip' ? `${st.j + 1}/${CLOTH.ribs}` : st.k === 'split' ? `${SAE[C.sae].yarn} ${st.j + 1}/${CLOTH.slivers}` : st.k === 'weave' ? `${s.cloth.loom.rows.length}/${s.cloth.loom.N}` : st.k === 'sew' ? `${SEAM[st.j]} ${st.j + 1}/${CLOTH.seams}` : st.dips ? `${st.dips}번째` : ''; };
  function ui(s, C) {
    const v = CL.clothVerb(s), msg = C.res ? '' : V.noteT > 0 && V.note ? V.note : CL.clothSay(s), step = stepOf(s, C), key = [C.k, step, msg, v.alt, !!C.res].join(); if (key === uiKey) return; uiKey = key;
    el.ckName.textContent = JOB[C.k].name; el.ckStep.textContent = step; el.ckMsg.textContent = msg; el.ckAdd.hidden = el.ckPull.hidden = true; el.ckAlt.hidden = !v.alt; el.ckAltTx.textContent = v.alt; el.ckAltIc.innerHTML = v.alt ? ic('indigo') : ''; el.ckDrop.hidden = !!C.res || !['strip', 'split', 'sew'].includes(C.k); el.ckQuit.hidden = !!C.res; el.ck.hidden = !!C.res; document.body.classList.remove('cookaim', 'cookfire'); document.body.classList.toggle('cookdone', !!C.res);
  }
  function card(e) {
    const s = get(), r = e.res, k = e.k, kb = (c) => (touch() ? '' : `<kbd>${c}</kbd>`), more = CL.canDo({ ...s, cloth: { ...s.cloth, on: null } }, k, V.arg).ok, two = (a, b) => `<div><button data-h="${a[0]}" class="main">${kb('Space')}${a[1]}</button>${b ? `<button data-h="${b[0]}">${kb('F')}${b[1]}</button>` : ''}</div>`; let h = '', p = '', fx = '', bt = '';
    if (k === 'strip') { h = '속껍질 한 묶음'; p = r.v > 0.93 ? '티 하나 없이 훑었다' : r.v > 0.7 ? '겉껍질이 군데군데 남았다' : '겉껍질이 많이 남아 거칠다'; fx = '물에 적셔 볕에 널면 희어진다'; }
    else if (k === 'split') { h = `${SAE[r.sae].yarn} 한 타래`; p = r.v > 0.88 ? '머리카락처럼 고르다' : r.v > 0.6 ? '굵기가 조금 들쭉날쭉하다' : '굵은 데와 가는 데가 섞였다'; fx = '한 타래는 날실로 걸고, 한 타래는 씨실로 쓴다'; }
    else if (k === 'weave') { h = `${CLOTH_Q[r.q]} ${CL.boltName(r)}`; p = r.v > 0.85 ? '올이 고르고 짱짱하다' : r.v > 0.65 ? '성긴 줄이 몇 군데 있다' : '바디를 늦게 친 자리가 성기다'; fx = r.mom ? '어머니가 짜던 천을 마저 짰다' : '옷 한 벌 감이다'; }
    else if (k === 'dye') { h = CL.boltName(r); p = r.u > 0.2 ? '얼룩이 졌다' : '얼룩 없이 들었다'; fx = r.c < 0.8 ? '더 담글수록 짙어진다' : '더는 짙어지지 않는다'; }
    else if (k === 'sew') { h = `${CLOTH_Q[r.q]} ${CL.wearName(r)}`; p = r.v > 0.85 ? '땀이 고르고 솔기가 곱다' : r.v > 0.6 ? '땀이 조금 들쭉날쭉하다' : '땀이 성글어 엉성하다'; fx = `바람이 든다 · 한낮 바깥일 기력 -${Math.round(CL.coolOf(r) * 100)}%`; }
    bt = k === 'sew' ? two(['wear', '입기'], ['keep', '개어 두기']) : k === 'weave' || k === 'dye' ? two(['keep', '개어 두기']) : more ? two(['again', '한 번 더'], ['keep', '그만하기']) : two(['keep', '거두기']); el.ckDish.innerHTML = `<h3>${h}${r.first ? '<i>처음</i>' : ''}</h3><p>${p}</p><p class="fx">${fx}</p>${bt}`; el.ckDish.hidden = false;
  }
  el.ckDish.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && active() && V.rest <= 0) take(b.dataset.h); }); el.ckQuit.addEventListener('click', () => { if (active()) quit(); }); el.ckAlt.addEventListener('pointerdown', () => { if (active()) alt(); });
  { let armed = 0; el.ckDrop.addEventListener('click', () => { if (!active()) return; if (performance.now() - armed < 2600) { armed = 0; drop(); } else armed = performance.now(); }); }

  // ---- 그릴 것 ----
  /** loomkit.js에 넘길 것 */
  function view() {
    const C = job(); if (!C || !active()) return null; const st = C.st, o = { C, t: V.t, left: V.L, right: V.R, mouth: V.M, curls: V.curls, held: V.H }; if (!here(C) || C.res) return o;
    if (C.k === 'reap') o.reap = { i: V.cut ? V.cut.i : V.from, g: st.on ? Math.round(st.g) : V.cut ? V.cut.n : 0, hold: V.cut ? V.cut.n : 0, hand: Y().me(V.L.x, V.L.y, V.L.z), dt: V.dt || 0 }; if (C.k === 'weave') o.weave = { s: V.seat, h: V.h, r: V.r, x: V.x, z: V.z, dy: V.dy, yaw: V.yaw, run: V.run, from: V.from, sl: V.sl, tug: V.beat < 0.16 ? -0.007 * Math.sin(Math.PI * V.beat / 0.16) : 0 }; if (C.k === 'strip' && on('stow') && prog('stow') < 0.62) o.ghost = V.ghost; if (C.k === 'sew') { const n = o.needle = needle(st); o.eyeOf = V.E.set(n.p.x - n.u[0] * 0.066, n.p.y - n.u[1] * 0.066, n.p.z - n.u[2] * 0.066); } return o;
  }
  const needle = (st) => { void st; const a = lerp(0.20, -0.40, V.h), c = Math.cos(a); return { p: V.R, u: [c * 0.985, a > 0 ? -Math.sin(a) * 0.5 : Math.sin(a), 0.16 * c] }; };
  /** actor.js에 넘길 자세 */
  function act() {
    if (fit) return fitAct(); const C = job(); if (!C || !active()) return null; if (!here(C)) return { kind: 'walk' }; const st = C.st, Q = Y(), L = V.L, R = V.R, P = (v, dx = 0, dy = 0, dz = 0) => Q.me(v.x + dx, v.y + dy, v.z + dz), o = { kind: 'gather', bare: true, calm: 0.45, tool: null, reach: 0.5, side: 0 }; if (C.res) return held(C, o);
    if (C.k === 'reap') { const d = on('cut') ? 1 : 0; return { ...o, calm: 0.2, tool: 'sickle', lv: +get().tools.sickle || 1, reach: lerp(0.56, 0.68, Math.max(V.g, d)), up: 0.35, side: lerp(0.05, 0.42, hump('lay')), pose: { tip: P(R), u: [0.16, -0.22, 0.95], b: [1, 0.02, -0.1], len: 0.31, bl: 0.11, k: d ? 40 : 16 }, left: { p: P(L), fist: lerp(0.25, 0.80, Math.max(V.g, d)), fast: 26, f: [-0.72, -0.10, 0.66], z: [0.1, 0.98, 0.1], pinch: 0.03 } }; }
    if (C.k === 'strip') { const w = hump('stow'); return { ...o, body: { ...BENCH, lean: 0.05, nod: 0.26 }, side: 0.10 + 0.25 * w + (L.x - 0.2) * 0.3, tool: 'mosi', pose: { tip: P(R, 0, -0.004, -0.006), u: [0.16, 0.74, 0.62], b: [-0.95, 0.10, 0.1], len: 0.086, bl: 0.004, k: 30 }, left: { p: P(L), fist: 0.90, fast: 44, f: [-0.35, -0.10, 0.92], z: [-0.55, 0.80, 0.1], pinch: 0.030 } }; }
    if (C.k === 'split') {
      if (st.ph === 'roll') return { ...o, body: { ...BENCH, lean: 0.14, nod: 0.30 }, side: -0.05, right: { p: P(R), fist: 0.06, fast: 34, f: [0.30, -0.20, 0.93], z: [0.92, 0.25, -0.2], pinch: 0.02 }, left: { p: P(L), fist: 0.75, fast: 24, f: [-0.62, -0.35, 0.68], z: [-0.45, 0.85, 0.2], pinch: 0.035 } };
      const h = (v, e) => ({ p: P(v), fist: 0.80, fast: 40, f: [-e * 0.55, 0.10, 0.82], z: [-e * 0.45, 0.88, 0.05], pinch: 0.030 }); return { ...o, body: { ...BENCH, lean: -0.02, nod: -0.02 + 0.05 * Math.sin(V.t * 1.3) }, left: h(L, 1), right: h(R, -1) };
    }
    if (C.k === 'weave') { const h = (v, e, S) => ({ p: P(v), fist: 0.62, fast: 60, f: [-e * (S ? 0.72 : 0.30), S ? -0.10 : -0.55, S ? 0.66 : 0.78], z: [-e * 0.45, 0.80, 0.30], pinch: 0.035 }), k = V.beat < 0.2 ? Math.sin(Math.PI * V.beat / 0.2) : 0, sh = lerp(0.196, 0.116, V.h); return { ...o, body: { ...BENCH, lean: 0.12 - 0.07 * k, nod: 0.30, k: 16, foot: { r: [-0.100, sh, 0.275], l: [0.135, 0.078, 0.25] } }, side: -clamp(V.x, -0.2, 0.2) * 0.35, left: h(L, 1, Math.abs(L.x) > 0.22), right: h(R, -1, Math.abs(R.x) > 0.22) }; }
    if (C.k === 'sew') { const n = needle(st); return { ...o, body: { ...BENCH, lean: 0.17, nod: 0.42 }, right: { p: P(R, -n.u[0] * 0.052, -n.u[1] * 0.052 + 0.004, -n.u[2] * 0.052), fist: 0.72, fast: 60, f: [0.62, -0.44, 0.60], z: [0.50, 0.80, 0.10], pinch: 0.036 }, left: { p: P(L), fist: 0.70, fast: 20, f: [-0.55, -0.45, 0.62], z: [-0.55, 0.75, 0.2], pinch: 0.034 } }; }
    const h = (v, e) => ({ p: P(v), fist: 0.86, fast: 40, f: [-e * 0.30, -0.35, 0.86], z: [-e * 0.80, 0.42, 0.2], pinch: 0.030 }); return { ...o, up: lerp(0.55, 0.0, st.y), reach: lerp(0.54, 0.66, st.y), left: h(L, 1), right: h(R, -1) };
  }
  function held(C, o) {
    const P = (v) => Y().me(v.x, v.y, v.z), L = V.L, R = V.R, g = C.res.v == null || C.res.v > 0.6 ? 1 : 0, b = { ...BENCH, lean: 0, nod: 0.08 }, up = (v, e) => ({ p: P(v), fist: 0.20, fast: 24, f: [-e * 0.62, 0.02, 0.78], z: [e * 0.62, 0.35, 0.50], pinch: 0.0 }), pin = (v, e) => ({ p: P(v), fist: 0.88, fast: 24, f: [-e * 0.42, 0.10, 0.88], z: [-e * 0.55, 0.80, 0.0], pinch: 0.034 }), sd = (v, e) => ({ p: P(v), fist: 0.30, fast: 24, f: [-e * 0.30, 0.0, 0.95], z: [-e * 0.10, 0.98, 0.0], pinch: 0.03 });
    if (C.k === 'dye') return { ...o, up: 0.9, reach: 0.50, glad: g, left: pin(L, 1), right: pin(R, -1) }; const f = C.k === 'weave' || C.k === 'strip' ? up : C.k === 'split' ? sd : pin; return { ...o, body: C.k === 'weave' ? { ...b, foot: { r: [-0.13, 0.078, 0.24], l: [0.135, 0.078, 0.25] } } : b, glad: g, left: f(L, 1), right: f(R, -1) };
  }
  const lookPt = () => { const C = job(); if (!C || !C.there) return null; const L = V.L, R = V.R; if (C.res) return V.rest > 0 ? Y().me(V.H.x, V.H.y, V.H.z, look) : null; if (C.k === 'split' && C.st.ph !== 'roll') return Y().me(0, 1.0, 1.2, look); if (C.k === 'weave') return Y().me(V.x * 0.7, 0.70, 0.40, look); if (C.k === 'reap') return Y().me(0.16, 0.45, 0.75, look); return Y().me((L.x + R.x) / 2, Math.min(L.y, R.y), (L.z + R.z) / 2 + 0.05, look); };
  void floatText;
  return { start, resume, quit, drop, active, dressUp, fitEnd, fitTick, fitLook, fitting: () => !!fit, fitTime: () => (fit ? fit.t : 99), tick, view, act, down, up, alt, log() {}, pull() {}, aimAt() {}, lookPt, zoom: (k) => { V.zoom = clamp(V.zoom * k, 0.72, 1.45); }, verb: () => { const C = job(); return C && C.res ? '' : CL.clothVerb(get()).main.t; }, hold: () => !!CL.clothVerb(get()).main.hold, icon: () => { const C = job(); return C ? ic(C.st && C.st.ph === 'roll' ? 'yarn' : C.k === 'weave' ? 'shoe' : JOB[C.k].icon) : ''; }, aims: () => false, V };
}
