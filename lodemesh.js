// 의식주 — 채광 시험판의 바위 그물 (그리기만). 깨진 벽면과 떨어진 덩어리를 lode.mjs의 칸(다면체)에서 그대로 만든다
// 한 면은 그 면을 나눠 쓰던 두 칸에서 같은 식으로 잘게 나뉘어, 패인 자리와 떨어진 돌의 꼴이 들어맞는다
import * as R from './lode.mjs';
import { rng } from './world.mjs';

export const WID = 13;      // 꼭짓점 하나에 적는 수: 자리 3 · 바위 속 자리 3 · 바깥쪽 3 · 그늘 · 깨진 정도(0 겉 ~ 1 속, 2 틈의 벽) · 모서리까지 거리(m) · 모서리의 결(0~1 금, 음수 = 튀어나온 모서리)
const LONG = 0.026, FINE = 0.0085, JAG = 0.0022, JAGS = 0.013, PUFF = 0.055;      // 이보다 긴 변은 둘로, 겉에 닿은 변은 촘촘히 · 모서리의 잔굽이 · 면 가운데가 들고 나는 정도
const T3 = (() => { const r = rng(8123); return Float32Array.from({ length: 4096 * 3 }, () => r() * 2 - 1); })(), n3 = [0, 0, 0], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const place = (L, x, y, z) => { const p = R.bent(L, [x, y, z]); if (z > 1e-6) { R.noise3(T3, x / JAGS + 80, y / JAGS + 80, z / JAGS + 80, n3); p[0] += n3[0] * JAG; p[1] += n3[1] * JAG; p[2] = Math.max(0.0005, p[2] + n3[2] * JAG * Math.min(1, z / 0.02)); } return p; };
/** 면 하나를 잘게: Q 둘레 점, E 점마다 그 뒤 변의 번호, K 1 = 변의 중간, C 가운데 점. coarse = 떨어진 돌(긴 변만 나눈다) */
export function facet(L, f, coarse = false) {
  const P = f.P, m = P.length, Q = [], E = [], K = [];
  for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = !coarse && (f.nb === R.FRONT || f.T[i] === R.FRONT) ? Math.max(1, Math.ceil(l / FINE)) : Math.min(5, Math.max(1, Math.round(l / (coarse ? LONG * 1.7 : LONG)))); for (let q = 0; q < n; q++) { const t = q / n; Q.push(place(L, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)); E.push(i); K.push(q ? 1 : 0); } }
  // 가운데는 조금 들거나 눌린다 (어느 칸에서 보아도 같은 쪽으로)
  R.noise3(T3, f.x / 0.021 + 40, f.y / 0.021 + 40, f.z / 0.021 + 40, n3); const s = f.nb === R.FRONT ? 0 : n3[0] * PUFF * Math.sqrt(f.a) * (f.n[0] + f.n[1] * 0.31 + f.n[2] * 0.17 > 0 ? 1 : -1); return { Q, E, K, C: place(L, f.x + f.n[0] * s, f.y + f.n[1] * s, Math.max(0, f.z + f.n[2] * s)) };
}
const FLAT = 0.985;      // 이만큼 나란하면 한 면이 이어진 것: 그 사이에는 모서리가 없다
const A = [0, 0, 0], B = [0, 0, 0], D = [0, 0, 0];
/** 세모들을 적는다. to = 바위 속 자리 → 그릴 자리, tone(꼭짓점, 둘레 번호 또는 -1) = 그늘, line(변 번호) = 모서리의 결. 적은 꼭짓점 수를 돌려준다 */
export function write(out, o, g, { to, tone, line, cut }) {
  const { Q, E, C } = g, n = Q.length, w = g.W || Q.map((p) => to(p, [0, 0, 0])), c = g.O || to(C, [0, 0, 0]), tc = tone(C, -1); let v = o * WID;
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, p = w[j], q = w[k]; for (let i = 0; i < 3; i++) { A[i] = p[i] - c[i]; B[i] = q[i] - c[i]; } D[0] = A[1] * B[2] - A[2] * B[1]; D[1] = A[2] * B[0] - A[0] * B[2]; D[2] = A[0] * B[1] - A[1] * B[0];
    const l = Math.hypot(D[0], D[1], D[2]) || 1e-12, e = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1e-9, s = line(E[j]);
    for (let t = 0; t < 3; t++) { const a = t ? (t > 1 ? q : p) : c, r = t ? (t > 1 ? Q[k] : Q[j]) : C; for (let i = 0; i < 3; i++) { out[v + i] = a[i]; out[v + 3 + i] = r[i]; out[v + 6 + i] = D[i] / l; } out[v + 9] = t ? tone(r, t > 1 ? k : j) : tc; out[v + 10] = cut; out[v + 11] = t ? 0 : l / e; out[v + 12] = s; v += WID; }
  }
  return n * 3;
}
/** 꼭짓점마다 이웃한 칸이 얼마나 남아 둘러쌌나 → 그늘 (1 트임 ~ 0.6 구석) */
export function nook(L, f, g) {
  const m = f.T.length, on = f.T.map((t) => (t >= 0 && !R.isGone(L, t) ? 1 : 0)), all = on.reduce((s, v) => s + v, 0) / m;
  return (j) => (j < 0 ? 1 - 0.10 * all : g.K[j] ? 1 - 0.24 * on[g.E[j]] : 1 - 0.20 * (on[g.E[j]] + on[(g.E[j] + m - 1) % m]));
}

