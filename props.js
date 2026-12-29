// props.js — 작은 세간 (그리기만): 통·양동이·궤짝·등불·화톳불 자리. 집과 같은 칠한 나무·쇠로 빚는다
// 단위 미터, 밑바닥 y = 0. 한 번 빚은 도형을 여러 곳에서 나눠 쓴다 (geometry.userData.keep)
import * as THREE from 'three';
import { rng } from './world.mjs';

export function createProps({ mesh, W, B, track, kit, MOBILE }) {
  const { M, pebble, gilt } = kit, TAU = Math.PI * 2;
  const iron = () => W('metal', 0x6e6a66, 1.6, { metalness: 0.30, roughness: 0.66 });
  /** 점·그림 자리·번호를 모아 도형으로. n을 주면 그 법선을, 안 주면 면에서 잰 법선을 쓴다 */
  class Geo {
    constructor() { this.P = []; this.N = []; this.U = []; this.I = []; }
    v(x, y, z, u = 0, w = 0, n = null) { this.P.push(x, y, z); this.U.push(u, w); if (n) this.N.push(...n); return this.P.length / 3 - 1; }
    grid(a, cols, rows, flip = false) { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = a + j * (cols + 1) + i, q = p + cols + 1; flip ? this.I.push(p, q, p + 1, p + 1, q, q + 1) : this.I.push(p, p + 1, q, p + 1, q + 1, q); } }
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); if (this.N.length === this.P.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); else g.computeVertexNormals(); g.userData.grain = 'own'; return g; }
  }
  const put = (g, geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = mesh(geo, mat, x, y, z, cast); geo.userData.keep = true; g.add(m); return m; };
  // 널쪽(통널)을 둘러 세운다: 널마다 모서리가 살짝 패여 이음매가 보이고, 빛깔·결 자리가 다르다. R(t): 높이 몫 t에서의 반지름, tones: 널 빛깔들
  function staves(g, n, H, R, rows, tones, seed, { y0 = 0, tall = null } = {}) {
    const r = rng(seed), sets = tones.map(() => new Geo());
    for (let k = 0; k < n; k++) {
      const G = sets[Math.floor(r() * sets.length) % sets.length], a0 = k / n * TAU, da = TAU / n, u0 = r(), v0 = r(), out = 1 + (r() - 0.5) * 0.010, b = G.P.length / 3, top = tall ? tall(k) : 0;
      for (let j = 0; j <= rows; j++) {
        const t = j / rows, rr = R(t), y = y0 + (H + (j === rows ? top : 0)) * t, e = 0.004, sl = (R(Math.min(1, t + 0.01)) - R(Math.max(0, t - 0.01))) / (0.02 * H);
        for (const [q, d, tilt] of [[0, 0.012, -0.75], [0.085, 0, -0.14], [0.915, 0, 0.14], [1, 0.012, 0.75]]) { const a = a0 + da * q, c = Math.cos(a), s = Math.sin(a), nx = c - s * tilt, nz = s + c * tilt, l = Math.hypot(nx, nz, sl) || 1, R1 = (d ? rr - d : rr * out) - e; G.v(c * R1, y, s * R1, u0 + q * rr * da * 1.15, v0 + y * 0.92, [nx / l, -sl / l, nz / l]); }
      }
      G.grid(b, 3, rows, true);
    }
    sets.forEach((G, i) => { if (G.I.length) put(g, G.geo(), M.beam(tones[i])); });
  }
  // 고리 띠: 겉면 + 위아래 턱
  function hoop(G, y, h, r0, r1, seg, th = 0.007) {
    const row = (list) => { const b = G.P.length / 3; for (const [r, yy, up] of list) for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; G.v(Math.cos(a) * r, yy, Math.sin(a) * r, 0, 0, up ? [0, up, 0] : [Math.cos(a), 0, Math.sin(a)]); } G.grid(b, seg, list.length - 1, true); };
    row([[r0 + th, y, 0], [r1 + th, y + h, 0]]); row([[r1 + th, y + h, 1], [r1 - 0.002, y + h, 1]]); row([[r0 - 0.002, y, -1], [r0 + th, y, -1]]);
  }
  const disc = (R, seg, y, up = 1, k = 1.0) => { const G = new Geo(), c = G.v(0, y, 0, 0.31, 0.12, [0, up, 0]); for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R; G.v(x, y, z, 0.31 + x * k, 0.12 + z * k, [0, up, 0]); } for (let i = 0; i < seg; i++) up > 0 ? G.I.push(c, c + 2 + i, c + 1 + i) : G.I.push(c, c + 1 + i, c + 2 + i); return G.geo(); };
  const band = (rows, seg, inside = false) => { const G = new Geo(); rows.forEach(([r, y, ny = 0]) => { for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = inside ? -1 : 1, l = Math.hypot(1, ny); G.v(Math.cos(a) * r, y, Math.sin(a) * r, i / seg * r * 6, y * 0.92, ny > 5 ? [0, 1, 0] : [Math.cos(a) * s / l, ny / l, Math.sin(a) * s / l]); } }); G.grid(0, seg, rows.length - 1, !inside); return G.geo(); };

  const make = {
    // 술통: 배가 부른 통널 열여섯, 쇠띠 넷, 움푹 들어앉은 뚜껑과 마개
    barrel() {
      const g = new THREE.Group(), H = 0.87, S = MOBILE ? 16 : 22, R = (t) => 0.302 + 0.066 * Math.pow(Math.max(0, 1 - (2 * t - 1) * (2 * t - 1)), 0.85), G = new Geo();
      staves(g, 16, H, R, MOBILE ? 5 : 7, [0xb07a48, 0x9c6a40, 0xc08a56], 5);
      for (const [a, h] of [[0.035, 0.052], [0.225, 0.046], [0.722, 0.046], [0.905, 0.052]]) { const b = a + h / H; hoop(G, a * H, h, R(a), R(b), S); const p = 0.7 + a * 3; for (const q of [-0.05, 0.05]) { const m = R(a + h / H / 2) + 0.007, c = G.v(Math.cos(p + q) * (m + 0.006), a * H + h / 2, Math.sin(p + q) * (m + 0.006), 0, 0, [Math.cos(p), 0, Math.sin(p)]); for (let i = 0; i <= 5; i++) { const e = i / 5 * TAU, w = p + q + Math.cos(e) * 0.030; G.v(Math.cos(w) * m, a * H + h / 2 + Math.sin(e) * 0.0105, Math.sin(w) * m, 0, 0, [Math.cos(p - Math.cos(e) * 0.9), Math.sin(e) * 0.7, Math.sin(p - Math.cos(e) * 0.9)]); } for (let i = 0; i < 5; i++) G.I.push(c, c + 2 + i, c + 1 + i); } }
      put(g, G.geo(), iron());
      put(g, band([[0.298, H, 9], [0.274, H, 9]], 16), M.beam(0xc49a68)); put(g, band([[0.274, H - 0.045], [0.274, H]], 16, true), M.beam(0x7a5636)); put(g, disc(0.276, 16, H - 0.043), M.plank(0xb88a5a));
      const bung = put(g, new THREE.CylinderGeometry(0.024, 0.028, 0.045, 8), M.beam(0xd8b080), 0, H * 0.5, 0.374); bung.rotation.x = Math.PI / 2; return g;
    },
    // 양동이: 위가 벌어진 통널 열둘, 마주 선 두 널이 귀가 되어 쇠 손잡이를 문다
    bucket() {
      const g = new THREE.Group(), H = 0.315, R = (t) => 0.132 + 0.040 * t, G = new Geo(), S = MOBILE ? 14 : 18;
      staves(g, 12, H, R, 2, [0xa87848, 0x966640, 0xb88654], 9, { tall: (k) => (k === 0 || k === 6 ? 0.045 : (k % 3) * 0.003) });
      hoop(G, 0.045, 0.026, R(0.14), R(0.22), S, 0.005); hoop(G, 0.215, 0.026, R(0.68), R(0.76), S, 0.005); put(g, G.geo(), iron());
      put(g, band([[0.112, 0.03], [0.156, H - 0.002]], 12, true), M.beam(0x6e4c30)); put(g, band([[0.170, H - 0.002, 9], [0.155, H - 0.002, 9]], 12), M.beam(0xc49a68)); put(g, disc(0.114, 12, 0.032), M.plank(0x7a5636));
      // 귀는 0번·6번 널 가운데(+x·-x 쪽으로 15도)
      const a = Math.PI / 12, P = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI, x = Math.cos(t) * 0.176, y = H + 0.018 + Math.sin(t) * 0.205; P.push(new THREE.Vector3(x * Math.cos(a), y, x * Math.sin(a))); }
      put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 12, 0.0055, 5), iron()); const grip = put(g, new THREE.CylinderGeometry(0.0125, 0.0125, 0.095, 7), M.beam(0xc49a68), 0, H + 0.223, 0); grip.rotation.set(0, -a, Math.PI / 2, 'YXZ'); return g;
    },
    // 궤짝: 널을 대고 모서리마다 각재를 둘렀다. 앞뒤엔 빗장, 뚜껑엔 가로대 둘
    crate() {
      const g = new THREE.Group(), w = 0.78, h = 0.55, d = 0.56, e = 0.062, bm = M.beam(0xa9784a), bm2 = M.beam(0xbe8c58), box = (a, b, c, m, x, y, z) => put(g, new THREE.BoxGeometry(a, b, c), m, x, y, z);
      const Q = new Geo(), X = w / 2 - 0.015, Z = d / 2 - 0.015, Y = h - 0.004, face = (P, n, u0, a, b) => { const k = Q.P.length / 3, [ax] = a, by = b[1]; P.forEach((p, i) => Q.v(...p, u0 + (i === 1 || i === 2 ? ax : 0) * 0.72, 0.06 + (i > 1 ? by : 0) * 0.72, n)); Q.I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      for (const q of [1, -1]) { face([[-X * q, 0.01, Z * q], [X * q, 0.01, Z * q], [X * q, Y, Z * q], [-X * q, Y, Z * q]], [0, 0, q], q * 0.3, [w, 0], [0, h]); face([[X * q, 0.01, Z * q], [X * q, 0.01, -Z * q], [X * q, Y, -Z * q], [X * q, Y, Z * q]], [q, 0, 0], q * 0.17 + 0.5, [d, 0], [0, h]); }
      face([[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]], [0, 1, 0], 0.8, [w, 0], [0, d]); put(g, Q.geo(), M.plank(0xb48556));
      for (const x of [-1, 1]) for (const z of [-1, 1]) box(e, h, e, bm, x * (w - e) / 2, h / 2, z * (d - e) / 2);
      for (const z of [-1, 1]) { for (const y of [e / 2, h - e / 2]) box(w - e * 2 + 0.002, e, e * 0.8, bm2, 0, y, z * (d - e * 0.8) / 2); const L = Math.hypot(w - e * 2, h - e * 2), q = box(L + 0.01, e * 0.86, e * 0.52, bm, 0, h / 2, z * (d - e * 0.72) / 2); q.rotation.z = z * Math.atan2(h - e * 2, w - e * 2); }
      for (const x of [-1, 1]) for (const y of [e / 2, h - e / 2]) box(e * 0.8, e, d - e * 2 + 0.002, bm2, x * (w - e * 0.8) / 2, y, 0);
      for (const x of [-1, 1]) box(e * 1.05, 0.020, d - 0.05, bm, x * w * 0.27, h + 0.002, 0);
      const G = new Geo(); for (const z of [-1, 1]) for (const x of [-1, 1]) for (const y of [e / 2, h - e / 2]) { const X = x * (w - e) / 2, Z = z * (d / 2 + 0.004), c = G.v(X, y, Z + z * 0.003, 0, 0, [0, 0, z]); for (let i = 0; i <= 5; i++) { const t = i / 5 * TAU; G.v(X + Math.cos(t) * 0.011, y + Math.sin(t) * 0.011, Z - z * 0.004, 0, 0, [Math.cos(t) * 0.7, Math.sin(t) * 0.7, z * 0.7]); } for (let i = 0; i < 5; i++) z > 0 ? G.I.push(c, c + 1 + i, c + 2 + i) : G.I.push(c, c + 2 + i, c + 1 + i); } put(g, G.geo(), iron()); return g;
    },
    lantern: () => lamp(),
    // 쇠기름 등잔: 부리 하나 달린 얕은 쇠접시에 굳기름과 심지. 뒤에서 넘어온 손잡이 끝의 갈고리로 바위틈에 박은 못에 건다 (16세기 광부의 등). 불꽃 자리 = [0, 0.040, 0.082]
    tallow() {
      const g = new THREE.Group(), S = MOBILE ? 14 : 20, ir = iron(), out = (a) => 0.060 * (1 + 0.62 * Math.pow(Math.max(0, Math.cos(a)), 9)), G = new Geo(), rows = [[0, 0], [0.70, 0], [0.97, 0.022], [1.03, 0.031], [0.95, 0.031], [0.86, 0.018]];
      for (const [q, y] of rows) for (let i = 0; i <= S; i++) { const a = i / S * TAU, R = out(a) * q; G.v(Math.sin(a) * R, y, Math.cos(a) * R); } G.grid(0, S, rows.length - 1); put(g, G.geo(), ir);
      const F = new Geo(), c = F.v(0, 0.0225, 0, 0, 0, [0, 1, 0]); for (let i = 0; i <= S; i++) { const a = i / S * TAU, R = out(a) * 0.90; F.v(Math.sin(a) * R, 0.0215, Math.cos(a) * R, 0, 0, [0, 1, 0]); } for (let i = 0; i < S; i++) F.I.push(c, c + 1 + i, c + 2 + i); put(g, F.geo(), B(0xe6d8b2, { roughness: 0.55 }), 0, 0, 0, false);
      const wick = put(g, new THREE.CylinderGeometry(0.0034, 0.0044, 0.030, 5), B(0x1c1510), 0, 0.030, 0.076, false); wick.rotation.x = 0.5;
      const V = (y, z) => new THREE.Vector3(0, y, z), tube = (P, n, k) => put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n, k, 5), ir);
      tube([V(0.026, -0.056), V(0.075, -0.080), V(0.135, -0.058), V(0.166, -0.004)], 9, 0.0052); tube([V(0.160, 0), V(0.200, 0.004), V(0.236, -0.004), V(0.246, -0.026), V(0.226, -0.042)], 9, 0.0040); return g;
    },
    // 귀환등: 같은 등불의 옛 모습. relic = 무너진 갱에서 찾은 것(초가 밑동까지 탔고, 한쪽 유리가 없고 지붕이 찌그러졌다), homelamp = 브리타가 다시 짠 것(얇게 간 수정 창)
    relic: () => lamp({ ir: W('metal', 0x57524e, 1.6, { metalness: 0.25, roughness: 0.8 }), br: W('metal', 0x8a6c38, 1.6, { metalness: 0.30, roughness: 0.62 }), clear: B(0xb9c4c2, { transparent: true, opacity: 0.30, depthWrite: false, roughness: 0.4, side: THREE.DoubleSide }), stub: true, worn: true }),
    homelamp: () => lamp({ ir: W('metal', 0x9a948c, 1.6, { metalness: 0.30, roughness: 0.55 }), clear: crystal(), wax: 0.050 }),
    // 화톳불 자리: 둥글게 두른 돌과 재
    firepit() {
      const g = new THREE.Group(), r = rng(77), n = 11; for (let i = 0; i < n; i++) { const a = i / n * TAU + (r() - 0.5) * 0.12, k = 0.155 + r() * 0.055, q = put(g, pebble(20 + i), W('rockv', [0xa89c86, 0xb8aa92, 0x988c7c][i % 3], 0.7, {}, 1.1), Math.cos(a) * 0.60, 0.035 + k * 0.18, Math.sin(a) * 0.60); q.scale.set(k * 1.15, k * (0.85 + r() * 0.3), k); q.rotation.y = -a + (r() - 0.5) * 0.5; }
      const G = new Geo(), S = 18; for (const [q, y] of [[0.0, 0.055], [0.22, 0.045], [0.42, 0.018], [0.58, -0.02]]) for (let i = 0; i <= S; i++) { const a = i / S * TAU, w = 1 + 0.06 * Math.sin(a * 3 + q * 9); G.v(Math.cos(a) * q * w, y + (q > 0.1 ? 0.010 * Math.sin(a * 5 + q * 20) : 0), Math.sin(a) * q * w); } G.grid(0, S, 3, true); put(g, G.geo(), W('rockv', 0x5a524a, 1.6, {}, 0.8), 0, 0, 0, false); return g;
    },
  };
  // 등불: 여섯 모 쇠틀에 유리, 유리마다 네 갈래 별(등불별). 고깔 지붕과 고리
  // wax: 초의 길이, stub: 초가 밑동까지 탔다, worn: 유리 한 장이 없고 지붕이 찌그러졌다
  function lamp({ ir = iron(), br = gilt(), clear = glass(), wax = 0.085, stub = false, worn = false } = {}) {
    const g = new THREE.Group(), top = new THREE.Group(), hex = (o, r1, r0, h, y, m, open = false) => { const q = new THREE.CylinderGeometry(r1, r0, h, 6, 1, open).toNonIndexed(); q.computeVertexNormals(); return put(o, q, m, 0, y + h / 2, 0); };
    hex(g, 0.096, 0.106, 0.020, 0, ir); hex(g, 0.112, 0.118, 0.013, 0.020, br); hex(g, 0.100, 0.100, 0.020, 0.033, ir, true); hex(g, 0.115, 0.113, 0.020, 0.282, ir, true); hex(g, 0.120, 0.124, 0.010, 0.300, br);
    hex(top, 0.128, 0.142, 0.014, 0, ir); hex(top, 0.074, 0.128, 0.062, 0.014, ir, true); hex(top, 0.026, 0.074, 0.044, 0.076, ir, true); hex(top, 0.030, 0.030, 0.012, 0.120, br); hex(top, 0.008, 0.024, 0.018, 0.132, ir); put(top, new THREE.TorusGeometry(0.033, 0.0058, 5, 12), ir, 0, 0.174, 0);
    top.position.y = 0.308; if (worn) { top.rotation.set(0.10, 0, -0.13); top.position.set(0.010, 0.306, 0.004); } g.add(top);
    const at = (r, y, i) => { const a = i / 6 * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, pane = new Geo(), star = new Geo(), post = new Geo();
    for (let i = 0; i < 6; i++) {
      // 모서리 기둥: 바깥 세 면만 (안쪽은 안 보인다)
      const a = i / 6 * TAU, s = Math.sin(a), c = Math.cos(a), w = 0.0075, b = post.P.length / 3;
      for (const [r, y] of [[0.099, 0.040], [0.114, 0.290]]) for (const [o, d] of [[-1, -0.006], [-0.8, 0.005], [0.8, 0.005], [1, -0.006]]) { const rr = r + d, l = Math.hypot(1, o * 0.8); post.v(s * rr + c * o * w, y, c * rr - s * o * w, 0, 0, [(s + c * o * 0.8) / l, 0, (c - s * o * 0.8) / l]); }
      post.grid(b, 3, 1); if (worn && i === 0) continue;
      const A = at(0.092, 0.046, i), D = at(0.092, 0.046, i + 1), E = at(0.107, 0.290, i + 1), F = at(0.107, 0.290, i), e0 = a + TAU / 12, n = [Math.sin(e0), -0.05, Math.cos(e0)], k = pane.P.length / 3;
      for (const [q, u, v] of [[A, 0, 0], [D, 1, 0], [E, 1, 1], [F, 0, 1]]) pane.v(...q, u, v, n); pane.I.push(k, k + 1, k + 2, k, k + 2, k + 3);
      const m = [0, 1, 2].map((q) => (A[q] + D[q] + E[q] + F[q]) / 4 + n[q] * 0.0035), f = star.v(...m, 0, 0, n);
      for (let e = 0; e <= 8; e++) { const t = e / 8 * TAU, R = e % 2 ? 0.0105 : e % 4 ? 0.027 : 0.047; star.v(m[0] + Math.cos(e0) * Math.sin(t) * R, m[1] + Math.cos(t) * R, m[2] - Math.sin(e0) * Math.sin(t) * R, 0, 0, n); }
      for (let e = 0; e < 8; e++) star.I.push(f, f + 2 + e, f + 1 + e);
    }
    put(g, post.geo(), ir); put(g, star.geo(), ir, 0, 0, 0, false); put(g, pane.geo(), clear, 0, 0, 0, false);
    if (stub) { put(g, new THREE.LatheGeometry([[0.043, 0], [0.038, 0.004], [0.030, 0.008], [0.024, 0.017], [0.017, 0.018], [0.011, 0.009], [0.0001, 0.007]].map(([x, y]) => new THREE.Vector2(x, y)), 12), B(0xd2c4a0, { roughness: 0.6 }), 0, 0.034, 0, false); put(g, new THREE.CylinderGeometry(0.0022, 0.0028, 0.018, 5), B(0x17120e), 0.002, 0.048, 0, false).rotation.z = 0.5; }
    else put(g, new THREE.CylinderGeometry(0.027, 0.030, wax, 8), B(0xf4e6c4), 0, 0.0455 + wax / 2, 0, false);
    return g;
  }
  // 얇게 간 수정 창: 맑아서 속의 불꽃이 그대로 비친다 (등이 켜졌을 때만 불빛에 물든다)
  let clearM = null; const crystal = () => clearM ||= track(new THREE.MeshStandardMaterial({ color: 0xf2f4ee, emissive: 0xffb45a, emissiveIntensity: 0, roughness: 0.10, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));
  // 호박빛 유리: 등이 켜졌을 때만 속에서 빛난다 (세기는 scene.js가 맞춘다)
  let pane = null;
  function glass() { if (!pane) { pane = track(new THREE.MeshStandardMaterial({ color: 0xffc878, emissive: 0xff9a40, emissiveIntensity: 0, roughness: 0.30, transparent: true, opacity: 0.52, depthWrite: false, side: THREE.DoubleSide })); pane.userData.fuse = true; } return pane; }
  const made = {};
  return { has: (k) => !!make[k], get: (k) => made[k] ||= make[k](), glass, crystal };
}
