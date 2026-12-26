// people.js — 사람 (그리기만): 모델(assets/people/*.bin) 읽기 · 피부/천 재질 · 동작 섞기 · 손 IK · 옷자락 · 표정 · 시선
// 자세는 모두 '공통 자세' 기준 지역 회전이라(tools/people/moves.py) 누구에게나 같은 동작을 쓴다. 단위: 모델은 미터, 장면은 SCALE배.
import * as THREE from 'three';
import { toonBody, toonHair, toonEye, toonFace, toonIris, toonLock } from './toonlook.js';
import { at } from './files.js';

export const SCALE = 0.62;                     // 장면 1칸 ≈ 1.6m → 사람 키 1.75m = 1.08칸
const BASE = new URL('./assets/people/', import.meta.url);
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), sstep = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));

// ───────── 눌러 담은 파일 풀기 (tools/people/pack.py)
const grab = async (name) => {
  const r = await fetch(at(new URL(name, BASE))); if (!r.ok) throw new Error(name); const b = await r.arrayBuffer(), u = new Uint8Array(b); if (u[0] !== 0x1f || u[1] !== 0x8b) return b;
  let o; if (typeof DecompressionStream !== 'undefined') o = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  else { const { gunzipSync } = await import('./vendor/addons/libs/fflate.module.js'), q = gunzipSync(u); o = q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength); }
  o.folded = true; return o;      // folded: unpack으로 되돌려야 할 것 (안 누른 옛 파일은 그대로 읽는다)
};
// 꼭짓점마다 앞 꼭짓점과의 차이를 바이트 층으로 나눠 둔 것을 제자리에서 되돌린다
function unpack(buf, H, at0) {
  const un = (at, n, c, el) => {
    const s = new Uint8Array(buf.slice(at0 + at, at0 + at + n * c * el)), o = new (el === 1 ? Uint8Array : el === 2 ? Uint16Array : Uint32Array)(buf, at0 + at, n * c);
    for (let j = 0; j < c; j++) for (let i = 0, k = j * n, v = 0; i < n; i++, k++) { let z = s[k]; for (let e = 1; e < el; e++) z |= s[k + e * c * n] << (8 * e); v += (z >>> 1) ^ -(z & 1); o[i * c + j] = v; }
  };
  for (const g of H.meshes) {
    un(g.pos, g.n, 3, 2); un(g.nor, g.n, 3, 1); un(g.uv, g.n, 2, 2); un(g.j, g.n, 4, 1); un(g.w, g.n, 4, 1); un(g.idx, g.tri, 3, g.wide ? 4 : 2);
    if (g.col != null) un(g.col, g.n, 3, 1); if (g.lay != null) un(g.lay, g.n, 1, 1); if (g.dye != null) un(g.dye, g.n, 1, 1); for (const m of g.morph || []) un(m.at, g.n, 3, 1);
  }
}

// ───────── 동작 묶음
let M = null, movesP = null;
export function loadMoves() {
  return movesP ||= Promise.all([fetch(at(new URL('moves.json', BASE))).then(r => r.json()), grab('moves.bin')]).then(([H, buf]) => {
    const nb = H.bones.length, clips = {};
    for (const [k, c] of Object.entries(H.clips)) {
      const p = new Int16Array(buf, c.at, c.n * 3); let at = c.at + c.n * 6; const q = [];
      for (let i = 0; i < nb; i++) { const m = c.still[i] === '1' ? 1 : c.n; const raw = new Int16Array(buf.slice(at, at + m * 8)); const f = new Float32Array(m * 4); for (let j = 0; j < f.length; j++) f[j] = raw[j] / 32767; q.push(f); at += m * 8; }
      clips[k] = { name: k, n: c.n, T: c.T, loop: !!c.loop, p: Float32Array.from(p, x => x / 16384), q };
    }
    M = { bones: H.bones, parent: H.parent, nb, clips, rest: H.rest, bi: Object.fromEntries(H.bones.map((b, i) => [b, i])) };
    measure(); return M;
  });
}
/** 걸음 동작마다 제 빠르기(골반 높이/초)와 왼발이 닿는 때를 잰다 → 발이 미끄러지지 않게 재생 속도를 맞춘다 */
function measure() {
  const pose = newPose(), w = Array.from({ length: M.nb }, () => ({ q: Q(), p: V() })), off = M.bones.map((b, i) => { const p = M.parent[i], a = M.rest[b]; return p == null ? new THREE.Vector3(...a) : new THREE.Vector3(a[0] - M.rest[M.bones[p]][0], a[1] - M.rest[M.bones[p]][1], a[2] - M.rest[M.bones[p]][2]); });
  for (const k of ['walk', 'stroll', 'jog', 'sprint', 'carry', 'crouchwalk', 'push']) {
    const c = M.clips[k]; if (!c) continue; const N = 60, L = [], R = [];
    for (let i = 0; i < N; i++) {
      sample(c, i / N * c.T, pose);
      for (let b = 0; b < M.nb; b++) { const p = M.parent[b]; const q = w[b].q.fromArray(pose.q, b * 4); if (p == null) w[b].p.copy(off[b]).add(new THREE.Vector3(...pose.p)); else { w[b].p.copy(off[b]).applyQuaternion(w[p].q).add(w[p].p); q.premultiply(w[p].q); } }
      L.push(w[M.bi.ball_l].p.clone()); R.push(w[M.bi.ball_r].p.clone());
    }
    const sp = []; const lo = Math.min(...L.map(p => p.y), ...R.map(p => p.y));
    for (const F of [L, R]) for (let i = 0; i < N; i++) { const a = F[i], b = F[(i + 1) % N]; if (a.y < lo + 0.006 && b.y < lo + 0.006) sp.push((a.z - b.z) / (c.T / N)); }
    sp.sort((a, b) => a - b); c.v = sp.length ? Math.max(.2, sp[sp.length >> 1]) : 1; let best = 0; L.forEach((p, i) => { if (p.z > L[best].z) best = i; }); c.off = best / N;
  }
}
export const moves = () => M;
const newPose = () => ({ q: new Float32Array(53 * 4), p: new Float32Array(3) });
function sample(c, t, out) {
  const f = c.loop ? ((t / c.T) % 1 + 1) % 1 * (c.n - 1) : clamp(t / c.T, 0, 1) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(f)), k = f - i, o = out.q;
  for (let b = 0; b < M.nb; b++) {
    const s = c.q[b], a = b * 4;
    if (s.length === 4) { o[a] = s[0]; o[a + 1] = s[1]; o[a + 2] = s[2]; o[a + 3] = s[3]; } else { const j = i * 4; for (let e = 0; e < 4; e++) o[a + e] = s[j + e] + (s[j + 4 + e] - s[j + e]) * k; }
  }
  for (let e = 0; e < 3; e++) out.p[e] = c.p[i * 3 + e] + (c.p[i * 3 + 3 + e] - c.p[i * 3 + e]) * k;
  return out;
}
/** a ← a와 b를 w만큼 섞는다 (mask: 뼈마다 0~1, pw: 골반 자리) */
function mixPose(a, b, w, mask, pw = w) {
  const x = a.q, y = b.q;
  for (let i = 0; i < M.nb; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0) continue; const o = i * 4;
    const d = x[o] * y[o] + x[o + 1] * y[o + 1] + x[o + 2] * y[o + 2] + x[o + 3] * y[o + 3], s = d < 0 ? -k : k, r = 1 - k;
    const A = x[o] * r + y[o] * s, B = x[o + 1] * r + y[o + 1] * s, C = x[o + 2] * r + y[o + 2] * s, D = x[o + 3] * r + y[o + 3] * s, l = 1 / (Math.hypot(A, B, C, D) || 1); x[o] = A * l; x[o + 1] = B * l; x[o + 2] = C * l; x[o + 3] = D * l;
  }
  for (let e = 0; e < 3; e++) a.p[e] += (b.p[e] - a.p[e]) * pw;
}
const masks = {};
function maskOf(name) {
  if (masks[name]) return masks[name]; const m = new Float32Array(M.nb), set = (re, v) => M.bones.forEach((b, i) => { if (re.test(b)) m[i] = v; }), fing = 'thumb|index|middle|ring|pinky';
  if (name === 'upper') { set(/spine_01/, 0.35); set(/spine_02/, 0.7); set(/spine_03|neck|head|clavicle|arm|hand/, 1); set(new RegExp(fing), 1); }
  else if (name === 'arms') { set(/clavicle|arm|hand/, 1); set(new RegExp(fing), 1); set(/spine_03/, 0.3); }
  else if (name === 'armR') set(new RegExp(`(clavicle|arm|hand|${fing}).*_r$`), 1);
  else if (name === 'armL') set(new RegExp(`(clavicle|arm|hand|${fing}).*_l$`), 1);
  else if (name === 'head') { set(/head/, 1); set(/neck/, 0.6); }
  else if (name === 'fingers') set(new RegExp(fing), 1);
  return masks[name] = m;
}

