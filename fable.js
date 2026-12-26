// fable.js — 판타지 마을의 집 부품 (그리기만): 휜 비늘 기와 지붕·영국식 이엉·둥근 문과 창·다락창·둥근 탑·굽은 굴뚝·담쟁이
// village.js가 재질·도형 도우미를 넘겨준다. 앞면은 늘 +z, 바닥은 y = 0
import { rng } from './world.mjs';

/** 룬 열여섯 자: 획마다 [x0, y0, x1, y1] (너비 5, 높이 10) */
export const RUNE = [[[0, 0, 0, 10], [0, 1, 5, 4], [0, 5, 5, 8]], [[0, 0, 0, 10], [0, 0, 5, 3], [5, 3, 5, 10]], [[0, 0, 0, 10], [0, 3, 5, 5], [5, 5, 0, 7]], [[2.5, 0, 2.5, 10], [0, 3, 2.5, 0], [2.5, 0, 5, 3]], [[0, 0, 0, 10], [0, 0, 5, 3], [5, 3, 0, 5], [0, 5, 5, 10]], [[5, 1, 0, 5], [0, 5, 5, 9]], [[0, 0, 5, 10], [5, 0, 0, 10]], [[0, 0, 0, 10], [5, 0, 5, 10], [0, 3, 5, 6]], [[2.5, 0, 2.5, 10], [0, 4, 5, 6]], [[2.5, 0, 2.5, 10]], [[0, 0, 2.5, 3], [2.5, 3, 2.5, 7], [2.5, 7, 5, 10]], [[2.5, 0, 2.5, 10], [2.5, 4, 0, 1], [2.5, 4, 5, 1]], [[0, 0, 0, 10], [0, 0, 5, 2], [5, 2, 0, 5], [0, 5, 5, 7], [5, 7, 0, 10]], [[0, 10, 0, 1], [0, 1, 5, 6], [5, 10, 5, 1], [5, 1, 0, 6]], [[2.5, 0, 5, 4], [5, 4, 2.5, 8], [2.5, 8, 0, 4], [0, 4, 2.5, 0], [2.5, 8, 0, 10], [2.5, 8, 5, 10]], [[2.5, 0, 5, 5], [5, 5, 2.5, 10], [2.5, 10, 0, 5], [0, 5, 2.5, 0]]];
export function createFable(C) {
  const { THREE, mesh, W, B, U, lumpy, noise2, M, box, cyl, strut, geoFrom, pane, clothMat, blossoms, lathe, track0, model, makeFire, Cards, folMat, banner } = C;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const STONE = 0xbfae94;
  const shadeOf = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
  const brass = () => track0('brass', () => new THREE.MeshStandardMaterial({ color: 0xa87a3a, metalness: 0.9, roughness: 0.42 }));
  const gilt = () => track0('gilt', () => new THREE.MeshStandardMaterial({ color: 0xe0ac48, metalness: 0.45, roughness: 0.38, emissive: 0x3a2404, emissiveIntensity: 0.5 }));

  /** 굽은 각재: 점들을 따라 네모 단면을 민다. side = 폭(w) 방향, 두께(d)는 길과 side에 직각. taper: 끝으로 갈수록 가늘어지는 몫 */
  function sweep(g, pts, w, d, mat, side, taper = 0) {
    const n = pts.length, P = [], UV = [], I = [], T = V3(), S = V3(), N = V3(), q = V3(), ring = []; let len = 0; const o = (n * 0.137 + w * 3.1) % 1;
    for (let i = 0; i < n; i++) {
      T.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); S.copy(side).addScaledVector(T, -side.dot(T)).normalize(); N.crossVectors(T, S); if (i) len += pts[i].distanceTo(pts[i - 1]); const k = 1 - taper * i / (n - 1);
      ring.push([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => q.copy(pts[i]).addScaledVector(S, a * w * k / 2).addScaledVector(N, b * d * k / 2).toArray()).concat([len]));
    }
    for (let f = 0; f < 4; f++) { const a = f, b = (f + 1) % 4, wd = f % 2 ? d : w, base = P.length / 3; for (let i = 0; i < n; i++) { P.push(...ring[i][a], ...ring[i][b]); UV.push(o + f * 0.23, ring[i][4] * 0.92 + o, o + f * 0.23 + wd * 1.15, ring[i][4] * 0.92 + o); } for (let i = 0; i + 1 < n; i++) { const k = base + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    for (const [i, s] of [[0, 1], [n - 1, -1]]) { const k = P.length / 3; for (let c = 0; c < 4; c++) { P.push(...ring[i][c]); UV.push(o + (c === 0 || c === 3 ? w : 0), o + (c < 2 ? d : 0)); } s > 0 ? I.push(k, k + 2, k + 1, k, k + 3, k + 2) : I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const geo = geoFrom(P, UV, I); geo.userData.grain = 'own'; const m = mesh(geo, mat); g.add(m); return m;
  }
  // 둥글게 닳은 돌: 모서리 없이 그늘지는 납작한 덩이
  const pebbles = new Map();
  function pebble(seed) { const k = seed % 7; if (!pebbles.has(k)) { const G = new THREE.IcosahedronGeometry(1, 1), p = G.attributes.position, r = rng(k * 91 + 17), seen = new Map(), v = V3(), sum = new Map(), key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, K = []; for (let i = 0; i < p.count; i++) K.push(key(i)); for (let i = 0; i < p.count; i++) { if (!seen.has(K[i])) seen.set(K[i], 0.86 + r() * 0.24); v.fromBufferAttribute(p, i).multiplyScalar(seen.get(K[i])); v.y = Math.max(-0.45, v.y * 0.80); p.setXYZ(i, v.x, v.y, v.z); } G.computeVertexNormals(); const n = G.attributes.normal; for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i); if (!sum.has(K[i])) sum.set(K[i], V3()); sum.get(K[i]).add(v); } for (let i = 0; i < n.count; i++) { v.copy(sum.get(K[i])).normalize(); n.setXYZ(i, v.x, v.y, v.z); } pebbles.set(k, G); } return pebbles.get(k).clone(); }
  const arc = (a, b, bulge, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = a.clone().lerp(b, t); return p.addScaledVector(bulge, Math.sin(t * Math.PI)); });

  // ---- 지붕의 옆모습: 처마에서 완만하다가 용마루로 갈수록 가파르다 ----
  const prof = (hd, over, rise, b = 0.36) => { const zE = hd + over, p = (t) => t * (1 - b) + b * t * t, pw = p(over / zE), yE = -rise * pw / (1 - pw), H = rise - yE; return { zE, yE, H, y: (t) => yE + H * p(t), dy: (t) => H * (1 - b + 2 * b * t), at: (z) => yE + H * p(1 - Math.abs(z) / zE) }; };
  const ROWH = 0.27, UVK = 0.46;      // 한 단의 높이, 그림 한 장이 덮는 폭의 역수 (그림 한 장 = 8단 × 10장)
  const scallop = (u, r) => { const q = u * 10 - 0.5 * ((7 - (r % 8)) % 2), a = (q - Math.floor(q) - 0.5) * 2; return 1 - Math.sqrt(Math.max(0, 1 - a * a)); };
  // 짚·기와의 재질
  const roofMat = (kind, color) => (kind === 'thatch' ? M.thatch(color) : kind === 'shingle' ? M.shingle(color) : M.scale(color));

  /**
   * 박공지붕. 길이 L(x)·폭 D(z)·처마(벽 위)에서 용마루까지 rise, (0,0,0) = 벽 위 가운데.
   * kind: scale(비늘 기와)·shingle(너와)·thatch(이엉). grow < 1: 처마부터 이만큼만 이었다. sides [1]: 한쪽으로만 기운 지붕
   */
  function roof(L, D, rise, kind = 'scale', { over = 0.34, gable = 0.26, seed = 1, color, trim = 0x7a5a40, grow = 1, sides = [1, -1], prow = 0.12, sag = 0.07, up = 0.07, finial = true, curve = 0.36 } = {}) {
    const g = new THREE.Group(), hd = D / 2, F = prof(hd, over, rise, curve), X0 = L / 2 + gable, X = (t) => X0 + prow * t * t, slope = Math.hypot(F.zE, F.H), mat = roofMat(kind, color), straw = kind === 'thatch', one = sides.length < 2;
    const rowH = kind === 'shingle' ? 0.25 : ROWH, rows = straw ? Math.max(5, Math.round(slope / 0.26)) : Math.max(3, Math.round(slope / rowH)), uvK = straw ? 0.62 : kind === 'shingle' ? 0.5 : UVK * ROWH / (slope / rows), VR = straw ? 1 / 0.16 : 8;
    const pt = (e, t, lift, s) => { const x = e * X(t), l = Math.hypot(F.zE, F.dy(t)), ny = F.zE / l, nz = F.dy(t) / l, crook = -(1 - e * e) * sag * (0.3 + t) + up * Math.pow(Math.abs(e), 4) * (0.35 + 0.65 * t); return [x, F.y(t) + ny * lift + crook, (F.zE * (1 - t) + nz * lift) * s]; };
    for (const s of sides) {
      const P = [], UV = [], I = [], segs = Math.max(6, Math.round(X0 * 2 / 0.3));
      const strip = (n, f0, f1) => { const base = P.length / 3; for (let i = 0; i <= n; i++) { const e = -1 + 2 * i / n, a = f0(e), b = f1(e); P.push(...pt(e, a[0], a[1], s), ...pt(e, b[0], b[1], s)); UV.push(e * X0 * uvK + a[3], a[2] / VR, e * X0 * uvK + b[3], b[2] / VR); } for (let i = 0; i < n; i++) { const k = base + i * 2; s > 0 ? I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) : I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } };
      if (straw) {      // 도톰한 이엉: 처마는 둥글게 말리고 끝은 가지런히 잘렸다
        const th = 0.24, D0 = seed * 0.31 + (s > 0 ? 0 : 0.5), fat = (e) => 1 - 0.55 * Math.pow(clamp((Math.abs(e) - 0.90) / 0.10), 2), lift = (t) => th * (1 - 0.18 * t), wav = (e, t) => (noise2(e * X0 * 2.4 + seed * 3, t * 5 + s * 7, 41) - 0.5) * 0.045;
        for (const [t0, l0, t1, l1, a, b] of [[0.045, -0.01, -0.010, 0.02, 0.02, 0.22], [-0.010, 0.02, -0.032, 0.10, 0.22, 0.40], [-0.032, 0.10, -0.030, 0.18, 0.40, 0.58], [-0.030, 0.18, 0.004, th, 0.58, 0.80]]) strip(segs, (e) => [t0, l0 * fat(e), a, D0], (e) => [t1, l1 * fat(e) + (l1 === th ? wav(e, 0) : 0), b, D0]);
        const R = Math.max(1, Math.ceil(rows * grow)); for (let r = 0; r < R; r++) { const a = r ? r / rows : 0.004, b = Math.min(grow < 1 ? grow : 1.01, (r + 1) / rows); if (b <= a) break; strip(segs, (e) => [a, (r ? lift(a) : th) * fat(e) + wav(e, a), r + 0.80, D0], (e) => [b, lift(b) * fat(e) + wav(e, b), r + 1.80, D0]); }
        if (grow < 1) { const b = Math.min(grow, 1); strip(segs, (e) => [b, lift(b) * fat(e), 0.2, D0], (e) => [b + 0.005, 0, 0.9, D0]); }
      } else {
        const R = Math.ceil(rows * grow), eave = kind === 'scale', tiles = Math.round(X0 * 2 * uvK * 10), th = 0.055;
        for (let r = 0; r < R; r++) {
          const a = r / rows, b = Math.min(1.004, (r + 1.16) / rows), d = seed * 0.29 + r * 0.7, cut = r === 0 && eave ? (e) => scallop(e * X0 * uvK + d, 0) * 0.42 / rows : () => 0, n = r === 0 && eave ? Math.min(150, tiles * 6) : segs, j = (e) => (noise2(e * X0 * 5 + seed * 3, r * 3.1 + s * 7, 41) - 0.5) * 0.022;
          strip(n, (e) => [a + cut(e), 0.0, r + cut(e) * rows + 0.005, d], (e) => [a + cut(e), th + j(e), r + cut(e) * rows + 0.03, d]);
          strip(n, (e) => [a + cut(e), th + j(e), r + cut(e) * rows + 0.03, d], (e) => [b, 0.028, r + 1.14, d]);
        }
      }
      g.add(mesh(geoFrom(P, UV, I), mat));
      // 밑면
      { const Q = [], V = [], J = [], n = 5, m = 4, tU = Math.min(1, grow); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { Q.push(...pt(-1 + 2 * i / n, j / m * tU, 0.004, s)); V.push(i / n * X0, j / m * slope * 0.5); if (i < n && j < m) { const k = j * (n + 1) + i; s > 0 ? J.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2) : J.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } } const u = geoFrom(Q, V, J); u.userData.grain = 'own'; g.add(mesh(u, M.beam(0x4a3828), 0, 0, 0, false)); }
      // 박공널: 지붕을 따라 휜 널, 아래 끝은 살짝 말려 올라간다
      if (!straw) for (const e of [-1, 1]) { const Q = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.min(1, grow) - 0.02, p = pt(e, Math.max(0, t), -0.035, s); if (!i) { p[1] += 0.045; p[2] += 0.07 * s; } Q.push(V3(p[0] + e * 0.015, p[1], p[2])); } sweep(g, Q, 0.055, 0.15, M.plank(trim), V3(1, 0, 0)); }
    }
    if (grow < 1 || one) return g;
    const top = (e, l) => { const p = pt(e, 1, 0, 1); return V3(p[0], p[1] + l, 0); };
    if (straw) {      // 용마루 덧이엉: 아래가 물결진 두꺼운 띠에 개암나무 가지를 엇걸어 꽂았다
      const n = 46, m = 6, P = [], UV = [], I = [], wave = (e) => 0.30 + 0.085 * Math.abs(Math.sin((e * X0 / 0.62 + 0.25) * Math.PI));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const e = -1.012 + 2.024 * i / n, a = j / m * 2 - 1, w = wave(e), t = 1 - Math.abs(a) * w * 0.98 / slope * 1.35, q = pt(clamp(e, -1, 1), Math.min(1, t), 0.235 * (1 - 0.35 * Math.pow(clamp((Math.abs(e) - 0.92) / 0.09), 2)) + 0.045 * (Math.abs(a) > 0.95 ? 0.2 : 1), a >= 0 ? 1 : -1); if (Math.abs(a) < 0.4) q[1] += 0.02; if (!a) { q[2] = 0; } P.push(e * X(1), q[1], q[2]); UV.push(e * X0 * 0.62 + 0.3, 0.5 + a * 0.10); if (i < n && j < m) { const k = i * (m + 1) + j; I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } }
      g.add(mesh(geoFrom(P, UV, I), M.thatch(shadeOf(color ?? 0xf0d8a8, 0.82)))); const bk = M.bark(0x8a6a4c);
      for (const s of [1, -1]) for (let x = -X0 + 0.16; x < X0 - 0.2; x += 0.31) for (const k of [0, 1]) { const f = (xx, d) => { const q = pt(clamp(xx / X(1), -1, 1), 1 - d / slope, 0.292, s); return V3(xx, q[1], q[2]); }; strut(g, f(x + (k ? 0.29 : 0), 0.12), f(x + (k ? 0 : 0.29), 0.37), 0.014, 0.014, bk); }
    } else {      // 용마루 기와: 반원통을 이어 덮고 양 끝에 꼭지 장식
      const rc = shadeOf(color ?? 0xb8a898, 0.80), rm = kind === 'shingle' ? M.beam(0x7a6450) : W('clay', rc, 1.6, { roughness: 0.8 }), n = Math.max(3, Math.round(X(1) * 2 / 0.30)), h0 = 0.012, r0 = 0.105;
      for (let i = 0; i < n; i++) { const a = top(-1 + 2 * i / n, h0), b = top(-1 + 2 * (i + 1.14 > n ? n : i + 1.14) / n, h0), G = new THREE.CylinderGeometry(r0 * 0.90, r0 * 1.06, a.distanceTo(b), 8, 1, true, 0, Math.PI), q = mesh(G, rm); G.rotateY(Math.PI); G.rotateZ(-Math.PI / 2); q.position.copy(a).add(b).multiplyScalar(0.5); q.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); g.add(q); }
      if (finial) for (const e of [-1, 1]) { const p = top(e, 0.05), f = spindle(0.34, rc); f.position.set(p.x - e * 0.05, p.y, 0); g.add(f); }
    }
    return g;
  }
  // 지붕 꼭지 장식: 물레로 깎은 나무 꼭지에 놋쇠 구슬
  function spindle(h = 0.36, c = 0x6a5040, star = false) {
    const g = new THREE.Group(), k = h / 0.36; g.add(mesh(lathe([[0, -0.06], [0.055, -0.06], [0.055, 0.0], [0.036, 0.018], [0.030, 0.075], [0.050, 0.10], [0.046, 0.125], [0.020, 0.150], [0.013, 0.21], [0.006, 0.36], [0, 0.36]].map(([x, y]) => [x * k, y * k]), 9), W('clay', c, 2.0, { roughness: 0.7 })), mesh(new THREE.SphereGeometry(0.034 * k, 10, 8), gilt(), 0, 0.215 * k, 0));
    if (star) { const s = mesh(starGeo(0.12 * k, 0.05 * k, 0.03 * k), gilt(), 0, 0.42 * k, 0); g.add(s); } return g;
  }
  // 등불별(루멘데일 문장): 네 갈래로 뻗은 별
  function starGeo(R, r, d) { const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + Math.PI / 2, q = i % 4 === 0 ? R * (i % 8 ? 0.78 : 1) : i % 4 === 2 ? r * 1.35 : r * 0.62; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.5, bevelSize: r * 0.12, bevelSegments: 1 }); g.translate(0, 0, -d / 2); return g; }

  // ---- 둥근 머리 도형: 폭 w, 곧은 데 높이 h0, 위는 살짝 뾰족한 아치 ----
  function archPts(w, h0, n = 8, k = 1.0) { const R = w / 2, P = []; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; P.push([Math.cos(a) * R, h0 + Math.sin(a) * R * k]); } return P; }
  function archShape(w, h0, k = 1.0) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); for (const [x, y] of archPts(w, h0, 10, k)) s.lineTo(x, y); s.closePath(); return s; }
  function flat(shape, w, h) { const g = new THREE.ShapeGeometry(shape, 8), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h); return g; }
  // 아치 둘레 테 (옆기둥 + 굽은 머리)
  function archRim(g, w, h0, k, t, d, mat, z) { const P = [V3(w / 2 + t / 2, 0, z), V3(w / 2 + t / 2, h0 * 0.5, z), ...archPts(w + t, h0, 10, k).map(([x, y]) => V3(x, y, z)), V3(-w / 2 - t / 2, h0 * 0.5, z), V3(-w / 2 - t / 2, 0, z)]; return sweep(g, P, d, t, mat, V3(0, 0, 1)); }

  /** 창: 둥근 머리, 납틀 유리(저녁이면 불이 켜진다), 덧창, 꽃 상자 */
  function windowAt(g, x, y, z, ry, { w = 0.42, h = 0.52, shutter = 0x5a6a50, flowers = false, trim = 0x5a4230, k = 0.8 } = {}) {
    const n = new THREE.Group(); n.position.set(x, y - h / 2, z); n.rotation.y = ry; g.add(n); const f = M.beam(trim), h0 = h - w / 2 * k;
    n.add(mesh(flat(archShape(w, h0, k), w, h), pane(), 0, 0, 0.015, false)); archRim(n, w, h0, k, 0.062, 0.085, f, 0.03);
    box(n, 0.026, h, 0.028, f, 0, h / 2, 0.024); box(n, w, 0.026, 0.028, f, 0, h0 * 0.92, 0.024); box(n, w + 0.26, 0.06, 0.15, f, 0, -0.03, 0.06);
    if (shutter != null) for (const sx of [-1, 1]) {
      const s = new THREE.Group(), sw = w * 0.52; s.position.set(sx * (w / 2 + 0.065), 0, 0.055); s.rotation.y = sx * 0.26; n.add(s); const sh = new THREE.Shape(); sh.moveTo(0, 0.01); sh.lineTo(sx * sw, 0.01); for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; sh.lineTo(sx * sw * Math.cos(a), h0 + Math.sin(a) * sw * k); } sh.closePath();
      const G = new THREE.ExtrudeGeometry(sh, { depth: 0.026, bevelEnabled: false }); s.add(mesh(G, M.plank(shutter), 0, 0, -0.013)); for (const q of [0.20, 0.72]) box(s, sw * 0.94, 0.045, 0.045, M.plank(shadeOf(shutter, 0.86)), sx * sw / 2, h * q, 0.004);
    }
    if (flowers) {
      box(n, w + 0.2, 0.12, 0.15, M.beam(0x7a5a3c), 0, -0.13, 0.135); const r = rng(Math.round(x * 100 + z * 37 + 900)), c0 = [0xd8564a, 0xf0b840, 0xf4e4ec, 0xb878c8, 0x6a90e0][Math.floor(r() * 5)], c = new Cards(), q = flowers === true ? (r() < 0.5 ? 1 : 0) : KIND[flowers][0];
      c.add(V3(0, -0.37, 0.228), V3((w + 0.24) / 2, 0, 0), V3(0, 0.36, -0.006), V3(0, 0.45, 0.89), ...cellU(q), 0, ...cellV(q)); c.add(V3(0, -0.10, 0.15), V3((w + 0.26) / 2, 0, 0.02), V3(0, 0.22, 0.05), V3(0, 0.8, 0.6), ...cellU(0), 0, cellV(0)[0] + 0.10, cellV(0)[1]);
      n.add(mesh(c.geo(), folMat('ivy', { sway: 0.0 }), 0, 0, 0, false), blossoms(22, w + 0.18, 0.13, 0.10, r, c0, 0.045, 0.17));
    }
    return n;
  }
  // 덩굴 그림(p_fol_ivy) 네 칸: 담쟁이 0 · 늘어진 담쟁이 1 · 덩굴장미 2 · 등나무꽃 3
  const cellU = (q) => (q % 2 ? [0.503, 0.997] : [0.003, 0.497]), cellV = (q) => (q < 2 ? [0.503, 0.997] : [0.003, 0.497]), KIND = { ivy: [0, 1, 0], rose: [2, 0, 2], wisteria: [3, 1, 3] };
  /** 벽(+z를 보는 면)을 타고 오르는 덩굴. path = [[x, y], …] 줄기의 길, n = 잎 그림 장수, size = 한 장 크기 */
  function ivy(path, { seed = 1, n = 9, size = 0.62, kind = 'ivy', out = 0.05 } = {}) {
    const g = new THREE.Group(), r = rng(seed * 7 + 3), L = path.length - 1, at = (t) => { const i = Math.min(L - 1, Math.floor(t * L)), u = t * L - i; return [mix(path[i][0], path[i + 1][0], u), mix(path[i][1], path[i + 1][1], u)]; }, c = new Cards(), K = KIND[kind];
    sweep(g, path.map(([x, y], i) => V3(x, y, 0.02 + (i % 2) * 0.008)), 0.034, 0.034, M.bark(0x7a6450), V3(0, 0, 1), 0.55);
    for (let i = 0; i < n; i++) { const t = (i + 0.35 + r() * 0.4) / n, [px, py] = at(t), s = size * (1.05 - 0.35 * t) * (0.85 + r() * 0.3), q = K[i % 3], ry = (i % 2 ? 1 : -1) * (0.18 + r() * 0.42), x = px + (r() - 0.5) * size * 0.42, z = out + r() * 0.05 + Math.abs(Math.sin(ry)) * s * 0.36; c.add(V3(x, Math.max(0, py - s * 0.5), z + 0.05), V3(Math.cos(ry) * s / 2, 0, -Math.sin(ry) * s / 2), V3((r() - 0.5) * 0.12, s, -0.07), V3(Math.sin(ry) * 0.5, 0.42, 0.85).normalize(), ...cellU(q), 0, ...cellV(q)); }
    g.add(mesh(c.geo(), folMat('ivy', { sway: 0.004 }), 0, 0, 0, false)); return g;
  }

  /** 문: 둥근 머리 널문, 쇠 띠경첩, 작은 둥근 유리. stone = 홍예돌 테 */
  function doorAt(g, x, y, z, ry, { w = 0.74, h = 1.36, color = 0x7a5636, stone = false, trim = 0x5a4230, step = true } = {}) {
    const n = new THREE.Group(), k = 0.92, h0 = h - w / 2 * k; n.position.set(x, y, z); n.rotation.y = ry; g.add(n); const G = new THREE.ExtrudeGeometry(archShape(w, h0, k), { depth: 0.05, bevelEnabled: false, curveSegments: 8 }); n.add(mesh(G, M.plank(color), 0, 0, -0.005));
    if (stone) { const r = rng(Math.round(x * 31 + h * 17 + 5)), rk = [0xc4b8a4, 0xb4a894, 0xd2c6b2]; for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const q = mesh(new THREE.BoxGeometry(0.15 + (i % 2) * 0.06, h0 / 4 - 0.012, 0.16), W('rockv', rk[(i + (sx > 0 ? 1 : 0)) % 3], 0.9, {}, 1.1), sx * (w / 2 + 0.075 + (i % 2) * 0.03), h0 / 4 * (i + 0.5), 0.04); q.rotation.z = (r() - 0.5) * 0.05; n.add(q); } for (let i = 0; i < 7; i++) { const a = Math.PI * (i + 0.5) / 7, R = w / 2 + 0.085, q = mesh(new THREE.BoxGeometry(0.17, w * 0.215, 0.16 + (i === 3 ? 0.04 : 0)), W('rockv', rk[i % 3], 0.9, {}, 1.1), Math.cos(a) * R, h0 + Math.sin(a) * R * k, 0.045); q.rotation.z = a; n.add(q); } }
    else archRim(n, w, h0, k, 0.11, 0.14, M.beam(trim), 0.035);
    for (const yy of [0.20, 0.62]) { box(n, w * 0.70, 0.045, 0.018, M.iron(), -w * 0.14, h * yy, 0.056); n.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.018, 10).rotateX(Math.PI / 2), M.iron(), w * 0.21, h * yy, 0.056)); }
    n.add(mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 12), M.iron(), w * 0.32, h * 0.44, 0.068), mesh(new THREE.CircleGeometry(0.095, 16), pane(), 0, h0 + 0.02, 0.052, false), mesh(new THREE.TorusGeometry(0.10, 0.018, 6, 18), M.iron(), 0, h0 + 0.02, 0.054));
    if (step) { box(n, w + 0.42, 0.13, 0.44, M.wall(0xb0a898), 0, -0.065, 0.20); box(n, w + 0.16, 0.12, 0.30, M.wall(0xbab09e), 0, -0.19, 0.50); }
    return n;
  }
  /** 굴뚝: 돌을 삐뚤빼뚤 쌓아 올린 몸통, 갓돌, 질그릇 연통 */
  function chimney(g, x, z, y0, y1, w = 0.42, seed = 3) {
    const r = rng(seed * 17 + 9), n = Math.max(3, Math.round((y1 - y0) / 0.42)), H = (y1 - y0) / n; let ox = 0, oz = 0;
    for (let i = 0; i < n; i++) { const k = 1 - 0.18 * i / n, q = box(g, w * k, H + 0.02, w * k, M.wall(i % 2 ? 0xb8ac98 : 0xc2b6a2), x + ox, y0 + H * (i + 0.5), z + oz, (r() - 0.5) * 0.16); q.rotation.z = (r() - 0.5) * 0.07; ox += (r() - 0.42) * 0.05; oz += (r() - 0.5) * 0.04; }
    box(g, w * 0.82 + 0.15, 0.09, w * 0.82 + 0.15, M.wall(0xa09484), x + ox, y1 + 0.03, z + oz, 0.06); for (const sx of [-1, 1]) cyl(g, 0.062, 0.078, 0.22, 9, W('clay', 0xc0704a, 2, { roughness: 0.75 }), x + ox + sx * w * 0.19, y1 + 0.18, z + oz);
    const a = new THREE.Object3D(); a.position.set(x + ox, y1 + 0.38, z + oz); a.userData.smoke = true; g.add(a);
  }
  /** 다락창: 큰 지붕의 앞 비탈에서 내민 작은 박공 */
  function dormer(g, F, x, H, { t = 0.42, w = 0.72, kind, color, trim, plaster, shutter, seed = 1, flowers = false } = {}) {
    const y = H + F.y(t), z = F.zE * (1 - t), n = new THREE.Group(), wh = 0.46, dp = 1.0; n.position.set(x, y, z); g.add(n); const s = new THREE.Shape(), f = prof(w / 2, 0.14, w * 0.62, 0.30); s.moveTo(-w / 2, -0.30); s.lineTo(w / 2, -0.30); s.lineTo(w / 2, wh); for (let i = 1; i < 6; i++) { const q = w / 2 * (1 - i / 3); s.lineTo(q, wh + f.at(q) - 0.02); } s.lineTo(-w / 2, wh); s.closePath();
    const G = new THREE.ExtrudeGeometry(s, { depth: dp, bevelEnabled: false }); n.add(mesh(G, M.plaster(plaster), 0, 0, -dp + 0.10)); for (const sx of [-1, 1]) box(n, 0.075, wh + 0.32, 0.075, M.beam(trim), sx * (w / 2 - 0.02), wh / 2 - 0.15, 0.10); box(n, w + 0.05, 0.07, 0.09, M.beam(trim), 0, -0.02, 0.10);
    windowAt(n, 0, 0.27, 0.10, 0, { w: 0.34, h: 0.46, shutter: null, trim, flowers }); const rf = roof(dp + 0.10, w, w * 0.62, kind, { over: 0.14, gable: 0.10, seed: seed + 11, color, trim, prow: 0.05, sag: 0.0, up: 0.03, curve: 0.30, finial: false }); rf.rotation.y = Math.PI / 2; rf.position.set(0, wh, -dp / 2 + 0.14); n.add(rf);
  }

  /**
   * 집 한 채. w(x)·d(z)·h 벽 높이(기단 위). kind = 지붕, floors 2면 위층이 내밀린다.
   * parts: 짓는 중이면 base·frame·roof·body·fit 가운데 다 된 것만. grow: 지붕을 처마부터 이만큼만
   */
  function house({ w = 3, d = 2.4, h = 1.7, rise = 1.5, kind = 'scale', plaster = 0xe8d0a2, wall = 'plaster', seed = 1, door = 0, floors = 1, roofColor, trim = 0x6a4a34, shutter = 0x5a6a50, chim = [0.28, -0.2], flowers = true, base = 0.34, parts = null, grow = 1, dorm = null, porch = false, vine = null, doorColor = 0x7a5636, star = false, lamp = false } = {}) {
    const g = new THREE.Group(), r = rng(seed * 97 + 5), on = (k) => !parts || parts.includes(k), beam = M.beam(trim), body = wall === 'stone' ? M.wall(STONE) : wall === 'plank' ? M.plank(0x9a7a5c) : M.plaster(plaster), hd = d / 2, hw = w / 2, H = base + h, over = 0.36, F = prof(hd, over, rise);
    const jet = floors > 1 ? 0.13 : 0, hw1 = hw - jet, hd1 = hd - jet, hf = floors > 1 ? h * 0.50 : 0, t = 0.13, o = 0.025;
    // 돌 기단: 띠 + 둘레에 튀어나온 돌
    if (on('base')) { box(g, hw1 * 2 + 0.16, base, hd1 * 2 + 0.16, M.wall(), 0, base / 2, 0); for (let i = 0; i < 20; i++) { const onX = r() < 0.6, a = (r() - 0.5) * (onX ? hw1 : hd1) * 2, s = r() < 0.5 ? -1 : 1, z = 0.13 + r() * 0.13, q = mesh(pebble(seed + i), W('rockv', [0xa89c86, 0xb8aa92, 0x988c7a][i % 3], 0.5, {}, 1.1), onX ? a : s * (hw1 + 0.08), 0.02 + r() * 0.12, onX ? s * (hd1 + 0.08) : a); if (s > 0 && onX && Math.abs(a - door) < 0.55) continue; q.scale.set(z * 1.2, z * 0.9, z); q.rotation.y = r() * 6; g.add(q); } }
    // 벽: 지붕의 휜 옆모습을 따라 올라간 박공까지 한 몸
    if (on('body')) {
      box(g, w, h - hf + 0.02, d, body, 0, base + (h + hf) / 2, 0); const sh = new THREE.Shape(); sh.moveTo(-hd, h); sh.lineTo(hd, h); for (let i = 1; i < 14; i++) { const z = hd * (1 - i / 7); sh.lineTo(z, h + F.at(z) - 0.02); } sh.closePath(); const G = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false }); G.rotateY(-Math.PI / 2); g.add(mesh(G, body, hw, base, 0), mesh(G, body, -hw + 0.14, base, 0)); if (hf) box(g, hw1 * 2, hf + 0.02, hd1 * 2, wall === 'half' ? M.wall(STONE) : body, 0, base + hf / 2, 0);
      // 벽 밑동에 덧댄 돌 (회벽이 떨어져 드러난 자리와 모서리돌)
      if (wall !== 'plank') for (let i = 0; i < 9; i++) { const c = i % 4, sx = c < 2 ? -1 : 1, sz = c % 2 ? -1 : 1, y = base + 0.10 + Math.floor(i / 4) * 0.21 + r() * 0.05, a = i % 2, q = mesh(new THREE.BoxGeometry(a ? 0.30 : 0.19, 0.17, a ? 0.19 : 0.30), W('rockv', [0xc4b8a6, 0xb0a492, 0xd0c4b0][i % 3], 0.8, {}, 1.1), sx * (hw1 - 0.06), y, sz * (hd1 - 0.06)); q.rotation.y = (r() - 0.5) * 0.06; if (wall === 'stone' || floors > 1) g.add(q); }
    }
    // 뼈대: 기둥·도리·굽은 가새
    if (wall !== 'stone' && on('frame')) {
      const wallF = (s, along, ax, half, depth, y0, y1, posts, arch) => {      // 벽 한 면: s 바깥 방향, along 'x'|'z'
        const at = (u, y, k = 0) => (along === 'x' ? V3(u, y, s * (depth - t / 2 + o + k)) : V3(s * (depth - t / 2 + o + k), y, u)), side = along === 'x' ? V3(0, 0, 1) : V3(1, 0, 0);
        for (const u of posts) sweep(g, [at(u, y0), at(u + (r() - 0.5) * 0.015, (y0 + y1) / 2), at(u, y1)], t * 0.86, t * 0.86, beam, side); const L = half - 0.05;
        for (const a of arch) for (const sx of a[2] ? [a[2]] : [-1, 1]) { const P = arc(at(sx * L, a[0]), at(sx * (L - 0.46), a[1]), along === 'x' ? V3(-sx * 0.055, 0.075, 0) : V3(0, 0.075, -sx * 0.055), 5); sweep(g, P, 0.10, 0.085, beam, side); }
      };
      const lev = floors > 1 ? [[base, base + hf, hw1, hd1], [base + hf, H, hw, hd]] : [[base, H, hw, hd]];
      for (const [y0, y1, a, b] of lev) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, t + 0.03, y1 - y0, t + 0.03, beam, sx * (a - t / 2 + o), (y0 + y1) / 2, sz * (b - t / 2 + o));
        for (const y of [y0 + 0.05, y1 - (y1 === H ? 0.13 : 0.05)]) for (const s of [-1, 1]) { box(g, a * 2, t, t, beam, 0, y, s * (b - t / 2 + o)); box(g, t, t, b * 2, beam, s * (a - t / 2 + o), y, 0); }
        const n = Math.max(2, Math.round(a * 2 / 1.05)), px = []; for (let i = 1; i < n; i++) px.push(-a + a * 2 * i / n); const span = y1 - y0, up = y0 === lev[lev.length - 1][0];
        wallF(1, 'x', 0, a, b, y0, y1, px.filter((x) => y0 > base || Math.abs(x - door) > 0.52), up ? [[y1 - 0.62, y1 - 0.12]] : []); wallF(-1, 'x', 0, a, b, y0, y1, px, up ? [[y1 - 0.62, y1 - 0.12]] : []);
        for (const s of [-1, 1]) { wallF(s, 'z', 0, b, a, y0, y1, [], [[y1 - 0.62, y1 - 0.12]]); box(g, t, t * 0.8, b * 2, beam, s * (a - t / 2 + o), y0 + span * 0.40, 0); }
      }
      if (floors > 1) for (let x = -hw1 + 0.1; x <= hw1; x += (hw1 * 2 - 0.2) / 6) for (const s of [-1, 1]) box(g, 0.085, 0.10, 0.34, beam, x, base + hf - 0.05, s * (hd1 + 0.02));      // 내민 위층을 받치는 장선 끝
      for (const s of [-1, 1]) { const x = s * (hw - 0.03 + o); box(g, 0.09, rise * 0.80, 0.10, beam, x, H + rise * 0.40, 0); const yb = H + rise * 0.40; let zb = hd; while (zb > 0.1 && F.at(zb) < rise * 0.40 + 0.13) zb -= 0.02; box(g, 0.085, 0.085, zb * 2, beam, x, yb, 0); for (const sz of [-1, 1]) sweep(g, arc(V3(x, H + 0.04, sz * (hd - 0.10)), V3(x, yb - 0.03, sz * 0.16), V3(0, 0.10, 0), 5), 0.09, 0.08, beam, V3(1, 0, 0)); }
      for (let x = -hw + 0.15; x <= hw; x += 0.38) for (const s of [-1, 1]) { const e = box(g, 0.07, 0.08, 0.36, beam, x, H + F.at(hd + 0.10) - 0.115, s * (hd + 0.10)); e.rotation.x = s * Math.atan(F.dy(0.15) / F.zE); }      // 서까래 끝
    }
    if (on('roof')) { const rf = roof(w, d, rise, kind, { seed, color: roofColor, grow, over, trim: kind === 'shingle' ? trim : shadeOf(trim, 1.25) }); rf.position.y = H; g.add(rf); if (dorm && grow >= 1) for (const x of [].concat(dorm)) dormer(g, F, x, H, { kind, color: roofColor, trim, plaster, seed, t: floors > 1 ? 0.34 : 0.30 }); if (star && grow >= 1) { const s = spindle(0.52, shadeOf(roofColor ?? 0xb8a898, 0.8), true); s.position.set(0, H + rise + 0.02, 0); g.add(s); } }
    if (!on('fit')) return g;
    const zf = hd1 + o; doorAt(g, door, base, zf, 0, { color: doorColor, stone: wall === 'stone' || floors > 1, trim, h: Math.min(1.36, (hf || h) - 0.14) });
    const wy = base + (floors > 1 ? hf * 0.54 : h * 0.57), side = door > 0 ? -1 : 1, wx = Math.abs(door) < 0.1 ? [-hw1 * 0.64, hw1 * 0.64] : [side * hw1 * 0.52]; for (const x of wx) windowAt(g, x, wy, zf, 0, { shutter, flowers, trim, w: 0.46, h: 0.56 });
    if (floors > 1) for (const x of [-hw * 0.55, 0.0, hw * 0.55]) windowAt(g, x, base + h * 0.755, hd + o, 0, { shutter, w: 0.36, h: 0.46, flowers: x !== 0 && flowers, trim });
    for (const s of [-1, 1]) windowAt(g, s * ((floors > 1 ? hw : hw1) + o), base + h * (floors > 1 ? 0.755 : 0.60), 0, s * Math.PI / 2, { shutter: null, w: 0.36, h: 0.44, trim }); windowAt(g, (seed % 2 ? 1 : -1) * hw1 * 0.3, base + h * (floors > 1 ? 0.27 : 0.58), -zf, Math.PI, { shutter, w: 0.38, h: 0.46, trim });
    for (const s of [-1, 1]) { const q = mesh(new THREE.CircleGeometry(0.13, 16), pane(), s * (hw + 0.012), H + rise * 0.22, 0, false); q.rotation.y = s * Math.PI / 2; const f = mesh(new THREE.TorusGeometry(0.145, 0.030, 6, 18), beam, s * (hw + 0.018), H + rise * 0.22, 0); f.rotation.y = Math.PI / 2; if (rise > 1.2 && kind !== 'shingle') g.add(q, f); }
    // 문 앞 작은 지붕
    if (porch) { const pw = 1.12, dp = 0.62, ph = base + Math.min(1.58, (hf || h) - 0.02), n = new THREE.Group(); n.position.set(door, ph, zf + dp / 2 - 0.05); g.add(n); const rf = roof(dp, pw, 0.42, kind === 'thatch' ? 'shingle' : kind, { over: 0.14, gable: 0.08, seed: seed + 5, color: kind === 'thatch' ? 0xb89a7c : roofColor, trim, prow: 0.05, sag: 0, up: 0.02, curve: 0.3 }); rf.rotation.y = Math.PI / 2; n.add(rf); for (const sx of [-1, 1]) { sweep(g, arc(V3(door + sx * (pw / 2 - 0.05), ph - 0.52, zf + 0.03), V3(door + sx * (pw / 2 - 0.05), ph - 0.02, zf + dp - 0.12), V3(0, -0.06, 0.06), 5), 0.075, 0.075, beam, V3(1, 0, 0)); box(g, 0.075, 0.075, dp, beam, door + sx * (pw / 2 - 0.05), ph - 0.01, zf + dp / 2 - 0.06); } }
    if (lamp) { const x = door + (side) * 0.62, y = base + 1.22, z = zf + 0.24, l = model('lantern', 0.42); box(g, 0.035, 0.035, 0.26, M.iron(), x, y + 0.235, zf + 0.12); l.position.set(x, y - 0.10, z); g.add(l); const f = makeFire(0.26, 1.1); f.userData.night = true; f.position.set(x, y - 0.03, z); g.add(f); }
    if (vine) { const v = ivy(vine.path || [[0, 0], [0.10, 0.5], [-0.06, 1.0], [0.10, 1.42]], { seed, ...vine }); v.position.set(vine.x ?? (side * (hw1 - 0.12)), base * 0.4, zf + 0.055); g.add(v); }
    if (chim) chimney(g, chim[0] * w, chim[1] * d, base + h * 0.9, H + rise + 0.40, 0.42, seed);
    return g;
  }

  /** 고깔 지붕: 처마가 벌어지고 위로 갈수록 뾰족하다. bend = 끝이 휘어 기운 몫 [x, z] */
  function cone(R, H, { color = 0x4a6390, seed = 1, bend = [0, 0], over = 0.24, kind = 'scale' } = {}) {
    const g = new THREE.Group(), Re = R + over, rad = (t) => Re * (0.32 * Math.pow(1 - t, 3.2) + 0.68 * (1 - t)), slope = Math.hypot(Re, H), rows = Math.max(6, Math.round(slope / ROWH)), P = [], UV = [], I = [], y = (t) => H * t, cx = (t) => bend[0] * t * t * t, cz = (t) => bend[1] * t * t * t;
    const pt = (a, t, lift) => { const d = 0.01, dr = (rad(Math.max(0, t - d)) - rad(Math.min(1, t + d))) / (2 * d), l = Math.hypot(H, dr), q = rad(t) + H / l * lift; return [cx(t) + Math.cos(a) * q, y(t) + dr / l * lift, cz(t) + Math.sin(a) * q]; };
    for (let r = 0; r < rows; r++) {
      const a = r / rows, b = Math.min(0.995, (r + 1.16) / rows), tiles = Math.max(5, Math.round(rad(a) * 6.2832 / 0.215)), n = r === 0 ? tiles * 6 : Math.max(10, Math.min(40, tiles)), off = seed * 0.29 + r * 0.7, cut = (u) => (r === 0 ? scallop(u, 0) * 0.42 / rows : 0);
      for (const [f0, f1] of [[(u) => [a + cut(u), 0, r + 0.005], (u) => [a + cut(u), 0.055, r + 0.03]], [(u) => [a + cut(u), 0.055, r + 0.03], () => [b, 0.026, r + 1.14]]]) { const base = P.length / 3; for (let i = 0; i <= n; i++) { const th = -i / n * 6.2832, u = off + i / n * tiles / 10, p = f0(u), q = f1(u); P.push(...pt(th, p[0], p[1]), ...pt(th, q[0], q[1])); UV.push(u, (p[2] + cut(u) * rows) / 8, u, q[2] / 8); } for (let i = 0; i < n; i++) { const k = base + i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    }
    g.add(mesh(geoFrom(P, UV, I), roofMat(kind, color))); const un = new THREE.RingGeometry(R * 0.5, Re, 24); un.rotateX(Math.PI / 2); un.userData.grain = 'own'; g.add(mesh(un, M.beam(0x4a3828), 0, 0.005, 0, false)); const f = spindle(0.44, shadeOf(color, 0.8)); f.position.set(cx(1), H - 0.03, cz(1)); g.add(f); return g;
  }
  /** 둥근 탑: 돌 밑동, 내민 위층(회벽·나무띠), 고깔 지붕, 삼각 깃발 */
  function tower({ r: R = 0.85, h = 3.2, top = 1.25, roofH = 1.9, color = 0x4a6390, plaster = 0xe8d0a2, trim = 0x6a4a34, seed = 1, bend = [0, 0], flag = 0xc8483c, door = null, wins = [0.6, 2.2, 3.9], low = true } = {}) {
    const g = new THREE.Group(), beam = M.beam(trim), h0 = h - top, rr = rng(seed * 41 + 7), Rt = R + 0.12, N = 18;
    g.add(mesh(new THREE.CylinderGeometry(R, R * 1.10, h0, N, 1, true), M.wall(STONE), 0, h0 / 2, 0), mesh(new THREE.CylinderGeometry(Rt, Rt, top, N, 1, true), M.plaster(plaster), 0, h0 + top / 2, 0));
    for (let i = 0; i < 16; i++) { const a = rr() * 6.2832, z = 0.12 + rr() * 0.12, q = mesh(pebble(seed + i), W('rockv', [0xa89c86, 0xb8aa92, 0x988c7a][i % 3], 0.5, {}, 1.1), Math.cos(a) * R * 1.10, 0.02 + rr() * 0.10, Math.sin(a) * R * 1.10); q.scale.set(z * 1.2, z * 0.9, z * 1.1); q.rotation.y = rr() * 6; g.add(q); }
    for (const [y, q, t] of [[h0 + 0.03, Rt + 0.03, 0.12], [h - 0.04, Rt + 0.03, 0.12]]) { const m = mesh(new THREE.CylinderGeometry(q, q, t, N, 1, true), beam, 0, y, 0), u = mesh(new THREE.RingGeometry(R * 0.9, q, N).rotateX(Math.PI / 2), beam, 0, y - t / 2, 0, false); g.add(m, u); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832; box(g, 0.075, top - 0.1, 0.06, beam, Math.cos(a) * (Rt + 0.012), h0 + top / 2, Math.sin(a) * (Rt + 0.012), -a + Math.PI / 2); strut(g, V3(Math.cos(a) * (R + 0.02), h0 - 0.26, Math.sin(a) * (R + 0.02)), V3(Math.cos(a) * (Rt + 0.02), h0 - 0.02, Math.sin(a) * (Rt + 0.02)), 0.07, 0.07, beam); }
    for (const a of wins) windowAt(g, Math.cos(a) * (Rt + 0.018), h0 + top * 0.52, Math.sin(a) * (Rt + 0.018), Math.PI / 2 - a, { w: 0.30, h: 0.48, shutter: null, trim }); if (low) windowAt(g, Math.cos(wins[0] + 0.7) * (R * 1.05), h0 * 0.62, Math.sin(wins[0] + 0.7) * (R * 1.05), Math.PI / 2 - wins[0] - 0.7, { w: 0.24, h: 0.40, shutter: null, trim });
    if (door != null) doorAt(g, Math.cos(door) * R * 1.07, 0.0, Math.sin(door) * R * 1.07, Math.PI / 2 - door, { w: 0.62, h: 1.24, stone: true, step: false }); const c = cone(Rt, roofH, { color, seed, bend }); c.position.y = h; g.add(c);
    if (flag != null) { const y = h + roofH + 0.32, x = bend[0], z = bend[1]; cyl(g, 0.012, 0.014, 0.62, 6, M.iron(), x, y + 0.20, z); const P = [], UV = [], I = [], n = 8; for (let i = 0; i <= n; i++) { const u = i / n, hh = 0.13 * (1 - u * 0.92), xx = 0.012 + u * 0.52, zz = Math.sin(u * 7) * 0.035 * u; P.push(xx, hh - u * 0.03, zz, xx, -hh - u * 0.03, zz); UV.push(u, 1, u, 0); if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } g.add(mesh(geoFrom(P, UV, I), clothMat(flag), x, y + 0.36, z)); }
    return g;
  }

  // ---- 간판: 글자 대신 그림 (그림 열두 가지와 룬 두 줄을 한 장에 담아 간판 전부가 한 번에 그려진다) ----
  const ICON = ['pick', 'gem', 'anvil', 'tree', 'block', 'log', 'mug', 'star', 'spool', 'potion', 'shroom', 'coin'];
  function atlas() {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), poly = (P, f) => { x.fillStyle = f; x.beginPath(); P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); }, line = (P, w, f) => { x.strokeStyle = f; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }, disc = (a, b, r0, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r0, 0, 7); x.fill(); };
    const star = (r0, f, k = 0.30) => poly(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4 - Math.PI / 2, q = i % 2 ? r0 * k : r0; return [Math.cos(a) * q, Math.sin(a) * q]; }), f);
    const D = {
      pick() { for (const s of [1, -1]) { x.save(); x.scale(s, 1); x.rotate(0.62); line([[0, -78], [0, 88]], 17, '#7a4a26'); line([[-3, -74], [-3, 84]], 6, '#a8703c'); x.fillStyle = '#5f7386'; x.beginPath(); x.moveTo(-78, -44); x.quadraticCurveTo(0, -112, 78, -44); x.quadraticCurveTo(0, -78, -78, -44); x.fill(); x.fillStyle = '#c4d4dc'; x.beginPath(); x.moveTo(-70, -50); x.quadraticCurveTo(0, -109, 70, -50); x.quadraticCurveTo(0, -94, -70, -50); x.fill(); x.restore(); } },
      gem() { poly([[-82, -18], [-46, -66], [46, -66], [82, -18], [0, 86]], '#2f9ab8'); poly([[-82, -18], [-46, -66], [-28, -18]], '#8fe4ea'); poly([[-46, -66], [0, -66], [-28, -18]], '#d8fbf4'); poly([[0, -66], [46, -66], [28, -18], [-28, -18]], '#6fd0dc'); poly([[46, -66], [82, -18], [28, -18]], '#3fb0c8'); poly([[-28, -18], [28, -18], [0, 86]], '#49b8cc'); poly([[-82, -18], [-28, -18], [0, 86]], '#62ccd8'); },
      anvil() { poly([[-92, -6], [-40, -14], [70, -14], [70, 12], [34, 22], [26, 48], [54, 66], [54, 84], [-44, 84], [-44, 66], [-14, 48], [-22, 24], [-56, 16]], '#5a6876'); poly([[-92, -6], [-40, -14], [70, -14], [70, -4], [-40, -4]], '#aebdc8'); x.save(); x.translate(14, -46); x.rotate(-0.5); line([[0, 0], [70, 0]], 12, '#8a5a30'); x.fillStyle = '#6f7f8c'; x.fillRect(-22, -26, 34, 52); x.fillStyle = '#c8d4dc'; x.fillRect(-22, -26, 11, 52); x.restore(); for (const [a, b] of [[-54, -44], [-34, -66], [-68, -26]]) { x.save(); x.translate(a, b); star(13, '#f8c24a'); x.restore(); } },
      tree() { x.fillStyle = '#7a4a26'; x.fillRect(-10, 52, 20, 40); for (const [y, w, h0] of [[60, 74, 62], [20, 60, 56], [-18, 44, 60]]) { poly([[-w, y], [0, y - h0 - 14], [w, y]], '#3f7a44'); poly([[-w, y], [0, y - h0 - 14], [-6, y]], '#79b45c'); } },
      block() { const bl = (a, b, w, h0) => { x.fillStyle = '#8d8a88'; x.fillRect(a, b, w, h0); x.fillStyle = '#d6d0c4'; poly([[a, b], [a + 14, b - 18], [a + w + 14, b - 18], [a + w, b]], '#e8e2d4'); poly([[a + w, b], [a + w + 14, b - 18], [a + w + 14, b + h0 - 18], [a + w, b + h0]], '#6c6866'); }; bl(-92, 22, 80, 56); bl(0, 22, 72, 56); bl(-50, -42, 84, 54); },
      log() { for (const [a, b] of [[-44, 38], [44, 38], [0, -34]]) { disc(a, b, 43, '#6a4326'); disc(a, b, 35, '#e2bd84'); x.lineWidth = 5; x.strokeStyle = '#b8874c'; for (const r0 of [25, 14]) { x.beginPath(); x.arc(a, b, r0, 0, 7); x.stroke(); } disc(a, b, 5, '#8f6232'); } },
      mug() { x.lineWidth = 15; x.strokeStyle = '#a8703c'; x.beginPath(); x.arc(46, 16, 32, -1.3, 1.5); x.stroke(); poly([[-52, -34], [48, -34], [42, 80], [-46, 80]], '#b87a40'); poly([[-52, -34], [-22, -34], [-20, 80], [-46, 80]], '#d89c58'); for (const y of [-8, 50]) { x.fillStyle = '#5f7386'; x.fillRect(-51, y, 98, 13); } for (const [a, b, r0] of [[-40, -40, 24], [-8, -52, 30], [28, -44, 26], [46, -30, 14], [-20, -28, 17]]) disc(a, b, r0, '#fdf4e0'); },
      star() { star(94, '#e8a83a', 0.26); x.save(); x.rotate(Math.PI / 4); star(52, '#e8a83a', 0.4); x.restore(); star(66, '#ffe49a', 0.24); disc(0, 0, 13, '#fffbe8'); },
      spool() { x.fillStyle = '#a8703c'; x.fillRect(-58, -82, 116, 22); x.fillRect(-58, 60, 116, 22); x.fillStyle = '#d8a468'; x.fillRect(-58, -82, 116, 8); x.fillRect(-58, 60, 116, 8); x.fillStyle = '#4a86b4'; x.fillRect(-42, -60, 84, 120); for (let y = -52; y < 60; y += 16) line([[-42, y], [42, y + 9]], 5, '#9accdc'); line([[42, 40], [70, 54], [60, 88], [88, 92]], 6, '#9accdc'); },
      potion() { x.fillStyle = '#a8703c'; x.fillRect(-15, -92, 30, 26); poly([[-18, -68], [18, -68], [18, -34], [-18, -34]], '#cfeaf0'); disc(0, 26, 58, '#cfeaf0'); x.save(); x.beginPath(); x.arc(0, 26, 49, 0, 7); x.clip(); x.fillStyle = '#8a4ac0'; x.fillRect(-60, 8, 120, 80); x.fillStyle = '#c48af0'; x.fillRect(-60, 8, 120, 11); x.restore(); disc(-22, 34, 8, '#e4c4ff'); disc(12, 48, 6, '#e4c4ff'); disc(22, 28, 5, '#e4c4ff'); },
      shroom() { poly([[-18, 0], [18, 0], [26, 84], [-26, 84]], '#f4e6cc'); x.fillStyle = '#d8504a'; x.beginPath(); x.moveTo(-86, 10); x.quadraticCurveTo(-76, -78, 0, -82); x.quadraticCurveTo(76, -78, 86, 10); x.quadraticCurveTo(0, 34, -86, 10); x.fill(); for (const [a, b, r0] of [[-40, -26, 15], [4, -50, 13], [38, -16, 17], [-6, -8, 10]]) disc(a, b, r0, '#fff4e0'); },
      coin() { disc(0, 0, 84, '#b87a20'); disc(0, 0, 74, '#f0bc48'); disc(0, 0, 60, '#d89a30'); star(50, '#ffe8a0', 0.30); },
    };
    ICON.forEach((k, i) => { x.save(); x.translate((i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 128); x.scale(1.16, 1.16); D[k](); x.restore(); });
    // 룬 열여섯 자 두 줄: 곧은 획으로만 된 새김글자 (빛깔은 재질이 준다)
    for (let j = 0; j < 2; j++) for (let i = 0; i < 16; i++) { const q = RUNE[(i * (j ? 7 : 1) + j * 3) % 16]; for (const [a, b, d, e] of q) line([[i * 64 + 14 + a * 7.2, 768 + j * 128 + 18 + b * 9.2], [i * 64 + 14 + d * 7.2, 768 + j * 128 + 18 + e * 9.2]], 10, '#ffffff'); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  let atlasT = null; const decal = () => track0('decal', () => new THREE.MeshStandardMaterial({ map: (atlasT ||= atlas()), alphaTest: 0.45, roughness: 0.75, side: THREE.DoubleSide })), runeGlow = (c = 0x58e0e8, k = 1.5) => track0(`rune${c}${k}`, () => new THREE.MeshStandardMaterial({ map: (atlasT ||= atlas()), color: 0x0a2024, emissive: c, emissiveMap: atlasT, emissiveIntensity: k, alphaTest: 0.45, roughness: 0.6, side: THREE.DoubleSide }));
  const quad = (w, h, u0, v0, u1, v1) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, mix(u0, u1, u.getX(i)), mix(v0, v1, u.getY(i))); return g; };
  /** 그림 한 칸 (가운데가 원점, +z를 본다) */
  const icon = (k, s) => { const i = ICON.indexOf(k), a = (i % 4) / 4, b = 1 - Math.floor(i / 4) / 4; return mesh(quad(s, s, a, b - 0.25, a + 0.25, b), decal(), 0, 0, 0, false); };
  /** 룬 n자 (from부터, 높이 h). glow: 빛나는 빛깔 */
  const runes = (n, h, from = 0, glow = null, k = 1.5) => { const j = Math.floor(from / 16) % 2, i = from % 16, m = Math.min(n, 16 - i); return mesh(quad(h * 0.5 * m, h, i / 16, 0.125 * (1 - j), (i + m) / 16, 0.125 * (2 - j)), glow == null ? decal() : runeGlow(glow, k), 0, 0, 0, false); };
  /** 걸이 간판: 굽은 쇠가지에 매단 방패 꼴 널, 앞뒤에 그림. 벽이 -x */
  function hangSign(kind, w = 0.44) {
    const g = new THREE.Group(), ir = M.iron(), h = w * 1.05, x0 = 0.12 + w / 2, sh = new THREE.Shape(); sweep(g, [V3(-0.04, 0, 0), V3(0.16, 0.05, 0), V3(x0, 0.055, 0), V3(x0 + w * 0.42, 0.02, 0), V3(x0 + w * 0.60, 0.06, 0), V3(x0 + w * 0.56, 0.12, 0), V3(x0 + w * 0.46, 0.10, 0)], 0.026, 0.026, ir, V3(0, 0, 1)); sweep(g, [V3(0, -0.22, 0), V3(0.10, -0.13, 0), V3(0.17, 0.03, 0)], 0.022, 0.022, ir, V3(0, 0, 1));
    sh.moveTo(-w / 2, h / 2); sh.quadraticCurveTo(0, h / 2 - 0.05, w / 2, h / 2); sh.quadraticCurveTo(w / 2 - 0.02, -h * 0.05, w * 0.40, -h * 0.26); sh.quadraticCurveTo(w * 0.22, -h * 0.46, 0, -h * 0.56); sh.quadraticCurveTo(-w * 0.22, -h * 0.46, -w * 0.40, -h * 0.26); sh.quadraticCurveTo(-w / 2 + 0.02, -h * 0.05, -w / 2, h / 2); const G = new THREE.ExtrudeGeometry(sh, { depth: 0.030, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 1 }); G.translate(0, 0, -0.015); const y = -0.05 - h / 2;
    g.add(mesh(G, M.plank(0x7a5232), x0, y, 0)); for (const s of [-1, 1]) { cyl(g, 0.005, 0.005, 0.09, 5, ir, x0 + s * w * 0.32, -0.005, 0); const q = icon(kind, w * 0.80); q.position.set(x0, y - 0.005, s * 0.0255); if (s < 0) q.rotation.y = Math.PI; g.add(q); } return g;
  }
  /** 말뚝 팻말: 널 하나에 그림과 룬 */
  function stakeSign(kinds, w = 0.56, seed = 1) {
    const g = new THREE.Group(), K = [].concat(kinds), h = 0.185; cyl(g, 0.026, 0.036, 0.84, 7, M.bark(0xa08868), 0, 0.42, -0.034); const sh = new THREE.Shape(), r = rng(seed * 13 + 1), j = () => (r() - 0.5) * 0.018; sh.moveTo(-w / 2, -h / 2 + j()); sh.lineTo(-w / 6, -h / 2 + j()); sh.lineTo(w / 2 + j(), -h / 2); sh.lineTo(w / 2 + 0.02, 0); sh.lineTo(w / 2 + j(), h / 2); sh.lineTo(0, h / 2 + j()); sh.lineTo(-w / 2, h / 2 + j()); sh.lineTo(-w / 2 - 0.015, 0); sh.closePath(); const G = new THREE.ExtrudeGeometry(sh, { depth: 0.026, bevelEnabled: false }); g.add(mesh(G, M.plank(0x84603c), 0, 0.68, -0.013));
    const n = Math.max(2, Math.floor((w - 0.06 - K.length * 0.165) / 0.045)); K.forEach((k, i) => { const q = icon(k, 0.155); q.position.set(-w / 2 + 0.095 + i * 0.165, 0.68, 0.0155); g.add(q); }); if (n > 1) { const q = runes(n, 0.085, seed * 5); q.position.set(-w / 2 + 0.02 + K.length * 0.165 + n * 0.0215 + 0.01, 0.675, 0.0155); g.add(q); } g.rotation.z = 0.03; return g;
  }
  /** 갈림길 팻말: 굽은 나무 기둥에 화살표 널. arms = [[그림, 방향각(월드 +x에서 반시계), 높이]] */
  function fingerPost(arms) {
    const g = new THREE.Group(); sweep(g, [V3(0, -0.05, 0), V3(0.03, 0.45, 0.01), V3(-0.015, 0.95, 0), V3(0.01, 1.44, 0)], 0.075, 0.075, M.bark(0xa08868), V3(0, 0, 1), 0.25); const top = spindle(0.26, 0x6a4a34, false); top.position.set(0.01, 1.44, 0); g.add(top); for (let i = 0; i < 5; i++) { const q = mesh(pebble(40 + i), W('rockv', 0xa89c86, 0.7, {}, 1.1), Math.cos(i * 1.7) * 0.09, 0.01, Math.sin(i * 1.7) * 0.09); q.scale.setScalar(0.06 + (i % 3) * 0.012); g.add(q); }
    arms.forEach(([kind, a, y], i) => { const w = 0.54, h = 0.165, n = new THREE.Group(); n.position.y = y; n.rotation.y = a; n.rotation.z = (i % 2 ? 1 : -1) * 0.03; g.add(n); const sh = new THREE.Shape(); sh.moveTo(-0.09, -h / 2); sh.lineTo(w, -h / 2 + 0.008); sh.lineTo(w + 0.10, 0); sh.lineTo(w, h / 2); sh.lineTo(-0.09, h / 2 - 0.006); sh.lineTo(-0.06, 0); sh.closePath(); const e = new THREE.ExtrudeGeometry(sh, { depth: 0.026, bevelEnabled: false }); e.translate(0, 0, 0.034); n.add(mesh(e, M.plank([0x84603c, 0x7a5636, 0x8e6a44][i % 3])));
      for (const s of [1, -1]) { const q = icon(kind, 0.15), t = runes(6, 0.082, i * 6 + 1), z = s > 0 ? 0.0635 : 0.0305; q.position.set(s > 0 ? 0.075 : 0.44, 0, z); t.position.set(s > 0 ? 0.315 : 0.20, 0, z); if (s < 0) q.rotation.y = t.rotation.y = Math.PI; n.add(q, t); } });
    return g;
  }

  // ---- 돌담과 성문 ----
  /** 마른돌담: 점을 이은 길을 따라. 위에는 세운 갓돌이 들쭉날쭉하고 군데군데 덩굴이 넘어온다 */
  function dryWall(pts, { h = 0.56, t = 0.30, seed = 1, vines = 0.10 } = {}) {
    const g = new THREE.Group(), r = rng(seed * 57 + 11), mt = M.wall(0xb4a68e), rk = [0xa89c86, 0xb8ab94, 0x9a907e].map((c) => W('rockv', c, 0.7, {}, 1.1));
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.6)), ry = -Math.atan2(bz - az, bx - ax);
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, hh = h * (0.93 + r() * 0.14), q = box(g, L / n + 0.03, hh, t, mt, ax + (bx - ax) * u, hh / 2 - 0.04, az + (bz - az) * u, ry); q.rotation.z = (r() - 0.5) * 0.02; }
      for (let d = 0.08; d < L; d += 0.155 + r() * 0.05) { const u = d / L, q = mesh(pebble(Math.floor(r() * 7)), rk[Math.floor(r() * 3)], ax + (bx - ax) * u, h * 1.0 + r() * 0.03, az + (bz - az) * u); q.scale.set(0.105 + r() * 0.03, 0.10 + r() * 0.045, t * (0.52 + r() * 0.12)); q.rotation.set((r() - 0.5) * 0.2, ry + (r() - 0.5) * 0.3, (r() - 0.5) * 0.4); g.add(q); }
      for (let d = 0.6; d < L - 0.4; d += 1) if (r() < vines) { const c = new Cards(), sd = r() < 0.6 ? 1 : -1, q0 = r() < 0.35 ? 2 : 1; for (let i = 0; i < 3; i++) { const s0 = 0.55 + r() * 0.3, ox = (i - 1) * 0.34 + (r() - 0.5) * 0.1; c.add(V3(ox, h - s0 * 0.86, sd * (t / 2 + 0.07)), V3(s0 / 2, 0, 0), V3(0, s0, -sd * 0.05), V3(0, 0.5, sd * 0.86), ...cellU(i === 1 ? q0 : i % 2), 0, ...cellV(i === 1 ? q0 : i % 2)); } const m = mesh(c.geo(), folMat('ivy', { sway: 0.004 }), ax + (bx - ax) * d / L, 0, az + (bz - az) * d / L, false); m.rotation.y = ry; g.add(m); }
    }
    return g;
  }
  /** 마을 문: 둥근 탑 둘을 홍예로 잇고 그 위에 작은 지붕. half = 가운데에서 탑까지 */
  function gatehouse({ half = 1.95, color = 0x3f8088, seed = 1, flag = 0xd8a030 } = {}) {
    const g = new THREE.Group(), beam = M.beam(0x6a4a34), R = 0.46, H = 2.35;
    for (const s of [-1, 1]) {
      const T = new THREE.Group(); T.position.x = s * half; g.add(T); T.add(mesh(new THREE.CylinderGeometry(R, R * 1.16, H, 14, 1, true), M.wall(STONE), 0, H / 2, 0)); const b = mesh(new THREE.CylinderGeometry(R + 0.09, R + 0.02, 0.16, 14, 1, true), M.wall(0xa89a84), 0, H + 0.02, 0); T.add(b);
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.2832; box(T, 0.075, 0.50, 0.075, beam, Math.cos(a) * (R + 0.02), H + 0.32, Math.sin(a) * (R + 0.02), -a); } const c = cone(R + 0.04, 1.15, { color, seed: seed + s, over: 0.20, bend: [s * -0.05, 0] }); c.position.y = H + 0.55; T.add(c);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, q = mesh(pebble(seed * 3 + i), W('rockv', [0xa89c86, 0xb8aa92][i % 2], 0.5, {}, 1.1), Math.cos(a) * R * 1.12, 0.02, Math.sin(a) * R * 1.12); q.scale.set(0.17, 0.13, 0.16); q.rotation.y = a; T.add(q); }
      const l = model('lantern', 0.62); l.position.set(0, H + 0.10, 0); T.add(l); const f = makeFire(0.34, 1.3); f.userData.night = true; f.position.set(0, H + 0.22, 0); T.add(f);
      for (const z of [-1, 1]) { banner(T, 0, H - 0.18, z * (R + 0.10), 0.40, 1.12, 0x2f5f86, z < 0 ? Math.PI : 0); const e = icon('star', 0.32); e.position.set(0, H - 0.66, z * (R + 0.128)); if (z < 0) e.rotation.y = Math.PI; T.add(e); }
    }
    // 홍예: 쐐기돌을 둥글게
    const w = half - R * 0.96, y0 = 1.72, n = 13, rk = [0xc4b8a2, 0xb0a48e, 0xd0c4ae]; for (let i = 0; i < n; i++) { const a = Math.PI * (i + 0.5) / n, k = 0.52, q = mesh(new THREE.BoxGeometry(0.30, 0.34, 0.44 + (i === 6 ? 0.08 : 0)), W('rockv', rk[i % 3], 0.8, {}, 1.1), Math.cos(a) * (w + 0.06), y0 + Math.sin(a) * w * k + 0.10, 0); q.rotation.z = Math.atan2(Math.sin(a) / k, Math.cos(a)); q.scale.y = 1.05; g.add(q); }
    const top = y0 + w * 0.52 + 0.24; box(g, half * 2 - R * 1.5, 0.14, 0.42, beam, 0, top + 0.02, 0); for (const x of [-0.72, 0, 0.72]) box(g, 0.09, 0.34, 0.09, beam, x, top + 0.24, 0); const rf = roof(half * 2 - R * 2 - 0.50, 0.52, 0.52, 'scale', { over: 0.20, gable: 0.10, seed: seed + 7, color, sag: 0.04 }); rf.position.y = top + 0.40; g.add(rf);
    // 별은 이맛돌 앞뒤에 붙인다 (홍예 밑에 매달면 문을 지나는 카메라에 걸린다)
    for (const z of [-1, 1]) { const e = icon('star', 0.33); e.position.set(0, y0 + w * 0.52 + 0.10, z * 0.272); if (z < 0) e.rotation.y = Math.PI; g.add(e); }
    return g;
  }

  return { icon, runes, runeGlow, decal, hangSign, stakeSign, fingerPost, dryWall, gatehouse, pebble, sweep, arc, prof, roof, spindle, starGeo, windowAt, doorAt, chimney, ivy, house, cone, tower, gilt, brass, shadeOf, archShape };
}
