// 의식주 — 진입점: 저장·설정·입력(키보드·마우스·터치·게임패드)·할 수 있는 일·이야기 진행·매 프레임
// 창은 panels.js, 채굴 조작은 digplay.js, 대화는 talk.js, 집 안 장면은 inside.js, 표시는 hud.js, 첫 화면·장·어둠은 shell.js. 규칙은 sim·npc·이야기(tale.mjs가 새 이야기 life.mjs와 옛 이야기 story.mjs를 가른다)
import { Vector3 } from 'three';
import * as S from './sim.mjs';
import * as ST from './tale.mjs';
import * as LF from './life.mjs';
import * as JB from './job.mjs';
import * as N from './npc.mjs';
import { ITEMS, ORES, STONES, SLED, HOUSE, HERBS, KILN, BEAT } from './data.mjs';
import * as WY from './woodyard.mjs';
import { ic, rich, esc, gl, guardClicks } from './ui.js';
import { createPad } from './pad.js';
import { createLabor } from './labor.js';
import { createForge } from './forge.js';
import { createGather } from './gather.js';
import { nearHerb } from './gather.mjs';
import { night } from './night.mjs';
import { createCook } from './cook.js';
import { cooking, tamed } from './cook.mjs';
import { createCloth } from './cloth.js';
import * as CL from './cloth.mjs';
import { trialState, TRY_TIP } from './trial.mjs';
import { createScene } from './scene.js';
import { createHud } from './hud.js';
import { createTalk } from './talk.js';
import { createShell } from './shell.js';
import { createPanels, cargoName } from './panels.js';
import { createDigplay } from './digplay.js';
import { createInside } from './inside.js';
import { credits } from './credits.js';
import { createVault, newRun } from './save.mjs';
import { sfx, unlock, preload, ambience, soundState, setVolumes } from './sound.js';

const TRY = /[?&]try\b/.test(location.search), OPT_KEY = TRY ? 'uisikju-opt-try' : 'uisikju-opt';
const $ = (id) => document.getElementById(id), wait = (ms) => new Promise((r) => setTimeout(r, ms)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const QUICK = TRY || /[?&]play\b/.test(location.search), HOLD = /[?&]hold\b/.test(location.search);   // 확인용: 맛보기(trial.mjs) · 첫 화면을 건너뛴다 · 해상도를 붙박는다

// ---- 저장 ----
const fresh = (seed) => Object.assign(ST.begin(S.createState(seed ?? ((Math.random() * 1e9) >>> 0))), { run: newRun() });
const store = { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => localStorage.removeItem(k) };
const vault = createVault(store, { read: (t) => ST.adopt(S.deserialize(t)), write: S.serialize, top: S.SAVE_V }), found = TRY ? { status: 'none' } : vault.load(); if (!TRY) vault.dropOld();
const SAVE_NOTE = { recovered: `마지막 저장이 망가져 ${found.state ? ST.dayText(found.state) : `${found.day}일째`}의 앞선 기록으로 되돌렸다`, broken: '저장이 망가져 읽지 못했다', newer: '더 새 버전에서 한 저장이다 · 새로 고치면 이어 할 수 있다' }[found.status] || '';
let state = TRY ? trialState() : found.state, saved = !!found.state, failed = false; if (!state) state = fresh();
let phase = 'load';   // load → title → play
function save() { if (phase !== 'play' || TRY) return; const ok = vault.save(inside.on ? inside.outside(state) : state); if (ok) saved = true; else if (!failed) toast('저장하지 못했다 · 브라우저의 저장 자리를 비워야 한다', 6000); failed = !ok; }
setInterval(save, 5000);
addEventListener('beforeunload', save);
addEventListener('visibilitychange', () => { if (document.hidden) save(); else newer(); });

// ---- 새 버전 ---- 켜 둔 채(휴대폰 탭) 다시 열었을 때 새로 올라온 것을 알아챈다: 첫 화면이면 바로 다시 읽고, 놀던 중이면 알려만 준다
const VER = +document.querySelector('meta[name=version]').content; let verAt = -1e9;
async function newer() {
  if (performance.now() - verAt < 3e5) return; verAt = performance.now();
  try {
    const t = await (await fetch(`index.html?${Date.now()}`, { cache: 'no-store' })).text(), v = +(t.match(/name="version" content="(\d+)"/) || [])[1]; if (!(v > VER)) return;
    if ((phase === 'load' || phase === 'title') && sessionStorage.getItem('uisikju-ver') !== String(v)) { sessionStorage.setItem('uisikju-ver', v); location.reload(); } else toast('새 버전이 나왔다 · 새로 고치면 바뀐다');
  } catch { /* 연결이 없으면 그냥 논다 */ }
}
newer();

const scene = createScene($('view'), { hero: N.heroModel(state) });
addEventListener('resize', () => scene.resize());
document.querySelectorAll('[data-g]').forEach((b) => (b.innerHTML = gl(b.dataset.g)));
document.querySelectorAll('[data-i]').forEach((b) => (b.innerHTML = ic(b.dataset.i)));
document.querySelectorAll('#tools button').forEach((b) => (b.innerHTML = rich(b.innerHTML)));

// ---- 설정 (이 기기에만) ----
const opt = Object.assign({ lift: 'mid', text: 'mid', gfx: 'auto', sens: 1, invert: 0, shake: 1, music: 0.7, amb: 0.8, sfx: 1, seen: {} }, (() => { try { return JSON.parse(localStorage.getItem(OPT_KEY)) || {}; } catch { return {}; } })());
const LIFT = { low: '3vh', mid: '13vh', high: '22vh' };
function applyOpt() {
  document.documentElement.style.setProperty('--lift', LIFT[opt.lift] || LIFT.mid);
  scene.rig.sens = opt.sens; scene.rig.invert = opt.invert ? -1 : 1; scene.rig.calm = !opt.shake; scene.quality(opt.gfx); setVolumes(opt);
}
function saveOpt() { try { localStorage.setItem(OPT_KEY, JSON.stringify(opt)); } catch { /* 무시 */ } applyOpt(); }
applyOpt();

// ---- 알림 ----
let toastTimer = 0;
function toast(text, ms = 1900) {
  const t = $('toast'); t.innerHTML = rich(esc(text)); t.hidden = false; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), ms);
}
const floats = [];
function floatText(text, x, z, color = '#fff', big = false, y = 1.2) {
  const el = document.createElement('div'); el.className = 'float' + (big ? ' big' : ''); el.innerHTML = rich(esc(text)); el.style.color = color; $('floats').append(el); floats.push({ el, x, y, z, up: y < 1 ? 0.10 : 0.9, life: 1.3 });
}
// 처음 하는 일만 한 번씩 알려 준다 (이 기기에서 본 것은 다시 안 나온다)
let tutT = 0, tutId = '', tutAt = null;   // tutAt: 알려 준 자리(채굴·대장일·걷기). 자리를 뜨면 지운다
function teach(id, text, secs = 7) { if (opt.seen[id]) return false; opt.seen[id] = 1; try { localStorage.setItem(OPT_KEY, JSON.stringify(opt)); } catch { /* 무시 */ } tutId = id; tutT = secs; tutAt = null; const el = $('tut'); el.innerHTML = rich(text); el.classList.remove('off'); return true; }
const featQ = [];
function feat(f) { const el = document.createElement('div'); el.className = 'feat'; el.innerHTML = `${ic('scroll')}<div><small>이룬 일</small><b>${f.name}</b><span>${f.desc}</span></div>`; $('feats').append(el); setTimeout(() => el.remove(), 5400); sfx.feat(); }
function onLevelUp(ups) { if (!ups) return; sfx.level(); scene.levelUp(state.player.x, state.player.z); setTimeout(() => toast(`숙련도 ${state.level} — 기력과 손끝이 나아졌다`, 2600), 300); }

// ---- 조작 상태 ----
let touchOn = false, padOn = false, target = null, walkTo = null, stuck = 0, cineOn = false, list = [], workUse = null;
const keys = new Set(), stick = { x: 0, y: 0, run: false }, pad = createPad(), touch = () => touchOn;
function cine(on) { cineOn = on; document.body.classList.toggle('cine', on); if (on) { keys.clear(); actionUp(); target = walkTo = null; } }

