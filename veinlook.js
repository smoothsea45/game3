// 광맥 겉모습(셰이더 조각): 광산 덩이와 채굴 화면이 같은 빛깔·결로 그리게 한 곳에 둔다
// 맥석(탁한 회백 석영·방해석) 띠 + 광물 얼룩(band·band2) + 금속/빛나는 알갱이(speck) + 가장자리 석영 띠
export const VEIN_NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.1 + 3.3) * 0.2; }
  float edgeDist(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h21(i + g), h21(i + g + 17.3));
      float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return d2 - d1; }
  // 결정 모자이크: x = 경계까지 거리, y = 결정 번호(0~1), zw = 결정 중심까지(p 좌표)
  vec4 xtal(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; vec2 c1 = vec2(0.0), id = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 r = g + 0.12 + 0.76 * vec2(h21(i + g), h21(i + g + 17.3)) - f;
      float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; c1 = r; id = i + g; } else if (d < d2) d2 = d; }
    return vec4(sqrt(d2) - sqrt(d1), h21(id + 3.7), c1); }
  // 광맥 빛깔 (현실: 맥석 석영·방해석 결정이 모자이크로 맞물리고, 가운데는 벽에 수직으로 자란 빗살 석영.
  //   금속 황화물은 결정 단위 덩이로 박혀 있다. 겉(산화대)은 황화물이 삭아 공작석(구리)·갈철석 얼룩이 결정 틈으로 번지고,
  //   깨진 속살에서는 황화물이 번쩍인다)
  // q: 면 좌표(m), across: 띠 가로 위치(-1~1), texL: 바위 질감 밝기, k: 밝기 배율, fresh: 깨진 속살(0~1), ox: 산화 얼룩 쓰나(금속 광석)
  // sp: 금속 광택 정도, hgt: 겉 굴곡 높이(m)
  vec3 veinCol(vec2 q, float across, float vm, float texL, vec3 cA, vec3 cB, vec3 cS, float k, float fresh, float ox, out float sp, out float hgt) {
    float a = abs(across);
    float lod = max(fwidth(q.x), fwidth(q.y)) + 1e-6;   // 한 화소가 덮는 길이(m)
    vec2 wq = q + (vec2(fbm(q * 9.0), fbm(q * 9.0 + 4.0)) - 0.5) * 0.02;
    // 결정 크기: 벽에 수직으로 조금 길쭉한 1~2cm 결정 (배율은 고정: 자리마다 바꾸면 큰 좌표에 곱해져 결정이 화소보다 잘아진다)
    vec2 sc = vec2(80.0, 50.0);
    vec4 X = xtal(wq * sc);
    float cid = X.y;
    float det = 1.0 - smoothstep(0.07, 0.18, lod * sc.x);   // 결정이 10화소보다 작아지면 결을 흐린다(멀리서 격자 무늬 막기)
    vec2 cq = (wq * sc + X.zw) / sc;                        // 결정 중심의 면 좌표
    float h2 = h21(floor(wq * sc + X.zw) + 9.1);
    // 맥석: 젖빛 석영 / 유리질 회색 석영 / 방해석 크림이 켜켜이, 결정마다 밝기가 조금씩 다르다
    float lay = fbm(q * vec2(5.0, 9.0) + fbm(q * 3.0) * 0.8 + 2.0);
    vec3 milky = vec3(0.56, 0.57, 0.57), glassy = vec3(0.26, 0.28, 0.3), cream = vec3(0.5, 0.46, 0.38);
    vec3 g = mix(milky, glassy, smoothstep(0.38, 0.72, lay) * 0.85);
    g = mix(g, cream, smoothstep(0.6, 0.78, vn(cq * 6.0 + 5.0)) * 0.4);
    g *= mix(1.0, 0.92 + 0.14 * cid, det);
    float bd = (1.0 - smoothstep(0.0, 0.08, X.x)) * det;   // 결정 경계(가는 틈)
    g *= 1.0 - bd * 0.1;
    g *= 0.82 + 0.36 * texL;
    // 벽 접촉면: 어두운 얇은 줄(selvage)
    g = mix(g, vec3(0.06, 0.055, 0.05), smoothstep(0.74, 0.95, a) * 0.9);
    // 황화물: 결정 단위 덩이(가장자리가 결정면을 따라 모나다) + 따로 박힌 낱 결정. 가운데로 갈수록 많다
    float bn = fbm(cq * 12.0 + 13.0) + (cid - 0.5) * 0.18;
    float th = 0.64 + 0.1 * a;
    float bleb = step(th, bn);
    float dis = step(0.955, h2) * det * (1.0 - smoothstep(0.7, 0.95, a));
    float sul = max(bleb, dis);
    vec3 scl = cS * (0.5 + 0.45 * h2) * (0.85 + 0.3 * texL) * mix(1.0, 0.75 + 0.5 * vn(q * 260.0), det);
    scl = mix(scl, scl * 0.45, smoothstep(0.55, 0.8, vn(q * 45.0 + 2.0)) * 0.7);   // 군데군데 흐린 녹막
    vec3 col = mix(g, scl, sul);
    col = mix(col, cB * 0.7, bleb * bd * 0.7);           // 덩이 결정 사이: 반동광 자줏빛 녹
    sp = sul;
    // 겉(산화대): 갈철석 물이 결정 틈으로 배고, 황화물 자리와 그 둘레 틈은 공작석 등 녹 피막이 덮는다. 속살은 그대로
    float o = ox * (1.0 - fresh);
    col = mix(col, col * vec3(0.55, 0.5, 0.48), sul * o * 0.8);   // 겉 황화물은 녹이 슬어 칙칙하다
    float lm = smoothstep(0.5, 0.72, fbm(q * 5.0 + 2.0) + bd * 0.2);
    col = mix(col, vec3(0.25, 0.15, 0.08) * (0.75 + 0.5 * cid), lm * o * 0.5);
    float near = smoothstep(th - 0.1, th, bn);
    float mal = max(bleb * smoothstep(0.25, 0.55, vn(cq * 20.0)), near * max(bd, 0.25) * 0.85);
    col = mix(col, cA * vec3(0.5, 0.62, 0.55) * (0.65 + 0.5 * h2) * (0.85 + 0.3 * texL), mal * o * 0.65);
    sp *= 1.0 - o * 0.85;   // 겉에선 낱 결정 몇 개만 번쩍
    // 겉 굴곡(매끈하게 이어지는 높이, m): 석영은 조개껍데기처럼 깨진 둥근 면. 결정 경계는 끊기므로 쓰지 않는다(화소 잡음)
    float dk = 1.0 - smoothstep(0.1, 0.3, lod * 120.0);
    hgt = (fbm(q * 30.0 + 7.0) - 0.5) * 0.004 + (vn(q * 120.0 + 3.0) - 0.5) * 0.0008 * dk;
    return col * k;
  }
