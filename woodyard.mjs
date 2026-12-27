// 의식주 — 장작터 규칙 (순수, 상태 s.wood): 토막을 부려 톱질대에서 짧게 켜고 → 모탕에 세워 쪼개고 → 숯가마에 쌓거나 썰매에 싣는다
// s.wood = { logs 부려 놓은 토막, cut 톱질대에 얹은 토막 { …, n 켠 수, prog }, bolts 켜 놓은 도막 [{ id, sp, dia, kg, knot }], on 모탕에 세운 도막 { …, n 쪼갠 수, b 벌어진 정도 0~1 }, fire 장작더미 { pine, oak } kg }
// 현실: 숯 굽는 이들은 통나무째 넣지 않는다. 짧게 켜고 쪼개야 빈틈없이 쌓이고 속까지 고루 구워진다. 도막은 결을 따라 갈라지고, 옹이 진 것은 질기다
import { WOOD, KILN, TREES, FOREST } from './data.mjs';
import { hash } from './world.mjs';
import { spend, gainSkill, gainXp, skillOf, hungerK, axeOf, haulCap, runK } from './sim.mjs';

const r4 = (v) => Math.round(v * 1e4) / 1e4, k1 = (v) => Math.round(v * 10) / 10;
export const newWood = () => ({ logs: [], cut: null, bolts: [], on: null, fire: { pine: 0, oak: 0 } });
export const fireKg = (f) => k1((f.pine || 0) + (f.oak || 0));
export const fireValue = (f) => Math.round((f.pine || 0) * WOOD.value.pine + (f.oak || 0) * WOOD.value.oak);
const dist = (s, q) => Math.hypot(q.x - s.player.x, q.z - s.player.z), here = (s) => s.where === 'village' && !s.dig;
/** 장작터에 있나 (톱질대·모탕 곁) */
export const atYard = (s, r = 1.35) => here(s) && Math.min(dist(s, WOOD.buck), dist(s, WOOD.block)) <= r;
export const atKiln = (s) => here(s) && dist(s, KILN) <= 2.0;
/** 썰매가 장작터에 와 있나 */
export const sledHere = (s) => !!(s.sled && Math.min(Math.hypot(s.sled.x - WOOD.block.x, s.sled.z - WOOD.block.z), Math.hypot(s.sled.x - WOOD.buck.x, s.sled.z - WOOD.buck.z), Math.hypot(s.sled.x - KILN.x, s.sled.z - KILN.z)) < 3.4);
export const kilnRoom = (s) => (s.kiln && s.kiln.lit != null ? 0 : k1(KILN.cap - (s.kiln ? s.kiln.kg : 0)));

// ---- 부리고 싣기 ----
export function unload(s) {
  const sl = s.sled, w = s.wood; if (!sl || !['logs', 'fire'].includes(sl.kind)) return { ok: false, why: 'none' }; if (!sledHere(s)) return { ok: false, why: 'far' };
  if (sl.kind === 'fire') { if (fireKg(w.fire) + sl.w > WOOD.capFire) return { ok: false, why: 'full' }; for (const k of ['pine', 'oak']) w.fire[k] = k1(w.fire[k] + (sl.fire[k] || 0)); s.sled = null; return { ok: true, kind: 'fire', kg: sl.w }; }
  if (w.logs.length + sl.logs.length > WOOD.capLogs) return { ok: false, why: 'full' };
  w.logs.push(...sl.logs.map((L) => ({ ...L, id: s.nextId++ }))); s.sled = null; return { ok: true, kind: 'logs', n: sl.logs.length };
}
// 장작을 썰매에: 끌 수 있는 만큼. 썰매가 없으면 가마 앞에 댄다
export function loadFire(s) {
  const w = s.wood, sl = s.sled; if (fireKg(w.fire) < 1) return { ok: false, why: 'none' }; if (sl && sl.kind !== 'fire') return { ok: false, why: 'other' }; if (sl && !sledHere(s)) return { ok: false, why: 'far' };
  let room = k1(haulCap(s) - (sl ? sl.w : 0)); if (room < 1) return { ok: false, why: 'heavy' };
  const f = sl ? sl.fire : { pine: 0, oak: 0 }; let kg = 0; for (const k of ['oak', 'pine']) { const q = k1(Math.min(room, w.fire[k])); w.fire[k] = k1(w.fire[k] - q); f[k] = k1(f[k] + q); room = k1(room - q); kg = k1(kg + q); }
  if (sl) { sl.w = fireKg(f); sl.value = fireValue(f); } else s.sled = { kind: 'fire', fire: f, w: fireKg(f), value: fireValue(f), x: 8.5, z: 24.9, held: false };
  return { ok: true, kg, sled: s.sled };
}