const hud = createHud({ $, scene, touch });
const shell = createShell({ $, scene });
const talk = createTalk({ get: () => state, scene, el: { talk: $('talk'), tkName: $('tkName'), tkText: $('tkText'), tkOpt: $('tkOpt'), tkGo: $('tkGo') }, sfx, opt, touch, onEnd: talkEnd });
talk.step = (dx, dz) => { const p = state.player; if (!S.blocked(state, p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; } };
const labor = createLabor({
  get: () => state, scene, sfx, toast, onLevelUp, save, floatText, teach, closed: () => !!state.life,
  buzz: (ms, k) => buzz(ms, k), el: Object.fromEntries(['work', 'wname', 'wsub', 'wfill'].map((k) => [k, $(k)])),
});
const forge = createForge({
  get: () => state, scene, sfx, toast, onLevelUp, save, floatText, onDrop: () => dropWork(),
  el: Object.fromEntries(['forge', 'fname', 'fpct', 'fprog', 'fmsg', 'fquit', 'fdrop', 'smPad', 'smMove', 'smFlip'].map((k) => [k, $(k)])),
});
const buzz = (ms, k = 0.4) => { if (padOn) pad.buzz(ms, k); else if (navigator.vibrate) try { navigator.vibrate(Math.round(ms)); } catch { /* 무시 */ } };
const gather = createGather({ get: () => state, scene, sfx, toast, teach, untip: () => { if (tutT > 0.01) tutT = 0.01; }, save, onLevelUp, floatText, touch, buzz, onEnd: () => hud.refresh(), el: Object.fromEntries(['ga', 'gaName', 'gaSub', 'gaMsg', 'gaQuit', 'gaPull'].map((k) => [k, $(k)])) });
const cook = createCook({ get: () => state, scene, sfx, toast, teach, untip: () => { if (tutT > 0.01) tutT = 0.01; }, save, floatText, touch, buzz, onEnd: () => hud.refresh(), el: Object.fromEntries(['ck', 'ckName', 'ckStep', 'ckMsg', 'ckQuit', 'ckDrop', 'ckPad', 'ckAdd', 'ckPull', 'ckAlt', 'ckAltIc', 'ckAltTx', 'ckDish'].map((k) => [k, $(k)])) });
const cloth = createCloth({ get: () => state, scene, sfx, toast, teach, untip: () => { if (tutT > 0.01) tutT = 0.01; }, save, floatText, touch, buzz, onEnd: () => hud.refresh(), el: Object.fromEntries(['ck', 'ckName', 'ckStep', 'ckMsg', 'ckQuit', 'ckDrop', 'ckPad', 'ckAdd', 'ckPull', 'ckAlt', 'ckAltIc', 'ckAltTx', 'ckDish'].map((k) => [k, $(k)])) });
const craft = () => (cloth.active() ? cloth : cook);      // 지금 손에 쥔 일: 요리 또는 길쌈
const dig = createDigplay({ get s() { return state; }, scene, sfx, toast, teach, save, onLevelUp, touch, sticky: () => touchOn || padOn, stick, $, hidden: () => !!panels.open, onStart: () => { target = walkTo = null; } });
const seen = new Map();   // 갱마다 지나온 칸 (약도)
const inside = createInside({ get: () => state, scene, shell, sfx, open, cine, save, settle, wait: (ms) => wait(QUICK ? ms * 0.4 : ms), stand, sleep: () => { cine(false); return sleep(); }, panel: () => panels.show('home') });
const panels = createPanels({
  get s() { return state; }, $, sfx, toast, save, opt, saveOpt, touch, padOn: () => padOn, onLevelUp, dropWork, eatRice, sleep, cook: (k) => cook.start(k), cloth: (k, arg) => cloth.start(k, arg), clothResume: () => cloth.resume(), dressUp: () => cloth.dressUp(), resetGame: newGame, toTitle, startQuarry: dig.quarry, lightKiln: () => lightKiln(), takeChar: () => takeChar(), goHome: (key) => inside.enter(key), restTill,
  toFloor: (f) => travel(() => S.enterMine(state, f), `갱 ${f}층`, sfx.descend), seen: () => seen.get(state.visits), inGame: () => phase === 'play', canFs: fsCan, isFs: fsOn, toggleFs: () => $('fsBtn').onclick(),
  onOpen: () => { keys.clear(); actionUp(); lockOut(); }, onClose: () => { hud.refresh(); if (relock) lockOn(); },
});

// ---- 마우스 시점: 화면을 누르면 마우스를 붙잡아 둘러본다. 근접 화면·창에서는 놓았다가 돌아오면 다시 붙잡는다
const canvas = $('view'); let relock = false, ownOut = false, lockAt = 0, lockTry = 0, asking = false, held = false;
const locked = () => document.pointerLockElement === canvas;
const busyView = () => !!(phase !== 'play' || panels.open || state.dig || state.gather || craft().active() || forge.active() || scene.smithShow || talk.on);
// 부탁은 한 번에 하나만: 답이 오기 전에 또 부탁하면 브라우저가 '풀렸다'는 소식부터 보내, 일을 시작하자마자 쉬어 가기 창이 덮었다
function lockOn() { if (touchOn || !canvas.requestPointerLock || busyView()) return false; if (asking || locked()) return true; const done = () => { asking = false; }; asking = true; lockTry = performance.now(); try { const p = canvas.requestPointerLock(); if (p && p.then) p.then(done, done); else setTimeout(done, 600); } catch { asking = false; return false; } relock = true; return true; }
function lockOut() { if (locked()) { ownOut = true; document.exitPointerLock(); } }
document.addEventListener('pointerlockchange', () => {
  const was = held; held = locked(); if (held) { lockAt = performance.now(); ownOut = false; return; }
  // 사람이 Esc로 풀었으면 쉬어 가기 창을 연다
  lockTry = performance.now(); if (was && !ownOut && !busyView() && !cineOn) { actionUp(); panels.show('pause'); } ownOut = false;
});
document.addEventListener('mousemove', (e) => { if (!locked() || performance.now() - lockAt < 90) return; padOn = false; scene.orbit(clamp(e.movementX, -120, 120), clamp(e.movementY, -120, 120), 0.0024); });

// ---- 키보드 ----
const PANEL_KEY = { tab: 'log', j: 'log', m: 'map', i: 'bag', k: 'skill' };
addEventListener('keydown', (e) => {
  unlock(); padOn = false; const k = e.key.toLowerCase();
  if (k === ' ' || k === 'tab' || k.startsWith('arrow')) e.preventDefault();
  if (!$('shell').hidden && !panels.open) { if (e.repeat) return; if (shell.title) { if (k === 'arrowup' || k === 'w') shell.move(-1); if (k === 'arrowdown' || k === 's') shell.move(1); if (k === 'enter' || k === ' ' || k === 'e') shell.enter(); } else if (['enter', ' ', 'e', 'escape'].includes(k)) shell.next(); return; }
  if (panels.open) { if (e.repeat) return; if (k === 'escape' || (panels.open === 'menu' && PANEL_KEY[k] === panels.tab)) panels.close(); else if (PANEL_KEY[k] && phase === 'play') panels.menu(PANEL_KEY[k]); else if (k === 'q') panels.flip(-1); else if (k === 'e') panels.flip(1); return; }
  if (phase !== 'play' || cineOn) return;
  if (talk.on) { if (e.repeat) return; if (k >= '1' && k <= '9') talk.choose(+k - 1); else if (k === 'arrowup' || k === 'w') talk.move(-1); else if (k === 'arrowdown' || k === 's') talk.move(1); else if (['enter', ' ', 'e'].includes(k)) talk.enter(); return; }
  if (scene.smithShow && !panels.open) { if (!e.repeat) scene.smithSkip(); return; }      // 만든 것을 들여다보는 중: 아무 키나 누르면 넘긴다
  if (k === 'escape') { if (gather.active()) gather.stop(); else if (craft().active()) craft().quit(); else if (forge.active()) forge.quit(); else if (state.dig) dig.stop(); else if (labor.busy) labor.cancel(); else panels.show('pause'); target = walkTo = null; return; }
  if (e.repeat) return;
  if (k === ' ') { actionDown(); return; }
  if (gather.active()) { keys.add(k); if (k === 'f') gather.pullDown(); if (k === 'e') actionDown(); return; }
  if (craft().active()) { keys.add(k); if (k === 'f') craft().alt(); if (k === 'e') craft().log(); if (k === 'q') craft().pull(); return; }
  if (forge.smithing()) { keys.add(k); if (k === 'f') forge.turn(); if (k === 'r' || k === 'e') forge.carry(); return; }
  if (state.dig && (k === '1' || k === '2')) { if (k === '1' || dig.gem) dig.setTool(k === '1' ? 'pick' : 'chisel'); return; }
  keys.add(k);
  if ('wasd'.includes(k)) target = walkTo = null;
  if (k === 'e' || k === 'enter') doUse(0); else if (k === 't') doUse(1); else if (k === 'f') eatRice(); else if (k === 'g') third(); else if (PANEL_KEY[k]) { if (!state.dig) panels.menu(PANEL_KEY[k]); } else if (k === '+' || k === '=') zoomBy(0.85); else if (k === '-') zoomBy(1.18);
});
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ' || (k === 'e' && gather.active())) actionUp(); if (k === 'f') gather.pullUp(); });
addEventListener('blur', () => { keys.clear(); actionUp(); });
const zoomBy = (k) => (state.dig ? scene.digZoom(k) : gather.active() ? gather.zoom(k) : craft().active() ? craft().zoom(k) : scene.zoom(k));   // 채굴 중이면 바위 면을, 아니면 시점을

// ---- 화면 끌기·짚기 (마우스·터치) ----
const ptrs = new Map(); let gesture = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  unlock(); if (e.pointerType === 'touch') showTouch(); if (cineOn || phase !== 'play') return;
  // 돌아다닐 때 마우스: 처음 누르면 시점을 붙잡고, 붙잡은 뒤 왼쪽 단추 = 일
  if (e.pointerType === 'mouse' && !busyView()) {
    if (locked()) { if (e.button === 0) { ptrs.set(e.pointerId, { lock: true, button: 0, dragged: true }); actionDown(); } return; }
    if (e.button === 0 && lockOn()) { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: 0, dragged: true }); return; }
  }
  canvas.setPointerCapture(e.pointerId);
  // 채굴 화면: 마우스·펜은 겨누고 누르기, 터치는 손가락으로 밀어 화면 옮기기(조준은 막대로)
  const open = panels.open, digging = !!state.dig && e.button === 0 && ptrs.size === 0 && !open && e.pointerType !== 'touch', digPan = !!state.dig && !open && e.pointerType === 'touch';
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, dig: digging, digPan });
  // 산나물: 짚은 자리를 바로 쥔다(호미는 그 자리를 겨누고 치켜든다). 오른쪽 단추 = 뽑기
  if (gather.active() && !open) { const p = ptrs.get(e.pointerId); p.gat = true; if (e.button === 2) { p.pull = true; gather.pullDown(); } else if (e.button === 0 && ptrs.size === 1) { padOn = false; gather.aimAt(e.clientX, e.clientY); p.press = true; actionDown(); } if (ptrs.size === 2) { gather.up(); const [a, b] = [...ptrs.values()]; gesture = { d: Math.hypot(a.x - b.x, a.y - b.y) }; } return; }
  // 솥 요리: 짚으면 지금 할 일 (도마·석쇠는 짚은 자리를 겨눈다). 오른쪽 단추 = 둘째 일
  if (craft().active() && !open) { const p = ptrs.get(e.pointerId); p.gat = true; if (e.button === 2) craft().alt(); else if (e.button === 0 && ptrs.size === 1) { padOn = false; craft().aimAt(e.clientX, e.clientY); p.press = true; actionDown(); } if (ptrs.size === 2) { craft().up(); const [a, b] = [...ptrs.values()]; gesture = { d: Math.hypot(a.x - b.x, a.y - b.y) }; } return; }
  if (scene.smithShow && !open) { scene.smithSkip(); ptrs.get(e.pointerId).smith = true; return; }
  // 벼리기 화면: 쇠를 바로 짚어 그 자리를 친다(모루)·끌어 옮긴다(화덕)
  const sa = forge.hammering() && !open && e.button === 0 && ptrs.size === 1 ? scene.smithAt(e.clientX, e.clientY) : null;
  if (sa) { const p = ptrs.get(e.pointerId); p.smith = true; if (e.pointerType === 'mouse' || sa.near) { if (state.work.stage === 'strike') { S.workAimAt(state, sa.x); actionDown(); } else if (e.pointerType === 'mouse') { p.press = true; actionDown(); } } return; }
  // 제련로·붓기·갈기: 화면 어디를 눌러도 지금 할 일 (마우스는 풀려 있어 나가기·버리기도 바로 누른다). 오른쪽 단추 = 물 축이기
  if (forge.smithing() && !forge.hammering() && !open && e.button === 2) { ptrs.get(e.pointerId).smith = true; forge.turn(); return; }
  if (forge.active() && !forge.hammering() && !open && e.button === 0 && ptrs.size === 1) { const p = ptrs.get(e.pointerId); p.smith = p.press = true; actionDown(); return; }
  if (digging) { dig.aimFrom(e); dig.press(); }
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gesture = { d: Math.hypot(a.x - b.x, a.y - b.y) }; }
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (state.dig && ptrs.size < 2 && (e.pointerType === 'mouse' || (p && p.dig))) { padOn = false; dig.aimFrom(e); }
  if (gather.active() && !panels.open && ptrs.size < 2) { if (e.pointerType === 'mouse' || p) { padOn = false; gather.aimAt(e.clientX, e.clientY); } if (p) { p.x = e.clientX; p.y = e.clientY; } return; }
  if (craft().active() && !panels.open && ptrs.size < 2) { if (e.pointerType === 'mouse' || p) { padOn = false; craft().aimAt(e.clientX, e.clientY); } if (p) { p.x = e.clientX; p.y = e.clientY; } return; }
  if (forge.smithing() && !panels.open) {
    const a = forge.hammering() ? scene.smithAt(e.clientX, e.clientY) : null;
    if (a && state.work.stage === 'strike' && (e.pointerType === 'mouse' || p)) S.workAimAt(state, a.x);
    else if (p && p.smith && state.work.stage === 'heat') S.workAimAt(state, state.work.hx - (e.clientX - p.x) / Math.max(200, innerWidth) * 1.3);
    if (p) { p.x = e.clientX; p.y = e.clientY; } return;
  }
  if (!p || p.lock || p.smith || locked()) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size >= 2 && gesture) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 10) zoomBy(gesture.d / d); gesture = { d }; for (const q of ptrs.values()) q.dragged = true; return; }
  if (p.dig) return;
  if (p.digPan) { if (state.dig) scene.digPan(dx, dy); return; }
  if (Math.hypot(p.x - p.sx, p.y - p.sy) > 8 || p.dragged) { p.dragged = true; if (!talk.on) scene.orbit(dx, dy); }
});
function endPointer(e) {
  const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); if (ptrs.size < 2) gesture = null; if (!p) return;
  if (p.lock) { actionUp(); return; }
  if (p.smith || p.gat) { if (p.press) actionUp(); if (p.pull) gather.pullUp(); return; }
  if (p.dig) { dig.release(); if (e.pointerType === 'pen') dig.dropAim(); return; }
  if (p.digPan || p.dragged || p.button !== 0 || busyView() || cineOn || e.type === 'pointercancel') return;
  // 짚기: 가까운 사람이면 말을 걸고, 광맥이면 다가가 캔다
  for (const q of scene.folk.list) { if (q.in || Math.hypot(q.x - state.player.x, q.z - state.player.z) > 2.6) continue; const a = scene.project(q.x, 0.75, q.z); if (a.front && Math.hypot(a.x - e.clientX, (a.y - e.clientY) * 0.55) < 56) { talkTo(q.id); return; } }
  const hit = scene.pick(e.clientX, e.clientY); if (hit && hit.id != null) { target = hit.id; walkTo = null; stuck = 0; dig.forget(); }
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(clamp(e.deltaY / 300, -1, 1) * 0.5)); }, { passive: false });
// 곡괭이가 바위에 박히는 순간: 소리와 손 떨림(진동)을 화면과 맞춘다
scene.digOnImpact((r) => {
  if (r.type === 'land') { sfx.boulder(); if (padOn) pad.buzz(160, 0.9); else if (navigator.vibrate) try { navigator.vibrate([90, 40, 30]); } catch { /* 무시 */ } return; }   // 떠낸 돌이 바닥에 떨어졌다
  if (r.type === 'trickle') { sfx.dribble(r.k); return; }      // 곧 떨어질 바위에서 잔돌이 흐른다
  if (r.type === 'fall') { sfx.slab(r.size); if (r.pop) sfx.pop(); if (padOn) pad.buzz(120, Math.min(1, 0.45 + r.size * 4)); else if (navigator.vibrate) try { navigator.vibrate([24, 30, Math.round(30 + r.size * 260)]); } catch { /* 무시 */ } return; }
  sfx.strike(r.power, r.quarry ? (STONES[r.node.stone] && !STONES[r.node.stone].soft ? 3 : 1) : ORES[r.node.type].tier, r.veinHit, r.loose, (r.run || 0) / BEAT.max);
  if (r.veinHit && r.cracked && r.loose > 0.35) setTimeout(() => sfx.rockCrack(r.loose), 40);
  if (padOn) pad.buzz(70, 0.4 + 0.5 * r.power); else if (navigator.vibrate) try { navigator.vibrate(Math.round(20 + 50 * r.power)); } catch { /* 무시 */ }
});