`;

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
    uV1: { value: new THREE.Vector4() }, uV2: { value: new THREE.Vector4() }, uV3: { value: new THREE.Vector2() },
    uBand: { value: new THREE.Color() }, uBand2: { value: new THREE.Color() }, uSpeck: { value: new THREE.Color() }, uMetal: { value: 1 }, uGlow: { value: 0 },
    uHost: { value: new THREE.Color() }, uHostLook: { value: 0 }, uFW: { value: 2.8 }, uFH: { value: 2.1 }, uTint: { value: new THREE.Color(0xffffff) }, uHostMix: { value: 0.8 },
    // 조각 막장(광석): 금은 sim의 조각 경계를 그린 그림에서 읽는다
    uCrackOn: { value: 0 }, uCrackTex: { value: blankTex(THREE) },
  };
}
export function setFace(u, face, ore, hosts, fw) {
  const v = face.vein, h = hosts[face.host] || hosts.granite;
  u.uV1.value.set(v.y0, v.slope, v.amp, v.freq);
  u.uV2.value.set(v.ph, v.hw, v.wa, v.wf);
  u.uV3.value.set(v.wp, 0);
  u.uBand.value.set(ore.band); u.uBand2.value.set(ore.band2); u.uSpeck.value.set(ore.speck);
  u.uMetal.value = ore.metal ? 1 : 0; u.uGlow.value = ore.glow ? 1 : 0;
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
      .replace('#include <common>', '#include <common>\nattribute vec2 aFp; attribute float aCut; attribute float aCrack; attribute float aVein; varying vec2 vFp; varying float vCut; varying float vCrack; varying float vVein;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = aFp; vCut = aCut; vCrack = aCrack; vVein = aVein;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uV1; uniform vec4 uV2; uniform vec2 uV3; uniform vec3 uBand; uniform vec3 uBand2; uniform vec3 uSpeck; uniform float uMetal; uniform float uGlow;
        uniform vec3 uHost; uniform float uHostLook; uniform float uFW; uniform float uFH; uniform vec3 uTint; uniform float uHostMix; uniform float uCrackOn; uniform sampler2D uCrackTex;
        varying vec2 vFp; varying float vCut; varying float vCrack; varying float vVein;
        ` + VEIN_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 fp = vFp;
        // 꼭짓점 색 = 그늘(판 깊이·틈·가장자리). 빛깔을 다 그린 뒤 곱한다
        float ao = 1.0;
        #ifdef USE_COLOR
          ao = max(0.05, vColor.r);
        #endif
        float texL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / ao;
        // 모암 빛깔과 결: 석회암 = 켜(층리), 화강암 = 장석·흑운모 알갱이, 대리암 = 희끄무레한 결
        vec3 hc = uHost * (0.5 + 1.0 * texL);
        if (uHostLook < 0.5) {
          float bed = vn(vec2(fp.x * 1.3, fp.y * 10.0) + 3.0);
          hc *= 0.86 + 0.24 * bed;
          hc *= 1.0 - 0.3 * smoothstep(0.93, 0.985, fract(fp.y * 2.6 + (fbm(fp * 1.7) - 0.5) * 0.5));
        } else if (uHostLook < 1.5) {
          hc = mix(hc, vec3(0.55, 0.47, 0.44) * (0.6 + 0.6 * texL), smoothstep(0.6, 0.75, vn(fp * 90.0)) * 0.35);
          hc = mix(hc, vec3(0.1, 0.1, 0.11), smoothstep(0.78, 0.86, vn(fp * 120.0 + 7.0)) * 0.6);
        } else if (uHostLook > 2.5) {
          // 킴벌라이트: 푸른 회색 바탕에 모난 돌 조각(각력)과 감람석 초록 점
          vec2 bq = fp * 7.0 + (fbm(fp * 2.0) - 0.5) * 1.5;
          hc *= 0.72 + 0.45 * vn(floor(bq)) * (1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.06, edgeDist(bq))));
          hc = mix(hc, vec3(0.32, 0.4, 0.22) * (0.6 + 0.6 * texL), smoothstep(0.82, 0.9, vn(fp * 70.0 + 3.0)) * 0.6);
        } else {
          float mv = abs(sin(fp.x * 3.0 + fp.y * 1.5 + fbm(fp * 2.5) * 7.0));
          hc = mix(hc * 0.62, hc * 1.05, smoothstep(0.0, 0.12, mv));
        }
        // 면 밖 둘레(벽으로 이어지는 곳)는 모암 빛깔을 걷어 둘레 벽과 같은 바위가 되게
        vec2 eo = max(vec2(0.0), max(-fp, fp - vec2(uFW, uFH)));
        diffuseColor.rgb *= uTint;
        diffuseColor.rgb = mix(diffuseColor.rgb, hc * mix(vec3(1.0), uTint, 0.6), uHostMix * (1.0 - smoothstep(0.0, 0.5, length(eo))));
        // 깎인 자리: 풍화된 겉을 벗긴 속살 (조금 밝고 채도가 낮다)
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.08, vCut * 0.5);
        // 광맥 띠 (가장자리는 잡음으로 들쭉날쭉)
        float cy = uV1.x + uV1.y * (fp.x - uFW * 0.5) + uV1.z * sin(uV1.w * fp.x + uV2.x);
        float hw = uV2.y * (1.0 + uV2.z * sin(uV2.w * fp.x + uV3.x));
        float dd = abs(fp.y - cy) + (fbm(fp * 16.0) - 0.5) * hw * 0.45 + (vn(fp * 70.0) - 0.5) * hw * 0.07;
        float vm = clamp((hw - dd) / (hw * 0.07), 0.0, 1.0) * vVein;
        float fresh = clamp(vCut * 2.5, 0.0, 1.0), oxk = uMetal * (1.0 - uGlow);
        // 맥 둘레 모암: 열수에 바랜 띠, 겉에는 녹 얼룩이 맥에서 번져 나온다
        float halo = (1.0 - smoothstep(hw, hw * 1.9, dd)) * (1.0 - vm) * vVein;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.02, halo * 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.18, 0.1) * (0.7 + 0.5 * texL), halo * oxk * (1.0 - fresh) * smoothstep(0.55, 0.75, fbm(fp * 6.0 + 4.0)) * 0.4);
        float sp, vh;
        vec3 vc = veinCol(fp, (fp.y - cy) / hw, vm, texL, uBand, uBand2, uSpeck, 1.0, fresh, oxk, sp, vh);
        float vH = vh * vm;
        diffuseColor.rgb = mix(diffuseColor.rgb, vc, vm);
        // 금: 곡괭이로 친 자리에 갈라진 선
        float cr = (1.0 - smoothstep(0.0, 0.045, edgeDist(fp * 7.0 + 5.0))) * smoothstep(0.08, 0.55, vCrack);
        cr = max(cr, (1.0 - smoothstep(0.0, 0.035, edgeDist(fp * 15.0))) * smoothstep(0.45, 1.0, vCrack) * 0.7);
        if (uCrackOn > 0.5) {
          // 조각 경계까지 거리 그림: 선 굵기를 거리로 그려 확대해도 또렷하다
          vec2 tc = fp / vec2(uFW, uFH);
          vec2 cs = texture2D(uCrackTex, tc).rg;
          float ce = cs.r * 0.008, cw = 0.0007 + 0.0016 * cs.g, caa = max(fwidth(ce) * 0.8, 0.00015);
          cr = cs.g * (1.0 - smoothstep(cw - caa, cw + caa, ce)) * step(0.0, tc.x) * step(tc.x, 1.0) * step(0.0, tc.y) * step(tc.y, 1.0);
          // 금 둘레 그늘 (갈라진 틈 깊이)
          cr = max(cr, cs.g * 0.35 * (1.0 - smoothstep(cw, cw * 3.0, ce)));
        }
        diffuseColor.rgb *= (1.0 - cr * 0.75) * ao;
        float specM = sp * vm;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.9 * uMetal, specM);
        roughnessFactor = mix(roughnessFactor, 0.66, vm * 0.6);   // 깨진 석영 겉은 거칠다(번들거리면 유리 막대처럼 보임)
        roughnessFactor = mix(roughnessFactor, 0.3, specM);`)
      .replace('#include <emissivemap_fragment>', `
        // 광맥 안: 바위 결(법선 그림)을 줄이고 석영의 둥근 굴곡으로 빛을 받는다
        {
          vec3 bN = normalize(mix(normal, nonPerturbedNormal, vm * 0.3));   // 광맥도 바위라 결이 이어진다(매끈한 띠로 보이지 않게)
          vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);
          vec3 R1 = cross(sY, bN), R2 = cross(bN, sX); float bdet = dot(sX, R1);
          vec3 grad = sign(bdet) * (dFdx(vH) * R1 + dFdy(vH) * R2);
          normal = normalize(abs(bdet) * bN - grad);
        }
        #include <emissivemap_fragment>
        totalEmissiveRadiance += uSpeck * specM * uGlow * 0.6 + uBand * vm * uGlow * 0.03;`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
