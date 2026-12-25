// 의식주 — 길쌈 마당 3D (그리기만: s.cloth를 읽어 맞춘다). 규칙 cloth.mjs, 화면·손맛 cloth.js
// 치수는 미터(저마다의 자리가 원점, x = 앉은이 왼쪽, z = 앉은이 앞), 장면에는 U배
import * as THREE from 'three';
import { YARD, CLOTH } from './data.mjs';
import { U } from './gather.mjs';
import { growOf, ripeOf } from './cloth.mjs';
import { brush } from './herbs.js';
import { craft } from './cookkit.js';
import { rng, hash } from './world.mjs';

const { Paint } = brush, { geom, mat } = craft, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const col = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const M4 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), E1 = new THREE.Euler(), T1 = V(), T2 = V(), T3 = V(), T4 = V();

// ---- 빛깔 ----
const WD = { dk: col(0x5c3a20), mid: col(0x86592f), lt: col(0xb0804a), edge: col(0xd8ac70), end: col(0xc89a62) }, BB = { dk: col(0x9a7a3a), mid: col(0xc9a758), lt: col(0xe8cf8c) }, ST = { dk: col(0xa07a3c), mid: col(0xcfa95e), lt: col(0xecd08e) }, CO = { dk: col(0xb8a684), mid: col(0xe2d4b4), lt: col(0xf7eed8) };
const RA = { leaf: col(0x3f8a3a), leaf2: col(0x7fbe4a), rib: col(0xcfe09a), young: col(0xa4d45c), stem: col(0x8fb24e), stem2: col(0x7a9a44), ripe: col(0x8a6236), cut: col(0xe6e3b0) };
const CY = { dk: col(0x3a2013), mid: col(0x63371f), hi: col(0x9a6038), glaze: col(0x7c4526) };
/** 태모시·실·베의 바탕빛: 0 풀빛 도는 누런 → 1 눈처럼 흰 */
const RAW = [[0, col(0xb9b266)], [0.35, col(0xd6cb94)], [0.7, col(0xeae3c6)], [1, col(0xfbf8ee)]];
export function rawTone(w) { for (let i = 1; i < RAW.length; i++) if (w <= RAW[i][0]) { const [a, p] = RAW[i - 1], [b, q] = RAW[i]; return mixc(p, q, clamp((w - a) / (b - a), 0, 1)); } return RAW[RAW.length - 1][1]; }
// 쪽물: 옥색 → 감색
const IND = [[0.10, col(0xa9d3c8)], [0.30, col(0x7db4cf)], [0.50, col(0x3f78b0)], [0.68, col(0x28508c)], [0.82, col(0x1c3462)], [0.95, col(0x15233f)]];
/** 천 빛깔 { w 바랜 정도, c 쪽물 깊이 } */
export function clothTone(b) { const a = rawTone(b.w ?? 0.8), c = b.c || 0; if (c <= 0) return a; if (c < IND[0][0]) return mixc(a, IND[0][1], c / IND[0][0]); for (let i = 1; i < IND.length; i++) if (c <= IND[i][0]) return mixc(IND[i - 1][1], IND[i][1], (c - IND[i - 1][0]) / (IND[i][0] - IND[i - 1][0])); return IND[IND.length - 1][1]; }

