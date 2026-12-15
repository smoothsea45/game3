// 의식주 — 3D 장면. 규칙 좌표 (x, z)를 그대로 월드 좌표로 쓴다.
import * as THREE from './vendor/three.module.js';
import { ITEMS, ORES, MONSTERS } from './data.mjs';
import { rng, hash, isWall } from './world.mjs';

// ---- 재질 ----
const grad = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 160, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const cache = new Map();
function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!cache.has(key)) cache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: grad, ...opts }));
  return cache.get(key);
}
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  rock: new THREE.DodecahedronGeometry(0.42, 0),
  chip: new THREE.OctahedronGeometry(0.12, 0),
  ball: new THREE.SphereGeometry(1, 12, 10),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
};

// ---- 광부 ----
function makeMiner() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = toon(0xf2c8a0), cloth = toon(0x3a6ea8), pants = toon(0x5a4632), boot = toon(0x3a2a1e);
  const legs = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.1, 0.42, 0);
    pivot.add(mesh(new THREE.BoxGeometry(0.13, 0.34, 0.15), pants, 0, -0.17, 0));
    pivot.add(mesh(new THREE.BoxGeometry(0.15, 0.1, 0.22), boot, 0, -0.37, 0.03));
    body.add(pivot);
    return pivot;
  });
  body.add(mesh(new THREE.CapsuleGeometry(0.19, 0.22, 4, 10), cloth, 0, 0.66, 0));
  body.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.26), toon(0x6a4a2a), 0, 0.5, 0)); // 허리띠
  const head = new THREE.Group();
  head.position.y = 1.03;
  head.add(mesh(new THREE.SphereGeometry(0.17, 14, 12), skin));
  const helmet = mesh(new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xf2b630), 0, 0.03, 0);
  head.add(helmet);
  head.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 16), toon(0xe0a020), 0, 0.03, 0.02));
  const lamp = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10), toon(0xfff0b0, { emissive: 0xffe080, emissiveIntensity: 1.5 }), 0, 0.1, 0.17);
  lamp.rotation.x = Math.PI / 2;
  head.add(lamp);
  for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.025, 6, 6), toon(0x222222), s * 0.06, 0.0, 0.155));
  body.add(head);
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.26, 0.82, 0);
    pivot.add(mesh(new THREE.CapsuleGeometry(0.055, 0.22, 3, 6), cloth, 0, -0.15, 0));
    pivot.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), skin, 0, -0.32, 0));
    body.add(pivot);
    return pivot;
  });
  // 곡괭이: 오른손
  const pick = new THREE.Group();
  pick.position.set(0, -0.32, 0.02);
  pick.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6), toon(0x8a5a32), 0, 0, 0.22).rotateX(Math.PI / 2));
  const headMat = toon(0x9aa0a8);
  const pickHead = new THREE.Group();
  pickHead.position.set(0, 0, 0.5);
  const a = mesh(new THREE.ConeGeometry(0.04, 0.3, 5), headMat, 0, 0.13, 0);
  const b = mesh(new THREE.ConeGeometry(0.04, 0.3, 5), headMat, 0, -0.13, 0);
  b.rotation.x = Math.PI;
  pickHead.add(a, b);
  pick.add(pickHead);
  arms[1].add(pick);
  root.userData = { body, legs, arms, pick, headMat, phase: 0, swingT: 1 };
  return root;
}

// ---- 광석 덩이 ----
function makeNode(n) {
  const o = ORES[n.type];
  const item = ITEMS[o.item];
  const r = rng(hash(n.id, 77));
  const g = new THREE.Group();
  const rock = mesh(G.rock, toon(o.rock));
  rock.scale.set(1 + r() * 0.2, 0.75 + r() * 0.3, 1 + r() * 0.2);
  rock.rotation.y = r() * 6;
  rock.position.y = 0.26;
  g.add(rock);
  if (n.type !== 'stone') {
    const chipMat = toon(item.color, o.glow ? { emissive: item.color, emissiveIntensity: 0.9 } : { emissive: item.color, emissiveIntensity: 0.15 });
    const k = 4 + Math.floor(r() * 3);
    for (let i = 0; i < k; i++) {
      const c = mesh(G.chip, chipMat);
      const a = r() * Math.PI * 2, up = 0.15 + r() * 0.35;
      c.position.set(Math.cos(a) * 0.33, up, Math.sin(a) * 0.33);
      const s = o.glow ? 1.2 + r() * 0.8 : 0.8 + r() * 0.5;
      c.scale.set(s * 0.8, s * (o.glow ? 1.8 : 1), s * 0.8);
      c.rotation.set(r(), r(), r());
      g.add(c);
    }
  }
  if (n.big) {
    const chipMat = toon(item.color, { emissive: item.color, emissiveIntensity: 1 });
    for (let i = 0; i < 6; i++) {
      const c = mesh(G.chip, chipMat);
      const a = (i / 6) * Math.PI * 2;
      c.position.set(Math.cos(a) * 0.2, 0.55 + r() * 0.15, Math.sin(a) * 0.2);
      c.scale.set(1, 2.4, 1);
      c.rotation.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
      g.add(c);
    }
  }
  g.position.set(n.x, 0, n.z);
  g.userData = { nodeId: n.id, wobble: 0, maxHp: n.hp, glow: !!o.glow, color: item.color, size: n.big ? 1.6 : 1 };
  return g;
}

