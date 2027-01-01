import { RUN } from './seam.mjs';

// 광맥과 바위의 겉모습(셰이더 조각): 광산 덩이와 채굴 화면이 같은 빛깔·결로 그리게 한 곳에 둔다
// 광맥은 광석마다 구운 질감(assets/tex/ore_*, tools/ore_tex.py: 빛깔 + 법선·광물 자리)을 띠에 입힌다
export const VEIN_NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.1 + 3.3) * 0.2; }
  // 알갱이: 칸마다 한 점, 저마다 다른 쪽으로 기운 갸름한 얼룩 (네모난 잡음을 자르면 가까이서 톱니가 보인다)
  float grit(vec2 p) { vec2 i = floor(p), f = fract(p); float m = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); float h = h21(i + g + 3.7); vec2 d = g + vec2(h21(i + g), h21(i + g + 17.3)) - f; float a = h * 6.2832, c = cos(a), s = sin(a), R = 0.16 + 0.34 * fract(h * 7.13); d = vec2(c * d.x + s * d.y, (c * d.y - s * d.x) * 1.7); m = max(m, (1.0 - smoothstep(R * 0.55, R, length(d))) * step(0.42, fract(h * 3.7))); } return m; }
  // 각력: 바탕에 박힌 딴 바위 조각. 조각마다 크기·기울기·빛깔이 다르고 모서리가 모나다 (p 한 칸에 조각 하나, w = 가장자리 번짐, s = 도드라진 정도)
  vec3 chunks(vec3 c, vec2 p, float w, float s) { vec2 i = floor(p), f = fract(p); float m = 0.0, t = 0.0, rim = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); float h = h21(i + g + 2.3), k = fract(h * 5.31), a = h * 6.2832; vec2 d = g + vec2(h21(i + g + 5.1), h21(i + g + 13.7)) - f, q = abs(vec2(cos(a) * d.x + sin(a) * d.y, (cos(a) * d.y - sin(a) * d.x) * (1.0 + 0.8 * k)));
      float R = (0.09 + 0.36 * k * k) * step(0.22, fract(h * 3.17)), e = max(max(q.x, q.x * 0.5 + q.y * 0.866), dot(d, vec2(cos(a + 1.1), sin(a + 1.1))) * 1.3), n = 1.0 - smoothstep(R - w, R + w, e); rim = max(rim, (1.0 - smoothstep(R, R + 0.05 + w, e)) * step(0.02, R)); if (n > m) { m = n; t = fract(h * 9.73); } }
    vec3 tone = t < 0.34 ? vec3(1.62, 1.48, 1.26) : t < 0.62 ? vec3(1.30, 1.27, 1.20) : t < 0.84 ? vec3(0.62, 0.70, 0.72) : vec3(1.36, 1.12, 0.94);
    return mix(c * (1.0 - 0.30 * s * rim), c * (1.0 + (tone - 1.0) * s), m * 0.9); }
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
        #ifdef STONE
        float oreB = uGlow > 0.5 ? 0.5 : 0.0;      // 손바닥만 한 돌에 결정 무늬가 다 들면 구긴 은박지처럼 번쩍인다: 떨어진 돌에서는 뭉근하게
        #else
        float oreB = uGlow > 0.5 ? -1.2 : 0.0;
        #endif
        vec3 oreC = texture2D(uOre, ouv, oreB).rgb, oreN = texture2D(uOreN, ouv, oreB).rgb;      // 보석 알은 멀리서도 뭉개지지 않게 또렷한 그림을 쓴다
        float oreL = dot(oreC, vec3(0.3, 0.59, 0.11));
        float dd = dd0 + (fbm(fp * 11.0) - 0.5) * hw * 0.75 + (vn(fp * 60.0) - 0.5) * hw * 0.16 + (0.5 - texL) * hw * 0.25;
        float vm = smoothstep(-0.04, 0.10, (hw - dd) / hw);
        float rib = abs(fbm(fp * vec2(3.0, 4.5) + 11.0) - 0.5), reach = 1.0 - smoothstep(hw, hw * 2.6 + spread, dd);
        vm = max(vm, (1.0 - smoothstep(0.004, 0.010, rib)) * reach * 0.9) * vnK;
        float oxk = uMetal;
        // 맥 둘레 모암: 어두운 접촉선과 열수에 물든 띠
        float halo = (1.0 - smoothstep(hw * 0.95, hw * 2.0, dd)) * (1.0 - vm) * vnK;
        diffuseColor.rgb *= 1.0 - 0.35 * halo * smoothstep(0.35, 0.7, fbm(fp * 14.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.17, 0.09) * (0.5 + texL), halo * oxk * (1.0 - fresh) * smoothstep(0.45, 0.7, fbm(fp * 6.0 + 4.0)) * 0.35);
        // 녹물: 맥에서 배어 나와 아래로 흘러내린 자국 (구리 = 푸른 녹, 철 = 붉은 녹, 금 = 누런 갈철). 옛 광부가 광맥을 찾던 표시
        float below = (fp.y - cy) * grav, dripN = vn(vec2(fp.x * 11.0, fp.y * 0.9 + 4.0)) * 0.7 + vn(vec2(fp.x * 27.0, fp.y * 1.7)) * 0.3;
        float drip = step(0.0, below) * (1.0 - smoothstep(0.04, (0.35 + 0.6 * vn(vec2(fp.x * 7.0, 2.0))) * dripL, below)) * smoothstep(0.44, 0.70, dripN) * dripK;
        float seep = (1.0 - smoothstep(hw * 0.7, hw * 2.8, dd)) * smoothstep(0.36, 0.58, fbm(fp * 6.5 + 4.0));
        float rk = max(drip * 0.95, seep) * (1.0 - vm) * (1.0 - fresh) * uRust.w * rustK;
        #ifdef STONE
        rk *= 0.52 + 0.60 * smoothstep(0.34, 0.66, fbm(fp * 31.0 + 9.0));      // 녹도 얼룩덜룩하게 앉는다
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, uRust.rgb * (0.40 + 1.1 * texL), rk * 0.78);
        // 겉(풍화)은 먼지와 녹이 앉아 칙칙하고, 깨진 속살은 제 빛깔이 난다
        float dust = (1.0 - fresh) * (0.30 + 0.45 * smoothstep(0.35, 0.7, fbm(fp * 9.0 + 2.0)));
        vec3 vc = oreC * (0.95 + 0.6 * texL);
        vc = mix(vc, mix(uHost * 0.55, mix(vec3(0.27, 0.17, 0.10), uRust.rgb, uRust.w * 0.8), oxk * 0.7) * (0.5 + texL), dust * (uGlow > 0.5 ? 0.35 : 0.6));
        float sp = oreN.b * (1.0 - dust * 0.8), vH = 1.0;
        #ifdef STONE
        if (uGlow > 0.5) { vc = mix(vc, vec3(0.68, 0.675, 0.65) * (0.60 + 0.75 * texL), 0.38); sp *= 0.6; }      // 젖빛 석영
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vc, vm);
`;

const VEIN_ROUGH = `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.6 * uMetal, specM);
        roughnessFactor = mix(roughnessFactor, 0.58, vm * 0.7);
        roughnessFactor = mix(roughnessFactor, uGlow > 0.5 ? 0.16 : 0.32, specM);`;
const VEIN_GLOW = `#include <emissivemap_fragment>
        totalEmissiveRadiance += uSpeck * specM * uGlow * 0.05;`;      // 보석 알갱이에 등불이 비친 몫

// ---- 굴 벽의 바위 결 ---- 층마다 다른 바위가 제 결로 보인다: 석회암 = 거의 누운 켜, 운모편암 = 비스듬히 물결치는 얇은 켜, 화강암 = 알갱이와 모난 틈, 대리암 = 흐린 결, 킴벌라이트 = 푸른 바탕의 돌 조각
// q = 세계 자리(칸), n = 겉이 보는 쪽. 멀어서 뭉개질 잔결은 fwidth로 거둔다. uPipe = 킴벌라이트 기둥 x·z·반지름·있나
const ROCK_LOOK = `
  uniform float uRock; uniform vec4 uPipe; float rkSheen = 0.0;
  vec3 rockLook(vec3 c, vec3 q, vec3 n) {
    float look = uRock; vec2 g = abs(n.y) > 0.6 ? q.xz : abs(n.x) > abs(n.z) ? q.zy : q.xy; vec3 gq = fwidth(q); float gw = (gq.x + gq.y + gq.z) * 0.75;
    if (uPipe.w > 0.5) { float d = length(q.xz - uPipe.xy) - uPipe.z + (vn(q.xz * 1.6 + q.y * 1.1) - 0.5) * 0.55; if (d < 0.0) look = 3.0; else c *= 1.0 - 0.40 * (1.0 - smoothstep(0.0, 0.16, d)); }
    if (look < 0.5) {      // 석회암: 누운 켜. 켜마다 빛깔이 조금 다르고, 윗켜가 드리운 그늘 줄이 끊겼다 이어진다
      float y = q.y + 0.07 * q.x - 0.05 * q.z + (vn(q.xz * 0.6) - 0.5) * 0.18, e = y * 2.5 + vn(vec2(y * 0.8, 3.0)) * 1.4, i = floor(e), f = e - i, u = q.x + q.z * 1.3;
      float j = smoothstep(0.80 + 0.10 * vn(vec2(u * 2.1, i)), 1.0, f) * smoothstep(0.28, 0.66, vn(vec2(u * 0.75, i * 3.7))) + 0.5 * (1.0 - smoothstep(0.0, 0.03, f)) * smoothstep(0.40, 0.70, vn(vec2(u * 1.1, i * 5.3)));
      c *= mix(vec3(0.94, 0.96, 1.00), vec3(1.07, 1.02, 0.94), h21(vec2(i, 7.0))) * (1.0 - 0.34 * j) * (0.97 + 0.06 * vn(vec2(y * 21.0, u * 0.6)));
    } else if (look < 1.5) {      // 화강암: 살빛이 도는 얼룩, 가까이서만 보이는 잔 알갱이, 세 갈래로 갈라진 틈(절리)
      float k = 1.0 - smoothstep(0.004, 0.013, gw); vec2 r = vec2(g.x * 0.82 - g.y * 0.57, g.x * 0.57 + g.y * 0.82) + (vn(g * 61.0) - 0.5) * 0.009; float m = vn(r * 164.0) * 0.55 + vn(r.yx * 251.0 + 9.0) * 0.45;
      c *= mix(vec3(0.98, 0.99, 1.01), vec3(1.05, 0.98, 0.94), smoothstep(0.34, 0.68, vn(g * 3.1 + 4.0))) * (1.0 + k * (smoothstep(0.56, 0.72, m) * 0.12 - (1.0 - smoothstep(0.26, 0.42, m)) * 0.20));
      vec3 w = vec3(vn(q.yz * 0.7), vn(q.zx * 0.7 + 5.0), vn(q.xy * 0.7 + 9.0)) * 0.30, p = vec3(dot(q, vec3(0.62, 0.08, 0.24)), dot(q, vec3(-0.21, 0.10, 0.60)) + 0.3, q.y * 0.74 + q.x * 0.08) + w, t = abs(fract(p) - 0.5);
      vec3 l = (1.0 - smoothstep(vec3(0.0), vec3(0.012 + gw), t)) * vec3(smoothstep(0.36, 0.62, vn(q.yz * 0.9 + 2.0)), smoothstep(0.36, 0.62, vn(q.xy * 0.9 + 6.0)), smoothstep(0.40, 0.66, vn(q.xz * 0.8 + 1.0))); vec3 o = floor(p + 0.5);
      c *= (0.955 + 0.09 * h21(vec2(o.x + o.y * 3.7, o.z + 2.0))) * (1.0 - 0.40 * max(l.x, max(l.y, l.z)));
    } else if (look < 2.5) {      // 대리암: 흐릿한 잿빛 결
      float s = dot(q, vec3(0.42, 1.30, 0.30)) * 2.1 + 2.8 * vn(q.xz * 0.9 + q.y * 0.7) + 1.4 * vn(g * 2.3 + 5.0), v = abs(sin(s));
      c *= (1.04 - 0.28 * (1.0 - smoothstep(0.0, 0.24, v)) * smoothstep(0.32, 0.66, vn(g * 1.1 + 3.0))) * (0.97 + 0.06 * vn(g * 17.0));
    } else if (look < 3.5) {      // 킴벌라이트: 푸르스름한 바탕에 박힌 딴 돌 조각과 감람석
      float k = 1.0 - smoothstep(0.004, 0.014, gw); vec2 p = g + vec2(vn(g * 5.0), vn(g * 5.0 + 7.0)) * 0.05;
      c = chunks(c * vec3(0.50, 0.59, 0.60) * (0.86 + 0.28 * vn(g * 8.0 + 2.0)), p * 7.0, 0.02 + gw * 7.0, 1.0);
      c = mix(c, c * vec3(0.78, 0.92, 0.52), k * grit(g * 62.0) * 0.55);
    } else {      // 운모편암: 비스듬히 포개진 얇은 켜가 물결친다. 켜마다 한쪽이 그늘지고, 흰 석영 줄이 드문드문 낀다
      float u = dot(q, vec3(0.80, -0.30, 0.52)), s = dot(q, vec3(0.30, 0.86, 0.41)) + 0.050 * sin(u * 1.7 + 2.6 * vn(q.xz * 0.7)) + 0.012 * sin(u * 6.1 + 4.0 * vn(g * 0.9)), fs = fwidth(s);
      float e = s * 5.2 + vn(vec2(u * 0.5, 2.0)) * 0.6, i = floor(e), f = e - i, e2 = s * 23.0 + vn(vec2(u * 0.8, 9.0)) * 0.9, i2 = floor(e2), f2 = e2 - i2, k = 1.0 - smoothstep(0.010, 0.034, fs), z = smoothstep(0.86, 0.93, h21(vec2(i2, 3.0)) + 0.10 * (vn(vec2(u * 1.3, i2)) - 0.5)) * smoothstep(0.42, 0.62, vn(vec2(u * 0.55, i2 * 1.7)));
      c *= (0.93 + 0.14 * h21(vec2(i, 5.0))) * (1.04 - 0.16 * f * smoothstep(0.30, 0.60, vn(vec2(u * 0.6, i * 2.3)))) * (1.0 + k * ((h21(vec2(i2, 11.0)) - 0.5) * 0.13 - 0.10 * smoothstep(0.72, 1.0, f2)));
      c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.40, 1.36, 1.28), z * k * 0.55); rkSheen = (0.30 + 0.70 * k * h21(vec2(i2, 23.0))) * (1.0 - z);
    }
    return c;
  }`;
const ROCK_SHEEN = '\n roughnessFactor = mix(roughnessFactor, 0.46, rkSheen * 0.55);';
export const rockUniforms = (THREE) => ({ uRock: { value: 0 }, uPipe: { value: new THREE.Vector4() } });
/** 이 층의 바위와 킴벌라이트 기둥 */
export function setRock(u, look, pipe) { u.uRock.value = HOSTLOOK[look] ?? 0; if (pipe) u.uPipe.value.set(pipe.x, pipe.z, pipe.r, 1); else u.uPipe.value.set(0, 0, 0, 0); }
/** 삼면 투영 바위 재질에 이 층의 바위 결을 입힌다 (굴 벽·천장) */
export function rockShader(m, u, key = 'tprock') {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh); Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + VEIN_NOISE + ROCK_LOOK)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = rockLook(diffuseColor.rgb, vTpPos, vTpN);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + ROCK_SHEEN);
  };
  m.customProgramCacheKey = () => key; return m;
}

// ---- 채광 시험판(lodeface.js)의 띠 ---- 규칙(lode.mjs)이 구운 광맥 지도를 (옆 자리, 깊이)로 읽는다. 겉이든 옆면이든 떨어진 돌이든 그 자리에 든 만큼만 띠가 보인다
// vRk = 바위 속 자리 (x 오른쪽, y 아래, z 깊이 m). 식은 lode.mjs의 bandAt과 같다 (한쪽을 고치면 다른 쪽도 고친다)
const LODE_BAND = `
          vec4 mq = texture2D(uMap, vec2(clamp(vRk.x / uFW, 0.0, 1.0) * uMapN.x + uMapN.y, clamp(vRk.z / uMapN.w, 0.0, 1.0) * uMapN.z + 0.5 - 0.5 * uMapN.z));
          float fd = vRk.x - uFault.x - uFault.y * vRk.z - uFault.z * (vRk.y - uFaultY), cy0 = mq.x + step(0.0, fd) * uFault.w, ub = abs(vRk.y - cy0), bd = mq.y < 0.002 ? -1.0 : min(mq.y + mq.z - ub, mq.z > 0.002 ? ub - mq.z : 1.0);
          float cy = fp.y - (vRk.y - cy0), hw = max(0.004, mq.y * mix(1.0, 0.5, smoothstep(0.0, 0.012, mq.z))), dd0 = hw - bd, spread = 0.0, vnK = (1.0 - smoothstep(0.02, 0.30, length(eo))) * step(vCut, 1.5), fresh = clamp(vCut * 2.5, 0.0, 1.0), grav = 1.0, dripK = 0.20 + 0.65 * smoothstep(0.36, 0.60, fbm(vec2(fp.x * 26.0, fp.y * 3.4))), dripL = 0.7, rustK = vnK;
          if (uFault.w != 0.0) { float fl = abs(fd + (vn(fp * 23.0) - 0.5) * 0.008); diffuseColor.rgb *= 1.0 - 0.42 * (1.0 - smoothstep(0.0012, 0.0050, fl)) * smoothstep(0.25, 0.60, vn(fp * 6.0 + 3.0))
          #ifdef STONE
            * step(vCut, 0.25)      // 떨어진 돌의 깨진 면에서는 테이프를 붙인 듯 보인다
          #endif
          ; }      // 띠가 어긋난 자리: 가는 틈 한 줄`;
