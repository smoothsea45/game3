// 의식주 — 채집 (순수: 상태를 바꾼다. 포기 하나하나의 규칙은 herbs.mjs)
import { coin } from './book.mjs';
import { HERBS, HERB } from './data.mjs';
import * as HB from './herbs.mjs';
import { spend, gainSkill, skillOf, hungerK, blockedFor, stepTo } from './sim.mjs';

export const U = 0.62;      // 1m = 0.62칸 (사람 크기와 같은 자)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2, r2 = (x) => Math.round(x * 100) / 100;
const turn = (a, b) => Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI);
export const herbById = (s, id) => (s.herbs || []).find((h) => h.id === id) || null;
export const handOf = (s) => skillOf(s, 'herb').hand * (0.6 + 0.4 * hungerK(s));
export const hoeOf = (s) => HERB.hoeK[clamp(+s.tools.hoe || 0, 0, 4)];

/** 손수 벼린 연장(괭이·낫) 가운데 가장 나은 것을 내 연장으로 쓴다 (쥐던 것보다 나을 때만) → { ok, q 품질 0~3 } */
const OWN = ['hoe', 'sickle'];
export function bestOf(s, k) { if (!s.goods[k]) return -1; const Q = (s.qual && s.qual[k]) || []; for (let q = 3; q > 0; q--) if (Q[q] > 0) return q; return 0; }
export const canUse = (s, k) => OWN.includes(k) && bestOf(s, k) + 1 > (+s.tools[k] || 0);
export function useTool(s, k) {
  const q = OWN.includes(k) ? bestOf(s, k) : -1; if (q < 0) return { ok: false, why: 'none' }; if (q + 1 <= (+s.tools[k] || 0)) return { ok: false, why: 'same' };
  if (s.qual && s.qual[k] && s.qual[k][q] > 0) s.qual[k][q]--; if (--s.goods[k] <= 0) { delete s.goods[k]; if (s.qual) delete s.qual[k]; } s.tools[k] = q + 1; return { ok: true, q };
}

// ---- 찾기 ----
/** 손 닿는 포기 (바라보는 쪽을 먼저) */
export function nearHerb(s) {
  if (s.where !== 'village' || !s.herbs) return null; const p = s.player; let best = null, bw = HERB.reach;
  for (const h of s.herbs) { if (!HB.ready(h)) continue; const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz); if (d >= HERB.reach) continue; const w = d - (d > 0.2 ? (dx * Math.sin(p.face) + dz * Math.cos(p.face)) / d * 0.3 : 0.3); if (w < bw) { bw = w; best = h; } }
  return best;
}
/** 무릎 꿇을 자리 { x, z, face, a }: 온 쪽을 먼저, 몸이 끼지 않고 맞은편(보는 쪽)이 트인 데 */
export function stanceOf(s, h) {
  const p = s.player, a0 = Math.atan2(p.z - h.z, p.x - h.x), d = (HB.isRoot(h) ? HERB.standDig : HERB.stand) * U, L = [];
  if (h.k === 'pyogo') L.push(h.ry + Math.PI / 2, h.ry - Math.PI / 2); else for (let i = 0; i < 24; i++) L.push((i / 24) * TAU);
  let best = null, bw = Infinity; const m = HB.mateOf(h);
  for (const a of L) {
    const ca = Math.cos(a), sa = Math.sin(a), x = h.x + ca * d, z = h.z + sa * d; let w = turn(a, a0); if (m) w += 1.8 * Math.cos(a - m.a) ** 2;      // 곁의 꽃대가 몸에도 눈앞에도 걸리지 않게 옆으로 비켜 앉는다
    for (const t of s.trees) { const vx = t.x - h.x, vz = t.z - h.z, k = t.dia / 2; if (t.st === 'down') continue; const n = clamp(-(vx * ca + vz * sa), 0, 1.9), off = Math.hypot(vx + ca * n, vz + sa * n); if (off < k + 0.26) w += t.st === 'up' ? 3 : 1; if (Math.hypot(t.x - x, t.z - z) < k + 0.2) w += 7; }
    for (const q of [0.9, 1.7]) if (blockedFor({ ...s, trees: [], herbs: [] }, h.x - ca * q, h.z - sa * q, 0.12)) w += 3;
    if (blockedFor({ ...s, trees: [], herbs: [] }, x, z, 0.16)) w += 7;
    if (w < bw) { bw = w; best = { x, z, a, face: Math.atan2(h.x - x, h.z - z) }; }
  }
  return best;
}