// ---- 붓 ----
/** 모를 죽인 각재: a에서 b까지, w 옆 너비, t 두께(위아래). 모서리는 닳아 밝고 면에는 결이 흐른다 */
function bar(g, a, b, w, t, o = {}) {
  const c0 = o.c || WD.mid, ce = o.edge || mixc(c0, WD.edge, 0.55), up = o.up || UP, z = T1.copy(b).sub(a), L = z.length(), K = o.K || Math.max(2, Math.round(L / 0.16)); z.normalize(); const x = V().crossVectors(up, z); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = V().crossVectors(z, x), h = o.b ?? Math.min(w, t) * 0.16, hw = w / 2, ht = t / 2, sd = (o.seed ?? (a.x * 7.3 + a.y * 3.1 + a.z * 5.7)), z0 = z.clone();
  const R = [[hw - h, ht], [hw, ht - h], [hw, -ht + h], [hw - h, -ht], [-hw + h, -ht], [-hw, -ht + h], [-hw, ht - h], [-hw + h, ht]], sag = o.sag || 0, tw = (j, k) => 1 + (o.rough ?? 0.02) * Math.sin(j * 2.3 + k * 1.7 + sd);
  for (let k = 0; k < 8; k++) { const p = R[k], q = R[(k + 1) % 8], edge = k % 2 === 0, base = g.P.length / 3; for (let j = 0; j <= K; j++) { const u = j / K; for (let m = 0; m < (edge ? 2 : 4); m++) { const f = m / (edge ? 1 : 3), s = tw(j, k), px = lerp(p[0], q[0], f) * s, py = lerp(p[1], q[1], f) * s - sag * Math.sin(Math.PI * u); T2.copy(a).addScaledVector(z0, L * u).addScaledVector(x, px).addScaledVector(y, py); const gr = edge ? 1 : 0.90 + 0.10 * Math.sin(m * 2.1 + k * 1.9 + sd) + 0.07 * Math.sin(u * L * 11 + m * 1.3 + sd * 2) - (m === 1 && (j * 7 + k * 3) % 5 === 0 ? 0.10 : 0); g.v(T2.x, T2.y, T2.z, edge ? dim(ce, 0.94 + 0.08 * Math.sin(u * 19 + sd)) : dim(c0, gr), 0); } } const n = edge ? 2 : 4; for (let j = 0; j < K; j++) for (let m = 0; m < n - 1; m++) { const i = base + j * n + m; g.I.push(i, i + n, i + 1, i + 1, i + n, i + n + 1); } }
  for (const [u, s] of [[0, -1], [1, 1]]) { const base = g.P.length / 3, cc = o.end || WD.end; T2.copy(a).addScaledVector(z0, L * u); g.v(T2.x, T2.y, T2.z, dim(cc, 0.8), 0); for (const [px, py] of R) { T3.copy(T2).addScaledVector(x, px).addScaledVector(y, py); g.v(T3.x, T3.y, T3.z, cc, 0); } for (let k = 0; k < 8; k++) s > 0 ? g.I.push(base, base + 1 + (k + 1) % 8, base + 1 + k) : g.I.push(base, base + 1 + k, base + 1 + (k + 1) % 8); } return g;
}
/** 둥근 막대·대나무: pts 길, r 반지름, 마디 node(m) */
function rod(g, pts, r, c, o = {}) {
  const L = [], N = pts.length - 1; let d = 0; for (let i = 0; i <= N; i++) { if (i) d += pts[i].distanceTo(pts[i - 1]); L.push({ p: pts[i], r: typeof r === 'function' ? r(i / N) : r, c, cap: o.cap, w: 0, shade: (h) => 0.88 + 0.13 * Math.sin(h * 2 + i * 0.7) + 0.07 * Math.sin(h * 5 + i) }); }
  g.tube(L, o.n || 7); if (o.node) for (let s = o.node * 0.6; s < d; s += o.node) { let q = 0; for (let i = 1; i <= N; i++) { const l = pts[i].distanceTo(pts[i - 1]); if (q + l >= s) { const f = (s - q) / l, p = pts[i - 1].clone().lerp(pts[i], f), t = pts[i].clone().sub(pts[i - 1]).normalize(), rr = (typeof r === 'function' ? r((i - 1 + f) / N) : r); g.tube([{ p: p.clone().addScaledVector(t, -0.006), r: rr * 1.02, c: BB.dk }, { p, r: rr * 1.22, c: BB.lt }, { p: p.clone().addScaledVector(t, 0.006), r: rr * 1.02, c: BB.dk }], o.n || 7, false); break; } q += l; } } return g;
}
/** 두 점 사이를 나누어 살짝 휜 길 */
const arc = (a, b, sag = 0, n = 6, dir = UP) => Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n).addScaledVector(dir, sag * Math.sin(Math.PI * i / n)));
/** 꼰 줄 */
function cord(g, pts, r, c = CO.mid, n = 5) { g.tube(pts.map((p, i) => ({ p, r, c: dim(c, i % 2 ? 0.86 : 1.06), w: 0, shade: (h) => 0.90 + 0.14 * Math.sin(h * 2 + i * 2.2) })), n); return g; }
/** 줄로 친친 감은 매듭: 축 d 둘레로 */
function lash(g, p, d, r, w, c = ST.mid) { const n = Math.max(2, Math.round(w / 0.011)); for (let i = 0; i < n; i++) { const q = p.clone().addScaledVector(d, (i - (n - 1) / 2) * w / n), t = new THREE.TorusGeometry(r, w / n * 0.62, 5, 12); geom(g, t, new THREE.Matrix4().compose(q, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d), V(1, 1, 1)), dim(c, 0.86 + 0.22 * ((i * 7) % 3) / 2)); } return g; }
/** 굽은 널: 네모판 (모를 죽인) */
function slab(g, x, y, z, w, h, d, o = {}) { return bar(g, V(x - w / 2, y + h / 2, z), V(x + w / 2, y + h / 2, z), d, h, { ...o, b: o.b ?? 0.007 }); }

