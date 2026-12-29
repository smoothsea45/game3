// 의식주 — 그리는 곳들이 같이 쓰는 것: 불빛 번짐·깨진 화소 막기·색보정·삼면 투영 질감·불꽃
// 장면 전체(scene.js)와 채광 시험판(lodeface.js)이 함께 쓴다. 불러오는 순간 three의 셰이더 조각도 고친다 (재질을 만들기 전에 불러온다)
import * as THREE from 'three';
import { LuminosityHighPassShader } from 'three/addons/shaders/LuminosityHighPassShader.js';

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
export const GLOW = glowTexture();
export function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  return s;
}

// 깨진 값(NaN·Inf) 막기. 한 화소만 깨져도 번짐(bloom)이 화면을 네모나게 까맣게 덮는다. 휴대폰 그래픽 칩은 isnan을 지워 버리기도 해서 비트로 가린다
export const SOUND = 'bool okv(vec3 c) { uvec3 b = floatBitsToUint(c) & uvec3(0x7f800000u); return b.x != 0x7f800000u && b.y != 0x7f800000u && b.z != 0x7f800000u && dot(c, c) < 1e9; }';
LuminosityHighPassShader.fragmentShader = LuminosityHighPassShader.fragmentShader.replace('void main() {', SOUND + '\nvoid main() {').replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = okv(texel.rgb) ? min(vec3(64.0), max(vec3(0.0), texel.rgb)) : vec3(0.0); texel.a = 1.0;');

