// craftkit.js — 붓기(도가니·거푸집)와 보석 갈기(사암·금강사 판·가죽·반지 물리기)를 눈앞에서 보는 장면 (그리기만, 상태 s.work는 읽기만)
// 대장간 근접 화면(smithface.js)이 부른다. 치수는 미터, 일하는 높이가 y = 0. 막대 대신 덩어리가 주저앉고, 쇳물 빛깔이 오르고, 돌의 젖은 윤이 마르고, 흐린 겉이 맑아지는 것을 본다
import * as THREE from 'three';
import { heatColor, RECIPES, CAST, GRIND } from './data.mjs';
import { brokenGeo, objTri } from './orekit.js';
import { NOISE, steelMat } from './forgekit.js';
import { loft, turned, makeWare, makeSetting, stoneMat, stoneGeo, lowOf, METAL, clearMat } from './wares.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7 + 3.3) * 43758.5453; return v - Math.floor(v); };
const mesh = (g, m, x = 0, y = 0, z = 0, p = null) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; if (p) p.add(q); return q; };
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const objPos = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;'); };
/** 흙·모래·돌처럼 얼룩진 겉. f = 얼룩 촘촘함, u가 있으면 달아오른 빛 uHot을 더한다 */
function earth(color, f = 60, k = 0.35, rough = 0.95, u = null) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough });
  m.onBeforeCompile = (sh) => { objPos(sh); if (u) Object.assign(sh.uniforms, u); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO;${u ? ' uniform vec3 uHot;' : ''}${NOISE}`)
    .replace('#include <color_fragment>', `float e1 = nn(vO * ${f.toFixed(1)}), e2 = nn(vO * ${(f * 4.7).toFixed(1)}); diffuseColor.rgb *= 1.0 + ${k.toFixed(2)} * (e1 * 1.2 + e2 * 0.8 - 1.0);${u ? ' diffuseColor.rgb *= 1.0 - 0.72 * clamp(uHot.r * 2.2, 0.0, 1.0);' : ''}`)
    .replace('#include <emissivemap_fragment>', u ? 'totalEmissiveRadiance += uHot * (0.7 + 0.6 * e1);' : ''); };
  m.customProgramCacheKey = () => `earth${f}:${k}:${u ? 1 : 0}`; return m;
}
const planks = (T, c) => once('pl' + c, () => objTri(new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 }), T.planks || T.cutwood, 4.5, { ns: 0.6 }));
const wood = (T, c = 0xa87c50) => once('wd' + c, () => objTri(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }), T.cutwood || T.planks, 14, { ns: 0.4 }));

// ================= 붓기 =================
const POT = { r0: 0.029, r1: 0.0375, h: 0.086, wall: 0.0062 };
/** 도가니: 흙으로 빚은 잔, 한쪽 입술이 부리로 빠졌다 (+x) */
function potGeo() {
  const N = 48, lip = (a, k) => 1 + k * 0.20 * Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / 0.42) ** 2)), R = [[POT.r0 * 0.80, 0, 0], [POT.r0 + 0.003, 0.004, 0], [lerp(POT.r0, POT.r1, 0.5) + POT.wall, POT.h * 0.5, 0], [POT.r1 + POT.wall, POT.h * 0.93, 0.7], [POT.r1 + POT.wall * 0.72, POT.h, 1], [POT.r1, POT.h * 0.985, 1], [lerp(POT.r0, POT.r1, 0.72), POT.h * 0.72, 0], [POT.r0, 0.016, 0], [POT.r0 * 0.72, 0.010, 0]];
  return loft(R.map(([r, y, k]) => Array.from({ length: N }, (_, i) => { const a = i / N * TAU; return V(Math.cos(a) * r * lip(a, k), y - 0.005 * k * (lip(a, 1) - 1) / 0.20, Math.sin(a) * r); })), { loop: true, crease: 0.45 });
}
/** 쇳물: 도가니 속만 보이게 자른다. 위에 뜬 찌꺼기는 걷어 낸 만큼 사라진다 */
function meltMat(u) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.18, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform mat4 uInv; uniform vec4 uCup; uniform vec3 uGlow, uCol; uniform float uSkin, uSweep, uTm; float mk = 0.0;${NOISE}`)
      .replace('#include <color_fragment>', `vec3 pp = (uInv * vec4(vW, 1.0)).xyz; if (length(pp.xz) > mix(uCup.x, uCup.y, clamp(pp.y / uCup.z, 0.0, 1.0)) + 0.0008 || pp.y > uCup.z || pp.y < 0.004) discard;
        float n1 = nn(vec3(pp.xz * 95.0, 1.0)) * 0.6 + nn(vec3(pp.xz * 230.0, 4.0)) * 0.4, sk = uSkin - uCup.w * smoothstep(-0.012, 0.012, pp.x - uSweep), crust = smoothstep(0.0, 0.09, sk * 1.25 - n1), wv = nn(vec3(pp.xz * 60.0, uTm * 0.9));
        diffuseColor.rgb = mix(uCol * (0.80 + 0.35 * wv), vec3(0.115, 0.095, 0.080) * (0.55 + 0.9 * nn(vec3(pp.xz * 420.0, 2.0))), crust); mk = crust;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.95, mk);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.0, mk);')
      .replace('#include <normal_fragment_maps>', '{ float w0 = nn(vec3(pp.xz * 44.0, uTm * 1.3)), wx = nn(vec3((pp.xz + vec2(0.004, 0.0)) * 44.0, uTm * 1.3)) - w0, wz = nn(vec3((pp.xz + vec2(0.0, 0.004)) * 44.0, uTm * 1.3)) - w0, ck = nn(vec3(pp.xz * 210.0, 7.0)); normal = normalize(normal + (viewMatrix * vec4(wx, 0.0, wz, 0.0)).xyz * mix(0.55, 2.0, mk) + mk * 0.25 * (ck - 0.5)); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uGlow * mix(0.75 + 0.45 * wv, 0.10 + 0.9 * smoothstep(0.60, 0.80, nn(vec3(pp.xz * 150.0, 3.0))) * 0.5, mk);');
  };
  m.customProgramCacheKey = () => 'melt'; return m;
}
/** 거푸집 조각들. at(a 둘레, v 높이(0~1), side 0 안 | 1 겉) → 자리. 조각끼리 들쭉날쭉한 금으로 맞물린다 */
function shards(at, K, LV, mat, arc = [0, TAU], jag = 0.10) {
  const out = [], [A0, A1] = arc, full = A1 - A0 > 6.2;
  const fb = (b, l, v) => { const q = full ? b % K : b; if (!full && (b === 0 || b === K)) return 0; return Math.sin(v * Math.PI) * ((hash(q, l) - 0.5) * 2.4 + Math.sin(v * 9 + q * 2.1 + l) * 0.5) * jag; }, gl = (l, b, u) => (l === 0 || l === LV.length - 1 ? 0 : Math.sin(u * Math.PI) * ((hash(b, l + 20) - 0.5) * 2 + Math.sin(u * 8 + b * 1.7) * 0.5) * jag * 0.55);
  for (let l = 0; l + 1 < LV.length; l++) for (let b = 0; b < K; b++) {
    const NA = 9, NB = 7, P = (i, j, s) => { const u = i / NA, v = j / NB, a = lerp(b + fb(b, l, v), b + 1 + fb(b + 1, l, v), u) / K * (A1 - A0) + A0, y = lerp(LV[l] + gl(l, b, u), LV[l + 1] + gl(l + 1, b, u), v); return at(a, y, s); }, R = [];
    // 겉 → 옆 → 안 → 옆으로 도는 고리를 높이로 잇는다
    for (let j = 0; j <= NB; j++) { const r = []; for (let i = 0; i <= NA; i++) r.push(P(i, j, 1)); for (let i = NA; i >= 0; i--) r.push(P(i, j, 0)); R.push(r); }
    const g = loft(R), c = V(); g.computeBoundingBox(); g.boundingBox.getCenter(c); g.translate(-c.x, -c.y, -c.z); const h = g.toNonIndexed(); crisp(h); const m = mesh(h, mat, c.x, c.y, c.z); m.userData = { at: c.clone(), out: at((b + 0.5) / K * (A1 - A0) + A0, (LV[l] + LV[l + 1]) / 2, 1).sub(at((b + 0.5) / K * (A1 - A0) + A0, (LV[l] + LV[l + 1]) / 2, 0)).normalize(), k: hash(b * 7 + l * 3, 5), l, b }; out.push(m);
  }
  return out;
}
/** 겉은 매끈하게, 깨진 옆은 모나게 */
function crisp(g) { const P = g.attributes.position, N = new Float32Array(P.count * 3), a = V(), b = V(), c = V(), m = new Map(), F = []; for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); b.sub(a); c.sub(a); const f = b.clone().cross(c); F.push(f); for (let k = 0; k < 3; k++) { const q = `${P.getX(i + k).toFixed(5)},${P.getY(i + k).toFixed(5)},${P.getZ(i + k).toFixed(5)}`; if (!m.has(q)) m.set(q, []); m.get(q).push(i + k); } } for (const l of m.values()) for (const q of l) { const f = F[(q / 3) | 0], n = V(), fl = f.length() || 1e-9; for (const w of l) { const h = F[(w / 3) | 0], hl = h.length() || 1e-9; if (h.dot(f) / (hl * fl) > 0.62) n.add(h); } n.normalize(); N[q * 3] = n.x; N[q * 3 + 1] = n.y; N[q * 3 + 2] = n.z; } g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); }
const BELL = [[0.0610, 0], [0.0622, 0.0030], [0.0600, 0.0085], [0.0530, 0.0190], [0.0460, 0.0340], [0.0405, 0.0520], [0.0372, 0.0700], [0.0352, 0.0860], [0.0325, 0.0950], [0.0255, 0.1010], [0.0180, 0.1300]], SHELL = [[0.0920, -0.03], [0.0930, 0.004], [0.0860, 0.030], [0.0745, 0.068], [0.0660, 0.104], [0.0590, 0.126], [0.0480, 0.140], [0.0300, 0.148]];
const prof = (L, y) => { for (let i = 0; i + 1 < L.length; i++) if (y <= L[i + 1][1]) return lerp(L[i][0], L[i + 1][0], clamp((y - L[i][1]) / (L[i + 1][1] - L[i][1]))); return L[L.length - 1][0]; };
/** 거푸집 하나: 모래 상자에 세운 흙 거푸집과 물받이 깔때기. userData = { bits 깨질 조각, cup 쇳물 받는 자리, funnel, inner 속에서 나올 것 } */
export function mould(T, key, { box = true } = {}) {
  const g = new THREE.Group(), hot = { uHot: { value: new THREE.Color(0, 0, 0) } }, clay = earth(0x9a7350, 70, 0.42, 0.96, hot), bell = key === 'bell', bits = [];
  if (box) {
    const w = planks(T, 0xa5835e), sand = new THREE.PlaneGeometry(0.348, 0.268, 34, 26), P = sand.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, 0.004 * Math.sin(x * 38 + 1) * Math.sin(y * 44) + 0.003 * Math.sin(x * 91 + y * 63) + 0.012 * Math.exp(-(((Math.hypot(x, y) - 0.105) / 0.022) ** 2))); } sand.rotateX(-Math.PI / 2); sand.computeVertexNormals(); mesh(sand, earth(0xb99768, 260, 0.30), 0, 0, 0, g);
    for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(0.40, 0.095, 0.020), w, 0, -0.030, s * 0.144, g); mesh(new THREE.BoxGeometry(0.020, 0.095, 0.268), w, s * 0.184, -0.030, 0, g); }
  }
  let cy, inner;
  if (bell) {
    bits.push(...shards((a, y, s) => { const r = s ? prof(SHELL, y) * (1 + 0.012 * Math.sin(a * 5 + y * 60)) : Math.min(prof(SHELL, y) - 0.012, prof(BELL, Math.max(0, y)) + 0.0012); return V(Math.cos(a) * r, y, Math.sin(a) * r); }, 5, [-0.028, 0.062, 0.148], clay)); cy = 0.146;
    inner = makeWare(T, 'bell'); inner.position.y = 0.003;
  } else {
    // 접시: 모래에 세운 두 쪽짜리 둥근 거푸집. 앞쪽이 깨져 나가고 뒤쪽은 남는다
    const C = 0.066, RO = 0.134, zi = (r) => (r < 0.074 ? 0.0165 : r < 0.084 ? lerp(0.0165, 0.0060, (r - 0.074) / 0.010) : 0.0045) + 0.0012, at = (sg) => (a, r, s) => V(Math.cos(a) * r, C + Math.sin(a) * r, s ? sg * (0.030 * (1 - 0.10 * (r / RO) ** 6) + 0.0010 * Math.sin(a * 7 + r * 90)) : r > 0.1145 ? sg * 0.0004 : sg > 0 ? zi(r) : -0.0012);
    bits.push(...shards(at(1), 5, [0.003, 0.068, RO], clay)); const back = shards(at(-1), 3, [0.003, RO], clay, [0, TAU], 0); for (const m of back) g.add(m); cy = C + RO - 0.004;
    inner = makeWare(T, 'plate'); inner.rotation.x = Math.PI / 2; inner.position.set(0, C, -0.0008);
  }
  const raw = earth(bell ? 0xa8783c : 0x9fa3a0, 130, 0.35, 0.55); raw.metalness = 0.45; inner.traverse((q) => { if (q.isMesh && (q.material === METAL.bronze() || q.material === METAL.tin())) q.material = raw; }); inner.visible = false; g.add(inner);
  const fun = mesh(turned([[0.0070, 0], [0.0300, 0.001], [0.0315, 0.014], [0.0290, 0.0245], [0.0255, 0.0250], [0.0210, 0.0190], [0.0095, 0.0060], [0.0070, 0.0040]], 40, 0.5), clay, 0, cy, 0, g); fun.userData = { at: fun.position.clone(), out: V(0.35, 0.9, 0.5).normalize(), k: 0.4, l: 9, b: 0 };
  for (const b of bits) g.add(b);
  Object.assign(g.userData, { bits: [...bits, fun], cup: V(0, cy + 0.0165, 0), funnel: fun, inner, hot: hot.uHot.value, bell }); return g;
}

// ================= 갈기 =================
/** 갈이판 겉: 젖은 데는 짙고 반들거리고, 마르면 가장자리부터 부옇게 돌아온다. 오간 자리에는 돌가루가 낀다 */
function lapMat(k, u) {
  const C = { rough: [0xc7a578, 190, 0.34], fine: [0x7d6650, 90, 0.30], polish: [0x9c6a40, 70, 0.30] }[k], m = new THREE.MeshStandardMaterial({ color: C[0], roughness: 0.92 });
  m.onBeforeCompile = (sh) => {
    objPos(sh); Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; uniform float uWet, uUse, uKind; float wetK = 0.0;${NOISE}`)
      .replace('#include <color_fragment>', `vec3 r1 = vec3(0.80 * vO.x + 0.60 * vO.z, vO.y, 0.80 * vO.z - 0.60 * vO.x), r2 = vec3(0.45 * vO.x - 0.893 * vO.z, vO.y, 0.45 * vO.z + 0.893 * vO.x); float g1 = nn(r1 * ${C[1].toFixed(1)}), g2 = nn(r2 * ${(C[1] * 3.7).toFixed(1)}) * 0.6 + nn(r1 * ${(C[1] * 6.1).toFixed(1)}) * 0.4, pat = nn(vO * 24.0) * 0.55 + nn(vO * 71.0) * 0.25, top = smoothstep(-0.004, -0.001, vO.y), way = exp(-vO.x * vO.x / 0.0016) * smoothstep(0.125, 0.085, abs(vO.z));
        diffuseColor.rgb *= 1.0 + ${C[2].toFixed(2)} * (g1 + g2 - 1.0); if (uKind > 0.5 && uKind < 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.052, 0.055) * (0.6 + 0.9 * g2), top * smoothstep(0.30, 0.62, pat + way * 0.45) * 0.80);
        diffuseColor.rgb = mix(diffuseColor.rgb, (uKind < 0.5 ? vec3(0.62, 0.52, 0.38) : uKind < 1.5 ? vec3(0.21, 0.19, 0.18) : vec3(0.52, 0.26, 0.14)), top * way * uUse * (0.35 + 0.35 * nn(vec3(vO.x * 160.0, 1.0, vO.z * 26.0))));
        wetK = top * smoothstep(0.0, 0.16, uWet * 1.30 - pat - 0.35 * smoothstep(0.045, 0.085, abs(vO.x)) + 0.10 * way) * (uKind > 1.5 ? 0.35 : 1.0); diffuseColor.rgb *= mix(1.0 + 0.16 * top * (1.0 - uWet), 0.55, wetK);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.10 + 0.12 * g1, wetK);')
      .replace('#include <normal_fragment_maps>', '{ vec3 q = r1 * 330.0; float c = nn(q); normal = normalize(normal - (viewMatrix * vec4(nn(q + vec3(0.4, 0.0, 0.0)) - c, 0.0, nn(q + vec3(0.0, 0.0, 0.4)) - c, 0.0)).xyz * mix(0.55, 0.05, wetK)); }');
  };
  m.customProgramCacheKey = () => 'lap' + k; return m;
}
const slab = (w, d, h, e = 0.004) => { const R = []; for (const [y, k] of [[-h, 0], [-e, 0], [-e * 0.3, e * 0.3], [0, e]]) R.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => { const x = a * (w / 2 - k), z = b * (d / 2 - k), c = 0.006; return a * b > 0 ? [V(x, y, z - b * c), V(x - a * c, y, z)] : [V(x - a * c, y, z), V(x, y, z - b * c)]; })); return loft(R, { crease: 0.7 }); };
const LAP = { rough: -0.27, fine: 0, polish: 0.27, set: 0.60 };
/** 보석 갈이 작업대: 사암·금강사 바른 나무판·가죽, 물 대접, 가루 접시. small = 앞마당·아이콘용(다리까지), M(이름) = 앞마당에서 쓸 재질(멀리서 보니 그리기 한 번에 묶이는 것으로) */
export function bench(T, { small = false, u = null, M = null } = {}) {
  const g = new THREE.Group(), w = M ? M('planks') : planks(T, 0xa9875f), wd = (c) => (M ? M('wood') : wood(T, c)), U = u || { uWet: { value: 0.6 }, uUse: { value: 0.5 } }, kind = { rough: 0, fine: 1, polish: 2 };
  mesh(new THREE.BoxGeometry(small ? 0.92 : 1.56, 0.038, 0.46), w, small ? 0 : 0.10, -0.057, 0, g);
  for (const k of ['rough', 'fine', 'polish']) { const m = M ? M(k) : lapMat(k, { ...U, uKind: { value: kind[k] } }); mesh(slab(0.170, 0.270, k === 'rough' ? 0.038 : 0.026), m, LAP[k], k === 'rough' ? 0 : 0, 0.01, g); if (k !== 'rough') mesh(new THREE.BoxGeometry(0.150, 0.014, 0.250), w, LAP[k], -0.032, 0.01, g); }
  // 물 대접과 솔, 금강사 접시
  const bx = -0.135, bz = -0.155; mesh(turned([[0.026, 0], [0.030, 0.004], [0.050, 0.022], [0.055, 0.036], [0.0515, 0.0365], [0.046, 0.024], [0.026, 0.008], [0, 0.007], [0, 0]], M ? 20 : 48, 0.6), wd(0x9c7044), bx, -0.038, bz, g); mesh(new THREE.CircleGeometry(0.0475, 36).rotateX(-Math.PI / 2), M ? M('water') : once('water', () => new THREE.MeshStandardMaterial({ color: 0x3e4f50, roughness: 0.05, metalness: 0 })), bx, -0.0085, bz, g);
  mesh(turned([[0.020, 0], [0.034, 0.010], [0.036, 0.015], [0.0325, 0.0150], [0.018, 0.0050], [0, 0.0045], [0, 0]], M ? 18 : 40, 0.6), M ? M('clay') : earth(0x9d6240, 60, 0.3, 0.8), 0.135, -0.038, bz, g); { const p = new THREE.SphereGeometry(0.028, 24, 10, 0, TAU, 0, Math.PI / 2); p.scale(1, 0.42, 1); mesh(p, M ? M('fine') : earth(0x4a4644, 420, 0.5), 0.135, -0.030, bz, g); }
  if (small) {
    for (const [x, z] of [[-0.40, -0.18], [0.40, -0.18], [-0.40, 0.18], [0.40, 0.18]]) { const l = mesh(new THREE.CylinderGeometry(0.022, 0.027, 0.60, 8), wd(0x8a6442), x * 1.02, -0.365, z * 1.02, g); l.rotation.set(z > 0 ? -0.09 : 0.09, 0, x > 0 ? 0.09 : -0.09); }
    mesh(new THREE.BoxGeometry(0.78, 0.030, 0.030), w, 0, -0.50, 0.19, g); const d = dop(T, 'cab'); if (M) d.traverse((q) => { if (q.isMesh) q.material = M('wood'); }); d.position.set(0.10, -0.030, 0.19); d.rotation.set(0, 0.5, Math.PI / 2); g.add(d);
  }
  return g;
}
/** 돌을 붙인 손잡이: 나무 막대 끝에 송진. 아래(y=0)가 돌 자리 */
function dop(T, k) {
  const g = new THREE.Group(), [r, L] = { cab: [0.0055, 0.115], rstone: [0.013, 0.075], pane: [0.012, 0.040] }[k], pitch = once('pitch', () => new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.35 }));
  if (k === 'pane') { mesh(new THREE.BoxGeometry(0.030, 0.007, 0.046), pitch, 0, 0.0055, 0, g); const s = mesh(turned([[0.0105, 0], [0.0085, 0.010], [0.0090, 0.020], [0.0150, 0.030], [0.0155, 0.036], [0.0100, 0.043], [0, 0.044], [0, 0]], 28, 0.5), wood(T, 0xa9784a), 0, 0.008, 0, g); s.scale.set(1, 1, 1.35); return g; }
  mesh(turned([[r * 1.7, 0], [r * 1.8, r * 0.5], [r * 1.15, r * 1.9], [0, r * 2.0], [0, 0]], 24, 0.4), pitch, 0, 0, 0, g); mesh(turned([[r * 0.9, r * 0.8], [r, r * 2.6], [r * 0.82, L * 0.55], [r * 1.1, L * 0.92], [r * 0.7, L], [0, L], [0, r * 0.8]], 20, 0.4), wood(T, 0xb48a5a), 0, 0, 0, g); return g;
}

/**
 * 장면 붙이기. at = { hx 화덕 자리 }. 돌려주는 것: { tick(w, dt) → 카메라가 볼 곳 { x, y, z, w 보일 너비, h 보일 높이, el 내려다보는 각 }, show(key), hit(), … }
 * fx = { sparks(x, y, z, n, v, T, up), steam(x, y, z, k), dust(x, y, z) }
 */
export function createCraft({ scene, T, W, fx, hx, ham, hamT, MOBILE }) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const col = new THREE.Color(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = V(), v2 = V(), v3 = V(), e1 = new THREE.Euler();
  let time = 0, key = null, kind = null, first = true, hot = 0, tap = null, showT = 0, carry = 0;
  const glowOf = (t, out) => out.setHex(heatColor(t)).multiplyScalar(Math.max(0, t - 0.36) * 2.4);

  // ---- 붓기 ----
  const MX = -0.62, cast = new THREE.Group(), potG = new THREE.Group(), pot = mesh(potGeo(), null), cu = { uInv: { value: new THREE.Matrix4() }, uCup: { value: new THREE.Vector4(POT.r0, POT.r1, POT.h, 0.333) }, uGlow: { value: new THREE.Color() }, uCol: { value: new THREE.Color() }, uSkin: { value: 0 }, uSweep: { value: 1 }, uTm: { value: 0 } }, potHot = { uHot: { value: new THREE.Color(0, 0, 0) } };
  root.add(cast); pot.material = earth(0x7c6a5c, 80, 0.5, 0.9, potHot); potG.add(pot); cast.add(potG); const liq = mesh(new THREE.PlaneGeometry(0.13, 0.13).rotateX(-Math.PI / 2), meltMat(cu)); liq.castShadow = false; cast.add(liq);
  mesh(new THREE.BoxGeometry(0.50, 0.52, 0.40), W('stonewall', 0x9a8c7c, 1.3), MX, -0.341, 0, cast);
  const lumpG = Array.from({ length: 3 }, (_, i) => brokenGeo(210 + i, { detail: 2, cuts: 9, rough: 0.06, min: 0.55 })), lumps = Array.from({ length: 9 }, (_, i) => { const m = mesh(lumpG[i % 3], new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.42 })); cast.add(m); return m; });
  // 쇳물 줄기
  const SN = 16, SR = 8, sGeo = new THREE.BufferGeometry(), sP = new Float32Array((SN + 1) * SR * 3); { const I = []; for (let i = 0; i < SN; i++) for (let k = 0; k < SR; k++) { const a = i * SR + k, b = i * SR + (k + 1) % SR; I.push(a, a + SR, b, b, a + SR, b + SR); } sGeo.setIndex(I); sGeo.setAttribute('position', new THREE.BufferAttribute(sP, 3)); }
  const streamM = new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.15, side: THREE.DoubleSide }), stream = mesh(sGeo, streamM); stream.frustumCulled = false; cast.add(stream);
  const cupM = new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.2 }), cupL = mesh(new THREE.CircleGeometry(0.0205, 32).rotateX(-Math.PI / 2), cupM); cupL.castShadow = false; cast.add(cupL);
  // 찌꺼기 걷는 쇠막대, 도가니 집게
  const fe = steelMat({ color: 0x5a5651, rough: 0.52, rust: 0.3, dent: 40, dk: 0.4 }), skim = new THREE.Group(), tong = new THREE.Group(); cast.add(skim, tong);
  { const h = mesh(new THREE.CylinderGeometry(0.0040, 0.0048, 0.52, 10), fe, 0, 0.26, 0); skim.add(h); const pl = mesh(turned([[0.0165, 0], [0.0172, 0.0016], [0.0165, 0.0032], [0, 0.0032], [0, 0]], 28, 0.7), fe); pl.position.set(0, 0.001, 0); pl.rotation.x = 0.0; skim.add(pl); }
  { const C = [], y = 0.052, r = lerp(POT.r0, POT.r1, 0.6) + POT.wall + 0.003; for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * 0.5 + s * (Math.PI * 0.95 * (1 - i / 10) + 0.10); p.push(V(Math.cos(a) * r, y, Math.sin(a) * r)); } p.push(V(s * 0.004, y + 0.004, r + 0.035), V(-s * 0.012, y + 0.020, r + 0.12), V(-s * 0.022, y + 0.080, r + 0.40)); C.push(p); } for (const p of C) tong.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 60, 0.0046, 8), fe)); const rv = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.022, 12), fe, 0, y + 0.008, r + 0.055); tong.add(rv); }
  const moulds = {}, getMould = (k) => { if (!moulds[k]) { const m = mould(T, k); m.position.set(MX, 0, 0.01); cast.add(m); m.traverse((q) => { if (q.isMesh) q.castShadow = q.receiveShadow = true; }); moulds[k] = m; } for (const q in moulds) moulds[q].visible = q === k; return moulds[k]; };
  const lip = V(POT.r1 * 1.20 + 0.003, POT.h - 0.005, 0);
  function resetMould(M) { M.userData.inner.visible = false; for (const b of M.userData.bits) { b.position.copy(b.userData.at); b.rotation.set(0, 0, 0); b.userData.v = null; b.visible = true; } }
  function castTick(w, dt) {
    const M = getMould(w.key), D = M.userData, metals = RECIPES[w.key].metal, tin = w.key === 'plate'; cu.uTm.value = time;
    if (first) { resetMould(M); carry = ['pour', 'cool', 'break'].includes(w.stage) ? 1 : 0; tap = null; for (let i = 0; i < w.taps; i++) crack(M, i + 1, true); }
    // 쇳물 빛: 구리·청동은 달아 빛나고, 주석은 빛나기도 전에 녹아 은빛 그대로다
    const Tm = w.T, Tl = Tm + 0.13, over = Math.max(0, Tm - RECIPES[w.key].melt[1]); glowOf(Tl, col).multiplyScalar(1.15); if (tin) col.multiplyScalar(Tm > 0.62 ? 0.35 : 0); cu.uGlow.value.copy(col); cu.uCol.value.set(tin ? (Tm > 0.6 ? 0xd8c89c : 0xe4e8e8) : 0xe0a050); if (!tin) cu.uCol.value.multiplyScalar(clamp(1.1 - Tm, 0.15, 1));
    potHot.uHot.value.setHex(heatColor(clamp(Tm * 0.92))).multiplyScalar(Math.max(0, Tm - 0.40) * 0.85 * (w.stage === 'cool' || w.stage === 'break' ? 0 : 1));
    const inFire = ['cold', 'melt', 'skim'].includes(w.stage); carry += ((inFire ? 0 : 1) - carry) * Math.min(1, dt * 7); if (inFire && carry < 0.02) carry = 0;
    const cup = v3.copy(D.cup).add(M.position), away = w.stage === 'cool' ? sm(0, 0.8, w.t) : w.stage === 'break' ? 1 : 0, th = w.tilt * (1.22 + 0.75 * w.fill), sway = Math.sin(time * 2.3) * 0.0008;
    // 부리가 깔때기 위에 머물고, 거기를 축으로 기운다
    const px = lerp(hx + lip.x, cup.x - 0.012, sm(0, 1, carry)) - away * 0.30, py = lerp(-0.052 + lip.y, cup.y + 0.040, sm(0, 1, carry)) + Math.sin(clamp(carry) * Math.PI) * 0.12 + sway + away * 0.10, pz = lerp(0, 0.01, carry) + away * 0.10;
    potG.position.set(px, py, pz); potG.rotation.set(0, 0, -th); pot.position.set(-lip.x, -lip.y, 0); tong.visible = carry > 0.02 && away < 1; tong.position.copy(potG.position); tong.quaternion.copy(potG.quaternion); tong.translateX(-lip.x); tong.translateY(-lip.y); potG.visible = away < 1;
    potG.updateMatrixWorld(true); cu.uInv.value.copy(pot.matrixWorld).invert();
    // 쇳물 높이: 녹을수록 차오르고, 기울이면 부리로 몰린다
    const lev = w.stage === 'cold' ? 0 : lerp(0.010, 0.066, Math.pow(w.melt, 0.8)) * (1 - 0.72 * w.fill), rest = v1.set(-lip.x, lev - lip.y, 0).applyEuler(e1.set(0, 0, -th)).add(potG.position).y, lipY = potG.position.y + 0.0016, k = sm(0, CAST.lip * 1.1, w.tilt);
    liq.visible = potG.visible && lev > 0.011 && w.fill < 1; liq.position.set(potG.position.x - lip.x * Math.cos(th) * 0.9, lerp(rest, Math.max(rest, lipY), k), pz); cu.uSkin.value = w.stage === 'melt' ? sm(0.35, 1, w.melt) * 0.9 : w.stage === 'skim' ? w.skin : 0;
    const sw = w.stage === 'skim' && w.t > 0 ? 1 - w.t / CAST.skimT : 0; cu.uSweep.value = sw ? lerp(POT.r1 + 0.02, -POT.r1 - 0.02, sm(0.18, 0.78, sw)) : 1;
    // 덩어리: 달아오르다 주저앉아 쇳물에 잠긴다
    lumps.forEach((m, i) => { const mi = 0.04 + i * 0.085, sink = clamp((w.melt - mi) / 0.24), isTin = tin || (i > 6 && metals.tin), n = tin ? 8 : 9; m.visible = inFire && sink < 1 && i < n; if (!m.visible) return; const a = i * 2.4 + 0.5, r = i % 3 === 2 ? 0.006 : 0.0165, y0 = 0.018 + Math.floor(i / 3) * 0.0215, y = Math.max(lev - 0.004, y0 * (1 - 0.35 * w.melt) - 0.010 * sink), s = 0.0155 * (1 - 0.35 * sink); m.position.set(hx + Math.cos(a) * r, -0.052 + y, Math.sin(a) * r); m.rotation.set(i * 1.3, i * 2.2, i * 0.6 + sink * 0.8); m.scale.set(s * (1 + 0.25 * sink), s * (1 - 0.78 * sink), s * (1 + 0.25 * sink)); m.material.color.set(isTin ? 0x8e9290 : 0xb0643a); glowOf(isTin ? 0 : Tm, m.material.emissive); });
    // 찌꺼기 걷기
    skim.visible = w.stage === 'skim'; if (skim.visible) { const s = sw, yk = s ? sm(0, 0.16, s) - sm(0.80, 1, s) : 0, x = s ? lerp(POT.r1 * 0.72, -POT.r1 * 0.72, sm(0.18, 0.78, s)) : POT.r1 * 1.5; skim.position.set(hx + x, lerp(0.066, -0.052 + lev + 0.0005, yk) + (s ? 0 : 0.004 * Math.sin(time * 2)), 0.004); skim.rotation.set(0.62, 0, -0.50); }
    // 줄기와 깔때기
    const run = w.stage === 'pour' && w.run && carry > 0.9, f = clamp((w.tilt - CAST.lip) / (1 - CAST.lip)); hot += ((run ? 1 : 0) - hot) * Math.min(1, dt * (run ? 16 : 9)); stream.visible = hot > 0.04; cupL.visible = w.stage === 'pour' ? w.fill > 0.01 : ['cool', 'break'].includes(w.stage) && D.funnel.position.distanceTo(D.funnel.userData.at) < 0.004;
    const lvl = w.stage === 'pour' ? clamp(0.25 + hot * 0.55) * (0.4 + 0.6 * sm(0, 0.15, w.fill)) + (w.fill > 0.92 ? (w.fill - 0.92) * 3 : 0) : 0.95; cupL.position.set(cup.x, cup.y - 0.011 + 0.0145 * clamp(lvl), cup.z); cupL.scale.setScalar(0.52 + 0.45 * clamp(lvl));
    const Tc = w.stage === 'pour' ? Tm : Math.max(0.2, Tm - 0.1); glowOf(Tc + 0.10, cupM.emissive); glowOf(Tl, streamM.emissive).multiplyScalar(1.25); if (tin) { cupM.emissive.setScalar(0); streamM.emissive.setScalar(0); } cupM.color.set(tin ? 0xd8dcda : 0xb07a3c); streamM.color.set(tin ? 0xe8ecec : 0xd08030); cupM.roughness = w.stage === 'pour' ? 0.12 : 0.55;
    if (stream.visible) {
      const a = v1.set(potG.position.x + 0.001, lipY - 0.001, pz), b = v2.set(cup.x + 0.002, cupL.position.y, cup.z), r0 = 0.0020 + 0.0042 * Math.max(f, 0.25) * hot;
      for (let i = 0; i <= SN; i++) { const t = i / SN, y = lerp(a.y, b.y, t * t * 0.75 + t * 0.25), x = lerp(a.x, b.x, Math.sqrt(t) * 0.35 + t * 0.65), z = lerp(a.z, b.z, t), r = r0 * (1.15 - 0.42 * t + 0.10 * Math.sin(t * 21 - time * 26)) * (hot < 0.9 && !run ? 1 - t * (1 - hot) : 1); for (let q = 0; q < SR; q++) { const an = q / SR * TAU, o = (i * SR + q) * 3; sP[o] = x + Math.cos(an) * r * (i ? 1 : 0.6); sP[o + 1] = y; sP[o + 2] = z + Math.sin(an) * r * (i ? 1 : 1.7); } }
      sGeo.attributes.position.needsUpdate = true; sGeo.computeVertexNormals(); if (run && !tin && Math.random() < dt * 26) fx.sparks(b.x, b.y, b.z, 2, 0.45, Tm, 1.4);
    }
    // 거푸집이 달아오르고 김이 난다
    D.hot.setHex(heatColor(clamp(tin ? 0 : 0.42 + 0.14 * w.fill))).multiplyScalar(tin || !w.fill ? 0 : (w.stage === 'break' ? 0.02 : 0.05) * w.fill);
    if (((w.stage === 'pour' && w.run) || w.stage === 'cool') && Math.random() < dt * 5) fx.steam(cup.x + (Math.random() - 0.5) * 0.05, cup.y + 0.02, cup.z, 0.5);
    if (over > 0 && w.stage === 'melt' && Math.random() < dt * 14) fx.sparks(hx, 0.02, 0, 2, 0.5, 1, 2.2);
    // 망치: 식은 거푸집을 두드려 깬다
    const br = w.stage === 'break'; ham.visible = br; if (br) { let y = 0.050 + 0.004 * Math.sin(time * 2.4), t = 0.30; const top = D.bell ? 0.118 : 0.168, hxp = MX + (D.bell ? 0.050 : 0.030) * (w.taps % 2 ? -1 : 1); if (tap) { tap.t += dt; const Q = 0.06; if (tap.t < Q) { const q = tap.t / Q; y = 0.050 * (1 - q * q); t = 0.30 * (1 - q); } else { if (!tap.hit) { tap.hit = true; crack(M, tap.n); } const q = clamp((tap.t - Q) / 0.22); y = 0.050 * Math.sin(q * Math.PI / 2); t = 0.30 * q; } if (tap.t > 0.3) tap = null; } ham.position.set(lerp(ham.position.x, hxp, Math.min(1, dt * 12)), top + y, 0.045); hamT.rotation.set(-t, 0, 0); }
    fall(M, dt); D.inner.visible = br || D.gone > 0;
    // 단 쇳물이 둘레를 비춘다 (주석은 빛나지 않는다)
    const glow = tin || br || away >= 1 ? null : { x: w.fill >= 1 ? cup.x : px - lip.x, y: py + 0.05, z: 0.05, T: Tm, k: 0.34 };
    if (inFire && carry < 0.4) return { x: hx, y: -0.004, z: 0.004, w: 0.23, h: 0.235, el: 0.98, glow: null };
    if (w.stage === 'pour') return { x: MX - 0.045, y: cup.y + 0.018, z: 0, w: 0.30, h: 0.285, el: 0.62, glow };
    return D.bell ? { x: MX, y: 0.075, z: 0.01, w: 0.32, h: 0.31, el: 0.56 } : { x: MX, y: 0.090, z: 0.01, w: 0.35, h: 0.36, el: 0.52 };
  }
  /** n번째 망치질: 금이 벌어지고, 몇 조각이 먼저 떨어진다. 마지막에 모두 무너진다 */
  function crack(M, n, quiet = false) {
    const D = M.userData, B = D.bits, last = n >= CAST.taps; D.gone = n >= 2 ? 1 : 0; if (!quiet) { fx.dust(M.position.x, 0.12, 0.06, last ? 14 : 6); }
    B.forEach((b, i) => { const go = last || (n === 2 && (b.userData.l === 9 || i % 5 === 1)) || (n === 3 && i % 5 !== 3); if (b.userData.v) return; if (go) { const o = b.userData.out; b.userData.v = V(o.x * (0.20 + 0.16 * hash(i, 2)), 0.22 + 0.26 * hash(i, 3), o.z * (0.20 + 0.16 * hash(i, 4)) + 0.05); b.userData.w = V((hash(i, 6) - 0.5) * 7, (hash(i, 7) - 0.5) * 4, (hash(i, 8) - 0.5) * 7); if (quiet) for (let q = 0; q < 60; q++) step(b, 0.03); } else { b.position.copy(b.userData.at).addScaledVector(b.userData.out, 0.0011 * n * (0.5 + b.userData.k)); b.rotation.set((b.userData.k - 0.5) * 0.02 * n, 0, (hash(i, 9) - 0.5) * 0.02 * n); } });
  }
  const step = (b, dt) => { const u = b.userData, r = 0.016; if (u.done) return; u.v.y -= 2.9 * dt; b.position.addScaledVector(u.v, dt); b.rotation.x += u.w.x * dt; b.rotation.y += u.w.y * dt; b.rotation.z += u.w.z * dt; const inBox = Math.abs(b.position.x) < 0.165 && Math.abs(b.position.z) < 0.125, fl = inBox ? r : Math.abs(b.position.x) < 0.25 && b.position.z < 0.20 ? -0.066 : -0.60; if (b.position.y < fl && u.v.y < 0) { b.position.y = fl; if (Math.abs(u.v.y) < 0.22) { u.done = true; return; } u.v.y *= -0.22; u.v.x *= 0.45; u.v.z *= 0.45; u.w.multiplyScalar(0.35); } };
  function fall(M, dt) { for (const b of M.userData.bits) if (b.userData.v) step(b, dt); }

  // ---- 갈기 ----
  const BX = 2.45, lu = { uWet: { value: 1 }, uUse: { value: 0 } }, lapG = bench(T, { u: lu }); lapG.position.set(BX, 0, 0); root.add(lapG); const piece = new THREE.Group(); root.add(piece);
  const jug = new THREE.Group(), dab = new THREE.Group(), drops = Array.from({ length: 10 }, () => mesh(new THREE.SphereGeometry(0.0022, 8, 6), clearMat(0.7, 'drop'))); root.add(jug, dab, ...drops);
  jug.add(mesh(turned([[0.018, 0], [0.026, 0.006], [0.030, 0.022], [0.025, 0.042], [0.0165, 0.052], [0.0195, 0.060], [0.0175, 0.0605], [0.0145, 0.053], [0.022, 0.042], [0.026, 0.022], [0.016, 0.006], [0, 0.005], [0, 0]], 36, 0.4), earth(0xa9683c, 70, 0.3, 0.6))); { const h = mesh(new THREE.TorusGeometry(0.014, 0.0032, 8, 20, Math.PI), jug.children[0].material, -0.0225, 0.036, 0); h.rotation.z = Math.PI / 2; jug.add(h); }
  { const p = new THREE.SphereGeometry(0.017, 24, 16); p.scale(1, 0.82, 1); dab.add(mesh(p, earth(0xb8653a, 300, 0.4), 0, 0.014, 0), mesh(turned([[0.0050, 0.026], [0.0085, 0.040], [0.0060, 0.044], [0, 0.044], [0, 0.026]], 20, 0.4), earth(0xc8b48c, 200, 0.3), 0, 0, 0)); }
  const clampG = new THREE.Group(); clampG.position.set(BX + LAP.set, -0.038, 0); root.add(clampG);
  { const w1 = wood(T, 0xa5764a), jaw = (s) => { const R = []; for (const [y, r] of [[0, 0.0170], [0.004, 0.0190], [0.052, 0.0175], [0.066, 0.0125], [0.072, 0.0100]]) R.push(Array.from({ length: 22 }, (_, i) => { const a = -Math.PI / 2 + i / 21 * Math.PI; return V(s * (Math.cos(a) * r + 0.0012), y, Math.sin(a) * r); })); return mesh(loft(s > 0 ? R : R.map((r) => r.reverse()), { crease: 0.7 }), w1); }; clampG.add(jaw(1), jaw(-1)); const b = mesh(turned([[0.0198, 0.030], [0.0208, 0.0315], [0.0208, 0.0365], [0.0198, 0.038], [0.0180, 0.038], [0.0180, 0.030]], 40, 0.6), METAL.bronze()); clampG.add(b); }
  const push = new THREE.Group(); clampG.add(push); { push.add(mesh(new THREE.CylinderGeometry(0.0011, 0.0016, 0.030, 10), METAL.iron(), 0, 0.0150, 0), mesh(turned([[0.0030, 0.028], [0.0052, 0.036], [0.0085, 0.052], [0.0095, 0.064], [0.0075, 0.072], [0, 0.074], [0, 0.028]], 24, 0.4), wood(T, 0x8c5c38))); }
  let gemKey = null, stone = null, stick = null, setting = null, rot = 0, lastSaw = 0, lift = 1;
  const formOf = (k) => (k === 'rstone' ? 'rstone' : k === 'pane' ? 'pane' : 'cab'), gemOf = (k) => Object.keys(RECIPES[k].gem)[0];
  function setPiece(k) {
    if (gemKey === k) return; gemKey = k; piece.clear(); const f = formOf(k), gm = gemOf(k); stone = mesh(stoneGeo(f, gm), stoneMat(gm)); stick = dop(T, f); piece.add(stone, stick); if (setting) { clampG.remove(setting); setting = null; }
    if (RECIPES[k].base) { setting = makeSetting(RECIPES[k].base === 'sring' ? 'silver' : 'gold', gm); setting.position.y = 0.0655 + 0.0093; clampG.add(setting); }
  }
  /** 갈린 만큼: 모양이 잡힌 정도 form, 흐린 정도 frost */
  function worn(w) { const i = ['rough', 'fine', 'polish'].indexOf(w.stage), d = w.n ? 1 - w.left / w.n : 1, P = RECIPES[w.key].pass, at = (j) => (i < 0 || i > j ? 1 : i === j ? d : 0); return { form: P[0] ? at(0) : at(1), frost: 1 - 0.18 * at(0) - 0.34 * at(1) - 0.48 * at(2) }; }
  function grindTick(w, dt) {
    setPiece(w.key); const { form, frost } = worn(w), f = formOf(w.key), set = w.stage === 'set'; stone.geometry.userData.shape(form); stone.material.userData.u.uFrost.value = frost; if (first) { lift = 1; rot = 0; }
    ham.visible = false; piece.visible = !set; clampG.visible = set || w.stage === 'polish'; push.visible = set; if (setting) setting.visible = true;
    const X = BX + (LAP[set ? 'polish' : w.stage] || 0), saw = w.saw, busy = saw && (saw.dir || saw.held || saw.still < 0.35) && !w.dip && !w.swap;
    lu.uWet.value += (w.wet - lu.uWet.value) * Math.min(1, dt * 14); lu.uUse.value = clamp((w.n - w.left) / Math.max(1, w.n) * 1.4);
    if (!set) {
      const u = saw ? saw.u : 0, R = { cab: 0.0112, rstone: 0.033, pane: 0.043 }[f], z = 0.01 + lerp(1, -1, sm(0, 1, u)) * (f === 'cab' ? 0.062 : 0.052), drift = Math.sin(w.turn * 0.9) * (f === 'cab' ? 0.030 : 0.014); rot += Math.abs(u - lastSaw) * 1.9; lastSaw = u; lift += ((busy ? 0 : 1) - lift) * Math.min(1, dt * (busy ? 18 : 6)); const L = sm(0, 1, lift);
      // 일하는 자세: 돌은 판에 엎드리고 손잡이가 위로, 돌려 가며 둥글린다. 쉬는 동안은 들어 갈린 면을 본다
      const lean = f === 'pane' ? 0 : (f === 'cab' ? 0.62 : 0.34) * (0.35 + 0.65 * form), az = f === 'pane' ? 0 : rot * 1.7; q1.setFromEuler(e1.set(Math.cos(az) * lean + 0.10, 0, Math.sin(az) * lean)); q2.setFromEuler(e1.set(f === 'pane' ? -2.05 : -2.15, 0.10, 0.16 + 0.04 * Math.sin(time * 1.1))); q1.slerp(q2, L);
      const low = lowOf(stone.geometry, q1); piece.quaternion.copy(q1); piece.position.set(X + drift * (1 - L) + 0.012 * L, lerp(-low, 0.052 + R * 0.6, L), lerp(z, 0.035, L)); if (w.swap) piece.position.x -= 0.18 * sm(0, GRIND.swap, w.swap);
      if (busy && saw.dir && w.wet <= 0 && Math.random() < dt * 22) fx.dust(piece.position.x, 0.004, piece.position.z, 1);
    }
    // 물 축이기: 물병을 기울인다 / 가죽에는 고운 가루를 두드린다
    const d = w.dip ? 1 - w.dip / GRIND.dip : 0, up = d ? Math.sin(clamp(d * 1.15) * Math.PI) : 0; jug.visible = d > 0 && w.stage !== 'polish'; dab.visible = d > 0 && w.stage === 'polish';
    if (jug.visible) { jug.position.set(X - 0.050, 0.075, -0.030 + 0.05 * d); jug.rotation.set(0, 0, -1.9 * sm(0.05, 0.4, d) + 1.2 * sm(0.8, 1, d)); } if (dab.visible) { dab.position.set(X + 0.02 * Math.sin(d * 9), 0.055 - 0.052 * Math.abs(Math.sin(d * Math.PI * 3)), -0.05 + 0.12 * d); if (Math.random() < dt * 30) fx.dust(dab.position.x, 0.004, dab.position.z, 1); }
    drops.forEach((m, i) => { const t = (d * 2.6 + i / 10) % 1; m.visible = jug.visible && up > 0.3 && d < 0.85; if (!m.visible) return; m.position.set(X - 0.028 + 0.010 * t + 0.004 * Math.sin(i * 7), lerp(0.082, 0.0, t * t), -0.028 + 0.05 * d + 0.004 * Math.cos(i * 5)); m.scale.set(1, 1.6 + t, 1); });
    if (set) {
      // 테두리 물리기: 네 군데를 차례로 눌러 접는다
      const n = w.taps, p = w.t > 0 && n ? 1 - w.t / GRIND.setT : 1, K = [0, 1, 2, 3].map((i) => (i < n - 1 ? 1 : i === n - 1 ? sm(0.12, 0.45, p) : 0)); setting.userData.fold(K); const j = p < 1 ? n - 1 : Math.min(3, n), a = j * TAU / 4 + 0.5, press = p < 1 ? Math.sin(clamp(p * 1.25) * Math.PI) : 0, [ra, rb] = setting.userData.rim, y = setting.position.y + setting.userData.rimY + 0.0016 * (1 - press) + 0.0004 * Math.sin(time * 2.4) * (1 - press); push.position.set(Math.cos(a) * ra * (1.12 - 0.14 * press), y, Math.sin(a) * rb * (1.12 - 0.14 * press)); push.rotation.set(Math.sin(a) * 0.62 + 0.10, 0, -Math.cos(a) * 0.62);
      return { x: BX + LAP.set, y: -0.038 + setting.position.y + 0.0085, z: 0, w: 0.046, h: 0.050, el: 0.74 };
    }
    return { x: X, y: f === 'cab' ? 0.012 : 0.018, z: 0.012, w: f === 'cab' ? 0.185 : 0.215, h: f === 'cab' ? 0.215 : 0.235, el: 0.90 };
  }

  // ---- 다 만든 물건 보기 ----
  /** 만든 것을 미리 지어 둔다 (보여 주는 순간 멈칫하지 않게) */
  function build(k) {
    if (wareKey === k) return; stand.clear(); wareKey = k; ware = makeWare(T, k); if (!ware) return;
    ware.traverse((q) => { if (q.isMesh && !q.material.transparent) q.castShadow = q.receiveShadow = true; }); if (RECIPES[k].metal ? /ring/.test(k) : !!RECIPES[k].base) ware.rotation.set(-0.12, 0, 0); if (k === 'knife') ware.rotation.x = -Math.PI / 2 + 0.06;
    const b = new THREE.Box3().setFromObject(ware); ware.position.y -= b.min.y - 0.0008; const c = b.getCenter(V()); ware.position.x -= c.x; ware.position.z -= c.z; stand.add(ware);
  }
  const SX = 4.2, stand = new THREE.Group(), clothM = new THREE.MeshStandardMaterial({ color: 0x3a2b3c, roughness: 0.95 }), table = mesh(new THREE.BoxGeometry(1.2, 0.05, 1.1), planks(T, 0x9a7850), SX, -0.034, 0.14); let ware = null, wareKey = null; root.add(table, stand);
  const cloth = (() => { const g = new THREE.PlaneGeometry(1, 1, 60, 60), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), r = Math.hypot(x, y); P.setZ(i, 0.020 * (Math.sin(x * 9 + y * 4) * Math.sin(y * 7 - x * 3) * sm(0.16, 0.5, r)) + 0.006 * Math.sin(x * 31 + y * 12) * sm(0.12, 0.45, r)); } g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return mesh(g, clothM, SX, 0.001, 0, root); })();
  function showTick(dt) {
    showT += dt; build(key);
    const s = ware ? ware.userData.size : 0.1; cloth.scale.set(s * 3.4, s * 3.4 * 0.55, s * 3.4); stand.position.set(SX, 0.002, 0); stand.rotation.y = -0.55 + 0.42 * sm(0, 1.9, showT); ham.visible = false;
    const h = ware ? new THREE.Box3().setFromObject(ware).max.y : 0; return { x: SX, y: Math.max(0.004, h * 0.45), z: 0, w: s * 1.5, h: s * 1.35, el: key === 'bell' || /ring|^r[^s]|pane/.test(key) ? 0.36 : 0.80 };
  }

  return {
    root,
    /** 한 프레임. w = 일감(cast·grind)이거나 null(다 만든 것 보기) */
    tick(w, dt) {
      time += dt; const k = w ? w.kind : 'show'; if (w && (w.key !== key || k !== kind)) first = true; if (w) key = w.key; kind = k; root.visible = true;
      cast.visible = k === 'cast'; lapG.visible = k === 'grind'; if (k !== 'grind') { piece.visible = clampG.visible = jug.visible = dab.visible = false; for (const d of drops) d.visible = false; } table.visible = cloth.visible = stand.visible = k === 'show';
      const f = k === 'cast' ? castTick(w, dt) : k === 'grind' ? grindTick(w, dt) : showTick(dt); first = false; return f;
    },
    show(k) { key = k; kind = 'show'; showT = 0; },
    /** 이 일감에서 보게 될 것들 (셰이더를 미리 만들 때 쓴다) */
    parts(w) { build(w.key); if (w.kind === 'cast') getMould(w.key); if (w.kind === 'grind') setPiece(w.key); return [table, cloth, stand, ...(w.kind === 'cast' ? [cast] : w.kind === 'grind' ? [lapG, piece, clampG, jug, dab, ...drops] : [])]; },
    hit(n) { tap = { t: 0, n, hit: false }; },
    reset() { first = true; root.visible = false; tap = null; },
  };
}