// ---- 모시풀 ---- 곧은 대에 어긋나게 달린 깻잎 닮은 잎. 잎 뒷면이 은빛으로 희다. 다 익으면 밑동이 갈색으로 여물고 아랫잎이 진다
const RH = 1.52;
/** 한 대. ripe 0~1 = 밑동이 여문 만큼 (잎 진 자리는 마디로 남는다) */
function stalkGeo(seed, lite = false) {
  const g = new Paint(), r = rng(seed * 131 + 7), bx = (r() - 0.5) * 0.10, bz = (r() - 0.5) * 0.10, at = (t) => V(bx * Math.sin(t * 2.6), RH * t, bz * Math.sin(t * 2.2)), pts = []; const N = lite ? 4 : 6;
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push({ p: at(t), r: 0.0105 * (1 - 0.62 * t), c: mixc(mixc(RA.ripe, RA.stem2, ease((t - 0.10) / 0.30)), RA.stem, clamp((t - 0.45) * 2, 0, 1)), cap: RA.cut, w: t * t * 1.3 }); } g.tube(pts, lite ? 4 : 5);
  const n = lite ? 8 : 10; for (let i = 0; i < n; i++) {
    const t = 0.30 + 0.70 * Math.pow(i / (n - 1), 0.92), p = at(t), a = i * 2.40 + seed + (r() - 0.5) * 0.4, L = (0.175 - 0.085 * Math.pow(Math.max(0, t - 0.45) / 0.55, 1.6)) * (0.88 + 0.24 * r()), d = V(Math.cos(a), 0, Math.sin(a)), e = 0.55 + 0.35 * t, pe = 0.062 * (1.15 - 0.6 * t), q = p.clone().addScaledVector(d, pe * Math.cos(e)).addScaledVector(UP, pe * Math.sin(e)), top = clamp((t - 0.72) / 0.28, 0, 1), c0 = mixc(RA.leaf, RA.leaf2, 0.15 + 0.35 * r() + 0.4 * top), c1 = mixc(c0, RA.young, 0.25 + 0.5 * top);
    g.tube([{ p, r: 0.0032, c: RA.stem, w: t * t }, { p: q, r: 0.0026, c: RA.rib, w: t * t + 0.1 }], 3, false);
    g.leaf(q, d, e - 0.35 - 0.5 * (1 - t), L, (u) => L * 0.43 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(u, 0.66) * 0.985 + 0.012, 0, 1)), 0.9) + 0.0015, { rows: lite ? 4 : 5, droop: 1.05, fold: 0.20, wave: 0.004, ph: i, serr: 1, tooth: 0.13, c0, c1, edge: RA.young, edgeK: 0.30, w0: t * t + 0.15, w1: t * t + 0.75 });
  } return g.geo();
}
const stubGeo = (seed) => { const g = new Paint(), r = rng(seed * 17 + 5); for (let i = 0; i < CLOTH.stalks; i++) { const s = stalkAt(seed, i), h = 0.05 + r() * 0.03; g.tube([{ p: V(s.x, 0, s.z), r: 0.011, c: RA.ripe }, { p: V(s.x + s.lx * h, h, s.z + s.lz * h), r: 0.0098, c: mixc(RA.ripe, RA.stem2, 0.4), cap: RA.cut }], 5); } return g.geo(); };
/** 포기 안의 대 하나가 선 자리와 기운 방향 */
export function stalkAt(i, k) { const r = rng(hash(i, k, 907)), a = k * 2.4 + r() * 0.8, d = 0.035 + 0.085 * Math.sqrt((k + 0.4) / CLOTH.stalks); return { x: Math.cos(a) * d, z: Math.sin(a) * d, lx: Math.cos(a) * (0.06 + 0.09 * r()), lz: Math.sin(a) * (0.06 + 0.09 * r()), ry: r() * TAU, s: 0.86 + 0.24 * r(), v: k % 3 }; }

// ---- 평상·널대·까대기 (붙박이) ----
function benchGeo() {
  const g = new Paint(), w = 1.28, d = 0.80, y = YARD.bench.h || 0.42, n = 7; for (let i = 0; i < n; i++) { const z = (i + 0.5) / n * d - d / 2; bar(g, V(-w / 2 + (i % 3) * 0.008, y - 0.016, z), V(w / 2 - (i % 2) * 0.010, y - 0.016, z), d / n - 0.008, 0.032, { c: mixc(WD.mid, WD.lt, 0.25 + 0.14 * ((i * 5) % 4)), K: 7 }); }
  for (const z of [-d / 2 + 0.09, d / 2 - 0.09]) bar(g, V(-w / 2 + 0.02, y - 0.068, z), V(w / 2 - 0.02, y - 0.068, z), 0.055, 0.072, { c: WD.mid }); for (const x of [-w / 2 + 0.12, 0, w / 2 - 0.12]) bar(g, V(x, y - 0.062, -d / 2 + 0.03), V(x, y - 0.062, d / 2 - 0.03), 0.05, 0.055, { c: WD.dk });
  for (const x of [-1, 1]) for (const z of [-1, 1]) bar(g, V(x * (w / 2 - 0.10) * 1.02, 0, z * (d / 2 - 0.09) * 1.03), V(x * (w / 2 - 0.10), y - 0.035, z * (d / 2 - 0.09)), 0.075, 0.075, { c: WD.mid, up: V(0, 0, 1) }); return g.geo();
}
export const RACK = { y: 1.50 };
function rackGeo() {      // 줄기는 z 쪽으로 뻗는다 (장면에서는 ry로 돌린다)
  const g = new Paint(), L = YARD.rack.len, h = RACK.y; for (const s of [-1, 1]) { const x = s * L * 0.31 / U * 1.0, r = rng(s + 5); rod(g, [V(x, 0, 0), V(x + 0.01, h * 0.5, 0.012), V(x, h - 0.02, 0)], (t) => 0.034 - 0.007 * t, WD.mid, { n: 8, cap: WD.end }); for (const q of [-1, 1]) rod(g, [V(x, h - 0.10, 0), V(x + 0.005, h - 0.02, q * 0.045), V(x, h + 0.075, q * 0.066)], (t) => 0.019 - 0.005 * t, WD.mid, { n: 6, cap: WD.end }); void r; }
  rod(g, arc(V(-L / 2 / U * 1.0, h + 0.012, 0), V(L / 2 / U * 1.0, h - 0.004, 0), -0.014, 9), (t) => 0.021 - 0.004 * t, BB.mid, { node: 0.31, cap: BB.dk, n: 8 }); return g.geo();
}
function shedGeo(S) {      // 장면 치수(칸)로 짓는다: 서쪽이 낮은 까대기
  const g = new Paint(), P = S.posts, hW = 1.24, hE = 1.74, top = (x) => (x < S.x ? hW : hE), r = rng(9); for (const [x, z] of P) { const h = top(x); rod(g, [V(x, -0.05, z), V(x + (r() - 0.5) * 0.03, h * 0.5, z + (r() - 0.5) * 0.03), V(x, h, z)], (t) => 0.052 - 0.010 * t, mixc(WD.dk, WD.mid, 0.6), { n: 8, cap: WD.end }); geom(g, new THREE.CylinderGeometry(0.075, 0.095, 0.07, 9), mat(x, 0.02, z), col(0x8c8578)); }
  const zs = [P[0][1], P[2][1]], xs = [P[0][0], P[1][0]]; for (const x of xs) rod(g, arc(V(x, top(x), zs[0] - 0.16), V(x, top(x), zs[1] + 0.16), 0.01, 5), 0.036, WD.mid, { n: 7, cap: WD.end }); for (const z of [...zs, (zs[0] + zs[1]) / 2]) rod(g, [V(xs[0] - 0.24, hW - 0.04 + 0.05, z), V(xs[1] + 0.20, hE + 0.12, z)], 0.030, WD.mid, { n: 7, cap: WD.end });
  for (const [x, z] of P) lash(g, V(x, top(x) - 0.03, z), UP, 0.050, 0.06, ST.mid); for (const z of zs) { const s = z < S.z ? 1 : -1; rod(g, [V(xs[1], hE - 0.32, z), V(xs[1], hE - 0.03, z + s * 0.30)], 0.022, WD.dk, { n: 6 }); } return g.geo();
}