// ---- 하기 ----
export function canGather(s, h) {
  if (!h || !HB.ready(h)) return { ok: false, why: 'none' };
  if (s.sled && s.sled.held) return { ok: false, why: 'sled' };
  if (HB.isRoot(h) && !+s.tools.hoe) return { ok: false, why: 'nohoe' };
  if (s.stamina < 12) return { ok: false, why: 'tired' };
  if (basketG(s) >= HERB.cap) return { ok: false, why: 'full' };
  return { ok: true };
}
export function startGather(s, id) {
  const h = herbById(s, id), c = canGather(s, h); if (!c.ok) return c; const at = stanceOf(s, h);
  s.gather = { id, at, there: false, got: [], grip: null, cool: 0, f: 0, t: 0 }; if (HB.isRoot(h) && !h.pit) h.pit = HB.newPit(); return { ok: true, herb: h };
}
const now = (s) => (s.gather ? herbById(s, s.gather.id) : null);
const put = (s, h, r, what) => { const e = addHerb(s, h.k, r.g, r.q); s.gather.got.push({ k: h.k, g: r.g, q: r.q }); const xp = 0.35 + r.g / 90; const up = gainSkill(s, 'herb', xp); s.stats.herbs = (s.stats.herbs || 0) + 1; const K = s.stats.herbK ||= {}; K[h.k] = (K[h.k] || 0) + 1; if (what === 'out' && r.q >= 0.95) s.stats.clean = (s.stats.clean || 0) + 1; return { type: what, k: h.k, id: h.id, ...r, full: e.full, skillUp: up }; };

/** 낱개 i를 u 높이에서 쥔다 */
export function grip(s, i, u = 0.6) {
  const h = now(s), G = s.gather; if (!h || !G.there || HB.isRoot(h) || h.got.includes(i)) return { ok: false }; const need = HB.pickNeed(h, i, u); if (!Number.isFinite(need)) return { ok: false };
  if (s.stamina < 2) return { ok: false, why: 'tired' }; G.grip = { i, u: r2(u), f: 0, need }; return { ok: true, need };
}
export function letGo(s) { if (s.gather) s.gather.grip = null; }
/** 괭이질: 포기 안 (x, z)m를 힘 pw로 찍어 당긴다 */
export function hoeAt(s, x, z, pw) {
  const h = now(s), G = s.gather; if (!h || !G.there || !HB.isRoot(h)) return { ok: false }; if (G.cool > 0) return { ok: false, why: 'cool' };
  const c = HERB.cost.hoe, n = c[0] + (c[1] - c[0]) * pw; if (s.stamina < n) return { ok: false, why: 'tired' }; spend(s, n); G.cool = HERB.hoeCool; G.f = 0;
  const lim = HERB.span / 2 - 0.05, hero = [(G.at.x - h.x) / U, (G.at.z - h.z) / U], r = HB.hoe(h.pit, HB.rootOf(h), clamp(x, -lim, lim), clamp(z, -lim, lim), clamp(pw, 0, 1), hero, hoeOf(s) * (0.85 + 0.15 * handOf(s)));
  const up = gainSkill(s, 'herb', 0.05); return { ok: true, ...r, skillUp: up };
}
/** 시간이 흐른다. pulling = 뽑기를 누르고 있나 → 일어난 일 [{type:'there'|'off'|'out'|'snap'}] */
export function gatherTick(s, dt, pulling = false) {
  const G = s.gather, h = now(s), ev = []; if (!G) return ev; if (!h) { s.gather = null; return ev; } G.t += dt; G.cool = Math.max(0, G.cool - dt);
  if (!G.there) { const ok = stepTo(s, G.at, dt * 1.2) || G.t > 1.6; if (ok) { G.there = true; s.player.x = G.at.x; s.player.z = G.at.z; s.player.face = G.at.face; ev.push({ type: 'there' }); } return ev; }
  if (G.grip) {
    G.grip.f += dt * handOf(s);
    if (G.grip.f >= G.grip.need) { const { i, u } = G.grip, r = HB.pickPiece(h, i, u); G.grip = null; if (r) { spend(s, HERB.cost[HERBS[h.k].how]); ev.push({ ...put(s, h, r, 'off'), i, u }); } }
  }
  if (HB.isRoot(h)) {
    G.f = pulling ? Math.min(1, G.f + dt * 0.95) : Math.max(0, G.f - dt * 3);
    if (G.f > 0) { const R = HB.rootOf(h), r = HB.pull(h.pit, R, G.f); if (r) { G.f = 0; spend(s, HERB.cost.pull); h.got.push(0); G.at2 = r.at; const y = HB.rootYield(h, h.pit, r.at); ev.push({ ...put(s, h, y, r.whole && y.whole ? 'out' : 'snap'), at: r.at }); } }
  }
  return ev;
}
export const holdOf = (s) => { const h = now(s); return h && h.pit ? HB.rootHold(h.pit, HB.rootOf(h)) : 1; };
/** 일어선다 → 딴 것들 */
export function endGather(s) { const G = s.gather, h = now(s); if (!G) return []; s.gather = null; if (h) { if (h.pit) h.pit.d = h.pit.d.map((v) => Math.round(v * 1e4) / 1e4); HB.leave(h); if (HB.isRoot(h) && !h.got.length && h.pit && !h.pit.n) delete h.pit; } return G.got; }

