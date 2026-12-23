// 의식주 — 3D 장면 (어두운 판타지, 실사 질감). 규칙 좌표 (x, z)를 그대로 월드 좌표로 쓴다.
// 그리기만 한다: 상태는 읽기만 하고 바꾸지 않는다.
// 질감·모델·하늘: Poly Haven (CC0) — assets/CREDITS.txt
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ITEMS, ORES, HOSTS, FACE, STONES, BLOCKS, HOUSE } from './data.mjs';
import { createHomeScene } from './home-scene.js';
import { createVillageKit } from './village.js';
import { createDigFace } from './digface.js';
import { createSmithFace } from './smithface.js';
import { faceUniforms, setFace, faceShader } from './veinlook.js';
import { oreTex } from './orekit.js';
import { rng, hash, isWall, wallDir, VW, VH, VILLAGE } from './world.mjs';
import { previewFace, faceBase, cellAt as faceCell } from './sim.mjs';

const MOBILE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

const TEX_SETS = {
  rock: 'rock_face_03', trail: 'rocky_trail', forest: 'forrest_ground_01', mud: 'brown_mud_leaves_01',
  planks: 'weathered_brown_planks', bark: 'pine_bark', leather: 'brown_leather', fabric: 'denim_fabric', metal: 'rusty_metal_02',
  oak: 'jolcham_oak_bark_01', cutwood: 'rough_wood', thatch: 'thatch_roof_angled', clay: 'clay_plaster', stonewall: 'stacked_stone_wall',
  grass: 'leafy_grass', cobble: 'cobblestone_floor_04', shingle: 'roof_slates_02', tile: 'roof_07',
};
// 잎 카드(알파): 실사 가지·잎을 모아 만든 그림
const FOLIAGE = ['fir', 'pine', 'leaf', 'fern', 'grass'];
const MODELS = {
  crate: 'wooden_crate_01', barrel: 'wine_barrel_01', lantern: 'wooden_lantern_01', firepit: 'stone_fire_pit',
  bucket: 'wooden_bucket_01', rocks: 'rock_moss_set_01',
};
const HDRI = 'assets/kloppenheim_06_puresky_1k.hdr';

// ---- 도형 도우미 ----
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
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