// ---- 톱질대: 토막 하나를 네 번 켜서 다섯 도막으로 ----
/** 지금 켜는(또는 다음에 얹을) 토막 */
export const buckNow = (s) => { const w = s.wood, c = w.cut || w.logs[w.logs.length - 1]; return c ? { L: c, n: c.n || 0, of: WOOD.bolts - 1, prog: c.prog || 0, need: Math.max(2, Math.ceil(c.dia * WOOD.sawK * TREES[c.sp].hard)) } : null; };
export function buckStroke(s, q, run = 0) {
  const w = s.wood, B = buckNow(s); if (!here(s) || !B) return { ok: false, why: 'none' };
  if (!s.tools.saw) return { ok: false, why: 'nosaw' }; if (dist(s, WOOD.buck) > 1.5) return { ok: false, why: 'far' }; if (s.stamina < FOREST.sawCost) return { ok: false, why: 'tired' };
  const c = w.cut || (w.cut = { ...w.logs.pop(), n: 0, prog: 0 }); q = Math.max(0, Math.min(1, q)); spend(s, FOREST.sawCost * 0.8 * q);
  c.prog = r4(c.prog + q * skillOf(s, 'fell').saw * hungerK(s) * runK(run)); const res = { ok: true, need: B.need, prog: c.prog, n: c.n, L: c, skillUp: gainSkill(s, 'fell', 0.05 * q) };
  if (c.prog < B.need) return res;
  const put = () => { const id = s.nextId++; w.bolts.push({ id, sp: c.sp, dia: r4(c.dia), kg: k1(c.kg / WOOD.bolts), knot: (hash(id, 0x3b17) % 1000) / 1000 < WOOD.knot[c.sp] }); };
  c.prog = 0; c.n += 1; res.bolt = 1; put(); if (c.n >= WOOD.bolts - 1) { put(); w.cut = null; res.done = true; res.bolt = 2; }
  res.skillUp += gainSkill(s, 'fell', c.kg / WOOD.bolts * TREES[c.sp].xp * 0.4); return res;
}

