// 의식주 — 직조·옷 규칙 (순수). 쐐기풀 베기 → 훑기 → 바래기 → 가르고 잇기 → 짜기 → (대청 물) → 바느질 → 입기
// 하던 일 C = s.cloth.on = { k: 일, st: 그 일의 상태, there, away, wait, sc: 솜씨들, res: 다 된 것 }. 누름 하나로 한다: 누르기(press)·놓기(release), 둘째 단추(alt)
//   reap 누르는 동안 줄기를 그러쥐고 놓으면 낫을 당긴다 · strip 누르는 동안 가닥을 당기고 마디 앞에서 늦춘다 · split 누르고 놓아 갈라지는 자리를 가운데로 → 무릎에 비벼 잇기
//   weave 누르면 발판을 밟아 날실이 벌어지고 놓으면 되돌아간다: 그때마다 북이 건너간다 · sew 누르면 바늘이 내려가고 놓으면 올라온다 · dye 누르는 동안 물감 통에 담근다
import { coin } from './book.mjs';
import { YARD, SAE, CLOTH, DYE, WEAR, CLOTH_Q } from './data.mjs';
import { rng, hash } from './world.mjs';
import { skillOf, gainSkill, stepTo, spend } from './sim.mjs';
import { U } from './gather.mjs';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, r3 = (x) => Math.round(x * 1000) / 1000, to = (dt, tau) => 1 - Math.exp(-dt / tau), avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const win = (x, lo, hi, soft) => (x < lo ? clamp(1 - (lo - x) / soft, 0, 1) : x > hi ? clamp(1 - (x - hi) / soft, 0, 1) : 1);
const zone = (s) => skillOf(s, 'weave').zone, hand = (s) => skillOf(s, 'weave').hand, lvOf = (s) => s.skills.weave.lv;
const mixq = (a, na, b, nb) => r3((a * na + b * nb) / (na + nb || 1));

export const newCloth = () => ({ have: 0, vat: 0, sew: 0, stand: YARD.patch.map(() => ({ n: CLOTH.stalks, age: 9 })), cut: null, tae: [], yarn: [], loom: null, bolt: [], wear: [], worn: 0, next: 1, on: null, made: {} });
export const gradeOf = (v) => CLOTH.grade.filter((g) => v >= g).length;

// ---- 자리 ----
export const placeOf = (K, x, z) => ({ x: K.x + (x * Math.cos(K.ry) + z * Math.sin(K.ry)) * U, z: K.z + (z * Math.cos(K.ry) - x * Math.sin(K.ry)) * U });
const AT = { strip: 'bench', split: 'bench', sew: 'bench', weave: 'loom', dye: 'vat' };
export function seatOf(k, st) {
  if (k === 'reap') return reapAt(st.i); const K = YARD[AT[k]], back = AT[k] === 'bench' ? K.seat : -K.seat; return { ...placeOf(K, 0, back), face: K.ry };
}
/** 쐐기풀 앞에 서는 자리: 남쪽에서 북쪽을 본다 (포기가 카메라와 몸 사이에 끼지 않게 조금 비켜) */
export const reapAt = (i) => { const [x, z] = YARD.patch[i]; return { x: x + 0.10, z: z + 0.44, face: Math.PI }; };

// ---- 쐐기풀밭 ----
/** 익은 정도 0(아직 어리다)~1. 밑동이 갈색으로 여문다 */
export const ripeOf = (c) => (c.age < CLOTH.young ? 0 : clamp(0.4 + 0.6 * (c.age - CLOTH.young) / (CLOTH.ripe - CLOTH.young), 0, 1));
export const growOf = (c) => clamp(0.12 + 0.88 * c.age / CLOTH.ripe, 0.12, 1);
export const standing = (s) => s.cloth.stand.reduce((a, c) => a + (ripeOf(c) > 0 ? c.n : 0), 0);
/** 한 손에 베는 줄기 수: 숙련과 낫 */
export const handful = (s) => CLOTH.hand + Math.floor((lvOf(s) - 1) / 3) + Math.max(0, (+s.tools.sickle || 0) - 1);
function nextClump(s, from) { let best = -1, bd = 1e9; const p = from >= 0 ? YARD.patch[from] : [s.player.x, s.player.z]; s.cloth.stand.forEach((c, i) => { if (!c.n || ripeOf(c) <= 0) return; const d = Math.hypot(YARD.patch[i][0] - p[0], YARD.patch[i][1] - p[1]); if (d < bd) { bd = d; best = i; } }); return best; }

