// wares.js — 다 만든 물건의 모형 (그리기만, 치수는 미터). 아이콘(tools/icons3.html)과 다 만든 뒤 들여다보는 장면(smithface)이 같이 쓴다
// 생김새는 중세 유럽의 것: 도토리 꼭지 은수저, 등자 꼴 반지(깎은 면 없는 둥근 보석), 넓은 테 주석 접시, 고리 달린 종, 글자를 키우는 읽기돌
import * as THREE from 'three';
import { objTri, creaseNormals, gemGeo, gemMat } from './orekit.js';
import { NOISE, steelMat } from './forgekit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
/** 부피가 음수면 면이 뒤집힌 것: 바로 세운다 */
function solid(g) {
  const P = g.attributes.position, I = g.index.array, a = V(), b = V(), c = V(); let v = 0;
  for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(P, I[i]); b.fromBufferAttribute(P, I[i + 1]); c.fromBufferAttribute(P, I[i + 2]); v += a.dot(b.cross(c)); }
  if (v < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
  g.computeVertexNormals(); return g;
}
/** 고리(점 N개)들을 이은 겉. 끝은 막고, loop면 처음과 끝을 잇는다 */
export function loft(R, { loop = false, crease = 0 } = {}) {
  const N = R[0].length, M = R.length, P = [], I = []; for (const r of R) for (const p of r) P.push(p.x, p.y, p.z);
  const link = (i, j) => { for (let k = 0; k < N; k++) { const a = i * N + k, b = i * N + (k + 1) % N, c = j * N + k, d = j * N + (k + 1) % N; I.push(a, b, c, b, d, c); } };
  for (let i = 0; i + 1 < M; i++) link(i, i + 1); if (loop) link(M - 1, 0);
  else for (const i of [0, M - 1]) { const o = P.length / 3, m = V(); for (const p of R[i]) { P.push(p.x, p.y, p.z); m.addScaledVector(p, 1 / N); } P.push(m.x, m.y, m.z); for (let k = 0; k < N; k++) { const a = o + k, b = o + (k + 1) % N; i ? I.push(a, b, o + N) : I.push(b, a, o + N); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); solid(g);
  if (crease) { g = g.toNonIndexed(); creaseNormals(g, crease); }
  return g;
}
/** 돌려 깎은 것: 바깥 아래에서 위로, 안쪽으로 내려오는 닫힌 옆선 [[반지름, 높이], …] */
export function turned(p, n = 64, crease = 0.6) { const R = p.map(([r, y]) => Array.from({ length: n }, (_, i) => V(Math.cos(i / n * TAU) * Math.max(r, 1e-5), y, Math.sin(i / n * TAU) * Math.max(r, 1e-5)))); return loft(R, { loop: true, crease }); }
const oval = (n, a, b, e = 1) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** e, b * Math.sign(s) * Math.abs(s) ** e]; });

const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
/** 물건마다의 쇠붙이 겉: 갓 윤을 낸 빛 */
export const METAL = {
  iron: () => once('iron', () => steelMat({ color: 0x8b9096, metal: 0.72, rough: 0.42, rust: 0, dent: 60, dk: 0.30, scratch: 0.5 })),
  wrought: () => once('wrought', () => steelMat({ color: 0x5f6166, metal: 0.62, rough: 0.50, rust: 0.06, dent: 60, dk: 0.55, scratch: 0.6 })),
  dark: () => once('dark', () => steelMat({ color: 0x5c5b5b, metal: 0.62, rough: 0.55, rust: 0, dent: 90, dk: 0.6 })),
  copper: () => once('copper', () => steelMat({ color: 0xd98450, metal: 0.78, rough: 0.34, rust: 0, dent: 70, dk: 0.42 })),
  tin: () => once('tin', () => steelMat({ color: 0xa4aaa8, metal: 0.80, rough: 0.33, rust: 0, dent: 22, dk: 0.16, scratch: 0.5 })),
  silver: () => once('silver', () => steelMat({ color: 0xcdd0d3, metal: 0.78, rough: 0.29, rust: 0, dent: 90, dk: 0.12, scratch: 0.3 })),
  gold: () => once('gold', () => steelMat({ color: 0xffc648, metal: 0.80, rough: 0.24, rust: 0, dent: 120, dk: 0.10, scratch: 0.2 })),
  bronze: () => once('bronze', () => steelMat({ color: 0xd39a4e, metal: 0.76, rough: 0.34, rust: 0, dent: 40, dk: 0.14, scratch: 0.4 })),
};
const NIELLO = () => once('niello', () => new THREE.MeshStandardMaterial({ color: 0x211d1c, roughness: 0.55, metalness: 0.1 }));
const woodM = (T, c = 0xb48a5e) => once('wood' + c, () => objTri(new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 }), T.cutwood || T.planks, 16, { ns: 0.4 }));

