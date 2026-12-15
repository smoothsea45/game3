// 의식주 — 광산 게임 진입점: 입력(키보드·마우스·터치)·HUD·패널·저장
import * as S from './sim.mjs';
import { ITEMS, ORES, PICKS, QUALITY, TOOLS, xpNeed } from './data.mjs';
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
let resetArmed = 0;
$('newgame').onclick = () => {
  // 확인 창(confirm)이 막힌 환경이 있어 두 번 눌러 확인한다
  if (Date.now() - resetArmed > 3000) { resetArmed = Date.now(); toast('한 번 더 누르면 처음부터 시작'); return; }
  resetArmed = 0;
  state = S.createState((Math.random() * 1e9) >>> 0);
  closePanel();
  save();
};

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
const costText = (c) => Object.entries(c).map(([k, v]) => (k === 'money' ? `💰${v}` : `${ITEMS[k].name} ${v}`)).join(' · ');
const itemsText = (o) => Object.entries(o).map(([k, n]) => `${ITEMS[k].name} ${n}`).join(', ');

function onLevelUp(ups) {
  if (!ups) return;
  sfx.gem();
  scene.levelUp(state.player.x, state.player.z);
  setTimeout(() => toast(`숙련도 ${state.level}레벨! 기력·손끝 감각이 올랐다`, 2400), 300);
}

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
  if (k === 'escape') { closePanel(); stopDig(); target = walkTo = null; return; }
  if (panel) return;
  if (k === ' ') e.preventDefault();
  if (e.repeat) return;
  if (k === ' ') actionDown();
  keys.add(k);
  if (['w', 'a', 's', 'd'].includes(k)) target = walkTo = null;
  if (state.dig && ['1', '2', '3'].includes(k)) { setTool(['tap', 'chisel', 'pick'][Number(k) - 1]); return; }
  if (k === 'e' || k === 'enter') interact();
  if (k === '+' || k === '=') scene.zoom(0.85);
  if (k === '-') scene.zoom(1.18);
});
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ') actionUp(); });
addEventListener('blur', () => { keys.clear(); actionUp(); });

// ---- 화면 끌기·집기 (마우스·터치 공통) ----
const canvas = $('view');
const ptrs = new Map();
let gesture = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (e.pointerType === 'touch') showTouch();
  canvas.setPointerCapture(e.pointerId);
  const digging = !!state.dig && e.button === 0 && ptrs.size === 0 && !panel;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, dig: digging });
  if (digging) { hoverCell = scene.digCell(e.clientX, e.clientY); scene.digHover(hoverCell); }
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    gesture = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), my: (a.y + b.y) / 2 };
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (state.dig && e.pointerType === 'mouse') { hoverCell = scene.digCell(e.clientX, e.clientY); scene.digHover(hoverCell); }
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size >= 2 && gesture) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
    if (d > 10) scene.zoom(gesture.d / d);
    let da = ang - gesture.ang;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    scene.orbit(-da * 120, (my - gesture.my) * 0.6);
    gesture = { d, ang, my };
    for (const q of ptrs.values()) q.dragged = true;
    return;
  }
  if (p.dig) return;
  const moved = Math.hypot(p.x - p.sx, p.y - p.sy);
  if (moved > 8 || p.dragged) { p.dragged = true; scene.orbit(dx, dy); }
});
function endPointer(e) {
  const p = ptrs.get(e.pointerId);
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) gesture = null;
  if (p && p.dig) {
    if (e.type !== 'pointercancel' && Math.hypot(p.x - p.sx, p.y - p.sy) < 14) { const c = scene.digCell(e.clientX, e.clientY); if (c) digHit(c); }
    if (e.pointerType !== 'mouse') { hoverCell = null; scene.digHover(null); }
    return;
  }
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
  scene.zoom(Math.exp(Math.max(-1, Math.min(1, e.deltaY / 300)) * 0.5));
}, { passive: false });
$('mute').onclick = () => { setMuted(!isMuted()); $('mute').textContent = isMuted() ? '🔇' : '🔊'; };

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
  base.addEventListener('pointerdown', (e) => {
    unlock();
    e.preventDefault();
    id = e.pointerId;
    base.setPointerCapture(id);
    const r = base.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    target = walkTo = null;
    set(e.clientX, e.clientY);
  });
  base.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX, e.clientY); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);

  const act = $('act');
  act.addEventListener('pointerdown', (e) => { unlock(); e.preventDefault(); act.setPointerCapture(e.pointerId); act.classList.add('on'); actionDown(); });
  const off = () => { act.classList.remove('on'); actionUp(); };
  act.addEventListener('pointerup', off);
  act.addEventListener('pointercancel', off);
  $('zin').onclick = () => scene.zoom(0.8);
  $('zout').onclick = () => scene.zoom(1.25);
}

