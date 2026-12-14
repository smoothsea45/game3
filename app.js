// 의식주 — UI 진입점: 입력·패널·저장, 매 프레임 sim.tick + scene.render
import * as G from './sim.mjs';
import { createScene } from './scene.js';

const SAVE_KEY = 'uisikju-save-v1';
const $ = (id) => document.getElementById(id);

let state = load() || G.createState((Math.random() * 1e9) | 0);
let speed = 1;
let mode = null;        // 짓는 중인 건물 종류
let selected = null;    // 선택한 건물 id
let hover = null;

const scene = createScene($('view'));
addEventListener('resize', () => scene.resize());

// ---- 저장 ----
function load() {
  try { const t = localStorage.getItem(SAVE_KEY); return t ? G.deserialize(t) : null; } catch { return null; }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, G.serialize(state)); } catch { /* 저장 불가 무시 */ }
}
setInterval(save, 10000);
addEventListener('beforeunload', save);
$('newgame').onclick = () => {
  if (!confirm('새 게임을 시작할까요? 지금 마을은 사라집니다.')) return;
  state = G.createState((Math.random() * 1e9) | 0);
  selected = mode = null;
  save();
  refresh(true);
};

// ---- 표기 ----
const costText = (c) => Object.entries(c).map(([k, v]) => (k === 'gold' ? `💰${v}` : `${G.RES[k]} ${v}`)).join(' ');
let toastTimer = 0;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 1800);
}

// ---- 건설 메뉴 ----
const buildBtns = {};
for (const [type, d] of Object.entries(G.BUILDINGS)) {
  const b = document.createElement('button');
  b.innerHTML = `<span class="g">${d.group}</span><span class="n">${d.name}</span><span class="c">${costText(d.cost)}</span>`;
  b.title = d.makes
    ? `${d.every}초마다 ${G.RES[d.makes]} ${d.amount} · 하루 유지비 ${d.upkeep}`
    : `${G.NEEDS[d.need].label} 손님 · 값 ${d.price} · 자리 ${d.slots}${Object.keys(d.uses).length ? ` · 손님마다 ${costText(d.uses)}` : ''} · 하루 유지비 ${d.upkeep}`;
  b.onclick = () => setMode(mode === type ? null : type);
  $('build').append(b);
  buildBtns[type] = b;
}
function setMode(m) {
  mode = m;
  if (m) selected = null;
  refresh(true);
}

// ---- 속도 ----
const speedBtns = [...document.querySelectorAll('#speed button')];
function setSpeed(v) {
  speed = v;
  speedBtns.forEach((b) => b.classList.toggle('on', Number(b.dataset.speed) === v));
}
speedBtns.forEach((b) => (b.onclick = () => setSpeed(Number(b.dataset.speed))));

// ---- 입력 ----
const canvas = $('view');
let drag = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, button: e.button, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (drag && (drag.button === 2 || drag.button === 1)) {
    scene.pan(e.clientX - drag.x, e.clientY - drag.y);
    drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y);
    drag.x = e.clientX; drag.y = e.clientY;
    return;
  }
  const t = scene.pick(e.clientX, e.clientY);
  hover = t && mode ? { ...t, ok: !G.checkPlace(state, mode, t.x, t.z) } : t ? { ...t, ok: true } : null;
  if (hover && !mode && !G.buildingAt(state, t.x, t.z)) hover = null;
});
canvas.addEventListener('pointerup', (e) => {
  const d = drag;
  drag = null;
  if (!d || d.button !== 0) return;
  const t = scene.pick(e.clientX, e.clientY);
  if (!t) { selected = null; refresh(true); return; }
  if (mode) {
    const r = G.place(state, mode, t.x, t.z);
    if (!r.ok) toast(r.reason);
    else if (!G.afford(state, G.costOf(mode))) setMode(null);
  } else {
    const b = G.buildingAt(state, t.x, t.z);
    selected = b ? b.id : null;
  }
  refresh(true);
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); scene.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { mode = null; selected = null; refresh(true); }
  else if (e.key === ' ') { e.preventDefault(); setSpeed(speed ? 0 : 1); }
  else if (e.key === 'q' || e.key === 'Q') scene.rotate(-0.3);
  else if (e.key === 'e' || e.key === 'E') scene.rotate(0.3);
  else if (/^[1-6]$/.test(e.key)) { const type = Object.keys(G.BUILDINGS)[Number(e.key) - 1]; setMode(mode === type ? null : type); }
  else if (['ArrowLeft', 'a', 'A'].includes(e.key)) scene.pan(40, 0);
  else if (['ArrowRight', 'd', 'D'].includes(e.key)) scene.pan(-40, 0);
  else if (['ArrowUp', 'w', 'W'].includes(e.key)) scene.pan(0, 40);
  else if (['ArrowDown', 's', 'S'].includes(e.key)) scene.pan(0, -40);
});

