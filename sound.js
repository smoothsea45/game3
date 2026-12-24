// 의식주 — 합성 효과음 (WebAudio, 파일 없음)
let ctx = null;
let muted = false;

export function unlock() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  loadSamples();
}

// 녹음 소리: 실제 곡괭이로 돌을 친 소리 + 가벼운 쇳소리 (Kenney Impact Sounds, CC0 — assets/sfx/Kenney-Impact-Sounds-License.txt)
// 합성으로는 실제 같은 '깡'이 안 나서 녹음을 쓴다. 불러오기 전·실패 시엔 합성 소리로 대신한다.
const SAMPLES = {
  pick: [0, 1, 2, 3, 4].map((i) => `assets/sfx/pick${i}.mp3`),     // impactMining: 곡괭이가 돌에 박힘
  metal: [0, 1, 2, 3, 4].map((i) => `assets/sfx/metal${i}.mp3`),   // impactMetal_light: 쇠가 울리는 깡
};
const bufs = {}, lastPlayed = {};
let sampling = false;
function loadSamples() {
  if (sampling || !ctx) return;
  sampling = true;
  for (const [name, urls] of Object.entries(SAMPLES)) {
    bufs[name] = [];
    for (const url of urls) {
      fetch(url).then((r) => r.arrayBuffer())
        .then((a) => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)))   // 옛 사파리는 콜백 방식만 된다
        .then((b) => bufs[name].push(b)).catch(() => { /* 합성으로 대신 */ });
    }
  }
}
// 녹음 하나 틀기 (바로 전 것과 다른 것으로). 아직 없으면 false
function play(name, vol, rate = 1, delay = 0) {
  const list = bufs[name];
  if (!ctx || muted || !list || !list.length) return !!muted;
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === lastPlayed[name]) i = (i + 1) % list.length;
  lastPlayed[name] = i;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = list[i]; src.playbackRate.value = rate; g.gain.value = vol;
  src.connect(g).connect(line('sfx')); src.start(ctx.currentTime + delay);
  return true;
}
// 줄기: 일하는 소리(sfx)·둘레 소리(amb)·음악(music) → 설정의 볼륨이 곱해진다
const VOL = { sfx: 1, amb: 0.8, music: 0.7 }, lines = {};
function line(k) { if (!lines[k]) { const g = ctx.createGain(); g.gain.value = VOL[k] ** 1.6; g.connect(ctx.destination); lines[k] = g; } return lines[k]; }
export function setVolumes(o) { for (const k of Object.keys(VOL)) { if (o[k] != null) VOL[k] = o[k]; if (lines[k]) lines[k].gain.setTargetAtTime(VOL[k] ** 1.6, ctx.currentTime, 0.05); } muted = VOL.sfx <= 0; }

function tone(freq, dur, type = 'sine', vol = 0.2, slide = 1, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(line('sfx'));
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.3, cutoff = 2000, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(line('sfx'));
  src.start(t);
}

