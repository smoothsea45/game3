// 의식주 — 손에 잡히는 것들의 모양(그리기만): 깨진 돌·원석 덩이·보석 결정·곡괭이·장갑 낀 손
// 채굴 화면(digface)과 아이템 그림(tools/icons.html)이 같은 모양·재질을 쓴다
import * as THREE from 'three';
import { ORES } from './data.mjs';
import { rng } from './world.mjs';

// ---- 광석 질감 (tools/ore_tex.py가 구운 것): 쓰는 광석만 그때 불러온다 ----
const loader = new THREE.TextureLoader(), oreCache = new Map();
export function oreTex(type, aniso = 4) {
  if (oreCache.has(type)) return oreCache.get(type);
  const get = (f, srgb) => {
    const t = loader.load(`assets/tex/ore_${f}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const r = { map: get(type, true), nor: get(type + '_n', false) };
  oreCache.set(type, r);
  return r;
}

// ---- 물체에 붙은 삼면 투영: 돌거나 떨어져도 질감이 미끄러지지 않는다 ----
// set = {diff, nor, arm}. ore가 있으면 꼭짓점 aOre(0 바위 ~ 1 광석)만큼 광석 질감으로 바뀐다
export function objTri(mat, set, scale = 1, { ns = 1, ore = null, oreScale = 3, sat = 1, gain = 1 } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { oM: { value: set.diff }, oN: { value: set.nor }, oR: { value: set.arm }, oS: { value: scale }, oNS: { value: ns }, oSat: { value: sat }, oGain: { value: gain } });
    if (ore) Object.assign(sh.uniforms, { oreA: { value: ore.map }, oreT: { value: new THREE.Color(ore.tint || 0) }, oreK: { value: ore.tint ? 1 : 0 }, oreN: { value: ore.nor }, oreS: { value: oreScale } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vOP; varying vec3 vON; varying mat3 vOT; ${ore ? 'attribute float aOre; varying float vOre;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 oMM = modelMatrix;
        #ifdef USE_INSTANCING
          oMM = modelMatrix * instanceMatrix;
        #endif
        vOP = position * vec3(length(oMM[0].xyz), length(oMM[1].xyz), length(oMM[2].xyz)); vON = normal; vOT = normalMatrix; ${ore ? 'vOre = aOre;' : ''}`);
    const tri = (t, s) => `(texture2D(${t}, vOP.zy * ${s}) * ow.x + texture2D(${t}, vOP.xz * ${s}) * ow.y + texture2D(${t}, vOP.xy * ${s}) * ow.z)`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vOP; varying vec3 vON; varying mat3 vOT; uniform sampler2D oM, oN, oR; uniform float oS, oNS, oSat, oGain;
        ${ore ? 'varying float vOre; uniform sampler2D oreA, oreN; uniform float oreS; uniform vec3 oreT; uniform float oreK;' : ''}`)
      .replace('#include <map_fragment>', `
        vec3 ow = pow(abs(normalize(vON)), vec3(4.0)); ow /= dot(ow, vec3(1.0));
        vec3 oC = ${tri('oM', 'oS')}.rgb; float oL = dot(oC, vec3(0.3, 0.59, 0.11)); vec3 oAr = ${tri('oR', 'oS')}.rgb;
        oC = mix(vec3(oL), oC, oSat) * oGain * mix(1.0, oAr.r, 0.7);
        vec3 oNz = texture2D(oN, vOP.xy * oS).xyz * 2.0 - 1.0, oNx = texture2D(oN, vOP.zy * oS).xyz * 2.0 - 1.0, oNy = texture2D(oN, vOP.xz * oS).xyz * 2.0 - 1.0;
        vec3 oD = (vec3(oNz.xy, 0.0) * ow.z + vec3(0.0, oNx.y, oNx.x) * ow.x + vec3(oNy.x, 0.0, oNy.y) * ow.y) * oNS;
        float oMet = 0.0;
        ${ore ? `
        vec3 eA = ${tri('oreA', 'oreS')}.rgb, eN = ${tri('oreN', 'oreS')}.rgb;
        vec3 eNz = texture2D(oreN, vOP.xy * oreS).xyz * 2.0 - 1.0, eNx = texture2D(oreN, vOP.zy * oreS).xyz * 2.0 - 1.0, eNy = texture2D(oreN, vOP.xz * oreS).xyz * 2.0 - 1.0;
        float oK = smoothstep(0.42, 0.58, vOre + (oL - 0.4) * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb * oC, eA * 0.8, oK);
        oD = mix(oD, vec3(eNz.xy, 0.0) * ow.z + vec3(0.0, eNx.y, eNx.x) * ow.x + vec3(eNy.x, 0.0, eNy.y) * ow.y, oK);
        oMet = eN.b * oK;
        // 광석이 몰린 자리: 금속이 뭉쳐 드러난다
        float oRi = oreK * smoothstep(0.74, 0.80, vOre + (dot(eA, vec3(0.3, 0.59, 0.11)) - 0.5) * 0.35 + (oL - 0.4) * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, oreT * (0.55 + 0.7 * dot(eA, vec3(0.3, 0.59, 0.11))), oRi);
        oMet = max(oMet, oRi);` : 'diffuseColor.rgb *= oC;'}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * oAr.g, 0.34, oMet);')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(metalness, ${ore && !ore.gem ? '0.75' : '0.05'}, oMet);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vOT * oD);');
  };
  mat.customProgramCacheKey = () => `objtri${ore ? (ore.gem ? 'G' : 'M') : ''}`;
  return mat;
}

