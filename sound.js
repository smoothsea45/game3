// sound.js — 소리: 녹음 묶음(assets/snd/fx.mp3 + fx.json)·둘레 소리(이음매 없는 고리)·음악(흘려 듣기)·장소의 울림
// 녹음은 모두 CC0(출처 assets/CREDITS.txt), 굽는 법은 tools/sound/. 합성음은 쓰지 않는다 (굴의 울림만 잡음으로 만든 반향)
import { at } from './files.js';
const AC = window.AudioContext || window.webkitAudioContext, DIR = 'assets/snd/';
const VOL = { sfx: 1, amb: 0.8, music: 0.7 }, TRIM = { sfx: 1, amb: 0.62, music: 1.05 }, B = {};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a);
let ctx = null, fx = [], el = null, muted = false;
const ear = { x: 0, z: 0, yaw: 0, wet: 0 };

const decode = (a) => new Promise((ok, no) => { const p = ctx.decodeAudioData(a, ok, no); if (p && p.then) p.then(ok, no); });   // 옛 사파리는 콜백 방식만 된다
const grab = (u) => fetch(at(DIR + u)).then((r) => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); });
function gain(v, to) { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }

let pre = null, packs = ['fx', 'fx2', 'fx3'];
/** 불러오는 동안 미리 받아 둔다 (풀기는 첫 손짓 뒤에). list = 이 화면이 쓰는 묶음 */
export function preload(list) { if (list) packs = list; if (AC && !pre) pre = Promise.all(packs.map((k) => Promise.all([fetch(at(`${DIR}${k}.json`)).then((r) => r.json()), grab(`${k}.mp3`)]))).catch(() => (pre = null)); }
/** 첫 손짓에 부른다 (브라우저는 그 전에 소리를 못 내게 한다) */
export function unlock() {
  if (!AC) return;
  if (!ctx) { ctx = new AC({ latencyHint: 'interactive' }); build(); }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
}
function build() {
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.16; lim.connect(ctx.destination);
  B.master = gain(1, lim); for (const k of Object.keys(VOL)) B[k] = gain(VOL[k] ** 1.6 * TRIM[k], B.master);
  // 굴의 울림: 바위벽은 높은 소리를 먼저 먹는다. 앞머리 몇 번의 되울림 + 1.7초 꼬리
  const n = Math.floor(ctx.sampleRate * 1.7), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate, k = 0.62 * Math.exp(-t * 1.6) + 0.06; y += k * ((Math.random() * 2 - 1) - y); d[i] = y * Math.exp(-t * 4.3) * (t < 0.012 ? t / 0.012 : 1); } for (const [t, v] of [[0.013, 0.5], [0.021, -0.38], [0.034, 0.3], [0.052, -0.2]]) d[Math.floor((t + c * 0.0017) * ctx.sampleRate)] += v; }
  const cv = ctx.createConvolver(); cv.normalize = true; cv.buffer = ir; B.wet = gain(0, cv); cv.connect(gain(1.5, B.master)); B.sfx.connect(B.wet);
  B.duck = gain(1, B.music); el = new Audio(); el.preload = 'auto'; el.addEventListener('ended', () => { M.cur = ''; M.rest = M.gap(); }); ctx.createMediaElementSource(el).connect(B.track = gain(0, B.duck));
  preload(); pre.then((P) => P && P.forEach(([j, a]) => decode(a).then((buf) => {
    // 맨 앞 딸깍으로 해독기마다 다른 앞 여백을 잰다
    const d = buf.getChannelData(0), m = Math.floor(0.3 * buf.sampleRate); let at = 0; for (let i = 0; i < m; i++) if (Math.abs(d[i]) > 0.35) { at = i / buf.sampleRate; break; } fx.push({ buf, s: j.s, off: at ? at - j.mark : 0 });
  }).catch((e) => console.warn('소리 묶음', e))));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { el.pause(); ctx.suspend(); } else { ctx.resume(); if (M.cur) el.play().catch(() => {}); } });
}
export function setVolumes(o) { for (const k of Object.keys(VOL)) { if (o[k] != null) VOL[k] = o[k]; if (B[k]) B[k].gain.setTargetAtTime(VOL[k] ** 1.6 * TRIM[k], ctx.currentTime, 0.05); } muted = VOL.sfx <= 0; }

