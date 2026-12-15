import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { genFloor, isWall, oreTable } from '../world.mjs';
import { ORES, PICKS, MONSTERS, STAMINA_MAX, SWING_COST, SWING_TIME, xpNeed } from '../data.mjs';

// 광부를 덩이 바로 앞에 세운다
function standBy(s, n) {
  s.player.x = n.x;
  s.player.z = n.z + 1;
  s.player.face = Math.PI;
}

function mineUntilBreak(s, n) {
  for (let i = 0; i < 50; i++) {
    const r = S.swing(s, n.id);
    S.tick(s, SWING_TIME);
    if (r.type !== 'hit') return r;
  }
  throw new Error('안 깨짐');
}

test('층은 같은 씨앗이면 같고, 입구에서 모든 빈칸과 구멍까지 이어진다', () => {
  for (let floor = 1; floor <= 20; floor += 3) {
    const a = genFloor(42, floor), b = genFloor(42, floor);
    assert.deepEqual(a, b);
    const { map, nodes, stations } = a;
    const solid = new Set(nodes.map((n) => `${Math.floor(n.x)},${Math.floor(n.z)}`));
    const start = [Math.floor(stations[0].x), Math.floor(stations[0].z)];
    const seen = new Set([start.join()]);
    const q = [start];
    while (q.length) {
      const [x, z] = q.pop();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${z + dz}`;
        if (seen.has(k) || isWall(map, x + dx, z + dz) || solid.has(k)) continue;
        seen.add(k); q.push([x + dx, z + dz]);
      }
    }
    const down = stations[1];
    assert.ok(seen.has(`${Math.floor(down.x)},${Math.floor(down.z)}`), `${floor}층 구멍에 닿음`);
    const free = [...map.cells].filter((c) => c === '.').length - nodes.length;
    assert.equal(seen.size, free, `${floor}층 빈칸이 모두 이어짐`);
    assert.ok(nodes.length >= 10);
    for (const n of nodes) assert.ok(floor >= ORES[n.type].floor);
  }
});

test('깊을수록 귀한 광석이 섞인다', () => {
  const kinds = (f) => oreTable(f).map(([t]) => t);
  assert.deepEqual(kinds(1), ['stone', 'copper']);
  assert.ok(kinds(10).includes('gold'));
  assert.ok(kinds(18).includes('moonstone'));
});

test('마을에서 시작하고 벽을 뚫고 지나가지 못한다', () => {
  const s = S.createState(1);
  assert.equal(s.where, 'village');
  for (let i = 0; i < 200; i++) S.move(s, -1, 0, 0.05);
  assert.ok(s.player.x > 1 + 0.29 - 1e-9);
  assert.ok(s.player.x < 1.6);
});

test('광석을 캐면 기력이 줄고 가방에 들어온다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes.find((x) => x.type === 'copper') || s.nodes[0];
  standBy(s, n);
  const r = mineUntilBreak(s, n);
  assert.equal(r.type, 'break');
  assert.ok(S.bagCount(s) >= 1);
  assert.equal(s.stamina, STAMINA_MAX - s.stats.swings * SWING_COST);
  assert.ok(s.xp > 0);
  assert.ok(!s.nodes.includes(n));
});

test('곡괭이 등급이 낮으면 못 캔다', () => {
  const s = S.createState(1);
  S.enterFloor(s, 10);
  const n = s.nodes.find((x) => ORES[x.type].tier > 1);
  assert.ok(n);
  standBy(s, n);
  assert.equal(S.swing(s, n.id).type, 'weak');
  assert.equal(s.stamina, STAMINA_MAX);
});

test('기력이 없거나 가방이 차면 못 캔다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes.find((x) => x.type === 'stone' || x.type === 'copper');
  standBy(s, n);
  s.stamina = 1;
  assert.equal(S.swing(s, n.id).type, 'tired');
  S.tick(s, 1);
  s.stamina = 50;
  s.inv.stone = 20;
  assert.equal(S.swing(s, n.id).type, 'full');
});

test('휘두르기 사이에는 쉬는 틈이 있다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  assert.notEqual(S.swing(s, n.id).type, 'cool');
  assert.equal(S.swing(s, n.id).type, 'cool');
});

test('팔고 곡괭이·가방을 올린다', () => {
  const s = S.createState(1);
  s.inv = { copper: 20, stone: 5 };
  assert.equal(S.sellAll(s).gain, 105);
  assert.equal(S.bagCount(s), 0);
  s.inv.copper = 8;
  assert.equal(S.upgradePick(s).ok, true);
  assert.equal(S.pickOf(s), PICKS[1]);
  assert.equal(s.inv.copper, undefined);
  assert.equal(s.money, 45);
  assert.equal(S.upgradeBag(s).ok, false);
});

test('승강기는 5층마다, 쉬면 기력이 찬다', () => {
  const s = S.createState(1);
  assert.equal(S.enterMine(s, 5).ok, false);
  S.enterMine(s, 1);
  for (let i = 0; i < 5; i++) S.descend(s);
  assert.equal(s.floor, 6);
  S.goVillage(s);
  assert.deepEqual(S.checkpoints(s), [1, 5]);
  s.stamina = 3;
  S.rest(s);
  assert.equal(s.stamina, STAMINA_MAX);
});

test('저장·불러오기 뒤에도 같은 결과', () => {
  const s = S.createState(9);
  S.enterMine(s, 1);
  const c = S.deserialize(S.serialize(s));
  for (const t of [s, c]) {
    const n = t.nodes[0];
    standBy(t, n);
    mineUntilBreak(t, n);
  }
  assert.equal(S.serialize(s), S.serialize(c));
});

test('2층부터 몬스터가 나오고, 닿으면 체력이 준다', () => {
  const s = S.createState(3);
  S.enterFloor(s, 1);
  assert.equal(s.monsters.length, 0);
  S.enterFloor(s, 4);
  assert.ok(s.monsters.length >= 2);
  const m = s.monsters[0];
  s.player.x = m.x; s.player.z = m.z + 0.5;
  const hp = s.hp;
  const ev = S.tick(s, 0.05);
  assert.equal(ev[0].type, 'hurt');
  assert.equal(s.hp, hp - MONSTERS[m.type].dmg);
  assert.equal(S.tick(s, 0.05).length, 0, '맞은 뒤 잠깐은 무적');
});

test('몬스터를 쓰러뜨리면 전리품과 경험치를 얻는다', () => {
  const s = S.createState(3);
  S.enterFloor(s, 4);
  const m = s.monsters[0];
  s.player.x = m.x; s.player.z = m.z + 1;
  let r;
  for (let i = 0; i < 20; i++) {
    m.x = s.player.x; m.z = s.player.z - 1;
    r = S.swing(s, m.id);
    s.player.cool = 0;
    if (r.type === 'kill') break;
  }
  assert.equal(r.type, 'kill');
  assert.equal(s.inv[MONSTERS[m.type].drop], 1);
  assert.equal(s.stats.kills, 1);
});

test('체력이 다 떨어지면 가방 절반을 잃고 집 앞에서 깬다', () => {
  const s = S.createState(3);
  S.enterFloor(s, 4);
  s.inv = { copper: 9, iron: 2 };
  s.hp = 1;
  const m = s.monsters[0];
  s.player.x = m.x; s.player.z = m.z + 0.5;
  const ev = S.tick(s, 0.05);
  assert.equal(ev[1].type, 'faint');
  assert.deepEqual(s.inv, { copper: 4, iron: 1 });
  assert.equal(s.where, 'village');
  assert.equal(s.hp, S.maxHp(s));
});

test('경험치가 차면 레벨이 오르고 최대 기력·체력이 는다', () => {
  const s = S.createState(1);
  assert.equal(S.gainXp(s, xpNeed(1)), 1);
  assert.equal(s.level, 2);
  assert.equal(S.maxStamina(s), STAMINA_MAX + 5);
  assert.equal(s.hp, S.maxHp(s));
});

test('광맥과 보물상자가 나온다', () => {
  let veins = 0, chests = 0;
  for (let i = 0; i < 20; i++) {
    const s = S.createState(100 + i);
    S.enterFloor(s, 6);
    if (s.nodes.some((n) => n.big)) veins++;
    const st = s.stations.find((x) => x.type === 'chest');
    if (st) {
      chests++;
      const money = s.money;
      const r = S.openChest(s, st);
      assert.ok(r.ok && s.money > money);
      assert.equal(S.openChest(s, st).ok, false);
    }
  }
  assert.ok(veins > 0 && chests > 0);
});

test('의뢰를 채우면 보상을 받고 새 의뢰가 생긴다', () => {
  const s = S.createState(1);
  assert.equal(s.orders.length, 3);
  const o = s.orders[0];
  assert.equal(S.deliver(s, 0).ok, false);
  s.inv[o.item] = o.n;
  const r = S.deliver(s, 0);
  assert.equal(r.ok, true);
  assert.equal(s.money, o.reward);
  assert.equal(s.orders.length, 3);
});

test('1판 저장도 불러온다', () => {
  const s = S.createState(1);
  const old = JSON.parse(S.serialize(s));
  old.v = 1;
  for (const k of ['level', 'xp', 'hp', 'monsters', 'orders']) delete old[k];
  const t = S.deserialize(JSON.stringify(old));
  assert.equal(t.v, 2);
  assert.equal(t.level, 1);
  assert.equal(t.orders.length, 3);
  assert.ok(t.stations.some((x) => x.type === 'board'));
});
