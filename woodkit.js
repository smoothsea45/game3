// 의식주 — 장작터 3D (그리기만: s.wood를 읽어 맞춘다)
// 톱질대에 얹은 토막 → 켤 때마다 떨어지는 도막 → 모탕에 선 도막(도끼가 든 만큼 벌어진다) → 쪼개져 튀는 장작 → 장작더미·가마 아궁이·썰매·품에 안은 한 아름
// 장작개비는 나무마다 그물 하나로 한꺼번에 그린다 (pool)
import { WOOD, KILN, FOREST } from './data.mjs';
import * as W from './woodyard.mjs';
import { rng, hash } from './world.mjs';
import { barkUV, capUV } from './village.js';
import { loosen, pairCaps } from './merge.js';

export function createWoodKit(C) {
  const { THREE, mesh, U, B, Bark, bake, foldShadow, logMesh, sawdust, litter, puff, MOBILE } = C;
  const root = new THREE.Group(), { buck, block, pile, logs: LP } = WOOD, LEN = FOREST.logLen / WOOD.bolts, CX = buck.x + buck.cut, BH = 0.16, FORK = 0.16, TILT = 0.61;      // FORK = 가위다리가 엇걸린 높이, TILT = 다리가 벌어진 각
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const Y = V(0, 1, 0), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), v1 = V(), v2 = V(), v3 = V(), cT = new THREE.Color();
  const bark = (sp) => Bark(sp === 'oak' ? 'oak' : 'pine'), meat = (sp) => U('cutwood', sp === 'oak' ? 0xd2a870 : 0xe8c890, { roughness: 1 }), ends = (sp) => U('rings', sp === 'oak' ? 0xb8925e : 0xcaa974);
  const lift = (dia) => FORK + dia / 2 / Math.sin(TILT);      // 톱질대에 얹은 토막의 가운데 높이: 굵을수록 높이 걸린다

  // ---- 쪼갠 나무: 반지름 1·길이 LEN짜리 부채꼴 기둥 (축 = y, 심 = 원점, 껍질은 +x 쪽) ----
  function wedgeGeo(sp, ang, dia = 0.24) {
    const n = Math.round(ang * 4) + 1, P = [], N = [], T = [], I = [[], [], []], L = LEN / 2, k = Math.max(1, Math.round(ang * dia / 2 * (sp === 'oak' ? 3.2 : 1.7) * 2)) / ang, v = LEN * (sp === 'oak' ? 0.8 : 0.85), put = (x, y, z, nx, ny, nz, u, w) => { P.push(x, y, z); N.push(nx, ny, nz); T.push(u, w); return P.length / 3 - 1; };
    for (let i = 0; i <= n; i++) { const a = -ang / 2 + ang * i / n, c = Math.cos(a), s = Math.sin(a); put(c, -L, s, c, 0, s, a * k, 10); put(c, L, s, c, 0, s, a * k, 10 + v); if (i) { const q = i * 2; I[0].push(q - 2, q - 1, q, q, q - 1, q + 1); } }
    for (const d of [-1, 1]) { const a = d * ang / 2, c = Math.cos(a), s = Math.sin(a), nx = -s * d, nz = c * d, b = put(0, -L, 0, nx, 0, nz, 0.1, 0); put(0, L, 0, nx, 0, nz, 0.1, 0.42); put(c, -L, s, nx, 0, nz, 0.1 + dia * 0.45, 0); put(c, L, s, nx, 0, nz, 0.1 + dia * 0.45, 0.42); d > 0 ? I[1].push(b, b + 2, b + 1, b + 1, b + 2, b + 3) : I[1].push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    for (const d of [-1, 1]) { const o = put(0, d * L, 0, 0, d, 0, 0.5, 0.5); for (let i = 0; i <= n; i++) { const a = -ang / 2 + ang * i / n; put(Math.cos(a), d * L, Math.sin(a), 0, d, 0, 0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2); if (i) d > 0 ? I[2].push(o, o + i + 1, o + i) : I[2].push(o, o + i, o + i + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex([...I[0], ...I[1], ...I[2]]); let s = 0; I.forEach((q, i) => { g.addGroup(s, q.length, i); s += q.length; }); g.userData.keep = true; return g;
  }
  const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); }, mats = (sp) => once(`m${sp}`, () => [bark(sp), meat(sp), ends(sp)]);
  const quarter = (sp) => once(`q${sp}`, () => { const g = wedgeGeo(sp, Math.PI / 2); g.translate(-0.6, 0, 0); return g; }), half = (sp) => once(`h${sp}`, () => wedgeGeo(sp, Math.PI)), small = (sp) => once(`s${sp}`, () => wedgeGeo(sp, Math.PI / 2));      // quarter: 무게중심이 원점
  // 도막: 양 끝에 나이테. 옹이 진 것은 가지 밑동이 불거져 있다
  function roundMesh(b) {
    const r = b.dia / 2, g = new THREE.Group(), m = mesh(pairCaps(capUV(barkUV(new THREE.CylinderGeometry(r, r, LEN, 18), b.sp, b.dia, 10 + (b.id % 7) * 0.37))), [bark(b.sp), ends(b.sp)]); g.add(m); if (b.knot) g.add(...knots(b)); return g;
  }
  const knots = (b) => [[0.12, 0.6], [-0.07, 1.25]].map(([y, a], i) => { const w = 0.030 - i * 0.007, h = 0.055, r = b.dia / 2 + h / 2 - 0.014, k = mesh(pairCaps(capUV(barkUV(new THREE.CylinderGeometry(w * 0.8, w * 1.25, h, 9), b.sp, w * 2, 10))), [bark(b.sp), ends(b.sp)], Math.sin(a) * r, y, Math.cos(a) * r); k.rotation.set(Math.PI / 2, a, 0, 'YXZ'); return k; });

  // ---- 장작개비 한꺼번에 ----
  const MAX = MOBILE ? 170 : 200, pool = {}; let fixed = { pine: [], oak: [] }, loose = { pine: 0, oak: 0 }, dirty = true;
  for (const sp of ['pine', 'oak']) { const im = pool[sp] = new THREE.InstancedMesh(quarter(sp), mats(sp), MAX); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.setColorAt(0, cT.set(0xffffff)); for (let i = 0; i < MAX; i++) im.setColorAt(i, cT.setScalar(0.84 + ((i * 0.618) % 1) * 0.26)); root.add(im); }
  /** 눕힌 장작 한 개비: 축이 yaw 쪽을 보고, roll만큼 돌아 있다 */
  const lying = (x, y, z, yaw, roll, r, out = new THREE.Matrix4()) => out.compose(v1.set(x, y, z), q1.setFromEuler(e1.set(Math.PI / 2, 0, 0)).premultiply(q2.setFromAxisAngle(Y, yaw)).multiply(q2.setFromAxisAngle(Y, roll)), v2.set(r, 1, r));
  const ROLL = [0.8, 2.36, 3.9, 5.5];
  /** 개비를 한 줄 w개씩 가지런히 쌓는다 (개비는 z 쪽으로 눕는다) */
  function heap(out, n, x0, z, w, gap, y0, seed, share) { const r = rng(seed); for (let i = 0; i < n; i++) { const c = i % w, l = Math.floor(i / w), t = r(); out[t < share ? 'pine' : 'oak'].push(lying(x0 + (c + 0.5 + (l % 2 ? 0.22 : -0.02)) * gap + (r() - 0.5) * 0.02, y0 + l * gap * 0.92 + r() * 0.008, z + (r() - 0.5) * 0.045, (r() - 0.5) * 0.10, ROLL[Math.floor(r() * 4)] + (r() - 0.5) * 0.4, 0.108 + r() * 0.022)); } }
  const count = (kg) => (kg <= 0.05 ? 0 : kg <= 150 ? Math.max(1, Math.round(kg / 3.9)) : Math.min(80, 38 + Math.round((kg - 150) / 25)));
  let fixKey = '';
  function layFixed(s) {
    const w = s.wood, k = s.kiln && s.kiln.lit == null ? s.kiln.kg : 0, held = bits.reduce((a, q) => a + (q.in ? q.kg : 0), 0), kg = Math.max(0, W.fireKg(w.fire) - held), share = (w.fire.pine || 0) / Math.max(0.01, W.fireKg(w.fire)), n = count(kg), a = Math.min(9, Math.ceil(k / 15)), b = Math.max(0, Math.round((k - 135) / 765 * 32)), key = `${n}:${a}:${b}:${Math.round(share * 20)}`;
    if (key === fixKey) return; fixKey = key; dirty = true; fixed = { pine: [], oak: [] };
    heap(fixed, n, pile.x - pile.hw + 0.02, pile.z, 9, 0.126, 0.105, 31, share);
    heap(fixed, a, KILN.x - 0.175, KILN.z + 0.90, 3, 0.115, 0.075, 77, 0.7);      // 아궁이 안: 끝이 가지런히 보인다
    for (const sd of [1, -1]) heap(fixed, sd > 0 ? Math.ceil(b / 2) : Math.floor(b / 2), KILN.x + sd * 0.96 - 0.29, KILN.z + 1.02, 5, 0.122, 0.065, 80 + sd, 0.7);
    for (const sp of ['pine', 'oak']) fixed[sp].forEach((m, i) => pool[sp].setMatrixAt(i, m));
  }

  // ---- 튀는 것들: 쪼개진 장작과 떨어지는 도막 ----
  const bits = [], NBIT = 14;      // 모탕 둘레에 떨어져 있는 개비 (넘치면 오래된 것부터 더미로 간 셈 친다)
  const flyer = (o) => ({ t: 0, T: 0.52, hop: 0.16, spin: 0, ...o });
  function step(f, dt) { f.t += dt; const k = Math.min(1, f.t / f.T), b = f.t - f.T; f.pos.lerpVectors(f.p0, f.p1, k); f.pos.y = f.p0.y + (f.p1.y - f.p0.y) * k * k + Math.sin(Math.PI * k) * f.hop + (b > 0 && b < 0.22 ? Math.sin(Math.PI * b / 0.22) * 0.035 : 0); f.rot.slerpQuaternions(f.q0, f.q1, ease(k)); if (f.spin && k < 1) f.rot.multiply(q2.setFromAxisAngle(Y, f.spin * (1 - k))); return f.t < f.T + 0.24; }
  const lieQ = (yaw, roll) => new THREE.Quaternion().setFromEuler(e1.set(Math.PI / 2, 0, 0)).premultiply(q1.setFromAxisAngle(Y, yaw)).multiply(q2.setFromAxisAngle(Y, roll));
  let nth = 0;
  function throwQuarter(b, side, front, y = BH + LEN / 2) {      // side: 왼쪽 -1·오른쪽 1, front: 껍질이 보던 쪽(z)
    const R = b.dia / 2, r = Math.random, far = 0.36 + r() * 0.34;
    const f = flyer({ id: b.id, sp: b.sp, r: R, kg: b.kg / (W.splitsOf(b) > 1 ? 4 : 2), in: false, p0: V(block.x + side * R * 0.42, y, block.z + front * R * 0.12), p1: V(block.x + side * far, R * 0.42, block.z - 0.10 + (r() - 0.35) * 0.55), q0: new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(-front, side)), q1: lieQ((r() - 0.5) * 2.4, ROLL[nth++ % 4]), pos: V(), rot: new THREE.Quaternion(), spin: side * (1.5 + r() * 2), T: 0.44 + r() * 0.12, hop: 0.10 + r() * 0.12 });
    step(f, 0); bits.push(f); if (bits.length > NBIT) bits.shift(); dirty = true;
  }

  // ---- 모탕에 선 도막 ----
  const post = new THREE.Group(); root.add(post); let S = null;      // S = { id, n, b(도막), a·c 두 쪽, left 바닥에 떨어진 반쪽 }
  const swap = (o, g) => { if (o.g) { o.g.removeFromParent(); drop(o.g); } o.g = g; if (g) post.add(g); };
  const drop = (g) => g.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
  const piece = (b, geo) => { const g = new THREE.Group(), m = mesh(geo(b.sp), mats(b.sp)); m.scale.set(b.dia / 2, 1, b.dia / 2); g.add(m); return g; };
  function clearPost() { if (S) for (const o of [S.whole, S.a, S.c, S.lay]) if (o && o.g) { o.g.removeFromParent(); drop(o.g); } S = null; }
  function stand(b, from) {      // from: 누워 있던 자리
    clearPost(); S = { id: b.id, b: { ...b }, n: b.n || 0, up: from ? 0 : 1, from, open: 0, whole: {}, a: {}, c: {}, lay: {} };
    if (S.n === 0) swap(S.whole, roundMesh(b)); else { halves(S.n === 1 ? 0 : 1); if (S.n === 1) { swap(S.lay, piece(b, half)); S.lay.f = { pos: V(block.x - 0.46, b.dia * 0.48, block.z + 0.05), rot: lieQ(0.3, -1.2) }; } }
  }
  // 반쪽을 돌려 세워 반의반 두 쪽으로 가를 채비 (i: 몇째 반쪽)
  function halves(i) { swap(S.whole, null); const k = i ? -1 : 1; S.face = k; for (const [o, sd] of [[S.a, 1], [S.c, -1]]) { swap(o, piece(S.b, small)); o.g.rotation.y = Math.atan2(-k, sd); } }
  function syncPost(s, dt, mode) {
    const w = s.wood, b = w.on || (mode === 'split' && !w.cut ? w.bolts[0] : null);
    if (S && (!b || b.id !== S.id)) { if (S.seen) { done(); } clearPost(); }      // 마지막 한 쪽까지 갈랐다
    if (b && !S) { const q = slots.get(b.id); stand(b, q ? { pos: q.g.position.clone(), rot: q.g.quaternion.clone() } : null); if (q) { q.g.visible = false; } }
    if (!S) return; S.seen = !!w.on; const n = b.n || 0, R = S.b.dia / 2, op = Math.min(1, b.b || 0);
    if (n > S.n) { const was = S.n; S.n = n; S.open = 0; if (was === 0) { swap(S.lay, piece(S.b, half)); const f = S.lay.f = flyer({ p0: V(block.x - 0.01, BH + LEN / 2, block.z), p1: V(block.x - 0.44 - Math.random() * 0.08, R * 0.96, block.z + 0.05), q0: new THREE.Quaternion().setFromAxisAngle(Y, Math.PI), q1: lieQ(0.25 + Math.random() * 0.3, -1.2), pos: V(), rot: new THREE.Quaternion(), T: 0.42, hop: 0.03 }); step(f, 0); halves(0); S.turn = 0; } else if (was === 1) { throwQuarter(S.b, 1, S.face); throwQuarter(S.b, -1, S.face); halves(1); S.hopFrom = S.lay.f ? { pos: S.lay.f.p1 ? S.lay.f.p1.clone() : S.lay.f.pos.clone(), rot: (S.lay.f.q1 || S.lay.f.rot).clone() } : null; swap(S.lay, null); S.turn = -0.16; } }
    S.open += (op - S.open) * Math.min(1, dt * 26); S.up = Math.min(1, S.up + dt / 0.30); if (S.turn != null && S.turn < 1) S.turn = Math.min(1, S.turn + dt / 0.26);
    const pos = v3.set(block.x, BH + LEN / 2, block.z);
    if (S.whole.g) {      // 통째: 누워 있던 것을 들어 세운다. 날이 든 만큼 가운데가 벌어진다
      const k = ease(S.up), g = S.whole.g; g.position.copy(pos); g.quaternion.identity(); if (S.from && k < 1) { g.position.lerpVectors(S.from.pos, pos, k); g.position.y += Math.sin(Math.PI * k) * 0.18; g.quaternion.slerpQuaternions(S.from.rot, q1.identity(), k); }
      if (S.open > 0.02) crack(S.b); if (S.gap) S.gap.visible = S.open > 0.02;
    } else {
      const k = S.turn == null ? 1 : ease(Math.max(0, S.turn));
      for (const [o, sd] of [[S.a, 1], [S.c, -1]]) { const g = o.g, th = S.open * 0.13 * sd, off = R * 0.30 * -S.face; g.position.set(block.x + sd * S.open * 0.018, BH + LEN / 2, block.z + off); q2.setFromAxisAngle(v1.set(0, 0, 1), -th); g.quaternion.setFromAxisAngle(Y, Math.atan2(-S.face, sd)).premultiply(q2); g.position.x += Math.sin(th) * LEN / 2; if (S.n === 1 && k < 1) { v2.copy(g.position).sub(v1.set(block.x, 0, block.z)); g.position.copy(v2.applyAxisAngle(Y, (1 - k) * Math.PI / 2)).add(v1.set(block.x, 0, block.z)); g.quaternion.premultiply(q2.setFromAxisAngle(Y, (1 - k) * Math.PI / 2)); } else if (S.n === 2 && S.hopFrom && k < 1) { const f = S.hopFrom; g.position.lerp(f.pos, 1 - k); g.position.y += Math.sin(Math.PI * k) * 0.16; q1.copy(f.rot).multiply(q2.setFromAxisAngle(Y, -sd * Math.PI / 4)); g.quaternion.slerp(q1, 1 - k); } }
    }
    if (S.lay.g) { const f = S.lay.f; if (f.T) step(f, dt); S.lay.g.position.copy(f.pos); S.lay.g.quaternion.copy(f.rot); }
  }
  // 갈라지는 금: 도막 위에서 아래로 벌어지는 까만 쐐기와 그 안의 속살
  function crack(b) {
    const g = S.whole.g, R = b.dia / 2; if (!S.gap) { S.gap = new THREE.Group(); const t = new THREE.BufferGeometry(), dark = B(0x2a1a0e, { roughness: 1 }); t.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, -1, 0, 1, 1, 0, 1, 0, -1, 1, 1, 0, -1, -1, 0, -1, 0, -1, -1], 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(20), 2)); t.setIndex([0, 3, 2, 0, 2, 1, 4, 6, 5, 7, 9, 8]); t.computeVertexNormals(); S.gap.add(mesh(t, dark, 0, 0, 0, false)); g.add(S.gap); }
    S.gap.position.y = LEN / 2 + 0.0015; S.gap.children[0].scale.set(0.004 + 0.016 * S.open, LEN * (0.25 + 0.75 * S.open), R * 1.004);
  }
  function done() { for (const sd of [1, -1]) throwQuarter(S.b, sd, S.face || 1); for (const f of bits) if (f.id === S.id) f.in = true; }

  // ---- 켜 놓은 도막: 톱질대에서 떨어져 모탕 곁에 놓인다 ----
  const SLOT = [[6.82, 23.30, 0], [7.10, 23.24, 0], [6.80, 23.80, 0], [7.05, 23.74, 0], [6.95, 23.46, 1], [6.93, 23.90, 1]], slots = new Map(), falling = []; let seenBolts = false;
  function syncBolts(s, dt) {
    const w = s.wood, live = new Set(w.bolts.map((b) => b.id)); if (w.on) live.add(w.on.id);
    for (const b of w.bolts) {
      if (slots.has(b.id)) { const q = slots.get(b.id); if (!(S && S.id === b.id)) q.g.visible = true; continue; } const used = new Set([...slots.values()].map((q) => q.i)); let i = 0; while (used.has(i) && i < SLOT.length - 1) i++;
      const g = roundMesh(b), [x, z, l] = SLOT[i], r = b.dia / 2, rot = lieQ((hash(b.id, 3) % 100 / 100 - 0.5) * 0.5, b.id * 1.7), at = V(x, l ? r + b.dia * 0.80 : r, z), q = { i, g, f: null }; slots.set(b.id, q); root.add(g); g.position.copy(at); g.quaternion.copy(rot);
      if (seenBolts) { const n = falling.length; q.f = flyer({ p0: V(CX + LEN * (n ? -0.5 : 0.5), lift(b.dia), buck.z), p1: at, q0: new THREE.Quaternion().setFromAxisAngle(v1.set(0, 0, 1), -Math.PI / 2), q1: rot, pos: V(), rot: new THREE.Quaternion(), T: 0.46 + n * 0.1, hop: 0.05 }); falling.push(q); step(q.f, 0); g.position.copy(q.f.pos); g.quaternion.copy(q.f.rot); }
    }
    falling.length = 0; for (const [id, q] of slots) { if (!live.has(id) || (w.on && w.on.id === id)) { root.remove(q.g); drop(q.g); slots.delete(id); continue; } if (q.f) { const on = step(q.f, dt); q.g.position.copy(q.f.pos); q.g.quaternion.copy(q.f.rot); if (!on) q.f = null; } } seenBolts = true;
  }

  // ---- 톱질대에 얹은 토막 ----
  let L = null, dustK = 0;
  function syncLog(s, dt, mode) {
    const w = s.wood, on = w.cut || (mode === 'buck' ? w.logs[w.logs.length - 1] : null); if (L && (!on || on.id !== L.id)) { root.remove(L.g); drop(L.g); L = null; } if (!on) return; const n = on.n || 0;
    if (!L || L.n !== n) { const was = L, len = FOREST.logLen - n * LEN, g = new THREE.Group(), m = logMesh({ ...on, len, split: false, butt: on.butt }), r = on.dia / 2; if (was) { root.remove(was.g); drop(was.g); } m.position.x = -len / 2; g.add(m); g.position.set(CX + LEN, lift(on.dia), buck.z); root.add(g);
      const kerf = mesh(new THREE.BufferGeometry(), B(0x1c140d, { roughness: 1 }), CX, lift(on.dia), buck.z, false); kerf.rotation.z = -Math.PI / 2; kerf.visible = false; const G = new THREE.Group(); G.add(g, kerf); root.add(G); L = { id: on.id, n, g: G, log: g, kerf, r, f: -1, in: was ? 1 : w.cut ? 1 : 0, slide: was ? LEN : 0 }; }
    L.in = Math.min(1, L.in + dt / 0.45); L.slide = Math.max(0, L.slide - dt * LEN / 0.24 * (0.4 + L.slide / LEN)); const k = ease(L.in), y = lift(on.dia); L.log.position.set(CX + LEN - L.slide - (1 - k) * 1.15, y + Math.sin(Math.PI * k) * 0.22 - (1 - k) * (y - 0.35), buck.z - (1 - k) * (buck.z - LP.z)); L.log.rotation.z = Math.sin(Math.PI * k) * 0.06;
    const B0 = W.buckNow(s), f = w.cut ? Math.min(1, B0.prog / B0.need) : 0; if (Math.abs(f - L.f) > 0.008) { L.f = f; L.kerf.visible = f > 0.01; const a = Math.acos(1 - 2 * f); L.kerf.geometry.dispose(); L.kerf.geometry = new THREE.CylinderGeometry(L.r + 0.0035, L.r + 0.0035, 0.007, 28, 1, true, Math.PI * 1.5 - a, a * 2); dustK = Math.max(dustK, Math.min(1, 0.45 + n * 0.12 + f * 0.12)); dust.scale.setScalar(dustK); }
  }
  const dust = mesh(sawdust(), C.dust(), CX, 0.004, buck.z, false); dust.scale.setScalar(dustK = 0.45); root.add(dust);

  // ---- 부려 놓은 토막 더미 ----
  let heapG = null, heapKey = ''; const LAYER = [4, 3, 4, 3, 2];
  function syncHeap(s) {
    const list = s.wood.logs.filter((q) => !(L && L.id === q.id)), key = list.map((q) => q.id).join(); if (key === heapKey) return; heapKey = key; if (heapG) { root.remove(heapG); drop(heapG); heapG = null; } if (!list.length) return; heapG = new THREE.Group();
    let i = 0; for (let l = 0; l < LAYER.length && i < list.length; l++) for (let c = 0; c < LAYER[l] && i < list.length; c++, i++) { const q = list[i], m = logMesh(q); m.position.set(LP.x + ((q.id % 5) - 2) * 0.03, 0.07 + q.dia / 2 + l * 0.225, LP.z + (c - (LAYER[l] - 1) / 2) * 0.26); m.rotation.y = q.id % 2 ? Math.PI : 0; for (const o of [...m.children]) if (Array.isArray(o.material)) { m.remove(o); m.add(loosen(o)); } heapG.add(m); }
    root.add(bake(foldShadow(heapG)));
  }

  // ---- 품에 안은 한 아름 ----
  const ARM = [[-0.10, 0], [0, 0], [0.10, 0], [-0.05, 0.092], [0.05, 0.092], [0, 0.178]]; let armSp = 'pine';
  function carry(hero, on) {
    if (!on || !hero.actor) return 0; const a = hero.actor.bone('hand_l').getWorldPosition(v1), b = hero.actor.bone('hand_r').getWorldPosition(v2), c = v3.copy(a).add(b).multiplyScalar(0.5), yaw = Math.atan2(a.x - b.x, a.z - b.z), sx = Math.sin(yaw), cz = Math.cos(yaw); let n = loose[armSp];
    ARM.forEach(([u, y], i) => { if (n >= MAX) return; const j = ((i * 0.37) % 1 - 0.5) * 0.07; pool[armSp].setMatrixAt(n++, lying(c.x - cz * (u + 0.05) + sx * j, c.y + 0.045 + y, c.z + sx * (u + 0.05) + cz * j, yaw + j * 0.8, ROLL[i % 4], 0.112, m4)); }); return n - loose[armSp];
  }

  // ---- 붙박이: 톱질대·모탕·더미 받침 ----
  function still() {
    const g = new THREE.Group(), pole = (x0, y0, z0, x1, y1, z1, r0, r1 = r0, sp = 'pine') => { const a = V(x0, y0, z0), d = V(x1, y1, z1).sub(a), len = d.length(), m = mesh(pairCaps(capUV(barkUV(new THREE.CylinderGeometry(r1, r0, len, 9), sp, r0 * 2, 10))), [bark(sp), ends(sp)]); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); g.add(loosen(m)); };
    // 톱질대: 가위다리 셋을 가로대로 묶었다. 엇걸린 자리에 토막이 얹힌다
    const sn = Math.sin(TILT), cs = Math.cos(TILT), up = 0.40, dn = FORK / cs + 0.02;
    for (const x of [-0.65, 0.11, 0.59]) for (const d of [-1, 1]) pole(buck.x + x + d * 0.022, FORK - dn * cs, buck.z - d * dn * sn, buck.x + x + d * 0.022, FORK + up * cs, buck.z + d * up * sn, 0.034, 0.028);
    for (const d of [-1, 1]) pole(buck.x - 0.78, 0.075, buck.z + d * 0.088, buck.x + 0.72, 0.075, buck.z + d * 0.088, 0.024);
    // 모탕: 참나무 밑동. 윗면에 도끼 자국
    { const m = mesh(pairCaps(capUV(barkUV(new THREE.CylinderGeometry(0.235, 0.262, BH + 0.03, 24), 'oak', 0.48, 10))), [bark('oak'), ends('oak')], block.x, (BH - 0.03) / 2, block.z); g.add(loosen(m)); const r = rng(17), d = B(0x4a3420, { roughness: 1 }); for (let i = 0; i < 9; i++) { const q = mesh(new THREE.BoxGeometry(0.007, 0.004, 0.07 + r() * 0.09), d, block.x + (r() - 0.5) * 0.26, BH + 0.0005, block.z + (r() - 0.5) * 0.22, false); q.rotation.y = (r() - 0.5) * 0.5; g.add(q); } }
    // 더미 받침: 습기를 막는 통나무 두 줄과 양 끝 말뚝
    for (const z of [-0.15, 0.15]) pole(pile.x - pile.hw - 0.04, 0.022, pile.z + z, pile.x + pile.hw + 0.04, 0.022, pile.z + z, 0.026);
    for (const x of [-1, 1]) for (const z of [-0.14, 0.14]) pole(pile.x + x * (pile.hw + 0.03), -0.05, pile.z + z, pile.x + x * (pile.hw + 0.05), 0.92, pile.z + z, 0.024, 0.018);
    for (const x of [-0.75, 0.75]) pole(LP.x + x, 0.03, LP.z - LP.hd - 0.04, LP.x + x, 0.03, LP.z + LP.hd + 0.04, 0.036);
    for (const x of [-0.75, 0.75]) for (const z of [-1, 1]) pole(LP.x + x, -0.05, LP.z + z * (LP.hd + 0.02), LP.x + x, 0.62, LP.z + z * (LP.hd + 0.05), 0.030, 0.024);
    return bake(foldShadow(g));
  }
  /** 썰매에 실은 장작 (한 무리) */
  function cargo(sl) {
    const g = new THREE.Group(), n = clamp(Math.round(sl.w / 6), 4, 54), r = rng(5), share = (sl.fire.pine || 0) / Math.max(1, W.fireKg(sl.fire)), L = { pine: [], oak: [] };
    for (let i = 0; i < n; i++) { const row = i % 6, z = i % 12 < 6 ? 0.27 : -0.27, l = Math.floor(i / 12); L[r() < share ? 'pine' : 'oak'].push(lying((row - 2.5) * 0.118 + (r() - 0.5) * 0.02, 0.20 + l * 0.108 + r() * 0.01, z + (r() - 0.5) * 0.04, (r() - 0.5) * 0.12, ROLL[Math.floor(r() * 4)], 0.105 + r() * 0.02)); }
    for (const sp of ['pine', 'oak']) if (L[sp].length) { const im = new THREE.InstancedMesh(quarter(sp), mats(sp), L[sp].length); L[sp].forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, cT.setScalar(0.84 + ((i * 0.618) % 1) * 0.26)); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); } return g;
  }

  let on = false, warmed = false, seen = '';
  function sync(s, dt, mode, hero, load) {
    if (!s.wood) return; const key = `${s.seed}`; if (key !== seen) { reset(); seen = key; } const near = Math.hypot(s.player.x - 7, s.player.z - 23); on = near < 34; root.visible = on; if (!on) return;
    if (bits.length && (mode === 'stack' || near > 4.2)) { bits.length = 0; dirty = true; }      // 떨어진 개비를 더미에 얹었다
    syncBolts(s, dt); syncPost(s, dt, mode); syncLog(s, dt, mode); syncHeap(s); layFixed(s);
    let live = false; for (const f of bits) if (f.t < f.T + 0.24) { step(f, dt); live = true; }
    if (dirty || live) { dirty = false; for (const sp of ['pine', 'oak']) { let n = fixed[sp].length; for (const f of bits) if (f.sp === sp && n < MAX) pool[sp].setMatrixAt(n++, m4.compose(f.pos, f.rot, v2.set(f.r, 1, f.r))); loose[sp] = n; } live = true; }
    const w = s.wood; if (!load) armSp = (w.fire.pine || 0) >= (w.fire.oak || 0) ? 'pine' : 'oak'; const a = carry(hero, load); for (const sp of ['pine', 'oak']) { const n = loose[sp] + (sp === armSp ? a : 0), im = pool[sp]; if (live || a || im.count !== n) { im.count = n; im.instanceMatrix.needsUpdate = true; } im.visible = n > 0; }
  }
  /** 연장이 닿을 자리: split = 모탕에 선 도막 위(through: 갈라져 지나가는 만큼 아래로), buck = 지금 켜는 톱 자국 바닥(top = 토막 윗면) */
  function at(k, through = 0) {
    if (k === 'split') return { x: block.x, y: BH + LEN - through * 0.26, z: block.z + 0.03 }; if (!L) return null; const top = L.log.position.y + L.r; return { x: CX, y: top - 2 * L.r * Math.max(0, L.f), z: buck.z, top, r: L.r };
  }
  function reset() { for (const q of slots.values()) { root.remove(q.g); drop(q.g); } slots.clear(); clearPost(); if (L) { root.remove(L.g); drop(L.g); L = null; } if (heapG) { root.remove(heapG); drop(heapG); heapG = null; } heapKey = fixKey = ''; bits.length = 0; seenBolts = false; dirty = true; }
  return { root, sync, at, still, cargo, reset, get ready() { return !!L && L.in >= 1; }, fresh() { if (warmed || !on) return null; warmed = true; const g = new THREE.Group(); for (const sp of ['pine', 'oak']) g.add(mesh(half(sp), mats(sp))); const l = [pool.pine, pool.oak]; g.traverse((o) => o.isMesh && l.push(o)); return l; } };
}
