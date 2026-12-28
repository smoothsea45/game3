// 의식주 — 길쌈 마당 3D (그리기만: s.cloth를 읽어 맞춘다). 규칙 cloth.mjs, 화면·손맛 cloth.js
// 치수는 미터(저마다의 자리가 원점, x = 앉은이 왼쪽, z = 앉은이 앞), 장면에는 U배
import * as THREE from 'three';
import { YARD, CLOTH } from './data.mjs';
import { U } from './gather.mjs';
import { growOf, seatOf } from './cloth.mjs';
import { brush } from './herbs.js';
import { craft } from './cookkit.js';
import { rng, hash } from './world.mjs';

const { Paint } = brush, { geom, mat } = craft, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const col = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const M4 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), E1 = new THREE.Euler(), T1 = V(), T2 = V(), T3 = V(), T4 = V();

// ---- 빛깔 ----
const WD = { dk: col(0x5e4430), mid: col(0x8a6846), lt: col(0xb48e62), edge: col(0xdcbb8a), end: col(0xc8a474) }, BB = { dk: col(0x9c7a50), mid: col(0xc4a274), lt: col(0xe4cba0) }, PT = { teal: col(0x2f6f78), teal2: col(0x4f97a0), gold: col(0xd6a23c), gold2: col(0xf2cf78), red: col(0xa8483a), cream: col(0xeadfc2), iron: col(0x4a4a50), iron2: col(0x767880) }, ST = { dk: col(0xa07a3c), mid: col(0xcfa95e), lt: col(0xecd08e) }, CO = { dk: col(0xb8a684), mid: col(0xe2d4b4), lt: col(0xf7eed8) };
// 쐐기풀: 짙은 풀빛 톱니 잎, 여문 밑동은 붉은 갈색
const RA = { leaf: col(0x4a7a30), leaf2: col(0x7aa844), rib: col(0xa4c67c), young: col(0xa2cc6a), stem: col(0x86a05a), stem2: col(0x7c7c4c), ripe: col(0x845634), cut: col(0xe6e8c8), cat: col(0xbcc284) };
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

// ---- 쐐기풀 ---- 네모진 곧은 대에 톱니 잎이 둘씩 마주나고, 층마다 엇갈려 열십자로 돈다. 위쪽 잎겨드랑이에는 실 같은 꽃이 늘어진다. 다 익으면 밑동이 갈색으로 여물고 아랫잎이 진다
const RH = 1.52;
/** 한 대. ripe 0~1 = 밑동이 여문 만큼 (잎 진 자리는 마디로 남는다) */
function stalkGeo(seed, lite = false) {
  const far = [], g = new Paint(), r = rng(seed * 131 + 7), bx = (r() - 0.5) * 0.10, bz = (r() - 0.5) * 0.10, at = (t) => V(bx * Math.sin(t * 2.6), RH * t, bz * Math.sin(t * 2.2)), pts = []; const N = lite ? 4 : 6;
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push({ p: at(t), r: 0.0105 * (1 - 0.62 * t), c: mixc(mixc(RA.ripe, RA.stem2, ease((t - 0.10) / 0.30)), RA.stem, clamp((t - 0.45) * 2, 0, 1)), cap: RA.cut, w: t * t * 1.3 }); } g.tube(pts, lite ? 4 : 5);
  const m = lite ? 5 : 6, n = m * 2; for (let i = 0; i < n; i++) {
    const lv = i >> 1, t = 0.30 + 0.69 * Math.pow(lv / (m - 1), 0.90), p = at(t), a = seed + lv * Math.PI / 2 + (i % 2) * Math.PI + (r() - 0.5) * 0.24, L = (0.178 - 0.100 * Math.pow(Math.max(0, t - 0.40) / 0.60, 1.5)) * (0.90 + 0.20 * r()), d = V(Math.cos(a), 0, Math.sin(a)), e = 0.55 + 0.35 * t, pe = 0.062 * (1.15 - 0.6 * t), q = p.clone().addScaledVector(d, pe * Math.cos(e)).addScaledVector(UP, pe * Math.sin(e)), top = clamp((t - 0.72) / 0.28, 0, 1), c0 = mixc(RA.leaf, RA.leaf2, 0.10 + 0.30 * r() + 0.45 * top), c1 = mixc(c0, RA.young, 0.12 + 0.45 * top);
    if (!lite && t > 0.5 && t < 0.97) for (const s of [-0.5, 0.5]) { const b = a + s, u = V(Math.cos(b), 0, Math.sin(b)), h = 0.050 + 0.030 * r(), w = t * t; g.tube([0, 1, 2, 3].map((k) => ({ p: p.clone().addScaledVector(u, 0.006 + 0.026 * Math.sqrt(k / 3)).add(V(0, 0.006 * k - h * (k / 3) ** 2, 0)), r: k === 0 ? 0.0012 : 0.0026, c: dim(RA.cat, k % 2 ? 0.86 : 1.08), w: w + k * 0.12 })), 3, false); }      // 늘어진 꽃
    g.tube([{ p, r: 0.0032, c: RA.stem, w: t * t }, { p: q, r: 0.0026, c: RA.rib, w: t * t + 0.1 }], 3, false);
    g.leaf(q, d, e - 0.35 - 0.5 * (1 - t), L, (u) => L * 0.330 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(u, 0.54) * 0.99 + 0.010, 0, 1)), 0.92) + 0.0010, { rows: lite ? 6 : 9, serr: true, tooth: 0.17, lobe: 0.10, droop: 1.05, fold: 0.22, wave: 0.004, ph: i, c0, c1, edge: RA.young, edgeK: 0.22, rib: lite ? null : RA.rib, w0: t * t + 0.15, w1: t * t + 0.75 }); far.push([q, d, e - 0.35 - 0.5 * (1 - t), L, c0, mixc(c1, RA.young, 0.2), t * t]);
  }
  // 멀리서와 그림자에 쓰는 성긴 모습(번호 뒤쪽): 세모 대 + 잎마다 마름모 하나
  const main = g.I.length; g.tube([0, 2, 4].map((i) => pts[Math.round(i / 4 * N)]), 3, false);
  for (const [q, d, e, L, c0, c1, w] of far) { const sx = -d.z, sz = d.x, W = L * 0.40, y = (u) => L * (Math.sin(e) * u - 0.50 * u * u), h = (u) => L * u * (0.55 + 0.45 * Math.cos(e)), v = (u, s, c, k) => g.v(q.x + d.x * h(u) + sx * W * s, q.y + y(u) + (s ? 0.10 * L : 0), q.z + d.z * h(u) + sz * W * s, c, w + k), a = v(0, 0, c0, 0.15), b = v(0.42, -1, c1, 0.4), c = v(0.42, 1, c1, 0.4), t = v(0.97, 0, c1, 0.75); g.I.push(a, t, b, a, c, t); }
  const G = g.geo(); G.setDrawRange(0, main); G.userData.far = [main, g.I.length - main]; return G;
}
const stubGeo = (seed) => { const g = new Paint(), r = rng(seed * 17 + 5); for (let i = 0; i < CLOTH.stalks; i++) { const s = stalkAt(seed, i), h = 0.05 + r() * 0.03; g.tube([{ p: V(s.x, 0, s.z), r: 0.011, c: RA.ripe }, { p: V(s.x + s.lx * h, h, s.z + s.lz * h), r: 0.0098, c: mixc(RA.ripe, RA.stem2, 0.4), cap: RA.cut }], 5); } return g.geo(); };
/** 포기 안의 대 하나가 선 자리와 기운 방향 */
export function stalkAt(i, k) { const r = rng(hash(i, k, 907)), a = k * 2.4 + r() * 0.8, d = 0.035 + 0.085 * Math.sqrt((k + 0.4) / CLOTH.stalks); return { x: Math.cos(a) * d, z: Math.sin(a) * d, lx: Math.cos(a) * (0.06 + 0.09 * r()), lz: Math.sin(a) * (0.06 + 0.09 * r()), ry: r() * TAU, s: 0.86 + 0.24 * r(), v: k % 3 }; }