// ---- 모탕: 도막을 세워 놓고 결 따라 쪼갠다 ----
export const splitsOf = (b) => (b.dia < WOOD.thin ? 1 : 3);      // 반으로 → 반의반으로 두 번
/** 모탕에 세운(또는 다음에 세울) 도막 */
export const boltNow = (s) => s.wood.on || s.wood.bolts[0] || null;
/** 도끼 한 번에 벌어지는 정도 */
export const biteOf = (s, b, power, run = 0) => WOOD.bite * Math.pow(Math.max(0.05, power), 0.8) * axeOf(s).power * skillOf(s, 'fell').power * hungerK(s) * runK(run) / ((b.n ? b.dia * 0.55 : b.dia) * WOOD.grain[b.sp] * (b.knot && !b.n ? WOOD.knotK : 1));
export function splitSwing(s, power, dry = false, run = 0) {
  const w = s.wood, b0 = boltNow(s); if (!here(s) || !b0) return { ok: false, why: 'none' };
  if (!axeOf(s)) return { ok: false, why: 'noaxe' }; if (dist(s, WOOD.block) > 1.5) return { ok: false, why: 'far' }; if (s.player.cool > 0) return { ok: false, why: 'cool' };
  const cost = WOOD.swing[0] + (WOOD.swing[1] - WOOD.swing[0]) * power; if (s.stamina < cost) return { ok: false, why: 'tired' }; if (dry) return { ok: true, dry, bolt: b0 };
  if (!w.on) w.on = { ...w.bolts.shift(), n: 0, b: 0 }; const b = w.on; spend(s, cost); s.player.cool = FOREST.cool;
  b.b = r4(b.b + biteOf(s, b, power, run)); const res = { ok: true, bolt: b, n: b.n, split: b.b >= 1, knot: b.knot && !b.n, open: Math.min(1, b.b), skillUp: gainSkill(s, 'fell', 0.12 * power) };
  if (!res.split) return res; b.b = 0; b.n += 1; if (b.n < splitsOf(b)) return res;
  w.fire[b.sp] = k1(w.fire[b.sp] + b.kg); w.on = null; res.done = true; res.kg = b.kg; res.levelUp = gainXp(s, 1); s.stats.fire = k1((s.stats.fire || 0) + b.kg); res.skillUp += gainSkill(s, 'fell', b.kg * TREES[b.sp].xp * 0.5); return res;
}

// ---- 가마에 쌓기: 한 아름씩 ----
export function stack(s) {
  const w = s.wood; if (!atKiln(s)) return { ok: false, why: 'far' }; if (s.kiln && s.kiln.lit != null) return { ok: false, why: 'lit' }; const have = fireKg(w.fire); if (have < 0.1) return { ok: false, why: 'none' };
  let arm = k1(Math.min(WOOD.arm, have, kilnRoom(s))); if (arm <= 0) return { ok: false, why: 'full' }; if (s.stamina < WOOD.armCost) return { ok: false, why: 'tired' }; spend(s, WOOD.armCost); const kg = arm;
  for (const k of (w.fire.pine >= w.fire.oak ? ['pine', 'oak'] : ['oak', 'pine'])) { const q = k1(Math.min(arm, w.fire[k])); w.fire[k] = k1(w.fire[k] - q); arm = k1(arm - q); }
  s.kiln = { kg: k1((s.kiln ? s.kiln.kg : 0) + kg), lit: null }; return { ok: true, kg, total: s.kiln.kg, left: fireKg(w.fire) };
}

// ---- 지금 이 자리에서 할 일: 얹은 토막을 다 켜고 → 켠 도막을 쪼개고 → 다음 토막 → 다 쪼갰으면 가마에 쌓기. 가마 앞에서는 바로 쌓는다 ----
export function yardTask(s) {
  if (!here(s) || !s.wood) return null; const w = s.wood, y = Math.min(dist(s, WOOD.buck) - 0.5, dist(s, WOOD.block) - 0.2), k = dist(s, KILN) - 0.9, can = fireKg(w.fire) > 0 && kilnRoom(s) > 0 ? 'stack' : null;
  if (k < y) return k < 1.0 ? can : null; if (y > 1.0) return null;
  return w.cut ? 'buck' : w.on || w.bolts.length ? 'split' : w.logs.length ? 'buck' : can;
}
/** 일하는 자리: 톱 자국 앞(남쪽) · 모탕 앞 · 가마 아궁이 앞(더미에서 한 아름 안는 자리는 arm) */
export const YARD_AT = { buck: { x: WOOD.buck.x + WOOD.buck.cut, z: WOOD.buck.z + 0.48, face: Math.PI }, split: { x: WOOD.block.x, z: WOOD.block.z + 0.85, face: Math.PI }, stack: { x: KILN.x - 0.15, z: KILN.z + 1.3, face: Math.PI }, arm: { x: WOOD.pile.x + 0.42, z: WOOD.pile.z + 0.62, face: Math.PI } };
