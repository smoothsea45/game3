// lode.mjs — 채광 시험판(dig.html)의 규칙 (순수). 이야기의 광산(sim.mjs·frag.mjs)과 따로 두고, 저장하지 않는다
// 바위는 켜와 절리를 따라 모난 덩어리(칸)로 나뉜 돌이다. 맞닿은 면마다 금이 자라고, 금과 트인 면으로 둘러싸인 덩어리가 한 몸으로 떨어진다.
// · 자연의 돌은 평균하면 네모난 덩어리로 깨지고 두께가 길이의 절반쯤이다. 벽과 나란한 얇은 판으로 벗겨지지 않게 켜가 벽 속으로 기운다
// · 약하게 치면 좁게, 세게 치면 넓고 깊게 갈라진다. 힘을 실을수록 겨눔 원이 커지고, 그 원 안 어딘가에 맞는다 (가운데일수록 잦다). 초보는 원이 크고 느리고, 숙련자는 작고 빠르다
// · 광맥은 막장을 만들 때 깊이까지 다 정해진다. 그리는 쪽도 같은 지도(map)를 읽으니, 새 단면에 보이는 띠가 곧 그 자리에 든 양이다
// · 석영은 빈 틈 안에 서 있다. 구멍이 먼저 뚫려 결정이 보인 다음에야 연장이 결정에 닿는다. 정은 결정을 깨지 않고, 곡괭이는 깬다
import { rng, hash } from './world.mjs';

export const W = 2.4, H = 1.5;      // 캘 수 있는 면 (m). x는 오른쪽, y는 아래쪽, z는 바위 속으로
export const DM = 0.42;      // 캘 수 있는 깊이

/** 손: 초보와 숙련자는 크게 다르다 (사용자 결정: "초보자랑 숙련자 차이가 많이 났으면 좋겠어"). fill 끝까지 치켜드는 초 · cool 내려치고 다시 내려칠 때까지의 초 · r0·r1 겨눔 원의 반지름 (갓 들었을 때, 끝까지 실었을 때, m) · hard 같은 힘으로 바위를 깨는 정도 · tap 정을 두드리는 사이의 초. 바위를 대신 읽어 주지는 않는다 */
export const HANDS = {
  novice: { name: '초보', fill: 2.0, cool: 0.95, r0: 0.034, r1: 0.160, hard: 0.9, tap: 0.62 },
  master: { name: '숙련자', fill: 0.85, cool: 0.45, r0: 0.016, r1: 0.036, hard: 1.4, tap: 0.30 },
};
/** 곡괭이 한 번: 힘 p(0~1)와 손의 세기 k → 갈라지는 반지름 R·깊이 D(m), 가운데 세기 E, 덩어리를 뜯어내는 힘 F, 결정을 다치게 하는 정도 X */
export const PICK = { p0: 0.08, least: 0.30, R0: 0.054, R1: 0.078, Rq: 1.35, D0: 0.024, D1: 0.058, Dq: 1.2, E0: 1.35, E1: 2.4, Eq: 0.95, F1: 4.0, Fq: 1.25, X0: 0.6, X1: 1.6 };
export const blow = (p, k = 1) => ({ p, k, R: PICK.R0 + PICK.R1 * p ** PICK.Rq, D: PICK.D0 + PICK.D1 * p ** PICK.Dq, E: (PICK.E0 + PICK.E1 * p ** PICK.Eq) * k, F: PICK.F1 * p ** PICK.Fq * k, X: PICK.X0 + PICK.X1 * p ** 1.2 });
/** 정 한 번: 겨눈 칸만 조금씩 */
export const CHISEL = { R: 0.052, D: 0.045, E: 1.6, F: 1.3 };
/** 바위가 붙어 있는 힘: 뭉친 덩어리 안(in)과 덩어리 사이(out), 트인 면이 떼어 내는 힘을 키우는 정도(free) */
export const BOND = { in: 1.15, out: 0.74, free: 2.4 };
/** 세게 쳐도 한 번에 다 무너지지 않는다. once: 맞은 칸 말고는 한 번에 여기까지만 갈라진다 · most: 돌 하나를 뜯어내는 힘의 끝 (성한 돌은 먼저 벌어지고, 다음 타격에 무너진다) · kg: 돌이 하나 떨어질 때마다 제 무게만큼 힘이 빠진다 */
export const PULL = { once: 0.80, most: 3.2, kg: 0.5 };
/** 큰 바위: pitch 놓이는 간격(켜를 따라 옆 · 켜를 가로질러 · 속으로, m) · some 그 자리에 정말 있을 몫 · a 반지름 · size 크고 작은 정도 · hug 둘레의 이만큼도 안 닿은 덩이는 빼고, 이보다 많이 둘러싸인 덩이는 넣는다 · least 이보다 작아지면 큰 바위로 치지 않는다(kg) · chip 그 속의 돌이 따로 깨지는 정도(나머지 힘은 둘레로 간다) · grow 한 번에 둘레가 갈라지는 정도 · snap 둘레가 이만큼 끊기면 나머지도 마저 끊긴다 · cover 앞이 이보다 많이 덮였으면 나오지 못한다 · hard 통째로 떨구는 힘 */
export const MASS = { pitch: [0.365, 0.268, 0.20], some: 0.95, a: [0.205, 0.142, 0.128], size: [0.80, 1.08], hug: [0.22, 0.52], least: 10, chip: 0.30, grow: 0.52, by: 1.1, snap: 0.62, cover: 0.45, hard: 0.62 };
const DENS = { rock: 2650, min: 4200, quartz: 2650 }, FILL = 0.42, CU = 0.345;      // 부피에서 광물이 차지하는 몫(가장 진한 데), 황동석 속 구리의 몫

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ih = (a, b, c, d) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647 + d * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const pair = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
/** 부드러운 값 잡음 (-1~1) */
function noise(seed) {
  const r = rng(seed), n = 32, v = Float32Array.from({ length: n * n }, () => r() * 2 - 1), at = (x, y) => v[(y & 31) * n + (x & 31)], f = (t) => t * t * (3 - 2 * t);
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = f(x - i), w = f(y - j), a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; };
}

