// 의식주 — 솥 요리 규칙 (순수). 한자리에서 불을 보며 썰고, 끓이고, 잦히고, 두들기고, 굽고, 볶는다
// 하던 요리 C = s.kitchen.on (그대로 저장된다). 치수는 미터, 시간은 초
//   불기운 H = 장작 하나에 0.31 · 솥물 T 0(찬물)~1(끓음) · 끓는 세기 b 0(잔잔)·0.4(은근히)·0.9(팔팔)·1.2(넘칠 듯)
//   일 하나(STEP)는 상태 st를 만들고(make) 시간이 흐르고(tick) 누르고 놓고(press·release) 둘째 단추(alt)로 넘어간다. 솜씨는 0~1로 C.sc에 쌓인다
import { DISHES, PANTRY, MEAL_FX, COOK, KITCHEN, HERBS } from './data.mjs';
import { rng, hash } from './world.mjs';
import { skillOf, gainSkill, stepTo, maxStamina } from './sim.mjs';
import { herbG, takeHerb, U } from './gather.mjs';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, r3 = (x) => Math.round(x * 1000) / 1000, to = (dt, tau) => 1 - Math.exp(-dt / tau);
/** 0~1 점수: lo~hi 안이면 1, 벗어나면 soft만큼에 걸쳐 0으로 */
const win = (x, lo, hi, soft) => (x < lo ? clamp(1 - (lo - x) / soft, 0, 1) : x > hi ? clamp(1 - (x - hi) / soft, 0, 1) : 1);
const zone = (s) => skillOf(s, 'cook').zone, hand = (s) => skillOf(s, 'cook').hand;
const mainHerb = (C) => Object.keys(DISHES[C.dish].herb || {})[0] || 'gosari';

// ---- 자리 ----
export const kitchens = () => KITCHEN.at;
/** 솥에서 잰 자리(m) → 칸. x = 앉은이 왼쪽, z = 앉은이 앞 */
export const placeOf = (K, x, z) => ({ x: K.x + (x * Math.cos(K.ry) + z * Math.sin(K.ry)) * U, z: K.z + (z * Math.cos(K.ry) - x * Math.sin(K.ry)) * U });
/** 앉는 자리. side 0 = 솥, 1 = 도마(왼쪽), -1 = 화로(오른쪽) */
export function seatOf(K, side = 0) { const p = placeOf(K, 0, -KITCHEN.seat), q = side > 0 ? KITCHEN.board : KITCHEN.grill; return { ...p, face: K.ry + (side ? Math.atan2(q[0], q[1] + KITCHEN.seat) : 0) }; }
export function nearKitchen(s) { if (s.where !== 'village') return -1; let best = -1, bd = KITCHEN.reach; kitchens(s).forEach((K, i) => { const a = seatOf(K), d = Math.min(Math.hypot(K.x - s.player.x, K.z - s.player.z), Math.hypot(a.x - s.player.x, a.z - s.player.z)); if (d < bd) { bd = d; best = i; } }); return best; }

// ---- 찬장 ----
export const holdN = (s, k) => s.kitchen.hold[k] || 0;
export function buyPantry(s, k, n = 1) {
  const cost = PANTRY[k].cost * n; if (holdN(s, k) + n > COOK.hold) return { ok: false, why: 'full' }; if (s.money < cost) return { ok: false, why: 'money' };
  s.money -= cost; s.kitchen.hold[k] = holdN(s, k) + n; return { ok: true, cost };
}
/** 우리는 용꼬리순: 하룻밤 지났나 */
export const soaked = (s) => !!(s.kitchen.soak && s.day > s.kitchen.soak.day);

// ---- 요리책 ----
/** 솥이 길들었나 (처음에는 아버지가 비워 둔 녹슨 솥이다) */
export const tamed = (s) => !!s.kitchen.pot;
/** 먹는 음식들 (솥 일은 뺀다) */
export const MENU = Object.keys(DISHES).filter((k) => !DISHES[k].tame);
/** 드는 것 [{ kind:'herb'|'hold'|'soak', k, name, have, want, unit, ok }] */
export function needOf(s, key) {
  const D = DISHES[key], out = []; for (const [k, g] of Object.entries(D.herb || {})) out.push({ kind: 'herb', k, name: HERBS[k].name, have: Math.floor(herbG(s, k)), want: g, unit: 'g', ok: herbG(s, k) >= g });
  if (D.soak) out.push({ kind: 'soak', k: 'gosari', name: s.kitchen.soak && !soaked(s) ? '우리는 용꼬리순' : '우린 용꼬리순', have: soaked(s) ? 1 : 0, want: 1, unit: '', ok: soaked(s) });
  for (const [k, n] of Object.entries(D.use || {})) out.push({ kind: 'hold', k, name: PANTRY[k].name, have: holdN(s, k), want: n, unit: PANTRY[k].unit, ok: holdN(s, k) >= n }); return out;
}
/** 요리책에 적혔나: 그 약초를 한 번이라도 캐 봤으면 안다 */
export const knows = (s, key) => { const D = DISHES[key], K = s.stats.herbK || {}; if (D.tame) return !tamed(s); if (D.soak) return !!(s.kitchen.soak || s.kitchen.made.blanch); return Object.keys(D.herb).every((k) => K[k] || herbG(s, k) > 0); };
export function canCook(s, key) { if (s.kitchen.on) return { ok: false, why: 'busy' }; if (!DISHES[key].tame !== tamed(s)) return { ok: false, why: tamed(s) ? 'done' : 'rust' }; if (key === 'blanch' && s.kitchen.soak) return { ok: false, why: 'soak' }; return needOf(s, key).every((n) => n.ok) ? { ok: true } : { ok: false, why: 'need' }; }

