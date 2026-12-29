// lode.mjs — 채광 시험판(dig.html)의 규칙 (순수). 이야기의 광산(sim.mjs·frag.mjs)과 따로 두고, 저장하지 않는다
// 바위 한 면은 켜마다 모난 칸으로 나뉜 돌이다. 이웃한 칸 사이와 칸 밑에 금이 자라고, 금과 트인 옆면으로 둘러싸인 덩어리가 한 몸으로 떨어진다.
// · 약하게 치면 좁게, 세게 치면 넓고 깊게 갈라진다. 맞는 자리는 놓을 때 보인 그 자리다 (숨은 오차 없음)
// · 광맥은 막장을 만들 때 깊이까지 다 정해진다. 그리는 쪽도 같은 지도(map)를 읽으니, 새 단면에 보이는 띠가 곧 그 자리에 든 양이다
// · 석영은 빈 틈 안에 서 있다. 구멍이 먼저 뚫려 결정이 보인 다음에야 연장이 결정에 닿는다
import { rng, hash } from './world.mjs';

export const W = 2.4, H = 1.5;      // 캘 수 있는 면 (m). x는 오른쪽, y는 아래쪽, z는 바위 속으로
// 켜마다 칸 크기와 윗면 깊이(m): 겉은 얇고 잘게, 들어갈수록 두껍고 크게
export const G = [0.066, 0.076, 0.086, 0.096, 0.106, 0.114, 0.120, 0.126, 0.130];
export const Z = [0, 0.028, 0.060, 0.096, 0.138, 0.186, 0.240, 0.298, 0.358, 0.420];
export const N = G.length, DM = Z[N];

/** 손: 다른 것은 떨림과 빠르기뿐이다. 바위를 깨는 힘은 같다 (숙련이 바위를 대신 읽어 주지도 않는다) */
export const HANDS = {
  novice: { name: '초보', fill: 1.75, cool: 0.80, sway: 0.068, tap: 0.52 },
  master: { name: '숙련자', fill: 1.35, cool: 0.62, sway: 0.013, tap: 0.38 },
};
/** 곡괭이 한 번: 힘 p(0~1) → 갈라지는 반지름 R·깊이 D(m), 가운데 세기 E, 덩어리를 뜯어내는 힘 F */
export const PICK = { p0: 0.08, least: 0.30, R0: 0.040, R1: 0.128, Rq: 1.35, D0: 0.024, D1: 0.130, Dq: 1.2, E0: 0.45, E1: 3.2, Eq: 2, F1: 30, Fq: 2 };
export const blow = (p) => ({ R: PICK.R0 + PICK.R1 * p ** PICK.Rq, D: PICK.D0 + PICK.D1 * p ** PICK.Dq, E: PICK.E0 + PICK.E1 * p ** PICK.Eq, F: PICK.F1 * p ** PICK.Fq });
/** 정 한 번: 겨눈 칸만 조금씩 */
export const CHISEL = { R: 0.046, D: 0.034, E: 0.95, F: 0.7 };
const IN = 1.9, OUT = 0.8, FREE = 1.6;      // 덩어리 안·사이의 붙은 힘, 트인 옆면이 뜯어내는 힘을 키우는 정도
const DENS = { rock: 2650, min: 4200, quartz: 2650 }, FILL = 0.42, CU = 0.345;      // 부피에서 광물이 차지하는 몫(가장 진한 데), 황동석 속 구리의 몫

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ih = (a, b, c, d) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647 + d * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const keyOf = (k, i, j) => k * 1000000 + (i + 100) * 1000 + (j + 100);
const pair = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
/** 부드러운 값 잡음 (-1~1) */
function noise(seed) {
  const r = rng(seed), n = 32, v = Float32Array.from({ length: n * n }, () => r() * 2 - 1), at = (x, y) => v[(y & 31) * n + (x & 31)], f = (t) => t * t * (3 - 2 * t);
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = f(x - i), w = f(y - j), a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; };
}

// ---- 한 막장 ----
const MEMO = new WeakMap();      // 씨앗에서 다시 셈할 수 있는 것(광맥 지도·칸 모양)은 상태에 넣지 않는다
let lastL = null, lastM = null;
const memo = (L) => { if (L === lastL) return lastM; let m = MEMO.get(L); if (!m) { m = { cells: new Map(), hollow: new Map(), seeds: seedsOf(L.seed) }; MEMO.set(L, m); Object.assign(m, L.kind === 'quartz' ? quartzVein(L.seed) : copperVein(L.seed)); m.joints = joints(L.seed, L.kind); } lastL = L; return (lastM = m); };
/** 새 막장. kind: 'copper' | 'quartz' */
export function newFace(kind, seed) {
  const L = { kind, seed: seed >>> 0, gone: {}, cr: {}, bed: {}, n: 0, heap: { kg: 0, min: 0, cu: 0, cells: 0 }, crystals: [] };
  if (kind === 'quartz') L.crystals = memo(L).set.map((c) => ({ ...c, crack: 0, base: Array(8).fill(0), st: 0 }));      // st: 0 틈 안에 · 1 온전히 떼어 냄 · 2 깨짐
  return L;
}

