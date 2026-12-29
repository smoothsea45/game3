// actor.js — 연장 쥔 몸짓 (그리기만). 연장이 지나갈 길을 먼저 그리고 두 손이 자루를 따라 쥔다(IK).
//   내려치기(pick·axe·adze·hammer·tamp): 맞는 자세에서 자루를 뒤로 젖힌 만큼이 치켜든 자세 → 치는 순간 날이 겨눈 점(target)에 닿는다
//   어깨 메기·등짐·허리 등·톱질·들기·썰매 끌기
// 좌표: 사람 앞 = +z, 왼쪽 = +x, 위 = +y (미터, 키 1.75m 기준 → 키에 맞춰 K배)
import * as THREE from 'three';
import { Person, SCALE, moves } from './people.js';
import { body, mixBody, reachBody, setBody, plant, arm, short } from './stance.js';
import { stokePose, pumpHands } from './stoke.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const M4 = new THREE.Matrix4(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), T6 = V(), T7 = V(), Q1 = Q(), Q2 = Q(), Q3 = Q();
/** 자루 방향 u(+Y)·날 방향 b(-Z) → 회전 */
export function toolQuat(u, b, out = Q()) { T1.copy(u).normalize(); T2.copy(b).addScaledVector(T1, -b.dot(T1)).normalize(); T3.crossVectors(T2, T1); T2.negate(); return out.setFromRotationMatrix(M4.makeBasis(T3, T1, T2)); }
const pose = (g, u, b, r = null, l = null) => ({ g: V(...g), q: toolQuat(V(...u), V(...b)), r, l });
/** 두 자세를 섞는다: 자리는 휜 길(c = 거쳐 가는 점)로. out이 a나 b여도 된다 (방향은 따로 셈한 뒤 옮긴다: 안 그러면 내려치는 내내 연장이 굳어 있다가 맞는 순간 홱 돈다) */
const Qm = Q();
function mix(a, b, t, out, c = null) {
  if (c) { const s = 1 - t; out.g.set(0, 0, 0).addScaledVector(a.g, s * s).addScaledVector(c, 2 * s * t).addScaledVector(b.g, t * t); } else out.g.lerpVectors(a.g, b.g, t);
  Qm.slerpQuaternions(a.q, b.q, t); out.q.copy(Qm); out.r = a.r == null ? b.r : b.r == null ? a.r : lerp(a.r, b.r, t); out.l = a.l == null ? b.l : b.l == null ? a.l : lerp(a.l, b.l, t); return out;
}
const blank = () => ({ g: V(), q: Q(), r: .5, l: .06 });
const put = (a, b) => { a.g.copy(b.g); a.q.copy(b.q); a.r = b.r; a.l = b.l; return a; };