// ---- 하던 요리 ----
export const cooking = (s) => (s.kitchen && s.kitchen.on) || null;
export const atCook = (s) => { const C = cooking(s); return !!(C && !C.away); };
const newFire = (n) => ({ L: Array.from({ length: n }, (_, i) => ({ f: r3(1 - i * 0.15), a: 0.3, s: i })), H: 0.1, em: 0.08 }), newPot = (lid = 0) => ({ T: 0.08, b: 0, lid });
const usesPot = (C) => DISHES[C.dish].steps.some((k) => STEP[k].at === 0);

/** 요리를 벌인다: 드는 것을 꺼내 놓고 앉는다 */
export function startCook(s, key, at = Math.max(0, nearKitchen(s))) {
  const c = canCook(s, key); if (!c.ok) return c; const D = DISHES[key]; let q = 0, n = 0;
  for (const [k, g] of Object.entries(D.herb || {})) { const t = takeHerb(s, k, g); q += t.q; n++; } if (D.soak) { q += s.kitchen.soak.q; n++; s.kitchen.soak = null; }
  for (const [k, m] of Object.entries(D.use || {})) { s.kitchen.hold[k] -= m; if (s.kitchen.hold[k] <= 0) delete s.kitchen.hold[k]; }
  const C = s.kitchen.on = { dish: key, at, i: 0, st: null, F: newFire(D.tame ? 0 : 2), P: newPot(), iq: r3(n ? q / n : 0.8), sc: [], cut: [], t: 0, wait: 0, there: false, away: false, seed: hash(s.seed, s.day, (s.stats.meals || 0) + 31), res: null };
  if (s.gather) s.gather = null; begin(C); return { ok: true, C };
}
function begin(C) { const k = DISHES[C.dish].steps[C.i]; C.st = STEP[k].make(C, rng(hash(C.seed, C.i, 7))); C.wait = C.i ? 0.7 : 0.35; }
function next(s, C, ev) { if (C.i + 1 < DISHES[C.dish].steps.length) { C.i++; begin(C); ev.push({ type: 'step', k: C.st.k }); } else finish(s, C, ev); }
/** 지금 앉은 쪽: 0 솥, 1 도마, -1 화로 */
export const sideOf = (C) => (C.res ? 0 : STEP[C.st.k].at);

/** 잠깐 자리를 뜬다 (해 놓은 만큼 남는다) */
export function leaveCook(s) { const C = cooking(s); if (!C || C.res) return false; C.away = true; C.there = false; C.st.on = 0; return true; }
export function resumeCook(s) { const C = cooking(s); if (!C) return false; C.away = false; C.there = false; C.wait = 0.3; if (usesPot(C)) { C.F = newFire(DISHES[C.dish].tame ? 0 : 2); if (C.st.pt) C.st.pt = Math.min(C.st.pt, 0.3); C.P.T = Math.min(C.P.T, 0.75); C.P.b = 0; } return true; }
export function dropCook(s) { const C = cooking(s); if (!C) return false; s.kitchen.on = null; return true; }

// ---- 불과 솥 ----
export const flame = (l) => l.a * Math.min(1, l.f / 0.22);
export function addLog(s) {
  const C = cooking(s); if (!C || C.away || C.res) return { ok: false }; const F = C.F; if (F.L.length >= COOK.logs) return { ok: false, why: 'full' };
  let k = 0; while (F.L.some((l) => l.s === k)) k++; F.L.push({ f: 1, a: 0, s: k }); return { ok: true, s: k };
}
/** 가장 기세 좋은 장작을 빼낸다 */
export function pullLog(s) {
  const C = cooking(s); if (!C || C.away || C.res || !C.F.L.length) return { ok: false }; const F = C.F, l = F.L.reduce((a, b) => (flame(b) > flame(a) ? b : a)); F.L.splice(F.L.indexOf(l), 1); F.H = Math.max(0, F.H - COOK.log * flame(l) * 0.45); return { ok: true, s: l.s };
}
function fireTick(F, dt, ev) {
  let sum = 0; for (const l of F.L) { const a = l.a; l.a = Math.min(1, l.a + dt / COOK.catch); l.f -= dt * l.a / COOK.burn; if (a < 0.55 && l.a >= 0.55) ev.push({ type: 'catch', s: l.s }); sum += flame(l); }
  for (let i = F.L.length - 1; i >= 0; i--) if (F.L[i].f <= 0) { ev.push({ type: 'ash', s: F.L[i].s }); F.L.splice(i, 1); F.em = Math.min(3, F.em + 1); }
  F.em = Math.max(0, F.em - dt / 45); F.H += (COOK.log * sum + COOK.ember * Math.min(2, F.em) - F.H) * to(dt, 1.0);
}
function potTick(P, H, dt) {
  const keep = P.lid ? 0.17 : 0.24; if (P.T < 1 || H < keep) P.T = clamp(P.T + (H - keep * P.T) * dt * (P.T >= 1 ? 0.10 : 0.21), 0, 1);
  P.b += ((P.T > 0.985 ? clamp((H - keep) / 0.72, 0, 1.6) : 0) - P.b) * to(dt, 0.55);
}
/** 세게 끓으면 거품이 올라 넘친다: sp 0~1 (넘치면 불이 죽는다) */
function boilOver(s, C, st, dt, ev) {
  const lim = COOK.spill[C.P.lid ? 1 : 0], k = 1.3 - zone(s); st.sp = clamp((st.sp || 0) + (C.P.b > lim ? (C.P.b - lim) * dt * k : -dt * 0.7), 0, 1);
  if (st.sp >= 1) { st.sp = 0.2; st.over = (st.over || 0) + 1; for (const l of C.F.L) l.a *= 0.4; C.F.H *= 0.45; C.F.em *= 0.5; C.P.b *= 0.4; ev.push({ type: 'spill' }); }
}

