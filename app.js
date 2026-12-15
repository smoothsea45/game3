// 의식주 — 광산 게임 진입점: 입력·HUD·패널·저장
import * as S from './sim.mjs';
import { ITEMS, ORES, PICKS, BAGS, STAMINA_MAX } from './data.mjs';
import { createScene } from './scene.js';
import { sfx, unlock, setMuted, isMuted } from './sound.js';

const SAVE_KEY = 'uisikju-mine-v1';
const $ = (id) => document.getElementById(id);

let state = load() || S.createState((Math.random() * 1e9) >>> 0);
const scene = createScene($('view'));
addEventListener('resize', () => scene.resize());

// ---- 저장 ----
function load() {
  try { const t = localStorage.getItem(SAVE_KEY); return t ? S.deserialize(t) : null; } catch { return null; }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, S.serialize(state)); } catch { /* 무시 */ }
}
setInterval(save, 5000);
addEventListener('beforeunload', save);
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
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 1600);
}
const floats = [];
function floatText(text, x, z, color = '#fff') {
  const el = document.createElement('div');
  el.className = 'float';
  el.textContent = text;
  el.style.color = color;
  $('floats').append(el);
  floats.push({ el, x, y: 1.2, z, life: 1.3 });
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const dot = (item) => `<span class="dot" style="background:${hex(ITEMS[item].color)}"></span>`;
const costText = (c) => Object.entries(c).map(([k, v]) => (k === 'money' ? `💰${v}` : `${ITEMS[k].name} ${v}`)).join(' · ');

// ---- 조작 ----
const keys = new Set();
let target = null;   // 캐려고 고른 덩이 id
let walkTo = null;   // 걸어갈 땅 위치
let stuck = 0;
let panel = null;

addEventListener('keydown', (e) => {
  unlock();
  if (e.repeat && e.key !== ' ') return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { closePanel(); target = walkTo = null; return; }
  if (panel) return;
  keys.add(k);
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { target = walkTo = null; }
  if (k === ' ') e.preventDefault();
  if (k === 'e') interact();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

const canvas = $('view');
let drag = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  unlock();
  drag = { x: e.clientX, button: e.button, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  drag.moved += Math.abs(dx);
  drag.x = e.clientX;
  if (drag.button !== 0) scene.rotate(-dx * 0.008);
});
canvas.addEventListener('pointerup', (e) => {
  const d = drag;
  drag = null;
  if (!d || d.button !== 0 || panel) return;
  const hit = scene.pick(e.clientX, e.clientY);
  if (!hit) return;
  if (hit.nodeId != null) { target = hit.nodeId; walkTo = null; warned = null; }
  else { walkTo = hit.ground; target = null; }
  stuck = 0;
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); scene.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
$('mute').onclick = () => { setMuted(!isMuted()); $('mute').textContent = isMuted() ? '🔇' : '🔊'; };

// ---- 캐기 ----
const WHY = {
  weak: (n) => `곡괭이가 약하다! ${ITEMS[ORES[n.type].item].name}은(는) ${PICKS[ORES[n.type].tier - 1].name} 이상이 필요`,
  tired: () => '기력이 없다. 마을 집에서 쉬자',
  full: () => '가방이 꽉 찼다. 상점에 팔자',
};
let warned = null;
function doSwing(nodeId = null) {
  const r = S.swing(state, nodeId);
  if (r.type === 'cool') return r;
  scene.onSwing(r);
  if (r.type === 'miss') { sfx.swish(); return r; }
  if (WHY[r.type]) {
    if (r.type === 'weak') sfx.weak(); else sfx.no();
    if (warned !== r.type) toast(WHY[r.type](r.node));
    warned = r.type;
    return r;
  }
  warned = null;
  if (r.type === 'hit') sfx.hit(ORES[r.node.type].tier);
  if (r.type === 'break') {
    sfx.break();
    if (ORES[r.node.type].glow || ITEMS[r.item].value >= 40) sfx.gem();
    setTimeout(() => floatText(`+${r.count} ${ITEMS[r.item].name}`, r.node.x, r.node.z, hex(ITEMS[r.item].color)), 150);
    if (r.lost) setTimeout(() => toast(`가방이 차서 ${r.lost}개를 두고 왔다`), 400);
  }
  return r;
}

// ---- 장소 ----
function interact() {
  const st = S.nearStation(state);
  if (!st) return;
  target = walkTo = null;
  sfx.ok();
  if (st.type === 'up') { S.goVillage(state); toast('마을로 올라왔다'); save(); return; }
  if (st.type === 'down') { S.descend(state); sfx.descend(); toast(`광산 ${state.floor}층`); save(); return; }
  openPanel(st.type);
}

function closePanel() { panel = null; $('panel').hidden = true; }
function openPanel(type) { panel = type; keys.clear(); renderPanel(); }

function renderPanel() {
  const p = $('panel');
  if (!panel) { p.hidden = true; return; }
  p.hidden = false;
  const s = state;
  let html = '';
  if (panel === 'shop') {
    const items = Object.keys(s.inv);
    const total = items.reduce((a, k) => a + ITEMS[k].value * s.inv[k], 0);
    html = `<h2>광물 상점</h2><p>캐 온 광물을 사 준다. 곡괭이를 올릴 광물은 남겨 두자.</p>` +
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
    html = `<h2>우리 집</h2><p>기력 ${Math.floor(s.stamina)} / ${STAMINA_MAX}. 한숨 자면 기력이 가득 찬다.</p>
      <div class="foot"><button class="big" id="sleep">자고 일어나기</button><button class="big" data-close>닫기</button></div>`;
  } else if (panel === 'mine') {
    html = `<h2>광산 입구</h2><p>깊이 내려갈수록 귀한 광물이 나온다. 5층마다 승강기로 바로 갈 수 있다. (최고 ${s.deepest}층)</p>` +
      S.checkpoints(s).map((f) => `<div class="row"><span class="grow">${f}층</span><button data-floor="${f}">내려가기</button></div>`).join('') +
      `<div class="foot"><button class="big" data-close>닫기</button></div>`;
  }
  p.innerHTML = html;
  p.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closePanel));
  p.querySelectorAll('[data-sell]').forEach((b) => (b.onclick = () => {
    const r = S.sell(state, b.dataset.sell, b.dataset.n ? 1 : undefined);
    if (r.ok) { sfx.coin(); toast(`💰${r.gain} 벌었다`); }
    renderPanel();
  }));
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('sellAll', () => { const r = S.sellAll(state); if (r.ok) { sfx.coin(); toast(`💰${r.gain} 벌었다`); } renderPanel(); });
  on('upPick', () => { const r = S.upgradePick(state); r.ok ? (sfx.ok(), toast(`${S.pickOf(state).name}을(를) 만들었다!`)) : toast(r.reason); renderPanel(); });
  on('upBag', () => { const r = S.upgradeBag(state); r.ok ? (sfx.ok(), toast(`${S.bagOf(state).name}을(를) 샀다!`)) : toast(r.reason); renderPanel(); });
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
const STATION_VERB = { mine: '광산으로', home: '집에 들어가기', shop: '상점 열기', smith: '대장간 열기', up: '마을로 올라가기', down: '아래층으로' };
$('prompt').onclick = interact;
let hudKey = '';
function hud() {
  const s = state;
  const near = panel ? null : S.nearStation(s);
  const key = JSON.stringify([s.money, Math.floor(s.stamina), s.inv, s.pick, s.bag, s.where, s.floor, s.deepest, near && near.type]);
  if (key === hudKey) return;
  hudKey = key;
  $('place').textContent = s.where === 'village' ? '· 구름골 마을' : `· 광산 ${s.floor}층`;
  $('money').textContent = `💰 ${s.money}`;
  $('stamina').style.width = `${(s.stamina / STAMINA_MAX) * 100}%`;
  $('stamina').classList.toggle('low', s.stamina < 20);
  $('staminaText').textContent = Math.floor(s.stamina);
  $('bag').textContent = `🎒 ${S.bagCount(s)} / ${S.bagOf(s).size}`;
  $('pick').textContent = `⛏️ ${S.pickOf(s).name}`;
  $('inv').innerHTML = Object.entries(s.inv).map(([k, n]) => `<div class="it">${dot(k)}${ITEMS[k].name} <b>${n}</b></div>`).join('');
  const pr = $('prompt');
  pr.hidden = !near;
  if (near) pr.innerHTML = `<kbd>E</kbd>${STATION_VERB[near.type]}`;
  $('tip').textContent = tipText(s);
}
function tipText(s) {
  if (s.where === 'village') {
    if (s.stamina < 30) return '기력이 모자라다. 집에서 자고 가자.';
    if (S.bagCount(s)) return '광물 상점에서 팔고, 대장간에서 곡괭이를 올리자.';
    return '북쪽 광산 입구로 가서 E를 누르자.';
  }
  if (S.bagSpace(s) <= 0) return '가방이 찼다! 빛기둥(밧줄 사다리)으로 올라가자.';
  if (s.stamina < SWING_LOW) return '기력이 거의 없다. 빛기둥으로 올라가 쉬자.';
  return `광석을 클릭하거나 앞에 서서 Space. 파란 고리 구멍으로 더 내려갈 수 있다. (최고 ${s.deepest}층)`;
}
const SWING_LOW = 10;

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

  // 걷기
  let dx = 0, dz = 0;
  if (!panel) {
    if (keys.has('w') || keys.has('arrowup')) dz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dz += 1;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
  }
  let moving = false;
  if (dx || dz) {
    const y = scene.yaw, c = Math.cos(y), sn = Math.sin(y);
    moving = S.move(s, dx * c + dz * sn, -dx * sn + dz * c, dt);
  } else if (target != null) {
    const n = s.nodes.find((x) => x.id === target);
    if (!n) target = null;
    else if (!S.inReach(s, n)) {
      moving = S.move(s, n.x - s.player.x, n.z - s.player.z, dt);
      stuck = moving ? 0 : stuck + dt;
      if (stuck > 0.4) target = null;
    } else {
      const r = doSwing(n.id);
      if (WHY[r.type]) target = null;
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
  if (keys.has(' ') && !panel) doSwing();

  // 고리: 고른 덩이, 없으면 손 닿는 덩이
  const aim = target ?? (S.targetNode(s)?.id ?? null);
  const aimNode = aim != null && s.nodes.find((n) => n.id === aim);
  scene.render(s, dt, { moving, target: aim, targetOk: aimNode ? !S.canMine(s, aimNode) : true, walkTo, pick: s.pick });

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
window.__game = { get state() { return state; }, S, scene };
