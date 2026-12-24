// 의식주 — 대장간 가까이 보기: 화덕 숯불·모루·물통을 눈앞에서 보며 벼린다 (그리기만, 상태 s.work는 읽기만)
// 막대 대신 쇠 빛깔을 본다. 마디마다 열이 빛깔로, 남은 두께가 모양으로 보이고, 두드릴수록 만들 물건 꼴이 된다. 손·팔은 그리지 않는다
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { heatColor, FORGE } from './data.mjs';
import { brokenGeo, objTri } from './orekit.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), bump = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));
const LEN = 0.56, NX = 56, NR = 10;
// 다 벼린 꼴: t(0~1) → w 반너비, h 반두께, z 가운데 휨
const pickEnd = (t) => ({ w: 0.007 + 0.019 * Math.pow(1 - Math.abs(2 * t - 1), 0.6), h: 0.006 + 0.014 * (1 - Math.abs(2 * t - 1)), z: 0.075 * (2 * t - 1) ** 2 });
const SHAPE = {
  cpick: pickEnd, ipick: pickEnd, gpick: pickEnd,
  iaxe: (t) => ({ w: 0.026 + 0.062 * clamp((t - 0.35) / 0.65) ** 1.4, h: lerp(0.024, 0.004, clamp((t - 0.25) / 0.75)), z: 0.02 * t }),
  nails: (t) => ({ w: t < 0.06 ? 0.02 : 0.0085 * (1.08 - t) + 0.001, h: t < 0.06 ? 0.014 : 0.0085 * (1.08 - t) + 0.001, z: 0 }),
  hoe: (t) => ({ w: t < 0.42 ? 0.009 : 0.009 + 0.066 * Math.sin(clamp((t - 0.42) / 0.62) * Math.PI) ** 0.8, h: t < 0.42 ? 0.009 : 0.0045, z: 0.03 * t * t }),
  sickle: (t) => ({ w: t < 0.16 ? 0.008 : 0.021 * (1 - ((t - 0.16) / 0.84) ** 2.2) + 0.002, h: t < 0.16 ? 0.008 : 0.004, z: 0.13 * (1 - (2 * clamp((t - 0.1) / 0.9) - 1) ** 2) - 0.05 * clamp(t * 6) }),
  bowl: (t) => ({ w: 0.012 + 0.15 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), h: 0.005, z: 0 }),
};

