// 의식주 — 3D 장면 (어두운 판타지). 규칙 좌표 (x, z)를 그대로 월드 좌표로 쓴다.
// 그리기만 한다: 상태는 읽기만 하고 바꾸지 않는다.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ITEMS, ORES } from './data.mjs';
import { rng, hash, isWall } from './world.mjs';

const MOBILE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// ---- 질감 만들기 (이어 붙여도 이음매가 없는 잡음) ----
function tileNoise(size, cx, cy, seed) {
  const r = rng(seed);
  const g = new Float32Array(cx * cy).map(() => r());
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cy, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cy) * cx, r1 = ((y0 + 1) % cy) * cx;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const a = x0 % cx, b = (x0 + 1) % cx;
      const top = g[r0 + a] + (g[r0 + b] - g[r0 + a]) * sx;
      const bot = g[r1 + a] + (g[r1 + b] - g[r1 + a]) * sx;
      out[y * size + x] = top + (bot - top) * sy;
    }
  }
  return out;
}
function fbm(size, cx, cy, oct, seed, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < oct; o++) {
    const n = tileNoise(size, cx << o, cy << o, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
function dataTex(size, data, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
// 높이 → 색·법선 지도
function texSet(size, height, colorOf) {
  const col = new Uint8Array(size * size * 4), nor = new Uint8Array(size * size * 4);
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const [r, g, b] = colorOf(i, height[i]);
    col[i * 4] = r; col[i * 4 + 1] = g; col[i * 4 + 2] = b; col[i * 4 + 3] = 255;
    const dx = (h(x + 1, y) - h(x - 1, y)) * 6, dy = (h(x, y + 1) - h(x, y - 1)) * 6;
    const l = Math.hypot(dx, dy, 1);
    nor[i * 4] = (-dx / l * 0.5 + 0.5) * 255; nor[i * 4 + 1] = (dy / l * 0.5 + 0.5) * 255; nor[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; nor[i * 4 + 3] = 255;
  }
  return { map: dataTex(size, col, true), normal: dataTex(size, nor, false) };
}
const clamp255 = (v) => Math.max(0, Math.min(255, v * 255));
function makeTextures() {
  const N = MOBILE ? 256 : 512;
  const T = {};
  { // 바위: 굵은 굴곡 + 갈라진 틈
    const base = fbm(N, 4, 4, 6, 11, 0.55), crack = fbm(N, 6, 6, 3, 23), tint = fbm(N, 2, 2, 2, 37);
    const hgt = new Float32Array(N * N);
    for (let i = 0; i < hgt.length; i++) {
      const c = 1 - Math.min(1, Math.abs(crack[i] - 0.5) / 0.025);
      hgt[i] = base[i] - c * 0.25;
    }
    T.rock = texSet(N, hgt, (i, v) => { const k = tint[i]; const g = 0.32 + v * 0.75; return [clamp255(g * (0.98 + k * 0.08)), clamp255(g * 0.95), clamp255(g * (0.86 + (1 - k) * 0.1))]; });
  }
  { // 흙: 고운 잡음 + 자갈 점
    const base = fbm(N, 8, 8, 6, 51, 0.6), peb = fbm(N, 32, 32, 2, 61);
    const hgt = new Float32Array(N * N);
    for (let i = 0; i < hgt.length; i++) hgt[i] = base[i] * 0.75 + Math.max(0, peb[i] - 0.7) * 1.2;
    T.dirt = texSet(N, hgt, (i, v) => { const g = 0.45 + v * 0.45; return [clamp255(g), clamp255(g * 0.9), clamp255(g * 0.78)]; });
  }
  { // 나무: 길쭉한 결 + 널판 이음
    const grain = fbm(N, 2, 40, 4, 71), knots = fbm(N, 4, 8, 2, 81);
    const hgt = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const seam = (x % (N / 4)) < 2 ? 0.35 : 0;
      hgt[i] = grain[i] * 0.7 + knots[i] * 0.3 - seam;
    }
    T.wood = texSet(N, hgt, (i, v) => { const g = 0.3 + v * 0.6; return [clamp255(g), clamp255(g * 0.82), clamp255(g * 0.66)]; });
  }
  { // 천·가죽
    const base = fbm(N, 16, 16, 3, 91);
    const hgt = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) hgt[y * N + x] = base[y * N + x] * 0.6 + (Math.sin(x * 1.6) * Math.sin(y * 1.6)) * 0.08;
    T.cloth = texSet(N, hgt, (i, v) => { const g = 0.55 + v * 0.45; return [clamp255(g), clamp255(g), clamp255(g)]; });
  }
  { // 쇠: 긁힌 자국
    const base = fbm(N, 6, 6, 4, 101), scr = fbm(N, 64, 2, 2, 111);
    const hgt = new Float32Array(N * N);
    for (let i = 0; i < hgt.length; i++) hgt[i] = base[i] * 0.5 + scr[i] * 0.3;
    T.metal = texSet(N, hgt, (i, v) => { const g = 0.5 + v * 0.5; return [clamp255(g), clamp255(g), clamp255(g)]; });
  }
  return T;
}

// ---- 도형 도우미 ----
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
function lumpy(radius, detail, seed, amount = 0.22) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const r = rng(seed);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 1 + (r() - 0.5) * 2 * amount);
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

const PICK_COLORS = [0x6a6862, 0xa8643a, 0x9aa2aa, 0xd8aa40, 0x7ad8e8];

