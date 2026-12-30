// 의식주 — 채광 시험판(dig.html)의 3D (그리기만). 규칙과 상태는 lode.mjs, 조작은 lodeplay.js
// 풍화된 겉(그물 한 장, 깨져 나간 데는 그림으로 도려낸다) + 깨진 벽면과 떨어진 돌(lodemesh.js: 규칙의 칸 그대로) → 발밑 더미 + 석영 틈과 결정. 이야기의 채굴 화면(digface.js)과 따로다
// 떨어진 돌은 저마다 제가 있던 바위 속 자리(aRk)를 지녀, 돌에 보이는 띠가 벽에 있던 그 띠다. 떨어지고 구르는 움직임은 tumble.mjs
// 들뜬 돌(lode.mjs의 leaning)은 벽 그물 속에서 제 번호를 받아 따로 움직인다: 맞으면 덜컥거리고, 연장이 비집을 때 밀려 나오고, 떨어질 때는 그 자세에서 무너진다
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GradeShader, triplanar } from './look.js';
import { HOSTS, ORES } from './data.mjs';
import * as R from './lode.mjs';
import { rng, hash } from './world.mjs';
import { at } from './files.js';
import { paintOutput } from './toonlook.js';
import { faceUniforms, setFace, lodeUniforms, setLode, lodeShader, lodeDepth, SLOTS } from './veinlook.js';
import { WID, createBroken, createSkins, snip, carve, trim, crumble, stoneOf } from './lodemesh.js';
import { hullOf, newBody, stepBody, spin } from './tumble.mjs';
import { oreTex, objTri, brokenGeo, gemMat, gemGeo, makePickModel } from './orekit.js';

const { W, H } = R, X = (x) => x - W / 2, Y = (y) => H / 2 - y, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const STEP = 0.0125, DROP = 0.36, FLOOR = -H / 2 - DROP, SIDE = 1.35, TOP = 0.95;      // 면 그물 한 칸, 면 아래에서 바닥까지, 면 둘레 벽
// 캐는 면 안은 1.25cm로 촘촘히, 둘레 벽은 멀수록 성기게
function axis(len, lo, hi) {
  const side = (m) => { const o = []; let v = 0, d = 0.0125; while (v < m - 1e-6) { d = v < 0.13 ? 0.0125 : Math.min(0.08, d * 1.3); v = Math.min(m, v + d); o.push(v); } return o; };
  const a = side(lo).reverse().map((v) => -v), n = Math.round(len / STEP); for (let k = 0; k <= n; k++) a.push((k / n) * len); for (const v of side(hi)) a.push(len + v); return a;
}
const GX = axis(W, SIDE, SIDE), GY = axis(H, TOP, DROP + 0.06), NX = GX.length, NY = GY.length, NV = NX * NY;
const EDGE = 0.16, MS = 0.004, CW = Math.round((W + EDGE * 2) / MS), CH = Math.round((H + EDGE * 2) / MS);      // 겉 그림: 4mm 칸. 금까지 거리(8mm까지)·금 세기·깨져 나간 데까지 거리(0.5 = 언저리)·금이 있는 쪽(0~1 = 한 바퀴)
const DS = 0.025, DM = 0.3, DX = Math.round((W + DM * 2) / DS) + 1, DY = Math.round((H + DM + DROP) / DS) + 1;      // 드러난 겉의 높이 그림: 2.5cm 칸 (그늘과 돌이 스치는 벽)

// 모난 면: 높이를 준 점들을 세모로 이어 맞물린다 (이웃 면과 모서리에서 만난다). f.gx·f.gy = 방금 잰 면의 기울기
function facets(seed, S, A) {
  const E = Math.ceil(1.6 / S) + 2, nx = Math.ceil(W / S) + 2 * E + 1, ny = Math.ceil(H / S) + 2 * E + 1, r = rng(seed), px = new Float32Array(nx * ny), py = new Float32Array(nx * ny), pz = new Float32Array(nx * ny), pf = new Uint8Array(nx * ny);
  for (let j = 0, n = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) { px[n] = (i - E + (r() - 0.5) * 0.62) * S; py[n] = (j - E + (r() - 0.5) * 0.62) * S; pz[n] = (r() - 0.5) * A; pf[n] = r() < 0.5 ? 1 : 0; }
  let hit = 0; const near = [0, -1, 1], tri = (a, b, c, x, y) => { const ex = px[b] - px[a], ey = py[b] - py[a], gx = px[c] - px[a], gy = py[c] - py[a], d = ex * gy - gx * ey, qx = x - px[a], qy = y - py[a], u = (qx * gy - gx * qy) / d, v = (ex * qy - qx * ey) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) return false; const e = pz[b] - pz[a], g = pz[c] - pz[a]; f.gx = (e * gy - g * ey) / d; f.gy = (g * ex - e * gx) / d; hit = pz[a] + e * u + g * v; return true; };
  const f = (x, y) => { const cx = Math.floor(x / S) + E, cy = Math.floor(y / S) + E; for (const q of near) for (const p of near) { const i = cx + p, j = cy + q; if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) continue; const a = j * nx + i, b = a + 1, c = a + nx + 1, d = a + nx; if (pf[a] ? tri(a, b, c, x, y) || tri(a, c, d, x, y) : tri(a, b, d, x, y) || tri(b, c, d, x, y)) return hit; } f.gx = f.gy = 0; return 0; }; return f;
}
// 풍화된 겉: 큰 덩이 + 중간 면 + 잔 면에, 바위를 가르는 절리 몇 줄이 턱을 짓는다. f.lit = 칠한 명암 (등불 쪽인 왼쪽 위를 보는 면이 밝다)
function weathered(seed) {
  const big = facets(hash(seed, 71), 0.62, 0.23), mid = facets(hash(seed, 72), 0.26, 0.072), low = facets(hash(seed, 73), 0.11, 0.015), wob = facets(hash(seed, 75), 0.34, 0.16), r = rng(hash(seed, 76)), js = [0, 1, 2].map((k) => { const a = (k < 1 ? 0.15 : 1.3) + (r() - 0.5) * 0.9; return { nx: Math.cos(a), ny: Math.sin(a), c: W * (0.2 + r() * 0.6) * Math.cos(a) + H * (0.2 + r() * 0.6) * Math.sin(a), h: (r() - 0.5) * 0.07 }; });
  const f = (x, y) => {
    let h = big(x, y) + mid(x, y) + low(x, y), g = 1; const lit = 1 + (big.gy + mid.gy + low.gy) * 0.95 + (big.gx + mid.gx + low.gx) * 0.62, v = wob(x, y), q = 0.010 + 0.025 * Math.min(1, Math.max(0, -x, x - W, -y, y - H) / 0.4);
    for (const j of js) { const t = x * j.nx + y * j.ny - j.c + v; h += j.h / (1 + Math.exp(-t / q)); if (Math.abs(t) < 0.02) g *= 1 - 0.30 * (1 - Math.abs(t) / 0.02); } f.lit = clamp(lit, 0.5, 1.4) * g; return h;
  }; return f;
}

