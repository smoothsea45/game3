// 의식주 — 대장간 가까이 보기: 화덕 숯불·모루·물통을 눈앞에서 보며 벼린다 (그리기만, 상태 s.work는 읽기만). 붓기와 보석 갈기, 다 만든 것을 들여다보는 자리는 craftkit.js가 같은 장면에 붙는다
// 막대 대신 쇠 빛깔을 본다. 마디마다 열이 빛깔로, 남은 두께가 모양으로 보이고, 두드릴수록 만들 물건 꼴이 된다. 손·팔은 그리지 않는다
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { heatColor, RECIPES } from './data.mjs';
import { warmOf } from './sim.mjs';
import { brokenGeo } from './orekit.js';
import { hasWare } from './wares.js';
import { createCraft } from './craftkit.js';
import { paintOutput } from './toonlook.js';
import { NOISE, steelMat, makeAnvil, makeStump, makeForgeHammer, makeTongs, makeHearth, makeClutter, coalMat, emberBed } from './forgekit.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), bump = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));
const LEN = 0.56, NX = 88, NR = 10;
// 다 벼린 꼴: t(0~1) → w 반너비, h 반두께, z 가운데 휨
const pickEnd = (t) => ({ w: 0.007 + 0.019 * Math.pow(1 - Math.abs(2 * t - 1), 0.6), h: 0.006 + 0.014 * (1 - Math.abs(2 * t - 1)), z: 0.075 * (2 * t - 1) ** 2 });
const SHAPE = {
  cpick: pickEnd, ipick: pickEnd, gpick: pickEnd,
  iaxe: (t) => ({ w: 0.026 + 0.062 * clamp((t - 0.35) / 0.65) ** 1.4, h: lerp(0.024, 0.004, clamp((t - 0.25) / 0.75)), z: 0.02 * t }),
  nails: (t) => ({ w: t < 0.06 ? 0.02 : 0.0085 * (1.08 - t) + 0.001, h: t < 0.06 ? 0.014 : 0.0085 * (1.08 - t) + 0.001, z: 0 }),
  hoe: (t) => ({ w: t < 0.42 ? 0.009 : 0.009 + 0.066 * Math.sin(clamp((t - 0.42) / 0.62) * Math.PI) ** 0.8, h: t < 0.42 ? 0.009 : 0.0045, z: 0.03 * t * t }),
  sickle: (t) => ({ w: t < 0.16 ? 0.008 : 0.021 * (1 - ((t - 0.16) / 0.84) ** 2.2) + 0.002, h: t < 0.16 ? 0.008 : 0.004, z: 0.13 * (1 - (2 * clamp((t - 0.1) / 0.9) - 1) ** 2) - 0.05 * clamp(t * 6) }),
  bowl: (t) => ({ w: 0.012 + 0.15 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), h: 0.005, z: 0 }),
  // 칼: 왼쪽은 자루에 박힐 슴베, 오른쪽은 등이 곧고 끝이 올라간 날
  knife: (t) => ({ w: t < 0.36 ? 0.0095 : 0.0095 + 0.0165 * clamp((t - 0.36) / 0.05) - 0.0245 * clamp((t - 0.70) / 0.30) ** 2.1, h: t < 0.36 ? 0.0085 : lerp(0.0070, 0.0032, (t - 0.36) / 0.64), z: -0.020 * clamp((t - 0.64) / 0.36) ** 1.9 }),
  shoe: (t) => ({ w: 0.0205 - 0.0060 * Math.abs(2 * t - 1) ** 1.3, h: 0.0076, z: 0 }),
  // 수저: 여섯모 자루 끝에 우묵이
  spoon: (t) => ({ w: 0.0078 + 0.0600 * Math.sin(clamp((t - 0.70) / 0.30) ** 0.72 * Math.PI) ** 0.75, h: t < 0.70 ? 0.0078 : 0.0052, z: 0, d: 0.026 * Math.sin(clamp((t - 0.72) / 0.28) * Math.PI) ** 1.4 }),
  sring: (t) => ({ w: 0.0062 + 0.0050 * bump(t, 0.5, 0.07), h: 0.0115 + 0.0090 * bump(t, 0.5, 0.07), z: 0 }),
};
SHAPE.gring = SHAPE.sring;
// 휘는 것: 다 폈을 때 돌아간 각과, 자리마다 휘는 몫(편자는 앞굽이 둥글고 뒤로 갈수록 곧다)
const BEND = { shoe: [4.95, (t) => 0.62 + 0.76 * Math.sin(t * Math.PI) ** 2], sring: [5.95, () => 1], gring: [5.95, () => 1] };
// 작은 일감은 작은 연장으로 가까이서 본다: 길이 0.56m에 곱하는 크기, 처음 두께의 반(두께·너비)
const SIZE = { nails: [0.30, 0.013, 0.014], knife: [0.42, 0.018, 0.022], shoe: [0.59, 0.015, 0.022], spoon: [0.27, 0.016, 0.018], sring: [0.15, 0.0125, 0.0125], gring: [0.15, 0.0125, 0.0125] };
// 달구지 않았을 때의 쇠붙이 빛깔: 쇠는 검은 쇠껍질, 구리는 붉은 갈색, 은과 금은 제 빛. 뒤는 금속 느낌·거칠기·얼룩
const SKIN = { iron: [0x35302e, 0.5, 0.6, 1], copper: [0x8a4a30, 0.62, 0.5, 0.7], silver: [0xaeaeaa, 0.72, 0.42, 0.25], gold: [0xc8903a, 0.76, 0.40, 0.2], tin: [0xa0a4a2, 0.7, 0.4, 0.3] };
const SHOW = 2.0;      // 다 만든 것을 들여다보는 초