// 색보정: 채도 낮추기, 어두운 곳은 푸르게·밝은 곳은 따뜻하게, 비네트, 필름 입자
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.85 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; varying vec2 vUv;
    float rand(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 0.88);
      float sh = 1.0 - smoothstep(0.0, 0.35, l);
      c *= mix(vec3(1.0), vec3(0.86, 0.98, 1.12), sh * 0.6);
      c *= mix(vec3(1.0), vec3(1.08, 1.0, 0.88), smoothstep(0.4, 1.2, l));
      c = pow(max(c, 0.0), vec3(1.05)) * 1.08;
      float d = distance(vUv, vec2(0.5));
      c *= mix(1.0, smoothstep(0.85, 0.25, d), vignette);
      c += (rand(vUv * 731.0) - 0.5) * 0.012 * (1.0 - min(l, 1.0));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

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

  const T = makeTextures();
  for (const set of Object.values(T)) for (const t of Object.values(set)) t.anisotropy = ANISO;
  const rep = (tex, n) => { const t = tex.clone(); t.repeat.set(n, n); t.needsUpdate = true; return t; };
  const matCache = new Map();
  // kind: rock·dirt·wood·cloth·metal 질감에 색을 입힌 재질
  function M(kind, color, o = {}) {
    const key = kind + color + JSON.stringify(o);
    if (!matCache.has(key)) {
      const set = kind && T[kind];
      matCache.set(key, new THREE.MeshStandardMaterial({
        color, roughness: 0.9, metalness: 0, envMapIntensity: 0.25,
        ...(set ? { map: set.map, normalMap: set.normal, normalScale: new THREE.Vector2(1.2, 1.2) } : {}),
        ...o,
      }));
    }
    return matCache.get(key);
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 160);
  const view = { yaw: 0, dist: 12, distT: 12, pitch: 0.98, target: new THREE.Vector3(), shake: 0 };

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.6, 0.85);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffb27a, 1.6);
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
  aura.shadow.camera.near = 0.2;
  scene.add(hemi, sun, sun.target, aura);
  const glowLights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 4.5, 1.6); scene.add(l); return l; });
  const fireLights = Array.from({ length: MOBILE ? 3 : 4 }, () => { const l = new THREE.PointLight(0xff8a3a, 0, 9, 1.5); scene.add(l); return l; });

  let world = new THREE.Group();
  scene.add(world);
  let worldKey = '';
  let fires = [];
  let pendingFires = [];
  let wallMesh = null, wallItems = [];
  let mode = 'village';
  let lids = [], spinners = [];

  // ---- 불 ----
  function makeFire(size = 1, power = 1) {
    const g = new THREE.Group();
    const outer = glowSprite(0xff6a20, 1.1 * size, 0.55);
    const inner = glowSprite(0xffc060, 0.55 * size, 0.9);
    outer.position.y = 0.15 * size; inner.position.y = 0.1 * size;
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.07 * size, 0.28 * size, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb050).multiplyScalar(3), toneMapped: false }));
    core.position.y = 0.12 * size;
    g.add(outer, inner, core);
    pendingFires.push({ obj: g, outer, inner, core, size, power, phase: Math.random() * 10 });
    return g;
  }
  function settleFires() {
    world.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    fires = pendingFires.map((f) => { f.obj.getWorldPosition(v); return { ...f, x: v.x, y: v.y + 0.2, z: v.z }; });
    pendingFires = [];
  }

  // ---- 소품 ----
  function barrel(s = 1) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.26 * s, 0.24 * s, 0.7 * s, 14), M('wood', 0x6a4a30), 0, 0.35 * s, 0));
    for (const y of [0.12, 0.58]) g.add(mesh(new THREE.CylinderGeometry(0.265 * s, 0.265 * s, 0.05 * s, 14, 1, true), M('metal', 0x3a3632, { metalness: 0.7, roughness: 0.5 }), 0, y * s, 0));
    return g;
  }
  function crate(s = 1) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(0.6 * s, 0.6 * s, 0.6 * s), M('wood', 0x7a5a3a), 0, 0.3 * s, 0));
    const band = M('wood', 0x4a3420);
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.06 * s, 0.62 * s, 0.62 * s), band, sx * 0.27 * s, 0.3 * s, 0));
    return g;
  }
  function rockProp(r, s, color = 0x6a6258) {
    const m = mesh(lumpy(s, 1, Math.floor(r() * 9999), 0.25), M('rock', color));
    m.rotation.set(r() * 3, r() * 3, r() * 3);
    m.scale.y = 0.6 + r() * 0.4;
    return m;
  }

  // ---- 광석 덩이 ----
  function makeNode(n) {
    const o = ORES[n.type];
    const item = ITEMS[o.item];
    const r = rng(hash(n.id, 77));
    const g = new THREE.Group();
    const rock = mesh(lumpy(0.42, 2, hash(n.id, 5), 0.16), M('rock', new THREE.Color(o.rock).multiplyScalar(0.8).getHex()));
    rock.scale.set(1 + r() * 0.15, 0.68 + r() * 0.2, 1 + r() * 0.15);
    rock.rotation.y = r() * 6;
    rock.position.y = 0.22;
    g.add(rock);
    if (n.type !== 'stone') {
      const metal = ['copper', 'iron', 'silver', 'gold'].includes(o.item);
      const k = 6 + Math.floor(r() * 4) + (n.big ? 6 : 0);
      const mat = o.glow
        ? new THREE.MeshStandardMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 1.3, roughness: 0.15, metalness: 0.1, envMapIntensity: 1.2, flatShading: true })
        : new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.32, metalness: metal ? 0.9 : 0.3, envMapIntensity: 1.4, emissive: item.color, emissiveIntensity: 0.1, flatShading: true });
      const geo = o.glow ? new THREE.CylinderGeometry(0, 0.07, 0.4, 6, 1) : new THREE.DodecahedronGeometry(0.085, 0);
      for (let i = 0; i < k; i++) {
        const a = r() * Math.PI * 2, up = 0.1 + r() * 0.36;
        const c = mesh(geo, mat);
        const rad = 0.3 + r() * 0.07;
        c.position.set(Math.cos(a) * rad, up, Math.sin(a) * rad);
        if (o.glow) {
          const s = 0.7 + r() * 0.9;
          c.scale.set(s, s * (1 + r()), s);
          c.lookAt(c.position.x * 3, up + 0.6, c.position.z * 3);
          c.rotateX(Math.PI / 2);
        } else {
          c.scale.set(1 + r() * 0.8, 0.5 + r() * 0.4, 1 + r() * 0.8);
          c.rotation.set(r() * 3, r() * 3, r() * 3);
        }
        g.add(c);
      }
      if (o.glow || n.big) {
        const halo = glowSprite(item.color, n.big ? 1.8 : 1.1, 0.22);
        halo.position.y = 0.4;
        g.add(halo);
      }
      if (n.big) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const c = mesh(new THREE.CylinderGeometry(0, 0.08, 0.5, 6, 1), mat, Math.cos(a) * 0.16, 0.6, Math.sin(a) * 0.16);
          c.scale.set(1.3, 1.8, 1.3);
          c.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
          g.add(c);
        }
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const a = r() * 6;
        const p = rockProp(r, 0.1 + r() * 0.06, 0x5a544c);
        p.position.set(Math.cos(a) * 0.45, 0.04, Math.sin(a) * 0.45);
        g.add(p);
      }
    }
    g.position.set(n.x, 0, n.z);
    g.userData = { nodeId: n.id, wobble: 0, maxHp: n.hp, size: n.big ? 1.5 : 1 };
    return g;
  }

  // ---- 광부: 두건 쓴 사람 비율 인형, 관절을 코드로 움직인다 ----
  const miner = new THREE.Group();
  scene.add(miner);
  const J = {};
  let pickHead = null;
  {
    const skin = M(null, 0x7a5a48, { roughness: 0.75 });
    const leather = M('cloth', 0x4a3628, { roughness: 0.85 });
    const dark = M('cloth', 0x2a2622, { roughness: 0.95, side: THREE.DoubleSide });
    const hoodMat = M('cloth', 0x34302a, { roughness: 0.95, side: THREE.DoubleSide });
    const iron = M('metal', 0x5a5650, { metalness: 0.75, roughness: 0.45, envMapIntensity: 0.6 });
    const boot = M('cloth', 0x2a1e16, { roughness: 0.8 });
    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);
    const root = new THREE.Group();
    root.scale.setScalar(0.88);
    miner.add(root);
    const hips = J.hips = new THREE.Group();
    hips.position.y = 0.95;
    root.add(hips);
    hips.add(mesh(new THREE.BoxGeometry(0.34, 0.2, 0.22), leather, 0, 0, 0));
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.1, -0.06, 0);
      hips.add(leg);
      leg.add(mesh(cap(0.075, 0.3), leather, 0, -0.21, 0));
      const knee = new THREE.Group();
      knee.position.y = -0.43;
      leg.add(knee);
      knee.add(mesh(cap(0.065, 0.3), leather, 0, -0.19, 0));
      knee.add(mesh(new THREE.BoxGeometry(0.13, 0.12, 0.26), boot, 0, -0.42, 0.04));
      J[side < 0 ? 'legL' : 'legR'] = leg;
      J[side < 0 ? 'kneeL' : 'kneeR'] = knee;
    }
    const spine = J.spine = new THREE.Group();
    spine.position.y = 0.08;
    hips.add(spine);
    const chest = mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.48, 12), leather, 0, 0.26, 0);
    chest.scale.z = 0.72;
    spine.add(chest);
    spine.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 12), M('cloth', 0x1e1814), 0, 0.03, 0));
    spine.add(mesh(new THREE.BoxGeometry(0.07, 0.06, 0.03), iron, 0, 0.03, 0.13));
    // 망토: 앞이 트인 원통
    const cloak = J.cloak = new THREE.Group();
    cloak.position.set(0, 0.5, -0.02);
    spine.add(cloak);
    const cl = mesh(new THREE.CylinderGeometry(0.21, 0.36, 0.98, 14, 3, true, 0.75, Math.PI * 2 - 1.5), dark, 0, -0.48, 0);
    cl.scale.z = 0.8;
    cloak.add(cl);
    // 어깨 쇠붙이
    for (const side of [-1, 1]) {
      const pad = mesh(new THREE.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), iron, side * 0.22, 0.49, 0);
      pad.rotation.z = -side * 0.5;
      spine.add(pad);
    }
    // 머리와 두건
    const head = J.head = new THREE.Group();
    head.position.y = 0.55;
    spine.add(head);
    head.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), skin, 0, 0.02, 0));
    head.add(mesh(new THREE.SphereGeometry(0.105, 14, 12), skin, 0, 0.14, 0.01));
    const beard = mesh(new THREE.ConeGeometry(0.075, 0.16, 8), M('cloth', 0x2a2018), 0, 0.05, 0.07);
    beard.rotation.x = Math.PI + 0.35;
    head.add(beard);
    const hood = mesh(new THREE.SphereGeometry(0.15, 16, 12, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.72), hoodMat, 0, 0.15, -0.015);
    hood.scale.set(1, 1.12, 1.1);
    head.add(hood);
    const tail = mesh(new THREE.ConeGeometry(0.1, 0.32, 10, 1, true), hoodMat, 0, 0.05, -0.13);
    tail.rotation.x = -2.3;
    head.add(tail);
    head.add(mesh(new THREE.TorusGeometry(0.15, 0.045, 6, 16), hoodMat, 0, -0.02, 0).rotateX(Math.PI / 2));
    // 팔
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.24, 0.45, 0);
      spine.add(arm);
      arm.add(mesh(cap(0.058, 0.24), leather, 0, -0.15, 0));
      const fore = new THREE.Group();
      fore.position.y = -0.31;
      arm.add(fore);
      fore.add(mesh(cap(0.05, 0.22), leather, 0, -0.13, 0));
      fore.add(mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.13, 10), iron, 0, -0.17, 0));
      const hand = new THREE.Group();
      hand.position.y = -0.29;
      fore.add(hand);
      hand.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), M('cloth', 0x3a2a20), 0, 0, 0));
      J[side < 0 ? 'armL' : 'armR'] = arm;
      J[side < 0 ? 'foreL' : 'foreR'] = fore;
      J[side < 0 ? 'handL' : 'handR'] = hand;
    }
    // 곡괭이: 손에서 아래(-Y)로 자루가 뻗고 끝에 쇠머리
    const pick = new THREE.Group();
    J.handR.add(pick);
    pick.add(mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.86, 8), M('wood', 0x5a3a22), 0, -0.3, 0));
    pickHead = new THREE.MeshStandardMaterial({ color: PICK_COLORS[0], metalness: 0.85, roughness: 0.38, envMapIntensity: 0.8, map: T.metal.map, normalMap: T.metal.normal });
    const head2 = new THREE.Group();
    head2.position.y = -0.7;
    pick.add(head2);
    head2.add(mesh(new THREE.BoxGeometry(0.07, 0.09, 0.09), pickHead));
    for (const s of [-1, 1]) {
      const arm = mesh(new THREE.ConeGeometry(0.038, 0.32, 6), pickHead, 0, 0.02, s * 0.19);
      arm.rotation.x = s * (Math.PI / 2 - 0.22);
      head2.add(arm);
    }
    // 허리 등불
    const lamp = new THREE.Group();
    lamp.position.set(-0.19, 0.0, 0.06);
    spine.add(lamp);
    lamp.add(mesh(new THREE.BoxGeometry(0.07, 0.1, 0.07), iron, 0, -0.08, 0));
    lamp.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb060).multiplyScalar(3), toneMapped: false }), 0, -0.08, 0, false));
    const lg = glowSprite(0xffa050, 0.28, 0.4);
    lg.position.y = -0.08;
    lamp.add(lg);
    miner.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }

  // 자세 (라디안). 팔·다리는 +X 회전이면 뒤로, -X면 앞으로 간다.
  const anim = { run: 0, swing: 9, cheer: 9, reach: 9, moving: 0 };
  const POSE_KEYS = ['armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'legL', 'kneeL', 'legR', 'kneeR', 'spine', 'cloak', 'head'];
  const cur = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  function animate(dt, moving) {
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
    // 휘두르기: 0~0.45 들어 올림, 0.45~0.58 내려침, 이후 회복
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
    // 불티: 가까운 불에서 피어오른다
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

  // 카메라와 광부 사이의 벽은 낮춰서 광부가 보이게 한다
  const cutM = new THREE.Matrix4(), cutS = new THREE.Vector3(), cutP = new THREE.Vector3();
  function cutaway(px, pz, dt) {
    if (!wallMesh) return;
    const cx = Math.sin(view.yaw), cz = Math.cos(view.yaw);
    const reach = 3 + (1.4 - view.pitch) * 6;
    let dirty = false;
    for (let i = 0; i < wallItems.length; i++) {
      const w = wallItems[i];
      const dx = w.pos.x - px, dz = w.pos.z - pz;
      const along = dx * cx + dz * cz, perp = Math.abs(dx * cz - dz * cx);
      const want = along > -0.6 && along < reach && perp < 1.5 + along * 0.3 ? 0.12 : 1;
      if (Math.abs(w.cur - want) < 0.01) continue;
      w.cur += (want - w.cur) * Math.min(1, dt * 10);
      cutS.copy(w.scale).setY(w.scale.y * w.cur);
      cutM.compose(cutP.copy(w.pos).setY(w.pos.y * w.cur), w.quat, cutS);
      wallMesh.setMatrixAt(i, cutM);
      dirty = true;
    }
    if (dirty) wallMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- 공통 ----
  function skyDome(top, bottom) {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = smoothstep(-0.1, 0.5, vP.y); gl_FragColor = vec4(mix(bottom, top, t), 1.0); }',
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), m);
    sky.userData.sky = true;
    return sky;
  }
  function sign(text) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(14,11,8,.82)'; x.fillRect(8, 10, 240, 44);
    x.strokeStyle = '#7a6440'; x.lineWidth = 2; x.strokeRect(9, 11, 238, 42);
    x.fillStyle = '#d8b878'; x.font = '600 26px "Noto Serif KR", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 33);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false, transparent: true }));
    sp.scale.set(1.6, 0.4, 1);
    return sp;
  }
  function torchPost(h = 1.6) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, h, 7), M('wood', 0x4a3420), 0, h / 2, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.14, 8, 1, true), M('metal', 0x2a2826, { metalness: 0.7, side: THREE.DoubleSide }), 0, h + 0.02, 0));
    const f = makeFire(0.8);
    f.position.y = h + 0.05;
    g.add(f);
    return g;
  }
  function brazier() {
    const g = new THREE.Group();
    const iron = M('metal', 0x2e2a26, { metalness: 0.7, roughness: 0.5 });
    for (let i = 0; i < 3; i++) {
      const leg = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 5), iron, Math.cos(i * 2.1) * 0.18, 0.38, Math.sin(i * 2.1) * 0.18);
      leg.rotation.set(Math.sin(i * 2.1) * 0.25, 0, -Math.cos(i * 2.1) * 0.25);
      g.add(leg);
    }
    g.add(mesh(new THREE.CylinderGeometry(0.3, 0.16, 0.22, 10, 1, true), M('metal', 0x2e2a26, { metalness: 0.7, side: THREE.DoubleSide }), 0, 0.85, 0));
    g.add(mesh(new THREE.CircleGeometry(0.27, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a10).multiplyScalar(2), toneMapped: false }), 0, 0.9, 0, false).rotateX(-Math.PI / 2));
    const f = makeFire(1.4);
    f.position.y = 0.92;
    g.add(f);
    return g;
  }

  // ---- 마을: 해 질 녘 광산 야영지 ----
  const hillAt = (x, z, w, h) => {
    const dx = Math.max(0, Math.abs(x - w / 2) - w / 2), dz = Math.max(0, Math.abs(z - h / 2) - h / 2);
    const out = Math.hypot(dx, dz);
    return out > 1 ? Math.pow(Math.min(1, (out - 1) / 14), 1.5) * (3 + noise2(x * 0.12, z * 0.12, 3) * 9) : 0;
  };
  function pine(x, z, s, r) {
    const t = new THREE.Group();
    t.add(mesh(new THREE.CylinderGeometry(0.06 * s, 0.12 * s, 1.2 * s, 6), M('wood', 0x3a2a1e), 0, 0.6 * s, 0));
    const needle = M('cloth', [0x1c2620, 0x202a1e, 0x18221c][Math.floor(r() * 3)], { roughness: 1 });
    for (let k = 0; k < 4; k++) t.add(mesh(new THREE.ConeGeometry((0.75 - k * 0.14) * s, (1.0 - k * 0.1) * s, 7), needle, 0, (0.9 + k * 0.5) * s, 0));
    t.position.set(x, 0, z);
    t.rotation.y = r() * 6;
    return t;
  }
  function deadTree(x, z, s, r) {
    const t = new THREE.Group();
    const bark = M('wood', 0x2e2620);
    const branch = (parent, len, rad, depth) => {
      const b = new THREE.Group();
      b.add(mesh(new THREE.CylinderGeometry(rad * 0.6, rad, len, 5), bark, 0, len / 2, 0));
      parent.add(b);
      if (depth > 0) for (let i = 0; i < 2 + (r() < 0.4 ? 1 : 0); i++) {
        const c = branch(b, len * (0.55 + r() * 0.2), rad * 0.6, depth - 1);
        c.position.y = len * (0.6 + r() * 0.35);
        c.rotation.set((r() - 0.5) * 1.6, r() * 6, (r() - 0.5) * 1.6);
      }
      return b;
    };
    branch(t, 1.6 * s, 0.12 * s, 3);
    t.position.set(x, 0, z);
    return t;
  }
  function shack(roofColor) {
    const h = new THREE.Group();
    const wood = M('wood', 0x5a4230), beam = M('wood', 0x3a2a1c);
    h.add(mesh(new THREE.BoxGeometry(2.6, 0.35, 2.2), M('rock', 0x5a564e), 0, 0.17, 0));
    h.add(mesh(new THREE.BoxGeometry(2.3, 1.35, 1.9), wood, 0, 1.0, 0));
    for (const x of [-1.15, 1.15]) for (const z of [-0.95, 0.95]) h.add(mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), beam, x, 1.0, z));
    h.add(mesh(new THREE.BoxGeometry(2.45, 0.14, 0.14), beam, 0, 1.66, 0.96));
    const shape = new THREE.Shape();
    shape.moveTo(-1.55, 0); shape.lineTo(0, 1.35); shape.lineTo(1.55, 0); shape.lineTo(-1.55, 0);
    h.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.5, bevelEnabled: false }), M('wood', roofColor), 0, 1.68, -1.25));
    h.add(mesh(new THREE.BoxGeometry(0.6, 1.0, 0.08), M('wood', 0x2e2218), 0, 0.85, 0.97));
    const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(1.6), toneMapped: false });
    h.add(mesh(new THREE.BoxGeometry(0.32, 0.28, 0.05), glass, 0.72, 1.12, 0.97, false));
    h.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.1), beam, 0.72, 0.95, 1.0));
    h.add(mesh(new THREE.BoxGeometry(0.36, 0.9, 0.36), M('rock', 0x4a4640), -0.7, 2.55, -0.4));
    return h;
  }

  function buildVillage(s) {
    mode = 'village';
    const g = new THREE.Group();
    const { w, h } = s.map;
    const cx = w / 2, cz = h / 2;
    scene.background = new THREE.Color(0x8a9aae);
    scene.fog = new THREE.FogExp2(0x9aa4b0, 0.018);
    g.add(skyDome(0x4a6a96, 0xc8b49a));
    hemi.color.set(0xb8c8e0); hemi.groundColor.set(0x5a4a34); hemi.intensity = 1.1;
    sun.color.set(0xffd2a0); sun.intensity = 2.8; sun.castShadow = true;
    aura.intensity = 0; aura.castShadow = false; aura.visible = false;
    for (const l of glowLights) l.visible = false;
    bloom.strength = 0.45; bloom.threshold = 0.85; bloom.radius = 0.6;
    grade.uniforms.vignette.value = 0.45;
    renderer.toneMappingExposure = 1.15;
    const r = rng(11);

    // 땅: 진흙·풀·길 (꼭짓점 색 × 흙 질감)
    const geo = new THREE.PlaneGeometry(110, 110, 110, 110);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const mud = new THREE.Color(0xb09a7c), grass = new THREE.Color(0x8a9a5e), path = new THREE.Color(0xd0bc9c), c = new THREE.Color();
    const onPath = (x, z) => (Math.abs(x - 12) < 0.9 && z > 3.5 && z < 15.5) || (Math.abs(z - 11) < 0.75 && x > 4 && x < 20) || Math.hypot(x - 8.5, z - 13.5) < 1.6;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
      pos.setY(i, hillAt(x, z, w, h) + (noise2(x * 0.7, z * 0.7, 9) - 0.5) * 0.08);
      c.copy(mud).lerp(grass, Math.min(1, Math.max(0, noise2(x * 0.3, z * 0.3, 1) * 1.6 - 0.4)));
      if (onPath(x, z)) c.copy(path).multiplyScalar(0.85 + noise2(x * 2, z * 2, 4) * 0.25);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: rep(T.dirt.map, 40), normalMap: rep(T.dirt.normal, 40), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.95, envMapIntensity: 0.15 });
    g.add(mesh(geo, groundMat, cx, 0, cz, false));

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();
    // 마른 풀 포기
    const N = 2200;
    const blades = new THREE.InstancedMesh(new THREE.ConeGeometry(0.018, 0.24, 3), M(null, 0xffffff, { roughness: 1 }), N);
    for (let i = 0; i < N; i++) {
      let x, z, tries = 0;
      do { x = 1 + r() * (w - 2); z = 1 + r() * (h - 2); tries++; } while ((onPath(x, z) || noise2(x * 0.3, z * 0.3, 1) < 0.45) && tries < 20);
      const k = 0.6 + r() * 1.0;
      blades.setMatrixAt(i, m4.compose(p3.set(x, 0.13 * k, z), q.setFromEuler(e.set((r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6)), sc.set(k, k, k)));
      blades.setColorAt(i, col.set(0x6a7a40).lerp(new THREE.Color(0xb0a060), r() * 0.6));
    }
    blades.receiveShadow = true;
    g.add(blades);
    // 돌
    for (let i = 0; i < 40; i++) {
      const x = 1 + r() * (w - 2), z = 1 + r() * (h - 2);
      if (onPath(x, z)) continue;
      const m = rockProp(r, 0.12 + r() * 0.25);
      m.position.set(x, 0.05, z);
      g.add(m);
    }
    // 나무: 둘레에 어두운 침엽수와 죽은 나무
    for (let i = 0; i < 150; i++) {
      const a = r() * Math.PI * 2, d = 0.6 + r() * 1.6;
      const x = cx + Math.cos(a) * (w / 2 + 1.5) * d, z = cz + Math.sin(a) * (h / 2 + 1.5) * d;
      if (x > -0.8 && x < w + 0.8 && z > -0.8 && z < h + 0.8) continue;
      if (Math.abs(x - 12) < 5 && z < 0 && z > -6) continue;
      const t = r() < 0.75 ? pine(x, z, 1 + r() * 1.3, r) : deadTree(x, z, 0.9 + r() * 0.8, r);
      t.position.y = hillAt(x, z, w, h);
      g.add(t);
    }
    // 목책
    const stakeGeo = new THREE.CylinderGeometry(0.09, 0.1, 1.7, 6), tipGeo = new THREE.ConeGeometry(0.1, 0.3, 6);
    const stakeMat = M('wood', 0x4a3a2a);
    const stakes = [];
    for (let x = 0.2; x < w; x += 0.42) { stakes.push([x, 0.15]); stakes.push([x, h - 0.15]); }
    for (let z = 0.6; z < h - 0.3; z += 0.42) { stakes.push([0.15, z]); stakes.push([w - 0.15, z]); }
    const usable = stakes.filter(([x, z]) => !(z < 1 && Math.abs(x - 12) < 3.4) && !(z > h - 1 && Math.abs(x - 12) < 1.4));
    const st1 = new THREE.InstancedMesh(stakeGeo, stakeMat, usable.length), st2 = new THREE.InstancedMesh(tipGeo, stakeMat, usable.length);
    usable.forEach(([x, z], i) => {
      const hh = 0.85 + r() * 0.3, lean = (r() - 0.5) * 0.12;
      q.setFromEuler(e.set(lean, r() * 6, (r() - 0.5) * 0.12));
      st1.setMatrixAt(i, m4.compose(p3.set(x, 0.85 * hh, z), q, sc.set(1, hh, 1)));
      st2.setMatrixAt(i, m4.compose(p3.set(x, 1.7 * hh + 0.12, z), q, sc.set(1, 1, 1)));
    });
    st1.castShadow = st2.castShadow = st1.receiveShadow = true;
    g.add(st1, st2);
    // 모닥불
    {
      const fire = new THREE.Group();
      fire.position.set(8.5, 0, 13.5);
      for (let i = 0; i < 9; i++) { const st = rockProp(r, 0.13, 0x4a4640); st.position.set(Math.cos(i * 0.7) * 0.5, 0.05, Math.sin(i * 0.7) * 0.5); fire.add(st); }
      for (let i = 0; i < 4; i++) { const log = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.7, 6), M('wood', 0x2a1e16), 0, 0.12, 0); log.rotation.set(Math.PI / 2 - 0.3, i * 0.8, 0); fire.add(log); }
      const f = makeFire(1.8, 1.4);
      f.position.y = 0.12;
      fire.add(f);
      for (const [lx, lz, ry] of [[-1.2, 0.3, 0.2], [0.9, 1.0, 2.1]]) { const lg = mesh(new THREE.CylinderGeometry(0.14, 0.15, 1.1, 8), M('wood', 0x4a3424), lx, 0.15, lz); lg.rotation.set(0, ry, Math.PI / 2); fire.add(lg); }
      g.add(fire);
    }
    // 길가 횃불·짐
    for (const [x, z] of [[10.6, 5], [13.4, 5], [10.6, 12.4], [15, 10], [4.5, 10.2]]) { const t = torchPost(); t.position.set(x, 0, z); g.add(t); }
    const put = (o, x, z, ry = 0) => { o.position.set(x, 0, z); o.rotation.y = ry; g.add(o); };
    put(barrel(), 10.1, 9.6); put(barrel(0.9), 9.6, 10.1, 1); put(crate(), 14.1, 9.7, 0.3); put(crate(0.8), 14.5, 10.3, 0.9);
    put(crate(), 20.4, 9.4, -0.4); put(barrel(), 3.6, 9.6); put(crate(0.7), 13.8, 3.6, 0.5);
    for (const st of s.stations) g.add(makeStation(st));
    return g;
  }

  function makeStation(st) {
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    if (st.type === 'home') g.add(shack(0x3a2a22));
    else if (st.type === 'shop') {
      // 천막 노점
      const wood = M('wood', 0x4a3424);
      for (const [x, z] of [[-1, 0.5], [1, 0.5], [-1, -0.8], [1, -0.8]]) g.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 2, 6), wood, x, 1, z));
      const top = mesh(new THREE.PlaneGeometry(2.4, 1.8, 6, 4), M('cloth', 0x6a2a22, { side: THREE.DoubleSide }), 0, 2.05, -0.15);
      top.rotation.x = -Math.PI / 2 + 0.2;
      g.add(top);
      g.add(mesh(new THREE.BoxGeometry(2, 0.7, 0.6), M('wood', 0x5a4230), 0, 0.35, 0.8));
      ['copper', 'iron', 'gold', 'crystal'].forEach((k, i) => {
        g.add(mesh(new THREE.DodecahedronGeometry(0.08, 0), new THREE.MeshStandardMaterial({ color: ITEMS[k].color, metalness: 0.8, roughness: 0.3, flatShading: true }), -0.6 + i * 0.4, 0.75, 0.8));
      });
      g.add(crate(0.7).translateX(-1.3).translateZ(-0.4), barrel(0.8).translateX(1.4).translateZ(-0.2));
      const lamp = makeFire(0.5);
      lamp.position.set(0.9, 1.7, 0.5);
      g.add(lamp, mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), M('metal', 0x2a2826, { metalness: 0.7 }), 0.9, 1.75, 0.5));
    } else if (st.type === 'smith') {
      // 대장간: 지붕만 있는 작업장, 화덕·모루
      const wood = M('wood', 0x3a2a1c);
      for (const [x, z] of [[-1.2, 0.9], [1.2, 0.9], [-1.2, -0.9], [1.2, -0.9]]) g.add(mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), wood, x, 1.1, z));
      const roof = mesh(new THREE.BoxGeometry(2.8, 0.12, 2.3), M('wood', 0x2e2620), 0, 2.25, 0);
      roof.rotation.x = 0.12;
      g.add(roof);
      g.add(mesh(new THREE.BoxGeometry(1.1, 0.8, 0.9), M('rock', 0x5a524a), -0.5, 0.4, -0.4));
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.05, 0.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4a10).multiplyScalar(2.5), toneMapped: false }), -0.5, 0.81, -0.4, false));
      g.add(mesh(new THREE.BoxGeometry(0.5, 1.6, 0.5), M('rock', 0x4a4640), -0.5, 1.6, -0.6));
      const f = makeFire(1.1);
      f.position.set(-0.5, 0.82, -0.4);
      g.add(f);
      const iron = M('metal', 0x3a3836, { metalness: 0.85, roughness: 0.4 });
      g.add(mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 8), M('wood', 0x3a2a1c), 0.6, 0.22, 0.5));
      g.add(mesh(new THREE.BoxGeometry(0.5, 0.18, 0.22), iron, 0.6, 0.54, 0.5));
      const horn = mesh(new THREE.ConeGeometry(0.08, 0.25, 6), iron, 0.95, 0.56, 0.5);
      horn.rotation.z = -Math.PI / 2;
      g.add(horn);
      g.userData.sparkAt = { x: st.x + 0.6, y: 0.7, z: st.z + 0.5 };
      spinners.push(g);
    } else if (st.type === 'board') {
      const wood = M('wood', 0x4a3424);
      g.add(mesh(new THREE.BoxGeometry(0.12, 1.7, 0.12), wood, -0.6, 0.85, 0), mesh(new THREE.BoxGeometry(0.12, 1.7, 0.12), wood, 0.6, 0.85, 0));
      g.add(mesh(new THREE.BoxGeometry(1.35, 0.85, 0.07), M('wood', 0x5a4230), 0, 1.15, 0));
      g.add(mesh(new THREE.BoxGeometry(1.5, 0.1, 0.25), M('wood', 0x2e2218), 0, 1.65, 0));
      for (const [x, y, c] of [[-0.35, 1.2, 0xc8b898], [0.05, 1.08, 0xb8a888], [0.38, 1.2, 0xd0c0a0]]) {
        const sheet = mesh(new THREE.PlaneGeometry(0.3, 0.42), M('cloth', c, { side: THREE.DoubleSide }), x, y, 0.045);
        sheet.rotation.z = x * 0.25;
        g.add(sheet);
      }
    } else if (st.type === 'mine') {
      const r = rng(5);
      for (let i = 0; i < 24; i++) {
        const a = Math.PI * (i / 23), d = 2 + r() * 1.6;
        const m = rockProp(r, 0.9 + r() * 1.0, 0x5a544c);
        m.position.set(Math.cos(a) * d * 1.3, 0.3 + r() * 1.6, -Math.sin(a) * d * 0.8 - 0.7);
        m.scale.y = 1;
        g.add(m);
      }
      g.add(mesh(lumpy(3.2, 2, 99, 0.18), M('rock', 0x55504a), 0, 1.8, -3.2));
      g.add(mesh(new THREE.CircleGeometry(1.05, 24), new THREE.MeshBasicMaterial({ color: 0x020202 }), 0, 1.05, -0.3, false));
      const wood = M('wood', 0x4a3424);
      g.add(mesh(new THREE.BoxGeometry(0.22, 2.3, 0.22), wood, -1.1, 1.15, 0), mesh(new THREE.BoxGeometry(0.22, 2.3, 0.22), wood, 1.1, 1.15, 0), mesh(new THREE.BoxGeometry(2.8, 0.26, 0.28), wood, 0, 2.3, 0));
      for (const sx of [-1.7, 1.7]) { const b = brazier(); b.position.set(sx, 0, 0.5); g.add(b); }
      const rail = M('metal', 0x4a4846, { metalness: 0.85, roughness: 0.4 });
      for (const sx of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 3.4), rail, sx, 0.03, 1.5));
      for (let z = 0; z < 3.2; z += 0.42) g.add(mesh(new THREE.BoxGeometry(0.9, 0.05, 0.13), M('wood', 0x3a2a1c), 0, 0.01, z));
      const cart = new THREE.Group();
      cart.add(mesh(new THREE.BoxGeometry(0.75, 0.42, 0.55), M('wood', 0x4a3424), 0, 0.38, 0));
      for (const sx of [-0.33, 0.33]) for (const sz of [-0.2, 0.2]) cart.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), M('metal', 0x2a2826, { metalness: 0.8 }), sx, 0.12, sz).rotateZ(Math.PI / 2));
      for (let i = 0; i < 4; i++) cart.add(mesh(lumpy(0.13, 0, 300 + i, 0.25), M('rock', 0x6a5a4a), (i % 2 - 0.5) * 0.25, 0.62, (Math.floor(i / 2) - 0.5) * 0.2));
      cart.position.set(0, 0, 2.2);
      cart.rotation.y = Math.PI / 2;
      g.add(cart);
    } else if (st.type === 'up') {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.1, 10, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x6a7a90, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      beam.position.y = 5;
      g.add(beam);
      const rope = M('cloth', 0x6a5a40);
      for (const sx of [-0.22, 0.22]) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 4, 5), rope, sx, 2, 0));
      for (let y = 0.25; y < 3.8; y += 0.32) g.add(mesh(new THREE.BoxGeometry(0.5, 0.05, 0.06), M('wood', 0x5a4230), 0, y, 0));
      const l = new THREE.PointLight(0x9ab8e0, 2.5, 5, 1.6);
      l.position.y = 3;
      g.add(l);
      const pool = glowSprite(0x9ab8e0, 2.4, 0.06);
      pool.position.y = 0.05;
      g.add(pool);
      return g;
    } else if (st.type === 'down') {
      g.add(mesh(new THREE.CircleGeometry(0.75, 28), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0.02, 0, false).rotateX(-Math.PI / 2));
      const r = rng(9);
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2;
        const p = rockProp(r, 0.17 + r() * 0.1, 0x4a4640);
        p.position.set(Math.cos(a) * 0.85, 0.06, Math.sin(a) * 0.85);
        g.add(p);
      }
      const glow = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.78, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a9ad8).multiplyScalar(2.2), transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.03;
      glow.userData.pulse = true;
      g.add(glow);
      return g;
    } else if (st.type === 'chest') {
      const wood = M('wood', 0x5a3a22), iron = M('metal', 0x3a3632, { metalness: 0.8, roughness: 0.45 });
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.42, 0.5), wood, 0, 0.21, 0));
      for (const x of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.06, 0.44, 0.52), iron, x, 0.21, 0));
      const lid = new THREE.Group();
      lid.position.set(0, 0.42, -0.25);
      const top = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.8, 12, 1, false, 0, Math.PI), wood, 0, 0, 0.25);
      top.rotation.z = Math.PI / 2;
      lid.add(top);
      for (const x of [-0.3, 0.3]) { const b = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 12, 1, false, 0, Math.PI), iron, x, 0, 0.25); b.rotation.z = Math.PI / 2; lid.add(b); }
      lid.add(mesh(new THREE.BoxGeometry(0.1, 0.12, 0.04), M('metal', 0xb08a40, { metalness: 0.9, roughness: 0.3 }), 0, 0.02, 0.52));
      g.add(lid);
      lids.push({ lid, st });
      const halo = glowSprite(0xffc060, 1.2, 0.3);
      halo.position.y = 0.45;
      g.add(halo);
      g.rotation.y = Math.PI;
      return g;
    }
    const label = sign(st.name);
    label.position.y = st.type === 'mine' ? 3.6 : st.type === 'board' ? 2.15 : 3.5;
    g.add(label);
    return g;
  }

  // ---- 광산: 어두운 갱도 ----
  function buildMine(s) {
    mode = 'mine';
    const g = new THREE.Group();
    const { w, h } = s.map;
    const r = rng(hash(s.visits, s.floor));
    const deep = Math.min(1, s.floor / 20);
    scene.background = new THREE.Color(0x0c0d10);
    scene.fog = new THREE.FogExp2(0x101216, 0.045);
    hemi.color.set(0x8090b0); hemi.groundColor.set(0x2a2018); hemi.intensity = 0.55;
    sun.intensity = 0; sun.castShadow = false;
    aura.intensity = 16; aura.castShadow = true; aura.visible = true;
    for (const l of glowLights) l.visible = true;
    bloom.strength = 0.7; bloom.threshold = 0.7; bloom.radius = 0.7;
    grade.uniforms.vignette.value = 0.6;
    renderer.toneMappingExposure = 1.25;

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
    // 바닥: 벽 가까이일수록 어둡고 솟는다
    const geo = new THREE.PlaneGeometry(w, h, w * 2, h * 2);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const cA = new THREE.Color(0xa89480).lerp(new THREE.Color(0x868a9c), deep), cB = new THREE.Color(0x7a6a5a).lerp(new THREE.Color(0x64687a), deep), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + w / 2, z = pos.getZ(i) + h / 2;
      const nd = near(x, z);
      pos.setY(i, (noise2(x * 1.3, z * 1.3, 7) - 0.5) * 0.1 + Math.max(0, 0.6 - nd) * 0.3);
      c.copy(cA).lerp(cB, noise2(x * 0.6, z * 0.6, 2));
      c.multiplyScalar(0.4 + 0.6 * Math.min(1, nd / 1.4));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: rep(T.dirt.map, Math.max(w, h) / 2.5), normalMap: rep(T.dirt.normal, Math.max(w, h) / 2.5), normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.92, envMapIntensity: 0.05 });
    g.add(mesh(geo, floorMat, w / 2, 0, h / 2, false));

    // 벽: 빈칸과 닿은 벽만, 질감 입힌 바위 세 겹
    const cells = [];
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      if (!isWall(s.map, x, z)) continue;
      let edge = false;
      for (let dz = -1; dz <= 1 && !edge; dz++) for (let dx = -1; dx <= 1; dx++) if (!isWall(s.map, x + dx, z + dz)) { edge = true; break; }
      if (edge) cells.push([x, z]);
    }
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: rep(T.rock.map, 2), normalMap: rep(T.rock.normal, 2), normalScale: new THREE.Vector2(2, 2), roughness: 0.9, envMapIntensity: 0.08 });
    const walls = new THREE.InstancedMesh(lumpy(0.8, 2, 1234, 0.2), wallMat, cells.length * 3);
    const base = new THREE.Color(0xa89888).lerp(new THREE.Color(0x8a8ea0), deep);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();
    wallItems = [];
    let i = 0;
    for (const [x, z] of cells) {
      for (let k = 0; k < 3; k++) {
        const hh = 1 + r() * 1.4;
        p3.set(x + 0.5 + (r() - 0.5) * 0.5, k === 0 ? hh * 0.35 : k === 1 ? hh * 0.8 : hh * 1.25, z + 0.5 + (r() - 0.5) * 0.5);
        e.set(r() * 3, r() * 3, r() * 3);
        const wide = k === 0 ? 1.05 + r() * 0.3 : 0.8 + r() * 0.3;
        sc.set(wide, hh * (k === 0 ? 0.6 : 0.55), wide);
        walls.setMatrixAt(i, m4.compose(p3, q.setFromEuler(e), sc));
        walls.setColorAt(i, col.copy(base).multiplyScalar((0.6 + r() * 0.4) * (k === 2 ? 0.7 : 1)));
        wallItems.push({ pos: p3.clone(), quat: q.clone(), scale: sc.clone(), cur: 1 });
        i++;
      }
    }
    walls.castShadow = walls.receiveShadow = true;
    walls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    wallMesh = walls;
    g.add(walls);

    // 바닥 자갈
    const pebbles = new THREE.InstancedMesh(lumpy(0.07, 0, 77, 0.3), M('rock', 0xffffff), 160);
    for (let k = 0; k < 160; k++) {
      let x, z;
      do { x = r() * w; z = r() * h; } while (isWall(s.map, Math.floor(x), Math.floor(z)));
      const s2 = 0.5 + r() * 1.4;
      pebbles.setMatrixAt(k, m4.compose(p3.set(x, 0.02, z), q.setFromEuler(e.set(r(), r(), r())), sc.set(s2, s2 * 0.5, s2)));
      pebbles.setColorAt(k, col.copy(base).multiplyScalar(0.35 + r() * 0.3));
    }
    pebbles.receiveShadow = pebbles.castShadow = true;
    g.add(pebbles);

    const taken = (x, z) => s.nodes.some((n) => Math.floor(n.x) === x && Math.floor(n.z) === z) || s.stations.some((st) => Math.abs(st.x - x - 0.5) < 1.2 && Math.abs(st.z - z - 0.5) < 1.2);
    // 버팀목: 좁은 통로를 가로지르는 기둥·들보, 일부에 등불
    const timber = M('wood', 0x4a3828);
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
        const f = makeFire(0.55);
        f.position.set(0.25, 1.55, 0.13);
        sp.add(f, mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), M('metal', 0x2a2826, { metalness: 0.7 }), 0.25, 1.62, 0.13));
        sp.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 4), M('metal', 0x2a2826), 0.25, 1.78, 0.13));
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
      const stick = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.45, 6), M('wood', 0x3a2a1c), 0, 0, 0.1);
      stick.rotation.x = 0.5;
      t.add(stick, mesh(new THREE.BoxGeometry(0.08, 0.12, 0.05), M('metal', 0x2a2826, { metalness: 0.7 }), 0, -0.05, 0.02));
      const f = makeFire(0.75);
      f.position.set(0, 0.2, 0.2);
      t.add(f);
      g.add(t);
    }
    // 빛나는 수정 무리 (5층마다 색이 바뀜)
    const glowCol = [0x3ab8d8, 0x8a5ad8, 0x3ad89a, 0xd84a7a][Math.floor(s.floor / 5) % 4];
    const crystalMat = new THREE.MeshStandardMaterial({ color: glowCol, emissive: glowCol, emissiveIntensity: 1.6, roughness: 0.15, flatShading: true });
    for (let k = 0; k < 6 && wallSpots.length; k++) {
      const sp = takeSpot();
      const cg = new THREE.Group();
      for (let j = 0; j < 5; j++) {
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
    for (let k = 0; k < 6 && wallSpots.length; k++) {
      const sp = takeSpot();
      const o = r() < 0.5 ? rockProp(r, 0.25 + r() * 0.2, 0x5a544c) : r() < 0.5 ? crate(0.6) : barrel(0.7);
      o.position.set(sp.x + 0.5 + sp.dx * 0.25, o.position.y, sp.z + 0.5 + sp.dz * 0.25);
      o.rotation.y = r() * 6;
      g.add(o);
    }
    for (const st of s.stations) g.add(makeStation(st));
    return g;
  }

  function rebuild(s) {
    scene.remove(world);
    world.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of nodeMeshes.values()) scene.remove(m);
    nodeMeshes.clear();
    P.length = 0; SP.length = 0;
    for (const e of EM) e.life = 0;
    wallMesh = null; wallItems = []; fires = []; pendingFires = []; lids = []; spinners = [];
    world = s.where === 'village' ? buildVillage(s) : buildMine(s);
    scene.add(world);
    settleFires();
    view.target.set(s.player.x, 0, s.player.z);
  }

  // ---- 매 프레임 ----
  let time = 0, sparkClock = 0;
  const tv = new THREE.Vector3();
  function render(s, dt, ui = {}) {
    time += dt;
    const key = `${s.where}:${s.floor}:${s.visits}`;
    if (key !== worldKey) { worldKey = key; rebuild(s); }
    const p = s.player;

    // 덩이
    const live = new Set();
    for (const n of s.nodes) {
      live.add(n.id);
      let m = nodeMeshes.get(n.id);
      if (!m) { m = makeNode(n); nodeMeshes.set(n.id, m); scene.add(m); }
      const u = m.userData;
      u.wobble = Math.max(0, u.wobble - dt * 4);
      const k = (0.85 + 0.15 * Math.max(0, n.hp / u.maxHp)) * u.size;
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
    world.traverse((o) => {
      if (o.userData.pulse) o.material.opacity = 0.4 + Math.sin(time * 2.5) * 0.18;
      if (o.userData.sky) o.position.set(p.x, 0, p.z);
    });
    // 대장간 불똥
    sparkClock -= dt;
    if (sparkClock < 0) {
      sparkClock = 0.9 + Math.random() * 1.4;
      for (const g of spinners) { const a = g.userData.sparkAt; if (a && (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 200) sparkle(a.x, a.y, a.z, 0xffa040, 12, 0.7); }
    }

    // 광부
    miner.position.set(p.x, 0, p.z);
    let df = p.face - miner.rotation.y;
    df = Math.atan2(Math.sin(df), Math.cos(df));
    miner.rotation.y += df * Math.min(1, dt * 14);
    animate(dt, ui.moving);
    pickHead.color.set(PICK_COLORS[(ui.pick || 1) - 1]);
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
    cutaway(p.x, p.z, dt);

    // 카메라
    view.target.lerp(tv.set(p.x, 0.6, p.z), Math.min(1, dt * 7));
    view.dist += (view.distT - view.dist) * Math.min(1, dt * 10);
    const c = Math.cos(view.pitch);
    view.shake = Math.max(0, view.shake - dt * 3);
    const sh = view.shake * 0.08;
    camera.position.set(
      view.target.x + Math.sin(view.yaw) * c * view.dist + (Math.random() - 0.5) * sh,
      view.target.y + Math.sin(view.pitch) * view.dist + (Math.random() - 0.5) * sh,
      view.target.z + Math.cos(view.yaw) * c * view.dist,
    );
    camera.lookAt(view.target);
    if (mode === 'village') {
      sun.position.set(p.x - 14, 18, p.z - 8);
      sun.target.position.set(p.x, 0, p.z);
    }
    grade.uniforms.time.value = time % 100;
    composer.render(dt);
  }

  // 휘두른 결과를 화면에 보인다 (곡괭이가 내려치는 때에 맞춰)
  function onSwing(r) {
    anim.swing = 0;
    if (!r.node) return;
    const m = nodeMeshes.get(r.node.id);
    const color = ITEMS[ORES[r.node.type].item].color;
    const rockColor = new THREE.Color(ORES[r.node.type].rock).multiplyScalar(0.7).getHex();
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
    render, resize, pick, project, onSwing,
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
    get yaw() { return view.yaw; },
    ready: true,
  };
}