// ---- 가진 것 ----
export const dryOf = (s) => (s.cloth.cut ? clamp((s.day - s.cloth.cut.d) * 0.2, 0, 0.6) : 0);
export const hung = (s) => s.cloth.tae.filter((t) => t.hang);
export const dyeName = (c) => DYE.reduce((n, [at, name]) => (c >= at ? name : n), DYE[0][1]);
/** 바탕빛 이름: 물 안 든 천은 바랜 만큼 누런 → 흰 */
export const toneName = (b) => (b.c >= 0.10 ? dyeName(b.c) : b.w >= 0.75 ? '흰' : b.w >= 0.45 ? '우윳빛' : '누런');
export const boltName = (b) => `${toneName(b)} ${SAE[b.sae].name}`;
export const wearName = (w) => `${toneName(w)} ${SAE[w.sae || 0].wear}`;
export const wornOf = (s) => (s.cloth && s.cloth.worn ? s.cloth.wear.find((w) => w.id === s.cloth.worn) || null : null);
const dyeK = (b) => (b.c >= 0.10 ? 1.18 + 0.30 * b.c - 0.5 * (b.u || 0) : 0.8 + 0.3 * b.w);
export const taeValue = (t) => Math.round(CLOTH.value.tae * (0.6 + 0.5 * t.q + 0.5 * t.w));
export const yarnValue = (y) => Math.round(CLOTH.value.yarn * SAE[y.sae].k * (0.6 + 0.6 * y.q));
export const boltValue = (b) => Math.round(CLOTH.value.bolt * SAE[b.sae].k * [1, 1.35, 1.75, 2.3][b.q] * dyeK(b));
export const wearValue = (w) => Math.round(CLOTH.value.wear * SAE[w.sae].k * [1, 1.35, 1.75, 2.3][w.q] * dyeK(w));
const LISTS = { tae: taeValue, yarn: yarnValue, bolt: boltValue, wear: wearValue };
export const clothValue = (k, e) => LISTS[k](e);
export function sellCloth(s, k, i) { const L = s.cloth[k], e = L && L[i]; if (!e || e.mom || (k === 'tae' && e.hang)) return { ok: false }; const gain = clothValue(k, e); L.splice(i, 1); if (k === 'wear' && s.cloth.worn === e.id) { s.cloth.worn = 0; s.cool = 0; } coin(s, gain, 'cloth'); s.stats.earned = (s.stats.earned || 0) + gain; return { ok: true, gain, e }; }

// ---- 널기·걷기 ----
export function hangTae(s) { const L = s.cloth.tae.filter((t) => !t.hang && t.w < 0.97); if (!L.length) return { ok: false, why: 'none' }; for (const t of L) { t.hang = 1; t.wet = 1; } return { ok: true, n: L.length }; }
export const canWet = (s) => hung(s).some((t) => !t.wet);
export function wetTae(s) { const L = hung(s).filter((t) => !t.wet); for (const t of L) t.wet = 1; return { ok: L.length > 0, n: L.length }; }
export function takeTae(s) { const L = hung(s); for (const t of L) { t.hang = 0; t.wet = 0; } return { ok: L.length > 0, n: L.length }; }

// ---- 날실 걸기 ----
/** 베틀에 걸 실(같은 굵기 두 타래)이 있나 → 고를 수 있는 굵기들 */
export const warpable = (s) => SAE.map((_, i) => i).filter((i) => s.cloth.yarn.filter((y) => y.sae === i).length >= 1);
export function setWarp(s, sae) {
  const c = s.cloth; if (!c.have) return { ok: false, why: 'loom' }; if (c.loom) return { ok: false, why: 'busy' }; const i = c.yarn.findIndex((y) => y.sae === sae); if (i < 0) return { ok: false, why: 'yarn' };
  const [y] = c.yarn.splice(i, 1); c.loom = { sae, q: y.q, w: y.w, N: CLOTH.rows, rows: [], ready: s.day + 1, weft: null }; return { ok: true };
}
export const loomReady = (s) => !!(s.cloth.loom && s.day >= s.cloth.loom.ready);

