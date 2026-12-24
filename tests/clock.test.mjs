import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { CLOCK } from '../data.mjs';
import { openDir, isWall } from '../world.mjs';

test('시계: 흐르다가 깊은 밤에 멈추고, 자면 다음 날 아침', () => {
  const s = S.createState(3);
  assert.equal(s.clock, CLOCK.start);
  S.passTime(s, CLOCK.hour * 2);
  assert.ok(Math.abs(s.clock - CLOCK.start - 2) < 1e-9);
  S.passTime(s, CLOCK.hour * 99);
  assert.equal(s.clock, CLOCK.late);
  assert.equal(S.clockText(s), '1:30');
  assert.equal(S.isOpen(s, 'shop'), false);
  assert.equal(S.isOpen(s, 'home'), true);
  S.rest(s);
  assert.equal(s.clock, CLOCK.wake);
  assert.equal(s.day, 2);
  assert.equal(S.isOpen(s, 'shop'), true);
});

test('날씨: 첫날은 맑고, 같은 날은 늘 같고, 비 오는 날도 있다', () => {
  assert.equal(S.weatherOf(7, 1, 12).rain, 0);
  assert.deepEqual(S.weatherOf(7, 5, 12), S.weatherOf(7, 5, 12));
  let rain = 0, clear = 0;
  for (let d = 2; d < 200; d++) { let wet = false; for (let h = 6; h < 25; h++) { const w = S.weatherOf(9, d, h); assert.ok(w.cover >= 0 && w.cover <= 1 && w.rain >= 0 && w.rain <= 1 && w.mist >= 0 && w.mist <= 1); if (w.rain > 0.5) wet = true; } wet ? rain++ : clear++; }
  assert.ok(rain > 12 && rain < 60, `비 ${rain}일`);
  assert.ok(clear > rain);
});

test('옛 저장(16판)은 시계가 붙는다', () => {
  const s = S.createState(4), o = JSON.parse(S.serialize(s)); o.v = 16; delete o.clock;
  assert.equal(S.deserialize(JSON.stringify(o)).clock, CLOCK.start);
});

test('굴에 내려서면 트인 쪽을 본다', () => {
  const s = S.createState(5); S.enterMine(s, 1);
  const p = s.player, d = [Math.sin(p.face), Math.cos(p.face)];
  assert.equal(isWall(s.map, Math.floor(p.x + d[0] * 1.5), Math.floor(p.z + d[1] * 1.5)), false);
  assert.ok(openDir(s.map, p.x, p.z));
});
