// camera.js — 3인칭 어깨 너머 시점 (그리기만): 따라가기 · 벽 피하기 · 일감 가까이 보기(focus) · 정해 둔 장면(shot: 대화·첫 화면)
// yaw 0 = 카메라가 남쪽(+z)에서 북쪽을 본다. 앞 = (-sin yaw, -cos yaw), 오른쪽 = (cos yaw, -sin yaw)
import * as THREE from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (t) => t * t * (3 - 2 * t);
const EYE = 0.93;                         // 바라보는 높이: 주인공 어깨 위 (키 1.08칸)
export const VIEW = { min: 1.5, max: 6.5, near: 2.9 };

/** 날아가는 길 path = [[초, [자리], [바라보는 곳], 화각], …]: 열쇠 사이를 끊김 없이 잇고 양 끝에서는 멈춘다 */
function glide(S, t) {
  const K = S.path, n = K.length; let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], T = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / T)), u2 = u * u, u3 = u2 * u;
  const at = (g) => { const v = (j) => g(K[j]), s = (j) => (j <= 0 || j >= n - 1 ? 0 : (v(j + 1) - v(j - 1)) / (K[j + 1][0] - K[j - 1][0])); return (2 * u3 - 3 * u2 + 1) * v(i) + (u3 - 2 * u2 + u) * T * s(i) + (3 * u2 - 2 * u3) * v(i + 1) + (u3 - u2) * T * s(i + 1); };
  for (const [k, c] of [['x', 0], ['y', 1], ['z', 2]]) { S.pos[k] = at((q) => q[1][c]); S.look[k] = at((q) => q[2][c]); }
  S.fov = at((q) => q[3]);
}