// ───────── 모델
const shared = { uTime: { value: 0 }, uWeave: { value: null }, uPore: { value: null }, uSkin: { value: 1 }, uRim: { value: new THREE.Vector3() }, uRimD: { value: new THREE.Vector3(0, 0, -1) } };
/** 대화 장면의 뒷빛: c = 빛깔×세기 (0이면 끔), d = 빛이 오는 쪽(카메라 좌표) */
export const rimLight = { c: shared.uRim.value, d: shared.uRimD.value };
/** 천 짜임 결(법선) 그림: 가까이서 실이 보이게 (모든 천이 같이 쓴다) */
function weaveTex() {
  if (shared.uWeave.value) return shared.uWeave.value;
  const S = 128, h = new Float32Array(S * S), c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), n = 16;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v), over = (i + j) % 2, a = Math.abs(Math.sin((u % 1) * Math.PI)), b = Math.abs(Math.sin((v % 1) * Math.PI)), j1 = 0.85 + 0.15 * Math.sin(i * 12.9 + j * 78.2); h[y * S + x] = (over ? a * (0.6 + 0.4 * b) : b * (0.6 + 0.4 * a)) * j1; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const at = (a, b) => h[((b + S) % S) * S + (a + S) % S], dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1), o = (y * S + x) * 4; im.data[o] = 128 - dx * 105; im.data[o + 1] = 128 + dy * 105; im.data[o + 2] = h[y * S + x] * 255; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return shared.uWeave.value = t;
}
/** 살결 그림: 법선 RG · 모공 B (얼굴을 가까이 볼 때 밀랍처럼 매끈하지 않게) */
function poreTex() {
  if (shared.uPore.value) return shared.uPore.value;
  const S = 256, h = new Float32Array(S * S), c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), n = 26, px = [], R = (i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < n * n; i++) px.push([(i % n + .15 + .7 * R(i)) / n, (Math.floor(i / n) + .15 + .7 * R(i + 9001)) / n, .55 + .9 * R(i + 77)]);
  // 모공 사이 가느다란 살금 = 가장 가까운 두 점까지 거리의 차
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, ci = Math.floor(u * n), cj = Math.floor(v * n); let a = 9, b = 9, w = 1; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const q = px[((cj + dj + n) % n) * n + (ci + di + n) % n]; let dx = Math.abs(q[0] - u), dy = Math.abs(q[1] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx * 1.25, dy) * n; if (d < a) { b = a; a = d; w = q[2]; } else if (d < b) b = d; }
    h[y * S + x] = Math.min(1, (b - a) * 2.6) * .55 + .45 * Math.min(1, Math.max(0, a / (.30 * w))) ; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const at = (a, b) => h[((b + S) % S) * S + (a + S) % S], dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1), o = (y * S + x) * 4; im.data[o] = 128 - dx * 150; im.data[o + 1] = 128 + dy * 150; im.data[o + 2] = h[y * S + x] * 255; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return shared.uPore.value = t;
}
// 자락(sk 뼈가 붙은 정점)은 다리 통(캡슐 넷) 밖으로 밀려난다: 깊은 주름 골도 허벅지에 뚫리지 않고 다리 위에 눌려 걸친다
// (곧게 선 다리는 골반께를 밀지 않는다: 허리띠 밑이 풍선처럼 부푼다. 앉거나 무릎을 들 때만 넓적다리 뿌리까지 민다)
// (종아리는 바로 곁의 점만 민다: 무릎을 꿇으면 접힌 종아리가 엉덩이께 자락을 무릎 앞까지 끌고 간다)
// lay = 바깥에 덮은 옷의 수(tools/people/layers.py): 덮인 겹은 깊이만 조금 뒤로 물려, 굽힌 무릎·든 팔에서도 안 옷이 겉옷을 뚫고 보이지 않는다
const LAY = 0.028 * SCALE * 255 / 64;
const legPush = (vs) => vs.replace('#include <common>', '#include <common>\nuniform vec4 uLeg[8]; attribute float lay;').replace('#include <project_vertex>', `#include <project_vertex>
      if (lay > 0.) { vec4 lq = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - lay * ${LAY.toFixed(5)}, 1.); gl_Position.z = lq.z / lq.w * gl_Position.w; }`).replace('#include <skinning_vertex>', `#include <skinning_vertex>
      #ifdef USE_SKINNING
      { float skw = dot(skinWeight, step(vec4(${SK0 - .5}), skinIndex));
        if (skw > .04) { vec3 h0 = vec3(position.x, 0., position.z + .02); float r0 = length(h0); h0 /= max(r0, 1e-4); float soft = smoothstep(.04, .35, skw), keep = .010 + .13 * clamp(r0 - .11, 0., .22);
          for (int i = 0; i < 4; i++) { vec3 A = uLeg[i * 2].xyz, D = uLeg[i * 2 + 1].xyz - A; float L = length(D); if (L < 1e-4) continue; D /= L; float tr = dot(transformed - A, D) / L, t = clamp(tr, 0., 1.), sh = i == 1 || i == 3 ? smoothstep(0., .22, tr) : 1.; vec3 w = transformed - A - D * (t * L), N = h0 - dot(h0, D) / max(.08, 1. - D.y) * (D - vec3(0., 1., 0.)); N -= D * dot(N, D); N = normalize(N + 1e-5);
            float R = mix(uLeg[i * 2].w, uLeg[i * 2 + 1].w, t) * (i == 1 || i == 3 ? 1. : 1. - .24 * smoothstep(.55, .90, -D.y) * N.x * N.x) + keep, al = dot(w, N), lt = length(w - N * al); if (i == 1 || i == 3) sh *= smoothstep(-1.35, -.85, al / R); else sh *= mix(1., smoothstep(.02, .42, tr), smoothstep(.55, .90, -D.y)); float top = lt < R * .8 ? sqrt(R * R - lt * lt) : R * .6 - (lt - R * .8) * 1.333; transformed += N * max(0., top - al) * soft * sh * (1.0 - smoothstep(1.9, 2.6, lt / R)); } } }
      #endif`);
