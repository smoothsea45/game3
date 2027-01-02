// 의식주 — 채광 시험판(dig.html)의 진입점: 조작·소리·화면 글. 규칙은 lode.mjs, 그리기는 lodeface.js
// 겨누기와 치기를 나눈다: 겨눔 원은 흔들리지 않고, 힘을 실을수록 커진다. 놓으면 그 원 안 어딘가에 맞는다 (가운데일수록 잦다)
// 남은 양·진행률·품삯·정답 표시는 두지 않는다. 캔 것은 발밑을 볼 때만 적는다. 저장하지 않는다
import * as R from './lode.mjs';
import { createLodeFace } from './lodeface.js';
import { sfx, rock, unlock, preload, ambience, setVolumes } from './sound.js';
import { ic, gl } from './ui.js';

const Q = new URLSearchParams(location.search), MOBILE = matchMedia('(pointer: coarse)').matches, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), canvas = document.getElementById('view');
document.body.insertAdjacentHTML('beforeend', `
  <div id="lodeTop"><span class="lseg" data-k="kind"><button data-v="copper">구리</button><button data-v="quartz">석영</button></span><span class="lseg" data-k="hand"><button data-v="novice">초보 손</button><button data-v="master">숙련자 손</button></span><button id="lodeNew">새 막장</button><button id="lodeDown">발밑 보기</button></div>
  <div id="lodePile" hidden></div>
  <div class="digbar"><div id="digMsg"></div><div class="gaugerow" id="lodeForce"><div id="gauge" class="pick"><div id="gfill"></div></div></div><div id="tools"><button data-tool="pick"><kbd>1</kbd>${ic('pick2', 26)} 곡괭이</button><button data-tool="chisel"><kbd>2</kbd>${ic('chisel', 26)} 정</button></div></div>
  <div id="stickZone"></div><div id="stick"><div id="knob"></div></div>
  <div id="zoom"><button id="zin" aria-label="확대">${gl('plus')}</button><button id="zout" aria-label="축소">${gl('minus')}</button></div>
  <div id="digPad"><button id="padChisel" aria-label="정으로 두드리기">${ic('chisel')}<small>정</small></button><button id="padPick" aria-label="곡괭이로 치기">${ic('pick2')}<small>곡괭이</small></button></div>
  <div id="lodeWait">채광 시험판을 불러오는 중</div>`);
const $ = (id) => document.getElementById(id);

const face = createLodeFace({ canvas, MOBILE }), faces = {}, FIRST = { copper: +Q.get('copper') || 268, quartz: +Q.get('quartz') || 4 };
const S = { kind: 'copper', hand: 'novice', tool: 'pick', x: R.W / 2, y: R.H * 0.5, down: false, pan: false };
let hold = null, shot = null, cool = 0, time = 0, L = null, ready = false, said = new Set(), quietT = 0;
const hand = () => R.HANDS[S.hand], buzz = (n) => { if (navigator.vibrate) try { navigator.vibrate(n); } catch { /* 무시 */ } };
const say = (t, secs = 6) => { $('digMsg').textContent = t; $('digMsg').classList.toggle('on', !!t); quietT = secs; }, once = (k, t, secs) => { if (!said.has(k)) { said.add(k); say(t, secs); } };

// ---- 막장·손·연장 고르기 ----
function show(kind, fresh) { S.kind = kind; if (fresh || !faces[kind]) faces[kind] = R.newFace(kind, fresh ? 1 + Math.floor(Math.random() * 1e6) : FIRST[kind]); L = faces[kind]; hold = shot = null; S.x = R.W / 2; S.y = R.H * 0.5; face.set(L, fresh); if (kind === 'copper') tool('pick'); document.body.classList.toggle('nochisel', kind === 'copper'); look(false); marks(); }
function tool(t) { if (t === 'chisel' && S.kind === 'copper') return; hold = null; S.tool = t; marks(); }
function marks() { document.querySelectorAll('#lodeTop .lseg').forEach((s) => s.querySelectorAll('button').forEach((b) => b.classList.toggle('on', S[s.dataset.k] === b.dataset.v))); document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === S.tool)); $('padPick').classList.toggle('sel', S.tool === 'pick'); $('padChisel').classList.toggle('sel', S.tool === 'chisel'); $('lodeForce').style.visibility = S.tool === 'pick' ? '' : 'hidden'; }
const kg = (v) => (v < 1 ? Math.round(v * 1000) + 'g' : v.toFixed(1) + 'kg');
/** 발밑을 내려다본다: 그때만 쌓인 것을 적는다 */
function look(on) {
  S.down = on; hold = null; $('lodeDown').textContent = on ? '막장 보기' : '발밑 보기'; $('lodeDown').classList.toggle('on', on); document.body.classList.toggle('lookdown', on); $('lodePile').hidden = !on; if (!on) return;
  const h = R.heapOf(L), rows = []; if (!h.kg && !h.whole.length && !h.shard) rows.push(['아직 캔 것이 없다', '']); else { rows.push(['쌓인 돌', kg(h.kg)]); if (S.kind === 'copper') rows.push(['그 속의 구리', kg(h.cu)]); else { rows.push(['온전한 결정', h.whole.length ? h.whole.length + '개' : '없음']); if (h.whole.length) rows.push(['가장 긴 것', Math.round(Math.max(...h.whole.map((c) => c.len)) * 100) + 'cm']); if (h.shard) rows.push(['깨진 결정 조각', kg(h.shard)]); } }
  $('lodePile').innerHTML = rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
}