// ---- 몬스터 ----
function eyes(g, y, z, gap, size, color = 0x111111, glow = false) {
  const mat = glow ? toon(color, { emissive: color, emissiveIntensity: 2 }) : toon(color);
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(size, 8, 6), mat, s * gap, y, z));
}
function makeMonster(m) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const mats = [];
  const own = (color, opts = {}) => { const x = new THREE.MeshToonMaterial({ color, gradientMap: grad, ...opts }); mats.push(x); return x; };
  if (m.type === 'slime') {
    const b = mesh(new THREE.SphereGeometry(0.32, 16, 12), own(0x6fe06f, { transparent: true, opacity: 0.85 }), 0, 0.22, 0);
    b.scale.y = 0.75;
    body.add(b);
    body.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), own(0x3fa03f), 0, 0.18, 0));
    eyes(body, 0.3, 0.26, 0.1, 0.045);
  } else if (m.type === 'bat') {
    body.position.y = 0.95;
    body.add(mesh(new THREE.SphereGeometry(0.15, 12, 10), own(0x4a3a5a)));
    for (const s of [-1, 1]) body.add(mesh(new THREE.ConeGeometry(0.05, 0.12, 4), own(0x4a3a5a), s * 0.08, 0.15, 0));
    eyes(body, 0.03, 0.13, 0.06, 0.03, 0xff4040, true);
    const wings = [-1, 1].map((s) => {
      const w = new THREE.Group();
      w.position.x = s * 0.12;
      const sk = mesh(new THREE.BoxGeometry(0.42, 0.02, 0.24), own(0x2a2030), s * 0.21, 0, 0);
      w.add(sk);
      body.add(w);
      return w;
    });
    body.userData.wings = wings;
  } else {
    const rock = own(0x7a6a5a);
    body.add(mesh(new THREE.DodecahedronGeometry(0.38, 0), rock, 0, 0.45, 0));
    body.add(mesh(new THREE.DodecahedronGeometry(0.24, 0), rock, 0, 0.92, 0.02));
    for (const s of [-1, 1]) body.add(mesh(new THREE.DodecahedronGeometry(0.16, 0), rock, s * 0.42, 0.55, 0));
    eyes(body, 0.95, 0.2, 0.08, 0.04, 0xff9040, true);
  }
  // 체력 막대
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.07), new THREE.MeshBasicMaterial({ color: 0x300000, depthTest: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.07), new THREE.MeshBasicMaterial({ color: 0xff5050, depthTest: false }));
  fg.position.z = 0.001;
  bg.renderOrder = fg.renderOrder = 10;
  bar.add(bg, fg);
  bar.position.y = m.type === 'golem' ? 1.4 : m.type === 'bat' ? 1.35 : 0.75;
  bar.visible = false;
  g.add(bar);
  g.position.set(m.x, 0, m.z);
  g.userData = { monId: m.id, body, mats, bar, fg, maxHp: m.hp, flash: 0, phase: Math.random() * 6, lastX: m.x, lastZ: m.z };
  return g;
}