// ---- 할 수 있나 ----
export function canDo(s, k, arg = 0) {
  const c = s.cloth; if (c.on) return { ok: false, why: 'busy' }; if (s.sled && s.sled.held) return { ok: false, why: 'sled' }; if (s.stamina < 14) return { ok: false, why: 'tired' };
  if (k === 'reap') return !+s.tools.sickle ? { ok: false, why: 'sickle' } : standing(s) ? { ok: true } : { ok: false, why: 'young' };
  if (k === 'strip') return !c.cut || c.cut.n < CLOTH.bunch ? { ok: false, why: 'stalk' } : c.tae.length >= CLOTH.tae ? { ok: false, why: 'full' } : { ok: true };
  if (k === 'split') return lvOf(s) < SAE[arg].need ? { ok: false, why: 'skill' } : !c.tae.some((t) => !t.hang) ? { ok: false, why: 'tae' } : c.yarn.length >= CLOTH.yarn ? { ok: false, why: 'full' } : { ok: true };
  if (k === 'weave') { const L = c.loom; return !c.have ? { ok: false, why: 'loom' } : !L ? { ok: false, why: 'warp' } : !loomReady(s) ? { ok: false, why: 'wait' } : !L.weft && !weftOf(s, L.sae) ? { ok: false, why: 'yarn' } : c.bolt.length >= CLOTH.bolt ? { ok: false, why: 'full' } : { ok: true }; }
  if (k === 'dye') return !c.vat ? { ok: false, why: 'vat' } : !(c.bolt[arg] || null) ? { ok: false, why: 'bolt' } : { ok: true };
  if (k === 'sew') return !c.sew ? { ok: false, why: 'learn' } : !c.bolt[arg] ? { ok: false, why: 'bolt' } : { ok: true };
  return { ok: false };
}
/** 씨실로 쓸 실: 같은 새 가운데 가장 고른 것. 어머니의 베에는 어떤 실이든 좋다 */
function weftOf(s, sae) { const L = s.cloth.yarn.filter((y) => y.sae === sae || (s.cloth.loom && s.cloth.loom.mom)); return L.sort((a, b) => (b.sae === sae) - (a.sae === sae) || b.q - a.q)[0] || null; }

export const working = (s) => (s.cloth && s.cloth.on) || null;
export const atCloth = (s) => { const C = working(s); return !!(C && !C.away); };
/** 일을 벌인다. arg = 가르기: 굵기 번호, 물들이기·바느질: 천 번호 */
export function startCloth(s, k, arg = 0) {
  const ok = canDo(s, k, arg); if (!ok.ok) return ok; const c = s.cloth, C = { k, st: null, there: false, away: false, wait: 0.35, wt: 0, t: 0, sc: [], seed: hash(s.seed, s.day, c.next++), res: null };
  if (k === 'strip') { const q = c.cut.q * (1 - 0.5 * dryOf(s)); C.iq = r3(q); C.dry = dryOf(s); if ((c.cut.n -= CLOTH.bunch) <= 0) c.cut = null; }
  if (k === 'split') { const L = c.tae.filter((t) => !t.hang).sort((a, b) => b.w - a.w)[0]; c.tae.splice(c.tae.indexOf(L), 1); C.iq = L.q; C.w = L.w; C.sae = arg; }
  if (k === 'weave' && !c.loom.weft) { const y = weftOf(s, c.loom.sae); c.yarn.splice(c.yarn.indexOf(y), 1); c.loom.weft = { q: y.q, w: y.w, sae: y.sae }; }
  if (k === 'dye' || k === 'sew') C.bolt = c.bolt.splice(arg, 1)[0];
  c.on = C; C.st = STEP[k].make(s, C, rng(hash(C.seed, 7))); if (s.gather) s.gather = null; return { ok: true, C };
}
/** 자리를 뜬다: 베기·짜기는 한 만큼 남고, 물들이기는 그대로 헹군다. 나머지는 하던 데서 이어 한다 */
export function leaveCloth(s) {
  const C = working(s), ev = []; if (!C) return ev; if (C.res) { s.cloth.on = null; return ev; } if (STEP[C.k].leave) { STEP[C.k].leave(s, C, C.st, ev); s.cloth.on = null; return ev; } C.away = true; C.there = false; C.st.on = 0; return ev;
}
export function resumeCloth(s) { const C = working(s); if (!C) return false; C.away = false; C.there = false; C.wt = 0; C.wait = 0.4; return true; }
export function dropCloth(s) { const C = working(s); if (!C) return false; if (C.bolt) s.cloth.bolt.push(C.bolt); s.cloth.on = null; return true; }