// ---- 한 막장 ----
const MEMO = new WeakMap();      // 씨앗에서 다시 셈할 수 있는 것(광맥 지도·칸 모양)은 상태에 넣지 않는다
let lastL = null, lastM = null;
const memo = (L) => { if (L === lastL) return lastM; let m = MEMO.get(L); if (!m) { m = { lumps: new Map(), cells: new Map(), hollow: new Map(), seats: new Map(), mass: new Map(), rocks: new Map(), holds: new Map(), c0: new Map(), seen: new Map(), seenN: -1, G: lattice(L.seed, L.kind), ...(L.kind === 'quartz' ? quartzVein(L.seed) : copperVein(L.seed)) }; m.joints = joints(L.seed, L.kind); MEMO.set(L, m); } lastL = L; return (lastM = m); };
/** 새 막장. kind: 'copper' | 'quartz' */
export function newFace(kind, seed) {
  const L = { kind, seed: seed >>> 0, gone: {}, cr: {}, n: 0, heap: { kg: 0, min: 0, cu: 0, cells: 0 }, crystals: [] };
  if (kind === 'quartz') L.crystals = memo(L).set.map((c) => ({ ...c, crack: 0, root: 0, st: 0 }));      // st: 0 틈 안에 · 1 온전히 떼어 냄 · 2 부러져 밑동만 벽에 남음 · 3 그 밑동까지 나옴. root 밑동이 떨어진 정도, crack 곡괭이에 간 금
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
// 석영 띠와 빈 틈: 희끄무레한 띠가 굵어지는 데에 틈이 있다. 덮은 바위가 10cm쯤. 결정은 틈의 뒷벽에 뿌리를 대고 빈 데로 자랐다
function quartzVein(seed) {
  const r = rng(hash(seed, 43)), n = [0, 1, 2].map((q) => noise(hash(seed, 80 + q))), slope = (r() < 0.5 ? -1 : 1) * (0.06 + r() * 0.16), dip = (r() - 0.5) * 0.3, c = 0.120 + r() * 0.015;
  const Q = { x: W * (0.30 + r() * 0.40), y: H * (0.42 + r() * 0.12), z: 0.094 + r() * 0.014 + c, a: 0.29 + r() * 0.07, b: 0.142 + r() * 0.026, c, tilt: slope };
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

// ---- 바위의 결과 칸 ---- 바위는 두 겹으로 나뉜다. 덩이 = 켜(층리)와 그것을 가로지르는 절리가 나눈, 면이 곧은 모난 덩어리. 칸 = 그 덩이가 다시 깨질 조각. 켜는 벽 속으로 들리며 기운다 (그려진 결과 같은 쪽)
// 칸은 볼록한 다면체다: 면 { nb 맞닿은 칸, P 꼭짓점, T 변마다 그 변을 나눠 쓰는 면의 nb, S 그 면과 얼마나 나란한가, a 넓이, n 바깥쪽, x·y·z 가운데 }. 칸 번호 = 덩이 번호 × 16 + 그 속의 차례
// g 덩이 크기(켜를 따라 옆으로 · 켜 두께 · 켜를 따라 속으로, m) · j 흐트러진 정도 · off 줄마다 어긋난 정도(옆, 속) · big 덩이마다 크고 작은 정도 · bit 칸 하나의 부피 · tilt·dip 켜가 옆과 속으로 기운 정도 · yaw 절리가 벽에서 돌아선 각 · bed·cross 켜를 따라 · 켜를 가로질러 붙은 힘
const GRAIN = {
  copper: { g: [0.132, 0.096, 0.112], j: [0.50, 0.34, 0.46], off: [0.40, 0.34], big: 0.055, bit: 225e-6, tilt: 0.06, dip: 0.62, yaw: 0.34, bed: 0.85, cross: 1.0 },      // 석회암: 두툼한 켜, 모난 덩어리
  quartz: { g: [0.142, 0.080, 0.118], j: [0.54, 0.34, 0.50], off: [0.44, 0.38], big: 0.048, bit: 205e-6, tilt: -0.36, dip: 0.60, yaw: 0.30, bed: 0.52, cross: 1.2 },      // 운모편암: 켜를 따라 잘 갈라진다
};
const KIDS = 16;
export const FRONT = -1;      // 풍화된 겉에 닿은 면
const PAD = 0.34, SKIN = 0.022, RIM = 0.06, BEND = 0.0062, BENDS = 0.055, NICK = 0.0032, NICKS = 0.020;
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function lattice(seed, kind) {
  const C = GRAIN[kind], r = rng(hash(seed, 45)), unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, v = unit([C.tilt + (r() - 0.5) * 0.14, 1, C.dip + (r() - 0.5) * 0.14]), yaw = (r() < 0.5 ? -1 : 1) * (C.yaw + (r() - 0.5) * 0.16), a = [Math.cos(yaw), 0, Math.sin(yaw)], d = dot3(a, v), u = unit(a.map((q, i) => q - d * v[i])), w = cross3(u, v), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const x of [-PAD, W + PAD]) for (const y of [-PAD, H + PAD]) for (const z of [-0.12, DM + 0.30]) [u, v, w].forEach((e, q) => { const t = dot3([x - W / 2, y - H / 2, z], e) / C.g[q]; lo[q] = Math.min(lo[q], t); hi[q] = Math.max(hi[q], t); });
  const at = lo.map((t) => Math.floor(t) - 4), n = hi.map((t, q) => Math.ceil(t) + 4 - at[q]), size = n[0] * n[1] * n[2], s = seed + 1009, wt = new Float32Array(size), ou = new Float32Array(n[1] * n[2]), ov = new Float32Array(n[1]), ow = new Float32Array(n[1]), nz = Float32Array.from({ length: 4096 * 3 }, () => r() * 2 - 1);
  // 켜마다 두께가 조금씩 다르고, 켜를 가로지르는 절리는 켜마다 어긋난다 (벽돌처럼)
  for (let j = 0; j < n[1]; j++) { ov[j] = 0.40 * (ih(s + 5, j + at[1], 1, 2) - 0.5); ow[j] = C.off[1] * ih(s + 9, j + at[1], 7, 3); for (let k = 0; k < n[2]; k++) ou[k * n[1] + j] = C.off[0] * ih(s + 3, j + at[1], k + at[2], 1); }
  return { C, g: C.g, u, v, w, at, n, s, ou, ov, ow, nz, wt, xyz: new Float64Array(size * 3), ok: new Int8Array(size) };
}
/** 덩이 하나의 씨앗과 크기 몫 wt. 겉보다 앞이거나 겉에 바싹 붙은 것은 없는 것으로 친다 (얇은 비늘이 생기지 않게) */
function site(G, o) {
  const was = G.ok[o]; if (was) return was > 0; const i = o % G.n[0], q = (o - i) / G.n[0], j = q % G.n[1], k = (q - j) / G.n[1], I = i + G.at[0], J = j + G.at[1], K = k + G.at[2], { u, v, w, C } = G;
  const U = (I + G.ou[q] + 0.5 + C.j[0] * (ih(G.s, I, J, K) - 0.5)) * C.g[0], V = (J + G.ov[j] + 0.5 + C.j[1] * (ih(G.s + 7, K, J, I) - 0.5)) * C.g[1], T = (K + G.ow[j] + 0.5 + C.j[2] * (ih(G.s + 13, J, I, K) - 0.5)) * C.g[2], z = U * u[2] + V * v[2] + T * w[2];
  G.xyz[o * 3] = W / 2 + U * u[0] + V * v[0] + T * w[0]; G.xyz[o * 3 + 1] = H / 2 + U * u[1] + V * v[1] + T * w[1]; G.xyz[o * 3 + 2] = z; G.wt[o] = C.big * C.big * ih(G.s + 23, J, K, I); G.ok[o] = z >= SKIN ? 1 : -1; return z >= SKIN;
}
/** (x, y, z)가 든 덩이 (굽이를 편 자리에서) */
function lumpIn(G, x, y, z) {
  const { u, v, w, g, at, n, xyz, wt } = G, px = x - W / 2, py = y - H / 2, a = (px * u[0] + py * u[1] + z * u[2]) / g[0], b = (px * v[0] + py * v[1] + z * v[2]) / g[1], c = (px * w[0] + py * w[1] + z * w[2]) / g[2], J0 = Math.floor(b) - at[1], far = z < 0.16 ? 1 : 0; let best = -1, bd = 1e9;
  for (let j = Math.max(0, J0 - 2); j <= Math.min(n[1] - 1, J0 + 2); j++) { const K0 = Math.floor(c - G.ow[j]) - at[2]; for (let k = Math.max(0, K0 - 1 - far); k <= Math.min(n[2] - 1, K0 + 1 + far); k++) { const q = k * n[1] + j, I0 = Math.floor(a - G.ou[q]) - at[0]; for (let i = Math.max(0, I0 - 1); i <= Math.min(n[0] - 1, I0 + 1); i++) { const o = q * n[0] + i; if (!site(G, o)) continue; const e = xyz[o * 3] - x, f = xyz[o * 3 + 1] - y, h = xyz[o * 3 + 2] - z, d = e * e + f * f + h * h - wt[o]; if (d < bd) { bd = d; best = o; } } } }
  return best;
}
/** (x, y, z)가 든 칸 */
function ownerAt(M, x, y, z) { const o = lumpIn(M.G, x, y, z); if (o < 0) return -1; const K = lumpAt(M, o).K; let best = 0, bd = 1e9; for (let i = 0; i < K.length; i++) { const p = K[i], d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; best = i; } } return o * KIDS + best; }
/** 세 방향으로 부드럽게 흔들리는 잡음 (저마다 -1~1). t = 16×16×16×3 표 */
export function noise3(t, a, b, c, out) {
  const i = Math.floor(a), j = Math.floor(b), k = Math.floor(c), f = (v) => v * v * (3 - 2 * v), u = f(a - i), v = f(b - j), w = f(c - k); out[0] = out[1] = out[2] = 0;
  for (let q = 0; q < 8; q++) { const m = (q & 1 ? u : 1 - u) * (q & 2 ? v : 1 - v) * (q & 4 ? w : 1 - w), o = ((((k + (q >> 2)) & 15) << 8) | (((j + ((q >> 1) & 1)) & 15) << 4) | ((i + (q & 1)) & 15)) * 3; out[0] += t[o] * m; out[1] += t[o + 1] * m; out[2] += t[o + 2] * m; }
  return out;
}
// 굽이: 모서리가 자로 그은 듯 곧지 않게 자리를 조금씩 민다 (크게 한 번, 잘게 한 번). 겉(z 0)은 겉에 남는다
const bd = [0, 0, 0], bn = [0, 0, 0];
const bendAt = (G, x, y, z) => { noise3(G.nz, x / BENDS + 64, y / BENDS + 64, z / BENDS + 64, bd); noise3(G.nz, x / NICKS + 160, y / NICKS + 160, z / NICKS + 160, bn); const k = clamp(z / 0.03); bd[0] = bd[0] * BEND + bn[0] * NICK; bd[1] = bd[1] * BEND + bn[1] * NICK; bd[2] = (bd[2] * BEND + bn[2] * NICK) * k; return bd; };
/** 칸의 꼭짓점이 실제로 보이는 자리 */
export function bent(L, p) { const d = bendAt(memo(L).G, p[0], p[1], p[2]); return [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; }
/** 거꾸로: 보이는 자리 → 굽이를 편 자리 (칸의 면이 평평한 데) */
export function unbent(L, x, y, z) { const G = memo(L).G; let b = bendAt(G, x, y, z); for (let i = 0; i < 3; i++) b = bendAt(G, x - b[0], y - b[1], z - b[2]); return [x - b[0], y - b[1], z - b[2]]; }
/** 보이는 자리 (x, y, z)가 든 칸 */
export function cellAt(L, x, y, z) { const p = unbent(L, x, y, z); return ownerAt(memo(L), p[0], p[1], p[2]); }
/** 볼록한 다면체를 평면 n·p ≤ d로 자른다. 새로 생긴 면의 이웃은 nb. 남는 것이 없으면 빈 배열 */
export function cut(F, nx, ny, nz, d, nb) {
  const out = [], seg = [], mid = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  for (const f of F) {
    const P = f.P, m = P.length, D = []; let a = 0, b = 0; for (let i = 0; i < m; i++) { const p = P[i]; let v = p[0] * nx + p[1] * ny + p[2] * nz - d; if (v < 1e-9 && v > -1e-9) v = 0; D.push(v); if (v > 0) a++; else if (v < 0) b++; } if (!a) { out.push(f); continue; } if (!b) continue;
    const Q = [], T = []; let o = null, e = null;
    for (let i = 0; i < m; i++) { const p = P[i], q = P[(i + 1) % m], u = D[i], w = D[(i + 1) % m]; if (u <= 0) { Q.push(p); if (w <= 0) T.push(f.T[i]); else if (u === 0) { o = p; T.push(nb); } else { o = mid(p, q, u / (u - w)); T.push(f.T[i]); Q.push(o); T.push(nb); } } else if (w < 0) { e = mid(p, q, u / (u - w)); Q.push(e); T.push(f.T[i]); } else if (w === 0) e = q; }
    if (Q.length > 2) out.push({ nb: f.nb, P: Q, T }); if (o && e) seg.push([e, o, f.nb]);
  }
  if (seg.length > 2) { const P = [], T = [], rest = seg.slice(1); let s = seg[0]; for (;;) { P.push(s[0]); T.push(s[2]); if (!rest.length) break; let bi = 0, bv = 1e9; rest.forEach((t, i) => { const v = (t[0][0] - s[1][0]) ** 2 + (t[0][1] - s[1][1]) ** 2 + (t[0][2] - s[1][2]) ** 2; if (v < bv) { bv = v; bi = i; } }); s = rest.splice(bi, 1)[0]; } out.push({ nb, P, T }); }
  return out;
}
/** 다면체의 부피와 무게 가운데. 면마다 넓이·바깥쪽·가운데를 적어 둔다 */
export function solidOf(F) {
  let vol = 0, x = 0, y = 0, z = 0; const o = F[0].P[0];
  for (const f of F) {
    const P = f.P, p = P[0]; let nx = 0, ny = 0, nz = 0, A = 0, cx = 0, cy = 0, cz = 0; const T = [];
    for (let i = 1; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], e = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], g = [b[0] - p[0], b[1] - p[1], b[2] - p[2]], n = cross3(e, g); nx += n[0]; ny += n[1]; nz += n[2]; T.push([n, a, b]); }
    const l = Math.hypot(nx, ny, nz) || 1e-12; f.n = [nx / l, ny / l, nz / l]; f.a = l / 2; for (const [n, a, b] of T) { const s = dot3(n, f.n) / 2; A += s; cx += s * (p[0] + a[0] + b[0]) / 3; cy += s * (p[1] + a[1] + b[1]) / 3; cz += s * (p[2] + a[2] + b[2]) / 3; } A = A || 1e-12; f.x = cx / A; f.y = cy / A; f.z = cz / A;
    const h = ((f.x - o[0]) * f.n[0] + (f.y - o[1]) * f.n[1] + (f.z - o[2]) * f.n[2]) * f.a / 3; vol += h; x += h * (0.75 * f.x + 0.25 * o[0]); y += h * (0.75 * f.y + 0.25 * o[1]); z += h * (0.75 * f.z + 0.25 * o[2]);
  }
  const v = vol || 1e-12; return { vol, x: x / v, y: y / v, z: z / v };
}
const BOX = [[0, 4, 7, 3], [1, 2, 6, 5], [0, 1, 5, 4], [3, 7, 6, 2], [0, 3, 2, 1], [4, 5, 6, 7]];
function box(x, y, z, r) { const V = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [x + ((q + 1) & 2 ? r : -r), y + (q & 2 ? r : -r), z + (q & 4 ? r : -r)]); return BOX.map((f) => ({ nb: -9, P: f.map((q) => V[q]), T: [-9, -9, -9, -9] })); }
/** 덩이 하나: 꼴 F(면의 nb는 이웃한 덩이)와 그 속 칸들의 씨앗 K. 클수록 여러 칸으로 나뉜다 */
function lumpAt(M, o) {
  let q = M.lumps.get(o); if (q) return q; const G = M.G, { n, xyz: S, wt, C } = G; site(G, o); const x = S[o * 3], y = S[o * 3 + 1], z = S[o * 3 + 2], i = o % n[0], r = (o - i) / n[0], j = r % n[1], k = (r - j) / n[1], near = [];
  for (let c = Math.max(0, k - 3); c <= Math.min(n[2] - 1, k + 3); c++) for (let b = Math.max(0, j - 3); b <= Math.min(n[1] - 1, j + 3); b++) for (let a = Math.max(0, i - 3); a <= Math.min(n[0] - 1, i + 3); a++) { const t = (c * n[1] + b) * n[0] + a; if (t === o || !site(G, t)) continue; const e = S[t * 3] - x, f = S[t * 3 + 1] - y, h = S[t * 3 + 2] - z, d = e * e + f * f + h * h; if (d < 0.17) near.push([d, t, e, f, h]); }
  near.sort((a, b) => a[0] - b[0]); let F = box(x, y, z, 0.27); if (z < 0.27) F = cut(F, 0, 0, -1, 0, FRONT); let far = 1; const slip = C.big * C.big;
  for (const [d, t, e, f, h] of near) { if (d > (2 * far + slip / Math.sqrt(d)) ** 2) break; const s = 0.5 + (wt[o] - wt[t]) / (2 * d); F = cut(F, e, f, h, e * (x + e * s) + f * (y + f * s) + h * (z + h * s), t); far = 0; for (const g of F) for (const p of g.P) far = Math.max(far, Math.hypot(p[0] - x, p[1] - y, p[2] - z)); }
  const { vol } = solidOf(F), rnd = rng(hash(G.s, o, 3)), m = Math.min(KIDS - 2, Math.max(1, Math.round(vol / C.bit * (0.65 + 0.7 * rnd())))), K = [], lo = [9, 9, 9], hi = [-9, -9, -9]; for (const f of F) for (const p of f.P) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
  // 씨앗은 되도록 떨어지게, 그러나 고르지는 않게
  const pick = () => { for (let t = 0; t < 60; t++) { const p = lo.map((v, a) => v + (hi[a] - v) * rnd()); if (F.every((f) => (p[0] - f.x) * f.n[0] + (p[1] - f.y) * f.n[1] + (p[2] - f.z) * f.n[2] < -0.006)) return p; } return null; };
  while (K.length < m) { let best = null, bv = -1; for (let t = 0; t < 5; t++) { const p = pick(); if (!p) break; let d = 9; for (const c of K) d = Math.min(d, (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2); if (d > bv) { bv = d; best = p; } } if (!best) break; K.push(best); } if (!K.length) K.push([x, y, z]);
  M.lumps.set(o, q = { F, vol, K }); return q;
}
/** 다각형에서 n·p ≤ d인 쪽 */
function side(P, nx, ny, nz, d) { const o = [], m = P.length; for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % m], u = a[0] * nx + a[1] * ny + a[2] * nz - d, w = b[0] * nx + b[1] * ny + b[2] * nz - d; if (u <= 1e-10) o.push(a); if ((u < -1e-10 && w > 1e-10) || (u > 1e-10 && w < -1e-10)) { const t = u / (u - w); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return o; }
// 면들을 꼭 맞물린다: 같은 자리의 점을 하나로 묶고, 다른 면의 꼭짓점이 놓인 변은 거기서 나눈다. 그래야 어느 칸이 떨어져도 그물에 틈이 없다
function knit(F) {
  // 실오라기처럼 가는 면은 버린다 (0.05mm 아래)
  const V = [], wide = (I) => { const a = V[I[0]]; let n = [0, 0, 0], l = 0; for (let i = 0; i < I.length; i++) { const b = V[I[i]], c = V[I[(i + 1) % I.length]]; l = Math.max(l, Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])); const t = cross3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); n = [n[0] + t[0], n[1] + t[1], n[2] + t[2]]; } return Math.hypot(...n) > l * 3e-5; }, idOf = (p) => { for (let i = 0; i < V.length; i++) { const v = V[i], a = v[0] - p[0], b = v[1] - p[1], c = v[2] - p[2]; if (a * a + b * b + c * c < 4e-10) return i; } V.push(p); return V.length - 1; }, out = [];
  for (const f of F) { const I = []; for (const p of f.P) { const i = idOf(p); if (I[I.length - 1] !== i) I.push(i); } while (I.length > 1 && I[0] === I[I.length - 1]) I.pop(); if (I.length > 2 && wide(I)) out.push({ nb: f.nb, I }); }
  for (const f of out) { const J = [], m = f.I.length; for (let q = 0; q < m; q++) { const i = f.I[q], j = f.I[(q + 1) % m], a = V[i], b = V[j], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = dot3(e, e), on = []; J.push(i); for (let t = 0; t < V.length; t++) { if (t === i || t === j) continue; const p = V[t], g = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], s = dot3(g, e) / l; if (s <= 0 || s >= 1) continue; if ((g[0] - e[0] * s) ** 2 + (g[1] - e[1] * s) ** 2 + (g[2] - e[2] * s) ** 2 < 9e-10) on.push([s, t]); } if (on.length) { on.sort((x, y) => x[0] - y[0]); for (const [, t] of on) if (!f.I.includes(t)) J.push(t); } } f.I = J; }
  const by = new Map(); out.forEach((f, q) => f.I.forEach((i, s) => by.set(i * 4096 + f.I[(s + 1) % f.I.length], q))); // 끝점이 아주 조금 어긋나 짝을 못 찾은 변은 가장 가까이 지나는 변의 면을 짝으로 삼는다 (백에 하나)
  const near = (f, i, j) => { const m = V[i].map((v, a) => (v + V[j][a]) / 2); let bd = 1e9, nb = -9; for (const g of out) if (g !== f) for (let s = 0; s < g.I.length; s++) { const a = V[g.I[s]], b = V[g.I[(s + 1) % g.I.length]], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], p = [m[0] - a[0], m[1] - a[1], m[2] - a[2]], t = clamp(dot3(p, e) / (dot3(e, e) || 1)), d = (p[0] - e[0] * t) ** 2 + (p[1] - e[1] * t) ** 2 + (p[2] - e[2] * t) ** 2; if (d < bd) { bd = d; nb = g.nb; } } return nb; };
  return out.map((f) => ({ nb: f.nb, P: f.I.map((i) => V[i]), T: f.I.map((i, s) => { const j = f.I[(s + 1) % f.I.length], q = by.get(j * 4096 + i); return q === undefined ? near(f, i, j) : out[q].nb; }) }));
}
/** 칸 하나: 면 F, 부피 vol, 가운데 x·y·z, 무게 kg와 든 광물 min, 겉에 닿았나 front, 캘 수 없는 둘레인가 fixed, 든 덩이 lump, 둘러싼 평면 H(n·p ≤ d) */
export function cellOf(L, id) {
  const M = memo(L); let c = M.cells.get(id); if (c) return c; const o = Math.floor(id / KIDS), me = id - o * KIDS, B = lumpAt(M, o), [x, y, z] = B.K[me], F = [];
  // 같은 덩이의 형제들과 나눈다 → 덩이의 겉면은 맞은편 덩이의 칸들대로 다시 나눈다
  let A = B.F; B.K.forEach((p, i) => { if (i === me) return; const e = p[0] - x, f = p[1] - y, h = p[2] - z; A = cut(A, e, f, h, e * (x + e / 2) + f * (y + f / 2) + h * (z + h / 2), -100 - i); }); A = A.map((f) => ({ nb: f.nb, P: f.P, T: f.T })); const s = solidOf(A);
  for (const f of A) { if (f.nb < -99) { F.push({ nb: o * KIDS - 100 - f.nb, P: f.P }); continue; } if (f.nb < 0) { F.push({ nb: f.nb, P: f.P }); continue; } const K = lumpAt(M, f.nb).K; K.forEach((p, i) => { let P = f.P; for (let q = 0; q < K.length && P.length > 2; q++) { if (q === i) continue; const e = K[q][0] - p[0], g = K[q][1] - p[1], h = K[q][2] - p[2]; P = side(P, e, g, h, e * (p[0] + e / 2) + g * (p[1] + g / 2) + h * (p[2] + h / 2)); } if (P.length > 2) F.push({ nb: f.nb * KIDS + i, P }); }); }
  const N = knit(F); solidOf(N); for (const f of N) f.S = f.T.map((t) => { const g = N.find((e) => e.nb === t); return g ? dot3(f.n, g.n) : 0; });
  c = { id, lump: o, sx: x, sy: y, sz: z, F: N, H: A.map((f) => [f.n[0], f.n[1], f.n[2], f.x * f.n[0] + f.y * f.n[1] + f.z * f.n[2]]), ...s, front: N.some((f) => f.nb === FRONT), fixed: x < -RIM || x > W + RIM || y < -RIM || y > H + RIM || z > DM, tough: 0.82 + 0.36 * ih(31, id, L.seed, 5) }; c.all = N.reduce((q, f) => q + f.a, 0); M.cells.set(id, c); weigh(L, c); return c;
}
/** 칸 속인가 */
export const inCell = (c, x, y, z) => { for (const h of c.H) if (x * h[0] + y * h[1] + z * h[2] > h[3]) return false; return true; };
// 무게와 광물: 칸 부피를 잘게 나눠 광맥 지도를 더한다. 어떻게 쳤는지는 끼어들지 않는다
function weigh(L, c) {
  let a = [9, 9, 9], b = [-9, -9, -9]; for (const f of c.F) for (const p of f.P) for (let q = 0; q < 3; q++) { a[q] = Math.min(a[q], p[q]); b[q] = Math.max(b[q], p[q]); } const m = 7; let n = 0, solid = 0, rich = 0; const copper = L.kind === 'copper';
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) for (let k = 0; k < m; k++) { const x = a[0] + (b[0] - a[0]) * (i + 0.5) / m, y = a[1] + (b[1] - a[1]) * (j + 0.5) / m, z = a[2] + (b[2] - a[2]) * (k + 0.5) / m; if (!inCell(c, x, y, z)) continue; n++; if (copper) { solid++; rich += richAt(L, x, y, z); continue; } const v = cleftAt(L, x, y); if (v && z > v[0] && z < v[1]) continue; solid++; rich += richAt(L, x, y, z); }
  const f = n ? rich / n : 0, s = n ? solid / n : 1; c.solid = s; c.rich = f; c.min = copper ? c.vol * f * FILL * DENS.min : c.vol * f * DENS.quartz; c.kg = copper ? c.vol * (1 - f * FILL) * DENS.rock + c.min : c.vol * s * DENS.rock;
}
/** 결정이 뿌리를 댄 칸들 (결정 차례대로) */
const feetOf = (L) => { const M = memo(L); return (M.feet ||= M.set ? M.set.map((c) => cellAt(L, c.x, c.y, c.z + 0.012)) : []); };
/** 떨어져 나갔나 (틈 속의 빈 칸은 처음부터 없는 것. 결정이 뿌리를 댄 칸은 얇아도 바위다) */
export function isGone(L, id) {
  if (L.gone[id]) return true; if (L.kind !== 'quartz') return false; const M = memo(L); let v = M.hollow.get(id); if (v !== undefined) return v;
  const o = Math.floor(id / KIDS), p = lumpAt(M, o).K[id - o * KIDS], Q = M.cleft; v = Math.abs(p[0] - Q.x) < Q.a + 0.02 && Math.abs(p[1] - Q.y) < Q.b + 0.10 && Math.abs(p[2] - Q.z) < Q.c + 0.02 && cellOf(L, id).solid < 0.12 && !feetOf(L).includes(id); M.hollow.set(id, v); return v;
}
const tp = { d: 0, id: -1, open: false };
/** (x, y)에서 바위 속으로 들어가며 처음 만나는 남은 바위: d 깊이(m) · id 그 칸 · open 틈이 트여 그 속이 보이나. from부터 센다. 돌려주는 것은 함께 쓰는 하나다 */
export function topAt(L, x, y, from = 0) {
  const v = cleftAt(L, x, y), full = (z) => { if (v && z > v[0] && z < v[1]) return false; return !isGone(L, (tp.id = cellAt(L, x, y, z))); };
  let z = from; if (!full(z)) { let a = z; for (z += 0.008; z < DM + 0.2 && !full(z); z += 0.008) a = z; let b = z; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (full(m)) b = m; else a = m; } full(b); z = b; }
  tp.d = z; tp.open = !!v && z > v[0] + 0.004; return tp;
}
/** 드러난 겉까지의 깊이(m) */
export const depthAt = (L, x, y, from = 0) => topAt(L, x, y, from).d;
/** 틈이 트여 그 속이 보이는 자리인가 */
export const openAt = (L, x, y) => topAt(L, x, y).open;

