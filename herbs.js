// 의식주 — 산나물·버섯·뿌리 3D와 호미로 판 구덩이 (그리기만: 상태를 읽어 맞춘다)
// 포기 안의 치수는 미터, 장면에는 U배. 한가한 포기는 한 덩어리로 합치고, 손대는 포기만 낱개로 나눈다
import * as THREE from 'three';
import { HERBS, HERB } from './data.mjs';
import * as HB from './herbs.mjs';
import { U } from './gather.mjs';
import { rng, hash } from './world.mjs';
import { barkUV } from './village.js';
import { bake, foldShadow } from './merge.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const col = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const UP = V(0, 1, 0);
const SZ = { gosari: 1.42, chwi: 1.55, cap: 1.80 };      // 그림에서만 키운다: 풀숲에서도 눈에 띄게

// ---- 붓: 정점마다 빛깔과 바람 몫을 적으며 모양을 쌓는다 ----
class Paint {
  constructor() { this.P = []; this.C = []; this.W = []; this.I = []; this.J = []; }      // J = 한 바퀴 돌아 만난 이음매의 점 짝 (법선을 고른다)
  v(x, y, z, c, w = 0) { this.P.push(x, y, z); this.C.push(c[0], c[1], c[2]); this.W.push(w); return this.P.length / 3 - 1; }
  /** 굵기가 변하는 대: pts = [{ p, r, c, w }] */
  tube(pts, n = 6, tip = true) {
    const a = V(), b = V(), t = V(), base = this.P.length / 3; b.set(1, 0, 0);
    pts.forEach((q, i) => {
      t.copy(pts[Math.min(pts.length - 1, i + 1)].p).sub(pts[Math.max(0, i - 1)].p).normalize(); a.copy(b).addScaledVector(t, -b.dot(t)); if (a.lengthSq() < 1e-4) a.set(0, 0, 1).addScaledVector(t, -t.z); a.normalize(); b.copy(a); const c = V().crossVectors(t, a);
      for (let k = 0; k < n; k++) { const h = (k / n) * Math.PI * 2, x = Math.cos(h) * q.r, y = Math.sin(h) * q.r, s = q.shade ? q.shade(h) : 1; this.v(q.p.x + a.x * x + c.x * y, q.p.y + a.y * x + c.y * y, q.p.z + a.z * x + c.z * y, s === 1 ? q.c : [q.c[0] * s, q.c[1] * s, q.c[2] * s], q.w || 0); }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const p = base + i * n + k, q = base + i * n + (k + 1) % n; this.I.push(p, q, p + n, q, q + n, p + n); }
    if (tip) for (const [i, s] of [[0, -1], [pts.length - 1, 1]]) { const q = pts[i], m = this.v(q.p.x, q.p.y, q.p.z, q.cap || q.c, q.w || 0), j = base + i * n; for (let k = 0; k < n; k++) s > 0 ? this.I.push(m, j + k, j + (k + 1) % n) : this.I.push(m, j + (k + 1) % n, j + k); }
    return this;
  }
  /** 잎: b 밑, d 뻗는 쪽(수평 단위), e0 선 각, L 길이, w(t) 반폭, o = { droop 휨, fold 골, serr 톱니 수, tooth, lobe 심장 귀, c0 밑 빛깔, c1 끝, rib 잎맥, edge 가장자리, bite(t, 쪽) 벌레 먹은 몫, w0·w1 바람 } */
  leaf(b, d, e0, L, wid, o = {}) {
    const M = o.rows || 8, base = this.P.length / 3, side = V(-d.z, 0, d.x), p = b.clone(), n = V(), ax = V(); let e = e0; const cols = o.rib ? [-1, -0.55, -0.075, 0, 0.075, 0.55, 1] : [-1, -0.55, 0, 0.55, 1], nc = cols.length;
    for (let i = 0; i <= M; i++) {
      const t = i / M; ax.copy(d).multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e)); n.crossVectors(side, ax).normalize(); if (n.y < 0) n.negate(); let w = wid(t);
      for (const s of cols) {
        let ww = w * Math.abs(s); if (Math.abs(s) === 1) { if (o.serr) ww *= 1 + (o.tooth ?? 0.12) * (i % 2 ? 1 : -0.6) * Math.min(1, t * 6) * (t < 0.97 ? 1 : 0); if (o.bite) ww *= 1 - o.bite(t, s); }
        const back = o.lobe ? o.lobe * L * Math.max(0, 1 - t / 0.28) * Math.pow(Math.abs(s), 1.5) : 0, lift = (o.fold ?? 0.25) * ww + (o.wave || 0) * Math.sin(t * 9 + s * 2 + (o.ph || 0)) * Math.abs(s);
        const x = p.x + side.x * ww * Math.sign(s) + n.x * lift - ax.x * back, y = p.y + side.y * ww * Math.sign(s) + n.y * lift - ax.y * back, z = p.z + side.z * ww * Math.sign(s) + n.z * lift - ax.z * back;
        let c = mixc(o.c0, o.c1, t); const as = Math.abs(s); if (s === 0 && o.rib) c = mixc(c, o.rib, 0.80 * (1 - t * 0.6)); else if (as < 0.1) c = c.map((q) => q * 0.86); if (as === 1 && o.edge) c = mixc(c, o.edge, o.edgeK ?? 0.5); if (as === 0.55) { const vn = (i + 1) % 3 === 0; c = vn && o.rib ? mixc(c, o.rib, 0.30 * (1 - t)) : c.map((q) => q * (0.93 + 0.05 * (i % 2))); }
        this.v(x, y, z, c, lerp(o.w0 ?? 0.5, o.w1 ?? 1, t));
      }
      p.addScaledVector(ax, L / M); e -= (o.droop ?? 0.8) / M;
    }
    for (let i = 0; i < M; i++) for (let k = 0; k < nc - 1; k++) { const q = base + i * nc + k; this.I.push(q, q + 1, q + nc, q + 1, q + nc + 1, q + nc); }
    return this;
  }
  /** 돌려 빚은 것: prof = [[r, y, 빛깔(각, 줄) 또는 빛깔]] */
  lathe(o, axis, prof, n = 16, w = 0, flip = false) {
    const a = V(1, 0, 0), base = this.P.length / 3; if (Math.abs(axis.x) > 0.8) a.set(0, 0, 1); a.addScaledVector(axis, -a.dot(axis)).normalize(); const c = V().crossVectors(axis, a);
    prof.forEach(([r, y, k, wob], j) => { for (let i = 0; i <= n; i++) { const h = (i / n) * Math.PI * 2, q = r * (wob ? wob(h) : 1), x = Math.cos(h) * q, z = Math.sin(h) * q, kc = typeof k === 'function' ? k(h, j, i) : k; this.v(o.x + axis.x * y + a.x * x + c.x * z, o.y + axis.y * y + a.y * x + c.y * z, o.z + axis.z * y + a.z * x + c.z * z, kc, w); } });
    for (let j = 0; j < prof.length; j++) this.J.push(base + j * (n + 1), base + j * (n + 1) + n);
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const p = base + j * (n + 1) + i; flip ? this.I.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2) : this.I.push(p, p + 1, p + n + 1, p + 1, p + n + 2, p + n + 1); } return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.W, 1)); g.setIndex(this.I); g.computeVertexNormals(); const N = g.attributes.normal, m = V(), o = V(); for (let i = 0; i < this.J.length; i += 2) { const p = this.J[i], q = this.J[i + 1]; m.fromBufferAttribute(N, p).add(o.fromBufferAttribute(N, q)); if (m.lengthSq() < 1e-8) continue; m.normalize(); N.setXYZ(p, m.x, m.y, m.z); N.setXYZ(q, m.x, m.y, m.z); } return g; }
}