// ---- 광맥 지도 ---- 칸마다 [띠 가운데 y, 반폭, 가운데 낀 빈 바위의 반폭, 광물이 배인 정도]. 옆 1.25cm, 깊이 1.2cm
export const NX = 193, NZ = 36;
function bake(f) { const a = new Float32Array(NX * NZ * 4); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) a.set(f((i / (NX - 1)) * W, (j / (NZ - 1)) * DM), (j * NX + i) * 4); return a; }
const mv = [0, 0, 0, 0];
function mapAt(map, x, z) {
  const fx = clamp(x / W) * (NX - 1), fz = clamp(z / DM) * (NZ - 1), i = Math.min(NX - 2, Math.floor(fx)), j = Math.min(NZ - 2, Math.floor(fz)), u = fx - i, w = fz - j, o = (j * NX + i) * 4;
  for (let q = 0; q < 4; q++) mv[q] = (map[o + q] * (1 - u) + map[o + 4 + q] * u) * (1 - w) + (map[o + NX * 4 + q] * (1 - u) + map[o + NX * 4 + 4 + q] * u) * w; return mv;
}
// 구리 띠: 조금 기울어 가로지르고, 깊이마다 부풀고 잘록해지고, 빈 바위를 끼고 갈라졌다 합쳐지고, 어긋난 자리에서 끊겨 위나 아래에서 이어진다
function copperVein(seed) {
  for (let t = 0; ; t++) {
    const r = rng(hash(seed, 41, t)), n = [0, 1, 2, 3, 4].map((q) => noise(hash(seed, 60 + q, t))), y0 = H * (0.40 + r() * 0.16), slope = (r() < 0.5 ? -1 : 1) * (0.05 + r() * 0.14), dip = (r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.45);
    const fault = { x: W * (0.28 + r() * 0.44), az: (r() - 0.5) * 0.7, ay: (r() - 0.5) * 0.7, y: y0, off: (r() < 0.5 ? -1 : 1) * (0.075 + r() * 0.045) };
    const map = bake((x, z) => {
      const c = y0 + slope * (x - W / 2) + dip * z + 0.045 * n[0](x * 1.9, z * 3) + 0.016 * n[1](x * 5, z * 7), s = 0.5 + 0.5 * n[2](x * 2.1, z * 6.2 + 0.3), q = 0.5 + 0.5 * n[3](x * 2.7 + 3, z * 7 + 9);
      const h = (0.012 + 0.058 * ss(0.30, 0.90, s)) * ss(0.13, 0.24, s), g = h > 0.018 ? 0.044 * ss(0.62, 0.92, 0.5 + 0.5 * n[4](x * 2.4 + 7, z * 5 + 2)) : 0;
      return [c, h, g, clamp(0.22 + 0.78 * ss(0.15, 0.85, q * 0.65 + s * 0.35))];
    });
    if (t > 60 || goodCopper(map, fault)) return { map, fault };
  }
}
// 겉에서도 띠가 보이고, 속에 더 굵은 데가 있고, 면 밖으로 달아나지 않는 것만 쓴다
function goodCopper(map, f) {
  let seen = 0, swell = 0, sum = 0; const n = 48;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n * W, h0 = mapAt(map, x, 0)[1]; if (h0 > 0.008) seen++; let top = 0;
    for (let z = 0.02; z < 0.36; z += 0.02) { const m = mapAt(map, x, z), c = m[0] + (x > f.x ? f.off : 0); if (c < 0.24 || c > H - 0.24) return false; if (z > 0.09) top = Math.max(top, m[1]); sum += m[1] * m[3]; } if (top > h0 + 0.026) swell++;
  }
  sum /= n * 17; return seen > n * 0.52 && seen < n * 0.92 && swell > n * 0.16 && sum > 0.014 && sum < 0.030;
}
// 석영 띠와 빈 틈: 희끄무레한 띠가 굵어지는 데에 틈이 있다. 덮은 바위가 10cm 남짓. 결정은 틈의 뒷벽에 뿌리를 대고 빈 데로 자랐다
function quartzVein(seed) {
  const r = rng(hash(seed, 43)), n = [0, 1, 2].map((q) => noise(hash(seed, 80 + q))), slope = (r() < 0.5 ? -1 : 1) * (0.06 + r() * 0.16), dip = (r() - 0.5) * 0.3, c = 0.120 + r() * 0.015;
  const Q = { x: W * (0.30 + r() * 0.40), y: H * (0.42 + r() * 0.12), z: 0.112 + r() * 0.018 + c, a: 0.29 + r() * 0.07, b: 0.142 + r() * 0.026, c, tilt: slope };
  const map = bake((x, z) => { const u = (x - Q.x) / (Q.a * 1.25), k = Math.exp(-u * u); return [Q.y + slope * (x - Q.x) + dip * (z - Q.z) * (1 - k) + 0.030 * (1 - k) * n[0](x * 2.2, z * 3), (0.007 + 0.010 * (0.5 + 0.5 * n[1](x * 3, z * 5)) + 0.034 * k) * (0.35 + 0.65 * ss(-0.75, -0.35, n[2](x * 2.5, z * 3) + k * 2)), 0, 1]; });
  return { map, fault: null, cleft: Q, set: grow(Q, rng(hash(seed, 44))) };
}
const rimOf = (Q, x, y) => 1 - ((x - Q.x) / Q.a) ** 2 - ((y - Q.y - Q.tilt * (x - Q.x)) / Q.b) ** 2;      // 1 한가운데 ~ 0 가장자리
const halfOf = (Q, x, y) => { const u = rimOf(Q, x, y); return u <= 0.004 ? 0 : Q.c * u ** 0.36; };
function grow(Q, r) {
  const out = [];
  for (let t = 0; t < 900 && out.length < 12; t++) {
    const big = out.length < 4, th = r() * 6.2832, q = Math.sqrt(r()) * (big ? 0.74 : 0.90), sx = Math.cos(th) * q, sy = Math.sin(th) * q, x = Q.x + Q.a * sx, y = Q.y + Q.tilt * Q.a * sx + Q.b * sy, z = Q.z + halfOf(Q, x, y);
    // 뿌리는 벽에, 끝은 틈 가운데와 앞쪽으로. 저마다 다르게 기운다
    let ax = [-sx * 0.9 + (r() - 0.5) * 1.7, -sy * 0.5 + (r() - 0.5) * 0.9, -0.42 - r() * 0.45]; const l = Math.hypot(...ax); ax = ax.map((v) => v / l);
    let room = 0; while (room < 0.3) { const e = room + 0.012, px = x + ax[0] * e, py = y + ax[1] * e, h = halfOf(Q, px, py); if (Math.abs(z + ax[2] * e - Q.z) > h && e > 0.02) break; room += 0.006; }
    const len = Math.min(room * 0.86, big ? 0.125 + r() * 0.075 : 0.040 + r() * 0.055), rad = clamp(len * (0.120 + r() * 0.05), 0.007, 0.030); if (len < (big ? 0.11 : 0.035)) continue;
    // 서로 뚫고 지나가지 않게: 축 위의 점끼리 거리를 잰다
    const pt = (c, u) => [c.x + c.ax * c.len * u, c.y + c.ay * c.len * u, c.z + c.az * c.len * u], c = { x, y, z, ax: ax[0], ay: ax[1], az: ax[2], r: rad, len };
    if (out.some((o) => { for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const u = pt(c, a / 4), v = pt(o, b / 4); if (Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < (o.r + rad) * 1.08 + 0.004) return true; } return false; })) continue;
    c.kg = 2.598 * rad * rad * len * 0.82 * DENS.quartz; out.push(c);
  }
  return out;
}
/** 그리는 쪽이 셰이더에 넘길 것 */
export const veinOf = (L) => { const m = memo(L); return { map: m.map, fault: m.fault, cleft: m.cleft || null }; };
/** 띠 안이면 양수: 가장자리까지 거리(m). lodeface.js의 셰이더와 같은 식이다 (한쪽을 고치면 다른 쪽도 고친다) */
export function bandAt(L, x, y, z) {
  const M = memo(L), f = M.fault, m = mapAt(M.map, x, z), c = m[0] + (f && x - f.x - f.az * z - f.ay * (y - f.y) > 0 ? f.off : 0), u = Math.abs(y - c);
  return m[1] < 0.002 ? -1 : Math.min(m[1] + m[2] - u, m[2] > 0.002 ? u - m[2] : 1);
}
/** 그 점의 광물 몫 (부피, 0~1) */
export const richAt = (L, x, y, z) => { const d = bandAt(L, x, y, z); return d < -0.004 ? 0 : clamp((d + 0.004) / 0.008) * mapAt(memo(L).map, x, z)[3]; };
/** (x, y)에서 틈이 시작되고 끝나는 깊이. 틈이 없으면 null */
export function cleftAt(L, x, y) { const Q = memo(L).cleft, h = Q ? halfOf(Q, x, y) : 0; return h > 0.02 ? [Q.z - h, Q.z + h] : null; }

