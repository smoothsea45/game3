// 의식주 — 채굴 근접 화면: 광산 통바위 벽에 드러난 광맥을 곡괭이로 깨고 정으로 깎는다 (그리기만, 상태는 읽기만)
// 캐는 면은 칸이 없는 통바위 벽(절리·깨진 결)이고, 광맥 띠가 비스듬히 가로지른다. 벽은 화면 밖까지 이어진다.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ITEMS, ORES, HOSTS, FACE, DIG, BLOCKS, BEAT } from './data.mjs';
import { veinAt, faceBase, lumpGrade } from './sim.mjs';
import { fragDepth, layerAt, cellOf, crackField, CRACK_E, LZ, NL } from './frag.mjs';
import { rng, hash } from './world.mjs';
import { faceUniforms, setFace, faceShader } from './veinlook.js';
import { paintOutput } from './toonlook.js';
import { oreTex, objTri, brokenGeo, makeLumpModel, gemMat, makePickModel } from './orekit.js';

const Wd = FACE.w, Hd = FACE.h, M = 1.2;   // 면 둘레 여유
// 막장 면 그물 (화면용, 상태 점과 무관): 캐는 면 안은 1.25cm로 촘촘히(떨어진 조각 모양이 또렷하게), 둘레 벽은 3~5cm
function axis(len) {
  const a = [];
  const out = []; for (let v = 0.03; v < M + 1e-6; v += v < 0.44 ? 0.03 : 0.05) out.push(v); if (out[out.length - 1] < M - 1e-6) out.push(M);
  for (let i = out.length - 1; i >= 0; i--) a.push(-out[i]);
  const n = Math.round(len / 0.0125);
  for (let k = 0; k <= n; k++) a.push((k / n) * len);
  for (const v of out) a.push(len + v);
  return a;
}
const GX = axis(Wd), GY = axis(Hd), SX = GX.length - 1, SY = GY.length - 1;
// 금 그림(조각 경계까지 거리·금 세기): 면 위 3mm 칸, 셰이더가 거리로 선을 그려 또렷하다
const CTW = 934, CTH = 700;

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
// 깨진 바위 결: 높이를 준 점들을 세모로 이어 맞물린 모난 면 (이웃 면과 모서리에서 만난다. 턱이 없어 톱니도 없다)
function facetLayer(r, S, A) {
  const E = Math.ceil(M / S) + 2, nx = Math.ceil(Wd / S) + 2 * E + 1, ny = Math.ceil(Hd / S) + 2 * E + 1, P = [];
  for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) P.push({ x: (gx - E + (r() - 0.5) * 0.62) * S, y: (gy - E + (r() - 0.5) * 0.62) * S, h: (r() - 0.5) * A, f: r() < 0.5 });
  const T = (a, b, c, x, y) => { const d = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y), u = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / d, v = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) return null; const e = b.h - a.h, g = c.h - a.h; f.gx = (e * (c.y - a.y) - g * (b.y - a.y)) / d; f.gy = (g * (b.x - a.x) - e * (c.x - a.x)) / d; return a.h + e * u + g * v; }, near = [0, -1, 1];
  const f = (x, y) => {
    const cx = Math.floor(x / S) + E, cy = Math.floor(y / S) + E;
    for (const q of near) for (const p of near) { const i = cx + p, j = cy + q; if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) continue; const a = P[j * nx + i], b = P[j * nx + i + 1], c = P[(j + 1) * nx + i + 1], d = P[(j + 1) * nx + i], h = a.f ? T(a, b, c, x, y) ?? T(a, c, d, x, y) : T(a, b, d, x, y) ?? T(b, c, d, x, y); if (h !== null) return h; }
    f.gx = f.gy = 0; return P[Math.min(ny - 1, Math.max(0, cy)) * nx + Math.min(nx - 1, Math.max(0, cx))].h;
  };
  return f;      // f.gx·f.gy = 방금 잰 면의 기울기
}
// 통바위 절리: 바위를 가르는 금 몇 줄. 한쪽이 살짝 들어가 턱이 진다. 결을 따라 조금씩 흔들리고, 군데군데 붙어 안 보인다 (nz: 값 잡음)
function joints(seed, nz) {
  const r = rng(seed), js = [];
  for (let k = 0; k < 3; k++) {
    const a = (k < 1 ? 0.15 : 1.3) + (r() - 0.5) * 0.9;   // 선 결 하나, 누운 결 둘
    js.push({ nx: Math.cos(a), ny: Math.sin(a), c: Wd / 2 * Math.cos(a) + Hd / 2 * Math.sin(a) + (r() - 0.5) * 1.6, h: (r() - 0.5) * 0.09, o: r() * 9 });
  }
  const f = (x, y) => {
    let z = 0, g = 1; const q = Math.min(1, Math.max(0, -x, x - Wd, -y, y - Hd) / 0.4), w = 0.009 + q * 0.024, b = 0.017 + q * 0.055, wob = nz(x, y) * 0.055;      // 그물이 성긴 둘레에서는 턱도 완만하게
    for (const j of js) {
      const t = x * j.nx + y * j.ny - j.c + wob + nz(x * 0.23 + j.o + 20, y * 0.23 + 20) * 0.22;
      z += j.h * (1 / (1 + Math.exp(-t / w)));
      if (Math.abs(t) < b) { const a = Math.abs(t) / b, k = Math.min(1, Math.max(0, 0.75 + nz(x * 0.31 + 30, y * 0.31 + j.o + 30) * 2.6)); g *= 1 - 0.42 * k * (1 - a * a * (3 - 2 * a)); }
    }
    f.ao = g;
    return z;
  };
  return f;
}
// 큰 덩이(떼어낸 자국) + 중간 면 + 잔 면
function facets(seed, nz) {
  const r = rng(seed), big = facetLayer(r, 0.66, 0.26), mid = facetLayer(r, 0.27, 0.075), small = facetLayer(r, 0.115, 0.016);
  // f.lit: 왼쪽 위(횃불 쪽)를 보는 면은 밝고 돌아선 면은 어둡다. 붓으로 칠한 명암
  const f = (x, y) => { const a = x + nz(x, y) * 0.03, b = y + nz(y + 40, x + 40) * 0.03, h = big(a, b) + mid(a, b) + small(a, b); f.lit = Math.min(1.45, Math.max(0.46, 1.0 + (big.gy + mid.gy + small.gy) * 0.95 + (big.gx + mid.gx + small.gx) * 0.62)); return h; };
  return f;
}