// 소리 모음: 압축기로 한데 묶어 또렷하고 단단하게 (큰 소리가 찢어지지 않게)
let bus = null;
function out() {
  if (!bus) {
    bus = ctx.createDynamicsCompressor();
    bus.threshold.value = -16; bus.knee.value = 8; bus.ratio.value = 5; bus.attack.value = 0.002; bus.release.value = 0.12;
    const mk = ctx.createGain(); mk.gain.value = 1.85;   // 눌린 만큼 다시 키운다
    bus.connect(mk).connect(line('sfx'));
  }
  return bus;
}
// 걸러 낸 잡음 한 토막: type = lowpass·highpass·bandpass, 빠르게 솟고 지수로 사그라든다
function nz(dur, vol, type, freq, q = 1, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out());
  src.start(t); src.stop(t + dur + 0.02);
}
// 쇠가 울리는 소리: 맞지 않는 배음(쇠 덩이의 고유 진동) 몇 개가 짧게
function ring(f0, dur, vol, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  [[1, 1, 1], [2.76, 0.55, 0.6], [5.4, 0.3, 0.35], [8.9, 0.15, 0.2]].forEach(([r, v, dk]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f0 * r * (1 + (Math.random() - 0.5) * 0.01);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * dk);
    o.connect(g).connect(out()); o.start(t); o.stop(t + dur * dk + 0.02);
  });
}
// 깡: 쇠 덩이가 맞아 울림 — 기음과 배음마다 살짝 어긋난 짝을 둬 '왕왕' 맥놀이가 나고, 처음엔 확 줄다가 길게 끈다
function clang(f0, dur, vol, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  [[1, 1, 1, 'triangle'], [1.007, 0.55, 0.9, 'sine'], [2.756, 0.42, 0.55, 'sine'], [2.775, 0.25, 0.5, 'sine'], [5.404, 0.2, 0.3, 'sine'], [8.93, 0.1, 0.18, 'sine']].forEach(([r, v, dk, type]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = f0 * r, d = dur * dk;
    o.type = type;
    o.frequency.setValueAtTime(f * 1.015, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.001);
    g.gain.exponentialRampToValueAtTime(vol * v * 0.45, t + 0.045); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out()); o.start(t); o.stop(t + d + 0.02);
  });
}
export const sfx = {
  hit(tier = 1) { noise(0.12, 0.35, 2500, 0.15); tone(900 + tier * 250, 0.12, 'triangle', 0.12, 0.8, 0.15); },
  // 곡괭이 내려치기: 실제 녹음 우선. 녹음이 없을 때만 아래 합성 '깡'
  // (현실: 강철 곡괭이로 굳은 바위를 치면 날이 박히지 못하고 튕기며 '깡' 하고 울린다. 단단할수록 높고 길다.
  //  게임 편의: 매 타격 음높이를 조금씩 흔들어 같은 소리 반복감을 줄인다)
  strike(p = 1, tier = 1, vein = false) {
    const k = 0.45 + 0.55 * p, hard = Math.min(1, (tier - 1) / 3);
    // 녹음: 단단할수록·광맥일수록 살짝 높게, 매번 조금씩 다르게 (게임 편의: 재생 속도로 음높이를 흔든다)
    const rate = (1 + 0.05 * (tier - 1) + (vein ? 0.04 : 0)) * (0.97 + Math.random() * 0.06);
    const v = 0.62 * (0.5 + 0.5 * p);   // 두 녹음을 겹쳐도 찢어지지 않게
    if (play('pick', v, rate)) { play('metal', v * 0.6, rate * (0.98 + Math.random() * 0.04)); return; }
    const f0 = 1050 + tier * 110 + (vein ? 140 : 0) + (Math.random() - 0.5) * 60;
    clang(f0, 0.5 + 0.3 * hard + (vein ? 0.1 : 0), 0.5 * k);            // 깡
    nz(0.03, 0.18 * k, 'lowpass', 1500, 0.8);                          // 맞는 순간의 짧은 몸통(울림 머리를 단단하게)
  },
  // 돌이 갈라져 떨어짐(채석·원석 깨짐): 갈라지는 딱 + 떨어진 돌이 부딪는 탁 (녹음)
  break() {
    if (play('pick', 0.6, 1.15 + Math.random() * 0.1, 0.15)) { play('pick', 0.45, 0.9 + Math.random() * 0.1, 0.42); return; }
    noise(0.08, 0.35, 3000, 0.15);
  },
  // 광맥 따라 금이 감: 짧고 높은 돌 딱 (녹음)
  rockCrack() { if (!play('pick', 0.3, 1.35 + Math.random() * 0.1)) noise(0.05, 0.25, 3500); },
  gem() { [0, 0.07, 0.14].forEach((d, i) => tone(1200 + i * 400, 0.25, 'sine', 0.12, 1, 0.3 + d)); },
  weak() { tone(1800, 0.08, 'square', 0.05, 0.9, 0.15); noise(0.05, 0.2, 4000, 0.15); },
  tapOre() { tone(1500, 0.14, 'triangle', 0.12, 0.98); tone(2250, 0.2, 'sine', 0.05, 1, 0.02); },
  tapNear() { tone(700, 0.12, 'triangle', 0.1, 0.95); noise(0.05, 0.08, 2500); },
  tapNone() { noise(0.08, 0.15, 900); tone(240, 0.06, 'sine', 0.06, 0.8); },
  chisel(cut) { nz(0.01, 0.5, 'highpass', 3500); ring(3100, 0.12, 0.07); nz(0.05, cut ? 0.28 : 0.12, 'bandpass', 2800, 1.2, 0.004); if (cut) nz(0.2, 0.08, 'highpass', 2500, 0.7, 0.04); },
  // 금 간 바위가 덩어리째 떨어짐: 돌덩이가 바닥 돌에 부딪는 '딱' (녹음, 클수록 살짝 낮고 크다). 둔탁한 합성 '쿵'은 싸구려 같아 뺀다
  // (현실: 굳은 바위 조각이 바위 바닥에 떨어지면 낮은 쿵보다 단단한 돌끼리 부딪는 딱·탁 소리가 난다)
  slab(r = 0.04) {
    const k = Math.min(1, r / 0.08);
    if (play('pick', 0.3 + 0.35 * k, (1.2 - 0.3 * k) * (0.95 + Math.random() * 0.1), 0.3)) return;
    noise(0.06, 0.25, 3000, 0.3);
  },
  // 마지막 켜가 깨지며 원석이 튀어나옴
  pop() { noise(0.14, 0.45, 3500); tone(420, 0.18, 'triangle', 0.12, 0.6); tone(1700, 0.22, 'sine', 0.06, 1, 0.05); },
  crack() { noise(0.18, 0.35, 3000); tone(900, 0.2, 'sawtooth', 0.05, 0.4); },
  collapse() { noise(1.6, 0.5, 500); noise(1.0, 0.3, 1500, 0.2); tone(70, 1.2, 'sine', 0.25, 0.6); },
  ping() { tone(2200, 0.18, 'sine', 0.1, 1.02); tone(3300, 0.12, 'sine', 0.05, 1, 0.03); },
  thud() { noise(0.12, 0.3, 500); tone(110, 0.12, 'sine', 0.15, 0.6); },
  creak() { tone(140, 0.5, 'sawtooth', 0.04, 1.6); noise(0.4, 0.05, 900); },
  // 도끼가 나무에 박힘: 둔탁한 퍽 + 나뭇결 찢기는 소리 (참나무는 더 높고 단단하다)
  chop(p = 1, hard = false) {
    const k = 0.45 + 0.55 * p;
    tone(hard ? 260 : 190, 0.09, 'triangle', 0.3 * k, 0.55);
    noise(0.05, 0.45 * k, hard ? 3200 : 2200);
    noise(0.18, 0.18 * k, 900, 0.02);
  },
  // 톱 한 번 밀고 당기기: 쓱-싹 (박자가 어긋나면 끼는 소리)
  saw(q = 1) {
    noise(0.22, 0.14, 3800);
    noise(0.2, 0.12, 2600, 0.26);
    if (q < 0.5) tone(180, 0.15, 'sawtooth', 0.05, 0.7, 0.05);
  },
  // 큰 나무가 땅에 닿음
  crash() { noise(1.1, 0.55, 700); tone(60, 0.9, 'sine', 0.35, 0.55); noise(0.6, 0.25, 2500, 0.05); },
  // 모루에 망치: 녹음 쇳소리. 제대로 치면 맑고, 같은 자리·식은 쇠를 치면 둔하다
  anvil(p = 1, T = 0.8, dull = false) {
    const k = 0.5 + 0.5 * p;
    if (play('metal', (dull ? 0.35 : 0.7) * k, dull ? 0.55 : 0.8 + 0.25 * Math.max(0, 1 - T))) { play('pick', (dull ? 0.4 : 0.22) * k, dull ? 0.6 : 0.9); return; }
    tone(900, 0.35, 'triangle', 0.16 * k, 0.98); noise(0.06, 0.35 * k, 3000);
  },
  // 풀무: 가죽 주머니가 훅 하고 바람을 밀어 넣는다
  bellows(q = 1) { noise(0.35, 0.12 + 0.08 * q, 500); noise(0.2, 0.05, 1600, 0.1); },
  // 달군 쇠를 물에: 치이익
  steam() { noise(1.1, 0.3, 5200); noise(0.5, 0.2, 2600, 0.04); },
  swish() { noise(0.12, 0.08, 800); },
  coin() { tone(1300, 0.08, 'square', 0.06); tone(1750, 0.15, 'square', 0.06, 1, 0.07); },
  ok() { tone(660, 0.1, 'triangle', 0.12); tone(990, 0.18, 'triangle', 0.12, 1, 0.08); },
  no() { tone(220, 0.15, 'square', 0.06, 0.8); },
  descend() { tone(500, 0.6, 'sine', 0.15, 0.3); noise(0.5, 0.1, 600); },
};