export function createLodeFace({ canvas, MOBILE }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c0b0b); scene.fog = new THREE.Fog(0x0c0b0b, 3.6, 7.5);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 30), composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.5, 0.86)); const grade = new ShaderPass(GradeShader); grade.uniforms.vignette.value = 0.55; composer.addPass(grade); const outP = new OutputPass(); paintOutput(outP); composer.addPass(outP);

  // ---- 그림 ----
  const man = new THREE.LoadingManager(); man.setURLModifier(at); const TL = new THREE.TextureLoader(man), T = {};
  const tex = (u, srgb) => { const t = TL.load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  for (const [k, n] of Object.entries({ rockv: 'p_rock', mud: 'p_dirt', cutwood: 'p_beam', leather: 'brown_leather', metal: 'rusty_metal_02' })) { const e = n.startsWith('p_') ? 'webp' : 'jpg'; T[k] = { diff: tex(`assets/tex/${n}_diff.${e}`, true), nor: tex(`assets/tex/${n}_nor.${e}`), arm: tex(`assets/tex/${n}_arm.${e}`) }; }
  const loaded = new Promise((done) => { man.onLoad = done; man.onError = (u) => console.error('못 읽음', u); });
  const sky = new Promise((done) => new RGBELoader(man).load('assets/kloppenheim_06_puresky_1k.hdr', (t) => { const p = new THREE.PMREMGenerator(renderer); t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = p.fromEquirectangular(t).texture; t.dispose(); p.dispose(); done(); }));
  const TP = (set, color, scale, o = {}, ns = 1) => triplanar(new THREE.MeshStandardMaterial({ color, roughness: 1, ...o }), T[set], scale, ns);

  // ---- 빛 ---- 왼쪽 위에 건 등(그림자) + 머리 등불(카메라 쪽) + 약한 둘레빛
  const hemi = new THREE.HemisphereLight(0xa6b2ca, 0x4a3c30, 1.0), lamp = new THREE.SpotLight(0xffb878, 26, 0, 1.12, 0.7, 0.9), head = new THREE.SpotLight(0xffe2c0, 6, 0, 0.74, 0.95, 1.3), rim = new THREE.DirectionalLight(0xc8d4ec, 0.75); rim.position.set(3, 4, 1.5);
  lamp.castShadow = true; lamp.shadow.mapSize.setScalar(MOBILE ? 1024 : 2048); lamp.shadow.bias = -0.0012; lamp.shadow.normalBias = 0.006; lamp.shadow.camera.near = 0.3; lamp.shadow.camera.far = 6; lamp.shadow.radius = 2.5; scene.add(hemi, lamp, lamp.target, head, head.target, rim);

  // ---- 재질 ----
  const fu = faceUniforms(THREE), lu = lodeUniforms(THREE); fu.uCrackOn.value = 1; fu.uFW.value = W; fu.uFH.value = H; fu.uHostEdge.value = 0; fu.uHostMix.value = 0.85;
  const crackA = new Uint8Array(CW * CH * 4), crackT = new THREE.DataTexture(crackA, CW, CH, THREE.RGBAFormat, THREE.UnsignedByteType); crackT.magFilter = crackT.minFilter = THREE.LinearFilter; crackT.unpackAlignment = 1; fu.uCrackTex.value = crackT;
  const ROCK = { envMapIntensity: 0.22 }, wallM = lodeShader(TP('rockv', 0xffffff, 0.30, { vertexColors: true, ...ROCK }, 0.5), fu, lu, 'lode'), cutM = lodeShader(TP('rockv', 0xffffff, 0.30, ROCK, 0.5), fu, lu, 'lodecut', 'cut'), stoneM = lodeShader(TP('rockv', 0xffffff, 0.30, ROCK, 0.5), fu, lu, 'lodestone', 'stone');
  cutM.side = THREE.DoubleSide; cutM.shadowSide = THREE.BackSide;      // 구멍 언저리에서 바위의 뒷면이 비쳐 뚫려 보이지 않게
  lu.uMaskN.value.set(-EDGE, -EDGE, 1 / (CW * MS), 1 / (CH * MS)); lu.uMaskP.value.set(CW, CH);

  // ---- 풍화된 겉 ---- 그물은 막장을 바꿀 때 한 번만 빚고, 깨져 나간 칸은 그림(crackA)으로 도려낸다
  const pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), col = new Float32Array(NV * 3).fill(1), rk = new Float32Array(NV * 3), rl = new Float32Array(NV), wg = new THREE.BufferGeometry();
  { const id = new Uint32Array((NX - 1) * (NY - 1) * 6); let o = 0; for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1; id.set((i + j) & 1 ? [a, c, b, b, c, d] : [a, c, d, a, d, b], o); o += 6; } wg.setIndex(new THREE.BufferAttribute(id, 1)); }
  for (const [n, a, q] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aRk', rk, 3]]) wg.setAttribute(n, new THREE.BufferAttribute(a, q));
  const wall = new THREE.Mesh(wg, wallM); wall.castShadow = wall.receiveShadow = true; wall.customDepthMaterial = lodeDepth(THREE, fu, lu, 'front'); wall.frustumCulled = false; scene.add(wall);
  const broken = createBroken(THREE, cutM, MOBILE ? 184000 : 200000); broken.mesh.customDepthMaterial = lodeDepth(THREE, fu, lu, 'cut'); scene.add(broken.mesh);
  const skins = createSkins(THREE, wallM, MOBILE ? 66000 : 90000); skins.mesh.customDepthMaterial = wall.customDepthMaterial; scene.add(skins.mesh);
  let L = null, relief = null;
  /** 바위 속 자리 → 장면 자리 */
  const onScene = (p, o) => { o[0] = X(p[0]); o[1] = Y(p[1]); o[2] = relief(p[0], p[1]) - p[2]; return o; };
  const RAY = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].flatMap(([x, y]) => [2, 6].map((r) => [Math.round(x * r), Math.round(y * r)]));
  function plain() {
    const at = (i, j) => clamp(j, 0, NY - 1) * NX + clamp(i, 0, NX - 1);
    for (let j = 0, n = 0; j < NY; j++) for (let i = 0; i < NX; i++, n++) { const x = GX[i], y = GY[j], z = relief(x, y); rl[n] = relief.lit; pos.set([X(x), Y(y), z], n * 3); rk.set([x, y, 0], n * 3); }
    for (let j = 0, n = 0; j < NY; j++) for (let i = 0; i < NX; i++, n++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), gx = (pos[b * 3 + 2] - pos[a * 3 + 2]) / (GX[b % NX] - GX[a % NX]), gy = (pos[d * 3 + 2] - pos[c * 3 + 2]) / (GY[(d / NX) | 0] - GY[(c / NX) | 0]), l = Math.sqrt(gx * gx + gy * gy + 1); nor[n * 3] = -gx / l; nor[n * 3 + 1] = gy / l; nor[n * 3 + 2] = 1 / l; }
    for (let t = 0; t < 2; t++) { const o = rl.slice(); for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) { const n = j * NX + i; rl[n] = (o[n] * 2 + o[n - 1] + o[n + 1] + o[n - NX] + o[n + NX]) / 6; } }
    for (let j = 0, n = 0; j < NY; j++) for (let i = 0; i < NX; i++, n++) { const o = n * 3, z = pos[o + 2]; let s = 0; for (const [a, b] of RAY) { const m = at(i + a, j + b) * 3, up = pos[m + 2] - z; if (up > 0) { const u = pos[m] - pos[o], v = pos[m + 1] - pos[o + 1]; s += Math.min(1.5, up / Math.max(0.01, Math.sqrt(u * u + v * v))); } } col[o] = col[o + 1] = col[o + 2] = (1 - 0.66 * Math.min(1, s / 11)) * rl[n]; }
    for (const a of Object.values(wg.attributes)) a.needsUpdate = true;
  }

  // ---- 드러난 겉의 높이 그림 ---- 큰 그늘과, 떨어지는 돌이 스치는 벽을 여기서 읽는다
  const deepG = new Float32Array(DX * DY), base = new Float32Array(DX * DY);
  function plumb(x0, y0, x1, y1) { const i0 = clamp(Math.floor((x0 + DM) / DS), 0, DX - 1), i1 = clamp(Math.ceil((x1 + DM) / DS), 0, DX - 1), j0 = clamp(Math.floor((y0 + DM) / DS), 0, DY - 1), j1 = clamp(Math.ceil((y1 + DM) / DS), 0, DY - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * DS - DM, y = j * DS - DM; deepG[j * DX + i] = base[j * DX + i] - (x > -EDGE && x < W + EDGE && y > -EDGE && y < H + EDGE ? R.depthAt(L, x, y) : 0); } }
  /** 장면 자리 (x, y)의 벽 겉 z */
  const wallZ = (x, y) => { const i = clamp((x + W / 2 + DM) / DS, 0, DX - 1.001), j = clamp((H / 2 - y + DM) / DS, 0, DY - 1.001), a = i | 0, b = j | 0, u = i - a, w = j - b, n = b * DX + a; return (deepG[n] * (1 - u) + deepG[n + 1] * u) * (1 - w) + (deepG[n + DX] * (1 - u) + deepG[n + DX + 1] * u) * w; };
  const RING = Array.from({ length: 16 }, (_, k) => { const a = (k >> 1) / 8 * Math.PI * 2 + (k & 1) * 0.39, r = k & 1 ? 0.10 : 0.04; return [Math.round(Math.cos(a) * r / DS), Math.round(Math.sin(a) * r / DS), 1 / r]; });
  /** 바위 속 자리 p(장면 자리 w)의 큰 그늘: 둘레가 얼마나 솟아 있나 */
  function gloom(p, w) { const i = Math.round((p[0] + DM) / DS), j = Math.round((p[1] + DM) / DS), z = w[2]; let s = 0; for (const [a, b, k] of RING) { const u = clamp(i + a, 0, DX - 1), v = clamp(j + b, 0, DY - 1), up = deepG[v * DX + u] - z; if (up > 0) s += Math.min(1.5, up * k); } return 1 - 0.68 * Math.min(1, s / 13); }

  /** 장면 자리 w가 지금 드러난 겉에서 얼마나 깊이 묻혔나 (m) */
  const sunk = (w) => Math.max(0, wallZ(w[0], w[1]) - w[2]);

  // ---- 겉 그림 ---- 칸마다 제가 맡은 점들을 한 번 찾아 두고, 바뀔 때마다 다시 칠한다
  const inks = new Map(), ubX = new Float32Array(CW * CH), ubY = new Float32Array(CW * CH);      // 점마다 굽이를 펴 본 자리 (이웃한 칸이 같은 점을 거듭 잰다)
  const flat = (o) => { if (o < 0 || o >= ubX.length || ubX[o] === ubX[o]) return; const i = o % CW, q = R.unbent(L, (i + 0.5) * MS - EDGE, ((o - i) / CW + 0.5) * MS - EDGE, 0); ubX[o] = q[0]; ubY[o] = q[1]; };
  function inkOf(id) {
    let q = inks.get(id); if (q) return q; const c = R.cellOf(L, id), f = c.F.find((e) => e.nb === R.FRONT); if (!f) { inks.set(id, q = { f: null }); return q; }
    const m = f.P.length, line = f.P.map((a, i) => { const b = f.P[(i + 1) % m], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1, s = (f.x - a[0]) * x + (f.y - a[1]) * y > 0 ? -1 / l : 1 / l; const nx = x * s, ny = y * s, p = a[1] * nx - a[0] * ny, q = b[1] * nx - b[0] * ny; return [nx, ny, (a[0] * x + a[1] * y) * s, p, q]; }), xs = f.P.map((v) => v[0]), ys = f.P.map((v) => v[1]), at = [], uv = [], e = 0.008;
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - e + EDGE) / MS)); j <= Math.min(CH - 1, Math.ceil((Math.max(...ys) + e + EDGE) / MS)); j++) for (let i = Math.max(0, Math.floor((Math.min(...xs) - e + EDGE) / MS)); i <= Math.min(CW - 1, Math.ceil((Math.max(...xs) + e + EDGE) / MS)); i++) { const o = j * CW + i; flat(o); const u = ubX[o], v = ubY[o]; if (line.every((l) => l[0] * u + l[1] * v <= l[2] + 1e-7)) { at.push(o); uv.push(u, v); } } for (const o of at) { flat(o - 1); flat(o + 1); flat(o - CW); flat(o + CW); }
    inks.set(id, q = { f, c, line, at: Int32Array.from(at), uv: Float32Array.from(uv), side: f.T.map((t) => c.F.find((h) => h.nb === t) || null) }); return q;
  }
  /** 맞닿은 면의 금: 들뜬 돌의 둘레는 들뜬 만큼 갈라져 보인다 */
  const split = (c, f) => { const i = up(c.id), j = up(f.nb), v = R.crackOf(L, c, f), k = i === j ? v : Math.max(v, 0.24 + 0.66 * Math.max(i ? hung.get(i).G.u : 0, j ? hung.get(j).G.u : 0)); return k < 0.05 ? 0 : k; };
  function ink(id) {
    const q = inkOf(id); if (!q.f) return; const gone = R.isGone(L, id), away = gone || up(id) > 0, n = q.line.length, T = q.f.T, hole = T.map((t) => t >= 0 && R.isGone(L, t)), off = T.map((t, i) => hole[i] || (t >= 0 && up(t) > 0)), g = q.side.map((h) => { return h && h.nb >= 0 && !gone && !R.isGone(L, h.nb) ? split(q.c, h) : 0; }); q.on = g.some((v) => v);
    // 변의 끝에서 이어지는 금이 얼마나 센가: 이어지지 않으면 끝이 가늘어지며 사라진다
    const on = (i, j) => { const a = T[i], b = T[j]; if (a < 0 || b < 0 || hole[i] || hole[j]) return g[i]; let m = g[j]; const c = R.cellOf(L, a), h = c.F.find((e) => e.nb === b); if (h) m = Math.max(m, split(c, h)); return Math.min(g[i], m); }, ends = g.map((v, i) => (v ? [on(i, (i + n - 1) % n), on(i, (i + 1) % n)] : null)), k1 = (v) => { const t = Math.min(1, v / 0.018); return t * (2 - t); };
    for (let k = 0; k < q.at.length; k++) {
      const u = q.uv[k * 2], v = q.uv[k * 2 + 1], o = q.at[k] * 4; let b = 9, e = 0.008, s = 0, best = 9, way = 0, w = -1;
      for (let i = 0; i < n; i++) { const l = q.line[i], d = Math.max(0, l[2] - l[0] * u - l[1] * v), t = l[0] * v - l[1] * u, z = Math.max(Math.min(l[3], l[4]) - t, t - Math.max(l[3], l[4]), 0); if (off[i] !== away && d < b) b = Math.min(b, z ? Math.hypot(d, z) : d); if (g[i] && z < 0.0015 && d < 0.008) { const h = ends[i], r = Math.min(h[0] + (g[i] - h[0]) * k1(Math.abs(t - l[3])), h[1] + (g[i] - h[1]) * k1(Math.abs(t - l[4]))), m = d - (0.0009 + 0.0019 * r + (r > 0.93 ? 0.0022 : 0)) * 0.64; if (r > 0.03 && m < best) { best = m; e = d; s = r; w = i; } } }      // 줄의 굵기는 셰이더(veinlook.js의 seamAt)와 같은 셈
      // 줄은 굽이를 편 자리에서 곧으니, 보이는 자리에서 얼마나 떨어졌고 어느 쪽인지는 그 점의 굽이만큼 고쳐 적는다
      if (w >= 0) { const l = q.line[w], c = q.at[k], a = Math.min(c + 1, ubX.length - 1), h = Math.max(c - 1, 0), y1 = Math.min(c + CW, ubX.length - 1), y0 = Math.max(c - CW, 0), gx = (l[0] * (ubX[a] - ubX[h]) + l[1] * (ubY[a] - ubY[h])) / (2 * MS), gy = (l[0] * (ubX[y1] - ubX[y0]) + l[1] * (ubY[y1] - ubY[y0])) / (2 * MS), m = Math.hypot(gx, gy); if (m > 0.2) { e = Math.min(0.008, e / m); way = Math.round((Math.atan2(gy, gx) / (Math.PI * 2) + 1) % 1 * 255); } else s = 0; }
      crackA[o] = e / 0.008 * 255; crackA[o + 1] = s * 255; crackA[o + 2] = clamp(0.5 + (away ? -1 : 1) * b / 0.016) * 255; crackA[o + 3] = way;
    }
  }
  // 금이 있는 칸은 막장을 세울 때 다 그린다. 성한 칸은 그릴 것이 없으니, 칠 때 느려지지 않게 맡은 점만 가운데부터 프레임마다 조금씩 찾아 둔다 (한꺼번에 찾으면 막장을 바꿀 때 화면이 멎는다)
  const spots = []; for (let y = -0.07; y < H + 0.07; y += 0.02) for (let x = -0.07; x < W + 0.07; x += 0.02) spots.push([x, y]); spots.sort((a, b) => Math.hypot(a[0] - W / 2, a[1] - H / 2) - Math.hypot(b[0] - W / 2, b[1] - H / 2)); let spot = spots.length;
  function fill(ms) { if (spot >= spots.length) return; const t = performance.now(); while (spot < spots.length && performance.now() - t < ms) inkOf(R.cellAt(L, ...spots[spot++], 0)); }
  /** 지금 상태대로 벽을 처음부터 세운다 */
  function build() {
    inks.clear(); ubX.fill(NaN); wu.fill(NaN); spot = 0; pend = null; for (let i = 0; i < crackA.length; i += 4) { crackA[i] = 255; crackA[i + 1] = 0; crackA[i + 2] = crackA[i + 3] = 255; } for (let j = 0, n = 0; j < DY; j++) for (let i = 0; i < DX; i++, n++) base[n] = relief(i * DS - DM, j * DS - DM); deepG.set(base);
    const gone = Object.keys(L.gone).map(Number), near = new Set(R.cracked(L)), hollow = new Set(); hung.clear(); slotOf.clear(); skins.clear(); slots.length = 0; for (let i = SLOTS - 1; i > 0; i--) slots.push(i); for (const id of hang(Object.keys(L.lean).map(Number))) { near.add(id); for (const f of R.cellOf(L, id).F) if (f.nb >= 0) near.add(f.nb); } for (const b of hung.values()) { b.p.set(b.next); b.to.set(b.next); b.next = null; pose(b); } skins.flush(true);
    if (gone.length) { plumb(-9, -9, 99, 99); for (const id of gone) { near.add(id); for (const f of R.cellOf(L, id).F) if (f.nb >= 0) near.add(f.nb); } } for (const id of near) if (R.cellOf(L, id).front) ink(id); crackT.needsUpdate = true;
    const Q = R.veinOf(L).cleft; if (Q) for (let z = Q.z - Q.c; z <= Q.z + Q.c; z += 0.02) for (let y = Q.y - Q.b - 0.12; y <= Q.y + Q.b + 0.12; y += 0.02) for (let x = Q.x - Q.a; x <= Q.x + Q.a; x += 0.02) { const id = R.cellAt(L, x, y, z); if (!hollow.has(id) && R.isGone(L, id)) hollow.add(id); }
    broken.set(L, { to: onScene, deep: gloom, sunk, up, lean: (i) => (i ? hung.get(i).G.u : 0), split, hollow, hung: slotOf.keys() });
  }
  /** 떨어진 칸 gone과 금이 자란 칸 grown의 둘레, ids가 든 들뜬 돌만 다시 세운다 */
  function patch(gone, grown, ids) {
    const moved = hang(ids), paint = new Set([...gone, ...grown]), fresh = new Set([...paint, ...moved]); for (const id of moved) { paint.add(id); for (const f of R.cellOf(L, id).F) if (f.nb >= 0) paint.add(f.nb); }
    let a = 9, b = 9, c = -9, d = -9; for (const id of gone) { const q = R.cellOf(L, id); a = Math.min(a, q.x); b = Math.min(b, q.y); c = Math.max(c, q.x); d = Math.max(d, q.y); for (const f of q.F) if (f.nb >= 0) { paint.add(f.nb); fresh.add(f.nb); } }
    if (gone.length) plumb(a - 0.09, b - 0.09, c + 0.09, d + 0.09); const more = new Set(paint); for (const id of grown) { const q = inks.get(id); if (q && q.f) for (const t of q.f.T) { const w = t >= 0 && inks.get(t); if (w && w.on) more.add(t); } } for (const id of more) if (R.cellOf(L, id).front) { ink(id); crackT.needsUpdate = true; }
    const m = gone.length ? 0.20 : -9, side = gone.length ? [...hung.values()].filter((o) => o.G.x > a - m && o.G.x < c + m && o.G.y > b - m && o.G.y < d + m).flatMap((o) => o.ids) : []; skins.flush(false); broken.update([...gone, ...moved, ...side], (e) => fresh.has(e.c.id) || moved.has(e.f.nb) || e.f.T.some((t) => moved.has(t)) || (e.f.x > a - m && e.f.x < c + m && e.f.y > b - m && e.f.y < d + m)); if (cave) cave.sync(); shade = 2;
  }
  let pend = null;
  /** 한 번 친 뒤: 떨어진 데부터 고치고, 새로 들뜬 돌은 다음 프레임에 잡는다 (맞는 프레임에 셈이 몰리지 않게) */
  function mend(r) { const gone = r.chunks.flatMap((h) => h.cells.map((c) => c.id)); patch(gone, r.grown, gone); pend = r.near; }
  /** (x, y)에 보이는 겉의 장면 z */
  function surfaceZ(x, y) { x = clamp(x, 0, W); y = clamp(y, 0, H); const t = R.topAt(L, x, y), z = relief(x, y) - t.d, b = hung.get(up(t.id)); return b ? z + b.p[5] + b.p[0] * (Y(y) - b.C[1]) - b.p[1] * (X(x) - b.C[0]) : z; }

  // ---- 들뜬 돌 ---- 한 몸마다: i 번호 · ids 칸 · C 제자리의 무게 가운데(장면) · p 지금 자세 [돌림 벡터 3, 가운데의 옮김 3] · v 그 빠르기 · to 가려는 자세 · next 비집을 때 갈 자세
  const SLIDE = 0.040, TILT = 0.27, hung = new Map(), slotOf = new Map(), slots = [], wu = new Float32Array(NV), wv = new Float32Array(NV), up = (id) => slotOf.get(id) || 0, tA = new THREE.Vector3(), tB = new THREE.Vector3(), tQ = new THREE.Quaternion();
  const quat = (p, q) => { const a = Math.hypot(p[0], p[1], p[2]); return a < 1e-7 ? q.identity() : q.setFromAxisAngle(tA.set(p[0] / a, p[1] / a, p[2] / a), a); };
  /** 한 몸 b가 지금 자세일 때, 제자리가 at인 점이 가 있을 자리 */
  const carry = (b, at) => tB.set(at[0] - b.C[0], at[1] - b.C[1], at[2] - b.C[2]).applyQuaternion(quat(b.p, tQ)).add(tA.set(b.C[0] + b.p[3], b.C[1] + b.p[4], b.C[2] + b.p[5]));
  function pose(b) { quat(b.p, tQ); lu.uPose.value[b.i * 2].set(tQ.x, tQ.y, tQ.z, tQ.w); carry(b, [0, 0, 0]); lu.uPose.value[b.i * 2 + 1].set(tB.x, tB.y, tB.z, 0); }
  /** 들뜬 정도만큼: 나오는 쪽으로 미끄러지고, 아직 붙은 자리를 축으로 기운다 */
  function leanTo(G, C) { const k = G.u ** 1.3, s = Math.min(SLIDE, Math.cbrt(G.vol) * 0.30) * k, a = TILT * k, h = onScene(G.at, [0, 0, 0]), w = [G.turn[0] * a, -G.turn[1] * a, -G.turn[2] * a], d = [C[0] - h[0], C[1] - h[1], C[2] - h[2]]; tB.set(...d).applyQuaternion(quat(w, tQ)); return [...w, tB.x - d[0] + G.way[0] * s, tB.y - d[1] - G.way[1] * s, tB.z - d[2] - G.way[2] * s]; }
  /** 성한 겉에서 그 한 몸의 몫: 벽의 세모를 그대로 오려 써서, 떼기 전과 똑같아 보인다 */
  function skinOf(ids, slot, edge) {
    const own = new Set(ids), V = [], bare = (n) => { if (wu[n] === wu[n]) return; const q = R.unbent(L, rk[n * 3], rk[n * 3 + 1], 0); wu[n] = q[0]; wv[n] = q[1]; }, low = (A, v) => { let i = 0; while (i < A.length - 2 && A[i + 1] <= v) i++; return i; };
    for (const id of ids) {
      const q = inkOf(id); if (!q.f) continue; const rim = q.line.filter((_, e) => !own.has(q.f.T[e])), xs = q.f.P.map((p) => p[0]), ys = q.f.P.map((p) => p[1]), i0 = low(GX, Math.min(...xs) - 0.012), i1 = low(GX, Math.max(...xs) + 0.012), j0 = low(GY, Math.min(...ys) - 0.012), j1 = low(GY, Math.max(...ys) + 0.012);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1; for (const t of (i + j) & 1 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) {
        t.forEach(bare); let P = t.map((n, k) => [wu[n], wv[n], k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0]); for (const l of q.line) { P = snip(P, l); if (P.length < 3) break; } if (P.length < 3) continue;
        const at = P.map((p) => { const mix = (A) => [0, 1, 2].map((k) => A[t[0] * 3 + k] * p[2] + A[t[1] * 3 + k] * p[3] + A[t[2] * 3 + k] * p[4]); let e = 1; for (const l of rim) e = Math.min(e, l[2] - l[0] * p[0] - l[1] * p[1]); if (e < 1e-6 && edge.length < 400) edge.push(mix(pos)); return [...mix(pos), ...mix(rk), ...mix(nor), ...mix(col), slot, e]; }); for (let k = 1; k < at.length - 1; k++) V.push(...at[0], ...at[k], ...at[k + 1]);
      } }
    }
    return Float32Array.from(V);
  }
  const HOLD = MOBILE ? 40 : 56;      // 따로 움직이는 돌의 수. 넘치면 가장 덜 들뜨고 먼 것부터 벽으로 돌려보낸다 (몇 mm라 눈에 띄지 않는다)
  const rank = (G) => G.u + 0.5 * Math.exp(-Math.hypot(pry.x - X(G.x), pry.y - Y(G.y)) / 0.3), least = () => { let w = null, m = 9; for (const b of hung.values()) { const r = rank(b.G); if (r < m) { m = r; w = b; } } return w; };
  function shut(b, moved) { hung.delete(b.i); slots.push(b.i); skins.drop(b.i); for (const id of b.ids) { slotOf.delete(id); moved.add(id); } }
  const late = (b) => Math.max(1e-3, pry.t - time) + Math.max(0, Math.hypot(pry.x - b.C[0], pry.y - b.C[1]) - b.r) * 0.35;
  /** ids 칸들이 든 들뜬 한 몸을 다시 잡는다. 번호가 바뀐 칸들을 돌려준다. 갈라져 나온 것은 앞선 한 몸의 자세를 물려받는다 */
  function hang(ids) {
    ids = [...ids]; for (const i of new Set(ids.map(up))) if (i) ids.push(...hung.get(i).ids); const moved = new Set(), old = new Set(), list = R.leaning(L, ids).filter((G) => G.u > 0.08).sort((a, b) => rank(b) - rank(a)).map((G) => { const n = new Map(); for (const c of G.cells) { const i = up(c.id); if (i) n.set(i, (n.get(i) || 0) + 1); } let from = null, m = 0; for (const [i, k] of n) if (k > m) { m = k; from = hung.get(i); } return { G, from, same: from && m === G.cells.length && from.ids.length === m }; }), stay = new Set(list.filter((e) => e.same).map((e) => e.from));
    for (const id of ids) { const b = hung.get(up(id)); if (b && !stay.has(b)) old.add(b); } for (const b of old) shut(b, moved);
    for (const { G, from, same } of list) {
      if (same) { if (hung.get(from.i) !== from) continue; from.du = (from.next ? from.du : 0) + G.u - from.G.u; if (from.du > 0.04) for (const c of G.cells) moved.add(c.id); from.G = G; from.next = leanTo(G, from.C); from.wait = late(from); continue; } if (hung.size >= HOLD) { const w = least(); if (rank(w.G) >= rank(G)) continue; shut(w, moved); }
      const b = { i: slots.pop(), ids: G.cells.map((c) => c.id), G, C: onScene([G.x, G.y, G.z], [0, 0, 0]), r: Math.cbrt(G.vol) * 0.62, p: new Float64Array(6), v: new Float64Array(6), to: new Float64Array(6), next: null, du: G.u - (from ? from.G.u : 0), wait: 0, leak: 0, rest: true, edge: [] }; const V = skinOf(b.ids, b.i, b.edge); let ok = skins.put(b.i, V); while (!ok) { const w = least(); if (!w || rank(w.G) >= rank(G)) break; shut(w, moved); ok = skins.put(b.i, V); } if (!ok) { slots.push(b.i); continue; }
      if (from) { for (const k of ['p', 'to']) { const f = { ...from, p: from[k] }; carry(f, b.C); b[k].set([from[k][0], from[k][1], from[k][2], tB.x - b.C[0], tB.y - b.C[1], tB.z - b.C[2]]); } const w = from.v, x = b.C[0] - from.C[0], y = b.C[1] - from.C[1], z = b.C[2] - from.C[2]; b.v.set([w[0], w[1], w[2], w[3] + w[1] * z - w[2] * y, w[4] + w[2] * x - w[0] * z, w[5] + w[0] * y - w[1] * x]); b.rest = from.rest; } else b.young = true; b.next = leanTo(G, b.C); b.wait = late(b); hung.set(b.i, b); for (const id of b.ids) { slotOf.set(id, b.i); moved.add(id); } pose(b);
    }
    return moved;
  }
  const QUICK = 50, CALM = 0.19, pry = { t: 0, x: 0, y: 0 }; let onBudge = null;      // 덜컥거리는 빠르기(rad/s)와 잦아드는 정도
  let blow = null;
  /** 맞은 뒤: 가까운 돌일수록, 많이 들뜬 돌일수록 크게 울린다. young = 이번에 처음 들뜬 돌만 */
  function rattle(r, young) {
    const hx = X(r.x), hy = Y(r.y); for (const b of hung.values()) {
      if (young && !b.young) continue; const dx = hx - b.C[0], dy = hy - b.C[1], l = Math.hypot(dx, dy), a = 1 - Math.exp(-r.power * Math.exp(-Math.max(0, l - b.r) / 0.13) * (0.3 + 1.4 * b.G.u) / (1 + b.G.kg * 0.05)), m = Math.max(b.r, l), n = (k) => (Math.random() - 0.5) * k; b.young = false; if (a < 0.03) continue;
      const v = b.v; v[0] += (-dy / m * 5 + n(4)) * a; v[1] += (dx / m * 5 + n(4)) * a; v[2] += n(9) * a; v[3] += (n(0.4) - dx / m * 0.5) * a; v[4] += (n(0.4) - dy / m * 0.5) * a; v[5] -= 0.45 * a; b.rest = false;      // 끝이 박히며 둘레를 밀어 벌린다
    }
  }
  function stepHung(dt) {
    for (const b of hung.values()) {
      if (b.next && (b.wait -= dt) <= 0) { b.to.set(b.next); b.next = null; b.wait = 0; b.rest = false; if (b.du > 0.015) { b.leak = Math.max(b.leak, 0.25 + 1.1 * b.G.u); if (onBudge) onBudge(b.G.kg, b.G.u, b.du); } }
      // 벌어진 틈에서 부스러기가 흘러내리다 그친다
      if (b.leak > 0) { b.leak -= dt; if (b.edge.length && Math.random() < dt * (4 + 20 * b.G.u)) { carry(b, b.edge[Math.floor(Math.random() * b.edge.length)]); scrap(tB.x, tB.y, tB.z, 1, 0.10, HOSTS[host()].color, 0.35 + 0.35 * Math.random()); } }
      if (b.rest) continue; const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, { p, v, to } = b; let e = 0; for (let s = 0; s < n; s++) for (let i = 0; i < 6; i++) { v[i] += ((to[i] - p[i]) * QUICK * QUICK - 2 * CALM * QUICK * v[i]) * h; p[i] += v[i] * h; } for (let i = 0; i < 6; i++) e = Math.max(e, (Math.abs(to[i] - p[i]) + Math.abs(v[i]) / QUICK) * (i < 3 ? 0.1 : 1)); if (e < 0.00008) { p.set(to); v.fill(0); b.rest = true; } pose(b); shade = 2;
    }
  }

  // ---- 석영 틈 ---- 뒷벽 그물과 결정. 앞을 덮은 바위가 떨어지면 벽에 구멍이 뚫려 보인다
  let cave = null; const inCave = new THREE.Group(); scene.add(inCave);
  const dullQ = new THREE.MeshPhysicalMaterial({ color: 0xa3adb3, roughness: 0.34, metalness: 0, envMapIntensity: 0.9, transparent: true, opacity: 0.93, flatShading: true });
  // 결정은 화면이 밝아도 하얗게 날아가지 않게 누른다
  const quartzM = gemMat('crystal'); { const f = quartzM.onBeforeCompile; quartzM.onBeforeCompile = (sh) => { f(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= 1.05;\n#include <opaque_fragment>'); }; quartzM.customProgramCacheKey = () => 'lodegem'; }
  /** 부러지고 남은 밑동: 여섯 모는 그대로이고, 부러진 면은 비스듬하고 울퉁불퉁하다 */
  function stubOf(c, lop, seed) {
    const r = rng(seed), h = c.len * R.STUB, a = r() * 6.283, v = [], put = (x, z, k) => [x, h * (1 + 0.40 * (x * Math.cos(a) + z * Math.sin(a)) / c.r + (r() - 0.5) * k), z], at = (m, k) => { const t = m * Math.PI / 3 + 0.2, d = c.r * (m % 2 ? 1 : 0.86) * lop[m] * k; return [Math.cos(t) * d, Math.sin(t) * d]; }, tri = (A, B, C) => { const up = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]) > 0; v.push(...A, ...(up ? B : C), ...(up ? C : B)); };
    const lo = [0, 1, 2, 3, 4, 5].map((m) => { const q = at(m, 1.02); return [q[0], -0.008, q[1]]; }), hi = lo.map((_, m) => put(...at(m, 0.97), 0.45)), mid = lo.map((_, m) => { const t = (m + 0.3 + r() * 0.4) * Math.PI / 3 + 0.2, d = c.r * (0.30 + r() * 0.35); return put(Math.cos(t) * d, Math.sin(t) * d, 0.7); }), top = put(0, 0, 0.5);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; v.push(...lo[i], ...hi[i], ...hi[j], ...lo[i], ...hi[j], ...lo[j]); tri(mid[i], hi[j], hi[i]); tri(mid[i], mid[j], hi[j]); tri(top, mid[j], mid[i]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.translate(0, -h / 2, 0); g.computeVertexNormals(); const m = new THREE.Mesh(g, dullQ); m.position.y = h / 2; m.castShadow = true; return m;
  }
  const crackM = new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  function buildCave(Q) {
    // 빈 데를 빙 둘러싼 벽: 뒷벽 → 가장자리 → 앞벽. 규칙의 틈(cleftAt)보다 조금 안쪽으로 울퉁불퉁 나와, 도려낸 바위와의 사이가 벌어지지 않는다
    const RN = 12, TN = 40, P = [], tris = [], rg = facets(hash(L.seed, 77), 0.07, 1), deep = (x, y) => ((x - Q.x) / Q.a) ** 2 + ((y - Q.y - Q.tilt * (x - Q.x)) / Q.b) ** 2, rim = Math.sqrt(1 - (0.0205 / Q.c) ** (1 / 0.36)), row = [...Array.from({ length: RN + 1 }, (_, i) => [i, 1]), ...Array.from({ length: RN + 1 }, (_, i) => [RN - i, -1])];
    row.forEach(([i, s], k) => { for (let j = 0; j <= TN; j++) { const r = Math.sin(i / RN * Math.PI / 2) * rim, a = (j % TN + (i & 1) * 0.5) / TN * Math.PI * 2, x = Q.x + Q.a * r * Math.cos(a), y = Q.y + Q.tilt * Q.a * r * Math.cos(a) + Q.b * r * Math.sin(a), v = P.length, h = Q.c * (1 - r * r) ** 0.36, o = 1 + 0.004 * r / Q.b; P.push([Q.x + (x - Q.x) * o, Q.y + (y - Q.y) * o, Q.z + s * (h + 0.004 * (1 - r)), x, y, Q.z + s * (h - (0.002 + 0.013 * (0.5 + rg(x + (s < 0 ? 5 : 0), y))) * (1 - r * r))]); if (k < row.length - 1 && j < TN) tris.push([v, v + 1, v + TN + 1], [v + 1, v + TN + 2, v + TN + 1]); } });
    const parts = carve(L, tris.filter((t) => new Set(t.map((k) => P[k].map((u) => u.toFixed(6)).join())).size > 2).map((t) => t.map((k) => P[k]))), cells = [], heart = onScene([Q.x, Q.y, Q.z], [0, 0, 0]); let n = 0; for (const [id, ps] of parts) { const m = ps.reduce((s, p) => s + (p.length - 2) * 3, 0); cells.push({ id, at: n, n: m, off: false, up: 0 }); n += m; }
    const A = new Float32Array(n * WID), ib = new THREE.InterleavedBuffer(A, WID), g = new THREE.BufferGeometry(); let v = 0; for (const [q, m, o] of [['position', 3, 0], ['aRk', 3, 3], ['normal', 3, 6], ['aMix', 4, 9]]) g.setAttribute(q, new THREE.InterleavedBufferAttribute(ib, m, o));
    for (const ps of parts.values()) for (const p of ps) for (let i = 1; i < p.length - 1; i++) { let t = [p[0], p[i], p[i + 1]], w = t.map((u) => onScene(u, [0, 0, 0])); vA.set(w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]); vB.set(w[2][0] - w[0][0], w[2][1] - w[0][1], w[2][2] - w[0][2]); vA.cross(vB).normalize(); if (vA.x * (heart[0] - w[0][0]) + vA.y * (heart[1] - w[0][1]) + vA.z * (heart[2] - w[0][2]) < 0) { t = [t[0], t[2], t[1]]; w = [w[0], w[2], w[1]]; vA.negate(); } for (let k = 0; k < 3; k++, v++) A.set([...w[k], ...t[k], vA.x, vA.y, vA.z, 0.46 - 0.34 * Math.min(1, deep(t[k][0], t[k][1])), 2, 1, 0], v * WID); }
    const m = new THREE.Mesh(g, cutM); m.receiveShadow = true; m.frustumCulled = false; inCave.add(m); const gems = [];
    L.crystals.forEach((c, i) => {
      const q = new THREE.Group(), len = c.len / (3.6 * c.r), body = new THREE.Mesh(gemGeo('crystal', c.r, len, L.seed % 997 + i * 7), quartzM), ax = new THREE.Vector3(c.ax, -c.ay, -c.az); body.position.y = c.len / 2 - 0.008; body.castShadow = true; q.add(body); q.position.set(X(c.x), Y(c.y), relief(c.x, c.y) - c.z); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); inCave.add(q);
      // 금: 여섯 면을 돌아가며 갈라진 가는 줄 (gemGeo와 같은 씨앗이라 면에 꼭 붙는다)
      const q0 = rng((L.seed % 997 + i * 7) * 97 + 13), lop = Array.from({ length: 6 }, () => 0.90 + q0() * 0.20), cr = [0.60, 0.34, 0.78].map((u, k) => {
        const r = rng(hash(L.seed, i, k, 5)), v = [], ix = [], tl = (r() - 0.5) * 1.6, ph = r() * 6.283; for (let a = 0; a <= 12; a++) { const e = (a >> 1) % 6, f = (e + 1) % 6, p = (m) => { const w = m * Math.PI / 3 + 0.2, d = c.r * (0.94 + 0.06 * u) * (m % 2 ? 1 : 0.86) * lop[m] * 1.012; return [Math.cos(w) * d, Math.sin(w) * d]; }, s = p(e), t = a & 1 ? p(f) : s, y = c.len * u + c.r * (Math.sin(a % 12 / 12 * 6.283 + ph) * tl + (hash(L.seed, i, k, a % 12) % 100 / 100 - 0.5) * 0.7), w = 0.0006 + 0.0010 * r(); v.push((s[0] + t[0]) / 2, y - w, (s[1] + t[1]) / 2, (s[0] + t[0]) / 2, y + w, (s[1] + t[1]) / 2); if (a < 12) ix.push(a * 2, a * 2 + 1, a * 2 + 2, a * 2 + 2, a * 2 + 1, a * 2 + 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); const f = new THREE.Mesh(g, crackM); f.visible = false; q.add(f); return f;
      });
      gems.push({ q, body, cr, c, lop, stub: null, home: q.position.clone(), turn: q.quaternion.clone(), side: Math.abs(ax.y) > 0.96 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(ax.z, 0, -ax.x).normalize(), ax, t: -1, jolt: 0, lean: 0 });
    });
    // 밑동을 문 돌: 두드릴 때마다 하나씩 떨어져 나간다. 다 떨어지면 결정이 빠진다
    const backZ = (x, y) => { const q = Math.min(0.99, deep(x, y)); return Q.z + Q.c * (1 - q) ** 0.36 - (0.002 + 0.013 * (0.5 + rg(x, y))) * (1 - q); }, need = L.crystals.map((c) => Math.ceil(R.gripOf(c) - 1e-6)), grips = new THREE.InstancedMesh(scrapGeo, scrapM, need.reduce((s, v) => s + v, 0)), rs = rng(hash(L.seed, 91)), hc = HOSTS[host()].color; let gk = 0; grips.castShadow = false; grips.receiveShadow = true; grips.frustumCulled = false; inCave.add(grips);
    gems.forEach((w, i) => { const c = w.c; w.teeth = Array.from({ length: need[i] }, (_, j) => { const a = (j + 0.5 + (rs() - 0.5) * 0.5) / need[i] * 6.283, ux = Math.cos(a), uy = Math.sin(a), d = c.r * (1.06 + rs() * 0.16) / Math.sqrt(1 - Math.min(0.85, (ux * c.ax + uy * c.ay) ** 2)), x = c.x + ux * d, y = c.y + uy * d, o = onScene([x, y, Math.min(backZ(x, y), c.z + c.r) - c.r * 0.12], [0, 0, 0]), s = Math.max(0.0032, c.r * (0.44 + rs() * 0.24)); mA.compose(vA.fromArray(o), qA.setFromEuler(new THREE.Euler(rs() * 6, rs() * 6, rs() * 6)), vB.set(s, s * 0.85, s)); grips.setMatrixAt(gk, mA); grips.setColorAt(gk, cA.set(hc).multiplyScalar(0.34 + rs() * 0.26)); return { k: gk++, o, x, y, s, on: true }; }); });
    /** 떨어진 만큼 밑동의 돌을 치운다. 두드린 자리에 가까운 것부터 */
    const shed = (w, p) => { const c = w.c, left = c.st & 1 ? 0 : w.teeth.length - Math.floor((c.root || 0) * R.gripOf(c) + 1e-6), out = []; for (;;) { const on = w.teeth.filter((t) => t.on); if (on.length <= left) break; const t = p ? on.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a)) : on[0]; t.on = false; grips.setMatrixAt(t.k, mA.makeScale(0, 0, 0)); out.push(t); } if (out.length) grips.instanceMatrix.needsUpdate = true; return out; };
    gems.forEach((w) => shed(w));
    return { gems, shed, sync() {
      for (const e of cells) { if (e.off) continue; if (R.isGone(L, e.id)) { e.off = true; A.fill(0, e.at * WID, (e.at + e.n) * WID); ib.needsUpdate = true; } else if (e.up !== up(e.id)) { e.up = up(e.id); for (let v = e.at; v < e.at + e.n; v++) A[v * WID + 10] = 2 + 4 * e.up; ib.needsUpdate = true; } }
      gems.forEach((w, i) => { const c = L.crystals[i]; w.cr[0].visible = c.st === 0 && c.crack > 0.02; w.cr[1].visible = c.st === 0 && c.crack > 0.4; w.cr[2].visible = c.st === 0 && c.crack > 0.7; if (c.st > 1) w.body.visible = false; if (c.st === 2 && !w.stub) w.q.add(w.stub = stubOf(c, w.lop, hash(L.seed, i, 6))); });
    } };
  }
  const drop = (g) => g.traverse((m) => { if (m.isInstancedMesh) m.dispose(); if (m.geometry && m !== wall && m.geometry !== scrapGeo) m.geometry.dispose(); });

  // ---- 발밑 더미 ---- 막장마다 하나. 높이 그림(5cm 칸)이 비탈을 이루고, 돌은 그 위에 얹힌다. 다 차면 맨 먼저 떨어져 밑에 묻힌 것부터 자리를 물려준다
  const ROOM = MOBILE ? 120000 : 200000, HX = 65, HZ = 27, HS = 0.05, hx = (i) => (i - (HX - 1) / 2) * HS, hz = (j) => j * HS - 0.02;
  const scrapGeo = brokenGeo(311, { detail: 1, cuts: 8, sx: 1.1, sy: 0.7, sz: 0.9, rough: 0.05, min: 0.5 }), scrapM = new THREE.MeshStandardMaterial({ roughness: 1, color: 0xffffff }), MAXS = MOBILE ? 260 : 480;
  function newPile() {
    const A = new Float32Array(ROOM * WID), [g, ib] = stoneGeo(A), m = new THREE.Mesh(g, stoneM), h = new Float32Array(HX * HZ), s = new THREE.InstancedMesh(scrapGeo, scrapM, MAXS), grp = new THREE.Group(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.castShadow = !MOBILE; s.receiveShadow = true; s.frustumCulled = false; for (let i = 0; i < MAXS; i++) { s.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); s.setColorAt(i, new THREE.Color(1, 1, 1)); } grp.add(m, s); scene.add(grp);
    g.setDrawRange(0, 0); return { A, g, ib, h, s, grp, at: 0, top: 0, kept: [], sn: 0, bits: [], shards: [] };
  }
  function stoneGeo(A) { const g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(A, WID); for (const [n, s, o] of [['position', 3, 0], ['aRk', 3, 3], ['normal', 3, 6], ['aMix', 4, 9]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, s, o)); return [g, ib]; }
  const groundY = (p, x, z) => { const i = clamp((x / HS) + (HX - 1) / 2, 0, HX - 1.001), j = clamp((z + 0.02) / HS, 0, HZ - 1.001), a = Math.floor(i), b = Math.floor(j), u = i - a, w = j - b, h = p.h; return FLOOR + (h[b * HX + a] * (1 - u) + h[b * HX + a + 1] * u) * (1 - w) + (h[(b + 1) * HX + a] * (1 - u) + h[(b + 1) * HX + a + 1] * u) * w; };
  function heap(p, x, z, vol, r) {      // 부피만큼 돋우고, 비탈이 가파르면 옆으로 흘린다 (멈춤각 37도쯤)
    const R0 = Math.max(0.07, r * 1.1), w = []; let s = 0; for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) { const d = Math.hypot(hx(i) - x, hz(j) - z); if (d < R0) { const k = 1 - d / R0; w.push([j * HX + i, k]); s += k; } } for (const [n, k] of w) p.h[n] += vol / (HS * HS) * k / s;
    for (let t = 0; t < 14; t++) { let any = false; for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) { const n = j * HX + i; if (p.h[n] < 0.004) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= HX || v >= HZ) continue; const m = v * HX + u, d = p.h[n] - p.h[m] - HS * 0.72; if (d > 0.002) { p.h[n] -= d * 0.25; p.h[m] += d * 0.25; any = true; } } } if (!any) break; }
    const top = DROP - 0.05; for (let i = 0; i < p.h.length; i++) if (p.h[i] > top) p.h[i] = top;
  }
  const bodies = [], vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), mA = new THREE.Matrix4(), cA = new THREE.Color();
  let pile = null, shade = 2;
  const toneOf = (c) => 0.86 + (hash(c.id, 5) & 255) / 255 * 0.24;
  /** 덩어리 하나를 떨어뜨린다. (hx, hy) = 맞은 자리: 앞으로 튀어나오며 그 반대쪽으로 비킨다 */
  function release(h, power, delay, hx, hy, was) {
    const s = stoneOf(L, h, onScene, toneOf), [g] = stoneGeo(s.A), m = new THREE.Mesh(g, stoneM), k = 1 / (1 + h.kg * 0.16), rn = (a) => (Math.random() - 0.5) * a, dx = h.x - hx, dy = hy - h.y, l = Math.hypot(dx, dy) || 1;
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.fromArray(s.at); scene.add(m);
    const b = newBody(hullOf(s.pts), s.at, [dx / l * 0.35 * k + rn(0.3), 0.10 + power * 0.35 * k + Math.max(0, dy / l) * 0.2, (0.45 + power * 0.75) * k + 0.22 + Math.random() * 0.25], [(1.0 + Math.random() * 2.6) * k, rn(3.4) * k, rn(3.4) * k]);
    // 들떠 있던 돌은 기울어 있던 그 자세에서, 기울던 쪽으로 마저 넘어간다
    if (was) { const t = was.G.turn, w = (1.4 + Math.random() * 1.8) * (0.4 + 0.6 * k); carry(was, s.at).toArray(b.x); quat(was.p, qA).toArray(b.q); b.w = [t[0] * w + rn(1.2) * k, -t[1] * w + rn(1.2) * k, -t[2] * w + rn(1.2) * k]; b.v[1] *= 0.5; m.position.fromArray(b.x); m.quaternion.fromArray(b.q); }
    bodies.push({ m, s, kg: h.kg, r: h.r, pile, wait: delay, b });
  }
  let onLand = null;
  function stepBodies(dt) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const e = bodies[i], b = e.b; if (e.wait > 0) { e.wait -= dt; continue; } shade = 2; stepBody(b, dt, (x, z) => groundY(e.pile, x, z), wallZ, 1.12); e.m.position.fromArray(b.x); e.m.quaternion.fromArray(b.q); if (b.hit > 0.6 && onLand) onLand(e, b.hit); if (b.done) { settle(e); bodies.splice(i, 1); }
    }
  }
  /** 멎은 돌을 더미에 옮겨 적는다 */
  function settle(e) {
    const p = e.pile, { A, n } = e.s, b = e.b; if (p.at + n > ROOM) { p.A.fill(0, p.at * WID, p.top * WID); p.ib.addUpdateRange(p.at * WID, (p.top - p.at) * WID); while (p.kept.length && p.kept[0][0] >= p.at) p.kept.shift(); p.at = 0; }
    while (p.kept.length && p.kept[0][0] < p.at + n && p.kept[0][0] + p.kept[0][1] > p.at) { const [a, c] = p.kept.shift(); p.A.fill(0, a * WID, (a + c) * WID); p.ib.addUpdateRange(a * WID, c * WID); }
    qA.fromArray(b.q); for (let v = 0, o = p.at * WID; v < n; v++, o += WID) { const i = v * WID; vA.fromArray(A, i).applyQuaternion(qA); p.A[o] = vA.x + b.x[0]; p.A[o + 1] = vA.y + b.x[1]; p.A[o + 2] = vA.z + b.x[2]; vA.fromArray(A, i + 6).applyQuaternion(qA).toArray(p.A, o + 6); for (let q = 3; q < 6; q++) p.A[o + q] = A[i + q]; for (let q = 9; q < WID; q++) p.A[o + q] = A[i + q]; }
    p.ib.addUpdateRange(p.at * WID, n * WID); p.ib.needsUpdate = true; p.kept.push([p.at, n]); p.at += n; p.top = Math.max(p.top, p.at); p.g.setDrawRange(0, p.top); heap(p, b.x[0], b.x[2], e.kg / 2650 * 1.35, e.r); scene.remove(e.m); e.m.geometry.dispose(); shade = 2;
  }

  // ---- 부스러기·먼지·불똥 ----
  function scrap(x, y, z, n, power, color, size = 1) { const p = pile; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = Math.random(), k = p.sn++ % MAXS; p.bits = p.bits.filter((b) => b.k !== k); p.bits.push({ k, x: x + (Math.random() - 0.5) * 0.04, y: y + (Math.random() - 0.5) * 0.04, z: z + 0.01, vx: Math.cos(a) * 1.0 * power * v, vy: (0.1 + Math.random() * 1.1) * power, vz: (0.3 + Math.random() * 1.2) * power, s: (0.0035 + Math.random() ** 2 * 0.0115) * size, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0)), w: 6 + Math.random() * 10 }); p.s.setColorAt(k, cA.set(color).multiplyScalar(0.55 + Math.random() * 0.4)); } p.s.instanceColor.needsUpdate = true; }
  function stepScrap(dt) { for (const p of Object.values(piles)) { if (!p.bits.length) continue; for (let i = p.bits.length - 1; i >= 0; i--) { const b = p.bits[i]; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.max(0.03, b.z + b.vz * dt); const g = groundY(p, b.x, b.z) + b.s * 0.5; qA.setFromAxisAngle(vA.set(0.7, 0.2, 0.7), b.w * dt); b.q.multiply(qA); if (b.y < g) { b.y = g; if (b.vy < -0.8) { b.vy *= -0.25; b.vx *= 0.5; b.vz *= 0.5; } else p.bits.splice(i, 1); } mA.compose(vA.set(b.x, b.y, b.z), b.q, vB.setScalar(b.s)); p.s.setMatrixAt(b.k, mA); } p.s.instanceMatrix.needsUpdate = true; } }
  const smoke = [1, 2, 3].map((sd) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = rng(sd * 97); for (let k = 0; k < 46; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 34, q = 9 + r() * 20, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, l = 190 + r() * 65 | 0, G = g.createRadialGradient(x, y, 0, x, y, q); G.addColorStop(0, `rgba(${l},${l},${l},${0.10 + r() * 0.12})`); G.addColorStop(1, `rgba(${l},${l},${l},0)`); g.fillStyle = G; g.fillRect(0, 0, 128, 128); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
  const dust = Array.from({ length: 14 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke[i % 3], transparent: true, opacity: 0, depthWrite: false })); s.visible = false; s.userData = { t: 1, max: 1 }; scene.add(s); return s; }); let dustN = 0;
  function puff(x, y, z, n, size, o = 0.34, fall = 0.04) { for (let i = 0; i < n; i++) { const s = dust[dustN++ % dust.length], u = s.userData; s.visible = true; s.position.set(x + (Math.random() - 0.5) * 0.12, y + (Math.random() - 0.5) * 0.10, z + 0.06); s.material.rotation = Math.random() * 6.28; s.material.color.set(HOSTS[host()].color).multiplyScalar(0.72); Object.assign(u, { t: 0, max: 0.9 + Math.random() * 0.8, size: size * (0.8 + Math.random() * 0.5), o, vx: (Math.random() - 0.5) * 0.2, vy: fall * (0.6 + Math.random()), rot: (Math.random() - 0.5) * 0.8 }); } }
  function stepDust(dt) { for (const s of dust) { if (!s.visible) continue; const u = s.userData; u.t += dt; const k = u.t / u.max; if (k >= 1) { s.visible = false; continue; } s.position.x += u.vx * dt; s.position.y += u.vy * dt; s.position.z += dt * 0.10; s.material.rotation += u.rot * dt; s.scale.setScalar(u.size * (0.45 + 0.75 * Math.sqrt(k))); s.material.opacity = u.o * Math.min(1, k * 8) * (1 - k) ** 1.4; } }
  // 불똥: 석영처럼 쇠보다 단단한 것을 칠 때만 (날아가는 쪽으로 누운 가는 줄)
  const MAXF = 120, flT = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d'), G = g.createLinearGradient(0, 0, 64, 0); G.addColorStop(0, 'rgba(255,255,255,0)'); G.addColorStop(0.55, 'rgba(255,255,255,.55)'); G.addColorStop(0.92, 'rgba(255,255,255,1)'); G.addColorStop(1, 'rgba(255,255,255,.6)'); g.fillStyle = G; g.fillRect(0, 2, 64, 4); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const flM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: flT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }), MAXF), FL = []; for (let i = 0; i < MAXF; i++) flM.setColorAt(i, cA.set(0xffffff)); flM.frustumCulled = false; flM.renderOrder = 12; flM.count = 0; scene.add(flM);
  function flint(x, y, z, n, power) { for (let i = 0; i < n; i++) { if (FL.length >= MAXF) FL.shift(); const a = Math.PI * (0.55 + Math.random() * 1.1) + (Math.random() < 0.25 ? Math.PI : 0), v = (2 + Math.random() * 4.5) * (0.6 + power * 0.6), l = 0.25 + Math.random() * 0.5; FL.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 + 1.2, vz: 0.6 + Math.random() * 2, l, m: l, w: 0.006 + Math.random() * 0.005 }); } }
  function stepFlint(dt) { for (const p of FL) { p.vy -= 9 * dt; p.vx *= 1 - dt * 0.6; p.vz *= 1 - dt * 0.6; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.l -= dt; } for (let i = FL.length - 1; i >= 0; i--) if (FL[i].l <= 0) FL.splice(i, 1); flM.count = FL.length; FL.forEach((p, i) => { const s = Math.hypot(p.vx, p.vy), len = 0.012 + s * 0.015, t = p.l / p.m, h = 0.5 + 1.3 * t; qA.setFromAxisAngle(vA.set(0, 0, 1), Math.atan2(p.vy, p.vx)); mA.compose(vB.set(p.x - p.vx / (s || 1) * len * 0.5, p.y - p.vy / (s || 1) * len * 0.5, p.z), qA, vC.set(len, p.w * (0.4 + 0.6 * t), 1)); flM.setMatrixAt(i, mA); flM.setColorAt(i, cA.setRGB(h * 1.4, h * (0.38 + 0.5 * t), h * (0.05 + 0.25 * t * t))); }); if (FL.length) { flM.instanceMatrix.needsUpdate = true; flM.instanceColor.needsUpdate = true; } }

  // ---- 둘레 ---- 바닥, 양옆 동발과 도리, 결정을 놓을 가죽 깔개
  const floorM = TP('mud', 0xb0a596, 0.55, { envMapIntensity: 0.2 }, 0.8), woodM = TP('cutwood', 0xa8957c, 0.9, { envMapIntensity: 0.3 }, 0.8);
  { const g = new THREE.PlaneGeometry(6, 3.4, 60, 34); g.rotateX(-Math.PI / 2); g.translate(0, 0, 1.35); const p = g.attributes.position, b = facets(9, 0.30, 0.05), s = facets(10, 0.09, 0.012); for (let i = 0; i < p.count; i++) p.setY(i, FLOOR + b(p.getX(i) + W / 2, p.getZ(i)) + s(p.getX(i) + W / 2, p.getZ(i)) - 0.012); g.computeVertexNormals(); const f = new THREE.Mesh(g, floorM); f.receiveShadow = true; scene.add(f); }
  { const log = (len, r, seed) => { const g = new THREE.CylinderGeometry(r * 0.94, r * 1.04, len, 12, 6), p = g.attributes.position, q = rng(seed), o = Array.from({ length: 12 }, () => 0.94 + q() * 0.12); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = o[(Math.round(a / 6.2832 * 12) + 12) % 12], b = Math.sin(p.getY(i) * 2.1 + seed) * 0.014; p.setX(i, p.getX(i) * k + b); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); const m = new THREE.Mesh(g, woodM); m.castShadow = m.receiveShadow = true; return m; };
    for (const s of [-1, 1]) { const m = log(H + DROP + 0.42, 0.088, 3 + s); m.position.set(s * (W / 2 + 0.17), FLOOR + (H + DROP + 0.42) / 2, 0.20); m.rotation.z = s * 0.035; scene.add(m); } const b = log(W + 0.9, 0.095, 8); b.rotation.z = Math.PI / 2; b.position.set(0, H / 2 + 0.40, 0.21); scene.add(b); }
  // 가죽 깔개: 가장자리가 들쭉날쭉하고 군데군데 울었다
  const cloth = (() => { const g = new THREE.PlaneGeometry(1, 1, 26, 16), p = g.attributes.position, b = facets(21, 0.10, 0.022), e = facets(23, 0.55, 0.30); for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) * 2, a = Math.atan2(v, u), q = Math.max(Math.abs(u), Math.abs(v)), l = Math.hypot(u, v) || 1, k = q * lerp(1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)), 0.80), 1, 0.35) * (1 + e(1 + Math.cos(a) * 0.5, 0.75 + Math.sin(a) * 0.5)), x = u / l * k * 0.33, y = v / l * k * 0.19; p.setXYZ(i, x, y, 0.010 + b(x + 1, y + 0.5) * (1 - q * 0.4) + 0.010 * q ** 4 * (1 + Math.sin(a * 5))); } g.rotateX(-Math.PI / 2); g.computeVertexNormals(); const m = new THREE.Mesh(g, TP('leather', 0xffffff, 1.6, { side: THREE.DoubleSide, envMapIntensity: 0.25 }, 0.6)); m.material.color.setRGB(1.25, 2.5, 5.2); m.position.set(0.05, FLOOR + 0.012, 1.30); m.rotation.y = 0.10; m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); return m; })();

  // ---- 연장 ---- 바위 굴곡에 가리지 않게 깊이를 지우고 맨 위에 그린다 (손과 팔은 그리지 않는다)
  const wipe = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); wipe.frustumCulled = false; wipe.renderOrder = 9; wipe.onBeforeRender = (rd) => { rd.state.buffers.depth.setMask(true); rd.clearDepth(); }; scene.add(wipe);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8f9296, metalness: 0.85, roughness: 0.38, normalMap: T.metal.nor, normalScale: new THREE.Vector2(0.5, 0.5) }), worn = new THREE.MeshStandardMaterial({ color: 0x9a9ea2, metalness: 0.85, roughness: 0.46 }), handleM = objTri(new THREE.MeshStandardMaterial({ color: 0xb09070, roughness: 0.85 }), T.cutwood, 5, { ns: 0.6 });
  const top = (g) => g.traverse((m) => { if (m.isMesh) { m.renderOrder = 10; m.frustumCulled = false; m.receiveShadow = false; } }), HIT = 0.55, pickRoot = new THREE.Group(), pickArm = new THREE.Group(), TIP = new THREE.Vector3(); pickRoot.rotation.set(0, 1.0, 0.15); pickRoot.add(pickArm);
  { const p = makePickModel(T, 2, { L: 0.8 }); pickArm.add(p); pickArm.rotation.x = -HIT; pickRoot.updateMatrixWorld(true); pickArm.localToWorld(TIP.copy(p.userData.tip)); top(pickRoot); scene.add(pickRoot); }
  const chisel = new THREE.Group(), tilt = new THREE.Group(), ham = new THREE.Group(); tilt.rotation.set(-0.35, 0.4, 0); ham.position.set(0.24, -0.02, 0.3); chisel.add(tilt); tilt.add(ham);
  { const mk = (g, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); return q; }, oct = (r0, r1, z0, z1, m) => { const q = mk(new THREE.CylinderGeometry(r1, r0, z1 - z0, 8).toNonIndexed(), m, 0, 0, (z0 + z1) / 2); q.rotation.x = Math.PI / 2; q.geometry.computeVertexNormals(); return q; };
    tilt.add(oct(0.0025, 0.0115, 0, 0.045, worn), oct(0.0115, 0.0125, 0.045, 0.245, steel), oct(0.0125, 0.0185, 0.245, 0.262, steel), oct(0.0185, 0.0165, 0.262, 0.272, worn));
    const h = mk(new THREE.LatheGeometry([[0, -0.01], [0.014, -0.01], [0.0165, 0.01], [0.0135, 0.06], [0.0115, 0.16], [0.0125, 0.262], [0, 0.262]].map(([x, y]) => new THREE.Vector2(x, y)), 12), handleM); h.rotation.z = Math.PI / 2; ham.add(h); for (const [w, d, z, m] of [[0.036, 0.07, -0.005, steel], [0.031, 0.014, -0.046, steel], [0.032, 0.005, -0.054, worn], [0.031, 0.014, 0.036, steel], [0.032, 0.005, 0.044, worn]]) { const q = mk(new THREE.CylinderGeometry(w * 0.72, w * 0.72, d, 8).toNonIndexed(), m, -0.24, 0, z); q.rotation.set(Math.PI / 2, Math.PI / 8, 0); q.geometry.computeVertexNormals(); ham.add(q); } top(chisel); chisel.visible = false; scene.add(chisel); }
  let theta = HIT - 0.24, phi = 0.9, swing = null, tapping = null, snap = true, stopT = 0, punch = 0, shake = 0, heave = 0, time = 0; const hands = new THREE.Vector3(), want = new THREE.Vector3(), chAt = new THREE.Vector3();

  // ---- 막장 바꾸기 ----
  const piles = {}, host = () => (L.kind === 'quartz' ? 'schist' : 'limestone');
  function setLodeFace(l, fresh) {
    // 떨어지던 돌은 마저 떨어뜨려 놓고 간다 (돌아왔을 때 더미가 그대로이게)
    for (const e of bodies.splice(0)) { for (let i = 0; i < 240 && !e.b.done; i++) stepBody(e.b, 1 / 60, (x, z) => groundY(e.pile, x, z), wallZ, 1.12); settle(e); }
    L = l; relief = weathered(L.seed); plain();
    const type = L.kind === 'quartz' ? 'crystal' : 'copper', V = R.veinOf(L); setFace(fu, { vein: { y0: 0, slope: 0, amp: 0, freq: 1, ph: 0, hw: 0.05, wa: 0, wf: 1, wp: 0 }, host: host() }, ORES[type], HOSTS, W, oreTex(type)); setLode(THREE, lu, V, R.NX, R.NZ, R.DM); floorM.color.set(HOSTS[host()].color).multiplyScalar(0.92);
    if (cave) { drop(inCave); inCave.clear(); cave = null; } for (const k in piles) piles[k].grp.visible = k === L.kind; if (fresh && piles[L.kind]) { const p = piles[L.kind]; scene.remove(p.grp); p.g.dispose(); p.s.dispose(); for (const e of p.shards) if (e.own) e.m.geometry.dispose(); delete piles[L.kind]; } if (!piles[L.kind]) piles[L.kind] = newPile(); pile = piles[L.kind];
    build(); if (V.cleft) { cave = buildCave(V.cleft); cave.sync(); } cloth.visible = !!V.cleft; if (V.cleft) cloth.position.x = clamp(X(V.cleft.x), -0.42, 0.42); if (cave) cave.gems.forEach((g, i) => { if (L.crystals[i].st === 1) { g.t = 1; layOut(g, i); } }); snap = true; swing = tapping = null; shade = 2;
  }
  /** 떼어 낸 결정이 놓일 깔개 위 자리 */
  function layOut(g, i) { const n = L.crystals[i].no; g.lay = new THREE.Vector3(cloth.position.x - 0.24 + (n % 7) * 0.082, FLOOR + 0.022 + g.c.r * 0.8, cloth.position.z + (n < 7 ? -0.06 : 0.09)); g.layQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, (n * 1.7 % 1 - 0.5) * 0.5 + 0.1)); if (g.t >= 1) { g.q.position.copy(g.lay); g.q.quaternion.copy(g.layQ); } }
  function stepGems(dt) { if (!cave) return; for (const g of cave.gems) {
    // 밑동이 떨어질수록 두드릴 때마다 더 크게 흔들리고 조금씩 기운다
    if (g.t < 0) { if (g.jolt > 0) { g.jolt = Math.max(0, g.jolt - dt * 2.6); const k = g.c.root; g.lean += (0.17 * k * k - g.lean) * Math.min(1, dt * 14); g.q.quaternion.copy(g.turn).premultiply(qA.setFromAxisAngle(g.side, g.lean + Math.sin(time * 44) * (0.02 + 0.11 * k) * g.jolt)); g.q.position.copy(g.home).addScaledVector(g.ax, 0.005 * k * k); shade = 2; } continue; } if (g.t >= 1) continue; shade = 2; g.t = Math.min(1, g.t + dt / 1.25); const u = g.t, a = ss(0, 0.35, u), b = ss(0.30, 1, u); vA.copy(g.home).addScaledVector(vB.set(0, 1, 0).applyQuaternion(g.turn), 0.07 * a); vA.z += 0.10 * a; g.q.position.lerpVectors(vA, g.lay, b); g.q.position.z += Math.sin(b * Math.PI) * 0.18; g.q.quaternion.slerpQuaternions(g.turn, g.layQ, b); } }

  // ---- 맞는 순간 ----
  function impact(r, p) {
    const big = r.chunks.length ? Math.sqrt(r.kg) : 0, hc = HOSTS[host()].color, k = r.power, was = new Map(); for (const h of r.chunks) for (const c of h.cells) { const b = hung.get(up(c.id)); if (b) was.set(c.id, b); }
    if (r.tool === 'pick') stopT = (r.chunks.length ? 0.055 : 0.03) + k * 0.05 + Math.min(0.04, big * 0.012); pry.t = time + (r.tool === 'pick' ? stopT + 0.15 : 0.05); pry.x = X(r.x); pry.y = Y(r.y); mend(r); blow = r; rattle(r);      // 들뜬 돌은 맞을 때 울리고, 연장이 비집을 때 밀려 나온다
    // 연장 끝에 바로 맞은 칸은 부스러지고, 결로 뭉친 덩어리는 통째로 떨어진다
    let i = 0; for (const h of r.chunks) { const cells = h.cells.map((c) => trim(L, c)), far = Math.hypot(h.x - r.x, h.y - r.y), n = h.cells.length > 1 ? 1 : h.cells[0].id === r.hit ? 3 + Math.round(Math.random() * 2) : far < r.R * 0.7 && Math.random() < 0.5 ? 2 : 1; for (const q of n > 1 ? crumble(cells[0], n, Math.random).map((c) => ({ ...c, cells: [c], r: Math.cbrt(c.vol * 0.75 / Math.PI) })) : [{ ...h, cells }]) { release(q, k, i ? Math.min(0.16, i * 0.012) : 0, r.x, r.y, was.get(h.cells[0].id)); i++; } }
    if (r.tool === 'pick') { scrap(p.x, p.y, p.z, Math.round(3 + k * 7), 0.5 + k * 0.7, hc); puff(p.x, p.y, p.z, 1 + Math.round(k * 2 + Math.min(2, big * 0.6)), 0.20 + k * 0.28 + big * 0.05); if (r.chunks.length) puff(X(r.chunks[0].x), Y(r.chunks[0].y) - 0.05, p.z, Math.min(3, 1 + r.chunks.length >> 1), 0.22, 0.24, -0.45); punch = 0.32 + k * 0.45 + Math.min(0.35, big * 0.11); shake = Math.max(shake, 0.15 + k * 0.6 + Math.min(0.7, big * 0.20)); if (L.kind === 'quartz') flint(p.x, p.y, p.z + 0.02, Math.round((0.15 + r.rich * 0.85) * (5 + k * 26)), k); }
    else { scrap(p.x, p.y, p.z, 2 + (r.chunks.length ? 4 : 0), 0.35, r.crystals.length ? 0xe6eaee : hc, 0.7); if (r.chunks.length) puff(p.x, p.y, p.z, 1, 0.16); shake = Math.max(shake, 0.07); if (r.rich > 0.3 && L.kind === 'quartz') flint(p.x, p.y, p.z + 0.01, 3, 0.2); }
    for (const e of r.crystals) { const g = cave.gems[e.i], q = g.home; for (const t of cave.shed(g, r)) scrap(t.o[0], t.o[1], t.o[2], 2, 0.32, hc, clamp(t.s / 0.011, 0.5, 1.4)); if (e.type === 'broke') shatter(g); else if (e.type === 'stub') uproot(g, r.tool === 'pick'); else if (e.type === 'free') { g.t = 0; g.turn.copy(g.q.quaternion); g.cr.forEach((f) => { f.visible = false; }); layOut(g, e.i); } else if (e.type === 'loose') g.jolt = 1; else if (e.type === 'crack') scrap(q.x + g.c.ax * g.c.len * 0.5, q.y - g.c.ay * g.c.len * 0.5, q.z - g.c.az * g.c.len * 0.5, 4, 0.4, 0xeef2f5, 0.6); }
  }
  // 깨진 결정: 조각으로 흩어져 더미에 섞인다
  const shardG = [0, 1, 2, 3].map((k) => {      // 길쭉하고 모난 조각: 네모 기둥의 끝이 비스듬히 부러졌다
    const r = rng(701 + k * 9), ring = (y, s) => [0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2 + (r() - 0.5) * 0.9, q = s * (0.45 + r() * 0.5); return [Math.cos(a) * q, y + (r() - 0.5) * 0.9, Math.sin(a) * q * 0.7]; }), a = ring(-0.95, 0.75), b = ring(0.95, 0.55), v = [], tri = (...t) => t.forEach((p) => v.push(...p));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(a[i], b[i], b[j]); tri(a[i], b[j], a[j]); } tri(a[0], a[1], a[2]); tri(a[0], a[2], a[3]); tri(b[0], b[2], b[1]); tri(b[0], b[3], b[2]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  });
  function shatter(g, n = 5 + Math.round(g.c.kg * 14), kg = g.c.kg, from = R.STUB, to = 1) { const c = g.c; for (let i = 0; i < Math.min(12, n); i++) { const u = lerp(from, to, (i + 0.5) / n), m = new THREE.Mesh(shardG[i % 4], dullQ); m.scale.setScalar(Math.cbrt(kg / 2650 / n) * 0.72); m.position.set(g.home.x + c.ax * c.len * u, g.home.y - c.ay * c.len * u, g.home.z - c.az * c.len * u); m.quaternion.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, 0.6).normalize(); m.castShadow = !MOBILE; pile.grp.add(m); pile.shards.push({ m, r: m.scale.x * 0.5, v: new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.3 + Math.random() * 0.7, 0.8 + Math.random() * 0.8), w: 8 + Math.random() * 8 }); } }
  /** 남은 밑동이 나온다: 정에는 통째로 빠지고, 곡괭이에는 부스러진다 */
  function uproot(g, smash) { const s = g.stub, c = g.c; g.stub = null; if (!s || smash) { if (s) { g.q.remove(s); s.geometry.dispose(); } shatter(g, 3, c.kg * R.STUB, 0, R.STUB); return; } s.updateWorldMatrix(true, false); s.matrixWorld.decompose(s.position, s.quaternion, s.scale); pile.grp.add(s); pile.shards.push({ m: s, r: c.r * 0.7, own: true, v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.35, 0.8 + Math.random() * 0.4), w: 5 + Math.random() * 5 }); }
  function stepShards(dt) { for (const p of Object.values(piles)) for (const s of p.shards) { if (!s.v) continue; shade = 2; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.position.z = Math.max(0.05, s.m.position.z); s.m.rotateX(s.w * dt); const g = groundY(p, s.m.position.x, s.m.position.z) + s.r; if (s.m.position.y < g) { s.m.position.y = g; if (s.v.y < -0.9) { s.v.multiplyScalar(0.45); s.v.y = Math.abs(s.v.y) * 0.5; s.w *= 0.5; } else s.v = null; } } }

  // ---- 카메라 ---- 세로 화면은 폭, 가로 화면은 높이를 정해 둔다. 겨눈 쪽을 천천히 따라가고, 발밑을 내려다볼 수 있다
  const cam = { x: W / 2, y: H * 0.74, z: 1, zt: 1, down: 0, px: 0, py: 0 }, view = { w: 1, h: 1, half: 0.6, dist: 2 };
  function resize(w, h, ratio) { view.w = w; view.h = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); camera.aspect = w / h; const span = w < h ? 1.02 / camera.aspect : h < 520 ? 1.40 : 1.96; camera.fov = w < h ? 56 : h < 520 ? 42 : 44; view.half = span / 2; view.dist = view.half / Math.tan(camera.fov * Math.PI / 360); camera.updateProjectionMatrix(); }
  function place(dt, aim, down) {
    cam.z += (cam.zt - cam.z) * Math.min(1, dt * 8); cam.down += ((down ? 1 : 0) - cam.down) * Math.min(1, dt * 5); const hh = view.half * cam.z, hw = hh * camera.aspect, k = Math.min(1, dt * (aim && aim.pan ? 60 : aim && aim.held ? 0.9 : 3.2));
    let tx = cam.x, ty = cam.y; if (aim) { if (aim.pan) { tx = clamp(cam.x + cam.px, aim.x - hw * 0.72, aim.x + hw * 0.72); ty = clamp(cam.y + cam.py, aim.y - hh * 0.55, aim.y + hh * 0.42); cam.px = cam.py = 0; } else { tx = lerp(W / 2, aim.x, clamp(1.15 - hw / (W * 0.62), 0, 1)); ty = lerp(H * 0.74, aim.y + hh * 0.12, clamp(1.05 - hh / H, 0, 1)); } } tx = clamp(tx, Math.min(W / 2, hw * 0.72), Math.max(W / 2, W - hw * 0.72)); ty = clamp(ty, H * 0.16, H); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    shake = Math.max(0, shake - dt * 3.2); punch = Math.max(0, punch - dt * 7); const sh = shake * 0.022, pk = punch * punch, D = view.dist * cam.z + 0.05, d = ss(0, 1, cam.down), cx = X(cam.x), cy = Y(cam.y), wide = camera.aspect < 1 ? 1 : 0;
    // 발밑을 볼 때 결정을 올린 깔개가 화면 밖으로 나가지 않게 (폭이 좁은 세로 화면)
    const lap = Math.max(0, Math.hypot(1.45 + wide * 0.25, 0.75 + wide * 0.45) * Math.tan(camera.fov * Math.PI / 360) * camera.aspect - 0.37), fx = cloth.visible ? clamp(cx, cloth.position.x - lap, cloth.position.x + lap) : clamp(cx, -0.45, 0.45);
    camera.position.set(lerp(cx - 0.20 * cam.z, fx, d) + Math.sin(time * 0.4) * 0.012 + (Math.random() - 0.5) * sh, lerp(cy + 0.16 * cam.z, FLOOR + 1.45 + wide * 0.25, d) + Math.sin(time * 0.31) * 0.010 + (Math.random() - 0.5) * sh - pk * 0.02 + heave * 0.016, lerp(D + heave * 0.05 - pk * 0.08, 2.05 + wide * 0.45, d));
    vA.set(lerp(cx, fx, d), lerp(cy - 0.03, FLOOR + 0.12, d), lerp(-0.04, 0.72, d)); camera.lookAt(vA); head.position.set(camera.position.x + 0.42, camera.position.y + 0.42, camera.position.z - 0.1); head.target.position.copy(vA); head.intensity = 3.6 * Math.max(1, view.dist * cam.z / 1.9) ** 1.3;
  }
  /** 화면 점 → 면 좌표 (겉의 굴곡을 따라) */
  function faceAt(px, py) { vA.set(px / view.w * 2 - 1, 1 - py / view.h * 2, 0.5).unproject(camera).sub(camera.position).normalize(); let z = 0, x = 0, y = 0; for (let i = 0; i < 7; i++) { const t = (z - camera.position.z) / vA.z; x = camera.position.x + vA.x * t + W / 2; y = H / 2 - (camera.position.y + vA.y * t); z = lerp(z, surfaceZ(x, y), i < 4 ? 1 : 0.6); } return [x, y]; }
  /** 결정이 앞을 가렸으면 그 겉 */
  function tipZ(x, y) { let z = surfaceZ(x, y); if (cave && R.openAt(L, x, y)) for (const c of L.crystals) { if (c.st & 1) continue; const top = c.st ? R.STUB : 1, vx = c.ax * c.len, vy = c.ay * c.len, q = vx * vx + vy * vy, u = q < 1e-6 ? top : clamp(((x - c.x) * vx + (y - c.y) * vy) / q, 0, top), d = Math.hypot(c.x + vx * u - x, c.y + vy * u - y); if (d < c.r) z = Math.max(z, relief(x, y) - (c.z + c.az * c.len * u) + Math.sqrt(c.r * c.r - d * d) * 0.8); } return z; }

  function render(dt, ui) {
    time += dt; if (!L) return; fill(6); if (pend) { const n = pend; pend = null; patch([], new Set(), n); rattle(blow, true); } stepHung(dt); stepBodies(dt); stepScrap(dt); stepShards(dt); stepDust(dt); stepFlint(dt); stepGems(dt); const aim = ui.aim, down = ui.down;
    const ring = tapping || aim; lu.uAim.value.set(aim ? ring.x : 0, aim ? ring.y : 0, aim ? ring.R || aim.R : 0.05, aim && !down ? (aim.held ? 1 : 0.55) : 0); if (aim) lu.uAimD.value = R.depthAt(L, ring.x, ring.y);      // 두드리는 동안에는 고리도 날 끝에 머문다. 고리는 겨눈 깊이의 바위에만 그린다 (깊은 데를 겨눌 때 앞벽에 또 하나가 비쳐 보이지 않게)
    vC.set(X(aim ? aim.x : W / 2), Y(aim ? aim.y : H / 2), aim ? tipZ(aim.x, aim.y) : 0); const tgt = vC, held = aim && aim.held && ui.tool === 'pick', usePick = ui.tool === 'pick' || swing;
    if (swing) {
      if (stopT > 0) stopT -= dt; else swing.t += dt; const u = swing.t, T1 = 0.12; hands.copy(swing.at).sub(TIP);
      if (u < T1) { const q = u / T1; theta = swing.th0 + (HIT - swing.th0) * q ** 2.6; hands.addScaledVector(swing.from, 1 - q ** 1.4); }
      else { if (!swing.r) { swing.r = swing.hit(); impact(swing.r, swing.at); } const v = u - T1, brk = swing.r.chunks.length; if (v < 0.13) theta = HIT + 0.05 * Math.exp(-v * 26) * Math.cos(v * 150); else { const q = Math.min(1, (v - 0.13) / 0.32), pry = Math.sin(Math.min(1, q / 0.45) * Math.PI) * (brk ? 0.20 : 0.09), o = q < 0.4 ? 0 : (q - 0.4) / 0.6, o2 = o * o * (3 - 2 * o); theta = HIT + pry - 0.42 * o2; hands.add(vB.set(0.03 * o2, -0.02 * Math.sin(q * Math.PI), 0.14 * o2)); } }
      if (u > 0.57) swing = null;
    } else { const th = held ? HIT - 0.45 - aim.p * 1.2 : HIT - 0.24; theta += (th - theta) * Math.min(1, dt * 7); want.copy(tgt).sub(TIP).add(!usePick || down ? vB.set(0.4, -1.1, 0.5) : held ? vB.set(0.02 + 0.05 * aim.p, -0.02 + 0.13 * aim.p, 0.05 + 0.16 * aim.p) : vB.set(0.08 + Math.sin(time * 1.1) * 0.006, -0.12 + Math.sin(time * 1.7) * 0.008, 0.2)); if (snap) { hands.copy(want); snap = false; } hands.lerp(want, Math.min(1, dt * (held ? 14 : 9))); }
    pickRoot.position.copy(hands); pickArm.rotation.x = -theta; pickRoot.visible = !!usePick && cam.down < 0.6; heave += ((held && !swing ? aim.p : 0) - heave) * Math.min(1, dt * (held ? 5 : 16));
    chisel.visible = ui.tool === 'chisel' && !swing && cam.down < 0.6 && !!aim;
    if (tapping) { tapping.t += dt; const u = tapping.t, T1 = 0.08; if (u < T1) phi = tapping.phi * (1 - (u / T1) ** 2); else { if (!tapping.r) { tapping.r = tapping.hit(); impact(tapping.r, tapping.at); } phi = Math.min(0.5, (u - T1) * 3); } chAt.copy(tapping.at); if (u > 0.3) tapping = null; } else { phi += ((aim && aim.held ? 0.55 : 0.85) - phi) * Math.min(1, dt * 8); chAt.lerp(vB.copy(tgt).add(vA.set(0, 0, aim && aim.held ? 0.004 : 0.03)), Math.min(1, dt * 16)); }
    chisel.position.copy(chAt); ham.rotation.y = phi;
    place(dt, aim, down); const fl = 0.93 + Math.sin(time * 11) * 0.03 + Math.sin(time * 6.3) * 0.035; lamp.position.set(-1.12 + Math.sin(time * 5) * 0.006, 0.94, 1.02); lamp.target.position.set(0.18, -0.26, 0); lamp.intensity = 8.5 * fl; grade.uniforms.time.value = time % 10;
    if (shade > 0) { renderer.shadowMap.needsUpdate = true; shade--; } composer.render(dt);
  }
  return {
    ready: Promise.all([loaded, sky]), set: setLodeFace, pan: (dx, dy) => { const k = 2 * view.half * cam.z / view.h; cam.px -= dx * k; cam.py -= dy * k; }, resize, render, faceAt, surfaceZ, renderer, cam, 
    /** 불러오는 동안 셰이더와 벽 빚는 셈을 미리 데운다 (첫 타격에서 멈칫하지 않게) */
    warm: () => { renderer.compile(scene, camera); },
    /** 내려치기 시작. hit = 맞는 순간 부를 규칙 (결과를 돌려준다) */
    swing: (x, y, hit) => { const p = new THREE.Vector3(X(x), Y(y), tipZ(x, y)); swing = { t: 0, at: p, from: hands.clone().add(TIP).sub(p), th0: theta, hit, r: null }; },
    tap: (x, y, hit, R) => { tapping = { t: 0, x, y, R, at: new THREE.Vector3(X(x), Y(y), tipZ(x, y)), phi, hit, r: null }; },
    get busy() { return !!(swing || tapping); }, get falling() { return bodies.length; }, setOnLand: (f) => { onLand = f; },
    /** 들뜬 돌이 밀려 나올 때 (kg, 들뜬 정도, 이번에 더 나온 만큼) */
    setOnBudge: (f) => { onBudge = f; }, info: renderer.info, _d: { composer, renderer, scene, camera, lamp, head, hemi, wallM, stoneM, lu, fu, get cave() { return cave; }, get pile() { return pile; }, bodies, broken, skins, hung, wallZ, groundY, cutM, fill, crackA, inks, relief: (x, y) => relief(x, y) },
  };
}
