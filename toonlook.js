// toonlook.js — 만화풍(젤다·원신 결) 사람 재질 (그리기만): 두 단으로 갈리는 빛, 가장자리 빛, 덩어리 머리의 띠 윤기, 그려 넣는 눈
// 장면의 해·횃불·하늘빛·안개·그림자를 그대로 받도록 MeshStandardMaterial 위에 얹는다. 모형은 tools/people/toonkit.py가 만든다
import * as THREE from 'three';

/** 해가 있는 쪽(장면 좌표)과 빛의 몫(x 햇빛, y 그늘에 남는 햇빛, z 하늘빛, w 불빛). scene.js가 곳에 맞춰 적는다 */
export const toonLight = { sun: new THREE.Vector3(0, 1, 0), k: new THREE.Vector4(0.173, 0.053, 0.33, 0.30) };
const uSunW = { value: toonLight.sun }, uTL = { value: toonLight.k }, up = `normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)`;
const chunk = THREE.ShaderChunk;
/** 칠한 빛깔이 그대로 보이는 화면 밝기 곡선: .78까지는 손대지 않고 그 위만 눌러 담는다 (필름 곡선은 살빛을 허옇게 띄운다) */
export const PAINT_TONE = `vec3 paintTone(vec3 c) { float p = max(c.r, max(c.g, c.b)), q = p < .78 ? p : 1. - .0484 / (p - .56); c *= q / max(p, 1e-5); return mix(c, vec3(q), 1. - 1. / (.14 * max(0., p - q) + 1.)); }`;

/** 후처리 맨 끝(OutputPass)의 필름 곡선에 칠한 빛깔 곡선을 섞는다. 돌려주는 uniform: 1 = 칠한 그대로, 0 = 필름 */
export function paintOutput(pass, v = 1) {
  const u = pass.material.uniforms.uPaint = { value: v }, m = pass.material;
  m.fragmentShader = m.fragmentShader.replace('varying vec2 vUv;', `varying vec2 vUv; uniform float uPaint;\n    ${PAINT_TONE}`).replace('ACESFilmicToneMapping( gl_FragColor.rgb )', 'mix(ACESFilmicToneMapping(gl_FragColor.rgb), paintTone(gl_FragColor.rgb * toneMappingExposure), uPaint)');
  return u;
}
/** 모든 만화풍 재질이 같이 쓰는 빛 계산. s = 밝은 쪽 1, 그늘 0 (경계가 또렷하다) */
const CORE = `
  uniform vec3 uRim, uRimD; uniform vec4 uTL; vec3 tGN = vec3(0., 0., 1.); float tK = .3, tLim = 0., tAO = 0., tSoft = .07, tSkin = 0., tMetal = 0., tHide = 0., tRim = 1., tBand = 0., tFlat = 0., tMap = 1., tOpen = 1., tLit = 1.; vec3 tShade = vec3(1.), tFire = vec3(0.);`;
const DIRECT = `
  void RE_Direct_Toon(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    vec3 L = directLight.direction, C = directLight.color * tK, dif = material.diffuseColor; if (tLim > .5) C /= 1. + max(C.r, max(C.g, C.b)) * .55;      /* 손에 든 횃불·곁의 모닥불에 하얗게 타지 않게 */ /* 천은 그늘 경계를 큰 모양이 정한다: 법선 그림의 잔주름 몫을 tMap만큼만 (얼룩 같은 그늘 점이 흩어지지 않게) */ float d = dot(normalize(mix(tGN, geometryNormal, tMap)), L) + tAO, s = mix(smoothstep(-.02, tSoft, d) * smoothstep(-.22, .02, dot(tGN, L)), 1., tFlat) * (tLim > .5 ? .5 + .5 * tLit : tLit)      /* 등진 면에서 법선 그림의 돌기만 밝아지지 않게 */, nv = clamp(dot(geometryNormal, geometryViewDir), 0., 1.);
    vec3 A = C * dif * (s + s * (1. - s) * 2.2 * tSkin * vec3(.34, .04, 0.));                                                            // 살은 그늘 경계가 붉다
    A += C * tRim * tOpen * smoothstep(.62, .76, 1. - nv) * smoothstep(-.20, .40, d) * (dif * .60 + .035); if (tLim > .5) tFire += A; else reflectedLight.directDiffuse += A;                                  // 가장자리에 걸린 빛
    float h = clamp(dot(geometryNormal, normalize(L + geometryViewDir)), 0., 1.);
    reflectedLight.directSpecular += C * s * (tMetal * (smoothstep(.90, .93, h) * 1.6 + smoothstep(.62, .70, h) * .45) * (dif + .10) + tHide * smoothstep(.78, .96, h) * (dif * .45 + .02) + tBand * (dif * .60 + .012));
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Toon`;
// 둘레빛은 납작하게: 위에서 고르게 내려오는 하늘빛 + 그늘에도 남는 햇빛 조금 (그늘이 까맣게 죽지 않게). 반사 그림은 쓰지 않는다
const BEGIN = chunk.lights_fragment_begin.replace('IncidentLight directLight;', 'IncidentLight directLight; tK = uTL.w; tLim = 1.;').replace('DirectionalLight directionalLight;', 'DirectionalLight directionalLight; tK = uTL.x; tLim = 0.;')
  .replace('#if defined( RE_IndirectDiffuse )', `geometryNormal = normalize(geometryNormal * .38 + ${up} * .55 + geometryViewDir * .30);
  #if defined( RE_IndirectDiffuse )`);