// ---- 터치 조작판 ----
function showTouch() { if (touchOn) return; touchOn = true; document.body.classList.add('touch'); hud.refresh(); setTimeout(hud.size, 60); }
if (matchMedia('(pointer: coarse)').matches) showTouch();
{
  const base = $('stick'), knob = $('knob'), R = 46; let id = null, cx = 0, cy = 0;
  const set = (x, y) => {
    let dx = x - cx, dy = y - cy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; stick.x = dx / R; stick.y = dy / R; stick.run = d > R * 1.55; base.classList.toggle('run', stick.run);   // 손가락을 막대 밖까지 밀면 달린다
  };
  const zone = $('stickZone');
  // 막대는 늘 제자리에 있다: 어디를 눌러도 눈에 보이는 막대의 가운데가 기준이다
  zone.addEventListener('pointerdown', (e) => {
    if (panels.open || cineOn) return; unlock(); e.preventDefault(); if (id !== null) return;
    id = e.pointerId; zone.setPointerCapture(id); const r = base.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; base.classList.add('on'); target = walkTo = null; set(e.clientX, e.clientY);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX, e.clientY); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; stick.run = false; knob.style.transform = ''; base.classList.remove('run', 'on'); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
  // 채굴 버튼: 누르는 동안 해당 연장을 쓴다 (곡괭이 = 떼면 내려침, 정 = 두드리기)
  for (const [bid, t] of [['padPick', 'pick'], ['padChisel', 'chisel']]) {
    const b = $(bid), up = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); dig.release(); };
    b.addEventListener('pointerdown', (e) => { unlock(); e.preventDefault(); b.setPointerCapture(e.pointerId); if (dig.hold) return; dig.setTool(t); b.classList.add('on'); dig.press(); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
  const act = $('act'), off = () => { act.classList.remove('on'); actionUp(); };
  act.addEventListener('pointerdown', (e) => { unlock(); e.preventDefault(); act.setPointerCapture(e.pointerId); act.classList.add('on'); actionDown(); });
  act.addEventListener('pointerup', off); act.addEventListener('pointercancel', off);
  $('zin').onclick = () => zoomBy(0.8); $('zout').onclick = () => zoomBy(1.25);
}

// ---- 일하기 (Space·왼쪽 단추·연장 버튼) ----
for (const k of ['fquit', 'fdrop', 'ckQuit', 'ckDrop', 'gaQuit', 'digStop']) $(k).addEventListener('click', () => { quiet = Math.min(quiet, 0.3); });      // 스스로 그만둔 때는 곧바로 다시 눌러 이어 할 수 있다
const QUIET = 2; let quiet = 0, showFree = false;      // 박자에 맞춰 누르다 일이 끝나면, 이어진 두 번쯤의 누름이 엉뚱한 창을 열거나 가마에 불을 붙이지 않게 잠깐(초) 받지 않는다
function actionDown() {
  if (phase !== 'play' || panels.open || talk.on || cineOn) return;
  if (scene.smithShow) { if (scene.smithSkip()) quiet = 0.6; return; }
  if (state.dig) { quiet = QUIET; dig.press(); return; }
  if (cloth.fitEnd()) return; if (gather.down() || craft().down() || forge.down() || labor.down()) { quiet = QUIET; return; }
  if (quiet > 0) return;
  const n = target != null && state.nodes.find((q) => q.id === target && S.inReach(state, q));
  if (n || S.targetNode(state) || state.where === 'mine') { if (n || S.targetNode(state) || !list.length) dig.start(n ? n.id : null); else if (touchOn) doUse(0); return; }
  if (touchOn) doUse(0);
}
function actionUp() { gather.up(); cook.up(); cloth.up(); forge.up(); labor.up(); if (state.dig) dig.release(); }

// ---- 할 수 있는 일 (E 첫째 · T 둘째): 사람·장소·토막·썰매 ----
const VERB = { furnace: ['fire', '쇠 녹이기'], hearth: ['anvil', '벼리기·붓기'], anvil: ['anvil', '벼리기·붓기'], lap: ['lap', '보석 갈기'], kiln: ['kiln', '숯가마 보기'], plot: ['house', '집터 보기'], bed: ['granite', '돌 뜨기'], mason: ['granite', '돌·나무 팔기'], mine: ['lamp', '갱으로 내려가기'], home: ['moon', '옛집에 들어가기'], shop: ['coin', '사고팔기'], smith: ['anvil', '연장 보기'], board: ['scroll', '의뢰 보기'], cook: ['pot', '솥에 요리하기'], patch: ['sickle', '쐐기풀 베기'], bench: ['tae', '옷감 일 보기'], loom: ['loom', '베틀 보기'], rack: ['tae', '속껍질 널기'], vat: ['indigo', '염색통 보기'], up: ['lamp', '마을로 올라가기'], down: ['lamp', '더 깊이 내려가기'], chest: ['chest', '궤짝 열기'], relic: ['lamp', '들여다보기'] };
VERB.buck = VERB.block = ['log', '장작터 보기'];
const workHere = (st) => !!(st && state.work && (state.work.kind === 'smelt' ? st.type === 'furnace' : state.work.kind === 'grind' ? st.type === 'lap' : ['hearth', 'anvil'].includes(st.type)));
const sledNear = (s) => !!(s.sled && s.where === 'village' && (s.sled.held || Math.hypot(s.sled.x - s.player.x, s.sled.z - s.player.z) <= SLED.grab));
function uses(s) {
  workUse = null; if (phase !== 'play' || panels.open || s.dig || talk.on || cineOn || forge.active() || scene.smithShow || gather.active() || craft().active() || cloth.fitting()) return [];
  if (labor.busy) { const j = labor.now; workUse = { icon: null, html: rich(labor.icon(j)), t: labor.label(j) }; return []; }      // 몸일을 하는 동안에는 그 일만
  const out = [], who = N.nearFolk(s), st = S.nearStation(s, s.player.face), lg = S.nearLog(s), wt = labor.target(), nd = s.where === 'mine' ? S.targetNode(s) : null;
  if (s.story && ST.lampReady(s)) out.push({ k: 'lamp', icon: 'lamp', t: '귀환등 켜기', run: () => open({ who: ST.lampHour(s) ? 'dodam' : null, key: ST.lampHour(s) ? 'end1' : 'lamp0' }) });
  const T = who && scene.folk.head(who.id) && { k: `talk:${who.id}`, icon: null, t: `${N.FOLK[who.id].name}`, sub: '말 걸기', run: () => talkTo(who.id) };
  let P = null; if (st && !s.life) {
    const [icon, t] = VERB[st.type]; let name = st.type === 'cook' && !tamed(state) ? '녹슨 솥 보기' : t, sub = '';
    if (st.type === 'plot' && s.house && s.house.done) name = '내 집에 들어가기'; else if (st.type === 'home' && s.house && s.house.done) name = '옛집 보기'; if (workHere(st) || (st.type === 'cook' && cooking(s))) name = '하던 일 이어 하기';
    const shut = !S.isOpen(s, st.type); if (shut) sub = '6시에 연다'; if (st.type === 'relic' && s.story.flags.lamp) P = null; else P = { k: st.type + (st.key || '') + shut + name, icon: st.type === 'bed' ? st.key : icon, t: name, sub, off: shut, run: () => (shut ? toast('문이 닫혔다. 아침 6시에 연다') : useStation(st)) };
  }
  const Y = !st ? null : s.life ? lifeUses(s, st) : yardUses(s, st) || woodUses(s, st, !!wt); if (Y) P = Y.shift() || null;
  // 이야기가 그 사람을 부르면 말이 먼저, 가게 앞이면 가게가 먼저
  const first = T && P && (ST.callerOf(s) === who.id || (ST.keeperOf(s, st.type) !== who.id && who.d < 0.9)); if (T && P) out.push(...(first ? [T, P] : [P, T])); else if (T || P) out.push(T || P); if (Y) out.push(...Y);
  const hb = !wt && nearHerb(s); if (hb) { const h = HERBS[hb.k]; out.push({ k: `herb${hb.id}`, icon: hb.k, t: `${h.name} ${h.verb}`, run: () => { target = walkTo = null; gather.start(hb.id); } }); }
  if (lg) out.push({ k: `log${lg.id}`, icon: 'log', t: '토막 싣기', run: loadNearLog }); if (sledNear(s) && !(lg && out.length > 1)) out.push({ k: `sled${s.sled.held}`, icon: 'sled', t: s.sled.held ? '썰매 놓기' : '썰매 끌기', key: 'G', run: sledToggle });
  if (wt) workUse = { icon: null, html: rich(labor.icon(wt)), t: labor.label(wt) }; else if (nd) { workUse = { icon: `pick${s.pick}`, t: '캐기', sub: `${ITEMS[ORES[nd.type].item].name} 광맥` }; if (!out.length) out.push({ k: `n${nd.id}`, icon: null, t: workUse.sub, sub: '캐기', hide: true, run: () => dig.start(nd.id) }); }
  return out.slice(0, 3);
}
/** 누나의 집 이야기에서 곁에 선 곳에 할 일. 아직 맡지 않은 일터에는 아무것도 뜨지 않는다 */
const SHUT = { none: '일하는 사람만 들어간다. 반장에게 묻자', off: '오늘 일은 마쳤다', twice: '오늘은 두 번 다 들어갔다', late: '오늘은 늦었다. 내일 아침에 오자' };
function lifeUses(s, st) {
  const u = (k, icon, t, run, sub = '') => ({ k: `l${k}${t}${sub}`, icon, t, sub, run: () => { target = walkTo = null; run(); } }), see = (type, icon, t) => { const shut = !S.isOpen(s, type); return u(type, icon, t, () => { if (shut) { toast('문이 닫혔다. 아침 6시에 연다'); return; } sfx.ok(); scene.interact(type === 'home' ? 'open' : undefined); panels.show(type); }, shut ? '6시에 연다' : ''); };
  if (st.type === 'up') { const w = JB.loadKg(s), out = u('out', 'lamp', '밖으로 나가기', climbOut); return w ? [u('send', `bag${s.bag}`, '광석 올려 보내기', sendLoad, `${w}kg`), out] : [out]; }
  if (st.type === 'mine') { const q = JB.nextShift(s); return [u('in', 'lamp', q.ok ? `${q.name} 일 들어가기` : '광산 입구', goPit)]; }
  if (st.type === 'home') { if (!LF.seenScene(s, 'TEMP.ARRIVE')) return []; const key = LF.homeScene(s); return key ? [u('go', 'meal', LF.homeVerb(s, key), () => inside.enter(key)), see('home', 'house', '살림 보기')] : [see('home', 'house', '누나의 집')]; }
  return { shop: [see('shop', 'coin', '사고팔기')], smith: [see('smith', 'anvil', '연장 보기')], board: [see('board', 'scroll', '알림판 보기')] }[st.type] || [];
}
/** 갱으로 들어간다 · 캔 것을 두레박에 올려 보낸다 · 밖으로 나온다 */
const sentText = (r) => `광석 ${r.kg}kg을 달았다 · 검수한 ${Object.entries(r.got).map(([k, n]) => `${ITEMS[k].name} ${S.kg1(n)}kg`).join(', ')} · 받을 품삯 ${JB.dueOf(state)}실버`;
function goPit() { const q = JB.nextShift(state); if (!q.ok) { sfx.no(); toast(SHUT[q.why] || '지금은 들어갈 수 없다', 2400); return; } travel(() => LF.enterPit(state), `첫 갱 · ${q.name}`, sfx.descend); }
function sendLoad() { const r = JB.sendUp(state); if (!r) return; scene.interact(); sfx.pour(); toast(sentText(r), 3600); hud.refresh(); save(); }
async function climbOut() { let r = null; await travel(() => { r = JB.comeUp(state).sent; }, '광산 앞', sfx.climb); if (r) toast(sentText(r), 3800); }
/** 저녁까지 쉰다. 문을 보고 선다: 바로 저녁을 먹으러 들어갈 수 있게 */
async function restTill() { if (cineOn) return; cine(true); panels.close(); await shell.fade(true, 700); LF.restTill(state); const D = LF.DOOR; stand(D.x, D.z, Math.PI); shell.say('저녁 무렵'); save(); hud.refresh(); await settle(QUICK ? 60 : 1100); await shell.fade(false, 800); cine(false); }
/** 길쌈 마당에서 바로 하는 일: 널기·물 축이기·걷기, 걸어 둔 베 짜기, 하던 일 */
function yardUses(s, st) {
  const c = s.cloth, C = CL.working(s), u = (k, icon, t, run, sub = '') => ({ k: `y${k}${sub}`, icon, t, sub, run: () => { target = walkTo = null; run(); } }), done = (r, snd, msg) => { if (!r.ok) return; scene.interact(); snd(); toast(msg, 2400); save(); };
  if (!c || !['patch', 'bench', 'loom', 'rack', 'vat'].includes(st.type)) return null; if (C && C.away && { strip: 'bench', split: 'bench', sew: 'bench' }[C.k] === st.type) return [u('go', VERB[st.type][0], '하던 일 이어 하기', () => cloth.resume()), u('see', VERB[st.type][0], VERB[st.type][1], () => useStation(st))];
  if (st.type === 'patch') { const n = CL.standing(s); return [u('reap', 'sickle', '쐐기풀 베기', () => cloth.start('reap'), n ? `${n}대` : '아직 어리다')]; }
  if (st.type === 'loom' && CL.canDo(s, 'weave').ok) return [u('weave', 'loom', c.loom.rows.length ? '이어 짜기' : '천 짜기', () => cloth.start('weave'), `${c.loom.rows.length}/${c.loom.N}`), u('see', 'loom', '베틀 보기', () => useStation(st))];
  if (st.type !== 'rack') return null; const out = [], raw = c.tae.filter((t) => !t.hang && t.w < 0.97).length, hg = CL.hung(s).length;
  if (raw) out.push(u('hang', 'tae', '속껍질 널기', () => done(CL.hangTae(s), sfx.cloth, '물에 적셔 널었다 · 맑은 날 하룻밤마다 희어진다'), `${raw}묶음`)); if (CL.canWet(s)) out.push(u('wet', 'tae', '물 축이기', () => done(CL.wetTae(s), sfx.drip, '물을 축였다. 젖은 채 볕을 받아야 희어진다'))); if (hg) out.push(u('take', 'tae', '속껍질 걷기', () => done(CL.takeTae(s), sfx.cloth, `속껍질 ${hg}묶음을 걷었다`), `${hg}묶음`));
  return out.length ? out : [u('none', 'tae', '빈 건조대', () => toast('널 속껍질이 없다. 작업대에서 쐐기풀 줄기를 훑자'))];
}
/** 장작터와 가마: 썰매 짐 부리기·장작 싣기·불 지피기·숯 꺼내기 */
function woodUses(s, st, busy) {
  if (!['buck', 'block', 'kiln'].includes(st.type)) return null; const sl = s.sled, k = s.kiln, fire = WY.fireKg(s.wood.fire), out = [], u = (id, icon, t, run, sub = '') => ({ k: `w${id}${sub}`, icon, t, sub, run: () => { target = walkTo = null; labor.cancel(); run(); } });
  if (st.type === 'kiln') { if (S.kilnReady(s)) out.push(u('char', 'charcoal', '숯 꺼내기', takeChar, `${S.kilnYield(s)}kg`)); else if (k && k.lit == null && k.kg >= KILN.min) out.push(u('light', 'fire', '불 지피기', lightKiln, `장작 ${Math.round(k.kg)}kg`)); }
  if (sl && ['logs', 'fire'].includes(sl.kind) && WY.sledHere(s)) out.push(u('drop', 'log', sl.kind === 'logs' ? '토막 부리기' : '장작 부리기', unloadSled, `${sl.w}kg`)); if (fire >= 1 && (!sl || (sl.kind === 'fire' && WY.sledHere(s)))) out.push(u('load', 'sled', '장작 싣기', loadFire, `${fire}kg`));
  if (st.type === 'kiln') out.push(u('see', 'kiln', '숯가마 보기', () => useStation(st))); else if (!out.length && !busy) out.push(u('none', 'log', '빈 장작터', () => toast('숲에서 켠 토막을 썰매로 끌고 와 부린다', 2600))); return out;
}
function takeChar() { const r = S.takeCharcoal(state); if (!r.ok) return; scene.interact(); sfx.pour(); toast(`숯 ${r.kg}kg을 자루에 담았다`); save(); }
function lightKiln() { const r = S.lightKiln(state); if (!r.ok) { if (r.why === 'few') toast(`장작을 ${KILN.min}kg은 채워야 불이 붙는다`, 2400); return; } scene.interact(); sfx.kindle(); toast('불을 지폈다. 하룻밤 자고 오면 숯이 된다', 3000); save(); }
function unloadSled() { const r = WY.unload(state); if (!r.ok) { sfx.no(); toast({ far: '썰매를 장작터까지 끌고 오자', full: '더미가 다 찼다. 있는 것부터 켜고 쪼개자' }[r.why] || '부릴 것이 없다', 2400); return; } scene.interact(); sfx.dropLog(r.kind === 'logs' ? 120 : 40); toast(r.kind === 'logs' ? `토막 ${r.n}개를 부렸다 · 톱질대에서 짧게 켠다` : '장작을 더미에 부렸다', 2400); save(); }
function loadFire() { const r = WY.loadFire(state); if (!r.ok) { sfx.no(); toast({ heavy: `썰매가 너무 무거워진다 (혼자 ${S.haulCap(state)}kg까지)`, other: '썰매에 다른 짐이 있다', far: '썰매가 멀다' }[r.why] || '실을 장작이 없다', 2400); return; } scene.interact(); sfx.stack(); toast(`장작 ${r.kg}kg을 실었다 · ${r.sled.value}실버어치`, 2400); save(); }
function doUse(i) { const u = list[i]; if (u) { unlock(); u.run(); } }
/** G: 셋째 일이 있으면 그것, 없으면 썰매 */
const third = () => (list[2] && !list[2].key ? doUse(2) : sledToggle());
let usesKey = '';
function drawUses() {
  const ga = gather.active() && !panels.open, ck = craft().active() && !panels.open, fg = ga || ck || (forge.active() && !panels.open), w = ck ? { t: craft().verb(), html: craft().icon(), sub: craft().hold() ? '꾹' : '' } : ga ? { t: gather.there() ? gather.verb() : '', html: gather.icon(), sub: '꾹' } : fg ? { t: forge.verb(), html: forge.icon(), sub: forge.hold() ? '꾹' : '' } : workUse, K = padOn ? ['A', 'Y', ''] : ['E', 'T', 'G'];
  const key = JSON.stringify([fg, w && [w.t, w.sub, w.icon], list.map((u) => [u.k, u.sub, u.hide]), touchOn, padOn]); if (key === usesKey) return; usesKey = key;
  const box = $('uses'); box.classList.toggle('fg', fg);
  box.innerHTML = (w && w.t ? `<button class="work" data-w>${touchOn ? '' : `<kbd>${padOn ? 'X' : 'Space'}</kbd>`}${w.icon ? ic(w.icon) : w.html || ''}${w.t}${w.sub ? `<small>${w.sub}</small>` : ''}</button>` : '') +
    list.map((u, i) => (u.hide ? '' : `<button data-u="${i}" class="${i ? 'sub' : ''}${!i && !w ? ' main' : ''}">${touchOn ? '' : `<kbd>${u.key && i ? u.key : K[i] || ''}</kbd>`}${u.icon ? ic(u.icon) : ''}${u.t}${u.sub ? `<small>${u.sub}</small>` : ''}</button>`)).join('');
  const act = w || (list[0] && { icon: list[0].icon, html: list[0].sub === '말 걸기' ? gl('talk') : '', t: list[0].sub === '말 걸기' ? `${list[0].t}와 말하기`.replace(/^(.*)와/, (_, n) => n + ((n.charCodeAt(n.length - 1) - 0xAC00) % 28 ? '과' : '와')) : /이어 하기$/.test(list[0].t) ? '이어 하기' : list[0].t.split(' ').pop() });
  $('actIc').innerHTML = act ? (act.icon ? ic(act.icon) : act.html || '') : ic(`pick${state.pick}`); $('actTx').textContent = act ? act.t : ''; $('act').classList.toggle('idle', !act); $('act').style.visibility = ((ck || (ga && gather.there())) && !w.t) || (!act && !ST.hasPick(state)) ? 'hidden' : '';      // 아직 곡괭이가 없으면 빈 단추를 띄우지 않는다
  $('padPickIc').innerHTML = ic(`pick${state.pick}`);
}
$('uses').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); unlock(); if (b.dataset.u != null) doUse(+b.dataset.u); else { b.setPointerCapture(e.pointerId); actionDown(); } });
for (const t of ['pointerup', 'pointercancel']) $('uses').addEventListener(t, actionUp);

