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