/** 그물 하나를 여럿이 나눠 쓴다: 꼭짓점 구역을 빌려 주고 돌려받고, 바뀐 구역만 넘긴다. wid = 꼭짓점 하나에 적는 수, parts = [이름, 수, 자리], step = 구역 크기의 눈금 */
function lots(THREE, mat, cap, wid, parts, step) {
  const data = new Float32Array(cap * wid), ib = new THREE.InterleavedBuffer(data, wid).setUsage(THREE.DynamicDrawUsage), geo = new THREE.BufferGeometry(); for (const [n, s, o] of parts) geo.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, s, o)); geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, mat), free = new Map(), dirty = []; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; let top = 0; const touch = (at, n) => dirty.push([at, n]);
  return {
    mesh, data, touch, get top() { return top; },
    /** 꼭짓점 n개 자리 → [처음, 크기]. 자리가 없으면 null */
    rent(n) { const s = Math.ceil(n / step) * step, l = free.get(s); if (l && l.length) return [l.pop(), s]; if (top + s <= cap) { top += s; return [top - s, s]; } let b = 0; for (const [k, v] of free) if (k > s && v.length && (!b || k < b)) b = k; return b ? [free.get(b).pop(), b] : null; },
    back(at, size) { data.fill(0, at * wid, (at + size) * wid); touch(at, size); if (!free.has(size)) free.set(size, []); free.get(size).push(at); },
    /** 흩어진 빈자리를 끝으로 모은다. list = 쓰고 있는 자리들 { at 처음, size 크기, use 쓰는 꼭짓점 } (자리가 앞당겨진다) */
    pack(list) { let t = 0; for (const e of list.sort((a, b) => a.at - b.at)) { if (e.at !== t) data.copyWithin(t * wid, e.at * wid, (e.at + e.size) * wid); e.at = t; e.size = Math.ceil(e.use / step) * step; t += e.size; } data.fill(0, t * wid, top * wid); free.clear(); top = t; touch(0, t); },
    clear() { free.clear(); data.fill(0, 0, top * wid); top = 0; },
    flush(all) { geo.setDrawRange(0, top); if (all) { ib.clearUpdateRanges(); ib.needsUpdate = true; dirty.length = 0; return; } if (!dirty.length) return; dirty.sort((a, b) => a[0] - b[0]); let [a, n] = dirty[0]; for (const [p, q] of dirty) { if (p <= a + n + 90) n = Math.max(n, p + q - a); else { ib.addUpdateRange(a * wid, n * wid); a = p; n = q; } } ib.addUpdateRange(a * wid, n * wid); ib.needsUpdate = true; dirty.length = 0; },
  };
}
const SHUT = [0.30, 0.007, 0.022];      // 맞붙은 면 사이의 틈은 어둡다: 가장 어두운 정도 · 어두워지는 깊이 m (벽 · 밀려 나온 돌: 나온 만큼은 빛을 받는다)
const PEEK = [0.03, 0.14];      // 틈으로 들여다보이는 깊이 m: 갓 벌어졌을 때 · 다 나왔을 때 더해지는 깊이. 그보다 깊은 면은 보이지 않아 그리지 않는다
/** 깨진 벽면: 남은 칸이 빈 데로 드러낸 면을 모두 지닌다. up(칸) = 들뜬 한 몸의 번호 (0 = 벽): 한 몸과 그 둘레가 갈라선 면도 지니고, 셰이더가 번호대로 옮겨 그린다 */
export function createBroken(THREE, mat, cap) {
  const P = lots(THREE, mat, cap, WID, [['position', 3, 0], ['aRk', 3, 3], ['normal', 3, 6], ['aMix', 4, 9]], 9), faces = new Map(), byCell = new Map(), rims = new WeakMap(); let L = null, to = null, deep = null, sunk = null, up = null, lean = null, split = null;      // faces: '칸:이웃' → { c, f, g, at, size, gap 틈 속의 면인가 }
  const key = (c, nb) => c * 1e7 + nb;
  function drop(k) { const e = faces.get(k); if (!e) return; faces.delete(k); byCell.get(e.c.id).delete(k); P.back(e.at, e.size); }
  function paint(e) {
    const s = nook(L, e.f, e.g), i = up(e.c.id), shut = !R.isGone(L, e.f.nb), len = i ? SHUT[2] : SHUT[1];
    write(P.data, e.at, e.g, { cut: 1 + 4 * i, tone: (p, j) => { const w = j < 0 ? e.g.O : e.g.W[j]; return s(j) * deep(p, w) * (shut ? SHUT[0] + (1 - SHUT[0]) * Math.exp(-sunk(w) / len) : 1); }, line: (i) => { const t = e.f.T[i]; if (t < 0 || R.isGone(L, t)) return e.f.S[i] > FLAT ? 0 : -1; const h = e.c.F.find((q) => q.nb === t); return h ? split(e.c, h) : 0; } }); P.touch(e.at, e.size); e.raw = false;
  }
  /** 자리가 모자라면 틈 속의 면부터 비우고 빈자리를 한데 모은다: 잘게 흩어져 있으면 큰 면이 못 들어가 벽에 구멍이 난다. 빛이 새는 석영 틈 곁은 맨 나중에 */
  function room(n, gap) {
    const r = P.rent(n); if (r || gap) return r; let got = 0; const want = Math.max(n, cap * 0.05);
    for (const last of [false, true]) for (const [k, e] of faces) { if (got >= want) break; if (!e.gap || (e.c.solid < 1 || R.cellOf(L, e.f.nb).solid < 1) !== last) continue; got += e.size; drop(k); }
    P.pack([...faces.values()]); return P.rent(n);
  }
  function add(c, f, gap) { const k = key(c.id, f.nb), old = faces.get(k); if (old) { old.gap = gap; return; } const g = facet(L, f), use = g.Q.length * 3, r = room(use, gap); if (!r) return; g.W = g.Q.map((p) => to(p, [0, 0, 0])); g.O = to(g.C, [0, 0, 0]); const e = { c, f, g, at: r[0], size: r[1], use, gap, raw: true }; faces.set(k, e); if (!byCell.has(c.id)) byCell.set(c.id, new Set()); byCell.get(c.id).add(k); }
  /** 틈 속의 면을 그려야 하나: 들여다보이는 깊이까지만. 석영 틈 곁은 모두 그린다 (빠지면 등불 빛이 바위를 지나 틈 속에 샌다) */
  function peek(c, f) { if (c.solid < 1 || R.cellOf(L, f.nb).solid < 1) return true; let w = rims.get(f), s = 9; if (!w) rims.set(f, w = f.P.map((p) => to(p, [0, 0, 0]))); for (const p of w) s = Math.min(s, sunk(p)); return s < PEEK[0] + PEEK[1] * Math.max(lean(up(c.id)), lean(up(f.nb))); }
  /** 칸 하나가 보일 면을 맞춘다: 이웃이 빈 데이거나, 한쪽만 들떠 갈라선 자리 */
  function fit(id) { const c = R.cellOf(L, id), out = R.isGone(L, id), me = up(id); for (const f of c.F) { if (f.nb < 0) continue; const open = !out && R.isGone(L, f.nb), gap = !out && !open && up(f.nb) !== me && peek(c, f); if (open || gap) add(c, f, gap); else drop(key(id, f.nb)); } }
  const around = (ids) => { const on = new Set(ids); for (const id of ids) for (const f of R.cellOf(L, id).F) if (f.nb >= 0) on.add(f.nb); return on; };
  return {
    mesh: P.mesh, get count() { return faces.size; }, get top() { return P.top; }, cap,
    /** 새 막장: 이미 비었거나 들뜬 칸들의 둘레를 세운다 */
    set(l, fns) { L = l; ({ to, deep, sunk, up, lean, split } = fns); faces.clear(); byCell.clear(); P.clear(); for (const id of around([...Object.keys(L.gone).map(Number), ...fns.hollow, ...fns.hung])) fit(id); for (const e of faces.values()) paint(e); P.flush(true); },
    /** 떨어지거나 들뜬 칸들과, 다시 칠할 둘레 near(면) → 참. 자리가 모자라 비웠다가 다시 넣은 면(raw)은 멀어도 칠한다 */
    update(cells, near) { for (const id of around(cells)) fit(id); for (const e of faces.values()) if (e.raw || near(e)) paint(e); P.flush(false); },
  };
}
/** 들뜬 한 몸의 성한 겉: 벽의 겉에서 오려 낸 세모들. 한 몸마다 크기가 달라, 같은 크기의 쪽 여럿으로 나눠 담는다 (돌려받은 자리를 남김없이 다시 쓴다) */
const SKIN = 14, PAGE = 300;      // 자리 3 · 바위 속 자리 3 · 바깥쪽 3 · 빛깔 3 · 한 몸 번호 · 가장자리까지 거리(m)
export function createSkins(THREE, mat, cap) {
  const P = lots(THREE, mat, cap, SKIN, [['position', 3, 0], ['aRk', 3, 3], ['normal', 3, 6], ['color', 3, 9], ['aUp', 2, 12]], PAGE), at = new Map(), drop = (i) => { for (const r of at.get(i) || []) P.back(...r); at.delete(i); };
  return {
    mesh: P.mesh, get top() { return P.top; }, cap, drop, flush: P.flush, clear() { at.clear(); P.clear(); },
    /** 한 몸 i의 겉 V를 담는다. 자리가 모자라면 거짓 */
    put(i, V) { drop(i); const on = []; at.set(i, on); for (let o = 0; o < V.length; o += PAGE * SKIN) { const r = P.rent(PAGE); if (!r) { drop(i); return false; } on.push(r); P.data.set(V.subarray(o, o + PAGE * SKIN), r[0] * SKIN); P.touch(...r); } return true; },
  };
}
/** 볼록한 다각형으로 세모를 자른다: 꼭짓점 = [u, v, 세 꼭짓점의 몫 셋], line = [nx, ny, d] (n·p ≤ d) */
export function snip(P, line) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], s = a[0] * line[0] + a[1] * line[1] - line[2], t = b[0] * line[0] + b[1] * line[1] - line[2]; if (s <= 0) o.push(a); if ((s < 0 && t > 0) || (s > 0 && t < 0)) { const k = s / (s - t); o.push(a.map((v, q) => v + (b[q] - v) * k)); } } return o; }

