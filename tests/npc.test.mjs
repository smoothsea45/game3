import test from 'node:test';
import fs from 'node:fs';
import * as L from '../life.mjs';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as N from '../npc.mjs';
import { CLOCK, HOUSE } from '../data.mjs';
import { VILLAGE } from '../world.mjs';
import { genForest } from '../forest.mjs';

test('사람들은 하루 종일 어딘가에 있고, 걸을 때 순간이동하지 않는다', () => {
  const s = S.createState(3); s.story = { ch: 5, garam: true, place: {} };
  for (const id of N.present(s)) {
    let p = null; for (let h = CLOCK.wake; h < CLOCK.late; h += 0.25 / CLOCK.hour) { s.clock = h; const q = N.whereIs(s, id); assert.ok(q && Number.isFinite(q.x) && Number.isFinite(q.z), id); if (p) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < N.JOG * 0.25 + 0.02, `${id} ${h.toFixed(2)}시 ${Math.hypot(q.x - p.x, q.z - p.z).toFixed(2)}칸 튐`); p = q; }
  }
});

test('길과 일자리는 건물·담을 뚫지 않는다', () => {
  const s = S.createState(3); s.story = { ch: 5, garam: true, place: {} };
  const bad = (x, z) => { const B = [...VILLAGE.stations.filter((o) => o.hw), ...VILLAGE.props.filter((o) => o.kind === 'house'), { x: HOUSE.x, z: HOUSE.z, hw: HOUSE.w / 2 + 0.2, hd: HOUSE.d / 2 + 0.2 }];      /* 주인공이 집을 지을 터도 비워 둔다 */ return B.some((o) => Math.abs(x - o.x) < o.hw - 0.05 && Math.abs(z - o.z) < o.hd - 0.05); };
  for (const id of Object.keys(N.DAY)) for (let h = CLOCK.wake; h < CLOCK.late; h += 0.02) { s.clock = h; const q = N.whereIs(s, id); if (q.in || ['trade', 'hammer'].includes(q.act)) continue; if (['nuri', 'dodam'].includes(N.modelOf(id))) continue; assert.ok(!bad(q.x, q.z), `${id} ${h.toFixed(2)}시 (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) ${q.act}`); }
});

test('숲의 나무는 사람들의 일자리와 길을 막지 않는다', () => {
  const s = S.createState(3); s.story = { ch: 5, garam: true, place: {} }; const P = [];
  for (const id of Object.keys(N.DAY)) for (let h = CLOCK.wake; h < CLOCK.late; h += 0.05) { s.clock = h; const q = N.whereIs(s, id); if (!q.in && q.z > 20) P.push([q.x, q.z, id]); }
  assert.ok(P.length > 20);
  for (let seed = 1; seed <= 60; seed++) for (const t of genForest(seed)) for (const [x, z, id] of P) assert.ok(Math.hypot(t.x - x, t.z - z) > t.dia / 2 + 0.25, `${id} ${x.toFixed(1)},${z.toFixed(1)} 나무 ${t.id} 씨앗 ${seed}`);
  const old = S.createState(5); old.trees[0] = { ...old.trees[0], x: 10.3, z: 24.9, st: 'up' }; const again = S.deserialize(S.serialize(old)); assert.ok(!again.trees.some((t) => Math.hypot(t.x - 10.3, t.z - 24.9) < 0.1));
});

test('일하거나 쉬는 두 사람이 한자리에 겹쳐 서지 않는다', () => {
  const s = S.createState(3), bad = new Set(); s.story = { ch: 5, garam: true, place: {} };
  for (let h = CLOCK.wake; h < CLOCK.late; h += 0.02) { s.clock = h; const L = N.present(s).map((id) => [id, N.whereIs(s, id)]).filter(([, q]) => q && !q.in && !q.v); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (Math.hypot(L[i][1].x - L[j][1].x, L[i][1].z - L[j][1].z) < 0.5) bad.add(`${L[i][0]}·${L[j][0]} ${h.toFixed(1)}시`); }
  assert.deepEqual([...bad], []);
});

test('가까운 사람에게 말을 걸 수 있고, 겹치면 밀려난다', () => {
  const s = S.createState(3); s.story = { ch: 1, place: {} }; s.clock = 10; const q = N.whereIs(s, 'haemi'); Object.assign(s.player, { x: q.x - 0.8, z: q.z, face: Math.PI / 2 });
  assert.equal(N.nearFolk(s).id, 'haemi'); s.player.x = q.x - 0.1; N.pushOut(s, [q]); assert.ok(Math.hypot(s.player.x - q.x, s.player.z - q.z) > 0.35);
});

test('배역마다 모형 파일이 다 있고, 주인공의 모형은 이야기가 정한다', () => {
  const dir = new URL('../assets/people/', import.meta.url), has = (f) => fs.existsSync(new URL(f, dir)), life = L.beginLife(S.createState(3)), old = S.createState(3);
  const models = new Set([...Object.keys(N.FOLK).map(N.modelOf), N.heroModel(life), N.heroModel(old), N.heroModel(null)]);
  for (const m of models) for (const f of [`${m}.bin`, ...['c', 'n', 'm', 'f', 'e'].map((k) => `${m}_${k}.webp`)]) assert.ok(has(f), f);
  assert.deepEqual([N.heroModel(life), ...['sister', 'husband', 'husbands_mother'].map(N.modelOf)], ['kin_young', 'kin_weaver', 'kin_carver', 'kin_elder']);
  life.cloth = { ...life.cloth, wear: [{ id: 1, k: 'jeoksam' }], worn: 1 }; assert.equal(N.heroModel(life), 'kin_young', '옷을 입어도 옛 모형으로 돌아가지 않는다'); assert.equal(N.heroModel(old), 'hero');
});
