// seam.mjs — 광맥 띠의 길 (순수). 같은 광석 자리끼리 굴 겉면(벽, 건너갈 때는 천장)을 따라 잇는다. 겉모습만이다: 광석 자리·캐는 양·값은 그대로
// 현실: 광맥은 판처럼 길게 이어지고, 굵고 기름진 데(광석 자리)와 가늘게 잦아드는 데가 번갈아 나며, 갈라졌다 만난다. 광부는 그 띠를 따라 판다
import { FACE } from './data.mjs';
import { hash, rng } from './world.mjs';

export const PS = 0.42;            // 막장 면 1m가 굴에서는 몇 칸
export const PORT = 0.84;          // 띠가 자리에서 벽으로 나서는 곳: 면 가운데에서 옆으로 (칸)
export const RUN = 0.5;            // 면 끝에서 이만큼(면 m) 나가는 동안 벽의 띠 높이로 옮겨 간다
const G = 0.4, STEP = 0.1, FACE_TOP = 1.42, ROOF = 1.5, LEASH = 0.24, LOW = 0.34;      // 길을 찾는 성긴 칸 · 띠 점 사이 · 막장 둘레의 위 끝 높이 · 천장으로 건너는 값 · 길을 펼 때 끌려가는 끝 · 띠가 내려가는 가장 낮은 높이

const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const h1 = (i, s) => (hash(i + 4096, s) & 0xffff) / 65535;
/** 한 줄 잡음 (0~1) */
const wave = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i, s) * (1 - u) + h1(i + 1, s) * u; };
/** 꺾인 한 줄 잡음 (0~1): 바위에 난 띠는 호스처럼 둥글게 굽지 않고 꺾이며 간다 */
const zig = (x, s) => { const i = Math.floor(x), f = x - i; return h1(i, s) * (1 - f) + h1(i + 1, s) * f; };
const h3 = (x, y, z, s) => (hash(x + 512, y + 512, z + 512, s) & 0xffff) / 65535;
const noise = (x, y, z, s) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c), L = (p, q, t) => p + (q - p) * t;
  return L(L(L(h3(i, j, k, s), h3(i + 1, j, k, s), u), L(h3(i, j + 1, k, s), h3(i + 1, j + 1, k, s), u), v), L(L(h3(i, j, k + 1, s), h3(i + 1, j, k + 1, s), u), L(h3(i, j + 1, k + 1, s), h3(i + 1, j + 1, k + 1, s), u), v), w);
};

/** 광석 자리 하나: 면 가운데(벽 경계) q·벽 쪽 d·면에서 오른쪽 t, 띠가 나서는 두 끝(0 왼쪽·1 오른쪽)의 높이 y와 반폭 w (칸) */
export function spotOf(n, d, f) {
  const v = f.vein, cx = Math.floor(n.x) + 0.5 + d[0] * 0.5, cz = Math.floor(n.z) + 0.5 + d[1] * 0.5, thin = clamp(v.hw * 0.44, 0.034, 0.056) * PS;
  const high = (x) => (FACE.h - (v.y0 + v.slope * (x - FACE.w / 2) + v.amp * Math.sin(v.freq * x + v.ph))) * PS + 0.1, 
    end = (e) => { const E = { y: clamp(high(e ? FACE.w + RUN * 0.5 : -RUN * 0.5), 0.46, 0.98), w: thin, on: true, at: (al) => { const o = al / PS - FACE.w / 2, h = high(e ? FACE.w + o : -o); return h + (E.y - h) * st(0, RUN, o); }, wide: (al) => { const o = al / PS - FACE.w / 2, x = e ? FACE.w + o : -o, full = v.hw * (1 + v.wa * Math.sin(v.wf * x + v.wp)) * PS; return thin + (full - thin) * st(-0.14, 0.26, -o); } }; return E; };
  // at(al)·wide(al) = 면 가운데에서 옆으로 al(칸) 간 데의 띠 높이와 반폭: 면 셰이더(veinlook.js)와 같은 식이라 면과 벽이 어디서 갈려 보여도 두 띠가 맞물린다
  return { id: n.id, type: n.type, x: cx, z: cz, dx: d[0], dz: d[1], tx: -d[1], tz: d[0], thin, ends: [end(0), end(1)] };
}
/** 점이 막장 둘레(면이 덮은 벽)에 드나 */
export const inSpot = (q, x, y, z, m = 0) => { const rx = x - q.x, rz = z - q.z, al = Math.abs(rx * q.tx + rz * q.tz), dn = rx * q.dx + rz * q.dz; return al < 0.88 + m && dn > -0.62 && dn < 0.9 && y < FACE_TOP + m; };

/**
 * 띠의 길을 짠다.
 * F(x, y, z) = 굴의 거리 비슷한 값(바위 속 +, 빈 곳 -), w·h = 지도 크기, tall = 천장이 뚫린 자리 [{ x, z, r }]
 * 돌려주는 것: [{ type, from, to, len, p: [x, y, z, …], n: 겉이 보는 쪽(빈 곳), w: 점마다 반폭 }] — to가 null이면 잦아드는 꼬리, from이 null이면 다른 띠에서 갈라진 가지
 */
