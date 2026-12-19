// 의식주 — 합성 효과음 (WebAudio, 파일 없음)
let ctx = null;
let muted = false;

export function unlock() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}
export const setMuted = (m) => { muted = m; };
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.2, slide = 1, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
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
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

// 소리 모음: 압축기로 한데 묶어 또렷하고 단단하게 (큰 소리가 찢어지지 않게)
let bus = null;
function out() {
  if (!bus) {
    bus = ctx.createDynamicsCompressor();
    bus.threshold.value = -16; bus.knee.value = 8; bus.ratio.value = 5; bus.attack.value = 0.002; bus.release.value = 0.12;
    const mk = ctx.createGain(); mk.gain.value = 2.2;   // 눌린 만큼 다시 키운다
    bus.connect(mk).connect(ctx.destination);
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
export const sfx = {
  hit(tier = 1) { noise(0.12, 0.35, 2500, 0.15); tone(900 + tier * 250, 0.12, 'triangle', 0.12, 0.8, 0.15); },
  // 곡괭이 내려치기: 묵직한 쿵 + 바위 부서지는 소리 + 쇳소리 + 돌 부스러기 (세게 칠수록 크다)
  // (현실: 쇠 곡괭이 끝이 돌에 박히는 '칵' 하는 날카로운 소리 + 곡괭이 머리가 짧게 울림 + 돌이 바스러지는 자글자글한 소리 + 부스러기 굴러떨어짐.
  //  단단한 돌일수록 쇳소리가 높고 길다)
  strike(p = 1, tier = 1, vein = false) {
    const k = 0.45 + 0.55 * p, hard = Math.min(1, (tier - 1) / 3);
    nz(0.014, 0.9 * k, 'highpass', 2600, 0.7);                       // 칵: 쇠끝이 돌에 닿는 순간
    ring(1850 + tier * 260 + (vein ? 300 : 0), 0.16 + 0.14 * hard + (vein ? 0.06 : 0), 0.16 * k);   // 곡괭이 머리 울림
    for (let i = 0; i < 4 + Math.round(p * 3); i++) nz(0.02 + Math.random() * 0.035, (0.25 + Math.random() * 0.3) * k, 'bandpass', 1400 + Math.random() * 2600, 1.4, 0.004 + Math.random() * 0.07);   // 바스러짐
    nz(0.07, 0.35 * k, 'lowpass', 900, 0.8, 0.003);                  // 몸통: 짧고 단단하게 (둔탁한 쿵은 뺀다)
    tone(170 - 40 * p, 0.07, 'sine', 0.22 * k, 0.6);
    for (let i = 0; i < 3; i++) nz(0.012, 0.08 * k, 'highpass', 3000 + Math.random() * 2000, 0.7, 0.16 + Math.random() * 0.35);   // 굴러떨어지는 부스러기
  },
  break() { noise(0.3, 0.45, 1200, 0.15); tone(220, 0.25, 'sine', 0.2, 0.5, 0.15); },
  gem() { [0, 0.07, 0.14].forEach((d, i) => tone(1200 + i * 400, 0.25, 'sine', 0.12, 1, 0.3 + d)); },
  weak() { tone(1800, 0.08, 'square', 0.05, 0.9, 0.15); noise(0.05, 0.2, 4000, 0.15); },
  tapOre() { tone(1500, 0.14, 'triangle', 0.12, 0.98); tone(2250, 0.2, 'sine', 0.05, 1, 0.02); },
  tapNear() { tone(700, 0.12, 'triangle', 0.1, 0.95); noise(0.05, 0.08, 2500); },
  tapNone() { noise(0.08, 0.15, 900); tone(240, 0.06, 'sine', 0.06, 0.8); },
  chisel(cut) { nz(0.01, 0.5, 'highpass', 3500); ring(3100, 0.12, 0.07); nz(0.05, cut ? 0.28 : 0.12, 'bandpass', 2800, 1.2, 0.004); if (cut) nz(0.2, 0.08, 'highpass', 2500, 0.7, 0.04); },
  // 금 간 바위가 덩어리째 떨어짐: 쩍 갈라지는 소리 → 바닥에 쿵 (클수록 낮고 크다)
  slab(r = 0.04) {
    const k = Math.min(1, r / 0.08);
    noise(0.1, 0.3 + 0.2 * k, 2600, 0.03);
    noise(0.25 + 0.3 * k, 0.25 + 0.3 * k, 450 - 150 * k, 0.32);
    tone(90 - 30 * k, 0.25, 'sine', 0.2 + 0.25 * k, 0.5, 0.32);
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
  // 모루에 망치: 쨍 하는 쇳소리 (뜨거울수록 둔하고, 식을수록 높고 날카롭다)
  anvil(p = 1, T = 0.8) {
    const k = 0.5 + 0.5 * p, cold = Math.max(0, 1 - T);
    tone(900 + cold * 900, 0.35 + cold * 0.3, 'triangle', 0.16 * k, 0.98);
    tone(2400 + cold * 1200, 0.25, 'sine', 0.07 * k, 1);
    noise(0.06, 0.35 * k, 3000);
  },
  // 풀무: 가죽 주머니가 훅 하고 바람을 밀어 넣는다
  bellows(q = 1) { noise(0.35, 0.12 + 0.08 * q, 500); noise(0.2, 0.05, 1600, 0.1); },
  swish() { noise(0.12, 0.08, 800); },
  coin() { tone(1300, 0.08, 'square', 0.06); tone(1750, 0.15, 'square', 0.06, 1, 0.07); },
  ok() { tone(660, 0.1, 'triangle', 0.12); tone(990, 0.18, 'triangle', 0.12, 1, 0.08); },
  no() { tone(220, 0.15, 'square', 0.06, 0.8); },
  descend() { tone(500, 0.6, 'sine', 0.15, 0.3); noise(0.5, 0.1, 600); },
};