export function createRig(camera, { solid = () => false, ground = () => 0 } = {}) {
  const R = { yaw: 0, pitch: 0.16, dist: VIEW.near, distT: VIEW.near, cut: VIEW.near, at: new THREE.Vector3(), side: 0.26, sideT: 0.26, shake: 0, focus: null, fk: 0, shot: null, sk: 0, quiet: 9, kick: 0, fovT: 52, fov: 52, sens: 1, invert: 1, follow: false, near: 9, calm: false, beside: null, task: null, tk: 0, lx: 0, lz: 0, shy: true, swing: 0, whisk: 0, sf: 1, hx: 1e9, hz: 0 };
  const d = new THREE.Vector3(), r = new THREE.Vector3(), s = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), m = new THREE.Matrix4(), sp = new THREE.Vector3(), sl = new THREE.Vector3();
  let solidAt = solid, groundAt = ground, push = null, open = false;   // push(p): 벽에 바짝 붙은 카메라를 빈 쪽으로 부드럽게 민다
  /** from에서 dir로 갈 수 있는 거리 (곁 여유 pad) */
  function free(from, dir, max, pad = 0.15) {
    const st = 0.09; r2.set(dir.z, 0, -dir.x); const l = r2.length(); if (l > 1e-3) r2.multiplyScalar(pad / l);
    for (let t = st; t <= max + 1e-6; t += st) { p.copy(from).addScaledVector(dir, t); if (solidAt(p.x, p.y, p.z) || solidAt(p.x + r2.x, p.y, p.z + r2.z) || solidAt(p.x - r2.x, p.y, p.z - r2.z) || solidAt(p.x, p.y + pad * 0.8, p.z)) return Math.max(0.12, t - st - 0.05); }
    return max;
  }
  const r2 = new THREE.Vector3();
  Object.defineProperty(R, 'solidAt', { get: () => solidAt });
  R.world = (o) => { solidAt = o.solid || (() => false); groundAt = o.ground || (() => 0); push = o.push || null; open = !!o.open; R.swing = 0; };
  R.snap = (x, z, yaw = null) => { R.at.set(x, EYE, z); if (yaw != null) R.yaw = yaw; R.cut = R.dist = R.distT; R.fk = 0; };
  /** 손으로 돌리기 (px) */
  R.orbit = (dx, dy, k = 0.0052) => { R.yaw -= dx * k * R.sens; R.pitch = clamp(R.pitch + dy * k * 0.72 * R.sens * R.invert, -0.42, 1.25); R.quiet = 0; };
  R.zoom = (f) => { R.distT = clamp(R.distT * f, VIEW.min, VIEW.max); };
  R.resize = (w, h) => { camera.aspect = w / h; R.fovT = w < h ? 64 : 52; R.sideT = w < h ? 0.16 : 0.27; R.besideT = w < h ? 0.24 : 0.12; };
  /** 매 프레임. o = { x, y, z, heading, speed, lift } */
  R.update = (dt, o) => {
    dt = Math.min(dt, 0.05); R.quiet += dt; const F = R.focus;
    // 걷는 쪽으로 천천히 따라 돈다 (터치·게임패드: 손으로 돌리지 않을 때만)
    if (R.follow && !F && !R.shot && R.quiet > 0.9 && o.speed > 0.8) { const off = wrap(o.heading + Math.PI - R.yaw), a = Math.abs(off); if (a < 2.35) R.yaw += Math.sin(off) * Math.min(1, o.speed / 3) * 0.95 * dt; R.pitch = damp(R.pitch, 0.16, 0.5, dt); }
    // 사람 앞에 가만히 서면 그 사람이 내 등에 가리지 않게 천천히 돌아 선다 (손으로 돌리면 그만둔다)
    // 바깥에서 멈춰 섰을 때 등 뒤가 막혀 있으면(게시판·집 벽) 트인 쪽으로 천천히 돌아 선다. 손으로 돌려 본 자리에서는 그대로 둔다(걸음을 옮기면 다시)
    if (R.quiet < 0.25) { R.hx = o.x; R.hz = o.z; }
    // 일하는 동안(task = { face 일감 쪽, away 등질 쪽, a 비켜 선 각, pitch, dist })에는 연장이 닿는 자리가 보이게 옆으로 돌아 선다. 손으로 돌려 보면 그 자리에 둔다
    const K = R.task; R.tk = damp(R.tk, K && !K.own ? 1 : 0, 2.4, dt); if (K) { R.tdist = (K.dist || 2.2) * (camera.aspect < 1 ? 1.22 : 1); const e = 1 - Math.exp(-3 * dt); R.lx += (Math.sin(K.face) * 0.32 - R.lx) * e; R.lz += (Math.cos(K.face) * 0.32 - R.lz) * e; } if (K && R.quiet < 0.25) K.own = true;
    if (K && !K.own && !F && !R.shot && R.quiet > 0.4) {
      if (K.at == null) { const c0 = Math.cos(K.pitch ?? 0.24), base = K.face + Math.PI, now = Math.sign(wrap(R.yaw - base)) || 1, A = K.a ?? 1.0, see = (a) => (d.set(Math.sin(base + a) * c0, Math.sin(K.pitch ?? 0.24), Math.cos(base + a) * c0), free(R.at, d, R.tdist)); let best = -9; for (const a of [A, -A, A * 0.55, -A * 0.55, A * 1.35, -A * 1.35, 0]) { const v = Math.min(1, see(a) / R.tdist) * 3 + (Math.sign(a) === now ? 0.3 : 0) - Math.abs(Math.abs(a) - A) * 0.5 - (K.away ? (K.away.x * d.x + K.away.z * d.z) * 1.2 : 0); if (v > best) { best = v; K.at = a; } } }
      const off = wrap(K.face + Math.PI + K.at - R.yaw), e = 1 - Math.exp(-2.6 * dt); R.yaw += clamp(off * e, -1.7 * dt, 1.7 * dt); R.pitch += clamp(((K.pitch ?? 0.24) - R.pitch) * e, -0.6 * dt, 0.6 * dt);
    }
    if (open && !K && !F && !R.shot && R.quiet > 0.5 && o.speed < 0.5 && Math.hypot(o.x - R.hx, o.z - R.hz) > 0.6) {
      R.whisk -= dt; if (R.whisk <= 0) { R.whisk = 0.12; const c0 = Math.cos(R.pitch), way = (a) => (d.set(Math.sin(R.yaw + a) * c0, Math.sin(R.pitch), Math.cos(R.yaw + a) * c0), free(R.at, d, R.distT)), g = Math.sign(R.swing) || 1; let to = 0; if (way(0) < R.distT * 0.6) for (const a of [0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5]) if (way(a * g) > R.distT * 0.8) { to = a * g; break; } R.swing = to; }
      if (R.swing) R.yaw += Math.sign(R.swing) * Math.min(Math.abs(R.swing) * 2.2 + 0.35, 1.5) * dt;
    } else R.swing = 0;
    const B = K ? null : R.beside; if (!B) R.shy = true; else if (R.quiet < 0.25) R.shy = false;
    if (B && R.shy && !R.swing && !F && !R.shot && R.quiet > 0.5 && o.speed < 0.5) {
      const vx = B.x - o.x, vz = B.z - o.z, L = vx * Math.cos(R.yaw) - vz * Math.sin(R.yaw), W = -(vx * Math.sin(R.yaw) + vz * Math.cos(R.yaw)), D = Math.hypot(vx, vz), e = 1 - Math.exp(-2.4 * dt);
      if (W > 0.25 && L > -0.5) R.yaw += clamp(Math.asin(Math.min(0.92, 0.56 / Math.max(0.3, D))) - Math.atan2(L, W), 0, 0.8) * e; if (camera.aspect < 1) R.pitch += Math.max(0, 0.27 - R.pitch) * e;
    }
    R.at.x = damp(R.at.x, o.x, 13, dt); R.at.z = damp(R.at.z, o.z, 13, dt); R.at.y = damp(R.at.y, EYE + (o.y || 0) + (o.lift || 0), 8, dt);
    if (Math.hypot(R.at.x - o.x, R.at.z - o.z) > 3) R.at.set(o.x, EYE + (o.y || 0), o.z);
    R.fk = clamp(R.fk + (F ? dt : -dt) * 1.9, 0, 1); if (F) R.f0 = F; const fk = smooth(R.fk), f = R.f0;
    const yaw = f ? R.yaw + wrap(f.yaw - R.yaw) * fk : R.yaw, pitch = lerp(R.pitch, f ? f.pitch ?? 0.36 : 0, f ? fk : 0), c = Math.cos(pitch);
    R.dist = damp(R.dist, lerp(R.distT, Math.min(R.distT, R.tdist || 9), R.tk), 8, dt); R.side = damp(R.side, R.sideT + (R.beside ? R.besideT : 0), R.beside ? 2.6 : 5, dt);   // 사람 곁에 서면(beside) 옆으로 비켜 내 등에 가리지 않게 보인다
    d.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c); r.set(Math.cos(yaw), 0, -Math.sin(yaw));
    q.copy(R.at); if (R.tk > 0.001) { q.x += R.lx * R.tk; q.z += R.lz * R.tk; } if (f && fk > 0) q.lerp(sp.set(f.x, f.y ?? 0.75, f.z), fk);      // 일할 때는 사람과 일감 사이를 본다
    const want = lerp(R.dist, f ? (f.dist ?? 3.4) * (camera.aspect < 1 ? 1.45 : 1) : 0, f ? fk : 0), sd = R.side * (1 - fk) * (1 - R.tk) * clamp((want - 0.7) / 1.2, 0, 1);
    // 어깨 쪽으로 비킨 자리가 벽에 물려 막히면(가운데는 트였는데) 비킴을 거둔다
    const room = (k) => { s.copy(q); const e = sd * k; if (e > 0.02) s.addScaledVector(r, Math.min(e, free(q, r, e, 0.12))); return free(s, d, want); };
    { const l0 = room(R.sf); let to = R.sf; if (l0 < want * 0.95) { if (R.sf > 0 && free(q, d, want) > l0 * 1.2 + 0.05) to = 0; } else if (R.sf < 1 && room(Math.min(1, R.sf + 0.3)) >= want * 0.95) to = 1; R.sf = Math.abs(to - R.sf) < 0.01 ? to : damp(R.sf, to, 7, dt); }
    const lim = room(R.sf); R.cut = lim < R.cut ? damp(R.cut, lim, 26, dt) : damp(R.cut, lim, 3.2, dt); if (R.cut > lim + 0.5) R.cut = lim + 0.5;
    p.copy(s).addScaledVector(d, R.cut); if (push) push(p); const gy = groundAt(p.x, p.z) + 0.2; if (p.y < gy) p.y = gy;
    look.copy(s); R.near = p.distanceTo(q);
    R.shake = Math.max(0, R.shake - dt * 3); const k = R.calm ? 0 : R.shake * 0.035; if (k > 0) { p.x += (Math.random() - 0.5) * k; p.y += (Math.random() - 0.5) * k; look.y += (Math.random() - 0.5) * k * 0.6; }
    m.lookAt(p, look, up); qa.setFromRotationMatrix(m);
    // 정해 둔 장면: { pos, look, fov } 로 부드럽게 옮아간다. path가 있으면 그 길을 따라 난다
    if (R.shot && R.shot.path) { R.shot.t = (R.shot.t || 0) + dt; glide(R.shot, R.shot.t); }
    R.sk = clamp(R.sk + (R.shot ? dt : -dt) * (R.shot ? R.shot.k || 1.6 : (R.s0 && R.s0.out) || 1.8), 0, 1); if (R.shot) { R.s0 = R.shot; }
    let fov = R.fovT + R.kick * 5 + (f ? -6 * fk : 0);
    if (R.sk > 0 && R.s0) { const w = R.s0.cut ? (R.shot ? 1 : 0) : smooth(R.sk); sp.copy(R.s0.pos); sl.copy(R.s0.look); m.lookAt(sp, sl, up); qb.setFromRotationMatrix(m); fov = lerp(fov, R.s0.fov || fov, w); if (w > 0.5) R.near = 9;
      if (R.s0.arc && w > 0 && w < 1) {      // 맞은편에서 보던 장면은 몸을 뚫지 않고 둘레로 돌아 나온다
        const ax = p.x - o.x, az = p.z - o.z, bx = sp.x - o.x, bz = sp.z - o.z, r0 = Math.hypot(ax, az), a0 = Math.atan2(az, ax), a = a0 + wrap(Math.atan2(bz, bx) - a0) * w, rr = lerp(r0, Math.hypot(bx, bz), w); r.set(0, 0, -1).applyQuaternion(qa); look.copy(p).addScaledVector(r, r0).lerp(sl, w); p.set(o.x + Math.cos(a) * rr, lerp(p.y, sp.y, w), o.z + Math.sin(a) * rr); m.lookAt(p, look, up); qa.setFromRotationMatrix(m);
      } else { p.lerp(sp, w); qa.slerp(qb, w); } }
    R.kick = damp(R.kick, o.speed > 3.7 ? 1 : 0, 3, dt); R.fov = damp(R.fov, fov, R.s0 && R.s0.cut && R.shot ? 99 : 9, dt);
    camera.position.copy(p); camera.quaternion.copy(qa); if (Math.abs(camera.fov - R.fov) > 0.01 || camera.userData.as !== camera.aspect) { camera.fov = R.fov; camera.userData.as = camera.aspect; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
  };
  return R;
}
