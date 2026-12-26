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
const SZ = { gosari: 1.42, chwi: 1.55, cap: 1.50 };      // 그림에서만 키운다: 풀숲에서도 눈에 띄게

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

// 빛깔이 1을 넘으면 넘은 만큼 스스로 빛난다 (village.js herbMat: 밤에 더 밝다)
// ---- 용꼬리순 ---- 밑동은 검붉고 질기며, 위로 갈수록 청록빛으로 연하다. 등에는 작은 지느러미가 줄지어 서고, 끝은 용이 꼬리를 말듯 세 갈래로 말렸다
const GO = { hard: col(0x6e2f3a), mid: col(0x3f7a52), soft: col(0x45b088), tip: col(0x8fe0a4), fuzz: col(0xf2a640), cut: col(0xdcf4c8), fin: col(0xe8823a) };
export function shootPath(p, N = 11, bend = null) {      // 줄기 가운뎃줄. bend = { u 쥔 높이, a 꺾인 각, x·z 당기는 쪽, brittle }
  const out = [], q = V(p.x * SZ.gosari, 0, p.z * SZ.gosari), d = V(), s = p.h * SZ.gosari / (N - 1), bx = bend ? bend.x : 0, bz = bend ? bend.z : 0; let lean = 0;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1); out.push(q.clone()); lean = p.lm * (0.4 + 1.2 * t) + 0.55 * Math.max(0, t - 0.72) / 0.28 * 0.5; let b = 0; if (bend) { const k = bend.brittle ? ease((t - bend.u + 0.05) / 0.10) : ease((t + 0.02) / Math.max(0.2, bend.u + 0.12)); b = bend.a * k; }
    d.set(Math.cos(p.la) * Math.sin(lean) * (1 - Math.min(1, b)), Math.cos(lean), Math.sin(p.la) * Math.sin(lean) * (1 - Math.min(1, b))); if (b) { d.multiplyScalar(Math.cos(b)); d.x += bx * Math.sin(b); d.z += bz * Math.sin(b); } d.normalize(); q.addScaledVector(d, s);
  }
  return out;
}
function paintShoot(g, p, o = {}) {      // from·to: 줄기의 어느 토막만 (꺾인 위쪽·남은 그루)
  const N = 11, path = shootPath(p, N, o.bend), from = o.from ?? 0, to = o.to ?? 1, at = (t) => { const f = clamp(t, 0, 1) * (N - 1), i = Math.min(N - 2, f | 0); return path[i].clone().lerp(path[i + 1], f - i); }, R = 0.0108 * (0.85 + p.h);
  const cAt = (t) => { const k = clamp((t - p.tough + 0.07) / 0.14, 0, 1); return t < p.tough + 0.07 ? mixc(GO.hard, GO.mid, k) : mixc(GO.mid, t > 0.75 ? GO.tip : GO.soft, clamp((t - p.tough - 0.02) / 0.25, 0, 1)); };
  const pts = [], K = 9; for (let i = 0; i <= K; i++) { const t = lerp(from, Math.min(to, 0.97), i / K); pts.push({ p: at(t), r: R * (1.25 - 0.55 * t), c: cAt(t), cap: GO.cut, w: t * t, shade: (h) => (0.86 + 0.2 * Math.sin(h + 1)) * (i % 2 ? 0.86 : 1.08) }); } g.tube(pts, 6);
  // 등지느러미: 한 줄로 선 작은 세모
  { const bk = V(-Math.sin(p.tw), 0, Math.cos(p.tw)); for (let i = 0, n = 13; i < n; i++) { const t = 0.22 + i * 0.056; if (t < from || t > Math.min(to, 0.93)) continue; const a = at(t), b = at(t + 0.045), h = R * (1.25 - 0.55 * t), k = R * (1.0 + 0.7 * Math.sin((t - 0.2) * 4)), q0 = a.clone().addScaledVector(bk, h * 0.85), q1 = b.clone().addScaledVector(bk, h * 0.85), q2 = b.clone().addScaledVector(bk, h + k), w = t * t, i0 = g.v(q0.x, q0.y, q0.z, GO.hard, w), i1 = g.v(q1.x, q1.y, q1.z, GO.hard, w), i2 = g.v(q2.x, q2.y, q2.z, GO.fin, w); g.I.push(i0, i1, i2); } }
  if (to < 1) return;
  const top = at(0.97), dir = at(0.97).sub(at(0.88)).normalize(), side = V(Math.cos(p.tw), 0, Math.sin(p.tw)); side.addScaledVector(dir, -side.dot(dir)).normalize(); const third = V().crossVectors(dir, side);
  for (const [k, big] of [[-1, 0.86], [1, 0.9], [0, 1.08]]) {      // 말린 주먹 셋
    const o1 = k ? at(0.90) : top, ax = k ? side.clone().multiplyScalar(k * 0.75).addScaledVector(dir, 0.66).normalize() : dir.clone(), cur = k ? side.clone().multiplyScalar(k * 0.5).addScaledVector(third, 0.5).normalize() : third.clone(), L = 0.030 * big, r0 = 0.0205 * big, S = []; cur.addScaledVector(ax, -cur.dot(ax)).normalize();
    for (let i = 0; i <= 3; i++) S.push({ p: o1.clone().addScaledVector(ax, L * i / 3), r: R * 0.62, c: GO.soft, w: 1 }); const c0 = o1.clone().addScaledVector(ax, L).addScaledVector(cur, r0);
    for (let i = 1; i <= 13; i++) { const h = i / 13 * Math.PI * 2.7, rr = r0 * (1 - i / 13 * 0.68); S.push({ p: c0.clone().addScaledVector(cur, -Math.cos(h) * rr).addScaledVector(ax, Math.sin(h) * rr), r: R * lerp(0.78, 0.40, i / 13), c: mixc(GO.tip, GO.fuzz, 0.10 + 0.75 * (i / 13)), w: 1, shade: (a) => (0.80 + 0.30 * Math.sin(a * 2 + i)) * (i % 2 ? 0.88 : 1.06) }); } g.tube(S, 5);
    // 말린 끝의 화살촉
    if (!k) { const e = S[S.length - 1].p, f = S[S.length - 3].p, u = e.clone().sub(f).normalize(), v = V().crossVectors(u, V().crossVectors(ax, cur)).normalize(), m = 0.0125, w3 = [e.clone().addScaledVector(u, m * 1.5), e.clone().addScaledVector(v, m), e.clone().addScaledVector(v, -m), e.clone().addScaledVector(u, m * 0.3)].map((q, j) => g.v(q.x, q.y, q.z, j ? GO.fuzz : GO.fin, 1)); g.I.push(w3[0], w3[1], w3[3], w3[0], w3[3], w3[2]); }
  }
}
// ---- 실버리프 ---- 뿌리에서 난 심장꼴 톱니 잎. 어린 잎은 달빛처럼 희푸르고, 묵은 잎은 검푸르고 벌레 먹었다. 잎맥은 밤에 옅게 빛난다
const CH = { young: col(0xd2f2ea), leaf: col(0x8fccc4), old: col(0x4f8480), brown: col(0xa08a5c), rib: [1.28, 1.52, 1.50], stalk: col(0x6d6aa8), stalk2: col(0x9cc0cc) };
const heart = (W) => (t) => W * (t < 0.24 ? 0.70 + 0.30 * Math.sin(t / 0.24 * Math.PI / 2) : Math.pow(Math.max(0, 1 - (t - 0.24) / 0.76), 0.74)) + (t >= 1 ? 0 : 0.0006);
function paintLeaf(g, p, i, o = {}) {
  const d = V(Math.cos(p.a), 0, Math.sin(p.a)), r = rng(hash(i + 1, Math.round(p.a * 1000))), k = p.old, up = p.up + (o.up || 0), el = lerp(1.45, up, 0.5), ln = p.len * 1.35, sz = p.size * SZ.chwi, tip = d.clone().multiplyScalar(Math.cos(up) * ln).setY(Math.sin(up) * ln), mid = d.clone().multiplyScalar(Math.cos(el) * ln * 0.55).setY(Math.sin(el) * ln * 0.55);
  g.tube([{ p: V(), r: 0.0046, c: CH.stalk, w: 0 }, { p: mid, r: 0.0038, c: mixc(CH.stalk, CH.stalk2, 0.6), w: 0.3 }, { p: tip, r: 0.0030, c: CH.stalk2, w: 0.6 }], 5, false); const base = k < 0.55 ? mixc(CH.young, CH.leaf, k / 0.55) : mixc(CH.leaf, CH.old, (k - 0.55) / 0.45), b0 = r(), b1 = r();
  g.leaf(tip, d, up * 0.42 - 0.12, sz * 1.22, heart(sz * 0.56), { rows: 20, serr: true, tooth: 0.075, lobe: 0.24, fold: 0.20, wave: 0.0035, ph: i, droop: 0.55 + k * 0.45, c0: base.map((q) => q * 0.82), c1: base.map((q) => q * 1.12), rib: CH.rib, edge: k > 0.6 ? CH.brown : CH.young, edgeK: k > 0.6 ? (k - 0.5) * 1.6 : 0.28, bite: k > 0.62 ? (t, s) => (Math.abs(t - 0.35 - 0.4 * (s > 0 ? b0 : b1)) < 0.07 ? 0.46 : 0) : null, w0: 0.6, w1: 1 });
}
// ---- 등불버섯 ---- 등잔 갓 같은 주홍빛 갓, 튼 자리와 갓 밑 주름에서 호박빛이 새어 나온다
const PY = { dark: col(0x96301c), cap: col(0xd8602a), pale: col(0xf2a24a), fleck: [2.3, 1.45, 0.52], gill: [2.1, 1.25, 0.42], gill2: [1.35, 0.62, 0.16], stem: col(0xfff0cc) };
export const LOG_R = 0.135, LOG_L = 1.75;      // 버섯 난 통나무 (m)
/** 표고가 붙은 자리와 뻗는 쪽 (포기 안 좌표, 통나무 = x축) */
export function capAt(p) { const n = V(0, Math.cos(p.th), Math.sin(p.th)), up = n.clone().lerp(UP, 0.42).normalize(); return { o: V(p.u, LOG_R + n.y * LOG_R * 0.94 - 0.02, n.z * LOG_R * 0.94), n: up }; }
function paintCap(g, p, i) {      // 제 밑동을 원점으로
  const r = rng(hash(i + 3, Math.round(p.tw * 1000))), R = p.size * SZ.cap / 2, op = Math.min(1.1, p.open), H = R * lerp(1.15, 0.42, Math.min(1, op)), sh = R * lerp(0.62, 0.80, op), a = capAt(p).n, seed = r() * 9, wob = (h) => 1 + 0.045 * Math.sin(h * 3 + seed) + 0.03 * Math.sin(h * 5 + seed * 2);
  const o = V(), top = a.clone().multiplyScalar(sh), nr = 22, crack = (h, t) => { const v = Math.sin(h * 7 + seed + Math.sin(t * 11 + seed) * 1.3) * Math.sin(t * 17 + seed * 1.7 + Math.sin(h * 4) * 1.1); return v > 0.42 ? 1 : 0; };
  g.tube([{ p: o.clone().addScaledVector(a, -0.012), r: R * 0.26, c: PY.stem.map((q) => q * 0.7) }, { p: a.clone().multiplyScalar(sh * 0.5), r: R * 0.20, c: PY.stem }, { p: top.clone(), r: R * 0.24, c: PY.stem }], 9, false);
  const pr = [], cc = (t) => (h) => { const c = mixc(t < 0.5 ? mixc(PY.dark, PY.cap, t * 2) : PY.cap, PY.pale, Math.max(0, t - 0.62) * 1.7), f = crack(h, t); return f && t > 0.38 ? mixc(c, PY.fleck, 0.20 + 0.70 * t * t) : c; };
  for (let j = 0; j <= 9; j++) { const t = j / 9, th = t * Math.PI * 0.5; pr.push([Math.max(0.0004, Math.sin(th) * R), H * Math.cos(th) * (1 - 0.12 * (1 - t)), cc(t), wob]); }
  const roll = lerp(0.30, 0.05, Math.min(1, op)), lift = Math.max(0, op - 1) * R * 0.8; pr[9][1] += lift; pr.push([R * (1 - roll * 0.2), -R * roll * 0.55 + lift, PY.pale, wob]); pr.push([R * (1 - roll), -R * roll * 0.35 + lift, PY.gill, wob]);
  for (const t of [0.72, 0.42, 0.16]) pr.push([R * t * (1 - roll * 0.4), R * 0.06 * (1 - t) + lift * t, (h, j, q) => (q % 2 ? PY.gill : PY.gill2), wob]); g.lathe(top, a, pr, nr, 0, true);
}
// ---- 만드라고라 ---- 땅에 납작 퍼진 주름진 큰 잎, 한가운데 보랏빛 종꽃과 금빛 열매. 뿌리 정수리가 흙 위로 살짝 나와 있다
const DE = { leaf: col(0x3f7a44), leaf2: col(0x8cc85c), rib: col(0xd6ecaa), stalk: col(0x8a5a78), pet: [0.86, 0.46, 1.40], pet2: [1.05, 0.74, 1.62], eye: [1.8, 1.4, 0.6], fruit: [1.32, 0.80, 0.16], fruit2: col(0xb06a1c), root: col(0xb07c48), root2: col(0x7a4e2c) };
const ovate = (W, k = 0.42) => (t) => W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), k + 0.25)), 0.82) + (t > 0 && t < 1 ? 0.0004 : 0);
function paintVine(g, seed, cut) {      // cut: 캐는 동안에는 잎을 걷어 묶고 꼭지만 남긴다
  const r = rng(seed); g.lathe(V(0, -0.030, 0), UP, [[0.027, 0, DE.root2], [0.030, 0.014, DE.root], [0.026, 0.028, (h) => mixc(DE.root, DE.root2, 0.5 + 0.5 * Math.sin(h * 5 + seed))], [0.015, 0.037, DE.root2], [0.002, 0.040, DE.stalk]], 12, 0, true);
  if (cut) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(), d = V(Math.cos(a), 0, Math.sin(a)), S = []; for (let k = 0; k <= 3; k++) { const t = k / 3; S.push({ p: V(d.x * (0.008 + t * 0.016), t * (0.07 + 0.03 * (i % 3)), d.z * (0.008 + t * 0.016)), r: 0.0048 - t * 0.0012, c: mixc(DE.stalk, DE.leaf2, t), cap: col(0xe8f4cc), w: 0 }); } g.tube(S, 5); } return; }
  const n = 11; for (let i = 0; i < n; i++) { const in_ = i > 6, a = i * 2.4 + r() * 0.5, d = V(Math.cos(a), 0, Math.sin(a)), L = (in_ ? 0.20 : 0.33) * (0.88 + r() * 0.28), el = in_ ? 1.12 + r() * 0.15 : 0.62 + r() * 0.22, dk = 0.82 + r() * 0.30;
    g.leaf(V(d.x * 0.012, 0.002, d.z * 0.012), d, el, L, ovate(L * (in_ ? 0.24 : 0.27), 0.42), { rows: 12, serr: true, tooth: 0.055, droop: in_ ? 1.0 : 1.35, fold: 0.26, wave: 0.010, ph: i * 1.7, c0: mixc(DE.stalk, DE.leaf, 0.55).map((q) => q * dk), c1: mixc(DE.leaf, DE.leaf2, in_ ? 0.75 : 0.45).map((q) => q * dk), rib: DE.rib, edge: DE.leaf2, edgeK: 0.30, w0: 0.05, w1: 0.7 }); }
  const five = (k) => (h) => { const f = Math.abs(((h * 5 / (Math.PI * 2)) % 1) - 0.5) * 2; return 1 + k * (Math.pow(f, 1.2) - 0.42); };
  for (let i = 0; i < 5; i++) { const a = i * 1.35 + r(), H = 0.115 + 0.05 * r(), q = 0.030 + 0.030 * r(), o = V(Math.cos(a) * q, H, Math.sin(a) * q), ax = V(Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55).normalize(); g.tube([{ p: V(o.x * 0.2, 0, o.z * 0.2), r: 0.0032, c: DE.stalk, w: 0 }, { p: V(o.x * 0.6, H * 0.6, o.z * 0.6), r: 0.0028, c: DE.stalk, w: 0.2 }, { p: o, r: 0.0026, c: DE.leaf2, w: 0.4 }], 5, false);
    if (i % 2) g.lathe(o.clone().addScaledVector(ax, -0.004), ax, [[0.003, 0, DE.leaf2], [0.013, 0.004, DE.fruit2], [0.019, 0.015, DE.fruit], [0.017, 0.026, DE.fruit], [0.008, 0.034, DE.fruit], [0.001, 0.036, DE.fruit2]], 10, 0.4);
    else g.lathe(o, ax, [[0.003, 0, DE.leaf2], [0.012, 0.005, DE.stalk], [0.017, 0.018, DE.pet], [0.026, 0.032, DE.pet2, five(0.25)], [0.036, 0.036, DE.pet2, five(0.62)], [0.020, 0.030, DE.pet, five(0.2)], [0.006, 0.018, DE.eye], [0.001, 0.019, DE.eye]], 20, 0.45); }
}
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
const RO = { deodeok: [col(0xe0a868), col(0x9c6236), col(0xf6ead0)], doraji: [col(0xeedfb8), col(0xc6a878), col(0xfff8e4)] };
/** 뿌리 모형 (포기 안 좌표). upto = 여기까지만(끊긴 나머지), hurt = 상처 */
function rootGeo(k, R, upto = HB.NP, hurt = [], awake = false) {
  const g = new Paint(), [c, dk, wh] = RO[k], dd = k === 'deodeok', pts = [], Q = R.pts.slice(0, upto), r = rng(Math.round(R.L * 1e5));
  // 마디마다 흰 진이 밴 상처
  Q.forEach((p, i) => { const w = hurt.reduce((a, h) => a + (h.i === i ? h.s : 0), 0), ring = dd ? 1 + 0.035 * Math.sin(i * 2.9) + (i > 1 && i < 6 ? 0.10 : i === 6 ? -0.05 : i > 7 && i < 11 ? 0.05 : 0) : 1 + 0.025 * Math.sin(i * 3.7), tone = 0.90 + 0.2 * r(); let cc = mixc(c, dk, i < 2 ? 0.55 : dd ? 0.18 + 0.22 * (i % 2) : 0.10 + 0.12 * (i % 3 === 0)); cc = mixc(cc.map((q) => q * tone), wh, clamp(w * 1.4, 0, 0.9)); pts.push({ p: V(p.x, p.y, p.z), r: p.r * ring, c: cc, cap: upto < HB.NP ? wh : dk, shade: dd ? (h) => 0.88 + 0.16 * Math.sin(h * 3 + i * 1.7) : (h) => 0.94 + 0.08 * Math.sin(h * 2 + i) }); });
  g.tube(pts, dd ? 12 : 10); const at = (t) => { const f = clamp(t, 0, 1) * (HB.NP - 1), i = Math.min(HB.NP - 2, f | 0); return { p: V(R.pts[i].x, R.pts[i].y, R.pts[i].z).lerp(V(R.pts[i + 1].x, R.pts[i + 1].y, R.pts[i + 1].z), f - i), i, r: R.pts[i].r }; };
  for (const h of R.hair) { const q = at(h.t); if (q.i >= upto - 1) continue; const d = V(Math.cos(h.a), -0.25, Math.sin(h.a)), S = []; for (let i = 0; i <= 3; i++) S.push({ p: q.p.clone().addScaledVector(d, q.r * 0.8 + h.L * i / 3).add(V(0, -h.L * 0.3 * (i / 3) ** 2, 0)), r: 0.0016 * (1 - i / 3.6), c: mixc(c, dk, 0.5) }); g.tube(S, 4, false); }
  let Fc = null; if (dd) {
    const T = (t) => { const a = at(Math.max(0, t - 0.06)).p, b = at(Math.min(1, t + 0.06)).p; return b.sub(a).normalize(); }, S0 = V().crossVectors(T(0.2), UP); if (S0.lengthSq() < 1e-4) S0.set(1, 0, 0); S0.normalize(); const Fr = V().crossVectors(S0, T(0.2)).normalize(); if (Fr.y < 0) Fr.negate(); Fc = Fr.clone();
    const limb = (t, sd, L, r0, dir, bendTo, fing) => { const q = at(t), ax = T(t), P0 = q.p.clone().addScaledVector(S0, sd * q.r * 0.55), Z = []; let p0 = P0.clone(); for (let i = 0; i <= 5; i++) { const f = i / 5, d = S0.clone().multiplyScalar(sd * lerp(dir[0], bendTo[0], f)).addScaledVector(ax, lerp(dir[1], bendTo[1], f)).addScaledVector(Fr, lerp(dir[2], bendTo[2], f)).normalize(); Z.push({ p: p0.clone(), r: r0 * (1 - 0.62 * f) * (1 + 0.10 * Math.sin(i * 2.7)), c: mixc(c, dk, 0.14 + 0.28 * (i % 2)), cap: dk, shade: (h) => 0.88 + 0.16 * Math.sin(h * 3 + i) }); p0.addScaledVector(d, L / 5); } g.tube(Z, 8); const e = Z[5].p; for (let j = 0; j < fing; j++) { const a = (j - (fing - 1) / 2) * 0.75, d = S0.clone().multiplyScalar(sd * bendTo[0]).addScaledVector(T(t), bendTo[1] + a * 0.8).addScaledVector(Fr, bendTo[2] + 0.15).normalize(); g.tube([{ p: e.clone(), r: r0 * 0.30, c, w: 0 }, { p: e.clone().addScaledVector(d, r0 * 1.7), r: r0 * 0.12, c: dk, w: 0 }], 5); } };
    const w = awake ? 1 : 0; if (upto > 6) for (const sd of [-1, 1]) limb(0.40, sd, 0.058 + 0.01 * sd * Math.sin(R.L * 90), R.R * 0.42, w ? [1, -0.3, 0.2] : [1, 0.5, 0.2], w ? [0.6, -1.1, 0.3] : [0.5, 1.0, 0.35], 3);
    if (upto > 11) limb(0.62, 1, R.L * 0.34, R.R * 0.52, [0.9, 0.9, 0], [0.45, 1, 0.05], 2);
    // 얼굴
    const skin = (t, x, out = 1.0) => { const q = at(t); const k = clamp(x, -0.95, 0.95); return q.p.clone().addScaledVector(S0, k * q.r).addScaledVector(Fr, Math.sqrt(1 - k * k) * q.r * out); }, ink = [0.045, 0.022, 0.016], disc = (t, x, rx, ry, cc, out) => { const o = skin(t, x, out), N0 = o.clone().sub(at(t).p).normalize(), v = T(t).addScaledVector(N0, -T(t).dot(N0)).normalize(), u = V().crossVectors(v, N0).normalize(), i0 = g.v(o.x + N0.x * rx * 0.22, o.y + N0.y * rx * 0.22, o.z + N0.z * rx * 0.22, cc), b0 = g.P.length / 3; for (let i = 0; i < 12; i++) { const h = i / 12 * 6.2832, q = o.clone().addScaledVector(u, Math.cos(h) * rx).addScaledVector(v, Math.sin(h) * ry); g.v(q.x, q.y, q.z, cc); } for (let i = 0; i < 12; i++) g.I.push(i0, b0 + i, b0 + (i + 1) % 12); };
    const re = R.R; for (const sd of [-1, 1]) { if (w) { disc(0.200, sd * 0.40, re * 0.235, re * 0.27, [0.96, 0.92, 0.80], 1.05); disc(0.206, sd * 0.36, re * 0.115, re * 0.14, ink, 1.13); } else g.tube([-1, -0.5, 0, 0.5, 1].map((e) => ({ p: skin(0.205 + 0.018 * (1 - e * e), sd * 0.40 + e * 0.17, 1.045), r: re * 0.050 * (1.15 - Math.abs(e) * 0.5), c: ink, w: 0 })), 5); g.tube([-1, 0, 1].map((e) => ({ p: skin(0.150 + (w ? -0.012 : 0.004) + 0.012 * e * sd * (w ? 1 : -0.6), sd * 0.42 + e * 0.20, 1.06), r: re * 0.062 * (1.1 - Math.abs(e) * 0.4), c: mixc(dk, ink, 0.35), w: 0 })), 5); disc(0.262, sd * 0.60, re * 0.13, re * 0.10, [0.80, 0.33, 0.20], 1.03); }
    disc(w ? 0.318 : 0.292, 0, re * (w ? 0.27 : 0.10), re * (w ? 0.36 : 0.08), ink, 1.05); if (w) disc(0.336, 0, re * 0.17, re * 0.15, [0.72, 0.20, 0.18], 1.13); g.tube([{ p: skin(0.222, 0, 1.0), r: re * 0.06, c, w: 0 }, { p: skin(0.248, 0, 1.18), r: re * 0.105, c: mixc(c, [0.8, 0.35, 0.2], 0.35), w: 0 }, { p: skin(0.262, 0, 1.0), r: re * 0.05, c, w: 0 }], 6);
  }
  const G = g.geo(); G.userData.face = Fc; return G;
}

