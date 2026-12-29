// cave.js — 천장 있는 굴 (그리기만): 칸 지도 → 둥글게 깎인 바위 굴 한 덩어리(표면 그물, surface nets). 광맥이 드러난 자리는 벽을 곧게 파고든 막장으로 비워 둔다
import * as THREE from 'three';
import { isWall } from './world.mjs';
import { seamNet, seamSkin } from './seam.mjs';

const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + h * h * k * 0.25; };
const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash3(x, y, z) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 0xffff) / 65535; }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u0 = x - xi, v0 = y - yi, w0 = z - zi, u = u0 * u0 * (3 - 2 * u0), v = v0 * v0 * (3 - 2 * v0), w = w0 * w0 * (3 - 2 * w0), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), L(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v), L(L(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), L(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w);
}
/** 칸 지도에서 벽까지의 거리 (바위 속 +, 빈 곳 -) */
export function wallField(map, H) {
  const { w, h } = map, nx = Math.round((w + 1) / H) + 1, nz = Math.round((h + 1) / H) + 1, F = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = i * H - 0.5, z = j * H - 0.5, cx = Math.floor(x), cz = Math.floor(z), wall = isWall(map, cx, cz); let d = 2.4;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { if (isWall(map, cx + a, cz + b) === wall) continue; const px = Math.max(cx + a, Math.min(x, cx + a + 1)), pz = Math.max(cz + b, Math.min(z, cz + b + 1)); d = Math.min(d, Math.hypot(x - px, z - pz)); }
    F[j * nx + i] = wall ? d : -d;
  }
  // 모서리를 둥글게: 두어 번 흐린다
  const G = new Float32Array(F.length); for (let r = 0; r < Math.round(0.34 / H); r++) { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= nx || z >= nz) continue; const k = a && b ? 1 : a || b ? 2 : 4; s += F[z * nx + x] * k; n += k; } G[j * nx + i] = s / n; } F.set(G); }
  const at = (x, z) => { const u = Math.min(nx - 1.001, Math.max(0, (x + 0.5) / H)), v = Math.min(nz - 1.001, Math.max(0, (z + 0.5) / H)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + nx] * (1 - a) + F[k + nx + 1] * a) * b; };
  return { F, nx, nz, at };
}
/**
 * 굴을 만든다. faces = 광맥 면 [{ x, z, dx, dz }] (벽 경계 가운데와 벽 쪽 방향. seam.mjs의 spotOf가 준 것이면 광맥 띠로 잇는다), tall = 천장을 뚫어 올릴 자리 [{ x, z, r }]
 * 돌려주는 것: { geo, bands 광맥 띠가 지나는 벽 [{ type, over 다른 띠 위에 덧그리는 것인가, geo }], solid(x,y,z), top(x,z) }
 */
