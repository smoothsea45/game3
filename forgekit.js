// forgekit.js — 벼리기 근접 화면의 물건 (그리기만): 벼린 쇠 재질·모루·망치·집게·통나무 받침·숯불·둘레 살림
// 모형은 치수(미터)로 빚는다. 모루는 현실의 뿔 달린 모루(얼굴판·구멍·턱·뿔·네 발)를 본떴다
import * as THREE from 'three';
import { objTri } from './orekit.js';
import { bake, foldShadow } from './merge.js';

/** 물체 자리 잡음 (셰이더): hh 낱값, nn 고운 잡음 */
export const NOISE = `
float hh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float nn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(hh(i), hh(i + e.yxx), f.x), mix(hh(i + e.xyx), hh(i + e.yyx), f.x), f.y), mix(mix(hh(i + e.xxy), hh(i + e.yxy), f.x), mix(hh(i + e.xyy), hh(i + e.yyy), f.x), f.y), f.z); }`;
const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, V = (x, y, z) => new THREE.Vector3(x, y, z);
const objPos = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;'); };

/** 벼린 쇠: 산화막·녹·망치 자국. scratch = 닳은 겉의 가는 흠 */
export function steelMat({ color = 0x55514d, metal = 0.8, rough = 0.52, rust = 0.35, dent = 30, dk = 0.5, scratch = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough }), U = { uRust: { value: rust }, uDent: { value: dent }, uDk: { value: dk }, uScr: { value: scratch } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); objPos(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; uniform float uRust, uDent, uDk, uScr; float gRu, gS2;${NOISE}`)
      .replace('#include <color_fragment>', `float s1 = nn(vO * 17.0), s3 = nn(vO * 270.0); gS2 = nn(vO * 73.0 + 5.0);
        gRu = smoothstep(0.46, 0.86, s1 * 0.55 + gS2 * 0.45 + (uRust - 0.35) * 0.6) * step(0.001, uRust);
        diffuseColor.rgb *= 0.70 + 0.42 * gS2 + 0.24 * s3; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.078, 0.042) * (0.55 + 0.9 * s3), gRu * 0.72);`)
      .replace('#include <roughnessmap_fragment>', `float scr = uScr * (smoothstep(0.62, 0.95, nn(vec3(vO.x * 31.0 + vO.z * 420.0, 3.0, vO.z * 1100.0 - vO.x * 260.0))) + 0.7 * smoothstep(0.66, 0.95, nn(vec3(vO.x * 900.0 + vO.z * 700.0, 9.0, vO.z * 40.0 - vO.x * 30.0))));
        float roughnessFactor = mix(clamp(roughness * (0.74 + 0.5 * gS2) + scr * 0.16, 0.12, 1.0), 0.93, gRu);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.06, gRu);')
      .replace('#include <normal_fragment_maps>', `{ vec2 e = vec2(0.34, 0.0); vec3 q = vO * uDent; float c = nn(q); vec3 g = vec3(nn(q + e.xyy) - c, nn(q + e.yxy) - c, nn(q + e.yyx) - c) * uDk;
        q = vO * 210.0; c = nn(q); g += vec3(nn(q + e.xyy) - c, nn(q + e.yxy) - c, nn(q + e.yyx) - c) * (0.10 + 0.35 * gRu); normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'forged'; return m;
}

/** 나이테: 통나무를 가로로 켠 면 (가운데가 원점) */
function endGrain(color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
  m.onBeforeCompile = (sh) => {
    objPos(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; float gH;${NOISE}`)
      .replace('#include <color_fragment>', `vec2 c = vO.xz - vec2(0.018, -0.012); float r = length(c), a = atan(c.y, c.x), w = nn(vO * 9.0) * 0.022 + nn(vO * 34.0) * 0.005;
        float yr = 0.5 + 0.5 * sin((r + w) * 610.0), rg = smoothstep(0.35, 1.0, yr), fine = nn(vec3(a * 90.0, r * 60.0, 1.0));
        float ck = smoothstep(0.80, 0.86, nn(vec3(a * 3.1 + 4.0, 0.0, 2.0) ) * 0.55 + nn(vec3(a * 11.0, r * 5.0, 7.0)) * 0.45) * smoothstep(0.03, 0.10, r);
        float burn = smoothstep(0.62, 0.78, nn(vO * 26.0 + 9.0)) * 0.55 + smoothstep(0.55, 0.9, nn(vO * 7.0)) * 0.35;
        gH = rg * 0.5 + fine * 0.3 - ck * 2.2; diffuseColor.rgb *= (1.02 - 0.40 * rg) * (0.80 + 0.34 * fine) * (1.0 - 0.80 * ck); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.034, 0.028), burn);`)
      .replace('#include <normal_fragment_maps>', '{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(gH) * r1 + dFdy(gH) * r2) * 0.0011); }');
  };
  m.customProgramCacheKey = () => 'endgrain'; return m;
}

/** 고리(점 N개)들을 이어 붙인 겉. 끝은 막는다 */
function loft(R, ends = [true, true]) {
  const N = R[0].length, P = [], I = []; for (const r of R) for (const p of r) P.push(p.x, p.y, p.z);
  for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < N; k++) { const a = i * N + k, b = i * N + (k + 1) % N; I.push(a, b, a + N, b, b + N, a + N); }
  [[0, 1], [R.length - 1, 0]].forEach(([i, rev], e) => { if (!ends[e]) return; const c = P.length / 3, q = R[i].reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / N), o = P.length / 3 + 1; P.push(q.x, q.y, q.z); for (const p of R[i]) P.push(p.x, p.y, p.z); for (let k = 0; k < N; k++) { const a = o + k, b = o + (k + 1) % N; rev ? I.push(c, b, a) : I.push(c, a, b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** 모 죽인 네모 고리. pull = 옆구리가 안으로 팬 만큼 (모루의 네 발) */
function rect(x0, x1, z, y, pull = 0, N = 60) {
  const cx = (x0 + x1) / 2, hx = (x1 - x0) / 2, Q = []; for (let i = 0; i <= 480; i++) { const a = (i / 480) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let X = hx * Math.sign(c) * Math.abs(c) ** 0.22, Z = z * Math.sign(s) * Math.abs(s) ** 0.22; const px = pull * Math.exp(-((Z / (z * 0.52)) ** 2)), pz = pull * Math.exp(-((X / (hx * 0.5)) ** 2)); X -= Math.sign(X) * px; Z -= Math.sign(Z) * pz; Q.push(V(cx + X, y, Z)); }
  const L = [0]; for (let i = 1; i < Q.length; i++) L.push(L[i - 1] + Q[i].distanceTo(Q[i - 1])); const out = []; let j = 0; for (let i = 0; i < N; i++) { const t = (i / N) * L[L.length - 1]; while (L[j + 1] < t) j++; out.push(Q[j].clone().lerp(Q[j + 1], (t - L[j]) / (L[j + 1] - L[j] || 1))); } return out;
}
const bevel = (shape, depth, b, seg = 3) => { const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 10 }); g.translate(0, 0, b); return g; };
const box2 = (w, h, r = 0.004) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
const hang = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };

