// stance.js — 서거나 무릎을 꿇고 힘쓰는 몸 (그리기만). 녹화된 동작에 기대지 않고 자세 몇 개를 이어 온몸을 만든다
//   발을 딛고 → 골반이 낮아지며 돌고 → 허리가 굽고 비틀리고 → 어깨가 따라가고 → 눈은 날이 닿을 데를 본다
//   팔은 관절이 꺾이는 만큼만 움직인다: 팔꿈치는 머리·몸통을 비켜 돌고(swivel), 손목이 비틀릴 몫은 아래팔과 나눠 진다
// 좌표: 사람 틀 미터(키 1.75m에 맞춘 것), 앞 = +z · 왼쪽 = +x · 위 = +y
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ID = Q(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M4 = new THREE.Matrix4();

// ───────── 몸통
const KEYS = ['x', 'y', 'z', 'yaw', 'lean', 'twist', 'side', 'nod'];
/** 몸 자세: x·y·z 골반이 서 있던 자리에서 옮긴 만큼, yaw 골반 돌림(왼 +), lean 굽힘(앞 +), twist 등 비틂(왼 +), side 옆굽이(왼 +), nod 고개를 더 숙임 */
export const body = (o = {}) => { const b = {}; for (const k of KEYS) b[k] = o[k] || 0; return b; };
export const mixBody = (a, b, t, out) => { for (const k of KEYS) out[k] = lerp(a[k], b[k], t); return out; };
// 뼈마다 나눠 지는 몫: [뼈, 굽힘, 비틂, 옆굽이]
const BEND = [['pelvis', .36, 0, 0], ['spine_01', .24, .28, .30], ['spine_02', .22, .36, .35], ['spine_03', .18, .36, .35]], TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r'];

/** 그 자세에서 가슴이 향한 쪽 q, 두 어깨의 가운데 c, 머리뼈 h (뼈를 건드리지 않고 셈만) */
const Qa = Q(), Pa = V(), Va = V();
export function chestAt(A, B, out = { q: Q(), c: V(), h: V() }) {
  const o = A.off, bi = A.bi, K = A.K; Qa.identity(); Pa.set(o[0].x / K + B.x, o[0].y / K + B.y, o[0].z / K + B.z);
  BEND.forEach(([n, l, t, s], i) => { if (i) Pa.add(Va.copy(o[bi[n]]).divideScalar(K).applyQuaternion(Qa)); E.set(B.lean * l, i ? B.twist * t : B.yaw, -B.side * s); Qa.multiply(Q2.setFromEuler(E)); });
  const cl = o[bi.clavicle_l], ua = o[bi.upperarm_l]; out.q.copy(Qa); out.c.set(0, cl.y + ua.y, cl.z + ua.z).divideScalar(K).applyQuaternion(Qa).add(Pa); out.h.copy(o[bi.neck_01]).add(o[bi.head]).divideScalar(K).applyQuaternion(Qa).add(Pa); return out;
}
const Q2 = Q(), Q3 = Q(), CH = { q: Q(), c: V(), h: V() };
/** 손이 H에 오게 어깨를 데려간다: 멀면 굽히고 낮추고, 가까우면 편다. D = 어깨(arm: 'l'·'r', 없으면 두 어깨 가운데)에서 손까지 두고 싶은 거리, far = 멀 때만 다가간다 */
export function reachBody(A, B, H, D, { lean = [.02, 1.05], y = [-.30, .0], far = false, arm = '' } = {}) {
  for (let i = 0; i < 7; i++) { const c = chestAt(A, B, CH).c; if (arm) c.add(Va.set(arm === 'l' ? .165 : -.165, 0, 0).applyQuaternion(CH.q)); const d = Math.hypot(H.x - c.x, H.y - c.y, H.z - c.z), e = d - D; if (Math.abs(e) < .004 || (far && e < 0)) break; const low = clamp((c.y - H.y) / d, -.2, 1); B.lean = clamp(B.lean + e * lerp(.9, .7, Math.max(0, low)), lean[0], lean[1]); B.y = clamp(B.y - e * .42 * low, y[0], y[1]); } return B;
}
/** 뼈에 옮긴다. see = 눈이 갈 곳(사람 틀 미터) */
export function setBody(A, B, w, see = null) {
  for (const n of TRUNK) A.bones[A.bi[n]].quaternion.slerp(ID, w);
  Pa.set(A.off[0].x + B.x * A.K, A.off[0].y + B.y * A.K, A.off[0].z + B.z * A.K); A.bones[0].position.lerp(Pa, w);
  BEND.forEach(([n, l, t, s], i) => A.add(n, B.lean * l * w, (i ? B.twist * t : B.yaw) * w, -B.side * s * w));
  let yaw = 0, pit = B.nod; if (see) { const C = chestAt(A, B, CH); Va.copy(see).sub(C.h); Va.y -= .10; Va.applyQuaternion(Q2.copy(C.q).invert()).normalize(); yaw = clamp(Math.atan2(Va.x, Va.z), -1.15, 1.15); pit = clamp(Math.atan2(-Va.y, Math.hypot(Va.x, Va.z)) + B.nod, -.75, .72); }
  A.add('neck_01', pit * .40 * w, yaw * .42 * w, 0); A.add('head', pit * .60 * w, yaw * .58 * w, 0);
}

// ───────── 발: feet = { l: [x, z, 발끝 돌림, 발목 높이, 발 기울기(발끝 아래 +)], r: […] }. 무릎은 발끝 쪽으로 굽는다
const Pf = V(), Dk = V(), Qf = Q();
export function plant(A, feet, w) {
  A.fit.getWorldQuaternion(Qf); const K = A.K, rest = A.rest('foot_l').y;
  for (const s of 'lr') {
    const [x, z, yaw = 0, y = null, tip = 0, knee = null] = feet[s]; A.fit.localToWorld(Pf.set(x * K, y == null ? rest : y * K, z * K)); Dk.set(...(knee || [Math.sin(yaw) * .8 + (s === 'l' ? .12 : -.12), .15, Math.cos(yaw)])).normalize().applyQuaternion(Qf); A.legTo(s, Pf, w, Dk);
    const f = A.bones[A.bi[`foot_${s}`]]; f.parent.getWorldQuaternion(Q2).invert(); E.set(tip, yaw, 0); Q3.copy(Q2).multiply(Qf).multiply(QK.setFromEuler(E)); f.quaternion.slerp(Q3, w); f.updateMatrixWorld(true);
  }
}
const QK = Q();

// ───────── 팔
const S0 = V(), P0 = V(), D = V(), Pl = V(), Pp = V(), El = V(), W = V(), W1 = V(), Fh = V(), Zh = V(), Xh = V(), Yh = V(), a1 = V(), f1 = V(), n1 = V(), Hd = V(), Bk = V(), Nk = V(), T1 = V(), T2 = V(), T3 = V(), Tx = V(), T4 = V(), Yr = V(), Qh = Q(), Qu = Q(), Ql = Q(), Qr = Q(), Qc = Q(), Qw = Q(), Qt = Q(), Qi = Q(), R1 = Q(), R2 = Q();
const frame = (a, b, out) => { T1.copy(a).normalize(); T2.copy(b).addScaledVector(T1, -b.dot(T1)).normalize(); T3.crossVectors(T1, T2); return out.setFromRotationMatrix(M4.makeBasis(T1, T2, T3)); };
/** 두 선분 사이의 거리 */
const d1 = V(), d2 = V(), r0 = V(), c1 = V(), c2 = V();
function gap(p, q, a, b) { d1.copy(q).sub(p); d2.copy(b).sub(a); r0.copy(p).sub(a); const A = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r0), c = d1.dot(r0), k = d1.dot(d2), den = A * e - k * k; if (e < 1e-12) return c1.copy(p).addScaledVector(d1, clamp(-c / (A || 1e-12), 0, 1)).distanceTo(a); let s = den > 1e-12 ? clamp((k * f - c * e) / den, 0, 1) : 0, t = (k * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / (A || 1e-12), 0, 1); } else if (t > 1) { t = 1; s = clamp((k - c) / (A || 1e-12), 0, 1); } return c1.copy(p).addScaledVector(d1, s).distanceTo(c2.copy(a).addScaledVector(d2, t)); }
/**
 * 손 놓임: 자루 u(엄지 쪽)를 쥔 손바닥이 P에. 손가락은 아래팔이 오는 쪽에서 자루를 감고, 손목은 자루 쪽으로 조금만 꺾인다
 * 아래팔과 자루가 나란해지면 '오는 쪽'이 없어진다: 비틀지 않은 손(y = 그 손등 쪽)에서 가장 덜 돌아간 쪽으로 감는다. 안 그러면 손이 뒤집혀 팔이 꼬인다
 */
