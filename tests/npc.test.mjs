import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as N from '../npc.mjs';
import { CLOCK, HOUSE } from '../data.mjs';
import { VILLAGE } from '../world.mjs';

test('사람들은 하루 종일 어딘가에 있고, 걸을 때 순간이동하지 않는다', () => {
  const s = S.createState(3); s.story = { ch: 5, garam: true, place: {} };
  for (const id of N.present(s)) {
    let p = null; for (let h = CLOCK.wake; h < CLOCK.late; h += 0.25 / CLOCK.hour) { s.clock = h; const q = N.whereIs(s, id); assert.ok(q && Number.isFinite(q.x) && Number.isFinite(q.z), id); if (p) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < N.JOG * 0.25 + 0.02, `${id} ${h.toFixed(2)}시 ${Math.hypot(q.x - p.x, q.z - p.z).toFixed(2)}칸 튐`); p = q; }
  }
});

test('길과 일자리는 건물·담을 뚫지 않는다', () => {
  const s = S.createState(3); s.story = { ch: 5, garam: true, place: {} };
  const bad = (x, z) => { const B = [...VILLAGE.stations.filter((o) => o.hw), ...VILLAGE.props.filter((o) => o.kind === 'house'), { x: HOUSE.x, z: HOUSE.z, hw: HOUSE.w / 2 + 0.2, hd: HOUSE.d / 2 + 0.2 }];      /* 주인공이 집을 지을 터도 비워 둔다 */ return B.some((o) => Math.abs(x - o.x) < o.hw - 0.05 && Math.abs(z - o.z) < o.hd - 0.05); };
  for (const id of Object.keys(N.DAY)) for (let h = CLOCK.wake; h < CLOCK.late; h += 0.02) { s.clock = h; const q = N.whereIs(s, id); if (q.in || ['trade', 'hammer'].includes(q.act)) continue; if (id === 'nuri' || id === 'dodam') continue; assert.ok(!bad(q.x, q.z), `${id} ${h.toFixed(2)}시 (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) ${q.act}`); }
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