/** 둥글게 간 보석: 빛이 든 쪽의 맞은편 속이 환하다 */
const CAB = { garnet: [0x42060c, 0xb8221e], emerald: [0x063c20, 0x22b86a], sapphire: [0x101f66, 0x4f86f4], ruby: [0x5c0412, 0xee1c36], crystal: [0x9fb0b8, 0xf4fbff] };
export function cabMat(type) {
  return once('cab' + type, () => {
    const [d, b] = CAB[type], m = new THREE.MeshPhysicalMaterial({ color: d, roughness: 0.10, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }), u = { uIn: { value: new THREE.Color(b) } };
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uIn;')
      .replace('#include <emissivemap_fragment>', `{ vec3 vv = vViewPosition / max(length(vViewPosition), 1e-4); float far = smoothstep(-0.15, 0.95, dot(normal, normalize(vec3(0.42, -0.58, 0.70)))), rim = 1.0 - clamp(dot(normal, vv), 0.0, 1.0); totalEmissiveRadiance += uIn * (0.10 + 0.62 * far * far) * (1.0 - 0.55 * rim * rim); }`); };
    m.customProgramCacheKey = () => 'cab'; return m;
  });
}
/** 맑은 수정: 뒤가 비치고 모서리와 둘레가 희게 선다 */
export const clearMat = (op = 0.20, k = '') => once('clear' + op + k, () => {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xeef6fa, roughness: 0.05, metalness: 0, transparent: true, opacity: op, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ vec3 vv = vViewPosition / max(length(vViewPosition), 1e-4); float rm = 1.0 - clamp(abs(dot(normal, vv)), 0.0, 1.0); diffuseColor.a = clamp(diffuseColor.a + 0.62 * rm * rm * rm + 0.30 * dot(outgoingLight, vec3(0.33)) * diffuseColor.a, 0.0, 0.95); outgoingLight = min(outgoingLight, vec3(0.80)); }\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'clearq'; return m;
});

/** 읽기돌의 둥근 겉: 가운데는 비치고, 둘레로 갈수록 빛이 꺾여 회청빛으로 짙어지다가 끝에서 희게 선다. 왼쪽 위에 창빛, 맞은편에 모인 빛 */
const lensMat = () => once('lens', () => {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 1, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 vv = vViewPosition / max(length(vViewPosition), 1e-4), nn1 = normalize(normal); float c = clamp(dot(nn1, vv), 0.0, 1.0), rm = 1.0 - c, band = smoothstep(0.10, 0.42, rm), edge = smoothstep(0.52, 0.86, rm);
      vec3 rf = reflect(-vv, nn1); vec2 wq = (rf.xy - vec2(-0.62, 0.56)) / vec2(0.17, 0.20); float win = smoothstep(1.0, 0.86, max(abs(wq.x), abs(wq.y))) * smoothstep(0.03, 0.10, abs(wq.x)) * smoothstep(0.03, 0.10, abs(wq.y)) * 0.8, low = smoothstep(0.35, 0.95, dot(nn1, normalize(vec3(0.55, -0.62, 0.40))));
      outgoingLight = mix(vec3(0.26, 0.34, 0.40), vec3(0.94, 0.98, 1.0), max(edge, low * 0.75)) * 0.9 + win * 1.4; diffuseColor.a = clamp(0.06 + 0.50 * band + 0.40 * edge + 0.30 * low * low + win, 0.0, 0.96); }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'lens'; return m;
});

const mesh = (g, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; return q; };
const grp = (...c) => { const g = new THREE.Group(); g.add(...c.flat().filter(Boolean)); return g; };

