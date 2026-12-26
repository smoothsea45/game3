// 의식주 — 한데솥 부엌 3D (그리기만: s.kitchen.on을 읽어 맞춘다). 규칙 cook.mjs, 화면·손맛 cook.js
// 치수는 미터(솥 가운데 땅이 원점, x = 앉은이 왼쪽, z = 앉은이 앞), 장면에는 U배
import * as THREE from 'three';
import { KITCHEN, COOK, DISHES } from './data.mjs';
import { U } from './gather.mjs';
import { flame, sideOf } from './cook.mjs';
import { brush } from './herbs.js';
import { rng, hash } from './world.mjs';
import { RUNE } from './fable.js';

const { Paint } = brush, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const col = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const M4 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), E1 = new THREE.Euler(), T1 = V(), T2 = V(), T3 = V();
/** 아버지가 솥 안쪽에 긁어 놓은 말 (솥에는 룬으로 새겨져 있다: -1은 띄움) */
export const WORD = '물은 손등까지', WRIT = [3, 11, -1, 7, 0, 4, -1, 12, 5, 9, 14];
/** 치수 (m) */
export const POT = { rim: 0.442, water: 0.392, r: 0.198, lid: 0.446, pan: 0.352, panR: 0.150 }, BOARD = { y: 0.262, w: 0.40, d: 0.26 }, GRILL = { y: 0.292, w: 0.36, d: 0.27 };
export const SV = { cut: 1.55, pound: 1.45, grill: 1.0 };      // 도마·석쇠 위 것은 조금 크게 그린다

const IR = { soot: col(0x1a1716), lo: col(0x2e2b2b), mid: col(0x474342), hi: col(0x6f6963), rim: col(0x958b7f) };
const WD = { dk: col(0x6a4426), mid: col(0x9a6c40), lt: col(0xc79a62), pale: col(0xe2bd86), bark: col(0x5d4230), bark2: col(0x86654a) };
const CL = { dk: col(0x57341f), mid: col(0x8a5632), hi: col(0xba7e4c), in: col(0x3a2416), cream: col(0xefe4c8) }, GZ = { teal: col(0x2f7a80), teal2: col(0x58aaa8), blue: col(0x355a92), blue2: col(0x6a94c8), rust: col(0xa8583a), rust2: col(0xd08a5c), gold: col(0xd8a440), gold2: col(0xf4d484), linen: col(0xe6d8b4), linen2: col(0xc4ae80), cork: col(0xb48a58) };
// 등불버섯(주홍 갓·빛나는 주름)·실버리프(은청색)·람피온(흰 뿌리)·용꼬리순(청록)·만드라고라(볕에 탄 살빛)·보리
const FD = { foam: col(0xfff8e8), rice: col(0xf2dca4), rice2: col(0xd2a860), cream: col(0xfbeecb), stem: col(0xfff0cc), brown: col(0xc2481c), brown2: col(0xee8c3a), gill: [1.75, 1.02, 0.36], leaf: col(0x6fb0a4), leaf2: col(0xc2ece0), stalk: col(0xeefaf6), dora: col(0xfdf3e6), dora2: col(0xead2ac), gosa: col(0x2f7060), gosa2: col(0x55a386), gosaRaw: col(0x45b088), herb: col(0x5f9c3c), nut: col(0xa8662c), berry: col(0xc4303c), petal: col(0x8a6ad8), toast: col(0xd49a48), deo: col(0xead2a0), deo2: col(0xc49a5e), gold: col(0xe0a04c), roast: col(0xa9602a), char: col(0x24150d), sauce: col(0xc8700e) };

/** three 도형을 붓에 옮긴다. c = 빛깔 또는 (자리, 법선) → 빛깔 */
function geom(g, q, m, c) {
  if (!q.attributes.normal) q.computeVertexNormals(); const p = q.attributes.position, n = q.attributes.normal, b = g.P.length / 3, I = q.index;
  for (let i = 0; i < p.count; i++) { T1.fromBufferAttribute(p, i); T2.fromBufferAttribute(n, i); const k = typeof c === 'function' ? c(T1, T2) : c; T3.copy(T1).applyMatrix4(m); g.v(T3.x, T3.y, T3.z, k, 0); }
  if (I) for (let i = 0; i < I.count; i++) g.I.push(b + I.getX(i)); else for (let i = 0; i < p.count; i++) g.I.push(b + i); q.dispose(); return g;
}
const mat = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)); return new THREE.Matrix4().compose(V(x, y, z), q, typeof s === 'number' ? V(s, s, s) : V(...s)); };
/** 모를 죽인 널 */
function plank(g, w, h, d, m, c, b = 0.006) { const s = new THREE.Shape(), x = w / 2 - b, y = d / 2 - b, r = 0.012; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); const q = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 }); q.translate(0, 0, b); q.rotateX(-Math.PI / 2); return geom(g, q, m, c); }
/** 옆으로 켠 나뭇결 빛깔 */
const grain = (a, b, f = 60) => (p, n) => { const w = 0.5 + 0.5 * Math.sin(p.z * f + Math.sin(p.x * 9 + p.z * 21) * 1.6); return dim(mixc(a, b, 0.25 + 0.55 * w), n.y > 0.5 ? 1.05 : n.y < -0.5 ? 0.6 : 0.82); };