export function createDigFace({ renderer, T, W, glowSprite, GradeShader, MOBILE, getEnv, TP, lumpy, flame }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0b0b);
  scene.fog = new THREE.Fog(0x0c0b0b, 4.5, 9);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.5, 0.82));
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.vignette.value = 0.75;
  composer.addPass(grade);
  const outP = new OutputPass(), look = { mine: 0.92, day: 0.8 }; paintOutput(outP); composer.addPass(outP);

  // 빛: 버팀목에 건 기름등 + 머리 등불(카메라 쪽) + 약한 바깥빛
  const hemi = new THREE.HemisphereLight(0x8a9ab8, 0x4a3c30, 1.32);
  const lamp = new THREE.PointLight(0xffb878, 15, 9, 1.35);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(MOBILE ? 512 : 1024, MOBILE ? 512 : 1024);
  lamp.shadow.bias = -0.002;
  lamp.shadow.camera.near = 0.05; lamp.shadow.radius = MOBILE ? 2 : 2.6;
  const head = new THREE.SpotLight(0xffe2c0, 6.2, 0, 0.72, 0.9, 1.4);   // 머리 등불: 겨눈 곳 둘레를 가장 밝게. 닿는 거리 끝 없음(휴대폰 세로 화면은 카메라가 멀다)
  head.position.set(0.5, 0.9, 4);
  head.target.position.set(0, 0, 0);
  const rim = new THREE.DirectionalLight(0xc8d4ec, 0.8);
  rim.position.set(3, 4, 1.5);
  scene.add(hemi, lamp, head, head.target, rim);
  const lampGlow = glowSprite(0xffa050, 0.45, 0.6);
  let onImpact = null, hostK = 1;
  scene.add(lampGlow);

  const root = new THREE.Group();
  scene.add(root);
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();

  let curO = null, face = null, nodeId = null, oreType = null, rockMesh = null, noiseFn = null, facetFn = null, jointFn = null, d0 = null;
  let zoom = 1, zoomT = 1, night = false;
  const camC = { x: 0, y: 0 };
  const panC = { x: 0, y: 0 };   // 터치: 손가락으로 민 화면 가운데(장면 좌표)
  let manual = false;
  let active = false, ending = 0, time = 0, shake = 0, dirtyAt = -1, tool = 'pick';
  let aim = null;   // { x, y, power, held, shake }
  let stopT = 0, punch = 0, heave = 0;   // 곡괭이가 박히는 순간 잠깐 멈춤(hit-stop)·화면이 앞으로 쿵
  const X = (x) => x - Wd / 2, Y = (y) => Hd / 2 - y;   // 면 좌표(m) → 장면 좌표
  let floorY = -1.2;   // 세로 화면은 더 낮게: 바위가 화면을 채운다 (resize)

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
    // 통바위 벽: 큰 굴곡 + 깨진 판 결 + 절리 턱, 광맥은 살짝 도드라짐
    void u; void v;
    return faceBase(face, x, y) + facetFn(x, y) + jointFn(x, y) + veinAt(face, x, y) * 0.012;
  }
  // 보이는 겉면 높이(면 그물과 같은 굴곡: 잔 굴곡 noise 포함)
  const baseV = (x, y) => base(x, y) + noiseFn(x, y) * 0.025;
  const surfaceZ = (x, y) => (face ? baseV(x, y) - depthAt(x, y) : 0.3);

  // ---- 돌조각·먼지·불똥 ----
  const MAXC = 320;
  const chips = new THREE.InstancedMesh(brokenGeo(77, { detail: 1, cuts: 7, sx: 1.25, sy: 0.6, sz: 0.9, min: 0.5 }).scale(0.012, 0.012, 0.012), objTri(new THREE.MeshStandardMaterial({ roughness: 1 }), T.rock, 9, { sat: 0.3, gain: 1.5 }), MAXC);
  chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chips.frustumCulled = false;
  chips.castShadow = true;
  for (let i = 0; i < MAXC; i++) chips.setColorAt(i, tmpC.set(0xffffff));
  scene.add(chips);
  const CH = [], dusts = [], sparks = [], nuggets = [], slabs = [];
  function burstChips(x, y, z, color, n, power = 1, size = 1) {
    for (let i = 0; i < n; i++) {
      if (CH.length >= MAXC) CH.shift();
      const a = Math.random() * Math.PI * 2;
      const q = Math.random();
      CH.push({ x, y, z, vx: Math.cos(a) * 1.1 * power * Math.random(), vy: (0.2 + Math.random() * 1.2) * power, vz: (0.3 + Math.random() * 1.4) * power, life: 2 + Math.random() * 1.5, s: (0.35 + q * q * 1.3) * size, rx: Math.random() * 6, color: tmpC.set(color).multiplyScalar(0.75 + Math.random() * 0.4).getHex() });
    }
  }
  // 돌가루: 몽글몽글한 연기 그림 몇 장
  const smokeTex = [1, 2, 3].map((sd) => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), r = rng(sd * 97);
    for (let k = 0; k < 46; k++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 34, q = 9 + r() * 20, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, l = 190 + r() * 65 | 0;
      const rg = g.createRadialGradient(x, y, 0, x, y, q); rg.addColorStop(0, `rgba(${l},${l},${l},${0.10 + r() * 0.12})`); rg.addColorStop(1, `rgba(${l},${l},${l},0)`);
      g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
  function puff(x, y, z, n = 3, size = 0.35) {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex[i % 3], color: 0x94806a, transparent: true, opacity: 0.38, depthWrite: false, rotation: Math.random() * 6.28 }));
      sp.position.set(x + (Math.random() - 0.5) * 0.1, y + (Math.random() - 0.5) * 0.1, z + 0.05);
      sp.scale.setScalar(size * 0.4);
      scene.add(sp);
      dusts.push({ sp, life: 1.0 + Math.random() * 0.8, max: 1.8, rot: (Math.random() - 0.5) * 0.8, vy: 0.02 + Math.random() * 0.12, vx: (Math.random() - 0.5) * 0.2, size });
    }
  }
  /** 무너진 자리에서 흘러내리는 돌가루: 구덩이를 덮지 않고 벽을 타고 내려가며 옅어진다 */
  function pour(r) {
    const L = [...r.chunks].sort((a, b) => b.r - a.r), n = Math.min(MOBILE ? 4 : 6, 2 + Math.round(slabR(r) * 24)), col = tmpC.set(HOSTS[face.host].color).lerp(new THREE.Color(0xffffff), 0.12).getHex();
    for (let i = 0; i < n; i++) {
      const c = L[i % L.length], sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex[i % 3], color: col, transparent: true, opacity: 0, depthWrite: false, rotation: Math.random() * 6.28 })), size = 0.13 + Math.random() * 0.12;
      sp.position.set(X(c.x) + (Math.random() - 0.5) * 0.05, Y(c.y) - 0.03, surfaceZ(c.x, c.y) + 0.07); sp.scale.setScalar(size * 0.4); scene.add(sp);
      const life = 0.7 + Math.random() * 0.6; dusts.push({ sp, life, max: life, rot: (Math.random() - 0.5) * 1.6, vy: -0.32 - Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.16, size, o: 0.26 });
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
  // 부싯돌 불똥: 단단한 석영질 바위가 쇠를 깎아 낸 쇳가루가 타며 날아가는 가느다란 줄
  // (빛 덩이 없이 선만: 흰빛 → 주황 → 빨강으로 식으며 떨어지고 바닥에 튄다)
  const MAXF = 320;
  // 불똥 하나 = 카메라를 보는 가늘고 긴 판(날아가는 방향으로 누움). 가운데가 하얗게 타고 끝이 흐려지는 또렷한 줄 (번지는 빛 없음)
  const flintTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 8;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.55)'); gr.addColorStop(0.92, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.6)');
    g.fillStyle = gr; g.fillRect(0, 2, 64, 4);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 1, 64, 1); g.fillRect(0, 6, 64, 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const flintMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: flintTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }), MAXF);
  flintMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < MAXF; i++) flintMesh.setColorAt(i, tmpC.set(0xffffff));
  flintMesh.frustumCulled = false;
  flintMesh.renderOrder = 12;
  scene.add(flintMesh);
  const FL = [];
  // 곡괭이는 오른쪽 위에서 내려오니 불똥은 왼쪽 아래·앞으로 부채꼴로 많이 튄다
  function flint(x, y, z, n, power = 1) {
    for (let i = 0; i < n; i++) {
      if (FL.length >= MAXF) FL.shift();
      const a = Math.PI * (0.55 + Math.random() * 1.1) + (Math.random() < 0.25 ? Math.PI : 0), v = (2 + Math.random() * 4.5) * (0.6 + power * 0.6);
      const life = 0.3 + Math.random() * 0.6;
      FL.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 + 1.2, vz: 0.6 + Math.random() * 2, life, max: life, w: 0.009 + Math.random() * 0.008 });
    }
  }
  const fQ = new THREE.Quaternion(), fZ = new THREE.Vector3(0, 0, 1);
  // 원석 덩이가 묻힌 자리가 가끔 반짝인다: 겉에 비친 광물 알갱이가 흔들리는 등불에 잠깐 빛난다
  // (늘 빛나지 않음 · 얕게 묻힐수록 자주 · 깊으면(12cm~) 안 보인다)
  const glintTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 10);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    for (const [w, h] of [[64, 3], [3, 64]]) {
      const lg = w > h ? g.createLinearGradient(0, 0, 64, 0) : g.createLinearGradient(0, 0, 0, 64);
      lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,.95)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.fillRect(32 - w / 2, 32 - h / 2, w, h);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glints = [];
  let glintClock = 1.2;
  function stepGlint(dt) {
    glintClock -= dt;
    if (glintClock <= 0 && face && !ending) {
      glintClock = 0.25 + Math.random() * 0.75;   // 예전의 두 배로 자주
      const hid = face.lumps.map((L, i) => i).filter((i) => !face.lumps[i].t && grains[i]);
      const li = hid[Math.floor(Math.random() * hid.length)], L = face.lumps[li];
      if (L) {
        const gap = L.z - L.r - bilinear(face.d, L.x, L.y);   // 덩이 위를 덮은 바위 두께
        // 깊이 묻혀도 겉 알갱이가 가끔 반짝이고, 가까워질수록 덩이 둘레가 자주 반짝인다
        const near = Math.max(0, 1 - gap / 0.12);
        if (Math.random() < 0.35 + 0.6 * near) {
          const gs = grains[li], m = gs[Math.floor(Math.random() * gs.length)];
          const a = Math.random() * Math.PI * 2, rr = L.r * Math.random() * 0.9;
          const [x, y] = Math.random() < near ? [L.x + Math.cos(a) * rr, L.y + Math.sin(a) * rr] : m.userData.at;
          const o = curO;
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, color: tmpC.set(o.speck).lerp(new THREE.Color(0xffffff), 0.45), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
          sp.position.set(X(x), Y(y), surfaceZ(x, y) + 0.006);
          sp.renderOrder = 5;
          scene.add(sp);
          glints.push({ sp, t: 0, max: 0.35 + Math.random() * 0.3, size: (0.035 + Math.random() * 0.03) * (o.glow ? 1.25 : 1) * (1.6 + 0.4 / Math.max(1, zoom)), rot: (Math.random() - 0.5) * 2 });
        }
      }
    }
    for (let i = glints.length - 1; i >= 0; i--) {
      const g = glints[i];
      g.t += dt;
      const u = Math.min(1, g.t / g.max), k = Math.sin(u * Math.PI);
      g.sp.scale.setScalar(g.size * (0.3 + 0.7 * k));
      g.sp.material.opacity = k * 0.95;
      g.sp.material.rotation += g.rot * dt;
      if (u >= 1) { scene.remove(g.sp); g.sp.material.dispose(); glints.splice(i, 1); }
    }
  }
  function stepFlint(dt) {
    for (const p of FL) {
      p.vy -= 9 * dt;
      p.vx *= 1 - dt * 0.6; p.vz *= 1 - dt * 0.6;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < floorY + 0.005) { p.y = floorY + 0.005; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; }
      p.life -= dt;
    }
    for (let i = FL.length - 1; i >= 0; i--) if (FL[i].life <= 0) FL.splice(i, 1);
    for (let i = 0; i < MAXF; i++) {
      const p = FL[i];
      if (!p) { tmpM.makeScale(0, 0, 0); flintMesh.setMatrixAt(i, tmpM); continue; }
      // 줄 길이 = 잔상(빠를수록 길다), 머리가 앞. 식을수록 흰빛 → 노랑 → 주황 → 빨강, 가늘어진다
      const sp = Math.hypot(p.vx, p.vy), len = 0.012 + sp * 0.016, t = p.life / p.max;
      fQ.setFromAxisAngle(fZ, Math.atan2(p.vy, p.vx));
      tmpV.set(p.x - (p.vx / (sp || 1)) * len * 0.5, p.y - (p.vy / (sp || 1)) * len * 0.5, p.z);
      tmpS.set(len, p.w * (0.4 + 0.6 * t), 1);
      tmpM.compose(tmpV, fQ, tmpS);
      flintMesh.setMatrixAt(i, tmpM);
      const h = 0.5 + 1.3 * t;
      flintMesh.setColorAt(i, tmpC.setRGB(h * 1.4, h * (0.38 + 0.5 * t), h * (0.05 + 0.25 * t * t)));
    }
    flintMesh.instanceMatrix.needsUpdate = true;
    flintMesh.instanceColor.needsUpdate = true;
  }
  // 금이 차서 떨어져 나가는 바위 덩어리: 면에서 툭 떨어져 바닥에 구르고 잠시 뒤 사라진다
  let slabMats = null;
  // 다 갈라진 조각: 금 간 경계 모양 그대로(다각형) 켜 두께만큼 떨어져 나온다
  const shardGeos = [0, 1, 2, 3, 4, 5].map((k) => brokenGeo(300 + k * 11, { detail: 2, cuts: 8 + (k % 3), sx: 1.15, sy: k % 2 ? 0.55 : 0.8, sz: 0.9, rough: 0.07, min: 0.5 }));
  // 다 갈라진 조각: 금 간 자리에서 떨어지며 잘게 부서진다. 조각 하나는 남은 원석 덩이보다 작다
  let dropBudget = 0;
  function dropChunk(c) {
    if (!slabMats) slabMats = {};
    const col = HOSTS[face.host].color, key = c.vein ? oreType : col;
    // 깨진 조각의 속살: 모암은 바위 질감, 광맥 조각은 광석 질감 그대로
    if (!slabMats[key]) {
      const tx = ORES[oreType] ? oreTex(oreType) : null;
      slabMats[key] = c.vein && tx
        ? objTri(new THREE.MeshStandardMaterial({ roughness: 0.6 }), { diff: tx.map, nor: tx.nor, arm: T.rock.arm }, 5, { ns: 1 })
        : objTri(new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(0.8), roughness: 1 }), T.rock, 3.5, { ns: 1.5, sat: 0.4, gain: 1.6 });
    }
    // 조각 하나는 남은 원석 덩이보다 작다
    const lr = face.lumps.filter((L) => !L.t).map((L) => L.r);
    const cap = Math.max(0.010, Math.min(0.026, (lr.length ? Math.min(...lr) : 0.03) * 0.75));
    const top = baseV(c.x, c.y) - LZ[c.k];
    const n = Math.max(1, Math.min(4, Math.round(c.r / cap)));
    for (let k = 0; k < n && dropBudget > 0; k++, dropBudget--) {
      const pr = Math.min(cap, c.r * (0.45 + Math.random() * 0.4)) * (k ? 0.55 + Math.random() * 0.45 : 1), a = Math.random() * 6.28, rr = c.r * 0.5 * Math.random();
      const m = new THREE.Mesh(shardGeos[Math.random() * 6 | 0], slabMats[key]);
      m.scale.set(pr * (0.9 + Math.random() * 0.5), pr * (0.8 + Math.random() * 0.4), pr * (0.8 + Math.random() * 0.4));
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.position.set(X(c.x) + Math.cos(a) * rr, Y(c.y) + Math.sin(a) * rr, top - c.t * 0.5);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      if (slabs.length > 60) { const o = slabs.shift(); scene.remove(o.m); }
      slabs.push({ m, vx: (Math.random() - 0.5) * 0.4, vy: 0.05 + Math.random() * 0.25, vz: 0.3 + Math.random() * 0.4, wx: (Math.random() - 0.5) * 8, wz: (Math.random() - 0.5) * 6, t: 0, h: pr, wait: Math.random() * 0.06 });
    }
    burstChips(X(c.x), Y(c.y), top, col, Math.min(4, 1 + Math.round(c.r * 25)), 0.45, 0.5);
  }
  function stepSlabs(dt) {
    for (let i = slabs.length - 1; i >= 0; i--) {
      const s = slabs[i];
      s.t += dt;
      if (s.wait > 0) { s.wait -= dt; s.m.position.z += dt * 0.05; continue; }   // 갈라진 덩어리가 잠깐 들렸다가
      if (!s.rest) {
        s.vy -= 6.5 * dt;
        s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
        s.m.rotation.x += s.wx * dt; s.m.rotation.z += s.wz * dt;
        // 떨어지며 아래 턱에 부딪혀 튄다
        const wz = surfaceZ(s.m.position.x + Wd / 2, Hd / 2 - s.m.position.y) + s.h * 0.5;
        if (s.m.position.z < wz && s.m.position.y > floorY + 0.1) { s.m.position.z = wz; s.vz = 0.25 + Math.random() * 0.35; s.vy *= 0.62; s.vx += (Math.random() - 0.5) * 0.5; s.wx = (Math.random() - 0.5) * 14; s.wz = (Math.random() - 0.5) * 10; }
        if (s.m.position.y < floorY + s.h * 0.6) {
          s.m.position.y = floorY + s.h * 0.6;
          if (Math.abs(s.vy) < 0.6) s.rest = true;
          s.vy *= -0.25; s.vx *= 0.4; s.vz *= 0.4; s.wx *= 0.3; s.wz *= 0.3;
        }
      }
      if (s.t > 5) s.m.scale.multiplyScalar(0.94);
      if (s.t > 6.2) { scene.remove(s.m); slabs.splice(i, 1); }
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
      d.sp.material.opacity = (d.o || 0.38) * Math.pow(Math.max(0, d.life / d.max), 1.4); d.sp.material.rotation += d.rot * dt;
      if (d.life <= 0) { scene.remove(d.sp); d.sp.material.dispose(); dusts.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      p.vy -= 5 * dt;
      p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.position.z += p.vz * dt;
      if (p.streak) {
        // 줄 모양: 빠를수록 길고, 사그라들며 가늘어진다
        const sp2 = Math.hypot(p.vx, p.vy);
        p.sp.material.rotation = Math.atan2(p.vy, p.vx);
        p.sp.scale.set(p.streak * (0.6 + sp2 * 0.35), 0.014 * Math.min(1, p.life * 4), 1);
      }
      if (p.life <= 0) { scene.remove(p.sp); p.sp.material.dispose(); sparks.splice(i, 1); }
    }
    // 깎여 나온 원석 덩이: 툭 떨어졌다가 아래 원석 줄로 날아간다
    for (let i = nuggets.length - 1; i >= 0; i--) {
      const g = nuggets[i], u = g.userData;
      u.t += dt;
      if (u.t < 0.7) { u.v.y -= 4 * dt; g.position.addScaledVector(u.v, dt); }
      else { const e = Math.min(1, (u.t - 0.7) / 0.5); g.position.lerp(tmpV.set(camera.position.x, camera.position.y - 1.3, camera.position.z - 1.4), e * 0.25); g.scale.setScalar(Math.max(0.01, 1 - e)); }   // 아래 원석 줄로
      g.rotation.x += dt * 5; g.rotation.y += dt * 3;
      if (u.t > 1.25) { gone(g); nuggets.splice(i, 1); }
    }
  }

  // ---- 연장: 곡괭이, 정과 망치 ----
  // 연장은 바위 굴곡에 가리지 않게 늘 바위 위에 그린다 (depthTest 끔, 나중에 그림)
  const steel = new THREE.MeshStandardMaterial({ color: 0x8f9296, metalness: 0.85, roughness: 0.38, normalMap: T.metal.nor, normalScale: new THREE.Vector2(0.5, 0.5) });
  const steelHot = new THREE.MeshStandardMaterial({ color: 0x9a9ea2, metalness: 0.85, roughness: 0.46 });   // 닳아 번쩍이는 날·머리
  const handleMat = objTri(new THREE.MeshStandardMaterial({ color: 0xb09070, roughness: 0.85 }), T.cutwood, 5, { ns: 0.6 });
  // 여기까지 그린 깊이를 지워 뒤에 그리는 연장이 바위에 가리지 않고, 연장끼리는 제대로 앞뒤가 진다
  const wipe = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  wipe.frustumCulled = false; wipe.renderOrder = 9;
  wipe.onBeforeRender = (rd) => { rd.state.buffers.depth.setMask(true); rd.clearDepth(); };
  scene.add(wipe);
  const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
  // 곡괭이: 손(pickRoot)에서 자루가 +y로, 뾰족한 끝은 -z(바위 쪽). 내려친 순간 끝이 조준점에 닿게 손 위치를 정한다
  const L = 0.8, HIT = 0.55;
  const pickRoot = new THREE.Group(), pickArm = new THREE.Group();
  pickRoot.rotation.set(0, 1.0, 0.15);   // 오른쪽 앞에서 비스듬히 휘두른다
  pickRoot.add(pickArm);
  let pickModel = null, pickLv = 0;
  const TIP_OFF = new THREE.Vector3();
  const ON_TOP = (g) => g.traverse((m) => { if (m.isMesh) { m.renderOrder = 10; m.frustumCulled = false; } });
  function setPick(lv) {
    if (lv === pickLv) return;
    pickLv = lv;
    if (pickModel) { pickArm.remove(pickModel); pickModel.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }
    pickModel = makePickModel(T, lv, { L });
    pickArm.add(pickModel); ON_TOP(pickModel);
    const r0 = pickArm.rotation.x, p0 = pickRoot.position.clone();
    pickRoot.position.set(0, 0, 0); pickArm.rotation.x = -HIT; pickRoot.updateMatrixWorld(true);
    pickArm.localToWorld(TIP_OFF.copy(pickModel.userData.tip));   // 손 → 끝 (내려친 순간)
    pickArm.rotation.x = r0; pickRoot.position.copy(p0);
  }
  scene.add(pickRoot);
  setPick(1);
  let theta = HIT - 0.5;
  const hands = new THREE.Vector3(), handsWant = new THREE.Vector3();
  let handsSnap = true;
  let swing = null;   // { t, at, th0, r, hit }
  // 정과 망치: 정 끝(원점)을 바위에 대고, 자루 쪽은 카메라 쪽(+z) 오른쪽 아래로 기운다. 망치는 정 머리를 때린다
  const chisel = new THREE.Group(), chiselTilt = new THREE.Group();
  chisel.add(chiselTilt);
  chiselTilt.rotation.set(-0.35, 0.4, 0);
  {
    // 정: 팔각 쇠막대, 끝은 벼린 날, 머리는 망치에 뭉개져 벌어졌다
    const oct = (r0, r1, z0, z1, mat) => { const m = mk(new THREE.CylinderGeometry(r1, r0, z1 - z0, 8).toNonIndexed(), mat, 0, 0, (z0 + z1) / 2); m.rotation.x = Math.PI / 2; m.geometry.computeVertexNormals(); return m; };
    chiselTilt.add(oct(0.0025, 0.0115, 0, 0.045, steelHot), oct(0.0115, 0.0125, 0.045, 0.245, steel), oct(0.0125, 0.0185, 0.245, 0.262, steel), oct(0.0185, 0.0165, 0.262, 0.272, steelHot));
  }
  const hamPivot = new THREE.Group();
  hamPivot.position.set(0.24, -0.02, 0.3);
  chiselTilt.add(hamPivot);
  {
    const pr = [[0, -0.01], [0.014, -0.01], [0.0165, 0.01], [0.0135, 0.06], [0.0115, 0.16], [0.0125, 0.262], [0, 0.262]].map(([x, y]) => new THREE.Vector2(x, y));
    const handle = mk(new THREE.LatheGeometry(pr, 12), handleMat); handle.rotation.z = Math.PI / 2;
    const parts = [handle];
    // 석공 망치 머리: 모서리를 죽인 네모 쇠, 두 끝 면은 닳아 반짝인다
    const box = (w, d, z, mat) => { const m = mk(new THREE.CylinderGeometry(w * 0.72, w * 0.72, d, 8).toNonIndexed(), mat, -0.24, 0, z); m.rotation.set(Math.PI / 2, Math.PI / 8, 0); m.geometry.computeVertexNormals(); parts.push(m); };
    box(0.036, 0.07, -0.005, steel); box(0.031, 0.014, -0.046, steel); box(0.032, 0.005, -0.054, steelHot); box(0.031, 0.014, 0.036, steel); box(0.032, 0.005, 0.044, steelHot);
    hamPivot.add(...parts);
  }
  chisel.visible = false;
  scene.add(chisel);
  for (const g of [pickRoot, chisel]) ON_TOP(g);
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
    const m = TP('rockv', 0xffffff, 0.30, { vertexColors: true }, 0.5);
    m.envMapIntensity = 0.22;   // 막장은 등불빛으로: 바깥 하늘빛(환경광)이 고루 밝혀 밋밋해지지 않게
    m.userData.face = faceUniforms(THREE);
    faceShader(m, m.userData.face, 'tpfaceD');
    return (rockMatC = m);
  }

  // 채석장은 바깥 낮: 하늘빛을 밝힌다 (광산 막장은 어둡게)
  const bg0 = scene.background.clone();
  let day = false, out = false;   // out: 바깥(채석장). 밤에는 같은 자리에 횃불·달빛
  function daylight(open) {
    const on = open && !night; out = open; day = on;
    hemi.intensity = on ? 2.5 : 1.15;
    hemi.color.set(on ? 0xc4d6f0 : out ? 0x93a8d4 : 0xb8c0d0); hemi.groundColor.set(on ? 0x8a7a66 : 0x4a3c30);
    rim.intensity = on ? 0.5 : 0.8;
    // 낮에는 횃불 자리의 빛을 왼쪽 위 해로 쓴다 (등 수를 그대로 두어 셰이더를 다시 만들지 않는다)
    lamp.color.set(on ? 0xfff0da : 0xffb878); lamp.distance = on ? 0 : 9; lamp.shadow.radius = on ? 3 : 1; lampGlow.visible = !on;
    scene.background.set(on ? 0x9fb0c4 : out ? 0x0d131e : bg0.getHex());
    scene.fog.color.copy(scene.background);
    scene.fog.far = on ? 30 : out ? 14 : 9;
  }

  // ---- 채석: 먹줄·구멍·쐐기·떨어지는 돌 ----
  const chalkMat = new THREE.MeshBasicMaterial({ color: 0xf2eee2, transparent: true, opacity: 0.8, depthWrite: false });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x0c0a08 });
  const wedgeMat = new THREE.MeshStandardMaterial({ color: 0x5a544e, metalness: 0.85, roughness: 0.35 });
  let qv = null, slab = null;
  function buildQuarry() {
    const q = face.q;
    qv = { chalk: [], holes: [], wedges: [] };
    // 먹줄: 덩어리 테두리. 바닥은 점선(쐐기 자리)
    const seg = (ax, ay, bx, by, dash) => {
      const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 0.04));
      for (let k = 0; k < n; k++) {
        if (dash && k % 2) continue;
        const x = ax + (bx - ax) * (k + 0.5) / n, y = ay + (by - ay) * (k + 0.5) / n;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(L / n * 1.05, 0.007), chalkMat);
        m.rotation.z = Math.atan2(-(by - ay), bx - ax);
        m.userData.at = [x, y];
        m.renderOrder = 3;
        root.add(m); qv.chalk.push(m);
      }
    };
    seg(q.x0, q.y0, q.x1, q.y0); seg(q.x0, q.y0, q.x0, q.y1); seg(q.x1, q.y0, q.x1, q.y1); seg(q.x0, q.y1, q.x1, q.y1, true);
    // 구멍 자리: 먹줄 점(고리) → 뚫을수록 검은 구멍이 커진다
    for (const h of q.holes) {
      const ringM = new THREE.Mesh(new THREE.RingGeometry(0.013, 0.019, 16), chalkMat);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.013, 14), holeMat);
      ringM.renderOrder = hole.renderOrder = 3;
      root.add(ringM, hole);
      qv.holes.push({ h, ringM, hole });
    }
  }
  function syncQuarry() {
    if (!qv || !face || !face.q) return;
    const q = face.q;
    for (const m of qv.chalk) { const [x, y] = m.userData.at; m.position.set(X(x), Y(y), surfaceZ(x, y) + 0.004); m.visible = q.phase !== 'done'; }
    for (const { h, ringM, hole } of qv.holes) {
      const z = surfaceZ(h.x, h.y) + 0.004, k = h.d / 0.08;
      ringM.position.set(X(h.x), Y(h.y), z);
      hole.position.set(X(h.x), Y(h.y), z + 0.0005);
      hole.visible = k > 0.02;
      hole.scale.setScalar(0.4 + 0.6 * Math.min(1, k));
      ringM.visible = q.phase === 'drill'; if (qv.done) hole.scale.setScalar(1);
    }
    // 쐐기: 구멍(무른 돌은 바닥 먹줄)에 꽂혀 있다가 두드릴수록 박힌다. 화강암 구멍엔 반달 쇠 두 쪽(깃)을 넣고 그 사이에 쐐기를 박는다
    if (q.phase === 'wedge' && !qv.wedges.length) for (const w of q.wedges) {
      const g = new THREE.Group(), drill = q.holes.length > 0, rw = drill ? 0.0125 : 0.021;
      const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.003, rw, 0.09, 4).toNonIndexed(), steel); plug.geometry.computeVertexNormals();
      plug.rotation.set(-Math.PI / 2, Math.PI / 4, 0, 'XYZ'); plug.position.z = 0.045;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(rw * 1.10, rw * 0.98, 0.007, 8).toNonIndexed(), steelHot); top.geometry.computeVertexNormals(); top.rotation.x = Math.PI / 2; top.position.z = 0.092;
      g.add(plug, top); g.userData.plug = [plug, top];
      if (drill) for (const e of [-1, 1]) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.015, 0.05), steel), ear = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.015, 0.0038), steel);
        f.position.set(e * 0.0105, 0, 0.012); ear.position.set(e * 0.0165, 0, 0.036); ear.rotation.y = e * 0.35; g.add(f, ear);
      }
      g.rotation.z = drill ? Math.abs(w.y - (q.y0 - 0.02)) < 0.005 ? Math.PI / 2 : 0 : Math.PI / 4 * 0;
      g.traverse((o) => { o.castShadow = true; });
      g.userData.w = w;
      root.add(g); qv.wedges.push(g);
    }
    for (const g of qv.wedges) { const w = g.userData.w; g.position.set(X(w.x), Y(w.y), surfaceZ(w.x, w.y) - 0.01); for (const m of g.userData.plug) { if (m.userData.z0 == null) m.userData.z0 = m.position.z; m.position.z = m.userData.z0 - 0.055 * Math.min(1, w.k); } g.visible = q.phase !== 'done'; }
  }
  // ---- 떠낸 돌: 먹줄 안의 벽이 그대로 떨어져 나와 바닥에 쿵, 그 자리는 움푹 남는다 ----
  let qpit = null, slabM = null; const rubble = [];
  const pitZ = (x, y) => qpit.z - noiseFn(x * 1.9 + 4, y * 1.9) * 0.030 - noiseFn(x * 6.1, y * 6.1 + 2) * 0.007;   // 뜯긴 바닥 (떨어진 돌의 뒷면과 같은 모양)
  // 벽과 같은 셰이더인데 무늬가 돌에 붙어 다닌다 (움직여도 미끄러지지 않게)
  function slabMat() {
    if (slabM) return slabM;
    const m = TP('rockv', 0xffffff, 0.30, { vertexColors: true }, 0.5);
    m.envMapIntensity = rockMat().envMapIntensity;
    faceShader(m, rockMat().userData.face, 'tpfaceS');
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      prev(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying mat3 vLocN;')
        .replace('vTpPos = tpW.xyz; vTpN = normalize(mat3(modelMatrix) * tpN0);', 'vTpPos = transformed; vTpN = objectNormal; vLocN = normalMatrix;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying mat3 vLocN;')
        .replace('(viewMatrix * vec4(tpWN, 0.0)).xyz', 'vLocN * tpWN').replace('(viewMatrix * vec4(tpNW, 0.0)).xyz', 'vLocN * tpNW');
    };
    return (slabM = m);
  }
  // 떠낸 돌의 셰이더는 채석을 시작할 때 만들어 둔다 (돌이 떨어지는 순간 화면이 굳지 않게): 보이지 않는 점 하나
  let seedM = null;
  function warmSlab() {
    if (seedM) return; const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['aFp', 2], ['aCut', 1], ['aCrack', 1], ['aVein', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n));
    seedM = new THREE.Mesh(g, slabMat()); seedM.castShadow = seedM.receiveShadow = true; seedM.frustumCulled = false; scene.add(seedM);
  }
  const G0 = GX.findIndex((v) => v > -1e-9), H0 = GY.findIndex((v) => v > -1e-9);
  function wallAt(x, y) {
    const g = rockMesh.geometry.attributes, w = SX + 1, fx = Math.max(0, Math.min(Wd / 0.0125 - 1e-4, x / 0.0125)), fy = Math.max(0, Math.min(Hd / 0.0125 - 1e-4, y / 0.0125)), i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, k = (H0 + j) * w + G0 + i;
    const mix = (f) => (f(k) * (1 - a) + f(k + 1) * a) * (1 - b) + (f(k + w) * (1 - a) + f(k + w + 1) * a) * b;
    return { z: mix((q) => g.position.getZ(q)), sh: mix((q) => g.color.getX(q)), cut: mix((q) => g.aCut.getX(q)) };
  }
  function slabGeo(b, holes) {
    const P = [], C = [], F = [], K = [], I = [], w = b.x1 - b.x0, h = b.y1 - b.y0;
    const add = (x, y, z, sh, cut, fx, fy) => { P.push(X(x), Y(y), z); C.push(sh, sh, sh); F.push(fx, fy); K.push(cut); return P.length / 3 - 1; };
    const quad = (a, b2, c, d, flip) => (flip ? I.push(a, c, b2, b2, c, d) : I.push(a, b2, c, b2, d, c));
    const nx = Math.round(w / 0.0125), ny = Math.round(h / 0.0125);
    for (const back of [0, 1]) {
      const o = P.length / 3;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const x = b.x0 + w * i / nx, y = b.y0 + h * j / ny;
        if (back) add(x, y, pitZ(x, y), 0.8, 1, x + 0.7, y); else { const a = wallAt(x, y); add(x, y, a.z, a.sh, a.cut, x, y); }
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i; quad(a, a + 1, a + nx + 1, a + nx + 2, !back); }
    }
    // 옆면 넷: 갓 갈라진 거친 면. 화강암은 뚫은 구멍이 반쪽씩 골로 남는다
    const DZ = [0, 0.002, 0.012, 0.03, 0.05, 0.072, 0.08, 0.084, 0.11, 0.15, 0.2, 0.26, 1];
    for (const [ax, ay, ux, uy, len, ox, oy, flip] of [[b.x0, b.y0, 1, 0, w, 0, -1, 0], [b.x0, b.y1, 1, 0, w, 0, 1, 1], [b.x0, b.y0, 0, 1, h, -1, 0, 1], [b.x1, b.y0, 0, 1, h, 1, 0, 0]]) {
      const n = Math.ceil(len / 0.004), o = P.length / 3, nd = DZ.length;
      const hs = holes.filter((q) => Math.abs((q.x - ax) * ox + (q.y - ay) * oy) < 0.012).map((q) => (q.x - ax) * ux + (q.y - ay) * uy);
      for (let i = 0; i <= n; i++) {
        const t = len * i / n, x = ax + ux * t, y = ay + uy * t, z0 = wallAt(x, y).z, z1 = pitZ(x, y), fe = Math.min(1, t / 0.02, (len - t) / 0.02);
        for (let k = 0; k < nd; k++) {
          const dz = Math.min(z0 - z1, k === nd - 1 ? 9 : DZ[k]), z = z0 - dz, fz = Math.min(1, dz / 0.02, (z0 - z1 - dz) / 0.03);
          let d = (noiseFn(x * 2.6 + z * 2.2 + 7, y * 2.6 - z * 2.4) * 0.011 + noiseFn(x * 9 + z * 8, y * 9 - z * 7) * 0.0035) * Math.max(0, fz) * fe, sh = 0.95 - 0.5 * Math.min(0.4, dz);
          if (k > 0 && dz <= 0.081) for (const c of hs) { const e = t - c, r2 = 0.016 * 0.016 - e * e; if (r2 > 0) { d -= Math.sqrt(r2) * 1.15 * Math.min(1, fe + 0.3); sh *= 0.55 + 0.35 * Math.abs(e) / 0.016; } }
          add(x + ox * d, y + oy * d, z, sh, 1, x + ox * dz, y + oy * dz);
        }
      }
      for (let i = 0; i < n; i++) for (let k = 0; k < nd - 1; k++) { const a = o + i * nd + k; quad(a, a + nd, a + 1, a + nd + 1, flip); }
    }
    const g = new THREE.BufferGeometry(), N = P.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aFp', new THREE.Float32BufferAttribute(F, 2)); g.setAttribute('aCut', new THREE.Float32BufferAttribute(K, 1));
    for (const k of ['aCrack', 'aVein']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N), 1));
    g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function dropSlab(q) {
    // 화강암은 구멍 줄을 따라 갈라진다
    const e = q.holes.length ? 0.02 : 0, b = { x0: q.x0 - e, x1: q.x1 + e, y0: q.y0 - e, y1: q.y1 }, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, d = BLOCKS[q.size].d;
    qpit = { ...b, z: wallAt(cx, cy).z - d };
    const m = new THREE.Mesh(slabGeo(b, q.holes), slabMat()), g = new THREE.Group(), zc = qpit.z + d / 2;
    m.castShadow = m.receiveShadow = true; m.position.set(-X(cx), -Y(cy), -zc); g.position.set(X(cx), Y(cy), zc); g.add(m); root.add(g);
    for (const w of qv ? qv.wedges : []) w.visible = false;
    for (const c of qv ? qv.chalk : []) c.visible = false;
    // 벽에는 구멍 바깥 반쪽만 남는다
    for (const { h, hole, ringM } of qv ? qv.holes : []) { const top = Math.abs(h.y - b.y0) < 0.005, L = Math.abs(h.x - b.x0) < 0.005, R = Math.abs(h.x - b.x1) < 0.005; hole.geometry = new THREE.CircleGeometry(0.013, 12, top ? (L ? Math.PI / 4 : R ? -Math.PI / 4 : 0) : L ? Math.PI / 2 : -Math.PI / 2, Math.PI); hole.scale.setScalar(1); ringM.visible = false; qv.done = true; }
    slab = { g, t: 0, vy: 0, vz: 0.12, w: 0, wd: b.x1 - b.x0, h: b.y1 - b.y0, d, z0: zc, y0: camC.y, zoom: zoom, cx: X(cx) };
    const hz = qv && qv.holes.map((o) => o.hole.position.z);
    reshape(null);
    if (qv) qv.holes.forEach((o, i) => { o.hole.position.z = hz[i]; });
    for (let k = 0; k < 6; k++) burstChips(X(b.x0 + Math.random() * (b.x1 - b.x0)), Y(k % 2 ? b.y1 : b.y0), wallAt(cx, b.y0 - 0.03).z, HOSTS[face.host].color, 5, 0.6, 0.9);
    puff(X(cx), Y(b.y0), zc + d / 2, 5, 0.5);
    shake = Math.max(shake, 0.9);
  }
  function stepSlab(dt) {
    const s = slab; if (!s) return;
    s.t += dt; if (s.rest) return;
    const g = s.g, reach = () => Math.abs(Math.cos(g.rotation.x)) * s.h / 2 + Math.abs(Math.sin(g.rotation.x)) * s.d / 2;
    if (s.hit) {
      // 밑면으로 내려앉으며 한 번 흔들린다
      s.tw += dt; g.rotation.x = 0.012 + s.wob * Math.exp(-6 * s.tw) * Math.cos(13 * s.tw); g.rotation.z = s.tilt * (1 - Math.exp(-9 * s.tw)); g.position.z += s.vz * Math.exp(-9 * s.tw) * dt * 0.6; g.position.y = floorY + 0.004 + reach(); s.rest = s.tw > 1.2; return;
    }
    const out = g.position.z - s.z0;
    if (!s.fall) {
      s.vz = Math.min(0.95, s.vz + (s.t < 0.12 ? 0.2 : 2.4) * dt); g.position.z += s.vz * dt; const k = Math.min(1, out / s.d); g.rotation.x = 0.13 * k * k; g.position.y -= 0.02 * k * dt;
      if (out > s.d * 0.62) { s.fall = true; s.w = 0.75; }
      return;
    }
    s.vy -= 9.8 * dt; g.position.y += s.vy * dt; g.position.z += s.vz * dt * 0.7; g.rotation.x += s.w * dt;
    const low = g.position.y - reach();
    if (low > floorY) return;
    // 깔릴 자리에 있던 돌들은 옆으로 밀려난다
    for (const r of rubble) { const e = r.position.x - g.position.x, hw = s.wd / 2 + r.scale.x * 0.9; if (Math.abs(e) < hw && r.position.z < g.position.z + s.d / 2 + r.scale.z) { r.position.x = g.position.x + (e < 0 ? -1 : 1) * (hw + Math.random() * 0.12); r.position.z += 0.05; } }
    s.hit = true; s.tw = 0; s.wob = g.rotation.x - 0.012; s.tilt = (Math.random() - 0.5) * 0.03; g.position.y += floorY - low; shake = Math.max(shake, 1.5); punch = 0.8;
    for (let k = 0; k < 7; k++) puff(g.position.x + (k / 6 - 0.5) * 0.7, floorY + 0.04, g.position.z + s.d / 2 + Math.random() * 0.12, 3, 0.9);
    burstChips(g.position.x, floorY + 0.06, g.position.z + s.d / 2, HOSTS[face.host].color, 14, 0.7, 1.0);
    if (onImpact) onImpact({ type: 'land' });
  }

  // 다시 안 쓰는 모형: 화면에서 빼고 메모리에서도 지운다
  const gone = (o) => { o.removeFromParent(); o.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); };

  // ---- 한 막장 짓기 ----
  function build(view) {
    face = view.face; nodeId = view.id; oreType = view.type;
    while (root.children.length) gone(root.children[root.children.length - 1]);
    for (const s of slabs) scene.remove(s.m);
    slabs.length = 0;
    d0 = face.d.slice();
    noiseFn = noise2(hash(nodeId, 377));
    facetFn = facets(hash(nodeId, 515), noiseFn);
    jointFn = joints(hash(nodeId, 516), noiseFn);
    const r = rng(hash(nodeId, 913));
    // 채석 면은 광맥이 없다: 돌 빛깔로 채운 가짜 광석 겉모습
    const hc = HOSTS[face.host].color;
    curO = ORES[oreType] || { item: 'stone', band: hc, band2: hc, speck: 0xe8e4dc, spark: 0, metal: false, glow: false };
    const o = curO, item = ITEMS[o.item];
    daylight(!!face.q);
    // 바닥: 자갈 깔린 흙
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(out ? 9 : 4, 9), W('trail', out ? 0xb4a690 : 0x9a8a7a, 1.3, {}, 1.3));
    floor.rotation.x = -Math.PI / 2;
    // 벽 위쪽: 세로로 긴 화면에서 까맣게 비지 않게 앞으로 기운 천장 바위
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(9, 5, 1, 1), W('rockv', HOSTS[face.host].color, 0.4)); roof.position.set(0, Hd / 2 + M + 0.95, 1.7); roof.rotation.x = 0.95; root.add(roof);
    if (out) { roof.material = W('rockv', HOSTS[face.host].color, 0.6); roof.position.set(0, Hd / 2 + M + 2.2, -0.30); roof.rotation.x = -0.16; }      // 채석장: 천장이 아니라 뒤로 누운 벼랑
    floor.position.set(0, floorY, 4);
    floor.receiveShadow = true;
    root.add(floor);
    // 막장 아래 쌓인 부스러기
    rubble.length = 0;
    const rubMat = out ? W('rockv', HOSTS[face.host].color, 1.2, {}, 1.5) : W('rockv', new THREE.Color(HOSTS[face.host].color).multiplyScalar(0.36).getHex(), 0.9, {}, 1.0);
    for (let k = 0; k < 22; k++) {
      const rad = 0.04 + r() * 0.12;
      const m = new THREE.Mesh(shardGeos[k % 6], rubMat);
      m.position.set((r() - 0.5) * 2.6, floorY + rad * 0.4, 0.35 + r() * 0.7);
      m.rotation.set(r() * 3, r() * 3, r() * 3);
      m.scale.set(rad * (0.9 + r() * 0.5), rad * (0.5 + r() * 0.3), rad * (0.8 + r() * 0.5));
      m.castShadow = m.receiveShadow = true;
      root.add(m); rubble.push(m);
    }
    // 횃불: 옆 바닥에 꽂은 장대 (광산의 횃불과 같은 모양)
    const torchPost = mk(new THREE.CylinderGeometry(0.035, 0.05, 1.7, 8), W('bark', 0x8a7058, 1.4, {}, 1.2), -1.45, floorY + 0.85, 1.25);
    torchPost.rotation.z = 0.08;
    const torchHead = mk(new THREE.CylinderGeometry(0.06, 0.045, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.9 }), -1.52, floorY + 1.72, 1.25);
    torchPost.castShadow = torchHead.castShadow = false;      // 불꽃은 그릇보다 커서 발밑이 또렷하게 그늘지지 않는다 (점 하나인 빛이면 화면 한 귀퉁이가 까맣게 잘린다)
    if (!day) root.add(torchPost, torchHead); if (flame && !day) { const f = flame(); f.scale.setScalar(0.30); f.position.set(-1.525, floorY + 1.80, 1.25); f.renderOrder = 3; root.add(f); }
    // 캐는 면 (무더기 앞면)
    // 막장 면
    const geo = new THREE.PlaneGeometry(Wd + M * 2, Hd + M * 2, SX, SY);
    vD = new Float32Array(geo.attributes.position.count);
    const N = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    for (const k of ['aCut', 'aCrack', 'aVein']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N), 1));
    const aFp = new THREE.BufferAttribute(new Float32Array(N * 2), 2);
    geo.setAttribute('aFp', aFp);
    geo.userData.base = new Float32Array(N);
    geo.userData.edge = new Float32Array(N);
    geo.userData.ao = new Float32Array(N);
    // 바위 겉 굴곡은 성긴 그물(2.7cm)에서 재고 촘촘한 그물엔 보간한다
    const CX = 190, CY = 150, cb = new Float32Array((CX + 1) * (CY + 1));
    for (let j = 0; j <= CY; j++) for (let i = 0; i <= CX; i++) {
      const x = (i / CX) * (Wd + M * 2) - M, y = (j / CY) * (Hd + M * 2) - M;
      const ex = Math.max(0, -x, x - Wd), eyT = Math.max(0, -y);
      cb[j * (CX + 1) + i] = faceBase(face, x, y) + veinAt(face, x, y) * 0.012 + noiseFn(x, y) * 0.025 + ex * ex * 0.45 - eyT * eyT * 0.35;
    }
    const lerpC = (arr, x, y) => {
      const fx = Math.min(CX - 1e-6, Math.max(0, ((x + M) / (Wd + M * 2)) * CX)), fy = Math.min(CY - 1e-6, Math.max(0, ((y + M) / (Hd + M * 2)) * CY));
      const i = Math.floor(fx), j = Math.floor(fy), ax = fx - i, ay = fy - j, k = j * (CX + 1) + i;
      return (arr[k] * (1 - ax) + arr[k + 1] * ax) * (1 - ay) + (arr[k + CX + 1] * (1 - ax) + arr[k + CX + 2] * ax) * ay;
    };
    for (let i = 0; i < N; i++) {
      const x = GX[i % (SX + 1)], y = GY[(i / (SX + 1)) | 0];
      // 벽은 화면 밖까지 이어진다: 양옆은 갱 벽처럼 앞으로 굽고, 위는 뒤로 기운다
      const ex = Math.max(0, -x, x - Wd), eyT = Math.max(0, -y), e = Math.hypot(ex, Math.max(eyT, y - Hd));
      geo.userData.edge[i] = e;
      geo.userData.base[i] = lerpC(cb, x, y) + facetFn(x, y) + jointFn(x, y);      // 턱이 지는 것은 점마다 바로 잰다 (성긴 그물에서 보간하면 톱니가 진다)
      geo.userData.ao[i] = jointFn.ao * facetFn.lit;
      aFp.setXY(i, x, y);
    }
    // 튀어나온 모서리엔 밝은 붓, 오목한 골엔 짙은 붓 (꺾인 만큼)
    { const B = geo.userData.base, A = geo.userData.ao, X1 = SX + 1; for (let j = 1; j < SY; j++) for (let i = 1; i < SX; i++) { const k = j * X1 + i, c = B[k], bend = (B[k + 1] - c) / (GX[i + 1] - GX[i]) - (c - B[k - 1]) / (GX[i] - GX[i - 1]) + (B[k + X1] - c) / (GY[j + 1] - GY[j]) - (c - B[k - X1]) / (GY[j] - GY[j - 1]); A[k] *= bend < 0 ? 1 + Math.min(0.42, Math.max(0, -bend - 0.05) * 0.75) : 1 - Math.min(0.36, Math.max(0, bend - 0.05) * 0.5); } }
    rockMesh = new THREE.Mesh(geo, rockMat());
    rockMesh.castShadow = rockMesh.receiveShadow = true;
    root.add(rockMesh);
    // 광맥·모암·무른 광물을 셰이더에 넘긴다 (채석장은 둘레 벼랑까지 같은 돌)
    { const q = new THREE.Color(HOSTS[face.host].color), l = q.r * 0.2126 + q.g * 0.7152 + q.b * 0.0722; hostK = Math.min(1.12, Math.max(0.60, Math.pow(0.30 / l, 0.75))); }      // 눈이 밝기에 맞추듯: 흰 대리암은 등불을 줄여 하얗게 타지 않게
    rockMatC.userData.face.uHostEdge.value = 0;      // 둘레까지 같은 바위다
    setFace(rockMatC.userData.face, face, o, HOSTS, Wd, ORES[oreType] ? oreTex(oreType) : null, runs);
    void item;
    // 광맥 속 원석 덩이: 바위 속에 박혀 있어 깎아 들어갈수록 드러난다
    grainMat = new THREE.MeshStandardMaterial({ color: o.speck, metalness: o.metal ? 0.95 : 0.2, roughness: 0.2, emissive: o.speck, emissiveIntensity: 0.3 });
    lumpMeshes = face.lumps.map((L, i) => (L.t ? null : makeLump(L, i, o)));
    grains = face.lumps.map((L, i) => (L.t ? null : makeGrains(L, i, o)));
    qv = null; slab = null; qpit = null;
    if (face.q) buildQuarry();
    // 조각 막장: 금 그림을 셰이더에 넘긴다
    const fu = rockMatC.userData.face;
    fu.uCrackOn.value = face.fr ? 1 : 0;
    if (face.fr) {
      if (!crackTex) {
        crackTex = new THREE.DataTexture(new Uint8Array(CTW * CTH * 2), CTW, CTH, THREE.RGFormat, THREE.UnsignedByteType);
        crackTex.magFilter = crackTex.minFilter = THREE.LinearFilter;
      }
      const a = crackTex.image.data;
      for (let i = 0; i < a.length; i += 2) { a[i] = 255; a[i + 1] = 0; }
      if (Object.keys(face.fr.dmg).length || Object.keys(face.fr.gone).length) drawCracks([0, Wd, 0, Hd]);
      crackTex.needsUpdate = true;
      fu.uCrackTex.value = crackTex;
    }
    d0v = null;
    reshape(null);
    d0v = vD.slice();
  }
  let vD = null, d0v = null, crackTex = null, pendBox = null, runs = null;      // runs: 띠가 벽으로 나서는 두 끝 (scene.js)
  // 금 그림 다시 그리기 (box: 면 좌표 [x0, x1, y0, y1])
  function drawCracks(b) {
    const a = crackTex.image.data;
    const i0 = Math.max(0, Math.floor(b[0] / Wd * CTW)), i1 = Math.min(CTW - 1, Math.ceil(b[1] / Wd * CTW));
    const j0 = Math.max(0, Math.floor(b[2] / Hd * CTH)), j1 = Math.min(CTH - 1, Math.ceil(b[3] / Hd * CTH));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const [ju, jv] = jagged(((i + 0.5) / CTW) * Wd, ((j + 0.5) / CTH) * Hd), c = crackField(face, ju, jv), o = (j * CTW + i) * 2;
      a[o] = Math.round(255 * Math.min(1, c.e / CRACK_E));
      a[o + 1] = Math.round(255 * c.s);
    }
    crackTex.needsUpdate = true;
  }
  // 깨진 자리의 생김새(보이는 것만): 경계는 잔 톱니, 바닥은 조각마다 기울고 조개껍데기처럼 우묵하다
  const jag = [0, 0];
  function jagged(x, y) {
    jag[0] = x + noiseFn(x * 2.1 + 3.7, y * 2.1) * 0.022; jag[1] = y + noiseFn(x * 2.1, y * 2.1 + 5.1) * 0.022;
    return jag;
  }
  function brokenDepth(x, y) {
    if (x < 0 || y < 0 || x > Wd || y > Hd) return 0;
    const [u, v] = jagged(x, y);
    if (u < 0 || v < 0 || u > Wd || v > Hd) return 0;
    const k = layerAt(face, u, v);
    if (!k) return 0;
    // 바닥 = 떨어져 나간 조각의 밑면: 그 조각 씨앗에서 정해진 기울기
    const c = cellOf(face.fr.s, u, v, k - 1), q = hash(c.i + 211, c.j + 97, k + face.fr.s % 9973);
    const a = (q % 628) / 100, tilt = 0.10 + ((q >>> 10) % 100) / 100 * 0.22, e = Math.min(1, c.e / 0.02);
    const run = (Math.cos(a) * noiseFn(u * 0.7, v * 0.7) + Math.sin(a) * noiseFn(u * 0.7 + 9, v * 0.7 + 4)) * tilt * 0.09;
    return Math.max(0.004, LZ[k] + (k >= NL ? 0 : 1) * (run + noiseFn(u * 1.7 + 2, v * 1.7) * 0.012 - (1 - e) * 0.005));
  }
  // 쪼아 낸 자리(보석·채석): 매끈한 구덩이가 아니라 떨어진 조각마다 턱과 기울기가 있다
  function chippedDepth(x, y) {
    const d = bilinear(face.d, x, y);
    if (d < 0.002) return d;
    const [u, v] = jagged(x, y), c = cellOf(77, u, v, 0), q = hash(c.i + 211, c.j + 97, 5), a = (q % 628) / 100, k = Math.min(1, d / 0.03);
    const cx = u - (c.i + 0.5) * 0.045, cy = v - (c.j + 0.5) * 0.045;
    return Math.max(0, d + k * ((((q >>> 8) % 100) / 100 - 0.5) * 0.014 + (Math.cos(a) * cx + Math.sin(a) * cy) * 0.32 + noiseFn(u * 1.7 + 2, v * 1.7) * 0.012));
  }
  const depthAt = (x, y) => (face.fr ? (x < 0 || y < 0 || x > Wd || y > Hd ? 0 : fragDepth(face, x, y)) : bilinear(face.d, x, y));
  let grainMat = null, lumpMeshes = [];
  // 겉에 비친 알갱이: 아무리 깊이 묻힌 덩이라도 그 위 겉면에 작은 알갱이가 1~2개 비친다 (반짝임도 여기서 난다)
  let grains = [];
  function makeGrains(L, i, o) {
    const r = rng(hash(nodeId, 811, i)), out = [];
    for (let k = 0, n = 1 + (r() < 0.6 ? 1 : 0); k < n; k++) {
      const a = r() * Math.PI * 2, rr = L.r * (0.15 + r() * 0.6);
      // 겉에 비친 광물 알갱이: 바위에 박힌 납작한 비늘 (튀어나온 덩이로 보이지 않게)
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.004 + r() * 0.003, 5), grainMat);
      m.rotation.z = r() * 6.28;
      m.userData.at = [L.x + Math.cos(a) * rr, L.y + Math.sin(a) * rr];
      root.add(m);
      out.push(m);
    }
    void o;
    return out;
  }
  function dropGrains(i) { for (const m of grains[i] || []) gone(m); grains[i] = null; }
  // 원석 덩이: 모난 돌덩이에 광석이 박힌 모습(orekit). 순도가 낮을수록 모암이 많이 섞여 보인다
  function makeLump(L, i, o) {
    const r = rng(hash(nodeId, 733, i));
    const g = makeLumpModel(T, oreType, { r: L.r, p: o.glow ? 1 : lumpGrade(o, L), seed: hash(nodeId, 733, i) % 9973, host: HOSTS[face.host].color, detail: MOBILE ? 3 : 4 });
    g.rotation.z = r() * 6.28;
    g.scale.setScalar(Math.cbrt(Math.max(0.05, L.w) / (L.w0 || L.w || 1)));
    g.position.set(X(L.x), Y(L.y), baseV(L.x, L.y) - L.z);
    root.add(g);
    return g;
  }

  // 판 깊이·금에 맞춰 면 모양과 색을 다시 만든다

  // box: 다시 잴 곳(면 좌표 [x0, x1, y0, y1]), 없으면 전부. 조각 막장은 떨어진 조각 모양 그대로 패인다
  function reshape(box) {
    const g = rockMesh.geometry, pos = g.attributes.position, col = g.attributes.color;
    const aCut = g.attributes.aCut, aCrack = g.attributes.aCrack, aVein = g.attributes.aVein, b0 = g.userData.base;
    const fr = !!face.fr;
    for (let i = 0; i < pos.count; i++) {
      const x = GX[i % (SX + 1)], y = GY[(i / (SX + 1)) | 0];
      const inside = x >= 0 && x <= Wd && y >= 0 && y <= Hd;   // 면 밖 벽은 파이지 않는다
      if (!fr || !box || (x >= box[0] && x <= box[1] && y >= box[2] && y <= box[3])) {
        if (!inside) vD[i] = 0;
        else if (!fr) vD[i] = qpit && x > qpit.x0 && x < qpit.x1 && y > qpit.y0 && y < qpit.y1 ? b0[i] - pitZ(x, y) : chippedDepth(x, y);
        else {
          // 조각 턱이 그물 칸에 계단지지 않게 둘레 점과 고르게
          const h = 0.004, d0 = brokenDepth(x, y), d1 = brokenDepth(x + h, y + h * 0.3), d2 = brokenDepth(x - h, y - h * 0.3), d3 = brokenDepth(x - h * 0.3, y + h), d4 = brokenDepth(x + h * 0.3, y - h);
          vD[i] = (d0 * 2 + d1 + d2 + d3 + d4) / 6;
        }
      }
      const d = vD[i], c = inside && !fr ? bilinear(face.c, x, y) : 0;
      const fresh = inside ? Math.max(0, d - (d0v ? d0v[i] : d)) + d : 0;   // 이번에 판 곳 + 원래 판 곳
      pos.setXYZ(i, X(x), Y(y), b0[i] - d);
      aCut.setX(i, Math.min(1, fresh / 0.015) * (fr ? 0.45 : 1));
      aCrack.setX(i, c);
      // 면 밖은 캐는 자리가 아니다: 굴 벽에서처럼 양옆으로 나서는 가는 띠만 잇는다 (seam.mjs)
      aVein.setX(i, inside ? (d < face.vd - 0.005 ? 1 : Math.max(0, 1 - (d - face.vd + 0.005) / 0.01)) : runs && runs[x < 0 ? 1 : 3] && (x < 0 || x > Wd) ? 1 : 0);
      // 그늘: 깊이 판 곳·절리 틈·화면 밖 벽
      // 우묵한 모서리는 어둡고 튀어나온 모서리는 밝다 (둘레 4cm 평균 깊이와 견줌)
      let av = 1;
      if (inside) {
        const w = SX + 1, ix = i % w, iy = (i / w) | 0, L2 = ix > 3 ? i - 3 : i, R2 = ix < SX - 3 ? i + 3 : i, U2 = iy > 3 ? i - 3 * w : i, D2 = iy < SY - 3 ? i + 3 * w : i;
        av = Math.max(0.45, Math.min(1.25, 1 - (d - (vD[L2] + vD[R2] + vD[U2] + vD[D2]) / 4) * 16));
      }
      const sh = av * (1 - Math.min(0.62, d * (fr ? 2.4 : 2.6))) * Math.max(0.55, 1 - g.userData.edge[i] * 0.3) * (d > 0.01 ? 1 : g.userData.ao[i]);
      col.setXYZ(i, sh, sh, sh);
    }
    for (const a of [pos, col, aCut, aCrack, aVein]) a.needsUpdate = true;
    for (const gs of grains) if (gs) for (const m of gs) { const [x, y] = m.userData.at; m.position.set(X(x), Y(y), surfaceZ(x, y) + 0.0008); }
    syncQuarry();
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }

  // ---- 화면 맞추기 ----
  let aspect = 1;
  // 면 위에서 화면 높이의 반(장면 m)
  const halfView = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * ((camera.userData.dist || 5) / zoom + 0.1);
  function fit() {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.userData.dist = Math.max((Hd / 2 + 0.35) / t, (Wd / 2 + (aspect < 1 ? 0.02 : 0.25)) / (t * aspect));
  }

  function render(view, dt) {
    time += dt;
    if (view && view.face !== face) build(view);
    if (!face) return;
    if (dirtyAt >= 0 && time >= dirtyAt) {
      dirtyAt = -1;
      const b = pendBox; pendBox = null;
      reshape(b);
      if (face.fr && crackTex) drawCracks(b || [0, Wd, 0, Hd]);
    }
    stepFx(dt);
    stepFlint(dt);
    stepGlint(dt);
    stepSlab(dt);
    stepSlabs(dt);
    if (ending > 0) ending -= dt;

    // 조준 고리: 곡괭이는 힘만큼 넓게, 정은 좁게
    const showAim = aim && !ending;
    ring.visible = dotM.visible = !!showAim;
    if (showAim) {
      const z = surfaceZ(aim.x, aim.y) + 0.015;
      ring.position.set(X(aim.x), Y(aim.y), z);
      ring.scale.setScalar(tool === 'pick' ? 0.09 + 0.1 * aim.power : 0.07);
      dotM.position.set(X(aim.x), Y(aim.y), z + 0.001);
      const sw = aim.sweet || DIG.sweet0, swt = aim.held && aim.power >= sw[0] && aim.power <= sw[1], ovr = aim.held && aim.power > sw[1];
      ringMat.color.set(tool === 'chisel' ? (aim.held ? 0xa0e0ff : 0xd0e8ff) : swt ? 0xfff07a : ovr ? 0xff6a40 : aim.held ? 0xffb060 : 0xffe8c0);
      // 곡괭이: 덩이 둘레 켜에 닿으면 붉게 깜빡인다(여기를 곡괭이로 치면 바위가 붙는다). 정: 그 자리에서 초록빛으로 또렷해진다
      const rk = aim.risk || 0;
      if (rk > 0) ringMat.color.lerp(tmpC.set(tool === 'pick' ? 0xff3020 : 0x80ffa0), tool === 'pick' ? rk * (0.75 + 0.25 * Math.sin(time * 14)) : rk);
      ringMat.opacity = Math.min(1, (aim.held ? 0.85 : 0.5) + rk * 0.35);
    }
    const tgt = tmpS.set(X(aim ? aim.x : Wd / 2), Y(aim ? aim.y : Hd / 2 + 0.3), aim ? surfaceZ(aim.x, aim.y) : 0.3);

    // 곡괭이: 늘 손에 든다. 누르는 동안 치켜들고, 놓으면 내려친다. 정을 쓸 때는 아래로 내린다
    const usePick = tool === 'pick' || swing;
    const held = aim && aim.held && tool === 'pick';
    if (swing) {
      if (stopT > 0) stopT -= dt; else swing.t += dt;
      const u = swing.t, T1 = 0.11;
      hands.copy(swing.at).sub(TIP_OFF);
      if (u < T1) {
        // 손이 먼저 떨어지고 머리가 뒤늦게 채찍처럼 따라온다
        const q = u / T1, lag = 1 - Math.pow(q, 1.4);
        theta = swing.th0 + (HIT - swing.th0) * Math.pow(q, 2.6);
        hands.add(tmpV.copy(swing.from).multiplyScalar(lag));
      } else {
        if (!swing.hit) { swing.hit = true; impact(swing.r, swing.at); }
        const v = u - T1, bite = 0.12, brk = breaks(swing.r);
        if (v >= bite && !swing.fell) { swing.fell = true; crumble(swing.r, swing.at); }
        if (v < bite) {
          // 박힌 채 부르르 떤다
          theta = HIT + 0.05 * Math.exp(-v * 26) * Math.cos(v * 150);
        } else {
          // 자루를 눌러 비집고 빼낸다: 끝이 들리며 뒤로
          const q = Math.min(1, (v - bite) / 0.28), pry = Math.sin(Math.min(1, q / 0.45) * Math.PI) * (brk ? 0.20 : 0.09), out = q < 0.4 ? 0 : (q - 0.4) / 0.6, o2 = out * out * (3 - 2 * out);
          theta = HIT + pry - 0.42 * o2;
          hands.add(tmpV.set(0.03 * o2, -0.02 * Math.sin(q * Math.PI), 0.14 * o2));
        }
      }
      if (u > 0.51) swing = null;
    } else {
      const want = held ? HIT - 0.75 - aim.power * 1.0 : HIT - 0.5;
      theta += (want - theta) * Math.min(1, dt * 9);
      handsWant.copy(tgt).sub(TIP_OFF).add(!usePick ? tmpV.set(0.4, -1.1, 0.5) : held ? tmpV.set(0.02 + 0.05 * aim.power, -0.02 + 0.13 * aim.power, 0.05 + 0.16 * aim.power) : tmpV.set(0.08 + Math.sin(time * 1.1) * 0.006, -0.12 + Math.sin(time * 1.7) * 0.008, 0.2));
      if (handsSnap) { hands.copy(handsWant); handsSnap = false; }
      hands.lerp(handsWant, Math.min(1, dt * 10));
    }
    const tr = held && !swing ? aim.shake || 0 : 0;
    pickRoot.position.copy(hands).add(tmpV.set(tr * (Math.random() - 0.5), tr * (Math.random() - 0.5), 0));
    pickArm.rotation.x = -theta;
    pickRoot.visible = !ending && !chisel.visible;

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
    lamp.position.set((aspect < 1 ? -1.0 : -1.52) + Math.sin(time * 7) * 0.01, floorY + 1.86, aspect < 1 ? 1.7 : 1.5);   // 세로 화면은 횃불이 화면 밖이라 빛을 안쪽으로 당긴다
    lamp.intensity = (aspect < 1 ? 15 : 11.5) * hostK * (0.86 + Math.sin(time * 11) * 0.06 + Math.sin(time * 6.3) * 0.06);
    if (day) { lamp.position.set(-3.0, 4.2, 4.0); lamp.intensity = 66; }
    lampGlow.position.copy(lamp.position);
    const dist = camera.userData.dist || 5;
    // 확대: 가까이 다가가고, 겨눈 자리 쪽으로 화면이 따라간다 (면 밖으로는 안 나감)
    zoom += (zoomT - zoom) * Math.min(1, dt * 8);
    const span = 1 - 1 / zoom, fk = Math.min(1, dt * 4);
    const ax = aim ? X(aim.x) : 0, ay = aim ? Y(aim.y) : 0;
    if (manual) {
      // 터치: 화면은 손가락으로 민다. 조준이 화면 밖으로 나가려 하면 그만큼 따라간다
      const hh = halfView(), hw = hh * aspect, lx = Wd / 2 * span + 0.3, ly = Hd / 2 * span + 0.3;
      if (aim && !ending) {
        panC.x = Math.max(ax - hw * 0.7, Math.min(ax + hw * 0.7, panC.x));
        panC.y = Math.max(ay - hh * 0.6, Math.min(ay + hh * 0.6, panC.y));
      }
      panC.x = Math.max(-lx, Math.min(lx, panC.x)); panC.y = Math.max(-ly, Math.min(ly, panC.y));
      camC.x += (panC.x - camC.x) * Math.min(1, dt * 12);
      camC.y += (panC.y - camC.y) * Math.min(1, dt * 12);
    } else {
      camC.x += (Math.max(-Wd / 2 * span, Math.min(Wd / 2 * span, ax * span)) - camC.x) * fk;
      camC.y += (Math.max(-Hd / 2 * span, Math.min(Hd / 2 * span, ay * span)) - camC.y) * fk;
    }
    if (slab) {
      // 떨어지는 돌을 따라 화면이 물러나며 내려간다
      let k = Math.max(0, Math.min(1, (slab.t - 0.3) / 0.8)); k = k * k * (3 - 2 * k); const q = Math.min(1, dt * 9);
      zoomT = zoom = slab.zoom + (Math.min(slab.zoom, 1.3) - slab.zoom) * k; camC.x += (slab.cx - camC.x) * q; camC.y += (slab.y0 + (floorY + (aspect < 1 ? 1.2 : 0.8) - slab.y0) * k - camC.y) * q; panC.x = camC.x; panC.y = camC.y;
    }
    shake = Math.max(0, shake - dt * 3);
    punch = Math.max(0, punch - dt * 7);
    heave += ((held && !swing ? aim.power : 0) - heave) * Math.min(1, dt * (held ? 7 : 16));      // 치켜들 때 몸이 조금 물러섰다가 내려치며 쏠린다
    const sh = shake * 0.035, pk = punch * punch;
    camera.position.set(camC.x + Math.sin(time * 0.4) * 0.03 + (Math.random() - 0.5) * sh, camC.y + 0.1 + Math.sin(time * 0.3) * 0.02 + (Math.random() - 0.5) * sh - pk * 0.03 + heave * 0.022, 0.3 + (dist + heave * 0.07) / zoom - pk * 0.12);
    camera.lookAt(camC.x, camC.y - 0.02, 0.2);
    head.position.set(camera.position.x + 0.55, camera.position.y + 0.75, camera.position.z - 0.3);
    head.target.position.set(aim ? X(aim.x) : 0, aim ? Y(aim.y) : 0, 0.2);
    // 카메라가 멀어도(세로 화면·축소) 벽 밝기는 같게: 멀어진 만큼 등불을 세게
    head.intensity = 6.2 * Math.min(3.5, Math.pow(Math.max(1, (dist / zoom + 0.1) / 3.9), 1.4)) / Math.pow(Math.max(1, zoom), 0.85);
    head.intensity *= day ? 0.18 : 0.35 + 0.65 * hostK;
    scene.environment = getEnv(day);
    const ex0 = renderer.toneMappingExposure; renderer.toneMappingExposure = day ? look.day : look.mine; composer.render(dt); renderer.toneMappingExposure = ex0;
  }

  // 이번에 바위가 무너지나 (금이 다 이어졌거나 덩이가 빠질 때)
  const breaks = (r) => !!((r.chunks && r.chunks.length) || (r.freed && r.freed.length));
  /** 무너진 넓이를 한 덩어리로 친 반지름(m) */
  const slabR = (r) => Math.sqrt((r.chunks || []).reduce((a, c) => a + c.r * c.r, 0));
  // 연장이 바위에 닿는 순간: 면을 다시 깎고, 조각·먼지·불똥
  function impact(r, p) {
    const o = curO, brk = breaks(r), k = Math.min(1, (r.run || 0) / BEAT.max);
    if (r.tool !== 'pick' || !brk) dirtyAt = time;      // 무너질 때는 비집는 순간(crumble)에 면을 다시 깎는다
    if (r.split && face.q) setTimeout(() => dropSlab(face.q), 120);
    if (r.wedge) flint(p.x, p.y, p.z + 0.03, 4, 0.25);   // 쇠 쐐기를 쇠망치로: 작은 불똥
    if (r.tool === 'pick') {
      // 타격감: 잠깐 멈춤 → 화면이 앞으로 쿵 → 흔들림, 번쩍임, 큰 돌덩이와 부스러기, 흙먼지
      const host = HOSTS[face.host].color, fr = !!face.fr;
      // 조각 막장: 떨어지는 조각이 따로 있으니 부스러기·먼지는 적게 (패인 자리가 가려지지 않게)
      const n = fr ? Math.round(3 + r.power * 4) : Math.min(24, Math.round(5 + Math.sqrt(r.removed) * 5));
      burstChips(p.x, p.y, p.z, host, n, 0.6 + r.power * 0.8, fr ? 0.55 : 0.8);
      if (!fr) burstChips(p.x, p.y, p.z, host, Math.round(1 + r.power * 2), 0.45 + r.power * 0.4, 1.3);   // 조금 큰 돌
      if (r.veinHit) burstChips(p.x, p.y, p.z, o.band, Math.round(n / 3), 0.7, 0.55);
      puff(p.x, p.y, p.z, fr ? 1 + Math.round(r.power * 2) : 3 + Math.round(r.power * 5), fr ? 0.25 + r.power * 0.3 : 0.4 + r.power * 0.7);
      // 약하게 · 약하게 · 세게: 금만 갈 때는 짧게 멈추고, 무너질 때는 깊이 박혀 오래 멈춘다. 가락이 붙으면 더 실린다
      stopT = brk || !fr ? 0.06 + r.power * 0.07 : 0.03 + r.power * 0.035 + k * 0.012;
      punch = (brk || !fr ? 0.65 + r.power * 0.5 : 0.38 + r.power * 0.35) + k * 0.18;
      shake = Math.max(shake, (brk || !fr ? 0.4 + r.power : 0.22 + r.power * 0.55) + k * 0.2);
      // 불똥은 석영질처럼 쇠보다 단단한 바위에서만 튄다 (석회암·대리암·구리 광석은 안 튐)
      const sk = Math.max(HOSTS[face.host].spark || 0, r.veinHit ? o.spark || 0 : 0);
      if (sk > 0) flint(p.x, p.y, p.z + 0.02, Math.round(sk * (14 + r.power * 40)), r.power);
      if (onImpact) onImpact(r);
    } else {
      burstChips(p.x, p.y, p.z, r.veinHit ? o.band : HOSTS[face.host].color, Math.min(14, 2 + Math.round(r.removed * 12)), 0.4, 0.7);
      const sk = Math.max(HOSTS[face.host].spark || 0, r.veinHit ? o.spark || 0 : 0);
      if (sk > 0) flint(p.x, p.y, p.z + 0.01, Math.round(sk * 5), 0.3);
      if (r.removed > 0.05) puff(p.x, p.y, p.z, 1, 0.15);
      shake = Math.max(shake, 0.08);
    }
    // 곡괭이에 깨진 결정: 작아지고, 다 깨지면 가루로 흩어진다
    for (const sh of r.shattered || []) {
      const g = lumpMeshes[sh.i], L = face.lumps[sh.i];
      if (!g) continue;
      burstChips(g.position.x, g.position.y, g.position.z + 0.02, o.speck, 14, 0.9, 0.5);
      spark(g.position.x, g.position.y, g.position.z + 0.03, o.speck, 4);
      if (sh.gone) { gone(g); lumpMeshes[sh.i] = null; dropGrains(sh.i); }
      else g.scale.setScalar(Math.cbrt(Math.max(0.05, L.w) / L.w0));
    }
    // 곡괭이에 들썩이는 덩이: 조금씩 바깥으로 비어져 나오고 둘레 바위가 부스러진다
    for (const q of r.pry || []) {
      const g = lumpMeshes[q.i];
      if (!g || (r.freed || []).includes(q.i)) continue;
      g.position.z += 0.006 * q.k;
      g.rotation.x += (Math.random() - 0.5) * 0.15; g.rotation.y += (Math.random() - 0.5) * 0.15;
      burstChips(g.position.x, g.position.y, g.position.z + 0.02, HOSTS[face.host].color, 6, 0.6, 0.9);
    }
    if (r.tool !== 'pick') crumble(r, p);
  }
  /** 박힌 곡괭이를 비집는 순간: 금이 이어진 바위가 한꺼번에 무너지고, 드러난 덩이가 튀어나온다. 아직이면 금 사이로 잔돌만 흘러내린다 */
  function crumble(r, p) {
    const o = curO;
    if (r.tool === 'pick' && face.fr && !breaks(r)) {
      if (r.loose > 0.5) { burstChips(p.x + (Math.random() - 0.5) * 0.12, p.y - 0.05, p.z + 0.01, HOSTS[face.host].color, Math.round(r.loose * 5), 0.22, 0.4); if (onImpact) onImpact({ type: 'trickle', k: r.loose }); }
      return;
    }
    if (r.tool === 'pick' && breaks(r)) { dirtyAt = time; if (onImpact) onImpact({ type: 'fall', size: slabR(r), pop: !!(r.freed && r.freed.length) }); }
    // 금이 다 찬 바위가 덩어리째 떨어진다 (작은 조각 → 점점 큰 덩어리)
    if (r.chunks && r.chunks.length) {
      dropBudget = 10;   // 한 번에 떨어지는 돌은 열 개까지
      for (const c of [...r.chunks].sort((a, b) => b.r - a.r)) dropChunk(c);
      const big = slabR(r);
      pour(r);
      shake = Math.max(shake, 0.45 + big * 6);
      punch = Math.max(punch, 0.3 + big * 3);
    }
    // 다 드러난 원석 덩이가 바위에서 빠져나온다. 광석은 마지막 켜가 깨지며 튀어나온다
    for (const i of r.freed || []) {
      const g = lumpMeshes[i];
      dropGrains(i);
      if (!g) { dropNugget(p); continue; }
      lumpMeshes[i] = null;
      root.remove(g);
      scene.add(g);
      const burst = !o.glow;
      g.userData = { t: 0, v: new THREE.Vector3((Math.random() - 0.5) * 0.6, burst ? 1.1 : 0.7, burst ? 1.6 : 1.0) };
      nuggets.push(g);
      burstChips(g.position.x, g.position.y, g.position.z + 0.02, o.band, 8, 0.5, 0.8);
      if (burst) {
        const host = HOSTS[face.host].color;
        burstChips(g.position.x, g.position.y, g.position.z + 0.03, host, 10, 1.1, 0.6);
        puff(g.position.x, g.position.y, g.position.z, 4, 0.5);
        stopT = Math.max(stopT, 0.09);
        shake = Math.max(shake, 0.9);
      }
      spark(g.position.x, g.position.y, g.position.z + 0.03, o.speck, burst ? 10 : 6);
    }
  }
  function dropNugget(p) {
    const g = makeLumpModel(T, ORES[oreType] ? oreType : 'copper', { r: 0.035, seed: 1 + (Math.random() * 99 | 0), host: HOSTS[face.host].color, detail: 3 });
    g.position.copy(p).add(tmpV.set(0, 0, 0.04));
    g.userData = { t: 0, v: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.9, 1.1) };
    scene.add(g);
    nuggets.push(g);
    spark(p.x, p.y, p.z + 0.03, curO.speck, 8);
  }

  // sim 결과를 보인다
  function onHit(r) {
    if (!face || !r || r.type !== 'hit') return;
    const at = new THREE.Vector3(X(r.x), Y(r.y), surfaceZ(r.x, r.y));
    if (r.tool === 'pick') swing = { t: 0, at, th0: Math.min(theta, HIT - 0.6), from: hands.clone().sub(tmpV.copy(at).sub(TIP_OFF)), r, hit: false, fell: false };
    else tap = { t: 0, at, phi0: Math.max(phi, 0.6), r, hit: false };
    dirtyAt = time + 1;   // 닿는 순간(impact)에 다시 깎는다
    if (face.fr) {
      let b = [r.x - 0.25, r.x + 0.25, r.y - 0.25, r.y + 0.25];
      for (const c of r.chunks || []) for (const [px, py] of c.poly) b = [Math.min(b[0], px - 0.02), Math.max(b[1], px + 0.02), Math.min(b[2], py - 0.02), Math.max(b[3], py + 0.02)];
      pendBox = pendBox ? [Math.min(pendBox[0], b[0]), Math.max(pendBox[1], b[1]), Math.min(pendBox[2], b[2]), Math.max(pendBox[3], b[3])] : b;
    }
    if (r.done) ending = r.split ? 3.6 : 2.4;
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
    look,
    render,
    onHit,
    setOnImpact(fn) { onImpact = fn; },
    ratio(pr) { composer.setPixelRatio(pr); },
    resize(w, h) {
      composer.setSize(w, h);
      camera.fov = w < h ? 52 : 40;
      // 아래 띠에 가리지 않게 화면을 위로 올린다
      const inset = w < h ? Math.round(Math.min(h * 0.05, 44)) : 0;
      camera.setViewOffset(w, h + inset * 2, 0, inset * 2, w, h);
      aspect = w / (h + inset * 2);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      fit();
      const fy = w < h ? -1.58 : -1.2; if (fy !== floorY) { floorY = fy; if (!ending) face = null; }      // 바닥 높이가 바뀌면 다음 그리기에서 다시 짓는다
    },
    scene, camera,
    /** 셰이더를 미리 만들 수 있게 면을 한 번 지어 둔다 */
    prime(view) { runs = null; build(view); fit(); face = null; },
    start(view, dark = 0, run = null) {
      runs = run; const was = face && face.q; night = dark > 0.55; camC.x = camC.y = panC.x = panC.y = 0; active = true; ending = 0; swing = tap = null; theta = HIT - 0.5; handsSnap = true; aim = null; face = null; build(view); fit(); shake = 0.2;
      // 채석: 떠낼 덩어리가 화면의 반쯤 차게 다가가서 시작한다
      if (face.q) { warmSlab(); zoom = 1; const hh = halfView(), q = face.q; zoom = zoomT = Math.max(1, Math.min(2.3, 0.46 * 2 * hh * aspect / (q.x1 - q.x0), 0.42 * 2 * hh / (q.y1 - q.y0))); camC.x = panC.x = X((q.x0 + q.x1) / 2); camC.y = panC.y = Y((q.y0 + q.y1) / 2) - (aspect < 1 ? 0.16 * halfView() : 0); } else if (aspect < 1) { zoom = zoomT = 1.32; camC.y = panC.y = -0.09 * halfView(); } else if (was) zoom = zoomT = 1;
    },
    stop() { active = false; ending = 0; aim = null; },
    faceAt,
    zoom(k) { zoomT = Math.max(1, Math.min(3, zoomT / k)); },
    pan(dx, dy, h) { const k = (2 * halfView()) / Math.max(1, h); panC.x -= dx * k; panC.y += dy * k; },
    panMode(on) { if (on && !manual) { panC.x = camC.x; panC.y = camC.y; } manual = on; },
    setAim(a) { aim = a; },
    setTool(t) { tool = t; },
    setPick,
    get active() { return active; },
    get ending() { return ending; },
  };
}