// ---- 칸 ----
export const seedAt = (s, k, i, j) => [(i + 0.15 + 0.7 * ih(s, k, i, j)) * G[k], (j + 0.15 + 0.7 * ih(s + 7, k, j, i)) * G[k]];
// 칸의 씨앗 자리는 막장마다 한 번 적어 둔다: 화소마다 찾는 셈이라 해시를 다시 돌리지 않는다. 면 밖 60cm까지
function seedsOf(s) { return G.map((g, k) => { const lo = -Math.ceil(0.6 / g) - 1, nx = Math.ceil((W + 0.6) / g) + 2 - lo, ny = Math.ceil((H + 0.6) / g) + 2 - lo, a = new Float64Array(nx * ny * 2); for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o += 2) a.set(seedAt(s, k, i + lo, j + lo), o); return { lo, nx, ny, a }; }); }
const near = { i: 0, j: 0, i2: 0, j2: 0, e: 0, k: 0 };
/** (x, y)가 든 k켜의 칸과 가장 가까운 이웃, 그 경계까지 거리 e(m). 돌려주는 것은 함께 쓰는 하나다 */
export function cellAt(L, x, y, k) {
  const S = memo(L).seeds[k], a = S.a, nx = S.nx, g = G[k], ci = clamp(Math.floor(x / g) - S.lo, 1, nx - 2), cj = clamp(Math.floor(y / g) - S.lo, 1, S.ny - 2); let d1 = 1e9, d2 = 1e9, o1 = 0, o2 = 0;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { const o = (j * nx + i) * 2, u = a[o] - x, v = a[o + 1] - y, d = u * u + v * v; if (d < d1) { d2 = d1; o2 = o1; d1 = d; o1 = o; } else if (d < d2) { d2 = d; o2 = o; } }
  const p = o1 >> 1, q = o2 >> 1, u = a[o2] - a[o1], v = a[o2 + 1] - a[o1 + 1]; near.k = k; near.i = p % nx + S.lo; near.j = Math.floor(p / nx) + S.lo; near.i2 = q % nx + S.lo; near.j2 = Math.floor(q / nx) + S.lo; near.e = (d2 - d1) / (2 * Math.sqrt(u * u + v * v) || 1); return near;
}
/** 칸 하나: 모난 꼴 poly(볼록), 변마다의 이웃 nb, 넓이, 무게와 광물 */
export function cellOf(L, k, i, j) {
  const M = memo(L), key = keyOf(k, i, j); let c = M.cells.get(key); if (c) return c;
  const g = G[k], s = L.seed, [sx, sy] = seedAt(s, k, i, j); let P = [[sx - 2 * g, sy - 2 * g], [sx + 2 * g, sy - 2 * g], [sx + 2 * g, sy + 2 * g], [sx - 2 * g, sy + 2 * g]], T = [null, null, null, null];
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    if (!di && !dj) continue; const [nx, ny] = seedAt(s, k, i + di, j + dj), mx = (sx + nx) / 2, my = (sy + ny) / 2, vx = nx - sx, vy = ny - sy, side = (p) => (p[0] - mx) * vx + (p[1] - my) * vy, A = [], B = [], n = P.length;
    for (let a = 0; a < n; a++) { const p = P[a], q = P[(a + 1) % n], u = side(p), w = side(q), cut = () => { const t = u / (u - w); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }; if (u <= 0) { A.push(p); B.push(T[a]); if (w > 0) { A.push(cut()); B.push([i + di, j + dj]); } } else if (w <= 0) { A.push(cut()); B.push(T[a]); } }
    P = A; T = B;
  }
  let ar = 0, cx = 0, cy = 0; const n = P.length; for (let a = 0; a < n; a++) { const p = P[a], q = P[(a + 1) % n], w = p[0] * q[1] - q[0] * p[1]; ar += w; cx += (p[0] + q[0]) * w; cy += (p[1] + q[1]) * w; }
  c = { k, i, j, key, x: cx / (3 * ar), y: cy / (3 * ar), poly: P, area: Math.abs(ar) / 2, t: Z[k + 1] - Z[k], inn: sx >= 0 && sx <= W && sy >= 0 && sy <= H, tough: 0.82 + 0.36 * ih(s + 31, k, i, j) };
  M.cells.set(key, c); weigh(L, c);
  c.nb = P.map((a, q) => { const b = P[(q + 1) % n], o = T[q]; return { i: o[0], j: o[1], key: keyOf(k, o[0], o[1]), a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; }); return c;
}
const within = (P, x, y) => { let s = 0; for (let a = 0; a < P.length; a++) { const p = P[a], q = P[(a + 1) % P.length], c = (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); if (Math.abs(c) < 1e-12) continue; if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } return true; };
// 무게와 광물: 칸 부피를 잘게 나눠 광맥 지도를 더한다. 어떻게 쳤는지는 끼어들지 않는다
function weigh(L, c) {
  const P = c.poly, x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])), nx = 9, ny = 9, nz = 3; let n = 0, solid = 0, rich = 0, foot = 0, foots = 0; const copper = L.kind === 'copper';
  for (let a = 0; a < ny; a++) for (let b = 0; b < nx; b++) { const x = x0 + (x1 - x0) * (b + 0.5) / nx, y = y0 + (y1 - y0) * (a + 0.5) / ny; if (!within(P, x, y)) continue; const v = cleftAt(L, x, y); foots++; if (!v || Z[c.k + 1] < v[0] || Z[c.k + 1] > v[1]) foot++; for (let q = 0; q < nz; q++) { const z = Z[c.k] + c.t * (q + 0.5) / nz; n++; if (v && z > v[0] && z < v[1]) continue; solid++; rich += richAt(L, x, y, z); } }
  const V = c.area * c.t, f = n ? rich / n : 0, q = n ? solid / n : 1; c.solid = q; c.foot = foots ? foot / foots : 1; c.rich = f; c.min = copper ? V * f * FILL * DENS.min : V * f * DENS.quartz; c.kg = copper ? V * ((1 - f * FILL) * DENS.rock) + c.min : V * q * DENS.rock;
}
/** 떨어져 나갔나 (틈 속의 빈 칸은 처음부터 없는 것) */
export function isGone(L, k, i, j, key = keyOf(k, i, j)) {
  if (L.gone[key]) return true; if (L.kind !== 'quartz') return false;
  const h = memo(L).hollow; let v = h.get(key); if (v === undefined) h.set(key, v = cellOf(L, k, i, j).solid < 0.12); return v;
}
/** (x, y)에서 드러난 켜. from부터 센다 */
export function layerAt(L, x, y, from = 0) { let k = from; while (k < N) { const c = cellAt(L, x, y, k); if (!isGone(L, k, c.i, c.j)) break; k++; } return k; }
/** 드러난 칸: layerAt이 멈춘 그 자리의 칸을 그대로 준다 (.k = 켜, 다 뚫렸으면 N) */
export function topAt(L, x, y, from = 0) { const k = layerAt(L, x, y, from); if (from >= N) cellAt(L, x, y, N - 1); near.k = k; return near; }
/** 틈이 트였나: 바위가 남은 데까지의 깊이가 틈 안이면 그 자리는 빈 구멍이다 */
export function openAt(L, x, y, k = layerAt(L, x, y)) { const v = cleftAt(L, x, y); return !!v && Z[k] >= v[0] - 0.004 && Z[k] < v[1] + 0.012; }
/** 그리는 쪽이 구멍의 테두리를 매끈하게 자를 값: 0이면 테두리, 안쪽이 양수. 켜 k의 윗면이 틈과 만나는 자리까지의 여유다 */
export function holeAt(L, x, y, k) { const Q = memo(L).cleft; if (!Q || k >= N) return -1; const h = Math.max(Q.z - Z[k] - 0.004, Z[k] - Q.z - 0.012, 0.02) / Q.c; return rimOf(Q, x, y) - Math.max(0.004, h ** (1 / 0.36)); }
/** 드러난 겉까지의 깊이(m) */
export function depthAt(L, x, y) { const k = layerAt(L, x, y); return openAt(L, x, y, k) ? Math.max(Z[k], cleftAt(L, x, y)[1]) : Z[k]; }