function useStation(st) {
  dig.stop(); target = walkTo = null; const s = state;
  if (st.type === 'up') { travel(() => S.goVillage(s), '루멘데일', sfx.climb); return; }
  if (st.type === 'down') { travel(() => S.descend(s), `갱 ${s.floor + 1}층`, sfx.descend); return; }
  if (st.type === 'relic') { open({ who: null, key: 'relic' }); relicShot(s, st); return; }
  if (st.type === 'chest') {
    const r = S.openChest(s, st); if (!r.ok) return; scene.interact('open'); sfx.door(); sfx.coin(); const got = ST.chestFind(s);
    floatText(`+${r.money}실버`, st.x, st.z, '#ffe08a', true); toast(`궤짝: ${r.money}실버${Object.keys(r.items).length ? ` · ${Object.entries(r.items).map(([k, n]) => `${ITEMS[k].name} ${n}`).join(', ')}` : ''}${got ? ` · ${got}` : ''}`, 3000); onLevelUp(r.levelUp); save(); return;
  }
  sfx.ok(); scene.interact(st.type === 'home' || st.type === 'plot' ? 'open' : undefined);
  if (workHere(st)) { S.resumeWork(s); return; } if (st.type === 'cook' && cooking(s)) { cook.resume(); return; }
  if (st.type === 'patch') { cloth.start('reap'); return; }
  if (['furnace', 'hearth', 'anvil', 'lap'].includes(st.type)) panels.show('forge', { ftab: { furnace: 'smelt', lap: 'grind' }[st.type] || 'forge' }); else panels.show(st.type, { bed: st.key });
}
function dropWork() { const r = S.abandonWork(state); if (!r.ok) return; sfx.thud(); toast(r.back ? '넣은 것을 도로 꺼냈다' : { forge: '버렸다. 금속은 도로 덩이로 두었다', cast: '버렸다. 쇳물은 도로 덩이로 굳혔다', grind: '버렸다. 갈던 돌은 못 쓰게 됐다' }[r.kind] || '버렸다. 녹이던 광석은 쇠똥이 됐다', 2600); save(); }
function loadNearLog() {
  const L = S.nearLog(state); if (!L) return; const r = S.loadLog(state, L.id);
  const msg = { stone: `썰매에 ${state.sled && state.sled.kind === 'fire' ? '장작이' : '돌이'} 실려 있다. 먼저 팔거나 부리자`, sledfar: '썰매가 멀다. 썰매를 끌고 토막 곁으로 오자', heavy: `썰매가 너무 무거워진다 (혼자 ${S.haulCap(state)}kg까지)`, far: '조금 더 다가서자' };
  if (!r.ok) { sfx.no(); toast(msg[r.why] || '실을 수 없다', 2400); return; } scene.interact(); sfx.thud(); toast(`토막을 실었다 · 썰매 ${r.sled.logs.length}토막 ${r.sled.w}kg`, 1800); save();
}
function sledToggle() { const r = S.grabSled(state); if (r.ok) { if (r.held) teach('sled', '썰매는 무거울수록 느리고 기력이 든다 · 놓고 쉬었다 와도 된다', 6); } else if (r.why === 'far') toast('썰매가 멀다. 가까이 가서 잡자'); else if (r.why === 'heavy') toast('너무 무겁다'); }
function eatRice() { const r = S.eatRice(state); if (r.ok) { sfx.eat(); scene.interact('eat'); toast('여행빵을 먹었다'); save(); } else toast(r.why === 'full' ? '배가 부르다' : state.life ? '여행빵이 없다. 상점에서 판다' : '여행빵이 없다. 헤이젤이나 핀에게 산다'); }

