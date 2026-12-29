// hud.js — 화면 표시 (그리기만): 나침반·할 일·몸 상태·시각·돈·목표 표시. 늘 보이되 눈에 걸리지 않게
import * as S from './sim.mjs';
import { HUNGER, xpNeed } from './data.mjs';
import { ic, esc, rich } from './ui.js';
import { dayText } from './tale.mjs';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// 나침반 그림(14칸 안): 선으로만
const ICON = {
  mine: 'M2 12.5V7a5 5 0 0 1 10 0v5.5M4.8 12.5V8a2.2 2.2 0 0 1 4.4 0v4.5', home: 'M1.5 7.2L7 2.2l5.5 5M3.2 6v6.3h7.6V6', shop: 'M7 2.2a4.8 4.8 0 1 1 0 9.6a4.8 4.8 0 1 1 0-9.6M7 4.9v4.2', smith: 'M2 3.8h10.2L9.8 6.6H8.3v3h2.3v2.2H3.6V9.6h2.3v-3H4z',
  board: 'M3.2 2.2h7.6v9.6H3.2zM5 5h4M5 7.6h4', mason: 'M2 4.8l5-2.6l5 2.6v4.8l-5 2.6l-5-2.6zM2 4.8l5 2.6l5-2.6M7 7.4v4.8', kiln: 'M7 1.6c2.6 2.8 3.8 4.6 3.8 6.6a3.8 3.8 0 0 1-7.6 0c0-1.6 1-2.6 1.6-3.8c.5 1 1 1.4 1.4 1.4C7 5.2 7 3.6 7 1.6z', plot: 'M2.2 12V4.4M11.8 12V4.4M2.2 6h9.6M2.2 9.4h9.6',
  forest: 'M7 1.4l3.4 4.8H8.8l2.8 4H2.4l2.8-4H3.6zM7 10.2v2.6', up: 'M4 1.4v11.2M10 1.4v11.2M4 4h6M4 7h6M4 10h6', down: 'M7 1.8v9M3.4 7.6L7 11.2l3.6-3.6', pot: 'M2.2 6h9.6l-1 5.6H3.2zM4 6a3 3 0 0 1 6 0', cook: 'M1.4 6.4h11.2M3 6.4v2a4 4 0 0 0 8 0v-2M5.2 4.4c-.9-1 .9-1.4 0-2.6M8.8 4.4c-.9-1 .9-1.4 0-2.6',
};
const PATH = {}; for (const k of Object.keys(ICON)) PATH[k] = typeof Path2D === 'undefined' ? null : new Path2D(ICON[k]);
const PLACE = [['forest', 12, 26], ['pot', 8.1, 13.3]], SHOWN = ['mine', 'home', 'shop', 'smith', 'board', 'mason', 'kiln', 'cook', 'plot', 'up', 'down'];
const DIR = [['북', 0], ['북동', 45], ['동', 90], ['남동', 135], ['남', 180], ['남서', 225], ['서', 270], ['북서', 315]];

