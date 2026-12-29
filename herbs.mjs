// 의식주 — 들나물·버섯·뿌리 규칙 (순수: 한 포기씩 다룬다. 기력·숙련·바구니는 gather.mjs)
// 포기 자리 x·z는 마을 칸 좌표, 포기 안의 치수는 미터(x 동쪽, y 위, z 남쪽). 생김새는 씨앗에서 늘 같게 나온다
//   포기 h = { id, k: 종류, x, z, ry, seed, gen: 몇 번째로 난 것, got: 딴 낱개 번호들, wait: 다시 나기까지(일) | 0, age: 버섯이 돋은 지(일) }
import { HERBS, HERB, KILN } from './data.mjs';
import { rng, hash } from './world.mjs';
import { FOREST_AREA, nearYard } from './forest.mjs';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const r3 = (x) => Math.round(x * 1000) / 1000;
export const isRoot = (h) => HERBS[h.k].how === 'dig';

// ---- 자리 ----
// 람피온(doraji): 볕 드는 풀밭 (마을 안팎의 빈 풀밭 가운데 몇 곳)
const MEADOW = [[8.7, 7.7], [1.7, 17.4], [16.4, 13.6], [22.4, 17.4], [25.0, 8.9], [32.2, 8.8], [24.9, 13.3], [32.4, 13.6], [9.7, 17.6]];
/** 숲과 풀밭에 난 포기들. trees = 숲 나무 (둥치에 겹치지 않게) */
export function genHerbs(seed, trees) {
  const r = rng(hash(seed, 0x4e2b)), A = FOREST_AREA, out = [];
  const dt = (x, z) => trees.reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.z - z) - t.dia / 2), 9), dh = (x, z) => out.reduce((m, h) => Math.min(m, Math.hypot(h.x - x, h.z - z)), 9);
  const ok = (x, z, lo, hi, gap) => { const d = dt(x, z); return d > lo && d < hi && dh(x, z) > gap && !(Math.abs(x - 12) < 1.35 && z < 28) && Math.hypot(x - KILN.x, z - KILN.z) > 2.7 && !nearYard(x, z); };
  const add = (k, x, z, ry = r() * 6.283) => out.push({ id: out.length + 1, k, x: r3(x), z: r3(z), ry: r3(ry), seed: hash(seed, 0x4e2b, out.length), gen: 0, got: [], wait: 0 });
  const strew = (k, n, lo, hi, gap, near = 99) => { for (let t = 0, m = 0; m < n && t < 900; t++) { const x = A.x0 + 0.5 + r() * (A.x1 - A.x0 - 1), z = A.z0 + 0.3 + r() * (Math.min(near, A.z1 - A.z0) - 1.3); if (!ok(x, z, t < 700 ? lo : 0.45, hi, t < 700 ? gap : 1.0)) continue; add(k, x, z); m++; } };
  strew('pyogo', 3, 0.95, 9, 3.2);
  strew('gosari', 2, 1.05, 9, 1.7, 6); strew('gosari', 3, 1.0, 9, 1.8);
  strew('chwi', 4, 0.5, 1.25, 1.6);
  strew('deodeok', 3, 0.95, 9, 1.7);      // 파스닙은 볕을 좋아한다: 나무 그늘에서 떨어진 빈터
  const M = MEADOW.map((p) => [r(), p]).sort((a, b) => a[0] - b[0]).slice(0, 4); for (const [, [x, z]] of M) add('doraji', x + (r() - 0.5) * 0.3, z + (r() - 0.5) * 0.3);
  // 버섯은 비가 와야 돋는다. 첫날은 며칠 전 비로 한 곳에 나 있다
  let first = true; for (const h of out) if (h.k === 'pyogo') { h.wait = first ? 0 : 1; h.age = first ? 1 : 0; first = false; }
  return out;
}
/** 직조 마당이 들어선 자리에 났던 람피온을 옮긴다 (저장 19판) */
export function moveOld(L) { for (const h of L || []) for (const [a, b] of [[[2.1, 6.6], MEADOW[0]], [[1.7, 13.6], MEADOW[1]]]) if (h.k === 'doraji' && Math.hypot(h.x - a[0], h.z - a[1]) < 0.5) { h.x = r3(h.x - a[0] + b[0]); h.z = r3(h.z - a[1] + b[1]); } }
/** 장작터 자리에 났던 포기를 가까운 빈 데로 옮긴다 (저장 20판) */
export function moveAside(L, trees) {
  const A = FOREST_AREA, free = (h, x, z) => x > A.x0 + 0.4 && x < A.x1 - 0.4 && z > A.z0 + 0.2 && z < A.z1 - 0.4 && !nearYard(x, z) && Math.hypot(x - KILN.x, z - KILN.z) > 2.7 && !(Math.abs(x - 12) < 1.35 && z < 28) && trees.every((t) => Math.hypot(t.x - x, t.z - z) - t.dia / 2 > 0.45) && L.every((o) => o === h || Math.hypot(o.x - x, o.z - z) > 1);
  for (const h of L || []) if (nearYard(h.x, h.z)) look: for (let d = 0.5; d < 9; d += 0.3) for (let a = 0; a < 16; a++) { const x = h.x + Math.cos(a * 0.3927) * d, z = h.z + Math.sin(a * 0.3927) * d; if (free(h, x, z)) { h.x = r3(x); h.z = r3(z); break look; } }
}
/** 지금 딸 것이 있나 */
export const ready = (h) => !h.wait && left(h) > 0;
export const left = (h) => (isRoot(h) ? 1 : piecesOf(h).filter((p) => !p.bud).length) - h.got.filter((i) => i >= 0).length;

