// 의식주 — 숲·통나무·집 짓기 3D (그리기만: 상태를 읽어 맞춘다)
// scene.js가 재질·도형 도우미를 넘겨준다
import { TREES, FOREST, HOUSE, SMITHY, KILN, METALS, SMELT_HAND, heatColor } from './data.mjs';
import * as FO from './forest.mjs';
import * as HO from './house.mjs';
import { rng, hash } from './world.mjs';
import { foldShadow, pairCaps } from './merge.js';
import { BARK, barkUV, capUV, rootFlare, sew } from './village.js';
import { makeAnvil, makeStump, makeForgeHammer, makeTongs, makeBellows, makeBloomery, makeKiln } from './forgekit.js';

export function createHomeScene(C) {
  const { THREE, mesh, W, B, U, lumpy } = C;
  const root = new THREE.Group();
  const N = FOREST.sectors;
  const CUT_Y = FO.CUT_H;   // 도끼질 높이(땅에서 m)

  // ---- 재질 ----
  const barkMat = (sp) => C.Bark(sp === 'oak' ? 'oak' : 'pine');      // UV는 barkUV로 다시 준다
  const freshMat = () => W('cutwood', 0xe6b45e, 2.2);   // 갓 벤 나무 속
  const ringMat = () => U('rings', 0xc4a474);           // 톱으로 자른 면: 나이테 (UV는 동그라미 하나 = capUV)
  // 잎: 실사 솔가지·잎 무더기 그림을 엇갈린 카드에 붙인다 (알파 잘라내기)
  const core = (sp, k) => B(sp === 'pine' ? [0x1a2a16, 0x1e3018, 0x182614][k % 3] : [0x26361a, 0x2c3c1c, 0x223018][k % 3], { roughness: 0.95 });
  const fade = new Map();   // 나무마다 잎 재질(광부를 가리면 흐리게)
  function crownMat(t) {
    if (!fade.has(t.id)) {
      const src = C.folMat(t.sp === 'oak' ? 'oak' : 'pine', { sway: 0.004, cut: 'lie' }), m = src.clone(), c = core(t.sp, t.id).clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey;
      for (const q of [m, c]) q.transparent = true;
      c.userData.env = core(t.sp, 0).userData.env;
      fade.set(t.id, { m, c, opacity: 1 });
    }
    return fade.get(t.id);
  }
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });   // 걷힌 줄기: 그림자만 남긴다
  // 카드 여러 장을 한 도형으로: 무더기 중심에서 바깥을 향한 법선 (덩어리처럼 그늘진다)
  function cardsGeo(clusters, r) {
    const P = [], N = [], U = [], I = [];
    const e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3();
    for (const cl of clusters) {
      for (let k = 0; k < cl.n; k++) {
        const sz = cl.size * (0.7 + r() * 0.5);
        const off = new THREE.Vector3((r() - 0.5) * 2, (r() - 0.5) * 2 * cl.flat, (r() - 0.5) * 2).multiplyScalar(cl.rad * 0.55);
        e.set(cl.tilt * (r() - 0.5) * 2 + (cl.flatCards ? -Math.PI / 2 : 0), r() * 6.28, (r() - 0.5) * (cl.flatCards ? 0.6 : 3));
        q.setFromEuler(e);
        const base = P.length / 3;
        for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
          v.set(a * sz, b * sz, 0).applyQuaternion(q).add(off);
          P.push(cl.x + v.x, cl.y + v.y, cl.z + v.z);
          const n = v.clone().setY(v.y + cl.rad * 0.6).normalize();
          N.push(n.x, n.y, n.z);
          U.push(a + 0.5, b + 0.5);
        }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    return g;
  }

  // 도끼 자국: 위는 비스듬히 깎이고 아래는 눕혀 친 자리라 판판하다. 높이 y에서 칸마다 파인 깊이 = 가운데(CUT_Y) 깊이 × prof
  const prof = (d, y) => Math.max(0, 1 - (y > CUT_Y ? (y - CUT_Y) / Math.max(0.05, d * 0.95) : (CUT_Y - y) / Math.max(0.03, d * 0.34)));
  const ROWS = (() => { const a = []; for (let y = -0.14; y < 0.22; y += 0.09) a.push(y); for (let y = 0.24; y < CUT_Y - 0.004; y += 0.022) a.push(y); a.push(CUT_Y); for (let y = CUT_Y + 0.02; y < 0.80; y += 0.024) a.push(y); a.push(0.86, 0.93, 1.0); return a; })();
  const nick = (a, b, c) => { const v = Math.sin(a * 12.9 + b * 78.2 + c * 37.7) * 43758.5; return v - Math.floor(v); };
  /** 도끼가 든 밑동: 남은 단면(볼록한 꼴)의 한가운데 쪽으로 둘레 점을 민다. part = all(선 나무)·low(그루터기)·high(넘어간 줄기의 밑동). lean = 홈 쪽으로 기운 각 */
  function baseGeo(t, part = 'all', lean = 0) {
    const R = t.dia / 2, seg = 36, ys = part === 'low' ? ROWS.filter((y) => y <= CUT_Y) : part === 'high' ? ROWS.filter((y) => y >= CUT_Y) : ROWS, hs = ys.length - 1, cuts = t.cuts, any = cuts.some((c) => c > 0);
    const g = new THREE.CylinderGeometry(1, 1, 1, seg, hs, true), p = g.attributes.position, W1 = seg + 1, r1 = R * Math.pow(1 - 1 / t.h, 0.8), hit = new Uint8Array(p.count); let deep = 0;
    for (let i = 0; i < p.count; i++) { const y = ys[hs - Math.floor(i / W1)], r = R * 1.06 + (r1 - R * 1.06) * (y + 0.14) / 1.14; p.setXYZ(i, p.getX(i) * r, y, p.getZ(i) * r); }      // 위 끝 굵기 = 이어지는 줄기 굵기 (사이에 턱이 지지 않게)
    flare(t, p, 0); barkUV(g, t.sp, t.dia);
    if (any) {
      const rm = FO.remain(t), hx = rm.cx * R, hz = rm.cz * R, U2 = cuts.map((c, k) => [...FO.sectorDir(k), c]).filter((q) => q[2] > 0);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), th = Math.atan2(z, x), f = (nick(Math.floor(th * 3.2 + y * 6), Math.floor(y * 21), t.id) - 0.5) * 0.013; let k = 1;      // f: 날이 한 번씩 떠낸 자국
        for (const [ux, uz, c] of U2) { const d = c * prof(c, y); if (d <= 0.001) continue; const lim = R - d + f * Math.min(1, d / 0.03); if (x * ux + z * uz <= lim) continue; const h = hx * ux + hz * uz; k = Math.min(k, Math.max(0.02, (lim - h) / (x * ux + z * uz - h))); }
        if (k < 0.995) { hit[i] = 1; deep = 1; p.setX(i, hx + (x - hx) * k); p.setZ(i, hz + (z - hz) * k); }
      }
    }
    if (t.sp === 'pine') bend(t, p);
    if (lean && t.notch >= 0) { const [ux, uz] = FO.sectorDir(t.notch), n = Math.tan(lean); for (let i = 0; i < p.count; i++) { const y = p.getY(i) - CUT_Y; if (y > 0) { p.setX(i, p.getX(i) + ux * y * n); p.setZ(i, p.getZ(i) + uz * y * n); } } }
    // 파인 꼭짓점이 든 삼각형은 둘째 묶음(속살 재질)으로
    const idx = g.index.array, a = [], b = []; for (let i = 0; i < idx.length; i += 3) (hit[idx[i]] + hit[idx[i + 1]] + hit[idx[i + 2]] > 1 ? b : a).push(idx[i], idx[i + 1], idx[i + 2]);
    g.setIndex([...a, ...b]); g.clearGroups(); g.addGroup(0, a.length, 0); if (deep) g.addGroup(a.length, b.length, 1);
    g.computeVertexNormals(); return sew(g, W1, hs + 1);
  }
  /** 남은 데가 찢긴 자리: 그루터기 위와 넘어간 밑동 끝의 까칠한 결. up = 그루터기 쪽 */
  function tornGeo(t, up) {
    const R = t.dia / 2, rm = FO.remain(t), P = [], r = rng(hash(t.id, up ? 5 : 6)), n = up ? 26 : 18, tall = t.clean === false ? 0.20 : 0.05, s = up ? 1 : -1;
    const inside = (x, z) => Math.hypot(x, z) < R * 0.98 && t.cuts.every((c, k) => { if (c <= 0) return true; const [ux, uz] = FO.sectorDir(k); return x * ux + z * uz <= R - c + 0.004; });
    for (let i = 0, g = 0; i < n && g < 400; g++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = rm.cx * R + Math.cos(a) * d, z = rm.cz * R + Math.sin(a) * d; if (!inside(x, z)) continue; i++; const w = 0.006 + r() * 0.012, h = tall * (0.25 + r() * r() * 1.1), b = r() * 3.14, c = Math.cos(b) * w, q = Math.sin(b) * w; P.push([x, z, c, q, h]); }
    const V = [], I = []; for (const [x, z, c, q, h] of P) { const k = V.length / 3; V.push(x - c, CUT_Y - s * 0.006, z - q, x + c, CUT_Y - s * 0.006, z + q, x - q * 0.7, CUT_Y - s * 0.006, z + c * 0.7, x + (r() - 0.5) * 0.012, CUT_Y + s * h, z + (r() - 0.5) * 0.012); I.push(k, k + 3, k + 1, k + 1, k + 3, k + 2, k + 2, k + 3, k); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(V.length / 3 * 2), 2)); g.setIndex(up ? I : I.reverse()); g.computeVertexNormals(); return g;
  }
  // 뿌리목: 땅 가까이에서 몇 갈래로 벌어진다
  const flare = (t, p, y0) => { for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + rootFlare(Math.atan2(z, x), p.getY(i) + y0, t.dia, t.id * 1.7); p.setX(i, x * k); p.setZ(i, z * k); } };
  const barkRate = (t) => { const [k, q] = BARK[t.sp === 'oak' ? 'oak' : 'pine'], c = Math.PI * t.dia; return Math.max(1, Math.round(c * k)) / c * q; };
  // 그 높이의 줄기 가운데(소나무는 조금 굽는다)와 굵기
  const mid = (t, y) => { if (t.sp !== 'pine') return [0, 0]; const q = y / t.h, ph = (t.id % 7) * 0.9; return [Math.sin(q * 3.5 + ph) * 0.18 * q, Math.cos(q * 2.7 + ph) * 0.12 * q]; };
  const rad = (t, y) => Math.max(0.03, t.dia / 2 * Math.pow(Math.max(0, 1 - y / t.h), 0.8));
  const bend = (t, p) => { for (let i = 0; i < p.count; i++) { const [x, z] = mid(t, p.getY(i)); p.setX(i, p.getX(i) + x); p.setZ(i, p.getZ(i) + z); } };
  // 줄기: 위로 갈수록 가늘다 (y0~y1, 땅에서 잰 높이)
  function trunkGeo(t, y0, y1) {
    const g = new THREE.CylinderGeometry(1, 1, y1 - y0, 28, 6, false), p = g.attributes.position; g.translate(0, (y0 + y1) / 2, 0);
    for (let i = 0; i < p.count; i++) { const R = rad(t, p.getY(i)); p.setX(i, p.getX(i) * R); p.setZ(i, p.getZ(i) * R); }
    barkUV(g, t.sp, t.dia, 0); bend(t, p); g.computeVertexNormals();
    return sew(g, 29, 7);
  }
  // 수관(잎): 소나무 = 위쪽에 층층이 납작한 솔잎 방석(속은 어두운 덩이로 채워 비치지 않게), 참나무 = 굵은 가지가 갈라지고 가지 끝마다 잎가지
  // each: 가지마다 따로 돌려준다 [{ y 난 높이, g 무리(원점 = 줄기에 붙은 자리), d 뻗은 쪽 }] — 누운 나무에서 하나씩 쳐 낸다. 모양은 서 있을 때와 같다
  function crown(t, each = false) {
    const g = new THREE.Group(), r = rng(hash(t.id, 77)), F = crownMat(t), pine = t.sp === 'pine', n = 6, bk = barkMat(t.sp), parts = [];
    const y0 = t.h * (pine ? 0.6 : 0.38), spread = (pine ? 1.0 : 1.35) + t.dia * 2.6, ph = (t.id % 7) * 0.9;
    const V = (x, y, z) => new THREE.Vector3(x, y, z), stem = (y) => [rad(t, y), ...mid(t, y)];      // 그 높이의 줄기 자리: [굵기, 휜 만큼 x, z]
    const twig = (a, b, L, s) => barkUV(new THREE.CylinderGeometry(a, b, L, s), t.sp, b * 2, pine ? 2.2 : 10);
    const stick = (to, a, b, r0, r1, sh) => { const d = b.clone().sub(a), L = d.length(), m = mesh(twig(r1, r0, L, 5), bk, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, sh); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); to.add(m); };
    const part = (at, d, ms) => { const q = new THREE.Group(); q.position.copy(at); q.userData.live = true; for (const m of ms) { m.position.sub(at); q.add(m); } parts.push({ y: at.y, g: q, d: d.clone().normalize() }); };
    if (!pine) {
      const o = { y0, h: t.h * 1.02, R: spread, n: 7, per: C.MOBILE ? 5 : 7, w: Math.max(0.05, t.dia * 0.27) };
      if (each) for (let k = 0; k < FO.LIMBS.oak; k++) { const c = C.oakCrown(rng(hash(t.id, 77)), { ...o, only: k }); part(c.at, c.dir, [mesh(c.leaves, F.m), mesh(c.wood, bk)]); }
      else { const k = C.oakCrown(r, o); g.add(mesh(k.leaves, F.m), mesh(k.wood, bk)); }
    } else {
      const cs = []; for (let i = 0; i < n; i++) {
        const y = y0 + (t.h - y0) * (i / n) * 0.9 + r() * 0.3, yy = y / t.h, a = r() * 6.28, d = spread * 0.6 * (1 - (i / n) * 0.5) * (0.3 + r() * 0.7), R = 0.75 * spread * (0.55 + r() * 0.35) * (1 - (i / n) * 0.35);
        cs.push({ x: Math.cos(a) * d + Math.sin(yy * 3.5 + ph) * 0.18 * yy, y, z: Math.sin(a) * d + Math.cos(yy * 2.7 + ph) * 0.12 * yy, rad: R, n: 12, size: R * 0.95, flat: 0.25, tilt: 0.5, flatCards: true });
      }
      for (const [i, cl] of cs.entries()) {
        const leaf = mesh(cardsGeo([cl], r), F.m), y = cl.y - 0.6, [, x, z] = stem(y), at = V(x, y, z), to = V(cl.x, cl.y, cl.z), h = new THREE.Group(); stick(h, at, to, 0.045 - i * 0.004, 0.02, true);
        if (each) { part(at, to.clone().sub(at), [leaf, h.children[0]]); continue; }
        const c = mesh(lumpy(cl.rad * 0.5, 2, hash(t.id, i), 0.3), F.c, cl.x, cl.y, cl.z); c.scale.y = 0.4; g.add(leaf, h.children[0], c);
      }
    }
    // 아래쪽엔 말라 떨어진 가지 그루터기
    for (let i = 0; i < 5; i++) { const y = 2 + r() * (y0 - 2.5), a = r() * 6.28, L = 0.15 + r() * 0.25, [w, x, z] = stem(y), c = Math.cos(a), s = Math.sin(a); stick(g, V(x + c * w * 0.6, y, z + s * w * 0.6), V(x + c * (w + L), y + L * (0.1 + r() * 0.4), z + s * (w + L)), 0.024, 0.009, false); }
    return each ? { parts, stubs: g } : g;
  }

  // 톱밥 더미: 낮고 울퉁불퉁한 무더기와 둘레에 튄 부스러기
  let dustG = null;
  function sawdust() {
    if (dustG) return dustG; const r = rng(91), P = [0, 0.040, 0], I = [], n = 20;
    for (const [q, h] of [[0.055, 0.032], [0.105, 0.014], [0.165, -0.006]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283, w = q * (0.78 + r() * 0.44); P.push(Math.cos(a) * w * 1.25, h + (h > 0 ? (r() - 0.5) * 0.012 : 0), Math.sin(a) * w); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(0, 1 + j, 1 + i); for (let k = 0; k < 2; k++) { const a = 1 + k * n + i, b = 1 + k * n + j; I.push(a, b, b + n, a, b + n, a + n); } }
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = 0.12 + Math.pow(r(), 1.6) * 0.24, x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d, s = 0.004 + r() * 0.007, b = r() * 6.283, k = P.length / 3; for (let v = 0; v < 3; v++) P.push(x + Math.cos(b + v * 2.09) * s, 0.006, z + Math.sin(b + v * 2.09) * s); I.push(k, k + 2, k + 1); }
    dustG = new THREE.BufferGeometry(); dustG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dustG.setIndex(I); dustG.computeVertexNormals(); dustG.userData.keep = true; return dustG;
  }

  // ---- 나무 한 그루 ----
  // 선 나무: root → base(밑동. 찍을 때마다 이것만 다시 빚는다) + tilt(도끼 자국 높이에서 홈 쪽으로 기우는 줄기·잎)
  // 누운 나무: root → stump(그루터기) + pivot(넘어가는 몸통: 줄기 + 가지 하나하나 limbs)
  const trees = new Map(); let cutOff = null, clockT = 0;      // cutOff: 방금 떨어진 토막이 매달려 있던 자리
  const treeKey = (t) => (t.st === 'up' || t.st === 'stump' ? t.st : `log${t.next || 0}`);
  const torn = () => W('cutwood', 0xf0c472, 3);
  function makeTree(t) {
    const g = new THREE.Group();
    g.position.set(t.x, 0, t.z);
    const bm = barkMat(t.sp), u = g.userData = { t, key: treeKey(t) };
    if (t.st === 'up') {
      // 선 나무: 밑동(자국)부터 꼭대기까지
      const low = u.low = new THREE.Group(), tilt = u.tilt = new THREE.Group(), top = u.top = new THREE.Group(); tilt.position.y = CUT_Y; top.position.y = -CUT_Y; tilt.add(top); g.add(low, tilt);
      low.add(mesh(baseGeo({ ...t, cuts: t.cuts.map(() => 0) }), bm)); top.add(mesh(trunkGeo(t, 1.0, t.h * 0.97), bm), crown(t));
      foldShadow(g); C.bake(top, 14, true); C.bake(low); return g;
    }
    // 그루터기: 도끼 자국의 아랫면과, 끝까지 붙어 있다 찢긴 결
    const cut = t.cuts.some((c) => c > 0), fm = freshMat(), b0c = CUT_Y; u.stH = CUT_Y; u.st = t.st; g.add(mesh(baseGeo(t, 'low'), cut ? [bm, fm] : bm));
    if (cut) { g.add(mesh(capGeo(t, true), fm, 0, 0, 0, false), mesh(tornGeo(t, true), torn(), 0, 0, 0, false)); } else { const m = mesh(new THREE.CircleGeometry(rad(t, CUT_Y), 26), ringMat(), 0, CUT_Y, 0, false); m.rotation.x = -Math.PI / 2; g.add(m); }
    if (t.st === 'stump') return g;
    // 넘어가는/누운 몸통: 밑동 높이에서 dir 쪽으로 돈다
    const pivot = u.pivot = new THREE.Group();
    pivot.position.y = u.stH;
    g.add(pivot);
    const body = u.body = new THREE.Group();      // 안의 높이는 서 있을 때 땅에서 잰 높이 그대로다
    pivot.add(body);
    const from = u.from = (t.next || 0) * FOREST.logLen, b0 = b0c + from, own = u.own = new THREE.Group(); own.rotation.y = t.dir; body.add(own);      // from: 토막 낸 만큼 앞쪽 줄기가 없다. own: 넘길 쪽으로 돌린 만큼 되돌려, 넘어가기 시작할 때 나무가 휙 돌지 않는다
    if (!from) own.add(mesh(baseGeo(t, 'high'), cut ? [bm, fm] : bm), mesh(capGeo(t, false), fm, 0, 0, 0, false), mesh(tornGeo(t, false), torn(), 0, 0, 0, false), mesh(trunkGeo(t, 1.0, t.h * 0.97), bm));
    else { const [mx, mz] = mid(t, b0), butt = mesh(new THREE.CircleGeometry(rad(t, b0), 24), ringMat(), mx, b0 - 0.003, mz); butt.rotation.x = Math.PI / 2; own.add(mesh(trunkGeo(t, b0, t.h * 0.97), bm), butt); }
    // 가지: 남은 것만 달려 있다. 이미 친 것은 곁에 널려 있다
    if (FO.limbsLeft(t) || (t.limb && !brush.has(t.id))) { const c = crown(t, true); u.limbs = c.parts; u.stubs = C.bake(c.stubs); u.stubs.userData.live = true; u.stubs.visible = !t.limb; own.add(u.stubs); c.parts.forEach((q, k) => { own.add(q.g); if (k < (t.limb || 0)) q.g.visible = false; }); }
    foldShadow(pivot); C.bake(body, 14, true);
    // 쓰러진 쪽: 몸통의 +Y를 dir 쪽 땅으로 눕힌다 (z축으로 -기울인 다음 y축으로 dir만큼 돌림)
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = -t.dir;
    return g;
  }
  // 남은 결(경첩)의 단면: 그루터기 윗면·넘어간 줄기 끝면
  function capGeo(t, up) {
    const b = baseGeo(t, up ? 'low' : 'high'), p = b.attributes.position, n = 37, j = up ? 0 : p.count / n - 1, P = [], I = [], rm = FO.remain(t), R = t.dia / 2; P.push(rm.cx * R + mid(t, CUT_Y)[0], CUT_Y, rm.cz * R + mid(t, CUT_Y)[1]);
    for (let i = 0; i < n; i++) P.push(p.getX(j * n + i), CUT_Y, p.getZ(j * n + i)); for (let i = 1; i < n; i++) up ? I.push(0, i, i + 1) : I.push(0, i + 1, i); b.dispose();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  // 톱질할 자리: 가지를 다 치면 줄기에 분필 줄을 두른다. 켠 만큼 위에서부터 톱 자국이 벌어지고, 톱밥이 아래에 쌓인다
  function mark(u, g) {
    const t = u.t, logs = FO.logsOf(t), L = FOREST.logLen, k = t.next || 0; u.marked = true; u.dust = [];
    for (let i = 0; i <= k && i < logs.length; i++) { const q = FO.cutPoint(t, i), m = mesh(sawdust(), W('trail', 0xf2e6c8, 5), q.x - t.x, 0, q.z - t.z, false); m.rotation.y = t.id + i * 2; m.visible = i < k; g.add(m); u.dust.push(m); }
    if (k >= logs.length) return; const y = u.stH + u.from + L, r = rad(t, y), [bx, bz] = mid(t, y), c = Math.cos(t.dir), n = Math.sin(t.dir), ox = bx * c + bz * n, oz = bz * c - bx * n; u.cut = { y, r, ox, oz, f: -1 };
    u.body.add(mesh(new THREE.CylinderGeometry(r + 0.002, r + 0.002, 0.013, 32, 1, true), B(0xc9c0a4, { roughness: 1 }), ox, y, oz, false));
    u.kerf = mesh(new THREE.BufferGeometry(), B(0x1c140d, { roughness: 1 }), ox, y, oz, false); u.kerf.visible = false; u.body.add(u.kerf);
  }

  // ---- 쳐 낸 가지: 줄기 건너편으로 떨어져 그대로 널려 있다 (줄기를 다 토막 내고 자리를 뜨면 치운 셈 친다) ----
  const brush = new Map(), Y1 = new THREE.Vector3(0, 1, 0), vA = new THREE.Vector3(), vB = new THREE.Vector3(), qA = new THREE.Quaternion();
  const heapOf = (t) => { if (!brush.has(t.id)) brush.set(t.id, { x: t.x + Math.cos(t.dir) * t.h * 0.5, z: t.z + Math.sin(t.dir) * t.h * 0.5, list: [] }); return brush.get(t.id); };
  function fling(t, u, q, k, side, now = false) {
    const H = heapOf(t), o = new THREE.Group(), g = q.g, ux = Math.cos(t.dir), uz = Math.sin(t.dir), r = rng(hash(t.id, 40 + k)); g.visible = true; g.updateWorldMatrix(true, false); g.matrixWorld.decompose(vA, qA, vB); o.position.copy(vA); g.removeFromParent(); g.position.set(0, 0, 0); g.quaternion.copy(qA); g.scale.set(1, 1, 1); o.add(g); root.add(o);
    const yaw = 0.35 + r() * 0.75, wx = -uz * side, wz = ux * side, dx = wx * Math.cos(yaw) + ux * Math.sin(yaw), dz = wz * Math.cos(yaw) + uz * Math.sin(yaw), along = (vA.x - t.x) * ux + (vA.z - t.z) * uz + (r() - 0.5) * 0.3, off = 0.34 + r() * 0.22, flat = t.sp === 'oak' ? 0.55 : 0.75;
    const e = { o, g, q0: g.quaternion.clone(), q1: new THREE.Quaternion().setFromUnitVectors(q.d, vB.set(dx, 0.10, dz).normalize()), p0: o.position.clone(), p1: new THREE.Vector3(t.x + ux * along + wx * off, 0.07 + r() * 0.05, t.z + uz * along + wz * off), t: now ? 9 : 0, T: 0.62, flat, hop: 0.30 + r() * 0.2 }; settleLimb(e); H.list.push(e);
  }
  function settleLimb(e) {
    const f = Math.min(1, e.t / e.T), k = f * f * (3 - 2 * f), b = e.t - e.T, j = b > 0 && b < 0.5 ? Math.sin(b * 22) * Math.exp(-7 * b) : 0;
    e.o.position.lerpVectors(e.p0, e.p1, f); e.o.position.y += Math.sin(f * Math.PI) * e.hop * (1 - f * 0.3); e.g.quaternion.slerpQuaternions(e.q0, e.q1, k); e.o.scale.set(1, 1 + (e.flat - 1) * Math.min(1, f * 1.1) * (f > 0.7 ? (f - 0.7) / 0.3 : 0) + j * 0.07, 1);
  }
  function syncBrush(s, dt) {
    for (const [id, H] of brush) {
      for (const e of H.list) if (e.t < e.T + 0.6) { const was = e.t; e.t += dt; settleLimb(e); if (was < e.T && e.t >= e.T && C.puff) { C.puff(e.p1.x, 0.03, e.p1.z, 0x9a8a6c, 0.5, 0.20, 0.9); } }
      const t = s.trees.find((q) => q.id === id), far = Math.hypot(H.x - s.player.x, H.z - s.player.z); if (!t || t.st === 'up' || (t.st === 'stump' && far > 11)) { for (const e of H.list) { root.remove(e.o); dispose(e.o); } brush.delete(id); }
    }
  }

  // ---- 땅에 흩어진 도끼밥: 오래된 것부터 갈린다 ----
  const LIT = C.MOBILE ? 200 : 340; let chips = null, chipN = 0; const mC = new THREE.Matrix4(), eC = new THREE.Euler(), cC = new THREE.Color();
  function litter(x, z, n, { dir = null, r0 = 0.16, r1 = 0.75, big = 1, col = 0xe6c78e } = {}) {
    if (!chips) { const g = new THREE.BoxGeometry(0.074, 0.013, 0.042), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) { p.setY(i, p.getY(i) * 0.25 - 0.003); p.setZ(i, p.getZ(i) * 0.72); } g.computeVertexNormals(); chips = new THREE.InstancedMesh(g, B(0xffffff, { roughness: 0.95, flatShading: true }), LIT); chips.castShadow = false; chips.receiveShadow = true; chips.frustumCulled = false; chips.count = 0; chips.setColorAt(0, cC.set(0xffffff)); root.add(chips); }
    for (let i = 0; i < n; i++) {
      const a = dir == null ? Math.random() * 6.283 : dir + (Math.random() + Math.random() - 1) * 1.35, d = r0 + (r1 - r0) * Math.pow(Math.random(), 1.3), k = chipN++ % LIT, s = big * (0.45 + Math.random() * 0.75);
      chips.setMatrixAt(k, mC.compose(vA.set(x + Math.cos(a) * d, 0.007 + Math.random() * 0.012, z + Math.sin(a) * d), qA.setFromEuler(eC.set((Math.random() - 0.5) * 0.7, Math.random() * 6.283, (Math.random() - 0.5) * 0.7)), vB.set(s, s, s))); chips.setColorAt(k, cC.set(Math.random() < 0.16 ? 0x7a5a40 : col).multiplyScalar(0.74 + Math.random() * 0.34));
    }
    chips.count = Math.min(LIT, chipN); chips.instanceMatrix.needsUpdate = chips.instanceColor.needsUpdate = true;
  }
  /** 도끼를 맞았다: 줄기가 떨리고, 잎이 몇 장 지고, 도끼밥이 땅에 남는다 */
  function struck(t, pt, o = {}) {
    const g = trees.get(t.id), u = g && g.userData, p = o.p ?? 1, oak = t.sp === 'oak'; if (u && u.tilt) { u.hit = 0; u.amp = 0.35 + 0.65 * p; }
    litter(t.x, t.z, (o.big ? 5 : 2) + Math.round(p * 2), { dir: o.dir, r0: t.dia / 2 + 0.06, r1: t.dia / 2 + (o.big ? 0.95 : 0.65), big: o.big ? 1.25 : 0.7, col: oak ? 0xd8b47c : 0xe9cc94 });
    if (C.burst && u && u.tilt) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, d = 0.35 + Math.random() * 1.1; C.burst(t.x + Math.cos(a) * d, 2.3 + Math.random() * 1.1, t.z + Math.sin(a) * d, oak ? 0x5c7a2c : 0x3f5a2a, 1, 0.12, 'leaf'); }
  }

  // 누운 자리: 잘린 끝은 땅에 닿고 위쪽은 가지에 받쳐 조금 들린다. A = 그루터기에서 잘린 끝까지, H = 그 끝의 높이, a = 기운 각
  const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const layOf = (t) => { const n = t.st === 'down' ? t.next || 0 : 0, from = n * FOREST.logLen; return { A: from + FO.slip(t), H: rad(t, CUT_Y + 0.02 + from) * 0.97, a: Math.PI / 2 - Math.min(0.13, (t.sp === 'oak' ? 0.075 : 0.05) + n * 0.02) }; };
  // 베어 들어갈수록 홈 쪽으로 조금씩 기운다 (넘어가기 직전 2.4도)
  const leanOf = (t) => { if (t.notch < 0 || !FO.backCut(t)) return 0; const f = FO.remain(t).frac; return 0.042 * ease((0.50 - f) / (0.50 - FOREST.hinge)); };
  // 몸통 자리: 잘린 끝(높이 b0)이 (A, H)에 오게 놓는다
  function place(u, a, A, H) {
    const c = Math.cos(a), n = Math.sin(a), h = H - u.stH;
    u.pivot.rotation.z = -a; u.body.position.set(A * c - h * n, A * n + h * c - u.stH - u.from, 0);
  }
  // 줄기 위 한 점의 세상 자리: y = 땅에서 잰 높이였던 자리, x·z = 줄기 안에서 비낀 만큼(x가 누웠을 때 아래쪽)
  function onTrunk(t, u, y, x = 0, z = 0) {
    const a = -u.pivot.rotation.z, c = Math.cos(a), n = Math.sin(a), px = u.body.position.x + x, py = u.body.position.y + y, along = px * c + py * n, ux = Math.cos(t.dir), uz = Math.sin(t.dir);
    return { x: t.x + ux * along - uz * z, y: u.stH - px * n + py * c, z: t.z + uz * along + ux * z };
  }
  // 톱날이 닿을 자리: 지금까지 켠 깊이의 바닥, top = 줄기 윗면
  function sawPoint(id) {
    const g = trees.get(id), u = g && g.userData; if (!u || !u.cut) return null;
    const q = u.cut, p = onTrunk(u.t, u, q.y, q.ox, q.oz), f = Math.min(1, (u.t.prog || 0) / FO.strokesFor(u.t, u.t.next)); p.top = p.y + q.r; p.r = q.r; p.y = p.top - 2 * q.r * f; return p;
  }
  // 발밑: 누운 줄기와 토막은 밟고 넘는다
  function over(x, z) {
    let h = 0; const add = (ax, az, dir, a0, a1, r, y) => { const ux = Math.cos(dir), uz = Math.sin(dir), vx = x - ax, vz = z - az, s = vx * ux + vz * uz, d = Math.hypot(vx * uz - vz * ux, Math.max(0, a0 - s, s - a1)); if (d < r + 0.2) h = Math.max(h, (y(s) + r) * (1 - ease((d - r * 0.4) / (r * 0.6 + 0.2)))); };
    for (const g of trees.values()) { const u = g.userData, t = u.t; if (t.st !== 'down' || Math.hypot(t.x - x, t.z - z) > t.h) continue; const e = Math.PI / 2 + u.pivot.rotation.z, A = u.cur.A; add(t.x, t.z, t.dir, A, t.h * 0.62, rad(t, u.from + 1), (s) => u.cur.H + (s - A) * Math.tan(e)); }
    for (const g of logs.values()) { const L = g.userData.log; add(L.x, L.z, L.rot, -L.len / 2, L.len / 2, L.dia / 2, () => L.dia / 2); }
    return h;
  }
  function syncTrees(s, dt, cam, player) {
    const live = new Set(); clockT += dt;
    for (const t of s.trees) {
      live.add(t.id);
      let g = trees.get(t.id);
      const key = treeKey(t);
      let was = null; if (g && g.userData.key !== key) { was = g.userData; root.remove(g); if (was.st && was.st !== 'stump' && t.st === 'stump') tipOff(was); dispose(g); g = null; }
      if (!g) {
        g = makeTree(t); trees.set(t.id, g); root.add(g); const n = g.userData, p = was && was.cur;
        // 토막이 떨어지면 남은 줄기의 끝이 땅으로 내려앉는다: 있던 자리에서 잇는다
        if (n.pivot) { const d = p ? n.from - was.from : 0; n.goal = layOf(t); n.cur = p ? { a: p.a, A: p.A + d * Math.sin(p.a), H: p.H + d * Math.cos(p.a) } : { ...n.goal }; n.hit = 9; n.lean0 = was && was.lean || 0; if (d > 0) cutOff = { x: t.x + Math.cos(t.dir) * (p.A + d / 2), z: t.z + Math.sin(t.dir) * (p.A + d / 2), a: Math.PI / 2 - p.a, y: p.H + d / 2 * Math.cos(p.a) }; }
        else if (p && was.st === 'down') { const d = FOREST.logLen; cutOff = { x: t.x + Math.cos(t.dir) * (p.A + d / 2), z: t.z + Math.sin(t.dir) * (p.A + d / 2), a: Math.PI / 2 - p.a, y: p.H + d / 2 * Math.cos(p.a) }; }
        if (n.limbs && t.limb && !was) { place(n, n.cur.a, n.cur.A, n.cur.H); for (let k = 0; k < t.limb; k++) fling(t, n, n.limbs[k], k, 1, true); }      // 다시 들어왔을 때: 친 가지가 널려 있다
        if (!was && t.st !== 'up') litter(t.x, t.z, 16, { r0: t.dia / 2 + 0.08, r1: 1.0, big: 1.1, col: t.sp === 'oak' ? 0xb8a078 : 0xc4ac80 });
        n.limb = t.limb || 0;
      }
      const u = g.userData;
      u.t = t;
      if (u.tilt) {      // 선 나무: 찍힌 밑동만 다시 빚고, 맞은 울림과 기운 만큼 줄기를 흔든다
        const c = t.cuts.join(); if (c !== u.cuts) { u.cuts = c; if (t.notch >= 0) { const l = leanOf(t); u.leanT = l; if (u.base) { g.remove(u.base); u.base.geometry.dispose(); } else { g.remove(u.low); dispose(u.low); } u.lean = l; g.add(u.base = mesh(baseGeo(t, 'all', l), [barkMat(t.sp), freshMat()], 0, 0, 0, false)); } }
        if (t.notch >= 0) { u.hit = (u.hit ?? 9) + dt; const h = u.hit, q = h < 1.6 ? (u.amp || 1) * Math.exp(-3.2 * h) : 0, [ux, uz] = FO.sectorDir(t.notch), l = u.lean || 0, sw = l * 0.10 * Math.sin(clockT * 1.9 + t.id), a = l + sw + q * 0.0055 * Math.sin(h * 9), b = q * 0.0035 * Math.sin(h * 33); u.tilt.rotation.set((uz * a + ux * b), 0, -(ux * a - uz * b)); }
      }
      if (u.pivot) {
        const G = u.goal, q = u.cur;
        if (t.st === 'fall') { const a = Math.min(u.lean0 + FO.fallAngle(t.ft) * (1 - u.lean0 / 1.5708), G.a), e = ease((a - 1.0) / (G.a - 1.0)); q.a = a; q.A = G.A * e; q.H = u.stH + (G.H - u.stH) * e; }      // 거의 누우면 밑동이 그루터기에서 미끄러져 떨어진다
        else { if (u.st === 'fall') { u.st = 'down'; u.hit = 0; u.goal = layOf(t); } const k = 1 - Math.exp(-12 * dt); q.a += (G.a - q.a) * k; q.A += (G.A - q.A) * k; q.H += (G.H - q.H) * k; u.hit += dt; }
        place(u, q.a + (u.hit < 1.4 ? 0.011 * Math.exp(-3.6 * u.hit) * Math.sin(u.hit * 21) : 0), q.A, q.H);      // 땅을 치고 잠깐 출렁인다
        if (t.st === 'fall' && t.ft > FOREST.fallT - 0.06 && !u.thud) { u.thud = true; C.onTreeDown && C.onTreeDown(t); }
        while (u.limbs && u.limb < (t.limb || 0)) { const k = u.limb++, side = Math.sign((player.x - t.x) * -Math.sin(t.dir) + (player.z - t.z) * Math.cos(t.dir)) || 1; u.stubs.visible = false; fling(t, u, u.limbs[k], k, -side); }      // 친 가지는 내가 선 자리 건너편으로
        if (t.st === 'down' && !u.marked && !FO.limbsLeft(t)) mark(u, g);
      }
      if (u.kerf) {
        const f = Math.min(1, (t.prog || 0) / FO.strokesFor(t, t.next)), q = u.cut;
        if (Math.abs(f - q.f) > 0.008) { q.f = f; u.kerf.visible = f > 0.01; const w = Math.acos(1 - 2 * f); u.kerf.geometry.dispose(); u.kerf.geometry = new THREE.CylinderGeometry(q.r + 0.0035, q.r + 0.0035, 0.007, 28, 1, true, Math.PI * 1.5 - w, w * 2); const d = u.dust[t.next || 0]; d.visible = f > 0.04; d.scale.setScalar(0.25 + 0.75 * Math.cbrt(f)); }
      }
      const F = fade.get(t.id);
      if (F) {
        const top = t.st === 'up';
        // 카메라 쪽에 선 나무는 윗부분을 걷는다 (밑동 1m와 그림자는 남는다). 심은 나무(village.js cutOf)와 같은 자
        const bx = cam.x - player.x, bz = cam.z - player.z, bl = Math.hypot(bx, bz) || 1, ox = t.x - player.x, oz = t.z - player.z;
        const along = (ox * bx + oz * bz) / bl, lat = Math.abs(ox * bz - oz * bx) / bl;
        const want = top && along > 2.2 && lat < 7.5 + along * 0.5 ? 0 : 1;
        F.opacity += (want - F.opacity) * Math.min(1, dt * 5);
        F.m.opacity = F.c.opacity = F.opacity;
        F.m.depthWrite = F.c.depthWrite = F.opacity > 0.95;
        F.c.visible = F.opacity > 0.9;
        if (u.top && u.hid !== F.opacity < 0.5) { u.hid = F.opacity < 0.5; u.top.traverse((o) => { if (o.isMesh && o.material !== F.m && o.material !== F.c) { o.userData.mat ||= o.material; o.material = u.hid ? ghost : o.userData.mat; } }); }
      }
    }
    for (const [id, g] of trees) if (!live.has(id)) { root.remove(g); dispose(g); trees.delete(id); }
    syncBrush(s, dt);
  }
  // 마지막 토막을 떼고 남은 우듬지: 그 자리에 떨어져 있다
  function tipOff(u) {
    const t = u.t, from = u.from + FOREST.logLen, y = u.stH + from; if (t.h * 0.97 - y < 0.3) return; const g = new THREE.Group(), m = mesh(trunkGeo(t, y, t.h * 0.97), barkMat(t.sp), 0, -y, 0), c = mesh(new THREE.CircleGeometry(rad(t, y), 16), ringMat(), mid(t, y)[0], -0.002, mid(t, y)[1], false); c.rotation.x = Math.PI / 2; g.add(m, c); g.rotation.y = t.dir;
    const h = new THREE.Group(), p = onTrunk(t, u, y); h.add(g); u.pivot.getWorldQuaternion(h.quaternion); const o = new THREE.Group(); o.position.set(p.x, p.y, p.z); o.add(h); root.add(o); const w = new THREE.Vector3(Math.cos(t.dir), 0.012, Math.sin(t.dir)).normalize();
    heapOf(t).list.push({ o, g: h, q0: h.quaternion.clone(), q1: h.quaternion.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(vA.copy(Y1).applyQuaternion(h.quaternion), w)), p0: o.position.clone(), p1: new THREE.Vector3(p.x + Math.cos(t.dir) * 0.06, rad(t, y) * 0.9, p.z + Math.sin(t.dir) * 0.06), t: 0, T: 0.26, flat: 1, hop: 0 });
  }

  // ---- 통나무 토막 ----
  // 밑동 토막의 굵은 끝: 톱이 아니라 도끼로 벤 쐐기꼴
  function axed(L) {
    const r = L.dia / 2, n = 22, ys = [0, 0.05, 0.10, 0.15, 0.20, 0.27, 0.6, 1].map((f, i) => (i < 6 ? f * L.dia * 2.2 : f * L.len)), g = new THREE.CylinderGeometry(1, 1, 1, n, ys.length - 1, true), p = g.attributes.position, hit = new Uint8Array(p.count); p.needsUpdate = true;
    for (let i = 0; i < p.count; i++) { const y = ys[ys.length - 1 - Math.floor(i / (n + 1))], R = r * (1 - 0.06 * y / L.len); p.setXYZ(i, p.getX(i) * R, y - L.len / 2, p.getZ(i) * R); } barkUV(g, L.sp, L.dia, 10 + (L.id % 7) * 0.37);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) + L.len / 2, x = p.getX(i), a = r - 0.62 * L.dia + y / 0.95, b = -(r - 0.30 * L.dia + y / 0.95), f = (nick(Math.floor(y * 24), Math.floor(p.getZ(i) * 18), L.id) - 0.5) * 0.012, q = Math.max(Math.min(x, a + f), b + f); if (Math.abs(q - x) > 0.001) { hit[i] = 1; p.setX(i, q); } }
    const I = g.index.array, A = [], F = [], top = p.count, P = [...p.array], uv = [...g.attributes.uv.array], K = []; for (let i = 0; i < I.length; i += 3) (hit[I[i]] + hit[I[i + 1]] + hit[I[i + 2]] > 1 ? F : A).push(I[i], I[i + 1], I[i + 2]);
    const cap = (row, y, up, into) => { const k = P.length / 3; P.push(up ? 0 : -0.16 * L.dia, y, 0); uv.push(0.5, 0.5); for (let i = 0; i <= n; i++) { const q = row * (n + 1) + i; P.push(p.getX(q), y, p.getZ(q)); uv.push(p.getX(q) / r * 0.5 + 0.5, p.getZ(q) / r * 0.5 + 0.5); } for (let i = 1; i <= n; i++) up ? into.push(k, k + i, k + i + 1) : into.push(k, k + i + 1, k + i); }; cap(0, L.len / 2, true, K); cap(ys.length - 1, -L.len / 2, false, F);
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex([...A, ...K, ...F]); o.addGroup(0, A.length, 0); o.addGroup(A.length, K.length, 1); o.addGroup(A.length + K.length, F.length, 2); o.computeVertexNormals(); g.dispose(); return sew(o, n + 1, ys.length);
  }
  function logMesh(L) {
    const g = new THREE.Group();
    const r = L.dia / 2;
    const c = mesh(L.butt ? axed(L) : pairCaps(capUV(barkUV(new THREE.CylinderGeometry(r * 0.94, r, L.len, 18), L.sp, L.dia, 10 + (L.id % 7) * 0.37))), L.butt ? [barkMat(L.sp), ringMat(), freshMat()] : [barkMat(L.sp), ringMat()]);
    c.rotation.z = -Math.PI / 2;      // 밑동 쪽이 굵다
    g.add(c);
    if (L.split) { const sp = mesh(new THREE.BoxGeometry(L.len * 0.6, r * 0.2, r * 1.6), freshMat(), -L.len * 0.15, r * 0.9, 0); g.add(sp); }
    return g;
  }
  const logs = new Map();
  function syncLogs(s, dt) {
    const live = new Set();
    for (const L of s.logs) {
      live.add(L.id);
      let g = logs.get(L.id);
      if (g) { const u = g.userData; if (u.up > 0) { u.v += 9 * dt; u.up = Math.max(0, u.up - u.v * dt); g.position.y = L.dia / 2 + u.up; g.rotation.z = u.tilt * u.up / u.up0; } continue; }
      g = logMesh(L);
      g.position.set(L.x, L.dia / 2, L.z);
      g.rotation.y = -L.rot; g.userData.log = L;
      if (cutOff && Math.hypot(cutOff.x - L.x, cutOff.z - L.z) < 0.7) { const u = g.userData; u.up = u.up0 = Math.max(0.01, cutOff.y - L.dia / 2); u.v = 0; u.tilt = cutOff.a; g.position.y += u.up; g.rotation.z = u.tilt; }
      logs.set(L.id, g);
      root.add(g);
    }
    for (const [id, g] of logs) if (!live.has(id)) { root.remove(g); dispose(g); logs.delete(id); }
  }
  // 썰매에 실은 통나무 (썰매 무리에 붙인다)
  function sledLogs(sl) {
    const g = new THREE.Group();
    sl.logs.forEach((L, i) => {
      const m = logMesh(L);
      const row = i % 2, lay = Math.floor(i / 2);
      m.rotation.y = Math.PI / 2;
      m.position.set((row - 0.5) * 0.34, 0.13 + L.dia / 2 + lay * 0.26, 0);
      g.add(m);
    });
    return g;
  }

  // ---- 집터·집 ----
  let houseG = null, houseKey = '';
  const spotG = new THREE.Group();
  root.add(spotG);
  function houseLook(s) {
    const h = s.house;
    if (!h) return 'none';
    const st = HO.stageOf(h);
    return `${h.stage}:${h.done}:${(h.prog || []).map((v) => Math.floor(v * 2)).join(',')}:${h.mats.logs.length}:${Math.round(h.mats.stone / 100)}:${h.mats.thatch}:${h.mats.clay}:${st ? st.key : ''}`;
  }
  function buildHouse(s) {
    const g = new THREE.Group();
    const { x, z, w, d } = HOUSE;
    g.position.set(x, 0, z);
    const h = s.house, stage = h ? h.stage : -1, prog = h ? h.prog || [] : [];
    const st = h ? HO.stageOf(h) : null;
    const frac = (key) => (h && st && st.key === key && h.started ? prog.reduce((a, b) => a + b, 0) / (st.work * prog.length) : 0);
    const spotDone = (key, i) => h && st && st.key === key && h.started && prog[i] >= st.work;
    const postsRel = HO.postSpots().map((p) => ({ x: p.x - x, z: p.z - z }));
    const earth = W('mud', 0x8a7a60, 0.6), hewn = W('cutwood', 0xd8c0a0, 1.6), bkM = W('bark', 0xb8aa98, 0.9);
    // 말뚝·줄 (땅을 사면)
    if (!h) {
      const sign = C.sign ? C.sign(`집터 · ${HOUSE.price}실버`) : null;
      if (sign) { sign.position.set(0, 0, d / 2 + 0.6); g.add(sign); }
    }
    if (!h || h.stage < 3) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.6, 6), bkM, sx * (w / 2 + 0.5), 0.3, sz * (d / 2 + 0.5)));
    const rope = B(0xc8b088, { roughness: 1 });
    if (!h || h.stage < 3) for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
      const len = Math.hypot((bx - ax) * (w / 2 + 0.5), (bz - az) * (d / 2 + 0.5));
      const r = mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 4), rope, (ax + bx) / 2 * (w / 2 + 0.5), 0.5, (az + bz) / 2 * (d / 2 + 0.5), false);
      r.rotation.set(Math.PI / 2, 0, 0);
      r.rotation.y = Math.atan2((bx - ax) * (w / 2 + 0.5), (bz - az) * (d / 2 + 0.5));
      r.rotation.order = 'YXZ';
      g.add(r);
    }
    if (!h) return g;
    // 터 다지기: 다진 만큼 판판한 흙 마당
    const lv = stage > 0 ? 1 : frac('level');
    if (lv > 0) {
      const pad = mesh(new THREE.BoxGeometry(w + 1.2, 0.06, d + 1.2), earth, 0, 0.03 * lv - 0.02, 0);
      pad.material = earth;
      g.add(pad);
    }
    // 집 몸통은 마을 집과 같은 부품(village.js house)으로, 다 된 단계까지만 세운다
    const P = { w, d, h: 1.72, rise: 1.62, kind: 'thatch', plaster: 0xf0e4cc, seed: 11, door: -w / 4, shutter: 0x3f5a66, chim: [0.30, -0.16], base: 0.34 }, KH = (o) => g.add(C.house({ ...P, ...o }));
    const bm = C.beam(), box = (bw, bh, bd, m, px, py, pz, ry = 0) => { const q = mesh(new THREE.BoxGeometry(bw, bh, bd), m, px, py, pz); q.rotation.y = ry; g.add(q); return q; }, V = (a, b, c) => new THREE.Vector3(a, b, c);
    if (h.done) KH({}); else if (stage > 4) KH({ parts: ['base', 'frame', 'roof'] }); else if (stage > 3) KH({ parts: ['base', 'frame'] }); else if (stage > 1) KH({ parts: ['base'] });
    // 기단: 돌을 놓은 자리만큼 둘러 쌓인다
    if (stage === 1) postsRel.forEach((p, i) => { const f = Math.min(1, (prog[i] || 0) / st.work); if (f <= 0) return; const rr = rng(300 + i), n = Math.ceil(f * 7); for (let k = 0; k < n; k++) { const q = mesh(lumpy(0.17 + rr() * 0.08, 1, 600 + i * 9 + k, 0.22), W('rockv', 0xb8ac9a, 0.6, {}, 1.2), p.x * 0.94 + (rr() - 0.5) * w / 3.4, k < 5 ? 0.10 : 0.26, p.z + (rr() - 0.5) * 0.3 - Math.sign(p.z) * 0.12); q.scale.set(1.35, 0.75, 1.1); q.rotation.y = rr() * 6; g.add(q); } if (f >= 1) box(w / 3 + 0.05, 0.34, 0.5, C.stoneWall(), p.x * 0.7, 0.17, p.z - Math.sign(p.z) * 0.17); });
    // 치목: 앞마당에 눕힌 통나무가 네모 기둥으로 깎인다 (기둥 세우기 전까지)
    if (stage === 2 && h.started) HO.spotsOf('hew').forEach((sp, i) => {
      const f = Math.min(1, (prog[i] || 0) / st.work), px = sp.x - x, pz = sp.z - z + 0.5;
      if (f < 1) { const lg = mesh(new THREE.CylinderGeometry(0.115, 0.125, 2.3, 14), bkM, px, 0.21, pz); lg.rotation.x = Math.PI / 2; g.add(lg); }
      if (f > 0) { const L = 2.32 * Math.min(1, f + 0.08); box(0.175, 0.175, L, hewn, px, f < 1 ? 0.255 : 0.20, pz - 1.16 + L / 2); }
      for (const dz of [-0.75, 0.75]) box(0.34, 0.10, 0.12, bkM, px, 0.05, pz + dz);
      if (f > 0) for (let k = 0, rr = rng(70 + i); k < 5 + f * 14; k++) { const c = box(0.05 + rr() * 0.05, 0.006, 0.02 + rr() * 0.02, C.shaving(), px + (rr() - 0.5) * 0.6, 0.012 + rr() * 0.02, pz + (rr() - 0.5) * 2.1, rr() * 6); c.rotation.z = (rr() - 0.5) * 0.9; }
    });
    // 기둥 세우기: 다 세운 자리는 서 있고 나머지는 누워 있다
    if (stage === 3) postsRel.forEach((p, i) => {
      const f = Math.min(1, (prog[i] || 0) / st.work), sz = Math.sign(p.z), px = p.x * (1 - 0.055 / (w / 2)), pz = p.z - sz * 0.04;
      if (f >= 1) { box(0.16, P.h, 0.16, bm, px, P.base + P.h / 2, pz); return; }
      const a = f * 1.25, q = box(0.16, P.h, 0.16, bm, px, 0, 0); q.position.set(px, P.base + 0.08 + Math.sin(a) * P.h / 2, pz + sz * Math.cos(a) * P.h / 2); q.rotation.x = sz * (Math.PI / 2 - a);
    });
    // 지붕: 서까래를 걸고 처마부터 이엉을 잇는다
    if (stage === 4) {
      const rf = frac('roof'), H = P.base + P.h, n = 9, run = d / 2 + 0.3, eave = -0.3 * P.rise / (d / 2);
      for (let i = 0; i < Math.ceil(n * Math.min(1, rf * 2.6)); i++) for (const sz of [-1, 1]) C.strut(g, V(-w / 2 - 0.2 + i * (w + 0.4) / (n - 1), H + eave, sz * run), V(-w / 2 - 0.2 + i * (w + 0.4) / (n - 1), H + P.rise + 0.02, 0), 0.06, 0.07, bkM);
      if (rf > 0.38) KH({ parts: ['roof'], grow: Math.min(0.98, (rf - 0.38) / 0.6) });
    }
    // 흙벽: 욋가지를 엮고 진흙을 아래부터 바른다
    if (stage === 5) {
      const wallM = C.plaster(0xb89a74), stick = C.stick(); [[-w / 4, -d / 2, w / 2, 0], [w / 4, -d / 2, w / 2, 0], [-w / 4, d / 2, w / 2, 0], [w / 4, d / 2, w / 2, 0], [-w / 2, 0, d, 1], [w / 2, 0, d, 1]].forEach(([px, pz, len, side], i) => {
        const f = h.started ? Math.min(1, (prog[i] || 0) / st.work) : 0, L = len - 0.12, y0 = P.base + 0.1, hh = P.h - 0.16, sg = Math.sign(side ? px : pz), px2 = side ? px - sg * 0.06 : px, pz2 = side ? pz : pz - sg * 0.06, at = (u, y) => (side ? V(px2, y, pz2 + u) : V(px2 + u, y, pz2));
        if (f < 1) { for (let u = -L / 2 + 0.06; u < L / 2; u += 0.17) C.strut(g, at(u, y0), at(u, y0 + hh), 0.016, 0.016, stick); for (let y = y0 + 0.08; y < y0 + hh; y += 0.15) C.strut(g, at(-L / 2, y), at(L / 2, y + 0.01), 0.014, 0.014, stick); }
        if (f > 0) box(side ? 0.11 : L, hh * f, side ? L : 0.11, wallM, px2, y0 + hh * f / 2, pz2);
      });
    }
    if (h.done) for (const [k, px, pz, ry] of C.yard(w, d)) { k.position.set(px, 0, pz); k.rotation.y = ry; g.add(k); }
    // 부려 놓은 재료: 돌 더미·통나무 더미·볏짚·흙
    const mats = h.mats;
    const nStone = Math.min(10, Math.ceil(mats.stone / 120));
    for (let i = 0; i < nStone; i++) g.add(mesh(new THREE.BoxGeometry(0.5, 0.32, 0.4), W('rock', 0xb0a898, 0.6), -w / 2 - 1.3 + (i % 2) * 0.55, 0.16 + Math.floor(i / 4) * 0.33, -d / 2 + 0.2 + ((i >> 1) % 2) * 0.45));
    mats.logs.slice(0, 18).forEach((L, i) => {
      const m = logMesh(L);
      m.position.set(w / 2 + 1.1 + (i % 3) * 0.04, L.dia / 2 + Math.floor(i / 3) * 0.22, -d / 2 + 0.3 + (i % 3) * 0.32);
      m.rotation.y = Math.PI / 2;
      g.add(m);
    });
    const thM = W('thatch', 0xb8a070, 1.4), clM = W('clay', 0x9a8060, 1.0);
    for (let i = 0; i < Math.min(8, Math.ceil(mats.thatch / 10)); i++) g.add(mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.7, 10), thM, -w / 2 - 1.2 + (i % 4) * 0.42, 0.35, d / 2 + 1.3 + Math.floor(i / 4) * 0.42).rotateZ(Math.PI / 2));
    for (let i = 0; i < Math.min(6, Math.ceil(mats.clay / 10)); i++) g.add(mesh(lumpy(0.24, 1, 40 + i, 0.25), clM, w / 2 + 1.0 + (i % 3) * 0.45, 0.16, d / 2 + 1.2 + Math.floor(i / 3) * 0.45));
    return g;
  }
  // 할 일 자리: 땅에 고리(진척만큼 채운 호)
  let spotKey = '';
  function syncSpots(s, near) {
    const h = s.house, st = HO.stageOf(h);
    const key = h && st && !h.done ? `${h.stage}:${(h.prog || []).map((v) => Math.round(v * 4)).join(',')}:${near ? near.i : -1}` : '';
    if (key === spotKey) return;
    spotKey = key;
    for (const c of [...spotG.children]) { spotG.remove(c); c.geometry.dispose(); }
    if (!key) return;
    HO.spotsOf(st.key).forEach((p, i) => {
      const f = Math.min(1, (h.prog[i] || 0) / st.work);
      if (f >= 1) return;
      const on = near && near.i === i;
      const base = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 32), new THREE.MeshBasicMaterial({ color: on ? 0xffe0a0 : 0xd8b070, transparent: true, opacity: on ? 0.9 : 0.5, depthWrite: false, toneMapped: false }));
      base.rotation.x = -Math.PI / 2;
      base.position.set(p.x, 0.06, p.z);
      spotG.add(base);
      if (f > 0) {
        const arc = new THREE.Mesh(new THREE.RingGeometry(0.37, 0.45, 32, 1, Math.PI / 2, -Math.PI * 2 * f), new THREE.MeshBasicMaterial({ color: 0x9ad870, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
        arc.rotation.x = -Math.PI / 2;
        arc.position.set(p.x, 0.065, p.z);
        spotG.add(arc);
      }
    });
  }
  function syncHouse(s, near) {
    const key = houseLook(s);
    if (key !== houseKey) {
      houseKey = key;
      if (houseG) { root.remove(houseG); dispose(houseG); }
      houseG = C.bake(foldShadow(buildHouse(s), { cell: 16 }));
      root.add(houseG);
    }
    syncSpots(s, near);
  }

  function dispose(g) { g.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); }
  function reset() {
    for (const g of [...trees.values(), ...logs.values()]) { root.remove(g); dispose(g); }
    trees.clear(); logs.clear(); for (const H of brush.values()) for (const e of H.list) { root.remove(e.o); dispose(e.o); } brush.clear(); chipN = 0; if (chips) chips.count = 0;
    if (houseG) { root.remove(houseG); dispose(houseG); houseG = null; }
    houseKey = ''; spotKey = '';
    for (const c of [...spotG.children]) { spotG.remove(c); c.geometry.dispose(); }
  }
  // 도끼날이 박힐 자리: 위(비스듬한 면) → 아래(판판한 면) → 가장 깊은 데
  function cutPoint(t, sector, beat = 2) {
    const [ux, uz] = FO.sectorDir(sector), c = t.cuts[sector] || 0, [y, d] = beat === 0 ? [CUT_Y + 0.025 + c * 0.5, c * 0.45] : beat === 1 ? [CUT_Y - 0.03, c * 0.7] : [CUT_Y + 0.01, c], r = t.dia / 2 - Math.min(d, t.dia * 0.8);
    return { x: t.x + ux * r, y, z: t.z + uz * r };
  }
  /** 누운 나무의 k째 가지가 줄기에 붙은 자리 (밑에 깔린 가지는 줄기 옆구리에서 친다) */
  function limbPoint(id, k) {
    const g = trees.get(id), u = g && g.userData, q = u && u.limbs && u.limbs[k]; if (!q) return null; const t = u.t, r = rad(t, q.y); q.g.updateWorldMatrix(true, false); vA.setFromMatrixPosition(q.g.matrixWorld); vB.copy(q.d).transformDirection(q.g.matrixWorld);
    const ux = Math.cos(t.dir), uz = Math.sin(t.dir), a = vB.x * ux + vB.z * uz; vB.x -= ux * a; vB.z -= uz * a; vB.y = Math.max(0.25, vB.y); vB.normalize(); return { x: vA.x + vB.x * r, y: Math.max(0.12, vA.y + vB.y * r), z: vA.z + vB.z * r };
  }
  // 숲 바닥 고사리: 가운데 줄기 양쪽으로 작은 잎이 난 잎줄기를 둥글게 펼친 카드
  function undergrowth(list) {
    const P = [], N = [], U = [], I = [], O = [];
    const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
    const nf = C.MOBILE ? 6 : 8, seg = 4;
    list.forEach((f, j) => {
      for (let k = 0; k < nf; k++) {      // 밑동에서 부챗살로 솟았다가 끝이 늘어진다
        const h = (n) => { const w = Math.sin(j * 12.9 + k * 78.2 + n * 37.7) * 43758.5; return w - Math.floor(w); }, a = (k + h(1) * 0.7) / nf * 6.283 + j, L = f.s * (0.78 + h(2) * 0.34), up = 1.20 - 0.42 * (k % 2) - h(3) * 0.18, cs = Math.cos(a), sn = Math.sin(a), W = L * 0.23, base = P.length / 3; let x = 0, y = -0.03, el = up;
        for (let i = 0; i <= seg; i++) {
          for (const u of [-1, 1]) { P.push(f.x + cs * x - sn * W * u, y - Math.abs(u) * 0.02 * i, f.z + sn * x + cs * W * u); v.set(-Math.sin(el) * cs * 0.6 - sn * u * 0.12, 0.72, -Math.sin(el) * sn * 0.6 + cs * u * 0.12).normalize(); N.push(v.x, v.y, v.z); U.push(u < 0 ? 0 : 1, i / seg); O.push(f.x, f.z); }
          x += Math.cos(el) * L / seg; y += Math.sin(el) * L / seg; el -= (up + 0.35) / seg;
        }
        for (let i = 0; i < seg; i++) { const q0 = base + i * 2; I.push(q0, q0 + 1, q0 + 3, q0, q0 + 3, q0 + 2); }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aO', new THREE.Float32BufferAttribute(O, 2));
    geo.setIndex(I);
    return mesh(geo, C.folMat('fern', { sway: 0.04, color: 0xf0f0e0 }), 0, 0, 0, false);
  }
  // ---- 대장간 마당(쇠부리 가마·화덕·모루)·숯가마 ----
  // 빛깔이 열: 가마 불구멍·화덕 숯불·달군 쇠는 s.work.T 를 heatColor 로
  const sm = {};
  const glowM = () => new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const earth = () => W('clay', 0x8a6a4a, 1);
  const stoneM = () => W('stonewall', 0x9a9284, 1);
  const bellowsMesh = () => makeBellows({ W });
  // 불구멍 안: 가운데 아래가 가장 뜨겁고 숯덩이 사이로 빛이 샌다
  function emberTex() {
    const c = document.createElement('canvas'), g2 = c.getContext('2d'), r = rng(9); c.width = 96; c.height = 112;
    const q = g2.createRadialGradient(48, 84, 6, 48, 78, 74); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#c9c9c9'); q.addColorStop(0.7, '#5a5a5a'); q.addColorStop(1, '#141414'); g2.fillStyle = q; g2.fillRect(0, 0, 96, 112);
    for (let i = 0; i < 46; i++) { const x = r() * 96, y = 40 + r() * 72, k = 5 + r() * 9; g2.fillStyle = `rgba(20,20,20,${0.25 + r() * 0.5})`; g2.beginPath(); for (let a = 0; a < 7; a++) g2.lineTo(x + Math.cos(a * 0.9) * k * (0.7 + r() * 0.5), y + Math.sin(a * 0.9) * k * (0.6 + r() * 0.4)); g2.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // 굳어 가는 쇳물 겉: 검은 껍질이 조각조각 뜨고 그 틈으로 속의 불빛이 샌다
  function crustTex(seed, k = 1) {
    const c = document.createElement('canvas'), g2 = c.getContext('2d'), r = rng(seed); c.width = c.height = 128; g2.fillStyle = '#fff'; g2.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 70; i++) { const x = r() * 128, y = r() * 128, q = (5 + r() * 12) * k; g2.fillStyle = `rgba(${120 + r() * 50 | 0},${44 + r() * 26 | 0},22,${0.35 + r() * 0.5})`; g2.beginPath(); for (let a = 0; a < 8; a++) g2.lineTo(x + Math.cos(a * 0.785) * q * (0.7 + r() * 0.5), y + Math.sin(a * 0.785) * q * (0.7 + r() * 0.5)); g2.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  const hash3 = (a, b, c) => { const v = Math.sin(a * 12.9 + b * 78.2 + c * 37.7) * 43758.5; return v - Math.floor(v); };
  function station(st) {
    if (!['furnace', 'hearth', 'anvil', 'kiln'].includes(st.type)) return null;
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    if (st.type !== 'kiln') g.scale.setScalar(0.68);   // 사람 키에 맞춘 크기
    if (st.type === 'furnace') {
      // 쇠부리 가마(1.4m): 아래 앞 불구멍에서 쇠똥(슬래그)을 빼고, 옆 풀무로 바람을 넣는다
      const TURN = 0.785, F = makeBloomery({ W, stoneM: stoneM(), turn: TURN }); g.add(F);
      sm.fTop = mesh(new THREE.CircleGeometry(0.215, 20), glowM(), 0, 1.33, 0, false);
      sm.fTop.rotation.x = -Math.PI / 2;
      sm.fMouth = mesh(F.userData.mouth, glowM(), 0, 0.015, 0.462, false);
      { const uv = F.userData.mouth.attributes.uv, P = F.userData.mouth.attributes.position; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 0.25 + 0.5, P.getY(i) / 0.295); sm.fMouth.material.map = emberTex(); }
      g.add(sm.fTop, sm.fMouth);
      { const f = C.makeFire(1.25, 1.1); f.position.y = 1.30; f.userData.on = () => (sm.T || 0) > 0.42; f.userData.gust = 0; f.userData.low = 0; g.add(f); sm.fFire = f; }      // 불이 오르면 아가리로 불길이 솟는다
      sm.fGlow = C.glow(0xff7a30, 1.6, 0);
      sm.fGlow.position.set(0, 1.5, 0);
      g.add(sm.fGlow);
      // 풀무: 부리는 가마 옆구리의 바람구멍에 두고 뒤를 들어 세운다. 손잡이가 허리 높이라 서서 누른다
      { const q = new THREE.Group(), tilt = 0.262; sm.fBel = makeBellows({ W, tilt, h: 0.228 }); sm.fBel.position.set(-1.077, 0.228, 0.05); sm.fBel.rotation.z = -tilt; q.rotation.y = TURN; q.add(sm.fBel); g.add(q); }
      // 쇠똥 빼기: 불구멍에서 앞으로 흘러 굳는 붉은 쇳물
      { const side = (e) => Array.from({ length: 15 }, (_, i) => { const t = i / 14, w = 0.055 + 0.15 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + 0.88 * t)), 0.8) * (0.72 + 0.5 * hash3(i, e, 3)); return new THREE.Vector2(e * w + 0.05 * Math.sin(t * 4.2), -t * 0.62 - 0.05 * hash3(i, e, 8) * t); }), sh = new THREE.Shape([...side(-1), ...side(1).reverse()]), q = new THREE.ShapeGeometry(sh, 4), P = q.attributes.position, uv = q.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) * 3.2 + 0.5, P.getY(i) * 3.2);
        sm.fSlag = mesh(q, glowM(), 0, 0.02, 0.47, false); sm.fSlag.material.map = crustTex(12); sm.fSlag.rotation.x = -Math.PI / 2; sm.fSlag.visible = false; g.add(sm.fSlag); }
      // 꺼낸 쇳덩이: 불구멍에서 끌려 나와 겉부터 식는다
      sm.fBloom = mesh(lumpy(0.13, 3, 77, 0.55), new THREE.MeshStandardMaterial({ color: 0x4a413a, roughness: 0.85, metalness: 0.2, emissive: 0x000000, emissiveMap: crustTex(31, 0.6) }), 0, 0.1, 0.5); sm.fBloom.scale.y = 0.72; sm.fBloom.visible = false; g.add(sm.fBloom); sm.fSt = g; sm.fAt = {};
      // 쇠똥 더미
      for (let i = 0; i < 7; i++) g.add(mesh(lumpy(0.10 + (i % 3) * 0.025, 2, 600 + i, 0.4), W('rock', [0x6a5a4e, 0x57504c, 0x74584a][i % 3], 1.6), 0.60 + (i % 3) * 0.13 + (i > 3 ? 0.05 : 0), i > 4 ? 0.14 : 0.04, 0.38 - Math.floor(i / 2) * 0.17));
    } else if (st.type === 'hearth') {
      // 화덕: 돌로 쌓은 허리 높이 단, 위에 숯불. 뒤로 풀무
      // 막돌을 쌓은 단(모서리가 고르지 않다)과 가장자리 턱
      for (let k = 0; k < 4; k++) for (const [n, L, a] of [[4, 0.95, 0], [3, 0.75, 1], [4, 0.95, 2], [3, 0.75, 3]]) for (let i = 0; i < n; i++) {
        const h0 = hash3(k, i, a), w = L / n, off = (k % 2 ? 0.5 : 0) * w * 0.6, u = -L / 2 + w * (i + 0.5) + (i ? off * 0.3 : 0), D = a % 2 ? 0.475 : 0.375, q = mesh(new THREE.BoxGeometry(w * (0.94 + h0 * 0.1), 0.17, 0.16 + h0 * 0.05), stoneM(), 0, 0.09 + k * 0.172, 0);
        const c = Math.cos(a * Math.PI / 2), z = Math.sin(a * Math.PI / 2); q.position.x = u * c + (D - 0.06) * z; q.position.z = -u * z + (D - 0.06) * c; q.rotation.y = a * Math.PI / 2 + (h0 - 0.5) * 0.08; g.add(q);
      }
      g.add(mesh(new THREE.BoxGeometry(0.80, 0.66, 0.60), B(0x2a2522, { roughness: 1 }), 0, 0.33, 0));
      sm.hCoal = mesh(new THREE.BoxGeometry(0.55, 0.02, 0.42), glowM(), 0, 0.675, 0, false);
      g.add(sm.hCoal);
      if (C.coals) { const c = C.coals(0.60, 0.44, 77); c.position.y = 0.68; g.add(c); sm.hBed = c; }
      sm.hGlow = C.glow(0xff6a20, 1.2, 0);
      sm.hGlow.position.set(0, 0.95, 0);
      g.add(sm.hGlow);
      sm.hBel = bellowsMesh();
      sm.hBel.position.set(0, 0, -0.75);
      sm.hBel.rotation.y = Math.PI / 2;
      g.add(sm.hBel);
      sm.pieceFire = mesh(new THREE.BoxGeometry(0.3, 0.035, 0.06), new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.7, roughness: 0.5, emissive: 0x000000 }), 0.05, 0.78, 0.05);
      g.add(sm.pieceFire);
      const tub = mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.35, 14), W('planks', 0x6a5040, 1), 0.75, 0.18, 0.2);
      g.add(tub);
      g.add(mesh(new THREE.CircleGeometry(0.2, 14), B(0x1a2a30, { roughness: 0.1, metalness: 0.2 }), 0.75, 0.34, 0.2, false).rotateX(-Math.PI / 2));
    } else if (st.type === 'anvil') {
      // 모루: 통나무 받침에 꺾쇠로 문 뿔 달린 모루, 얼굴 위에 뉘어 둔 망치와 집게
      for (const q of [makeStump(W('bark', 0x9a8468, 1.3)), makeAnvil()]) { q.position.y = 0.64; g.add(q); }
      { const h = makeForgeHammer(C.T, 0); h.rotation.set(0, 0.5, Math.PI / 2); h.position.set(0.21, 0.665, -0.02); sm.rest = h; g.add(h); const t = makeTongs(); t.rotation.set(1.18, 0.5, 0.10); t.position.set(0.34, 0.52, 0.30); g.add(t); }
      // 벼리는 쇠: 마디 다섯까지. 두꺼운 마디가 맞을수록 납작하고 넓게 펴지고, 망치 밑으로 밀려 다닌다
      sm.pieceAnvil = new THREE.Group();
      sm.pieceAnvil.position.set(0, 0.64, 0);
      const hotM = new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.7, roughness: 0.5, emissive: 0x000000 });
      sm.pieceAnvil.material = hotM;
      for (let i = 0; i < 5; i++) { const b = mesh(new THREE.BoxGeometry(1, 1, 1), hotM, 0, 0, 0); sm.pieceAnvil.add(b); }
      g.add(sm.pieceAnvil);
    } else if (st.type === 'kiln') {
      // 숯가마: 앞 아궁이로 나무를 쌓아 넣고 불을 지핀 뒤 막는다. 타는 동안 꼭대기에서 흰 연기가 오른다
      const K = makeKiln({ W, stoneM: stoneM() }); g.add(K);
      sm.kDoor = mesh(K.userData.mouth, glowM(), 0, 0.02, 1.095, false); sm.kDoor.material.map = emberTex();
      g.add(sm.kDoor); sm.kSeal = C.bake(foldShadow(K.userData.seal)); g.add(sm.kSeal);
      sm.kSmoke = C.smokes([K.userData.vent], { color: 0xc4c0b8, thick: 0.52, rise: 3.4, wide: 1.7 }); g.add(sm.kSmoke.g);
      { const uv = K.userData.mouth.attributes.uv, P = K.userData.mouth.attributes.position; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 0.4 + 0.5, P.getY(i) / 0.36); }
      // 쌓은 나무: 아궁이 안에 켜켜이 보이고, 많을수록 옆에도 쌓인다 (300kg마다 한 무더기)
      const kr = (a, b) => hash3(a, b, 5);      // 아궁이 앞에 쌓은 장작은 woodkit.js가 그린다
      // 다 구운 숯: 긁어낸 숯 토막 더미 (결 따라 갈라진 막대)
      sm.kChar = new THREE.Group();
      for (let i = 0; i < 34; i++) { const a = i * 2.4, k = i / 34, R = 0.34 * Math.sqrt(1 - k), h = 0.03 + k * 0.17, w = 0.024 + kr(i, 1) * 0.022, c = mesh(new THREE.CylinderGeometry(w * 0.9, w, 0.13 + kr(i, 2) * 0.17, 5 + (i % 3)), B([0x1d1b1a, 0x252220, 0x171616][i % 3], { roughness: 0.55, flatShading: true }), Math.cos(a) * R, h, Math.sin(a) * R * 0.7); c.rotation.set(Math.PI / 2 + (kr(i, 3) - 0.5) * 0.9, kr(i, 4) * 3, kr(i, 5) * 6.28, 'YXZ'); sm.kChar.add(c); }
      sm.kChar.position.set(0, 0, 1.52); g.add(sm.kChar);
    }
    // 움직이거나 빛이 바뀌는 것만 남기고 합친다
    if (st.type === 'anvil') foldShadow(sm.rest); if (st.type === 'kiln') C.bake(foldShadow(sm.kChar));
    for (const k of ['fTop', 'fMouth', 'fSlag', 'fBloom', 'fBel', 'hCoal', 'hBed', 'hBel', 'pieceFire', 'pieceAnvil', 'rest', 'kDoor', 'kSeal', 'kChar']) if (sm[k]) sm[k].userData.live = true;
    return C.bake(foldShadow(g));
  }
  let smT = 0;
  const ease01 = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  /** 집게가 문 쇳덩이가 끌려 나오는 길 (가마 안 → 가마 앞 땅). t = 꺼내기를 시작한 뒤 초 */
  const bloomPath = (t, out) => { const k = ease01((t - 0.60) / 0.80); out.set(0.10 * k, 0.095 + 0.035 * Math.sin(k * Math.PI), 0.35 + 0.69 * k); return k; };
  function setHeat(m, T, k = 1) {
    const c = heatColor(T), on = T > 0.3;
    if (m.material.isMeshBasicMaterial) m.material.color.setHex(on ? c : 0x1a1210).multiplyScalar(on ? 1 + 1.5 * k * Math.max(0, T - 0.3) : 1);
    else { m.material.emissive.setHex(on ? c : 0); m.material.emissiveIntensity = on ? 1.5 * Math.max(0, T - 0.25) * 2 : 0; }
  }
  function syncSmithy(s, dt) {
    smT += dt;
    const w = s.work;
    if (sm.fTop) {
      // 보이는 불: 막 붙은 불은 쇠 빛깔로는 아직 검을 때라도 숯 사이에서 붉게 번지고, 쇳덩이를 꺼낸 뒤에는 천천히 잦아든다
      const on = !!w && w.kind === 'smelt', lit = on && (w.stage !== 'cold' || !!(w.hand && w.hand.t >= SMELT_HAND.light.at)), T = sm.T = (sm.T || 0) + ((on ? w.T : 0) - (sm.T || 0)) * Math.min(1, dt * (on ? 10 : 0.6)); sm.lit = Math.max(0, Math.min(1, (sm.lit || 0) + (lit ? dt / 0.9 : -dt / 2.5)));
      setHeat(sm.fTop, Math.max(T * (0.95 + Math.sin(smT * 7) * 0.05), sm.lit * 0.5), 1.5);
      setHeat(sm.fMouth, Math.max(T * 0.9, sm.lit * (0.66 + 0.035 * Math.sin(smT * 9))), 1.5); sm.fFire.userData.low = ease01((T - 0.36) / 0.26);
      sm.fGlow.material.opacity = Math.max(0, T - 0.3) * 0.8;
      sm.fGlow.material.color.setHex(heatColor(T));
      // 쇠똥은 흘러나와 검게 굳고, 다음에 불을 지필 때까지 가마 앞에 남는다
      const run = !!(w && w.tapped && w.kind === 'smelt'), idle = !w || w.kind !== 'smelt';
      sm.slagT = run || (idle && sm.slagT > 0) ? (sm.slagT || 0) + dt : 0;
      sm.fSlag.visible = sm.slagT > 0;
      if (sm.slagT > 0) { setHeat(sm.fSlag, Math.max(0.2, 0.98 - sm.slagT * 0.045), 1.2); const k = 1 - Math.exp(-sm.slagT * 1.5); sm.fSlag.scale.set(0.55 + 0.45 * k, 0.12 + 0.88 * k, 1); }
      // 쇳덩이: 집게가 문 때부터 끌려 나와 가마 앞에 놓이고, 한동안 거기서 식는다
      const B0 = sm.fBloom, h = w && w.hand && w.hand.k === 'pull' ? w.hand.t : null;
      if (h != null && h >= SMELT_HAND.pull.at && !B0.visible) { const k = Math.cbrt(Math.max(0.4, w.out || 4) / 4); B0.scale.set(k, k * 0.72, k); B0.visible = true; sm.bloomT = 0; }
      if (!idle && h == null) B0.visible = false;
      const e = h != null ? bloomPath(h, B0.position) : B0.visible ? bloomPath(9, B0.position) : bloomPath(0, B0.position);
      if (B0.visible) { const t = (sm.bloomT += dt); B0.rotation.set(e * 0.5, 0.4 + e * 0.5, e * 0.3); setHeat(B0, Math.max(0.2, 1.02 - Math.max(0, t - 0.6) * 0.045)); if (t > 24) B0.visible = false; }
    }
    if (sm.hCoal) {
      const melt = w && w.kind === 'cast' && ['melt', 'skim'].includes(w.stage), T = w && w.kind === 'forge' ? w.T : melt ? w.F : 0.25;
      setHeat(sm.hCoal, Math.max(0.45, T) * (0.95 + Math.sin(smT * 5) * 0.05), 1);
      sm.hGlow.material.opacity = 0.2 + Math.max(0, T - 0.4) * 0.6;
      // 달군 쇠: 화덕 곁에 서 있으면 불 속, 아니면 모루 위 (집게로 들고 다닌다)
      const forge = w && w.kind === 'forge';
      const inFire = forge && w.stage !== 'strike' && w.stage !== 'quench';
      sm.pieceFire.visible = !!(forge && inFire);
      if (sm.pieceAnvil) sm.pieceAnvil.visible = !!(forge && !inFire);
      if (forge) { setHeat(sm.pieceFire, w.T); if (sm.pieceAnvil) setHeat(sm.pieceAnvil, w.T); if (sm.pieceAnvil) {
        const left = w.seg.map((_, i) => (w.cells[0][i].left + w.cells[1][i].left) / (w.cells[0][i].n + w.cells[1][i].n)), N = left.length, u = 0.5, L = left.map((k) => 0.085 * (1 + 0.5 * (1 - k))), len = L.reduce((a, b) => a + b, 0);
        let x = -u * len;
        sm.pieceAnvil.children.forEach((m, i) => {
          m.visible = i < N;
          if (!m.visible) return;
          const k = left[i], h = 0.022 + 0.06 * k;
          m.scale.set(L[i], h, 0.055 + 0.05 * (1 - k)); m.position.set(x + L[i] / 2, h / 2, 0); x += L[i];
        });
      } }
    }
    // 풀무: 누르는 만큼 뚜껑이 내려가고, 놓으면 들린다. 쉴 때는 반쯤 내려앉아 있다
    for (const b of [sm.fBel, sm.hBel]) if (b) { const mine = w && !w.away && (w.kind === 'smelt' ? w.stage === 'burn' : w.stage === 'heat' || w.stage === 'melt') && (w.kind === 'smelt') === (b === sm.fBel), to = mine ? 1 - ease01(w.bel ? w.bel.u : 0) : 0.4, u = b.userData; u.k = (u.k ?? 0.4) + (to - (u.k ?? 0.4)) * Math.min(1, dt * (mine ? 24 : 4)); u.set(u.k); }
    // 바람을 밀 때마다 아가리의 불길이 치솟는다
    if (sm.fFire) { const u = sm.fFire.userData, T = sm.T || 0, to = Math.max(0, T - 0.45) * 0.9 + (w && w.on && w.kind === 'smelt' ? 0.55 : 0); u.gust += (to - u.gust) * Math.min(1, dt * (to > u.gust ? 9 : 3.4)); }
    if (sm.kDoor) {
      const k = s.kiln, lit = k && k.lit != null, ready = lit && s.day > k.lit;
      setHeat(sm.kDoor, lit && !ready ? 0.75 + Math.sin(smT * 3) * 0.08 : 0, 1);
      sm.kChar.visible = !!ready; sm.kSeal.visible = !!(lit && !ready);
      sm.kSmoke.g.visible = !!(lit && !ready); if (sm.kSmoke.g.visible) sm.kSmoke.step(smT, Math.min(1.25, C.lum() * 1.1));
    }
  }
  litter(0, 0, 0);      // 도끼밥 그물을 미리 만들어 둔다 (처음 찍을 때 멈칫하지 않게)
  return {
    /** 가마 앞 일의 자리(장면 좌표): 아궁이 mouth·아가리 rim·쇳덩이 bloom·풀무 손잡이 grip과 그 방향 gripQ, press = 뚜껑이 눌린 만큼 */
    furnaceAt() { const g = sm.fSt, o = sm.fAt; if (!g) return null; g.updateWorldMatrix(true, false); const at = (k, x, y, z) => g.localToWorld((o[k] ||= new THREE.Vector3()).set(x, y, z)), b = sm.fBloom.position, G = sm.fBel.userData.grip; at('mouth', 0, 0.13, 0.47); at('rim', 0, 1.42, 0); at('bloom', b.x, b.y, b.z); G.updateWorldMatrix(true, false); G.getWorldPosition(o.grip ||= new THREE.Vector3()); G.getWorldQuaternion(o.gripQ ||= new THREE.Quaternion()); o.press = 1 - (sm.fBel.userData.k ?? 1); return o; },
    root, reset, sledLogs, logMesh, cutPoint, sawPoint, limbPoint, struck, litter, sawdust, over, undergrowth, station,
    sync(s, dt, cam, near) {
      syncTrees(s, dt, cam, s.player);
      syncLogs(s, dt); cutOff = null;
      syncHouse(s, near);
      syncSmithy(s, dt);
    },
  };
}