// ---- 작업대·건조대 ---- (작업대와 헛간은 마을 재질로 짓는다: createLoomScene의 still)
export const RACK = { y: 1.50 };
function rackGeo() {      // 줄기는 z 쪽으로 뻗는다 (장면에서는 ry로 돌린다)
  const g = new Paint(), L = YARD.rack.len, h = RACK.y; for (const s of [-1, 1]) { const x = s * L * 0.31 / U * 1.0, r = rng(s + 5); rod(g, [V(x, 0, 0), V(x + 0.01, h * 0.5, 0.012), V(x, h - 0.02, 0)], (t) => 0.034 - 0.007 * t, WD.mid, { n: 8, cap: WD.end }); for (const q of [-1, 1]) rod(g, [V(x, h - 0.10, 0), V(x + 0.005, h - 0.02, q * 0.045), V(x, h + 0.075, q * 0.066)], (t) => 0.019 - 0.005 * t, WD.mid, { n: 6, cap: WD.end }); void r; }
  rod(g, arc(V(-L / 2 / U * 1.0, h + 0.012, 0), V(L / 2 / U * 1.0, h - 0.004, 0), -0.014, 9), (t) => 0.021 - 0.004 * t, BB.mid, { cap: BB.dk, n: 8 }); for (const s of [-1, 1]) for (const [dx, dz] of [[0.14, 0], [-0.14, 0], [0, 0.15], [0, -0.15]]) rod(g, [V(s * L * 0.31 / U + dx, -0.01, dz), V(s * L * 0.31 / U + dx * 0.4, 0.05, dz * 0.4), V(s * L * 0.31 / U, 0.24, 0)], 0.015, WD.dk, { n: 6 }); return g.geo();
}
// ---- 베틀 ---- 바디가 치는 자리가 원점. 앉은이는 -z에서 +z를 본다. 네 기둥 틀 위에서 바퀴 둘이 돌며 잉아를 들고, 발판이 바퀴를 당긴다
export const LM = { W: 0.34, X: 0.36, seat: [0.42, -0.60], fell: [0.700, -0.135], lap: [0.672, -0.370], reed: [-0.106, 0.052], hed: [0.726, 0.165], spr: [0.752, 0.60], beam: [0.758, 1.02], up: 0.105, dn: -0.080, roll: [1.392, 0.47], rowH: 0.0086, wheel: 0.250, tread: { x: -0.10, y: 0.060, z: 0.98, L: 1.0, up: 0.066, dn: -0.026 }, arm: [0.55, -0.027] };
/** 깎은 구슬 꼭지 */
function knob(g, p, r, c, d = UP) { g.lathe(p, d, [[r * 0.55, 0, dim(c, 0.7)], [r * 0.72, r * 0.18, c], [r * 0.42, r * 0.42, dim(c, 0.72)], [r * 0.80, r * 0.80, c], [r, r * 1.35, mixc(c, [1, 1, 0.9], 0.18)], [r * 0.78, r * 1.92, mixc(c, [1, 1, 0.9], 0.30)], [r * 0.30, r * 2.24, c], [0.0005, r * 2.34, c]], 14); return g; }
/** 여덟 갈래 별 문장: 가운데 p, 보는 쪽 ±x 또는 z */
function star8(g, p, R, c, ax = 'z', s = 1) { const b = g.P.length / 3, N = 16, put = (a, r, h, k) => { const u = Math.sin(a) * r, v = Math.cos(a) * r; ax === 'z' ? g.v(p.x + u, p.y + v, p.z + h * s, dim(c, k), 0) : g.v(p.x + h * s, p.y + v, p.z + u, dim(c, k), 0); }; put(0, 0, R * 0.20, 1.18); for (let i = 0; i < N; i++) put(i / N * TAU, i % 4 === 0 ? R : i % 2 === 0 ? R * 0.62 : R * 0.27, i % 2 ? R * 0.10 : 0.001, i % 2 ? 0.86 : 1.04); for (let i = 0; i < N; i++) { const q = b + 1 + i, r = b + 1 + (i + 1) % N; (ax === 'z') === (s > 0) ? g.I.push(b, r, q) : g.I.push(b, q, r); } return g; }
function frameGeo() {
  const g = new Paint(), X = LM.X, FZ = LM.lap[1], CZ = LM.roll[1], BZ = LM.beam[1], Zu = V(0, 0, 1);
  for (const s of [-1, 1]) {
    const x = s * X; bar(g, V(x, 0, CZ), V(x, 1.475, CZ), 0.072, 0.084, { up: Zu, K: 9 }); bar(g, V(x, 0, FZ), V(x, 0.700, FZ), 0.064, 0.068, { up: Zu }); bar(g, V(x, 0, BZ), V(x, 0.830, BZ), 0.066, 0.070, { up: Zu });      // 기둥 셋
    knob(g, V(x, 1.475, CZ), 0.034, PT.gold); knob(g, V(x, 0.830, BZ), 0.027, PT.gold); for (const [z, w] of [[CZ, 0.100], [FZ, 0.090], [BZ, 0.092]]) slab(g, x, 0, z, w, 0.045, w * 1.08, { c: WD.dk });
    bar(g, V(x, 0.150, FZ), V(x, 0.150, BZ), 0.040, 0.072, { K: 8 }); bar(g, V(x, 0.575, FZ), V(x, 0.575, BZ), 0.044, 0.096, { c: PT.teal, edge: PT.teal2, K: 10, end: WD.end });      // 옆 가로대: 위는 물빛으로 칠했다
    for (const [a, b] of [[CZ + 0.03, BZ - 0.02], [CZ - 0.03, FZ + 0.02]]) { const L = []; for (let i = 0; i <= 8; i++) { const t = i / 8; L.push(V(x, lerp(0.17, 0.55, Math.pow(t, 1.7)), lerp(a, b, Math.pow(t, 0.78)))); } rod(g, L, (t) => 0.021 - 0.005 * Math.sin(Math.PI * t), WD.lt, { n: 7 }); const M = []; for (let i = 0; i <= 8; i++) { const t = i / 8; M.push(V(x, lerp(0.17, 0.55, Math.pow(t, 1.7)), lerp(b, a, Math.pow(t, 0.78)))); } rod(g, M, (t) => 0.021 - 0.005 * Math.sin(Math.PI * t), WD.mid, { n: 7 }); }
    for (const z of [0.05, 0.75]) star8(g, V(x + s * 0.0235, 0.575, z), 0.030, PT.gold, 'x', s); star8(g, V(x + s * 0.0375, 1.10, CZ), 0.034, PT.gold, 'x', s); star8(g, V(x - 0, 1.10, CZ - 0.0435), 0.026, PT.gold, 'z', -1);
    { const L = []; for (let i = 0; i <= 6; i++) { const t = i / 6; L.push(V(s * lerp(X - 0.02, 0.10, Math.pow(t, 0.7)), lerp(1.24, 1.425, Math.pow(t, 1.6)), CZ)); } rod(g, L, 0.017, WD.mid, { n: 7 }); }      // 위 버팀
    bar(g, V(x, 0.600, LM.spr[1]), V(x, 0.755, LM.spr[1]), 0.040, 0.050, { up: Zu, c: WD.dk }); bar(g, V(x, 0.62, 0.315), V(x, 0.72, 0.315), 0.034, 0.040, { up: Zu, c: WD.dk }); bar(g, V(x, 0.18, LM.arm[1]), V(x, 0.215, LM.arm[1]), 0.05, 0.06, { up: Zu, c: WD.dk });
  }
  bar(g, V(-X - 0.02, 1.455, CZ), V(X + 0.02, 1.455, CZ), 0.076, 0.060, { c: PT.teal, edge: PT.teal2, K: 7, end: WD.end }); star8(g, V(0, 1.515, CZ - 0.028), 0.062, PT.gold, 'z', -1); star8(g, V(0, 1.515, CZ + 0.028), 0.062, PT.gold, 'z', 1); g.lathe(V(0, 1.515, CZ - 0.027), Zu, [[0.0005, 0, PT.gold], [0.030, 0, PT.gold], [0.033, 0.027, PT.gold], [0.030, 0.054, PT.gold], [0.0005, 0.054, PT.gold]], 14);
  bar(g, V(-X, 0.150, BZ), V(X, 0.150, BZ), 0.040, 0.060); bar(g, V(-X, 0.300, BZ), V(X, 0.300, BZ), 0.036, 0.046, { c: WD.dk }); rod(g, [V(-X, LM.tread.y, LM.tread.z), V(X, LM.tread.y, LM.tread.z)], 0.014, PT.iron, { n: 8, cap: PT.iron2 });
  // 뒤 굴림대와 눌림대: 날실 두 켜를 벌리고 고른다
  rod(g, [V(-X, LM.spr[0] - 0.018, LM.spr[1]), V(-0.2, LM.spr[0] - 0.018, LM.spr[1]), V(0.2, LM.spr[0] - 0.018, LM.spr[1]), V(X, LM.spr[0] - 0.018, LM.spr[1])], (t) => (Math.abs(t - 0.5) < 0.4 ? 0.0365 : 0.020), WD.lt, { n: 12, cap: WD.end }); rod(g, [V(-X, LM.hed[0] - 0.034, 0.315), V(X, LM.hed[0] - 0.034, 0.315)], 0.011, BB.mid, { n: 8 });
  // 앉는 걸상과 깔개
  { const y = LM.seat[0] - 0.026, z = LM.seat[1]; slab(g, 0, y, z, 0.66, 0.026, 0.27, { c: mixc(WD.mid, WD.lt, 0.5), K: 7 }); for (const s of [-1, 1]) { for (const q of [-1, 1]) bar(g, V(s * 0.285, 0, z + q * 0.105), V(s * 0.262, y, z + q * 0.070), 0.040, 0.046, { up: Zu, c: WD.mid }); bar(g, V(s * 0.275, 0.13, z - 0.09), V(s * 0.275, 0.13, z + 0.09), 0.030, 0.034, { c: WD.dk }); } bar(g, V(-0.275, 0.13, z), V(0.275, 0.13, z), 0.030, 0.036, { c: WD.dk });
    const n = 20, P = [[-0.140, -0.115], [-0.142, -0.02], [-0.137, 0.004], [-0.08, 0.007], [0, 0.008], [0.08, 0.007], [0.137, 0.004], [0.142, -0.02], [0.140, -0.100]], b = g.P.length / 3, C = [PT.teal, PT.cream, PT.teal, PT.gold, PT.teal, PT.red, PT.cream, PT.red, PT.teal, PT.gold]; for (let i = 0; i <= n; i++) for (const c of [Math.max(0, i - 1), Math.min(n - 1, i)]) for (let j = 0; j < P.length; j++) g.v(lerp(-0.19, 0.19, i / n), LM.seat[0] + P[j][1] + (j === 0 || j === P.length - 1 ? 0.006 * Math.sin(i * 1.7) : 0), z + P[j][0], dim(C[Math.min(c, n - 1 - c) % C.length], 0.92 + 0.10 * ((i + j) % 2)), 0); const Q = P.length; for (let i = 0; i < n; i++) { const a = b + (i * 2 + 1) * Q, d = b + (i * 2 + 2) * Q; for (let j = 0; j < Q - 1; j++) g.I.push(a + j, a + j + 1, d + j, a + j + 1, d + j + 1, d + j); } }
  return g.geo();
}
/** 뒤 감개: 날실을 감은 통과 별 구멍 난 둥근 옆판, 손잡이 */
function beamGeo() {
  const g = new Paint(), [y, z] = LM.beam, Xu = V(1, 0, 0), n = 26, base = g.P.length / 3, R = 0.056; for (let i = 0; i <= n; i++) { const h = i / n * TAU; for (let k = 0; k <= 16; k++) { const x = (k / 16 - 0.5) * 0.352, e = 1 - 0.10 * Math.pow(Math.abs(k / 8 - 1), 6); g.v(x, y + Math.sin(h) * R * e, z + Math.cos(h) * R * 1.05 * e, dim(mixc(CO.mid, CO.lt, 0.4), 0.90 + 0.10 * Math.sin(k * 2.9 + i * 0.2) + 0.05 * Math.sin(i * 1.7)), 0); } if (i < n) for (let k = 0; k < 16; k++) { const p = base + i * 17 + k; g.I.push(p, p + 17, p + 1, p + 1, p + 17, p + 18); } }
  rod(g, [V(-LM.X - 0.07, y, z), V(LM.X + 0.05, y, z)], 0.017, WD.lt, { n: 9, cap: WD.end }); for (const s of [-1, 1]) { g.lathe(V(s * 0.205 - 0.013, y, z), Xu, [[0.0005, 0, WD.mid], [0.094, 0, WD.lt], [0.118, 0.002, PT.teal], [0.126, 0.007, PT.teal2], [0.126, 0.019, PT.teal2], [0.118, 0.024, PT.teal], [0.094, 0.026, WD.lt], [0.0005, 0.026, WD.mid]], 28); star8(g, V(s * 0.205 + s * 0.0135, y, z), 0.070, PT.gold, 'x', s); }
  { const x = -LM.X - 0.062, N = 4; for (let i = 0; i < N; i++) { const a = i / N * TAU + 0.5, d = V(0, Math.sin(a), Math.cos(a)), p = V(x, y, z); rod(g, [p.clone(), p.clone().addScaledVector(d, 0.13)], (t) => 0.011 - 0.002 * t, WD.mid, { n: 6 }); knob(g, p.clone().addScaledVector(d, 0.122), 0.013, WD.lt, d); } g.lathe(V(x - 0.02, y, z), Xu, [[0.0005, 0, PT.gold], [0.022, 0.002, PT.gold], [0.030, 0.012, WD.lt], [0.030, 0.036, WD.mid], [0.0005, 0.040, WD.mid]], 14); }
  return g.geo();
}
/** 천장 굴대와 두 바퀴: 앞 테에 잉아 줄, 뒤 테에 발판 줄. 축이 원점 */
const WX = 0.225;
function rollGeo() {
  const g = new Paint(), R = LM.wheel, Xu = V(1, 0, 0); rod(g, [V(-LM.X - 0.055, 0, 0), V(-0.2, 0, 0), V(0.2, 0, 0), V(LM.X + 0.055, 0, 0)], 0.019, WD.lt, { n: 10, cap: WD.end }); for (const s of [-1, 1]) knob(g, V(s * (LM.X + 0.050), 0, 0), 0.019, PT.gold, V(s, 0, 0));
  for (const s of [-1, 1]) {
    const x = s * WX, n = 40, b = g.P.length / 3, S = [[R - 0.020, -0.013], [R + 0.004, -0.015], [R + 0.010, -0.011], [R - 0.002, 0], [R + 0.010, 0.011], [R + 0.004, 0.015], [R - 0.020, 0.013]], m = S.length; for (let i = 0; i <= n; i++) { const h = i / n * TAU; S.forEach(([r, d], j) => g.v(x + d, Math.sin(h) * r, Math.cos(h) * r, dim(j === 3 ? WD.dk : j === 0 || j === m - 1 ? WD.mid : WD.lt, 0.95 + 0.09 * Math.sin(h * 9 + j)), 0)); if (i < n) for (let j = 0; j < m; j++) { const p = b + i * m + j, q = b + i * m + (j + 1) % m; g.I.push(p, p + m, q, q, p + m, q + m); } }
    for (let i = 0; i < 6; i++) { const h = i / 6 * TAU + 0.26, d = V(0, Math.sin(h), Math.cos(h)), at = (r) => V(x, 0, 0).addScaledVector(d, r); rod(g, [at(0.03), at(0.085), at(0.125), at(0.165), at(R - 0.012)], (t) => 0.0075 + 0.0065 * Math.exp(-Math.pow((t - 0.5) * 5, 2)), i % 2 ? PT.teal2 : WD.lt, { n: 7 }); }
    g.lathe(V(x - 0.022, 0, 0), Xu, [[0.0005, 0, PT.gold2], [0.020, 0.002, PT.gold], [0.026, 0.008, WD.mid], [0.042, 0.012, WD.lt], [0.044, 0.022, WD.lt], [0.042, 0.032, WD.lt], [0.026, 0.036, WD.mid], [0.020, 0.042, PT.gold], [0.0005, 0.044, PT.gold2]], 16);
  } return g.geo();
}
const TIP = V(-WX, 0, LM.wheel), BROW = [0, -LM.wheel];
/** 잉아틀과 잉아: 윗대가 원점. 실고리가 아래로 드리워 한 켜의 날실을 쥔다 */
function heddleGeo() {
  const g = new Paint(); for (const y of [0, -HED * 2]) bar(g, V(-0.250, y, 0), V(0.250, y, 0), 0.013, 0.026, { c: WD.lt, K: 5 }); const n = 34; for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * LM.W * 0.98, w = 0.0016, b = g.P.length / 3, c = i % 2 ? CO.lt : CO.mid; for (const [px, y, z] of [[x - w, 0.004, 0.009], [x + w, 0.004, 0.009], [x - w, -HED, 0.0], [x + w, -HED, 0.0], [x - w, 0.004, -0.009], [x + w, 0.004, -0.009], [x - w, -HED * 2, 0.004], [x + w, -HED * 2, 0.004]]) g.v(px, y, z, c, 0); g.I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 4, b + 2, b + 5, b + 5, b + 2, b + 3, b + 2, b + 3, b + 6, b + 3, b + 7, b + 6); } return g.geo();
}
const HED = 0.125;
/** 바디틀과 바디: 두 팔이 아래 굴대까지 내려가 앞뒤로 흔들린다. 바디 살이 원점 */
function reedGeo() {
  const g = new Paint(), A = 0.262, c = mixc(WD.mid, WD.lt, 0.6), Zu = V(0, 0, 1); bar(g, V(-A - 0.016, -0.046, 0), V(A + 0.016, -0.046, 0), 0.036, 0.030, { c }); { const L = []; for (let i = 0; i <= 10; i++) { const u = i / 5 - 1; L.push(V(u * (A + 0.022), 0.055 + 0.012 * (1 - u * u), 0)); } rod(g, L, (t) => 0.017 + 0.004 * Math.sin(Math.PI * t), c, { n: 9, cap: WD.end }); } for (const s of [-1, 1]) { bar(g, V(s * A, -LM.arm[0], 0), V(s * A, 0.055, 0), 0.026, 0.034, { up: Zu, c: WD.mid, K: 6 }); rod(g, [V(s * (A - 0.012), -LM.arm[0] + 0.012, 0), V(s * (LM.X - 0.01), -LM.arm[0] + 0.012, 0)], 0.009, PT.iron2, { n: 7, cap: PT.iron2 }); }
  star8(g, V(0, -0.046, -0.0185), 0.015, PT.gold, 'z', -1); const n = 44; for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (LM.W + 0.04), w = 0.0014, b = g.P.length / 3; for (const [px, y, z] of [[x - w, -0.034, 0], [x + w, -0.034, 0], [x - w, 0.052, 0], [x + w, 0.052, 0]]) g.v(px, y, z, BB.lt, 0); g.I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } return g.geo();
}
/** 북: 배처럼 깎은 나무 속에 씨실 꾸리 */
function shuttleGeo() {
  const g = new Paint(), n = 14, K = 10, L = 0.235, b0 = g.P.length / 3, C1 = col(0x9a5a2c), C2 = col(0xd09a58); for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, e = Math.pow(1 - Math.pow(Math.abs(u), 2.3), 0.62), w = 0.0275 * e + 0.0006, h = 0.0190 * e + 0.0006, hol = Math.abs(u) < 0.56 ? 0.72 * Math.pow(1 - Math.pow(Math.abs(u) / 0.56, 4), 0.5) : 0; for (let k = 0; k < K; k++) { const a = k / K * TAU, s = Math.sin(a), y = s * h * (s > 0.5 ? 1 - hol : 1) + 0.010 * u * u; g.v(u * L / 2, y, Math.cos(a) * w, mixc(C1, C2, clamp(0.35 + 0.5 * s + 0.2 * Math.sin(u * 9 + k), 0, 1)), 0); } if (i < n) for (let k = 0; k < K; k++) { const p = b0 + i * K + k, q = b0 + i * K + (k + 1) % K; g.I.push(p, p + K, q, q, p + K, q + K); } }
  g.tube([{ p: V(-0.056, 0.008, 0), r: 0.002, c: CO.mid }, { p: V(-0.045, 0.008, 0), r: 0.0125, c: CO.lt }, { p: V(0.030, 0.008, 0), r: 0.0135, c: CO.mid }, { p: V(0.056, 0.008, 0), r: 0.003, c: CO.lt }], 9); return g.geo();
}
/** 발판: 뒤 굴대에 걸린 긴 널. 앞 끝을 밟으면 줄이 바퀴를 당긴다. 굴대가 원점, 앞(-z)으로 뻗는다 */
function shoeGeo() {
  const g = new Paint(), L = LM.tread.L, n = 12, b = g.P.length / 3, W = (u) => 0.030 + 0.014 * ease((u - 0.72) / 0.12) - 0.018 * Math.pow(clamp((u - 0.95) / 0.05, 0, 1), 2), S = [[-1, 0], [-0.9, 0.013], [0.9, 0.013], [1, 0], [0.9, -0.013], [-0.9, -0.013]]; for (let i = 0; i <= n; i++) { const u = i < n ? i / (n - 1) * 0.985 : 1; S.forEach(([x, y], j) => g.v(x * W(u), y, -u * L, dim(j === 1 || j === 2 ? WD.lt : WD.mid, 0.95 + 0.09 * Math.sin(i * 1.9 + j)), 0)); if (i) for (let j = 0; j < 6; j++) { const p = b + (i - 1) * 6 + j, q = b + (i - 1) * 6 + (j + 1) % 6; g.I.push(p, q, p + 6, q, q + 6, p + 6); } } { const q = b + n * 6; for (let j = 1; j < 5; j++) g.I.push(q, q + j, q + j + 1); }
  for (let i = 0; i < 4; i++) slab(g, 0, 0.012, -L * (0.80 + i * 0.048), 0.070, 0.008, 0.016, { c: PT.teal }); g.lathe(V(-0.03, 0, 0), V(1, 0, 0), [[0.0005, 0, WD.mid], [0.022, 0, WD.mid], [0.024, 0.03, WD.lt], [0.022, 0.06, WD.mid], [0.0005, 0.06, WD.mid]], 12); return g.geo();
}
/** 앞 감개: 짠 천을 감는 굴대 (원점 = 가운데). 끝에 톱니바퀴와 손잡이 */
function lapGeo() {
  const g = new Paint(), Xu = V(1, 0, 0); rod(g, [V(-LM.X - 0.05, -0.004, 0), V(LM.X + 0.05, -0.004, 0)], 0.0195, mixc(WD.mid, WD.lt, 0.5), { n: 12, cap: WD.end }); knob(g, V(-LM.X - 0.045, -0.004, 0), 0.020, PT.gold, V(-1, 0, 0));
  { const N = 14, x = LM.X + 0.040, b = g.P.length / 3; for (const q of [0, 0.016]) { g.v(x + q, -0.004, 0, PT.iron2, 0); for (let i = 0; i < N * 2; i++) { const a = i / (N * 2) * TAU, r = i % 2 ? 0.046 : 0.058; g.v(x + q, -0.004 + Math.sin(a + (i % 2) * 0.16) * r, Math.cos(a + (i % 2) * 0.16) * r, dim(PT.iron2, 0.85 + 0.3 * (i % 2)), 0); } } const M = N * 2 + 1; for (let i = 0; i < N * 2; i++) { const p = 1 + i, q = 1 + (i + 1) % (N * 2); g.I.push(b, b + q, b + p, b + M, b + M + p, b + M + q, b + p, b + q, b + M + p, b + q, b + M + q, b + M + p); } knob(g, V(x + 0.014, -0.004, 0), 0.022, PT.gold, Xu); }
  return g.geo();
}
/** 폭 버팀: 짠 천의 폭을 벌려 주는 가는 나뭇가지 */
const chwalGeo = () => { const g = new Paint(); rod(g, arc(V(-0.176, 0, 0), V(0.176, 0, 0), 0.016, 8), 0.0042, BB.lt, { n: 6, cap: BB.dk }); return g.geo(); };

