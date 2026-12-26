// wonder.js — 판타지 풍경 (그리기만): 잠든 거인(광산 입구)·루멘석·요정버섯·선돌·떠 있는 섬·나는 용·반딧불
// 정점마다 빛깔과 밤에 빛나는 몫(aL)을 적은 한 덩어리로 묶어, 흩어 놓아도 그리기 한 번에 끝난다
import * as THREE from 'three';
import { rng } from './world.mjs';
import { brush } from './herbs.js';
import { geoOf } from './geo.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const col = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** 자리를 옮겨 가며 칠하는 붓. L = 밤에 빛나는 몫 */
class Glow extends brush.Paint {
  constructor() { super(); this.A = []; this.L = 0; this.m = new THREE.Matrix4(); this.q = V(); }
  at(x, y, z, ry = 0, s = 1, tilt = 0, dir = 0) { this.m.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(dir) * tilt, ry, -Math.sin(dir) * tilt, 'XZY')), V(s, s, s)); return this; }
  v(x, y, z, c, w = 0) { const q = this.q.set(x, y, z).applyMatrix4(this.m); this.A.push(this.L); return super.v(q.x, q.y, q.z, c, w); }
  geo() { const g = super.geo(); g.setAttribute('aL', new THREE.Float32BufferAttribute(this.A, 1)); return g; }
}

