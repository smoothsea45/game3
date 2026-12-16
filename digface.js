// 의식주 — 채굴 근접 화면: 갱도 끝 막장에서 광맥을 곡괭이로 깨고 정으로 깎는다 (그리기만, 상태는 읽기만)
// 막장 면은 칸이 없는 하나의 깨진 바위 면이고, 광맥 띠가 비스듬히 가로지른다. 둘레는 갱도 벽·천장·버팀목.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ITEMS, ORES, FACE } from './data.mjs';
import { veinAt, faceBase } from './sim.mjs';
import { rng, hash } from './world.mjs';

const SX = 156, SY = 120;   // 막장 면 그물 (화면용, 상태 점과 무관)
const Wd = FACE.w, Hd = FACE.h, M = 0.55;   // 면 둘레 여유

// 값 잡음 (정적 바위 결)
function noise2(seed) {
  const r = rng(seed), G = 33, v = Array.from({ length: G * G }, () => r());
  const at = (x, y) => v[(((y % G) + G) % G) * G + (((x % G) + G) % G)];
  const sm = (t) => t * t * (3 - 2 * t);
  const one = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x, y) => one(x * 9, y * 9) * 0.55 + one(x * 23 + 7, y * 23 + 3) * 0.3 + one(x * 61 + 11, y * 61 + 5) * 0.15 - 0.5;
}
// 깨진 바위 결: 가까운 점마다 기울기가 다른 판 → 턱·모서리가 진 면 (보로노이 판)
function facetLayer(r, S, A, G) {
  const sites = [];
  for (let gy = -2; gy <= Hd / S + 2; gy++) for (let gx = -2; gx <= Wd / S + 2; gx++) {
    sites.push({ x: (gx + r()) * S, y: (gy + r()) * S, a: (r() - 0.5) * A, sx: (r() - 0.5) * G, sy: (r() - 0.5) * G });
  }
  return (x, y) => {
    let b = null, bd = 1e9;
    for (const s of sites) { const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < bd) { bd = d; b = s; } }
    return b.a + b.sx * (x - b.x) + b.sy * (y - b.y);
  };
}
// 큰 덩이(발파·떼어낸 자국) + 잔 판(쪼개진 결)
function facets(seed) {
  const r = rng(seed), big = facetLayer(r, 0.75, 0.12, 0.32), small = facetLayer(r, 0.3, 0.05, 0.36);
  return (x, y) => big(x, y) + small(x, y);
}

// 막장 면 질감: 삼면 투영 바위 + 광맥 띠·광물 알갱이·금(균열)·깎인 속살을 조각마다 그린다
const VEIN_GLSL = `
  uniform vec4 uV1; uniform vec4 uV2; uniform vec2 uV3; uniform vec3 uBand; uniform vec3 uBand2; uniform vec3 uSpeck; uniform float uMetal; uniform float uGlow;
  varying float vCut; varying float vCrack; varying float vVein;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.1 + 3.3) * 0.2; }
  float edgeDist(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h21(i + g), h21(i + g + 17.3));
      float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return d2 - d1; }
`;