// ---- 캐기·치기 ----
const WHY = {
  weak: (r) => `곡괭이가 약하다! ${ITEMS[ORES[r.node.type].item].name}은(는) ${PICKS[ORES[r.node.type].tier - 1].name} 이상이 필요`,
  tired: () => '기력이 없다. 마을 집에서 쉬자',
  full: () => '가방이 꽉 찼다. 상점에 팔자',
};
let warned = null;
function refuse(r) {
  if (!WHY[r.type]) return false;
  if (r.type === 'weak') sfx.weak(); else sfx.no();
  if (warned !== r.type) toast(WHY[r.type](r), 2400);
  warned = r.type;
  return true;
}
let digTool = 'tap';
let taught = false;
function startDig(id = null) {
  const r = S.beginDig(state, id);
  if (r.type === 'miss') { scene.onSwing({ type: 'miss' }); sfx.swish(); return r; }
  if (refuse(r)) return r;
  warned = null;
  if (r.type === 'start') {
    sfx.ok();
    target = walkTo = null;
    setTool(Object.keys(r.node.face.marks).length ? 'chisel' : 'tap');
    digMsg('');
    if (!taught) { taught = true; toast('망치로 두드려 원석 자리를 찾고, 정으로 조심히 깎아내자. 곡괭이는 빠르지만 원석을 깨뜨린다. 너무 치면 무너진다', 5200); }
  }
  return r;
}
function stopDig() { if (state.dig) S.cancelDig(state); scene.digStop(); }
function setTool(t) { digTool = t; scene.digTool(t); digKey = ''; }
// Space: 채굴 중이 아니면 시작, 채굴 중이면 가리킨 칸을 친다
let hoverCell = null;
function actionDown() {
  if (panel) return;
  if (!state.dig) { startDig(target != null && state.nodes.some((n) => n.id === target && S.inReach(state, n)) ? target : null); return; }
  if (hoverCell) digHit(hoverCell);
}
function actionUp() {}
let msgTimer = 0;
function digMsg(text, color = '#e8dcc0') {
  const el = $('digMsg');
  el.textContent = text;
  el.style.color = color;
  clearTimeout(msgTimer);
  if (text) msgTimer = setTimeout(() => (el.textContent = ''), 2200);
}
let lastStab = 0;
function digHit(cell) {
  const r = S.digHit(state, digTool, cell.x, cell.y);
  if (r.type === 'cool' || r.type === 'none') return;
  if (refuse(r)) return;
  scene.digHit(r);
  const tier = ORES[r.node.type].tier;
  if (r.tool === 'tap') {
    if (r.mark === 'ore') { sfx.tapOre(); digMsg('맑고 묵직한 소리 — 바로 밑에 원석이 있다', '#ffd070'); }
    else if (r.mark === 'near') { sfx.tapNear(); digMsg('둔탁하게 울린다 — 근처에 무언가 있다', '#e0b070'); }
    else { sfx.tapNone(); digMsg('푸석한 소리 — 아무것도 없다', '#a09888'); }
  } else if (r.type === 'bare') { sfx.tapOre(); digMsg('이미 드러난 원석이다'); }
  else {
    if (r.tool === 'pick') setTimeout(() => sfx.hit(tier), 160); else setTimeout(() => sfx.chisel(r.layers > 0), 100);
    if (r.hard && !r.layers) digMsg('단단한 암괴다. 여러 번 쳐야 한다', '#c0c8d8');
  }
  if (r.damaged.length) setTimeout(() => { sfx.crack(); digMsg('원석에 금이 갔다! 곡괭이를 조심하자', '#e06050'); }, 170);
  const stab = r.node.face.stab / 100;
  if (!r.collapse && ((stab > 0.6 && lastStab <= 0.6) || (stab > 0.85 && lastStab <= 0.85))) setTimeout(() => { sfx.creak(); digMsg(stab > 0.85 ? '암벽이 크게 삐걱인다! 곧 무너진다' : '암벽이 삐걱인다…', '#e08050'); }, 300);
  lastStab = stab;
  for (const f of r.found) setTimeout(() => showFind(f), 450);
  if (r.collapse) setTimeout(() => { sfx.collapse(); toast(`암벽이 무너졌다! 남은 원석 ${r.lost}개를 잃었다`, 3200); }, 200);
  if (r.done) setTimeout(() => toast('이 암벽의 원석을 모두 캤다', 2400), 1400);
  if (r.done || r.collapse) { lastStab = 0; save(); }
  onLevelUp(r.levelUp);
}
let revealTimer = 0;
function showFind(f) {
  const it = ITEMS[f.item], q = QUALITY[f.quality];
  sfx.break();
  setTimeout(() => { sfx.gem(); if (f.quality === 0) setTimeout(() => sfx.gem(), 220); }, 120);
  const el = $('reveal');
  el.innerHTML = `<div class="g" style="color:${q.color}">${q.name}</div><div class="n">${dot(f.item)}${it.name} 원석 <b>${f.count}근</b></div><div class="v">💰 ${f.value}</div>`;
  el.className = `g${f.quality === 0 ? 3 : 1}`;
  el.hidden = true;
  void el.offsetWidth;
  el.hidden = false;
  clearTimeout(revealTimer);
  revealTimer = setTimeout(() => (el.hidden = true), 2600);
  if (f.lost) setTimeout(() => toast(`가방이 차서 ${f.lost}근을 두고 왔다`), 900);
  save();
}