// ---- 간 ---- (1이 알맞다. 숫자가 아니라 맛본 말로 알린다)
const saltTol = (s) => 0.12 + zone(s) * 0.55;
export function tasteOf(s, x) { const z = saltTol(s); return x < 0.35 ? '맹탕이다' : x < 1 - z ? '조금 싱겁다' : x <= 1 + z ? '간이 딱 맞다' : x < 1.65 ? '조금 짜다' : '짜다'; }

// ---- 일 ----
const say = (good, a, bad, b) => (good ? a : bad ? b : '');
export const STEP = {
  // 칼질: 칼은 저 혼자 고르게 나아가고, 누르면 그 자리를 썬다. 알맞은 두께마다 썰면 고르다
  cut: {
    at: 1, verb: () => ({ t: '썰기' }),
    make(C, r) { const h = mainHerb(C), q = COOK.cut[h] || COOK.cut.chwi; return { k: 'cut', h, it: Array.from({ length: q.n }, () => ({ L: r3(lerp(q.L[0], q.L[1], r())), c: [] })), j: 0, x: 0, wait: 0.3, cd: 0, q: [] }; },
    tick(s, C, st, dt, I, ev) {
      const q = COOK.cut[st.h], it = st.it[st.j]; st.cd = Math.max(0, st.cd - dt); if (st.wait > 0) { st.wait -= dt; return; } const last = it.c.length ? it.c[it.c.length - 1] : 0;
      st.x = Math.min(st.x + q.v * hand(s) * dt, last + q.w * 2.1, it.L); if (it.L - st.x > q.w * 0.42) return;
      C.cut.push(...it.c.map((x, i) => r3(x - (i ? it.c[i - 1] : 0))), r3(it.L - last)); st.j++; st.x = 0; st.wait = 0.5; ev.push({ type: 'item', j: st.j }); if (st.j >= st.it.length) { st.j--; st.x = it.L; done(s, C, ev, avg(st.q), say(avg(st.q) > 0.86, '고르게 썰었다', avg(st.q) < 0.55, '굵기가 들쭉날쭉하다')); }
    },
    press(s, C, st, I, ev) {
      if (st.wait > 0 || st.cd > 0) return; const q = COOK.cut[st.h], it = st.it[st.j], last = it.c.length ? it.c[it.c.length - 1] : 0, t = st.x - last; if (t < q.w * 0.22) return;
      it.c.push(r3(st.x)); st.cd = 0.10; const v = win(t / q.w, 0.90 - zone(s) * 0.6, 1.10 + zone(s) * 0.6, 0.85); st.q.push(r3(v)); ev.push({ type: 'slice', t, v, j: st.j, i: it.c.length - 1, x: st.x });
    },
  },
  // 맑은 수프: 은근히 우린다. 팔팔 끓이면 탁해진다. 소금은 맛을 보며
  soup: {
    at: 0, make: () => ({ k: 'soup', in: 0, done: 0, cloud: 0, salt: 0, sp: 0, on: 0, ts: '' }),
    verb: (s, C, st) => (st.in ? { t: '소금 치기', hold: true } : { t: '버섯 넣기' }), alt: (s, C, st) => (st.in ? '푸기' : ''),
    tick(s, C, st, dt, I, ev) {
      boilOver(s, C, st, dt, ev); if (!st.in) return; const { T, b } = C.P; st.done += dt / 11 * (T > 0.97 ? 0.5 + 0.5 * Math.min(1, b / 0.3) : T > 0.8 ? 0.2 : 0); st.cloud = Math.min(1, st.cloud + Math.max(0, b - 0.72) * dt * 0.16);
      if (st.on) { st.salt = Math.min(2.4, st.salt + dt * 0.40); st.pinch = (st.pinch || 0) + dt; }
    },
    press(s, C, st, I, ev) { if (!st.in) { st.in = 1; C.P.T = Math.max(0, C.P.T - 0.10); ev.push({ type: 'drop', k: 'pyogo' }); return; } st.on = 1; st.pinch = 0; },
    release(s, C, st, I, ev) { if (!st.on) return; st.on = 0; st.ts = tasteOf(s, st.salt); ev.push({ type: 'taste', t: st.ts, ok: st.ts === '간이 딱 맞다' }); },
    alt2(s, C, st, I, ev) {
      if (!st.in) return; const d = clamp((st.done - 0.15) / 0.8, 0, 1), z = saltTol(s), sa = win(st.salt, 1 - z, 1 + z, 0.75);
      done(s, C, ev, 0.40 * d + 0.25 * (1 - st.cloud) + 0.35 * sa - 0.10 * (st.over || 0), say(st.cloud < 0.12 && d > 0.9, '국물이 맑고 깊다', d < 0.7, '덜 우러났다') || say(false, '', st.cloud > 0.4, '국물이 탁하다'), st.salt < 0.05 ? '간을 안 했다' : tasteOf(s, st.salt));
    },
  },
  // 치즈 수프: 치즈를 풀고, 끓을 때 잎을 넣어 파랄 때 푼다
  toen: {
    at: 0, make: () => ({ k: 'toen', jang: 0, mix: 0, in: 0, done: 0, cold: 0, sp: 0, on: 0 }),
    verb: (s, C, st) => (!st.jang ? { t: '치즈 넣기' } : st.mix < 1 ? { t: '치즈 녹이기', hold: true } : !st.in ? { t: '잎 넣기' } : { t: '젓기', hold: true }), alt: (s, C, st) => (st.in ? '푸기' : ''),
    tick(s, C, st, dt, I, ev) {
      boilOver(s, C, st, dt, ev); const { T, b } = C.P; if (st.on && st.jang && st.mix < 1) { st.mix = Math.min(1, st.mix + dt / 2.4 * (T > 0.4 ? 1 : 0.6) * hand(s)); if (st.mix >= 1) { st.on = 0; ev.push({ type: 'mixed' }); } }
      if (st.in) { const a = st.done; st.done += dt / 6.5 * (T > 0.97 ? 0.55 + 0.45 * Math.min(1, b / 0.4) : T > 0.8 ? 0.35 : 0.08); if (a < 0.85 && st.done >= 0.85) ev.push({ type: 'ready' }); }
    },
    press(s, C, st, I, ev) { if (!st.jang) { st.jang = 1; ev.push({ type: 'jang' }); return; } if (st.mix < 1) { st.on = 1; return; } if (!st.in) { st.in = 1; st.cold = C.P.T < 0.9 ? 1 : 0; C.P.T = Math.max(0, C.P.T - 0.08); ev.push({ type: 'drop', k: 'chwi' }); return; } st.on = 1; },
    release(s, C, st) { st.on = 0; },
    alt2(s, C, st, I, ev) { if (!st.in) return; const w = win(st.done, 0.80 - zone(s) * 0.5, 1.25 + zone(s), 0.7); done(s, C, ev, 0.68 * w + 0.32 * (st.cold ? 0.4 : 1) - 0.10 * (st.over || 0), st.done < 0.6 ? '잎이 설익었다' : st.done > 1.7 ? '잎이 누렇게 물렀다' : w > 0.95 ? '잎이 파릇하다' : '', st.cold ? '찬물에 넣어 풋내가 난다' : ''); },
  },
  // 보리 필라프: 센불 → 넘치기 전에 장작을 빼고 → 물이 잦으면 잎을 얹어 → 뜸
  bap: {
    at: 0, make(C) { C.P.lid = 1; return { k: 'bap', ab: 0, sc: 0, stm: 0, in: 0, open: 0, fl: 0, sp: 0, on: 0 }; },
    verb(s, C, st) {
      if (st.open) return { t: '뒤적이기', hold: true }; if (st.ab >= 1 && !st.in) return { t: '잎 얹기' }; const n = C.F.L.filter((l) => l.f > 0.12).length;
      if (st.in) return st.stm >= 1 ? { t: '뚜껑 열기' } : n ? { t: '장작 빼기' } : { t: '' }; return n && (st.sp > 0.22 || C.P.b > 0.8) ? { t: '장작 빼기' } : n < (C.P.T < 0.985 && st.ab < 0.3 ? 3 : 1) ? { t: '장작 넣기' } : { t: '불 뒤적이기' };
    },
    alt: (s, C, st) => (st.in && !st.open && st.stm < 1 ? '뚜껑 열기' : ''),
    tick(s, C, st, dt, I, ev) {
      const { T, b } = C.P, H = C.F.H; if (st.open) { if (st.on) { st.fl = Math.min(1, st.fl + dt / 1.7); if (st.fl >= 1) fin(s, C, st, ev); } return; } if (st.lift > 0) st.lift -= dt;
      if (st.ab < 0.8) boilOver(s, C, st, dt, ev); else st.sp = Math.max(0, st.sp - dt); if (T > 0.8 && st.ab < 1) { const a = st.ab; st.ab = Math.min(1, st.ab + dt / 13 * (T > 0.97 ? 0.45 + 0.55 * Math.min(1, b / 0.6) : 0.22)); if (a < 1 && st.ab >= 1) ev.push({ type: 'dry' }); }
      if (st.ab > 0.85) st.sc += Math.max(0, H - 0.20) * dt * 0.11; if (st.in && !(st.lift > 0)) { const a = st.stm; st.stm = Math.min(1, st.stm + dt / 6 * (T > 0.6 ? 1 : 0.5)); if (a < 1 && st.stm >= 1) ev.push({ type: 'steamed' }); }
    },
    press(s, C, st, I, ev) {
      if (st.open) { st.on = 1; return; } if (st.ab >= 1 && !st.in) { st.in = 1; st.lift = 1.1; ev.push({ type: 'drop', k: 'chwi' }); return; } if (st.in && st.stm >= 1) { STEP.bap.alt2(s, C, st, I, ev); return; }
      const v = STEP.bap.verb(s, C, st).t; if (v === '장작 넣기') { const r = addLog(s); if (r.ok) ev.push({ type: 'log', s: r.s }); } else if (v === '장작 빼기') { const r = pullLog(s); if (r.ok) ev.push({ type: 'pull', s: r.s }); } else if (v) ev.push({ type: 'poke' });
    },
    release(s, C, st) { st.on = 0; }, alt2(s, C, st, I, ev) { if (st.in && !st.open) { st.open = 1; C.P.lid = 0; ev.push({ type: 'open' }); } },
  },
  // 두들기기: 겨눈 데를 방망이로 눌러 편다. 세게 치면 얇은 데가 찢어진다
  pound: {
    at: 1, aim: 'line', verb: () => ({ t: '두들기기' }), make: () => ({ k: 'pound', P: Array.from({ length: 3 }, () => ({ L: 0.15, t: Array(15).fill(1), tear: 0, n: 0 })), j: 0, wait: 0.3, cd: 0, pw: 0, on: 0 }),
    tick(s, C, st, dt, I) { st.cd = Math.max(0, st.cd - dt); if (st.wait > 0) st.wait -= dt; if (st.on) st.pw = Math.min(1, st.pw + dt / 0.5); },
    press(s, C, st) { st.on = 1; st.pw = 0; },
    release(s, C, st, I, ev) {
      if (!st.on) return; st.on = 0; if (st.wait > 0 || st.cd > 0) return; const p = st.P[st.j], pw = Math.max(0.3, st.pw), x = slip(p, clamp(I.x || 0, -p.L / 2, p.L / 2)); let near = 1;
      p.t = p.t.map((t, i) => { const d = ((i + 0.5) / 15 - 0.5) * p.L - x, g = Math.exp(-(d * d) / 0.00062); if (Math.abs(d) < 0.008) near = Math.min(near, t); return r3(t - (0.20 + 0.34 * pw) * g * Math.max(0, t - 0.14) / 0.86); });
      p.n++; st.cd = 0.16; const torn = pw > 0.82 && near < 0.42 + 0.1 * (1 - zone(s)); if (torn) p.tear++; ev.push({ type: 'pound', j: st.j, x, pw, torn }); if (Math.max(...p.t) > 0.52) return;
      if (st.j + 1 < st.P.length) { st.j++; st.wait = 0.45; ev.push({ type: 'item', j: st.j }); return; } const v = st.P.map((q) => { const m = avg(q.t), sd = Math.sqrt(avg(q.t.map((a) => (a - m) ** 2))); return clamp(1.12 - sd / 0.22 - q.tear * 0.22 - Math.max(0, 0.26 - m) * 2, 0, 1); }), tr = st.P.reduce((a, q) => a + q.tear, 0);
      done(s, C, ev, avg(v), say(avg(v) > 0.85, '결대로 고르게 폈다', tr > 1, '두들기다 찢어졌다'));
    },
  },
  // 굽기: 자리마다 불이 다르다. 익은 빛을 보고 뒤집고, 다 익은 것은 집어낸다
  grill: {
    at: -1, aim: 'plane', verb: (s, C, st) => ({ t: st.P.some((p) => p.on && p.c[0] > 0.72 && p.c[1] > 0.72) ? '집기·뒤집기' : '뒤집기' }), alt: () => '꿀 바르기',
    make: (C, r) => ({ k: 'grill', P: Array.from({ length: 6 }, (_, i) => ({ x: r3(((i % 3) - 1) * 0.107 + (r() - 0.5) * 0.008), y: r3((i < 3 ? -1 : 1) * 0.056 + (r() - 0.5) * 0.010), h: r3(1.22 - 0.30 * Math.abs((i % 3) - 1) + (r() - 0.5) * 0.24), dn: 0, c: [0, 0], o: 0, on: 1, fl: 0 })), cd: 0, t: 0 }),
    tick(s, C, st, dt, I, ev) { st.t += dt; st.cd = Math.max(0, st.cd - dt); st.P.forEach((p, i) => { if (!p.on) return; if (p.fl > 0) { p.fl -= dt; return; } const a = p.c[p.dn]; p.c[p.dn] = Math.min(2, a + dt / 6.2 * p.h * (1 + 0.12 * Math.sin(st.t * 0.7 + i * 2))); if (a < 1.3 && p.c[p.dn] >= 1.3) ev.push({ type: 'burn', i }); }); },
    press(s, C, st, I, ev) {
      let i = -1, bd = 0.075; st.P.forEach((p, k) => { if (!p.on || p.fl > 0) return; const d = Math.hypot(p.x - (I.x || 0), p.y - (I.y || 0)); if (d < bd) { bd = d; i = k; } }); if (i < 0) return; const p = st.P[i];
      if (p.c[0] > 0.72 && p.c[1] > 0.72) { p.on = 0; ev.push({ type: 'take', i }); if (st.P.every((q) => !q.on)) { const side = (c) => win(c, 0.78 - zone(s) * 0.4, 1.18 + zone(s) * 0.6, 0.55), v = avg(st.P.map((q) => (side(q.c[0]) + side(q.c[1])) / 2)), o = avg(st.P.map((q) => q.o)), bn = st.P.filter((q) => Math.max(...q.c) > 1.5).length; done(s, C, ev, 0.74 * v + 0.26 * o, say(v > 0.88, '앞뒤로 노릇하다', bn > 1, '여러 조각이 탔다'), o < 0.3 ? '꿀이 덜 배었다' : ''); } return; }
      p.dn ^= 1; p.fl = 0.28; ev.push({ type: 'flip', i, c: p.c[p.dn ^ 1] });
    },
    alt2(s, C, st, I, ev) { if (st.cd > 0) return; st.cd = 1.0; for (const p of st.P) if (p.on) p.o = Math.max(p.o, p.c[p.dn ^ 1] > 0.25 ? 1 : 0.5); ev.push({ type: 'brush' }); },
  },
  // 주무르기: 꾹 쥐어짰다가 놓는다. 쓴물이 빠진다
  rub: {
    at: 1, verb: () => ({ t: '주무르기', hold: true }), make: () => ({ k: 'rub', bit: 1, g: 0, n: 0, cd: 0, on: 0, q: [] }),
    tick(s, C, st, dt) { st.cd = Math.max(0, st.cd - dt); if (st.on) st.g = Math.min(1.5, st.g + dt / 0.5 * Math.min(1.3, hand(s))); else st.g = Math.max(0, st.g - dt * 5); },
    press(s, C, st) { if (st.cd <= 0) { st.on = 1; st.g = 0; } },
    release(s, C, st, I, ev) {
      if (!st.on) return; st.on = 0; st.cd = 0.12; const g = st.g, v = g < 0.3 ? 0.15 : g < 0.85 ? lerp(0.45, 1, (g - 0.3) / 0.55) : g < 1.2 + zone(s) ? 1 : 0.6; st.bit = Math.max(0, st.bit - 0.15 * v); st.q.push(r3(v)); st.n++; ev.push({ type: 'squeeze', v });
      if (st.bit <= 0.1) done(s, C, ev, clamp(avg(st.q) * 1.05, 0, 1), say(avg(st.q) > 0.85, '쓴물이 잘 빠졌다', avg(st.q) < 0.55, '쓴맛이 남았다'));
    },
  },
  // 볶기: 지글거림이 오르면 뒤적인다. 두면 눌어붙는다
  fry: {
    at: 0, make: () => ({ k: 'fry', oil: 0, in: 0, done: 0, st: 0, burn: 0, pt: 0, tt: 0, q: [] }),
    verb: (s, C, st) => (!st.oil ? { t: '호두기름 두르기' } : !st.in ? { t: '재료 넣기' } : { t: '뒤적이기' }), alt: (s, C, st) => (st.in && st.done > 0.5 ? '담기' : ''),
    tick(s, C, st, dt, I, ev) { st.pt += (clamp(C.F.H * 1.15, 0, 1.5) - st.pt) * to(dt, 1.3); st.tt = Math.max(0, st.tt - dt); if (!st.in) return; const a = st.done; st.done += dt / 9 * clamp(st.pt / 0.7, 0, 1.35); st.st = Math.min(1.6, st.st + dt * 0.95 * st.pt); if (st.st > 0.9) st.burn = Math.min(1, st.burn + (st.st - 0.9) * dt * 0.8 * st.pt); if (a < 0.9 && st.done >= 0.9) ev.push({ type: 'ready' }); },
    press(s, C, st, I, ev) {
      if (!st.oil) { st.oil = 1; ev.push({ type: 'oil' }); return; } if (!st.in) { st.in = 1; st.cold = st.pt < 0.35 ? 1 : 0; ev.push({ type: 'drop', k: mainHerb(C) }); return; }
      if (st.tt > 0) return; const v = win(st.st, 0.45 - zone(s) * 0.5, 0.90 + zone(s) * 0.4, 0.5); st.q.push(r3(v)); st.st *= 0.12; st.tt = 0.26; st.pt *= 0.96; ev.push({ type: 'toss', v });
    },
    alt2(s, C, st, I, ev) { if (!st.in || st.done <= 0.5) return; const w = win(st.done, 0.85 - zone(s) * 0.5, 1.25 + zone(s), 0.6), t = st.q.length ? avg(st.q) : 0.2; done(s, C, ev, 0.45 * w + 0.40 * t + 0.15 * (st.cold ? 0.4 : 1) - 0.45 * st.burn, st.burn > 0.3 ? '바닥이 눌어붙었다' : st.done < 0.7 ? '덜 볶였다' : say(t > 0.8 && w > 0.9, '윤이 나게 볶았다', false, '')); },
  },
  // 삶기: 끓는 물에 넣어 무르기 전에 건진다
  blanch: {
    at: 0, make: () => ({ k: 'blanch', in: 0, done: 0, cold: 0, sp: 0 }), verb: (s, C, st) => ({ t: st.in ? '건지기' : '순 넣기' }),
    tick(s, C, st, dt, I, ev) { boilOver(s, C, st, dt, ev); if (st.in) { const a = st.done, { T, b } = C.P; st.done += dt / 8 * (T > 0.97 ? 0.6 + 0.4 * Math.min(1, b / 0.5) : T > 0.8 ? 0.35 : 0.08); if (a < 0.85 && st.done >= 0.85) ev.push({ type: 'ready' }); } },
    press(s, C, st, I, ev) { if (!st.in) { st.in = 1; st.cold = C.P.T < 0.9 ? 1 : 0; C.P.T = Math.max(0, C.P.T - 0.10); ev.push({ type: 'drop', k: 'gosari' }); return; } if (st.done < 0.15) return; const w = win(st.done, 0.82 - zone(s) * 0.5, 1.25 + zone(s), 0.7); done(s, C, ev, w * (st.cold ? 0.85 : 1), st.done < 0.6 ? '덜 삶겨 질기다' : st.done > 1.6 ? '너무 물렀다' : w > 0.95 ? '알맞게 삶았다' : ''); },
  },
  // 녹 벗기기: 짚수세미로 솥 안팎을 문지른다
  scrub: {
    at: 0, cold: true, make: () => ({ k: 'scrub', rust: 1, on: 0 }), verb: () => ({ t: '문지르기', hold: true }),
    tick(s, C, st, dt, I, ev) { if (!st.on) return; const a = st.rust; st.rust = Math.max(0, st.rust - dt / 5.5 * hand(s)); if (a > 0.45 && st.rust <= 0.45) ev.push({ type: 'letters' }); if (st.rust <= 0) done(s, C, ev, 1, '검은 쇠가 드러났다'); },
    press(s, C, st) { st.on = 1; }, release(s, C, st) { st.on = 0; },
  },
  // 기름 먹이기: 솥을 달구고, 뜨거울 때 호두기름을 얇게 문지른다. 너무 뜨거우면 기름이 타서 끈적인다
  season: {
    at: 0, make: () => ({ k: 'season', pt: 0, coat: 0, burn: 0, on: 0, fin: 0 }),
    verb: (s, C, st) => (st.fin ? { t: '' } : st.pt > 0.42 || st.on ? { t: '기름 먹이기', hold: true } : C.F.L.length < 2 ? { t: '장작 넣기' } : { t: '불 뒤적이기' }),
    tick(s, C, st, dt, I, ev) {
      if (st.fin) { st.fin += dt; if (st.fin > 2.0) done(s, C, ev, 1 - 0.5 * st.burn, say(st.burn < 0.3, '검게 윤이 난다', true, '조금 끈적하지만 쓸 만하다')); return; }
      st.pt += (clamp(C.F.H * 1.15, 0, 1.5) - st.pt) * to(dt, 1.3); if (!st.on) return; const hot = win(st.pt, 0.40, 1.05, 0.35); st.coat = Math.min(1, st.coat + dt / 6.5 * Math.max(0.2, hot) * hand(s)); if (st.pt > 1.1) st.burn = Math.min(1, st.burn + dt * 0.22); if (st.coat >= 1) { st.on = 0; st.fin = 0.001; ev.push({ type: 'glossy' }); }
    },
    press(s, C, st, I, ev) { const v = STEP.season.verb(s, C, st).t; if (!v) return; if (v === '장작 넣기') { const r = addLog(s); if (r.ok) ev.push({ type: 'log', s: r.s }); } else if (v === '불 뒤적이기') ev.push({ type: 'poke' }); else st.on = 1; }, release(s, C, st) { st.on = 0; },
  },
};
/** 겨눈 데가 벌써 얇으면 가까운 두꺼운 데로 최대 4cm 비켜 친다 (서툴러도 끝까지 펴진다) */
function slip(p, x) { const at = (i) => ((i + 0.5) / 15 - 0.5) * p.L, j = clamp(Math.floor((x / p.L + 0.5) * 15), 0, 14); if (p.t[j] > 0.50) return x; let b = -1, bd = 9; p.t.forEach((t, i) => { const d = Math.abs(at(i) - x); if (t > 0.50 && d < bd) { bd = d; b = i; } }); return b < 0 ? x : x + clamp(at(b) - x, -0.04, 0.04); }
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
function fin(s, C, st, ev) {      // 필라프를 다 뒤적였다
  const sc = st.sc, a = win(sc, 0.05, 0.60, 0.7), over = st.over || 0; done(s, C, ev, 0.30 * (1 - 0.45 * Math.min(2, over)) + 0.40 * a + 0.30 * st.stm, over ? '넘쳐서 물이 줄었다' : st.stm < 0.8 ? '뜸이 덜 들었다' : '고슬고슬하다', sc > 0.95 ? '바닥이 탔다' : sc > 0.12 ? '바닥이 노릇하게 눌었다' : '');
}
/** 한 가지 일이 끝났다: 솜씨 v(0~1)와 한마디들 */
function done(s, C, ev, v, ...t) { v = r3(clamp(v, 0, 1)); C.sc.push({ k: C.st.k, v, t: t.filter(Boolean) }); C.st.on = 0; C.st.end = 1; ev.push({ type: 'done', k: C.st.k, v }); next(s, C, ev); }
const HEAVY = { cut: 0.6, rub: 0.6, pound: 0.7 };      // 솜씨를 어림할 때 덜 치는 일
function finish(s, C, ev) {
  if (DISHES[C.dish].tame) { s.kitchen.pot = 1; s.kitchen.on = null; ev.push({ type: 'tamed', skillUp: gainSkill(s, 'cook', 1.5) }); return; }
  let a = 0, n = 0; for (const q of C.sc) { const w = HEAVY[q.k] || 1; a += q.v * w; n += w; } const v = a / n * (0.74 + 0.26 * C.iq), q = COOK.grade.filter((g) => v >= g).length, best = s.kitchen.made[C.dish] || 0;
  C.res = { dish: C.dish, q, v: r3(v), t: C.sc.flatMap((e) => e.t), first: !best, best: q + 1 > best }; s.kitchen.made[C.dish] = Math.max(best, q + 1); s.stats.meals = (s.stats.meals || 0) + 1; if (q === 3) s.stats.fine = (s.stats.fine || 0) + 1;
  const up = gainSkill(s, 'cook', 0.8 + 0.4 * q); ev.push({ type: 'dish', ...C.res, skillUp: up });
}

