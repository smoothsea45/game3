// 의식주 — 광산 게임 진입점: 입력(키보드·마우스·터치)·HUD·패널·저장
import * as S from './sim.mjs';
import { ITEMS, ORES, HOSTS, PICKS, DIG, FACE, LIVING, FOOD, HUNGER, DEBT_RATE, STONES, BLOCKS, QUARRY, levelBonus, xpNeed, TREES, TOOLS, HOUSE, SUPPLY, SKILLS, skillNeed, KILN, SMITHY, METALS, SMELT, RECIPES, SLED } from './data.mjs';
// 패널 설명: 접어 두고 필요할 때만 펼친다
const hint = (t) => `<details class="hint"><summary>설명</summary>${t}</details>`;
import { MAT_NAME, missing } from './house.mjs';
import { createLabor } from './labor.js';
import { createScene } from './scene.js';
import { sfx, unlock, setMuted, isMuted } from './sound.js';

const SAVE_KEY = 'uisikju-mine-v1';
const $ = (id) => document.getElementById(id);

let state = load() || S.createState((Math.random() * 1e9) >>> 0);
const scene = createScene($('view'));
addEventListener('resize', () => scene.resize());
let loadEl = $('loading');

// ---- 저장 ----
function load() {
  try { const t = localStorage.getItem(SAVE_KEY); return t ? S.deserialize(t) : null; } catch { return null; }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, S.serialize(state)); } catch { /* 무시 */ }
}
setInterval(save, 5000);
addEventListener('beforeunload', save);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });
// 게임 초기화(설정 창): 확인 창(confirm)이 막힌 환경이 있어 두 번 눌러 확인한다
let resetArmed = 0;
function resetGame() {
  if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); renderPanel(); return; }
  resetArmed = 0;
  if (state.dig) stopDig();
  state = S.createState((Math.random() * 1e9) >>> 0);
  closePanel();
  save();
  toast('처음부터 다시 시작한다');
}
$('inv').onclick = () => { unlock(); if (!state.dig) openMenu('bag'); };
$('settings').onclick = () => { unlock(); panel === 'menu' && menuTab === 'opt' ? closePanel() : openMenu('opt'); };
$('menuBtn').onclick = () => { unlock(); panel === 'menu' && menuTab !== 'opt' ? closePanel() : openMenu(menuTab === 'opt' ? 'stat' : menuTab); };

// ---- 설정 (이 기기에만) ----
const OPT_KEY = 'uisikju-opt';
const opt = Object.assign({ lift: 'mid' }, (() => { try { return JSON.parse(localStorage.getItem(OPT_KEY)) || {}; } catch { return {}; } })());
const LIFT = { low: '3vh', mid: '13vh', high: '22vh' };
function applyOpt() { document.documentElement.style.setProperty('--lift', LIFT[opt.lift] || LIFT.mid); }
function saveOpt() { try { localStorage.setItem(OPT_KEY, JSON.stringify(opt)); } catch { /* 무시 */ } applyOpt(); }
applyOpt();
let menuTab = 'stat';
document.querySelector('#hud .lv').onclick = () => { unlock(); if (!state.dig) openMenu('skill'); };
$('bag').onclick = () => { unlock(); if (!state.dig) openMenu('bag'); };
function openMenu(tab) { menuTab = tab; openPanel('menu'); }

// ---- 알림 ----
let toastTimer = 0;
function toast(text, ms = 1700) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}
const floats = [];
function floatText(text, x, z, color = '#fff', big = false) {
  const el = document.createElement('div');
  el.className = 'float' + (big ? ' big' : '');
  el.textContent = text;
  el.style.color = color;
  $('floats').append(el);
  floats.push({ el, x, y: 1.2, z, life: 1.3 });
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const dot = (item) => `<span class="dot" style="background:${hex(ITEMS[item].color)}"></span>`;
const costText = (c) => Object.entries(c).map(([k, v]) => (k === 'money' ? `💰${v}` : `${ITEMS[k].name} ${v}kg`)).join(' · ');
const itemsText = (o) => Object.entries(o).map(([k, n]) => `${ITEMS[k].name} ${n}`).join(', ');

function onLevelUp(ups) {
  if (!ups) return;
  sfx.gem();
  scene.levelUp(state.player.x, state.player.z);
  setTimeout(() => toast(`숙련도 ${state.level}레벨! 기력·손끝 감각이 올랐다`, 2400), 300);
}

// 숲·집터 몸일 (도끼질·톱질·집 짓기)
const labor = createLabor({
  get: () => state, scene, sfx, toast: (t, ms) => toast(t, ms), onLevelUp: (u) => onLevelUp(u), save: () => save(),
  floatText: (...a) => floatText(...a),
  el: Object.fromEntries(['work', 'wname', 'wsub', 'wfill', 'wzone', 'wneedle', 'wstrain', 'wheatbar', 'wband', 'wheat'].map((k) => [k, $(k)])),
});

// ---- 조작 상태 ----
const keys = new Set();
let target = null;   // 캐려고 고른 덩이 id
let walkTo = null;   // 걸어갈 땅 위치
let stuck = 0;
let panel = null;
const stick = { x: 0, y: 0 };  // 터치 막대 (-1~1)

addEventListener('keydown', (e) => {
  unlock();
  const k = e.key.toLowerCase();
  if (k === 'escape') { closePanel(); stopDig(); labor.cancel(); target = walkTo = null; return; }
  if (panel) { if ((k === 'tab' || k === 'i') && panel === 'menu') { e.preventDefault(); closePanel(); } return; }
  if (k === ' ') e.preventDefault();
  if (e.repeat) return;
  if (k === ' ') actionDown();
  if (state.dig && (k === '1' || k === '2')) { if (k === '1' || gemFace) setTool(k === '1' ? 'pick' : 'chisel'); return; }
  keys.add(k);
  if (['w', 'a', 's', 'd'].includes(k)) target = walkTo = null;
  if (k === 'e' || k === 'enter') interact();
  if (k === 'f') eatRice();
  if (k === 'tab' || k === 'i') { e.preventDefault(); if (!state.dig) openMenu(k === 'i' ? 'bag' : 'stat'); }
  if (k === 'g') sledToggle();
  if (k === '+' || k === '=') zoomBy(0.85);
  if (k === '-') zoomBy(1.18);
});
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ') actionUp(); });
addEventListener('blur', () => { keys.clear(); actionUp(); });

// 확대·축소: 채굴 중이면 바위 면을, 아니면 광산 시점을
const zoomBy = (k) => (state.dig ? scene.digZoom(k) : scene.zoom(k));

// ---- 화면 끌기·집기 (마우스·터치 공통) ----
const canvas = $('view');
const ptrs = new Map();
let gesture = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (e.pointerType === 'touch') showTouch();
  canvas.setPointerCapture(e.pointerId);
  // 채굴 화면: 마우스·펜은 겨누고 누르기, 터치는 손가락으로 밀어 화면 옮기기(조준은 막대로)
  const digging = !!state.dig && e.button === 0 && ptrs.size === 0 && !panel && e.pointerType !== 'touch';
  const digPan = !!state.dig && !panel && e.pointerType === 'touch';
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, dig: digging, digPan });
  if (digging) { aimFrom(e); press(); }
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    gesture = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), my: (a.y + b.y) / 2 };
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (state.dig && ptrs.size < 2 && (e.pointerType === 'mouse' || (p && p.dig))) aimFrom(e);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size >= 2 && gesture) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
    if (d > 10) zoomBy(gesture.d / d);
    let da = ang - gesture.ang;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (!state.dig) scene.orbit(-da * 120, (my - gesture.my) * 0.6);
    gesture = { d, ang, my };
    for (const q of ptrs.values()) q.dragged = true;
    return;
  }
  if (p.dig) return;
  if (p.digPan) { if (state.dig) scene.digPan(dx, dy); return; }
  const moved = Math.hypot(p.x - p.sx, p.y - p.sy);
  if (moved > 8 || p.dragged) { p.dragged = true; scene.orbit(dx, dy); }
});
function endPointer(e) {
  const p = ptrs.get(e.pointerId);
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) gesture = null;
  if (p && p.dig) { release(); if (e.pointerType === 'pen') aimPt = null; return; }
  if (p && p.digPan) return;
  if (!p || p.dragged || p.button !== 0 || panel || e.type === 'pointercancel') return;
  const hit = scene.pick(e.clientX, e.clientY);
  if (!hit) return;
  if (hit.id != null) { target = hit.id; walkTo = null; warned = null; }
  else { walkTo = hit.ground; target = null; }
  stuck = 0;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomBy(Math.exp(Math.max(-1, Math.min(1, e.deltaY / 300)) * 0.5));
}, { passive: false });
// 곡괭이가 바위에 박히는 순간: 소리와 손 떨림(진동)을 화면과 맞춘다
scene.digOnImpact((r) => {
  sfx.strike(r.power, r.quarry ? (STONES[r.node.stone] && !STONES[r.node.stone].soft ? 3 : 1) : ORES[r.node.type].tier, r.veinHit);
  if (r.veinHit && r.cracked) setTimeout(() => sfx.rockCrack(), 40);
  if (r.chunks && r.chunks.length) sfx.slab(Math.max(...r.chunks.map((c) => c.r)) + Math.min(0.03, r.chunks.length * 0.004));
  if (r.lumps && r.lumps.length && !r.quarry) sfx.pop();
  if (navigator.vibrate) try { navigator.vibrate(Math.round(20 + 50 * r.power)); } catch { /* 무시 */ }
});

// ---- 터치 조작판 ----
let touchOn = false;
function showTouch() {
  if (touchOn) return;
  touchOn = true;
  document.body.classList.add('touch');
}
if (matchMedia('(pointer: coarse)').matches) showTouch();
{
  const base = $('stick'), knob = $('knob');
  let id = null, cx = 0, cy = 0;
  const R = 52;
  const set = (x, y) => {
    let dx = x - cx, dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stick.x = dx / R; stick.y = dy / R;
  };
  const grab = (el, e, float) => {
    unlock();
    e.preventDefault();
    id = e.pointerId;
    el.setPointerCapture(id);
    if (float) {   // 누른 자리에 막대가 생긴다 (엄지가 닿는 곳 어디서나)
      const w = base.offsetWidth;
      base.classList.add('float');
      base.style.left = `${Math.max(4, e.clientX - w / 2)}px`;
      base.style.bottom = `${Math.max(4, innerHeight - e.clientY - w / 2)}px`;
      cx = e.clientX; cy = e.clientY;
    } else {
      const r = base.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    }
    target = walkTo = null;
    set(e.clientX, e.clientY);
  };
  const zone = $('stickZone');
  base.addEventListener('pointerdown', (e) => grab(base, e, false));
  zone.addEventListener('pointerdown', (e) => { if (!panel) grab(zone, e, true); });
  const move = (e) => { if (e.pointerId === id) set(e.clientX, e.clientY); };
  const end = (e) => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; knob.style.transform = ''; base.classList.remove('float'); base.style.left = base.style.bottom = ''; };
  for (const el of [base, zone]) {
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // 채굴 버튼: 누르는 동안 해당 연장을 쓴다 (곡괭이 = 떼면 내려침, 정 = 두드리기)
  for (const [btnId, t] of [['padPick', 'pick'], ['padChisel', 'chisel']]) {
    const b = $(btnId);
    b.addEventListener('pointerdown', (e) => { unlock(); e.preventDefault(); b.setPointerCapture(e.pointerId); if (hold) return; setTool(t); b.classList.add('on'); press(); });
    const up = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); release(); };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  }
  const act = $('act');
  act.addEventListener('pointerdown', (e) => { unlock(); e.preventDefault(); act.setPointerCapture(e.pointerId); act.classList.add('on'); actionDown(); });
  const off = () => { act.classList.remove('on'); actionUp(); };
  act.addEventListener('pointerup', off);
  act.addEventListener('pointercancel', off);
  $('zin').onclick = () => zoomBy(0.8);
  $('zout').onclick = () => zoomBy(1.25);
}