// 성긴 데는 흰 맥석이 많고 조밀한 데는 광물이 꽉 찼다 (mq.w = 광물이 배인 정도)
const LODE_RICH = `
          { float gk = clamp((fbm(fp * 15.0 + 5.0) - 0.22) / 0.56, 0.0, 1.0), keep = max(uGlow, smoothstep(-0.12, 0.12, mq.w * 1.06 - gk)); vec3 gang = vec3(0.60, 0.56, 0.50) * (0.42 + 0.85 * texL) * (0.80 + 0.40 * vn(fp * 70.0)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(gang, uHost * (0.5 + texL), (1.0 - fresh) * 0.45), vm * (1.0 - keep)); sp *= keep; }`;
export function lodeUniforms(THREE) { return { uMaskP: { value: new THREE.Vector2(1, 1) }, uMap: { value: blankTex(THREE) }, uMapN: { value: new THREE.Vector4(1, 0, 1, 1) }, uFault: { value: new THREE.Vector4() }, uFaultY: { value: 0 }, uAim: { value: new THREE.Vector4(0, 0, 0.05, 0) }, uAimD: { value: 0 }, uMaskN: { value: new THREE.Vector4(0, 0, 1, 1) }, uCleft: { value: new THREE.Vector4() }, uCleftR: { value: new THREE.Vector4(1, 1, 1, 0) }, uSpark: { value: new THREE.Vector4(0, 0, 0, 0) } }; }
/** 구운 광맥 지도(map: nx×nz×4)와 빈 틈의 꼴을 넘긴다 */
export function setLode(THREE, u, { map, fault, cleft: q }, nx, nz, deep) {
  if (q) { u.uCleft.value.set(q.x, q.y, q.z, q.tilt); u.uCleftR.value.set(q.a, q.b, q.c, 1); } else u.uCleftR.value.w = 0;
  const h = new Uint16Array(map.length); for (let i = 0; i < map.length; i++) h[i] = THREE.DataUtils.toHalfFloat(map[i]);
  if (u.uMap.value !== blank) u.uMap.value.dispose(); const t = new THREE.DataTexture(h, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; u.uMap.value = t;
  u.uMapN.value.set((nx - 1) / nx, 0.5 / nx, (nz - 1) / nz, deep); if (fault) { u.uFault.value.set(fault.x, fault.az, fault.ay, fault.off); u.uFaultY.value = fault.y; } else u.uFault.value.set(9, 0, 0, 0);
}
// 석영이 서 있던 빈 틈 속인가 (lode.mjs의 cleftAt과 같은 식. 틈의 벽 그물과 틈이 벌어지지 않게 2mm 덜 도려낸다)
/** 겉의 금: 점마다 적힌 금까지 거리와 쪽으로 줄을 다시 긋는다 (거리만 섞으면 눈금 4mm보다 가는 금이 점선으로 끊긴다). q = 섞어 읽은 값 → (거리, 세기) */
const LODE_SEAM = `
  vec2 seamAt(vec2 uv, vec2 q) {
    if (q.y < 0.004) return vec2(1.0, 0.0); vec2 p = uv * uMaskP - 0.5, b = floor(p); float d = 2.0, s = 0.0, m = 9.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec2 o = vec2(float(i), float(j)); vec4 t = texture2D(uCrackTex, (b + o + 0.5) / uMaskP); if (t.g < 0.02) continue; float a = t.a * 6.2831853, e = abs(t.r * 2.0 - dot(vec2(cos(a), sin(a)), p - b - o)), v = e - (0.144 + 0.304 * t.g + 0.352 * step(0.93, t.g)); if (v < m) { m = v; d = e; s = t.g; } }
    return vec2(min(1.0, d * 0.5), min(s, q.y * 1.15));
  }`;
const LODE_HOLLOW = `
  uniform vec4 uCleft; uniform vec4 uCleftR;
  bool hollow(vec3 p) { if (uCleftR.w < 0.5) return false; float u = (p.x - uCleft.x) / uCleftR.x, v = (p.y - uCleft.y - uCleft.w * (p.x - uCleft.x)) / uCleftR.y, r = 1.0 - u * u - v * v; if (r <= 0.004) return false; float h = uCleftR.z * pow(r, 0.36); return h > 0.02 && abs(p.z - uCleft.z) < h - 0.002; }`;
/** faceShader를 시험판에 맞춘다. part: 'front' 성한 겉 (깨져 나간 자리는 uCrackTex의 b로 도려낸다) · 'cut' 깨진 벽면과 틈의 벽 · 'stone' 떨어진 돌 (돌아가도 결과 띠가 그 돌의 것)
 *  꼭짓점: aRk(바위 속 자리) · aMix(그늘, 깨진 정도 0 겉 ~ 1 속 · 2 = 틈의 벽: 띠가 없다 · 떨어진 돌은 소수 첫째 자리가 무늬를 읽을 쪽 0 앞 1 위 2 옆, 모서리까지 거리 m, 모서리의 결 0~1 금 · 음수 = 튀어나온 모서리) */
export function lodeShader(m, u, lu, key, part = 'front') {
  const stone = part === 'stone', mix = part !== 'front';
  faceShader(m, u, key); m.defines = { ...m.defines, LODE: 1, FPX: 'vRk.xy', ...(stone ? { STONE: 1 } : {}), ...(mix ? { LODE_MIX: 1 } : {}) }; const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh); Object.assign(sh.uniforms, lu);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aRk; varying vec3 vRk;${mix ? ' attribute vec4 aMix; varying vec4 vMix;' : ''}`)
      .replace('vFp = aFp; vCut = aCut;', `vRk = aRk; vFp = aRk.xy + aRk.z * vec2(0.55, 0.80); ${mix ? 'vMix = aMix; vCut = aMix.y;' : 'vCut = 0.0;'}`);
    if (stone) sh.vertexShader = sh.vertexShader.replace('vTpPos = tpW.xyz;', 'vTpPos = vec3(aRk.x, -aRk.y, -aRk.z);');
    const flat = stone ? `
        vec3 rkN() { vec3 n = cross(dFdx(vTpPos), dFdy(vTpPos)); float l = dot(n, n); return l > 1e-16 ? n * inversesqrt(l) : vec3(0.0, 0.0, 1.0); }` : `
        vec3 rkN() { return vTpN / max(length(vTpN), 1e-5); }`;
    let f = sh.fragmentShader.split('normalize(vTpN)').join('rkN()').replace('#include <color_fragment>', `\n${part === 'front' ? ' vec4 mk = texture2D(uCrackTex, (vRk.xy - uMaskN.xy) * uMaskN.zw); if (mk.b < 0.46) discard;' : part === 'cut' ? ' if (vCut < 1.5 && hollow(vRk)) discard;' : ''}\n#include <color_fragment>`);
    f = f.replace('float h21(vec2 p)', `varying vec3 vRk; ${mix ? 'varying vec4 vMix;' : ''} uniform sampler2D uMap; uniform vec4 uMapN; uniform vec4 uFault; uniform float uFaultY; uniform vec4 uAim; uniform float uAimD; uniform vec4 uMaskN; uniform vec2 uMaskP; uniform vec4 uSpark;${LODE_HOLLOW}\n float h21(vec2 p)`).replace('uniform sampler2D tpMap;', `uniform sampler2D tpMap;${flat}`);
    if (!mix) f = f.replace('float edgeDist(vec2 p)', LODE_SEAM + '\n  float edgeDist(vec2 p)');
    // 깨진 면의 잔면: 손톱만 한 모난 면들이 저마다 조금씩 다른 쪽을 본다 (곧은 면이 칼로 자른 듯 보이지 않게)
    if (mix) f = f.replace('float edgeDist(vec2 p)', `vec3 chipN(vec3 q, vec3 n) { vec3 a = abs(n); vec2 p = (a.y > a.x && a.y > a.z ? q.xz : a.x > a.z ? q.zy : q.xy) * 31.0; p += (vec2(vn(p * 0.7), vn(p * 0.7 + 9.0)) - 0.5) * 0.9; vec2 i = floor(p), f = fract(p), id = i; float d1 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = g + vec2(h21(i + g), h21(i + g + 17.3)) - f; float d = dot(o, o); if (d < d1) { d1 = d; id = i + g; } } vec3 r = vec3(h21(id + 3.1), h21(id + 7.7), h21(id + 11.9)) - 0.5; return r - n * dot(r, n); }
  // 떨어진 돌에서는 그 굴곡이 끊기지 않고 이어진다 (눈앞에 놓인 돌에 딱 끊긴 얼룩이 지면 그림이 깨진 것처럼 보인다: 사용자 지적)
  vec3 waveN(vec3 q) { vec3 a = q * 27.0, b = q * 71.0; return vec3(vn(a.yz + 3.0), vn(a.zx + 11.0), vn(a.xy + 19.0)) - 0.5 + (vec3(vn(b.yz + 5.0), vn(b.zx + 13.0), vn(b.xy + 23.0)) - 0.5) * 0.45; }
  float edgeDist(vec2 p)`).replace('normal = normalize(normal + vTx * on.x + vTy * on.y);', `normal = normalize(normal + vTx * on.x + vTy * on.y${stone ? ' + waveN(vTpPos) * (vCut > 0.25 ? 0.42 : 0.26)' : ' + (viewMatrix * vec4(chipN(vTpPos, rkN()), 0.0)).xyz * 0.42'});`);
    if (stone) f = f.replace('normal = normalize((viewMatrix * vec4(tpWN, 0.0)).xyz); tpGN = normalize((viewMatrix * vec4(tpNW, 0.0)).xyz);', '{ vec3 fv = vNormal; bool crust = vCut < 0.25; fv /= max(length(fv), 1e-9); tpGN = fv; diffuseColor.rgb *= mix(0.58, crust ? 1.0 : 1.05, smoothstep(-0.75, crust ? 0.0 : 0.70, dot(viewMatrix[1].xyz, fv))); fv += (tpWN - tpNW) * 0.8; normal = fv / max(length(fv), 1e-5); }');
    // 겨눈 고리: 바위 겉을 따라 그린다. 보이는 원이 곧 맞을 자리와 갈라질 넓이다
    else f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float aim1 = uAim.w * (1.0 - smoothstep(0.08, 0.14, abs(vRk.z - uAimD))); if (aim1 > 0.0) { float ad = distance(vRk.xy, uAim.xy), aw = 0.0016 + 0.010 * uAim.z, aa = max(fwidth(ad), 0.0003), ar = 1.0 - smoothstep(aw - aa, aw + aa, abs(ad - uAim.z)), an = 1.0 - smoothstep(0.004 - aa, 0.004 + aa, ad), ah = max(1.0 - smoothstep(aw, aw * 3.0, abs(ad - uAim.z)), 1.0 - smoothstep(0.004, 0.011, ad)); diffuseColor.rgb *= 1.0 - 0.55 * ah * aim1; totalEmissiveRadiance += vec3(1.0, 0.88, 0.66) * (ar * 0.62 + an * 0.9) * aim1; }');
    // 불꽃이 튀는 순간의 빛: uSpark = 눈에서 잰 자리와 세기
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (uSpark.w > 0.0) { vec3 sd = uSpark.xyz + vViewPosition; float s2 = dot(sd, sd); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.60, 0.26) * uSpark.w * clamp(0.25 + 0.75 * dot(normal, sd) * inversesqrt(s2 + 1e-5), 0.0, 1.0) / (s2 + 0.006); }');
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key; return m;
}
/** 그림자에 쓰는 깊이 재질: 도려낸 자리로는 빛이 든다 */
export function lodeDepth(THREE, u, lu, part) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uCrackTex: u.uCrackTex, uMaskN: lu.uMaskN, uCleft: lu.uCleft, uCleftR: lu.uCleftR }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRk; attribute vec4 aMix; varying vec3 vRk; varying float vHol;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvRk = aRk; vHol = ${part === 'front' ? '0.0' : 'aMix.y'};`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying vec3 vRk; varying float vHol; uniform sampler2D uCrackTex; uniform vec4 uMaskN;${LODE_HOLLOW}\nvoid main() {\n ${part === 'front' ? 'if (texture2D(uCrackTex, (vRk.xy - uMaskN.xy) * uMaskN.zw).b < 0.46) discard;' : 'if (vHol < 1.5 && hollow(vRk)) discard;'}`); };
  m.customProgramCacheKey = () => 'lodedepth' + part; return m;
}

