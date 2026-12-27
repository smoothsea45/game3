// gear.js — 손 연장·지닌 물건 모형 (그리기만). 단위 미터, 원점 = 쥐는 자리, +Y = 자루가 뻗는 쪽(머리), -Z = 날·부리가 향한 쪽
import * as THREE from 'three';
import { objTri, makePickModel } from './orekit.js';
import { bake, foldShadow } from './merge.js';
import { makePoker, makeLongTongs } from './forgekit.js';

export function createGear(T) {
  const wood = (c = 0xb09070) => objTri(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }), T.cutwood || T.planks, 5, { ns: 0.6 });
  const steel = (c = 0x8a8c90, r = 0.42) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.92, roughness: r, normalMap: T.metal.nor, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 1.2 });
  const leather = (c = 0x6a4a34) => objTri(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }), T.leather, 5, { gain: 1.6 });
  const M = { brass: new THREE.MeshStandardMaterial({ color: 0xc8963c, metalness: 0.75, roughness: 0.36, envMapIntensity: 1.3 }), wood: wood(), dark: wood(0x7a5c42), bark: objTri(new THREE.MeshStandardMaterial({ color: 0xa89078, roughness: 1 }), T.bark, 2.2), iron: steel(0x5c5a58, 0.55), steel: steel(), edge: new THREE.MeshStandardMaterial({ color: 0xd4d8dc, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.5 }), leather: leather(), clay: new THREE.MeshStandardMaterial({ color: 0x9a6a4c, roughness: 0.75 }), straw: objTri(new THREE.MeshStandardMaterial({ color: 0xd8bc80, roughness: 1 }), T.thatch, 3), cloth: objTri(new THREE.MeshStandardMaterial({ color: 0xc8b48c, roughness: 1 }), T.fabric, 4, { sat: 0.12, gain: 1.9 }), canvas: objTri(new THREE.MeshStandardMaterial({ color: 0x9a8a62, roughness: 1 }), T.fabric, 5, { sat: 0.1, gain: 1.8 }), wool: objTri(new THREE.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 1 }), T.fabric, 3.4, { sat: 0.1, gain: 1.7 }), rope: objTri(new THREE.MeshStandardMaterial({ color: 0xb49a6c, roughness: 1 }), T.fabric, 14, { sat: 0.15, gain: 1.8 }), tan: leather(0x8c6644), paper: new THREE.MeshStandardMaterial({ color: 0xe2d4b4, roughness: 0.95, side: THREE.DoubleSide }), bread: new THREE.MeshStandardMaterial({ color: 0xb8803c, roughness: 0.9 }) };
  const put = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // 자루: 가볍게 휜 타원 단면 (휨 bow: 가운데가 -Z로 나온다)
  function haft(L, r = 0.0165, bow = 0.0, mat = M.wood, flare = 1.25) {
    const N = 14, R = 9, P = [], I = [];
    for (let i = 0; i <= N; i++) { const t = i / N, y = -0.06 + t * (L + 0.06), k = r * (t < 0.12 ? flare - (flare - 1) * (t / 0.12) : 1 + 0.12 * Math.max(0, t - 0.8) / 0.2), z = -bow * Math.sin(t * Math.PI) + bow * 0.6 * Math.sin(t * Math.PI * 2); for (let j = 0; j < R; j++) { const a = j / R * Math.PI * 2; P.push(Math.cos(a) * k * 0.82, y, z + Math.sin(a) * k * 1.15); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; I.push(a, a + R, b, b, a + R, b + R); }
    const c0 = P.length / 3; P.push(0, -0.063, 0, 0, L + 0.004, 0); for (let j = 0; j < R; j++) { I.push(c0, j, (j + 1) % R, c0 + 1, N * R + (j + 1) % R, N * R + j); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return [g, mat];
  }
  // 판에서 떠 낸 쇠붙이: 윤곽 [[z, y]…]을 두께로 뽑고, z에 따라 얇아진다 thick(z)
  function plate(pts, thick, mat, seg = 1) {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, steps: seg, curveSegments: 6 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getX(i), y = p.getY(i), x = (p.getZ(i) - 0.5) * thick(z, y); p.setXYZ(i, x, y, z); }
    g.computeVertexNormals(); return [g, mat];
  }
  const curve = (pts, n = 5) => new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(pts.length * n).map((v) => [v.x, v.y]);

  // 싸리 엮음 그림: 날대 사이로 씨줄이 하나씩 엇갈려 넘나든다
  let weaveT = null;
  function weave() {
    if (weaveT) return weaveT; const c = document.createElement('canvas'), W = 512, H = 256, nx = 20, ny = 14; c.width = W; c.height = H; const x = c.getContext('2d'), sx = W / nx, sy = H / ny; x.fillStyle = '#5f3c1c'; x.fillRect(0, 0, W, H); let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < nx; i++) { const g = x.createLinearGradient(i * sx + sx * 0.32, 0, i * sx + sx * 0.68, 0); g.addColorStop(0, '#6d4520'); g.addColorStop(0.5, '#b98548'); g.addColorStop(1, '#6d4520'); x.fillStyle = g; x.fillRect(i * sx + sx * 0.32, 0, sx * 0.36, H); }
    for (let j = 0; j < ny; j++) { const tone = 0.86 + rnd() * 0.24; for (let i = -1; i < nx; i++) { if ((i + j) & 1) continue; const x0 = i * sx + sx * 0.30, w = sx * 1.40, y0 = j * sy + sy * 0.04, h = sy * 0.92, g = x.createLinearGradient(0, y0, 0, y0 + h), q = (a) => `rgb(${a.map((v) => Math.min(255, v * tone * (0.95 + rnd() * 0.1)) | 0).join(',')})`; g.addColorStop(0, q([232, 184, 116])); g.addColorStop(0.45, q([204, 150, 84])); g.addColorStop(1, q([128, 82, 40])); x.fillStyle = g; for (const o of [0, W]) { x.beginPath(); x.ellipse(x0 + w / 2 + (i < 0 ? o : 0), y0 + h / 2, w / 2 + sx * 0.16, h / 2, 0, 0, 7); x.fill(); } } }
    weaveT = new THREE.CanvasTexture(c); weaveT.colorSpace = THREE.SRGBColorSpace; weaveT.wrapS = THREE.RepeatWrapping; weaveT.anisotropy = 4; weaveT.userData = { keep: 1 }; return weaveT;
  }
  const G = {
    pick: (lv = 1) => makePickModel(T, lv, { L: 0.8 }),
    axe: (lv = 1) => {
      const g = new THREE.Group(), L = 0.78; put(g, ...haft(L, 0.0165, 0.012)); const y = L - 0.05, st = lv > 1 ? M.steel : M.iron;
      const out = [[0.026, y + 0.036], [-0.03, y + 0.030], ...curve([[-0.03, y + 0.030], [-0.09, y + 0.040], [-0.148, y + 0.066]], 4), ...curve([[-0.148, y + 0.066], [-0.160, y + 0.005], [-0.146, y - 0.082]], 5), ...curve([[-0.146, y - 0.082], [-0.092, y - 0.046], [-0.03, y - 0.030]], 4), [0.026, y - 0.034]];
      put(g, ...plate(out, (z) => (z > -0.025 ? 0.038 : 0.036 * Math.max(0.12, 1 - (-z - 0.025) / 0.125)), st));
      put(g, ...plate([[-0.134, y + 0.060], ...curve([[-0.149, y + 0.067], [-0.1615, y + 0.005], [-0.147, y - 0.083]], 5), [-0.133, y - 0.074], ...curve([[-0.133, y - 0.074], [-0.146, y + 0.004], [-0.134, y + 0.060]], 4)], (z) => 0.0068 * Math.max(0.1, 1 - (-z - 0.13) / 0.032), M.edge));
      return g;
    },
    adze: () => {
      const g = new THREE.Group(), L = 0.68; put(g, ...haft(L, 0.0165, 0.018)); const y = L - 0.02;
      put(g, new THREE.BoxGeometry(0.044, 0.056, 0.07), M.iron, 0, y, 0.004);
      const P = [], I = [], n = 8; for (let i = 0; i <= n; i++) { const t = i / n, a = t * 1.05, z = -0.03 - Math.sin(a) * 0.17, yy = y + 0.014 - (1 - Math.cos(a)) * 0.17, w = 0.022 + 0.026 * t, h = 0.009 * (1 - t) + 0.001; P.push(-w, yy + h, z, w, yy + h, z, w, yy - h, z, -w, yy - h, z); if (i < n) for (let k = 0; k < 4; k++) { const a0 = i * 4 + k, b0 = i * 4 + (k + 1) % 4; I.push(a0, b0, a0 + 4, b0, b0 + 4, a0 + 4); } }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setIndex(I); const nn = ge.toNonIndexed(); nn.computeVertexNormals(); put(g, nn, M.steel).material.side = THREE.DoubleSide; return g;
    },
    saw: () => {      // 외손 가로톱: 넓은 날 + 닫힌 나무 손잡이
      const g = new THREE.Group(), pts = [[0.03, 0.10], ...curve([[0.03, 0.10], [0.012, 0.5], [-0.018, 0.98]], 5), [-0.052, 0.985]], n = 46; for (let i = 0; i <= n; i++) { const t = i / n, y = 0.97 - t * 0.86, z = -0.062 - 0.016 * Math.sin(t * Math.PI); pts.push([z - 0.012, y + 0.008], [z, y]); } pts.push([-0.05, 0.10]);
      put(g, ...plate(pts, () => 0.0022, M.steel)); const h = new THREE.TorusGeometry(0.052, 0.0125, 8, 18); put(g, h, M.dark, 0, 0.03, -0.005).rotation.y = Math.PI / 2; put(g, new THREE.BoxGeometry(0.024, 0.07, 0.085), M.dark, 0, 0.105, -0.01); return g;
    },
    tamp: () => {     // 달굿대: 통나무 메 + 긴 자루
      const g = new THREE.Group(); put(g, ...haft(1.0, 0.02, 0, M.wood)); const b = put(g, new THREE.CylinderGeometry(0.082, 0.092, 0.34, 14), M.bark, 0, 1.12, 0); b.castShadow = true; for (const y of [0.98, 1.27]) put(g, new THREE.CylinderGeometry(0.0925, 0.0925, 0.022, 16, 1, true), M.iron, 0, y, 0); put(g, new THREE.CircleGeometry(0.084, 14), M.wood, 0, 1.291, 0).rotation.x = -Math.PI / 2; return g;
    },
    hammer: () => {
      const g = new THREE.Group(); put(g, ...haft(0.34, 0.0145, 0)); put(g, new THREE.BoxGeometry(0.042, 0.044, 0.085), M.iron, 0, 0.335, -0.012); put(g, new THREE.CylinderGeometry(0.022, 0.026, 0.03, 8), M.steel, 0, 0.335, -0.066).rotation.x = Math.PI / 2; const w = put(g, new THREE.CylinderGeometry(0.006, 0.022, 0.05, 4, 1), M.iron, 0, 0.335, 0.052); w.rotation.set(Math.PI / 2, Math.PI / 4, 0); return g;
    },
    mallet: () => { const g = new THREE.Group(); put(g, ...haft(0.28, 0.014, 0)); put(g, new THREE.CylinderGeometry(0.05, 0.043, 0.13, 12), M.dark, 0, 0.29, 0); return g; },
    chisel: () => { const g = new THREE.Group(); put(g, new THREE.CylinderGeometry(0.009, 0.009, 0.19, 8), M.steel, 0, 0.05, 0); put(g, new THREE.CylinderGeometry(0.012, 0.004, 0.03, 8), M.edge, 0, -0.06, 0).scale.x = 1.5; return g; },
    tongs: () => { const g = new THREE.Group(); for (const s of [-1, 1]) { const a = put(g, new THREE.BoxGeometry(0.008, 0.46, 0.011), M.iron, s * 0.013, 0.16, 0); a.rotation.z = s * 0.045; const b = put(g, new THREE.BoxGeometry(0.009, 0.1, 0.018), M.iron, s * -0.006, 0.43, 0); b.rotation.z = -s * 0.1; } return g; },
    // 약초괭이: 곧은 자루에 한쪽은 휘어 내려온 넓은 날, 한쪽은 두 갈래 갈퀴 (날이 -Z). 땅에 닿는 날끝 = (0, 0.158, -0.208)
    homi: (lv = 1) => {
      const g = new THREE.Group(), st = lv > 2 ? M.steel : M.iron, h = put(g, new THREE.CylinderGeometry(0.0135, 0.0150, 0.300, 10, 6), M.wood, 0, 0.076, 0); h.scale.z = 1.18; put(g, new THREE.SphereGeometry(0.0175, 12, 8), M.wood, 0, -0.074, 0).scale.set(1, 0.7, 1.15);
      for (let i = 0; i < 5; i++) put(g, new THREE.TorusGeometry(0.0150, 0.0036, 6, 14), M.leather, 0, -0.040 + i * 0.0068, 0).rotation.x = Math.PI / 2; put(g, new THREE.CylinderGeometry(0.0165, 0.0165, 0.010, 14), M.brass, 0, 0.158, 0); put(g, new THREE.CylinderGeometry(0.0120, 0.0135, 0.012, 10), M.wood, 0, 0.231, 0);
      const eye = put(g, new THREE.CylinderGeometry(0.0215, 0.0225, 0.046, 14), st, 0, 0.198, 0); eye.scale.z = 1.15;
      const P = [], I = [], n = 14; for (let i = 0; i <= n; i++) { const t = i / n, z = -0.014 - t * 0.194, y = 0.203 - 0.045 * t * t, hw = 0.0125 + 0.030 * Math.pow(t, 1.35) + 0.004 * Math.sin(Math.PI * t), th = 0.0085 * Math.pow(1 - t, 0.9) + 0.0012; for (const [x, dy, dz] of [[-hw, 0, -0.010 * t * t * -1], [0, th, 0], [hw, 0, 0.010 * t * t], [0, -th, 0]]) P.push(x, y + dy, z + dz); if (i < n) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; I.push(a, b, a + 4, b, b + 4, a + 4); } } I.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setIndex(I); const nn = ge.toNonIndexed(); nn.computeVertexNormals(); const b = put(g, nn, st); b.material = st.clone(); b.material.side = THREE.DoubleSide;
      { const E = [], J = []; for (let i = 0; i <= 8; i++) { const u = i / 8 * 2 - 1, x = u * 0.0425, z0 = -0.208 + 0.010 * u * u, y0 = 0.1580; for (const [z, y] of [[z0 - 0.0015, y0 - 0.0006], [z0 + 0.018, y0 + 0.0098]]) E.push(x * (z > z0 ? 0.94 : 1), y + 0.0012, z); if (i < 8) { const a = i * 2; J.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(E, 3)); e.setIndex(J); e.computeVertexNormals(); const q = put(g, e, M.edge.clone()); q.material.side = THREE.DoubleSide; }
      for (const s of [-1, 1]) put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.202, 0.012], [s * 0.014, 0.206, 0.040], [s * 0.019, 0.200, 0.085], [s * 0.017, 0.172, 0.128]].map((q) => new THREE.Vector3(...q))), 14, 0.0056, 7), st); for (const s of [-1, 1]) { const c = put(g, new THREE.ConeGeometry(0.0056, 0.030, 7), M.edge, s * 0.0166, 0.160, 0.139); c.rotation.x = Math.PI - 0.62; }
      return g;
    },
    // 다래끼: 싸리로 엮은 작은 바구니 (원점 = 바닥)
    darae: () => {
      const g = new THREE.Group(), R = 18, N = 44, pr = (t) => 0.084 + 0.040 * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.80)) - 0.006 * t, P = [], UV = [], I = [], C = [];
      for (const [o, sd] of [[0, 1], [-0.004, -1]]) { const b0 = P.length / 3; for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const t = j / R, h = i / N * Math.PI * 2, r = pr(t) + o, k = sd < 0 ? 0.42 + 0.30 * t : 0.72 + 0.32 * t; P.push(Math.cos(h) * r, 0.004 + t * 0.158, Math.sin(h) * r); UV.push(i / N * 2, t); C.push(k, k, k); if (j < R && i < N) { const q = b0 + j * (N + 1) + i; sd > 0 ? I.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2) : I.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } } }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); ge.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); ge.setIndex(I); ge.computeVertexNormals(); const w = weave(); put(g, ge, new THREE.MeshStandardMaterial({ map: w, bumpMap: w, bumpScale: 1.2, vertexColors: true, roughness: 0.85 }));
      // 테: 비스듬히 감은 싸리
      const n = 34, wrap = new THREE.TorusGeometry(pr(1), 0.0075, 8, n * 4), q = wrap.attributes.position, col = []; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), h = Math.atan2(y, x), v = Math.atan2(z, Math.hypot(x, y) - pr(1)), s = Math.sin(h * n + v * 1.0), k = 1 + 0.10 * s; q.setXYZ(i, Math.cos(h) * (pr(1) + Math.cos(v) * 0.0075 * k), Math.sin(h) * (pr(1) + Math.cos(v) * 0.0075 * k), Math.sin(v) * 0.0075 * k); const c = s > -0.45 ? 0.9 + 0.1 * s : 0.5; col.push(0.46 * c, 0.25 * c, 0.095 * c); } wrap.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); wrap.computeVertexNormals();
      const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), rim = put(g, wrap, vc, 0, 0.162, 0); rim.rotation.x = Math.PI / 2; put(g, new THREE.CylinderGeometry(pr(0) - 0.004, pr(0) - 0.004, 0.008, 24), M.dark, 0, 0.006, 0);
      const st = put(g, new THREE.TorusGeometry(pr(1) - 0.002, 0.0055, 6, 30, Math.PI), vc.clone(), 0, 0.160, 0); { const m = st.geometry.attributes.position.count, k = new Float32Array(m * 3); for (let i = 0; i < m; i++) k.set([0.27, 0.135, 0.052], i * 3); st.geometry.setAttribute('color', new THREE.BufferAttribute(k, 3)); } st.rotation.set(-1.05, 0.4, 0, 'YXZ'); return g;
    },
    // 가마 앞 연장: 쇠꼬챙이·긴 집게(forgekit.js), 불붙은 가지, 숯과 광석을 떠 넣는 삽
    poker: () => makePoker(), ltongs: () => makeLongTongs(),
    brand: () => { const g = new THREE.Group(), c = new THREE.CatmullRomCurve3([[0, -0.07, 0], [0.006, 0.12, 0.004], [-0.004, 0.30, -0.003], [0.007, 0.50, 0.002]].map((q) => new THREE.Vector3(...q))); put(g, new THREE.TubeGeometry(c, 14, 0.0125, 7), M.bark); const t = put(g, new THREE.CylinderGeometry(0.0085, 0.0135, 0.13, 7), new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: 1, emissive: 0xff5a14, emissiveIntensity: 1.6 }), 0.004, 0.485, 0.001); t.rotation.z = -0.05; for (const [y, a] of [[0.17, 0.9], [0.33, -0.8]]) { const q = put(g, new THREE.CylinderGeometry(0.0035, 0.0060, 0.07, 5), M.bark, Math.sin(a) * 0.026, y + 0.02, 0); q.rotation.z = -a; } return g; },
    // 숯삽: 나무 자루에 박은 오목한 쇠삽. 끝(+Y)의 -Z 쪽이 담는 면이다. fill(k) = 담긴 몫 (숯 사이로 붉은 광석이 섞였다)
    shovel: () => {
      const g = new THREE.Group(); put(g, ...haft(1.00, 0.0160, 0.006)); put(g, new THREE.CylinderGeometry(0.0225, 0.0200, 0.12, 12), M.iron, 0, 0.965, 0);
      const A = 12, B = 9, P = [], I = [], w = (t) => 0.112 * (0.80 + 0.28 * Math.min(1, t * 3.2)) * (t > 0.86 ? 1 - ((t - 0.86) / 0.14) ** 2 * 0.16 : 1), dip = (x, t) => -0.034 * x * x * (1 - 0.45 * t) - 0.040 * Math.max(0, 1 - t * 3.4) ** 1.6 * (1 - 0.25 * x * x) + 0.014 * Math.sin(Math.PI * Math.min(1, t * 1.1));
      for (const [o, sd] of [[0, 1], [0.0042, -1]]) { const b0 = P.length / 3; for (let i = 0; i <= B; i++) for (let j = 0; j <= A; j++) { const t = i / B, x = j / A * 2 - 1; P.push(x * w(t), 0.992 + t * 0.270, dip(x, t) + o); if (i < B && j < A) { const q = b0 + i * (A + 1) + j; sd > 0 ? I.push(q, q + A + 1, q + 1, q + 1, q + A + 1, q + A + 2) : I.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } } }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setIndex(I); ge.computeVertexNormals(); const mt = M.iron.clone(); mt.side = THREE.DoubleSide; put(g, ge, mt);
      const load = new THREE.Group(), coal = new THREE.MeshStandardMaterial({ color: 0x24201e, roughness: 0.8 }), ore = new THREE.MeshStandardMaterial({ color: 0x8a4a34, roughness: 0.85 }), S = []; load.userData.live = true; let r = 11; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 26; i++) { const up = i >= 15 ? 1 : 0, a = i * 2.39996, q = Math.sqrt(((up ? i - 15 : i) + 0.5) / (up ? 11 : 15)), o = i % 5 === 3, c = (o ? 0.021 : 0.026) * (0.82 + rnd() * 0.45), k = new THREE.DodecahedronGeometry(1, 0), p = k.attributes.position; for (let j = 0; j < p.count; j++) { const h = 0.78 + 0.42 * (Math.abs(Math.sin(p.getX(j) * 12.9 + p.getY(j) * 78.2 + p.getZ(j) * 37.7 + i) * 43758.5) % 1); p.setXYZ(j, p.getX(j) * h, p.getY(j) * h * (o ? 1 : 1.35), p.getZ(j) * h); } k.computeVertexNormals();
        const m = put(load, k, o ? ore : coal, Math.sin(a) * q * 0.086 * (1 - up * 0.30), 1.128 + Math.cos(a) * q * 0.105 * (1 - up * 0.30), -0.016 - up * 0.034 - 0.016 * q * q); m.scale.setScalar(c); m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); S.push(m); }
      g.add(load); g.userData.fill = (k) => S.forEach((m, i) => { m.visible = i < Math.round(k * S.length); }); return g;
    },
    broom: () => { const g = new THREE.Group(); put(g, ...haft(1.05, 0.0135, 0)); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.012 + 0.03 * Math.sqrt(i / 26), s = put(g, new THREE.CylinderGeometry(0.0022, 0.0045, 0.44, 4), M.straw, Math.cos(a) * r * 1.7, 1.22, Math.sin(a) * r); s.rotation.set(Math.sin(a) * r * 5, 0, -Math.cos(a) * r * 6); } put(g, new THREE.TorusGeometry(0.03, 0.007, 6, 12), M.leather, 0, 1.06, 0).rotation.x = Math.PI / 2; return g; },
    cane: () => { const g = new THREE.Group(); put(g, ...haft(0.92, 0.0135, 0.015, M.dark, 1.0)); const k = put(g, new THREE.SphereGeometry(0.027, 10, 8), M.dark, 0, -0.07, 0); k.scale.set(0.9, 0.8, 1.2); return g; },
    mug: () => { const g = new THREE.Group(); put(g, new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.041, 0.03], [0.038, 0.095], [0.034, 0.095], [0.036, 0.03], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 16), M.clay, 0, -0.04, -0.055); const h = put(g, new THREE.TorusGeometry(0.026, 0.006, 6, 12, Math.PI), M.clay, 0, 0.008, -0.014); h.rotation.set(0, -Math.PI / 2, -Math.PI / 2); return g; },
    ladle: () => { const g = new THREE.Group(); put(g, ...haft(0.50, 0.0085, 0, M.dark, 1.0)); const b = put(g, new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), M.dark, 0, 0.525, -0.032); b.material = b.material.clone(); b.material.side = THREE.DoubleSide; b.rotation.x = -Math.PI / 2; return g; },
    // 부엌칼: 나무 자루에 박은 넓적한 무쇠 날 (자루 끝 → 날 끝이 +Y, 날이 -Z)
    knife: () => {
      const g = new THREE.Group(), h = put(g, new THREE.CylinderGeometry(0.0135, 0.0155, 0.125, 10, 3), M.wood, 0, 0.0, 0); h.scale.z = 1.25; put(g, new THREE.CylinderGeometry(0.0145, 0.0145, 0.010, 10), M.iron, 0, 0.066, 0).scale.z = 1.2;
      const back = [[0.012, 0.068], [0.013, 0.16], [0.006, 0.225], [-0.012, 0.256]], edge = curve([[-0.012, 0.256], [-0.030, 0.232], [-0.037, 0.17], [-0.036, 0.088]], 5);
      put(g, ...plate([...back, ...edge, [-0.030, 0.080], [-0.008, 0.074]], (z) => 0.0048 * Math.max(0.10, Math.min(1, (z + 0.038) / 0.040)), M.iron)); put(g, ...plate([[-0.030, 0.236], ...edge.slice(3), [-0.030, 0.090]], (z) => 0.0030 * Math.max(0.08, (z + 0.038) / 0.012), M.edge)); return g;
    },
    // 낫: 자루 끝에서 ㄱ자로 꺾여 휜 날 (안쪽이 날)
    sickle: (lv = 1) => {
      const g = new THREE.Group(), L = 0.33, st = lv > 1 ? M.steel : M.iron; put(g, ...haft(L, 0.0135, 0.006)); put(g, new THREE.CylinderGeometry(0.0155, 0.0150, 0.022, 10), M.iron, 0, L - 0.012, 0);
      const back = curve([[0.006, L - 0.004], [-0.020, L + 0.026], [-0.090, L + 0.034], [-0.170, L + 0.012], [-0.246, L - 0.052]], 5), edge = curve([[-0.246, L - 0.052], [-0.168, L - 0.016], [-0.092, L - 0.002], [-0.028, L - 0.010], [0.006, L - 0.022]], 5);
      put(g, ...plate([...back, ...edge.slice(1)], (z, y) => 0.0044, st)); put(g, ...plate([...edge.slice(0, -6), ...edge.slice(0, -6).reverse().map(([z, y]) => [z, y + 0.011])], () => 0.0050, M.edge)); return g;
    },
    // 모시칼: 손바닥에 쥐는 짧은 나무에 박은 반달 날
    mosi: () => {
      const g = new THREE.Group(), h = put(g, new THREE.CylinderGeometry(0.0125, 0.0140, 0.088, 10, 2), M.wood, 0, 0.0, 0); h.scale.z = 1.3; put(g, new THREE.CylinderGeometry(0.0138, 0.0138, 0.009, 10), M.iron, 0, 0.046, 0).scale.z = 1.25;
      const a = curve([[0.026, 0.050], [0.030, 0.088], [0.012, 0.118], [-0.018, 0.122]], 5), b = curve([[-0.018, 0.122], [-0.004, 0.098], [-0.002, 0.074], [-0.012, 0.050]], 5); put(g, ...plate([...a, ...b.slice(1)], () => 0.0030, M.steel)); put(g, ...plate([...b, ...b.slice().reverse().map(([z, y]) => [z + 0.006, y])], () => 0.0036, M.edge)); return g;
    },
    // 바늘
    needle: () => { const g = new THREE.Group(); put(g, new THREE.CylinderGeometry(0.00095, 0.0002, 0.058, 6), M.edge, 0, 0.012, 0).rotation.x = Math.PI; put(g, new THREE.TorusGeometry(0.0014, 0.0005, 5, 8), M.edge, 0, -0.017, 0); return g; },
    // 방망이: 손잡이가 잘록한 통나무
    club: () => { const g = new THREE.Group(); put(g, new THREE.LatheGeometry([[0, -0.075], [0.016, -0.072], [0.018, -0.060], [0.0135, -0.048], [0.0130, 0.045], [0.0205, 0.085], [0.0265, 0.13], [0.0275, 0.27], [0.024, 0.292], [0, 0.297]].map(([x, y]) => new THREE.Vector2(x, y)), 16), M.wood); return g; },
    // 뒤집개 포크: 나무 자루 + 꼬인 쇠대 + 두 갈래 (끝이 +Y)
    sticks: () => { const g = new THREE.Group(); const h = put(g, new THREE.CylinderGeometry(0.0075, 0.0092, 0.125, 10, 3), M.dark, 0, 0.0, 0); h.scale.z = 1.2; put(g, new THREE.CylinderGeometry(0.0098, 0.0092, 0.010, 10), M.brass, 0, 0.064, 0); put(g, new THREE.SphereGeometry(0.0092, 10, 8), M.brass, 0, -0.064, 0); const T1 = put(g, new THREE.BoxGeometry(0.0062, 0.150, 0.0062, 1, 26, 1), M.iron, 0, 0.142, 0), p = T1.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = y * 60, x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)); } T1.geometry.computeVertexNormals();
      for (const s of [-1, 1]) put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.212, 0], [s * 0.010, 0.226, 0], [s * 0.0115, 0.262, -0.001], [s * 0.0095, 0.302, -0.006]].map((q) => new THREE.Vector3(...q))), 12, 0.0030, 6), M.steel); return g; },
    brush: () => { const g = new THREE.Group(); put(g, new THREE.CylinderGeometry(0.0075, 0.009, 0.20, 8), M.wood, 0, 0.04, 0); put(g, new THREE.CylinderGeometry(0.0125, 0.0095, 0.030, 10), M.leather, 0, 0.146, 0); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.010 * Math.sqrt(i / 16), q = put(g, new THREE.CylinderGeometry(0.0011, 0.0022, 0.060, 4), M.straw, Math.cos(a) * r * 1.5, 0.188, Math.sin(a) * r); q.rotation.set(Math.sin(a) * r * 8, 0, -Math.cos(a) * r * 9); } return g; },
    paddle: () => { const g = new THREE.Group(); put(g, new THREE.CylinderGeometry(0.0085, 0.0105, 0.25, 9), M.wood, 0, 0.06, 0); const b = put(g, new THREE.SphereGeometry(0.036, 16, 10), M.wood, 0, 0.222, 0); b.scale.set(0.88, 1.38, 0.17); return g; },
    // 짚수세미: 짚 한 줌을 접어 묶은 것
    wisp: () => { const g = new THREE.Group(); for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 0.019 * Math.sqrt(i / 30), q = put(g, new THREE.CylinderGeometry(0.0030, 0.0019, 0.118 + 0.012 * Math.sin(i * 5), 5), M.straw, Math.cos(a) * r * 1.5, 0.034, Math.sin(a) * r * 1.5); q.rotation.set(Math.sin(a) * r * 11, 0, -Math.cos(a) * r * 11); } put(g, new THREE.TorusGeometry(0.0205, 0.0050, 6, 16), M.straw, 0, 0.010, 0).rotation.x = Math.PI / 2; return g; },
    basket: () => { const g = new THREE.Group(); put(g, new THREE.CylinderGeometry(0.17, 0.125, 0.17, 18, 1, true), M.straw, 0, 0.24, 0).material = Object.assign(M.straw.clone(), { side: THREE.DoubleSide, onBeforeCompile: M.straw.onBeforeCompile, customProgramCacheKey: M.straw.customProgramCacheKey }); put(g, new THREE.CircleGeometry(0.13, 16), M.straw, 0, 0.17, 0).rotation.x = -Math.PI / 2; put(g, new THREE.TorusGeometry(0.17, 0.011, 6, 22), M.straw, 0, 0.325, 0).rotation.x = Math.PI / 2; put(g, new THREE.TorusGeometry(0.165, 0.009, 6, 18, Math.PI), M.dark, 0, 0.32, 0).rotation.x = Math.PI; return g; },
    book: () => { const g = new THREE.Group(); put(g, new THREE.BoxGeometry(0.17, 0.235, 0.028), M.leather, 0, 0.09, -0.02); put(g, new THREE.BoxGeometry(0.162, 0.226, 0.022), M.paper, 0.006, 0.09, -0.02); return g; },
    hoe: () => { const g = new THREE.Group(); put(g, ...haft(1.25, 0.0155, 0)); put(g, new THREE.BoxGeometry(0.03, 0.035, 0.05), M.iron, 0, 1.24, -0.005); const b = put(g, new THREE.BoxGeometry(0.13, 0.008, 0.16), M.iron, 0, 1.215, -0.095); b.rotation.x = 0.35; return g; },
    spear: () => { const g = new THREE.Group(); put(g, ...haft(1.86, 0.0155, 0)); put(g, new THREE.CylinderGeometry(0.0125, 0.019, 0.12, 10), M.iron, 0, 1.90, 0); put(g, ...plate([[0, 1.95], [-0.031, 2.01], [0, 2.17], [0.031, 2.01]], () => 0.011, M.steel)).rotation.y = Math.PI / 2; return g; },
    lantern: () => {      // 허리 등: 쇠 테 + 뿔(반투명) 창
      const g = new THREE.Group(), horn = new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff8020, emissiveIntensity: 1.6, roughness: 0.5, transparent: true, opacity: 0.85 }); put(g, new THREE.CylinderGeometry(0.036, 0.038, 0.085, 8), horn, 0, -0.115, 0); for (const y of [-0.162, -0.069]) put(g, new THREE.CylinderGeometry(0.045, 0.045, 0.011, 12), M.iron, 0, y, 0); put(g, new THREE.ConeGeometry(0.044, 0.038, 12), M.iron, 0, -0.045, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; put(g, new THREE.CylinderGeometry(0.003, 0.003, 0.09, 5), M.iron, Math.cos(a) * 0.041, -0.115, Math.sin(a) * 0.041); } put(g, new THREE.TorusGeometry(0.017, 0.0028, 6, 14), M.iron, 0, -0.014, 0); g.userData.horn = horn; return g;
    },
    // 등짐: 가방이 커질수록 자루 → 배낭 → 말아 얹은 담요 → 나무 틀에 멘 큰 가죽 짐 → 버들 바구니
    pack: (lv = 1) => {
      const g = new THREE.Group(), k = Math.min(5, lv);
      // 불룩한 자루·주머니: 둥근 네모, 아래로 처지고 주름이 진다
      const bag = (w, h, d, mat, x, y, z, o = {}) => {
        const ge = new THREE.SphereGeometry(1, 40, 30), p = ge.attributes.position, sq = o.sq ?? 0.5, sag = o.sag ?? 0.16, fold = o.fold ?? 0.02;
        for (let i = 0; i < p.count; i++) {
          const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), sq), a = Math.atan2(p.getX(i), p.getZ(i)); let X = f(p.getX(i)), Y = f(p.getY(i)), Z = f(p.getZ(i)); const t = (Y + 1) / 2, neck = o.neck ? THREE.MathUtils.smoothstep(t, 0.66, 0.98) : 0;
          const n = Math.sin(a * 7 + Y * 2.3) * fold * (0.4 + neck * 3.2) + Math.sin(X * 5 + Y * 6.5) * fold * 0.8 + Math.sin(Y * 11 - X * 3 + Z * 4) * fold * 0.5, wide = 1 + sag * (1 - t) - sag * 0.6 * t; X *= wide * (1 + n) * (1 - neck * 0.72); Z *= wide * (1 + n) * (1 - neck * 0.66); if (Z > 0.55) Z = 0.55 + (Z - 0.55) * 0.3;
          p.setXYZ(i, X * w, Y * h, Z * d);
        }
        ge.computeVertexNormals(); return put(g, ge, mat, x, y, z);
      };
      // 띠: 점들을 잇는 납작한 가죽끈 (바깥 = 중심축에서 멀어지는 쪽)
      const strap = (pts, mat, w = 0.017, th = 0.004, cx = 0, cz = 0.06) => {
        const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), N = 34, P = [], I = [], tn = new THREE.Vector3(), o = new THREE.Vector3(), sd = new THREE.Vector3(), q = new THREE.Vector3();
        for (let i = 0; i <= N; i++) { c.getPoint(i / N, q); c.getTangent(i / N, tn); o.set(q.x - Math.sign(q.x) * cx, 0.35 * q.y, q.z - cz).normalize(); o.addScaledVector(tn, -o.dot(tn)).normalize(); sd.crossVectors(tn, o); for (const [u, v] of [[-1, 0], [-0.9, 1], [0.9, 1], [1, 0]]) P.push(q.x + sd.x * u * w + o.x * v * th, q.y + sd.y * u * w + o.y * v * th, q.z + sd.z * u * w + o.z * v * th); }
        for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; I.push(a, a + 4, b, b, a + 4, b + 4); }
        const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setIndex(I); ge.computeVertexNormals(); const m = put(g, ge, mat); m.material = mat; return m;
      };
      const tube = (pts, r, mat, n = 28) => put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), n, r, 7), mat);
      const buckle = (x, y, z, rx = 0) => { const b = put(g, new THREE.TorusGeometry(0.0125, 0.0026, 6, 4), M.iron, x, y, z); b.rotation.set(rx, 0, Math.PI / 4); return b; };
      // 어깨끈: 등짐 위에서 어깨를 넘어 가슴, 겨드랑이 밑을 지나 등짐 아래로
      for (const s of [-1, 1]) {
        const way = [[s * 0.062, 0.135, -0.005], [s * 0.088, 0.225, 0.045], [s * 0.112, 0.235, 0.125], [s * 0.128, 0.135, 0.222], [s * 0.150, 0.015, 0.232], [s * 0.182, -0.075, 0.155], [s * 0.160, -0.125, 0.045], [s * 0.095, -0.135, -0.02]];
        k <= 1 ? tube(way, 0.0072, M.rope, 40) : strap(way, M.leather, 0.018, 0.005);
        if (k > 1) buckle(s * 0.139, 0.06, 0.238, -0.2);
      }
      if (k <= 1) {      // 아마포 자루: 목을 끈으로 묶었다
        bag(0.128, 0.185, 0.082, M.cloth, 0, -0.005, -0.085, { neck: true, fold: 0.026, sq: 0.62 }); const t = put(g, new THREE.TorusGeometry(0.040, 0.0075, 7, 20), M.rope, 0, 0.140, -0.080); t.rotation.x = Math.PI / 2; t.scale.set(1.12, 1, 1);
        bag(0.058, 0.032, 0.046, M.cloth, 0, 0.176, -0.080, { fold: 0.08, sq: 0.8, sag: -0.35 }); tube([[0.03, 0.140, -0.115], [0.045, 0.10, -0.140], [0.040, 0.055, -0.158]], 0.0045, M.rope, 12); tube([[0.02, 0.140, -0.118], [0.012, 0.105, -0.146], [0.016, 0.075, -0.160]], 0.0045, M.rope, 12);
        for (const [x, y] of [[-0.05, -0.07]]) { const q = put(g, new THREE.BoxGeometry(0.052, 0.048, 0.004), M.canvas, x, y, -0.168); q.rotation.set(0.06, 0.12, 0.2); }
      } else {
        const s = 0.90 + k * 0.05, W = 0.152 * s, H = 0.178 * s, D = 0.088 * s, z0 = -0.092 * s, body = k >= 4 ? M.tan : M.canvas;
        if (k === 5) {   // 버들고리 바구니
          const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(new THREE.Vector2(0.62 + 0.40 * Math.pow(t, 0.8) + (i % 2) * 0.03, t * 2 - 1)); } const ge = new THREE.LatheGeometry(pts, 44), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), row = Math.round((p.getY(i) + 1) * 9), b = 1 + 0.028 * Math.sin(a * 22 + row * Math.PI); p.setXYZ(i, p.getX(i) * b * W * 1.12, p.getY(i) * H * 1.2, p.getZ(i) * b * D * 1.25); } ge.computeVertexNormals(); const q = put(g, ge, M.straw, 0, 0.0, z0 - 0.012); q.material = M.straw; bag(W * 1.02, 0.05, D * 1.1, M.cloth, 0, H * 1.12, z0 - 0.012, { fold: 0.05 });
        } else {
          bag(W, H, D, body, 0, -0.005, z0); bag(W * 0.965, H * 0.30, D * 0.975, M.leather, 0, -H * 0.74, z0, { fold: 0.008, sag: 0.05 });      // 바닥은 가죽을 덧댔다
          const fl = bag(W * 1.035, H * 0.40, D * 1.06, k >= 4 ? M.leather : M.tan, 0, H * 0.66, z0 - 0.002, { sq: 0.44, fold: 0.010, sag: 0.02 }); fl.rotation.x = 0.05;
          for (const x of [-0.066, 0.066]) { strap([[x, H * 0.98, z0 - D * 0.35], [x, H * 0.60, z0 - D * 1.13], [x, H * 0.10, z0 - D * 1.14], [x, -H * 0.30, z0 - D * 1.13]].map(([a, b, c]) => [a * s, b, c]), M.leather, 0.0105, 0.004, 0, 0.0); buckle(x * s, H * 0.12, z0 - D * 1.20); }
          bag(W * 0.50, H * 0.30, 0.022, M.tan, 0, -H * 0.30, z0 - D * 1.02, { fold: 0.014 });      // 앞주머니
        }
        const by = H * (k === 5 ? 1.42 : 1.16) + 0.036;
        if (k >= 3) {      // 말아 얹은 담요: 끝에 말린 켜가 보인다
          const L = 0.36, R = 0.050, pts = []; const roll = put(g, new THREE.CylinderGeometry(R, R, L, 26, 10), M.wool, 0, by, z0 + 0.012), p = roll.geometry.attributes.position; roll.rotation.z = Math.PI / 2; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), yy = p.getY(i), pinch = 1 - 0.13 * (Math.exp(-(((yy - 0.09) / 0.018) ** 2)) + Math.exp(-(((yy + 0.09) / 0.018) ** 2))), b = pinch * (1 + 0.035 * Math.sin(a * 3 + yy * 9)); p.setX(i, p.getX(i) * b); p.setZ(i, p.getZ(i) * b); } roll.geometry.computeVertexNormals(); void pts;
          for (const e of [-1, 1]) { const q = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 2 * 3.1; q.push(new THREE.Vector3(e * (L / 2 + 0.001), by + Math.sin(a) * R * (0.12 + 0.82 * t), z0 + 0.012 + Math.cos(a) * R * (0.12 + 0.82 * t))); } put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 70, 0.0052, 5), M.wool); }
          for (const x of [-0.09, 0.09]) put(g, new THREE.TorusGeometry(R * 0.94, 0.0055, 6, 22), M.leather, x, by, z0 + 0.012).rotation.y = Math.PI / 2;
        }
        if (k >= 4) {      // 나무 틀과 옆 주머니
          for (const x of [-1, 1]) { const q = put(g, new THREE.CylinderGeometry(0.0095, 0.011, 0.56, 8), M.wood, x * W * 0.86, 0.03, 0.012); q.rotation.z = -x * 0.05; } for (const y of [-0.20, 0.27]) { const q = put(g, new THREE.CylinderGeometry(0.0085, 0.0085, W * 1.95, 8), M.wood, 0, y, 0.012); q.rotation.z = Math.PI / 2; }
          bag(0.040, 0.075, 0.046, M.leather, W * 1.10, -0.05, z0, { fold: 0.012 }); bag(0.038, 0.055, 0.044, M.canvas, -W * 1.10, -0.065, z0, { fold: 0.02 });
        }
        if (k >= 2) { const c = put(g, new THREE.CylinderGeometry(0.033, 0.027, 0.062, 18, 1, true), M.iron, -W * 1.06, -H * 0.86, z0 - D * 0.5); c.material = M.iron; put(g, new THREE.TorusGeometry(0.020, 0.0035, 6, 14, Math.PI), M.iron, -W * 1.06 - 0.030, -H * 0.86, z0 - D * 0.5).rotation.z = Math.PI / 2; }      // 매단 잔
      }
      return g;
    },
  };
  // 부품 그물은 재질마다 하나로, 그림자는 통째로 하나로 (돌려 붙인 나무·짚은 결이 틀어지니 그대로)
  const grain = new Set([M.wood, M.dark, M.bark, M.straw, M.wool]), turned = (o) => grain.has(o.material) && Math.abs(o.quaternion.w) < 0.9999;
  return { make: (k, ...a) => { const g = (G[k] || (() => new THREE.Group()))(...a); g.name = k; foldShadow(g); return bake(g, 99, false, turned); }, has: (k) => !!G[k], mats: M };
}
