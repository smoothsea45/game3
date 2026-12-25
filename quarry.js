// 의식주 — 채석장(그리기만): 결을 따라 층층이 떠낸 벼랑, 반듯이 떠낸 돌, 두 다리 기중기, 사다리
// 정점 빛깔의 넷째 값(a) = 곡괭이 자국의 세기 (scene.js triplanar가 띠마다 비스듬한 홈으로 그린다)
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOSTS, STONES } from './data.mjs';

const { smoothstep: st, lerp } = THREE.MathUtils;
const rnd = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
const H1 = 2.75, D1 = 1.25, H2 = 1.7, D2 = 4.2, FRONT = 42.62;

/** o = { mat: 정점 빛깔을 받는 바위 재질, n3: 잡음, mobile, beds: 채석 면 정거장, kit } */
export function createQuarry({ mat, n3, mobile, beds, kit }) {
  const C = new THREE.Color(), lin = (key) => { C.set(HOSTS[STONES[key].host].color); return [C.r * 1.28, C.g * 1.22, C.b * 1.08]; };      // 햇볕에 바랜 겉은 속살보다 밝고 따뜻하다
  // 돌마다 층 높이(rh)·갈라진 폭(cw)이 다르다: 석회암은 얇은 층리, 화강암·대리석은 두꺼운 덩어리
  const [L, G, M] = ['limestone', 'granite', 'marble'].map((k) => beds.find((b) => b.key === k));
  const SEG = [{ st: L, z0: -4, z1: (L.z + G.z) / 2 + 0.1, rh: 0.42, cw: 1.2, sd: 3 }, { st: G, z0: (L.z + G.z) / 2 - 0.1, z1: (G.z + M.z) / 2 + 0.1, rh: 0.8, cw: 1.3, sd: 17 }, { st: M, z0: (G.z + M.z) / 2 - 0.1, z1: 23.6, rh: 0.98, cw: 1.65, sd: 29 }];
  const parts = [];
  const push = (g, crease) => { const q = crease ? toCreasedNormals(g, crease) : g.index ? g.toNonIndexed() : g; parts.push(q); };

  // ---- 벼랑 한 구간 ---- 앞면(아래) → 턱 → 앞면(위) → 꼭대기로 이어지는 그물 한 장
  function cliff(s) {
    const d = mobile ? 0.21 : 0.115, base = lin(s.st.key), path = [];
    for (let y = -0.2; y < H1 - 0.01; y += d) path.push([y, 0, 0]); for (let b = 0; b < D1; b += d * 2) path.push([H1, b, 1]);
    for (let y = H1; y < H1 + H2 - 0.01; y += d * 1.3) path.push([y, D1, 2]); for (let b = 0; b <= D2; b += d * 4) path.push([H1 + H2, D1 + b, 3]);
    const nz = Math.round((s.z1 - s.z0) / d), P = [], K = [], I = [];
    const cell = (z, y, t) => {
      const v = y / s.rh + rnd(s.sd, t) * 0.6 + (n3(z * 0.22, s.sd, t) - 0.5) * 0.7, r = Math.floor(v), w = s.cw * (0.7 + rnd(r, s.sd, t) * 0.7), u = (z + rnd(r, s.sd + 1, t) * 7) / w, c = Math.floor(u);
      return [rnd(r * 7 + c * 1.7, s.sd + 2, t), Math.min(Math.min(u - c, 1 - u + c) * w, Math.min(v - r, 1 - v + r) * s.rh), rnd(c, r, s.sd + 5)];
    };
    // 윗줄은 군데군데 덩어리째 떠냈다 (들쭉날쭉한 턱)
    const crest = (z, t) => { const u = z / (s.cw * 1.35) + rnd(s.sd, t + 3) * 5, c = Math.floor(u); return -Math.floor(rnd(c, s.sd + 7, t) * 2.99) * s.rh * (s.rh > 0.6 ? 0.42 : 0.8) + (n3(z * 0.8, t, s.sd) - 0.5) * 0.16; };
    for (let i = 0; i <= nz; i++) {
      const z = lerp(s.z0, s.z1, i / nz), low = n3(z * 0.31, 2, 5), c1 = H1 + crest(z, 0), c2 = c1 + H2 + crest(z, 1) * 0.8, bed = 1 - st(Math.abs(z - s.st.z), 1.32, 1.56);
      for (const [y0, back, k] of path) {
        const t = k >> 1, h1 = lerp(c1, H1 + 0.05, bed), y = k === 0 ? (y0 < 0 ? y0 : (y0 / H1) * h1) : k === 1 ? h1 : k === 2 ? h1 + ((y0 - H1) / H2) * (c2 - h1) : c2;
        const [p, e, q] = cell(z, y - (k & 1 ? 0.12 : 0), t), gap = 1 - st(e, 0.015, 0.075), rough = (n3(z * 5, y * 6, back * 4 + s.sd) - 0.5) * 0.07;
        const flat = k === 0 ? bed * (1 - st(y, H1 - 0.35, H1 - 0.05)) : 0;   // 채석 면: 반듯하다
        let x = 43.32 - low * 0.42 - p * 0.36 + gap * 0.10 + rough + back + (k === 0 ? y * 0.05 : 0); x = Math.max(FRONT + 0.1, x);
        x = lerp(x, FRONT + rough * 0.25 + (z > s.st.z + 0.72 && y > 1.25 && y < 2.0 ? 0.32 : 0), flat);
        P.push(x, y - (k & 1 ? p * 0.07 - rough : 0), z + (k & 1 ? 0 : (n3(z * 3, y * 3, s.sd + 9) - 0.5) * 0.05));
        // 빛깔: 덩어리마다 조금씩, 틈은 어둡게, 빗물 자국, 턱에는 흙과 이끼
        const wet = st(n3(z * 2.6, y * 0.3, 7 + s.sd), 0.52, 0.86) * (1 - flat * 0.7), li = (0.84 + q * 0.30) * (1 - gap * 0.42 * (1 - flat)) * (1 - wet * 0.34) * (y < 0.35 && !back ? 0.82 + y * 0.5 : 1), soil = k & 1 ? 0.55 + n3(z * 1.7, back * 1.7, 3) * 0.4 : st(n3(z * 1.3, y * 1.1, 21), 0.66, 0.9) * 0.22 * (1 - flat);
        K.push(lerp(base[0] * li, 0.100, soil), lerp(base[1] * li, 0.105, soil), lerp(base[2] * li, 0.052, soil), k & 1 ? 0 : Math.max(flat, q > 0.55 ? 0.6 * (1 - gap) : 0));
      }
    }
    const n = path.length; for (let i = 0; i < nz; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I); push(g, 0.62);
  }

  // ---- 떠낸 돌 한 덩어리 ---- 모서리는 이가 빠지고 면에는 곡괭이 자국
  function ashlar(key, sx, sy, sz, x, y, z, ry = 0, seed = 1, rz = 0) {
    const g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4), p = g.attributes.position, S = [sx, sy, sz], b = 0.035 + Math.min(...S) * 0.05, base = lin(key), li = 0.92 + rnd(seed, 4) * 0.3, K = [], v = [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      const o = [p.getX(i), p.getY(i), p.getZ(i)]; let out = 0;
      for (let k = 0; k < 3; k++) { const q = Math.round(o[k] * 4), h = S[k] / 2; v[k] = q === 0 ? 0 : Math.sign(q) * (Math.abs(q) === 2 ? h : h - b); if (Math.abs(q) === 2) out++; }
      const chip = out > 1 ? b * (0.35 + rnd(o[0] * 9 + seed, o[1] * 9, o[2] * 9) * 0.75) * (out - 1) * 0.6 : 0;
      for (let k = 0; k < 3; k++) if (Math.abs(o[k]) > 0.49) v[k] -= Math.sign(o[k]) * chip; else v[k] += (rnd(o[0] * 5 + seed, o[1] * 5 + k, o[2] * 5) - 0.5) * b * 0.5;
      p.setXYZ(i, ...v); const c = li * (out > 1 ? 1.12 : 1); K.push(base[0] * c, base[1] * c, base[2] * c, out > 1 ? 0 : 0.9);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(K, 4)); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(1, 1, 1))); push(g, 0.5);
  }
  // 부스러기: 발밑에 흩어진 모난 돌 조각
  function chips(n) {
    const P = [], K = [], q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    for (let i = 0; i < n; i++) {
      const s = SEG[i % 3], near = rnd(i, 1) < 0.78, z = near ? s.st.z + (rnd(i, 2) + rnd(i, 12) - 1) * 2.4 : lerp(1.4, 18.6, rnd(i, 3)), x = near ? 42.55 - rnd(i, 4) ** 2.2 * 2.6 : 35 + rnd(i, 5) * 7, R = 0.010 + rnd(i, 6) ** 4 * 0.062, a = rnd(i, 7) * 6.28, base = lin(s.st.key), li = 0.72 + rnd(i, 8) * 0.4;
      const V = []; for (let k = 0; k < 8; k++) V.push(q.set((k & 1 ? 1 : -1) * (0.55 + rnd(i, k, 1) * 0.75), (k & 2 ? 1 : -1) * (0.40 + rnd(i, k, 2) * 0.35), (k & 4 ? 1 : -1) * (0.45 + rnd(i, k, 3) * 0.6)).multiplyScalar(R).applyAxisAngle(up, a).toArray());
      for (const f of F) for (const k of [f[0], f[2], f[1], f[0], f[3], f[2]]) { P.push(V[k][0] + x, V[k][1] + R * 0.42, V[k][2] + z); K.push(base[0] * li, base[1] * li, base[2] * li, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 4)); g.computeVertexNormals(); parts.push(g);
  }

  function stones() {
    for (const s of SEG) {
      const k = s.st.key, z = s.st.z, e = s.sd;
      // 면 앞에 떠 놓은 돌과 덜 떠낸 계단
      ashlar(k, 0.52, 0.36, 0.46, 42.32, 0.18, z - 1.55, 0.12, e); ashlar(k, 0.46, 0.34, 0.52, 42.34, 0.17, z - 2.12, -0.2, e + 1); ashlar(k, 0.44, 0.32, 0.44, 42.36, 0.52, z - 1.78, 0.35, e + 2);
      ashlar(k, 0.70, 0.62, 0.86, 42.72, 0.31, z + 1.92, 0, e + 3); ashlar(k, 0.44, 0.30, 0.62, 42.10, 0.15, z + 1.72, 0.5, e + 4); ashlar(k, 0.36, 0.26, 0.40, 41.55, 0.13, z + 2.05, 1.1, e + 5, 0.04);
    }
    for (let i = 0; i < 9; i++) { const a = rnd(i, 31), k = SEG[i % 3].st.key; ashlar(k, 0.34 + a * 0.2, 0.26 + a * 0.12, 0.34 + rnd(i, 32) * 0.3, 35.3 + (i % 3) * 0.62 + a * 0.1, 0.15 + a * 0.05 + (i > 5 ? 0.33 : 0), 6.2 + Math.floor((i % 6) / 3) * 0.56 + (i > 5 ? 0.28 : 0), (a - 0.5) * 0.25, 50 + i); }
  }

  /** 벼랑·돌·부스러기를 그물 하나로 */
  function build() {
    SEG.forEach(cliff); stones(); chips(mobile ? 160 : 460);
    let n = 0; for (const g of parts) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 4); let a = 0;
    for (const g of parts) { P.set(g.attributes.position.array, a * 3); N.set(g.attributes.normal.array, a * 3); K.set(g.attributes.color.array, a * 4); a += g.attributes.position.count; g.dispose(); }
    parts.length = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }

  /** 두 다리 기중기(shear legs): 다리 둘을 모아 세우고 도르래로 돌을 든다. 뒤는 밧줄로 벼랑에 맨다 */
  function crane(x, z, wood, iron, rope) {
    const g = new THREE.Group(), v = (a, b, c) => new THREE.Vector3(a, b, c), T = v(-0.42, 3.05, 0), pole = (a, b, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, a.distanceTo(b), 9), wood); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize()); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    for (const s of [-1, 1]) { pole(v(0.1, -0.05, s * 0.72), T.clone().add(v(-0.05, 0.14, -s * 0.07)), 0.062); kit.strut(g, T, v(1.9, 2.95, s * 1.5), 0.014, 0.014, rope); }
    const at = (y, s) => { const k = (y + 0.05) / 3.24; return v(lerp(0.1, -0.47, k), y, lerp(s * 0.72, -s * 0.07, k)); };
    pole(at(0.62, -1.12), at(0.62, 1.12), 0.05).userData.drum = 1; pole(at(1.7, -1.1), at(1.7, 1.1), 0.032); for (const s of [-1, 1]) { const c = at(0.62, s * 1.0); kit.strut(g, c.clone().add(v(-0.2, -0.16, s * 0.05)), c.clone().add(v(0.2, 0.16, s * 0.05)), 0.03, 0.03, wood); }
    { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 12), rope); d.rotation.x = Math.PI / 2; d.position.copy(at(0.62, 0)); d.position.z = 0; g.add(d); }
    { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 14), wood); w.rotation.x = Math.PI / 2; w.position.copy(T).add(v(-0.06, -0.16, 0)); w.castShadow = true; g.add(w); kit.strut(g, T, T.clone().add(v(-0.06, -0.28, 0)), 0.02, 0.075, iron); }
    const h = v(T.x - 0.15, 0.93, 0); kit.strut(g, v(T.x - 0.15, 2.88, 0), h, 0.013, 0.013, rope); kit.strut(g, v(T.x + 0.03, 2.9, 0), at(0.68, 0), 0.013, 0.013, rope); for (const a of [-1, 1]) for (const b of [-1, 1]) kit.strut(g, h, v(h.x + a * 0.25, 0.60, b * 0.2), 0.011, 0.011, rope);
    g.position.set(x, 0, z); ashlar('granite', 0.5, 0.34, 0.4, x + h.x, 0.43, z, 0, 91);
    return g;
  }
  /** 사다리: a(발) → b(위) */
  function ladder(a, b, wood) {
    const g = new THREE.Group(), d = b.clone().sub(a), n = Math.round(d.length() / 0.2), side = new THREE.Vector3(d.z, 0, -d.x).normalize().multiplyScalar(0.15);
    for (const s of [-1, 1]) kit.strut(g, a.clone().addScaledVector(side, s), b.clone().addScaledVector(side, s), 0.045, 0.035, wood); for (let i = 1; i < n; i++) { const p = a.clone().addScaledVector(d, i / n); kit.strut(g, p.clone().addScaledVector(side, -1.1), p.clone().addScaledVector(side, 1.1), 0.026, 0.026, wood); } return g;
  }
  return { build, crane, ladder, ashlar };
}