// ---- 깨진 돌: 둥근 덩이를 여러 평면으로 잘라 낸 모난 모양 ----
export function brokenGeo(seed, { detail = 3, cuts = 9, sx = 1, sy = 0.8, sz = 0.85, rough = 0.05, min = 0.55 } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, r = rng(seed), pl = [];
  for (let i = 0; i < cuts; i++) {
    const u = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - u * u);
    pl.push([q * Math.cos(a), u, q * Math.sin(a), min + r() * 0.35]);
  }
  const ph = [r() * 9, r() * 9, r() * 9];
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const n = 1 + rough * (Math.sin(x * 7 + ph[0]) * Math.sin(y * 8 + ph[1]) + 0.6 * Math.sin(z * 13 + ph[2]) * Math.sin(x * 11 + ph[1]));
    x *= n; y *= n; z *= n;
    for (const [a, b, c, d] of pl) { const t = x * a + y * b + z * c - d; if (t > 0) { x -= a * t * 0.96; y -= b * t * 0.96; z -= c * t * 0.96; } }
    P.setXYZ(i, x * sx, y * sy, z * sz);
  }
  creaseNormals(g, 0.72);
  g.userData.keep = true;
  return g;
}
// 모서리는 날카롭게, 완만한 곳은 부드럽게 (면끼리 각이 작으면 법선을 고르게)
export function creaseNormals(g, cos = 0.7) {
  const P = g.attributes.position, n = P.count, N = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), F = [], at = new Map();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    b.sub(a); c.sub(a); const f = b.clone().cross(c); const ar = f.length() || 1e-9; F.push([f.x / ar, f.y / ar, f.z / ar, ar]);
    for (let k = 0; k < 3; k++) { const q = i + k, key = `${P.getX(q).toFixed(4)},${P.getY(q).toFixed(4)},${P.getZ(q).toFixed(4)}`; if (!at.has(key)) at.set(key, []); at.get(key).push(q); }
  }
  for (const l of at.values()) for (const q of l) {
    const f = F[(q / 3) | 0]; let x = 0, y = 0, z = 0;
    for (const w of l) { const h = F[(w / 3) | 0]; if (h[0] * f[0] + h[1] * f[1] + h[2] * f[2] > cos) { x += h[0] * h[3]; y += h[1] * h[3]; z += h[2] * h[3]; } }
    const L = Math.hypot(x, y, z) || 1; N[q * 3] = x / L; N[q * 3 + 1] = y / L; N[q * 3 + 2] = z / L;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
}