// ---- 흐르기 ----
/** 시간이 흐른다. I = { x, y } 겨눈 자리(도마·석쇠 가운데에서 m) → 일어난 일들 */
export function cookTick(s, dt, I = {}) {
  const C = cooking(s), ev = []; if (!C || C.away) return ev; C.t += dt; const at = seatOf(KITCHEN.at[C.at] || KITCHEN.at[0], sideOf(C));
  if (!C.there) { C.wt = (C.wt || 0) + dt; if (stepTo(s, at, dt * 1.2) || C.wt > 1.8) { C.there = true; C.wt = 0; s.player.x = at.x; s.player.z = at.z; ev.push({ type: 'there' }); } }
  s.player.face = at.face; if (usesPot(C) && !C.res) { fireTick(C.F, dt, ev); potTick(C.P, C.F.H, dt); } if (!C.there || C.res) return ev; if (C.wait > 0) { C.wait -= dt; return ev; }
  STEP[C.st.k].tick(s, C, C.st, dt, I, ev); return ev;
}
const ready = (s) => { const C = cooking(s); return C && !C.away && C.there && !C.res && C.wait <= 0 ? C : null; };
export function cookPress(s, I = {}) { const C = ready(s), ev = []; if (C) STEP[C.st.k].press(s, C, C.st, I, ev); return ev; }
export function cookRelease(s, I = {}) { const C = cooking(s), ev = []; if (C && !C.res && C.st && STEP[C.st.k].release) STEP[C.st.k].release(s, C, C.st, I, ev); return ev; }
export function cookAlt(s, I = {}) { const C = ready(s), ev = []; if (C && STEP[C.st.k].alt2) STEP[C.st.k].alt2(s, C, C.st, I, ev); return ev; }
/** 지금 누르면 하는 일 { main: { t, hold }, alt: 글, aim, fire: 불을 보는 일인가 } */
export function cookVerb(s) { const C = cooking(s); if (!C || C.away || C.res || !C.there) return { main: { t: '' }, alt: '', fire: false }; const S = STEP[C.st.k]; return { main: C.wait > 0 ? { t: '' } : S.verb(s, C, C.st), alt: C.wait > 0 || !S.alt ? '' : S.alt(s, C, C.st), aim: S.aim || '', fire: S.at === 0 && !S.cold && !C.st.open && !C.st.fin }; }