// 색보정: 살짝 채도 낮추기, 어두운 곳은 푸르게·밝은 곳은 따뜻하게, 비네트, 필름 입자
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.5 }, sat: { value: 0.9 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float sat; varying vec2 vUv;
    float rand(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat);
      float sh = 1.0 - smoothstep(0.0, 0.3, l);
      c *= mix(vec3(1.0), vec3(0.9, 0.98, 1.1), sh * 0.5);
      c *= mix(vec3(1.0), vec3(1.06, 1.0, 0.9), smoothstep(0.4, 1.2, l));
      c = pow(max(c, 0.0), vec3(1.04)) * 1.05;
      float d = distance(vUv, vec2(0.5));
      c *= mix(1.0, smoothstep(0.85, 0.25, d), vignette);
      c += (rand(vUv * 731.0) - 0.5) * 0.01;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// 삼면 투영: 월드 좌표로 질감을 입혀 이음매·늘어짐이 없다 (바위·목재·흙)
function triplanar(mat, set, scale, normalScale = 1, ao = 0.8) {
  mat.userData.tp = { tpMap: { value: set.diff }, tpNor: { value: set.nor }, tpArm: { value: set.arm }, tpScale: { value: scale }, tpNS: { value: normalScale }, tpAo: { value: ao } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.tp);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpPos; varying vec3 vTpN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 tpW = vec4(transformed, 1.0); vec3 tpN0 = objectNormal;
        #ifdef USE_INSTANCING
          tpW = instanceMatrix * tpW; tpN0 = mat3(instanceMatrix) * tpN0;
        #endif
        tpW = modelMatrix * tpW; vTpPos = tpW.xyz; vTpN = normalize(mat3(modelMatrix) * tpN0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTpPos; varying vec3 vTpN;
        uniform sampler2D tpMap; uniform sampler2D tpNor; uniform sampler2D tpArm; uniform float tpScale; uniform float tpNS; uniform float tpAo;`)
      .replace('#include <map_fragment>', `
        vec3 tpB = pow(abs(normalize(vTpN)), vec3(4.0)); tpB /= dot(tpB, vec3(1.0));
        vec2 tpUX = vTpPos.zy * tpScale, tpUY = vTpPos.xz * tpScale, tpUZ = vTpPos.xy * tpScale;
        diffuseColor *= texture2D(tpMap, tpUX) * tpB.x + texture2D(tpMap, tpUY) * tpB.y + texture2D(tpMap, tpUZ) * tpB.z;
        vec4 tpA = texture2D(tpArm, tpUX) * tpB.x + texture2D(tpArm, tpUY) * tpB.y + texture2D(tpArm, tpUZ) * tpB.z;
        diffuseColor.rgb *= mix(1.0, tpA.r, tpAo);`)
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
        normal = normalize((viewMatrix * vec4(tpWN, 0.0)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'tp';
  return mat;
}
// 땅: 위에서 내려 찍은 두 질감을 섞는다 (aSplat 0 = A, 1 = B)
function terrain(mat, A, B, scale, normalScale = 1) {
  mat.userData.tr = { tA: { value: A.diff }, tAN: { value: A.nor }, tAA: { value: A.arm }, tB: { value: B.diff }, tBN: { value: B.nor }, tBA: { value: B.arm }, tScale: { value: scale }, tNS: { value: normalScale } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.tr);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSplat; varying float vSplat; varying vec2 vTrUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vTrUv = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vSplat; varying vec2 vTrUv;
        uniform sampler2D tA; uniform sampler2D tAN; uniform sampler2D tAA; uniform sampler2D tB; uniform sampler2D tBN; uniform sampler2D tBA; uniform float tScale; uniform float tNS;`)
      .replace('#include <map_fragment>', `
        vec2 trUv = vTrUv * tScale;
        vec4 trAA = texture2D(tAA, trUv), trBA = texture2D(tBA, trUv * 1.3);
        float trH = clamp((vSplat - 0.5) * 3.0 + (trBA.r - trAA.r) * 1.5 + 0.5, 0.0, 1.0);
        diffuseColor *= mix(texture2D(tA, trUv), texture2D(tB, trUv * 1.3), trH);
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
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const view = { yaw: 0, dist: 12, distT: 12, pitch: 0.98, target: new THREE.Vector3(), shake: 0 };

  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null;
  if (!MOBILE) {
    gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.5, thickness: 1.2, scale: 1.2, samples: 12 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    gtao.blendIntensity = 0.9;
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
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.6, 0.85);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffc890, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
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
  const glowLights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 4.5, 1.6); scene.add(l); return l; });
  const fireLights = Array.from({ length: MOBILE ? 3 : 4 }, () => { const l = new THREE.PointLight(0xff8a3a, 0, 9, 1.5); scene.add(l); return l; });

  // ---- 소재 불러오기 ----
  const T = {}, MD = {};
  let envVillage = null, envMine = null;
  let progress = 0, ready = false;
  const manager = new THREE.LoadingManager();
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
    T[k] = { diff: tex(`assets/tex/${name}_diff.jpg`, true), nor: tex(`assets/tex/${name}_nor.jpg`), arm: tex(`assets/tex/${name}_arm.jpg`) };
  }
  const FOL = {};
  for (const k of FOLIAGE) { FOL[k] = tex(`assets/tex/fol_${k}.webp`, true); FOL[k].wrapS = FOL[k].wrapT = THREE.ClampToEdgeWrapping; }
  const gltf = new GLTFLoader(manager);
  for (const [k, name] of Object.entries(MODELS)) {
    gltf.load(`assets/models/${name}/${name}.gltf`, (g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        for (const m of [].concat(o.material)) { if (m.map) m.map.anisotropy = ANISO; track(m); }
      });
      MD[k] = g.scene;
    });
  }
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
  function track(m, env = 1) { m.userData.env = m.userData.env ?? env; allMats.add(m); return m; }
  function setEnvScale(k) { for (const m of allMats) m.envMapIntensity = m.userData.env * k; }
  const cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, track(make())); return cache.get(key); };
  // 그냥 색
  const B = (color, o = {}) => memo('B' + color + JSON.stringify(o), () => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o }));
  // UV로 입히는 질감 (인물 옷 등)
  const U = (set, color, o = {}, repeat = 1) => memo(`U${set}${color}${repeat}${JSON.stringify(o)}`, () => {
    const s = T[set];
    const c = (t) => { const x = t.clone(); x.repeat.set(repeat, repeat); x.needsUpdate = true; return x; };
    return new THREE.MeshStandardMaterial({ color, map: c(s.diff), normalMap: c(s.nor), roughnessMap: c(s.arm), aoMap: c(s.arm), aoMapIntensity: 0.8, roughness: 1, ...o });
  });
  // 월드 좌표 질감 (바위·목재)
  const W = (set, color, scale = 0.7, o = {}, ns = 1) => memo(`W${set}${color}${scale}${ns}${JSON.stringify(o)}`, () =>
    triplanar(new THREE.MeshStandardMaterial({ color, roughness: 1, ...o }), T[set], scale, ns));

  let world = new THREE.Group();
  scene.add(world);
  let worldKey = '';
  let fires = [], pendingFires = [];
  let wallMesh = null, wallItems = [];
  let mode = 'village';
  let lids = [], spinners = [], pulses = [], sky = null;
  let signs = [], turning = [], smoke = null;

  // ---- 모델 꺼내 쓰기 ----
  function model(key, scale = 1) {
    const src = MD[key];
    if (!src) return new THREE.Group();
    const o = src.clone(true);
    o.scale.multiplyScalar(scale);
    return o;
  }
  // 이끼 바위 묶음에서 바위 하나 (0~5)
  function boulder(i, scale = 1) {
    const src = MD.rocks;
    if (!src) return new THREE.Group();
    const meshes = [];
    src.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const m = meshes[i % meshes.length];
    const out = new THREE.Mesh(m.geometry, m.material);
    out.castShadow = out.receiveShadow = true;
    out.scale.setScalar(scale);
    const g = new THREE.Group();
    g.add(out);
    out.geometry.computeBoundingBox();
    out.position.y = -out.geometry.boundingBox.min.y * scale * 0.7;
    return g;
  }

  // ---- 불 ----
  function makeFire(size = 1, power = 1) {
    const g = new THREE.Group();
    const outer = glowSprite(0xff6a20, 1.1 * size, 0.5);
    const inner = glowSprite(0xffc060, 0.55 * size, 0.9);
    outer.position.y = 0.15 * size; inner.position.y = 0.1 * size;
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.07 * size, 0.28 * size, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb050).multiplyScalar(3), toneMapped: false }));
    core.position.y = 0.12 * size;
    g.add(outer, inner, core);
    g.userData.live = true;
    pendingFires.push({ obj: g, outer, inner, core, size, power, phase: Math.random() * 10 });
    return g;
  }
  function settleFires() {
    world.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    fires = pendingFires.map((f) => { f.obj.getWorldPosition(v); return { ...f, x: v.x, y: v.y + 0.2, z: v.z }; });
    pendingFires = [];
  }

  // ---- 광석 덩이 ----
  // 광석 덩이 = 통바위 벽에 드러난 광맥 면. 채굴 화면과 같은 막장(previewFace: 광맥·모암·무른 광물)을 작게 그린다
  const NICHE = 0.66;   // 광맥 면은 벽 안쪽으로 파고든 막장(벽 경계 0.5 + 0.16)
  const wallTint = new THREE.Color(0xc8b8a8);
  const PS = 0.42, PM = 0.7, PX = MOBILE ? 36 : 48, PY = MOBILE ? 28 : 36;   // 축척, 면 둘레(면 좌표 m), 그물
  function patchAttrs(geo, f) {
    const pos = geo.attributes.position, col = geo.attributes.color;
    const A = geo.attributes, Wd = FACE.w, Hd = FACE.h;
    for (let i = 0; i < pos.count; i++) {
      const ix = i % (PX + 1), iy = (i / (PX + 1)) | 0;
      const x = (ix / PX) * (Wd + 2 * PM) - PM, y = (iy / PY) * (Hd + 2 * PM) - PM;
      const inside = x >= 0 && x <= Wd && y >= 0 && y <= Hd;
      const ci = faceCell(x, y);
      const d = inside ? f.d[ci] : 0, c = inside ? f.c[ci] : 0;
      const ex = Math.max(0, -x, x - Wd), ey = Math.max(0, -y, y - Hd), e = Math.hypot(ex, ey);
      const z = (faceBase(f, x, y) - FACE.rock + (noise2(x * 5, y * 5, 21) - 0.5) * 0.05 - d - e * e * 1.6 - e * 0.6) * PS;
      pos.setXYZ(i, (x - Wd / 2) * PS, (Hd - y) * PS + 0.1, z);
      A.aFp.setXY(i, x, y);
      A.aCut.setX(i, Math.min(1, d / 0.015));
      A.aCrack.setX(i, c);
      A.aVein.setX(i, inside && d < f.vd - 0.005 ? 1 : 0);
      const sh = (1 - Math.min(0.55, d * 4.2)) * Math.max(0.55, 1 - e * 0.6);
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
    let halo = null;
    const f = n.face && n.face.lumps ? n.face : previewFace(n);
    let dir = map ? wallDir(map, n) : null;
    const lone = !dir;
    if (lone) dir = [0, -1];
    const geo = new THREE.PlaneGeometry(1, 1, PX, PY);
    const N = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('aFp', new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    for (const k of ['aCut', 'aCrack', 'aVein']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N), 1));
    patchAttrs(geo, f);
    const mat = triplanar(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true }), T.rock, 0.45, 1.4);
    mat.userData.face = faceUniforms(THREE);
    setFace(mat.userData.face, f, o, HOSTS, FACE.w, oreTex(n.type, ANISO));
    const fu = mat.userData.face;
    fu.uFH.value = FACE.h; fu.uHostMix.value = 0.22; fu.uTint.value.copy(wallTint);
    faceShader(mat, fu, 'tpfaceW');
    track(mat, 1);
    const patch = mesh(geo, mat);
    g.add(patch);
    if (lone) {
      // 벽이 없는 옛 자리: 바닥에서 솟은 통바위 기둥에 드러난 광맥
      const pillar = mesh(lumpy(0.55, MOBILE ? 2 : 3, n.id, 0.15), W('rock', 0xb0a498, 0.45, {}, 1.4), 0, 1.1, -0.45);
      pillar.scale.set(1.25, 2.1, 0.8);
      g.add(pillar);
    }
    if (o.glow || n.big) {
      halo = glowSprite(item.color, n.big ? 1.8 : 1.1, 0.2);
      halo.position.set(0, 0.6, 0.3);
      g.add(halo);
    }
    const cx = Math.floor(n.x) + 0.5, cz = Math.floor(n.z) + 0.5;
    g.position.set(cx + dir[0] * (lone ? 0 : NICHE), 0, cz + dir[1] * (lone ? 0 : NICHE));
    g.rotation.y = Math.atan2(-dir[0], -dir[1]);
    g.userData = { nodeId: n.id, wobble: 0, maxHp: n.hp, size: n.big ? 1.3 : 1, patch, nug: [], oreMat: null, halo, glow0: 0, open: 0, shown: -1, key: f.rem };
    return g;
  }

  // ---- 광부: 두건 쓴 사람 비율 인형, 관절을 코드로 움직인다 ----
  const miner = new THREE.Group();
  scene.add(miner);
  const J = {};
  let pickHead = null;
  let minerBuilt = false;
  function buildMiner() {
    minerBuilt = true;
    const skin = B(0x7a5a48, { roughness: 0.75 });
    const leather = U('leather', 0x8a6a50, {}, 1.5);
    const trousers = U('fabric', 0x4a4038, {}, 2);
    const cloakMat = U('fabric', 0x6a5848, { side: THREE.DoubleSide }, 2);
    const hoodMat = U('fabric', 0x725e4a, { side: THREE.DoubleSide }, 1.5);
    const iron = U('metal', 0x8a8478, { metalness: 0.8, metalnessMap: T.metal.arm }, 1);
    const boot = U('leather', 0x4a3426, {}, 1);
    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 12);
    const lathe = (pts, seg = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    const root = new THREE.Group();
    root.scale.setScalar(0.88);
    miner.add(root);
    const hips = J.hips = new THREE.Group();
    hips.position.y = 0.95;
    root.add(hips);
    const pelvis = mesh(lathe([[0, -0.1], [0.15, -0.09], [0.17, 0], [0.16, 0.1], [0, 0.1]]), trousers);
    pelvis.scale.z = 0.75;
    hips.add(pelvis);
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.095, -0.06, 0);
      hips.add(leg);
      leg.add(mesh(lathe([[0, 0], [0.085, -0.02], [0.08, -0.22], [0.062, -0.42], [0, -0.44]]), trousers));
      const knee = new THREE.Group();
      knee.position.y = -0.43;
      leg.add(knee);
      knee.add(mesh(lathe([[0, 0], [0.064, -0.01], [0.058, -0.2], [0.05, -0.3], [0, -0.31]]), trousers));
      const b = mesh(lathe([[0, 0.02], [0.07, 0], [0.075, -0.14], [0, -0.14]]), boot, 0, -0.27, 0);
      knee.add(b);
      knee.add(mesh(new THREE.BoxGeometry(0.11, 0.07, 0.22), boot, 0, -0.38, 0.05));
      J[side < 0 ? 'legL' : 'legR'] = leg;
      J[side < 0 ? 'kneeL' : 'kneeR'] = knee;
    }
    const spine = J.spine = new THREE.Group();
    spine.position.y = 0.08;
    hips.add(spine);
    // 가죽 웃옷: 허리에서 가슴으로 넓어진다
    const chest = mesh(lathe([[0, 0], [0.16, 0.0], [0.17, 0.12], [0.205, 0.32], [0.2, 0.44], [0.12, 0.52], [0, 0.53]], 20), leather);
    chest.scale.z = 0.72;
    spine.add(chest);
    const belt = mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.06, 20), U('leather', 0x3a2618), 0, 0.03, 0);
    belt.scale.z = 0.74;
    spine.add(belt);
    spine.add(mesh(new THREE.BoxGeometry(0.06, 0.055, 0.02), B(0xb09050, { metalness: 0.9, roughness: 0.35 }), 0, 0.03, 0.125));
    // 허리 주머니
    for (const sx of [0.14, -0.06]) spine.add(mesh(new THREE.BoxGeometry(0.08, 0.09, 0.05), U('leather', 0x5a4030), sx, -0.02, 0.1));
    // 망토: 앞이 트인 원통, 아래로 넓어진다
    const cloak = J.cloak = new THREE.Group();
    cloak.position.set(0, 0.5, -0.02);
    spine.add(cloak);
    const clGeo = new THREE.CylinderGeometry(0.2, 0.36, 1.0, 20, 6, true, 0.75, Math.PI * 2 - 1.5);
    const cp = clGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) { const y = cp.getY(i); const a = Math.atan2(cp.getX(i), cp.getZ(i)); const f = 1 + Math.sin(a * 7) * 0.05 * (0.5 - y); cp.setX(i, cp.getX(i) * f); cp.setZ(i, cp.getZ(i) * f); }
    clGeo.computeVertexNormals();
    const cl = mesh(clGeo, cloakMat, 0, -0.5, 0);
    cl.scale.z = 0.8;
    cloak.add(cl);
    // 어깨 쇠붙이
    for (const side of [-1, 1]) {
      const pad = mesh(new THREE.SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), iron, side * 0.21, 0.48, 0);
      pad.rotation.z = -side * 0.5;
      pad.scale.set(1, 0.8, 1.05);
      spine.add(pad);
    }
    // 머리와 두건
    const head = J.head = new THREE.Group();
    head.position.y = 0.53;
    spine.add(head);
    head.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), skin, 0, 0.03, 0));
    head.add(mesh(new THREE.SphereGeometry(0.1, 18, 14), skin, 0, 0.15, 0.01));
    head.add(mesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), skin, 0, 0.14, 0.11));
    const beard = mesh(new THREE.SphereGeometry(0.085, 12, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), B(0x2a1e16, { roughness: 1 }), 0, 0.13, 0.025);
    beard.scale.set(1, 1.25, 1);
    head.add(beard);
    const hood = mesh(new THREE.SphereGeometry(0.145, 20, 14, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.72), hoodMat, 0, 0.16, -0.015);
    hood.scale.set(1, 1.12, 1.12);
    head.add(hood);
    const tail = mesh(new THREE.ConeGeometry(0.11, 0.34, 14, 1, true), hoodMat, 0, 0.06, -0.13);
    tail.rotation.x = -2.3;
    head.add(tail);
    head.add(mesh(new THREE.TorusGeometry(0.15, 0.05, 8, 20), hoodMat, 0, -0.01, 0).rotateX(Math.PI / 2));
    // 팔
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.235, 0.44, 0);
      spine.add(arm);
      arm.add(mesh(cap(0.058, 0.22), leather, 0, -0.15, 0));
      const fore = new THREE.Group();
      fore.position.y = -0.31;
      arm.add(fore);
      fore.add(mesh(cap(0.05, 0.2), leather, 0, -0.13, 0));
      fore.add(mesh(new THREE.CylinderGeometry(0.06, 0.054, 0.14, 14), iron, 0, -0.17, 0));
      const hand = new THREE.Group();
      hand.position.y = -0.29;
      fore.add(hand);
      hand.add(mesh(new THREE.SphereGeometry(0.05, 12, 10), U('leather', 0x3a2a20), 0, 0, 0));
      J[side < 0 ? 'armL' : 'armR'] = arm;
      J[side < 0 ? 'foreL' : 'foreR'] = fore;
      J[side < 0 ? 'handL' : 'handR'] = hand;
    }
    // 곡괭이: 손에서 아래(-Y)로 자루가 뻗고 끝에 쇠머리
    const pick = new THREE.Group();
    J.handR.add(pick);
    pick.add(mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.86, 10), U('planks', 0x8a6040), 0, -0.3, 0));
    pickHead = track(new THREE.MeshStandardMaterial({ color: PICK_COLORS[0], metalness: 0.9, roughness: 0.35, normalMap: T.metal.nor, roughnessMap: T.metal.arm }), 1.2);
    const head2 = new THREE.Group();
    head2.position.y = -0.7;
    pick.add(head2);
    head2.add(mesh(new THREE.BoxGeometry(0.07, 0.09, 0.09), pickHead));
    for (const s of [-1, 1]) {
      const arm = mesh(new THREE.ConeGeometry(0.038, 0.32, 8), pickHead, 0, 0.02, s * 0.19);
      arm.rotation.x = s * (Math.PI / 2 - 0.22);
      head2.add(arm);
    }
    J.pick = pick;
    // 도끼: 자루 끝에 쐐기 날
    const axe = J.axe = new THREE.Group();
    J.handR.add(axe);
    axe.add(mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.78, 10), U('planks', 0x9a7048), 0, -0.28, 0));
    const axeHead = mesh(new THREE.BoxGeometry(0.05, 0.1, 0.2), track(new THREE.MeshStandardMaterial({ color: 0x8a8a86, metalness: 0.9, roughness: 0.35, normalMap: T.metal.nor }), 1.2), 0, -0.62, 0.07);
    axe.add(axeHead);
    axe.add(mesh(new THREE.BoxGeometry(0.012, 0.16, 0.06), B(0xd8d8d0, { metalness: 0.95, roughness: 0.2 }), 0, -0.62, 0.18));
    // 톱: 긴 날 + 손잡이
    const saw = J.saw = new THREE.Group();
    J.handR.add(saw);
    saw.add(mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), U('planks', 0x9a7048), 0, -0.04, 0));
    saw.add(mesh(new THREE.BoxGeometry(0.006, 0.11, 0.7), B(0xb8b8b0, { metalness: 0.9, roughness: 0.3 }), 0, -0.07, 0.4));
    // 자귀: 짧은 자루에 가로 날
    const adze = J.adze = new THREE.Group();
    J.handR.add(adze);
    adze.add(mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.5, 8), U('planks', 0x9a7048), 0, -0.18, 0));
    adze.add(mesh(new THREE.BoxGeometry(0.14, 0.03, 0.13), B(0x8a8a86, { metalness: 0.9, roughness: 0.35 }), 0, -0.42, 0.05));
    // 달굿대: 굵은 나무 메
    const tamp = J.tamp = new THREE.Group();
    J.handR.add(tamp);
    tamp.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.7, 8), U('planks', 0x9a7048), 0, -0.25, 0));
    tamp.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 12), bark(0x8a7058), 0, -0.62, 0));
    // 대장 망치: 짧은 자루에 쇠 머리
    const hammer = J.hammer = new THREE.Group();
    J.handR.add(hammer);
    hammer.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.42, 8), U('planks', 0x9a7048), 0, -0.14, 0));
    hammer.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.17), B(0x5a5854, { metalness: 0.9, roughness: 0.4 }), 0, -0.36, 0.02));
    for (const k of ['axe', 'saw', 'adze', 'tamp', 'hammer']) J[k].visible = false;
    // 허리 등불
    const lamp = new THREE.Group();
    lamp.position.set(-0.19, 0.0, 0.06);
    spine.add(lamp);
    if (MD.lantern) { const l = model('lantern', 0.4); l.position.y = -0.18; lamp.add(l); }
    const lg = glowSprite(0xffa050, 0.25, 0.4);
    lg.position.y = -0.1;
    lamp.add(lg);
    lampLight.position.set(0.05, -0.05, 0.35);
    lamp.add(lampLight);
    // 벽 뒤로 가려지면 윤곽만 은은하게 보인다 (벽을 줄이지 않는다)
    const ghost = new THREE.MeshBasicMaterial({ color: 0x5a4020, blending: THREE.AdditiveBlending, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false });
    const bodies = [];
    miner.traverse((o) => { if (o.isMesh) bodies.push(o); });
    for (const o of bodies) {
      o.castShadow = true;
      o.renderOrder = 2;
      const g = new THREE.Mesh(o.geometry, ghost);
      g.renderOrder = 1;
      g.castShadow = false;
      o.add(g);
    }
  }

  // 자세 (라디안). 팔·다리는 +X 회전이면 뒤로, -X면 앞으로 간다.
  const anim = { run: 0, swing: 9, cheer: 9, reach: 9, moving: 0 };
  const POSE_KEYS = ['armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'legL', 'kneeL', 'legR', 'kneeR', 'spine', 'cloak', 'head'];
  const cur = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  function animate(dt, moving, dig, act = null) {
    anim.moving += ((moving ? 1 : 0) - anim.moving) * Math.min(1, dt * 10);
    const mv = anim.moving;
    anim.run += dt * 10.5 * (0.3 + mv);
    anim.swing += dt; anim.cheer += dt; anim.reach += dt;
    const s = Math.sin(anim.run), c = Math.cos(anim.run);
    const breathe = Math.sin(performance.now() / 700) * 0.03;
    const P = {
      legL: s * 0.75 * mv, legR: -s * 0.75 * mv,
      kneeL: (0.15 + Math.max(0, c) * 1.0) * mv, kneeR: (0.15 + Math.max(0, -c) * 1.0) * mv,
      armL: -s * 0.55 * mv - 0.05, foreL: -0.25 - 0.35 * mv, handL: 0,
      armR: s * 0.3 * mv - 0.2 - 0.25 * mv, foreR: -0.35 - 0.6 * mv, handR: -0.1 + 0.5 * mv,
      spine: 0.04 + 0.22 * mv + breathe, cloak: 0.1 + 0.5 * mv + Math.sin(anim.run * 0.5) * 0.06 * mv, head: -0.1 * mv,
    };
    let bob = Math.abs(c) * 0.05 * mv;
    const SW = 0.48;
    if (anim.swing < SW) {
      const u = anim.swing / SW;
      const up = { armR: -2.75, foreR: -0.45, handR: -0.45, armL: -2.55, foreL: -0.6, handL: 0, spine: -0.18, head: 0.15 };
      const hit = { armR: -1.15, foreR: -0.1, handR: 0.05, armL: -1.0, foreL: -0.2, handL: 0, spine: 0.5, head: -0.25 };
      for (const k of Object.keys(up)) {
        if (u < 0.45) P[k] = lerp(P[k], up[k], ease(u / 0.45));
        else if (u < 0.58) P[k] = lerp(up[k], hit[k], ease((u - 0.45) / 0.13));
        else P[k] = lerp(hit[k], P[k], ease((u - 0.58) / 0.42));
      }
      const w = Math.sin(Math.PI * Math.min(1, u * 1.2));
      P.legL = lerp(P.legL, -0.35, w); P.legR = lerp(P.legR, 0.3, w);
      P.kneeL = lerp(P.kneeL, 0.25, w); P.kneeR = lerp(P.kneeR, 0.35, w);
      bob -= 0.04 * w;
    }
    if (anim.cheer < 1.4) {
      const w = Math.sin(Math.PI * anim.cheer / 1.4);
      P.armR = lerp(P.armR, -2.95, w); P.foreR = lerp(P.foreR, -0.1, w); P.handR = lerp(P.handR, -0.6, w);
      P.armL = lerp(P.armL, -0.3, w);
      bob += Math.abs(Math.sin(anim.cheer * 9)) * 0.06 * w;
    }
    if (anim.reach < 0.9) {
      const w = Math.sin(Math.PI * anim.reach / 0.9);
      P.armL = lerp(P.armL, -1.35, w); P.foreL = lerp(P.foreL, -0.2, w); P.spine = lerp(P.spine, 0.25, w);
    }
    if (dig && dig.stage === 'pry' && anim.swing >= SW) {
      // 떼어내기: 몸을 숙이고 두 손으로 곡괭이 자루를 지렛대처럼 누른다
      const f = dig.hold ? 0.6 + dig.p * 0.4 : 0.4;
      const tr = dig.hold ? Math.sin(time * 60) * 0.04 * dig.p : 0;
      P.armR = -1.0 * f - 0.2 + tr; P.foreR = -0.7; P.handR = 0.9;
      P.armL = -1.1 * f - 0.15 - tr; P.foreL = -0.6;
      P.spine = 0.25 + 0.4 * f; P.head = -0.25;
      P.legL = -0.45 * f; P.legR = 0.35 * f; P.kneeL = 0.5 * f; P.kneeR = 0.3 * f;
      bob -= 0.08 * f;
    } else if (dig && dig.stage === 'strike' && anim.swing >= SW) {
      // 내려칠 준비: 곡괭이를 어깨에 걸고 결을 노린다
      P.armR = -1.9; P.foreR = -0.9; P.handR = -0.2; P.armL = -1.5; P.foreL = -0.9; P.spine = 0.1; P.head = 0.1;
      P.legL = -0.3; P.legR = 0.25; P.kneeL = 0.2; P.kneeR = 0.3;
    }
    if (act && act.kind === 'saw' && anim.swing >= SW) {
      // 톱질: 몸을 숙여 앞뒤로 민다 (켤 때마다 한 번)
      const u = act.u != null ? act.u : 1, w = Math.sin(Math.PI * u);
      P.armR = -0.9 - 0.25 * w; P.foreR = -0.9 + 0.6 * w; P.handR = 0.6;
      P.armL = -0.6; P.foreL = -0.5; P.spine = 0.55 + 0.1 * w; P.head = -0.3;
      P.legL = -0.5; P.legR = 0.4; P.kneeL = 0.7; P.kneeR = 0.4;
      bob -= 0.18;
    } else if (act && act.kind === 'pump' && anim.swing >= SW) {
      // 풀무질: 허리를 숙였다 펴며 손잡이를 눌러 바람을 민다
      const f = act.p;
      P.armR = -1.25 + 0.55 * f; P.foreR = -0.55 + 0.3 * f; P.handR = 0.2; P.armL = -1.25 + 0.55 * f; P.foreL = -0.55 + 0.3 * f;
      P.spine = 0.18 + 0.32 * f; P.head = -0.15; P.legL = -0.4; P.legR = 0.25; P.kneeL = 0.3 + 0.2 * f; P.kneeR = 0.2;
      bob -= 0.06 * f;
    } else if (act && act.kind === 'heave' && anim.swing >= SW) {
      // 들어 올리기: 무릎을 굽혔다가 힘줄수록 펴며 두 팔로 받친다 (버티면 부들부들)
      const f = act.hold ? 0.3 + act.p * 0.7 : 0;
      const tr = act.hold ? Math.sin(time * 55) * 0.05 * act.strain : 0;
      P.armR = -1.3 - 0.9 * f + tr; P.foreR = -0.6; P.handR = 0.3;
      P.armL = -1.3 - 0.9 * f - tr; P.foreL = -0.6;
      P.spine = 0.55 - 0.45 * f; P.head = -0.2 + 0.2 * f;
      P.legL = -0.9 + 0.7 * f; P.legR = -0.9 + 0.7 * f; P.kneeL = 1.4 - 1.1 * f; P.kneeR = 1.4 - 1.1 * f;
      bob -= 0.32 * (1 - f);
    } else if (act && act.kind === 'ready' && anim.swing >= SW) {
      P.armR = -1.9; P.foreR = -0.9; P.handR = -0.2; P.armL = -1.5; P.foreL = -0.9; P.spine = 0.1; P.head = 0.1;
      P.legL = -0.3; P.legR = 0.25; P.kneeL = 0.2; P.kneeR = 0.3;
    }
    const k = anim.swing < SW ? 1 : 1 - Math.exp(-dt * 18);
    for (const key of POSE_KEYS) cur[key] += (P[key] - cur[key]) * k;
    J.hips.position.y = 0.95 + bob;
    for (const key of POSE_KEYS) J[key].rotation.x = cur[key];
    J.armL.rotation.z = -0.12; J.armR.rotation.z = 0.12;
  }

  // ---- 고리·표시 ----
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.6, 48), new THREE.MeshBasicMaterial({ color: 0xd8b070, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 24), new THREE.MeshBasicMaterial({ color: 0xd8c8a0, transparent: true, opacity: 0.6, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  const nodeMeshes = new Map();

  // ---- 파편·불똥·불티 ----
  const MAX_P = 400, MAX_S = 200, MAX_E = 140;
  const parts = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.045, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), MAX_P);
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.03, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), MAX_S);
  for (const im of [parts, sparks]) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); }
  parts.castShadow = true;
  const P = [], SP = [];
  const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
  for (let i = 0; i < MAX_P; i++) parts.setColorAt(i, tmpC.set(0xffffff));
  for (let i = 0; i < MAX_S; i++) sparks.setColorAt(i, tmpC.set(0xffffff));
  const emberPos = new Float32Array(MAX_E * 3);
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embersPts = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: GLOW, color: new THREE.Color(0xff8a30).multiplyScalar(2.5), size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  embersPts.frustumCulled = false;
  scene.add(embersPts);
  const EM = Array.from({ length: MAX_E }, () => ({ life: 0 }));

  function burst(x, y, z, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      if (P.length >= MAX_P) P.shift();
      const a = Math.random() * Math.PI * 2, up = 1.5 + Math.random() * 2.5;
      P.push({ x, y, z, vx: Math.cos(a) * (0.6 + Math.random() * 1.8) * power, vy: up * power, vz: Math.sin(a) * (0.6 + Math.random() * 1.8) * power, life: 0.9 + Math.random() * 0.8, color, s: 0.6 + Math.random() * 1.4, rx: Math.random() * 6, ry: Math.random() * 6 });
    }
  }
  function sparkle(x, y, z, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      if (SP.length >= MAX_S) SP.shift();
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2;
      SP.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * 3.2 * power, vy: (1 + Math.sin(e) * 3) * power, vz: Math.sin(a) * Math.cos(e) * 3.2 * power, life: 0.3 + Math.random() * 0.35, color });
    }
  }
  function stepParts(dt, px, pz) {
    for (const p of P) {
      p.vy -= 12 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += dt * 8; p.ry += dt * 6;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; }
      p.life -= dt;
    }
    for (let i = P.length - 1; i >= 0; i--) if (P[i].life <= 0) P.splice(i, 1);
    for (let i = 0; i < MAX_P; i++) {
      const p = P[i];
      if (p) {
        const s = p.s * Math.min(1, p.life * 3);
        tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.setFromEuler(tmpE.set(p.rx, p.ry, 0)), tmpS.set(s, s, s));
        parts.setColorAt(i, tmpC.set(p.color));
      } else tmpM.makeScale(0, 0, 0);
      parts.setMatrixAt(i, tmpM);
    }
    parts.instanceMatrix.needsUpdate = true;
    parts.instanceColor.needsUpdate = true;
    for (const p of SP) {
      p.vy -= 7 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.life -= dt;
    }
    for (let i = SP.length - 1; i >= 0; i--) if (SP[i].life <= 0) SP.splice(i, 1);
    for (let i = 0; i < MAX_S; i++) {
      const p = SP[i];
      if (p) {
        const s = Math.min(1, p.life * 4);
        tmpM.makeScale(s, s * 2.5, s).setPosition(p.x, p.y, p.z);
        sparks.setColorAt(i, tmpC.set(p.color).multiplyScalar(4));
      } else tmpM.makeScale(0, 0, 0);
      sparks.setMatrixAt(i, tmpM);
    }
    sparks.instanceMatrix.needsUpdate = true;
    sparks.instanceColor.needsUpdate = true;
    const near = fires.filter((f) => (f.x - px) ** 2 + (f.z - pz) ** 2 < 220);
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
  function sign(text) {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 80;
    const x = c.getContext('2d');
    x.font = '700 34px "Noto Serif KR", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const w = Math.min(340, x.measureText(text).width + 56), l = 192 - w / 2;
    // 가운데가 짙고 양 끝이 스러지는 띠 + 금빛 가는 줄
    const g = x.createLinearGradient(l - 20, 0, l + w + 20, 0);
    for (const [o, a] of [[0, 0], [0.18, 0.72], [0.82, 0.72], [1, 0]]) g.addColorStop(o, `rgba(12,9,6,${a})`);
    x.fillStyle = g; x.fillRect(l - 20, 14, w + 40, 52);
    const e = x.createLinearGradient(l - 10, 0, l + w + 10, 0);
    for (const [o, a] of [[0, 0], [0.5, 0.8], [1, 0]]) e.addColorStop(o, `rgba(210,170,100,${a})`);
    x.fillStyle = e; x.fillRect(l - 10, 14, w + 20, 1.5); x.fillRect(l - 10, 64.5, w + 20, 1.5);
    x.shadowColor = '#000'; x.shadowBlur = 5; x.fillStyle = '#f2dcae'; x.fillText(text, 192, 42);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthWrite: false, depthTest: false, toneMapped: false, transparent: true }));
    sp.renderOrder = 20;
    sp.scale.set(2.0, 0.417, 1);
    signs.push(sp);
    return sp;
  }
  const wood = (c = 0x9a8270) => W('planks', c, 0.9);
  const bark = (c = 0xa09080) => W('bark', c, 0.8);
  const ironM = () => W('metal', 0x6a6460, 1.2, { metalness: 0.75 });
  const stone = (c = 0xb0a898) => W('rock', c, 0.45, {}, 1.4);
  // 숲·통나무·집 짓기
  const home = createHomeScene({ THREE, mesh, W, B, U, lumpy, glow: glowSprite, FOL, sign: (t) => sign(t), folMat: (k, o) => kit.folMat(k, o), bake: (g) => kit.bake(g, 1e6, true), onTreeDown: (t) => treeDown(t) });
  home.root.visible = false;
  scene.add(home.root);
  // 나무가 땅에 닿는다: 흙먼지·땅울림
  function treeDown(t) {
    const L = t.h * 0.75;
    for (let k = 0.3; k <= 1; k += 0.14) {
      const x = t.x + Math.cos(t.dir) * L * k, z = t.z + Math.sin(t.dir) * L * k;
      burst(x, 0.2, z, k > 0.6 ? 0x3a4a2a : 0x7a6a50, 6, 0.7);
    }
    view.shake = 1.4;
  }
  function torchPost(h = 1.7) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, h, 8), bark(), 0, h / 2, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.14, 10, 1, true), ironM(), 0, h + 0.02, 0));
    const f = makeFire(0.8);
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
    g.add(mesh(new THREE.CircleGeometry(0.27, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a10).multiplyScalar(2), toneMapped: false }), 0, 0.9, 0, false).rotateX(-Math.PI / 2));
    const f = makeFire(1.4);
    f.position.y = 0.92;
    g.add(f);
    return g;
  }
  function hangingLantern() {
    const g = new THREE.Group();
    const l = model('lantern', 0.7);
    g.add(l);
    const f = makeFire(0.4, 0.9);
    f.position.y = 0.12;
    g.add(f);
    return g;
  }

  // ---- 마을: 노을 진 광산 야영지 ----
  const hillAt = (x, z, w, h) => {
    const dx = Math.max(0, Math.abs(x - w / 2) - w / 2), dz = Math.max(0, Math.abs(z - h / 2) - h / 2);
    const out = Math.hypot(dx, dz);
    return out > 1 ? Math.pow(Math.min(1, (out - 1) / 14), 1.5) * (3 + noise2(x * 0.12, z * 0.12, 3) * 9) : 0;
  };
  const uWind = { value: 0 }, uCut = { value: new THREE.Vector4(0, 0, 0, 1) };
  const kit = createVillageKit({ THREE, mesh, W, B, U, T, FOL, lumpy, noise2, model, boulder, makeFire, glow: glowSprite, track, terrainTime: uWind, uCut, MOBILE });

  let groundMask = null, groundMatV = null;
  // 이 자리가 길(흙·돌)인 정도: 땅 그림에서 읽는다
  const ground2 = (x, z) => { const t = groundMask.image, i = Math.floor((x + 6) / 54 * t.width), j = Math.floor((z + 6) / 46 * t.height); if (i < 0 || j < 0 || i >= t.width || j >= t.height) return 0; const k = (j * t.width + i) * 4; return Math.max(t.data[k], t.data[k + 1]) / 255; };
  function buildVillage(s) {
    mode = 'village';
    const g = new THREE.Group();
    const { w, h } = s.map;
    const cx = w / 2, cz = h / 2;
    scene.background = envVillage;
    scene.backgroundBlurriness = 0.02;
    scene.backgroundIntensity = 0.9;
    scene.environment = envVillage;
    scene.fog = new THREE.Fog(0xb8a898, 28, 75);
    setEnvScale(0.9);
    hemi.color.set(0xc8d0e0); hemi.groundColor.set(0x6a5a44); hemi.intensity = 0.7;
    sun.color.set(0xffd0a0); sun.intensity = 2.9; sun.castShadow = true;
    aura.intensity = 0; aura.castShadow = false; aura.visible = false;
    lampLight.intensity = 0;
    for (const l of glowLights) l.visible = false;
    bloom.strength = 0.3; bloom.threshold = 0.9; bloom.radius = 0.5;
    grade.uniforms.vignette.value = 0.4; grade.uniforms.sat.value = 1.08;
    renderer.toneMappingExposure = 1.0;
    const r = rng(11);
    const still = new THREE.Group();   // 움직이지 않는 것: 끝에 한 번에 합친다
    const put = (o, x, z, ry = 0, y = 0) => { o.position.set(x, y, z); o.rotation.y = ry; still.add(o); return o; };
    const props = VILLAGE.props, inBox = (o, x, z, m = 0) => (o.hw ? Math.abs(x - o.x) < o.hw + m && Math.abs(z - o.z) < o.hd + m : Math.hypot(x - o.x, z - o.z) < (o.r || 0) + m);

    // 땅: 풀·흙길·돌길·건물 밑 그늘
    const seg = (x, z, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
    const soft = (d, w, f = 0.7) => Math.max(0, Math.min(1, 1 - (d - w) / f));
    const shade = [...s.stations.filter((st) => st.hw), ...props.filter((q) => q.hw && q.kind === 'house'), ...props.filter((q) => q.r), ...s.stations.filter((st) => ['furnace', 'hearth', 'anvil', 'kiln', 'mason', 'bed'].includes(st.type)).map((st) => ({ x: st.x, z: st.z, r: st.r }))];
    const ground = (x, z) => {
      const nx = x + (noise2(x * 0.8, z * 0.8, 6) - 0.5) * 0.9, nz = z + (noise2(x * 0.8, z * 0.8, 8) - 0.5) * 0.9;
      // 돌길: 광산 앞 → 상점을 양쪽으로 돌아 → 남문, 마을을 가로지르는 길, 상점 앞 마당
      const c = Math.max(soft(seg(nx, nz, 12, 3.5, 12, 6), 1.0), soft(seg(nx, nz, 12, 6, 9.9, 7.6), 0.55), soft(seg(nx, nz, 9.9, 7.6, 10.2, 10.6), 0.55), soft(seg(nx, nz, 12, 6, 14.2, 7.6), 0.55), soft(seg(nx, nz, 14.2, 7.6, 13.8, 10.6), 0.55),
        soft(seg(nx, nz, 12, 11, 12, 20), 0.95), soft(seg(nx, nz, 5.2, 11, 23.6, 11), 0.8), soft(Math.hypot((nx - 12) / 1.25, nz - 11.6), 2.1), soft(seg(nx, nz, 5.05, 9.4, 5.05, 11), 0.4), soft(seg(nx, nz, 18.5, 9.3, 18.5, 11), 0.8), soft(Math.hypot(nx - 15.5, nz - 12.7), 0.95, 0.4));
      const m = Math.max(soft(Math.hypot(nx - 8.5, nz - 13.5), 1.7), soft(seg(nx, nz, 12, 20, 12, 28), 0.8, 1), soft(seg(nx, nz, 23.5, 11, 41, 11), 0.9, 1), soft(Math.max(0, 34.5 - nx), 0, 2.5), soft(seg(nx, nz, 4.5, 12, 4.5, 17), 1.0, 1), soft(Math.hypot(nx - 18.6, nz - 9.9), 2.3), soft(Math.hypot(nx - 8.6, nz - 21.8), 1.5), soft(Math.hypot(nx - 12, nz - 2.6), 2.2), inBox(props[4], x, z, 0.1) ? 0.9 : 0, Math.max(0, noise2(x * 0.25, z * 0.25, 5) - 0.76) * 2.6);
      let a = 0;
      for (const o of shade) { const d = o.hw ? Math.hypot(Math.max(0, Math.abs(x - o.x) - o.hw), Math.max(0, Math.abs(z - o.z) - o.hd)) : Math.max(0, Math.hypot(x - o.x, z - o.z) - o.r * 0.8); if (d < 1.1) a = Math.max(a, (1 - d / 1.1) ** 2); }
      const fd = Math.min(Math.abs(x - 0.15), Math.abs(z - 0.15), Math.abs(x - VW + 0.15), Math.abs(z - VH + 0.85));
      if (x > -1 && x < VW + 1 && z > -1 && z < VH + 0.2 && fd < 0.6) a = Math.max(a, 0.6 * (1 - fd / 0.6) ** 2);
      return [m, c, a];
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
    if (!groundMask) groundMask = kit.makeMask(rect, RES, ground);   // 마을 땅은 늘 같다: 한 번만 그린다
    if (!groundMatV) groundMatV = kit.groundMat(groundMask, rect);
    g.add(mesh(geo, groundMatV, cx, 0, cz, false));

    // 풀: 길·건물·밭을 피해 빽빽하게, 들꽃은 드문드문 무리지어
    {
      const list = [], N = MOBILE ? 5200 : 11000, H = HOUSE;
      for (let i = 0; i < N; i++) {
        const x = -5 + r() * 47, z = -5 + r() * 42, k = ground2(x, z);
        if (k > 0.32 || (x > 33.5) || shade.some((o) => inBox(o, x, z, 0.12)) || inBox(props[4], x, z) || (Math.abs(x - H.x) < H.w / 2 + 0.2 && Math.abs(z - H.z) < H.d / 2 + 0.2)) continue;
        if (noise2(x * 0.45, z * 0.45, 77) < 0.3 + r() * 0.2) continue;
        const out = z < 0 || x < 0 || z > VH;
        list.push({ x, y: hillAt(x, z, w, h), z, s: (0.5 + r() * 0.55) * (out ? 1.25 : 0.85), sy: 0.75 + r() * 0.5, ry: r() * 6, t: r(), f: noise2(x * 0.3, z * 0.3, 55) > 0.66 && r() < 0.35 });
      }
      g.add(kit.plantGrass(list));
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
      [{ w: 3.6, d: 2.8, h: 2.7, rise: 1.6, floors: 2, seed: 3, kind: 'tile', plaster: 0xf0dcb8, shutter: 0x7a3a2a, chim: [-0.3, -0.2] }, props[0].x, props[0].z, 0],
      [{ w: 3.5, d: 2.7, h: 1.8, rise: 1.5, seed: 4, kind: 'shingle', plaster: 0xf4ecd8, shutter: 0x3a5a6a, door: 0.5, chim: [0.32, -0.2] }, props[1].x, props[1].z, 0],
      [{ w: 3.8, d: 2.8, h: 1.8, rise: 1.7, seed: 5, kind: 'thatch', door: 0.4 }, -4.6, 5.5, 0.7],
      [{ w: 3.4, d: 2.6, h: 2.6, rise: 1.5, floors: 2, seed: 6, kind: 'shingle', plaster: 0xe8d4b0, shutter: 0x4a5a3a }, -5.2, 11.6, 1.3],
      [{ w: 3.6, d: 2.6, h: 1.7, rise: 1.5, seed: 7, kind: 'tile', wall: 'stone', shutter: 0x6a4a30 }, 2.0, -4.6, 0.25],
      [{ w: 3.8, d: 2.8, h: 1.8, rise: 1.7, seed: 8, kind: 'thatch', plaster: 0xeee0c4, door: -0.5 }, 20.6, -5.0, -0.3],
      [{ w: 4.2, d: 3.0, h: 2.0, rise: 1.8, seed: 9, kind: 'shingle', wall: 'plank', flowers: false, shutter: null, chim: null }, 30.0, -3.4, -0.1],
    ];
    for (const [o, x, z, ry] of far) put(kit.house(o), x, z, ry, Math.max(0, hillAt(x, z, w, h) - 0.1));
    { const wm = kit.windmill(); const x = 25.6, z = -9.5; wm.position.set(x, hillAt(x, z, w, h) - 0.4, z); wm.rotation.y = 0.15; wm.scale.setScalar(1.25); still.add(wm); wm.traverse((o) => { if (o.userData.spin) turning.push(o); }); }
    put(kit.well(), props[2].x, props[2].z, 0.2);
    put(kit.cart(), props[3].x, props[3].z, 2.5);

    // 밭: 밀과 배추 (나무 울 안)
    {
      const F = props[4], x0 = F.x - F.hw + 0.1, x1 = F.x + F.hw - 0.1, z0 = F.z - F.hd + 0.1, z1 = F.z + F.hd - 0.1;
      g.add(kit.wheat(x0 + 0.35, z0 + 0.3, x1 - 0.3, F.z + 0.1), kit.cabbageRows(x0 + 0.5, F.z + 0.85, 11, 3));
      still.add(kit.railFence([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]));
      // 허수아비
      const sc0 = new THREE.Group(), bk = bark();
      kit.cyl(sc0, 0.035, 0.04, 1.7, 6, bk, 0, 0.85, 0); kit.strut(sc0, new THREE.Vector3(-0.55, 1.25, 0), new THREE.Vector3(0.55, 1.28, 0), 0.04, 0.04, bk);
      sc0.add(mesh(new THREE.CylinderGeometry(0.13, 0.27, 0.62, 10, 1, true), kit.M.cloth(0x8a5a3a), 0, 1.05, 0), mesh(lumpy(0.13, 2, 5, 0.1), kit.M.cloth(0xd8c090), 0, 1.52, 0), mesh(new THREE.ConeGeometry(0.15, 0.24, 12), U('thatch', 0xd8b878), 0, 1.72, 0), mesh(new THREE.CylinderGeometry(0.27, 0.28, 0.025, 14), U('thatch', 0xd8b878), 0, 1.62, 0));
      put(sc0, F.x + 0.6, F.z + 0.45, 0.3);
      // 남쪽 뜰: 건초 가리와 과일나무
      const Y = props[5], a0 = Y.x - Y.hw + 0.1, a1 = Y.x + Y.hw - 0.1, b0 = Y.z - Y.hd + 0.1, b1 = Y.z + Y.hd - 0.1;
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
        if (!nearFence || ground2(x, z) > 0.15 || bad(x, z, -0.6) || (x > 9.8 && x < 15 && (z < 1.5 || z > VH - 2)) || (x > VW - 1.2 && x < VW + 1 && z > 9 && z < 14)) continue;
        bush.push({ x, y: hillAt(x, z, w, h), z, s: 0.7 + r() * 0.8, ry: r() * 6 });
      }
      g.add(kit.plantBushes(bush));
    }

    // 목책: 껍질 벗긴 통나무 말뚝 + 안쪽 가로대. 마을(VW × VH)만 두른다. 동문(z 10~13) 밖이 채석장, 남문(x 11~13) 밖이 숲
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();
    const stakeGeo = new THREE.CylinderGeometry(0.1, 0.115, 1.7, 9, 2), tipGeo = new THREE.ConeGeometry(0.103, 0.26, 9);
    const stakes = [];
    for (let x = 0.2; x < VW; x += 0.235) { stakes.push([x, 0.15]); stakes.push([x, VH - 0.85]); }
    for (let z = 0.4; z < VH - 0.9; z += 0.235) { stakes.push([0.15, z]); stakes.push([VW - 0.15, z]); }
    const usable = stakes.filter(([x, z]) => !(z < 1 && Math.abs(x - 12) < 3.6) && !(z > VH - 1.5 && x > 10.8 && x < 14.2) && !(x > VW - 1 && z > 9.8 && z < 13.2));
    const st1 = new THREE.InstancedMesh(stakeGeo, bark(0xc0a88c), usable.length), st2 = new THREE.InstancedMesh(tipGeo, W('cutwood', 0xc8a880, 1.6), usable.length);
    usable.forEach(([x, z], i) => {
      const hh = 0.88 + r() * 0.2;
      q.setFromEuler(e.set((r() - 0.5) * 0.06, r() * 6, (r() - 0.5) * 0.06));
      const kx = 0.88 + r() * 0.24;
      st1.setMatrixAt(i, m4.compose(p3.set(x, 0.85 * hh, z), q, sc.set(kx, hh, kx)));
      st2.setMatrixAt(i, m4.compose(p3.set(x, 1.7 * hh + 0.12, z), q, sc.set(kx, 1, kx)));
      st1.setColorAt(i, col.setScalar(0.75 + r() * 0.35));
    });
    st1.castShadow = st2.castShadow = st1.receiveShadow = true;
    g.add(st1, st2);
    const v = (x, y, z) => new THREE.Vector3(x, y, z), rl = wood(0x8a6c50);
    for (const y of [0.55, 1.2]) for (const [a, b] of [[[0.3, 0.29], [8.4, 0.29]], [[15.6, 0.29], [VW - 0.3, 0.29]], [[0.29, 0.3], [0.29, VH - 1]], [[0.3, VH - 0.99], [10.7, VH - 0.99]], [[14.3, VH - 0.99], [VW - 0.3, VH - 0.99]], [[VW - 0.29, 0.3], [VW - 0.29, 9.7]], [[VW - 0.29, 13.3], [VW - 0.29, VH - 1]]]) kit.strut(still, v(a[0], y, a[1]), v(b[0], y, b[1]), 0.07, 0.1, rl);
    // 문루: 굵은 기둥 둘·들보·널지붕·깃발
    const gate = (x, z, ry) => {
      const G = new THREE.Group(), b = wood(0x7a5c42), W2 = 1.72;
      for (const sx of [-1, 1]) { G.add(mesh(new THREE.BoxGeometry(0.28, 2.9, 0.28), b, sx * W2, 1.45, 0), mesh(new THREE.BoxGeometry(0.46, 0.4, 0.46), kit.M.wall(), sx * W2, 0.2, 0)); kit.strut(G, v(sx * W2, 2.1, 0), v(sx * (W2 - 0.6), 2.72, 0), 0.13, 0.13, b); kit.banner(G, sx * (W2 - 0.02), 2.05, 0.2, 0.4, 1.0, 0x9a3428); }
      G.add(mesh(new THREE.BoxGeometry(W2 * 2 + 0.7, 0.24, 0.26), b, 0, 2.78, 0));
      const rf = kit.roof(W2 * 2 + 0.3, 0.7, 0.42, 'shingle', { over: 0.22, gable: 0.2, seed: 6 }); rf.position.y = 2.9; G.add(rf);
      put(G, x, z, ry);
    };
    gate(12.5, VH - 0.85, 0); gate(VW - 0.15, 11.5, Math.PI / 2);

    // 모닥불
    {
      const fire = new THREE.Group();
      fire.position.set(8.5, 0, 13.5);
      const pit = model('firepit', 0.75);
      pit.position.y = 0.05;
      fire.add(pit);
      for (let i = 0; i < 4; i++) { const log = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 7), bark(0x5a4a40), 0, 0.14, 0); log.rotation.set(Math.PI / 2 - 0.35, i * 0.8, 0); fire.add(log); }
      const f = makeFire(1.7, 1.4);
      f.position.y = 0.15;
      fire.add(f);
      // 앉는 통나무: 한쪽을 깎아 평평하게, 양 끝은 나이테
      for (const [lx, lz, ry] of [[-1.35, 0.3, 1.35], [1.05, 1.0, 2.5], [0.4, -1.35, 0.1]]) {
        const lg = new THREE.Group(); lg.position.set(lx, 0.17, lz); lg.rotation.y = ry;
        const a = mesh(new THREE.CylinderGeometry(0.17, 0.18, 1.2, 12, 1, true), bark(0xb09880)); a.rotation.z = Math.PI / 2; lg.add(a);
        for (const sx of [-1, 1]) { const c = mesh(new THREE.CircleGeometry(0.175, 12), W('cutwood', 0xe0c498, 2.2), sx * 0.6, 0, 0); c.rotation.y = sx * Math.PI / 2; lg.add(c); }
        fire.add(lg);
      }
      // 솥걸이
      for (const a of [0.5, 2.6, 4.7]) kit.strut(fire, v(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), v(0, 1.45, 0), 0.035, 0.035, bark(0x6a5848));
      kit.cyl(fire, 0.008, 0.008, 0.5, 4, ironM(), 0, 1.2, 0);
      const pot = mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68), W('metal', 0x3a3634, 1.5, { metalness: 0.7, side: THREE.DoubleSide }), 0, 0.82, 0); fire.add(pot);
      still.add(fire);
    }
    // 길가 등불·짐
    for (const [x, z, ry] of [[10.2, 5.3, 3.1], [13.9, 5.3, 0], [10.3, 12.9, 0], [7.7, 9.9, 3.1], [16.6, 11.95, 0], [21.9, 11.9, 3.1], [13.9, 17.4, 3.1]]) put(kit.lanternPost(), x, z, ry);
    // 짐은 벽·울타리에 기대어 모아 둔다
    put(model('barrel', 0.85), 7.55, 7.6); put(model('barrel', 0.75), 7.5, 8.3, 1); put(model('crate', 0.9), 7.45, 9.0, 0.2);
    put(kit.woodpile(1.5, 6, 3), 3.45, 8.0, Math.PI / 2); put(kit.woodpile(1.3, 5, 5), 20.4, 8.1, Math.PI / 2);
    put(model('crate', 1), 6.55, 3.9, 0.4); put(model('crate', 0.8), 6.6, 4.5, 1.1); put(model('barrel', 0.8), 6.5, 3.1);
    put(model('barrel', 0.85), 17.5, 3.9); put(model('bucket', 1), 17.6, 4.5); put(model('crate', 0.95), 21.6, 5.0, 0.5);
    put(kit.wheel(0.42), 7.25, 9.25, 0.4, 0.42).rotation.x = -0.28;
    for (const [x, z, k] of [[6.9, 9.35, 4], [17.35, 4.0, 5], [2.0, 5.0, 6], [2.35, 4.85, 7]]) put(kit.sack(k * 11, k % 2 ? 0x9c8458 : 0x84704c), x, z);
    // 빨랫줄 (이웃집 사이)
    {
      const a = v(6.9, 1.55, 1.6), b = v(9.0, 1.6, 2.7); for (const p of [a, b]) kit.cyl(still, 0.035, 0.045, 1.65, 6, bark(), p.x, 0.82, p.z);
      kit.strut(still, a, b, 0.012, 0.012, kit.M.cloth(0xd8c8a0));
      const ry = -Math.atan2(b.z - a.z, b.x - a.x);
      [[0.22, 0.42, 0.62, 0xe8e0d0], [0.5, 0.5, 0.5, 0x7a8a9a], [0.77, 0.36, 0.66, 0xc89a80]].forEach(([t, cw, ch, c]) => { const p = a.clone().lerp(b, t), G2 = new THREE.PlaneGeometry(cw, ch, 5, 4), P2 = G2.attributes.position; for (let i = 0; i < P2.count; i++) P2.setZ(i, Math.sin(P2.getX(i) * 11 + t * 9) * 0.03 * (0.5 - P2.getY(i) / ch)); G2.computeVertexNormals(); const m = mesh(G2, kit.M.cloth(c), p.x, p.y - ch / 2, p.z); m.rotation.y = ry; still.add(m); });
    }
    // 채석장: 동쪽 끝 바위 벼랑 (채석 면 둘레는 그 돌 빛깔), 바닥에 떠 놓은 돌·부스러기
    const cliffColor = (z) => HOSTS[z < 8.3 ? 'limestone' : z < 13.6 ? 'granite' : 'marble'].color;
    for (let z = -1.5; z < h + 1.5; z += 1.3) {
      const k = 1.6 + r() * 0.8;
      const c = mesh(lumpy(k, 2, 700 + Math.round(z * 10), 0.2), stone(cliffColor(z)));
      c.position.set(44.6 + r() * 1.2, k * 0.8, z);
      c.scale.set(1, 1.5 + r() * 0.5, 0.9);
      g.add(c);
    }
    for (let i = 0; i < 26; i++) {
      const x = 34 + r() * 8, z = 1 + r() * 18;
      if (Math.abs(z - 11) < 1.2 || s.stations.some((st) => Math.hypot(st.x - x, st.z - z) < 1.8)) continue;
      const big = r() < 0.35, sz = big ? 0.3 + r() * 0.3 : 0.06 + r() * 0.08;
      const b = mesh(big ? new THREE.BoxGeometry(sz * 1.4, sz, sz) : lumpy(sz, 1, 900 + i, 0.3), stone(cliffColor(z)), x, big ? sz / 2 : sz * 0.5, z);
      b.rotation.y = r() * 3;
      g.add(b);
    }
    for (const [x, z] of [[33.5, 9.6], [33.5, 12.4], [10.2, VH - 0.2], [14.8, VH - 0.2]]) put(torchPost(), x, z);
    { const sg = sign('남문 밖 · 숲'); sg.position.set(12.5, 3.75, VH - 0.6); g.add(sg); }
    // 숲 바닥: 낙엽·그늘 (숲 둘레는 큰 나무들이 이미 두른다)
    const ferns = [];
    for (let i = 0; i < 90; i++) {
      const x = 1 + r() * (VW - 2), z = VH + 0.5 + r() * 15;
      if (ground2(x, z) > 0.25) continue;
      ferns.push({ x, z, s: 0.5 + r() * 0.5 });
    }
    g.add(home.undergrowth(ferns));
    // 정거장: 불빛이 바뀌는 대장간 마당·숯가마(home)는 그대로, 나머지는 합친다
    for (const st of s.stations) (['furnace', 'hearth', 'anvil', 'kiln', 'plot'].includes(st.type) ? g : still).add(makeStation(st));
    g.add(still);
    still.updateMatrixWorld(true);
    { const pts = []; still.traverse((o) => { if (o.userData.smoke) pts.push(o.getWorldPosition(new THREE.Vector3())); }); smoke = kit.smokes(pts); g.add(smoke.g); }
    kit.bake(still);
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
    const key = sl.kind === 'logs' ? `logs:${sl.logs.length}` : `${sl.stone}:${sl.size}:${sl.w}`;
    if (key !== u.key) {
      u.key = key;
      if (u.cargo) { sledG.remove(u.cargo); u.cargo = null; }
      u.block.visible = sl.kind !== 'logs';
      if (sl.kind === 'logs') { u.cargo = home.sledLogs(sl); sledG.add(u.cargo); }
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

  function makeStation(st) {
    const hs = home.station(st);
    if (hs) {
      if (st.type !== 'anvil') { const lb = sign(st.name); lb.position.y = st.type === 'kiln' ? 2.4 : 2.1; hs.add(lb); }
      return hs;
    }
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    if (st.type === 'home') g.add(kit.house({ w: 3.1, d: 2.4, h: 1.7, rise: 1.4, kind: 'thatch', seed: 2, door: -0.45, shutter: 0x4a6a72, chim: [0.3, -0.22] }));
    else if (st.type === 'shop') {
      g.add(kit.shop(['copper', 'iron', 'gold', 'crystal'].map((k) => ({ mat: track(new THREE.MeshStandardMaterial({ color: ITEMS[k].color, metalness: k === 'crystal' ? 0.1 : 0.75, roughness: k === 'crystal' ? 0.15 : 0.42, flatShading: true }), 1.4) }))));
    } else if (st.type === 'smith') {
      g.add(kit.smithy());
      g.userData.sparkAt = { x: st.x - 0.6, y: 0.95, z: st.z - 0.3 };
      spinners.push(g);
    } else if (st.type === 'board') {
      g.add(kit.board());
    } else if (st.type === 'bed') {
      // 채석 면: 벼랑을 반듯하게 떠 낸 자리 (서쪽을 본다)
      const col = HOSTS[STONES[st.key].host].color;
      g.add(mesh(new THREE.BoxGeometry(0.9, 2.6, 2.6, 4, 8, 8), stone(col), 1.25, 1.3, 0));
      g.add(mesh(new THREE.BoxGeometry(1.4, 0.6, 2.8), stone(col), 1.6, 2.9, 0));
      for (let k = 0; k < 3; k++) { const b = mesh(new THREE.BoxGeometry(0.5, 0.35, 0.4), stone(col), 0.2 + k * 0.1, 0.175 + (k === 2 ? 0.35 : 0), -1.4 + (k === 2 ? 0.05 : k * 0.55)); b.rotation.y = k * 0.3; g.add(b); }
      g.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.6), ironM(), 0.3, 0.03, 1.2));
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
      const rk = [stone(0xb4aa9c), stone(0xa49a8c), stone(0xc0b4a2)];
      for (const [x, y, z, R0, sx, sy, sz, sd] of [[0, 3.4, -3.2, 2.3, 1.5, 0.85, 1, 1], [-3.0, 1.3, -2.5, 2.0, 1.0, 1.15, 0.95, 2], [3.1, 1.4, -2.6, 2.1, 1.0, 1.1, 0.95, 3], [-5.4, 0.7, -3.0, 1.7, 1.1, 1.0, 1, 4], [5.6, 0.8, -3.1, 1.8, 1.1, 0.95, 1, 5], [-1.6, 4.6, -4.6, 2.2, 1.2, 1.0, 1, 6], [2.2, 4.4, -4.9, 2.4, 1.2, 1.0, 1, 7], [-4.6, 2.9, -5.2, 2.2, 1.1, 1.1, 1, 8], [5.0, 2.8, -5.4, 2.3, 1.1, 1.0, 1, 9], [-1.95, 0.8, -0.9, 0.85, 0.8, 1.4, 1, 10], [1.95, 0.8, -0.9, 0.85, 0.8, 1.4, 1, 11]]) {
        const c = mesh(lumpy(R0, MOBILE ? 4 : 5, 90 + sd, 0.2), rk[sd % 3], x, y, z);
        const p = c.geometry.attributes.position;   // 절리: 잔 턱
        for (let i = 0; i < p.count; i++) { const k = 1 + (noise2(p.getX(i) * 2.2 + sd * 9, p.getY(i) * 3.4 + p.getZ(i) * 1.7, 17) - 0.5) * 0.16; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
        c.geometry.computeVertexNormals();
        c.scale.set(sx, sy, sz); c.rotation.y = r() * 6;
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
      const rail = W('metal', 0x8a8480, 1.5, { metalness: 0.85 });
      for (const sx of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 5.2), rail, sx, 0.05, 0.6));
      for (let z = -1.8; z < 3.2; z += 0.42) g.add(mesh(new THREE.BoxGeometry(0.9, 0.06, 0.15), wood(0x7a6048), 0, 0.015, z));
      const cart = new THREE.Group();
      cart.add(mesh(new THREE.BoxGeometry(0.75, 0.42, 0.55), wood(), 0, 0.38, 0));
      for (const sx of [-0.33, 0.33]) for (const sz of [-0.2, 0.2]) cart.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), ironM(), sx, 0.12, sz).rotateZ(Math.PI / 2));
      for (let i = 0; i < 4; i++) cart.add(mesh(lumpy(0.13, 1, 300 + i, 0.25), stone(0xa89078), (i % 2 - 0.5) * 0.25, 0.62, (Math.floor(i / 2) - 0.5) * 0.2));
      cart.position.set(0, 0, 2.2);
      cart.rotation.y = Math.PI / 2;
      g.add(cart);
    } else if (st.type === 'up') {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.1, 10, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x6a7a90, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      beam.position.y = 5;
      g.add(beam);
      for (const sx of [-0.22, 0.22]) g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 4, 6), U('fabric', 0xa08a60), sx, 2, 0));
      for (let y = 0.25; y < 3.8; y += 0.32) g.add(mesh(new THREE.BoxGeometry(0.5, 0.05, 0.07), wood(), 0, y, 0));
      const pool = glowSprite(0x9ab8e0, 2.4, 0.06);
      pool.position.y = 0.05;
      g.add(pool);
      const c1 = model('crate', 0.8); c1.position.set(1.3, 0, 0.6); c1.rotation.y = 0.6; g.add(c1);
      const b1 = model('barrel', 0.7); b1.position.set(-1.2, 0, 0.8); g.add(b1);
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
      const rail = wood(0x7a5a40);
      for (const x of [-0.2, 0.2]) { const r0 = mesh(new THREE.BoxGeometry(0.05, 2.2, 0.05), rail, x, -0.75, -0.6); r0.rotation.x = -0.12; g.add(r0); }
      for (let k = 0; k < 6; k++) g.add(mesh(new THREE.BoxGeometry(0.42, 0.035, 0.04), rail, 0, 0.25 - k * 0.38, -0.58 + k * 0.045));
      const r = rng(9);
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2;
        const p = mesh(lumpy(0.17 + r() * 0.1, 2, 400 + i, 0.25), stone(0x8a847a));
        p.position.set(Math.cos(a) * 0.86, 0.06, Math.sin(a) * 0.86);
        p.scale.y = 0.6;
        g.add(p);
      }
      const glow = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.78, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a9ad8).multiplyScalar(2.2), transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.03;
      pulses.push(glow);
      g.add(glow);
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
      g.add(lid);
      lids.push({ lid, st });
      const halo = glowSprite(0xffc060, 1.2, 0.3);
      halo.position.y = 0.45;
      g.add(halo);
      g.rotation.y = Math.PI;
      return g;
    }
    if (st.type === 'plot') return g;   // 집터 이름표는 home-scene이 값과 함께 단다
    const label = sign(st.name);
    label.position.y = st.type === 'mine' ? 3.6 : st.type === 'board' ? 2.5 : st.type === 'mason' ? 2.2 : 3.5;
    g.add(label);
    return g;
  }

  // ---- 광산: 갱도 ----
  function buildMine(s) {
    mode = 'mine';
    const g = new THREE.Group();
    const { w, h } = s.map;
    const r = rng(hash(s.visits, s.floor));
    const deep = Math.min(1, s.floor / 20);
    scene.background = new THREE.Color(0x0c0d10);
    scene.environment = envMine;
    scene.fog = new THREE.FogExp2(0x101216, 0.045);
    setEnvScale(0.25);
    hemi.color.set(0x8090b0); hemi.groundColor.set(0x3e3428); hemi.intensity = 0.95;
    sun.intensity = 0; sun.castShadow = false;
    aura.intensity = 16; aura.castShadow = true; aura.visible = true;
    lampLight.intensity = 2.4;
    for (const l of glowLights) l.visible = true;
    bloom.strength = 0.6; bloom.threshold = 0.75; bloom.radius = 0.6;
    grade.uniforms.vignette.value = 0.6; grade.uniforms.sat.value = 0.9;
    renderer.toneMappingExposure = 1.35;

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
    // 바닥: 돌길 질감, 벽 가까이일수록 어둡고 솟는다
    const geo = new THREE.PlaneGeometry(w, h, w * 3, h * 3);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [], splat = new Float32Array(pos.count);
    const tint = new THREE.Color(0xd8c8b8).lerp(new THREE.Color(0xa8acc0), deep), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + w / 2, z = pos.getZ(i) + h / 2;
      const nd = near(x, z);
      pos.setY(i, (noise2(x * 1.3, z * 1.3, 7) - 0.5) * 0.12 + Math.max(0, 0.7 - nd) * 0.35);
      c.copy(tint).multiplyScalar(0.45 + 0.55 * Math.min(1, nd / 1.4));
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
    const floorMat = track(terrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), T.trail, T.rock, 0.45, 1.3), 1);
    g.add(mesh(geo, floorMat, w / 2, 0, h / 2, false));

    // 벽: 통바위. 칸 지도를 따라 솟은 한 덩어리 바위(높이 지도). 가장자리는 거의 곧추선 절벽, 위는 어둡다
    const base = new THREE.Color(0xc8b8a8).lerp(new THREE.Color(0xa0a4b8), deep);
    wallTint.copy(base);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();
    {
      const toFree = (x, z) => {
        let d = 9;
        const cx = Math.floor(x), cz = Math.floor(z);
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
          if (isWall(s.map, cx + dx, cz + dz)) continue;
          const px = Math.max(cx + dx, Math.min(x, cx + dx + 1)), pz = Math.max(cz + dz, Math.min(z, cz + dz + 1));
          d = Math.min(d, Math.hypot(x - px, z - pz));
        }
        return d;
      };
      // 광맥이 드러난 자리: 절벽을 곧고 평평하게 (광맥 면이 묻히지 않게)
      const faces = [];
      for (const n of s.nodes) {
        const d = wallDir(s.map, n);
        if (d) faces.push({ x: Math.floor(n.x) + 0.5 + d[0] * 0.5, z: Math.floor(n.z) + 0.5 + d[1] * 0.5, dx: d[0], dz: d[1] });
      }
      const RES = MOBILE ? 4 : 6, GW = (w + 2) * RES, GH = (h + 2) * RES;
      const wg = new THREE.PlaneGeometry(w + 2, h + 2, GW, GH);
      wg.rotateX(-Math.PI / 2);
      const pos = wg.attributes.position, cols = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + w / 2, z = pos.getZ(i) + h / 2;
        const wall = isWall(s.map, Math.floor(x), Math.floor(z));
        const df = wall ? toFree(x, z) : -near(x, z);
        let nE = (noise2(x * 2.1, z * 2.1, 11) - 0.5) * 0.24 + (noise2(x * 6.5, z * 6.5, 12) - 0.5) * 0.1;
        let flat = 0;
        let into = 0;
        for (const f of faces) {
          // 벽을 따라 잰 거리(along)와 벽 속으로 든 깊이(into)
          const rx = x - f.x, rz = z - f.z, al = Math.abs(rx * f.dz - rz * f.dx), dn = rx * f.dx + rz * f.dz;
          if (dn < -0.6 || dn > 0.8) continue;
          const fl = 1 - al / 0.9;
          if (fl > flat) { flat = fl; into = dn; }
        }
        // 광맥 면 자리는 벽을 조금 파고든 막장: 면 뒤는 곧추선 벽, 앞은 바닥
        const t = Math.max(0, Math.min(1, (df + nE + 0.03) / 0.45));
        const tt0 = t * t * (3 - 2 * t);
        // 막장 가장자리는 둘레 벽으로 부드럽게 벌어진다 (네모난 홈이 아니게)
        const al2 = (1 - flat) * (1 - flat), thr = 0.14 + al2 * 0.4 + nE * 0.4;
        const tt = flat > 0 ? Math.max(tt0 * Math.min(1, al2 * 3), Math.max(0, Math.min(1, (into - thr) / 0.15))) : tt0;
        const H = 2.1 + noise2(x * 0.6, z * 0.6, 13) * 0.9 + (noise2(x * 3, z * 3, 14) - 0.5) * 0.25 * tt;
        pos.setY(i, tt * H - (1 - tt) * 0.05);
        const sh = 0.32 + 0.68 * Math.exp(-Math.max(0, df - 0.45) / 1.4);
        col.copy(base).multiplyScalar(sh * (0.85 + 0.25 * noise2(x * 1.5, z * 1.5, 15)));
        cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b;
      }
      // 바닥과 겹치는 낮은 삼각형은 뺀다
      const idx = wg.index.array, keep = [];
      for (let k = 0; k < idx.length; k += 3) {
        if (Math.max(pos.getY(idx[k]), pos.getY(idx[k + 1]), pos.getY(idx[k + 2])) > 0.03) keep.push(idx[k], idx[k + 1], idx[k + 2]);
      }
      wg.setIndex(keep);
      wg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      wg.computeVertexNormals();
      const walls = mesh(wg, W('rock', 0xffffff, 0.45, { vertexColors: true }, 1.4), w / 2, 0, h / 2);
      walls.castShadow = walls.receiveShadow = true;
      wallMesh = walls;
      wallItems = [];
      g.add(walls);
      // 지도 밖: 끝없이 이어지는 어두운 바위 (화면 가장자리가 검은 허공으로 보이지 않게)
      const skirtMat = W('rock', new THREE.Color(base).multiplyScalar(0.3).getHex(), 0.45, {}, 1.4);
      for (const [x0, z0, x1, z1] of [[-30, -30, w + 30, 0.2], [-30, h - 0.2, w + 30, h + 30], [-30, 0, 0.2, h], [w - 0.2, 0, w + 30, h]]) {
        const sk = mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1).rotateX(-Math.PI / 2), skirtMat, (x0 + x1) / 2, 2.15, (z0 + z1) / 2, false);
        sk.receiveShadow = true;
        g.add(sk);
      }
    }

    // 바닥 자갈
    const pebbles = new THREE.InstancedMesh(lumpy(0.07, 1, 77, 0.3), stone(0xffffff), 160);
    for (let k = 0; k < 160; k++) {
      let x, z;
      do { x = r() * w; z = r() * h; } while (isWall(s.map, Math.floor(x), Math.floor(z)));
      const s2 = 0.5 + r() * 1.4;
      pebbles.setMatrixAt(k, m4.compose(p3.set(x, 0.02, z), q.setFromEuler(e.set(r(), r(), r())), sc.set(s2, s2 * 0.5, s2)));
      pebbles.setColorAt(k, col.copy(base).multiplyScalar(0.5 + r() * 0.3));
    }
    pebbles.receiveShadow = pebbles.castShadow = true;
    g.add(pebbles);

    const taken = (x, z) => s.nodes.some((n) => Math.floor(n.x) === x && Math.floor(n.z) === z) || s.stations.some((st) => Math.abs(st.x - x - 0.5) < 1.2 && Math.abs(st.z - z - 0.5) < 1.2);
    // 버팀목: 좁은 통로를 가로지르는 기둥·들보, 일부에 등불
    const timber = wood(0x8a7060);
    const supports = [];
    for (let z = 1; z < h - 1; z++) for (let x = 1; x < w - 1; x++) {
      if (isWall(s.map, x, z) || taken(x, z)) continue;
      if (isWall(s.map, x - 1, z) && isWall(s.map, x + 1, z) && !isWall(s.map, x, z - 1) && !isWall(s.map, x, z + 1)) supports.push([x, z, 0]);
      else if (isWall(s.map, x, z - 1) && isWall(s.map, x, z + 1) && !isWall(s.map, x - 1, z) && !isWall(s.map, x + 1, z)) supports.push([x, z, 1]);
    }
    const used = [];
    for (const [x, z, dir] of supports.sort(() => r() - 0.5)) {
      if (used.length >= 9 || used.some(([ux, uz]) => Math.abs(ux - x) + Math.abs(uz - z) < 5)) continue;
      used.push([x, z]);
      const sp = new THREE.Group();
      sp.position.set(x + 0.5, 0, z + 0.5);
      sp.rotation.y = dir ? Math.PI / 2 : 0;
      for (const sx of [-0.48, 0.48]) sp.add(mesh(new THREE.BoxGeometry(0.16, 1.9, 0.16), timber, sx, 0.95, 0));
      sp.add(mesh(new THREE.BoxGeometry(1.25, 0.18, 0.2), timber, 0, 1.92, 0));
      if (used.length % 2) {
        const lamp = hangingLantern();
        lamp.position.set(0.25, 1.45, 0.12);
        sp.add(lamp, mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 4), ironM(), 0.25, 1.75, 0.12));
      }
      g.add(sp);
    }
    // 벽 쪽 빈칸 (장식 자리)
    const wallSpots = [];
    for (let z = 1; z < h - 1; z++) for (let x = 1; x < w - 1; x++) {
      if (isWall(s.map, x, z) || taken(x, z) || used.some(([ux, uz]) => ux === x && uz === z)) continue;
      for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (isWall(s.map, x + dx, z + dz)) wallSpots.push({ x, z, dx, dz });
    }
    const takeSpot = () => wallSpots.splice(Math.floor(r() * wallSpots.length), 1)[0];
    // 벽걸이 횃불
    const torchCount = Math.min(8, 3 + Math.floor((w * h) / 200));
    for (let k = 0; k < torchCount && wallSpots.length; k++) {
      const sp = takeSpot();
      const t = new THREE.Group();
      t.position.set(sp.x + 0.5 + sp.dx * 0.42, 1.0, sp.z + 0.5 + sp.dz * 0.42);
      t.rotation.y = Math.atan2(-sp.dx, -sp.dz);
      const stick = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.45, 8), bark(), 0, 0, 0.1);
      stick.rotation.x = 0.5;
      t.add(stick, mesh(new THREE.BoxGeometry(0.08, 0.12, 0.05), ironM(), 0, -0.05, 0.02));
      const f = makeFire(0.75);
      f.position.set(0, 0.2, 0.2);
      t.add(f);
      g.add(t);
    }
    // 빛나는 수정 무리 (5층마다 색이 바뀜)
    const glowCol = [0x3ab8d8, 0x8a5ad8, 0x3ad89a, 0xd84a7a][Math.floor(s.floor / 5) % 4];
    const crystalMat = track(new THREE.MeshStandardMaterial({ color: glowCol, emissive: glowCol, emissiveIntensity: 1.6, roughness: 0.1, transparent: true, opacity: 0.9 }), 1.5);
    for (let k = 0; k < 6 && wallSpots.length; k++) {
      const sp = takeSpot();
      const cg = new THREE.Group();
      for (let j = 0; j < 6; j++) {
        const c3 = mesh(new THREE.CylinderGeometry(0, 0.07, 0.4, 6, 1), crystalMat, (r() - 0.5) * 0.25, 0.12, (r() - 0.5) * 0.25, false);
        c3.scale.set(0.8 + r() * 0.6, 0.8 + r() * 1.5, 0.8 + r() * 0.6);
        c3.rotation.set((r() - 0.5) * 1, 0, (r() - 0.5) * 1);
        cg.add(c3);
      }
      const halo = glowSprite(glowCol, 1.0, 0.25);
      halo.position.y = 0.25;
      cg.add(halo);
      cg.position.set(sp.x + 0.5 + sp.dx * 0.4, 0, sp.z + 0.5 + sp.dz * 0.4);
      g.add(cg);
    }
    // 낡은 짐·바위
    for (let k = 0; k < 7 && wallSpots.length; k++) {
      const sp = takeSpot();
      const roll = r();
      const o = roll < 0.4 ? boulder(Math.floor(r() * 6), 0.15 + r() * 0.12) : roll < 0.65 ? model('crate', 0.8) : roll < 0.85 ? model('barrel', 0.7) : model('bucket', 1);
      o.position.set(sp.x + 0.5 + sp.dx * 0.25, 0, sp.z + 0.5 + sp.dz * 0.25);
      o.rotation.y = r() * 6;
      g.add(o);
    }
    for (const st of s.stations) g.add(makeStation(st));
    return g;
  }

  function rebuild(s) {
    scene.remove(world);
    world.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
    for (const m of nodeMeshes.values()) scene.remove(m);
    nodeMeshes.clear();
    P.length = 0; SP.length = 0;
    for (const e of EM) e.life = 0;
    if (sledG && sledG.userData.rope.parent) sledG.userData.rope.parent.remove(sledG.userData.rope);
    wallMesh = null; sledG = null; wallItems = []; fires = []; pendingFires = []; lids = []; spinners = []; pulses = [];
    signs = []; turning = []; smoke = null;
    home.reset();
    home.root.visible = s.where === 'village';
    world = s.where === 'village' ? buildVillage(s) : buildMine(s);
    scene.add(world);
    settleFires();
    view.target.set(s.player.x, 0, s.player.z);
  }
  // 불러온 모델 도형은 버리지 않는다 (여러 번 다시 씀)
  function keepModelGeometry() { for (const m of Object.values(MD)) m.traverse((o) => { if (o.isMesh) o.geometry.userData.keep = true; }); }

  // ---- 매 프레임 ----
  let time = 0, sparkClock = 0, smithFace = null, digFace = null, digImpactFn = null;
  const tv = new THREE.Vector3();
  function render(s, dt, ui = {}) {
    time += dt;
    if (!ready) { renderer.setClearColor(0x050505); renderer.clear(); return; }
    if (!minerBuilt) {
      keepModelGeometry(); buildMiner();
      digFace = createDigFace({ renderer, T, W, B, glowSprite, GradeShader, MOBILE, getEnv: () => envMine, lumpy, TP: (set, color, scale, o = {}, ns = 1) => triplanar(new THREE.MeshStandardMaterial({ color, roughness: 1, ...o }), T[set], scale, ns) });
      digFace.setOnImpact(digImpactFn);
      digFace.resize(canvas.clientWidth, canvas.clientHeight);
    }
    // 채굴 근접 화면
    if (ui.dig || digFace.active) {
      if (ui.dig && !digFace.active) digFace.start(ui.dig);
      if (ui.dig || digFace.ending > 0) { digFace.setPick(ui.pick || 1); digFace.render(ui.dig, dt); return; }
      digFace.stop();
    }
    // 벼리기 근접 화면 (처음 쓸 때 만든다)
    if (ui.smith || (smithFace && smithFace.active)) {
      if (!smithFace) { smithFace = createSmithFace({ renderer, T, W, glowSprite, GradeShader, MOBILE, getEnv: () => envMine }); smithFace.resize(canvas.clientWidth, canvas.clientHeight); }
      if (ui.smith && !smithFace.active) smithFace.start();
      if (ui.smith || smithFace.ending > 0) { smithFace.render(ui.smith, dt); return; }
      smithFace.stop();
    }
    const key = `${s.where}:${s.floor}:${s.visits}`;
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
      if (f && f.lumps && f.rem !== u.key) { u.key = f.rem; patchAttrs(u.patch.geometry, f); }
      const k = u.size;
      m.scale.set(k + u.wobble * 0.12, k - u.wobble * 0.15, k + u.wobble * 0.12);
      m.rotation.z = Math.sin(time * 50) * u.wobble * 0.06;
    }
    for (const [id, m] of nodeMeshes) if (!live.has(id)) { scene.remove(m); nodeMeshes.delete(id); }

    // 빛: 가까운 불·빛나는 광석에만 실제 빛을 준다
    const d2 = (o) => (o.x - p.x) ** 2 + (o.z - p.z) ** 2;
    const glows = s.nodes.filter((n) => ORES[n.type].glow || n.big).sort((a, b) => d2(a) - d2(b));
    glowLights.forEach((l, i) => {
      const n = glows[i];
      l.intensity = n ? 2.5 + Math.sin(time * 2 + i) * 0.5 : 0;
      if (n) { l.position.set(n.x, 0.8, n.z); l.color.set(ITEMS[ORES[n.type].item].color); }
    });
    const nearF = fires.slice().sort((a, b) => d2(a) - d2(b));
    fireLights.forEach((l, i) => {
      const f = nearF[i];
      if (!f) { l.intensity = 0; return; }
      const fl = 0.82 + Math.sin(time * 13 + f.phase) * 0.09 + Math.sin(time * 7.3 + f.phase * 2) * 0.09;
      l.intensity = 7 * f.power * f.size * fl;
      l.distance = 6 + f.size * 3;
      l.position.set(f.x, f.y + 0.15, f.z);
    });
    for (const f of fires) {
      const k = 0.85 + Math.sin(time * 15 + f.phase) * 0.1 + Math.sin(time * 23 + f.phase) * 0.05;
      f.outer.scale.setScalar(1.1 * f.size * k);
      f.inner.scale.set(0.55 * f.size * k, 0.75 * f.size * (2 - k), 1);
      f.core.scale.set(1, 0.8 + (k - 0.85) * 3, 1);
    }
    for (const { lid, st } of lids) lid.rotation.x += ((st.opened ? -1.7 : 0) - lid.rotation.x) * Math.min(1, dt * 6);
    for (const pl of pulses) pl.material.opacity = 0.4 + Math.sin(time * 2.5) * 0.18;
    sparkClock -= dt;
    if (sparkClock < 0) {
      sparkClock = 0.9 + Math.random() * 1.4;
      for (const g of spinners) { const a = g.userData.sparkAt; if (a && (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 200) sparkle(a.x, a.y, a.z, 0xffa040, 12, 0.7); }
    }

    if (mode === 'village') {
      uWind.value = time;
      uCut.value.set(p.x, p.z, Math.sin(view.yaw), Math.cos(view.yaw));
      const sk = 156 * 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight;   // 이름표는 화면에서 늘 같은 크기
      for (const o of turning) o.rotation.z += dt * o.userData.spin;
      if (smoke) smoke.step(time);
      // 이름표: 가까운 곳만 또렷하게, 멀면 사라진다
      for (const o of signs) { o.getWorldPosition(tv); const d = Math.hypot(tv.x - p.x, tv.z - p.z); o.material.opacity = Math.max(0, Math.min(1, (9.5 - d) / 3)); o.visible = o.material.opacity > 0.02; const k = sk * camera.position.distanceTo(tv); o.scale.set(k, k * 0.208, 1); }
      updateSled(s);
      home.sync(s, dt, camera.position, ui.spot || null);
    }
    // 광부
    miner.position.set(p.x, 0, p.z);
    let df = p.face - miner.rotation.y;
    df = Math.atan2(Math.sin(df), Math.cos(df));
    miner.rotation.y += df * Math.min(1, dt * 14);
    animate(dt, ui.moving, null, ui.act || null);
    pickHead.color.set(PICK_COLORS[(ui.pick || 1) - 1]);
    // 손에 든 연장
    const held = (ui.act && ui.act.tool) || 'pick';
    for (const k of ['pick', 'axe', 'saw', 'adze', 'tamp', 'hammer']) J[k].visible = held === k;
    tv.set(Math.sin(p.face), 0, Math.cos(p.face));
    aura.position.set(p.x + tv.x * 1.1, 3.4, p.z + tv.z * 1.1);

    // 고른 덩이 고리
    const tn = ui.target && s.nodes.find((n) => n.id === ui.target);
    ring.visible = !!tn;
    if (tn) {
      ring.position.set(tn.x, 0.05, tn.z);
      ring.material.color.set(ui.targetOk ? 0xd8b070 : 0xc04a3a).multiplyScalar(1.4);
      ring.scale.setScalar(1 + Math.sin(time * 5) * 0.04);
    }
    marker.visible = !!ui.walkTo;
    if (ui.walkTo) marker.position.set(ui.walkTo.x, 0.04, ui.walkTo.z);

    stepParts(dt, p.x, p.z);
    stepReveals(dt);

    // 카메라
    const F = view.focus, fo = innerWidth < innerHeight ? 1.5 : 0.75;   // 일감이 정보 창 위로 올라오게 조금 앞을 본다
    if (F) view.fyaw = F.yaw;
    view.fk = (view.fk || 0) + ((F ? 1 : 0) - (view.fk || 0)) * Math.min(1, dt * 4);
    view.target.lerp(F ? tv.set(F.x + Math.sin(F.yaw) * fo, 0.75, F.z + Math.cos(F.yaw) * fo) : tv.set(p.x, 0.6, p.z), Math.min(1, dt * (F ? 4 : 7)));
    view.dist += ((F ? (innerWidth < innerHeight ? 6.4 : 4.9) : view.distT) - view.dist) * Math.min(1, dt * (F ? 4 : 10));
    const fk = view.fk, yaw = lerp(view.yaw, Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2 + (view.fyaw || 0), fk), pitch = lerp(view.pitch, 0.72, fk), c = Math.cos(pitch);
    view.shake = Math.max(0, view.shake - dt * 3);
    const sh = view.shake * 0.08;
    camera.position.set(
      view.target.x + Math.sin(yaw) * c * view.dist + (Math.random() - 0.5) * sh,
      view.target.y + Math.sin(pitch) * view.dist + (Math.random() - 0.5) * sh,
      view.target.z + Math.cos(yaw) * c * view.dist,
    );
    camera.lookAt(view.target);
    if (mode === 'village') {
      sun.position.set(p.x - 13, 16, p.z + 9);   // 해는 왼쪽 앞: 집 앞면이 밝다
      sun.target.position.set(p.x, 0, p.z);
    }
    grade.uniforms.time.value = time % 100;
    composer.render(dt);
  }

  // 캐낸 원석이 떠올라 빛난다 (등급 0~3)
  const reveals = [];
  function reveal(x, z, color, grade) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 + grade * 0.2, metalness: 0.6, roughness: 0.25 });
    const gem = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + grade * 0.03, 1), mat);
    gem.scale.set(1.2, 0.85, 1);
    g.add(gem, glowSprite(color, 0.6 + grade * 0.3, 0.22));
    g.position.set(x, 0.4, z);
    scene.add(g);
    reveals.push({ g, gem, t: 0 });
    for (let i = 0; i < 1 + grade; i++) setTimeout(() => sparkle(x, 1.2, z, i % 2 ? 0xfff0c0 : color, 18 + grade * 8, 0.9), 200 + i * 160);
  }
  function stepReveals(dt) {
    for (let i = reveals.length - 1; i >= 0; i--) {
      const r = reveals[i];
      r.t += dt;
      r.g.position.y = 0.4 + Math.min(1, r.t * 1.5) * 1.0 + Math.sin(r.t * 3) * 0.05;
      r.gem.rotation.y += dt * 3;
      const fade = r.t > 1.6 ? Math.max(0, 1 - (r.t - 1.6) * 2) : 1;
      r.g.scale.setScalar(fade * Math.min(1, r.t * 4));
      if (r.t > 2.2) { scene.remove(r.g); r.gem.geometry.dispose(); r.gem.material.dispose(); reveals.splice(i, 1); }
    }
  }

  // 휘두른 결과를 화면에 보인다 (곡괭이가 내려치는 때에 맞춰)
  function onSwing(r) {
    anim.swing = 0;
    if (!r.node) return;
    const m = nodeMeshes.get(r.node.id);
    const color = ORES[r.node.type] ? ITEMS[ORES[r.node.type].item].color : 0xc8c0b0;
    const rockColor = 0x8a7e70;
    setTimeout(() => {
      const { x, z } = r.node;
      if (r.type === 'hit') {
        if (m) m.userData.wobble = 1;
        burst(x, 0.5, z, rockColor, 9, 0.7);
        sparkle(x, 0.55, z, 0xffc070, 10, 0.9);
        if (r.node.type !== 'stone') burst(x, 0.5, z, color, 3, 0.7);
        view.shake = 0.5;
      } else if (r.type === 'break') {
        burst(x, 0.4, z, rockColor, 28, 1);
        burst(x, 0.5, z, color, 16, 1.2);
        sparkle(x, 0.5, z, color, 26, 1.1);
        view.shake = 1.1;
      } else if (r.type === 'weak') {
        if (m) m.userData.wobble = 0.3;
        sparkle(x, 0.6, z, 0xffd080, 10, 0.6);
      }
      if (r.crit) { sparkle(x, 0.7, z, 0xffd040, 34, 1.4); view.shake = 1.5; }
    }, 250);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    if (digFace) digFace.resize(w, h);
    if (smithFace) smithFace.resize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 55 : 38;   // 세로 화면은 더 넓게 본다
    camera.updateProjectionMatrix();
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

  const v3 = new THREE.Vector3();
  function project(x, y, z) {
    v3.set(x, y, z).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (v3.x + 1) / 2 * r.width, y: r.top + (1 - v3.y) / 2 * r.height };
  }

  resize();
  return {
    render, resize, pick, project, onSwing, reveal,
    orbit: (dx, dy) => {
      view.yaw -= dx * 0.008;
      view.pitch = Math.min(1.4, Math.max(0.45, view.pitch + dy * 0.005));
    },
    zoom: (f) => { view.distT = Math.min(22, Math.max(5, view.distT * f)); },
    levelUp: (x, z) => {
      anim.cheer = 0;
      for (let i = 0; i < 3; i++) setTimeout(() => sparkle(x, 0.3, z, [0xffd040, 0xfff0c0, 0xd8a040][i], 30, 1.3), i * 120);
    },
    interact: () => { anim.reach = 0; },
    // 도끼·자귀·달구질: 휘두르기 자세, 맞는 때에 파편
    chop: (pt, color = 0xe8d0a0, n = 8) => {
      anim.swing = 0;
      setTimeout(() => { if (pt) { burst(pt.x, pt.y, pt.z, color, n, 0.55); } view.shake = Math.max(view.shake, 0.35); }, 250);
    },
    // 망치질: 바로 내려치고 불똥 / 불똥만
    strike: (pt, color, n) => { anim.swing = 0.2; sparkle(pt.x, pt.y, pt.z, color, n, 0.8); view.shake = Math.max(view.shake, n > 15 ? 0.45 : 0.2); },
    sparks: (x, y, z, color, n, power) => sparkle(x, y, z, color, n, power),
    // 대장간 일: 카메라가 다가가 일감을 비춘다 (null = 돌아온다)
    focus: (pt) => { view.focus = pt; },
    dust: (x, z, color = 0x8a7a60, n = 6) => burst(x, 0.1, z, color, n, 0.5),
    cutPoint: (t, i) => home.cutPoint(t, i),
    smithHit: (r) => { if (smithFace) smithFace.onHit(r); },
    smithQuench: () => { if (smithFace) smithFace.quench(); },
    smithEnd: () => { if (smithFace) smithFace.finish(); },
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
    get yaw() { return view.yaw; },
    get ready() { return ready; },
    get progress() { return progress; },
  };
}
