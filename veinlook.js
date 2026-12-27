import { RUN } from './seam.mjs';

// 광맥 겉모습(셰이더 조각): 광산 덩이와 채굴 화면이 같은 빛깔·결로 그리게 한 곳에 둔다
// 광맥은 광석마다 구운 질감(assets/tex/ore_*, tools/ore_tex.py: 빛깔 + 법선·광물 자리)을 띠에 입힌다
export const VEIN_NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.1 + 3.3) * 0.2; }
  // 알갱이: 칸마다 한 점, 저마다 다른 쪽으로 기운 갸름한 얼룩 (네모난 잡음을 자르면 가까이서 톱니가 보인다)
  float grit(vec2 p) { vec2 i = floor(p), f = fract(p); float m = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); float h = h21(i + g + 3.7); vec2 d = g + vec2(h21(i + g), h21(i + g + 17.3)) - f; float a = h * 6.2832, c = cos(a), s = sin(a), R = 0.16 + 0.34 * fract(h * 7.13); d = vec2(c * d.x + s * d.y, (c * d.y - s * d.x) * 1.7); m = max(m, (1.0 - smoothstep(R * 0.55, R, length(d))) * step(0.42, fract(h * 3.7))); } return m; }
  float edgeDist(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h21(i + g), h21(i + g + 17.3));
      float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return d2 - d1; }
`;

// 광맥 띠의 겉모습: 막장 면(faceShader)과 굴 벽의 띠(bandShader)가 같이 쓴다
// 쓰기 앞서 정해 둘 것: fp 띠를 따라간 자리·옆 자리(m) · cy 가운데 · hw 반폭 · dd0 가운데까지 거리 · spread 실맥이 더 뻗는 너비 · texL 바탕 밝기 · vnK 띠가 남은 정도 · fresh 갓 깎인 정도 · rustK 녹물 세기 · grav 옆 자리의 아래쪽(+1/-1) · dripK·dripL 흘러내린 녹의 세기·길이
const VEIN_BAND = `
        // 광맥 띠: 가장자리는 들쭉날쭉하고 곁가지(실맥)가 벽으로 뻗는다
        vec2 oq = fp + (vec2(vn(fp * 5.0), vn(fp * 5.0 + 9.0)) - 0.5) * 0.03;
        vec2 ouv = vec2(oq.x, -oq.y) * 2.5;
        vec3 oreC = texture2D(uOre, ouv).rgb, oreN = texture2D(uOreN, ouv).rgb;
        float oreL = dot(oreC, vec3(0.3, 0.59, 0.11));
        float dd = dd0 + (fbm(fp * 11.0) - 0.5) * hw * 0.75 + (vn(fp * 60.0) - 0.5) * hw * 0.16 + (0.5 - texL) * hw * 0.25;
        float vm = smoothstep(-0.04, 0.10, (hw - dd) / hw);
        float rib = abs(fbm(fp * vec2(3.0, 4.5) + 11.0) - 0.5), reach = 1.0 - smoothstep(hw, hw * 2.6 + spread, dd);
        vm = max(vm, (1.0 - smoothstep(0.004, 0.010, rib)) * reach * 0.9) * vnK;
        float oxk = uMetal * (1.0 - uGlow);
        // 맥 둘레 모암: 어두운 접촉선과 열수에 물든 띠
        float halo = (1.0 - smoothstep(hw * 0.95, hw * 2.0, dd)) * (1.0 - vm) * vnK;
        diffuseColor.rgb *= 1.0 - 0.35 * halo * smoothstep(0.35, 0.7, fbm(fp * 14.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.17, 0.09) * (0.5 + texL), halo * oxk * (1.0 - fresh) * smoothstep(0.45, 0.7, fbm(fp * 6.0 + 4.0)) * 0.35);
        // 녹물: 맥에서 배어 나와 아래로 흘러내린 자국 (구리 = 푸른 녹, 철 = 붉은 녹, 금 = 누런 갈철). 옛 광부가 광맥을 찾던 표시
        float below = (fp.y - cy) * grav, dripN = vn(vec2(fp.x * 11.0, fp.y * 0.9 + 4.0)) * 0.7 + vn(vec2(fp.x * 27.0, fp.y * 1.7)) * 0.3;
        float drip = step(0.0, below) * (1.0 - smoothstep(0.04, (0.35 + 0.6 * vn(vec2(fp.x * 7.0, 2.0))) * dripL, below)) * smoothstep(0.44, 0.70, dripN) * dripK;
        float seep = (1.0 - smoothstep(hw * 0.7, hw * 2.8, dd)) * smoothstep(0.36, 0.58, fbm(fp * 6.5 + 4.0));
        float rk = max(drip * 0.95, seep) * (1.0 - vm) * (1.0 - fresh) * uRust.w * rustK;
        diffuseColor.rgb = mix(diffuseColor.rgb, uRust.rgb * (0.40 + 1.1 * texL), rk * 0.78);
        // 겉(풍화)은 먼지와 녹이 앉아 칙칙하고, 깨진 속살은 제 빛깔이 난다
        float dust = (1.0 - fresh) * (0.30 + 0.45 * smoothstep(0.35, 0.7, fbm(fp * 9.0 + 2.0)));
        vec3 vc = oreC * (0.95 + 0.6 * texL);
        vc = mix(vc, mix(uHost * 0.55, mix(vec3(0.27, 0.17, 0.10), uRust.rgb, uRust.w * 0.8), oxk * 0.7) * (0.5 + texL), dust * (uGlow > 1.5 ? 0.16 : uGlow > 0.5 ? 0.35 : 0.6));
        if (uGlow > 1.5) vc *= vec3(0.62, 1.04, 1.16);
        float sp = oreN.b * (1.0 - dust * 0.8), vH = 1.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vc, vm);