// ---- 생김새 ----
const memo = new Map();
const recall = (h, f) => { const key = `${h.k}:${h.seed}:${h.gen}:${h.age || 0}`; let v = memo.get(key); if (!v) { if (memo.size > 200) memo.clear(); memo.set(key, v = f(rng(hash(h.seed, h.gen, 7)))); } return v; };
/** 낱개(순·잎·갓). 아스파라거스 gosari {x,z,h 키,la 기운 쪽,lm 기운 정도,tough 질긴 밑동 비율} · 마늘냉이 chwi {a 돌려난 각,len 잎자루,size 잎,up 선 정도,old 0 어림~1 쇰} · 느타리 pyogo {u 통나무 따라,th 둘레 각,size 갓 지름,open 핀 정도} */
export function piecesOf(h) {
  return recall(h, (r) => {
    const out = [];
    if (h.k === 'gosari') {
      const n = 5 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.8, d = 0.04 + 0.15 * Math.sqrt((i + r() * 0.6) / n), H = 0.20 + 0.17 * r(); out.push({ x: r3(Math.cos(a) * d), z: r3(Math.sin(a) * d), h: r3(H), la: r3(a + (r() - 0.5)), lm: r3(0.05 + r() * 0.12), tough: r3(clamp(0.14 + (H - 0.20) * 1.5 + r() * 0.12, 0.12, 0.52)), tw: r3(r() * 6.28) }); }
    } else if (h.k === 'chwi') {
      const n = 8 + Math.floor(r() * 3); out.push({ bud: true, a: r3(r() * 6.283), len: 0.05, size: 0.03, up: 1.3, old: 0 });      // 가운데 꽃대: 남겨야 씨가 앉아 또 난다
      for (let i = 0; i < n; i++) { const k = i / (n - 1), old = clamp(k * 0.95 + (r() - 0.5) * 0.25, 0, 1); out.push({ a: r3(i * 2.4 + r() * 0.5), len: r3(0.07 + 0.075 * k + r() * 0.02), size: r3(0.048 + 0.045 * k + r() * 0.012), up: r3(1.15 - 0.75 * k + r() * 0.12), old: r3(old) }); }
    } else if (h.k === 'pyogo') {
      // 느타리: 두 무리가 통나무의 두 옆으로 켜켜이 포개진다 (t = 위에서 몇 번째 켜)
      const n = 5 + Math.floor(r() * 4), age = h.age || 1, sd = r() < 0.5 ? -1 : 1, c = [-0.24 + (r() - 0.5) * 0.14, 0.24 + (r() - 0.5) * 0.14];
      for (let i = 0; i < n; i++) { const w = i % 2, t = i >> 1, big = 0.75 + 0.5 * r(), open = clamp(0.10 + age * 0.30 + (r() - 0.5) * 0.28, 0.08, 1.15); out.push({ u: r3(c[w] + (t % 2 ? 0.046 : -0.040) + (r() - 0.5) * 0.024), th: r3((w ? sd : -sd) * (0.30 + 0.29 * t + (r() - 0.5) * 0.08)), size: r3(0.085 * big * (0.42 + 0.62 * Math.min(1, open))), open: r3(open), tw: r3(r() * 6.28) }); }
    }
    return out;
  });
}
/** 느타리 무리 사이에 갓 돋은 어린 것: 너무 잘아 두고 온다 (그리기용) */
export function budsOf(h) { const P = piecesOf(h), r = rng(hash(h.seed, h.gen, 31)), out = []; for (const w of [0, 1]) { const Q = P.filter((_, i) => i % 2 === w), c = Q.reduce((a, p) => a + p.u, 0) / Q.length, s = Q[0].th < 0 ? -1 : 1; for (let i = 0; i < 4; i++) out.push({ u: r3(c + (i % 2 ? 1 : -1) * (0.075 + 0.035 * r())), th: r3(s * (0.24 + 0.24 * i + 0.1 * r())), size: r3(0.014 + 0.012 * r()), open: 0.10, tw: r3(r() * 6.28) }); } return out; }
/** 곁에 남은 것이 선 자리(m, 포기 가운데에서): 아스파라거스의 지난해 마른 줄기 · 꽃 핀 이태째 파스닙. 없으면 null */
export function mateOf(h) { if (h.k !== 'gosari' && h.k !== 'deodeok') return null; const a = (hash(h.seed, 29) % 6283) / 1000, d = h.k === 'gosari' ? 0.20 : 0.44; return { x: r3(Math.cos(a) * d), z: r3(Math.sin(a) * d), a }; }
/** 뿌리 {L 길이, R 굵기, pts: [{x,y,z,r}] (머리부터 끝까지), hair: 잔뿌리} */
export const NP = 18;
export function rootOf(h) {
  return recall({ ...h, k: h.k + '~' }, (r) => {
    const dd = h.k === 'deodeok', big = 0.72 + r() * 0.5, L = (dd ? 0.195 : 0.215) * (0.85 + r() * 0.3) * Math.sqrt(big), R = (dd ? 0.0275 : 0.0215) * big, a0 = r() * 6.283, turn = (r() - 0.5) * 1.3, dive = 0.62 + r() * 0.42, pts = [];
    let x = 0, y = -0.022, z = 0;
    for (let i = 0; i < NP; i++) { const t = i / (NP - 1), a = a0 + turn * t, e = dive + 0.35 * Math.sin(t * 2.6), s = i ? L / (NP - 1) : 0; x += Math.cos(a) * Math.cos(e) * s; z += Math.sin(a) * Math.cos(e) * s; y -= Math.sin(e) * s; const fat = dd ? Math.min(1, 0.42 + t * 4.2) * Math.pow(1 - t, 0.62) : Math.min(1, 0.5 + t * 4) * Math.pow(1 - t, 0.85); pts.push({ x: r3(x), y: r3(y), z: r3(z), r: Math.round(R * (0.10 + 0.90 * fat) * 1e4) / 1e4 }); }
    const hair = []; for (let i = 0; i < 9; i++) hair.push({ t: r3(0.2 + r() * 0.75), a: r3(r() * 6.283), L: r3(0.03 + r() * 0.05) });
    // 무게: 부피 × 1.05g/cm³ (뿌리채소는 물보다 조금 무겁다). 그림을 1.25배쯤 키웠으니 무게는 제 크기만큼만 친다 (0.55)
    let v = 0; for (let i = 1; i < NP; i++) v += Math.PI * ((pts[i].r + pts[i - 1].r) / 2) ** 2 * (L / (NP - 1)); return { L: r3(L), R: r3(R), pts, hair, g: Math.round(v * 1.05e6 * 0.55) };
  });
}