const HAND = .3;
function handOn(from, P, u, sg, c, S, bend, y = null) {
  Fh.copy(P).sub(from).normalize(); const e = Fh.dot(u); Fh.addScaledVector(u, -e); if (y) Fh.addScaledVector(T1.crossVectors(y, u), sg * HAND); if (Fh.lengthSq() < .01) Fh.copy(Pp).negate().addScaledVector(u, Pp.dot(u)); Fh.normalize(); const al = clamp(Math.asin(clamp(e, -1, 1)) * .72, -bend, bend), ca = Math.cos(al), sa = Math.sin(al); Zh.copy(u).multiplyScalar(ca).addScaledVector(Fh, -sa); Fh.multiplyScalar(ca).addScaledVector(u, sa);
  Xh.copy(Fh).multiplyScalar(sg); Yh.crossVectors(Zh, Xh); W.copy(P).addScaledVector(Xh, -c.x * S).addScaledVector(Yh, -c.y * S).addScaledVector(Zh, -c.z * S);
}
/** 아래팔 축을 따라 비틀린 각 (라디안) */
const roll = (q, ax) => { const t = 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w); return t > Math.PI ? t - 2 * Math.PI : t < -Math.PI ? t + 2 * Math.PI : t; };
/** 어깨: 팔을 높이 들면 들리고, 앞으로·건너편으로 뻗으면 따라 나간다 */
function shoulder(A, s, P, w, sg) {
  const b = A.bones, bi = A.bi; b[bi.spine_03].getWorldQuaternion(Qc); b[bi[`upperarm_${s}`]].getWorldPosition(S0); T4.copy(P).sub(S0).normalize().applyQuaternion(Q2.copy(Qc).invert()); const up = clamp((T4.y - .05) / .85, 0, 1), fw = clamp(T4.z * .5 - T4.x * sg * .55, 0, 1); A.add(`clavicle_${s}`, 0, -sg * .30 * fw * w, sg * .34 * up * w); b[bi[`clavicle_${s}`]].updateMatrixWorld(true);
}
/**
 * 한 팔: 손바닥이 P(장면 자리)에서 u(장면 방향, 엄지 쪽) 자루를 쥔다. o = { w 정도, dt, pole 팔꿈치가 갈 쪽(가슴 틀), bend 손목이 자루 쪽으로 꺾이는 한계, hand 손 방향을 그대로 쓸 때 { f 손가락 쪽, z 엄지 쪽 } }
 * 팔꿈치 자리는 어깨–손 축을 돌며 고른다: 손목이 덜 꼬이고, 머리·몸통·다른 팔을 뚫지 않고, 방금 자리에서 덜 튀는 데
 */