// ---- 채굴 화면 띠 ----
let digKey = '';
const TOOL_HINT = {
  tap: '두드리기: 칸을 쳐서 소리로 밑을 살핀다 (기력 0, 균열 조금)',
  chisel: '정: 한 칸을 한 겹씩 조심히 깎는다. 원석을 다치지 않는다',
  pick: '곡괭이: 십자 다섯 칸을 세게 깬다. 드러났거나 얇게 덮인 원석은 깨진다',
};
function digUI() {
  const v = S.digView(state);
  const el = $('dig');
  const on = !!v && !panel;
  if (on !== !el.hidden) { el.hidden = !on; document.body.classList.toggle('digging', on); if (!on) hoverCell = null; }
  if (!on) { digKey = ''; return; }
  const key = `${v.id}:${v.left}:${digTool}:${touchOn}`;
  if (key !== digKey) {
    digKey = key;
    const it = ITEMS[ORES[v.type].item];
    $('digName').innerHTML = `${dot(ORES[v.type].item)}${it.name} 광맥 · 남은 원석 <b>${v.left}</b>/${v.total}`;
    document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === digTool));
    $('digHint').textContent = TOOL_HINT[digTool] + (touchOn ? '' : ' · 1·2·3 도구, 클릭 치기, Esc 나가기');
  }
  $('stab').style.width = `${v.stab * 100}%`;
  $('stab').className = v.stab > 0.85 ? 'hi' : v.stab > 0.6 ? 'mid' : '';
}

// ---- 장소 ----
function interact() {
  const st = S.nearStation(state);
  if (!st) return;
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
  openPanel(st.type);
}

