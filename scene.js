// 의식주 — 3D 장면 (어두운 판타지, 실사 질감). 규칙 좌표 (x, z)를 그대로 월드 좌표로 쓴다.
// 그리기만 한다: 상태는 읽기만 하고 바꾸지 않는다.
// 질감·모델·하늘: Poly Haven (CC0) — assets/CREDITS.txt
import * as THREE from 'three';
import { createRig } from './camera.js';
import { at } from './files.js';
import { createHero } from './hero.js';
import { createFolk } from './folk.js';
import { buildCave } from './cave.js';
import { rimLight } from './people.js';
import { toonLight, paintOutput } from './toonlook.js';
import { createSky } from './sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { LuminosityHighPassShader } from 'three/addons/shaders/LuminosityHighPassShader.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ITEMS, ORES, HOSTS, FACE, STONES, BLOCKS, HOUSE, KITCHEN, rockOf } from './data.mjs';
import { createHomeScene } from './home-scene.js';
import { createWoodKit } from './woodkit.js';
import { createHerbScene } from './herbs.js';
import { createCookScene } from './cookkit.js';
import { createLoomScene } from './loomkit.js';
import { createRoom } from './room.js';
import { inRoom } from './npc.mjs';
import { createProps } from './props.js';
import { createVillageKit } from './village.js';
import { createDigFace } from './digface.js';
import { createQuarry } from './quarry.js';
import { createSmithFace } from './smithface.js';
import { bench as lapBench } from './craftkit.js';
import { faceUniforms, setFace, faceShader, bandUniforms, setBand, bandShader, rockUniforms, setRock, rockShader } from './veinlook.js';
import { PS, spotOf } from './seam.mjs';
import { oreTex, makeLumpModel, lumpMat, gemMat, brokenGeo } from './orekit.js';
import { hookShadow, foldShadow } from './merge.js';
import { rng, hash, isWall, wallDir, VW, VH, VILLAGE } from './world.mjs';
import { previewFace, faceBase, cellAt as faceCell, veinAt, weatherOf } from './sim.mjs';

const MOBILE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// p_로 시작하는 것은 손으로 칠한 듯 만든 그림(tools/paint_tex.py), 나머지는 스캔 그림(광산 벽·바닥, 가죽·천·쇠의 결)
const TEX_SETS = {
  rock: 'p_cave', trail: 'p_dirt', leather: 'brown_leather', fabric: 'denim_fabric', metal: 'rusty_metal_02',
  rockv: 'p_rock', mud: 'p_dirt', planks: 'p_planks', bark: 'p_bark', oak: 'p_oak', cutwood: 'p_beam', rings: 'p_rings', thatch: 'p_thatch', clay: 'p_plaster', stonewall: 'p_stonewall',
  grass: 'p_grass', cobble: 'p_cobble', shingle: 'p_shingle', tile: 'p_tile', scale: 'p_scale',
};
// 잎 카드(알파)
const FOLIAGE = ['fir', 'pine', 'leaf', 'oak', 'fern', 'grass', 'ivy'];
const HDRI = 'assets/kloppenheim_06_puresky_1k.hdr';

// ---- 도형 도우미 ----
// 나뭇결: 부재의 긴 쪽을 따라 결이 흐르게 UV를 다시 준다 (부재마다 다른 자리의 결). kind: beam·bark = 결이 그림의 세로, plank = 널 한 장이 그림 속 널 한 장
let grainN = 7;
export function grainUV(geo, kind) {
  if (geo.userData.grain) return geo; geo.userData.grain = kind;
  const p = geo.attributes.position, n = geo.attributes.normal, u0 = geo.attributes.uv, uv = new Float32Array(p.count * 2); geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3()).toArray(), L = s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2, r = rng(grainN += 13), o1 = r(), o2 = r(), k = Math.floor(r() * 13), round = /Cylinder|Cone/.test(geo.type), R = geo.parameters ? Math.max(geo.parameters.radiusTop || 0, geo.parameters.radiusBottom || geo.parameters.radius || 0) : 0;
  const get = (a, i, c) => (c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : a.getZ(i));
  for (let i = 0; i < p.count; i++) {
    const N = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))]; let al, ac, w = 1;
    if (round && N[1] < 0.9) { al = p.getY(i); ac = (u0 ? u0.getX(i) : 0) * Math.max(1, Math.round(R * 6.2832 * 1.4)) / 1.4; w = 0.16; }
    else { const D = N[0] > N[1] && N[0] > N[2] ? 0 : N[1] > N[2] ? 1 : 2; if (D === L) { al = get(p, i, (L + 1) % 3); ac = get(p, i, (L + 2) % 3); w = 0.16; } else { const c = 3 - L - D; al = get(p, i, L); ac = get(p, i, c); w = s[c]; } }
    if (kind === 'plank') { const nb = Math.max(1, Math.round(w / 0.17)); uv[i * 2] = al * 0.72 + o1; uv[i * 2 + 1] = (k + (0.06 + 0.88 * Math.min(1, Math.max(0, ac / w + 0.5))) * nb) / 13; }
    else { const q = kind === 'bark' ? 1.4 : 1.15; uv[i * 2] = ac * q + o2; uv[i * 2 + 1] = al * q * 0.8 + o1; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  if (mat && mat.userData && mat.userData.grain) grainUV(geo, mat.userData.grain);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
// 울퉁불퉁한 돌: 큰 굴곡 + 잔 굴곡
function lumpy(radius, detail, seed, amount = 0.22) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const r = rng(seed);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const seen = new Map();
  const ph = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!seen.has(key)) {
      const n = v.clone().normalize();
      const big = Math.sin(n.x * 2.3 + ph[0]) * Math.sin(n.y * 2.9 + ph[1]) * Math.sin(n.z * 2.1 + ph[2]);
      seen.set(key, 1 + big * amount * 1.2 + (r() - 0.5) * amount * 0.6);
    }
    v.multiplyScalar(seen.get(key));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
