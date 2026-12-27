import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as W from '../woodyard.mjs';
import * as FO from '../forest.mjs';
import { WOOD, KILN } from '../data.mjs';
import { VILLAGE } from '../world.mjs';

const fresh = () => { const s = S.createState(4); s.tools.axe = 1; s.tools.saw = true; s.money = 5000; return s; };
const at = (s, k) => { const p = W.YARD_AT[k]; s.player.x = p.x; s.player.z = p.z; s.player.cool = 0; s.stamina = 900; s.full = 100; };
const log = (s, kg = 110, sp = 'pine', dia = 0.27) => ({ id: s.nextId++, sp, len: 2.4, dia, kg, split: false, x: 0, z: 0, rot: 0 });
const bring = (s, logs) => { s.sled = { kind: 'logs', logs, w: logs.reduce((a, L) => a + L.kg, 0), value: 1, x: WOOD.block.x + 1.4, z: WOOD.block.z + 0.8, held: false }; };
// 얹어 다 켜고 다 쪼갠다. 몇 번 했는지 센다
function work(s) { const n = { saw: 0, axe: 0 }; at(s, 'split'); for (let g = 0; g < 900; g++) { const k = W.yardTask(s); if (k === 'buck') { at(s, 'buck'); const r = W.buckStroke(s, 1); assert.ok(r.ok, r.why); n.saw++; } else if (k === 'split') { at(s, 'split'); const r = W.splitSwing(s, 0.95); assert.ok(r.ok, r.why); n.axe++; } else break; } return n; }

test('장작터: 토막을 부려 다섯 도막으로 켜고, 모탕에서 쪼개면 나무 무게가 그대로 장작이 된다', () => {
  const s = fresh(), L = [log(s), log(s, 90, 'pine', 0.24)];
  assert.equal(W.unload(s).why, 'none');
  bring(s, L); s.sled.x = 30;
  assert.equal(W.unload(s).why, 'far');
  bring(s, L);
  assert.ok(W.unload(s).ok);
  assert.equal(new Set(s.wood.logs.map((L) => L.id)).size, s.wood.logs.length, '부린 토막마다 제 번호 (안 그러면 화면이 한 토막으로 본다)'); assert.ok(s.wood.logs.every((L) => L.id > 0));
  assert.equal(s.sled, null); assert.equal(s.wood.logs.length, 2);
  at(s, 'buck');
  assert.equal(W.yardTask(s), 'buck');
  // 한 번 켤 때마다 도막 하나, 마지막에는 둘
  const got = []; for (let g = 0; g < 200 && got.reduce((a, b) => a + b, 0) < 5; g++) { s.stamina = 900; const r = W.buckStroke(s, 1); if (r.bolt) got.push(r.bolt); }
  assert.deepEqual(got, [1, 1, 1, 2]);
  assert.equal(W.yardTask(s), 'split', '켠 도막부터 쪼갠다');
  const n = work(s);
  assert.ok(Math.abs(W.fireKg(s.wood.fire) - 200) < 1, `${W.fireKg(s.wood.fire)}kg`);
  assert.equal(s.wood.logs.length + s.wood.bolts.length, 0); assert.equal(s.wood.cut, null); assert.equal(s.wood.on, null);
  assert.ok(n.axe >= 30 && n.axe <= 60, `도막 열을 쪼개는 도끼질 ${n.axe}번`);
});

test('쪼개기: 반으로 가르고 반의반으로 두 번. 옹이 진 도막은 질기고, 가는 도막은 반으로만', () => {
  const s = fresh(), hits = (b) => { s.wood.bolts = [{ id: 1, sp: 'pine', dia: 0.27, kg: 25, knot: false, ...b }]; let n = 0, parts = 0; for (let g = 0; g < 60 && (s.wood.on || s.wood.bolts.length); g++) { at(s, 'split'); const r = W.splitSwing(s, 0.95); n++; if (r.split) parts++; } return [n, parts]; };
  const [n, p] = hits({}), [k] = hits({ knot: true }), [thin, tp] = hits({ dia: 0.11 });
  assert.equal(p, 3); assert.equal(tp, 1);
  assert.ok(n >= 4 && n <= 7, `${n}번`); assert.ok(k > n); assert.ok(thin < n);
  // 좋은 도끼와 숙련이면 한 번에 쩍쩍
  s.tools.axe = 3; s.skills.fell.lv = 9; assert.equal(hits({})[0], 3);
});

