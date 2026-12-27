// 의식주 — 솥 요리 화면과 손맛. 규칙은 cook.mjs, 부엌 그림은 cookkit.js, 몸짓은 actor.js(gather의 연장 자세)
// 막대 없이 눈과 귀로: 물거품·김·소리·빛깔을 보고 불을 넣고 뺀다. 지금 모습은 짧은 말 한마디(cookSay)로만 거든다
import { Vector3, Quaternion, Euler } from 'three';
import * as CK from './cook.mjs';
import { KITCHEN, DISHES, COOK, HERBS } from './data.mjs';
import { SV, WORD } from './cookkit.js';
import { ic } from './ui.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, U = 0.62;
// 화면 잡기 (m): x·z 솥에서 잰 보는 자리, y 높이, w·h 다 보여야 할 반폭·반높이, pitch 내려다보는 각, turn 앉은이 쪽으로 돌아선 몫
const VIEW = { pot: { x: 0, y: 0.52, z: -0.14, w: 0.47, h: 0.66, pitch: 0.46, turn: 0 }, bap: { x: 0.05, y: 0.50, z: -0.12, w: 0.50, h: 0.66, pitch: 0.40, turn: 0 }, pan: { x: 0.02, y: 0.47, z: -0.14, w: 0.44, h: 0.62, pitch: 0.56, turn: 0, near: 0.86 }, board: { x: 0.42, y: 0.52, z: -0.44, w: 0.36, h: 0.54, pitch: 0.58, turn: 0.70, near: 0.84 }, grill: { x: -0.42, y: 0.50, z: -0.44, w: 0.37, h: 0.54, pitch: 0.64, turn: 0.70, near: 0.84 } };
const VIEWOF = { cut: 'board', pound: 'board', rub: 'board', grill: 'grill', soup: 'pot', toen: 'pot', blanch: 'pot', bap: 'bap', fry: 'pan', scrub: 'pan', season: 'pan' };
const STEP_NAME = { cut: '썰기', soup: '끓이기', toen: '끓이기', bap: '필라프 짓기', pound: '두들기기', grill: '굽기', rub: '주무르기', fry: '볶기', blanch: '삶기', scrub: '녹 벗기기', season: '기름 먹이기' };
const ICON = { cut: 'knife', pound: 'club', grill: 'sticks', rub: 'salt', fry: 'paddle', scrub: 'wisp', season: 'oil' };
const FIRST = {
  cut: '칼은 저 혼자 나아간다 · 같은 굵기마다 누른다', soup: '은근히 끓여야 맑다 · 우러나면 소금을 쳐 가며 맛을 본다', toen: '치즈를 녹이고, 끓을 때 잎을 넣는다 · 파랄 때 푼다', bap: '센불로 끓이다가, 거품이 비어져 나오면 장작을 뺀다',
  pound: '겨누고 두들겨 고르게 편다 · 너무 세면 찢어진다', grill: '노릇해지면 뒤집고, 두 쪽 다 익으면 집어낸다', rub: '꾹 눌러 쥐어짜고, 놓는다', fry: '지글거림이 오르면 뒤적인다 · 두면 눌어붙는다', blanch: '펄펄 끓을 때 넣고, 부드러워지면 건진다', scrub: '꾹 누른 채 짚으로 녹을 벗긴다', season: '솥을 달구고, 뜨거울 때 호두기름을 먹인다',
};
const KNEE_L = { l: [0.17, 0.42, 0.29], fist: 0.16, f: [-0.05, -0.42, 0.90], z: [-0.9, 0.25, 0.15] }, KNEE_R = { l: [-0.17, 0.42, 0.29], fist: 0.16, f: [0.05, -0.42, 0.90], z: [0.9, 0.25, 0.15] };