// 내려치는 연장: u·b = 맞는 순간 자루·날 방향, tip = 날끝(자루 따라·날 쪽), at = 겨눈 점이 없을 때 맞는 자리, top = 치켜든 아랫손 자리,
// back = 젖히는 각, slide = 윗손이 자루에서 미끄러지는 자리[치켜듦, 맞음], guard = 준비 자세, clip/tau = 몸놀림(준비·치켜듦·맞음·되돌림의 때)
const STILL = [0, 0, 0, 0], chop = { clip: 'chop', tau: [.50, .94, 1.13, 1.45] };
// 도끼를 들고 서기: 왼손은 자루 끝을 왼 허리께에, 오른손은 머리 가까이를 오른 가슴 앞에
const READY = pose([.13, .94, .30], [-.62, .50, .46], [.20, -.62, .76], .40, .04);
const FELL = (top = {}, hit = {}) => ({ feet: { l: [.19, .17, .16], r: [-.21, -.20, -.52] }, b: [body({ y: -.03, lean: .08, yaw: -.10, twist: -.16 }), body({ x: -.05, y: -.03, z: -.03, lean: .02, yaw: -.36, twist: -.60, ...top }), body({ x: .04, y: -.07, z: .02, lean: .50, yaw: .0, twist: .14, ...hit })], D: .60 });
// 톱질하는 몸: 톱길이 오른 어깨 바로 앞에 오게 반 걸음 왼쪽에 서고(꿇고), 왼손으로 나무를 누른다
const SAW = {
  stand: { feet: { l: [.33, .15, .0], r: [.04, -.27, -.70] }, b: body({ x: .185, y: -.03, z: .02, lean: .30, yaw: -.24, twist: -.22 }), D: .42, y: [-.30, -.02], lean: [.14, .95] },
  kneel: { feet: { l: [.36, .24, .05], r: [.05, -.40, -.10, .125, 1.12, [0, -.30, 1]] }, b: body({ x: .185, y: -.42, z: .02, lean: .30, yaw: -.18, twist: -.22 }), D: .42, y: [-.45, -.40], lean: [.14, .80] },
};
export const WAY = {
  pick: { u: [-.06, .50, .86], b: [0, -.86, .50], tip: [.69, .36], at: [0, .95, 1.02], top: [.03, 1.50, .27], via: [.02, 1.50, .62], back: 2.35, slide: [.50, .17], left: .05, guard: pose([.15, .90, .27], [-.52, .66, .54], [-.2, -.62, .76], .46, .05), twist: [-.30, .16], ...chop, T: .20 },
  // 온몸을 함께 쓰는 연장(rig): feet 발 자리 · b 몸 자세 셋(겨눔·치켜듦·맞음) · D 맞을 때 어깨에서 손까지. 겨눌 때는 자루를 몸 앞에 비스듬히, 머리는 오른쪽에 둔다
  axe: { u: [-.18, .02, .98], b: [.80, -.58, -.16], tip: [.73, .155], at: [0, .66, 1.18], top: [-.33, 1.32, .27], via: [-.26, 1.27, .60], rise: [-.12, 1.14, .50], back: 2.18, slide: [.36, .13], left: .04, lift: .9, guard: READY, rig: FELL({}, { z: -.03, lean: .60, yaw: -.05, twist: .24 }), T: .20 },
  // 세 번이 한 벌: 위에서 비스듬히 → 아래에서 눕혀 → 가운데를 찍어 비튼다 (오른 어깨 너머로 들어 옆으로 돌려 친다)
  axe0: { u: [-.18, .02, .98], b: [.76, -.64, -.20], tip: [.73, .155], at: [0, .72, 1.18], top: [-.33, 1.35, .26], via: [-.26, 1.32, .60], rise: [-.12, 1.16, .50], back: 2.18, slide: [.36, .13], left: .04, lift: .9, guard: READY, rig: FELL({}, { z: -.03, lean: .60, yaw: -.05, twist: .24 }), T: .20 },
  axe1: { u: [-.18, .02, .98], b: [.97, -.20, .06], tip: [.73, .155], at: [0, .62, 1.18], top: [-.33, 1.12, .28], via: [-.27, 1.00, .58], rise: [-.12, 1.04, .48], back: 1.83, slide: [.34, .18], left: .04, lift: .9, guard: READY, rig: FELL({ y: -.05, lean: .10 }, { z: .14, lean: .60, yaw: -.10 }), T: .20 },
  axe2: { u: [-.18, .02, .98], b: [.88, -.44, -.10], tip: [.73, .155], at: [0, .67, 1.18], top: [-.33, 1.40, .24], via: [-.25, 1.34, .62], rise: [-.12, 1.18, .50], back: 2.25, slide: [.32, .13], left: .04, lift: .9, guard: READY, rig: FELL({ x: -.07, lean: -.02, twist: -.70 }, { z: .0, lean: .44, yaw: .16, twist: .03 }), T: .21 },
  // 장작 패기: 머리 위로 곧게 들어, 내려오는 동안 무릎과 허리를 굽힌다 (자루가 땅과 나란할 때 맞는다)
  split: { u: [-.06, .12, .99], b: [0, -.99, .10], tip: [.73, .155], at: [0, .86, 1.30], top: [.02, 1.90, .42], via: [.01, 1.88, .98], rise: [.05, 1.36, .70], back: 1.88, slide: [.14, .13], left: .04, guard: READY, rig: { feet: { l: [.20, .06, .20], r: [-.20, -.10, -.30] }, b: [body({ y: -.03, lean: .08, yaw: -.06, twist: -.12 }), body({ y: -.005, z: .03, lean: -.10 }), body({ y: -.05, z: .085, lean: .42, twist: .30 })], D: .60 }, T: .21 },
  adze: { u: [0, -.42, .91], b: [0, -.91, -.42], tip: [.59, .175], at: [0, .34, .86], top: [.02, 1.10, .44], via: [.01, 1.02, .60], back: 1.45, slide: [.27, .16], left: .05, guard: pose([.08, .84, .34], [-.20, .10, .97], [0, -.98, .10], .27, .05), rig: { feet: { l: [.25, .10, .30], r: [-.25, -.06, -.35] }, b: [body({ y: -.05, lean: .28 }), body({ y: -.04, z: -.03, lean: .20 }), body({ y: -.10, z: -.08, lean: .70 })], D: .47 }, T: .16 },
  hammer: { u: [.42, .02, .90], b: [0, -1, 0], tip: [.335, .08], at: [.02, .82, .56], top: [-.20, 1.30, .22], via: [-.16, 1.24, .40], back: 1.75, slide: [.045, .045], left: null, guard: pose([-.16, .98, .32], [.36, .10, .90], [0, -1, 0], .045, null), twist: [-.16, .10], clip: 'idle', tau: [0, 0, 0, 0], T: .15 },
  tamp: { u: [0, -1, .03], b: [0, .03, 1], tip: [1.29, 0], at: [0, 0, .42], top: [0, 1.62, .38], via: null, back: 0, slide: [.14, .14], left: .42, guard: pose([0, 1.30, .40], [0, -1, .03], [0, 0, 1], .14, .42), twist: [0, 0], clip: 'idle', tau: [0, 0, 0, 0], T: .16, flip: true },
  hoe: { u: [-.05, -.70, .71], b: [0, -.71, -.70], tip: [1.20, .15], at: [0, .04, 1.10], top: [.07, 1.14, .34], via: [.06, 1.14, .47], rise: [.09, 1.06, .38], back: 1.10, slide: [.35, .28], left: .08, turn: true, guard: pose([.10, .98, .345], [-.12, -.50, .86], [0, -.86, -.50], .35, .08), rig: { feet: { l: [.21, .17, .12], r: [-.21, -.18, -.50] }, b: [body({ y: -.03, lean: .24, yaw: -.10, twist: -.08 }), body({ y: -.02, z: -.02, lean: .10, yaw: -.16, twist: -.20 }), body({ y: -.08, z: -.05, lean: .55, yaw: -.02, twist: .04 })], D: .46 }, T: .24 },
  chisel: { u: [.30, .10, .95], b: [0, -1, .1], tip: [.29, .05], at: [.05, 1.02, .52], top: [-.18, 1.30, .28], via: null, back: 1.1, slide: [.04, .04], left: null, guard: pose([-.14, 1.06, .32], [.28, .2, .9], [0, -1, .2], .04, null), twist: [-.06, .04], clip: 'idle', tau: [0, 0, 0, 0], T: .13 },
};
// 가만히 지니는 자세 (가슴에 붙어 다닌다)
const HOLD = {
  shoulder: pose([-.160, 1.150, .335], [-.10, .70, -.70], [0, -.70, -.70], .10, null),
  low: pose([-.200, .995, .292], [-.12, .69, -.715], [0, -.715, -.70], .10, null),      // 머리가 큰 모형이 어깨에 멘 것: 어깨가 낮아 손도 낮고, 자루가 머리 바깥으로 지나간다
  trail: pose([-.30, .84, .02], [.04, .12, .99], [0, -1, .1], .42, null),
};
// 때에 따라 움직이는 쥔 자세: 자루 자리를 정하고, 가슴에 붙는 자세면 true
const LIVE = {
  stir: (a, G) => { const t = a.time * 1.7; G.g.set(-.05 + Math.sin(t) * .060, 1.36, .40 + Math.cos(t) * .050); toolQuat(T4.set(.10 - Math.sin(t) * .10, -.96, .22 - Math.cos(t) * .08), T5.set(0, .2, 1), G.q); G.r = .05; G.l = null; a.add('spine_01', .10, 0, 0); a.add('spine_02', .08, Math.sin(t) * .03, 0); a.add('neck_01', .16, 0, 0); },
  sweep: (a, G) => { const t = Math.sin(a.time * 2.3), k = t * .34; G.g.set(.14 + t * .05, 1.22, .20); toolQuat(T4.set(-.12 + k, -.88, .46), T5.set(1, 0, 0), G.q); G.r = .50; G.l = .10; a.add('spine_01', .08, k * .3, 0); a.add('spine_02', .06, k * .5, 0); a.add('neck_01', .12, 0, 0); },
  staff: (a, G) => { G.g.set(-.30, .015, .20); toolQuat(T4.set(.02, 1, -.03), T5.set(0, 0, 1), G.q); G.r = 1.10; G.l = null; },
  cane: (a, G) => { const w = a.walking || 0, p = a.phase * Math.PI * 2; G.g.set(-.27, .93 + w * .03 * Math.max(0, Math.sin(p)), .17 + w * .13 * Math.cos(p)); toolQuat(T4.set(0, -1, .05 + w * .22 * Math.cos(p)), T5.set(0, 0, 1), G.q); G.r = .0; G.l = null; a.add('spine_01', .09, 0, 0); a.add('neck_01', -.06, 0, 0); },
  cup: (a, G) => { const c = (a.time * .11 + a.t0) % 1, k = ease(c < .72 ? 0 : c < .80 ? (c - .72) / .08 : c < .90 ? 1 : (1 - c) / .10); G.g.set(lerp(-.15, -.02, k), lerp(1.06, 1.475, k), lerp(.31, .20, k)); toolQuat(T4.set(0, 1, lerp(0, -.55, k)), T5.set(0, 0, 1), G.q); G.r = 0; G.l = null; a.add('neck_01', -.10 * k, 0, 0); a.add('head', -.14 * k, 0, 0); return true; },
};
const POLE = { r: V(-.75, -.62, -.22), l: V(.75, -.62, -.10) };
const TUCK = V(-.22, -.92, -.30);   // 어깨에 멜 때는 팔꿈치를 옆구리에 붙인다