export function createSmithFace({ renderer, T, W, glowSprite, GradeShader, MOBILE, getEnv }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1410); scene.fog = new THREE.Fog(0x1a1410, 3.4, 8);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.03, 20);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.38, 0.5, 0.9));
  const grade = new ShaderPass(GradeShader); grade.uniforms.vignette.value = 0.7; composer.addPass(grade); composer.addPass(new OutputPass());

  const add = (geo, mat, x = 0, y = 0, z = 0, p = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  scene.add(new THREE.HemisphereLight(0xf2ead8, 0x6a543e, 1.25));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.1); key.position.set(-1.6, 2.6, 1.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.004;
  Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 0.5, far: 6 }); scene.add(key, key.target);
  const fireL = new THREE.PointLight(0xff8030, 0, 3.2, 1.6), ironL = new THREE.PointLight(0xffa040, 0, 1.3, 0.9); scene.add(fireL, ironL);

  // 자리: 화덕(왼쪽) · 모루(가운데) · 물통(오른쪽). y = 0이 일하는 높이
  const HX = -1.5, TX = 1.15;
  add(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), W('rock', 0x8a7c6c, 1.1), 0, -0.62, 0).castShadow = false;
  add(new THREE.PlaneGeometry(9, 3.4), W('rock', 0xa08a74, 1), 0, 0.9, -1.5).castShadow = false;
  // 모루: 통나무 받침, 허리가 잘록한 몸통, 윗판, 뿔
  const steel = std(0x77746f, { metalness: 0.65, roughness: 0.5, normalMap: T.metal.nor, normalScale: new THREE.Vector2(0.5, 0.5) }), face = std(0xb4b1aa, { metalness: 0.7, roughness: 0.36, normalMap: T.metal.nor, normalScale: new THREE.Vector2(0.25, 0.25) });
  add(new THREE.CylinderGeometry(0.29, 0.33, 0.36, 22), W('bark', 0xa08060, 1.4), 0, -0.44, 0);
  add(new THREE.CylinderGeometry(0.288, 0.288, 0.006, 22), W('cutwood', 0xc09a70, 2), 0, -0.258, 0);
  { const s = new THREE.Shape(); [[-0.24, -0.255], [0.24, -0.255], [0.22, -0.21], [0.12, -0.17], [0.11, -0.12], [0.2, -0.085], [0.34, -0.075], [0.34, -0.012], [-0.32, -0.012], [-0.32, -0.07], [-0.13, -0.11], [-0.12, -0.17], [-0.22, -0.21]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    add(new THREE.ExtrudeGeometry(s, { depth: 0.17, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), steel, 0, 0, -0.085);
    add(new THREE.BoxGeometry(0.665, 0.013, 0.186), face, 0.01, -0.0065, 0);
    const horn = add(new THREE.ConeGeometry(0.075, 0.3, 20), steel, -0.465, -0.055, 0); horn.rotation.z = Math.PI / 2; horn.scale.z = 1.05; }
  // 화덕: 돌 테두리 안 숯불
  const stone = W('rock', 0xb09a86, 1.6);
  for (const [w, d, x, z] of [[1.0, 0.16, 0, -0.34], [1.0, 0.12, 0, 0.3], [0.14, 0.6, -0.46, 0], [0.14, 0.6, 0.46, 0]]) add(new THREE.BoxGeometry(w, 0.62, d, 1, 1, 1), stone, HX + x, -0.285, z);
  add(new THREE.BoxGeometry(0.9, 0.5, 0.6), std(0x120d0a), HX, -0.34, 0);
  const NC = 230, coalGeo = brokenGeo(5, { detail: 1, cuts: 9, rough: 0.16, min: 0.5 }), coalM = std(0xffffff, { roughness: 0.95 }), coals = new THREE.InstancedMesh(coalGeo, coalM, NC), cAt = [];
  coalM.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'vec3 hot = vColor; diffuseColor.rgb = vec3(0.035, 0.03, 0.028);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += hot;'); };
  { const o = new THREE.Object3D(), rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < NC; i++) { const x = (rnd(i, 1) - 0.5) * 0.78, z = (rnd(i, 2) - 0.5) * 0.46 - 0.01, d = Math.hypot(x / 0.3, z / 0.22); cAt.push({ x, z, d, ph: rnd(i, 3) * 9 }); o.position.set(HX + x, -0.075 + rnd(i, 4) * 0.035 - 0.012 * d, z); o.rotation.set(rnd(i, 5) * 6, rnd(i, 6) * 6, 0); o.scale.setScalar(0.02 + rnd(i, 7) * 0.016); o.updateMatrix(); coals.setMatrixAt(i, o.matrix); coals.setColorAt(i, new THREE.Color(0, 0, 0)); } }
  coals.receiveShadow = true; coals.frustumCulled = false; scene.add(coals);
  const glow = glowSprite(0xff7a28, 1, 0); glow.position.set(HX, 0.02, 0); scene.add(glow);
  // 물통
  add(new THREE.CylinderGeometry(0.36, 0.32, 0.5, 26, 1, true), Object.assign(W('planks', 0xa07c58, 1.6), { side: THREE.DoubleSide }), TX, -0.3, 0);
  for (const y of [-0.12, -0.42]) { const h = add(new THREE.TorusGeometry(y > -0.3 ? 0.352 : 0.332, 0.01, 6, 40), steel, TX, y, 0); h.rotation.x = Math.PI / 2; }
  const water = add(new THREE.CircleGeometry(0.345, 32), std(0x2a3430, { roughness: 0.08, metalness: 0.1 }), TX, -0.13, 0); water.rotation.x = -Math.PI / 2;

  // ---- 벼리는 쇠: 마디 두께를 이은 한 덩어리 ----
  const root = new THREE.Group(), iron = new THREE.Group(); scene.add(root); root.add(iron);
  const geo = new THREE.BufferGeometry(), P = new Float32Array((NX + 1) * NR * 3), C = new Float32Array((NX + 1) * NR * 3), idx = [];
  for (let i = 0; i < NX; i++) for (let k = 0; k < NR; k++) { const a = i * NR + k, b = i * NR + (k + 1) % NR, c = a + NR, d = b + NR; idx.push(a, c, b, b, c, d); }
  for (let k = 1; k < NR - 1; k++) { idx.push(0, k, k + 1); const e = NX * NR; idx.push(e, e + k + 1, e + k); }
  geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const ironM = std(0x35302e, { metalness: 0.5, roughness: 0.6, vertexColors: true });
  // 달군 쇠 겉: 검은 산화막(쇠껍질)이 얼룩지고, 망치 자국마다 조금씩 우그러진다
  ironM.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO;
