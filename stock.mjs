// 의식주 — 재고 장부 (순수): 누가 무엇을 얼마나 어떤 상태로 가졌나
// 선반 = 줄의 목록 [{ w 물건, n 수량, q 상태 0~1, d 들어온 날 }]. 주인마다 선반 하나: s.stocks[주인] (가족 'home', 나중에 주민·상점·상단)
// 주인공이 지닌 것은 아직 제자리(가방·찬장·장작터…)에 두고 mine()이 장부 꼴로 읽어 준다. 두 곳에 적지 않는다
// 물건 ID = '갈래:이름' (docs/dev/IDS.md). 찬장의 보리 food:barley와 여행빵 food:bread처럼 옛 'rice' 둘을 가른다
import { ITEMS, HERBS, DISHES, METALS, RECIPES, PANTRY, WARES, RATION, CHARCOAL, WOOD, QUALITY } from './data.mjs';
import { pure } from './sim.mjs';
import { takeHerb, freshOf } from './gather.mjs';
import { packed, dishValue } from './cook.mjs';
import { clothValue } from './cloth.mjs';

const r3 = (x) => Math.round(x * 1000) / 1000, E = 1e-6;
const PAN = { barley: 'rice', cheese: 'jang', salt: 'salt', oil: 'oil', honey: 'honey' };      // 장부 이름 → 찬장의 옛 이름
const cut = (w) => { const i = w.indexOf(':'); return [w.slice(0, i), w.slice(i + 1)]; };

/** 물건 하나의 앎: { name, unit, ration 하나가 몇 사람의 하루 끼니인가, fire 하나가 장작 몇 kg만큼 타나, keep 며칠 가나(없으면 안 상한다) } 모르는 물건이면 null */
export function ware(w) {
  const [k, id] = cut(w), W = WARES[w] || {};
  if (k === 'food') { const P = PANTRY[PAN[id]]; return P ? { name: P.name, unit: P.unit, ration: 0, fire: 0, ...W } : WARES[w] ? { ration: 0, fire: 0, ...W } : null; }
  if (k === 'fuel') return WARES[w] ? { ration: 0, fire: 0, ...W } : null;
  if (k === 'herb') return HERBS[id] ? { name: HERBS[id].name, unit: 'g', fire: 0, ...WARES.herb } : null;
  if (k === 'dish') return DISHES[id] && !DISHES[id].tame ? { name: DISHES[id].name, unit: '그릇', ration: r3(DISHES[id].full / RATION.full), fire: 0, ...WARES.dish } : null;
  const N = { ore: ITEMS, metal: METALS, made: RECIPES }[k]; if (N) return N[id] ? { name: N[id].name, unit: k === 'made' ? '개' : 'kg', ration: 0, fire: 0 } : null;
  return ['cloth', 'carve', 'tool'].includes(k) && WARES[w] ? { ration: 0, fire: 0, ...W } : null;      // 옷감·깎은 것·연장
}

// ---- 선반 ----
export const shelf = (s, who) => (s.stocks[who] ||= []);
export const countOf = (L, w) => r3(L.reduce((a, e) => a + (e.w === w ? e.n : 0), 0));
export function put(L, w, n, { q = 1, d }) {
  if (!ware(w)) throw new Error(`모르는 물건 ${w}`); if (!(n > 0) || !Number.isFinite(n) || !Number.isInteger(d)) throw new Error(`잘못된 수량 ${w} ${n}`);
  const e = L.find((x) => x.w === w && x.q === q && x.d === d); if (e) e.n = r3(e.n + n); else L.push({ w, n: r3(n), q, d }); return n;
}
/** n만큼 꺼낸다 (오래된 것부터). 모자라면 하나도 꺼내지 않고 null → 꺼낸 줄들 */
export function take(L, w, n) {
  if (!(n > 0) || countOf(L, w) < n - E) return null; const out = []; let left = n;
  for (const e of L.filter((x) => x.w === w).sort((a, b) => a.d - b.d)) { const t = Math.min(left, e.n); if (t <= E) break; e.n = r3(e.n - t); left -= t; out.push({ ...e, n: r3(t) }); }
  sweep(L); return out;
}
const sweep = (L) => { for (let i = L.length - 1; i >= 0; i--) if (L[i].n < 0.001) L.splice(i, 1); };
/** 며칠 더 가나 */
export const leftOf = (e, day) => { const k = ware(e.w).keep; return k ? e.d + k - day : Infinity; };
/** 상한 것을 치운다 → 버린 줄들 */
export function spoil(L, day) { const bad = L.filter((e) => leftOf(e, day) <= 0); for (const e of bad) L.splice(L.indexOf(e), 1); return bad; }
/** 끼니(ration)나 땔감(fire)이 모두 얼마나 되나 */
export const worthOf = (L, key) => r3(L.reduce((a, e) => a + e.n * ware(e.w)[key], 0));
/** key만큼 쓴다: 먼저 상할 것부터, 같으면 오래된 것부터 → { got, used } */
export function use(L, key, need) {
  let left = need; const used = [];
  for (const { e } of L.filter((x) => ware(x.w)[key] > 0).map((e) => ({ e, k: leftOf(e, 0) })).sort((a, b) => (a.k === b.k ? a.e.d - b.e.d : a.k - b.k))) { if (left <= E) break; const u = ware(e.w)[key], n = Math.min(e.n, left / u); e.n = r3(e.n - n); left -= n * u; used.push({ w: e.w, n: r3(n) }); }
  sweep(L); return { got: r3(need - Math.max(0, left)), used };
}
const total = (L) => { const m = {}; for (const e of L) m[e.w] = r3((m[e.w] || 0) + e.n); return m; };
export { total as totals };