// ---- 절리 ---- 바위에 처음부터 난 금 몇 줄. 군데군데 붙어 있어, 그 이음매를 치면 덩어리가 크게 떨어진다
function joints(seed, kind) {
  const r = rng(hash(seed, 47)), n = noise(hash(seed, 48)), P = [];
  for (const [a, da, tilt] of kind === 'quartz' ? [[1.75, 0.3, 0.5], [0.2, 0.5, 0.4]] : [[1.50, 0.35, 0.3], [0.15, 0.6, 0.5], [2.3, 0.5, 0.6]]) { const q = a + (r() - 0.5) * da, x = W * (0.2 + r() * 0.6), y = H * (0.25 + r() * 0.5); P.push({ nx: Math.cos(q), ny: Math.sin(q), nz: (r() - 0.5) * tilt, c: x * Math.cos(q) + y * Math.sin(q), o: r() * 20 }); }
  return { P, at: (a, b) => { let v = 0; const z = (Z[a.k] + Z[a.k + 1]) / 2; for (const p of P) { const w = 0.030 * n(a.x * 3 + p.o, a.y * 3 + p.o), s = p.nx * a.x + p.ny * a.y + p.nz * z - p.c + w, t = p.nx * b.x + p.ny * b.y + p.nz * z - p.c + w; if (s * t < 0) { const u = n((a.x + b.x) * 1.4 + p.o, (a.y + b.y) * 1.4 - p.o); if (u > -0.30) v = Math.max(v, clamp(0.55 + u * 0.6) * (1 - z * 0.9)); } } return v; } };
}
/** 두 칸 사이 금(0 성함 ~ 1 갈라짐) */
export function crackOf(L, a, e) { const v = L.cr[pair(a.key, e.key)]; if (e.c0 === undefined) e.c0 = memo(L).joints.at(a, cellOf(L, a.k, e.i, e.j)); return v === undefined ? e.c0 : v; }
// 결: 칸 몇 개가 한 덩어리로 뭉쳐 있다. 덩어리 안은 단단히 붙어 있고 덩어리 사이가 먼저 갈라져, 돌이 한 몸으로 떨어진다
function lumpOf(L, c) {
  if (c.lump !== undefined) return c.lump; const g = G[c.k] * 2.15, s = L.seed + 97, ci = Math.floor(c.x / g), cj = Math.floor(c.y / g); let d1 = 1e9, id = 0;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { const d = ((i + 0.1 + 0.8 * ih(s, c.k, i, j)) * g - c.x) ** 2 + ((j + 0.1 + 0.8 * ih(s + 7, c.k, j, i)) * g - c.y) ** 2 - (g * 0.32 * ih(s + 13, c.k, i, j)) ** 2; if (d < d1) { d1 = d; id = (i + 50) * 1000 + j + 50; } } return (c.lump = id);
}
// 남은 힘: 옆으로는 맞닿은 넓이만큼, 밑으로는 밑넓이만큼. 광맥과 바위가 만나는 데는 잘 벌어진다
function holdSide(L, a, e) { if (e.s === undefined) { const b = cellOf(L, a.k, e.i, e.j); e.s = Math.max(0.06, (e.len / 0.050) * (a.t / 0.036)) * (a.tough + b.tough) / 2 * (Math.abs(a.rich - b.rich) > 0.18 ? 0.72 : 1) * (lumpOf(L, a) === lumpOf(L, b) ? IN : OUT); } return e.s; }
const holdBed = (a) => a.area / 0.0062 * 0.55 * a.tough * (0.12 + 0.88 * a.foot);

