// room.js — 누나의 집 안 3D (그리기만): 식탁·화덕·창턱·매형의 작업대가 한 칸에 있다. 자리는 npc.mjs의 ROOM과 그 SPOT(t0~t3 식탁, w0~w2 작업대)과 짝
// 마을 지도에서 먼 빈자리에 지어 두고 집 안 장면에서만 보인다. 벽은 안쪽 면만 있어 카메라가 벽 밖에서 들여다봐도 된다. 1칸 = 1.6m
import * as THREE from 'three';
import { ROOM } from './npc.mjs';

export function createRoom({ kit, W, U, mesh, lumpy, model, makeFire, gear }) {
  const root = new THREE.Group(), g = new THREE.Group(), X = ROOM.w / 2, Z = ROOM.d / 2, H = 1.52, V3 = (x, y, z) => new THREE.Vector3(x, y, z), M = kit.M, box = kit.box, cyl = kit.cyl, strut = kit.strut; root.add(g); root.position.set(ROOM.x, 0, ROOM.z); root.visible = false;
  const lathe = (pts, n = 22) => { const q = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n); q.computeVertexNormals(); return q; };
  const bm = M.beam(0x6e543c), bl = M.beam(0x8a6a4a), pl = M.plank(0x9c7c58), fl = M.plank(0x8a6e50), lime = M.plaster(0xe8d8bc), clay = W('clay', 0xb8805a, 2.2, { roughness: 0.55 }), glaze = W('clay', 0xd8ccb4, 2.2, { roughness: 0.4 }), ir = M.iron(), st = W('rockv', 0xa89a84, 0.8, {}, 1.1);

  // ---- 바닥·벽·천장 ----
  for (let i = 0; i < 9; i++) box(g, ROOM.w + 0.2, 0.03, 0.262, fl, 0, -0.017 - (i % 3) * 0.0012, -Z + 0.13 + i * 0.27);
  const wall = (w, x, z, ry) => { const q = mesh(new THREE.PlaneGeometry(w, H, Math.round(w * 4), 6), lime, x, H / 2, z); q.rotation.y = ry; g.add(q); return q; };
  wall(ROOM.w, 0, -Z, 0); wall(ROOM.w, 0, Z, Math.PI); wall(ROOM.d, -X, 0, Math.PI / 2); wall(ROOM.d, X, 0, -Math.PI / 2);
  { const c = mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), M.plank(0x7a5f44), 0, H, 0); c.rotation.x = Math.PI / 2; g.add(c); for (const x of [-1.02, -0.34, 0.34, 1.02]) box(g, 0.085, 0.10, ROOM.d, bm, x, H - 0.05, 0); }
  // 벽 속의 기둥과 도리 (목골): 안쪽으로 조금 나와 있다
  for (const [x, z] of [[-X, -Z], [X, -Z], [-X, Z], [X, Z], [-0.2, -Z], [-0.2, Z], [X, 0.35], [-X, -0.62]]) box(g, 0.10, H, 0.10, bm, x, H / 2, z);
  for (const z of [-Z, Z]) { box(g, ROOM.w, 0.085, 0.07, bm, 0, 0.92, z); box(g, ROOM.w, 0.10, 0.08, bm, 0, H - 0.05, z); box(g, ROOM.w, 0.075, 0.075, bm, 0, 0.03, z); }
  for (const x of [-X, X]) { box(g, 0.08, 0.10, ROOM.d, bm, x, H - 0.05, 0); box(g, 0.075, 0.075, ROOM.d, bm, x, 0.03, 0); } box(g, 0.07, 0.08, ROOM.d, bm, X, 0.92, 0);
  strut(g, V3(-X + 0.01, 0.92, -0.66), V3(-X + 0.01, H - 0.08, -Z + 0.08), 0.07, 0.05, bm); strut(g, V3(-0.24, 0.94, -Z + 0.01), V3(-0.72, H - 0.10, -Z + 0.01), 0.07, 0.05, bm);

  // ---- 창 (서쪽, 식탁의 내 자리 등 뒤) ----
  const pane = new THREE.MeshBasicMaterial({ color: 0x8898a8, toneMapped: true }), sky = new THREE.Color();
  { const x = -X + 0.012, z = 0.12, w = 0.62, y0 = 0.60, h = 0.52; const p = mesh(new THREE.PlaneGeometry(w, h), pane, x, y0 + h / 2, z, false); p.rotation.y = Math.PI / 2; p.receiveShadow = false; g.add(p);
    for (const s of [-1, 1]) box(g, 0.07, h + 0.10, 0.05, bl, x + 0.012, y0 + h / 2, z + s * (w / 2 + 0.02)); box(g, 0.07, 0.055, w + 0.12, bl, x + 0.012, y0 + h + 0.02, z); box(g, 0.16, 0.035, w + 0.16, bl, x + 0.06, y0 - 0.017, z);      // 창턱
    box(g, 0.03, h, 0.022, bl, x + 0.014, y0 + h / 2, z); box(g, 0.03, 0.022, w, bl, x + 0.014, y0 + h * 0.55, z); }

  // ---- 화덕 (북쪽): 돌 벽난로에 솥 하나 ----
  { const x = 0.40, z = -Z + 0.17, w = 0.74; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const q = mesh(kit.pebble(30 + i + s * 7), st, x + s * (w / 2 - 0.06), 0.08 + i * 0.135, z - 0.01); q.scale.set(0.22, 0.17, 0.30); q.rotation.y = i * 1.3; g.add(q); }
    box(g, w + 0.10, 0.085, 0.36, bm, x, 0.64, z); box(g, w - 0.06, 0.05, 0.40, st, x, 0.012, z + 0.02); const back = box(g, w - 0.14, 0.60, 0.03, W('rockv', 0x3a332c, 0.8, {}, 1.0), x, 0.32, -Z + 0.03); back.castShadow = false;
    const hood = mesh(new THREE.CylinderGeometry(0.20, 0.50, H - 0.68, 4, 1, true), lime, x, 0.68 + (H - 0.68) / 2, -Z + 0.02); hood.rotation.y = Math.PI / 4; hood.scale.set(1.1, 1, 0.62); g.add(hood);
    for (let i = 0; i < 4; i++) { const q = mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 7), M.bark(0x5a4a40), x + (i - 1.5) * 0.045, 0.075 + (i % 2) * 0.035, z + 0.02); q.rotation.set(Math.PI / 2 - 0.2, 0, i * 0.7 - 1); g.add(q); }
    const f = makeFire(0.62, 1.5); f.position.set(x, 0.09, z + 0.03); f.userData.day = 1; f.userData.on = () => root.visible; g.add(f);
    strut(g, V3(x - 0.27, 0.56, z), V3(x + 0.06, 0.56, z), 0.014, 0.014, ir); cyl(g, 0.005, 0.005, 0.16, 5, ir, x, 0.485, z);
    g.add(mesh(lathe([[0, 0], [0.075, 0.004], [0.118, 0.045], [0.124, 0.095], [0.108, 0.135], [0.118, 0.143], [0.110, 0.150], [0.098, 0.136], [0.108, 0.09], [0, 0.03]], 24), ir, x, 0.275, z + 0.01)); }

  // ---- 식탁: 판자 상과 걸상 넷 ----
  const TX = -0.55, TZ = 0.10, TH = 0.46;
  for (const z of [-0.19, 0, 0.19]) box(g, 0.98, 0.032, 0.186, pl, TX, TH - 0.016, TZ + z);
  for (const sx of [-1, 1]) { for (const sz of [-1, 1]) strut(g, V3(TX + sx * 0.38, 0, TZ + sz * 0.22), V3(TX + sx * 0.36, TH - 0.05, TZ + sz * 0.18), 0.05, 0.05, bm); box(g, 0.05, 0.05, 0.46, bm, TX + sx * 0.36, TH - 0.058, TZ); } strut(g, V3(TX - 0.36, 0.15, TZ), V3(TX + 0.36, 0.15, TZ), 0.04, 0.04, bm);
  const stool = (x, z, k = 0) => { const s = new THREE.Group(); s.add(mesh(new THREE.CylinderGeometry(0.135, 0.128, 0.034, 16), bl, 0, 0.271, 0)); for (let i = 0; i < 3; i++) { const a = i * 2.094 + k; strut(s, V3(Math.cos(a) * 0.125, 0, Math.sin(a) * 0.125), V3(Math.cos(a) * 0.075, 0.256, Math.sin(a) * 0.075), 0.026, 0.026, bm); } s.position.set(x, 0, z); g.add(s); return s; };
  const seat = (k) => [ROOM.at[k][0], ROOM.at[k][1]]; ['t0', 't1', 't2', 't3', 'w2'].forEach((k, i) => stool(...seat(k), i));
  // 상에 오른 것: 사발 넷·숟가락·등잔. 보리죽의 높이는 넉넉한 정도, 곁들인 것은 그날 먹은 것(meal)
  const spoonGeo = (bend = 0) => { const q = new THREE.Group(), c = new THREE.CatmullRomCurve3([V3(0, 0.004, 0.02), V3(0, 0.010, 0.05), V3(-bend * 0.3, 0.012, 0.09), V3(-bend, 0.009, 0.132)]), wd = M.beam(0xc89a68); q.add(mesh(new THREE.TubeGeometry(c, 12, 0.0042, 6), wd)); const b = mesh(new THREE.SphereGeometry(0.020, 14, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), wd, 0, 0.013, 0); b.material = wd.clone(); b.material.side = THREE.DoubleSide; b.scale.set(0.82, 0.62, 1.12); q.add(b); return q; };
  const porridge = W('clay', 0xe0cfa4, 3.0, { roughness: 0.6 }), bowls = [], spoons = [];
  ['t0', 't1', 't2', 't3'].forEach((k, i) => {
    const [x, z] = seat(k), dx = TX - x, dz = TZ - z, L = Math.hypot(dx, dz), px = x + dx / L * (L - (i % 2 ? 0.17 : 0.34)), pz = z + dz / L * (L - (i % 2 ? 0.17 : 0.34)), R0 = 0.062;
    g.add(mesh(lathe([[0, 0.004], [R0 * 0.45, 0], [R0 * 0.5, 0.006], [R0 * 0.92, R0 * 0.55], [R0, R0 * 0.72], [R0 * 0.93, R0 * 0.72], [R0 * 0.80, R0 * 0.5], [0, R0 * 0.20]], 22), i % 2 ? glaze : clay, px, TH + 0.001, pz));
    const c = mesh(new THREE.CircleGeometry(R0 * 0.84, 20), porridge, px, TH + R0 * 0.56, pz, false); c.rotation.x = -Math.PI / 2; c.userData.live = true; g.add(c); bowls.push(c);
    const s = spoonGeo(k === 't0' ? 0.016 : 0), a = Math.atan2(-dx, -dz); s.position.set(px + Math.cos(a) * 0.105, TH + 0.001, pz - Math.sin(a) * 0.105); s.rotation.y = a; s.userData.live = true; g.add(s); spoons.push(s);
  });
  const sill = spoonGeo(0.016); sill.position.set(-X + 0.085, 0.602, 0.27); sill.rotation.y = 2.5; sill.userData.live = true; g.add(sill);
  const lamp = model('tallow', 0.62); lamp.position.set(TX + 0.02, TH, TZ - 0.02); g.add(lamp); { const f = makeFire(0.17, 3.4); f.position.set(TX + 0.02, TH + 0.030, TZ + 0.030); f.userData.day = 1; f.userData.on = () => root.visible; g.add(f); }
  const extra = {}; { const put = (k, o, x, z) => { o.position.x += TX + x; o.position.y += TH; o.position.z += TZ + z; o.userData.live = true; o.visible = false; g.add(o); extra[k] = o; };
    const board = (o) => { const q = new THREE.Group(); q.add(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 18), bl, 0, 0.007, 0), ...o); return q; };
    put('food:cheese', board([(() => { const c = mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.044, 20, 1, false, 0, Math.PI * 1.55), W('clay', 0xf0e2b4, 3.0, { roughness: 0.55, side: THREE.DoubleSide }), 0, 0.036, 0); return c; })()]), 0.17, 0.02);
    put('food:bread', board([(() => { const c = mesh(lumpy(0.060, 2, 31, 0.05), W('clay', 0xb8783c, 3.4, { roughness: 0.75 }), 0, 0.046, 0); c.scale.set(1.35, 0.74, 0.95); return c; })()]), -0.17, 0.0);
    put('green', (() => { const q = new THREE.Group(), leaf = M.cloth(0x6a8a3c); q.add(mesh(lathe([[0, 0.003], [0.030, 0], [0.066, 0.030], [0.072, 0.040], [0.064, 0.038], [0, 0.012]], 20), glaze)); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.010 + 0.036 * Math.sqrt(i / 16), l = mesh(new THREE.CircleGeometry(0.022, 7), leaf, Math.cos(a) * r, 0.032 + (i % 4) * 0.006, Math.sin(a) * r, false); l.rotation.set(-1.2 + (i % 3) * 0.4, a, (i % 5) * 0.3); q.add(l); } return q; })(), 0.10, -0.16);
    put('dish', (() => { const q = new THREE.Group(); q.add(mesh(lathe([[0, 0.004], [0.040, 0], [0.084, 0.050], [0.090, 0.062], [0.082, 0.062], [0, 0.016]], 22), clay)); const c = mesh(new THREE.CircleGeometry(0.076, 20), W('mud', 0xb07a42, 2.4, { roughness: 0.3 }), 0, 0.052, 0, false); c.rotation.x = -Math.PI / 2; q.add(c); return q; })(), -0.12, 0.15); }

  // ---- 살림: 선반·보리 자루·통·문·못에 건 것 ----
  box(g, 0.86, 0.028, 0.17, bl, -0.78, 1.10, -Z + 0.10); for (const x of [-1.12, -0.44]) box(g, 0.03, 0.10, 0.14, bm, x, 1.045, -Z + 0.09);
  [[-1.08, 0.050, clay], [-0.94, 0.040, glaze], [-0.80, 0.056, clay], [-0.63, 0.044, glaze], [-0.50, 0.050, clay]].forEach(([x, r, m], i) => g.add(mesh(i % 2 ? lathe([[0, 0.004], [r * 0.6, 0], [r, r * 0.6], [r * 0.95, r * 0.72], [r * 0.8, r * 0.5], [0, r * 0.2]]) : lathe([[0, 0], [r * 0.8, 0], [r * 1.05, r * 0.9], [r * 0.9, r * 1.9], [r * 0.55, r * 2.3], [r * 0.62, r * 2.5], [r * 0.5, r * 2.5], [0, r * 2.2]]), m, x, 1.114, -Z + 0.10)));
  { const s = kit.sack(44, 0xb09a70); s.position.set(1.30, 0, -0.93); g.add(s); const s2 = kit.sack(57, 0xa08a62); s2.position.set(1.05, 0, -1.00); s2.rotation.y = 1.2; g.add(s2); const b = model('barrel', 0.62); b.position.set(-1.36, 0, -1.00); g.add(b); const u = model('bucket', 0.72); u.position.set(-1.02, 0, -1.02); g.add(u); }
  { const x = 0.62, z = Z - 0.012; for (let i = 0; i < 4; i++) box(g, 0.135, 1.14, 0.03, M.plank(0x84664a), x - 0.205 + i * 0.137, 0.57, z); for (const y of [0.22, 0.92]) box(g, 0.54, 0.05, 0.02, ir, x, y, z - 0.02); for (const s of [-1, 1]) box(g, 0.07, 1.22, 0.07, bl, x + s * 0.31, 0.61, z); box(g, 0.70, 0.07, 0.07, bl, x, 1.23, z);
    box(g, 0.62, 0.06, 0.025, bl, -0.72, 1.02, Z - 0.02); for (let i = 0; i < 4; i++) { const p = cyl(g, 0.009, 0.011, 0.07, 6, bl, -0.96 + i * 0.16, 1.02, Z - 0.06); p.rotation.x = Math.PI / 2 - 0.25; } }
  const cloak = (x, c, h, w) => { const q = new THREE.PlaneGeometry(w, h, 10, 8), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i) / h; p.setX(i, p.getX(i) * (0.28 + 0.72 * Math.min(1, v * 1.6))); p.setZ(i, Math.sin(p.getX(i) * 52) * 0.016 * v); } q.computeVertexNormals(); const m = mesh(q, M.cloth(c), x, 1.0 - h / 2, Z - 0.075); m.rotation.y = Math.PI; g.add(m); }; cloak(-0.80, 0x6a5a48, 0.62, 0.30); cloak(-0.48, 0x7a4a3c, 0.52, 0.26);
  // 내 가방: 처음에는 걸상 옆 바닥에, 못이 비면 문 옆 못에
  const bag = kit.sack(23, 0x7c6242); bag.scale.setScalar(0.62); bag.userData.live = true; g.add(bag);

  // ---- 매형의 작업대 (동쪽) ----
  const BX = 0.99, BZ = 0.14, BH = 0.47; box(g, 0.32, 0.05, 0.96, bl, BX, BH - 0.025, BZ); for (const sx of [-1, 1]) for (const sz of [-1, 1]) strut(g, V3(BX + sx * 0.12, 0, BZ + sz * 0.40), V3(BX + sx * 0.11, BH - 0.05, BZ + sz * 0.38), 0.055, 0.055, bm); box(g, 0.24, 0.03, 0.80, pl, BX, 0.13, BZ);
  { const wd = M.beam(0xd0a878); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = mesh(new THREE.TorusGeometry(0.010 + (i % 4) * 0.004, 0.0022, 3, 9, 3.6 + (i % 3)), wd, BX + 0.02 + Math.cos(a) * 0.05 * Math.sqrt(i / 4), (i % 3 ? 0.004 : BH + 0.006), BZ + 0.10 + Math.sin(a) * 0.10 * Math.sqrt(i / 4), false); q.rotation.set(1.2 + (i % 3) * 0.3, a, 0); if (i % 3) q.position.x -= 0.10; g.add(q); } const blank = mesh(new THREE.BoxGeometry(0.035, 0.030, 0.17), wd, BX + 0.05, BH + 0.015, BZ - 0.04); blank.rotation.y = 0.4; g.add(blank);
    const k = gear.make('knife'); k.scale.setScalar(0.62); k.rotation.set(Math.PI / 2, 0, 1.1); k.position.set(BX - 0.05, BH + 0.008, BZ + 0.02); g.add(k); }
  const sale = []; for (let i = 0; i < 6; i++) { const s = spoonGeo((i % 3 - 1) * 0.006); s.position.set(BX - 0.03 + (i % 2) * 0.045, BH + 0.001 + Math.floor(i / 4) * 0.012, BZ - 0.28 - (i % 4) * 0.026); s.rotation.y = 1.45 + (i % 3) * 0.12; s.userData.live = true; g.add(s); sale.push(s); }
  const pick = gear.make('pick', 1); pick.scale.setScalar(0.62); pick.rotation.set(0, 0.22, 0.05 - Math.PI / 2); pick.position.set(BX - 0.33, 0.013, BZ + 0.31); pick.userData.live = true; g.add(pick);      // 작업대 아래로 자루가 비죽 나와 있다
  const L2 = model('tallow', 0.62); L2.position.set(BX, BH, BZ + 0.36); g.add(L2); { const f = makeFire(0.17, 3.0); f.position.set(BX, BH + 0.030, BZ + 0.41); f.userData.day = 1; f.userData.on = () => root.visible; g.add(f); }

  root.updateMatrixWorld(true); kit.bake(g, 22);
  const P = (x, y, z) => [ROOM.x + x, y, ROOM.z + z];
  const R = {
    root, kind: '', ready: false,
    /** 장면마다 상과 작업대를 차린다. o = { kind 'table'|'work', spoon 'sill'|'table'|'none', used 먹은 물건들, short 모자란 몫 0~1, sale 팔 숟가락 수, pick 곡괭이가 있나, hung 가방을 걸었나 } */
    set(o) {
      R.kind = o.kind; root.visible = true; R.spoon(o.spoon || 'table'); const lack = Math.min(1, o.short || 0); bowls.forEach((c, i) => { c.position.y = TH + 0.062 * (0.56 - 0.26 * lack); c.scale.setScalar(1 - 0.24 * lack); void i; });
      const has = (f) => (o.used || []).some((u) => u.n > 0.05 && f(u.w)); extra['food:cheese'].visible = has((w) => w === 'food:cheese'); extra['food:bread'].visible = has((w) => w === 'food:bread'); extra.green.visible = has((w) => w.startsWith('herb:')); extra.dish.visible = has((w) => w.startsWith('dish:'));
      sale.forEach((s, i) => { s.visible = i < (o.sale || 0); }); pick.visible = !!o.pick; if (o.hung) { bag.position.set(-0.64, 0.68, Z - 0.13); } else bag.position.set(-1.22, 0, 0.42);
    },
    spoon(at) { spoons[0].visible = at === 'table'; sill.visible = at === 'sill'; },
    hide() { R.kind = ''; root.visible = false; },
    sky(c) { pane.color.copy(sky.copy(c).multiplyScalar(0.9)); },
    /** 이야기의 가운데와 자리 전체를 보는 카메라 (aspect = 화면 가로/세로, act = 지금 줄의 화면 일) */
    stage: { get c() { return R.kind === 'work' ? P(0.72, 0.7, 0.05) : P(TX, 0.7, TZ); },
      wide(aspect, act) {
        const tall = aspect < 1; if (act === 'sill') return { pos: P(-1.12, 0.90, 0.62), look: P(-1.46, 0.61, 0.25), fov: tall ? 46 : 32 };
        if (R.kind === 'work') return act === 'pick' ? { pos: P(0.52, 0.60, 0.97), look: P(0.80, 0.05, 0.42), fov: tall ? 50 : 34 } : { pos: P(-0.70, tall ? 1.30 : 1.16, 1.08), look: P(tall ? 1.05 : 0.86, tall ? 0.40 : 0.55, tall ? -0.14 : 0.02), fov: tall ? 70 : 42 };
        return { pos: P(0.62, 1.35, 1.11), look: P(tall ? -0.48 : -0.50, tall ? 0.36 : 0.49, 0.09), fov: tall ? 74 : 48 };      // 매형과 시어머니의 머리 사이로 나와 누나의 얼굴이 다 보이는 자리
      } },
  };
  return R;
}
