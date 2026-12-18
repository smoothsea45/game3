// 의식주 — 광석 막장의 바위 조각(켜·조각) 규칙 (순수 함수, sim·digface가 같이 쓴다)
// 막장 겉은 켜(layer)가 겹쳐 쌓인 바위다. 켜마다 바위가 다각형 조각(보로노이 칸)으로 나뉜다.
// 곡괭이에 맞을수록 조각 경계를 따라 금이 자라고(그려지는 금 = 조각 경계), 다 갈라지면 그 조각이 통째로 떨어져
// 그 자리가 켜 두께만큼 패인다. 깊은 켜일수록 두껍고 조각이 크다(처음엔 작은 조각, 들어갈수록 큰 덩어리).
import { FACE } from './data.mjs';

export const LAYER = { t0: 0.02, tk: 0.007, tmax: 0.05, g0: 0.045, gk: 0.012, gmax: 0.12 };
export const layerT = (k) => Math.min(LAYER.tmax, LAYER.t0 + LAYER.tk * k);
export const layerG = (k) => Math.min(LAYER.gmax, LAYER.g0 + LAYER.gk * k);
// LZ[k] = k번째 켜 윗면 깊이(m). 마지막 켜 윗면이 더 들어갈 수 없는 깊이(FACE.maxDig)
export const LZ = [0];
while (LZ[LZ.length - 1] + layerT(LZ.length - 1) < FACE.maxDig) LZ.push(+(LZ[LZ.length - 1] + layerT(LZ.length - 1)).toFixed(4));
export const NL = LZ.length - 1;   // 떨어질 수 있는 켜 수 (NL번째는 바닥 암반)

const ih = (a, b, c, d) => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647 + d * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const fragKey = (k, i, j) => k * 1000000 + (i + 100) * 1000 + (j + 100);
// 조각 씨앗 자리(면 좌표 m)
export function seedAt(s, k, i, j) {
  const g = layerG(k);
  return [(i + 0.15 + 0.7 * ih(s, k, i, j)) * g, (j + 0.15 + 0.7 * ih(s + 7, k, j, i)) * g];
}
// (x, y)가 든 k켜 조각: 가장 가까운 씨앗 (i, j)와 경계까지 거리 e(m), 이웃 조각 (i2, j2)
const out = { i: 0, j: 0, i2: 0, j2: 0, e: 0 };
export function cellOf(s, x, y, k) {
  const g = layerG(k), ci = Math.floor(x / g), cj = Math.floor(y / g);
  let d1 = 1e9, d2 = 1e9, ax = 0, ay = 0, bx = 0, by = 0, i1 = 0, j1 = 0, i2 = 0, j2 = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = ci + di, j = cj + dj;
    const sx = (i + 0.15 + 0.7 * ih(s, k, i, j)) * g, sy = (j + 0.15 + 0.7 * ih(s + 7, k, j, i)) * g;
    const d = (sx - x) ** 2 + (sy - y) ** 2;
    if (d < d1) { d2 = d1; bx = ax; by = ay; i2 = i1; j2 = j1; d1 = d; ax = sx; ay = sy; i1 = i; j1 = j; }
    else if (d < d2) { d2 = d; bx = sx; by = sy; i2 = i; j2 = j; }
  }
  out.i = i1; out.j = j1; out.i2 = i2; out.j2 = j2;
  out.e = (d2 - d1) / (2 * Math.hypot(bx - ax, by - ay) || 1);   // 두 씨앗 사이 수직 이등분선까지 거리
  return out;
}
// 조각 상태: 떨어진 조각 gone, 금 dmg (0~1, 1이면 떨어짐)
export function fragState(f) {
  if (!f.fr) f.fr = { s: Math.floor((f.vein.ph * 1e4) % 1e6) + 11, gone: {}, dmg: {} };
  return f.fr;
}
// (x, y)에서 드러난 켜 번호 (그 위 켜 조각들은 다 떨어졌다)
export function layerAt(f, x, y) {
  const fr = f.fr;
  let k = 0;
  while (k < NL) {
    const c = cellOf(fr.s, x, y, k);
    if (!fr.gone[fragKey(k, c.i, c.j)]) break;
    k++;
  }
  return k;
}
export const fragDepth = (f, x, y) => LZ[layerAt(f, x, y)];
// 조각 다각형(볼록): 둘레 이웃 씨앗들과의 이등분선으로 큰 사각형을 잘라 낸다
export function fragPoly(s, k, i, j) {
  const g = layerG(k), [cx, cy] = seedAt(s, k, i, j);
  let poly = [[cx - 2 * g, cy - 2 * g], [cx + 2 * g, cy - 2 * g], [cx + 2 * g, cy + 2 * g], [cx - 2 * g, cy + 2 * g]];
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    if (!di && !dj) continue;
    const [nx, ny] = seedAt(s, k, i + di, j + dj);
    const mx = (cx + nx) / 2, my = (cy + ny) / 2, vx = nx - cx, vy = ny - cy;
    const side = (p) => (p[0] - mx) * vx + (p[1] - my) * vy;   // < 0 이면 내 쪽
    const res = [];
    for (let a = 0; a < poly.length; a++) {
      const p = poly[a], q = poly[(a + 1) % poly.length], sp = side(p), sq = side(q);
      if (sp <= 0) res.push(p);
      if ((sp < 0) !== (sq < 0)) { const t = sp / (sp - sq); res.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    poly = res;
    if (poly.length < 3) break;
  }
  return { cx, cy, poly };
}
// 금 그림 한 점: 조각 경계까지 거리 e(m)와 그 경계 금의 세기 s(0~1). 화면은 거리로 선을 그려 확대해도 또렷하다.
// 금은 드러난 켜의 조각 경계에만 있고(떨어질 조각 = 보이는 금), 금 간 만큼 경계를 따라 마디마디 이어진다.
// 떨어져 나간 조각 자리의 가장자리(턱)도 깨진 경계로 그린다.
export const CRACK_E = 0.008;   // 이 거리 밖은 금 없음
const cf = { e: 1, s: 0 };
export function crackField(f, x, y) {
  const fr = f.fr;
  cf.e = 1; cf.s = 0;
  const k = layerAt(f, x, y);
  if (k >= NL) return cf;
  const c = cellOf(fr.s, x, y, k);
  if (c.e > CRACK_E) return cf;
  cf.e = c.e;
  if (fr.gone[fragKey(k, c.i2, c.j2)]) { cf.s = 0.85; return cf; }
  const dm = Math.max(fr.dmg[fragKey(k, c.i, c.j)] || 0, fr.dmg[fragKey(k, c.i2, c.j2)] || 0);
  if (dm <= 0.05) return cf;
  const n = 0.5 + 0.5 * Math.sin(x * 157.3 + Math.sin(y * 91.7) * 2.3) * Math.cos(y * 133.1 + Math.sin(x * 71.9) * 2.1);
  cf.s = Math.max(0, Math.min(1, (dm * 1.35 - n) / 0.12)) * (0.45 + 0.55 * dm);
  return cf;
}
// 금이 보이는 정도(0~1): 시험·간단한 쓰임용
export function crackAt(f, x, y) {
  const c = crackField(f, x, y);
  const w = 0.0012 + 0.0012 * c.s;
  return c.s * Math.max(0, Math.min(1, 1 - (c.e - w) / 0.0008));
}
// 조각마다 질긴 정도가 조금씩 다르다 (한꺼번에 우수수 떨어지지 않게)
export const fragTough = (s, k, i, j) => 0.7 + 0.7 * ih(s + 31, k, i, j);