// 벼랑 바위: 공을 여러 평면으로 쪼개 내고(절리) 잔 굴곡을 준 통바위. 점을 이어 부드럽게 그늘진다
const h3 = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
function n3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = (a, b, t) => a + (b - a) * t;
  return m(m(m(h3(i, j, k), h3(i + 1, j, k), u), m(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), m(m(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), m(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}
function crag(R, seed, detail = 14, cuts = 13) {
  const src = new THREE.IcosahedronGeometry(1, detail).attributes.position, r = rng(seed * 977 + 13), pl = [], step = [], map = new Map(), P = [], I = [], v = new THREE.Vector3();
  for (let i = 0; i < cuts; i++) { const u = 1 - 2 * (i + 0.5) / cuts + (r() - 0.5) * 0.12, a = i * 2.4 + r() * 0.9, c = Math.sqrt(Math.max(0, 1 - u * u)); pl.push([new THREE.Vector3(c * Math.cos(a), u * (u > 0.4 ? 1.2 : 0.55), c * Math.sin(a)).normalize(), 0.74 + r() * 0.24]); }
  for (let i = 0; i < 3; i++) { const a = r() * 6.283; step.push([new THREE.Vector3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize(), -0.45 + i * 0.42 + r() * 0.2, 0.035 + r() * 0.04]); }      // 켜: 비스듬한 턱
  for (let i = 0; i < 2; i++) { const a = r() * 6.283; step.push([new THREE.Vector3(Math.cos(a), 0.25, Math.sin(a)).normalize(), -0.3 + r() * 0.6, (r() - 0.5) * 0.11]); }      // 세로로 어긋난 자리
  for (let i = 0; i < src.count; i++) {
    v.fromBufferAttribute(src, i).normalize(); const key = `${Math.round(v.x * 5e3)},${Math.round(v.y * 5e3)},${Math.round(v.z * 5e3)}`; let id = map.get(key);
    if (id === undefined) {
      id = P.length / 3; map.set(key, id); let q = 0.4; for (const [n, d] of pl) { const c = v.dot(n); if (c > 0.08) q += Math.pow(c / d, 36); } q = Math.pow(q, -1 / 36);      // 평면들의 안쪽 (모서리는 살짝 둥글다)
      const w = (n3(v.x * 3 + seed * 3.7, v.y * 3, v.z * 3) - 0.5) * 0.12; for (const [n, d, h] of step) q *= 1 - h * THREE.MathUtils.smoothstep(v.dot(n) * q + w - d, -0.035, 0.035);
      q *= R * (1.02 + (n3(v.x * 2.2 + seed * 3.7, v.y * 2.2, v.z * 2.2) - 0.5) * 0.10); P.push(v.x * q, v.y * q, v.z * q);
    }
    I.push(id);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const GLOW = glowTexture();
function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  return s;
}
function noise2(x, z, seed = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a, b) => (hash(a, b, seed) & 1023) / 1023;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const L = THREE.MathUtils.lerp;
  return L(L(h(xi, zi), h(xi + 1, zi), u), L(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
}

const PICK_COLORS = [0x6a6862, 0x85807a, 0x9aa2aa, 0xa4acb4, 0xb8c4d0];

// 깨진 값(NaN·Inf) 막기. 한 화소만 깨져도 번짐(bloom)이 화면을 네모나게 까맣게 덮는다. 휴대폰 그래픽 칩은 isnan을 지워 버리기도 해서 비트로 가린다
const SOUND = 'bool okv(vec3 c) { uvec3 b = floatBitsToUint(c) & uvec3(0x7f800000u); return b.x != 0x7f800000u && b.y != 0x7f800000u && b.z != 0x7f800000u && dot(c, c) < 1e9; }';
LuminosityHighPassShader.fragmentShader = LuminosityHighPassShader.fragmentShader.replace('void main() {', SOUND + '\nvoid main() {').replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = okv(texel.rgb) ? min(vec3(64.0), max(vec3(0.0), texel.rgb)) : vec3(0.0); texel.a = 1.0;');

// 색보정: 살짝 채도 낮추기, 어두운 곳은 푸르게·밝은 곳은 따뜻하게, 비네트, 필름 입자
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.5 }, sat: { value: 0.9 }, gam: { value: 1.04 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float sat; uniform float gam; varying vec2 vUv;
    float rand(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
    ${SOUND}
    vec4 near(vec2 o){ vec3 q = texture2D(tDiffuse, vUv + o).rgb; return okv(q) ? vec4(q, 1.0) : vec4(0.0); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 px = vec2(dFdx(vUv.x), dFdy(vUv.y)) * 2.0;
      if (!okv(c)) { vec4 q = near(vec2(px.x, 0.0)) + near(vec2(-px.x, 0.0)) + near(vec2(0.0, px.y)) + near(vec2(0.0, -px.y)); c = q.rgb / max(q.a, 1.0); }      // 깨진 화소는 옆 화소로 메운다
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat);
      float sh = 1.0 - smoothstep(0.0, 0.3, l);
      c *= mix(vec3(1.0), vec3(0.9, 0.98, 1.1), sh * 0.5);
      c *= mix(vec3(1.0), vec3(1.06, 1.0, 0.9), smoothstep(0.4, 1.2, l));
      c = pow(max(c, 0.0), vec3(gam)) * 1.05;   // gam < 1: 그늘을 들어 올린다
      float d = distance(vUv, vec2(0.5));
      c *= mix(1.0, (1.0 - smoothstep(0.25, 0.85, d)), vignette);
      c += (rand(vUv * 731.0) - 0.5) * (0.0009 + 0.016 * min(l, 0.5));   // 어두운 곳이 지글거리지 않게 밝기에 견준다
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// 심도: 초점(uF)에서 먼 것이 둥글게 흐려진다 (대화·첫 화면). 금빛각 나선으로 한 번에 모은다
const FocusShader = {
  uniforms: { tDiffuse: { value: null }, uTx: { value: new THREE.Vector2(1, 1) }, uF: { value: 1 }, uK: { value: 0 }, uMax: { value: 10 }, uStep: { value: 0.0052 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uTx; uniform float uF, uK, uMax, uStep; varying vec2 vUv;
    float zof(float a){ return a <= 1.002 ? 90.0 : a - 1.0; }
    float coc(float z){ return min(1.0, max(0.0, abs(1.0 - uF / z) - 0.14) * 1.75) * uK * uMax; }
    ${SOUND}
    vec3 sane(vec3 c){ return okv(c) ? c : vec3(0.0); }
    void main(){
      vec4 c0 = texture2D(tDiffuse, vUv); float z0 = zof(c0.a), s0 = coc(z0), tot = 1.0, r = 0.9; vec3 c = sane(c0.rgb);
      for (int i = 0; i < 110; i++) {
        if (r > uMax * uK + 0.5) break; float a = float(i) * 2.39996323; vec4 q = texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * uTx * r); float z = zof(q.a), sz = coc(z);
        if (z > z0) sz = min(sz, s0 * 1.6);
        c += mix(c / tot, min(sane(q.rgb), vec3(6.0)), smoothstep(r - 0.6, r + 0.6, sz)); tot += 1.0; r += uMax * uK * uMax * uK * uStep / r;
      }
      gl_FragColor = vec4(c / tot, 1.0);
    }`,
};

// 불꽃은 점이 아니라 한 뼘 덩어리다: 코앞의 돌·옷이 하얗게 타지 않게 가까운 세기를 눅인다 (모든 점 조명)
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('1.0 / max( pow( lightDistance, decayExponent ), 0.01 )', '1.0 / ( pow( lightDistance, decayExponent ) + 0.15 )');

// 불 바로 곁 쇠붙이에서 한 화소가 터무니없이 밝아지면 번짐이 네모난 흰 덩이로 부풀린다: 물체 빛의 위를 자른다
// 알파 칸에는 카메라까지 거리(+1)를 적어 둔다 → 대화 때 배경 흐림(FocusShader)이 깊이 그림 없이 읽는다
THREE.ShaderChunk.opaque_fragment = `{ uvec3 nb = floatBitsToUint(outgoingLight) & uvec3(0x7f800000u); if (nb.x == 0x7f800000u || nb.y == 0x7f800000u || nb.z == 0x7f800000u) outgoingLight = diffuseColor.rgb * 0.3; }
outgoingLight = min(vec3(5.0), max(vec3(0.0), outgoingLight));
` + THREE.ShaderChunk.opaque_fragment + '\n#ifdef OPAQUE\n gl_FragColor.a = 1.0 + 1.0 / gl_FragCoord.w;\n#endif';

// 삼면 투영: 월드 좌표로 질감을 입혀 이음매·늘어짐이 없다 (바위·목재·흙)
// 면이 빛을 등졌으면 법선 그림의 돌기만 밝아지지 않는다
const TP_LIGHT = `vec3 tpGN;
  #include <lights_physical_pars_fragment>
  void RE_Direct_Rock(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    IncidentLight L = directLight; L.color *= smoothstep(-0.12, 0.22, dot(tpGN, directLight.direction));
    RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Rock`;
function triplanar(mat, set, scale, normalScale = 1, ao = 0.8) {
  mat.userData.tp = { tpMap: { value: set.diff }, tpNor: { value: set.nor }, tpArm: { value: set.arm }, tpScale: { value: scale }, tpNS: { value: normalScale }, tpAo: { value: ao }, tpAvg: { value: new THREE.Vector3(...(mat.userData.avg || [1, 1, 1])) }, tpSat: { value: mat.userData.sat ?? 1 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.tp);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpPos; varying vec3 vTpN;\n#ifdef MOSS_V\nattribute float moss; varying float vMoss;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 tpW = vec4(transformed, 1.0); vec3 tpN0 = objectNormal;
        #ifdef USE_INSTANCING
          tpW = instanceMatrix * tpW; tpN0 = mat3(instanceMatrix) * tpN0;
        #endif
        tpW = modelMatrix * tpW; vTpPos = tpW.xyz; vTpN = normalize(mat3(modelMatrix) * tpN0);
        #ifdef MOSS_V
          vMoss = moss;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTpPos; varying vec3 vTpN;
        #ifdef MOSS_V
          varying float vMoss;
        #endif
        uniform sampler2D tpMap; uniform sampler2D tpNor; uniform sampler2D tpArm; uniform float tpScale; uniform float tpNS; uniform float tpAo; uniform float tpSat; uniform vec3 tpAvg;`)
      .replace('#include <map_fragment>', `
        vec3 tpB = pow(abs(normalize(vTpN)), vec3(4.0)); tpB /= dot(tpB, vec3(1.0));
        vec2 tpUX = vTpPos.zy * tpScale, tpUY = vTpPos.xz * tpScale, tpUZ = vTpPos.xy * tpScale;
        vec4 tpD = texture2D(tpMap, tpUX) * tpB.x + texture2D(tpMap, tpUY) * tpB.y + texture2D(tpMap, tpUZ) * tpB.z; diffuseColor *= vec4(mix(vec3(dot(tpD.rgb, vec3(0.2126, 0.7152, 0.0722))) * tpAvg, tpD.rgb, tpSat), tpD.a);
        vec4 tpA = texture2D(tpArm, tpUX) * tpB.x + texture2D(tpArm, tpUY) * tpB.y + texture2D(tpArm, tpUZ) * tpB.z;
        diffuseColor.rgb *= mix(1.0, tpA.r, tpAo);
        #ifdef TP_MOSS
          { vec3 tq = vTpPos; float tw = sin(tq.x * 1.9 + sin(tq.z * 1.3) * 1.7) * sin(tq.z * 2.3 + tq.y * 1.1) * 0.10, ty = normalize(vTpN).y, tMs = MOSS_AT, tk = smoothstep(0.56, 0.70, ty + tw + (tpA.b - 0.5) * 0.34 + tMs), tl = dot(tpD.rgb, vec3(0.45, 0.45, 0.45)) + 0.42;
            diffuseColor.rgb *= mix(vec3(0.80, 0.84, 0.94), vec3(1.10, 1.06, 0.98), smoothstep(-0.35, 0.55, ty)) * mix(0.80, 1.0, smoothstep(0.0, 1.3, tq.y));      // 위는 햇빛에 바래고 밑은 서늘하다
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.150, 0.265, 0.045), vec3(0.300, 0.410, 0.075), clamp(tl - 0.35 + tw * 2.0, 0.0, 1.0)) * tl, tk); }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * tpA.g;')
      .replace('#include <normal_fragment_maps>', `
        vec3 tpNW = normalize(vTpN);
        vec3 nX = texture2D(tpNor, tpUX).xyz * 2.0 - 1.0; nX.xy *= tpNS;
        vec3 nY = texture2D(tpNor, tpUY).xyz * 2.0 - 1.0; nY.xy *= tpNS;
        vec3 nZ = texture2D(tpNor, tpUZ).xyz * 2.0 - 1.0; nZ.xy *= tpNS;
        nX = vec3(nX.xy + tpNW.zy, abs(nX.z) * tpNW.x);
        nY = vec3(nY.xy + tpNW.xz, abs(nY.z) * tpNW.y);
        nZ = vec3(nZ.xy + tpNW.xy, abs(nZ.z) * tpNW.z);
        vec3 tpWN = normalize(nX.zyx * tpB.x + nY.xzy * tpB.y + nZ.xyz * tpB.z);
        #ifdef USE_COLOR_ALPHA
          // 떠낸 돌 면: 한 뼘 띠마다 비스듬한 곡괭이 자국이 나란하다 (정점 빛깔 a = 세기)
          if (vColor.a > 0.02) {
            vec3 tpAN = abs(tpNW), tpT = tpAN.x > 0.6 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); vec2 tq = tpAN.x > 0.6 ? vTpPos.zy : tpAN.z > 0.6 ? vTpPos.xy : vTpPos.xz;
            float tb = tq.y / 0.23 + sin(tq.x * 1.7) * 0.16, ti = floor(tb), tf = tb - ti, th = fract(sin(ti * 12.9898 + 4.1) * 43758.5453), sg = mod(ti, 2.0) * 2.0 - 1.0;
            float tph = (tq.x + sg * tq.y * (0.55 + th * 0.35)) * (84.0 + th * 34.0) + sin(tq.x * 7.0 + th * 9.0) * 1.3, tw = fwidth(tph), ta = vColor.a * (1.0 - smoothstep(0.9, 2.8, tw)) * smoothstep(0.0, 0.10, tf) * (1.0 - smoothstep(0.90, 1.0, tf)) * (0.45 + 0.55 * tpA.r);
            tpWN = normalize(tpWN + tpT * cos(tph) * 0.62 * ta); diffuseColor.rgb *= 1.0 - 0.34 * ta * (0.5 - 0.5 * sin(tph));
          }
        #endif
        normal = normalize((viewMatrix * vec4(tpWN, 0.0)).xyz); tpGN = normalize((viewMatrix * vec4(tpNW, 0.0)).xyz);`)
      .replace('#include <lights_physical_pars_fragment>', TP_LIGHT);
  };
  mat.customProgramCacheKey = () => 'tp';
  return mat;
}
// 먼 불빛: 진짜 불빛(fireLights 3~4개)을 받지 못한 불은 조각 셰이더에서 값싸게 셈해 둘레를 밝힌다 (윤기·그림자 없음). 낮에는 uTorN = 0이라 값이 들지 않는다
const TOR = { n: { value: 0 }, v: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, r: { value: new Float32Array(10) }, c: { value: Array.from({ length: 10 }, () => new THREE.Color(0xffa35c)) } };
function farGlow(sh) {
  if (sh.fragmentShader.includes('uTorN')) return;
  sh.uniforms.uTorN = TOR.n; sh.uniforms.uTor = TOR.v; sh.uniforms.uTorR = TOR.r; sh.uniforms.uTorC = TOR.c;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlP; varying vec3 vGlN;').replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 gp = vec4(transformed, 1.0); vec3 gn = objectNormal;
    #ifdef USE_INSTANCING
      gp = instanceMatrix * gp; gn = mat3(instanceMatrix) * gn;
    #endif
    vGlP = (modelMatrix * gp).xyz; vGlN = mat3(modelMatrix) * gn; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform int uTorN; uniform vec4 uTor[10]; uniform float uTorR[10]; uniform vec3 uTorC[10]; varying vec3 vGlP; varying vec3 vGlN;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    if (uTorN > 0) {
      vec3 gN = normalize(vGlN), gE = vec3(0.0);
      #ifdef DOUBLE_SIDED
        if (!gl_FrontFacing) gN = -gN;
      #endif
      for (int i = 0; i < 10; i++) { if (i >= uTorN) break; vec3 gL = uTor[i].xyz - vGlP; float gD = length(gL), gR = gD / uTorR[i]; if (gR < 1.0) { float gA = 1.0 - gR * gR * gR * gR; gE += uTorC[i] * (uTor[i].w * gA * gA * max(0.0, dot(gN, gL) / gD) / (pow(gD, 1.5) + 0.15)); } }
      totalEmissiveRadiance += diffuseColor.rgb * (1.0 - metalnessFactor * 0.85) * gE * 0.3183;
    }`);
}
const lit = new WeakSet();      // 이미 감싼 재질. userData에 적으면 안 된다: 껍질 재질과 그 벤 자국 재질은 userData를 나눠 써서, 마을을 지을 때마다 서로 다시 감싸 셰이더가 쌓였다
function torch(m) {
  if (!m || !m.isMeshStandardMaterial || lit.has(m)) return m; lit.add(m);
  const prev = m.onBeforeCompile, k0 = m.customProgramCacheKey, own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
  m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); farGlow(sh); };
  m.customProgramCacheKey = () => 'g' + (own ? k0.call(m) : prev.toString().length);
  if (m.version) m.needsUpdate = true; return m;
}
// 땅: 위에서 내려 찍은 두 질감을 섞는다 (aSplat 0 = A, 1 = B)
function terrain(mat, A, B, scale, normalScale = 1) {
  mat.userData.tr = { tA: { value: A.diff }, tAN: { value: A.nor }, tAA: { value: A.arm }, tB: { value: B.diff }, tBN: { value: B.nor }, tBA: { value: B.arm }, tScale: { value: scale }, tNS: { value: normalScale }, tSat: { value: 1 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.tr);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSplat; varying float vSplat; varying vec2 vTrUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vTrUv = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vSplat; varying vec2 vTrUv;
        uniform sampler2D tA; uniform sampler2D tAN; uniform sampler2D tAA; uniform sampler2D tB; uniform sampler2D tBN; uniform sampler2D tBA; uniform float tScale; uniform float tNS; uniform float tSat;`)
      .replace('#include <map_fragment>', `
        vec2 trUv = vTrUv * tScale;
        vec4 trAA = texture2D(tAA, trUv), trBA = texture2D(tBA, trUv * 1.3);
        float trH = clamp((vSplat - 0.5) * 3.0 + (trBA.r - trAA.r) * 1.5 + 0.5, 0.0, 1.0);
        vec4 trC = mix(texture2D(tA, trUv), texture2D(tB, trUv * 1.3), trH); diffuseColor *= vec4(mix(vec3(dot(trC.rgb, vec3(0.2126, 0.7152, 0.0722))), trC.rgb, tSat), trC.a);
        vec4 trArm = mix(trAA, trBA, trH);
        diffuseColor.rgb *= mix(1.0, trArm.r, 0.8);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * trArm.g;')
      .replace('#include <normal_fragment_maps>', `
        vec3 trN = mix(texture2D(tAN, trUv).xyz, texture2D(tBN, trUv * 1.3).xyz, trH) * 2.0 - 1.0;
        trN.xy *= tNS;
        vec3 trWN = normalize(vec3(trN.x, trN.z, trN.y));
        normal = normalize((viewMatrix * vec4(trWN, 0.0)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'terrain';
  return mat;
}

// ---- 장면 ----
export function createScene(canvas, { hero: who = 'hero' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  hookShadow(renderer);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const view = createRig(camera);

  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null;
  if (!MOBILE) {
    gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.5, thickness: 1.2, scale: 1.2, samples: 12 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    gtao.blendIntensity = 0.9;
    // 안개 속으로 멀어지면 구석 그늘도 옅어진다 (안 그러면 안개 낀 집 테두리에 검은 점선이 남는다)
    gtao.gtaoMaterial.uniforms.uFogD = { value: 0 };
    gtao.gtaoMaterial.fragmentShader = gtao.gtaoMaterial.fragmentShader.replace('uniform float scale;', 'uniform float scale; uniform float uFogD;').replace('ao = pow(ao, scale);', 'ao = pow(ao, scale); { float fz = viewPos.z * uFogD; ao = mix(1.0, ao, exp(-1.6 * fz * fz)); }');
    // 풀잎·고사리는 그늘 셈에서 빠져 있다: 그 뒤 물건의 그늘이 잎 위에 비치지 않게, 화면에 그려진 거리(알파 칸)가 그늘을 잰 거리보다 가까우면 덮지 않는다
    { const m = gtao.blendMaterial, u = m.uniforms; u.tScene = { value: null }; u.tDepth = { value: gtao.depthTexture }; u.uNF = { value: new THREE.Vector2(camera.near, camera.far) };
      m.fragmentShader = m.fragmentShader.replace('varying vec2 vUv;', 'varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tDepth; uniform vec2 uNF;')
        .replace('gl_FragColor = vec4(mix(vec3(1.), texel.rgb, intensity), texel.a);', 'float z = uNF.x * uNF.y / max(1e-5, uNF.y - (uNF.y - uNF.x) * texture2D(tDepth, vUv).x), q = texture2D(tScene, vUv).a - 1.0; gl_FragColor = vec4(mix(vec3(1.0), texel.rgb, intensity * (1.0 - smoothstep(0.05, 0.22, z - q))), texel.a);');
      const go = gtao.render.bind(gtao); gtao.render = (r, w, rd, ...a) => { u.tScene.value = rd.texture; u.tDepth.value = gtao.depthTexture; go(r, w, rd, ...a); }; }
    // 빛 번짐 판·불꽃·반투명은 그림자 계산에서 뺀다 (안 빼면 검은 네모가 생김)
    gtao.overrideVisibility = function () {
      const cache = this._visibilityCache;
      this.scene.traverse((o) => {
        cache.set(o, o.visible);
        const m = o.material;
        if (o.isPoints || o.isLine || o.isSprite || (m && !Array.isArray(m) && (m.transparent || m.alphaTest || m.isMeshBasicMaterial || o.userData.noAO))) o.visible = false;
      });
    };
    composer.addPass(gtao);
  }
  const focus = new ShaderPass(FocusShader); focus.enabled = false; focus.uniforms.uStep.value = MOBILE ? 0.0098 : 0.0052; composer.addPass(focus);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.6, 0.85);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  // 마을은 빛깔을 칠한 그대로 보여 주는 밝은 화면(만화풍), 광산은 필름 화면. uPaint가 둘 사이를 정한다
  const outP = new OutputPass(), paintU = paintOutput(outP, 0);
  composer.addPass(outP);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffc890, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1536 : 3072, MOBILE ? 1536 : 3072);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const SBOX = MOBILE ? 13 : 16;
  Object.assign(sun.shadow.camera, { left: -SBOX, right: SBOX, top: SBOX, bottom: -SBOX, near: 1, far: 90 });
  // 해(달)를 겨눈다. 그림자 그림의 화소에 맞춰 옮겨, 걸을 때 그림자 가장자리가 일렁이지 않게 한다
  const sR = new THREE.Vector3(), sU = new THREE.Vector3();
  function aimSun(dir, x, z) {
    sR.set(dir.z, 0, -dir.x).normalize(); sU.crossVectors(dir, sR); const k = SBOX * 2 / sun.shadow.mapSize.x, a = Math.round((x * sR.x + z * sR.z) / k) * k, b = Math.round((x * sU.x + z * sU.z) / k) * k, c = x * dir.x + z * dir.z;
    sun.target.position.set(0, 0, 0).addScaledVector(sR, a).addScaledVector(sU, b).addScaledVector(dir, c); sun.position.copy(sun.target.position).addScaledVector(dir, 42);
  }
  // 광부 둘레의 빛 (벽 그림자를 드리운다)
  const aura = new THREE.PointLight(0xffd0a0, 0, 16, 1.3);
  aura.castShadow = true;
  aura.shadow.mapSize.set(MOBILE ? 256 : 512, MOBILE ? 256 : 512);
  aura.shadow.bias = -0.004;
  aura.shadow.normalBias = 0.03;   // 낮은 해상도(휴대폰)에서 두 면 옷감이 제 그림자에 묻혀 새까매지지 않게
  // 광부 허리 등불 빛: 그림자 없이 몸과 발치를 따뜻하게 비춘다 (광산에서만)
  const lampLight = new THREE.PointLight(0xffa860, 0, 5.5, 1.6);
  aura.shadow.camera.near = 0.2;
  scene.add(hemi, sun, sun.target, aura);
  const fireLights = Array.from({ length: MOBILE ? 3 : 4 }, () => { const l = new THREE.PointLight(0xffa35c, 0, 9, 1.5); scene.add(l); return l; });
  const fireTint = (c) => { for (const l of fireLights) l.color.set(c); for (const q of TOR.c.value) q.set(c); };      // 불빛의 빛깔: 갱에서는 덜 붉게 해 바위 빛깔이 살게

  // ---- 소재 불러오기 ----
  const T = {};
  let envVillage = null, envMine = null;
  let progress = 0, ready = false;
  const manager = new THREE.LoadingManager(); manager.setURLModifier(at);
  manager.onProgress = (url, done, total) => { progress = done / total; };
  const texLoader = new THREE.TextureLoader(manager);
  const tex = (url, srgb) => {
    const t = texLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = ANISO;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  for (const [k, name] of Object.entries(TEX_SETS)) {
    const x = name.startsWith('p_') ? 'webp' : 'jpg'; T[k] = { diff: tex(`assets/tex/${name}_diff.${x}`, true), nor: tex(`assets/tex/${name}_nor.${x}`), arm: tex(`assets/tex/${name}_arm.${x}`) };
  }
  const FOL = {};
  for (const k of FOLIAGE) { FOL[k] = tex(`assets/tex/p_fol_${k}.webp`, true); FOL[k].wrapS = FOL[k].wrapT = THREE.ClampToEdgeWrapping; }
  const skyD = createSky({ renderer, MOBILE, manager }); skyD.root.visible = false; scene.add(skyD.root);
  const pmrem = new THREE.PMREMGenerator(renderer);
  new RGBELoader(manager).load(HDRI, (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    envVillage = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
  });
  manager.onLoad = () => {
    // 갱도 안 반사광: 같은 하늘을 어둡게 쓴다 (재질마다 세기를 낮춤)
    envMine = envVillage;
    ready = true;
    worldKey = '';
  };

  // 재질: 주변광 세기를 장소마다 바꾸려고 모두 기억한다
  const allMats = new Set();
  let envK = 1;      // 둘레빛 배율: 나중에 만든 재질도 곧바로 같은 배율을 받는다 (안 그러면 광맥 막장만 벽보다 허옇게 뜬다)
  function track(m, env = m.envMapIntensity ?? 1) { m.userData.env = m.userData.env ?? env; m.envMapIntensity = m.userData.env * envK; m.forceSinglePass = true; allMats.add(m); return m; }      // forceSinglePass: 비치는 두 면짜리를 두 번 그리지 않는다
  function setEnvScale(k) { envK = k; for (const m of allMats) m.envMapIntensity = m.userData.env * k; }
  const cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, torch(track(make()))); return cache.get(key); };
  // 카메라 코앞의 기둥·짐·나뭇가지는 점점이 걷힌다 (uNear: 근접 화면을 그릴 때는 끈다)
  let floorY = () => 0;    // 갱 바닥 높이 (벽 가까이는 솟는다)
  let relicG = null;   // 8층 무너진 갱의 등
  const nearU = { value: 1 }, heroU = { value: new THREE.Vector4(0, 0, 1, 0) }, clearU = { value: 0 };   // heroU: 주인공 몸 자리(화면 점 x·y, 반지름)와 거리 — 그보다 앞을 가린 것은 몸 둘레만 비쳐 보인다
  // clearU: 이야기 화면에서 얼굴보다 앞에 있는 풀·잎은 걷는다 (그 거리)
  function nearFade(m) {
    if (!m || !m.isMeshStandardMaterial || m.userData.nf) return m;
    m.userData.nf = 1;
    const prev = m.onBeforeCompile, k0 = m.customProgramCacheKey, own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r); sh.uniforms.uNear = nearU; sh.uniforms.uHero = heroU;
      if (m.userData.sat && m.map) {   // 튀는 빛깔(나무껍질의 붉은·푸른 비늘)을 평균빛 쪽으로 모은다
        sh.uniforms.uSat = { value: new THREE.Vector4(...m.userData.avg, m.userData.sat) };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSat;').replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 sT = texture2D(map, vMapUv); diffuseColor *= vec4(mix(vec3(dot(sT.rgb, vec3(0.2126, 0.7152, 0.0722))) * uSat.rgb, sT.rgb, uSat.a), sT.a);\n#endif');
      } sh.uniforms.uClear = clearU; const fol = m.userData.fol ? 'if (uClear > 0.0 && length(vViewPosition) < uClear) discard;' : '';
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear; uniform float uClear; uniform vec4 uHero;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${fol}
        if (uNear > 0.0) {
          float nd = length(vViewPosition), nh = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.002;
          if (nd < 1.1 && smoothstep(0.42, 1.05, nd) < nh) discard;
          if (nd < uHero.w) { float hr = length((gl_FragCoord.xy - uHero.xy) * vec2(1.75, 1.0)) / uHero.z; if (0.10 + 0.90 * smoothstep(0.55, 1.05, hr) < nh) discard; }
        }`);
    };
    m.customProgramCacheKey = () => 'nf' + (m.userData.fol ? 'f' : '') + (m.userData.sat && m.map ? 's' : '') + (own ? k0.call(m) : prev.toString().length);
    return m;
  }
  // 그냥 색
  // 빛깔만 다른 재질은 한 식구(fam): 합칠 때(merge.js bake) 빛깔을 정점에 싣고 하얀 쌍둥이(twin) 재질 하나로 그린다
  const kin = (m, fam, make) => { if (m.vertexColors) return m; m.userData.fam = fam; m.userData.twin = () => memo(`V${fam}`, () => nearFade(make())); return m; };
  const B = (color, o = {}) => memo('B' + color + JSON.stringify(o), () => kin(nearFade(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o })), `B${JSON.stringify(o)}`, () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o })));
  // 그림의 평균 빛(선형) + [밝기 몫, 그림 제 빛깔을 따르는 몫]: 준 빛깔이 겉빛이 되고, 갈색·잿빛을 준 나무·돌은 그림의 따뜻한 빛깔을 함께 따른다 (평균은 assets/tex/paint.json)
  const TONE = { leather: [0.082, 0.027, 0.0065, 0.85, 0], rockv: [0.4173, 0.3757, 0.3181, 1, 0.45], planks: [0.3658, 0.2355, 0.1288, 1, 0.55], bark: [0.3433, 0.2175, 0.1348, 1, 0.55], oak: [0.3087, 0.2486, 0.1632, 1, 0.55], rings: [0.4055, 0.2706, 0.1334, 1, 0.55], cutwood: [0.3469, 0.2378, 0.1319, 1, 0.55], clay: [0.8608, 0.7716, 0.608, 1, 0.35], shingle: [0.3063, 0.2159, 0.1511, 1, 0.5], tile: [0.4785, 0.1887, 0.085, 1, 0.7], scale: [0.4444, 0.4198, 0.3843, 1, 0], thatch: [0.4333, 0.2896, 0.1048, 1, 0.75], stonewall: [0.4176, 0.3618, 0.2817, 1, 0.5], mud: [0.4584, 0.3091, 0.146, 1, 0.5] };
  const SAT = { leather: 0.4 };   // 스캔 그림의 튀는 빛깔을 평균빛 쪽으로 모은다
  function tone(set, color) {
    const c = new THREE.Color(color), t = TONE[set]; if (!t) return c; const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722, l = lum(c.r, c.g, c.b), hi = Math.max(c.r, c.g, c.b, 1e-4), sat = 1 - Math.min(c.r, c.g, c.b) / hi;
    const own = c.b > c.r || c.g > c.r * 1.06 ? 0 : t[4] * (1 - THREE.MathUtils.smoothstep(sat, 0.62, 0.92)), k = Math.sqrt(l / lum(t[0], t[1], t[2])), m = (x, a) => ((x * 0.86 + l * 0.14) * (1 - own) + a * k * own) * t[3] / a;
    return c.setRGB(m(c.r, t[0]), m(c.g, t[1]), m(c.b, t[2]), THREE.LinearSRGBColorSpace);
  }
  const satOf = (m, set) => { const t = TONE[set]; if (SAT[set] && t) { const l = t[0] * 0.2126 + t[1] * 0.7152 + t[2] * 0.0722; m.userData.sat = SAT[set]; m.userData.avg = [t[0] / l, t[1] / l, t[2] / l]; } return m; };
  // UV로 입히는 질감 (인물 옷 등)
  const U = (set, color, o = {}, repeat = 1) => memo(`U${set}${color}${repeat}${JSON.stringify(o)}`, () => {
    const s = T[set];
    const c = (t) => { const x = t.clone(); x.repeat.set(repeat, repeat); x.needsUpdate = true; return x; };
    const make = (p) => satOf(new THREE.MeshStandardMaterial({ map: c(s.diff), normalMap: c(s.nor), roughnessMap: c(s.arm), aoMap: c(s.arm), aoMapIntensity: 0.8, roughness: 1, ...o, ...p }), set);
    return kin(nearFade(make({ color: tone(set, color) })), `U${set}${repeat}${JSON.stringify(o)}`, () => make({ vertexColors: true }));
  });
  // 나뭇결을 따라 입히는 목재 (mesh()가 grainUV로 결 방향을 잡는다)
  const G = (set, color, kind) => { const m = U(set, color, {}, 1.0001); m.userData.grain = kind; return m; };
  // 월드 좌표 질감 (바위·목재)
  const W = (set, color, scale = 0.7, o = {}, ns = 1) => memo(`W${set}${color}${scale}${ns}${JSON.stringify(o)}`, () => {
    const { moss, ...oo } = o, make = (p) => { const q = triplanar(satOf(new THREE.MeshStandardMaterial({ roughness: 1, ...oo, ...p }), set), T[set], scale, ns); if (moss) q.defines = { ...q.defines, TP_MOSS: 1, ...(moss > 1 ? { MOSS_V: 1 } : {}), MOSS_AT: moss > 1 ? '(vMoss - 0.5) * 1.3' : '0.0' }; return q; }, m = make({ color: tone(set, color) }); return o.vertexColors ? m : kin(nearFade(m), `W${set}${scale}${ns}${JSON.stringify(o)}`, () => make({ vertexColors: true })); });

  // 나무껍질: UV(village.js barkUV: 둘레 u, 밑동부터 잰 길이 v)를 따라 결이 흐른다. 두 자리를 섞어 되풀이를 지우고, 밑동엔 이끼와 흙때, 소나무는 위로 갈수록 붉다
  const Bark = (sp) => memo(`K${sp}`, () => {
    const set = sp === 'oak' ? 'oak' : 'bark', s = T[set], m = new THREE.MeshStandardMaterial({ map: s.diff, normalMap: s.nor, roughness: 1, color: tone(set, { oak: 0x9a8f7c, pine: 0xa08468, fir: 0x8a6f58 }[sp]) });
    m.userData.bark = sp; const u = { kArm: { value: s.arm } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D kArm;')
        .replace('#include <map_fragment>', `
          vec2 kU = vMapUv, kV = vec2(kU.x + 0.37, kU.y * 0.61 + 0.31);
          float kw = 0.5 + 0.5 * sin(kU.y * 2.9 + sin(kU.x * 6.2832) * 1.3 + sin(kU.y * 1.13) * 2.0);
          vec3 kA = texture2D(map, kU).rgb, kB = texture2D(map, kV).rgb; const vec3 kL = vec3(0.2126, 0.7152, 0.0722);
          kw = clamp((kw - 0.5) * 3.0 + 0.5 + (dot(kB, kL) - dot(kA, kL)) * 4.0, 0.0, 1.0);
          vec3 kC = mix(kA, kB, kw), kR = mix(texture2D(kArm, kU).rgb, texture2D(kArm, kV).rgb, kw); float kl = dot(kC, kL);
          diffuseColor.rgb *= kC * mix(1.0, kR.r, 0.8);
          ${sp === 'pine' ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.27, 0.12) * (0.35 + 2.6 * kl), smoothstep(3.2, 6.2, kU.y + sin(kU.x * 6.2832 + kU.y) * 0.5) * 0.62);' : ''}
          float kM = (1.0 - smoothstep(0.02, 0.9, kU.y + sin(kU.x * 12.566 + 1.7) * 0.16 + sin(kU.x * 6.2832 + kU.y * 3.0) * 0.20));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.27, 0.045) * (0.35 + 2.6 * kl), kM * 0.62) * mix(0.62, 1.0, smoothstep(-0.06, 0.24, kU.y));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;')
        .replace('#include <normal_fragment_maps>', 'vec3 mapN = mix(texture2D(normalMap, kU).xyz, texture2D(normalMap, kV).xyz, kw) * 2.0 - 1.0; mapN.xy *= normalScale * 0.65; normal = normalize(tbn * mapN);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.3; material.specularF90 = 0.3;');
    };
    m.customProgramCacheKey = () => 'bark' + sp; return nearFade(m);
  });

  let world = new THREE.Group();
  scene.add(world);
  let worldKey = '';
  let fires = [], pendingFires = [];
  let wallMesh = null, wallItems = [];
  let mode = 'village';
  let lids = [], spinners = [], pulses = [], sky = null;
  let turning = [], smoke = null, musa = null, feastG = null;

  // ---- 모델 꺼내 쓰기 ----
  const model = (key, scale = 1) => { const o = props.get(key).clone(true); o.scale.setScalar(scale); return o; };      // 통·양동이·궤짝·등불·화톳불 자리 (props.js)
  const stones = new Map();
  function boulder(i, scale = 1, mat = null) {      // 칠한 돌덩이 여섯 가지 (mat: 굴 속은 이끼 없이 그 층의 바위로)
    const k = i % 6; if (!stones.has(k)) { const q = crag(1, 300 + k, MOBILE ? 3 : 4, 9); q.scale(1.15, 0.80 + (k % 3) * 0.10, 0.95); q.computeVertexNormals(); q.userData.keep = 1; stones.set(k, q); }
    const g = new THREE.Group(), out = mesh(stones.get(k), mat || cliffM([0xa89e90, 0xb4aa9a, 0x9c958c][k % 3])); out.scale.setScalar(scale); out.position.y = 0.42 * scale; g.add(out); return g;
  }

  // ---- 불 ----
  // 불꽃: 카메라를 보는 얇은 판에 치솟는 불길을 그린다
  const flameGeo = new THREE.PlaneGeometry(1, 1.5); flameGeo.translate(0, 0.70, 0); flameGeo.userData.keep = true;
  const flameU = { value: 0 }, flameMat = new THREE.ShaderMaterial({ forceSinglePass: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: flameU, uNear: nearU },
    vertexShader: 'varying vec2 vU; varying float vP; varying float vK; uniform float uNear; void main() { vU = uv; vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 d = cameraPosition.xz - c.xz; d /= max(length(d), 1e-3); float s = length(modelMatrix[1].xyz); vP = fract(c.x * 3.17 + c.z * 7.31) * 40.0; vec3 w = c.xyz + vec3(d.y, 0.0, -d.x) * position.x * s + vec3(0.0, position.y * s, 0.0) + vec3(d.x, 0.0, d.y) * 0.05 * s; vK = mix(1.0, smoothstep(0.55, 1.15, distance(cameraPosition, c.xyz)), uNear); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `varying vec2 vU; varying float vP; varying float vK; uniform float uT;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float t = uT * 1.55 + vP, y = vU.y; vec2 p = vec2(vU.x - 0.5, y);
        p.x += (n(vec2(y * 2.4 - t * 1.6, vP)) - 0.5) * 0.42 * y + (n(vec2(y * 6.0 - t * 2.9, vP + 5.0)) - 0.5) * 0.16 * y;
        float a = n(vec2(p.x * 5.0 + vP, y * 3.4 - t * 2.1)) * 0.62 + n(vec2(p.x * 11.0, y * 7.0 - t * 3.6)) * 0.38;
        float w = 0.40 * pow(max(0.0, 1.0 - y), 0.62) * smoothstep(-0.06, 0.16, y), f = 1.0 - abs(p.x) / max(w, 0.002);
        f = f * 0.95 + (a - 0.52) * 1.75 * (0.30 + y * 0.95) - y * 0.12; float k = smoothstep(0.02, 0.40, f) * smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.34, 0.46, abs(vU.x - 0.5)));
        vec3 c = mix(vec3(0.95, 0.14, 0.015), vec3(1.0, 0.46, 0.07), smoothstep(0.08, 0.55, f)); c = mix(c, vec3(1.0, 0.82, 0.42), smoothstep(0.50, 1.05, f) * (1.0 - y * 0.75));
        gl_FragColor = vec4(c * 2.3, k * 0.92 * vK);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  function makeFire(size = 1, power = 1) {
    const g = new THREE.Group();
    const outer = glowSprite(0xff6a20, 0.9 * size, 0.34); outer.position.y = 0.16 * size;
    const core = new THREE.Mesh(flameGeo, flameMat); core.scale.setScalar(0.30 * size); core.renderOrder = 3;
    g.add(outer, core);
    g.userData.live = true;
    pendingFires.push({ obj: g, get night() { return !!g.userData.night; }, outer, core, size, power, phase: Math.random() * 10 });
    return g;
  }
  function settleFires() {
    world.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    fires = pendingFires.map((f) => { f.obj.getWorldPosition(v); const o = f.obj.userData.off || [0, 0]; return { ...f, x: v.x + o[0], y: v.y + 0.2, z: v.z + o[1] }; });
    pendingFires = [];
  }

  // 빛줄기: 가장자리로 갈수록, 아래로 갈수록 옅다. 카메라가 가까우면 사라진다
  function lightShaft(r0, r1, h, color, k) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: { c: { value: new THREE.Color(color) }, k: { value: k } },
      vertexShader: 'varying vec3 vN, vP; varying float vH; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; vN = normalMatrix * normal; vH = uv.y; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 vN, vP; varying float vH; void main() { float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(c, k * f * f * f * smoothstep(0.0, 0.7, vH) * smoothstep(0.8, 2.2, length(vP))); }' });
    const q = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 32, 1, true), m); q.userData.live = true; return q;
  }

  // ---- 광석 덩이 ----
  // 광석 덩이 = 통바위 벽에 드러난 광맥 면. 채굴 화면과 같은 막장(previewFace: 광맥·모암·무른 광물)을 작게 그린다
  const NICHE = 0.66;   // 광맥 면은 벽 안쪽으로 파고든 막장(벽 경계 0.5 + 0.16)
  // 바위마다 [벽 빛깔, 바닥 빛깔, 채도, 둘레 밝기]
  const wallTint = new THREE.Color(0xc8b8a8), rockU = rockUniforms(THREE), STRATA = { limestone: [0xb6a490, 0x9c948c, 1, 4.2], schist: [0xa8a294, 0x928c7e, 0.45, 3.6], granite: [0xb0aaa4, 0x98938c, 0.35, 3.3], marble: [0xc2beb6, 0x9c988f, 0.30, 3.0] }; let wallSat = 1;
  const PM = 0.7, PX = MOBILE ? 36 : 48, PY = MOBILE ? 28 : 36;   // 면 둘레(면 좌표 m), 그물 (축척 PS는 seam.mjs)
  // 굴 벽을 따라가는 광맥 띠: 벽과 같은 바위에 광맥을 덧그린다. runs = 자리마다 띠가 나서는 두 끝 [왼쪽 높이, 반폭, 오른쪽 높이, 반폭] (면 m, 반폭 0 = 나서지 않음)
  const runs = new Map(), faceOf = (n) => (n.face && n.face.lumps ? n.face : previewFace(n));
  function bandMat(type, over) { const m = W('rock', 0xffffff, 0.45, { vertexColors: true, name: `band_${type}${over ? '^' : ''}`, ...(over ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } : {}) }, 1.5); if (!m.userData.band) { if (over) m.defines = { ...m.defines, VEIN_OVER: 1 }; bandShader(m, m.userData.band = bandUniforms(THREE), rockU); } setBand(m.userData.band, ORES[type], wallTint, oreTex(type, ANISO)); m.userData.tp.tpSat.value = wallSat; return m; }
  // skin: 면 둘레가 이어 붙을 굴 겉 (정점마다 벽 쪽 거리, 없으면 뒤로 휘어 묻힌다)
  function patchAttrs(geo, f, skin = null, run = null) {
    const pos = geo.attributes.position, col = geo.attributes.color;
    const A = geo.attributes, Wd = FACE.w, Hd = FACE.h;
    for (let i = 0; i < pos.count; i++) {
      const ix = i % (PX + 1), iy = (i / (PX + 1)) | 0;
      const x = (ix / PX) * (Wd + 2 * PM) - PM, y = (iy / PY) * (Hd + 2 * PM) - PM;
      const inside = x >= 0 && x <= Wd && y >= 0 && y <= Hd;
      const ci = faceCell(x, y);
      const d = inside ? f.d[ci] : 0, c = inside ? f.c[ci] : 0;
      const ex = Math.max(0, -x, x - Wd), ey = Math.max(0, -y, y - Hd), e = Math.hypot(ex, ey);
      let z = (faceBase(f, x, y) - FACE.rock + (noise2(x * 5, y * 5, 21) - 0.5) * 0.05 - d) * PS;
      if (skin && !Number.isNaN(skin[i])) { const k = THREE.MathUtils.smoothstep(e, 0, PM * 0.62); z += (skin[i] - z) * k; } else z -= (e * e * 1.6 + e * 0.6) * PS;
      pos.setXYZ(i, (x - Wd / 2) * PS, (Hd - y) * PS + 0.1, z);
      A.aFp.setXY(i, x, y);
      A.aCut.setX(i, Math.min(1, d / 0.015));
      A.aCrack.setX(i, c);
      A.aVein.setX(i, inside ? (d < f.vd - 0.005 ? 1 : 0) : run && run[x < 0 ? 1 : 3] && (x < 0 || x > Wd) ? 1 : 0);
      const sh = (1 - Math.min(0.55, d * 4.2)) * (skin ? 1 - 0.18 * Math.min(1, e / PM) : Math.max(0.55, 1 - e * 0.6));
      col.setXYZ(i, sh, sh, sh);
    }
    for (const k of ['position', 'color', 'aFp', 'aCut', 'aCrack', 'aVein']) A[k].needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  function makeNode(n, map) {
    const o = ORES[n.type];
    const item = ITEMS[o.item];
    const g = new THREE.Group();
    const f = faceOf(n), run = runs.get(n.id);
    let dir = map ? wallDir(map, n) : null;
    const lone = !dir;
    if (lone) dir = [0, -1];
    const geo = new THREE.PlaneGeometry(1, 1, PX, PY);
    const N = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('aFp', new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    for (const k of ['aCut', 'aCrack', 'aVein']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N), 1));
    // 면 둘레를 굴 벽에 이어 붙인다: 가장자리 정점마다 굴 겉까지의 거리를 재 둔다
    let skin = null;
    if (!lone && cave) {
      const q = { x: Math.floor(n.x) + 0.5 + dir[0] * 0.5, z: Math.floor(n.z) + 0.5 + dir[1] * 0.5, dx: dir[0], dz: dir[1] }; skin = new Float32Array(N).fill(NaN);
      const Wd = FACE.w, Hd = FACE.h;
      for (let i = 0; i < N; i++) {
        const ix = i % (PX + 1), iy = (i / (PX + 1)) | 0, x = (ix / PX) * (Wd + 2 * PM) - PM, y = (iy / PY) * (Hd + 2 * PM) - PM; if (x >= 0 && x <= Wd && y >= 0 && y <= Hd) continue;
        // 구멍 바깥 가장자리의 벽을 잰다 (구멍 안쪽이면 바깥으로 밀어 잰다)
        const lx = (x - Wd / 2) * PS, ly = (Hd - y) * PS + 0.1, sx = Math.abs(lx) > 0.5 ? Math.sign(lx) * Math.max(Math.abs(lx), 0.90) : lx, sy = ly > 1.0 ? Math.max(ly, 1.28) : Math.max(ly, 0.05), hole = Math.abs(sx) < 0.88 && sy < 1.26;
        const t = hole ? null : cave.reach(q, -sx, sy); if (t !== null) skin[i] = 0.16 - t - (Math.abs(lx) > 0.78 || ly > 1.17 ? 0.045 : 0);
      }
      // 면에서 둘레로 넘어가는 띠를 고르게 편다 (정점마다 잰 값이 튀어 주름치마처럼 접히지 않게). 맨 바깥 두 줄은 둘레를 따라서만 고른다
      const W1 = PX + 1; for (let r = 0; r < 10; r++) { const old = skin.slice(); for (let i = 0; i < N; i++) { if (Number.isNaN(old[i])) continue; const ix = i % W1, iy = (i / W1) | 0, sd = Math.min(ix, PX - ix), rim = Math.min(sd, iy), k = rim < 2 ? 0.45 : Math.min(1, (rim - 1) / 3) * 0.7, along = rim < 2 ? (sd < 2 && iy < 2 ? null : iy < 2 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]]) : [[-1, 0], [1, 0], [0, -1], [0, 1]]; if (!along) continue; let a = 0, m = 0; for (const [u, v] of along) { const x = ix + u, y = iy + v; if (x < 0 || y < 0 || x > PX || y > PY) continue; const q0 = old[y * W1 + x]; if (!Number.isNaN(q0)) { a += q0; m++; } } if (m) skin[i] = old[i] * (1 - k) + a / m * k; } }
    }
    patchAttrs(geo, f, skin, run);
    const mat = triplanar(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true }), T.rock, 0.45, 1.0);
    mat.userData.tp.tpSat.value = wallSat;
    mat.userData.face = faceUniforms(THREE);
    setFace(mat.userData.face, f, o, HOSTS, FACE.w, oreTex(n.type, ANISO), run);
    const fu = mat.userData.face;
    fu.uFH.value = FACE.h; fu.uHostMix.value = 0.22; fu.uTint.value.copy(wallTint);
    faceShader(mat, fu, 'tpfaceW', rockU);
    torch(track(mat, 1));
    const patch = mesh(geo, mat);
    g.add(patch);
    if (lone) {
      // 벽이 없는 옛 자리: 바닥에서 솟은 통바위 기둥에 드러난 광맥
      const pillar = mesh(lumpy(0.55, MOBILE ? 2 : 3, n.id, 0.15), W('rock', 0xb0a498, 0.45, {}, 1.4), 0, 1.1, -0.45);
      pillar.scale.set(1.25, 2.1, 0.8);
      g.add(pillar);
    }
    const cx = Math.floor(n.x) + 0.5, cz = Math.floor(n.z) + 0.5;
    g.position.set(cx + dir[0] * (lone ? 0 : NICHE), 0, cz + dir[1] * (lone ? 0 : NICHE));
    g.rotation.y = Math.atan2(-dir[0], -dir[1]);
    g.userData = { nodeId: n.id, wobble: 0, maxHp: n.hp, size: n.big ? 1.3 : 1, patch, skin, run, f, nug: [], oreMat: null, open: 0, shown: -1, key: f.rem };
    return g;
  }

  // ---- 주인공 (hero.js: 사람 모형·몸짓·연장) ----
  const hero = createHero({ scene, T, lamp: lampLight });
  // 발 딛는 높이 (그리기만): 짓는 집의 기단, 대장간 바닥돌
  let heroY = 0; const standAt = (x, z) => { const s = lastS; if (!s || inRoom(x, z)) return 0; if (s.where !== 'village') return Math.max(0, floorY(x, z)); const h = s.house; if (h && h.stage > 1 && !h.done && Math.abs(x - HOUSE.x) < HOUSE.w / 2 + 0.14 && Math.abs(z - HOUSE.z) < HOUSE.d / 2 + 0.14) return 0.34; return Math.abs(x - 18.5) < 1.6 && Math.abs(z - 8) < 1.2 ? 0.10 : home.over(x, z); };
  const folk = createFolk({ scene, gear: hero.gear, MOBILE }); let workFn = null; const heroHead = new THREE.Vector3();
  folk.onHit = (kind, p, d) => { if (d < 16) { if (kind === 'anvil') sparkle(p.x, p.y, p.z, 0xffb050, 9, 0.6); else if (kind === 'wood') burst(p.x, p.y, p.z, 0xc8a06a, 5, 0.4, 'chip'); else if (kind === 'stone') { burst(p.x, p.y, p.z, 0xa8a094, 6, 0.3); puff(p.x, p.y - 0.05, p.z, 0xa8a094, 0.16, 0.16, 0.7); } else burst(p.x, 0.05, p.z, 0x5a4630, 4, 0.3, 'soil'); } workFn && workFn(kind, p.x, p.z, d); };
  scene.add(lampLight);
  manager.itemStart('hero');
  hero.onLook = (r) => r.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) track(m, m.envMapIntensity ?? 1); }); let suit = null;   // suit: 갈아입을 모형의 셰이더가 다 되기를 기다린다
  hero.load(who).then(() => hero.onLook(hero.root)).catch((e) => console.error('사람 모형', e)).finally(() => manager.itemEnd('hero'));
  let built = false, shOdd = false;
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---- 광맥 반짝임·표시 ----
  let glintT = 0;
  const starTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,250,235,.9)'); g.addColorStop(0.3, 'rgba(255,230,190,.12)'); g.addColorStop(1, 'rgba(255,220,170,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); for (const [w, h] of [[64, 2.2], [2.2, 64]]) { const l = x.createLinearGradient(32 - w / 2, 32 - h / 2, 32 + (w > h ? w / 2 : 0), 32 + (h > w ? h / 2 : 0)); l.addColorStop(0, 'rgba(255,245,225,0)'); l.addColorStop(0.5, 'rgba(255,250,240,.9)'); l.addColorStop(1, 'rgba(255,245,225,0)'); x.fillStyle = l; x.fillRect(32 - w / 2, 32 - h / 2, w, h); } return new THREE.CanvasTexture(c); })();
  const glints = Array.from({ length: 5 }, () => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); q.visible = false; q.userData = { t: 0, k: 1 }; scene.add(q); return q; });
  function glintAt(m, k) {
    if (!m || !m.userData.patch) return; const geo = m.userData.patch.geometry, F0 = geo.attributes.aFp, V = geo.attributes.aVein, P0 = geo.attributes.position, f = m.userData.f, q = glints.find((x) => x.userData.t <= 0); if (!q) return;
    for (let i = 0; i < 40; i++) { const j = Math.floor(Math.random() * V.count); const u = F0.getX(j); if (V.getX(j) < 0.5 || u < 0 || u > FACE.w || !f || !(veinAt(f, F0.getX(j), F0.getY(j)) > 0.3)) continue; q.position.fromBufferAttribute(P0, j); q.position.z += 0.035; m.localToWorld(q.position); q.userData.t = 1; q.userData.k = k * (0.7 + Math.random() * 0.6); return; }
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 24), new THREE.MeshBasicMaterial({ color: 0xd8c8a0, transparent: true, opacity: 0.6, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  const nodeMeshes = new Map();

  // ---- 파편·불똥·불티 ----
  const MAX_P = 400, MAX_S = 200, MAX_E = 140;
  const parts = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.045, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), MAX_P);
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), MAX_S);   // 불똥: 날아가는 쪽으로 길게 누운 실낱
  for (const im of [parts, sparks]) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); }
  parts.castShadow = true;
  const P = [], SP = [];
  const UPV = new THREE.Vector3(0, 1, 0), tmpC2 = new THREE.Color(), tmpM = new THREE.Matrix4(), tmpC = new THREE.Color(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
  for (let i = 0; i < MAX_P; i++) parts.setColorAt(i, tmpC.set(0xffffff));
  for (let i = 0; i < MAX_S; i++) sparks.setColorAt(i, tmpC.set(0xffffff));
  const emberPos = new Float32Array(MAX_E * 3);
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embersPts = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: GLOW, color: new THREE.Color(0xff8a30).multiplyScalar(2.5), size: 0.034, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  embersPts.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', 'gl_PointSize = -mvPosition.z < 0.7 ? 0.0 : min(gl_PointSize, 9.0);\n#include <fog_vertex>'); };
  embersPts.frustumCulled = false;
  scene.add(embersPts);
  const EM = Array.from({ length: MAX_E }, () => ({ life: 0 }));

  // 튀는 조각: 돌 = 모난 부스러기, chip = 얇은 도끼밥(땅에 한동안 남는다), soil = 흙알, straw = 짚, leaf = 너울거리며 지는 잎. n 배수·크기·꼴·머무는 초·공기에 뜨는 빠르기
  const KIND = { slab: [1, 1.0, [1.2, 0.20, 0.60], 9, 0], stone: [1.5, 0.42, [1, 0.8, 0.9], 1.2, 0], chip: [1.8, 0.52, [1.15, 0.17, 0.5], 6, 0], soil: [2.4, 0.24, [1, 0.85, 1], 1.0, 0], crumb: [3.4, 0.062, [1, 0.8, 0.95], 0.55, 0], straw: [2.0, 0.62, [1.7, 0.07, 0.07], 3, 1.6], leaf: [1, 0.55, [0.9, 0.05, 0.6], 4, 0.75] };
  function burst(x, y, z, color, n, power = 1, kind = 'stone', dir = null) {      // dir = 주로 튀는 쪽(라디안, x→z)
    const [m, size, f, T, slow] = KIND[kind]; n = Math.round(n * m);
    for (let i = 0; i < n; i++) {
      if (P.length >= MAX_P) P.shift();
      const a = dir == null ? Math.random() * Math.PI * 2 : dir + (Math.random() + Math.random() - 1) * 1.5, up = 1.5 + Math.random() * 2.5, w = 0.6 + Math.random() * 1.8;
      P.push({ x, y, z, vx: Math.cos(a) * w * power, vy: up * power, vz: Math.sin(a) * w * power, life: T * (0.7 + Math.random() * 0.6), color, sh: 0.78 + Math.random() * 0.4, s: size * (0.45 + Math.random() * 1.1), f, slow, rx: Math.random() * 6, ry: Math.random() * 6 });
    }
  }
  // 옅은 먼지: 부풀며 사라지는 결 있는 판 몇 장 (그때의 바깥 빛만큼 밝다)
  const puffs = [], PUFF_N = MOBILE ? 12 : 22; let lum = 1;
  function puff(x, y, z, color, size, k = 0.22, T = 1) {
    if (!puffs.length) for (let i = 0; i < PUFF_N; i++) { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.puffTex(), transparent: true, opacity: 0, depthWrite: false })); q.visible = false; q.userData = { t: 1, T: 1, c: new THREE.Color() }; q.renderOrder = 2; scene.add(q); puffs.push(q); }
    let b = puffs[0]; for (const q of puffs) if (q.userData.t / q.userData.T > b.userData.t / b.userData.T) b = q; const a = Math.random() * 6.283, u = b.userData;
    u.t = 0; u.T = T * (0.8 + Math.random() * 0.4); u.size = size; u.k = k; u.vx = Math.cos(a) * size * 0.5; u.vz = Math.sin(a) * size * 0.5; u.vy = size * 0.25; u.c.set(color); b.position.set(x, y + size * 0.3, z); b.material.rotation = a; b.visible = true;
  }
  function stepPuffs(dt) {
    for (const q of puffs) { if (!q.visible) continue; const u = q.userData; u.t += dt; const f = u.t / u.T; if (f >= 1) { q.visible = false; continue; } const e = (1 - f) * dt; q.position.x += u.vx * e; q.position.y += u.vy * e; q.position.z += u.vz * e; q.scale.setScalar(u.size * (0.45 + 1.1 * Math.sqrt(f))); q.material.opacity = u.k * Math.min(1, f * 9) * Math.pow(1 - f, 1.4); q.material.color.copy(u.c).multiplyScalar(lum); }
  }
  function sparkle(x, y, z, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      if (SP.length >= MAX_S) SP.shift();
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2;
      SP.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * 3.2 * power, vy: (1 + Math.sin(e) * 3) * power, vz: Math.sin(a) * Math.cos(e) * 3.2 * power, life: 0, full: 0, w: 0.0022 + Math.random() * 0.0028, color }); const q = SP[SP.length - 1], k = 0.35 + Math.random() * 0.9; q.vx *= k; q.vy *= 0.5 + k * 0.5; q.vz *= k; q.life = q.full = 0.25 + Math.random() * Math.random() * 0.7;
    }
  }
  function stepParts(dt, px, pz) {
    for (const p of P) {
      if (p.life -= dt, p.lie) continue;
      p.vy -= 12 * dt; if (p.slow) { const d = Math.exp(-2.6 * dt); p.vx *= d; p.vz *= d; if (p.vy < -p.slow) { p.vy = -p.slow; p.x += Math.sin(p.life * 5 + p.ry) * 0.25 * dt; } }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += dt * 8; p.ry += dt * 6; const fl = 0.045 * p.s * p.f[1] + 0.004;
      if (p.y < fl) { p.y = fl; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; if (Math.abs(p.vy) < 0.35) { p.lie = 1; p.rx = p.f[1] < 0.5 ? 0 : p.rx; } }      // 내려앉으면 납작하게 눕는다
    }
    for (let i = P.length - 1; i >= 0; i--) if (P[i].life <= 0) P.splice(i, 1);
    const nP = Math.min(P.length, MAX_P); parts.visible = nP > 0; parts.count = nP;
    for (let i = 0; i < nP; i++) {
      const p = P[i];
      if (p) {
        const s = p.s * Math.min(1, p.life * 3);
        tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.setFromEuler(tmpE.set(p.rx, p.ry, 0)), tmpS.set(s * p.f[0], s * p.f[1], s * p.f[2]));
        parts.setColorAt(i, tmpC.set(p.color).multiplyScalar(p.sh));
      } else tmpM.makeScale(0, 0, 0);
      parts.setMatrixAt(i, tmpM);
    }
    if (nP) parts.instanceMatrix.needsUpdate = parts.instanceColor.needsUpdate = true;
    for (const p of SP) {
      p.vy -= 9 * dt; const dr = Math.exp(-dt * 1.6); p.vx *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const fl = 0.008;
      if (p.y < fl) { p.y = fl; p.vy *= -0.32; p.vx *= 0.55; p.vz *= 0.55; p.life -= 0.06; }
      p.life -= dt;
    }
    for (let i = SP.length - 1; i >= 0; i--) if (SP[i].life <= 0) SP.splice(i, 1);
    const nS = Math.min(SP.length, MAX_S); sparks.visible = nS > 0; sparks.count = nS;
    for (let i = 0; i < nS; i++) {
      const p = SP[i];
      if (p) {
        // 식으면서 노랑 → 주황 → 검붉음, 코앞에서는 사라진다
        const h = Math.min(1, p.life / p.full), v = Math.hypot(p.vx, p.vy, p.vz), near = Math.min(1, Math.max(0, (Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z) - 0.45) * 1.6)), w = p.w * (0.45 + 0.55 * h) * near;
        tmpV.set(p.vx, p.vy, p.vz).multiplyScalar(1 / (v || 1)); tmpQ.setFromUnitVectors(UPV, tmpV);
        tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ, tmpS.set(w, near * Math.min(0.055, w + v * 0.011), w));
        sparks.setColorAt(i, tmpC.set(p.color).lerp(tmpC2.setRGB(1, 0.16, 0.02), 1 - h).multiplyScalar(1.2 + 6 * h * h));
      } else tmpM.makeScale(0, 0, 0);
      sparks.setMatrixAt(i, tmpM);
    }
    if (nS) sparks.instanceMatrix.needsUpdate = sparks.instanceColor.needsUpdate = true;
    const near = fires.filter((f) => !f.night && (f.x - px) ** 2 + (f.z - pz) ** 2 < 220);
    for (let i = 0; i < MAX_E; i++) {
      const e = EM[i];
      if (e.life <= 0 && near.length && Math.random() < dt * 3) {
        const f = near[Math.floor(Math.random() * near.length)];
        Object.assign(e, { x: f.x + (Math.random() - 0.5) * 0.2 * f.size, y: f.y, z: f.z + (Math.random() - 0.5) * 0.2 * f.size, vy: 0.5 + Math.random() * 0.8, life: 1.2 + Math.random() * 1.6, ph: Math.random() * 6 });
      }
      if (e.life > 0) {
        e.life -= dt;
        e.y += e.vy * dt;
        e.x += Math.sin(e.ph + e.life * 3) * dt * 0.3;
        e.z += Math.cos(e.ph + e.life * 2) * dt * 0.3;
        emberPos[i * 3] = e.x; emberPos[i * 3 + 1] = e.life > 0 ? e.y : -99; emberPos[i * 3 + 2] = e.z;
      } else emberPos[i * 3 + 1] = -99;
    }
    emberGeo.attributes.position.needsUpdate = true;
  }

  // ---- 공통 소품 ----
  // 원석 더미: 채굴 화면과 같은 덩이 모형을 한 도형으로 모은다 (진열 상자·수레)
  function orePile(type, seed = 0, { n = 9, w = 0.34, d = 0.30, r0 = 0.052, p = 0.82 } = {}) {
    const g = new THREE.Group(), r = rng(500 + seed * 37), A = {}, m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), o3 = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const R0 = r0 * (0.72 + r() * 0.55), L = makeLumpModel(T, type, { r: 1, p, seed: seed * 20 + i + 1, detail: 2 }); const lay = i < n * 0.68 ? 0 : 1, a = i * 2.4, q = lay ? 0.36 : 1;
      o3.position.set(Math.cos(a) * w * 0.42 * Math.sqrt((i % 7 + 0.5) / 7) * q, R0 * 0.7 + lay * r0 * 1.1, Math.sin(a) * d * 0.42 * Math.sqrt((i % 7 + 0.5) / 7) * q); o3.rotation.set(r() * 6, r() * 6, r() * 6); o3.scale.setScalar(R0); o3.updateMatrix(); L.updateMatrixWorld(true);
      L.traverse((o) => {
        if (!o.isMesh) return; const at = o.geometry.attributes, k0 = at.aG ? 'g' : 'b', t = (A[k0] ||= { mat: at.aG ? gemMat(type) : lumpMat(T, type, 0x9c9088, 2.4), q: {} }).q; m4.multiplyMatrices(o3.matrix, o.matrixWorld); nm.getNormalMatrix(m4);
        for (const name of at.aG ? ['position', 'normal', 'aG', 'aE', 'aX', 'aY'] : ['position', 'normal', 'aOre']) {
          const B = at[name], z = (t[name] ||= { a: [], n: B.itemSize }).a;
          for (let k = 0; k < B.count; k++) { if (B.itemSize === 3) { v.fromBufferAttribute(B, k); if (name === 'position') v.applyMatrix4(m4); else v.applyMatrix3(nm).normalize(); z.push(v.x, v.y, v.z); } else for (let c = 0; c < B.itemSize; c++) z.push(B.array[k * B.itemSize + c]); }
        }
        o.geometry.dispose();
      });
    }
    for (const { mat, q } of Object.values(A)) { const G0 = new THREE.BufferGeometry(); for (const [name, { a, n }] of Object.entries(q)) G0.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); const M0 = new THREE.Mesh(G0, mat); M0.castShadow = M0.receiveShadow = true; M0.userData.live = M0.userData.still = true; g.add(M0); }
    return g;
  }
  const wood = (c = 0x9a8270) => G('cutwood', c, 'beam');
  const bark = (c = 0xa09080) => G('bark', c, 'bark');
  const ironM = () => W('metal', 0x8c867e, 1.2, { metalness: 0.38, roughness: 0.62 });
  const stone = (c = 0xb0a898) => W('rockv', c, 0.45, {}, 1.0);
  const cliffM = (c) => W('rockv', c, 0.24, { moss: 1 }, 0.9);      // 벼랑: 붓 자국이 큼직하고, 위를 보는 면엔 풀과 이끼가 앉는다
  // 숲·통나무·집 짓기
  const home = createHomeScene({ THREE, T, mesh, W, B, U, lumpy, makeFire, glow: glowSprite, FOL, sign: () => kit.stakeSign('coin', 3), coals: (w, d, n) => kit.coalBed(w, d, n), house: (o) => kit.house(o), beam: () => kit.M.beam(), stoneWall: () => kit.M.wall(), plaster: (c) => kit.M.plaster(c), strut: (...a) => kit.strut(...a), stick: () => bark(0x9a8060), shaving: () => kit.M.cloth(0xe0c48c),
    yard: (w, d) => [[kit.woodpile(1.1), w / 2 + 0.42, -0.3, Math.PI / 2], [model('barrel', 0.8), w / 2 - 0.35, d / 2 + 0.42, 0.4], [kit.sack(7, 0x9c8458), w / 2 + 0.02, d / 2 + 0.50, 1]], folMat: (k, o) => kit.folMat(k, o), Bark, oakCrown: (r, o) => kit.oakCrown(r, o), MOBILE, smokes: (p, o) => kit.smokes(p, o), lum: () => lum, bake: (g) => kit.bake(g, 1e6, true), onTreeDown: (t) => treeDown(t), burst, puff });
  home.root.visible = false;
  scene.add(home.root);
  const woods = createWoodKit({ THREE, mesh, U, B, Bark, bake: (g) => kit.bake(g, 1e6, true), foldShadow, logMesh: home.logMesh, sawdust: home.sawdust, dust: () => W('trail', 0xf2e6c8, 5), litter: home.litter, puff, MOBILE });      // 장작터
  woods.root.visible = false; scene.add(woods.root);
  let cook = null, cookFire = null;      // 한데솥 부엌 (cookkit.js)
  let yard = null;      // 길쌈 마당 (loomkit.js)
  let herbs = null, herbSeed = null, groundMesh = null, holeMatV = null, pitMatV = null;      // 산나물·버섯·뿌리 (herbs.js). 마을을 지을 때 만든다
  // 나무가 땅에 닿는다: 흙먼지·땅울림
  function treeDown(t) {
    const L = t.h * 0.75;
    for (let k = 0.3; k <= 1; k += 0.14) {
      const x = t.x + Math.cos(t.dir) * L * k, z = t.z + Math.sin(t.dir) * L * k;
      if (k > 0.4) { burst(x, 0.5, z, t.sp === 'oak' ? 0x4c6a24 : 0x3a5426, 9, 0.8, 'leaf'); burst(x, 0.9, z, 0x5c7a2c, 6, 0.6, 'leaf'); } else burst(x, 0.1, z, 0x5a4630, 5, 0.7, 'soil');
      puff(x, 0.05, z, 0x9a8a6c, 0.55 + k * 0.7, 0.34, 1.7);
    }
    view.shake = 1.4;
  }
  function torchPost(h = 1.7) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, h, 8), bark(), 0, h / 2, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.14, 10, 1, true), ironM(), 0, h + 0.02, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.17, 9), B(0x1c1612, { roughness: 1 }), 0, h + 0.05, 0));      // 송진 먹인 천을 감은 머리: 낮에는 꺼져 있다
    const f = makeFire(0.8); f.userData.night = true;
    f.position.y = h + 0.05;
    g.add(f);
    return g;
  }
  function brazier() {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const leg = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), ironM(), Math.cos(i * 2.1) * 0.18, 0.38, Math.sin(i * 2.1) * 0.18);
      leg.rotation.set(Math.sin(i * 2.1) * 0.25, 0, -Math.cos(i * 2.1) * 0.25);
      g.add(leg);
    }
    g.add(mesh(new THREE.CylinderGeometry(0.3, 0.16, 0.22, 14, 1, true), W('metal', 0x5a5450, 1.2, { metalness: 0.75, side: THREE.DoubleSide }), 0, 0.85, 0));
    g.add(mesh(new THREE.CircleGeometry(0.245, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a10).multiplyScalar(2), toneMapped: false }), 0, 0.9, 0, false).rotateX(-Math.PI / 2));
    const f = makeFire(1.4);
    f.position.y = 0.92;
    g.add(f);
    return g;
  }
  function hangingLantern(power = 0.9) {
    const g = new THREE.Group();
    const l = model('lantern', 0.7);
    g.add(l);
    const f = makeFire(0.4, power);
    f.position.y = 0.12;
    g.add(f);
    return g;
  }

  // ---- 갱의 세간 ----
  const rod = (g, a, b, r0, r1, mat, seg = 7) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), q = mesh(new THREE.CylinderGeometry(r1, r0, D.length(), seg), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); g.add(q); return q; };
  // 쇠기름 등잔. I 불빛 세기, off 불빛을 벽에서 떼어 놓을 만큼, hung: 바위틈에 박은 쇠못에 건다
  function tallowLamp(I, off = null, hung = false) {
    const g = new THREE.Group(), l = model('tallow', 0.80), f = makeFire(0.20, I / 1.4), z = hung ? 0.085 : 0, y = hung ? -0.186 : 0; l.position.set(0, y, z); f.position.set(0, y + 0.034, z + 0.066); f.userData.off = off; g.add(l, f);
    if (hung) { rod(g, [0, -0.012, -0.05], [0, 0.012, 0.105], 0.0075, 0.0055, ironM(), 6); g.add(mesh(new THREE.BoxGeometry(0.018, 0.018, 0.010), ironM(), 0, 0.013, 0.108)); }
    return g;
  }
  // 동발: 기둥 둘에 갓나무를 얹은 틀 둘, 그 위에 길 따라 널을 걸치고 한쪽 벽은 통나무로 막는다 (아그리콜라 『금속에 관하여』 5권의 갱목)
  // fit(z) = 그 자리의 굴에 맞춘 치수 { l, r 바닥에서 벽까지, lt, rt 머리에서 벽까지, top 보 밑 높이 } (벽이 위로 갈수록 안으로 기울어 기둥도 기댄다)
  function timbering(r, lamp, fit) {
    const g = new THREE.Group(), tim = wood(0x8a7060), dark = wood(0x75604f), Z = 0.44, F = [fit(-Z), fit(Z)], side = r() < 0.5 ? -1 : 1, lerp = THREE.MathUtils.lerp;
    F.forEach((f, i) => {
      const z = i ? Z : -Z, wide = f.lt + f.rt, R = 0.070 + 0.012 * wide;
      for (const s of [-1, 1]) { const x0 = s * (s < 0 ? f.l : f.r), x1 = s * (s < 0 ? f.lt : f.rt); rod(g, [x0, f.y - 0.05, z], [x1, f.top + 0.02, z + (r() - 0.5) * 0.04], 0.092, 0.074, tim, 9); const w = mesh(new THREE.BoxGeometry(0.12, 0.05, 0.11), dark, x1 * 0.72, f.top + R * 2 + 0.012, z); w.rotation.z = s * 0.14; g.add(w); }
      rod(g, [-f.lt - 0.15, f.top + R, z], [f.rt + 0.15, f.top + R + (r() - 0.5) * 0.03, z], R * 1.04, R * 0.96, tim, 9);
    });
    const lt = Math.min(F[0].lt, F[1].lt), rt = Math.min(F[0].rt, F[1].rt), n = Math.max(3, Math.round((lt + rt) / 0.30)), ty = (i) => F[i].top + 0.14 + 0.024 * (F[i].lt + F[i].rt);
    for (let i = 0; i < n; i++) { const x = lerp(-lt * 0.92, rt * 0.92, (i + 0.5) / n) + (r() - 0.5) * 0.05, q = mesh(new THREE.BoxGeometry(0.19 + r() * 0.05, 0.030, 1.18 + r() * 0.20), kit.M.plank([0x8f7658, 0x7f684e, 0x9a8062][i % 3]), x, (ty(0) + ty(1)) / 2 + 0.02, (r() - 0.5) * 0.10); q.rotation.set(Math.atan2(ty(0) - ty(1), Z * 2), (r() - 0.5) * 0.06, 0); g.add(q); }
    for (let i = 0; i < 4; i++) { const t = 0.16 + i * 0.19 + r() * 0.03, at = (f) => side * (lerp(side < 0 ? f.l : f.r, side < 0 ? f.lt : f.rt, t) + 0.105); rod(g, [at(F[0]), lerp(F[0].y, F[0].top, t), -Z - 0.16 - r() * 0.10], [at(F[1]), lerp(F[1].y, F[1].top, t) + (r() - 0.5) * 0.04, Z + 0.16 + r() * 0.10], 0.036, 0.031, bark(), 7); }
    if (lamp) { const f = F[1], x = -side * (side < 0 ? f.rt : f.lt) * 0.55, y = f.top - 0.16, l = hangingLantern(1.6); l.scale.setScalar(0.62); l.position.set(x, y, Z); rod(g, [x, y + 0.02, Z], [x, f.top + 0.04, Z], 0.005, 0.005, ironM(), 4); g.add(l); }
    return g;
  }
  // 캐던 자리: 벽 밑에 쌓인 버력(그 층의 바위)과 곁의 쇠기름 등잔. kind 0 세워 둔 곡괭이 · 1 엎은 궤짝 위의 등잔, 쇠메와 정 · 2 광석을 담던 함지 · 3 돌을 괴어 만든 등잔 자리
  let rubbleM = null; const chunks = new Map(), chunk = (i) => { const k = i % 5; if (!chunks.has(k)) chunks.set(k, brokenGeo(340 + k, { detail: 2, cuts: 8, sx: 1, sy: 1, sz: 1, rough: 0.05, min: 0.58 })); return chunks.get(k); };
  function nook(kind, sp, at, r) {
    const g = new THREE.Group(), off = [-sp.dx * 0.40, -sp.dz * 0.40], ir = ironM(), hd = wood(0x9c7f5c), in0 = kind === 3 ? 0.15 : 0.22; g.position.set(at.x, floorY(at.x - sp.dx * in0, at.z - sp.dz * in0), at.z); g.rotation.y = Math.atan2(-sp.dx, -sp.dz);
    const rk = (i, sx, sy, sz, x, y, z, k = 0.6) => { const q = mesh(chunk(i), rubbleM, x, y, z); q.scale.set(sx, sy, sz); q.rotation.set((r() - 0.5) * k, r() * 6, (r() - 0.5) * k); g.add(q); }, lamp = (x, y, z, I) => { const l = tallowLamp(I, off); l.position.set(x, y, z); l.rotation.y = (r() - 0.5) * 1.6; g.add(l); };
    if (kind === 3) { rk(0, 0.21, 0.085, 0.17, 0, 0.040, 0.15, 0.10); rk(1, 0.17, 0.070, 0.14, 0.02, 0.150, 0.13, 0.10); rk(2, 0.155, 0.045, 0.125, -0.01, 0.232, 0.13, 0.05); rk(3, 0.085, 0.065, 0.075, 0.25, 0.015, 0.20); rk(4, 0.060, 0.050, 0.055, -0.24, -0.005, 0.25); lamp(0, 0.272, 0.14, 5.0); return g; }
    const c = kind === 1 ? 0.30 : -0.08, n = kind === 1 ? 6 : 9; for (let j = 0; j < n; j++) { const t = j / n, k = 0.135 - 0.075 * t + r() * 0.03; rk(j, k * 1.15, k * 0.85, k, c + (r() - 0.5) * (0.42 + 0.34 * t), k * 0.45 + (j < 4 && kind !== 1 ? 0.02 : 0), 0.05 + t * 0.30 + r() * 0.06); }
    if (kind === 0) { rk(2, 0.15, 0.055, 0.12, -0.16, 0.205, 0.10, 0.06); lamp(-0.16, 0.252, 0.11, 5.6); rod(g, [0.36, 0.05, 0.27], [0.44, 0.66, 0.02], 0.0135, 0.0165, hd); for (const s of [-1, 1]) kit.sweep(g, [[0, 0.045, 0], [0.07, 0.052, 0], [0.13, 0.040, 0], [0.19, 0.012, 0]].map(([x, y]) => new THREE.Vector3(0.355 + s * x * 0.96, y, 0.272 - s * x * 0.28)), 0.036, 0.036, ir, new THREE.Vector3(0.28 * s, 0, 0.96), 0.80); }
    else if (kind === 1) { const b = model('crate', 0.42); b.position.set(-0.14, -0.01, 0.17); b.rotation.y = 0.16; g.add(b); lamp(-0.17, 0.224, 0.17, 5.6); rod(g, [-0.02, 0.030, 0.44], [0.27, 0.022, 0.38], 0.011, 0.012, hd); { const h = mesh(new THREE.BoxGeometry(0.052, 0.052, 0.115), ir, -0.03, 0.030, 0.442); h.rotation.y = 0.2; g.add(h); } for (const [x, z, a] of [[-0.30, 0.42, 0.5], [-0.22, 0.45, 0.9], [-0.27, 0.49, 0.1]]) rod(g, [x, 0.013, z], [x + Math.cos(a) * 0.105, 0.006, z - Math.sin(a) * 0.105], 0.0115, 0.0030, ir, 6); }
    else { const t = new THREE.Group(), pl = kit.M.plank(0x8a6c4a); t.position.set(0.20, 0.015, 0.40); t.rotation.y = -0.35; g.add(t); kit.box(t, 0.36, 0.022, 0.20, pl, 0, 0.012, 0); for (const s of [-1, 1]) { kit.box(t, 0.40, 0.090, 0.018, pl, 0, 0.052, s * 0.112).rotation.x = s * 0.35; kit.box(t, 0.018, 0.090, 0.23, pl, s * 0.192, 0.052, 0).rotation.z = -s * 0.35; } for (let j = 0; j < 7; j++) { const q = mesh(chunk(j), rubbleM, (j % 4 - 1.5) * 0.085, 0.055 + (j > 3 ? 0.035 : 0), (j > 3 ? 0 : (j % 2 - 0.5) * 0.08)); q.scale.setScalar(0.045 + r() * 0.016); q.rotation.set(r() * 6, r() * 6, 0); t.add(q); } rk(3, 0.14, 0.055, 0.12, -0.24, 0.200, 0.11, 0.06); lamp(-0.24, 0.246, 0.12, 5.6); }
    return g;
  }

  // ---- 마을: 노을 진 광산 야영지 ----
  const hillAt = (x, z, w, h) => {
    const dx = Math.max(0, Math.abs(x - w / 2) - w / 2), dz = Math.max(0, Math.abs(z - h / 2) - h / 2);
    const out = Math.hypot(dx, dz);
    return out > 1 ? Math.pow(Math.min(1, (out - 1) / 14), 1.5) * (3 + noise2(x * 0.12, z * 0.12, 3) * 9) : 0;
  };
  const uWind = { value: 0 }, uCut = { value: new THREE.Vector4(0, 0, 0, 1) };
  const kit = createVillageKit({ THREE, mesh, W, B, U, G, grainUV, T, FOL, lumpy, noise2, model, boulder, makeFire, glow: glowSprite, track, nearFade, terrainTime: uWind, uCut, MOBILE, Bark });
  const props = createProps({ mesh, W, B, track, kit, MOBILE });

  let groundY = () => 0;
  let groundMask = null, maskRect = null, groundMatV = null, nearG = null, lastS = null;
  // 이 자리가 길(흙·돌)인 정도: 땅 그림에서 읽는다
  const ground2 = (x, z) => { const t = groundMask.image, i = Math.floor((x + 6) / 54 * t.width), j = Math.floor((z + 6) / 46 * t.height); if (i < 0 || j < 0 || i >= t.width || j >= t.height) return 0; const k = (j * t.width + i) * 4; return Math.max(t.data[k], t.data[k + 1]) / 255; };
  // a에서 b로 가는 길을 처음 막는 것까지의 거리 (없으면 Infinity). 대화 카메라가 쓴다
  const caster = new THREE.Raycaster(), castD = new THREE.Vector3(), castH = [];
  function los(a, b) {
    castD.copy(b).sub(a); const L = castD.length(); if (L < 1e-3) return Infinity; caster.set(a, castD.divideScalar(L)); caster.near = 0.14; caster.far = L; let best = Infinity;
    const walk = (o) => { if (!o.visible) return; if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && !o.userData.noAO) { castH.length = 0; o.raycast(caster, castH); for (const h of castH) if (h.distance < best) best = h.distance; } for (const c of o.children) walk(c); };
    walk(world); if (home.root.visible) walk(home.root); return best;
  }
  /** 바깥에 나왔을 때의 빛 갖추기 */
  function openAir() {
    mode = 'village';
    // 하늘·해·안개 빛은 시각과 날씨를 따라 매 프레임 바뀐다 (daylight)
    scene.background = null; skyD.root.visible = true; fireTint(0xffa35c);
    scene.fog = new THREE.FogExp2(0xb8c0c8, 0.009);
    setEnvScale(0.95);
    sun.castShadow = true;
    aura.intensity = 0; aura.castShadow = false; aura.visible = true; aura.distance = 7;
    lampLight.intensity = 0;
    bloom.strength = 0.3; bloom.threshold = 0.9; bloom.radius = 0.5;
    grade.uniforms.vignette.value = 0.3; grade.uniforms.sat.value = 1.05;
  }
  function buildVillage(s) {
    const g = new THREE.Group();
    const { w, h } = s.map;
    const cx = w / 2, cz = h / 2;
    const r = rng(11);
    const still = new THREE.Group();   // 움직이지 않는 것: 끝에 한 번에 합친다
    const put = (o, x, z, ry = 0, y = 0) => { o.position.set(x, y, z); o.rotation.y = ry; still.add(o); return o; };
    const props = VILLAGE.props, prop = (kind) => props.find((o) => o.kind === kind), inBox = (o, x, z, m = 0) => (o.hw ? Math.abs(x - o.x) < o.hw + m && Math.abs(z - o.z) < o.hd + m : Math.hypot(x - o.x, z - o.z) < (o.r || 0) + m);

    // 땅: 풀·흙길·돌길·건물 밑 그늘
    const seg = (x, z, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
    const soft = (d, w, f = 0.7) => Math.max(0, Math.min(1, 1 - (d - w) / f)), boxd = (x, z, a, b, hw, hd) => Math.hypot(Math.max(0, Math.abs(x - a) - hw), Math.max(0, Math.abs(z - b) - hd));
    const shade = [...s.stations.filter((st) => st.hw), ...props.filter((q) => q.hw && ['house', 'loom', 'bench'].includes(q.kind)), ...props.filter((q) => q.r && q.kind !== 'post' && q.kind !== 'rackpost'), ...s.stations.filter((st) => ['furnace', 'hearth', 'anvil', 'kiln', 'mason', 'bed'].includes(st.type)).map((st) => ({ x: st.x, z: st.z, r: st.r }))];
    const ground = (x, z) => {
      const nx = x + (noise2(x * 0.8, z * 0.8, 6) - 0.5) * 0.9, nz = z + (noise2(x * 0.8, z * 0.8, 8) - 0.5) * 0.9;
      // 돌길: 광산 앞 → 상점을 양쪽으로 돌아 → 남문, 마을을 가로지르는 길, 상점 앞 마당
      const c = Math.max(soft(seg(nx, nz, 12, 3.5, 12, 6), 1.0), soft(seg(nx, nz, 12, 6, 9.9, 7.6), 0.55), soft(seg(nx, nz, 9.9, 7.6, 10.2, 10.6), 0.55), soft(seg(nx, nz, 12, 6, 14.2, 7.6), 0.55), soft(seg(nx, nz, 14.2, 7.6, 13.8, 10.6), 0.55),
        soft(seg(nx, nz, 12, 11, 12, 20), 0.95), soft(seg(nx, nz, 5.2, 11, 23.6, 11), 0.8), soft(Math.hypot((nx - 12) / 1.25, nz - 11.6), 2.1), soft(seg(nx, nz, 5.05, 9.4, 5.05, 11), 0.4), soft(seg(nx, nz, 18.5, 9.3, 18.5, 11), 0.8), soft(Math.hypot(nx - 15.5, nz - 12.7), 0.95, 0.4));
      const m = Math.max(soft(Math.hypot(nx - 8.5, nz - 13.5), 1.7), soft(seg(nx, nz, 12, 20, 12, 28), 0.8, 1), soft(seg(nx, nz, 23.5, 11, 41, 11), 0.9, 1), soft(Math.max(0, 34.5 - nx), 0, 2.5), soft(seg(nx, nz, 4.5, 12, 4.5, 17), 1.0, 1), soft(Math.hypot(nx - 18.6, nz - 9.9), 2.3), soft(Math.hypot(nx - 8.6, nz - 21.8), 1.5), soft(boxd(nx, nz, 6.5, 23.4, 1.7, 0.75), 0.45, 1.1), soft(seg(nx, nz, 8.4, 23.6, 11.6, 24.6), 0.45, 1), soft(Math.hypot(nx - 12, nz - 2.6), 2.2), soft(boxd(x, z, 12, 0.5, 1.0, 1.3), 0.2, 0.3), soft(Math.hypot((nx - 2.1) / 1.25, nz - 9.25), 0.62, 0.55), soft(seg(nx, nz, 2.4, 10.0, 4.6, 11.4), 0.22, 0.55), soft(boxd(nx, nz, 2.02, 12.1, 0.62, 0.86), 0.1, 0.55), soft(Math.hypot((nx - 2.2) / 1.25, nz - 14.35), 0.55, 0.6), soft(seg(nx, nz, 2.9, 14.2, 4.6, 14.0), 0.2, 0.5), 0.92 * soft(boxd(nx, nz, 2.4, 6.3, 1.0, 0.92), 0.05, 0.45), inBox(prop('field'), x, z, 0.1) ? 0.9 : 0, Math.max(0, noise2(x * 0.25, z * 0.25, 5) - 0.76) * 2.6);
      let a = 0;
      for (const o of shade) { const d = o.hw ? Math.hypot(Math.max(0, Math.abs(x - o.x) - o.hw), Math.max(0, Math.abs(z - o.z) - o.hd)) : Math.max(0, Math.hypot(x - o.x, z - o.z) - o.r * 0.8); if (d < 1.1) a = Math.max(a, (1 - d / 1.1) ** 2); }
      const fd = Math.min(Math.abs(x - 0.15), Math.abs(z - 0.15), Math.abs(x - VW + 0.15), Math.abs(z - VH + 0.85));
      if (x > -1 && x < VW + 1 && z > -1 && z < VH + 0.2 && fd < 0.6) a = Math.max(a, 0.6 * (1 - fd / 0.6) ** 2);
      // 풀이 자라는 정도(네 번째 값): 길·밭·건물 자리는 비우고, 울타리·담 밑은 무성하다
      const path = Math.max(m, c), clump = noise2(x * 0.55, z * 0.55, 77) * 0.75 + noise2(x * 1.9, z * 1.9, 31) * 0.4;
      let gr = Math.max(0, Math.min(1, (clump - 0.24) * 2.2)) * Math.max(0, 1 - path * 1.7); if (a > 0.05 && a < 0.95) gr = Math.max(gr, (0.4 + clump * 0.6) * (1 - path)); if (a > 0.985 || inBox(prop('field'), x, z)) gr = 0; if (x > 33) gr *= Math.max(0, 1 - (x - 33) / 2); if (z > VH + 0.5) gr *= 0.55;
      return [m, c, a, gr];
    };
    const rect = [-6, -6, 54, 46], RES = MOBILE ? 5 : 7;
    const geo = new THREE.PlaneGeometry(130, 130, 130, 130);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
      pos.setY(i, hillAt(x, z, w, h) + (noise2(x * 0.7, z * 0.7, 9) - 0.5) * 0.06);
    }
    geo.computeVertexNormals();
    maskRect = rect; if (!groundMask) groundMask = kit.makeMask(rect, RES, ground);   // 마을 땅은 늘 같다: 한 번만 그린다
    if (!groundMatV) { groundMatV = kit.groundMat(groundMask, rect); holeMatV = kit.groundMat(groundMask, rect, 'hole'); pitMatV = kit.groundMat(groundMask, rect, 'pit'); }
    g.add(groundMesh = mesh(geo, groundMatV, cx, 0, cz, false));
    // 호미로 팔 때 쓰는 땅 셰이더를 미리 만들어 둔다 (보이지 않는 작은 판)
    { const q = new THREE.PlaneGeometry(0.01, 0.01); q.setAttribute('aP', new THREE.Float32BufferAttribute(new Float32Array(8), 2)); for (const m of [holeMatV, pitMatV]) { const o = mesh(q, m, 0, -9, 0, false); o.visible = false; o.receiveShadow = true; o.userData.live = true; g.add(o); } }
    // 땅 높이: 그물의 삼각형 위에서 잰다 (칸 1, 모서리 (0,1)-(1,0)을 잇는 빗금)
    const corner = (i, j) => hillAt(i, j, w, h) + (noise2(i * 0.7, j * 0.7, 9) - 0.5) * 0.06;
    groundY = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, hb = corner(i, j + 1), hd = corner(i + 1, j); if (a + b <= 1) { const ha = corner(i, j); return ha + a * (hd - ha) + b * (hb - ha); } const hc = corner(i + 1, j + 1); return hc + (1 - a) * (hb - hc) + (1 - b) * (hd - hc); };
    if (!herbs) { herbs = createHerbScene({ kit, Bark, W, burst, puff, MOBILE, groundY: (x, z) => groundY(x, z), pitMat: () => pitMatV, holeOn: (on) => { if (groundMesh) groundMesh.material = on ? holeMatV : groundMatV; }, basket: () => hero.gear.make('darae'), homi: () => { const g = hero.gear.make('homi', 1); g.scale.setScalar(0.62); return g; } }); scene.add(herbs.root); }
    if (!cook) { const free = new THREE.Group(); cook = createCookScene({ kit, nearFade, track, burst, puff, MOBILE, stone: boulder, glow: glowSprite, flameMesh: () => new THREE.Mesh(flameGeo, flameMat), groundY: (x, z) => groundY(x, z), time: uWind, free, get fire() { return cookFire; } }); scene.add(cook.root, free); }
    if (!yard) { yard = createLoomScene({ kit, nearFade, track, burst, puff, MOBILE, groundY: (x, z) => groundY(x, z), time: uWind }); scene.add(yard.root); } still.add(yard.still()); still.add(woods.still());
    { cookFire = makeFire(0.6, 0.24); cookFire.children.forEach((o) => (o.visible = false)); const K = KITCHEN.at[0]; cookFire.position.set(K.x, 0.10, K.z); cookFire.userData.on = (q) => !!(q.kitchen && q.kitchen.on && !q.kitchen.on.away); cookFire.userData.k = 0; cookFire.userData.day = 0.42; g.add(cookFire); }

    // 풀: 길·건물·밭을 피해 빽빽하게, 들꽃은 드문드문 무리지어
    {
      const list = [], N = MOBILE ? 3600 : 8000, H = HOUSE;
      for (let i = 0; i < N; i++) {
        const x = -5 + r() * 47, z = -5 + r() * 42, k = ground2(x, z);
        if (k > 0.32 || (x > 33.5) || shade.some((o) => inBox(o, x, z, 0.12)) || inBox(prop('field'), x, z) || (Math.abs(x - H.x) < H.w / 2 + 0.2 && Math.abs(z - H.z) < H.d / 2 + 0.2)) continue;
        if (noise2(x * 0.45, z * 0.45, 77) < 0.3 + r() * 0.2) continue;
        const out = z < 0 || x < 0 || z > VH;
        list.push({ x, y: hillAt(x, z, w, h), z, s: (0.42 + r() * 0.42) * (out ? 1.5 : 0.8), sy: 0.75 + r() * 0.5, ry: r() * 6, t: r(), f: noise2(x * 0.3, z * 0.3, 55) > 0.66 && r() < 0.16 }); if (list[list.length - 1].f) list[list.length - 1].s *= 0.62;
      }
      g.add(kit.plantGrass(list), nearG = kit.nearGrass(groundMask, rect));
    }
    // 이끼 바위
    for (let i = 0; i < 26; i++) {
      const x = 0.6 + r() * (VW + 8), z = 0.6 + r() * (h - 2);
      if (ground2(x, z) > 0.2 || shade.some((o) => inBox(o, x, z, 0.7)) || props.some((o) => inBox(o, x, z, 0.4)) || s.stations.some((st) => Math.hypot(st.x - x, st.z - z) < 1.9) || (Math.abs(x - HOUSE.x) < 4 && Math.abs(z - HOUSE.z) < 3.4)) continue;
      if (z > VH - 1 && (s.trees || []).some((t) => Math.hypot(t.x - x, t.z - z) < 1.2)) continue;
      put(boulder(Math.floor(r() * 6), 0.1 + r() * 0.16), x, z, r() * 6);
    }

    // 둘레 집들(울타리 밖, 갈 수 없는 곳) + 마을 안 이웃집
    const far = [
      [{ w: 3.6, d: 2.8, h: 2.9, rise: 1.85, floors: 2, seed: 3, wall: 'half', roofColor: 0x35757c, shutter: 0xa84a34, chim: [-0.3, -0.2], dorm: [0.45], lamp: true, door: -0.5 }, props[0].x, props[0].z, 0],
      [{ w: 3.4, d: 2.6, h: 1.9, rise: 1.75, seed: 4, roofColor: 0x4a6a9a, shutter: 0x4a6a9a, door: 0.55, chim: [0.32, -0.2], dorm: [-0.55], vine: { x: 1.45, kind: 'wisteria' } }, props[1].x, props[1].z, 0],
      [{ w: 3.8, d: 2.8, h: 1.8, rise: 1.8, seed: 5, kind: 'thatch', door: 0.4, vine: { x: -1.6, kind: 'rose' } }, -4.6, 5.5, 0.7],
      [{ w: 3.4, d: 2.6, h: 2.8, rise: 1.8, floors: 2, seed: 6, wall: 'half', roofColor: 0x6a5a92, shutter: 0x4a5a3a, dorm: [-0.5] }, -5.2, 11.6, 1.3],
      [{ w: 3.6, d: 2.6, h: 1.8, rise: 1.7, seed: 7, wall: 'stone', roofColor: 0x6d8448, shutter: 0x8a5a34, porch: true, door: 0.5 }, 2.0, -4.6, 0.25],
      [{ w: 3.8, d: 2.8, h: 1.8, rise: 1.8, seed: 8, kind: 'thatch', door: -0.5, vine: { x: 1.6, kind: 'ivy' } }, 20.6, -5.0, -0.3],
      [{ w: 4.2, d: 3.0, h: 2.1, rise: 2.0, seed: 9, wall: 'plank', roofColor: 0xa85a3a, flowers: false, shutter: null, chim: null }, 30.0, -3.4, -0.1],
    ];
    for (const [o, x, z, ry] of far) put(kit.house(o), x, z, ry, Math.max(0, hillAt(x, z, w, h) - 0.1));
    put(kit.tower({ r: 0.52, h: 4.35, top: 1.15, roofH: 1.75, color: 0x4a6a9a, seed: 3, flag: 0xd8a030, wins: [1.2, 3.0, 4.6], low: true }), props[1].x - 1.36, props[1].z - 0.88);      // 푸른 집 모퉁이의 탑
    { const x = -3.4, z = -9.0; put(kit.tower({ r: 1.15, h: 6.6, top: 1.9, roofH: 3.6, color: 0x5a4a8c, seed: 8, bend: [0.55, 0.12], flag: null, wins: [0.4, 1.7, 3.0, 5.2], door: 1.2 }), x, z, 0, hillAt(x, z, w, h) - 0.3); }      // 북서쪽 언덕의 별 보는 탑
    { const wm = kit.windmill(); const x = 25.6, z = -9.5; wm.position.set(x, hillAt(x, z, w, h) - 0.4, z); wm.rotation.y = 0.15; wm.scale.setScalar(1.25); still.add(wm); wm.traverse((o) => { if (o.userData.spin) turning.push(o); }); }
    put(kit.well(), prop('well').x, prop('well').z, 0.2);
    put(kit.cart(), prop('cart').x, prop('cart').z, 2.5);

    // 밭: 밀과 배추 (나무 울 안)
    {
      const F = prop('field'), x0 = F.x - F.hw + 0.1, x1 = F.x + F.hw - 0.1, z0 = F.z - F.hd + 0.1, z1 = F.z + F.hd - 0.1;
      g.add(kit.wheat(x0 + 0.35, z0 + 0.3, x1 - 0.3, F.z + 0.1), kit.cabbageRows(x0 + 0.5, F.z + 0.85, 11, 3));
      still.add(kit.railFence([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]));
      // 허수아비
      const bk = bark(), sc0 = kit.scarecrow();
      put(sc0, F.x + 0.6, F.z + 0.45, 0.3);
      // 남쪽 뜰: 건초 가리와 과일나무
      const Y = prop('yard'), a0 = Y.x - Y.hw + 0.1, a1 = Y.x + Y.hw - 0.1, b0 = Y.z - Y.hd + 0.1, b1 = Y.z + Y.hd - 0.1;
      still.add(kit.railFence([[a0, b0], [a1, b0], [a1, b1], [a0, b1], [a0, b0]]));
      for (const [x, z, R0, q] of [[-1.7, 0.2, 0.85, 1], [-0.1, -0.7, 0.7, 2]]) { const hh = kit.hayHeap(R0, 70 + q, 1.25); put(hh, Y.x + x, Y.z + z, q, R0 * 0.75); kit.cyl(still, 0.03, 0.03, 0.6, 6, bk, Y.x + x, R0 * 2.1, Y.z + z); }
      put(kit.woodpile(1.6, 4, 9), Y.x + 1.5, Y.z + 1.1);
    }

    // 나무: 울타리 바로 밖부터 언덕까지. 남쪽(카메라 쪽)은 시야를 가리지 않게 낮은 덤불
    {
      const trees = [], bush = [], bad = (x, z, m) => far.some(([o, a, b]) => Math.hypot(a - x, b - z) < 2.9 + m) || Math.hypot(x - 25.6, z + 9.5) < 4.2 || (Math.abs(x - 12) < 8 && z < 0 && z > -8.5);
      const want = MOBILE ? 190 : 270;
      for (let i = 0; trees.length < want && i < 2600; i++) {
        const x = -22 + r() * (w + 44), z = -26 + r() * (h + 52), edge = Math.hypot(Math.max(0, -x, x - w), Math.max(0, -z, z - h));
        if (x > -1.6 && x < w + 1.2 && z > -1.6 && z < h + 1) continue;
        if (r() < edge / 34 || bad(x, z, 0) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < (edge > 8 ? 2.1 : 1.6))) continue;
        const oak = r() < 0.3;
        trees.push({ x, y: hillAt(x, z, w, h) - 0.1, z, s: oak ? 0.95 + r() * 0.55 : 0.8 + r() * 0.75, ry: r() * 6, sy: 0.9 + r() * 0.3, kind: oak ? `oak${i % 2}` : `fir${i % 3}` });
      }
      // 마을 안·밭 둘레 나무 몇 그루
      for (const [x, z, k, q] of [[1.3, 5.6, 'oak0', 0.85], [22.4, 5.9, 'oak1', 0.8], [1.4, 18.0, 'oak1', 0.75], [7.6, 1.2, 'fir1', 0.75], [16.9, 1.2, 'fir0', 0.8], [22.5, 1.2, 'fir2', 0.9], [1.2, 1.1, 'fir2', 0.85], [24.6, 1.4, 'oak0', 0.8], [32.3, 1.3, 'fir1', 0.9], [30.2, 16.3, 'oak0', 0.7], [24.6, 18.3, 'oak1', 0.7]]) trees.push({ x, z, y: 0, s: q, ry: x * 3, kind: k });
      g.add(kit.plantTrees(trees));
      // 산마루 바위산 위의 전나무
      g.add(kit.plantTrees([[8.2, 5.6, -3.4, 0.6], [10.6, 5.9, -3.9, 0.5], [14.4, 6.0, -4.1, 0.65], [16.6, 4.9, -3.3, 0.55], [12.6, 5.4, -2.2, 0.38]].map(([x, y, z, q], i) => ({ x, y: y - 0.4, z, s: q, ry: i * 2, kind: `fir${i % 3}` }))));
      for (let i = 0; i < 260 && bush.length < 110; i++) {
        const x = -4 + r() * 46, z = -3.5 + r() * 41;
        const nearFence = (x > -2 && x < VW + 1.4 && z > -2 && z < VH && (x < 0.9 || z < 0.9 || x > VW - 0.7 || Math.abs(z - VH + 0.6) < 0.6)) || (x > VW && z > 19.3 && z < 26) || z < -1.5 || x < -1.5;
        if (!nearFence || KITCHEN.at.some((k) => Math.hypot(x - k.x, z - k.z) < 3.0) || (x > -0.6 && x < 3.8 && z > 4.4 && z < 15.8) || ground2(x, z) > 0.15 || bad(x, z, -0.6) || (x > 9.8 && x < 15 && (z < 1.5 || z > VH - 2)) || (x > VW - 1.2 && x < VW + 1 && z > 9 && z < 14)) continue;
        bush.push({ x, y: hillAt(x, z, w, h), z, s: 0.7 + r() * 0.8, ry: r() * 6 });
      }
      // 걸어 다니는 들판의 덤불은 막는 것(props)만 둔다. 더 갈 수 없는 가장자리는 덤불과 바위로 둘러 눈에 보이게 막는다
      const edge = bush.filter((q) => !(q.x > VW + 0.6 && q.z > VH - 1)), rr = rng(23), rim = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.12); for (let i = 0; i <= n; i++) { const t = (i + (rr() - 0.5) * 0.4) / n, x = x0 + (x1 - x0) * t + (rr() - 0.5) * 0.28, z = z0 + (z1 - z0) * t + (rr() - 0.5) * 0.28, q = rr(), rock = q < (x > 34 ? 0.6 : 0.16); if (rock) put(boulder(Math.floor(rr() * 6), 0.34 + rr() * 0.24), x, z, rr() * 6, -0.06); else edge.push({ x, y: hillAt(x, z, w, h), z, s: 0.85 + rr() * 0.45, ry: rr() * 6 }); } };
      rim(0.8, 35.45, 43.2, 35.45); rim(43.45, 34.9, 43.45, 27.2); rim(0.35, 34.8, 0.35, 20.2); rim(25.2, 0.35, 41.4, 0.35);
      for (const q of props) if (q.kind === 'bush') edge.push({ x: q.x, y: 0, z: q.z, s: q.s, ry: q.x * 2.3 });
      g.add(kit.plantBushes(edge));
    }

    // 이끼 낀 돌담: 마을(VW × VH)만 두른다. 낮아서 바깥 풍경이 보인다. 동문(z 10~13) 밖이 채석장, 남문(x 11~13) 밖이 숲
    const v = (x, y, z) => new THREE.Vector3(x, y, z), X1 = VW - 0.15, Z1 = VH - 0.85;
    [[[8.5, 0.15], [0.15, 0.15], [0.15, Z1], [10.1, Z1]], [[14.9, Z1], [X1, Z1], [X1, 13.9]], [[X1, 9.1], [X1, 0.15], [15.6, 0.15]]].forEach((P, i) => still.add(kit.dryWall(P, { seed: 3 + i, vines: 0.22 })));
    for (const [x, z, k, sd, ry] of VILLAGE.props.filter((o) => o.kind === 'menhir').map((o) => [o.x, o.z, o.h, o.seed, o.ry])) put(kit.menhir(sd, k), x, z, ry);      // 숲가의 선돌
    put(kit.gatehouse({ seed: 2 }), 12.5, Z1); put(kit.gatehouse({ seed: 5 }), X1, 11.5, Math.PI / 2);

    // 모닥불
    {
      const fire = new THREE.Group();
      fire.position.set(8.5, 0, 13.5);
      const pit = model('firepit', 0.75);
      pit.position.y = 0.05;
      fire.add(pit);
      for (let i = 0; i < 4; i++) { const log = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 7), bark(0x5a4a40), 0, 0.14, 0); log.rotation.set(Math.PI / 2 - 0.35, i * 0.8, 0); fire.add(log); }
      const f = makeFire(1.15, 2.0);
      f.position.y = 0.10;
      fire.add(f);
      // 앉는 통나무 셋: 불을 둘러 가로로 놓인다 (앉는 자리는 npc.mjs의 fireW·fireE·fireN), 양 끝은 나이테
      for (const [lx, lz, ry] of [[-1.35, 0.3, -1.35], [1.05, 1.0, 0.81], [0.4, -1.35, -0.29]]) {
        const lg = new THREE.Group(); lg.position.set(lx, 0.115, lz); lg.rotation.y = ry;
        const a = mesh(new THREE.CylinderGeometry(0.17, 0.18, 1.2, 12, 1, true), bark(0xb09880)); a.rotation.z = Math.PI / 2; lg.add(a);
        for (const sx of [-1, 1]) { const c = mesh(new THREE.CircleGeometry(0.175, 14), kit.M.ring(), sx * 0.6, 0, 0); c.rotation.y = sx * Math.PI / 2; lg.add(c); }
        fire.add(lg);
      }
      // 솥걸이
      const hang = bark(0x6a5847); hang.userData.fol = 1;   // 대화 장면에서 얼굴 앞에 걸리면 걷는다 (nearFade)
      for (const a of [0.5, 2.6, 4.7]) kit.strut(fire, v(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), v(0, 1.45, 0), 0.035, 0.035, hang);
      kit.cyl(fire, 0.007, 0.007, 0.74, 5, ironM(), 0, 1.06, 0);
      const pot = mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68), W('metal', 0x3a3634, 1.5, { metalness: 0.7, side: THREE.DoubleSide }), 0, 0.585, 0); fire.add(pot);
      { const stew = mesh(new THREE.CircleGeometry(0.168, 20), W('mud', 0x9a6a3a, 2.4, { roughness: 0.35 }), 0, 0.625, 0, false); stew.rotation.x = -Math.PI / 2; fire.add(stew); const rim = mesh(new THREE.TorusGeometry(0.172, 0.010, 6, 26), ironM(), 0, 0.69, 0); rim.rotation.x = Math.PI / 2; fire.add(rim); }
      still.add(fire);
    }
    // 마을 사람들이 일하는 자리: 그루터기 의자·모탕·다듬는 돌·대장간 모루
    {
      const cut = W('cutwood', 0xd8b888, 2.0), log = (x, z, R0, H0, y = 0) => { const a = mesh(new THREE.CylinderGeometry(R0 * 0.97, R0, H0, 14, 1, true), bark(0xa89078), x, y + H0 / 2, z), c = mesh(new THREE.CircleGeometry(R0 * 0.97, 16), kit.M.ring(), x, y + H0 + 0.001, z); c.rotation.x = -Math.PI / 2; still.add(a, c); return a; };
      log(14.22, 4.92, 0.165, 0.25);      // 범이 앉는 자리 (npc.mjs의 mineSeat): 엉덩이가 그루터기 위에 온다
      const bx = 15.75 + Math.sin(-0.6) * 0.62, bz = 17.75 + Math.cos(-0.6) * 0.62; log(bx, bz, 0.19, 0.28); log(bx, bz, 0.10, 0.23, 0.28);
      for (let i = 0; i < 9; i++) { const a = mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.34, 7, 1, false, 0, Math.PI * (i % 2 ? 1 : 0.6)), i % 3 ? cut : bark(), bx + Math.cos(i * 2.4) * (0.42 + (i % 3) * 0.12), 0.05, bz + Math.sin(i * 2.4) * (0.40 + (i % 2) * 0.15)); a.rotation.set(Math.PI / 2, 0, i * 1.7); still.add(a); }
      put(kit.woodpile(1.5, 5, 21), 17.2, 18.3, 0.1);
      // 숲에서 다듬는 통나무 (받침 둘 위)
      { const hx = 10.2 + Math.sin(0.6) * 0.62, hz = 25 + Math.cos(0.6) * 0.62, G = new THREE.Group(); G.position.set(hx, 0, hz); G.rotation.y = 0.6; const a = mesh(new THREE.CylinderGeometry(0.105, 0.12, 2.2, 14), bark(), 0.2, 0.30, 0); a.rotation.z = Math.PI / 2; G.add(a); for (const q of [-0.6, 1.0]) { const b = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 10), bark(0x8a7868), q, 0.09, 0); b.rotation.x = Math.PI / 2; G.add(b); } still.add(G); }
      // 다듬는 돌: 채석장·석재 마당
      for (const [x, z, f, c] of [[38.9, 9.1, 0.9, 'limestone'], [4.95, 16.25, 0.25, 'marble']]) { const G = new THREE.Group(); G.position.set(x + Math.sin(f) * 0.46, 0, z + Math.cos(f) * 0.46); G.rotation.y = f; const m = stone(HOSTS[c].color), base = stone(0x9a9288); for (const q of [-0.13, 0.13]) G.add(mesh(new THREE.BoxGeometry(0.14, 0.30, 0.30), base, q, 0.15, 0)); G.add(mesh(new THREE.BoxGeometry(0.50, 0.05, 0.34), wood(), 0, 0.325, 0), mesh(new THREE.BoxGeometry(0.42, 0.22, 0.28), m, 0, 0.46, 0)); for (let i = 0; i < 8; i++) G.add(mesh(lumpy(0.02 + (i % 3) * 0.012, 0, 300 + i, 0.3), m, Math.cos(i * 2.4) * 0.34, 0.015, Math.sin(i * 2.4) * 0.30)); still.add(G); }
      // 도담의 모루 (대장간 안)
      { log(19.12, 8.52, 0.15, 0.24, 0.1); const G = new THREE.Group(); G.position.set(19.12, 0.345, 8.52); const ir = ironM(); G.add(mesh(new THREE.BoxGeometry(0.20, 0.03, 0.12), ir, 0, 0.0, 0), mesh(new THREE.BoxGeometry(0.11, 0.07, 0.075), ir, 0, 0.045, 0), mesh(new THREE.BoxGeometry(0.27, 0.05, 0.095), ir, 0, 0.10, 0)); const h = mesh(new THREE.ConeGeometry(0.036, 0.14, 12), ir, 0.20, 0.105, 0); h.rotation.z = -Math.PI / 2; h.scale.z = 1.1; G.add(h, mesh(new THREE.BoxGeometry(0.05, 0.016, 0.26), new THREE.MeshStandardMaterial({ color: 0x2a1008, emissive: 0xff5a10, emissiveIntensity: 1.7, roughness: 0.8 }), -0.03, 0.134, -0.05)); still.add(G); }
    }
    // 길가 등불(길등: 2장 끝에 기름을 대 준 뒤로 밤마다 켜진다)·짐
    for (const [x, z, ry] of [[10.2, 5.3, 3.1], [10.3, 12.9, 0], [7.7, 9.9, 3.1], [16.6, 11.95, 0], [21.9, 11.9, 3.1], [13.9, 17.4, 3.1]]) put(kit.lanternPost(), x, z, ry);
    // 무사등: 광산 앞 높은 기둥의 빈 고리. 다시 짠 등이 걸리면 밤낮으로 켜져 있다
    { const q = kit.liftPost(); put(q, 13.1, 4.3, Math.PI); musa = q.userData.lamp; musa.position.set(13.1 - 0.42, 1.60, 4.3); g.add(musa); }
    // 짐은 벽·울타리에 기대어 모아 둔다
    put(model('barrel', 0.85), 7.55, 7.6); put(model('barrel', 0.75), 7.5, 8.3, 1); put(model('crate', 0.9), 7.45, 9.0, 0.2);
    put(kit.woodpile(1.5, 6, 3), 3.45, 8.0, Math.PI / 2); put(kit.woodpile(1.3, 5, 5), 20.4, 8.1, Math.PI / 2);
    put(model('crate', 1), 6.55, 3.9, 0.4); put(model('crate', 0.8), 6.6, 4.5, 1.1); put(model('barrel', 0.8), 6.5, 3.1);
    put(model('barrel', 0.85), 17.5, 3.9); put(model('bucket', 1), 17.6, 4.5); put(model('crate', 0.95), 21.6, 5.0, 0.5);
    put(kit.wheel(0.42), 7.25, 9.25, 0.4, 0.42).rotation.x = -0.28;
    for (const [x, z, k] of [[6.9, 9.35, 4], [17.02, 4.16, 5], [2.0, 5.0, 6], [2.35, 4.85, 7]]) put(kit.sack(k * 11, k % 2 ? 0x9c8458 : 0x84704c), x, z);
    // 빨랫줄 (이웃집 사이)
    {
      const a = v(6.9, 1.10, 1.6), b = v(9.0, 1.13, 2.7); for (const p of [a, b]) kit.cyl(still, 0.026, 0.034, 1.22, 7, bark(), p.x, 0.60, p.z);
      kit.strut(still, a, b, 0.012, 0.012, kit.M.cloth(0xd8c8a0));
      const ry = -Math.atan2(b.z - a.z, b.x - a.x);
      [[0.22, 0.42, 0.62, 0xe8e0d0], [0.5, 0.5, 0.5, 0x7a8a9a], [0.77, 0.36, 0.66, 0xc89a80]].forEach(([t, cw, ch, c]) => { const p = a.clone().lerp(b, t), G2 = new THREE.PlaneGeometry(cw, ch, 5, 4), P2 = G2.attributes.position; for (let i = 0; i < P2.count; i++) P2.setZ(i, Math.sin(P2.getX(i) * 11 + t * 9) * 0.03 * (0.5 - P2.getY(i) / ch)); G2.computeVertexNormals(); const m = mesh(G2, kit.M.cloth(c), p.x, p.y - ch / 2, p.z); m.rotation.y = ry; still.add(m); });
    }
    // 채석장: 동쪽 끝 벼랑을 층층이 떠낸 자리 (quarry.js)
    {
      const q = createQuarry({ mat: W('rockv', 0xffffff, 0.24, { vertexColors: true }, 0.7), n3, mobile: MOBILE, beds: s.stations.filter((st) => st.type === 'bed'), kit }), rope = kit.M.cloth(0x7a6a4c);
      still.add(q.crane(41.55, 13.62, bark(0xa89478), ironM(), rope)); g.add(q.build()); still.add(q.ladder(v(41.9, 0, 8.55), v(43.35, 2.95, 8.3), wood(0x8a7050)));
      const back = cliffM(0xb4aa9a); for (const [x, y, z, R0, sd] of [[48.6, 3.0, -2.2, 3.6, 1], [49.4, 3.6, 5.2, 3.9, 2], [49.0, 3.2, 12.6, 3.7, 3], [49.6, 3.5, 19.4, 4.0, 4], [44.8, 0.6, -4.4, 2.7, 5], [44.9, 0.5, 24.0, 2.6, 6]]) { const c = mesh(crag(R0, 700 + sd, MOBILE ? 9 : 13), back, x, y, z); c.scale.set(1, 0.8, 1); c.rotation.y = sd * 1.3; still.add(c); }
    }
    for (const [x, z] of [[33.5, 9.6], [33.5, 12.4], [10.2, VH - 0.2], [14.8, VH - 0.2]]) put(torchPost(), x, z);
    put(kit.fingerPost([['pick', Math.PI / 2, 1.24], ['block', 0, 1.05], ['tree', -Math.PI / 2, 0.86]]), 13.75, 12.55);
    // 숲 바닥: 낙엽·그늘 (숲 둘레는 큰 나무들이 이미 두른다)
    const ferns = [];
    for (let i = 0; i < 90; i++) {
      const x = 1 + r() * (VW - 2), z = VH + 0.5 + r() * 15;
      if (ground2(x, z) > 0.25) continue;
      ferns.push({ x, z, s: 0.5 + r() * 0.5 });
    }
    g.add(home.undergrowth(ferns));
    // 정거장: 불빛이 바뀌는 대장간 마당·숯가마(home)는 그대로, 나머지는 합친다
    for (const st of s.stations) (['furnace', 'hearth', 'anvil', 'kiln', 'plot'].includes(st.type) ? g : still).add(makeStation(st, s));
    g.add(still);
    still.updateMatrixWorld(true);
    { const pts = []; still.traverse((o) => { if (o.userData.smoke) pts.push(o.getWorldPosition(new THREE.Vector3())); }); if (s.house && s.house.done) pts.push(v(HOUSE.x + 0.30 * HOUSE.w, 4.5, HOUSE.z - 0.16 * HOUSE.d)); smoke = kit.smokes(pts); g.add(smoke.g); }
    foldShadow(still, { cell: 16 }); kit.bake(still, 22);
    feastG = kit.feast(); feastG.position.set(HOUSE.x + 0.3, 0, HOUSE.z + 2.65); feastG.visible = false; g.add(feastG);
    sledG = makeSled();
    g.add(sledG);
    return g;
  }

  // 썰매: 나무 날 두 줄 + 가로대, 위에 뜬 돌 덩어리. 밧줄은 광부 손까지
  let sledG = null;
  function makeSled() {
    const g = new THREE.Group();
    const wd = wood(0x7a6048);
    for (const sx of [-0.32, 0.32]) {
      g.add(mesh(new THREE.BoxGeometry(0.07, 0.08, 1.5), wd, sx, 0.05, 0));
      const tip = mesh(new THREE.BoxGeometry(0.07, 0.08, 0.3), wd, sx, 0.13, 0.82);
      tip.rotation.x = -0.6;
      g.add(tip);
    }
    for (let k = 0; k < 6; k++) g.add(mesh(new THREE.BoxGeometry(0.8, 0.04, 0.12), wd, 0, 0.11, -0.6 + k * 0.24));
    const block = mesh(new THREE.BoxGeometry(1, 1, 1), stone(), 0, 0, 0);
    g.add(block);
    const rope = mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 5), U('fabric', 0xb09060), 0, 0, 0, false);
    g.userData = { block, rope, key: '' };
    g.visible = false;
    return g;
  }
  const ropeB = new THREE.Vector3();
  function updateSled(s) {
    if (!sledG) return;
    const sl = s.sled;
    sledG.visible = !!sl && s.where === 'village';
    const u = sledG.userData;
    if (!sledG.visible) { if (u.rope.parent) u.rope.parent.remove(u.rope); return; }
    const key = sl.kind === 'logs' ? `logs:${sl.logs.length}` : sl.kind === 'fire' ? `fire:${sl.w}` : `${sl.stone}:${sl.size}:${sl.w}`;
    if (key !== u.key) {
      u.key = key;
      if (u.cargo) { sledG.remove(u.cargo); u.cargo.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); u.cargo = null; }
      u.block.visible = sl.kind === 'stone';
      if (sl.kind === 'fire') { u.cargo = woods.cargo(sl); sledG.add(u.cargo); } else if (sl.kind === 'logs') { u.cargo = home.sledLogs(sl); sledG.add(u.cargo); }
      else {
        const B = BLOCKS[sl.size] || BLOCKS[0], k = Math.cbrt(sl.w / (STONES[sl.stone].density * B.w * B.h * B.d));
        u.block.scale.set(B.w * k, B.h * k, B.d * k * 1.4);
        u.block.position.y = 0.13 + (B.h * k) / 2;
        u.block.material = stone(HOSTS[STONES[sl.stone].host].color);
      }
    }
    const p = s.player;
    sledG.position.set(sl.x, 0, sl.z);
    if (sl.held) sledG.rotation.y = Math.atan2(p.x - sl.x, p.z - sl.z);
    // 밧줄: 썰매 앞 → 광부 허리
    if (sl.held) {
      if (!u.rope.parent) scene.add(u.rope);
      const a = tv.set(sl.x + Math.sin(sledG.rotation.y) * 0.85, 0.22, sl.z + Math.cos(sledG.rotation.y) * 0.85), b = ropeB.set(p.x, 0.85, p.z);
      u.rope.position.copy(a).add(b).multiplyScalar(0.5);
      u.rope.scale.set(1, a.distanceTo(b), 1);
      u.rope.lookAt(b); u.rope.rotateX(Math.PI / 2);
    } else if (u.rope.parent) u.rope.parent.remove(u.rope);
  }

  function makeStation(st, s) {
    const map = s.map;
    const hs = home.station(st);
    if (hs) {
      return hs;
    }
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    if (st.type === 'cook') return cook.station(KITCHEN.at[0]);
    if (['loom', 'bench', 'rack', 'vat', 'patch', 'buck', 'block'].includes(st.type)) return g;      // loomkit.js·woodkit.js가 그린다
    if (st.type === 'home') g.add(kit.house({ w: 3.1, d: 2.4, h: 1.75, rise: 1.7, seed: 2, door: -0.45, roofColor: 0xc8683c, shutter: 0x3f7078, chim: [0.3, -0.22], dorm: [0.72], lamp: true, star: true, vine: { x: 1.30, kind: 'rose' } }));
    else if (st.type === 'shop') {
      g.add(kit.shop(orePile));
    } else if (st.type === 'lap') {
      // 보석 작업대: 서쪽에서 마주 선다
      const q = lapBench(T, { small: true, M: (k) => ({ planks: () => W('planks', 0xa9875f, 1.6), wood: () => W('cutwood', 0x9c7044, 2), rough: () => B(0xc7a578), fine: () => B(0x4c443d), polish: () => B(0x9c6a40), water: () => B(0x3e4f50, { roughness: 0.15 }), clay: () => B(0x9d6240) })[k]() }); q.scale.setScalar(0.8); q.position.y = 0.53; q.rotation.y = -Math.PI / 2; g.add(q);
    } else if (st.type === 'smith') {
      g.add(kit.smithy());
      g.userData.sparkAt = { x: st.x - 0.6, y: 0.95, z: st.z - 0.3 };
      spinners.push(g);
    } else if (st.type === 'board') {
      g.add(kit.board());
    } else if (st.type === 'bed') {
      // 채석 면(벼랑은 quarry.js): 지렛대와 쐐기
      const lever = mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.05, 8), ironM(), 0.62, 0.46, 1.18); lever.rotation.z = -0.42; g.add(lever);
      for (let k = 0; k < 4; k++) { const w = mesh(new THREE.BoxGeometry(0.03, 0.09, 0.045), ironM(), 0.3 + k * 0.05, 0.02, 1.32 + (k % 2) * 0.07); w.rotation.set(1.4, k * 0.8, 0); g.add(w); }
    } else if (st.type === 'mason') {
      // 석재 마당: 사 들인 돌 더미와 다듬는 받침
      const r = rng(77), keys = Object.keys(STONES);
      for (let k = 0; k < 7; k++) {
        const c = HOSTS[STONES[keys[k % 3]].host].color, sx = 0.5 + r() * 0.3, sy = 0.3 + r() * 0.2;
        const b = mesh(new THREE.BoxGeometry(sx, sy, 0.4 + r() * 0.2), stone(c), -0.9 + (k % 4) * 0.6, k < 4 ? sy / 2 : 0.45 + sy / 2, -0.6 + (k < 4 ? 0 : 0.1));
        b.rotation.y = (r() - 0.5) * 0.3;
        g.add(b);
      }
      g.add(mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), wood(0x6a5040), 0.6, 0.25, 0.7));
      g.add(mesh(new THREE.BoxGeometry(0.5, 0.25, 0.35), stone(HOSTS.marble.color), 0.6, 0.62, 0.7));
    } else if (st.type === 'mine') {
      const r = rng(5);
      // 바위산: 크고 작은 통바위를 층층이 겹친 벼랑 (굴 입구 둘레는 비운다)
      const rk = [cliffM(0xbcb1a0), cliffM(0xb0a594), cliffM(0xc4b8a4)];
      for (const [x, y, z, R0, sx, sy, sz, sd] of [[0, 3.4, -3.2, 2.3, 1.5, 0.85, 1, 1], [-3.0, 1.3, -2.5, 2.0, 1.0, 1.15, 0.95, 2], [3.1, 1.4, -2.6, 2.1, 1.0, 1.1, 0.95, 3], [-5.4, 0.7, -3.0, 1.7, 1.1, 1.0, 1, 4], [5.6, 0.8, -3.1, 1.8, 1.1, 0.95, 1, 5], [-1.6, 4.6, -4.6, 2.2, 1.2, 1.0, 1, 6], [2.2, 4.4, -4.9, 2.4, 1.2, 1.0, 1, 7], [-4.6, 2.9, -5.2, 2.2, 1.1, 1.1, 1, 8], [5.0, 2.8, -5.4, 2.3, 1.1, 1.0, 1, 9], [-1.95, 0.8, -0.9, 0.85, 0.8, 1.4, 1, 10], [1.95, 0.8, -0.9, 0.85, 0.8, 1.4, 1, 11]]) {
        const c = mesh(crag(R0 * 1.06, 90 + sd, MOBILE ? 11 : 18), rk[sd % 3], x, y, z);
        c.scale.set(sx, sy, sz); c.rotation.y = r() * 6;
        { const p = c.geometry.attributes.position, cs = Math.cos(c.rotation.y), sn = Math.sin(c.rotation.y); for (let k = 0; k < p.count; k++) { const px = p.getX(k) * sx, py = p.getY(k) * sy + y, pz = p.getZ(k) * sz, X = px * cs + pz * sn + x, Z = -px * sn + pz * cs + z; const u = THREE.MathUtils.smoothstep(Math.abs(X), 1.35, 2.9), lo = 2.5 * (1 - u) + py * u; if (Z > -2.9 && py < lo) p.setY(k, (lo - y) / sy); } c.geometry.computeVertexNormals(); }
        g.add(c);
      }
      for (let i = 0; i < 10; i++) { const b = boulder(i, 0.3 + r() * 0.35), sd = i % 2 ? 1 : -1; b.position.set(sd * (2.3 + r() * 3.6), 0, -0.6 + r() * 0.7); b.rotation.y = r() * 6; g.add(b); }
      // 굴: 버팀목이 어둠 속으로 이어진다
      const beam = wood(0x8a6c50);
      g.add(mesh(new THREE.PlaneGeometry(2.2, 2.3), new THREE.MeshBasicMaterial({ color: 0x050403 }), 0, 1.15, -2.3, false));
      for (const sx of [-1, 1]) { const w0 = mesh(new THREE.PlaneGeometry(2.4, 2.4, 1, 1), stone(0x4a4038), sx * 1.12, 1.15, -1.15); w0.rotation.y = -sx * Math.PI / 2; g.add(w0); }
      { const c0 = mesh(new THREE.PlaneGeometry(2.4, 2.4), stone(0x3a322c), 0, 2.3, -1.15); c0.rotation.x = Math.PI / 2; g.add(c0); }
      [0, -0.75, -1.5].forEach((z, i) => {
        const k = i ? wood([0, 0x4a3a2c, 0x2a2018][i]) : beam;
        for (const sx of [-1, 1]) { const q = mesh(new THREE.BoxGeometry(0.24, 2.35, 0.24), k, sx * 1.05, 1.15, z); q.rotation.z = sx * 0.04; g.add(q); }
        g.add(mesh(new THREE.BoxGeometry(2.7, 0.27, 0.3), k, 0, 2.32, z));
      });
      for (const sx of [-1, 1]) kit.strut(g, new THREE.Vector3(sx * 1.02, 1.7, 0.02), new THREE.Vector3(sx * 0.5, 2.22, 0.02), 0.12, 0.12, beam);
      for (let i = 0; i < 6; i++) { const q = mesh(new THREE.BoxGeometry(0.46, 0.06, 0.9), kit.M.plank(0x8a7058), -1.18 + i * 0.47, 2.5, 0.05); q.rotation.x = 0.16; g.add(q); }
      { const l = hangingLantern(); l.position.set(0, 1.72, 0.05); g.add(l); }
      for (const sx of [-1.7, 1.7]) { const b = brazier(); b.position.set(sx, 0, 0.5); g.add(b); }
      const rail = W('metal', 0x8c867e, 1.5, { metalness: 0.42, roughness: 0.55 });
      for (const sx of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 5.2), rail, sx, 0.05, 0.6));
      for (let z = -1.8; z < 3.2; z += 0.42) g.add(mesh(new THREE.BoxGeometry(0.9, 0.06, 0.15), wood(0x7a6048), 0, 0.015, z));
      { const cart = kit.hunt(), q = VILLAGE.props.find((o) => o.kind === 'hunt'); cart.position.set(q.x - st.x, 0, q.z - st.z); cart.rotation.y = 0.62; g.add(cart); }
    } else if (st.type === 'up') {
      // 위로 뚫린 갱: 벽에 기댄 사다리, 위에서 비쳐 드는 바깥빛
      const d = wallDir(map, st) || [0, -1], ry = Math.atan2(-d[0], -d[1]), lad = new THREE.Group(), wd = wood(0x9a7a58), top = 3.6;
      for (const sx of [-0.17, 0.17]) { const q = mesh(new THREE.CylinderGeometry(0.024, 0.03, top, 8), wd, sx, top / 2, 0); lad.add(q); }
      for (let y = 0.2, i = 0; y < top; y += 0.19, i++) { const q = mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.38, 7), wd, 0, y, 0.012); q.rotation.z = Math.PI / 2 + ((i * 7) % 5 - 2) * 0.012; lad.add(q); }
      for (const y of [0.55, 1.5, 2.45]) for (const sx of [-0.17, 0.17]) lad.add(mesh(new THREE.TorusGeometry(0.03, 0.009, 5, 10), U('fabric', 0xa08a60), sx, y, 0).rotateX(Math.PI / 2));
      lad.rotation.x = -0.10;
      const h0 = new THREE.Group(); h0.rotation.y = ry; h0.add(lad); lad.position.set(0, 0, -0.06); g.add(h0);
      const day = s.floor === 1 ? 1 : 0.35;
      const beam = lightShaft(0.34, 0.85, 3.6, 0xa8c0dc, 0.13 * day); beam.position.y = 1.8; g.add(beam);
      const sky = new THREE.PointLight(0xb8d0f0, 7 * day, 5, 1.6); sky.position.set(-d[0] * 0.15, 2.7, -d[1] * 0.15); g.add(sky);
      const c1 = model('crate', 0.52); { const x = -d[0] * 0.1 + d[1] * 0.78, z = -d[1] * 0.1 + d[0] * 0.78; c1.position.set(x, floorY(st.x + x, st.z + z), z); } c1.rotation.y = ry + 0.3; g.add(c1);
      return g;
    } else if (st.type === 'down') {
      // 아래층 굴: 돌벽이 내려가며 어둠에 잠기는 수직갱 + 사다리 끝
      const shaftGeo = new THREE.CylinderGeometry(0.86, 0.7, 2.6, 28, 8, true);
      const sp = shaftGeo.attributes.position, sc2 = new Float32Array(sp.count * 3);
      for (let i = 0; i < sp.count; i++) {
        const k = Math.pow(Math.max(0, (sp.getY(i) + 1.3) / 2.6), 1.6);   // 위 1 → 아래 0
        const a = Math.atan2(sp.getX(i), sp.getZ(i)), j = 1 + (Math.sin(a * 5 + sp.getY(i) * 3) * 0.06);
        sp.setX(i, sp.getX(i) * j); sp.setZ(i, sp.getZ(i) * j);
        sc2[i * 3] = sc2[i * 3 + 1] = sc2[i * 3 + 2] = k * 0.9;
      }
      shaftGeo.setAttribute('color', new THREE.BufferAttribute(sc2, 3));
      shaftGeo.computeVertexNormals();
      const shaft = mesh(shaftGeo, W('rock', 0xb8a898, 0.6, { vertexColors: true, side: THREE.BackSide }), 0, -1.28, 0, false);
      shaft.receiveShadow = true;
      g.add(shaft);
      g.add(mesh(new THREE.CircleGeometry(0.75, 28), new THREE.MeshBasicMaterial({ color: 0x020203 }), 0, -2.5, 0, false).rotateX(-Math.PI / 2));
      const rail = wood(0x9a7a58), tim = wood(0x8a7060);
      for (const x of [-0.16, 0.16]) { const r0 = mesh(new THREE.CylinderGeometry(0.024, 0.028, 2.9, 8), rail, x, -0.72, -0.44); r0.rotation.x = -0.10; g.add(r0); }
      for (let k = 0; k < 14; k++) { const y = 0.58 - k * 0.19, q = mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.36, 7), rail, 0, y, -0.44 - (y + 0.72) * 0.10); q.rotation.z = Math.PI / 2; g.add(q); }
      // 갱 입구를 두른 통나무 틀과 널
      for (const [x, z, L, ry] of [[0, -0.72, 1.75, 0], [0, 0.72, 1.75, 0], [-0.72, 0, 1.75, 1], [0.72, 0, 1.75, 1]]) { const q = mesh(new THREE.CylinderGeometry(0.075, 0.085, L, 10), tim, x, ry ? 0.115 : 0.05, z); q.rotation.set(ry ? Math.PI / 2 : 0, 0, ry ? 0 : Math.PI / 2); g.add(q); }
      const r = rng(9);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + r() * 0.2, p = mesh(lumpy(0.07 + r() * 0.07, 2, 400 + i, 0.25), rubbleM); p.position.set(Math.cos(a) * (0.98 + r() * 0.12), 0.02, Math.sin(a) * (0.98 + r() * 0.12)); p.scale.y = 0.6; p.rotation.y = r() * 6; g.add(p); }
      // 갱을 가로질러 세운 나무틀: 도르래에 건 밧줄로 광석 통을 끌어 올린다. 걸린 등불로 멀리서도 내려가는 곳이 보인다
      for (const x of [-1, 1]) { rod(g, [x * 1.10, 0, 0], [x * 0.98, 1.70, 0], 0.085, 0.072, tim, 9); rod(g, [x * 0.99, 1.28, 0], [x * 0.66, 1.66, 0], 0.040, 0.036, tim, 7); rod(g, [x * 1.08, 0.02, -0.34], [x * 1.02, 0.98, -0.02], 0.045, 0.040, tim, 7); rod(g, [x * 1.08, 0.02, 0.34], [x * 1.02, 0.98, 0.02], 0.045, 0.040, tim, 7); }
      rod(g, [-1.20, 1.735, 0], [1.20, 1.735, 0], 0.082, 0.078, tim, 9);
      { const rope = kit.M.cloth(0xb39c6e), wheel = mesh(new THREE.TorusGeometry(0.105, 0.022, 7, 20), wood(0x7a5c40), 0, 1.50, 0); g.add(wheel); for (let i = 0; i < 3; i++) { const q = mesh(new THREE.BoxGeometry(0.19, 0.022, 0.016), wood(0x7a5c40), 0, 1.50, 0); q.rotation.z = i * Math.PI / 3; g.add(q); } rod(g, [0, 1.50, -0.05], [0, 1.50, 0.05], 0.012, 0.012, ironM(), 6); for (const z of [-0.038, 0.038]) g.add(mesh(new THREE.BoxGeometry(0.022, 0.20, 0.008), ironM(), 0, 1.575, z)); rod(g, [0.118, 1.50, 0], [0.118, 0.44, 0], 0.0095, 0.0095, rope, 6); rod(g, [-0.118, 1.50, 0], [-0.90, 0.62, 0.02], 0.0095, 0.0095, rope, 6); g.add(mesh(new THREE.TorusGeometry(0.052, 0.0095, 5, 14), rope, -0.985, 0.60, 0.075)); const b = model('bucket', 0.56); b.position.set(0.118, 0.13, 0); g.add(b); }
      const l = hangingLantern(); l.scale.setScalar(0.72); l.position.set(-0.50, 1.22, 0.02); g.add(l); rod(g, [-0.50, 1.38, 0.02], [-0.50, 1.68, 0.02], 0.005, 0.005, ironM(), 4);
      return g;
    } else if (st.type === 'relic') {
      // 무너진 갱: 부러진 버팀목, 쏟아진 돌, 그 밑의 꺼진 등
      const d = wallDir(map, st) || [0, -1], h0 = new THREE.Group(), wd = wood(0x7a6048), r = rng(41); h0.rotation.y = Math.atan2(-d[0], -d[1]); g.add(h0);
      const bar = (L, w, x, y, z, rx, ry, rz) => { const q = mesh(new THREE.BoxGeometry(w, L, w), wd, x, y, z); q.rotation.set(rx, ry, rz); h0.add(q); return q; };
      bar(1.15, 0.13, -0.46, 0.52, -0.14, 0.12, 0.2, 0.10); bar(0.9, 0.13, 0.44, 0.34, -0.06, 0.5, 0.4, -0.72); bar(1.35, 0.14, 0.02, 0.60, -0.20, 0.1, 0.1, 1.12);
      for (let i = 0; i < 5; i++) { const q = mesh(new THREE.ConeGeometry(0.016 + r() * 0.012, 0.13 + r() * 0.1, 4), wd, -0.52 + r() * 0.12, 1.08 + r() * 0.05, -0.08 + r() * 0.08); q.rotation.set(r() - 0.5, r() * 6, r() - 0.5); h0.add(q); }
      for (let i = 0; i < 17; i++) { const R0 = 0.07 + r() * r() * 0.2, q = mesh(lumpy(R0, 2, 700 + i, 0.3), rubbleM, (r() - 0.5) * 1.35, R0 * 0.45, -0.34 + r() * 0.42 + (i % 4 === 0 ? 0.18 : 0)); q.rotation.set(r() * 6, r() * 6, 0); h0.add(q); }
      // 돌 틈에 기댄 등. 초는 밑동까지 탔고, 남은 유리가 이쪽 등불을 받아 옅게 반짝인다 (멀리서도 눈에 띄게)
      const a0 = h0.rotation.y, lx = 0.10, lz = 0.25, fy = floorY(st.x + lx * Math.cos(a0) + lz * Math.sin(a0), st.z - lx * Math.sin(a0) + lz * Math.cos(a0)), l = model('relic', 0.46); l.position.set(lx, fy + 0.030, lz); l.rotation.set(-0.34, 0.55, 0.24, 'YXZ'); h0.add(l); foldShadow(l); l.userData.live = true;
      const gl0 = glowSprite(0xffe6be, 0.13, 0.20); gl0.position.set(0.08, fy + 0.13, 0.33); h0.add(gl0); pulses.push(gl0); relicG = { l, gl0 };
      return g;
    } else if (st.type === 'chest') {
      const wd = wood(0x8a6a50), iron = ironM();
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.42, 0.5), wd, 0, 0.21, 0));
      for (const x of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.06, 0.44, 0.52), iron, x, 0.21, 0));
      const lid = new THREE.Group();
      lid.position.set(0, 0.42, -0.25);
      const top = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.8, 16, 1, false, 0, Math.PI), wd, 0, 0, 0.25);
      top.rotation.z = Math.PI / 2;
      lid.add(top);
      for (const x of [-0.3, 0.3]) { const b = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16, 1, false, 0, Math.PI), iron, x, 0, 0.25); b.rotation.z = Math.PI / 2; lid.add(b); }
      lid.add(mesh(new THREE.BoxGeometry(0.1, 0.12, 0.04), B(0xc8a050, { metalness: 0.9, roughness: 0.3 }), 0, 0.02, 0.52));
      g.add(kit.bake(lid)); foldShadow(lid); lid.userData.live = true;
      lids.push({ lid, st });
      const d = wallDir(map, st); g.rotation.y = d ? Math.atan2(-d[0], -d[1]) : Math.PI; g.scale.setScalar(0.66);
      if (d) { g.position.x += d[0] * 0.12; g.position.z += d[1] * 0.12; }
      return g;
    }
    if (st.type === 'plot') return g;   // 집터 이름표는 home-scene이 값과 함께 단다
    // 이름은 진짜 간판·팻말로
    if (st.type === 'mine') { const b = kit.box(g, 0.95, 0.24, 0.05, kit.M.plank(0x6a4c30), 0, 2.32, 0.19); b.rotation.x = -0.04; for (const [k, x, w] of [['star', -0.30, 0.13], ['pick', 0, 0.21], ['star', 0.30, 0.13]]) { const q = kit.icon(k, w); q.position.set(x, 2.32, 0.222); q.rotation.x = -0.04; g.add(q); } }
    else if (st.type === 'mason') { const q = kit.stakeSign(['block', 'log'], 2); q.position.set(1.35, 0, 0.9); q.rotation.y = 0.2; g.add(q); }
    else if (st.type === 'bed') { const q = kit.stakeSign('block', st.z > 14 ? 4 : st.z > 8 ? 6 : 1); q.position.set(-0.3, 0, -1.75); q.rotation.y = -Math.PI / 2; g.add(q); }
    return g;
  }

  // ---- 광산: 갱도 ----
  function buildMine(s) {
    mode = 'mine';
    const g = new THREE.Group();
    const { w, h } = s.map;
    const r = rng(hash(s.visits, s.floor));
    // 깊이마다 바위가 다르다(data ROCKS): 석회암 → 운모편암 → 화강암 → 대리암, 맨 밑에는 킴벌라이트 기둥
    const rock = rockOf(s.floor), pipe = s.map.pipe || null, [rockC, floorC, rockSat, sky] = STRATA[rock]; setRock(rockU, HOSTS[rock].look, pipe);
    scene.background = new THREE.Color(0x0c0d10);
    scene.environment = envMine;
    scene.fog = new THREE.FogExp2(0x15151a, 0.040);
    setEnvScale(0.65);
    hemi.color.set(0x8c99a4); hemi.groundColor.set(0x5c5146); hemi.intensity = sky;
    sun.intensity = 0; sun.castShadow = false;
    skyD.root.visible = false; sky0 = null; aura.intensity = 5.6; aura.castShadow = true; aura.visible = true; aura.distance = 16;
    lampLight.intensity = 1.1;
    bloom.strength = 0.6; bloom.threshold = 0.75; bloom.radius = 0.6;
    grade.uniforms.vignette.value = 0.35; grade.uniforms.sat.value = 1.04; grade.uniforms.gam.value = 0.92;
    renderer.toneMappingExposure = 1.05; paintU.value = 1; fireTint(0xffbe88); toonLight.sun.set(0, 1, 0); toonLight.k.set(0, 0, 0.25, 0.17);

    const near = (x, z) => {
      let d = 9;
      const cx = Math.floor(x), cz = Math.floor(z);
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        if (!isWall(s.map, cx + dx, cz + dz)) continue;
        const px = Math.max(cx + dx, Math.min(x, cx + dx + 1)), pz = Math.max(cz + dz, Math.min(z, cz + dz + 1));
        d = Math.min(d, Math.hypot(x - px, z - pz));
      }
      return d;
    };
    const track0 = railPath(s, near), onTrack = (x, z) => { let m = 9; for (const q of track0) m = Math.min(m, (q.x - x) ** 2 + (q.z - z) ** 2); return Math.sqrt(m); };
    // 바닥: 돌길 질감, 벽 가까이일수록 어둡고 솟는다
    const geo = new THREE.PlaneGeometry(w, h, w * 3, h * 3);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [], splat = new Float32Array(pos.count);
    const tint = new THREE.Color(floorC), c = new THREE.Color();
    floorY = (x, z) => ((noise2(x * 1.3, z * 1.3, 7) - 0.5) * 0.12 + Math.max(0, 0.7 - near(x, z)) * 0.35) * (track0.length ? Math.min(1, Math.max(0, (onTrack(x, z) - 0.30) / 0.45)) : 1);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + w / 2, z = pos.getZ(i) + h / 2;
      const nd = near(x, z);
      pos.setY(i, floorY(x, z));
      c.copy(tint).multiplyScalar(0.45 + 0.55 * Math.min(1, nd / 1.4));
      if (pipe) { const k = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - pipe.x, z - pipe.z), pipe.r - 0.25, pipe.r + 0.25); c.r *= 1 - 0.50 * k; c.g *= 1 - 0.38 * k; c.b *= 1 - 0.36 * k; }
      colors.push(c.r, c.g, c.b);
      splat[i] = Math.max(0, noise2(x * 0.4, z * 0.4, 3) - 0.55) * 2.5;
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 1));
    // 아래층 굴 자리는 바닥을 뚫는다 (수직갱이 보이게)
    {
      const holes = s.stations.filter((st) => st.type === 'down');
      if (holes.length) {
        const idx = geo.index.array, keep = [];
        for (let k = 0; k < idx.length; k += 3) {
          const cx = (pos.getX(idx[k]) + pos.getX(idx[k + 1]) + pos.getX(idx[k + 2])) / 3 + w / 2, cz = (pos.getZ(idx[k]) + pos.getZ(idx[k + 1]) + pos.getZ(idx[k + 2])) / 3 + h / 2;
          if (!holes.some((st) => Math.hypot(cx - st.x, cz - st.z) < 0.78)) keep.push(idx[k], idx[k + 1], idx[k + 2]);
        }
        geo.setIndex(keep);
      }
    }
    geo.computeVertexNormals();
    const floorMat = track(terrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), T.trail, T.rock, 0.45, 1.3), 1); floorMat.userData.tr.tSat.value = rockSat;
    g.add(mesh(geo, floorMat, w / 2, 0, h / 2, false));

    // 굴: 칸 지도를 따라 깎인 통바위 한 덩어리(벽·천장, cave.js). 광맥 면 자리는 막장으로 비워 둔다
    const base = new THREE.Color(rockC); rubbleM = W('rock', new THREE.Color(rockC).multiplyScalar(0.80).getHex(), 0.6, { name: 'rubble' }, 1.0); rubbleM.userData.tp.tpSat.value = rockSat;
    wallTint.copy(base); wallSat = rockSat;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();
    {
      const faces = s.nodes.flatMap((n) => { const d = wallDir(s.map, n); return d ? [spotOf(n, d, faceOf(n))] : []; });
      cave = buildCave(s.map, { faces, tall: s.stations.filter((st) => st.type === 'up').map((st) => ({ x: st.x, z: st.z, r: 0.75 })), seed: hash(s.seed || 1, s.floor), fine: MOBILE ? 0.2 : 0.16, tint: [base.r, base.g, base.b] });
      const wm = W('rock', 0xffffff, 0.45, { vertexColors: true, name: 'gut' }, 1.5); if (!wm.userData.rock) { wm.userData.rock = 1; rockShader(wm, rockU); } const walls = mesh(cave.geo, wm, 0, 0, 0, false); wm.userData.tp.tpSat.value = rockSat;
      wallMesh = walls;
      wallItems = [];
      g.add(walls); for (const b of cave.bands) g.add(mesh(b.geo, bandMat(b.type, b.over), 0, 0, 0, false));
      runs.clear(); for (const q of faces) runs.set(q.id, q.ends.flatMap((e) => (e.on ? [FACE.h - (e.y - 0.1) / PS, e.w / PS] : [0, 0])));
    }

    // 바닥 자갈
    const pebbles = new THREE.InstancedMesh(lumpy(0.07, 1, 77, 0.3), stone(0xffffff), 160);
    for (let k = 0; k < 160; k++) {
      let x, z;
      do { x = r() * w; z = r() * h; } while (isWall(s.map, Math.floor(x), Math.floor(z)) || onTrack(x, z) < 0.34);
      const s2 = 0.5 + r() * 1.4;
      pebbles.setMatrixAt(k, m4.compose(p3.set(x, floorY(x, z) + 0.01, z), q.setFromEuler(e.set(r(), r(), r())), sc.set(s2, s2 * 0.5, s2)));
      pebbles.setColorAt(k, col.copy(base).multiplyScalar(0.26 + r() * 0.22));
    }
    pebbles.receiveShadow = true; pebbles.castShadow = !MOBILE;
    g.add(pebbles);

    if (track0.length) g.add(makeRails(track0, s.floor));
    const taken = (x, z) => s.nodes.some((n) => Math.floor(n.x) === x && Math.floor(n.z) === z) || s.stations.some((st) => Math.abs(st.x - x - 0.5) < 1.2 && Math.abs(st.z - z - 0.5) < 1.2);
    // 동발: 굴이 한두 칸, 세 칸으로 좁아지는 목마다. 한 곳 걸러 등불을 건다
    const used = [], open = (x, z) => !isWall(s.map, x, z);
    for (const W of [1, 2, 3]) for (let z = 2; z < h - 2; z++) for (let x = 1; x < w - W; x++) for (const dir of [0, 1]) {
      const at = (a, b) => (dir ? open(x + b, z + a) : open(x + a, z + b)), cx = dir ? x + 0.5 : x + W / 2, cz = dir ? z + W / 2 : z + 0.5; let ok = used.length < 6 && !at(-1, 0) && !at(W, 0);
      for (let a = 0; a < W && ok; a++) for (let b = -2; b <= 2; b++) if (!at(a, b)) ok = false;
      if (!ok || s.nodes.some((n) => Math.hypot(n.x - cx, n.z - cz) < W / 2 + 0.9) || s.stations.some((st) => Math.hypot(st.x - cx, st.z - cz) < 2) || used.some((q) => Math.hypot(q.x - cx, q.z - cz) < 5)) continue;
      // 굴 겉까지 재서 기둥과 보를 맞춘다
      const P = (a, b) => (dir ? [cx + b, cz - a] : [cx + a, cz + b]), wall = (sg, y, b) => { let t = 0.2; for (; t < W / 2 + 0.6; t += 0.03) { const [px, pz] = P(sg * t, b); if (cave.solid(px, y, pz)) break; } return t; };
      const fit = (b) => { let top = 9; for (let a = -W / 2 + 0.45; a <= W / 2 - 0.44; a += 0.15) { const [px, pz] = P(a, b); let y = 1.2; while (y < 2.6 && !cave.solid(px, y, pz)) y += 0.04; top = Math.min(top, y); } top = Math.min(1.98, Math.max(1.42, top - 0.17)); const near2 = (sg) => Math.min(wall(sg, 0.25, b), wall(sg, 0.6, b)) - 0.07; return { l: near2(-1), r: near2(1), lt: Math.max(0.36, wall(-1, top, b) - 0.05), rt: Math.max(0.36, wall(1, top, b) - 0.05), top, y: floorY(...P(0, b)) }; };
      const F = [fit(-0.44), fit(0.44)]; if (F.some((f) => f.l < 0.38 || f.r < 0.38) || (track0.length && [-1, 1].some((sg) => F.some((f, i) => onTrack(...P(sg * (sg < 0 ? f.l : f.r), i ? 0.44 : -0.44)) < 0.36)))) continue;
      used.push({ x: cx, z: cz, W, dir }); const sp = new THREE.Group(); sp.position.set(cx, 0, cz); sp.rotation.y = dir ? Math.PI / 2 : 0; sp.add(timbering(r, used.length % 2 === 1, (b) => F[b > 0 ? 1 : 0])); g.add(sp);
    }
    // 벽 쪽 빈칸 (장식 자리)
    const wallSpots = [];
    for (let z = 1; z < h - 1; z++) for (let x = 1; x < w - 1; x++) {
      if (isWall(s.map, x, z) || taken(x, z) || used.some((q) => Math.hypot(q.x - x - 0.5, q.z - z - 0.5) < q.W / 2 + 0.7)) continue;
      for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (isWall(s.map, x + dx, z + dz)) wallSpots.push({ x, z, dx, dz });
    }
    const takeSpot = () => wallSpots.splice(Math.floor(r() * wallSpots.length), 1)[0];
    // 칸 가운데에서 벽 쪽으로 나아가 굴 겉에 닿는 자리
    const onWall = (sp, y) => { let t = 0.1; const x = sp.x + 0.5, z = sp.z + 0.5; while (t < 0.95 && !cave.solid(x + sp.dx * t, y, z + sp.dz * t)) t += 0.02; t -= 0.02; return { x: x + sp.dx * t, z: z + sp.dz * t }; };
    // 벽걸이 횃불
    const torchCount = Math.min(8, 3 + Math.floor((w * h) / 200));
    for (let k = 0; k < torchCount && wallSpots.length; k++) {
      const sp = takeSpot();
      const t = new THREE.Group(), at = onWall(sp, 1.02);
      t.position.set(at.x, 1.02, at.z);
      t.rotation.y = Math.atan2(-sp.dx, -sp.dz);
      const stick = mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.36, 8), bark(), 0, 0.02, 0.12);
      stick.rotation.x = 0.42;
      const wrap = mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.1, 8), B(0x2a1c14, { roughness: 1 }), 0, 0.18, 0.195); wrap.rotation.x = 0.42;
      const ringM = mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 12), ironM(), 0, 0.0, 0.11); ringM.rotation.x = Math.PI / 2 + 0.42;
      t.add(stick, wrap, ringM, mesh(new THREE.BoxGeometry(0.02, 0.02, 0.12), ironM(), 0, -0.01, 0.045), mesh(new THREE.BoxGeometry(0.06, 0.12, 0.02), ironM(), 0, -0.02, -0.01));
      const f = makeFire(0.5, 1.5);
      f.position.set(0, 0.2, 0.21); f.userData.off = [-sp.dx * 0.62, -sp.dz * 0.62];
      t.add(f);
      g.add(t);
    }
    // 등잔 자리: 캐던 자리의 버력 곁, 벽 틈에 박은 쇠못, 트인 자리의 천장 (곳곳에 켜 둔 것은 게임 편의)
    {
      const lit = [], far = (p, d) => lit.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > d), N = Math.min(8, 4 + Math.floor(w * h / 190));
      const spot = (d, y) => { for (let t = 0; t < 24 && wallSpots.length; t++) { const sp = takeSpot(), at = onWall(sp, y); if (Math.abs(at.x - sp.x - 0.5) + Math.abs(at.z - sp.z - 0.5) < 0.86 && far(at, d) && onTrack(at.x, at.z) > 0.55) { lit.push(at); return [sp, at]; } } return null; };
      for (let k = 0; k < N; k++) { const q = spot(3.6, 0.2); if (!q) break; g.add(nook(k % 2 ? 3 : (k / 2 + s.floor) % 3, ...q, r)); }
      for (let k = 0; k < N; k++) { const y = 0.98 + r() * 0.16, q = spot(2.4, y); if (!q) break; const [sp, at] = q, o = tallowLamp(4.4, [-sp.dx * 0.45, -sp.dz * 0.45], true); o.position.set(at.x, y, at.z); o.rotation.y = Math.atan2(-sp.dx, -sp.dz); g.add(o); }
      for (let k = 0, t = 0; k < 4 && t < 80; t++) { const x = 1 + r() * (w - 2), z = 1 + r() * (h - 2); if (cave.dist(x, z) > -0.9 || !far({ x, z }, 2.2)) continue; let y = 2.95; while (y > 1.4 && cave.solid(x, y, z)) y -= 0.04; if (y < 1.75) continue; lit.push({ x, z }); k++; const l = hangingLantern(2.4); l.scale.setScalar(0.72); l.position.set(x, 1.46, z); g.add(l); rod(g, [x, 1.62, z], [x, y + 0.10, z], 0.0065, 0.0065, ironM(), 5); }
    }
    // 종유석 (물에 녹는 석회암과 대리암에서만 자란다)
    if (rock === 'limestone' || rock === 'marble') {
      const drip = W('rock', rock === 'marble' ? 0xc4bfb6 : 0xa89a86, 0.6, {}, 1.0), geo0 = [0, 1, 2].map((k) => { const L = [0.34, 0.5, 0.24][k], pts = []; for (let i = 0; i <= 9; i++) { const t = i / 9; pts.push(new THREE.Vector2(0.002 + 0.055 * (1 - t) ** 1.7 * (1 + 0.16 * Math.sin(t * 17 + k)), -t * L)); } return new THREE.LatheGeometry(pts, 9); });
      for (let k = 0; k < 26; k++) {
        const x = 1 + r() * (w - 2), z = 1 + r() * (h - 2); if (cave.dist(x, z) > -0.5) continue;
        let y = 2.9; while (y > 1.2 && cave.solid(x, y, z)) y -= 0.04; if (y <= 1.45) continue;
        const n = 1 + Math.floor(r() * 3); for (let j = 0; j < n; j++) { const q = mesh(geo0[(k + j) % 3], drip, x + (r() - 0.5) * 0.26, y + 0.09, z + (r() - 0.5) * 0.26); q.scale.setScalar(0.6 + r() * 0.6); g.add(q); }
      }
    }
    // 고인 물
    const water = track(new THREE.MeshPhysicalMaterial({ color: 0x0d2a31, roughness: 0.22, specularIntensity: 0.6, metalness: 0, transparent: true, opacity: 0.78, depthWrite: false, vertexColors: true }), 0.5);
    for (let k = 0, n = 0; k < 40 && n < 5; k++) { const x = 1 + r() * (w - 2), z = 1 + r() * (h - 2); if (cave.dist(x, z) > -0.75 || taken(Math.floor(x), Math.floor(z))) continue; const q = mesh(new THREE.RingGeometry(0.001, 0.36 + r() * 0.34, 30, 4), water, x, 0.028, z, false), pp = q.geometry.attributes.position, ca = new Float32Array(pp.count * 4); if (onTrack(x, z) < 1.1) continue; for (let i = 0; i < pp.count; i++) { const a = Math.atan2(pp.getY(i), pp.getX(i)), f = 1 + 0.25 * Math.sin(a * 3 + k) + 0.14 * Math.sin(a * 5 + k * 2), e = Math.floor(i / 31) / 4; pp.setXY(i, pp.getX(i) * f, pp.getY(i) * f * 0.8); ca.set([1, 1, 1, e > 0.9 ? 0 : 1], i * 4); } q.geometry.setAttribute('color', new THREE.BufferAttribute(ca, 4)); q.rotation.x = -Math.PI / 2; g.add(q); n++; }
    // 낡은 짐·바위
    for (let k = 0; k < 7 && wallSpots.length; k++) {
      const sp = takeSpot();
      const roll = r();
      const o = roll < 0.4 ? boulder(Math.floor(r() * 6), 0.15 + r() * 0.12, rubbleM) : roll < 0.65 ? model('crate', 0.52) : roll < 0.85 ? model('barrel', 0.5) : model('bucket', 0.62);
      { const x = sp.x + 0.5 + sp.dx * 0.25, z = sp.z + 0.5 + sp.dz * 0.25; o.position.set(x, Math.min(floorY(x, z), floorY(x - sp.dx * 0.2, z - sp.dz * 0.2)), z); }
      o.rotation.y = r() * 6;
      g.add(o);
    }
    for (const st of s.stations) g.add(makeStation(st, s));
    foldShadow(g, { cell: 7 }); return kit.bake(g, 9);
  }

  // ---- 광차 길: 사다리에서 아래층 갱까지, 벽에서 떨어져 굽이도는 길 (그림만) ----
  function railPath(s, near) {
    const a = s.stations.find((q) => q.type === 'up'), b = s.stations.find((q) => q.type === 'down'), { w, h } = s.map; if (!a || !b) return [];
    const K = (x, z) => z * w + x, D = new Float32Array(w * h).fill(1e9), from = new Int32Array(w * h).fill(-1), open = new Set(), s0 = K(Math.floor(a.x), Math.floor(a.z)), e0 = K(Math.floor(b.x), Math.floor(b.z)), busy = new Set(s.nodes.map((n) => K(Math.floor(n.x), Math.floor(n.z)))); D[s0] = 0; open.add(s0);
    while (open.size) { let u = -1; for (const q of open) if (u < 0 || D[q] < D[u]) u = q; open.delete(u); if (u === e0) break; const x = u % w, z = (u - x) / w; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = x + dx, Z = z + dz, v = K(X, Z); if (isWall(s.map, X, Z) || busy.has(v) || (dx && dz && (isWall(s.map, X, z) || isWall(s.map, x, Z)))) continue; const c = D[u] + Math.hypot(dx, dz) * (1 + 2.2 * Math.max(0, 1.6 - near(X + 0.5, Z + 0.5))); if (c < D[v]) { D[v] = c; from[v] = u; open.add(v); } } }
    if (from[e0] < 0) return []; let P = []; for (let u = e0; u >= 0; u = from[u]) P.unshift({ x: (u % w) + 0.5, z: Math.floor(u / w) + 0.5 }); P[0] = { x: a.x, z: a.z }; P[P.length - 1] = { x: b.x, z: b.z };
    P = P.filter((q, i) => i === 0 || i === P.length - 1 || i % 2 === 0); for (let k = 0; k < 3; k++) { const Q = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1]; Q.push({ x: p.x * 0.75 + q.x * 0.25, z: p.z * 0.75 + q.z * 0.25 }, { x: p.x * 0.25 + q.x * 0.75, z: p.z * 0.25 + q.z * 0.75 }); } Q.push(P[P.length - 1]); P = Q; }
    const R = [], step = 0.17; let acc = 0; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], l = Math.hypot(q.x - p.x, q.z - p.z); let t = step - acc; while (t <= l) { R.push({ x: p.x + (q.x - p.x) * t / l, z: p.z + (q.z - p.z) * t / l }); t += step; } acc = l - (t - step); }
    return R.filter((q) => Math.hypot(q.x - a.x, q.z - a.z) > 0.95 && Math.hypot(q.x - b.x, q.z - b.z) > 1.12);
  }
  function makeRails(P, seed) {
    const g = new THREE.Group(), n = P.length; if (n < 8) return g; const r = rng(seed * 7 + 5), dir = (i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
    const S = new THREE.InstancedMesh(new THREE.BoxGeometry(0.60, 0.045, 0.115), wood(0x55422f), Math.ceil(n / 2)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0; for (let i = 0; i < n; i += 2) { const [dx, dz] = dir(i); S.setMatrixAt(k++, m.compose(new THREE.Vector3(P[i].x, 0.012 + r() * 0.008, P[i].z), q.setFromEuler(e.set((r() - 0.5) * 0.05, Math.atan2(dx, dz) + (r() - 0.5) * 0.14, (r() - 0.5) * 0.04)), new THREE.Vector3(0.92 + r() * 0.16, 1, 0.85 + r() * 0.3))); } S.count = k; S.receiveShadow = true; g.add(S);
    // 레일: 네모 단면을 길 따라 민다
    const V0 = [], I = [], C = [[-0.013, 0.030], [-0.016, 0.066], [0.016, 0.066], [0.013, 0.030]]; for (const sd of [-1, 1]) { let prev = -1; for (let i = 0; i < n; i++) { const [dx, dz] = dir(i), b = V0.length / 3; for (const [o, y] of C) { const u = sd * 0.185 + o; V0.push(P[i].x - dz * u, y, P[i].z + dx * u); } if (prev >= 0) for (let j = 0; j < 3; j++) I.push(prev + j, b + j, prev + j + 1, prev + j + 1, b + j, b + j + 1); prev = b; } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(V0, 3)); G.setIndex(I); const H = G.toNonIndexed(); H.computeVertexNormals(); g.add(mesh(H, W('metal', 0x3a3430, 1.2, { metalness: 0.40, roughness: 0.55, side: THREE.DoubleSide })));
    return g;
  }

  // ---- 카메라가 뚫고 들어가면 안 되는 곳 ----
  const HOUSES = { home: [1.7, 1.4], shop: [1.55, 0.95], smith: [2.1, 1.2] };
  function villageWorld(s) {
    const { w, h } = s.map, box = [];
    for (const st of s.stations) if (st.hw) box.push([st.x, st.z, st.hw + 0.12, st.hd + 0.12, ...HOUSES[st.type]]);
    box.push([VILLAGE.props[0].x, VILLAGE.props[0].z, 1.95, 1.5, 2.7, 1.6], [VILLAGE.props[1].x, VILLAGE.props[1].z, 1.9, 1.45, 1.8, 1.5]);
    { const b = s.stations.find((q) => q.type === 'board'); if (b) box.push([b.x, b.z, 0.68, 0.30, 1.25, 0.32]); }
    const fence = (x, z) => x > -0.05 && x < VW + 0.05 && z > -0.05 && z < VH - 0.6 && (x < 0.3 || x > VW - 0.3 || z < 0.3 || z > VH - 1) && !(Math.abs(x - 12.5) < 1.7 && z > 15) && !(x > 20 && Math.abs(z - 11.5) < 1.7);
    return {
      open: true, ground: (x, z) => hillAt(x, z, w, h),
      solid: (x, y, z) => {
        if (x > 43.3 && z < 23.6 && y < 4.5) return true; if (y < 2.4 && Math.hypot(x - 44.9, z - 24) < 2.6) return true;      // 벼랑과 그 끝의 큰 바위
        if (z < 1.35 && Math.abs(x - 12) < 6 && y < 5 - Math.abs(x - 12) * 0.5) return true;
        if (y < 1.9 && fence(x, z)) return true;
        for (const [bx, bz, hw, hd, bh, rise] of box) { const dx = Math.abs(x - bx), dz = Math.abs(z - bz); if (dx < hw && dz < hd && y < bh + rise * (1 - dz / hd)) return true; }
        return y < hillAt(x, z, w, h) + 0.1;
      },
    };
  }
  let cave = null;
  // 카메라: 벽에서 반 걸음(0.32) 떨어지게 민다 — 바짝 붙으면 바위 그림이 늘어지고 광맥 면이 종잇장처럼 보인다
  const offWall = (p) => { if (!cave) return; for (let i = 0; i < 3; i++) { const F = cave.field, over = F(p.x, p.y, p.z, false) + 0.32; if (over <= 0) return; const e = 0.07, gx = F(p.x + e, p.y, p.z, false) - F(p.x - e, p.y, p.z, false), gz = F(p.x, p.y, p.z + e, false) - F(p.x, p.y, p.z - e, false), l = Math.hypot(gx, gz); if (l < 1e-3) return; const m = Math.min(over, 0.2); p.x -= gx / l * m; p.z -= gz / l * m; } };
  function mineWorld(s) { return { ground: () => 0, push: offWall, solid: (x, y, z) => (cave ? cave.solid(x, y, z) : isWall(s.map, Math.floor(x), Math.floor(z))) }; }

  // 지은 마을은 쥐고 있다가 광산에서 돌아오면 그대로 다시 쓴다 (다시 짓는 데 휴대폰에서 몇 초가 걸린다)
  let town = null, homeSeed = null, room = null;      // room: 누나의 집 안 (room.js). 마을과 함께 지어 두고 그 안의 장면에서만 보인다
  const drop = (w) => w.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
  const dropNode = (m) => { scene.remove(m); drop(m); allMats.delete(m.userData.patch.material); };
  function rebuild(s) {
    const vil = s.where === 'village', k = `${s.seed}:${!!(s.house && s.house.done)}:${!!s.life}`; if (room) room.hide();
    scene.remove(world);
    if (sledG && sledG.userData.rope.parent) sledG.userData.rope.parent.remove(sledG.userData.rope);
    if (town && town.world === world) Object.assign(town, { sledG, fires, lids, spinners, pulses, turning, smoke, musa, feastG, room }); else drop(world);
    for (const m of nodeMeshes.values()) dropNode(m);
    nodeMeshes.clear();
    P.length = 0; SP.length = 0;
    for (const e of EM) e.life = 0;
    wallMesh = null; sledG = null; wallItems = []; fires = []; pendingFires = []; lids = []; spinners = []; pulses = [];
    turning = []; smoke = null; musa = null; feastG = null; relicG = null; room = null;
    if (homeSeed !== s.seed) { homeSeed = s.seed; home.reset(); }
    home.root.visible = vil; woods.reset(); woods.root.visible = vil; if (herbs) herbs.root.visible = vil; if (cook) { cook.reset(); cook.root.visible = vil; } if (yard) { yard.reset(); yard.root.visible = vil; }
    if (vil) openAir();
    if (vil && town && town.k === k) { ({ world, sledG, fires, lids, spinners, pulses, turning, smoke, musa, feastG, room } = town); scene.add(world); }
    else {
      if (vil && town) { drop(town.world); town = null; }
      world = vil ? buildVillage(s) : buildMine(s); if (vil && s.life) { const out = world; room = createRoom({ kit, W, U, mesh, lumpy, model, makeFire, gear: hero.gear }); room.out = out; world = new THREE.Group(); world.add(out, room.root); }
      world.traverse((o) => { if (o.isMesh && !o.userData.shade) for (const m of [].concat(o.material)) torch(m); }); scene.add(world); settleFires(); if (vil) town = { k, world };
    }
    view.world(vil ? villageWorld(s) : mineWorld(s));
    view.snap(s.player.x, s.player.z, s.player.face + Math.PI);
    gateW = {};
  }

  // ---- 셰이더 미리 만들기 ----
  // 처음 보는 곳은 셰이더 수십 개를 만드느라 화면이 굳는다. 먼저 만들어 달라고 맡겨 두고, 다 될 때까지 앞 화면(대개 어둠)을 그대로 둔다
  let gateW = {}; const gateD = {}, gateS = {};
  function heat(sc, cam, more) {
    const old = renderer.getRenderTarget(), list = more || []; let L = []; if (sc === scene) parts.visible = sparks.visible = true;   // 아직 안 튄 조각·불똥의 셰이더도 미리
    if (!more) sc.traverseVisible((o) => { if (o.material && o.geometry) list.push(o); });
    renderer.setRenderTarget(composer.readBuffer); try { L = [...renderer.compile({ traverse: (f) => list.forEach(f), traverseVisible() {} }, cam, sc)]; } catch (e) { console.warn(e); } renderer.setRenderTarget(old); return L;
  }
  const hot = (L) => { while (L.length) { const q = renderer.properties.get(L[L.length - 1]).currentProgram; if (q && !q.isReady()) return false; L.pop(); } return true; };
  function gate(G, sc, cam, more) { if (G.ok) return true; const now = performance.now(); if (!G.L) { G.L = heat(sc, cam, more && more()); G.t = now; } if (!hot(G.L) && now - G.t < 9000) return false; G.ok = true; G.L = null; return true; }

  // ---- 시각·날씨에 맞춘 바깥 빛 ----
  const PAINT = { ex: 0.62, gam: 0.94, sat: 1.06, vig: 0.22, toon: toonLight.k.clone() };      // 마을 그림의 밝기·빛깔 (toon: 사람이 받는 빛의 몫)
  let sky0 = null, faceK = 0, nearK = 0, faceSh = 0, faceT = 0;     const faceP = new THREE.Vector3();      // faceK: 대화 장면인 정도. faceSh: 얼굴이 그늘이거나 해를 등진 정도 (그만큼 얼굴 빛과 노출을 더 준다)
  const DLG = { sun: 0.12, ex: 0.02, exSh: 0.16, key: 1, keySh: 2.0 };
  function daylight(s, dt) {
    const wx = weatherOf(s.seed, s.day, s.clock), K = sky0 = skyD.update(dt, s.clock, { ...wx, fly: 1 }, camera), L = K.L, fx = -Math.sin(view.yaw), fz = -Math.cos(view.yaw);
    faceK += ((view.key && view.shot ? 1 : 0) - faceK) * Math.min(1, dt * 5); const soft = faceK * (1 - K.dark); nearK += ((view.shot && view.shot.gat ? 1 : 0) - nearK) * Math.min(1, dt * 3);
    sun.color.copy(L.sun); sun.intensity = L.si * (1 - DLG.sun * soft);
    if (view.key && view.shot) { faceT -= dt; if (faceT <= 0 || faceP.distanceToSquared(view.key) > 0.09) { faceT = 5; const n = faceP.copy(view.key), c = tv.copy(view.shot.pos).sub(n), q = Math.hypot(c.x, c.z) || 1, on = Math.min(1, Math.max(0, ((c.x * K.key.x + c.z * K.key.z) / q + 0.15) / 0.45)); faceSh = 1 - (on > 0.02 && los(n, tv2.copy(n).addScaledVector(K.key, 6)) > 6 ? on : 0); } } else faceT = 0; const sh = faceSh * soft; hemi.color.copy(L.hs); hemi.groundColor.copy(L.hg); hemi.intensity = L.hi;
    scene.fog.color.copy(L.fog); scene.fog.density = L.fogD; scene.environment = K.env; renderer.toneMappingExposure = L.ex * PAINT.ex * (1 + DLG.ex * soft + DLG.exSh * sh + 0.14 * nearK); toonLight.sun.copy(K.key); toonLight.k.copy(PAINT.toon); paintU.value = 1;
    aimSun(K.key, camera.position.x + fx * SBOX * 0.72, camera.position.z + fz * SBOX * 0.72);
    kit.setHour(s.clock, K.dark); kit.wetU.value = K.wet; kit.rainU.value = K.rainK;
    if (!(view.key && view.shot)) aura.intensity = hero.lit ? 3.2 : 0;   // 대화 장면에서는 얼굴 빛(아래 view.key)이 쓴다
    grade.uniforms.gam.value = PAINT.gam + 0.06 * K.dark; grade.uniforms.sat.value = PAINT.sat; grade.uniforms.vignette.value = PAINT.vig * (1 - 0.6 * nearK);
    fireTint(indoor() ? ROOMLIT.tint : 0xffa35c); if (indoor()) {      // 집 안: 해는 들지 않고 화덕과 등잔이 비춘다. 벽에 되비친 빛은 하늘빛 대신 따뜻한 바탕빛으로
      sun.intensity = 0; hemi.color.set(ROOMLIT.sky); hemi.groundColor.set(ROOMLIT.floor); hemi.intensity = ROOMLIT.k; scene.fog.density = 0; renderer.toneMappingExposure = ROOMLIT.ex; grade.uniforms.gam.value = ROOMLIT.gam; grade.uniforms.vignette.value = 0.3; kit.wetU.value = 0; kit.rainU.value = 0; room.sky(L.fog);
    }
  }
  const ROOMLIT = { sky: 0xfff0de, floor: 0x8a6a4c, k: 1.5, ex: 0.9, gam: 0.96, fire: 0.7, tint: 0xffb880 }, indoor = () => !!(room && room.root.visible);
  /** 집 안 장면으로 들어가고 나온다: 마을의 다른 것은 그리지 않는다 */
  function goIn(o) { if (!room) return false; room.set(o); room.out.visible = false; for (const g of [home, woods, herbs, cook, yard]) if (g && g.root) g.root.visible = false; if (!room.ready) { room.ready = true; heat(scene, camera); } return true; }
  function goOut() { if (!indoor()) return; room.hide(); room.out.visible = true; for (const g of [home, woods, herbs, cook, yard]) if (g && g.root) g.root.visible = true; }

  // ---- 매 프레임 ----
  let time = 0, sparkClock = 0, smithFace = null, digFace = null, digImpactFn = null;
  const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), bufV = new THREE.Vector2();
  function render(s, dt, ui = {}) {
    time += dt;
    if (!ready) { renderer.setClearColor(0x050505); renderer.clear(); return; }
    if (!built) {
      built = true;
      digFace = createDigFace({ renderer, T, W, B, glowSprite, GradeShader, MOBILE, getEnv: (day) => (day && envVillage) || envMine, lumpy, flame: () => new THREE.Mesh(flameGeo, flameMat), TP: (set, color, scale, o = {}, ns = 1) => triplanar(new THREE.MeshStandardMaterial({ color, roughness: 1, ...o }), T[set], scale, ns) });
      digFace.setOnImpact(digImpactFn);
      digFace.resize(canvas.clientWidth, canvas.clientHeight);
    }
    // 채굴 근접 화면
    if (ui.dig || digFace.active) {
      if (ui.dig && !digFace.active) digFace.start(ui.dig, mode === 'village' && sky0 ? sky0.dark : 1, runs.get(ui.dig.id));
      if (ui.dig && !gate(ui.dig.face && ui.dig.face.q ? (gateD.q ||= {}) : (gateD.o ||= {}), digFace.scene, digFace.camera)) return;
      if (ui.dig || digFace.ending > 0) { nearU.value = 0; TOR.n.value = 0; flameU.value = time; digFace.setPick(ui.pick || 1); digFace.render(ui.dig, dt); nearU.value = 1; return; }
      digFace.stop();
    }
    // 벼리기 근접 화면 (처음 쓸 때 만든다)
    if (ui.smith || (smithFace && smithFace.active)) {
      if (!smithFace) { smithFace = createSmithFace({ renderer, T, W, glowSprite, GradeShader, MOBILE, getEnv: () => envVillage || envMine, flame: () => new THREE.Mesh(flameGeo, flameMat) }); smithFace.resize(canvas.clientWidth, canvas.clientHeight); }
      if (ui.smith && !smithFace.active) smithFace.start();
      if (ui.smith && !gate(gateS[ui.smith.kind + ui.smith.key] ||= {}, smithFace.scene, smithFace.camera, () => smithFace.parts(ui.smith))) return;
      if (ui.smith || smithFace.ending > 0) { nearU.value = 0; TOR.n.value = 0; flameU.value = time; smithFace.render(ui.smith, dt); nearU.value = 1; return; }
      smithFace.stop();
    }
    lastS = s; const key = `${s.where}:${s.floor}:${s.visits}`;
    if (key !== worldKey) { worldKey = key; rebuild(s); }
    const p = s.player;

    // 덩이
    const live = new Set();
    for (const n of s.nodes) {
      live.add(n.id);
      let m = nodeMeshes.get(n.id);
      if (!m) { m = makeNode(n, s.map); nodeMeshes.set(n.id, m); scene.add(m); }
      const u = m.userData;
      u.wobble = Math.max(0, u.wobble - dt * 4);
      // 캔 만큼 벽의 광맥 면도 파여 보인다
      const f = n.face;
      if (f && f.lumps && f.rem !== u.key) { u.key = f.rem; u.f = f; patchAttrs(u.patch.geometry, f, u.skin, u.run); }
      const k = u.size;
      m.scale.set(k + u.wobble * 0.12, k - u.wobble * 0.15, k + u.wobble * 0.12);
      m.rotation.z = Math.sin(time * 50) * u.wobble * 0.06;
    }
    for (const [id, m] of nodeMeshes) if (!live.has(id)) { dropNode(m); nodeMeshes.delete(id); }

    // 빛: 가까운 불에만 진짜 불빛을 준다 (보석은 스스로 빛나지 않는다. 등불을 받을 때 반짝일 뿐)
    const d2 = (o) => (o.x - p.x) ** 2 + (o.z - p.z) ** 2;
    const dk = mode === 'village' && sky0 ? Math.min(1, Math.max(0, (sky0.dark - 0.15) * 2.2)) : 1, burn = (f) => (f.obj.userData.on ? f.obj.userData.on(s) : true), nearF = fires.filter((f) => (!f.night || dk > 0.05) && burn(f)).sort((a, b) => d2(a) - d2(b));
    const fk = indoor() ? ROOMLIT.fire : mode === 'village' && sky0 ? 1.45 / Math.max(1.45, sky0.L.ex) : 1, kq = view.key && view.shot ? view.key : null;   // 밤에 노출이 오른 만큼, 대화하는 얼굴 곁에서는 더 줄인다
    // 가까운 불에는 진짜 불빛을, 그 밖의 불에는 셰이더 불빛을 준다. 차례가 바뀌는 자리에서는 둘을 섞어 불빛이 튀지 않는다
    const NL = fireLights.length, far = nearF.map((f) => Math.sqrt(d2(f))), lim = nearF.length > NL ? far[NL] : 1e9, end = nearF.length > NL + 9 ? far[NL + 9] : 1e9; let tn = 0;
    fireLights.forEach((l, i) => { if (!nearF[i]) l.intensity = 0; });
    nearF.forEach((f, i) => {
      const fl = 0.82 + Math.sin(time * 13 + f.phase) * 0.09 + Math.sin(time * 7.3 + f.phase * 2) * 0.09, share = i < NL ? Math.min(1, (lim - far[i]) / 1.6) : 0;
      let I = 7 * f.power * f.size * fl * (f.night ? dk : lerp(f.obj.userData.day ?? 0.045, 1, dk)) * fk * (f.obj.userData.k ?? 1) * (f.obj.userData.low ?? 1) * (1 + 0.7 * (f.obj.userData.gust || 0));      // 한낮에는 불빛이 햇빛에 묻힌다
      if (kq) { const D = Math.max(0.35, Math.hypot(f.x - kq.x, f.y + 0.15 - kq.y, f.z - kq.z)); I = Math.min(I, 0.55 / renderer.toneMappingExposure * D ** 1.5); }
      if (i < NL) { const l = fireLights[i]; l.distance = 6 + f.size * 3; l.position.set(f.x, f.y + 0.15, f.z); l.intensity = I * share; }
      const w = I * (1 - share) * Math.min(1, (end - far[i]) / 3) * Math.min(1, Math.max(0, (44 - far[i]) / 8)); if (w > 0.03 && dk > 0.05 && tn < 10) { TOR.v.value[tn].set(f.x, f.y + 0.15, f.z, w); TOR.r.value[tn++] = 6 + f.size * 3; }
    });
    TOR.n.value = tn;
    if (gtao) gtao.gtaoMaterial.uniforms.uFogD.value = scene.fog ? scene.fog.density : 0;
    props.glass().emissiveIntensity = 0.05 * (1 - dk) + (mode === 'mine' || !s.story || s.story.flags.lamps ? 1.5 * dk * fk : 0); props.crystal().emissiveIntensity = s.story && s.story.flags.lit ? 0.10 + 1.1 * dk * fk : 0;
    flameU.value = time; embersPts.material.opacity = 0.35 + 0.65 * dk;
    for (const f of fires) {
      const k = 0.85 + Math.sin(time * 15 + f.phase) * 0.1 + Math.sin(time * 23 + f.phase) * 0.05;
      if (f.night || f.obj.userData.on) f.obj.visible = (!f.night || dk > 0.05) && burn(f);
      f.outer.material.opacity = 0.34 * k * (f.night ? dk : 1) * Math.min(1, Math.max(0, Math.hypot(f.x - camera.position.x, f.y - camera.position.y, f.z - camera.position.z) - 0.6) / 0.6);
      const q = f.obj.userData.gust || 0, lo = 0.25 + 0.75 * (f.obj.userData.low ?? 1); f.outer.scale.setScalar(0.9 * f.size * k * (1 + 0.45 * q) * lo);
      if (f.obj.userData.gust != null) f.core.scale.set(0.30 * f.size * (1 + 0.12 * q) * lo, 0.30 * f.size * (0.8 + 0.75 * q) * lo, 0.30 * f.size * (1 + 0.12 * q) * lo);
    }
    for (const { lid, st } of lids) lid.rotation.x += ((st.opened ? -1.7 : 0) - lid.rotation.x) * Math.min(1, dt * 6);
    for (const pl of pulses) pl.material.opacity = 0.4 + Math.sin(time * 2.5) * 0.18;
    sparkClock -= dt;
    if (sparkClock < 0) {
      sparkClock = 0.9 + Math.random() * 1.4;
      for (const g of spinners) { const a = g.userData.sparkAt; if (a && (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 200) sparkle(a.x, a.y, a.z, 0xffa040, 12, 0.7); }
    }

    if (mode === 'village') {
      if (musa) musa.visible = !!(s.story && s.story.flags.lit);
      uWind.value = time;
      uCut.value.set(p.x, p.z, Math.sin(view.yaw), Math.cos(view.yaw));
      if (nearG) nearG.userData.at(camera.position.x, camera.position.z, view.yaw, p.x, p.z);
      for (const o of turning) o.rotation.z += dt * o.userData.spin;
      if (smoke) smoke.step(time, Math.min(1.25, lum * 1.1)); if (feastG) feastG.visible = !!(s.story && s.story.place && s.story.place.maro === 'p1');
      updateSled(s);
      home.sync(s, dt, camera.position, ui.spot || null);
      const hk = `${s.seed}:${(s.herbs || []).length}`; if (hk !== herbSeed) { herbSeed = hk; herbs.reset(); kit.clearAround((s.herbs || []).flatMap((q) => (q.k === 'pyogo' ? [-0.42, 0, 0.42] : [0]).map((t) => ({ x: q.x + Math.cos(q.ry) * t, z: q.z + Math.sin(q.ry) * t, r: q.k === 'pyogo' ? 0.42 : 0.38, k: 0.94 })))); }
      herbs.sync(s, dt, camera.position, ui.gather || null); cook.sync(s, dt, camera.position, ui.cook || null, Math.min(1, 0.35 + lum * 0.65)); yard.sync(s, dt, camera.position, ui.cloth || null, Math.min(1, 0.35 + lum * 0.65)); { const L = scene.environment && (cook.fresh() || yard.fresh() || woods.fresh()); if (L) heat(scene, camera, L); }
    }
    // 주인공
    { const y = standAt(p.x, p.z); heroY += (y - heroY) * (1 - Math.exp(-13 * dt)); if (Math.abs(y - heroY) < 0.002) heroY = y; }
    if (suit) { if (hot(suit.L) || performance.now() - suit.t > 6000) { suit = null; hero.warmed(); } } else { const L = scene.environment && hero.fresh(); if (L) suit = { L: heat(scene, camera, L), t: performance.now() }; }
    hero.update(dt, s, ui, { look: ui.look || null, dark: mode === 'village' && sky0 ? sky0.dark : 0, y: heroY });
    if (mode === 'village') woods.sync(s, dt, ui.work || null, hero, !!(ui.act && ui.act.load));
    hero.show(!ui.title && view.near > 0.62);
    if (hero.actor) hero.actor.faceAt(heroHead).y += 0.03;
    folk.talk = ui.talk || null; folk.update(dt, s, { camera, hero: heroHead, wind: indoor() ? 0.05 : 0.4, stand: standAt, only: indoor() ? inRoom : null });
    tv.set(Math.sin(p.face), 0, Math.cos(p.face));
    clearU.value = view.key && view.shot ? camera.position.distanceTo(view.key) - 0.16 : view.shot && view.shot.gat && view.shot.focus ? Math.max(0, camera.position.distanceTo(view.shot.focus) - 0.34) * Math.min(1, view.sk * 1.4) : 0;
    nearU.value = view.shot ? 0 : 1;   // 정해진 장면에서는 코앞의 것도 또렷이
    if (view.shot || view.focus) heroU.value.w = 0;
    else {
      tv.set(view.at.x, 0.66 + view.at.y - 1.02, view.at.z); const D = camera.position.distanceTo(tv); tv.project(camera); renderer.getDrawingBufferSize(bufV);
      heroU.value.set((tv.x * 0.5 + 0.5) * bufV.x, (tv.y * 0.5 + 0.5) * bufV.y, 0.60 / (Math.max(0.4, D) * Math.tan(camera.fov * Math.PI / 360)) * bufV.y / 2, tv.z < 1 ? D - 0.55 : 0);
    }
    if (relicG) { const got = !!(s.story && s.story.flags.lamp); relicG.l.visible = !got; relicG.gl0.visible = !got && !view.shot; }
    if (view.key && view.shot) { const n = view.key, dd = tv2.copy(view.shot.pos).sub(n); dd.y = 0; dd.normalize(); aura.position.set(n.x + dd.x * 0.62 - dd.z * 0.42 * view.keySide, n.y + 0.30, n.z + dd.z * 0.62 + dd.x * 0.42 * view.keySide); aura.intensity = mode === 'village' && sky0 ? (0.66 * (DLG.key + DLG.keySh * faceSh * (1 - sky0.dark)) + 0.30 * Math.min(1, sky0.dark * 3)) / renderer.toneMappingExposure : 0.7; aura.color.setHex(0xffe8cc);
      const e = 1 / renderer.toneMappingExposure, dk = mode === 'village' && sky0 ? sky0.dark : 1; rimLight.d.set(dd.z * view.keySide * 0.9 - dd.x * 0.6, 0.42, -dd.x * view.keySide * 0.9 - dd.z * 0.6).normalize().transformDirection(camera.matrixWorldInverse); rimLight.c.set(0.95 + 0.25 * dk, 1.0 - 0.22 * dk, 1.08 - 0.55 * dk).multiplyScalar(e * (0.42 - 0.10 * dk)); } else if (rimLight.c.x) rimLight.c.set(0, 0, 0);
    else if (aura.color.setHex(0xffd0a0), hero.lamp) {
      // 등불 빛: 손에 든 등 자리에서 조금 물러나 어깨 위에 둔다 (벽이 하얗게 타지 않고 뒷모습도 보인다). 바위 속이면 머리 위로
      const cx = Math.cos(view.yaw), cz = -Math.sin(view.yaw), bx = Math.sin(view.yaw), bz = Math.cos(view.yaw); let ax = p.x + (hero.lamp.x - p.x) * 0.45 - cx * 0.16 + bx * 0.24, az = p.z + (hero.lamp.z - p.z) * 0.45 - cz * 0.16 + bz * 0.24;
      if (mode === 'mine' && cave && cave.solid(ax, 1.5, az)) { ax = p.x; az = p.z; }
      aura.position.lerp(tv2.set(ax, 1.5, az), aura.position.distanceToSquared(tv2) > 4 ? 1 : 1 - Math.exp(-dt * 9));
    }

    // 눈앞의 광맥: 등불에 광석 알갱이가 이따금 반짝인다
    glintT -= dt;
    if (glintT <= 0) { glintT = 0.16 + Math.random() * 0.3; const near = s.nodes.filter((n) => d2(n) < (ORES[n.type].glow ? 42 : 9)); const n = near[Math.floor(Math.random() * near.length)]; if (n && ORES[n.type].glow) glintT *= 0.5; if (n) glintAt(nodeMeshes.get(n.id), n.id === ui.target ? 1 : 0.6); }
    for (const q of glints) { if (q.userData.t <= 0) continue; q.userData.t -= dt * 2.6; const k = Math.max(0, Math.sin(Math.max(0, q.userData.t) * Math.PI)); q.visible = q.userData.t > 0; q.material.opacity = k * 0.95; q.scale.setScalar((0.05 + 0.10 * k) * q.userData.k); q.material.rotation = q.userData.t * 1.2; }
    marker.visible = !!ui.walkTo;
    if (ui.walkTo) marker.position.set(ui.walkTo.x, 0.04, ui.walkTo.z);

    lum = Math.min(1.6, Math.max(0.10, (sun.intensity * 0.55 + hemi.intensity) / Math.PI)); stepParts(dt, p.x, p.z); stepPuffs(dt);

    // 카메라
    view.update(dt, { x: p.x, y: heroY, z: p.z, heading: hero.heading, speed: hero.speed });
    if (mode === 'village') daylight(s, dt);
    grade.uniforms.time.value = time % 100;
    { const S0 = view.shot || view.s0, k = S0 && S0.focus ? view.sk * (S0.dof ?? 1) : 0; focus.enabled = k > 0.03 && Q.mode !== 'low'; if (focus.enabled) { const U = focus.uniforms, rw = composer.readBuffer.width, rh = composer.readBuffer.height; U.uTx.value.set(1 / rw, 1 / rh); U.uF.value = S0.focus; U.uK.value = k; U.uMax.value = Math.min(rw, rh) * 0.019; } }
    // 휴대폰: 그림자 그림은 두 프레임에 한 번만 새로 그린다
    if (MOBILE) { shOdd = !shOdd; sun.shadow.autoUpdate = aura.shadow.autoUpdate = false; sun.shadow.needsUpdate = aura.shadow.needsUpdate = shOdd; }
    // 주인공을 불러온 뒤에 셰이더를 만든다 (늦으면 기다리지 않는다)
    if (!gateW.ok) {
      gateW.t0 ||= performance.now(); if (!hero.ready && performance.now() - gateW.t0 < 12000) return; if (!gate(gateW, scene, camera)) return;
      // 갱에 들어설 때 채굴 화면 셰이더도 같이 만들어 둔다
      if (mode === 'mine' && !gateD.o) { const n = s.nodes.find((q) => ORES[q.type]); if (n) { digFace.prime({ id: n.id, type: n.type, face: n.face || previewFace(n) }); gate(gateD.o = {}, digFace.scene, digFace.camera); } }
    }
    composer.render(dt); gateW.drawn = true;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    if (digFace) digFace.resize(w, h);
    if (smithFace) smithFace.resize(w, h);
    view.resize(w, h);
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects([...nodeMeshes.values()], true);
    for (const h of hits) {
      if (h.object.isSprite) continue;
      let o = h.object;
      while (o && o.userData.nodeId == null) o = o.parent;
      if (o) return { id: o.userData.nodeId };
    }
    const pt = new THREE.Vector3();
    if (ray.ray.intersectPlane(groundPlane, pt)) return { ground: { x: pt.x, z: pt.z } };
    return null;
  }

  const v3 = new THREE.Vector3(), v2 = new THREE.Vector2();
  function project(x, y, z) {
    v3.set(x, y, z).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (v3.x + 1) / 2 * r.width, y: r.top + (1 - v3.y) / 2 * r.height, front: v3.z < 1 };
  }

  // ---- 그림 품질: 해상도·그림자·GTAO. 자동이면 프레임 시간을 재어 해상도를 천천히 맞춘다 ----
  const Q = { mode: 'auto', pr: 1, cap: 1, lo: 0.6, t: 0, n: 0, wait: 0 };
  function applyPr(pr) { pr = Math.round(pr * 20) / 20; if (pr === Q.pr) return; Q.pr = pr; renderer.setPixelRatio(pr); composer.setPixelRatio(pr); if (digFace) digFace.ratio(pr); if (smithFace) smithFace.ratio(pr); resize(); }
  function quality(mode) {
    Q.mode = mode; const dpr = devicePixelRatio || 1, hi = mode === 'high' || (mode === 'auto' && !MOBILE); Q.cap = Math.min(dpr, mode === 'low' ? 0.75 : mode === 'mid' ? (MOBILE ? 1.15 : 1) : mode === 'high' ? (MOBILE ? 1.75 : 2) : MOBILE ? 1.5 : 1.5); Q.lo = MOBILE ? 0.7 : 0.6; Q.t = Q.n = 0; Q.wait = 2.5;
    if (gtao) gtao.enabled = hi; const m = mode === 'low' ? 1024 : MOBILE ? (mode === 'high' ? 2048 : 1536) : mode === 'mid' ? 2048 : 3072; if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    applyPr(mode === 'auto' && MOBILE ? Math.min(Q.cap, 1.25) : Q.cap);
  }
  // 자동: 2초마다 평균을 보고 한 단계씩 (느리면 내리고, 한참 넉넉하면 올린다)
  function autoRes(raw) {
    if (Q.mode !== 'auto' || document.hidden || raw > 0.25) return; if (Q.wait > 0) { Q.wait -= raw; return; } Q.t += raw; Q.n++; if (Q.t < 2) return; const ms = Q.t / Q.n * 1000; Q.t = Q.n = 0;
    if (ms > 24 && Q.pr > Q.lo) { applyPr(Math.max(Q.lo, Q.pr * (ms > 40 ? 0.75 : 0.86))); Q.up = 0; Q.wait = 1; if (Q.pr <= Q.lo * 1.2 && gtao && gtao.enabled) gtao.enabled = false; } else if (ms < 17.6 && Q.pr < Q.cap) { if (++Q.up >= 4) { applyPr(Math.min(Q.cap, Q.pr * 1.1)); Q.up = 0; Q.wait = 1; } } else Q.up = 0;
  }
  Q.up = 0; quality('auto');
  resize();
  // 발밑 땅: 굴·돌길·흙·풀 (땅 그림 R 흙 G 돌길)
  function groundAt(x, z) {
    if (!groundMask || !maskRect) return 'dirt'; const { data, width: w, height: h } = groundMask.image, i = Math.floor((x - maskRect[0]) / maskRect[2] * w), j = Math.floor((z - maskRect[1]) / maskRect[3] * h); if (i < 0 || j < 0 || i >= w || j >= h) return 'grass';
    const k = (j * w + i) * 4, m = data[k], c = data[k + 1]; return c > 120 && c >= m * 0.7 ? 'stone' : m > 100 ? 'dirt' : 'grass';
  }
  /** 타고 있는 가장 가까운 불 { d, x, z } */
  function nearFire(x, z) { let b = null, bd = 9, st = lastS; const dk = sky0 ? sky0.dark : 1; for (const f of fires) { if (f.night && dk < 0.17) continue; if (f.obj.userData.on && st && !f.obj.userData.on(st)) continue; const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; b = f; } } return b ? { d: bd, x: b.x, z: b.z } : null; }
  const relicAt = () => (relicG ? relicG.l.localToWorld(new THREE.Vector3(0, 0.16, 0)) : new THREE.Vector3());      // 아버지의 등 한가운데
  return { los, groundAt, nearFire, relicAt, get info() { return renderer.info; }, _d: { DLG, ROOMLIT, hemi, faceSh: () => faceSh, dig: () => digFace, smith: () => smithFace, mesh, kit, model, fires: () => fires, skyD, W, U, B, PAINT, paintU, toonLight, grade, heroU, scene, camera, renderer, world: () => world, aura, gtao: () => gtao },
    render, resize, pick, project, quality, autoRes, get res() { return Q.pr; },
    refresh: () => { worldKey = ''; },
    orbit: (dx, dy, k) => view.orbit(dx, dy, k),
    zoom: (f) => view.zoom(f),
    burst, puff, get herbs() { return herbs; }, get cook() { return cook; }, get yard() { return yard; },
    /** 화면 점(px)을 지나는 광선 */
    rayAt: (x, y) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(v2.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), camera); return ray.ray; },
    rig: view, hero, folk, onWork: (fn) => { workFn = fn; }, get sky() { return sky0; },
    levelUp: (x, z) => {
      hero.use('yes', 'head');
    },
    interact: (clip, mask) => hero.use(clip, mask),
    // 도끼·자귀·달구질: 휘두른다. 날이 닿는 순간 파편과 onHit(소리·규칙). 그때까지 걸리는 초를 돌려준다
    // o = { dir 도끼밥이 튀는 쪽, big 크게 떨어지는 조각 수, shake, tree 찍은 나무 }
    chop: (pt, color = 0xe8d0a0, n = 8, onHit = null, o = {}) => hero.strike(pt, () => { if (pt && n) burst(pt.x, pt.y, pt.z, color, n, 0.4, pt.y < 0.1 ? 'soil' : 'chip', o.dir); if (pt && o.big) burst(pt.x, pt.y, pt.z, 0xe2bf86, o.big, 0.55, 'slab', o.dir); view.shake = Math.max(view.shake, o.shake ?? 0.3); if (o.tree) home.struck(o.tree, pt, o); onHit && onHit(); }),
    strike: (pt, color, n) => hero.strike(pt, () => { sparkle(pt.x, pt.y, pt.z, color, n, 0.8); view.shake = Math.max(view.shake, n > 15 ? 0.45 : 0.2); }),
    sparks: (x, y, z, color, n, power) => sparkle(x, y, z, color, n, power),
    // 누나의 집 안 (room.js): 들어가기·나오기·그 안의 자리
    goIn, goOut, get room() { return room; }, get indoor() { return indoor(); },
    // 대장간 일: 카메라가 다가가 일감을 비춘다 (null = 돌아온다)
    focus: (pt) => { view.focus = pt; },
    dust: (x, z, color = 0x8a7a60, n = 6, kind = 'soil') => { burst(x, 0.1, z, color, n, 0.5, kind); if (kind === 'soil') puff(x, 0.02, z, color, 0.22 + n * 0.02, 0.24, 0.9); },
    furnaceAt: () => home.furnaceAt(), cutPoint: (t, i, beat) => home.cutPoint(t, i, beat), sawPoint: (id) => home.sawPoint(id), limbPoint: (id, k) => home.limbPoint(id, k), woodAt: (k, through) => woods.at(k, through), get woodReady() { return woods.ready; }, litter: (...a) => home.litter(...a),
    smithHit: (r) => { if (smithFace) smithFace.onHit(r); },
    smithQuench: () => { if (smithFace) smithFace.quench(); },
    smithEnd: (k) => { if (smithFace) smithFace.finish(k); },
    /** 다 된 것을 들여다보는 중인가 · 넘기기 */
    get smithShow() { return !!(smithFace && smithFace.active && smithFace.ending > 0); },
    smithSkip: () => !!(smithFace && smithFace.active && smithFace.skip()),
    smithAt: (x, y) => (smithFace && smithFace.active ? smithFace.at(x, y, canvas.getBoundingClientRect()) : null),
    digHit: (r) => { if (digFace) digFace.onHit(r); },
    digOnImpact: (fn) => { digImpactFn = fn; if (digFace) digFace.setOnImpact(fn); },
    digAt: (x, y) => (digFace && digFace.active ? digFace.faceAt(x, y, canvas.getBoundingClientRect()) : null),
    digAim: (a) => { if (digFace) digFace.setAim(a); },
    digTool: (t) => { if (digFace) digFace.setTool(t); },
    digZoom: (k) => { if (digFace) digFace.zoom(k); },
    digPan: (dx, dy) => { if (digFace) digFace.pan(dx, dy, canvas.clientHeight); },
    digPanMode: (on) => { if (digFace) digFace.panMode(on); },
    digStop: () => { if (digFace) digFace.stop(); },
    get digging() { return !!(digFace && digFace.active); },
    /** 다 캔 뒤 떨어진 것을 지켜보는 잠깐 */
    get digEnding() { return !!(digFace && digFace.active && digFace.ending > 0); },
    get yaw() { return view.yaw; },
    get ready() { return ready; },
    /** 지금 곳을 다 지어 한 번 그렸나 (어둠을 걷어도 되나) */
    get settled() { return !!(ready && worldKey && gateW.drawn && hero.dressed); },
    get progress() { return progress; },
  };
}