// ---- 석영 틈의 벽 ---- 벽 세모를 칸의 경계로 잘라 칸마다 나눈다: 그 칸이 떨어지면 그 벽도 함께 없어진다
const clipBy = (P, h) => { const o = [], d = P.map((p) => p[0] * h[0] + p[1] * h[1] + p[2] * h[2] - h[3]); for (let i = 0; i < P.length; i++) { const k = (i + 1) % P.length, a = P[i], b = P[k]; if (d[i] <= 0) o.push(a); if ((d[i] < 0 && d[k] > 0) || (d[i] > 0 && d[k] < 0)) { const t = d[i] / (d[i] - d[k]); o.push(a.map((v, q) => v + (b[q] - v) * t)); } } return o; };
const areaOf = (P) => { let s = 0; for (let i = 1; i < P.length - 1; i++) { const a = P[0], b = P[i], c = P[i + 1], x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; s += Math.hypot(x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]) / 2; } return s; };
/** tris = 꼭짓점 셋씩, 꼭짓점 = [벽 바로 뒤의 바위 자리 x y z, 그릴 자리 x y z] → 칸 번호마다 그릴 다각형들. 어느 칸의 벽인지는 뒤에 선 바위가 정한다 */
export function carve(L, tris) {
  const out = new Map();
  for (const t of tris) {
    const U = t.map((p) => [...R.unbent(L, p[0], p[1], p[2]), p[3], p[4], p[5]]), all = areaOf(U), mid = [0, 1, 2].map((i) => (t[0][i] + t[1][i] + t[2][i]) / 3), ids = new Set([...t, mid].map((p) => R.cellAt(L, p[0], p[1], p[2]))), done = new Set(); let sum = 0;
    for (let turn = 0; turn < 3 && sum < all * 0.985; turn++) { if (turn) for (const id of [...ids]) for (const f of R.cellOf(L, id).F) if (f.nb >= 0) ids.add(f.nb); for (const id of ids) { if (done.has(id)) continue; done.add(id); let P = U; for (const h of R.cellOf(L, id).H) if ((P = clipBy(P, h)).length < 3) break; if (P.length < 3) continue; sum += areaOf(P); if (!out.has(id)) out.set(id, []); out.get(id).push(P.map((p) => p.slice(3))); } }
  }
  return out;
}

