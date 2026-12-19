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
    const mk = ctx.createGain(); mk.gain.value = 1.85;   // 눌린 만큼 다시 키운다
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
// 끼긱: 쇠끝이 박히지 못하고 돌 위를 미끄러짐 — 붙었다 튀었다(달라붙음-미끄럼) 하는 짧은 쇳소리 마디들
function scrape(dur, vol, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; bp.type = 'bandpass'; bp.Q.value = 7;
  let f = 2600 + Math.random() * 900;
  o.frequency.setValueAtTime(f / 4, t); bp.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t);
  for (let x = 0; x < dur;) {                                         // 마디마다 붙었다(조용) 튀었다(끽)
    const on = 0.008 + Math.random() * 0.018, off = 0.004 + Math.random() * 0.014;
    f *= 0.96 + Math.random() * 0.1;
    o.frequency.setValueAtTime(f / 4, t + x); bp.frequency.setValueAtTime(f, t + x);
    const v = vol * (1 - x / dur) * (0.5 + Math.random() * 0.5);
    g.gain.setValueAtTime(0.0001, t + x); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + x + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + x + on);
    nz(0.004, v * 0.8, 'highpass', 4000, 0.7, delay + x);              // 마디 머리의 딱
    x += on + off;
  }
  o.connect(bp).connect(g).connect(out()); o.start(t); o.stop(t + dur + 0.05);
}
// 짤깍: 튄 돌 조각이 곡괭이 머리·자루쇠에 부딪는 짧은 두 번 딸깍
function clack(vol, delay = 0) {
  const gap = 0.018 + Math.random() * 0.02;
  nz(0.006, vol, 'highpass', 3500, 0.7, delay); ring(3800 + Math.random() * 800, 0.05, vol * 0.25, delay);
  nz(0.005, vol * 0.7, 'highpass', 4200, 0.7, delay + gap); ring(4400 + Math.random() * 800, 0.04, vol * 0.18, delay + gap);
}
export const sfx = {
  hit(tier = 1) { noise(0.12, 0.35, 2500, 0.15); tone(900 + tier * 250, 0.12, 'triangle', 0.12, 0.8, 0.15); },
  // 곡괭이 내려치기: 깡! + 끼긱(날이 미끄러짐) + 짤깍(튄 조각) — 쇠 곡괭이 머리가 단단한 돌에 튕기며 길게 울리고, 돌 부스러기는 작게 깔린다
  // (현실: 강철 곡괭이로 굳은 바위를 치면 날이 박히지 못하고 튕기며 '깡' 하고 울린다. 단단할수록 높고 길다.
  //  게임 편의: 매 타격 음높이를 조금씩 흔들어 같은 소리 반복감을 줄인다)
  strike(p = 1, tier = 1, vein = false) {
    const k = 0.45 + 0.55 * p, hard = Math.min(1, (tier - 1) / 3);
    const f0 = 1050 + tier * 110 + (vein ? 140 : 0) + (Math.random() - 0.5) * 60;
    nz(0.008, 0.55 * k, 'highpass', 3200, 0.7);                         // ㄲ: 쇠끝이 돌에 닿는 순간
    clang(f0, 0.5 + 0.3 * hard + (vein ? 0.1 : 0), 0.3 * k);            // 깡: 곡괭이 머리 울림
    nz(0.035, 0.22 * k, 'lowpass', 1300, 0.8, 0.002);                  // 짧은 몸통
    for (let i = 0; i < 2 + Math.round(p * 2); i++) nz(0.02 + Math.random() * 0.03, (0.08 + Math.random() * 0.1) * k, 'bandpass', 1800 + Math.random() * 2400, 1.4, 0.01 + Math.random() * 0.06);   // 돌 바스러짐(작게)
    for (let i = 0; i < 2; i++) nz(0.012, 0.05 * k, 'highpass', 3000 + Math.random() * 2000, 0.7, 0.2 + Math.random() * 0.35);   // 굴러떨어지는 부스러기
    scrape(0.07 + 0.08 * hard + Math.random() * 0.05, (0.07 + 0.06 * hard) * k, 0.012);   // 끼긱: 날이 튕기며 돌 위를 긁음 (단단할수록 길다)
    clack(0.35 * k, 0.06 + Math.random() * 0.06);                      // 짤깍: 튄 조각이 쇠에 부딪음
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
