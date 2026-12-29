// 의식주 — 채광 시험판(dig.html)의 3D (그리기만). 규칙과 상태는 lode.mjs, 조작은 lodeplay.js
// 벽 한 면(그물) + 금 그림 + 떨어지는 돌 → 발밑 더미 + 석영 틈과 결정. 이야기의 채굴 화면(digface.js)과 따로다
// 떨어진 돌은 저마다 제가 있던 바위 속 자리(aRk)를 지녀, 돌에 보이는 띠가 벽에 있던 그 띠다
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
import { faceUniforms, setFace, lodeUniforms, setLode, lodeShader } from './veinlook.js';
import { oreTex, objTri, brokenGeo, gemMat, gemGeo, makePickModel } from './orekit.js';

const { W, H, Z, N } = R, X = (x) => x - W / 2, Y = (y) => H / 2 - y, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const STEP = 0.0125, DROP = 0.36, FLOOR = -H / 2 - DROP, SIDE = 1.35, TOP = 0.95;      // 면 그물 한 칸, 면 아래에서 바닥까지, 면 둘레 벽
// 캐는 면 안은 1.25cm로 촘촘히, 둘레 벽은 멀수록 성기게
function axis(len, lo, hi) {
  const side = (m) => { const o = []; let v = 0, d = 0.0125; while (v < m - 1e-6) { d = v < 0.13 ? 0.0125 : Math.min(0.08, d * 1.3); v = Math.min(m, v + d); o.push(v); } return o; };
  const a = side(lo).reverse().map((v) => -v), n = Math.round(len / STEP); for (let k = 0; k <= n; k++) a.push((k / n) * len); for (const v of side(hi)) a.push(len + v); return a;
}
const GX = axis(W, SIDE, SIDE), GY = axis(H, TOP, DROP + 0.06), NX = GX.length, NY = GY.length, NV = NX * NY;
const CW = 800, CH = 500;      // 금 그림: 3mm 칸
const first = (a, v) => { let i = 0, j = a.length - 1; while (i < j) { const m = (i + j) >> 1; if (a[m] < v) i = m + 1; else j = m; } return i; };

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
  const crackA = new Uint8Array(CW * CH * 2), crackT = new THREE.DataTexture(crackA, CW, CH, THREE.RGFormat, THREE.UnsignedByteType); crackT.magFilter = crackT.minFilter = THREE.LinearFilter; crackT.unpackAlignment = 1; fu.uCrackTex.value = crackT;
  const wallM = lodeShader(TP('rockv', 0xffffff, 0.30, { vertexColors: true, envMapIntensity: 0.22 }, 0.5), fu, lu, 'lode'), stoneM = lodeShader(TP('rockv', 0xffffff, 0.30, { vertexColors: true, envMapIntensity: 0.22 }, 0.5), fu, lu, 'lodestone', true);
  const holeDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); holeDepth.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOpen; varying float vOpen;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpen = aOpen;'); sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vOpen;\nvoid main() {\n if (vOpen > 0.985) discard;'); };

  // ---- 벽 그물 ----
  const pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), col = new Float32Array(NV * 3).fill(1), rk = new Float32Array(NV * 3), cut = new Float32Array(NV), opn = new Float32Array(NV), rz = new Float32Array(NV), rl = new Float32Array(NV), rg = new Float32Array(NV * 2), lay = new Uint8Array(NV), wg = new THREE.BufferGeometry();
  { const id = new Uint32Array((NX - 1) * (NY - 1) * 6); let o = 0; for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1; id.set((i + j) & 1 ? [a, c, b, b, c, d] : [a, c, d, a, d, b], o); o += 6; } wg.setIndex(new THREE.BufferAttribute(id, 1)); }
  for (const [n, a, q] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aRk', rk, 3], ['aCut', cut, 1], ['aOpen', opn, 1]]) wg.setAttribute(n, new THREE.BufferAttribute(a, q).setUsage(THREE.DynamicDrawUsage));
  const wall = new THREE.Mesh(wg, wallM); wall.castShadow = wall.receiveShadow = true; wall.customDepthMaterial = holeDepth; wall.frustumCulled = false; scene.add(wall);
  let L = null, relief = null, rough = null, layT = new Uint8Array(CW * CH);
  const tiltOf = (k, i, j, q) => ((hash(L.seed, k + 9, i + 60, j + 60, q) & 1023) / 1023 - 0.5) * 0.17;
  const goneAt = (k, i, j) => R.isGone(L, k, i, j);
  /** 켜 k의 윗면 깊이: 칸마다 조금씩 기울고 깨진 결이 있다. skin.gx·gy = 방금 잰 자리의 기울기 */
  const skin = (k, i, j, x, y) => { if (!k) return 0; const [sx, sy] = R.seedAt(L.seed, k, i, j), tx = tiltOf(k, i, j, 1), ty = tiltOf(k, i, j, 2), h = rough(x + k * 0.37, y + k * 0.61); skin.gx = tx + rough.gx; skin.gy = ty + rough.gy; return Z[k] + tx * (x - sx) + ty * (y - sy) + h; };
  /** 칸 c의 변 가운데 test를 지나는 것(떨어져 나간 자리의 테두리) 중 가장 가까운 자리. 두 변에 다 가까우면 그 모퉁이로 (안 그러면 모서리마다 가시가 돋는다) */
  const near = { x: 0, y: 0, d: 0 }; function edge(c, x, y, test) {
    let n = 0, ax = 0, ay = 0, ad = 9; const lim = near.d; for (const e of c.nb) { if (!test(e)) continue; const vx = e.b[0] - e.a[0], vy = e.b[1] - e.a[1], t = clamp(((x - e.a[0]) * vx + (y - e.a[1]) * vy) / (vx * vx + vy * vy || 1)), px = e.a[0] + vx * t, py = e.a[1] + vy * t, d = Math.hypot(px - x, py - y); if (d >= STEP * 1.43) continue; n++; for (const p of [e.a, e.b]) { const q = Math.hypot(p[0] - x, p[1] - y); if (q < ad) { ad = q; ax = p[0]; ay = p[1]; } } if (d < near.d) { near.x = px; near.y = py; near.d = d; } }
    if (n > 1 && near.d < lim && ad < STEP * 1.9) { near.x = ax; near.y = ay; }
  }
  function vert(n, i, j) {
    const x0 = GX[i], y0 = GY[j]; let x = x0, y = y0, z = 0, c = 0, o = 0;
    if (x0 > -0.14 && x0 < W + 0.14 && y0 > -0.14 && y0 < H + 0.14) {
      let q = R.topAt(L, x0, y0, lay[n]); const k = lay[n] = q.k, ci = q.i, cj = q.j; o = R.openAt(L, x0, y0, k) ? 1 : 0;
      // 턱의 윗모서리와 아랫모서리를 떨어져 나간 칸의 변에 맞춘다: 깨진 자리가 톱니 없이 곧게 잘린다
      near.d = STEP * 1.43; if (k < N) edge(R.cellOf(L, k, ci, cj), x0, y0, (e) => goneAt(k, e.i, e.j)); let low = false; for (let u = k - 1; u >= 0; u--) { q = R.cellAt(L, x0, y0, u); const d = near.d; edge(R.cellOf(L, u, q.i, q.j), x0, y0, (e) => !goneAt(u, e.i, e.j)); if (near.d < d) low = true; }
      if (near.d < STEP * 1.43) { const m = low ? Math.min(1, 0.0014 / Math.max(near.d, 1e-5)) : 0; x = near.x + (x0 - near.x) * m; y = near.y + (y0 - near.y) * m; }
      z = skin(k < N ? k : N - 1, ci, cj, x, y) + (k >= N ? 0.06 : 0); c = k ? 1 : 0;
      if (o) { const v = R.cleftAt(L, x0, y0); if (near.d < STEP * 1.43) { z = Math.max(v[0], 0.01); o = 1.1; } else o = Math.min(1.1, 0.985 + R.holeAt(L, x0, y0, k) * 5); } else if (L.kind === 'quartz' && k && near.d >= STEP * 1.43) o = clamp(0.98 + R.holeAt(L, x0, y0, k) * 5);
    }
    // 법선은 제 칸의 기울기로 준다 (그물 세모마다 재면 면이 꺾이는 데마다 톱니가 진다). 턱의 옆면만 셰이더가 세모로 잰다
    const gx = rg[n * 2] - (c ? skin.gx : 0), gy = rg[n * 2 + 1] - (c ? skin.gy : 0), l = Math.sqrt(gx * gx + gy * gy + 1); nor[n * 3] = -gx / l; nor[n * 3 + 1] = gy / l; nor[n * 3 + 2] = 1 / l;
    cut[n] = c; opn[n] = o; rk[n * 3] = x; rk[n * 3 + 1] = y; rk[n * 3 + 2] = z; pos[n * 3] = X(x); pos[n * 3 + 1] = Y(y); pos[n * 3 + 2] = (x === x0 && y === y0 ? rz[n] : relief(x, y)) - z;
  }
  /** 안 깨진 겉의 기울기와 칠한 명암: 막장을 바꿀 때 한 번. 턱에 선 점도 제 면의 법선을 지녀 모서리에 얼룩이 지지 않는다 */
  function plain() {
    const at = (i, j) => clamp(j, 0, NY - 1) * NX + clamp(i, 0, NX - 1);
    for (let j = 0, n = 0; j < NY; j++) for (let i = 0; i < NX; i++, n++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1); rg[n * 2] = (rz[b] - rz[a]) / (GX[b % NX] - GX[a % NX]); rg[n * 2 + 1] = (rz[d] - rz[c]) / (GY[(d / NX) | 0] - GY[(c / NX) | 0]); }
    for (let t = 0; t < 2; t++) { const o = rl.slice(); for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) { const n = j * NX + i; rl[n] = (o[n] * 2 + o[n - 1] + o[n + 1] + o[n - NX] + o[n + NX]) / 6; } }
  }
  const RAY = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].flatMap(([x, y]) => [2, 6].map((r) => [Math.round(x * r), Math.round(y * r)]));
  /** (x0~x1, y0~y1) 둘레를 다시 빚는다 */
  function reshape(x0, y0, x1, y1) {
    const i0 = Math.max(0, first(GX, x0) - 1), i1 = Math.min(NX - 1, first(GX, x1) + 1), j0 = Math.max(0, first(GY, y0) - 1), j1 = Math.min(NY - 1, first(GY, y1) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) vert(j * NX + i, i, j);
    const a0 = Math.max(0, i0 - 7), a1 = Math.min(NX - 1, i1 + 7), b0 = Math.max(0, j0 - 7), b1 = Math.min(NY - 1, j1 + 7), g = (i, j) => (clamp(j, 0, NY - 1) * NX + clamp(i, 0, NX - 1)) * 3;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
      const n = j * NX + i, o = n * 3, z = pos[o + 2]; let s = 0; for (let q = 0; q < 16; q++) { const m = g(i + RAY[q][0], j + RAY[q][1]), up = pos[m + 2] - z; if (up > 0) { const u = pos[m] - pos[o], v = pos[m + 1] - pos[o + 1]; s += Math.min(1.5, up / Math.max(0.01, Math.sqrt(u * u + v * v))); } }
      col[n * 3] = col[n * 3 + 1] = col[n * 3 + 2] = (1 - 0.66 * Math.min(1, s / 11)) * lerp(rl[n], 1, cut[n] * 0.55);
    }
    for (const [n, q] of [['position', 3], ['normal', 3], ['color', 3], ['aRk', 3], ['aCut', 1], ['aOpen', 1]]) { const a = wg.attributes[n]; a.addUpdateRange(b0 * NX * q, (b1 - b0 + 1) * NX * q); a.needsUpdate = true; }
    drawCracks(x0, y0, x1, y1); if (cave) cave.sync(); shade = 2;
  }
  /** 금 그림: 드러난 칸의 경계까지 거리(R)와 금 세기(G) */
  function drawCracks(x0, y0, x1, y1) {
    const a = Math.max(0, Math.floor(x0 / W * CW) - 2), b = Math.min(CW - 1, Math.ceil(x1 / W * CW) + 2), c = Math.max(0, Math.floor(y0 / H * CH) - 2), d = Math.min(CH - 1, Math.ceil(y1 / H * CH) + 2), memo = new Map(), sl = new Map(), slack = (m) => { let v = sl.get(m.key); if (v === undefined) sl.set(m.key, v = R.slackOf(L, m)); return v; };
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      const n = j * CW + i, x = (i + 0.5) / CW * W, y = (j + 0.5) / CH * H, q = R.topAt(L, x, y, layT[n]), k = layT[n] = q.k; let g = 0, e = 1;
      if (k < N && !R.openAt(L, x, y, k)) { e = q.e; if (e < 0.008) { const A = R.keyOf(k, q.i, q.j), B = R.keyOf(k, q.i2, q.j2), id = A < B ? A * 1e7 + B : B * 1e7 + A; g = memo.get(id); if (g === undefined) { const m = R.cellOf(L, k, q.i, q.j), v = m.nb.find((u) => u.key === B); g = !v || goneAt(k, v.i, v.j) ? 0 : R.crackOf(L, m, v) * (0.76 + 0.24 * ss(0.62, 0.9, Math.max(slack(m), slack(R.cellOf(L, k, v.i, v.j))))); memo.set(id, g = g < 0.05 ? 0 : g); } } }
      if (!i || !j || i === CW - 1 || j === CH - 1) g = 0; crackA[n * 2] = Math.min(255, e / 0.008 * 255); crackA[n * 2 + 1] = g * 255;
    }
    crackT.needsUpdate = true;
  }
  /** (x, y)에 보이는 겉의 장면 z */
  function surfaceZ(x, y) {
    x = clamp(x, 0, W); y = clamp(y, 0, H); const k = R.layerAt(L, x, y), v = R.openAt(L, x, y, k) ? R.cleftAt(L, x, y) : null; if (v) return relief(x, y) - v[1];
    const q = R.cellAt(L, x, y, Math.min(k, N - 1)); return relief(x, y) - skin(Math.min(k, N - 1), q.i, q.j, x, y) - (k >= N ? 0.06 : 0);
  }

  // ---- 석영 틈 ---- 뒷벽 그물과 결정. 앞을 덮은 바위가 떨어지면 벽에 구멍이 뚫려 보인다
  let cave = null; const inCave = new THREE.Group(); scene.add(inCave);
  const dullQ = new THREE.MeshPhysicalMaterial({ color: 0xa3adb3, roughness: 0.34, metalness: 0, envMapIntensity: 0.9, transparent: true, opacity: 0.93, flatShading: true });
  // 결정은 화면이 밝아도 하얗게 날아가지 않게 누른다
  const quartzM = gemMat('crystal'); { const f = quartzM.onBeforeCompile; quartzM.onBeforeCompile = (sh) => { f(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= 1.05;\n#include <opaque_fragment>'); }; quartzM.customProgramCacheKey = () => 'lodegem'; }
  const crackM = new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  function buildCave(Q) {
    const RN = 15, TN = 44, n = (RN + 1) * (TN + 1), P = new Float32Array(n * 3), K = new Float32Array(n * 3), C = new Float32Array(n * 3), O = new Uint8Array(n), g = new THREE.BufferGeometry(), id = [], XY = [], rg = facets(hash(L.seed, 77), 0.07, 0.045);
    for (let i = 0, v = 0; i <= RN; i++) for (let j = 0; j <= TN; j++, v++) {
      const r = Math.sin(i / RN * Math.PI / 2) * 0.998, a = (j % TN + (i & 1) * 0.5) / TN * Math.PI * 2, x = Q.x + Q.a * r * Math.cos(a), y = Q.y + Q.tilt * Q.a * r * Math.cos(a) + Q.b * r * Math.sin(a), z = Q.z + Q.c * Math.max(0.004, 1 - r * r) ** 0.36 + rg(x, y) * (1 - r * r), d = 0.44 - 0.33 * r ** 2;
      XY.push(x, y); K.set([x, y, z], v * 3); P.set([X(x), Y(y), relief(x, y) - z], v * 3); C.set([d * 0.92, d, d * 0.90], v * 3); if (i < RN && j < TN) id.push([v, v + 1, v + TN + 1], [v + 1, v + TN + 2, v + TN + 1]);
    }
    for (const [q, a, m] of [['position', P, 3], ['aRk', K, 3], ['color', C, 3], ['aOpen', new Float32Array(n), 1], ['aCut', new Float32Array(n).fill(2), 1]]) g.setAttribute(q, new THREE.BufferAttribute(a, m)); g.setIndex(id.flat()); g.computeVertexNormals(); if (g.attributes.normal.getZ(TN + 5) < 0) { id.forEach((t) => t.reverse()); g.setIndex(id.flat()); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, wallM); m.receiveShadow = true; inCave.add(m); const gems = [];
    L.crystals.forEach((c, i) => {
      const q = new THREE.Group(), len = c.len / (3.6 * c.r), body = new THREE.Mesh(gemGeo('crystal', c.r, len, L.seed % 997 + i * 7), quartzM), ax = new THREE.Vector3(c.ax, -c.ay, -c.az); body.position.y = c.len / 2 - 0.008; body.castShadow = true; q.add(body); q.position.set(X(c.x), Y(c.y), relief(c.x, c.y) - c.z); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); inCave.add(q);
      // 금: 여섯 면을 돌아가며 갈라진 가는 줄 (gemGeo와 같은 씨앗이라 면에 꼭 붙는다)
      const q0 = rng((L.seed % 997 + i * 7) * 97 + 13), lop = Array.from({ length: 6 }, () => 0.90 + q0() * 0.20), cr = [0.60, 0.34, 0.78].map((u, k) => {
        const r = rng(hash(L.seed, i, k, 5)), v = [], ix = [], tl = (r() - 0.5) * 1.6, ph = r() * 6.283; for (let a = 0; a <= 12; a++) { const e = (a >> 1) % 6, f = (e + 1) % 6, p = (m) => { const w = m * Math.PI / 3 + 0.2, d = c.r * (0.94 + 0.06 * u) * (m % 2 ? 1 : 0.86) * lop[m] * 1.012; return [Math.cos(w) * d, Math.sin(w) * d]; }, s = p(e), t = a & 1 ? p(f) : s, y = c.len * u + c.r * (Math.sin(a % 12 / 12 * 6.283 + ph) * tl + (hash(L.seed, i, k, a % 12) % 100 / 100 - 0.5) * 0.7), w = 0.0006 + 0.0010 * r(); v.push((s[0] + t[0]) / 2, y - w, (s[1] + t[1]) / 2, (s[0] + t[0]) / 2, y + w, (s[1] + t[1]) / 2); if (a < 12) ix.push(a * 2, a * 2 + 1, a * 2 + 2, a * 2 + 2, a * 2 + 1, a * 2 + 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); const f = new THREE.Mesh(g, crackM); f.visible = false; q.add(f); return f;
      });
      gems.push({ q, body, cr, c, home: q.position.clone(), turn: q.quaternion.clone(), t: -1 });
    });
    const stub = new Map();
    return { gems, sync() {
      for (let v = 0; v < n; v++) { const x = XY[v * 2], y = XY[v * 2 + 1], k = R.layerAt(L, x, y), f = R.cleftAt(L, x, y); O[v] = f && Z[k] >= f[1] + 0.012 ? 1 : 0; } g.setIndex(id.filter((t) => !(O[t[0]] && O[t[1]] && O[t[2]])).flat());
      gems.forEach((w, i) => { const c = L.crystals[i]; w.cr[0].visible = c.st === 0 && c.crack > 0.02; w.cr[1].visible = c.st === 0 && c.crack > 0.4; w.cr[2].visible = c.st === 0 && c.crack > 0.7; if (c.st === 2 && w.body.visible) { w.body.visible = false; const s = new THREE.Mesh(new THREE.CylinderGeometry(c.r * 0.7, c.r * 1.04, c.len * 0.16, 6), dullQ); s.position.y = c.len * 0.06; s.geometry.attributes.position.array.forEach((v, k, a) => { if (k % 3 === 1 && v > 0) a[k] += a[k - 1] * 0.5; }); w.q.add(s); stub.set(i, s); } });
    } };
  }
  const drop = (g) => g.traverse((m) => { if (m.geometry && m !== wall) m.geometry.dispose(); });

  // ---- 떨어진 돌 ---- 칸 하나 = 모난 기둥 (고리 넷 × 여덟 모). 떨어지는 동안은 덩어리째 한 몸, 멎으면 더미에 옮겨 적는다
  const SD = 8, SV = SD * 4, IDX = []; for (let r = 0; r < 3; r++) for (let a = 0; a < SD; a++) { const b = (a + 1) % SD, p = r * SD + a, q = r * SD + b; IDX.push(p, q, p + SD, q, q + SD, p + SD); } for (let a = 1; a < SD - 1; a++) IDX.push(0, a + 1, a, 3 * SD, 3 * SD + a, 3 * SD + a + 1);
  function sides(c) { const P = c.poly.map((p, a) => ({ x: p[0], y: p[1], e: c.nb[a].key, l: c.nb[a].len })); while (P.length > SD) { let m = 0; P.forEach((p, i) => { if (p.l < P[m].l) m = i; }); const q = P[(m + 1) % P.length]; P[m].x = (P[m].x + q.x) / 2; P[m].y = (P[m].y + q.y) / 2; P[m].e = q.e; P[m].l = q.l; P.splice((m + 1) % P.length, 1); } while (P.length < SD) P.push(P[P.length - 1]); return P; }
  function stone(c, own, A, o, cx, cy, cz) {
    const P = sides(c), r = rng(c.key), tone = 0.84 + r() * 0.26, sh = [0.80, 0.99, 1, 0.72 + r() * 0.12], zz = [c.k ? 0.04 : 0, 0.24 + r() * 0.12, 0.66 + r() * 0.16, 1], up = r() * 6.283, vary = (a, q, n) => (hash(c.key, a, q, n) & 255) / 255;
    // 바깥 모서리는 저마다 다르게 떨어져 나가고 위아래 면도 고르지 않다. 한 덩어리로 붙은 옆면은 그대로 맞닿는다
    for (let q = 0; q < 4; q++) for (let a = 0; a < SD; a++) {
      const p = P[a], hold = own.has(p.e) || own.has(P[(a + SD - 1) % SD].e), end = q === 0 ? 1 : q === 3 ? -1 : 0, k = hold ? (end ? 0.985 : 1) : sh[q] + (vary(a, q, 1) - 0.35) * (end ? 0.20 : 0.07), x = c.x + (p.x - c.x) * k, y = c.y + (p.y - c.y) * k, low = end * (0.10 + 0.10 * Math.cos(a / SD * 6.283 + up) + (hold ? 0 : 0.16 * vary(a, q, 3))), z = Z[c.k] + c.t * clamp(zz[q] + (end ? (q === 0 && !c.k ? low * 0.4 : low) : (vary(a, q, 3) - 0.5) * 0.14), 0, 1), v = o + q * SD + a;
      A.pos.set([x - cx, cy - y, cz - z], v * 3); A.rk.set([x, y, z], v * 3); A.cut[v] = q || c.k ? 1 : 0; A.col.fill(tone, v * 3, v * 3 + 3);
    }
  }
  const arrays = (n) => ({ pos: new Float32Array(n * 3), rk: new Float32Array(n * 3), col: new Float32Array(n * 3), cut: new Float32Array(n) });
  function stoneGeo(A, n) { const g = new THREE.BufferGeometry(), id = new Uint32Array(n * IDX.length), z = new Int8Array(n * SV * 3); for (let k = 0; k < n; k++) for (let i = 0; i < IDX.length; i++) id[k * IDX.length + i] = IDX[i] + k * SV; for (let i = 2; i < z.length; i += 3) z[i] = 127; g.setAttribute('position', new THREE.BufferAttribute(A.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(z, 3, true)); g.setAttribute('aRk', new THREE.BufferAttribute(A.rk, 3)); g.setAttribute('color', new THREE.BufferAttribute(A.col, 3)); g.setAttribute('aCut', new THREE.BufferAttribute(A.cut, 1)); g.setIndex(new THREE.BufferAttribute(id, 1)); return g; }

  // ---- 발밑 더미 ---- 막장마다 하나. 높이 그림(5cm 칸)이 비탈을 이루고, 돌은 그 위에 얹힌다. 다 차면 맨 아래 묻힌 것부터 자리를 물려준다
  const SLOTS = MOBILE ? 760 : 1300, HX = 65, HZ = 27, HS = 0.05, hx = (i) => (i - (HX - 1) / 2) * HS, hz = (j) => j * HS - 0.02;
  const scrapGeo = brokenGeo(311, { detail: 1, cuts: 8, sx: 1.1, sy: 0.7, sz: 0.9, rough: 0.05, min: 0.5 }), scrapM = new THREE.MeshStandardMaterial({ roughness: 1, color: 0xffffff }), MAXS = MOBILE ? 260 : 480;
  function newPile() {
    const A = arrays(SLOTS * SV), g = stoneGeo(A, SLOTS), m = new THREE.Mesh(g, stoneM), h = new Float32Array(HX * HZ), s = new THREE.InstancedMesh(scrapGeo, scrapM, MAXS), grp = new THREE.Group(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.castShadow = !MOBILE; s.receiveShadow = true; s.frustumCulled = false; for (let i = 0; i < MAXS; i++) { s.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); s.setColorAt(i, new THREE.Color(1, 1, 1)); } grp.add(m, s); scene.add(grp);
    return { A, g, h, s, grp, n: 0, sn: 0, bits: [], shards: [], kept: 0 };
  }
  const groundY = (p, x, z) => { const i = clamp((x / HS) + (HX - 1) / 2, 0, HX - 1.001), j = clamp((z + 0.02) / HS, 0, HZ - 1.001), a = Math.floor(i), b = Math.floor(j), u = i - a, w = j - b, h = p.h; return FLOOR + (h[b * HX + a] * (1 - u) + h[b * HX + a + 1] * u) * (1 - w) + (h[(b + 1) * HX + a] * (1 - u) + h[(b + 1) * HX + a + 1] * u) * w; };
  function heap(p, x, z, vol, r) {      // 부피만큼 돋우고, 비탈이 가파르면 옆으로 흘린다 (멈춤각 37도쯤)
    const R0 = Math.max(0.07, r * 1.1), w = []; let s = 0; for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) { const d = Math.hypot(hx(i) - x, hz(j) - z); if (d < R0) { const k = 1 - d / R0; w.push([j * HX + i, k]); s += k; } } for (const [n, k] of w) p.h[n] += vol / (HS * HS) * k / s;
    for (let t = 0; t < 14; t++) { let any = false; for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) { const n = j * HX + i; if (p.h[n] < 0.004) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= HX || v >= HZ) continue; const m = v * HX + u, d = p.h[n] - p.h[m] - HS * 0.72; if (d > 0.002) { p.h[n] -= d * 0.25; p.h[m] += d * 0.25; any = true; } } } if (!any) break; }
    const top = DROP - 0.05; for (let i = 0; i < p.h.length; i++) if (p.h[i] > top) p.h[i] = top;
  }
  const bodies = [], vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), mA = new THREE.Matrix4(), cA = new THREE.Color();
  let pile = null, shade = 2;
  function release(h, power, delay = 0) {
    const n = h.cells.length, A = arrays(n * SV), own = new Set(h.cells.map((c) => c.key)), cz = h.cells.reduce((s, c) => s + Z[c.k] + c.t / 2, 0) / n; h.cells.forEach((c, i) => stone(c, own, A, i * SV, h.x, h.y, cz)); own.clear();
    const g = stoneGeo(A, n), m = new THREE.Mesh(g, stoneM), t = h.cells.reduce((s, c) => s + c.t, 0) / n; m.castShadow = true; m.receiveShadow = true; m.position.set(X(h.x), Y(h.y), relief(h.x, h.y) - cz); scene.add(m);
    const la = Math.random() * 6.283, ll = 0.10 + Math.random() ** 1.5 * 0.55;
    bodies.push({ m, A, n, r: h.r, t, kg: h.kg, pile, wait: delay, age: 0, still: 0, lx: Math.cos(la) * ll, lz: Math.sin(la) * ll, v: new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.05 + power * 0.2, 0.18 + power * 0.32 + Math.random() * 0.25), w: new THREE.Vector3(1.2 + Math.random() * 2.2, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 2.5).multiplyScalar(0.12 / (0.05 + h.r)) });
  }
  let onLand = null;
  function stepBodies(dt) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i], m = b.m; if (b.wait > 0) { b.wait -= dt; continue; } b.age += dt; shade = 2; b.v.y -= 9.8 * dt; m.position.addScaledVector(b.v, dt);
      const sp = b.w.length(); if (sp > 1e-4) { qA.setFromAxisAngle(vA.copy(b.w).divideScalar(sp), sp * dt); m.quaternion.premultiply(qA); }
      const front = b.r * 0.55 + 0.05; if (m.position.z < front && m.position.y < -H / 2 + 0.1) { m.position.z = Math.min(front, m.position.z + dt * 0.8); b.v.z = Math.max(b.v.z, 0.25); } if (m.position.z > 1.12) { m.position.z = 1.12; b.v.z = Math.min(0, b.v.z); }
      // 바닥에 닿는 높이: 돌의 얇은 쪽이 위를 볼수록 낮게 앉는다
      vA.set(0, 0, 1).applyQuaternion(m.quaternion); const flat = Math.abs(vA.y), half = lerp(b.r * 0.72, b.t * 0.5, flat * flat), g = groundY(b.pile, m.position.x, m.position.z);
      if (m.position.y - half < g) {
        m.position.y = g + half; const hit = -b.v.y; if (hit > 0.6 && onLand) onLand(b, hit); b.v.y = hit > 0.5 ? hit * 0.22 : 0; const e = 0.05, sx = (groundY(b.pile, m.position.x + e, m.position.z) - groundY(b.pile, m.position.x - e, m.position.z)) / (2 * e), sz = (groundY(b.pile, m.position.x, m.position.z + e) - groundY(b.pile, m.position.x, m.position.z - e)) / (2 * e), f = Math.exp(-dt * 9);
        b.v.x = b.v.x * f - sx * 9.8 * dt * 0.55; b.v.z = b.v.z * f - sz * 9.8 * dt * 0.55; b.w.multiplyScalar(Math.exp(-dt * 10));
        // 넓은 쪽을 깔고 앉되, 다른 돌 위에 떨어지면 기대어 비스듬히 얹힌다
        const nl = Math.hypot(sx, 1, sz), le = Math.min(1, (g - FLOOR) / 0.05); vB.set(-sx / nl + b.lx * le, 1 / nl, -sz / nl + b.lz * le).normalize(); if (vA.dot(vB) < 0) vA.negate(); qB.setFromUnitVectors(vA, vB); qA.identity().slerp(qB, 1 - Math.exp(-dt * 9)); m.quaternion.premultiply(qA); b.still += dt;
        if ((b.still > 0.3 && Math.abs(b.v.x) + Math.abs(b.v.z) < 0.30 && vA.dot(vB) > 0.985) || b.still > 1.4) { settle(b); bodies.splice(i, 1); }
      }
    }
  }
  function settle(b) {
    const p = b.pile, m = b.m; m.position.y -= Math.min(0.02, b.t * 0.25); m.updateMatrixWorld(true);
    for (let k = 0; k < b.n; k++) { const s = (p.n++ % SLOTS) * SV, o = k * SV; for (let v = 0; v < SV; v++) { vA.fromArray(b.A.pos, (o + v) * 3).applyMatrix4(m.matrixWorld).toArray(p.A.pos, (s + v) * 3); } p.A.rk.set(b.A.rk.subarray(o * 3, (o + SV) * 3), s * 3); p.A.col.set(b.A.col.subarray(o * 3, (o + SV) * 3), s * 3); p.A.cut.set(b.A.cut.subarray(o, o + SV), s); for (const [n, q] of [['position', 3], ['aRk', 3], ['color', 3], ['aCut', 1]]) { const a = p.g.attributes[n]; a.addUpdateRange(s * q, SV * q); a.needsUpdate = true; } }
    heap(p, m.position.x, m.position.z, b.kg / 2650 * 1.35, b.r); scene.remove(m); m.geometry.dispose(); shade = 2;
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
    // 떨어지던 돌은 내려놓고 간다 (돌아왔을 때 더미가 그대로이게)
    for (const b of bodies.splice(0)) { const m = b.m; m.position.y = groundY(b.pile, m.position.x, m.position.z) + b.t * 0.5; m.position.z = Math.max(m.position.z, b.r * 0.55 + 0.05); m.quaternion.setFromUnitVectors(vA.set(0, 0, 1), vB.set(0, 1, 0)); settle(b); }
    L = l; const s = L.seed; relief = weathered(s); rough = facets(hash(s, 74), 0.042, 0.0055); for (let j = 0, n = 0; j < NY; j++) for (let i = 0; i < NX; i++, n++) { rz[n] = relief(GX[i], GY[j]); rl[n] = relief.lit; } plain();
    const type = L.kind === 'quartz' ? 'crystal' : 'copper', V = R.veinOf(L); setFace(fu, { vein: { y0: 0, slope: 0, amp: 0, freq: 1, ph: 0, hw: 0.05, wa: 0, wf: 1, wp: 0 }, host: host() }, ORES[type], HOSTS, W, oreTex(type)); setLode(THREE, lu, V, R.NX, R.NZ, R.DM); floorM.color.set(HOSTS[host()].color).multiplyScalar(0.92);
    if (cave) { drop(inCave); inCave.clear(); cave = null; } for (const k in piles) piles[k].grp.visible = k === L.kind; if (fresh && piles[L.kind]) { const p = piles[L.kind]; scene.remove(p.grp); p.g.dispose(); p.s.dispose(); delete piles[L.kind]; } if (!piles[L.kind]) piles[L.kind] = newPile(); pile = piles[L.kind];
    lay.fill(0); layT.fill(0); if (V.cleft) cave = buildCave(V.cleft); cloth.visible = !!V.cleft; reshape(-9, -9, 99, 99); for (const a of Object.values(wg.attributes)) a.clearUpdateRanges(); if (cave) cave.gems.forEach((g, i) => { if (L.crystals[i].st === 1) { g.t = 1; layOut(g, i); } }); snap = true; swing = tapping = null; shade = 2;
  }
  /** 떼어 낸 결정이 놓일 깔개 위 자리 */
  function layOut(g, i) { const n = L.crystals[i].no; g.lay = new THREE.Vector3(cloth.position.x - 0.24 + (n % 7) * 0.082, FLOOR + 0.022 + g.c.r * 0.8, cloth.position.z + (n < 7 ? -0.06 : 0.09)); g.layQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, (n * 1.7 % 1 - 0.5) * 0.5 + 0.1)); if (g.t >= 1) { g.q.position.copy(g.lay); g.q.quaternion.copy(g.layQ); } }
  function stepGems(dt) { if (!cave) return; for (const g of cave.gems) { if (g.t < 0 || g.t >= 1) continue; shade = 2; g.t = Math.min(1, g.t + dt / 1.25); const u = g.t, a = ss(0, 0.35, u), b = ss(0.30, 1, u); vA.copy(g.home).addScaledVector(vB.set(0, 1, 0).applyQuaternion(g.turn), 0.07 * a); vA.z += 0.10 * a; g.q.position.lerpVectors(vA, g.lay, b); g.q.position.z += Math.sin(b * Math.PI) * 0.18; g.q.quaternion.slerpQuaternions(g.turn, g.layQ, b); } }

  // ---- 맞는 순간 ----
  const box = (r) => { let a = r.x - 0.04, b = r.y - 0.04, c = r.x + 0.04, d = r.y + 0.04; const add = (x, y, m) => { a = Math.min(a, x - m); b = Math.min(b, y - m); c = Math.max(c, x + m); d = Math.max(d, y + m); }; add(r.x, r.y, r.R + 0.09); for (const h of r.chunks) for (const q of h.cells) add(q.x, q.y, 0.11); return [a, b, c, d]; };
  function impact(r, p) {
    const big = r.chunks.length ? Math.sqrt(r.kg) : 0, hc = HOSTS[host()].color, k = r.power; reshape(...box(r));
    r.chunks.forEach((h, i) => release(h, k, i ? Math.min(0.22, i * 0.018) : 0));
    if (r.tool === 'pick') { scrap(p.x, p.y, p.z, Math.round(3 + k * 7), 0.5 + k * 0.7, hc); puff(p.x, p.y, p.z, 1 + Math.round(k * 2 + Math.min(2, big * 0.6)), 0.20 + k * 0.28 + big * 0.05); if (r.chunks.length) puff(X(r.chunks[0].x), Y(r.chunks[0].y) - 0.05, p.z, Math.min(3, 1 + r.chunks.length >> 1), 0.22, 0.24, -0.45); stopT = (r.chunks.length ? 0.055 : 0.03) + k * 0.05 + Math.min(0.04, big * 0.012); punch = 0.32 + k * 0.45 + Math.min(0.35, big * 0.11); shake = Math.max(shake, 0.15 + k * 0.6 + Math.min(0.7, big * 0.20)); if (L.kind === 'quartz') flint(p.x, p.y, p.z + 0.02, Math.round((0.15 + r.rich * 0.85) * (5 + k * 26)), k); }
    else { scrap(p.x, p.y, p.z, 2 + (r.chunks.length ? 4 : 0), 0.35, r.crystals.length ? 0xe6eaee : hc, 0.7); if (r.chunks.length) puff(p.x, p.y, p.z, 1, 0.16); shake = Math.max(shake, 0.07); if (r.rich > 0.3 && L.kind === 'quartz') flint(p.x, p.y, p.z + 0.01, 3, 0.2); }
    for (const e of r.crystals) { const g = cave.gems[e.i], q = g.home; if (e.type === 'broke') { shatter(g); } else if (e.type === 'free') { g.t = 0; g.cr.forEach((f) => { f.visible = false; }); layOut(g, e.i); } else if (e.type === 'crack') scrap(q.x + g.c.ax * g.c.len * 0.5, q.y - g.c.ay * g.c.len * 0.5, q.z - g.c.az * g.c.len * 0.5, 4, 0.4, 0xeef2f5, 0.6); }
  }
  // 깨진 결정: 조각으로 흩어져 더미에 섞인다
  const shardG = [0, 1, 2, 3].map((k) => {      // 길쭉하고 모난 조각: 네모 기둥의 끝이 비스듬히 부러졌다
    const r = rng(701 + k * 9), ring = (y, s) => [0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2 + (r() - 0.5) * 0.9, q = s * (0.45 + r() * 0.5); return [Math.cos(a) * q, y + (r() - 0.5) * 0.9, Math.sin(a) * q * 0.7]; }), a = ring(-0.95, 0.75), b = ring(0.95, 0.55), v = [], tri = (...t) => t.forEach((p) => v.push(...p));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(a[i], b[i], b[j]); tri(a[i], b[j], a[j]); } tri(a[0], a[1], a[2]); tri(a[0], a[2], a[3]); tri(b[0], b[2], b[1]); tri(b[0], b[3], b[2]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  });
  function shatter(g) { const n = 5 + Math.round(g.c.kg * 14), c = g.c; for (let i = 0; i < Math.min(12, n); i++) { const u = (i + 0.5) / n, m = new THREE.Mesh(shardG[i % 4], dullQ); m.scale.setScalar(Math.cbrt(c.kg / 2650 / n) * 0.72); m.position.set(g.home.x + c.ax * c.len * u, g.home.y - c.ay * c.len * u, g.home.z - c.az * c.len * u); m.quaternion.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, 0.6).normalize(); m.castShadow = true; pile.grp.add(m); pile.shards.push({ m, r: m.scale.x * 0.5, v: new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.3 + Math.random() * 0.7, 0.8 + Math.random() * 0.8), w: 8 + Math.random() * 8 }); } }
  function stepShards(dt) { for (const p of Object.values(piles)) for (const s of p.shards) { if (!s.v) continue; shade = 2; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.position.z = Math.max(0.05, s.m.position.z); s.m.rotateX(s.w * dt); const g = groundY(p, s.m.position.x, s.m.position.z) + s.r; if (s.m.position.y < g) { s.m.position.y = g; if (s.v.y < -0.9) { s.v.multiplyScalar(0.45); s.v.y = Math.abs(s.v.y) * 0.5; s.w *= 0.5; } else s.v = null; } } }

  // ---- 카메라 ---- 세로 화면은 폭, 가로 화면은 높이를 정해 둔다. 겨눈 쪽을 천천히 따라가고, 발밑을 내려다볼 수 있다
  const cam = { x: W / 2, y: H * 0.74, z: 1, zt: 1, down: 0, px: 0, py: 0 }, view = { w: 1, h: 1, half: 0.6, dist: 2 };
  function resize(w, h, ratio) { view.w = w; view.h = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); camera.aspect = w / h; const span = w < h ? 1.02 / camera.aspect : h < 520 ? 1.40 : 1.96; camera.fov = w < h ? 56 : h < 520 ? 42 : 44; view.half = span / 2; view.dist = view.half / Math.tan(camera.fov * Math.PI / 360); camera.updateProjectionMatrix(); }
  function place(dt, aim, down) {
    cam.z += (cam.zt - cam.z) * Math.min(1, dt * 8); cam.down += ((down ? 1 : 0) - cam.down) * Math.min(1, dt * 5); const hh = view.half * cam.z, hw = hh * camera.aspect, k = Math.min(1, dt * (aim && aim.pan ? 60 : aim && aim.held ? 0.9 : 3.2));
    let tx = cam.x, ty = cam.y; if (aim) { if (aim.pan) { tx = clamp(cam.x + cam.px, aim.x - hw * 0.72, aim.x + hw * 0.72); ty = clamp(cam.y + cam.py, aim.y - hh * 0.55, aim.y + hh * 0.42); cam.px = cam.py = 0; } else { tx = lerp(W / 2, aim.x, clamp(1.15 - hw / (W * 0.62), 0, 1)); ty = lerp(H * 0.74, aim.y + hh * 0.12, clamp(1.05 - hh / H, 0, 1)); } } tx = clamp(tx, Math.min(W / 2, hw * 0.72), Math.max(W / 2, W - hw * 0.72)); ty = clamp(ty, H * 0.16, H); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    shake = Math.max(0, shake - dt * 3.2); punch = Math.max(0, punch - dt * 7); const sh = shake * 0.022, pk = punch * punch, D = view.dist * cam.z + 0.05, d = ss(0, 1, cam.down), cx = X(cam.x), cy = Y(cam.y), wide = camera.aspect < 1 ? 1 : 0;
    camera.position.set(lerp(cx - 0.20 * cam.z, clamp(cx, -0.45, 0.45), d) + Math.sin(time * 0.4) * 0.012 + (Math.random() - 0.5) * sh, lerp(cy + 0.16 * cam.z, FLOOR + 1.45 + wide * 0.25, d) + Math.sin(time * 0.31) * 0.010 + (Math.random() - 0.5) * sh - pk * 0.02 + heave * 0.016, lerp(D + heave * 0.05 - pk * 0.08, 2.05 + wide * 0.45, d));
    vA.set(lerp(cx, clamp(cx, -0.45, 0.45), d), lerp(cy - 0.03, FLOOR + 0.12, d), lerp(-0.04, 0.72, d)); camera.lookAt(vA); head.position.set(camera.position.x + 0.42, camera.position.y + 0.42, camera.position.z - 0.1); head.target.position.copy(vA); head.intensity = 3.6 * Math.max(1, view.dist * cam.z / 1.9) ** 1.3;
  }
  /** 화면 점 → 면 좌표 (겉의 굴곡을 따라) */
  function faceAt(px, py) { vA.set(px / view.w * 2 - 1, 1 - py / view.h * 2, 0.5).unproject(camera).sub(camera.position).normalize(); let z = 0, x = 0, y = 0; for (let i = 0; i < 7; i++) { const t = (z - camera.position.z) / vA.z; x = camera.position.x + vA.x * t + W / 2; y = H / 2 - (camera.position.y + vA.y * t); z = lerp(z, surfaceZ(x, y), i < 4 ? 1 : 0.6); } return [x, y]; }
  /** 결정이 앞을 가렸으면 그 겉 */
  function tipZ(x, y) { let z = surfaceZ(x, y); if (cave && R.openAt(L, x, y)) for (const c of L.crystals) { if (c.st) continue; const vx = c.ax * c.len, vy = c.ay * c.len, q = vx * vx + vy * vy, u = q < 1e-6 ? 1 : clamp(((x - c.x) * vx + (y - c.y) * vy) / q), d = Math.hypot(c.x + vx * u - x, c.y + vy * u - y); if (d < c.r) z = Math.max(z, relief(x, y) - (c.z + c.az * c.len * u) + Math.sqrt(c.r * c.r - d * d) * 0.8); } return z; }

  function render(dt, ui) {
    time += dt; if (!L) return; stepBodies(dt); stepScrap(dt); stepShards(dt); stepDust(dt); stepFlint(dt); stepGems(dt); const aim = ui.aim, down = ui.down;
    lu.uAim.value.set(aim ? aim.x : 0, aim ? aim.y : 0, aim ? aim.R : 0.05, aim && !down ? (aim.held ? 1 : 0.55) : 0);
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
    warm: () => { renderer.compile(scene, camera); for (let i = 0; i < 12; i++) reshape(0.2 + i * 0.12, 0.35, 0.6 + i * 0.12, 0.85); },
    /** 내려치기 시작. hit = 맞는 순간 부를 규칙 (결과를 돌려준다) */
    swing: (x, y, hit) => { const p = new THREE.Vector3(X(x), Y(y), tipZ(x, y)); swing = { t: 0, at: p, from: hands.clone().add(TIP).sub(p), th0: theta, hit, r: null }; },
    tap: (x, y, hit) => { tapping = { t: 0, at: new THREE.Vector3(X(x), Y(y), tipZ(x, y)), phi, hit, r: null }; },
    get busy() { return !!(swing || tapping); }, get falling() { return bodies.length; }, setOnLand: (f) => { onLand = f; }, info: renderer.info, _d: { composer, renderer, scene, camera, lamp, head, hemi, wallM, stoneM, lu, fu, get cave() { return cave; }, get pile() { return pile; }, bodies },
  };
}
