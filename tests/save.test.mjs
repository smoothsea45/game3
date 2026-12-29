import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { beginStory, adopt } from '../story.mjs';
import { createVault, newRun, seal, KEYS, OLD_KEY, FORMAT } from '../save.mjs';

const box = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const open = (b) => createVault(b, { read: (t) => adopt(S.deserialize(t)), write: S.serialize, top: S.SAVE_V });
const game = (day = 1) => { const s = beginStory(S.createState(7)); s.run = newRun(1e12, 0.5); s.day = day; return s; };

test('저장이 없으면 없다고 하고, 적은 것은 그대로 돌아온다', () => {
  const b = box(); assert.equal(open(b).load().status, 'none');
  const v = open(b), s = game(3); s.money = 77; assert.ok(v.save(s)); const r = open(b).load();
  assert.equal(r.status, 'ok'); assert.equal(r.day, 3); assert.deepEqual(r.state, JSON.parse(S.serialize(s)));
});
test('마지막 저장의 끝이 잘리면 바로 앞 기록으로 되돌리고, 망가진 글은 따로 남긴다', () => {
  const b = box(), v = open(b), s = game(41); s.money = 10; v.save(s); s.money = 20; v.save(s); s.money = 30; v.save(s);
  const cut = b.m.get(KEYS.a).slice(0, -40); b.m.set(KEYS.a, cut); const w = open(b), r = w.load();
  assert.equal(r.status, 'recovered'); assert.equal(r.state.money, 20); assert.equal(JSON.parse(b.m.get(KEYS.broken)).a, cut);
  // 되돌린 뒤의 저장은 온전한 자리를 덮지 않는다
  const kept = b.m.get(KEYS.b); r.state.money = 21; assert.ok(w.save(r.state)); assert.equal(b.m.get(KEYS.b), kept); assert.equal(open(b).load().state.money, 21);
});
test('두 자리가 다 망가지면 그날 첫 기록으로 되돌린다', () => {
  const b = box(), v = open(b), s = game(5); v.save(s); s.day = 6; s.money = 60; v.save(s); s.money = 61; v.save(s); s.money = 62; v.save(s);
  b.m.set(KEYS.a, '{'); b.m.set(KEYS.b, b.m.get(KEYS.b).replace('"day":6', '"day":9')); const r = open(b).load();
  assert.equal(r.status, 'recovered'); assert.equal(r.day, 6); assert.equal(r.state.money, 60);
});
test('하나도 못 읽으면 망가졌다고 하고, 새 회차를 시작해도 그 글은 남는다', () => {
  const b = box(), v = open(b); v.save(game()); for (const k of ['a', 'dawn']) b.m.set(KEYS[k], 'x'); const w = open(b); assert.equal(w.load().status, 'broken');
  w.clear(); w.save(game()); assert.equal(JSON.parse(b.m.get(KEYS.broken)).a, 'x'); assert.equal(open(b).load().status, 'ok');
});
test('더 새 판에서 적은 저장은 망가진 것으로 치지 않는다', () => {
  const b = box(), s = game(); s.v = S.SAVE_V + 1; b.m.set(KEYS.a, seal(s.run, 1, 1, S.serialize(s))); assert.equal(open(b).load().status, 'newer');
  b.m.set(KEYS.a, JSON.stringify({ f: FORMAT + 1 })); assert.equal(open(b).load().status, 'newer');
});
test('자리가 없어 못 적으면 알리고, 앞 기록은 남는다', () => {
  const b = box(), v = open(b), s = game(2); s.money = 5; v.save(s); const set = b.setItem; b.setItem = () => { throw new Error('quota'); }; s.money = 6; assert.equal(v.save(s), false);
  b.setItem = set; assert.equal(open(b).load().state.money, 5); assert.ok(v.save(s)); assert.equal(open(b).load().state.money, 6);
});
test('새 회차에는 앞 회차가 섞이지 않고, 옛 게임의 저장은 지운다', () => {
  const b = box(), v = open(b); b.m.set(OLD_KEY, 'old'); v.dropOld(); assert.ok(!b.m.has(OLD_KEY));
  for (let i = 0; i < 3; i++) v.save(game(40)); v.clear(); const s = game(1); s.run = newRun(1e12, 0.7); v.save(s);
  b.m.set(KEYS.a, 'x'); const r = open(b).load(); assert.equal(r.state.run, s.run); assert.equal(r.day, 1);
});
test('회차 이름표는 겹치지 않는다', () => { const L = new Set(Array.from({ length: 200 }, () => newRun())); assert.equal(L.size, 200); });