// ---- 베틀 ---- 바디가 치는 자리가 원점. 앉은이는 -z에서 +z를 본다
export const LM = { W: 0.34, seat: [0.42, -0.60], fell: [0.700, -0.135], lap: [0.672, -0.370], idle: [0.446, -0.52], reed: [-0.106, 0.052], hed: [0.726, 0.165], spr: [0.752, 0.60], beam: [0.758, 1.02], up: 0.105, dn: -0.080, roll: [1.392, 0.47], rowH: 0.0086, shoe: [0.075, -0.125] };
function frameGeo() {
  const g = new Paint(), X = 0.335;
  for (const s of [-1, 1]) {
    bar(g, V(s * X, 0.352, -0.80), V(s * X, 0.352, 1.20), 0.066, 0.094, { c: WD.mid, K: 12 });                                         // 누운다리
    bar(g, V(s * X, 0, -0.70), V(s * X, 0.31, -0.68), 0.062, 0.070, { up: V(0, 0, 1) }); bar(g, V(s * X, 0, 1.10), V(s * X, 0.31, 1.07), 0.062, 0.070, { up: V(0, 0, 1) });
    bar(g, V(s * X, 0.395, 0.505), V(s * X, 1.455, LM.roll[1]), 0.056, 0.078, { up: V(0, 0, 1), K: 7 });                                 // 선다리
    bar(g, V(s * X, 0.32, 0.86), V(s * X, 0.74, 0.515), 0.040, 0.046, { c: WD.dk, up: V(0, 0, 1) });                                     // 버팀대
    bar(g, V(s * 0.285, 0.39, 1.02), V(s * 0.285, LM.beam[0] - 0.045, 1.02), 0.044, 0.060, { up: V(0, 0, 1) });                          // 도투마리 괴는 기둥
    slab(g, s * X, 0.399, 0.505, 0.095, 0.02, 0.12, { c: WD.dk }); for (const z of [-0.45, 0.10, 0.80]) geom(g, new THREE.CylinderGeometry(0.010, 0.012, 0.020, 6), mat(s * (X + 0.036), 0.352, z, 0, 0, Math.PI / 2), WD.edge);
  }
  slab(g, 0, 0.394, LM.seat[1], 0.80, 0.030, 0.27, { c: mixc(WD.mid, WD.lt, 0.5), K: 7 }); for (const z of [-0.72, 0.52, 1.08]) bar(g, V(-X, 0.15, z), V(X, 0.15, z), 0.042, 0.050, { c: WD.dk }); bar(g, V(-X, 0.98, 0.487), V(X, 0.98, 0.487), 0.036, 0.044, { c: WD.dk });
  // 비경이: 세모지게 얽은 막대 셋이 날실을 벌려 준다
  { const [y, z] = LM.spr, A = [[y + 0.012, z - 0.002], [y - 0.070, z - 0.062], [y - 0.070, z + 0.062]]; for (const [b, c] of A) rod(g, [V(-0.235, b, c), V(0.235, b, c)], 0.0095, BB.mid, { n: 7, cap: BB.dk }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const [a, b] = A[i], [c, d] = A[(i + 1) % 3]; rod(g, [V(s * 0.215, a, b), V(s * 0.215, c, d)], 0.0065, WD.lt, { n: 5 }); } }
  // 눌림대: 날실을 아래로 눌러 준다
  rod(g, [V(-0.24, LM.hed[0] - 0.032, 0.315), V(0.24, LM.hed[0] - 0.032, 0.315)], 0.010, BB.mid, { node: 0.16, cap: BB.dk }); for (const s of [-1, 1]) cord(g, [V(s * 0.232, LM.hed[0] - 0.032, 0.315), V(s * 0.29, 0.52, 0.33), V(s * 0.325, 0.40, 0.34)], 0.0036, ST.mid);
  // 도투마리: 날실을 감은 H꼴 널. 켜마다 댓가지를 끼웠다
  { const [y, z] = LM.beam; for (const s of [-1, 1]) { bar(g, V(s * 0.205, y - 0.115, z - 0.005), V(s * 0.205, y + 0.125, z + 0.005), 0.030, 0.165, { up: V(0, 0, 1), c: mixc(WD.mid, WD.lt, 0.4) }); rod(g, [V(s * 0.215, y, z), V(s * 0.315, y, z)], 0.017, WD.mid, { n: 8, cap: WD.end }); }
    const n = 26, base = g.P.length / 3, R = 0.056; for (let i = 0; i <= n; i++) { const h = i / n * TAU, q = 1 + 0.10 * Math.cos(h * 2); for (let k = 0; k <= 16; k++) { const x = (k / 16 - 0.5) * 0.352, e = 1 - 0.10 * Math.pow(Math.abs(k / 8 - 1), 6); g.v(x, y + Math.sin(h) * R * q * e, z + Math.cos(h) * R * 1.12 * q * e, dim(mixc(CO.mid, CO.lt, 0.4), 0.90 + 0.10 * Math.sin(k * 2.9 + i * 0.2) + 0.05 * Math.sin(i * 1.7)), 0); } if (i < n) for (let k = 0; k < 16; k++) { const p = base + i * 17 + k; g.I.push(p, p + 17, p + 1, p + 1, p + 17, p + 18); } } for (let i = 0; i < 5; i++) { const h = i * 1.25 + 0.4; rod(g, [V(-0.19, y + Math.sin(h) * 0.062, z + Math.cos(h) * 0.068), V(0.19, y + Math.sin(h) * 0.062, z + Math.cos(h) * 0.068)], 0.0034, BB.lt, { n: 4 }); } }
  return g.geo();
}
/** 용두머리: 앞으로 눈썹대 둘, 뒤로 굽은 신나무. 축이 원점 */
function rollGeo() {
  const g = new Paint(); rod(g, [V(-0.42, 0, 0), V(-0.18, 0, 0), V(0.18, 0, 0), V(0.42, 0, 0)], (t) => 0.043 + 0.008 * Math.sin(Math.PI * t), mixc(WD.mid, WD.lt, 0.35), { n: 12, cap: WD.end }); for (const s of [-1, 1]) { rod(g, [V(s * 0.145, 0.02, 0.03), V(s * 0.145, 0.050, -0.10), V(s * 0.140, 0.056, -0.22), V(s * 0.135, 0.036, -0.335)], (t) => 0.017 - 0.006 * t, WD.lt, { n: 7, cap: WD.end }); lash(g, V(s * 0.145, 0.0, 0), V(1, 0, 0), 0.052, 0.045, ST.mid); }
  rod(g, [V(0, 0.02, -0.02), V(0, 0.115, 0.16), V(0, 0.165, 0.36), V(0, 0.120, 0.56), V(0, 0.010, 0.70), V(0, -0.100, 0.765)], (t) => 0.024 - 0.012 * t, WD.mid, { n: 8, cap: WD.end }); lash(g, V(0, -0.086, 0.757), V(0, 0.85, -0.5).normalize(), 0.013, 0.03, ST.mid); return g.geo();
}
const TIP = V(0, -0.100, 0.765), BROW = [0.036, -0.335];
/** 잉앗대와 잉아: 잉앗대가 원점. 실고리가 아래로 드리워 한 켜의 날실을 쥔다 */
function heddleGeo() {
  const g = new Paint(); rod(g, [V(-0.225, 0, 0), V(0.225, 0, 0)], 0.0085, BB.mid, { n: 7, cap: BB.dk }); const n = 34; for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * LM.W * 0.98, w = 0.0016, b = g.P.length / 3, c = i % 2 ? CO.lt : CO.mid; for (const [px, y, z] of [[x - w, 0.004, 0.009], [x + w, 0.004, 0.009], [x - w, -HED, 0.0], [x + w, -HED, 0.0], [x - w, 0.004, -0.009], [x + w, 0.004, -0.009]]) g.v(px, y, z, c, 0); g.I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 4, b + 2, b + 5, b + 5, b + 2, b + 3); } return g.geo();
}
const HED = 0.125;
/** 바디집과 바디: 위아래 테 사이에 가는 댓살이 촘촘하다. 아래 테가 원점 */
function reedGeo() {
  const g = new Paint(); bar(g, V(-0.235, -0.044, 0), V(0.235, -0.044, 0), 0.030, 0.026, { c: mixc(WD.mid, WD.lt, 0.6) }); bar(g, V(-0.235, 0.052, 0), V(0.235, 0.052, 0), 0.032, 0.030, { c: mixc(WD.mid, WD.lt, 0.6) }); for (const s of [-1, 1]) bar(g, V(s * 0.212, -0.05, 0), V(s * 0.212, 0.06, 0), 0.020, 0.020, { up: V(0, 0, 1), c: WD.mid });
  const n = 44; for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (LM.W + 0.04), w = 0.0014, b = g.P.length / 3; for (const [px, y, z] of [[x - w, -0.034, 0], [x + w, -0.034, 0], [x - w, 0.040, 0], [x + w, 0.040, 0]]) g.v(px, y, z, BB.lt, 0); g.I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } return g.geo();
}
/** 북: 배처럼 깎은 나무 속에 씨실 꾸리 */
function shuttleGeo() {
  const g = new Paint(), n = 14, K = 10, L = 0.235, b0 = g.P.length / 3, C1 = col(0x9a5a2c), C2 = col(0xd09a58); for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, e = Math.pow(1 - Math.pow(Math.abs(u), 2.3), 0.62), w = 0.0275 * e + 0.0006, h = 0.0190 * e + 0.0006, hol = Math.abs(u) < 0.56 ? 0.72 * Math.pow(1 - Math.pow(Math.abs(u) / 0.56, 4), 0.5) : 0; for (let k = 0; k < K; k++) { const a = k / K * TAU, s = Math.sin(a), y = s * h * (s > 0.5 ? 1 - hol : 1) + 0.010 * u * u; g.v(u * L / 2, y, Math.cos(a) * w, mixc(C1, C2, clamp(0.35 + 0.5 * s + 0.2 * Math.sin(u * 9 + k), 0, 1)), 0); } if (i < n) for (let k = 0; k < K; k++) { const p = b0 + i * K + k, q = b0 + i * K + (k + 1) % K; g.I.push(p, p + K, q, q, p + K, q + K); } }
  g.tube([{ p: V(-0.056, 0.008, 0), r: 0.002, c: CO.mid }, { p: V(-0.045, 0.008, 0), r: 0.0125, c: CO.lt }, { p: V(0.030, 0.008, 0), r: 0.0135, c: CO.mid }, { p: V(0.056, 0.008, 0), r: 0.003, c: CO.lt }], 9); return g.geo();
}
/** 끌신: 발에 꿰는 짚신. 끈이 뒤로 신나무까지 간다 */
function shoeGeo() { const g = new Paint(), n = 14, b = g.P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) { const u = i / n, z = (u - 0.42) * 0.27, w = 0.046 * Math.pow(Math.sin(Math.PI * clamp(u * 0.93 + 0.035, 0, 1)), 0.45); for (const s of [-1, 0, 1]) g.v(s * w, j ? 0.017 : 0.002, z, mixc(ST.dk, ST.lt, (i % 2) * 0.7 + 0.15), 0); } for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const p = b + j * (n + 1) * 3 + i * 3 + k; j ? g.I.push(p, p + 3, p + 1, p + 1, p + 3, p + 4) : g.I.push(p, p + 1, p + 3, p + 1, p + 4, p + 3); } for (const s of [-1, 1]) cord(g, [V(0, 0.018, 0.135), V(s * 0.030, 0.050, 0.075), V(s * 0.046, 0.030, 0.0), V(s * 0.040, 0.030, -0.09)], 0.0055, ST.lt); cord(g, [V(-0.045, 0.036, 0.03), V(-0.025, 0.075, 0.035), V(0.025, 0.075, 0.035), V(0.045, 0.036, 0.03)], 0.0065, ST.mid); return g.geo(); }
/** 말코와 부티: 앉은이 허리에 걸어 날실을 당긴다 */
function lapGeo() {
  const g = new Paint(), [y, z] = LM.lap; rod(g, [V(-0.245, y - 0.004, z), V(0.245, y - 0.004, z)], 0.0195, mixc(WD.mid, WD.lt, 0.5), { n: 9, cap: WD.end }); for (const s of [-1, 1]) { lash(g, V(s * 0.222, y - 0.004, z), V(1, 0, 0), 0.021, 0.022, CO.mid); cord(g, [V(s * 0.222, y - 0.004, z - 0.010), V(s * 0.232, y - 0.012, z - 0.12), V(s * 0.205, y - 0.004, z - 0.235)], 0.0058, CO.mid); }
  const n = 14, b = g.P.length / 3, R = [0.196, 0.158]; for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI, x = -Math.cos(a) * R[0], q = z - 0.235 + Math.sin(a) * R[1]; for (let j = 0; j < 5; j++) { const v = j / 4; g.v(x * 1.02, y - 0.055 + v * 0.105, q, j % 2 ? col(0xb5523a) : col(0xe8d8b0), 0); } if (i < n) for (let j = 0; j < 4; j++) { const p = b + i * 5 + j; g.I.push(p, p + 1, p + 5, p + 1, p + 6, p + 5); } } return g.geo();
}

