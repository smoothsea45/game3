// stoke.js — 쇠부리 가마 앞에서 하는 일의 몸짓 (그리기만): 불 지피기·풀무질·숯과 광석 떠 넣기·쇠똥 빼기·쇳덩이 꺼내기
//   일마다 연장 끝이 지나갈 길을 때(초)로 적고, 몸은 두 손이 닿는 만큼 굽히고 낮춘다 (stance.js). 때는 규칙의 SMELT_HAND와 같다
//   fw = { k: 'pump'|'light'|'charge'|'slag'|'pull', t 시작한 뒤 초(없으면 연장을 쥐고 기다림), at() 가마의 자리(home-scene.js의 furnaceAt) }
// 좌표: 사람 틀 미터, 앞 = +z · 왼쪽 = +x · 위 = +y
import * as THREE from 'three';
import { body, mixBody, reachBody, arm } from './stance.js';
import { SMELT_HAND } from './data.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, seg = (t, a, b) => ease((t - a) / (b - a)), fast = (t, a, b) => clamp((t - a) / (b - a), 0, 1) ** 2;
const M4 = new THREE.Matrix4(), U = V(), B = V(), X = V(), H = V(), P = V(), Q = V(), Z = V(), E = V(), S = V(), Qr = new THREE.Quaternion();
/** 자루 방향 u·날 방향 b → 회전 (roll = 자루를 축으로 더 돌린 각) */
function turn(u, b, out, roll = 0) { U.copy(u).normalize(); B.copy(b).addScaledVector(U, -b.dot(U)).normalize(); X.crossVectors(B, U); B.negate(); out.setFromRotationMatrix(M4.makeBasis(X, U, B)); if (roll) out.multiply(Qr.setFromAxisAngle(X.set(0, 1, 0), roll)); return out; }
const FEET = {
  pump: { l: [.17, .10, .14], r: [-.17, -.24, -.42] }, low: { l: [.19, -.26, .52], r: [-.15, .20, -.06] }, lift: { l: [.17, -.20, .40], r: [-.15, .14, -.10] },
  kneel: { l: [.20, .26, .10], r: [-.10, -.36, -.12, .125, 1.12, [-.10, -.30, 1]] }, stand: { l: [.13, .06, .10], r: [-.14, -.04, -.18] },
};
const UP = body({ y: -.02, lean: .04 }), HOLD = body({ y: -.02, lean: .08, twist: -.10 }), DOWN = body({ y: -.09, z: -.05, lean: .40 }), LOW = body({ y: -.10, z: -.04, lean: .40, yaw: .34, twist: .12 }), KNEEL = body({ y: -.43, z: .0, lean: .42, yaw: .10, twist: .16 }), LIFT = body({ y: -.02, z: .02, lean: .10, yaw: .18, twist: .20 }), DRAWN = body({ y: -.03, z: -.05, lean: .20, yaw: .02, twist: -.16 });
const W = body(), T0 = V(), Hn = V();
/** 연장을 끝(tip)에 맞춰 놓는다: 뒷손 쪽 어림 자리(hint)에서 끝으로 뻗고, 자루 길이만큼 물러난 데가 쥐는 자리 */
function toTip(G, tip, hint, len, b, roll = 0) { Z.copy(tip).sub(hint).normalize(); G.g.copy(tip).addScaledVector(Z, -len); turn(Z, b, G.q, roll); return Z; }

