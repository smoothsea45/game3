// sky.js — 하늘·해·달·구름·먼 산·비 (그리기만): 시각(0~24시)과 날씨를 받아 빛·안개·주변광·노출을 정한다
import * as THREE from 'three';

// 시각마다의 빛: 천정, 지평선, 해 둘레, 해(달)빛·세기, 위·아래 주변빛·세기, 안개, 노출, 구름 밝은 쪽·그늘, 어둠
const K = [
  [0, 0x060a16, 0x111a2c, 0x000000, 0x8fa8d8, 0.55, 0x5a6c96, 0x1c1c22, 0.50, 0x0f1626, 1.95, 0x26304a, 0x0c111e, 1],
  [4.6, 0x0a1224, 0x26304a, 0x241822, 0x8fa8d8, 0.45, 0x60729a, 0x1e1e24, 0.50, 0x1a2338, 1.90, 0x35415c, 0x121828, 1],
  [5.8, 0x24406c, 0xb08874, 0xe07848, 0xff9a62, 0.6, 0x8c98b4, 0x443a36, 0.74, 0x7c7680, 1.70, 0xd89a84, 0x4a4c62, 0.55],
  [6.8, 0x4c8ccb, 0xf6d3a8, 0xffa860, 0xffc68c, 2.6, 0xb4c4dc, 0x6e6248, 0.86, 0xd6c4ae, 1.44, 0xffe2c4, 0x8f93b4, 0.10],
  [8.6, 0x3f8ede, 0xc4e4f2, 0xffd9a4, 0xffe4bc, 3.4, 0xbfd2ec, 0x7a7452, 0.80, 0xb6d2e2, 1.24, 0xfffaf0, 0x9fb0d2, 0],
  [12.5, 0x3585dc, 0xbce0f4, 0xffeccc, 0xfff2dc, 3.9, 0xc2d6f0, 0x7e7a56, 0.86, 0xaed0e6, 1.24, 0xffffff, 0xa2b4d6, 0],
  [16, 0x3d86d0, 0xd2e2e2, 0xffd49a, 0xffdfae, 3.5, 0xbecfe8, 0x7c7050, 0.80, 0xbccfd4, 1.26, 0xfff4e2, 0x9ea8c6, 0],
  [18.2, 0x3d68a8, 0xf8c890, 0xff9c50, 0xffac64, 3.2, 0xb6b4cc, 0x755f48, 0.98, 0xd6b490, 1.60, 0xffd6a8, 0x8480a4, 0.06],
  [19.3, 0x24386a, 0xd08060, 0xff6c38, 0xff8850, 1.0, 0x8c8cae, 0x4c3a34, 0.82, 0x8c7070, 1.84, 0xf09a78, 0x4a4462, 0.45],
  [20.4, 0x101a38, 0x4a4258, 0x50282c, 0x8fa8d8, 0.4, 0x64749c, 0x24222a, 0.54, 0x2c2e46, 1.88, 0x545470, 0x1a1e34, 0.95],
  [24, 0x060a16, 0x111a2c, 0x000000, 0x8fa8d8, 0.55, 0x5a6c96, 0x1c1c22, 0.50, 0x0f1626, 1.95, 0x26304a, 0x0c111e, 1],
].map((k) => k.map((v, i) => ([1, 2, 3, 4, 6, 7, 9, 11, 12].includes(i) ? new THREE.Color(v) : v)));
const NAMES = ['h', 'zen', 'hor', 'glow', 'sun', 'si', 'hs', 'hg', 'hi', 'fog', 'ex', 'cl', 'cd', 'dark'];
const lerp = (a, b, t) => a + (b - a) * t;