export function createWonder({ mesh, W, kit, track, nearFade, MOBILE }) {
  const uNight = { value: 0 }, uTime = { value: 0 }, memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  // ---- 재질 ----
  const magicM = () => once('magic', () => {
    const m = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }));
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = uNight; sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL; attribute float aW; varying float vL; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = aL; transformed.x += sin(uTime * 1.6 + position.x * 1.7 + position.z) * 0.016 * aW; transformed.z += cos(uTime * 1.3 + position.z * 1.9) * 0.012 * aW;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL; uniform float uNight; uniform float uTime;')
        .replace('#include <emissivemap_fragment>', 'float lf = clamp(dot(normalize(vNormal), normalize(vViewPosition)) * (gl_FrontFacing ? 1.0 : -1.0), 0.0, 1.0); totalEmissiveRadiance += diffuseColor.rgb * vL * (0.30 + uNight * 1.9) * (0.55 + 0.75 * lf) * (0.90 + 0.10 * sin(uTime * 1.1 + vViewPosition.x * 0.4));');
    };
    m.customProgramCacheKey = () => 'magic'; return nearFade(m);
  });
  const gildM = () => once('gild', () => track(new THREE.MeshStandardMaterial({ color: 0xd8a54a, vertexColors: true, metalness: 0.42, roughness: 0.44, emissive: 0x3a2404, emissiveIntensity: 0.45 })));

  // ---- 루멘석: 여섯모 기둥이 비스듬히 모여 선 무리. 밑은 바위에 묻혀 어둡고 끝으로 갈수록 맑다 ----
  const LUM = { cyan: [col(0x1c6a86), col(0x5fe3ee), col(0xd6fff4)], violet: [col(0x4a3486), col(0xa98cf6), col(0xf2e2ff)], amber: [col(0x8a4a1c), col(0xffb85a), col(0xfff0c4)] };
  function prism(g, h, R, C, seed) {
    const r = rng(seed * 57 + 3), n = 6, rad = Array.from({ length: n }, () => 0.86 + r() * 0.28), tip = h * (0.72 + r() * 0.10), ox = (r() - 0.5) * R * 0.7, oz = (r() - 0.5) * R * 0.7, P = (k, y, s) => { const a = (k % n) / n * TAU, q = rad[k % n] * R * s; return [Math.cos(a) * q, y, Math.sin(a) * q]; };
    for (let k = 0; k < n; k++) {
      const t = 0.86 + 0.28 * ((k * 5) % 6) / 5, a = P(k, -0.05, 0.86), b = P(k + 1, -0.05, 0.86), c = P(k, tip, 1), d = P(k + 1, tip * (0.97 + 0.06 * ((k % 2))), 1), sh = (q) => [q[0] * t, q[1] * t, q[2] * t];
      g.L = 0.25; const i0 = g.v(...a, sh(C[0])), i1 = g.v(...b, sh(C[0])); g.L = 1; const i2 = g.v(...c, sh(C[1])), i3 = g.v(...d, sh(C[1])); g.I.push(i0, i2, i1, i1, i2, i3);
      const e = 1.10 - 0.16 * (k % 3), q = [C[2][0] * e, C[2][1] * e, C[2][2] * e]; const j0 = g.v(...c, sh(C[1])), j1 = g.v(...d, sh(C[1])); g.L = 1.25; const j2 = g.v(ox, h, oz, q); g.I.push(j0, j2, j1);
    }
    g.L = 0;
  }
  /** 무리 하나: s 키(칸), n 기둥 수 */
  function lumens(g, x, y, z, s = 0.6, n = 6, kind = 'cyan', seed = 1) {
    const r = rng(seed * 131 + 9); for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.8, d = i ? (0.10 + 0.22 * Math.sqrt(i / n)) * s : 0, h = s * (i ? 0.34 + r() * 0.42 : 1), tl = i ? 0.28 + r() * 0.5 : r() * 0.12; g.at(x + Math.cos(a) * d, y, z + Math.sin(a) * d, r() * 6, 1, tl, a); prism(g, h, h * (0.13 + r() * 0.05), LUM[kind], seed * 17 + i); }
  }
  // ---- 요정버섯: 도톰한 갓 + 흰 점 + 밤에 빛나는 주름 ----
  const CAP = { red: [col(0xa8281c), col(0xd8452c), col(0xfff0d2), col(0xffd8a0)], teal: [col(0x1f6f80), col(0x49b6b4), col(0xd8fff0), col(0x7af0e0)], violet: [col(0x5a3a92), col(0x9a6cd0), col(0xf6e2ff), col(0xd0a0ff)], gold: [col(0xb06a1e), col(0xe6a83c), col(0xfff4cc), col(0xffe07a)] };
  function shroom(g, h, R, kind, seed, bell = 0, seg = 0) {
    const r = rng(seed * 71 + 5), [c0, c1, c2, c3] = CAP[kind], st = col(0xeadfc4), sd = col(0xb8a684), lean = (r() - 0.5) * 0.24 * h, lz = (r() - 0.5) * 0.24 * h, n = seg || (MOBILE ? 12 : 16), H = h * 0.80, pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push({ p: V(lean * t * t, H * t - 0.02, lz * t * t), r: R * (0.30 - 0.14 * Math.sin(t * 2.2)) * (t < 0.1 ? 1.25 : 1), c: mixc(sd, st, clamp(t * 1.6)), w: t * h }); } g.L = 0.06; g.tube(pts, seg ? 14 : 9);
    const o = V(lean, H, lz), ax = V(lean * 0.9, h, lz * 0.9).normalize(), K = bell ? 1.55 : 1, prof = []; for (let i = 0; i <= 7; i++) { const t = i / 7, a = t * 1.571; prof.push([Math.max(1e-3, Math.sin(a) * R * (bell ? 0.80 + 0.20 * t : 1)), (Math.cos(a) * 0.62 - 0.02 * t) * R * K - (bell ? 0.62 * R * 0.4 * t : 0), mixc(c1, c0, Math.pow(t, 1.6))]); }
    g.L = 0.10; g.lathe(o, ax, prof, n, h, true); const yb = prof[7][1], gc = mixc(c3, c2, 0.3); g.L = 0.95; g.lathe(o, ax, [[R * (bell ? 1 : 1.0), yb, (q, j, i) => (i % 2 ? gc : mixc(gc, c0, 0.35))], [R * 0.62, yb + R * 0.10, (q, j, i) => (i % 2 ? gc : mixc(gc, c0, 0.45))], [R * 0.16, yb + R * 0.13, c3]], n * 2, h, true);
    // 갓 위의 점
    const a0 = V(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), b0 = V().crossVectors(ax, a0), pos = (t, q) => { const a = t * 1.571, rr = Math.sin(a) * R * (bell ? 0.80 + 0.20 * t : 1), y = (Math.cos(a) * 0.62 - 0.02 * t) * R * K - (bell ? 0.62 * R * 0.4 * t : 0); return o.clone().addScaledVector(ax, y).addScaledVector(a0, Math.cos(q) * rr).addScaledVector(b0, Math.sin(q) * rr); };
    g.L = 0.45; for (let i = 0, m = seg ? 16 : bell ? 5 : 9; i < m; i++) { const t = i ? 0.30 + 0.50 * ((i * 0.618) % 1) : 0.05, q = i * 2.4 + r(), p = pos(t, q), u = pos(t + 0.06, q).sub(p).normalize(), s = pos(t, q + 0.2).sub(p).normalize(), N = V().crossVectors(s, u).normalize(); if (N.dot(ax) < 0) N.negate(); const k = R * (0.09 + r() * 0.08) * (seg ? 0.72 : 1), c = g.v(...p.clone().addScaledVector(N, k * 0.42).toArray(), c2, h), j = g.P.length / 3; for (let e = 0; e < 7; e++) { const h2 = e / 7 * TAU, w = p.clone().addScaledVector(u, Math.cos(h2) * k).addScaledVector(s, Math.sin(h2) * k).addScaledVector(N, k * 0.06); g.v(w.x, w.y, w.z, mixc(c2, c1, 0.18), h); } for (let e = 0; e < 7; e++) g.I.push(c, j + e, j + (e + 1) % 7); }
    g.L = 0;
  }
  /** 버섯 한 무리: s 가장 큰 것의 키 */
  function shrooms(g, x, y, z, s = 0.3, n = 5, kind = 'red', seed = 1, bell = 0, spread = 1) {
    const r = rng(seed * 37 + 1); for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, d = i ? s * (0.45 + 0.55 * Math.sqrt(i / n)) * spread : 0, h = s * (i ? 0.35 + r() * 0.40 : 1); g.at(x + Math.cos(a) * d, y, z + Math.sin(a) * d, r() * 6, 1); shroom(g, h, h * (bell ? 0.30 : 0.46 + r() * 0.12), kind, seed * 13 + i, bell); }
  }
  // ---- 룬돌: 이끼 앉은 선돌, 앞면에 룬이 희미하게 빛난다 ----
  function menhir(seed, h = 1.4) {
    const G = new THREE.Group(), r = rng(seed * 91 + 7), q = new THREE.IcosahedronGeometry(1, 5), p = q.attributes.position, v = V(), w = h * (0.21 + r() * 0.05), d = w * 0.62, lean = (r() - 0.5) * 0.10, tilt = (r() - 0.5) * 0.35;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)), k = Math.pow(Math.pow(Math.abs(v.x), 7) + Math.pow(Math.abs(v.y), 7) + Math.pow(Math.abs(v.z), 7), -1 / 7); void m; v.multiplyScalar(k); const y = v.y, t = y * 0.5 + 0.5, n = Math.sin(v.x * 3.1 + y * 5.3 + seed) * 0.035 + Math.sin(v.z * 4.7 - y * 7.9 + seed * 2) * 0.025, s = (1.04 - 0.26 * t) * (1 + n); p.setXYZ(i, v.x * w * s + lean * h * t, (t + v.x * tilt * 0.12 * t + n * 0.4) * h - 0.05, v.z * d * s); }
    q.computeVertexNormals(); { const N = q.attributes.normal, M = new Map(), K = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const k = K(i), a = M.get(k) || M.set(k, V()).get(k); a.x += N.getX(i); a.y += N.getY(i); a.z += N.getZ(i); } for (let i = 0; i < p.count; i++) { const a = M.get(K(i)).clone().normalize(); N.setXYZ(i, a.x, a.y, a.z); } }
    G.add(mesh(q, W('rockv', 0xa8a094, 0.42, { moss: 1 }, 0.9))); const n = h > 1.2 ? 3 : 2; for (let i = 0; i < n; i++) { const t = 0.78 - i * 0.21, s = 1.04 - 0.26 * t, u = kit.runes(1, h * 0.17, (seed * 3 + i * 5) % 16, 0x58e8f0, 1.4); u.position.set(lean * h * t, t * h, d * s * 1.06 + 0.012); u.rotation.x = -0.26 * d / h; G.add(u); }
    return G;
  }
  /** 한 덩어리로 묶는다: f(붓) */
  const magic = (f) => { const g = new Glow(); f(g); const m = mesh(g.geo(), magicM()); m.userData.noAO = false; return m; };

  // ---- 잠든 거인 ---- 갱 입구가 입이다. 이마의 관은 금, 룬과 루멘석은 희미하게 빛난다
  function giant() {
    const G = new THREE.Group(), geo = geoOf('giant'); if (!geo) return G; const H = geo.userData.at, rock = mesh(geo, W('rockv', 0xbcb1a0, 0.24, { moss: 2, vertexColors: true }, 0.9)); G.add(rock); G.add(mesh(geoOf('crown'), gildM()));
    H.runes.forEach(([x, y, z, nx, ny, nz], i) => { const q = kit.runes(1, 0.30, (i * 5) % 16, 0x58e8f0, 1.3); q.position.set(x, y, z); q.lookAt(x + nx, y + ny, z + nz); G.add(q); });
    G.add(magic((g) => { const [x, y, z] = H.gem; g.at(x, y - 0.24, z - 0.02, 0.26, 1, 0.10, 0); prism(g, 0.52, 0.15, LUM.cyan, 4); g.at(x, y - 0.02, z - 0.02, 0.26, 1, Math.PI, 0); g.L = 0; }));
    return G;
  }
  // ---- 하늘: 떠 있는 섬·폭포·용 ---- 멀리 있어 그림자는 없고, 안개에 묻혀 옅어진다
  const THIN = `#ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, (1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)) * 0.46);\n#endif`;      // 하늘 높은 데는 안개가 옅다
  const skyM = () => once('sky', () => { const m = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 })); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THIN); }; m.customProgramCacheKey = () => 'skyisle'; return m; });
  const fallM = () => once('fall', () => {      // 물줄기: 세로 결이 흘러내리고 아래로 갈수록 안개로 흩어진다
    const m = track(new THREE.MeshBasicMaterial({ color: 0xdfeefc, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.onBeforeCompile = (sh) => { sh.uniforms.uTime = uTime; sh.uniforms.uNight = uNight; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vF; uniform float uTime; uniform float uNight;').replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.17, 0.20, 0.30), uNight); float fy = vF.y * 7.0 + uTime * 0.55, fs = sin(vF.x * 21.0 + sin(fy * 0.9) * 0.6) * 0.5 + 0.5, fr = sin(vF.x * 47.0 + sin(fy * 1.7) * 0.8 + fy) * 0.5 + 0.5; float fe = smoothstep(0.0, 0.22, vF.x) * smoothstep(1.0, 0.78, vF.x) * 1.0; diffuseColor.a = clamp((0.42 + 0.40 * fs + 0.25 * fr) * fe * (1.0 - smoothstep(0.35, 1.0, vF.y)) , 0.0, 1.0) * 0.92;'.replace('smoothstep(1.0, 0.78, vF.x)', '(1.0 - smoothstep(0.78, 1.0, vF.x))')); };
    m.customProgramCacheKey = () => 'fall'; return m;
  });
  const fall = (w, h, out = 0.6) => { const P = [], U = [], I = [], n = 12; for (let i = 0; i <= n; i++) { const t = i / n, y = -h * t * t, z = out * Math.sqrt(t), k = w * (0.5 + 0.35 * t); P.push(-k, y, z, k, y, z); U.push(0, t, 1, t); if (i) { const a = i * 2 - 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = new THREE.Mesh(g, fallM()); m.userData.noAO = true; return m; };
  /** 섬들: 마을 북쪽 하늘(첫 화면에서 보인다)과 동·서쪽. bob = 천천히 오르내린다 */
  function isles() {
    const G = new THREE.Group(); G.userData.live = true; const add = (n, x, y, z, s, ry, f) => { const geo = geoOf(n); if (!geo) return; const g = new THREE.Group(), m = new THREE.Mesh(geo, skyM()); m.userData.noAO = true; g.add(m); for (const [fx, fy, fz, fry, w, h] of f || []) { const q = fall(w, h); q.position.set(fx, fy, fz); q.rotation.y = fry; g.add(q); } g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = ry; g.userData.y0 = y; G.add(g); };
    add('isle0', 43, 41, -80, 1.6, 0.35, [[-5.4, 0.05, 4.6, -0.75, 1.5, 15]]); add('isle1', -17, 50, -99, 1.9, 1.2, [[2.2, 0.0, 2.4, 0.7, 0.6, 7]]); add('isle2', 66, 33, -52, 1.6, -0.6, [[1.0, 0.0, 3.9, 0.2, 0.8, 9]]); add('isle2', -46, 37, -62, 1.5, 0.5);
    add('isle0', -92, 46, 18, 1.7, 2.0, [[-5.4, 0.05, 4.6, -0.75, 1.5, 15]]); add('isle1', 104, 40, 2, 2.0, 0.4); add('isle2', 108, 47, 34, 1.9, 1.5, [[1.0, 0.0, 3.9, 0.2, 0.8, 9]]); add('isle0', -4, 52, 128, 1.6, 3.4, [[-5.4, 0.05, 4.6, -0.75, 1.5, 15]]); add('isle1', 52, 44, 112, 1.8, 2.6);
    return G;
  }
  const flapM = () => once('flap', () => {      // 날갯짓: 몸에서 먼 만큼 위아래로 젓고, 끝은 반 박자 늦게 따라온다
    const m = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })); m.userData.u = { uFlap: { value: 0 }, uAmp: { value: 1 } };
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, m.userData.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFlap; uniform float uAmp;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ax = abs(position.x), k = max(ax - 0.14, 0.0), a1 = sin(uFlap) * 0.62 * uAmp + 0.10, a2 = sin(uFlap - 1.0) * 0.55 * uAmp - 0.05, k2 = max(ax - 1.35, 0.0), k1 = k - k2, s = sign(position.x); transformed.x = s * (min(ax, 0.14) + k1 * cos(a1) + k2 * cos(a1 + a2)); transformed.y += k1 * sin(a1) + k2 * sin(a1 + a2) - sin(uFlap - 0.4) * 0.10 * uAmp; transformed.x += sin(uFlap * 0.5 + position.z * 1.1) * 0.10 * smoothstep(-0.5, -2.4, position.z) * step(ax, 0.3); }`.replace('smoothstep(-0.5, -2.4, position.z)', '(1.0 - smoothstep(-2.4, -0.5, position.z))')); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THIN); };
    m.customProgramCacheKey = () => 'flap'; return m;
  });
  /** 용: 섬 사이를 크게 돈다. 가끔 날개를 펴고 미끄러진다 */
  function dragon() { const geo = geoOf('dragon'), m = geo ? new THREE.Mesh(geo, flapM()) : new THREE.Group(); m.userData.live = true; m.userData.noAO = true; m.frustumCulled = false; return m; }
  const pathAt = (t, o) => { const a = t * 0.11, r = 25 + 6 * Math.sin(a * 0.7 + 1); return o.set(15 + Math.cos(a) * r * 1.2, 17.5 + Math.sin(a * 1.6) * 3 + Math.sin(a * 0.43) * 2, -16 + Math.sin(a) * r); }, pa = V(), pb = V(), pc = V();
  function fly(m, t) { if (!m || !m.isMesh) return; pathAt(t, pa); pathAt(t + 0.35, pb); pathAt(t + 0.9, pc); m.position.copy(pa); m.up.set(0, 1, 0); const bx = pc.x - pb.x, bz = pc.z - pb.z, cx = pb.x - pa.x, cz = pb.z - pa.z, turn = (bx * cz - bz * cx) / (Math.hypot(bx, bz) * Math.hypot(cx, cz) + 1e-6); m.lookAt(pb); m.rotateZ(clamp(-turn * 5, -0.7, 0.7)); m.scale.setScalar(1.35); const g = 0.5 + 0.5 * Math.sin(t * 0.23), u = m.material.userData.u, amp = clamp((g - 0.22) * 3); u.uAmp.value = amp; u.uFlap.value = t * 4.4; }
  return { uNight, uTime, isles, fall, dragon, fly, skyM, giant, menhir, lumens, shrooms, shroom, prism, magic, magicM, gildM, Glow, step(t, night) { uTime.value = t; uNight.value = night; } };
}