// ---- 광맥이 드러난 통바위 면 재질 (채굴 화면과 광산 벽 광맥이 같이 쓴다) ----
// 꼭짓점 속성: aFp(면 좌표 m) · aCut(깎인 정도) · aCrack(금) · aVein(광맥 남음)
const HOSTLOOK = { bed: 0, grain: 1, marble: 2, breccia: 3, schist: 4 };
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
  u.uMetal.value = ore.metal ? 1 : 0; u.uGlow.value = ore.glow ? 1 : 0;      // 1 = 보석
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
// 삼면 투영 바위 재질(onBeforeCompile 있음)에 광맥·모암·무른 광물·금·깎인 자리를 덧그린다. rock을 주면 둘레는 굴 벽과 같은 바위 결로 이어진다
export function faceShader(m, u, key = 'tpface', rock = null) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh);
    Object.assign(sh.uniforms, u, rock || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFp; attribute float aCut; attribute float aCrack; attribute float aVein; varying vec2 vFp; varying float vCut; varying float vCrack; varying float vVein; varying vec3 vTx; varying vec3 vTy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = aFp; vCut = aCut; vCrack = aCrack; vVein = aVein; vTx = normalMatrix * vec3(1.0, 0.0, 0.0); vTy = normalMatrix * vec3(0.0, 1.0, 0.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uV1; uniform vec4 uV2; uniform vec2 uV3; uniform vec4 uRun; uniform vec3 uBand; uniform vec3 uBand2; uniform vec3 uSpeck; uniform float uMetal; uniform float uGlow; uniform vec4 uRust;
        uniform vec3 uHost; uniform float uHostLook; uniform float uFW; uniform float uFH; uniform vec3 uTint; uniform float uHostMix; uniform float uHostEdge; uniform float uCrackOn; uniform sampler2D uCrackTex; uniform sampler2D uOre; uniform sampler2D uOreN;
        varying vec2 vFp; varying float vCut; varying float vCrack; varying float vVein; varying vec3 vTx; varying vec3 vTy;
        #ifndef FPX
          #define FPX fp
        #endif
        ` + VEIN_NOISE + (rock ? ROCK_LOOK : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 fp = vFp;
        #ifdef LODE_MIX
          // 깨진 면은 향한 쪽에서 무늬를 읽는다 (비스듬한 면에서 늘어나지 않게)
          #ifdef STONE
          float fax = floor(fract(vCut) * 10.0 + 0.5); fp = fax == 1.0 ? vec2(vRk.x, vRk.z + 2.0) : vec2(fax == 2.0 ? vRk.z + 4.0 : vRk.x, vRk.y + vRk.z * 0.80);
          #else
          { vec3 fa = abs(rkN()); fp = fa.y > max(fa.x, fa.z) ? vec2(vRk.x, vRk.z + 2.0) : vec2(fa.x > fa.z ? vRk.z + 4.0 : vRk.x, vRk.y + vRk.z * 0.80); }
          #endif
        #endif
        // 꼭짓점 색 = 그늘(판 깊이·틈·가장자리). 빛깔을 다 그린 뒤 곱한다
        float ao = 1.0;
        #ifdef USE_COLOR
          ao = max(0.05, vColor.r);
        #endif
        #ifdef LODE_MIX
          ao = max(0.05, vMix.x); diffuseColor.rgb *= ao;
        #endif
        float texL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / ao;
        // 가까이서 보이는 잔결
        vec2 dtu = vec2(vTpPos.x + vTpPos.z * 0.7, vTpPos.y) * tpScale * 4.3 + 0.37;
        float dtl = fbm(dtu * vec2(7.0, 4.0) + (vn(dtu * 2.0) - 0.5) * 2.0);      // 그림을 잘게 되풀이하면 칸무늬가 진짜 금처럼 보여, 붓결 같은 얼룩으로 채운다
        float dtk = 0.86 + 0.28 * smoothstep(0.30, 0.70, dtl);
        diffuseColor.rgb *= dtk; texL = mix(texL, texL * dtk, 0.7);
        ${rock ? 'diffuseColor.rgb = rockLook(diffuseColor.rgb, vTpPos, vTpN);' : ''}
        // 모암 빛깔과 결: 석회암 = 켜(층리), 화강암 = 장석·흑운모 알갱이, 대리암 = 희끄무레한 결, 운모편암 = 물결치는 얇은 켜
        vec3 hc = uHost * (0.5 + 1.0 * texL); float mica = 0.0, hostSh = 0.0;
        if (uHostLook < 0.5) {
          float bed = vn(vec2(fp.x * 1.3, fp.y * 10.0) + 3.0);
          hc *= 0.86 + 0.24 * bed;
          hc *= 1.0 - 0.10 * smoothstep(0.90, 0.985, fract(fp.y * 2.6 + (fbm(fp * 1.7) - 0.5) * 0.5));
        } else if (uHostLook < 1.5) {
          hc = mix(hc, vec3(0.55, 0.47, 0.44) * (0.6 + 0.6 * texL), smoothstep(0.6, 0.75, vn(fp * 90.0)) * 0.35);
          mica = grit(fp * 78.0 + 7.0); hc = mix(hc, vec3(0.13, 0.12, 0.13), mica * 0.50);
        } else if (uHostLook > 3.5) {
          // 켜 사이에 흰 석영 띠가 드문드문 끼고, 운모가 은은하게 비친다
          float su = fp.x * 0.94 + fp.y * 0.34, sf = fp.y * 0.94 - fp.x * 0.34 + 0.05 * sin(su * 3.1 + 2.0 * vn(fp * 1.3)) + 0.015 * sin(su * 11.0 + 5.0 * vn(fp * 2.1 + 4.0));
          float sa = vn(vec2(sf * 78.0, su * 2.4)), sb = vn(vec2(sf * 18.0, su * 1.0 + 5.0)), sq = smoothstep(0.80, 0.88, vn(vec2(sf * 7.8 + 3.0, su * 0.7)));
          hc *= mix(0.76, 1.18, sb) * (0.76 + 0.48 * sa); hc = mix(hc, vec3(0.62, 0.60, 0.55) * (0.5 + texL), sq * 0.62); hostSh = (0.25 + 0.75 * smoothstep(0.45, 0.80, sa)) * (1.0 - sq);
        } else if (uHostLook > 2.5) {
          // 킴벌라이트: 푸른 회색 바탕에 모난 돌 조각(각력)과 감람석 초록 점
          vec2 bq = fp + vec2(vn(fp * 8.0), vn(fp * 8.0 + 7.0)) * 0.03;
          hc = chunks(hc * vec3(0.86, 0.98, 1.03) * (0.80 + 0.30 * vn(fp * 13.0 + 2.0)), bq * 4.6, 0.02, 1.6); hc = mix(hc, hc * vec3(0.78, 0.92, 0.52), grit(fp * 100.0) * 0.55);
        } else {
          float mv = abs(sin(fp.x * 2.2 + fp.y * 3.4 + fbm(fp * 1.6) * 3.4));
          hc *= 1.04 - 0.26 * (1.0 - smoothstep(0.0, 0.34, mv)) * smoothstep(0.35, 0.7, vn(fp * 2.3 + 11.0));   // 흐릿한 회색 결, 군데군데 끊긴다
        }
        // 면 밖 둘레(벽으로 이어지는 곳)는 모암 빛깔을 걷어 둘레 벽과 같은 바위가 되게
        vec2 eo = max(vec2(0.0), max(-FPX, FPX - vec2(uFW, uFH)));
        diffuseColor.rgb *= uTint;
        diffuseColor.rgb = mix(diffuseColor.rgb, hc * mix(vec3(1.0), uTint, 0.6), uHostMix * (1.0 - uHostEdge * smoothstep(0.0, 0.5, length(eo))));
        // 깎인 자리: 풍화된 겉을 벗긴 속살 (조금 밝고 채도가 낮다)
        #ifdef STONE
          // 떨어진 돌은 눈앞에 있다: 종이처럼 허옇게 뜨지 않게 조금 짙고, 얼룩은 돌 크기에 맞게 잘다
          if (vCut > 0.25) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.1, 0.40) * (0.50 + 0.46 * smoothstep(0.25, 0.75, fbm(fp * 30.0 + 2.0))) * (0.90 + 0.16 * vn(vec2(fp.x * 9.0, fp.y * 90.0)));
          else diffuseColor.rgb *= 0.80 + 0.32 * smoothstep(0.25, 0.75, fbm(fp * 30.0 + 2.0));      // 성한 겉은 벽에 붙어 있던 빛깔 그대로, 눈앞이라 보이는 잔결만 더한다 (없으면 유리처럼 매끈하다)
        #else
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.3, clamp(vCut * 1.5, 0.0, 1.0) * 0.55);
        #ifdef LODE_MIX
          // 갓 깨진 속살의 얼룩과 가는 켜 자국
          diffuseColor.rgb *= (0.74 + 0.42 * smoothstep(0.22, 0.78, fbm(fp * 12.0 + 2.0))) * (0.93 + 0.12 * vn(vec2(fp.x * 3.0, fp.y * 52.0)));
        #endif
        #endif
        if (uHostLook > 0.5 && uHostLook < 1.5) {
          // 갓 갈라진 화강암: 흰 석영·살빛 장석·까만 운모가 또렷하다
          float gk = clamp(vCut * 1.5, 0.0, 1.0), g1 = vn(fp * 150.0 + 3.0), g2 = vn(fp * 96.0 + 21.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 0.98, 0.90), smoothstep(0.55, 0.70, g2) * gk);
          diffuseColor.rgb *= 1.0 + (smoothstep(0.60, 0.80, g1) * 0.30 - mica * 0.30) * gk;
        }
        #ifdef LODE
        ${LODE_BAND}
        #else
        // 광맥 띠 (가장자리는 잡음으로 들쭉날쭉)
        float cy = uV1.x + uV1.y * (fp.x - uFW * 0.5) + uV1.z * sin(uV1.w * fp.x + uV2.x), inx = min(fp.x, uFW - fp.x), full = uV2.y * (1.0 + uV2.z * sin(uV2.w * fp.x + uV3.x));
        // 양 끝은 벽을 따라가는 가는 띠로 이어진다 (seam.mjs). 이어지지 않는 끝은 뾰족하게 잦아든다 (면 끝에서 반듯하게 잘려 보이지 않게)
        vec2 run = fp.x < uFW * 0.5 ? uRun.xy : uRun.zw; float runs = step(0.001, run.y);
        float hw = max(0.004, mix(full * (0.06 + 0.94 * smoothstep(-0.01, 0.17, inx + (vn(vec2(fp.y * 34.0, 5.0)) - 0.5) * 0.05)), mix(run.y, full, smoothstep(-0.14, 0.26, inx)), runs));
        cy = mix(cy, run.x, runs * smoothstep(0.0, ${RUN.toFixed(2)}, -inx));
        float dd0 = abs(fp.y - cy), spread = 0.0, vnK = vVein, fresh = clamp(vCut * 2.5, 0.0, 1.0), grav = 1.0, dripK = 1.0 - runs * (1.0 - smoothstep(0.0, 0.12, inx)), dripL = 1.0, rustK = 1.0 - smoothstep(0.0, 0.3, mix(length(eo), eo.y, runs));
        #endif
        ${VEIN_BAND}
        #ifdef LODE
        ${LODE_RICH}
        #endif
        // 금: 곡괭이로 친 자리에 갈라진 선
        float crim = 0.0, cr = 0.0;
        #ifndef LODE
        cr = (1.0 - smoothstep(0.0, 0.045, edgeDist(fp * 7.0 + 5.0))) * smoothstep(0.08, 0.55, vCrack);
        cr = max(cr, (1.0 - smoothstep(0.0, 0.035, edgeDist(fp * 15.0))) * smoothstep(0.45, 1.0, vCrack) * 0.7);
        #endif
        if (uCrackOn > 0.5) {
          // 조각 경계까지 거리 그림: 선 굵기를 거리로 그려 확대해도 또렷하다
          #ifdef LODE_MIX
          vec2 tc = vec2(0.5), cs = vec2(min(1.0, vMix.z / 0.008), max(0.0, vMix.w));
          #elif defined(LODE)
          vec2 tc = vec2(0.5), cs = seamAt((vRk.xy - uMaskN.xy) * uMaskN.zw, mk.rg);
          #else
          vec2 tc = FPX / vec2(uFW, uFH);
          vec2 cs = texture2D(uCrackTex, tc).rg;
          #endif
          // 다 갈라져 들뜬 조각은 틈이 벌어진다: 다음에 무너질 자리가 눈에 들어온다
          float ce = cs.r * 0.008, cw = 0.0009 + 0.0019 * cs.g + 0.0022 * smoothstep(0.86, 1.0, cs.g), caa = max(fwidth(ce) * 0.8, 0.00015);
          #ifdef LODE_MIX
          #ifdef STONE
          cw *= 0.42 + 0.44 * vn(fp * 34.0); cs.g *= min(1.0, cw * 2.2 / caa);
          #else
          cw *= 0.62;
          #endif
          #elif defined(LODE)
          cw *= 0.42 + 0.44 * vn(fp * 34.0); caa = max((fwidth(vRk.x) + fwidth(vRk.y)) * 0.45, 0.00015); cw = max(cw, caa * 0.75);
          #endif
          cr = cs.g * (1.0 - smoothstep(cw - caa, cw + caa, ce)) * step(0.0, tc.x) * step(tc.x, 1.0) * step(0.0, tc.y) * step(tc.y, 1.0);
          // 금 둘레 그늘 (갈라진 틈 깊이)
          cr = max(cr, cs.g * 0.35 * (1.0 - smoothstep(cw, cw * 3.0, ce)));
          // 갓 갈라진 모서리는 밝다: 알록달록한 광맥 위에서도 금이 읽힌다
          crim = cs.g * smoothstep(cw, cw + 0.0009 + caa, ce) * (1.0 - smoothstep(cw + 0.0012, cw + 0.0030 + caa, ce));
          #ifdef LODE_MIX
          // 튀어나온 모서리는 갓 깨져 밝고, 구석은 어둑하다
          crim += step(vMix.w, -0.5) * (1.0 - smoothstep(0.0006, 0.0034, vMix.z + (vn(fp * 80.0) - 0.4) * 0.0024)) * 0.9 * step(vCut, 1.5) * smoothstep(0.28, 0.62, vn(fp * 27.0 + 3.0)) * clamp(0.0020 / max(fwidth(vMix.z), 1e-5), 0.0, 1.0);
          #elif defined(LODE)
          // 깨져 나간 자리의 언저리
          crim += 0.9 * (1.0 - smoothstep(0.0010, 0.0036, (mk.b - 0.5) * 0.016 + (vn(fp * 80.0) - 0.4) * 0.0024)) * step(mk.b, 0.99);
          #endif
        }
        diffuseColor.rgb = (diffuseColor.rgb + crim * 0.16) * (1.0 - cr * 0.82) * ao;
        float specM = sp * vm;`)
      .replace('#include <metalnessmap_fragment>', VEIN_ROUGH + (rock ? ROCK_SHEEN : '\n roughnessFactor = mix(roughnessFactor, 0.46, hostSh * 0.55 * (1.0 - vm));'))
      .replace('#include <emissivemap_fragment>', `
        {
          vec2 on = (oreN.xy * 2.0 - 1.0) * (0.5 + 0.7 * fresh) * vm;
          #ifdef STONE
          if (uGlow > 0.5) on *= 0.35;
          #endif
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
export function bandShader(m, u, rock, key = 'tpband') {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh);
    Object.assign(sh.uniforms, u, rock);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aBa; attribute vec4 aBb; attribute vec2 aBk; varying vec4 vBa; varying vec4 vBb; varying vec2 vBk; varying vec3 vTx; varying vec3 vTy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBa = aBa; vBb = aBb; vBk = aBk; { vec3 tx = cross(vec3(0.0, 1.0, 0.0), objectNormal); vTx = normalMatrix * tx; vTy = normalMatrix * cross(objectNormal, tx); }');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSpeck; uniform float uMetal; uniform float uGlow; uniform vec4 uRust; uniform vec3 uHost; uniform float uTintL; uniform sampler2D uOre; uniform sampler2D uOreN;
        varying vec4 vBa; varying vec4 vBb; varying vec2 vBk; varying vec3 vTx; varying vec3 vTy;
        ` + VEIN_NOISE + ROCK_LOOK + `
        float zig(float x) { float i = floor(x); return mix(h21(vec2(i, 3.7)), h21(vec2(i + 1.0, 3.7)), x - i); }      // 꺾인 한 줄 잡음`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        bool ba = abs(vBa.x) - vBa.z < abs(vBb.x) - vBb.z; vec4 bv = ba ? vBa : vBb; float wild = 1.0 - smoothstep(0.0, 1.0, ba ? vBk.x : vBk.y);      // 갈라지는 자리에서는 가까운 띠. wild 0 = 막장과 만나는 데(면의 띠와 맞물리게 잔잔하다)
        vec2 fp = vec2(bv.y, bv.x); float vcL = max(0.02, dot(vColor.rgb, vec3(0.3, 0.59, 0.11))), ao = vcL / uTintL, texL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / (vcL * max(0.05, dot(diffuse, vec3(0.3, 0.59, 0.11))));      // 재질 빛깔을 걷은 바위 그림의 밝기 (막장 면과 같은 잣대)
        // 부풀었다 잘록해지고, 조금씩 어긋나며, 곁가지 한 줄이 갈라졌다 다시 붙는다
        float cy = ((zig(fp.x * 2.4 + 5.0) - 0.5) * 0.09 + (zig(fp.x * 7.0) - 0.5) * 0.03) * wild, hw = max(0.004, bv.z * mix(1.0, 0.50 + vn(vec2(fp.x * 1.7, 21.0)), wild)), cy2 = cy + (zig(fp.x * 0.9 + 31.0) - 0.5) * 0.66, hw2 = mix(-0.03, hw * 0.36, smoothstep(0.36, 0.60, vn(vec2(fp.x * 0.7, 17.0))) * smoothstep(0.35, 0.9, wild));
        float dd0 = min(abs(fp.y - cy), abs(fp.y - cy2) + hw - hw2), spread = 0.02, vnK = smoothstep(0.0, 0.012, bv.z), fresh = 0.0, grav = bv.w < 0.0 ? -1.0 : 1.0, rustK = 1.0, dripL = 0.55;
        float dripK = smoothstep(0.45, 0.80, abs(bv.w)) * smoothstep(0.42, 0.64, vn(vec2(fp.x * 0.55, 8.0))) * smoothstep(0.014, 0.040, hw) * smoothstep(0.0, 0.05, (fp.y - cy) * grav);
        diffuseColor.rgb = rockLook(diffuseColor.rgb, vTpPos, vTpN) / ao;
        ${VEIN_BAND}
        #ifdef VEIN_OVER
          if (max(vm, max(rk, halo * 0.6)) < 0.22) discard;      // 다른 광석의 띠를 자르고 지나가는 자리: 이 띠가 없는 데는 아래 띠가 보인다
        #endif
        diffuseColor.rgb *= ao; float specM = sp * vm;`)
      .replace('#include <metalnessmap_fragment>', VEIN_ROUGH + '\n roughnessFactor = mix(roughnessFactor, 0.46, rkSheen * 0.55 * (1.0 - vm));')
      .replace('#include <emissivemap_fragment>', `
        { vec2 on = (oreN.xy * 2.0 - 1.0) * 0.5 * vm; normal = normalize(normal + vTx * on.x + vTy * on.y); }
        ` + VEIN_GLOW);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
