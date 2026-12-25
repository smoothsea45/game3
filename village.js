// 의식주 — 마을 3D 부품 (그리기만): 목골조 집·노점·대장간·우물·수레·밭·풍차·나무·풀·땅
// scene.js가 재질·도형 도우미를 넘겨준다. 움직이지 않는 것은 bake()로 재질마다 한 덩어리로 합쳐 그리기 횟수를 줄인다
import { rng } from './world.mjs';
import { bake, foldShadow } from './merge.js';

/** 껍질 UV: 그림 한 장 = 실물 크기(참나무 1×2m, 소나무·전나무 2×2m, 한 칸 = 1.6m). 둘레로는 꼭 떨어지게 이어 붙이고 v는 밑동부터 잰 길이. y0: 도형의 y에 더할 길이 (밑동이 아닌 것은 10을 더해 이끼를 피한다) */
export const BARK = { oak: [1.6, 0.5], pine: [0.85, 1], fir: [1.0, 1] };
export function barkUV(g, sp, dia, y0 = 0) {
  const [k, a] = BARK[sp], c = Math.PI * dia, n = Math.max(1, Math.round(c * k)), q = n / c * a, p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, u.getX(i) * n, p.getY(i) * q + y0); return g;
}
/** 뿌리목: 땅 가까이에서 줄기가 몇 갈래로 벌어지는 몫 (th 둘레 각, y 높이) */
export const rootFlare = (th, y, dia, seed) => { const f = Math.exp(-Math.max(0, y) / (0.05 + dia * 0.24)); return f < 0.01 ? 0 : f * (0.14 + 0.62 * Math.pow(0.5 + 0.3 * Math.sin(th * 3 + seed) + 0.2 * Math.sin(th * 5 + seed * 2.3), 1.7)); };
/** 원통의 이음매(첫 줄 = 끝 줄) 법선을 잇는다 */
export function sew(g, cols, rows) { const n = g.attributes.normal; for (let j = 0; j < rows; j++) { const a = j * cols, b = a + cols - 1, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } return g; }