// ---- 염색통 ---- 쇠테 두른 나무통
const SUNK = 0.21;
function vatGeo() {
  const g = new Paint(), N = 16, y0 = SUNK - 0.01, SV = (h) => { const u = h / TAU * N, i = Math.floor(u), f = Math.abs(u - i - 0.5) * 2; return dim(mixc(WD.dk, WD.lt, 0.42 + 0.30 * Math.abs(Math.sin(i * 2.7 + 1))), 1 - 0.46 * Math.pow(f, 9)); }, wall = (r, y, k = 1) => [r, y, (h) => dim(SV(h), k * (0.95 + 0.07 * Math.sin(h * 31 + y * 40)))];
  g.lathe(V(), UP, [wall(0.224, y0, 0.55), wall(0.230, y0 + 0.02, 0.8), wall(0.243, SUNK + 0.12), wall(0.254, SUNK + 0.24), wall(0.264, SUNK + 0.335, 1.05), wall(0.263, SUNK + 0.350, 1.35), wall(0.238, SUNK + 0.350, 1.30), wall(0.233, SUNK + 0.335, 0.62), wall(0.222, SUNK + 0.20, 0.42), wall(0.212, SUNK + 0.08, 0.32)], 64);
  for (const [y, r] of [[SUNK + 0.045, 0.2345], [SUNK + 0.268, 0.2570]]) g.lathe(V(), UP, [[r - 0.004, y - 0.002, PT.iron], [r + 0.0045, y, PT.iron2], [r + 0.0065, y + 0.024, PT.iron], [r - 0.002, y + 0.026, PT.iron2]].map(([a, h, c], j) => [a, h, (q) => dim(c, 0.95 + 0.14 * Math.sin(q * 5 + j))]), 48);
  for (const s of [0.4, 0.4 + Math.PI]) { const c = Math.cos(s), q = Math.sin(s), L = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI, u = Math.cos(a) * 0.052, h = Math.sin(a) * 0.046; L.push(V(c * 0.262 - q * u, SUNK + 0.335 + h, q * 0.262 + c * u)); } rod(g, L, 0.0095, WD.lt, { n: 7 }); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3 * Math.sin(i * 5), s = 0.030 + 0.016 * Math.abs(Math.sin(i * 3.3)); geom(g, new THREE.SphereGeometry(1, 9, 6), mat(Math.cos(a) * 0.268, SUNK + s * 0.25, Math.sin(a) * 0.268, 0, i, 0, [s * 1.2, s * 0.72, s]), dim(col(0xa89c88), 0.82 + 0.24 * Math.abs(Math.sin(i * 2.1)))); } return g.geo();
}
export const VAT = { y: 0.465 - SUNK, r: 0.222 };
/** 대청 물 낯: 검푸른 물에 구릿빛 막과 푸른 거품 */
function inkGeo() { const g = new Paint(), D = col(0x0d1626), B = col(0x1d3058), K = col(0x7a4a66), F = col(0x7f8fd0), n = 14, id = new Map(), at = (i, j) => { const k = i * 64 + j; if (id.has(k)) return id.get(k); let x = i / n * VAT.r, z = j / n * VAT.r; const m = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z); if (l > 1e-6) { x *= m / l; z *= m / l; } const a = Math.sin(x * 26 + 2.2 * Math.sin(z * 17 + 1)) * Math.sin(z * 23 + 1.8 * Math.sin(x * 19)), f = clamp(0.5 + a * 1.3, 0, 1); g.v(x, 0, z, mixc(mixc(D, B, 0.5 + 0.4 * Math.sin(x * 31 + z * 12)), K, f * f * 0.62), 0); id.set(k, g.P.length / 3 - 1); return id.get(k); }; for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); g.I.push(a, c, b, b, c, d); }
  const r = rng(12); for (let i = 0; i < 44; i++) { const q = i % 11 < 7 ? 0 : 2.6, a = 2.5 + q + (r() - 0.5) * 1.5, d = 0.205 - 0.075 * r() * r() - 0.02 * r(), s = 0.005 + 0.013 * r() * r(); geom(g, new THREE.SphereGeometry(1, 9, 5, 0, TAU, 0, Math.PI / 2), mat(Math.cos(a) * d, 0.0005, Math.sin(a) * d, 0, 0, 0, [s, s * 0.62, s]), dim(F, 0.75 + 0.5 * r())); } return g.geo(); }
/** 태모시 한 타래: 긴 가닥을 널대에 걸쳐 놓은 것 (흰 바탕, 빛깔은 따로) */
function hankGeo(seed = 1) {
  const g = new Paint(), r = rng(seed * 71 + 3), n = 15; for (let i = 0; i < n; i++) { const x0 = (i / (n - 1) - 0.5) * 0.17 + (r() - 0.5) * 0.012, w = 0.0062 + r() * 0.0035, La = 0.50 + r() * 0.16, Lb = 0.46 + r() * 0.18, k = 0.82 + 0.26 * r(), ph = r() * 9, pts = []; for (let j = 6; j >= 0; j--) pts.push([-1, j / 6 * La]); pts.push([0, 0]); for (let j = 1; j <= 6; j++) pts.push([1, j / 6 * Lb]); const b = g.P.length / 3; pts.forEach(([s, d], j) => { const z = s * (0.022 + 0.018 * Math.sqrt(d)) + 0.006 * Math.sin(d * 9 + ph), y = (s ? 0 : 0.022) - d + (s && d < 0.01 ? 0.016 : 0), xx = x0 * (1 - 0.35 * Math.min(1, d * 1.6)) + 0.010 * Math.sin(d * 7 + ph), tw = 0.6 * Math.sin(d * 8 + ph * 2); for (const q of [-1, 1]) g.v(xx + q * w * Math.cos(tw), y, z + q * w * Math.sin(tw), dim([1, 1, 1], k * (0.90 + 0.10 * Math.sin(d * 23 + q + ph))), Math.min(1.6, d * 2.2)); if (j) g.I.push(b + j * 2 - 2, b + j * 2 - 1, b + j * 2, b + j * 2 - 1, b + j * 2 + 1, b + j * 2); }); } return g.geo();
}

// ---- 띠: 매 프레임 모양이 바뀌는 리본 (껍질 가닥·실·씨줄) ----
class Band {
  constructor(n, m, cols = 3) {
    const g = this.g = new THREE.BufferGeometry(), N = n * cols, at = (s) => new THREE.BufferAttribute(new Float32Array(N * s), s).setUsage(THREE.DynamicDrawUsage), I = []; for (const k of ['position', 'normal', 'color']) g.setAttribute(k, at(3)); g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(N), 1));
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < cols - 1; k++) { const p = i * cols + k; I.push(p, p + 1, p + cols, p + 1, p + cols + 1, p + cols); } g.setIndex(I); this.n = n; this.c = cols; this.i = 0; this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.receiveShadow = true; this.m.visible = false;
  }
  begin() { this.i = 0; return this; }
  /** 한 줄: 가운데 p, 옆 방향 s, 반폭 w, 빛깔 c, 면이 보는 쪽 n */
  row(p, s, w, c, n) {
    if (this.i >= this.n) return this; const A = this.g.attributes, P = A.position.array, N = A.normal.array, C = A.color.array; let o = this.i * this.c * 3; for (let k = 0; k < this.c; k++, o += 3) { const q = k / (this.c - 1) * 2 - 1, e = (this.c > 2 ? 1.05 - 0.24 * Math.abs(q) : 1) * (this.gr ? 1 + this.gr * Math.sin(k * 2.9 + 1.1 + Math.sin(this.i * 0.35 + k) * 0.7) : 1); P[o] = p.x + s.x * w * q; P[o + 1] = p.y + s.y * w * q; P[o + 2] = p.z + s.z * w * q; N[o] = n.x + s.x * q * 0.6; N[o + 1] = n.y + s.y * q * 0.6; N[o + 2] = n.z + s.z * q * 0.6; C[o] = c[0] * e; C[o + 1] = c[1] * e; C[o + 2] = c[2] * e; } this.i++; return this;
  }
  end() { const k = this.i; this.m.visible = k > 1; if (k > 1) { this.g.setDrawRange(0, (k - 1) * (this.c - 1) * 6); for (const a of ['position', 'normal', 'color']) this.g.attributes[a].needsUpdate = true; } return this; }
  /** 가는 실: 점들을 따라 카메라를 보는 띠 */
  line(pts, w, c, eye) { this.begin(); for (let i = 0; i < pts.length; i++) { const t = T1.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]), v = T2.copy(eye).sub(pts[i]).normalize(), s = T3.crossVectors(t, v); if (s.lengthSq() < 1e-12) s.set(0, 1, 0); this.row(pts[i], s.normalize(), w, c, v); } return this.end(); }
}
const bez = (a, b, c, t, out = V()) => out.set((1 - t) * (1 - t) * a.x + 2 * t * (1 - t) * b.x + t * t * c.x, (1 - t) * (1 - t) * a.y + 2 * t * (1 - t) * b.y + t * t * c.y, (1 - t) * (1 - t) * a.z + 2 * t * (1 - t) * b.z + t * t * c.z);