// ---- 절리 ---- 바위에 처음부터 난 금 몇 줄. 군데군데 붙어 있어, 그 이음매를 치면 덩어리가 크게 떨어진다
function joints(seed, kind) {
  const r = rng(hash(seed, 47)), n = noise(hash(seed, 48)), P = [];
  for (const [a, da, tilt] of kind === 'quartz' ? [[1.75, 0.3, 0.5], [0.2, 0.5, 0.4]] : [[1.50, 0.35, 0.3], [0.15, 0.6, 0.5], [2.3, 0.5, 0.6]]) { const q = a + (r() - 0.5) * da, x = W * (0.2 + r() * 0.6), y = H * (0.25 + r() * 0.5); P.push({ nx: Math.cos(q), ny: Math.sin(q), nz: (r() - 0.5) * tilt, c: x * Math.cos(q) + y * Math.sin(q), o: r() * 20 }); }
  const J = (a, b) => { let v = 0; const z = (a.z + b.z) / 2; for (const p of P) { const w = 0.030 * n((a.x + b.x) * 1.5 + p.o, (a.y + b.y) * 1.5 + p.o), s = p.nx * a.x + p.ny * a.y + p.nz * a.z - p.c + w, t = p.nx * b.x + p.ny * b.y + p.nz * b.z - p.c + w; if (s * t < 0) { const u = n((a.x + b.x) * 1.4 + p.o, (a.y + b.y) * 1.4 - p.o); if (u > -0.30) v = Math.max(v, clamp(0.55 + u * 0.6) * (1 - z * 0.9)); } } return v; };
  J.walk = (at) => { for (const p of P) for (let t = -3; t < 3; t += 0.02) { let x = p.nx * p.c - p.ny * t, y = p.ny * p.c + p.nx * t; const w = 0.030 * n(x * 3 + p.o, y * 3 + p.o); x -= p.nx * w; y -= p.ny * w; if (x > -0.1 && x < W + 0.1 && y > -0.1 && y < H + 0.1 && n(x * 2.8 + p.o, y * 2.8 - p.o) > -0.42) for (const d of [-0.05, -0.017, 0.017, 0.05]) at(x + p.nx * d, y + p.ny * d); } }; return J;
}
/** 겉에 금이 보이는 칸들: 처음부터 난 금(절리)이 지나는 칸과 그동안 금이 간 칸. 화면이 먼저 그릴 것을 찾는 데 쓴다 */
export function cracked(L) {
  const M = memo(L), on = new Set(); M.joints.walk((x, y) => on.add(cellAt(L, x, y, 0))); for (const k in L.cr) { on.add(Math.floor(k / 1e7)); on.add(k % 1e7); }
  for (const id of on) { const c = cellOf(L, id), f = c.F.find((e) => e.nb === FRONT); if (f) for (const t of f.T) { const g = t >= 0 && !on.has(t) && c.F.find((e) => e.nb === t); if (g && crackOf(L, c, g) > 0.04) on.add(t); } } return [...on].filter((id) => cellOf(L, id).front);
}
/** 칸 a와 그 면 f 너머 칸 사이의 금 (0 성함 ~ 1 갈라짐) */
export function crackOf(L, a, f) { const k = pair(a.id, f.nb), v = L.cr[k]; if (v !== undefined) return v; const M = memo(L); let c = M.c0.get(k); if (c === undefined) M.c0.set(k, c = M.joints(a, cellOf(L, f.nb))); return c; }
// 맞닿은 면이 버티는 힘: 넓이만큼. 덩이 안과 큰 바위 안은 단단히 붙어 있고 그 사이가 먼저 갈라져, 돌이 한 몸으로 떨어진다. 켜를 따라서는 잘 갈라지고, 광맥과 바위가 만나는 데는 벌어지기 쉽다. 틈에 닿은 만큼은 붙어 있지 않다
function holdOf(L, a, f) {
  const M = memo(L), k = pair(a.id, f.nb), to = Math.floor(f.nb / KIDS), no = to === a.lump ? 0 : massOf(M, a.lump), bond = to === a.lump || (no && no === massOf(M, to)) ? BOND.in : BOND.out; let h = M.holds.get(k); if (h !== undefined) return h * bond; let b = cellOf(L, f.nb); if (f.nb < a.id) { f = b.F.find((e) => e.nb === a.id) || f; const t = a; a = b; b = t; }      // 어느 쪽에서 재도 같은 값이 나오게 늘 번호가 앞선 칸의 면으로 잰다
  const C = M.G.C, t = Math.abs(dot3(f.n, M.G.v)); let on = 1;
  if (M.cleft) { let n = 0, q = 0; for (const p of f.P) for (const u of [0.15, 0.5, 0.85]) { const x = f.x + (p[0] - f.x) * u, y = f.y + (p[1] - f.y) * u, z = f.z + (p[2] - f.z) * u, v = cleftAt(L, x, y); n++; if (!v || z < v[0] || z > v[1]) q++; } on = q / n; }
  h = Math.max(0.03, f.a / 0.0042) * (a.tough + b.tough) / 2 * (C.cross + (C.bed - C.cross) * ss(0.45, 0.85, t)) * (Math.abs(a.rich - b.rich) > 0.18 ? 0.72 : 1) * on; M.holds.set(k, h); return h * bond;
}
const touch = (L, f) => f.nb >= 0 && !isGone(L, f.nb);      // 그 면이 남은 바위에 붙어 있나
/** 얼마나 들떴나 (0 성함 ~ 1 곧 떨어짐): 붙어 있던 힘 가운데 끊어진 몫 */
export function slackOf(L, c) { let s = 0, left = 0; for (const f of c.F) { if (f.nb < 0) continue; const h = holdOf(L, c, f); s += h; if (!isGone(L, f.nb)) left += h * (1 - crackOf(L, c, f)); } return s ? 1 - left / s : 1; }
/** 트인 면이 차지하는 몫 (0~1) */
export function freeOf(L, c) { let s = 0; for (const f of c.F) if (f.nb === FRONT || (f.nb >= 0 && isGone(L, f.nb))) s += f.a; return s / c.all; }
// 둘레의 남은 칸: 씨앗이 (x, y, z)에서 r 안
function around(L, x, y, z, r) {
  const M = memo(L), G = M.G, { u, v, w, g, at, n, xyz } = G, px = x - W / 2, py = y - H / 2, a = (px * u[0] + py * u[1] + z * u[2]) / g[0], b = (px * v[0] + py * v[1] + z * v[2]) / g[1], c = (px * w[0] + py * w[1] + z * w[2]) / g[2], out = [], R = r + 0.13;
  for (let j = Math.max(0, Math.floor(b - R / g[1]) - at[1] - 1); j <= Math.min(n[1] - 1, Math.floor(b + R / g[1]) - at[1] + 1); j++) for (let k = Math.max(0, Math.floor(c - R / g[2]) - at[2] - 1); k <= Math.min(n[2] - 1, Math.floor(c + R / g[2]) - at[2] + 1); k++) for (let i = Math.max(0, Math.floor(a - R / g[0]) - at[0] - 1); i <= Math.min(n[0] - 1, Math.floor(a + R / g[0]) - at[0] + 1); i++) { const o = (k * n[1] + j) * n[0] + i; if (!site(G, o) || (xyz[o * 3] - x) ** 2 + (xyz[o * 3 + 1] - y) ** 2 + (xyz[o * 3 + 2] - z) ** 2 > R * R) continue; lumpAt(M, o).K.forEach((p, q) => { const id = o * KIDS + q; if ((p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2 <= r * r && !isGone(L, id)) out.push(cellOf(L, id)); }); }
  return out;
}
/** 미리 셈해 둔다 (치켜드는 동안 프레임마다 조금씩: max = 한 번에 새로 빚을 칸 수). 다 되었으면 참. 처음 치는 자리에서 화면이 멈칫하지 않게 */
export function warm(L, x, y, r = 0.2, max = Infinity) {
  const M = memo(L), n = M.cells.size + max, t = topAt(L, x, y), z = t.d, id = t.id, ready = (c) => { for (const f of c.F) if (touch(L, f)) { crackOf(L, c, f); holdOf(L, c, f); if (M.cells.size >= n) return false; } return true; }; for (const c of around(L, x, y, z, r)) if (!ready(c)) return false;
  const no = id >= 0 ? massOf(M, Math.floor(id / KIDS)) : 0; if (no) for (const o of lumpsOf(M, no)) for (let i = lumpAt(M, o).K.length - 1; i >= 0; i--) if (!ready(cellOf(L, o * KIDS + i))) return false; return true;
}

// ---- 한 몸 ---- 같은 덩이에서 아직 갈라지지 않은 칸들은 한 몸으로 떨어진다
function bodyOf(L, c0) { const own = new Set([c0.id]), list = [c0]; for (let q = 0; q < list.length; q++) for (const f of list[q].F) { if (!touch(L, f) || own.has(f.nb) || crackOf(L, list[q], f) >= 0.85) continue; const c = cellOf(L, f.nb); if (c.fixed || c.lump !== c0.lump) continue; own.add(c.id); list.push(c); } return { own, list }; }
const leftOf = (L, a, own) => { let s = 0; for (const f of a.F) if (touch(L, f) && !(own && own.has(f.nb))) s += holdOf(L, a, f) * (1 - crackOf(L, a, f)); return s; };
/** 한 몸이 둘레에 아직 붙어 있는 힘 s, 겉넓이 all, 그 가운데 트인 넓이 free (석영 틈에 닿은 만큼도 트인 것이다) */
function gripBy(L, B) { let s = 0, all = 0, free = 0; for (const q of B.list) { s += leftOf(L, q, B.own); const h = (1 - q.solid) * q.all * 0.4; all += h; free += h; for (const e of q.F) if (!B.own.has(e.nb)) { all += e.a; if (!touch(L, e)) free += e.a; } } return { s, all, free }; }

// ---- 큰 바위 ---- 이웃한 덩이 여럿이 한 몸으로 굳은 바위가 드문드문 박혀 있다. 어디에 얼마만 한 것이 있는지는 막장의 씨앗이 정한다
// 치면 맞은 데만 조금 부서지고, 힘은 둘레로 번져 금이 그 바위를 에워싼다. 다 에워싸면 뜯기는 소리가 나고(snap), 그 뒤 힘껏 친 한 번에 통째로 떨어진다
// 실제 광부도 밑과 둘레를 먼저 끊어 놓고 큰 덩어리를 한꺼번에 떨어뜨렸다 (그때는 쐐기나 화약을 많이 썼다: 곡괭이만으로 하는 것은 게임 편의)
/** 큰 바위 no의 자리(결의 세 방향으로 잰 m)·반지름·질김. 없으면 null */
function rockAt(M, i, j, k) {
  const no = 1 + (i + 32) + (j + 32) * 64 + (k + 32) * 4096; let q = M.rocks.get(no); if (q !== undefined) return q; const s = M.G.s, h = (n) => ih(s + 101 + n, i, j, k); q = null;
  if (h(0) < MASS.some) { const z = MASS.size[0] + (MASS.size[1] - MASS.size[0]) * h(1), at = [i, j, k].map((v, n) => (v + 0.5 + 0.55 * (h(2 + n) - 0.5) + (n === 0 ? 0.5 * ((j + k) & 1) : 0)) * MASS.pitch[n]); q = { no, at, a: MASS.a.map((v, n) => v * z * (0.88 + 0.24 * h(5 + n))), tough: 0.75 + 0.75 * h(8), lumps: null, all: 0 }; } M.rocks.set(no, q); return q;
}
const along = (G, x, y, z) => { const px = x - W / 2, py = y - H / 2; return [G.u, G.v, G.w].map((e) => px * e[0] + py * e[1] + z * e[2]); };
/** 덩이 o의 한가운데가 놓인 큰 바위 (0 = 없음, -1 = 큰 바위가 될 수 없는 자리: 면 바깥, 석영이 뿌리를 댄 바위와 틈 뒤의 바위) */
function seatOf(M, o) {
  let v = M.seats.get(o); if (v !== undefined) return v; v = -1; const G = M.G, S = G.xyz; site(G, o); const x = S[o * 3], y = S[o * 3 + 1], z = S[o * 3 + 2], Q = M.cleft;
  if (G.ok[o] > 0 && x > 0 && x < W && y > 0 && y < H && z < DM - 0.05 && !(Q && z > Q.z - 0.03 && ((x - Q.x) / (Q.a + 0.10)) ** 2 + ((y - Q.y - Q.tilt * (x - Q.x)) / (Q.b + 0.10)) ** 2 < 1)) {
    v = 0; const p = along(G, x, y, z), c = p.map((t, n) => Math.floor(t / MASS.pitch[n])); let near = 1; for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -2; i <= 1; i++) { const q = rockAt(M, c[0] + i, c[1] + j, c[2] + k); if (!q) continue; const d = ((p[0] - q.at[0]) / q.a[0]) ** 2 + ((p[1] - q.at[1]) / q.a[1]) ** 2 + ((p[2] - q.at[2]) / q.a[2]) ** 2; if (d < near) { near = d; v = q.no; } }
  } M.seats.set(o, v); return v;
}
/** 덩이 o가 든 큰 바위의 번호 (0 = 없음). 한 귀퉁이만 닿은 덩이는 빼고 거의 둘러싸인 덩이는 넣어, 가는 목이나 깊은 골이 없이 뭉친 꼴이 되게 한다 */
function massOf(M, o) {
  let v = M.mass.get(o); if (v !== undefined) return v; v = Math.max(0, seatOf(M, o)); const by = new Map(); let all = 0, most = 0, top = 0;
  if (seatOf(M, o) >= 0) { for (const f of lumpAt(M, o).F) { if (f.nb < 0) continue; all += f.a; const n = seatOf(M, f.nb); if (n > 0) by.set(n, (by.get(n) || 0) + f.a); } for (const [n, a] of by) if (a > most) { most = a; top = n; } if (v ? (by.get(v) || 0) < all * MASS.hug[0] : most > all * MASS.hug[1]) v = v ? 0 : top; }
  M.mass.set(o, v); return v;
}
/** 큰 바위 no를 이루는 덩이들 */
function lumpsOf(M, no) {
  const q = M.rocks.get(no); if (q.lumps) return q.lumps; const G = M.G, { g, at, n } = G, c = q.at.map((t, i) => Math.floor(t / g[i]) - at[i]), r = q.a.map((t, i) => Math.ceil(t / g[i]) + 1), out = [];
  for (let k = Math.max(0, c[2] - r[2] - 1); k <= Math.min(n[2] - 1, c[2] + r[2]); k++) for (let j = Math.max(0, c[1] - r[1]); j <= Math.min(n[1] - 1, c[1] + r[1]); j++) for (let i = Math.max(0, c[0] - r[0] - 1); i <= Math.min(n[0] - 1, c[0] + r[0]); i++) { const o = (k * n[1] + j) * n[0] + i, seat = seatOf(M, o); if (seat < 0 || (seat > 0 && seat !== no)) continue; if (!seat) { const S = G.xyz, p = along(G, S[o * 3], S[o * 3 + 1], S[o * 3 + 2]); if (((p[0] - q.at[0]) / q.a[0]) ** 2 + ((p[1] - q.at[1]) / q.a[1]) ** 2 + ((p[2] - q.at[2]) / q.a[2]) ** 2 > 2.6) continue; } if (massOf(M, o) === no) out.push(o); } return (q.lumps = out);
}
/** 칸 c가 든 큰 바위의 지금: 남은 칸 list · 둘레의 면 rim [칸, 면] · 끊긴 정도 loose (0 성함 ~ 1) · 앞이 덮인 몫 cover · 무게 kg. 큰 바위가 아니면 null */
function massNow(L, c) {
  const M = memo(L), no = massOf(M, c.lump); if (!no || c.fixed) return null; const q = M.rocks.get(no); if (!q.all) for (const o of lumpsOf(M, no)) lumpAt(M, o).K.forEach((_, i) => { const a = cellOf(L, o * KIDS + i); for (const f of a.F) if (f.nb >= 0 && massOf(M, Math.floor(f.nb / KIDS)) !== no) q.all += holdOf(L, a, f); });
  const own = new Set([c.id]), list = [c], rim = []; let s = 0, kg = 0, front = 0, hid = 0;
  for (let i = 0; i < list.length; i++) { const a = list[i]; kg += a.kg; for (const f of a.F) { const on = touch(L, f), b = on && massOf(M, Math.floor(f.nb / KIDS)) === no ? cellOf(L, f.nb) : null; if (b && !b.fixed) { if (!own.has(b.id)) { own.add(b.id); list.push(b); } continue; } const see = f.n[2] < -0.35 ? -f.n[2] * f.a : 0; front += see; if (!on) continue; hid += see; rim.push([a, f]); s += holdOf(L, a, f) * (1 - crackOf(L, a, f)); } }
  return { no, list, rim, kg, loose: q.all ? 1 - s / q.all : 1, cover: front ? hid / front : 1, tough: q.tough };
}
/** 큰 바위를 힘 p로 쳤다: 둘레의 금이 자란다. 맞은 데 가까운 쪽부터, 많이 끊겼을수록 멀리까지. 넉넉히 끊겼으면 나머지도 마저 끊긴다 → 참 */
function spread(L, K, x, y, z, p, grown, k = 1) {
  const M = memo(L), g = MASS.grow * p ** MASS.by * k / K.tough, r = 0.15 + 0.22 * clamp(K.loose), set = (a, f, v) => { const v0 = crackOf(L, a, f); if (v > v0 + 0.004) { L.cr[pair(a.id, f.nb)] = v; grown.add(a.id); grown.add(f.nb); } return Math.max(v, v0); }; let s = 0;
  for (const [a, f] of K.rim) { const d = Math.hypot(f.x - x, f.y - y, f.z - z) / r, w = (0.25 + 0.75 * Math.exp(-d * d)) * (0.7 + 0.6 * ih(57, a.id, f.nb, L.seed)), v0 = crackOf(L, a, f); s += holdOf(L, a, f) * (1 - set(a, f, v0 >= 0.92 ? Math.min(1, v0 + 0.03 * p) : Math.min(0.92, v0 + g * w))); }
  if (K.kg < MASS.least || K.cover > MASS.cover || K.loose >= 0.90 || 1 - s / M.rocks.get(K.no).all < MASS.snap) return false; for (const [a, f] of K.rim) set(a, f, 0.93 + 0.05 * ih(59, a.id, f.nb, L.seed)); return true;
}