/** 모루 (얼굴 = y 0, 뿔은 −x) */
export function makeAnvil() {
  const G = new THREE.Group(), body = steelMat({ color: 0x716b65, metal: 0.62, rough: 0.58, rust: 0.30, dent: 24, dk: 0.45 }), bright = steelMat({ color: 0xaaa69f, metal: 0.88, rough: 0.38, rust: 0, dent: 40, dk: 0.09, scratch: 0.7 });
  // 몸통: 윗머리 → 잘록한 허리 → 네 발
  const S = [[-0.010, -0.300, 0.345, 0.087, 0], [-0.060, -0.300, 0.342, 0.087, 0], [-0.082, -0.262, 0.290, 0.084, 0], [-0.104, -0.170, 0.178, 0.076, 0.002], [-0.130, -0.118, 0.122, 0.064, 0.004], [-0.160, -0.106, 0.108, 0.058, 0.004], [-0.186, -0.128, 0.130, 0.066, 0.006], [-0.210, -0.176, 0.178, 0.084, 0.012], [-0.232, -0.220, 0.222, 0.103, 0.020], [-0.244, -0.232, 0.234, 0.109, 0.024], [-0.264, -0.234, 0.236, 0.111, 0.025]], R = [];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < 4; k++) { const q = (n) => cr(S[Math.max(0, i - 1)][n], S[i][n], S[i + 1][n], S[Math.min(S.length - 1, i + 2)][n], k / 4); R.push(rect(q(1), q(2), q(3), q(0), Math.max(0, q(4)))); }
  { const e = S[S.length - 1]; R.push(rect(e[1], e[2], e[3], e[0], e[4])); } hang(G, loft(R), body);
  // 얼굴판: 모 죽인 판, 네모 구멍과 둥근 구멍
  { const s = box2(0.656, 0.184, 0.007), h = new THREE.Path(), c = 0.0105, x = 0.262; h.moveTo(x - c, -c); h.lineTo(x - c, c); h.lineTo(x + c, c); h.lineTo(x + c, -c); h.closePath(); const p = new THREE.Path(); p.absarc(0.303, 0.045, 0.0062, 0, 6.283, true); s.holes.push(h, p);
    const g = bevel(s, 0.017, 0.0026); g.rotateX(Math.PI / 2); hang(G, g, bright, 0.018, 0, 0); hang(G, new THREE.PlaneGeometry(0.1, 0.12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050403 }), 0.298, -0.0125, 0.02); }
  // 턱(끊는 자리)과 뿔
  { const g = bevel(box2(0.052, 0.166, 0.006), 0.045, 0.003); g.rotateX(Math.PI / 2); hang(G, g, steelMat({ color: 0x8f8a83, metal: 0.88, rough: 0.42, rust: 0.12, dent: 36, dk: 0.25, scratch: 0.6 }), -0.334, -0.018, 0); }
  { const H = []; for (let i = 0; i <= 26; i++) { const u = i / 26, e = u > 0.94 ? Math.sqrt(Math.max(0, 1 - ((u - 0.94) / 0.06) ** 2)) : 1, w = (0.074 * (1 - u ** 1.75) + 0.0105) * e, h = (0.080 * (1 - u ** 1.45) + 0.017) * e, top = -0.020 + 0.016 * u * u - (1 - e) * 0.006, c = top - 0.40 * h, r = []; for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI * 2, s = Math.sin(a); r.push(V(-0.350 - 0.275 * u, c + (s > 0 ? 0.40 : 0.60) * h * s, w * Math.cos(a))); } H.push(r); }
    hang(G, loft(H), steelMat({ color: 0x86817a, metal: 0.88, rough: 0.40, rust: 0.16, dent: 30, dk: 0.30, scratch: 0.4 })); }
  return G;
}

/** 통나무 받침: 껍질·나이테·쇠테 */
export function makeStump(barkM) {
  const G = new THREE.Group(), rad = (a, y) => (0.292 + (-0.262 - y) * 0.13) * (1 + 0.022 * Math.sin(a * 3 + 1) + 0.013 * Math.sin(a * 7 + 2) + 0.008 * Math.sin(a * 13)), N = 72, ring = (y, k = 1, o = 0) => Array.from({ length: N }, (_, i) => { const a = -(i / N) * Math.PI * 2, r = rad(a, y) * k + o; return V(Math.cos(a) * r, y, Math.sin(a) * r); });
  hang(G, loft([ring(-0.64), ring(-0.55), ring(-0.45), ring(-0.35), ring(-0.285), ring(-0.276, 1, -0.004)], [false, false]), barkM); hang(G, loft([ring(-0.277, 1, -0.003), ring(-0.268, 1, -0.010), ring(-0.2645, 1, -0.022)], [false, true]), endGrain(0xb98d5e));
  const fe = steelMat({ color: 0x4c4844, rough: 0.6, rust: 0.5, dent: 40, dk: 0.4 }); for (const y of [-0.315, -0.52]) hang(G, loft([ring(y - 0.019, 1, 0.001), ring(y - 0.017, 1, 0.0055), ring(y + 0.017, 1, 0.0055), ring(y + 0.019, 1, 0.001)], [false, false]), fe);
  // 모루 발을 무는 꺾쇠
  for (const [x, z, r] of [[-0.20, 0.118, 0.3], [0.20, 0.118, -0.3], [-0.20, -0.118, -0.3], [0.20, -0.118, 0.3]]) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -0.02, 0.034), V(0, 0.012, 0.030), V(0, 0.022, 0.012), V(0, 0.020, -0.020)]), 12, 0.0062, 7), m = hang(G, g, fe, x, -0.262, z); m.rotation.y = (z < 0 ? Math.PI : 0) + r; }
  return G;
}

