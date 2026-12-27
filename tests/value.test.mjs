// 들인 품과 값: 얻기는 힘들되 그만큼 값지게, 그러나 돈이 넘쳐 할 일이 없어지지는 않게
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as D from '../data.mjs';
import { genFloor, rng } from '../world.mjs';

/** 한 막장을 박자에 맞춰 끝까지 캔다 → 곡괭이질·기력·값 */
function dig(type, floor, level, pick, seed) {
  const s = S.createState(seed); S.enterMine(s); Object.assign(s, { level, pick, bag: 4, full: 100, ores: [], deepest: Math.max(1, floor) });
  let n = null; for (let q = 0; q < 60 && !n; q++) { const F = genFloor(seed * 100 + q, floor); n = F.nodes.find((k) => k.type === type); if (n) { F.nodes.forEach((k, i) => (k.id = i + 1)); Object.assign(s, { map: F.map, nodes: F.nodes, floor }); } }
  n.face = S.previewFace(n); s.player.x = n.x; s.player.z = n.z; if (S.beginDig(s, n.id).type !== 'start') s.dig = { id: n.id };
  const f = n.face, lb = D.levelBonus(level), pw = lb.sweet[0] + 0.06, r = rng(seed * 7 + 3); let blows = 0, val = 0, sta = 0;
  for (let g = 0; s.dig && g < 900; g++) { const L = f.lumps.filter((l) => !l.t).sort((a, b) => a.z - b.z)[0]; if (!L) break; const sc = 0.05 + lb.scatter * 0.04; s.player.cool = 0; s.full = 100; s.stamina = 900; const q = S.digStrike(s, L.x + (r() - 0.5) * sc, L.y + (r() - 0.5) * sc, pw, Math.min(4, blows)); assert.equal(q.type, 'hit'); blows++; sta += q.levelUp ? 2.8 : 900 - s.stamina; for (const b of q.lumps || []) val += b.w * b.p * D.ITEMS[D.ORES[type].item].value; }
  return { blows, val, sta };
}
const mean = (...a) => { const R = [1, 2, 3, 4].map((i) => dig(...a, i)), m = (k) => R.reduce((t, r) => t + r[k], 0) / R.length; return { blows: m('blows'), val: m('val'), per: m('val') / m('sta') }; };

test('귀한 광석일수록 한 막장이 값지고, 처음 만나는 층에서는 어느 것이나 품이 든다', () => {
  const cu = mean('copper', 1, 1, 1), fe = mean('iron', 3, 3, 2), au = mean('gold', 8, 8, 3);
  assert.ok(cu.val < fe.val && fe.val < au.val, `${cu.val} ${fe.val} ${au.val}`);
  for (const q of [cu, fe, au]) assert.ok(q.blows > 35 && q.blows < 75, `곡괭이질 ${q.blows}`);
  // 구리 한 막장이면 하루 살림(방세·기름)과 두 끼를 하고도 남는다
  assert.ok(cu.val > D.LIVING.rent + D.LIVING.oil + 2 * D.FOOD.home.price, `구리 한 막장 ${cu.val}`);
});
test('숙련과 곡괭이가 늘면 벌이도 늘지만 넘치지는 않는다 (같은 기력에 여덟 배 아래)', () => {
  const a = mean('copper', 1, 1, 1), b = mean('iron', 6, 6, 3), c = mean('gold', 12, 12, 4), e = mean('gold', 16, 15, 5);
  assert.ok(a.per < b.per && b.per < c.per && c.per < e.per * 1.05); assert.ok(e.per / a.per < 8, `${(e.per / a.per).toFixed(1)}배`);
  assert.ok(e.blows > 20, `가장 좋은 곡괭이로도 금 한 막장에 ${e.blows}번`);
});
test('손이 갈수록 값이 붙는다: 통나무 < 장작 < 숯, 원석 < 벼린 물건', () => {
  for (const k of ['pine', 'oak']) assert.ok(D.WOOD.value[k] > D.TREES[k].value * 1.25, k);
  const sell = D.CHARCOAL.sell / D.CHARCOAL.out, buy = D.CHARCOAL.price / D.CHARCOAL.pack; assert.ok(sell * D.KILN.yield > D.WOOD.value.pine, '숯이 소나무 장작보다 낫다'); assert.ok(buy > sell);
  for (const [k, r] of Object.entries(D.RECIPES)) { if (!r.sell) continue; const [m, kg] = Object.entries(r.metal)[0], M = D.METALS[m], raw = kg / M.frac * D.ITEMS[M.ore].value, char = kg / M.frac / 0.6 * M.char * buy; assert.ok(r.sell > raw + char + D.SMITHY.fee * 0.4, `${k}: ${r.sell} / ${Math.round(raw + char)}`); }
  assert.ok(D.IRONBAR.price / D.IRONBAR.kg > D.ITEMS.iron.value / D.METALS.iron.frac, '쇠막대는 캐서 녹이는 것보다 비싸다');
});
test('남는 숯은 판다', () => {
  const s = S.createState(3); s.charcoal = D.CHARCOAL.out + 3; const m = s.money, r = S.sellCharcoal(s); assert.ok(r.ok); assert.equal(s.money, m + D.CHARCOAL.sell); assert.equal(s.charcoal, 3); assert.equal(S.sellCharcoal(s).ok, false); assert.equal(s.charcoal, 3);
});