export class Actor extends Person {
  constructor(t, gear, o = {}) {
    super(t, o); this.gear = gear; this.K = t.H.h / 1.75; this.kit = new Map(); this.held = null; this.heldK = ''; this.cur = blank(); this.from = blank(); this.goal = blank(); this.mixT = 1; this.gripW = 0; this.mode = 'none'; this.way = null; this.raise = 0; this.raiseTo = 0; this.st = -1; this.aim = null; this.hits = []; this.side = {}; this.wear = []; this.sway = [0, 0, 0, 0];
    const off = (b) => this.off[this.bi[b]]; for (const s of 'lr') { const k = off(`middle_01_${s}`), i = off(`index_01_${s}`), p = off(`pinky_01_${s}`); this.side[s] = V(k.x * .90, k.y * .5 - .031, (i.z + p.z) * .5); }
    this.chestAt = this.rest('spine_03'); this.fist = moves().clips.idle; this.act = (dt) => this.body(dt); this.ik = (dt) => this.hands(dt);
  }
  /** 공통 자세로 섰을 때 뼈 자리 (미터) */
  rest(b) { let i = this.bi[b]; const v = V(); const par = this.t.H.bones; while (i >= 0) { v.add(this.off[i]); i = par[i].p; } return v; }
  /** 손에 쥘 연장. 한 번 만든 모형은 되쓴다 */
  equip(k, lv = 1) {
    const key = k ? k + lv : ''; if (key === this.heldK) return; if (this.held) this.held.visible = false; this.heldK = key; this.heldKind = k; if (!k || k === 'none') { this.held = null; return; }
    if (!this.kit.has(key)) { const g = this.gear.make(k, lv); g.traverse((o) => { if (o.isMesh) { if (this.shadow === false) o.castShadow = false; o.frustumCulled = false; } }); this.fit.add(g); this.kit.set(key, g); } this.held = this.kit.get(key); this.held.visible = true; this.mixT = 1;
  }
  /** 뼈에 매단 물건 (등짐·허리 등·칼집): 공통 자세의 미터 자리로 준다 */
  hang(bone, obj, at, rot = null, swing = null) { const b = this.bones[this.bi[bone]]; const r = this.rest(bone); obj.position.set(at[0] * this.K - r.x, at[1] * this.K - r.y, at[2] * this.K - r.z); if (rot) obj.rotation.set(...rot); b.add(obj); this.wear.push({ obj, swing, a: 0, v: 0, b: 0, w: 0, p: V(), on: false }); obj.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); return obj; }
  /** 일 바꾸기: 'none' | 'shoulder' | 'trail' | 'saw' | 'heave' | 'haul' | WAY 열쇠 */
  setMode(m) { if (m === this.mode) return; put(this.from, this.cur); this.mixT = this.gripW > .3 && (m !== 'none') ? 0 : 1; this.mode = m; this.way = WAY[m] || null; if (!this.way) { this.st = -1; this.raise = this.raiseTo = 0; } }
  /** 내려친다. 맞는 순간까지 걸리는 초를 돌려준다 (at = 장면 좌표, 날끝이 닿을 자리) */
  strike(at = null, onHit = null) {
    const w = this.way; if (!w) { onHit && this.hits.push({ t: .2, f: onHit }); return .2; } if (at) this.aim = (this.aim || V()).copy(at); put(this.from, this.cur); if (this.rb) this.fromB = { ...this.rb }; this.st = 0; this.lead = this.raise < .55 ? .22 * (1 - this.raise / .55) : 0; const T = this.lead + w.T; onHit && this.hits.push({ t: T, f: onHit }); return T;
  }
  get busy() { return this.st >= 0; }

  // ---- 연장이 지나가는 길 ----
  hitPose(out) {
    const w = this.way, u = T4.set(...w.u), b = T5.set(...w.b), at = T6.set(...w.at);
    if (this.aim) { T7.copy(this.aim); this.fit.worldToLocal(T7).multiplyScalar(1 / this.K); const d = Math.hypot(T7.x, T7.z), far = clamp(d, at.z * .72, at.z * 1.18); T7.x *= far / (d || 1); T7.z *= far / (d || 1); T7.y = clamp(T7.y, Math.max(.0, at.y - .35), at.y + (w.lift ? .70 : .45)); at.copy(T7); }
    const q0 = out.q0 ||= Q(), ax = out.ax ||= V(); toolQuat(u, b, q0); out.up = w.lift ? clamp((at.y - w.at[1]) * w.lift, 0, .62) : 0; out.q.copy(q0);
    if (out.up) { ax.set(-u.z, 0, u.x).normalize(); Q1.setFromAxisAngle(ax, out.up); out.q.premultiply(Q1); u.applyQuaternion(Q1); b.applyQuaternion(Q1); }      // 높은 데를 칠 때는 손을 낮게 둔 채 자루를 위로 기울인다: 안 그러면 팔꿈치가 얼굴 옆으로 들린다
    u.normalize(); T7.copy(b).addScaledVector(u, -b.dot(u)).normalize(); out.g.copy(at).addScaledVector(u, -w.tip[0]).addScaledVector(T7, -w.tip[1]); out.r = w.slide[1]; out.l = w.left; return out;
  }
  topPose(hit, out) { const w = this.way; T4.set(0, 1, 0).applyQuaternion(hit.q0); T5.set(0, 0, -1).applyQuaternion(hit.q0); T6.crossVectors(T5, T4).normalize(); out.q.setFromAxisAngle(T6, w.back).multiply(hit.q0); out.g.set(...w.top); out.r = w.slide[0]; out.l = w.left; return out; }
  wayPose(dt, out) {
    const w = this.way, hit = this.hit ||= blank(), top = this.top ||= blank(); this.hitPose(hit); this.topPose(hit, top); this.raise += clamp(this.raiseTo - this.raise, -dt * 3.2, dt * 3.4); const tau = w.tau || STILL, tn = w.twist || STILL; let r = ease(this.raise), tw = tn[0] * r, ti = lerp(tau[0], tau[1], r);
    const up = (k, o) => mix(w.guard, top, k, o, w.rise ? T7.set(...w.rise) : T7.set((w.guard.g.x + top.g.x) / 2 - .03, Math.max(w.guard.g.y, top.g.y) * .92, .36)), ph = this.ph ||= ['up', 0]; ph[0] = 'up';
    if (this.st >= 0) {
      this.st += dt; let t = this.st - this.lead;
      if (t < 0) { const k = ease(this.st / this.lead); r = Math.max(r, .0) + (1 - r) * k * .75; up(r, out); mix(this.from, out, ease(this.st / this.lead * 2.2), out); this.peak = r; ph[2] = ease(this.st / this.lead * 2.2); tw = tn[0] * r; ti = lerp(tau[0], tau[1], r); if (this.st - this.lead + dt >= 0) put(this.from, out); }
      else if (t < w.T) { const s = t / w.T, k = Math.pow(s, 1.75); ph[0] = 'down'; ph[1] = s; T4.set(0, 1, 0).applyQuaternion(hit.q0); T5.set(0, 0, -1).applyQuaternion(hit.q0); T6.crossVectors(T5, T4).normalize(); out.q.setFromAxisAngle(T6, w.back * (1 - k)).multiply(hit.q0); if (hit.up) out.q.premultiply(Q1.setFromAxisAngle(hit.ax, hit.up * k)); const c = w.via ? T7.set(...w.via) : null; mix(top, hit, k, this.tmpP ||= blank(), c); out.g.copy(this.tmpP.g); out.r = lerp(w.slide[0], w.slide[1], ease(s)); out.l = w.left; mix(this.from, out, ease(s * 1.9), out); tw = lerp(tn[0], tn[1], k); ti = lerp(tau[1], tau[2], s); }
      else {
        t -= w.T; this.raise = 0; const stick = .08, pull = .34; put(out, hit); ph[0] = 'back'; ph[1] = 0; const vib = Math.exp(-t * 26) * Math.sin(t * 150) * .03; Q1.setFromAxisAngle(T4.set(1, 0, 0), vib); out.q.premultiply(Q1); tw = tn[1]; ti = tau[2];
        if (t > stick) { const k = ease((t - stick) / pull); ph[1] = k; mix(hit, w.guard, k, out, T7.set((hit.g.x + w.guard.g.x) / 2, Math.max(hit.g.y, w.guard.g.y) + .04, Math.min(hit.g.z, w.guard.g.z) - .02)); tw = lerp(tn[1], 0, k); ti = lerp(tau[2], tau[3], k); if (k >= 1 || (this.raiseTo > 0 && k > .6)) { put(this.from, out); this.mixT = 0; this.st = -1; this.raise = 0; } }
      }
    } else { up(r, out); ph[2] = 1; }
    if (ph[0] === 'up') ph[1] = r; this.tw = tw; this.ti = ti; return out;
  }
  /** 온몸으로 치는 일의 몸: 연장과 같은 때에 겨눔 → 치켜듦 → 맞음을 잇는다. 내려칠 때는 골반이 먼저 돌고 허리가 따르고 연장이 맨 나중이다. 맞는 자세는 두 손이 닿게 허리와 무릎이 맞춘다 */
  rigPose() {
    const w = this.way, R = w.rig, [g, t, h] = R.b, B = this.rb ||= body(), H = this.hitB ||= body(), hit = this.hit, [st, v, bl = 1] = this.ph; Object.assign(H, h); T4.set(0, 1, 0).applyQuaternion(hit.q); reachBody(this, H, T5.copy(hit.g).addScaledVector(T4, (w.slide[1] + (w.left ?? w.slide[1])) / 2), R.D, R.lim);
    if (st === 'up') { mixBody(g, t, v, B); if (this.st >= 0 && this.fromB) mixBody(this.fromB, B, bl, B); }
    else if (st === 'down') { const a = ease(v * 1.35), b = Math.pow(v, 1.15), F = this.fromB || t; for (const k in B) B[k] = lerp(F[k], H[k], k === 'yaw' || k === 'x' || k === 'z' ? a : b); }
    else mixBody(H, g, v, B);
    return B;
  }
  /** 톱질: 톱은 제 길을 따라 곧게 오가고, 몸은 톱자국이 깊어지는 만큼 굽는다. 손잡이는 줄기 앞까지만 간다 */
  sawPose(G) {
    const S = this.sawStand ? SAW.stand : SAW.kneel, q = this.sawAt, s = -Math.cos((this.sawU || 0) * Math.PI * 2), a = q ? this.local(q, T7) : T7.set(0, .40, .72), k = 1 / (this.K * SCALE), top = q ? a.y + (q.top - q.y) * k : a.y, r = q && q.r ? clamp(q.r * k, .04, .34) : .14, go = clamp(.84 - 2 * r, .18, .28), z1 = a.z - r - .075, z = z1 - go * (1 - s) / 2, y = a.y + .070 + .163 * (a.z - z), ym = a.y + .070 + .163 * (a.z - z1 + go / 2), B = this.rb ||= body();
    this.sawQ = { x: a.x, z: a.z, r, top, lie: S === SAW.kneel }; G.g.set(a.x, y, z); toolQuat(T4.set(0, -.161, .987), T5.set(0, -1, -.16), G.q); G.r = -.014; G.l = null; const to = Object.assign(this.hitB ||= body(), S.b); to.x += a.x; reachBody(this, to, T5.set(a.x, ym, z1 - go / 2), S.D, { ...S, arm: 'r' });
    const L = this.sawL ||= V(), th = .50; L.set(a.x + .28, top - r + (r + .006) * Math.cos(th), a.z - (r + .006) * Math.sin(th)); reachBody(this, to, L, .545, { ...S, far: true, arm: 'l' });      // 왼손이 줄기에 닿을 만큼은 다가간다
    to.lean += .045 * s; to.twist += .17 * s; to.yaw += .05 * s; return to;
  }

  // ---- 몸 ----
  /** 바탕 동작을 덮는 자세 */
  overlay(k, t, w = 1) { const c = moves().clips[k]; if (!this.over || this.over.c !== c) this.over = { c, t, w: this.over ? this.over.w * .3 : 0, to: w }; this.over.t = t; this.over.to = w; }
  body(dt) {
    for (const h of this.hits) h.t -= dt; const due = this.hits.filter((h) => h.t <= 0); if (due.length) { this.hits = this.hits.filter((h) => h.t > 0); due.forEach((h) => h.f()); }
    const m = this.mode, w = this.way; this.raiseTo ||= 0; if (this.mixT < 1) this.mixT = Math.min(1, this.mixT + dt / .24); const G = this.goal; let on = true, chest = false, rig = null;
    if (w && w.rig) { this.wayPose(dt, G); rig = this.rigPose(); this.rigAt(dt, rig, w.rig.feet, this.aim ? this.local(this.aim, T7) : T7.set(...w.at)); }
    else if (w) { this.wayPose(dt, G); this.overlay(w.clip, this.ti); if (this.tw) { this.add('spine_01', 0, this.tw * .3, 0); this.add('spine_02', 0, this.tw * .4, 0); this.add('spine_03', 0, this.tw * .3, 0); this.add('head', 0, -this.tw * .7, 0); } if (m === 'tamp') { const k = G.g.y - 1.30; this.add('spine_01', .16 - k * .5, 0, 0); this.add('spine_02', .08 - k * .3, 0, 0); } if (m === 'hammer' || m === 'chisel') { this.add('spine_01', .10, 0, 0); this.add('spine_02', .12, 0, 0); this.add('neck_01', .14, 0, 0); } }
    else if (m === 'shoulder' || m === 'trail') { put(G, HOLD[m === 'shoulder' && this.up ? 'low' : m]); chest = m === 'shoulder'; if (this.over) this.over.to = 0; }
    else if (LIVE[m]) { chest = !!LIVE[m](this, G); if (this.over) this.over.to = 0; }
    else if (m === 'saw') { rig = this.sawPose(G); this.rigAt(dt, rig, (this.sawStand ? SAW.stand : SAW.kneel).feet, T7.set(this.sawQ.x, G.g.y - .05, this.sawQ.z)); }
    else if (m === 'heave') { const p = clamp(this.lift || 0, 0, 1), k = p < .55 ? p / .55 : 1 - (p - .55) / .45 * .42, tr = (this.strain || 0) * .02 * Math.sin(this.time * 47) + (p > .55 ? .008 * Math.sin(this.time * 31) : 0); this.overlay('harvest', lerp(.20, .95, ease(k))); this.add('spine_01', tr, tr * .7, 0); this.add('spine_02', -tr, 0, tr); on = false; }
    else if (m === 'gather') { on = this.kneelBody(dt, G); }
    else if (m === 'stoke') { const R = stokePose(this, G); rig = R.b; on = R.tool; this.rigAt(dt, rig, R.feet, R.see); }      // 쇠부리 가마 앞의 일
    else if (m === 'pump') { const p = clamp(this.lift || 0, 0, 1); this.overlay('harvest', lerp(.12, .42, p)); this.add('spine_01', -.10 + p * .06, 0, 0); this.add('neck_01', -.12, 0, 0); on = false; }
    else { on = false; if (this.over) this.over.to = 0; }
    if (m !== 'gather' && this.sink) this.sink = 0; this.chest = chest; this.gripW = clamp(this.gripW + (on ? dt : -dt) * 6, 0, 1); this.lastOn = on;
    if (!rig && this.rigW > 0) this.rigAt(dt, null); this.rigOn = !!rig;
  }
  /** 온몸 자세를 서서히 덮고 걷는다. B = 갈 자세(없으면 걷어 낸다), feet = 발 자리, see = 눈이 갈 곳 */
  rigAt(dt, B, feet = null, see = null) {
    const W = this.rigW || 0, F = this.rf ||= { l: [0, 0, 0, 0, 0], r: [0, 0, 0, 0, 0] }, C = this.rc ||= body(), E = this.rsee ||= V(); this.rigW = clamp(W + (B ? dt / .26 : -dt / .24), 0, 1);
    if (B) { const k = W > .02 ? 1 - Math.exp(-dt * 22) : 1, kf = W > .02 ? 1 - Math.exp(-dt * 12) : 1, rest = this.rest('foot_l').y / this.K; mixBody(C, B, k, C); E.lerp(see, W > .02 ? 1 - Math.exp(-dt * 12) : 1); for (const s of 'lr') { const f = feet[s], c = F[s]; [f[0], f[1], f[2] || 0, f[3] ?? rest, f[4] || 0].forEach((v, i) => { c[i] = lerp(c[i], v, kf); }); c[5] = f[5] || null; } if (this.over) this.over.to = 0; this.look = null; }
    setBody(this, C, ease(this.rigW), E);
  }
  /** 연장을 놓고 손을 붙인다 (뼈 자리가 정해진 뒤) */
  hands(dt) {
    const G = this.goal, C = this.cur, K = this.K; if (this.rigW > 0) plant(this, this.rf, ease(this.rigW)); this.swingWear(dt); this.armNow = (this.armNow || 0) + 1;
    if (this.mode === 'heave') { const p = clamp(this.lift || 0, 0, 1), h = p < .55 ? 0 : (p - .55) / .45 * .16; for (const s of 'lr') { const e = s === 'l' ? 1 : -1; this.free(s, T4.set(e * .21, .27 + h, .50), T5.set(-e * .5, -.3, .8), T6.set(0, .25, 1), ease(p * 2.4)); } return; }
    if (this.mode === 'stoke' && this.fw.k === 'pump') { this.pumpW = clamp((this.pumpW || 0) + dt * 6, 0, 1); return pumpHands(this, ease(this.pumpW), dt); } this.pumpW = 0;
    if (this.mode === 'pump') { const p = clamp(this.lift || 0, 0, 1); for (const s of 'lr') { const e = s === 'l' ? 1 : -1; this.free(s, T4.set(e * .10, lerp(1.02, .74, p), lerp(.50, .54, p)), T5.set(-e * .8, -.2, .5), T6.set(-e * .1, .5, .8), 1); this.fingers(s, 1); } return; }
    if (this.mode === 'gather') { const g = this.gat || {}; this.gatW = clamp((this.gatW || 0) + dt * 4, 0, 1); const w = ease(this.gatW); if (g.body && g.body.foot) for (const s of 'lr') { const f = g.body.foot[s]; if (!f) continue; const c = (this.footV ||= {})[s] ||= V(f[0], f[1], f[2]); c.lerp(T7.set(f[0], f[1], f[2]), 1 - Math.exp(-dt * 16)); this.legTo(s, this.fit.localToWorld(T7.copy(c).multiplyScalar(K)), w, T6.set(s === 'l' ? .12 : -.12, .55, .8).applyQuaternion(this.fit.getWorldQuaternion(Q1))); } if (g.left) this.reachFor('l', g.left, w, dt); if (g.right) { if (this.held) this.held.visible = false; this.reachFor('r', g.right, w, dt); return; } } else if (this.gatW) { this.gatW = 0; this.gh = null; }
    if (this.mode === 'line') { const t = this.time; for (const s of 'lr') { const e = s === 'l' ? 1 : -1; this.free(s, T4.set(e * (.17 + .03 * Math.sin(t * 1.3)), 1.60 + .03 * Math.sin(t * 1.9 + e), .42), T5.set(-e * .2, .75, .6), T6.set(-e * .8, .3, -.4), 1); this.fingers(s, .55); } return; }
    if (this.gripL > .02) this.fingers('l', this.gripL);
    if (this.mode === 'haul') { this.chestPoint(T4.set(-.13, 1.29, .17), T7); this.free('r', T7, T5.set(.55, .5, .4), T6.set(.2, .9, -.3), 1, true); this.chestPoint(T4.set(-.05, 1.17, .235), T7); this.free('l', T7, T5.set(-.75, .15, .5), T6.set(-.2, .95, 0), 1, true); }
    if (this.mode === 'book' && this.held) { const t = this.time, k = Math.sin(t * 5.2) * .010 * (Math.sin(t * .7) > -.3 ? 1 : 0); this.held.visible = true; this.held.position.set(.045 * K, 1.055 * K, .315 * K); this.held.quaternion.setFromEuler(EU.set(-.95, .0, .04)); this.held.updateMatrixWorld(true); this.free('l', T4.set(.10, 1.055, .335), T5.set(-.75, .15, .6), T6.set(.25, .9, .2), 1); this.free('r', T4.set(-.035 + k * 2.2, 1.17 + k * .4, .335), T5.set(.25, -.35, .9), T6.set(.5, .8, .1), 1); this.fingers('r', .6); return; }
    if (!this.held || this.gripW <= 0) { if (this.held && this.mode === 'none') this.held.visible = false; return; }
    this.held.visible = true;
    // 연장 자리 (장면 좌표가 아니라 사람 틀 미터): 가슴에 붙은 자세는 가슴을 따라간다
    if (this.chest) { const b = this.bones[this.bi.spine_03]; M4.copy(this.fit.matrixWorld).invert().multiply(b.matrixWorld); T4.copy(G.g).multiplyScalar(K).sub(this.chestAt).applyMatrix4(M4); C.g.lerpVectors(this.from.g, T4.multiplyScalar(1 / K), ease(this.mixT)); b.getWorldQuaternion(Q1); this.fit.getWorldQuaternion(Q2).invert().multiply(Q1); Q3.copy(Q2).multiply(G.q); C.q.slerpQuaternions(this.from.q, Q3, ease(this.mixT)); C.r = lerp(this.from.r ?? G.r, G.r, ease(this.mixT)); C.l = G.l; }
    else if (this.mixT < 1) mix(this.from, G, ease(this.mixT), C); else put(C, G);
    if (G.l == null) C.l = null; this.held.position.copy(C.g).multiplyScalar(K); if (this.mode === 'cup' && this.lapUp) this.held.position.y += this.lapUp.r / this.fit.matrixWorld.getMaxScaleOnAxis(); this.held.quaternion.copy(C.q); this.held.updateMatrixWorld(true);
    const w = ease(this.gripW), flip = this.way && this.way.flip; if (this.rigOn) return this.grasp(C, w, dt); this.onShaft('r', C.r, w, flip); if (C.l != null) this.onShaft('l', C.l, w * (this.lastOn ? 1 : 0), flip);
  }
  /** 두 손으로 자루를(톱은 오른손으로 손잡이를) 쥔다: 팔은 stance.js의 arm이 관절을 지키며 놓고, 손이 못 미치면 연장을 그만큼 당겨 온다 */
  grasp(C, w, dt) {
    const H = this.held, saw = this.mode === 'saw', at = (d, out) => H.localToWorld(out.set(0, d, saw ? -.004 : 0)), P = this.gP ||= V(), U = this.gU ||= V(), v = this.gV ||= V(), v2 = this.gX ||= V(); short(this, 'r', at(C.r, P), v); if (C.l != null) { short(this, 'l', at(C.l, P), v2); if (v2.lengthSq() > v.lengthSq()) v.copy(v2); }
    if (v.lengthSq() > 1e-8) { H.position.add(v.applyQuaternion(this.fit.getWorldQuaternion(Q1).invert()).divideScalar(this.fit.matrixWorld.getMaxScaleOnAxis())); H.updateMatrixWorld(true); } H.getWorldQuaternion(Q1); U.set(0, saw ? .26 : 1, saw ? .966 : 0).applyQuaternion(Q1).normalize();
    if (C.l != null) { const turn = this.mode === 'stoke' ? this.turnL : this.way && this.way.turn; arm(this, 'l', at(C.l, P), turn ? v2.copy(U).negate() : U, { w, dt }); this.fingers('l', w); }      // 끝이 아래로 뻗은 긴 연장은 뒷손 엄지가 위로 간다 (빗자루 쥐듯)
    arm(this, 'r', at(C.r, P), U, { w, dt, pole: saw ? [.34, -.55, -.80] : null }); this.fingers('r', w);
    if (this.stokeT && this.mode === 'stoke') { const q = this.stokeT, F = this.fit.getWorldQuaternion(Q2); if (q.hide) H.visible = false; this.bones[this.bi.calf_l].getWorldPosition(P); P.y += .075 * this.K * SCALE; arm(this, 'l', P, null, { w: w * q.rest, dt, hand: { f: v.set(-.25, -.45, .85).applyQuaternion(F), z: v2.set(-.95, .1, -.2).applyQuaternion(F) } }); this.curl('l', .25, w * q.rest); }      // 무릎 꿇은 동안 왼손은 무릎에 얹는다
    if (!saw) return;
    // 왼손은 톱 곁의 줄기를 눌러 잡는다
    const th = .50, F = this.fit.getWorldQuaternion(Q2); P.copy(this.sawL).multiplyScalar(this.K); this.fit.localToWorld(P); arm(this, 'l', P, null, { w, dt, hand: { f: v.set(-.16, Math.sin(th), Math.cos(th)).applyQuaternion(F), z: v2.set(-1, 0, -.1).applyQuaternion(F) } }); this.curl('l', .30, w);
  }
  /** 장면 좌표 → 사람 틀 미터 */
  local(p, out) { return this.fit.worldToLocal(out.set(p.x, p.y, p.z)).multiplyScalar(1 / this.K); }
  /** 무릎 꿇고 하는 일(산나물·호미): 손 닿을 거리만큼 허리를 굽힌다. this.gat = { reach 닿을 거리 m, side 좌우, tip 겨눈 흙, r 치켜든 정도, st 휘두름 { a, b, t }, right·left 손 { p, fist, f, z } } */
  kneelBody(dt, G) {
    if (this.gat && this.gat.body) return this.workBody(dt, G); if (this.sink) this.sink = 0;
    const g = this.gat || {}, k = 1 - Math.exp(-dt * 7), z = g.reach ?? .5; this.leanK = lerp(this.leanK ?? -.35, clamp((z - .66) * 1.25, -.42, .12), k); this.sideK = lerp(this.sideK || 0, clamp((g.side || 0) * 1.1, -.35, .35), k); const a = this.leanK, r = g.r || 0, st = g.st, sw = st ? Math.sin(Math.PI * clamp(st.t / .34, 0, 1)) : 0;
    this.overlay('kneel', 2.0 + .25 * Math.sin(this.time * .6)); this.add('spine_01', a * .9 - r * .10 + sw * .10, this.sideK * .4, 0); this.add('spine_02', a * .8 - r * .10 + sw * .10, this.sideK * .5 - r * .22 + sw * .16, 0); this.upK = lerp(this.upK || 0, g.up || 0, k); this.add('neck_01', -a * .35 + .06 - this.upK * .45, 0, 0); this.add('head', -a * .3 + r * .12 - this.upK * .55, -this.sideK * .3 + r * .15, 0);
    if (g.pose && this.held) { this.toolPose(g.pose, G, dt); return true; } this.tpK = null; if (!g.tip || !this.held) return false; this.homiPose(g, G); G.r = 0; G.l = null; return true;
  }
  /** 앉거나 서서 하는 일(길쌈·바느질): gat.body = { clip 바탕 자세, t 그때, y 높낮이, lean 허리 굽힘, nod 고개, foot: { r, l } 발 자리(사람 틀 m) }. 손은 gather와 같다 */
  workBody(dt, G) {
    const g = this.gat, b = g.body, k = 1 - Math.exp(-dt * (b.k ?? 7)); this.leanK = lerp(this.leanK ?? 0, b.lean || 0, k); this.sideK = lerp(this.sideK || 0, clamp(g.side || 0, -.5, .5), k); this.nodK = lerp(this.nodK || 0, b.nod || 0, k); this.bodyT = this.bodyC === b.clip ? lerp(this.bodyT, b.t || 0, k) : b.t || 0; this.bodyC = b.clip; this.sink = lerp(this.sink || 0, b.y || 0, k); const a = this.leanK, d = this.sideK;
    this.overlay(b.clip, this.bodyT + (b.live ?? .12) * Math.sin(this.time * .7)); this.add('spine_01', a * .40, d * .30, 0); this.add('spine_02', a * .36, d * .36, 0); this.add('spine_03', a * .24, d * .30, 0); this.add('neck_01', -a * .30 + this.nodK * .5, -d * .3, 0); this.add('head', -a * .20 + this.nodK * .5, -d * .3, 0);
    if (g.pose && this.held) { this.toolPose(g.pose, G, dt); return true; } this.tpK = null; return false;
  }
  /** 연장 끝 tip(장면 자리)을 먼저 놓고 손이 따라간다: u 자루가 뻗는 쪽·b 날 쪽(사람 틀), len·bl 쥔 데서 끝까지, k 따라가는 빠르기 */
  toolPose(h, out, dt) {
    const u = T4.set(h.u[0], h.u[1], h.u[2]).normalize().clone(), b = T5.set(h.b[0], h.b[1], h.b[2]); b.addScaledVector(u, -b.dot(u)).normalize(); const b1 = b.clone(), P = this.local(h.tip, V()).addScaledVector(u, -h.len).addScaledVector(b1, -(h.bl || 0)), q = toolQuat(u, b1, Q()), key = this.heldKind; if (!this.tpK || this.tpK !== key) { this.tpK = key; this.tp = { p: P.clone(), q: q.clone() }; }
    const e = 1 - Math.exp(-dt * (h.k ?? 16)); this.tp.p.lerp(P, e); this.tp.q.slerp(q, Math.min(1, e * 1.1)); out.g.copy(this.tp.p); out.q.copy(this.tp.q); out.r = h.r || 0; out.l = h.l ?? null;
  }
  /** 호미: 날 끝(tip)이 흙에 닿는 자세를 먼저 잡고 손이 따라간다 */
  homiPose(g, out) {
    const T = this.tipV ||= V(), H = this.handV ||= V(), st = g.st; this.local(g.tip, T); let al = -.18, up = .085, r = ease(g.r || 0), dig = 0;
    if (st) {
      const A = this.stA ||= V(), B = this.stB ||= V(); this.local(st.a, A); this.local(st.b, B); const t = st.t;
      if (t < .10) { const k = Math.pow(t / .10, 1.5); T.copy(A); r = ease(st.r0) * (1 - k); up = .085 * (1 - k); al = lerp(-.18, -.30, k); }
      else if (t < .31) { const k = ease((t - .10) / .21); T.lerpVectors(A, B, k); r = 0; up = 0; al = lerp(-.30, -.78, k); dig = 1; }
      else { const k = ease((t - .31) / .20); T.lerpVectors(B, T, k * k); r = (g.r || 0) * k; up = .13 * Math.sin(Math.PI * Math.min(1, k * .9)) + .085 * k; al = lerp(-.78, -.18, k); }
    }
    T.y += up; al += r * 1.35; const th = Math.atan2(T.x + .06, Math.max(.2, T.z)), c = Math.cos(al), s = Math.sin(al), sh = Math.sin(th), ch = Math.cos(th), u = T4.set(s ? c * sh : sh, s, c * ch).clone(), b = T5.set(s * sh, -c, s * ch).clone();
    H.copy(T).addScaledVector(u, -.158).addScaledVector(b, -.208); if (r > 0) H.lerp(T6.set(T.x * .5 - .16, .66, .34), r * .82); void dig; toolQuat(u, b, out.q); out.g.copy(H);
  }
  /** 한 손을 장면 자리로 (부드럽게 따라간다) */
  reachFor(s, h, w, dt) {
    const M = this.gh ||= {}, L = h.l ? T6.set(h.l[0], h.l[1], h.l[2]) : this.local(h.p, T6), c = M[s] ||= { p: L.clone(), k: h.fist ?? .5 }; c.p.lerp(L, 1 - Math.exp(-dt * (h.fast ?? 11))); c.k += ((h.fist ?? .5) - c.k) * (1 - Math.exp(-dt * 14)); const e = s === 'l' ? 1 : -1, f = h.f || [-e * .16, -.62, .76], z = h.z || [-e * .82, .34, .42]; const F = T5.set(f[0], f[1], f[2]).normalize().clone(); const P = c.p.clone().addScaledVector(F, -(h.pinch ?? .055)); this.free(s, P, F, new THREE.Vector3(z[0], z[1], z[2]), w); this.fingers(s, c.k * w);
  }
  chestPoint(p, out) { const b = this.bones[this.bi.spine_03]; out.copy(p).multiplyScalar(this.K).sub(this.chestAt).applyMatrix4(b.matrixWorld); return out; }
  /** 자루의 d(미터) 자리를 쥔다 */
  onShaft(s, d, w, flip = false) {
    const fq = this.fit.getWorldQuaternion(Q1), a = this.bones[this.bi[`upperarm_${s}`]], P = T4.set(0, d, 0); this.held.localToWorld(P); const u = T5.set(0, flip ? -1 : 1, 0).applyQuaternion(this.held.quaternion).applyQuaternion(fq); a.getWorldPosition(T6); const F = T6.sub(P).negate().normalize();
    // 손가락 쪽: 팔에서 자루로 오는 방향을 자루에 수직으로, 손목은 조금만 꺾는다
    const pole = T7.copy(s === 'r' && this.chest ? TUCK : POLE[s]).applyQuaternion(fq).normalize(); const e = F.dot(u), f0 = F.addScaledVector(u, -e); if (f0.lengthSq() < .02) f0.copy(pole).negate().addScaledVector(u, pole.dot(u)); f0.normalize(); const al = clamp(Math.asin(clamp(e, -1, 1)) * .55, -.42, .42), z = T1.copy(u).multiplyScalar(Math.cos(al)).addScaledVector(f0, -Math.sin(al)), f = T2.copy(f0).multiplyScalar(Math.cos(al)).addScaledVector(u, Math.sin(al));
    this.place(s, P, z, f, pole, w); this.fingers(s, w);
  }
  /** 빈손을 사람 틀 자리(또는 장면 좌표)에: f 손가락 쪽, z 엄지 쪽 */
  free(s, p, f, z, w, world = false) { const fq = this.fit.getWorldQuaternion(Q1); const P = T7.copy(p); if (!world) { P.multiplyScalar(this.K); this.fit.localToWorld(P); } const F = T2.copy(f).applyQuaternion(fq).normalize(), Zz = T1.copy(z).applyQuaternion(fq); Zz.addScaledVector(F, -Zz.dot(F)).normalize(); T4.copy(P); this.place(s, T4, Zz, F, T6.copy(POLE[s]).applyQuaternion(fq).normalize(), w, .5); }
  place(s, P, z, f, pole, w, curl = 1) {
    const x = T3.copy(f).multiplyScalar(s === 'r' ? -1 : 1); const y = T5.crossVectors(z, x); const q = Q3.setFromRotationMatrix(M4.makeBasis(x, y, z)); const c = this.side[s], S = this.fit.matrixWorld.getMaxScaleOnAxis(); P.addScaledVector(x, -c.x * S).addScaledVector(y, -c.y * S).addScaledVector(z, -c.z * S); this.reach(s, P, w, pole, q);
  }
  /** 손가락을 오므려 자루를 감싼다. 엄지는 검지 위쪽에서 자루를 마주 감는다 */
  fingers(s, w) {
    const e = s === 'r' ? 1 : -1; for (const f of ['index', 'middle', 'ring', 'pinky']) [1.02, 1.28, .62].forEach((a, i) => { const b = this.bones[this.bi[`${f}_0${i + 1}_${s}`]]; if (b) { Q1.setFromAxisAngle(T1.set(0, 0, 1), e * a); b.quaternion.slerp(Q1, w); } });
    [[.73, .09, .03], [-.39, -.58, -.01], [.12, .74, -.39]].forEach((a, i) => { const b = this.bones[this.bi[`thumb_0${i + 1}_${s}`]]; if (b) { EU.set(a[0], -e * a[1], e * a[2] * .8); Q1.setFromEuler(EU); b.quaternion.slerp(Q1, w); } });
  }
  /** 허리에 단 것은 옷자락 위에 얹힌다: 자락이 벌어진 만큼 바깥으로 기운다 (Q2 = 몸 방향, Q3 = 흔들린 방향) */
  onSkirt(x, o) {
    const C = this.skirt.C; if (x.c === undefined) { const [a, b] = o.userData.over; x.c = C.reduce((m, c, i) => (c.n.x * a + c.n.z * b > C[m].n.x * a + C[m].n.z * b ? i : m), 0); x.out = 0; } const c = C[x.c]; if (!c.on) return;
    const N = T2.copy(c.n).applyQuaternion(Q2), D = T3.set(0, -1, 0).applyQuaternion(Q3); let need = 0; for (let j = 1; j < 3 && j < c.x.length; j++) { T4.copy(c.x[j]).sub(c.x[0]); const l = T4.length(); if (l > 1e-5) need = Math.max(need, T4.dot(N) / l); }
    x.out += (Math.max(0, need + .10 - D.dot(N)) - x.out) * .5; if (x.out < .01) return; T4.copy(D).addScaledVector(N, x.out).normalize(); Q3.premultiply(Q1b.setFromUnitVectors(D, T4));
  }
  swingWear(dt) {
    for (const x of this.wear) {
      if (!x.swing) continue; const o = x.obj; o.parent.getWorldQuaternion(Q1); o.getWorldPosition(T1); if (!x.on) { x.p.copy(T1); x.on = true; x.vx = x.vz = 0; } const S = SCALE, ax = (T1.x - x.p.x) / Math.max(dt, .004) / S, az = (T1.z - x.p.z) / Math.max(dt, .004) / S; x.p.copy(T1); const fx = ax - x.vx, fz = az - x.vz; x.vx = ax; x.vz = az;
      const L = x.swing, h = Math.min(dt, .033); x.w += (-9.8 / L * Math.sin(x.b) - fx / L * .25 / Math.max(h, .004) * h * 1.6 - x.w * 2.6) * h; x.v += (-9.8 / L * Math.sin(x.a) - fz / L * .25 / Math.max(h, .004) * h * 1.6 - x.v * 2.6) * h; x.b = clamp(x.b + x.w * h, -.7, .7); x.a = clamp(x.a + x.v * h, -.7, .7);
      this.root.getWorldQuaternion(Q2); EU.set(-x.a, 0, x.b, 'XYZ'); Q3.setFromEuler(EU).multiply(Q2); if (o.userData.over && this.skirt && !this.far) this.onSkirt(x, o); o.quaternion.copy(Q1.invert().multiply(Q3)); o.updateMatrixWorld(true);
    }
  }
}
const EU = new THREE.Euler(), Q1b = new THREE.Quaternion();