// 갱·마을 사이를 오간다: 잠깐 어두워졌다가 밝아진다
async function travel(fn, name, snd) { if (cineOn) return; cine(true); panels.close(); snd && snd(); await shell.fade(true, 320); fn(); save(); hud.refresh(); shell.say(name); await settle(QUICK ? 60 : 620); await shell.fade(false, 620); cine(false); if (state.where === 'mine') teach('mine', touchOn ? '벽에서 빛깔이 다른 자리가 광맥이다 · 다가가 곡괭이 버튼' : '벽에서 빛깔이 다른 자리가 광맥이다 · 다가가 누른다', 8); }

// 자고 일어나기
async function sleep(note = '') {
  if (cineOn) return; cine(true); panels.close(); sfx.sleep(); await shell.fade(true, 1000); const s = state, r = night(s), own = s.house && s.house.done;
  Object.assign(s.player, s.life ? LF.DOOR : own ? { x: HOUSE.x + 0.2, z: 17.1, face: -1.2 } : { x: 5.6, z: 10.0, face: 1.1 }); scene.rig.snap(s.player.x, s.player.z, s.player.face + Math.PI); scene.hero.face(s.player.face);
  const sub = s.life ? LF.morning(s, r) : [note, r.asked ? '게시판에 새 부탁이 붙었다' : '', r.paid ? `살림값 ${r.paid}실버` : '', r.hungry ? '배가 고파 잠을 설쳤다' : '', r.unpaid ? `못 낸 ${r.unpaid}실버는 밀린 살림값` : '', r.repaid ? `밀린 ${r.repaid}실버를 갚았다` : ''].filter(Boolean).join(' · ');
  shell.say(`${ST.dayText(s)} 아침`, sub); save(); hud.refresh(); await wait(QUICK ? 200 : s.life ? 3000 : 2100); await shell.fade(false, 1500); cine(false);
}