// ---- 천 ---- 모눈 천: f(u, v) → [x, y, z, 그늘]
function sheet(nx, ny, f, tu = 1, tv = 1) {
  const P = [], C = [], T = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, [x, y, z, k = 1] = f(u, v); P.push(x, y, z); C.push(k, k, k); T.push(u * tu, v * tv); if (i < nx && j < ny) { const p = j * (nx + 1) + i; I.push(p, p + nx + 1, p + 1, p + 1, p + nx + 1, p + nx + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function join(L) { const P = [], C = [], T = [], I = []; for (const g of L) { const b = P.length / 3, A = g.attributes; for (let i = 0; i < A.position.count; i++) { P.push(A.position.getX(i), A.position.getY(i), A.position.getZ(i)); C.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i)); T.push(A.uv.getX(i), A.uv.getY(i)); } for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + b); g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
/** 모시 적삼 (어깨줄이 y 0): 몸판·소매·깃과 동정·고름. 두 손이 어깨를 쥐고 든다 */
export function tunicGeo() {
  const S = (u, v) => 0.020 * Math.sin(u * 8 + 0.6) * v * v + 0.012 * Math.sin(u * 17 + v * 3) * v, L = [], hw = (v) => (v < 0.42 ? lerp(0.178, 0.152, ease(v / 0.42)) : lerp(0.152, 0.232, ease((v - 0.42) / 0.58))), neck = (x, v) => (Math.max(0, 0.062 - Math.abs(x)) * 0.85) * (1 - v);
  L.push(sheet(30, 20, (u, v) => { const q = u * 2 - 1, x = q * hw(v), y0 = -neck(x, 0) - 0.022 * Math.abs(q); return [x, lerp(y0, -0.60 - 0.010 * Math.cos(q * 6), v), S(q, v), 0.97 + 0.04 * Math.sin(u * 40) - 0.17 * Math.max(0, -Math.cos(q * 9 + 0.6)) * Math.max(0, v - 0.35)]; }, 6, 8));
  for (const s of [-1, 1]) { L.push(sheet(12, 10, (u, v) => { const a = 0.86, l = u * 0.235, w = 0.140 + 0.030 * Math.sin(Math.PI * u * 0.8), x = 0.168 + l * Math.cos(a) - v * w * Math.sin(a) * 0.72, y = -0.020 - l * Math.sin(a) * 1.1 - v * w * 0.82; return [s * x, y, 0.010 + 0.015 * Math.sin(u * 7 + v * 4) * (0.4 + u), 0.99 - 0.15 * Math.max(0, Math.sin(v * 9 + u * 5)) * 0.8]; }, 4, 2)); L.push(sheet(2, 10, (u, v) => { const a = 0.86, l = 0.226 + u * 0.026, w = 0.158, x = 0.168 + l * Math.cos(a) - v * w * Math.sin(a) * 0.72, y = -0.020 - l * Math.sin(a) * 1.1 - v * w * 0.82; return [s * x, y, 0.026 + 0.006 * Math.sin(v * 6), 1.14]; }, 0.5, 2)); }
  // 단: 도련에 두른 띠
  L.push(sheet(30, 1, (u, v) => { const q = u * 2 - 1, f = lerp(0.925, 0.985, v), x = q * hw(f) * 1.004; return [x, lerp(-0.555, -0.592, v) - 0.010 * Math.cos(q * 6), S(q, f) + 0.004, 1.16]; }, 6, 0.5)); L.push(sheet(30, 1, (u, v) => { const q = u * 2 - 1, f = lerp(0.895, 0.905, v), x = q * hw(f) * 1.004; return [x, lerp(-0.540, -0.546, v) - 0.010 * Math.cos(q * 6), S(q, f) + 0.004, 0.80]; }, 6, 0.2));
  const strip = (pts, w, k, z = 0.012) => sheet(12, 1, (u, v) => { const f = u * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), a = pts[i], b = pts[i + 1], t = f - i, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, q = (v - 0.5) * w; return [lerp(a[0], b[0], t) - dy / l * q, lerp(a[1], b[1], t) + dx / l * q, z + (a[2] || 0), k]; }, 5, 0.4);
  for (const s of [-1, 1]) L.push(strip([[s * 0.064, -0.002], [s * 0.044, -0.045], [s * 0.020, -0.090], [s * 0.006, -0.150]], 0.020, 1.16)); L.push(strip([[0.0, -0.045], [0.0, -0.140]], 0.022, 0.30, 0.006)); return join(L);
}
/** 튜닉에 꿴 가죽끈 (belt: 허리띠까지, 아이콘용) */
export function laceGeo(belt = false) {
  const g = new Paint(), c = col(0x6a3a1e), c2 = col(0x9a5c30), z = 0.022, E = [[0.040, -0.052], [0.030, -0.078], [0.021, -0.104], [0.013, -0.130]]; E.forEach(([x, y], i) => { const n = E[i + 1]; if (n) for (const s of [-1, 1]) g.tube([{ p: V(s * x, y, z), r: 0.0034, c }, { p: V(0, (y + n[1]) / 2, z + 0.006), r: 0.0034, c: c2 }, { p: V(-s * n[0], n[1], z), r: 0.0034, c }], 5); });
  for (const s of [-1, 1]) g.tube([{ p: V(s * 0.040, -0.052, z), r: 0.0034, c }, { p: V(s * 0.052, -0.085, z + 0.006), r: 0.0034, c: c2 }, { p: V(s * 0.046, -0.150, z + 0.004), r: 0.0034, c }, { p: V(s * 0.052, -0.190, z + 0.004), r: 0.0060, c: PT.gold }], 5);
  if (belt) { const q = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1; q.push({ p: V(u * 0.160, -0.262 - 0.006 * u * u, 0.026 - 0.020 * u * u), r: 0.0165, c: i % 2 ? c : dim(c, 1.12), shade: (h) => 0.82 + 0.25 * Math.max(0, Math.sin(h * 2 + 1)) }); } g.tube(q, 8); for (const [a, b] of [[[-0.022, -0.282], [0.022, -0.282]], [[0.022, -0.282], [0.022, -0.240]], [[0.022, -0.240], [-0.022, -0.240]], [[-0.022, -0.240], [-0.022, -0.282]], [[0, -0.261], [0.024, -0.261]]]) g.tube([{ p: V(a[0], a[1], 0.046), r: 0.0046, c: PT.gold2 }, { p: V(b[0], b[1], 0.046), r: 0.0046, c: PT.gold }], 6); g.tube([{ p: V(0.040, -0.268, 0.040), r: 0.0085, c }, { p: V(0.060, -0.330, 0.042), r: 0.0085, c: c2 }, { p: V(0.054, -0.400, 0.040), r: 0.0060, c }], 6); }
  return g.geo();
}
/** 개어 놓은 베: 접힌 켜가 옆에서 보인다 */
export function foldGeo() { const L = [], n = 7; for (let j = 0; j < n; j++) { const y = j * 0.0115, k = 0.94 + 0.08 * ((j * 3) % 4) / 3, dx = 0.004 * Math.sin(j * 2.3); L.push(sheet(12, 8, (u, v) => { const a = v * Math.PI * 2, e = Math.pow(Math.abs(Math.cos(a)), 0.35) * Math.sign(Math.cos(a)); return [(u - 0.5) * 0.33 + dx, y + 0.0062 * Math.sin(a), e * 0.105 + 0.003 * Math.sin(u * 6 + j), k * (0.86 + 0.14 * Math.abs(Math.sin(a)))]; }, 5, 3)); } return join(L); }
let weaveT = null;
export function weaveTex() {
  if (weaveT) return weaveT; const n = 32, k = 8, W = n * k, c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'), r = rng(77), a = Array.from({ length: n }, () => 0.90 + 0.14 * r()), b = Array.from({ length: n }, () => 0.90 + 0.14 * r()); x.fillStyle = '#a9a59c'; x.fillRect(0, 0, W, W);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const over = (i + j) & 1, q = over ? a[i] : b[j], w = 0.86 + 0.10 * r(); for (let m = 0; m < 3; m++) { const e = m === 1 ? 1.04 : 0.90, v = Math.min(255, 238 * q * e) | 0; x.fillStyle = `rgb(${v},${v},${v * 0.985 | 0})`; over ? x.fillRect(i * k + 1 + m * 2 * w, j * k - 0.5, 2, k + 1) : x.fillRect(i * k - 0.5, j * k + 1 + m * 2 * w, k + 1, 2); } }
  weaveT = new THREE.CanvasTexture(c); weaveT.colorSpace = THREE.SRGBColorSpace; weaveT.wrapS = weaveT.wrapT = THREE.RepeatWrapping; weaveT.anisotropy = 4; weaveT.userData = { keep: 1 }; return weaveT;
}
/** 엮은 소쿠리: 바닥이 원점 */
function sokuGeo(R, h, fill = null) {
  const g = new Paint(), c = (hh, j) => { const o = Math.sin(hh * 22 + j * Math.PI); return dim(mixc(BB.mid, BB.lt, 0.5 + 0.5 * o), 0.80 + 0.16 * o + 0.05 * j); }, N = 6, P = []; for (let j = 0; j <= N; j++) { const t = j / N; P.push([R * (0.62 + 0.38 * Math.pow(t, 0.6)), 0.003 + t * h, c]); } P.push([R * 1.035, h + 0.006, () => BB.lt], [R * 1.02, h + 0.013, () => BB.mid], [R * 0.95, h + 0.004, () => BB.dk]); for (let j = N; j >= 0; j--) { const t = j / N; P.push([R * (0.60 + 0.36 * Math.pow(t, 0.6)), 0.008 + t * h * 0.96, (hh, i) => dim(c(hh, j), 0.72)]); } P.push([0.001, 0.008, () => BB.dk]); g.lathe(V(), UP, P, 44); fill && fill(g); return g.geo();
}
/** 실꾸리처럼 사려 담은 모시굿: 아래에서 위로 사린다 (그린 만큼 drawRange로 드러난다) */
function coilGeo() { const g = new Paint(), n = 300, pts = [], r = rng(5); for (let i = 0; i <= n; i++) { const u = i / n, lay = Math.floor(u * 6), f = u * 6 - lay, R = (lay % 2 ? 1 - f : f) * 0.050 + 0.026, a = i * 0.52; pts.push({ p: V(Math.cos(a) * R * 1.12 + (r() - 0.5) * 0.004, 0.014 + lay * 0.0085 + (r() - 0.5) * 0.003, Math.sin(a) * R + (r() - 0.5) * 0.004), r: 0.0042, c: dim([1, 1, 1], 0.80 + 0.24 * r()) }); } g.tube(pts, 4, false); return g.geo(); }
/** 껍질을 벗길 모시 가닥 묶음 (푸른 겉껍질) */
const BK = { out: col(0x5f7030), mid: col(0x7f8a3c), node: col(0x4a3a20), in: col(0xc4c47c) };
function barkHeap(g, x, y, z, n, L, seed, c = BK.mid) { const r = rng(seed); for (let i = 0; i < n; i++) { const a = (r() - 0.5) * 0.5, b = V(x + (r() - 0.5) * 0.10, y + 0.006 + i * 0.0042, z + (r() - 0.5) * 0.05), pts = [], cc = dim(mixc(c, BK.out, r() * 0.7), 0.85 + 0.3 * r()); for (let k = 0; k <= 7; k++) { const t = k / 7 - 0.5; pts.push({ p: V(b.x + t * L * Math.cos(a), b.y + 0.016 * Math.sin(t * 6 + i) + (Math.abs(t) > 0.36 ? -0.05 * (Math.abs(t) - 0.36) * 6 : 0), b.z + t * L * Math.sin(a) + 0.02 * Math.sin(t * 5 + i * 2)), r: 0.0066 * (1 - 0.5 * Math.abs(t)), c: k % 3 === 1 ? dim(cc, 0.8) : cc }); } g.tube(pts, 4); } }
const curlGeo = (seed) => { const g = new Paint(), r = rng(seed * 9 + 1), n = 26, b = g.P.length / 3, t0 = r() * 6; for (let i = 0; i <= n; i++) { const u = i / n, a = u * 9 + t0, R = 0.034 * (1 - 0.72 * u); for (const s of [-1, 1]) g.v(Math.cos(a) * R + (u - 0.5) * 0.05, Math.sin(a) * R + 0.034, s * 0.0062 + (u - 0.5) * 0.03, s > 0 ? BK.out : BK.mid, 0); if (i) { const p = b + i * 2; g.I.push(p - 2, p - 1, p, p - 1, p + 1, p); } } return g.geo(); };