// ---- 캐기·치기 ----
const WHY = {
  weak: (r) => `곡괭이가 약하다! ${ITEMS[ORES[r.node.type].item].name}은(는) ${PICKS[ORES[r.node.type].tier - 1].name} 이상이 필요`,
  tired: () => '기력이 없다. 마을 집에서 쉬자',
  full: () => '가방이 꽉 찼다. 상점에 팔자',
  nochisel: () => '광석은 곡괭이로 캔다 — 정은 보석 결정에 쓴다',
  skill: (r) => `숙련도 ${r.need} 이상이라야 이 돌을 뜰 줄 안다`,
  sled: () => '썰매에 이미 돌이 있다 — 석재 마당에 팔고 오자',
  heavy: (r) => `혼자 끌 수 있는 무게(${r.cap}kg)를 넘는다 — 더 작은 돌을 뜨자`,
};
let warned = null;
function refuse(r) {
  if (!WHY[r.type]) return false;
  if (r.type === 'weak') sfx.weak(); else sfx.no();
  if (warned !== r.type) toast(WHY[r.type](r), 2400);
  warned = r.type;
  return true;
}
let taught = false, taughtGem = false, taughtQ = false, gemFace = false;
let digStartAt = 0;
function startDig(id = null) {
  const r = S.beginDig(state, id);
  if (r.type === 'miss') { scene.onSwing({ type: 'miss' }); sfx.swish(); return r; }
  if (refuse(r)) return r;
  warned = null;
  if (r.type === 'start') {
    onDigStart(r);
    if (!taught) { taught = true; toast(touchOn ? '왼쪽 막대로 겨누고(바위를 눌러도 옮겨짐) · ⛏ 누르고 있다 떼면 내려친다 · 광석 덩이는 곡괭이로 캐낸다' : '곡괭이: 누르고 있다가 놓으면 내려친다. 광맥을 깨 들어가면 광석 덩이가 드러나 빠진다', 7000); }
    if (gemFace && !taughtGem) { taughtGem = true; toast('보석 결정은 곡괭이에 깨진다 — 고리가 붉어지면 🔨 정(2)으로 바꿔 둘레를 깎아 드러내자', 7000); }
  }
  return r;
}
function onDigStart(r) {
  digStartAt = performance.now();
  sfx.ok();
  target = walkTo = null;
  hold = null;
  syncGem(r.node);
  setTool(r.node.bed && !STONES[r.node.stone].soft ? 'chisel' : 'pick');
  digMsg('');
}
// 채석 면에서 돌 뜨기 시작 (크기를 골라서)
function startQuarry(key, size) {
  const r = S.beginQuarry(state, key, size);
  if (refuse(r) || r.type !== 'start') return;
  warned = null;
  onDigStart(r);
  if (!taughtQ) { taughtQ = true; toast(STONES[key].soft ? '먹줄 바깥(위·양옆)을 ⛏ 곡괭이로 파 홈을 낸다 — 덩어리 안쪽을 치면 깨져 가벼워진다. 홈이 다 파이면 바닥 쐐기를 🔨 망치로 고르게 박는다' : '화강암은 🔨 정으로 먹줄 점마다 구멍을 뚫는다 — 다 뚫으면 구멍마다 쐐기를 고르게 두드려 쪼갠다', 8000); }
}
function stopDig() { if (state.dig) S.cancelDig(state); hold = null; scene.digStop(); }

// ---- 채굴 조작 ----
// 곡괭이: 겨누고 → 누르는 동안 치켜들고 → 놓으면 내려친다 (금을 낸다)
// 정: 누르고 있는 동안 가리킨 자리를 망치로 일정하게 두드린다 (금 간 광맥을 깎아 원석을 얻는다)
let aimPt = null;   // 면 좌표(m), 흔들림 전: 겨누려는 곳
let toolPt = null;  // 연장 끝이 실제로 가 있는 곳: 겨눈 곳을 손놀림(숙련도)만큼 빠르고 정확하게 따라간다
let hold = null;    // { kind: 'strike', t0 } | { kind: 'chisel', next }
let tool = 'pick';
let swayAmp = 0, swayOff = [0, 0];
// 정은 보석 막장에서만 꺼낸다 (광석은 곡괭이로만)
function syncGem(n) {
  const g = !!(n && (n.bed || n.quarry || (ORES[n.type] && ORES[n.type].glow)));
  if (g === gemFace && $('padChisel').style.display === (g ? '' : 'none')) return;
  gemFace = g;
  $('padChisel').style.display = g ? '' : 'none';
  document.querySelector('#tools [data-tool="chisel"]').style.display = g ? '' : 'none';
  if (!g && tool === 'chisel' && !hold) setTool('pick');
}
function setTool(t) {
  if (hold) return;
  tool = t;
  scene.digTool(t);
  document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $('padPick').classList.toggle('sel', t === 'pick');
  $('padChisel').classList.toggle('sel', t === 'chisel');
}
function aimFrom(e) {
  // 손가락에 가리지 않게 터치는 조금 위를 겨눈다
  const p = scene.digAt(e.clientX, e.clientY);
  if (p) aimPt = p;
}
const holdSecs = () => (hold && hold.kind === 'strike' ? Math.max(0, (performance.now() - hold.t0) / 1000) : 0);
// 힘: 누르는 순간부터 차오른다(곡괭이를 추스르는 동안에도). 숙련될수록 빨리 찬다
const powerAt = (secs) => Math.min(1, DIG.power0 + secs / levelBonus(state.level).fill);
const powerNow = () => powerAt(holdSecs());
function press() {
  if (!state.dig || hold || !aimPt) return;
  // 힘은 누르는 순간부터 모인다: 곡괭이를 추스르는 동안(cool)도 끊기지 않고, 그새 놓으면 추스르자마자 내려친다
  if (tool === 'pick') hold = { kind: 'strike', t0: performance.now() };
  else { hold = { kind: 'chisel', next: 0 }; chiselTick(); }
}
// 힘이 30%도 안 찼을 때 놓으면 곡괭이를 내리지 않는다(헛누름 취소: 짧게 여러 번 눌러도 쌓이지 않게)
const PICK_MIN = 0.3;
function release() {
  const h = hold;
  hold = null;
  if (!h || !state.dig || h.kind !== 'strike') return;
  const pw = powerAt(Math.max(0, (performance.now() - h.t0) / 1000));
  if (pw < PICK_MIN) return;
  strike(pw);
}
let pendingStrike = 0;   // 곡괭이를 추스르는 중에 놓은 한 번: 추스르자마자 내려친다 (하나만 기다린다)
let lastTip = 0;
function tip(text, color, gap = 3500) {
  const now = performance.now();
  if (now - lastTip < gap) return;
  lastTip = now;
  digMsg(text, color);
}
function strike(power) {
  if (!aimPt || !state.dig) return;
  // 초보·무거운 곡괭이일수록, 세게 칠수록 겨눈 곳에서 빗나간다
  const sc = levelBonus(state.level).scatter * heavy() * (0.3 + 0.7 * power) * Math.sqrt(Math.random()), sa = Math.random() * Math.PI * 2;
  const t = toolPt || aimPt;
  const x = t.x + swayOff[0] + Math.cos(sa) * sc, y = t.y + swayOff[1] + Math.sin(sa) * sc;
  const r = S.digStrike(state, x, y, power);
  if (r.type === 'cool') { clearTimeout(pendingStrike); pendingStrike = setTimeout(() => { if (state.dig) strike(power); }, state.player.cool * 1000 + 20); return; }
  if (r.type === 'none' || refuse(r)) return;
  scene.digHit(r);   // 소리·진동은 곡괭이가 박히는 순간(onImpact)에
  if (r.quarry) { quarryTip(r); return; }
  const o = ORES[r.node.type];
  if (r.shattered && r.shattered.length) {
    const lost = r.shattered.reduce((a, b) => a + b.lost, 0);
    tip(`${ITEMS[o.item].name} 결정이 곡괭이에 깨졌다 (−${S.kg1(lost)}kg) — 드러난 결정 둘레는 ② 정으로 살살`, '#ff9070', 1200);
  } else if (r.veinHit && r.cracked && o.glow) tip('광맥에 금이 갔다 — 결정이 보이면 ② 정으로 깎아내자', '#ffd070');
  if (r.done) afterDone(r);
}
// 정: 누르는 동안 일정한 박자로 두드린다
function chiselTick() {
  if (!hold || hold.kind !== 'chisel' || !state.dig || !aimPt) return;
  const now = performance.now();
  if (now < hold.next || state.player.cool > 0) return;
  hold.next = now + DIG.chiselCool * 1000;
  // 정: 힘을 주지 않는다. 손 떨림만(숙련도), 곡괭이 무게·힘과 무관
  const ck = chiselSway();
  const t = toolPt || aimPt;
  const x = t.x + swayOff[0] * ck, y = t.y + swayOff[1] * ck;
  const r = S.digChisel(state, x, y);
  if (r.type === 'cool' || r.type === 'none') return;
  if (refuse(r)) { hold = null; return; }
  scene.digHit(r);
  setTimeout(() => sfx.chisel(r.removed > 0.02), 80);
  if (r.quarry) { quarryTip(r); return; }
  if (r.hard) tip('금이 안 간 광맥은 정이 먹히지 않는다 — ① 곡괭이로 먼저 깨자', '#c0c8d8');
  else if (r.softHost) tip(`${HOSTS[r.node.face.host].name}은 무르다 — 정으로 잘게 쪼아봐야 소용없다. ① 곡괭이로 떼어내자`, '#c0c8d8');
  else if (!r.veinHit) tip('그냥 바위다. 광맥 띠를 깎자', '#a09888');
  if (r.ore) setTimeout(() => showOre(r), 120);
  if (r.done) afterDone(r);
}
// 채석: 단계가 바뀌거나 잘못 쳤을 때 짧게 알린다
function quarryTip(r) {
  if (r.chipped) tip(`덩어리 안쪽을 쳤다 — ${r.chipped}kg 깨져 나갔다. 먹줄 바깥 홈을 치자`, '#ff9070', 1400);
  else if (r.phaseTo === 'wedge') { sfx.ok(); tip(STONES[r.node.stone].soft ? '홈이 다 파였다 — 바닥 쐐기를 🔨 망치(2)로 고르게 박자' : '구멍을 다 뚫었다 — 구멍마다 쐐기를 고르게 두드리자', '#ffd070', 2600); setTool('chisel'); }
  else if (r.tight) tip('쐐기가 더 안 들어간다 — 다른 쐐기도 고르게 두드리자', '#e8c890');
  else if (r.miss) tip(r.node.face.q.phase === 'wedge' ? '쐐기 머리에 망치를 대자' : '먹줄 점(구멍 자리)에 정을 대자', '#a09888');
  else if (r.softHost) tip(`${STONES[r.node.stone].name}은 무르다 — ⛏ 곡괭이로 홈부터 파자`, '#c0c8d8');
  if (r.split) {
    hold = null;
    sfx.break();
    setTimeout(() => toast(`돌이 떨어졌다! ${STONES[r.split.stone].name} ${r.split.w}kg (💰${r.split.value})${r.split.chips ? ` · 깨 먹은 ${r.split.chips}kg` : ''} — 썰매로 석재 마당까지 끌고 가자`, 4200), 900);
    onLevelUp(r.levelUp);
    save();
  }
}
// 썰매 밧줄 잡기·놓기 (G)
function sledToggle() {
  const r = S.grabSled(state);
  if (r.ok) toast(r.held ? '썰매를 잡았다' : '썰매를 놓았다 — 쉬었다 와서 다시 끌자', 1600);
  else if (r.why === 'far') toast('썰매가 멀다 — 가까이 가서 잡자');
  else if (r.why === 'heavy') toast('너무 무겁다');
  sledShown = '';
}
let sledShown = '', stuckWarned = 0;
function afterDone(r) {
  hold = null;
  setTimeout(() => toast(`광맥을 다 캤다 · 원석 ${r.node.face.taken}kg`, 2600), 900);
  save();
}
// 곡괭이가 팔 힘에 비해 무거운 정도(1 = 넉넉, 클수록 버거움)
const heavy = () => 1 + Math.max(0, (S.pickOf(state).need || 1) + 3 - state.level) * 0.12;
// 정을 쥔 손의 떨림 배율: 곡괭이 무게·치켜든 힘을 걷어낸다
const chiselSway = () => 0.4 / heavy();
// 매 프레임: 팔 떨림과 조준 표시
function digAimTick(dt, time) {
  if (!state.dig) { scene.digAim(null); return; }
  chiselTick();
  const held = holdSecs();
  // 팔 떨림: 숙련도가 낮을수록, 곡괭이가 팔 힘에 비해 무거울수록 크다
  const lb = levelBonus(state.level);
  const tired = state.stamina < S.maxStamina(state) * 0.1 ? 0.02 : 0;
  // 곡괭이를 치켜드는 동안: 처음엔 거의 안 떨리다가 힘이 꽉 찰 무렵 크게 부들부들 (꽉 찬 채 오래 버티면 더)
  const pw = hold && hold.kind === 'strike' ? powerNow() : 0;
  // 끝까지 치켜든 뒤(힘 최대)부터 떨리기 시작해, 오래 버틸수록 심해진다
  const tFull = (1 - DIG.power0) * lb.fill;
  const strain = hold && hold.kind === 'strike' && pw >= 1 ? 0.012 + 0.045 * Math.min(1, (held - tFull) / 1.5) : 0;
  const want = (0.004 + strain + tired) * lb.sway * heavy();
  scene.digPanMode(touchOn);
  swayAmp += (want - swayAmp) * Math.min(1, dt * 6);
  const tremble = strain * lb.sway * heavy();
  swayOff = [swayAmp * (Math.sin(time * 1.9) + 0.5 * Math.sin(time * 4.7 + 1)), swayAmp * (Math.cos(time * 1.4) + 0.5 * Math.sin(time * 3.9 + 2))];
  // 터치 막대로 조준을 옮긴다: 살짝 기울이면 천천히, 끝까지 밀면 빠르게
  const v = S.digView(state);
  if (v) syncGem(v);
  if (touchOn && v && !aimPt) aimPt = { x: FACE.w / 2, y: v.face.vein.y0 };
  // 숙련될수록 막대로 빠르고 곱게 옮긴다. 정은 섬세한 일이라 더 천천히·곱게(살짝 기울이면 아주 조금)
  const sm = Math.hypot(stick.x, stick.y);
  if (aimPt && sm > 0.08) {
    const fast = tool === 'chisel' ? 0.45 + 0.55 * lb.ctrl : 1.1 + 0.7 * lb.ctrl, curve = tool === 'chisel' ? 2.2 : 1.6;
    const sp = fast * Math.pow(Math.min(1, sm), curve) / sm * dt;
    aimPt = { x: Math.min(FACE.w - 0.03, Math.max(0.03, aimPt.x + stick.x * sp)), y: Math.min(FACE.h - 0.03, Math.max(0.03, aimPt.y + stick.y * sp)) };
  }
  if (!aimPt) { toolPt = null; scene.digAim(null); return; }
  // 연장 끝이 겨눈 곳을 따라간다: 초보는 굼뜨고 지나쳤다 돌아오며, 숙련되면 바로 붙는다
  if (!toolPt) toolPt = { x: aimPt.x, y: aimPt.y, vx: 0, vy: 0 };
  const wN = 7 + 25 * lb.ctrl, zeta = 0.55 + 0.45 * lb.ctrl, n = Math.min(12, Math.ceil(dt / 0.008)), h = Math.min(dt, 0.1) / n;
  for (let q = 0; q < n; q++) for (const [p, v] of [['x', 'vx'], ['y', 'vy']]) {
    toolPt[v] += (wN * wN * (aimPt[p] - toolPt[p]) - 2 * zeta * wN * toolPt[v]) * h;
    toolPt[p] += toolPt[v] * h;
  }
  const k = tool === 'chisel' ? chiselSway() : 1;
  const power = hold && hold.kind === 'strike' ? powerNow() : 0;
  // 고리 색으로 알린다: 곡괭이가 보석 결정을 깰 자리면 붉게, 정은 그 자리에서 밝게
  const ax = toolPt.x + swayOff[0] * k, ay = toolPt.y + swayOff[1] * k;
  const aR = tool === 'pick' ? 0.09 + 0.1 * (hold ? power : 0.5) : 0.04;
  const risk = !v ? 0 : v.quarry ? (tool === 'pick' ? S.chipRisk(v.face, ax, ay, aR) : 0) : S.pickRisk(v.face, ax, ay, aR, !!ORES[v.type].glow);
  scene.digAim({ x: ax, y: ay, power, held: !!hold, shake: tremble * 0.6, risk, sweet: lb.sweet });
}
// Space: 채굴 중이 아니면 시작, 채굴 중이면 누르는 동안 연장을 쓴다
function actionDown() {
  if (panel) return;
  if (!state.dig && labor.down()) return;
  if (!state.dig) { startDig(target != null && state.nodes.some((n) => n.id === target && S.inReach(state, n)) ? target : null); return; }
  press();
}
function actionUp() { labor.up(); if (state.dig) release(); }
let msgTimer = 0;
function digMsg(text, color = '#e8dcc0') {
  const el = $('digMsg');
  el.textContent = text;
  el.style.color = color;
  clearTimeout(msgTimer);
  if (text) msgTimer = setTimeout(() => (el.textContent = ''), 2600);
}
let revealTimer = 0;
function reveal(html) {
  const el = $('reveal');
  el.innerHTML = html;
  el.className = 'g1';
  el.hidden = true;
  void el.offsetWidth;
  el.hidden = false;
  clearTimeout(revealTimer);
  revealTimer = setTimeout(() => (el.hidden = true), 1800);
}
function showOre(r) {
  // 큰 숫자 카드 대신: 원석 덩이가 아래 줄에 툭 떨어진다(oreRow) + 짧은 한 줄
  const it = ITEMS[r.item];
  sfx.break();
  setTimeout(() => sfx.gem(), 100);
  // 광석 덩이마다 순도(안쪽 깊이 묻힌 덩이일수록 높다), 보석은 결정 그대로
  const b = r.lumps[r.lumps.length - 1], gem = ORES[r.node.type].glow, low = !gem && b.p < 0.6;
  const how = b.pried ? '곡괭이로 떼어냈다' : '빠져나왔다';
  digMsg(gem ? `${it.name} 결정 ${b.w}kg ${how} · 💰${Math.round(b.w * it.value)}` : `${it.name} 덩이 ${b.w}kg ${how} · 순도 ${Math.round(b.p * 100)}% (${it.name} ${S.kg1(b.w * b.p)}kg · 💰${Math.round(b.w * b.p * it.value)})`, low ? '#e8c890' : '#ffd890');
  if (S.bagSpace(state) <= 0) setTimeout(() => toast('가방이 찼다 — 마을에 가서 팔자', 2200), 700);
  onLevelUp(r.levelUp);
  save();
}