/** 망치: 머리 바닥(치는 면) 가운데가 원점, 위로 뾰족한 쐐기 머리. 자루는 앞 오른쪽 */
export function makeForgeHammer(T, yaw = 0.86) {
  const G = new THREE.Group(), H = new THREE.Group(), fe = steelMat({ color: 0x7a756e, metal: 0.72, rough: 0.46, rust: 0.18, dent: 44, dk: 0.32 }), br = steelMat({ color: 0xb4b0a8, metal: 0.92, rough: 0.34, rust: 0, dent: 60, dk: 0.12, scratch: 0.8 }); G.add(H); H.rotation.y = yaw;
  const s = new THREE.Shape(); s.moveTo(-0.0225, 0.010); s.lineTo(0.0225, 0.010); s.lineTo(0.0245, 0.030); s.quadraticCurveTo(0.0195, 0.040, 0.0205, 0.050); s.lineTo(0.0225, 0.058); s.lineTo(0.0225, 0.086); s.quadraticCurveTo(0.018, 0.106, 0.0052, 0.136); s.quadraticCurveTo(0, 0.141, -0.0052, 0.136); s.quadraticCurveTo(-0.018, 0.106, -0.0225, 0.086); s.lineTo(-0.0225, 0.058); s.lineTo(-0.0205, 0.050); s.quadraticCurveTo(-0.0195, 0.040, -0.0245, 0.030); s.closePath();
  const g = bevel(s, 0.054, 0.0055, 4); g.translate(0, 0, -0.027); g.rotateY(Math.PI / 2); hang(H, g, fe);
  { const f = bevel(box2(0.050, 0.050, 0.007), 0.012, 0.003, 4); f.rotateX(Math.PI / 2); hang(H, f, br, 0, 0.012, 0); }
  const wood = objTri(new THREE.MeshStandardMaterial({ color: 0xc09464, roughness: 0.62 }), T.cutwood, 5, { ns: 0.45 }), P = [[0.001, -0.031], [0.0122, -0.030], [0.0126, 0.03], [0.0118, 0.06], [0.0135, 0.14], [0.0162, 0.27], [0.0158, 0.35], [0.0140, 0.41], [0.0152, 0.440], [0.011, 0.452], [0.001, 0.455]], h = new THREE.LatheGeometry(new THREE.SplineCurve(P.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(48).map((p) => new THREE.Vector2(Math.max(0.0005, p.x), p.y)), 18); h.rotateX(Math.PI / 2); h.scale(0.74, 1, 1); hang(H, h, wood, 0, 0.072, 0);
  hang(H, new THREE.BoxGeometry(0.0026, 0.018, 0.004), br, 0, 0.072, -0.0325); return G;
}

/** 집게: 입이 원점(쇠 왼쪽 끝), 자루는 −x로 */
export function makeTongs() {
  const G = new THREE.Group(), fe = steelMat({ color: 0x4f4b47, rough: 0.56, rust: 0.38, dent: 38, dk: 0.4 });
  for (const s of [-1, 1]) {
    const cv = new THREE.CatmullRomCurve3([[0.004, 0.0165 * s, 0], [-0.022, 0.021 * s, 0.003 * s], [-0.052, 0.012 * s, 0.006 * s], [-0.082, 0.0 * s, 0.007 * s], [-0.16, -0.006 * s, 0.016 + 0.013 * s], [-0.36, -0.004 * s, 0.072 + 0.034 * s], [-0.68, 0.016, 0.205 + 0.052 * s]].map((p) => V(...p))), g = new THREE.TubeGeometry(cv, 46, 0.0068, 9); hang(G, g, fe);
    const j = bevel(box2(0.058, 0.026, 0.005), 0.0075, 0.0018, 2); j.rotateX(Math.PI / 2); hang(G, j, fe, 0.026, s > 0 ? 0.0265 : -0.019, 0);
  }
  const q = hang(G, new THREE.CylinderGeometry(0.0095, 0.0105, 0.034, 14), fe, -0.082, 0, 0.007); q.rotation.x = Math.PI / 2; return G;
}

/** 숯: 갈라진 틈으로 불빛이 새고, 달아오른 겉에는 재가 앉는다. 빛깔·세기는 instanceColor */
export function coalMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying float vUp, vSd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position; vSd = fract(instanceMatrix[3].x * 91.7 + instanceMatrix[3].z * 57.3) * 40.0; vUp = normalize(mat3(instanceMatrix) * normal).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; varying float vUp, vSd;${NOISE}`)
      .replace('#include <color_fragment>', `vec3 hot = vColor, q = vO + vSd; float hv = max(hot.r, max(hot.g, hot.b)), a = nn(q * 2.3), b = nn(q * 7.0), c = nn(q * 19.0);
        float cr = pow(max(0.0, 1.0 - abs(nn(q * 2.1 + 3.0) * 2.0 - 1.0)), 7.0) + 0.7 * pow(max(0.0, 1.0 - abs(nn(q * 5.3) * 2.0 - 1.0)), 8.0), ash = smoothstep(0.42, 0.72, a * 0.5 + b * 0.35 + c * 0.25) * smoothstep(0.06, 0.40, hv) * smoothstep(-0.3, 0.6, vUp);
        diffuseColor.rgb = mix(vec3(0.030, 0.026, 0.025) * (0.55 + 0.9 * b), vec3(0.40, 0.37, 0.35) * (0.7 + 0.5 * c), ash * 0.55);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.50 + 0.45 * b, 1.0, ash);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.30; material.specularF90 *= 0.30;')      // 하늘빛을 다 되비치면 숯이 자갈처럼 희끄무레하다
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += hot * (0.16 + 0.62 * a * a + 1.55 * cr) * mix(1.45, 0.42, smoothstep(-0.35, 0.95, vUp)) * (1.0 - 0.45 * ash);');
  };
  m.customProgramCacheKey = () => 'forgecoal'; return m;
}
/** 숯 밑 불자리: 틈으로 보이는 가장 뜨거운 데 */
export function emberBed(w, d) {
  const U = { uF: { value: 0.5 }, uT: { value: 0 } }, m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uF, uT;${NOISE}\nvoid main() { float d = length(vU * vec2(0.92, 0.95)), n = nn(vec3(vU * vec2(9.0, 5.5), uT * 0.5)) * 0.6 + nn(vec3(vU * vec2(21.0, 13.0), uT * 1.1 + 4.0)) * 0.4, h = clamp((uF - 0.22) * 1.25 * (1.12 - d * 0.95) + (n - 0.5) * 0.42, 0.0, 1.2);
      vec3 c = mix(vec3(0.0), vec3(0.75, 0.055, 0.008), smoothstep(0.04, 0.34, h)); c = mix(c, vec3(1.0, 0.30, 0.03), smoothstep(0.28, 0.66, h)); c = mix(c, vec3(1.0, 0.70, 0.26), smoothstep(0.60, 1.0, h)); gl_FragColor = vec4(c * (0.35 + 1.5 * h), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); q.userData.u = U; return q;
}

/** 손으로 다듬은 돌 한 덩이 (모서리가 닳은 네모) */
function ashlar(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 7, 4, 5), p = g.attributes.position, v = V(0, 0, 0), k = [r() * 9, r() * 9, r() * 9], e = 0.020;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const c = V(THREE.MathUtils.clamp(v.x, -w / 2 + e, w / 2 - e), THREE.MathUtils.clamp(v.y, -h / 2 + e, h / 2 - e), THREE.MathUtils.clamp(v.z, -d / 2 + e, d / 2 - e)), o = v.clone().sub(c); if (o.lengthSq() > 1e-10) v.copy(c).add(o.normalize().multiplyScalar(e)); const n = Math.sin(v.x * 41 + k[0]) * Math.sin(v.z * 37 + k[1]) * 0.0045 + Math.sin(v.x * 97 + v.y * 60 + k[2]) * 0.0018; v.y += n; v.x += n * 0.6; v.z += Math.sin(v.y * 50 + v.x * 33 + k[1]) * 0.003; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
/** 숯가마: 막돌을 두르고 흙과 떼를 두껍게 덮은 움. 앞(+z)에 돌로 짠 아궁이, 꼭대기 뒤로 연기 구멍 (userData.mouth = 아궁이 안 그림, vent = 연기 나는 자리) */
export function makeKiln({ W, stoneM }) {
  const G = new THREE.Group(), r = rng(58), N = 96, P = [[1.10, 0.0], [1.055, 0.07], [1.015, 0.17], [0.955, 0.31], [0.862, 0.455], [0.735, 0.585], [0.580, 0.690], [0.415, 0.760], [0.270, 0.803], [0.180, 0.832], [0.135, 0.836], [0.108, 0.812], [0.100, 0.740], [0.096, 0.560]], S = new THREE.SplineCurve(P.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(78), pos = [], col = [], I = [];
  const n1 = (x, y, z, f) => Math.sin(x * 3.1 * f + z * 2.3 * f + 1.1) * 0.4 + Math.sin(y * 5.3 * f - x * 2.7 * f + 2.2) * 0.3 + Math.sin(z * 6.1 * f + y * 3.7 * f + 0.4) * 0.3, ss = THREE.MathUtils.smoothstep;
  S.forEach((p, i) => { const up = p.y / 0.84, inn = i > 64; for (let k = 0; k <= N; k++) {
    const a = (k / N) * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), x0 = sx * p.x, z0 = cz * p.x, front = Math.exp(-((Math.atan2(sx, cz) / 0.36) ** 2)), w = inn ? 0 : n1(x0, p.y, z0, 1) * 0.034 + n1(x0, p.y, z0, 2.9) * 0.016 + n1(x0, p.y, z0, 7.3) * 0.0075 + n1(z0, p.y, x0, 15.1) * 0.0035, R = p.x + w * (0.5 + 0.5 * Math.min(1, p.x * 3));
    pos.push(sx * R, Math.max(0, p.y + (inn ? 0 : w * 0.6 * up)), cz * R - 0.20 * up * up);
    // 흙빛: 아래쪽은 떼가 살아 푸릇하고, 아궁이 위와 연기 구멍 둘레는 그을었다
    const t = n1(x0, p.y, z0, 4.1), turf = ss(0.62 - up + t * 0.42 + n1(z0, p.y, x0, 9.7) * 0.22, 0.0, 0.34) * (1 - front * 0.9), soot = Math.min(0.94, (1 - ss(p.x, 0.10, 0.46)) * 0.92 + front * Math.exp(-(((p.y - 0.52) / 0.20) ** 2)) * 0.80 + (inn ? 1 : 0)), g = 0.86 + 0.20 * t + 0.10 * n1(x0, p.y, z0, 11) - 0.26 * (1 - ss(p.y, 0, 0.13));
    const e = [2.05 * g, 2.65 * g, 3.9 * g], f = [1.35, 2.35, 1.7]; for (let q = 0; q < 3; q++) { let v = e[q] * (1 - turf * 0.86) + f[q] * g * turf * 0.86; v = v * (1 - soot) + [0.42, 0.46, 0.60][q] * soot; col.push(Math.max(0.05, v)); } } });
  for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + 1, c = a + N + 1; I.push(a, b, c, b, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(I); g.computeVertexNormals(); hang(G, g, W('mud', 0xa88c6c, 0.62, { vertexColors: true }, 1.5));
  // 밑동에 두른 막돌: 굵기와 높이가 제각각, 군데군데 두 단
  for (let i = 0; i < 27; i++) { const a = 0.40 + (i / 26) * (Math.PI * 2 - 0.80), w = 0.17 + r() * 0.10, h = 0.11 + r() * 0.10, s = hang(G, ashlar(w, h, 0.13 + r() * 0.07, r), stoneM, Math.sin(a) * 1.075, h * 0.34, Math.cos(a) * 1.075); s.rotation.set((r() - 0.5) * 0.3, a + (r() - 0.5) * 0.35, (r() - 0.5) * 0.24); if (r() < 0.34) { const u = hang(G, ashlar(0.13 + r() * 0.06, 0.08 + r() * 0.04, 0.10, r), stoneM, Math.sin(a + 0.1) * 1.03, h * 0.72 + 0.045, Math.cos(a + 0.1) * 1.03); u.rotation.set(-0.25, a + (r() - 0.5) * 0.6, (r() - 0.5) * 0.3); } }
  // 연기 구멍에 두른 돌
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.2, s = hang(G, ashlar(0.115 + r() * 0.03, 0.055 + r() * 0.03, 0.085, r), stoneM, Math.sin(a) * 0.158, 0.842, Math.cos(a) * 0.158 - 0.20); s.rotation.set((r() - 0.5) * 0.2 + 0.1, a, (r() - 0.5) * 0.25); }
  // 아궁이: 기둥돌 두 단 + 이맛돌, 양옆으로 흙을 막는 날개돌
  for (const s of [-1, 1]) { for (const [y, h, w, d] of [[0.095, 0.19, 0.155, 0.34], [0.268, 0.155, 0.140, 0.32]]) hang(G, ashlar(w, h - 0.008, d, r), stoneM, s * (0.255 + (r() - 0.5) * 0.02), y, 1.035).rotation.y = (r() - 0.5) * 0.08; const u = hang(G, ashlar(0.26, 0.20, 0.13, r), stoneM, s * 0.445, 0.085, 1.075); u.rotation.set(-0.08, s * 0.42, s * -0.05); const u2 = hang(G, ashlar(0.19, 0.12, 0.12, r), stoneM, s * 0.405, 0.235, 1.03); u2.rotation.set(-0.12, s * 0.36, s * 0.07); }
  { const s = hang(G, ashlar(0.70, 0.135, 0.33, r), stoneM, 0.01, 0.412, 1.02); s.rotation.z = 0.018; const t = hang(G, ashlar(0.34, 0.085, 0.22, r), stoneM, -0.05, 0.515, 0.94); t.rotation.set(-0.16, 0.05, -0.03); }
  hang(G, ashlar(0.46, 0.05, 0.22, r), stoneM, 0, 0.012, 1.14);
  { const s = new THREE.Shape(); s.moveTo(-0.20, 0); s.lineTo(0.20, 0); s.lineTo(0.20, 0.36); s.lineTo(-0.20, 0.36); s.closePath(); G.userData.mouth = new THREE.ShapeGeometry(s); }
  // 불을 지핀 뒤 아궁이를 막는 돌과 진흙: 밑에 바람구멍만 남긴다
  { const Q = G.userData.seal = new THREE.Group(); for (const [x, y, w, h] of [[-0.115, 0.135, 0.17, 0.10], [0.06, 0.130, 0.16, 0.095], [0.170, 0.140, 0.06, 0.12], [-0.06, 0.232, 0.21, 0.095], [0.115, 0.236, 0.14, 0.10], [-0.125, 0.318, 0.14, 0.07], [0.045, 0.322, 0.19, 0.075], [-0.165, 0.045, 0.07, 0.09], [0.02, 0.040, 0.075, 0.08], [0.172, 0.040, 0.05, 0.08]]) { const q = hang(Q, ashlar(w, h, 0.09, r), stoneM, x, y, 1.135 + r() * 0.012); q.rotation.set((r() - 0.5) * 0.12, (r() - 0.5) * 0.2, (r() - 0.5) * 0.12); } const d = hang(Q, ashlar(0.40, 0.27, 0.05, r), W('clay', 0x7a5c40, 1.6), 0, 0.225, 1.125); d.rotation.x = -0.03; }
  G.userData.vent = V(0, 0.84, -0.20); return G;
}
/** 화덕 테두리: 다듬은 돌을 둘러쌓는다 (안쪽 0.78 × 0.48) */
export function makeHearth(stoneM, darkM) {
  const G = new THREE.Group(), r = rng(77), row = (n, len, x0, z, dz, d) => { let a = x0; for (let i = 0; i < n; i++) { const w = (len / n) * (i % 2 ? 0.92 : 1.08), y = (r() - 0.5) * 0.014; for (const [yy, hh] of [[-0.085, 0.215], [-0.300, 0.205], [-0.505, 0.205]]) hang(G, ashlar(w - 0.006, hh - 0.006, d, r), stoneM, a + w / 2 + (r() - 0.5) * 0.006, yy + (yy > -0.1 ? y : 0), z + (r() - 0.5) * dz); a += w; } };
  row(5, 1.10, -0.55, -0.335, 0.012, 0.17); row(5, 1.10, -0.55, 0.315, 0.010, 0.15); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const yy of [-0.085, -0.300, -0.505]) hang(G, ashlar(0.15, 0.206, 0.172, r), stoneM, s * (0.472 + (r() - 0.5) * 0.006), yy + (yy > -0.1 ? (r() - 0.5) * 0.012 : 0), -0.182 + i * 0.176);
  hang(G, new THREE.BoxGeometry(0.9, 0.44, 0.6), darkM, 0, -0.355, 0); return G;
}