// ---- 일 ----
const noise = (st, x) => Math.sin(x * 2.1 + st.p[0]) * 0.55 + Math.sin(x * 4.7 + st.p[1]) * 0.33 + Math.sin(x * 9.3 + st.p[2]) * 0.18;
export const STEP = {
  // 베기: 누르는 동안 왼팔로 줄기를 그러모으고, 놓으면 낫을 밑동에 걸어 당긴다. 한 손에 잡히는 것보다 많이 쥐면 짓이겨진다
  reap: {
    verb: () => ({ t: '베기', hold: true }), make: (s) => ({ k: 'reap', i: nextClump(s, -1), g: 0, on: 0, cd: 0, n: 0, q: [] }),
    tick(s, C, st, dt, ev) { st.cd = Math.max(0, st.cd - dt); if (st.on && st.cd <= 0) { const c = s.cloth.stand[st.i], a = Math.round(st.g); st.g = Math.min(c.n, st.g + dt * 6.2 * hand(s)); if (Math.round(st.g) > a) ev.push({ type: 'grab', n: Math.round(st.g) }); } else st.g = Math.max(0, st.g - dt * 14); },
    press(s, C, st) { st.on = 1; st.g = 0; },
    release(s, C, st, ev) {
      if (!st.on) return; st.on = 0; const c = s.cloth.stand[st.i], n = Math.min(c.n, Math.round(st.g)); if (n < 1) return; const cap = handful(s), clean = Math.min(1, cap / n), v = r3(ripeOf(c) * (0.45 + 0.55 * clean)); spend(s, CLOTH.cost.reap + 0.3 * n);
      c.n -= n; st.n += n; st.q.push([n, v]); st.cd = 0.62; st.g = 0; ev.push({ type: 'reap', n, v, clean, i: st.i, left: c.n, ripe: ripeOf(c) }); if (!c.n) c.age = 0; if (s.stamina < 6) { finish(s, C, ev); ev.push({ type: 'tired' }); return; }
      if (!c.n) { const j = nextClump(s, st.i); if (j < 0) { C.wait = 0.9; st.end = 1; } else { st.i = j; C.there = false; C.wt = -0.55; } }
    },
    leave(s, C, st, ev) { finish(s, C, ev); },
  },
  // 훑기: 누르는 동안 껍질 가닥이 칼 밑으로 빨리 지나간다. 잎 진 마디에서 늦추지 않으면 칼이 튀어 겉껍질이 남는다. 매끈히 지나가면 겉껍질이 한 줄로 길게 벗겨진다
  strip: {
    verb: () => ({ t: '당기기', hold: true }),
    make: (s, C, r) => ({ k: 'strip', on: 0, j: 0, x: 0, v: 0, curl: 0, best: 0, hit: -1, q: [], R: Array.from({ length: CLOTH.ribs }, () => ({ nd: [0.22, 0.42, 0.61, 0.80].map((x) => r3(x + (r() - 0.5) * 0.09)), sk: [] })) }),
    tick(s, C, st, dt, ev) {
      const R = st.R[st.j], tough = 1 - 0.5 * (C.dry || 0); st.v = clamp(st.v + (st.on ? 1.05 : -2.7) * dt, 0, 1); if (!st.on && st.v < 0.02) st.v = 0; if (st.v > 0) spend(s, CLOTH.cost.strip * dt); const a = st.x; st.x = Math.min(1, a + dt * st.v * 0.62 * tough * hand(s)); st.curl += st.x - a; st.best = Math.max(st.best, st.curl);
      const lim = stripLim(s); R.nd.forEach((n, i) => { if (a < n && st.x >= n) { if (st.v > lim) { const w = r3(0.045 + 0.10 * (st.v - lim)); R.sk.push([n, w]); st.curl = 0; ev.push({ type: 'skip', x: n, w, i }); } else ev.push({ type: 'node', x: n, i }); } });
      if (st.x < 1) return; const v = clamp(1 - R.sk.reduce((m, q) => m + q[1], 0) * 2.6, 0, 1); st.q.push(r3(v)); ev.push({ type: 'rib', j: st.j, v }); st.on = 0; st.v = 0; if (st.j + 1 < st.R.length) { st.j++; st.x = 0; st.curl = 0; C.wait = 0.75; } else { C.wait = 0.9; st.end = 1; }
    },
    press(s, C, st) { st.on = 1; }, release(s, C, st) { st.on = 0; },
  },
  // 가르기·잇기: 속껍질을 이로 물어 가르면 틈이 이쪽저쪽으로 흐른다. 누르면 왼쪽, 놓으면 오른쪽으로 흘러 가운데를 지킨다. 다 갈라지면 무릎에 대고 비벼 앞 실에 잇는다
  split: {
    verb: (s, C, st) => ({ t: st.ph === 'roll' ? '비벼 잇기' : '가르기', hold: true }),
    make: (s, C, r) => ({ k: 'split', on: 0, j: 0, x: 0, r: 0.5, u: 0, ph: 'split', roll: 0, tear: 0, e: [], q: [], p: [r() * 6.28, r() * 6.28, r() * 6.28], P: [] }),
    tick(s, C, st, dt, ev) {
      if (st.ph === 'roll') { if (st.on) { const a = st.roll; st.roll = Math.min(1, st.roll + dt / 0.55 * hand(s)); if (a < 1 && st.roll >= 1) ev.push({ type: 'twist' }); } else if (st.roll > 0 && st.roll < 0.35) st.roll = 0; return; }
      const tol = SAE[C.sae].tol, h = hand(s); spend(s, CLOTH.cost.split * dt); st.u += ((st.on ? 1 : -1) - st.u) * to(dt, 0.11); st.r = clamp(st.r + (st.u * 0.36 + noise(st, st.x * 5 + st.j * 7) * Math.min(0.31, 0.24 * tol / (0.65 + 0.35 * h))) * dt * h, 0, 1); st.x = Math.min(1, st.x + dt * 0.36 * h); const d = Math.abs(st.r - 0.5); st.e.push(r3(clamp(1 - Math.max(0, d - 0.05 - zone(s) * 0.15) / 0.26 * tol, 0, 1))); (st.P[st.j] ||= []).push(r3(st.r)); if (st.P[st.j].length > 400) st.P[st.j].shift();
      if (d > 0.40) { st.tear++; st.r = 0.5; st.u = 0; C.wait = 0.55; ev.push({ type: 'tear', x: st.x }); }
      if (st.x >= 1) { st.ph = 'roll'; st.roll = 0; st.on = 0; C.wait = 0.45; ev.push({ type: 'parted', j: st.j }); }
    },
    press(s, C, st) { st.on = 1; },
    release(s, C, st, ev) {
      st.on = 0; if (st.ph !== 'roll' || st.roll < 0.35) return; const jn = win(st.roll, 0.85, 2, 0.6), v = r3(clamp(avg(st.e) * (0.75 + 0.25 * jn), 0, 1)); st.q.push(v); ev.push({ type: 'joined', j: st.j, v, jn }); st.e = [];
      if (st.j + 1 < CLOTH.slivers) { st.j++; st.x = 0; st.r = 0.5; st.u = 0; st.ph = 'split'; st.roll = 0; C.wait = 0.7; } else { C.wait = 0.8; st.end = 1; }
    },
  },
  // 짜기: 누르면 발을 당겨 잉아가 들리고 날실이 벌어진다 → 북이 건너간다 → 놓으면 바디를 치고 날실이 되돌아가며 다시 벌어진다 → 북이 되건너온다
  weave: {
    verb: () => ({ t: '발판 밟기', hold: true }), make: (s) => ({ k: 'weave', on: 0, side: 0, t: 9, go: 0, run: 0, F: shuttleT(s, 0), snag: 0 }),
    tick(s, C, st, dt, ev) { if (!st.go) return; const a = st.t; st.t += dt; const e = 0.24 + st.F; if (a < 0.24 && st.t >= 0.24) ev.push({ type: 'throw', side: st.side }); if (a < e && st.t >= e) { ev.push({ type: 'catch', side: st.side }); if (s.cloth.loom.rows.length + 1 >= s.cloth.loom.N) { st.last = 1; } } if (st.last && st.t > e + 0.35) { beat(s, C, st, ev); st.go = 0; st.end = 1; C.wait = 1.0; } },
    press(s, C, st, ev) { st.on = 1; toggle(s, C, st, ev); }, release(s, C, st, ev) { if (!st.on) return; st.on = 0; toggle(s, C, st, ev); },
    leave() {},
  },
  // 바느질(홈질): 누르면 바늘이 천 밑으로, 놓으면 위로. 땀 길이가 고르면 솔기가 곱다
  sew: {
    verb: () => ({ t: '바늘땀', hold: true }), make: () => ({ k: 'sew', on: 0, au: 0, j: 0, x: 0, last: 0, S: Array.from({ length: CLOTH.seams }, () => []), q: [] }),
    tick(s, C, st, dt, ev) {      // 손을 놓고 있어도 땀은 이어진다 (길고 엉성하게)
      st.x = Math.min(CLOTH.stitch, st.x + dt * 2.35 * (0.75 + 0.25 * hand(s))); const d = st.x - st.last; if (st.x >= CLOTH.stitch) { stitch(s, C, st, ev, 0); return; } if (st.on ? d > 2.2 || (st.au && d > 1.6) : d > 2.2) stitch(s, C, st, ev, st.on ? 0 : 1, 1);
    },
    press(s, C, st, ev) { if (st.on) { st.au = 0; return; } if (st.x - st.last >= 0.2) stitch(s, C, st, ev, 1); }, release(s, C, st, ev) { if (!st.on || st.au) return; if (st.x - st.last < 0.2) st.x = Math.min(CLOTH.stitch, st.last + 0.2); stitch(s, C, st, ev, 0); },
  },
  // 대청 물: 누르는 동안 담가 주무르고, 놓으면 건져 바람을 쐰다. 누런 풀빛이던 천이 푸르러진 다음에 다시 담가야 얼룩지지 않는다
  dye: {
    verb: () => ({ t: '담그기', hold: true }), alt: (s, C, st) => (st.dips && !st.on ? '헹구기' : ''), make: (s, C) => ({ k: 'dye', on: 0, y: 0, m: 0, ox: 1, c: C.bolt.c || 0, c0: C.bolt.c || 0, u: C.bolt.u || 0, dips: 0 }),
    tick(s, C, st, dt, ev) {
      st.y = clamp(st.y + (st.on ? dt / 0.42 : -dt / 0.6), 0, 1); if (st.on && st.y >= 0.85) { if (!st.m) ev.push({ type: 'dip', n: st.dips + 1 }); st.m += dt * hand(s); spend(s, CLOTH.cost.dye * dt); }
      if (!st.on && st.m > 0 && st.y < 0.6) { const g = (1 - Math.exp(-st.m / 1.1)) * 0.36 * (1 - st.c); st.c0 = st.c; st.c = r3(Math.min(0.95, st.c + g)); if (st.dips && st.oxIn < 0.72) { st.u = r3(Math.min(0.6, st.u + (0.72 - st.oxIn) * 0.35)); ev.push({ type: 'blotch' }); } if (st.m < 0.45) st.u = r3(Math.min(0.6, st.u + 0.08)); st.m = 0; st.dips++; st.ox = 0; ev.push({ type: 'lift', c: st.c }); }
      if (st.ox < 1 && st.y < 0.6) { const a = st.ox; st.ox = Math.min(1, st.ox + dt / 3.4); if (a < 1 && st.ox >= 1) ev.push({ type: 'blue', c: st.c }); }
    },
    press(s, C, st) { if (st.on) return; st.on = 1; st.oxIn = st.ox; }, release(s, C, st) { st.on = 0; },
    alt2(s, C, st, ev) { if (!st.dips || st.on) return; C.wait = 0.8; st.end = 1; }, leave(s, C, st, ev) { finish(s, C, ev); },
  },
};
/** 마디를 매끈히 넘는 빠르기 한계 */
export const stripLim = (s) => 0.40 + zone(s) * 0.7;
/** 북이 건너가는 초: 가락이 붙을수록 빨라진다 */
export const shuttleT = (s, run) => lerp(0.44, 0.25, Math.min(1, run / 14)) / (0.7 + 0.3 * hand(s));
function beat(s, C, st, ev) {
  const e = 0.24 + st.F, late = st.t - e - 0.10, g = 0.22 + zone(s) * 0.9, v = st.t < e ? 0.25 : r3(clamp(1 - Math.max(0, late - g) / 1.4, 0.35, 1)); s.cloth.loom.rows.push(v); spend(s, CLOTH.cost.weave);
  if (st.t < e) { st.run = 0; st.snag++; ev.push({ type: 'snag' }); } else { st.run = v > 0.8 ? st.run + 1 : 0; } ev.push({ type: 'beat', v, n: s.cloth.loom.rows.length, run: st.run }); st.F = shuttleT(s, st.run); return v;
}
function toggle(s, C, st, ev) {
  if (st.last) return; let lag = 0; if (st.go) { const early = st.t < 0.24 + st.F; if (st.t < 0) return; beat(s, C, st, ev); if (early) lag = 0.6; if (s.cloth.loom.rows.length >= s.cloth.loom.N) { st.go = 0; st.end = 1; C.wait = 1.0; return; } } st.go = 1; st.side ^= 1; st.t = -lag; ev.push({ type: 'shed', side: st.side });
}
/** 바늘이 천을 지난다: under 1 = 밑으로, 0 = 위로. S[j]에는 지난 자리가 번갈아(밑·위) 쌓인다 */
function stitch(s, C, st, ev, under, auto = 0) {
  const end = st.x >= CLOTH.stitch, d = st.x - st.last, z = zone(s), v = r3(win(d, 0.72 - z * 0.7, 1.28 + z * 0.7, 0.8)); if (!end || d > 0.6) st.q.push(v); if (!end || st.on) { st.S[st.j].push(r3(st.x)); spend(s, CLOTH.cost.sew); ev.push({ type: 'stitch', v, under, auto, x: st.x, d }); } st.last = st.x; st.on = under; st.au = auto && under ? 1 : 0;
  if (!end) return; ev.push({ type: 'seam', j: st.j, v: r3(avg(st.q)) }); st.on = 0; if (st.j + 1 < CLOTH.seams) { st.j++; st.x = st.last = 0; C.wait = 1.1; } else { C.wait = 1.1; st.end = 1; }
}
const lvGrade = (s, v) => Math.min(gradeOf(v), lvOf(s) >= 3 ? 3 : 2);
/** 일이 끝났다: 얻은 것을 쌓고 C.res에 적는다 */
function finish(s, C, ev) {
  const c = s.cloth, st = C.st; let res = null, xp = 0;
  if (C.k === 'reap') { if (st.n) { const v = st.q.reduce((a, [n, q]) => a + n * q, 0) / st.n; c.cut = c.cut ? { n: c.cut.n + st.n, q: mixq(c.cut.q, c.cut.n, v, st.n), d: Math.max(c.cut.d, s.day) } : { n: st.n, q: r3(v), d: s.day }; xp = st.n * 0.05; res = { n: st.n, v: r3(v) }; s.stats.ramie = (s.stats.ramie || 0) + st.n; } }
  else if (C.k === 'strip') { const v = avg(st.q); c.tae.push(res = { q: r3(v * (0.6 + 0.4 * C.iq)), w: r3(0.10 + 0.22 * v), hang: 0, wet: 0 }); res = { ...res, v: r3(v), curl: st.best }; xp = 0.7 + 0.8 * v; }
  else if (C.k === 'split') { const v = avg(st.q) * (0.75 + 0.25 * C.iq); c.yarn.push({ sae: C.sae, q: r3(v), w: C.w }); res = { sae: C.sae, q: r3(v), v: avg(st.q) }; xp = 0.8 + 0.9 * v + 0.4 * C.sae; }
  else if (C.k === 'weave') { const L = c.loom, v = 0.62 * avg(L.rows) + 0.19 * L.q + 0.19 * L.weft.q, q = lvGrade(s, v), b = { id: c.next++, sae: L.sae, q, v: r3(v), w: r3((L.w + L.weft.w) / 2), c: 0, u: 0, mom: L.mom || 0, r: L.rows.slice() }; c.bolt.push(b); res = { ...b, first: !c.made.bolt }; c.made.bolt = (c.made.bolt || 0) + 1; c.loom = null; xp = 2 + 1.4 * v; }
  else if (C.k === 'dye') { const b = C.bolt; b.c = st.c; b.u = st.u; c.bolt.push(b); C.bolt = null; res = { ...b }; xp = 0.5 + 0.2 * st.dips; }
  else if (C.k === 'sew') { const b = C.bolt, sv = avg(st.q), v = 0.5 * sv + 0.5 * (b.v ?? (b.q + 0.5) / 4), q = Math.min(lvGrade(s, v), sv > 0.45 ? 3 : 1), w = { id: c.next++, k: 'jeoksam', sae: b.sae, q, w: b.w, c: b.c, u: b.u, mom: b.mom }; c.wear.push(w); C.bolt = null; res = { ...w, v: r3(sv), first: !c.made.wear }; c.made.wear = (c.made.wear || 0) + 1; xp = 1.6 + 1.2 * v; }
  C.res = res || {}; const up = xp ? gainSkill(s, 'weave', xp) : 0; ev.push({ type: 'done', k: C.k, res: C.res, skillUp: up }); return res;
}

