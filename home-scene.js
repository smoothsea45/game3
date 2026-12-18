// 의식주 — 숲·통나무·집 짓기 3D (그리기만: 상태를 읽어 맞춘다)
// scene.js가 재질·도형 도우미를 넘겨준다
import { TREES, FOREST, HOUSE, SMITHY, KILN, METALS, heatColor } from './data.mjs';
import * as FO from './forest.mjs';
import * as HO from './house.mjs';
import { rng, hash } from './world.mjs';

export function createHomeScene(C) {
  const { THREE, mesh, W, B, U, lumpy } = C;
  const root = new THREE.Group();
  const N = FOREST.sectors;
  const CUT_Y = 0.42;   // 도끼질 높이(땅에서 m)

  // ---- 재질 ----
  const barkMat = (sp) => (sp === 'oak' ? W('oak', 0xb0a898, 1.6) : W('bark', 0xb8907a, 1.2));
  const freshMat = () => W('cutwood', 0xf0d8a8, 2.2);   // 갓 벤 나무 속
  // 잎: 캔버스에 그린 솔잎 가지·참나무 잎 무더기를 엇갈린 카드에 붙인다 (알파 잘라내기)
  function foliageTex(pine) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'), r = rng(pine ? 11 : 23);
    const greens = pine ? ['#1f3a1c', '#2a4a22', '#355a2a', '#244020', '#3d6230'] : ['#2f4a1c', '#3c5a22', '#4a6a2a', '#2a4018', '#56742e'];
    if (pine) {
      // 가운데에서 뻗은 잔가지마다 솔잎 다발 (소나무: 바늘잎 2개씩, 7~10cm)
      for (let b = 0; b < 9; b++) {
        const a = (b / 9) * 6.28 + r() * 0.5, len = 70 + r() * 45;
        g.strokeStyle = '#4a3624'; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len); g.stroke();
        for (let k = 0; k < 46; k++) {
          const u = 0.15 + r() * 0.85, x = 128 + Math.cos(a) * len * u, y = 128 + Math.sin(a) * len * u;
          const na = a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), nl = 14 + r() * 12;
          g.strokeStyle = greens[(r() * greens.length) | 0]; g.lineWidth = 1.3 + r();
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(na) * nl, y + Math.sin(na) * nl); g.stroke();
        }
      }
    } else {
      // 참나무 잎: 가장자리가 물결진 긴 타원 잎 무더기
      for (let k = 0; k < 90; k++) {
        const d = Math.sqrt(r()) * 104, a = r() * 6.28, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
        g.save(); g.translate(x, y); g.rotate(r() * 6.28);
        const L = 16 + r() * 10, Wd = L * 0.45;
        g.fillStyle = greens[(r() * greens.length) | 0];
        g.beginPath();
        for (let i = 0; i <= 20; i++) { const t = (i / 20) * Math.PI * 2, wv = 1 + 0.18 * Math.sin(t * 5); g.lineTo(Math.cos(t) * L * 0.5, Math.sin(t) * Wd * 0.5 * wv); }
        g.fill();
        g.strokeStyle = 'rgba(20,30,10,.5)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-L * 0.5, 0); g.lineTo(L * 0.5, 0); g.stroke();
        g.restore();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const FOL = {};
  const folBase = (sp) => (FOL[sp] ||= new THREE.MeshStandardMaterial({ map: foliageTex(sp === 'pine'), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }));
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
    const g = new THREE.CylinderGeometry(R * 0.98, R * 1.06, y1 - y0, seg, hs, false);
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
  // 줄기: 위로 갈수록 가늘다 (y0~y1), 소나무는 조금 굽는다
  function trunkGeo(t, y0, y1) {
    const r0 = t.dia / 2 * Math.pow(1 - y0 / t.h, 0.8), r1 = Math.max(0.03, t.dia / 2 * Math.pow(1 - y1 / t.h, 0.8));
    const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 14, 6, false);
    g.translate(0, (y0 + y1) / 2, 0);
    if (t.sp === 'pine') {
      const p = g.attributes.position, ph = (t.id % 7) * 0.9;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / t.h; p.setX(i, p.getX(i) + Math.sin(y * 3.5 + ph) * 0.18 * y); p.setZ(i, p.getZ(i) + Math.cos(y * 2.7 + ph) * 0.12 * y); }
      g.computeVertexNormals();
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
    g.add(mesh(cardsGeo(clusters, r), F.m));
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
      g.add(mesh(baseGeo(t, 0, 1.0), [bm, fm]));
      g.add(mesh(trunkGeo(t, 1.0, t.h * 0.97), bm));
      g.add(crown(t));
      // 땅에 박힌 뿌리 굴곡
      for (let i = 0; i < 4; i++) { const a = i * 1.6 + t.id; const rt = mesh(new THREE.CylinderGeometry(0.02, t.dia * 0.22, 0.5, 6), bm, Math.cos(a) * t.dia * 0.5, 0.06, Math.sin(a) * t.dia * 0.5); rt.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3); g.add(rt); }
      return g;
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
      // 광부를 가리는 잎은 흐리게: 카메라 → 광부 머리 선분에 가까운 수관, 카메라 바로 앞 수관
      const F = fade.get(t.id);
      if (F) {
        const top = t.st === 'up';
        const cy = t.h * 0.75, R = (t.sp === 'pine' ? 1.0 : 1.5) + t.dia * 3;
        const ax = player.x, ay = 1.5, az = player.z, bx = cam.x - ax, by = cam.y - ay, bz = cam.z - az;
        const L2 = bx * bx + by * by + bz * bz || 1;
        const u = Math.max(0, Math.min(1, ((t.x - ax) * bx + (cy - ay) * by + (t.z - az) * bz) / L2));
        const dx = t.x - (ax + bx * u), dy = cy - (ay + by * u), dz = t.z - (az + bz * u);
        const dLine = Math.hypot(dx, dy * 0.6, dz), dCam = Math.hypot(t.x - cam.x, cy - cam.y, t.z - cam.z);
        const want = !top ? 1 : Math.max(0.2, Math.min(1, Math.min((dLine - R * 0.8) / 2, (dCam - R * 0.7) / 2)));
        F.opacity += (want - F.opacity) * Math.min(1, dt * 5);
        F.m.opacity = F.c.opacity = F.opacity;
        F.m.alphaTest = 0.4 * Math.max(0.3, F.opacity);
        F.m.depthWrite = F.c.depthWrite = F.opacity > 0.95;
        F.c.visible = F.opacity > 0.9;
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
    const stoneM = W('stonewall', 0xc8c0b0, 1.1), earth = W('mud', 0x8a7a60, 0.6), hewn = W('cutwood', 0xd8c0a0, 1.6), bkM = barkMat('pine');
    // 말뚝·줄 (땅을 사면)
    if (!h) {
      const sign = C.sign ? C.sign('집터 💰' + HOUSE.price) : null;
      if (sign) { sign.position.set(0, 1.6, d / 2 + 0.6); g.add(sign); }
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.6, 6), bkM, sx * (w / 2 + 0.5), 0.3, sz * (d / 2 + 0.5)));
    const rope = B(0xc8b088, { roughness: 1 });
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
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
    // 기단·주춧돌
    const baseH = 0.35;
    if (stage > 1) {
      const plat = mesh(new THREE.BoxGeometry(w + 0.7, baseH, d + 0.7), stoneM, 0, baseH / 2, 0);
      g.add(plat);
    }
    postsRel.forEach((p, i) => {
      if (stage > 1 || spotDone('base', i)) g.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.16, 9), W('rock', 0xb8b0a0, 0.6), p.x, (stage > 1 ? baseH : 0) + 0.08, p.z));
    });
    // 치목: 앞마당에 눕힌 통나무가 다듬어진다 (기둥 세우기 전까지)
    if (stage === 2 && h.started) {
      HO.spotsOf('hew').forEach((sp, i) => {
        const f = Math.min(1, (prog[i] || 0) / st.work);
        const lg = mesh(new THREE.CylinderGeometry(0.12, 0.13, 2.4, f > 0.99 ? 8 : 14), f > 0.5 ? hewn : bkM, sp.x - x, 0.13, sp.z - z + 0.5);
        lg.rotation.x = Math.PI / 2;
        g.add(lg);
      });
    }
    // 기둥
    const top = baseH + 0.16 + 2.3;
    postsRel.forEach((p, i) => {
      const up = stage > 3 || spotDone('frame', i);
      const lying = stage === 3 && !up;
      if (up) g.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.3, 8), hewn, p.x, baseH + 0.16 + 1.15, p.z));
      else if (lying) { const lg = mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.3, 8), hewn, p.x * 1.35, 0.12, p.z + Math.sign(p.z) * 0.9); lg.rotation.z = Math.PI / 2; g.add(lg); }
    });
    // 보·도리 (기둥을 다 세우면)
    if (stage > 3) {
      for (const sz of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(w + 0.5, 0.2, 0.2), hewn, 0, top + 0.1, sz * d / 2));
      for (const sx of [-1, 0, 1]) g.add(mesh(new THREE.BoxGeometry(0.2, 0.22, d + 0.3), hewn, sx * w / 2, top + 0.11, 0));
      // 마룻대
      g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, w + 0.6, 8), hewn, 0, top + 1.05, 0).rotateZ(Math.PI / 2));
      for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, 0.85, 0.1), hewn, sx * w / 2, top + 0.6, 0));
    }
    // 지붕: 서까래 → 이엉 (진척만큼)
    const rf = stage > 4 ? 1 : frac('roof');
    if (stage > 3) {
      const nR = Math.round(12 * (stage > 4 ? 1 : Math.min(1, rf * 2)));
      for (let i = 0; i < nR; i++) {
        const xx = -w / 2 - 0.3 + (i % 6) * (w + 0.6) / 5, sz = i < 6 ? -1 : 1;
        const rr = mesh(new THREE.CylinderGeometry(0.04, 0.045, d / 2 + 1.0, 6), bkM, xx, top + 0.5, sz * (d / 4 + 0.25));
        rr.rotation.x = sz * (Math.PI / 2 - 0.62);
        g.add(rr);
      }
    }
    if (rf > 0.3) {
      // 이엉: 둥그스름한 초가 지붕 (볏짚 결)
      const k = Math.min(1, (rf - 0.3) / 0.7);
      const roofGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const thatch = mesh(roofGeo, W('thatch', 0xa89060, 0.9), 0, top - 0.05, 0);
      thatch.scale.set((w / 2 + 0.75) * Math.SQRT1_2 * 1.45, 1.25 * k, (d / 2 + 0.75) * Math.SQRT1_2 * 1.5);
      g.add(thatch);
    }
    // 흙벽: 바른 칸만큼
    const wallM = W('clay', 0xc8b090, 1.0);
    const panels = [[-w / 4, -d / 2, w / 2, 0], [w / 4, -d / 2, w / 2, 0], [-w / 4, d / 2, w / 2, 0], [w / 4, d / 2, w / 2, 0], [-w / 2, 0, d, 1], [w / 2, 0, d, 1]];
    panels.forEach(([px, pz, len, side], i) => {
      const done = stage > 5 || spotDone('wall', i);
      const part = stage === 5 && h.started ? Math.min(1, (prog[i] || 0) / st.work) : done ? 1 : 0;
      if (part <= 0) return;
      const hh = 2.3 * part;
      const wm = mesh(new THREE.BoxGeometry(side ? 0.14 : len - 0.24, hh, side ? len - 0.24 : 0.14), wallM, px, baseH + 0.16 + hh / 2, pz);
      g.add(wm);
    });
    if (h.done) {
      // 문·창·굴뚝·불빛
      g.add(mesh(new THREE.BoxGeometry(0.8, 1.75, 0.06), W('planks', 0x6a5040, 1.2), -w / 4, baseH + 0.16 + 0.88, d / 2 + 0.08));
      const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(1.5), toneMapped: false });
      g.add(mesh(new THREE.BoxGeometry(0.5, 0.4, 0.04), glass, w / 4, baseH + 1.5, d / 2 + 0.08, false));
      for (const dx of [-0.24, 0, 0.24]) g.add(mesh(new THREE.BoxGeometry(0.03, 0.42, 0.05), W('planks', 0x5a4030, 1.2), w / 4 + dx, baseH + 1.5, d / 2 + 0.1));
      g.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.2, 8), stoneM, w / 2 + 0.55, 0.6, -d / 2 + 0.3));
      // 섬돌
      g.add(mesh(new THREE.BoxGeometry(0.9, 0.18, 0.45), W('rock', 0xb0a898, 0.6), -w / 4, 0.09, d / 2 + 0.6));
    }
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
      houseG = buildHouse(s);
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
  function fernTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'), r = rng(31);
    for (let f = 0; f < 7; f++) {
      const a = -Math.PI / 2 + (f - 3) * 0.32 + (r() - 0.5) * 0.2, L = 100 + r() * 20;
      const col = ['#4a6a2a', '#5a7a32', '#3e6026'][f % 3];
      for (let k = 0; k < 18; k++) {
        const u = k / 18, x = 128 + Math.cos(a) * L * u, y = 250 + Math.sin(a) * L * u * 2.1, w = (1 - u) * 22 + 4;
        g.strokeStyle = col; g.lineWidth = 3.2;
        for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + sd * 1.25) * w, y + Math.sin(a + sd * 1.25) * w * 2.1 * 0.5); g.stroke(); }
      }
      g.strokeStyle = '#2a3a18'; g.lineWidth = 2; g.beginPath(); g.moveTo(128, 250); g.lineTo(128 + Math.cos(a) * L, 250 + Math.sin(a) * L * 2.1); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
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
    return mesh(geo, new THREE.MeshStandardMaterial({ map: fernTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), 0, 0, 0, false);
  }
  // ---- 대장간 마당(쇠부리 가마·화덕·모루)·숯가마 ----
  // 빛깔이 열: 가마 불구멍·화덕 숯불·달군 쇠는 s.work.T 를 heatColor 로
  const sm = {};
  const glowM = () => new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const earth = () => W('clay', 0x8a6a4a, 1);
  const stoneM = () => W('stonewall', 0x9a9284, 1);
  function bellowsMesh() {
    const g = new THREE.Group();
    const bag = mesh(new THREE.BoxGeometry(0.5, 0.22, 0.38), U('leather', 0x5a3a24), 0, 0.2, 0);
    g.add(mesh(new THREE.BoxGeometry(0.56, 0.05, 0.42), W('planks', 0x7a5a40, 1), 0, 0.06, 0), bag);
    const lid = mesh(new THREE.BoxGeometry(0.56, 0.04, 0.42), W('planks', 0x7a5a40, 1), 0, 0.33, 0);
    g.add(lid);
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 6), W('metal', 0x5a5650, 1), 0.4, 0.18, 0).rotateZ(Math.PI / 2));
    g.userData = { bag, lid };
    return g;
  }
  function station(st) {
    if (!['furnace', 'hearth', 'anvil', 'kiln'].includes(st.type)) return null;
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    if (st.type === 'furnace') {
      // 쇠부리 가마: 흙으로 쌓은 둥근 굴뚝(1.4m). 아래 앞 불구멍에서 쇠똥(슬래그)을 빼고, 옆 풀무로 바람을 넣는다
      const shaft = mesh(new THREE.CylinderGeometry(0.3, 0.46, 1.4, 18, 4), earth(), 0, 0.7, 0);
      const p = shaft.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getY(i) * 9 + Math.atan2(p.getZ(i), p.getX(i)) * 3) * 0.03; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      shaft.geometry.computeVertexNormals();
      g.add(shaft);
      sm.fTop = mesh(new THREE.CircleGeometry(0.2, 16), glowM(), 0, 1.405, 0, false);
      sm.fTop.rotation.x = -Math.PI / 2;
      sm.fMouth = mesh(new THREE.CircleGeometry(0.12, 12), glowM(), 0, 0.22, 0.44, false);
      sm.fMouth.rotation.x = -0.25;
      g.add(sm.fTop, sm.fMouth);
      sm.fGlow = C.glow(0xff7a30, 1.6, 0);
      sm.fGlow.position.set(0, 1.5, 0);
      g.add(sm.fGlow);
      sm.fBel = bellowsMesh();
      sm.fBel.position.set(-0.85, 0, 0.1);
      g.add(sm.fBel);
      // 쇠똥 더미
      for (let i = 0; i < 4; i++) g.add(mesh(lumpy(0.12 + i * 0.03, 1, 600 + i, 0.4), B(0x2a2420, { roughness: 0.6, metalness: 0.3 }), 0.55 + i * 0.12, 0.05, 0.35 - i * 0.15));
    } else if (st.type === 'hearth') {
      // 화덕: 돌로 쌓은 허리 높이 단, 위에 숯불. 뒤로 풀무
      g.add(mesh(new THREE.BoxGeometry(0.95, 0.7, 0.75), stoneM(), 0, 0.35, 0));
      sm.hCoal = mesh(new THREE.BoxGeometry(0.55, 0.06, 0.45), glowM(), 0, 0.72, 0, false);
      g.add(sm.hCoal);
      for (let i = 0; i < 9; i++) g.add(mesh(lumpy(0.05, 0, 700 + i, 0.4), B(0x1a1614, { roughness: 0.9 }), -0.2 + (i % 3) * 0.2, 0.76, -0.15 + Math.floor(i / 3) * 0.15, false));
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
      // 모루: 통나무 받침 위 쇳덩이와 뿔
      g.add(mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.5, 14), W('bark', 0x8a6a50, 1), 0, 0.25, 0));
      const iron = W('metal', 0x4a4844, 1.5, { metalness: 0.85 });
      g.add(mesh(new THREE.BoxGeometry(0.42, 0.2, 0.2), iron, 0, 0.6, 0));
      const horn = mesh(new THREE.ConeGeometry(0.075, 0.24, 10), iron, 0.32, 0.64, 0);
      horn.rotation.z = -Math.PI / 2;
      g.add(horn);
      sm.pieceAnvil = mesh(new THREE.BoxGeometry(0.3, 0.035, 0.06), new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.7, roughness: 0.5, emissive: 0x000000 }), -0.02, 0.72, 0);
      g.add(sm.pieceAnvil);
    } else if (st.type === 'kiln') {
      // 숯가마: 흙을 덮은 둥근 움(지름 2m). 앞 아궁이, 뒤 연기 구멍. 나무를 쌓아 넣고 불을 지핀다
      const dome = mesh(new THREE.SphereGeometry(1.0, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), earth(), 0, 0, 0);
      dome.scale.y = 0.75;
      g.add(dome);
      sm.kDoor = mesh(new THREE.CircleGeometry(0.22, 12), glowM(), 0, 0.2, 0.98, false);
      g.add(sm.kDoor);
      sm.kSmoke = [];
      for (let i = 0; i < 6; i++) {
        const p = mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({ color: 0x8a8680, transparent: true, opacity: 0, depthWrite: false, roughness: 1 }), 0, 0.9, -0.3, false);
        p.userData.ph = i / 6;
        sm.kSmoke.push(p); g.add(p);
      }
      sm.kPile = new THREE.Group();
      for (let i = 0; i < 6; i++) sm.kPile.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.2, 10), W('bark', 0xb8907a, 1), -0.5 + (i % 3) * 0.25, 0.12 + Math.floor(i / 3) * 0.22, 1.35).rotateZ(Math.PI / 2).rotateX(0.2));
      g.add(sm.kPile);
      sm.kChar = new THREE.Group();
      for (let i = 0; i < 8; i++) sm.kChar.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6), B(0x161414, { roughness: 0.7, metalness: 0.2 }), -0.35 + (i % 4) * 0.2, 0.05 + Math.floor(i / 4) * 0.09, 1.4).rotateZ(Math.PI / 2));
      g.add(sm.kChar);
    }
    return g;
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
    }
    if (sm.hCoal) {
      const T = w && w.kind === 'forge' ? w.T : 0.25;
      setHeat(sm.hCoal, Math.max(0.45, T) * (0.95 + Math.sin(smT * 5) * 0.05), 1);
      sm.hGlow.material.opacity = 0.2 + Math.max(0, T - 0.4) * 0.6;
      // 달군 쇠: 화덕 곁에 서 있으면 불 속, 아니면 모루 위 (집게로 들고 다닌다)
      const forge = w && w.kind === 'forge';
      const inFire = forge && Math.hypot(SMITHY.hearth.x - s.player.x, SMITHY.hearth.z - s.player.z) <= 1.45 &&
        Math.hypot(SMITHY.hearth.x - s.player.x, SMITHY.hearth.z - s.player.z) < Math.hypot(SMITHY.anvil.x - s.player.x, SMITHY.anvil.z - s.player.z);
      sm.pieceFire.visible = !!(forge && inFire);
      if (sm.pieceAnvil) sm.pieceAnvil.visible = !!(forge && !inFire);
      if (forge) { setHeat(sm.pieceFire, w.T); if (sm.pieceAnvil) setHeat(sm.pieceAnvil, w.T); if (sm.pieceAnvil) sm.pieceAnvil.scale.x = 1 + 0.6 * (w.prog / w.work); }
    }
    // 풀무: 바람을 밀 때 뚜껑이 내려간다 (불이 셀수록 자주 움직인 것처럼)
    for (const b of [sm.fBel, sm.hBel]) if (b) { const u = b.userData; const k = w ? 0.5 + 0.5 * Math.sin(smT * 6) : 1; u.lid.position.y = 0.2 + 0.13 * k; u.bag.scale.y = 0.4 + 0.6 * k; }
    if (sm.kDoor) {
      const k = s.kiln, lit = k && k.lit != null, ready = lit && s.day > k.lit;
      setHeat(sm.kDoor, lit && !ready ? 0.75 + Math.sin(smT * 3) * 0.08 : 0, 1);
      sm.kPile.visible = !!(k && !lit && k.kg > 0);
      sm.kChar.visible = !!ready;
      for (const p of sm.kSmoke) {
        const u = (smT * 0.25 + p.userData.ph) % 1;
        p.visible = !!(lit && !ready);
        p.position.set(Math.sin(u * 5 + p.userData.ph * 9) * 0.2 * u, 0.85 + u * 2.6, -0.3 + u * 0.4);
        p.scale.setScalar(0.6 + u * 2.2);
        p.material.opacity = 0.4 * (1 - u);
      }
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