/** 점을 이어 붙인 공 (면마다 따로 노는 점이 없어 결이 매끄럽다) */
function ball(n) { const q = new THREE.IcosahedronGeometry(1, n), A = q.attributes.position, M = new Map(), P = [], I = []; for (let i = 0; i < A.count; i++) { const k = `${Math.round(A.getX(i) * 1e4)},${Math.round(A.getY(i) * 1e4)},${Math.round(A.getZ(i) * 1e4)}`; let j = M.get(k); if (j === undefined) { j = P.length / 3; M.set(k, j); P.push(A.getX(i), A.getY(i), A.getZ(i)); } I.push(j); } q.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }
/** 칼로 친 듯 모난 돌: 여러 판으로 깎고 모서리는 밝게, 불 쪽(soot = 불 자리)은 그을린다 */
function rock(g, x, z, w, h, d, ry, seed, o = {}) {
  const r = rng(seed * 97 + 13), P = Array.from({ length: 10 }, () => { const y = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(Math.max(0, 1 - y * y)); return [V(Math.cos(a) * q, y, Math.sin(a) * q), 0.74 + r() * 0.24]; }); P.push([V(0, 1, 0), o.top ?? 0.80], [V(0, -1, 0), 0.7]);
  const q = ball(o.n ?? 7), A = q.attributes.position, E = new Float32Array(A.count), base = o.c || col(0x5f584d), hi = o.hi || col(0x928873), lo = o.lo || col(0x38322b), sk = col(0x2a2521);
  for (let i = 0; i < A.count; i++) { T1.fromBufferAttribute(A, i).normalize(); let a = 0, b = 0, sum = 0; for (const [n, k] of P) { const v = Math.max(0, T1.dot(n)) / k; sum += Math.pow(v, 22); if (v > a) { b = a; a = v; } else if (v > b) b = v; } const rr = 1 / Math.pow(Math.max(1e-6, sum), 1 / 22) * (1 + 0.014 * Math.sin(T1.x * 13 + seed) * Math.sin(T1.y * 11) + 0.010 * Math.sin(T1.z * 23 + T1.y * 17)); E[i] = b / Math.max(1e-6, a); A.setXYZ(i, T1.x * rr, T1.y * rr, T1.z * rr); }
  q.computeVertexNormals(); const m = mat(x, h * 0.62, z, 0, ry, 0, [w, h * 0.86, d]), N3 = new THREE.Matrix3().getNormalMatrix(m), n0 = V(), W3 = V(), b0 = g.P.length / 3, N = q.attributes.normal;
  for (let i = 0; i < A.count; i++) { W3.fromBufferAttribute(A, i).applyMatrix4(m); n0.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); const y = Math.max(-0.01, W3.y); let c = mixc(base, hi, clamp(n0.y * 0.55 + 0.10 + 0.55 * ease((E[i] - 0.90) / 0.10), 0, 1)); c = mixc(c, lo, clamp(0.55 - y / h * 0.9 - n0.y * 0.4, 0, 0.75)); const bl = Math.sin(W3.x * 61 + seed) * Math.sin(W3.y * 53 + 1) * Math.sin(W3.z * 57 + 2); c = dim(c, 1 + 0.10 * bl); if (o.moss) c = mixc(c, col(0x6d8a3c), clamp((n0.y - 0.45) * 1.6 + bl * 0.6, 0, 0.75) * o.moss); if (o.soot) { const dx = -W3.x, dz = -W3.z, l = Math.hypot(dx, dz) || 1, f = (n0.x * dx + n0.z * dz) / l; c = mixc(c, sk, clamp((f + 0.15) * 1.15 + 0.25 * Math.sin(W3.y * 40 + W3.x * 30) - 0.1, 0, 0.92) * clamp(0.4 + y / h, 0, 1)); } g.v(W3.x, y, W3.z, c, 0); }
  for (let i = 0; i < q.index.count; i++) g.I.push(b0 + q.index.getX(i)); q.dispose(); return g;
}
// ---- 솥·뚜껑 ----
/** 여덟 갈래 별 문장: at(u, v) = 붙을 자리, R 반지름, 도드라짐 h */
function star(g, at, R, c, h = 0.004) { const b = g.P.length / 3, N = 16, put = (u, v, e, k) => { const p = at(u, v, e); g.v(p.x, p.y, p.z, dim(c, k), 0); }; put(0, 0, h, 1.2); for (let i = 0; i < N; i++) { const a = i / N * TAU, r = i % 4 === 0 ? R : i % 2 === 0 ? R * 0.62 : R * 0.27; put(Math.sin(a) * r, Math.cos(a) * r, i % 2 ? h * 0.7 : h * 0.15, i % 2 ? 0.82 : 1.06); } for (let i = 0; i < N; i++) g.I.push(b, b + 1 + (i + 1) % N, b + 1 + i); return g; }
/** 배부른 무쇠솥: 세 발, 고리 손잡이, 배에 두른 도드라진 띠와 별 */
function potGeo() {
  const g = new Paint(), n = 48, L = [[0.001, 0.138, IR.soot], [0.090, 0.141, IR.soot], [0.156, 0.158, IR.soot], [0.206, 0.192, IR.soot], [0.236, 0.236, mixc(IR.soot, IR.lo, 0.6)], [0.250, 0.282, IR.lo], [0.2535, 0.291, IR.mid], [0.2575, 0.296, IR.hi], [0.2575, 0.305, IR.rim], [0.2530, 0.310, IR.mid], [0.247, 0.336, IR.mid], [0.237, 0.366, IR.mid], [0.221, 0.396, IR.mid], [0.211, 0.414, IR.lo], [0.2095, 0.424, IR.mid], [0.216, 0.433, IR.hi], [0.226, 0.439, IR.rim], [0.2275, 0.446, IR.rim], [0.221, 0.4505, IR.rim], [0.206, 0.4495, IR.rim], [0.197, 0.436, IR.hi], [0.203, 0.404, IR.lo], [0.214, 0.350, IR.lo], [0.212, 0.290, IR.soot], [0.180, 0.215, IR.soot], [0.110, 0.178, IR.soot], [0.001, 0.168, IR.soot]];
  g.lathe(V(), UP, L.map(([r, y, c], j) => [r, y, (h) => dim(c, 1 + 0.10 * Math.sin(h * 3 + j * 0.7) + 0.07 * Math.sin(h * 11 + j * 2.1))]), n);
  for (let i = 0; i < 3; i++) { const h = LEGS[i], c = Math.cos(h), q = Math.sin(h); g.tube([[0.176, 0.200, 0.040], [0.206, 0.140, 0.034], [0.216, 0.080, 0.024], [0.224, 0.030, 0.020], [0.236, 0.004, 0.027], [0.240, 0.0, 0.024]].map(([r, y, w], j) => ({ p: V(c * r, y, q * r), r: w, c: j > 3 ? IR.mid : j > 1 ? IR.lo : IR.soot, cap: IR.lo })), 9); }      // 짐승 발처럼 벌어진 세 발
  for (const s of [0, Math.PI]) { const c = Math.cos(s), q = Math.sin(s); g.tube([{ p: V(c * 0.228, 0.386, q * 0.228), r: 0.017, c: IR.mid }, { p: V(c * 0.256, 0.392, q * 0.256), r: 0.014, c: IR.hi, cap: IR.rim }], 9); geom(g, new THREE.TorusGeometry(0.036, 0.0072, 7, 20), mat(c * 0.262, 0.360, q * 0.262, 0, -s + Math.PI / 2, 0.0), (p) => (p.y > 0.0 ? IR.rim : IR.hi)); }
  for (let i = 0; i < 6; i++) { const h = Math.PI / 2 + i * TAU / 6 + TAU / 12, sl = 0.42; star(g, (u, v, e) => { const y = 0.352 + v * 0.88, r = 0.2475 - (y - 0.336) * sl + e, a = h - u / 0.24; return V(Math.cos(a) * r, y, Math.sin(a) * r); }, 0.026, IR.rim, 0.0045); }
  return g.geo();
}
const LEGS = [Math.PI / 2, Math.PI / 2 + TAU / 3, Math.PI / 2 + TAU * 2 / 3];
/** 뚜껑: 가장자리가 y 0, 손잡이 고리가 위. 뒤집어 세발이에 얹으면 번철이 된다 */
function lidGeo() {
  const g = new Paint(); g.lathe(V(), UP, [[0.001, 0.030, IR.lo], [0.090, 0.024, IR.lo], [0.170, 0.008, IR.lo], [0.208, -0.004, IR.mid], [0.226, -0.002, IR.rim], [0.231, 0.004, IR.rim], [0.227, 0.011, IR.hi], [0.196, 0.021, IR.mid], [0.190, 0.027, IR.hi], [0.182, 0.028, IR.mid], [0.110, 0.049, IR.mid], [0.104, 0.054, IR.hi], [0.096, 0.053, IR.mid], [0.040, 0.061, IR.mid], [0.030, 0.066, IR.hi], [0.018, 0.068, IR.rim], [0.001, 0.069, IR.rim]].map(([r, y, c], j) => [r, y, (h) => dim(c, 1 + 0.08 * Math.sin(h * 4 + j) + 0.05 * Math.sin(h * 13 + j * 3))]), 44);
  { const L = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; L.push({ p: V(Math.cos(a) * 0.044, 0.060 + Math.sin(a) * 0.044, 0), r: 0.0072 + 0.0050 * Math.pow(Math.sin(a), 3), c: i > 2 && i < 10 ? WD.mid : IR.rim }); } g.tube(L, 9); } for (let i = 0; i < 8; i++) { const h = i / 8 * TAU + 0.2; star(g, (u, v, e) => { const r = 0.145 + v, a = h + u / 0.145; return V(Math.cos(a) * r, 0.0385 - (r - 0.145) * 0.29 + e, Math.sin(a) * r); }, 0.018, IR.rim, 0.004); } return g.geo();
}
/** 세발이: 번철(뒤집은 뚜껑)을 얹는 쇠 받침 */
function trivetGeo() { const g = new Paint(); geom(g, new THREE.TorusGeometry(0.188, 0.0085, 8, 40), mat(0, 0.3165, 0, Math.PI / 2, 0, 0), (p, n) => (n.z < 0 ? IR.rim : IR.mid)); for (let i = 0; i < 3; i++) { const h = LEGS[i], c = Math.cos(h), q = Math.sin(h); g.tube([[0.188, 0.316], [0.204, 0.20], [0.226, 0.08], [0.246, 0.016], [0.266, 0.004]].map(([r, y], j) => ({ p: V(c * r, y, q * r), r: j > 3 ? 0.014 : 0.0105, c: j ? IR.lo : IR.hi, cap: IR.mid })), 8); } return g.geo(); }
// ---- 늘 있는 살림: 도마 받침·화로·장독·물동이·멍석·그릇 (한 붓으로) ----
function yardGeo() {
  const g = new Paint(), r = rng(91), B = KITCHEN.board, G = KITCHEN.grill, seat = KITCHEN.seat, ba = Math.atan2(B[0], B[1] + seat), ga = Math.atan2(G[0], G[1] + seat);
  // 색실로 엮은 둥근 깔개
  { const n = 44, mz = -seat - 0.06, K = [col(0xe8d9b4), GZ.teal, col(0xe8d9b4), GZ.rust, GZ.gold, GZ.teal, col(0xe8d9b4), GZ.blue, col(0xe8d9b4), GZ.gold, GZ.rust, col(0xe8d9b4)], tw = (c, i) => (h) => dim(c, 0.86 + 0.20 * Math.abs(Math.sin(h * (15 - i) + i * 1.3))); g.lathe(V(0, 0, mz), UP, [[0.412, 0.002, tw(K[0], 0)], [0.416, 0.010, tw(K[1], 0)], [0.402, 0.019, tw(K[1], 0)], ...[0.372, 0.342, 0.312, 0.280, 0.248, 0.216, 0.184, 0.150, 0.116, 0.082, 0.046].map((q, i) => [q, 0.017 + (i % 2) * 0.004, tw(K[(i + 2) % 12], i + 1)]), [0.001, 0.020, GZ.teal]], n); }
  // 도마 받침(그루터기)과 도마
  { const q = [[0.176, 0, WD.bark], [0.158, 0.03, WD.bark2], [0.150, 0.12, WD.bark], [0.152, 0.205, WD.bark2], [0.142, 0.216, WD.pale]].map(([a, y, c], j) => [a, y, (h) => dim(c, 0.86 + 0.18 * Math.sin(h * 17 + j) + 0.10 * Math.sin(h * 7)), (h) => 1 + 0.05 * Math.sin(h * 3 + 1) + 0.02 * Math.sin(h * 17)]); for (let i = 0; i < 6; i++) q.push([0.128 - i * 0.024, 0.217, i % 2 ? WD.pale : WD.lt]); g.lathe(V(B[0], 0, B[1]), UP, q, 40); }
  plank(g, BOARD.w, 0.046, BOARD.d, mat(B[0], BOARD.y - 0.046, B[1], 0, ba, 0), grain(WD.lt, WD.pale, 74), 0.007);
  // 화로: 별 구멍을 두른 무쇠 화로, 짐승 발 셋
  g.lathe(V(G[0], 0, G[1]), UP, [[0.06, 0.062, IR.soot], [0.120, 0.070, IR.lo], [0.172, 0.104, IR.lo], [0.200, 0.160, IR.mid], [0.206, 0.206, IR.mid], [0.202, 0.232, IR.mid], [0.212, 0.242, IR.hi], [0.217, 0.250, IR.rim], [0.212, 0.258, IR.rim], [0.194, 0.257, IR.hi], [0.186, 0.215, IR.soot], [0.150, 0.196, IR.soot], [0.001, 0.192, IR.soot]].map(([a, y, c], j) => [a, y, (h) => dim(c, 1 + 0.10 * Math.sin(h * 5 + j * 1.7) + 0.05 * Math.sin(h * 13 - j))]), 40);
  for (let i = 0; i < 3; i++) { const h = i * TAU / 3 + 0.5, c = Math.cos(h), q = Math.sin(h); g.tube([[0.140, 0.100, 0.030], [0.172, 0.060, 0.023], [0.180, 0.024, 0.016], [0.194, 0.004, 0.021]].map(([r2, y, w]) => ({ p: V(G[0] + c * r2, y, G[1] + q * r2), r: w, c: IR.lo, cap: IR.mid })), 9); }
  for (let i = 0; i < 7; i++) { const h = i * TAU / 7 + 0.2; star(g, (u, v, e) => { const y = 0.196 + v, a = h - u / 0.205; return V(G[0] + Math.cos(a) * (0.2055 + e), y, G[1] + Math.sin(a) * (0.2055 + e)); }, 0.026, GZ.gold, 0.004); }
  for (const s of [ga + Math.PI / 2, ga - Math.PI / 2]) geom(g, new THREE.TorusGeometry(0.030, 0.0065, 7, 18), mat(G[0] + Math.sin(s) * 0.219, 0.212, G[1] + Math.cos(s) * 0.219, 0, s, 0), IR.rim);
  // 물동이와 놋국자
  { const x = -0.98, z = -0.22; g.lathe(V(x, 0, z), UP, [[0.120, 0, WD.dk], [0.145, 0.02, WD.mid], [0.165, 0.25, WD.lt], [0.170, 0.262, WD.pale], [0.156, 0.262, WD.pale], [0.148, 0.225, WD.dk], [0.142, 0.12, WD.dk]].map(([a, y, c], j) => [a, y, (h) => dim(c, (Math.sin(h * 14) > 0.93 ? 0.55 : 1) * (0.93 + 0.12 * Math.sin(Math.floor(h * 14 / TAU * 2) * 2.7)))]), 56); for (const y of [0.05, 0.20]) g.lathe(V(x, 0, z), UP, [[0.150 + y * 0.085, y, IR.lo], [0.157 + y * 0.085, y + 0.003, IR.hi], [0.158 + y * 0.085, y + 0.022, IR.mid], [0.151 + y * 0.085, y + 0.025, IR.hi]], 36); { const L = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI; L.push({ p: V(x + Math.cos(a) * 0.172, 0.250 + Math.sin(a) * 0.145, z - Math.sin(a) * 0.085), r: 0.0048, c: IR.hi }); } g.tube(L, 6); }
    g.lathe(V(x + 0.03, 0.222, z + 0.02), V(-0.25, 0.95, 0.1).normalize(), [[0.001, -0.040, GZ.rust], [0.036, -0.032, GZ.rust2], [0.052, 0.000, GZ.gold], [0.047, 0.002, GZ.gold2], [0.030, -0.024, GZ.rust2], [0.001, -0.031, GZ.rust]], 18); g.tube([{ p: V(x + 0.07, 0.225, z + 0.02), r: 0.007, c: GZ.rust2 }, { p: V(x + 0.13, 0.272, z + 0.0), r: 0.006, c: GZ.rust2 }, { p: V(x + 0.21, 0.338, z - 0.02), r: 0.009, c: WD.mid, cap: WD.pale }], 7); }
  // 포개 둔 나무 그릇과 코르크 막은 양념 단지 (낮은 나무 상 위)
  { const x = -0.86, z = 0.20; const ry = 0.32, at = (u, v) => [x + u * Math.cos(ry) + v * Math.sin(ry), z - u * Math.sin(ry) + v * Math.cos(ry)]; for (let k = 0; k < 3; k++) { const [px, pz] = at(0, (k - 1) * 0.104); plank(g, 0.44, 0.022, 0.100, mat(px, 0.118, pz, 0, ry, 0), grain(WD.mid, WD.lt, 70), 0.004); } for (const u of [-0.17, 0.17]) { const [px, pz] = at(u, 0); plank(g, 0.030, 0.118, 0.27, mat(px, 0, pz, 0, ry, 0), grain(WD.dk, WD.mid, 50), 0.004); } for (let i = 0; i < 4; i++) g.lathe(V(x - 0.08, 0.140 + i * 0.020, z), UP, [[0.034, 0, CL.cream], [0.036, 0.008, CL.cream], [0.066, 0.034, i % 2 ? GZ.teal : CL.cream], [0.078, 0.052, i % 2 ? CL.cream : GZ.teal], [0.080, 0.056, CL.cream], [0.082, 0.060, GZ.gold], [0.076, 0.059, CL.cream], [0.060, 0.034, dim(CL.cream, 0.8)], [0.001, 0.012, dim(CL.cream, 0.7)]], 26); g.lathe(V(x + 0.11, 0.140, z + 0.01), UP, [[0.038, 0, GZ.blue], [0.054, 0.036, GZ.blue2], [0.050, 0.070, GZ.blue], [0.028, 0.092, GZ.blue2], [0.030, 0.102, GZ.gold], [0.021, 0.104, GZ.cork], [0.022, 0.120, GZ.cork], [0.001, 0.121, dim(GZ.cork, 1.2)]], 20); }
  // 불 둘레에 놓은 돌 (장작이 드나드는 두 옆은 비운다)
  [[18, 0.98], [42, 1.1], [66, 0.92], [89, 1.12], [112, 0.96], [137, 1.08], [161, 1.0], [262, 0.72], [286, 0.66]].forEach(([a, k], i) => { const t = a * Math.PI / 180; rock(g, Math.cos(t) * 0.392, Math.sin(t) * 0.392, 0.078 * k, 0.128 * k, 0.054, -t + Math.PI / 2 + 0.2 * ((i % 3) - 1), 3 + i * 5, { soot: 1, n: 4, top: 0.78, moss: i % 3 === 1 ? 0.7 : 0.2, c: col(0x7d7466), hi: col(0xb4a88e), lo: col(0x4a4238) }); });
  { const q = rng(5); for (let i = 0; i < 9; i++) { const h = q() * TAU, d = 0.50 + q() * 0.14, s = 0.022 + q() * 0.022; if (Math.sin(h) < -0.35) continue; rock(g, Math.cos(h) * d, Math.sin(h) * d, s * 1.25, s * 1.1, s, q() * 6, 20 + i, { n: 2, c: col(0x7d7466), hi: col(0xb4a88e) }); } }
  // 재
  g.lathe(V(), UP, [[0.40, 0.001, col(0xb58d5c)], [0.31, 0.007, col(0x94764f)], [0.25, 0.012, col(0x5f564c)], [0.16, 0.018, col(0x7d766e)], [0.08, 0.020, col(0x4a443f)], [0.001, 0.021, col(0x6a635c)]].map(([a, y, c], j) => [a, y, (h) => dim(c, 0.9 + 0.22 * Math.sin(h * 7 + j * 2) * Math.sin(h * 13 + j)), (h) => 1 + (j < 3 ? 0.08 * Math.sin(h * 3 + 1) + 0.05 * Math.sin(h * 7) : 0)]), 48);
  // 여분 장작
  for (let i = 0; i < 6; i++) { const y = 0.036 + Math.floor(i / 3) * 0.062, z = -0.10 + (i % 3) * 0.072 + (i > 2 ? 0.036 : 0), a = 0.12 * (r() - 0.5), L = 0.42 + r() * 0.06; stick(g, V(-1.30, y, z - 0.42), V(Math.cos(a), 0, Math.sin(a)), L, 0.030 + r() * 0.006, r() * 9); }
  return g.geo();
}
/** 저장 항아리 셋: 물빛 유약이 흘러내린 큰 단지(천을 씌워 끈으로 묶었다)·귀 달린 푸른 단지·꿀단지 */
function jarGeo() {
  const g = new Paint(), glaze = (body, gl, y0, sd) => (y, h, j) => { const drip = y0 + 0.030 * Math.sin(h * 5 + sd) + 0.026 * Math.sin(h * 11 + sd * 2) + 0.018 * Math.sin(h * 17 + sd), t = clamp((y - drip) / 0.018, 0, 1); return dim(mixc(body, gl, t), 1 + 0.06 * Math.sin(h * 9 + j) + (t > 0 && t < 1 ? 0.18 : 0)); };
  const pot = (x, z, k, P, G1, n = 34) => g.lathe(V(x, 0, z), UP, P.map(([a, y], j) => [a * k, y * k, (h) => G1(y, h, j)]), n);
  const cloth = (x, z, r, y, c, c2, sd) => { const fr = (h) => 1 + 0.045 * Math.sin(h * 13 + sd) + 0.030 * Math.sin(h * 7 + sd); g.lathe(V(x, 0, z), UP, [[r * 1.30, y - 0.070, (h) => dim(mixc(c, c2, 0.5 + 0.5 * Math.sin(h * 13 + sd)), 0.94)], [r * 1.14, y - 0.044, c2], [r * 1.02, y - 0.026, c], [r * 1.04, y - 0.018, GZ.rust], [r * 1.03, y - 0.010, GZ.rust], [r * 1.05, y - 0.002, c], [r * 0.98, y + 0.010, c], [r * 0.6, y + 0.018, (h) => dim(c, 1 + 0.05 * Math.sin(h * 4 + sd))], [0.001, y + 0.022, dim(c, 1.04)]].map(([a, b, q], j) => [a, b, q, j < 2 ? fr : undefined]), 40); g.tube([{ p: V(x + r * 1.03, y - 0.012, z), r: 0.0045, c: GZ.rust }, { p: V(x + r * 1.18, y - 0.05, z + 0.02), r: 0.004, c: GZ.rust }, { p: V(x + r * 1.24, y - 0.11, z + 0.03), r: 0.005, c: GZ.rust }], 5); };
  pot(1.36, -0.50, 1, [[0.120, 0], [0.158, 0.03], [0.196, 0.14], [0.206, 0.26], [0.196, 0.36], [0.168, 0.43], [0.156, 0.45], [0.162, 0.468], [0.160, 0.476]], glaze(CL.cream, GZ.teal, 0.24, 1), 38); cloth(1.36, -0.50, 0.162, 0.478, GZ.linen, GZ.linen2, 1);
  pot(1.24, -0.02, 1, [[0.066, 0], [0.090, 0.02], [0.128, 0.09], [0.140, 0.17], [0.124, 0.245], [0.078, 0.292], [0.062, 0.310], [0.060, 0.345], [0.072, 0.356], [0.070, 0.364], [0.048, 0.362]], glaze(CL.cream, GZ.blue, 0.13, 3)); g.lathe(V(1.24, 0, -0.02), UP, [[0.046, 0.356, GZ.cork], [0.050, 0.392, dim(GZ.cork, 1.15)], [0.001, 0.394, dim(GZ.cork, 1.25)]], 16); for (const s of [-1, 1]) { const L = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; L.push({ p: V(1.24 + s * (0.064 + Math.sin(a) * 0.066), 0.336 - (1 - Math.cos(a)) * 0.056, -0.02), r: 0.0135, c: GZ.blue }); } g.tube(L, 8); }
  pot(1.62, -0.12, 1, [[0.096, 0], [0.126, 0.03], [0.150, 0.11], [0.152, 0.20], [0.134, 0.275], [0.118, 0.300], [0.126, 0.316], [0.124, 0.324]], glaze(GZ.rust2, GZ.gold, 0.17, 5)); cloth(1.62, -0.12, 0.126, 0.326, GZ.gold2, GZ.gold, 4);
  star(g, (u, v, e) => { const h = 2.2, a = h - u / 0.2; return V(1.36 + Math.cos(a) * (0.2045 + e), 0.155 + v, -0.50 + Math.sin(a) * (0.2045 + e)); }, 0.046, GZ.gold, 0.004); return g.geo();
}
/** 호두기름 병: 배가 부른 초록 유리병. 어깨에 빛이 맺히고 목에 끈을 감았다 (cork: 마개) */
export function bottleGeo(g, cork = false) {
  const G0 = col(0x1f4a34), G1 = col(0x3f8a58), G2 = col(0x9fd8a0), oil = [0.62, 0.50, 0.12], lit = (c, k = 1) => (h) => { const s = Math.pow(Math.max(0, Math.cos(h - 2.4)), 14) * k, b = Math.pow(Math.max(0, Math.cos(h + 0.9)), 6) * 0.35 * k; return mixc(mixc(c, G2, b), [1, 1, 0.94], s); };
  g.lathe(V(), UP, [[0.028, 0, G0], [0.041, 0.006, lit(mixc(G0, oil, 0.5), 0.3)], [0.047, 0.028, lit(mixc(G1, oil, 0.6))], [0.046, 0.052, lit(mixc(G1, oil, 0.5))], [0.036, 0.074, lit(mixc(G1, oil, 0.25))], [0.019, 0.092, lit(G1, 0.8)], [0.0125, 0.104, lit(G1, 0.6)], [0.0120, 0.124, lit(G1, 0.6)], [0.0165, 0.128, G2], [0.0165, 0.133, G2], [0.0095, 0.133, G0], [0.0085, 0.120, G0], [0.001, 0.118, G0]], 28);
  for (const y of [0.103, 0.1065, 0.110]) g.tube(Array.from({ length: 15 }, (_, i) => { const h = i / 14 * TAU; return { p: V(Math.cos(h) * 0.0140, y + 0.0008 * Math.sin(h * 3), Math.sin(h) * 0.0140), r: 0.0019, c: GZ.linen2 }; }), 5, false);
  if (cork) g.lathe(V(), UP, [[0.0088, 0.126, GZ.cork], [0.0108, 0.150, dim(GZ.cork, 1.15)], [0.0095, 0.153, dim(GZ.cork, 1.3)], [0.001, 0.153, dim(GZ.cork, 1.3)]], 12); return g;
}
/** 장작 한 개비: 쪼갠 나무, 한쪽은 껍질 */
function stick(g, o, d, L, R, sd) { const pts = [], n = 10; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push({ p: o.clone().addScaledVector(d, (t - 0.5) * L).add(V(0, 0.004 * Math.sin(t * 5 + sd), 0)), r: R * (1 + 0.06 * Math.sin(t * 9 + sd)), c: WD.lt, cap: WD.pale, w: 0, shade: (h) => { const b = Math.sin(h + sd); return b > 0.1 ? 0.42 + 0.10 * Math.sin(h * 9 + i) : 0.92 + 0.12 * Math.sin(h * 7 + sd); } }); } g.tube(pts, n); }
const logGeo = () => { const g = new Paint(); stick(g, V(), V(1, 0, 0), 0.40, 0.031, 1.2); return g.geo(); };
/** 탄 끝: 검게 튼 숯, 틈이 붉다 */
function charGeo() { const g = new Paint(), pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push({ p: V((t - 1) * 0.17, 0.003 * Math.sin(t * 7), 0), r: 0.0325 * (t > 0.9 ? 0.72 : 1 - 0.04 * Math.sin(t * 20)), c: [1, 1, 1], cap: [1, 1, 1], w: 0, shade: (h) => clamp(0.15 + 0.85 * Math.abs(Math.sin(h * 3 + Math.floor(t * 5) * 1.3)) - (1 - t) * 0.7, 0, 1) }); } g.tube(pts, 14); return g.geo(); }