/** 지금 모습 한마디 (숫자 대신 눈과 귀로) */
export function cookSay(s) {
  const C = cooking(s); if (!C || C.res || !C.st) return ''; const { T, b } = C.P, st = C.st, water = T < 0.35 ? '물이 차다' : T < 0.7 ? '물이 미지근하다' : T < 0.985 ? '잔거품이 인다' : b < 0.10 ? '김만 오른다' : b < 0.62 ? '보글보글 끓는다' : b < 1.05 ? '팔팔 끓는다' : '넘칠 듯 끓는다';
  if (st.k === 'soup') return st.in && st.done >= 1 && b < 1.05 ? '국물이 우러났다' : water; if (st.k === 'toen') return st.in ? (st.done < 0.85 ? water : st.done < 1.4 ? '잎이 파랗다' : '잎이 누레진다') : water; if (st.k === 'blanch') return st.in ? (st.done < 0.85 ? '아직 뻣뻣하다' : st.done < 1.4 ? '알맞게 물렀다' : '너무 무른다') : water;
  if (st.k === 'bap') return st.open ? '' : st.sc > 0.95 ? '탄내가 난다' : st.in ? (st.stm < 1 ? '뜸이 든다' : '구수한 냄새가 난다') : st.ab >= 1 ? '타닥타닥 물이 다 잦았다' : st.ab > 0.8 ? '보글대는 소리가 잦아든다' : st.sp > 0.25 ? '거품이 비어져 나온다' : b > 0.4 ? '뚜껑이 달그락거린다' : T > 0.9 ? '김이 새어 나온다' : '솥이 조용하다';
  if (st.k === 'scrub') return st.rust > 0.7 ? '붉은 녹이 두껍다' : st.rust > 0.3 ? '검은 쇠가 드러난다' : '거의 다 벗겼다'; if (st.k === 'season') return st.pt < 0.22 ? '솥이 차다' : st.pt < 0.42 ? '솥이 달아오른다' : st.pt > 1.1 ? '연기가 맵다 · 너무 뜨겁다' : st.coat < 0.5 ? '솥이 달았다' : '검게 윤이 난다';
  if (st.k === 'fry') return !st.oil ? (st.pt < 0.35 ? '솥이 아직 차다' : '솥이 달았다') : !st.in ? '' : st.st > 0.9 ? '눌어붙는다' : st.st > 0.45 ? '지글지글 익는다' : '';
  return '';
}