// ---- 쪽독 ---- 
function vatGeo() {
  const g = new Paint(), L = [[0.001, 0.0, CY.dk], [0.150, 0.0, CY.dk], [0.172, 0.03, CY.dk], [0.232, 0.17, CY.mid], [0.262, 0.31, CY.glaze], [0.258, 0.42, CY.glaze], [0.232, 0.50, CY.mid], [0.226, 0.515, CY.mid], [0.246, 0.530, CY.hi], [0.250, 0.546, CY.hi], [0.238, 0.556, CY.hi], [0.218, 0.550, CY.mid], [0.212, 0.52, CY.dk], [0.226, 0.44, CY.dk], [0.200, 0.36, CY.dk]]; g.lathe(V(), UP, L.map(([r, y, c], j) => [r, y, (h) => { const wave = y > 0.28 && y < 0.42 ? clamp(1 - Math.abs(y - 0.35 - 0.02 * Math.sin(h * 7)) / 0.035, 0, 1) * 0.5 : 0; return dim(mixc(c, CY.hi, wave), 1 + 0.08 * Math.sin(h * 3 + j) + 0.05 * Math.sin(h * 13 + j * 3)); }]), 36); return g.geo();
}
/** 태모시 한 타래: 긴 가닥을 널대에 걸쳐 놓은 것 (흰 바탕, 빛깔은 따로) */
function hankGeo(seed = 1) {
  const g = new Paint(), r = rng(seed * 71 + 3), n = 15; for (let i = 0; i < n; i++) { const x0 = (i / (n - 1) - 0.5) * 0.17 + (r() - 0.5) * 0.012, w = 0.0062 + r() * 0.0035, La = 0.50 + r() * 0.16, Lb = 0.46 + r() * 0.18, k = 0.82 + 0.26 * r(), ph = r() * 9, pts = []; for (let j = 6; j >= 0; j--) pts.push([-1, j / 6 * La]); pts.push([0, 0]); for (let j = 1; j <= 6; j++) pts.push([1, j / 6 * Lb]); const b = g.P.length / 3; pts.forEach(([s, d], j) => { const z = s * (0.022 + 0.018 * Math.sqrt(d)) + 0.006 * Math.sin(d * 9 + ph), y = (s ? 0 : 0.022) - d + (s && d < 0.01 ? 0.016 : 0), xx = x0 * (1 - 0.35 * Math.min(1, d * 1.6)) + 0.010 * Math.sin(d * 7 + ph), tw = 0.6 * Math.sin(d * 8 + ph * 2); for (const q of [-1, 1]) g.v(xx + q * w * Math.cos(tw), y, z + q * w * Math.sin(tw), dim([1, 1, 1], k * (0.90 + 0.10 * Math.sin(d * 23 + q + ph))), Math.min(1.6, d * 2.2)); if (j) g.I.push(b + j * 2 - 2, b + j * 2 - 1, b + j * 2, b + j * 2 - 1, b + j * 2 + 1, b + j * 2); }); } return g.geo();
}