export function createSmithFace({ renderer, T, W, glowSprite, GradeShader, MOBILE, getEnv, flame }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1410); scene.fog = new THREE.Fog(0x1a1410, 3.4, 8);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.03, 20);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.38, 0.5, 0.9));
  const grade = new ShaderPass(GradeShader); grade.uniforms.vignette.value = 0.7; composer.addPass(grade); const outP = new OutputPass(), tone = { ex: 1.0 }; paintOutput(outP); composer.addPass(outP);

  const add = (geo, mat, x = 0, y = 0, z = 0, p = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  scene.add(new THREE.HemisphereLight(0xe8e6e0, 0x5a4632, 0.85));
  const back = new THREE.DirectionalLight(0xb4c8e0, 1.1); back.position.set(1.5, 1.2, -1.9); scene.add(back, back.target);      // 트인 앞마당 쪽에서 드는 서늘한 빛
  const key = new THREE.DirectionalLight(0xfff0d8, 2.5); key.position.set(-1.6, 2.6, 1.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.004;
  Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 0.5, far: 6 }); scene.add(key, key.target);
  const fireL = new THREE.PointLight(0xff8030, 0, 3.2, 1.6), ironL = new THREE.PointLight(0xffa040, 0, 1.3, 0.9); scene.add(fireL, ironL);

  // 자리: 화덕(왼쪽) · 모루(가운데) · 물통(오른쪽). y = 0이 일하는 높이
  const HX = -1.5, TX = 1.15;
  add(new THREE.PlaneGeometry(14, 9).rotateX(-Math.PI / 2), W('cobble', 0x8c8074, 0.95), 1.5, -0.62, 0).castShadow = false;
  add(new THREE.PlaneGeometry(14, 3.4), W('stonewall', 0x9a8c7c, 0.62), 1.5, 0.9, -1.5).castShadow = false;
  const steel = steelMat({ color: 0x5a5651, rough: 0.55, rust: 0.4 });
  const anvilG = new THREE.Group(); anvilG.add(makeAnvil(), makeStump(W('bark', 0x9a8068, 1.0))); scene.add(anvilG);
  const hearth = makeHearth(W('rock', 0xa8998a, 1.5), std(0x120d0a)); hearth.position.x = HX; scene.add(hearth);
  const NC = MOBILE ? 260 : 380, coalGeo = brokenGeo(5, { detail: MOBILE ? 1 : 2, cuts: 11, rough: 0.12, min: 0.5 }), coalM = coalMat(), coals = new THREE.InstancedMesh(coalGeo, coalM, NC), cAt = [];
  const bed = emberBed(0.80, 0.52); bed.position.set(HX, -0.092, 0); scene.add(bed); scene.add(makeClutter({ T, W, coalGeo, cM: coalM }));
  const flames = flame ? Array.from({ length: 7 }, (_, i) => { const f = flame(); f.position.set(HX + [-0.25, -0.14, -0.03, 0.08, 0.20, 0.29, -0.31][i], -0.062, [-0.13, -0.17, -0.15, -0.18, -0.14, -0.10, -0.04][i]); f.renderOrder = 5; scene.add(f); return f; }) : [];
  { const o = new THREE.Object3D(), rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < NC; i++) { const x = (rnd(i, 1) - 0.5) * 0.78, z = (rnd(i, 2) - 0.5) * 0.46 - 0.01, d = Math.hypot(x / 0.3, z / 0.22); cAt.push({ x, z, d, ph: rnd(i, 3) * 9 }); o.position.set(HX + x, -0.078 + rnd(i, 4) * 0.040 - 0.010 * d, z); o.rotation.set(rnd(i, 5) * 6, rnd(i, 6) * 6, 0); o.scale.setScalar(0.019 + rnd(i, 7) ** 1.5 * 0.024); o.updateMatrix(); coals.setMatrixAt(i, o.matrix); coals.setColorAt(i, new THREE.Color(0, 0, 0)); } }
  coals.receiveShadow = true; coals.frustumCulled = false; scene.add(coals);
  const glow = glowSprite(0xff7a28, 1, 0); glow.position.set(HX, 0.02, 0); scene.add(glow);
  // 물통
  add(new THREE.CylinderGeometry(0.36, 0.32, 0.5, 26, 1, true), Object.assign(W('planks', 0xa07c58, 1.6), { side: THREE.DoubleSide }), TX, -0.3, 0);
  for (const y of [-0.12, -0.42]) { const h = add(new THREE.TorusGeometry(y > -0.3 ? 0.352 : 0.332, 0.01, 6, 40), steel, TX, y, 0); h.rotation.x = Math.PI / 2; }
  const water = add(new THREE.CircleGeometry(0.345, 32), std(0x141a19, { roughness: 0.05, metalness: 0.0 }), TX, -0.13, 0); water.rotation.x = -Math.PI / 2;

  // ---- 벼리는 쇠: 마디 두께를 이은 한 덩어리 ----
  const root = new THREE.Group(), iron = new THREE.Group(); scene.add(root); root.add(iron);
  const geo = new THREE.BufferGeometry(), P = new Float32Array((NX + 1) * NR * 3), C = new Float32Array((NX + 1) * NR * 3), idx = [];
  for (let i = 0; i < NX; i++) for (let k = 0; k < NR; k++) { const a = i * NR + k, b = i * NR + (k + 1) % NR, c = a + NR, d = b + NR; idx.push(a, c, b, b, c, d); }
  for (let k = 1; k < NR - 1; k++) { idx.push(0, k, k + 1); const e = NX * NR; idx.push(e, e + k + 1, e + k); }
  geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const ironM = std(0x35302e, { metalness: 0.5, roughness: 0.6, vertexColors: true }), uScl = { value: 1 };
  // 달군 쇠 겉: 검은 산화막(쇠껍질)이 얼룩지고, 망치 자국마다 조금씩 우그러진다
  ironM.onBeforeCompile = (sh) => {
    sh.uniforms.uScl = uScl;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO; uniform float uScl;
${NOISE}`)
      .replace('#include <color_fragment>', 'float flk = nn(vO * 62.0) * 0.55 + nn(vO * 170.0 + 3.0) * 0.30 + nn(vO * 420.0) * 0.15, scl = smoothstep(0.47, 0.70, flk) * uScl; diffuseColor.rgb *= (0.88 + 0.24 * flk + uScl * (0.26 * flk - 0.13)) * (1.0 - 0.78 * clamp(vColor.r * 3.2, 0.0, 1.0));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 q = vO * 46.0; float c = nn(q); vec3 g = vec3(nn(q + vec3(0.35, 0.0, 0.0)) - c, nn(q + vec3(0.0, 0.35, 0.0)) - c, nn(q + vec3(0.0, 0.0, 0.35)) - c); normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * (0.45 + 0.45 * uScl)); }')
      .replace('#include <emissivemap_fragment>', 'float rim = 0.70 + 0.30 * smoothstep(0.05, 0.55, abs(dot(normal, normalize(vViewPosition)))); totalEmissiveRadiance += vColor.rgb * rim * (1.05 - 0.40 * scl) * (0.90 + 0.22 * nn(vO * 26.0));');
  };
  const bar = new THREE.Mesh(geo, ironM); bar.castShadow = bar.receiveShadow = true; bar.frustumCulled = false; iron.add(bar);
  // 단면: 모서리 죽인 네모 (위 = +y)
  const RING = [[1, 0.55], [0.8, 1], [0.27, 1], [-0.27, 1], [-0.8, 1], [-1, 0.55], [-1, -0.55], [-0.8, -1], [0.8, -1], [1, -0.55]].map(([z, y]) => [z, y]);
  // 집게
  const tongs = makeTongs(); root.add(tongs);
  // 망치: 자루는 화면 앞 오른쪽으로 뻗는다 (손 없이)
  const ham = new THREE.Group(), hamT = makeForgeHammer(T); scene.add(ham); ham.add(hamT);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.029, 0.033, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, toneMapped: false })); ring.renderOrder = 8; scene.add(ring);

  // ---- 쇠껍질: 칠 때마다 떨어져 모루와 받침에 쌓인다 ----
  const NF = 150, fk = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.88, 0.14, 5), std(0x2a2725, { roughness: 0.5, metalness: 0.6 }), NF), fo = new THREE.Object3D(); let fi = 0; fk.receiveShadow = true; fk.frustumCulled = false; scene.add(fk);
  const flake = (x, y, z) => { fo.position.set(x, y + 0.0005, z); fo.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * 6, (Math.random() - 0.5) * 0.25); const k = 0.0012 + Math.random() ** 2 * 0.0036; fo.scale.set(k * (0.7 + Math.random() * 0.8), k * 1.2, k); fo.updateMatrix(); fk.setMatrixAt(fi = (fi + 1) % NF, fo.matrix); fk.instanceMatrix.needsUpdate = true; };
  for (let i = 0; i < NF; i++) { if (i % 3) flake(-0.29 + Math.random() * 0.62, 0, (Math.random() - 0.5) * 0.168); else { const a = Math.random() * 6.283, r = 0.20 + Math.random() * 0.07; flake(Math.cos(a) * r * 0.98, -0.2645, Math.sin(a) * r); } }
  // ---- 불똥·김 ----
  const NS = 180, sp = Array.from({ length: NS }, () => ({ l: 0 })), spM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), NS); spM.frustumCulled = false; scene.add(spM);
  let spi = 0, SS = 1;      // SS = 일감 크기에 맞춘 불똥 크기
  function sparks(x, y, z, n, v, T, up = 1) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = v * (0.3 + Math.random()); Object.assign(sp[spi = (spi + 1) % NS], { x, y, z, vx: Math.cos(a) * q, vy: (0.25 + Math.random() * 0.9) * v * up, vz: Math.sin(a) * q * 0.8, l: 0.25 + Math.random() * 0.45, c: 0, T: T + 0.12, s: (0.0011 + Math.random() * 0.0016) * SS }); }
  }
  // 흙가루·돌가루: 튀었다가 떨어진다
  function dust(x, y, z, n, c = 0x8a6c4c) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = 0.10 + Math.random() * 0.28; Object.assign(sp[spi = (spi + 1) % NS], { x: x + Math.cos(a) * 0.01, y, z: z + Math.sin(a) * 0.01, vx: Math.cos(a) * q, vy: 0.15 + Math.random() * 0.35, vz: Math.sin(a) * q, l: 0.3 + Math.random() * 0.3, c, T: 0, s: n < 3 ? 0.0009 : 0.0016 + Math.random() * 0.0024 }); }
  }
  const puffs = Array.from({ length: 14 }, () => { const s = glowSprite(0xe4ecf0, 0.2, 0); s.material.blending = THREE.NormalBlending; s.material.depthTest = false; s.visible = false; scene.add(s); return { s, l: 0 }; });
  function wisp(x, y, z, k = 0.5) { const p = puffs.find((q) => q.l <= 0); if (!p) return; p.l = 0.9 * k + Math.random() * 0.4; p.t = 0; p.k = k; p.s.position.set(x, y, z); }
  function steam(x) { puffs.forEach((p, i) => { p.l = 1.3 + Math.random() * 0.7; p.t = -i * 0.05; p.k = 1; p.s.position.set(x + (Math.random() - 0.5) * 0.4, -0.1, (Math.random() - 0.5) * 0.3); }); }

  // ---- 상태 ----
  let active = false, time = 0, shake = 0, tap = null, flip = 0, side = 0, aspect = 1, last = null, ending = 0, wet = false, dip = 0, wide = 1, tanF = 0.4, craft = null, was = '', fade = 1, dist = 1, elev = 0.75, K = 1, HK = 1, topY = 0.03;
  const at = new THREE.Vector3(), look = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Object3D(), col = new THREE.Color(), kv = [[], []];
  // 마디 값을 부드럽게 잇는다
  const smooth = (a, t) => { const u = t * a.length - 0.5, i = Math.floor(u), k = clamp(u - i), g = (j) => a[clamp(j, 0, a.length - 1)]; return lerp(g(i), g(i + 1), k * k * (3 - 2 * k)); };
  const CX = new Float32Array(NX + 1), CZ = new Float32Array(NX + 1), TH = new Float32Array(NX + 1), MM = new Float32Array(NX + 1);
  /** 마디마다 편 만큼으로 겉을 다시 짠다. 휘는 것은 가운데서 양쪽으로 휜 각을 쌓아 간다 */
  function shape(w, dt) {
    const f = SHAPE[w.key] || SHAPE.nails, S0 = SIZE[w.key] || [1, 0.024, 0.027], B = BEND[w.key], N = w.seg.length, snap = !active || kv[0].length !== N;
    for (const s of [0, 1]) { kv[s].length = N; w.cells[s].forEach((c, j) => { const v = 1 - c.left / c.n; kv[s][j] = snap ? v : kv[s][j] + (v - kv[s][j]) * Math.min(1, dt * 26); }); }      // 맞은 자리가 눈앞에서 밀려난다
    for (let i = 0; i <= NX; i++) { const t = i / NX; MM[i] = (smooth(kv[0], t) + smooth(kv[1], t)) / 2; }
    const mid = NX / 2, L1 = LEN / NX; TH[mid] = CX[mid] = CZ[mid] = 0;
    for (const d of [1, -1]) for (let i = mid + d; i >= 0 && i <= NX; i += d) { const t = (i - d / 2) / NX, m = (MM[i] + MM[i - d]) / 2, q = B ? B[0] * B[1](t) * m / NX : 0, l = L1 * (0.86 + 0.14 * m); TH[i] = TH[i - d] + d * q; const h = (TH[i] + TH[i - d]) / 2; CX[i] = CX[i - d] + d * Math.cos(h) * l; CZ[i] = CZ[i - d] - Math.sin(h) * d * l; }
    let low = 0, z0 = 0, dish = 0; if (B) { for (let i = 0; i <= NX; i++) z0 += CZ[i] / (NX + 1); for (let i = 0; i <= NX; i++) CZ[i] -= z0; }
    for (let i = 0; i <= NX; i++) {
      const t = i / NX, a = smooth(kv[0], t), b = smooth(kv[1], t), m = MM[i], F = f(t);
      const dent = 0.0011 * Math.sin(t * N * 17) * m, up = lerp(S0[1], F.h, a) + dent, dn = lerp(S0[1], F.h, b) - dent, wd = lerp(S0[2], F.w, m) + 0.22 * S0[2] * Math.sin(m * Math.PI), nx = Math.sin(TH[i]), nz = Math.cos(TH[i]), dp = (F.d || 0) * m * m; if (!B) CZ[i] = F.z * m * m;
      low = Math.max(low, dn); dish = Math.max(dish, dp);
      const T1 = lerp(smooth(w.seg, t), 0.3, clamp(dip * 1.1)), e = Math.max(0, T1 - 0.34) * 2.3; col.setHex(heatColor(T1));
      for (let q = 0; q < NR; q++) { const o = (i * NR + q) * 3, [rz, ry] = RING[q]; P[o] = CX[i] + nx * rz * wd; P[o + 1] = (ry > 0 ? ry * up : ry * dn) - (Math.abs(rz) < 0.5 ? dp : 0); P[o + 2] = CZ[i] + nz * rz * wd; const ed = e * (0.82 + 0.18 * Math.abs(ry)); C[o] = col.r * ed; C[o + 1] = col.g * ed; C[o + 2] = col.b * ed; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
    return low + dish;
  }
  /** 쇠의 자리 x(0~1) → 장면 좌표 (겉 위) */
  const spot = (x, w, out) => { const i = Math.round(clamp(x) * NX), s = w.side || 0; return out.set(at.x + CX[i] * K, at.y + K * (s ? -P[(i * NR + 7) * 3 + 1] : P[(i * NR + 2) * 3 + 1]), at.z + (s ? -1 : 1) * CZ[i] * K); };
  let wind = 0, bedT = 0, coalT = 0, blew = false;      // 풀무 바람: 밀면 곧바로 차오르고 들면 스러진다
  /** 화덕 불: F = 불기운, near = 불 앞에서 보는가 */
  function fire(F, blow, near, dt) {
    wind += ((blow ? 1 : 0) - wind) * Math.min(1, dt * (blow ? 15 : 4.5)); bedT += dt * (1 + 2 * wind); coalT += dt * (2.5 + 8 * wind);
    if (blow && !blew) sparks(HX, 0, 0, 7, 0.75, clamp(F + 0.1), 3.4); blew = blow;
    for (let i = 0; i < NC; i++) { const c = cAt[i], T1 = clamp(F * (0.98 - 0.36 * c.d) - 0.09 + 0.1 * Math.sin(c.ph * 5) + 0.05 * Math.sin(coalT + c.ph) + wind * 0.17 * (1 - 0.7 * clamp(c.d)), 0.2, 1); col.setHex(heatColor(T1)).multiplyScalar(Math.max(0, T1 - 0.4) * 1.5); coals.setColorAt(i, col); }
    coals.instanceColor.needsUpdate = true;
    bed.userData.u.uF.value = F + 0.12 * wind; bed.userData.u.uT.value = bedT;
    flames.forEach((f, i) => { const k = clamp((F - 0.42 - i * 0.045) * 1.7) * (0.80 + 0.20 * Math.sin(time * (5 + i) + i * 2.1)) * (0.84 + 0.86 * wind * (1 - 0.1 * (i % 3))); f.visible = k > 0.03; f.scale.setScalar(0.035 + (0.058 + 0.012 * (i % 3)) * k); });
    glow.material.opacity = Math.min(1, dist / 0.85) ** 2 * clamp((F - 0.5) * 0.3) * (0.86 + 0.1 * Math.sin(time * 13) + 0.7 * wind); glow.scale.set(1.15, 0.8, 1);
    fireL.position.set(near ? HX : HX + 0.72, near ? 0.22 : 0.30, near ? 0.05 : 0.10); fireL.intensity = clamp(F - 0.30) * (near ? 1.7 + 0.9 * wind : 2.4) * (0.90 + 0.10 * Math.sin(time * 17) * Math.sin(time * 6.1));
    if (blow && Math.random() < dt * (10 + 30 * clamp(F - 0.8))) sparks(HX + (Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.2, 2, 0.22, F, 3);
  }
  /** 벼리기 한 장면 → 카메라가 볼 곳 */
  function forgeTick(w, dt) {
    const heat = w.stage === 'cold' || w.stage === 'heat', que = ending > 0 ? wet : w.stage === 'quench', strike = w.stage === 'strike' && !ending;
    K = (SIZE[w.key] || [1])[0]; HK = Math.min(1, K ** 0.55); SS = Math.min(1, K * 1.6); root.scale.setScalar(K); ham.scale.setScalar(HK); ring.scale.setScalar(HK);
    { const sk = SKIN[Object.keys(RECIPES[w.key].metal)[0]] || SKIN.iron; ironM.color.setHex(sk[0]); ironM.metalness = sk[1]; ironM.roughness = sk[2]; uScl.value = sk[3]; }
    const iron1 = !!RECIPES[w.key].metal.iron, thick = shape(w, dt);
    side += ((w.side || 0) - side) * Math.min(1, dt * 11);
    iron.rotation.x = side * Math.PI; flip = Math.sin(clamp(Math.abs(side - Math.round(side)) * 2) * Math.PI / 2);
    dip += ((ending > 0 && wet ? 1 : 0) - dip) * Math.min(1, dt * 9);
    const ci = Math.round(clamp(w.hx) * NX), tx = heat ? HX - CX[ci] * K : que ? TX - 0.02 : 0.02, ty = heat ? (K < 0.5 ? 0.004 : -0.012) : que ? 0.13 - dip * 0.3 : thick * K;
    if (!active) at.set(tx, ty, 0);
    const far = Math.abs(at.x - tx) > 0.7;
    at.x += (tx - at.x) * Math.min(1, dt * (heat && !far ? 14 : 6)); at.y += (ty + (far ? 0.16 : 0) + flip * 0.07 * Math.max(K, 0.4) - at.y) * Math.min(1, dt * 12);
    root.position.copy(at);
    // 집게는 가장 왼쪽을 문다 (휘어 들어가면 무는 자리도 따라간다)
    { let j = 0; for (let i = 0; i <= NX; i++) if (CX[i] < CX[j]) j = i; const e = BEND[w.key] ? 0.004 : 0.039; tongs.position.x += (CX[j] + e - tongs.position.x) * (active ? Math.min(1, dt * 14) : 1); tongs.position.z += ((w.side ? -1 : 1) * CZ[j] - tongs.position.z) * (active ? Math.min(1, dt * 14) : 1); }
    fire(w.stage === 'cold' ? 0.25 : Math.max(0.3, heat ? w.F : 0.5), heat && !!w.on, heat, dt);
    const mean = w.seg.reduce((a, b) => a + b, 0) / w.seg.length;
    ironL.position.set(at.x, at.y + 0.022 + 0.03 * K, 0.015 * K); ironL.color.setHex(heatColor(mean)); ironL.intensity = Math.max(0, mean - 0.42) * 0.62 * (1 - dip) * K;
    if (heat && iron1 && w.seg.some((T1) => T1 > warmOf(w).burn) && Math.random() < dt * 30) sparks(at.x + (Math.random() - 0.5) * LEN * K, 0.03, 0, 3, 0.7, 1, 1.4);   // 쇠가 탄다
    // 망치: 겨눈 자리 위에 떠 있다가, 누르면 떨어지고 튀어 오른다
    ham.visible = ring.visible = strike && !far;
    const p = spot(tap ? tap.r.x : w.hx, w, v3), top = p.y, hx = p.x, hz = p.z, HI = 0.115 * HK; topY = top;
    let hy = HI + Math.sin(time * 2.2) * 0.004 * HK, tilt = 0.28;
    if (tap) {
      tap.t += dt; const D = 0.055;
      if (tap.t < D) { const k = tap.t / D; hy = HI * (1 - k * k); tilt = 0.28 * (1 - k); }
      else { if (!tap.hit) { tap.hit = true; hit(tap.r, hx, top, hz, iron1); } const k = clamp((tap.t - D) / 0.17); hy = HI * Math.sin(k * Math.PI / 2); tilt = 0.28 * k; }
      if (tap.t > 0.23) tap = null;
    }
    ham.position.set(lerp(ham.position.x, hx, Math.min(1, dt * 30)), top + hy, lerp(ham.position.z, hz, Math.min(1, dt * 30))); hamT.rotation.set(-tilt, 0, 0);
    spot(w.hx, w, ring.position); ring.position.y += 0.002 * HK;
    const port = aspect < 1, cx = heat ? HX : que ? TX : 0.02, d = Math.max(0.15, wide * K ** 0.86);
    return { x: cx, y: (port ? -0.06 : -0.05) * d / wide * (K < 1 && !que ? 0.6 : 1), z: (port ? 0.04 : 0.02) * d / wide, d: que ? wide * Math.max(K ** 0.5, 0.6) : d, el: 0.75 };
  }
  function render(w, dt) {
    time += dt;
    if (w) last = w; w = last;
    if (!w) return;
    if (ending > 0) ending = Math.max(0, ending - dt);
    // 무엇을 보는가: 벼리기·붓기·갈기, 다 되면 만든 것을 천 위에 놓고 본다. 자리가 멀리 바뀔 때는 잠깐 어두워졌다 밝아진다
    const showing = ending > 0 && ending <= SHOW && hasWare(w.key), mode = showing ? 'show' : w.kind || 'forge', cut = mode !== was;
    if (cut) { was = mode; if (showing) craft.show(w.key); if (active) fade = 0; }
    fade = Math.min(1, fade + dt * 3.2);
    const forging = mode === 'forge'; root.visible = forging; anvilG.visible = forging || mode === 'grind'; if (!forging) { ham.visible = ring.visible = false; ham.scale.setScalar(1); SS = 0.8; } if (craft) craft.root.visible = !forging;
    let f; if (forging) f = forgeTick(w, dt);
    else {
      f = craft.tick(showing ? null : w, dt); const near = mode === 'cast' && ['cold', 'melt', 'skim'].includes(w.stage); fire(mode === 'cast' ? (w.stage === 'cold' ? 0.25 : Math.max(0.3, w.F)) : 0.42, near && !!w.on, near, dt);
      const g = f.glow; ironL.intensity = 0; if (g) { ironL.position.set(g.x, g.y, g.z); ironL.color.setHex(heatColor(g.T)); ironL.intensity = Math.max(0, g.T - 0.42) * g.k; }
      // 화면에 다 담기게 물러선다. 세로 화면은 아래쪽을 단추가 덮으니 볼 것을 조금 위로 올린다
      f.d = Math.max(f.w / 2 / (tanF * aspect), f.h / 2 / (tanF * (aspect < 1 ? 0.62 : 0.80))); f.y -= f.d * tanF * (aspect < 1 ? 0.10 : showing ? 0.16 : 0); f.z += aspect < 1 ? f.d * tanF * 0.10 : f.d * tanF * 0.08;
    }
    // 불똥·가루
    for (let i = 0; i < NS; i++) { const p = sp[i];
      if (p.l > 0) { p.l -= dt; p.vy -= 2.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < -0.6) p.l = 0; q1.position.set(p.x, p.y, p.z); q1.lookAt(v3.set(p.x + p.vx, p.y + p.vy, p.z + p.vz)); q1.scale.set(p.s, p.s, p.s + (p.c ? 0 : Math.hypot(p.vx, p.vy, p.vz) * 0.018 * SS)); if (p.c) spM.setColorAt(i, col.setHex(p.c).multiplyScalar(0.75)); else spM.setColorAt(i, col.setHex(heatColor(clamp(p.T - (0.6 - p.l) * 0.5, 0.7, 1.1))).multiplyScalar(1.7)); } else q1.scale.setScalar(0);
      q1.updateMatrix(); spM.setMatrixAt(i, q1.matrix); }
    spM.instanceMatrix.needsUpdate = true; if (spM.instanceColor) spM.instanceColor.needsUpdate = true;
    for (const p of puffs) { if (p.l <= 0) { p.s.visible = false; continue; } p.t += dt; if (p.t < 0) continue; p.l -= dt; p.s.visible = true; p.s.position.y += dt * 0.35 * Math.max(0.35, p.k); p.s.scale.setScalar((0.22 + p.t * 0.4) * p.k); p.s.material.opacity = 0.32 * clamp(p.l) * (p.k < 1 ? 0.8 : 1); }
    // 카메라
    const jump = !active || (cut && (showing || Math.abs(look.x - f.x) > 1)), q = jump ? 1 : Math.min(1, dt * 5);
    look.lerp(v3.set(f.x, f.y, f.z), q); dist += (f.d - dist) * q; elev += (f.el - elev) * q;
    shake = Math.max(0, shake - dt * 5);
    camera.position.set(look.x + 0.02 * dist, look.y + dist * Math.sin(elev), look.z + dist * Math.cos(elev)); camera.position.x += (Math.random() - 0.5) * shake * 0.012 * dist; camera.position.y -= shake * 0.01 * dist;
    camera.lookAt(look);
    // 그림자는 보이는 만큼만 촘촘하게
    const sb = clamp(dist * 0.95, 0.10, 0.9), sc = key.shadow.camera; if (Math.abs(sc.right - sb) > sb * 0.06) { sc.left = sc.bottom = -sb; sc.right = sc.top = sb; sc.updateProjectionMatrix(); key.shadow.normalBias = 0.0044 * sb; }
    key.target.position.set(look.x, 0, look.z); key.position.set(look.x - 1.3, 2.4, look.z + 1.5); back.target.position.set(look.x, 0, 0); back.position.set(look.x + 1.5, 1.2, -1.9);
    scene.environment = getEnv(); scene.environmentIntensity = 0.42;
    grade.uniforms.time.value = time % 100;
    active = true;
    const ex0 = renderer.toneMappingExposure; renderer.toneMappingExposure = tone.ex * (0.04 + 0.96 * fade * fade * (3 - 2 * fade)); composer.render(dt); renderer.toneMappingExposure = ex0;
  }
  function hit(r, x, y, z, iron1) {
    shake = r.good ? 1 : 0.4; if (!iron1) { if (r.good && r.T > 0.6) sparks(x, y, z, 2, 0.4 * HK, r.T); return; }      // 불똥과 쇠껍질은 쇠에서만 튄다
    for (let i = r.good ? 5 : 1; i > 0; i--) flake(x + (Math.random() - 0.5) * 0.12 * K, 0, z + (Math.random() < 0.5 ? -1 : 1) * (0.034 + Math.random() * 0.045) * Math.max(K, 0.5));
    sparks(x, y + 0.004, z, r.cold || r.flat ? 2 : r.same ? 4 : r.good ? 24 + r.run * 5 : 9, (r.good ? 1.15 : 0.6) * HK, r.T);
  }
  const after = (t) => { ending = t + (last && hasWare(last.key) ? SHOW : 0); };
  return {
    tone,
    render,
    /** 이 일감에서 보게 될 그물 전부. 붓기·갈기 장면과 만든 것 보는 자리는 처음 쓸 때 만든다 */
    parts(w) { const L = [], put = (o) => { if (o.material && o.geometry) L.push(o); }; scene.traverseVisible(put); if (w.kind !== 'forge' || hasWare(w.key)) { craft ||= createCraft({ scene, T, W, fx: { sparks, steam: wisp, dust }, hx: HX, ham, hamT, MOBILE }); for (const g of craft.parts(w)) g.traverse(put); } return L; },
    onHit(r) { if (r.n) craft.hit(r.n); else tap = { t: 0, r, hit: false }; },
    quench() { wet = true; after(1.25); steam(TX); },
    finish(k) { if (ending <= 0) { wet = false; after(k == null ? 0.6 : k); } },
    /** 만든 것을 들여다보는 중이면 넘긴다 */
    skip() { if (ending > 0 && ending < SHOW - 0.35 && was === 'show') { ending = 0.0001; return true; } return false; },
    start() { active = false; tap = null; ending = 0; dip = 0; was = ''; fade = 1; if (craft) craft.reset(); },
    stop() { active = false; last = null; },
    scene, camera, get active() { return active; }, get ending() { return ending; },
    // 화면 점 → 쇠의 자리(0~1). 쇠에서 멀면 near = false
    at(px, py, r) { const nx = ((px - r.left) / r.width) * 2 - 1, ny = 1 - ((py - r.top) / r.height) * 2, s = last && last.side ? -1 : 1, asp = r.width / r.height; let x = 0.5, m = 9; for (let i = 0; i <= NX; i += 2) { v3.set(at.x + CX[i] * K, topY, at.z + s * CZ[i] * K).project(camera); const d = Math.hypot((v3.x - nx) * asp, v3.y - ny); if (d < m) { m = d; x = i / NX; } } if (!last || !BEND[last.key]) { v3.set(at.x + CX[0] * K, topY, 0).project(camera); const a = v3.x; v3.set(at.x + CX[NX] * K, topY, 0).project(camera); x = (nx - a) / (v3.x - a); } return { x, near: m < 0.3 }; },
    ratio(pr) { composer.setPixelRatio(pr); },
    resize(w, h) {
      composer.setSize(w, h); aspect = w / h; camera.aspect = aspect; camera.fov = w < h ? 44 : 38;
      tanF = Math.tan((camera.fov * Math.PI) / 360); wide = Math.max(0.95, 0.35 / (tanF * aspect));   // 쇠가 양옆으로 다 보이게
      const up = w < h ? Math.round(h * 0.055) : Math.round(h * -0.03); camera.setViewOffset(w, h, 0, up, w, h); camera.updateProjectionMatrix();
    },
  };
}