// ---- 원석 덩이 그림: 캔 원석을 숫자 대신 덩이로 보인다 (광석마다 빛깔, 덩이마다 모양이 조금씩 다름) ----
const lumpCache = new Map();
function lumpImg(type, k, p = 1) {
  // 순도가 낮을수록 덩이에 잿빛 바위(잡석)가 덕지덕지 붙어 있다
  const dirt = Math.round((1 - Math.min(1, p)) * 10);
  const key = `${type}:${k % 6}:${dirt}`;
  if (lumpCache.has(key)) return lumpCache.get(key);
  const o = ORES[type], c = document.createElement('canvas');
  c.width = 68; c.height = 60;
  const g = c.getContext('2d');
  let seed = (k % 6) * 977 + type.length * 131 + 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const col = (n, m = 1) => `rgb(${((n >> 16) & 255) * m | 0},${((n >> 8) & 255) * m | 0},${(n & 255) * m | 0})`;
  // 모난 덩이 윤곽
  const pts = [], N = 9;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + rnd() * 0.3, r = 0.75 + rnd() * 0.25; pts.push([34 + Math.cos(a) * 30 * r, 33 + Math.sin(a) * 24 * r]); }
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  const gr = g.createLinearGradient(10, 8, 56, 58);
  gr.addColorStop(0, col(o.band2, 1.25)); gr.addColorStop(0.5, col(o.band, 0.8)); gr.addColorStop(1, col(o.band2, 0.35));
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  // 깨진 면(밝은 면·어두운 면)
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = pts[(i * 2) % N], [x2, y2] = pts[(i * 2 + 3) % N];
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(34 + (rnd() - 0.5) * 16, 30 + (rnd() - 0.5) * 12); g.closePath();
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.18)'; g.fill();
  }
  // 광물 알갱이: 금속은 반짝이는 점, 보석은 각진 결정
  const nS = o.glow ? 5 : 26;
  for (let i = 0; i < nS; i++) {
    const x = 12 + rnd() * 44, y = 12 + rnd() * 38, r = o.glow ? 3 + rnd() * 4 : 0.8 + rnd() * 1.8;
    g.fillStyle = col(o.speck, 0.8 + rnd() * 0.4);
    g.beginPath();
    if (o.glow) { g.moveTo(x, y - r * 1.4); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r, y); g.closePath(); }
    else g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    if (o.glow || o.metal) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x - r * 0.3, y - r * 0.6, Math.max(1, r * 0.4), Math.max(1, r * 0.4)); }
  }
  for (let i = 0; i < dirt * 2; i++) {
    const cx = 8 + rnd() * 52, cy = 8 + rnd() * 46, rr = 7 + rnd() * 6, M = 6;
    g.beginPath();
    for (let q = 0; q < M; q++) { const a = (q / M) * Math.PI * 2, d = rr * (0.7 + rnd() * 0.4); q ? g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85) : g.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85); }
    g.closePath();
    const sh = 0.75 + rnd() * 0.4;
    g.fillStyle = `rgb(${138 * sh | 0},${130 * sh | 0},${120 * sh | 0})`; g.fill();
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.stroke();
  }
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.5;
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  const url = c.toDataURL();
  lumpCache.set(key, url);
  return url;
}
let oreKey = '', oreCount = 0, oreNode = -1;
// 이 광맥에서 떼어 낸 덩이들: 크기는 무게에 비례(세제곱근), 떼어 낸 차례대로
function oreRow(v) {
  const got = v.face.lumps.map((L, i) => [L, i]).filter(([L]) => L.t === 1).sort((a, b) => (a[0].at || 0) - (b[0].at || 0));
  const key = `${v.id}:${got.length}`;
  if (key === oreKey) return;
  const grew = v.id === oreNode && got.length > oreCount;
  oreKey = key; oreNode = v.id; oreCount = got.length;
  const max = 16, shown = got.slice(-max);
  $('digOre').innerHTML = got.length
    ? (got.length > max ? `<span class="more">+${got.length - max}</span>` : '') + shown.map(([L, i], k) => {
      const sz = Math.round(30 * Math.cbrt(Math.max(0.1, L.w)));
      return `<img src="${lumpImg(v.type, v.id * 7 + i, L.p == null ? 1 : L.p)}" alt="" title="${L.w}kg${L.p ? ` · 순도 ${Math.round(L.p * 100)}%` : ''}" style="width:${sz}px;height:${Math.round(sz * 0.88)}px" class="${grew && k === shown.length - 1 ? 'new' : ''}">`;
    }).join('')
    : '';
}

