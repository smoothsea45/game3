// 의식주 — 3D 장면 (Three.js). 규칙은 sim.mjs, 여기서는 그리기만 한다.
import * as THREE from '../vendor/three.module.js';
import { GRID, GATE, BUILDINGS, NEEDS, FOLK, dayFraction, NIGHT_FROM, MAX_LEVEL } from './sim.mjs';

const H = GRID / 2;
const toWorld = (x, z) => new THREE.Vector3(x - H, 0, z - H);

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });
const M = {
  grass: mat(0x7fbf5a), grassDark: mat(0x6aa84a), soil: mat(0x8a5a3a), crop: mat(0xe8c64a), leaf: mat(0x3f8f45),
  trunk: mat(0x7a4a2a), wood: mat(0xb07a48), plank: mat(0xd8b080), white: mat(0xf6f2ea), stone: mat(0xb8b0a8),
  road: mat(0xd9c79a), cotton: mat(0xffffff), cottonLeaf: mat(0x5c9c5a),
  roofRed: mat(0xd2553f), roofPurple: mat(0x8a5ad2), roofBlue: mat(0x3f6fd2), roofGreen: mat(0x3f9f7a),
  glow: mat(0xffe08a, { emissive: 0xffc850, emissiveIntensity: 0 }),
  gold: mat(0xf2c230, { metalness: 0.4, roughness: 0.4 }), banner: mat(0xf05a8a), mushroom: mat(0xe0483a),
};
const FOLK_COLOR = { human: 0xe0a070, elf: 0x9fe0b0, dwarf: 0xc08a5a, goblin: 0x6fa0e0 };
const SHIRT = { food: 0xf0a040, cloth: 0xd060c0, rest: 0x5080e0 };

