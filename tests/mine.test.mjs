import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { genFloor, isWall, oreTable } from '../world.mjs';
import { ORES, PICKS, GRADES, STAMINA_MAX, SWING_COST, SWING_TIME, xpNeed } from '../data.mjs';

// 광부를 덩이 바로 앞에 세운다
function standBy(s, n) {
  s.player.x = n.x;
  s.player.z = n.z + 1;
  s.player.face = Math.PI;
}

// 바늘이 원하는 자리에 올 때까지 기다렸다가 친다 (how: perfect | good | bad)
function aimStrike(s, how) {
  for (let i = 0; i < 4000; i++) {
    const v = S.digView(s);
    const [a, b] = v.seam, c = (a + b) / 2, half = ((b - a) / 2) * v.perfect;
    const x = v.needle;
    const ok = how === 'perfect' ? Math.abs(x - c) < half * 0.8
      : how === 'good' ? x > a + 0.005 && x < b - 0.005 && Math.abs(x - c) > half * 1.2
      : x < a - 0.03 || x > b + 0.03;
    if (ok && s.player.cool === 0) return S.strike(s);
    S.tick(s, 0.004);
  }
  throw new Error('조준 실패');
}
// 누르고 있다가 힘이 원하는 만큼일 때 놓는다 (how: clean | early | over)
function aimPry(s, how) {
  S.pryHold(s, true);
  for (let i = 0; i < 4000; i++) {
    const v = S.digView(s);
    const [a, b] = v.zone, m = (a + b) / 2;
    if (how === 'clean' && v.p >= m) return S.pryHold(s, false);
    if (how === 'early' && v.p >= a * 0.5) return S.pryHold(s, false);
    const ev = S.tick(s, 0.004);
    if (ev.length) return ev[0];
  }
  throw new Error('떼기 실패');
}
// 처음부터 끝까지 캔다
function mineAll(s, n, strikeHow = 'perfect', pryHow = 'clean') {
  assert.equal(S.beginDig(s, n.id).type, 'start');
  let r;
  for (let i = 0; i < 200 && s.dig; i++) {
    r = S.digView(s).stage === 'strike' ? aimStrike(s, typeof strikeHow === 'function' ? strikeHow(i) : strikeHow) : aimPry(s, pryHow);
  }
  return r;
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

test('한 번 눌러서는 아무것도 얻지 못한다: 결에 맞춰 여러 번 치고 떼어내야 한다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes.find((x) => x.type === 'copper');
  standBy(s, n);
  assert.equal(S.beginDig(s, n.id).type, 'start');
  assert.equal(S.bagCount(s), 0);
  const hp = n.hp;
  assert.equal(aimStrike(s, 'bad').type, 'bad');
  assert.equal(n.hp, hp);
  assert.equal(n.flaws, 1);
  assert.equal(aimStrike(s, 'good').type, 'good');
  assert.equal(n.hp, hp - 1);
  assert.equal(aimStrike(s, 'perfect').type, 'perfect');
  assert.equal(n.hp, hp - 3);
  assert.equal(S.bagCount(s), 0);
  let strikes = 3;
  while (S.digView(s).stage === 'strike') { aimStrike(s, 'perfect'); strikes++; }
  assert.ok(strikes >= 4, '여러 번 쳐야 깨진다');
  assert.ok(n.open);
  assert.equal(S.bagCount(s), 0, '깨기만 해서는 아직 못 얻는다');
  assert.equal(aimPry(s, 'early').type, 'early');
  const r = aimPry(s, 'clean');
  assert.equal(r.type, 'done');
  assert.ok(r.count >= 1 && S.bagCount(s) === r.count);
  assert.equal(s.stamina, STAMINA_MAX - s.stats.swings * SWING_COST - 2);
  assert.ok(!s.nodes.includes(n) && s.dig === null);
});

test('깔끔하게 캘수록 등급과 근 수가 높다', () => {
  const run = (strike, pry) => {
    const s = S.createState(1);
    S.enterMine(s, 1);
    const n = s.nodes.find((x) => x.type === 'copper');
    standBy(s, n);
    return mineAll(s, n, strike, pry);
  };
  const best = run('perfect', 'clean');
  assert.equal(GRADES[best.grade].name, '최상품');
  const sloppy = run((i) => (i % 2 ? 'bad' : 'good'), 'over');
  assert.ok(sloppy.grade <= 1, '흠과 깨짐이 많으면 보통 이하');
  assert.ok(best.count > sloppy.count);
  assert.ok(best.value >= 15 * 5);
});