// ---- 채굴 화면 띠 ----
let digKey = '';
function digUI() {
  const v = S.digView(state);
  const el = $('dig');
  const on = !!v && !panel;
  if (on !== !el.hidden) { el.hidden = !on; document.body.classList.toggle('digging', on); if (!on) { aimPt = null; toolPt = null; hold = null; } }
  if (on) document.body.style.setProperty('--digh', `${el.offsetHeight + 14}px`);
  if (!on) { digKey = ''; return; }
  if (v.quarry) { quarryUI(v); return; }
  oreRow(v);
  const key = `${v.id}:${v.taken}:${touchOn}:${tool}`;
  if (key !== digKey) {
    digKey = key;
    const it = ITEMS[ORES[v.type].item];
    $('digName').innerHTML = `${dot(ORES[v.type].item)}${it.name} 광맥 <small>(${HOSTS[v.face.host].name})</small> · 원석 ${v.taken}/${v.total}kg`;
    $('digHint').textContent = tool === 'pick'
      ? (touchOn ? '' : '⛏ 눌렀다 놓기 · 힘이 밝은 띠에 있을 때 놓으면 제일 잘 깨진다 · 1·2 연장 · Esc 나가기')
      : (touchOn ? '정: 누르고 있으면 망치로 두드린다 · 원석 덩이 둘레를 깎아 드러내자' : '정: 누르고 있으면 망치로 두드린다 · 원석 덩이 둘레를 깎아 드러내자 · 1·2 연장 · 휠 확대');
  }
  const g = $('gauge'), fill = $('gfill');
  if (tool === 'pick') {
    $('glabel').textContent = '힘';
    const pw = hold && hold.kind === 'strike' ? powerNow() : 0;
    fill.style.width = `${pw * 100}%`;
    pickGauge(g, pw);
  } else {
    // 겨눈 곳 가까이 박힌 원석 덩이가 얼마나 드러났나
    let ex = 0;
    if (aimPt) for (const L of v.face.lumps) if (!L.t && Math.hypot(L.x - aimPt.x, L.y - aimPt.y) < L.r + 0.06) ex = Math.max(ex, S.lumpExposure(v.face, L) / 0.75);
    $('glabel').textContent = '드러남';
    fill.style.width = `${Math.min(1, ex) * 100}%`;
    g.className = 'vein';
  }
}

// 힘 막대: 잘 먹히는 구간(숙련도 따라 넓어짐)을 밝은 띠로, 그 안이면 금빛·넘치면 붉게
function pickGauge(g, pw) {
  const sw = levelBonus(state.level).sweet, z = $('gzone');
  z.style.left = `${sw[0] * 100}%`; z.style.width = `${(sw[1] - sw[0]) * 100}%`;
  g.className = `pick ${pw > 0 && pw < PICK_MIN ? 'low' : S.inSweet(pw, sw) ? 'sweet' : pw > sw[1] ? 'over' : ''}`;
}
// 채석 띠: 무슨 돌을 뜨는지, 지금 단계, 진행 막대
function quarryUI(v) {
  const q = v.face.q, S0 = STONES[v.stone];
  const key = `q:${v.stone}:${q.phase}:${touchOn}:${tool}`;
  if (key !== digKey) {
    digKey = key;
    $('digOre').innerHTML = ''; oreKey = '';
    $('digName').innerHTML = `🪨 ${S0.name} ${BLOCKS[q.size].name} 뜨기 <small>(약 ${S.blockKg(v.stone, q.size)}kg)</small>`;
    $('digHint').textContent = q.phase === 'cut' ? '⛏ 먹줄 바깥(위·양옆)에 홈을 판다 · 안쪽을 치면 덩어리가 깨진다 · 약하게 치면 좁게 파인다'
      : q.phase === 'drill' ? '🔨 정을 먹줄 점에 대고 두드려 구멍을 뚫는다'
      : '🔨 쐐기를 돌아가며 고르게 두드린다 · 다 박히면 돌이 떨어진다';
  }
  const g = $('gauge'), fill = $('gfill');
  if (tool === 'pick' && q.phase === 'cut') {
    const pw = hold && hold.kind === 'strike' ? powerNow() : 0;
    $('glabel').textContent = '힘';
    fill.style.width = `${pw * 100}%`;
    pickGauge(g, pw);
    return;
  }
  const prog = q.phase === 'cut' ? S.channelProgress(v.face).min : q.phase === 'drill' ? q.holes.reduce((a, h) => a + h.d / QUARRY.holeDepth, 0) / q.holes.length : q.wedges.reduce((a, w) => a + w.k, 0) / q.wedges.length;
  $('glabel').textContent = q.phase === 'cut' ? '홈' : q.phase === 'drill' ? '구멍' : '쐐기';
  fill.style.width = `${Math.min(1, prog) * 100}%`;
  g.className = 'vein';
}

// ---- 장소 ----
function interact() {
  const st = S.nearStation(state);
  if (!st) { if (S.nearLog(state)) loadNearLog(); else if (sledNear(state)) { sledToggle(); hudKey = ''; } return; }
  stopDig();
  target = walkTo = null;
  if (st.type === 'up') { sfx.ok(); S.goVillage(state); toast('마을로 올라왔다'); save(); return; }
  if (st.type === 'down') { S.descend(state); sfx.descend(); toast(`광산 ${state.floor}층`); save(); return; }
  if (st.type === 'chest') {
    const r = S.openChest(state, st);
    if (!r.ok) return;
    scene.interact();
    sfx.coin(); sfx.gem();
    floatText(`+💰${r.money}`, st.x, st.z, '#ffe040', true);
    toast(`보물상자! 💰${r.money}${Object.keys(r.items).length ? ` · ${itemsText(r.items)}` : ''}`, 2600);
    onLevelUp(r.levelUp);
    save();
    return;
  }
  sfx.ok();
  scene.interact();
  if (st.type === 'bed') bedKey = st.key;
  openPanel(['furnace', 'hearth', 'anvil'].includes(st.type) ? 'forge' : st.type);
}
let bedKey = null;
// 손 닿는 썰매 (잡고 있거나 가까이 있음)
const sledNear = (s) => !!(s.sled && s.where === 'village' && (s.sled.held || Math.hypot(s.sled.x - s.player.x, s.sled.z - s.player.z) <= SLED.grab));
// 통나무 토막을 썰매에 싣는다 (E)
function loadNearLog() {
  const L = S.nearLog(state);
  if (!L) return;
  const r = S.loadLog(state, L.id);
  const msg = { stone: '썰매에 돌이 실려 있다 — 먼저 팔거나 집터에 부리자', sledfar: '썰매가 멀다 — 썰매를 끌고(G) 토막 곁으로 오자', heavy: `썰매가 너무 무거워진다 (혼자 ${S.haulCap(state)}kg까지)`, far: '조금 더 다가서자' };
  if (!r.ok) { sfx.no(); toast(msg[r.why] || '실을 수 없다', 2400); return; }
  scene.interact(); sfx.thud();
  toast(`토막을 실었다 · 썰매 ${r.sled.logs.length}토막 ${r.sled.w}kg`, 1800);
  hudKey = '';
  save();
}