// ---- 녹음 하나 틀기 ----
const last = {}, bags = {};
/** 벌 번호 여럿을 섞어 놓고 하나씩 꺼낸다: 다 나오기 전에는 같은 것이 다시 나오지 않는다 */
function draw(name, list) {
  let b = bags[name]; if (!b || !b.length || b.of !== list) { b = bags[name] = list.slice(); b.of = list; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } if (b[b.length - 1] === last[name]) b.unshift(b.pop()); }
  return b.pop();
}
/** o = { rate, delay, at: {x, z}, pan, cut(낮은 소리만), i(벌 번호), bag(번호 여럿을 섞어 하나씩), fix(높이를 흔들지 않는다) } */
function play(name, vol = 1, o = {}) {
  if (!ctx || muted) return; const K = fx.find((q) => q.s[name]); if (!K) return; const L = K.s[name];
  let i = o.i ?? (o.bag ? draw(name, o.bag) : Math.floor(Math.random() * L.length)); if (o.i == null && L.length > 1 && i === last[name]) i = (i + 1) % L.length; last[name] = i;
  let pan = o.pan || 0, cut = o.cut || 0, v = vol;
  if (o.at) { const dx = o.at.x - ear.x, dz = o.at.z - ear.z, d = Math.hypot(dx, dz); v *= 1 / (1 + (d / 3.4) ** 2); if (v < 0.004) return; pan = clamp((dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / Math.max(d, 1.4) * 0.75, -0.8, 0.8); if (d > 3) cut = 15000 * Math.exp(-(d - 3) / 9) + 900; }
  const t = ctx.currentTime + (o.delay || 0), src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = K.buf; src.playbackRate.value = (o.rate || 1) * (o.fix ? 1 : rnd(0.975, 1.025)); g.gain.value = v; let n = src;
  if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.4; n.connect(f); n = f; }
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
  n.connect(g).connect(B.sfx); src.start(t, Math.max(0, L[i][0] + K.off), L[i][1]);
}

// ---- 짧은 곡 ----
const cues = {};
function cue(name, vol = 1, duck = 0.25) {
  if (!ctx) return; const go = (b) => { const src = ctx.createBufferSource(); src.buffer = b; src.connect(gain(vol * 1.15, B.music)); src.start(); const g = B.duck.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(duck, t, 0.12); g.setTargetAtTime(1, t + b.duration * 0.7, 1.1); };
  if (cues[name] && cues[name].duration) return go(cues[name]); if (cues[name]) return; cues[name] = grab(name + '.mp3').then(decode); cues[name].then((b) => { cues[name] = b; go(b); }).catch(() => { cues[name] = null; });
}

// ---- 둘레 소리 ----
const PER = { day: 27, wind: 24, night: 28, rain: 22, fire: 22, cave: 17, boil: 7.4, boilLid: 3.6, fry: 13 }, LO = {};
function loop(k, want, pan = 0, tau = 0.9) {
  let o = LO[k]; if (!o) { if (want < 0.01) return; o = LO[k] = { idle: 0 }; o.g = gain(0, B.amb); if (ctx.createStereoPanner && k === 'fire') { o.p = ctx.createStereoPanner(); o.p.connect(o.g); } }
  if (want >= 0.01) { o.idle = 0; if (!o.src && !o.load) { o.load = true; grab(`amb_${k}.mp3`).then(decode).then((b) => { const s = o.src = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.1 + PER[k]; s.connect(o.p || o.g); s.start(0, 0.1 + Math.random() * PER[k]); }).catch(() => {}).finally(() => { o.load = false; }); } }
  o.g.gain.setTargetAtTime(want, ctx.currentTime, tau); if (o.p) o.p.pan.setTargetAtTime(pan, ctx.currentTime, 0.2); return o;
}

// ---- 음악: 한 곡이 끝나면 한동안 쉰다 (늘 깔리면 귀에 안 들어온다) ----
const TUNE = { title: ['title'], day: ['inn', 'harvest', 'explore'], dusk: ['explore', 'inn'], night: ['lament', 'explore'], mine: ['explore', 'lament'], feast: ['dance', 'feast'], end: ['title'] }, LV = { night: 0.6, mine: 0.5, dusk: 0.8, title: 1, feast: 1, end: 1 }, HARD = new Set(['title', 'feast', 'end', 'hush']);
const M = { mood: '', cur: '', rest: 0, fade: 0, lastT: '', gap: () => (HARD.has(M.mood) ? rnd(3, 8) : M.mood === 'mine' ? rnd(90, 170) : rnd(45, 110)) };
function mood(m) { if (m === M.mood) return; const hard = HARD.has(m) || HARD.has(M.mood) || (m === 'mine') !== (M.mood === 'mine'); M.mood = m; if (hard) { if (M.cur) M.fade = 1; M.rest = m === 'mine' ? rnd(25, 50) : HARD.has(m) ? 0.4 : rnd(5, 14); } }
function music(dt) {
  if (!el) return; const L = TUNE[M.mood], lv = L ? LV[M.mood] ?? 0.85 : 0;
  if (M.fade) { B.track.gain.setTargetAtTime(0, ctx.currentTime, 0.7); M.fade += dt; if (M.fade > 3.2) { el.pause(); M.cur = ''; M.fade = 0; } return; }
  if (M.cur) { B.track.gain.setTargetAtTime(lv, ctx.currentTime, 1.4); return; }
  if (!L || VOL.music <= 0 || ctx.state !== 'running') return; if ((M.rest -= dt) > 0) return;
  let n = L[Math.floor(Math.random() * L.length)]; if (L.length > 1 && n === M.lastT) n = L[(L.indexOf(n) + 1) % L.length]; M.cur = M.lastT = n; B.track.gain.setValueAtTime(0, ctx.currentTime); el.src = at(`${DIR}m_${n}.mp3`); el.play().catch(() => { M.cur = ''; M.rest = 4; });
}