// ---- 장면 ----
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  const view = { yaw: 0, dist: 10.5, distT: 10.5, pitch: 0.95, target: new THREE.Vector3(), shake: 0 };

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  const lantern = new THREE.PointLight(0xffd8a0, 0, 11, 1.4);
  scene.add(hemi, sun, sun.target, lantern);
  const glowLights = Array.from({ length: 6 }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 4.5, 1.6);
    scene.add(l);
    return l;
  });

  let world = new THREE.Group();
  scene.add(world);
  let worldKey = '';

  const miner = makeMiner();
  scene.add(miner);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 32), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  const nodeMeshes = new Map();
  const monMeshes = new Map();
  let wallMesh = null, wallItems = [];

  // 카메라와 광부 사이의 벽은 낮춰서 광부가 보이게 한다
  const cutM = new THREE.Matrix4(), cutS = new THREE.Vector3();
  function cutaway(px, pz, dt) {
    if (!wallMesh) return;
    const cx = Math.sin(view.yaw), cz = Math.cos(view.yaw);
    let dirty = false;
    for (let i = 0; i < wallItems.length; i++) {
      const w = wallItems[i];
      const dx = w.pos.x - px, dz = w.pos.z - pz;
      const along = dx * cx + dz * cz, perp = Math.abs(dx * cz - dz * cx);
      const want = along > -0.6 && along < 7 && perp < 1.6 + along * 0.25 ? 0.12 : 1;
      if (Math.abs(w.cur - want) < 0.01) continue;
      w.cur += (want - w.cur) * Math.min(1, dt * 10);
      cutS.copy(w.scale).setY(w.scale.y * w.cur);
      cutM.compose(w.pos.clone().setY(w.pos.y * w.cur), w.quat, cutS);
      wallMesh.setMatrixAt(i, cutM);
      dirty = true;
    }
    if (dirty) wallMesh.instanceMatrix.needsUpdate = true;
  }

  // 파편
  const MAX_P = 400;
  const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial(), MAX_P);
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parts.frustumCulled = false;
  scene.add(parts);
  const P = [];
  const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  for (let i = 0; i < MAX_P; i++) { parts.setColorAt(i, tmpC.set(0xffffff)); }
  function burst(x, y, z, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      if (P.length >= MAX_P) P.shift();
      const a = Math.random() * Math.PI * 2, up = 1.5 + Math.random() * 2.5;
      P.push({ x, y, z, vx: Math.cos(a) * (0.8 + Math.random() * 2) * power, vy: up * power, vz: Math.sin(a) * (0.8 + Math.random() * 2) * power, life: 0.6 + Math.random() * 0.6, color, s: 0.6 + Math.random() * 1.2 });
    }
  }
  function stepParts(dt) {
    for (const p of P) {
      p.vy -= 12 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      p.life -= dt;
    }
    for (let i = P.length - 1; i >= 0; i--) if (P[i].life <= 0) P.splice(i, 1);
    for (let i = 0; i < MAX_P; i++) {
      const p = P[i];
      if (p) {
        const s = p.s * Math.min(1, p.life * 3);
        tmpM.makeScale(s, s, s).setPosition(p.x, p.y, p.z);
        parts.setColorAt(i, tmpC.set(p.color));
      } else tmpM.makeScale(0, 0, 0);
      parts.setMatrixAt(i, tmpM);
    }
    parts.instanceMatrix.needsUpdate = true;
    parts.instanceColor.needsUpdate = true;
  }

  // ---- 세계 짓기 ----
  function buildVillage(s) {
    const g = new THREE.Group();
    const { w, h } = s.map;
    scene.background = new THREE.Color(0x9fd8ff);
    scene.fog = new THREE.Fog(0x9fd8ff, 25, 60);
    hemi.color.set(0xe8f6ff); hemi.groundColor.set(0x6a8a4a); hemi.intensity = 1.1;
    sun.intensity = 2.2; sun.castShadow = true;
    lantern.intensity = 0;
    const ground = mesh(new THREE.PlaneGeometry(80, 80), toon(0x86c060), w / 2, 0, h / 2);
    ground.rotation.x = -Math.PI / 2;
    g.add(ground);
    // 길
    const path = toon(0xd8c08a);
    g.add(mesh(new THREE.BoxGeometry(1.6, 0.02, 11), path, 12, 0, 9));
    g.add(mesh(new THREE.BoxGeometry(14, 0.02, 1.4), path, 12, 0, 11));
    // 둘레 나무
    const r = rng(11);
    const tree = (x, z, s) => {
      const t = new THREE.Group();
      t.add(mesh(new THREE.CylinderGeometry(0.1 * s, 0.14 * s, 0.7 * s, 6), toon(0x7a4a2a), 0, 0.35 * s, 0));
      const leaf = toon([0x4caf50, 0x5cbf60, 0x3f9f4a][Math.floor(r() * 3)]);
      t.add(mesh(new THREE.IcosahedronGeometry(0.55 * s, 0), leaf, 0, 1.0 * s, 0));
      t.add(mesh(new THREE.IcosahedronGeometry(0.4 * s, 0), leaf, 0.2 * s, 1.4 * s, 0.1 * s));
      t.position.set(x, 0, z);
      return t;
    };
    for (let i = 0; i < 90; i++) {
      const side = Math.floor(r() * 4), t = r();
      let x, z;
      if (side === 0) { x = t * w; z = -r() * 6 - 0.2; }
      else if (side === 1) { x = t * w; z = h + r() * 6 + 0.2; }
      else if (side === 2) { x = -r() * 6 - 0.2; z = t * h; }
      else { x = w + r() * 6 + 0.2; z = t * h; }
      if (side === 0 && Math.abs(x - 12) < 4) continue;
      g.add(tree(x, z, 0.9 + r() * 0.9));
    }
    // 울타리
    const fence = toon(0xb08a5a);
    for (let x = 0.5; x < w; x += 1) for (const z of [0.5, h - 0.5]) if (!(z < 1 && Math.abs(x - 12) < 3)) g.add(mesh(new THREE.BoxGeometry(0.9, 0.08, 0.06), fence, x, 0.45, z), mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), fence, x - 0.45, 0.3, z));
    for (let z = 0.5; z < h; z += 1) for (const x of [0.5, w - 0.5]) g.add(mesh(new THREE.BoxGeometry(0.06, 0.08, 0.9), fence, x, 0.45, z), mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), fence, x, 0.3, z - 0.45));
    // 꽃
    for (let i = 0; i < 60; i++) {
      const x = 1.5 + r() * (w - 3), z = 1.5 + r() * (h - 3);
      if (Math.abs(x - 12) < 1.2 || Math.abs(z - 11) < 1) continue;
      g.add(mesh(new THREE.SphereGeometry(0.06, 6, 4), toon([0xff7aa8, 0xfff07a, 0xffffff, 0xa87aff][Math.floor(r() * 4)]), x, 0.08, z));
    }
    for (const st of s.stations) g.add(makeStation(st));
    return g;
  }

  function house(roof, wall = 0xf4ead8) {
    const h = new THREE.Group();
    h.add(mesh(new THREE.BoxGeometry(2.2, 1.3, 1.8), toon(wall), 0, 0.65, 0));
    const rf = mesh(new THREE.ConeGeometry(1.75, 1, 4), toon(roof), 0, 1.8, 0);
    rf.rotation.y = Math.PI / 4;
    rf.scale.z = 0.85;
    h.add(rf);
    h.add(mesh(new THREE.BoxGeometry(0.5, 0.8, 0.05), toon(0x7a5030), 0, 0.4, 0.91));
    for (const s of [-1, 1]) h.add(mesh(new THREE.BoxGeometry(0.35, 0.3, 0.05), toon(0xfff2b0, { emissive: 0xffd070, emissiveIntensity: 0.3 }), s * 0.65, 0.75, 0.91));
    return h;
  }

  function sign(text, color) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = color; x.beginPath(); x.roundRect(4, 4, 248, 56, 14); x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 34px "Noto Sans KR", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
    sp.scale.set(1.8, 0.45, 1);
    return sp;
  }

  function makeStation(st) {
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    if (st.type === 'home') { g.add(house(0xd2553f)); }
    else if (st.type === 'board') {
      const wood = toon(0x8a5a32);
      g.add(mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), wood, -0.55, 0.75, 0), mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), wood, 0.55, 0.75, 0));
      g.add(mesh(new THREE.BoxGeometry(1.3, 0.8, 0.08), toon(0xb08050), 0, 1.05, 0));
      g.add(mesh(new THREE.BoxGeometry(1.45, 0.08, 0.2), toon(0x6a4020), 0, 1.5, 0));
      for (const [x, y, c] of [[-0.35, 1.1, 0xfff6e0], [0.05, 1.0, 0xffe8c0], [0.38, 1.12, 0xfff6e0]]) {
        const sheet = mesh(new THREE.BoxGeometry(0.3, 0.4, 0.02), toon(c), x, y, 0.05);
        sheet.rotation.z = (x * 0.3);
        g.add(sheet);
      }
    } else if (st.type === 'chest') {
      const wood = toon(0x9a6030), trim = toon(0xf2c230, { emissive: 0xf2c230, emissiveIntensity: 0.3 });
      g.add(mesh(new THREE.BoxGeometry(0.7, 0.4, 0.45), wood, 0, 0.2, 0));
      g.add(mesh(new THREE.BoxGeometry(0.72, 0.06, 0.47), trim, 0, 0.38, 0));
      const lid = new THREE.Group();
      lid.position.set(0, 0.41, -0.22);
      lid.add(mesh(new THREE.BoxGeometry(0.7, 0.18, 0.45), wood, 0, 0.09, 0.22));
      lid.add(mesh(new THREE.BoxGeometry(0.12, 0.2, 0.47), trim, 0, 0.09, 0.22));
      lid.userData = { lid: true, station: st };
      g.add(lid);
      const l = new THREE.PointLight(0xffd060, 2.5, 3, 1.5);
      l.position.y = 0.8;
      g.add(l);
      g.rotation.y = Math.PI;
      return g;
    }
    else if (st.type === 'shop') {
      g.add(house(0x3f8fd2));
      g.add(mesh(new THREE.BoxGeometry(1.6, 0.5, 0.5), toon(0xb08050), 0, 0.25, 1.25));
      for (let i = 0; i < 4; i++) g.add(mesh(G.chip, toon(Object.values(ITEMS)[i + 1].color), -0.5 + i * 0.33, 0.56, 1.25));
    } else if (st.type === 'smith') {
      g.add(house(0x5a5a62, 0xd8cbb8));
      g.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.2, 8), toon(0x6a6a6a), 0.7, 2.2, -0.3));
      g.add(mesh(new THREE.BoxGeometry(0.5, 0.3, 0.3), toon(0x3a3a40), 0.5, 0.45, 1.3));
      g.add(mesh(new THREE.BoxGeometry(0.25, 0.3, 0.25), toon(0x5a4632), 0.5, 0.15, 1.3));
    } else if (st.type === 'mine') {
      const rock = toon(0x8a8078);
      const r = rng(5);
      for (let i = 0; i < 26; i++) {
        const a = Math.PI * (i / 25), d = 2.2 + r() * 1.8;
        const m = mesh(new THREE.DodecahedronGeometry(0.9 + r() * 0.9, 0), rock, Math.cos(a) * d * 1.3, 0.4 + r() * 1.6, -Math.sin(a) * d * 0.8 - 0.6);
        m.rotation.set(r() * 3, r() * 3, 0);
        g.add(m);
      }
      g.add(mesh(new THREE.DodecahedronGeometry(2.6, 0), rock, 0, 1.6, -2.4));
      g.add(mesh(new THREE.CircleGeometry(0.95, 20), new THREE.MeshBasicMaterial({ color: 0x0a0806 }), 0, 0.95, -0.25));
      const wood = toon(0x7a5030);
      g.add(mesh(new THREE.BoxGeometry(0.16, 1.9, 0.16), wood, -1, 0.95, 0), mesh(new THREE.BoxGeometry(0.16, 1.9, 0.16), wood, 1, 0.95, 0), mesh(new THREE.BoxGeometry(2.4, 0.2, 0.2), wood, 0, 1.95, 0));
      // 수레·선로
      for (const s of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.04, 3), toon(0x707070), s, 0.02, 1.4));
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.45, 0.6), toon(0x6a4a2a), 0, 0.35, 1.6));
      const ore = mesh(G.rock, toon(0xd9824a), 0, 0.6, 1.6);
      ore.scale.setScalar(0.6);
      g.add(ore);
    } else if (st.type === 'up') {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 7, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 3.5;
      g.add(beam);
      const rope = toon(0xc8a060);
      for (const s of [-0.25, 0.25]) g.add(mesh(new THREE.BoxGeometry(0.05, 3, 0.05), rope, s, 1.5, 0));
      for (let y = 0.3; y < 3; y += 0.35) g.add(mesh(new THREE.BoxGeometry(0.5, 0.04, 0.06), rope, 0, y, 0));
      const l = new THREE.PointLight(0xfff0c0, 6, 6, 1.5);
      l.position.y = 2;
      g.add(l);
      return g;
    } else if (st.type === 'down') {
      g.add(mesh(new THREE.CircleGeometry(0.7, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0.02, 0).rotateX(-Math.PI / 2));
      const r = rng(9);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        g.add(mesh(new THREE.DodecahedronGeometry(0.16 + r() * 0.08, 0), toon(0x6a625a), Math.cos(a) * 0.8, 0.08, Math.sin(a) * 0.8));
      }
      const glow = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.95, 32), new THREE.MeshBasicMaterial({ color: 0x80c8ff, transparent: true, opacity: 0.5, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.03;
      glow.userData.pulse = true;
      g.add(glow);
      return g;
    }
    const label = sign(st.name, { home: '#c0503a', shop: '#3a80c0', smith: '#505058', mine: '#7a5030', board: '#5a7a2a' }[st.type]);
    label.position.y = st.type === 'mine' ? 3.2 : st.type === 'board' ? 2.1 : 3;
    g.add(label);
    return g;
  }

  function buildMine(s) {
    const g = new THREE.Group();
    const { w, h } = s.map;
    const r = rng(hash(s.visits, s.floor));
    const deep = Math.min(1, s.floor / 20);
    const tint = new THREE.Color(0x2a2018).lerp(new THREE.Color(0x181a2a), deep);
    scene.background = tint.clone().multiplyScalar(0.4);
    scene.fog = new THREE.Fog(scene.background, 9, 20);
    hemi.color.set(0x8898c0); hemi.groundColor.set(0x302820); hemi.intensity = 0.55;
    sun.intensity = 0.25; sun.castShadow = false;
    lantern.intensity = 14;
    const floorMat = toon(new THREE.Color(0x5a4a3a).lerp(new THREE.Color(0x40405a), deep).getHex());
    const ground = mesh(new THREE.PlaneGeometry(w, h), floorMat, w / 2, 0, h / 2);
    ground.rotation.x = -Math.PI / 2;
    g.add(ground);
    // 벽: 빈칸과 닿은 벽만 그린다
    const cells = [];
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      if (!isWall(s.map, x, z)) continue;
      let edge = false;
      for (let dz = -1; dz <= 1 && !edge; dz++) for (let dx = -1; dx <= 1; dx++) if (!isWall(s.map, x + dx, z + dz)) { edge = true; break; }
      if (edge) cells.push([x, z]);
    }
    const walls = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.85, 0), toon(0xffffff), cells.length * 2);
    const base = new THREE.Color(0x7a6a5a).lerp(new THREE.Color(0x5a5a7a), deep);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), c = new THREE.Color();
    let i = 0;
    wallItems = [];
    for (const [x, z] of cells) {
      for (let k = 0; k < 2; k++) {
        const hh = 0.9 + r() * 1.1;
        pos.set(x + 0.5 + (r() - 0.5) * 0.3, k ? hh * 0.9 : hh * 0.4, z + 0.5 + (r() - 0.5) * 0.3);
        e.set(r() * 3, r() * 3, r() * 3);
        sc.set(1 + r() * 0.3, k ? hh * 0.7 : hh * 0.8, 1 + r() * 0.3);
        walls.setMatrixAt(i, m4.compose(pos, q.setFromEuler(e), sc));
        wallItems.push({ pos: pos.clone(), quat: q.clone(), scale: sc.clone(), cur: 1 });
        walls.setColorAt(i, c.copy(base).multiplyScalar(0.75 + r() * 0.4));
        i++;
      }
    }
    walls.castShadow = walls.receiveShadow = true;
    walls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    wallMesh = walls;
    g.add(walls);
    // 바닥 자갈·버섯
    const pebbles = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.08, 0), toon(0x8a7a6a), 160);
    for (let k = 0; k < 160; k++) {
      let x, z;
      do { x = r() * w; z = r() * h; } while (isWall(s.map, Math.floor(x), Math.floor(z)));
      const s2 = 0.5 + r() * 1.5;
      pebbles.setMatrixAt(k, m4.compose(pos.set(x, 0.03, z), q.setFromEuler(e.set(r(), r(), r())), sc.set(s2, s2 * 0.6, s2)));
    }
    g.add(pebbles);
    const shroom = [0x60e0ff, 0xb080ff, 0x80ffb0][s.floor % 3];
    for (let k = 0; k < 14; k++) {
      let x, z, tries = 0;
      do { x = Math.floor(r() * w); z = Math.floor(r() * h); tries++; } while (tries < 50 && !(isWall(s.map, x, z) && !isWall(s.map, x, z + 1)));
      const m = new THREE.Group();
      m.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.18, 5), toon(0xe8e0d0), 0, 0.09, 0));
      m.add(mesh(new THREE.SphereGeometry(0.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), toon(shroom, { emissive: shroom, emissiveIntensity: 1.2 }), 0, 0.17, 0));
      m.position.set(x + 0.5 + (r() - 0.5) * 0.6, 0, z + 1.1);
      g.add(m);
    }
    for (const st of s.stations) g.add(makeStation(st));
    return g;
  }

  function rebuild(s) {
    scene.remove(world);
    world.traverse((o) => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); });
    for (const m of nodeMeshes.values()) scene.remove(m);
    nodeMeshes.clear();
    for (const m of monMeshes.values()) scene.remove(m);
    monMeshes.clear();
    P.length = 0;
    wallMesh = null; wallItems = [];
    world = s.where === 'village' ? buildVillage(s) : buildMine(s);
    scene.add(world);
    sun.position.set(s.map.w / 2 + 8, 18, s.map.h / 2 + 10);
    sun.target.position.set(s.map.w / 2, 0, s.map.h / 2);
    view.target.set(s.player.x, 0, s.player.z);
  }

  // ---- 매 프레임 ----
  let time = 0;
  function render(s, dt, ui = {}) {
    time += dt;
    const key = `${s.where}:${s.floor}:${s.visits}`;
    if (key !== worldKey) { worldKey = key; rebuild(s); }

    // 덩이 맞추기
    const live = new Set();
    for (const n of s.nodes) {
      live.add(n.id);
      let m = nodeMeshes.get(n.id);
      if (!m) { m = makeNode(n); nodeMeshes.set(n.id, m); scene.add(m); }
      const u = m.userData;
      u.wobble = Math.max(0, u.wobble - dt * 4);
      const k = (0.85 + 0.15 * Math.max(0, n.hp / u.maxHp)) * u.size;
      m.scale.set(k + u.wobble * 0.15, k - u.wobble * 0.2, k + u.wobble * 0.15);
      m.rotation.z = Math.sin(time * 50) * u.wobble * 0.08;
    }
    for (const [id, m] of nodeMeshes) if (!live.has(id)) { scene.remove(m); nodeMeshes.delete(id); }

    // 몬스터
    const p = s.player;
    const liveM = new Set();
    for (const m of s.monsters) {
      liveM.add(m.id);
      let g = monMeshes.get(m.id);
      if (!g) { g = makeMonster(m); monMeshes.set(m.id, g); scene.add(g); }
      const u = g.userData;
      const mv = Math.hypot(m.x - u.lastX, m.z - u.lastZ);
      if (mv > 1e-4) g.rotation.y = Math.atan2(m.x - u.lastX, m.z - u.lastZ);
      else if (m.chase) g.rotation.y = Math.atan2(p.x - m.x, p.z - m.z);
      u.lastX = m.x; u.lastZ = m.z;
      g.position.set(m.x, 0, m.z);
      u.phase += dt * (m.type === 'bat' ? 18 : m.chase ? 9 : 5);
      if (m.type === 'slime') {
        const hop = Math.abs(Math.sin(u.phase));
        u.body.position.y = hop * 0.18;
        u.body.scale.set(1 + (1 - hop) * 0.15, 0.85 + hop * 0.25, 1 + (1 - hop) * 0.15);
      } else if (m.type === 'bat') {
        u.body.position.y = 0.95 + Math.sin(u.phase * 0.3) * 0.12;
        u.body.userData.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * Math.sin(u.phase) * 0.9));
      } else {
        u.body.position.y = Math.abs(Math.sin(u.phase * 0.5)) * 0.06;
        u.body.rotation.z = Math.sin(u.phase * 0.5) * 0.08;
      }
      u.flash = Math.max(0, u.flash - dt * 4);
      for (const mt of u.mats) mt.emissive.setRGB(u.flash, u.flash, u.flash);
      u.bar.visible = m.hp < u.maxHp;
      u.fg.scale.x = Math.max(0.01, m.hp / u.maxHp);
      u.fg.position.x = -0.3 * (1 - u.fg.scale.x);
      u.bar.quaternion.copy(camera.quaternion);
      u.bar.rotation.setFromQuaternion(camera.quaternion);
      g.updateMatrixWorld();
      u.bar.quaternion.premultiply(g.getWorldQuaternion(new THREE.Quaternion()).invert());
    }
    for (const [id, g] of monMeshes) if (!liveM.has(id)) {
      const u = g.userData;
      burst(g.position.x, 0.5, g.position.z, u.mats[0].color.getHex(), 22, 1);
      scene.remove(g);
      monMeshes.delete(id);
    }

    // 상자 뚜껑
    world.traverse((o) => { if (o.userData.lid) o.rotation.x += ((o.userData.station.opened ? -1.9 : 0) - o.rotation.x) * Math.min(1, dt * 6); });

    // 빛나는 광석 근처에 빛
    const glows = s.nodes.filter((n) => ORES[n.type].glow || n.big).sort((a, b) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 - ((b.x - p.x) ** 2 + (b.z - p.z) ** 2));
    glowLights.forEach((l, i) => {
      const n = glows[i];
      l.intensity = n ? 3 + Math.sin(time * 2 + i) * 0.6 : 0;
      if (n) { l.position.set(n.x, 0.8, n.z); l.color.set(ITEMS[ORES[n.type].item].color); }
    });
    world.traverse((o) => { if (o.userData.pulse) o.material.opacity = 0.35 + Math.sin(time * 3) * 0.2; });

    // 광부
    const u = miner.userData;
    const moving = ui.moving;
    miner.position.set(p.x, 0, p.z);
    let df = p.face - miner.rotation.y;
    df = Math.atan2(Math.sin(df), Math.cos(df));
    miner.rotation.y += df * Math.min(1, dt * 14);
    u.phase += dt * (moving ? 11 : 2);
    const sw = Math.sin(u.phase) * (moving ? 0.7 : 0);
    u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
    u.arms[0].rotation.x = -sw * 0.8;
    u.body.position.y = moving ? Math.abs(Math.cos(u.phase)) * 0.05 : Math.sin(u.phase) * 0.01;
    u.swingT = Math.min(1, u.swingT + dt / 0.32);
    const t = u.swingT;
    // 들어올림(0~0.45) → 내려침(0.45~0.7) → 제자리
    const armX = t < 0.45 ? -2.6 * (t / 0.45) : t < 0.7 ? -2.6 + 3.4 * ((t - 0.45) / 0.25) : 0.8 * (1 - (t - 0.7) / 0.3);
    u.arms[1].rotation.x = t >= 1 ? sw * 0.8 : armX;
    u.headMat.color.set([0x9aa0a8, 0xd9824a, 0xa9b4c2, 0xf2c230, 0x7fe0ff][(ui.pick || 1) - 1]);
    lantern.position.set(p.x, 1.6, p.z);
    miner.visible = p.hurt > 0 ? Math.floor(time * 16) % 2 === 0 : true;

    // 고른 덩이 고리
    const tn = ui.target && (s.nodes.find((n) => n.id === ui.target) || s.monsters.find((m) => m.id === ui.target));
    ring.visible = !!tn;
    if (tn) { ring.position.set(tn.x, 0.04, tn.z); ring.material.color.set(ui.targetOk ? 0xfff0a0 : 0xff6060); ring.scale.setScalar(1 + Math.sin(time * 6) * 0.05); }
    marker.visible = !!ui.walkTo;
    if (ui.walkTo) marker.position.set(ui.walkTo.x, 0.03, ui.walkTo.z);

    stepParts(dt);
    cutaway(p.x, p.z, dt);

    // 카메라
    view.target.lerp(new THREE.Vector3(p.x, 0.6, p.z), Math.min(1, dt * 8));
    view.dist += (view.distT - view.dist) * Math.min(1, dt * 10);
    const c = Math.cos(view.pitch);
    view.shake = Math.max(0, view.shake - dt * 3);
    const sh = view.shake * 0.12;
    camera.position.set(
      view.target.x + Math.sin(view.yaw) * c * view.dist + (Math.random() - 0.5) * sh,
      view.target.y + Math.sin(view.pitch) * view.dist + (Math.random() - 0.5) * sh,
      view.target.z + Math.cos(view.yaw) * c * view.dist,
    );
    camera.lookAt(view.target);
    renderer.render(scene, camera);
  }

  // 휘두른 결과를 화면에 보인다
  function onSwing(r) {
    miner.userData.swingT = 0;
    if (r.mon) {
      const g = monMeshes.get(r.mon.id);
      setTimeout(() => {
        if (g) g.userData.flash = 1;
        burst(r.mon.x, 0.5, r.mon.z, r.crit ? 0xffe040 : 0xffffff, r.crit ? 14 : 6, 0.8);
        view.shake = r.crit ? 1.2 : 0.6;
      }, 150);
      return;
    }
    if (!r.node) return;
    if (r.crit) setTimeout(() => { burst(r.node.x, 0.7, r.node.z, 0xffe040, 18, 1.3); view.shake = 1.4; }, 150);
    const m = nodeMeshes.get(r.node.id);
    const color = ITEMS[ORES[r.node.type].item].color;
    const rockColor = ORES[r.node.type].rock;
    setTimeout(() => {
      if (r.type === 'hit') {
        if (m) m.userData.wobble = 1;
        burst(r.node.x, 0.5, r.node.z, rockColor, 8, 0.7);
        if (r.node.type !== 'stone') burst(r.node.x, 0.5, r.node.z, color, 3, 0.7);
        view.shake = 0.5;
      } else if (r.type === 'break') {
        burst(r.node.x, 0.4, r.node.z, rockColor, 24, 1);
        burst(r.node.x, 0.5, r.node.z, color, 16, 1.2);
        view.shake = 1;
      } else if (r.type === 'weak') {
        if (m) m.userData.wobble = 0.3;
        burst(r.node.x, 0.6, r.node.z, 0xffe080, 6, 0.5);
      }
    }, 150);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 62 : 45;   // 세로 화면은 더 넓게 본다
    camera.updateProjectionMatrix();
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects([...monMeshes.values(), ...nodeMeshes.values()], true);
    for (const h of hits) {
      let o = h.object;
      while (o && o.userData.nodeId == null && o.userData.monId == null) o = o.parent;
      if (o) return { id: o.userData.nodeId ?? o.userData.monId };
    }
    const pt = new THREE.Vector3();
    if (ray.ray.intersectPlane(ground, pt)) return { ground: { x: pt.x, z: pt.z } };
    return null;
  }

  // 월드 → 화면 좌표 (떠오르는 글자용)
  const v3 = new THREE.Vector3();
  function project(x, y, z) {
    v3.set(x, y, z).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (v3.x + 1) / 2 * r.width, y: r.top + (1 - v3.y) / 2 * r.height };
  }

  resize();
  return {
    render, resize, pick, project, onSwing,
    // dx, dy: 화면에서 끈 픽셀
    orbit: (dx, dy) => {
      view.yaw -= dx * 0.008;
      view.pitch = Math.min(1.4, Math.max(0.35, view.pitch + dy * 0.005));
    },
    zoom: (f) => { view.distT = Math.min(22, Math.max(4.5, view.distT * f)); },
    levelUp: (x, z) => { for (let i = 0; i < 3; i++) setTimeout(() => burst(x, 0.2, z, [0xffe040, 0xffffff, 0x80ffb0][i], 24, 1.4), i * 120); },
    get yaw() { return view.yaw; },
  };
}