// 색보정: 살짝 채도 낮추기, 어두운 곳은 푸르게·밝은 곳은 따뜻하게, 비네트, 필름 입자
export const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.5 }, sat: { value: 0.9 }, gam: { value: 1.04 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float sat; uniform float gam; varying vec2 vUv;
    float rand(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
    ${SOUND}
    vec4 near(vec2 o){ vec3 q = texture2D(tDiffuse, vUv + o).rgb; return okv(q) ? vec4(q, 1.0) : vec4(0.0); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 px = vec2(dFdx(vUv.x), dFdy(vUv.y)) * 2.0;
      if (!okv(c)) { vec4 q = near(vec2(px.x, 0.0)) + near(vec2(-px.x, 0.0)) + near(vec2(0.0, px.y)) + near(vec2(0.0, -px.y)); c = q.rgb / max(q.a, 1.0); }      // 깨진 화소는 옆 화소로 메운다
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat);
      float sh = 1.0 - smoothstep(0.0, 0.3, l);
      c *= mix(vec3(1.0), vec3(0.9, 0.98, 1.1), sh * 0.5);
      c *= mix(vec3(1.0), vec3(1.06, 1.0, 0.9), smoothstep(0.4, 1.2, l));
      c = pow(max(c, 0.0), vec3(gam)) * 1.05;   // gam < 1: 그늘을 들어 올린다
      float d = distance(vUv, vec2(0.5));
      c *= mix(1.0, (1.0 - smoothstep(0.25, 0.85, d)), vignette);
      c += (rand(vUv * 731.0) - 0.5) * (0.0009 + 0.016 * min(l, 0.5));   // 어두운 곳이 지글거리지 않게 밝기에 견준다
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// 불꽃은 점이 아니라 한 뼘 덩어리다: 코앞의 돌·옷이 하얗게 타지 않게 가까운 세기를 눅인다 (모든 점 조명)
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('1.0 / max( pow( lightDistance, decayExponent ), 0.01 )', '1.0 / ( pow( lightDistance, decayExponent ) + 0.15 )');

// 불 바로 곁 쇠붙이에서 한 화소가 터무니없이 밝아지면 번짐이 네모난 흰 덩이로 부풀린다: 물체 빛의 위를 자른다
// 알파 칸에는 카메라까지 거리(+1)를 적어 둔다 → 대화 때 배경 흐림(FocusShader)이 깊이 그림 없이 읽는다
THREE.ShaderChunk.opaque_fragment = `{ uvec3 nb = floatBitsToUint(outgoingLight) & uvec3(0x7f800000u); if (nb.x == 0x7f800000u || nb.y == 0x7f800000u || nb.z == 0x7f800000u) outgoingLight = diffuseColor.rgb * 0.3; }
outgoingLight = min(vec3(5.0), max(vec3(0.0), outgoingLight));
` + THREE.ShaderChunk.opaque_fragment + '\n#ifdef OPAQUE\n gl_FragColor.a = 1.0 + 1.0 / gl_FragCoord.w;\n#endif';

// 삼면 투영: 월드 좌표로 질감을 입혀 이음매·늘어짐이 없다 (바위·목재·흙)
// 면이 빛을 등졌으면 법선 그림의 돌기만 밝아지지 않는다
const TP_LIGHT = `vec3 tpGN;
  #include <lights_physical_pars_fragment>
  void RE_Direct_Rock(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    IncidentLight L = directLight; L.color *= smoothstep(-0.12, 0.22, dot(tpGN, directLight.direction));
    RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Rock`;
export function triplanar(mat, set, scale, normalScale = 1, ao = 0.8) {
  mat.userData.tp = { tpMap: { value: set.diff }, tpNor: { value: set.nor }, tpArm: { value: set.arm }, tpScale: { value: scale }, tpNS: { value: normalScale }, tpAo: { value: ao }, tpAvg: { value: new THREE.Vector3(...(mat.userData.avg || [1, 1, 1])) }, tpSat: { value: mat.userData.sat ?? 1 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.tp);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpPos; varying vec3 vTpN;\n#ifdef MOSS_V\nattribute float moss; varying float vMoss;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 tpW = vec4(transformed, 1.0); vec3 tpN0 = objectNormal;
        #ifdef USE_INSTANCING
          tpW = instanceMatrix * tpW; tpN0 = mat3(instanceMatrix) * tpN0;
        #endif
        tpW = modelMatrix * tpW; vTpPos = tpW.xyz; vTpN = normalize(mat3(modelMatrix) * tpN0);
        #ifdef MOSS_V
          vMoss = moss;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTpPos; varying vec3 vTpN;
        #ifdef MOSS_V
          varying float vMoss;
        #endif
        uniform sampler2D tpMap; uniform sampler2D tpNor; uniform sampler2D tpArm; uniform float tpScale; uniform float tpNS; uniform float tpAo; uniform float tpSat; uniform vec3 tpAvg;`)
      .replace('#include <map_fragment>', `
        vec3 tpB = pow(abs(normalize(vTpN)), vec3(4.0)); tpB /= dot(tpB, vec3(1.0));
        vec2 tpUX = vTpPos.zy * tpScale, tpUY = vTpPos.xz * tpScale, tpUZ = vTpPos.xy * tpScale;
        vec4 tpD = texture2D(tpMap, tpUX) * tpB.x + texture2D(tpMap, tpUY) * tpB.y + texture2D(tpMap, tpUZ) * tpB.z; diffuseColor *= vec4(mix(vec3(dot(tpD.rgb, vec3(0.2126, 0.7152, 0.0722))) * tpAvg, tpD.rgb, tpSat), tpD.a);
        vec4 tpA = texture2D(tpArm, tpUX) * tpB.x + texture2D(tpArm, tpUY) * tpB.y + texture2D(tpArm, tpUZ) * tpB.z;
        diffuseColor.rgb *= mix(1.0, tpA.r, tpAo);
        #ifdef TP_MOSS
          { vec3 tq = vTpPos; float tw = sin(tq.x * 1.9 + sin(tq.z * 1.3) * 1.7) * sin(tq.z * 2.3 + tq.y * 1.1) * 0.10, ty = normalize(vTpN).y, tMs = MOSS_AT, tk = smoothstep(0.56, 0.70, ty + tw + (tpA.b - 0.5) * 0.34 + tMs), tl = dot(tpD.rgb, vec3(0.45, 0.45, 0.45)) + 0.42;
            diffuseColor.rgb *= mix(vec3(0.80, 0.84, 0.94), vec3(1.10, 1.06, 0.98), smoothstep(-0.35, 0.55, ty)) * mix(0.80, 1.0, smoothstep(0.0, 1.3, tq.y));      // 위는 햇빛에 바래고 밑은 서늘하다
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.150, 0.265, 0.045), vec3(0.300, 0.410, 0.075), clamp(tl - 0.35 + tw * 2.0, 0.0, 1.0)) * tl, tk); }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * tpA.g;')
      .replace('#include <normal_fragment_maps>', `
        vec3 tpNW = normalize(vTpN);
        vec3 nX = texture2D(tpNor, tpUX).xyz * 2.0 - 1.0; nX.xy *= tpNS;
        vec3 nY = texture2D(tpNor, tpUY).xyz * 2.0 - 1.0; nY.xy *= tpNS;
        vec3 nZ = texture2D(tpNor, tpUZ).xyz * 2.0 - 1.0; nZ.xy *= tpNS;
        nX = vec3(nX.xy + tpNW.zy, abs(nX.z) * tpNW.x);
        nY = vec3(nY.xy + tpNW.xz, abs(nY.z) * tpNW.y);
        nZ = vec3(nZ.xy + tpNW.xy, abs(nZ.z) * tpNW.z);
        vec3 tpWN = normalize(nX.zyx * tpB.x + nY.xzy * tpB.y + nZ.xyz * tpB.z);
        #ifdef USE_COLOR_ALPHA
          // 떠낸 돌 면: 한 뼘 띠마다 비스듬한 곡괭이 자국이 나란하다 (정점 빛깔 a = 세기)
          if (vColor.a > 0.02) {
            vec3 tpAN = abs(tpNW), tpT = tpAN.x > 0.6 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); vec2 tq = tpAN.x > 0.6 ? vTpPos.zy : tpAN.z > 0.6 ? vTpPos.xy : vTpPos.xz;
            float tb = tq.y / 0.23 + sin(tq.x * 1.7) * 0.16, ti = floor(tb), tf = tb - ti, th = fract(sin(ti * 12.9898 + 4.1) * 43758.5453), sg = mod(ti, 2.0) * 2.0 - 1.0;
            float tph = (tq.x + sg * tq.y * (0.55 + th * 0.35)) * (84.0 + th * 34.0) + sin(tq.x * 7.0 + th * 9.0) * 1.3, tw = fwidth(tph), ta = vColor.a * (1.0 - smoothstep(0.9, 2.8, tw)) * smoothstep(0.0, 0.10, tf) * (1.0 - smoothstep(0.90, 1.0, tf)) * (0.45 + 0.55 * tpA.r);
            tpWN = normalize(tpWN + tpT * cos(tph) * 0.62 * ta); diffuseColor.rgb *= 1.0 - 0.34 * ta * (0.5 - 0.5 * sin(tph));
          }
        #endif
        normal = normalize((viewMatrix * vec4(tpWN, 0.0)).xyz); tpGN = normalize((viewMatrix * vec4(tpNW, 0.0)).xyz);`)
      .replace('#include <lights_physical_pars_fragment>', TP_LIGHT);
  };
  mat.customProgramCacheKey = () => 'tp';
  return mat;
}