// ---- 소리: 발밑 땅·불·비·바람이 그대로 들린다 ----
let hush = false;
scene.hero.onStep = (sp) => { const s = state; if (phase === 'title') return; sfx.step(s.where === 'mine' ? 'stone' : scene.groundAt(s.player.x, s.player.z), 0.34 + 0.2 * Math.min(1.6, sp)); };
scene.folk.onStep = (x, z, sp) => sfx.step(scene.groundAt(x, z), 0.34 + 0.1 * sp, { x, z });
scene.onWork((kind, x, z) => sfx.work(kind, { x, z }));
function hearing(s, dt) {
  const mine = s.where === 'mine', w = mine ? null : S.weatherOf(s.seed, s.day, s.clock), ti = phase === 'title' || phase === 'roll', p = s.player, near = !!s.dig || forge.smithing();
  ambience(dt, { where: ti ? 'title' : s.where, x: p.x, z: p.z, yaw: scene.yaw, hour: s.clock, rain: w ? w.rain : 0, wind: w ? 0.15 + 0.6 * w.cover : 0, forest: Math.min(1, Math.max(0, (p.z - 18) / 8)), near, talk: talk.on, hush, feast: !!(s.story && s.story.place && s.story.place.maro === 'p1'), blaze: forge.active() ? forge.blaze() : 0, fire: forge.active() ? { d: s.work.kind === 'grind' ? 2.2 : 0.5, x: p.x, z: p.z - 0.3 } : ti || (near && !mine) ? null : scene.nearFire(p.x, p.z) });
}

// ---- 이야기 ----
const wx = () => S.weatherOf(state.seed, state.day, state.clock);
function open(q) { dig.stop(); labor.cancel(); target = walkTo = null; keys.clear(); lockOut(); if (state.sled && state.sled.held) state.sled.held = false; talk.open({ ...q, node: q.node || ST.nodeOf(q.key, state) }); }
function talkTo(id) { if (!scene.folk.head(id)) return; const q = ST.startTalk(state, id, wx()); if (q) open(q); }
let after = [];   // 말이 끝난 뒤 할 일
function talkEnd(ev, notes, more) {
  if (ev === null) { const L = after, was = inside.on; after = []; for (const f of L) f(); if (was) inside.leave(); hud.refresh(); save(); if (relock && !panels.open && !cineOn) lockOn(); return; }
  for (const t of notes) { toast(t, 2400); if (/닢|kg/.test(t)) sfx.coin(); }
  for (const e of ev) {
    if (e.type === 'panel') after.push(() => { if (S.isOpen(state, e.panel)) panels.show(e.panel); else toast('문이 닫혔다. 아침 6시에 연다'); });
    else if (e.type === 'keep') save();      // 답을 골랐다: 여기서 꺼도 그 답부터 잇는다
    else if (e.type === 'supper') after.push(() => inside.enter(LF.homeScene(state)));
    else if (e.type === 'scene') { if (inside.on) inside.ended(e.id, e.pick); }
    else if (e.type === 'ate') sfx.eat();
    else if (e.type === 'paid') { if (e.pay) sfx.coin(); }
    else if (e.type === 'down') after.push(goPit);
    else if (e.type === 'side') { if (e.n === 1) { sfx.ok(); toast(`새 부탁: ${ST.SIDES[e.key].name}`, 2600); } else if (e.n === 3) { sfx.gem(); toast(`들어준 부탁: ${ST.SIDES[e.key].name}`, 2600); } }
    else if (e.type === 'party') { talk.close(); party(); }
    else if (e.type === 'gather') { talk.close(); ending(); }
    else if (e.type === 'scatter') after.push(() => sleep('밤이 깊도록 이야기가 이어졌다'));
    else if (e.type === 'credits') after.push(roll);
    else story(e);
  }
}
let chapterQ = 0;
function story(e) { if (e.type === 'chapter') chapterQ = e.ch; else if (e.type === 'feat') featQ.push(e.feat); else if (e.type === 'step') { sfx.quest(); save(); } }
function stand(x, z, face, yaw = face + Math.PI) { Object.assign(state.player, { x, z, face }); scene.hero.face(face); scene.rig.snap(x, z, yaw); }
// 길을 따라 나는 카메라: ride(길)로 태우고, 끝까지 가면 landed(그 장면)가 풀린다 (느린 기기에서도 길 중간에 끊기지 않게 화면 시간으로 잰다)
const ride = (path, o) => (scene.rig.shot = { pos: {}, look: {}, path: path.map(([t, p, l, f]) => [t, p, l, f || scene.rig.fovT]), k: 99, cut: true, t: 0, ...o });
const landed = async (q) => { for (let i = 0; i < 400 && q.t < q.path[q.path.length - 1][0]; i++) await wait(50); };
const FEAST = [[0, [22.0, 1.62, 17.85], [19.0, 0.72, 17.0], 53], [7, [21.6, 1.5, 17.75], [18.9, 0.75, 17.0], 50]];                                     // 잔칫상 머리에서 상을 따라
const FACES = [[0, [11.9, 1.3, 3.9], [10.0, 0.82, 5.6], 44], [3.2, [12.15, 1.3, 3.9], [11.9, 0.82, 6.6], 44], [6.6, [12.45, 1.3, 3.9], [13.9, 0.82, 5.9], 44]];      // 등불빛에 비친 얼굴들
// 집들이
async function party() { cine(true); await shell.fade(true, 900); stand(19.75, 18.2, Math.PI); shell.say('그날 저녁'); ride(FEAST); await wait(1300); scene.rig.shot.t = 0; await shell.fade(false, 1300); await wait(3200); cine(false); open({ who: 'haemi', key: 'party1' }); }
// 무사등을 켠다: 모두 광산 앞에 모인다
async function ending() {
  cine(true); const s = state; s.story.flags.lit = 0; await shell.fade(true, 1100); s.clock = Math.max(s.clock, 19.1); stand(12.35, 5.75, 2.75); await wait(700);
  scene.rig.shot = { pos: { x: 11.7, y: 1.25, z: 7.9 }, look: { x: 12.75, y: 1.35, z: 4.3 }, fov: 44, k: 99, cut: true }; hush = true; await shell.fade(false, 1600); await wait(1500);
  s.story.flags.lit = 1; sfx.kindle(); scene.rig.shot = { pos: { x: 12.1, y: 1.3, z: 5.9 }, look: { x: 12.8, y: 1.62, z: 4.3 }, fov: 36, k: 99, cut: true }; await wait(3600); await landed(ride(FACES)); cine(false); open({ who: 'beom', key: 'end2' });
}
const LEAVE = [[0, [12.2, 4.4, 20.4], [12, 2.7, 4], 50], [64, [12.6, 6.8, 27.4], [11.7, 3.7, 4], 52]];      // 맺음말: 마을에서 천천히 물러난다
async function roll() {
  cine(true); hush = true; sfx.finale(); await shell.fade(true, 1800); state.clock = 20.4; ride(LEAVE); const end = shell.credits(credits(ST.subtitle(state), !state.life), 62); shell.fade(false, 2400); await end;
  await shell.fade(true, 900); hush = false; scene.rig.shot = null; const r = night(state); stand(12.2, 7.4, Math.PI); state.story.place = {}; shell.say(`${r.day}일째 아침`); await wait(1700); await shell.fade(false, 1600); cine(false); save();
}