// 뒤집힌 면은 감긴 차례가 아니라 법선으로 가린다 (다리에 밀려 접힌 자락이 거꾸로 밝아지지 않게)
const FACING = chunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', 'dot(normalize(vNormal), normalize(vViewPosition)) < (gl_FrontFacing ? -0.60 : -0.15) ? - 1.0 : 1.0');
const AMBIENT = `vec3 tAmb = irradiance * uTL.z;
  #if NUM_DIR_LIGHTS > 0
    tAmb += directionalLights[0].color * uTL.y;
  #endif
  reflectedLight.indirectDiffuse = material.diffuseColor * tShade * tAmb;
  reflectedLight.directDiffuse += tFire * 1.15 / (1. + max(tFire.r, max(tFire.g, tFire.b)));      // 횃불 여럿이 겹쳐도 살빛이 하얗게 타지 않게: 모아서 한 번 더 눌러 담는다`;
const RIM = `{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); outgoingLight += uRim * tOpen * smoothstep(.58, .80, 1. - nv) * smoothstep(-.15, .55, dot(normal, uRimD)) * (.10 + .9 * diffuseColor.rgb) * (1. - tFlat); }
  #include <opaque_fragment>`;
/** 제 몸이 드리우는 얼룩 그림자를 피해 해 쪽으로 lift만큼 옮긴 자리에서 그림자를 잰다 (지붕·나무 그림자는 그대로 받는다) */
const LIFT = chunk.shadowmap_vertex.replace('shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );', 'shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias + uSunW * uLift, 0 );');

function dress(m, key, rim, lift, { vs = (s) => s, fs = (s) => s, uni = {} } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uRim: rim.uRim, uRimD: rim.uRimD, uSunW, uTL, uLift: { value: lift } }, uni);
    s.vertexShader = vs(s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunW; uniform float uLift;').replace('#include <shadowmap_vertex>', LIFT));
    s.fragmentShader = fs(s.fragmentShader.replace('#include <common>', `#include <common>\n${CORE}`).replace('#include <normal_fragment_begin>', FACING).replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\ntGN = normalize(vNormal) * faceDirection; material.specularColor = vec3(0.); material.specularF90 = 0.; material.roughness = 1.;').replace('#include <lights_fragment_begin>', BEGIN).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', AMBIENT).replace('#include <opaque_fragment>', RIM));
  };
  m.customProgramCacheKey = () => key; return m;
}