export function createVillageKit(C) {
  const { THREE, mesh, W, B, U, G, grainUV, T, FOL, lumpy, noise2, model, boulder, makeFire, glow, track, nearFade, terrainTime, uCut, MOBILE, Bark } = C;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const UP = V3(0, 1, 0);

  // ---- 재질 ----
  const M = {
    beam: (c = 0x7a6a56) => G('cutwood', c, 'beam'),
    plank: (c = 0xa89a80) => G('planks', c, 'plank'),
    plaster: (c = 0xf4e6cc) => W('clay', c, 0.55, {}, 0.8),
    wall: (c = 0xc8bca8) => W('stonewall', c, 0.62, {}, 1.3),
    bark: (c = 0xa09080) => G('bark', c, 'bark'),
    iron: () => W('metal', 0x8c867e, 1.2, { metalness: 0.38, roughness: 0.62 }),
    shingle: (c = 0xc8b8a8) => U('shingle', c, { side: THREE.DoubleSide }, 1),
    tile: (c = 0xd8b0a0) => U('tile', c, { side: THREE.DoubleSide }, 1),
    thatch: (c = 0xf0d8a8) => U('thatch', c, { side: THREE.DoubleSide }, 1),
    cloth: (c) => clothMat(c),
  };
  // 천: 스캔 천은 빛깔이 푸르러서 결(법선)만 쓰고 빛깔은 따로 준다
  const cloths = new Map();
  function clothMat(c) {
    if (!cloths.has(c)) cloths.set(c, nearFade(track(new THREE.MeshStandardMaterial({ color: c, normalMap: T.fabric.nor, roughness: 0.95, side: THREE.DoubleSide }), 1)));
    return cloths.get(c);
  }
  // 납틀 유리창: 낮에는 하늘을 비추고, 저녁이면 하나둘 등불이 켜졌다가 밤이 깊으면 꺼진다
  const panes = []; let paneN = 0;
  function pane() {
    if (!panes.length) {
      const cv = (f) => { const c = document.createElement('canvas'); c.width = c.height = 128; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
      const lead = (x) => { x.strokeStyle = '#17110b'; x.lineWidth = 3.4; for (let k = -128; k < 256; k += 25.6) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 128, 128); x.moveTo(k + 128, 0); x.lineTo(k, 128); x.stroke(); } };
      const dark = cv((x) => { const r = rng(12); x.fillStyle = '#26302e'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${90 + r() * 60},${110 + r() * 50},${96 + r() * 40},${r() * 0.16})`; x.beginPath(); x.arc(r() * 128, r() * 128, 4 + r() * 12, 0, 7); x.fill(); } lead(x); });
      const lit = cv((x) => { const g = x.createRadialGradient(64, 86, 4, 64, 70, 92); g.addColorStop(0, '#ffdf9a'); g.addColorStop(0.45, '#e8923c'); g.addColorStop(1, '#5a2408'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); lead(x); });
      for (const [a, b] of [[17.6, 22.4], [18.3, 24.2], [18.9, 21.6]]) { const m = track(new THREE.MeshStandardMaterial({ map: dark, emissiveMap: lit, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.16, metalness: 0.1 }), 1.5); m.userData.span = [a, b]; panes.push(m); }
    }
    return panes[paneN++ % panes.length];
  }
  // 시각에 맞춰 창·길등을 켠다 (h 시각 6~30, dark 어둠)
  function setHour(h, dark) { for (const m of panes) { const [a, b] = m.userData.span, k = Math.min(1, Math.max(0, (h - a) / 0.25)) * (1 - Math.min(1, Math.max(0, (h - b) / 0.2))); m.emissiveIntensity = k * (0.9 + dark * 0.7); } }

  // ---- 도형 도우미 ----
  const box = (g, w, h, d, mat, x, y, z, ry = 0) => { const m = mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z); m.rotation.y = ry; g.add(m); return m; };
  const cyl = (g, r0, r1, h, seg, mat, x, y, z) => { const m = mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z); g.add(m); return m; };
  // 두 점을 잇는 각재
  function strut(g, a, b, w, d, mat) {
    const v = b.clone().sub(a), m = mesh(new THREE.BoxGeometry(w, v.length(), d), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    m.quaternion.setFromUnitVectors(UP, v.normalize());
    g.add(m);
    return m;
  }
  function geoFrom(P, UV, I) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  }

  // ---- 박공지붕 ----
  // 길이 L(x) · 폭 D(z) · 처마에서 용마루까지 rise. 널·기와는 단마다 아래 끝이 들려 겹치고, 이엉은 두툼하다. (0,0,0) = 벽 위 가운데
  function roof(L, D, rise, kind = 'shingle', { over = 0.32, gable = 0.28, seed = 1, color, grow = 1, sides = [1, -1] } = {}) {   // grow < 1: 이엉을 처마부터 이만큼만 이었다. sides [1]: 한쪽으로만 기운 지붕(용마루 없음)
    const g = new THREE.Group();
    const hd = D / 2, k = rise / hd, zE = hd + over, yE = -over * k, slope = Math.hypot(zE, rise - yE), X = L / 2 + gable;
    const mat = kind === 'tile' ? M.tile(color) : kind === 'thatch' ? M.thatch(color) : M.shingle(color);
    const straw = kind === 'thatch', th = straw ? 0.30 : 0.06, rows = straw ? Math.max(3, Math.round(slope / 0.42)) : Math.max(4, Math.round(slope / 0.25)), segs = Math.max(6, Math.round(X * 2 / 0.25));
    const uvK = straw ? 0.55 : 0.5, VR = straw ? 4 : 8;      // 그림 한 장에 짚 4단·널 8단: 지붕의 한 단이 그림의 한 단에 꼭 맞는다
    const ny = zE / slope, nz = (rise - yE) / slope;   // 지붕면 법선(+z 쪽)
    for (const s of sides) {
      const P = [], UV = [], I = [];
      const at = (x, t, lift) => {   // t: 0 처마 → 1 용마루
        const e = Math.abs(x) / X, sag = -(1 - e * e) * 0.07 * (0.4 + t);   // 용마루가 살짝 처진다
        const y = yE + (rise - yE) * t + ny * lift + sag, z = zE * (1 - t) + nz * lift;
        return [x, y, z * s];
      };
      const row = (t0, l0, t1, l1, v0, v1, jit, du = 0) => {      // v0·v1: 단으로 센 자리
        const base = P.length / 3;
        for (let i = 0; i <= segs; i++) {
          const x = -X + (2 * X * i) / segs, j = jit ? (noise2(x * 5 + seed * 3, t0 * 31 + s * 7, 41) - 0.5) * jit : 0, fat = straw ? 1 - 0.35 * Math.max(0, Math.abs(x) - X + 0.16) / 0.16 : 1;      // 이엉은 박공 끝으로 갈수록 얇게 둥글다
          P.push(...at(x, t0 - Math.abs(j) * 0.25, (l0 + j) * fat), ...at(x, t1, l1 * fat));
          UV.push(x * uvK + du, v0 / VR, x * uvK + du, v1 / VR);
        }
        for (let i = 0; i < segs; i++) { const a = base + i * 2; s > 0 ? I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      };
      if (straw) {
        const lift = (t) => th * (1 - 0.22 * t), D0 = seed * 0.31 + (s > 0 ? 0 : 0.5);
        for (const [t0, l0, t1, l1, a, b] of [[0.05, 0, -0.012, 0.05, 0.02, 0.10], [-0.012, 0.05, -0.030, 0.15, 0.10, 0.20], [-0.030, 0.15, -0.022, 0.25, 0.20, 0.30], [-0.022, 0.25, 0.012, lift(0) + 0.03, 0.30, 0.40]]) row(t0, l0, t1, l1, a, b, 0, D0);      // 둥글게 말린 처마
        for (let r = 0; r < rows * grow; r++) { const a = r ? r / rows : 0.012, b = (r + 1) / rows, d = D0 + r * 0.37; if (r) row(a + 0.012, lift(a) - 0.01, a, lift(a) + 0.055, r + 0.005, r + 0.03, 0, d); row(a, lift(a) + (r ? 0.055 : 0.03), b + 0.012, lift(b), r + (r ? 0.03 : 0.40), r + 1, 0.03, d); }
      } else {
        for (let r = 0; r < rows; r++) {
          const a = r / rows, b = Math.min(1, (r + 1.15) / rows), d = seed * 0.29 + r * 0.61;
          row(a, 0.0, a, th + 0.02, r + 0.005, r + 0.05, 0.0, d);
          row(a, th + 0.02, b, 0.03, r + 0.05, r + 1.10, 0.03, d);
        }
      }
      g.add(mesh(geoFrom(P, UV, I), mat));
      // 밑면
      const tU = Math.min(1, Math.ceil(rows * grow) / rows), a = at(-X, 0.01, 0), b = at(X, 0.01, 0), c = at(X, tU, 0), d = at(-X, tU, 0);
      g.add(mesh(geoFrom([...a, ...b, ...c, ...d], [0, 0, 1, 0, 1, 1, 0, 1], s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]), M.beam(0x4a3828)));
      // 박공널
      const bw = kind === 'thatch' ? 0.1 : 0.15;
      for (const x of [-X, X]) strut(g, V3(...at(x, 0, 0.0)), V3(...at(x, 1, 0.0)), 0.06, bw, M.beam());
    }
    // 용마루
    if (grow < 1 || sides.length < 2) return g;
    if (kind === 'thatch') {
      const r = mesh(new THREE.CylinderGeometry(0.20, 0.20, X * 2 + 0.02, 12, 10), mat, 0, rise + 0.15, 0);
      const p = r.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + (1 - (p.getY(i) / X) ** 2) * 0.05);
      r.rotation.z = Math.PI / 2; r.scale.z = 1.5; g.add(r);
      for (let x = -X + 0.3; x < X; x += 0.5) for (const s of [1, -1]) strut(g, V3(x - 0.10 * s, rise + 0.50, -0.06 * s), V3(x + 0.12 * s, rise - 0.02, 0.42 * s), 0.045, 0.045, M.bark());
    } else for (const s of [1, -1]) {
      const r = box(g, X * 2 + 0.06, 0.035, 0.26, kind === 'tile' ? M.wall(0x8a6a5a) : M.beam(0x7a6450), 0, rise + 0.03, s * 0.1);
      r.rotation.x = s * Math.atan(k);
    }
    return g;
  }

  // ---- 창·문 ---- (벽 바깥이 +z)
  function windowAt(g, x, y, z, ry, { w = 0.42, h = 0.5, shutter = 0x5a6a50, flowers = false } = {}) {
    const n = new THREE.Group(); n.position.set(x, y, z); n.rotation.y = ry; g.add(n);
    const f = M.beam(0x5a4230);
    n.add(mesh(new THREE.PlaneGeometry(w, h), pane(), 0, 0, 0.015, false));
    for (const sx of [-1, 1]) box(n, 0.06, h + 0.12, 0.08, f, sx * (w / 2 + 0.03), 0, 0.03);
    box(n, w + 0.2, 0.06, 0.1, f, 0, h / 2 + 0.03, 0.04); box(n, w + 0.24, 0.06, 0.15, f, 0, -h / 2 - 0.03, 0.06);
    box(n, 0.03, h, 0.03, f, 0, 0, 0.025); box(n, w, 0.03, 0.03, f, 0, 0.02, 0.025);
    if (shutter != null) for (const sx of [-1, 1]) {
      const s = new THREE.Group(); s.position.set(sx * (w / 2 + 0.07), 0, 0.05); s.rotation.y = sx * 0.28; n.add(s);
      const sw = w * 0.52;
      box(s, sw, h + 0.04, 0.03, M.plank(shutter), sx * sw / 2, 0, 0);
      for (const sy of [-1, 1]) box(s, sw, 0.05, 0.045, M.plank(shutter), sx * sw / 2, sy * h * 0.3, 0.004);
    }
    if (flowers) {
      box(n, w + 0.2, 0.13, 0.16, M.beam(0x7a5a3c), 0, -h / 2 - 0.13, 0.13);
      const r = rng(Math.round(x * 100 + z * 37 + 900)), c0 = [0xb8463c, 0xd8b04a, 0xd8ccd4, 0x9a5a86][Math.floor(r() * 4)];
      for (const z0 of [0.10, 0.16]) n.add(card(w + 0.22, 0.19, 0, -h / 2 - 0.075, z0, 'grass'));
      n.add(blossoms(26, w + 0.16, 0.11, 0.10, r, c0, -h / 2 + 0.02, 0.14));
    }
    return n;
  }
  // 꽃송이: 다섯 꽃잎 + 노란 속 (작은 판 하나로 모은다)
  function blossoms(k, w, h, d, r, color, y0 = 0, z0 = 0) {
    const P = [], I = [], C = [], a = new THREE.Color(color), b = new THREE.Color(0xd8a030), v = V3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < k; i++) {
      const R0 = 0.013 + r() * 0.009, cx = (r() - 0.5) * w, cy = y0 + (r() - 0.35) * h, cz = z0 + (r() - 0.5) * d, n = P.length / 3, t = 0.75 + r() * 0.4; q.setFromEuler(e.set(-0.5 + (r() - 0.5) * 1.2, (r() - 0.5) * 1.4, r() * 6));
      const put = (x, y, z, c, u) => { v.set(x, y, z).applyQuaternion(q); P.push(cx + v.x, cy + v.y, cz + v.z); C.push(c.r * u, c.g * u, c.b * u); };
      put(0, 0, -0.003, b, 1); for (let j = 0; j < 10; j++) { const A = j * Math.PI / 5, l = j % 2 ? 0.62 : 1; put(Math.cos(A) * R0 * l, Math.sin(A) * R0 * l, j % 2 ? 0 : 0.003, a, t * (j % 2 ? 0.8 : 1)); } for (let j = 0; j < 10; j++) I.push(n, n + 1 + j, n + 1 + (j + 1) % 10);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    return mesh(g, track0('petal', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })), 0, 0, 0, false);
  }
  function doorAt(g, x, y, z, ry, { w = 0.72, h = 1.35, color = 0x7a5636 } = {}) {
    const n = new THREE.Group(); n.position.set(x, y, z); n.rotation.y = ry; g.add(n);
    const f = M.beam(0x5a4230), P = 5;
    for (let i = 0; i < P; i++) box(n, w / P - 0.012, h, 0.05, M.plank(color), -w / 2 + (i + 0.5) * w / P, h / 2, 0.02 + (i % 2) * 0.006);
    for (const sx of [-1, 1]) box(n, 0.11, h + 0.1, 0.13, f, sx * (w / 2 + 0.05), h / 2, 0.03);
    box(n, w + 0.34, 0.14, 0.16, f, 0, h + 0.07, 0.04);
    for (const y1 of [0.25, 0.78]) { box(n, w * 0.72, 0.045, 0.02, M.iron(), -w * 0.12, h * y1, 0.055); }
    const ring = mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 12), M.iron(), w * 0.33, h * 0.5, 0.065); n.add(ring);
    box(n, w + 0.35, 0.12, 0.4, M.wall(0xb0a898), 0, -0.05, 0.2);
    return n;
  }
  function chimney(g, x, z, y0, y1, w = 0.42) {
    box(g, w, y1 - y0, w, M.wall(0xb8ac98), x, (y0 + y1) / 2, z);
    box(g, w + 0.12, 0.1, w + 0.12, M.wall(0xa09484), x, y1 + 0.02, z);
    for (const sx of [-1, 1]) cyl(g, 0.07, 0.08, 0.2, 8, M.wall(0x9a6a50), x + sx * w * 0.2, y1 + 0.16, z);
    const a = new THREE.Object3D(); a.position.set(x, y1 + 0.35, z); a.userData.smoke = true; g.add(a);
  }

  // ---- 목골조 집 ---- 앞면이 +z. w(x)·d(z)·h 벽 높이(기단 위)
  function house({ w = 3, d = 2.4, h = 1.7, rise = 1.35, kind = 'shingle', plaster = 0xf4e6cc, wall = 'plaster', seed = 1, door = 0, floors = 1, roofColor, shutter = 0x5a6a50, chim = [0.28, -0.2], flowers = true, base = 0.34, parts = null, grow = 1 } = {}) {   // parts: 짓는 중이면 base·frame·roof·body·fit 가운데 다 된 것만
    const g = new THREE.Group(), r = rng(seed * 97 + 5), on = (k) => !parts || parts.includes(k);
    const beam = M.beam(), body = wall === 'stone' ? M.wall(0xd0c4b0) : wall === 'plank' ? M.plank(0x8a7058) : M.plaster(plaster);
    const hd = d / 2, hw = w / 2, H = base + h;
    // 돌 기단: 띠 + 모서리·둘레에 튀어나온 돌
    if (on('base')) box(g, w + 0.16, base, d + 0.16, M.wall(), 0, base / 2, 0);
    if (on('base')) for (let i = 0; i < 22; i++) {
      const onX = r() < 0.6, a = (r() - 0.5) * (onX ? w : d), s = r() < 0.5 ? -1 : 1, z = 0.13 + r() * 0.1;
      const q = mesh(lumpy(z, 1, seed * 50 + i, 0.25), W('rockv', 0xb8ac9a, 0.6, {}, 1.2), onX ? a : s * (hw + 0.08), 0.06 + r() * 0.1, onX ? s * (hd + 0.08) : a);
      q.scale.set(1.2, 0.8, 1); g.add(q);
    }
    // 벽: 박공까지 이어진 다섯모 몸체
    const sh = new THREE.Shape(); sh.moveTo(-hd, 0); sh.lineTo(hd, 0); sh.lineTo(hd, h); sh.lineTo(0, h + rise - 0.04); sh.lineTo(-hd, h); sh.closePath();
    if (on('body')) { const wg = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); wg.translate(0, 0, -w / 2); wg.rotateY(-Math.PI / 2); g.add(mesh(wg, body, 0, base, 0)); }
    const t = 0.13, o = 0.025;   // 각재 굵기·벽에서 나온 만큼
    if (wall !== 'stone' && on('frame')) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, t + 0.03, h, t + 0.03, beam, sx * (hw - t / 2 + o), base + h / 2, sz * (hd - t / 2 + o));
      const lv = [0.05, h - 0.05]; if (floors > 1) lv.push(h * 0.52); else lv.push(h * 0.42);
      for (const y of lv) for (const s of [-1, 1]) {
        const mid = y === lv[2];
        if (!(mid && floors === 1 && s === 1)) box(g, w, t * (mid ? 0.8 : 1), t, beam, 0, base + y, s * (hd - t / 2 + o));
        box(g, t, t * (mid ? 0.8 : 1), d, beam, s * (hw - t / 2 + o), base + y, 0);
      }
      const posts = Math.max(2, Math.round(w / 0.95));
      for (let i = 1; i < posts; i++) { const x = -hw + (w * i) / posts; for (const s of [-1, 1]) if (!(s > 0 && Math.abs(x - door) < 0.5)) box(g, t * 0.85, h, t, beam, x, base + h / 2, s * (hd - t / 2 + o)); }
      // 가새: 모서리 빗대
      const y0 = base + 0.08, y1 = base + (floors > 1 ? h * 0.5 : h * 0.42), y2 = base + h - 0.08;
      for (const s of [-1, 1]) for (const sx of [-1, 1]) {
        const z = s * (hd - 0.03 + o); strut(g, V3(sx * (hw - 0.08), y1 + 0.05, z), V3(sx * (hw - 0.5), y2, z), 0.09, 0.09, beam);
        const x = s * (hw - 0.03 + o); strut(g, V3(x, y0, sx * (hd - 0.1)), V3(x, y1 - 0.03, sx * 0.25), 0.09, 0.09, beam);
        // 박공 속 뼈대
        strut(g, V3(x, base + h, sx * (hd - 0.05)), V3(x, base + h + rise - 0.1, 0), 0.09, 0.1, beam);
      }
      for (const s of [-1, 1]) { const x = s * (hw - 0.03 + o); box(g, 0.09, rise - 0.1, 0.1, beam, x, base + h + rise / 2 - 0.05, 0); box(g, 0.08, 0.08, d * 0.5, beam, x, base + h + rise * 0.48, 0); }
      // 서까래 끝
      for (let x = -hw + 0.15; x <= hw; x += 0.38) for (const s of [-1, 1]) { const e = box(g, 0.07, 0.08, 0.42, beam, x, H - 0.13, s * (hd + 0.1)); e.rotation.x = s * Math.atan(rise / hd); }
    }
    if (on('roof')) { const rf = roof(w, d, rise, kind, { seed, color: roofColor, grow }); rf.position.y = H; g.add(rf); }
    if (!on('fit')) return g;
    // 문·창
    const zf = hd + o;
    doorAt(g, door, base, zf, 0, {});
    const wy = base + (floors > 1 ? h * 0.27 : h * 0.58), side = door > 0 ? -1 : 1;
    const wx = door === 0 ? [-hw * 0.62, hw * 0.62] : [side * hw * 0.5];
    for (const x of wx) windowAt(g, x, wy, zf, 0, { shutter, flowers });
    if (floors > 1) for (const x of [-hw * 0.55, 0.05, hw * 0.55]) windowAt(g, x, base + h * 0.77, zf, 0, { shutter, h: 0.42, flowers: false });
    for (const s of [-1, 1]) windowAt(g, s * (hw + o), base + h * (floors > 1 ? 0.77 : 0.62), 0, s * Math.PI / 2, { shutter: null, w: 0.36, h: 0.4 });
    windowAt(g, s2(seed) * hw * 0.3, base + h * 0.6, -zf, Math.PI, { shutter, w: 0.38 });
    // 문 위 차양
    const aw = new THREE.Group(); aw.position.set(door, base + 1.62, zf + 0.02); g.add(aw);
    if (h > 1.6 && floors === 1) { /* 처마가 낮아 차양이 없다 */ } else {
      const c = box(aw, 1.15, 0.05, 0.55, M.plank(0x8a7058), 0, 0.08, 0.24); c.rotation.x = 0.45;
      for (const sx of [-1, 1]) strut(aw, V3(sx * 0.45, -0.3, 0.02), V3(sx * 0.45, 0.0, 0.42), 0.05, 0.05, beam);
    }
    if (chim) chimney(g, chim[0] * w, chim[1] * d, base + h, base + h + rise + 0.45);
    return g;
  }
  const s2 = (n) => (n % 2 ? 1 : -1);

  // ---- 소품 ----
  function lanternPost(h = 1.5) {
    const g = new THREE.Group(), b = M.beam();
    box(g, 0.075, h, 0.075, b, 0, h / 2, 0); box(g, 0.17, 0.1, 0.17, M.wall(), 0, 0.05, 0); box(g, 0.095, 0.04, 0.095, b, 0, h + 0.015, 0);
    box(g, 0.4, 0.045, 0.045, b, 0.14, h - 0.08, 0); strut(g, V3(0.02, h - 0.3, 0), V3(0.22, h - 0.1, 0), 0.032, 0.032, b);
    const l = model('lantern', 0.52); l.position.set(0.29, h - 0.39, 0); g.add(l);
    const f = makeFire(0.30, 1.5); f.userData.night = true; f.userData.on = (s) => !s.story || !!s.story.flags.lamps; f.position.set(0.29, h - 0.31, 0); g.add(f);
    return g;
  }
  // 집들이 상: 판자 상에 무명 깔개, 솥·사발·빵·항아리·등 둘 (잔칫날만 보인다). 앞이 +z
  function feast() {
    const g = new THREE.Group(), pl = M.plank(0x9a7a58), bm = M.beam(0x7a5e44), H = 0.46, clay = W('clay', 0xb8805a, 2.2, { roughness: 0.55 }), glaze = W('clay', 0xd8ccb4, 2.2, { roughness: 0.4 }), linen = clothMat(0xdcd0b8), r = rng(515);
    for (const z of [-0.17, 0, 0.17]) box(g, 2.45, 0.032, 0.165, pl, 0, H - 0.016, z);
    for (const x of [-0.95, 0.95]) { for (const s of [-1, 1]) strut(g, V3(x, 0, s * 0.22), V3(x, H - 0.05, s * 0.08), 0.045, 0.045, bm); box(g, 0.05, 0.045, 0.44, bm, x, H - 0.055, 0); } strut(g, V3(-0.95, 0.20, 0), V3(0.95, 0.20, 0), 0.04, 0.04, bm);
    box(g, 1.5, 0.004, 0.36, linen, 0.1, H + 0.003, 0.02); { const G2 = new THREE.PlaneGeometry(1.5, 0.15, 40, 4), p = G2.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 26) * 0.010 * (0.5 - p.getY(i) / 0.15) + 0.004); G2.computeVertexNormals(); const m = clothMat(0xdcd0b8); m.side = THREE.DoubleSide; g.add(mesh(G2, m, 0.1, H - 0.073, 0.254)); }
    const bowl = (x, z, R0, m, fill) => { g.add(mesh(lathe([[0, 0.004], [R0 * 0.45, 0], [R0 * 0.5, 0.006], [R0 * 0.92, R0 * 0.55], [R0, R0 * 0.72], [R0 * 0.93, R0 * 0.72], [R0 * 0.80, R0 * 0.5], [0, R0 * 0.20]], 20), m, x, H + 0.005, z)); if (fill) { const c = mesh(new THREE.CircleGeometry(R0 * 0.84, 18), fill, x, H + 0.005 + R0 * 0.56, z, false); c.rotation.x = -Math.PI / 2; g.add(c); } };
    const stew = W('mud', 0xb07a42, 2.4, { roughness: 0.3 }), rice = W('clay', 0xf4eee0, 3.0);
    for (const [x, z, k] of [[-0.42, -0.10, 0], [-0.12, 0.13, 1], [0.16, -0.12, 0], [0.42, 0.12, 1], [0.70, -0.10, 0], [0.95, 0.10, 1]]) bowl(x, z, 0.052 + r() * 0.006, k ? glaze : clay, k ? rice : stew);
    // 솥 (해미가 들고 온 것): 귀 달린 무쇠솥에 김 오르는 국
    { const ir = M.iron(), x = -0.80; g.add(mesh(lathe([[0, 0.012], [0.075, 0.006], [0.135, 0.040], [0.158, 0.095], [0.146, 0.142], [0.160, 0.150], [0.152, 0.158], [0.134, 0.146], [0.142, 0.095], [0, 0.050]], 26), ir, x, H + 0.004, -0.02)); const c = mesh(new THREE.CircleGeometry(0.138, 22), stew, x, H + 0.118, -0.02, false); c.rotation.x = -Math.PI / 2; g.add(c); for (const s of [-1, 1]) { const e = mesh(new THREE.TorusGeometry(0.030, 0.0075, 6, 12, Math.PI), ir, x + s * 0.158, H + 0.112, -0.02); e.rotation.set(Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(e); } strut(g, V3(x + 0.03, H + 0.115, 0.02), V3(x + 0.15, H + 0.235, 0.085), 0.010, 0.010, M.bark(0x9a7a58)); }
    // 빵 덩이·항아리·잔
    const crust = W('clay', 0xb8783c, 3.4, { roughness: 0.75 }); for (const [x, z, q] of [[0.02, 0.0, 0.4], [0.16, 0.03, 1.1], [0.09, 0.02, 0.8]]) { const m = mesh(lumpy(0.062, 2, 31 + Math.round(q * 10), 0.05), crust, x, H + (q === 0.8 ? 0.098 : 0.036), z); m.scale.set(1.45, 0.72, 0.95); m.rotation.y = q; g.add(m); }
    g.add(mesh(lathe([[0, 0], [0.052, 0], [0.078, 0.050], [0.074, 0.110], [0.036, 0.150], [0.040, 0.176], [0.033, 0.176], [0.028, 0.150], [0, 0.145]], 20), clay, 0.60, H + 0.004, 0.04));
    for (const [x, z] of [[-0.30, 0.14], [0.30, -0.02], [0.83, 0.16], [0.55, 0.17]]) g.add(mesh(lathe([[0, 0.004], [0.024, 0], [0.027, 0.055], [0.024, 0.055], [0.021, 0.010], [0, 0.010]], 14), M.beam(0xa88460), x, H + 0.005, z));
    for (const x of [-0.58, 1.08]) { const l = model('lantern', 0.46); l.position.set(x, H + 0.004, -0.10); g.add(l); const f = makeFire(0.26, 2.6); f.userData.on = (s) => !!(s.story && s.story.place && s.story.place.maro === 'p1'); f.position.set(x, H + 0.075, -0.10); g.add(f); }
    return g;
  }
  // 광산 앞 무사등 기둥: 굵은 각재에 쇠 고리. 등(userData.lamp)은 따로 걸고 내린다
  function liftPost(h = 2.15) {
    const g = new THREE.Group(), b = M.beam(), ir = M.iron();
    box(g, 0.115, h, 0.115, b, 0, h / 2, 0); box(g, 0.15, 0.05, 0.15, b, 0, h + 0.02, 0); box(g, 0.60, 0.075, 0.075, b, 0.24, h - 0.16, 0); strut(g, V3(0.03, h - 0.62, 0), V3(0.36, h - 0.19, 0), 0.05, 0.05, b);
    for (let i = 0; i < 6; i++) { const q = mesh(lumpy(0.10 + (i % 3) * 0.02, 2, 520 + i, 0.25), M.wall(), Math.cos(i * 1.05) * 0.17, 0.03, Math.sin(i * 1.05) * 0.17); q.scale.y = 0.75; g.add(q); }
    const hook = mesh(new THREE.TorusGeometry(0.030, 0.007, 6, 12, Math.PI * 1.5), ir, 0.42, h - 0.235, 0); hook.rotation.z = 0.8; g.add(hook); box(g, 0.012, 0.05, 0.012, ir, 0.42, h - 0.205, 0);
    // 등: 나무틀에 석영 창, 쇠 갓
    const L = new THREE.Group(); L.userData.live = true; const w = 0.125, H = 0.25, fr = b;
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(L, 0.024, H, 0.024, fr, x * w, 0, z * w);
    for (const y of [-H / 2, H / 2]) { for (const x of [-1, 1]) { box(L, 0.024, 0.024, w * 2, fr, x * w, y, 0); box(L, w * 2, 0.024, 0.024, fr, 0, y, x * w); } } box(L, w * 2.1, 0.02, w * 2.1, fr, 0, -H / 2 - 0.012, 0);
    const cap = mesh(new THREE.ConeGeometry(0.225, 0.115, 4), ir, 0, H / 2 + 0.07, 0); cap.rotation.y = Math.PI / 4; L.add(cap); const rg = mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 14), ir, 0, H / 2 + 0.16, 0); L.add(rg);
    const pane = track(new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffa04a, emissiveIntensity: 0.9, roughness: 0.25, transparent: true, opacity: 0.30, depthWrite: false, side: THREE.DoubleSide }));
    for (const [x, z, r] of [[0, w, 0], [0, -w, 0], [w, 0, Math.PI / 2], [-w, 0, Math.PI / 2]]) { const q = mesh(new THREE.PlaneGeometry(w * 1.9, H * 0.95), pane, x, 0, z, false); q.rotation.y = r; L.add(q); }
    const f = makeFire(0.55, 2.6); f.position.y = -0.085; f.userData.on = (s) => !!(s.story && s.story.flags.lit); L.add(f); foldShadow(L); g.userData.lamp = L;
    return g;
  }
  function well() {
    const g = new THREE.Group(), b = M.beam(), r = rng(31);
    for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) {
      const a = ((i + (k % 2) * 0.5) / 12) * Math.PI * 2;
      const s = mesh(new THREE.BoxGeometry(0.28 + r() * 0.03, 0.16, 0.2 + r() * 0.05), W('rockv', [0xb8ac9a, 0xa89c8a, 0xc4b8a4][(i + k) % 3], 0.9, {}, 1.2), Math.cos(a) * 0.52, 0.08 + k * 0.165, Math.sin(a) * 0.52);
      s.rotation.y = -a + Math.PI / 2; g.add(s);
    }
    const w = mesh(new THREE.CircleGeometry(0.44, 20), B(0x1a2a30, { roughness: 0.05, metalness: 0.3 }), 0, 0.38, 0, false); w.rotation.x = -Math.PI / 2; g.add(w);
    for (const s of [-1, 1]) { box(g, 0.11, 1.75, 0.11, b, s * 0.6, 0.87, 0); }
    const drum = cyl(g, 0.07, 0.07, 1.1, 10, M.bark(), 0, 1.25, 0); drum.rotation.z = Math.PI / 2;
    const rope = cyl(g, 0.09, 0.09, 0.3, 10, clothMat(0xa88c58), 0, 1.25, 0); rope.rotation.z = Math.PI / 2;
    cyl(g, 0.012, 0.012, 0.5, 5, clothMat(0xa88c58), 0.02, 0.98, 0.09);
    const bk = model('bucket', 0.8); bk.position.set(0.02, 0.5, 0.09); g.add(bk);
    box(g, 0.05, 0.28, 0.05, M.iron(), 0.7, 1.15, 0); box(g, 0.16, 0.05, 0.05, b, 0.78, 1.02, 0);
    const rf = roof(1.3, 1.1, 0.5, 'shingle', { over: 0.16, gable: 0.14, seed: 8 }); rf.position.y = 1.75; g.add(rf);
    const bk2 = model('bucket', 0.9); bk2.position.set(-0.85, 0, 0.35); g.add(bk2);
    g.scale.setScalar(0.76); return g;
  }
  function wheel(R = 0.42) {
    const g = new THREE.Group(), b = M.beam(0x7a5c40);
    g.add(mesh(new THREE.TorusGeometry(R, 0.045, 6, 22), b));
    g.add(mesh(new THREE.TorusGeometry(R + 0.03, 0.018, 5, 22), M.iron()));
    for (let i = 0; i < 4; i++) { const s = mesh(new THREE.BoxGeometry(0.045, R * 2, 0.04), b); s.rotation.z = i * Math.PI / 4; g.add(s); }
    const h = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 10), b); h.rotation.x = Math.PI / 2; g.add(h);
    return g;
  }
  // 갱 수레(훈트): 위가 벌어진 널 상자에 쇠띠, 작은 쇠테 바퀴 넷, 뒤에 미는 가로대. 길이 z
  function hunt() {
    const g = new THREE.Group(), p = M.plank(0x8c7054), b = M.beam(0x6a5442), ir = M.iron(), r = rng(626), L = 0.78, W0 = 0.36, y0 = 0.23, HH = 0.36, sl = 0.16;
    box(g, W0 - 0.02, 0.035, L - 0.02, p, 0, y0, 0); for (const s of [-1, 1]) { box(g, 0.06, 0.07, L + 0.18, b, s * 0.115, y0 - 0.055, 0); }
    for (let k = 0; k < 3; k++) { const y = y0 + 0.06 + k * 0.122, o = sl * (y - y0);
      for (const s of [-1, 1]) { const q = box(g, 0.030, 0.116, L + o * 1.4, p, s * (W0 / 2 + o), y, 0); q.rotation.z = -s * sl * 0.95; const e = box(g, W0 + o * 2, 0.116, 0.030, p, 0, y, s * (L / 2 + o * 0.7)); e.rotation.x = s * sl * 0.65; } }
    for (const z of [-0.27, 0, 0.27]) for (const s of [-1, 1]) { const q = box(g, 0.010, HH + 0.03, 0.040, ir, s * (W0 / 2 + 0.018 + sl * HH / 2), y0 + HH / 2, z); q.rotation.z = -s * sl * 0.95; for (const y of [0.07, 0.19, 0.31]) g.add(mesh(new THREE.SphereGeometry(0.010, 6, 5), ir, s * (W0 / 2 + 0.024 + sl * y), y0 + y, z)); }
    { const t = HH * sl, x = W0 / 2 + t, z = L / 2 + t * 0.7; for (const s of [-1, 1]) { box(g, 0.042, 0.022, z * 2 + 0.03, ir, s * x, y0 + HH + 0.008, 0); box(g, x * 2 + 0.03, 0.022, 0.042, ir, 0, y0 + HH + 0.008, s * z); } }
    for (const z of [-0.25, 0.25]) { const a = cyl(g, 0.018, 0.018, W0 + 0.20, 8, ir, 0, 0.105, z); a.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * (W0 / 2 + 0.055), 0.105, z); w.rotation.z = Math.PI / 2; g.add(w); w.add(mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.036, 18), b), mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.024, 22, 1, true), ir), mesh(new THREE.TorusGeometry(0.099, 0.012, 6, 22).rotateX(Math.PI / 2), ir), mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.060, 10), ir)); } }
    for (const s of [-1, 1]) strut(g, V3(s * 0.13, y0 + 0.20, -L / 2 - 0.03), V3(s * 0.13, y0 + 0.44, -L / 2 - 0.17), 0.032, 0.032, b); { const h = cyl(g, 0.017, 0.017, 0.40, 8, b, 0, y0 + 0.44, -L / 2 - 0.17); h.rotation.z = Math.PI / 2; }
    const rk = [W('rockv', 0xb0a08c, 1.5, {}, 1.2), W('rockv', 0x9a7a5c, 1.5, {}, 1.2), W('rockv', 0x6f8a72, 1.5, {}, 1.2)]; box(g, W0 + 0.03, 0.02, L - 0.03, rk[0], 0, y0 + 0.23, 0);
    for (let i = 0; i < 34; i++) { const R0 = 0.045 + r() * 0.045, x = (r() - 0.5) * (W0 - 0.02), z = (r() - 0.5) * (L - 0.10), k = 1 - Math.hypot(x / 0.24, z / 0.46), m = mesh(lumpy(R0, 1, 640 + i, 0.30), rk[i % 9 === 0 ? 2 : i % 3 === 0 ? 1 : 0], x, y0 + 0.27 + Math.max(0, k) * 0.13 * r() + R0 * 0.3, z); m.rotation.set(r() * 6, r() * 6, 0); g.add(m); }
    return g;
  }
  function hayHeap(R, seed, h = 0.8) {
    const m = mesh(lumpy(R, 3, seed, 0.2), U('thatch', 0xf4d890, {}, 3)); m.scale.y = h; return m;
  }
  function cart() {
    const g = new THREE.Group(), p = M.plank(0x9a7a58), b = M.beam();
    box(g, 0.95, 0.06, 1.6, p, 0, 0.5, 0);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 2; k++) { const q = box(g, 0.04, 0.13, 1.6, p, s * (0.5 + k * 0.05), 0.62 + k * 0.16, 0); q.rotation.z = -s * 0.3; }
      for (const z of [-0.7, 0, 0.7]) { const q = box(g, 0.05, 0.42, 0.06, b, s * 0.55, 0.68, z); q.rotation.z = -s * 0.3; }
      const w = wheel(); w.position.set(s * 0.62, 0.45, 0.1); w.rotation.y = Math.PI / 2; g.add(w);
      strut(g, V3(s * 0.4, 0.5, -0.7), V3(s * 0.3, 0.12, -1.9), 0.06, 0.07, b);
    }
    const ax = cyl(g, 0.04, 0.04, 1.3, 8, b, 0, 0.45, 0.1); ax.rotation.z = Math.PI / 2;
    const h = hayHeap(0.62, 71, 0.62); h.position.set(0, 0.72, 0.02); h.scale.z = 1.2; g.add(h);
    // 쇠스랑
    strut(g, V3(0.15, 0.9, 0.3), V3(0.75, 1.75, 0.7), 0.03, 0.03, M.bark());
    return g;
  }
  function woodpile(L = 1.4, rows = 5, seed = 1) {
    const g = new THREE.Group(), r = rng(seed * 13 + 3), R = 0.075, bk = M.bark(0xb09880), cut = W('cutwood', 0xe8cc9c, 2.2);
    const n = Math.round(L / (R * 2.05));
    for (let k = 0; k < rows; k++) for (let i = 0; i < n - (k % 2); i++) {
      const rr = R * (0.85 + r() * 0.28), x = -L / 2 + R + i * R * 2.05 + (k % 2) * R, y = R + k * R * 1.78, z = (r() - 0.5) * 0.08;
      const a = mesh(new THREE.CylinderGeometry(rr, rr, 0.55, 8, 1, true), bk, x, y, z); a.rotation.x = Math.PI / 2; g.add(a);
      for (const s of [1, -1]) { const e = mesh(new THREE.CircleGeometry(rr, 8), cut, x, y, z + s * 0.276, false); if (s < 0) e.rotation.y = Math.PI; g.add(e); }      // 마구리는 앞뒤 다: 한쪽만 막으면 뒤에서 볼 때 통나무 속이 뚫려 보인다
    }
    for (const s of [-1, 1]) box(g, 0.08, rows * R * 2 + 0.15, 0.08, M.beam(), s * (L / 2 + 0.05), rows * R + 0.05, 0);
    return g;
  }
  function sack(seed, color = 0xc8b088, open = false) {
    const g = new THREE.Group();
    const m = mesh(new THREE.LatheGeometry([[0.0, 0], [0.17, 0.0], [0.21, 0.1], [0.2, 0.26], [0.13, 0.37], [0.06, 0.4], [open ? 0.14 : 0.1, 0.47], [0.0, 0.44]].map(([x, y]) => new THREE.Vector2(x, y)), 12), clothMat(color));
    const p = m.geometry.attributes.position, r = rng(seed);
    const a = r() * 6, b = 0.08 + r() * 0.06;
    for (let i = 0; i < p.count; i++) { const t = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(t * 3 + a) * b; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    m.geometry.computeVertexNormals();
    g.add(m); g.rotation.set((r() - 0.5) * 0.15, r() * 6, (r() - 0.5) * 0.15); g.scale.setScalar(0.78);
    return g;
  }
  // 나무 울(가로대 둘)
  function railFence(pts, h = 0.75) {
    const g = new THREE.Group(), r = rng(pts.length * 7 + 1), bk = M.bark(0xb8a890);
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.25));
      for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; const p = cyl(g, 0.045, 0.055, h + 0.12, 7, bk, x, h / 2, z); p.rotation.set((r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.1); }
      for (const y of [0.4, 0.82]) for (let i = 0; i < n; i++) {
        const p = (t) => V3(ax + (bx - ax) * t, h * y + (r() - 0.5) * 0.06, az + (bz - az) * t);
        const a = p((i - 0.04) / n), b = p((i + 1.04) / n), m = mesh(new THREE.CylinderGeometry(0.028, 0.036, a.distanceTo(b), 6), bk, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize()); g.add(m);
      }
    }
    return g;
  }
  // 줄무늬 천막 천
  const stripes = new Map();
  function stripeMat(a, b) {
    const k = a + b; if (stripes.has(k)) return stripes.get(k);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'), r = rng(5);
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * 32, 0, 32, 64); }
    for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(40,20,10,${r() * 0.09})`; x.fillRect(r() * 256, r() * 64, 2 + r() * 14, 2 + r() * 5); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    const m = nearFade(track(new THREE.MeshStandardMaterial({ map: t, normalMap: T.fabric.nor, roughness: 0.95, side: THREE.DoubleSide }), 1));
    stripes.set(k, m); return m;
  }
  function awning(w, d, drop, mat, scallop = 0.16) {
    // 뒤가 높고 앞이 낮은 천 + 물결진 앞자락
    const P = [], UV = [], I = [], nx = 24, nz = 6;
    for (let j = 0; j <= nz + 1; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = Math.min(1, j / nz), x = (u - 0.5) * w;
      let y = -drop * v - Math.sin(v * Math.PI) * 0.07 - Math.sin(u * Math.PI * 4) ** 2 * 0.03, z = (v - 0.5) * d;
      if (j > nz) { y -= scallop * (0.45 + 0.55 * Math.abs(Math.sin(u * Math.PI * 8))); z += 0.02; }
      P.push(x, y, z); UV.push(u, v * 0.6 + (j > nz ? 0.1 : 0));
    }
    for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    return mesh(geoFrom(P, UV, I), mat);
  }
  function banner(g, x, y, z, w, h, color, ry = 0) {
    const geo = new THREE.PlaneGeometry(w, h, 6, 8), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i) / h; if (v > 0.85) p.setY(i, p.getY(i) + Math.abs(p.getX(i)) / w * h * 0.24); p.setZ(i, Math.sin(p.getX(i) / w * 5 + v * 3) * 0.035 * v); }
    geo.computeVertexNormals();
    const m = mesh(geo, M.cloth(color), x, y - h / 2, z); m.rotation.y = ry; g.add(m); box(g, w + 0.12, 0.04, 0.04, M.beam(), x, y, z, ry);
  }

  // ---- 광물 상점: 줄무늬 천막 노점 ----
  // ---- 가게 물건: 도기·병·천 두루마리·밧줄 타래·마른 약초 ----
  const lathe = (pts, seg = 22) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); g.computeVertexNormals(); return g; };
  const glaze = (c, k = 0.42) => W('clay', c, 2.6, { roughness: k }, 0.35);
  // 물레로 빚은 항아리·단지·병 (안벽까지 두께가 있다)
  const POTS = {
    jar: [[0, 0], [0.055, 0], [0.078, 0.02], [0.098, 0.075], [0.096, 0.125], [0.070, 0.172], [0.058, 0.186], [0.062, 0.196], [0.068, 0.200], [0.066, 0.205], [0.052, 0.202], [0.048, 0.185], [0.05, 0.17]],
    crock: [[0, 0], [0.070, 0], [0.078, 0.012], [0.080, 0.12], [0.074, 0.142], [0.080, 0.150], [0.080, 0.158], [0.068, 0.158], [0.064, 0.14], [0.066, 0.03], [0, 0.03]],
    jug: [[0, 0], [0.056, 0], [0.076, 0.03], [0.082, 0.085], [0.066, 0.14], [0.040, 0.172], [0.036, 0.20], [0.044, 0.222], [0.040, 0.224], [0.030, 0.20]],
    bowl: [[0, 0], [0.040, 0], [0.044, 0.010], [0.086, 0.050], [0.092, 0.062], [0.086, 0.062], [0.040, 0.018], [0, 0.014]],
    bottle: [[0, 0], [0.040, 0], [0.044, 0.008], [0.044, 0.105], [0.034, 0.135], [0.015, 0.152], [0.014, 0.198], [0.019, 0.201], [0.018, 0.212], [0.012, 0.212]],
  };
  const potGeo = new Map(); function pot(kind, mat, k = 1) { if (!potGeo.has(kind)) { const g = lathe(POTS[kind]); g.userData.keep = true; potGeo.set(kind, g); } const m = mesh(potGeo.get(kind), mat); m.scale.setScalar(k); return m; }
  function jug(mat, k = 1) { const g = new THREE.Group(); g.add(pot('jug', mat, k)); const h = mesh(new THREE.TorusGeometry(0.045 * k, 0.0095 * k, 7, 14, Math.PI * 1.15), mat, 0.062 * k, 0.140 * k, 0); h.rotation.z = -1.75; g.add(h); return g; }
  function corked(mat, k = 1) { const g = new THREE.Group(); g.add(pot('bottle', mat, k), mesh(new THREE.CylinderGeometry(0.012 * k, 0.010 * k, 0.026 * k, 8), M.beam(0xb09068), 0, 0.220 * k, 0)); return g; }
  const glassy = (c) => track0(`glass${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.12, metalness: 0.0, envMapIntensity: 1.3 }));
  // 천 두루마리: 끝에 감긴 결이 보인다
  function clothBolt(c, L = 0.36, R0 = 0.045) {
    const g = new THREE.Group(), m = clothMat(c), a = mesh(new THREE.CylinderGeometry(R0, R0, L, 16, 3, true), m); { const p = a.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.05 * Math.sin(t * 2 + p.getY(i) * 9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } a.geometry.computeVertexNormals(); } a.rotation.z = Math.PI / 2; g.add(a);
    for (const s of [-1, 1]) { const P = [], I = [], n = 60; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 7, r0 = R0 * (0.16 + 0.84 * i / n); for (const w of [0, 0.62]) { const r1 = r0 + w * R0 * 0.12; P.push(s * L / 2 + (w ? 0 : -s * 0.004), Math.cos(t) * r1, Math.sin(t) * r1); } if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const e = mesh(geoFrom(P, P.map((v) => v * 6).filter((_, i) => i % 3 < 2), I), m); g.add(e); const c0 = mesh(new THREE.CircleGeometry(R0 * 0.98, 16), clothMat(new THREE.Color(c).multiplyScalar(0.45).getHex()), s * (L / 2 - 0.006), 0, 0); c0.rotation.y = s * Math.PI / 2; g.add(c0); }
    return g;
  }
  const hemp = () => clothMat(0xb0925e);
  function coil(R0 = 0.09, n = 4, seed = 1) { const g = new THREE.Group(), r = rng(seed); for (let i = 0; i < n; i++) { const t = mesh(new THREE.TorusGeometry(R0 * (1 - (i % 2) * 0.10 + r() * 0.05), 0.0125, 6, 26), hemp(), (r() - 0.5) * 0.012, 0.013 + i * 0.021, (r() - 0.5) * 0.012); t.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.08, 0, r() * 6); g.add(t); } return g; }
  // 거꾸로 매단 마른 약초 다발
  function herbBunch(seed, c = 0x8a8a58) {
    const g = new THREE.Group(), r = rng(seed), st = B(0x7a6a42, { roughness: 1 }), P = [], N = [], I = []; for (let i = 0; i < 9; i++) { const a = r() * 6.28, sp = 0.02 + r() * 0.035, L = 0.15 + r() * 0.07; strut(g, V3(0, 0, 0), V3(Math.cos(a) * sp, -L, Math.sin(a) * sp), 0.003, 0.003, st); for (let k = 0; k < 11; k++) { const u = 0.35 + 0.65 * k / 11, x = Math.cos(a) * sp * u, y = -L * u, z = Math.sin(a) * sp * u, b = r() * 6.28, w = 0.010 + r() * 0.012, h = 0.022 + r() * 0.018, n = P.length / 3, ux = Math.cos(b), uz = Math.sin(b); P.push(x, y, z, x + ux * w + uz * w * 0.4, y - h * 0.5, z + uz * w - ux * w * 0.4, x + ux * w * 1.4, y - h, z + uz * w * 1.4, x + ux * w * 0.3 - uz * w * 0.5, y - h * 0.6, z + uz * w * 0.3 + ux * w * 0.5); I.push(n, n + 1, n + 2, n, n + 2, n + 3); } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); q.setIndex(I); q.computeVertexNormals(); g.add(mesh(q, B(c, { roughness: 0.95, side: THREE.DoubleSide }))); g.add(mesh(new THREE.TorusGeometry(0.010, 0.005, 5, 10), hemp(), 0, -0.018, 0).rotateX(Math.PI / 2)); return g;
  }
  function garlic(seed) { const g = new THREE.Group(), r = rng(seed), m = W('clay', 0xf0e6d6, 4, { roughness: 0.55 }, 0.3); for (let i = 0; i < 9; i++) { const q = mesh(lathe([[0, -0.020], [0.014, -0.019], [0.0235, -0.006], [0.020, 0.008], [0.008, 0.018], [0.003, 0.034], [0, 0.035]], 9), m, Math.cos(i * 2.2) * 0.020, -0.035 - i * 0.026, Math.sin(i * 2.2) * 0.020); q.rotation.set((r() - 0.5) * 1.1, r() * 6, Math.cos(i * 2.2) * -0.9); g.add(q); } strut(g, V3(0, 0.02, 0), V3(0, -0.27, 0), 0.007, 0.007, hemp()); return g; }

  // 허수아비: 낡은 저고리·자루 머리·밀짚모자 (어른 키)
  function scarecrow() {
    const g = new THREE.Group(), r = rng(77), bk = M.bark(0x9a8672), cm = clothMat(0x6a5a48), st = W('thatch', 0xc8a868, 2);
    cyl(g, 0.022, 0.028, 1.02, 7, bk, 0, 0.51, 0); strut(g, V3(-0.36, 0.80, 0), V3(0.36, 0.815, 0), 0.024, 0.024, bk);
    const P = [], I = [], U0 = [], nx = 28, ny = 12; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny, a = i / nx * 6.2832, sh = v < 0.16 ? Math.sin(v / 0.16 * 1.57) : 1, fold = 1 + (0.05 + v * 0.13) * Math.sin(a * 6 + v * 2.2) + 0.05 * Math.sin(a * 11 + v * 5); P.push(Math.cos(a) * (0.045 + 0.115 * sh + v * 0.035) * fold, 0.865 - v * 0.44 - Math.abs(Math.cos(a)) * 0.05 * (1 - v) + Math.sin(a * 7) * 0.014 * v, Math.sin(a) * (0.04 + 0.055 * sh + v * 0.045) * fold); U0.push(i / nx * 2, v * 1.6); if (i < nx && j < ny) { const k = j * (nx + 1) + i; I.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); } }
    g.add(mesh(geoFrom(P, U0, I), cm));
    for (const s of [-1, 1]) { const Q = [], J = [], V = [], m = 12, n = 8; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const v = j / n, a = i / m * 6.2832, rr = 0.052 + v * 0.012 + 0.007 * Math.sin(a * 5 + v * 9); Q.push(s * (0.10 + v * 0.235), 0.800 + Math.sin(a) * rr - (Math.sin(a) < 0 ? v * 0.055 : 0), Math.cos(a) * rr * 0.8); V.push(i / m, v); if (i < m && j < n) { const k = j * (m + 1) + i; if (s > 0) J.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); else J.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); } } g.add(mesh(geoFrom(Q, V, J), cm)); for (let i = 0; i < 12; i++) strut(g, V3(s * 0.31, 0.79 + (r() - 0.5) * 0.05, (r() - 0.5) * 0.05), V3(s * (0.39 + r() * 0.05), 0.755 + (r() - 0.5) * 0.10, (r() - 0.5) * 0.12), 0.004, 0.004, st); }
    for (let i = 0; i < 26; i++) { const a = r() * 6.28; strut(g, V3(Math.cos(a) * 0.11, 0.46, Math.sin(a) * 0.08), V3(Math.cos(a) * (0.13 + r() * 0.05), 0.36 - r() * 0.05, Math.sin(a) * (0.10 + r() * 0.05)), 0.004, 0.004, st); }
    { const k = new THREE.CylinderGeometry(0.103, 0.115, 0.022, 20, 1, true); k.scale(1.32, 1, 1.0); g.add(mesh(k, hemp(), 0, 0.60, 0)); }
    const hd = new THREE.Group(); hd.position.set(0.004, 0.865, 0.006); hd.rotation.set(0.12, 0.2, -0.13); g.add(hd);
    { const h = lathe([[0.030, -0.030], [0.036, -0.012], [0.026, 0.002], [0.060, 0.030], [0.074, 0.075], [0.069, 0.120], [0.040, 0.150], [0, 0.158]], 18), p = h.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.045 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 9 + p.getY(i) * 40); p.setX(i, p.getX(i) * k * 0.94); p.setZ(i, p.getZ(i) * k); } h.computeVertexNormals(); hd.add(mesh(h, clothMat(0xb8a47c))); const ink = B(0x2a1e14, { roughness: 1 }); for (const s of [-1, 1]) for (const k of [-1, 1]) strut(hd, V3(s * 0.026 - 0.010, 0.086 - k * 0.010, 0.071), V3(s * 0.026 + 0.010, 0.086 + k * 0.010, 0.071), 0.0035, 0.0035, ink); for (let i = 0; i < 5; i++) strut(hd, V3(-0.026 + i * 0.013, 0.041 + Math.abs(i - 2) * 0.003, 0.0665 - Math.abs(i - 2) * 0.004), V3(-0.026 + i * 0.013, 0.053 + Math.abs(i - 2) * 0.003, 0.0705 - Math.abs(i - 2) * 0.004), 0.003, 0.003, ink); hd.add(mesh(new THREE.TorusGeometry(0.031, 0.006, 6, 14).rotateX(1.57), hemp(), 0, 0, 0)); }
    { const h = lathe([[0.168, 0.004], [0.150, 0.010], [0.082, 0.018], [0.078, 0.024], [0.070, 0.070], [0.052, 0.098], [0, 0.104]], 26), p = h.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), q = Math.hypot(p.getX(i), p.getZ(i)); if (q > 0.09) p.setY(i, p.getY(i) + (q - 0.09) * (0.35 * Math.sin(a * 2 + 0.6) - 0.35 + 0.12 * Math.sin(a * 7))); } h.computeVertexNormals(); const m = mesh(h, W('thatch', 0xc0a064, 3.2, { side: THREE.DoubleSide }), 0, 0.116, 0); m.rotation.set(-0.10, 0, 0.07); hd.add(m); hd.add(mesh(new THREE.CylinderGeometry(0.0775, 0.080, 0.014, 20, 1, true), clothMat(0x5a3a2c), 0, 0.146, 0)); }
    return g;
  }

  /** 누리의 노점. ore(종류, 크기들, 씨앗) = 진짜 원석 모형 더미 (scene.js가 준다) */
  function shop(ore) {
    const g = new THREE.Group(), b = M.beam(0x7a5c40), p = M.plank(0xa88460), dk = M.plank(0x7a5e44), r = rng(21);
    for (const [x, z, h] of [[-1.25, 0.75, 1.95], [1.25, 0.75, 1.95], [-1.25, -0.85, 2.4], [1.25, -0.85, 2.4]]) { box(g, 0.1, h, 0.1, b, x, h / 2, z); box(g, 0.2, 0.12, 0.2, M.wall(), x, 0.06, z); }
    for (const [z, y] of [[0.75, 1.92], [-0.85, 2.36]]) box(g, 2.7, 0.08, 0.08, b, 0, y, z);
    for (const x of [-1.25, 1.25]) { strut(g, V3(x, 1.92, 0.75), V3(x, 2.36, -0.85), 0.06, 0.06, b); strut(g, V3(x - Math.sign(x) * 0.02, 1.55, 0.75), V3(x - Math.sign(x) * 0.34, 1.89, 0.75), 0.055, 0.055, b); }
    const aw = awning(2.9, 2.1, 0.55, stripeMat('#5f3a30', '#a8987a')); aw.position.set(0, 2.62, 0); g.add(aw);
    // 판매대: 널판 앞면·상판. 한가운데는 흥정하는 자리라 비워 둔다
    for (let i = 0; i < 9; i++) box(g, 0.265, 0.66 + (i % 3) * 0.006, 0.035, p, -1.08 + i * 0.27, 0.35, 0.98 + (i % 2) * 0.010);
    for (const y of [0.16, 0.58]) box(g, 2.44, 0.07, 0.03, b, 0, y, 1.008); box(g, 2.62, 0.055, 0.64, M.plank(0xb8946c), 0, 0.715, 0.74); for (const x of [-1.2, 1.2]) box(g, 0.05, 0.68, 0.5, p, x, 0.34, 0.74);
    const cl = mesh(new THREE.PlaneGeometry(0.56, 0.72, 10, 14), clothMat(0x7c3428), 0, 0, 0); { const q = cl.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), v = 0.36 - q.getY(i); const over = v > 0.56 ? v - 0.56 : 0; q.setXYZ(i, x + Math.sin(v * 7) * 0.006, 0.749 - over + Math.sin(x * 40 + v * 9) * 0.0016, 0.505 + Math.min(v, 0.56) + (over ? 0.012 + Math.sin(x * 26) * 0.007 * over * 6 : 0)); } cl.geometry.computeVertexNormals(); } g.add(cl);
    // 비스듬한 진열 상자와 진짜 원석
    ['copper', 'iron', 'gold', 'crystal'].forEach((k, i) => {
      const n = new THREE.Group(); n.position.set([-0.99, -0.53, 0.53, 0.99][i], 0.785, 0.79); n.rotation.set(0.24, (i - 1.5) * -0.05, 0); g.add(n);
      box(n, 0.42, 0.02, 0.38, dk, 0, 0, 0); for (const s of [-1, 1]) { box(n, 0.022, 0.085, 0.38, p, s * 0.205, 0.035, 0); box(n, 0.42, 0.085, 0.022, p, 0, 0.035, s * 0.185); }
      if (ore) { const o = ore(k, i, { p: [0.62, 0.9, 0.36, 0.82][i] }); o.position.y = 0.012; n.add(o); }
    });
    // 저울: 추와 접시 (판매대 왼쪽 뒤)
    { const q0 = new THREE.Group(); q0.position.set(-0.30, 0.742, 0.52); q0.rotation.y = 0.5; g.add(q0); const br = track0('brass', () => new THREE.MeshStandardMaterial({ color: 0xa87a3a, metalness: 0.9, roughness: 0.42 }));
      q0.add(mesh(lathe([[0, 0], [0.065, 0], [0.066, 0.010], [0.030, 0.022], [0.012, 0.045], [0.009, 0.20], [0.014, 0.215], [0.008, 0.235], [0, 0.262]], 16), br)); strut(q0, V3(-0.135, 0.232, 0), V3(0.135, 0.222, 0), 0.008, 0.010, br);
      for (const e of [-1, 1]) { const y0 = 0.232 - (e + 1) * 0.005, pan = mesh(lathe([[0, 0], [0.030, 0.003], [0.048, 0.014], [0.050, 0.014], [0.031, 0.0], [0, -0.003]], 16), br, e * 0.133, y0 - 0.150, 0); q0.add(pan); for (let a = 0; a < 3; a++) strut(q0, V3(e * 0.133, y0, 0), V3(e * 0.133 + Math.cos(a * 2.09) * 0.046, y0 - 0.138, Math.sin(a * 2.09) * 0.046), 0.0022, 0.0022, br); }
      for (let i = 0; i < 4; i++) q0.add(mesh(lathe([[0, 0], [0.013 - i * 0.002, 0], [0.013 - i * 0.002, 0.020 - i * 0.003], [0.005, 0.023 - i * 0.003], [0.005, 0.029 - i * 0.003], [0, 0.030 - i * 0.003]], 10), br, 0.03 + i * 0.030, 0, 0.085)); }
    // 장부와 깃펜
    { const L = new THREE.Group(); L.position.set(0.20, 0.747, 0.60); L.rotation.y = -0.25; g.add(L); const pg = W('clay', 0xe8d8b4, 3, { roughness: 0.9 }, 0.3); box(L, 0.215, 0.012, 0.155, U('leather', 0x6a4630, {}, 1), 0, 0.006, 0); for (const e of [-1, 1]) { const q = box(L, 0.098, 0.012, 0.142, pg, e * 0.050, 0.018, 0); q.rotation.z = e * -0.06; } }
    // 뒤 선반(머리 위): 도기·병·천, 아래 선반: 단지와 상자
    for (const y of [1.60, 0.52]) { box(g, 2.44, 0.045, 0.30, p, 0, y, -0.80); for (const x of [-0.85, 0, 0.85]) strut(g, V3(x, y - 0.02, -0.68), V3(x, y - 0.17, -0.90), 0.035, 0.03, b); }
    const E = [0xb0714a, 0x8a6a4c, 0x5c6a5c, 0xa88a5c, 0x7a4632, 0x6a7078];
    [['jar', 0, 1.15, -1.04], ['crock', 3, 1.05, -0.82], ['jar', 2, 0.95, -0.62], ['jug', 1, 1.1, -0.42], ['bottle', 0x2c4a30, 1.0, -0.24], ['bottle', 0x4a3018, 1.08, -0.13], ['bottle', 0x2c4a30, 0.92, -0.03]].forEach(([k, c, sc, x], i) => { const q = k === 'jug' ? jug(glaze(E[c]), sc) : k === 'bottle' ? corked(glassy(c), sc) : pot(k, glaze(E[c]), sc); q.position.set(x, 1.6225, -0.80 + (r() - 0.5) * 0.06); q.rotation.y = r() * 6; g.add(q); });
    [[0x6a3a34, 0.32, 0.0], [0x4c5e6a, 0.42, 0.0], [0x9a8248, 0.52, 0.0], [0x5e6a48, 0.37, 0.078], [0x8a7a66, 0.47, 0.078]].forEach(([c, z, y], i) => { const q = clothBolt(c, 0.40 + (i % 2) * 0.03, 0.044); q.position.set(0.40, 1.667 + y, -1.10 + z * 0.82 - 0.04); q.rotation.y = (r() - 0.5) * 0.12; g.add(q); });
    { const q = coil(0.105, 5, 4); q.position.set(0.80, 1.6225, -0.78); g.add(q); const q2 = pot('crock', glaze(E[5]), 1.1); q2.position.set(1.06, 1.6225, -0.80); g.add(q2); }
    [['crock', 4, 1.5, -0.95], ['jar', 1, 1.45, -0.62], ['crock', 0, 1.35, 0.45], ['jar', 4, 1.5, 0.85]].forEach(([k, c, sc, x]) => { const q = pot(k, glaze(E[c], 0.6), sc); q.position.set(x, 0.5425, -0.80); g.add(q); });
    // 들보에 매단 것: 약초·마늘·국자·프라이팬
    for (const [x, z, k] of [[-0.92, 0.70, 1], [-0.76, 0.70, 2], [0.62, 0.70, 3]]) { const h = herbBunch(k * 9, [0x8c8a56, 0x9a7a6a, 0x74804e][k - 1]); h.position.set(x, 1.875, z); h.scale.setScalar(1.15); g.add(h); } { const q = garlic(5); q.position.set(0.80, 1.86, 0.70); g.add(q); }
    { const ir = M.iron(), q = new THREE.Group(); q.position.set(-0.58, 1.86, 0.70); g.add(q); box(q, 0.010, 0.20, 0.006, ir, 0, -0.11, 0); const pn = mesh(lathe([[0, 0], [0.066, 0], [0.080, 0.022], [0.077, 0.022], [0.064, 0.004], [0, 0.004]], 18), ir, 0, -0.285, 0.010); pn.rotation.x = Math.PI / 2; q.add(pn); }
    const c1 = model('crate', 0.85); c1.position.set(-1.75, 0, 0.1); c1.rotation.y = 0.25; g.add(c1);
    const c2 = model('crate', 0.7); c2.position.set(-1.72, 0.48, 0.08); c2.rotation.y = -0.2; g.add(c2); { const q = coil(0.13, 5, 9); q.position.set(-1.70, 0.86, 0.10); g.add(q); }
    const b1 = model('barrel', 0.8); b1.position.set(1.75, 0, 0.05); g.add(b1); { const q = jug(glaze(E[0]), 1.4); q.position.set(1.70, 0.80, 0.08); q.rotation.y = 0.7; g.add(q); }
    for (const [x, z, k] of [[1.65, 0.75, 1], [1.95, 0.6, 2], [-1.55, 0.85, 3]]) { const q = sack(k * 17, [0x9c8458, 0x8a7450, 0xa89064][k % 3], k === 1); q.position.set(x, 0, z); g.add(q); }
    const lamp = model('lantern', 0.62); lamp.position.set(1.02, 1.46, 0.70); g.add(lamp);
    const f = makeFire(0.34, 1.2); f.userData.night = true; f.position.set(1.02, 1.56, 0.70); g.add(f);
    { const q = hangSign('광물 상점', 0.66, 0.19); q.position.set(1.30, 1.80, 0.75); g.add(q); }
    g.scale.setScalar(0.78); return g;
  }
  const extra = new Map();
  const track0 = (k, f) => { if (!extra.has(k)) extra.set(k, track(f(), 1.2)); return extra.get(k); };

  // 숯불: 속이 붉게 단 숯덩이들이 재 위에 소복하다 (빛깔은 정점마다: 가운데일수록 뜨겁다)
  const coalMat = track(new THREE.MeshStandardMaterial({ color: 0x17110f, roughness: 0.95, vertexColors: true, emissive: 0xffffff }), 0.4);
  coalMat.onBeforeCompile = (sh) => { sh.uniforms.uT = terrainTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCo = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCo; uniform float uT;').replace('#include <color_fragment>', 'float hot = clamp(vColor.r, 0.0, 1.0);      // 가장자리 화소에서는 정점 빛깔이 0 아래로 넘어간다: 음수의 거듭제곱은 휴대폰에서 NaN이 되어 화면을 까맣게 덮는다').replace('#include <emissivemap_fragment>', 'hot *= 0.72 + 0.28 * sin(uT * 1.3 + vCo.x * 9.0 + vCo.z * 13.0) * sin(uT * 0.7 + vCo.x * 5.0); totalEmissiveRadiance = vec3(2.6, 0.62, 0.10) * hot * hot * 1.6 + vec3(0.7, 0.42, 0.10) * pow(max(hot, 0.0), 6.0);'); };
  coalMat.customProgramCacheKey = () => 'coal';
  function coalBed(w, d, seed, n = 46) {
    const r = rng(seed), P = [], N = [], C = [], base = new THREE.IcosahedronGeometry(1, 1), bp = base.attributes.position, a = V3(), nn = V3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const u = (r() - 0.5), v = (r() - 0.5), k = Math.max(0, 1 - Math.hypot(u, v) * 1.75), R = 0.028 + r() * 0.026, y = k * 0.055 + r() * 0.02; q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)); const sx = 0.8 + r() * 0.6, sy = 0.7 + r() * 0.4;
      for (let t = 0; t < bp.count; t++) { a.fromBufferAttribute(bp, t); const j = 0.84 + 0.3 * Math.abs(Math.sin(a.x * 9.1 + a.y * 5.3 + a.z * 7.7 + i)); nn.copy(a).applyQuaternion(q); a.multiplyScalar(j * R); a.x *= sx; a.y *= sy; a.applyQuaternion(q); P.push(a.x + u * w, a.y + y, a.z + v * d); N.push(nn.x, nn.y, nn.z); const h = Math.min(1, Math.max(0, k * 1.25 - 0.1 + (r() - 0.5) * 0.35 - nn.y * 0.42)); C.push(h, h, h); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
    const G = new THREE.Group(), ash = mesh(new THREE.BoxGeometry(w * 1.02, 0.03, d * 1.02), B(0x4a4440, { roughness: 1 }), 0, 0, 0, false), m = mesh(g, coalMat, 0, 0.012, 0, false); m.userData.live = true; G.add(ash, m); return G;
  }

  // ---- 대장간 연장: 거는 곳(못)이 원점, 아래로 늘어진다 ----
  function smithTool(kind, L, seed = 0) {
    const G = new THREE.Group(), fe = M.iron(), wd = M.plank(0xa07c50), tube = (P, R, n = 18, k = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n, R, k), grip = (len, y, r0 = 0.0095) => { const h = lathe([[0.001, 0], [r0 * 1.18, 0.004], [r0 * 1.05, len * 0.18], [r0 * 0.86, len * 0.55], [r0 * 0.92, len - 0.004], [0.001, len]], 9); h.scale(1, 1, 0.74); G.add(mesh(h, wd, 0, y, 0)); };
    if (kind === 'tongs') for (const s of [1, -1]) {      // 두 가닥이 못에서 엇갈리고, 아래 턱이 맞물린다
      const y = -L * 0.70; G.add(mesh(tube([V3(s * 0.013, 0.012, 0), V3(s * 0.017, -L * 0.25, s * 0.002), V3(s * 0.010, y + 0.03, s * 0.004), V3(-s * 0.003, y, s * 0.005), V3(-s * 0.017, y - L * 0.10, s * 0.002), V3(-s * 0.012, y - L * 0.19, 0), V3(-s * 0.0045, -L * 0.94, 0)], 0.0052, 26), fe));
      const j = mesh(new THREE.BoxGeometry(0.0075, L * 0.12, 0.017), fe, -s * 0.0052, -L * 0.955, 0); G.add(j); if (s > 0) { const q = mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.02, 8), fe, 0, y, 0.002); q.rotation.x = Math.PI / 2; G.add(q); }
    } else if (kind === 'file') { G.add(mesh(new THREE.BoxGeometry(0.015, L * 0.68, 0.005), fe, 0, -L * 0.62, 0)); grip(L * 0.30, -L * 0.30, 0.0085); }
    else if (kind === 'shoe') { const c = []; for (let i = 0; i <= 16; i++) { const a = -0.62 + (Math.PI + 1.24) * i / 16; c.push(V3(Math.cos(a) * L * (0.86 - 0.12 * Math.max(0, -Math.sin(a))), Math.sin(a) * L, 0)); } const q = tube(c, 0.0082, 28, 6); q.scale(1, 1, 0.5); G.add(mesh(q, fe)); }
    else {      // 망치: 머리가 못 위에 얹히고 자루가 내려온다. peen = 한쪽이 쐐기꼴
      const big = kind === 'sledge', W = big ? 0.062 : 0.040, H = big ? 0.034 : 0.022, sh = new THREE.Shape(), c = H * 0.28; sh.moveTo(-W + c, -H / 2); sh.lineTo(W * (kind === 'peen' ? 0.35 : 1) - c, -H / 2);
      if (kind === 'peen') { sh.lineTo(W * 1.15, -H * 0.10); sh.lineTo(W * 1.15, H * 0.10); sh.lineTo(W * 0.35 - c, H / 2); } else { sh.lineTo(W, -H / 2 + c); sh.lineTo(W, H / 2 - c); sh.lineTo(W - c, H / 2); } sh.lineTo(-W + c, H / 2); sh.lineTo(-W, H / 2 - c); sh.lineTo(-W, -H / 2 + c); sh.closePath();
      const q = new THREE.ExtrudeGeometry(sh, { depth: H * 0.72, bevelEnabled: true, bevelThickness: H * 0.16, bevelSize: H * 0.12, bevelSegments: 2 }); q.translate(0, 0, -H * 0.36); const m = mesh(q, fe, 0, H * 0.5, 0); G.add(m); grip(L + H, -L, big ? 0.0115 : 0.0092);
    }
    G.traverse((o) => { if (o.isMesh) o.castShadow = true; }); G.rotation.y = (seed % 3 - 1) * 0.10; return G;
  }

  // ---- 대장간: 뒤·옆은 돌벽, 앞이 트인 작업장 ----
  function smithy() {
    const g = new THREE.Group(), b = M.beam(), st = M.wall(0xb8ac9a), r = rng(61);
    box(g, 3.1, 0.12, 2.3, M.wall(0xa89c8c), 0, 0.04, 0);
    box(g, 3.1, 1.9, 0.26, st, 0, 0.95, -1.0); box(g, 0.26, 1.9, 1.3, st, -1.42, 0.95, -0.35); box(g, 0.26, 0.85, 1.3, st, 1.42, 0.42, -0.35);
    for (const [x, z] of [[-1.42, 0.98], [1.42, 0.98], [1.42, 0.3], [0, 0.98]]) { box(g, 0.17, 2.0, 0.17, b, x, 1.0, z); box(g, 0.28, 0.2, 0.28, st, x, 0.1, z); }
    box(g, 3.2, 0.17, 0.17, b, 0, 2.0, 0.98); box(g, 3.2, 0.17, 0.17, b, 0, 1.95, -1.0); for (const x of [-1.42, 1.42]) box(g, 0.17, 0.17, 2.1, b, x, 1.98, 0);
    for (const x of [-1.42, 0, 1.42]) for (const s of [-1, 1]) if (Math.abs(x + s * 0.4) < 1.5) strut(g, V3(x, 1.5, 0.98), V3(x + s * 0.42, 1.93, 0.98), 0.09, 0.09, b);
    const rf = roof(3.1, 2.25, 0.95, 'tile', { seed: 4, over: 0.34 }); rf.position.y = 2.06; g.add(rf);
    // 박공 널벽
    for (const s of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(-1.1, 0); sh.lineTo(1.1, 0); sh.lineTo(0, 0.9); sh.closePath(); const q = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }), M.plank(0x7a6048), s * 1.42, 2.06, 0); q.rotation.y = Math.PI / 2; g.add(q); }
    // 큰 화덕과 후드·굴뚝
    box(g, 1.15, 0.42, 0.85, st, -0.65, 0.31, -0.45); box(g, 1.23, 0.07, 0.93, M.wall(0x8a8074), -0.65, 0.53, -0.45);
    { const c = coalBed(0.78, 0.52, 61); c.position.set(-0.65, 0.565, -0.42); g.add(c); }
    const hood = mesh(new THREE.CylinderGeometry(0.26, 0.72, 0.8, 4, 1), st, -0.65, 1.62, -0.55); hood.rotation.y = Math.PI / 4; hood.scale.z = 0.8; g.add(hood);
    chimney(g, -0.65, -0.6, 2.0, 3.5, 0.5);
    const f = makeFire(0.62, 1.5); f.position.set(-0.65, 0.60, -0.42); g.add(f);
    // 벽에 건 연장: 쇠못에 걸린 집게·망치·메·줄, 못에 건 편자
    { const pk = M.plank(0x8a6a48); box(g, 1.30, 0.075, 0.035, b, 0.70, 1.36, -0.853); const hang = (o, x, y, z = -0.815, a = 0) => { o.position.set(x, y, z); o.rotation.z = a; g.add(o); }, peg = (x, y) => { const q = cyl(g, 0.0055, 0.0055, 0.07, 6, M.iron(), x, y, -0.815); q.rotation.x = Math.PI / 2 - 0.18; };
      [[0.14, 'tongs', 0.33, 0.03], [0.27, 'hammer', 0.25, -0.02], [0.38, 'tongs', 0.37, -0.04], [0.50, 'peen', 0.27, 0.03], [0.62, 'hammer', 0.22, 0.02], [0.75, 'tongs', 0.31, 0.05], [0.90, 'sledge', 0.44, 0.0], [1.05, 'file', 0.24, 0.02], [1.13, 'file', 0.19, -0.03], [1.24, 'peen', 0.24, -0.02]].forEach(([x, k, L, a], i) => { hang(smithTool(k, L, i), x, 1.352, -0.812, a); if (k === 'tongs' || k === 'file') peg(x, 1.352); else { peg(x - 0.018, 1.336); peg(x + 0.018, 1.336); } });
      for (let i = 0; i < 5; i++) { hang(smithTool('shoe', 0.044, i), 0.12 + i * 0.118 + (i > 2 ? 0.03 : 0), 1.53 + (i % 2) * 0.03, -0.858, (r() - 0.5) * 0.3); peg(0.12 + i * 0.118 + (i > 2 ? 0.03 : 0), 1.566 + (i % 2) * 0.03); } }
    // 작업대·쇠막대
    box(g, 1.1, 0.07, 0.45, M.plank(0x9a7a58), 0.72, 0.56, -0.58); for (const x of [0.25, 1.2]) box(g, 0.08, 0.54, 0.35, b, x, 0.28, -0.58);
    for (let i = 0; i < 5; i++) { const q = box(g, 0.035, 0.03, 0.6 + r() * 0.2, M.iron(), 0.5 + i * 0.08, 0.61, -0.55); q.rotation.y = 1.3 + r() * 0.3; }
    const bk = model('bucket', 0.95); bk.position.set(0.3, 0.1, 0.35); g.add(bk);
    const br = model('barrel', 0.56); br.position.set(1.16, 0.1, 0.66); g.add(br);   // 담금질 물통: 허리 아래 높이, 대장장이를 가리지 않게 기둥 곁
    { const q = hangSign('대장간', 0.50); q.position.set(1.50, 1.72, 0.98); g.add(q); }
    return g;
  }

  function board() {
    const g = new THREE.Group(), b = M.beam(), r = rng(9);
    for (const s of [-1, 1]) { box(g, 0.13, 1.75, 0.13, b, s * 0.72, 0.87, 0); strut(g, V3(s * 0.72, 0.5, 0), V3(s * 0.72, 0.02, -0.4), 0.07, 0.07, b); }
    for (let i = 0; i < 5; i++) box(g, 1.36, 0.17, 0.05, M.plank(i % 2 ? 0xa88a68 : 0x9a7c5c), 0, 0.72 + i * 0.178, 0);
    const rf = roof(1.5, 0.5, 0.3, 'shingle', { over: 0.12, gable: 0.12, seed: 3 }); rf.position.y = 1.72; g.add(rf);
    for (let i = 0; i < 7; i++) {
      const w = 0.20 + r() * 0.08, h = w * 1.28, geo = new THREE.PlaneGeometry(w, h, 3, 5), p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.max(0, -p.getY(k) / h) ** 2 * 0.10 + Math.abs(p.getX(k) / w) ** 2 * 0.03);
      geo.computeVertexNormals();
      const m = mesh(geo, noteMat(i % 4), -0.5 + (i % 4) * 0.33 + (r() - 0.5) * 0.06, (i < 4 ? 1.3 : 0.92) + (r() - 0.5) * 0.05, 0.032 + i * 0.001); m.rotation.z = (r() - 0.5) * 0.16; g.add(m);
      g.add(mesh(new THREE.SphereGeometry(0.010, 6, 5), M.iron(), m.position.x, m.position.y + h / 2 - 0.02, 0.045, false));
    }
    g.scale.setScalar(0.76); return g;
  }
  // 의뢰서: 누렇게 바랜 종이에 붓글씨 줄, 붉은 인장
  const notes = new Map();
  function noteMat(k) {
    if (notes.has(k)) return notes.get(k); const c = document.createElement('canvas'); c.width = 128; c.height = 164; const x = c.getContext('2d'), r = rng(k * 31 + 5);
    x.fillStyle = ['#c8b283', '#bca678', '#cdbb92', '#b39c6c'][k]; x.fillRect(0, 0, 128, 164); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${70 + r() * 40},${46 + r() * 30},20,${r() * 0.07})`; x.beginPath(); x.arc(r() * 128, r() * 164, 2 + r() * 14, 0, 7); x.fill(); }
    const e = x.createRadialGradient(64, 82, 40, 64, 82, 112); e.addColorStop(0, 'rgba(60,34,10,0)'); e.addColorStop(1, 'rgba(60,34,10,.55)'); x.fillStyle = e; x.fillRect(0, 0, 128, 164);
    x.strokeStyle = 'rgba(38,24,14,.85)'; x.lineCap = 'round'; x.lineWidth = 3; x.beginPath(); x.moveTo(34, 24); x.lineTo(94, 24 + r() * 3); x.stroke();
    for (let y = 42; y < 120; y += 13) for (let q = 16; q < 104 - r() * 30; q += 9 + r() * 4) { x.lineWidth = 1.2 + r() * 1.4; x.beginPath(); x.moveTo(q, y + r() * 5); x.lineTo(q + 3 + r() * 5, y + r() * 6); if (r() < 0.6) x.lineTo(q + 1 + r() * 4, y + 5 + r() * 4); x.stroke(); }
    // 밀랍 인장: 울퉁불퉁한 붉은 덩이, 눌린 안쪽에 산 모양
    x.fillStyle = 'rgba(60,20,8,.35)'; x.beginPath(); x.ellipse(97, 143, 13, 11, 0.3, 0, 7); x.fill(); x.fillStyle = '#7e1a12'; x.beginPath(); for (let i = 0; i <= 18; i++) { const a = i / 18 * 6.283, R = 11.5 + Math.sin(a * 3 + k) * 1.1 + Math.sin(a * 7 + k * 2) * 0.6; x.lineTo(96 + Math.cos(a) * R, 140 + Math.sin(a) * R); } x.fill(); x.fillStyle = '#6a130d'; x.beginPath(); x.arc(96, 140, 7.6, 0, 7); x.fill(); x.strokeStyle = 'rgba(226,120,92,.55)'; x.lineWidth = 1.3; x.beginPath(); x.arc(96, 140, 8.6, 2.6, 5.0); x.stroke(); x.strokeStyle = 'rgba(190,74,54,.9)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(91.5, 143); x.lineTo(95, 136.5); x.lineTo(97, 140); x.lineTo(98.6, 137.6); x.lineTo(101, 143); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = track(new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide }), 0.8); notes.set(k, m); return m;
  }
  // ---- 나무 간판·길잡이 팻말: 널에 새긴 글씨 ----
  const boardsOf = new Map();
  function signMat(text, o = {}) {
    const key = text + (o.icon || '') + (o.w || ''); if (boardsOf.has(key)) return boardsOf.get(key); const W0 = o.w || 512, H0 = 128, c = document.createElement('canvas'); c.width = W0; c.height = H0; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const draw = () => {
      const r = rng(text.length * 77 + text.charCodeAt(0)); x.fillStyle = '#5b4128'; x.fillRect(0, 0, W0, H0); for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(${r() < 0.5 ? '30,18,8' : '130,96,62'},${0.05 + r() * 0.16})`; x.lineWidth = 0.6 + r() * 1.8; const y = r() * H0; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(W0 * 0.3, y + (r() - 0.5) * 9, W0 * 0.7, y + (r() - 0.5) * 9, W0, y + (r() - 0.5) * 6); x.stroke(); }
      x.fillStyle = 'rgba(20,11,4,.5)'; x.fillRect(0, 0, W0, 4); x.fillRect(0, H0 - 5, W0, 5); x.font = '700 66px "Noto Serif KR", "Nanum Myeongjo", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const mw = W0 - 60, tw = x.measureText(text).width; x.save(); x.translate(W0 / 2, H0 / 2 + 3); if (tw > mw) x.scale(mw / tw, 1);
      x.fillStyle = 'rgba(255,214,150,.35)'; x.fillText(text, 1.5, 2.5); x.fillStyle = '#160b04'; x.fillText(text, 0, 0); x.fillStyle = 'rgba(222,184,120,.92)'; x.fillText(text, 0.5, 1.2); x.restore(); t.needsUpdate = true;
    };
    draw(); if (document.fonts && document.fonts.load) document.fonts.load('700 66px "Noto Serif KR"', text).then(draw, () => {});
    const m = nearFade(track(new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }), 0.9)); boardsOf.set(key, m); return m;
  }
  // 걸이 간판: 벽(또는 기둥)에서 나온 가로대에 쇠고리로 매단다. 양쪽에 글
  function hangSign(text, w = 0.62, h = 0.17) {
    const g = new THREE.Group(), b = M.beam(); box(g, w + 0.16, 0.05, 0.05, b, (w + 0.16) / 2 - 0.04, 0, 0); strut(g, V3(0, -0.24, 0), V3(0.22, -0.02, 0), 0.032, 0.032, b);
    for (const s of [0.18, 0.82]) for (const z of [-0.012, 0.012]) cyl(g, 0.004, 0.004, 0.07, 5, M.iron(), 0.05 + w * s, -0.055, z);
    box(g, w, h, 0.028, M.plank(0x6a4c30), 0.05 + w / 2, -0.09 - h / 2, 0); for (const s of [1, -1]) { const q = mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.016), signMat(text, { w: Math.round(128 * w / h) }), 0.05 + w / 2, -0.09 - h / 2, s * 0.0155); if (s < 0) q.rotation.y = Math.PI; g.add(q); }
    return g;
  }
  // 말뚝 팻말
  function stakeSign(text, w = 0.56) {
    const g = new THREE.Group(); cyl(g, 0.024, 0.032, 0.78, 7, M.bark(0xb09880), 0, 0.39, -0.03); box(g, w, 0.15, 0.024, M.plank(0x6a4c30), 0, 0.66, 0); g.add(mesh(new THREE.PlaneGeometry(w - 0.02, 0.134), signMat(text, { w: Math.round(128 * w / 0.15) }), 0, 0.66, 0.0135)); g.rotation.z = 0.02; return g;
  }
  // 갈림길 팻말: 기둥에 화살표 널. arms = [[글, 방향각(월드 +x에서 반시계), 높이]]
  function fingerPost(arms) {
    const g = new THREE.Group(), b = M.beam(0x7a5c42); cyl(g, 0.035, 0.05, 1.36, 8, M.bark(0xb09880), 0, 0.68, 0); g.add(mesh(new THREE.ConeGeometry(0.045, 0.08, 8), b, 0, 1.39, 0)); for (let i = 0; i < 4; i++) { const q = mesh(lumpy(0.07, 1, 40 + i, 0.3), M.wall(), Math.cos(i * 1.7) * 0.08, 0.02, Math.sin(i * 1.7) * 0.08); g.add(q); }
    arms.forEach(([text, a, y]) => {
      const w = 0.52, h = 0.125, n = new THREE.Group(); n.position.y = y; n.rotation.y = a; g.add(n); const sh = new THREE.Shape(); sh.moveTo(-0.06, -h / 2); sh.lineTo(w, -h / 2); sh.lineTo(w + 0.08, 0); sh.lineTo(w, h / 2); sh.lineTo(-0.06, h / 2); sh.closePath();
      const e = new THREE.ExtrudeGeometry(sh, { depth: 0.024, bevelEnabled: false }); e.translate(0, 0, 0.034); n.add(mesh(e, M.plank(0x6a4c30)));
      for (const s of [1, -1]) { const q = mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.014), signMat(text, { w: 480 }), w / 2 + 0.0, 0, s > 0 ? 0.0595 : 0.0325); if (s < 0) q.rotation.y = Math.PI; n.add(q); }
    });
    return g;
  }

  // 풍차: 언덕 위 큰 표지. 날개는 돈다(live)
  function windmill() {
    const g = new THREE.Group(), b = M.beam();
    const t = mesh(new THREE.CylinderGeometry(1.15, 1.75, 4.2, 12, 6), M.plaster(0xece0c8), 0, 2.9, 0); g.add(t);
    cyl(g, 1.72, 1.95, 1.0, 12, M.wall(), 0, 0.5, 0);
    const cap = mesh(new THREE.ConeGeometry(1.45, 1.35, 12, 5), U('shingle', 0xb8a898, {}, 5), 0, 5.6, 0); g.add(cap);
    doorAt(g, 0, 0.35, 1.85, 0, { w: 0.8, h: 1.5 });
    for (const [a, y] of [[0.5, 2.6], [-0.5, 3.9], [2.2, 3.2]]) windowAt(g, Math.sin(a) * (1.63 - y * 0.1), y, Math.cos(a) * (1.63 - y * 0.1), a, { shutter: null, w: 0.36, h: 0.42 });
    const ax = cyl(g, 0.12, 0.12, 0.9, 10, b, 0, 5.05, 1.4); ax.rotation.x = Math.PI / 2;
    const hub = new THREE.Group(); hub.position.set(0, 5.05, 1.85); hub.userData.live = true; hub.userData.spin = 0.35;
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Group(); s.rotation.z = i * Math.PI / 2 + 0.4; hub.add(s);
      box(s, 0.09, 2.9, 0.09, b, 0, 1.45, 0);
      for (let k = 0; k < 7; k++) box(s, 0.62, 0.035, 0.035, b, 0.3, 0.75 + k * 0.33, 0);
      box(s, 0.035, 2.05, 0.035, b, 0.6, 1.73, 0);
      const c = mesh(new THREE.PlaneGeometry(0.56, 2.0, 2, 4), M.cloth(0xe8dcc0), 0.32, 1.73, 0.03); s.add(c);
    }
    g.add(hub);
    return g;
  }

  // ---- 식물 ----
  const folMats = new Map();
  const uTime = terrainTime;   // { value }: 바람
  // 잎 카드 재질: 알파 잘라내기 + 바람에 흔들림(sway) + 뒤에서 비치는 빛
  // 큰 나무가 광부와 카메라 사이에 서면 점점이 걷힌다 (uCut: 광부 x·z, 카메라 쪽 방향 x·z). 그림자는 남는다
  const CUT_V = `varying float vCut; uniform vec4 uCut;
    float cutOf(vec2 o) { vec2 d = o - uCut.xy; float a = dot(d, uCut.zw), l = abs(d.x * uCut.w - d.y * uCut.z); return smoothstep(0.3, 0.9, a) * (1.0 - smoothstep(0.7, 1.5, l - a * 0.22)); }`;
  const CUT_F = 'if (vCut > 0.02 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vCut) discard;';
  // 심은 나무 줄기: 같은 재질에 걷힘만 더한다
  const cutMats = new Map();
  function cutTrunk(src) {
    if (cutMats.has(src)) return cutMats.get(src);
    const m = src.clone(); m.userData = src.userData;
    m.onBeforeCompile = (sh) => {
      src.onBeforeCompile(sh);
      sh.uniforms.uCut = uCut;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + CUT_V).replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = cutOf(instanceMatrix[3].xz);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCut;').replace('#include <map_fragment>', CUT_F + '\n#include <map_fragment>').replace('vec3 tpB = pow', CUT_F + '\nvec3 tpB = pow').replace('vec2 kU = vMapUv', CUT_F + '\nvec2 kU = vMapUv');
    };
    m.customProgramCacheKey = () => 'tpcut' + (src.userData.bark || (src.map ? 1 : 0));
    cutMats.set(src, track(m, 1));
    return m;
  }
  // 확산광만 그늘 쪽으로 감아 돌린다. 반사광은 그대로 둔다: 같이 감으면 빛을 등진 면에서 분모가 0이 되어 값이 터진다
  const LEAF_LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += clamp( dot( geometryNormal, directLight.direction ) * 0.68 + 0.32, 0.0, 1.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor );');
  // 마른 풀·잎·흙의 겉반사: 결이 거칠어 비스듬히 봐도 허옇게 번들거리지 않는다 (기본값 0.04는 짙은 초록의 본색만큼 세다)
  const dull = (k) => '#include <lights_physical_fragment>\n material.specularColor *= ' + k + '; material.specularF90 = ' + k + ';';
  function folMat(key, { sway = 0.05, color = 0xffffff, alpha = 0.4, cut = false } = {}) { const foot = key === 'grass', oak = key === 'oak', fern = key === 'fern';
    const k = key + sway + color + cut; if (folMats.has(k)) return folMats.get(k);
    const m = track(new THREE.MeshStandardMaterial({ map: FOL[key], color, alphaTest: alpha, side: THREE.DoubleSide, roughness: 0.8, metalness: 0, vertexColors: oak || key === 'fir' }), 0.7); m.userData.fol = 1;
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', LEAF_LIGHT);      // 얇은 잎은 빛이 비쳐 그늘 쪽도 부드럽다
      sh.uniforms.uTime = uTime; sh.uniforms.uSway = { value: sway };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway;' + (cut ? CUT_V : ''))
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 fo = instanceMatrix[3].xyz;
          #else
            vec3 fo = position * vec3(1.0, 0.0, 1.0);
          #endif
          ${cut ? 'vCut = cutOf(fo.xz);' : ''}
          float fw = max(0.0, position.y) * uSway;
          transformed.x += sin(uTime * 1.7 + fo.x * 0.9 + fo.z * 0.6 + position.y) * fw;
          transformed.z += cos(uTime * 1.3 + fo.z * 0.8 + position.x) * fw * 0.6;`);
      if (cut) { sh.uniforms.uCut = uCut; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCut;').replace('#include <map_fragment>', CUT_F + '\n#include <map_fragment>'); }
      // 산나물 곁의 고비 덤불은 비킨다 (밑동 자리 aO)
      if (fern) { Object.assign(sh.uniforms, HERB_U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aO; ' + HERB_V).replace('#include <project_vertex>', '{ float hb = 0.0; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; hb = max(hb, bare(aO + vec2(cos(a), sin(a)) * 0.42)); } if (hb > 0.05 || bare(aO) > 0.05) transformed = vec3(aO.x, -2.0, aO.y); }\n#include <project_vertex>'); }
      if (foot) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= smoothstep(0.0, 0.10, vMapUv.y - (fract(sin(floor(vMapUv.x * 74.0) * 12.9898) * 43758.5453) - 0.30) * 0.34);');
      // 옆으로 선 잎 카드는 칼날처럼 보인다: 비스듬해질수록 지운다
      if (!foot) sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', 'vec3 cF = cross(dFdx(vViewPosition), dFdy(vViewPosition)); diffuseColor.a *= smoothstep(0.05, 0.30, abs(dot(cF, vViewPosition)) / max(length(cF) * length(vViewPosition), 1e-9));\n#include <alphatest_fragment>');
      // 멀어져 그림이 작아져도 잎이 성겨지지 않게: 잘라내는 경계를 화소 폭으로 다시 세운다
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a = clamp((diffuseColor.a / max(opacity, 0.01) * (1.0 + max(0.0, log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * ' + (oak ? '1024.0' : '512.0') + ')) * ' + (oak ? '0.42' : '0.3') + ') - alphaTest) / max(fwidth(diffuseColor.a) / max(opacity, 0.01), 1e-3) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.5) discard; diffuseColor.a = opacity;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', dull(oak ? '0.4' : '0.3'));
      // 카드 뒷면이 새까매지지 않게: 법선을 뒤집지 않는다 (덩어리 바깥 법선 그대로)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;');
    };
    m.customProgramCacheKey = () => 'fol4' + cut + foot + oak + fern; nearFade(m);
    folMats.set(k, m);
    return m;
  }
  function card(w, h, x, y, z, key, u0 = 0, u1 = 0.5) {
    const g = geoFrom([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0], [u0, 0, u1, 0, u1, 1, u0, 1], [0, 1, 2, 0, 2, 3]);
    return mesh(g, folMat(key, { sway: 0.02 }), x, y, z, false);
  }
  class Cards {   // 카드를 모아 한 도형으로
    constructor() { this.P = []; this.N = []; this.U = []; this.I = []; this.C = []; }
    add(o, a, b, n, u0 = 0, u1 = 1, bend = 0, v0 = 0, v1 = 1, tone = null) {   // o 밑동, a 옆 벡터(반폭), b 위 벡터, n(정점마다 법선 함수 또는 벡터), v0~v1 그림의 세로 칸, tone(정점마다 빛깔 [r,g,b])
      const i = this.P.length / 3, seg = bend ? 2 : 1;
      for (let k = 0; k <= seg; k++) for (const s of [-1, 1]) {
        const t = k / seg, p = o.clone().addScaledVector(a, s).addScaledVector(b, t); p.y -= bend * t * t;
        const m = typeof n === 'function' ? n(p) : n;
        this.P.push(p.x, p.y, p.z); this.N.push(m.x, m.y, m.z); this.U.push(s < 0 ? u0 : u1, v0 + (v1 - v0) * t); if (tone) this.C.push(...tone(p));
      }
      for (let k = 0; k < seg; k++) { const j = i + k * 2; this.I.push(j, j + 1, j + 3, j, j + 3, j + 2); }
    }
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); if (this.C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setIndex(this.I);
      return g;
    }
  }
  // 전나무: 층층이 처진 치마 꼴. 속은 짙은 솔잎 치마(그림 오른쪽 칸)로 채우고, 겉에 가지 카드를 두른다. 높이 6으로 만들어 크기만 바꿔 심는다
  function firGeo(seed, dense = 1) {
    const r = rng(seed * 31 + 7), c = new Cards(), H = 6, L = Math.round(13 * dense), n0 = V3(), rad = (t) => 1.62 * Math.pow(1 - t, 0.80) + 0.16, S = 9, T = 6;
    for (let k = 0; k < T; k++) {      // 속 치마: 위는 줄기에 붙고 아랫단은 들쭉날쭉하다
      const t0 = k / T * 0.94, y1 = H * (0.10 + 0.86 * Math.min(1, t0 + 0.30)), y0 = H * (0.10 + 0.86 * t0), R0 = rad(t0) * 0.66, R1 = rad(Math.min(1, t0 + 0.30)) * 0.30, ph = r() * 6.28, i = c.P.length / 3;
      for (let q = 0; q <= S * 2; q++) for (const u of [0, 1]) { const a = ph + q / S * 3.1416, j = q % 2 ? 1 : 0.80, R = u ? R1 : R0 * j; n0.set(Math.cos(a), 0.45, Math.sin(a)).normalize(); c.P.push(Math.cos(a) * R, u ? y1 : y0 + (q % 2 ? -0.10 : 0.10), Math.sin(a) * R); c.N.push(n0.x, n0.y, n0.z); c.U.push(0.54 + q / S * 0.21, u * 0.9 + 0.05); const l = 0.46 + 0.30 * t0 + (u ? -0.14 : 0); c.C.push(l, l, l * 1.02); }
      for (let q = 0; q < S * 2; q++) { const j = i + q * 2; c.I.push(j, j + 1, j + 3, j, j + 3, j + 2); }
    }
    for (let k = 0; k < L; k++) {
      const t = k / (L - 1), y = H * (0.11 + 0.83 * t), len = rad(t) * (0.90 + r() * 0.22), n = Math.round(5 + (1 - t) * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n + r() * 0.12) * Math.PI * 2 + k * 1.1, dir = V3(Math.cos(a), 0, Math.sin(a)), side = V3(-dir.z, 0, dir.x), tilt = 0.06 + t * 0.55, wd = len * 0.46 + 0.05, tw = 0.92 + r() * 0.16;
        side.applyAxisAngle(dir, (r() - 0.5) * 0.6);
        c.add(V3(0, y, 0), side.multiplyScalar(wd), dir.clone().multiplyScalar(len).setY(len * tilt), (p) => n0.set(p.x, (p.y - y) * 0.6 + 0.62 + len * 0.2, p.z).normalize(), 0.004, 0.478, len * 0.40, 0, 1, (p) => { const f = Math.min(1, Math.hypot(p.x, p.z) / len), l = (0.60 + 0.66 * f * f) * (0.88 + 0.22 * t) * tw; return [l * (1.00 + 0.12 * f), l, l * (1.02 - 0.12 * f)]; });
      }
    }
    for (let i = 0; i < 3; i++) { const a = i * 1.05; c.add(V3(0, H * 0.83, 0), V3(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26), V3(0, H * 0.20, 0), V3(0, 1, 0), 0.004, 0.478, 0, 0, 1, () => [1.05, 1.05, 1]); }
    // 그림자만 드리우는 성긴 고깔 (잎 카드를 하나하나 그림자로 그리지 않는다): 본 화면에서는 그리지 않는 번호 뒤쪽
    const main = c.I.length, S2 = 7;
    for (let k = 0; k < 6; k++) {
      const t0 = k / 6 * 0.94, y1 = H * (0.10 + 0.88 * Math.min(1, t0 + 0.26)), y0 = H * (0.09 + 0.86 * t0), R0 = rad(t0) * 0.98, R1 = rad(Math.min(1, t0 + 0.26)) * 0.36, ph = r() * 6.28, i = c.P.length / 3;
      for (let q = 0; q <= S2 * 2; q++) for (const u of [0, 1]) { const a = ph + q / S2 * 3.1416, R = u ? R1 : R0 * (q % 2 ? 1 : 0.62); c.P.push(Math.cos(a) * R, u ? y1 : y0, Math.sin(a) * R); c.N.push(0, 1, 0); c.U.push(0.6, 0.5); c.C.push(1, 1, 1); }
      for (let q = 0; q < S2 * 2; q++) { const j = i + q * 2; c.I.push(j, j + 1, j + 3); if (k < 5) c.I.push(j, j + 3, j + 2); }
    }
    const G = c.geo(); G.setDrawRange(0, main); G.userData.shade = [main, c.I.length - main]; return G;
  }
  // 배추 포기: 둥글게 모인 잎 카드 (바깥을 향한 법선)
  function leafGeo(seed, blobs, per = 9) {
    const r = rng(seed * 17 + 3), c = new Cards();
    for (const [bx, by, bz, R] of blobs) for (let i = 0; i < per; i++) {
      const u = r() * 2 - 1, a = r() * 6.28, q = Math.sqrt(1 - u * u), d = V3(q * Math.cos(a), u * 0.8, q * Math.sin(a));
      const o = V3(bx, by, bz).addScaledVector(d, R * 0.45), s = R * (0.75 + r() * 0.35);
      const up = V3(r() - 0.5, r() - 0.2, r() - 0.5).normalize(), sd = up.clone().cross(d).normalize();
      if (!sd.lengthSq()) continue;
      const u2 = d.clone().cross(sd).normalize();
      c.add(o.clone().addScaledVector(u2, -s), sd.multiplyScalar(s), u2.multiplyScalar(s * 2), (p) => V3(p.x - bx, (p.y - by) + R * 0.45, p.z - bz).normalize());
    }
    return c.geo();
  }
  // 심은 나무 줄기: 뿌리목이 벌어지고 땅속까지 이어진다 (비탈에서도 밑이 뜨지 않게)
  function trunk(sp, h, r0, r1, sides, seed) {
    const ys = [h, h * 0.55, 1.0, 0.5, 0.26, 0.12, 0.02, -0.12, -0.95], c = sides + 1, g = new THREE.CylinderGeometry(1, 1, 1, sides, ys.length - 1, true), p = g.attributes.position;
    ys.forEach((y, j) => { for (let i = 0; i < c; i++) { const k = j * c + i, th = i / sides * 6.28319, r = (r0 + (r1 - r0) * Math.max(0, y) / h) * (1 + rootFlare(th, y, r0 * 2, seed)); p.setXYZ(k, Math.sin(th) * r, y, Math.cos(th) * r); } });
    g.computeVertexNormals(); return barkUV(sew(g, c, ys.length), sp, r0 * 2);
  }
  // 가지들 [밑, 끝, 밑 굵기, 끝 굵기, 면 수]을 한 도형으로
  function limbs(list) {
    const P = [], N = [], U = [], I = [], d = V3(), s = V3(), t = V3(), n = V3();
    for (const [a, b, r0, r1, k] of list) {
      d.copy(b).sub(a); const L = d.length(), i0 = P.length / 3; d.normalize(); s.crossVectors(d, Math.abs(d.y) < 0.9 ? UP : V3(1, 0, 0)).normalize(); t.crossVectors(d, s); const m = Math.max(1, Math.round(6.2832 * r0 * BARK.oak[0]));
      for (let j = 0; j < 2; j++) for (let q = 0; q <= k; q++) { const g = q / k * 6.2832, w = j ? r1 : r0, o = j ? b : a; n.set(0, 0, 0).addScaledVector(s, Math.cos(g)).addScaledVector(t, Math.sin(g)); P.push(o.x + n.x * w, o.y + n.y * w, o.z + n.z * w); N.push(n.x, n.y, n.z); U.push(q / k * m, 10 + j * L * m / (3.1416 * (r0 + r1)) * BARK.oak[1]); }
      for (let q = 0; q < k; q++) { const u = i0 + q, v = u + k + 1; I.push(u, u + 1, v + 1, u, v + 1, v); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.userData.wood = 1; return g;
  }
  // 참나무 수관: 줄기(y0~h)에서 굵은 가지가 비스듬히 뻗어 갈라지고, 가지 끝마다 잎가지 카드가 달린다. 뭉치 사이로 하늘과 가지가 보인다
  function oakCrown(r, { y0, h, R, n = 6, per = 6, w = 0.10, cr = R * 0.40, from = -1 }) {      // from: 이 높이 아래에서 난 가지는 뺀다 (토막 낸 줄기)
    const wood = [], tips = [], mid = V3(0, y0 + (h - y0) * 0.50, 0), c = new Cards(); let on = true;
    const limb = (p, ...a) => { on = p.y >= from; grow(p, ...a); };
    const grow = (p, dir, L, q, depth) => {      // 두 마디로 휘어 올라간다
      const m = p.clone().addScaledVector(dir, L * 0.52), d2 = dir.clone().add(V3((r() - 0.5) * 0.6, 0.20 + r() * 0.30, (r() - 0.5) * 0.6)).normalize(), e = m.clone().addScaledVector(d2, L * 0.48);
      if (on) wood.push([p, m, q, q * 0.70, 5], [m, e, q * 0.70, q * 0.34, 5]);
      tips.push([e, d2, on]);
      if (depth > 0) for (let i = 0, k = 2 + (r() < 0.6 ? 1 : 0); i < k; i++) { const a = r() * 6.283; grow(i === 1 ? p.clone().lerp(m, 0.75) : m, dir.clone().add(V3(Math.cos(a) * 0.95, (r() - 0.35) * 0.7, Math.sin(a) * 0.95)).normalize(), L * (0.50 + r() * 0.22), q * 0.5, depth - 1); }
    };
    for (let i = 0; i < n; i++) { const t = i / Math.max(1, n - 1), a = i * 2.40 + r() * 0.6, el = 0.12 + t * 0.85 + r() * 0.25; limb(V3(0, y0 + (h - y0) * t * 0.55, 0), V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), R * (1 - t * 0.38) * (0.80 + r() * 0.3), w * (1 - t * 0.45), 1); }
    limb(V3(0, y0 + (h - y0) * 0.5, 0), V3((r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4).normalize(), (h - y0) * 0.42, w * 0.6, 1);
    const nrm = V3(), z = V3();
    for (const [e, d, up] of tips) {
      const tint = 0.90 + r() * 0.22, warm = (r() - 0.5) * 0.16;
      for (let i = 0; i < per; i++) {
        const u = r() * 2 - 1, a = r() * 6.283, k = Math.sqrt(1 - u * u), q = V3(k * Math.cos(a), u, k * Math.sin(a)).multiplyScalar(0.95).addScaledVector(d, 0.75); q.y += 0.12; q.normalize();
        const s = cr * (0.85 + r() * 0.4), sd = q.clone().cross(z.set(r() - 0.5, r() - 0.5, r() - 0.5)); if (sd.lengthSq() < 1e-4) continue; sd.normalize(); const tile = Math.floor(r() * 4), tu = (tile % 2) * 0.5, tv = tile < 2 ? 0.5 : 0, side = s * 0.98 * (r() < 0.5 ? -1 : 1); if (!up) continue;
        c.add(e.clone().addScaledVector(q, -s * 0.55), sd.multiplyScalar(side), q.clone().multiplyScalar(s * 1.96),
          (v) => nrm.set((v.x - e.x) / cr * 0.55 + v.x / R * 0.7, (v.y - e.y) / cr * 0.55 + (v.y - mid.y) / R * 0.6 + 0.42, (v.z - e.z) / cr * 0.55 + v.z / R * 0.7).normalize(),
          tu + 0.004, tu + 0.496, 0, tv + 0.002, tv + 0.498,
          (v) => { const f = Math.min(1, Math.max(0, (Math.hypot(v.x, (v.y - mid.y) * 0.9, v.z) / R - 0.25) / 0.70)), o = (0.40 + 0.60 * f * f * (3 - 2 * f)) * (0.80 + 0.20 * Math.min(1, Math.max(0, (v.y - y0) / (h - y0)))) * tint; return [o * (1 + warm), o, o * (1 - warm * 0.5)]; });
      }
    }
    return { leaves: c.geo(), wood: limbs(wood) };
  }
  function instanced(geo, mat, list, { shadow = true, tint } = {}) {
    if (!list.length) return new THREE.Group();
    const im = new THREE.InstancedMesh(geo, mat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V3(), s = V3(), col = new THREE.Color();
    list.forEach((o, i) => {
      im.setMatrixAt(i, m4.compose(p.set(o.x, o.y || 0, o.z), q.setFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0)), s.set(o.s, o.s * (o.sy || 1), o.s)));
      if (tint) im.setColorAt(i, tint(o, col));
    });
    im.castShadow = shadow; im.receiveShadow = true;
    const sh = geo.userData.shade; if (sh) { im.onBeforeShadow = () => geo.setDrawRange(sh[0], sh[1]); im.onAfterShadow = () => geo.setDrawRange(0, sh[0]); }
    im.computeBoundingSphere();
    im.userData.noAO = !!mat.alphaTest || mat.customProgramCacheKey().startsWith('tpcut');
    return im;
  }
  // 나무들 심기: list = [{x,y,z,s,kind}]
  function plantTrees(list) {
    const g = new THREE.Group(), kinds = { fir0: [], fir1: [], fir2: [], oak0: [], oak1: [] };
    list.forEach((t) => kinds[t.kind].push(t));
    const tone = (o, c) => c.setRGB(0.72 + 0.35 * ((o.x * 7.13 + o.z * 3.1) % 1 + 1) % 1, 0.8 + 0.2 * (((o.z * 5.7) % 1 + 1) % 1), 0.72);
    ['fir0', 'fir1', 'fir2'].forEach((k, i) => { g.add(instanced(firGeo(i + 1, MOBILE ? 0.75 : 1), folMat('fir', { sway: 0.012, cut: true }), kinds[k], { tint: tone }), instanced(trunk('fir', 5.4, 0.16, 0.03, MOBILE ? 8 : 10, i * 2.1), cutTrunk(Bark('fir')), kinds[k])); });
    const toneO = (o, c) => { const a = ((o.x * 7.13 + o.z * 3.1) % 1 + 1) % 1, b = ((o.z * 5.7 + o.x) % 1 + 1) % 1; return c.setRGB(0.92 + 0.22 * a, 0.96 + 0.14 * b, 0.86 + 0.10 * a); };
    ['oak0', 'oak1'].forEach((k, i) => {
      const r = rng(i * 41 + 23), t = oakCrown(r, { y0: 1.55, h: 5.0, R: 1.85, n: 6, per: MOBILE ? 5 : 7, w: 0.105 }), bark = cutTrunk(Bark('oak'));
      g.add(instanced(t.leaves, folMat('oak', { sway: 0.01, cut: true }), kinds[k], { tint: toneO }), instanced(trunk('oak', 3.9, 0.21, 0.07, MOBILE ? 10 : 14, i * 1.7 + 0.6), bark, kinds[k]), instanced(t.wood, bark, kinds[k]));
    });
    return g;
  }
  // 덤불: 밑동에서 부챗살로 벌어진 잎가지들. 속은 어둡고 끝은 밝다
  function plantBushes(list) {
    const r = rng(77), c = new Cards(), nrm = V3();
    for (const [x, z, R] of [[0, 0, 0.60], [0.32, 0.12, 0.46], [-0.30, -0.12, 0.50], [0.04, -0.32, 0.42]]) for (let i = 0, n = MOBILE ? 6 : 9; i < n; i++) {      // 셋에 둘은 곧게 서고 하나는 밖으로 눕는다: 옆에서 봐도 둥글다
      const lay = i % 3 === 0 ? 0.85 : 0.22 + r() * 0.24, a = i / n * 6.283 + r() * 0.7, h = R * (lay > 0.5 ? 0.95 : 1.15) * (0.82 + r() * 0.36), w = h * 0.62, tv = r() < 0.5 ? 0.5 : 0, o = V3(x + Math.cos(a) * R * 0.20, -0.07, z + Math.sin(a) * R * 0.20);
      const q = V3(Math.cos(a) * lay, 1, Math.sin(a) * lay).normalize(), t = a + 1.571 + (r() - 0.5) * 1.5, sd = V3(Math.cos(t), (r() - 0.5) * 0.25, Math.sin(t)); sd.addScaledVector(q, -sd.dot(q)).normalize();
      c.add(o, sd.multiplyScalar(w), q.multiplyScalar(h * 1.12), (v) => nrm.set(v.x * 0.9, 0.42 + v.y * 0.8, v.z * 0.9).normalize(), 0.504, 0.996, h * 0.08, tv + 0.05, tv + 0.498, (v) => { const f = Math.min(1, Math.max(0, v.y / 0.55)), k = 0.40 + 0.60 * f; return [k * (0.96 + (i % 3) * 0.05), k, k * 0.92]; });
    }
    return instanced(c.geo(), folMat('oak', { sway: 0.02 }), list, { tint: (o, k) => k.setRGB(0.84 + (((o.x * 3.7) % 1 + 1) % 1) * 0.26, 0.90, 0.78) });
  }
  // ---- 풀 ---- 잎 하나하나가 끝이 뾰족한 띠(삼각형 셋)인 포기. 뿌리는 땅과 같은 빛깔(GRASS), 끝은 밝다. 그림을 오려 쓰지 않아 가까이서도 또렷하고 빨리 그려진다
  function bladeGeo(nb, seed, { R = 0.42, w = 0.12, h = 1 } = {}) {
    const P = [], U = [], I = [], r = rng(seed * 131 + 7);
    for (let k = 0; k < nb; k++) {
      const a = k * 2.4 + r() * 0.9, d = R * Math.sqrt((k + 0.4) / nb), x = Math.cos(a) * d, z = Math.sin(a) * d, t = a + 1.2 + r() * 1.6, L = h * (0.58 + 0.42 * r()), lean = (0.16 + 0.34 * r()) * h * 0.55, W = w * (0.75 + r() * 0.5), i = P.length / 3, sx = Math.cos(t) * W / 2, sz = Math.sin(t) * W / 2, ox = Math.cos(a), oz = Math.sin(a);
      P.push(x - sx, -0.04, z - sz, x + sx, -0.04, z + sz, x + ox * lean * 0.34 - sx * 0.78, L * 0.56, z + oz * lean * 0.34 - sz * 0.78, x + ox * lean * 0.34 + sx * 0.78, L * 0.56, z + oz * lean * 0.34 + sz * 0.78, x + ox * lean, L, z + oz * lean);
      const q = r(); for (const y of [0, 0, 0.56, 0.56, 1]) U.push(q, y); I.push(i, i + 1, i + 3, i, i + 3, i + 2, i + 2, i + 3, i + 4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  }
  // 풀밭 빛깔: 땅과 풀잎이 같이 쓴다. 넓은 얼룩(짙은 풀 ↔ 밝은 풀 ↔ 마른 풀)
  const GRASS = `float gH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 9137.7); }
    float gNo(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gH(i), gH(i+vec2(1,0)), f.x), mix(gH(i+vec2(0,1)), gH(i+vec2(1,1)), f.x), f.y); }
    vec3 grassTone(vec2 p) { float a = gNo(p * 0.15 + 3.0), b = gNo(p * 0.55 + 11.0), k = clamp(a * 1.25 + (b - 0.5) * 0.5 - 0.15, 0.0, 1.0); return mix(mix(vec3(0.135, 0.275, 0.045), vec3(0.315, 0.435, 0.070), k), vec3(0.46, 0.44, 0.12), smoothstep(0.78, 1.05, a + (b - 0.5) * 0.35) * 0.5); }`;
  // 잎 빛깔: 밑동은 그늘지고 끝은 햇빛을 받아 누르스름하게 밝다. vGr = (땅 빛깔, 잎 높이), vGw = (잎마다 다른 값, 바람 물결)
  const BLADE_F = `diffuseColor.rgb = vGr.rgb * mix(0.60, 1.20, smoothstep(0.0, 1.0, vGr.a)) * (0.90 + 0.20 * vGw.x) + vec3(0.085, 0.075, 0.008) * vGr.a * vGr.a * (0.55 + 0.9 * vGw.y);`;
  function bladeMat(key, uni, vs) {
    const m = track(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), 0.7); m.userData.fol = 1;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime, uWetG: wetU }, uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; varying vec4 vGr; varying vec2 vGw;\n${GRASS}\n${vs[0]}`).replace('#include <begin_vertex>', vs[1]);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGr; varying vec2 vGw; uniform float uWetG;').replace('#include <map_fragment>', BLADE_F + ' diffuseColor.rgb *= mix(1.0, 0.72, uWetG);')
        .replace('#include <lights_physical_pars_fragment>', LEAF_LIGHT).replace('#include <lights_physical_fragment>', dull('0.25')).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;');
    };
    m.customProgramCacheKey = () => 'blade' + key; return nearFade(m);
  }
  // 산나물 둘레는 풀이 성글고(herbTex: 0~1), 호미로 판 자리(uHole: x·z·반지름)는 풀이 없다
  const HRES = 256, herbD = new Uint8Array(HRES * HRES), herbTex = new THREE.DataTexture(herbD, HRES, HRES, THREE.RedFormat); herbTex.magFilter = herbTex.minFilter = THREE.LinearFilter; herbTex.needsUpdate = true; const uHole = { value: new THREE.Vector3() }, herbRect = { value: new THREE.Vector4(-6, -6, 54, 46) };
  function clearAround(list) {
    const [rx, rz, rw, rh] = herbRect.value.toArray(); herbD.fill(0);
    for (const o of list) { const i0 = Math.floor((o.x - o.r * 1.5 - rx) / rw * HRES), i1 = Math.ceil((o.x + o.r * 1.5 - rx) / rw * HRES), j0 = Math.floor((o.z - o.r * 1.5 - rz) / rh * HRES), j1 = Math.ceil((o.z + o.r * 1.5 - rz) / rh * HRES); for (let j = Math.max(0, j0); j <= Math.min(HRES - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(HRES - 1, i1); i++) { const d = Math.hypot(rx + (i + 0.5) / HRES * rw - o.x, rz + (j + 0.5) / HRES * rh - o.z) / o.r, k = Math.max(0, Math.min(1, (1.45 - d) / 0.75)) * (o.k ?? 1); herbD[j * HRES + i] = Math.max(herbD[j * HRES + i], k * 255); } }
    herbTex.needsUpdate = true;
  }
  const HERB_V = 'uniform sampler2D gHerb; uniform vec4 gHRect; uniform vec3 uHole; float bare(vec2 p) { return max(texture2D(gHerb, (p - gHRect.xy) / gHRect.zw).r, 1.0 - step(uHole.z * 1.10, distance(p, uHole.xy))); }', HERB_U = { gHerb: { value: herbTex }, gHRect: herbRect, uHole };
  // 심은 풀포기: 법선이 위를 봐서 땅과 같은 밝기로 이어진다. 구역(12m)마다 나눠 안 보이는 곳은 안 그린다
  function plantGrass(list) {
    const g = new THREE.Group(), geo = bladeGeo(MOBILE ? 6 : 9, 3, { R: 0.30, w: 0.052, h: 0.40 }), cells = new Map();
    for (const o of list) { const k = `${o.f ? 1 : 0}:${Math.floor(o.x / 12)}:${Math.floor(o.z / 12)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }
    const mat = bladeMat('far', HERB_U, [HERB_V, `vec3 go = instanceMatrix[3].xyz; float up = uv.y * uv.y, gust = sin(uTime * 1.25 + go.x * 0.55 + go.z * 0.4) * 0.5 + 0.5;
      vec3 transformed = position * (1.0 - step(0.3, bare(go.xz))); transformed.x += (sin(uTime * 2.6 + go.x * 2.1 + go.z) * 0.02 + gust * 0.06) * up; transformed.z += cos(uTime * 2.1 + go.z * 1.9) * 0.016 * up; vGr = vec4(grassTone((modelMatrix * vec4(go, 1.0)).xz), uv.y); vGw = vec2(uv.x, gust);`]);
    for (const [k, l] of cells) { const im = instanced(geo.clone(), mat, l, { shadow: false }); im.userData.noAO = true; g.add(im); if (k[0] === '1') g.add(flowers(l)); }
    return g;
  }
  // 정점 빛깔을 받고 바람에 흔들리는 재질 (꽃·밀): 법선은 위를 본다
  function bloomMat() {
    const m = track0('bloom', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); if (m.userData.fol) return m; m.userData.fol = 1;
    m.onBeforeCompile = (sh) => { sh.uniforms.uTime = uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 go = instanceMatrix[3].xyz; float up = position.y * position.y * 6.0; transformed.x += (sin(uTime * 2.2 + go.x * 2.1 + go.z) * 0.02 + (sin(uTime * 1.25 + go.x * 0.55 + go.z * 0.4) * 0.5 + 0.5) * 0.05) * up; }'); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;').replace('#include <lights_physical_fragment>', dull('0.25')); };
    m.customProgramCacheKey = () => 'bloom'; return nearFade(m);
  }
  // 들꽃: 줄기 셋에 다섯 꽃잎. 무리마다 빛깔이 다르다
  let bloomG = null;
  function flowers(list) {
    if (!bloomG) {
      const P = [], C = [], I = [], r = rng(61), v3 = (x, y, z, c, k = 1) => { P.push(x, y, z); C.push(c[0] * k, c[1] * k, c[2] * k); return P.length / 3 - 1; }, W = [1, 1, 1], gr = [0.30, 0.46, 0.10], co = [1.0, 0.62, 0.08];
      for (let q = 0; q < 4; q++) {
        const a = q * 1.7 + r(), d = 0.05 + 0.17 * r(), x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.30 + r() * 0.16, tx = x * 1.35, tz = z * 1.35, w = 0.009, i = v3(x - w, 0, z, gr); v3(x + w, 0, z, gr); v3(tx, h, tz, gr); I.push(i, i + 1, i + 2);
        const R = 0.052 + r() * 0.016, lx = (r() - 0.5) * 0.7 + x * 1.4, lz = (r() - 0.5) * 0.7 + z * 1.4 + 0.2, pt = (ang, rad, up) => { const px = Math.cos(ang) * rad, pz = Math.sin(ang) * rad; return [tx + px, h + up - (px * lx + pz * lz) * 0.6, tz + pz]; }, c0 = v3(...pt(0, 0, 0.004), W, 0.86);
        for (let k = 0; k < 5; k++) { const b = k / 5 * 6.2832 + q, m0 = v3(...pt(b - 0.42, R * 0.72, 0.012), W, 0.93), m1 = v3(...pt(b, R * 1.05, 0.020), W), m2 = v3(...pt(b + 0.42, R * 0.72, 0.012), W, 0.93); I.push(c0, m1, m0, c0, m2, m1); }
        const cc = v3(...pt(0, 0, 0.024), co); const ring = [0, 1, 2, 3, 4].map((k) => v3(...pt(k / 5 * 6.2832, R * 0.27, 0.012), co, 0.8)); for (let k = 0; k < 5; k++) I.push(cc, ring[(k + 1) % 5], ring[k]);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
bloomG = { g, m: bloomMat() };
    }
    const pal = [[0.95, 0.93, 0.88], [0.98, 0.72, 0.10], [0.42, 0.40, 0.90], [0.96, 0.95, 0.92], [0.92, 0.42, 0.55]], im = instanced(bloomG.g.clone(), bloomG.m, list.map((o) => ({ ...o, s: o.s * 1.15, sy: 1 })), { shadow: false, tint: (o, c) => c.setRGB(...pal[Math.floor(noise2(o.x * 0.22 + 40, o.z * 0.22, 9) * 4.99)]) }); im.userData.noAO = true; return im;
  }
  // 발밑 풀: 카메라 앞 둘레에만 빽빽하게. 자리는 땅 그림의 풀 값(A)을 읽어 정하고, 걸으면 둘레를 따라 옮겨 심는다(정점 셰이더)
  function nearGrass(mask, rect) {
    const N = MOBILE ? 3800 : 13000, R = MOBILE ? 6.0 : 9.0, r = rng(19);
    const src = bladeGeo(MOBILE ? 4 : 5, MOBILE ? 4 : 5), g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.instanceCount = N;
    const A = new Float32Array(N * 4); for (let i = 0; i < A.length; i++) A[i] = r(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(A, 4));
    const U0 = { ...HERB_U, uC: { value: new THREE.Vector4(0, 0, R, 0) }, uFoot: { value: new THREE.Vector2() }, gMask: { value: mask }, gRect: { value: new THREE.Vector4(...rect) } };
    const m = bladeMat('near', U0, ['attribute vec4 aR; uniform vec4 uC, gRect; uniform vec2 uFoot; uniform sampler2D gMask;' + HERB_V, `
          vec2 gp = mod(aR.xy * 2.0 * uC.z - uC.xy, 2.0 * uC.z) - uC.z + uC.xy; vec4 gm = texture2D(gMask, (gp - gRect.xy) / gRect.zw);
          float gd = length(gp - uC.xy) / uC.z, on = step(aR.z * 0.96 + 0.02, gm.a) * (1.0 - smoothstep(0.72, 1.0, gd)) * (1.0 - bare(gp)), gn = gNo(gp * 0.9);
          float hh = on * (0.12 + 0.13 * aR.w * gm.a + 0.10 * gn * gm.a), ww = on * (0.24 + 0.14 * aR.z), ga = aR.x * 41.0, cs = cos(ga), sn = sin(ga);
          vec3 transformed = vec3(position.x * cs - position.z * sn, position.y, position.x * sn + position.z * cs) * vec3(ww, hh, ww);
          float up = uv.y * uv.y, gust = sin(uTime * 1.25 + gp.x * 0.55 + gp.y * 0.4) * 0.5 + 0.5; transformed.x += (sin(uTime * 2.6 + gp.x * 2.1 + gp.y) * 0.018 + gust * 0.05) * up; transformed.z += cos(uTime * 2.1 + gp.y * 1.9) * 0.014 * up;
          vec2 ft = gp - uFoot; float fl = length(ft), fk = (1.0 - smoothstep(0.10, 0.42, fl)) * up; transformed.xz += ft / max(fl, 0.02) * 0.10 * fk; transformed.y *= 1.0 - 0.62 * fk;
          transformed += vec3(gp.x, 0.0, gp.y); vGr = vec4(grassTone(gp), uv.y); vGw = vec2(fract(uv.x + aR.w), gust);`]);
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.receiveShadow = true; q.userData.noAO = true; q.userData.live = true;
    q.userData.at = (x, z, yaw, fx, fz) => { U0.uC.value.set(x - Math.sin(yaw) * R * 0.72, z - Math.cos(yaw) * R * 0.72, R, 0); U0.uFoot.value.set(fx, fz); }; return q;
  }
  // 밀: 누런 풀 줄
  function wheat(x0, z0, x1, z1) {      // 밀: 가는 줄기 끝에 통통한 이삭이 고개를 숙인다
    const list = [], r = rng(44), step = MOBILE ? 0.34 : 0.26, P = [], C = [], I = [], v3 = (x, y, z, c, k = 1) => { P.push(x, y, z); C.push(c[0] * k, c[1] * k, c[2] * k); return P.length / 3 - 1; }, st = [0.40, 0.30, 0.07], ear = [0.74, 0.47, 0.11], hi = [0.95, 0.70, 0.24];
    for (let q = 0; q < 6; q++) {
      const a = q * 2.4 + r(), d = 0.03 + 0.13 * r(), x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.40 + r() * 0.12, lx = Math.cos(a) * 0.05 + 0.03, lz = Math.sin(a) * 0.05, c = Math.cos(a + 1.2), s1 = Math.sin(a + 1.2), w = 0.007, i = v3(x - c * w, 0, z - s1 * w, st, 0.55); v3(x + c * w, 0, z + s1 * w, st, 0.55); v3(x + lx, h, z + lz, st, 1.3); I.push(i, i + 1, i + 2);
      for (const t of [a + 1.2, a + 2.77]) { const e = 0.021, ex = Math.cos(t) * e, ez = Math.sin(t) * e, j = v3(x + lx, h - 0.02, z + lz, ear, 0.75); v3(x + lx * 1.35 - ex, h + 0.05, z + lz * 1.35 - ez, ear); v3(x + lx * 1.35 + ex, h + 0.05, z + lz * 1.35 + ez, ear, 1.1); v3(x + lx * 2.1, h + 0.15, z + lz * 2.1, hi); I.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
      if (q < 3) { const g = v3(x, 0.05, z, st, 0.7), t = a + 2; v3(x + Math.cos(t) * 0.02, 0.17, z + Math.sin(t) * 0.02, st, 1.1); v3(x + Math.cos(t + 1.6) * 0.13, 0.24, z + Math.sin(t + 1.6) * 0.13, st, 1.5); I.push(g, g + 1, g + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
    for (let z = z0; z <= z1; z += 0.30) for (let x = x0; x <= x1; x += step) list.push({ x: x + (r() - 0.5) * 0.15, z: z + (r() - 0.5) * 0.12, s: 1.05 + r() * 0.25, sy: 1.0 + r() * 0.25, ry: r() * 6 });
    return instanced(g, bloomMat(), list, { shadow: false, tint: (o, q) => { const k = 0.86 + noise2(o.x * 0.9, o.z * 0.9, 5) * 0.28; return q.setRGB(k, k * (0.98 + r() * 0.06), k); } });
  }
  function cabbageRows(x0, z0, nx, nz, sx = 0.5, sz = 0.6) {
    const g = new THREE.Group(), r = rng(83), list = [];
    for (let j = 0; j < nz; j++) {
      const rd = mesh(new THREE.CylinderGeometry(0.2, 0.26, nx * sx + 0.3, 8, 6), W('mud', 0xb89878, 0.8), x0 + (nx - 1) * sx / 2, -0.09, z0 + j * sz); rd.rotation.z = Math.PI / 2; g.add(rd);
      for (let i = 0; i < nx; i++) list.push({ x: x0 + i * sx + (r() - 0.5) * 0.08, y: 0.06, z: z0 + j * sz, s: 0.38 + r() * 0.16, ry: r() * 6 });
    }
    g.add(instanced(leafGeo(3, [[0, 0.2, 0, 0.42]], 8), folMat('leaf', { sway: 0.01 }), list, { tint: (o, c) => c.setRGB(0.95, 1.15, 0.95) }));
    return g;
  }

  // ---- 땅 ----
  // 풀(A)·흙(B)·돌길(C)을 그림(mask: R 흙, G 돌길, B 그늘)으로 섞는다. 높낮이(ao)로 섞어 돌 틈에 흙·풀이 낀다
  const wetU = { value: 0 }, rainU = { value: 0 };
  // kind: '' 보통 땅 · 'hole' 파낸 자리를 비운 땅 · 'pit' 파낸 자리의 흙 (정점마다 aP = 판 깊이 m·그늘)
  const uAimP = { value: new THREE.Vector4() }, uAimD = { value: new THREE.Vector4(0, 1, 0.1, 0.03) }, uAimC = { value: new THREE.Vector2() };
  const PIT = `
        { float pd = vP.x, pa = gNo(vG * 34.0), pb = gNo(vG * 88.0 + 5.0), pc = gNo(vG * 9.0 + 2.0), ed = pd + (pc - 0.5) * 0.026 + (pa - 0.5) * 0.014;
          float so = smoothstep(0.004, 0.012, abs(pd) + (pa - 0.5) * 0.010); vec2 pu = vG + vec2(pd, -pd) * 0.45;
          // 흙 켜: 검은 부엽토 → 붉은 참흙 → 누런 속흙. 칠한 흙 그림을 잘게 두 번 겹쳐 덩이와 잔돌을 낸다
          vec3 hum = vec3(0.150, 0.088, 0.050), loa = vec3(0.400, 0.215, 0.096), dee = vec3(0.560, 0.360, 0.175);
          vec3 cS = mix(mix(hum, loa, smoothstep(0.026, 0.052, ed)), dee, smoothstep(0.105, 0.150, ed)); if (pd < 0.0) cS = mix(hum, loa, 0.62 + 0.30 * pc);
          float t1 = dot(texture2D(gB, pu * 1.9).rgb, vec3(0.42, 0.42, 0.42)) / PMEAN, t2 = dot(texture2D(gB, pu.yx * 4.6 + 0.37).rgb, vec3(0.42, 0.42, 0.42)) / PMEAN; cS *= clamp(0.30 + 0.42 * t1 + 0.34 * t2, 0.45, 1.75) * (0.84 + 0.20 * pa + 0.14 * pb);
          float cl = smoothstep(0.55, 0.40, abs(fract((ed + pa * 0.006) * 21.0) - 0.5)) * 0.10; cS *= 1.0 - cl;
          // 비스듬한 빛: 그늘에서도 구덩이의 턱과 바닥이 갈려 보이게
          float kl = dot(normalize(vNo), normalize(vec3(uAimP.z, 0.95, uAimP.w))); cS *= mix(0.62, 1.30, smoothstep(0.30, 0.98, kl));
          gCol = mix(gCol, cS, so) * mix(1.0, vP.y, 0.90); gArm = mix(gArm, vec3(1.0, 1.0, 0.0), so); pitK = so;
          vec2 ap = vG - uAimP.xy; vec2 aq = vec2(dot(ap, uAimD.xy) - uAimD.z * 0.5, ap.x * uAimD.y - ap.y * uAimD.x); vec2 ab = abs(aq) - vec2(uAimD.z * 0.5, uAimD.w) + 0.016; float as = length(max(ab, 0.0)) + min(max(ab.x, ab.y), 0.0) - 0.016;
          float al = (1.0 - smoothstep(0.0012, 0.0034, abs(as))) * 0.85 + (1.0 - smoothstep(-0.004, 0.0, as)) * 0.16; gCol = mix(gCol, mix(vec3(0.95, 0.86, 0.62), vec3(0.95, 0.18, 0.08), uAimC.y), al * uAimC.x); }`;
  function groundMat(mask, rect, kind = '') {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), hole = kind === 'hole', pit = kind === 'pit';
    m.onBeforeCompile = (sh) => {
      const S0 = [['gA', T.grass], ['gB', T.mud], ['gC', T.cobble]];
      for (const [k, s] of S0) { sh.uniforms[k] = { value: s.diff }; sh.uniforms[k + 'N'] = { value: s.nor }; sh.uniforms[k + 'R'] = { value: s.arm }; }
      sh.uniforms.uWet = wetU; sh.uniforms.uRain = rainU; sh.uniforms.uTm = terrainTime; sh.uniforms.gMask = { value: mask }; sh.uniforms.gRect = { value: new THREE.Vector4(...rect) }; Object.assign(sh.uniforms, HERB_U, { uAimP, uAimD, uAimC });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;' + (pit ? 'attribute vec2 aP; varying vec2 vP; varying vec3 vNo;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(transformed, 1.0)).xz;' + (pit ? 'vP = aP; vNo = normal;' : ''));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vG; uniform float uWet, uRain, uTm; uniform sampler2D gA, gB, gC, gAN, gBN, gCN, gAR, gBR, gCR, gMask, gHerb; uniform vec4 gRect, gHRect; uniform vec3 uHole; ${pit ? 'varying vec2 vP; varying vec3 vNo; const float PMEAN = 0.383; float pitK = 0.0; uniform vec4 uAimP, uAimD; uniform vec2 uAimC;' : ''}
        ${GRASS}`)
        .replace('#include <map_fragment>', `
        ${hole ? 'if (distance(vG, uHole.xy) < uHole.z) discard;' : pit ? 'if (distance(vG, uHole.xy) > uHole.z + 0.0015) discard;' : ''}
        vec2 ua = vG * 0.42, ub = vG * 0.40, uc = vG * 0.60;
        vec4 mk = texture2D(gMask, (vG - gRect.xy) / gRect.zw); { float hb = texture2D(gHerb, (vG - gHRect.xy) / gHRect.zw).r; mk.r = max(mk.r, hb * 0.62); mk.a *= 1.0 - hb; }
        vec3 aA = texture2D(gAR, ua).rgb, aB = texture2D(gBR, ub).rgb, aC = texture2D(gCR, uc).rgb;
        float n1 = gNo(vG * 0.22), n2 = gNo(vG * 0.9 + 7.0);
        float wB = clamp((mk.r - 0.5 + (n2 - 0.5) * 0.35) * 3.0 + (aB.b - aA.b) * 0.6 + 0.5, 0.0, 1.0);
        float wC = clamp((mk.g - 0.5 + (n2 - 0.5) * 0.3) * 3.0 + (aC.b - 0.55) * 1.5 + 0.5, 0.0, 1.0);      // 돌길 가장자리는 솟은 돌만 드문드문 남는다
        vec3 cA = grassTone(vG) * (0.30 + 0.70 * dot(texture2D(gA, ua).rgb, vec3(0.526, 1.770, 0.179)) ) * mix(1.02, 0.80, mk.a);
        vec3 cB = texture2D(gB, ub).rgb * mix(0.86, 1.10, n1);
        vec3 cC = texture2D(gC, uc).rgb * mix(1.02, 1.22, n1);
        vec3 gCol = mix(mix(cA, cB, wB), cC, wC); vec3 gArm = mix(mix(aA, aB, wB), aC, wC); ${pit ? PIT : ''}
        // 비: 젖어 짙어지고, 낮은 자리엔 물이 고인다
        float pud = uWet * smoothstep(0.50, 0.72, gNo(vG * 0.62 + 3.0) * 0.7 + gNo(vG * 1.9) * 0.22 + (0.8 - gArm.r) * 0.35) * (1.0 - (1.0 - wB) * (1.0 - wC) * 0.75);
        diffuseColor.rgb *= gCol * mix(1.0, gArm.r, 0.6) * mix(vec3(1.0), vec3(0.50, 0.52, 0.60), mk.b) * mix(1.0, 0.62, uWet) * mix(1.0, 0.55, pud);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * gArm.g * mix(1.0, 0.62, uWet), 0.045, pud);')
        .replace('#include <lights_physical_fragment>', dull('mix(mix(0.3, 0.8, max(uWet, wC * 0.6)), 1.0, pud)'))
        .replace('#include <normal_fragment_maps>', `
        vec3 gN = mix(mix(texture2D(gAN, ua).xyz, texture2D(gBN, ub).xyz, wB), texture2D(gCN, uc).xyz, wC) * 2.0 - 1.0; gN.xy *= mix(0.55, 1.0, wC) * (1.0 - pud * 0.96);${pit ? ' { vec2 q = vG * 34.0, r = vG * 88.0 + 5.0; vec2 cn = vec2(gNo(q + vec2(0.35, 0.0)) - gNo(q - vec2(0.35, 0.0)), gNo(q - vec2(0.0, 0.35)) - gNo(q + vec2(0.0, 0.35))) * 0.85 + vec2(gNo(r + vec2(0.4, 0.0)) - gNo(r - vec2(0.4, 0.0)), gNo(r - vec2(0.0, 0.4)) - gNo(r + vec2(0.0, 0.4))) * 0.40; gN.xy = mix(gN.xy, -cn, pitK); }' : ''}
        if (uRain > 0.02 && pud > 0.05) for (int i = 0; i < 2; i++) {      // 웅덩이에 번지는 동그라미
          vec2 rp = vG * (5.0 + float(i) * 2.3) + float(i) * 7.7, ri = floor(rp); float rh = gH(ri), rt = fract(uTm * (0.9 + rh * 0.5) + rh * 9.0); vec2 rq = fract(rp) - 0.5 - (vec2(gH(ri + 3.1), gH(ri + 8.7)) - 0.5) * 0.5; float rl = length(rq), rw = sin((rl - rt * 0.45) * 46.0) * exp(-abs(rl - rt * 0.45) * 18.0) * (1.0 - rt);
          gN.xy += rq / max(rl, 0.02) * rw * 0.55 * uRain * pud * (1.0 - smoothstep(3.0, 9.0, length(vViewPosition)));
        }
        normal = normalize(normal + (viewMatrix * vec4(gN.x, 0.0, -gN.y, 0.0)).xyz);`);
    };
    m.customProgramCacheKey = () => 'ground10' + kind;
    return track(m, 0.55);
  }
  // rect = [x0, z0, 폭, 깊이], fn(x, z) → [흙, 돌길, 그늘] 0~1
  function makeMask(rect, res, fn) {
    const w = Math.round(rect[2] * res), h = Math.round(rect[3] * res), d = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = fn(rect[0] + (i + 0.5) / res, rect[1] + (j + 0.5) / res), k = (j * w + i) * 4;
      for (let c = 0; c < 4; c++) d[k + c] = Math.max(0, Math.min(255, (v[c] || 0) * 255));
    }
    const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }

  // ---- 굴뚝 연기 ----
  let smokeTex = null;
  function puffTex() {
    if (!smokeTex) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rng(3);
      for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 30, R = 14 + r() * 20, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
      smokeTex = new THREE.CanvasTexture(c);
    }
    return smokeTex;
  }
  function smokes(points, { color = 0x8a847c, thick = 0.3, rise = 2.6, wide = 1.3 } = {}) {
    puffTex(); const N = 9, g = new THREE.Group(), list = [], base = new THREE.Color(color);
    for (const p of points) for (let i = 0; i < N; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color, transparent: true, opacity: 0, depthWrite: false }));
      g.add(s); list.push({ s, p, ph: i / N, r: i * 2.4 });
    }
    g.userData.live = true;
    return { g, step(t, lum = 1) { for (const o of list) { o.s.material.color.copy(base).multiplyScalar(lum); const k = (t * 0.1 + o.ph) % 1; o.s.position.set(o.p.x + k * k * 1.6 + Math.sin(t * 0.5 + o.r) * 0.1 * k, o.p.y + k * rise, o.p.z + k * 0.4); o.s.scale.setScalar(0.35 + k * wide); o.s.material.rotation = o.r + k; o.s.material.opacity = Math.min(1, k * 7) * (1 - k) * thick; } } };
  }

  // 산나물 재질: 정점 빛깔 + 바람(aW: 흔들리는 몫). 얇은 잎이라 그늘 쪽도 빛이 비친다
  function herbMat(hot = false, back = 0) {      // hot: 지금 겨눈 낱개 (살짝 밝다), back: 잎 뒷면이 은빛으로 흰 정도(모시)
    return track0(back ? 'herbBack' : hot ? 'herbHot' : 'herb', () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }); if (hot) { m.color.setScalar(1.22); m.emissive.setRGB(0.20, 0.17, 0.07); m.emissiveIntensity = 0.55; }
      m.onBeforeCompile = (sh) => { sh.uniforms.uTime = uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 go = modelMatrix[3].xyz;\n#ifdef USE_INSTANCING\n go = (modelMatrix * instanceMatrix[3]).xyz;\n#endif\n transformed.x += (sin(uTime * 2.1 + go.x * 2.1 + go.z + position.y * 3.0) * 0.010 + (sin(uTime * 1.25 + go.x * 0.55 + go.z * 0.4) * 0.5 + 0.5) * 0.022) * aW; transformed.z += cos(uTime * 1.7 + go.z * 1.9 + position.x * 5.0) * 0.008 * aW; }');
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', LEAF_LIGHT).replace('#include <lights_physical_fragment>', dull('0.45')).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;'); };
      if (back) { const f = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.71, 0.56) * (0.55 + 1.1 * dot(diffuseColor.rgb, vec3(0.33))), ${back.toFixed(2)});`); }; }
      m.customProgramCacheKey = () => (back ? 'herbB' : 'herb1'); return nearFade(m); });
  }
  return { clearAround, uHole, herbMat, groundMat, aim: { P: uAimP, D: uAimD, C: uAimC }, oakCrown, hunt, scarecrow, nearGrass, setHour, wetU, rainU, coalBed, hangSign, stakeSign, fingerPost, signMat, M, box, cyl, strut, roof, house, lanternPost, feast, liftPost, well, cart, woodpile, sack, railFence, awning, banner, shop, smithy, board, windmill, wheel, hayHeap, card, folMat, plantTrees, plantBushes, plantGrass, wheat, cabbageRows, groundMat, makeMask, puffTex, smokes, bake };
}