// ---- 보석 결정 ----
export const GEM = {
  crystal:  { c: 0xdfe8ec, e: 0x9ab0bc, ei: 0.10, len: 1.5, tip: 0.9 },
  emerald:  { c: 0x0f8a4c, e: 0x0a6a3a, ei: 0.38, len: 1.5, tip: 0 },
  ruby:     { c: 0xb8102c, e: 0x90061c, ei: 0.40, len: 0.75, tip: 0.25 },
  sapphire: { c: 0x1a48c4, e: 0x0c2c9a, ei: 0.40, len: 1.15, tip: 0.75 },
  diamond:  { c: 0xeaf4fa, e: 0xa8c4d4, ei: 0.16, len: 1, tip: 0 },
};
const gemMats = new Map();
export function gemMat(type) {
  if (!gemMats.has(type)) {
    const G = GEM[type];
    gemMats.set(type, new THREE.MeshPhysicalMaterial({ color: G.c, emissive: G.e, emissiveIntensity: G.ei, roughness: 0.07, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, ior: 1.9, specularIntensity: 1, flatShading: true, vertexColors: true, envMapIntensity: 1.5 }));
  }
  return gemMats.get(type);
}
export function gemGeo(type, r = 1, len = 1) {
  if (type === 'diamond') return facetTone(new THREE.OctahedronGeometry(r * 1.15, 0));
  const G = GEM[type], L = r * 2.4 * G.len * len, tip = r * G.tip * 1.4, P = [], ring = (y, k) => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + 0.2, w = r * k * (i % 2 ? 1 : 0.86); return [Math.cos(a) * w, y, Math.sin(a) * w]; });
  const R = [ring(-L / 2, 0.92), ring(L / 2 - tip, 1), ring(L / 2, G.tip ? 0.05 + 0.3 * (1 - G.tip) : 0.94)];
  for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const a = R[k][i], b = R[k][(i + 1) % 6], c = R[k + 1][(i + 1) % 6], d = R[k + 1][i]; P.push(...a, ...d, ...b, ...b, ...d, ...c); }
  for (const [q, s] of [[R[0], 1], [R[2], -1]]) for (let i = 1; i < 5; i++) P.push(...q[0], ...(s > 0 ? q[i] : q[i + 1]), ...(s > 0 ? q[i + 1] : q[i]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  return facetTone(g);
}
// 결정면마다 밝기가 다르고 밑동은 어둡다(속이 비치는 느낌)
function facetTone(g) {
  const P = g.attributes.position, C = new Float32Array(P.count * 3); g.computeBoundingBox();
  const y0 = g.boundingBox.min.y, h = g.boundingBox.max.y - y0 || 1, q = rng(P.count * 7 + 5);
  let k = 1;
  for (let i = 0; i < P.count; i++) { if (i % 6 === 0) k = 0.55 + q() * 0.95; C.fill(k * (0.55 + 0.6 * (P.getY(i) - y0) / h), i * 3, i * 3 + 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return g;
}

// ---- 원석 덩이 ---- 순도 p만큼 광석이 드러나고 나머지는 모암. 보석은 모암에 박힌 결정
const lumpMats = new Map();
// k: 질감 배율(실제 크기가 아닌 큰 모형으로 그릴 때 작게)
export function lumpMat(T, type, hostColor = 0x9c9088, tk = 1) {
  const k = `${type}:${hostColor}:${tk}`;
  if (!lumpMats.has(k)) {
    const gem = !!ORES[type].glow;
    lumpMats.set(k, objTri(new THREE.MeshStandardMaterial({ color: new THREE.Color(hostColor).multiplyScalar(0.8), roughness: 1, envMapIntensity: 1 }), T.rock, 3.2 * tk, { ns: 1.3, ore: Object.assign({ gem, tint: { copper: 0xd07a3c, gold: 0xf0b030 }[type] }, oreTex(type)), oreScale: (gem ? 4 : 6) * tk, sat: 0.25, gain: 1.45 }));
  }
  return lumpMats.get(k);
}
export function makeLumpModel(T, type, { r = 1, p = 0.8, seed = 1, host = 0x9c9088, detail = 4, tk = 1 } = {}) {
  const g = new THREE.Group(), o = ORES[type], q = rng(seed * 131 + 17), gem = !!o.glow;
  const geo = brokenGeo(seed * 7 + 3, { detail, cuts: 11, sx: 1.12, sy: 0.88, sz: 0.88, rough: gem ? 0.05 : 0.09, min: 0.58 });
  geo.scale(r, r, r);
  const P = geo.attributes.position, a = new Float32Array(P.count), ph = [q() * 9, q() * 9, q() * 9];
  // 광석 자리: 굵은 얼룩이 순도만큼 덮는다
  const want = gem ? (type === 'crystal' ? 0.75 : 0.35) : 0.25 + p * 0.7, val = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) / r, y = P.getY(i) / r, z = P.getZ(i) / r; val[i] = Math.sin(x * 2.3 + ph[0] + z) + Math.sin(y * 2.9 + ph[1] - x) + Math.sin(z * 2.6 + ph[2] + y) + 0.4 * Math.sin(x * 7 + y * 6 + ph[1]); }
  const cut = Float32Array.from(val).sort()[Math.min(P.count - 1, Math.floor(P.count * (1 - want)))];
  for (let i = 0; i < P.count; i++) a[i] = Math.max(0, Math.min(1, 0.5 + (val[i] - cut) * 0.9));
  geo.setAttribute('aOre', new THREE.BufferAttribute(a, 1));
  geo.userData.keep = false;
  const body = new THREE.Mesh(geo, lumpMat(T, type, host, tk)); body.castShadow = body.receiveShadow = true; g.add(body);
  if (gem) {
    const n = type === 'crystal' ? 6 : type === 'diamond' ? 2 : 3, up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const s = r * (type === 'crystal' ? 0.17 + q() * 0.16 : 0.24 + q() * 0.14) * (i ? 0.8 : 1.25), m = new THREE.Mesh(gemGeo(type, s, 0.8 + q() * 0.6), gemMat(type));
      d.set((q() - 0.5) * 1.5, (q() - 0.35) * 1.3, 0.75 + q() * 0.5).normalize();
      if (!i) d.set(-0.15, 0.3, 1).normalize();
      m.position.copy(d).multiplyScalar(r * 0.74);
      d.x += (q() - 0.5) * 0.9; d.y += (q() - 0.2) * 0.9;
      m.quaternion.setFromUnitVectors(up, d.normalize()); m.castShadow = true; g.add(m);
    }
  }
  return g;
}