// ---- 주인공이 지닌 것을 장부 꼴로 ----
/** [{ w, n, q, d, at 있는 자리, v 지금 팔면 몇 실버(찬장·빵·가마 속은 0) }]. 읽기만 한다. 땅에 놓인 통나무와 켜다 만 것, 하던 일의 재료는 뺀다 */
export function mine(s) {
  const out = [], day = s.day, add = (w, n, at, v = 0, q = 1, d = day) => { if (n > 0) out.push({ w, n: r3(n), q, d, at, v: Math.round(v) }); };
  for (const [at, L] of [['bag', s.ores], ['store', s.store]]) for (const o of L) add(`ore:${o.item}`, pure(o), at, pure(o) * ITEMS[o.item].value, o.p);
  for (const [k, n] of Object.entries(PAN)) add(`food:${k}`, s.kitchen.hold[n] || 0, 'pantry');
  add('food:bread', s.rice, 'bag'); for (const e of s.basket) add(`herb:${e.k}`, e.g, 'basket', HERBS[e.k].value * e.g / 100 * (0.35 + 0.65 * e.q) * freshOf(s, e), e.q, e.d);
  for (const e of packed(s)) add(`dish:${e.k}`, 1, 'pack', dishValue(e.k, e.q), e.q / 3, e.d);
  add('fuel:pine', s.wood.fire.pine, 'yard', s.wood.fire.pine * WOOD.value.pine); add('fuel:oak', s.wood.fire.oak, 'yard', s.wood.fire.oak * WOOD.value.oak);
  if (s.sled && s.sled.kind === 'fire') for (const k of ['pine', 'oak']) add(`fuel:${k}`, s.sled.fire[k] || 0, 'sled', (s.sled.fire[k] || 0) * WOOD.value[k]);
  add('fuel:charcoal', s.charcoal, 'sack', s.charcoal * CHARCOAL.sell / CHARCOAL.out);
  for (const [k, n] of Object.entries(s.metal)) add(`metal:${k}`, n, 'smithy');
  for (const [k, n] of Object.entries(s.goods)) { const Q = (s.qual && s.qual[k]) || []; let rest = n; for (let q = 3; q > 0; q--) { const m = Math.min(rest, Q[q] || 0); add(`made:${k}`, m, 'smithy', m * RECIPES[k].sell * QUALITY[q].k, q / 3); rest -= m; } add(`made:${k}`, rest, 'smithy', rest * RECIPES[k].sell, 0); }
  for (const k of ['tae', 'yarn', 'bolt', 'wear']) for (const e of s.cloth[k]) add(`cloth:${k}`, 1, k === 'wear' && e.id === s.cloth.worn ? 'worn' : 'loom', e.mom ? 0 : clothValue(k, e), k === 'bolt' || k === 'wear' ? e.q / 3 : e.q);
  return out;
}

// ---- 주인공 → 다른 주인의 선반 ----
/** 주인공이 내줄 수 있는 물건마다 얼마나 있나 (먹을 것과 땔감) */
export const canGive = (s) => { const m = total(mine(s).filter((e) => e.at !== 'sled')); return Object.fromEntries(Object.entries(m).filter(([w]) => ware(w).ration || ware(w).fire)); };
/** 물건을 건넨다: 주인공 자리에서 빠진 만큼만 선반에 오른다. 모자라면 아무것도 옮기지 않는다 */
export function give(s, who, w, n) {
  const [k, id] = cut(w), W = ware(w); if (k === 'fuel') n = Math.round(n * 10) / 10;      // 장작과 숯은 0.1kg씩
  if (!W || !(n > 0)) return { ok: false, why: 'none' }; if ((k !== 'herb' && k !== 'fuel') && !Number.isInteger(n)) return { ok: false, why: 'whole' };
  if ((canGive(s)[w] || 0) < n - E) return { ok: false, why: 'less' }; const L = shelf(s, who), d = s.day;
  if (w === 'food:bread') { s.rice -= n; put(L, w, n, { d }); }
  else if (k === 'food') { s.kitchen.hold[PAN[id]] -= n; put(L, w, n, { d }); }
  else if (w === 'fuel:charcoal') { s.charcoal = Math.round((s.charcoal - n) * 10) / 10; put(L, w, n, { d }); }
  else if (k === 'fuel') { s.wood.fire[id] = Math.round((s.wood.fire[id] - n) * 10) / 10; put(L, w, n, { d }); }
  else if (k === 'herb') { const old = s.basket.filter((e) => e.k === id).sort((a, b) => a.d - b.d); let left = n; for (const e of old) { const t = Math.min(left, e.g); if (t > 0) put(L, w, t, { q: e.q, d: e.d }); left -= t; } takeHerb(s, id, n); }
  else { const P = packed(s); for (let i = 0; i < n; i++) { const e = P.filter((x) => x.k === id).sort((a, b) => a.d - b.d || a.q - b.q)[0]; P.splice(P.indexOf(e), 1); put(L, w, 1, { q: r3(e.q / 3), d: e.d }); } }
  return { ok: true, w, n };
}