/** 양피지에 쓴 글씨 (읽기돌 밑). big = 돌 속에 크게 비친 글씨 */
function script(big) {
  return once('script' + big, () => {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); let q = 7; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    const gr = x.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#ead9b0'); gr.addColorStop(1, '#d9c494'); x.fillStyle = gr; x.fillRect(0, 0, S, S); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(120,86,40,${0.02 + r() * 0.05})`; x.beginPath(); x.arc(r() * S, r() * S, 2 + r() * 18, 0, 7); x.fill(); }
    // 기둥처럼 선 옛 글씨: 곧은 획과 마름모 끝
    const h = big ? 74 : 30, gap = big ? 132 : 52, st = (px, py, H, w) => { x.fillRect(px, py, w, H); for (const s of [0, H]) { x.save(); x.translate(px + w / 2, py + s); x.rotate(Math.PI / 4); x.fillRect(-w * 0.62, -w * 0.62, w * 1.24, w * 1.24); x.restore(); } };
    for (let ln = 0; ln * gap + 20 < S; ln++) { let px = 16 - (big ? 20 : 0); const w = h * 0.17; while (px < S - 20) { const n = 2 + Math.floor(r() * 4); x.fillStyle = r() < 0.06 ? '#9a2a1c' : '#2c1c10'; for (let i = 0; i < n; i++) { const up = r() < 0.18 ? h * 0.45 : 0, dn = !up && r() < 0.12 ? h * 0.4 : 0; st(px, 24 + ln * gap - up, h + up + dn, w); if (r() < 0.5) x.fillRect(px, 24 + ln * gap + (r() < 0.5 ? 0 : h * 0.45), w * 2.3, w * 0.5); px += w * 2.35; } px += w * 2.2; } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}

// 반지: 손가락 고리 안쪽 반지름, 보석 받침이 앉는 높이, 보석마다 반지름 둘과 높이
const RING_R = 0.0093, SEAT = RING_R + 0.0030, GEMR = { garnet: [0.0036, 0.0036, 0.0031], emerald: [0.0046, 0.0036, 0.0030], sapphire: [0.0046, 0.0038, 0.0033], ruby: [0.0044, 0.0037, 0.0033], diamond: [0.0034, 0.0034, 0.0034] };
/** 손가락 고리: 위에서 뾰족이 모여 받침을 받친다(등자 꼴) */
function shank(m) {
  const N = 72, rs = [], sec = oval(14, 1, 1, 0.75);
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, up = clamp(Math.cos(a)), k = up ** 5, r = RING_R + 0.0034 * k, w = 0.00135 + 0.0011 * up ** 3, th = 0.00095 + 0.0004 * k, o = V(Math.sin(a), Math.cos(a), 0);
    rs.push(sec.map(([p, q]) => V(0, 0, w * p).addScaledVector(o, r + th * q)));
  }
  return mesh(loft(rs, { loop: true }), m);
}
const dome = (gem) => { const [a, b, h] = GEMR[gem], g = new THREE.SphereGeometry(1, 40, 18, 0, TAU, 0, Math.PI / 2); g.scale(a * 0.96, h, b * 0.96); return g; };
/** 다 된 반지. 받침 윗면 높이는 userData.top */
function ring(metal, gem) {
  const m = METAL[metal](), g = grp(shank(m)), y0 = SEAT;
  if (!gem) {      // 민반지: 납작한 앉은자리에 별 하나를 파고 검은 가루(니엘로)를 메웠다
    const st = []; for (let i = 0; i < 8; i++) { const a = i * TAU / 8, q = i % 2 ? 0.00085 : 0.0027; st.push(V(Math.cos(a) * q, 0, Math.sin(a) * q)); }
    g.add(mesh(turned([[0.0029, 0], [0.0036, 0.0008], [0.0037, 0.0016], [0.0033, 0.0021], [0, 0.0021], [0, 0]], 48), m, 0, y0, 0), mesh(loft([st.map((p) => p.clone().setY(0.0010)), st.map((p) => p.clone().setY(0.00214))], { crease: 0.9 }), NIELLO(), 0, y0, 0)); g.userData.top = y0 + 0.0021; return g;
  }
  const [a, b, h] = GEMR[gem], bz = (k, y) => oval(48, a * k, b * k).map(([x, z]) => V(x, y, z));
  // 받침: 위로 벌어진 잔, 테두리를 안으로 눌러 돌을 문다
  g.add(mesh(loft([bz(0.62, 0), bz(0.98, 0.0012), bz(1.16, 0.0026), bz(1.13, 0.0031), bz(0.97, 0.0033), bz(0.94, 0.0024), bz(0.60, 0.0012)], { loop: true, crease: 0.55 }), m, 0, y0, 0), mesh(loft([bz(0.95, 0.0011), bz(0.95, 0.0014)]), m, 0, y0, 0));
  if (gem === 'diamond') { const o = mesh(gemGeo('diamond', 0.0031, 1, 3), gemMat('diamond'), 0, y0 + 0.0027, 0); o.rotation.y = 0.4; g.add(o); for (let i = 0; i < 4; i++) { const t = i * TAU / 4 + 0.4 + TAU / 8, c = mesh(new THREE.CapsuleGeometry(0.00042, 0.0020, 3, 8), m, Math.cos(t) * 0.0029, y0 + 0.0034, Math.sin(t) * 0.0029); c.rotation.set(Math.sin(t) * -0.5, 0, Math.cos(t) * 0.5); g.add(c); } g.userData.top = y0 + 0.006; return g; }
  g.add(mesh(dome(gem), cabMat(gem), 0, y0 + 0.0024, 0)); g.userData.top = y0 + 0.0024 + h; return g;
}
/** 보석을 물리는 반지: 테두리(다이아몬드는 네 발)가 곧게 서 있다. userData.fold([네 군데 0~1])로 눌러 접는다. rim = 테두리 반지름 둘, rimY = 그 높이 */
export function makeSetting(metal, gem) {
  const m = METAL[metal](), g = grp(shank(m)), y0 = SEAT, [a, b] = GEMR[gem], N = 48, at = (j) => j * TAU / 4 + 0.5;
  if (gem === 'diamond') {
    const cup = (k, y) => oval(N, a * k, b * k).map(([x, z]) => V(x, y, z)), claws = []; g.add(mesh(loft([cup(0.60, 0), cup(0.90, 0.0012), cup(1.02, 0.0026), cup(0.92, 0.0027), cup(0.86, 0.0016), cup(0.55, 0.0010)], { loop: true, crease: 0.55 }), m, 0, y0, 0));
    const o = mesh(gemGeo('diamond', 0.0031, 1, 3), gemMat('diamond'), 0, y0 + 0.0027, 0); o.rotation.y = 0.5; g.add(o);
    for (let j = 0; j < 4; j++) { const p = new THREE.Group(), t = at(j), c = mesh(new THREE.CapsuleGeometry(0.00046, 0.0024, 3, 8), m, 0, 0.0013, 0); p.position.set(Math.cos(t) * 0.0033, y0 + 0.0022, Math.sin(t) * 0.0033); p.add(c); p.userData.t = t; claws.push(p); g.add(p); }
    g.userData.fold = (K) => claws.forEach((p, j) => { const q = -0.30 + 0.95 * K[j]; p.rotation.set(-Math.sin(p.userData.t) * q, 0, Math.cos(p.userData.t) * q); }); g.userData.rim = [0.0037, 0.0037]; g.userData.rimY = y0 + 0.0050; g.userData.fold([0, 0, 0, 0]); return g;
  }
  const UP = [[0.62, 0], [0.98, 0.0012], [1.16, 0.0026], [1.20, 0.0043], [1.09, 0.0045], [1.03, 0.0027], [0.60, 0.0012]], IN = [[0.62, 0], [0.98, 0.0012], [1.16, 0.0026], [1.12, 0.0033], [0.93, 0.0037], [0.94, 0.0025], [0.60, 0.0012]], sec = oval(N, a, b), row = ([k, y]) => sec.map(([x, z]) => V(x * k, y, z * k)), rim = mesh(loft(UP.map(row), { loop: true }), m, 0, y0, 0), P = rim.geometry.attributes.position; g.add(rim, mesh(dome(gem), cabMat(gem), 0, y0 + 0.0024, 0));
  let was = ''; g.userData.fold = (K) => { const key = K.map((v) => v.toFixed(3)).join(); if (key === was) return; was = key; for (let j = 0; j < N; j++) { const t = j / N * TAU; let f = 0; for (let i = 0; i < 4; i++) f += K[i] * Math.max(0, Math.cos(t - at(i))) ** 2; f = clamp(f); for (let i = 3; i < 6; i++) { const k = UP[i][0] + (IN[i][0] - UP[i][0]) * f, y = UP[i][1] + (IN[i][1] - UP[i][1]) * f; P.setXYZ(i * N + j, sec[j][0] * k, y, sec[j][1] * k); } } P.needsUpdate = true; rim.geometry.computeVertexNormals(); };
  g.userData.rim = [a * 1.16, b * 1.16]; g.userData.rimY = y0 + 0.0043; return g;
}

// ---- 갈리는 돌 ---- 겉은 '남은 결정 면'과 '갈린 면' 가운데 안쪽 것이다: 갈수록 모서리부터 둥글어진다. 붙인 데가 y = 0, 갈리는 쪽이 −y
// 갈이판 위에서는 눈에 보이게 실제보다 크게 그린다(STICK배). 결정 꼴: 석류석 = 마름모 열두 면, 에메랄드 = 누운 여섯모 기둥, 루비 = 납작한 여섯모, 사파이어 = 통 꼴, 다이아몬드 = 팔면체(갈지 않는다), 수정 = 깨진 덩이
const STICK = 2.2, SEATC = 0.4, fan = (lean, n = 6, o = 0.2) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + o; return [Math.cos(a) * Math.cos(lean), Math.sin(lean), Math.sin(a) * Math.cos(lean)]; }), H = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7 + 1.7) * 43758.5453; return v - Math.floor(v); };
const HABIT = {
  garnet: () => { const L = [], q = Math.SQRT1_2; for (const s of [1, -1]) for (const t of [1, -1]) L.push([s * q, t * q, 0, 1.05], [s * q, 0, t * q, 1.05], [0, s * q, t * q, 1.05]); return L; },
  emerald: () => [...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU + 0.3; return [0, Math.cos(a), Math.sin(a), 1.06]; }), [1, 0, 0, 1.28], [-1, 0, 0, 1.22]],
  ruby: () => [...fan(0).map((n) => [...n, 1.08]), [0, -1, 0, 1.12], ...fan(-0.92, 3).map((n) => [...n, 1.03])],
  sapphire: () => [...fan(-0.20).map((n) => [...n, 1.07]), [0, -1, 0, 1.22], ...fan(-0.95).map((n) => [...n, 1.05])],
  diamond: () => [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => [x * 0.57735, y * 0.57735, z * 0.57735, 1]))),
  crystal: () => Array.from({ length: 12 }, (_, i) => { const u = -0.95 + 1.15 * H(i, 3), a = i * 2.4 + H(i, 4), q = Math.sqrt(Math.max(0, 1 - u * u)); return [Math.cos(a) * q, u, Math.sin(a) * q, 1.03 + 0.22 * H(i, 5)]; }),
};
export function stoneGeo(form, gem) { return form === 'pane' ? paneGeo() : cabGeo(gem, form === 'rstone' ? [0.033, 0.033, 0.0175] : GEMR[gem].map((v) => v * STICK)); }
function cabGeo(gem, [a, b, h]) {
  const NU = 60, N1 = 30, N2 = 4, C = -SEATC, edge = Math.PI / 2 + Math.atan(SEATC), raw = gem === 'diamond', pl = HABIT[gem]().map(([x, y, z, k], i) => { const l = Math.hypot(x, y, z), n = [x / l, y / l, z / l], sup = n[1] > 0 ? Math.hypot(n[0], n[2]) - n[1] * C : 1 - n[1] * C; return [...n, sup * k * (raw ? 0.72 : 1 + 0.05 * H(i, 9))]; }), D = [], I = [];
  for (let i = 0; i <= N1 + N2 + 1; i++) for (let j = 0; j < NU; j++) { const f = i <= N1 ? i / N1 * edge : edge + (i - N1 - 1) / N2 * (Math.PI - edge), t = j / NU * TAU, d = [Math.sin(f) * Math.cos(t), -Math.cos(f), Math.sin(f) * Math.sin(t)]; let r = 9, w = -1; if (i <= N1) pl.forEach((p, k) => { const c = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; if (c > 1e-4 && p[3] / c < r) { r = p[3] / c; w = k; } }); const base = d[1] > 1e-4 ? SEATC / d[1] : 9, ball = -d[1] * C + Math.sqrt(Math.max(0, (d[1] * C) ** 2 - C * C + 1)); D.push({ d, r, w, base, ball, top: i > N1 }); }
  for (let i = 0; i < N1 + N2 + 1; i++) { if (i === N1) continue; for (let j = 0; j < NU; j++) { const p = i * NU + j, q = i * NU + (j + 1) % NU; I.push(p, p + NU, q, q, p + NU, q + NU); } }
  const most = Math.max(...D.filter((e) => !e.top).map((e) => Math.min(e.r, e.base) / Math.min(e.ball, e.base))), g = new THREE.BufferGeometry(), P = new Float32Array(D.length * 3), Q = new Float32Array(D.length * 3), G = new Float32Array(D.length), n = V();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('aG', new THREE.BufferAttribute(G, 1)); g.setIndex(I);
  let was = -1; g.userData.shape = (f) => { if (raw) f = 0; if (Math.abs(f - was) < 1e-4) return; was = f; const s = raw ? 9 : 1 + (1 - f) * (most - 1); D.forEach((e, i) => {
    const c = e.ball * s, r = Math.min(e.r, c, e.base), x = e.d[0] * r, y = C + e.d[1] * r, z = e.d[2] * r; if (e.top || (r === e.base && e.d[1] > 0.02)) n.set(0, 1, 0); else if (r === c) n.set(x / a, (C + (y - C) / s) / h, z / b); else { const p = pl[e.w]; n.set(p[0] / a, p[1] / h, p[2] / b); } n.normalize();
    P.set([x * a, Math.min(0, y) * h, z * b], i * 3); Q.set([n.x, n.y, n.z], i * 3); G[i] = r === c ? 1 : 0; });
    for (const k of ['position', 'normal', 'aG']) g.attributes[k].needsUpdate = true; g.computeBoundingSphere(); };
  g.userData.shape(0); return g;
}
/** 등불 창이 될 판: 울퉁불퉁한 조각에서 네모난 얇은 판으로 */
function paneGeo() {
  const NA = 96, NR = 14, hw = 0.031, hh = 0.043, th = 0.0040, pl = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU + 0.35 * H(i, 1); return [Math.cos(a), Math.sin(a), (hw * Math.abs(Math.cos(a)) + hh * Math.abs(Math.sin(a))) * (1.03 + 0.12 * H(i, 2))]; }), g = new THREE.BufferGeometry(), M = (NR + 1 + 2 + 2) * NA, P = new Float32Array(M * 3), Q = new Float32Array(M * 3), G = new Float32Array(M), I = [];
  const deep = (x, z) => 0.0096 + 0.0016 * Math.sin(x * 95 + 1) + 0.0014 * Math.sin(z * 71 - x * 40) - 0.0030 * clamp((x * 0.7 + z * 0.5) / 0.03) - 0.0016 * clamp((z * 0.8 - x) / 0.02);
  const O = Array.from({ length: NA }, (_, j) => { const a = j / NA * TAU, c = Math.cos(a), s = Math.sin(a); let r = 9, w = 0; pl.forEach((p, k) => { const q = p[0] * c + p[1] * s; if (q > 1e-4 && p[2] / q < r) { r = p[2] / q; w = k; } }); const bx = hw / Math.max(1e-6, Math.abs(c)), bz = hh / Math.max(1e-6, Math.abs(s)); return { c, s, r, w, box: Math.min(bx, bz), nx: bx < bz ? Math.sign(c) : 0, nz: bx < bz ? 0 : Math.sign(s) }; }), most = Math.max(...O.map((o) => o.r / o.box));
  for (let i = 0; i < NR + 4; i++) { if (i === NR || i === NR + 2) continue; for (let j = 0; j < NA; j++) { const p = i * NA + j, q = i * NA + (j + 1) % NA; I.push(p, p + NA, q, q, p + NA, q + NA); } }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('aG', new THREE.BufferAttribute(G, 1)); g.setIndex(I);
  let was = -1; g.userData.shape = (f) => { if (Math.abs(f - was) < 1e-4) return; was = f; const s = 1 + (1 - f) * (most - 1), T = 0.0128 + (th - 0.0128) * f, set = (i, x, y, z, a, b, c, k) => { P.set([x, y, z], i * 3); Q.set([a, b, c], i * 3); G[i] = k; };
    O.forEach((o, j) => { const cut = o.box * s < o.r, r = Math.min(o.r, o.box * s), nx = cut ? o.nx : pl[o.w][0], nz = cut ? o.nz : pl[o.w][1]; let y = 0;
      for (let i = 0; i <= NR; i++) { const x = o.c * r * i / NR, z = o.s * r * i / NR, d = deep(x, z), on = d > T; y = -Math.min(d, T); const gx = on ? 0 : (deep(x + 0.001, z) - d) / 0.001, gz = on ? 0 : (deep(x, z + 0.001) - d) / 0.001, l = Math.hypot(gx, 1, gz); set(i * NA + j, x, y, z, -gx / l, -1 / l, -gz / l, on ? 1 : 0); }
      const x = o.c * r, z = o.s * r; set((NR + 1) * NA + j, x, y, z, nx, 0, nz, cut ? 1 : 0); set((NR + 2) * NA + j, x, 0, z, nx, 0, nz, cut ? 1 : 0); set((NR + 3) * NA + j, x, 0, z, 0, 1, 0, 1); set((NR + 4) * NA + j, 0, 0, 0, 0, 1, 0, 1); });
    for (const k of ['position', 'normal', 'aG']) g.attributes[k].needsUpdate = true; g.computeBoundingSphere(); };
  g.userData.shape(0); return g;
}
/** q로 돌렸을 때 가장 낮은 데의 높이 */
export function lowOf(g, q) { const P = g.attributes.position.array, m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements; let l = 9; for (let i = 0; i < P.length; i += 3) { const y = m[1] * P[i] + m[5] * P[i + 1] + m[9] * P[i + 2]; if (y < l) l = y; } return l; }
/** 갈리는 돌의 겉: 갈린 데는 부옇고(uFrost 1 → 0으로 맑아진다), 남은 결정 면은 제 윤이 난다. 맑아질수록 속이 비친다 */
export function stoneMat(gem) {
  return once('stone' + gem, () => {
    const q = gem === 'crystal', [d, b] = CAB[gem] || [0x8f989c, 0xf6faff], m = new THREE.MeshPhysicalMaterial({ color: d, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, transparent: q }), u = { uIn: { value: new THREE.Color(b) }, uFrost: { value: 1 } }; m.userData.u = u; if (q) m.defines.CLEARQ = 1;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aG; varying float vG; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = aG; vO = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uIn; uniform float uFrost; varying float vG; varying vec3 vO; float frK = 0.0;${NOISE}`)
        .replace('#include <color_fragment>', `float s1 = nn(vO * 900.0), s2 = nn(vec3(vO.x * 2600.0, vO.y * 420.0, vO.z * 420.0)), gk = smoothstep(0.35, 0.65, vG); frK = clamp(mix(0.20 + 0.25 * s1 * uFrost, uFrost * (0.82 + 0.36 * s2), gk), 0.0, 1.0);
          vec3 dust = mix(vec3(0.62, 0.60, 0.56), uIn, 0.38) * ${q ? '0.62' : '1.0'}; diffuseColor.rgb = mix(diffuseColor.rgb, dust * (0.72 + 0.28 * s1), frK * 0.72);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.88, smoothstep(0.0, 0.7, frK));')
        .replace('#include <normal_fragment_maps>', '{ vec3 g = vec3(nn(vO * 1500.0 + 0.5) - s1, nn(vO.zxy * 1500.0) - 0.5, s2 - 0.5); normal = normalize(normal + (viewMatrix * vec4(g, 0.0)).xyz * 0.42 * frK); }')
        .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\nclearcoatNormal = normal;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - smoothstep(0.05, 0.6, frK);')
        .replace('#include <emissivemap_fragment>', `{ vec3 vv = vViewPosition / max(length(vViewPosition), 1e-4); float far = smoothstep(-0.15, 0.95, dot(normal, normalize(vec3(0.42, -0.58, 0.70)))), rim = 1.0 - clamp(dot(normal, vv), 0.0, 1.0); totalEmissiveRadiance += uIn * (0.08 + 0.55 * far * far) * (1.0 - 0.55 * rim * rim) * (1.0 - 0.86 * smoothstep(0.0, 0.8, frK));
          #ifdef CLEARQ
            totalEmissiveRadiance *= 0.35; diffuseColor.a = clamp(mix(0.34 + 0.60 * rim * rim, 0.97, smoothstep(0.05, 0.62, frK)), 0.0, 1.0);
          #endif
        }`);
    };
    m.customProgramCacheKey = () => 'stone' + (q ? 1 : 0); return m;
  });
}