export function seamNet({ F, w, h, tall = [], top = 3.2 }, spots, seed = 1) {
  const nx = Math.ceil((w + 0.6) / G) + 1, nz = Math.ceil((h + 0.6) / G) + 1, ny = Math.ceil((top - 0.4) / G) + 1, X = (i) => i * G - 0.3, Y = (k) => 0.4 + k * G, Z = (j) => j * G - 0.3, id = (i, k, j) => (j * nx + i) * ny + k, N = nx * nz * ny;
  const grad = (x, y, z, e = 0.12) => { const a = F(x + e, y, z) - F(x - e, y, z), b = F(x, y + e, z) - F(x, y - e, z), c = F(x, y, z + e) - F(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
  /** 겉에 붙인다 (벽이 바닥으로 벌어지는 데서 바닥으로 미끄러지지 않게 LOW 위에서) */
  const settle = (p, it = 4) => { for (let q = 0; q < it; q++) { const f = F(p[0], p[1], p[2]), g = grad(p[0], p[1], p[2]), m = clamp(f / Math.max(0.35, g[3]), -0.14, 0.14); p[0] -= g[0] * m; p[1] = Math.max(LOW, p[1] - g[1] * m); p[2] -= g[2] * m; } return p; };
  /** 겉의 두 점이 겉을 따라 이어지나: 0 아니다(가운데가 허공·바위 속: 맞은편 벽), 1 곧장, 아니면 거쳐 갈 점(턱·모서리를 돌아 넘는다) */
  const join = (A, B) => {
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], flat = (p, q) => { const l = gap(p, q); return l < 0.3 || Math.abs(F(...mid(p, q))) < 0.10 + 0.12 * l; };
    const l = gap(A, B); if (l > G * 2.2) return 0; if (flat(A, B)) return 1; const m = settle(mid(A, B), 6); return Math.abs(F(...m)) < 0.05 && gap(A, m) < l * 0.82 && gap(m, B) < l * 0.82 && flat(A, m) && flat(m, B) ? m : 0;
  };
  // 겉에 가까운 빈칸만 길이 된다. 벽 가운데 높이가 가장 싸고, 천장은 비싸고, 바닥 언저리와 막장 둘레는 피한다
  const C = new Float32Array(N), M = new Float32Array(N * 3);      // 값 · 칸에서 가장 가까운 겉 (칸이 아니라 겉에서 잰다: 좁은 굴에서 허공을 질러 맞은편 벽으로 건너뛰지 않게)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) {
    const x = X(i), y = Y(k), z = Z(j), f = F(x, y, z); if (f > -0.02 || f < -0.62 || spots.some((q) => inSpot(q, x, y, z))) continue;
    const g = grad(x, y, z, 0.2), up = st(0.35, 0.8, g[1]); const p = settle([x, y, z], 6); if (Math.abs(F(...p)) > 0.05 || p[1] <= LOW) continue; M.set(p, id(i, k, j) * 3); let c = 0.75 + ROOF * up + 2.4 * st(0.72, 0.38, y) + 0.8 * st(1.05, 1.5, y) * (1 - up) + 1.3 * noise(x * 0.85, y * 0.85, z * 0.85, seed);
    for (const q of spots) for (const E of q.ends) { const s = E === q.ends[1] ? 1 : -1, r = Math.hypot(p[0] - q.x - q.tx * PORT * s, p[2] - q.z - q.tz * PORT * s); if (r < 1.4) c += 1.8 * (1 - r / 1.4) * st(0.12, 0.6, Math.abs(p[1] - E.y)); }      // 자리에서 나설 때는 한동안 그 높이로 벽을 따라간다
    for (const t of tall) c += 5 * st(t.r * 2.2, t.r * 1.2, Math.hypot(x - t.x, z - t.z)); C[id(i, k, j)] = c;
  }
  const cell = (u) => [M[u * 3], M[u * 3 + 1], M[u * 3 + 2]];
  /** 자리 옆 벽: 면에서 옆으로 al, 띠 높이에서 벽 쪽으로 나아가 처음 닿는 바위까지의 깊이 (없으면 null) */
  const deep = (q, e, al) => { const s = e ? 1 : -1, f = (t) => F(q.x + q.tx * al * s + q.dx * t, q.ends[e].y, q.z + q.tz * al * s + q.dz * t); if (f(-0.5) > 0) return null; for (let t = -0.44; t < 0.5; t += 0.06) if (f(t) > 0) { let lo = t - 0.06, hi = t; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; } return hi; } return null; };
  const at = (q, e, al, out = 0.0) => { const s = e ? 1 : -1; return [q.x + q.tx * al * s - q.dx * out, q.ends[e].at(al), q.z + q.tz * al * s - q.dz * out]; };
  // 어느 점에서 가장 가까운 길 칸 (겉을 따라 이어지는 것만)
  const near = (p, r = 2) => { const i0 = Math.round((p[0] + 0.3) / G), k0 = Math.round((p[1] - 0.4) / G), j0 = Math.round((p[2] + 0.3) / G); let b = -1, bd = 1e9; for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) for (let k = k0 - r; k <= k0 + r; k++) { if (i < 0 || j < 0 || k < 0 || i >= nx || j >= nz || k >= ny) continue; const v = id(i, k, j); if (!C[v]) continue; const d = Math.hypot(M[v * 3] - p[0], (M[v * 3 + 1] - p[1]) * 1.3, M[v * 3 + 2] - p[2]); if (d < bd && join(p, cell(v))) { bd = d; b = v; } } return [b, bd]; };
  // 이웃 스물여섯. EL = 이웃한 칸의 두 발 사이 길이 (0 아직 안 잼 · -1 겉을 따라 이어지지 않음)
  const NB = [], NI = []; for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b || c) { NB.push(a, b, c); NI.push((c * nx + a) * ny + b); }
  const ne = NI.length, EL = new Float32Array(N * ne);
  const D = new Float32Array(N), from = new Int32Array(N), heapK = [], heapV = [];
  const push = (k, v) => { let i = heapK.length; heapK.push(k); heapV.push(v); while (i) { const p = (i - 1) >> 1; if (heapK[p] <= k) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; } heapK[i] = k; heapV[i] = v; };
  const pop = () => { const v = heapV[0], k = heapK.pop(), u = heapV.pop(), n = heapK.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && heapK[c + 1] < heapK[c]) c++; if (heapK[c] >= k) break; heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c; } heapK[i] = k; heapV[i] = u; } return v; };
  /** 여러 데서 한꺼번에 떠나 goal 칸 가운데 가장 먼저 닿는 데까지. [칸 차례] */
  const walk = (seeds, goal) => {
    D.fill(1e9); from.fill(-1); heapK.length = heapV.length = 0; for (const [v, c] of seeds) if (c < D[v]) { D[v] = c; push(c, v); }
    const left = new Set(goal.keys()); let best = -1, bc = 1e9; const done = new Uint8Array(N);
    while (heapK.length) {
      const k0 = heapK[0], u = pop(); if (done[u]) continue; done[u] = 1; if (k0 >= bc || !left.size) break; if (goal.has(u)) { left.delete(u); const c = D[u] + goal.get(u)[1]; if (c < bc) { bc = c; best = u; } }
      const k = u % ny, q = (u - k) / ny, i = q % nx, j = (q - i) / nx, cu = C[u];
      for (let e = 0; e < ne; e++) {
        const I = i + NB[e * 3], K = k + NB[e * 3 + 1], J = j + NB[e * 3 + 2]; if (I < 0 || K < 0 || J < 0 || I >= nx || K >= ny || J >= nz) continue; const v = u + NI[e], cv = C[v]; if (!cv || done[v]) continue;
        let l = EL[u * ne + e]; if (!l) { const x = M[v * 3] - M[u * 3], y = M[v * 3 + 1] - M[u * 3 + 1], z = M[v * 3 + 2] - M[u * 3 + 2]; l = EL[u * ne + e] = join(cell(u), cell(v)) ? Math.sqrt(x * x + y * y + z * z) + 1e-6 : -1; } if (l < 0) continue;
        const d = D[u] + (l + 0.04) * (cu + cv) * 0.5; if (d < D[v]) { D[v] = d; from[v] = u; push(d, v); }
      }
    }
    if (best < 0) return null; const R = []; for (let u = best; u >= 0; u = from[u]) R.push(u); return R.reverse();
  };
  const tag = (p, c) => { for (let q = 0; q < p.length; q += 9) { const i0 = Math.round((p[q] + 0.3) / G), k0 = Math.round((p[q + 1] - 0.4) / G), j0 = Math.round((p[q + 2] + 0.3) / G); for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) for (let k = k0 - 1; k <= k0 + 1; k++) { if (i < 0 || j < 0 || k < 0 || i >= nx || j >= nz || k >= ny) continue; const v = id(i, k, j); if (C[v] && C[v] < 40) C[v] += c; } } };
  /** 턱과 모서리에서는 거쳐 갈 점을 끼운다 */
  const round = (Q) => { const R = [Q[0]]; for (let i = 1; i < Q.length; i++) { const m = join(Q[i - 1], Q[i]); if (m && m !== 1) R.push(m); R.push(Q[i]); } return R; };
  /** 점 줄을 고르게 다시 놓고, 겉에 붙이며 매끈하게 편다. 앞뒤 la·lb(칸)는 제자리 */
  const comb = (Q, la, lb, sd) => {
    const len = () => { let l = 0; for (let i = 1; i < Q.length; i++) l += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2]); return l; };
    const even = (step) => { const L = len(), n = Math.max(2, Math.round(L / step)), R = [Q[0]]; let i = 1, acc = 0; for (let k = 1; k < n; k++) { const t = L * k / n; for (;;) { const l = Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2]); if (acc + l >= t || i === Q.length - 1) { const u = l ? clamp((t - acc) / l, 0, 1) : 0; R.push([0, 1, 2].map((c) => Q[i - 1][c] + (Q[i][c] - Q[i - 1][c]) * u)); break; } acc += l; i++; } } R.push(Q[Q.length - 1]); Q = R; };
    // 매끈하게 펴되 처음 자리에서 LEASH보다 멀리 끌려가지 않는다 (움푹한 막다른 벽을 돌아 나오던 길이 허공을 건너 맞붙지 않게)
    const relax = (n) => { const Z0 = Q.map((q) => q.slice()); for (let r = 0; r < n; r++) { const O = Q.map((q) => q.slice()); for (let i = a; i < Q.length - b; i++) { for (let c = 0; c < 3; c++) Q[i][c] = O[i][c] * 0.5 + (O[i - 1][c] + O[i + 1][c]) * 0.25; const h = Z0[i], d = Math.hypot(Q[i][0] - h[0], Q[i][1] - h[1], Q[i][2] - h[2]); if (d > LEASH) for (let c = 0; c < 3; c++) Q[i][c] = h[c] + (Q[i][c] - h[c]) * LEASH / d; if (r % 3 === 2 || r === n - 1) settle(Q[i], 2); } } };
    const pin = (l, step) => Math.max(1, l > 0 ? Math.round(l / step) + 1 : 0); let a = pin(la, 0.16), b = pin(lb, 0.16); even(0.16); relax(24);
    // 꺾이며 굽이친다
    const L0 = len(); let s = 0; const M = Q.map((q) => q.slice()); for (let i = 1; i < Q.length - 1; i++) { s += Math.hypot(M[i][0] - M[i - 1][0], M[i][1] - M[i - 1][1], M[i][2] - M[i - 1][2]); const g = grad(...M[i]), T = [0, 1, 2].map((c) => M[i + 1][c] - M[i - 1][c]), l = Math.hypot(...T) || 1, B = [g[1] * T[2] - g[2] * T[1], g[2] * T[0] - g[0] * T[2], g[0] * T[1] - g[1] * T[0]].map((v) => v / l), k = ((zig(s * 0.8, sd) - 0.5) * 0.30 + (zig(s * 2.1, sd + 9) - 0.5) * 0.16) * st(0.25, 1.1, s) * st(0.25, 1.1, L0 - s); for (let c = 0; c < 3; c++) Q[i][c] += B[c] * k; settle(Q[i], 3); }
    relax(1); even(STEP); a = pin(la, STEP); b = pin(lb, STEP); for (let i = a; i < Q.length - b; i++) settle(Q[i], 2); return [Q, a, b];
  };
  const paths = [];
  const lay = (type, Q, la, lb, from0, to, width, sd) => {
    let a0, b0; [Q, a0, b0] = comb(Q, la, lb, sd); const p = [], n = [], W = []; let s = 0; const S = [0]; for (let i = 1; i < Q.length; i++) S.push(s += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2]));
    Q.forEach((q, i) => { const g = grad(...q); p.push(...q); n.push(-g[0], -g[1], -g[2]); W.push(width(S[i], s)); });
    // 겉에서 뜬 데서는 띠가 잠깐 잘록해져 끊기고, 모서리를 급히 돌 때는 가늘어진다 (겉에 번져 보이지 않게. 현실의 광맥도 잘록해졌다 다시 부푼다)
    const m = Q.length, sick = Q.map((q, i) => { if (i < Math.max(3, a0) || i > m - 1 - Math.max(3, b0)) return 1; const A = Q[i - 1], B = Q[i + 1], u = [0, 1, 2].map((c) => q[c] - A[c]), v = [0, 1, 2].map((c) => B[c] - q[c]), a = Math.hypot(...u), b = Math.hypot(...v); return Math.abs(F(...q)) > 0.08 || a > 0.26 || b > 0.26 ? 0 : u[0] * v[0] + u[1] * v[1] + u[2] * v[2] < 0.1 * a * b ? 0.5 : 1; });
    const k0 = from0 != null ? Math.max(5, a0 + 1) : 1, k1 = to != null ? m - 1 - Math.max(5, b0 + 1) : m - 2; sick.forEach((c, i) => { if (c < 1) for (let k = Math.max(k0, i - 4); k <= Math.min(k1, i + 4); k++) W[k] = Math.min(W[k], width(S[k], s) * (c + (1 - c) * st(1, 4.5, Math.abs(k - i)))); });
    const path = { type, from: from0, to, len: s, p, n, w: W }; paths.push(path); tag(p, 1.7); return path;
  };
  // 두께: 가늘어졌다 부풀었다 한다
  const body = (thin, sd) => (s, L) => thin * (0.72 + 0.62 * wave(s * 1.3, sd + 3) + 1.1 * Math.max(0, wave(s * 0.45, sd + 5) - 0.72) / 0.28 * st(0.4, 1.2, s) * st(0.4, 1.2, L - s));

  /** 자리의 띠가 벽으로 나서는 머리 점들 (면과 벽이 겹치는 데서 시작해 벽면을 따라 조금). 벽이 막장 면의 둘레보다 앞에 서 있으면(뾰족한 모서리에 붙은 자리) 그 벽 겉을 따라 놓는다. size = 머리의 길이 */
  const nose = (q, e) => {
    const E = q.ends[e], d0 = deep(q, e, PORT + 0.02); if (d0 === null) return false; const d9 = deep(q, e, 0.90) ?? d0, lip = (al) => 0.16 + (d9 + 0.045 - 0.16) * st(0, 0.18, al - FACE.w * PS / 2);      // lip = 막장 면의 둘레가 굽어 간 깊이 (scene.js makeNode)
    const H = [at(q, e, PORT + 0.02, -d0)]; let last = d0;
    for (const al of [PORT - 0.06, PORT - 0.14]) { const t = deep(q, e, al); if (t !== null && t < lip(al) + 0.02 && Math.abs(t - last) < 0.26) last = t; H.unshift(at(q, e, al, -last)); }
    for (const al of [PORT + 0.10, PORT + 0.18]) { const d1 = deep(q, e, al); if (d1 === null || Math.abs(d1 - d0) > 0.12) break; H.push(at(q, e, al, -d1)); }
    E.head = H; E.out = H[H.length - 1]; E.size = 0; for (let k = 1; k < H.length; k++) E.size += gap(H[k - 1], H[k]); return true;
  };
  // 끝마다 나설 수 있나: 다른 자리의 막장에 덮인 끝은 그냥 자리 안에서 잦아든다
  for (const q of spots) for (const e of [0, 1]) { const E = q.ends[e], p = at(q, e, PORT + 0.06); if (spots.some((o) => o !== q && inSpot(o, p[0], p[1], p[2], -0.04))) { E.on = false; continue; } if (!nose(q, e)) { E.on = false; continue; } const [v, d] = near(E.out); if (v < 0 || d > 0.95) E.on = false; else E.v = v; }
  const kinds = [...new Set(spots.map((q) => q.type))].map((t) => [t, spots.filter((q) => q.type === t)]).sort((a, b) => a[1].length - b[1].length);
  const head = (q, e) => q.ends[e].head.map((p) => p.slice()), hl = (q, e) => q.ends[e].size;
  /** 자리에서 나선 점 바로 곁의 칸은 건너뛴다 (나섰다가 되돌아 꺾이지 않게) */
  const clear = (Q, a, b) => { while (a && Q.length > 1 && gap(Q[0], a) < 0.44 && join(a, Q[1])) Q.shift(); while (b && Q.length > 1 && gap(Q[Q.length - 1], b) < 0.44 && join(Q[Q.length - 2], b)) Q.pop(); return Q; };
  /** 자리에서 나선 띠가 곧장 위아래로 꺾이지 않게 벽을 따라 어깨 점을 하나 둔다. 옆에 벽이 없으면(모서리에 붙은 자리) 면의 띠가 미리 그쪽으로 휘어 나온다. b = 다음에 갈 점 */
  const ease = (q, e, b) => { const s = e ? 1 : -1, E = q.ends[e], a = E.out, u = [q.tx * s, 0, q.tz * s], d = [0, 1, 2].map((c) => b[c] - a[c]), l = Math.hypot(...d) || 1; if ((d[0] * u[0] + d[2] * u[2]) / l > 0.6) return []; for (const r of [0.27, 0.16]) { const m = settle([0, 1, 2].map((c) => a[c] + u[c] * r + d[c] / l * r * 0.5), 6); if (Math.abs(F(...m)) < 0.05 && (m[0] - a[0]) * u[0] + (m[2] - a[2]) * u[2] > r * 0.6 && join(a, m) && join(m, b)) return [m]; } if (!E.used && Math.abs(d[1]) > l * 0.5) { const y = E.y; E.y = clamp(y + clamp(d[1], -0.14, 0.14), 0.42, 1.08); if (!nose(q, e) || !join(E.out, b)) { E.y = y; nose(q, e); } } return []; };
  kinds.forEach(([type, L], ti) => {
    // 가까운 자리부터 하나씩 잇는다 (이미 놓인 띠에서 갈라져 나와도 된다)
    const inn = [L[0]], rest = L.slice(1), roots = []; let turn = 0;
    // 이미 붙어 있는 자리(막장이 겹친다)는 띠 없이 한 무리다
    const pull = () => { for (let k = 0; k < rest.length; k++) if (inn.some((q) => Math.hypot(q.x - rest[k].x, q.z - rest[k].z) < 1.45 && q.dx === rest[k].dx && q.dz === rest[k].dz)) { inn.push(...rest.splice(k, 1)); k = -1; } };
    pull();
    while (rest.length) {
      const seeds = [], who = new Map(), goal = new Map();
      for (const q of inn) for (const e of [0, 1]) if (q.ends[e].on) { const v = q.ends[e].v, c = q.ends[e].used ? 1.6 : 0; seeds.push([v, c]); if (!who.has(v) || c < who.get(v)[2]) who.set(v, [q, e, c]); }
      for (const r of roots) { const c = 1.1; seeds.push([r.v, c]); if (!who.has(r.v) || c < who.get(r.v)[2]) who.set(r.v, [null, r, c]); }
      for (const q of rest) for (const e of [0, 1]) if (q.ends[e].on) goal.set(q.ends[e].v, [q, 0, e]);
      const R = walk(seeds, goal); if (!R) { inn.push(rest.shift()); pull(); continue; }
      const [q, e] = who.get(R[0]), [t, , te] = goal.get(R[R.length - 1]), way = clear(R.map(cell), q && q.ends[e].out, t.ends[te].out), s0 = q ? ease(q, e, way[0]) : [], s1 = ease(t, te, way[way.length - 1]), mid = round([q ? q.ends[e].out : e.p, ...s0, ...way, ...s1, t.ends[te].out]).slice(1, -1), sd = hash(seed, ti, turn++), Q = q ? [...head(q, e), ...mid, ...head(t, te).reverse()] : [e.p.slice(), ...mid, ...head(t, te).reverse()];
      const w0 = q ? q.ends[e].w : e.w, thin = t.thin, B = body(thin, sd); if (q) q.ends[e].used = true; t.ends[te].used = true;
      const path = lay(type, Q, q ? hl(q, e) : 0, hl(t, te), q ? q.id : null, t.id, (s, l) => { const r = l - s, a = 1 - st(0.05, 0.7, s), b = 1 - st(0.05, 0.7, r), k = (B(s, l) * (1 - a) + w0 * a) * (1 - b) + t.ends[te].w * b; return Math.max(k, q && s < 0.06 ? q.ends[e].wide(PORT - 0.14 + s) : 0, r < 0.06 ? t.ends[te].wide(PORT - 0.14 + r) : 0); }, sd);
      for (let i = 9; i < path.w.length - 9; i += 4) { const p = path.p.slice(i * 3, i * 3 + 3), [v, d] = near(p, 1); if (v >= 0 && d < 0.5) roots.push({ v, p, w: path.w[i] }); }
      inn.push(...rest.splice(rest.indexOf(t), 1)); pull();
    }
    // 이어지지 않은 끝은 벽을 따라 가늘게 잦아든다
    L.forEach((q, qi) => { for (const e of [0, 1]) if (q.ends[e].on && !q.ends[e].used) {
      const sd = hash(seed, ti, qi, e, 77), r = rng(sd), L0 = (L.length > 1 ? 0.7 : 1.3) + r() * 1.3, s = e ? 1 : -1, Q = head(q, e); let p = Q[Q.length - 1].slice(), T = [q.tx * s, 0, q.tz * s], l = 0;
      while (l < L0) { const g = grad(...p), y = p[1], k = T[0] * g[0] + T[1] * g[1] + T[2] * g[2]; T = T.map((v, c) => v - g[c] * k); T[1] += (0.85 - y) * 0.10 + (wave(l * 1.5, sd) - 0.5) * 0.5; const m = Math.hypot(...T) || 1; T = T.map((v) => v / m); const o = p.map((v, c) => v + T[c] * 0.14); settle(o, 3); if (o[1] <= LOW || spots.some((b) => b !== q && inSpot(b, o[0], o[1], o[2], 0.06)) || F(...o) > 0.12) break; p = o; l += 0.14; Q.push(p.slice()); }
      const B = body(q.thin, sd), E = q.ends[e]; lay(type, Q, hl(q, e), 0, q.id, null, (d, len) => { const a = 1 - st(0.05, 0.5, d); return Math.max((B(d, len) * (1 - a) + E.w * a) * (1 - st(0.25 * len, len, d) * 0.96), d < 0.06 ? E.wide(PORT - 0.14 + d) : 0); }, sd);
    } });
  });
  return paths;
}