// ---- 손으로 따기 ----
// 누르고 있으면 힘이 1초에 1씩(손놀림만큼 빠르게) 는다. need를 넘기면 떨어진다. 다 안 됐을 때 놓으면 도로 돌아간다(벌 없음)
/** 낱개 i를 u(아스파라거스: 쥔 높이 0 밑동~1 끝)에서 떼는 데 드는 힘 */
export function pickNeed(h, i, u = 0.6) {
  const p = piecesOf(h)[i]; if (!p) return Infinity; const how = HERBS[h.k].how;
  if (how === 'snap') return u >= p.tough ? 0.30 + 0.22 * (1 - u) : 0.62 + 2.1 * (p.tough - u) / p.tough;      // 연한 데는 똑, 질긴 밑동은 휘기만 한다
  if (how === 'leaf') return p.bud ? 0.9 : 0.16 + 0.16 * p.old;
  return 0.42 + 0.30 * Math.min(1, p.open);
}
/** 떼어 낸다 → { g 무게, q 상태 0~1, bud } */
export function pickPiece(h, i, u = 0.6) {
  const p = piecesOf(h)[i], H = HERBS[h.k]; if (!p || h.wait || h.got.includes(i)) return null; h.got.push(i); let g, q;
  if (H.how === 'snap') { const len = 1 - u; g = H.g * (p.h / 0.32) * len / 0.72; q = len > 0 ? (1 - Math.max(u, p.tough)) / len : 0; }
  else if (H.how === 'leaf') { g = H.g * (p.size / 0.09) ** 2; q = p.bud ? 1 : 1 - Math.max(0, p.old - 0.55) * 1.3; }
  else { g = H.g * (p.size / 0.085) ** 2; q = p.open > 1 ? 0.35 : 1 - Math.abs(p.open - 0.65) * 0.9; }
  return { g: Math.max(1, Math.round(g)), q: Math.round(clamp(q, 0.1, 1) * 100) / 100, bud: !!p.bud };
}
/** 일을 마치고 일어선다: 얼마나 남겼나에 따라 다시 나는 날이 다르다 */
export function leave(h) {
  if (!h.got.length || h.wait) return; const W = HERBS[h.k].wait;
  if (isRoot(h)) h.wait = W[1]; else if (h.k === 'pyogo') { if (left(h) <= 0) h.wait = 1; } else { const all = piecesOf(h).length, spare = left(h); h.wait = h.got.includes(0) && h.k === 'chwi' || spare < Math.ceil(all * 0.2) ? W[1] : W[0]; }
}
/** 하룻밤이 지났다. wet = 어제오늘 비·안개로 축축했나 */
export function nightOver(h, wet) {
  if (h.k === 'pyogo') {
    if (h.wait) { if (wet) { h.wait = 0; h.age = 1; h.gen++; h.got = []; } } else if (++h.age > HERB.rainFor) { h.wait = 1; h.age = 0; h.got = []; }
    return;
  }
  if (!h.wait && h.got.length) leave(h);      // 뜯다 만 채로 하루가 갔다
  else if (h.wait && --h.wait <= 0) { h.wait = 0; h.gen++; h.got = []; }
  if (h.pit && h.wait) delete h.pit;      // 파헤친 자리는 메워진다
}