/** 둘레 살림: 벽 밑 연장 걸상·숯 궤짝·쇠막대 단 */
export function makeClutter({ T, W, coalGeo, cM }) {
  const G = new THREE.Group(), wood = W('planks', 0x8a6a48, 1.5), beam = W('cutwood', 0x7a5c40, 1.2), fe = steelMat({ color: 0x56524d, rough: 0.55, rust: 0.45, dent: 34, dk: 0.4 }), r = rng(19), y0 = -0.62;
  // 걸상과 그 위 연장
  for (let i = 0; i < 3; i++) { const g = bevel(box2(0.86, 0.105, 0.006), 0.035, 0.004, 2); g.rotateX(Math.PI / 2); hang(G, g, wood, 0.02, y0 + 0.36 + (i % 2) * 0.002, -1.30 + i * 0.109); } for (const x of [-0.34, 0.38]) for (const z of [-1.31, -1.08]) { const m = hang(G, new THREE.CylinderGeometry(0.022, 0.027, 0.36, 9), beam, x, y0 + 0.17, z); m.rotation.z = x > 0 ? 0.10 : -0.10; }
  { const h = makeForgeHammer(T, 0); h.scale.setScalar(0.9); h.rotation.set(0, 0.5, Math.PI / 2); h.position.set(0.30, y0 + 0.386, -1.22); G.add(h); const t = makeTongs(); t.rotation.set(Math.PI / 2, 0, 0.12); t.position.set(0.16, y0 + 0.372, -1.13); G.add(t); }
  for (let i = 0; i < 2; i++) { const c = []; for (let k = 0; k <= 16; k++) { const a = -0.62 + (Math.PI + 1.24) * k / 16; c.push(V(Math.cos(a) * 0.052 * (0.86 - 0.12 * Math.max(0, -Math.sin(a))), 0, Math.sin(a) * 0.058)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 30, 0.0095, 7); g.scale(1, 0.55, 1); const m = hang(G, g, fe, 0.04 + i * 0.09, y0 + 0.368 + i * 0.004, -1.27 + i * 0.03); m.rotation.y = 0.6 + i * 1.7; }
  // 숯 궤짝
  { const x = 0.92, z = -1.12, w = 0.52, d = 0.40, h = 0.26; for (const [a, b, X, Z] of [[w, 0.028, 0, d / 2], [w, 0.028, 0, -d / 2], [0.028, d, w / 2, 0], [0.028, d, -w / 2, 0]]) for (let k = 0; k < 2; k++) hang(G, new THREE.BoxGeometry(a, h / 2 - 0.006, b), wood, x + X, y0 + h * (0.27 + 0.5 * k), z + Z); const n = 90, im = new THREE.InstancedMesh(coalGeo, cM, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const u = (r() - 0.5) * (w - 0.06), v = (r() - 0.5) * (d - 0.06); o.position.set(x + u, y0 + h - 0.03 + 0.05 * (1 - (2 * u / w) ** 2) * (1 - (2 * v / d) ** 2) + r() * 0.012, z + v); o.rotation.set(r() * 6, r() * 6, 0); o.scale.setScalar(0.022 + r() * 0.022); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color(0, 0, 0)); } im.receiveShadow = true; G.add(im); }
  // 벽에 기대 둔 쇠막대
  for (let i = 0; i < 5; i++) { const m = hang(G, new THREE.BoxGeometry(0.018, 0.95 - i * 0.07, 0.018), fe, -0.62 - i * 0.030, y0 + 0.45 - i * 0.03, -1.36); m.rotation.set(-0.20 - r() * 0.03, r(), (r() - 0.5) * 0.10); }
  // 기둥
  for (const x of [-0.86, 1.62]) hang(G, new THREE.BoxGeometry(0.17, 2.6, 0.17), beam, x, 0.66, -1.42);
  G.traverse((o) => { if (o.isMesh) o.castShadow = false; }); return G;
}