export function arm(A, s, P, u, o = {}) {
  const sg = s === 'l' ? 1 : -1, w = o.w ?? 1, dt = o.dt ?? .016, b = A.bones, bi = A.bi, iu = bi[`upperarm_${s}`], il = bi[`lowerarm_${s}`], ih = bi[`hand_${s}`], S = A.fit.matrixWorld.getMaxScaleOnAxis(), m = S * A.K, c = A.side[s], ou = A.off[il], ol = A.off[ih], l1 = ou.length() * S, l2 = ol.length() * S, bend = o.bend ?? .62; if (w <= 0) return;
  P0.copy(P); shoulder(A, s, P0, w, sg); b[iu].getWorldPosition(S0); b[bi.spine_03].getWorldQuaternion(Qc); Qi.copy(Qc).invert();
  // 비켜야 할 것: 머리·몸통·먼저 놓은 팔
  b[bi.head].localToWorld(Hd.set(0, .098 * A.K, .012 * A.K)); b[0].getWorldPosition(Bk); b[bi.neck_01].getWorldPosition(Nk); Nk.lerp(Bk, .12); const arms = A.armSeg ||= { l: [V(), V(), -1], r: [V(), V(), -1] }, other = arms[s === 'l' ? 'r' : 'l'], now = A.armNow || 0;
  // 팔꿈치가 가고 싶은 쪽: 아래로 뻗으면 뒤·바깥, 앞이면 아래·바깥, 위로 들면 바깥·앞
  D.copy(P0).sub(S0).normalize().applyQuaternion(Q2.copy(Qc).invert()); if (o.pole) Pl.set(o.pole[0] * sg, o.pole[1], o.pole[2]); else Pl.set(sg * .62, -.75 * (1 - Math.max(0, D.y)), .50 * Math.max(0, D.y) - .80 * Math.max(0, -D.y)); Pl.normalize().applyQuaternion(Qc);
  const elbow = (ph, tgt, out) => {      // 축을 ph만큼 돈 팔꿈치 자리
    D.copy(tgt).sub(S0); const L = clamp(D.length(), Math.abs(l1 - l2) + .02 * m, (l1 + l2) * .997); D.normalize(); Pp.copy(Pl).addScaledVector(D, -Pl.dot(D)); if (Pp.lengthSq() < .003) Pp.set(0, -1, 0).addScaledVector(D, D.y); Pp.normalize(); T1.crossVectors(D, Pp); Pp.multiplyScalar(Math.cos(ph)).addScaledVector(T1, Math.sin(ph)); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); W1.copy(S0).addScaledVector(D, L); return out.copy(S0).addScaledVector(D, x).addScaledVector(Pp, h);
  };
  const fore = () => { f1.copy(W1).sub(El).normalize(); n1.crossVectors(Pp, D); T4.set(0, -sg, 0); frame(ol, T4, R1).invert(); frame(f1, n1, Ql).multiply(R1); };      // 비틀지 않은 아래팔: 쉬는 뼈의 방향(ou·ol)과 굽는 축(왼 −y, 오른 +y)을 맞춘다
  const lay = (ph) => {      // 그 자리에서 팔 세 토막을 놓아 본다
    if (o.hand) { Fh.copy(o.hand.f).normalize(); Zh.copy(o.hand.z).addScaledVector(Fh, -o.hand.z.dot(Fh)).normalize(); Xh.copy(Fh).multiplyScalar(sg); Yh.crossVectors(Zh, Xh); W.copy(P0).addScaledVector(Xh, -c.x * S).addScaledVector(Yh, -c.y * S).addScaledVector(Zh, -c.z * S); elbow(ph, W, El); }
    else { handOn(S0, P0, u, sg, c, S, bend); for (let i = 0; i < 2; i++) { elbow(ph, W, El); fore(); handOn(El, P0, u, sg, c, S, bend, Yr.set(0, 1, 0).applyQuaternion(Ql)); } elbow(ph, W, El); }
    fore(); a1.copy(El).sub(S0).normalize(); Qh.setFromRotationMatrix(M4.makeBasis(Xh, Yh, Zh)); Qr.copy(Ql).invert().multiply(Qh); Tx.copy(ol).normalize(); return roll(Qr, Tx);
  };
  const cost = (ph) => {
    const t = Math.abs(lay(ph)), be = Math.acos(clamp(T4.copy(Fh).dot(f1), -1, 1)), over = (x, a) => Math.max(0, x - a) ** 2; let k = t * t * .22 + over(t, 1.10) * 7 + be * be * .25 + over(be, .75) * 6 + (1 - Math.cos(ph)) * .55; k += over(-.05 - T4.copy(El).sub(S0).applyQuaternion(Qi).x * sg / m, 0) * 260;      // 팔꿈치는 제 어깨 쪽에 남는다
    T1.copy(S0).lerp(El, .4); const hd = Math.min(gap(T1, El, Hd, Hd), gap(El, W1, Hd, Hd)) / m, bd = gap(T1.copy(S0).lerp(El, .75), El, Bk, Nk) / m, fd = gap(El, W1, Bk, Nk) / m; k += over(.235 - hd, 0) * 320 + over(.215 - bd, 0) * 300 + over(.185 - fd, 0) * 360;
    if (other[2] === now) k += over(.105 - gap(El, W1, other[0], other[1]) / m, 0) * 420; if (A.armPh) k += (ph - A.armPh[s]) ** 2 * .10; return k;
  };
  let best = 0, bk = 1e9; for (let i = -12; i <= 12; i++) { const ph = i * .16, k = cost(ph); if (k < bk) { bk = k; best = ph; } } for (const st of [.08, .04, .02]) for (const d of [-st, st]) { const k = cost(best + d); if (k < bk) { bk = k; best += d; } }
  const ph = A.armPh ||= { l: best, r: best }; ph[s] += (best - ph[s]) * (1 - Math.exp(-dt * (o.k ?? 16)));
  const tw = lay(ph[s]); frame(ou, T4.set(0, -sg, 0), R2).invert(); frame(a1, n1, Qu).multiply(R2); Ql.multiply(Qt.setFromAxisAngle(Tx, tw * .55));      // 비틀림의 반은 아래팔이 진다
  b[iu].parent.getWorldQuaternion(Qw).invert(); b[iu].quaternion.slerp(Qt.copy(Qw).multiply(Qu), w); b[iu].updateMatrixWorld(true); b[iu].getWorldQuaternion(Qw).invert(); b[il].quaternion.slerp(Qt.copy(Qw).multiply(Ql), w); b[il].updateMatrixWorld(true); b[il].getWorldQuaternion(Qw).invert(); b[ih].quaternion.slerp(Qt.copy(Qw).multiply(Qh), w); b[ih].updateMatrixWorld(true);
  arms[s][0].copy(El); arms[s][1].copy(W1); arms[s][2] = now;
}
/** 손이 닿지 않는 만큼(미터) 연장을 어깨 쪽으로 당겨야 하는 벡터 */
export function short(A, s, P, out) {
  const b = A.bones, S = A.fit.matrixWorld.getMaxScaleOnAxis(), m = S * A.K, R = (A.off[A.bi[`lowerarm_${s}`]].length() + A.off[A.bi[`hand_${s}`]].length()) * S * .985 + .092 * m; b[A.bi[`upperarm_${s}`]].getWorldPosition(S0); out.copy(S0).sub(P); const d = out.length(); return out.multiplyScalar(d > R ? (d - R) / d : 0);
}