let night0 = 0;
/** 매 프레임. e = { where: 'title'|'village'|'mine', x, z, yaw, hour, rain, wind, forest(0~1), fire: {d, x, z}|null, blaze(대장간 불의 세기 0~1), near(근접 화면), talk, feast, hush } */
export function ambience(dt, e) {
  if (!ctx) return; ear.x = e.x; ear.z = e.z; ear.yaw = e.yaw; const mine = e.where === 'mine', h = e.hour, T = ctx.currentTime;
  const day = clamp((h - 4.6) / 1.2, 0, 1) * clamp((20.0 - h) / 1.6, 0, 1), dark = 1 - day, q = e.talk ? 0.6 : 1, rain = mine ? 0 : e.rain || 0, k = mine || e.near ? 0.0 : 1;
  B.wet.gain.setTargetAtTime(mine ? 0.34 : 0.012, T, 0.4);
  loop('day', k * q * day * (0.55 + 0.45 * (e.forest || 0)) * (1 - rain * 0.85) * (h < 8 ? 1.25 : 1)); loop('night', k * q * dark * (1 - rain * 0.8) * 0.8); loop('wind', (mine ? 0 : e.near ? 0.12 : 0.28 + 0.9 * (e.wind || 0)) * q); loop('rain', rain * q * (e.near ? 0.5 : 1.1)); loop('cave', mine ? 0.9 * q : 0);
  let f = 0, p = 0; if (e.fire) { f = (0.95 / (1 + (e.fire.d / 1.7) ** 2) - 0.03) * (1 + 0.8 * (e.blaze || 0)); const dx = e.fire.x - e.x, dz = e.fire.z - e.z; p = clamp((dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / Math.max(e.fire.d, 1.2) * 0.7, -0.75, 0.75); } loop('fire', Math.max(0, f) * q, p, 0.25);
  for (const o of Object.values(LO)) if (o.src) { o.idle += dt; if (o.idle > 45) { o.src.stop(); o.src.disconnect(); o.src = null; o.idle = 0; } }   // 안 쓰는 소리는 내려놓는다 (휴대폰 기억 자리)
  if (!mine && dark > 0.7 && !rain && (night0 -= dt) < 0) { if (night0 > -5) play('owl', rnd(0.1, 0.3), { pan: rnd(-0.7, 0.7), cut: 1500 }); night0 = rnd(28, 80); }
  mood(e.hush ? 'hush' : e.where === 'title' ? 'title' : e.feast ? 'feast' : mine ? 'mine' : h < 5.5 || h >= 20.2 ? 'night' : h >= 17.2 ? 'dusk' : 'day'); music(dt);
}

export const sfx = {
  // ---- 광산: 곡괭이는 박히며 튕기고(돌), 쇠가 짧게 운다. 단단할수록·광맥일수록 살짝 높다
  // 성한 바위는 맑게 울리고, 금이 이어져 들뜬 바위(loose)는 낮고 속이 빈 소리가 난다 (현실: 광부가 천장을 두드려 보는 법). k = 가락
  strike(p = 1, tier = 1, vein = false, loose = 0, k = 0) {
    const v = (0.5 + 0.5 * p) * (1 + 0.12 * k), r = 1.05 + 0.05 * (tier - 1) + (vein ? 0.04 : 0) - 0.17 * loose; play('pick', 1.15 * v, { rate: r }); play('metal', 0.68 * v * (1 - 0.72 * loose), { rate: r + 0.05 });
    if (loose > 0.3) play('ram', 0.8 * (loose - 0.15) * v, { rate: 1.3 - 0.25 * loose, cut: 1600 }); if (p > 0.6) play('stones', (0.12 + 0.12 * loose) * v, { delay: 0.12, rate: 1.3 });
  },
  dribble(k = 0.6) { play('stones', 0.1 + 0.16 * k, { rate: rnd(1.5, 1.75) }); },
  weak() { play('clink', 0.7); play('stones', 0.12, { delay: 0.05, rate: 1.4 }); },
  /** 정: 깊이 들수록(원석이 드러날수록) 소리가 낮고 차분해진다 */
  chisel(cut, deep = 0) { play('chisel', cut ? 1 : 0.7, { rate: 1.07 - 0.2 * deep }); if (cut) play('stones', 0.2, { delay: 0.05, rate: 1.45 }); },
  rockCrack(k = 0.7) { play('pick', 0.2 + 0.36 * k, { rate: 1.45 - 0.12 * k }); },
  break() { play('rock', 1, { delay: 0.13 }); play('stones', 0.8, { delay: 0.34 }); },
  /** 금이 이어진 바위가 무너진다(r = 한 덩어리로 친 반지름 m): 뜯기는 소리 → 바닥에 쏟아지는 돌. 클수록 낮고 크다 */
  slab(r = 0.08) { const k = clamp(r / 0.17, 0.12, 1); play('rock', 0.42 + 0.6 * k, { rate: 1.3 - 0.42 * k }); play('stones', 0.3 + 0.55 * k, { rate: 1.22 - 0.3 * k, delay: 0.2 }); if (k > 0.55) play('ram', 0.7 * k, { rate: 0.85, delay: 0.24, cut: 1200 }); },
  /** 석영: 금이 가면 짧고 맑게, 깨지면 쨍하고 부서진다 */
  quartz(broke) { play('clink', broke ? 0.95 : 0.5, { rate: broke ? 1.18 : 1.5 }); if (broke) play('stones', 0.42, { rate: 1.65, delay: 0.05 }); },
  /** 떠낸 돌덩이가 땅에 떨어진다 */
  boulder() { play('rock', 1.15, { rate: 0.7 }); play('woodSet', 0.55, { rate: 0.55 }); play('stones', 0.6, { delay: 0.09, rate: 0.85 }); },
  pop() { play('chisel', 0.5, { rate: 0.8 }); play('put', 0.55, { i: 0, delay: 0.34 }); },
  gem() { play('harp', 0.9); },
  collapse() { play('cavein', 1.1); },
  wedge(k = 0) { play('wedge', 0.9, { rate: 1 + k * 0.18 }); },
  // ---- 나무 일
  // 도끼 세 번이 한 벌: 위 · 아래(얇게) · 가운데(낮고 굵게, 도끼밥이 뜯겨 떨어진다). 가락 k가 붙을수록 속이 찬 소리가 난다
  heft(p = 1) { play('whoosh', 0.14 + 0.2 * p, { rate: 0.84 + 0.14 * p }); },
  fell(p = 1, beat = 0, oak = false, k = 0) {
    const v = 0.55 + 0.45 * p, r = [0.97, 1.05, 0.88][beat] * (oak ? 1.07 : 0.97); play('axe', 1.05 * v, { rate: r }); if (beat === 1) play('hew', 0.2 * v, { rate: 0.9 * r, delay: 0.01 });
    if (beat === 2) { play('axe', (0.4 + 0.25 * k) * v, { rate: r * 0.8, delay: 0.012 }); play('fiber', (0.16 + 0.2 * k) * v, { rate: 1.6, delay: 0.05 }); play('woodSet', 0.1 + 0.12 * k, { rate: 1.9, delay: 0.36 }); }
  },
  limb(p = 1, cut = false, k = 0) { play('axe', 0.72 * (0.55 + 0.45 * p), { rate: 1.2 - 0.05 * k }); if (cut) { play('creak', 0.3, { rate: 1.3, delay: 0.02 }); play('fiber', 0.42, { rate: 1.6, delay: 0.03 }); play('thatch', 0.6, { rate: 0.85, delay: 0.32 }); } },
  /** 결이 갈라진다: 쩍 하고 두 쪽이 땅에 구른다. 덜 갈라지면 날이 물린 소리 */
  split(p = 1, open = false, knot = false, k = 0) {
    const v = 0.55 + 0.45 * p; if (!open) { play('axe', 0.85 * v, { rate: knot ? 0.84 : 0.98 }); play('creak', 0.2, { rate: 1.5, delay: 0.05 }); return; }
    play('axe', 0.95 * v, { rate: 0.9 - 0.04 * k }); play('knock2', 0.55 * v, { rate: 0.84 }); play('fiber', 0.38, { rate: 2, delay: 0.015 }); play('woodSet', 0.46, { rate: 1.34, delay: 0.42 }); play('woodSet', 0.34, { rate: 1.52, delay: 0.53 });
  },
  /** 남은 결이 버티며 운다 (x: 0 멀쩡 ~ 1 곧 끊어진다) */
  strain(x = 0.5) { play('creak', 0.12 + 0.5 * x, { rate: rnd(0.78, 0.95) - 0.14 * x, delay: 0.1 }); if (x > 0.5) play('fiber', 0.5 * (x - 0.4), { rate: 1.2, delay: 0.16 }); },
  /** 톱이 한 번 가고(밀기) 온다(당기기): 깊이 들수록 낮아진다 */
  stroke(push, depth = 0, k = 0) { play('saw', (push ? 0.95 : 0.7) * (0.85 + 0.15 * k), { rate: (push ? 0.8 : 0.71) - 0.1 * depth }); },
  dropLog(kg = 60) { const m = clamp(kg / 160, 0, 1); play('fiber', 0.28, { rate: 1.35 }); play('woodSet', 0.7 + 0.4 * m, { rate: 1.12 - 0.4 * m, delay: 0.1 }); if (m > 0.25) play('ram', 0.75 * m, { rate: 0.82, delay: 0.12 }); },
  armful() { for (let i = 0; i < 3; i++) play('woodSet', 0.26, { rate: 1.45 + 0.12 * i, delay: i * 0.1 }); },
  stack() { for (let i = 0; i < 3; i++) play('woodSet', 0.5 - 0.1 * i, { rate: 1.18 + 0.14 * i, delay: i * 0.1 }); },
  set() { play('rock', 0.6, { rate: 0.8 }); play('ram', 0.5, { rate: 0.9 }); },
  hew(p = 1) { play('hew', 0.6 + 0.5 * p); },
  creak() { play('creak', 1); play('fiber', 0.5, { delay: 0.1 }); },
  fiber() { play('fiber', 0.9); },
  crash() { play('treefall', 1.2); },
  thud() { play('woodSet', 0.75); },
  ram() { play('ram', 1.1); }, thatch() { play('thatch', 1.1); }, mud() { play('mud', 1); }, dig() { play('shovel', 1); }, drag() { play('drag', 1); },
  // ---- 산나물·호미질
  rustle(v = 0.5) { play('thatch', 0.55 * v, { rate: rnd(1.5, 1.8) }); }, bend(v = 0.5) { play('creak', 0.35 * v, { rate: rnd(1.7, 2.1) }); }, snap(r = 1) { play('fiber', 0.75, { rate: 1.9 * r }); play('chisel', 0.16, { rate: 0.62 * r }); }, pluck() { play('thatch', 0.55, { rate: rnd(1.9, 2.3) }); play('fiber', 0.28, { rate: 2.4 }); }, twist() { play('fiber', 0.5, { rate: 1.5 }); play('mud', 0.3, { rate: 1.6, delay: 0.05 }); },
  hoe(p = 0.5, hit = 0) { play('shovel', 0.35 + 0.65 * p, { rate: 1.42 - 0.34 * p }); play('mud', 0.22 + 0.4 * p, { rate: 1.12 - 0.2 * p }); if (hit > 0.05) play('hew', 0.25 + 0.45 * hit * p, { rate: 0.78, delay: 0.02 }); }, tug(f = 0.5) { play('fiber', 0.12 + 0.25 * f, { rate: 0.8 + 0.5 * f }); play('mud', 0.12 + 0.12 * f, { rate: 0.8 }); }, uproot(v = 1) { play('mud', 1.0 * v, { rate: 0.8 }); play('fiber', 0.6 * v, { rate: 0.95, delay: 0.03 }); play('stones', 0.18 * v, { delay: 0.22, rate: 1.4 }); },
  // ---- 길쌈: 낫질·훑기·째기·베틀·바늘·쪽물
  sickle(clean = 1) { play('slice', 0.85, { rate: 0.72 }); play('thatch', 0.8, { rate: 1.3, delay: 0.02 }); if (clean < 0.99) play('fiber', 0.4, { rate: 1.6 }); }, nick(v = 0.5) { play('chisel', 0.08 + 0.20 * v, { rate: 1.55 }); if (v > 0.7) play('fiber', 0.3, { rate: 2.2 }); },
  scrape(v = 0.5) { play('thatch', 0.10 + 0.20 * v, { rate: rnd(2.2, 2.7) }); }, part(v = 0.5) { play('thatch', 0.16 * v, { rate: rnd(2.7, 3.1) }); play('fiber', 0.05 * v, { rate: rnd(2.4, 2.9) }); }, wring(v = 0.5) { play('squish', 0.35 + 0.3 * v, { rate: rnd(0.82, 0.98) }); play('trickle', 0.12, { rate: 1.2 }); },
  treadle() { play('creak', 0.20, { rate: rnd(1.15, 1.35) }); play('woodSet', 0.12, { rate: 1.9, delay: 0.05 }); }, shuttle() { play('whoosh', 0.26, { rate: rnd(1.45, 1.6) }); }, catch() { play('knock', 0.36, { rate: rnd(1.3, 1.45) }); }, reed(v = 1) { play('woodSet', 0.50 + 0.2 * v, { rate: rnd(1.28, 1.36) }); play('cloth', 0.30, { rate: 1.7 }); },
  needle(u) { play('cloth', 0.13, { rate: rnd(2.0, 2.4) }); play('tick', 0.10, { rate: u ? 1.7 : 1.95 }); }, dip() { play('plop', 0.9, { rate: 0.8 }); play('squish', 0.35, { delay: 0.08, rate: 0.85 }); }, drip() { play('trickle', 0.85); play('squish', 0.25, { rate: 0.9 }); },
  // ---- 부엌 (fx2: 도마·솥·지글거림)
  log() { play('woodSet', 0.5, { rate: 1.45 }); play('kindle', 0.7, { delay: 0.25, rate: 1.1 }); }, unlog() { play('woodSet', 0.35, { rate: 1.7 }); play('stones', 0.12, { rate: 1.5, delay: 0.06 }); },
  slice(t = 0.012) { play('slice', 0.9, { rate: rnd(0.96, 1.08) - Math.min(0.12, t * 2) }); },
  plop() { play('plop', 0.9); play('plop', 0.6, { delay: 0.12, rate: 1.2 }); }, trickle() { play('trickle', 0.8); }, squish(v = 0.5) { play('squish', 0.5 + 0.4 * v, { rate: rnd(0.9, 1.1) }); }, sip() { play('swallow', 0.55, { delay: 0.45 }); play('bowl', 0.25, { rate: 1.3 }); },
  sizzle(v = 0.5) { play('sizzle', 0.8 * v); }, toss(v = 1) { play('drag', 0.26, { rate: rnd(1.9, 2.2) }); play('sizzle', 0.40 + 0.40 * v, { delay: 0.10, rate: 1.1 }); }, brush() { play('thatch', 0.30, { rate: 2.0 }); play('thatch', 0.22, { rate: 2.3, delay: 0.28 }); }, scrub() { play('thatch', 0.75, { rate: rnd(1.05, 1.25) }); play('drag', 0.15, { rate: rnd(1.7, 2.0) }); },
  lid(v = 1) { play('lid', 0.9 * v); }, rattle(v = 0.3) { play('lid', 0.35 * v, { rate: rnd(1.15, 1.4) }); }, crackle() { play('kindle', 0.6, { rate: 1.3 }); }, hiss() { play('quench', 0.9, { rate: 1.1 }); }, dish(q = 1) { play('bowl', 0.8); if (q > 1) play('harp', 0.55, { delay: 0.12 }); },
  simmer(v = 0, lidded = 0) { if (!ctx) return; loop('boil', v * (lidded ? 0.12 : 1), 0, 0.25); loop('boilLid', v * (lidded ? 1 : 0), 0, 0.25); }, frying(v = 0) { if (ctx) loop('fry', v, 0, 0.12); },
  // ---- 대장간
  anvil(p = 1, T = 0.8, dull = false) { const v = 0.5 + 0.5 * p; if (dull) play('anvilDull', 1.1 * v); else play('anvil', 1.05 * v, { rate: 0.97 + 0.12 * Math.max(0, 1 - T) }); },
  /** 풀무: 누르면 바람이 숯 사이로 들어가 불이 으르렁대고(q = 불이 센 만큼), 들리면 가죽이 숨을 들이켠다 */
  bellows(q = 0.5) { play('bellows', 0.85 + 0.3 * q, { rate: 1.14 - 0.08 * q }); if (q > 0.12) play('kindle', 0.5 * q, { rate: 0.72, delay: 0.05 }); }, inhale() { play('bellows', 0.34, { rate: 1.34, cut: 900 }); play('creak', 0.07, { rate: rnd(1.4, 1.6), delay: 0.03 }); },
  /** 쇳덩이를 끌어낸다: 숯이 무너지고, 무른 덩이가 돌바닥에 털썩 */
  bloom(kg = 3) { const m = clamp(kg / 12, 0, 1); play('kindle', 1); play('drag', 0.5, { rate: 1.1 }); play('stones', 0.4, { rate: 0.9, delay: 0.1 }); play('ram', 0.6 + 0.4 * m, { rate: 1.05 - 0.25 * m, delay: 0.88 }); play('metal', 0.35, { rate: 0.7, delay: 0.88 }); play('harp', 0.8, { delay: 1.15 }); },
  /** 쇠꼬챙이로 쇠똥 길을 뚫는다: 쇠가 굳은 껍질을 깨고, 불이 훅 밀려 나온다 */
  slag() { play('wedge', 0.7, { rate: 0.85 }); play('stones', 0.35, { rate: 0.95, delay: 0.05 }); play('kindle', 1.2, { delay: 0.10 }); },
  steam(v = 1) { play('quench', 1.2 * v); }, crack() { play('wedge', 0.9, { rate: 0.8 }); play('stones', 0.4, { delay: 0.05 }); }, kindle(v = 1) { play('kindle', 1.3 * v); },
  // ---- 붓기·보석 갈기 (fx3)
  /** 판에 문지르는 한 번: 사암은 굵게, 금강사는 잘게, 가죽은 부드럽게. 물이 마르면 높고 날카롭게 긁힌다 */
  grind(push, st = 'rough', dry = false, k = 0) { const v = (push ? 1 : 0.72) * (0.85 + 0.15 * Math.min(1, k / 4)); if (st === 'polish') { play('cloth', 0.95 * v, { rate: push ? 1.1 : 0.95 }); play('grind', (dry ? 0.36 : 0.12) * v, { rate: 1.5, cut: 2600 }); } else play('grind', (st === 'rough' ? 1.05 : 0.68) * v * (dry ? 1.15 : 1), { rate: (st === 'rough' ? 0.92 : 1.3) * (dry ? 1.22 : 1) * (push ? 1 : 0.92), cut: dry ? 0 : st === 'rough' ? 5200 : 4200 }); },
  wetten(powder) { if (powder) { play('cloth', 0.6, { rate: 1.35 }); play('put', 0.18, { i: 1, rate: 1.4, delay: 0.12 }); } else { play('trickle', 0.65, { rate: 1.3 }); play('plop', 0.35, { rate: 1.3, delay: 0.12 }); } },
  /** 찌꺼기 걷기 · 쇳물 붓기(걸쭉하게 흐르고 흙이 지글거린다) · 거푸집 두드리기(마지막에 무너진다) · 테두리 눌러 접기 */
  dross() { play('grind', 0.34, { rate: 1.6, cut: 3000, delay: 0.08 }); play('stones', 0.14, { rate: 1.5, delay: 0.3 }); }, melt() { play('trickle', 0.8, { rate: 0.6 }); play('kindle', 0.7, { rate: 0.85 }); play('quench', 0.14, { rate: 0.8, delay: 0.1 }); },
  clay(open) { play('put', 0.75, { i: 0, rate: 0.8 }); play('stones', open ? 0.8 : 0.32, { rate: open ? 0.95 : 1.25, delay: 0.04 }); if (open) play('rock', 0.5, { rate: 1.15, delay: 0.05 }); }, press() { play('tick', 0.5, { rate: 0.8, delay: 0.04 }); play('clink', 0.14, { rate: 1.5, delay: 0.1 }); },
  bell() { play('bell', 1); play('bell', 0.6, { delay: 1.0 }); },
  // ---- 손·물건
  swish() { play('whoosh', 0.8); }, coin() { play('coin', 0.9); }, page() { play('page', 0.9); }, eat() { play('eat', 0.9); play('eat', 0.8, { delay: 0.42 }); play('swallow', 0.7, { delay: 1.0 }); }, bowl() { play('bowl', 0.8); },
  put(wood) { play('put', 0.9, { i: wood ? 1 : 0 }); }, cloth() { play('cloth', 0.9); }, door(open = true) { play(open ? 'doorOpen' : 'doorClose', 1); }, shake() { play('clink', 0.4); },
  ok() { play('tick', 0.9); }, no() { play('dull', 0.75); },
  descend() { play('doorOpen', 0.9); play('stepWood', 0.9, { delay: 0.35 }); play('stepWood', 0.8, { delay: 0.8 }); cue('under', 0.75, 0.3); },
  // ---- 곡
  quest() { play('page', 0.6); cue('quest', 0.85); }, chapter() { cue('chapter', 1, 0.05); }, level() { cue('level', 0.8); }, feat() { cue('feat', 0.8); }, sleep() { cue('sleep', 0.9, 0.05); }, finale() { cue('finale', 1, 0); },
  // ---- 발소리·남이 일하는 소리
  step(kind, v = 0.6, at = null) { if (kind === 'grass') play('stepDirt', v * 0.34, { at, rate: rnd(0.8, 0.95) }); play({ stone: 'stepStone', dirt: 'stepDirt', wood: 'stepWood', grass: 'stepGrass' }[kind] || 'stepDirt', v, { at, rate: rnd(0.95, 1.05) }); },
  work(kind, at) { if (kind === 'anvil') play('anvil', 0.95, { at }); else if (kind === 'wood') play('axe', 0.8, { at }); else if (kind === 'stone') play('chisel', 0.9, { at }); else play('shovel', 0.35, { at, rate: 1.2 }); },
  climb() { play('stepWood', 1); play('stepWood', 0.9, { delay: 0.42 }); play('stepWood', 0.8, { delay: 0.86 }); }, pour() { play('shovel', 0.7); play('stones', 0.9, { delay: 0.18 }); }, iron() { play('clink', 0.8); },
  land(v = 1) { play('stepDirt', v); },
};

// 곡괭이가 골라 쓰는 벌의 번호 (차례는 tools/sound/build.py의 stone): LIME = 석회암에서 나는 쇳소리, FLINT = 석영에서 나는 더 밝은 쇳소리
const LIME = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], FLINT = [0, 2, 3, 4, 7, 8, 10, 11, 12], FIVE = [0, 1, 2, 3, 4], EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
/** 채광 시험판의 바위 소리 (묶음 fx4: 돌이 떨어지고 깨지는 녹음). 나무와 자갈 녹음은 쓰지 않는다(사용자 지적: "합판위에 자갈떨어지는거같아")
 *  떨어진 돌은 저마다 제 무게대로 한 번씩 울린다: 무거울수록 낮고 크다 */
