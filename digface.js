// 의식주 — 채굴 근접 화면: 암벽 한 면을 눈앞에서 한 겹씩 깎는다 (그리기만, 상태는 읽기만)
// 칸 = 암층 덩어리 기둥, 맨 아래에 원석이 묻혀 있다. 도구가 실제로 칸을 내려치고 돌조각·먼지가 튄다.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ITEMS, ORES } from './data.mjs';
import { rng, hash } from './world.mjs';

const CS = 0.34;   // 칸 너비
const LT = 0.12;   // 암층 한 겹 두께

function rockBox(seed) {
  const g = new THREE.BoxGeometry(CS * 0.97, CS * 0.97, LT * 1.1, 4, 4, 2);
  const p = g.attributes.position, r = rng(seed), v = new THREE.Vector3(), seen = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!seen.has(k)) seen.set(k, [(r() - 0.5) * 0.035, (r() - 0.5) * 0.035, (r() - 0.5) * 0.05 + (v.z > 0 ? (r() - 0.3) * 0.04 : 0)]);
    const d = seen.get(k);
    p.setXYZ(i, v.x + d[0], v.y + d[1], v.z + d[2]);
  }
  g.computeVertexNormals();
  return g;
}

function markTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (kind === 'ore') {
    const gr = x.createRadialGradient(32, 32, 4, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,220,120,.35)'); gr.addColorStop(0.5, 'rgba(255,180,60,.2)'); gr.addColorStop(1, 'rgba(255,160,40,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = 'rgba(255,220,140,.8)'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 18, 0, Math.PI * 2); x.stroke();
  } else if (kind === 'near') {
    x.strokeStyle = 'rgba(230,170,80,.75)'; x.lineWidth = 3; x.setLineDash([5, 5]); x.beginPath(); x.arc(32, 32, 18, 0, Math.PI * 2); x.stroke();
  } else {
    x.strokeStyle = 'rgba(200,200,200,.5)'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(22, 22); x.lineTo(42, 42); x.moveTo(42, 22); x.lineTo(22, 42); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createDigFace({ renderer, T, W, B, glowSprite, GradeShader, MOBILE, getEnv }) {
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
  const rim = new THREE.DirectionalLight(0x9ab0d8, 0.5);
  rim.position.set(3, 4, 1.5);
  scene.add(hemi, lamp, rim);
  const lampGlow = glowSprite(0xffa050, 0.5, 0.5);
  scene.add(lampGlow);

  const root = new THREE.Group();
  scene.add(root);
  const tex = { ore: markTexture('ore'), near: markTexture('near'), none: markTexture('none') };
  const markMats = Object.fromEntries(Object.entries(tex).map(([k, t]) => [k, new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })]));
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();

  let face = null, nodeId = null, oreType = null;
  let blocks = null, blockInfo = [], pieces = [], marks = new Map(), frame = [];
  let active = false, ending = 0, endKind = '', time = 0, shake = 0, stabShown = 0;
  let hover = null, tool = 'chisel';
  const Wd = () => face.w * CS, Hd = () => face.h * CS;
  const cellPos = (i, k) => tmpV.set(((i % face.w) - (face.w - 1) / 2) * CS, ((face.h - 1) / 2 - ((i / face.w) | 0)) * CS, LT * (k + 0.5));
  const topZ = (i) => face.cells[i].d * LT;

  // ---- 돌조각·먼지·불똥 ----
  const MAXC = 260;
  const chips = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.022, 0), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), MAXC);
  chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chips.frustumCulled = false;
  chips.castShadow = true;
  for (let i = 0; i < MAXC; i++) chips.setColorAt(i, tmpC.set(0xffffff));
  scene.add(chips);
  const GLOWMAP = glowSprite(0xffffff, 1).material.map;
  const CH = [];
  const dusts = [];
  const sparks = [];
  const floorY = -1.35;
  function burstChips(x, y, z, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      if (CH.length >= MAXC) CH.shift();
      const a = Math.random() * Math.PI * 2;
      CH.push({ x, y, z, vx: Math.cos(a) * 0.9 * power * Math.random(), vy: (0.3 + Math.random() * 1.4) * power, vz: (0.4 + Math.random() * 1.6) * power, life: 2.5 + Math.random(), s: 0.5 + Math.random() * 1.6, rx: Math.random() * 6, color });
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
        tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.setFromEuler(tmpE.set(p.rx, p.rx * 0.7, 0)), tmpS.set(s, s, s));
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

  // ---- 도구 모델 ----
  const tools = {};
  {
    const handle = W('planks', 0x9a7050, 2.5);
    const steel = new THREE.MeshStandardMaterial({ color: 0x8a8478, metalness: 0.9, roughness: 0.35, normalMap: T.metal.nor, roughnessMap: T.metal.arm });
    const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
    // 곡괭이: 끝(0,0,0)이 칸에 닿는다. 자루는 +y·+z 쪽으로
    const pick = new THREE.Group();
    const ph = new THREE.Group();
    ph.add(mk(new THREE.BoxGeometry(0.06, 0.07, 0.08), steel));
    for (const s of [-1, 1]) { const a = mk(new THREE.ConeGeometry(0.03, 0.28, 8), steel, s * 0.15, 0, 0); a.rotation.z = -s * (Math.PI / 2 - 0.2); ph.add(a); }
    ph.position.set(0.28, 0.03, 0);
    pick.add(ph);
    const pickHandle = mk(new THREE.CylinderGeometry(0.018, 0.024, 0.9, 10), handle, 0.28, 0.48, 0);
    pick.add(pickHandle);
    tools.pick = pick;
    // 정과 망치
    const chisel = new THREE.Group();
    const ch = mk(new THREE.CylinderGeometry(0.014, 0.018, 0.26, 8), steel, 0, 0, 0.13);
    ch.rotation.x = Math.PI / 2;
    const tip = mk(new THREE.ConeGeometry(0.014, 0.05, 8), steel, 0, 0, -0.02);
    tip.rotation.x = -Math.PI / 2;
    chisel.add(ch, tip);
    const hammer = new THREE.Group();
    hammer.add(mk(new THREE.BoxGeometry(0.05, 0.05, 0.12), steel));
    hammer.add(mk(new THREE.CylinderGeometry(0.012, 0.015, 0.34, 8), handle, 0, -0.18, 0));
    hammer.position.set(0, 0.0, 0.32);
    chisel.add(hammer);
    chisel.userData.hammer = hammer;
    tools.chisel = chisel;
    // 두드리기: 망치만
    const tap = new THREE.Group();
    const th = hammer.clone();
    th.position.set(0, 0, 0.06);
    tap.add(th);
    tools.tap = tap;
    for (const t of Object.values(tools)) { t.visible = false; scene.add(t); }
  }
  let swing = null;   // { tool, t, at: Vector3 }

  // ---- 고른 칸 표시 ----
  const hoverMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false });
  const hoverMeshes = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(CS * 0.92, CS * 0.92), hoverMat); m.visible = false; m.renderOrder = 5; scene.add(m); return m; });
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(CS * 0.95, CS * 0.95)), new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.8, toneMapped: false }));
  edge.visible = false;
  scene.add(edge);

  // ---- 한 면 짓기 ----
  function build(view) {
    face = view.face; nodeId = view.id; oreType = view.type;
    while (root.children.length) {
      const c = root.children.pop();
      c.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
    }
    marks.clear();
    const o = ORES[oreType], item = ITEMS[o.item];
    const r = rng(hash(nodeId, 913));
    const w = face.w, h = face.h, D = face.D;
    // 뒤 암반
    const back = new THREE.Mesh(new THREE.BoxGeometry(Wd() + 0.5, Hd() + 0.5, 0.4), W('rock', 0x6a6460, 1.6, {}, 1.4));
    back.position.z = -0.2;
    back.receiveShadow = true;
    root.add(back);
    // 둘레 바위 (갱도 벽)
    const frameMat = W('rock', 0xa09080, 0.9, {}, 1.5);
    const rock = (x, y, rad, z) => {
      const g = new THREE.IcosahedronGeometry(rad, 3);
      const pp = g.attributes.position, ph = r() * 6;
      for (let k = 0; k < pp.count; k++) { const f = 1 + Math.sin(pp.getX(k) * 9 + ph) * Math.cos(pp.getY(k) * 7 + ph) * 0.12; pp.setXYZ(k, pp.getX(k) * f, pp.getY(k) * f, pp.getZ(k) * f); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, frameMat);
      m.position.set(x, y, z);
      m.scale.set(1, 1, 0.7);
      m.castShadow = m.receiveShadow = true;
      root.add(m);
    };
    // 면 둘레를 바깥에서 감싼다 (칸을 가리지 않게)
    for (let x = -Wd() / 2 - 0.2; x <= Wd() / 2 + 0.3; x += 0.42) {
      const rad = 0.28 + r() * 0.2;
      rock(x + (r() - 0.5) * 0.1, Hd() / 2 + rad * 0.9, rad, -0.05 + r() * 0.15);
      if (r() < 0.7) rock(x + (r() - 0.5) * 0.1, -Hd() / 2 - rad * 0.95, rad * 0.8, -0.05 + r() * 0.1);
    }
    for (let y = -Hd() / 2; y <= Hd() / 2 + 0.2; y += 0.42) for (const side of [-1, 1]) {
      const rad = 0.3 + r() * 0.22;
      rock(side * (Wd() / 2 + rad * 0.9), y + (r() - 0.5) * 0.1, rad, -0.05 + r() * 0.15);
    }
    // 바닥
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), W('trail', 0xa89888, 1.3, {}, 1.3));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, floorY - 0.02, 1.8);
    floor.receiveShadow = true;
    root.add(floor);
    // 원석: 맨 아래 칸 속에 박힌 덩이들
    pieces = face.pieces.map((pc, k) => {
      const g = new THREE.Group();
      const metal = !o.glow;
      const mat = o.glow
        ? new THREE.MeshStandardMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.92 })
        : new THREE.MeshStandardMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 0.05, metalness: 0.95, roughness: 0.32, normalMap: T.metal.nor });
      const bed = new THREE.MeshStandardMaterial({ color: new THREE.Color(item.color).multiplyScalar(0.35), roughness: 0.7, metalness: 0.4, normalMap: T.rock.nor });
      for (const c of pc.cells) {
        const p = cellPos(c, 0).clone();
        const plate = new THREE.Mesh(new THREE.BoxGeometry(CS * 0.98, CS * 0.98, 0.02), bed);
        plate.position.set(p.x, p.y, 0.012);
        plate.receiveShadow = true;
        plate.userData.plate = true;
        g.add(plate);
        const nn = metal ? 5 + Math.floor(r() * 3) : 4 + Math.floor(r() * 2);
        for (let j = 0; j < nn; j++) {
          const geo = metal ? new THREE.DodecahedronGeometry(0.035 + r() * 0.03, 1) : new THREE.CylinderGeometry(0, 0.03 + r() * 0.015, 0.12 + r() * 0.08, 6);
          const m = new THREE.Mesh(geo, mat);
          m.position.set(p.x + (r() - 0.5) * CS * 0.7, p.y + (r() - 0.5) * CS * 0.7, 0.03 + r() * 0.03);
          if (metal) { m.scale.set(1.3, 1, 0.7); m.rotation.set(r() * 3, r() * 3, r() * 3); }
          else { m.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8); }
          m.castShadow = true;
          g.add(m);
        }
      }
      const halo = glowSprite(item.color, 0.3 + pc.cells.length * 0.12, o.glow ? 0.25 : 0.08);
      const cxy = pc.cells.reduce((a, c) => a.add(cellPos(c, 0)), new THREE.Vector3()).multiplyScalar(1 / pc.cells.length);
      halo.position.set(cxy.x, cxy.y, 0.08);
      g.add(halo);
      g.userData = { mat, halo, center: cxy.clone(), fly: pc.got ? 9 : -1, dmg: -1 };
      if (pc.got) g.visible = false;
      root.add(g);
      return g;
    });
    // 암층 덩어리: 칸마다 D겹
    const geo = rockBox(nodeId);
    blocks = new THREE.InstancedMesh(geo, W('rock', 0xffffff, 1.5, {}, 1.6), w * h * D);
    blocks.castShadow = blocks.receiveShadow = true;
    blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    blockInfo = [];
    const weathered = new THREE.Color(0xb89a7a), bed = new THREE.Color(o.rock).lerp(new THREE.Color(0xa8a090), 0.55), hardC = new THREE.Color(0x707680);
    for (let i = 0; i < w * h; i++) for (let k = 0; k < D; k++) {
      const top = k === D - 1;
      const base = (top ? weathered : face.cells[i].hard ? hardC : bed).clone().multiplyScalar(0.8 + r() * 0.3);
      blockInfo.push({ i, k, base, rot: (r() - 0.5) * 0.12, s: 1, fall: null });
      blocks.setColorAt(i * D + k, base);
    }
    root.add(blocks);
    stabShown = face.stab;
    sync(true);
  }

  // 상태와 모양 맞추기
  function sync(force = false) {
    const D = face.D;
    for (let n = 0; n < blockInfo.length; n++) {
      const b = blockInfo[n];
      const c = face.cells[b.i];
      const want = b.k < c.d ? 1 : 0;
      if (b.fall) continue;
      if (!force && b.s === want) continue;
      if (want === 0 && b.s > 0 && !force) {
        // 방금 떨어져 나간 덩어리: 앞으로 굴러 떨어진다
        const p = cellPos(b.i, b.k);
        b.fall = { x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 0.6, vy: 0.4 + Math.random() * 0.5, vz: 0.8 + Math.random() * 0.8, r: 0, life: 1.4 };
        continue;
      }
      b.s = want;
      tmpM.compose(cellPos(b.i, b.k), tmpQ.setFromEuler(tmpE.set(0, 0, b.rot)), tmpS.setScalar(want));
      blocks.setMatrixAt(n, tmpM);
    }
    // 금 간 덩어리는 어둡게
    for (let n = 0; n < blockInfo.length; n++) {
      const b = blockInfo[n], c = face.cells[b.i];
      const full = b.k === D - 1 ? 1 : ORES[oreType].rockHp * (c.hard ? 2 : 1);
      const cracked = b.k === c.d - 1 && c.hp > 0 && c.hp < full;
      blocks.setColorAt(n, tmpC.copy(b.base).multiplyScalar(cracked ? 0.55 + 0.35 * (c.hp / full) : 1));
    }
    blocks.instanceMatrix.needsUpdate = true;
    blocks.instanceColor.needsUpdate = true;
  }
  function stepBlocks(dt) {
    let dirty = false;
    for (let n = 0; n < blockInfo.length; n++) {
      const b = blockInfo[n];
      if (!b.fall) continue;
      const f = b.fall;
      f.vy -= 6 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.r += dt * 5;
      if (f.y < floorY + 0.05) { f.y = floorY + 0.05; f.vy *= -0.25; f.vx *= 0.5; f.vz *= 0.5; }
      f.life -= dt;
      const sc = Math.max(0, Math.min(1, f.life * 2)) * 0.8;
      tmpM.compose(tmpV.set(f.x, f.y, f.z), tmpQ.setFromEuler(tmpE.set(f.r, f.r * 0.6, b.rot)), tmpS.setScalar(sc));
      blocks.setMatrixAt(n, tmpM);
      dirty = true;
      if (f.life <= 0) { b.fall = null; b.s = 0; tmpM.makeScale(0, 0, 0); blocks.setMatrixAt(n, tmpM); }
    }
    if (dirty) blocks.instanceMatrix.needsUpdate = true;
  }

  function syncMarks() {
    for (const [i, kind] of Object.entries(face.marks)) {
      const idx = Number(i);
      let sp = marks.get(idx);
      if (face.cells[idx].d === 0) { if (sp) { root.remove(sp); marks.delete(idx); } continue; }
      if (!sp || sp.userData.kind !== kind) {
        if (sp) root.remove(sp);
        sp = new THREE.Sprite(markMats[kind]);
        sp.userData.kind = kind;
        sp.scale.setScalar(kind === 'ore' ? CS * 0.9 : CS * 0.7);
        sp.renderOrder = 6;
        root.add(sp);
        marks.set(idx, sp);
      }
      const p = cellPos(idx, 0);
      sp.position.set(p.x, p.y, topZ(idx) + 0.03);
    }
  }

  // ---- 화면 맞추기 ----
  let aspect = 1;
  function fit() {
    if (!face) return;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max((Hd() / 2 + 0.75) / t, (Wd() / 2 + 0.45) / (t * aspect));
    camera.userData.dist = dist;
  }

  function render(view, dt) {
    time += dt;
    if (view && view.face !== face) build(view);
    if (!face) return;
    sync(); syncMarks();
    // 원석 상태
    face.pieces.forEach((pc, k) => {
      const g = pieces[k], u = g.userData;
      if (u.dmg !== pc.dmg) { u.dmg = pc.dmg; u.mat.color.set(ITEMS[ORES[oreType].item].color).multiplyScalar(Math.max(0.35, 1 - pc.dmg * 0.25)); u.mat.roughness = Math.min(0.9, 0.32 + pc.dmg * 0.2); }
      if (pc.got && u.fly < 0) { u.fly = 0; g.children.forEach((c) => { if (c.userData.plate) c.visible = false; }); }
      if (u.fly >= 0 && u.fly < 9) {
        // 다 드러난 원석이 빠져나와 앞으로 떠오른다
        u.fly += dt;
        const e = Math.min(1, u.fly / 1.1);
        g.position.set(-u.center.x * e * 0.8, -u.center.y * e * 0.6 + e * 0.25, e * 1.6);
        g.rotation.y = e * 2.5;
        u.halo.material.opacity = 0.2 + e * 0.5;
        if (u.fly > 1.8) { g.visible = false; u.fly = 9; }
      }
    });
    stepBlocks(dt);
    stepFx(dt);
    // 균열이 쌓이면 위에서 잔돌이 떨어지고 화면이 떨린다
    stabShown += (face.stab - stabShown) * Math.min(1, dt * 4);
    const st = stabShown / 100;
    if (st > 0.5 && Math.random() < dt * (st - 0.45) * 8) {
      burstChips((Math.random() - 0.5) * Wd(), Hd() / 2 + 0.1, D() * LT + 0.1, 0x8a8070, 2 + Math.floor(st * 4), 0.3);
      if (st > 0.7) puff((Math.random() - 0.5) * Wd(), Hd() / 2, D() * LT, 1, 0.3);
    }
    // 얇게 덮인 원석 위가 가끔 반짝인다
    if (Math.random() < dt * 1.2) {
      const cand = [];
      face.pieces.forEach((pc) => { if (!pc.got) for (const c of pc.cells) if (face.cells[c].d === 1) cand.push(c); });
      if (cand.length) {
        const c = cand[Math.floor(Math.random() * cand.length)], p = cellPos(c, 0);
        spark(p.x + (Math.random() - 0.5) * CS * 0.6, p.y + (Math.random() - 0.5) * CS * 0.6, topZ(c) + 0.01, ITEMS[ORES[oreType].item].color, 1);
      }
    }
    // 무너짐
    if (ending > 0) {
      ending -= dt;
      if (endKind === 'collapse') shake = Math.max(shake, 0.6);
    }
    // 고른 칸
    const showHover = hover && !ending;
    const area = showHover ? (tool === 'pick' ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) : [];
    hoverMat.color.set(tool === 'pick' ? 0xff9a60 : tool === 'chisel' ? 0xffe0a0 : 0xa0d0ff);
    hoverMeshes.forEach((m, k) => {
      const a = area[k];
      if (!a) { m.visible = false; return; }
      const x = hover.x + a[0], y = hover.y + a[1];
      if (x < 0 || y < 0 || x >= face.w || y >= face.h) { m.visible = false; return; }
      const i = y * face.w + x, p = cellPos(i, 0);
      m.visible = true;
      m.position.set(p.x, p.y, topZ(i) + 0.012);
      hoverMat.opacity = 0.16 + Math.sin(time * 6) * 0.05;
    });
    edge.visible = !!showHover;
    if (showHover) { const i = hover.y * face.w + hover.x, p = cellPos(i, 0); edge.position.set(p.x, p.y, topZ(i) + 0.014); }
    // 도구 휘두르기
    for (const [k, t] of Object.entries(tools)) t.visible = !!swing && swing.tool === k;
    if (swing) {
      swing.t += dt;
      const T0 = swing.tool === 'pick' ? 0.32 : 0.22;
      const u = swing.t / T0;
      const tg = tools[swing.tool];
      const back = u < 0.55 ? 1 - Math.pow(u / 0.55, 2) : Math.min(1, (u - 0.7) / 0.6);
      const lift = Math.max(0, back);
      tg.position.copy(swing.at).add(tmpV.set(0.25 * lift, 0.35 * lift, 0.25 + 0.6 * lift));
      if (swing.tool === 'pick') tg.rotation.set(-0.3 - lift * 1.1, -0.35, 0.15);
      else if (swing.tool === 'chisel') {
        tg.rotation.set(0, 0, 0);
        tg.position.copy(swing.at).add(tmpV.set(0, 0, 0.02 + lift * 0.15));
        tg.userData.hammer.position.z = 0.32 + lift * 0.18;
        tg.userData.hammer.rotation.x = -lift * 0.8;
      } else tg.rotation.set(-lift * 0.9, 0, 0);
      if (swing.t > T0 * 1.9) swing = null;
    }
    // 등불 흔들림
    const fl = 0.85 + Math.sin(time * 11) * 0.06 + Math.sin(time * 6.3) * 0.06 + st * Math.sin(time * 37) * 0.1;
    lamp.intensity = 16 * fl;
    const dist = camera.userData.dist || 5;
    lamp.position.set(-Wd() / 2 + 0.1, Hd() / 2 + 0.2, D() * LT + 1.6);
    lampGlow.position.copy(lamp.position);
    shake = Math.max(0, shake - dt * 2.5);
    const sh = shake * 0.03;
    camera.position.set(Math.sin(time * 0.4) * 0.05 + (Math.random() - 0.5) * sh, 0.35 + Math.sin(time * 0.3) * 0.03 + (Math.random() - 0.5) * sh, D() * LT + dist);
    camera.lookAt(0, -0.05, 0);
    scene.environment = getEnv();
    composer.render(dt);
  }
  const D = () => (face ? face.D : 2);

  // 친 결과를 보인다 (sim의 digHit 결과)
  function onHit(r) {
    if (!face || r.type === 'none' || r.type === 'cool') return;
    if (r.x == null) return;
    const i = r.y * face.w + r.x;
    const p = cellPos(i, 0).clone();
    const z = (r.changed && r.changed.includes(i) ? topZ(i) + LT : topZ(i)) + 0.01;
    swing = { tool: r.tool, t: 0, at: new THREE.Vector3(p.x, p.y, z) };
    const delay = r.tool === 'pick' ? 170 : 110;
    setTimeout(() => {
      const col = face.cells[i].d >= face.D - 1 ? 0xa08a70 : 0x8a8478;
      if (r.tool === 'tap') { puff(p.x, p.y, z, 1, 0.15); if (r.mark === 'ore') spark(p.x, p.y, z, 0xffd080, 4); return; }
      if (r.type === 'bare') { spark(p.x, p.y, z, 0xffe0a0, 3); return; }
      const n = r.tool === 'pick' ? 16 + r.layers * 4 : 5 + r.layers * 4;
      burstChips(p.x, p.y, z, col, n, r.tool === 'pick' ? 1 : 0.6);
      puff(p.x, p.y, z, r.tool === 'pick' ? 4 : 1, r.tool === 'pick' ? 0.5 : 0.25);
      if (r.hard) spark(p.x, p.y, z, 0xffc070, 8);
      for (const k of r.damaged || []) {
        const c = pieces[k].userData.center;
        spark(c.x, c.y, 0.1, ITEMS[ORES[oreType].item].color, 10);
        burstChips(c.x, c.y, 0.08, ITEMS[ORES[oreType].item].color, 5, 0.6);
      }
      shake = Math.max(shake, r.tool === 'pick' ? 0.7 : 0.25);
      for (const fd of r.found || []) {
        const c = pieces[fd.piece].userData.center;
        spark(c.x, c.y, 0.12, ITEMS[ORES[oreType].item].color, 20);
        spark(c.x, c.y, 0.12, 0xfff0c0, 12);
      }
    }, delay);
    if (r.collapse) collapse();
    if (r.done) { ending = 2.2; endKind = 'done'; }
  }
  function collapse() {
    ending = 2.0; endKind = 'collapse';
    shake = 1;
    for (const b of blockInfo) {
      if (b.s === 0 || b.fall) continue;
      const p = cellPos(b.i, b.k);
      b.fall = { x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 1.2, vy: Math.random() * 0.6, vz: 0.4 + Math.random() * 1.6, r: 0, life: 1.6 + Math.random() * 0.5 };
    }
    for (let k = 0; k < 10; k++) puff((Math.random() - 0.5) * Wd(), (Math.random() - 0.5) * Hd(), D() * LT, 2, 0.9);
    burstChips(0, Hd() / 2, D() * LT, 0x8a8070, 60, 0.8);
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.02);
  function cellAt(clientX, clientY, rect) {
    if (!face || ending > 0) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = blocks ? ray.intersectObject(blocks) : [];
    let x, y;
    if (hits.length && hits[0].instanceId != null) {
      const b = blockInfo[hits[0].instanceId];
      if (b.fall) return null;
      x = b.i % face.w; y = (b.i / face.w) | 0;
    } else {
      const pt = new THREE.Vector3();
      if (!ray.ray.intersectPlane(plane, pt)) return null;
      x = Math.floor((pt.x + Wd() / 2) / CS); y = Math.floor((Hd() / 2 - pt.y) / CS);
    }
    if (x < 0 || y < 0 || x >= face.w || y >= face.h) return null;
    return { x, y };
  }

  return {
    render,
    onHit,
    resize(w, h) {
      composer.setSize(w, h);
      aspect = w / h;
      camera.aspect = aspect;
      camera.fov = w < h ? 50 : 40;
      // 아래 도구 띠에 가리지 않게 화면을 위로 올린다
      const inset = Math.round(Math.min(h * 0.16, w < h ? 150 : 110));
      camera.setViewOffset(w, h + inset * 2, 0, inset * 2, w, h);
      aspect = w / (h + inset * 2);
      camera.updateProjectionMatrix();
      fit();
    },
    start(view) { active = true; ending = 0; swing = null; face = null; build(view); fit(); shake = 0.3; },
    stop() { active = false; ending = 0; hover = null; },
    cellAt,
    setHover(c) { hover = c; },
    setTool(t) { tool = t; },
    get active() { return active; },
    get ending() { return ending; },
  };
}