// ---- 벼린 쇠: 가운데 굵고 끝으로 가늘어지는 휜 머리 ----
// pts(t) → {y, z, w(반폭 x), h(반두께)}  t: 0~1
function sweep(pts, segs = 26) {
  const P = [], U = [], q = [[1, 0.55], [0.55, 1], [-0.55, 1], [-1, 0.55], [-1, -0.55], [-0.55, -1], [0.55, -1], [1, -0.55]], rings = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = pts(t), b = pts(Math.min(1, t + 0.01)), c = pts(Math.max(0, t - 0.01)), ty = b.y - c.y, tz = b.z - c.z, l = Math.hypot(ty, tz) || 1, ny = -tz / l, nz = ty / l;
    rings.push(q.map(([u, v]) => [u * a.w, a.y + ny * v * a.h, a.z + nz * v * a.h]));
  }
  const tri = (a, b, c, ua, ub, uc) => { P.push(...a, ...b, ...c); U.push(...ua, ...ub, ...uc); };
  for (let i = 0; i < segs; i++) for (let k = 0; k < 8; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % 8], c = rings[i + 1][(k + 1) % 8], d = rings[i + 1][k], u = i / segs * 3, v = (i + 1) / segs * 3;
    tri(a, d, b, [u, k / 8], [v, k / 8], [u, (k + 1) / 8]); tri(b, d, c, [u, (k + 1) / 8], [v, k / 8], [v, (k + 1) / 8]);
  }
  for (const [R, s] of [[rings[0], 1], [rings[segs], -1]]) for (let k = 1; k < 7; k++) tri(R[0], s > 0 ? R[k] : R[k + 1], s > 0 ? R[k + 1] : R[k], [0, 0], [0.1, 0], [0, 0.1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  creaseNormals(g, 0.86);
  return g;
}
// 곡괭이 단계마다 쇠 빛깔: 녹슨 낡은 쇠·다시 벼린 쇠·철·강철 날·강철
export const PICK_LOOK = [
  { c: 0x6e6660, r: 0.62, m: 0.75 }, { c: 0x7c7873, r: 0.5, m: 0.82 }, { c: 0x8f959b, r: 0.4, m: 0.88 }, { c: 0x8a9098, r: 0.36, m: 0.9 }, { c: 0xa2abb4, r: 0.3, m: 0.92 },
];
export function makePickModel(T, level = 1, { L = 0.8 } = {}) {
  const g = new THREE.Group(), K = PICK_LOOK[Math.max(0, Math.min(4, level - 1))];
  const steel = new THREE.MeshStandardMaterial({ color: K.c, metalness: K.m, roughness: K.r, normalMap: T.metal.nor, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 1.3 });
  const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(K.c).lerp(new THREE.Color(0xffffff), 0.45), metalness: 0.95, roughness: 0.2, envMapIntensity: 1.6 });
  const wood = objTri(new THREE.MeshStandardMaterial({ color: level > 3 ? 0x8a6a50 : 0xb09070, roughness: 0.85 }), T.cutwood || T.planks, 5, { ns: 0.6 });
  const leather = objTri(new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 }), T.leather, 6, { gain: 1.6 });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // 자루: 끝이 살짝 굵고 손 자리가 잘록한 타원
  const pr = [[0.0, -0.05], [0.021, -0.05], [0.026, -0.035], [0.022, 0.0], [0.0175, 0.12], [0.0175, 0.45], [0.021, L - 0.1], [0.024, L + 0.035], [0.0, L + 0.035]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(pr, 14), wood).scale.set(0.82, 1, 1.12);
  for (let i = 0; i < 9; i++) { const t = add(new THREE.TorusGeometry(0.0195, 0.0052, 6, 14), leather, 0, 0.02 + i * 0.0098, 0); t.rotation.x = Math.PI / 2 + 0.12; t.scale.set(0.86, 1.14, 1); }
  // 머리: 앞(-z)은 뾰족, 뒤(+z)는 넓적한 끌날
  const y0 = L - 0.012, arc = (z) => y0 - 0.75 * z * z;
  add(sweep((t) => { const z = -0.36 * t, k = Math.pow(1 - t, 0.8); return { z, y: arc(z), w: 0.0035 + 0.021 * k, h: 0.0035 + 0.024 * k }; }), steel);
  add(sweep((t) => { const z = -0.30 - 0.0615 * t, k = Math.pow(1 - (0.833 + 0.167 * t), 0.8); return { z, y: arc(z), w: 0.0038 + 0.0212 * k, h: 0.0038 + 0.0242 * k }; }, 6), edge);
  add(sweep((t) => { const z = 0.27 * t, k = 1 - t; return { z, y: arc(z), w: 0.022 + 0.016 * t, h: 0.0035 + 0.0225 * k }; }), steel);
  add(sweep((t) => { const z = 0.24 + 0.032 * t; return { z, y: arc(z), w: 0.0367 + 0.0017 * t, h: 0.0065 - 0.004 * t }; }, 4), edge);
  // 눈(자루 끼우는 자리)
  add(new THREE.CylinderGeometry(0.036, 0.039, 0.085, 8), steel, 0, y0 - 0.004, 0).scale.set(0.9, 1, 1.15);
  add(new THREE.BoxGeometry(0.012, 0.012, 0.045), edge, 0, L + 0.036, 0);
  if (level >= 4) for (const s of [-1, 1]) { const b = add(new THREE.TorusGeometry(0.037, 0.0045, 6, 18), new THREE.MeshStandardMaterial({ color: level === 4 ? 0x4a4c50 : 0x5a7088, metalness: 0.4, roughness: 0.4 }), 0, y0 - 0.004 + s * 0.036, 0); b.rotation.x = Math.PI / 2; b.scale.set(0.92, 1.16, 1); }
  g.userData.tip = new THREE.Vector3(0, arc(-0.3615), -0.3615);
  g.userData.steel = steel;
  return g;
}

