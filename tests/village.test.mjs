import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { VILLAGE } from '../world.mjs';

test('마을 집·우물·밭 안으로는 못 들어간다', () => {
  const s = S.createState(3); s.cloth.have = s.cloth.vat = 1;      // 베틀과 염색통은 얻어야 놓인다
  for (const o of VILLAGE.props) {
    assert.ok(S.blocked(s, o.x, o.z), o.kind);
    if (o.hw) assert.ok(S.blocked(s, o.x + o.hw - 0.05, o.z + o.hd - 0.05), `${o.kind} 모서리`);
  }
});

test('시작 자리에서 모든 곳에 걸어서 닿는다', () => {
  const s = S.createState(3), q = 0.25, seen = new Set(), open = [[VILLAGE.spawn.x, VILLAGE.spawn.z]], got = new Set(); s.cloth.have = s.cloth.vat = 1;
  const key = (x, z) => `${Math.round(x / q)}:${Math.round(z / q)}`;
  seen.add(key(...open[0]));
  let gateE = false, gateS = false;
  while (open.length) {
    const [x, z] = open.pop();
    Object.assign(s.player, { x, z });
    const n = S.nearStation(s); if (n) got.add(n.type + (n.id ?? ''));
    if (x > 26 && z > 10 && z < 13) gateE = true;
    if (z > 21) gateS = true;
    for (const [a, b] of [[q, 0], [-q, 0], [0, q], [0, -q]]) { const k = key(x + a, z + b); if (!seen.has(k) && !S.blocked(s, x + a, z + b)) { seen.add(k); open.push([x + a, z + b]); } }
  }
  assert.ok(gateE && gateS);
  for (const st of s.stations) assert.ok(got.has(st.type + (st.id ?? '')), `${st.type} ${st.name}`);
});

test('집 자리에 서 있던 옛 저장은 마을 한가운데로 옮긴다', () => {
  const s = S.createState(3), h = VILLAGE.props[0];
  Object.assign(s.player, { x: h.x, z: h.z });
  const t = S.deserialize(S.serialize(s));
  assert.equal(S.blocked(t, t.player.x, t.player.z), false);
});

test('채석장 남쪽 들판은 숲까지 트여 있다: 보이지 않는 벽이 없다', () => {
  const s = S.createState(3), bush = VILLAGE.props.filter((o) => o.kind === 'bush' || o.kind === 'crag');
  // 풀밭 어디든, 눈에 보이는 덤불·바위 곁이 아니면 설 수 있다
  for (let x = 24.6; x < 42.4; x += 0.4) for (let z = 19.4; z < 34.4; z += 0.4) if (!VILLAGE.props.some((o) => (o.r ? Math.hypot(o.x - x, o.z - z) < o.r + 0.4 : Math.abs(o.x - x) < o.hw + 0.4 && Math.abs(o.z - z) < o.hd + 0.4))) assert.ok(!S.blocked(s, x, z), `(${x.toFixed(1)}, ${z.toFixed(1)})`);
  assert.ok(bush.length >= 6);
  // 채석장에서 숲까지 곧장 걸어간다 (막히면 옆으로 비켜 간다)
  Object.assign(s.player, { x: 32.06, z: 18.77 }); let t = 0, side = 0; while (t < 30 && s.player.x > 20) { const { x, z } = s.player, dx = 16 - x, dz = 27 - z; if (side > 0) S.move(s, -dz, dx, 0.05); else S.move(s, dx, dz, 0.05); side = Math.hypot(s.player.x - x, s.player.z - z) < 0.02 ? 0.5 : side - 0.05; t += 0.05; }
  assert.ok(s.player.x <= 20, `${t.toFixed(1)}초, (${s.player.x.toFixed(1)}, ${s.player.z.toFixed(1)})`);
});