// 큰 바위가 나오는 길을 막은 칸들: 앞에 있고, 앞에서 볼 때 절반 가까이 그 바위와 겹치는 것
const over = (q, x, y) => { let a = -9, b = 9; for (const h of q.H) { const r = h[3] - x * h[0] - y * h[1]; if (h[2] > 1e-6) b = Math.min(b, r / h[2]); else if (h[2] < -1e-6) a = Math.max(a, r / h[2]); else if (r < 0) return false; } return a < b; };
function inWay(L, K) {
  const way = new Set(), no = new Set(), ask = (id) => { if (way.has(id) || no.has(id)) return; const c = cellOf(L, id); let n = 0, on = 0; if (!c.fixed) for (const f of c.F) { n++; const x = c.x + (f.x - c.x) * 0.7, y = c.y + (f.y - c.y) * 0.7; if (K.list.some((q) => q.z > c.z && over(q, x, y))) on++; } (on > n * 0.45 ? way : no).add(id); };
  for (const [, f] of K.rim) if (f.n[2] < -0.35) ask(f.nb); for (const id of way) for (const f of cellOf(L, id).F) if (f.n[2] < -0.35 && touch(L, f) && !K.list.some((q) => q.id === f.nb)) ask(f.nb); return way;
}
/** (x, y)에서 만나는 큰 바위의 지금 (없으면 null) */
export function rockOf(L, x, y) { const t = topAt(L, x, y); return t.id < 0 || isGone(L, t.id) ? null : massNow(L, cellOf(L, t.id)); }

