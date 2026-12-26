// 의식주 — 산나물 따기·호미질 화면과 손맛. 규칙은 gather.mjs·herbs.mjs, 포기 그림은 herbs.js, 몸짓은 actor.js(gather)
// 손으로 딸 때: 겨눈 낱개를 누르고 있으면 힘이 실려 떨어진다(고사리는 쥔 높이가 곧 솜씨) · 뿌리: 누르고 있다 놓으면 호미가 떨어지고, 흙이 걷히면 뽑는다
import { Vector3 } from 'three';
import * as G from './gather.mjs';
import * as HB from './herbs.mjs';
import { HERBS, HERB } from './data.mjs';
import { ic } from './ui.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, U = G.U;
const VERB = { snap: '꺾기', leaf: '따기', twist: '비틀기', dig: '괭이질' };
const FULL = 0.72, HIT = 0.10, DRAG = 0.21, SWING = 0.51;      // 힘이 다 차는 초 · 날이 박히는 때 · 흙을 끌어오는 초 · 한 번 휘두르는 초
// 화면 잡기: pitch 내려다보는 각, w·h 다 보여야 할 반폭·반높이(칸), y 보는 높이, in 몸 쪽으로 당겨 보기, off 옆으로 비킨 각
const VIEW = { gosari: { pitch: 0.34, w: 0.23, h: 0.29, y: 0.20, in: 0.07, off: 0.70 }, chwi: { pitch: 0.62, w: 0.21, h: 0.215, y: 0.085, in: 0.06, off: 0.62 }, pyogo: { pitch: 0.56, w: 0.36, h: 0.25, y: 0.15, in: 0.05, off: 0.42 }, deodeok: { pitch: 0.88, w: 0.235, h: 0.200, y: -0.01, in: 0.035, off: 0.50 }, doraji: { pitch: 0.88, w: 0.235, h: 0.200, y: -0.01, in: 0.035, off: 0.50 } };
const FIRST = {
  gosari: '연한 데를 쥐고 누르고 있으면 똑 꺾인다 · 질긴 밑동은 휘기만 한다', chwi: '잎을 누르고 있으면 떨어진다 · 가운데 속잎은 남겨야 또 난다', pyogo: '누르고 있으면 밑동이 비틀려 떨어진다 · 갓이 덜 핀 것이 좋다',
  dig: '줄기 둘레부터 · 오래 누르면 깊이 박힌다 · 세면 뿌리가 다친다',
};