// ---- 첫 화면·새로 시작 ----
let demo = null, demoT = 0;
/** 첫 화면 뒤에 보일 마을: 지금 놀이를 베껴 저녁으로 돌린다 */
function showcase() {
  const d = S.deserialize(S.serialize(state)); if (d.where !== 'village') { S.goVillage(d); d.visits++; } Object.assign(d, { clock: 17.3, day: 1, dig: null, work: null, sled: null });
  if (d.story) d.story.flags = { ...d.story.flags, lamps: 1 }; return d;
}
// 새 곳을 다 짓고 한 번 그릴 때까지 (어둠 뒤에서 기다린다)
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
async function settle(least = 0) { const t0 = performance.now(); await nextFrame(); await nextFrame(); while (!scene.settled && performance.now() - t0 < 15000) await wait(30); const left = least - (performance.now() - t0); if (left > 0) await wait(left); }
function toTitle() {
  inside.drop(); save(); lockOut(); relock = false; $('dim').style.opacity = 0; demo = showcase(); demoT = 0; phase = 'title'; cine(false); hush = false;
  const st = saved ? state : null, items = []; if (found.status === 'newer' && !noted) items.push({ name: '새로 고치기', sub: '저장은 그대로 있다', run: () => location.reload() });
  if (st) items.push({ name: '이어 하기', sub: ST.saveText(st), run: () => begin(false) });
  items.push({ name: st ? '새로 시작하기' : '시작하기', sub: '', run: () => { if ((st || (found.status === 'newer' && !noted)) && !sure) { sure = 1; const b = $('shell').querySelectorAll('nav button')[1]; b.innerHTML = '<b>정말 새로 시작할까</b><small>있던 저장은 지워진다. 한 번 더</small>'; setTimeout(() => { sure = 0; }, 4000); return; } sure = 0; begin(true); } }, { name: '설정', run: () => panels.show('opt') }, { name: '만든 것들', run: showCredits });
  shell.open(items, !noted && SAVE_NOTE ? `<b>${SAVE_NOTE}</b>` : touchOn ? '' : '↑ ↓ 고르기 · Enter', ST.subtitle(state));
}
let sure = 0, noted = false;      // noted = 저장 소식을 알렸나
async function showCredits() { await shell.fade(true, 500); shell.shut(); phase = 'roll'; const end = shell.credits(credits(ST.subtitle(state), !state.life), 62); shell.fade(false, 500); await end; toTitle(); }
async function begin(isNew) {
  unlock(); sfx.ok(); phase = 'cine'; cine(true); await shell.fade(true, 900); shell.shut(); $('dim').style.opacity = 0;
  if (isNew) await intro(); else { noted = true; phase = 'play'; hud.refresh(); await settle(350); await shell.fade(false, 1100); }
  cine(false); hud.refresh();
}
const ARRIVE = [[0, [12.6, 6.1, 26.2], [11.7, 3.3, 4], 52], [4.8, [12.5, 5.3, 23.9], [11.75, 3.2, 4], 52], [7.4, [12.35, 4.5, 18.9], [12, 2.4, 6.5], 54], [10.2, [12.3, 1.42, 18.2], [12.28, 0.94, 15.3], 0]];      // 끝은 걸을 때의 시점 그대로(화각 0 = 그 화면의 것)
async function intro() {
  noted = true; state = fresh(saved ? undefined : state.seed); scene.refresh(); seen.clear();   // 처음 켠 사람은 첫 화면에 지어 둔 마을을 그대로 쓴다
  opt.seen = {}; saveOpt(); const read = shell.letter(ST.LETTER); await shell.fade(false, 700); await read; await shell.fade(true, 900); phase = 'play'; if (!TRY) vault.clear(); save();
  // 남문 지붕 너머로 바위산과 마을을 보다가, 지붕을 넘어 주인공 뒤로 내려앉는다
  const fly = ride(ARRIVE, { cut: false, out: 0.8 }); await settle(900); fly.t = 0; shell.fade(false, 2400); await wait(1200); sfx.chapter(); shell.chapter(ST.dayText(state), '누나의 집', ''); await landed(fly); scene.rig.shot = null; await wait(1400);
  teach('move', touchOn ? '왼쪽 막대로 걷는다 · 끝까지 밀면 달린다 · 화면을 끌면 둘러본다' : padOn ? '왼쪽 막대로 걷는다 · 오른쪽 막대로 둘러본다' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 걷기 · <kbd>Shift</kbd> 달리기 · 화면을 누르면 마우스로 둘러본다', 9);
}
async function newGame() { if (state.dig) dig.stop(); phase = 'cine'; cine(true); await shell.fade(true, 700); await intro(); cine(false); hud.refresh(); }

// ---- 짐·꾸러미 단추, 전체화면 ----
$('menuBtn').onclick = () => { unlock(); panels.menu(); }; $('lvBtn').onclick = () => { unlock(); if (!state.dig) panels.menu('skill'); }; $('bag').onclick = () => { unlock(); if (!state.dig) panels.menu('bag'); }; $('goal').onclick = () => { unlock(); $('goal').classList.toggle('open'); };
$('rice').onclick = () => { unlock(); eatRice(); }; $('sled').onclick = () => { unlock(); sledToggle(); };
$('digStop').onclick = () => dig.stop(); guardClicks(['panel', 'dig', 'forge', 'ga', 'ck'].map($));      // 나가기·닫기가 저절로 눌리지 않게
document.querySelectorAll('#tools button').forEach((b) => (b.onclick = () => { unlock(); dig.setTool(b.dataset.tool); }));
// 전체화면: ⛶ 버튼, 터치 기기는 처음 누를 때 한 번 저절로. 아이폰(요소 전체화면 없음)은 홈 화면에 추가해 열면 주소창 없이 열린다
const fsEl = document.documentElement;
function fsOn() { return !!(document.fullscreenElement || document.webkitFullscreenElement) || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true; }
function fsCan() { return !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen); }
function enterFs() { if (fsOn()) return true; if (!fsCan()) return false; try { const p = (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch { /* 무시 */ } return true; }
function exitFs() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (f) try { const p = f.call(document); if (p && p.catch) p.catch(() => {}); } catch { /* 무시 */ } }
const fsSync = () => { document.body.classList.toggle('fs', fsOn()); $('fsBtn').hidden = !fsCan() && fsOn(); };
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, fsSync); addEventListener('resize', fsSync); fsSync();
$('fsBtn').onclick = () => { unlock(); if (document.fullscreenElement || document.webkitFullscreenElement) { exitFs(); return; } if (!enterFs()) toast(fsOn() ? '이미 전체화면이다' : '이 브라우저는 전체화면을 못 한다. 공유 → 홈 화면에 추가로 열면 된다', 4200); };
let fsTried = false; addEventListener('pointerdown', (e) => { if (fsTried || e.pointerType !== 'touch') return; fsTried = true; if (e.target && e.target.id === 'fsBtn') return; enterFs(); }, { capture: true });

// ---- 게임패드 ----
let runLatch = false, focusEl = null, padRep = 0;
// 창에서: 방향 단추로 가까운 단추를 고르고 A로 누른다
function padPanel() {
  if (pad.down('back') || pad.down('menu')) { panels.close(); return; } if (pad.down('rice')) panels.flip(-1); if (pad.down('sled')) panels.flip(1);
  const L = [...$('panel').querySelectorAll('button:not(:disabled), summary, input')].filter((b) => b.offsetParent); if (!L.length) return; if (!focusEl || !L.includes(focusEl)) focusEl = L.find((b) => b.classList.contains('prim')) || L.find((b) => !b.hasAttribute('data-close')) || L[0];
  const dx = (pad.down('right') || (padRep <= 0 && pad.mx > 0.6)) - (pad.down('left') || (padRep <= 0 && pad.mx < -0.6)), dy = (pad.down('down') || (padRep <= 0 && pad.my > 0.6)) - (pad.down('up') || (padRep <= 0 && pad.my < -0.6));
  if (dx || dy) { padRep = 0.2; if (focusEl.type === 'range' && dx) { focusEl.value = +focusEl.value + dx * (+focusEl.step || 0.1); focusEl.dispatchEvent(new Event('input')); } else { const a = focusEl.getBoundingClientRect(); let best = null, bd = 1e9; for (const b of L) { if (b === focusEl) continue; const r = b.getBoundingClientRect(), ex = r.left + r.width / 2 - a.left - a.width / 2, ey = r.top + r.height / 2 - a.top - a.height / 2, f = ex * dx + ey * dy, q = Math.abs(ex * dy) + Math.abs(ey * dx); if (f < 4) continue; const d = f + q * 2.4; if (d < bd) { bd = d; best = b; } } if (best) focusEl = best; } }
  if (document.activeElement !== focusEl) { focusEl.focus({ preventScroll: true }); focusEl.scrollIntoView({ block: 'nearest' }); } if (pad.down('use')) focusEl.click();
}
function padTick(dt) {
  pad.read(); if (!pad.on) return; padRep -= dt; const any = Object.values(pad.now).some(Boolean) || pad.mx || pad.my || pad.lx || pad.ly; if (any) { padOn = true; unlock(); }
  const up = pad.down('up') || (padRep <= 0 && pad.my < -0.6), down = pad.down('down') || (padRep <= 0 && pad.my > 0.6), step = up ? -1 : down ? 1 : 0;
  if (panels.open) { padPanel(); return; } focusEl = null;
  if (!$('shell').hidden) { if (shell.title) { if (step) { padRep = 0.25; shell.move(step); } if (pad.down('use')) shell.enter(); } else if (pad.down('use') || pad.down('back')) shell.next(); return; }
  if (phase !== 'play' || cineOn) return;
  if (talk.on) { if (step) { padRep = 0.25; talk.move(step); } if (pad.down('use') || pad.down('act')) talk.enter(); return; }
  if (craft().active()) { if (pad.down('act') || pad.down('use')) actionDown(); if (pad.up('act') || pad.up('use')) actionUp(); if (pad.down('menu')) craft().alt(); if (pad.down('sled')) craft().log(); if (pad.down('rice')) craft().pull(); if (pad.down('back')) craft().quit(); if (pad.held('up')) zoomBy(1 - dt); if (pad.held('down')) zoomBy(1 + dt); return; }
  if (gather.active()) { if (pad.down('act') || pad.down('use')) actionDown(); if (pad.up('act') || pad.up('use')) actionUp(); if (pad.down('menu')) gather.pullDown(); if (pad.up('menu')) gather.pullUp(); if (pad.down('back')) gather.stop(); if (pad.held('up')) zoomBy(1 - dt); if (pad.held('down')) zoomBy(1 + dt); return; }
  if (state.dig) { if (!touchOn) { stick.x = pad.mx; stick.y = pad.my; } if (pad.down('act') || pad.down('use')) dig.press(); if (pad.up('act') || pad.up('use')) dig.release(); if (pad.down('back')) dig.stop(); if (pad.down('menu') && dig.gem) dig.setTool(dig.tool === 'pick' ? 'chisel' : 'pick'); return; }
  if (!touchOn) stick.x = stick.y = 0;
  if (pad.lx || pad.ly) scene.orbit(pad.lx * Math.abs(pad.lx) * 640 * dt, pad.ly * Math.abs(pad.ly) * 460 * dt);
  if (pad.down('act')) actionDown(); if (pad.up('act')) actionUp(); if (pad.down('use')) doUse(0); if (pad.down('menu')) { if (forge.smithing()) forge.turn(); else if (list[1]) doUse(1); else panels.menu(); } if (pad.down('view')) panels.menu('map'); if (pad.down('pause')) panels.menu('log'); if (pad.down('rice')) eatRice(); if (pad.down('sled')) third(); if (pad.down('run')) runLatch = true;
  if (pad.down('back') && forge.active()) forge.quit(); if (pad.held('up')) zoomBy(1 - dt); if (pad.held('down')) zoomBy(1 + dt);
}