// ---- 장갑 낀 손과 소매 ---- 자루(+y)를 감아쥔 오른손. 손등이 +x, 손목 자리는 userData.wrist
export function makeGlove(T, { mirror = false } = {}) {
  const g = new THREE.Group();
  const lea = objTri(new THREE.MeshStandardMaterial({ color: 0x8a6648, roughness: 0.92 }), T.leather, 5, { ns: 1.2, gain: 1.7 });
  const s = mirror ? -1 : 1, add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  // 손바닥·손등
  const palm = add(new THREE.SphereGeometry(1, 16, 12), lea, s * 0.034, 0.0, 0.012); palm.scale.set(0.024, 0.047, 0.036);
  // 네 손가락: 자루를 감은 고리 토막
  for (let i = 0; i < 4; i++) {
    const y = 0.033 - i * 0.0215, R = 0.0285 - (i === 3 ? 0.002 : 0), w = 0.0112 - (i === 3 ? 0.0014 : 0);
    const f = add(new THREE.TorusGeometry(R, w, 8, 16, Math.PI * 1.25), lea, 0, y, 0);
    f.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI * 0.86 : -Math.PI * 0.11); f.scale.z = 1.0;
    const a = s > 0 ? Math.PI * 0.86 : -Math.PI * 0.11 + Math.PI * 1.25;
    add(new THREE.SphereGeometry(w, 8, 6), lea, Math.cos(a) * R, y, Math.sin(a) * R);
  }
  const th = add(new THREE.CapsuleGeometry(0.0122, 0.036, 4, 8), lea, s * 0.006, 0.042, 0.032); th.rotation.set(0.35, 0, s * 1.15);
  g.userData.wrist = new THREE.Vector3(s * 0.036, -0.004, 0.026);
  return g;
}
// 팔뚝: 손목(원점)에서 +y로 뻗는 장갑 목·소매
export function makeArm(T, { len = 1.5 } = {}) {
  const g = new THREE.Group();
  const lea = objTri(new THREE.MeshStandardMaterial({ color: 0x8a6648, roughness: 0.92 }), T.leather, 5, { ns: 1.2, gain: 1.7 });
  const cloth = objTri(new THREE.MeshStandardMaterial({ color: 0x6a5a48, roughness: 1 }), T.fabric, 4, { ns: 1.4, sat: 0, gain: 2.2 });
  const lathe = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 18), mat); m.castShadow = true; g.add(m); };
  lathe([[0, -0.026], [0.018, -0.022], [0.028, -0.008], [0.029, 0.02], [0.032, 0.045], [0.040, 0.075], [0.047, 0.108], [0.049, 0.112], [0.047, 0.118], [0.040, 0.112]], lea);
  // 소매 주름
  const P = [[0.038, 0.096]]; for (let k = 0; k <= 44; k++) { const t = k / 44; P.push([0.041 + t * 0.03 + 0.0032 * Math.sin(k * 2.1) * (1 - t * 0.6), 0.10 + t * (len - 0.1)]); }
  lathe(P, cloth);
  return g;
}