// ---- 괭이질: 포기 둘레의 흙 ----
const N = HERB.grid, W = HERB.span, C = W / N;
export const newPit = () => ({ d: new Array(N * N).fill(0), hurt: [], n: 0, cut: NP });      // d = 땅겉에서 판 깊이(m, 쌓이면 음수), hurt = 뿌리에 난 상처 [{i, s}], cut = 여기부터 아래는 끊겨 나갔다
const cell = (v) => (v + W / 2) / C - 0.5;
/** 판 깊이 (m) */
export function depthAt(pit, x, z) {
  const fx = clamp(cell(x), 0, N - 1.001), fz = clamp(cell(z), 0, N - 1.001), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, d = pit.d, k = j * N + i;
  return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + N] * (1 - a) + d[k + N + 1] * a) * b;
}
/** 뿌리 마디마다 드러난 정도 0~1 */
export function rootOpen(pit, root) {
  return root.pts.map((p) => { const d = (depthAt(pit, p.x, p.z) * 2 + depthAt(pit, p.x + p.r, p.z) + depthAt(pit, p.x - p.r, p.z) + depthAt(pit, p.x, p.z + p.r) + depthAt(pit, p.x, p.z - p.r)) / 6; return clamp((p.y + p.r + d) / (2 * p.r), 0, 1); });
}
/** 뿌리를 문 흙 (0 = 다 드러남 ~ 1 넘게 = 깊이 묻힘). 굵고 깊은 데일수록 세게 문다 */
export function rootHold(pit, root) {
  const ex = rootOpen(pit, root); let a = 0, b = 0; for (let i = 0; i < pit.cut; i++) { const p = root.pts[i]; a += (1 - ex[i]) * p.r * (1 + 3 * Math.max(0, -p.y - depthAt(pit, p.x, p.z))); b += p.r; } return b ? a / b : 0;
}
/** 괭이 한 번: (x, z)를 찍어 몸 쪽(hero, m)으로 당긴다. pw 힘 0~1, k 괭이·손놀림 → { v 파낸 부피(L), hit 뿌리에 닿음 0~1, i 닿은 마디, cut 끊김 } */
export function hoe(pit, root, x, z, pw, hero, k = 1) {
  const dl = Math.hypot(hero[0] - x, hero[1] - z) || 1, ux = (hero[0] - x) / dl, uz = (hero[1] - z) / dl, d0 = depthAt(pit, x, z), D = pit.d;
  const e = lerp(HERB.scoop[0], HERB.scoop[1], pw) * k / (1 + Math.max(0, d0) * 1.6), L = HERB.len * (0.75 + 0.25 * pw), hw = HERB.half;
  const blade = (a) => d0 + e * (a < 0 ? Math.max(0, 1 + a / 0.035) : 1 - 0.7 * (a / L));      // 날 끝이 지나는 깊이: 콱 박혔다가 당기며 얕아진다
  // 뿌리에 닿나
  let hit = 0, at = -1; for (let i = 0; i < pit.cut; i++) { const p = root.pts[i], vx = p.x - x, vz = p.z - z, a = vx * ux + vz * uz, b = Math.abs(vx * uz - vz * ux); if (a < -0.02 || a > L * 0.8 || b > hw * 0.8) continue; const pen = blade(a) + p.y + p.r; if (pen > 0.001) { const h = clamp(pen / (p.r * 1.5), 0, 1); if (h > hit) { hit = h; at = i; } } }
  let v = 0; const m = Math.ceil((L + 0.05) / C) + 1, ci = Math.round(cell(x + ux * L / 2)), cj = Math.round(cell(z + uz * L / 2));
  for (let j = Math.max(0, cj - m); j <= Math.min(N - 1, cj + m); j++) for (let i = Math.max(0, ci - m); i <= Math.min(N - 1, ci + m); i++) {
    const px = (i + 0.5) * C - W / 2, pz = (j + 0.5) * C - W / 2, vx = px - x, vz = pz - z, a = vx * ux + vz * uz, b = Math.abs(vx * uz - vz * ux) / hw; if (a < -0.035 || a > L || b >= 1) continue;
    let to = lerp(d0 > 0 ? Math.min(d0, D[j * N + i]) : D[j * N + i], blade(a), 1 - b * b * b); for (let q = 0; q < pit.cut; q++) { const p = root.pts[q]; if ((p.x - px) ** 2 + (p.z - pz) ** 2 < (p.r * 1.3) ** 2) to = Math.min(to, -(p.y + p.r) + p.r * 0.7); }      // 날은 뿌리를 타고 넘는다
    const c = clamp(to - D[j * N + i], 0, e * 1.7); if (c > 0) { D[j * N + i] += c; v += c * C * C; }
  }
  // 파낸 흙은 몸 쪽 옆으로 쌓인다
  const side = pit.n++ % 2 ? 1 : -1, hl = Math.hypot(hero[0], hero[1]) || 1, sa = Math.atan2(hero[1] / hl, hero[0] / hl) + side * (0.75 + 0.25 * Math.sin(pit.n * 1.7)), mx = Math.cos(sa) * 0.275, mz = Math.sin(sa) * 0.275, top = v * 0.42 / (Math.PI * 0.075 * 0.075);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const px = (i + 0.5) * C - W / 2, pz = (j + 0.5) * C - W / 2, q = ((px - mx) ** 2 + (pz - mz) ** 2) / (0.075 * 0.075); if (q < 4) D[j * N + i] = Math.max(-0.075, D[j * N + i] - top * Math.exp(-q)); }
  slump(pit);
  // 상처: 살살 긁으면 흠집, 힘껏 찍으면 끊긴다
  let cut = false; if (hit > 0) { const s = clamp((pw - 0.30) * 1.5, 0, 1) * hit; if (s > 0.05) { pit.hurt.push({ i: at, s: r3(s) }); if (s > 0.66 && at > 2) { cut = true; pit.cut = Math.min(pit.cut, at); } } }
  return { v: Math.round(v * 1e5) / 100, hit: r3(hit), i: at, cut };
}
/** 이 힘으로 찍으면 눈에 보이는(드러난) 뿌리가 다칠까 0~1. 묻혀 안 보이는 뿌리는 모른다 */
export function hoeRisk(pit, root, x, z, pw, hero, k = 1) {
  const s = clamp((pw - 0.30) * 1.5, 0, 1); if (!s || !pit) return 0; const ex = rootOpen(pit, root), dl = Math.hypot(hero[0] - x, hero[1] - z) || 1, ux = (hero[0] - x) / dl, uz = (hero[1] - z) / dl, d0 = depthAt(pit, x, z), e = lerp(HERB.scoop[0], HERB.scoop[1], pw) * k / (1 + Math.max(0, d0) * 1.6), L = HERB.len * (0.75 + 0.25 * pw); let hit = 0;
  for (let i = 0; i < pit.cut; i++) { if (ex[i] < 0.2) continue; const p = root.pts[i], vx = p.x - x, vz = p.z - z, a = vx * ux + vz * uz, b = Math.abs(vx * uz - vz * ux); if (a < -0.02 || a > L * 0.8 || b > HERB.half * 0.8) continue; const pen = d0 + e * (a < 0 ? Math.max(0, 1 + a / 0.035) : 1 - 0.7 * (a / L)) + p.y + p.r; hit = Math.max(hit, clamp(pen / (p.r * 1.5), 0, 1)); }
  return hit * s;
}
/** 비탈이 너무 가파르면 흙이 흘러내린다 */
export function slump(pit, times = 5) {
  const D = pit.d, lim = C * HERB.slope; for (let t = 0; t < times; t++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; for (const [di, dj] of [[1, 0], [0, 1]]) { if (i + di >= N || j + dj >= N) continue; const q = k + dj * N + di, df = D[k] - D[q]; if (Math.abs(df) > lim) { const m = (Math.abs(df) - lim) * 0.25 * Math.sign(df); D[k] -= m; D[q] += m; } } }
}
/** 뽑기: 힘 f(0~1)로 당긴다 → null 아직 | { whole, at 끊긴 마디 } */
export function pull(pit, root, f) {
  const hold = rootHold(pit, root); if (hold <= HERB.loose) return f >= 0.22 + hold ? { whole: true, at: pit.cut } : null; if (f < 0.97) return null;
  const ex = rootOpen(pit, root); let at = ex.findIndex((e, i) => i > 0 && e < 0.4); if (at < 0) at = pit.cut; return { whole: false, at: Math.min(pit.cut, Math.max(2, at + 2)) };
}
/** 뽑은 뿌리 → { g, q, whole } */
export function rootYield(h, pit, at) {
  const R = rootOf(h); let v = 0, all = 0; for (let i = 1; i < NP; i++) { const a = ((R.pts[i].r + R.pts[i - 1].r) / 2) ** 2; all += a; if (i < at) v += a; }
  const share = all ? v / all : 0, hurt = pit.hurt.reduce((a, b) => a + (b.i < at ? b.s : 0), 0), whole = at >= NP - 2;
  return { g: Math.max(1, Math.round(R.g * share)), q: Math.round(clamp((whole ? 1 : 0.72) - hurt * 0.22, 0.15, 1) * 100) / 100, whole };
}
export const cellSize = C;