/** 그때의 몸과 연장: G(연장 자리)를 채우고 { b 몸, feet, see } 를 돌려준다 */
export function stokePose(A, G) {
  const f = A.fw, on = f.t != null, t = on ? f.t : 0, at = f.at(), mouth = A.local(at.mouth, P), k = f.k, R = { b: W, feet: FEET.stand, see: S.copy(mouth), tool: true }; G.r = .5; G.l = .04; A.stokeT = null; A.turnL = k === 'slag' || k === 'pull';
  if (k === 'pump') {      // 풀무 뒤에 서서 두 손으로 손잡이를 잡고, 팔은 편 채 몸무게로 누른다. 눈은 불길을 본다
    const u = at.press || 0, h = A.local(at.grip, H); R.tool = false; mixBody(UP, DOWN, u, W); reachBody(A, W, Q.set(h.x, h.y + .02, h.z), lerp(.49, .535, u), { lean: [.05, .62], y: [-.16, -.01] }); W.side = .02 * Math.sin(A.time * .9); R.feet = FEET.pump; R.see.set(mouth.x, lerp(1.15, .80, u), mouth.z); return R;
  }
  if (k === 'light') {      // 불붙은 가지를 들고 무릎을 꿇어 아궁이에 넣는다. 불이 옮으면 가지를 밀어 넣는다
    const kn = seg(t, 0, .46) * (1 - seg(t, .90, 1.34)), go = seg(t, .16, .60) * (1 - seg(t, 1.0, 1.34)), poke = Math.sin(clamp((t - .60) / .20, 0, 1) * Math.PI) * .03, s = .62 * fast(t, .82, 1.0); mixBody(UP, KNEEL, kn, W); R.feet = kn > .30 ? FEET.kneel : FEET.stand;
    T0.set(-.13, 1.42, .66).lerp(Q.set(mouth.x, mouth.y + .02, mouth.z + .03 + poke), go); if (go > 0) T0.y += .10 * Math.sin(go * Math.PI); Hn.set(-.26, .98, .32).lerp(Q.set(lerp(-.22, mouth.x, .4), .42, mouth.z - .52), go);
    toTip(G, T0, Hn, .55, E.set(0, -1, .2)); G.g.addScaledVector(Z, s); G.r = -s; G.l = null; A.stokeT = { hide: t > .99, rest: kn }; reachBody(A, W, Q.copy(G.g).addScaledVector(Z, -s), .53, { lean: [.04, .85], y: [-.50, -.01], far: true, arm: 'r' }); return R;
  }
  if (k === 'charge') {      // 삽에 담은 숯과 광석을 가마 아가리 위로 올려 뒤집어 쏟는다
    const rim = A.local(at.rim, H), up = seg(t, 0, .46) * (1 - seg(t, .92, 1.42)), roll = 2.35 * seg(t, .50, .72) * (1 - seg(t, .90, 1.10)); mixBody(HOLD, LIFT, up, W); R.feet = FEET.lift;
    // 담긴 데(자루에서 1.13m)가 지나갈 길: 오른쪽 옆에서 올라와 아가리 위로
    T0.set(-.62, 1.02, .78).lerp(Q.set(rim.x, rim.y + .215, rim.z), up); T0.y += .20 * Math.sin(up * Math.PI); T0.x -= .10 * Math.sin(up * Math.PI); Hn.set(.17, .90, .10).lerp(Q.set(.085, 1.21, .15), up); toTip(G, T0, Hn, 1.13, E.set(0, 1, 0), roll); G.r = lerp(.46, .52, up); G.l = .06;
    const w = 1 - seg(t, .54, .74); if (A.held && A.held.userData.fill) A.held.userData.fill(on ? w : 1); R.see.lerpVectors(E.set(rim.x, rim.y, rim.z), T0, .5); reachBody(A, W, Q.copy(G.g).addScaledVector(Z, G.r), .50, { lean: [.02, .42], y: [-.12, .0], arm: 'r' }); return R;
  }
  if (k === 'slag') {      // 쇠꼬챙이를 두 손으로 찔러 넣고, 지레질해 쇠똥 길을 내고, 뺀다
    const a = seg(t, 0, .24), b = fast(t, .26, .50), c = seg(t, .98, 1.32), pry = Math.sin(clamp((t - .56) / .40, 0, 1) * Math.PI * 2) * (t > .56 && t < .96 ? 1 : 0); mixBody(LOW, LOW, 0, W); R.feet = FEET.low;
    T0.set(mouth.x, mouth.y - .04, mouth.z - .26 - .10 * a + .52 * b - .44 * c); T0.x += .055 * pry; T0.y += .03 * Math.abs(pry); Hn.set(.25, .94 - .05 * b, .07 - .06 * a + .06 * b - .05 * c); Hn.y -= .07 * Math.abs(pry); Hn.x -= .05 * pry; toTip(G, T0, Hn, 1.5, E.set(0, -1, 0)); G.r = .46; G.l = .04;
    if (A.held && A.held.userData.heat) { const q = seg(t, .42, .60) * (1 - .75 * seg(t, 1.0, 1.35)); A.held.userData.heat(0xff5a14, 1.9 * q); } W.lean += .10 * b * (1 - c) - .04 * a * (1 - b); W.z += .05 * b * (1 - c); reachBody(A, W, Q.copy(G.g).addScaledVector(Z, G.r), .53, { lean: [.12, .85], y: [-.26, -.04], arm: 'r' }); return R;
  }
  // 긴 집게로 쇳덩이를 물어 끌어낸다: 몸을 일으키는 힘으로 당긴다. 집게 끝은 쇳덩이가 지나는 길(at.bloom)을 따른다
  const lift = seg(t, .60, 1.40), inn = seg(t, .05, .44), bite = seg(t, .40, .52) * (1 - seg(t, 1.46, 1.60)), off = seg(t, 1.56, SMELT_HAND.pull.T), bl = A.local(at.bloom, H); mixBody(LOW, DRAWN, lift, W); R.feet = FEET.low;
  T0.set(mouth.x, mouth.y + .10, mouth.z - .24).lerp(bl, inn); T0.y += .13 * off; T0.z += .03 * off; Hn.set(.08, .72, .30).lerp(Q.set(.02, 1.04, .18 + .08 * off), lift); toTip(G, T0, Hn, 1.15, E.set(0, -1, 0)); G.r = .20; G.l = .04; if (A.held && A.held.userData.bite) A.held.userData.bite(bite);
  if (on && t > .52 && t < .66) W.lean -= .03 * Math.sin((t - .52) / .14 * Math.PI); R.see.lerpVectors(mouth, bl, inn); reachBody(A, W, Q.copy(G.g).addScaledVector(Z, .12), .51, { lean: [.04, .80], y: [-.30, -.02] }); return R;
}

/** 풀무 손잡이를 두 손으로 덮어 쥔다 (엄지는 안쪽) */
export function pumpHands(A, w, dt) {
  const at = A.fw.at(), g = at.gripQ, ax = X.set(0, 0, 1).applyQuaternion(g), F = A.fit.getWorldQuaternion(Qr), left = Q.set(1, 0, 0).applyQuaternion(F); if (ax.dot(left) < 0) ax.negate(); const K = A.K * A.fit.matrixWorld.getMaxScaleOnAxis(), a = ax.clone();
  for (const s of 'lr') { const e = s === 'l' ? 1 : -1; P.copy(at.grip).addScaledVector(a, e * .095 * K); P.y += .012 * K; arm(A, s, P, Z.copy(a).multiplyScalar(-e), { w, dt, pole: [.75, -.25, -.60], bend: .3 }); A.fingers(s, w); }
}