function noiseTex() {
  // 이어 붙는 부드러운 잡음 (R 값)
  const S = 256, d = new Uint8Array(S * S), g = new Float32Array(S * S); let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < g.length; i++) g[i] = rnd(); for (let i = 0; i < g.length; i++) d[i] = g[i] * 255;
  const t = new THREE.DataTexture(d, S, S, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function createSky({ renderer, MOBILE, manager }) {
  const L = {}; for (const [i, n] of NAMES.entries()) L[n] = K[0][i] && K[0][i].isColor ? K[0][i].clone() : K[0][i];
  const U = {
    uN: { value: noiseTex() }, uT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, zen: { value: L.zen }, hor: { value: L.hor }, glow: { value: L.glow }, sunC: { value: L.sun }, cl: { value: L.cl }, cd: { value: L.cd },
    mnt: { value: new THREE.Color() }, gnd: { value: new THREE.Color() }, night: { value: 0 }, cover: { value: 0.4 }, gray: { value: 0 }, haze: { value: 0 }, disc: { value: 1 },
  };
  // part 0 = 하늘과 산을 한 번에(반사 그림을 구울 때), 1 = 하늘만, 2 = 먼 산만(뭉게구름 앞에 겹친다)
  const skyMat = (part) => new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false, defines: { PART: part }, ...(part === 2 ? { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {}),
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D uN; uniform float uT, night, cover, gray, haze, disc; uniform vec3 uSun, uMoon, zen, hor, glow, sunC, cl, cd, mnt, gnd;
      float n2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return texture2D(uN, (i + f + 0.5) / 256.0).r; }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < ${MOBILE ? 4 : 5}; i++) { s += a * n2(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 11.3; a *= 0.5; } return s; }
      float rdg(vec2 p, int n) { float s = 0.0, a = 0.55, w = 1.0; for (int i = 0; i < 5; i++) { if (i >= n) break; float k = 1.0 - abs(n2(p) * 2.0 - 1.0); k *= k; s += a * k * w; w = min(1.0, k * 1.7); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 7.3; a *= 0.48; } return s; }      // 능선: 잡음이 꺾이는 자리가 날이 된다
      float hs(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vD); float y = d.y, e = clamp(y, 0.0, 1.0), s = max(dot(d, uSun), 0.0), A = 0.0;
        #if PART == 2
          if (y > 0.34) discard;
        #endif
        vec3 g0 = glow * (1.0 - gray * 0.85), col = mix(hor, zen, pow(e, 0.44));
        col += g0 * (pow(s, 5.0) * 0.22 + pow(s, 36.0) * 0.5) * smoothstep(-0.12, 0.10, uSun.y + 0.08);
        #if PART != 2
        if (night > 0.02 && y > 0.0) {      // 별·은하수·달
          vec3 q = d * 210.0, c = floor(q); float r = hs(c), tw = 0.7 + 0.3 * sin(uT * (2.0 + r * 5.0) + r * 60.0); float st = step(0.9935, r) * (1.0 - smoothstep(0.05, 0.62, length(fract(q) - 0.5))) * tw;
          float mw = (1.0 - smoothstep(0.0, 0.32, abs(dot(d, normalize(vec3(0.62, 0.30, -0.72)))))) * fbm(d.xz * 9.0 + d.y * 4.0);
          col += night * (1.0 - gray) * smoothstep(0.0, 0.25, y) * (vec3(0.85, 0.92, 1.1) * st * (0.35 + 1.6 * fract(r * 911.0)) + vec3(0.10, 0.12, 0.19) * mw * 0.55);
          // 오로라: 아랫단이 또렷한 빛의 장막 셋이 북쪽 하늘에서 너울거린다
          if (d.z < 0.35) { float az = d.x / max(0.25, length(d.xz)) * 1.4; vec3 au = vec3(0.0); for (int k = 0; k < 3; k++) { float f = float(k), b0 = 0.20 + f * 0.10 + 0.075 * sin(az * (2.3 - f * 0.4) + f * 2.1 + uT * 0.021) + 0.035 * sin(az * 6.1 - uT * 0.034 + f * 4.0), h0 = y - b0; float v = smoothstep(-0.012, 0.022, h0) * exp(-max(h0, 0.0) * (6.5 - f)), ry = 0.30 + 0.85 * n2(vec2(az * 34.0 + f * 9.0 + h0 * 3.0, uT * 0.22 + f * 7.0)); ry *= smoothstep(0.22, 0.72, n2(vec2(az * 3.1 + f * 5.3 + uT * 0.012, f * 3.7 + uT * 0.02))); au += v * ry * mix(vec3(0.06, 0.62, 0.42), vec3(0.36, 0.20, 0.78), smoothstep(0.02, 0.24, h0)); }
            col += night * (1.0 - gray) * au * 0.85 * (1.0 - smoothstep(-0.25, 0.35, d.z)); }
          // 남쪽 하늘의 달 (밤빛은 여기서 온다)
          float m = dot(d, uMoon), mr = acos(clamp(m, -1.0, 1.0)); vec3 mt = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0))); vec2 mp = vec2(dot(d, mt), dot(d, cross(mt, uMoon))) / 0.042;
          float face = 1.0 - smoothstep(0.0405, 0.0420, mr), sh = 0.72 + 0.28 * smoothstep(0.30, 0.62, fbm(mp * 1.7 + 4.0)); col = mix(col, vec3(1.25, 1.22, 1.12) * sh, face * (1.0 - gray * 0.92) * disc);
          col += night * vec3(0.30, 0.36, 0.50) * (pow(max(m, 0.0), 200.0) * 0.45 + pow(max(m, 0.0), 24.0) * 0.10) * (1.0 - gray * 0.7);
        }
        {      // 북쪽 하늘의 큰 달과 작은 붉은 달: 낮에도 옅게 걸려 있다
          const vec3 M1 = vec3(-0.3995, 0.4040, -0.8230), M2 = vec3(-0.2380, 0.4980, -0.8339); float c1 = dot(d, M1), vis = mix(0.30, 1.0, night) * (1.0 - gray) * disc;
          if (c1 > 0.94) { vec3 t1 = normalize(cross(M1, vec3(0.0, 1.0, 0.0))), v1 = cross(t1, M1); vec2 q1 = vec2(dot(d, t1), dot(d, v1)) / 0.105; float r1 = length(q1), z1 = sqrt(max(0.0, 1.0 - min(1.0, r1 * r1))), l1 = smoothstep(-0.10, 0.55, q1.x * 0.62 + q1.y * 0.34 + z1 * 0.42), a1 = 1.0 - smoothstep(0.985, 1.0, r1); vec3 k1 = vec3(0.86, 0.90, 1.04) * (0.70 + 0.34 * smoothstep(0.32, 0.60, fbm(q1 * 1.9 + 7.0)) - 0.16 * smoothstep(0.55, 0.70, fbm(q1 * 4.2 + 2.0)));
            col = mix(col, k1 * l1 * 0.92 + col * (1.0 - l1), a1 * vis); vec2 q2 = vec2(dot(d - M2, t1), dot(d - M2, v1)) / 0.026; float r2 = length(q2), l2 = smoothstep(-0.15, 0.5, q2.x * 0.62 + q2.y * 0.34 + sqrt(max(0.0, 1.0 - min(1.0, r2 * r2))) * 0.42); col = mix(col, vec3(1.0, 0.60, 0.46) * l2 + col * (1.0 - l2), (1.0 - smoothstep(0.94, 1.0, r2)) * vis); }
          col += night * (1.0 - gray) * vec3(0.20, 0.26, 0.42) * pow(max(c1, 0.0), 40.0) * 0.16;
        }
        col += sunC * smoothstep(0.99962, 0.99985, s) * 9.0 * (1.0 - gray) * disc * step(0.0, y);
        if (y > 0.004) {      // 구름: 해 쪽 두께를 재어 밝은 쪽과 그늘을 가른다
          vec2 p = d.xz / (y + 0.16) * 1.05 + vec2(uT * 0.0045, uT * 0.0016); float a = fbm(p * 1.15), b = fbm(p * 3.6 + 5.0), n = a * 0.80 + b * 0.28, th = 0.86 - cover * 0.56;
          float c = smoothstep(th, th + 0.20, n), a2 = fbm(p * 1.15 + uSun.xz * 0.20) * 0.80 + b * 0.28, lit = clamp(0.62 + (n - a2) * 3.4 - max(0.0, n - th - 0.18) * 1.1, 0.0, 1.0);
          vec3 cc = mix(cd, cl, lit * (1.0 - gray * 0.65)); cc += g0 * pow(s, 7.0) * 0.42 * (1.0 - c * 0.45); col = mix(col, cc, c * smoothstep(0.01, 0.20, y) * mix(0.34, 0.94, gray));
        }
        #endif
        #if PART != 1
        // 먼 산: 앞산부터 그려 가린 뒷산은 셈하지 않는다. 뒤로 갈수록 안개빛에 묻히고, 가장 먼 높은 봉우리엔 골을 따라 눈이 남아 있다
        if (y < 0.34) {
          vec2 a = normalize(d.xz + 1e-5), st = uSun.xz - a * dot(uSun.xz, a); st /= max(length(st), 0.05); vec3 mc = vec3(0.0); float T = 1.0, face = clamp(0.62 - 0.38 * dot(a, normalize(uSun.xz + 1e-5)), 0.0, 1.0);      // 해를 등지고 보는 산일수록 밝다
          for (int i = 2; i >= 0; i--) {
            if (T < 0.01) break;
            float f = float(i), en = 0.34 + 0.86 * smoothstep(0.24, 0.72, fbm(a * (1.5 + f * 0.7) + f * 17.0)), r = rdg(a * (3.1 + f * 2.0) + f * 9.0, ${MOBILE ? 4 : 5});
            float h = (0.250 - f * 0.078) * en * mix(0.42 + 0.72 * r, 0.62 + 0.36 * r, f * 0.42) + n2(a * (150.0 + f * 90.0)) * 0.0024 * f, in_ = 1.0 - smoothstep(h - 0.0022, h + 0.0022, y); if (in_ < 0.004) continue;
            // 산비탈: 능선과 골 (위로 갈수록 좁아지게 자리를 당긴다), 해 쪽 비탈이 밝다
            float z = 11.0 + f * 7.0; vec2 q = a * (z - (h - y) * z * 1.5) + f * 5.0; float r0 = rdg(q, 3), r1 = rdg(q + st * 0.10, 3), lit = clamp(0.50 + (r0 - r1) * 2.6, 0.0, 1.0);
            vec3 b = mnt * (0.62 + 0.62 * lit * face + 0.20 * n2(q * 9.0));
            if (i < 2) { float up = y / 0.25 + (r0 - 0.5) * 0.20; b = mix(b, mnt.ggg * vec3(1.55, 1.50, 1.46) * (0.50 + 0.80 * lit * face), smoothstep(0.34, 0.52, up)); if (i == 0) b = mix(b, mnt.ggg * vec3(4.3, 4.5, 4.9) * (0.56 + 0.50 * lit * face), smoothstep(0.46, 0.62, up + (0.5 - lit) * 0.16) * smoothstep(0.30, 0.52, r0 + 0.12)); }
            b = mix(b * (1.0 - f * 0.20), mix(hor, zen, 0.12), clamp(0.76 - f * 0.25 + haze * 0.4 - y * 0.5, 0.0, 1.0));
            mc += T * in_ * b; T *= 1.0 - in_;
          }
          col = PART == 2 ? mc / max(1.0 - T, 1e-3) : col * T + mc; A = 1.0 - T;
        }
        #endif
        float gk = 1.0 - smoothstep(-0.10, 0.0, y); col = mix(col, gnd, gk); gl_FragColor = vec4(col, PART == 2 ? max(A, gk) : 1.0);
        #if PART == 2
          if (gl_FragColor.a < 0.004) discard;
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mat = skyMat(0), root = new THREE.Group(), layer = (geo, m, order) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; q.renderOrder = order; q.userData.noAO = true; q.matrixAutoUpdate = false; root.add(q); return q; };
  layer(new THREE.SphereGeometry(1, 40, 28), skyMat(1), 900); layer(new THREE.CylinderGeometry(1, 1, 1.8, 48, 1, true).translate(0, -0.48, 0), skyMat(2), 902);
  // ---- 뭉게구름: 지평선 둘레에 선 손그림 구름(assets/tex/p_clouds.webp, 4×2칸). 빛깔은 시각을 따르고, 아주 천천히 흘러간다 ----
  {
    const N = 15, src = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.setIndex(src.index); g.setAttribute('position', src.attributes.position); g.setAttribute('uv', src.attributes.uv); g.instanceCount = N;
    const A = new Float32Array(N * 4), D = new Float32Array(N * 4); let s = 77; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const L0 = []; for (let i = 0; i < N; i++) { const big = i % 3 === 0; L0.push({ a: (i + 0.5 + (rnd() - 0.5) * 0.7) / N * 6.2832, e: big ? 0.045 + rnd() * 0.05 : 0.10 + rnd() * 0.20, w: big ? 0.62 + rnd() * 0.24 : 0.24 + rnd() * 0.20, cell: (i * 3 + (big ? 0 : 1)) % 8, f: rnd() < 0.5 ? -1 : 1, th: big ? 0.1 + rnd() * 0.3 : 0.25 + rnd() * 0.6 }); }
    L0.sort((p, q) => p.e - q.e).forEach((c, i) => { A.set([c.a, c.e, c.w, c.w * 0.92], i * 4); D.set([c.cell % 4, 1 - Math.floor(c.cell / 4), c.f, c.th], i * 4); });
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(D, 4));
    const map = new THREE.TextureLoader(manager).load(new URL('./assets/tex/p_clouds.webp', import.meta.url).href); map.anisotropy = 4;
    layer(g, new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: map } }, side: THREE.DoubleSide, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aA, aD; uniform float uT; uniform vec3 uSun; varying vec2 vU; varying vec3 vL; varying vec3 vD;
        void main() { float a = aA.x + uT * 0.0011 * (0.6 + aD.w); vec3 o = vec3(cos(a), 0.0, sin(a)), r = vec3(-sin(a), 0.0, cos(a)), u = vec3(0.0, 1.0, 0.0); vec3 p = o + r * position.x * aA.z + u * (aA.y + (position.y + 0.36) * aA.w);
          vU = (aD.xy + vec2(aD.z > 0.0 ? uv.x : 1.0 - uv.x, uv.y)) * vec2(0.25, 0.5); vD = p; vL = vec3(dot(uSun, r) * aD.z, max(uSun.y, 0.0), aD.w); vec4 q = projectionMatrix * vec4(mat3(modelViewMatrix) * p, 1.0); gl_Position = q.xyww; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 cl, cd, zen, hor, glow, uSun; uniform float cover, gray, night, haze; varying vec2 vU; varying vec3 vL; varying vec3 vD;
        void main() { vec4 t = texture2D(map, vU); vec3 d = normalize(vD); float s = max(dot(d, uSun), 0.0);
          float th = vL.z, on = smoothstep(th - 0.22, th + 0.10, cover * 1.5 - 0.05), al = smoothstep((1.0 - on) * 0.80 + 0.01, 1.0 - 0.30 * on, t.a) * (1.0 - gray * 0.55); if (al < 0.01) discard;
          float k = t.r * (0.72 + 0.28 * vL.y) + (t.g - 0.5) * vL.x * 0.75, lit = smoothstep(0.40, 0.56, k) * 0.55 + smoothstep(0.60, 0.80, k) * 0.45;      // 세 겹으로 나뉘는 빛
          vec3 sh = mix(cd, mix(zen, cl, 0.55), 0.45) * (0.96 + 0.10 * t.r), c = mix(sh, cl * 1.03, lit * (1.0 - gray * 0.5)); c += glow * (1.0 - gray) * (pow(s, 6.0) * 0.30 + pow(s, 20.0) * 0.5) * (1.0 - t.b * 0.6);
          c = mix(c, hor, clamp(0.55 - d.y * 2.6 + haze * 0.3, 0.0, 0.75)); gl_FragColor = vec4(c, al);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), 901);
  }

  // ---- 비: 카메라 둘레 상자 안을 떨어지는 빗줄기 ----
  const NR = MOBILE ? 700 : 1700, rp = new Float32Array(NR * 6), rs = new Float32Array(NR * 4); for (let i = 0; i < NR; i++) { const x = Math.random(), y = Math.random(), z = Math.random(), v = Math.random(); for (let j = 0; j < 2; j++) { rp.set([x, y, z], (i * 2 + j) * 3); rs.set([v, j], (i * 2 + j) * 2); } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aS', new THREE.BufferAttribute(rs, 2));
  const RU = { uT: U.uT, uC: { value: new THREE.Vector3() }, k: { value: 0 }, c: { value: new THREE.Color(0x9fb0c4) } };
  const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ uniforms: RU, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec2 aS; uniform float uT; uniform vec3 uC; varying float vA; void main() { vec3 B = vec3(13.0, 8.0, 13.0); vec3 p = position * B; p.y -= uT * (9.0 + aS.x * 4.0); p.x += uT * 0.8; p = mod(p - uC, B) - B * 0.5 + uC; p.y += aS.y * (0.26 + aS.x * 0.14); p.x -= aS.y * 0.03; vA = (0.35 + 0.65 * aS.x) * (1.0 - aS.y * 0.7) * smoothstep(0.3, 1.2, length(p - uC)) * step(0.02, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'uniform float k; uniform vec3 c; varying float vA; void main() { gl_FragColor = vec4(c, vA * k * 0.42); }' }));
  rain.frustumCulled = false; rain.visible = false; rain.userData.noAO = true; root.add(rain);
  // ---- 떠다니는 티끌(낮)과 반딧불(밤) ----
  const NM = MOBILE ? 60 : 130, mp = new Float32Array(NM * 3), ms = new Float32Array(NM); for (let i = 0; i < NM; i++) { mp.set([Math.random(), Math.random(), Math.random()], i * 3); ms[i] = Math.random(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('aS', new THREE.BufferAttribute(ms, 1)); const MU = { uT: U.uT, uC: RU.uC, day: { value: 1 }, fly: { value: 0 }, px: { value: 1 } };
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({ uniforms: MU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float aS; uniform float uT, day, fly, px; uniform vec3 uC; varying vec4 vC; varying float vF; void main() { vec3 B = vec3(12.0, 3.0, 12.0), p = position * B; float t = uT * (0.10 + aS * 0.16) + aS * 40.0; p += vec3(sin(t * 1.7) * 0.9 + uT * 0.10, sin(t * 1.1 + 2.0) * 0.4, cos(t * 1.3) * 0.9); p.xz = mod(p.xz - uC.xz, B.xz) - B.xz * 0.5 + uC.xz; p.y = 0.15 + mod(p.y, 2.4); float bl = pow(max(0.0, sin(uT * (0.9 + aS) + aS * 50.0)), 5.0); vec4 v = viewMatrix * vec4(p, 1.0); float d = -v.z; vC = mix(vec4(1.0, 0.92, 0.74, 0.16 * day), vec4(0.75, 1.0, 0.32, bl * 1.3), step(0.001, fly) * step(aS, fly * 0.55)); if (fly > 0.0 && aS > fly * 0.55) vC.a *= day; float fl = step(0.001, fly) * step(aS, fly * 0.55); vC.a *= mix(smoothstep(0.35, 1.2, d), smoothstep(1.3, 2.6, d), fl) * (1.0 - smoothstep(4.0, 7.0, d)); vF = fl; gl_PointSize = px * mix(3.2, 7.5, fl) / max(d, 0.4) * 2.2; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec4 vC; varying float vF; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, k = max(0.0, 1.0 - r), core = (1.0 - smoothstep(0.16, 0.34, r)); gl_FragColor = vec4(mix(vC.rgb, vec3(0.95, 1.0, 0.72), core * vF), vC.a * mix((1.0 - smoothstep(0.1, 1.0, r)), core + k * k * k * 0.35, vF)); }' }));
  motes.frustumCulled = false; motes.userData.noAO = true; root.add(motes);

  // ---- 주변광 그림(반사·환경): 2시간마다 한 장씩, 처음 쓸 때 굽는다 ----
  const pm = new THREE.PMREMGenerator(renderer), envs = new Map(), es = new THREE.Scene(); let envKey = '', envTex = null; const probe = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat); probe.frustumCulled = false; es.add(probe);
  // (천정의 푸른빛은 덜어 낸다: 눈은 그늘의 푸른빛에 적응한다). 한 번 구운 것은 쥐고 있다가 다시 쓴다
  function bakeEnv(key) {
    if (envs.has(key)) return envs.get(key); const d0 = U.disc.value, z0 = L.zen.clone(), l0 = L.zen.r * 0.3 + L.zen.g * 0.59 + L.zen.b * 0.11; U.disc.value = 0; L.zen.lerp(gr.setRGB(l0 * 1.12, l0 * 1.08, l0), 0.45); const rt = pm.fromScene(es, 0.03, 0.1, 10); U.disc.value = d0; L.zen.copy(z0); envs.set(key, rt);
    if (envs.size > 14) { const old = envs.keys().next().value; if (old !== key) { envs.get(old).dispose(); envs.delete(old); } } return rt;
  }
  const S = { root, L, rainK: 0, wet: 0, sunDir: new THREE.Vector3(), key: new THREE.Vector3(), env: null, dark: 0 };
  const a0 = new THREE.Color(), gr = new THREE.Color();
  /** 시각 h(0~24), 날씨 w = { cover, rain, mist } → 빛 값을 갱신한다 */
  S.update = (dt, h, w = {}, cam = null) => {
    h = ((h % 24) + 24) % 24; U.uT.value += dt; let i = 0; while (i < K.length - 2 && K[i + 1][0] <= h) i++; const A = K[i], B = K[i + 1], t = Math.min(1, Math.max(0, (h - A[0]) / (B[0] - A[0]))), u = t * t * (3 - 2 * t);
    for (const [j, n] of NAMES.entries()) { if (A[j].isColor) L[n].copy(A[j]).lerp(B[j], u); else L[n] = lerp(A[j], B[j], u); }
    // 흐림: 잿빛으로 가라앉고 해가 흐려진다
    const cov = w.cover ?? 0.35, g = Math.min(1, Math.max(0, (cov - 0.62) / 0.3)), mist = w.mist || 0; S.rainK += ((w.rain || 0) - S.rainK) * Math.min(1, dt * 0.6); S.wet += ((w.rain ? 1 : 0) - S.wet) * Math.min(1, dt * (w.rain ? 0.12 : 0.02)); U.gray.value = g; U.cover.value = cov;
    const mute = (c, k, m = 1) => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; gr.setRGB(l * 0.96, l, l * 1.05); c.lerp(gr, k).multiplyScalar(m); };
    mute(L.zen, g * 0.8, 1 + g * 0.9); mute(L.hor, g * 0.75, 1 - g * 0.18); mute(L.fog, g * 0.7, 1 - g * 0.12); mute(L.cl, g * 0.7, 1 - g * 0.34); mute(L.cd, g * 0.5, 1 - g * 0.18); mute(L.sun, g * 0.6); mute(L.hs, g * 0.5); L.si *= 1 - g * 0.78; L.hi *= 1 + g * 0.80; L.ex *= 1 + g * 0.10; L.hi *= 1.75; L.fogD = 0.0085 + g * 0.006 + (w.rain || 0) * 0.008 + mist * 0.050; L.fog.lerp(L.hor, 0.35);
    // 해·달 자리: 동(+x)에서 떠 남(+z)을 지나 서(-x)로
    const a = (h - 6) / 12.8 * Math.PI, sd = S.sunDir.set(Math.cos(a), Math.sin(a) * 1.05, 0.42 + 0.35 * Math.sin(a)).normalize(); U.uSun.value.copy(sd); const b = ((h + 24 - 19) % 24) / 11.5 * Math.PI, md = U.uMoon.value.set(Math.cos(b) * 0.9, Math.sin(b) * 0.85 + 0.12, 0.5).normalize();
    const day = sd.y > 0.0 && h > 5.6 && h < 19.6; S.key.copy(day ? sd : md); if (S.key.y < 0.16) { S.key.y = 0.16; S.key.normalize(); } if (!day && md.y < 0.05) L.si *= 0.3; S.dark = L.dark; S.night = !day;
    U.night.value = L.dark; U.haze.value = Math.min(1, mist + g * 0.4); a0.copy(L.hs).multiplyScalar(L.hi * 0.5).add(gr.copy(L.sun).multiplyScalar(L.si * 0.20)); U.mnt.value.setRGB(0.115, 0.150, 0.110).multiply(a0).multiplyScalar(1.6); U.gnd.value.setRGB(0.17, 0.155, 0.11).multiply(a0);
    // 반사 그림
    const q = Math.round(h / 1.5) % 16, ek = `${q}:${g > 0.5 ? 1 : 0}`; if (ek !== envKey) { envKey = ek; envTex = bakeEnv(ek).texture; } S.env = envTex;
    rain.visible = S.rainK > 0.02; RU.k.value = S.rainK * (0.45 + 0.55 * (1 - L.dark)); if (cam) RU.uC.value.copy(cam.position); MU.day.value = (1 - L.dark) * (1 - g) * (sd.y > 0 ? 1 : 0); MU.fly.value = w.fly && L.dark > 0.6 && !w.rain ? w.fly : 0; MU.px.value = renderer.getPixelRatio() * 2;
    return S;
  };
  return S;
}