// ---- 한 번 치기 ----
/** 한 칸이 빠져 속이 깊이 팬 덩어리는 떨어지며 그 목에서 갈라진다: 돌마다 모난 덩어리로 남는다. 귀퉁이만 빠진 것은 그대로 둔다 */
const HOLLOW = 0.022;
function part(M, list) {
  if (list.length < 3) return [list]; const own = new Set(list.map((c) => c.id)), gap = new Map(), side = (c, f) => (c.x - f.x) * f.n[0] + (c.y - f.y) * f.n[1] + (c.z - f.z) * f.n[2]; let at = null, most = HOLLOW;
  for (const c of list) for (const f of c.F) if (f.nb >= 0 && !own.has(f.nb) && Math.floor(f.nb / KIDS) === c.lump) { let g = gap.get(f.nb); if (!g) gap.set(f.nb, g = { F: [], n: [0, 0, 0] }); g.F.push(f); for (let k = 0; k < 3; k++) g.n[k] += f.n[k] * f.a; }
  // 빠진 칸의 가운데보다 바깥으로 남은 돌이 얼마나 더 뻗었나
  for (const [id, g] of gap) { const k = lumpAt(M, Math.floor(id / KIDS)).K[id % KIDS], l = Math.hypot(...g.n) || 1; let v = 0; for (const q of list) for (const f of q.F) for (const p of f.P) v = Math.max(v, ((p[0] - k[0]) * g.n[0] + (p[1] - k[1]) * g.n[1] + (p[2] - k[2]) * g.n[2]) / l); if (v > most) { most = v; at = g; } }
  if (!at) return [list]; let cut = null, few = 0; for (const f of at.F) { const n = list.filter((c) => side(c, f) > 0.004).length, m = Math.min(n, list.length - n); if (m > few) { few = m; cut = f; } }
  if (!cut) return [list]; const out = [];
  for (const half of [list.filter((c) => side(c, cut) > 0.004), list.filter((c) => side(c, cut) <= 0.004)]) { const rest = new Set(half); for (const c of half) { if (!rest.delete(c)) continue; const grp = [c]; for (let i = 0; i < grp.length; i++) for (const q of rest) if (grp[i].F.some((f) => f.nb === q.id)) { rest.delete(q); grp.push(q); } out.push(...part(M, grp)); } }
  return out;
}
/** b = blow(힘) 또는 CHISEL. 갈라지고 떨어진 것을 돌려준다: chunks = 한 몸으로 떨어진 덩어리들(big = 큰 바위, marks = 그 속에 나 있던 금), hit 맞은 칸, grown 금이 자란 칸, rock 맞은 뒤의 큰 바위(massNow), snap 그 둘레가 이번에 다 끊겼나, big 통째로 떨어졌나 */
export function crackRock(L, x, y, b) {
  const M = memo(L), t = topAt(L, x, y), hit = t.id, rock = b.p && hit >= 0 && !isGone(L, hit) ? massNow(L, cellOf(L, hit)) : null, whole = !!rock && rock.kg >= MASS.least && rock.cover <= MASS.cover && rock.loose >= (b.p >= MASS.hard ? 0.90 : 0.985), d0 = t.d, hole = t.open, z = d0 + 0.012, set = around(L, x, y, z, Math.max(b.R, b.D) + 0.07), seen = new Set(), grown = new Set(), fell = [], chunks = [], E = b.E * (hole ? 0.55 : 1), Rc = 0.55 * b.R, firm = rock && rock.kg >= MASS.least && rock.cover <= MASS.cover ? MASS.chip : 1; let grew = 0;
  const cr = (a, f) => (f.nb < 0 || isGone(L, f.nb) ? 1 : crackOf(L, a, f)), i0 = set.findIndex((c) => c.id === hit); if (i0 > 0) set.unshift(set.splice(i0, 1)[0]); else if (i0 < 0 && hit >= 0 && !isGone(L, hit)) set.unshift(cellOf(L, hit));      // 맞은 칸부터
  // 1) 금: 가운데일수록 많이. 맞은 칸은 바스러지고, 둘레는 덩어리 사이의 결을 따라 갈라진다. 이미 갈라졌거나 트인 데로 먼저 이어진다 (연결부가 먼저 끊긴다)
  if (!whole) for (const a of set) {
    // 맞은 칸은 가까운 금이 벌어진 만큼 힘이 남은 면으로 옮겨 간다: 정으로 한자리만 두드려도 끝내 떨어진다
    let pass = 0; if (a.id === hit) { let s = 0, d = 0; for (const f of a.F) { if (f.nb < 0) continue; const h = holdOf(L, a, f); s += h; d += h * cr(a, f); } pass = 0.12 + 0.30 * d / (s || 1); }
    for (const f of a.F) {
      if (!touch(L, f)) continue; const k = pair(a.id, f.nb); if (seen.has(k)) continue; seen.add(k); const c = cellOf(L, f.nb); if (a.fixed && c.fixed) continue;
      const dl = Math.max(0, Math.hypot(f.x - x, f.y - y) - 0.30 * Math.sqrt(f.a)), dz = f.z < z ? (z - f.z) * 0.75 : f.z - z; let w = Math.max(pass, 1 - (dl / b.R) ** 2 - (dz / b.D) ** 2); if (w <= 0) continue; if (a.id !== hit && c.id !== hit) { if (a.lump === c.lump) w *= Math.max(0.12, 1 - dl / Rc); if (firm < 1 && massOf(M, a.lump) === rock.no && massOf(M, c.lump) === rock.no) w *= firm; }
      let open = 0; for (const q of f.T) open += q < 0 || isGone(L, q) ? 1 : 0; open /= f.T.length; const v0 = crackOf(L, a, f), v = Math.min(v0 > 0.5 || a.id === hit || c.id === hit ? 1 : PULL.once, v0 + E * w * (0.75 + 0.75 * open) / Math.max(0.25, holdOf(L, a, f))); if (v > v0 + 0.004) { L.cr[k] = v; grew += v - v0; grown.add(a.id); grown.add(c.id); }
    }
  }
  // 2) 떨어지기: 다 갈라진 칸은 낱개로, 결로 뭉친 덩어리는 아직 붙어 있는 힘이 치는 힘보다 약하면 통째로 (트인 면과 금이 많을수록 잘 떨어진다). 트인 면이 없는 칸은 나올 길이 없다
  const drop = (cells, one) => { for (const c of cells) { L.gone[c.id] = 1; fell.push(c); for (const f of c.F) if (f.nb >= 0) delete L.cr[pair(c.id, f.nb)]; } for (const g of one ? [cells] : part(M, cells)) chunks.push({ cells: g }); };
  let F = b.F * firm;
  // 둘레가 다 갈라진 큰 바위를 힘껏 쳤다: 통째로. 나오는 길을 막고 있던 돌도 함께 밀려 떨어진다
  if (whole) { F = 0; const way = inWay(L, rock), marks = {}; for (const a of rock.list) for (const f of a.F) if (touch(L, f)) { const v = crackOf(L, a, f); if (v > 0.05) marks[pair(a.id, f.nb)] = v; } drop(rock.list, true); Object.assign(chunks[0], { big: true, marks }); for (const id of way) { if (L.gone[id]) continue; const c = cellOf(L, id), own = new Set([id]), list = [c]; for (let q = 0; q < list.length; q++) for (const f of list[q].F) if (way.has(f.nb) && !L.gone[f.nb] && !own.has(f.nb) && Math.floor(f.nb / KIDS) === c.lump) { own.add(f.nb); list.push(cellOf(L, f.nb)); } drop(list); } }
  for (let pass = 0; pass < 4; pass++) {
    let any = false; const far = (c) => Math.hypot(c.x - x, c.y - y) + Math.abs(c.z - z) * 0.7, live = set.filter((c) => !L.gone[c.id] && !c.fixed).sort((a, c) => far(a) - far(c)), tried = new Set();
    for (const c of live) {
      if (L.gone[c.id] || tried.has(c.id)) continue; if (leftOf(L, c) < 0.05 && (c.id === hit || freeOf(L, c) > 0.08)) { drop([c]); F -= c.kg * PULL.kg; any = true; continue; }
      const u = Math.max(0, Math.hypot(c.x - x, c.y - y) - 0.03) / b.R, dz = Math.max(0, c.z - z - 0.02) / b.D, f = F * Math.max(0, 1 - u * u * 0.8 - dz * dz); if (f <= 0.1) continue;
      const B = bodyOf(L, c), g = gripBy(L, B); for (const q of B.list) tried.add(q.id);
      // 트인 면이 많으면 그쪽으로 지렛대가 먹는다. 뒤가 빈 바위(석영 틈의 덮개)도 그만큼 약하다
      if (g.free > g.all * 0.08 && g.s < Math.min(f, PULL.most * (b.k || 1)) * (0.45 + BOND.free * g.free / g.all)) { drop(B.list); F -= g.s * 0.8; for (const q of B.list) F -= q.kg * PULL.kg; any = true; }
    }
    // 3) 둘레가 다 빠져 붙어 있을 데가 없는 칸들도 함께 떨어진다
    const ok = new Set(); for (const c of [...fell]) for (const f of c.F) { if (!touch(L, f) || ok.has(f.nb)) continue; const own = new Set([f.nb]), list = [cellOf(L, f.nb)]; let held = list[0].fixed; for (let q = 0; q < list.length && !held; q++) for (const e of list[q].F) { if (!touch(L, e) || own.has(e.nb) || holdOf(L, list[q], e) * (1 - crackOf(L, list[q], e)) < 0.02) continue; if (ok.has(e.nb)) { held = true; break; } const g = cellOf(L, e.nb); own.add(e.nb); list.push(g); if (g.fixed || list.length > 30) { held = true; break; } } if (held) { for (const i of own) ok.add(i); continue; } if (list.some((g) => freeOf(L, g) > 0.08)) { drop(list); any = true; } }
    if (!any) break;
  }
  for (const h of chunks) { h.kg = h.min = h.x = h.y = h.z = h.vol = 0; for (const c of h.cells) { h.kg += c.kg; h.min += c.min; h.vol += c.vol; h.x += c.x * c.vol; h.y += c.y * c.vol; h.z += c.z * c.vol; } h.x /= h.vol; h.y /= h.vol; h.z /= h.vol; h.r = Math.cbrt(h.vol * 0.75 / Math.PI); L.heap.kg += h.kg; L.heap.min += h.min; L.heap.cu += L.kind === 'copper' ? h.min * CU : 0; L.heap.cells += h.cells.length; }
  chunks.sort((a, c) => !!c.big - !!a.big || c.kg - a.kg); L.n++;
  let snap = false, now = null; if (rock && !whole) { let c = null, m = 9; for (const q of rock.list) { const d = L.gone[q.id] ? 9 : Math.hypot(q.x - x, q.y - y, q.z - z); if (d < m) { m = d; c = q; } } if (c) snap = spread(L, now = massNow(L, c), x, y, z, b.p, grown, b.k); }
  // 친 자리가 얼마나 들떴나 (소리로 알린다). 틈 앞의 얇은 바위도 속이 빈 소리가 난다
  const c = hit >= 0 && !L.gone[hit] ? cellOf(L, hit) : null; let loose = 1; if (c) { loose = slackOf(L, c); const v = cleftAt(L, x, y); if (v && v[0] > d0) loose = Math.max(loose, 1 - (v[0] - d0) / 0.09); } if (rock && !whole) loose = Math.max(loose, rock.loose);
  return { x, y, d: d0, hole, hit, fixed: hit >= 0 && cellOf(L, hit).fixed, chunks, grown, grew, snap, rock: now, big: whole, loose: clamp(loose), rich: richAt(L, x, y, d0 + 0.004), kg: chunks.reduce((s, h) => s + h.kg, 0), min: chunks.reduce((s, h) => s + h.min, 0) };
}