export function createHud({ $, scene, touch }) {
  const cv = $('compass'), g = cv.getContext('2d'); let W = 0, H = 0, D = 1, key = '', calm = 0, was = '', goalWas = null, goalT = 0;
  function size() { const r = cv.getBoundingClientRect(); D = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
  addEventListener('resize', () => setTimeout(size, 60)); size();

  function compass(s, mark) {
    if (!W || cv.width !== Math.round(W * D)) size(); if (!W) return;
    const yaw = scene.yaw, head = -yaw, half = Math.PI * 0.46, px = (a) => W / 2 + (a / half) * (W / 2), p = s.player; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    const fade = (x) => clamp((W / 2 - Math.abs(x - W / 2)) / 46, 0, 1), mid = H * 0.42;
    g.lineWidth = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 4 * D; g.shadowOffsetY = D * 0.5;
    for (let i = 0; i < 24; i++) { if (i % 3 === 0) continue; const x = px(wrap(i * Math.PI / 12 - head)); if (x < 0 || x > W) continue; g.globalAlpha = fade(x) * 0.6; g.strokeStyle = '#e9dcc0'; g.beginPath(); g.moveTo(x, mid - 3); g.lineTo(x, mid + 3); g.stroke(); }
    for (const [t, a] of DIR) { const x = px(wrap(a * Math.PI / 180 - head)); if (x < -10 || x > W + 10) continue; const main = t.length === 1; g.globalAlpha = fade(x) * (main ? 1 : 0.82); g.fillStyle = t === '북' ? '#ffd27a' : '#f2e8d2'; g.font = main ? '700 15px Song, serif' : '700 10.5px UiSans, sans-serif'; g.fillText(t, x, mid); }
    // 장소
    const at = (x, z) => px(wrap(Math.atan2(x - p.x, -(z - p.z)) - head)), list = s.stations.filter((q) => SHOWN.includes(q.type)).map((q) => [q.type, q.x, q.z]); if (s.where === 'village') { list.push(...PLACE); if (!s.house) list.splice(list.findIndex((q) => q[0] === 'plot'), 1); }
    // 가까운 곳부터 놓고, 이미 놓인 그림이나 할 일의 거리 글자와 겹치는 것은 비운다
    const taken = [], free = (x, w) => taken.every(([u, v]) => Math.abs(x - u) >= (w + v) / 2); if (mark) { const d = Math.hypot(mark.x - p.x, mark.z - p.z) * 1.6; if (d > 5) taken.push([clamp(at(mark.x, mark.z), 16, W - 16), 30]); }
    for (const [k, x0, z0, d] of list.map((q) => [...q, Math.hypot(q[1] - p.x, q[2] - p.z)]).sort((u, v) => u[3] - v[3])) { if (d < 1.4 || d > 26) continue; const x = at(x0, z0); if (x < 4 || x > W - 4 || !free(x, 17)) continue; taken.push([x, 17]); g.globalAlpha = fade(x) * clamp(1.25 - d / 30, 0.5, 0.95); g.save(); g.translate(x - 6, H - 15); g.scale(0.86, 0.86); g.strokeStyle = '#efe2c6'; g.lineWidth = 1.35; g.lineJoin = 'round'; g.stroke(PATH[k]); g.restore(); }
    // 할 일: 금빛 마름모 (화면 밖이면 끝에 붙는다)
    if (mark) { const a = wrap(Math.atan2(mark.x - p.x, -(mark.z - p.z)) - head), x = clamp(px(a), 11, W - 11), d = Math.hypot(mark.x - p.x, mark.z - p.z) * 1.6; g.globalAlpha = 1; g.save(); g.translate(x, mid); g.rotate(Math.PI / 4); g.fillStyle = '#ffc24a'; g.strokeStyle = '#2a1605'; g.lineWidth = 1.5; g.fillRect(-5, -5, 10, 10); g.strokeRect(-5, -5, 10, 10); g.restore(); if (d > 5) { g.fillStyle = '#ffd98a'; g.font = '700 10.5px UiSans, sans-serif'; g.fillText(`${Math.round(d)}m`, clamp(x, 16, W - 16), H - 6); } }
    g.globalAlpha = 1; g.shadowBlur = g.shadowOffsetY = 0;
  }
  // 하루의 해·달 자리
  function sky(h) { const day = h >= 6 && h < 19.5, t = day ? (h - 6) / 13.5 : ((h < 6 ? h + 24 : h) - 19.5) / 10.5, x = 4 + 26 * t, y = 14 - Math.sin(Math.PI * t) * 11; return `<svg viewBox="0 0 34 18"><path d="M3 15.5A15 14 0 0 1 31 15.5" fill="none" stroke="currentColor" stroke-opacity=".35"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${day ? 3.1 : 2.6}" fill="${day ? '#ffc65a' : '#cfe0ff'}"/></svg>`; }

  return {
    size,
    /** 매 프레임: o = { mark, goal, chapter, tip, dt, quiet } */
    update(s, o) {
      compass(s, o.mark);
      // 목표 위에 뜨는 작은 마름모
      const m = $('mark'); let on = false; if (o.mark && !o.quiet) { const d = Math.hypot(o.mark.x - s.player.x, o.mark.z - s.player.z), y = o.mark.who ? (scene.folk.height(o.mark.who) || 1.05) + 0.17 : o.mark.y ?? 1.25; if (d < 15 && d > 0.9 && !o.mark.in) { const q = scene.project(o.mark.x, y, o.mark.z); if (q.front && q.x > 0 && q.x < innerWidth && q.y > 0) { on = true; m.style.transform = `translate(${q.x.toFixed(1)}px, ${(q.y + Math.sin(performance.now() / 420) * 2.4).toFixed(1)}px) scale(${clamp(1.15 - d * 0.035, 0.6, 1)})`; m.style.opacity = clamp((d - 0.9) * 2, 0, 1) * clamp((15 - d) / 3, 0, 1); } } } if (m.hidden === on) m.hidden = !on;
      // 몸 상태: 넉넉하고 한동안 그대로면 흐려진다
      const sm = S.maxStamina(s), k0 = `${Math.floor(s.stamina)}:${Math.ceil(s.full)}:${s.level}`; if (k0 !== was) { was = k0; calm = 0; } else calm += o.dt; $('vital').classList.toggle('calm', calm > 5 && s.stamina > sm * 0.45 && s.full > 45);
      if (o.goal !== goalWas) { const first = goalWas === null; goalWas = o.goal; goalT = 0; $('goal').hidden = !o.goal; $('goalTx').innerHTML = o.goal ? esc(o.goal).replace(/\([^)]*\)/g, (m) => m.replace(/ /g, '\u00a0')) : ''; $('goalTip').textContent = o.tip || ''; $('goalCh').textContent = o.chapter || ''; $('goal').classList.remove('new', 'open'); if (!first && o.goal) { void $('goal').offsetWidth; $('goal').classList.add('new'); } }
      goalT += o.dt; $('goal').classList.toggle('calm', goalT > 9);
      const wx = S.weatherOf(s.seed, s.day, s.clock), key2 = [k0, s.xp, S.clockText(s), s.day, wx.kind, s.where, s.floor, s.money, s.debt, s.rice, S.bagCount(s), s.bag, s.sled && [s.sled.w, s.sled.held], touch()].join('|'); if (key2 === key) return; key = key2;
      $('stamina').style.width = `${(s.stamina / sm) * 100}%`; $('stamina').classList.toggle('low', s.stamina < sm * 0.15); $('staminaText').textContent = Math.floor(s.stamina); $('full').style.width = `${s.full}%`; $('full').classList.toggle('low', s.full < HUNGER.weak);
      $('level').textContent = s.level; $('lvBtn').style.setProperty('--xp', `${(s.xp / xpNeed(s.level)) * 360}deg`);
      $('clock').innerHTML = `${sky(s.clock % 24)}<b>${S.clockText(s)}</b><small>${dayText(s)} · ${s.where === 'village' ? wx.kind : s.life ? '첫 갱' : `갱 ${s.floor}층`}</small>`;
      $('money').innerHTML = `${ic('coin')}<b>${s.money.toLocaleString()}</b>${s.debt ? `<small class="bad">빚 ${s.debt}</small>` : ''}`;
      $('rice').innerHTML = `${ic('rice')}<b>${s.rice}</b><kbd>F</kbd>`; $('rice').disabled = !s.rice; $('bag').innerHTML = `${ic(`bag${s.bag}`)}<b>${S.bagCount(s)}</b><small>/${S.bagOf(s).size}kg</small><kbd>I</kbd>`; $('bag').classList.toggle('fullbag', S.bagSpace(s) <= 0);
      const sl = s.sled; $('sled').hidden = !sl || s.where !== 'village'; if (sl) $('sled').innerHTML = `${ic('sled')}<b>${sl.w}</b><small>kg</small><kbd>G</kbd>`; $('sled').classList.toggle('on', !!(sl && sl.held));
    },
    refresh() { key = ''; },
  };
}
export { rich };