export function createGather({ get, scene, sfx, toast, teach, untip, save, onLevelUp, floatText, touch, buzz, el, onEnd }) {
  const V = { ax: 0, ay: 0, moved: 9, hold: false, pw: 0, q: null, st: null, pull: false, r: 0, x: 0, z: 0, hot: null, side: 1, zoom: 1, end: 0, out: null, eye: null, note: '', noteT: 0, creak: 0, t: 0 }; let shown = false, H = () => scene.herbs;
  const active = () => !!get().gather, herb = () => { const s = get(); return s.gather ? G.herbById(s, s.gather.id) : null; }, there = () => { const g = get().gather; return !!(g && g.there); }, root = () => { const h = herb(); return !!h && HB.isRoot(h); };
  const say = (t, sec = 1.5) => { V.note = t; V.noteT = sec; };
  const p1 = new Vector3(), p2 = new Vector3(), p3 = new Vector3(), look = new Vector3();

  function start(id) {
    const s = get(), r = G.startGather(s, id); if (!r.ok) { const why = { sled: '썰매부터 놓자', nohoe: '맨손으로는 못 캔다. 약초괭이가 있어야 한다', tired: '기력이 없다. 쉬었다 하자', full: '약초 바구니가 가득 찼다' }[r.why]; if (why) { sfx.no(); toast(why, 2400); } return false; }
    Object.assign(V, { hold: false, pw: 0, q: null, st: null, pull: false, r: 0, x: 0, z: 0, hot: null, zoom: 1, end: 0, out: null, eye: null, noteT: 0, moved: 9, t: 0 }); sfx.cloth();
    // 두 옆 가운데 덜 가리는 쪽에서 본다
    const h = r.herb; let best = -1; for (const sd of [1, -1]) { V.side = sd; const q = shot(h, s.gather), f = scene.los(q.look, q.pos); if (f > best + 0.03) { best = f; V.best = sd; } } V.side = V.best; centre(); return true;
  }
  function stop() {
    const s = get(); if (!s.gather) return; const h = herb(), got = G.endGather(s); scene.rig.shot = null; V.hold = V.pull = false; V.st = null; if (h && HB.isRoot(h) && got.length) sfx.hoe(0.3, 0);
    if (got.length) { const g = got.reduce((a, b) => a + b.g, 0); toast(`${HERBS[h.k].name} ${got.length > 1 ? got.length + '개 · ' : ''}${g}g`, 2200); } save(); onEnd && onEnd();
  }
  /** 겨눔을 한가운데로 */
  function centre() { V.ax = innerWidth / 2; V.ay = innerHeight * 0.46; V.fresh = true; }

  // ---- 화면 잡기 ----
  function shot(h, g) {
    const v = VIEW[h.k], a = g.at.a, asp = innerWidth / innerHeight, fov = 40, th = Math.tan(fov * Math.PI / 360), tall = asp < 0.8, up = touch() ? (tall ? 0.07 : 0.02) : 0.0, y0 = H().groundY(h.x, h.z);
    const dist = Math.max(v.w / (th * asp * 0.94), v.h / (th * (touch() && !tall ? 0.80 : 0.74))) * V.zoom, dir = a + Math.PI + V.side * v.off * (tall ? 0.8 : 1), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), L = p1.set(h.x + Math.cos(a) * v.in, y0 + v.y, h.z + Math.sin(a) * v.in);
    // 아래쪽 단추에 가리지 않게 겨누는 자리를 조금 위에 둔다
    const k = -up * 2 * th * dist, ux = -Math.cos(dir) * sp, uz = -Math.sin(dir) * sp; L.x += ux * k; L.y += cp * k; L.z += uz * k; return { look: L.clone(), pos: new Vector3(L.x + Math.cos(dir) * cp * dist, L.y + sp * dist, L.z + Math.sin(dir) * cp * dist), fov };
  }
  function frameShot(dt) {
    const s = get(), h = herb(), q = shot(h, s.gather), c = scene.rig.shot && scene.rig.shot.gat ? scene.rig.shot : null, push = V.pull && s.gather.f ? s.gather.f * 0.06 : s.gather.grip ? 0.03 : 0; q.pos.lerp(q.look, push);
    if (V.out && scene.hero.actor) {      // 뽑은 뿌리를 들어 보일 때: 얼굴과 뿌리가 같이 보이게 낮게 내려온다
      const c = H().carrying(p3), a = s.gather.at.a, asp = innerWidth / innerHeight, th = Math.tan(q.fov * Math.PI / 360), dir = a + Math.PI + V.side * (asp < 0.8 ? 0.45 : 0.62); if (c) (V.eye ||= new Vector3()).copy(c);
      if (V.eye) { const n = scene.hero.actor.bone('head').getWorldPosition(p2), hh = Math.max(0.10, (n.y - V.eye.y) / 2) + 0.15, d = Math.max(hh / (th * 0.84), 0.20 / (th * asp * 0.9)), pit = 0.05; q.look.lerpVectors(V.eye, n, 0.45); q.pos.set(q.look.x + Math.cos(dir) * Math.cos(pit) * d, q.look.y + Math.sin(pit) * d, q.look.z + Math.sin(dir) * Math.cos(pit) * d); if (c) scene.rig.shot && scene.rig.shot.gat && scene.rig.shot.focus.lerp(V.eye, 1 - Math.exp(-dt * 5)); }
    }
    if (!c) { scene.rig.shot = { gat: true, arc: true, pos: q.pos, look: q.look, fov: q.fov, k: 1.5, out: 2.0, focus: new Vector3(h.x, H().groundY(h.x, h.z) + 0.08, h.z), dof: 0.55 }; return; } const e = 1 - Math.exp(-dt * 6); c.pos.lerp(q.pos, e); c.look.lerp(q.look, e); c.fov = q.fov;
  }

  // ---- 겨누기 ----
  /** 화면 점을 바로 짚는다 */
  function aimAt(x, y) { V.ax = x; V.ay = y; V.fresh = false; V.moved = 0; if (V.hold && !root()) return; hover(); }
  function hover() {
    const h = herb(); if (!h || !there()) return; if (root()) { const q = H().soilAt(h, scene.rayAt(V.ax, V.ay)), l = 0.29, d = Math.hypot(q.x, q.z), k = d > l ? l / d : 1; V.x = q.x * k; V.z = q.z * k; return; }
    if (get().gather.grip) return; const m = Math.min(innerWidth, innerHeight), b = H().pick(h, V.ax, V.ay, scene.project, V.fresh ? m : m * (touch() ? 0.20 : 0.16)); if (V.hot && b && b.i !== V.hot.i) sfx.rustle(0.25); V.hot = b;
  }
  function slide(x, y, dt) {      // 막대·글쇠로 겨눔을 민다
    const m = Math.min(innerWidth, innerHeight); if (!x && !y) { V.moved += dt; if (V.moved > 0.12 && V.moved < 1.2 && V.hot && !root() && V.stick) { const q = scene.project(V.hot.at.x, V.hot.at.y, V.hot.at.z), e = 1 - Math.exp(-dt * 9); V.ax += (q.x - V.ax) * e; V.ay += (q.y - V.ay) * e; } return; }
    V.stick = true; V.moved = 0; V.fresh = false; const sp = m * (root() ? 0.62 : 0.72) * dt; V.ax = clamp(V.ax + x * sp, innerWidth * 0.06, innerWidth * 0.94); V.ay = clamp(V.ay + y * sp, innerHeight * 0.08, innerHeight * 0.92); hover();
  }

  // ---- 누르기 ----
  function down() {
    const s = get(); if (!s.gather) return false; if (!there() || V.end) return true; if (root()) { if (V.out || V.pull) return true; V.hold = true; V.pw = 0; return true; }
    V.hold = true; take(); return true;
  }
  function take() { const s = get(); hover(); if (!V.hot) return; const r = G.grip(s, V.hot.i, V.hot.u); if (!r.ok) { if (r.why === 'tired') { sfx.no(); toast('기력이 없다. 쉬었다 하자'); V.hold = false; } return; } sfx.rustle(0.5); }
  function up() { const s = get(); if (!s.gather) return; if (!V.hold) return; V.hold = false; if (root()) { if (there()) V.q = V.pw; } else G.letGo(s); }
  const pullDown = () => { if (!active() || !root() || !there() || V.out) return; V.pull = true; V.hold = false; V.q = null; sfx.rustle(0.4); }, pullUp = () => { V.pull = false; };
  /** 호미가 떨어진다 */
  function strike(pw) {
    const s = get(), h = herb(), x = V.x, z = V.z, g = s.gather, r = G.hoeAt(s, x, z, pw); if (!r.ok) { if (r.why === 'tired') { sfx.no(); toast('기력이 없다. 쉬었다 하자'); } return; }
    const hx = (g.at.x - h.x) / U, hz = (g.at.z - h.z) / U, dl = Math.hypot(hx - x, hz - z) || 1, ux = (hx - x) / dl, uz = (hz - z) / dl, L = HERB.len * (0.75 + 0.25 * pw) * 0.82; V.st = { t: 0, k: 0, r0: Math.max(0.35, V.r), pw, x, z, ux, uz, a: H().soilPoint(h, x, z).clone(), b: H().soilPoint(h, x + ux * L, z + uz * L).clone(), res: r, hit: false, toss: false }; V.r = 0;
    if (r.skillUp) skillUp(); if (h.pit && h.pit.n > 1) untip();
  }
  const skillUp = () => setTimeout(() => toast(`약초 ${get().skills.herb.lv}레벨`, 2000), 700);

  // ---- 매 프레임 ----
  function tick(dt, ix = 0, iy = 0) {
    const s = get(), on = !!s.gather; if (on !== shown) { shown = on; document.body.classList.toggle('gathering', on); el.ga.hidden = !on; if (!on) { el.gaPull.hidden = true; scene.rig.shot && scene.rig.shot.gat && (scene.rig.shot = null); } } if (!on || dt <= 0) return;
    V.t += dt; V.noteT -= dt; const h = herb(); if (!h) { s.gather = null; return; } slide(ix, iy, dt);
    for (const e of G.gatherTick(s, dt, V.pull && !V.st)) {
      if (e.type === 'there') { hover(); if (HB.isRoot(h)) { V.x = V.z = 0; V.y = 0; const q = H().soilPoint(h, 0.02, 0, p3), c = scene.project(q.x, q.y, q.z); if (V.fresh) { V.ax = c.x; V.ay = c.y; } } teach(`ga_${HERBS[h.k].how === 'dig' ? 'dig' : h.k}`, FIRST[HERBS[h.k].how === 'dig' ? 'dig' : h.k], 9); }
      else if (e.type === 'off') got(h, e); else if (e.type === 'out' || e.type === 'snap') lifted(h, e);
    }
    if (!there()) { frameShot(dt); return; } if (V.moved > 0.02 && !V.hold) hover();
    if (!HB.isRoot(h) && V.hold && !s.gather.grip && !H().busy && !V.end) take();      // 누른 채로 옮기면 잇달아 딴다
    if (HB.isRoot(h)) dig(dt, s, h); V.creak -= dt;
    if (s.gather.grip && h.k === 'gosari' && V.creak <= 0 && s.gather.grip.f > 0.35) { V.creak = 0.5; sfx.bend(0.5); }
    frameShot(dt); if (V.end > 0 && (V.end -= dt) <= 0 && !H().busy) { stop(); return; } ui(s, h);
  }
  function dig(dt, s, h) {
    const g = s.gather; if (V.hold) { V.pw = Math.min(1, V.pw + dt / FULL); V.r += ((0.30 + 0.70 * V.pw) - V.r) * (1 - Math.exp(-dt * 14)); } else if (V.q == null) V.r += (0 - V.r) * (1 - Math.exp(-dt * 8)); if (V.q != null && g.cool <= 0 && !V.st) { const q = V.q; V.q = null; strike(q); }
    const st = V.st; if (st) {
      st.t += dt; st.k = clamp((st.t - HIT) / DRAG, 0, 1);
      if (!st.hit && st.t >= HIT) { st.hit = true; const r = st.res; sfx.hoe(st.pw, r.hit); scene.rig.shake = Math.max(scene.rig.shake, 0.15 + 0.35 * st.pw); buzz(12 + 26 * st.pw, 0.25 + 0.4 * st.pw); scene.burst(st.a.x, st.a.y + 0.02, st.a.z, 0x4a2f1c, 3 + Math.round(st.pw * 5), 0.12 + 0.14 * st.pw, 'crumb'); if (r.cut) { sfx.snap(0.7); say('뿌리가 끊겼다. 살살 하자', 2.4); } else if (r.hit > 0 && s.gather && h.pit && h.pit.hurt.length && h.pit.hurt[h.pit.hurt.length - 1].i === r.i && st.pw > 0.36) say('뿌리에 흠집이 났다', 1.8); }
      if (!st.toss && st.t >= HIT + DRAG * 0.8) { st.toss = true; scene.burst(st.b.x, st.b.y + 0.03, st.b.z, 0x5c3c22, 4 + Math.round(st.pw * 7), 0.16 + 0.14 * st.pw, 'crumb'); if (st.pw > 0.5) scene.puff(st.b.x, st.b.y + 0.02, st.b.z, 0x9a7a54, 0.10, 0.10, 0.5); } if (st.t >= SWING) V.st = null;
    }
    if (V.pull && V.creak <= 0 && g.f > 0.12) { V.creak = 0.34; sfx.tug(g.f); buzz(8, 0.15 + 0.2 * g.f); if (g.f > 0.6 && G.holdOf(s) > HERB.loose) say('아직 흙이 꽉 물고 있다 · 더 당기면 끊긴다', 1.2); }
  }
  function got(h, e) {
    untip(); H().off(h, e.i, e.u, get().gather.at); if (h.k === 'gosari') sfx.snap(e.q > 0.9 ? 1.1 : 0.8); else if (h.k === 'chwi') sfx.pluck(); else sfx.twist(); buzz(10, 0.3); H().gripPoint(h, e.i, e.u, p2); floatText(`${e.g}g`, p2.x, p2.z, e.q > 0.85 ? '#f4f0d0' : '#d8c8a0', false, p2.y + 0.10); if (e.skillUp) skillUp();
    if (h.k === 'gosari' && e.q < 0.75) say('질긴 밑동이 섞였다 · 조금 더 위를 쥐자', 2); else if (h.k === 'gosari' && e.u > 0.74) say('너무 끝만 꺾었다', 1.6); else if (e.bud) say('속잎까지 땄다 · 여기는 한참 안 난다', 2.4); else if (h.k === 'chwi' && e.q < 0.75) say('억센 잎이다', 1.4); else if (h.k === 'pyogo' && e.q < 0.6) say('갓이 다 피어 버렸다', 1.6); V.hot = null; if (e.full) { say('약초 바구니가 가득 찼다', 2); V.end = 1.2; return; } if (HB.left(h) <= 0) V.end = 0.9;
  }
  function lifted(h, e) {
    V.pull = false; V.good = e.type === 'out'; H().pulled(h, get().gather.at, e.at, e.type === 'out'); V.out = 1; V.end = 2.3; if (e.type === 'out') { sfx.uproot(); buzz(60, 0.7); } else { sfx.snap(0.62); sfx.uproot(0.5); buzz(30, 0.5); }
    p2.set(h.x, 0, h.z); setTimeout(() => floatText(`${e.g}g`, h.x, h.z, e.q > 0.85 ? '#f4f0d0' : '#d8c8a0', true, H().groundY(h.x, h.z) + 0.42), 380); say(e.type === 'out' ? (e.q > 0.85 ? '상처 하나 없이 나왔다' : '통째로 나왔다') : '중간에서 끊어졌다', 2.4); if (e.skillUp) skillUp();
  }
  let uiKey = '';
  /** 겨눈 낱개의 생김새 (따기 전에 눈으로 가린다) */
  function look4(h, i) { const p = HB.piecesOf(h)[i]; if (!p) return ''; if (h.k === 'chwi') return p.bud ? '속잎이다 · 남겨 두자' : p.old > 0.78 ? '억센 잎이다' : ''; if (h.k === 'pyogo') return p.open > 1 ? '갓이 다 피었다' : p.open < 0.34 ? '아직 어리다' : ''; return ''; }
  function ui(s, h) {
    const r = HB.isRoot(h), L = HB.left(h), sum = s.gather.got.reduce((a, b) => a + b.g, 0), hold = r && !V.out ? G.holdOf(s) : 9, ready = hold <= HERB.loose, tell = V.hot && !r ? look4(h, V.hot.i) : '', key = [tell, h.k, L, sum, Math.max(0, V.noteT) > 0 ? V.note : '', ready, r, V.out].join(); if (key === uiKey) return; uiKey = key;
    el.gaName.textContent = HERBS[h.k].name; el.gaSub.textContent = r ? (sum ? `${sum}g` : '') : `${L}${h.k === 'chwi' ? '장' : '개'}${sum ? ` · ${sum}g` : ''}`; el.gaMsg.textContent = V.noteT > 0 ? V.note : ready && !V.out ? '흙이 헐거워졌다 · 뽑자' : tell; el.gaPull.hidden = !r || !!V.out; if (r && V.pk !== h.k) { V.pk = h.k; el.gaPull.querySelector('span').innerHTML = ic(h.k); } el.gaPull.classList.toggle('rdy', ready);
  }

  // ---- 그릴 것 ----
  /** herbs.js에 넘길 것 */
  function view() {
    const s = get(), g = s.gather; if (!g || !g.there) return null; const h = herb(), r = HB.isRoot(h), st = V.st; if (!h) return null; const o = { id: g.id, at: g.at, grip: g.grip, hot: !g.grip && V.hot && !r ? V.hot.i : g.grip ? g.grip.i : -1, stroke: st, pull: g.f, hold: r && !V.out ? G.holdOf(s) : 1, laid: r && (V.pull || g.f > 0.05 || V.out) };
    if (r && !V.out) { const pw = V.hold ? V.pw : V.q ?? 0.35, hero = [(g.at.x - h.x) / U, (g.at.z - h.z) / U]; o.aim = { x: V.x, z: V.z, pw, hero, k: st || V.pull ? 0 : V.hold ? 1 : 0.72, risk: HB.hoeRisk(h.pit, HB.rootOf(h), V.x, V.z, pw, hero, G.hoeOf(s)) }; } return o;
  }
  /** actor.js(gather)에 넘길 자세 */
  function act() {
    const s = get(), g = s.gather; if (!g) return null; if (!g.there) return { kind: 'walk' }; const h = herb(), r = HB.isRoot(h), c = H().carrying(p2), a = g.at, o = { kind: 'gather', tool: null, reach: 0.5, side: 0 };
    const rel = (p) => { const dx = (p.x - a.x) / U, dz = (p.z - a.z) / U, sf = Math.sin(a.face), cf = Math.cos(a.face); return { side: dx * cf - dz * sf, z: dx * sf + dz * cf }; };
    if (r && !V.pull && !V.out && g.f < 0.05) { const st = V.st, t = H().soilPoint(h, V.x, V.z, p1), q = rel(st ? st.a : t); return { ...o, tool: 'homi', tip: t, r: V.r, st, reach: q.z, side: q.side * 0.5, left: { l: [0.31, 0.055, 0.33], fist: 0.12, f: [0.1, -0.55, 0.83], z: [-0.95, 0.1, 0.05], pinch: 0.0 } }; }
    if (r) { const base = c || H().stubTop(h, p1), up = c ? 0.0 : 0.02; return { ...o, glad: V.good && V.out ? 1 : 0, reach: c ? 0.36 : rel(base).z + 0.10, right: { p: p3.set(base.x, base.y + up, base.z).clone(), fist: 0.95, pinch: 0.02, fast: 26, f: [0.55, -0.35, 0.75], z: [0.25, 0.92, 0.2] }, left: c ? { l: [0.20, 0.42, 0.40], fist: 0.4 } : { p: p3.set(base.x, base.y - 0.022, base.z).clone(), fist: 0.95, pinch: 0.02, fast: 26, f: [-0.55, -0.35, 0.75], z: [-0.25, 0.92, 0.2] } }; }
    const G0 = g.grip, hot = G0 || V.hot; let R; if (c) R = { p: c.clone(), fist: 0.8, fast: 30 }; else if (hot) { H().gripPoint(h, hot.i, G0 ? G0.u : V.hot.u, p1); if (!G0) p1.y += 0.035; R = { p: p1.clone(), fist: G0 ? 0.92 : 0.30, fast: G0 ? 26 : 9 }; } else R = { l: [-0.12, 0.20, 0.38], fist: 0.3 }; const q = R.p ? rel(R.p) : { side: 0, z: 0.45 }; if (h.k === 'pyogo') { R.f = [0.12, -0.80, 0.55]; }
    return { ...o, reach: clamp(q.z + 0.04, 0.4, 0.75), side: q.side * 0.35, right: R, left: h.k === 'pyogo' ? { l: [0.16, 0.30, 0.42], fist: 0.25, f: [0, -0.5, 0.85], z: [-0.9, 0.2, 0.2], pinch: 0 } : { l: [0.30, 0.50, 0.36], fist: 0.3, f: [0.05, -0.55, 0.8], z: [-0.8, 0.5, 0.2], pinch: 0.0 } };
  }
  const lookPt = () => { const h = herb(); if (!h) return null; const c = H().carrying(look); if (c) return look; if (HB.isRoot(h)) return H().soilPoint(h, V.x, V.z, look); return look.set(h.x, H().groundY(h.x, h.z) + (h.k === 'gosari' ? 0.13 : 0.05), h.z); };
  el.gaQuit.onclick = () => { if (!V.end) stop(); }; for (const [t, f] of [['pointerdown', (e) => { e.preventDefault(); el.gaPull.setPointerCapture(e.pointerId); el.gaPull.classList.add('on'); pullDown(); }], ['pointerup', () => { el.gaPull.classList.remove('on'); pullUp(); }], ['pointercancel', () => { el.gaPull.classList.remove('on'); pullUp(); }]]) el.gaPull.addEventListener(t, f);
  return { start, stop, active, there, tick, view, act, down, up, pullDown, pullUp, aimAt, lookPt, zoom: (k) => { V.zoom = clamp(V.zoom * k, 0.72, 1.45); }, verb: () => { const h = herb(); return h && !V.out && !V.end ? VERB[HERBS[h.k].how] : ''; }, icon: () => { const h = herb(); return h ? ic(HB.isRoot(h) ? 'homi' : h.k) : ''; }, V };
}