// ---- 일감이 놓이는 자리 (앉은이 틀, m) ----
/** 모시칼이 가닥을 누르는 자리 */
export const KN = V(-0.055, 0.815, 0.175);
/** 훑은 가닥을 당기는 왼손: 칼에서 d만큼 */
export const stripWay = (d, out = V()) => out.set(KN.x + d * 0.935, KN.y + d * 0.21, KN.z - d * 0.29);
// 무릎에 펼친 천: 허리 앞에서 무릎을 넘어 드리운다 (무릎부터는 up만큼 띄운다: 입은 옷의 자락 끝이 그 밑에 접혀 있다)
const LAP = new THREE.SplineCurve([[-0.165, 0.660], [-0.06, 0.650], [0.045, 0.632], [0.125, 0.604], [0.185, 0.540], [0.212, 0.440], [0.224, 0.340], [0.226, 0.255]].map(([a, b]) => new THREE.Vector2(a, b))), LP = new THREE.Vector2(), SEAM = 0.335;
const lapAt = (x, v, lift = 0) => { LAP.getPoint(clamp(v, 0, 1), LP); const e = Math.max(0, Math.abs(x) - 0.238), kn = clamp((v - 0.36) / 0.20, 0, 1), up = 0.040 * kn * kn * (3 - 2 * kn); return [x * (1 - 0.05 * v), LP.y + lift + up * (1 - 0.5 * v) - 0.010 * Math.cos(Math.PI * x / 0.12) * (1 - v * 0.6) - e * 1.5 - e * e * 5 + 0.004 * Math.sin(x * 31 + v * 7), LP.x + lift * 0.4 + up * 1.2 + 0.012 * Math.sin(x * 24 + 1) * v * v]; };
export const seamAt = (u, out = V()) => out.set(...lapAt(lerp(-0.172, 0.172, u), SEAM + 0.008 * Math.sin(u * 5), 0.0088));

/** C = { kit, nearFade, track, burst, puff, groundY(x, z), MOBILE, time } */
/** 아이콘을 굽는 데 쓰는 모형들 (tools/icons2.html) */
export const loomGeo = { frame: frameGeo, beam: beamGeo, roll: rollGeo, heddle: heddleGeo, reed: reedGeo, shuttle: shuttleGeo, shoe: shoeGeo, lap: lapGeo, vat: vatGeo, ink: inkGeo, hank: hankGeo, stalk: stalkGeo, soku: sokuGeo, coil: coilGeo, fold: foldGeo, coat: tunicGeo, lace: laceGeo, SUNK };