// ---- 치기 ----
function press(t = S.tool) { unlock(); if (!ready || S.down) return; if (t !== S.tool) tool(t); if (S.tool !== t || hold) return; hold = { kind: t, secs: 0, next: 0, u: Math.random(), v: Math.random() }; }
function release() {
  const h = hold; hold = null; if (!h || h.kind !== 'pick' || (shot && !shot.go)) return; const a = aim(h, true), p = a.p; if (p < R.PICK.least) return;      // 헛누름은 치지 않는다
  shot = { ...a, at: fall(h), who: hand(), go: false };
}
/** 이번 타격이 닿을 자리: 들 때 뽑은 대로 원 안의 한 점이고, 원이 커지면 그만큼 멀어진다 */
const fall = (h) => R.landAt(S.x, S.y, R.ringOf(hand(), R.powerAt(hand(), h.secs)), h.u, h.v).map((v, i) => clamp(v, 0.03, (i ? R.H : R.W) - 0.03));
/** 지금의 겨눔 원: 가운데는 겨눈 자리에 가만히 있고 힘만큼 커진다. 놓은 뒤에는 맞을 때까지 그대로다 */
function aim(h = hold, live = false) {
  if (shot && !live) return { x: shot.x, y: shot.y, R: shot.R, p: shot.p, held: true };
  const p = h ? (h.kind === 'pick' ? R.powerAt(hand(), h.secs) : 0.3) : 0, { x, y } = S; if (S.tool === 'pick') return { x, y, R: R.ringOf(hand(), p), p, held: !!h };
  // 정: 바위에 대고 두드리니 벗어나지 않는다. 보이는 결정을 겨누면 날이 그 밑동 둘레로 간다
  const t = R.chiselAt(L, x, y); return { x: t.x, y: t.y, at: [x, y], gem: t.i, R: t.i < 0 ? R.CHISEL.R * 0.6 : L.crystals[t.i].r * 1.25, p, held: !!h };
}
/** 시험판이 파이는 끝에 닿았다: 막힌 벽으로 여기지 않게 그때만 알린다 (석영 틈 속에서는 둘레에 뗄 결정이 없을 때) */
const bottom = (r) => { if (!r.chunks.length && !r.crystals.length && r.fixed && !(r.hole && L.crystals.some((c) => !(c.st & 1) && Math.hypot(c.x - r.x, c.y - r.y) < 0.12))) say('시험판은 여기까지만 파인다. 옆을 넓히거나 새 막장을 고른다', 5); };
function hit(s) { const r = R.strike(L, ...s.at, s.p, s.who.hard); if (Math.hypot(s.at[0] - s.x, s.at[1] - s.y) > 0.05) once('wide', '원 안 어딘가에 맞는다. 약하게 칠수록 정확하다', 6); bottom(r); rock.blow(s.p, S.kind === 'quartz' ? 3 : 1, r.rich > 0.3, r.loose); after(r); buzz(r.big ? [48, 24, 120] : r.snap ? [Math.round(18 + 30 * s.p), 34, 14, 26, 14, 26, 22] : r.chunks.length ? [18 + Math.round(30 * s.p), 26, Math.round(20 + Math.min(70, r.kg * 9))] : Math.round(14 + 34 * s.p)); return r; }
function tapHit(a) { const r = R.tap(L, ...a.at); bottom(r); rock.tap(r.chunks.length || r.crystals.length, r.crystals.length ? r.loose : 0.2); after(r); buzz(9); return r; }
function after(r) {
  if (r.big) { rock.burst(); said.add('how'); }
  else if (r.chunks.length) { rock.tear(r.kg); said.add('how'); }
  else if (r.tool === 'pick' && r.grew > 0.25) setTimeout(() => rock.crack(clamp(r.grew / 3, 0.15, 1)), 45);
  if (r.snap) setTimeout(() => rock.rip(), 60);
  if (r.tool === 'pick' && r.loose > 0.55 && !r.chunks.length) setTimeout(() => rock.trickle(r.loose), 130);
  for (const e of r.crystals) { if (e.type === 'broke' || (e.type === 'stub' && !r.crystals.some((q) => q.type === 'broke' && q.i === e.i))) rock.quartz(true); else if (e.type === 'crack') rock.quartz(false); else if (e.type === 'free') sfx.pop(); }
  if (S.kind === 'quartz' && L.crystals.some((c) => c.st === 0 && R.seenCrystal(L, c))) once('gem', '결정이 보인다. 정으로 두드리면 밑동부터 떨어지고, 곡괭이에는 깨진다', 9);
}
// 돌마다 닿을 때 한 번씩 울린다. 들썩이며 자리 잡는 것은 소리 내지 않고, 잔돌이 한꺼번에 닿으면 조금씩 벌려 울린다 (겹치면 자갈 쏟는 소리로 뭉개진다)
let nextT = 0; face.setOnLand((b, v) => { if (b.big && v > 1.2) buzz(110); if (v < 1 || time - b.rang < 0.12) return; const t = b.kg < 0.7 ? Math.max(time, nextT) : time; if (t - time > 0.16) return; b.rang = time; nextT = t + 0.03 + 0.07 * Math.random(); rock.land(b.kg, v, t - time); });