/** C = { kit, nearFade, track, burst, puff, groundY(x, z), MOBILE, time } */
export function createLoomScene(C) {
  const { kit, nearFade, track, groundY, MOBILE, time } = C, root = new THREE.Group(); root.visible = false;
  const food = () => kit.herbMat(), leaf = () => kit.herbMat(false, 0.85), mesh = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; return o; };
  const wet = nearFade(track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0, side: THREE.DoubleSide }), 0.9));

  // ---- 붙박이 (집·돌과 함께 마을에 놓인다) ----
  function still() {
    const g = new THREE.Group(), at = (K, o) => { const q = new THREE.Group(); q.position.set(K.x, groundY(K.x, K.z), K.z); q.rotation.y = K.ry; q.scale.setScalar(U); q.add(o); g.add(q); return q; }; at(YARD.bench, mesh(benchGeo(), food())); at(YARD.rack, mesh(rackGeo(), food()));
    { const S = YARD.shed, q = new THREE.Group(), y = groundY(S.x, S.z); q.position.y = y; q.add(mesh(shedGeo(S), food())); const w = S.posts[1][0] - S.posts[0][0], rf = kit.roof(S.posts[2][1] - S.posts[0][1], 2 * w, 0.50, 'thatch', { sides: [1], over: 0.26, gable: 0.30, seed: 5 }); rf.rotation.y = -Math.PI / 2; rf.position.set(S.posts[1][0] + 0.04, 1.24 + 0.10, S.z); q.add(rf); g.add(q); } return g;
  }

  // ---- 움직이는 것 ----
  const O = {}; let built = false;
  function build() {
    built = true; const N = YARD.patch.length * CLOTH.stalks;
    // 모시밭: 대 셋 꼴 × 낱개
    O.stalk = [0, 1, 2].map((v) => { const m = new THREE.InstancedMesh(stalkGeo(v + 1, MOBILE), leaf(), Math.ceil(N / 3) + YARD.patch.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; root.add(m); return m; });
    O.stub = YARD.patch.map(([x, z], i) => { const m = mesh(stubGeo(i), food(), false); m.position.set(x, groundY(x, z), z); m.scale.setScalar(U); root.add(m); return m; });
    // 베틀
    const L = O.loom = new THREE.Group(), K = YARD.loom; L.position.set(K.x, groundY(K.x, K.z), K.z); L.rotation.y = K.ry; L.scale.setScalar(U); root.add(L); L.add(mesh(frameGeo(), food())); O.roll = mesh(rollGeo(), food()); O.roll.position.set(0, ...LM.roll); L.add(O.roll); O.heddle = mesh(heddleGeo(), food()); L.add(O.heddle); O.reed = mesh(reedGeo(), food()); L.add(O.reed); O.shuttle = mesh(shuttleGeo(), food()); L.add(O.shuttle); O.shoe = mesh(shoeGeo(), food()); L.add(O.shoe); O.lap = mesh(lapGeo(), food()); L.add(O.lap);
    { const g = new Paint(); cord(g, arc(V(0, 0, 0), V(0, 1, 0), 0, 6), 0.0055, ST.mid); O.pull = mesh(g.geo(), food()); L.add(O.pull); const q = new Paint(); cord(q, arc(V(0, 0, 0), V(0, 1, 0), 0, 4), 0.0032, CO.mid); const cg = q.geo(); O.brow = [-1, 1].map(() => { const m = mesh(cg, food(), false); L.add(m); return m; }); }
    // 쪽독
    { const K = YARD.vat, g = O.vat = new THREE.Group(); g.position.set(K.x, groundY(K.x, K.z), K.z); g.rotation.y = K.ry; g.scale.setScalar(U); g.add(mesh(vatGeo(), wet)); root.add(g); }
    // 널어 둔 태모시
    { const K = YARD.rack; O.hank = new THREE.InstancedMesh(hankGeo(3), food(), CLOTH.tae); O.hank.castShadow = O.hank.receiveShadow = true; O.hank.frustumCulled = false; O.hank.count = 0; const g = new THREE.Group(); g.position.set(K.x, groundY(K.x, K.z), K.z); g.rotation.y = K.ry; g.scale.setScalar(U); g.add(O.hank); root.add(g); }
  }
  let patchKey = '', hankKey = '';
  const cA = new THREE.Color();
  /** 모시밭: 자란 만큼 크고, 벤 자리는 그루만 남는다. work = 베는 포기의 몸짓 { i, g 쥔 수, cut } */
  function field(c, work) {
    const key = c.stand.map((p) => p.n + ',' + p.age).join('|'); if (!work && key === patchKey) return; patchKey = work ? '' : key; const n = [0, 0, 0];
    c.stand.forEach((p, i) => { const [x, z] = YARD.patch[i], y = groundY(x, z), gr = growOf(p), left = p.n; O.stub[i].visible = p.n < CLOTH.stalks; for (let k = 0; k < CLOTH.stalks; k++) { const young = p.n === 0, h = young ? 0.10 + 0.32 * Math.min(1, p.age / CLOTH.young) : gr; if (!young && k >= left) continue; if (young && p.age === 0) continue; const s = stalkAt(i, k), S = U * s.s; Q1.setFromEuler(E1.set(s.lz, s.ry, -s.lx, 'YXZ')); T1.set(s.lz, 0, -s.lx); Q1.setFromUnitVectors(UP, T2.set(s.lx, 1, s.lz).normalize()); Q1.multiply(new THREE.Quaternion().setFromAxisAngle(UP, s.ry)); M4.compose(T3.set(x + s.x * U, y, z + s.z * U), Q1, T4.set(S * (0.55 + 0.45 * h), S * h, S * (0.55 + 0.45 * h))); O.stalk[s.v].setMatrixAt(n[s.v]++, M4); } });
    O.stalk.forEach((m, v) => { m.count = n[v]; m.instanceMatrix.needsUpdate = true; m.visible = n[v] > 0; });
  }
  function rack(c) {
    const L = c.tae.filter((t) => t.hang), key = L.map((t) => t.w + ':' + t.wet).join('|'); if (key === hankKey) return; hankKey = key; O.hank.count = L.length; O.hank.visible = L.length > 0; L.forEach((t, i) => { const x = ((i + 0.5) / CLOTH.tae - 0.5) * YARD.rack.len / U * 0.86; M4.makeTranslation(x, RACK.y + 0.012, 0); O.hank.setMatrixAt(i, M4); const k = dim(rawTone(t.w), t.wet ? 0.78 : 1); O.hank.setColorAt(i, cA.setRGB(...k)); }); O.hank.instanceMatrix.needsUpdate = true; if (O.hank.instanceColor) O.hank.instanceColor.needsUpdate = true;
  }

  const span = (o, a, b) => { o.position.copy(a); T4.copy(b).sub(a); const l = T4.length(); o.quaternion.setFromUnitVectors(UP, T4.divideScalar(l || 1)); o.scale.set(1, l, 1); };
  /** 베틀 움직임. w = { h 잉아 들림 0~1, r 바디 자리 0(친 자리)~1, x 북, foot } */
  const V0 = V(), V1 = V();
  function loom(c, w) {
    const h = w.h, lift = lerp(LM.dn, LM.up, h), rz = lerp(LM.reed[0], LM.reed[1], w.r), a = (lift - LM.dn) / 0.335; O.roll.rotation.x = a; const hy = LM.hed[0] + lift + HED; O.heddle.position.set(0, hy, LM.hed[1]); const y0 = LM.fell[0] + (LM.hed[0] - LM.fell[0]) * (rz - LM.fell[1]) / (LM.hed[1] - LM.fell[1]); O.reed.position.set(0, y0, rz); O.reed.rotation.x = -0.10 - 0.10 * (1 - w.r);
    O.shuttle.position.set(w.x, y0 + 0.012, w.sz ?? 0.0); O.shuttle.rotation.set(0, 0, w.roll || 0); const fz = lerp(0.215, 0.0, h); O.shoe.position.set(-0.095, 0.0, fz); O.shoe.rotation.x = 0; V0.copy(TIP).applyAxisAngle(V1.set(1, 0, 0), a).add(T1.set(0, ...LM.roll)); span(O.pull, V0, V1.set(-0.085, 0.045, fz - 0.10)); O.brow.forEach((o, i) => { const s = i ? 1 : -1; V0.set(s * 0.135, BROW[0], BROW[1]).applyAxisAngle(V1.set(1, 0, 0), a).add(T1.set(0, ...LM.roll)); span(o, V0, V1.set(s * 0.17, hy + 0.004, LM.hed[1])); });
  }

  /** s 상태, a = cloth.js가 넘기는 것 */
  function sync(s, dt, cam, a, lum = 1) {
    const c = s.cloth, near = c && Math.hypot(2.2 - cam.x, 11 - cam.z) < (MOBILE ? 17 : 24); root.visible = !!near; if (!near) return; if (!built) build(); void lum; void time; void a; field(c, null); rack(c); O.loom.visible = !!c.have; O.vat.visible = !!c.vat; if (c.have) loom(c, { h: 0, r: 1, x: -0.255 });
  }
  function reset() { patchKey = hankKey = ''; }
  return { root, still, sync, reset, O, get ripe() { return ripeOf; } };
}