/** 몸·옷·얼굴. 갈래 그림(B): 피부 0 · 가죽 .33 · 천 .66 · 쇠 1. legs = 자락을 다리 밖으로 미는 셰이더 조각 */
export function toonBody(c, n, m, rim, { lift = .035, legs = null, legU = null, dye = null } = {}) {
  const mat = new THREE.MeshStandardMaterial({ map: c, normalMap: n, roughnessMap: m, aoMap: m, metalness: 0, roughness: 1, side: THREE.DoubleSide }); if (legU) mat.userData.leg = legU;
  // dye: 지어 입은 옷. 정점의 dye = 물들일 천, uDye = 옷감 빛깔(rgb)과 얼룩(w)
  return dress(mat, (legs ? 'toonbody' : 'toonface') + (dye ? 'dye' : ''), rim, lift, {
    uni: { ...(legU ? { uLeg: legU } : {}), ...(dye ? { uDye: dye } : {}) }, vs: (s) => { const q = legs ? legs(s) : s.replace('#include <common>', '#include <common>\nattribute float nk; varying float vNk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNk = nk;'); return dye ? q.replace('#include <common>', '#include <common>\nattribute float dye; varying vec4 vDye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDye = vec4(position, dye);') : q; },
    fs: (s) => (legs ? (q) => q : (q) => q.replace('#include <common>', '#include <common>\nvarying float vNk;').replace('tOpen = smoothstep(.40, .92, k.r);', 'tOpen = 1. - .94 * vNk;'))((dye ? s.replace('#include <common>', '#include <common>\nuniform vec4 uDye; varying vec4 vDye;').replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 q = vDye.xyz; float b = sin(q.x * 21. + 2. * sin(q.y * 13.)) * sin(q.y * 17. + 2. * sin(q.z * 19. + q.x * 7.)); diffuseColor.rgb *= pow(max(uDye.rgb, vec3(.0002)), vec3(clamp(vDye.w, 0., 1.))) * (1. + uDye.w * .55 * b * clamp(vDye.w, 0., 1.)); }`) : s).replace('#include <roughnessmap_fragment>', `float roughnessFactor = 1.; { vec4 k = texture2D(roughnessMap, vRoughnessMapUv); tSkin = 1. - smoothstep(.10, .24, k.b); tMetal = smoothstep(.84, .95, k.b); tHide = smoothstep(.22, .30, k.b) * (1. - smoothstep(.38, .48, k.b)); tAO = (k.r - 1.) * .95 * (1. - tSkin * .6); tOpen = smoothstep(.40, .92, k.r);      /* 턱 밑·옷 속처럼 가려진 데에는 테두리 빛이 들지 않는다 */ tSoft = mix(.06, .11, tSkin); tRim = mix(1., .45, tSkin); tMap = mix(1., .55, smoothstep(.24, .60, k.b) * (1. - tMetal));
        tShade = mix(vec3(.95, .93, 1.05), vec3(1.16, .93, .88), tSkin); if (tMetal > .5) { float g = dot(normalize(vNormal), ${up}); diffuseColor.rgb *= mix(.55, 1.15, smoothstep(-.10, .10, g)) * mix(1., .72, smoothstep(.55, .62, g)); } }`)),
  });
}

/** 덩어리 머리: 둥근 머리통의 법선을 섞어 그늘이 크게 한 번 갈리고, 이마 위로 띠 모양 윤기가 지난다 */
export function toonHair(crown, rim) {
  return dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }), 'toonhair', rim, .10, {
    uni: { uCrown: { value: new THREE.Vector3(...crown) } },
    vs: (s) => s.replace('#include <common>', '#include <common>\nuniform vec3 uCrown; varying vec4 vHn; varying vec2 vHu;').replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
      { vec3 q = position - uCrown; float l = length(q); vHu = uv;
      #ifdef USE_SKINNING
        q = (skinMatrix * vec4(q, 0.)).xyz;
      #endif
      vHn = vec4(normalMatrix * q, 1. - smoothstep(.17, .25, l)); }`),
    fs: (s) => s.replace('#include <common>', '#include <common>\nvarying vec4 vHn; varying vec2 vHu;')
      .replace('#include <color_fragment>', `float eg = abs(vHu.x - .5) * 2.; diffuseColor.rgb = vColor * vColor * (1. - .24 * smoothstep(.62, 1., eg)) * (1. - .10 * smoothstep(.55, .90, .5 + .5 * sin(vHu.x * 25.) * sin(vHu.x * 11. + 3.))); if (!gl_FrontFacing) { diffuseColor.rgb *= .62; tAO = -2.; }`)
      .replace('#include <normal_fragment_maps>', `vec3 hS = vHn.xyz / max(length(vHn.xyz), 1e-5), hL = normal; normal = normalize(mix(normal, hS, .55 * vHn.w) + 1e-5); tRim = .9; tSoft = .06; tShade = vec3(.96, .88, 1.06);
        { float b = dot(normalize(mix(hS, hL, .25) + 1e-5), vec3(0., .6223, .7828)); tBand = (1. - smoothstep(.010, .028, abs(b - .93 + .06 * eg * eg) - .012 * (1. - eg))) * vHn.w; }`),
  });
}