function closePanel() { panel = null; $('panel').hidden = true; }
function openPanel(type) { panel = type; keys.clear(); actionUp(); renderPanel(); }

function renderPanel() {
  const p = $('panel');
  if (!panel) { p.hidden = true; return; }
  p.hidden = false;
  const s = state;
  let html = '';
  if (panel === 'shop') {
    const items = Object.keys(s.inv);
    const total = items.reduce((a, k) => a + ITEMS[k].value * s.inv[k], 0);
    html = `<h2>광물 상점</h2><p>캐 온 것을 사 준다. 곡괭이·의뢰에 쓸 것은 남겨 두자.</p>` +
      (items.length ? items.map((k) => `<div class="row">${dot(k)}<span class="grow">${ITEMS[k].name} ${s.inv[k]}개 <small>(개당 💰${ITEMS[k].value})</small></span>
        <button data-sell="${k}" data-n="1">1개</button><button data-sell="${k}">모두 💰${ITEMS[k].value * s.inv[k]}</button></div>`).join('')
        : '<div class="row"><span class="grow">가방이 비었다.</span></div>') +
      `<div class="foot"><button class="big" id="sellAll" ${items.length ? '' : 'disabled'}>전부 팔기 💰${total}</button><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'smith') {
    const np = S.nextPick(s), nb = S.nextBag(s);
    const pk = S.pickOf(s);
    html = `<h2>대장간</h2><p>지금: <b>${pk.name}</b> (등급 ${pk.tier}, 힘 ${pk.power}) · <b>${S.bagOf(s).name}</b> (${S.bagOf(s).size}칸)</p>` +
      `<div class="row"><span class="grow">${np ? `<b>${np.name}</b> 등급 ${np.tier}, 힘 ${np.power}<br><small>${costText(np.cost)}</small>` : '곡괭이는 최고 단계'}</span>
        ${np ? `<button id="upPick" ${S.afford(s, np.cost) ? '' : 'disabled'}>만들기</button>` : ''}</div>` +
      `<div class="row"><span class="grow">${nb ? `<b>${nb.name}</b> ${nb.size}칸<br><small>${costText(nb.cost)}</small>` : '가방은 최고 단계'}</span>
        ${nb ? `<button id="upBag" ${S.afford(s, nb.cost) ? '' : 'disabled'}>사기</button>` : ''}</div>` +
      `<div class="foot"><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'home') {
    html = `<h2>우리 집</h2><p>기력 ${Math.floor(s.stamina)} / ${S.maxStamina(s)}. 한숨 자면 가득 찬다.</p>
      <p><small>숙련도 ${s.level}레벨 · 캔 덩이 ${s.stats.mined} · 연 상자 ${s.stats.chests} · 의뢰 ${s.stats.orders}</small></p>
      <div class="foot"><button class="big" id="sleep">자고 일어나기</button><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'mine') {
    html = `<h2>광산 입구</h2><p>깊을수록 귀한 광물이 나온다. 5층마다 승강기로 바로 갈 수 있다. (최고 ${s.deepest}층)</p>` +
      S.checkpoints(s).map((f) => `<div class="row"><span class="grow">${f}층</span><button data-floor="${f}">내려가기</button></div>`).join('') +
      `<div class="foot"><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'board') {
    html = `<h2>의뢰 게시판</h2><p>마을 사람들의 부탁. 상점보다 값을 더 쳐 주고 숙련도도 오른다.</p>` +
      s.orders.map((o, i) => {
        const have = s.inv[o.item] || 0;
        return `<div class="row">${dot(o.item)}<span class="grow">${ITEMS[o.item].name} ${o.n}개 <small>(가진 것 ${have})</small><br><small>보상 💰${o.reward} · 경험치 ${o.xp}</small></span>
          <button data-deliver="${i}" ${have >= o.n ? '' : 'disabled'}>건네기</button></div>`;
      }).join('') +
      `<div class="foot"><button id="reroll">새 의뢰 받기 💰${S.REROLL_COST}</button><button class="big" data-close>닫기</button></div>`;
  }
  p.innerHTML = html;
  p.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closePanel));
  p.querySelectorAll('[data-sell]').forEach((b) => (b.onclick = () => {
    const r = S.sell(state, b.dataset.sell, b.dataset.n ? 1 : undefined);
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
  on('sleep', () => { S.rest(state); sfx.ok(); toast('푹 잤다. 기력이 가득 찼다'); save(); closePanel(); });
  p.querySelectorAll('[data-floor]').forEach((b) => (b.onclick = () => {
    S.enterMine(state, Number(b.dataset.floor));
    sfx.descend();
    closePanel();
    toast(`광산 ${state.floor}층`);
    save();
  }));
}

// ---- HUD ----
const STATION_VERB = { mine: '광산으로', home: '집에 들어가기', shop: '상점 열기', smith: '대장간 열기', board: '의뢰 보기', up: '마을로 올라가기', down: '아래층으로', chest: '보물상자 열기' };
$('prompt').onclick = () => { unlock(); interact(); };
$('digStop').onclick = () => { stopDig(); };
document.querySelectorAll('#tools button').forEach((b) => (b.onclick = () => { unlock(); setTool(b.dataset.tool); }));
let hudKey = '';
function hud() {
  const s = state;
  const near = panel || s.dig ? null : S.nearStation(s);
  const key = JSON.stringify([s.money, Math.floor(s.stamina), s.level, s.xp, s.inv, s.pick, s.bag, s.where, s.floor, s.deepest, near && near.type, touchOn]);
  if (key === hudKey) return;
  hudKey = key;
  $('place').textContent = s.where === 'village' ? '구름골 마을' : `광산 ${s.floor}층`;
  $('money').textContent = `💰 ${s.money}`;
  const sm = S.maxStamina(s);
  $('stamina').style.width = `${(s.stamina / sm) * 100}%`;
  $('stamina').classList.toggle('low', s.stamina < 20);
  $('staminaText').textContent = Math.floor(s.stamina);
  $('level').textContent = `Lv ${s.level}`;
  $('xp').style.width = `${(s.xp / xpNeed(s.level)) * 100}%`;
  $('bag').textContent = `🎒 ${S.bagCount(s)}/${S.bagOf(s).size}`;
  $('pick').textContent = `⛏️ ${S.pickOf(s).name}`;
  $('inv').innerHTML = Object.entries(s.inv).map(([k, n]) => `<div class="it">${dot(k)}${ITEMS[k].name} <b>${n}</b></div>`).join('');
  const pr = $('prompt');
  pr.hidden = !near;
  if (near) pr.innerHTML = touchOn ? STATION_VERB[near.type] : `<kbd>E</kbd>${STATION_VERB[near.type]}`;
  $('tip').textContent = tipText(s);
}
function tipText(s) {
  const how = touchOn ? '광석을 누르거나 ⛏ 버튼으로 채굴 시작' : '광석을 클릭하거나 Space로 채굴 시작';
  if (s.where === 'village') {
    if (s.stamina < 30) return '기력이 모자라다. 집에서 자고 가자.';
    if (S.bagCount(s)) return '상점에서 팔거나 의뢰 게시판에 건네자. 대장간에서 곡괭이를 올리자.';
    return '북쪽 광산 입구로 가자.';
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
  S.tick(s, dt);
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
    if (!dx && !dz && Math.hypot(stick.x, stick.y) > 0.15) { dx = stick.x; dz = stick.y; }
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
  digUI();
  scene.render(s, dt, { dig: S.digView(s), moving, target: aim, targetOk: aimNode ? !S.canMine(s, aimNode) : true, walkTo, pick: s.pick });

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
window.__game = { get state() { return state; }, S, scene , digHit: (c) => digHit(c), setTool: (t) => setTool(t)};