// ---- 패널 ----
function renderInfo() {
  const box = $('info');
  const b = selected && state.buildings.find((x) => x.id === selected);
  if (!b) { box.hidden = true; return; }
  const d = G.BUILDINGS[b.type];
  const st = G.stats(b);
  const rows = d.makes
    ? [['만드는 것', `${G.RES[d.makes]} ${st.amount} / ${st.every}초`], ['다음 수확', `${Math.ceil(st.every - b.timer)}초 뒤`]]
    : [['손님', `${G.NEEDS[d.need].label} (${G.NEEDS[d.need].name})`], ['값', `💰${st.price}`], ['자리', `${b.using} / ${st.slots}`],
       ['손님마다', Object.keys(d.uses).length ? costText(d.uses) : '없음']];
  rows.push(['단계', `${b.level} / ${G.MAX_LEVEL}`], ['유지비', `하루 💰${d.upkeep * b.level}`]);
  const canUp = b.level < G.MAX_LEVEL;
  const upCost = canUp ? G.upgradeCost(b) : null;
  box.hidden = false;
  box.innerHTML = `<h3>${d.name}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    <div class="row">
      <button id="up" ${canUp && G.afford(state, upCost) ? '' : 'disabled'}>${canUp ? `올리기 ${costText(upCost)}` : '최고 단계'}</button>
      <button id="down">헐기</button>
    </div>`;
  $('up').onclick = () => { const r = G.upgrade(state, b.id); if (!r.ok) toast(r.reason); refresh(true); };
  $('down').onclick = () => { G.demolish(state, b.id); selected = null; refresh(true); };
}

let infoKey = '';
function refresh(force = false) {
  const s = state;
  $('res').innerHTML = [
    `<span class="${s.gold < 0 ? 'neg' : ''}">💰 ${Math.floor(s.gold)}</span>`,
    `<span>🌾 곡식 ${s.stock.grain}</span>`,
    `<span>☁️ 목화 ${s.stock.cotton}</span>`,
    `<span>🪵 목재 ${s.stock.wood}</span>`,
    `<span title="높을수록 손님이 자주 온다">⭐ 평판 ${Math.floor(s.rep)}</span>`,
    `<span title="대접한 손님 / 돌아간 손님">🙂 ${s.stats.served} · 😞 ${s.stats.lost}</span>`,
  ].join('');
  const f = G.dayFraction(s);
  const hour = Math.floor(6 + f * 24) % 24;
  $('clock').textContent = `${s.day}일째 ${G.isNight(s) ? '🌙 밤' : '☀️ 낮'} ${String(hour).padStart(2, '0')}시 · 유지비 하루 💰${G.upkeepOf(s)}`;
  const g = G.GOALS[s.goal];
  $('goal').innerHTML = g ? `목표 <b>${s.goal + 1}/${G.GOALS.length}</b> ${g.text}${g.reward ? ` · 보상 💰${g.reward}` : ''}` : '모든 목표를 이뤘다! 자유롭게 마을을 키우자.';
  for (const [type, btn] of Object.entries(buildBtns)) {
    btn.classList.toggle('on', mode === type);
    btn.disabled = !G.afford(s, G.costOf(type));
  }
  $('log').innerHTML = s.log.slice().reverse().map((l) => `<li><span class="d">${l.day}일</span> ${l.text}${l.n ? ` ×${l.n}` : ''}</li>`).join('');
  const b = selected && s.buildings.find((x) => x.id === selected);
  const key = b ? `${b.id}:${b.level}:${b.using}:${Math.ceil(b.timer)}:${Math.floor(s.gold)}:${JSON.stringify(s.stock)}` : '';
  if (force || key !== infoKey) { infoKey = key; renderInfo(); }
}

// ---- 반복 ----
let last = performance.now();
let uiTimer = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (speed) G.tick(state, dt * speed);
  if (hover && mode) hover.ok = !G.checkPlace(state, mode, hover.x, hover.z);
  scene.render(state, dt, { hover, selected });
  uiTimer -= dt;
  if (uiTimer <= 0) { uiTimer = 0.2; refresh(); }
  requestAnimationFrame(frame);
}
refresh(true);
requestAnimationFrame(frame);

// 디버그·자동 확인용
window.__game = { get state() { return state; }, G, setSpeed };