// ---- 반복 ----
// 무너진 갱의 등을 들여다본다: 등과 주인공 사이, 비스듬히 낮은 자리
function relicShot(s, st) {
  const L = scene.relicAt(), at = Math.atan2(s.player.x - L.x, s.player.z - L.z); let best = null;
  for (const k of [0.75, -0.75, 1.15, -1.15]) { const p = new Vector3(L.x + Math.sin(at + k) * 0.74, L.y + 0.24, L.z + Math.cos(at + k) * 0.74), f = scene.los(L, p); if (!best || f > best.f + 0.02) best = { f, p }; }
  scene.rig.key = L; scene.rig.keySide = 1; scene.rig.shot = { pos: best.p, look: new Vector3(L.x, L.y - 0.02, L.z), fov: 34, k: 99, cut: true };
}
const lookV = new Vector3();
// 주인공이 눈길을 줄 곳: 곁의 사람, 없으면 가까운 할 일
function lookAt(s) {
  if (talk.on && talk.who) { const q = scene.folk.head(talk.who, lookV); if (q) return lookV; }
  if (gather.active()) return gather.lookPt(); if (craft().active()) return craft().lookPt(); if (cloth.fitting()) return cloth.fitLook(); const w = N.nearFolk(s, 2.2); if (w && scene.folk.head(w.id, lookV)) return lookV;
  const hb = nearHerb(s); if (hb) return lookV.set(hb.x, 0.15, hb.z);
  const st = S.nearStation(s, s.player.face); if (!st) return null; const n = Math.hypot(st.x - s.player.x, st.z - s.player.z); if (n < 0.5) return null; return lookV.set(st.x, 0.9, st.z);
}
let last = performance.now(), lastWhere = '', storyT = 0, seenT = 0, late = 0, bell = 0, walked = 0, loadEl = $('loading');
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; requestAnimationFrame(frame); if (!loadEl && !HOLD) scene.autoRes(raw);
  if (loadEl) {
    // 받기 → 마을 짓기 → 셰이더 만들기까지 마친 뒤에 막을 걷는다
    $('loadbar').style.width = `${Math.round(scene.ready ? (scene.settled ? 100 : 94) : scene.progress * 90)}%`;
    if (scene.ready) { if (!QUICK) demo ||= showcase(); scene.render(QUICK ? state : demo, dt, { title: !QUICK }); }
    if (!scene.settled) return;
    preload(); const el = loadEl; el.classList.add('done'); setTimeout(() => el.remove(), 900); loadEl = null; if (QUICK) phase = 'play'; else toTitle(); if (TRY) { opt.seen.try = 0; teach('try', TRY_TIP, 14); }
  }
  padTick(dt); shell.tick(dt);
  if (phase === 'title' || phase === 'roll') { demo.clock = 18.45 - 1.15 * Math.cos((demoT += dt) * 0.0165); hearing(demo, dt); scene.render(demo, dt, { title: true }); return; }
  const s = state, free = phase === 'play' && !panels.open && !talk.on && !cineOn && !scene.digEnding, ev = S.tick(s, dt) || [];
  const where = `${s.where}:${s.floor}:${s.visits}`; if (where !== lastWhere) { lastWhere = where; floats.splice(0).forEach((f) => f.el.remove()); target = walkTo = null; }
  if (phase === 'play' && !panels.open && !talk.on) S.passTime(s, dt);
  if (s.clock >= 23.8 && late !== s.day && free) { late = s.day; toast('밤이 깊었다. 눈을 붙이자', 3000); }
  if (s.life && s.where === 'mine' && s.clock >= 18 && bell !== s.day && free) { bell = s.day; toast('밖은 저물 때다. 집에서 저녁을 기다린다', 3400); }

  // 걷기: 키보드 > 터치 막대 > 게임패드 > 고른 광맥
  let dx = 0, dz = 0; quiet = Math.max(0, quiet - dt);
  if (free && !forge.smithing()) {
    dz = (keys.has('s') || keys.has('arrowdown')) - (keys.has('w') || keys.has('arrowup')); dx = keys.has('d') - keys.has('a');
    const turn = (keys.has('arrowright') || keys.has('r')) - (keys.has('arrowleft') || keys.has('q')); if (turn) scene.orbit(300 * dt * turn, 0);
    if (!dx && !dz && !s.dig && Math.hypot(stick.x, stick.y) > 0.15) { dx = stick.x; dz = stick.y; } if (!dx && !dz && !s.dig && (pad.mx || pad.my)) { dx = pad.mx; dz = pad.my; }
  }
  if (!dx && !dz) runLatch = false;
  // 근접 화면에서는 마우스를 놓고, 돌아오면 다시 붙잡는다
  if (busyView()) lockOut(); else if (relock && !cineOn && !locked() && document.hasFocus() && performance.now() - lockTry > 1400) { lockTry = performance.now(); lockOn(); }
  scene.rig.follow = touchOn || padOn;
  // 만든 것을 들여다보는 동안은 걷지 않는다. 쥐고 있던 막대를 놓았다가 다시 밀면 넘긴다
  if (scene.smithShow) { if (!dx && !dz) showFree = true; else if (showFree && scene.smithSkip()) quiet = 0.6; dx = dz = 0; target = walkTo = null; } else showFree = false;
  if (forge.smithing()) { if (free) S.workSlide(s, clamp((keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft')) + (Math.abs(stick.x) > 0.12 ? stick.x : Math.abs(pad.mx) > 0.12 ? pad.mx : 0), -1, 1) * (s.work.stage === 'heat' ? -1 : 1), dt); dx = dz = 0; target = walkTo = null; }
  let moving = false; const x0 = s.player.x, z0 = s.player.z;
  if (gather.active()) { gather.tick(panels.open ? 0 : dt, dx, dz); dx = dz = 0; target = walkTo = null; } else gather.tick(0); for (const m of [cook, cloth]) if (m.active()) { m.tick(panels.open ? 0 : dt, dx, dz); dx = dz = 0; target = walkTo = null; } else m.tick(0); if (cloth.fitting()) { if (panels.open || talk.on || Math.hypot(dx, dz) > 0.05) cloth.fitEnd(); else { cloth.fitTick(dt); target = walkTo = null; } }
  if ((dx || dz) && s.dig) dig.stop();
  if (dx || dz) {
    const y = scene.yaw, c = Math.cos(y), sn = Math.sin(y), mag = Math.min(1, Math.hypot(dx, dz)) * (keys.has('control') || keys.has('alt') ? 0.38 : 1), run = mag > 0.9 && (keys.has('shift') || stick.run || runLatch);
    if (!scene.hero.busy) moving = S.move(s, dx * c + dz * sn, -dx * sn + dz * c, dt * mag, run); target = walkTo = null;
  } else if (target != null && free) {
    const o = s.nodes.find((q) => q.id === target);
    if (!o) target = null; else if (!S.inReach(s, o)) { moving = S.move(s, o.x - s.player.x, o.z - s.player.z, dt); stuck = moving ? 0 : stuck + dt; if (stuck > 0.4) target = null; } else { dig.start(o.id); target = null; }
  }
  // 사람과 부딪치면 비켜선다
  if (s.where === 'village' && !cineOn && !inside.on) { const px = s.player.x, pz = s.player.z; if (N.pushOut(s, scene.folk.list) && S.blocked(s, s.player.x, s.player.z)) { s.player.x = px; s.player.z = pz; } }
  walked += Math.hypot(s.player.x - x0, s.player.z - z0); if (walked > 3 && tutT <= 0 && free && opt.seen.move && ST.isNew(s)) teach('goal', '금빛 표시가 가야 할 쪽이다 · 사람 곁에 서면 말을 걸 수 있다', 7);

  // 이야기
  if ((storyT -= dt) <= 0 && phase === 'play' && !talk.on && !cineOn) { storyT = 0.25; for (const e of ST.tickStory(s)) story(e); }
  if (featQ.length && free) feat(featQ.shift());
  if (chapterQ && free) { shell.chapter(chapterQ, ST.CHAPTERS[chapterQ].name, ST.CHAPTERS[chapterQ].line); sfx.chapter(); chapterQ = 0; }
  if (s.where === 'mine' && (seenT -= dt) <= 0) { seenT = 0.3; let q = seen.get(s.visits); if (!q) seen.set(s.visits, q = new Set()); const cx = Math.floor(s.player.x), cz = Math.floor(s.player.z); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j < 20) q.add((cz + j) * s.map.w + cx + i); }
  hearing(s, dt); talk.tick(dt); list = uses(s); drawUses();

  const aim = target ?? (S.targetNode(s)?.id ?? null), aimNode = aim != null && s.nodes.find((n) => n.id === aim);
  scene.rig.beside = free && s.where === 'village' && !s.dig ? N.nearFolk(s, 1.8) : null;
  dig.tick(dt, now / 1000); labor.tick(dt, moving); forge.events(ev); forge.tick(panels.open ? 0 : dt);
  for (const e of ev) if (e.type === 'treeDown') { sfx.crash(); if (e.hit) { toast('넘어가는 나무에 맞았다', 3000); sfx.no(); } }
  scene.render(s, dt, { work: labor.kind, smith: forge.smithing() ? s.work : null, dig: S.digView(s), moving, look: lookAt(s), talk: talk.on ? talk.who || true : null, target: aim, targetOk: aimNode ? !S.canMine(s, aimNode) : true, walkTo, pick: ST.hasPick(s) ? s.pick : 0, act: inside.on ? inside.act() : talk.on ? null : gather.active() ? gather.act() : craft().active() ? craft().act() : cloth.fitting() ? cloth.act() : forge.active() ? forge.act() : labor.act(), gather: gather.view(), cook: cook.view(), cloth: cloth.view(), spot: S.nearSpot(s) });

  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.life -= dt; f.y += dt * f.up; const p = scene.project(f.x, f.y, f.z); f.el.style.left = `${p.x}px`; f.el.style.top = `${p.y}px`; f.el.style.opacity = p.front ? Math.min(1, f.life * 2) : 0;
    if (f.life <= 0) { f.el.remove(); floats.splice(i, 1); }
  }
  if (tutT > 0) { const at = s.dig ? 'dig' : gather.active() ? 'gather' : craft().active() ? 'cook' : document.body.classList.contains('forging') ? 'smith' : 'walk'; if (tutAt == null) tutAt = at; else if (tutAt !== at) { tutT = 0; $('tut').classList.add('off'); } }
  if (tutT > 0 && free) { tutT -= dt; if (tutT <= 0) $('tut').classList.add('off'); }
  if (phase === 'play') { const g = ST.goalText(s); hud.update(s, { mark: ST.markOf(s), goal: g, chapter: g ? ST.headOf(s) : '', tip: ST.tipOf(s), dt, quiet: talk.on || cineOn || !!s.dig || gather.active() || craft().active() || cloth.fitting() || !!panels.open }); }
}
requestAnimationFrame(frame);

// 자동 확인용
window.__game = { inside, LF, JB, sfx, gather, cook, cloth, CL, soundState, get state() { return state; }, set state(v) { state = v; }, S, ST, N, scene, labor, forge, talk, shell, panels, dig, hud, actionDown, actionUp, aim: dig.setAim, press: dig.press, release: dig.release, setTool: dig.setTool, openPanel: panels.show, closePanel: panels.close, doUse, talkTo, open, sleep, toTitle, begin, ending, party, roll, teach, toast, feat, story, get list() { return list; }, get phase() { return phase; }, cargoName };