// ---- 약초 바구니 ----
export const basketG = (s) => s.basket.reduce((a, e) => a + e.g, 0);
export function addHerb(s, k, g, q, d = s.day) {
  const room = HERB.cap - basketG(s), w = Math.max(0, Math.min(g, room)); if (w <= 0) return { full: true };
  const e = s.basket.find((b) => b.k === k && b.d === d); if (e) { e.q = r2((e.q * e.g + q * w) / (e.g + w)); e.g += w; } else s.basket.push({ k, g: w, q: r2(q), d }); return { full: w < g };
}
/** 싱싱한 정도 0~1 (날마다 시든다) */
export const freshOf = (s, e) => clamp(1 - (s.day - e.d) * (HERB.wilt[e.k] ?? 0.1), 0, 1);
export const herbG = (s, k) => s.basket.reduce((a, e) => a + (e.k === k ? e.g : 0), 0);
/** 종류 k를 g만큼 꺼낸다 (오래된 것부터) → { g, q 상태×싱싱함 } */
export function takeHerb(s, k, g) {
  let left = g, sum = 0; for (const e of s.basket.filter((b) => b.k === k).sort((a, b) => a.d - b.d)) { const t = Math.min(left, e.g); sum += t * e.q * (0.4 + 0.6 * freshOf(s, e)); e.g -= t; left -= t; if (left <= 0) break; }
  s.basket = s.basket.filter((e) => e.g > 0.5); const got = g - left; return { g: got, q: got ? r2(sum / got) : 0 };
}
export const herbValue = (s, k) => Math.round(s.basket.reduce((a, e) => a + (k && e.k !== k ? 0 : (HERBS[e.k].value * e.g) / 100 * (0.35 + 0.65 * e.q) * freshOf(s, e)), 0));
export function sellHerbs(s, k) { const gain = herbValue(s, k), g = k ? herbG(s, k) : basketG(s); if (!g) return { ok: false }; s.basket = k ? s.basket.filter((e) => e.k !== k) : []; coin(s, gain, 'herb'); s.stats.earned = (s.stats.earned || 0) + gain; return { ok: true, gain, g }; }
/** 하룻밤: 다 시든 것은 버린다 */
export function basketNight(s) { s.basket = s.basket.filter((e) => freshOf(s, e) > 0.05); }