export function createCook({ get, scene, sfx, toast, teach, untip, save, floatText, touch, buzz, el, onEnd }) {
  const V = { x: 0, y: 0, hold: false, zoom: 1, t: 0, T: {}, note: '', noteT: 0, stir: 0, th: 0, raise: 0, gulp: 0, eat: 0, fire: null, sizT: 0, lastSay: '' }; let shown = false; const H = () => scene.cook, p1 = new Vector3(), p2 = new Vector3(), look = new Vector3();
  const C = () => CK.cooking(get()), active = () => CK.atCook(get()), st = () => { const c = C(); return c && !c.res ? c.st : null; }, say = (t, sec = 1.8) => { V.note = t; V.noteT = sec; }, on = (k) => V.T[k] > 0, go = (k, sec) => { V.T[k] = V['_' + k] = sec; }, prog = (k) => (V.T[k] > 0 ? 1 - V.T[k] / V['_' + k] : 1);

  function start(key) {
    const s = get(), r = CK.startCook(s, key); if (!r.ok) { sfx.no(); return false; } reset(); sfx.cloth(); sfx.kindle(); save(); return true;
  }
  function resume() { if (!CK.resumeCook(get())) return false; reset(); sfx.cloth(); return true; }
  const reset = () => Object.assign(V, { x: 0, y: 0, hold: false, zoom: 1, T: {}, noteT: 0, stir: 0, raise: 0, eat: 0, fire: null, lastSay: '' });
  const off = () => { scene.rig.shot && scene.rig.shot.cook && (scene.rig.shot = null); V.hold = false; save(); onEnd && onEnd(); };
  function quit() { const c = C(); if (!c) return; if (c.res) { take('pack'); return; } CK.leaveCook(get()); off(); }
  function drop() { if (!C()) return; CK.dropCook(get()); sfx.thud(); toast('하던 요리를 버렸다'); off(); }
  /** 다 된 것: 먹거나 싸 둔다 */
  function take(how) {
    const s = get(), c = C(); if (!c || !c.res || V.eat > 0) return; const k = c.res.dish, q = c.res.q;
    if (DISHES[k].pre) { CK.takeDish(s, 'eat'); sfx.plop(); toast('용꼬리순을 찬물에 담갔다 · 하룻밤 우린다', 2600); off(); return; }
    if (how === 'pack') { const r = CK.takeDish(s, 'pack'); if (!r.ok) { sfx.no(); toast(`싸 둔 음식이 ${COOK.pack}그릇이다 · 먹거나 팔고 오자`, 2400); return; } sfx.cloth(); toast(`${CK.dishName(k, q)} · 싸 두었다`); off(); return; }
    V.eat = 1.9; el.ckDish.hidden = true; sfx.eat(); buzz(12, 0.25);
  }
  function ate() { const r = CK.takeDish(get(), 'eat'), c = r.fx && CK.fxText; if (r.ok) { toast(r.fx === 'vigor' ? `든든하다 · 기력 +${r.gain}` : `든든하다 · 배 +${r.full}`, 2600); } void c; off(); }

  // ---- 화면 잡기 ----
  function shot(c) {      // 가로 화면은 손일(도마·화로·볶기)에 더 다가선다
    const K = KITCHEN.at[c.at] || KITCHEN.at[0], v = VIEW[c.res ? 'pot' : VIEWOF[c.st.k]], sd = CK.sideOf(c), q = sd > 0 ? KITCHEN.board : KITCHEN.grill, face = sd ? Math.atan2(q[0], q[1] + KITCHEN.seat) : 0, asp = innerWidth / innerHeight, tall = asp < 0.8, fov = 40, th = Math.tan(fov * Math.PI / 360), up = touch() ? (tall ? 0.085 : 0.04) : 0.085;
    const near = asp > 1.2 && v.near ? v.near : 1, d = Math.max(v.w / (th * asp * 0.94), v.h * near / (th * 0.90)) * V.zoom, a = K.ry + face * v.turn * (tall ? 0.85 : 1), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), L = H().pt(v.x, v.y - (1 - near) * v.h * 0.10, v.z), D = d * U, k = -up * 2 * th * D; L.x -= Math.sin(a) * sp * k; L.y += cp * k; L.z -= Math.cos(a) * sp * k;
    return { look: L, pos: new Vector3(L.x + Math.sin(a) * cp * D, L.y + sp * D, L.z + Math.cos(a) * cp * D), fov };
  }
  function dishShot(c) {      // 그릇과 얼굴이 같이 보이게
    const A = scene.hero.actor, asp = innerWidth / innerHeight, tall = asp < 0.8, fov = 34, th = Math.tan(fov * Math.PI / 360), n = A.bone('head').getWorldPosition(p2), b = bowl(p1), K = KITCHEN.at[c.at] || KITCHEN.at[0], a = K.ry + 0.42, hh = (n.y - b.y) / 2 + 0.16, d = Math.max(hh / (th * (tall ? 0.56 : 0.80)), 0.20 / (th * asp * 0.9)), pit = 0.24, L = new Vector3().lerpVectors(b, n, 0.42); L.y -= tall ? 0.03 : 0.02; if (!tall) { L.x += Math.cos(a) * 0.12 * -1; L.z += Math.sin(a) * 0.12; }
    return { look: L, pos: new Vector3(L.x + Math.sin(a) * Math.cos(pit) * d, L.y + Math.sin(pit) * d, L.z + Math.cos(a) * Math.cos(pit) * d), fov };
  }
  function frameShot(dt) {
    const c = C(), q = c.res && scene.hero.actor ? dishShot(c) : shot(c), o = scene.rig.shot && scene.rig.shot.cook ? scene.rig.shot : null, f = c.res ? bowl(p1) : null; if (!o) { scene.rig.shot = { cook: true, gat: true, arc: true, pos: q.pos, look: q.look, fov: q.fov, k: 1.6, out: 2.0, focus: q.look.clone(), dof: 0.45 }; return; }
    const e = 1 - Math.exp(-dt * (c.res ? 3.2 : 4.6)); o.pos.lerp(q.pos, e); o.look.lerp(q.look, e); o.fov = lerp(o.fov, q.fov, e); o.focus.lerp(f || q.look, e); o.dof = c.res ? 0.8 : 0.45;
  }

  // ---- 겨누기·누르기 ----
  const lim = () => { const s = st(); return s && s.k === 'pound' ? [0.078, 0] : [0.15, 0.10]; };
  function aimAt(px, py) { const s = st(); if (!s || !CK.STEP[s.k].aim) return; const [x, z] = H().under(scene.rayAt(px, py), CK.STEP[s.k].at), k = s.k === 'pound' ? SV.pound : SV.grill, L = lim(); V.x = clamp(x / k, -L[0], L[0]); V.y = clamp(z / k, -L[1], L[1]); }
  function slide(ix, iy, dt) { const s = st(); if (!s || !CK.STEP[s.k].aim || (!ix && !iy)) return; const L = lim(), v = s.k === 'pound' ? 0.16 : 0.24; V.x = clamp(V.x + ix * v * dt, -L[0], L[0]); V.y = clamp(V.y + iy * v * dt, -L[1], L[1]); }      // 카메라가 앉은이를 마주 보니 +x가 화면 오른쪽, +y가 아래쪽
  const I = () => ({ x: V.x, y: V.y });
  function down() { const c = C(); if (!active()) return false; if (c.res) { if (V.rest <= 0) take('eat'); return true; } if (V.hold) return true; V.hold = true; run(CK.cookPress(get(), I())); return true; }
  function up() { if (!V.hold) return; V.hold = false; if (active()) run(CK.cookRelease(get(), I())); }
  function alt() { const c = C(); if (!active()) return; if (c.res) { if (V.rest <= 0) take('pack'); return; } run(CK.cookAlt(get(), I())); }
  function log() { if (!active() || !verb().fire) return; const r = CK.addLog(get()); if (!r.ok) { if (r.why === 'full') say('장작 자리가 꽉 찼다', 1.2); return; } feed(r.s, 1); }
  function pull() { if (!active() || !verb().fire) return; const r = CK.pullLog(get()); if (r.ok) feed(r.s, -1); }
  function feed(s, k) { V.fire = { s, k }; go('fire', 0.55); if (k > 0) { sfx.log(); buzz(10, 0.2); } else { sfx.unlog(); buzz(8, 0.2); } const p = H().spot('log', s, 0, p1); scene.burst(p.x, p.y + 0.02, p.z, 0xff9a40, 3, 0.10, 'crumb'); }
  const verb = () => CK.cookVerb(get());

  // ---- 있었던 일 → 소리·그림·말 ----
  const skillUp = () => setTimeout(() => toast(`요리 ${get().skills.cook.lv}레벨`, 2000), 1200);
  function run(ev) {
    const s = get(), c = C(); for (const e of ev) {
      H().event(s, e);
      if (e.type === 'there') { if (c) { const k = c.st.k; teach(`ck_${k}`, FIRST[k], 9); } }
      else if (e.type === 'letters') say('긁힌 글자가 드러난다', 2.6);
      else if (e.type === 'tamed') { sfx.ok(); sfx.steam(0.5); buzz(40, 0.5); toast('솥이 길들었다', 2600); if (e.skillUp) skillUp(); off(); return; }
      else if (e.type === 'step') { if (e.k === 'season') say(`“${WORD}” · 아버지 글씨다`, 4.5); V.hold = false; V.x = V.y = 0; V.raise = 0; teach(`ck_${e.k}`, FIRST[e.k], 9); }
      else if (e.type === 'slice') { go('chop', 0.17); sfx.slice(e.t); buzz(9, 0.22); if (e.v < 0.45) say(e.t > COOK.cut[c.st.h || 'pyogo']?.w ? '굵다' : '얇다', 0.9); }
      else if (e.type === 'item') sfx.rustle(0.3);
      else if (e.type === 'drop') { go('drop', 0.75); setTimeout(() => (c && c.st.k === 'fry' ? sfx.sizzle(1) : sfx.plop()), 300); untip(); }
      else if (e.type === 'taste') { go('taste', 1.25); sfx.sip(); say(e.t, 2.2); }
      else if (e.type === 'jang') { go('jang', 1.1); sfx.rustle(0.4); }
      else if (e.type === 'mixed') { say('치즈가 다 녹았다', 1.6); }
      else if (e.type === 'ready') { say(c.st.k === 'fry' ? '다 볶였다' : '', 1.4); }
      else if (e.type === 'spill') { sfx.steam(1); sfx.hiss(); buzz(60, 0.6); say('넘쳤다 · 불이 죽는다', 2.2); scene.rig.shake = Math.max(scene.rig.shake, 0.2); }
      else if (e.type === 'dry') { sfx.crackle(); untip(); }
      else if (e.type === 'open') { go('lid', 0.7); sfx.lid(1); sfx.steam(0.7); }
      else if (e.type === 'log') feed(e.s, 1); else if (e.type === 'pull') feed(e.s, -1); else if (e.type === 'poke') { V.fire = { s: 2, k: 1 }; go('fire', 0.5); sfx.kindle(); const p = H().spot('log', 2, 0, p1); scene.burst(p.x, p.y + 0.03, p.z, 0xffa040, 5, 0.18, 'crumb'); }
      else if (e.type === 'catch') sfx.kindle(0.4);
      else if (e.type === 'pound') { go('hit', 0.16); V.raise = 0; sfx.pound(e.pw); buzz(14 + 22 * e.pw, 0.3 + 0.3 * e.pw); scene.rig.shake = Math.max(scene.rig.shake, 0.08 + 0.16 * e.pw); const p = H().bd(e.x * SV.pound, 0.03, 0); scene.burst(p.x, p.y, p.z, 0xf0dcae, 2 + Math.round(e.pw * 3), 0.10, 'crumb'); if (e.torn) { sfx.snap(0.5); say('찢어졌다 · 얇은 데는 살살', 1.6); } }
      else if (e.type === 'flip') { go('flip', 0.28); sfx.sizzle(0.55); buzz(8, 0.2); if (e.c < 0.55) say('아직 허옇다', 1); else if (e.c > 1.3) say('탔다', 1.1); }
      else if (e.type === 'take') { go('take', 0.4); sfx.pluck(); buzz(10, 0.25); }
      else if (e.type === 'burn') { say('탄내가 난다', 1.3); }
      else if (e.type === 'brush') { go('brush', 0.95); sfx.brush(); sfx.sizzle(0.4); }
      else if (e.type === 'squeeze') { sfx.squish(e.v); buzz(12, 0.3); if (e.v < 0.5) say('더 꾹 쥐자', 1); }
      else if (e.type === 'oil') { go('oil', 1.15); setTimeout(() => sfx.trickle(), 250); }
      else if (e.type === 'toss') { go('toss', 0.34); sfx.toss(e.v); buzz(8, 0.2); }
      else if (e.type === 'glossy') { V.hold = false; sfx.ok(); sfx.steam(0.4); say('검게 윤이 난다', 2.4); }
      else if (e.type === 'done') { const q = c && c.sc[c.sc.length - 1]; if (q && q.t[0] && !c.res) say(q.t[0], 2.2); if (c && !c.res) sfx.ok(); }
      else if (e.type === 'dish') { V.hold = false; V.rest = 1.1; go('serve', 1.0); sfx.bowl(); setTimeout(() => sfx.dish(e.q), 350); buzz(40, 0.5); if (e.skillUp) skillUp(); save(); card(e); }
    }
  }

  // ---- 매 프레임 ----
  function tick(dt, ix = 0, iy = 0) {
    const s = get(), is = active(); if (is !== shown) { shown = is; document.body.classList.toggle('cooking', is); el.ck.hidden = el.ckPad.hidden = !is; if (!is) { el.ckDish.hidden = true; el.ckAlt.hidden = true; document.body.classList.remove('cookaim', 'cookfire', 'cookdone'); scene.rig.shot && scene.rig.shot.cook && (scene.rig.shot = null); } uiKey = ''; } if (!is || dt <= 0) return;
    V.t += dt; V.noteT -= dt; V.rest = (V.rest || 0) - dt; for (const k in V.T) V.T[k] = Math.max(0, V.T[k] - dt); slide(ix, iy, dt); run(CK.cookTick(s, dt, I())); const c = C(); if (!c || !active()) return; if (V.hold && !c.res && c.st.k === 'season' && !c.st.on && verb().main.hold) run(CK.cookPress(s, I())); const S = c.res ? null : c.st;
    // 젓는 빠르기·주무르는 손·치켜든 방망이
    const stir = S && ((S.on && (S.k === 'toen' || (S.k === 'bap' && S.open))) ? 1 : S.on && S.k === 'scrub' ? 1 : S.on && S.k === 'season' ? 0.8 : S.k === 'soup' && S.in && !S.on ? 0.16 : S.k === 'toen' && S.in ? 0.10 : 0); V.stir += ((stir || 0) - V.stir) * Math.min(1, dt * 5); V.th += dt * (0.8 + 5.6 * V.stir) * (V.stir > 0.02 ? 1 : 0); if (S && S.k === 'pound') V.raise += ((S.on ? 0.42 + 0.58 * S.pw : 0.34) - V.raise) * (1 - Math.exp(-dt * (S.on ? 16 : 10)));
    if (S && S.k === 'soup' && S.on) { V.pin = (V.pin || 0) - dt; if (V.pin <= 0) { V.pin = 0.07; const p = H().pt(-0.02 + Math.random() * 0.04, 0.60, -0.03 + Math.random() * 0.04); scene.burst(p.x, p.y, p.z, 0xffffff, 1, 0.03, 'crumb'); } }
    if (S && S.on && (S.k === 'scrub' || S.k === 'season')) { V.pin = (V.pin || 0) - dt; if (V.pin <= 0) { V.pin = 0.13; const a = V.th, p = H().pt(Math.cos(a) * 0.125, 0.37, Math.sin(a) * 0.095 - 0.02); if (S.k === 'scrub') { scene.burst(p.x, p.y, p.z, 0x8a4422, 2, 0.10, 'crumb'); V.scr = !V.scr; if (V.scr) sfx.scrub(); buzz(5, 0.1); } } }
    sound(s, c, S, dt); if (c.res) { if (V.eat > 0) { V.eat -= dt; if (V.eat <= 0) { ate(); return; } } } frameShot(dt); ui(s, c, S);
  }
  /** 끓는 소리·지글거림 (볼륨만 넘긴다) */
  function sound(s, c, S, dt) { const P = c.P, pot = S && ['soup', 'toen', 'blanch', 'bap'].includes(S.k), b = pot ? P.b : 0; sfx.simmer(pot && P.T > 0.75 ? Math.min(1, 0.10 + b * 0.75) : 0, S && S.k === 'bap' && !S.open ? 1 : 0); sfx.frying(S && S.k === 'fry' && S.in ? clamp(0.25 + S.st * 0.6, 0, 1) * clamp(S.pt * 1.3, 0.1, 1) : S && S.k === 'grill' && c.there ? 0.28 : S && S.k === 'season' && S.on ? 0.30 * clamp(S.pt * 1.2, 0, 1) : 0); if (S && S.k === 'bap' && !S.open && P.b > 0.45) { V.rat = (V.rat || 0) - dt; if (V.rat <= 0) { V.rat = 0.16 + Math.random() * 0.22 / Math.max(0.4, P.b); sfx.rattle(0.2 + 0.3 * Math.min(1, P.b)); } } }

  // ---- 화면 글 ----
  let uiKey = '';
  function ui(s, c, S) {
    const v = verb(), steps = DISHES[c.dish].steps, msg = c.res ? '' : V.noteT > 0 && V.note ? V.note : CK.cookSay(s), key = [c.dish, c.i, !!c.res, msg, v.alt, v.fire, c.F.L.length, c.there, V.eat > 0].join(); if (key === uiKey) return; uiKey = key;
    el.ckName.textContent = DISHES[c.dish].name; el.ckStep.textContent = steps.length > 1 && S ? `${STEP_NAME[S.k]} ${c.i + 1}/${steps.length}` : ''; el.ckMsg.textContent = msg; el.ckAdd.hidden = el.ckPull.hidden = !v.fire; el.ckAdd.classList.toggle('dim', c.F.L.length >= COOK.logs); el.ckPull.classList.toggle('dim', !c.F.L.length); el.ckAlt.hidden = !v.alt; el.ckAltTx.textContent = v.alt; el.ckAltIc.innerHTML = v.alt ? ic(v.alt.includes('뚜껑') ? 'pot' : 'ladle') : ''; el.ckDrop.hidden = !!c.res; el.ckQuit.hidden = !!c.res; el.ck.hidden = !!c.res;
    document.body.classList.toggle('cookaim', !!v.aim); document.body.classList.toggle('cookfire', !!v.fire); document.body.classList.toggle('cookdone', !!c.res);
  }
  function card(e) {
    const s = get(), pre = DISHES[e.dish].pre, L = [...new Set(e.t)].slice(0, 3); el.ckDish.hidden = false;
    el.ckDish.innerHTML = `<h3>${pre ? DISHES[e.dish].got : CK.dishName(e.dish, e.q)}${e.first ? '<i>처음</i>' : e.best ? '<i>가장 잘된 솜씨</i>' : ''}</h3><p>${L.join(' · ')}</p>${pre ? '<p class="fx">찬물에 하룻밤 담가 쓴맛을 뺀다</p>' : `<p class="fx">배 +${CK.fullOf(e.dish, e.q)} · ${CK.fxText(e.dish, e.q)}</p>`}<div>${pre ? `<button data-h="eat" class="main">${touch() ? '' : '<kbd>Space</kbd>'}찬물에 담그기</button>` : `<button data-h="eat" class="main">${touch() ? '' : '<kbd>Space</kbd>'}먹기</button><button data-h="pack">${touch() ? '' : '<kbd>F</kbd>'}싸 두기 <small>${CK.packed(s).length}/${COOK.pack}</small></button>`}</div>`;
  }
  el.ckDish.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) take(b.dataset.h); });

  // ---- 그릴 것 ----
  const KQ = new Quaternion(), KE = new Euler();
  /** 그릇 자리 (장면 좌표, 그릇 밑) */
  function bowl(out = new Vector3()) { const A = scene.hero.actor, c = C(), K = KITCHEN.at[c.at] || KITCHEN.at[0], k = V.eat > 0 ? ease((1.9 - V.eat) / 0.55) * ease(V.eat / 0.35) : 0, sv = ease(prog('serve')), h = A ? A.bone('head').getWorldPosition(p2) : p2.set(0, 1, 0), S = CK.seatOf(K, 0), fx = Math.sin(S.face), fz = Math.cos(S.face), hz = ((h.x - S.x) * fx + (h.z - S.z) * fz) / U, z = lerp(lerp(0.50, 0.335, sv), hz + 0.175, k), y = lerp(lerp(h.y - 0.62 * U, h.y - 0.44 * U, sv), h.y - 0.020 * U, k); return out.set(S.x + fx * z * U, y, S.z + fz * z * U); }
  /** cookkit.js에 넘길 것 */
  function view() {
    const c = C(); if (!c || !active()) return null; const o = { stir: V.stir, hand: {}, rub: V.t * 0.4 }; if (c.res) { const k = V.eat > 0 ? ease((1.9 - V.eat) / 0.55) * ease(V.eat / 0.35) : 0, K = KITCHEN.at[c.at] || KITCHEN.at[0]; o.dish = { p: bowl(), q: KQ.setFromEuler(KE.set(-0.62 * k, K.ry, 0, 'YXZ')).clone() }; }
    if (on('oil')) { const k = prog('oil'), a = ease(k / 0.25) * ease((1 - k) / 0.22), p = H().pt(lerp(-0.33, -0.10, a), lerp(0.05, 0.60, a), lerp(-0.47, -0.12, a)); o.hand.oil = { p, q: new Quaternion().setFromEuler(new Euler(0, 0, -1.95 * a)) }; V.oilAt = p; } return o;
  }
  /** actor.js에 넘길 자세 */
  function act() {
    const c = C(); if (!c || !active()) return null; if (!c.there) return { kind: 'walk' }; const K = H(), S = c.res ? null : c.st, o = { kind: 'gather', bare: true, calm: 0.45, up: 0.62, tool: null, reach: 0.44, side: 0, left: KNEE_L, right: KNEE_R };
    if (c.res) { const b = bowl(p1).clone(), sd = 0.082 * U, A = scene.hero.actor, f = CK.seatOf(KITCHEN.at[c.at] || KITCHEN.at[0]).face, cx = Math.cos(f), sx = Math.sin(f), h = (e) => ({ p: new Vector3(b.x + cx * e * sd, b.y + 0.026 * U, b.z - sx * e * sd), fist: 0.40, fast: 24, pinch: 0.045, f: [-e * 0.42, 0.10, 0.90], z: [-e * 0.55, 0.80, 0.0] }); void A; const e = V.eat > 0 ? ease((1.9 - V.eat) / 0.55) * ease(V.eat / 0.35) : 0; return { ...o, reach: lerp(0.40, 0.27, e), up: lerp(0.62, 0.95, e), glad: c.res.q > 1 && V.eat <= 0 ? 1 : 0, left: h(1), right: h(-1) }; }
    // 장작을 넣고 뺄 때는 그쪽 손이 먼저다
    let fire = null; if (on('fire') && V.fire) { const k = prog('fire'), p = K.spot('log', V.fire.s, 0, new Vector3()), a = V.fire.s === 0 || V.fire.s === 2 || V.fire.s === 4 ? 'left' : 'right', q = V.fire.k > 0 ? ease(k * 1.6) : 1 - ease(k * 1.4), c0 = K.pt(0, 0.08, 0); p.lerp(c0, 0.18 * q); p.y += 0.03; fire = { a, h: { p, fist: 0.75, fast: 26 } }; }
    const fin = (r) => { if (fire) { r[fire.a] = fire.h; if (fire.a === 'right') { r.pose = null; r.tool = null; } r.reach = Math.max(r.reach, 0.56); } return r; };
    if (S.k === 'cut') {
      const it = S.it[S.j], s = SV.cut, x = (-it.L / 2 + S.x) * s, k = on('chop') ? Math.sin(Math.PI * Math.pow(prog('chop'), 0.55)) : 0, wait = S.wait > 0 ? 0.05 : 0, h = (S.h === 'pyogo' ? 0.060 : 0.036) + wait, lx = clamp(x + 0.040, -0.10, it.L / 2 * s + 0.01);
      return { ...o, reach: 0.48, side: 0.06, tool: 'knife', right: null, pose: { tip: K.bd(x, lerp(h, 0.002, k), 0.012), u: [0.02, lerp(0.10, -0.03, k), 1], b: [0, -1, 0], len: 0.158, bl: 0.036, k: 34 }, left: { p: K.bd(lx + 0.012, S.h === 'pyogo' ? 0.040 : 0.026, -0.012), fist: 0.62, fast: 22, f: [-0.62, -0.62, 0.42], z: [-0.55, 0.45, 0.70], pinch: 0.035 } };
    }
    if (S.k === 'pound') {
      const hit = on('hit') ? 1 - prog('hit') : 0, r = V.raise * (1 - hit), al = lerp(-0.02, 1.05, r), x = V.x * SV.pound; return { ...o, reach: 0.50, side: 0.02, tool: 'club', right: null, pose: { tip: K.bd(x, 0.030 + 0.24 * r, 0.004 - 0.05 * r), u: [0.10, Math.sin(al), Math.cos(al)], b: [0, -1, 0.1], len: 0.215, bl: 0, k: hit ? 60 : 24 }, left: { p: K.bd(0.142, 0.020, -0.012), fist: 0.5, fast: 14, f: [-0.70, -0.52, 0.50], z: [-0.5, 0.5, 0.65], pinch: 0.035 } };
    }
    if (S.k === 'rub') { const g = ease(S.g), w = Math.sin(V.t * 3.2) * 0.012 * (1 - g), h = (e) => ({ p: K.bd(e * lerp(0.070, 0.038, g) + w, lerp(0.110, 0.070, g), 0.004 + e * w), fist: lerp(0.30, 0.98, g), fast: 26, f: [-e * 0.34, -0.86, 0.38], z: [-e * 0.75, 0.10, 0.60], pinch: 0.045 }); return { ...o, reach: 0.48, left: h(1), right: h(-1) }; }
    if (S.k === 'grill') {
      if (on('brush')) { const k = prog('brush'), i = Math.min(5, Math.floor(k * 6)), p = S.P[i], w = Math.sin(k * 6 * Math.PI * 2) * 0.018; return { ...o, reach: 0.48, side: 0, tool: 'brush', right: null, pose: { tip: K.gr(p.x + w, 0.016, p.y), u: [0.22, -0.80, 0.50], b: [0, 0, 1], len: 0.215, k: 24 } }; }
      const f = on('flip') ? Math.sin(Math.PI * prog('flip')) : on('take') ? Math.sin(Math.PI * prog('take')) * 1.6 : 0, z = on('take') ? prog('take') : 0; return { ...o, reach: 0.48, tool: 'sticks', right: null, pose: { tip: K.gr(V.x - 0.10 * z, V.hold ? 0.008 : 0.040 + 0.05 * f, V.y - 0.05 * z), u: [0.24, -0.76, 0.52], b: [Math.sin(f * 2.4), 0.2, Math.cos(f * 2.4)], len: 0.292, k: 26 } };
    }
    if (S.k === 'scrub' || S.k === 'season') {
      if (S.k === 'season' && !S.on) return fin(o); const a = V.th, w = S.on ? 1 : 0.35, cx = Math.cos(a), sz = Math.sin(a); return fin({ ...o, reach: 0.52, side: 0, tool: 'wisp', right: null, pose: { tip: K.pt(cx * 0.135 * w, S.on ? 0.352 + 0.012 * Math.sin(a * 2) : 0.47, sz * 0.105 * w - 0.02), u: [cx * 0.45, -0.80, sz * 0.40 + 0.12], b: [0, 0.2, 1], len: 0.092, k: 26 }, left: S.k === 'scrub' ? { p: K.pt(0.222, 0.462, -0.085), fist: 0.55, fast: 12, f: [-0.25, -0.55, 0.80], z: [-0.80, 0.45, 0.10], pinch: 0.04 } : KNEE_L });
    }
    if (S.k === 'fry') {
      if (on('oil') && V.oilAt) return fin({ ...o, reach: 0.50, right: { p: V.oilAt.clone().add(p2.set(0, 0.05 * U, 0)), fist: 0.85, fast: 30, f: [0.35, -0.10, 0.90], z: [0.1, 0.95, 0.1] } }); if (on('drop')) return fin(pourHands(o));
      if (!S.in) return fin({ ...o }); const k = on('toss') ? prog('toss') : 1, sw = on('toss') ? Math.sin(Math.PI * k) : 0, a = V.t * 0.9; return fin({ ...o, reach: 0.48, tool: 'paddle', right: null, pose: { tip: K.pt(-0.07 + 0.15 * (on('toss') ? k : 0) + 0.012 * Math.sin(a), 0.325 + 0.10 * sw, -0.03 + 0.03 * Math.cos(a) + 0.03 * sw), u: [0.30, -0.72 + 0.55 * sw, 0.55], b: [0.5, 0.8, 0.2], len: 0.262, k: 30 } });
    }
    if (S.k === 'bap') {
      if (S.lift > 0 || on('lid')) { const p = K.knob(); return fin({ ...o, reach: 0.52, side: 0.12, left: { p, fist: 0.9, fast: 40, f: [0.05, -0.80, 0.58], z: [-0.85, 0.25, 0.30] }, right: on('drop') ? pourHands(o).right : KNEE_R }); }
      if (S.open) { const a = V.th * 0.8, r = 0.085; return fin({ ...o, reach: 0.48, tool: 'paddle', right: null, pose: { tip: K.pt(Math.cos(a) * r, 0.385 + 0.02 * Math.sin(a * 2), Math.sin(a) * r * 0.8), u: [0.22, -0.82, 0.46], b: [0.5, 0.6, 0.5], len: 0.255, k: 22 } }); } return fin(o);
    }
    // 국·된장국·삶기: 국자
    if (on('drop')) return fin(pourHands(o));
    if (S.k === 'soup' && S.on) return fin({ ...o, reach: 0.52, right: { p: K.pt(-0.01, 0.62 + 0.006 * Math.sin(V.t * 22), -0.02), fist: 0.78, fast: 14, f: [0.10, -0.62, 0.70], z: [0.80, 0.30, 0.45], pinch: 0.02 } });
    if (on('taste') && scene.hero.actor) { const k = prog('taste'), a = ease(k / 0.35) * ease((1 - k) / 0.25), h = scene.hero.actor.bone('head').getWorldPosition(p2), f = CK.seatOf(KITCHEN.at[c.at] || KITCHEN.at[0]).face, m = new Vector3(h.x + Math.sin(f) * 0.150 * U, h.y - 0.02 * U, h.z + Math.cos(f) * 0.150 * U), t = K.pt(0.03, 0.40, -0.05).lerp(m, a); return fin({ ...o, reach: 0.52, tool: 'ladle', right: null, pose: { tip: t, u: [lerp(0.26, 0.60, a), lerp(-0.85, 0.10, a), lerp(0.45, -0.62, a)], b: [0, lerp(0.2, 0.95, a), lerp(1, 0.2, a)], len: 0.525, r: lerp(0.06, 0.24, a), k: 18 } }); }
    if (on('jang')) { const k = prog('jang'), a = ease((k - 0.35) / 0.4), j = K.pt(-0.40, 0.055, -0.36), t = j.lerp(K.pt(0.0, 0.36, 0.0), a); t.y += Math.sin(Math.PI * a) * 0.16 * U; return fin({ ...o, reach: lerp(0.45, 0.50, a), side: lerp(-0.25, 0, a), tool: 'ladle', right: null, pose: { tip: t, u: [0.12, -0.90, 0.36], b: [0, 0.2, 1], len: 0.525, k: 16 } }); }
    const inUse = (S.k === 'soup' && S.in) || (S.k === 'toen' && S.jang) || (S.k === 'blanch' && S.in); if (!inUse) return fin(o);
    const a = V.th, r = 0.030 + 0.070 * Math.min(1, V.stir * 1.6), x = Math.cos(a) * r + 0.02, z = Math.sin(a) * r * 0.85; return fin({ ...o, reach: 0.48, side: 0, tool: 'ladle', right: null, pose: { tip: K.pt(x, 0.345, z), u: [0.26 + x * 0.6, -0.85, 0.42 + z * 0.8], b: [0, 0.2, 1], len: 0.525, r: 0.06, k: 20 } });
  }
  /** 도마나 그릇의 것을 솥에 붓는 두 손 */
  function pourHands(o) { const k = prog('drop'), a = ease(k / 0.4), K = H(), p = K.pt(lerp(0.30, 0.03, a), lerp(0.42, 0.62, a), lerp(-0.20, -0.06, a)), h = (e) => ({ p: p.clone().add(p2.set(e * 0.06 * U, 0, 0)), fist: 0.35, fast: 22, f: [-e * 0.2, -0.55 - 0.3 * a, 0.75], z: [-e * 0.7, 0.55, 0.2] }); return { ...o, reach: 0.48, tool: null, left: h(1), right: h(-1) }; }
  const lookPt = () => { const c = C(); if (!c) return null; if (c.res) return V.rest > 0 && V.eat <= 0 ? bowl(look) : null; const sd = CK.sideOf(c); return look.copy(sd > 0 ? H().bd(0, 0.34, 0.45) : sd < 0 ? H().gr(V.x * 0.6, 0.34, 0.45) : H().pt(0, 0.66, 0.40)); };
  const icon = () => { const c = C(), S = st(); if (!c) return ''; if (!S) return ic('bowl'); const v = verb().main.t; return v.includes('장작') || v.includes('불') ? ic('log') : v.includes('소금') ? ic('salt') : v.includes('치즈') ? ic('jang') : v.includes('기름') ? ic('oil') : v.includes('넣기') || v.includes('얹기') ? ic(c.dish === 'gosa' || c.dish === 'blanch' ? 'gosari' : Object.keys(DISHES[c.dish].herb)[0]) : v.includes('뚜껑') ? ic('pot') : v.includes('젓기') || v.includes('건지') ? ic('ladle') : v.includes('문지') ? ic('wisp') : v.includes('보리') ? ic('paddle') : ic(ICON[S.k] || 'pot'); };
  for (const [k, f] of [['ckAdd', log], ['ckPull', pull], ['ckAlt', alt]]) el[k].addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); f(); el[k].classList.add('on'); setTimeout(() => el[k].classList.remove('on'), 140); });
  el.ckQuit.onclick = quit; { let armed = 0; el.ckDrop.onclick = () => { if (performance.now() - armed < 2600) { armed = 0; el.ckDrop.textContent = '버리기'; drop(); } else { armed = performance.now(); el.ckDrop.textContent = '정말 버릴까'; setTimeout(() => { if (performance.now() - armed >= 2500) el.ckDrop.textContent = '버리기'; }, 2650); } }; }
  return { start, resume, quit, drop, active, tick, view, act, down, up, alt, log, pull, aimAt, lookPt, zoom: (k) => { V.zoom = clamp(V.zoom * k, 0.72, 1.45); }, verb: () => { const c = C(); return c && c.res ? '' : verb().main.t; }, hold: () => !!verb().main.hold || (st() && st().k === 'pound'), icon, aims: () => !!verb().aim, V };
}
void HERBS;