// ---- 결정 ----
/** 곡괭이에 부러진 결정은 밑동이 벽에 남는다 (길이의 STUB). 부러질 때 이미 SHOOK만큼 떨어져 있어, 정이나 곡괭이 몇 번이면 나온다 */
export const STUB = 0.16; const SHOOK = 0.45;
const inWall = (c) => c.st === 0 || c.st === 2, tall = (c) => (c.st === 2 ? STUB : 1);      // 아직 벽에 붙어 있나, 벽에 남은 길이의 몫
/** 결정이 구멍으로 보이나: 밑동·가운데·끝 가운데 하나라도 앞이 트였다 (친 뒤에만 달라지니 적어 둔다) */
export function seenCrystal(L, c) { const M = memo(L); if (M.seenN !== L.n) { M.seenN = L.n; M.seen.clear(); } let v = M.seen.get(c); if (v === undefined) M.seen.set(c, v = [0, 0.5 * tall(c), tall(c)].some((u) => { const t = topAt(L, c.x + c.ax * c.len * u, c.y + c.ay * c.len * u); return t.open && t.d > c.z + c.az * c.len * u - 0.012; })); return v; }
const axisAt = (c, x, y) => { const vx = c.ax * c.len, vy = c.ay * c.len, q = vx * vx + vy * vy, u = q < 1e-6 ? 0 : clamp(((x - c.x) * vx + (y - c.y) * vy) / q, 0, tall(c)); return { u, d: Math.hypot(c.x + vx * u - x, c.y + vy * u - y) }; };
function hurt(L, i, v, ev) { const c = L.crystals[i]; c.crack = Math.min(1, c.crack + v); if (c.crack >= 0.999) { c.st = 2; c.root = Math.max(c.root, SHOOK); L.heap.shard = (L.heap.shard || 0) + c.kg * (1 - STUB); ev.push({ i, type: 'broke' }); } else ev.push({ i, type: 'crack' }); }
/** 남은 밑동이 나온다 */
function out(L, i, ev) { const c = L.crystals[i]; c.st = 3; L.heap.shard += c.kg * STUB; ev.push({ i, type: 'stub' }); }
/** 밑동이 v만큼 떨어진다. 다 떨어지면 온전한 결정이나 부러진 밑동이 나온다 */
function pry(L, i, v, ev) { const c = L.crystals[i]; c.root = Math.min(1, c.root + v); if (c.root < 0.999) ev.push({ i, type: 'loose' }); else (c.st ? out : take)(L, i, ev); }
/** 곡괭이 한 번. (x, y)는 쇠끝이 정말 닿은 자리(landAt), k는 손의 세기 */
export function strike(L, x, y, p, k = 1) {
  x = clamp(x, 0.03, W - 0.03); y = clamp(y, 0.03, H - 0.03); const b = blow(p, k), seen = L.crystals.map((c) => inWall(c) && seenCrystal(L, c)), r = crackRock(L, x, y, b), ev = [];
  // 치기 전에 보이던 결정만 다친다. 바위를 치면 울림으로, 구멍 안을 치면 바로. 부러지고 남은 밑동은 떨어져 나온다
  L.crystals.forEach((c, i) => { if (!seen[i]) return; const q = axisAt(c, x, y).d / (b.R * 0.9); if (q >= 1) return; const v = b.X * (1 - q * q); if (c.st) pry(L, i, v * (r.hole ? 0.8 : 0.25), ev); else hurt(L, i, v * (r.hole ? 1.35 : 0.25), ev); });
  loosen(L, r, ev, p > 0.5 ? seen : null); return { ...r, tool: 'pick', power: p, R: b.R, crystals: ev };
}
// 결정이 붙은 바위가 통째로 떨어지면 결정도, 부러지고 남은 밑동도 함께 떨어진다. 곡괭이로 세게 쳐서 떨궜으면 금이 가되, 보이지 않던 것은 다치지 않는다 (숨은 벌이 없다)
function loosen(L, r, ev, seen) { if (r.chunks.length) L.crystals.forEach((c, i) => { if (!inWall(c) || !L.gone[feetOf(L)[i]]) return; if (!c.st && seen && seen[i]) hurt(L, i, 0.6, ev); (c.st ? out : take)(L, i, ev); }); }
function take(L, i, ev) { const c = L.crystals[i]; c.no = L.crystals.filter((q) => q.st === 1).length; c.st = 1; ev.push({ i, type: 'free' }); }      // no = 뗀 차례 (깔개에 놓는 자리)
/** 밑동을 문 정도: 굵을수록 여러 번 두드려야 떨어진다 */
export const gripOf = (c) => 3.2 + c.r * 170;
/** 정을 댈 자리: 보이는 결정을 겨누면 날은 결정이 아니라 밑동 둘레의 바위로 가고, 떨어지는 만큼 둘레를 돌아간다. i = 그 결정 (밑동이 아직 덮였으면 -1이고, 그 앞을 덮은 바위에 댄다) */
export function chiselAt(L, x, y) {
  let best = null, bd = 0.020; for (const c of L.crystals) { if (!inWall(c) || !seenCrystal(L, c)) continue; const d = axisAt(c, x, y).d - c.r; if (d < bd) { bd = d; best = c; } } if (!best) return { x, y, i: -1 };
  const c = best, i = L.crystals.indexOf(c), at = []; let k0 = -1, qd = 9; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, px = c.x + Math.cos(a) * c.r * 1.25, py = c.y + Math.sin(a) * c.r * 1.25; if (!openAt(L, px, py)) continue; const d = (px - c.x) * c.ax + (py - c.y) * c.ay; if (d < qd) { qd = d; k0 = at.length; } at.push([px, py]); }      // 결정이 기울어 비킨 쪽부터
  if (k0 < 0) return { x: c.x, y: c.y, i: -1 }; const q = at[(k0 + Math.floor((c.root || 0) * at.length)) % at.length]; return { x: q[0], y: q[1], i };
}
/** 정 한 번. 결정은 깨지지 않는다: 밑동을 두드리면 붙은 자리가 조금씩 떨어지고, 바위에 대면 겨눈 칸만 조금씩 깬다 */
export function tap(L, x, y) {
  x = clamp(x, 0.03, W - 0.03); y = clamp(y, 0.03, H - 0.03); const t = chiselAt(L, x, y), ev = []; x = t.x; y = t.y;
  if (t.i >= 0) { const c = L.crystals[t.i]; pry(L, t.i, 1 / gripOf(c), ev); L.n++; return { x, y, d: c.z, hole: true, hit: -1, fixed: false, tool: 'chisel', power: 0.3, R: CHISEL.R, chunks: [], grown: new Set(), grew: 0, snap: false, big: false, loose: c.root, rich: 0, kg: 0, min: 0, crystals: ev }; }
  const r = crackRock(L, x, y, CHISEL); loosen(L, r, ev, null); return { ...r, tool: 'chisel', power: 0.3, R: CHISEL.R, crystals: ev };
}
/** 결정 밑동이 떨어진 정도 (0~1) */
export const looseOf = (c) => c.root || 0;