// ---- 막대·손가락·마우스·키 ----
const stick = { x: 0, y: 0 }, keys = new Set(), ptr = new Map(); let pinch = 0;
const touchOn = () => document.body.classList.add('touch'); if (MOBILE) touchOn();
{ const base = $('stick'), knob = $('knob'), zone = $('stickZone'); let id = null; const at = (e) => { const b = base.getBoundingClientRect(), r = b.width * 0.36; let x = (e.clientX - b.left - b.width / 2) / r, y = (e.clientY - b.top - b.height / 2) / r; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * r}px, ${y * r}px)`; S.pan = false; }, off = () => { id = null; stick.x = stick.y = 0; knob.style.transform = ''; base.classList.remove('on'); };
  zone.addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); touchOn(); id = e.pointerId; zone.setPointerCapture(id); base.classList.add('on'); at(e); }); zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); }); for (const t of ['pointerup', 'pointercancel']) zone.addEventListener(t, (e) => { if (e.pointerId === id) off(); }); addEventListener('blur', off); }
for (const [id, t] of [['padPick', 'pick'], ['padChisel', 'chisel']]) { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); touchOn(); b.setPointerCapture(e.pointerId); b.classList.add('on'); press(t); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, (e) => { b.classList.remove('on'); if (n === 'pointercancel') hold = null; else release(); e.preventDefault(); }); }
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const point = (e) => { if (S.down) return; [S.x, S.y] = face.faceAt(e.clientX, e.clientY).map((v, i) => clamp(v, 0.02, (i ? R.H : R.W) - 0.02)); };
canvas.addEventListener('pointerdown', (e) => { unlock(); if (e.pointerType === 'touch') touchOn(); canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, touch: e.pointerType === 'touch' }); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } if (e.pointerType !== 'touch' && e.button === 0) { S.pan = false; point(e); press(); } });
canvas.addEventListener('pointermove', (e) => { const p = ptr.get(e.pointerId), dx = p ? e.clientX - p.x : 0, dy = p ? e.clientY - p.y : 0; if (p) { p.x = e.clientX; p.y = e.clientY; } if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 10) zoom(pinch / d); pinch = d; return; } if (p && (p.touch || p.b === 2)) { S.pan = true; face.pan(dx, dy); return; } if (e.pointerType !== 'touch') point(e); });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (p && !p.touch && p.b === 0) { if (n === 'pointercancel') hold = null; else release(); } });
const zoom = (k) => { face.cam.zt = clamp(face.cam.zt * k, 0.5, 1.25); }; canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY / 300, -1, 1) * 0.5)); }, { passive: false }); $('zin').onclick = () => zoom(0.8); $('zout').onclick = () => zoom(1.25);
const KEY = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (e.repeat) return; if (KEY[k]) keys.add(k); else if (k === ' ') { e.preventDefault(); press(); } else if (k === '1') tool('pick'); else if (k === '2') tool('chisel'); else if (k === 'f') look(!S.down); });
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ') release(); }); addEventListener('blur', () => { keys.clear(); hold = null; });
document.querySelectorAll('#lodeTop .lseg button').forEach((b) => { b.onclick = () => { unlock(); const k = b.parentNode.dataset.k; if (k === 'hand') { S.hand = b.dataset.v; hold = null; marks(); } else if (S.kind !== b.dataset.v) show(b.dataset.v); b.blur(); }; });
document.querySelectorAll('#tools button').forEach((b) => { b.onclick = () => { tool(b.dataset.tool); b.blur(); }; }); $('lodeNew').onclick = (e) => { show(S.kind, true); e.currentTarget.blur(); }; $('lodeDown').onclick = (e) => { look(!S.down); e.currentTarget.blur(); };

// ---- 매 프레임 ----
let ratio = Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 2), slow = 0, last = 0; const FIX = Q.has('hold');
const size = () => face.resize(innerWidth, innerHeight, ratio); addEventListener('resize', size);
/** 버거우면 해상도를 조금씩 낮춘다 */
function autoRes(dt) { if (FIX || !ready) return; slow += ((dt > 0.026 ? 1 : dt < 0.019 ? -0.6 : 0) - slow * 0.01); slow = clamp(slow, -200, 45); if (slow >= 45 && ratio > 0.62) { ratio = Math.max(0.6, ratio * 0.86); slow = 0; size(); } }
function step(dt) {
  time += dt; cool = Math.max(0, cool - dt); let mx = stick.x, my = stick.y; for (const k of keys) { mx += KEY[k][0]; my += KEY[k][1]; } const m = Math.hypot(mx, my); if (m > 0.05 && !S.down) { const v = (S.tool === 'pick' ? 1.35 : 0.85) * Math.min(1, m) ** 1.6 / m * face.cam.z * dt; S.x = clamp(S.x + mx * v, 0.02, R.W - 0.02); S.y = clamp(S.y + my * v, 0.02, R.H - 0.02); S.pan = false; }
  if (hold) { hold.secs += dt; if (hold.kind === 'pick') R.warm(L, ...fall(hold), 0.2, 6); if (hold.kind === 'chisel' && (hold.next -= dt) <= 0) { hold.next += hand().tap; const a = aim(); face.tap(a.x, a.y, () => tapHit(a), a.R); } }
  if (shot && !shot.go && cool <= 0 && !face.busy) { const s = shot; s.go = true; cool = s.who.cool; sfx.heft(s.p); face.swing(...s.at, () => { const r = hit(s); if (shot === s) shot = null; return r; }, s.who.cool); }
  const p = hold && hold.kind === 'pick' ? R.powerAt(hand(), hold.secs) : 0; $('gfill').style.width = p * 100 + '%'; $('gauge').classList.toggle('low', p < R.PICK.least); if (quietT > 0 && (quietT -= dt) <= 0) say('');
}
/** 보이는 원: 커질 때는 힘 그대로, 치고 나면 스르르 줄어든다 */
let ring = 0; function eye(dt) { const a = aim(); ring = a.R > ring ? a.R : ring + (a.R - ring) * Math.min(1, dt * 11); return { ...a, R: ring, pan: S.pan }; }
function frame(now) { requestAnimationFrame(frame); const raw = Math.min(0.25, (now - last) / 1000), dt = Math.min(0.05, raw); last = now; step(dt); face.render(dt, { aim: eye(dt), tool: S.tool, down: S.down }); ambience(dt, { where: 'mine', x: 0, z: 0, yaw: 0, hour: 12, rain: 0, wind: 0, forest: 0, fire: { d: 1.5, x: -1, z: 1 }, hush: true }); autoRes(raw); }
try { setVolumes(JSON.parse(localStorage.getItem('uisikju-opt')) || {}); } catch { /* 설정이 없으면 처음 값 그대로 */ }
size(); show(Q.get('face') === 'quartz' ? 'quartz' : 'copper'); if (Q.get('hand') === 'master') { S.hand = 'master'; marks(); } preload(['fx', 'fx4']);
/** 규칙의 셈도 버리는 막장으로 미리 데운다 */
function warmUp() { for (const k of ['copper', 'quartz']) { const t = R.newFace(k, 3); for (let i = 0; i < 9; i++) { const x = 0.4 + i * 0.2, y = 0.45 + (i % 3) * 0.22; R.warm(t, x, y); R.strike(t, x, y, 0.85); } } face.warm(); }
face.ready.then(() => { warmUp(); ready = true; $('lodeWait').remove(); once('how', document.body.classList.contains('touch') ? '막대로 겨누고 눌렀다 놓는다. 오래 누를수록 세고 원이 커진다' : '눌렀다 놓는다. 오래 누를수록 세고 원이 커진다', 9); });
requestAnimationFrame((t) => { last = t; frame(t); });
window.__lode = { S, face, R, faces, get L() { return L; }, get ready() { return ready; }, aim, press, release, step, show, tool, look, get ratio() { return ratio; }, get shot() { return shot; } };