// ---- 흐르기 ----
/** 앉을 자리로: 베틀·작업대는 막힌 자리라, 가까이 오면 몸을 들여놓듯 곧장 들어간다 */
function seatTo(s, at, dt) { const p = s.player, dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz), v = dt * 2.4; if (d > 1.4) return stepTo(s, at, dt); if (d <= v) { p.x = at.x; p.z = at.z; return true; } p.x += dx / d * v; p.z += dz / d * v; return false; }
export function clothTick(s, dt) {
  const C = working(s), ev = []; if (!C || C.away) return ev; C.t += dt; const at = seatOf(C.k, C.st);
  if (!C.there) { C.wt += dt; if (C.wt < 0) return ev; if (seatTo(s, at, dt * 1.2) || C.wt > 1.7) { C.there = true; C.wt = 0; s.player.x = at.x; s.player.z = at.z; ev.push({ type: 'there' }); } s.player.face = at.face; return ev; }
  s.player.face = at.face; if (C.res) return ev; if (C.wait > 0) { C.wait -= dt; if (C.wait <= 0 && C.st.end) finish(s, C, ev); return ev; } STEP[C.k].tick(s, C, C.st, dt, ev); return ev;
}
const ready = (s) => { const C = working(s); return C && !C.away && C.there && !C.res && C.wait <= 0 && !C.st.end ? C : null; };
export function clothPress(s) { const C = ready(s), ev = []; if (C) STEP[C.k].press(s, C, C.st, ev); return ev; }
export function clothRelease(s) { const C = working(s), ev = []; if (C && !C.away && !C.res && C.st && !C.st.end) STEP[C.k].release(s, C, C.st, ev); return ev; }
export function clothAlt(s) { const C = ready(s), ev = []; if (C && STEP[C.k].alt2) STEP[C.k].alt2(s, C, C.st, ev); return ev; }
export function clothVerb(s) { const C = ready(s); if (!C) return { main: { t: '' }, alt: '' }; const S = STEP[C.k]; return { main: S.verb(s, C, C.st), alt: S.alt ? S.alt(s, C, C.st) : '' }; }
/** 다 된 것을 거둔다 */
export function takeCloth(s) { const C = working(s); if (!C || !C.res) return null; const r = C.res; s.cloth.on = null; return { k: C.k, ...r }; }