export const rock = {
  /** 곡괭이: 칠 때마다 쇠가 깡 하고 운다. 세 겹을 그때그때 골라 겹친다: 또렷한 쇳소리 kang · 진짜 곡괭이가 암벽을 치는 소리 bite · 쇠끝이 바위에 닿는 마른 소리 tak. 그래서 같은 소리가 거듭 나지 않는다
   *  곡괭이 머리는 한 덩이 쇠라 우는 높이는 그대로 두고(모두 한 쇠의 높이에 맞춰 구웠다), 세게 칠수록 크고 밝다. 석영처럼 단단한 돌에서는 더 밝다. 들뜬 바위(loose)를 쳐도 쇳소리를 죽이지 않는다: 치는 자리는 거의 언제나 금이 간 데라 여기서 죽이면 늘 둔하게 들린다 */
  blow(p = 1, hard = false, loose = 0) {
    const v = 0.45 + 0.55 * p, o = { rate: rnd(0.994, 1.006), fix: true, cut: 2600 + 8000 * p + (hard ? 6000 : 0) };
    play('kang', v * rnd(0.92, 1.08), { ...o, bag: hard ? FLINT : LIME }); play('bite', v * rnd(0.85, 1.15), { ...o, bag: FIVE }); play('tak', v * rnd(0.8, 1.2) * (hard ? 1.3 : 1), { ...o, bag: EIGHT });
    play('rockM', 0.06 + 0.12 * p, { rate: 1.3 - 0.1 * loose }); if (loose > 0.3) play('loose', 0.15 * (loose - 0.15) * v, { rate: 1.1 - 0.15 * loose });
  },
  tap(cut, deep = 0) { play('chisel', cut ? 1 : 0.7, { rate: 1.07 - 0.2 * deep }); if (cut) play('rockS', 0.2, { rate: 1.4, delay: 0.02 }); },
  /** 떨어지지는 않고 금만 간다 */
  crack(k = 0.7) { play('rockS', 0.16 + 0.26 * k, { rate: 1.2 - 0.15 * k }); },
  /** 벽에서 떨어져 나온다 (kg = 한 번에 떨어진 무게). 깡 소리를 덮지 않게 조금 뒤에 나고 그보다 작다 */
  tear(kg = 1) { const k = clamp(Math.sqrt(kg / 6), 0.2, 1); play('tear', 0.1 + 0.4 * k, { rate: 1.28 - 0.36 * k, delay: 0.085 }); },
  /** 큰 바위: 둘레가 끊긴다 (아직 걸려 있다) → 통째로 떨어져 나온다 */
  rip() { play('rip', 0.8); }, burst() { play('burst', 1.1); },
  /** 돌 하나가 바닥이나 더미에 닿는다 (v = 부딪는 빠르기 m/s) */
  land(kg, v, delay = 0) {
    const q = Math.min(1.2, v / 4.2); if (kg >= 9) return play('rockL', 1.05 * q ** 0.8, { rate: clamp(Math.cbrt(28 / kg), 0.82, 1.25), delay });
    if (kg >= 0.7) play('rockM', (0.36 + 0.5 * Math.min(1, Math.sqrt(kg / 6))) * q, { rate: clamp(Math.cbrt(2.5 / kg), 0.74, 1.4), delay }); else play('rockS', (0.1 + 0.5 * Math.sqrt(kg / 0.7)) * q * rnd(0.7, 1.1), { rate: clamp(Math.cbrt(0.22 / kg), 0.8, 1.5), delay });
  },
  trickle(k = 0.6) { play('grit', 0.2 + 0.2 * k, { rate: rnd(0.95, 1.1) }); },
  /** 석영: 금이 가면 짧고 맑게, 깨지면 쨍하고 부서진다 */
  quartz(broke) { play('clink', broke ? 0.95 : 0.5, { rate: broke ? 1.18 : 1.5 }); if (broke) play('rockS', 0.34, { rate: 1.5, delay: 0.03 }); }
};
/** 자동 확인용 */
export const soundState = () => ({ ctx: ctx && ctx.state, fx: fx.map((q) => ({ n: Object.keys(q.s).length, off: q.off, len: q.buf.duration })), loops: Object.fromEntries(Object.entries(LO).map(([k, o]) => [k, [!!o.src, +o.g.gain.value.toFixed(3)]])), music: { mood: M.mood, cur: M.cur, rest: +M.rest.toFixed(1), v: B.track && +B.track.gain.value.toFixed(2), t: el && el.currentTime }, wet: B.wet && B.wet.gain.value });