float hh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float nn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(hh(i), hh(i + e.yxx), f.x), mix(hh(i + e.xyx), hh(i + e.yyx), f.x), f.y), mix(mix(hh(i + e.xxy), hh(i + e.yxy), f.x), mix(hh(i + e.xyy), hh(i + e.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', 'float flk = nn(vO * 62.0) * 0.55 + nn(vO * 170.0 + 3.0) * 0.30 + nn(vO * 420.0) * 0.15, scl = smoothstep(0.47, 0.70, flk); diffuseColor.rgb *= 0.75 + 0.5 * flk;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 q = vO * 46.0; float c = nn(q); vec3 g = vec3(nn(q + vec3(0.35, 0.0, 0.0)) - c, nn(q + vec3(0.0, 0.35, 0.0)) - c, nn(q + vec3(0.0, 0.0, 0.35)) - c); normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * 0.9); }')
      .replace('#include <emissivemap_fragment>', 'float rim = 0.70 + 0.30 * smoothstep(0.05, 0.55, abs(dot(normal, normalize(vViewPosition)))); totalEmissiveRadiance += vColor.rgb * rim * (1.05 - 0.40 * scl) * (0.90 + 0.22 * nn(vO * 26.0));');
  };
  const bar = new THREE.Mesh(geo, ironM); bar.castShadow = bar.receiveShadow = true; bar.frustumCulled = false; iron.add(bar);
  // 단면: 모서리 죽인 네모 (위 = +y)
  const RING = [[1, 0.55], [0.8, 1], [0.27, 1], [-0.27, 1], [-0.8, 1], [-1, 0.55], [-1, -0.55], [-0.8, -1], [0.8, -1], [1, -0.55]].map(([z, y]) => [z, y]);
  // 집게
  const tongs = new THREE.Group(); root.add(tongs);
  for (const s of [-1, 1]) {
    const cv = new THREE.CatmullRomCurve3([[0.045, 0.013 * s, 0], [-0.02, 0.02 * s, 0.004 * s], [-0.07, 0.003 * s, 0.006 * s], [-0.3, -0.004 * s, 0.05 + 0.03 * s], [-0.62, 0.02, 0.19 + 0.05 * s]].map((p) => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(cv, 30, 0.0075, 8), steel, 0, 0, 0, tongs);
  }
  // 망치: 자루는 화면 앞 오른쪽으로 뻗는다 (손 없이)
  const ham = new THREE.Group(), hamT = new THREE.Group(); scene.add(ham); ham.add(hamT);
  { const wood = objTri(new THREE.MeshStandardMaterial({ color: 0xc8a478, roughness: 0.8 }), T.cutwood, 5, { ns: 0.6 });
    const oct = (r0, r1, h, y, m) => { const q = add(new THREE.CylinderGeometry(r1, r0, h, 8).toNonIndexed(), m, 0, y, 0, hamT); q.rotation.y = Math.PI / 8; q.geometry.computeVertexNormals(); };
    oct(0.031, 0.034, 0.012, 0.006, face); oct(0.034, 0.034, 0.075, 0.049, steel); oct(0.034, 0.028, 0.02, 0.096, steel); oct(0.028, 0.012, 0.03, 0.12, steel);
    const h = add(new THREE.LatheGeometry([[0, 0], [0.0125, 0], [0.0125, 0.12], [0.016, 0.3], [0.0145, 0.42], [0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)), 14), wood, 0, 0.05, 0, hamT); h.rotation.set(Math.PI / 2, 0, -0.85); h.scale.x = 0.8; }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.029, 0.033, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, toneMapped: false })); ring.renderOrder = 8; scene.add(ring);

  // ---- 불똥·쇠껍질·김 ----
  const NS = 180, sp = Array.from({ length: NS }, () => ({ l: 0 })), spM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), NS); spM.frustumCulled = false; scene.add(spM);
  let spi = 0;
  function sparks(x, y, z, n, v, T, up = 1) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = v * (0.3 + Math.random()); Object.assign(sp[spi = (spi + 1) % NS], { x, y, z, vx: Math.cos(a) * q, vy: (0.25 + Math.random() * 0.9) * v * up, vz: Math.sin(a) * q * 0.8, l: 0.25 + Math.random() * 0.45, m: 0.7, T: T + 0.12, s: 0.0011 + Math.random() * 0.0016 }); }
  }
  const puffs = Array.from({ length: 14 }, () => { const s = glowSprite(0xe4ecf0, 0.2, 0); s.material.blending = THREE.NormalBlending; s.material.depthTest = false; s.visible = false; scene.add(s); return { s, l: 0 }; });
  function steam(x) { puffs.forEach((p, i) => { p.l = 1.3 + Math.random() * 0.7; p.t = -i * 0.05; p.s.position.set(x + (Math.random() - 0.5) * 0.4, -0.1, (Math.random() - 0.5) * 0.3); }); }

  // ---- 상태 ----
  let active = false, time = 0, shake = 0, tap = null, flip = 0, side = 0, aspect = 1, last = null, ending = 0, wet = false, dip = 0, wide = 1;
  const at = new THREE.Vector3(), cam = new THREE.Vector3(), look = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Object3D(), col = new THREE.Color();
  // 마디 값을 부드럽게 잇는다
  const smooth = (a, t) => { const u = t * a.length - 0.5, i = Math.floor(u), k = clamp(u - i), g = (j) => a[clamp(j, 0, a.length - 1)]; return lerp(g(i), g(i + 1), k * k * (3 - 2 * k)); };
  let topY = 0.03;
  function shape(w) {
    const f = SHAPE[w.key] || SHAPE.nails, k = [0, 1].map((s) => w.cells[s].map((c) => 1 - c.left / c.n)), N = w.seg.length;
    let low = 0;
    for (let i = 0; i <= NX; i++) {
      const t = i / NX, a = smooth(k[0], t), b = smooth(k[1], t), m = (a + b) / 2, F = f(t);
      const dent = 0.0011 * Math.sin(t * N * 17) * m, up = lerp(0.024, F.h, a) + dent, dn = lerp(0.024, F.h, b) - dent, wd = lerp(0.027, F.w, m) + 0.006 * Math.sin(m * Math.PI), z = F.z * m * m, x = (t - 0.5) * LEN * (0.86 + 0.14 * m);
      low = Math.max(low, dn);
      const T1 = lerp(smooth(w.seg, t), 0.3, clamp(dip * 1.1)), e = Math.max(0, T1 - 0.34) * 2.3; col.setHex(heatColor(T1));
      for (let q = 0; q < NR; q++) { const o = (i * NR + q) * 3, [rz, ry] = RING[q]; P[o] = x; P[o + 1] = ry > 0 ? ry * up : ry * dn; P[o + 2] = z + rz * wd; const ed = e * (0.82 + 0.18 * Math.abs(ry)); C[o] = col.r * ed; C[o + 1] = col.g * ed; C[o + 2] = col.b * ed; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
    return low;
  }
  const pieceX = (x) => (x - 0.5) * LEN;
  function render(w, dt) {
    time += dt;
    if (w) last = w; w = last;
    if (!w) return;
    const heat = w.stage === 'cold' || w.stage === 'heat', que = ending > 0 ? wet : w.stage === 'quench', strike = w.stage === 'strike' && !ending;
    if (ending > 0) ending -= dt;
    // 쇠 자리
    const thick = shape(w);
    side += ((w.side || 0) - side) * Math.min(1, dt * 11);
    iron.rotation.x = side * Math.PI; flip = Math.sin(clamp(Math.abs(side - Math.round(side)) * 2) * Math.PI / 2);
    dip += ((ending > 0 && wet ? 1 : 0) - dip) * Math.min(1, dt * 9);
    const tx = heat ? HX - pieceX(w.hx) : que ? TX - 0.02 : 0.02, ty = heat ? -0.012 : que ? 0.13 - dip * 0.3 : thick;
    if (!active) at.set(tx, ty, 0);
    const far = Math.abs(at.x - tx) > 0.7;
    at.x += (tx - at.x) * Math.min(1, dt * (heat && !far ? 14 : 6)); at.y += (ty + (far ? 0.16 : 0) + flip * 0.07 - at.y) * Math.min(1, dt * 12);
    root.position.copy(at); tongs.position.x = -LEN * 0.43;
    // 불
    const F = w.stage === 'cold' ? 0.25 : Math.max(0.3, heat ? w.F : 0.5);
    for (let i = 0; i < NC; i++) { const c = cAt[i], T1 = clamp(F * (0.98 - 0.36 * c.d) - 0.09 + 0.1 * Math.sin(c.ph * 5) + 0.05 * Math.sin(time * (w.on ? 9 : 2.5) + c.ph), 0.2, 0.95); col.setHex(heatColor(T1)).multiplyScalar(Math.max(0, T1 - 0.4) * 1.5); coals.setColorAt(i, col); }
    coals.instanceColor.needsUpdate = true;
    glow.material.opacity = clamp((F - 0.5) * 0.3) * (0.9 + 0.1 * Math.sin(time * 13)); glow.scale.set(1.15, 0.8, 1);
    fireL.position.set(HX, 0.22, 0.05); fireL.intensity = clamp(F - 0.35) * 1.8 * (0.92 + 0.08 * Math.sin(time * 17));
    const mean = w.seg.reduce((a, b) => a + b, 0) / w.seg.length;
    ironL.position.set(at.x, at.y + 0.05, 0.09); ironL.color.setHex(heatColor(mean)); ironL.intensity = Math.max(0, mean - 0.42) * 0.62 * (1 - dip);
    if (w.on && Math.random() < dt * (10 + 30 * clamp(F - 0.8))) sparks(HX + (Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.2, 2, 0.22, F, 3);
    if (heat && w.seg.some((T1) => T1 > FORGE.burn) && Math.random() < dt * 30) sparks(at.x + pieceX(Math.random()), 0.03, 0, 3, 0.7, 1, 1.4);   // 쇠가 탄다
    // 망치: 겨눈 자리 위에 떠 있다가, 누르면 떨어지고 튀어 오른다
    ham.visible = ring.visible = strike && !far;
    const topAt = (x) => { const s = w.side || 0, i = Math.round(clamp(x) * NX) * NR; return at.y + (s ? -P[(i + 7) * 3 + 1] : P[(i + 2) * 3 + 1]); }, zAt = (x) => { const i = Math.round(clamp(x) * NX) * NR; return (P[i * 3 + 2] + P[(i + 5) * 3 + 2]) / 2 * (w.side ? -1 : 1); };
    const hx = tap ? tap.r.x : w.hx, top = topAt(hx), hz = zAt(hx);
    topY = top;
    let hy = 0.115 + Math.sin(time * 2.2) * 0.004, tilt = 0.28;
    if (tap) {
      tap.t += dt; const D = 0.055;
      if (tap.t < D) { const k = tap.t / D; hy = 0.115 * (1 - k * k); tilt = 0.28 * (1 - k); }
      else { if (!tap.hit) { tap.hit = true; hit(tap.r, top, hz); } const k = clamp((tap.t - D) / 0.17); hy = 0.115 * Math.sin(k * Math.PI / 2); tilt = 0.28 * k; }
      if (tap.t > 0.23) tap = null;
    }
    ham.position.set(lerp(ham.position.x, at.x + pieceX(hx), Math.min(1, dt * 30)), top + hy, hz); hamT.rotation.x = -tilt;
    ring.position.set(at.x + pieceX(w.hx), top + 0.002, hz);
    // 불똥
    for (let i = 0; i < NS; i++) { const p = sp[i];
      if (p.l > 0) { p.l -= dt; p.vy -= 2.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < -0.6) p.l = 0; q1.position.set(p.x, p.y, p.z); q1.lookAt(v3.set(p.x + p.vx, p.y + p.vy, p.z + p.vz)); q1.scale.set(p.s, p.s, p.s + Math.hypot(p.vx, p.vy, p.vz) * 0.018); spM.setColorAt(i, col.setHex(heatColor(clamp(p.T - (0.6 - p.l) * 0.5, 0.7, 1.1))).multiplyScalar(1.7)); } else q1.scale.setScalar(0);
      q1.updateMatrix(); spM.setMatrixAt(i, q1.matrix); }
    spM.instanceMatrix.needsUpdate = true; if (spM.instanceColor) spM.instanceColor.needsUpdate = true;
    for (const p of puffs) { if (p.l <= 0) { p.s.visible = false; continue; } p.t += dt; if (p.t < 0) continue; p.l -= dt; p.s.visible = true; p.s.position.y += dt * 0.35; p.s.scale.setScalar(0.22 + p.t * 0.4); p.s.material.opacity = 0.32 * clamp(p.l); }
    // 카메라
    const cx = heat ? HX : que ? TX : 0.02, port = aspect < 1, d = wide;
    look.lerp(v3.set(cx, port ? -0.06 : -0.05, port ? 0.04 : 0.02), active ? Math.min(1, dt * 5) : 1);
    shake = Math.max(0, shake - dt * 5);
    cam.set(look.x + 0.02, look.y + d * 0.68, look.z + d * 0.73);
    camera.position.copy(cam); camera.position.x += (Math.random() - 0.5) * shake * 0.012; camera.position.y -= shake * 0.01;
    camera.lookAt(look);
    key.target.position.set(look.x, 0, 0); key.position.set(look.x - 1.3, 2.4, 1.5);
    scene.environment = getEnv(); scene.environmentIntensity = 0.3;
    grade.uniforms.time.value = time % 100;
    active = true;
    composer.render(dt);
  }
  function hit(r, y, z) {
    const x = at.x + pieceX(r.x);
    shake = r.good ? 1 : 0.4;
    sparks(x, y + 0.004, z, r.cold || r.flat ? 2 : r.same ? 4 : r.good ? 24 + r.run * 5 : 9, r.good ? 1.15 : 0.6, r.T);
  }
  return {
    render,
    onHit(r) { tap = { t: 0, r, hit: false }; },
    quench() { wet = true; ending = 1.5; steam(TX); },
    finish() { if (ending <= 0) { wet = false; ending = 0.9; } },
    start() { active = false; tap = null; ending = 0; dip = 0; },
    stop() { active = false; last = null; },
    scene, camera, get active() { return active; }, get ending() { return ending; },
    // 화면 점 → 쇠의 자리(0~1). 쇠에서 멀면 near = false
    at(px, py, r) { v3.set(at.x - LEN / 2, topY, 0).project(camera); const a = v3.x; v3.set(at.x + LEN / 2, topY, 0).project(camera); const b = v3.x, yy = v3.y, nx = ((px - r.left) / r.width) * 2 - 1, ny = 1 - ((py - r.top) / r.height) * 2; return { x: (nx - a) / (b - a), near: Math.abs(ny - yy) < 0.3 }; },
    ratio(pr) { composer.setPixelRatio(pr); },
    resize(w, h) {
      composer.setSize(w, h); aspect = w / h; camera.aspect = aspect; camera.fov = w < h ? 44 : 38;
      wide = Math.max(0.95, 0.35 / (Math.tan((camera.fov * Math.PI) / 360) * aspect));   // 쇠가 양옆으로 다 보이게
      const up = w < h ? Math.round(h * 0.055) : Math.round(h * -0.03); camera.setViewOffset(w, h, 0, up, w, h); camera.updateProjectionMatrix();
    },
  };
}
