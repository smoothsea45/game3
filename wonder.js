// wonder.js — 판타지 풍경 (그리기만): 루멘석·요정버섯·선돌·갱의 돌문·반딧불
// 정점마다 빛깔과 밤에 빛나는 몫(aL)을 적은 한 덩어리로 묶어, 흩어 놓아도 그리기 한 번에 끝난다
import * as THREE from 'three';
import { rng } from './world.mjs';
import { brush } from './herbs.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const col = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** 자리를 옮겨 가며 칠하는 붓. L = 밤에 빛나는 몫 */
class Glow extends brush.Paint {
  constructor() { super(); this.A = []; this.L = 0; this.m = new THREE.Matrix4(); this.q = V(); }
  at(x, y, z, ry = 0, s = 1, tilt = 0, dir = 0) { this.m.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(dir) * tilt, ry, -Math.sin(dir) * tilt, 'XZY')), V(s, s, s)); return this; }
  v(x, y, z, c, w = 0) { const q = this.q.set(x, y, z).applyMatrix4(this.m); this.A.push(this.L); return super.v(q.x, q.y, q.z, c, w); }
  geo() { const g = super.geo(); g.setAttribute('aL', new THREE.Float32BufferAttribute(this.A, 1)); return g; }
}

export function createWonder({ mesh, W, kit, track, nearFade, MOBILE }) {
  const uNight = { value: 0 }, uTime = { value: 0 }, memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  // ---- 재질 ----
  const magicM = () => once('magic', () => {
    const m = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }));
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = uNight; sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL; attribute float aW; varying float vL; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = aL; transformed.x += sin(uTime * 1.6 + position.x * 1.7 + position.z) * 0.016 * aW; transformed.z += cos(uTime * 1.3 + position.z * 1.9) * 0.012 * aW;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL; uniform float uNight; uniform float uTime;')
        .replace('#include <emissivemap_fragment>', 'float lf = clamp(dot(normalize(vNormal), normalize(vViewPosition)) * (gl_FrontFacing ? 1.0 : -1.0), 0.0, 1.0); totalEmissiveRadiance += diffuseColor.rgb * vL * (0.26 + uNight * 1.7) * (0.45 + 0.70 * lf) * (0.90 + 0.10 * sin(uTime * 1.1 + vViewPosition.x * 0.4));');
    };
    m.customProgramCacheKey = () => 'magic'; return nearFade(m);
  });
  const gildM = () => once('gild', () => track(new THREE.MeshStandardMaterial({ color: 0xd8a54a, vertexColors: true, metalness: 0.42, roughness: 0.44, emissive: 0x3a2404, emissiveIntensity: 0.45 })));

  // ---- 루멘석: 여섯모 기둥이 비스듬히 모여 선 무리. 밑은 바위에 묻혀 어둡고 끝으로 갈수록 맑다 ----
  const LUM = { cyan: [col(0x1c6a86), col(0x5fe3ee), col(0xd6fff4)], violet: [col(0x4a3486), col(0xa98cf6), col(0xf2e2ff)], amber: [col(0x8a4a1c), col(0xffb85a), col(0xfff0c4)] };
  function prism(g, h, R, C, seed) {
    const r = rng(seed * 57 + 3), n = 6, rad = Array.from({ length: n }, () => 0.86 + r() * 0.28), tip = h * (0.72 + r() * 0.10), ox = (r() - 0.5) * R * 0.7, oz = (r() - 0.5) * R * 0.7, P = (k, y, s) => { const a = (k % n) / n * TAU, q = rad[k % n] * R * s; return [Math.cos(a) * q, y, Math.sin(a) * q]; };
    for (let k = 0; k < n; k++) {
      const t = [1.12, 0.52, 0.86, 0.62, 1.0, 0.44][k], a = P(k, -0.05, 0.86), b = P(k + 1, -0.05, 0.86), c = P(k, tip, 1), d = P(k + 1, tip * (0.97 + 0.06 * ((k % 2))), 1), sh = (q) => [q[0] * t, q[1] * t, q[2] * t];
      g.L = 0.25; const i0 = g.v(...a, sh(C[0])), i1 = g.v(...b, sh(C[0])); g.L = 1; const i2 = g.v(...c, sh(C[1])), i3 = g.v(...d, sh(C[1])); g.I.push(i0, i2, i1, i1, i2, i3);
      const e = [1.10, 0.62, 0.92, 0.70, 1.02, 0.56][k], q = [C[2][0] * e, C[2][1] * e, C[2][2] * e]; const j0 = g.v(...c, sh(C[1])), j1 = g.v(...d, sh(C[1])); g.L = 1.15; const j2 = g.v(ox, h, oz, q); g.I.push(j0, j2, j1);
    }
    g.L = 0;
  }
  /** 무리 하나: s 키(칸), n 기둥 수 */
  function lumens(g, x, y, z, s = 0.6, n = 6, kind = 'cyan', seed = 1) {
    const r = rng(seed * 131 + 9); for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.8, d = i ? (0.10 + 0.22 * Math.sqrt(i / n)) * s : 0, h = s * (i ? 0.34 + r() * 0.42 : 1), tl = i ? 0.28 + r() * 0.5 : r() * 0.12; g.at(x + Math.cos(a) * d, y, z + Math.sin(a) * d, r() * 6, 1, tl, a); prism(g, h, h * (0.13 + r() * 0.05), LUM[kind], seed * 17 + i); }
  }
  // ---- 요정버섯: 도톰한 갓 + 흰 점 + 밤에 빛나는 주름 ----
  const CAP = { red: [col(0xa8281c), col(0xd8452c), col(0xfff0d2), col(0xffd8a0)], teal: [col(0x1f6f80), col(0x49b6b4), col(0xd8fff0), col(0x7af0e0)], violet: [col(0x5a3a92), col(0x9a6cd0), col(0xf6e2ff), col(0xd0a0ff)], gold: [col(0xb06a1e), col(0xe6a83c), col(0xfff4cc), col(0xffe07a)] };
  function shroom(g, h, R, kind, seed, bell = 0, seg = 0) {
    const r = rng(seed * 71 + 5), [c0, c1, c2, c3] = CAP[kind], st = col(seg ? 0xf3dfb4 : 0xeadfc4), sd = col(seg ? 0xa07f4e : 0xb8a684), lean = (r() - 0.5) * 0.24 * h, lz = (r() - 0.5) * 0.24 * h, n = seg || (MOBILE ? 10 : 14), Z = seg ? 7 : 5, H = h * 0.80, thick = (t) => R * (0.30 - 0.14 * Math.sin(t * 2.2)), o = V(lean, H, lz), ax = V(lean * 0.9, h, lz * 0.9).normalize(), ph = r() * TAU;
    // 기둥: 끝은 주름 속까지 들어간다. 큰 것은 세로 결·벌어진 밑동·이끼·치마 고리까지 그린다
    g.L = 0.06; if (!seg) { const pts = []; for (let i = 0; i <= 4; i++) { const t = i / 4; pts.push({ p: V(lean * t * t, H * t - 0.02, lz * t * t), r: thick(t) * (t < 0.1 ? 1.25 : 1), c: mixc(sd, st, clamp(t * 1.6)), w: t * h }); } pts.push({ p: o.clone().addScaledVector(ax, R * 0.14), r: R * 0.20, c: mixc(sd, c1, 0.4), w: h }); g.tube(pts, 7); }
    else {
      const S = 28, M = 12, b = g.P.length / 3, moss = col(0x5d7f34), under = mixc(sd, c1, 0.35);
      for (let j = 0; j <= M + 1; j++) for (let i = 0; i <= S; i++) {
        const t = Math.min(1, j / M), a = i / S * TAU, k = i % S, rib = Math.sin(k / S * TAU * 9 + ph + t * 2.4) * 0.6 + (((k * 7 + (seed | 0) * 3) % 5) / 4 - 0.5) * 0.8, foot = Math.pow(1 - t, 5) * (0.60 + 0.26 * Math.sin(a * 4 + ph)), rad = j > M ? R * 0.21 : thick(t) * (1 + foot + 0.022 * rib), g0 = clamp((0.20 + 0.09 * Math.sin(a * 2 + ph) + 0.05 * Math.sin(a * 5 - ph) - t) / 0.13);
        let c = mixc(sd, st, clamp(0.16 + t * 1.7 + rib * 0.10)).map((q) => q * (1 + rib * 0.075)); c = mixc(c, under, clamp((t - 0.90) / 0.10) * 0.75); c = mixc(c, moss, g0 * 0.85); const y = j > M ? R * 0.14 : 0;
        g.v(lean * t * t + ax.x * y + Math.cos(a) * rad, H * t - (j ? 0 : 0.06 * h) + ax.y * y, lz * t * t + ax.z * y + Math.sin(a) * rad, c, t * h);
      }
      for (let j = 0; j <= M; j++) for (let i = 0; i < S; i++) { const p = b + j * (S + 1) + i, q = p + S + 1; g.I.push(p, q, p + 1, p + 1, q, q + 1); }
      for (let j = 0; j <= M + 1; j++) g.J.push(b + j * (S + 1), b + j * (S + 1) + S);
      const tk = 0.70, rk = thick(tk), wave = (a) => Math.sin(a * 6 + ph) * 0.6 + Math.sin(a * 11 - ph) * 0.4, sk = g.P.length / 3;
      [[1.0, 0.10, st], [1.55, 0.07, st], [2.0, -0.10, mixc(st, c2, 0.5)], [2.12, -0.34, mixc(st, c2, 0.8)]].forEach(([q, y, c], j) => { for (let i = 0; i <= S; i++) { const a = i / S * TAU, w = wave(a) * j / 3; g.v(lean * tk * tk + Math.cos(a) * rk * (q + w * 0.10), H * tk + rk * (y + w * 0.13), lz * tk * tk + Math.sin(a) * rk * (q + w * 0.10), c.map((e) => e * (0.95 + 0.07 * ((i * 5) % 3 - 1) * (j ? 1 : 0))), tk * h); } });
      for (let j = 0; j < 3; j++) for (let i = 0; i < S; i++) { const p = sk + j * (S + 1) + i, q = p + S + 1; g.I.push(p, p + 1, q, p + 1, q + 1, q); }
    }
    const K = bell ? 1.55 : 1, wob = seg ? (a) => 1 + 0.018 * Math.sin(a * 5 + ph) + 0.010 * Math.sin(a * 9 - ph) : null, prof = []; for (let i = 0; i <= Z; i++) { const t = i / Z, a = t * 1.571, c = mixc(c1, c0, Math.pow(t, 1.6)); prof.push([Math.max(1e-3, Math.sin(a) * R * (bell ? 0.80 + 0.20 * t : 1)), (Math.cos(a) * 0.62 - 0.02 * t) * R * K - (bell ? 0.62 * R * 0.4 * t : 0), seg ? (q, j, k) => { const e = 1 + (((k % n) * 7 + j * 2) % 5 - 2) * 0.030 * t; return i === Z ? mixc(c, c1, 0.55) : c.map((v) => v * e); } : c, i > 4 ? wob : null]); }
    g.L = 0.10; g.lathe(o, ax, prof, n, h, true); const yb = prof[Z][1], gc = mixc(c3, c2, 0.3); g.L = 0.95; g.lathe(o, ax, [[R * (bell ? 1 : 1.0), yb, (q, j, i) => (i % 2 ? gc : mixc(gc, c0, 0.35)), wob], [R * 0.62, yb + R * 0.10, (q, j, i) => (i % 2 ? gc : mixc(gc, c0, 0.45))], [R * 0.16, yb + R * 0.13, c3]], seg ? n * 2 : n + n % 2, h, true);
    // 갓 위의 점
    const a0 = V(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), b0 = V().crossVectors(ax, a0), pos = (t, q) => { const a = t * 1.571, rr = Math.sin(a) * R * (bell ? 0.80 + 0.20 * t : 1), y = (Math.cos(a) * 0.62 - 0.02 * t) * R * K - (bell ? 0.62 * R * 0.4 * t : 0); return o.clone().addScaledVector(ax, y).addScaledVector(a0, Math.cos(q) * rr).addScaledVector(b0, Math.sin(q) * rr); };
    const sides = seg ? 11 : 6; g.L = 0.45; for (let i = 0, m = seg ? 22 : bell ? 4 : 7; i < m; i++) { const t = i ? 0.26 + 0.60 * ((i * 0.618) % 1) : 0.05, q = i * 2.4 + r(), p = pos(t, q), u = pos(t + 0.06, q).sub(p).normalize(), s = pos(t, q + 0.2).sub(p).normalize(), N = V().crossVectors(s, u).normalize(); if (N.dot(ax) < 0) N.negate(); const k = R * (seg ? 0.035 + 0.085 * Math.pow(r(), 1.6) : 0.09 + r() * 0.08), c = g.v(...p.clone().addScaledVector(N, k * 0.42).toArray(), c2, h), j = g.P.length / 3; for (let e = 0; e < sides; e++) { const h2 = e / sides * TAU, z = seg ? k * (0.86 + 0.18 * Math.sin(h2 * 3 + i) + 0.08 * Math.sin(h2 * 5 + i * 2)) : k, w = p.clone().addScaledVector(u, Math.cos(h2) * z).addScaledVector(s, Math.sin(h2) * z).addScaledVector(N, k * (seg ? 0.02 : 0.06)); g.v(w.x, w.y, w.z, mixc(c2, c1, 0.18), h); } for (let e = 0; e < sides; e++) g.I.push(c, j + e, j + (e + 1) % sides); }
    g.L = 0;
  }
  /** 버섯 한 무리: s 가장 큰 것의 키 */
  function shrooms(g, x, y, z, s = 0.3, n = 5, kind = 'red', seed = 1, bell = 0, spread = 1) {
    const r = rng(seed * 37 + 1); for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, d = i ? s * (0.45 + 0.55 * Math.sqrt(i / n)) * spread : 0, h = s * (i ? 0.35 + r() * 0.40 : 1); g.at(x + Math.cos(a) * d, y, z + Math.sin(a) * d, r() * 6, 1); shroom(g, h, h * (bell ? 0.30 : 0.46 + r() * 0.12), kind, seed * 13 + i, bell); }
  }
  // ---- 빛줄: 굴 천장에서 드리운 가는 실에 빛 방울이 이슬처럼 맺혔다 (글로웜 굴) ----
  function threads(g, x, y, z, n = 14, len = 0.9, R = 0.6, kind = 'cyan', seed = 1) {
    const r = rng(seed * 211 + 3), C = LUM[kind], lo = mixc(C[0], C[1], 0.35), O = [[1, 0], [-0.5, 0.866], [-0.5, -0.866]];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + r(), d = R * Math.sqrt((i + 0.4) / n), L = len * (0.35 + 0.65 * r()) * (1 - 0.45 * d / R), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, m = 2 + Math.floor(L / 0.17); g.at(px, y, pz, r() * 6, 1);
      g.L = 0.35; const i0 = g.P.length / 3; for (const [t, w] of [[0.12, 0], [-L, 1]]) for (const [cx, cz] of O) g.v(cx * 0.0035, t, cz * 0.0035, lo, w * 0.8); for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; g.I.push(i0 + e, i0 + f, i0 + 3 + e, i0 + f, i0 + 3 + f, i0 + 3 + e); }
      g.L = 1.2; for (let j = 0; j < m; j++) { const t = (j + 0.5 + r() * 0.4) / m, yy = -L * t, k = (0.008 + 0.010 * r()) * (j === m - 1 ? 1.5 : 1), b = g.P.length / 3, w = t * 0.8, c = mixc(C[1], C[2], 0.35 + 0.5 * r()); g.v(0, yy + k * 1.5, 0, c, w); for (const [cx, cz] of O) g.v(cx * k, yy, cz * k, c, w); g.v(0, yy - k * 1.7, 0, c, w); for (let e = 0; e < 3; e++) { const f = 1 + (e + 1) % 3; g.I.push(b, b + 1 + e, b + f, b + 4, b + f, b + 1 + e); } }
    }
    g.L = 0;
  }
  // ---- 달빛풀: 굴 바닥에 돋는 희푸른 풀, 끝이 옅게 빛난다 ----
  function ghostgrass(g, x, y, z, n = 9, h = 0.2, kind = 'cyan', seed = 1) {
    const r = rng(seed * 97 + 13), C = LUM[kind], lo = mixc(C[0], [0.02, 0.05, 0.05], 0.45); g.at(x, y, z, 0, 1);
    for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), d = h * 0.34 * Math.sqrt(i / n), H = h * (0.55 + 0.6 * r()), out = H * (0.25 + 0.55 * r()), w = 0.010 + 0.007 * r(), ca = Math.cos(a), sa = Math.sin(a), bx = ca * d, bz = sa * d; let p = null; for (let k = 0; k <= 4; k++) { const t = k / 4, q = [bx + ca * out * t * t, H * (t - 0.18 * t * t * t), bz + sa * out * t * t], ww = w * (1 - t) ** 0.7, c = mixc(lo, C[1], t * t); g.L = 0.9 * t * t * t; const i0 = g.v(q[0] - sa * ww, q[1], q[2] + ca * ww, c, t), i1 = g.v(q[0] + sa * ww, q[1], q[2] - ca * ww, c, t); if (p) g.I.push(p[0], p[1], i0, i0, p[1], i1); p = [i0, i1]; } }
    g.L = 0;
  }
  // ---- 빛가루: 굴 안을 천천히 떠다니는 점 (P = [x, y, z, 빛깔]) ----
  function spores(P) {
    const n = P.length, a = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n); P.forEach(([x, y, z, h], i) => { a.set([x, y, z], i * 3); const q = col(h); c.set(q, i * 3); s[i] = (i * 0.618034) % 1; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = track(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime }, vertexShader: 'attribute vec3 aC; attribute float aS; varying vec3 vC; uniform float uTime; void main() { float t = uTime * (0.10 + 0.08 * aS) + aS * 40.0; vec3 p = position + vec3(sin(t * 1.3) * 0.42, sin(t * 1.9 + aS * 9.0) * 0.26, cos(t) * 0.42); vec4 q = modelViewMatrix * vec4(p, 1.0); float k = 0.45 + 0.55 * sin(uTime * (0.7 + aS) + aS * 60.0); vC = aC * (0.25 + 0.75 * k * k) * smoothstep(0.5, 1.6, -q.z) * (1.0 - smoothstep(9.0, 15.0, -q.z)); gl_Position = projectionMatrix * q; gl_PointSize = clamp((9.0 + 9.0 * aS) * projectionMatrix[1][1] / max(0.4, -q.z), 1.5, 22.0); }', fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, k = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (k * k * 0.9 + (1.0 - smoothstep(0.10, 0.34, r)) * 1.3), 1.0); }' }));
    const q = new THREE.Points(g, m); q.userData.live = true; q.userData.noAO = true; q.frustumCulled = false; return q;
  }
  // ---- 드워프 돌문: 모를 죽인 네모 기둥 둘과 들보. 금테를 두르고 룬을 새겼다. 폭 w(기둥 가운데 사이), 키 h ----
  function gate(w = 1.0, h = 1.55, seed = 1) {
    const G = new THREE.Group(), rock = nearFade(W('rockv', 0x605c64, 0.5, { vertexColors: true }, 0.9)), r = rng(seed * 47 + 11), Q = new brush.Paint(), white = [1, 1, 1], dim = [0.66, 0.64, 0.68];
    const ring = (x, y, z, a, b, ch, k) => [[-a + ch, -b], [a - ch, -b], [a, -b + ch], [a, b - ch], [a - ch, b], [-a + ch, b], [-a, b - ch], [-a, -b + ch]].map(([u, v]) => Q.v(x + u, y, z + v, [k, k * 0.985, k * 0.97], 0));
    const loft = (x, z, P) => { let prev = null; for (const [y, a, b, ch, k] of P) { const c = ring(x, y, z, a, b, ch, k); if (prev) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; Q.I.push(prev[i], c[i], prev[j], prev[j], c[i], c[j]); } prev = c; } const o = Q.v(x, P[P.length - 1][0], z, white); for (let i = 0; i < 8; i++) Q.I.push(o, prev[(i + 1) % 8], prev[i]); };
    for (const s of [-1, 1]) { const x = s * w / 2, j = () => (r() - 0.5) * 0.006; loft(x, 0, [[-0.05, 0.150, 0.170, 0.02, 0.62], [0.10, 0.150, 0.170, 0.02, 0.86], [0.125, 0.128, 0.148, 0.02, 0.98], [0.15, 0.100, 0.118, 0.03, 0.72], [h * 0.45, 0.092 + j(), 0.108 + j(), 0.03, 0.95], [h * 0.80, 0.086, 0.100, 0.03, 0.92], [h * 0.82, 0.118, 0.134, 0.02, 0.80], [h * 0.90, 0.128, 0.146, 0.02, 1.02], [h * 0.92, 0.100, 0.120, 0.02, 0.70]]); }
    // 들보: 가운데가 살짝 솟은 돌, 양 끝은 비껴 깎았다
    { const L = w / 2 + 0.21, y0 = h * 0.90, y1 = h * 0.90 + 0.27, b = 0.125, N = 10, S = []; for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1, x = t * L, up = 0.05 * (1 - t * t), cut = Math.abs(t) > 0.92 ? 0.05 : 0; S.push([[x, y0 + cut, -b], [x, y0 + cut, b], [x, y1 + up - cut - 0.03, b + 0.004], [x, y1 + up - cut, b - 0.03], [x, y1 + up - cut, -b + 0.03], [x, y1 + up - cut - 0.03, -b - 0.004]]); }
      for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) { const m = (k + 1) % 6, A = S[i][k], B = S[i][m], C = S[i + 1][m], D = S[i + 1][k], kk = [0.58, 0.96, 1.10, 1.06, 1.10, 0.96][k], c = [kk, kk * 0.985, kk * 0.97], q = [A, B, C, D].map((p) => Q.v(...p, c)); Q.I.push(q[0], q[3], q[1], q[1], q[3], q[2]); }
      for (const [i, sg] of [[0, 1], [N, -1]]) { const c = [0.88, 0.86, 0.85], q = S[i].map((p) => Q.v(...p, c)); for (let k = 1; k < 5; k++) sg > 0 ? Q.I.push(q[0], q[k], q[k + 1]) : Q.I.push(q[0], q[k + 1], q[k]); } }
    G.add(mesh(Q.geo().toNonIndexed(), rock)); G.children[0].geometry.computeVertexNormals();
    // 금테와 룬
    const gold = gildM(), band = (x, y, a, b) => { const g0 = new THREE.BoxGeometry(a * 2, 0.030, b * 2); g0.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g0.attributes.position.count * 3).fill(1), 3)); G.add(mesh(g0, gold, x, y, 0)); };
    for (const s of [-1, 1]) { band(s * w / 2, h * 0.815, 0.104, 0.119); band(s * w / 2, 0.165, 0.112, 0.130); }
    const n = Math.max(3, Math.round(w * 5)); for (const s of [1, -1]) { const u = kit.runes(n, 0.135, (seed * 5) % 11, 0x58e8f0, 1.7); u.position.set(0, h * 0.90 + 0.155, s * 0.1295); u.rotation.y = s > 0 ? 0 : Math.PI; G.add(u); for (const sx of [-1, 1]) { const q = kit.runes(1, 0.15, (seed * 7 + sx + 3) % 16, 0x58e8f0, 1.4); q.position.set(sx * w / 2, h * 0.58, s * 0.1085); q.rotation.y = s > 0 ? 0 : Math.PI; G.add(q); } }
    return G;
  }
  // ---- 룬돌: 이끼 앉은 선돌, 앞면에 룬이 희미하게 빛난다 ----
  function menhir(seed, h = 1.4) {
    const G = new THREE.Group(), r = rng(seed * 91 + 7), q = new THREE.IcosahedronGeometry(1, 5), p = q.attributes.position, v = V(), w = h * (0.21 + r() * 0.05), d = w * 0.62, lean = (r() - 0.5) * 0.10, tilt = (r() - 0.5) * 0.35;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)), k = Math.pow(Math.pow(Math.abs(v.x), 7) + Math.pow(Math.abs(v.y), 7) + Math.pow(Math.abs(v.z), 7), -1 / 7); void m; v.multiplyScalar(k); const y = v.y, t = y * 0.5 + 0.5, n = Math.sin(v.x * 3.1 + y * 5.3 + seed) * 0.035 + Math.sin(v.z * 4.7 - y * 7.9 + seed * 2) * 0.025, s = (1.04 - 0.26 * t) * (1 + n); p.setXYZ(i, v.x * w * s + lean * h * t, (t + v.x * tilt * 0.12 * t + n * 0.4) * h - 0.05, v.z * d * s); }
    q.computeVertexNormals(); { const N = q.attributes.normal, M = new Map(), K = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const k = K(i), a = M.get(k) || M.set(k, V()).get(k); a.x += N.getX(i); a.y += N.getY(i); a.z += N.getZ(i); } for (let i = 0; i < p.count; i++) { const a = M.get(K(i)).clone().normalize(); N.setXYZ(i, a.x, a.y, a.z); } }
    G.add(mesh(q, W('rockv', 0xa8a094, 0.42, { moss: 1 }, 0.9))); const n = h > 1.2 ? 3 : 2; for (let i = 0; i < n; i++) { const t = 0.78 - i * 0.21, s = 1.04 - 0.26 * t, u = kit.runes(1, h * 0.17, (seed * 3 + i * 5) % 16, 0x58e8f0, 1.4); u.position.set(lean * h * t, t * h, d * s * 1.06 + 0.012); u.rotation.x = -0.26 * d / h; G.add(u); }
    return G;
  }
  /** 한 덩어리로 묶는다: f(붓) */
  const magic = (f) => { const g = new Glow(); f(g); const m = mesh(g.geo(), magicM()); m.userData.noAO = false; return m; };

  return { uNight, uTime, menhir, lumens, shrooms, shroom, threads, gate, ghostgrass, spores, prism, magic, magicM, gildM, Glow, step(t, night) { uTime.value = t; uNight.value = night; } };
}