/** 불꽃: 카메라를 보는 얇은 판에 치솟는 불길. nearU = 코앞의 것을 걷는 정도 (scene.js) */
export function makeFlame(nearU = { value: 0 }) {
  const geo = new THREE.PlaneGeometry(1, 1.5); geo.translate(0, 0.70, 0); geo.userData.keep = true;
  const uT = { value: 0 }, mat = new THREE.ShaderMaterial({ forceSinglePass: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT, uNear: nearU },
    vertexShader: 'varying vec2 vU; varying float vP; varying float vK; uniform float uNear; void main() { vU = uv; vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 d = cameraPosition.xz - c.xz; d /= max(length(d), 1e-3); float s = length(modelMatrix[1].xyz); vP = fract(c.x * 3.17 + c.z * 7.31) * 40.0; vec3 w = c.xyz + vec3(d.y, 0.0, -d.x) * position.x * s + vec3(0.0, position.y * s, 0.0) + vec3(d.x, 0.0, d.y) * 0.05 * s; vK = mix(1.0, smoothstep(0.55, 1.15, distance(cameraPosition, c.xyz)), uNear); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `varying vec2 vU; varying float vP; varying float vK; uniform float uT;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float t = uT * 1.55 + vP, y = vU.y; vec2 p = vec2(vU.x - 0.5, y);
        p.x += (n(vec2(y * 2.4 - t * 1.6, vP)) - 0.5) * 0.42 * y + (n(vec2(y * 6.0 - t * 2.9, vP + 5.0)) - 0.5) * 0.16 * y;
        float a = n(vec2(p.x * 5.0 + vP, y * 3.4 - t * 2.1)) * 0.62 + n(vec2(p.x * 11.0, y * 7.0 - t * 3.6)) * 0.38;
        float w = 0.40 * pow(max(0.0, 1.0 - y), 0.62) * smoothstep(-0.06, 0.16, y), f = 1.0 - abs(p.x) / max(w, 0.002);
        f = f * 0.95 + (a - 0.52) * 1.75 * (0.30 + y * 0.95) - y * 0.12; float k = smoothstep(0.02, 0.40, f) * smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.34, 0.46, abs(vU.x - 0.5)));
        vec3 c = mix(vec3(0.95, 0.14, 0.015), vec3(1.0, 0.46, 0.07), smoothstep(0.08, 0.55, f)); c = mix(c, vec3(1.0, 0.82, 0.42), smoothstep(0.50, 1.05, f) * (1.0 - y * 0.75));
        gl_FragColor = vec4(c * 2.3, k * 0.92 * vK);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  return { geo, mat, uT };
}
