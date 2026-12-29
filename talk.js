// talk.js — 대화 화면 (그리기·입력만): 말은 tale.mjs(옛 이야기 story.mjs · 누나의 집 life.mjs), 사람은 folk.js. 어깨 너머 → 얼굴로 화면을 나누고, 글은 한 자씩 나온다
// 줄은 글('나:' 내 말, '(…)' 속말)이거나 { who, text, mood, act, narr, to }(줄마다 말하는 사람이 바뀐다. who가 없으면 지문). q.set = 여럿이 둘러앉은 자리: { c 이야기의 가운데, wide() 자리 전체를 보는 카메라, on(act) 화면 일 }
import * as THREE from 'three';
import * as ST from './tale.mjs';
import { modelOf, placed } from './npc.mjs';
import { esc } from './ui.js';

const UP = new THREE.Vector3(0, 1, 0), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** o = { get, scene, el, sfx, opt, touch(), onEnd(ev, notes, more) } */
export function createTalk({ get, scene, el, sfx, opt, touch, onEnd }) {
  const K = { on: false, who: null }; let node = null, key = '', line = 0, text = '', n = 0, t = 0, choices = [], sel = 0, shotKey = '', side = 1, own = false, narr = false, feel = '', set = null, born = 0, still = 0; const seen = new Set();
  const P = new THREE.Vector3(), N = new THREE.Vector3(), d = new THREE.Vector3(), r = new THREE.Vector3(), shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34, k: 2.2, cut: false }, p0 = new THREE.Vector3(), l0 = new THREE.Vector3();
  const speed = () => ({ slow: 20, mid: 34, fast: 70, now: 1e4 }[opt.text || 'mid'] || 34);
  K.open = (q) => {
    const s = get(); K.on = true; K.who = q.who; set = q.set || null; born = performance.now(); still = 0; document.body.classList.add('talking'); el.talk.hidden = false; face(s); pickSide(); shotKey = ''; seen.clear(); start(q.node, q.key);
  };
  K.close = () => { K.on = false; K.who = null; node = null; set = null; scene.folk.eye = scene.folk.to = null; scene.rig.shot = null; scene.rig.key = null; scene.folk.speak(last, false); document.body.classList.remove('talking', 'choosing'); el.talk.hidden = true; el.tkOpt.innerHTML = ''; };
  let last = null;
  /** 마주 보고 선다 */
  function face(s) { const q = scene.folk.list.find((o) => o.id === K.who); if (!q || set) return; s.player.face = Math.atan2(q.x - s.player.x, q.z - s.player.z); }
  function start(nd, k) { node = nd; key = k; if (k && k !== 'chat') seen.add(k); line = 0; choices = []; el.tkOpt.innerHTML = ''; document.body.classList.remove('choosing'); if (nd.who && nd.who !== K.who && scene.folk.get(nd.who)) { K.who = nd.who; face(get()); pickSide(); } say(); }
  function say() {
    const s = get(); let l = ST.lineOf(s, node.say[line]) || ''; own = narr = false; feel = ''; let think = false;
    if (typeof l === 'object') {      // 줄마다 말하는 사람이 다르다
      const q = l; own = q.who === 'me'; narr = !q.who || q.narr; feel = q.mood || ''; if (set && set.on) set.on(q.act || ''); if (q.who && !own && q.who !== K.who && scene.folk.get(q.who)) { K.who = q.who; face(s); if (!set) pickSide(); } if (set) { scene.folk.eye = own ? null : K.who; scene.folk.to = own ? null : q.to || null; } l = q.text;
    } else { if (l.startsWith('나:')) { own = true; l = l.slice(2).trim(); } if (/^\([^()]*\)$/.test(l)) { think = true; l = l.slice(1, -1); } }
    text = l; n = 0; t = 0; const F = ST.FOLK[K.who] || { name: '', role: '' };
    el.tkName.innerHTML = narr ? '' : own || think ? '<b>나</b>' : `<b>${esc(F.name)}</b><small>${esc(F.role)}</small>`; el.tkText.className = narr ? 'narr' : think ? 'think' : own ? 'own' : ''; el.tkText.innerHTML = ''; frame();
    if (last && last !== K.who) scene.folk.speak(last, false); last = K.who; el.tkGo.classList.remove('on');
  }
  /** 넘기기: 글이 다 안 나왔으면 다 보이고, 나왔으면 다음 말 */
  K.next = () => {
    if (!K.on || performance.now() - born < 220) return; if (n < text.length) { n = text.length; show(); return; } if (choices.length) return;
    if (line + 1 < node.say.length) { line++; say(); return; } finish(-1);
  };
  K.choose = (i) => { if (!K.on || !choices[i]) return; sfx.ok && sfx.ok(); finish(i); };
  K.move = (k) => { if (!choices.length) return; sel = (sel + k + choices.length) % choices.length; mark(); };
  K.enter = () => { if (choices.length) K.choose(sel); else K.next(); };
  Object.defineProperty(K, 'choosing', { get: () => choices.length > 0 });
  function mark() { el.tkOpt.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === sel)); }
  function offer() {
    const s = get(); choices = ST.optsOf(s, node, seen); if (!choices.length) return; sel = 0; document.body.classList.add('choosing'); el.tkOpt.innerHTML = choices.map((c, i) => `<button data-i="${i}"><kbd>${i + 1}</kbd><span>${esc(c[0])}</span></button>`).join('');
    el.tkOpt.querySelectorAll('button').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); K.choose(+b.dataset.i); }; b.onpointerenter = () => { sel = +b.dataset.i; mark(); }; }); if (!touch()) mark(); frame();
  }
  function finish(i) {
    const s = get(), was = node, q = ST.endNode(s, was, i, seen); choices = []; const nx = q.next ? ST.nodeOf(q.next, s) : null; onEnd(q.ev, q.notes, !!nx); if (!K.on) return; if (nx) start(nx, q.next); else { K.close(); onEnd(null, [], false); }
  }
  function show() { el.tkText.innerHTML = `${esc(text.slice(0, n))}<i>${esc(text.slice(n))}</i>`; if (n >= text.length) { if (line === node.say.length - 1 && node.opt) offer(); else el.tkGo.classList.add('on'); } }

  // ---- 카메라 ----
  // 얼굴에서 카메라까지 막는 것이 없는 거리 (한 장면에 한 번만 잰다)
  // 얼굴 가운데뿐 아니라 양 볼·턱 밑도 재서 가는 기둥이 얼굴에 걸치는 자리를 피한다 (가슴까지 재면 키 작은 상인이 판매대에 걸려 카메라가 코앞에 붙는다)
  const q0 = new THREE.Vector3(), side0 = new THREE.Vector3(), d2 = new THREE.Vector3(), h2 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const free = (A, pos) => { const L = A.distanceTo(pos); side0.copy(pos).sub(A).cross(UP).normalize(); let m = 9; for (const [u, v] of [[0, 0], [0.085, 0], [-0.085, 0], [0, -0.10]]) { q0.copy(A).addScaledVector(side0, u); q0.y += v; const h = scene.los(q0, pos); if (h < L) m = Math.min(m, Math.max(0.40, h - 0.10)); } return m; };
  const clip = (A, pos, m) => { d.copy(pos).sub(A); const L = d.length(); if (m < L) pos.copy(A).addScaledVector(d, m / L); };
  // 겨눌 얼굴: 실제 머리 자리를 천천히 따라간다 (젓기·앉기처럼 몸을 기울인 사람도 한가운데, 흔들림은 안 탄다)
  const NF = new THREE.Vector3(); let nfWho = null;
  function heads(dt = 0) { const s = get(); if (!scene.hero.actor || !scene.folk.head(K.who, N)) return false; scene.hero.actor.faceAt(P); P.x = s.player.x; P.z = s.player.z; if (nfWho !== K.who || !K.on || NF.distanceTo(N) > 0.8) { nfWho = K.who; NF.copy(N); } else NF.lerp(N, 1 - Math.exp(-dt * 1.8)); N.copy(NF); return true; }
  function pickSide() {
    if (!heads()) { side = 1; return; } let best = -1, w = 1; const o = own; own = false;
    for (const k of [1, -1]) { side = k; over(p0, l0); const a = Math.min(free(N, p0), N.distanceTo(p0)); close(p0, l0); const b = Math.min(free(N, p0), N.distanceTo(p0)), v = a + b * 1.5 + (k > 0 ? 0.02 : 0); if (v > best) { best = v; w = k; } if (a > 1.2 && b > 0.7) break; } side = w; own = o;
  }
  const big = (me) => (me ? scene.hero.actor.big : scene.folk.big(K.who));      // 머리가 큰 모형은 그만큼 물러서서 본다
  // 어깨 너머 (세로 화면은 좌우가 좁아 얼굴을 가운데 가까이)
  function over(pos, look) { d.copy(N).sub(P); d.y = 0; const L = d.length() || 1; d.multiplyScalar(1 / L); r.crossVectors(d, UP).normalize(); pos.copy(P).addScaledVector(d, Math.max(-0.42, L - 1.12) - (big(true) - 1) * 0.5).addScaledVector(r, 0.34 * side * big(true)); pos.y = P.y + 0.10; look.copy(N).addScaledVector(r, (innerWidth < innerHeight ? 0.03 : 0.10) * side); look.y = N.y + 0.005; }
  // 얼굴
  function close(pos, look, k) { d.copy(P).sub(N); d.y = 0; d.normalize(); r.crossVectors(d, UP).normalize(); const a = own ? -1 : 1, A = own ? P : N, f = own ? -1 : 1; const m = big(own); pos.copy(A).addScaledVector(d, f * (k || 0.74) * m).addScaledVector(r, -0.26 * side * a * m); pos.y = A.y + 0.035; look.copy(A); look.y = A.y + 0.012; }
  function frame() { const S0 = get().story, many = !!(S0 && S0.place && S0.place[K.who]); if (set) { const l = node.say[line]; shotKey = choices.length || !line || (l && l.act) || (narr && !(l && l.who)) ? 'wide' : own ? 'own' : 'near'; return; } shotKey = choices.length ? 'opt' : own ? 'own' : line % 3 === (many ? 1 : 0) && !(line && many) ? 'over' : 'near'; }   // 여럿이 모인 자리(many)에서는 말하는 얼굴만 가까이
  let shown = '', drift = 0, lim = 9, lat = 0;
  // 얼굴 A와 카메라 사이를 다른 사람의 머리가 얼마나 비켜 있나 (0 아래 = 가린다)
  const apart = (A, pos) => { let m = 9; d2.copy(pos).sub(A); const L = d2.length() || 1; d2.multiplyScalar(1 / L); const see = (H, R) => { side0.copy(H).sub(A); const t = clamp(side0.dot(d2), 0, L); m = Math.min(m, side0.addScaledVector(d2, -t).length() - R); }; if (!own) see(P, 0.085 + (big(true) - 1) * 0.14); for (const o of scene.folk.list) if ((own || o.id !== K.who) && scene.folk.head(o.id, h2) && h2.distanceTo(A) < 2) see(h2, 0.085 + (scene.folk.big(o.id) - 1) * 0.14); return m; };
  /** 얼굴을 보는 옆자리: 그 사람이 바라보는 쪽에 서고, 남의 머리에 걸리면 더 바깥으로, 그래도 안 되면 반대쪽으로 비켜난다 (d·r이 정해진 뒤) */
  function aside(A, L, m) { const to = own ? N : (scene.folk.to && scene.folk.head(scene.folk.to, t2)) || P, s = r.x * (to.x - A.x) + r.z * (to.z - A.z) < -0.05 ? -m : m; let best = 0.20 * s, top = -9; for (const u of [0.20, 0.34, 0.46, -0.20, -0.34, -0.46]) { q0.copy(A).addScaledVector(d, L).addScaledVector(r, u * s); const c = apart(A, q0); if (c > 0.09) return u * s; if (c > top) { top = c; best = u * s; } } return best; }
  /** 둘러앉은 자리: 전체는 정한 자리에서, 얼굴은 이야기의 가운데 쪽에서 (맞은편 사람의 어깨에 걸리지 않게 조금 위에서) */
  function round(dt) {
    if (!heads(dt)) return; drift += dt; const k = shotKey, id = `${k}:${k === 'wide' ? '' : own ? 'me' : K.who + '>' + (scene.folk.to || '')}`, fresh = id !== shown; if (fresh) { shot.cut = true; shown = id; drift = 0; }
    if (k === 'wide') { const W = set.wide(innerWidth / innerHeight); shot.pos.set(...W.pos); shot.look.set(...W.look); shot.fov = W.fov - Math.min(1.6, drift * 0.16); shot.focus = 0; scene.rig.key = null; }
    else { const A = own ? P : N; d.set(set.c[0], A.y, set.c[2]).sub(A); d.y = 0; d.normalize(); r.crossVectors(d, UP).normalize(); const m = big(own); if (fresh) lat = aside(A, 0.78 * m, m); shot.pos.copy(A).addScaledVector(d, (0.78 - Math.min(0.06, drift * 0.01)) * m).addScaledVector(r, lat); shot.pos.y = A.y + 0.05; shot.look.copy(A); shot.look.y = A.y - (innerWidth < innerHeight ? 0.05 : 0.02); shot.fov = innerWidth < innerHeight ? 44 : 32; shot.focus = shot.pos.distanceTo(A); scene.rig.key = A; scene.rig.keySide = -1; }
    shot.k = 2.4; scene.rig.shot = shot;
  }
  function camera(dt) {
    if (set) { round(dt); return; } if (!heads(dt)) return; drift += dt; const k = shotKey, A = k === 'own' ? P : N, wide = k === 'over' || k === 'opt', fresh = k !== shown || !scene.rig.shot; if (fresh) { shot.cut = !!scene.rig.shot && still > 0.4; shown = k; drift = 0; }
    if (wide) { over(p0, l0); shot.fov = 33 - Math.min(2, drift * 0.35); } else { close(p0, l0, Math.max(0.60, 0.76 - drift * 0.012)); shot.fov = 30; }
    if (fresh || (drift < 1.2 && Math.floor(drift * 3) !== Math.floor((drift - dt) * 3))) lim = free(A, p0); const want = A.distanceTo(p0); clip(A, p0, lim); if (lim < want) shot.fov = 2 * Math.atan(Math.tan(shot.fov * Math.PI / 360) * Math.min(1.45, want / lim)) * 180 / Math.PI;      /* 막혀서 다가선 만큼 넓게 본다 */
    const w = innerWidth / innerHeight, D = p0.distanceTo(l0); if (w < 1) { shot.fov *= 1.32; l0.y -= D * 0.045; } else l0.y -= 0.015;
    if (k === 'opt') { if (innerHeight <= 520 && w > 1) { d.copy(l0).sub(p0).normalize(); r.crossVectors(d, UP).normalize(); l0.addScaledVector(r, D * 0.13); } else l0.y -= D * (w < 1 ? 0.14 : 0.07); }
    const e = shot.cut || !scene.rig.shot || drift === 0 ? 1 : 1 - Math.exp(-dt * 5); shot.pos.lerp(p0, e); shot.look.lerp(l0, e); shot.k = 2.4; shot.focus = shot.pos.distanceTo(A); scene.rig.shot = shot; scene.rig.key = A; scene.rig.keySide = side;
  }
  K.tick = (dt) => {
    if (!K.on) return; const s = get(), q = set ? null : scene.folk.list.find((o) => o.id === K.who); still += dt;
    // 알맞은 거리로 한 걸음
    if (q && still < 0.6 && !placed(s, K.who) && !['trade', 'hammer', 'sit', 'sitlow'].includes(q.act)) { const dx = s.player.x - q.x, dz = s.player.z - q.z, D = Math.hypot(dx, dz) || 1, w = clamp(D, 0.86, 1.05); if (Math.abs(w - D) > 0.01) { const m = clamp(w - D, -dt * 1.4, dt * 1.4); K.step(dx / D * m, dz / D * m); } }
    if (q) s.player.face = Math.atan2(q.x - s.player.x, q.z - s.player.z);
    if (n < text.length) { t += dt * speed(); const c = text[Math.max(0, n - 1)], hold = /[.?!…]/.test(c) ? 6 : /[,·]/.test(c) ? 3 : 0; if (t >= hold + 1) { const k = Math.floor(t - hold), was = n; t -= hold + k; n = Math.min(text.length, n + k); for (let i = was; i < n - 1; i++) if (/[.?!…]/.test(text[i])) { n = i + 1; break; } show(); } }      // 쉰 만큼은 다음 글자가 나올 때만 덜어 낸다 (먼저 덜면 마침표 뒤에서 영영 멈춘다)
    const talking = !own && !narr && n < text.length; scene.folk.speak(K.who, talking, mood(text)); camera(dt);
  };
  K.step = () => {};
  // 말끝으로 읽는 기분 + 사람마다의 천성(WARM: 늘 웃는 상 ↔ 무뚝뚝한 상)
  const WARM = { haemi: 0.20, nuri: 0.18, bori: 0.22, m1: 0.16, f1: 0.14, hansol: 0.10, f2: 0.06, dodam: 0.04, maro: 0.04, m2: -0.08, dolmi: -0.10, beom: -0.12, garam: -0.14, kin_weaver: 0.12, kin_carver: 0, kin_elder: 0.18 };
  // 원고에 적힌 표정 (SCENE-FORMAT의 mood). 없으면 말끝으로 읽는다
  const FEEL = { 보통: { smile: 0.10, brow: 0.04 }, 미소: { smile: 0.42, brow: 0.10 }, 웃음: { smile: 0.75, joy: 0.5, brow: 0.2 }, 걱정: { smile: 0, worry: 0.7, brow: 0.2 }, 굳음: { smile: 0, frown: 0.45, down: 0.25 }, 슬픔: { smile: 0, worry: 0.6, down: 0.5, soft: 0.4 } };
  const mood = (x) => { const w = WARM[modelOf(K.who)] || 0; if (FEEL[feel] && !own) return FEEL[feel]; return /…/.test(x) ? { smile: 0, frown: 0.25, brow: -0.1 } : /[!]/.test(x) ? { smile: 0.48 + w, brow: 0.32 } : /\?/.test(x) ? { smile: 0.26 + w, brow: 0.42 } : { smile: 0.32 + w, brow: 0.05 }; };
  el.talk.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; e.preventDefault(); K.next(); });
  return K;
}
