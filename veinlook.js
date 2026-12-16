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
  // q: 결 좌표(m), across: 띠 가로 위치(-1~1), vm: 띠 안쪽 정도(0~1), texL: 바위 질감 밝기, k: 밝기 배율
  vec3 veinCol(vec2 q, float across, float vm, float texL, vec3 cA, vec3 cB, vec3 cS, float k, out float sp) {
    const vec3 L = vec3(0.3, 0.59, 0.11);
    float lay = vn(vec2(q.x * 3.0, across * 2.2) + 11.0);
    vec3 gangue = vec3(0.29, 0.28, 0.265) * (0.55 + 0.9 * texL) * (0.85 + 0.25 * lay);
    float n1 = fbm(q * 6.0 + 3.0), n2 = fbm(q * 11.0 + 21.0);
    vec3 b1 = mix(vec3(dot(cA, L)), cA, 0.6);
    vec3 b2 = mix(vec3(dot(cB, L)), cB, 0.55) * 0.7;
    vec3 band = mix(gangue, b2 * (0.4 + 0.6 * texL), smoothstep(0.45, 0.62, n2) * 0.85);
    band = mix(band, b1 * (0.45 + 0.6 * texL), smoothstep(0.5, 0.7, n1) * 0.8);
    band = mix(band, vec3(0.36, 0.35, 0.33) * (0.7 + 0.6 * texL), (1.0 - smoothstep(0.0, 0.3, vm)) * step(0.01, vm) * 0.55);
    sp = step(0.8, vn(q * 95.0)) * smoothstep(0.42, 0.62, n2 + 0.08) * step(0.4, vm);
    return mix(band, cS * (0.42 + 0.35 * texL), sp) * k;
  }
`;