// 원석 덩이 목록: 광석별로 묶어 순도 높은 것부터
function lumpList(s, shop) {
  return [...new Set(s.ores.map((L) => L.item))].map((k) => {
    const list = s.ores.filter((L) => L.item === k).sort((a, b) => b.p - a.p);
    const it = ITEMS[k], sum = list.reduce((a, L) => a + S.lumpValue(L), 0);
    return `<div class="kind">${dot(k)}<b>${it.name}</b> <small>${list.length}덩이 · 광물 ${S.oreKg(s, k)}kg · kg당 💰${it.value}</small>${shop ? `<button data-sellkind="${k}">${it.name} 모두 💰${sum}</button>` : ''}</div>` +
      list.map((L) => `<div class="row lump"><img src="${lumpImg(k, L.id, L.p)}" alt="" style="width:${Math.round(26 * Math.cbrt(L.w))}px">
        <span class="grow">${L.p >= 1 ? `결정 ${L.w}kg` : `덩이 ${L.w}kg <span class="pv"><span class="purity"><i style="width:${Math.round(L.p * 100)}%;background:${hex(ORES[k].speck)}"></i></span>순도 ${Math.round(L.p * 100)}%</span>
        <br><small>${it.name} ${S.kg1(S.pure(L))}kg · 잡석 ${S.kg1(L.w - S.pure(L))}kg</small>`}</span>
        ${shop ? `<button data-sell="${L.id}">💰${S.lumpValue(L)}</button>` : `<small>💰${S.lumpValue(L)}</small>`}</div>`).join('');
  }).join('');
}
// 썰매 짐 이름
const cargoName = (sl) => (sl.kind === 'logs' ? `통나무 ${sl.logs.length}토막` : STONES[sl.stone].name);
// 생활 숙련 줄
function skillRows(s) {
  return Object.entries(SKILLS).map(([k, name]) => {
    const K = s.skills[k], b = S.skillOf(s, k);
    return `<div class="row"><span class="grow">${{ fell: '🪓', carp: '🔨', smith: '⚒' }[k]} ${name} <b>${K.lv}</b>레벨 <span class="purity"><i style="width:${Math.round((K.xp / skillNeed(K.lv)) * 100)}%;background:#c8a060"></i></span><br>
      <small>${k === 'fell' ? `도끼 힘 ×${b.power.toFixed(2)} · 톱 ×${b.saw.toFixed(2)}` : k === 'smith' ? `망치 ×${b.power.toFixed(2)} · 풀무 ×${b.work.toFixed(2)}` : `일손 ×${b.work.toFixed(2)}`} · 박자 너그러움 ${b.zone.toFixed(2)}초</small></span></div>`;
  }).join('');
}
// 대장간: 도끼·톱·자귀
function smithWood(s) {
  const ax = S.axeOf(s), na = S.nextAxe(s);
  return `<div class="row"><span class="grow">${na ? `🪓 <b>${na.name}</b> 힘 ${na.power}${ax ? ` <small>(지금 ${ax.name})</small>` : ''} · <span style="color:${s.level >= na.need ? '#a8d890' : '#e89070'}">숙련도 ${na.need} 이상</span><br><small>${costText(na.cost)}</small>` : `🪓 ${ax.name} — 최고 도끼`}</span>
      ${na ? `<button id="buyAxe" ${S.afford(s, na.cost) && s.level >= na.need ? '' : 'disabled'}>${ax ? '바꾸기' : '사기'}</button>` : ''}</div>` +
    Object.entries(TOOLS).map(([k, T]) => `<div class="row"><span class="grow">${k === 'saw' ? '🪚' : '🪓'} <b>${T.name}</b> <small>${k === 'saw' ? '누운 나무를 토막 낸다' : '통나무를 깎아 기둥을 다듬는다'} · ${costText(T.cost)}</small></span>
      ${s.tools[k] ? '<small>있음</small>' : `<button data-tool="${k}" ${S.afford(s, T.cost) ? '' : 'disabled'}>사기</button>`}</div>`).join('');
}
// 대장간 마당: 쇠부리(제련)·단조(벼리기)
function forgePanel(s) {
  const close = '<button class="big" data-close>닫기</button>';
  const have = Object.entries(METALS).filter(([k]) => s.metal[k] > 0).map(([k, M]) => `${M.name} ${s.metal[k]}kg`);
  const stock = `<p>숯 ${s.charcoal}kg${have.length ? ` · ${have.join(' · ')}` : ''}</p>`;
  if (s.work) {
    const w = s.work;
    const what = w.kind === 'smelt' ? `${METALS[w.metal].name} 쇠부리 ${Math.round((w.prog / w.need) * 100)}%` : `${RECIPES[w.key].name} 벼리기 ${Math.round((w.prog / w.work) * 100)}%`;
    return `<h2>대장간 마당</h2>${stock}<div class="row"><span class="grow"><b>${what}</b></span><button id="abandon" class="danger">그만두기</button></div><div class="foot">${close}</div>`;
  }
  const smelt = Object.entries(METALS).map(([k, M]) => {
    const P = S.smeltPlan(s, k);
    if (!P.take.length) return '';
    const ok = s.charcoal >= P.char && s.money >= SMITHY.fee;
    return `<div class="row"><span class="grow">${dot(M.ore)}${ITEMS[M.ore].name} ${P.w}kg → <b>${M.name} ${P.out}kg</b><br><small>숯 ${P.char}kg${s.charcoal < P.char ? ' <b style="color:#ff9070">모자람</b>' : ''}</small></span><button data-smelt="${k}" ${ok ? '' : 'disabled'}>불 넣기 💰${SMITHY.fee}</button></div>`;
  }).join('') || '<div class="row"><span class="grow"><small>녹일 광석이 없다</small></span></div>';
  const forge = Object.entries(RECIPES).map(([k, R]) => {
    const c = S.canForge(s, k);
    const need = Object.entries(R.metal).map(([m, kg]) => `${METALS[m].name} ${kg}kg`).join(' · ');
    const note = R.gives ? (c.why === 'have' ? '있음' : c.why === 'weak' ? `숙련 ${c.need}` : '내 연장') : `💰${R.sell}`;
    return `<div class="row"><span class="grow"><b>${R.name}</b> <small>${need} · ${note}</small></span><button data-forge="${k}" ${c.ok ? '' : 'disabled'}>벼리기 💰${SMITHY.fee}</button></div>`;
  }).join('');
  return `<h2>대장간 마당</h2>${stock}
    <h3>쇠부리</h3>${smelt}
    <h3>벼리기</h3>${forge}
    ${hint(`<b>쇠부리</b>: 가마 곁에서 박자 맞춰 풀무질해 불을 띠 안에 둔다. 모자라면 안 녹고 넘치면 쇠가 탄다. 광물 kg의 구리 35%·쇠 60%·금 90%가 남는다.<br><b>벼리기</b>: 화덕에서 노랗게 달궈 모루에서 친다. 검붉게 식은 쇠를 치면 금이 간다.<br>마당을 한 번 빌리는 값 💰${SMITHY.fee}`)}
    <div class="foot">${close}</div>`;
}
// 숯가마: 통나무 썰매 부리기 → 불 지피기 → 하룻밤 → 숯
function kilnPanel(s) {
  const k = s.kiln, close = '<button class="big" data-close>닫기</button>';
  const lit = k && k.lit != null, ready = S.kilnReady(s);
  const sled = s.sled && s.sled.kind === 'logs' ? `<div class="row"><span class="grow">🛷 ${cargoName(s.sled)} ${s.sled.w}kg${S.sledAtKiln(s) ? '' : ' <small style="color:#ff9070">(가마 곁까지 끌고 오자)</small>'}</span><button id="loadKiln" ${S.sledAtKiln(s) && !lit ? '' : 'disabled'}>가마에 쌓기</button></div>` : '';
  const state = !k ? '비었다' : ready ? `숯이 다 됐다 — ${S.kilnYield(s)}kg` : lit ? `타는 중 (나무 ${k.kg}kg) — 자고 오면 숯이 된다` : `나무 ${k.kg}kg 쌓음 (최대 ${KILN.cap}kg)`;
  return `<h2>숯가마</h2><p>가진 숯 ${s.charcoal}kg</p>
    <div class="row"><span class="grow">가마: <b>${state}</b></span>${ready ? '<button id="takeChar">숯 꺼내기</button>' : `<button id="lightKiln" ${k && k.kg && !lit ? '' : 'disabled'}>불 지피기</button>`}</div>
    ${sled}${hint(`통나무를 썰매째 끌고 와 쌓고 불을 지핀다. 하룻밤 자고 오면 숯이 된다(나무 무게의 ${Math.round(KILN.yield * 100)}%). 쇠부리·화덕에 쓴다.`)}<div class="foot">${close}</div>`;
}
// 집터: 사기 → 단계별 재료·일 → 다 지으면 내 집 (잠·밥·광)
function plotPanel(s) {
  const h = s.house;
  const close = '<button class="big" data-close>닫기</button>';
  if (!h) {
    return `<h2>집터</h2>
      <div class="row"><span class="grow">다 지으면: 방세 없음 · 부엌 밥 💰${FOOD.own.price} · 광(원석 보관)</span></div>
      ${hint('사면 내 손으로 초가 두 칸 집을 짓는다: 터 다지기 → 기단·주춧돌 → 기둥 다듬기 → 기둥·보 세우기 → 서까래·이엉 → 흙벽. 돌은 채석장(동쪽)에서, 통나무는 남문 밖 숲에서 썰매로 날라 온다.')}
      <div class="foot"><button class="big" id="buyPlot" ${s.money >= HOUSE.price ? '' : 'disabled'}>집터 사기 💰${HOUSE.price}</button>${close}</div>`;
  }
  const sled = s.sled ? `<div class="row"><span class="grow">🛷 ${cargoName(s.sled)} ${s.sled.w}kg${S.sledAtPlot(s) ? '' : ' <small style="color:#ff9070">(썰매를 집터 곁까지 끌고 오자)</small>'}</span><button id="deliver" ${S.sledAtPlot(s) ? '' : 'disabled'}>부리기</button></div>` : '';
  const mats = h.mats;
  const pile = `<small>쌓인 재료: 돌 ${mats.stone}kg · 통나무 ${mats.logs.length}토막 · 볏짚 ${mats.thatch} · 진흙 ${mats.clay}</small>`;
  if (h.done) {
    const F = S.homeMeal(s);
    return `<h2>내 집 <small>${s.day}일째</small></h2><p>기력 ${Math.floor(s.stamina)} / ${S.maxStamina(s)} · 방세 없음, 등잔 기름 💰${S.livingCost(s)}</p>
      <div class="row"><span class="grow">🍚 ${F.name} <small>배 +${F.full} (지금 ${Math.round(s.full)})</small></span><button id="eatHome" ${s.money >= F.price && s.full < 100 ? '' : 'disabled'}>먹기 💰${F.price}</button></div>
      <div class="row"><span class="grow">광 <small>원석 ${s.store.length}덩이 보관</small></span><button id="storeAll" ${s.ores.length ? '' : 'disabled'}>가방 원석 넣기</button></div>
      ${s.store.map((L) => `<div class="row lump">${dot(L.item)}<span class="grow">${ITEMS[L.item].name} ${L.w}kg <small>순도 ${Math.round(L.p * 100)}%</small></span><button data-take="${L.id}">꺼내기</button></div>`).join('')}
      ${skillRows(s)}
      <div class="foot"><button class="big" id="sleep">자고 일어나기</button>${close}</div>`;
  }
  const st = S.houseStage(s), miss = missing(h, st);
  const steps = HOUSE.stages.map((q, i) => `<span style="color:${i < h.stage ? '#a8d890' : i === h.stage ? '#e8c880' : '#7a6a50'}">${i < h.stage ? '✔' : i === h.stage ? '▶' : '·'} ${q.name}</span>`).join('<br>');
  const need = Object.entries(st.need).map(([k, v]) => `${MAT_NAME[k]} ${v}${miss[k] ? ` <b style="color:#ff9070">(${miss[k]} 모자람)</b>` : ' ✔'}`).join('<br>') || '재료 없이 맨손·달구로';
  const toolOk = !st.tool || s.tools[st.tool];
  const prog = h.started ? h.prog.reduce((a, v) => a + Math.min(v, st.work), 0) / (h.prog.length * st.work) : 0;
  return `<h2>집터 <small>${h.stage + 1}/${HOUSE.stages.length}단계</small></h2>
    <div class="row"><span class="grow"><small>${steps}</small></span></div>
    <div class="row"><span class="grow"><b>${st.name}</b> — ${{ rhythm: '박자 맞춰 Space', swing: '누르고 있다가 알맞은 힘에 놓기', heave: '누르고 버티기 (오래 버티면 놓친다)' }[st.how]}<br>
      <small>${h.started ? `일 ${Math.round(prog * 100)}% — 빛나는 자리마다 ${st.verb}` : need}</small>
      ${toolOk ? '' : `<br><small style="color:#ff9070">${TOOLS[st.tool].name}가 있어야 한다 (대장간)</small>`}</span></div>
    ${sled}
    <div class="row"><span class="grow">${pile}</span></div>
    ${hint('볏짚·진흙은 상점에서 사면 집터로 날라 준다. 돌·통나무는 썰매째 끌고 와 부린다.')}
    <div class="foot">${close}</div>`;
}
// 내 정보 창: 상태·숙련·가방·설정
const pct = (a, b) => `<div class="meter"><i style="width:${Math.max(0, Math.min(100, (a / b) * 100))}%"></i></div>`;
const stat = (name, val, sub = '', meter = '') => `<div class="stat"><span>${name}</span><b>${val}</b>${meter}${sub ? `<small>${sub}</small>` : ''}</div>`;
function menuPanel(s) {
  const tabs = [['stat', '상태'], ['skill', '숙련'], ['bag', '가방'], ['opt', '설정']];
  let h = `<div class="tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${menuTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  if (menuTab === 'stat') {
    const pk = S.pickOf(s), bg = S.bagOf(s), ax = S.axeOf(s), sm = S.maxStamina(s), st = s.stats;
    h += stat('⚡ 기력', `${Math.floor(s.stamina)} / ${sm}`, '', pct(s.stamina, sm)) +
      stat('🍚 배', `${Math.round(s.full)} / 100`, s.full < HUNGER.weak ? '<span style="color:#ff9070">배고프다 — 연장 힘이 빠진다</span>' : '', pct(s.full, 100)) +
      stat('💰 돈', `${s.money}`, s.debt ? `<span style="color:#ff9070">빚 💰${s.debt} · 하루 이자 ${Math.round(DEBT_RATE * 100)}%</span>` : '') +
      stat('📅 날짜', `${s.day}일째`, s.house && s.house.done ? '내 집에서 산다 — 방세 없음' : `오늘 밤 살림값 💰${S.livingCost(s)}`) +
      '<h3>연장</h3>' +
      stat(`⛏ ${pk.name}`, `힘 ${pk.power}`, `등급 ${pk.tier}${S.nextPick(s) ? ` · 다음: ${S.nextPick(s).name} (숙련도 ${S.nextPick(s).need})` : ' · 최고 단계'}`) +
      stat(`🎒 ${bg.name}`, `${S.bagCount(s)} / ${bg.size}kg`, '', pct(S.bagCount(s), bg.size)) +
      stat('🪓 도끼', ax ? ax.name : '<span style="color:var(--dim)">없음</span>') +
      `<div class="chips"><span>톱 ${s.tools.saw ? '있음' : '없음'}</span><span>자귀 ${s.tools.adze ? '있음' : '없음'}</span><span>🍙 주먹밥 ${s.rice}</span>${s.charcoal ? `<span>숯 ${s.charcoal}kg</span>` : ''}</div>` +
      '<h3>기록</h3>' +
      `<div class="chips"><span>최고 ${s.deepest}층</span><span>캔 덩이 ${st.mined}</span><span>곡괭이질 ${st.swings}</span><span>번 돈 💰${st.earned}</span><span>상자 ${st.chests}</span><span>의뢰 ${st.orders}</span><span>벤 나무 ${st.trees || 0}</span><span>집 ${s.house ? (s.house.done ? '다 지음' : '짓는 중') : '없음'}</span></div>`;
  } else if (menuTab === 'skill') {
    const b = levelBonus(s.level), n = levelBonus(s.level + 1), need = xpNeed(s.level);
    const up = (a, c, f = (x) => x, better = 1) => (Math.abs(c - a) > 1e-9 && Math.sign(c - a) === better ? ` <span class="up">→ ${f(c)}</span>` : '');
    const p100 = (x) => `${Math.round(x * 100)}%`;
    h += stat('⛏ 광부 숙련', `Lv ${s.level}`, `경험치 ${s.xp} / ${need} · 캐고 의뢰를 하면 오른다`, pct(s.xp, need)) +
      stat('기력 최대', `${b.stamina}${up(b.stamina, n.stamina)}`) +
      stat('곡괭이 팔 힘', `${p100(b.arm)}${up(b.arm, n.arm, p100)}`, '광맥에 금이 나는 빠르기') +
      stat('정 솜씨', `${p100(b.chisel)}${up(b.chisel, n.chisel, p100)}`, '한 번에 깎아내는 양') +
      stat('팔 떨림', `×${b.sway.toFixed(2)}${up(b.sway, n.sway, (x) => '×' + x.toFixed(2), -1)}`, '낮을수록 겨눈 곳이 덜 흔들린다') +
      stat('빗나감', `${(b.scatter * 100).toFixed(1)}cm${up(b.scatter, n.scatter, (x) => (x * 100).toFixed(1) + 'cm', -1)}`) +
      stat('손놀림', `${p100(b.ctrl)}${up(b.ctrl, n.ctrl, p100)}`, '연장 끝이 겨눈 곳을 따라가는 빠르기') +
      stat('잘 먹히는 힘', `${p100(b.sweet[0])}~${p100(b.sweet[1])}`, `힘 차는 시간 ${b.fill.toFixed(2)}초`) +
      '<h3>생활 숙련</h3>' + skillRows(s);
  } else if (menuTab === 'bag') {
    const bg = S.bagOf(s);
    h += stat(`🎒 ${bg.name}`, `${S.bagCount(s)} / ${bg.size}kg`, '', pct(S.bagCount(s), bg.size)) +
      (s.ores.length ? lumpList(s, false) : '<div class="row"><span class="grow">원석이 없다.</span></div>') +
      (s.charcoal || s.rice || Object.values(s.metal).some((v) => v > 0) || Object.values(s.goods).some((v) => v) ? '<h3>그 밖의 짐</h3><div class="chips">' +
        (s.rice ? `<span>🍙 주먹밥 ${s.rice}</span>` : '') + (s.charcoal ? `<span>▪ 숯 ${s.charcoal}kg</span>` : '') +
        Object.entries(s.metal).filter(([, v]) => v > 0).map(([k, v]) => `<span>${METALS[k].name} ${v}kg</span>`).join('') +
        Object.entries(s.goods).filter(([, v]) => v).map(([k, v]) => `<span>⚒ ${RECIPES[k].name} ${v}</span>`).join('') + '</div>' : '') +
      (s.store.length ? `<h3>집 광</h3><div class="chips"><span>원석 ${s.store.length}덩이 · ${Math.round(s.store.reduce((a, L) => a + L.w, 0) * 10) / 10}kg</span></div>` : '');
  } else {
    const armed = Date.now() - resetArmed < 4000;
    const seg = (key, list) => `<div class="seg">${list.map(([v, n]) => `<button data-${key}="${v}" class="${opt[key] === v ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    h += `<div class="row"><span class="grow">소리</span><button id="optMute">${isMuted() ? '🔇 꺼짐' : '🔊 켜짐'}</button></div>
      <div class="row"><span class="grow">조작판 높이<br><small>휴대폰: 막대·⛏ 버튼 자리</small></span>${seg('lift', [['low', '낮게'], ['mid', '보통'], ['high', '높게']])}</div>
      <div class="row"><span class="grow">게임 초기화<br><small>돈·가방·곡괭이·숙련도·광산 기록이 모두 지워진다</small></span>
        <button id="optReset" class="danger">${armed ? '정말? 한 번 더 누르기' : '처음부터 하기'}</button></div>`;
  }
  return h + `<div class="foot"><button class="big" data-close>닫기</button></div>`;
}
function closePanel() { panel = null; $('panel').hidden = true; document.body.classList.remove('paneled'); }
function openPanel(type) { panel = type; keys.clear(); actionUp(); renderPanel(); }

function renderPanel() {
  const p = $('panel');
  document.body.classList.toggle('paneled', !!panel);   // 패널이 열리면 터치 조작판을 가린다
  if (!panel) { p.hidden = true; return; }
  p.hidden = false;
  const s = state;
  let html = '';
  if (panel === 'shop') {
    const total = s.ores.reduce((a, L) => a + S.lumpValue(L), 0);
    html = `<h2>광물 상점</h2>${hint('덩이마다 순도(광물 비율)만큼 값을 쳐 준다. 붙은 잡석은 값이 없다. 곡괭이·의뢰에 쓸 것은 남겨 두자.')}` +
      (s.ores.length ? lumpList(s, true) : '<div class="row"><span class="grow">가방이 비었다.</span></div>') +
      `<div class="row"><span class="grow">🍙 ${FOOD.rice.name} <small>배 +${FOOD.rice.full} · 들고 다니다 아무 데서나 먹는다 (${s.rice}/${HUNGER.carry})</small></span><button id="buyRice" ${s.money >= FOOD.rice.price && s.rice < HUNGER.carry ? '' : 'disabled'}>사기 💰${FOOD.rice.price}</button></div>` +
      Object.entries(s.goods).filter(([, n]) => n).map(([k, n]) => `<div class="row"><span class="grow">⚒ ${RECIPES[k].name} ${n}개 <small>손수 벼린 것 · 하나 💰${RECIPES[k].sell}</small></span><button data-goods="${k}">팔기 💰${n * RECIPES[k].sell}</button></div>`).join('') +
      (s.house && !s.house.done ? Object.entries(SUPPLY).map(([k, U]) => `<div class="row"><span class="grow">${U.name} ${U.pack} <small>집터로 날라 준다 · 집터에 ${s.house.mats[k] || 0}</small></span><button data-supply="${k}" ${s.money >= U.price * U.pack ? '' : 'disabled'}>사기 💰${U.price * U.pack}</button></div>`).join('') : '') +
      `<div class="foot"><button class="big" id="sellAll" ${s.ores.length ? '' : 'disabled'}>전부 팔기 💰${total}</button><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'menu') {
    html = menuPanel(s);
  } else if (panel === 'smith') {
    const np = S.nextPick(s), nb = S.nextBag(s);
    const pk = S.pickOf(s);
    html = `<h2>대장간</h2><p>지금: <b>${pk.name}</b> (등급 ${pk.tier}, 힘 ${pk.power}) · <b>${S.bagOf(s).name}</b> (${S.bagOf(s).size}칸)</p>` +
      `<div class="row"><span class="grow">${np ? `<b>${np.name}</b> 등급 ${np.tier}, 힘 ${np.power} · <span style="color:${s.level >= np.need ? '#a8d890' : '#e89070'}">숙련도 ${np.need} 이상이 들 수 있다</span><br><small>${costText(np.cost)}</small>` : '곡괭이는 최고 단계'}</span>
        ${np ? `<button id="upPick" ${S.afford(s, np.cost) && s.level >= np.need ? '' : 'disabled'}>만들기</button>` : ''}</div>` +
      `<div class="row"><span class="grow">${nb ? `<b>${nb.name}</b> ${nb.size}kg<br><small>${costText(nb.cost)}</small>` : '가방은 최고 단계'}</span>
        ${nb ? `<button id="upBag" ${S.afford(s, nb.cost) ? '' : 'disabled'}>사기</button>` : ''}</div>` +
      smithWood(s) +
      hint('쇠가 있으면 마당 화덕·모루(대장간 앞)에서 손수 벼려 품삯을 아낀다. 쇠는 쇠부리 가마에서 광석을 숯불에 녹여 얻는다.') +
      `<div class="foot"><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'home') {
    const cost = S.livingCost(s), F = S.homeMeal(s);
    html = `<h2>우리 집 <small>${s.day}일째</small></h2><p>기력 ${Math.floor(s.stamina)} / ${S.maxStamina(s)}.</p>
      <div class="row"><span class="grow">🍚 ${F.name} <small>배 +${F.full} (지금 ${Math.round(s.full)})</small></span><button id="eatHome" ${s.money >= F.price && s.full < 100 ? '' : 'disabled'}>먹기 💰${F.price}</button></div>
      <div class="row"><span class="grow">오늘 밤 살림값<br><small>방세 💰${LIVING.rent} · 등잔 기름 💰${LIVING.oil}</small></span><b style="color:${s.money >= cost ? '#e8dcc0' : '#ff9070'}">💰${cost}</b></div>
      ${s.debt ? `<div class="row"><span class="grow">빚 <small>(하루 이자 ${Math.round(DEBT_RATE * 100)}%)</small></span><b style="color:#ff9070">💰${s.debt}</b></div>` : ''}
      ${S.restK(s) < 1 ? `<p style="color:#ff9070">배가 고프다 — 이대로 자면 기력이 ${Math.round(S.restK(s) * 100)}%만 찬다</p>` : ''}
      <p><small>숙련도 ${s.level}레벨 · 캔 덩이 ${s.stats.mined} · 연 상자 ${s.stats.chests} · 의뢰 ${s.stats.orders} · 벤 나무 ${s.stats.trees || 0}</small></p>
      ${skillRows(s)}
      <div class="foot"><button class="big" id="sleep">자고 일어나기</button><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'bed') {
    const S0 = STONES[bedKey], cap = S.haulCap(s);
    html = `<h2>${S0.name} 채석 면</h2><p>kg당 💰${S0.value}</p>${hint(`${S0.soft ? '무른 돌: ⛏ 곡괭이로 덩어리 위·양옆 먹줄 바깥에 홈을 파고, 바닥 쐐기를 🔨 망치로 고르게 박아 떼어 낸다.' : '단단한 돌: 🔨 정으로 먹줄을 따라 구멍을 뚫고, 구멍마다 쐐기를 고르게 박아 쪼갠다.'} 떼어 낸 돌은 썰매로 끌어 마을 석재 마당에 판다.`)}` +
      (s.level < S0.need ? `<p style="color:#ff9070">숙련도 ${S0.need} 이상이라야 뜰 줄 안다</p>` : '') +
      (s.sled ? '<p style="color:#ff9070">썰매에 이미 돌이 있다 — 먼저 석재 마당에 팔자</p>' : '') +
      BLOCKS.map((B, i) => {
        const kg = S.blockKg(bedKey, i), ok = kg <= cap && s.level >= S0.need && !s.sled;
        return `<div class="row"><span class="grow"><b>${B.name}</b> ${Math.round(B.w * 100)}×${Math.round(B.h * 100)}×${Math.round(B.d * 100)}cm · 약 ${kg}kg<br><small>💰${Math.round(kg * S0.value)} · ${kg <= cap ? `썰매 빠르기 ${Math.round(Math.max(0.12, 0.75 * (1 - 0.85 * kg / cap)) / 0.75 * 100)}%` : `<span style="color:#ff9070">혼자 못 끈다 (지금 ${cap}kg까지)</span>`}</small></span><button data-quarry="${i}" ${ok ? '' : 'disabled'}>뜨기</button></div>`;
      }).join('') +
      `<div class="foot"><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'mason') {
    const sl = s.sled, st = s.stations.find((q) => q.type === 'mason');
    const near = sl && Math.hypot(sl.x - st.x, sl.z - st.z) <= st.r + 2.7;
    html = `<h2>석재·목재 마당</h2>${hint('채석장(동쪽 문 밖)에서 뜬 돌이나 숲(남문 밖)에서 켠 통나무를 썰매째 끌고 오면 무게만큼 사 준다. 밑동이 쪼개진 토막은 값이 적다.')}` +
      (sl ? `<div class="row"><span class="grow">🛷 <b>${cargoName(sl)}</b> ${sl.w}kg${near ? '' : ' <small style="color:#ff9070">(썰매가 마당에 없다 — 끌고 오자)</small>'}</span><button id="sellStone" ${near ? '' : 'disabled'}>팔기 💰${sl.value}</button></div>` : '<div class="row"><span class="grow">썰매가 비었다.</span></div>') +
      Object.values(STONES).map((S0) => `<div class="row"><span class="grow">${S0.name} <small>kg당 💰${S0.value}${s.level < S0.need ? ` · 숙련도 ${S0.need}` : ''}</small></span></div>`).join('') +
      Object.values(TREES).map((T) => `<div class="row"><span class="grow">${T.name} 통나무 <small>kg당 💰${T.value}</small></span></div>`).join('') +
      `<div class="foot"><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'mine') {
    html = `<h2>광산 입구 <small>최고 ${s.deepest}층</small></h2>${hint('깊을수록 귀한 광물이 나온다. 5층마다 승강기로 바로 갈 수 있다.')}` +
      S.checkpoints(s).map((f) => `<div class="row"><span class="grow">${f}층</span><button data-floor="${f}">내려가기</button></div>`).join('') +
      `<div class="foot"><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'forge') {
    html = forgePanel(s);
  } else if (panel === 'kiln') {
    html = kilnPanel(s);
  } else if (panel === 'plot') {
    html = plotPanel(s);
  } else if (panel === 'board') {
    html = `<h2>의뢰 게시판</h2>${hint('마을 사람들의 부탁. 상점보다 값을 더 쳐 주고 숙련도도 오른다.')}` +
      s.orders.map((o, i) => {
        const have = S.oreKg(s, o.item);
        return `<div class="row">${dot(o.item)}<span class="grow">${ITEMS[o.item].name} ${o.n}kg <small>(가진 것 ${have}kg)</small><br><small>보상 💰${o.reward} · 경험치 ${o.xp}</small></span>
          <button data-deliver="${i}" ${have >= o.n ? '' : 'disabled'}>건네기</button></div>`;
      }).join('') +
      `<div class="foot"><button id="reroll">새 의뢰 받기 💰${S.REROLL_COST}</button><button class="big" data-close>닫기</button></div>`;
  }
  p.innerHTML = `<button class="x" data-close aria-label="닫기">✕</button>${html}`;
  p.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closePanel));
  p.querySelectorAll('[data-sell]').forEach((b) => (b.onclick = () => {
    const r = S.sell(state, Number(b.dataset.sell));
    if (r.ok) { sfx.coin(); toast(`💰${r.gain} 벌었다`); }
    renderPanel();
  }));
  p.querySelectorAll('[data-sellkind]').forEach((b) => (b.onclick = () => {
    const r = S.sellAll(state, b.dataset.sellkind);
    if (r.ok) { sfx.coin(); toast(`💰${r.gain} 벌었다`); }
    renderPanel();
  }));
  p.querySelectorAll('[data-deliver]').forEach((b) => (b.onclick = () => {
    const r = S.deliver(state, Number(b.dataset.deliver));
    if (r.ok) { sfx.coin(); toast(`의뢰 완료! 💰${r.reward}`); onLevelUp(r.levelUp); } else toast(r.reason);
    renderPanel();
  }));
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('sellAll', () => { const r = S.sellAll(state); if (r.ok) { sfx.coin(); toast(`💰${r.gain} 벌었다`); } renderPanel(); });
  on('upPick', () => { const r = S.upgradePick(state); r.ok ? (sfx.ok(), toast(`${S.pickOf(state).name}을(를) 만들었다!`)) : toast(r.reason); renderPanel(); });
  on('upBag', () => { const r = S.upgradeBag(state); r.ok ? (sfx.ok(), toast(`${S.bagOf(state).name}을(를) 샀다!`)) : toast(r.reason); renderPanel(); });
  on('reroll', () => { const r = S.rerollOrders(state); r.ok ? sfx.ok() : toast(r.reason); renderPanel(); });
  p.querySelectorAll('[data-quarry]').forEach((b) => (b.onclick = () => { const k = bedKey, i = Number(b.dataset.quarry); closePanel(); startQuarry(k, i); }));
  on('sellStone', () => { const r = S.sellStone(state); if (r.ok) { sfx.coin(); toast(`돌을 팔았다 💰${r.gain}`); save(); } renderPanel(); });
  on('eatHome', () => { const r = S.eatHome(state); if (r.ok) { sfx.ok(); toast(`배가 부르다 (${Math.round(r.full)})`); } renderPanel(); });
  on('buyRice', () => { const r = S.buyRice(state); if (r.ok) sfx.coin(); renderPanel(); });
  on('optMute', () => { setMuted(!isMuted()); renderPanel(); });
  p.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { menuTab = b.dataset.tab; renderPanel(); p.scrollTop = 0; }));
  p.querySelectorAll('[data-lift]').forEach((b) => (b.onclick = () => { opt.lift = b.dataset.lift; saveOpt(); renderPanel(); }));
  p.querySelectorAll('[data-goods]').forEach((b) => (b.onclick = () => { const r = S.sellGoods(state, b.dataset.goods); if (r.ok) { sfx.coin(); toast(`${r.n}개 팔았다 💰${r.gain}`); save(); } renderPanel(); }));
  p.querySelectorAll('[data-smelt]').forEach((b) => (b.onclick = () => {
    const r = S.startSmelt(state, b.dataset.smelt);
    if (!r.ok) { toast({ char: `숯이 모자라다 (${r.need}kg) — 숯가마에서 굽자`, money: '가마 빌릴 돈이 없다', busy: '하던 일부터 끝내자', none: '넣을 광석이 없다' }[r.why] || '못 한다', 2600); return renderPanel(); }
    sfx.ok(); closePanel();
    toast(`${METALS[b.dataset.smelt].name} 쇠부리 — 가마 곁에서 풀무질(Space)로 불을 띠 안에 붙잡아 두자`, 4200);
    save();
  }));
  p.querySelectorAll('[data-forge]').forEach((b) => (b.onclick = () => {
    const r = S.startForge(state, b.dataset.forge);
    if (!r.ok) { toast({ metal: '쇠가 모자라다 — 먼저 쇠부리로 녹이자', money: '화덕 빌릴 돈이 없다', busy: '하던 일부터 끝내자', have: '이미 있다', weak: `숙련도 ${r.need} 이상이라야 다룬다` }[r.why] || '못 한다', 2600); return renderPanel(); }
    sfx.ok(); closePanel();
    toast(`${RECIPES[b.dataset.forge].name} 벼리기 — 화덕에서 풀무질로 달구고 모루에서 친다`, 4200);
    save();
  }));
  on('abandon', () => { const r = S.abandonWork(state); if (r.ok) toast(r.kind === 'forge' ? '벼리던 쇠를 도로 덩이로 두었다' : '가마를 껐다 — 녹이던 광석은 쇠똥이 됐다', 2600); save(); renderPanel(); });
  on('loadKiln', () => { const r = S.loadKiln(state); if (r.ok) { sfx.thud(); toast(`통나무를 가마에 쌓았다 (${r.kg}kg)`); hudKey = ''; save(); } else toast({ far: '썰매를 가마 곁까지 끌고 오자', nologs: '썰매에 통나무가 없다', lit: '불 지핀 가마에는 못 넣는다', full: `가마가 찬다 (${r.room}kg 더)` }[r.why]); renderPanel(); });
  on('lightKiln', () => { const r = S.lightKiln(state); if (r.ok) { sfx.creak(); toast('불을 지폈다 — 하룻밤 자고 오면 숯이 된다', 3000); save(); } renderPanel(); });
  on('takeChar', () => { const r = S.takeCharcoal(state); if (r.ok) { sfx.ok(); toast(`숯 ${r.kg}kg을 자루에 담았다`); save(); } renderPanel(); });
  on('buyAxe', () => { const r = S.buyAxe(state); r.ok ? (sfx.ok(), toast(`${S.axeOf(state).name}을(를) 샀다!`)) : toast(r.reason); renderPanel(); });
  p.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => { const r = S.buyTool(state, b.dataset.tool); r.ok ? (sfx.ok(), toast(`${TOOLS[b.dataset.tool].name}을(를) 샀다!`)) : toast(r.reason); renderPanel(); }));
  p.querySelectorAll('[data-supply]').forEach((b) => (b.onclick = () => { const r = S.buySupply(state, b.dataset.supply); r.ok ? (sfx.coin(), toast(`${SUPPLY[b.dataset.supply].name} ${SUPPLY[b.dataset.supply].pack}을(를) 집터로 날라 준다`)) : toast(r.reason); renderPanel(); }));
  on('buyPlot', () => { const r = S.buyPlot(state); if (r.ok) { sfx.coin(); sfx.gem(); toast('집터를 샀다! 터부터 다지자 — 말뚝 자리에서 Space', 3600); save(); } else toast(r.reason); renderPanel(); });
  on('deliver', () => { const r = S.deliverToPlot(state); if (r.ok) { sfx.thud(); toast(r.kind === 'logs' ? '통나무를 집터에 부렸다' : `돌 ${r.w}kg을 집터에 부렸다`); hudKey = ''; save(); } else toast(r.why === 'far' ? '썰매를 집터 곁까지 끌고 오자' : '집터가 없다'); renderPanel(); });
  on('storeAll', () => { const r = S.storeAll(state); r.ok ? (sfx.ok(), toast(`원석 ${r.n}덩이를 광에 넣었다`)) : toast('넣을 원석이 없다'); save(); renderPanel(); });
  p.querySelectorAll('[data-take]').forEach((b) => (b.onclick = () => { const r = S.takeStore(state, Number(b.dataset.take)); if (!r.ok) toast(r.reason || '꺼낼 수 없다'); renderPanel(); }));
  on('optReset', resetGame);
  on('sleep', () => {
    const r = S.rest(state);
    sfx.ok();
    toast(`${r.day}일째 아침 · 살림값 💰${r.paid}${r.hungry ? ` · 배고파 기력이 ${Math.round(r.rest * 100)}%만 찼다` : ''}${r.unpaid ? ` · 못 낸 ${r.unpaid}은 빚` : ''}${r.repaid ? ` · 빚 ${r.repaid} 갚음` : ''}${r.debt ? ` · 남은 빚 💰${r.debt}` : ''}`, 3200);
    save(); closePanel();
  });
  p.querySelectorAll('[data-floor]').forEach((b) => (b.onclick = () => {
    S.enterMine(state, Number(b.dataset.floor));
    sfx.descend();
    closePanel();
    toast(`광산 ${state.floor}층`);
    save();
  }));
}

// 주먹밥 꺼내 먹기 (F 또는 HUD 🍙)
function eatRice() {
  const r = S.eatRice(state);
  if (r.ok) { sfx.ok(); toast(`주먹밥을 먹었다 — 배 ${Math.round(r.full)}`); save(); }
  else toast(r.why === 'full' ? '배가 부르다' : '주먹밥이 없다 — 상점에서 산다');
}
$('rice').onclick = () => { unlock(); eatRice(); };
$('sled').onclick = () => { unlock(); sledToggle(); hudKey = ''; };
// ---- HUD ----
const STATION_VERB = { furnace: '쇠부리 가마', hearth: '화덕', anvil: '모루', kiln: '숯가마', plot: '집터', bed: '돌 뜨기', mason: '석재·목재 마당', mine: '광산으로', home: '집에 들어가기', shop: '상점 열기', smith: '대장간 열기', board: '의뢰 보기', up: '마을로 올라가기', down: '아래층으로', chest: '보물상자 열기' };
$('prompt').onclick = () => { unlock(); interact(); };
// 나가기: 이 버튼 위에서 새로 누른 것만 받는다 (채굴을 시작한 손가락이 떼어지며 눌리는 것 막기)
let stopArmed = false;
$('digStop').addEventListener('pointerdown', () => { stopArmed = performance.now() - digStartAt > 400; });
$('digStop').onclick = () => { if (!stopArmed) return; stopArmed = false; stopDig(); };
document.querySelectorAll('#tools button').forEach((b) => (b.onclick = () => { unlock(); setTool(b.dataset.tool); }));
let hudKey = '';
function hud() {
  const s = state;
  const near = panel || s.dig ? null : S.nearStation(s);
  const wt = panel || s.dig ? null : labor.target(), lg = near || panel || s.dig ? null : S.nearLog(s);
  const sn = !near && !lg && !panel && !s.dig && sledNear(s);
  const key = JSON.stringify([wt && wt.key, lg && lg.id, s.sled && s.sled.kind && (s.sled.logs || []).length, s.house && [s.house.stage, s.house.started, s.house.done], s.money, Math.floor(s.stamina), Math.ceil(s.full), s.rice, s.sled && [s.sled.held, s.sled.w], s.player.stuck, s.level, s.xp, s.day, s.debt, s.ores.length, S.bagCount(s), s.charcoal, s.metal, s.goods, s.kiln, !!s.work, s.pick, s.bag, s.where, s.floor, s.deepest, near && near.type, sn, touchOn]);
  if (key === hudKey) return;
  hudKey = key;
  $('place').textContent = s.where === 'village' ? '구름골 마을' : `광산 ${s.floor}층`;
  $('money').innerHTML = `💰 ${s.money}${s.debt ? ` <small style="color:#ff9070">빚 ${s.debt}</small>` : ''} <small>· ${s.day}일째</small>`;
  const sm = S.maxStamina(s);
  $('stamina').style.width = `${(s.stamina / sm) * 100}%`;
  $('stamina').classList.toggle('low', s.stamina < 20);
  $('staminaText').textContent = Math.floor(s.stamina);
  $('full').style.width = `${s.full}%`;
  $('full').classList.toggle('low', s.full < HUNGER.weak);
  const sl = s.sled;
  $('sled').hidden = !sl || s.where !== 'village';
  if (sl) $('sled').innerHTML = `🛷 ${cargoName(sl)} ${sl.w}kg <small>${sl.held ? '놓기' : '잡기'}${touchOn ? '' : '(G)'}</small>`;
  $('rice').textContent = `🍙${s.rice}`;
  $('rice').disabled = !s.rice;
  $('level').textContent = `Lv ${s.level}`;
  $('xp').style.width = `${(s.xp / xpNeed(s.level)) * 100}%`;
  $('bag').textContent = `🎒 ${S.bagCount(s)}/${S.bagOf(s).size}kg`;
  $('pick').textContent = `⛏️ ${S.pickOf(s).name}`;
  // 가방: 광석마다 덩이 수와 든 광물(순도만큼) — 누르면 덩이 하나하나를 본다
  const kinds = [...new Set(s.ores.map((L) => L.item))];
  $('inv').innerHTML = kinds.map((k) => `<div class="it" data-bag>${dot(k)}${ITEMS[k].name} ${s.ores.filter((L) => L.item === k).length}덩이 <b>${S.oreKg(s, k)}kg</b></div>`).join('') +
    (s.charcoal ? `<div class="it">▪ 숯 <b>${s.charcoal}kg</b></div>` : '') +
    Object.entries(s.metal).filter(([, v]) => v > 0).map(([k, v]) => `<div class="it"><span class="dot" style="background:${hex(METALS[k].color)}"></span>${METALS[k].name} <b>${v}kg</b></div>`).join('') +
    Object.entries(s.goods).filter(([, n]) => n).map(([k, n]) => `<div class="it">⚒ ${RECIPES[k].name} <b>${n}</b></div>`).join('');
  const pr = $('prompt');
  pr.hidden = !near && !lg && !wt && !sn;
  const verb = near && (near.type === 'plot' && s.house && s.house.done ? '내 집 들어가기' : STATION_VERB[near.type]);
  if (near && wt) pr.innerHTML = touchOn ? verb : `<kbd>Space</kbd>${labor.label(wt)} <kbd>E</kbd>${verb}`;
  else if (near) pr.innerHTML = touchOn ? verb : `<kbd>E</kbd>${verb}`;
  else if (lg) pr.innerHTML = touchOn ? '🛷 토막 싣기' : `${wt ? `<kbd>Space</kbd>${labor.label(wt)} ` : ''}<kbd>E</kbd>토막 싣기`;
  else if (wt) pr.innerHTML = touchOn ? `${labor.icon(wt)} ${labor.label(wt)}` : `<kbd>Space</kbd>${labor.label(wt)}${sn ? ` <kbd>E</kbd>썰매 ${s.sled.held ? '놓기' : '잡기'}` : ''}`;
  else if (sn) pr.innerHTML = `${touchOn ? '' : '<kbd>E</kbd>'}🛷 썰매 ${s.sled.held ? '놓기' : '잡기'}`;
  pr.classList.toggle('work', !near && !lg && !!wt);
  // 터치: 일거리와 썰매가 겹치면 큰 버튼은 일, 알림 버튼은 썰매
  if (touchOn && wt && sn && !near && !lg) pr.innerHTML = `🛷 썰매 ${s.sled.held ? '놓기' : '잡기'}`, pr.classList.remove('work');
  $('act').textContent = s.where === 'village' && wt ? labor.icon(wt) : '⛏';
  const tip = tipText(s);
  if (tip !== $('tip').dataset.t) { $('tip').dataset.t = tip; $('tip').textContent = tip; if (tip) $('tipBtn').classList.add('new'); }
}
// 전체화면: ⛶ 버튼, 터치 기기는 처음 누를 때 한 번 저절로. 아이폰(요소 전체화면 없음)은 홈 화면에 추가해 열면 주소창 없이 열린다
const fsEl = document.documentElement;
const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
const fsCan = () => !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen);
function enterFs() {
  if (fsOn()) return true;
  if (!fsCan()) return false;
  try { const p = (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch { /* 무시 */ }
  return true;
}
function exitFs() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (f) try { const p = f.call(document); if (p && p.catch) p.catch(() => {}); } catch { /* 무시 */ } }
const fsSync = () => { document.body.classList.toggle('fs', fsOn()); $('fsBtn').hidden = !fsCan() && fsOn(); };
document.addEventListener('fullscreenchange', fsSync);
document.addEventListener('webkitfullscreenchange', fsSync);
addEventListener('resize', fsSync);
fsSync();
$('fsBtn').onclick = () => {
  unlock();
  if (document.fullscreenElement || document.webkitFullscreenElement) { exitFs(); return; }
  if (!enterFs()) toast(fsOn() ? '이미 전체화면이다' : '이 브라우저는 전체화면을 못 한다 — 공유 → 홈 화면에 추가로 열면 주소창 없이 열린다', 4200);
};
let fsTried = false;
addEventListener('pointerdown', (e) => { if (fsTried || e.pointerType !== 'touch') return; fsTried = true; if (e.target && e.target.id === 'fsBtn') return; enterFs(); }, { capture: true });
// 도움말(할 일 알림·조작법)은 ? 버튼을 눌러야 펼친다
$('tipBtn').onclick = () => { unlock(); const on = !document.body.classList.contains('tipon'); document.body.classList.toggle('tipon', on); $('tipBtn').classList.remove('new'); };
function tipText(s) {
  const how = touchOn ? '광석을 누르거나 ⛏ 버튼으로 채굴 시작' : '광석을 클릭하거나 Space로 채굴 시작';
  if (s.where === 'village') {
    if (s.sled && s.sled.held) return s.player.stuck ? '기력이 없어 썰매가 안 움직인다 — 놓고 쉬었다 오자' : s.house && !s.house.done ? '썰매를 집터(동남쪽)에 부리거나 서남쪽 석재·목재 마당에 팔자' : '썰매를 끌고 마을 서남쪽 석재·목재 마당으로 가자 (무거울수록 느리고 기력이 든다)';
    if (s.sled) return '두고 온 썰매가 있다 — 가까이 가서 🛷 잡기';
    if (s.stamina < 30) return '기력이 모자라다. 집에서 자고 가자.';
    if (s.work) return s.work.kind === 'smelt' ? '쇠부리: 가마 곁에서 박자 맞춰 풀무질 — 불을 띠 안에 붙잡아 둔다' : '단조: 화덕에서 노랗게 달궈 모루에서 친다. 검붉으면 다시 화덕으로';
    if (s.player.z > 19) return !S.axeOf(s) ? '도끼가 없다 — 마을 대장간에서 사 오자' : '넘길 쪽을 먼저 찍어 홈을 내고 반대편을 벤다. 누운 나무는 톱으로 2.4m씩 토막 낸다';
    if (s.house && !s.house.done) return `집 짓기: ${S.houseStage(s).name} — 집터(동남쪽)에서 E로 재료 확인`;
    if (S.bagCount(s)) return '상점에서 팔거나 의뢰 게시판에 건네자. 대장간에서 곡괭이를 올리자.';
    return !s.house ? '광산(북쪽)·채석장(동쪽)·숲(남문 밖)에서 벌어 집터(동남쪽)를 사자' : '북쪽 광산 입구로 가자.';
  }
  if (S.bagSpace(s) <= 0) return '가방이 찼다! 빛기둥(밧줄 사다리)으로 올라가자.';
  if (s.stamina < 10) return '기력이 거의 없다. 빛기둥으로 올라가 쉬자.';
  return `${how}. 파란 고리 구멍은 아래층. (최고 ${s.deepest}층)`;
}

// ---- 반복 ----
let last = performance.now();
let lastWhere = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const s = state;
  const ev = S.tick(s, dt) || [];
  const where = `${s.where}:${s.floor}:${s.visits}`;
  if (where !== lastWhere) { lastWhere = where; floats.splice(0).forEach((f) => f.el.remove()); target = walkTo = null; }

  // 걷기: 키보드 > 터치 막대 > 고른 대상 > 고른 땅
  let dx = 0, dz = 0;
  if (!panel) {
    if (keys.has('w') || keys.has('arrowup')) dz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dz += 1;
    if (keys.has('a')) dx -= 1;
    if (keys.has('d')) dx += 1;
    if (keys.has('arrowleft')) scene.orbit(-300 * dt, 0);
    if (keys.has('arrowright')) scene.orbit(300 * dt, 0);
    if (keys.has('q')) scene.orbit(-300 * dt, 0);
    if (keys.has('r')) scene.orbit(300 * dt, 0);
    if (!dx && !dz && !s.dig && Math.hypot(stick.x, stick.y) > 0.15) { dx = stick.x; dz = stick.y; }
  }
  let moving = false;
  if ((dx || dz) && s.dig) { stopDig(); toast('채굴을 멈췄다. 깎은 자리는 그대로 남는다'); }
  if (dx || dz) {
    const y = scene.yaw, c = Math.cos(y), sn = Math.sin(y);
    const mag = Math.min(1, Math.hypot(dx, dz));
    moving = S.move(s, dx * c + dz * sn, -dx * sn + dz * c, dt * mag);
  } else if (target != null) {
    const o = s.nodes.find((x) => x.id === target);
    if (!o) target = null;
    else {
      if (!S.inReach(s, o)) {
        moving = S.move(s, o.x - s.player.x, o.z - s.player.z, dt);
        stuck = moving ? 0 : stuck + dt;
        if (stuck > 0.4) target = null;
      } else {
        startDig(o.id);
        target = null;
      }
    }
  } else if (walkTo) {
    const d = Math.hypot(walkTo.x - s.player.x, walkTo.z - s.player.z);
    if (d < 0.15) walkTo = null;
    else {
      moving = S.move(s, walkTo.x - s.player.x, walkTo.z - s.player.z, Math.min(dt, d / 4.2));
      stuck = moving ? 0 : stuck + dt;
      if (stuck > 0.3) walkTo = null;
    }
  }

  // 고리: 고른 덩이, 없으면 손 닿는 덩이
  const aim = target ?? (S.targetNode(s)?.id ?? null);
  const aimNode = aim != null && s.nodes.find((n) => n.id === aim);
  if (loadEl) {
    $('loadbar').style.width = `${Math.round(scene.progress * 100)}%`;
    if (scene.ready) { const el = loadEl; el.classList.add('done'); setTimeout(() => el.remove(), 900); loadEl = null; }
  }
  digAimTick(dt, now / 1000);
  digUI();
  labor.tick(dt, moving);
  for (const e of ev) {
    if (e.type === 'treeDown') { sfx.crash(); if (e.hit) { toast(`넘어가는 나무에 맞았다! 기력 -${300}`, 3000); sfx.no(); } }
    if (e.type === 'smelted') {
      sfx.gem();
      toast(`쇠부리 끝: ${METALS[e.metal].name} ${e.kg}kg${e.lost ? ` (${e.lost}kg 탔다)` : ''}`, 3200);
      onLevelUp(e.levelUp);
      save();
    }
  }
  scene.render(s, dt, { dig: S.digView(s), moving, target: aim, targetOk: aimNode ? !S.canMine(s, aimNode) : true, walkTo, pick: s.pick, act: labor.act(), spot: S.nearSpot(s) });

  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.life -= dt;
    f.y += dt * 0.9;
    const p = scene.project(f.x, f.y, f.z);
    f.el.style.left = `${p.x}px`;
    f.el.style.top = `${p.y}px`;
    f.el.style.opacity = Math.min(1, f.life * 2);
    if (f.life <= 0) { f.el.remove(); floats.splice(i, 1); }
  }
  hud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 자동 확인용
window.__game = { get state() { return state; }, S, scene, labor, actionDown, actionUp, aim: (x, y) => { aimPt = { x, y }; }, press, release, setTool, openPanel, interact, closePanel };