// ---- 손 ----
/** 누르고 있은 초 → 힘 */
export const powerAt = (hand, secs) => Math.min(1, PICK.p0 + Math.max(0, secs) / hand.fill);
/** 겨눔 원의 반지름 (m). 흔들리지 않고, 힘을 실을수록 커진다 */
export const ringOf = (hand, p) => hand.r0 + (hand.r1 - hand.r0) * clamp((p - PICK.p0) / (1 - PICK.p0)) ** 1.25;
/** 원 안에서 정말 맞는 자리. 아무 데나가 아니라 가운데일수록 잦다: 절반은 반지름의 46% 안, 열에 아홉은 79% 안이다. u·v = 0~1의 난수 */
const MID = 0.40, EDGE = 1 - Math.exp(-0.5 / MID ** 2);
export function landAt(x, y, r, u, v) { const a = v * 2 * Math.PI, d = r * MID * Math.sqrt(-2 * Math.log(1 - u * EDGE)); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; }
/** 쌓인 것: 들여다볼 때만 알려 준다 */
export function heapOf(L) { const h = L.heap, whole = L.crystals.filter((c) => c.st === 1); return { kg: h.kg, min: h.min, cu: h.cu, share: h.kg ? h.cu / h.kg : 0, whole, shard: h.shard || 0 }; }