// ---- 대장간 마당(걸어 다니며 보는 것) ----
/** 손풀무: 배 모양 널 두 장 사이 주름 가죽, 쇠 부리(+x), 두 손으로 누르는 가로 손잡이(grip). set(k) 1 = 활짝, 0 = 다 눌림. tilt = 부리 쪽으로 숙인 각, h = 원점의 높이(그만큼 다리를 세운다) */
export function makeBellows({ W, tilt = 0, h = 0 }) {
  const G = new THREE.Group(), wood = W('planks', 0x9a7450, 1.6), hide = W('leather', 0x6e4c32, 2.2), fe = steelMat({ color: 0x57524d, rough: 0.6, rust: 0.45, dent: 30, dk: 0.4 }), HX = 0.34, A = 0.62;
  const out = (k = 1, n = 44) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a); return [c * 0.36 * (0.97 + 0.03 * k), Math.sin(a) * (0.050 + 0.165 * Math.pow((1 - c) / 2, 0.62)) * k]; });
  const board = () => { const s = new THREE.Shape(out(1.06).map(([x, z]) => new THREE.Vector2(x, z))), g = bevel(s, 0.030, 0.005, 2); g.rotateX(Math.PI / 2); g.translate(0, 0.015, 0); return g; };
  hang(G, board(), wood, 0, 0.13, 0); if (!tilt) for (const x of [-0.22, 0.12]) hang(G, bevel(box2(0.07, 0.115, 0.01), 0.40, 0.006, 2), W('cutwood', 0x8a6a48, 1.4), x, 0.0575, -0.20);
  else {      // 받침 다리: 벌어진 두 틀과 그 사이 가로대. 서서 누를 만한 높이가 된다
    const L = new THREE.Group(), c = Math.cos(tilt), n = Math.sin(tilt), wd = W('cutwood', 0x94714c, 1.4), bar = (p, q, w, d = w) => { const v = q.clone().sub(p), l = v.length(), m = hang(L, bevel(box2(w, d, 0.006), l, 0.005, 2), wd, p.x, p.y, p.z); m.quaternion.setFromUnitVectors(V(0, 0, 1), v.multiplyScalar(1 / l)); }; L.position.set(h * n, -h * c, 0); L.rotation.z = tilt; G.add(L);
    const T = [-0.25, 0.17].map((x) => ({ x: x * c + 0.112 * n, y: h - x * n + 0.112 * c, d: x < 0 ? -0.075 : 0.045 })), at = (t, k, e) => V(t.x + t.d * k, t.y * (1 - k), e * (0.115 + 0.095 * k));
    for (const t of T) { bar(V(t.x, t.y - 0.022, -0.175), V(t.x, t.y - 0.022, 0.175), 0.050, 0.044); for (const e of [-1, 1]) bar(at(t, 0.04, e), at(t, 1.0, e), 0.042); bar(at(t, 0.64, -1.12), at(t, 0.64, 1.12), 0.028); }
    for (const e of [-1, 1]) bar(at(T[0], 0.70, e), at(T[1], 0.42, e), 0.026);
  }
  // 주름: 부리 쪽 돌쩌귀에서 부챗살로 벌어진다
  // 골은 깊고 어둡게: 마디마다 꺾인 면을 따로 두고(꺾임이 뭉개지지 않게) 골의 정점 빛깔을 낮춘다
  const F = 12, ring = (i) => out(1.0).map(([x, z]) => { const l = Math.hypot(x, z * 1.6) || 1, q = (i % 2 ? 0.034 : 0) * Math.min(1, (HX - x) / 0.25); return V(x - (x / l) * q, (HX - Math.min(x, HX)) * A * (i / F), z - (z * 1.6 / l) * q); }), P = [], C = [];
  for (let i = 0; i < F; i++) { const a = ring(i), b = ring(i + 1), n = a.length, ca = i % 2 ? 0.34 : 1, cb = i % 2 ? 1 : 0.34; for (let k = 0; k < n; k++) { const l = (k + 1) % n; for (const [p, c] of [[a[k], ca], [a[l], ca], [b[k], cb], [a[l], ca], [b[l], cb], [b[k], cb]]) { P.push(p.x, p.y, p.z); C.push(c, c * 0.97, c * 0.94); } } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); lg.computeVertexNormals();
  { const N = lg.attributes.normal, n = 44; for (let i = 0; i < F; i++) for (let k = 0; k < n; k++) { const o = (i * n + k) * 6, q = (i * n + (k + 1) % n) * 6, m = V(0, 0, 0); for (const [u, v] of [[1, 0], [3, 0], [4, 2]]) { m.fromBufferAttribute(N, o + u).add(V(0, 0, 0).fromBufferAttribute(N, q + v)).normalize(); N.setXYZ(o + u, m.x, m.y, m.z); N.setXYZ(q + v, m.x, m.y, m.z); if (u === 4) N.setXYZ(q + 5, m.x, m.y, m.z); } } }      // 둘레로는 매끈하게, 위아래 꺾임은 그대로
  const bag = hang(G, lg, W('leather', 0xa8794e, 2.6, { side: THREE.DoubleSide, vertexColors: true }), 0, 0.145, 0);
  const lid = new THREE.Group(); lid.position.set(HX, 0.145, 0); G.add(lid); hang(lid, board(), wood, -HX, 0.012, 0); { const h = hang(lid, new THREE.CylinderGeometry(0.017, 0.020, 0.34, 10), W('cutwood', 0x9a7a54, 1.6), -HX - 0.48, 0.02, 0); h.rotation.z = Math.PI / 2; const t = hang(lid, new THREE.CylinderGeometry(0.0165, 0.0165, 0.32, 12, 6), W('cutwood', 0xa8875e, 1.6), -HX - 0.605, 0.02, 0); t.rotation.x = Math.PI / 2; { const p = t.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.cos(p.getY(i) * 19.6) ** 2; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } t.geometry.computeVertexNormals(); } const q = new THREE.Object3D(); q.position.set(-HX - 0.605, 0.02, 0); lid.add(q); G.userData.grip = q; } hang(lid, new THREE.CylinderGeometry(0.05, 0.05, 0.012, 16), hide, -HX - 0.05, 0.032, 0);
  for (const x of [-0.30, 0.30]) for (const z of [-0.06, 0.06]) hang(lid, new THREE.SphereGeometry(0.008, 8, 6), fe, x - HX, 0.030, z);
  const nz = hang(G, new THREE.CylinderGeometry(0.020, 0.042, 0.30, 14), fe, HX + 0.14, 0.15, 0); nz.rotation.z = -Math.PI / 2; hang(G, bevel(box2(0.10, 0.10, 0.014), 0.09, 0.008, 2), wood, HX - 0.01, 0.155, -0.045);
  G.userData.set = (k) => { const q = 0.16 + 0.84 * k; bag.scale.y = q; lid.rotation.z = -Math.atan(A * q); }; G.userData.set(1);
  bake(foldShadow(lid)); lid.userData.live = bag.userData.live = true; return bake(foldShadow(G));
}