// ---- 야생 아스파라거스 ---- 가늘고 곧은 들순. 밑동은 희읍스름한 자줏빛으로 나무처럼 질기고, 위로 갈수록 연한 풀빛이다. 세모난 비늘잎이 나선으로 붙고 끝에서 촘촘히 포개진다
const GO = { hard: col(0xc4a898), hard2: col(0x8e6474), mid: col(0x86a05c), soft: col(0x93c452), tip: col(0x7c9a50), bud: col(0x74567c), scale: col(0x8c6688), scale2: col(0xcdb592), cut: col(0xe6f2c6), dry: col(0xcfae72), dry2: col(0x9c7848) };
export function shootPath(p, N = 11, bend = null) {      // 줄기 가운뎃줄. bend = { u 쥔 높이, a 꺾인 각, x·z 당기는 쪽, brittle }
  const out = [], q = V(p.x * SZ.gosari, 0, p.z * SZ.gosari), d = V(), s = p.h * SZ.gosari / (N - 1), bx = bend ? bend.x : 0, bz = bend ? bend.z : 0; let lean = 0;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1); out.push(q.clone()); lean = p.lm * (0.4 + 1.2 * t) + 0.10 * Math.max(0, t - 0.72) / 0.28; let b = 0; if (bend) { const k = bend.brittle ? ease((t - bend.u + 0.05) / 0.10) : ease((t + 0.02) / Math.max(0.2, bend.u + 0.12)); b = bend.a * k; }
    d.set(Math.cos(p.la) * Math.sin(lean) * (1 - Math.min(1, b)), Math.cos(lean), Math.sin(p.la) * Math.sin(lean) * (1 - Math.min(1, b))); if (b) { d.multiplyScalar(Math.cos(b)); d.x += bx * Math.sin(b); d.z += bz * Math.sin(b); } d.normalize(); q.addScaledVector(d, s);
  }
  return out;
}
const SH = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.90, 0.94, 0.975, 1];
function paintShoot(g, p, o = {}) {      // from·to: 줄기의 어느 토막만 (꺾인 위쪽·남은 그루)
  const N = 11, path = shootPath(p, N, o.bend), from = o.from ?? 0, to = Math.min(1, o.to ?? 1), H = p.h * SZ.gosari, at = (t) => { const f = clamp(t, 0, 1) * (N - 1), i = Math.min(N - 2, f | 0); return path[i].clone().lerp(path[i + 1], f - i); }, R = 0.0080 * (0.80 + p.h * 1.1), B = 0.80;
  const rad = (t) => R * (t < B ? 1.30 - 0.42 * t : 0.964 * (1 + 0.20 * Math.sin(Math.PI * clamp((t - B) / 0.12, 0, 1))) * Math.pow(Math.max(0, 1 - ((t - B) / (1 - B)) ** 2), 0.72)) + 0.0004;
  const cAt = (t) => { const k = clamp((t - p.tough + 0.07) / 0.14, 0, 1); return t < p.tough + 0.07 ? mixc(mixc(GO.hard2, GO.hard, clamp(t / Math.max(0.08, p.tough) * 1.1, 0, 1)), GO.mid, k) : mixc(mixc(GO.mid, GO.soft, clamp((t - p.tough - 0.02) / 0.25, 0, 1)), GO.tip, clamp((t - 0.76) / 0.14, 0, 1)); };
  const T = [from, ...SH.filter((t) => t > from + 0.02 && t < to - 0.02), to], L = T.map((t) => ({ p: at(t), r: rad(t), c: cAt(t), cap: t > 0.99 ? GO.bud : GO.cut, w: t * t, shade: (h) => 0.90 + 0.14 * Math.sin(h + p.tw) })); if (from === 0) L.unshift({ ...L[0], p: L[0].p.clone().setY(-0.022) }); g.tube(L, 6);
  // 비늘잎: 아래는 드물고 끝은 촘촘하다
  const scale = (t, a, len, k) => {
    if (t < from + 0.01 || t > to - 0.012) return; const q = at(t), ax = at(t + 0.05).sub(at(t - 0.05)).normalize(), n = V(Math.cos(a), 0, Math.sin(a)); n.addScaledVector(ax, -n.dot(ax)).normalize(); const s = V().crossVectors(ax, n), r = rad(t), t1 = Math.min(0.997, t + len / H), e = at(t1).addScaledVector(n, rad(t1) * 1.10 + 0.0010 + (1 - k) * 0.0012), w = t * t, c = mixc(GO.scale, mixc(GO.tip, GO.bud, 0.55), k);
    const v = (x, cc) => g.v(x.x, x.y, x.z, cc, w), b0 = v(q.clone().addScaledVector(n, r * 0.74).addScaledVector(s, r * 0.84), c), b1 = v(q.clone().addScaledVector(n, r * 0.74).addScaledVector(s, -r * 0.84), c), m = v(at(lerp(t, t1, 0.36)).addScaledVector(n, rad(lerp(t, t1, 0.36)) * 1.20 + 0.0006), mixc(c, GO.tip, 0.30)), tp = v(e, mixc(c, GO.scale2, 0.55 - 0.35 * k)); g.I.push(b1, b0, m, b0, tp, m, tp, b1, m);
  };
  for (let i = 0; i < 6; i++) scale(0.11 + i * 0.108, p.tw + i * 2.4, 0.021, 0); for (let i = 0; i < 15; i++) scale(0.735 + i * 0.0165, p.tw + 1.1 + i * 2.4, lerp(0.034, 0.020, i / 14), 0.35 + 0.65 * i / 14);
}
// ---- 마늘냉이 ---- 숲 가장자리 그늘에 난다. 긴 잎자루 끝에 심장꼴 톱니 잎이 달리고, 한가운데 선 꽃대에 잘고 흰 네 잎 꽃이 모여 핀다. 어린 잎은 연둣빛, 묵은 잎은 짙고 벌레 먹었다
const CH = { young: col(0xb8dc6c), leaf: col(0x72a842), old: col(0x4a763c), brown: col(0xa08a4c), rib: col(0xd6eaa8), stalk: col(0x8a626c), stalk2: col(0xa8c87a), pet: col(0xfdfdf4), eye: col(0xe6dc86), bud: col(0xa4c868) };
const heart = (W) => (t) => W * (t < 0.24 ? 0.70 + 0.30 * Math.sin(t / 0.24 * Math.PI / 2) : Math.pow(Math.max(0, 1 - (t - 0.24) / 0.76), 0.66)) + (t >= 1 ? 0 : 0.0006), BLOOM = 0.27;
function paintLeaf(g, p, i, o = {}) {
  if (p.bud) { paintBloom(g, p, o.up || 0); return; }
  const d = V(Math.cos(p.a), 0, Math.sin(p.a)), r = rng(hash(i + 1, Math.round(p.a * 1000))), k = p.old, up = p.up + (o.up || 0), el = lerp(1.45, up, 0.5), ln = p.len * 1.35, sz = p.size * SZ.chwi, tip = d.clone().multiplyScalar(Math.cos(up) * ln).setY(Math.sin(up) * ln), mid = d.clone().multiplyScalar(Math.cos(el) * ln * 0.55).setY(Math.sin(el) * ln * 0.55);
  g.tube([{ p: V(), r: 0.0044, c: CH.stalk, w: 0 }, { p: mid, r: 0.0036, c: mixc(CH.stalk, CH.stalk2, 0.6), w: 0.3 }, { p: tip, r: 0.0028, c: CH.stalk2, w: 0.6 }], 5, false); const base = k < 0.55 ? mixc(CH.young, CH.leaf, k / 0.55) : mixc(CH.leaf, CH.old, (k - 0.55) / 0.45), b0 = r(), b1 = r();
  g.leaf(tip, d, up * 0.42 - 0.12, sz * 1.18, heart(sz * 0.60), { rows: 15, serr: true, tooth: 0.115, lobe: 0.26, fold: 0.20, wave: 0.0035, ph: i, droop: 0.55 + k * 0.45, c0: base.map((q) => q * 0.84), c1: base.map((q) => q * 1.08), rib: CH.rib, edge: k > 0.6 ? CH.brown : CH.young, edgeK: k > 0.6 ? (k - 0.5) * 1.3 : 0.24, bite: k > 0.62 ? (t, s) => (Math.abs(t - 0.35 - 0.4 * (s > 0 ? b0 : b1)) < 0.07 ? 0.46 : 0) : null, w0: 0.6, w1: 1 });
}
/** 꽃대: 남겨 두면 씨가 앉아 또 난다 */
function paintBloom(g, p, up) {
  const r = rng(hash(Math.round(p.a * 1000), 77)), lean = 0.07 - up * 0.8, d = V(Math.cos(p.a), 0, Math.sin(p.a)), at = (t) => d.clone().multiplyScalar(BLOOM * t * Math.sin(lean * t)).setY(BLOOM * t * Math.cos(lean * t)), S = []; for (let i = 0; i <= 5; i++) { const t = i / 5; S.push({ p: at(t), r: 0.0046 - 0.0020 * t, c: mixc(CH.stalk, CH.stalk2, Math.min(1, t * 2.2)), w: t * t }); } g.tube(S, 5, false);
  for (let i = 0; i < 5; i++) { const t = 0.30 + i * 0.13, a = p.a + 0.8 + i * 2.4, sz = 0.075 * (1 - 0.55 * i / 4); g.leaf(at(t), V(Math.cos(a), 0, Math.sin(a)), 0.55, sz, heart(sz * 0.42), { rows: 7, serr: true, tooth: 0.20, fold: 0.22, droop: 0.9, c0: CH.leaf.map((q) => q * 0.86), c1: mixc(CH.leaf, CH.young, 0.45), edge: CH.young, edgeK: 0.25, w0: t * t, w1: t * t + 0.3 }); }
  // 네 잎 꽃 열둘 남짓이 나지막한 반구로 모이고, 한가운데는 아직 봉오리다
  const O = at(1), ax = at(1).sub(at(0.9)).normalize(), e1 = V(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), e2 = V().crossVectors(ax, e1);
  for (let i = 0; i < 16; i++) {
    const bud = i < 4, q = Math.sqrt((i + 0.4) / 16), h = i * 2.4, u = e1.clone().multiplyScalar(Math.cos(h)).addScaledVector(e2, Math.sin(h)), c = O.clone().addScaledVector(u, 0.034 * q).addScaledVector(ax, 0.020 * (1 - q * q) + 0.004), n = ax.clone().addScaledVector(u, q * 0.85).normalize(); g.tube([{ p: O.clone().addScaledVector(ax, -0.012 * q), r: 0.0010, c: CH.stalk2, w: 1 }, { p: c, r: 0.0009, c: CH.bud, w: 1 }], 3, false);
    if (bud) { g.lathe(c.clone().addScaledVector(n, -0.001), n, [[0.0004, 0, CH.bud], [0.0034, 0.0030, CH.bud], [0.0026, 0.0066, mixc(CH.bud, CH.pet, 0.6)], [0.0003, 0.0086, CH.pet]], 5, 1, true); continue; }
    const f = V(0, 1, 0).addScaledVector(n, -n.y); if (f.lengthSq() < 1e-4) f.set(1, 0, 0); f.normalize(); const k = V().crossVectors(n, f), L = 0.0112 * (0.88 + 0.24 * r()), t0 = r() * 1.5; for (let j = 0; j < 4; j++) { const a = t0 + j * Math.PI / 2, U1 = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(k, Math.sin(a)), V1 = V().crossVectors(n, U1), v = (x, y, z, cc) => { const w = c.clone().addScaledVector(U1, x).addScaledVector(V1, y).addScaledVector(n, z); return g.v(w.x, w.y, w.z, cc, 1); }, i0 = v(0, 0, 0.0012, CH.eye), i1 = v(L * 0.62, L * 0.36, 0.0022, CH.pet), i2 = v(L, 0, 0.0012, CH.pet), i3 = v(L * 0.62, -L * 0.36, 0.0022, CH.pet); g.I.push(i0, i2, i1, i0, i3, i2); }
  }
}
// ---- 느타리버섯 ---- 쓰러진 참나무 옆구리에 조가비꼴 갓이 켜켜이 포개져 난다. 어린 것은 잿빛 도는 갈색에 가장자리가 말렸고, 다 핀 것은 빛이 바래고 가장자리가 물결친다. 흰 주름이 한쪽에 붙은 짧은 대까지 내려온다
const PY = { dark: col(0x7e664c), cap: col(0xb99c78), pale: col(0xd2bd92), old: col(0xf4e4c0), gill: col(0xf6ecd4), gill2: col(0xc8b698), stem: col(0xf8efdc) };
export const LOG_R = 0.135, LOG_L = 1.75;      // 버섯 난 통나무 (m)
/** 버섯이 붙은 자리 o와 대가 뻗는 쪽 n (포기 안 좌표, 통나무 = x축) */
export function capAt(p) { const y = Math.cos(p.th), z = Math.sin(p.th), s = p.th < 0 ? -1 : 1; return { o: V(p.u, LOG_R * (0.86 + 0.95 * y), LOG_R * 0.95 * z), n: V(0, y * 0.80 + 0.36, z * 0.80 + s * 0.28).normalize() }; }
const TWIST = 1.1;      // 비틀어 떼는 각
/** 붓 q에 그린 것을 g의 자리 a로 옮겨 붙인다 */
function lay(g, q, a) { const n = g.P.length / 3; for (let k = 0; k < q.P.length; k += 3) g.P.push(q.P[k] + a.x, q.P[k + 1] + a.y, q.P[k + 2] + a.z); g.C.push(...q.C); g.W.push(...q.W); g.I.push(...q.I.map((v) => v + n)); g.J.push(...q.J.map((v) => v + n)); }
function paintCap(g, p, i) {      // 제 밑동을 원점으로
  const r = rng(hash(i + 3, Math.round(p.tw * 1000))), R = p.size * SZ.cap / 2, op = Math.min(1.15, p.open), A = capAt(p).n, sd = p.th < 0 ? -1 : 1, seed = r() * 9, yaw = (r() - 0.5) * 0.7, up = V(Math.sin(yaw) * 0.10, 1, sd * 0.30).normalize(), e1 = V(Math.sin(yaw), 0, sd * Math.cos(yaw)); e1.addScaledVector(up, -e1.dot(up)).normalize(); const e2 = V().crossVectors(up, e1);
  const sh = R * lerp(0.72, 0.58, op), S = A.clone().multiplyScalar(sh), C0 = S.clone().addScaledVector(e1, R * 0.44).addScaledVector(up, R * 0.10), nr = 26, H = R * lerp(0.52, 0.20, Math.min(1, op)), roll = lerp(0.30, 0.05, Math.min(1, op)), age = clamp((op - 0.25) / 0.75, 0, 1);
  const edge = (h) => { const c = Math.cos(h), b = Math.max(0, -c); return R * (0.93 + 0.09 * c - 0.24 * b * b) * (1 + (0.028 + 0.034 * age) * Math.sin(h * 3 + seed) + (0.018 + 0.030 * age) * Math.sin(h * 5 + seed * 2.1) + 0.014 * Math.sin(h * 9 + seed * 3)); }, wavy = (h) => R * 0.13 * Math.max(0, op - 0.62) * (Math.sin(h * 4 + seed) + 0.6 * Math.sin(h * 7 + seed * 1.7));
  const rim = mixc(PY.cap, PY.old, age), mid = mixc(PY.dark, PY.pale, age * 0.85), base = g.P.length / 3, put = (w, c) => g.v(w.x, w.y, w.z, c, 0), on = (h, q, y) => { const e = edge(h) * q; return C0.clone().addScaledVector(e1, Math.cos(h) * e).addScaledVector(e2, Math.sin(h) * e).addScaledVector(up, y); };
  // 겉: 대가 붙은 쪽이 살짝 꺼진다 → 말린 가장자리 → 주름 진 밑이 대로 모인다
  const Q = [0.0001, 0.30, 0.56, 0.78, 0.92, 1]; for (const q of Q) for (let k = 0; k < nr; k++) { const h = k / nr * Math.PI * 2, dent = R * 0.16 * age * Math.max(0, 1 - Math.hypot(Math.cos(h) * q + 0.42, Math.sin(h) * q) * 1.7), st = 0.95 + 0.09 * Math.sin(k * 2.3 + seed * 3) * q; put(on(h, q, H * (1 - Math.pow(q, 2.3)) - dent + wavy(h) * q * q * q), mixc(mid, rim, Math.pow(q, 1.7)).map((c) => c * st)); }
  for (const [q, y, c] of [[1 - roll * 0.30, -R * (0.05 + roll * 0.55), mixc(rim, PY.gill, 0.35)], [1 - roll * 1.05 - 0.05, -R * (0.06 + roll * 0.42), null]]) for (let k = 0; k < nr; k++) { const h = k / nr * Math.PI * 2; put(on(h, q, y + wavy(h) * 0.9), c || (k % 2 ? PY.gill : PY.gill2)); }
  const foot = S.clone().multiplyScalar(0.62); for (const q of [0.45, 0.93]) for (let k = 0; k < nr; k++) { const h = k / nr * Math.PI * 2, a = on(h, 1 - roll * 1.05 - 0.05, -R * (0.06 + roll * 0.42) + wavy(h) * 0.9), w = a.lerp(foot, q); w.addScaledVector(up, -R * 0.07 * Math.sin(Math.PI * q)); put(w, (k % 2 ? PY.gill : PY.gill2).map((c) => c * (1 - 0.10 * q))); }
  for (let j = 0; j < 9; j++) for (let k = 0; k < nr; k++) { const a = base + j * nr + k, b = base + j * nr + (k + 1) % nr; g.I.push(a, a + nr, b, b, a + nr, b + nr); }
  const sm = A.clone().multiplyScalar(sh * 0.42); g.tube([{ p: A.clone().multiplyScalar(-0.014), r: R * 0.27, c: PY.stem.map((q) => q * 0.80) }, { p: sm, r: R * 0.19, c: PY.stem }, { p: S.clone().multiplyScalar(0.86), r: R * 0.24, c: PY.gill }], 8, false);
}
// ---- 파스닙 ---- 깃꼴로 갈라진 톱니 잎이 한 뿌리에서 모여 선다(첫해 포기라 뿌리가 연하다). 뿌리 정수리가 흙 위로 살짝 나와 있다
const DE = { leaf: col(0x4c8534), leaf2: col(0x93c250), rib: col(0xcfe29a), stalk: col(0xc4d694), stalk2: col(0x86a656), root: col(0xeadbb2), root2: col(0xbf9e68), fl: col(0xe6c62c), fl2: col(0xf8e872), fl3: col(0xb0921e) };
const ovate = (W, k = 0.42) => (t) => W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), k + 0.25)), 0.82) + (t > 0 && t < 1 ? 0.0004 : 0);
/** 톱니 난 작은 잎 한 장: b 밑, d 뻗는 쪽, n 겉이 보는 쪽, L 길이, W 반폭 */
function blade(g, b, d, n, L, W, c0, c1, w, teeth = 4) {
  const s = V().crossVectors(n, d), M = teeth * 2, base = g.P.length / 3; for (let i = 0; i <= M; i++) { const u = i / M, hw = i === M ? 0 : W * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.80) * (i % 2 ? 1.12 : 0.88) + (i ? 0 : W * 0.10), c = mixc(c0, c1, u), y = -0.22 * L * u * u, f = i % 2 ? 0.34 * L / M : 0; for (const q of [-1, 0, 1]) g.v(b.x + d.x * (L * u + (q ? f : 0)) + s.x * q * hw + n.x * (y + (q ? hw * 0.26 : 0)), b.y + d.y * (L * u + (q ? f : 0)) + s.y * q * hw + n.y * (y + (q ? hw * 0.26 : 0)), b.z + d.z * (L * u + (q ? f : 0)) + s.z * q * hw + n.z * (y + (q ? hw * 0.26 : 0)), q ? c.map((e) => e * (i % 2 ? 1.08 : 0.88)) : mixc(c, DE.rib, 0.34), w); }
  for (let i = 0; i < M; i++) { const a = base + i * 3; g.I.push(a + 1, a + 4, a + 2, a + 2, a + 4, a + 5, a, a + 4, a + 1, a, a + 3, a + 4); }
}
/** 깃꼴잎: b 밑, d 뻗는 쪽(수평 단위), e0 선 각, L 길이, N 쌍, z 작은 잎 길이 */
function pinnate(g, b, d, e0, L, N, z, droop, tone, w0, w1) {
  const K = 7, sd = V(-d.z, 0, d.x), P = [], T = [], p = b.clone(); let e = e0; for (let i = 0; i <= K; i++) { const t = d.clone().multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e)); P.push(p.clone()); T.push(t); p.addScaledVector(t, L / K); e -= droop / K; }
  g.tube(P.map((q, i) => ({ p: q, r: lerp(0.0062, 0.0016, i / K), c: mixc(DE.stalk, DE.stalk2, i / K).map((c) => c * tone), w: lerp(w0, w1, i / K) })), 4, false); const at = (t) => { const f = t * K, i = Math.min(K - 1, f | 0); return P[i].clone().lerp(P[i + 1], f - i); }, tan = (t) => T[Math.min(K, Math.round(t * K))];
  const one = (t, x, y, size) => { const a = tan(t), dl = sd.clone().multiplyScalar(x).addScaledVector(a, y).addScaledVector(UP, -0.10).normalize(), n = V().crossVectors(sd, a); n.addScaledVector(dl, -n.dot(dl)).normalize(); const k = tone * (0.92 + 0.16 * Math.abs(Math.sin(t * 40 + x * 3))); blade(g, at(t), dl, n, size, size * 0.31, DE.leaf.map((c) => c * k), mixc(DE.leaf, DE.leaf2, 0.62).map((c) => c * k), lerp(w0, w1, t)); };
  for (let i = 0; i < N; i++) { const f = N > 1 ? i / (N - 1) : 0, t = lerp(0.34, 0.86, f); for (const s of [-1, 1]) one(t + s * 0.012, s * 0.90, 0.42, z * lerp(1, 0.78, f)); } one(1, 0, 1, z * 1.16); for (const s of [-1, 1]) one(0.98, s * 0.62, 0.80, z * 0.66);
}
function paintVine(g, seed, cut) {      // cut: 캐는 동안에는 잎을 걷어 묶고 꼭지만 남긴다
  const r = rng(seed); g.lathe(V(0, -0.030, 0), UP, [[0.027, 0, DE.root2], [0.031, 0.014, DE.root], [0.027, 0.027, (h) => mixc(DE.root, DE.root2, 0.30 + 0.25 * Math.sin(h * 5 + seed))], [0.016, 0.034, DE.root2], [0.002, 0.036, DE.stalk2]], 14, 0, true);
  if (cut) { for (let i = 0; i < 7; i++) { const a = i * 2.4 + r(), q = 0.35 + 0.65 * i / 6, d = V(Math.cos(a), 0, Math.sin(a)), S = []; for (let k = 0; k <= 3; k++) { const t = k / 3; S.push({ p: V(d.x * q * (0.012 + t * 0.014), t * (0.065 + 0.03 * (i % 3)), d.z * q * (0.012 + t * 0.014)), r: 0.0058 - t * 0.0010, c: mixc(DE.stalk, DE.stalk2, t * 0.8), cap: col(0xeef4d4), w: 0 }); } g.tube(S, 6); } return; }
  for (let i = 0; i < 9; i++) { const in_ = i > 5, a = i * 2.4 + r() * 0.4, d = V(Math.cos(a), 0, Math.sin(a)), L = (in_ ? 0.30 : 0.45) * (0.88 + r() * 0.24); pinnate(g, V(d.x * 0.011, 0.002, d.z * 0.011), d, in_ ? 1.36 + r() * 0.12 : 1.04 + r() * 0.20, L, in_ ? 3 : 4, (in_ ? 0.062 : 0.080) * (0.9 + r() * 0.2), in_ ? 0.6 : 1.15, 0.84 + r() * 0.28, 0.05, 0.75); }
}
// ---- 곁에 남은 것 ---- 따거나 캐지 않는다. 들에서 포기를 찾는 표시: 아스파라거스는 지난해 마른 줄기, 파스닙은 이태째 포기의 노란 꽃대(꽃이 핀 것은 뿌리가 나무처럼 질겨 캐지 않는다)
function umbel(g, o, ax, R, n, seed) {
  const r = rng(seed), e1 = Math.abs(ax.x) > 0.8 ? V(0, 0, 1) : V(1, 0, 0); e1.addScaledVector(ax, -e1.dot(ax)).normalize(); const e2 = V().crossVectors(ax, e1);
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.35) / n), h = i * 2.4 + seed, d = e1.clone().multiplyScalar(Math.cos(h)).addScaledVector(e2, Math.sin(h)), c = o.clone().addScaledVector(d, R * q).addScaledVector(ax, R * (0.66 - 0.24 * q * q)); g.tube([{ p: o, r: 0.0019, c: DE.stalk2, w: 1 }, { p: c, r: 0.0011, c: DE.stalk, w: 1 }], 3, false);
    const N0 = ax.clone().addScaledVector(d, q * 0.5).normalize(), u = d.clone().addScaledVector(N0, -d.dot(N0)).normalize(), v = V().crossVectors(N0, u), s = R * 0.21 * (0.85 + 0.3 * r()), t0 = r() * 6, put = (x, y, z, cc) => g.v(c.x + u.x * x + v.x * y + N0.x * z, c.y + u.y * x + v.y * y + N0.y * z, c.z + u.z * x + v.z * y + N0.z * z, cc, 1); for (let j = 0; j < 8; j++) { const a = t0 + j * 2.4, k = Math.sqrt((j + 0.2) / 8) * s, x = Math.cos(a) * k, y = Math.sin(a) * k, z = s * 0.42 * (1 - (k / s) ** 2), e = s * 0.40, b = put(x, y, z + e * 0.55, mixc(DE.fl2, DE.fl, r() * 0.5)); for (let q = 0; q < 4; q++) put(x + Math.cos(a + q * 1.571) * e, y + Math.sin(a + q * 1.571) * e, z - e * 0.10, q % 2 ? DE.fl3 : DE.fl); for (let q = 0; q < 4; q++) g.I.push(b, b + 1 + q, b + 1 + (q + 1) % 4); }
  }
}
function paintMate(g, h) {
  if (h.k === 'pyogo') { for (const [j, b] of HB.budsOf(h).entries()) { const q = new Paint(); paintCap(q, b, 40 + j); lay(g, q, capAt(b).o); } return; }
  const m = HB.mateOf(h), r = rng(hash(h.seed, 41)), a = r() * 6.283, ld = V(Math.cos(a), 0, Math.sin(a)), o = V(m.x, 0, m.z); if (h.k === 'gosari') {
    const at = (H, k) => (t) => o.clone().addScaledVector(ld, k * H * (0.10 * t + 0.16 * t * t)).setY(H * t * (1 - 0.06 * t)); for (const [H, k, n] of [[0.62 + 0.12 * r(), 1, 12], [0.34 + 0.08 * r(), -1.3, 5]]) {
      const f = at(H, k); g.tube([0, 0.25, 0.5, 0.75, 1].map((t) => ({ p: f(t), r: 0.0052 - 0.0036 * t, c: mixc(GO.dry2, GO.dry, 0.25 + t), w: t * t })), 4); for (let i = 0; i < n; i++) { const t = 0.30 + 0.66 * i / n, b = i * 2.4 + seedOf(h), L = 0.17 * (1 - 0.62 * t) + 0.02, d = V(Math.cos(b), 0, Math.sin(b)), p = f(t), q = p.clone().addScaledVector(d, L * 0.55).setY(p.y + L * 0.42), e = p.clone().addScaledVector(d, L).setY(p.y + L * 0.50); g.tube([{ p, r: 0.0019, c: GO.dry2, w: t * t }, { p: q, r: 0.0014, c: GO.dry, w: t * t + 0.2 }, { p: e, r: 0.0005, c: GO.dry, w: t * t + 0.4 }], 3, false); const w = V(-d.z, 0, d.x); for (const s of [-1, 1]) g.tube([{ p: q, r: 0.0011, c: GO.dry, w: t * t + 0.2 }, { p: q.clone().addScaledVector(d, L * 0.22).addScaledVector(w, s * L * 0.26).add(V(0, L * 0.10, 0)), r: 0.0004, c: GO.dry, w: t * t + 0.4 }], 3, false); }
    } return;
  }
  const H = 0.90 + 0.14 * r(), at = (t) => o.clone().addScaledVector(ld, H * 0.10 * t * t).setY(H * t - 0.03); g.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({ p: at(t), r: 0.0088 - 0.0046 * t, c: mixc(DE.stalk2, DE.stalk, 0.25 + 0.35 * t), w: t * t * 1.1, shade: (q) => 0.88 + 0.14 * Math.sin(q * 3) })), 6, false); const top = at(1), ax = at(1).sub(at(0.9)).normalize(); umbel(g, top, ax, 0.095, 19, h.seed % 97);
  for (const [t, L, R, n, s] of [[0.52, 0.25, 0.060, 11, 1], [0.70, 0.19, 0.052, 10, -1]]) { const b = a + 1.2 + s * 1.4, d = V(Math.cos(b), 0, Math.sin(b)), p = at(t), q = p.clone().addScaledVector(d, L * 0.42).setY(p.y + L * 0.50), e = p.clone().addScaledVector(d, L * 0.60).setY(p.y + L), w = t * t * 1.1; g.tube([{ p, r: 0.0050, c: DE.stalk2, w }, { p: q, r: 0.0040, c: DE.stalk2, w: w + 0.15 }, { p: e, r: 0.0030, c: DE.stalk, w: w + 0.3 }], 5, false); umbel(g, e, e.clone().sub(q).normalize(), R, n, h.seed % 89 + s); pinnate(g, p, V(-d.x, 0, -d.z), 0.75, L * 0.80, 2, 0.052, 0.9, 0.95, w, w + 0.3); }
}
const seedOf = (h) => (h.seed % 628) / 100;
// ---- 도라지 ---- 곧은 대 끝에 보랏빛 별꽃, 풍선처럼 부푼 봉오리
const DO = { stem: col(0x86b858), leaf: col(0x5fae56), leaf2: col(0xa0d67a), pet: col(0x7a62dc), pet2: col(0xb2a2ff), vein: col(0x4a38b0), heart: col(0xfff8d0), bud: col(0xcac2f6) };
function paintBell(g, seed, cut) {
  const r = rng(seed), nS = 3; if (cut) { for (let i = 0; i < nS; i++) { const a = i * 2.1 + r(), S = []; for (let k = 0; k <= 4; k++) { const t = k / 4; S.push({ p: V(Math.cos(a) * (0.004 + t * 0.022), t * 0.10 - 0.02, Math.sin(a) * (0.004 + t * 0.022)), r: 0.0042 - t * 0.0012, c: DO.stem, cap: col(0xe4eec8), w: 0 }); } g.tube(S, 6); } return; }
  for (let i = 0; i < nS; i++) {
    const a = i * 2.1 + r(), H = 0.40 + r() * 0.16, la = 0.10 + r() * 0.12, S = [], at = (t) => V(Math.cos(a) * (0.006 + t * la), t * H, Math.sin(a) * (0.006 + t * la)); for (let k = 0; k <= 7; k++) { const t = k / 7; S.push({ p: at(t), r: 0.0062 - 0.0026 * t, c: DO.stem.map((q) => q * (0.8 + 0.3 * t)), w: t * t }); } g.tube(S, 5, false);
    for (let k = 0; k < 9; k++) { const t = 0.12 + k * 0.088, h = k * 2.4 + i, d = V(Math.cos(h), 0, Math.sin(h)), sz = 0.112 * (1 - t * 0.45) * (0.9 + r() * 0.25); g.leaf(at(t), d, 0.55 + r() * 0.3, sz, ovate(sz * 0.25, 0.3), { rows: 7, serr: true, tooth: 0.16, droop: 0.9, fold: 0.34, c0: DO.leaf.map((v) => v * 0.85), c1: mixc(DO.leaf, DO.leaf2, 0.45), rib: DO.leaf2, edge: DO.leaf2, edgeK: 0.3, w0: t, w1: t + 0.25 }); }
    const top = at(1), ax = V(Math.cos(a) * 0.45, 0.9, Math.sin(a) * 0.45).normalize();
    if (i < 2) {      // 활짝 핀 꽃: 다섯 갈래 별
      const R = 0.060, star = (k) => (h) => { const f = Math.abs(((h * 5 / (Math.PI * 2)) % 1) - 0.5) * 2; return 1 + k * (Math.pow(f, 1.3) - 0.45); }, pc = (t) => (h) => { const f = Math.abs(((h * 5 / (Math.PI * 2)) % 1) - 0.5) * 2; return mixc(mixc(DO.pet, DO.pet2, t), DO.vein, f > 0.86 ? 0.38 * (1 - t * 0.4) : 0); };
      g.lathe(top, ax, [[0.0050, 0, DO.stem], [0.016, 0.006, DO.leaf2], [0.027, 0.018, pc(0), star(0.06)], [R * 0.72, 0.031, pc(0.35), star(0.22)], [R, 0.040, pc(0.8), star(0.62)], [R * 1.02, 0.0385, pc(1), star(0.66)], [R * 0.70, 0.0325, pc(0.5), star(0.22)], [0.020, 0.0205, DO.pet2], [0.006, 0.016, DO.heart]], 30, 1); const b = top.clone().addScaledVector(ax, 0.016), e = top.clone().addScaledVector(ax, 0.045); g.tube([{ p: b, r: 0.0036, c: DO.heart, w: 1 }, { p: e, r: 0.0050, c: [1, 0.96, 0.8], w: 1 }], 6);
    } else { const five = (h) => 1 + 0.07 * Math.cos(h * 5); g.lathe(top, ax, [[0.004, 0, DO.stem], [0.019, 0.008, mixc(DO.bud, DO.leaf2, 0.6)], [0.033, 0.026, DO.bud, five], [0.028, 0.047, DO.pet2, five], [0.010, 0.060, DO.pet, five], [0.0012, 0.065, DO.pet]], 15, 1); }
  }
}
// ---- 뿌리 ----
const RO = { deodeok: [col(0xefe0ba), col(0xbf9e68), col(0xfffaea)], doraji: [col(0xeedfb8), col(0xc6a878), col(0xfff8e4)] };
/** 뿌리 모형 (포기 안 좌표). upto = 여기까지만(끊긴 나머지), hurt = 상처 */
function rootGeo(k, R, upto = HB.NP, hurt = []) {
  const g = new Paint(), [c, dk, wh] = RO[k], dd = k === 'deodeok', pts = [], Q = R.pts.slice(0, upto), r = rng(Math.round(R.L * 1e5)), sore = (i) => hurt.reduce((a, h) => a + (h.i === i ? h.s : 0), 0), cap = upto < HB.NP ? wh : dk;
  if (dd) {      // 파스닙: 흰 살이 끝으로 매끈하게 가늘어지고, 살갗에 가는 가로 주름이 군데군데 돈다
    const F = 4, n = (Q.length - 1) * F; for (let j = 0; j <= n; j++) { const f = j / F, i = Math.min(Q.length - 2, f | 0), u = f - i, a = Q[i], b = Q[i + 1], line = r() < (f < 5 ? 0.42 : 0.24), w = lerp(sore(i), sore(i + 1), u), tone = 0.96 + 0.07 * r(), cc = mixc(c, dk, clamp((f < 1.2 ? 0.42 - 0.25 * f : 0.05) + (line ? 0.34 : 0) + 0.16 * f / HB.NP, 0, 0.8)); pts.push({ p: V(lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z, b.z, u)), r: lerp(a.r, b.r, u) * (line ? 0.972 : 1) * (1 + 0.012 * Math.sin(j * 0.9)), c: mixc(cc.map((q) => q * tone), wh, clamp(w * 1.4, 0, 0.9)), cap, shade: (h) => 0.96 + 0.05 * Math.sin(h * 2 + j * 0.13) }); }
  } else Q.forEach((p, i) => { const tone = 0.90 + 0.2 * r(), cc = mixc(mixc(c, dk, i < 2 ? 0.55 : 0.10 + 0.12 * (i % 3 === 0)).map((q) => q * tone), wh, clamp(sore(i) * 1.4, 0, 0.9)); pts.push({ p: V(p.x, p.y, p.z), r: p.r * (1 + 0.025 * Math.sin(i * 3.7)), c: cc, cap, shade: (h) => 0.94 + 0.08 * Math.sin(h * 2 + i) }); });
  g.tube(pts, dd ? 14 : 10); const at = (t) => { const f = clamp(t, 0, 1) * (HB.NP - 1), i = Math.min(HB.NP - 2, f | 0); return { p: V(R.pts[i].x, R.pts[i].y, R.pts[i].z).lerp(V(R.pts[i + 1].x, R.pts[i + 1].y, R.pts[i + 1].z), f - i), i, r: R.pts[i].r }; };
  for (const h of R.hair) { const q = at(dd ? 0.30 + h.t * 0.68 : h.t); if (q.i >= upto - 1) continue; const d = V(Math.cos(h.a), -0.25, Math.sin(h.a)), S = [], hl = h.L * (dd ? 0.7 : 1); for (let i = 0; i <= 3; i++) S.push({ p: q.p.clone().addScaledVector(d, q.r * 0.8 + hl * i / 3).add(V(0, -hl * 0.3 * (i / 3) ** 2, 0)), r: (dd ? 0.0012 : 0.0016) * (1 - i / 3.6), c: mixc(c, dk, 0.5) }); g.tube(S, 4, false); }
  return g.geo();
}