/** 눈: 판 위에 흰자·홍채·눈동자·빛점을 그린다. 같은 그물에 든 속눈썹·눈썹은 정점 빛깔 그대로. G = 시선(mm) */
export function toonEye(iris, rim) {
  const G = { value: new THREE.Vector2() }, c3 = (a) => ({ value: new THREE.Vector3(...a) }), v2 = (a) => ({ value: new THREE.Vector2(...a) });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); m.userData.gaze = G;
  return dress(m, 'tooneye', rim, .30, {
    uni: { uG: G, uIR: v2(iris.r), uIC: v2(iris.c), uTop: c3(iris.top), uLow: c3(iris.low), uRing: c3(iris.ring) },
    vs: (s) => s.replace('#include <common>', '#include <common>\nvarying vec4 vEy; varying float vInk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEy = vec4((uv - .5) * 50., color.r * 25., position.x < 0. ? -1. : 1.); vInk = uv.x < .005 ? 1. : 0.;'),
    fs: (s) => s.replace('#include <common>', `#include <common>
      varying vec4 vEy; varying float vInk; uniform vec2 uG, uIR, uIC; uniform vec3 uTop, uLow, uRing;
      float eA(float d, float w) { return clamp(.5 - d / max(w, 1e-4), 0., 1.); }
      vec3 eyePaint() {
        vec2 q = vEy.xy - vec2(uG.x * vEy.w, uG.y) - uIC; float lid = smoothstep(.5, 6.5, vEy.z), r = length(q / uIR), v = q.y / uIR.y, w = fwidth(r) * 1.5 + .03;
        vec3 sc = mix(vec3(.50, .45, .52), vec3(.93, .92, .91), lid); sc = mix(sc, vec3(.80, .62, .58), .35 * smoothstep(12., 17., abs(vEy.x)));
        vec3 ic = mix(uLow, uTop, smoothstep(-.80, .45, v)); ic *= 1. + .10 * (.5 + .5 * sin(atan(q.y, q.x + 1e-4) * 22.)) * smoothstep(.45, .70, r); ic += uLow * .55 * (1. - smoothstep(-.85, -.25, v)) * (1. - smoothstep(.75, .95, r)); ic = mix(ic, uRing, smoothstep(.76, .95, r));
        float p = length(q / (uIR * vec2(.43, .47))); ic = mix(ic, uRing * .35, eA(p - 1., fwidth(p) * 1.5 + .12)); ic *= mix(.42, 1., lid);
        vec3 c = mix(sc, ic, eA(r - 1., w)); vec2 h = vec2(q.x * vEy.w, q.y);
        float a = length((h - vec2(-.34, .36) * uIR) / vec2(1., 1.15)) - .30 * uIR.x; c = mix(c, vec3(1.15), eA(a, fwidth(a) * 1.5 + .15));
        a = length(h - vec2(.36, -.42) * uIR) - .13 * uIR.x; return mix(c, mix(vec3(1.), uLow, .35), .85 * eA(a, fwidth(a) * 1.5 + .15)); }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vInk > .5 ? vColor * vColor : eyePaint(); tFlat = 1.; tRim = 0.; tShade = vec3(1.04, .97, .96);'),
  });
}

/** 얼굴(tools/people/heads.py): 살갗 그림의 알파는 앞머리·턱이 드리운 그늘. 빛은 코·볼 그물이 아니라 매끈한 달걀꼴 법선으로 갈라 얼룩 없이 한 번에 진다. face = [가운데 x, y, z, 크기], 정점의 fw = (달걀꼴 몫, 납작하게 칠할 몫 = 흰자·입속) */
export function toonFace(f, face, rim) {
  return dress(new THREE.MeshStandardMaterial({ map: f, roughness: 1, metalness: 0, side: THREE.DoubleSide }), 'toonvr', rim, .30, {
    uni: { uFace: { value: new THREE.Vector4(...face) } },
    vs: (s) => s.replace('#include <common>', '#include <common>\nattribute float nk; attribute vec3 fw; uniform vec4 uFace; varying vec3 vFw;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vFw = vec3(fw.rg, nk); { vec3 q = (position - uFace.xyz) / uFace.w / vec3(.0088, .0190, .0108); objectNormal = normalize(mix(objectNormal, q / max(length(q), 1e-5), fw.r) + vec3(0., 0., 1e-5)); }`),
    fs: (s) => s.replace('#include <common>', '#include <common>\nvarying vec3 vFw;').replace('#include <map_fragment>', '#include <map_fragment>\n      tLit = clamp((diffuseColor.a - .5) * 2., 0., 1.); diffuseColor.a = 1.; tFlat = clamp(vFw.y, 0., 1.); tSkin = 1. - tFlat; tOpen = 1. - .94 * clamp(vFw.z, 0., 1.); tSoft = .10; tRim = .45; tShade = mix(vec3(1.16, .93, .88), vec3(1.02, .97, 1.), tFlat);'),
  });
}
/** 눈동자·눈꺼풀 선·속눈썹·눈썹: 한 그림(e)에서 떼어 얼굴 위에 차례로 겹친다. 정점의 fw.r = 눈동자(시선 G(mm)만큼 옮긴다) */
export function toonIris(e, rim, G = { value: new THREE.Vector2() }, over = 0) {
  const m = new THREE.MeshStandardMaterial({ map: e, roughness: 1, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); m.userData.gaze = G;
  // over: 앞머리에 가려도 눈·눈썹이 옅게 비친다 (화면 쪽으로 6cm 당겨 한 번 더 그린다. 얼굴이 옆을 보면 거둔다)
  return dress(m, 'tooniris' + (over ? 'over' : ''), rim, .30, {
    uni: { uG: G }, vs: (s) => { const q = s.replace('#include <common>', '#include <common>\nattribute vec3 fw; uniform vec2 uG;' + (over ? ' varying float vOv;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy += uG * .001 * fw.r;'); return over ? q.replace('#include <project_vertex>', `#include <project_vertex>
      { vec3 f = vec3(0., 0., 1.);
      #ifdef USE_SKINNING
        f = (skinMatrix * vec4(f, 0.)).xyz;
      #endif
      f = normalMatrix * f; vOv = ${over.toFixed(2)} * smoothstep(.72, .92, dot(f, -mvPosition.xyz) / max(length(f) * length(mvPosition.xyz), 1e-5)) * (1. - clamp(fw.r, 0., 1.)); vec4 g = projectionMatrix * vec4(mvPosition.xyz * (1. - .038 / max(-mvPosition.z, .1)), 1.); gl_Position.z = g.z / max(g.w, 1e-4) * gl_Position.w; }`) : q; },
    fs: (s) => s.replace('#include <map_fragment>', `#include <map_fragment>\n      ${over ? 'diffuseColor.a *= vOv;' : ''} if (diffuseColor.a < .004) discard; tFlat = 1.; tRim = 0.; tShade = vec3(1.04, .97, .98);`).replace('#include <common>', '#include <common>' + (over ? '\nvarying float vOv;' : '')),
  });
}
/** 머리털 다발: 정점 빛깔(뿌리→끝) × 결 그림(lock.webp) + 머리통을 두르는 윤기 띠. 그늘은 머리통의 둥근 법선을 섞어 크게 한 번 갈린다 */
export function toonLock(map, crown, rim) {
  return dress(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }), 'toonlock', rim, .10, {
    uni: { uCrown: { value: new THREE.Vector3(...crown) } },
    vs: (s) => s.replace('#include <common>', '#include <common>\nuniform vec3 uCrown; varying vec4 vHn; varying vec2 vHu;').replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
      { vec3 q = position - uCrown; float l = length(q); vHu = uv;
      #ifdef USE_SKINNING
        q = (skinMatrix * vec4(q, 0.)).xyz;
      #endif
      vHn = vec4(normalMatrix * q, 1. - smoothstep(.17, .27, l)); }`),
    fs: (s) => s.replace('#include <common>', '#include <common>\nvarying vec4 vHn; varying vec2 vHu; float hSt = 0., hIt = 0.;')
      .replace('#include <map_fragment>', 'hSt = texture2D(map, vMapUv).g * 1.25;').replace('#include <color_fragment>', `diffuseColor.rgb = vColor * vColor * mix(.70, 1.12, smoothstep(.55, 1.05, hSt)); hIt = step(.955, vHu.x); if (!gl_FrontFacing) { diffuseColor.rgb *= mix(.62, .72, hIt); tAO = -2.; }      /* hIt = 머리털이 아닌 것(모자·안경·고리): 세로 자리가 갈래(천·가죽·쇠) */
        if (hIt > .5) { tMetal = step(.62, vHu.y); tHide = step(.32, vHu.y) * (1. - tMetal); if (tMetal > .5) { float g = dot(normalize(vNormal), ${up}); diffuseColor.rgb *= mix(.55, 1.15, smoothstep(-.10, .10, g)) * mix(1., .74, smoothstep(.55, .62, g)); } }`)
      .replace('#include <normal_fragment_maps>', `vec3 hS = vHn.xyz / max(length(vHn.xyz), 1e-5), hL = normal; float hw = clamp(vHn.w, 0., 1.) * (1. - hIt); normal = normalize(mix(normal, hS, .60 * hw) + 1e-5); tRim = .9; tSoft = .06; tShade = mix(vec3(.96, .88, 1.06), vec3(.97, .94, 1.04), hIt);
        { float b = dot(normalize(mix(hS, hL, .22) + 1e-5), vec3(0., .6223, .7828)), z = abs(b - .925) - .085 * (hSt - .93); tBand = (1. - smoothstep(.014, .024, z)) * hw * 1.25; }`),
  });
}