/** 아이콘 굽기(tools/icons2.html)가 같은 붓을 쓴다 */
export const brush = { Paint, paintShoot, paintLeaf, paintCap, paintVine, paintBell, rootGeo, capAt };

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
    const g = new Paint(), seed = hash(h.seed, h.gen, 91), got = (i) => h.got.includes(i), K = HB.piecesOf(h);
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
    if (h.k === 'pyogo') { g = new Paint(); if (!h.wait) HB.piecesOf(h).forEach((p, i) => { if (h.got.includes(i)) return; const q = new Paint(); paintCap(q, p, i); const a = capAt(p).o, n = g.P.length / 3; for (let k = 0; k < q.P.length; k += 3) g.P.push(q.P[k] + a.x, q.P[k + 1] + a.y, q.P[k + 2] + a.z); g.C.push(...q.C); g.W.push(...q.W); g.I.push(...q.I.map((v) => v + n)); }); }
    else g = paintIdle(h); u.body = g.I.length ? mesh(g.geo()) : null; if (u.body) o.add(u.body); u.key = keyOf(h);
  }

  // ---- 손대는 포기: 낱개로 나눈다 ----
  function open(h) {
    const o = all.get(h.id), u = o.userData; if (u.body) { kill(u.body); u.body = null; } u.parts = new Map();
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
      if (m) { if (h.k === 'gosari') { const p = K[g.i], br = g.u >= p.tough; redraw(m, (q) => paintShoot(q, p, { bend: { u: g.u, a: br ? 0.62 * Math.pow(k, 1.3) : 1.75 * k, x: D.x, z: D.z, brittle: br } })); } else if (h.k === 'chwi') { const p = K[g.i]; redraw(m, (q) => paintLeaf(q, p, g.i, { up: -0.35 * k })); m.position.set(D.x * 0.012 * k, 0.014 * k, D.z * 0.012 * k); } else { const n = capAt(K[g.i]).n; m.quaternion.setFromAxisAngle(n, k * 1.9 + Math.sin(k * 60) * 0.03 * k); m.position.copy(capAt(K[g.i]).o).addScaledVector(n, 0.012 * k * k); } }
    }
    if (u.back) { const b = u.back, m = P.get(b.i); b.k -= dt * 5; if (!m || h.got.includes(b.i)) u.back = null; else { const k = Math.max(0, b.k) * (0.6 + 0.4 * Math.cos(b.k * 22)); if (h.k === 'gosari') { const p = K[b.i], br = b.u >= p.tough; redraw(m, (q) => paintShoot(q, p, { bend: k > 0.01 ? { u: b.u, a: (br ? 0.62 : 1.75) * k, x: D.x, z: D.z, brittle: br } : null })); } else if (h.k === 'chwi') { redraw(m, (q) => paintLeaf(q, K[b.i], b.i, { up: -0.35 * k })); m.position.set(0, 0, 0); } else { m.quaternion.setFromAxisAngle(capAt(K[b.i]).n, k * 1.9); m.position.copy(capAt(K[b.i]).o); } if (b.k <= 0) u.back = null; } }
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
    const o = all.get(h.id); if (!o) return; const u = o.userData, st = u.parts && u.parts.get('stub'), g = new THREE.Group(), R = HB.rootOf(h), m = mesh(rootGeo(h.k, R, upto, h.pit.hurt, true)); u.gone = true; if (pit && pit.root) { kill(pit.root); pit.root = null; pit.rootKey = 'x'; } g.add(m); if (st) { u.parts.delete('stub'); st.position.set(0, 0, 0); st.rotation.set(0, 0, 0); g.add(st); } o.add(g); root.attach(g); setTimeout(() => { u.gone = false; }, 0);
    const D = dirOf(at).clone(), c = R.pts[Math.min(upto - 1, 9)], p = V(h.x + (D.x * 0.17 - D.z * 0.05) * U, groundY(h.x, h.z) + 0.60 * U, h.z + (D.z * 0.17 + D.x * 0.05) * U), ax = V(R.pts[Math.min(upto - 1, 14)].x, R.pts[Math.min(upto - 1, 14)].y, R.pts[Math.min(upto - 1, 14)].z).normalize(), want = V(-D.z * 0.55, -0.80, D.x * 0.55).addScaledVector(D, -0.12).normalize(), q = new THREE.Quaternion().setFromUnitVectors(ax, want); void c; void eye; g.userData.lie = 1.3;
    // 만드라고라는 얼굴이 화면을 보게 돌려 든다
    { const f = m.geometry.userData.face; if (f && cam) { const a = f.clone().applyQuaternion(q), b = V().copy(cam).sub(p); a.addScaledVector(want, -a.dot(want)).normalize(); b.addScaledVector(want, -b.dot(want)).normalize(); q.premultiply(new THREE.Quaternion().setFromAxisAngle(want, Math.atan2(V().crossVectors(a, b).dot(want), a.dot(b)))); } }
    free.push({ m: g, t: 0, T: 0.5, a: g.position.clone(), q: g.quaternion.clone(), show: { p, q, T: 0.34, hold: whole ? 1.25 : 0.9 } }); for (let i = 0; i < 3; i++) burst(h.x + (Math.random() - 0.5) * 0.08, groundY(h.x, h.z) + 0.05 + i * 0.05, h.z + (Math.random() - 0.5) * 0.08, 0x4a2f1c, 9, 0.22, 'crumb'); puff(h.x, 0.05, h.z, 0x8a6a48, 0.20, 0.20, 0.8);
  }

  // ---- 짚기: 화면 점(px)에서 가까운 낱개 ----
  const sp = V();
  /** 화면 점 (x, y)px에 가까운 낱개 { i, u, d(px), at: Vector3 } */
  function pick(h, x, y, project, max = 90) {
    const o = all.get(h.id); if (!o) return null; let best = null; o.updateMatrixWorld();
    HB.piecesOf(h).forEach((p, i) => {
      if (h.got.includes(i)) return; const test = (q, u) => { const w = q.clone().applyMatrix4(o.matrixWorld), s = project(w.x, w.y, w.z), d = Math.hypot(s.x - x, s.y - y); if (s.front && d < max && (!best || d < best.d)) best = { i, u, d, at: w }; };
      if (h.k === 'gosari') { const L = shootPath(p, 11); for (let k = 0; k <= 9; k++) test(L[k], k / 10); } else if (h.k === 'chwi') { const d = V(Math.cos(p.a), 0, Math.sin(p.a)); const ln = p.len * 1.35, sz = p.size * SZ.chwi; test(d.clone().multiplyScalar(Math.cos(p.up) * ln + sz * 0.5).setY(Math.sin(p.up) * ln + sz * 0.12), 0.6); } else { const c = capAt(p); test(c.o.clone().addScaledVector(c.n, p.size * SZ.cap * 0.5), 0.6); }
    });
    return best;
  }
  /** 쥐는 자리 (장면 좌표) */
  function gripPoint(h, i, u, out = V()) { const o = all.get(h.id), p = HB.piecesOf(h)[i]; if (h.k === 'gosari') out.copy(shootPath(p, 11)[Math.round(clamp(u, 0, 1) * 10)]); else if (h.k === 'chwi') out.set(Math.cos(p.a) * Math.cos(p.up) * p.len * 1.0, Math.sin(p.up) * p.len * 1.0, Math.sin(p.a) * Math.cos(p.up) * p.len * 1.0); else { const c = capAt(p); out.copy(c.o).addScaledVector(c.n, p.size * SZ.cap * 0.55); } return out.applyMatrix4(o.matrixWorld); }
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