`;

const VEIN_ROUGH = `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.6 * uMetal, specM);
        roughnessFactor = mix(roughnessFactor, 0.58, vm * 0.7);
        roughnessFactor = mix(roughnessFactor, uGlow > 0.5 ? 0.16 : 0.32, specM);`;
const VEIN_GLOW = `#include <emissivemap_fragment>
        totalEmissiveRadiance += uSpeck * specM * min(uGlow, 1.0) * 0.10;
        if (uGlow > 1.5) totalEmissiveRadiance += vec3(0.05, 0.46, 0.62) * (vm * (0.09 + 0.08 * vn(fp * 7.0) + 0.55 * specM) * (1.0 - 0.60 * fresh) + halo * 0.07);`;

// ---- 광맥이 드러난 통바위 면 재질 (채굴 화면과 광산 벽 광맥이 같이 쓴다) ----
// 꼭짓점 속성: aFp(면 좌표 m) · aCut(깎인 정도) · aCrack(금) · aVein(광맥 남음)
const HOSTLOOK = { bed: 0, grain: 1, marble: 2, breccia: 3 };
let blank = null;
const blankTex = (THREE) => {
  if (!blank) { blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; }
  return blank;
};
export function faceUniforms(THREE) {
  return {
    uV1: { value: new THREE.Vector4() }, uV2: { value: new THREE.Vector4() }, uV3: { value: new THREE.Vector2() }, uRun: { value: new THREE.Vector4() },
    uBand: { value: new THREE.Color() }, uBand2: { value: new THREE.Color() }, uSpeck: { value: new THREE.Color() }, uMetal: { value: 1 }, uGlow: { value: 0 }, uRust: { value: new THREE.Vector4() },
    uHost: { value: new THREE.Color() }, uHostLook: { value: 0 }, uFW: { value: 2.8 }, uFH: { value: 2.1 }, uTint: { value: new THREE.Color(0xffffff) }, uHostMix: { value: 0.8 }, uHostEdge: { value: 1 },
    // 조각 막장(광석): 금은 sim의 조각 경계를 그린 그림에서 읽는다
    uCrackOn: { value: 0 }, uCrackTex: { value: blankTex(THREE) }, uOre: { value: blankTex(THREE) }, uOreN: { value: blankTex(THREE) },
  };
}
const setOre = (u, ore) => {
  if (u.uBand) { u.uBand.value.set(ore.band); u.uBand2.value.set(ore.band2); }
  u.uSpeck.value.set(ore.speck); if (ore.rust) { const c = u.uSpeck.value.clone().set(ore.rust[0]); u.uRust.value.set(c.r, c.g, c.b, ore.rust[1]); } else u.uRust.value.set(0.27, 0.17, 0.10, 0);
  u.uMetal.value = ore.metal ? 1 : 0; u.uGlow.value = ore.lum ? 2 : ore.glow ? 1 : 0;      // 2 = 스스로 빛나는 루멘석
};
export function setFace(u, face, ore, hosts, fw, tex, run = null) {      // run = [왼쪽 띠 높이, 반폭, 오른쪽 높이, 반폭] (면 m, 반폭 0 = 이어지지 않음)
  if (tex) { u.uOre.value = tex.map; u.uOreN.value = tex.nor; }
  const v = face.vein, h = hosts[face.host] || hosts.granite;
  u.uV1.value.set(v.y0, v.slope, v.amp, v.freq);
  u.uV2.value.set(v.ph, v.hw, v.wa, v.wf);
  u.uV3.value.set(v.wp, 0); u.uRun.value.set(...(run || [0, 0, 0, 0]));
  setOre(u, ore);
  u.uHost.value.set(h.color); u.uHostLook.value = HOSTLOOK[h.look] ?? 1;
  u.uFW.value = fw;
}
// 삼면 투영 바위 재질(onBeforeCompile 있음)에 광맥·모암·무른 광물·금·깎인 자리를 덧그린다
export function faceShader(m, u, key = 'tpface') {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFp; attribute float aCut; attribute float aCrack; attribute float aVein; varying vec2 vFp; varying float vCut; varying float vCrack; varying float vVein; varying vec3 vTx; varying vec3 vTy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = aFp; vCut = aCut; vCrack = aCrack; vVein = aVein; vTx = normalMatrix * vec3(1.0, 0.0, 0.0); vTy = normalMatrix * vec3(0.0, 1.0, 0.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uV1; uniform vec4 uV2; uniform vec2 uV3; uniform vec4 uRun; uniform vec3 uBand; uniform vec3 uBand2; uniform vec3 uSpeck; uniform float uMetal; uniform float uGlow; uniform vec4 uRust;
        uniform vec3 uHost; uniform float uHostLook; uniform float uFW; uniform float uFH; uniform vec3 uTint; uniform float uHostMix; uniform float uHostEdge; uniform float uCrackOn; uniform sampler2D uCrackTex; uniform sampler2D uOre; uniform sampler2D uOreN;
        varying vec2 vFp; varying float vCut; varying float vCrack; varying float vVein; varying vec3 vTx; varying vec3 vTy;
        ` + VEIN_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 fp = vFp;
        // 꼭짓점 색 = 그늘(판 깊이·틈·가장자리). 빛깔을 다 그린 뒤 곱한다
        float ao = 1.0;
        #ifdef USE_COLOR
          ao = max(0.05, vColor.r);
        #endif
        float texL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / ao;
        // 가까이서 보이는 잔결
        vec2 dtu = vec2(vTpPos.x + vTpPos.z * 0.7, vTpPos.y) * tpScale * 4.3 + 0.37;
        float dtl = fbm(dtu * vec2(7.0, 4.0) + (vn(dtu * 2.0) - 0.5) * 2.0);      // 그림을 잘게 되풀이하면 칸무늬가 진짜 금처럼 보여, 붓결 같은 얼룩으로 채운다
        float dtk = 0.86 + 0.28 * smoothstep(0.30, 0.70, dtl);
        diffuseColor.rgb *= dtk; texL = mix(texL, texL * dtk, 0.7);
        // 모암 빛깔과 결: 석회암 = 켜(층리), 화강암 = 장석·흑운모 알갱이, 대리암 = 희끄무레한 결
        vec3 hc = uHost * (0.5 + 1.0 * texL); float mica = 0.0;
        if (uHostLook < 0.5) {
          float bed = vn(vec2(fp.x * 1.3, fp.y * 10.0) + 3.0);
          hc *= 0.86 + 0.24 * bed;
          hc *= 1.0 - 0.10 * smoothstep(0.90, 0.985, fract(fp.y * 2.6 + (fbm(fp * 1.7) - 0.5) * 0.5));
        } else if (uHostLook < 1.5) {
          hc = mix(hc, vec3(0.55, 0.47, 0.44) * (0.6 + 0.6 * texL), smoothstep(0.6, 0.75, vn(fp * 90.0)) * 0.35);
          mica = grit(fp * 78.0 + 7.0); hc = mix(hc, vec3(0.13, 0.12, 0.13), mica * 0.50);
        } else if (uHostLook > 2.5) {
          // 킴벌라이트: 푸른 회색 바탕에 모난 돌 조각(각력)과 감람석 초록 점
          vec2 bq = fp * 7.0 + (fbm(fp * 2.0) - 0.5) * 1.5;
          hc *= 0.72 + 0.45 * vn(floor(bq)) * (1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.06, edgeDist(bq))));
          hc = mix(hc, vec3(0.32, 0.4, 0.22) * (0.6 + 0.6 * texL), smoothstep(0.82, 0.9, vn(fp * 70.0 + 3.0)) * 0.6);
        } else {
          float mv = abs(sin(fp.x * 2.2 + fp.y * 3.4 + fbm(fp * 1.6) * 3.4));
          hc *= 1.04 - 0.26 * (1.0 - smoothstep(0.0, 0.34, mv)) * smoothstep(0.35, 0.7, vn(fp * 2.3 + 11.0));   // 흐릿한 회색 결, 군데군데 끊긴다
        }
        // 면 밖 둘레(벽으로 이어지는 곳)는 모암 빛깔을 걷어 둘레 벽과 같은 바위가 되게
        vec2 eo = max(vec2(0.0), max(-fp, fp - vec2(uFW, uFH)));
        diffuseColor.rgb *= uTint;
        diffuseColor.rgb = mix(diffuseColor.rgb, hc * mix(vec3(1.0), uTint, 0.6), uHostMix * (1.0 - uHostEdge * smoothstep(0.0, 0.5, length(eo))));
        // 깎인 자리: 풍화된 겉을 벗긴 속살 (조금 밝고 채도가 낮다)
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.3, clamp(vCut * 1.5, 0.0, 1.0) * 0.55);
        if (uHostLook > 0.5 && uHostLook < 1.5) {
          // 갓 갈라진 화강암: 흰 석영·살빛 장석·까만 운모가 또렷하다
          float gk = clamp(vCut * 1.5, 0.0, 1.0), g1 = vn(fp * 150.0 + 3.0), g2 = vn(fp * 96.0 + 21.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 0.98, 0.90), smoothstep(0.55, 0.70, g2) * gk);
          diffuseColor.rgb *= 1.0 + (smoothstep(0.60, 0.80, g1) * 0.30 - mica * 0.30) * gk;
        }
        // 광맥 띠 (가장자리는 잡음으로 들쭉날쭉)
        float cy = uV1.x + uV1.y * (fp.x - uFW * 0.5) + uV1.z * sin(uV1.w * fp.x + uV2.x), inx = min(fp.x, uFW - fp.x), full = uV2.y * (1.0 + uV2.z * sin(uV2.w * fp.x + uV3.x));
        // 양 끝은 벽을 따라가는 가는 띠로 이어진다 (seam.mjs). 이어지지 않는 끝은 뾰족하게 잦아든다 (면 끝에서 반듯하게 잘려 보이지 않게)
        vec2 run = fp.x < uFW * 0.5 ? uRun.xy : uRun.zw; float runs = step(0.001, run.y);
        float hw = max(0.004, mix(full * (0.06 + 0.94 * smoothstep(-0.01, 0.17, inx + (vn(vec2(fp.y * 34.0, 5.0)) - 0.5) * 0.05)), mix(run.y, full, smoothstep(-0.14, 0.26, inx)), runs));
        cy = mix(cy, run.x, runs * smoothstep(0.0, ${RUN.toFixed(2)}, -inx));
        float dd0 = abs(fp.y - cy), spread = 0.0, vnK = vVein, fresh = clamp(vCut * 2.5, 0.0, 1.0), grav = 1.0, dripK = 1.0 - runs * (1.0 - smoothstep(0.0, 0.12, inx)), dripL = 1.0, rustK = 1.0 - smoothstep(0.0, 0.3, mix(length(eo), eo.y, runs));
        ${VEIN_BAND}        // 금: 곡괭이로 친 자리에 갈라진 선
        float crim = 0.0, cr = (1.0 - smoothstep(0.0, 0.045, edgeDist(fp * 7.0 + 5.0))) * smoothstep(0.08, 0.55, vCrack);
        cr = max(cr, (1.0 - smoothstep(0.0, 0.035, edgeDist(fp * 15.0))) * smoothstep(0.45, 1.0, vCrack) * 0.7);
        if (uCrackOn > 0.5) {
          // 조각 경계까지 거리 그림: 선 굵기를 거리로 그려 확대해도 또렷하다
          vec2 tc = fp / vec2(uFW, uFH);
          vec2 cs = texture2D(uCrackTex, tc).rg;
          // 다 갈라져 들뜬 조각은 틈이 벌어진다: 다음에 무너질 자리가 눈에 들어온다
          float ce = cs.r * 0.008, cw = 0.0009 + 0.0019 * cs.g + 0.0022 * smoothstep(0.86, 1.0, cs.g), caa = max(fwidth(ce) * 0.8, 0.00015);
          cr = cs.g * (1.0 - smoothstep(cw - caa, cw + caa, ce)) * step(0.0, tc.x) * step(tc.x, 1.0) * step(0.0, tc.y) * step(tc.y, 1.0);
          // 금 둘레 그늘 (갈라진 틈 깊이)
          cr = max(cr, cs.g * 0.35 * (1.0 - smoothstep(cw, cw * 3.0, ce)));
          // 갓 갈라진 모서리는 밝다: 알록달록한 광맥 위에서도 금이 읽힌다
          crim = cs.g * smoothstep(cw, cw + 0.0009 + caa, ce) * (1.0 - smoothstep(cw + 0.0012, cw + 0.0030 + caa, ce));
        }
        diffuseColor.rgb = (diffuseColor.rgb + crim * 0.16) * (1.0 - cr * 0.82) * ao;
        float specM = sp * vm;`)
      .replace('#include <metalnessmap_fragment>', VEIN_ROUGH)
      .replace('#include <emissivemap_fragment>', `
        {
          vec2 on = (oreN.xy * 2.0 - 1.0) * (0.5 + 0.7 * fresh) * vm;
          vec2 dn = (texture2D(tpNor, dtu).xy * 2.0 - 1.0) * 0.20 * (1.0 - vm * 0.8);
          on += dn;
          normal = normalize(normal + vTx * on.x + vTy * on.y);
        }
        ` + VEIN_GLOW);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// ---- 굴 벽·천장을 따라가는 광맥 띠 (seam.mjs가 점마다 적어 둔 aBa·aBb = 옆 거리·따라간 거리·반폭·아래쪽) ----
export function bandUniforms(THREE) {
  return { uSpeck: { value: new THREE.Color() }, uMetal: { value: 1 }, uGlow: { value: 0 }, uRust: { value: new THREE.Vector4() }, uHost: { value: new THREE.Color() }, uTintL: { value: 1 }, uOre: { value: blankTex(THREE) }, uOreN: { value: blankTex(THREE) } };
}
/** 광석 빛깔·질감과 둘레 바위 빛깔을 넣는다 */
export function setBand(u, ore, rock, tex) { setOre(u, ore); u.uHost.value.copy(rock); u.uTintL.value = rock.r * 0.3 + rock.g * 0.59 + rock.b * 0.11; u.uOre.value = tex.map; u.uOreN.value = tex.nor; }
export function bandShader(m, u, key = 'tpband') {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aBa; attribute vec4 aBb; attribute vec2 aBk; varying vec4 vBa; varying vec4 vBb; varying vec2 vBk; varying vec3 vTx; varying vec3 vTy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBa = aBa; vBb = aBb; vBk = aBk; { vec3 tx = cross(vec3(0.0, 1.0, 0.0), objectNormal); vTx = normalMatrix * tx; vTy = normalMatrix * cross(objectNormal, tx); }');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSpeck; uniform float uMetal; uniform float uGlow; uniform vec4 uRust; uniform vec3 uHost; uniform float uTintL; uniform sampler2D uOre; uniform sampler2D uOreN;
        varying vec4 vBa; varying vec4 vBb; varying vec2 vBk; varying vec3 vTx; varying vec3 vTy;
        ` + VEIN_NOISE + `
        float zig(float x) { float i = floor(x); return mix(h21(vec2(i, 3.7)), h21(vec2(i + 1.0, 3.7)), x - i); }      // 꺾인 한 줄 잡음`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        bool ba = abs(vBa.x) - vBa.z < abs(vBb.x) - vBb.z; vec4 bv = ba ? vBa : vBb; float wild = 1.0 - smoothstep(0.0, 1.0, ba ? vBk.x : vBk.y);      // 갈라지는 자리에서는 가까운 띠. wild 0 = 막장과 만나는 데(면의 띠와 맞물리게 잔잔하다)
        vec2 fp = vec2(bv.y, bv.x); float vcL = max(0.02, dot(vColor.rgb, vec3(0.3, 0.59, 0.11))), ao = vcL / uTintL, texL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / (vcL * max(0.05, dot(diffuse, vec3(0.3, 0.59, 0.11))));      // 재질 빛깔을 걷은 바위 그림의 밝기 (막장 면과 같은 잣대)
        // 부풀었다 잘록해지고, 조금씩 어긋나며, 곁가지 한 줄이 갈라졌다 다시 붙는다
        float cy = ((zig(fp.x * 2.4 + 5.0) - 0.5) * 0.09 + (zig(fp.x * 7.0) - 0.5) * 0.03) * wild, hw = max(0.004, bv.z * mix(1.0, 0.50 + vn(vec2(fp.x * 1.7, 21.0)), wild)), cy2 = cy + (zig(fp.x * 0.9 + 31.0) - 0.5) * 0.66, hw2 = mix(-0.03, hw * 0.36, smoothstep(0.36, 0.60, vn(vec2(fp.x * 0.7, 17.0))) * smoothstep(0.35, 0.9, wild));
        float dd0 = min(abs(fp.y - cy), abs(fp.y - cy2) + hw - hw2), spread = 0.02, vnK = smoothstep(0.0, 0.012, bv.z), fresh = 0.0, grav = bv.w < 0.0 ? -1.0 : 1.0, rustK = 1.0, dripL = 0.55;
        float dripK = smoothstep(0.45, 0.80, abs(bv.w)) * smoothstep(0.42, 0.64, vn(vec2(fp.x * 0.55, 8.0))) * smoothstep(0.014, 0.040, hw) * smoothstep(0.0, 0.05, (fp.y - cy) * grav);
        diffuseColor.rgb /= ao;
        ${VEIN_BAND}
        #ifdef VEIN_OVER
          if (max(vm, max(rk, halo * 0.6)) < 0.22) discard;      // 다른 광석의 띠를 자르고 지나가는 자리: 이 띠가 없는 데는 아래 띠가 보인다
        #endif
        diffuseColor.rgb *= ao; float specM = sp * vm;`)
      .replace('#include <metalnessmap_fragment>', VEIN_ROUGH)
      .replace('#include <emissivemap_fragment>', `
        { vec2 on = (oreN.xy * 2.0 - 1.0) * 0.5 * vm; normal = normalize(normal + vTx * on.x + vTy * on.y); }
        ` + VEIN_GLOW);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