/** 아이콘 굽기(tools/icons2.html)가 같은 붓을 쓴다 */
export const brush = { Paint, paintShoot, paintLeaf, paintCap, paintVine, paintBell, paintMate, rootGeo, capAt };

/** C = { kit, Bark, W, nearFade, burst, puff, groundY(x, z), track, MOBILE } */
// 부드러운 잡음 0~1
const h2 = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); };
const lump = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = ease(x - i), b = ease(z - j); return lerp(lerp(h2(i, j), h2(i + 1, j), a), lerp(h2(i, j + 1), h2(i + 1, j + 1), a), b); };
/** 캐낸 자리(멀리서 돌아왔을 때): 도로 덮은 흙더미와 둘레에 흩어진 흙덩이 */
function paintMound(g, seed) {
  const r = rng(seed), n = 40, m = 9, ph = r() * 6, o = r() * 50, c0 = col(0x553822), c1 = col(0x9a6e45), b0 = g.P.length / 3, R = (h) => 0.165 * (1 + 0.16 * Math.sin(h * 2 + ph) + 0.10 * Math.sin(h * 3 - ph * 2) + 0.07 * Math.sin(h * 7 + ph) + 0.05 * Math.sin(h * 13 + ph * 3));
  const N = (x, z) => 0.5 * lump(x * 16 + o, z * 16) + 0.3 * lump(x * 33, z * 33 + o) + 0.2 * lump(x * 60 + o, z * 60), put = (x, z, t) => { const k = N(x, z); g.v(x, 0.052 * Math.pow(1 - t * t, 0.7) * k - 0.007 * t * t, z, mixc(c0, c1, clamp(k * 1.5 - 0.25, 0, 1)), 0); };
  put(0, 0, 0); for (let j = 1; j <= m; j++) for (let i = 0; i < n; i++) { const h = i / n * Math.PI * 2, t = j / m, q = R(h) * t; put(Math.cos(h) * q, Math.sin(h) * q, t); }
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; g.I.push(b0, b0 + 1 + k, b0 + 1 + i); for (let j = 0; j < m - 1; j++) { const a = b0 + 1 + j * n; g.I.push(a + i, a + k, a + n + i, a + k, a + n + k, a + n + i); } }
  for (let i = 0; i < 30; i++) { const h = r() * 6.283, q = R(h) * (0.55 + 0.75 * Math.sqrt(r())), s = 0.007 + 0.013 * r() * r(), x = Math.cos(h) * q, z = Math.sin(h) * q, y = q < R(h) * 0.95 ? 0.014 : 0.002, c = mixc(c0, c1, r()), b = g.P.length / 3; for (const [a, u, d] of [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]]) g.v(x + a * s * (0.8 + 0.5 * r()), y + (u ? s * 0.9 : 0), z + d * s * (0.8 + 0.5 * r()), c, 0); g.I.push(b, b + 2, b + 1, b, b + 3, b + 2, b, b + 4, b + 3, b, b + 1, b + 4); }
}
export function createHerbScene(C) {
  const { kit, Bark, W, burst, puff, groundY, MOBILE } = C, root = new THREE.Group(), all = new Map(); let mat = null, pit = null, act = null, basket = null; const free = [];
  let hotMat = null, laid = null; const M = () => mat ||= kit.herbMat(), hot = () => hotMat ||= kit.herbMat(true), mesh = (g, sh = true) => { const m = new THREE.Mesh(g, M()); m.castShadow = sh; m.receiveShadow = true; return m; };
  const kill = (o) => { o.removeFromParent(); o.traverse((q) => { if (q.geometry && !q.userData.keep) q.geometry.dispose(); }); };
  const keyOf = (h) => `${h.gen}:${h.wait ? 1 : 0}:${h.age || 0}:${h.got.length}:${h.pit ? h.pit.n : 0}:${pit && pit.h === h ? 1 : 0}`;

  // ---- 포기 하나 ----
  function paintIdle(h) {
    const g = new Paint(), seed = hash(h.seed, h.gen, 91), got = (i) => h.got.includes(i), K = HB.piecesOf(h); if (HB.mateOf(h)) paintMate(g, h);
    if (h.k === 'gosari') { K.forEach((p, i) => { if (h.wait || got(i)) paintShoot(g, p, { to: Math.max(0.10, p.tough * 0.75) }); else paintShoot(g, p); }); if (!h.wait) return g; }
    else if (h.k === 'chwi') K.forEach((p, i) => { if (h.wait ? i < 3 : !got(i)) paintLeaf(g, p, i); });
    else { if (h.got.length || h.wait) { if (!(pit && pit.h === h)) paintMound(g, seed); } else (h.k === 'deodeok' ? paintVine : paintBell)(g, seed, !!(h.pit && h.pit.n)); }
    return g;
  }
  function log() {      // 쓰러진 참나무 토막
    const n = new THREE.Group(), g = new THREE.CylinderGeometry(LOG_R * 0.95, LOG_R * 1.05, LOG_L, 18, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.05 * Math.sin(a * 3 + y * 4) + 0.03 * Math.sin(a * 5 - y * 7); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k + 0.03 * Math.sin(y * 2.4)); }
    barkUV(g, 'oak', LOG_R * 2 * U, 0.05); g.computeVertexNormals(); const w = W('cutwood', 0x8a7050, 2.2), m = new THREE.Mesh(g, [Bark('oak'), w, w]); m.rotation.z = Math.PI / 2; m.position.y = LOG_R * 0.86; m.castShadow = m.receiveShadow = true; n.add(m);
    const s = new THREE.CylinderGeometry(0.03, 0.045, 0.22, 8, 2); barkUV(s, 'oak', 0.05, 2); for (const [x, a] of [[0.55, 0.9], [-0.5, -1.1]]) { const b = new THREE.Mesh(s, [Bark('oak'), w, w]); b.position.set(x, LOG_R + Math.cos(a) * LOG_R, Math.sin(a) * LOG_R); b.rotation.x = a; b.castShadow = true; n.add(b); }
    // 이끼 낀 등: 껍질 위에 얼룩덜룩 덮인 얇은 켜 (성긴 데는 껍질 밑으로 숨는다)
    const g2 = new Paint(), a0 = col(0x4f7030), a1 = col(0x9cc04e), nx = 64, nt = 18, ns = (x, t) => 0.5 + 0.28 * Math.sin(x * 7.3 + Math.sin(t * 5 + 1) * 1.4) + 0.20 * Math.sin(x * 17.1 + t * 6.7 + 2) + 0.12 * Math.sin(x * 41 - t * 19); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nt; j++) { const x = (i / nx - 0.5) * LOG_L * 0.98, th = (j / nt - 0.5) * 2.7, f = ns(x, th) - 0.52 - Math.abs(th) * 0.16 - Math.max(0, Math.abs(x) / LOG_L - 0.42) * 6, R = LOG_R * 1.03 + clamp(f, -0.35, 0.35) * 0.040, k = clamp(f * 2.6, 0, 1); g2.v(x, LOG_R * 0.86 + Math.cos(th) * R, Math.sin(th) * R + 0.03 * Math.sin(-x * 2.4), mixc(a0, a1, k * (0.75 + 0.25 * Math.sin(i * 2.1 + j * 3.7))), 0); if (i < nx && j < nt) { const q = i * (nt + 1) + j; g2.I.push(q, q + 1, q + nt + 1, q + 1, q + nt + 2, q + nt + 1); } } const moss = mesh(g2.geo(), false); moss.userData.live = true; n.add(moss);
    // 껍질·나이테를 한 덩어리씩으로 묶는다 (그리기 횟수)
    for (const q of n.children.filter((o) => Array.isArray(o.material))) { n.remove(q); for (const [k, L] of [[0, [0]], [1, [1, 2]]]) { const G = new THREE.BufferGeometry(), I = q.geometry.index.array; for (const a of ['position', 'normal', 'uv']) G.setAttribute(a, q.geometry.attributes[a]); G.setIndex(L.flatMap((i) => [...I.slice(q.geometry.groups[i].start, q.geometry.groups[i].start + q.geometry.groups[i].count)])); const t = new THREE.Mesh(G, q.material[k]); t.position.copy(q.position); t.rotation.copy(q.rotation); t.castShadow = t.receiveShadow = true; n.add(t); } }
    return bake(foldShadow(n), 99);
  }
  function build(h) {
    const o = new THREE.Group(); o.position.set(h.x, groundY(h.x, h.z), h.z); o.scale.setScalar(U); o.rotation.y = -(h.k === 'pyogo' ? h.ry : 0); o.userData = { h, key: '', body: null, parts: null, seed: hash(h.seed, 5) };
    if (h.k === 'pyogo') o.add(log()); all.set(h.id, o); root.add(o); return o;
  }
  // 버섯은 통나무 좌표(x축)라 돌려 놓고, 나머지는 세상 방향 그대로 둔다
  function dressIdle(o, h) {
    const u = o.userData; if (u.body) kill(u.body); if (u.parts) { for (const m of u.parts.values()) kill(m); u.parts = null; } let g;
    if (h.k === 'pyogo') { g = new Paint(); if (!h.wait) { paintMate(g, h); HB.piecesOf(h).forEach((p, i) => { if (h.got.includes(i)) return; const q = new Paint(); paintCap(q, p, i); lay(g, q, capAt(p).o); }); } }
    else g = paintIdle(h); u.body = g.I.length ? mesh(g.geo()) : null; if (u.body) o.add(u.body); u.key = keyOf(h);
  }

  // ---- 손대는 포기: 낱개로 나눈다 ----
  function open(h) {
    const o = all.get(h.id), u = o.userData; if (u.body) { kill(u.body); u.body = null; } u.parts = new Map(); if (h.k === 'pyogo' || HB.mateOf(h)) { const q = new Paint(); paintMate(q, h); const m = mesh(q.geo()); o.add(m); u.parts.set('mate', m); }
    if (HB.isRoot(h)) { const g = new Paint(); (h.k === 'deodeok' ? paintVine : paintBell)(g, hash(h.seed, h.gen, 91), true); const m = mesh(g.geo()); m.userData.stub = true; o.add(m); u.parts.set('stub', m); makePit(h); const v = new Paint(); (h.k === 'deodeok' ? paintVine : paintBell)(v, hash(h.seed, h.gen, 91), false); const top = mesh(v.geo()); if (!h.pit.n) { o.add(top); u.parts.set('top', top); u.topT = 0; } else top.geometry.dispose(); return; }
    HB.piecesOf(h).forEach((p, i) => { if (!h.got.includes(i)) piece(o, h, p, i); else if (h.k === 'gosari') stub(o, p, i, h.cutAt ? h.cutAt[i] : p.tough * 0.75); });
  }
  function piece(o, h, p, i) { const g = new Paint(); if (h.k === 'gosari') paintShoot(g, p); else if (h.k === 'chwi') paintLeaf(g, p, i); else paintCap(g, p, i); const m = mesh(g.geo()); if (h.k === 'pyogo') m.position.copy(capAt(p).o); m.userData.i = i; o.add(m); o.userData.parts.set(i, m); return m; }
  function stub(o, p, i, u) { const g = new Paint(); paintShoot(g, p, { to: Math.max(0.05, u) }); const m = mesh(g.geo()); o.add(m); o.userData.parts.set('s' + i, m); }
  function redraw(m, fn) { const g = new Paint(); fn(g); const n = g.geo(); m.geometry.dispose(); m.geometry = n; }

  // ---- 구덩이 ----
  const N = HERB.grid, HW = HERB.span / 2, CS = HERB.span / N, RIM = HW - CS * 1.05;
  function makePit(h) {
    if (!pit) {
      const g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * N * 3), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(N * N * 3), 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(new Float32Array(N * N * 2), 2));
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; I.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); } g.setIndex(I); for (const k of ['position', 'normal', 'aP']) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
      const m = new THREE.Mesh(g, C.pitMat()); m.receiveShadow = true; m.frustumCulled = false; pit = { m, g, show: new Float32Array(N * N), root: null, rootKey: '' }; root.add(m);
    }
    pit.h = h; pit.fill = null; pit.moving = null; pit.m.visible = true; pit.m.position.set(h.x, 0, h.z); for (let i = 0; i < N * N; i++) pit.show[i] = h.pit.d[i]; pit.goal = null; kit.uHole.value.set(h.x, h.z, RIM * U); C.holeOn(true); relief(); rootMesh(h);
  }
  const fall = (r) => 1 - ease((r - RIM * 0.82) / (RIM * 0.17));
  function relief() {      // 높이 → 그물 (가장자리에서는 땅과 이어진다)
    const { g, show, h } = pit, P = g.attributes.position, Q = g.attributes.normal, A = g.attributes.aP, D = pit.d ||= new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = (i + 0.5) * CS - HW, z = (j + 0.5) * CS - HW; D[k] = show[k] * fall(Math.hypot(x, z)); P.setXYZ(k, x * U, groundY(h.x + x * U, h.z + z * U) - D[k] * U, z * U); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, l = D[j * N + Math.max(0, i - 1)], r = D[j * N + Math.min(N - 1, i + 1)], u = D[Math.max(0, j - 1) * N + i], d = D[Math.min(N - 1, j + 1) * N + i], nx = (r - l) / (2 * CS), nz = (d - u) / (2 * CS), n = Math.hypot(nx, 1, nz); Q.setXYZ(k, nx / n, 1 / n, nz / n);
      let o = 0; for (const s of [2, 5, 9]) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) { const ii = clamp(Math.round(i + a * s), 0, N - 1), jj = clamp(Math.round(j + b * s), 0, N - 1); o += clamp((D[k] - D[jj * N + ii]) / (s * CS) * 0.75, 0, 1); } A.setXY(k, D[k], 1 - 0.80 * Math.min(1, o / 24 * 1.55));
    }
    P.needsUpdate = Q.needsUpdate = A.needsUpdate = true;
  }
  function rootMesh(h) { const R = HB.rootOf(h), key = `${h.id}:${h.gen}:${h.pit.cut}:${h.pit.hurt.length}`; if (pit.rootKey === key && pit.root) return; if (pit.root) kill(pit.root); pit.rootKey = key; pit.root = null; if (h.got.length) return; pit.root = mesh(rootGeo(h.k, R, h.pit.cut, h.pit.hurt)); all.get(h.id).add(pit.root); }
  /** 캐낸 자리는 흙을 도로 덮는다: 구덩이가 차올라 갈아엎은 흙 자국만 남는다 */
  function fillPit(dt) {
    if (!pit || pit.fill == null || pit.fill >= 1) return; const S = pit.show; if (!pit.fill) { pit.from = Float32Array.from(S); pit.to = heap(pit.h.pit ? pit.h.pit.d : S); pit.fill = 1e-3; if (pit.root) { kill(pit.root); pit.root = null; } return; }
    pit.fill = Math.min(1, pit.fill + dt / 0.55); const e = ease(pit.fill); for (let i = 0; i < N * N; i++) S[i] = lerp(pit.from[i], pit.to[i], e); relief();
  }
  /** 도로 덮은 흙: 판 데는 나지막하게 부풀고 덩이가 지며, 쌓아 둔 데는 흩어진 자국만 남는다 */
  function heap(S) {
    let a = Float32Array.from(S, (d) => (d > 0 ? 1 : 0.62) * clamp((Math.abs(d) - 0.002) / 0.006, 0, 1)); for (let t = 0; t < 4; t++) { const b = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) v += a[clamp(j + q, 0, N - 1) * N + clamp(i + p, 0, N - 1)]; b[j * N + i] = v / 9; } a = b; }
    return a.map((m, k) => { const x = (k % N) * CS, z = Math.floor(k / N) * CS, n = lump(x * 15, z * 15), n1 = lump(x * 31 + 7, z * 31 + 3), n2 = lump(x * 52 + 1, z * 52 + 9), f = ease((m - 0.16 - 0.34 * n1 - 0.16 * n2) / 0.42); return -f * (0.003 + 0.013 * n + 0.012 * n1 + 0.011 * n2); });
  }
  function closePit() { if (!pit) return; pit.fill = null; pit.moving = null; if (pit.root) { kill(pit.root); pit.root = null; pit.rootKey = ''; } pit.m.visible = false; pit.h = null; kit.uHole.value.z = 0; kit.aim.C.value.set(0, 0); C.holeOn(false); }
  /** 호미가 흙을 당기는 동안: 지난 모양 → 새 모양 (당기는 줄을 따라 차례로). k 0~1 */
  function dragSoil(st) {
    const D = pit.h.pit.d, S = pit.show, F = pit.from; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (F[k] === D[k]) { S[k] = D[k]; continue; } const x = (i + 0.5) * CS - HW - st.x, z = (j + 0.5) * CS - HW - st.z, a = D[k] < F[k] ? 0.75 : clamp((x * st.ux + z * st.uz) / 0.2, 0, 1) * 0.72; S[k] = F[k] + (D[k] - F[k]) * ease((st.k - a) / 0.28); } relief();
  }

  // ---- 다래끼(바구니): 곁에 놓고 딴 것을 담는다 ----
  function basketOn(h, at) {
    if (!basket) { const g = C.basket(); g.scale.setScalar(U); basket = { g, n: 0, items: [] }; root.add(g); } const c = Math.cos(at.a), s = Math.sin(at.a), side = -1, w = HB.isRoot(h) ? 0.58 : 0.44, f = HB.isRoot(h) ? 0.34 : h.k === 'pyogo' ? 0.46 : 0.26, x = h.x + (c * f - s * w * side) * U, z = h.z + (s * f + c * w * side) * U;
    basket.g.position.set(x, groundY(x, z), z); basket.g.rotation.y = -at.a + 0.4; basket.g.visible = true; for (const m of basket.items) kill(m); basket.items = []; basket.n = 0;
  }
  const bTop = (out, k = 0) => out.copy(basket.g.position).add(V(0, (0.12 + k) * U, 0));
  function drop(m) {      // 담긴 것: 바구니 안에 쌓인다
    const i = basket.n++, r = rng(hash(i, 17)), a = r() * 6.28, q = 0.065 * Math.sqrt(r()); basket.g.attach(m); m.position.set(Math.cos(a) * q, 0.085 + Math.min(0.11, i * 0.008), Math.sin(a) * q); m.rotation.set((r() - 0.5) * 1.2 + (m.userData.lie || 0), r() * 6.28, (r() - 0.5) * 1.2); basket.items.push(m); if (basket.items.length > 22) kill(basket.items.shift());
  }

  // ---- 손에 쥔 것이 바구니까지 ----
  function carry(m, hold) { free.push({ m, t: 0, T: hold ?? 0.42, a: m.position.clone(), q: m.quaternion.clone() }); }
  const T1 = V(), T2 = V(), Q1 = new THREE.Quaternion();
  function stepFree(dt) {
    for (let i = free.length - 1; i >= 0; i--) {
      const f = free[i]; f.t += dt; const k = clamp((f.t - (f.wait || 0)) / f.T, 0, 1), b = bTop(T1, 0.05); if (f.show) { const e = ease(f.t / f.show.T); f.m.position.lerpVectors(f.a, f.show.p, e); if (f.show.q) f.m.quaternion.slerpQuaternions(f.q, f.show.q, e); if (f.t >= f.show.T + f.show.hold) { f.a.copy(f.m.position); f.q.copy(f.m.quaternion); f.t = 0; f.show = null; } continue; }
      const e = ease(k); f.m.position.lerpVectors(f.a, b, e); f.m.position.y += Math.sin(Math.PI * e) * 0.10; f.m.scale.setScalar(U * (1 - 0.12 * e)); if (k >= 1) { free.splice(i, 1); if (basket && basket.g.visible) drop(f.m); else kill(f.m); f.done && f.done(); }
    }
  }

  // ---- 맞추기 ----
  /** act = { h, at, grip, off, pullF, stroke } (gather.js가 넘긴다) */
  let cam = null;
  function sync(s, dt, at, a) { cam = at;
    const seen = new Set(), far = MOBILE ? 13 : 19;
    for (const h of s.herbs || []) {
      seen.add(h.id); let o = all.get(h.id); const d = Math.hypot(h.x - at.x, h.z - at.z); if (!o) { if (d > far + 2) continue; all.set(h.id, o = build(h)); } if (o.userData.h !== h) o.userData.h = h; o.visible = d < far; if (!o.visible) continue; if (act == null && !a && d < 8 && HB.isRoot(h) && h.pit && h.pit.n && !h.got.length && !(pit && pit.h)) makePit(h);
      const on = a && a.id === h.id; if (on) { if (act !== h.id) { act = h.id; open(h); basketOn(h, a.at); } handle(o, h, a, dt); } else if (o.userData.parts || o.userData.key !== keyOf(h)) dressIdle(o, h); if (o.userData.body) o.userData.body.castShadow = d < (MOBILE ? 4.5 : 8);
    }
    for (const [id, o] of all) if (!seen.has(id)) { kill(o); all.delete(id); } if (!a && act != null) { act = null; kit.aim.C.value.set(0, 0); if (pit && pit.h) { if (pit.h.got.length) pit.fill = 0; pit.moving = null; } if (laid) laid.visible = false; }
    if (pit && pit.h && act == null) { fillPit(dt); if (!s.herbs.includes(pit.h) || (!pit.h.pit && !pit.h.got.length) || Math.hypot(pit.h.x - at.x, pit.h.z - at.z) > 11) closePit(); }
    if (basket && basket.g.visible && !a && !free.length) { basket.g.visible = false; for (const m of basket.items) kill(m); basket.items = []; }
    stepFree(dt);
  }
  const dirOf = (at) => T2.set(Math.cos(at.a), 0, Math.sin(at.a));      // 몸 쪽
  function handle(o, h, a, dt) {
    const u = o.userData, P = u.parts, K = HB.piecesOf(h);
    if (HB.isRoot(h)) { rootAct(o, h, a, dt); return; }
    for (const [i, m] of P) if (typeof i === 'number') m.material = i === a.hot ? hot() : M();
    // 쥐고 당기는 낱개만 새로 빚는다
    const g = a.grip, D = dirOf(a.at); if (u.bent != null && (!g || g.i !== u.bent)) { const m = P.get(u.bent); u.back = m ? { i: u.bent, k: u.bk || 0, u: u.bu } : null; u.bent = null; }
    if (g) {
      const m = P.get(g.i), k = clamp(g.f / g.need, 0, 1); u.bent = g.i; u.bk = k; u.bu = g.u; if (u.back && u.back.i === g.i) u.back = null;
      if (m) { if (h.k === 'gosari') { const p = K[g.i], br = g.u >= p.tough; redraw(m, (q) => paintShoot(q, p, { bend: { u: g.u, a: br ? 0.62 * Math.pow(k, 1.3) : 1.75 * k, x: D.x, z: D.z, brittle: br } })); } else if (h.k === 'chwi') { const p = K[g.i]; redraw(m, (q) => paintLeaf(q, p, g.i, { up: -0.35 * k })); m.position.set(D.x * 0.012 * k, 0.014 * k, D.z * 0.012 * k); } else { const n = capAt(K[g.i]).n; m.quaternion.setFromAxisAngle(n, k * TWIST + Math.sin(k * 60) * 0.03 * k); m.position.copy(capAt(K[g.i]).o).addScaledVector(n, 0.012 * k * k); } }
    }
    if (u.back) { const b = u.back, m = P.get(b.i); b.k -= dt * 5; if (!m || h.got.includes(b.i)) u.back = null; else { const k = Math.max(0, b.k) * (0.6 + 0.4 * Math.cos(b.k * 22)); if (h.k === 'gosari') { const p = K[b.i], br = b.u >= p.tough; redraw(m, (q) => paintShoot(q, p, { bend: k > 0.01 ? { u: b.u, a: (br ? 0.62 : 1.75) * k, x: D.x, z: D.z, brittle: br } : null })); } else if (h.k === 'chwi') { redraw(m, (q) => paintLeaf(q, K[b.i], b.i, { up: -0.35 * k })); m.position.set(0, 0, 0); } else { m.quaternion.setFromAxisAngle(capAt(K[b.i]).n, k * TWIST); m.position.copy(capAt(K[b.i]).o); } if (b.k <= 0) u.back = null; } }
  }
  /** 낱개가 떨어졌다: 위쪽은 손에, 밑동은 그 자리에 */
  function off(h, i, uAt, at) {
    const o = all.get(h.id); if (!o || !o.userData.parts) return; const P = o.userData.parts, m = P.get(i), p = HB.piecesOf(h)[i]; if (!m) return; P.delete(i); o.userData.bent = null; const D = dirOf(at).clone();
    if (h.k === 'gosari') { const br = uAt >= p.tough, bend = { u: uAt, a: br ? 0.62 : 1.75, x: D.x, z: D.z, brittle: br }, c = shootPath(p, 11, bend)[Math.round(uAt * 10)]; redraw(m, (q) => paintShoot(q, p, { from: uAt, bend })); m.geometry.translate(-c.x, -c.y, -c.z); m.position.copy(c); m.userData.lie = 1.3; h.cutAt ||= {}; h.cutAt[i] = Math.round(uAt * 100) / 100; stub(o, p, i, uAt); }
    if (h.k === 'chwi') m.userData.lie = 0.4; root.attach(m); carry(m, 0.40); const w = m.position; if (h.k === 'pyogo') { burst(w.x, w.y, w.z, 0x3a281a, 4, 0.14, 'crumb'); } else burst(w.x, w.y, w.z, 0x9ec458, 2, 0.15, 'leaf');
  }

  // ---- 뿌리 캐기 ----
  function rootAct(o, h, a, dt) {
    const u = o.userData, P = u.parts, top = P.get('top'), stubM = P.get('stub'), D = dirOf(a.at);
    if (top) { u.topT += dt; const k = ease((u.topT - 0.15) / 0.8); top.rotation.set(0, 0, 0); top.setRotationFromAxisAngle(T1.set(-D.z * 0.35 - D.x, 0, D.x * 0.35 - D.z).normalize().cross(UP).normalize(), -k * 1.75); top.position.set(-D.x * k * 0.18 - D.z * k * 0.5, 0.02 * k, -D.z * k * 0.18 + D.x * k * 0.5); stubM.visible = true; if (u.topT > 0.95) { const f = clamp((u.topT - 0.95) / 0.4, 0, 1); top.scale.setScalar(1 - f * 0.98); if (f >= 1) { kill(top); P.delete('top'); } } }
    // 내려놓은 호미 (손으로 뽑는 동안)
    if (a.laid && !laid) { laid = C.homi(); root.add(laid); } if (laid) { laid.visible = !!a.laid; if (a.laid) { const x = h.x + (D.x * 0.47 + D.z * 0.20) * U, z = h.z + (D.z * 0.47 - D.x * 0.20) * U; laid.position.set(x, groundY(x, z) + 0.016, z); laid.rotation.set(Math.PI / 2 - 0.10, -a.at.a + 0.5, 1.35, 'YXZ'); } }
    // 날이 훑을 자리
    { const A = a.aim, K = kit.aim; if (A) { const dx = A.hero[0] - A.x, dz = A.hero[1] - A.z, n = Math.hypot(dx, dz) || 1; K.P.value.set(h.x + A.x * U, h.z + A.z * U, 0, 0); if (cam) { const lx = h.x - cam.x, lz = h.z - cam.z, ln = Math.hypot(lx, lz) || 1; K.P.value.z = (lx * 0.75 - lz * 0.66) / ln; K.P.value.w = (lz * 0.75 + lx * 0.66) / ln; } K.D.value.set(dx / n, dz / n, HERB.len * (0.75 + 0.25 * A.pw) * 0.92 * U, HERB.half * 0.86 * U); K.C.value.set((K.C.value.x || 0) + (A.k - (K.C.value.x || 0)) * Math.min(1, dt * 10), Math.min(1, A.risk * 1.6)); } else K.C.value.x = 0; }
    if (pit && pit.h === h) {
      if (a.stroke) { const st = a.stroke; if (!st.drawn) { st.drawn = true; pit.from = Float32Array.from(pit.show); pit.moving = st; } } if (pit.moving) { const st = pit.moving; dragSoil(st); if (st.k >= 1) { pit.moving = null; for (let i = 0; i < N * N; i++) pit.show[i] = h.pit.d[i]; relief(); } }
      if (!h.got.length) rootMesh(h);
      // 당기면 흔들리며 조금씩 들린다
      const f = a.pull || 0, hold = a.hold ?? 1, wob = f > 0 ? Math.sin(performance.now() / 1000 * 31) * 0.05 * f : 0, lift = f * Math.max(0, 0.05 - hold * 0.055); for (const m of [pit.root, stubM]) if (m && !u.gone) { m.position.set(D.x * lift * 0.5, lift, D.z * lift * 0.5); m.rotation.set(wob * D.z + f * 0.10 * D.z, 0, -wob * D.x - f * 0.10 * D.x); }
    }
  }
  /** 뽑혔다: 뿌리째 들어 올려 보여 주고 바구니로 */
  function pulled(h, at, upto, whole, eye) {
    const o = all.get(h.id); if (!o) return; const u = o.userData, st = u.parts && u.parts.get('stub'), g = new THREE.Group(), R = HB.rootOf(h), m = mesh(rootGeo(h.k, R, upto, h.pit.hurt)); u.gone = true; if (pit && pit.root) { kill(pit.root); pit.root = null; pit.rootKey = 'x'; } g.add(m); if (st) { u.parts.delete('stub'); st.position.set(0, 0, 0); st.rotation.set(0, 0, 0); g.add(st); } o.add(g); root.attach(g); setTimeout(() => { u.gone = false; }, 0);
    const D = dirOf(at).clone(), c = R.pts[Math.min(upto - 1, 9)], p = V(h.x + (D.x * 0.17 - D.z * 0.05) * U, groundY(h.x, h.z) + 0.60 * U, h.z + (D.z * 0.17 + D.x * 0.05) * U), ax = V(R.pts[Math.min(upto - 1, 14)].x, R.pts[Math.min(upto - 1, 14)].y, R.pts[Math.min(upto - 1, 14)].z).normalize(), want = V(-D.z * 0.55, -0.80, D.x * 0.55).addScaledVector(D, -0.12).normalize(), q = new THREE.Quaternion().setFromUnitVectors(ax, want); void c; void eye; g.userData.lie = 1.3;
    free.push({ m: g, t: 0, T: 0.5, a: g.position.clone(), q: g.quaternion.clone(), show: { p, q, T: 0.34, hold: whole ? 1.25 : 0.9 } }); for (let i = 0; i < 3; i++) burst(h.x + (Math.random() - 0.5) * 0.08, groundY(h.x, h.z) + 0.05 + i * 0.05, h.z + (Math.random() - 0.5) * 0.08, 0x4a2f1c, 9, 0.22, 'crumb'); puff(h.x, 0.05, h.z, 0x8a6a48, 0.20, 0.20, 0.8);
  }

  // ---- 짚기: 화면 점(px)에서 가까운 낱개 ----
  const sp = V();
  /** 화면 점 (x, y)px에 가까운 낱개 { i, u, d(px), at: Vector3 } */
  function pick(h, x, y, project, max = 90) {
    const o = all.get(h.id); if (!o) return null; let best = null; o.updateMatrixWorld();
    HB.piecesOf(h).forEach((p, i) => {
      if (h.got.includes(i)) return; const test = (q, u) => { const w = q.clone().applyMatrix4(o.matrixWorld), s = project(w.x, w.y, w.z), d = Math.hypot(s.x - x, s.y - y); if (s.front && d < max && (!best || d < best.d)) best = { i, u, d, at: w }; };
      if (h.k === 'gosari') { const L = shootPath(p, 11); for (let k = 0; k <= 9; k++) test(L[k], k / 10); } else if (p.bud) { test(V(0, BLOOM * 1.02, 0), 0.6); test(V(0, BLOOM * 0.6, 0), 0.6); } else if (h.k === 'chwi') { const d = V(Math.cos(p.a), 0, Math.sin(p.a)); const ln = p.len * 1.35, sz = p.size * SZ.chwi; test(d.clone().multiplyScalar(Math.cos(p.up) * ln + sz * 0.5).setY(Math.sin(p.up) * ln + sz * 0.12), 0.6); } else { const c = capAt(p); test(c.o.clone().addScaledVector(c.n, p.size * SZ.cap * 0.5), 0.6); }
    });
    return best;
  }
  /** 쥐는 자리 (장면 좌표) */
  function gripPoint(h, i, u, out = V()) { const o = all.get(h.id), p = HB.piecesOf(h)[i]; if (h.k === 'gosari') out.copy(shootPath(p, 11)[Math.round(clamp(u, 0, 1) * 10)]); else if (p.bud) out.set(0, BLOOM * 0.45, 0); else if (h.k === 'chwi') out.set(Math.cos(p.a) * Math.cos(p.up) * p.len * 1.0, Math.sin(p.up) * p.len * 1.0, Math.sin(p.a) * Math.cos(p.up) * p.len * 1.0); else { const c = capAt(p); out.copy(c.o).addScaledVector(c.n, p.size * SZ.cap * 0.55); } return out.applyMatrix4(o.matrixWorld); }
  /** 광선이 흙 겉에 닿는 자리 (포기 안 m) */
  function soilAt(h, ray) { let y = groundY(h.x, h.z), x = 0, z = 0; for (let k = 0; k < 5; k++) { const t = (y - ray.origin.y) / (ray.direction.y || -1e-3); x = (ray.origin.x + ray.direction.x * t - h.x) / U; z = (ray.origin.z + ray.direction.z * t - h.z) / U; const d = h.pit ? HB.depthAt(h.pit, clamp(x, -HW, HW), clamp(z, -HW, HW)) : 0; y = groundY(h.x, h.z) - d * U; } return { x, z }; }
  function soilPoint(h, x, z, out = V()) { const wx = h.x + x * U, wz = h.z + z * U; return out.set(wx, groundY(wx, wz) - (h.pit ? HB.depthAt(h.pit, x, z) : 0) * U, wz); }
  function reset() { for (const o of all.values()) kill(o); all.clear(); closePit(); act = null; }
  /** 손에 들려 옮겨지는 것의 자리 */
  const carrying = (out) => { const f = free[free.length - 1]; if (!f) return null; return out.copy(f.m.position); };
  /** 뽑을 때 쥐는 자리: 남긴 밑동 */
  function stubTop(h, out) { const o = all.get(h.id), m = o && o.userData.parts && o.userData.parts.get('stub'); out.set(0, 0.075, 0); if (m) { out.applyEuler(m.rotation).add(m.position); } return out.multiplyScalar(U).add(o ? o.position : T1.set(h.x, 0, h.z)); }
  return { root, sync, reset, off, pulled, pick, gripPoint, soilAt, soilPoint, basketTop: (out) => (basket ? bTop(out) : out), get busy() { return free.length > 0; }, all, log, carrying, stubTop, groundY };
}
void HERBS;