// ---- 먹을거리 ----
const outline = (L, H, stem) => (x) => { const u = (x - L / 2) / (L / 2), k = Math.sqrt(Math.max(0, 1 - u * u)), w = L / 2 * k, h = H * Math.pow(k, 0.8), rs = Math.sqrt(Math.max(0, (L * 0.13) ** 2 - (x - L / 2) ** 2)), sl = rs > 0 ? stem : 0, O = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; O.push([-w * Math.cos(a), h * Math.sin(a)]); } O.push([w * 0.80, -H * 0.10 * k], [rs, H * 0.02], [rs, -sl], [-rs, -sl], [-rs, H * 0.02], [-w * 0.80, -H * 0.10 * k]); return O; };
/** 표고의 x = a~b 토막 (L 지름, 갓이 위) */
export function capSeg(g, L, a, b, o, seed = 0) {
  const H = L * 0.40, f = outline(L, H, L * 0.16), N = Math.max(1, Math.ceil((b - a) / (L / 9))), M = 17, b0 = g.P.length / 3, i0 = g.I.length, at = (x, z, y) => o(x, z, y).clone(), skin = (k, x) => (k < 11 ? dim(mixc(FD.brown, FD.brown2, k === 0 || k === 10 ? 0.9 : 0.25 + 0.35 * Math.abs(k - 5) / 5), 0.92 + 0.16 * Math.sin(k * 2.3 + x * 160 + seed)) : FD.gill);
  for (let i = 0; i <= N; i++) { const x = lerp(a, b, i / N), O = f(clamp(x, L * 0.004, L * 0.996)); O.forEach(([z, y], k) => { const p = at(x, z, y); g.v(p.x, p.y, p.z, skin(k, x), 0); }); if (i < N) for (let k = 0; k < M; k++) { const p = b0 + i * M + k, q = b0 + i * M + (k + 1) % M; g.I.push(p, q, p + M, q, q + M, p + M); } }
  for (const [x, s] of [[a, -1], [b, 1]]) { if (x <= 0 || x >= L) continue; const O = f(x), c0 = g.P.length / 3, m = [0, H * 0.30]; for (const [k, c] of [[1, FD.brown2], [0.90, FD.stem]]) O.forEach(([z, y]) => { const p = at(x, lerp(m[0], z, k), lerp(m[1], y, k)); g.v(p.x, p.y, p.z, c, 0); }); const pc = at(x, m[0], m[1]), cc = g.v(pc.x, pc.y, pc.z, FD.cream, 0); for (let k = 0; k < M; k++) { const j = (k + 1) % M, A = c0 + k, B = c0 + j; if (s > 0) g.I.push(A, B, A + M, B, B + M, A + M, cc, A + M, B + M); else g.I.push(A, A + M, B, B, A + M, B + M, cc, B + M, A + M); } }
  const q0 = at(a, 0, 0), qx = at(a + 0.01, 0, 0).sub(q0), qy = at(a, 0, 0.01).sub(q0), qz = at(a, 0.01, 0).sub(q0); if (qx.dot(qy.cross(qz)) < 0) for (let i = i0; i < g.I.length; i += 3) [g.I[i], g.I[i + 1]] = [g.I[i + 1], g.I[i]];
}
/** 취나물 다발의 x = a~b 토막 */
export function leafSeg(g, L, a, b, o, seed = 0) {
  for (let j = 0; j < 8; j++) {
    const r = rng(hash(seed + 3, j)), z0 = (j % 4 - 1.5) * 0.017 + (r() - 0.5) * 0.008, y0 = 0.004 + Math.floor(j / 4) * 0.007 + r() * 0.003, s0 = 0.02 + r() * 0.03, e0 = 0.86 + r() * 0.14, W = 0.017 + r() * 0.007, wav = r() * 6, tone = 0.85 + r() * 0.3, w = (t) => (t < 0.36 ? 0.0022 : W * Math.pow(Math.sin(Math.PI * Math.pow((t - 0.36) / 0.64, 0.62)), 0.8) + 0.0006), xa = Math.max(a, L * s0), xb = Math.min(b, L * e0); if (xb - xa < 0.002) continue;
    const N = Math.max(2, Math.ceil((xb - xa) / 0.012)), S = [-1, -0.5, 0, 0.5, 1], b0 = g.P.length / 3; for (let i = 0; i <= N; i++) { const x = lerp(xa, xb, i / N), t = (x / L - s0) / (e0 - s0), ww = w(clamp(t, 0, 1)); for (const s of S) { const p = o(x, z0 + ww * s + 0.004 * Math.sin(t * 5 + wav), y0 + Math.abs(s) * ww * 0.45 + 0.0025 * Math.sin(t * 17 + s * 2 + wav)); g.v(p.x, p.y, p.z, dim(t < 0.36 ? FD.stalk : s === 0 ? FD.stalk : mixc(FD.leaf, FD.leaf2, 0.25 + 0.4 * Math.abs(s)), tone), 0); } if (i < N) for (let k = 0; k < 4; k++) { const p = b0 + i * 5 + k; g.I.push(p, p + 1, p + 5, p + 1, p + 6, p + 5); } }
  }
}
/** 더덕 반쪽: 자리마다 두께 t[15] (1 = 두들기기 전) */
export function deoSeg(g, P, o, tears = [], tone = 1) {
  const n = 15, K = 10, L = P.L, b0 = g.P.length / 3, T0 = 0.0125;
  for (let i = 0; i <= n + 1; i++) { const u = i / (n + 1), x = (u - 0.5) * L, t = P.t[clamp(Math.round(u * n - 0.5), 0, n - 1)], end = Math.pow(Math.sin(Math.PI * clamp(u * 0.94 + 0.03, 0, 1)), 0.42), torn = tears.reduce((a, q) => a + Math.max(0, 1 - Math.abs(q - x) / 0.008), 0); let hw = lerp(0.0115, 0.0085, u) * Math.pow(1 / t, 0.68) * end * (1 + 0.10 * Math.sin(i * 2.7) * (1 - t)); const th = T0 * t * (0.5 + 0.5 * end);
    for (let k = 0; k < K; k++) { const a = k / K * TAU, c = Math.cos(a), s = Math.sin(a), notch = torn && k === 0 ? 0.15 : 1, z = -Math.sign(c) * Math.pow(Math.abs(c), 0.75) * hw * notch, y = Math.max(0.0004, th * (0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.7))) + 0.0012 * (1 - t) * Math.sin(i * 1.9 + k); const p = o(x, z, y); g.v(p.x, p.y, p.z, dim(s > 0.2 ? mixc(FD.deo, FD.deo2, 0.5 + 0.5 * Math.sin(k * 5 + i * 0.7) * (0.35 + 0.65 * (1 - t))) : FD.deo2, tone * (0.90 + 0.08 * Math.sin(i * 3.1 + k * 2) + (1 - t) * 0.12 * Math.sin(k * 5.3 + Math.sin(i * 0.8) * 1.5))), 0); }
    if (i <= n) for (let k = 0; k < K; k++) { const p = b0 + i * K + k, q = b0 + i * K + (k + 1) % K; g.I.push(p, q, p + K, q, q + K, p + K); } }
  for (const [i, s] of [[0, -1], [n + 1, 1]]) { const p = o((i / (n + 1) - 0.5) * L, 0, T0 * 0.4), c = g.v(p.x, p.y, p.z, FD.deo2, 0), j = b0 + i * K; for (let k = 0; k < K; k++) s < 0 ? g.I.push(c, j + (k + 1) % K, j + k) : g.I.push(c, j + k, j + (k + 1) % K); }
}
/** 익은 빛깔: 0 날것 → 0.8 노릇 → 1.15 짙게 → 1.5 탐 */
const roastC = (c) => (c < 0.8 ? mixc(FD.deo, FD.gold, ease(c / 0.8)) : c < 1.15 ? mixc(FD.gold, FD.roast, (c - 0.8) / 0.35) : mixc(FD.roast, FD.char, clamp((c - 1.15) / 0.4, 0, 1)));
/** 석쇠 위 한 조각: 위·아래 면이 따로 익는다 */
function grillPiece(g, c, top, bot, o, seed) {
  const nx = 13, K = 10, L = 0.090, W = 0.0215, b0 = g.P.length / 3, ct = roastC(top), cb = roastC(bot), sau = mixc(FD.sauce, FD.gold, 0.25), tint = (q, face, u) => { const mark = Math.abs(((u * 4 + 0.5) % 1) - 0.5) < 0.17 ? clamp((face - 0.35) * 0.9, 0, 0.62) : 0; let k = mixc(q, FD.char, mark); return c.o ? mixc(k, sau, 0.42 * c.o * (face > 1.3 ? 0.3 : 1)) : k; };
  for (let i = 0; i <= nx; i++) { const u = i / nx, e = Math.pow(Math.sin(Math.PI * clamp(u * 0.92 + 0.04, 0, 1)), 0.38), w = W * e * (1 + 0.10 * Math.sin(u * 9 + seed)), th = 0.0075 * (0.6 + 0.4 * e), cl = 0.004 * Math.max(top, bot) * Math.sin(u * 4 + seed); for (let k = 0; k < K; k++) { const a = k / K * TAU, s = Math.sin(a), p = T1.set((u - 0.5) * L, th * 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.6) + cl, -Math.cos(a) * w).applyMatrix4(o); g.v(p.x, p.y, p.z, dim(s >= 0 ? tint(ct, top, u) : tint(cb, bot, u), 0.92 + 0.13 * Math.sin(k * 5.2 + Math.sin(i * 0.9 + seed) * 1.4)), 0); } if (i < nx) for (let k = 0; k < K; k++) { const p = b0 + i * K + k, q = b0 + i * K + (k + 1) % K; g.I.push(p, q, p + K, q, q + K, p + K); } }
  for (const [i, s] of [[0, -1], [nx, 1]]) { const p = T1.set((i / nx - 0.5) * L * 1.04, 0, 0).applyMatrix4(o), m = g.v(p.x, p.y, p.z, mixc(ct, cb, 0.5), 0), j = b0 + i * K; for (let k = 0; k < K; k++) s < 0 ? g.I.push(m, j + (k + 1) % K, j + k) : g.I.push(m, j + k, j + (k + 1) % K); }
}
// 국·볶음에 뜨는 낱개들 (제 가운데가 원점)
const BIT = {
  slice: () => { const g = new Paint(); capSeg(g, 0.072, 0.030, 0.038, (x, z, y) => V(y - 0.008, (x - 0.034) * 1, z)); return g.geo(); },      // 옆으로 누운 저민 버섯
  leaf: () => { const g = new Paint(); for (let q = 0; q < 2; q++) { const S = [-1, -0.45, 0, 0.45, 1], N = 6, b0 = g.P.length / 3; for (let i = 0; i <= N; i++) { const t = i / N, w = 0.021 * Math.sin(Math.PI * Math.pow(clamp(t * 0.94 + 0.03, 0, 1), 0.7)) + 0.001, x = (t - 0.5) * 0.082; for (const s of S) g.v(x + q * 0.012, 0.004 * Math.sin(t * 7 + s * 2 + q * 2) - 0.006 * Math.abs(s) + q * 0.005, s * w + 0.010 * Math.sin(t * 4 + q * 3) + q * 0.012, s === 0 ? FD.stalk : mixc(FD.leaf, FD.leaf2, 0.2 + 0.5 * Math.abs(s) + q * 0.15), 0); if (i < N) for (let k = 0; k < 4; k++) { const p = b0 + i * 5 + k; g.I.push(p, p + 1, p + 5, p + 1, p + 6, p + 5); } } } return g.geo(); },
  strip: () => { const g = new Paint(), pts = []; for (let i = 0; i <= 7; i++) { const t = i / 7; pts.push({ p: V((t - 0.5) * 0.105, 0.006 * Math.sin(t * 5), 0.014 * Math.sin(t * 6.2)), r: 0.0052 * Math.pow(Math.sin(Math.PI * clamp(t * 0.86 + 0.09, 0, 1)), 0.5), c: [1, 1, 1], w: 0, shade: (h) => 0.90 + 0.14 * Math.sin(h * 2 + i) }); } g.tube(pts, 6); return g.geo(); },
};
/** 낱개 무리: 도형 하나를 여럿 놓되 한 번에 그린다 (자리·법선을 CPU에서 옮긴다) */
class Flock {
  constructor(geo, n, m) {
    const p = geo.attributes.position, k = p.count, I = geo.index; this.n = n; this.k = k; this.P0 = p.array; this.N0 = geo.attributes.normal.array; this.C0 = geo.attributes.color.array; const g = this.g = new THREE.BufferGeometry(), at = (s) => new THREE.BufferAttribute(new Float32Array(n * k * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', at(3)); g.setAttribute('normal', at(3)); g.setAttribute('color', at(3)); g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(n * k), 1)); const J = []; for (let i = 0; i < n; i++) for (let j = 0; j < I.count; j++) J.push(I.getX(j) + i * k); g.setIndex(J); this.ic = I.count; this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.receiveShadow = true; this.use = 0; geo.dispose();
  }
  set(i, x, y, z, q, s, c) {
    const P = this.g.attributes.position.array, N = this.g.attributes.normal.array, C = this.g.attributes.color.array, { P0, N0, C0, k } = this, e = M4.compose(T1.set(x, y, z), q, T2.set(s, s, s)).elements; let o = i * k * 3;
    for (let j = 0; j < k * 3; j += 3, o += 3) { const a = P0[j], b = P0[j + 1], d = P0[j + 2], u = N0[j], v = N0[j + 1], w = N0[j + 2]; P[o] = e[0] * a + e[4] * b + e[8] * d + e[12]; P[o + 1] = e[1] * a + e[5] * b + e[9] * d + e[13]; P[o + 2] = e[2] * a + e[6] * b + e[10] * d + e[14]; N[o] = e[0] * u + e[4] * v + e[8] * w; N[o + 1] = e[1] * u + e[5] * v + e[9] * w; N[o + 2] = e[2] * u + e[6] * v + e[10] * w; C[o] = C0[j] * c[0]; C[o + 1] = C0[j + 1] * c[1]; C[o + 2] = C0[j + 2] * c[2]; }
  }
  done(n) { this.use = n; this.g.setDrawRange(0, n * this.ic); this.m.visible = n > 0; if (n) for (const a of ['position', 'normal', 'color']) this.g.attributes[a].needsUpdate = true; }
}

/** 손그림 도형 부품: 다른 살림(loomkit.js)도 같은 붓으로 빚는다 */
export const craft = { geom, mat, plank, grain, ball, rock, Flock, FD, GZ, WD, star };

/** C = { kit, nearFade, track, burst, puff, makeFire, flameMesh(), glow, groundY(x, z), MOBILE, time } */
export function createCookScene(C) {
  const { kit, nearFade, track, burst, groundY, MOBILE, time } = C, root = new THREE.Group(); root.visible = false; let cur = -1, K = null;
  const food = () => kit.herbMat(), mesh = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; return o; }, swap = (o, g) => { o.geometry.dispose(); o.geometry = g; };
  // 무쇠: 불이 닿는 밑이 달아오른다. uRust = 덮인 녹(1 → 0 문지르는 대로 얼룩얼룩 벗겨진다), uOil = 먹인 기름(검게 윤이 난다)
  const RUST = `varying float vHy; varying vec3 vPl; uniform float uHot, uRust, uOil; float ih(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float inz(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(ih(i), ih(i + vec3(1.0, 0.0, 0.0)), f.x), mix(ih(i + vec3(0.0, 1.0, 0.0)), ih(i + vec3(1.0, 1.0, 0.0)), f.x), f.y), mix(mix(ih(i + vec3(0.0, 0.0, 1.0)), ih(i + vec3(1.0, 0.0, 1.0)), f.x), mix(ih(i + vec3(0.0, 1.0, 1.0)), ih(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`;
  const RUSTC = 'float n1 = inz(vPl * 23.0 + 4.0), n2 = inz(vPl * 64.0 + 9.0), rn = 0.62 * n1 + 0.38 * n2, rk = smoothstep(1.02 - 1.10 * uRust, 1.14 - 1.10 * uRust, rn + 0.02), ro = smoothstep(1.02 - 1.15 * uOil, 1.22 - 1.15 * uOil, 0.5 * n1 + 0.5 * inz(vPl * 11.0)); rk *= step(0.001, uRust); diffuseColor.rgb = mix(diffuseColor.rgb * 1.45 + vec3(0.030, 0.029, 0.028), diffuseColor.rgb * 0.46, ro); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.135, 0.046, 0.018), vec3(0.36, 0.135, 0.045), clamp(0.55 * n2 + 0.65 * inz(vPl * 38.0) - 0.05, 0.0, 1.0)), rk);';
  // 밑불의 빛은 솥 안쪽과 위를 보는 면에는 닿지 않는다 (밤에는 조금 남긴다: inU)
  const inU = { value: 0.15 }, LFB = THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= mix(1.0, uIn, vIn);');
  const hotU = { value: 0 }, coolU = { value: 0 }, rustU = { value: 0 }, oilU = { value: 1 }, ironOf = (u) => nearFade(track((() => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.30, roughness: 0.44, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { sh.uniforms.uHot = u; sh.uniforms.uRust = rustU; sh.uniforms.uOil = oilU; sh.uniforms.uIn = inU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHy; varying vec3 vPl; varying float vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPl = position; vHy = (modelMatrix * vec4(position, 1.0)).y; vIn = max(smoothstep(-0.05, 0.40, (modelMatrix * vec4(objectNormal, 0.0)).y / 0.62), step(dot(objectNormal.xz, position.xz), -0.0001) * step(length(position.xz), 0.222));'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIn; uniform float uIn;\n' + RUST).replace('#include <lights_fragment_begin>', LFB).replace('#include <color_fragment>', '#include <color_fragment>\n' + RUSTC).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.66, 0.25, ro), 0.97, rk);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - 0.85 * rk;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.30, 0.055) * uHot * (1.0 - smoothstep(0.085, 0.185, vHy)) * (1.0 - 0.88 * vIn);'); }; m.customProgramCacheKey = () => 'potiron'; return m; })(), 1.3)), iron = ironOf(hotU), ironC = ironOf(coolU);
  const wet = nearFade(track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0, side: THREE.DoubleSide }), 0.8));
  // 숯 끝: 정점 빛깔 = 벌건 틈
  const embU = { value: 0 }, emb = (() => { const m = new THREE.MeshStandardMaterial({ color: 0x1a1310, roughness: 0.95, vertexColors: true }); m.onBeforeCompile = (sh) => { sh.uniforms.uT = time; sh.uniforms.uE = embU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp = (modelMatrix * vec4(position, 1.0)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp; uniform float uT, uE;').replace('#include <color_fragment>', 'float eK = 1.0 - vColor.r; diffuseColor.rgb *= 0.55 + 0.6 * vColor.r;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.26, 0.04) * uE * eK * eK * (1.6 + 0.7 * sin(uT * 3.1 + vEp.x * 60.0) * sin(uT * 2.3 + vEp.z * 47.0));'); }; m.customProgramCacheKey = () => 'potember'; return nearFade(m); })();
  // 국물·밥: 끓는 결·거품·탁함·밥알을 셰이더로
  const LU = { uT: time, uB: { value: 0 }, uCo: { value: new THREE.Color(0x7c9a96) }, uDe: { value: new THREE.Color(0x22292b) }, uCl: { value: 0 }, uFo: { value: 0 }, uFc: { value: new THREE.Color(0xf2ead8) }, uG: { value: 0 }, uR: { value: POT.r }, uSt: { value: 0 } };
  const LIQ = `varying vec2 vL; uniform float uT, uB, uCl, uFo, uG, uR, uSt; uniform vec3 uCo, uDe, uFc;
    float lh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float ln(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(lh(i), lh(i + vec2(1.0, 0.0)), f.x), mix(lh(i + vec2(0.0, 1.0)), lh(i + vec2(1.0, 1.0)), f.x), f.y); }
    vec3 lbub(vec2 p, float s, float den, float sp) { vec2 q = p * s, i0 = floor(q), a = vec2(0.0); float ring = 0.0, dome = 0.0, lit = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = i0 + vec2(float(x), float(y)); float h0 = lh(i + 7.0), k = uT * sp * (0.7 + 0.6 * h0) + h0 * 9.0, n = floor(k), t = k - n; if (lh(i + n * 1.7 + 3.0) > den) continue; vec2 o = i + 0.5 + (vec2(lh(i + n + 1.0), lh(i + n * 2.0 + 5.0)) - 0.5) * 0.8; float r = 0.46 * sqrt(t) * (0.55 + 0.45 * h0), d = length(q - o); ring = max(ring, (1.0 - smoothstep(0.0, 0.10, abs(d - r))) * (1.0 - t * t)); float in1 = 1.0 - smoothstep(r - 0.05, r + 0.02, d); dome = max(dome, in1 * (1.0 - t)); lit = max(lit, (1.0 - smoothstep(0.0, r * 0.34 + 0.01, length(q - o - vec2(-0.35, -0.40) * r))) * in1 * (1.0 - t)); } return vec3(ring, dome, lit); }`;
  const liq = nearFade(track((() => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0 }); m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, LU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vL; uniform float uT, uB, uG, uR; float vh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }').replace('#include <begin_vertex>', `#include <begin_vertex>
        vL = position.xz; { float ed = 1.0 - smoothstep(0.72, 1.0, length(vL) / uR), h = 0.0; for (int i = 0; i < 4; i++) { float fi = float(i), k = uT * (1.5 + 0.35 * fi) + fi * 0.37, n = floor(k), t = k - n; vec2 c = (vec2(vh(n + fi * 17.0), vh(n * 1.3 + fi * 31.0)) - 0.5) * uR * 1.25; float d = length(vL - c); h += exp(-d * d / 0.0011) * sin(3.14159 * t) * 0.013; } transformed.y += (h * clamp(uB - 0.25, 0.0, 1.2) + 0.0022 * min(uB, 1.0) * sin(vL.x * 70.0 + uT * 9.0) * sin(vL.y * 64.0 - uT * 8.0)) * ed * (1.0 - uG);
          transformed.y += uG * (0.010 * sin(vL.x * 37.0 + 1.0) * sin(vL.y * 31.0 + 2.0) + 0.006 * sin(vL.x * 71.0 - vL.y * 53.0) + 0.012 * ed); }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LIQ).replace('#include <color_fragment>', `
        vec2 p = vL; float rr = length(p) / uR, bk = clamp(uB, 0.0, 1.5), sw = atan(p.y, p.x) + uT * 0.10 * (0.4 + uSt * 5.0);
        vec3 lc = mix(uDe, uCo, clamp(uCl + 0.18 * (ln(p * 30.0 + uT * 0.15) - 0.5) * (1.0 - uCl) + 0.16 * rr, 0.0, 1.0));
        vec3 b1 = lbub(p, 21.0, 0.16 + 0.62 * clamp(bk * 1.5, 0.0, 1.0), 1.35) * smoothstep(0.03, 0.12, bk), b2 = lbub(p + 0.37, 46.0, 0.10 + 0.66 * clamp(bk * 1.3, 0.0, 1.0), 1.9) * smoothstep(0.02, 0.10, bk);
        lc = mix(lc, lc * 1.22 + 0.030, max(b1.y, b2.y * 0.8)); lc = mix(lc, mix(lc, uFc, 0.75), max(b1.x, b2.x * 0.75) * 0.85); lc += (b1.z + b2.z * 0.6) * 0.55;
        float fn = ln(vec2(sw * 7.0, rr * 9.0)) * 0.45 + ln(p * 60.0 + vec2(uT * 0.5, -uT * 0.4)) * 0.35 + ln(p * 130.0) * 0.20, ff = smoothstep(1.06 - uFo, 1.20 - uFo, rr * 0.62 + fn * 0.62); lc = mix(lc, uFc * (0.86 + 0.22 * fn), ff * 0.95);
        float gk = 0.0; if (uG > 0.001) { vec3 gc = vec3(0.60, 0.52, 0.40); for (int l = 0; l < 2; l++) { vec2 q = p * 66.0 + float(l) * 13.7, i0 = floor(q); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = i0 + vec2(float(x), float(y)); float a = lh(i + 11.0) * 6.283; vec2 o = i + 0.5 + (vec2(lh(i + 2.0), lh(i + 5.0)) - 0.5) * 0.7, d = q - o; d = vec2(d.x * cos(a) + d.y * sin(a), (d.y * cos(a) - d.x * sin(a)) * 2.05); float e = length(d); if (e < 0.80) { float s = 1.0 - e / 0.80; gc = mix(vec3(0.80, 0.72, 0.58), vec3(1.0, 0.985, 0.94), smoothstep(0.02, 0.42, s)) * (l == 0 ? 0.90 : 1.0); } } } gk = uG; lc = mix(lc, gc, uG); }
        diffuseColor.rgb = lc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, 0.62, ff), 0.80, gk);')
        .replace('#include <normal_fragment_maps>', `{ float a = min(uB, 1.1) * (1.0 - uG); vec2 g = vec2(cos(p.x * 92.0 + uT * 7.0) * sin(p.y * 71.0 - uT * 6.0), sin(p.x * 77.0 - uT * 5.0) * cos(p.y * 96.0 + uT * 8.0)) * 0.42 * a + vec2(cos(p.x * 27.0 + uT * 1.4 + p.y * 9.0), cos(p.y * 24.0 - uT * 1.2 + p.x * 7.0)) * 0.045 * (1.0 - uG); normal = normalize(normal + (viewMatrix * vec4(-g.x, 0.0, -g.y, 0.0)).xyz); }`);
    }; m.customProgramCacheKey = () => 'potliquid'; return m;
  })(), 1.15));
  const disc = (() => { const P = [0, 0, 0], N = [0, 1, 0], I = [], n = 40, m = 13; for (let j = 1; j <= m; j++) for (let i = 0; i < n; i++) { const h = i / n * TAU, r = POT.r * j / m; P.push(Math.cos(h) * r, 0, Math.sin(h) * r); N.push(0, 1, 0); } for (let i = 0; i < n; i++) { const k = (i + 1) % n; I.push(0, 1 + k, 1 + i); for (let j = 0; j < m - 1; j++) { const a = 1 + j * n; I.push(a + i, a + k, a + n + i, a + k, a + n + k, a + n + i); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; })();

  // ---- 붙박이 (집·돌과 함께 마을에 놓인다) ----
  /** 마을을 지을 때 부른다: 받침돌·살림. 솥은 움직이므로 root에 */
  function station(at) {
    const g = new THREE.Group(); g.position.set(at.x, 0, at.z); g.rotation.y = at.ry; const q = new THREE.Group(); q.scale.setScalar(U); g.add(q);
    q.add(mesh(yardGeo(), food()), mesh(jarGeo(), wet)); { const w = mesh(disc, liqTub('pail'), false); w.castShadow = false; w.scale.set(0.74, 1, 0.74); w.position.set(-0.98, 0.215, -0.22); w.userData.live = true; w.userData.still = true; q.add(w); } return g;
  }

  // ---- 움직이는 것 ----
  const O = {}; let built = false, warmed = false;     // warmed: 숨은 것(불꽃·국물·거품)의 셰이더를 처음 다가갔을 때 미리 만든다
  const steam = [], SN = MOBILE ? 12 : 18; let puffT = 0, leakT = 0;
  // 불꽃: 솥(지짐판)이 차지한 자리에서는 그리지 않는다 (빈 솥 바닥을 뚫고 올라와 보이지 않게)
  const INPOT = '{ float q = clamp((vFq.y - uK.x) / uK.y, 0.0, 1.0); if (q > 0.0 && vFq.y < 0.47 && length(vFq.xz) < 0.250 * pow(q, 0.40)) discard; }';
  const potU = { uO: { value: new THREE.Vector4(0, 0, 0, 1) }, uK: { value: new THREE.Vector2(0.138, 0.140) } }; let flm = null;
  function flameAt() { const f = C.flameMesh(); if (!flm) { flm = f.material.clone(); Object.assign(flm.uniforms, potU); flm.uniforms.uT = f.material.uniforms.uT; flm.vertexShader = flm.vertexShader.replace('varying float vP;', 'varying float vP; varying vec3 vFq; uniform vec4 uO;').replace('gl_Position =', 'vFq = (w - uO.xyz) / uO.w; gl_Position ='); flm.fragmentShader = flm.fragmentShader.replace('varying float vP;', 'varying float vP; varying vec3 vFq; uniform vec2 uK;').replace('void main() {', 'void main() { ' + INPOT + ' if (uK.y > 0.1 && vFq.y > 0.300 && vFq.y < 0.47 && length(vFq.xz) < 0.262) discard;'); } f.material = flm; f.renderOrder = 3; f.visible = false; root.add(f); return f; }
  function build() {
    built = true; const put = (k, o) => { O[k] = o; root.add(o); return o; };
    put('pot', mesh(potGeo(), iron)); put('lid', mesh(lidGeo(), iron)); put('trivet', mesh(trivetGeo(), ironC)); O.trivet.visible = false; put('liq', mesh(disc, liq, false)); O.liq.castShadow = false;
    { const lg = logGeo(), cg = charGeo(); O.logs = Array.from({ length: COOK.logs }, () => { const g = new THREE.Group(), a = mesh(lg, food()), b = mesh(cg, emb, false); a.position.x = 0.20; g.add(a, b); g.visible = false; root.add(g); return { g, a, b, f: flameAt(), s: 0, p: 0 }; }); }
    // 솥 안쪽에 긁어 놓은 글자 (녹을 벗기면 드러난다)
    { const n = 26, P = [], T = [], I = [], A = 1.30; for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * A, r = j ? 0.2020 : 0.2105; P.push(Math.sin(a) * r, j ? 0.402 : 0.346, -Math.cos(a) * r); T.push(i / n, j); if (i < n && !j) I.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); put('word', new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, color: 0xcfc4b4 }))); O.word.visible = false; O.word.renderOrder = 1; }
    O.fire = Array.from({ length: 3 }, flameAt); O.glow = C.glow(0xff7a28, 0.9, 0.0); root.add(O.glow); { const m = O.glow.material; m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, potU); sh.vertexShader = sh.vertexShader.replace('uniform float rotation;', 'uniform float rotation; uniform vec4 uO; varying vec3 vFq;').replace('mvPosition.xy += rotatedPosition;', 'mvPosition.xy += rotatedPosition; vFq = ((inverse(viewMatrix) * mvPosition).xyz - uO.xyz) / uO.w;'); sh.fragmentShader = sh.fragmentShader.replace('uniform vec3 diffuse;', 'uniform vec3 diffuse; varying vec3 vFq; uniform vec2 uK;').replace('void main() {', 'void main() { ' + INPOT); }; m.customProgramCacheKey = () => 'potglow'; }
    put('bed', kit.coalBed(0.27, 0.27, 77, 40)); O.bed.position.y = 0.012; put('coal', kit.coalBed(0.27, 0.27, 78, 52)); O.coal.position.set(KITCHEN.grill[0], 0.196, KITCHEN.grill[1]);
    { const g = new Paint(), w = GRILL.w, d = GRILL.d, c = IR.hi, a = Math.atan2(KITCHEN.grill[0], KITCHEN.grill[1] + KITCHEN.seat), bar = (x0, z0, x1, z1, r) => g.tube([{ p: V(x0, 0, z0), r, c }, { p: V(x1, 0, z1), r, c }], 6); for (let i = 0; i <= 13; i++) { const x = (i / 13 - 0.5) * w; bar(x, -d / 2, x, d / 2, 0.0021); } for (const z of [-d / 2, -d / 6, d / 6, d / 2]) bar(-w / 2, z, w / 2, z, z === -d / 2 || z === d / 2 ? 0.0042 : 0.0024); for (const x of [-w / 2, w / 2]) bar(x, -d / 2, x, d / 2, 0.0042); g.tube([{ p: V(0, 0, -d / 2), r: 0.005, c }, { p: V(0, 0.012, -d / 2 - 0.10), r: 0.006, c }, { p: V(0, 0.016, -d / 2 - 0.17), r: 0.011, c: WD.mid }, { p: V(0, 0.018, -d / 2 - 0.25), r: 0.010, c: WD.mid }], 8); put('rack', mesh(g.geo(), ironC)); O.rack.position.set(KITCHEN.grill[0], GRILL.y - 0.012, KITCHEN.grill[1]); O.rack.rotation.y = a; }
    for (const k of ['brd', 'grl', 'side']) { put(k, mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), wet)); O[k].visible = false; }
    O.flock = {}; for (const [k, n] of [['slice', 28], ['leaf', 30], ['strip', 46]]) { const f = O.flock[k] = new Flock(BIT[k](), n, wet); f.m.castShadow = false; f.done(0); root.add(f.m); }
    { const g = new Paint(); g.lathe(V(), UP, [[0.10, 0, WD.dk], [0.145, 0.020, WD.mid], [0.178, 0.075, WD.lt], [0.186, 0.092, WD.pale], [0.176, 0.094, WD.pale], [0.164, 0.070, WD.mid], [0.128, 0.024, WD.dk], [0.001, 0.016, WD.dk]].map(([a, y, c], j) => [a, y, (h) => dim(c, 1 + 0.09 * Math.sin(h * 19 + j * 2)), (h) => 1 + 0.025 * Math.sin(h * 2 + 0.6)]), 40); put('tub', mesh(g.geo(), food())); O.tub.visible = false; O.brine = mesh(disc, liqTub(), false); O.brine.scale.set(0.76, 1, 0.76); O.brine.position.y = 0.056; O.tub.add(O.brine); }
    // 밥물 거품: 소댕 둘레로 비어져 나와 솥 어깨를 타고 흐른다
    { const g = new Paint(); geom(g, ball(1), mat(0, 0, 0, 0, 0, 0, [1, 0.86, 1]), (p, n) => dim(FD.foam, 0.90 + 0.12 * n.y)); O.foam = new Flock(g.geo(), FOAM.length + DRIP.length * 21, wet); O.foam.m.castShadow = false; O.foam.done(0); root.add(O.foam.m); }
    // 양념 그릇: 소금·된장·기름병
    const cup = (fill, c2, up = 0, rough = 0) => { const g = new Paint(); g.lathe(V(), UP, [[0.030, 0, dim(GZ.blue, 0.6)], [0.044, 0.012, GZ.blue], [0.056, 0.036, GZ.blue2], [0.0575, 0.040, GZ.gold2], [0.051, 0.0405, GZ.gold], [0.047, 0.030, fill], [0.036, 0.036 + up * 0.6, c2], [0.024, 0.039 + up, fill], [0.012, 0.043 + up * 1.2, c2], [0.00002, 0.045 + up * 1.2, c2]].map(([a, y, c], j) => [a, y, (h) => dim(c, 1 + (j > 4 ? (0.06 + rough) * Math.sin(h * 5 + j * 3) * Math.sin(h * 2 + j) : 0.05 * Math.sin(h * 9))), (h) => 1 + (j > 5 ? rough * 0.7 * Math.sin(h * 3 + j * 2) : 0)]), 24); return mesh(g.geo(), food()); };
    put('salt', cup(col(0xf4f2ec), col(0xffffff), 0.004)); put('jang', cup(col(0xf4e2a4), col(0xfff4c8), 0.012, 0.10)); { const g = new Paint(); bottleGeo(g); put('oil', mesh(g.geo(), wet)); } { const g = new Paint(); g.lathe(V(), UP, [[0.034, 0, GZ.rust], [0.050, 0.014, GZ.rust2], [0.056, 0.040, GZ.gold], [0.048, 0.066, GZ.gold], [0.042, 0.072, GZ.rust2], [0.047, 0.080, GZ.rust2], [0.043, 0.082, GZ.rust], [0.038, 0.072, col(0xb8690c)], [0.026, 0.073, col(0xe89a1c)], [0.012, 0.074, col(0xf8c040)], [0.00002, 0.0745, col(0xf8c040)]], 26); const a = V(0.012, 0.070, 0), d = V(0.42, 0.90, 0.12).normalize(); g.tube([{ p: a, r: 0.004, c: WD.mid }, { p: a.clone().addScaledVector(d, 0.085), r: 0.0042, c: WD.lt, cap: WD.pale }], 7); star(g, (u, v, e) => { const q = -Math.PI / 2 - u / 0.055; return V(Math.cos(q) * (0.0552 + e), 0.038 + v, Math.sin(q) * (0.0552 + e)); }, 0.016, CL.cream, 0.0016); put('honey', mesh(g.geo(), wet)); } for (const k of ['salt', 'jang', 'oil', 'honey']) O[k].visible = false;
    put('dish', new THREE.Group()); O.dish.visible = false;
    for (let i = 0; i < SN; i++) { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.puffTex(), transparent: true, opacity: 0, depthWrite: false })); q.renderOrder = 4; q.visible = false; q.userData = { t: 1, T: 1 }; steam.push(q); C.free.add(q); }
    root.scale.setScalar(U);
  }
  let wordOn = false; function letters() { if (wordOn) return; wordOn = true; const c = document.createElement('canvas'); c.width = 768; c.height = 144; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; O.word.material.map = t; O.word.material.needsUpdate = true;
    x.lineCap = 'round'; const r = rng(41); let at = 58; for (const k of WRIT) { if (k < 0) { at += 38; continue; } x.save(); x.translate(at, 30 + (r() - 0.5) * 10); x.rotate((r() - 0.5) * 0.12); for (const [dx, dy, w, c0] of [[2.5, 3.5, 12, 'rgba(20,14,10,.85)'], [0, 0, 9, '#fff']]) { x.lineWidth = w; x.strokeStyle = c0; for (const [a, b, d, e] of RUNE[k]) { x.beginPath(); x.moveTo(a * 7.6 + dx, b * 8.4 + dy); x.lineTo(d * 7.6 + dx, e * 8.4 + dy); x.stroke(); } } x.restore(); at += 66; }
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 150; i++) { x.strokeStyle = `rgba(0,0,0,${0.25 + r() * 0.5})`; x.lineWidth = 0.8 + r() * 1.6; const a = r() * 768, b = r() * 144, h = -0.5 + r(); x.beginPath(); x.moveTo(a, b); x.lineTo(a + 26 * Math.cos(h), b + 26 * Math.sin(h)); x.stroke(); } t.needsUpdate = true; }
  let tubU = null; function liqTub(pail) { const m = liq.clone(), u = {}; for (const k in LU) u[k] = k === 'uT' ? LU.uT : { value: LU[k].value.clone ? LU[k].value.clone() : LU[k].value }; if (pail) { u.uCo.value.set(0x9cc4c4); u.uDe.value.set(0x35585c); u.uCl.value = 0.45; u.uB.value = 0; } else { tubU = u; u.uCo.value.set(0xf4efe0); u.uDe.value.set(0x8a6a48); } const f = liq.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f.call(m, sh, r); Object.assign(sh.uniforms, u); }; m.customProgramCacheKey = liq.customProgramCacheKey; m.userData.nf = 1; return m; }

  // ---- 자리 ----
  const toW = (v) => v.applyMatrix4(root.matrixWorld), BA = Math.atan2(KITCHEN.board[0], KITCHEN.board[1] + KITCHEN.seat), GA = Math.atan2(KITCHEN.grill[0], KITCHEN.grill[1] + KITCHEN.seat);
  /** 도마 위 (x 왼쪽, z 앞) → 부엌 좌표 */
  const onB = (x, y, z, out = V()) => out.set(KITCHEN.board[0] + x * Math.cos(BA) + z * Math.sin(BA), BOARD.y + y, KITCHEN.board[1] - x * Math.sin(BA) + z * Math.cos(BA));
  const onG = (x, y, z, out = V()) => out.set(KITCHEN.grill[0] + x * Math.cos(GA) + z * Math.sin(GA), GRILL.y + y, KITCHEN.grill[1] - x * Math.sin(GA) + z * Math.cos(GA));
  const SLOT = [-34, 214, -14, 194, -56].map((a) => a * Math.PI / 180), SAUCE = { salt: [-0.36, 0.0, -0.40], jang: [-0.40, 0.0, -0.36], oil: [-0.33, 0.0, -0.47], honey: [-0.47, 0.0, -0.44] };
  /** 이름난 자리 (장면 좌표) */
  function spot(k, a = 0, b = 0, out = V()) {
    if (k === 'pot') out.set(a, POT.water, b); else if (k === 'rim') out.set(a, POT.rim, b); else if (k === 'pan') out.set(a, POT.pan - 0.02, b); else if (k === 'knob') out.set(0, POT.lid + 0.095, 0); else if (k === 'board') onB(a, 0, b, out); else if (k === 'grill') onG(a, 0, b, out); else if (k === 'log') { const h = SLOT[a]; out.set(Math.cos(h) * 0.50, 0.06, Math.sin(h) * 0.50); } else if (SAUCE[k]) out.set(SAUCE[k][0], 0.05, SAUCE[k][2]); return toW(out);
  }

  const pt = (x, y, z) => toW(V(x, y, z)), bd = (x, y, z) => toW(onB(x, y, z)), gr = (x, y, z) => toW(onG(x, y, z)), OR = V(), DR = V();
  /** 화면 빛줄기 → 도마·석쇠 위 자리 [x, z] (도마·석쇠 가운데에서 m) */
  function under(ray, side) { const A = side > 0 ? BA : GA, O2 = side > 0 ? KITCHEN.board : KITCHEN.grill, y = side > 0 ? BOARD.y + 0.012 : GRILL.y; OR.copy(ray.origin); root.worldToLocal(OR); DR.copy(ray.origin).add(ray.direction); root.worldToLocal(DR).sub(OR); if (Math.abs(DR.y) < 1e-5) return [0, 0]; const k = (y - OR.y) / DR.y, x = OR.x + DR.x * k - O2[0], z = OR.z + DR.z * k - O2[1]; return [x * Math.cos(A) - z * Math.sin(A), x * Math.sin(A) + z * Math.cos(A)]; }
  /** 소댕 꼭지 (장면 좌표) */
  const knob = () => { O.lid.updateMatrixWorld(); return O.lid.localToWorld(V(0, 0.092, 0)); };

  // ---- 김 ----
  function vent(x, y, z, size, k, up = 0.34, T = 1.6, dx = 0, dz = 0, c = 0xffffff) { let b = steam[0]; for (const q of steam) if (q.userData.t / q.userData.T > b.userData.t / b.userData.T) b = q; const u = b.userData; toW(b.position.set(x, y, z)); Object.assign(u, { t: 0, T: T * (0.8 + Math.random() * 0.45), size: size * (0.8 + Math.random() * 0.4), k, up, dx: dx + (Math.random() - 0.5) * 0.06, dz: dz + (Math.random() - 0.5) * 0.06, sp: (Math.random() - 0.5) * 0.7 }); b.material.color.set(c); b.material.rotation = Math.random() * TAU; b.visible = true; }
  function stepSteam(dt, lum) { for (const q of steam) { if (!q.visible) continue; const u = q.userData; u.t += dt; const f = u.t / u.T; if (f >= 1) { q.visible = false; continue; } q.position.x += (u.dx + 0.05 * f) * dt * U; q.position.z += u.dz * dt * U; q.position.y += u.up * (1 - 0.45 * f) * dt * U; q.scale.setScalar(u.size * U * (0.45 + 1.25 * Math.sqrt(f))); q.material.rotation += u.sp * dt; q.material.opacity = u.k * Math.min(1, f * 7) * Math.pow(1 - f, 1.3) * lum; } }

  // ---- 낱개들 ----
  const bits = []; let bitKey = '';      // { k, x, z, a, sp, s, in: 떠 있음, from, t }
  const tint = [1, 1, 1];
  function spawn(k, n, spread, from) { bits.length = 0; for (let i = 0; i < n; i++) { const r = rng(hash(i, 41)), h = r() * TAU, d = spread * Math.sqrt((i + 0.5) / n); bits.push({ k, x: Math.cos(h + i * 2.4) * d, z: Math.sin(h + i * 2.4) * d, a: r() * TAU, tl: (r() - 0.5), ti: (r() - 0.5), s: 0.85 + r() * 0.35, ph: r() * 9, y: r(), t: -i * 0.035, from: from ? from(i, r) : null, hop: 0 }); } }
  const V0 = V();
  /** 떠 있거나 쌓인 낱개를 옮겨 그린다 */
  function drawBits(dt, st, C0) {
    for (const k in O.flock) if (!bits.length || bits[0].k !== k) { if (O.flock[k].use) O.flock[k].done(0); } if (!bits.length) return; const F = O.flock[bits[0].k], P = C0.P, b = P.b, pan = st.k === 'fry', T = time.value; let n = 0;
    for (const q of bits) {
      if (n >= F.n) break; q.t += dt; const land = clamp(q.t / 0.42, 0, 1); let x, y, z, sc = q.s;
      if (pan) { q.hop = Math.max(0, q.hop - dt * 3.1); const h = Math.sin(Math.PI * clamp(q.hop, 0, 1)), d = Math.hypot(q.x, q.z) / POT.panR; x = q.x; z = q.z; y = POT.pan - 0.050 + 0.052 * Math.max(0, 1 - d * d) * (0.25 + 0.75 * q.y) + 0.022 * d * d + h * (0.05 + 0.09 * q.y); q.a += h * dt * 9 * q.tl; E1.set(q.ti * 0.9 + h * 2 * q.tl, q.a, q.tl * 0.9 + h * q.ti); }
      else { const om = 0.10 + 0.9 * (C0.view.stir || 0) + 0.25 * Math.min(1, b), h = om * dt * (1.2 - Math.hypot(q.x, q.z) * 3); [q.x, q.z] = [q.x * Math.cos(h) - q.z * Math.sin(h), q.x * Math.sin(h) + q.z * Math.cos(h)]; q.a += dt * (0.12 + 0.5 * Math.min(1, b)) * q.tl; const wob = Math.min(1, b); x = q.x + 0.006 * wob * Math.sin(T * 5 + q.ph); z = q.z + 0.006 * wob * Math.cos(T * 4.4 + q.ph * 2); y = POT.water + 0.003 + 0.0045 * wob * Math.sin(T * 6.5 + q.ph) + (st.k === 'bap' ? 0.016 + q.y * 0.012 : -0.003 * q.y); E1.set(0.10 * q.ti + 0.16 * wob * Math.sin(T * 5.2 + q.ph), q.a, 0.10 * q.tl + 0.14 * wob * Math.cos(T * 4.7 + q.ph)); }
      if (land < 1 && q.from) { if (q.t < 0) { x = q.from.x; y = q.from.y; z = q.from.z; } else { const e = ease(land); x = lerp(q.from.x, x, e); z = lerp(q.from.z, z, e); y = lerp(q.from.y, y, e) + 0.20 * Math.sin(Math.PI * e); E1.x += (1 - e) * 3 * q.tl; } if (!q.spl && land > 0.9) { q.spl = 1; if (!pan && Math.random() < 0.5) { V0.set(x, POT.water + 0.01, z); toW(V0); burst(V0.x, V0.y, V0.z, 0xe8f0ec, 1, 0.12, 'crumb'); } } }
      Q1.setFromEuler(E1); F.set(n++, x, y, z, Q1, sc, tint);
    } F.done(n);
  }

  // ---- 맞추기 ----
  let seenStep = '', view = { stir: 0, lift: 0, open: 0, tears: [], shake: 0, take: [] }, gkey = '', bkey = '', idleKey = '';
  /** s 상태, a = cook.js가 넘기는 것 { on, tool, ... } */
  function sync(s, dt, cam, a, lum = 1) {
    let best = -1, bd = MOBILE ? 14 : 20; KITCHEN.at.forEach((k, i) => { const d = Math.hypot(k.x - cam.x, k.z - cam.z); if (d < bd) { bd = d; best = i; } }); const C0 = s.kitchen && s.kitchen.on, on = !!(a && C0); if (on) best = C0.at; root.visible = best >= 0; if (!root.visible) return; if (!built) build();
    if (best !== cur) { cur = best; K = KITCHEN.at[cur]; root.position.set(K.x, groundY(K.x, K.z), K.z); root.rotation.y = K.ry; root.updateMatrixWorld(); }
    if (!on) { idle(s, dt); stepSteam(dt, lum); return; } C0.view = undefined; delete C0.view; const st = C0.st, F = C0.F, P = C0.P, V1 = view, key = `${C0.dish}:${C0.i}:${C0.seed}`; idleKey = '';
    if (key !== seenStep) { seenStep = key; enter(C0, st, a); }
    // 불
    const wood = DISHES[C0.dish].steps.some((q) => STEPFIRE[q]), burn = wood, H = F.H, heat = clamp(H, 0, 1.4); embU.value = 1; hotU.value += ((burn ? clamp(H - 0.25, 0, 1) * 0.55 : 0) - hotU.value) * Math.min(1, dt * 3); drawFire(F, dt, burn, DISHES[C0.dish].steps.includes('fry'));
    C.fire.userData.k = wood ? 0.25 + heat * 0.9 : 0.35;
    // 솥·소댕
    { const fr = DISHES[C0.dish].steps.includes('fry'); O.pot.material = fr ? ironC : iron; O.lid.material = fr ? iron : ironC; }
    const fry = DISHES[C0.dish].steps.includes('fry'), lidOn = !wood || (!fry && P.lid); V1.open += ((st.k === 'bap' && (st.open || st.lift > 0) ? 1 : 0) - V1.open) * (1 - Math.exp(-dt * 9)); V1.shake = lerp(V1.shake, lidOn ? clamp((P.b - 0.45) * 1.4, 0, 1) : 0, Math.min(1, dt * 6)); const T = time.value, j = V1.shake;
    O.trivet.visible = fry; O.pot.position.set(fry ? 0.80 : 0, 0, fry ? 0.42 : 0); O.pot.rotation.set(0, 0, 0);
    if (fry) { O.lid.position.set(0, POT.pan, 0); O.lid.rotation.set(Math.PI, 0.4, 0); }
    else if (lidOn || (st.k === 'bap')) { const o = V1.open; O.lid.position.set(lerp(0, 0.46, o), POT.lid + 0.004 * j * Math.abs(Math.sin(T * 31)) + 0.16 * Math.sin(Math.PI * o) - (POT.lid - 0.14) * ease((o - 0.4) / 0.6), lerp(0, 0.26, o)); O.lid.rotation.set(0.035 * j * Math.sin(T * 37) + o * 0.5, 0, 0.035 * j * Math.cos(T * 33) - o * 0.9); }
    else { O.lid.position.set(-0.56, 0.016, 0.42); O.lid.rotation.set(0.05, 0.4, -0.04); }
    liquid(C0, st, dt); if (a.stir != null) V1.stir += (a.stir - V1.stir) * Math.min(1, dt * 4); V1.stir = Math.max(0, V1.stir); LU.uSt.value = V1.stir; C0V.stir = V1.stir; C0V.P = P; drawBits(dt, st, C0V); foam(st, dt); if (lidOn && foamK > 0) O.lid.position.y += 0.010 * foamK;
    { const tame = DISHES[C0.dish].tame; rustU.value = tame ? (st.k === 'scrub' ? st.rust : 0) : 0; oilU.value = tame ? (st.k === 'season' ? st.coat : 0) : 1; O.word.visible = !!tame; if (tame) { letters(); O.word.material.opacity = clamp(1.25 - rustU.value * 2.2, 0, 1) * 0.92; } }
    // 양념 그릇
    const use = DISHES[C0.dish].use || {}; for (const k of ['salt', 'jang', 'oil', 'honey']) { const o = O[k]; o.visible = !!use[k] && !C0.res; const q = a.hand && a.hand[k]; if (q) { o.position.copy(root.worldToLocal(T1.copy(q.p))); o.quaternion.copy(q.q); } else { o.position.set(...SAUCE[k]); o.rotation.set(0, 0, 0); } }
    inU.value = lerp(0.42, 0.13, clamp(lum ?? 1, 0, 1)); board(C0, st, dt, a); grill(C0, st, dt, a); vapor(C0, st, dt, H); dish(C0, a); stepSteam(dt, lum);
  }
  const FOAM = Array.from({ length: 96 }, (_, i) => { const r = rng(hash(i, 61)), k = r(); return { h: i / 96 * TAU + (r() - 0.5) * 0.05, s: 0.007 + 0.012 * k * k, y: (r() - 0.5) * 0.012, o: 0.28 * (0.5 + 0.5 * Math.sin(i / 96 * TAU * 3 + 1.2)) + r() * 0.08, p: r() * TAU }; }), DRIP = [0.72, 1.78, 2.55, 3.85, 5.15, 6.05].map((h, i) => ({ h, o: [0.10, 0, 0.22, 0.16, 0.05, 0.26][i], l: [0.8, 1, 0.6, 0.75, 0.95, 0.5][i], f: 0 }));
  const RUN = [[0.224, 0.438], [0.219, 0.424], [0.231, 0.398], [0.239, 0.362], [0.241, 0.330], [0.262, 0.322]], ONE = [1, 1, 1]; let foamK = 0;
  function foam(st, dt) {
    const k = st.k === 'bap' && !st.open ? clamp(st.sp, 0, 1) : 0; foamK = k > foamK ? lerp(foamK, k, 1 - Math.exp(-dt * 8)) : Math.max(k, foamK - dt * 0.40); if (foamK < 0.03) { for (const d of DRIP) d.f = 0; if (O.foam.use) O.foam.done(0); return; } const T = time.value; let n = 0; Q1.identity();
    for (const q of FOAM) { const e = ease((foamK * 1.45 - q.o) / 0.55); if (e < 0.03) continue; const r = 0.216 + 0.013 * e; O.foam.set(n++, Math.cos(q.h) * r, POT.lid - 0.003 + q.y * e, Math.sin(q.h) * r, Q1, q.s * e * (1 + 0.16 * Math.sin(T * 7 + q.p)), ONE); }
    // 흘러내리는 줄기: 앞머리가 굵고, 내려온 자리는 마를 때까지 남는다
    for (const d of DRIP) { d.f = Math.max(d.f, ease((foamK * 1.5 - 0.55 - d.o) / 0.7) * d.l); if (d.f < 0.03) continue; const m = Math.ceil(d.f * 20), z = ease(foamK * 2.4); for (let j = 0; j <= m; j++) { const u = d.f * j / m * (RUN.length - 1), i = Math.min(RUN.length - 2, Math.floor(u)), t = u - i; O.foam.set(n++, Math.cos(d.h + 0.018 * Math.sin(j * 1.3 + d.h * 9)) * lerp(RUN[i][0], RUN[i + 1][0], t), lerp(RUN[i][1], RUN[i + 1][1], t), Math.sin(d.h + 0.018 * Math.sin(j * 1.3 + d.h * 9)) * lerp(RUN[i][0], RUN[i + 1][0], t), Q1, (j === m ? 0.0125 : 0.0084 + 0.0013 * Math.sin(j * 1.1 + d.h)) * z, ONE); } }
    O.foam.done(n);
  }
  const C0V = { P: null, view: null, stir: 0 }; C0V.view = C0V; const STEPFIRE = { soup: 1, toen: 1, bap: 1, fry: 1, blanch: 1, season: 1 }, DRY = { fry: 1, season: 1 };
  /** 한가할 때: 소댕 덮은 솥, 안 탄 장작 둘 */
  function idle(s) {
    const k = 'idle' + !!(s.kitchen && s.kitchen.soak) + !!(s.kitchen && s.kitchen.pot); if (k === idleKey) return; idleKey = k; rustU.value = s.kitchen && s.kitchen.pot ? 0 : 1; oilU.value = 1 - rustU.value; O.word.visible = false; seenStep = ''; hotU.value = 0; embU.value = 0; C.fire.userData.k = 0; O.pot.position.set(0, 0, 0); O.trivet.visible = false; O.lid.position.set(0, POT.lid, 0); O.lid.rotation.set(0, 0, 0); O.liq.visible = false; O.bed.visible = false; O.coal.visible = false; O.glow.visible = false; for (const f of O.fire) f.visible = false; O.rack.visible = true; foamK = 0; O.foam.done(0);
    O.logs.forEach((l, i) => { l.f.visible = false; l.g.visible = i < 2; l.b.visible = i < 2; if (i < 2) { place(l, i, 0.18); l.b.scale.set(0.8, 1, 1); } }); for (const q of ['brd', 'grl', 'side', 'tub', 'salt', 'jang', 'oil', 'honey', 'dish']) O[q].visible = false; for (const f of Object.values(O.flock)) f.done(0); bits.length = 0;
    if (s.kitchen && s.kitchen.soak) { O.tub.visible = true; onB(0, 0.0, 0, O.tub.position); tubU.uCo.value.set(0x8a9a58); tubU.uCl.value = 0.55; tubU.uB.value = 0; bitsTub('gosari'); }
  }
  function place(l, s, burned) { const h = SLOT[s], r = 0.125 + 0.02 * (s % 2); l.g.position.set(Math.cos(h) * r, 0.050 + (s > 1 ? 0.045 : 0), Math.sin(h) * r); l.g.rotation.set(0, -h, 0.10 + (s > 1 ? 0.07 : 0), 'YXZ'); const k = 1 - 0.62 * burned; l.a.scale.set(k, 1, 1); l.a.position.x = 0.20 * k; }
  function drawFire(F, dt, on, low) {
    root.getWorldPosition(T1); potU.uO.value.set(T1.x, T1.y, T1.z, U); potU.uK.value.set(low ? POT.pan - 0.030 : 0.138, low ? 0.030 : 0.140);
    const T = time.value, cut = low ? 0.62 : 1; let tot = 0; O.logs.forEach((l, i) => {
      const q = F.L.find((x) => x.s === i); l.p += ((q ? 1 : 0) - l.p) * (1 - Math.exp(-dt * 9)); if (!q && l.p < 0.05) { l.g.visible = l.f.visible = false; return; } l.g.visible = true; place(l, i, q ? 1 - q.f : 0.3); const out = (1 - l.p) * 0.42, h = SLOT[i]; l.g.position.x += Math.cos(h) * out; l.g.position.z += Math.sin(h) * out; l.b.visible = !q || q.a > 0.12; l.b.scale.set(q ? 0.35 + 0.65 * clamp(q.a * 1.4 - 0.1, 0, 1) : 1, 1, 1);
      const k = q ? flame(q) : 0; tot += k; l.f.visible = k > 0.03 && on; if (l.f.visible) { const s = cut * (0.105 + 0.115 * k) * (0.94 + 0.08 * Math.sin(T * 11 + i * 2)); l.f.position.set(Math.cos(h) * 0.125, 0.045 + (i > 1 ? 0.035 : 0), Math.sin(h) * 0.125); l.f.scale.setScalar(s); }
    });
    // 여럿이 어우러진 큰 불: 솥 앞뒤로 혀가 넘어온다
    const big = clamp((F.H - 0.42) / 0.7, 0, 1); O.fire.forEach((f, i) => { const h = [1.57, 0.35, 2.75][i], k = i ? big : clamp((F.H - 0.10) / 0.6, 0, 1); f.visible = on && k > 0.04; if (f.visible) { f.position.set(Math.cos(h) * (i ? 0.20 : 0.15), 0.030, Math.sin(h) * (i ? 0.20 : 0.15)); f.scale.setScalar(cut * (i ? 0.15 + 0.10 * k : 0.12 + 0.13 * k) * (0.95 + 0.09 * Math.sin(T * 9 + i * 3))); } });
    O.bed.visible = on && F.em + F.H > 0.06; const bk = clamp(0.45 + 0.25 * F.em + 0.35 * F.H, 0.4, 1.15); O.bed.scale.set(bk, 0.7 + 0.4 * bk, bk); O.glow.visible = on; O.glow.position.set(0, 0.10, 0.06); O.glow.material.opacity = 0.40 * clamp(F.H, 0, 1.1); O.glow.scale.setScalar(0.62 + 0.35 * F.H);
  }

  // ---- 솥 속 ----
  const W0 = new THREE.Color(0x24302f), W1 = new THREE.Color(0x86a8a2), cA = new THREE.Color(), cB = new THREE.Color();
  const BROTH = { soup: [0x5c2c08, 0xd98a26, 0xe2c694], toen: [0xa87c38, 0xf2d58e, 0xf2d58e], blanch: [0x17332e, 0x5fa08c, 0x86b8a4], bap: [0x6a5424, 0xe2c88a, 0xe2c88a] };
  function liquid(C0, st, dt) {
    const wood = DISHES[C0.dish].steps.find((q) => STEPFIRE[q]), k = STEPFIRE[st.k] ? st.k : wood, pot = !!k && !DRY[k], B = BROTH[k]; if (k !== st.k) st = PLAIN; O.liq.visible = pot; if (!pot) return; const P = C0.P; LU.uB.value = P.b; let c = 0, cl = 0.06 + 0.10 * P.T, fo = 0, g = 0, y = POT.water;
    if (k === 'soup') { c = clamp(st.done, 0, 1); cl = lerp(0.10, 0.62, c) + 0.38 * st.cloud; } else if (k === 'toen') { c = st.mix; cl = lerp(0.10, 0.94, c); } else if (k === 'blanch') { c = clamp(st.done * 0.8, 0, 1); cl = 0.12 + 0.55 * c; } else { c = 1; cl = 0.75; g = clamp((st.ab - 0.50) / 0.42, 0, 1); y += -0.02 + 0.016 * st.ab; }
    fo = 0.10 * clamp(P.b, 0, 1) * (k === 'toen' ? 1.6 : k === 'soup' ? 0.4 + st.cloud * 1.6 : 1) + (st.sp || 0) * 0.75; cA.copy(W0).lerp(cB.set(B[0]), c); LU.uDe.value.copy(cA); cA.copy(W1).lerp(cB.set(B[1]), c); if (k === 'soup') cA.lerp(cB.set(B[2]), st.cloud * 0.8); LU.uCo.value.copy(cA); LU.uCl.value = cl; LU.uFc.value.set(k === 'toen' ? 0xfff0c4 : k === 'blanch' ? 0xd4ecdc : 0xf6ecd6); LU.uFo.value += (fo - LU.uFo.value) * Math.min(1, dt * 5); LU.uG.value = g; O.liq.position.y = y + (st.sp || 0) * 0.040 + 0.004 * Math.min(1, P.b);
    // 나물 빛깔: 넣자마자 파래졌다가 오래 두면 누렇다
    if (k === 'toen' || k === 'bap') { const d = k === 'bap' ? 0.7 + st.stm * 0.4 : st.done; if (d < 1) { const e = clamp(d, 0, 1); tint[0] = lerp(1, 0.72, e); tint[1] = lerp(1, 1.02, e); tint[2] = lerp(1, 0.55, e); } else { const e = clamp((d - 1.2) / 0.9, 0, 1); tint[0] = lerp(0.72, 1.35, e); tint[1] = lerp(1.02, 0.80, e); tint[2] = lerp(0.55, 0.38, e); } }
    else if (k === 'blanch') { const e = clamp(st.done, 0, 1.2) / 1.2, q = mixc(FD.gosaRaw, FD.gosa2, e); tint[0] = q[0]; tint[1] = q[1]; tint[2] = q[2]; } else { const e = clamp(st.done || 0, 0, 1); tint[0] = lerp(1, 0.94, e); tint[1] = lerp(1, 0.84, e); tint[2] = lerp(1, 0.66, e); }
  }
  const PLAIN = { done: 0, cloud: 0, mix: 0, ab: 0, sp: 0, stm: 0 };
  /** 새 일: 놓을 것을 차린다 */
  function enter(C0, st) {
    view.tears = []; view.open = 0; view.take = []; gkey = bkey = ''; if (st.k !== 'cut' && st.k !== 'rub' && st.k !== 'pound') { /* 도마를 비운다 */ } bits.length = 0; bitKey = ''; if ((STEPFIRE[st.k] && st.in) || (st.k === 'bap' && st.in)) drop(C0, st, true);
  }
  const KIND = { pyogo: 'slice', chwi: 'leaf', gosari: 'strip', doraji: 'strip' }, main = (C0) => Object.keys(DISHES[C0.dish].herb || {})[0] || 'gosari';
  /** 나물을 솥에 넣는다 (바로 = 이어 하기) */
  function drop(C0, st, now) { const h = main(C0), k = KIND[h] || 'leaf', n = k === 'slice' ? clamp(C0.cut.length || 16, 10, 26) : k === 'leaf' ? (st.k === 'bap' ? 22 : 26) : st.k === 'fry' ? 44 : 34, f = st.k === 'fry'; spawn(k, n, f ? POT.panR * 0.92 : POT.r * 0.80, now ? null : (i, r) => (st.k === 'soup' || st.k === 'toen' ? onB((r() - 0.5) * 0.2, 0.05, (r() - 0.5) * 0.12) : V((r() - 0.5) * 0.12, 0.62 + r() * 0.08, -0.12 + (r() - 0.5) * 0.10))); if (now) for (const q of bits) q.t = 9; view.dropped = !now; }

  // ---- 도마 ----
  function board(C0, st, dt, a) {
    const B = O.brd, S = O.side, k = st.k; const full = !C0.res && (k === 'cut' || k === 'pound' || (C0.cut.length > 0 && !st.in && (k === 'soup' || k === 'toen'))); B.visible = full; O.tub.visible = k === 'rub' && !C0.res; S.visible = false;
    if (O.tub.visible) { onB(0, 0, 0, O.tub.position); rub(st, dt, a); } if (!full) return;
    if (k === 'cut') {
      const it = st.it[st.j], key = `${st.j}:${it.c.length}:${Math.round(clamp(st.wait, 0, 0.5) * 40)}`; if (key === bkey) return; bkey = key; const g = new Paint(), s = SV.cut, x0 = -it.L / 2, seg = st.h === 'pyogo' ? capSeg : leafSeg, m = it.c.length, gap = st.h === 'pyogo' ? 0.0050 : 0.009, slide = ease(1 - clamp(st.wait / 0.5, 0, 1)), dx = st.j ? (1 - slide) * 0.10 : 0;
      for (let i = 0; i <= m; i++) { const p = i ? it.c[i - 1] : 0, q = i < m ? it.c[i] : it.L, back = i < m ? gap * Math.min(5, m - i) + 0.002 : 0, tilt = i < m ? 0.16 * Math.min(3, m - i) : 0, cx = (p + q) / 2, ct = Math.cos(tilt), sn = Math.sin(tilt); seg(g, it.L, p, q, (x, z, y) => { const u = x - cx, yy = y + (st.h === 'pyogo' ? it.L * 0.16 : 0); return onB((x0 + cx + u * ct - yy * sn - back + dx) * s, (yy * ct + u * sn + Math.abs(sn) * (q - p) * 0.5) * s, z * s); }, st.j); }
      // 다 썬 것은 도마 앞쪽에 모인다
      { const r = rng(C0.seed); C0.cut.slice(-22).forEach((t, i) => { const x = (-0.115 + r() * 0.23), z = 0.083 + r() * 0.030, y = 0.004 + (i % 3) * 0.006, ry = r() * 6; if (st.h === 'pyogo') capSeg(g, 0.066, 0.033 - t / 2, 0.033 + t / 2, (px, pz, py) => { const X = py * 1.2, Z = pz * 1.2; return onB(x + X * Math.cos(ry) + Z * Math.sin(ry), y + (px - 0.033 + t / 2) * 1.2, z + Z * Math.cos(ry) - X * Math.sin(ry)); }, i); else leafSeg(g, 0.20, 0.09, 0.09 + t, (px, pz, py) => onB(x + (px - 0.09) * Math.cos(ry) + pz * Math.sin(ry), y + py, z + pz * Math.cos(ry) - (px - 0.09) * Math.sin(ry)), i); }); }
      swap(B, g.geo()); return;
    }
    if (k === 'pound') {
      const key = st.P.map((p) => p.n).join() + ':' + st.j + ':' + view.tears.length + Math.round(clamp(st.wait, 0, 0.45) * 30); if (key === bkey) return; bkey = key; const g = new Paint(), s = SV.pound, slide = ease(1 - clamp(st.wait / 0.45, 0, 1));
      st.P.forEach((p, i) => { const cur = i === st.j, z = i < st.j ? 0.095 - i * 0.004 : cur ? lerp(-0.095, 0, slide) : -0.100 + (i - st.j - 1) * 0.026, x = i < st.j ? (i - 0.6) * 0.10 : cur ? 0 : 0.02; deoSeg(g, p, (px, pz, py) => onB((px + (cur ? 0 : x / s)) * s, py * s + (i < st.j ? 0.004 * i : 0), z + pz * s), view.tears.filter((q) => q.j === i).map((q) => q.x)); }); swap(B, g.geo()); return;
    }
    const key = 'cut' + C0.cut.length; if (key === bkey) return; bkey = key; const g = new Paint(), r = rng(C0.seed), py = main(C0) === 'pyogo'; C0.cut.slice(0, 26).forEach((t, i) => { const h = r() * TAU, d = 0.085 * Math.sqrt(r()), x = Math.cos(h) * d * 1.3, z = Math.sin(h) * d, y = 0.004 + (1 - d / 0.085) * 0.022 * r(), ry = r() * 6; if (py) capSeg(g, 0.066, 0.033 - t / 2, 0.033 + t / 2, (px, pz, pyy) => { const X = pyy * 1.2, Z = pz * 1.2; return onB(x + X * Math.cos(ry) + Z * Math.sin(ry), y + (px - 0.033 + t / 2) * 1.2, z + Z * Math.cos(ry) - X * Math.sin(ry)); }, i); else leafSeg(g, 0.20, 0.08, 0.08 + Math.min(0.05, t), (px, pz, pyy) => onB(x + (px - 0.10) * Math.cos(ry) + pz * Math.sin(ry), y + pyy, z + pz * Math.cos(ry) - (px - 0.10) * Math.sin(ry)), i); }); swap(B, g.geo());
  }
  // 주무르기: 함지 안 소금물에 도라지. 쥐면 뭉친다
  function bitsTub(h) { const F = O.flock.strip, q = h === 'gosari' ? FD.gosa2 : FD.dora; for (let i = 0; i < 30; i++) { const r = rng(hash(i, 9)), a = r() * TAU, d = 0.115 * Math.sqrt(r()); onB(Math.cos(a) * d, 0.060 + r() * 0.012, Math.sin(a) * d, T1); E1.set((r() - 0.5) * 0.5, r() * TAU, (r() - 0.5) * 0.4); const p = T1.clone(); F.set(i, p.x, p.y, p.z, Q1.setFromEuler(E1), 0.95, q); } F.done(30); }
  function rub(st, dt, a) {
    const F = O.flock.strip, g = ease(st.g), n = 38, T = time.value, ro = a.rub || 0; tubU.uCo.value.set(0xfbf5e6); tubU.uDe.value.set(0x9a7a52); tubU.uCl.value = lerp(0.88, 0.22, st.bit); tubU.uFo.value = 0.22 * (1 - st.bit); tubU.uB.value = 0.02 + 0.10 * g; for (const k in O.flock) if (k !== 'strip' && O.flock[k].use) O.flock[k].done(0);
    for (let i = 0; i < n; i++) { const r = rng(hash(i, 23)), h = r() * TAU + ro * 0.6, d = 0.120 * Math.sqrt(r()), y0 = r(), hx = Math.cos(h) * d, hz = Math.sin(h) * d, k = i < 27 ? g : g * 0.25, x = lerp(hx, hx * 0.42, k), z = lerp(hz, hz * 0.36, k), y = 0.062 + 0.030 * y0 * (1 - d / 0.13) + k * (0.030 + 0.030 * y0) + 0.004 * Math.sin(T * 3 + i) * (1 - k); onB(x, y, z, T1); const p = T1.clone(); E1.set((r() - 0.5) * (0.6 + k * 1.6), h * 2 + i + ro * 1.5, (r() - 0.5) * (0.6 + k * 1.2)); F.set(i, p.x, p.y, p.z, Q1.setFromEuler(E1), 1.0 - 0.12 * k, FD.dora); } F.done(n); bits.length = 0;
  }
  // ---- 석쇠 ----
  function grill(C0, st, dt) {
    const on = DISHES[C0.dish].steps.includes('grill') && !C0.res; O.coal.visible = on; O.rack.visible = true; O.grl.visible = on && st.k === 'grill'; if (!O.grl.visible) return; const key = st.P.map((p) => `${p.on}${p.dn}${Math.round(p.c[0] * 22)},${Math.round(p.c[1] * 22)},${Math.round(p.o * 6)},${p.fl > 0 ? Math.round(p.fl * 60) : 0}`).join() + (st.hot ?? -1); if (key === gkey) return; gkey = key; const g = new Paint();
    st.P.forEach((p, i) => { if (!p.on) return; const f = p.fl > 0 ? 1 - p.fl / 0.28 : 1, up = Math.sin(Math.PI * f) * 0.055, roll = p.fl > 0 ? Math.PI * (1 - f) : 0, o = onG(p.x, 0.006 + up, p.y), m = new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, GA + (hash(i, 3) % 7 - 3) * 0.09, 0, 'YXZ')), V(1, 1, 1)); grillPiece(g, p, p.c[p.dn ^ 1], p.c[p.dn], m, i * 1.7); });
    if (g.I.length) swap(O.grl, g.geo()); else O.grl.visible = false;
  }
  // ---- 김·연기 ----
  function vapor(C0, st, dt, H) {
    if (C0.res) { puffT -= dt; if (puffT < 0 && O.dish.visible) { puffT = 0.26; T1.copy(O.dish.position); vent(T1.x + (Math.random() - 0.5) * 0.05, T1.y + 0.06, T1.z, 0.10, 0.30, 0.16, 1.5); } return; } const P = C0.P, k = st.k; puffT -= dt; leakT -= dt;
    if (k === 'grill') { if (puffT < 0) { puffT = 0.42; const L = st.P.filter((p) => p.on); if (L.length) { const p = L[Math.floor(Math.random() * L.length)], c = Math.max(...p.c); onG(p.x, 0.02, p.y, T1); vent(T1.x, T1.y, T1.z, 0.085 + 0.08 * clamp(c - 1, 0, 1), c > 1.25 ? 0.55 : 0.22, 0.30, 1.3, 0, 0, c > 1.25 ? 0x9a948c : 0xffffff); } } return; }
    if (!STEPFIRE[k]) return; if (k === 'season') { if (puffT < 0 && st.pt > 0.38) { puffT = st.on ? 0.14 : 0.5; const h = Math.random() * TAU, d = Math.random() * 0.13; vent(Math.cos(h) * d, POT.rim - 0.03, Math.sin(h) * d, 0.11, (st.on ? 0.34 : 0.12) * clamp(st.pt, 0.3, 1.1), 0.40, 1.5, 0, 0, st.pt > 1.1 ? 0x8a837c : 0xd2cec8); } return; } if (k === 'fry') { if (puffT < 0 && st.oil) { puffT = st.in ? 0.16 : 0.5; const h = Math.random() * TAU, d = Math.random() * 0.12, bn = st.st > 0.95; vent(Math.cos(h) * d, POT.pan + 0.0, Math.sin(h) * d, 0.10, (st.in ? 0.18 + 0.30 * clamp(st.st, 0, 1) : 0.10) * clamp(st.pt, 0.2, 1), 0.36, 1.2, 0, 0, bn ? 0x8f8880 : 0xffffff); } return; }
    const q = clamp((P.T - 0.45) / 0.55, 0, 1), rate = q * (0.35 + Math.min(1.2, P.b)); if (rate <= 0.02) return;
    if (st.k === 'bap' && view.open < 0.5) { if (leakT < 0) { leakT = 0.30 / (0.3 + rate); const h = [0.55, 2.6, 3.9, 5.5][Math.floor(Math.random() * 4)], v = 0.10 + 0.20 * Math.min(1, P.b); vent(Math.cos(h) * 0.22, POT.lid + 0.005, Math.sin(h) * 0.22, 0.09 + 0.05 * rate, 0.24 + 0.26 * Math.min(1, rate), 0.24, 1.0, Math.cos(h) * v, Math.sin(h) * v); if (st.sp > 0.3) { T1.set(Math.cos(h) * 0.222, POT.lid - 0.004, Math.sin(h) * 0.222); toW(T1); burst(T1.x, T1.y, T1.z, 0xf6f0e2, 2, 0.10, 'crumb'); } } return; }
    if (puffT < 0) { puffT = 0.24 / (0.25 + rate); const h = Math.random() * TAU, d = Math.random() * 0.13; vent(Math.cos(h) * d, POT.water + 0.03, Math.sin(h) * d, 0.15 + 0.05 * rate, 0.20 + 0.16 * Math.min(1, rate), 0.30 + 0.10 * rate, 1.8); }
  }
  /** 소댕을 열 때 훅 오르는 김 */
  const gust = (n = 9) => { for (let i = 0; i < n; i++) { const h = Math.random() * TAU, d = Math.random() * 0.12; vent(Math.cos(h) * d, POT.water + 0.04, Math.sin(h) * d, 0.24, 0.42, 0.52, 1.9, Math.cos(h) * 0.12, Math.sin(h) * 0.12); } };

  // ---- 다 된 음식 ----
  let dishKey = '';
  function dish(C0, a) {
    O.dish.visible = !!C0.res; if (!C0.res) { dishKey = ''; return; } const R = C0.res, key = R.dish + R.q; for (const f of Object.values(O.flock)) if (f.use) f.done(0); if (key !== dishKey) { dishKey = key; for (const m of [...O.dish.children]) { m.removeFromParent(); m.geometry.dispose(); } for (const m of dishMeshes(R.dish, R.q)) O.dish.add(m); }
    if (a.dish) { O.dish.position.copy(root.worldToLocal(T1.copy(a.dish.p))); O.dish.quaternion.copy(root.getWorldQuaternion(Q1).invert()).multiply(a.dish.q || Q1.identity()); }
  }
  /** 그릇에 담은 모습 (그릇 밑이 원점, m) */
  function dishMeshes(k, q) {
    const g = new Paint(), w = new Paint(), r = rng(hash(k.length, 77)), flat = k === 'gui', fresh = 0.92 + 0.05 * q, GL = GZ.teal, GD = dim(GZ.teal, 0.62), RM = GZ.gold;
    // 그릇: 유약 바른 오목한 대접(테두리는 금빛, 겉에 별 넷), 구이는 나이테 고운 나무 접시
    if (flat) g.lathe(V(), UP, [[0.052, 0, WD.dk], [0.060, 0.008, WD.mid], [0.112, 0.020, WD.lt], [0.121, 0.027, WD.pale], [0.114, 0.030, WD.pale], [0.106, 0.024, WD.mid], [0.098, 0.022, WD.lt], [0.050, 0.0165, WD.pale], [0.001, 0.015, WD.lt]].map(([a, y, c], j) => [a, y, (h) => dim(c, 0.97 + 0.07 * Math.sin(h * 3 + a * 260 + j))]), 44);
    else { g.lathe(V(), UP, [[0.040, 0, GD], [0.045, 0.004, GD], [0.043, 0.012, GD], [0.074, 0.036, GL], [0.090, 0.060, mixc(GL, GZ.teal2, 0.5)], [0.0945, 0.070, RM], [0.0965, 0.076, GZ.gold2], [0.090, 0.0775, GZ.gold2], [0.087, 0.070, CL.cream], [0.078, 0.052, CL.cream], [0.048, 0.022, CL.cream], [0.001, 0.016, CL.cream]], 44); for (let i = 0; i < 5; i++) { const h0 = i * TAU / 5 + 0.35; star(g, (u, v, e) => { const h = h0 - u / 0.080; return V(Math.cos(h) * (0.0795 + v * 0.62 + e), 0.045 + v, Math.sin(h) * (0.0795 + v * 0.62 + e)); }, 0.013, GZ.gold2, 0.0014); } }
    const bit = (geo, n, R, y, c, s = 1) => { for (let i = 0; i < n; i++) { const h = i * 2.4 + r(), d = R * Math.sqrt((i + 0.5) / n), m = mat(Math.cos(h) * d, y(d / R) + r() * 0.004, Math.sin(h) * d, (r() - 0.5) * 0.7, r() * TAU, (r() - 0.5) * 0.7, s * (0.85 + r() * 0.3)), q0 = geo.clone(), C1 = q0.attributes.color; let j = 0; geom(w, q0, m, () => { const v = [C1.getX(j) * c[0], C1.getY(j) * c[1], C1.getZ(j) * c[2]]; j++; return v; }); } geo.dispose(); };
    // 흩뿌린 고명: 낱알 꼴 q, n개, 반지름 R 안에, 높이 y(d)
    const strew = (q, n, R, y, c, S = [1, 1, 1], s = 1) => { for (let i = 0; i < n; i++) { const h = r() * TAU, d = R * Math.sqrt(r()); geom(w, q(), mat(Math.cos(h) * d, y(d) + r() * 0.003, Math.sin(h) * d, r() * 3, r() * 6, r() * 3, S.map((v) => v * s * (0.8 + 0.4 * r()))), dim(Array.isArray(c[0]) ? c[i % c.length] : c, 0.88 + r() * 0.22)); } }, seed = (R, n = 0) => () => new THREE.IcosahedronGeometry(R, n), cube = (R) => () => new THREE.BoxGeometry(R, R, R), chop = () => new THREE.CylinderGeometry(0.0022, 0.0022, 0.0075, 6);
    const dome = (h, c0, c1, y = 0.060) => w.lathe(V(), UP, [[0.084, y - 0.004, c0], [0.076, y + h * 0.35, c1], [0.055, y + h * 0.72, c0], [0.028, y + h * 0.95, c1], [0.001, y + h, c1]].map(([a, yy, c], j) => [a, yy, (t) => dim(c, 0.94 + 0.10 * Math.sin(t * 23 + j * 5) * Math.sin(t * 9 + j)), (t) => 1 + 0.03 * Math.sin(t * 5 + j)]), 40);
    const pool = (c0, c1, c2) => w.lathe(V(), UP, [[0.086, 0.062, c0], [0.066, 0.063, c1], [0.030, 0.063, c2], [0.001, 0.063, c2]], 36), sprig = (x, y, z, ry, s = 1) => { for (let i = 0; i < 5; i++) { const e = i ? (i % 2 ? 0.7 : -0.7) : 0, t = i ? 0.012 * Math.ceil(i / 2) : 0.030; geom(w, new THREE.SphereGeometry(1, 8, 6), mat(x + Math.cos(ry) * t, y + 0.004 + i * 0.001, z - Math.sin(ry) * t, 0, ry + e, 0.25, [0.017 * s, 0.0022, 0.0075 * s]), mixc(FD.leaf, FD.leaf2, 0.3 + 0.15 * i)); } };
    if (k === 'guk') { pool(col(0xa85a14), [0.98, 0.56, 0.14], [1.12, 0.70, 0.20]); bit(BIT.slice(), 9, 0.056, () => 0.066, [1, 1, 1], 0.70); strew(chop, 20, 0.072, () => 0.066, [FD.herb, dim(FD.herb, 1.35)]); strew(seed(0.0030, 1), 12, 0.074, () => 0.0635, [1.2, 0.78, 0.22], [1.3, 0.3, 1.3]); }
    else if (k === 'toen') { pool(col(0xd8a850), col(0xf4d68c), col(0xfde8ac)); { const S = []; for (let i = 0; i <= 26; i++) { const t = i / 26, h = t * 9.4, d = 0.010 + 0.052 * t; S.push({ p: V(Math.cos(h) * d, 0.0640, Math.sin(h) * d), r: 0.0030 * (1 - t * 0.6), c: col(0xfffbea), w: 0 }); } w.tube(S, 5); } bit(BIT.leaf(), 7, 0.056, () => 0.067, [fresh, fresh, fresh], 0.62); strew(cube(0.0125), 7, 0.052, () => 0.069, [FD.toast, dim(FD.toast, 0.78), mixc(FD.toast, FD.cream, 0.4)]); strew(chop, 14, 0.070, () => 0.066, FD.herb, [0.8, 0.8, 0.8]); }
    else if (k === 'bap') { dome(0.036, dim(FD.rice, 0.80), dim(FD.rice, 0.94)); const top = (d) => 0.060 + 0.037 * Math.cos(d / 0.080 * 1.45); strew(seed(0.0050, 1), 170, 0.079, top, [FD.rice, FD.rice2, mixc(FD.rice, FD.cream, 0.5), FD.rice], [1.55, 0.85, 0.85]); bit(BIT.leaf(), 8, 0.050, (t) => 0.097 - 0.018 * t * t, [fresh, fresh, fresh], 0.58); strew(seed(0.0070, 1), 9, 0.060, (d) => top(d) + 0.005, FD.nut, [1.15, 0.9, 0.9]); strew(seed(0.0055, 1), 7, 0.056, (d) => top(d) + 0.006, FD.berry); }
    else if (k === 'gui') { for (let i = 0; i < 7; i++) { const t6 = i === 6, h = i * TAU / 6, d = t6 ? 0 : 0.055, m = mat(Math.cos(h) * d, 0.024 + (i % 2) * 0.006 + (t6 ? 0.012 : 0), Math.sin(h) * d, 0, -h + 0.5 + (r() - 0.5) * 0.3, 0, 1.0); grillPiece(w, { o: 1 }, 0.95, 0.95, m, i); } strew(seed(0.0036, 1), 26, 0.070, () => 0.038, [[1.25, 0.72, 0.10], [1.05, 0.52, 0.06]], [1.2, 0.5, 1.2]); strew(seed(0.0030), 22, 0.075, () => 0.037, FD.nut); sprig(0.020, 0.044, -0.010, 0.8, 1.25); sprig(-0.012, 0.044, 0.016, 3.6, 1.1); }
    else { const c = k === 'dora' ? FD.dora : k === 'blanch' ? FD.gosa2 : FD.gosa, top = (d) => 0.090 - 5.4 * d * d; dome(0.030, dim(c, 0.6), dim(c, 0.75), 0.052); bit(BIT.strip(), 34, 0.066, (t) => 0.090 - 0.026 * t * t, dim(c, 1.06), 0.82);
      if (k === 'dora') { strew(seed(0.0042, 1), 10, 0.062, (d) => top(d) + 0.006, [FD.toast, FD.nut]); strew(chop, 20, 0.066, (d) => top(d) + 0.007, FD.herb); for (let i = 0; i < 4; i++) { const h = i * 1.7 + 0.5, d = 0.018 + 0.010 * i; for (let j = 0; j < 5; j++) { const a = j * TAU / 5 + i; geom(w, new THREE.SphereGeometry(1, 7, 5), mat(Math.cos(h) * d + Math.cos(a) * 0.0065, top(d) + 0.012, Math.sin(h) * d + Math.sin(a) * 0.0065, 0, -a, 0.35, [0.0068, 0.0014, 0.0036]), j % 2 ? FD.petal : dim(FD.petal, 1.25)); } geom(w, new THREE.SphereGeometry(0.0022, 6, 5), mat(Math.cos(h) * d, top(d) + 0.0125, Math.sin(h) * d), GZ.gold2); } }
      else if (k !== 'blanch') { strew(seed(0.0055, 1), 14, 0.060, (d) => top(d) + 0.006, [FD.nut, FD.toast], [1.2, 0.85, 0.85]); strew(seed(0.0024), 30, 0.066, (d) => top(d) + 0.007, FD.cream); strew(seed(0.0040, 1), 6, 0.050, (d) => top(d) + 0.008, FD.berry); } }
    const A = mesh(g.geo(), wet), B = mesh(w.geo(), wet, false); return [A, B];
  }
  /** 있었던 일 → 그림 (cook.js가 넘긴다) */
  function event(s, e) {
    const C0 = s.kitchen.on; if (e.type === 'drop' && C0) drop(C0, C0.st, false); else if (e.type === 'pound' && e.torn) view.tears.push({ j: e.j, x: e.x }); else if (e.type === 'toss') { for (const q of bits) { q.hop = 0.75 + Math.random() * 0.3; q.x = clamp(q.x + (Math.random() - 0.5) * 0.07, -0.12, 0.12); q.z = clamp(q.z + (Math.random() - 0.5) * 0.07, -0.12, 0.12); q.y = Math.random(); } } else if (e.type === 'open') gust(MOBILE ? 9 : 14);
    else if (e.type === 'spill') { for (let i = 0; i < 5; i++) { const h = Math.random() * TAU; vent(Math.cos(h) * 0.2, 0.18, Math.sin(h) * 0.2, 0.26, 0.5, 0.5, 1.3, Math.cos(h) * 0.2, Math.sin(h) * 0.2); T1.set(Math.cos(h) * 0.22, POT.rim, Math.sin(h) * 0.22); toW(T1); burst(T1.x, T1.y, T1.z, 0xf0e8d8, 3, 0.14, 'crumb'); } }
  }
  /** 볶는 빛깔 */
  function fryTint(C0) { const st = C0.st, w = main(C0) === 'doraji', e = clamp(st.done, 0, 1), a = w ? FD.dora : FD.gosa2, b = w ? mixc(FD.dora2, FD.gold, 0.45) : dim(FD.gosa, 1.1), c = mixc(mixc(a, b, e), FD.char, clamp(st.burn * 0.9, 0, 0.85)); tint[0] = c[0]; tint[1] = c[1]; tint[2] = c[2]; }
  const sync0 = sync; return { root, station, sync(s, dt, cam, a, lum) { const C0 = s.kitchen && s.kitchen.on; if (a && C0 && C0.st && C0.st.k === 'fry') fryTint(C0); sync0(s, dt, cam, a, lum); }, spot, pt, bd, gr, under, knob, event, gust, dishMeshes, fresh() { if (!built || warmed) return null; warmed = true; const L = []; for (const g of [root, C.free]) g.traverse((o) => { if (o.material) L.push(o); }); return L; }, reset() { cur = -1; idleKey = ''; seenStep = ''; }, get O() { return O; } };
}