/** 쇠꼬챙이: 가마 속을 쑤셔 쇠똥 길을 내는 긴 쇠막대. 원점 = 뒤 손, +y = 끝(1.50m). heat(빛깔, 세기) = 불에 달아오른 끝 */
export const POKER = 1.5;
export function makePoker() {
  const G = new THREE.Group(), fe = steelMat({ color: 0x57524d, rough: 0.6, rust: 0.4, dent: 30, dk: 0.4 }), tip = steelMat({ color: 0x4a4541, rough: 0.7, rust: 0.1, dent: 30, dk: 0.4 });
  const rod = (y0, y1, r0, r1, m) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 10, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + (y0 + y1) / 2, w = 0.004 * Math.sin(y * 5.1) + 0.002 * Math.sin(y * 13); p.setXYZ(i, p.getX(i) + w, y, p.getZ(i)); } g.computeVertexNormals(); return hang(G, g, m); };
  rod(-0.05, 1.30, 0.0105, 0.0095, fe); const t = rod(1.30, POKER, 0.0095, 0.0045, tip); t.userData.live = true; hang(G, new THREE.TorusGeometry(0.030, 0.0078, 8, 18, Math.PI * 1.75), fe, 0, -0.080, 0).rotation.z = 2.0;
  G.userData.heat = (c, k) => { tip.emissive.setHex(c); tip.emissiveIntensity = k; }; return G;
}
/** 긴 집게: 가마 속 쇳덩이를 문다. 원점 = 손, +y = 입(1.16m). bite(k) 0 = 벌림, 1 = 꽉 묾 */
export const LTONGS = 1.16;
export function makeLongTongs() {
  const G = new THREE.Group(), fe = steelMat({ color: 0x55504b, rough: 0.58, rust: 0.35, dent: 34, dk: 0.4 }), PV = 0.84, H = [];
  for (const s of [-1, 1]) {
    const q = new THREE.Group(); q.position.y = PV; q.userData.live = true; G.add(q); H.push(q);
    const pts = [[s * 0.034, -0.92, 0], [s * 0.031, -0.60, 0.002 * s], [s * 0.019, -0.22, 0.005 * s], [0, 0, 0.0075 * s], [-s * 0.062, 0.10, 0.004 * s], [-s * 0.098, 0.19, 0], [-s * 0.086, 0.275, 0], [-s * 0.050, 0.322, 0]].map((p) => V(...p)), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 52, 0.0085, 8); hang(q, g, fe);
    const j = hang(q, bevel(box2(0.016, 0.050, 0.004), 0.030, 0.004, 2), fe, -s * 0.050, 0.318, -0.015); j.rotation.z = s * 0.72;
  }
  const n = hang(G, new THREE.CylinderGeometry(0.0125, 0.0140, 0.042, 14), fe, 0, PV, 0); n.rotation.x = Math.PI / 2;
  G.userData.bite = (k) => { H[0].rotation.z = 0.075 * (1 - k); H[1].rotation.z = -0.075 * (1 - k); }; G.userData.bite(0); return G;
}