// ---- 먹기 ----
export const dishName = (k, q) => `${DISH_WORD(q)} ${DISHES[k].name}`; const DISH_WORD = (q) => ['서툰', '먹을 만한', '맛깔난', '기막힌'][q];
export const fxText = (k, q) => { const f = MEAL_FX[DISHES[k].fx]; return f ? f.text.replace('$', Math.round(f.v[q] * 100)) : ''; };
export const fullOf = (k, q) => Math.round(DISHES[k].full * (0.8 + 0.1 * q));
/** 솥 음식을 먹는다: 배가 차고 오늘 하루의 기운이 돈다 (한 번에 하나) */
export function eatDish(s, k, q) {
  const D = DISHES[k], f = MEAL_FX[D.fx], v = f.v[q], full = fullOf(k, q); s.full = Math.min(100, s.full + full); let gain = 0;
  if (D.fx === 'vigor') { const m = maxStamina(s), a = s.stamina; s.stamina = Math.min(m, Math.round(s.stamina + m * v)); gain = s.stamina - a; s.buff = null; } else s.buff = { k, fx: D.fx, v, q }; s.stats.ate = (s.stats.ate || 0) + 1; return { ok: true, full, gain, fx: D.fx };
}
/** 다 된 음식을 어떻게 할까: 'eat' 먹기 · 'pack' 싸 두기 (삶은 용꼬리순은 물에 담근다) */
export function takeDish(s, how) {
  const C = cooking(s); if (!C || !C.res) return { ok: false }; const { dish, q, v } = C.res; if (DISHES[dish].pre) { s.kitchen.soak = { q: r3(0.35 + 0.65 * v), day: s.day }; s.kitchen.on = null; return { ok: true, soak: true }; }
  if (how === 'pack') { const L = s.kitchen.pack ||= []; if (L.length >= COOK.pack) return { ok: false, why: 'full' }; L.push({ k: dish, q, d: s.day }); s.kitchen.on = null; return { ok: true, pack: true }; }
  s.kitchen.on = null; return eatDish(s, dish, q);
}
export const packed = (s) => s.kitchen.pack || [];
export function eatPacked(s, i) { const e = packed(s)[i]; if (!e) return { ok: false }; s.kitchen.pack.splice(i, 1); return { ...eatDish(s, e.k, e.q), k: e.k, q: e.q }; }
/** 헤이젤이 사는 값 */
export const dishValue = (k, q) => { const D = DISHES[k]; let v = 6; for (const [h, g] of Object.entries(D.herb || { gosari: 80 })) v += HERBS[h].value * g / 100; for (const [p, n] of Object.entries(D.use || {})) v += PANTRY[p].cost * n; return Math.round(v * [1.0, 1.35, 1.75, 2.3][q]); };
export function sellPacked(s, i) { const e = packed(s)[i]; if (!e) return { ok: false }; const gain = dishValue(e.k, e.q); s.kitchen.pack.splice(i, 1); s.money += gain; s.stats.earned = (s.stats.earned || 0) + gain; return { ok: true, gain, ...e }; }
/** 하룻밤: 싸 둔 음식은 이틀이면 쉰다 */
export function kitchenNight(s) { if (s.kitchen.pack) s.kitchen.pack = s.kitchen.pack.filter((e) => s.day - e.d < 2); s.buff = null; }