test('숯가마에 한 아름씩 쌓고, 통나무째로는 넣을 길이 없다', () => {
  const s = fresh(); bring(s, [log(s, 120)]); W.unload(s);
  at(s, 'stack');
  assert.equal(W.yardTask(s), null, '쪼갠 장작이 없으면 쌓을 것도 없다');
  assert.equal(W.stack(s).why, 'none');
  work(s); at(s, 'stack');
  assert.equal(W.yardTask(s), 'stack');
  let n = 0; for (let g = 0; g < 30 && W.yardTask(s) === 'stack'; g++) { at(s, 'stack'); assert.ok(W.stack(s).ok); n++; }
  assert.equal(n, 4, '120kg = 네 아름'); assert.ok(Math.abs(s.kiln.kg - 120) < 1);
  assert.ok(S.lightKiln(s).ok); s.wood.fire.pine = 50;
  assert.equal(W.stack(s).why, 'lit'); assert.equal(W.yardTask(s), null);
  S.rest(s); assert.ok(Math.abs(S.takeCharcoal(s).kg - 24) < 0.3);
});

test('장작은 썰매에 실어 목재 마당에 판다. 통나무째 파는 것보다 값이 낫다', () => {
  const s = fresh(), L = log(s, 200, 'oak', 0.33); bring(s, [L]); W.unload(s); work(s); at(s, 'split');
  assert.ok(W.loadFire(s).ok); assert.equal(s.sled.kind, 'fire'); assert.ok(Math.abs(s.sled.w - 200) < 1);
  assert.ok(s.sled.value > FO.logValue(L));
  const st = s.stations.find((q) => q.type === 'mason'), m = s.money, v = s.sled.value; Object.assign(s.sled, { x: st.x + 1, z: st.z }); assert.ok(S.sellStone(s).ok); assert.equal(s.money, m + v);
  // 끌 수 있는 만큼만 싣고, 되부릴 수도 있다
  s.wood.fire = { pine: 700, oak: 0 }; assert.ok(W.loadFire(s).ok); assert.equal(s.sled.w, S.haulCap(s)); assert.ok(W.unload(s).ok); assert.ok(Math.abs(W.fireKg(s.wood.fire) - 700) < 0.5);
});

test('장작터 자리는 나무·약초가 비켜 있고 걸어 들어갈 수 있다', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = S.createState(seed);
    for (const t of s.trees) assert.ok(!FO.nearYard(t.x, t.z)); for (const h of s.herbs) assert.ok(!FO.nearYard(h.x, h.z));
    assert.ok(s.trees.length >= 20, `나무 ${s.trees.length}그루`);
    for (const k of ['buck', 'split', 'stack']) assert.ok(!S.blocked(s, W.YARD_AT[k].x, W.YARD_AT[k].z), `${seed} ${k}`);
  }
  assert.ok(VILLAGE.stations.some((q) => q.type === 'buck') && VILLAGE.stations.some((q) => q.type === 'block'));
});

test('옛 저장(19판): 장작터 자리의 나무는 치우고 약초는 옮긴다. 누운 나무는 가지를 친 것으로, 가마의 통나무는 장작으로', () => {
  const s = S.createState(6), P = WOOD.block; s.v = 19; delete s.wood;
  s.trees.push({ ...FO.makeTree(900, P.x + 0.4, P.z + 0.5, 3) }); const d = FO.makeTree(901, 15, 30, 4); Object.assign(d, { st: 'down', next: 1, prog: 0, dir: 1 }); s.trees.push(d);
  s.herbs[0].x = P.x + 0.3; s.herbs[0].z = P.z - 0.2; s.kiln = { kg: 240, lit: 1 }; s.logs.push({ ...log(s), x: P.x, z: P.z });
  const o = S.deserialize(JSON.stringify(s));
  assert.equal(o.v, S.SAVE_V); assert.ok(!o.trees.some((t) => t.id === 900)); assert.equal(FO.limbsLeft(o.trees.find((t) => t.id === 901)), 0);
  assert.ok(!FO.nearYard(o.herbs[0].x, o.herbs[0].z)); assert.equal(o.herbs.length, s.herbs.length); assert.ok(!o.logs.some((L) => FO.nearYard(L.x, L.z)));
  assert.equal(o.kiln.kg, 240); assert.deepEqual(o.wood, W.newWood());
});

