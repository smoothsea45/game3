// 의식주 — 숲·통나무·집 짓기 3D (그리기만: 상태를 읽어 맞춘다)
// scene.js가 재질·도형 도우미를 넘겨준다
import { TREES, FOREST, HOUSE, SMITHY, KILN, METALS, heatColor } from './data.mjs';
import * as FO from './forest.mjs';
import * as HO from './house.mjs';
import { rng, hash } from './world.mjs';
import { foldShadow } from './merge.js';
import { makeAnvil, makeStump, makeForgeHammer, makeTongs, makeBellows, makeBloomery, makeKiln } from './forgekit.js';

export function createHomeScene(C) {
  const { THREE, mesh, W, B, U, lumpy } = C;
  const root = new THREE.Group();
  const N = FOREST.sectors;
  const CUT_Y = 0.42;   // 도끼질 높이(땅에서 m)

  // ---- 재질 ----
  const barkMat = (sp) => (sp === 'oak' ? W('oak', 0xb8b0a0, 1.6) : W('bark', 0xb8aa98, 1.2));
  const freshMat = () => W('cutwood', 0xf0d8a8, 2.2);   // 갓 벤 나무 속
  // 잎: 실사 솔가지·잎 무더기 그림을 엇갈린 카드에 붙인다 (알파 잘라내기)
  const FOL = {};
  const folBase = (sp) => (FOL[sp] ||= new THREE.MeshStandardMaterial({ map: C.FOL[sp === 'pine' ? 'pine' : 'leaf'], alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }));
  const core = (sp, k) => B(sp === 'pine' ? [0x1a2a16, 0x1e3018, 0x182614][k % 3] : [0x26361a, 0x2c3c1c, 0x223018][k % 3], { roughness: 0.95 });
  const fade = new Map();   // 나무마다 잎 재질(광부를 가리면 흐리게)
  function crownMat(t) {
    if (!fade.has(t.id)) {
      const m = folBase(t.sp).clone(), c = core(t.sp, t.id).clone();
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

  // 밑동(도끼 자국): 원통 꼭짓점을 칸마다 현으로 잘라 안으로 민다. 파인 면은 갓 벤 나무 재질
  function baseGeo(t, y0, y1) {
    const R = t.dia / 2, seg = 28, hs = 16;
    const g = new THREE.CylinderGeometry(R * Math.pow(1 - y1 / t.h, 0.8), R * 1.06, y1 - y0, seg, hs, false);      // 위 끝 굵기 = 이어지는 줄기 굵기 (사이에 턱이 지지 않게)
    g.translate(0, (y0 + y1) / 2, 0);
    const p = g.attributes.position, cut = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const r0 = Math.hypot(x, z);
      if (r0 < 1e-4) continue;
      const th = Math.atan2(z, x);
      let r = r0;
      for (let k = 0; k < N; k++) {
        if (t.cuts[k] <= 0) continue;
        // 홈은 V자: 가운데 높이에서 가장 깊다 (벌어진 폭 ≈ 깊이의 0.9배)
        const open = Math.max(0.04, t.cuts[k] * 0.9);
        const dv = t.cuts[k] * Math.max(0, 1 - Math.abs(y - CUT_Y) / open);
        if (dv <= 0) continue;
        const c = Math.cos(th - (k / N) * Math.PI * 2);
        if (c <= 0.01) continue;
        r = Math.min(r, (R - dv) / c);
      }
      if (r < r0 - 0.002) { cut[i] = 1; const s = Math.max(0.002, r) / r0; p.setX(i, x * s); p.setZ(i, z * s); }
    }
    if (t.sp === 'pine') bend(t, p);
    // 파인 꼭짓점이 든 삼각형은 둘째 묶음(속살 재질)으로
    const idx = g.index.array, a = [], b = [];
    for (let i = 0; i < idx.length; i += 3) (cut[idx[i]] || cut[idx[i + 1]] || cut[idx[i + 2]] ? b : a).push(idx[i], idx[i + 1], idx[i + 2]);
    g.setIndex([...a, ...b]);
    g.clearGroups();
    g.addGroup(0, a.length, 0);
    g.addGroup(a.length, b.length, 1);
    g.computeVertexNormals();
    return g;
  }
  const bend = (t, p) => { const ph = (t.id % 7) * 0.9; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / t.h; p.setX(i, p.getX(i) + Math.sin(y * 3.5 + ph) * 0.18 * y); p.setZ(i, p.getZ(i) + Math.cos(y * 2.7 + ph) * 0.12 * y); } };
  // 줄기: 위로 갈수록 가늘다 (y0~y1), 소나무는 조금 굽는다
  function trunkGeo(t, y0, y1) {
    const r0 = t.dia / 2 * Math.pow(1 - y0 / t.h, 0.8), r1 = Math.max(0.03, t.dia / 2 * Math.pow(1 - y1 / t.h, 0.8));
    const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 28, 6, false);
    g.translate(0, (y0 + y1) / 2, 0);
    if (t.sp === 'pine') { bend(t, g.attributes.position); g.computeVertexNormals();
    }
    return g;
  }
  // 수관(잎): 소나무 = 위쪽에 층층이 납작한 솔잎 방석, 참나무 = 둥글고 큰 잎 무더기. 속은 어두운 덩이로 채워 비치지 않게
  function crown(t) {
    const g = new THREE.Group(), r = rng(hash(t.id, 77)), F = crownMat(t);
    const pine = t.sp === 'pine', n = pine ? 6 : 6;
    const y0 = t.h * (pine ? 0.6 : 0.5), spread = (pine ? 1.0 : 1.5) + t.dia * 3;
    const ph = (t.id % 7) * 0.9;
    const clusters = [];
    for (let i = 0; i < n; i++) {
      const y = y0 + (t.h - y0) * (i / n) * 0.9 + r() * 0.3;
      const yy = y / t.h, a = r() * 6.28, d = spread * (pine ? 0.6 : 0.45) * (1 - (i / n) * 0.5) * (0.3 + r() * 0.7);
      const rad = (pine ? 0.75 : 1.0) * spread * (0.55 + r() * 0.35) * (1 - (i / n) * 0.35);
      const x = Math.cos(a) * d + (pine ? Math.sin(yy * 3.5 + ph) * 0.18 * yy : 0), z = Math.sin(a) * d + (pine ? Math.cos(yy * 2.7 + ph) * 0.12 * yy : 0);
      clusters.push({ x, y, z, rad, n: pine ? 12 : 16, size: rad * (pine ? 0.95 : 0.85), flat: pine ? 0.25 : 0.7, tilt: pine ? 0.5 : 1.5, flatCards: pine });
      const c = mesh(lumpy(rad * 0.5, 2, hash(t.id, i), 0.3), F.c, x, y, z);
      c.scale.y = pine ? 0.4 : 0.7;
      g.add(c);
    }
    const leaf = mesh(cardsGeo(clusters, r), F.m); g.add(leaf);
    // 가지: 줄기에서 잎 무더기로 비스듬히 올라가는 짧은 가지, 아래쪽엔 말라 떨어진 가지 그루터기
    const bk = barkMat(t.sp);
    for (const cl of clusters.slice(0, 4)) {
      const dx = cl.x, dz = cl.z, dy = 0.6, len = Math.hypot(dx, dy, dz);
      if (len < 0.3) continue;
      const br = mesh(new THREE.CylinderGeometry(0.02, 0.045, len, 5), bk, dx / 2, cl.y - dy / 2, dz / 2);
      br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
      g.add(br);
    }
    for (let i = 0; i < 5; i++) {
      const y = 2 + r() * (y0 - 2.5), a = r() * 6.28, len = 0.15 + r() * 0.25;
      const st = mesh(new THREE.CylinderGeometry(0.012, 0.03, len, 4), bk, Math.cos(a) * (t.dia / 2 + len / 2), y, Math.sin(a) * (t.dia / 2 + len / 2), false);
      st.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3);
      g.add(st);
    }
    return g;
  }

  // ---- 나무 한 그루 ----
  // 무리: root(자리) → stump(그루터기·도끼 자국) + pivot(밑동 높이에서 넘어가는 몸통: 줄기·잎)
  const trees = new Map();
  function treeKey(t) { return `${t.st}:${t.cuts.join(',')}:${t.st === 'down' ? t.next : ''}`; }
  function makeTree(t) {
    const g = new THREE.Group();
    g.position.set(t.x, 0, t.z);
    const bm = barkMat(t.sp), fm = freshMat();
    const u = g.userData = { t, key: treeKey(t) };
    if (t.st === 'up') {
      // 선 나무: 밑동(자국)부터 꼭대기까지
      const cut = t.cuts.some((c) => c > 0), base = mesh(baseGeo(t, 0, 1.0), cut ? [bm, fm] : bm); if (cut) g.add(base);
      const top = u.top = new THREE.Group();
      top.add(mesh(trunkGeo(t, 1.0, t.h * 0.97), bm), crown(t));
      g.add(top);
      // 땅에 박힌 뿌리 굴곡
      const low = new THREE.Group(); g.add(low); if (!cut) low.add(base);
      for (let i = 0; i < 4; i++) { const a = i * 1.6 + t.id; const rt = mesh(new THREE.CylinderGeometry(0.02, t.dia * 0.22, 0.5, 6), bm, Math.cos(a) * t.dia * 0.5, 0.06, Math.sin(a) * t.dia * 0.5); rt.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3); low.add(rt); }
      foldShadow(g); C.bake(top, 14, true); C.bake(low); return g;
    }
    // 그루터기 (자른 면은 갓 벤 빛깔, 쪼개졌으면 들쭉날쭉)
    const stH = CUT_Y + 0.02;
    const st = mesh(new THREE.CylinderGeometry(t.dia / 2 * 0.98, t.dia / 2 * 1.06, stH, 20), [bm, fm, fm], 0, stH / 2, 0);
    g.add(st);
    if (t.clean === false) {
      const sp = mesh(new THREE.BoxGeometry(t.dia * 0.35, 0.35, t.dia * 0.5), fm, Math.cos(t.dir + Math.PI) * t.dia * 0.2, stH + 0.15, Math.sin(t.dir + Math.PI) * t.dia * 0.2);
      sp.rotation.y = -t.dir;
      g.add(sp);
    }
    if (t.st === 'stump') return g;
    // 넘어가는/누운 몸통: 밑동 높이에서 dir 쪽으로 돈다
    const pivot = u.pivot = new THREE.Group();
    pivot.position.y = stH;
    g.add(pivot);
    const body = new THREE.Group();
    pivot.add(body);
    const L = FOREST.logLen, logs = FO.logsOf(t), from = t.st === 'down' ? (t.next || 0) * L : 0;
    // 토막 낸 만큼 앞쪽 줄기가 없다
    body.add(mesh(trunkGeo(t, Math.max(0.02, from), t.h * 0.97), bm));
    if (from > 0) body.add(mesh(new THREE.CircleGeometry(FO.diaAt(t, from) / 2, 16), fm, 0, from + 0.001, 0).rotateX(Math.PI / 2));
    else body.add(mesh(new THREE.CircleGeometry(t.dia / 2, 16), fm, 0, 0.001, 0).rotateX(Math.PI / 2));
    body.add(crown(t));
    // 톱질할 자리: 줄기에 감긴 분필 줄
    if (t.st === 'down' && t.next < logs.length) {
      const y = (t.next + 1) * L, r = FO.diaAt(t, y) / 2;
      const mark = mesh(new THREE.TorusGeometry(r + 0.004, 0.006, 6, 24), B(0xe8e0c8, { roughness: 1 }), 0, y, 0, false);
      mark.rotation.x = Math.PI / 2;
      body.add(mark);
      u.kerf = mesh(new THREE.BoxGeometry(r * 2.1, 0.012, 0.01), B(0x2a2018, { roughness: 1 }), 0, y, r, false);
      body.add(u.kerf);
      u.kerfR = r;
    }
    // 쓰러진 쪽: 몸통의 +Y를 dir 쪽 땅으로 눕힌다 (z축으로 -기울인 다음 y축으로 dir만큼 돌림)
    if (u.kerf) u.kerf.userData.live = true;
    foldShadow(pivot); C.bake(body, 14, true);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = -t.dir;
    return g;
  }
  function syncTrees(s, dt, cam, player) {
    const live = new Set();
    for (const t of s.trees) {
      live.add(t.id);
      let g = trees.get(t.id);
      const key = treeKey(t);
      if (g && g.userData.key !== key) { root.remove(g); dispose(g); g = null; }
      if (!g) { g = makeTree(t); trees.set(t.id, g); root.add(g); }
      const u = g.userData;
      u.t = t;
      if (u.pivot) {
        const a = t.st === 'fall' ? FO.fallAngle(t.ft) : Math.PI / 2 - 0.035;
        u.pivot.rotation.z = -a;
        if (t.st === 'fall' && t.ft > FOREST.fallT - 0.06 && !u.thud) { u.thud = true; C.onTreeDown && C.onTreeDown(t); }
      }
      if (u.kerf) {
        const sp = t.st === 'down' ? FO.strokesFor(t, t.next) : 1;
        const f = Math.min(1, (t.prog || 0) / sp);
        u.kerf.scale.y = 1 + f * 2;
        u.kerf.position.z = u.kerfR * (1 - f * 1.6);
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
        F.m.alphaTest = 0.4 * Math.max(0.3, F.opacity);
        F.m.depthWrite = F.c.depthWrite = F.opacity > 0.95;
        F.c.visible = F.opacity > 0.9;
        if (u.top && u.hid !== F.opacity < 0.5) { u.hid = F.opacity < 0.5; u.top.traverse((o) => { if (o.isMesh && o.material !== F.m && o.material !== F.c) { o.userData.mat ||= o.material; o.material = u.hid ? ghost : o.userData.mat; } }); }
      }
    }
    for (const [id, g] of trees) if (!live.has(id)) { root.remove(g); dispose(g); trees.delete(id); }
  }

  // ---- 통나무 토막 ----
  function logMesh(L) {
    const g = new THREE.Group();
    const r = L.dia / 2;
    const c = mesh(new THREE.CylinderGeometry(r * 0.94, r, L.len, 16), [barkMat(L.sp), freshMat(), freshMat()]);
    c.rotation.z = Math.PI / 2;
    g.add(c);
    if (L.split) { const sp = mesh(new THREE.BoxGeometry(L.len * 0.6, r * 0.2, r * 1.6), freshMat(), -L.len * 0.15, r * 0.9, 0); g.add(sp); }
    return g;
  }
  const logs = new Map();
  function syncLogs(s) {
    const live = new Set();
    for (const L of s.logs) {
      live.add(L.id);
      if (logs.has(L.id)) continue;
      const g = logMesh(L);
      g.position.set(L.x, L.dia / 2, L.z);
      g.rotation.y = -L.rot;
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
    const earth = W('mud', 0x8a7a60, 0.6), hewn = W('cutwood', 0xd8c0a0, 1.6), bkM = barkMat('pine');
    // 말뚝·줄 (땅을 사면)
    if (!h) {
      const sign = C.sign ? C.sign(`집터 · ${HOUSE.price}닢`) : null;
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
    trees.clear(); logs.clear();
    if (houseG) { root.remove(houseG); dispose(houseG); houseG = null; }
    houseKey = ''; spotKey = '';
    for (const c of [...spotG.children]) { spotG.remove(c); c.geometry.dispose(); }
  }
  // 나무 줄기 쪽 한 점 (도끼가 박힌 자리 파편용)
  function cutPoint(t, sector) {
    const [ux, uz] = FO.sectorDir(sector);
    return { x: t.x + ux * t.dia / 2, y: CUT_Y, z: t.z + uz * t.dia / 2 };
  }
  // 숲 바닥 고사리: 가운데 줄기 양쪽으로 작은 잎이 난 잎줄기를 둥글게 펼친 카드
  function undergrowth(list) {
    const P = [], N = [], U = [], I = [];
    const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
    list.forEach((f, j) => {
      for (let k = 0; k < 4; k++) {
        e.set(-0.35 - (k % 2) * 0.25, (k / 4) * 6.28 + j, 0);
        q.setFromEuler(e);
        const sz = 1.5 * f.s, base = P.length / 3;
        for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
          v.set(a * sz, b * sz, 0).applyQuaternion(q);
          P.push(f.x + v.x, v.y + 0.02, f.z + v.z);
          N.push(0, 1, 0);
          U.push(a + 0.5, b);
        }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.setIndex(I);
    return mesh(geo, C.folMat('fern', { sway: 0.04, color: 0xccc4a4 }), 0, 0, 0, false);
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
  const hash3 = (a, b, c) => { const v = Math.sin(a * 12.9 + b * 78.2 + c * 37.7) * 43758.5; return v - Math.floor(v); };
  function station(st) {
    if (!['furnace', 'hearth', 'anvil', 'kiln'].includes(st.type)) return null;
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    if (st.type !== 'kiln') g.scale.setScalar(0.68);   // 사람 키에 맞춘 크기
    if (st.type === 'furnace') {
      // 쇠부리 가마(1.4m): 아래 앞 불구멍에서 쇠똥(슬래그)을 빼고, 옆 풀무로 바람을 넣는다
      const F = makeBloomery({ W, stoneM: stoneM() }); g.add(F);
      sm.fTop = mesh(new THREE.CircleGeometry(0.215, 20), glowM(), 0, 1.33, 0, false);
      sm.fTop.rotation.x = -Math.PI / 2;
      sm.fMouth = mesh(F.userData.mouth, glowM(), 0, 0.015, 0.462, false);
      { const uv = F.userData.mouth.attributes.uv, P = F.userData.mouth.attributes.position; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 0.25 + 0.5, P.getY(i) / 0.295); sm.fMouth.material.map = emberTex(); }
      g.add(sm.fTop, sm.fMouth);
      { const f = C.makeFire(1.25, 1.1); f.position.y = 1.30; f.userData.on = (s) => !!(s.work && s.work.kind === 'smelt' && s.work.T > 0.42); g.add(f); }      // 불이 오르면 아가리로 불길이 솟는다
      sm.fGlow = C.glow(0xff7a30, 1.6, 0);
      sm.fGlow.position.set(0, 1.5, 0);
      g.add(sm.fGlow);
      sm.fBel = bellowsMesh();
      sm.fBel.position.set(-1.06, 0.06, 0.05);
      g.add(sm.fBel);
      // 쇠똥 빼기: 불구멍에서 앞으로 흘러 굳는 붉은 쇳물
      sm.fSlag = mesh(new THREE.CircleGeometry(0.26, 18), glowM(), 0, 0.02, 0.78, false);
      sm.fSlag.rotation.x = -Math.PI / 2; sm.fSlag.visible = false;
      g.add(sm.fSlag);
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
      sm.kPile = new THREE.Group(); const kr = (a, b) => hash3(a, b, 5), bkP = barkMat('pine');
      for (let q = 0; q < 3; q++) { const S = new THREE.Group(), L = q ? 0.62 : 0.30; (q ? [[0, 0], [1, 0], [2, 0], [3, 0], [0.5, 1], [1.5, 1], [2.5, 1], [1, 2], [2, 2]] : [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]]).forEach(([a, b], n) => { const rr = (q ? 0.062 : 0.052) * (0.9 + kr(n, q) * 0.24), x = (a - (q ? 1.5 : 1)) * (q ? 0.132 : 0.112), y = rr + b * (q ? 0.112 : 0.096), z = (kr(q, n) - 0.5) * 0.05, l = mesh(new THREE.CylinderGeometry(rr, rr * 1.05, L, 11, 1, true), bkP, x, y, z), c = mesh(new THREE.CircleGeometry(rr * 1.01, 11), freshMat(), x, y, z + L / 2 + 0.001, false); l.rotation.x = Math.PI / 2; S.add(l, c); }); S.position.set(...(q ? [q > 1 ? -1.02 : 1.02, 0, 1.12] : [0, 0.03, 1.10])); S.rotation.y = q ? (q > 1 ? 0.5 : -0.42) : 0; sm.kPile.add(C.bake(foldShadow(S))); }
      g.add(sm.kPile);
      // 다 구운 숯: 긁어낸 숯 토막 더미 (결 따라 갈라진 막대)
      sm.kChar = new THREE.Group();
      for (let i = 0; i < 34; i++) { const a = i * 2.4, k = i / 34, R = 0.34 * Math.sqrt(1 - k), h = 0.03 + k * 0.17, w = 0.024 + kr(i, 1) * 0.022, c = mesh(new THREE.CylinderGeometry(w * 0.9, w, 0.13 + kr(i, 2) * 0.17, 5 + (i % 3)), B([0x1d1b1a, 0x252220, 0x171616][i % 3], { roughness: 0.55, flatShading: true }), Math.cos(a) * R, h, Math.sin(a) * R * 0.7); c.rotation.set(Math.PI / 2 + (kr(i, 3) - 0.5) * 0.9, kr(i, 4) * 3, kr(i, 5) * 6.28, 'YXZ'); sm.kChar.add(c); }
      sm.kChar.position.set(0, 0, 1.52); g.add(sm.kChar);
    }
    // 움직이거나 빛이 바뀌는 것만 남기고 합친다
    if (st.type === 'anvil') foldShadow(sm.rest); if (st.type === 'kiln') C.bake(foldShadow(sm.kChar));
    for (const k of ['fTop', 'fMouth', 'fSlag', 'fBel', 'hCoal', 'hBed', 'hBel', 'pieceFire', 'pieceAnvil', 'rest', 'kDoor', 'kSeal', 'kPile', 'kChar']) if (sm[k]) sm[k].userData.live = true;
    return C.bake(foldShadow(g));
  }
  let smT = 0;
  function setHeat(m, T, k = 1) {
    const c = heatColor(T), on = T > 0.3;
    if (m.material.isMeshBasicMaterial) m.material.color.setHex(on ? c : 0x1a1210).multiplyScalar(on ? 1 + 1.5 * k * Math.max(0, T - 0.3) : 1);
    else { m.material.emissive.setHex(on ? c : 0); m.material.emissiveIntensity = on ? 1.5 * Math.max(0, T - 0.25) * 2 : 0; }
  }
  function syncSmithy(s, dt) {
    smT += dt;
    const w = s.work;
    if (sm.fTop) {
      const T = w && w.kind === 'smelt' ? w.T : 0;
      setHeat(sm.fTop, T * (0.95 + Math.sin(smT * 7) * 0.05), 1.5);
      setHeat(sm.fMouth, T * 0.9, 1.5);
      sm.fGlow.material.opacity = Math.max(0, T - 0.3) * 0.8;
      sm.fGlow.material.color.setHex(heatColor(T));
      const run = !!(w && w.tapped && w.kind === 'smelt');
      sm.slagT = run ? (sm.slagT || 0) + dt : 0;
      sm.fSlag.visible = run;
      if (run) { setHeat(sm.fSlag, Math.max(0.2, 0.95 - sm.slagT * 0.07), 1.2); const k = Math.min(1, sm.slagT * 0.8); sm.fSlag.scale.set(0.5 + 0.5 * k, 0.2 + 1.1 * k, 1); }
    }
    if (sm.hCoal) {
      const T = w && w.kind === 'forge' ? w.T : 0.25;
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
    // 풀무: 바람을 밀 때 뚜껑이 내려간다 (불이 셀수록 자주 움직인 것처럼)
    for (const b of [sm.fBel, sm.hBel]) if (b) { const run = w && w.on && (w.kind === 'smelt') === (b === sm.fBel); b.userData.set(run ? 0.5 + 0.5 * Math.sin(smT * 10.1) : 0.35); }
    if (sm.kDoor) {
      const k = s.kiln, lit = k && k.lit != null, ready = lit && s.day > k.lit;
      setHeat(sm.kDoor, lit && !ready ? 0.75 + Math.sin(smT * 3) * 0.08 : 0, 1);
      sm.kPile.visible = !!(k && !lit && k.kg > 0); if (sm.kPile.visible) sm.kPile.children.forEach((q, i) => { q.visible = k.kg > i * 300; });
      sm.kChar.visible = !!ready; sm.kSeal.visible = !!(lit && !ready);
      sm.kSmoke.g.visible = !!(lit && !ready); if (sm.kSmoke.g.visible) sm.kSmoke.step(smT);
    }
  }
  return {
    root, reset, sledLogs, cutPoint, undergrowth, station,
    sync(s, dt, cam, near) {
      syncTrees(s, dt, cam, s.player);
      syncLogs(s);
      syncHouse(s, near);
      syncSmithy(s, dt);
    },
  };
}
