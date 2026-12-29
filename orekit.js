// 의식주 — 손에 잡히는 것들의 모양(그리기만): 깨진 돌·원석 덩이·보석 결정·곡괭이·장갑 낀 손
// 채굴 화면(digface)과 아이템 그림(tools/icons.html)이 같은 모양·재질을 쓴다
import * as THREE from 'three';
import { ORES } from './data.mjs';
import { rng } from './world.mjs';
import { at } from './files.js';

// ---- 광석 질감 (tools/ore_tex.py가 구운 것): 쓰는 광석만 그때 불러온다 ----
const loader = new THREE.TextureLoader(), oreCache = new Map();
export function oreTex(type, aniso = 4) {
  if (oreCache.has(type)) return oreCache.get(type);
  const get = (f, srgb) => {
    const t = loader.load(at(`assets/tex/ore_${f}.webp`));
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
// 빛이 겉에서 꺾여 들어가 속의 면들에 되비치고, 지나온 길이만큼 물든다(면 하나하나를 화소마다 셈한다). 닿은 불빛만큼만 환하다: 스스로 빛나는 보석은 없다
// ior 굴절, ab 길이마다 먹는 빛(빨·초·파), veil·vk 속 흠(물결 같은 막)의 빛깔·세기, milk 밑동의 뿌연 정도, st 겉 줄무늬 [0 가로 | 1 세로, 촘촘함, 세기]
// len·tip·top 길이·뿔 높이·맨 위 굵기
export const GEM = {
  garnet:   { ior: 1.79, ab: [0.85, 4.40, 3.60], veil: [0.46, 0.055, 0.06], vk: 0.45, milk: 0, st: [0, 9, 0.03], rough: 0.17, len: 1, tip: 0, top: 1 },      // 석류석: 마름모 열두 면
  crystal:  { ior: 1.55, ab: [0.085, 0.060, 0.050], veil: [0.84, 0.90, 0.95], vk: 0.40, milk: 0.85, st: [0, 30, 0.10], rough: 0.09, len: 1.5, tip: 1.26, top: 0.08 },      // 수정: 물처럼 맑고 밑동은 젖빛
  emerald:  { ior: 1.58, ab: [2.60, 0.36, 1.45], veil: [0.18, 0.66, 0.36], vk: 0.55, milk: 0.30, st: [1, 26, 0.10], rough: 0.14, len: 1.5, tip: 0, top: 0.96 },
  ruby:     { ior: 1.77, ab: [0.34, 3.40, 2.50], veil: [0.86, 0.10, 0.16], vk: 0.45, milk: 0.25, st: [0, 16, 0.09], rough: 0.16, len: 0.80, tip: 0.22, top: 0.78 },
  sapphire: { ior: 1.77, ab: [2.70, 1.55, 0.28], veil: [0.14, 0.26, 0.86], vk: 0.45, milk: 0.25, st: [0, 22, 0.12], rough: 0.15, len: 1.15, tip: 1.05, top: 0.16 },
  diamond:  { ior: 2.42, ab: [0.10, 0.09, 0.12], veil: [0.80, 0.82, 0.82], vk: 0.25, milk: 0.1, st: [0, 20, 0.05], rough: 0.10, len: 1, tip: 0, top: 1 },
};
const GEM_PARS = `
  varying vec4 vGp, vGE; varying vec3 vGv, vGL, vGY, vGN;
  float gWave(vec3 p) { p += sin(p.yzx * 1.73 + 1.3) * 0.7; return dot(sin(p), cos(p.zxy * 1.31)) / 3.0; }
  // 속의 점 p에서 d쪽으로 나갈 때 처음 만나는 면
  float gHit(vec3 p, vec3 d, float h, out vec3 n) {
    float t = 20.0; n = vec3(0.0, 1.0, 0.0);
    #ifdef GEM_OCT
      for (int i = 0; i < 8; i++) { vec3 m = vec3((i & 1) == 0 ? 0.57735 : -0.57735, (i & 2) == 0 ? 0.57735 : -0.57735, (i & 4) == 0 ? 0.57735 : -0.57735); float k = dot(d, m); if (k > 1e-3) { float q = (0.664 - dot(p, m)) / k; if (q < t) { t = q; n = m; } } }
    #elif defined(GEM_DOD)
      for (int i = 0; i < 12; i++) { float a = (i & 1) == 0 ? 0.70711 : -0.70711, b = (i & 2) == 0 ? 0.70711 : -0.70711; vec3 m = i < 4 ? vec3(a, b, 0.0) : i < 8 ? vec3(a, 0.0, b) : vec3(0.0, a, b); float k = dot(d, m); if (k > 1e-3) { float q = (0.7778 - dot(p, m)) / k; if (q < t) { t = q; n = m; } } }
    #else
      for (int i = 0; i < 6; i++) {
        float a = float(i / 2) * 2.0944 + 1.2472 + ((i & 1) == 0 ? -0.6528 : 0.6528); vec3 c = vec3(cos(a), 0.0, sin(a)); float k = dot(d, c), q;
        if (k > 1e-3) { q = (0.794 - dot(p, c)) / k; if (q < t) { t = q; n = c; } }
        #ifdef GEM_TIP
          vec3 m = vec3(c.x * GEM_TIP.x, GEM_TIP.y, c.z * GEM_TIP.x); k = dot(d, m); if (k > 1e-3) { q = (0.794 * GEM_TIP.x + (h - GEM_TIP.z) * GEM_TIP.y - dot(p, m)) / k; if (q < t) { t = q; n = m; } }
        #endif
      }
      if (d.y > 1e-3) { float q = (h - p.y) / d.y; if (q < t) { t = q; n = vec3(0.0, 1.0, 0.0); } }
      if (d.y < -1e-3) { float q = (h + p.y) / -d.y; if (q < t) { t = q; n = vec3(0.0, -1.0, 0.0); } }
    #endif
    return max(t, 0.0);
  }
  // 밖으로 나간 빛이 닿는 곳: 빛 쪽은 환하고, 박힌 바위 쪽은 어둡다
  vec3 gEnv(vec3 d, vec3 L) {
    float l = clamp(dot(d, L), -1.0, 1.0), e = 0.035 + 0.40 * smoothstep(-0.10, 1.0, l) + 2.8 * pow(max(l, 0.0), 26.0);
    return mix(vec3(0.030, 0.026, 0.022), vec3(e), smoothstep(-0.60, 0.35, d.y));
  }
  vec3 gemC = vec3(0.0), gemLight = vec3(0.0), gemBump = vec3(0.0); float gemDust = 0.0, gemChip = 0.0;`;
const GEM_MAIN = `{
    vec3 N = vGN / max(length(vGN), 1e-5), I = -vGv / max(length(vGv), 1e-5), L = vGL / max(length(vGL), 1e-5), P = vGp.xyz; float h = vGp.w;
    float side = 1.0 - smoothstep(0.75, 0.95, abs(N.y)), u = GEM_ST.x < 0.5 ? P.y : dot(P, cross(N, vec3(0.0, 1.0, 0.0)));
    float st = sin(u * GEM_ST.y + 2.4 * sin(u * GEM_ST.y * 0.31 + 1.5 * gWave(P * 1.3))) * GEM_ST.z * side;
    vec3 wv = vec3(gWave(P * 3.1 + 4.0), gWave(P.zxy * 3.7), gWave(P.yzx * 2.9 + 9.0)) * 0.075;
    gemBump = vec3(st, wv.x, wv.y);      // 겉 줄무늬: x = 결정 축 쪽, y·z = 완만한 굴곡
    vec3 ax = GEM_ST.x < 0.5 ? vec3(0.0, 1.0, 0.0) : cross(N, vec3(0.0, 1.0, 0.0)), n1 = N + wv + ax * st; n1 /= max(length(n1), 1e-5);
    #if !defined(GEM_OCT) && !defined(GEM_DOD)
      gemDust = smoothstep(-h + 0.55, -h + 0.05, P.y + gWave(P * 5.0) * 0.22);
      gemDust = clamp(gemDust, 0.0, 1.0);
    #endif
    vec3 r = refract(I, n1, 1.0 / GEM_IOR), T = vec3(1.0), C = vec3(0.0), p = P; if (dot(r, r) < 0.01) r = I;
    const float F0 = (GEM_IOR - 1.0) * (GEM_IOR - 1.0) / ((GEM_IOR + 1.0) * (GEM_IOR + 1.0));
    for (int i = 0; i < 4; i++) {
      vec3 m; float t = gHit(p, r, h, m);
      for (int j = 0; j < 2; j++) {
        vec3 q = p + r * t * (0.25 + 0.5 * float(j)); float v = smoothstep(0.10, 0.42, gWave(q * 2.7 + 11.0)) * GEM_VEIL.w + GEM_MILK * (1.0 - smoothstep(-h, h * 0.35, q.y + 0.3 * gWave(q * 1.9))), a = 1.0 - exp(-v * t * 0.6);
        a += (1.0 - a) * 0.34 * (1.0 - smoothstep(0.0, 0.016, abs(gWave(q * 1.45 + 3.0) - 0.07))) * smoothstep(-0.05, 0.25, gWave(q * 0.9 + 20.0));      // 속 금: 얇은 막이 빛을 받아 선으로 보인다
        C += T * GEM_VEIL.rgb * a * (0.07 + 0.20 * max(dot(N, L), 0.0)); T *= 1.0 - a;
      }
      T *= exp(-GEM_AB * t); p += r * t;
      vec3 o = refract(r, -m, GEM_IOR);
      if (dot(o, o) > 0.01) { float c = clamp(1.0 - dot(o, m), 0.0, 1.0), F = F0 + (1.0 - F0) * c * c * c * c * c; C += T * (1.0 - F) * gEnv(o, L); T *= F; }
      if (max(T.r, max(T.g, T.b)) < 0.02) break;
      vec3 k = m + 0.06 * vec3(gWave(p * 4.0), gWave(p.zxy * 4.3), gWave(p.yzx * 3.7)); k /= max(length(k), 1e-5); r = reflect(r, k); if (dot(r, m) > -0.02) r = reflect(r, m); r /= max(length(r), 1e-5);
    }
    // 모서리는 잘게 이가 빠져 빛을 흩뜨린다
    gemChip = (1.0 - smoothstep(0.0, 0.030, min(min(vGE.x, vGE.y), min(vGE.z, vGE.w)) + 0.020 * gWave(P * 13.0))) * (0.12 + 0.88 * smoothstep(-0.05, 0.28, gWave(P * 4.3 + 7.0)));
    gemC = (C + T * 0.05 + gemChip * (0.05 + 0.60 * GEM_VEIL.rgb) * 0.32) * diffuse * (1.0 - gemDust);
  }
  diffuseColor.rgb = mix(vec3(0.012), vec3(0.23, 0.205, 0.18), gemDust);`;
const gemMats = new Map();
export function gemMat(type) {
  if (!gemMats.has(type)) {
    const G = GEM[type], f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(5))), v3 = (a) => `vec${a.length}(${a.map(f).join(', ')})`, m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: G.rough, metalness: 0, ior: Math.min(2.33, G.ior), specularIntensity: 0.4, envMapIntensity: 1 });
    Object.assign(m.defines, { GEM_IOR: f(G.ior), GEM_AB: v3(G.ab), GEM_VEIL: v3([...G.veil, G.vk]), GEM_MILK: f(G.milk), GEM_ST: v3(G.st) });
    if (type === 'diamond') m.defines.GEM_OCT = 1; if (type === 'garnet') m.defines.GEM_DOD = 1;
    if (G.tip) { const l = Math.hypot(G.tip, 0.794 * (1 - G.top)); m.defines.GEM_TIP = v3([G.tip / l, 0.794 * (1 - G.top) / l, G.tip]); }
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aG, aE; attribute vec3 aX, aY; varying vec4 vGp, vGE; varying vec3 vGv, vGL, vGY, vGN;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 aZ = cross(aX, aY), gc = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position, gl = transpose(mat3(modelViewMatrix)) * vec3(-0.42, 0.72, 0.55);
            vGp = aG; vGE = aE; vGv = vec3(dot(gc, aX), dot(gc, aY), dot(gc, aZ)); vGL = vec3(dot(gl, aX), dot(gl, aY), dot(gl, aZ)); vGN = vec3(dot(normal, aX), dot(normal, aY), dot(normal, aZ)); vGY = normalMatrix * aY; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GEM_PARS)
        .replace('#include <map_fragment>', GEM_MAIN)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.85, max(gemDust, gemChip * 0.6));')
        .replace('#include <normal_fragment_maps>', `{ vec3 gy = vGY / max(length(vGY), 1e-5), gt = cross(normal, gy), nn = normal + (GEM_ST.x < 0.5 ? gy : gt) * gemBump.x + gy * gemBump.y + gt * gemBump.z; normal = nn / max(length(nn), 1e-5); }`)
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
          void RE_Direct_Gem(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
            gemLight += directLight.color * (0.45 + 0.55 * abs(dot(geometryNormal, directLight.direction)));
            RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }
          #undef RE_Direct
          #define RE_Direct RE_Direct_Gem`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.directDiffuse += gemLight * gemC * RECIPROCAL_PI * 2.0;
          reflectedLight.indirectDiffuse += (irradiance + iblIrradiance) * gemC * RECIPROCAL_PI * 1.3;`);
    };
    gemMats.set(type, m);
  }
  return gemMats.get(type);
}
// 결정 하나: 여섯모 기둥(위는 뿔·깎인 모서리), 정팔면체(다이아몬드), 마름모 열두 면(석류석). aG = 결정 안 자리(굵기 1 기준)와 반 길이, aX·aY = 결정 축(여럿을 한 그물로 합쳐도 저마다 제 축을 안다)
export function gemGeo(type, r = 1, len = 1, seed = 1) {
  const G = GEM[type], L = 2.4 * G.len * len, P = [], q0 = rng(seed * 97 + 13), lop = Array.from({ length: 6 }, () => 0.90 + q0() * 0.20), tilt = [(q0() - 0.5) * 0.30, (q0() - 0.5) * 0.30]; let g;
  const E = [], dl = (p, a, b) => { const u = b.map((v, k) => v - a[k]), w = p.map((v, k) => v - a[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / (Math.hypot(...u) || 1e-6); };
  // 면 하나(볼록한 네모·세모): 꼭짓점마다 네 모서리까지 거리를 적어 두면 화소에서 가장 가까운 모서리를 안다
  const face = (v) => { const n = v.length, e = v.map((p) => [0, 1, 2, 3].map((k) => (k < n && Math.hypot(...v[k].map((c, m) => c - v[(k + 1) % n][m])) > 0.02 ? dl(p, v[k], v[(k + 1) % n]) : 9))); for (let i = 1; i < n - 1; i++) { P.push(...v[0], ...v[i], ...v[i + 1]); E.push(...e[0], ...e[i], ...e[i + 1]); } };
  if (type === 'diamond') { const O = new THREE.OctahedronGeometry(1.15, 0).attributes.position; for (let i = 0; i < O.count; i += 3) face([0, 1, 2].map((k) => [O.getX(i + k), O.getY(i + k), O.getZ(i + k)])); }
  else if (type === 'garnet') {
    // 마름모 열두 면에, 모서리마다 좁은 면 스물넷(현실의 석류석에 흔한 꼴: 모서리를 안 깎으면 주사위처럼 보인다). 면을 하나씩 다른 면들로 잘라 만든다
    const pl = [], S = [1, -1], h2 = Math.SQRT1_2, h6 = 1 / Math.sqrt(6); for (let ax = 0; ax < 3; ax++) for (const s of S) for (const t of S) { const n = [0, 0, 0]; n[(ax + 1) % 3] = s * h2; n[(ax + 2) % 3] = t * h2; pl.push([n, 0.7778 * (0.95 + 0.05 * q0())]); for (const k of S) { const m = [0, 0, 0]; m[ax] = 2 * k * h6; m[(ax + 1) % 3] = s * h6; m[(ax + 2) % 3] = t * h6; pl.push([m, 0.898 * (0.880 + 0.040 * q0())]); } }
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const [n, d] of pl) {
      const x = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]], l = Math.hypot(...u), U1 = u.map((v) => v / l), W1 = [n[1] * U1[2] - n[2] * U1[1], n[2] * U1[0] - n[0] * U1[2], n[0] * U1[1] - n[1] * U1[0]]; let v = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [0, 1, 2].map((k) => n[k] * d + (U1[k] * a + W1[k] * b) * 3));
      for (const [m, e] of pl) { if (m === n) continue; const o = []; v.forEach((p, i) => { const q = v[(i + 1) % v.length], a = dot(p, m) - e, b = dot(q, m) - e; if (a <= 0) o.push(p); if (a * b < 0) o.push(p.map((c, k) => c + (q[k] - c) * a / (a - b))); }); v = o; if (v.length < 3) break; }
      if (v.length < 3) continue; const c = [0, 1, 2].map((k) => v.reduce((a, p) => a + p[k], 0) / v.length); v.forEach((a, i) => { const b = v[(i + 1) % v.length]; if (Math.hypot(...a.map((q, k) => q - b[k])) < 1e-4) return; P.push(...c, ...a, ...b); E.push(dl(c, a, b), 9, 9, 9, 0, 9, 9, 9, 0, 9, 9, 9); });
    }
  } else {
    const ring = (y, k) => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + 0.2, w = k * (i % 2 ? 1 : 0.86) * lop[i], c = Math.cos(a) * w, z = Math.sin(a) * w; return [c, y > 0 ? y + (c * tilt[0] + z * tilt[1]) * (k < 0.5 ? 0 : 1) : y, z]; });
    const R = [ring(-L / 2, 0.94), ...(G.tip ? [ring(L / 2 - G.tip, 1)] : []), ring(L / 2, G.top)];
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < 6; i++) face([R[k][i], R[k + 1][i], R[k + 1][(i + 1) % 6], R[k][(i + 1) % 6]]);
    for (const [q, s] of [[R[0], 1], [R[R.length - 1], -1]]) { const c = [0, 1, 2].map((k) => q.reduce((a, p) => a + p[k], 0) / 6); for (let i = 0; i < 6; i++) { const a = q[i], b = q[(i + 1) % 6], h = dl(c, a, b); P.push(...c, ...(s > 0 ? a : b), ...(s > 0 ? b : a)); E.push(h, 9, 9, 9, 0, 9, 9, 9, 0, 9, 9, 9); } }
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 4));
  g.computeVertexNormals();
  const Q = g.attributes.position, n = Q.count, A = new Float32Array(n * 4), X = new Float32Array(n * 3), Y = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { A.set([Q.getX(i), Q.getY(i), Q.getZ(i), L / 2], i * 4); X[i * 3] = 1; Y[i * 3 + 1] = 1; }
  g.setAttribute('aG', new THREE.BufferAttribute(A, 4)); g.setAttribute('aX', new THREE.BufferAttribute(X, 3)); g.setAttribute('aY', new THREE.BufferAttribute(Y, 3));
  g.scale(r, r, r); return g;
}

// ---- 원석 덩이 ---- 순도 p만큼 광석이 드러나고 나머지는 모암. 보석은 모암에 박힌 결정
const lumpMats = new Map();
// k: 질감 배율(실제 크기가 아닌 큰 모형으로 그릴 때 작게)
export function lumpMat(T, type, hostColor = 0x9c9088, tk = 1) {
  const k = `${type}:${hostColor}:${tk}`;
  if (!lumpMats.has(k)) {
    const gem = !!ORES[type].glow;
    lumpMats.set(k, objTri(new THREE.MeshStandardMaterial({ color: new THREE.Color(hostColor).multiplyScalar(0.8), roughness: 1, envMapIntensity: 1 }), T.rock, 3.2 * tk, { ns: 1.3, ore: Object.assign({ gem, tint: { copper: 0xd07a3c, gold: 0xf0b030, silver: 0xdde1e6 }[type] }, oreTex(type)), oreScale: (gem ? 4 : 6) * tk, sat: 0.25, gain: 1.45 }));
  }
  return lumpMats.get(k);
}
export function makeLumpModel(T, type, { r = 1, p = 0.8, seed = 1, host = 0x9c9088, detail = 4, tk = 1 } = {}) {
  const g = new THREE.Group(), o = ORES[type], q = rng(seed * 131 + 17), gem = !!o.glow;
  const geo = brokenGeo(seed * 7 + 3, { detail, cuts: 11, sx: 1.12, sy: 0.88, sz: 0.88, rough: gem ? 0.05 : 0.09, min: 0.58 });
  geo.scale(r, r, r);
  const P = geo.attributes.position, a = new Float32Array(P.count), ph = [q() * 9, q() * 9, q() * 9];
  // 광석 자리: 굵은 얼룩이 순도만큼 덮는다
  const want = gem ? { crystal: 0.75, garnet: 1 }[type] || 0.35 : 0.25 + p * 0.7, val = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) / r, y = P.getY(i) / r, z = P.getZ(i) / r; val[i] = Math.sin(x * 2.3 + ph[0] + z) + Math.sin(y * 2.9 + ph[1] - x) + Math.sin(z * 2.6 + ph[2] + y) + 0.4 * Math.sin(x * 7 + y * 6 + ph[1]); }
  const cut = Float32Array.from(val).sort()[Math.min(P.count - 1, Math.floor(P.count * (1 - want)))];
  for (let i = 0; i < P.count; i++) a[i] = Math.max(0, Math.min(1, 0.5 + (val[i] - cut) * 0.9));
  geo.setAttribute('aOre', new THREE.BufferAttribute(a, 1));
  geo.userData.keep = false;
  const druse = type === 'crystal', garnet = type === 'garnet', body = new THREE.Mesh(geo, lumpMat(T, type, druse ? 0xc6c4bc : host, tk)); if (druse) body.scale.setScalar(0.80); body.castShadow = body.receiveShadow = true; g.add(body);
  if (gem) {
    const n = druse ? 9 : garnet ? 6 : type === 'diamond' ? 2 : 3, up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const s = r * (druse ? 0.25 + q() * 0.17 : garnet ? 0.20 + q() * 0.14 : 0.24 + q() * 0.14) * (i ? 0.8 : 1.25), m = new THREE.Mesh(gemGeo(type, s, 0.8 + q() * 0.6, seed * 7 + i), gemMat(type));
      if (druse || garnet) { const a = i * 2.40 + (garnet ? seed : 0), w = 0.28 + 0.72 * Math.sqrt(i / n); d.set(Math.cos(a) * w, Math.sin(a) * w, 0.95 - 0.35 * w).normalize(); } else d.set((q() - 0.5) * 1.5, (q() - 0.35) * 1.3, 0.75 + q() * 0.5).normalize();
      if (!i) d.set(-0.15, 0.3, 1).normalize();
      m.position.copy(d).multiplyScalar(r * (druse ? 0.50 : garnet ? 0.72 : 0.74));
      if (druse) { d.x += (q() - 0.5) * 0.45; d.y += (q() - 0.4) * 0.45; } else { d.x += (q() - 0.5) * 0.9; d.y += (q() - 0.2) * 0.9; }      // 수정은 한 뿌리에서 사방으로 뻗은 결정 송이, 석류석은 편암에 알알이 박힌 것
      m.quaternion.setFromUnitVectors(up, d.normalize()); m.castShadow = true; g.add(m);
      // 석류석은 마름모 한 면이 앞으로 오게: 세모 꼭지 쪽에서 보면 주사위처럼 보인다
      if (garnet) m.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(Math.SQRT1_2, Math.SQRT1_2, 0), new THREE.Vector3((q() - 0.5) * 0.36, 1, (q() - 0.5) * 0.36).normalize()));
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