// ---- 떨어진 돌 ----
const BREAK = -3, CAVE = -2, GRID = 7;
/** 틈에 걸친 칸은 빈 데를 평평하게 잘라 낸다 (떨어진 돌에 속 빈 구멍이 보이지 않게). 틈이었던 면은 CAVE */
export function trim(L, c) {
  if (L.kind !== 'quartz' || c.solid > 0.985 || c.solid <= 0) return c; const lo = [9, 9, 9], hi = [-9, -9, -9], on = [], off = []; for (const f of c.F) for (const p of f.P) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) for (let k = 0; k < GRID; k++) { const p = [i, j, k].map((q, a) => lo[a] + (hi[a] - lo[a]) * (q + 0.5) / GRID); if (!R.inCell(c, p[0], p[1], p[2])) continue; const v = R.cleftAt(L, p[0], p[1]); (v && p[2] > v[0] && p[2] < v[1] ? off : on).push(p); } if (!on.length || !off.length) return c;
  const mean = (P) => [0, 1, 2].map((i) => P.reduce((s, p) => s + p[i], 0) / P.length), a = mean(on), b = mean(off), n = b.map((v, i) => v - a[i]), l = Math.hypot(...n) || 1, d = [...on, ...off].map((p) => (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / l).sort((x, y) => x - y), F = R.cut(c.F, n[0] / l, n[1] / l, n[2] / l, d[Math.min(d.length - 1, on.length)], CAVE); if (F.length < 4) return c; R.solidOf(F); return { ...c, F };
}
/** 연장 끝에 바로 맞은 칸은 부스러진다: 가운데를 지나는 아무 면으로나 몇 번 갈라 저마다 다른 크기의 조각으로 */
export function crumble(c, n, rand) {
  const bits = [{ F: c.F, ...R.solidOf(c.F.map((f) => ({ ...f }))) }], whole = bits[0].vol;
  for (let t = 0; t < 12 && bits.length < n; t++) { bits.sort((a, b) => b.vol - a.vol); const b = bits[0], z = rand() * 2 - 1, a = rand() * 6.2832, r = Math.sqrt(1 - z * z), d = [r * Math.cos(a), r * Math.sin(a), z], e = (rand() - 0.5) * 0.3 * Math.cbrt(b.vol), k = b.x * d[0] + b.y * d[1] + b.z * d[2] + e, p = [R.cut(b.F, d[0], d[1], d[2], k, BREAK), R.cut(b.F, -d[0], -d[1], -d[2], -k, BREAK)]; if (p.some((F) => F.length < 4)) continue; const q = p.map((F) => ({ F, ...R.solidOf(F) })); if (q.some((v) => v.vol < whole * 0.04)) continue; bits.splice(0, 1, ...q); }
  return bits.map((b) => ({ ...c, ...b, kg: c.kg * b.vol / whole, min: c.min * b.vol / whole }));
}
/** 덩어리 하나의 그물: 무게 가운데에서 잰 자리로 적는다. pts = 부딪칠 꼭짓점들 */
export function stoneOf(L, h, onScene, tone) {
  const o = onScene([h.x, h.y, h.z], [0, 0, 0]), own = new Set(h.cells.map((c) => c.id)), list = [], pts = new Map(); let n = 0;
  for (const c of h.cells) for (const f of c.F) { if (f.nb >= 0 && h.cells.length > 1 && own.has(f.nb)) continue; const g = facet(L, f, true); list.push([c, f, g]); n += g.Q.length * 3; }
  // 모서리는 저마다 조금씩 떨어져 나갔다 (자리만 보고 정해 이웃한 면끼리 어긋나지 않는다)
  const to = (p, q) => { onScene(p, q); R.noise3(T3, p[0] / 0.017 + 60, p[1] / 0.017 + 60, p[2] / 0.017 + 60, n3); const k = 0.955 + 0.075 * n3[0]; for (let i = 0; i < 3; i++) q[i] = (q[i] - o[i]) * k; return q; }, A = new Float32Array(n * WID); let v = 0;
  for (const [c, f, g] of list) { const s = tone(c); v += write(A, v, g, { to, cut: f.nb === R.FRONT ? 0 : f.nb === CAVE ? 2 : 1, tone: (p, j) => s * (j < 0 ? 1 : 0.94), line: (i) => (f.T[i] >= 0 && h.cells.length > 1 && own.has(f.T[i])) || (f.S && f.S[i] > FLAT) ? 0 : -1 }); g.Q.forEach((p, i) => { if (!g.K[i]) { const q = to(p, [0, 0, 0]); pts.set(q.map((u) => Math.round(u * 500)).join(), q); } }); }
  return { A, n, at: o, pts: [...pts.values()] };
}