function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y + h / 2, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
function cyl(rt, rb, h, m, seg = 8, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  o.position.set(x, y + h / 2, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
function cone(r, h, m, seg = 4, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
  o.position.set(x, y + h / 2, z);
  o.castShadow = true;
  return o;
}
function tree(x, z, s = 1) {
  const g = new THREE.Group();
  g.add(cyl(0.06 * s, 0.09 * s, 0.4 * s, M.trunk, 6));
  g.add(cone(0.35 * s, 0.7 * s, M.leaf, 6, 0, 0.3 * s));
  g.add(cone(0.26 * s, 0.5 * s, M.leaf, 6, 0, 0.65 * s));
  g.position.set(x, 0, z);
  return g;
}
function house(roof, w = 0.8, h = 0.5, d = 0.7) {
  const g = new THREE.Group();
  g.add(box(w, h, d, M.white));
  const r = cone(Math.max(w, d) * 0.78, 0.45, roof, 4, 0, h);
  r.rotation.y = Math.PI / 4;
  g.add(r);
  g.add(box(0.18, 0.3, 0.02, M.wood, 0, 0, d / 2 + 0.01));
  const win = box(0.14, 0.12, 0.02, M.glow, w * 0.28, h * 0.45, d / 2 + 0.01);
  win.userData.window = true;
  g.add(win);
  return g;
}
function sprite(text, size = 0.5) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.font = '48px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 32, 36);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
  s.scale.set(size, size, size);
  return s;
}

const MAKERS = {
  field() {
    const g = new THREE.Group();
    g.add(box(0.9, 0.06, 0.9, M.soil));
    const crops = new THREE.Group();
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) crops.add(cyl(0.04, 0.05, 0.3, M.crop, 5, -0.3 + i * 0.2, 0.06, -0.3 + j * 0.2));
    crops.userData.grow = true;
    g.add(crops);
    return g;
  },
  cotton() {
    const g = new THREE.Group();
    g.add(box(0.9, 0.06, 0.9, M.soil));
    const crops = new THREE.Group();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const p = new THREE.Group();
      p.add(cyl(0.02, 0.03, 0.25, M.cottonLeaf, 5));
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), M.cotton);
      ball.position.y = 0.28;
      p.add(ball);
      p.position.set(-0.27 + i * 0.27, 0.06, -0.27 + j * 0.27);
      crops.add(p);
    }
    crops.userData.grow = true;
    g.add(crops);
    return g;
  },
  lumber() {
    const g = new THREE.Group();
    g.add(tree(-0.25, -0.25, 0.8), tree(0.25, -0.2, 0.7), tree(-0.2, 0.25, 0.6));
    const logs = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const l = cyl(0.06, 0.06, 0.4, M.wood, 6, 0, 0, 0);
      l.rotation.z = Math.PI / 2;
      l.position.set(0.25, 0.06 + (i === 2 ? 0.1 : 0), 0.2 + (i === 2 ? 0 : i * 0.12 - 0.06));
      logs.add(l);
    }
    logs.userData.grow = true;
    g.add(logs);
    return g;
  },
  diner() {
    const g = house(M.roofRed, 0.8, 0.5, 0.7);
    g.add(cyl(0.06, 0.06, 0.4, M.stone, 6, -0.22, 0.6, -0.1));
    g.add(box(0.5, 0.05, 0.25, M.plank, 0, 0.0, 0.48));
    return g;
  },
  tailor() {
    const g = house(M.roofPurple, 0.75, 0.55, 0.7);
    const pole = cyl(0.015, 0.015, 0.5, M.wood, 5, 0.42, 0.1, 0.3);
    g.add(pole);
    g.add(box(0.02, 0.25, 0.18, M.banner, 0.42, 0.33, 0.39));
    return g;
  },
  inn() {
    const g = new THREE.Group();
    g.add(box(0.85, 0.75, 0.75, M.white));
    const r = cone(0.66, 0.45, M.roofBlue, 4, 0, 0.75);
    r.rotation.y = Math.PI / 4;
    g.add(r);
    g.add(box(0.2, 0.32, 0.02, M.wood, 0, 0, 0.385));
    for (const [x, y] of [[-0.25, 0.5], [0.25, 0.5], [0.25, 0.18]]) {
      const w = box(0.13, 0.12, 0.02, M.glow, x, y, 0.385);
      w.userData.window = true;
      g.add(w);
    }
    const moon = sprite('🌙', 0.3);
    moon.position.set(0, 1.45, 0);
    g.add(moon);
    return g;
  },
};

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xbfe6ff, 18, 40);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const view = { target: new THREE.Vector3(0, 0, 1), dist: 17, yaw: 0.6, pitch: 0.85 };

  const hemi = new THREE.HemisphereLight(0xdff4ff, 0x5a7a3a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d0, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 });
  scene.add(sun, sun.target);

  // 땅
  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 48), M.grassDark);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  scene.add(ground);
  const tiles = new THREE.Group();
  for (let x = 0; x < GRID; x++) for (let z = 0; z < GRID; z++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.96), (x + z) % 2 ? M.grass : M.grassDark);
    t.position.copy(toWorld(x + 0.5, z + 0.5));
    t.receiveShadow = true;
    tiles.add(t);
  }
  scene.add(tiles);
  // 문과 길
  const gate = toWorld(GATE.x, GATE.z);
  scene.add(box(0.5, 0.02, 2.2, M.road, gate.x, 0, gate.z - 0.6));
  const arch = new THREE.Group();
  arch.add(cyl(0.08, 0.1, 1.3, M.wood, 6, -0.6), cyl(0.08, 0.1, 1.3, M.wood, 6, 0.6), box(1.5, 0.14, 0.18, M.roofRed, 0, 1.3));
  arch.position.set(gate.x, 0, gate.z + 0.2);
  scene.add(arch);
  // 둘레 숲·버섯(판타지 장식)
  let seed = 3;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) {
    const a = r() * Math.PI * 2, d = H + 1.2 + r() * 9;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x - gate.x) < 1.2 && z > H) continue;
    if (r() < 0.12) {
      const m = new THREE.Group();
      m.add(cyl(0.05, 0.07, 0.25, M.white, 6), cone(0.22, 0.18, M.mushroom, 8, 0, 0.22));
      m.position.set(x, 0, z);
      m.scale.setScalar(1 + r() * 1.5);
      scene.add(m);
    } else scene.add(tree(x, z, 0.9 + r() * 1.3));
  }

  // 커서 칸
  const hover = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.35, depthWrite: false }));
  hover.visible = false;
  scene.add(hover);
  const selRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 32), new THREE.MeshBasicMaterial({ color: 0xffe060, side: THREE.DoubleSide }));
  selRing.rotation.x = -Math.PI / 2;
  selRing.visible = false;
  scene.add(selRing);

  const bMeshes = new Map();
  const vMeshes = new Map();

  function makeBuilding(b) {
    const g = MAKERS[b.type]();
    g.position.copy(toWorld(b.x + 0.5, b.z + 0.5)).setY(0.02);
    const stars = new THREE.Group();
    g.add(stars);
    g.userData = { stars, level: 0 };
    scene.add(g);
    return g;
  }
  function makeVillager(v) {
    const folk = FOLK.find((f) => f.kind === v.folk) || FOLK[0];
    const g = new THREE.Group();
    const body = new THREE.Group();
    body.add(cyl(0.1, 0.14, 0.32, mat(SHIRT[v.need]), 8));
    body.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(FOLK_COLOR[v.folk])));
    body.children[1].position.y = 0.44;
    if (v.folk === 'elf') {
      for (const s of [-1, 1]) { const e = cone(0.03, 0.14, mat(FOLK_COLOR.elf), 4, s * 0.13, 0.42); e.rotation.z = -s * 1.1; body.add(e); }
    } else if (v.folk === 'goblin') {
      body.add(cone(0.035, 0.12, M.gold, 5, 0, 0.54));
    } else if (v.folk === 'dwarf') {
      body.add(cone(0.1, 0.16, mat(0xd8d0c0), 6, 0, 0.18).translateZ(0.08));
    }
    body.scale.setScalar(folk.height);
    g.add(body);
    const icon = sprite(NEEDS[v.need].icon, 0.32);
    icon.position.y = 0.8 * folk.height;
    g.add(icon);
    g.userData = { body, icon, mood: null, h: folk.height, phase: Math.random() * 6 };
    scene.add(g);
    return g;
  }

  function sync(map, list, make) {
    const live = new Set();
    for (const o of list) {
      live.add(o.id);
      if (!map.has(o.id)) map.set(o.id, make(o));
    }
    for (const [id, m] of map) if (!live.has(id)) { scene.remove(m); map.delete(id); }
  }

  let time = 0;
  function render(s, dt, ui = {}) {
    time += dt;
    sync(bMeshes, s.buildings, makeBuilding);
    sync(vMeshes, s.villagers, makeVillager);

    // 낮·밤
    const f = dayFraction(s);
    const dark = f < NIGHT_FROM - 0.08 ? 0 : f < NIGHT_FROM ? (f - (NIGHT_FROM - 0.08)) / 0.08 : f > 0.96 ? (1 - f) / 0.04 : 1;
    const sky = new THREE.Color(0xbfe6ff).lerp(new THREE.Color(0x1a2348), dark);
    scene.background = sky;
    scene.fog.color.copy(sky);
    sun.intensity = 1.6 * (1 - dark) + 0.15;
    hemi.intensity = 0.9 - dark * 0.55;
    const ang = f * Math.PI * 2;
    sun.position.set(Math.cos(ang) * 10, 12, Math.sin(ang) * 6 + 6);
    M.glow.emissiveIntensity = dark * 1.4;

    for (const b of s.buildings) {
      const g = bMeshes.get(b.id);
      const d = BUILDINGS[b.type];
      if (d.makes) {
        const crops = g.children.find((c) => c.userData.grow);
        if (crops) crops.scale.y = 0.25 + 0.75 * Math.min(1, b.timer / d.every);
      }
      if (g.userData.level !== b.level) {
        g.userData.level = b.level;
        const st = g.userData.stars;
        st.clear();
        for (let i = 1; i < b.level; i++) {
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), M.gold);
          star.position.set(-0.38 + (i - 1) * 0.18, 0.08, 0.42);
          st.add(star);
        }
        g.scale.setScalar(1 + (b.level - 1) * 0.08);
      }
    }
    for (const v of s.villagers) {
      const g = vMeshes.get(v.id);
      const u = g.userData;
      const p = toWorld(v.x, v.z);
      const moving = v.state !== 'use';
      if (moving && g.position.distanceToSquared(p) > 1e-6) {
        g.rotation.y = Math.atan2(p.x - g.position.x, p.z - g.position.z);
      }
      g.position.copy(p);
      g.visible = v.state !== 'use' || v.need !== 'rest';
      u.body.position.y = moving ? Math.abs(Math.sin(time * 9 + u.phase)) * 0.06 : 0;
      if (u.mood !== v.mood && v.mood) {
        u.mood = v.mood;
        g.remove(u.icon);
        u.icon = sprite(v.mood === 'happy' ? '💰' : '💢', 0.32);
        u.icon.position.y = 0.8 * u.h;
        g.add(u.icon);
      }
    }

    // 커서·선택
    if (ui.hover) {
      hover.visible = true;
      hover.position.copy(toWorld(ui.hover.x + 0.5, ui.hover.z + 0.5)).setY(0.06);
      hover.material.color.set(ui.hover.ok ? 0x40ff80 : 0xff5050);
    } else hover.visible = false;
    const sel = ui.selected && s.buildings.find((b) => b.id === ui.selected);
    selRing.visible = !!sel;
    if (sel) selRing.position.copy(toWorld(sel.x + 0.5, sel.z + 0.5)).setY(0.08 + Math.sin(time * 4) * 0.02);

    // 카메라
    const c = Math.cos(view.pitch);
    camera.position.set(
      view.target.x + Math.sin(view.yaw) * c * view.dist,
      view.target.y + Math.sin(view.pitch) * view.dist,
      view.target.z + Math.cos(view.yaw) * c * view.dist,
    );
    camera.lookAt(view.target);
    renderer.render(scene, camera);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, p)) return null;
    const x = Math.floor(p.x + H), z = Math.floor(p.z + H);
    if (x < 0 || z < 0 || x >= GRID || z >= GRID) return null;
    return { x, z };
  }

  function pan(dx, dy) {
    const k = view.dist * 0.0016;
    const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
    // 화면 오른쪽 = (cy, -sy), 화면 위(멀어지는 쪽) = (-sy, -cy)
    view.target.x = THREE.MathUtils.clamp(view.target.x - dx * cy * k + dy * -sy * k, -H - 2, H + 2);
    view.target.z = THREE.MathUtils.clamp(view.target.z + dx * sy * k + dy * -cy * k, -H - 2, H + 3);
  }
  function zoom(f) { view.dist = THREE.MathUtils.clamp(view.dist * f, 7, 30); }
  function rotate(a) { view.yaw += a; }

  resize();
  return { render, resize, pick, pan, zoom, rotate, MAX_LEVEL };
}