export function createLoomScene(C) {
  const { kit, nearFade, track, groundY, MOBILE } = C, root = new THREE.Group(); root.visible = false;
  const food = () => kit.herbMat(), leaf = () => kit.herbMat(false, 0.18), mesh = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; return o; };
  const wet = nearFade(track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0, side: THREE.DoubleSide }), 0.9));
  /** 짠 천: 올이 보이는 무늬 + 쪽물 얼룩(uBl) */
  function clothMat() {
    const m = new THREE.MeshStandardMaterial({ map: weaveTex(), vertexColors: true, roughness: 0.86, side: THREE.DoubleSide }), u = { uBl: { value: 0 }, uDamp: { value: 0 } }; m.userData.u = u;
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCp = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBl, uDamp; varying vec3 vCp;').replace('#include <color_fragment>', `#include <color_fragment>
      if (uBl > 0.001) { vec3 q = vCp * 21.0; float n = sin(q.x + 1.7 * sin(q.y * 0.7)) * sin(q.y * 1.1 + 1.3 * sin(q.x * 0.8)) * 0.5 + 0.5; diffuseColor.rgb *= mix(1.0, mix(0.72, 1.5, smoothstep(0.30, 0.72, n)), clamp(uBl * 1.6, 0.0, 1.0)); }
      diffuseColor.rgb *= 1.0 - 0.18 * uDamp;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, uDamp);'); }; m.customProgramCacheKey = () => 'mosi1'; return nearFade(track(m, 0.9));
  }
  const dye = (m, b, damp = 0) => { m.color.setRGB(...clothTone(b)); m.userData.u.uBl.value = b.u || 0; m.userData.u.uDamp.value = damp; };

  // ---- 붙박이 (집·돌과 함께 마을에 놓인다) ----
  function still() {
    const g = new THREE.Group(), at = (K, o) => { const q = new THREE.Group(); q.position.set(K.x, groundY(K.x, K.z), K.z); q.rotation.y = K.ry; q.scale.setScalar(U); q.add(o); g.add(q); return q; }; at(YARD.rack, mesh(rackGeo(), food())); const M = kit.M, bw = M.beam(), ZZ = V(0, 0, 1);
    // 작업대: 통나무를 켠 두꺼운 널 둘에 벌어진 다리
    { const Q = YARD.bench, q = new THREE.Group(), W2 = 0.64 * U, D2 = 0.40 * U, Y = 0.42 * U; q.position.set(Q.x, groundY(Q.x, Q.z), Q.z); q.rotation.y = Q.ry; for (const [z, w] of [[-D2 * 0.5, D2 * 0.99], [D2 * 0.5, D2 * 0.99]]) { const S = new THREE.Shape(), n = 9; for (let i = 0; i <= n; i++) S[i ? 'lineTo' : 'moveTo'](lerp(-W2, W2, i / n) + (i === 0 ? 0.01 : 0), -w / 2 + 0.006 * Math.sin(i * 2.1 + z * 30)); for (let i = n; i >= 0; i--) S.lineTo(lerp(-W2, W2, i / n), w / 2 + 0.006 * Math.sin(i * 1.7 + z * 20)); S.closePath(); const G = new THREE.ExtrudeGeometry(S, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 }); G.rotateX(Math.PI / 2); q.add(mesh(G, M.plank(0xb08a60))); q.children[q.children.length - 1].position.set(0, Y - 0.006, z); }
      for (const s of [-1, 1]) { for (const z of [-1, 1]) kit.strut(q, V(s * (W2 - 0.03), 0, z * (D2 + 0.005)), V(s * (W2 - 0.10), Y - 0.03, z * D2 * 0.62), 0.045, 0.050, bw, ZZ); kit.box(q, 0.05, 0.045, D2 * 1.8, bw, s * (W2 - 0.10), Y - 0.065, 0); kit.box(q, 0.034, 0.034, D2 * 1.5, bw, s * (W2 - 0.055), Y * 0.36, 0); } kit.box(q, W2 * 1.80, 0.032, 0.036, bw, 0, Y * 0.36, 0); g.add(q); }
    // 헛간: 휜 기둥 넷에 보랏빛 비늘 지붕, 등나무 덩굴과 등
    { const S = YARD.shed, q = new THREE.Group(), y = groundY(S.x, S.z), H = 1.40, P = S.posts, w = P[1][0] - P[0][0], d = P[2][1] - P[0][1]; q.position.set(S.x, y, S.z); const X = w / 2, Z = d / 2, cx = (P[0][0] + P[1][0]) / 2 - S.x, cz = (P[0][1] + P[2][1]) / 2 - S.z;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = cx + sx * X, z = cz + sz * Z; kit.sweep(q, [V(x + sx * 0.02, -0.05, z + sz * 0.02), V(x - sx * 0.012, H * 0.5, z + sz * 0.008), V(x, H, z)], 0.105, 0.105, bw, ZZ); const st = mesh(kit.pebble(sx * 3 + sz + 9), M.wall(0xb4a78f), x, 0.03, z); st.position.set(x, 0.03, z); st.scale.set(0.115, 0.075, 0.115); q.add(st); kit.sweep(q, kit.arc(V(x, H - 0.42, z), V(x, H - 0.02, z - sz * 0.40), V(0, 0.05, -sz * -0.05), 5), 0.065, 0.065, bw, V(1, 0, 0)); kit.sweep(q, kit.arc(V(x, H - 0.42, z), V(x - sx * 0.40, H - 0.02, z), V(sx * 0.05, 0.05, 0), 5), 0.065, 0.065, bw, ZZ); }
      for (const s of [-1, 1]) { kit.box(q, 0.10, 0.10, d + 0.34, bw, cx + s * X, H + 0.03, cz); kit.box(q, w + 0.16, 0.09, 0.09, bw, cx, H - 0.02, cz + s * Z); } const rf = kit.roof(d + 0.16, w + 0.10, 0.98, 'scale', { over: 0.26, gable: 0.24, seed: 15, color: 0x6a5a92, trim: 0x8a6444 }); rf.rotation.y = -Math.PI / 2; rf.position.set(cx, H + 0.07, cz); q.add(rf);
      { const F = kit.prof((w + 0.10) / 2, 0.26, 0.98); for (const s of [-1, 1]) { const z = cz + s * (Z + 0.03); kit.box(q, 0.08, F.at(0) - 0.12, 0.08, bw, cx, H + 0.07 + (F.at(0) - 0.12) / 2, z); for (const u of [-1, 1]) kit.sweep(q, kit.arc(V(cx + u * X * 0.86, H + 0.06, z), V(cx, H + F.at(0) * 0.66, z), V(-u * 0.05, 0.06, 0), 5), 0.055, 0.055, bw, ZZ); } }
      { const v = kit.ivy([[0, 0], [-0.03, 0.5], [0.05, 1.0], [0.02, 1.42], [-0.34, 1.52], [-0.78, 1.50]], { seed: 21, n: 9, size: 0.52, kind: 'wisteria' }); v.position.set(cx + X + 0.02, 0, cz + Z + 0.10); q.add(v); } g.add(q); } return g;
  }

  // ---- 움직이는 것 ----
  const O = {}, W = {}; let built = false, worked = false, warmed = false;
  function build() {
    built = true; const N = YARD.patch.length * CLOTH.stalks;
    // 모시밭: 대 셋 꼴 × 낱개
    O.stalk = [0, 1, 2].map((v) => {
      const G = stalkGeo(v + 1, MOBILE), [n, k] = G.userData.far, m = new THREE.InstancedMesh(G, leaf(), N); m.castShadow = m.receiveShadow = true; m.count = 0; m.boundingSphere = new THREE.Sphere(V(2.4, groundY(2.4, 6.3) + 0.45, 6.3), 2.5); root.add(m);
      m.userData.lod = (f) => { m.userData.far = f; G.setDrawRange(f ? n : 0, f ? k : n); }; m.onBeforeShadow = () => G.setDrawRange(n, k); m.onAfterShadow = () => m.userData.lod(m.userData.far); m.userData.lod(false); return m;
    });
    O.stub = YARD.patch.map(([x, z], i) => { const m = mesh(stubGeo(i), food(), false); m.position.set(x, groundY(x, z), z); m.scale.setScalar(U); root.add(m); return m; });
    // 베틀
    const L = O.loom = new THREE.Group(), K = YARD.loom, add = (k, g, m = food(), sh = true) => { O[k] = mesh(g, m, sh); L.add(O[k]); return O[k]; }; L.position.set(K.x, groundY(K.x, K.z), K.z); L.rotation.y = K.ry; L.scale.setScalar(U); root.add(L); add('frame', frameGeo()); add('roll', rollGeo()).position.set(0, ...LM.roll); add('heddle', heddleGeo()); add('reed', reedGeo()); add('shuttle', shuttleGeo()); add('shoe', shoeGeo()); add('lap', lapGeo()).position.set(0, ...LM.lap); add('beam', beamGeo()); add('chwal', chwalGeo(), food(), false);
    { const g = new Paint(); cord(g, arc(V(0, 0, 0), V(0, 1, 0), 0, 6), 0.0050, CO.dk); add('pull', g.geo()); const q = new Paint(); cord(q, arc(V(0, 0, 0), V(0, 1, 0), 0, 4), 0.0032, CO.mid); const cg = q.geo(); O.brow = [-1, 1].map(() => { const m = mesh(cg, food(), false); L.add(m); return m; }); }
    // 날실 두 켜: 줄무늬로 비치는 얇은 판
    { const N = 1024, n = 56, D = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { const q = i / N * n, f = Math.abs(q - Math.floor(q) - 0.5) * 2, a = clamp((0.66 - f) / 0.14, 0, 1), k = 0.80 + 0.20 * (1 - f * f) - 0.05 * ((Math.floor(q) * 7) % 3); D.set([255 * k, 253 * k, 246 * k, 255 * a].map((v) => v | 0), i * 4); } const t = new THREE.DataTexture(D, N, 1); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.userData = { keep: 1 };
      O.warpM = nearFade(track(new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.7, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), 0.9));
      O.warp = [0, 1].map((k) => { const g = new THREE.BufferGeometry(), n2 = 7, P = new Float32Array(n2 * 6), T = [], I = [], N2 = []; for (let i = 0; i < n2; i++) { T.push(k * 0.012, i, 1 + k * 0.012, i); N2.push(0, 1, 0, 0, 1, 0); if (i) { const p = i * 2; I.push(p - 2, p - 1, p, p - 1, p + 1, p); } } g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); const m = new THREE.Mesh(g, O.warpM); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 2 + k; L.add(m); return m; }); }
    // 짠 자리: 줄마다 짜임이 다르다 (rows 그림에서 읽는다)
    { const D = O.rowsD = new Uint8Array(128 * 4), t = O.rowsT = new THREE.DataTexture(D, 128, 1); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; t.userData = { keep: 1 }; const u = O.webU = { uRows: { value: t }, uN: { value: 0 }, uSl: { value: 0 }, uMom: { value: 0 }, uC0: { value: new THREE.Vector3(1, 1, 1) }, uC1: { value: new THREE.Vector3(1, 1, 1) } };
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWb; attribute vec2 aWb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWb = aWb;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWb; uniform sampler2D uRows; uniform float uN, uSl, uMom; uniform vec3 uC0, uC1;').replace('#include <color_fragment>', `#include <color_fragment>
        { float d = max(0.0, vWb.y / ${LM.rowH.toFixed(4)} + uSl), id = floor(d), f = d - id, row = uN - 1.0 - id, px = fwidth(vWb.y) / ${LM.rowH.toFixed(4)}, nr = clamp(1.25 - px * 1.6, 0.0, 1.0);
          float t = row < -0.5 ? 0.9 : texture2D(uRows, vec2((row + 0.5) / 128.0, 0.5)).r; vec3 c = row < uMom - 0.5 ? uC1 : uC0; if (row < -0.5) c = uC1 * 0.86;
          float wi = floor(vWb.x / 0.0052), par = mod(wi + row, 2.0), cx = clamp(1.3 - fwidth(vWb.x) / 0.0052 * 2.0, 0.0, 1.0); float bump = 0.80 + 0.26 * sin(3.14159 * clamp(f, 0.0, 1.0)); c *= mix(0.96, bump, nr) * (1.0 + (par - 0.5) * 0.14 * cx * nr);
          float gap = (1.0 - t); c *= 1.0 - 0.62 * smoothstep(0.92 - 0.75 * gap, 1.0, f) * smoothstep(0.10, 0.45, gap) * max(nr, 0.45); c *= 1.0 - 0.10 * gap;
          float ed = smoothstep(0.158, 0.166, abs(vWb.x)); c *= 1.0 - 0.10 * ed; diffuseColor.rgb *= c; }`); }; m.customProgramCacheKey = () => 'web1'; O.webM = nearFade(track(m, 0.9));
      const n = 8, g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aWb', new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 2), 2).setUsage(THREE.DynamicDrawUsage)); const N3 = []; for (let i = 0; i <= n; i++) { N3.push(0, 1, 0, 0, 1, 0); if (i) { const p = i * 2; I.push(p - 2, p - 1, p, p - 1, p + 1, p); } } g.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); g.setIndex(I); O.web = new THREE.Mesh(g, O.webM); O.web.frustumCulled = false; O.web.receiveShadow = O.web.castShadow = true; L.add(O.web);
      O.wrap = mesh(new THREE.CylinderGeometry(1, 1, LM.W * 0.99, 18, 1, true).rotateZ(Math.PI / 2), O.wrapM = nearFade(track(new THREE.MeshStandardMaterial({ map: weaveTex(), roughness: 0.86, side: THREE.DoubleSide }), 0.9))); L.add(O.wrap); }
    O.weft = new Band(6, food(), 2); L.add(O.weft.m);
    // 쪽독: 검푸른 물에 붉은 구릿빛 거품(쪽꽃)
    { const Q = YARD.vat, g = O.vat = new THREE.Group(); g.position.set(Q.x, groundY(Q.x, Q.z), Q.z); g.rotation.y = Q.ry; g.scale.setScalar(U); { const v = mesh(vatGeo(), wet); v.position.y = -SUNK; g.add(v); } O.ink = mesh(inkGeo(), nearFade(track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0, envMapIntensity: 0.8 }), 0.9)), false); O.ink.position.y = VAT.y; g.add(O.ink); root.add(g); }
    // 널어 둔 태모시
    { const Q = YARD.rack; O.hank = new THREE.InstancedMesh(hankGeo(3), food(), CLOTH.tae); O.hank.castShadow = O.hank.receiveShadow = true; O.hank.frustumCulled = false; O.hank.count = 0; const g = new THREE.Group(); g.position.set(Q.x, groundY(Q.x, Q.z), Q.z); g.rotation.y = Q.ry; g.scale.setScalar(U); g.add(O.hank); root.add(g); }
  }

  // ---- 앉은 자리 ---- 사람 틀(m): x 왼쪽, y 위, z 앞
  const Z = { k: '', x: 0, y: 0, z: 0, f: 0, c: 1, s: 0 };
  function sit(k, st) { const q = seatOf(k, st); Z.k = k; Z.x = q.x; Z.z = q.z; Z.y = groundY(q.x, q.z); Z.f = q.face; Z.c = Math.cos(q.face); Z.s = Math.sin(q.face); return Z; }
  const me = (x, y, z, out = V()) => out.set(Z.x + (x * Z.c + z * Z.s) * U, Z.y + y * U, Z.z + (z * Z.c - x * Z.s) * U), toMe = (p, out = V()) => { const x = (p.x - Z.x) / U, z = (p.z - Z.z) / U; return out.set(x * Z.c - z * Z.s, (p.y - Z.y) / U, z * Z.c + x * Z.s); };

  // ---- 모시밭 ----
  let patchKey = '', hankKey = ''; const cA = new THREE.Color(), laid = [], QT = new THREE.Quaternion(), lean = new Map();
  const upright = (i, k, h, out) => { const [x, z] = YARD.patch[i], s = stalkAt(i, k), S = U * s.s; Q1.setFromUnitVectors(UP, T2.set(s.lx, 1, s.lz).normalize()).multiply(QT.setFromAxisAngle(UP, s.ry)); return out.compose(T3.set(x + s.x * U, groundY(x, z), z + s.z * U), Q1, T4.set(S * (0.55 + 0.45 * h), S * h, S * (0.55 + 0.45 * h))); };
  /** 모시밭: 자란 만큼 크고, 벤 자리는 그루만 남는다. a = 베는 몸짓 { i, g 쥔 수, hold 잘렸지만 아직 손에 쥔 수, hand 쥔 손(장면 자리), dt } */
  function field(c, a, dt) {
    const key = c.stand.map((p) => p.n + ',' + p.age).join('|'); if (!a && !laid.length && key === patchKey) return; patchKey = a || laid.length ? '' : key; const n = [0, 0, 0], M5 = new THREE.Matrix4();
    c.stand.forEach((p, i) => {
      const gr = growOf(p), left = p.n + (a && a.i === i ? a.hold : 0), y0 = groundY(...YARD.patch[i]); O.stub[i].visible = left < CLOTH.stalks; for (let k = 0; k < CLOTH.stalks; k++) {
        const young = left === 0, h = young ? 0.10 + 0.32 * Math.min(1, p.age / CLOTH.young) : gr; if ((!young && k >= left) || (young && p.age === 0)) continue; const s = stalkAt(i, k); upright(i, k, h, M4);
        const id = i * 10 + k, on = a && a.i === i && a.g > 0 && k >= left - a.g ? 1 : 0; let w = lean.get(id) || 0; if (a && (on || w > 0)) { w = clamp(w + (on ? a.dt / 0.13 : -a.dt / 0.22), 0, 1); w > 0 ? lean.set(id, w) : lean.delete(id); } if (w > 0 && a) { M4.decompose(T3, Q1, T4); T1.copy(a.hand).sub(T3); T1.y = Math.max(0.2, a.hand.y - y0); const l = T1.length(); QT.setFromUnitVectors(UP, T1.divideScalar(l)); Q1.slerp(QT, ease(w)); M4.compose(T3, Q1, T4); }
        O.stalk[s.v].setMatrixAt(n[s.v]++, M4);
      }
    });
    for (const q of laid) { q.t += dt; const e = ease(q.t / 0.62); T1.copy(q.p0).lerp(q.p1, e); T1.y += Math.sin(Math.PI * e) * 0.22 * U; Q1.copy(q.q0).slerp(q.q1, e); M5.compose(T1, Q1, q.s); O.stalk[q.v].setMatrixAt(n[q.v]++, M5); } O.stalk.forEach((m, v) => { m.count = n[v]; m.instanceMatrix.needsUpdate = true; m.visible = n[v] > 0; });
  }
  /** 벤 줄기: 왼팔에 안아 곁에 가지런히 눕힌다 */
  function lay(i, from, n, hand) { for (let j = 0; j < n; j++) { const k = from + j, s = stalkAt(i, k), m = laid.length, r = rng(hash(i, k, 5)); upright(i, k, 1, M4); const p0 = V(), q0 = new THREE.Quaternion(), sc = V(); M4.decompose(p0, q0, sc); T1.copy(hand).sub(p0).normalize(); QT.setFromUnitVectors(UP, T1); q0.copy(QT); const p1 = me(0.62 + (r() - 0.5) * 0.10, 0.03 + (m % 14) * 0.011, 0.62 + (r() - 0.5) * 0.16), dir = V(-Z.s * -1, 0.02 + 0.03 * r(), -Z.c * -1); dir.set(Math.sin(Z.f + Math.PI + (r() - 0.5) * 0.24), 0.03 + 0.03 * r(), Math.cos(Z.f + Math.PI + (r() - 0.5) * 0.24)).normalize(); laid.push({ v: s.v, p0, q0, p1, q1: new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r() * TAU)), s: sc, t: 0.001 + j * -0.02 }); } }
  function rack(c) {
    const L = c.tae.filter((t) => t.hang), key = L.map((t) => t.w + ':' + t.wet).join('|'); if (key === hankKey) return; hankKey = key; O.hank.count = L.length; O.hank.visible = L.length > 0; L.forEach((t, i) => { const x = ((i + 0.5) / CLOTH.tae - 0.5) * YARD.rack.len / U * 0.86; M4.makeTranslation(x, RACK.y + 0.012, 0); O.hank.setMatrixAt(i, M4); O.hank.setColorAt(i, cA.setRGB(...dim(rawTone(t.w), t.wet ? 0.78 : 1))); }); O.hank.instanceMatrix.needsUpdate = true; if (O.hank.instanceColor) O.hank.instanceColor.needsUpdate = true;
  }

  // ---- 베틀 ----
  const span = (o, a, b) => { o.position.copy(a); T4.copy(b).sub(a); const l = T4.length(); o.quaternion.setFromUnitVectors(UP, T4.divideScalar(l || 1)); o.scale.set(1, l, 1); };
  const V0 = V(), V1 = V(), fell = V(0, 0, LM.fell[1]); let rowsKey = '';
  const lineY = (z, y0, z0, y1, z1) => y0 + (y1 - y0) * (z - z0) / (z1 - z0);
  /** w = { s 앉음 0~1, h 잉아 들림 0~1, r 바디(0 친 자리 ~ 1), x·z 북, roll, from 씨실이 나온 쪽 ±1, run 북이 지나는 중, sl 새 줄이 밀려 들어오는 몫, tug } */
  function loom(c, w, eye) {
    const Lm = c.loom, on = !!(Lm && Lm.ready !== undefined), h = w.h, lift = lerp(LM.dn, LM.up, h) * (0.25 + 0.75 * w.s), rz = lerp(LM.reed[0], LM.reed[1], w.r), a = Math.asin(clamp((lift - LM.dn) / LM.wheel, 0, 0.95)); O.roll.rotation.x = a;
    const ly = LM.lap[0], lz = LM.lap[1], hy0 = LM.hed[0], fz = LM.fell[1] + (w.tug || 0) * 0.6 - (w.r < 0.06 ? 0.004 : 0), fy = lineY(fz, ly, lz, hy0, LM.hed[1]); fell.set(0, fy, fz);
    const yA = (z) => (z < LM.hed[1] ? lineY(z, fy, fz, hy0 + lift, LM.hed[1]) : hy0 + lift), sy = LM.spr[0] + 0.022, yB = (z) => lineY(z, fy, fz, sy, LM.spr[1]); O.yMid = (yA(w.z) + yB(w.z)) / 2;
    O.heddle.position.set(0, hy0 + lift + HED, LM.hed[1]); O.reed.position.set(0, lineY(rz, fy, fz, hy0 + lift * 0.4, LM.hed[1]), rz); O.reed.rotation.x = Math.asin((rz - LM.arm[1]) / LM.arm[0]); O.heddle.visible = O.reed.visible = O.web.visible = O.beam.visible = O.warp[0].visible = O.warp[1].visible = O.wrap.visible = O.chwal.visible = on; O.brow.forEach((o) => { o.visible = on; });
    O.shuttle.position.set(w.x, w.s > 0.5 ? O.yMid + (w.dy || 0) : LM.seat[0] + 0.030, w.s > 0.5 ? w.z : LM.seat[1] + 0.02); O.shuttle.rotation.set(0, w.s > 0.5 ? w.yaw || 0 : 0.5, w.roll || 0); const TD = LM.tread, ph = lerp(TD.up, TD.dn, h * w.s); O.shoe.position.set(TD.x, TD.y, TD.z); O.shoe.rotation.x = ph; V0.copy(TIP).applyAxisAngle(V1.set(1, 0, 0), a).add(T1.set(0, ...LM.roll)); span(O.pull, V0, V1.set(TD.x - 0.034, TD.y + Math.sin(ph) * 0.34 + 0.01, TD.z - 0.34));
    if (!on) return; O.brow.forEach((o, i) => { const s = i ? 1 : -1; V0.set(s * WX, BROW[0], BROW[1]).applyAxisAngle(V1.set(1, 0, 0), a).add(T1.set(0, ...LM.roll)); span(o, V0, V1.set(s * WX, hy0 + lift + HED + 0.004, LM.hed[1])); });
    // 날실 두 켜
    const st = [[fz, null], [lerp(fz, LM.hed[1], 0.5), null], [LM.hed[1], null], [0.32, null], [LM.spr[1] - 0.05, null], [LM.spr[1] + 0.05, null], [LM.beam[1] - 0.055, LM.beam[0] + 0.045]], put = (m, f) => { const P = m.geometry.attributes.position.array; st.forEach(([z, y], i) => { const yy = y ?? f(z), hw = LM.W / 2 * (z > 0.5 ? 1.02 : 1); P.set([-hw, yy, z, hw, yy, z], i * 6); }); m.geometry.attributes.position.needsUpdate = true; };
    const low = [LM.spr[0] - 0.060, LM.spr[1] - 0.05]; put(O.warp[0], (z) => (z <= LM.hed[1] ? yA(z) : z < low[1] ? lineY(z, hy0 + lift, LM.hed[1], low[0], low[1]) : lineY(z, low[0], low[1], LM.beam[0] + 0.045, LM.beam[1] - 0.055))); put(O.warp[1], (z) => (z < LM.spr[1] ? yB(z) : lineY(z, sy, LM.spr[1], LM.beam[0] + 0.045, LM.beam[1] - 0.055)));
    // 짠 천
    const R = Lm.rows, key = R.length + ':' + (R[R.length - 1] || 0) + ':' + (Lm.mom || 0); if (key !== rowsKey) { rowsKey = key; const from = Math.max(0, R.length - 128); void from; for (let i = 0; i < 128; i++) O.rowsD[i * 4] = i < R.length ? 40 + 215 * R[i] : 235; O.rowsT.needsUpdate = true; } const u = O.webU; u.uN.value = R.length; u.uSl.value = w.sl || 0; u.uMom.value = Lm.mom || 0; { const a = rawTone(Lm.weft ? Lm.weft.w : Lm.w), b = Lm.mom ? col(0xd9bf86) : dim(rawTone(Lm.w), 0.92); const wm = (c) => [c[0] * 1.06, c[1], c[2] * 0.84]; u.uC0.value.set(...wm(a)); u.uC1.value.set(...wm(b)); O.wrapM.color.setRGB(...wm(Lm.mom ? b : a)); O.warpM.color.setRGB(...wm(mixc(Lm.mom ? col(0xe0c890) : rawTone(Lm.w), [1, 1, 1], 0.3)).map((v) => v * 1.12)); }
    { const P = O.web.geometry.attributes.position.array, T = O.web.geometry.attributes.aWb.array, n = 8, len = Math.hypot(fy - ly - 0.018, fz - lz); for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(fz, lz, t), y = lerp(fy, ly + 0.018, t) - 0.003 * Math.sin(Math.PI * t), q = 1 - 0.02 * Math.sin(Math.PI * Math.min(1, t * 1.6)); P.set([-LM.W / 2 * q, y, z, LM.W / 2 * q, y, z], i * 6); T.set([-LM.W / 2, len * t, LM.W / 2, len * t], i * 4); } O.web.geometry.attributes.position.needsUpdate = O.web.geometry.attributes.aWb.needsUpdate = true; const r = 0.0205 + Math.min(0.016, 0.00022 * Math.max(0, R.length - 20)); O.wrap.scale.set(1, r, r); O.wrap.position.set(0, ly - 0.004, lz); }
    O.chwal.position.set(0, lerp(fy, ly + 0.018, 0.36) + 0.004, lerp(fz, lz, 0.36));
    // 씨실: 천 가장자리에서 북까지
    if (w.s > 0.5 && Lm.weft) { const c1 = rawTone(Lm.weft.w), x0 = w.from * LM.W / 2, e = T1.copy(eye), y1 = O.shuttle.position.y + 0.008, L2 = [V(x0, fy + 0.001, fz)]; if (w.run !== 2) L2.push(V(w.x + w.from * 0.05, y1, w.z)); else L2.push(V(-w.from * LM.W / 2, lerp(fy, y1, 0.4), fz + 0.055), V(w.x + w.from * 0.05, y1, w.z)); O.weft.line(L2, 0.0017, c1, V().copy(e)); } else O.weft.m.visible = false;
  }

  // ---- 일감 ---- (앉은이 틀, m)
  const F0 = V(0, 0.45, 0.89).normalize(), XX = V(1, 0, 0), FR = V(0, 0.12, 0.99), pts = Array.from({ length: 96 }, () => V()), tn = V(), sd = V();
  const tinted = (g) => { const m = new THREE.InstancedMesh(g, food(), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, cA.setRGB(1, 1, 1)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; }, tint = (m, c) => { m.setColorAt(0, cA.setRGB(...c)); m.instanceColor.needsUpdate = true; };
  function buildWork() {
    worked = true; if (!built) build(); const g = O.work = new THREE.Group(); g.scale.setScalar(U); g.visible = false; root.add(g); const put = (k, o) => { W[k] = o; g.add(o); return o; }, band = (k, n, cols) => { W[k] = new Band(n, food(), cols); if (cols > 4) W[k].gr = 0.11; g.add(W[k].m); };
    for (const [k, n, c] of [['rib', 88, 3], ['curl', 44, 3], ['stem', 10, 7], ['crk', 4, 2], ['hl', 44, 5], ['hr', 44, 5], ['thr', 24, 2]]) band(k, n, c);
    put('soku', mesh(sokuGeo(0.175, 0.070, (q) => barkHeap(q, 0, 0.045, 0, 15, 0.34, 3)), food())).position.set(-0.40, 0.425, -0.12);
    { const q = new THREE.Group(); for (let i = 0; i < 9; i++) { const m = mesh(curlGeo(i), food(), false), r = rng(i + 40); m.position.set((r() - 0.5) * 0.44, 0.0, 0.40 + r() * 0.26); m.rotation.y = r() * TAU; q.add(m); } put('shav', q); }
    { const q = new THREE.Group(); for (let i = 0; i < CLOTH.ribs; i++) { const p = new Paint(); barkHeap(p, 0, i * 0.004, (i - 2) * 0.020, 1, 0.42, 50 + i, mixc(BK.in, [1, 1, 0.85], 0.25)); q.add(mesh(p.geo(), food(), false)); } q.position.set(0.40, 0.426, -0.14); put('strand', q); }
    { const q = new THREE.Group(); q.add(mesh(sokuGeo(0.112, 0.046), food())); W.coil = tinted(coilGeo()); q.add(W.coil); put('coilB', q).position.set(0.375, 0.425, -0.10); }
    // 바느질감
    W.clM = clothMat(); { const top = 0.42; put('lapC', mesh(join([sheet(30, 26, (u, v) => { const x = lerp(-0.27, 0.27, u), p = lapAt(x, v); return [...p, 0.95 - 0.10 * Math.max(0, Math.sin(x * 24 + 1)) * v]; }, 8, 9), sheet(30, 10, (u, v) => { const x = lerp(-0.268, 0.268, u), w = v * (top - 0.004 * Math.sin(u * 20)), p = lapAt(x, w, 0.0056); return [...p, v > 0.93 ? 1.06 : 1.0]; }, 8, 4)]), W.clM)); }
    { const q = new Paint(); q.tube([{ p: V(-0.5, 0, 0), r: 0.0009, c: [1, 1, 1] }, { p: V(-0.40, 0.0013, 0), r: 0.0026, c: [1, 1, 1] }, { p: V(0.40, 0.0013, 0), r: 0.0026, c: [1, 1, 1] }, { p: V(0.5, 0, 0), r: 0.0009, c: [1, 1, 1] }], 6); W.stc = tintedN(q.geo(), 64); g.add(W.stc); const d = new Paint(); d.lathe(V(), UP, [[0.0042, 0, [1, 1, 1]], [0.0030, 0.0011, [1, 1, 1]], [0.0001, 0.0014, [1, 1, 1]]], 10); W.dot = tintedN(d.geo(), CLOTH.stitch + 1); g.add(W.dot); }
    { const q = new Paint(), ste = col(0xc8ced6); q.tube([{ p: V(0, 0, 0), r: 0.0003, c: ste }, { p: V(0, 0.012, 0), r: 0.0016, c: ste }, { p: V(0, 0.056, 0), r: 0.0021, c: dim(ste, 0.86) }, { p: V(0, 0.064, 0), r: 0.0024, c: dim(ste, 0.70) }, { p: V(0, 0.070, 0), r: 0.0012, c: dim(ste, 0.62) }], 8); put('ndl', mesh(q.geo(), nearFade(track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30, metalness: 0.25 }), 0.9)))); }
    // 쪽물에 담갔다 드는 천 (매 프레임 접힌다)
    W.dyM = clothMat(); W.dyM.color.setRGB(1, 1, 1); { const q = sheet(DN[0], DN[1], (u, v) => [u, -v, 0, 1], 6, 7); for (const k of ['position', 'color', 'normal']) q.attributes[k].setUsage(THREE.DynamicDrawUsage); put('dyC', mesh(q, W.dyM)).frustumCulled = false; }
    // 다 된 것
    W.hdM = clothMat(); put('bolt', mesh(foldGeo(), W.hdM)); put('coat', mesh(tunicGeo(), W.hdM)); W.coat.add(mesh(laceGeo(), food())); W.hank = tinted(hankGeo(7)); g.add(W.hank);
  }
  const tintedN = (q, n) => { const m = new THREE.InstancedMesh(q, food(), n); m.setColorAt(0, cA.setRGB(1, 1, 1)); m.receiveShadow = true; m.frustumCulled = false; m.count = 0; return m; };
  const DN = [26, 14];
  /** 점줄 pts[0..n)을 따라 띠를 그린다: f(i) → [반폭, 빛깔], n0 면이 보는 쪽, across 옆 방향(없으면 면과 길에 수직) */
  function ribbon(B, n, f, n0 = F0, across = null) { B.begin(); for (let i = 0; i < n; i++) { tn.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]); if (across) sd.copy(across); else { sd.crossVectors(n0, tn); if (sd.lengthSq() < 1e-10) sd.set(0, 1, 0); sd.normalize(); } const [w, c] = f(i); B.row(pts[i], sd, w, c, n0); } B.end(); }
  const LR = 0.86, IN = [V(-0.255, 0.775, 0.175), V(-0.385, 0.500, -0.07)], inL = 0.52;
  /** 훑기: 소쿠리에서 올라온 푸른 가닥이 칼을 지나며 벗겨져 왼손으로 간다 */
  function drawStrip(C, st, a) {
    if (a.ghost != null) { const n = 40, H = a.left; for (let i = 0; i < n; i++) { const d = (i / (n - 1) - 0.5) * 0.82, e = Math.abs(d); pts[i].set(H.x + Math.sign(d) * (0.010 + 0.05 * e) + 0.01 * Math.sin(e * 14 + a.t * 3), H.y - e + 0.02, H.z + 0.03 * Math.sin(e * 6) + d * 0.05); } ribbon(W.rib, n, (i) => [0.0115, dim(mixc(BK.in, [1, 1, 0.86], 0.35 + 0.1 * Math.sin(i)), 1.0)]); stripBits(st, a); return; }
    const HL = a.left, R = st.R[st.j], x = st.x, out = HL.distanceTo(KN), hang = 0.30, N = 86, u0 = Math.max(0, x - (out + hang) / LR), u1 = Math.min(1, x + inL / LR), us = (i) => lerp(u0, u1, i / (N - 1));
    for (let i = 0; i < N; i++) { const d = (us(i) - x) * LR; if (d >= 0) bez(KN, IN[0], IN[1], d / inL, pts[i]); else if (-d <= out) { const t = -d / out; pts[i].copy(KN).lerp(HL, t); pts[i].y -= 0.012 * Math.sin(Math.PI * t) * (1 - st.v * 0.8); } else { const e = -d - out; pts[i].set(HL.x + 0.012 * Math.sin(e * 9 + a.t), HL.y - e, HL.z + 0.02 * Math.sin(e * 6)); } }
    ribbon(W.rib, N, (i) => { const u = us(i), raw = u > x + 0.002, skin = raw || R.sk.some(([n, w]) => u >= n - 0.006 && u <= n + w), nd = R.nd.reduce((m, n) => Math.min(m, Math.abs(u - n)), 1), w = lerp(0.0150, 0.0098, u) * (nd < 0.012 ? 1.34 : 1); return [w * (raw ? 1 : 0.94), nd < 0.012 ? (skin ? BK.node : dim(BK.in, 0.80)) : skin ? dim(mixc(BK.out, BK.mid, 0.4 + 0.3 * Math.sin(u * 60)), 0.95 + 0.10 * Math.sin(u * 160)) : dim(mixc(BK.in, [1, 1, 0.86], 0.35 + 0.1 * Math.sin(u * 45)), 1.02)]; });
    const Lc = Math.min(0.60, st.curl * LR * 0.82), n = 42; if (Lc > 0.012) { let y = KN.y - 0.008, z = KN.z + 0.010, ph = 1.15; const ds = Lc / (n - 1); for (let i = 0; i < n; i++) { const s = i * ds, e = Lc - s; pts[i].set(KN.x + 0.004 - 0.05 * s + 0.010 * Math.sin(a.t * 5 + s * 9) * s * 3, y, z); const k = e < 0.20 ? lerp(46, 6, e / 0.20) : 0; ph += (k - (e >= 0.20 ? Math.max(0, ph) * 14 : 0)) * ds; y -= Math.cos(ph) * ds; z += Math.sin(ph) * ds; } ribbon(W.curl, n, (i) => [0.0088 * (1 - 0.35 * i / n), i % 7 < 1 ? BK.mid : BK.out], V(0, 0.2, 1), XX); }
    stripBits(st, a);
  }
  const stripBits = (st, a) => { W.soku.visible = true; W.shav.visible = true; W.shav.children.forEach((m, i) => { m.visible = i < (a.curls || 0); }); W.strand.visible = true; W.strand.children.forEach((m, i) => { m.visible = i < st.j - (a.ghost != null ? 1 : 0); }); };
  /** 째기: 이로 문 가닥이 Y자로 갈라진다. 틈이 치우치면 한쪽이 가늘어진다 (화면 왼쪽 = 오른손 쪽) */
  function drawSplit(C, st, a, eye) {
    const c1 = rawTone(C.w ?? 0.3), HL = a.left, HR = a.right, M = a.mouth, w0 = 0.0130; W.coilB.visible = true; tint(W.coil, c1); { const q = (st.j + (st.ph === 'roll' ? st.roll * 0.8 : 0)) / CLOTH.slivers, I = W.coil.geometry.index.count; W.coil.visible = q > 0.01; W.coil.geometry.setDrawRange(0, Math.floor(I * clamp(0.10 + 0.90 * q, 0, 1) / 24) * 24); }
    const line = (P, w = 0.0016) => W.thr.line(P, w, dim(c1, 1.02), eye);
    if (st.ph === 'roll') { const m = V(0.10, 0.70, 0.13), k = st.roll; line([V(0.375, 0.468, -0.10), V(0.30, 0.60, 0.02), V().copy(HL).lerp(m, 0), V().copy(HL).lerp(HR, 0.5).add(V(0, 0.012 - 0.02 * k, 0.01)), V(HR.x + 0.03, HR.y - 0.028, HR.z), V(HR.x - 0.07, HR.y - 0.030, HR.z + 0.02), V(HR.x - 0.13 + 0.03 * Math.sin(a.t * 30) * (st.on ? 1 : 0), HR.y - 0.055, HR.z + 0.05 - 0.05 * k)], 0.0019); return; }
    const mid = V().copy(HL).add(HR).multiplyScalar(0.5), dir = mid.clone().sub(M).normalize(), K = M.clone().addScaledVector(dir, lerp(0.215, 0.030, st.x)), P = st.P[st.j] || [], nS = 9; for (let i = 0; i < nS; i++) pts[i].copy(M).lerp(K, i / (nS - 1)); ribbon(W.stem, nS, (i) => [w0 * lerp(0.82, 1, i / (nS - 1)), dim(c1, 0.94 + 0.06 * (i % 2))], FR, XX);
    const ox = (st.r - 0.5) * 2 * w0; for (let i = 0; i < 3; i++) pts[i].copy(K).addScaledVector(dir, -0.030 * i / 2).add(V(ox * (1 - 0.10 * i), 0, 0.0022)); ribbon(W.crk, 3, (i) => [0.0014 * (1 - i * 0.42), [0.16, 0.10, 0.05]], FR, XX);
    for (const [k, H, s] of [['hr', HR, -1], ['hl', HL, 1]]) {
      const Lh = 0.045 + st.x * 0.60, d0 = K.distanceTo(H), n = 42, wAt = (d) => { const u = clamp(st.x - d / 0.60, 0, 1), r = P.length ? P[Math.min(P.length - 1, Math.floor(u / Math.max(0.001, st.x) * (P.length - 1)))] : 0.5; return w0 * (s < 0 ? r : 1 - r); }, c0x = s < 0 ? -w0 + st.r * w0 : st.r * w0;
      for (let i = 0; i < n; i++) { const d = Lh * i / (n - 1); if (d < d0) { const t = d / d0; pts[i].copy(K).lerp(H, t); pts[i].x += c0x * (1 - t); pts[i].y += 0.012 * Math.sin(Math.PI * t); } else { const e = d - d0; pts[i].set(H.x + s * 0.015 * Math.sin(e * 8), H.y - e, H.z + 0.014 * Math.sin(e * 7 + s)); } } ribbon(W[k], n, (i) => [Math.max(0.0014, wAt(Lh * i / (n - 1))), dim(c1, 0.92 + 0.10 * Math.sin(i * 1.3))], FR, XX);
    }
  }
  /** 바느질: 무릎 위 천의 솔기를 따라 땀이 놓인다 */
  function drawSew(C, st, a, eye) {
    dye(W.clM, C.bolt || C.b0); W.lapC.visible = true; const dark = (C.bolt || {}).c > 0.2, tc = dark ? [0.97, 0.95, 0.89] : [0.13, 0.22, 0.42], N = CLOTH.stitch, L = st.S[st.j], up = (p) => { T1.copy(p); return T1; }; let k = 0; const put = (x0, x1) => { const p = seamAt(x0 / N, V()), q = seamAt(x1 / N, V()), l = p.distanceTo(q); if (l < 0.001 || k >= 63) return; Q1.setFromUnitVectors(XX, T2.copy(q).sub(p).normalize()); M4.compose(p.lerp(q, 0.5).add(V(0, 0.0006, 0)), Q1, T3.set(l, 1, 1)); W.stc.setMatrixAt(k, M4); W.stc.setColorAt(k++, cA.setRGB(...tc)); }; void up;
    for (let i = 0; i < L.length; i++) if (i % 2 === 0) put(i ? L[i - 1] : 0, L[i]); W.stc.count = k; W.stc.visible = k > 0; W.stc.instanceMatrix.needsUpdate = true; if (W.stc.instanceColor) W.stc.instanceColor.needsUpdate = true;
    for (let i = 0; i <= N; i++) { M4.compose(seamAt(i / N, V()), Q1.identity(), T3.set(1, 1, 1)); W.dot.setMatrixAt(i, M4); W.dot.setColorAt(i, cA.setRGB(...(dark ? [0.62, 0.72, 0.88] : [0.52, 0.47, 0.40]))); } W.dot.count = N + 1; W.dot.visible = true; W.dot.instanceMatrix.needsUpdate = W.dot.instanceColor.needsUpdate = true;
    const last = L.length ? L[L.length - 1] : 0, p = seamAt(last / N, V()), e = a.eyeOf; if (a.needle) { W.ndl.visible = true; W.ndl.position.copy(a.needle.p); W.ndl.quaternion.setFromUnitVectors(UP, T1.set(-a.needle.u[0], -a.needle.u[1], -a.needle.u[2]).normalize()); } if (e) W.thr.line([p, V().copy(p).lerp(e, 0.5).add(V(0.0, st.on ? -0.012 : 0.016, 0.014)), e.clone()], 0.0017, tc, eye);
  }
  /** 쪽물: 두 손에 드리운 천. 물에서 나오면 누런 풀빛이다가 바람을 쐬며 푸르러진다 */
  function drawDye(b, st, a) {
    const g = W.dyC.geometry, P = g.attributes.position.array, K = g.attributes.color.array, [nx, ny] = DN, HL = a.left, HR = a.right, tgt = clothTone({ w: b.w, c: st.c }), was = clothTone({ w: b.w, c: st.dips ? st.c0 : b.c || 0 }), gr = mixc(mixc(was, col(0xa3b23c), 0.80), col(0x3e6a58), clamp(st.c - 0.25, 0, 0.7)), dip = st.y; W.dyC.visible = true; W.dyM.userData.u.uBl.value = st.u || 0; W.dyM.userData.u.uDamp.value = st.dips ? 1 : 0; let o = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, o += 3) {
      const u = i / nx, v = j / ny, q = u * 2 - 1, fl = Math.sin(u * 15.7 + 0.6), sw = 0.010 * Math.sin(a.t * 2.4 + v * 3 + u * 2) * v; P[o] = lerp(HR.x, HL.x, u) * (1 - 0.16 * v) + q * 0.012 + 0.010 * Math.sin(v * 7 + u * 5) * v; P[o + 1] = lerp(HR.y, HL.y, u) - 0.028 * Math.sin(Math.PI * u) - v * (0.375 + 0.030 * Math.sin(u * 9 + 1)) - 0.012; P[o + 2] = lerp(HR.z, HL.z, u) + fl * 0.027 * (0.30 + 0.70 * v) + sw;
      const e = st.dips ? clamp(st.ox * 1.75 - 0.75 * (0.5 + 0.5 * Math.sin(u * 7 + v * 5 + 2 * Math.sin(v * 6)) * (0.4 + 0.6 * v)), 0, 1) : 1, c = st.dips ? mixc(gr, tgt, ease(e)) : was, sh = 0.86 + 0.16 * fl; K[o] = c[0] * sh; K[o + 1] = c[1] * sh; K[o + 2] = c[2] * sh;
    } g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals(); void dip;
  }
  const RH2 = V(0, 0, 0);
  /** 다 된 것을 두 손에 든다 */
  function drawRes(C, a) {
    const r = C.res, m = a.held || RH2, tone = () => { dye(W.hdM, r); const c = W.hdM.color; c.setRGB(c.r * 1.12, c.g * 1.06, c.b * 0.96); }; if (C.k === 'weave') { tone(); W.bolt.visible = true; W.bolt.position.copy(m); W.bolt.rotation.set(0.42, 0, 0); } else if (C.k === 'sew') { tone(); W.coat.visible = true; W.coat.position.copy(m); W.coat.rotation.set(-0.10, 0, 0.02 * Math.sin(a.t * 1.3)); } else if (C.k === 'dye') drawDye(r, { ...C.st, y: 0, ox: 1 }, a); else if (C.k === 'strip') { W.hank.visible = true; tint(W.hank, dim(rawTone(r.w), 1)); W.hank.position.copy(m); W.hank.scale.set(0.92, 0.80, 0.92); } else if (C.k === 'split') { W.coilB.visible = W.coil.visible = true; tint(W.coil, rawTone(r.w ?? C.w ?? 0.4)); W.coil.geometry.setDrawRange(0, Infinity); W.coilB.position.copy(m); }
  }
  function work(s, dt, cam, a) {
    const C = a && a.C; if (O.work) { O.work.visible = !!C; for (const k in W) { const o = W[k]; if (o instanceof Band) o.m.visible = false; else if (o.isObject3D && k !== 'coil') o.visible = false; } } if (!C) return; if (!worked) { buildWork(); work(s, dt, cam, a); return; }
    const g = O.work, st = C.st, eye = toMe(cam); g.position.set(Z.x, Z.y, Z.z); g.rotation.y = Z.f; W.coilB.position.set(0.375, 0.425, -0.10); if (C.res) { drawRes(C, a); return; } if (!st) return;
    if (st.k === 'strip') { if (C.there) drawStrip(C, st, a); else { W.soku.visible = true; } } else if (st.k === 'split') { if (C.there) drawSplit(C, st, a, eye); } else if (st.k === 'sew') { if (C.there) drawSew(C, st, a, eye); } else if (st.k === 'dye') { if (C.there) drawDye(C.bolt, st, a); }
  }
  /** s 상태, a = cloth.js가 넘기는 것 */
  function sync(s, dt, cam, a, lum = 1) {
    const c = s.cloth, near = c && Math.hypot(2.2 - cam.x, 11 - cam.z) < (MOBILE ? 17 : 24); root.visible = !!near; if (!near) return; if (!built) build(); void lum;
    if (!a || a.C.k !== 'reap') { laid.length = 0; lean.clear(); } field(c, a && a.reap, dt); rack(c); { const f = Math.hypot(2.4 - cam.x, 6.3 - cam.z) > (MOBILE ? 5.2 : 8); if (f !== O.far) { O.far = f; O.stalk.forEach((m) => m.userData.lod(f)); } } O.loom.visible = !!c.have; O.vat.visible = !!c.vat; if (c.have) { const L = O.loom, eye = L.worldToLocal(T4.copy(cam).clone()); loom(c, a && a.weave ? a.weave : IDLE, eye); } work(s, dt, cam, a);
  }
  const IDLE = { s: 0, h: 0, r: 0.75, x: 0.10, z: -0.03, from: 1 };
  function reset() { patchKey = hankKey = rowsKey = ''; laid.length = 0; lean.clear(); }
  return { root, still, sync, reset, sit, me, toMe, lay, O, W, get midY() { return O.yMid; }, get seat() { return Z; }, get fell() { return fell; }, laid, fresh() { if (!built || warmed) return null; warmed = true; if (!worked) buildWork(); const L = []; root.traverse((o) => { if (o.material) L.push(o); }); return L; } };
}