test('떼어낼 때 힘을 너무 주면 원석이 갈라진다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes.find((x) => x.type === 'copper');
  standBy(s, n);
  S.beginDig(s, n.id);
  while (S.digView(s).stage === 'strike') aimStrike(s, 'perfect');
  const r = aimPry(s, 'over');
  assert.equal(r.snapped, true);
  assert.equal(r.type, 'done');
  assert.equal(n.snaps, 1);
  assert.ok(r.grade < 3);
});

test('자리를 떠도 덩이에 쌓인 금·흠은 남는다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes.find((x) => x.type === 'copper');
  standBy(s, n);
  S.beginDig(s, n.id);
  aimStrike(s, 'bad'); aimStrike(s, 'good');
  S.cancelDig(s);
  assert.equal(s.dig, null);
  S.tick(s, 1);
  S.beginDig(s, n.id);
  assert.equal(n.flaws, 1);
  assert.ok(Math.abs(S.digView(s).progress - 1 / n.maxHp) < 1e-9);
});

test('돌은 떼어내기 없이 깨면 바로 얻는다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes.find((x) => x.type === 'stone');
  standBy(s, n);
  const r = mineAll(s, n, 'good');
  assert.equal(r.type, 'done');
  assert.equal(r.item, 'stone');
});

test('곡괭이 등급이 낮으면 못 캔다', () => {
  const s = S.createState(1);
  S.enterFloor(s, 10);
  const n = s.nodes.find((x) => ORES[x.type].tier > 1);
  assert.ok(n);
  standBy(s, n);
  assert.equal(S.beginDig(s, n.id).type, 'weak');
  assert.equal(s.stamina, STAMINA_MAX);
});

test('기력이 없거나 가방이 차면 못 캔다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes.find((x) => x.type === 'stone' || x.type === 'copper');
  standBy(s, n);
  s.stamina = 1;
  assert.equal(S.beginDig(s, n.id).type, 'tired');
  s.stamina = 50;
  s.inv.stone = 30;
  assert.equal(S.beginDig(s, n.id).type, 'full');
});

test('내려치기 사이에는 쉬는 틈이 있다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  assert.notEqual(S.strike(s).type, 'cool');
  assert.equal(S.strike(s).type, 'cool');
});

test('팔고 곡괭이·가방을 올린다', () => {
  const s = S.createState(1);
  s.inv = { copper: 20, stone: 5 };
  assert.equal(S.sellAll(s).gain, 310);
  assert.equal(S.bagCount(s), 0);
  s.inv.copper = 8;
  assert.equal(S.upgradePick(s).ok, true);
  assert.equal(S.pickOf(s), PICKS[1]);
  assert.equal(s.inv.copper, undefined);
  assert.equal(s.money, 160);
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
    mineAll(t, n, 'good');
  }
  assert.equal(S.serialize(s), S.serialize(c));
});

test('경험치가 차면 레벨이 오르고 최대 기력·체력이 는다', () => {
  const s = S.createState(1);
  assert.equal(S.gainXp(s, xpNeed(1)), 1);
  assert.equal(s.level, 2);
  assert.equal(S.maxStamina(s), STAMINA_MAX + 5);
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
  for (const k of ['level', 'xp', 'orders']) delete old[k];
  const t = S.deserialize(JSON.stringify(old));
  assert.equal(t.v, 4);
  assert.equal(t.level, 1);
  assert.equal(t.orders.length, 3);
  assert.ok(t.stations.some((x) => x.type === 'board'));
});

test('2판 저장(몬스터 있던 때)은 전리품을 돈으로 바꿔 불러온다', () => {
  const s = S.createState(1);
  const old = JSON.parse(S.serialize(s));
  Object.assign(old, { v: 2, hp: 30, monsters: [{ id: 99 }], inv: { gel: 2, copper: 1 } });
  old.orders[0] = { item: 'wing', n: 2, reward: 40, xp: 4 };
  const t = S.deserialize(JSON.stringify(old));
  assert.equal(t.v, 4);
  assert.equal(t.money, 16);
  assert.deepEqual(t.inv, { copper: 1 });
  assert.equal(t.monsters, undefined);
  assert.equal(t.orders.length, 3);
  assert.ok(t.orders.every((o) => o.item !== 'wing'));
});

test('광산에는 몬스터가 없다', () => {
  const s = S.createState(3);
  S.enterFloor(s, 15);
  assert.equal(s.monsters, undefined);
  assert.deepEqual(S.tick(s, 1), []);
});