export function createDigFace({ renderer, T, W, glowSprite, GradeShader, MOBILE, getEnv, TP }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040505);
  scene.fog = new THREE.Fog(0x040505, 4.5, 9);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.5, 0.82));
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.vignette.value = 0.8;
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  // 빛: 버팀목에 건 기름등 + 머리 등불(카메라 쪽) + 약한 바깥빛
  const hemi = new THREE.HemisphereLight(0x8a9ab8, 0x2a2018, 0.22);
  const lamp = new THREE.PointLight(0xffa860, 11, 7, 1.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(MOBILE ? 512 : 1024, MOBILE ? 512 : 1024);
  lamp.shadow.bias = -0.002;
  lamp.shadow.camera.near = 0.05;
  const head = new THREE.SpotLight(0xffd8a8, 6, 9, 0.75, 0.6, 1.4);
  head.position.set(0.5, 0.9, 4);
  head.target.position.set(0, 0, 0);
  const rim = new THREE.DirectionalLight(0x9ab0d8, 0.25);
  rim.position.set(3, 4, 1.5);
  scene.add(hemi, lamp, head, head.target, rim);
  const lampGlow = glowSprite(0xffa050, 0.45, 0.6);
  scene.add(lampGlow);

  const root = new THREE.Group();
  scene.add(root);
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();

  let face = null, nodeId = null, oreType = null, rockMesh = null, noiseFn = null, facetFn = null, d0 = null;
  let active = false, ending = 0, time = 0, shake = 0, dirtyAt = -1, tool = 'pick';
  let aim = null;   // { x, y, power, held, shake }
  const X = (x) => x - Wd / 2, Y = (y) => Hd / 2 - y;   // 면 좌표(m) → 장면 좌표
  const floorY = -1.2;

  // ---- 상태 읽기 (겹선형) ----
  const cw = FACE.w / FACE.gw, ch = FACE.h / FACE.gh;
  function bilinear(arr, x, y) {
    const fx = Math.min(FACE.gw - 1, Math.max(0, x / cw - 0.5)), fy = Math.min(FACE.gh - 1, Math.max(0, y / ch - 0.5));
    const xi = Math.min(FACE.gw - 2, Math.floor(fx)), yi = Math.min(FACE.gh - 2, Math.floor(fy)), ax = fx - xi, ay = fy - yi;
    const i = yi * FACE.gw + xi;
    return (arr[i] * (1 - ax) + arr[i + 1] * ax) * (1 - ay) + (arr[i + FACE.gw] * (1 - ax) + arr[i + FACE.gw + 1] * ax) * ay;
  }
  // 겉면(깎기 전) 높이: 큰 굴곡(sim) + 깨진 판 + 가운데가 오목한 막장 + 단단한 광맥은 살짝 도드라짐
  function base(x, y) {
    const u = (x / Wd) * 2 - 1, v = (y / Hd) * 2 - 1;
    return faceBase(face, x, y) + facetFn(x, y) - 0.08 * (1 - Math.min(1, u * u * 0.7 + v * v * 0.7)) + veinAt(face, x, y) * 0.012;
  }
  const surfaceZ = (x, y) => (face ? base(x, y) - bilinear(face.d, x, y) : 0.3);

  // ---- 돌조각·먼지·불똥 ----
  const MAXC = 320;
  const chips = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.02, 0), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), MAXC);
  chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chips.frustumCulled = false;
  chips.castShadow = true;
  for (let i = 0; i < MAXC; i++) chips.setColorAt(i, tmpC.set(0xffffff));
  scene.add(chips);
  const GLOWMAP = glowSprite(0xffffff, 1).material.map;
  const CH = [], dusts = [], sparks = [], nuggets = [];
  function burstChips(x, y, z, color, n, power = 1, size = 1) {
    for (let i = 0; i < n; i++) {
      if (CH.length >= MAXC) CH.shift();
      const a = Math.random() * Math.PI * 2;
      CH.push({ x, y, z, vx: Math.cos(a) * 1.1 * power * Math.random(), vy: (0.2 + Math.random() * 1.2) * power, vz: (0.3 + Math.random() * 1.4) * power, life: 3 + Math.random() * 2, s: (0.4 + Math.random() * 1.5) * size, rx: Math.random() * 6, color });
    }
  }
  function puff(x, y, z, n = 3, size = 0.35) {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWMAP, color: 0x8a8070, transparent: true, opacity: 0.3, depthWrite: false }));
      sp.position.set(x + (Math.random() - 0.5) * 0.1, y + (Math.random() - 0.5) * 0.1, z + 0.05);
      sp.scale.setScalar(size * 0.4);
      scene.add(sp);
      dusts.push({ sp, life: 1.2 + Math.random() * 0.6, max: 1.8, vy: 0.05 + Math.random() * 0.1, vx: (Math.random() - 0.5) * 0.2, size });
    }
  }
  function spark(x, y, z, color, n) {
    for (let i = 0; i < n; i++) {
      const sp = glowSprite(color, 0.05, 1);
      sp.position.set(x, y, z);
      scene.add(sp);
      const a = Math.random() * Math.PI * 2;
      sparks.push({ sp, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2 + 0.6, vz: 0.6 + Math.random(), life: 0.2 + Math.random() * 0.3 });
    }
  }
  function stepFx(dt) {
    for (const p of CH) {
      p.vy -= 6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += dt * 9 * Math.min(1, Math.abs(p.vy));
      if (p.y < floorY + 0.01) { p.y = floorY + 0.01; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; }
      p.life -= dt;
    }
    for (let i = CH.length - 1; i >= 0; i--) if (CH[i].life <= 0) CH.splice(i, 1);
    for (let i = 0; i < MAXC; i++) {
      const p = CH[i];
      if (p) {
        const s = p.s * Math.min(1, p.life);
        tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.setFromEuler(tmpE.set(p.rx, p.rx * 0.7, 0)), tmpS.set(s, s * 0.75, s));
        chips.setColorAt(i, tmpC.set(p.color));
      } else tmpM.makeScale(0, 0, 0);
      chips.setMatrixAt(i, tmpM);
    }
    chips.instanceMatrix.needsUpdate = true;
    chips.instanceColor.needsUpdate = true;
    for (let i = dusts.length - 1; i >= 0; i--) {
      const d = dusts[i];
      d.life -= dt;
      d.sp.position.y += d.vy * dt; d.sp.position.x += d.vx * dt; d.sp.position.z += dt * 0.15;
      d.sp.scale.setScalar(d.size * (0.4 + (1 - d.life / d.max) * 1.2));
      d.sp.material.opacity = 0.3 * Math.max(0, d.life / d.max);
      if (d.life <= 0) { scene.remove(d.sp); d.sp.material.dispose(); dusts.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      p.vy -= 5 * dt;
      p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.position.z += p.vz * dt;
      if (p.life <= 0) { scene.remove(p.sp); p.sp.material.dispose(); sparks.splice(i, 1); }
    }
    // 깎여 나온 원석 덩이: 툭 떨어졌다가 오른쪽 아래(가방)로 날아간다
    for (let i = nuggets.length - 1; i >= 0; i--) {
      const g = nuggets[i], u = g.userData;
      u.t += dt;
      if (u.t < 0.45) { u.v.y -= 5 * dt; g.position.addScaledVector(u.v, dt); }
      else { const e = Math.min(1, (u.t - 0.45) / 0.5); g.position.lerp(tmpV.set(1.4, -1.4, 2.6), e * 0.25); g.scale.setScalar(Math.max(0.01, 1 - e)); }
      g.rotation.x += dt * 5; g.rotation.y += dt * 3;
      if (u.t > 1) { scene.remove(g); nuggets.splice(i, 1); }
    }
  }

  // ---- 연장: 곡괭이, 정과 망치 ----
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8478, metalness: 0.9, roughness: 0.38, normalMap: T.metal.nor, roughnessMap: T.metal.arm });
  const handleMat = W('planks', 0x9a7050, 2.5);
  const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
  // 곡괭이: 손(pickRoot)에서 자루가 +y로, 뾰족한 끝은 -z(바위 쪽). 내려친 순간 끝이 조준점에 닿게 손 위치를 정한다
  const L = 0.8, HIT = 0.55;
  const pickRoot = new THREE.Group(), pickArm = new THREE.Group();
  pickRoot.rotation.set(0, 1.0, 0.15);   // 오른쪽 앞에서 비스듬히 휘두른다
  pickRoot.add(pickArm);
  {
    pickArm.add(mk(new THREE.CylinderGeometry(0.017, 0.022, L + 0.06, 10), handleMat, 0, L / 2, 0));
    pickArm.add(mk(new THREE.BoxGeometry(0.07, 0.09, 0.09), steel, 0, L - 0.02, 0));
    const tip = mk(new THREE.ConeGeometry(0.034, 0.34, 8), steel, 0, L - 0.07, -0.2);
    tip.rotation.x = -Math.PI / 2 - 0.24;
    const back = mk(new THREE.ConeGeometry(0.034, 0.26, 4), steel, 0, L - 0.06, 0.15);
    back.rotation.x = Math.PI / 2 + 0.24;
    back.scale.set(1.5, 1, 0.45);
    pickArm.add(tip, back);
  }
  scene.add(pickRoot);
  pickArm.rotation.x = -HIT;
  pickRoot.updateMatrixWorld(true);
  const TIP_OFF = pickArm.localToWorld(new THREE.Vector3(0, L - 0.11, -0.36));   // 손 → 끝 (내려친 순간)
  let theta = HIT - 0.5;
  const hands = new THREE.Vector3(), handsWant = new THREE.Vector3();
  let handsSnap = true;
  let swing = null;   // { t, at, th0, r, hit }
  // 정과 망치: 정 끝(원점)을 바위에 대고, 자루 쪽은 카메라 쪽(+z) 오른쪽 아래로 기운다. 망치는 정 머리를 때린다
  const chisel = new THREE.Group(), chiselTilt = new THREE.Group();
  chisel.add(chiselTilt);
  chiselTilt.rotation.set(-0.35, 0.4, 0);
  {
    const rod = mk(new THREE.CylinderGeometry(0.012, 0.013, 0.24, 8), steel, 0, 0, 0.14);
    rod.rotation.x = Math.PI / 2;
    const tip = mk(new THREE.ConeGeometry(0.012, 0.03, 8), steel, 0, 0, 0.012);
    tip.rotation.x = -Math.PI / 2;
    const cap = mk(new THREE.CylinderGeometry(0.016, 0.013, 0.02, 8), steel, 0, 0, 0.265);
    cap.rotation.x = Math.PI / 2;
    chiselTilt.add(rod, tip, cap);
  }
  const hamPivot = new THREE.Group();
  hamPivot.position.set(0.24, -0.02, 0.3);
  chiselTilt.add(hamPivot);
  {
    const handle = mk(new THREE.CylinderGeometry(0.011, 0.014, 0.26, 8), handleMat, -0.12, 0, 0);
    handle.rotation.z = Math.PI / 2;
    const headM = mk(new THREE.BoxGeometry(0.045, 0.045, 0.1), steel, -0.24, 0, -0.005);
    hamPivot.add(handle, headM);
  }
  chisel.visible = false;
  scene.add(chisel);
  let tap = null;   // { t, r, hit }
  let phi = 0.9;    // 망치를 든 각도
  const chiselAt = new THREE.Vector3();

  // ---- 조준 고리 ----
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.7, depthWrite: false, depthTest: false, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 48), ringMat);
  ring.renderOrder = 6;
  const dotM = new THREE.Mesh(new THREE.CircleGeometry(0.01, 16), ringMat);
  dotM.renderOrder = 6;
  scene.add(ring, dotM);

  // ---- 막장 면 재질 ----
  let rockMatC = null;
  function rockMat() {
    if (rockMatC) return rockMatC;
    const m = TP('rock', 0xffffff, 0.48, { vertexColors: true }, 1.4);
    m.userData.vein = {
      uV1: { value: new THREE.Vector4() }, uV2: { value: new THREE.Vector4() }, uV3: { value: new THREE.Vector2() },
      uBand: { value: new THREE.Color() }, uBand2: { value: new THREE.Color() }, uSpeck: { value: new THREE.Color() }, uMetal: { value: 1 }, uGlow: { value: 0 },
    };
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      prev(sh);
      Object.assign(sh.uniforms, m.userData.vein);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aCut; attribute float aCrack; attribute float aVein; varying float vCut; varying float vCrack; varying float vVein;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut; vCrack = aCrack; vVein = aVein;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + VEIN_GLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 fp = vec2(vTpPos.x + ${(Wd / 2).toFixed(3)}, ${(Hd / 2).toFixed(3)} - vTpPos.y);
          float texL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          // 모암: 붉은 사암빛을 눌러 회갈색 굳은 바위로
          diffuseColor.rgb = mix(vec3(texL) * vec3(1.02, 0.98, 0.92), diffuseColor.rgb, 0.4);
          // 깎인 자리: 풍화된 겉을 벗긴 회색 속살 (하얗게 뜨지 않게)
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(texL) * vec3(1.0, 0.99, 0.97), vCut * 0.55);
          // 광맥 띠 (가장자리는 잡음으로 들쭉날쭉)
          float cy = uV1.x + uV1.y * (fp.x - ${(Wd / 2).toFixed(3)}) + uV1.z * sin(uV1.w * fp.x + uV2.x);
          float hw = uV2.y * (1.0 + uV2.z * sin(uV2.w * fp.x + uV3.x));
          float dd = abs(fp.y - cy) + (fbm(fp * 16.0) - 0.5) * hw * 0.5;
          float vm = clamp((hw - dd) / (hw * 0.25), 0.0, 1.0) * vVein;
          // 맥석(석영·방해석): 탁한 회백색, 결 따라 줄무늬
          float lay = vn(vec2(fp.x * 3.0, (fp.y - cy) / hw * 2.2) + 11.0);
          vec3 gangue = vec3(0.29, 0.28, 0.265) * (0.55 + 0.9 * texL) * (0.85 + 0.25 * lay);
          // 광물 얼룩: 덩어리로 박힌 광석(어두운 황화물) + 겉에 핀 산화 얼룩 — 채도를 눌러 실제 돌빛으로
          float n1 = fbm(fp * 6.0 + 3.0), n2 = fbm(fp * 11.0 + 21.0);
          vec3 b1 = mix(vec3(dot(uBand, vec3(0.3, 0.59, 0.11))), uBand, 0.6);
          vec3 b2 = mix(vec3(dot(uBand2, vec3(0.3, 0.59, 0.11))), uBand2, 0.55) * 0.7;
          vec3 band = mix(gangue, b2 * (0.4 + 0.6 * texL), smoothstep(0.45, 0.62, n2) * 0.85);
          band = mix(band, b1 * (0.45 + 0.6 * texL), smoothstep(0.5, 0.7, n1) * 0.8);
          band = mix(band, vec3(0.36, 0.35, 0.33) * (0.7 + 0.6 * texL), (1.0 - smoothstep(0.0, 0.3, vm)) * step(0.01, vm) * 0.55);   // 가장자리 석영 띠
          float sp = step(0.8, vn(fp * 95.0)) * smoothstep(0.42, 0.62, n2 + 0.08) * step(0.4, vm);
          vec3 vc = mix(band, uSpeck * (0.42 + 0.35 * texL), sp);
          diffuseColor.rgb = mix(diffuseColor.rgb, vc, vm * 0.92);
          // 금: 곡괭이로 친 자리에 갈라진 선
          float cr = (1.0 - smoothstep(0.0, 0.045, edgeDist(fp * 7.0 + 5.0))) * smoothstep(0.08, 0.55, vCrack);
          cr = max(cr, (1.0 - smoothstep(0.0, 0.035, edgeDist(fp * 15.0))) * smoothstep(0.45, 1.0, vCrack) * 0.7);
          diffuseColor.rgb *= 1.0 - cr * 0.75;
          float specM = sp * vm;`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          metalnessFactor = mix(metalnessFactor, 0.9 * uMetal, specM);
          roughnessFactor = mix(roughnessFactor, 0.35, max(specM, vm * 0.25));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += uSpeck * specM * uGlow * 0.6 + uBand * vm * uGlow * 0.03;`);
    };
    m.customProgramCacheKey = () => 'tpvein';
    return (rockMatC = m);
  }

  // ---- 한 막장 짓기 ----
  function build(view) {
    face = view.face; nodeId = view.id; oreType = view.type;
    while (root.children.length) {
      const c = root.children.pop();
      c.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
    }
    d0 = face.d.slice();
    noiseFn = noise2(hash(nodeId, 377));
    facetFn = facets(hash(nodeId, 515));
    const r = rng(hash(nodeId, 913));
    const o = ORES[oreType], item = ITEMS[o.item];
    // 갱도: 둥근 아치 단면을 카메라 쪽으로 늘이고 울퉁불퉁하게 (막장 둘레를 감싼다)
    {
      const NA = 56, NZ = 36, Z0 = -0.3, Z1 = 8, A = 1.52, Bv = 1.22, CY = 0.0;
      const pos = [], idx = [];
      const wn = noise2(hash(nodeId, 61)), wf = facets(hash(nodeId, 62));
      for (let k = 0; k <= NZ; k++) {
        const z = Z0 + ((Z1 - Z0) * k) / NZ;
        for (let j = 0; j <= NA; j++) {
          const t = (j / NA) * Math.PI * 2;
          const c = Math.cos(t), s = Math.sin(t);
          let x = A * Math.sign(c) * Math.abs(c) ** 0.55, y = CY + (s < 0 ? -1.3 * Math.abs(s) ** 0.3 : Bv * Math.abs(s) ** 0.75);
          const along = j / NA * 9;
          const bump = 1 + (wn(along * 0.4, z * 0.25) * 0.16 + wf(along * 0.35, z * 0.35) * 0.9) * (s < -0.6 ? 0.15 : 1);
          x *= bump; if (s > -0.6) y = CY + (y - CY) * bump;
          pos.push(x, y, z);
        }
      }
      for (let k = 0; k < NZ; k++) for (let j = 0; j < NA; j++) {
        const a = k * (NA + 1) + j, b = a + NA + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const tunnel = new THREE.Mesh(g, W('rock', 0x9a8a7a, 0.7, { side: THREE.DoubleSide }, 1.5));
      tunnel.receiveShadow = true;
      root.add(tunnel);
    }
    // 바닥: 자갈 깔린 흙
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 9), W('trail', 0x9a8a7a, 1.3, {}, 1.3));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, floorY, 4);
    floor.receiveShadow = true;
    root.add(floor);
    // 막장 아래 쌓인 부스러기
    const rubMat = W('rock', 0x8a7a6a, 1.2, {}, 1.5);
    for (let k = 0; k < 22; k++) {
      const rad = 0.04 + r() * 0.12;
      const g = new THREE.DodecahedronGeometry(rad, 1);
      const m = new THREE.Mesh(g, rubMat);
      m.position.set((r() - 0.5) * 2.6, floorY + rad * 0.5, 0.35 + r() * 0.7);
      m.rotation.set(r() * 3, r() * 3, r() * 3);
      m.scale.set(1, 0.7, 1);
      m.castShadow = m.receiveShadow = true;
      root.add(m);
    }
    // 버팀목: 기둥 둘과 위 들보 (통나무)
    const logMat = W('bark', 0x8a7058, 1.4, {}, 1.2);
    for (const zz of [1.7, 3.6]) {
      for (const sx of [-1, 1]) {
        const post = mk(new THREE.CylinderGeometry(0.075, 0.085, 2.35, 10), logMat, sx * 1.36, floorY + 1.15, zz);
        post.rotation.z = sx * -0.05;
        post.receiveShadow = true;
        root.add(post);
      }
      const cap = mk(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 10), logMat, 0, floorY + 2.3, zz);
      cap.rotation.z = Math.PI / 2;
      cap.receiveShadow = true;
      root.add(cap);
    }
    // 기름등: 들보에 매단다
    const lampBody = mk(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8), new THREE.MeshStandardMaterial({ color: 0x2a2018, metalness: 0.6, roughness: 0.5 }), -0.85, 0.85, 1.7);
    const lampWire = mk(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 4), steel, -0.85, 1.0, 1.7);
    root.add(lampBody, lampWire);
    // 막장 면
    const geo = new THREE.PlaneGeometry(Wd + M * 2, Hd + M * 2, SX, SY);
    const N = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    for (const k of ['aCut', 'aCrack', 'aVein']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N), 1));
    geo.userData.base = new Float32Array(N);
    geo.userData.edge = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const ix = i % (SX + 1), iy = (i / (SX + 1)) | 0;
      const x = (ix / SX) * (Wd + M * 2) - M, y = (iy / SY) * (Hd + M * 2) - M;
      // 면 바깥 둘레는 앞으로 휘어 갱도 벽에 묻힌다 (네모난 판처럼 보이지 않게)
      const ex = Math.max(0, -x, x - Wd), ey = Math.max(0, -y, y - Hd), e = Math.hypot(ex, ey);
      geo.userData.edge[i] = e;
      geo.userData.base[i] = base(x, y) + noiseFn(x, y) * 0.025 + e * e * 3.2 + e * 0.5;
    }
    rockMesh = new THREE.Mesh(geo, rockMat());
    rockMesh.castShadow = rockMesh.receiveShadow = true;
    root.add(rockMesh);
    // 광맥 모양·색을 셰이더에 넘긴다
    const u = rockMatC.userData.vein, v = face.vein;
    u.uV1.value.set(v.y0, v.slope, v.amp, v.freq);
    u.uV2.value.set(v.ph, v.hw, v.wa, v.wf);
    u.uV3.value.set(v.wp, 0);
    u.uBand.value.set(o.band); u.uBand2.value.set(o.band2); u.uSpeck.value.set(o.speck);
    u.uMetal.value = o.metal ? 1 : 0; u.uGlow.value = o.glow ? 1 : 0;
    // 원석 알갱이 재질 (깎여 나오는 덩이)
    nugMat = new THREE.MeshStandardMaterial({ color: o.glow ? o.speck : o.band, emissive: o.glow ? o.speck : 0x000000, emissiveIntensity: o.glow ? 0.6 : 0, metalness: o.metal ? 0.5 : 0.1, roughness: 0.45, normalMap: T.rock.nor });
    nugSpeck = new THREE.MeshStandardMaterial({ color: o.speck, metalness: o.metal ? 0.95 : 0.1, roughness: 0.25, emissive: o.glow ? o.speck : 0x000000, emissiveIntensity: o.glow ? 0.9 : 0 });
    void item;
    reshape();
  }
  let nugMat = null, nugSpeck = null;

  // 판 깊이·금에 맞춰 면 모양과 색을 다시 만든다
  const cWeather = new THREE.Color(0x9c9284), cFresh = new THREE.Color(0xb2aca4);
  function reshape() {
    const g = rockMesh.geometry, pos = g.attributes.position, col = g.attributes.color;
    const aCut = g.attributes.aCut, aCrack = g.attributes.aCrack, aVein = g.attributes.aVein, b0 = g.userData.base;
    const hw = Wd / 2 + M, hh = Hd / 2 + M;
    for (let i = 0; i < pos.count; i++) {
      const ix = i % (SX + 1), iy = (i / (SX + 1)) | 0;
      const x = (ix / SX) * (Wd + M * 2) - M, y = (iy / SY) * (Hd + M * 2) - M;
      const d = bilinear(face.d, x, y), c = bilinear(face.c, x, y);
      const fresh = Math.max(0, d - bilinear(d0, x, y)) + d;   // 이번에 판 곳 + 원래 판 곳
      pos.setXYZ(i, -hw + (ix / SX) * hw * 2, hh - (iy / SY) * hh * 2, b0[i] - d);
      aCut.setX(i, Math.min(1, fresh / 0.015));
      aCrack.setX(i, c);
      aVein.setX(i, d < face.vd - 0.005 ? 1 : Math.max(0, 1 - (d - face.vd + 0.005) / 0.01));
      // 깊이 판 곳은 그늘
      tmpC.copy(cWeather).lerp(cFresh, Math.min(1, d / 0.015)).multiplyScalar((1 - Math.min(0.55, d * 4.2)) * Math.max(0.3, 1 - g.userData.edge[i] * 1.7));
      col.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
    }
    for (const a of [pos, col, aCut, aCrack, aVein]) a.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }

  // ---- 화면 맞추기 ----
  let aspect = 1;
  function fit() {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.userData.dist = Math.max((Hd / 2 + 0.35) / t, (Wd / 2 + (aspect < 1 ? 0.02 : 0.25)) / (t * aspect));
  }

  function render(view, dt) {
    time += dt;
    if (view && view.face !== face) build(view);
    if (!face) return;
    if (dirtyAt >= 0 && time >= dirtyAt) { dirtyAt = -1; reshape(); }
    stepFx(dt);
    if (ending > 0) ending -= dt;

    // 조준 고리: 곡괭이는 힘만큼 넓게, 정은 좁게
    const showAim = aim && !ending;
    ring.visible = dotM.visible = !!showAim;
    if (showAim) {
      const z = surfaceZ(aim.x, aim.y) + 0.015;
      ring.position.set(X(aim.x), Y(aim.y), z);
      ring.scale.setScalar(tool === 'pick' ? 0.07 + 0.08 * aim.power : 0.07);
      dotM.position.set(X(aim.x), Y(aim.y), z + 0.001);
      ringMat.color.set(tool === 'chisel' ? (aim.held ? 0xa0e0ff : 0xd0e8ff) : aim.held ? 0xffb060 : 0xffe8c0);
      ringMat.opacity = aim.held ? 0.85 : 0.5;
    }
    const tgt = tmpS.set(X(aim ? aim.x : Wd / 2), Y(aim ? aim.y : Hd / 2 + 0.3), aim ? surfaceZ(aim.x, aim.y) : 0.3);

    // 곡괭이: 늘 손에 든다. 누르는 동안 치켜들고, 놓으면 내려친다. 정을 쓸 때는 아래로 내린다
    const usePick = tool === 'pick' || swing;
    const held = aim && aim.held && tool === 'pick';
    if (swing) {
      swing.t += dt;
      const u = swing.t, T1 = 0.11;
      if (u < T1) theta = swing.th0 + (HIT - swing.th0) * (u / T1) ** 2;
      else {
        if (!swing.hit) { swing.hit = true; impact(swing.r, swing.at); }
        theta = HIT - 0.22 * Math.sin(Math.min(1, (u - T1) / 0.3) * Math.PI * 0.5);
      }
      hands.copy(swing.at).sub(TIP_OFF);
      if (u > 0.42) swing = null;
    } else {
      const want = held ? HIT - 0.75 - aim.power * 1.0 : HIT - 0.5;
      theta += (want - theta) * Math.min(1, dt * 9);
      handsWant.copy(tgt).sub(TIP_OFF).add(!usePick ? tmpV.set(0.4, -1.1, 0.5) : held ? tmpV.set(0, -0.02, 0.05) : tmpV.set(0.08, -0.12, 0.2));
      if (handsSnap) { hands.copy(handsWant); handsSnap = false; }
      hands.lerp(handsWant, Math.min(1, dt * 10));
    }
    const tr = held && !swing ? aim.shake || 0 : 0;
    pickRoot.position.copy(hands).add(tmpV.set(tr * (Math.random() - 0.5), tr * (Math.random() - 0.5), 0));
    pickArm.rotation.x = -theta;
    pickRoot.visible = !ending;

    // 정과 망치: 정 끝을 조준점에 대고, 망치로 머리를 친다
    chisel.visible = tool === 'chisel' && !ending && !swing;
    if (tap) {
      tap.t += dt;
      const u = tap.t, T1 = 0.08;
      if (u < T1) phi = tap.phi0 * (1 - (u / T1) ** 2);
      else {
        if (!tap.hit) { tap.hit = true; impact(tap.r, tap.at); }
        phi = Math.min(0.5, (u - T1) * 3);
      }
      chiselAt.copy(tap.at);
      if (u > 0.3) tap = null;
    } else {
      phi += ((aim && aim.held ? 0.55 : 0.85) - phi) * Math.min(1, dt * 8);
      chiselAt.lerp(tmpV.copy(tgt).add(tmpS.set(0, 0, aim && aim.held ? 0.004 : 0.05)), Math.min(1, dt * 14));
    }
    chisel.position.copy(chiselAt);
    hamPivot.rotation.y = phi;

    // 등불 흔들림
    lamp.position.set(-0.85, 0.72, 1.7);
    lamp.intensity = 11 * (0.86 + Math.sin(time * 11) * 0.06 + Math.sin(time * 6.3) * 0.06);
    lampGlow.position.copy(lamp.position);
    const dist = camera.userData.dist || 5;
    shake = Math.max(0, shake - dt * 3);
    const sh = shake * 0.03;
    camera.position.set(Math.sin(time * 0.4) * 0.03 + (Math.random() - 0.5) * sh, 0.1 + Math.sin(time * 0.3) * 0.02 + (Math.random() - 0.5) * sh, 0.3 + dist);
    camera.lookAt(0, -0.02, 0.2);
    head.position.set(camera.position.x + 0.55, camera.position.y + 0.75, camera.position.z - 0.3);
    head.target.position.set(aim ? X(aim.x) : 0, aim ? Y(aim.y) : 0, 0.2);
    scene.environment = getEnv();
    composer.render(dt);
  }

  // 연장이 바위에 닿는 순간: 면을 다시 깎고, 조각·먼지·불똥
  function impact(r, p) {
    const o = ORES[oreType];
    dirtyAt = time;
    if (r.tool === 'pick') {
      const n = Math.min(50, Math.round(5 + r.removed * 9));
      burstChips(p.x, p.y, p.z, 0x8a8478, n, 0.5 + r.power * 0.7, 1.2);
      if (r.veinHit) burstChips(p.x, p.y, p.z, o.band, Math.round(n / 3), 0.6, 1);
      puff(p.x, p.y, p.z, 1 + Math.round(r.power * 3), 0.25 + r.power * 0.4);
      spark(p.x, p.y, p.z, 0xffc070, o.hard > 1.5 ? 5 : 2);
      shake = Math.max(shake, 0.15 + r.power * 0.6);
    } else {
      burstChips(p.x, p.y, p.z, r.veinHit ? o.band : 0x8a8478, Math.min(14, 2 + Math.round(r.removed * 12)), 0.4, 0.7);
      spark(p.x, p.y, p.z, 0xffe0b0, 2);
      if (r.removed > 0.05) puff(p.x, p.y, p.z, 1, 0.15);
      shake = Math.max(shake, 0.08);
      for (let k = 0; k < (r.ore || 0); k++) dropNugget(p);
    }
  }
  function dropNugget(p) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035, 1), nugMat);
    body.scale.set(1.2, 0.85, 1);
    g.add(body);
    for (let k = 0; k < 5; k++) {
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.009 + Math.random() * 0.006, 0), nugSpeck);
      s.position.set((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.045, (Math.random() - 0.5) * 0.05);
      g.add(s);
    }
    g.position.copy(p).add(tmpV.set(0, 0, 0.04));
    g.userData = { t: 0, v: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.9, 1.1) };
    scene.add(g);
    nuggets.push(g);
    spark(p.x, p.y, p.z + 0.03, ORES[oreType].speck, 8);
  }

  // sim 결과를 보인다
  function onHit(r) {
    if (!face || !r || r.type !== 'hit') return;
    const at = new THREE.Vector3(X(r.x), Y(r.y), surfaceZ(r.x, r.y));
    if (r.tool === 'pick') swing = { t: 0, at, th0: Math.min(theta, HIT - 0.6), r, hit: false };
    else tap = { t: 0, at, phi0: Math.max(phi, 0.6), r, hit: false };
    dirtyAt = time + 1;   // 닿는 순간(impact)에 다시 깎는다
    if (r.done) ending = 2.4;
  }

  // 화면 점 → 면 좌표(m)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.2);
  function faceAt(clientX, clientY, rect) {
    if (!face || ending > 0) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = rockMesh ? ray.intersectObject(rockMesh) : [];
    const pt = hits.length ? hits[0].point : ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!pt) return null;
    const x = pt.x + Wd / 2, y = Hd / 2 - pt.y;
    if (x < 0.02 || y < 0.02 || x > Wd - 0.02 || y > Hd - 0.02) return null;
    return { x, y };
  }

  return {
    render,
    onHit,
    resize(w, h) {
      composer.setSize(w, h);
      camera.fov = w < h ? 52 : 40;
      // 아래 띠에 가리지 않게 화면을 위로 올린다
      const inset = Math.round(Math.min(h * 0.14, w < h ? 130 : 90));
      camera.setViewOffset(w, h + inset * 2, 0, inset * 2, w, h);
      aspect = w / (h + inset * 2);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      fit();
    },
    start(view) { active = true; ending = 0; swing = tap = null; theta = HIT - 0.5; handsSnap = true; aim = null; face = null; build(view); fit(); shake = 0.2; },
    stop() { active = false; ending = 0; aim = null; },
    faceAt,
    setAim(a) { aim = a; },
    setTool(t) { tool = t; },
    get active() { return active; },
    get ending() { return ending; },
  };
}