/** 얼마나 들떴나 (0 성함 ~ 1 곧 떨어짐): 붙어 있던 힘 가운데 끊어진 몫. 들뜬 돌은 틈이 벌어져 보인다 */
export function slackOf(L, c) { let s = holdBed(c), left = s * (1 - (L.bed[c.key] || 0)); for (const e of c.nb) { const h = holdSide(L, c, e); s += h; if (!isGone(L, c.k, e.i, e.j, e.key)) left += h * (1 - crackOf(L, c, e)); } return 1 - left / s; }

/** 위를 덮은 것이 없나 (0~1). 덮인 칸은 다 갈라져도 떨어지지 못한다 */
function bare(L, c) { if (!c.k) return 1; let n = 0; const P = c.poly; for (const p of P) if (layerAt(L, c.x + (p[0] - c.x) * 0.62, c.y + (p[1] - c.y) * 0.62) >= c.k) n++; if (layerAt(L, c.x, c.y) >= c.k) n += 2; return n / (P.length + 2); }
// 둘레의 남은 칸들: (x, y)에서 r 안, 깊이 z0~z1
function around(L, x, y, r, z0, z1) {
  const out = []; for (let k = 0; k < N; k++) { if (Z[k] > z1 || Z[k + 1] < z0) continue; const g = G[k]; for (let j = Math.floor((y - r) / g) - 1; j <= Math.floor((y + r) / g) + 1; j++) for (let i = Math.floor((x - r) / g) - 1; i <= Math.floor((x + r) / g) + 1; i++) { if (isGone(L, k, i, j)) continue; const c = cellOf(L, k, i, j); if (c.inn && Math.hypot(c.x - x, c.y - y) < r + g * 0.6) out.push(c); } } return out;
}
const segDist = (a, b, x, y) => { const vx = b[0] - a[0], vy = b[1] - a[1], t = clamp(((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)); return Math.hypot(a[0] + vx * t - x, a[1] + vy * t - y); };
/** 미리 셈해 둔다 (치켜드는 동안): 처음 치는 자리에서 화면이 멈칫하지 않게 */
export function warm(L, x, y, r = 0.2) { const d = Z[layerAt(L, x, y)]; for (const c of around(L, x, y, r, d - 0.06, d + 0.12)) for (const e of c.nb) { crackOf(L, c, e); holdSide(L, c, e); } }

// ---- 한 번 치기 ----
/** b = blow(힘) 또는 CHISEL. 갈라지고 떨어진 것을 돌려준다: chunks = 한 몸으로 떨어진 덩어리들 */
export function crackRock(L, x, y, b) {
  const k0 = layerAt(L, x, y), hole = openAt(L, x, y, k0), d0 = Z[Math.min(k0, N)], set = around(L, x, y, b.R + 0.02, d0 - b.D * 1.4, d0 + b.D * 1.25), seen = new Set(), fell = new Set(), chunks = []; let grew = 0, E = b.E * (hole ? 0.55 : 1);
  const cr = (a, e) => (isGone(L, a.k, e.i, e.j, e.key) ? 1 : crackOf(L, a, e)), fall = (r) => Math.max(0, 1 - r), wz = (z) => (z < d0 ? (d0 - z) * 0.75 : z - d0) / b.D;
  // 1) 금: 가운데일수록 많이. 맞은 칸은 바스러지고, 둘레는 덩어리 사이의 결을 따라 갈라진다. 끝이 이미 갈라졌거나 트인 데로 먼저 이어진다 (연결부가 먼저 끊긴다)
  const hit = k0 < N ? keyOf(k0, (cellAt(L, x, y, k0), near.i), near.j) : -1, Rc = 0.55 * b.R, at = set.findIndex((c) => c.key === hit); if (at > 0) set.unshift(set.splice(at, 1)[0]);      // 맞은 칸부터
  for (const a of set) {
    const zm = wz((Z[a.k] + Z[a.k + 1]) / 2), n = a.nb.length;
    // 맞은 칸은 가까운 금이 벌어진 만큼 힘이 남은 변과 밑으로 옮겨 간다: 정으로 한자리만 두드려도 끝내 떨어진다
    let pass = 0; if (a.key === hit) { let t = 0, d = 0; for (const e of a.nb) { const h = holdSide(L, a, e); t += h; d += h * cr(a, e); } pass = 0.35 * d / t; }
    for (let q = 0; q < n; q++) {
      const e = a.nb[q], bk = pair(a.key, e.key); if (seen.has(bk) || isGone(L, a.k, e.i, e.j, e.key)) continue; seen.add(bk); const sd = segDist(e.a, e.b, x, y); let w = Math.max(pass, fall((sd / b.R) ** 2 + zm * zm)); if (w <= 0) continue; if (a.key !== hit && e.key !== hit && lumpOf(L, a) === lumpOf(L, cellOf(L, a.k, e.i, e.j))) w *= Math.max(0.12, 1 - sd / Rc);
      const open = cr(a, a.nb[(q + 1) % n]) + cr(a, a.nb[(q + n - 1) % n]), v0 = crackOf(L, a, e), v = Math.min(1, v0 + E * w * (1 + 0.32 * open) / Math.max(0.30, holdSide(L, a, e))); if (v > v0 + 0.004) { L.cr[bk] = v; grew += v - v0; }
    }
    const w = Math.max(pass, fall((Math.hypot(a.x - x, a.y - y) / (b.R * 1.05)) ** 2 + wz(Z[a.k + 1]) ** 2 * 0.8)); if (w > 0) { let free = 0, all = 0; for (const e of a.nb) { all += e.len; if (isGone(L, a.k, e.i, e.j, e.key)) free += e.len; } L.bed[a.key] = Math.min(1, (L.bed[a.key] || 0) + E * w * (0.85 + 0.75 * free / all) / Math.max(0.25, holdBed(a))); }
  }
  // 2) 떨어지기: 다 갈라진 칸은 낱개로 (바로 맞은 칸은 윗돌에 반쯤 덮였어도), 결로 뭉친 덩어리는 아직 붙어 있는 데의 힘이 치는 힘보다 약하면 통째로 (트인 옆면과 금이 많을수록 잘 떨어진다)
  const left = (a, own) => { let s = holdBed(a) * (1 - (L.bed[a.key] || 0)); for (const e of a.nb) if (!own.has(e.key) && !isGone(L, a.k, e.i, e.j, e.key)) s += holdSide(L, a, e) * (1 - crackOf(L, a, e)); return s; };
  const drop = (cells, whole) => { for (const c of cells) { L.gone[c.key] = 1; fell.add(c); delete L.bed[c.key]; for (const e of c.nb) delete L.cr[pair(c.key, e.key)]; } chunks.push({ cells, whole }); };
  const block = (c0) => { const own = new Set([c0.key]), list = [c0], id = lumpOf(L, c0); for (let q = 0; q < list.length; q++) for (const e of list[q].nb) { if (own.has(e.key) || isGone(L, c0.k, e.i, e.j, e.key) || crackOf(L, list[q], e) >= 0.85) continue; const c = cellOf(L, c0.k, e.i, e.j); if (!c.inn || lumpOf(L, c) !== id) continue; own.add(e.key); list.push(c); } return { own, list }; };
  let F = b.F;
  for (let pass = 0; pass < 4; pass++) {
    let any = false; const live = set.filter((c) => !L.gone[c.key]).sort((a, c) => Math.hypot(a.x - x, a.y - y) + Z[a.k] - Math.hypot(c.x - x, c.y - y) - Z[c.k]), tried = new Set();
    for (const c of live) {
      if (L.gone[c.key] || tried.has(c.key)) continue; const own = new Set([c.key]); if (left(c, own) < 0.05 && (c.key === hit || bare(L, c) >= 0.5)) { drop([c], false); any = true; continue; }
      const u = Math.max(0, Math.hypot(c.x - x, c.y - y) - G[c.k] * 0.4) / b.R, f = F * Math.max(0, 1 - u * u * 0.8) * (Z[c.k] > d0 + 0.001 ? 0.6 : 1); if (f <= 0.1 || bare(L, c) < 0.5) continue;
      const B = block(c); for (const q of B.list) tried.add(q.key); let s = 0, all = 0, free = 0; for (const q of B.list) { s += left(q, B.own); for (const e of q.nb) if (!B.own.has(e.key)) { all += e.len; if (isGone(L, q.k, e.i, e.j, e.key)) free += e.len; } }
      // 트인 옆면이 있으면 그쪽으로 지렛대가 먹는다
      if (s < f * (1 + FREE * free / all) && B.list.every((q) => bare(L, q) >= 0.4)) { drop(B.list, true); F -= s * 0.6; any = true; }
    }
    // 3) 받치던 것이 빠진 윗돌도 함께 떨어진다
    for (const c of [...fell]) { if (!c.k) continue; for (const u of around(L, c.x, c.y, G[c.k] * 0.6, Z[c.k - 1], Z[c.k] - 0.001)) { if (u.k !== c.k - 1) continue; let n = 0; const P = u.poly; for (const p of P) { const q = cellAt(L, u.x + (p[0] - u.x) * 0.7, u.y + (p[1] - u.y) * 0.7, c.k); if (!isGone(L, c.k, q.i, q.j)) n++; } if (n / P.length < 0.45) { drop([u], false); any = true; } } }
    if (!any) break;
  }
  for (const h of chunks) { h.kg = h.min = h.x = h.y = 0; for (const c of h.cells) { h.kg += c.kg; h.min += c.min; h.x += c.x * c.area; h.y += c.y * c.area; } const A = h.cells.reduce((s, c) => s + c.area, 0); h.x /= A; h.y /= A; h.r = Math.sqrt(A / Math.PI); L.heap.kg += h.kg; L.heap.min += h.min; L.heap.cu += L.kind === 'copper' ? h.min * CU : 0; L.heap.cells += h.cells.length; }
  chunks.sort((a, c) => c.kg - a.kg); L.n++;
  // 친 자리가 얼마나 들떴나 (소리로 알린다). 틈 앞의 얇은 바위도 속이 빈 소리가 난다
  const c = k0 < N && cellOf(L, k0, (cellAt(L, x, y, k0), near.i), near.j); let loose = 1; if (c && !L.gone[c.key] && c.nb) { let s = 0, t = 0; for (const e of c.nb) { const h = holdSide(L, c, e); t += h; s += h * cr(c, e); } loose = s / t; const v = cleftAt(L, x, y); if (v && v[0] > d0) loose = Math.max(loose, 1 - (v[0] - d0) / 0.09); }
  return { x, y, d: d0, hole, chunks, grew, loose: clamp(loose), rich: k0 < N ? richAt(L, x, y, d0 + 0.004) : 0, kg: chunks.reduce((s, h) => s + h.kg, 0), min: chunks.reduce((s, h) => s + h.min, 0) };
}

// ---- 결정 ----
/** 결정이 구멍으로 보이나: 밑동·가운데·끝 가운데 하나라도 트인 자리에 있다 */
export const seenCrystal = (L, c) => [0, 0.5, 1].some((u) => openAt(L, c.x + c.ax * c.len * u, c.y + c.ay * c.len * u));
const axisAt = (c, x, y) => { const vx = c.ax * c.len, vy = c.ay * c.len, q = vx * vx + vy * vy, u = q < 1e-6 ? 0 : clamp(((x - c.x) * vx + (y - c.y) * vy) / q); return { u, d: Math.hypot(c.x + vx * u - x, c.y + vy * u - y) }; };
function hurt(L, i, v, ev) { const c = L.crystals[i]; c.crack = Math.min(1, c.crack + v); if (c.crack >= 0.999) { c.st = 2; L.heap.shard = (L.heap.shard || 0) + c.kg; ev.push({ i, type: 'broke' }); } else ev.push({ i, type: 'crack' }); }
/** 곡괭이 한 번. 놓을 때 보인 자리 (x, y)에 그대로 맞는다 */
export function strike(L, x, y, p) {
  x = clamp(x, 0.02, W - 0.02); y = clamp(y, 0.02, H - 0.02); const b = blow(p), seen = L.crystals.map((c) => c.st === 0 && seenCrystal(L, c)), r = crackRock(L, x, y, b), ev = [];
  // 치기 전에 보이던 결정만 다친다. 바위를 치면 울림으로, 구멍 안을 치면 바로
  L.crystals.forEach((c, i) => { if (!seen[i]) return; const R = b.R * 0.9, q = axisAt(c, x, y).d / R; if (q < 1) hurt(L, i, b.E * (1 - q * q) * (r.hole ? 1.35 : 0.3), ev); });
  loosen(L, r, ev, p > 0.5 ? seen : null); return { ...r, tool: 'pick', power: p, R: b.R, crystals: ev };
}
// 결정이 붙은 바위가 통째로 떨어지면 결정도 함께 떨어진다. 세게 쳐서 떨궜으면 금이 가되, 보이지 않던 것은 다치지 않는다 (숨은 벌이 없다)
function footGone(L, c) { let k = 0; while (k < N - 1 && Z[k + 1] <= c.z + 0.004) k++; for (; k < N; k++) { const q = cellAt(L, c.x, c.y, k); if (cellOf(L, k, q.i, q.j).solid >= 0.12) return !!L.gone[keyOf(k, q.i, q.j)]; } return false; }
function loosen(L, r, ev, seen) { if (r.chunks.length) L.crystals.forEach((c, i) => { if (c.st || !footGone(L, c)) return; if (seen && seen[i]) hurt(L, i, 0.6, ev); if (!c.st) take(L, i, ev); }); }
function take(L, i, ev) { const c = L.crystals[i]; c.no = L.crystals.filter((q) => q.st === 1).length; c.st = 1; ev.push({ i, type: 'free' }); }      // no = 뗀 차례 (깔개에 놓는 자리)
/** 정 한 번: 결정 밑동 둘레를 두드리면 붙은 자리가 조금씩 떨어지고, 몸통을 두드리면 금이 간다. 바위에 대면 겨눈 칸만 조금씩 깬다 */
export function tap(L, x, y) {
  x = clamp(x, 0.02, W - 0.02); y = clamp(y, 0.02, H - 0.02); const ev = []; let best = -1, bd = 1;
  L.crystals.forEach((c, i) => { if (c.st || !seenCrystal(L, c)) return; const a = axisAt(c, x, y), foot = Math.hypot(c.x - x, c.y - y), d = Math.min(foot - c.r, a.d - c.r); if (d < 0.034 && d < bd) { bd = d; best = i; } });
  if (best >= 0 && openAt(L, x, y)) {
    const c = L.crystals[best], a = axisAt(c, x, y), body = a.d < c.r * 0.9 && Math.hypot(c.x - x, c.y - y) > c.r * 1.5 && a.u > 0.34;
    if (body) hurt(L, best, 0.34, ev);
    else { const s = ((Math.atan2(y - c.y, x - c.x) / 6.2832 + 1) * 8) % 8, k = 0.62 * (0.030 / (0.018 + c.r)); for (let q = 0; q < 8; q++) { let d = Math.abs(q + 0.5 - s); d = Math.min(d, 8 - d); c.base[q] = Math.min(1, c.base[q] + k * Math.max(0, 1 - d / 2.6)); } ev.push({ i: best, type: 'loose' }); if (looseOf(c) > 0.84) take(L, best, ev); }
    L.n++; return { x, y, d: c.z, hole: true, tool: 'chisel', power: 0.3, R: CHISEL.R, chunks: [], grew: 0, loose: looseOf(c), rich: 0, kg: 0, min: 0, crystals: ev };
  }
  const r = crackRock(L, x, y, CHISEL); loosen(L, r, ev, null); return { ...r, tool: 'chisel', power: 0.3, R: CHISEL.R, crystals: ev };
}
/** 결정 밑동이 떨어진 정도 (0~1): 돌아가며 고르게 두드려야 다 떨어진다 */
export const looseOf = (c) => c.base.reduce((s, v) => s + v, 0) / 8;

// ---- 손 ----
/** 누르고 있은 초 → 힘 */
export const powerAt = (hand, secs) => Math.min(1, PICK.p0 + Math.max(0, secs) / hand.fill);
/** 힘을 실은 만큼 겨눈 자리가 천천히 흔들린다 (m). 보이는 그대로라 되돌려 겨눌 수 있다. over = 다 들고 버틴 초 */
export function wobble(hand, p, t, over = 0) {
  const a = 0.0012 + hand.sway * clamp((p - 0.20) / 0.80) ** 1.7 * (1 + 0.45 * clamp((over - 0.8) / 2));
  return [a * (0.72 * Math.sin(t * 3.7) + 0.40 * Math.sin(t * 5.9 + 1.3)), a * (0.72 * Math.sin(t * 3.1 + 0.8) + 0.40 * Math.sin(t * 6.7 + 2.1))];
}
/** 쌓인 것: 들여다볼 때만 알려 준다 */
export function heapOf(L) { const h = L.heap, whole = L.crystals.filter((c) => c.st === 1); return { kg: h.kg, min: h.min, cu: h.cu, share: h.kg ? h.cu / h.kg : 0, whole, shard: h.shard || 0 }; }