const MAKE = {
  // 칼: 곧은 등·위로 휜 날끝, 나무 자루에 리벳 셋
  knife(T) {
    const sec = [], L = 0.128, m = METAL.iron(); for (let i = 0; i <= 40; i++) { const t = i / 40, x = t * L, top = 0.0105 - 0.0085 * clamp((t - 0.62) / 0.38) ** 1.7, bot = -0.0115 + 0.0135 * t ** 5, th = 0.0019 * (1 - 0.55 * t), mid = top + (bot - top) * 0.55; sec.push([V(x, top, th), V(x, top, -th), V(x, mid, -th * 0.94), V(x, bot, -0.00018), V(x, bot, 0.00018), V(x, mid, th * 0.94)]); }
    const hs = [], H = 0.098; for (let i = 0; i <= 26; i++) { const t = i / 26, x = -0.004 - t * H, r = (0.0098 + 0.0016 * Math.sin(t * Math.PI * 1.15) + 0.0022 * clamp((t - 0.8) / 0.2)) * (t > 0.97 ? 0.86 : 1), y = -0.0004 - 0.0035 * t * t; hs.push(oval(20, r, r * 0.66, 0.8).map(([p, q]) => V(x, y + p, q))); }
    const g = grp(mesh(loft(sec, { crease: 0.93 }), m), mesh(loft(hs, { crease: 0.6 }), woodM(T, 0x8a5c38)), mesh(new THREE.BoxGeometry(0.009, 0.0225, 0.0150), METAL.bronze(), -0.0012, -0.0006, 0));
    for (const x of [-0.024, -0.052, -0.080]) { const q = mesh(new THREE.CylinderGeometry(0.0021, 0.0021, 0.0156, 12), METAL.iron(), x, -0.0016, 0); q.rotation.x = Math.PI / 2; g.add(q); } return g;
  },
  // 편자: 앞이 넓고 뒤로 갈수록 좁은 발굽 꼴, 홈과 못 구멍
  shoe() {
    const m = METAL.wrought(), R = [], N = 64, A = 2.52, at = (t) => { const a = (t - 0.5) * 2 * A, k = Math.abs(t - 0.5) * 2; return { c: V(Math.sin(a) * (0.052 - 0.006 * k ** 4), 0, -Math.cos(a) * 0.060 + 0.010 * k), w: 0.0118 - 0.0034 * k, a }; };
    const dir = (t) => at(Math.min(1, t + 0.01)).c.clone().sub(at(Math.max(0, t - 0.01)).c).normalize(), out = (t) => { const d = dir(t); return V(d.z, 0, -d.x); };
    for (let i = 0; i <= N; i++) { const t = i / N, q = at(t), o = out(t), e = i === 0 || i === N ? 0.8 : 1, w = q.w * e, h = 0.0042; R.push([[-w, -h], [w, -h], [w, h * 0.7], [w - 0.0012, h], [-w + 0.0012, h], [-w, h * 0.7]].map(([p, y]) => q.c.clone().addScaledVector(o, p).setY(y))); }
    const g = grp(mesh(loft(R, { crease: 0.8 }), m)), hole = METAL.dark(); for (const t of [0.17, 0.26, 0.35, 0.65, 0.74, 0.83]) { const q = at(t), o = out(t), b = mesh(new THREE.BoxGeometry(0.0052, 0.0006, 0.0085), hole, q.c.x + o.x * 0.0022, 0.0041, q.c.z + o.z * 0.0022), d = dir(t); b.rotation.y = Math.atan2(d.x, d.z); g.add(b); }
    for (const [t0, t1] of [[0.12, 0.40], [0.60, 0.88]]) { const L = []; for (let i = 0; i <= 14; i++) { const t = t0 + (t1 - t0) * i / 14, q = at(t), o = out(t); L.push([[-0.0011, 0], [0.0011, 0], [0.0009, 0.0002], [-0.0009, 0.0002]].map(([p, y]) => q.c.clone().addScaledVector(o, 0.0022 + p).setY(0.00415 + y))); } g.add(mesh(loft(L), hole)); } return g;
  },
  // 은수저: 무화과 꼴 우묵이, 여섯모 자루, 도토리 꼭지
  spoon() {
    const m = METAL.silver(), rx = 0.0265, rz = 0.0205, D = 0.0100, bowl = (dy, k) => { const P = [], I = [], NR = 14, NA = 44; for (let i = 0; i <= NR; i++) for (let j = 0; j < NA; j++) { const r = i / NR * k, a = j / NA * TAU, c = Math.cos(a), s = Math.sin(a); P.push(c * r * rx, dy - D * (1 - r * r) * (1 - 0.12 * c * r), s * r * rz * (1 - 0.24 * c)); } for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA; I.push(a, b, a + NA, b, b + NA, a + NA); } return [P, I, NR * NA, NA]; };
    const [A, I, e, NA] = bowl(0, 1), [B, , ,] = bowl(-0.0012, 1), o = A.length / 3, P = [...A, ...B], X = [...I]; for (let i = 0; i < I.length; i += 3) X.push(o + I[i], o + I[i + 2], o + I[i + 1]); for (let j = 0; j < NA; j++) { const a = e + j, b = e + (j + 1) % NA; X.push(a, b, o + a, b, o + b, o + a); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setIndex(X); solid(bg);
    const st = []; for (let i = 0; i <= 24; i++) { const t = i / 24, x = 0.0235 + t * 0.108, r = 0.0021 + 0.0011 * (1 - t) ** 3, y = 0.0002 + 0.0045 * Math.sin(t * 2.2) - 0.0012 * (1 - t) ** 2; st.push(Array.from({ length: 6 }, (_, k) => V(x, y + Math.sin(k * TAU / 6) * r, Math.cos(k * TAU / 6) * r * 1.15))); }
    const kn = mesh(turned([[0.0016, 0], [0.0036, 0.0008], [0.0041, 0.0028], [0.0036, 0.0036], [0.0034, 0.0042], [0.0033, 0.0064], [0.0020, 0.0088], [0, 0.0100], [0, 0]], 24), m, 0.131, 0.0038, 0); kn.rotation.z = -Math.PI / 2 - 0.05;
    return grp(mesh(bg, m), mesh(loft(st, { crease: 0.9 }), m), kn);
  },
  sring: () => ring('silver'), gring: () => ring('gold'),
  rgarnet: () => ring('silver', 'garnet'), remerald: () => ring('gold', 'emerald'), rsapphire: () => ring('gold', 'sapphire'), rruby: () => ring('gold', 'ruby'), rdiamond: () => ring('gold', 'diamond'),
  // 접시: 넓은 테, 가장자리에 두른 줄 셋
  plate: () => grp([[0.1090, 0.0149, 0.0009], [0.1058, 0.0146, 0.0006], [0.0838, 0.0128, 0.0006]].map(([r, y, k]) => { const q = mesh(new THREE.TorusGeometry(r, k, 6, 88), METAL.tin(), 0, y, 0); q.rotation.x = Math.PI / 2; return q; }), mesh(turned([[0, 0], [0.066, 0], [0.074, 0.0025], [0.082, 0.0105], [0.110, 0.0128], [0.1125, 0.0142], [0.1118, 0.0158], [0.106, 0.0152], [0.0845, 0.0135], [0.077, 0.0066], [0.068, 0.0032], [0, 0.0028]], 88, 0.86), METAL.tin())),
  bowl: () => grp(mesh(turned([[0, 0], [0.034, 0], [0.036, 0.003], [0.033, 0.005], [0.052, 0.012], [0.070, 0.030], [0.078, 0.052], [0.0805, 0.055], [0.079, 0.0572], [0.0755, 0.055], [0.0675, 0.0315], [0.050, 0.0145], [0.030, 0.0075], [0, 0.0062]], 72, 0.8), METAL.copper())),
  // 종: 어깨·허리·두툼한 입술, 줄 두 벌, 위의 고리, 속의 추
  bell() {
    const m = METAL.bronze(), O = [[0.0610, 0], [0.0622, 0.0030], [0.0600, 0.0085], [0.0530, 0.0190], [0.0460, 0.0340], [0.0405, 0.0520], [0.0372, 0.0700], [0.0352, 0.0860], [0.0325, 0.0950], [0.0255, 0.1010], [0.0120, 0.1040], [0, 0.1045]], In = [[0, 0.0985], [0.0110, 0.0980], [0.0235, 0.0950], [0.0300, 0.0880], [0.0322, 0.0780], [0.0345, 0.0600], [0.0392, 0.0410], [0.0455, 0.0230], [0.0520, 0.0090], [0.0572, 0.0010]];
    const g = grp(mesh(turned([...O, ...In], 80, 0.7), m)), hoop = (r, y, k = 0.0011) => { const q = mesh(new THREE.TorusGeometry(r, k, 8, 72), m, 0, y, 0); q.rotation.x = Math.PI / 2; return q; };
    g.add(hoop(0.0568, 0.0140), hoop(0.0553, 0.0166), hoop(0.0357, 0.0815), hoop(0.0353, 0.0850)); const lp = mesh(new THREE.TorusGeometry(0.0105, 0.0036, 12, 36), m, 0, 0.1135, 0); lp.scale.set(1, 1.05, 1.25); g.add(lp);
    const cl = METAL.dark(); g.add(mesh(new THREE.CylinderGeometry(0.0018, 0.0022, 0.088, 8), cl, 0.004, 0.050, 0), mesh(new THREE.SphereGeometry(0.0085, 20, 14), cl, 0.004, 0.0010, 0), mesh(new THREE.CylinderGeometry(0.0024, 0.0018, 0.012, 8), cl, 0.004, -0.0125, 0)); return g;
  },
  // 읽기돌: 양피지 위의 둥근 수정. 돌 밑의 글씨가 크게 보인다
  rstone() {
    const R = 0.033, H = 0.0175, D = (R * R + H * H) / (2 * H), arc = Math.asin(R / D), cap = new THREE.SphereGeometry(D, 56, 22, 0, TAU, 0, arc); cap.translate(0, H - D, 0);
    const pg = new THREE.PlaneGeometry(0.100, 0.084, 24, 10), P = pg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, 0.0070 * clamp((Math.abs(x) - 0.034) / 0.016) ** 2 + 0.0010 * Math.sin(y * 60)); } pg.rotateX(-Math.PI / 2); pg.computeVertexNormals();
    const page = mesh(pg, once('page', () => new THREE.MeshStandardMaterial({ map: script(false), color: 0xc9c0b0, roughness: 0.85, side: THREE.DoubleSide }))), seen = mesh(new THREE.CircleGeometry(R * 0.955, 48).rotateX(-Math.PI / 2), once('seen', () => new THREE.MeshStandardMaterial({ map: script(true), roughness: 0.6, color: 0xf4f8fa })), 0, 0.0030, 0), foot = mesh(turned([[R * 0.96, 0.0016], [R, 0.0026], [R, 0.0040], [R * 0.95, 0.0040], [R * 0.95, 0.0016]], 56), clearMat(0.45, 'e')), dome = mesh(cap, lensMat(), 0, 0.0032, 0); dome.renderOrder = 2; dome.castShadow = false;
    return grp(page, seen, foot, dome);
  },
  // 등불 창: 얇게 간 수정 판 넷을 비스듬히 포갰다
  pane() {
    const g = new THREE.Group(), W = 0.062, H = 0.086, th = 0.0034; for (let i = 0; i < 4; i++) {
      const q = new THREE.Group(), e = clearMat(0.42, 'edge'), b = mesh(new THREE.BoxGeometry(W, H, th), clearMat(0.16, 'pane')); b.renderOrder = 2 + i; b.castShadow = i === 0; q.add(b);
      for (const [x, y, w, h] of [[0, H / 2, W, 0.0026], [0, -H / 2, W, 0.0026], [W / 2, 0, 0.0026, H], [-W / 2, 0, 0.0026, H]]) { const s = mesh(new THREE.BoxGeometry(w, h, th * 1.05), e, x, y, 0); s.castShadow = false; q.add(s); }
      q.position.set((i - 1.5) * 0.0205, H / 2 * Math.cos(0.24) + (i % 2) * 0.0002, (i - 1.5) * -0.021); q.rotation.set(-0.24, 0.10 * (i - 1.5), 0); g.add(q);
    } return g;
  },
  nails() { const g = new THREE.Group(), m = METAL.iron(), nail = () => grp(mesh(loft([[0.0023, 0], [0.0022, 0.03], [0.0012, 0.07], [0.0002, 0.083]].map(([r, y]) => [[r, r], [-r, r], [-r, -r], [r, -r]].map(([x, z]) => V(x, -y, z))), { crease: 0.9 }), m), mesh(loft([[0.0060, 0], [0.0062, 0.0014], [0.0034, 0.0036]].map(([r, y]) => oval(8, r, r).map(([x, z]) => V(x, y, z))), { crease: 0.9 }), m)); for (let i = 0; i < 9; i++) { const n = nail(); n.position.set((i % 3 - 1) * 0.016, 0.006 + Math.floor(i / 3) * 0.0058, ((i * 7) % 5 - 2) * 0.010); n.rotation.set(Math.PI / 2 * 0.98, 0, i * 1.3); g.add(n); } return g; },
};
/** 이 물건의 모형 (없으면 null). 바닥이 대략 y = 0. userData.size = 크기(m) */
export function makeWare(T, key) {
  if (!MAKE[key]) return null;
  const g = MAKE[key](T), b = new THREE.Box3().setFromObject(g), s = b.getSize(V()); g.userData.size = Math.max(s.x, s.y, s.z); g.userData.low = b.min.y; return g;
}
export const hasWare = (key) => !!MAKE[key];