/** 갈래 그림(B): 피부 0 · 가죽 .33 · 천 .66 · 쇠 1 에 따라 다르게 빛난다 */
function skinCloth(m, upm) {
  weaveTex(); poreTex(); const legU = m.userData.leg = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }; m.onBeforeCompile = s => {
    s.uniforms.uWeave = shared.uWeave; s.uniforms.uPore = shared.uPore; s.uniforms.uRim = shared.uRim; s.uniforms.uRimD = shared.uRimD; s.uniforms.uWk = { value: 1 / (upm * .0085) }; s.uniforms.uLeg = legU;
    s.vertexShader = legPush(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uWeave, uPore; uniform float uWk; uniform vec3 uRim, uRimD; float gKind = .66; float gSkin = 0., gCloth = 0., gEye = 0.;`)
      .replace('#include <roughnessmap_fragment>', `vec4 texelK = texture2D(roughnessMap, vRoughnessMapUv); float roughnessFactor = roughness * texelK.g; gKind = texelK.b; gSkin = 1. - smoothstep(.10, .24, gKind); gEye = gSkin * (1. - smoothstep(.11, .20, texelK.g)); gSkin *= 1. - gEye; gCloth = smoothstep(.46, .60, gKind) * (1. - smoothstep(.74, .86, gKind));`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = smoothstep(.84, .95, gKind);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
        { vec3 wv = texture2D(uWeave, vNormalMapUv * uWk).xyz; float wf = gCloth * .55; normal = normalize(normal + tbn * vec3((wv.xy - .5) * wf, 0.)); diffuseColor.rgb *= mix(1., .80 + .30 * wv.z, gCloth * .8);
          vec3 pv = texture2D(uPore, vNormalMapUv * uWk * .30).xyz; normal = normalize(normal + tbn * vec3((pv.xy - .5) * gSkin * .55, 0.)); diffuseColor.rgb *= mix(1., .90 + .13 * pv.z, gSkin); roughnessFactor = mix(roughnessFactor, roughnessFactor * (1.14 - .24 * pv.z), gSkin); }
        #endif`)
      // 눈: 눈꺼풀 그늘은 옅게, 까만자위 위에는 늘 빛 한 점이 맺힌다 (둘레 밝기만큼) → 살아 있는 눈
      .replace('#include <aomap_fragment>', '#ifdef USE_AOMAP\n float aoKeep = texture2D(aoMap, vAoMapUv).r; reflectedLight.indirectDiffuse *= mix(1., mix(1., 1. / max(aoKeep, .2), .62), gEye);\n #endif\n#include <aomap_fragment>')
      .replace('#include <opaque_fragment>', `{ vec3 vv = normalize(vViewPosition), rr = reflect(-vv, normal); vec3 am = vec3(.25);
        #if NUM_HEMI_LIGHTS > 0
          am = hemisphereLights[0].skyColor * .30 + hemisphereLights[0].groundColor * .10;
        #endif
        float c1 = smoothstep(.950, .982, dot(rr, normalize(vec3(-.42, .52, .74)))), c2 = smoothstep(.90, .99, dot(rr, normalize(vec3(.55, -.25, .80)))) * .16; outgoingLight += gEye * (c1 + c2) * (am + .04);
        float nv = max(0., dot(normal, vv)), rf = pow(max(0., 1. - nv), 2.4) * smoothstep(.0, .13, nv) * 1.1 * smoothstep(-.15, .65, dot(normal, uRimD)); outgoingLight += uRim * rf * (.30 + 1.1 * diffuseColor.rgb) * (1. - gEye); }
        #include <opaque_fragment>`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        // 살: 빛이 번져 그늘 경계가 붉게 풀린다 / 천: 보풀에 빛이 걸린다
        void RE_Direct_Folk(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          PhysicalMaterial mt = material; mt.specularF90 = mix(1., .12, smoothstep(.35, .8, material.roughness));      // 거친 천·가죽은 스치는 각에서 하얗게 빛나지 않는다
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, mt, reflectedLight);
          float d = dot(geometryNormal, directLight.direction);
          vec3 wrap = clamp((vec3(d) + vec3(.42, .17, .11)) / (1. + vec3(.42, .17, .11)), 0., 1.) - vec3(clamp(d, 0., 1.));
          reflectedLight.directDiffuse += gSkin * max(wrap, 0.) * directLight.color * BRDF_Lambert(material.diffuseColor) * vec3(1., .62, .5);
          float nv = clamp(dot(geometryNormal, geometryViewDir), 0., 1.), fz = pow(1. - nv, 3.5) * smoothstep(0., .22, nv);
          reflectedLight.directDiffuse += gCloth * fz * .55 * clamp(d * .7 + .3, 0., 1.) * directLight.color * BRDF_Lambert(material.diffuseColor + .02);
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Folk`);
  };
  m.customProgramCacheKey = () => 'folk'; return m;
}
const SK0 = 55;               // 자락 뼈가 시작하는 번호 (몸 53 + 눈 2)
const mobile = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
function tex(url, srgb, max) {
  return fetch(at(url)).then(r => { if (!r.ok) throw new Error(url); return r.blob(); }).then(b => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(im => max && im.width > max ? createImageBitmap(im, { resizeWidth: max, resizeHeight: max, resizeQuality: 'high' }) : im).then(im => {
    const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
  });
}
const templates = new Map(); let hairTex = null, hairP = null;
/** 사람 모델 한 벌 (여럿이 나눠 쓴다) */
export function loadPerson(name, { max = mobile ? 1024 : 2048, aux = max } = {}) {
  if (!templates.has(name)) templates.set(name, Promise.all([grab(`${name}.bin`), ...['c', 'n', 'm'].map(k => tex(new URL(`${name}_${k}.webp`, BASE), k === 'c', k === 'c' ? max : aux)), ...['f', 'e'].map(k => tex(new URL(`${name}_${k}.webp`, BASE), true, 0).catch(() => null)), loadLock(), loadMoves()]).then(([buf, c, n, m, f, e, lock]) => {
    const hl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), at0 = 4 + hl, geos = {}; if (buf.folded) unpack(buf, H, at0);
    for (const g of H.meshes) {
      if (g.name === 'stub') continue;      // 옛 목 그루터기: 머리를 다시 얹을 때만 쓴다 (heads.py)
      const G = new THREE.BufferGeometry(), sub = (T, at, len) => new T(buf.slice(at0 + at, at0 + at + len * T.BYTES_PER_ELEMENT)), p = sub(Uint16Array, g.pos, g.n * 3), P = new Float32Array(g.n * 3);
      for (let i = 0; i < p.length; i++) P[i] = g.lo[i % 3] + p[i] / 65535 * (g.hi[i % 3] - g.lo[i % 3]);
      G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(sub(Int8Array, g.nor, g.n * 3), x => x / 127), 3)); const uv = Float32Array.from(sub(Uint16Array, g.uv, g.n * 2), x => x / 65535);
      G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); G.setAttribute('skinIndex', new THREE.BufferAttribute(sub(Uint8Array, g.j, g.n * 4), 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sub(Uint8Array, g.w, g.n * 4), 4, true)); G.setIndex(new THREE.BufferAttribute(g.wide ? sub(Uint32Array, g.idx, g.tri * 3) : sub(Uint16Array, g.idx, g.tri * 3), 1));
      if (g.morph) { G.morphAttributes.position = g.morph.map(mo => { const d = Float32Array.from(sub(Int8Array, mo.at, g.n * 3), x => x / 127 * mo.k), a = new THREE.BufferAttribute(d, 3); a.name = mo.n; return a; }); G.morphTargetsRelative = true; }
      if (g.col != null) G.setAttribute(H.style === 'vr' && !g.name.startsWith('hair') ? 'fw' : 'color', new THREE.BufferAttribute(sub(Uint8Array, g.col, g.n * 3), 3, true));
      if (g.name.startsWith('head') && H.style !== 'real') { const hb = H.bones.findIndex(b => b.n === 'head'), J = G.attributes.skinIndex.array, W = G.attributes.skinWeight.array, K = new Uint8Array(g.n); for (let i = 0; i < g.n; i++) { let h = 0; for (let e = i * 4; e < i * 4 + 4; e++) if (J[e] === hb) h += W[e] / 255; K[i] = 255 * clamp((1 - h) / .22, 0, 1); } G.setAttribute('nk', new THREE.BufferAttribute(K, 1, true)); }      // 목(머리뼈만 따르지 않는 살): 뒤에서 드는 테두리 빛이 턱 밑에 허옇게 걸리지 않게
      if (g.lay != null) G.setAttribute('lay', new THREE.BufferAttribute(sub(Uint8Array, g.lay, g.n), 1, true)); if (g.dye != null) G.setAttribute('dye', new THREE.BufferAttribute(sub(Uint8Array, g.dye, g.n), 1, true));
      if (g.name === 'hair' && !H.style) { const C = G.attributes.color.array; for (let i = 0; i < C.length; i += 3) { const l = (C[i] + C[i + 1] + C[i + 2]) / 765, k = 1 + 1.5 * Math.exp(-l / .035); for (let e = 0; e < 3; e++) C[i + e] = Math.min(255, C[i + e] * k + (e ? 0 : 1)); }      // 검은 머리도 빛 아래에서는 짙은 갈색으로 보인다
        // 머리채 면마다 따로 둥글어 국수처럼 보이지 않게, 법선을 머리 바깥쪽으로 고루 섞는다
        const c = H.bones.find(b => b.n === 'head').at, k = H.h / 1.75, N = G.attributes.normal.array; for (let i = 0; i < g.n; i++) { const x = P[i * 3] - c[0], y0 = P[i * 3 + 1] - c[1] - .070 * k, y = y0 < 0 ? y0 * .15 : y0, z = P[i * 3 + 2] - c[2] - .012 * k, l = 1.15 / (Math.hypot(x, y, z) || 1); const nx = N[i * 3] * .7 + x * l, ny = N[i * 3 + 1] * .7 + y * l, nz = N[i * 3 + 2] * .7 + z * l, m = 1 / (Math.hypot(nx, ny, nz) || 1); N[i * 3] = nx * m; N[i * 3 + 1] = ny * m; N[i * 3 + 2] = nz * m; }
      }
      G.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H.h * .5, 0), H.h * .85); G.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -.2, -1), new THREE.Vector3(1, H.h + .3, 1)); geos[g.name] = { G, morph: g.morph && g.morph.map(x => x.n) };
    }
    if (H.style === 'vr') { const legU = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, dye = H.meshes.some((g) => g.name === 'body' && g.dye != null) ? { value: new THREE.Vector4(1, 1, 1, 0) } : null, body = toonBody(c, n, m, shared, { legs: legPush, legU, dye }), hair = toonLock(lock, H.crown, shared), head = toonFace(f, H.face, shared), eyes = toonIris(e, shared); return { name, H, geos, mat: body, tex: [c, n, m, f, e], dye, mats: { body, far: body, head, headfar: head, hair, hairfar: hair, eyes }, over: toonIris(e, shared, eyes.userData.gaze, .42) }; }
    if (H.style === 'toon') { const legU = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, dye = H.meshes.some((g) => g.dye != null) ? { value: new THREE.Vector4(1, 1, 1, 0) } : null, body = toonBody(c, n, m, shared, { legs: legPush, legU, dye }), hair = toonHair(H.crown, shared); return { name, H, geos, mat: body, tex: [c, n, m], dye, mats: { body, far: body, head: toonBody(c, n, m, shared, { lift: .30 }), hair, hairfar: hair, eyes: toonEye(H.eye, shared) } }; }
    const mat = skinCloth(new THREE.MeshStandardMaterial({ map: c, normalMap: n, roughnessMap: m, metalnessMap: m, aoMap: m, metalness: 1, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 1 }), H.upm || .35); mat.normalScale.set(1, 1);
    return { name, H, geos, mat, tex: [c, n, m] };
  }));
  return templates.get(name);
}

const T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), Q1 = Q(), Q2 = Q(), Q3 = Q(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), M4 = new THREE.Matrix4();

export class Person {
  constructor(t, { shadow = true, lod = 14 } = {}) {
    this.t = t; const H = t.H; this.root = new THREE.Group(); this.fit = new THREE.Group(); this.fit.scale.setScalar(SCALE); this.root.add(this.fit);
    this.legs = Array.from({ length: 8 }, () => new THREE.Vector4()); this.bones = H.bones.map(b => { const o = new THREE.Bone(); o.name = b.n; return o; }); this.bi = Object.fromEntries(H.bones.map((b, i) => [b.n, i]));
    const R = H.bones.map(b => { const r = b.R; return new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1); }), inv = [];
    this.off = [];           // 쉬는 자리(부모 기준)
    H.bones.forEach((b, i) => {
      const o = this.bones[i], p = b.p, at = new THREE.Vector3(...b.at);
      if (p >= 0) { at.sub(T1.set(...H.bones[p].at)).applyMatrix4(R[p].clone().transpose()); this.bones[p].add(o); } else this.fit.add(o);
      o.position.copy(at); this.off.push(at.clone()); o.quaternion.identity(); inv.push(new THREE.Matrix4().makeTranslation(...b.at).multiply(R[i]).invert());
    });
    this.skel = new THREE.Skeleton(this.bones, inv); this.mesh = {};
    for (const [k, g] of Object.entries(t.geos)) {
      const m = new THREE.SkinnedMesh(g.G, t.mats ? t.mats[k] : k === 'hair' ? hairMat() : t.mat); m.name = k; m.bind(this.skel, new THREE.Matrix4()); m.castShadow = shadow && k !== 'eyes'; m.receiveShadow = true; m.frustumCulled = true; m.boundingSphere = g.G.boundingSphere; m.boundingBox = g.G.boundingBox; this.fit.add(m); this.mesh[k] = m;
      if (H.skirt && (k === 'body' || k === 'far')) m.onBeforeRender = () => { const u = t.mat.userData.leg.value; for (let i = 0; i < 8; i++) u[i].copy(this.legs[i]); t.mat.uniformsNeedUpdate = true; };
      if (k === 'eyes') m.onBeforeRender = () => { t.mats.eyes.userData.gaze.value.set(this.gz[0], this.gz[1]); t.mats.eyes.uniformsNeedUpdate = true; if (t.over) t.over.uniformsNeedUpdate = true; };
      if (g.morph) { if (k === 'head') this.morph = Object.fromEntries(g.morph.map((n, i) => [n, i])); m.morphTargetInfluences = this.infl ||= g.morph.map(() => 0); }
      if (k === 'eyes' && t.over) { const o = this.brows = new THREE.SkinnedMesh(g.G, t.over); o.bind(this.skel, new THREE.Matrix4()); o.morphTargetInfluences = this.infl; o.receiveShadow = true; o.boundingSphere = m.boundingSphere; o.boundingBox = m.boundingBox; o.renderOrder = 1; o.onBeforeRender = m.onBeforeRender; this.fit.add(o); }
    }
    for (const k of ['far', 'hairfar', 'headfar']) if (this.mesh[k]) this.mesh[k].visible = false; this.lod = lod; this.far = false; this.gz = [0, 0];
    this.hip = H.bones[0].at[1]; this.pose = newPose(); this.tmp = newPose(); this.tmp2 = newPose(); this.phase = Math.random(); this.t0 = Math.random() * 20; this.time = this.t0; this.speed = 0; this.turn = 0; this.yaw = 0; this.lean = 0;
    this.layers = [];        // 겹치는 동작 {clip, w, mask, t, rate}
    this.shot = null;        // 한 번 하는 동작
    this.stance = null; this.stanceW = 0; this.look = null; this.lookW = 0; this.lq = [0, 0]; this.face = { smile: 0, frown: 0, brow: 0, open: 0, ooh: 0 }; this.faceT = {}; this.blinkT = 1 + Math.random() * 3; this.talkT = 0; this.ik = null; this.drops = new Map();
    this.base = 'idle'; this.baseT = 0; this.prev = null; this.prevW = 0; this.wind = 0;
    this.outK = 1; this.outQ = H.out ? ['l', 'r'].map((sd, i) => { const r = H.bones[this.bi['clavicle_' + sd]].R; return [this.bones[this.bi['upperarm_' + sd]], new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(r[6], r[7], r[8]).normalize(), i ? -H.out : H.out)]; }) : null;      // 팔 벌림: 배나 두꺼운 겉옷에 팔이 파묻히지 않게
    if (H.skirt) this.skirt = makeSkirt(this);
  }
  /** 바탕 동작(서기·앉기·팔짱…)을 부드럽게 갈아 끼운다 */
  setBase(k, fade = 0.35) { if (this.base === k) return; this.prev = this.base; this.prevT = this.baseT; this.prevW = 1; this.fade = fade; this.base = k; this.baseT = M.clips[k].loop ? Math.random() * M.clips[k].T : 0; }
  /** 한 번 하는 동작. mask: 'upper' 등(걸으면서) */
  play(k, { mask = null, rate = 1, fade = 0.18, hold = false, from = 0, onEnd = null } = {}) { this.shot = { c: M.clips[k], t: from, mask, rate, fade, hold, onEnd, w: 0 }; }
  stop() { if (this.shot) this.shot.t = Math.max(this.shot.t, this.shot.c.T - this.shot.fade * this.shot.rate); if (this.shot) this.shot.hold = false; }
  /** 겹침 동작 켜고 끄기 (이야기 손짓·등불 들기 …) */
  layer(k, w, mask = 'upper', rate = 1) { let l = this.layers.find(x => x.k === k); if (!l) { if (!w) return; this.layers.push(l = { k, c: M.clips[k], w: 0, mask, t: Math.random() * 3, rate }); } l.to = w; }
  bone(n) { return this.bones[this.bi[n]]; }
  /** 발이 땅에서 뜨거나 파묻히지 않게: 동작마다 프레임별 골반 높이 보정을 재 둔다 */
  dropOf(c) {
    let d = this.drops.get(c); if (d) return d; const n = Math.min(c.n, 24), H = this.t.H; d = new Float32Array(n); const w = [], names = ['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'], sole = { foot_l: this.sole('foot_l'), foot_r: this.sole('foot_r') };
    const src = M.rest, hs = 1; const P = newPose();
    for (let i = 0; i < n; i++) {
      sample(c, c.T * i / (c.loop ? n : n - 1), P);
      const low = (mine) => { let lo = 9; for (const s of 'lr') { let q = new THREE.Quaternion().fromArray(P.q, 0), p = new THREE.Vector3(P.p[0], P.p[1], P.p[2]).multiplyScalar(mine ? this.hip : 1); if (mine) p.add(this.off[0]); else p.add(new THREE.Vector3(...src.pelvis)); let par = 'pelvis'; for (const b of ['thigh', 'calf', 'foot', 'ball']) { const k = `${b}_${s}`, i2 = M.bi[k]; const o = mine ? this.off[i2] : new THREE.Vector3(...src[k]).sub(new THREE.Vector3(...src[par])); p.add(o.clone().applyQuaternion(q)); q = q.clone().multiply(new THREE.Quaternion().fromArray(P.q, i2 * 4)); par = k; if (b === 'foot') { const heel = new THREE.Vector3(0, mine ? -this.off0('foot_' + s) : -src['foot_' + s][1], mine ? -.055 : -.055).applyQuaternion(q).add(p); lo = Math.min(lo, heel.y); } if (b === 'ball') { const toe = new THREE.Vector3(0, mine ? -this.off0('ball_' + s) : -src['ball_' + s][1], mine ? .05 : .05).applyQuaternion(q).add(p); lo = Math.min(lo, toe.y); } } } return lo; };
      d[i] = low(false) * this.hip - low(true);
    }
    this.drops.set(c, d); return d;
  }
  off0(n) { return this.t.H.bones[this.bi[n]].at[1]; }
  sole() { return 0; }
  dropAt(c, t) { const d = this.dropOf(c), f = c.loop ? ((t / c.T) % 1 + 1) % 1 * d.length : clamp(t / c.T, 0, 1) * (d.length - 1), i = Math.floor(f) % d.length, j = c.loop ? (i + 1) % d.length : Math.min(d.length - 1, i + 1); return lerp(d[i], d[j], f - Math.floor(f)); }

  /** 매 프레임. speed: 장면 단위/초, o.gait: 'walk'|'stroll'|'carry' 걸음새, o.drag: 끄는 힘 0~1 */
  update(dt, { speed = 0, turn = 0, gait = 'walk', drag = 0, crouch = 0 } = {}) {
    this.time += dt; const P = this.pose, A = this.tmp; this.speed += (speed - this.speed) * Math.min(1, dt * 9); const v = this.speed / SCALE;      // 미터/초
    this.turn += (clamp(turn, -4, 4) - this.turn) * Math.min(1, dt * 6);
    // 1) 바탕
    const bc = M.clips[this.base]; this.baseT += dt; let drop = this.dropAt(bc, this.baseT); sample(bc, this.baseT, P);
    if (this.prevW > 0) { this.prevW = Math.max(0, this.prevW - dt / this.fade); this.prevT += dt; const pc = M.clips[this.prev]; sample(pc, this.prevT, A); const w = ease(this.prevW); mixPose(P, A, w); drop = lerp(drop, this.dropAt(pc, this.prevT), w); }
    // 2) 걸음: 빠르기에 맞는 두 동작을 같은 발 박자로 섞는다
    if (v > 0.05) {
      const g = [[M.clips[gait] || M.clips.walk, 1.25], [M.clips.jog, 5.0], [M.clips.sprint, 7.6]]; let a = g[0][0], b = g[0][0], k = 0;
      if (v > g[1][1]) { a = g[1][0]; b = g[2][0]; k = clamp((v - g[1][1]) / (g[2][1] - g[1][1]), 0, 1); } else if (v > g[0][1] * 1.25) { a = g[0][0]; b = g[1][0]; k = clamp((v - g[0][1] * 1.25) / (g[1][1] - g[0][1] * 1.25), 0, 1); }
      const vc = lerp(a.v / 1, b.v / 1, k) * this.hip, T = lerp(a.T, b.T, k), rate = clamp(v / Math.max(.2, vc), .55, 1.6); this.phase = (this.phase + dt * rate / T) % 1; const w = ease(clamp(v / 0.8, 0, 1));
      const ta = (this.phase + a.off) * a.T, tb = (this.phase + b.off) * b.T; sample(a, ta, A); let dr = this.dropAt(a, ta);
      if (k > 0) { sample(b, tb, this.tmp2); mixPose(A, this.tmp2, k); dr = lerp(dr, this.dropAt(b, tb), k); }
      mixPose(P, A, w); drop = lerp(drop, dr, w); this.walking = w;
    } else this.walking = 0;
    // 3) 겹침 동작
    for (const l of this.layers) { l.w += clamp((l.to || 0) - l.w, -dt * 3.5, dt * 3.5); l.t += dt * l.rate; if (l.w > 0) { sample(l.c, l.t, A); mixPose(P, A, l.w, maskOf(l.mask), 0); } }
    this.layers = this.layers.filter(l => l.w > 0 || l.to);
    // 4) 한 번 하는 동작
    const s = this.shot;
    if (s) {
      s.t += dt * s.rate; const left = (s.c.T - s.t) / s.rate; s.w = Math.min(1, s.w + dt / s.fade); let w = ease(s.w); if (!s.hold && left < s.fade) w *= ease(clamp(left / s.fade, 0, 1));
      sample(s.c, s.t, A); mixPose(P, A, w, s.mask && maskOf(s.mask), s.mask ? 0 : w); if (!s.mask) drop = lerp(drop, this.dropAt(s.c, s.t), w);
      if (s.t >= s.c.T && !s.hold) { this.shot = null; s.onEnd && s.onEnd(); }
    }
    // 4') 일하는 자세: 때(over.t)를 밖에서 정한다
    const ov = this.over; if (ov) { ov.w += clamp(ov.to - ov.w, -dt * 5, dt * 7); if (ov.w <= 0 && !ov.to) this.over = null; else { sample(ov.c, ov.t, A); const w = ease(ov.w); mixPose(P, A, w); drop = lerp(drop, this.dropAt(ov.c, ov.t), w); } }
    // 5) 뼈에 옮긴다
    const n = M.nb; for (let i = 0; i < n; i++) this.bones[i].quaternion.fromArray(P.q, i * 4); if (this.outQ) { this.outK += ((this.base === 'arms' ? 0 : 1) - this.outK) * Math.min(1, dt * 4); for (const [b, q] of this.outQ) b.quaternion.premultiply(Q1.identity().slerp(q, this.outK)); }
    const h = this.hip; this.bones[0].position.set(this.off[0].x + P.p[0] * h, this.off[0].y + P.p[1] * h + drop + (this.sink || 0), this.off[0].z + P.p[2] * h);
    // 숨쉬기·기울기
    const br = Math.sin(this.time * 1.7) * .012; this.add('spine_02', -br, 0, 0); this.add('spine_03', br * 1.4, 0, 0);
    this.lean += (clamp(-this.turn * v * .035, -.16, .16) - this.lean) * Math.min(1, dt * 5); if (Math.abs(this.lean) > .002) { this.add('pelvis', 0, 0, this.lean * .6); this.add('spine_02', 0, 0, this.lean * .5); this.add('neck_01', 0, 0, -this.lean * .6); }
    if (drag > 0) { this.add('spine_01', .22 * drag, 0, 0); this.add('spine_02', .16 * drag, 0, 0); this.add('neck_01', -.22 * drag, 0, 0); }
    if (this.relaxed) { for (const sd of 'lr') this.curl(sd, .34, this.relaxed); }
    this.act && this.act(dt);
    this.gaze(dt); this.expression(dt);
    this.root.updateMatrixWorld(true);
    if (this.seat || this.seatK > 0) this.sitOn(dt);
    if (this.ik) this.ik(dt);
    if (this.skirt && !this.far) { this.skirt.step(dt); }
    if (this.skirt) this.legPos();
  }
  /** 다리 통 넷(허벅지·종아리)의 자리와 굵기를 사람 틀(미터)로 */
  legPos() {
    const q = this.t.H.skirt.r || [.098, .072, .055], lk = this.lapK || 0, r = [Math.max(q[0], .108 * lk), Math.max(q[1], .098 * lk), q[2]]; M4.copy(this.fit.matrixWorld).invert(); let i = 0; const g = (b, w) => { T1.setFromMatrixPosition(this.bones[this.bi[b]].matrixWorld).applyMatrix4(M4); this.legs[i++].set(T1.x, T1.y, T1.z, w); };
    for (const s of 'lr') { g('thigh_' + s, r[0]); g('calf_' + s, r[1]); g('calf_' + s, r[1]); g('foot_' + s, r[2]); }
  }
  add(b, x, y, z) { const o = this.bones[this.bi[b]]; Q1.setFromEuler(E.set(x, y, z)); o.quaternion.multiply(Q1); }
  /** 손가락 굽힘 (k = 라디안쯤, 느슨하게 .3) */
  curl(s, k, w) { const e = s === 'r' ? 1 : -1; ['index', 'middle', 'ring', 'pinky'].forEach((f, j) => { for (let i = 0; i < 3; i++) { const b = this.bones[this.bi[`${f}_0${i + 1}_${s}`]]; if (b) { Q1.setFromAxisAngle(Z, e * k * [.75, 1.1, .7][i] * (1 + j * .14)); b.quaternion.slerp(Q1, w); } } }); }
  /** 시선: look = 장면 좌표 또는 null */
  gaze(dt) {
    let yaw = 0, pitch = 0, w = 0;
    if (this.look) {
      const hd = this.bones[this.bi.head]; hd.getWorldPosition(T1); T2.copy(this.look).sub(T1); const L = T2.length(); if (L > .05) { yaw = Math.atan2(T2.x, T2.z) - this.root.rotation.y; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); pitch = -Math.asin(clamp(T2.y / L, -1, 1)); w = Math.abs(yaw) < 1.9 ? 1 : 0; }
    }
    this.lookW += clamp(w - this.lookW, -dt * 2, dt * 2); const k = Math.min(1, dt * 5), sway = Math.sin(this.time * .43 + this.t0) * .05, sac = this.sac || (this.sac = { t: 0, x: 0, y: 0 });
    sac.t -= dt; if (sac.t < 0) { sac.t = .6 + Math.random() * 2.4; sac.x = (Math.random() - .5) * (w ? .10 : .36); sac.y = (Math.random() - .5) * .10; }
    this.lq[0] += (clamp(yaw, -1.15, 1.15) * this.lookW + sway * (1 - this.lookW) - this.lq[0]) * k; this.lq[1] += (clamp(pitch, -.5, .5) * this.lookW - this.lq[1]) * k;
    if (this.lookW > .01) { this.add('spine_03', 0, this.lq[0] * .18, 0); this.add('neck_01', this.lq[1] * .3, this.lq[0] * .30, 0); this.add('head', this.lq[1] * .55, this.lq[0] * .40, 0); }
    const ey = clamp((clamp(yaw, -1.3, 1.3) - this.lq[0]) * this.lookW + this.lq[0] * .15 + sac.x, -.42, .42), ex = clamp((pitch - this.lq[1]) * this.lookW + sac.y, -.25, .25);
    this.gz[0] = ey * 10; this.gz[1] = -ex * 9;      // 눈동자를 mm로 옮긴다
    for (const e of ['eye_l', 'eye_r']) if (this.bi[e] != null) this.bones[this.bi[e]].quaternion.setFromEuler(E.set(ex, ey, 0));
  }
  /** 표정: 눈 깜빡임 + 말할 때 입 모양(아·에·우) + 기분. faceT = { smile 미소, grin 이 드러낸 웃음, joy 눈웃음, soft 그윽함, wide 놀란 눈, down 처진 입, worry 근심, frown 찡그림, brow 눈썹 올림 } 0~1 */
  expression(dt) {
    const m = this.mesh.head; if (!m || !this.morph) return; this.blinkT -= dt; if (this.blinkT < -.16) this.blinkT = 1.6 + Math.random() * 4; const b = this.blinkT < 0 ? 1 - Math.abs((this.blinkT + .08) / .08) : 0, I = m.morphTargetInfluences, F = this.faceT, set = (k, v) => { if (this.morph[k] != null) I[this.morph[k]] = v; };
    let op = 0, oo = 0, ee = 0; if (this.talkT > 0) { this.talkT -= dt; const t = this.time * 11; op = Math.max(0, Math.sin(t) * .5 + Math.sin(t * .63 + 1) * .4 + Math.sin(t * 1.9) * .25) * .62; oo = Math.max(0, Math.sin(t * .47 + 2)) * .5; ee = Math.max(0, Math.sin(t * .39 + 4)) * .45; }
    const sm = F.smile || 0, joy = Math.max(F.joy || 0, (sm - .55) * 1.6), hush = 1 - .55 * Math.min(1, op * 2), want = { open: op, ooh: oo, ee, smile: sm * hush, grin: (F.grin || 0) * hush, joy, soft: F.soft || 0, wide: F.wide || 0, down: (F.down || 0) * hush, worry: F.worry || 0, frown: F.frown || 0, brow: (F.brow || 0) + op * .18 };
    for (const k in want) { const v = this.face[k] || 0; set(k, this.face[k] = v + (clamp(want[k], 0, 1) - v) * Math.min(1, dt * (k === 'open' || k === 'ooh' || k === 'ee' ? 22 : 6))); }
    const lid = clamp(1 - (this.face.joy || 0) * 1.05 - (this.face.soft || 0) * .25, 0, 1); set('blink', Math.max(clamp(b * 1.15, 0, 1) * (1 - (this.shut || 0)), this.shut || 0) * lid);      // 눈웃음을 지을 때는 이미 감겨 있다
  }
  /** 걸터앉기: 엉덩이를 앉을 것의 높이(seat, 땅에서 m)와 그 가운데에 맞추고 발은 하던 자리에 둔다 (키가 달라도 통나무에 묻히거나 뜨지 않는다) */
  sitOn(dt) {
    this.seatK = clamp((this.seatK || 0) + (this.seat ? dt : -dt) * 2.2, 0, 1); if (this.seat) this.seatY = this.seat; const k = ease(this.seatK), b = this.bones[0]; if (k <= 0) return;
    M4.copy(this.fit.matrixWorld).invert(); const F = ['l', 'r'].map(s => new THREE.Vector3().setFromMatrixPosition(this.bones[this.bi[`foot_${s}`]].matrixWorld)); T1.setFromMatrixPosition(this.bones[this.bi.pelvis].matrixWorld).applyMatrix4(M4);
    b.position.y += (this.seatY + .117 * this.hip - T1.y) * k; b.position.z += (-.27 - T1.z) * k; b.updateMatrixWorld(true); const pole = new THREE.Vector3(0, .35, 1).transformDirection(this.fit.matrixWorld); ['l', 'r'].forEach((s, i) => this.legTo(s, F[i], k, pole));
  }
  setFar(f) { if (f === this.far || !this.mesh.far) return; this.far = f; for (const [k, m] of Object.entries(this.mesh)) m.visible = k === 'eyes' || k.endsWith('far') === f; if (this.brows) this.brows.visible = !f; }
  /** 두 마디 IK: 팔(또는 다리) 끝을 장면 자리 target으로. pole = 팔꿈치가 향할 쪽(장면 방향) */
  reach(side, target, w = 1, pole = null, hand = null) {
    const a = this.bones[this.bi[`upperarm_${side}`]], b = this.bones[this.bi[`lowerarm_${side}`]], c = this.bones[this.bi[`hand_${side}`]]; solve(a, b, c, target, w, pole); if (hand) { c.parent.getWorldQuaternion(Q1).invert(); Q2.copy(Q1).multiply(hand); c.quaternion.slerp(Q2, w); c.updateMatrixWorld(true); }
  }
  /** 발을 장면 자리로 (발바닥은 하던 대로 둔다) */
  legTo(side, target, w = 1, pole = null) {
    const a = this.bones[this.bi[`thigh_${side}`]], b = this.bones[this.bi[`calf_${side}`]], c = this.bones[this.bi[`foot_${side}`]]; c.getWorldQuaternion(Q2); solve(a, b, c, target, w, pole); c.parent.getWorldQuaternion(Q1).invert(); c.quaternion.copy(Q1).multiply(Q2); c.updateMatrixWorld(true);
  }
  dispose() { this.skel.dispose(); this.root.removeFromParent(); }
}
const E = new THREE.Euler(0, 0, 0, 'YXZ');
const S1 = V(), S2 = V(), S3 = V(), S4 = V(), S5 = V(), S6 = V(), R1 = Q(), R2 = Q(), R3 = Q();
function solve(a, b, c, target, w, pole) {
  a.getWorldPosition(S1); b.getWorldPosition(S2); c.getWorldPosition(S3); const l1 = S1.distanceTo(S2), l2 = S2.distanceTo(S3); S4.copy(target).lerp(S3, 1 - w).sub(S1); const L = clamp(S4.length(), Math.abs(l1 - l2) * 1.05 + 1e-4, (l1 + l2) * .9995); S4.normalize();
  // 팔꿈치 자리
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); S5.copy(S2).sub(S1); if (pole) S5.normalize().multiplyScalar(1 - w).addScaledVector(pole, w); S5.addScaledVector(S4, -S5.dot(S4)); if (S5.lengthSq() < 1e-8) S5.set(0, -1, 0).addScaledVector(S4, S4.y); S5.normalize();
  S6.copy(S1).addScaledVector(S4, x).addScaledVector(S5, h);
  aim(a, S1, S2, S6); b.getWorldPosition(S2); c.getWorldPosition(S3); S6.copy(S1).addScaledVector(S4, L); aim(b, S2, S3, S6);
}
/** 뼈 o를 돌려 from→now 방향이 from→want 방향이 되게 */
function aim(o, from, now, want) { const u = now.clone().sub(from).normalize(), v = want.clone().sub(from).normalize(); R1.setFromUnitVectors(u, v); o.parent.getWorldQuaternion(R2); o.getWorldQuaternion(R3); o.quaternion.copy(R2.invert().multiply(R1).multiply(R3)); o.updateMatrixWorld(true); }

// ───────── 옷자락: 뼈 줄 8개를 줄(verlet)로 흔들고 다리에 밀리게 한다
function makeSkirt(p) {
  // 자락 = 허리에 매달린 마디 줄 n개. 다리(캡슐)는 그 줄이 향한 바깥쪽(다리가 돌면 같이 돈다)으로만 천을 민다 → 다리 양옆으로 갈라지거나 뚫리지 않는다
  const { n, k, end, r = [.098, .072, .055] } = p.t.H.skirt, bi = p.bi, H = p.t.H, legs = [['thigh_l', 'calf_l', r[0], r[1]], ['calf_l', 'foot_l', r[1], r[2]], ['thigh_r', 'calf_r', r[0], r[1]], ['calf_r', 'foot_r', r[1], r[2]]].map(([a, b, r0, r1]) => ({ a: p.bones[bi[a]], b: p.bones[bi[b]], r0, r1, A: V(), B: V(), D: V(), q: Q(), q0: restQ(H, bi[a]).invert(), at: new THREE.Vector3(...H.bones[bi[a]].at), up: 0, sx: a.endsWith('_l') ? 1 : -1, thigh: a[0] === 't' })), C = [], pel = p.bones[0], pr = new THREE.Vector3(...H.bones[0].at), p0 = restQ(H, 0).invert();
  for (let i = 0; i < n; i++) { const J = []; for (let j = 0; j < k; j++) J.push(bi[`sk${i}_${j}`]); const at = J.map(q => new THREE.Vector3(...H.bones[q].at)); at.push(new THREE.Vector3(...end[i])); const nn = new THREE.Vector3(at[0].x - pr.x, 0, at[0].z - pr.z).normalize(); C.push({ J, rest: at, x: at.map(V), o: at.map(V), L: at.slice(1).map((q, j) => q.distanceTo(at[j])), n: nn, on: false, g: at.map(V), e: at.map(V) }); }
  const M_ = C.map((c, i) => ({ a: c, b: C[(i + 1) % n], n: c.n.clone().add(C[(i + 1) % n].n).normalize() })); for (const e of [...C, ...M_]) e.N = legs.map(() => V());
  const tmp = V(), d = V(), q = Q(), g = V(), w = V(), pw = Q(), fw = V(), tl = V(), up_ = V(), hq = Q(), Q_ID = Q(), side = V(); let acc = 0; const HZ = 1 / 60, toWorld = (v, out) => out.copy(v).sub(pr).applyMatrix4(pel.matrixWorld);
  /** 점 x가 다리 l 안쪽(바깥 방향 N 기준)에 있으면 얼마나 밀어야 하나 */
  const push = (x, N, l, S) => { const tr = w.copy(x).sub(l.A).dot(l.D) / l.len, t = clamp(tr, 0, 1), up = l.thigh ? sstep(.55, .90, -l.D.y) * (1 - sstep(.02, .42, tr)) : 0; if (up > .99) return 0; w.copy(x).sub(l.A).addScaledVector(l.D, -t * l.len); const sl = l.thigh ? sstep(.55, .90, -l.D.y) * side.dot(N) ** 2 : 0, R = (lerp(l.r0, l.r1, t) * (1 - .24 * sl) + .022 - .012 * sl) * S, al = w.dot(N), lat = Math.sqrt(Math.max(0, w.lengthSq() - al * al)); if (lat > R * 1.9) return 0; return (1 - up) * Math.max(0, (lat < R * .8 ? Math.sqrt(R * R - lat * lat) : R * .6 - (lat - R * .8) * 1.333) - al); };
  return {
    C, reset() { for (const c of C) c.on = false; }, step(dt) {
      acc = Math.min(acc + dt, .05); let it = 0; while (acc >= HZ && it++ < 3) { acc -= HZ; sim(p.fit.getWorldScale(tmp).x); }
      pel.getWorldQuaternion(pw); const S = p.fit.getWorldScale(tmp).x;
      for (const c of C) { let par = q.copy(pw).clone(); for (let j = 0; j < c.J.length; j++) { const b = p.bones[c.J[j]]; d.copy(c.rest[j + 1]).sub(c.rest[j]).normalize(); tmp.copy(c.x[j + 1]).sub(c.x[j]); const len = tmp.length(); tmp.multiplyScalar(1 / (len || 1)).applyQuaternion(Q2.copy(par).invert()); b.quaternion.setFromUnitVectors(d, tmp); if (j + 1 < c.J.length) p.bones[c.J[j + 1]].position.copy(p.off[c.J[j + 1]]).multiplyScalar(clamp(len / (c.L[j] * S), .9, 1.3)); par = par.clone().multiply(b.quaternion); } }
      pel.updateMatrixWorld(true);
    },
  };
  function sim(S) {
    pel.getWorldQuaternion(pw); Q3.copy(pw).multiply(p0);
    for (const l of legs) { l.a.getWorldPosition(l.A); l.b.getWorldPosition(l.B); l.D.copy(l.B).sub(l.A); l.len = l.D.length() || 1e-4; l.D.multiplyScalar(1 / l.len); l.a.getWorldQuaternion(l.q).multiply(l.q0); }
    fw.set(0, 0, 1).applyQuaternion(Q3); side.set(1, 0, 0).applyQuaternion(Q3); for (const l of legs) l.up = clamp(l.D.dot(fw) * 1.5, 0, .92);
    for (const e of C) legs.forEach((l, i) => { e.N[i].copy(e.n).applyQuaternion(l.q); e.N[i].addScaledVector(l.D, -e.N[i].dot(l.D)).normalize(); }); for (const e of M_) legs.forEach((l, i) => { e.N[i].copy(e.n).applyQuaternion(l.q); e.N[i].addScaledVector(l.D, -e.N[i].dot(l.D)).normalize(); });
    const wind = p.wind || 0, K = C[0].x.length;
    // 허리를 숙이면 자락은 몸통이 아니라 땅 쪽으로 늘어진다: 붙드는 자세를 반쯤 세운다
    up_.set(0, 1, 0).applyQuaternion(Q3); const tilt = clamp(1 - up_.y, 0, 1); hq.setFromUnitVectors(up_, tl.set(0, 1, 0)); hq.slerp(Q_ID, 1 - clamp(tilt * 2.2, 0, .62));
    for (const c of C) {
      toWorld(c.rest[0], tmp); if (!c.on || tmp.distanceToSquared(c.x[0]) > 1) { c.rest.forEach((r, j) => { toWorld(r, c.x[j]); c.o[j].copy(c.x[j]); }); c.on = true; }
      c.x[0].copy(tmp);
      for (let j = 1; j < K; j++) { const x = c.x[j], o = c.o[j]; g.copy(x).sub(o).multiplyScalar(.88); const gl = g.length(), gm = .05 * S; if (gl > gm) g.multiplyScalar(gm / gl); o.copy(x); x.add(g); x.y -= 5.2 * S * HZ * HZ; x.x += Math.sin(p.time * 2.1 + j + c.n.x) * wind * S * HZ * HZ; x.z += Math.cos(p.time * 1.7 + j * 1.3) * wind * .6 * S * HZ * HZ; toWorld(c.rest[j], tmp); if (tilt > .05) tmp.sub(c.x[0]).applyQuaternion(hq).add(c.x[0]); c.g[j].copy(tmp); let k = Math.max(.03, .13 - j * .03);
        // 앞자락은 들린 허벅지를 따라 눕는다 (앉기·달리기)
        if (c.n.z > .1) for (const l of [legs[0], legs[2]]) { const f = clamp(.5 + c.n.x * l.sx * 1.3, 0, 1) * clamp(c.n.z * 1.6, 0, 1) * l.up; if (f > .02) { tl.copy(c.rest[j]).sub(l.at).multiplyScalar(S).applyQuaternion(l.q).add(l.A); tmp.lerp(tl, f); k = Math.max(k, f * .30); } }
        x.lerp(tmp, k); c.e[j].copy(x).sub(c.g[j]); }
    }
    // 이웃한 줄끼리 이어진 한 천: 한 줄만 뾰족하게 들리지 않고 둘레가 함께 따라온다
    for (let j = 1; j < K; j++) for (let i = 0; i < n; i++) { const a = C[(i + n - 1) % n].e[j], b = C[(i + 1) % n].e[j]; C[i].x[j].addScaledVector(tmp.copy(a).add(b).multiplyScalar(.5).sub(C[i].e[j]), .22); }
    for (let r = 0; r < 3; r++) for (let j = 1; j < K; j++) {
      for (const c of C) { const x = c.x[j]; d.copy(x).sub(c.x[j - 1]); const e = d.length() || 1e-5, L = c.L[j - 1] * S; if (e > L * (r === 2 ? 1.22 : 1) || e < L * .92) x.copy(c.x[j - 1]).addScaledVector(d, (e > L ? L * (r === 2 ? 1.22 : 1) : L * .92) / e); }
      for (let i = 0; i < legs.length; i++) for (const c of C) { const s = push(c.x[j], c.N[i], legs[i], S); if (s > 0) c.x[j].addScaledVector(c.N[i], s); }
      for (let i = 0; i < legs.length; i++) for (const e of M_) { tmp.copy(e.a.x[j]).lerp(e.b.x[j], .5); const s = push(tmp, e.N[i], legs[i], S); if (s > 0) { e.a.x[j].addScaledVector(e.N[i], s); e.b.x[j].addScaledVector(e.N[i], s); } }
    }
    // 한 무릎을 세우고 꿇었나: 눕다시피 한 허벅지 + 반대쪽 무릎은 땅에
    let lap = 0; const gy = p.root.matrixWorld.elements[13]; for (const [l, o] of [[legs[0], legs[2]], [legs[2], legs[0]]]) { const k = clamp((l.D.y + .55) / .30, 0, 1) * clamp((.32 * S - (o.B.y - gy)) / (.12 * S), 0, 1); if (k > .02) { drape(l, k, S, K); lap = k; } }
    // 걸터앉았나: 두 허벅지가 다 눕다시피 하면 앞자락이 무릎 위에 펼쳐진다 (흔들리게 두면 허벅지 사이로 구겨져 빠진다)
    const sit = Math.min(...[legs[0], legs[2]].map(l => clamp((l.D.y + .62) / .30, 0, 1))); if (sit > .02 && lap < .02) { drape(legs[0], sit, S, K); drape(legs[2], sit, S, K); lap = sit; } p.lapK = lerp(p.lapK || 0, lap, .2);
  }
  /** 세운 허벅지 위로 앞자락을 덮고 무릎 너머는 늘어뜨린다 (그냥 흔들면 무릎이 자락을 가르고 나온다) */
  function drape(l, w, S, K) {
    const up = tl.set(0, 1, 0).addScaledVector(l.D, -l.D.y).normalize().clone(), dh = V().set(l.D.x, 0, l.D.z).normalize(), out = V().crossVectors(up, l.D).normalize(); if (out.dot(tmp.set(l.sx, 0, 0).applyQuaternion(Q3)) < 0) out.negate(); const mid = [];
    C.forEach((c, i) => {
      const a = Math.atan2(c.n.x * l.sx, c.n.z) * 57.3; if (Math.abs(a) < 15) { mid.push(i); return; } if (a < 15 || a > 158) return; const t0 = Math.max(.02 * S, tmp.copy(c.x[0]).sub(l.A).dot(l.D)), top = a < 76, lat = top ? lerp(-.78, .78, clamp((a - 20) / 55, 0, 1)) : 1, f = top ? 1 : clamp(1.45 - a / 100, 0, 1) / .55; let s = 0;
      for (let j = 1; j < K; j++) {
        s += c.L[j - 1] * S; const x = c.x[j], al = t0 + s * (top ? 1 : .80), R = (lerp(.108, .098, clamp(al / l.len, 0, 1)) + .016) * S; if (al <= l.len || !top) tmp.copy(l.A).addScaledVector(l.D, Math.min(al, l.len)).addScaledVector(up, R * Math.sqrt(Math.max(0, 1 - lat * lat))).addScaledVector(out, lat * R);
        else { const e = al - l.len, ro = .112 * S, h = Math.min(1.571, e / ro); tmp.copy(l.B).addScaledVector(dh, ro * Math.sin(h)).addScaledVector(out, lat * R); tmp.y += ro * Math.cos(h) - Math.max(0, e - ro * 1.571); }
        if (!top) tmp.y -= s * .55; x.lerp(tmp, w * Math.min(1, f)); c.o[j].copy(x);
      }
    });
    for (const i of mid) for (let j = 1; j < K; j++) { const c = C[i], a = C[(i + 1) % n].x[j], b = C[(i + n - 1) % n].x[j]; tmp.copy(a).lerp(b, .5); tmp.y -= .012 * j * S; c.x[j].lerp(tmp, w * .9); c.o[j].copy(c.x[j]); }
  }
}
const restQ = (H, i) => { const r = H.bones[i].R; return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1)); };

// ───────── 머리채: 가닥 그림(R 밝기 · G 가닥 옆 기울기 · B 윤기 자리 · A 끝) + 가닥 방향으로 길게 늘어지는 윤기(Kajiya-Kay)
let hairM = null;
function hairMat() {
  if (hairM) return hairM; const m = hairM = new THREE.MeshStandardMaterial({ map: hairTexture(), vertexColors: true, roughness: .92, metalness: 0, alphaTest: .36, side: THREE.DoubleSide, envMapIntensity: .5 }); m.alphaToCoverage = true;
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvec3 hairT = vec3(0., 1., 0.); vec4 hairX = vec4(.7, .5, .5, 1.);')
      .replace('#include <map_fragment>', 'hairX = texture2D(map, vMapUv); diffuseColor.a *= hairX.a; diffuseColor.rgb *= .16 + 1.25 * hairX.r;')
      // 가닥 끝을 여러 점 표본으로 부드럽게 (alpha to coverage)
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = clamp((diffuseColor.a - alphaTest) / max(fwidth(diffuseColor.a), 1e-3) + .5, 0., 1.) * smoothstep(-.03, .15, 1. - vMapUv.y + (hairX.b - .5) * .12); if (diffuseColor.a < .04) discard;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor = vec4(outgoingLight, diffuseColor.a > .98 ? 1.0 + 1.0 / gl_FragCoord.w : diffuseColor.a);')
      .replace('#include <normal_fragment_maps>', `normal *= faceDirection;      // 머리채는 어느 면에서 보든 머리 바깥쪽 법선을 쓴다 (면의 앞뒤로 뒤집지 않는다)
      { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv); vec3 a = cross(q1, normal), b = cross(normal, q0); vec3 tu = a * s0.x + b * s1.x, tv = a * s0.y + b * s1.y; float k = inversesqrt(max(max(dot(tu, tu), dot(tv, tv)), 1e-20)); hairT = normalize(tv * k + 1e-5); vec3 sd = normalize(tu * k + 1e-5); normal = normalize(normal + sd * (hairX.g - .5) * 1.1); }`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          vec3 L = directLight.direction; float d = dot(geometryNormal, L), w = clamp((d + .30) / 1.30, 0., 1.);
          reflectedLight.directDiffuse += w * directLight.color * BRDF_Lambert(material.diffuseColor);
          vec3 H = normalize(L + geometryViewDir), T1 = normalize(hairT + geometryNormal * (-.10 + .26 * hairX.b)), T2 = normalize(hairT + geometryNormal * (.12 + .30 * hairX.b)); float a = dot(T1, H), b = dot(T2, H), nl = clamp(d * .8 + .2, 0., 1.);
          reflectedLight.directSpecular += directLight.color * nl * hairX.r * (vec3(.045) * pow(sqrt(max(0., 1. - a * a)), 70.) + (material.diffuseColor * .42 + .004) * pow(sqrt(max(0., 1. - b * b)), 14.));
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Hair`);
  };
  m.customProgramCacheKey = () => 'folkhair4'; return m;
}
export function hairTexture() { return hairTex; }
let lockP = null;
/** 머리털 결 그림 (모두가 나눠 쓴다) */
function loadLock() { return lockP ||= tex(new URL('lock.webp', BASE), false, 0).then((t) => { t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; }); }
function loadHair() {
  return hairP ||= fetch(at(new URL('hair.webp', BASE))).then(r => r.blob()).then(b => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(im => {
    const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; hairTex = t; return t;
  });
}
export function tickPeople(dt) { shared.uTime.value += dt; }
