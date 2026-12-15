// 의식주 — 채굴 근접 화면: 눈앞의 자연 암벽을 곡괭이로 깎아 원석을 드러낸다 (그리기만, 상태는 읽기만)
// 암벽은 칸이 없는 하나의 울퉁불퉁한 면이다. 내려친 자리가 움푹 파이고, 원석은 바위 속 혹으로 묻혀 있다.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ITEMS, ORES, FACE } from './data.mjs';
import { rng, hash } from './world.mjs';

const SX = 128, SY = 96;   // 암벽 면 그물 (화면용, 상태 점과 무관)
const t0Of = new WeakMap();  // 처음 본 두께 (새로 깎인 자리 색)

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

export function createDigFace({ renderer, T, W, glowSprite, GradeShader, MOBILE, getEnv, TP }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060708);
  scene.fog = new THREE.Fog(0x060708, 6, 16);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 0.8);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.vignette.value = 0.75;
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const hemi = new THREE.HemisphereLight(0x8a9ab8, 0x2a2018, 0.35);
  const lamp = new THREE.PointLight(0xffb070, 16, 10, 1.5);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(MOBILE ? 512 : 1024, MOBILE ? 512 : 1024);
  lamp.shadow.bias = -0.002;
  lamp.shadow.camera.near = 0.1;
  const rim = new THREE.DirectionalLight(0x9ab0d8, 0.55);
  rim.position.set(3, 4, 1.5);
  scene.add(hemi, lamp, rim);
  const lampGlow = glowSprite(0xffa050, 0.5, 0.5);
  scene.add(lampGlow);

  const root = new THREE.Group();
  scene.add(root);
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();

  let face = null, nodeId = null, oreType = null, lumps = [], rockMesh = null, noiseFn = null, t0 = null;
  let active = false, ending = 0, time = 0, shake = 0, dirtyAt = -1;
  let aim = null;   // { x, y, power, held, over, shake }
  const Wd = FACE.w, Hd = FACE.h;
  const X = (x) => x - Wd / 2, Y = (y) => Hd / 2 - y;   // 면 좌표(m) → 장면 좌표
  const floorY = -1.35;

  // ---- 상태 두께 읽기 (겹선형) ----
  const cw = FACE.w / FACE.gw, ch = FACE.h / FACE.gh;
  function bilinear(arr, x, y) {
    const fx = Math.min(FACE.gw - 1, Math.max(0, x / cw - 0.5)), fy = Math.min(FACE.gh - 1, Math.max(0, y / ch - 0.5));
    const xi = Math.min(FACE.gw - 2, Math.floor(fx)), yi = Math.min(FACE.gh - 2, Math.floor(fy)), ax = fx - xi, ay = fy - yi;
    const i = yi * FACE.gw + xi;
    return (arr[i] * (1 - ax) + arr[i + 1] * ax) * (1 - ay) + (arr[i + FACE.gw] * (1 - ax) + arr[i + FACE.gw + 1] * ax) * ay;
  }
  const sampleT = (x, y) => bilinear(face.t, x, y);
  // 그 자리 원석 윗면 높이 (둥근 혹), 없으면 암반. rel = 가장 가까운 원석까지 거리 / 반지름
  function floorOf(x, y) {
    let fl = 0.02, own = -1, rel = 9;
    face.lumps.forEach((l, k) => {
      if (l.got) return;
      const d = Math.hypot(x - l.x, y - l.y);
      rel = Math.min(rel, d / l.r);
      if (d < l.r) { const h = l.top * Math.sqrt(1 - (d / l.r) ** 2); if (h > fl) { fl = h; own = k; } }
    });
    return [fl, own, rel];
  }

  // ---- 돌조각·먼지·불똥 ----
  const MAXC = 300;
  const chips = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.02, 0), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), MAXC);
  chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chips.frustumCulled = false;
  chips.castShadow = true;
  for (let i = 0; i < MAXC; i++) chips.setColorAt(i, tmpC.set(0xffffff));
  scene.add(chips);
  const GLOWMAP = glowSprite(0xffffff, 1).material.map;
  const CH = [], dusts = [], sparks = [];
  function burstChips(x, y, z, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      if (CH.length >= MAXC) CH.shift();
      const a = Math.random() * Math.PI * 2;
      CH.push({ x, y, z, vx: Math.cos(a) * 1.1 * power * Math.random(), vy: (0.2 + Math.random() * 1.3) * power, vz: (0.4 + Math.random() * 1.6) * power, life: 2.5 + Math.random(), s: 0.4 + Math.random() * 1.5 * (0.5 + power * 0.5), rx: Math.random() * 6, color });
    }
  }
  function puff(x, y, z, n = 3, size = 0.35) {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWMAP, color: 0x8a8070, transparent: true, opacity: 0.35, depthWrite: false }));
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
      sparks.push({ sp, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2 + 0.6, vz: 0.6 + Math.random(), life: 0.25 + Math.random() * 0.3 });
    }
  }
  function stepFx(dt) {
    for (const p of CH) {
      p.vy -= 6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += dt * 9;
      if (p.y < floorY) { p.y = floorY; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.life -= dt;
    }
    for (let i = CH.length - 1; i >= 0; i--) if (CH[i].life <= 0) CH.splice(i, 1);
    for (let i = 0; i < MAXC; i++) {
      const p = CH[i];
      if (p) {
        const s = p.s * Math.min(1, p.life * 2);
        tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.setFromEuler(tmpE.set(p.rx, p.rx * 0.7, 0)), tmpS.set(s, s * 0.8, s));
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
      d.sp.material.opacity = 0.35 * Math.max(0, d.life / d.max);
      if (d.life <= 0) { scene.remove(d.sp); d.sp.material.dispose(); dusts.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      p.vy -= 5 * dt;
      p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.position.z += p.vz * dt;
      if (p.life <= 0) { scene.remove(p.sp); p.sp.material.dispose(); sparks.splice(i, 1); }
    }
  }

  // ---- 곡괭이·쇠지레 ----
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8478, metalness: 0.9, roughness: 0.35, normalMap: T.metal.nor, roughnessMap: T.metal.arm });
  const handleMat = W('planks', 0x9a7050, 2.5);
  const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
  // 곡괭이: 손(pickRoot 원점)에서 자루가 +y로 뻗고, 머리의 뾰족한 끝이 -z(바위 쪽)를 향한다.
  // pickArm을 x축으로 돌려 치켜들고(θ 작게) 내려친다(θ = HIT). 내려친 순간 끝이 조준점에 닿도록 손 위치를 정한다.
  const L = 0.8, HIT = 0.55;
  const pickRoot = new THREE.Group(), pickArm = new THREE.Group();
  pickRoot.rotation.set(0, 1.0, 0.15);   // 오른쪽 앞에서 비스듬히 휘두른다 (머리 옆모습이 보이게)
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
  const TIP = new THREE.Vector3(0, L - 0.11, -0.36);
  pickArm.rotation.x = -HIT;
  pickRoot.updateMatrixWorld(true);
  const TIP_OFF = pickArm.localToWorld(TIP.clone());   // 손 → 끝 (내려친 순간)
  let theta = HIT - 0.5;
  const hands = new THREE.Vector3(), handsWant = new THREE.Vector3();
  let handsSnap = true;
  const bar = new THREE.Group();
  bar.add(mk(new THREE.CylinderGeometry(0.012, 0.014, 0.9, 8), steel, 0, 0.45, 0), mk(new THREE.BoxGeometry(0.03, 0.06, 0.012), steel, 0, 0.01, 0));
  bar.visible = false;
  scene.add(bar);
  let swing = null;   // { t, at, th0, r, hit }

  // ---- 조준 고리 (내려칠 자리와 파일 넓이) ----
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.7, depthWrite: false, depthTest: false, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 48), ringMat);
  ring.renderOrder = 6;
  const dotM = new THREE.Mesh(new THREE.CircleGeometry(0.01, 16), ringMat);
  dotM.renderOrder = 6;
  scene.add(ring, dotM);

  // ---- 원석 덩이 ----
  function makeLump(l, k, r) {
    const o = ORES[oreType], item = ITEMS[o.item];
    const g = new THREE.Group();
    const mat = o.glow
      ? new THREE.MeshStandardMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.93 })
      : new THREE.MeshStandardMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 0.04, metalness: 0.92, roughness: 0.34, normalMap: T.metal.nor });
    const bedMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.rock).lerp(new THREE.Color(item.color), 0.25).multiplyScalar(0.7), roughness: 0.75, metalness: 0.3, normalMap: T.rock.nor });
    // 몸통: 일그러진 둥근 혹
    const body = new THREE.IcosahedronGeometry(1, 3);
    const p = body.attributes.position, ph = r() * 6;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const f = 1 + Math.sin(x * 5 + ph) * Math.cos(y * 4 + ph) * 0.08 + Math.sin(z * 7 + ph * 2) * 0.05;
      p.setXYZ(i, x * f, y * f, z * f);
    }
    body.computeVertexNormals();
    const core = new THREE.Mesh(body, o.glow ? bedMat : mat);
    core.scale.set(l.r * 1.03, l.r * 1.03, l.top * 1.06);
    core.castShadow = core.receiveShadow = true;
    g.add(core);
    const surf = (d) => l.top * Math.sqrt(Math.max(0, 1 - (d / l.r) ** 2));
    if (o.glow) {
      // 혹 위로 결정이 돋는다
      const nn = 6 + Math.floor(r() * 4);
      for (let j = 0; j < nn; j++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * l.r * 0.7;
        const hgt = l.r * (0.5 + r() * 0.7);
        const c = mk(new THREE.CylinderGeometry(0, l.r * (0.14 + r() * 0.08), hgt, 6), mat);
        c.position.set(Math.cos(a) * d, Math.sin(a) * d, surf(d) * 0.8 + hgt * 0.3);
        c.rotation.set(Math.PI / 2 - (Math.sin(a) * d / l.r) * 0.9 + (r() - 0.5) * 0.4, 0, -(Math.cos(a) * d / l.r) * 0.9);
        g.add(c);
      }
    } else {
      // 겉에 붙은 작은 알갱이
      const nn = 7 + Math.floor(r() * 5);
      for (let j = 0; j < nn; j++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * l.r * 0.85;
        const c = mk(new THREE.DodecahedronGeometry(l.r * (0.18 + r() * 0.16), 1), mat);
        c.position.set(Math.cos(a) * d, Math.sin(a) * d, surf(d) * 0.95);
        c.scale.set(1.3, 1, 0.6);
        c.rotation.set(r() * 3, r() * 3, r() * 3);
        g.add(c);
      }
    }
    const halo = glowSprite(item.color, l.r * 4, 0);
    halo.position.z = l.top + 0.05;
    g.add(halo);
    g.position.set(X(l.x), Y(l.y), 0);
    g.userData = { mat, halo, fly: l.got ? 9 : -1, dmg: -1, k, home: g.position.clone() };
    if (l.got) g.visible = false;
    return g;
  }

  // 암벽 재질: 삼면 투영 바위 + 깎인 자리(aCut)는 풍화 색을 벗겨 밝은 회색 속살이 드러난다
  let rockMatC = null;
  function rockMat() {
    if (rockMatC) return rockMatC;
    const m = TP('rock', 0xffffff, 0.48, { vertexColors: true }, 1.4);
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      prev(sh);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aCut; varying float vCut;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vCut;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float cutL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(cutL) * vec3(1.05, 1.02, 0.98) * 1.2, vCut * 0.75);`);
    };
    m.customProgramCacheKey = () => 'tpcut';
    return (rockMatC = m);
  }

  // ---- 한 면 짓기 ----
  function build(view) {
    face = view.face; nodeId = view.id; oreType = view.type;
    while (root.children.length) {
      const c = root.children.pop();
      c.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
    }
    if (!t0Of.has(face)) t0Of.set(face, face.t.slice());
    t0 = t0Of.get(face);
    noiseFn = noise2(hash(nodeId, 377));
    const r = rng(hash(nodeId, 913));
    // 둘레 바위 (갱도 벽) — 면 가장자리를 바깥에서 감싼다
    const frameMat = W('rock', 0xa09080, 0.9, {}, 1.5);
    const rock = (x, y, rad, z) => {
      const g = new THREE.IcosahedronGeometry(rad, 3);
      const pp = g.attributes.position, ph = r() * 6;
      for (let k = 0; k < pp.count; k++) { const f = 1 + Math.sin(pp.getX(k) * 9 + ph) * Math.cos(pp.getY(k) * 7 + ph) * 0.12; pp.setXYZ(k, pp.getX(k) * f, pp.getY(k) * f, pp.getZ(k) * f); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, frameMat);
      m.position.set(x, y, z);
      m.scale.set(1, 1, 0.75);
      m.castShadow = m.receiveShadow = true;
      root.add(m);
    };
    for (let x = -Wd / 2 - 0.2; x <= Wd / 2 + 0.3; x += 0.4) {
      const rad = 0.26 + r() * 0.2;
      rock(x + (r() - 0.5) * 0.1, Hd / 2 + rad * 0.72, rad, 0.05 + r() * 0.15);
      rock(x + (r() - 0.5) * 0.1, -Hd / 2 - rad * 0.75, rad * 0.85, 0.05 + r() * 0.1);
    }
    for (let y = -Hd / 2; y <= Hd / 2 + 0.2; y += 0.4) for (const side of [-1, 1]) {
      const rad = 0.28 + r() * 0.2;
      rock(side * (Wd / 2 + rad * 0.72), y + (r() - 0.5) * 0.1, rad, 0.05 + r() * 0.15);
    }
    // 바닥
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), W('trail', 0xa89888, 1.3, {}, 1.3));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, floorY - 0.02, 1.8);
    floor.receiveShadow = true;
    root.add(floor);
    // 원석 덩이 (바위 속에 묻혀 있다)
    lumps = face.lumps.map((l, k) => { const g = makeLump(l, k, r); root.add(g); return g; });
    // 암벽 면
    const geo = new THREE.PlaneGeometry(Wd + 0.3, Hd + 0.3, SX, SY);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    geo.setAttribute('aCut', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    rockMesh = new THREE.Mesh(geo, rockMat());
    rockMesh.castShadow = rockMesh.receiveShadow = true;
    root.add(rockMesh);
    reshape();
  }

  // 두께에 맞춰 면 모양·색을 다시 만든다
  const cWeather = new THREE.Color(0xb49c80), cFresh = new THREE.Color(0xe0dcd6), cOre = new THREE.Color(), cStain = new THREE.Color();
  function reshape() {
    const o = ORES[oreType];
    cOre.set(ITEMS[o.item].color);
    cStain.set(o.stain);
    const pos = rockMesh.geometry.attributes.position, col = rockMesh.geometry.attributes.color, cutA = rockMesh.geometry.attributes.aCut;
    const hw = (Wd + 0.3) / 2, hh = (Hd + 0.3) / 2;
    for (let i = 0; i < pos.count; i++) {
      const ix = i % (SX + 1), iy = (i / (SX + 1)) | 0;
      const x = (ix / SX) * (Wd + 0.3) - 0.15, y = (iy / SY) * (Hd + 0.3) - 0.15;
      const edge = ix === 0 || iy === 0 || ix === SX || iy === SY;
      const t = sampleT(x, y), [fl, , rel] = floorOf(x, y);
      const above = t - fl;
      const n = noiseFn(x, y);
      const big = noiseFn(x * 0.31 + 5, y * 0.31 + 9);
      const z = edge ? 0.05 : t + (n * 0.02 + big * 0.03) * Math.min(1, above / 0.05);
      pos.setXYZ(i, -hw + (ix / SX) * hw * 2, hh - (iy / SY) * hh * 2, z);
      // 색: 겉은 풍화된 황갈색, 깎인 자리는 회색, 원석 둘레는 광물 얼룩, 얇을수록 원석 빛이 비친다
      const cut = Math.min(1, Math.max(0, (bilinear(t0, x, y) - t) / 0.02));
      const deep = Math.max(0, bilinear(t0, x, y) - t);
      cutA.setX(i, cut);
      tmpC.copy(cWeather).lerp(cFresh, cut).multiplyScalar(1 - Math.min(0.4, deep * 2));   // 깎인 자리는 밝고, 깊을수록 그늘
      if (rel < 1.6) tmpC.lerp(cStain, Math.min(1, (1 - rel / 1.6) * 1.3) * (0.6 + 0.4 * Math.max(0, noiseFn(x * 2.3, y * 2.3) * 2)));
      if (rel < 1) tmpC.lerp(cOre, Math.max(0, 1 - above / 0.09) * 0.45);
      tmpC.multiplyScalar(0.85 + n * 0.5 + big * 0.35);
      col.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    cutA.needsUpdate = true;
    rockMesh.geometry.computeVertexNormals();
    rockMesh.geometry.computeBoundingSphere();
  }

  // ---- 화면 맞추기 ----
  let aspect = 1;
  function fit() {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.userData.dist = Math.max((Hd / 2 + 0.55) / t, (Wd / 2 + (aspect < 1 ? 0.02 : 0.35)) / (t * aspect));
  }
  const surfaceZ = (x, y) => (face ? Math.max(sampleT(x, y), floorOf(x, y)[0]) : 0.3);

  function render(view, dt) {
    time += dt;
    if (view && view.face !== face) build(view);
    if (!face) return;
    if (dirtyAt >= 0 && time >= dirtyAt) { dirtyAt = -1; reshape(); }
    const pry = view && view.pry;
    // 원석 상태
    face.lumps.forEach((l, k) => {
      const g = lumps[k], u = g.userData;
      if (u.dmg !== l.dmg) {
        u.dmg = l.dmg;
        u.mat.color.set(ITEMS[ORES[oreType].item].color).multiplyScalar(Math.max(0.35, 1 - l.dmg * 0.22));
        u.mat.roughness = Math.min(0.9, (ORES[oreType].glow ? 0.12 : 0.34) + l.dmg * 0.18);
      }
      if (l.got && u.fly < 0) u.fly = 0;
      if (u.fly >= 0 && u.fly < 9) {
        // 떼어낸 원석이 빠져나와 앞으로 떠오른다
        u.fly += dt;
        const e = Math.min(1, u.fly / 1.1);
        g.position.set(u.home.x * (1 - e * 0.8), u.home.y * (1 - e * 0.6) + e * 0.25, e * 1.5);
        g.rotation.y = e * 2.5;
        u.halo.material.opacity = 0.2 + e * 0.5;
        if (u.fly > 1.8) { g.visible = false; u.fly = 9; }
        return;
      }
      // 드러나 흔들리는 원석은 빛난다
      u.halo.material.opacity = l.loose ? 0.25 + Math.sin(time * 4 + k) * 0.12 : l.exposed * 0.12;
      const mine = pry && pry.k === k;
      const jit = mine ? pry.p * 0.008 : 0;
      g.position.set(u.home.x + (Math.random() - 0.5) * jit, u.home.y + (Math.random() - 0.5) * jit, mine ? pry.p * 0.02 : 0);
    });
    // 얇게 덮인 원석 위가 가끔 반짝인다
    if (Math.random() < dt * 1.5) {
      const l = face.lumps[Math.floor(Math.random() * face.lumps.length)];
      if (l && !l.got) {
        const a = Math.random() * 6.3, d = Math.random() * l.r * 0.8, x = l.x + Math.cos(a) * d, y = l.y + Math.sin(a) * d;
        if (sampleT(x, y) - floorOf(x, y)[0] < 0.05) spark(X(x), Y(y), surfaceZ(x, y) + 0.01, ITEMS[ORES[oreType].item].color, 1);
      }
    }
    stepFx(dt);
    if (ending > 0) ending -= dt;

    // 조준 고리
    const showAim = aim && !ending && !pry;
    ring.visible = dotM.visible = !!showAim;
    if (showAim) {
      const z = surfaceZ(aim.x, aim.y) + 0.015;
      ring.position.set(X(aim.x), Y(aim.y), z);
      ring.scale.setScalar(0.07 + 0.07 * aim.power);
      dotM.position.set(X(aim.x), Y(aim.y), z + 0.001);
      ringMat.color.set(aim.over ? 0xff5040 : aim.held ? 0xffb060 : 0xffe8c0);
      ringMat.opacity = aim.held ? 0.85 : 0.5;
    }
    // 곡괭이: 늘 손에 들고 있다. 누르는 동안 치켜들고, 놓으면 내려친다
    const tgt = swing ? swing.at : tmpS.set(X(aim ? aim.x : Wd / 2), Y(aim ? aim.y : Hd / 2 + 0.3), aim ? surfaceZ(aim.x, aim.y) : 0.3);
    const held = aim && aim.held && !pry;
    if (swing) {
      swing.t += dt;
      const u = swing.t, T1 = 0.11;
      if (u < T1) theta = swing.th0 + (HIT - swing.th0) * (u / T1) ** 2;
      else {
        if (!swing.hit) { swing.hit = true; impact(swing); }
        theta = HIT - 0.22 * Math.sin(Math.min(1, (u - T1) / 0.3) * Math.PI * 0.5);
      }
      handsWant.copy(swing.at).sub(TIP_OFF);
      hands.copy(handsWant);
      if (u > 0.42) swing = null;
    } else {
      const want = held ? HIT - 0.75 - aim.power * 1.0 : HIT - 0.5;
      theta += (want - theta) * Math.min(1, dt * 9);
      handsWant.copy(tgt).sub(TIP_OFF).add(pry ? tmpV.set(0.3, -0.9, 0.4) : held ? tmpV.set(0, -0.02, 0.05) : tmpV.set(0.08, -0.12, 0.2));
      if (handsSnap) { hands.copy(handsWant); handsSnap = false; }
      hands.lerp(handsWant, Math.min(1, dt * 10));
    }
    const tr = held && !swing ? aim.shake || 0 : 0;
    pickRoot.position.copy(hands).add(tmpV.set(tr * (Math.random() - 0.5), tr * (Math.random() - 0.5), 0));
    pickArm.rotation.x = -theta;
    pickRoot.visible = !ending;
    // 쇠지레
    bar.visible = !!pry && !ending;
    if (pry) {
      const l = face.lumps[pry.k];
      // 원석 아래 틈에 끝을 걸고, 자루는 앞쪽 아래로 뻗어 나온다
      bar.position.set(X(l.x) + l.r * 0.3, Y(l.y) - l.r * 0.85, l.top * 0.4);
      bar.rotation.set(Math.PI - 1.05 + pry.p * 0.25, 0, 0.45);
      if (pry.p > 0.7) shake = Math.max(shake, (pry.p - 0.7) * 0.6);
    }
    // 등불 흔들림
    lamp.intensity = 16 * (0.86 + Math.sin(time * 11) * 0.06 + Math.sin(time * 6.3) * 0.06);
    const dist = camera.userData.dist || 5;
    lamp.position.set(-Wd / 2 + 0.2, Hd / 2 + 0.15, 1.9);
    lampGlow.position.copy(lamp.position);
    shake = Math.max(0, shake - dt * 3);
    const sh = shake * 0.03;
    camera.position.set(Math.sin(time * 0.4) * 0.04 + (Math.random() - 0.5) * sh, 0.2 + Math.sin(time * 0.3) * 0.03 + (Math.random() - 0.5) * sh, 0.35 + dist);
    camera.lookAt(0, -0.05, 0.2);
    scene.environment = getEnv();
    composer.render(dt);
  }

  // 곡괭이가 바위에 닿는 순간
  function impact(sw) {
    const r = sw.r, p = sw.at, o = ORES[oreType], oc = ITEMS[o.item].color;
    dirtyAt = time;
    const n = Math.min(48, Math.round(4 + r.removed * 70));
    burstChips(p.x, p.y, p.z, 0x8a8478, n, 0.5 + r.power * 0.7);
    if (n > 10) burstChips(p.x, p.y, p.z, 0xb49c80, Math.round(n / 3), 0.6 + r.power * 0.5);
    puff(p.x, p.y, p.z, 1 + Math.round(r.power * 3), 0.2 + r.power * 0.4);
    if (r.oreHit) { spark(p.x, p.y, p.z, oc, 3 + Math.round(r.power * 6)); burstChips(p.x, p.y, p.z, oc, 2, 0.4); }
    if (o.hard > 1.5 && r.power > 0.6) spark(p.x, p.y, p.z, 0xffc070, 4);
    for (const k of r.damaged || []) {
      const l = face.lumps[k];
      spark(X(l.x), Y(l.y), l.top, oc, 12);
      burstChips(X(l.x), Y(l.y), l.top, oc, 6, 0.7);
    }
    shake = Math.max(shake, 0.15 + r.power * 0.6);
  }

  // sim 결과를 보인다 (내려치기·떼어내기)
  function onHit(r) {
    if (!face || !r) return;
    if (r.type === 'hit') {
      swing = { t: 0, at: new THREE.Vector3(X(r.x), Y(r.y), surfaceZ(r.x, r.y)), th0: Math.min(theta, HIT - 0.6), r, hit: false };
      dirtyAt = time + 1;   // 맞는 순간(impact)에 다시 깎는다
    } else if (r.type === 'got') {
      const l = face.lumps[r.k], c = ITEMS[ORES[oreType].item].color;
      spark(X(l.x), Y(l.y), l.top + 0.05, c, 18);
      spark(X(l.x), Y(l.y), l.top + 0.05, 0xfff0c0, 10);
      burstChips(X(l.x), Y(l.y), l.top, 0x8a8478, 14, 0.6);
      puff(X(l.x), Y(l.y), l.top, 3, 0.4);
      if (r.snapped || r.quality >= 2) burstChips(X(l.x), Y(l.y), l.top, c, 10, 0.8);
      shake = Math.max(shake, r.snapped ? 0.7 : 0.3);
      dirtyAt = time + 0.05;
      if (r.done) ending = 2.2;
    }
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
    start(view) { active = true; ending = 0; swing = null; theta = HIT - 0.5; handsSnap = true; aim = null; face = null; build(view); fit(); shake = 0.2; },
    stop() { active = false; ending = 0; aim = null; },
    faceAt,
    setAim(a) { aim = a; },
    get active() { return active; },
    get ending() { return ending; },
  };
}
