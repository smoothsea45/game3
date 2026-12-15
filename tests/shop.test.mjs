import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../shop/sim.mjs';

test('건물은 비용을 내고 빈 칸에만 짓는다', () => {
  const s = G.createState(1);
  assert.equal(G.place(s, 'field', 0, 0).ok, true);
  assert.equal(s.gold, 130);
  assert.equal(G.place(s, 'field', 0, 0).reason, '이미 건물이 있음');
  assert.equal(G.place(s, 'field', 12, 0).reason, '마을 밖');
  s.gold = 0;
  assert.equal(G.place(s, 'field', 1, 0).reason, '재료 부족');
});

test('식당은 목재도 든다', () => {
  const s = G.createState(1);
  s.stock.wood = 3;
  assert.equal(G.place(s, 'diner', 2, 2).reason, '재료 부족');
  s.stock.wood = 4;
  assert.equal(G.place(s, 'diner', 2, 2).ok, true);
  assert.equal(s.stock.wood, 0);
});

test('밭은 주기마다 곡식을 낸다', () => {
  const s = G.createState(1);
  s.spawnIn = 1e9;
  G.place(s, 'field', 0, 0);
  G.tick(s, 6);
  assert.equal(s.stock.grain, 4 + 2);
});

test('가게가 없으면 손님이 돌아가고 평판이 준다', () => {
  const s = G.createState(1);
  G.spawn(s, 'food');
  assert.equal(s.villagers[0].mood, 'sad');
  assert.equal(s.rep, 9);
  assert.equal(s.stats.lost, 1);
});

test('식당 손님은 곡식을 쓰고 값을 낸다', () => {
  const s = G.createState(1);
  s.spawnIn = 1e9;
  G.place(s, 'diner', 6, 9);
  const gold = s.gold;
  G.spawn(s, 'food');
  G.tick(s, 20);
  assert.equal(s.stats.served, 1);
  assert.equal(s.stock.grain, 3);
  assert.equal(s.gold, gold + 6);
  assert.ok(s.rep > 10);
});

test('재료가 없으면 손님이 돌아간다', () => {
  const s = G.createState(1);
  s.spawnIn = 1e9;
  G.place(s, 'tailor', 6, 9);
  s.stock.cotton = 1;
  G.spawn(s, 'cloth');
  G.tick(s, 20);
  assert.equal(s.stats.served, 0);
  assert.equal(s.stats.lost, 1);
});

test('여관은 방 수만큼만 받는다', () => {
  const s = G.createState(1);
  s.spawnIn = 1e9;
  s.gold = 1000;
  G.place(s, 'inn', 6, 9);
  for (let i = 0; i < 3; i++) G.spawn(s, 'rest');
  G.tick(s, 10);
  assert.equal(s.buildings[0].using, 2);
  assert.equal(s.stats.lost, 1);
});

test('단계를 올리면 값·생산량이 오른다', () => {
  const s = G.createState(1);
  s.gold = 1000;
  s.stock.wood = 100;
  const b = G.place(s, 'diner', 1, 1).building;
  assert.equal(G.stats(b).price, 6);
  assert.equal(G.upgrade(s, b.id).ok, true);
  assert.equal(G.stats(b).price, 9);
  assert.equal(G.stats(b).slots, 3);
  G.upgrade(s, b.id);
  assert.equal(G.upgrade(s, b.id).reason, '최고 단계');
});

test('하루가 지나면 유지비를 낸다', () => {
  const s = G.createState(1);
  s.spawnIn = 1e9;
  G.place(s, 'field', 0, 0);
  const gold = s.gold;
  G.tick(s, G.DAY);
  assert.equal(s.day, 2);
  assert.equal(s.gold, gold - 1);
});

test('헐면 금화 절반을 돌려받고 손님은 떠난다', () => {
  const s = G.createState(1);
  s.spawnIn = 1e9;
  const b = G.place(s, 'diner', 6, 9).building;
  G.spawn(s, 'food');
  const gold = s.gold;
  assert.equal(G.demolish(s, b.id).refund, 30);
  assert.equal(s.gold, gold + 30);
  assert.equal(s.villagers[0].state, 'leave');
});

test('목표를 이루면 보상을 받고 다음 목표로 간다', () => {
  const s = G.createState(1);
  s.spawnIn = 1e9;
  G.place(s, 'field', 0, 0);
  G.place(s, 'diner', 1, 0);
  const gold = s.gold;
  G.tick(s, 0.1);
  assert.equal(s.goal, 1);
  assert.equal(s.gold, gold + 40);
});

test('같은 씨앗이면 결과가 같고 저장·불러오기가 된다', () => {
  const run = () => {
    const s = G.createState(7);
    G.place(s, 'field', 0, 0);
    G.place(s, 'diner', 5, 8);
    G.tick(s, 300);
    return s;
  };
  const a = run(), b = run();
  assert.equal(G.serialize(a), G.serialize(b));
  const c = G.deserialize(G.serialize(a));
  G.tick(c, 50); G.tick(a, 50);
  assert.equal(G.serialize(a), G.serialize(c));
});

test('조사는 받침에 맞춘다', () => {
  assert.equal(G.j('식당', '이', '가'), '식당이');
  assert.equal(G.j('옷가게', '이', '가'), '옷가게가');
  assert.equal(G.j('밭', '을', '를'), '밭을');
});