/** 지금 모습 한마디 */
export function clothSay(s) {
  const C = working(s); if (!C || C.res || !C.st) return ''; const st = C.st;
  if (st.k === 'reap') { const c = s.cloth.stand[st.i]; if (!c) return ''; const n = Math.round(st.g), cap = handful(s); return st.on ? (n > cap ? '너무 많이 쥐었다' : n >= cap ? '한 손 가득하다' : '') : ripeOf(c) < 0.95 ? '밑동이 아직 푸르다' : ''; }
  if (st.k === 'strip') return st.curl > 0.55 ? '겉껍질이 한 줄로 길게 벗겨진다' : C.dry > 0.15 ? '말라서 잘 안 벗겨진다' : '';
  if (st.k === 'split') return st.ph === 'roll' ? '' : st.r < 0.30 ? '왼쪽이 가늘어진다' : st.r > 0.70 ? '오른쪽이 가늘어진다' : '';
  if (st.k === 'weave') return st.run >= 8 ? '가락이 붙었다' : '';
  if (st.k === 'dye') return st.y > 0.5 ? (st.m > 2.6 ? '물이 다 들었다' : '') : !st.dips ? '' : st.ox < 0.35 ? '풀빛이 돈다' : st.ox < 0.9 ? '바람을 쐬며 푸르러진다' : dyeName(st.c); return '';
}

// ---- 입기 ----
export const coolOf = (w) => r3(CLOTH.cool[w.q] + 0.015 * w.sae);
/** 입거나 벗는다. 쐐기풀 옷 덕에 한낮 바깥일에 기력이 덜 든다 (s.cool: sim의 spend가 읽는다) */
export function wearIt(s, id) { const w = s.cloth.wear.find((e) => e.id === id); if (!w) return { ok: false }; s.cloth.worn = s.cloth.worn === id ? 0 : id; s.cool = s.cloth.worn ? coolOf(w) : 0; return { ok: true, on: !!s.cloth.worn, w }; }

/** 하룻밤: 쐐기풀이 자라고, 널어 둔 속껍질이 볕에 바랜다. sun = 그날 맑았나 */
export function clothNight(s, sun) {
  const c = s.cloth; if (!c) return; for (const p of c.stand) { p.age++; if (p.n ? p.n < CLOTH.stalks : p.age >= CLOTH.young) p.n = p.n ? p.n + 1 : CLOTH.stalks; } for (const t of hung(s)) { t.w = r3(Math.min(1, t.w + (sun ? (t.wet ? CLOTH.sun.wet : CLOTH.sun.dry) : CLOTH.sun.dull))); t.wet = 0; }
}