/**
 * 길을 굴 그물에 옮겨 적는다: 띠 가까운 세모만 떼어, 점마다 [띠에서 옆으로 떨어진 거리, 띠를 따라간 거리, 반폭, 옆쪽이 아래를 보는 정도]를 둘까지(갈라지고 만나는 자리) 적는다. 길이는 막장 면의 m
 * P·N = 점·겉이 보는 쪽(빈 곳), I = 세모. 돌려주는 것: { rest 남은 세모, bands: [{ type, over 다른 광석의 띠 위에 덧그리는 것인가(같은 세모가 아래 띠에도 들어 있다), id 원래 점 번호, a 첫째 띠, b 둘째 띠, k 두 띠의 잔잔함(1 = 자리와 만나는 데: 막장 면의 띠와 맞물리게 곁가지·출렁임이 없다), index }] }
 */
export function seamSkin({ P, N, I }, paths, reach = 0.27) {
  const nv = P.length / 3, R = 0.62, S = 0.4, far = (v, q, i) => N[v * 3] * q.n[i * 3] + N[v * 3 + 1] * q.n[i * 3 + 1] + N[v * 3 + 2] * q.n[i * 3 + 2] < -0.2;
  // 점을 칸에 담아 둔다
  let gx = 0, gy = 0, gz = 0; for (let v = 0; v < nv; v++) { gx = Math.max(gx, P[v * 3]); gy = Math.max(gy, P[v * 3 + 1]); gz = Math.max(gz, P[v * 3 + 2]); }
  const O = -1, nx = Math.ceil((gx - O) / S) + 1, ny = Math.ceil((gy - O) / S) + 1, nz = Math.ceil((gz - O) / S) + 1, key = (x, y, z) => (Math.floor((z - O) / S) * nx + Math.floor((x - O) / S)) * ny + Math.floor((y - O) / S), head = new Uint32Array(nx * ny * nz + 1), K = new Uint32Array(nv), list = new Uint32Array(nv);
  for (let v = 0; v < nv; v++) head[(K[v] = key(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])) + 1]++; for (let i = 1; i < head.length; i++) head[i] += head[i - 1]; { const put = head.slice(); for (let v = 0; v < nv; v++) list[put[K[v]]++] = v; }
  // 점마다 띠에서 잰 것들을 줄로 잇는다: HD[점] → 줄 번호(1부터) → NX. 줄 하나 = 띠 번호 RQ와 여섯 값 RV [옆 거리, 따라간 거리, 반폭, 아래쪽, 도막, 잔잔함]
  const near = new Uint8Array(nv), HD = new Int32Array(nv), NX = [0], RQ = [0], RV = [0, 0, 0, 0, 0, 0], BD = new Float32Array(nv).fill(1e9), BI = new Int32Array(nv), rec = (v, qi) => { let r = HD[v]; while (r && RQ[r] !== qi) r = NX[r]; return r; };
  paths.forEach((q, qi) => {
    const n = q.w.length, S0 = new Float32Array(n), hit = []; for (let i = 1; i < n; i++) { const x = q.p[i * 3] - q.p[i * 3 - 3], y = q.p[i * 3 + 1] - q.p[i * 3 - 2], z = q.p[i * 3 + 2] - q.p[i * 3 - 1]; S0[i] = S0[i - 1] + Math.sqrt(x * x + y * y + z * z); }
    const L = S0[n - 1] / PS, calm = (s) => Math.max(q.from != null ? clamp((1.35 - s) / 0.75, 0, 1) : 0, q.to != null ? clamp((1.35 - (L - s)) / 0.75, 0, 1) : 0), a0 = (x) => Math.max(0, Math.floor((x - R - O) / S)), a1 = (x, m) => Math.min(m - 1, Math.floor((x + R - O) / S));
    for (let i = 0; i < n; i++) {
      const x = q.p[i * 3], y = q.p[i * 3 + 1], z = q.p[i * 3 + 2], b0 = a0(y), b1 = a1(y, ny); if (b1 < b0) continue;
      for (let c = a0(z), c1 = a1(z, nz); c <= c1; c++) for (let a = a0(x), e1 = a1(x, nx); a <= e1; a++) {
        const k = (c * nx + a) * ny; for (let u = head[k + b0], u1 = head[k + b1 + 1]; u < u1; u++) { const v = list[u], dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d > R * R || d >= BD[v] || far(v, q, i)) continue; if (BD[v] > 1e8) hit.push(v); BD[v] = d; BI[v] = i; }
      }
    }
    for (const v of hit) {
      // 이웃한 두 도막 가운데 가까운 쪽에 발을 내린다
      const i = BI[v], Nx = N[v * 3], Ny = N[v * 3 + 1], Nz = N[v * 3 + 2]; BD[v] = 1e9; let be = 1e9, d1 = 0, s1 = 0, w1 = 0, g1 = 0, j1 = -1;
      for (let j = i - 1; j <= i; j++) {
        if (j < 0 || j + 1 >= n) continue; const ax = q.p[j * 3], ay = q.p[j * 3 + 1], az = q.p[j * 3 + 2], tx = q.p[j * 3 + 3] - ax, ty = q.p[j * 3 + 4] - ay, tz = q.p[j * 3 + 5] - az, l2 = tx * tx + ty * ty + tz * tz || 1e-9, l = Math.sqrt(l2);
        const u0 = ((P[v * 3] - ax) * tx + (P[v * 3 + 1] - ay) * ty + (P[v * 3 + 2] - az) * tz) / l2, u = clamp(u0, 0, 1), over = (j ? 0 : Math.max(0, -u0)) + (j + 2 < n ? 0 : Math.max(0, u0 - 1)), rx = P[v * 3] - ax - tx * u, ry = P[v * 3 + 1] - ay - ty * u, rz = P[v * 3 + 2] - az - tz * u, e = rx * rx + ry * ry + rz * rz; if (e >= be) continue;
        const m = rx * Nx + ry * Ny + rz * Nz, sx = rx - Nx * m, sy = ry - Ny * m, sz = rz - Nz * m, bx = (Ny * tz - Nz * ty) / l, by = (Nz * tx - Nx * tz) / l, bz = (Nx * ty - Ny * tx) / l;
        be = e; d1 = Math.sqrt(sx * sx + sy * sy + sz * sz) * (sx * bx + sy * by + sz * bz < 0 ? -1 : 1) / PS; s1 = (S0[j] + l * u) / PS; w1 = (q.w[j] + (q.w[j + 1] - q.w[j]) * u - over * l * 1.6) / PS; g1 = -by; j1 = j;      // 끝 너머(over)에서는 반폭을 음수로 내려 둥글게 맺는다
      }
      if (j1 < 0) continue; RQ.push(qi); RV.push(d1, s1, w1, g1, j1, calm(s1)); NX.push(HD[v]); HD[v] = RQ.length - 1; if ((Math.abs(d1) - w1) * PS < reach) near[v] = 1;
    }
  });
  // 세 점의 옆 거리 부호가 갈리는데 그 사이에 띠가 없는 세모 (띠 끝 너머·날카롭게 꺾인 바깥): 부호를 하나로 맞춰 헛줄이 서지 않게 한다
  const stray = (qi, T, rr) => {
    const q = paths[qi], n = q.w.length; for (let e = 0; e < 3; e++) {
      const u = T[e], v = T[(e + 1) % 3], A = rr[e] * 6, B = rr[(e + 1) % 3] * 6; if (RV[A] * RV[B] >= 0) continue; const t = RV[A] / (RV[A] - RV[B]), x = P[u * 3] + (P[v * 3] - P[u * 3]) * t, y = P[u * 3 + 1] + (P[v * 3 + 1] - P[u * 3 + 1]) * t, z = P[u * 3 + 2] + (P[v * 3 + 2] - P[u * 3 + 2]) * t; let m = 9;
      for (const j0 of [RV[A + 4], RV[B + 4]]) for (let j = Math.max(0, j0 - 2); j <= Math.min(n - 2, j0 + 2); j++) { const ax = q.p[j * 3], ay = q.p[j * 3 + 1], az = q.p[j * 3 + 2], tx = q.p[j * 3 + 3] - ax, ty = q.p[j * 3 + 4] - ay, tz = q.p[j * 3 + 5] - az, w = clamp(((x - ax) * tx + (y - ay) * ty + (z - az) * tz) / (tx * tx + ty * ty + tz * tz || 1e-9), 0, 1), dx = x - ax - tx * w, dy = y - ay - ty * w, dz = z - az - tz * w; m = Math.min(m, dx * dx + dy * dy + dz * dz); }
      if (m > 0.0049) return 1;
    }
    return 0;
  };
  // 세모마다 광석별로 가까운 띠 둘까지. 다른 광석의 띠가 엇갈리는 데서는 먼저 놓인(드문) 광석이 위(over)에 온다: 늦게 생긴 광맥이 옛 광맥을 자르고 지나간 모습
  const rest = [], out = new Map(), put = (L, r, flat) => { if (r < 0) { L.push(9, 0, 0, 0); return; } const f = flat && RV[r * 6] < 0 ? -1 : 1; L.push(RV[r * 6] * f, RV[r * 6 + 1], RV[r * 6 + 2], RV[r * 6 + 3] * f); }, T = [0, 0, 0], ra = [0, 0, 0], rb = [0, 0, 0], KA = [], KB = [], DA = [], DB = [];
  for (let t = 0; t < I.length; t += 3) {
    const t0 = T[0] = I[t], t1 = T[1] = I[t + 1], t2 = T[2] = I[t + 2]; let m = 0, low = 0;
    if (near[t0] || near[t1] || near[t2]) for (let r0 = HD[t0]; r0; r0 = NX[r0]) {
      const qi = RQ[r0], r1 = rec(t1, qi), r2 = rec(t2, qi); if (!r1 || !r2) continue; const d = Math.min(Math.abs(RV[r0 * 6]) - RV[r0 * 6 + 2], Math.abs(RV[r1 * 6]) - RV[r1 * 6 + 2], Math.abs(RV[r2 * 6]) - RV[r2 * 6 + 2]); if (d * PS > reach) continue;
      let k = 0; while (k < m && paths[KA[k]].type !== paths[qi].type) k++; if (k === m) { KA[m] = qi; DA[m] = d; KB[m] = -1; DB[m++] = 1e9; } else if (d < DA[k] || (d === DA[k] && qi < KA[k])) { KB[k] = KA[k]; DB[k] = DA[k]; KA[k] = qi; DA[k] = d; } else if (d < DB[k] || (d === DB[k] && qi < KB[k])) { KB[k] = qi; DB[k] = d; }
    }
    if (!m) { rest.push(t0, t1, t2); continue; } for (let k = 1; k < m; k++) if (KA[k] > KA[low]) low = k;
    for (let k = 0; k < m; k++) {
      let a = KA[k], b = KB[k]; if (b >= 0 && b < a) [a, b] = [b, a]; for (let e = 0; e < 3; e++) { ra[e] = rec(T[e], a); rb[e] = b < 0 ? -1 : rec(T[e], b); }
      const type = paths[a].type, over = k !== low, name = over ? type + '^' : type; let G = out.get(name); if (!G) out.set(name, G = { type, over, id: [], a: [], b: [], k: [], index: [], map: new Map() }); const fa = stray(a, T, ra), fb = b < 0 ? 0 : stray(b, T, rb);
      for (let e = 0; e < 3; e++) { const v = T[e], u = ((v * 64 + a) * 64 + b + 1) * 4 + fa * 2 + fb; let i = G.map.get(u); if (i === undefined) { G.map.set(u, i = G.id.length); G.id.push(v); put(G.a, ra[e], fa); put(G.b, rb[e], fb); G.k.push(RV[ra[e] * 6 + 5], rb[e] < 0 ? 0 : RV[rb[e] * 6 + 5]); } G.index.push(i); }
    }
  }
  return { rest, bands: [...out.values()].map(({ map, ...g }) => (void map, g)) };
}