export function buildCave(map, { faces = [], tall = [], seed = 1, fine = 0.2, tint = [1, 1, 1] } = {}) {
  const H = fine, W2 = wallField(map, H), { nx, nz } = W2, Y0 = -0.4, TOP = 3.4, ny = Math.round((TOP - Y0) / H) + 1, sd = seed % 97;
  // 천장: 넓은 곳은 높고 좁은 굴은 낮다 (사람 키 1.08칸)
  const roof = (x, z, d) => { let y = 1.74 + 0.62 * st(0.35, 1.9, -d) + (noise3(x * 0.45 + sd, 3.1, z * 0.45) - 0.5) * 0.7; for (const t of tall) { const q = Math.hypot(x - t.x, z - t.z); if (q < t.r * 2) y += 3 * (1 - st(t.r * 0.8, t.r * 1.7, q)); } return y; };
  const rough = (x, y, z) => (noise3(x * 0.95 + sd, y * 1.15, z * 0.95) - 0.5) * 0.42 + (noise3(x * 2.6, y * 3.1 + sd, z * 2.6) - 0.5) * 0.20 + (noise3(x * 6.3, y * 6.9, z * 6.3 + sd) - 0.5) * 0.075;
  /** 바위 속이면 +, 빈 곳이면 - (거리 비슷한 값) */
  function field(x, y, z, near = true) {
    const d = W2.at(x, z); if (d > 1.1) return d; const lean = 0.52 * st(0.95, 2.1, y) - 0.10 * st(0.7, 0.0, y) + 0.04; let f = smax(d + lean, y - roof(x, z, d), 0.55);
    if (near && Math.abs(f) < 0.55) f += rough(x, y, z) * (0.55 + 0.45 * st(0.0, 0.6, y));
    // 바닥 언저리로 벽이 사람 다니는 자리까지 나오지 않게
    if (d < 0 && y < 1.15) f = Math.min(f, d + 0.16);
    for (const q of faces) {
      const rx = x - q.x, rz = z - q.z, dn = rx * q.dx + rz * q.dz; if (dn < -0.9 || dn > 1.1) continue; const al = Math.abs(rx * q.dz - rz * q.dx); if (al > 1.45) continue;
      const w = st(1.34, 0.84, al + (noise3(x * 1.4 + 3, y * 1.5 + sd, z * 1.4) - 0.5) * 0.5) * st(1.72, 1.22, y + (noise3(x * 1.5, 5.5, z * 1.5 + sd) - 0.5) * 0.6); if (w <= 0) continue;
      const hole = st(0.80, 0.64, al) * st(1.17, 1.02, y), rim = 0.08 + (noise3(x * 1.9 + 7, y * 2.1, z * 1.9) - 0.5) * 0.30; f = f * (1 - w) + (dn - (rim + (0.46 - rim) * hole)) * w;       // 막장: 면 자리는 창처럼 비운다. 면의 가장자리가 이 둘레에 이어 붙는다 (scene makeNode)
    }
    return f;
  }
  const V = new Float32Array(nx * nz * ny).fill(1), id = (i, k, j) => (j * nx + i) * ny + k;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (W2.F[j * nx + i] > 1.1) continue; const x = i * H - 0.5, z = j * H - 0.5; for (let k = 0; k < ny; k++) V[id(i, k, j)] = field(x, Y0 + k * H, z); }
  // 표면 그물: 부호가 바뀌는 칸마다 점 하나, 모서리마다 네모 하나
  const vi = new Int32Array(nx * nz * ny).fill(-1), P = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { if (W2.F[j * nx + i] > 1.35) continue; for (let k = 0; k < ny - 1; k++) {
    let neg = 0; for (let e = 0; e < 8; e++) { c[e] = V[id(i + (e & 1), k + ((e >> 1) & 1), j + (e >> 2))]; if (c[e] < 0) neg++; } if (!neg || neg === 8) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    vi[id(i, k, j)] = P.length / 3; P.push((i + x / n) * H - 0.5, Y0 + (k + y / n) * H, (j + z / n) * H - 0.5);
  } }
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c2 * 3 + 1], P[d * 3 + 1]) < -0.12) return; flip ? I.push(a, c2, b, a, d, c2) : I.push(a, b, c2, a, c2, d); };
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) for (let k = 0; k < ny - 1; k++) {
    const v0 = V[id(i, k, j)] < 0; if (i + 1 < nx && k > 0 && v0 !== V[id(i + 1, k, j)] < 0) quad(vi[id(i, k, j)], vi[id(i, k - 1, j)], vi[id(i, k - 1, j - 1)], vi[id(i, k, j - 1)], v0);
    if (v0 !== V[id(i, k + 1, j)] < 0) quad(vi[id(i, k, j)], vi[id(i, k, j - 1)], vi[id(i - 1, k, j - 1)], vi[id(i - 1, k, j)], v0);
    if (k > 0 && j + 1 < nz && v0 !== V[id(i, k, j + 1)] < 0) quad(vi[id(i, k, j)], vi[id(i - 1, k, j)], vi[id(i - 1, k - 1, j)], vi[id(i, k - 1, j)], v0);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  // 면이 빈 곳을 보게 되어 있는지 확인하고(뒤집혔으면 바꾼다) 구석을 어둡게
  const N = geo.attributes.normal; let bad = 0, tot = 0; for (let q = 0; q < N.count; q += 37) { const f1 = field(P[q * 3] + N.getX(q) * 0.15, P[q * 3 + 1] + N.getY(q) * 0.15, P[q * 3 + 2] + N.getZ(q) * 0.15, false); tot++; if (f1 > 0) bad++; }
  if (bad > tot / 2) { const a = geo.index.array; for (let q = 0; q < a.length; q += 3) { const t = a[q]; a[q] = a[q + 1]; a[q + 1] = t; } geo.computeVertexNormals(); }
  const C = new Float32Array(N.count * 3), M = geo.attributes.normal; for (let q = 0; q < N.count; q++) {
    const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2]; let o = 0; for (const [r, w] of [[0.22, 0.4], [0.5, 0.6]]) o += w * Math.min(1, Math.max(0, -field(x + M.getX(q) * r, y + M.getY(q) * r, z + M.getZ(q) * r, false) / r)); const s = 0.38 + 0.62 * o, g = s * (0.82 + 0.30 * noise3(x * 0.7, y * 0.9, z * 0.7)); const damp = 0.72 + 0.28 * st(-0.05, 0.5, y);
    C[q * 3] = tint[0] * g * damp; C[q * 3 + 1] = tint[1] * g * damp; C[q * 3 + 2] = tint[2] * g * damp;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.computeBoundingSphere();
  // 광맥 띠: 길은 이미 잰 칸 사이를 보간한 값으로 찾는다 (수만 번 물어 제대로 재면 느리다). 띠가 지나는 세모만 떼어 띠 재질로 그리니 그리는 양은 그대로다
  const lies = (x, y, z) => { const a = Math.min(nx - 1.001, Math.max(0, (x + 0.5) / H)), b = Math.min(ny - 1.001, Math.max(0, (y - Y0) / H)), c2 = Math.min(nz - 1.001, Math.max(0, (z + 0.5) / H)), i = a | 0, k = b | 0, j = c2 | 0, u = a - i, v = b - k, w = c2 - j, p = (j * nx + i) * ny + k, q = p + ny, r = p + nx * ny, s = r + ny, m = 1 - v, n = 1 - u; return ((V[p] * m + V[p + 1] * v) * n + (V[q] * m + V[q + 1] * v) * u) * (1 - w) + ((V[r] * m + V[r + 1] * v) * n + (V[s] * m + V[s + 1] * v) * u) * w; };
  const spots = faces.filter((q) => q.ends), bands = []; if (spots.length) {
    const cut = seamSkin({ P, N: M.array, I: geo.index.array }, seamNet({ F: lies, w: map.w, h: map.h, tall }, spots, seed)); geo.setIndex(cut.rest);
    for (const b of cut.bands) {
      const g = new THREE.BufferGeometry(), n = b.id.length, take = (A) => { const R = new Float32Array(n * 3); for (let q = 0; q < n; q++) for (let e = 0; e < 3; e++) R[q * 3 + e] = A[b.id[q] * 3 + e]; return new THREE.BufferAttribute(R, 3); };
      g.setAttribute('position', take(P)); g.setAttribute('normal', take(M.array)); g.setAttribute('color', take(C)); g.setAttribute('aBa', new THREE.Float32BufferAttribute(b.a, 4)); g.setAttribute('aBb', new THREE.Float32BufferAttribute(b.b, 4)); g.setAttribute('aBk', new THREE.Float32BufferAttribute(b.k, 2)); g.setIndex(b.index); g.computeBoundingSphere(); bands.push({ type: b.type, over: b.over, geo: g });
    }
  }
  /** 벽 쪽(dx,dz)으로 나아가 굴 겉에 닿는 거리 (막장 구멍은 메운 셈 친다). 벽 경계(0.05)에 가장 가까운 겉을 고른다. 온통 바위 속이면 0.12(묻힘), 모서리 너머 빈 곳이면 0.9 */
  const reach = (q, al, y) => {
    const ox = q.x + q.dz * al, oz = q.z - q.dx * al, f = (t) => field(ox + q.dx * t, y, oz + q.dz * t); let best = null, a = f(-0.6), open = a <= 0;
    for (let t = -0.52; t < 0.92; t += 0.08) { const v = f(t); if (a <= 0 && v > 0 && (best === null || Math.abs(t - 0.09) < Math.abs(best - 0.09))) best = t; if (v <= 0) open = true; a = v; }
    if (best === null) return open ? 0.9 : 0.12; let lo = best - 0.08, hi = best; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; } return hi;
  };
  return { geo, bands, reach, solid: (x, y, z) => y > TOP - 0.1 || field(x, y, z, false) > -0.06, top: (x, z) => roof(x, z, W2.at(x, z)), field, dist: W2.at };
}
