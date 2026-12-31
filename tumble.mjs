// tumble.mjs — 떨어진 돌이 떨어지고 부딪고 굴러 멎는 움직임 (순수. 채광 시험판이 그리는 데에만 쓰고, 규칙에는 끼어들지 않는다)
// 돌 하나 = 바깥 꼭짓점 몇 개와 무게. 꼭짓점이 바닥이나 벽에 닿으면 그 자리에서 밀려, 모서리로 떨어지면 넘어지고 넓은 면으로 앉는다. y가 위
const G = 9.8, SUB = 1 / 240, GRIP = 0.62, BOUNCE = 0.10;

/** 둘러싼 꼭짓점만 고른다: 여러 쪽으로 가장 멀리 나온 점들 (pts = 무게 가운데에서 잰 자리) */
export function hullOf(pts, n = 40) {
  const on = new Set(); for (let i = 0; i < n; i++) { const z = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - z * z), a = i * 2.399963, x = r * Math.cos(a), y = r * Math.sin(a); let best = 0, bd = -1e9; for (let k = 0; k < pts.length; k++) { const p = pts[k], d = p[0] * x + p[1] * y + p[2] * z; if (d > bd) { bd = d; best = k; } } on.add(best); }
  return [...on].map((k) => pts[k]);
}
/** pts 바깥 꼭짓점, at 자리, v 빠르기(m/s), w 도는 빠르기(rad/s). hold = 제 자리의 턱에 걸린 채 앞으로 기울며 미끄러져 나오는 동안 (초), thud = 땅에 닿아 잦아드는 빠르기 (큰 바위는 구르지 않고 쿵 박힌다) */
export function newBody(pts, at, v, w) {
  let k = 0, r = 0; for (const p of pts) { const d = p[0] * p[0] + p[1] * p[1] + p[2] * p[2]; k += d; r = Math.max(r, d); }
  return { pts, x: [...at], q: [0, 0, 0, 1], v: [...v], w: [...w], I: Math.max(1e-6, 0.30 * k / pts.length), r: Math.sqrt(r), hold: 0, thud: 1, age: 0, still: 0, hit: 0, on: false, done: false };
}
const M = new Float64Array(9), n = [0, 1, 0], C = Array.from({ length: 64 }, () => ({ r: [0, 0, 0], n: [0, 1, 0], pen: 0, wall: false, j: 0 }));
function turn(b) { const [x, y, z, w] = b.q; M[0] = 1 - 2 * (y * y + z * z); M[1] = 2 * (x * y - z * w); M[2] = 2 * (x * z + y * w); M[3] = 2 * (x * y + z * w); M[4] = 1 - 2 * (x * x + z * z); M[5] = 2 * (y * z - x * w); M[6] = 2 * (x * z - y * w); M[7] = 2 * (y * z + x * w); M[8] = 1 - 2 * (x * x + y * y); }
/** 자리 r에 방향 d로 힘 j만큼 민다 (무게 1kg당) */
function push(b, r, d, j) { const v = b.v, w = b.w, k = j / b.I; v[0] += d[0] * j; v[1] += d[1] * j; v[2] += d[2] * j; w[0] += (r[1] * d[2] - r[2] * d[1]) * k; w[1] += (r[2] * d[0] - r[0] * d[2]) * k; w[2] += (r[0] * d[1] - r[1] * d[0]) * k; }
const give = (b, r, d) => { const x = r[1] * d[2] - r[2] * d[1], y = r[2] * d[0] - r[0] * d[2], z = r[0] * d[1] - r[1] * d[0]; return 1 / (1 + (x * x + y * y + z * z) / b.I); };
/** dt초 나아간다. ground(x, z) → 바닥 높이, wall(x, y) → 벽 겉의 z (없으면 null), far = 앞으로 나올 수 있는 끝. b.hit = 이번에 가장 세게 부딪은 빠르기 */
export function stepBody(b, dt, ground, wall = null, far = 9) {
  b.hit = 0; if (b.done) return b; const steps = Math.max(1, Math.round(dt / SUB)), h = dt / steps, e = 0.03;
  for (let s = 0; s < steps; s++) {
    b.age += h; b.v[1] -= (b.hold > 0 ? 0.13 : 1) * G * h; if (b.hold > 0) { b.hold -= h; b.v[2] += 1.7 * h; b.w[0] += 4.6 * h; } for (let i = 0; i < 3; i++) b.x[i] += b.v[i] * h;
    { const [x, y, z, w] = b.q, [a, c, d] = b.w, k = h / 2, q = b.q; q[0] = x + k * (a * w + c * z - d * y); q[1] = y + k * (c * w + d * x - a * z); q[2] = z + k * (d * w + a * y - c * x); q[3] = w - k * (a * x + c * y + d * z); const l = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= l; }
    turn(b); let c = 0, deep = 0; b.on = false;
    for (const p of b.pts) {
      const rx = M[0] * p[0] + M[1] * p[1] + M[2] * p[2], ry = M[3] * p[0] + M[4] * p[1] + M[5] * p[2], rz = M[6] * p[0] + M[7] * p[1] + M[8] * p[2], x = b.x[0] + rx, y = b.x[1] + ry, z = b.x[2] + rz, g = ground(x, z);
      if (y < g && c < 64) { const k = C[c++], sx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), sz = (ground(x, z + e) - ground(x, z - e)) / (2 * e), l = Math.hypot(sx, 1, sz); k.r[0] = rx; k.r[1] = ry; k.r[2] = rz; k.n[0] = -sx / l; k.n[1] = 1 / l; k.n[2] = -sz / l; k.pen = g - y; k.wall = false; k.j = 0; deep = Math.max(deep, g - y); b.on = true; }
      // 벽: 제 구멍에서 막 빠져나올 때는 스치기만 하고, 그 뒤로는 앞으로 밀려난다
      if (wall && b.age > 0.10 && c < 64) { const w = wall(x, y); if (w - z > 0.004) { const k = C[c++]; k.r[0] = rx; k.r[1] = ry; k.r[2] = rz; k.n[0] = 0; k.n[1] = 0; k.n[2] = 1; k.pen = w - z; k.wall = true; k.j = 0; } }
    }
    if (b.x[2] > far) { b.x[2] = far; b.v[2] = Math.min(0, b.v[2]); }
    if (!c) { b.still = 0; continue; }
    for (let it = 0; it < 4; it++) for (let i = 0; i < c; i++) {
      const k = C[i], { r, n: m } = k, ux = b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], uy = b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], uz = b.v[2] + b.w[0] * r[1] - b.w[1] * r[0], un = ux * m[0] + uy * m[1] + uz * m[2]; if (!it && !k.wall && -un > b.hit) b.hit = -un;
      const want = k.wall ? Math.min(0.7, k.pen * 9) : !it && un < -0.6 ? -un * BOUNCE : 0; let j = (want - un) * give(b, r, m); j = Math.max(-k.j, j); if (!j) continue; k.j += j; push(b, r, m, j);
      const tx = ux - un * m[0], ty = uy - un * m[1], tz = uz - un * m[2], tl = Math.hypot(tx, ty, tz); if (tl > 1e-5 && j > 0) { n[0] = -tx / tl; n[1] = -ty / tl; n[2] = -tz / tl; push(b, r, n, Math.min((k.wall ? 0.3 : GRIP) * j, tl * give(b, r, n))); }
    }
    if (deep > 0.001) b.x[1] += Math.min(0.004, (deep - 0.001) * 0.22);
    if (b.on) { const f = Math.exp(-h * 2.2 * b.thud), o = Math.exp(-h * 4.5 * b.thud); for (let i = 0; i < 3; i++) { b.v[i] *= f; b.w[i] *= o; } }
    const slow = b.on && Math.hypot(...b.v) < 0.14 && Math.hypot(...b.w) < 1.0; b.still = slow ? b.still + h : 0; if (b.still > 0.14 || (b.on && b.age > 2.6)) { b.done = true; break; }
  }
  return b;
}
/** 돌린 점 (그리는 쪽이 멎은 자리를 옮겨 적을 때) */
export function spin(b, p) { turn(b); return [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]]; }