/** 쇠부리 가마(괴련로): 진흙을 감아 올린 굴뚝, 돌 두른 밑동, 아래 앞 불구멍(+z). 그을음·구워진 붉은 흙은 정점 빛깔로 */
export function makeBloomery({ W, stoneM, turn = 0 }) {
  const G = new THREE.Group(), r = rng(41), N = 56, P = [[0.500, 0.0], [0.462, 0.06], [0.438, 0.16], [0.424, 0.30], [0.410, 0.46], [0.392, 0.64], [0.370, 0.82], [0.346, 1.0], [0.326, 1.16], [0.316, 1.28], [0.330, 1.34], [0.336, 1.385], [0.318, 1.42], [0.276, 1.425], [0.232, 1.40], [0.214, 1.34], [0.208, 1.10]], cv = new THREE.SplineCurve(P.map(([x, y]) => new THREE.Vector2(x, y))), S = cv.getPoints(92), pos = [], col = [], I = [];
  const n1 = (a, y, f) => Math.sin(a * 3 * f + y * 7 * f) * 0.5 + Math.sin(a * 5 * f - y * 11 * f + 1.7) * 0.3 + Math.sin(a * 9 * f + y * 23 * f + 0.6) * 0.2;
  S.forEach((p, i) => { for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2, inn = i > 72, w = inn ? 0 : n1(a, p.y, 1) * 0.010 + Math.sin(p.y * 58 + n1(a, p.y, 0.7) * 1.4) * 0.0055 + n1(a, p.y, 3.1) * 0.0035, R = p.x + w; pos.push(Math.sin(a) * R, p.y, Math.cos(a) * R);
    const front = Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / 0.42) ** 2)), arch = front * Math.exp(-(((p.y - 0.34) / 0.30) ** 2)), top = THREE.MathUtils.smoothstep(p.y + n1(a, p.y, 1.6) * 0.10, 1.02, 1.42), damp = 1 - THREE.MathUtils.smoothstep(p.y, 0, 0.22), red = Math.min(1, arch * 1.2 + 0.35 * top * (0.5 + 0.5 * n1(a, p.y, 2.2))), soot = Math.min(0.92, top * 0.95 + front * Math.exp(-(((p.y - 0.62) / 0.30) ** 2)) * 0.8 + (inn ? 1 : 0)), g = 0.92 + 0.14 * n1(a, p.y, 2.0) - 0.30 * damp;
    const c = [1.05 * g, 0.96 * g, 0.84 * g], b = [1.0, 0.52, 0.34]; for (let q = 0; q < 3; q++) { let v = c[q] * (1 - red) + b[q] * g * red; v = v * (1 - soot) + [0.13, 0.115, 0.105][q] * soot; col.push(v); } } });
  for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + 1, c = a + N + 1; I.push(a, b, c, b, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(I); g.computeVertexNormals(); hang(G, g, W('clay', 0xb8926a, 1.2, { vertexColors: true }));
  // 밑동에 두른 막돌 (불구멍 앞은 비운다)
  for (let i = 0; i < 15; i++) { const a = 0.52 + (i / 14) * (Math.PI * 2 - 1.04), w = 0.17 + r() * 0.05, h = 0.13 + r() * 0.07, s = hang(G, ashlar(w, h, 0.12 + r() * 0.05, r), stoneM, Math.sin(a) * 0.525, h * 0.42, Math.cos(a) * 0.525); s.rotation.set((r() - 0.5) * 0.12, a + (r() - 0.5) * 0.2, (r() - 0.5) * 0.12); }
  for (let i = 0; i < 9; i++) { const a = 0.75 + (i / 8) * (Math.PI * 2 - 1.5) + 0.2, s = hang(G, ashlar(0.13 + r() * 0.05, 0.10 + r() * 0.04, 0.11, r), stoneM, Math.sin(a) * 0.485, 0.215, Math.cos(a) * 0.485); s.rotation.set(0.12, a, (r() - 0.5) * 0.2); }
  // 불구멍: 두툼한 문지방 돌과 무지개돌
  const AR = 0.158, y0 = 0.17, z = 0.445; for (const s of [-1, 1]) hang(G, ashlar(0.088, 0.17, 0.16, r), stoneM, s * (AR + 0.010), 0.085, z); for (let i = 0; i < 7; i++) { const a = (i + 0.5) / 7 * Math.PI, s = hang(G, ashlar(0.076, 0.088, 0.15, r), stoneM, Math.cos(a) * AR * 1.06, y0 + Math.sin(a) * AR * 1.0, z - 0.005 - Math.sin(a) * 0.012); s.rotation.z = a - Math.PI / 2; }
  { const s = new THREE.Shape(); s.moveTo(-0.125, 0); s.lineTo(0.125, 0); s.lineTo(0.125, y0); s.absarc(0, y0, 0.125, 0, Math.PI, false); s.closePath(); G.userData.mouth = new THREE.ShapeGeometry(s, 16); }
  // 바람구멍(−x에서 turn만큼 앞으로 돌린 쪽): 흙으로 빚은 대롱
  { const q = new THREE.Group(); q.rotation.y = turn; G.add(q); const tu = hang(q, new THREE.CylinderGeometry(0.036, 0.060, 0.17, 16), W('clay', 0x9a7452, 1.6), -0.475, 0.225, 0.05); tu.rotation.z = Math.PI / 2 - 0.12; }
  return G;
}
