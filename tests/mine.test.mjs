import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { genFloor, isWall, oreTable } from '../world.mjs';
import { ORES, PICKS, QUALITY, TOOLS, STAB_MAX, STAMINA_MAX, xpNeed } from '../data.mjs';

// 광부를 덩이 바로 앞에 세운다
function standBy(s, n) {
  s.player.x = n.x;
  s.player.z = n.z + 1;
  s.player.face = Math.PI;
}

// 쉬는 틈을 기다렸다가 친다
function hit(s, tool, x, y) {
  S.tick(s, 1);
  return S.digHit(s, tool, x, y);
}
// 답을 아는 신중한 광부: 원석 칸만 정으로 판다 (원석이 안 다침)
function carefulDig(s, n) {
  S.beginDig(s, n.id);
  const f = n.face, out = [];
  for (const pc of f.pieces) for (const c of pc.cells) {
    while (s.dig && f.cells[c].d > 0) out.push(hit(s, 'chisel', c % f.w, (c / f.w) | 0));
  }
  return out;
}
// 모르는 광부: 두드려 보고, 원석이면 정, 아니면 곡괭이로 걷어낸다. 몇 번 쳤는지 센다
function blindDig(s, n) {
  S.beginDig(s, n.id);
  const f = n.face;
  let actions = 0, secs = 0;
  for (let i = 0; i < f.w * f.h && s.dig; i++) {
    const x = i % f.w, y = (i / f.w) | 0;
    const r = hit(s, 'tap', x, y); actions++; secs += TOOLS.tap.cool + 0.5;
    if (r.mark === 'ore') while (s.dig && f.cells[i].d > 0) { hit(s, 'chisel', x, y); actions++; secs += TOOLS.chisel.cool + 0.3; }
  }
  return { actions, secs, collapsed: !!s.dig === false && n.face.pieces.some((p) => !p.got) };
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
    assert.ok(nodes.length >= 5);
    for (const n of nodes) assert.ok(floor >= ORES[n.type].floor);
  }
});

test('깊을수록 귀한 광석이 섞인다', () => {
  const kinds = (f) => oreTable(f).map(([t]) => t);
  assert.deepEqual(kinds(1), ['copper']);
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

test('한 번에 얻지 못한다: 암층을 한 겹씩 벗겨 원석을 드러내야 손에 들어온다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  assert.equal(S.beginDig(s, n.id).type, 'start');
  const f = n.face;
  assert.ok(f.pieces.length >= 2);
  const c = f.pieces[0].cells[0], x = c % f.w, y = (c / f.w) | 0;
  assert.equal(hit(s, 'tap', x, y).mark, 'ore');
  const r1 = hit(s, 'chisel', x, y);
  assert.equal(r1.layers, 1, '겉 풍화층은 한 번에');
  assert.equal(S.bagCount(s), 0);
  assert.equal(hit(s, 'chisel', x, y).layers, 0, '아래 암반은 여러 번');
  const res = carefulDig(s, n);
  const found = res.flatMap((r) => r.found);
  assert.equal(found.length, f.pieces.length);
  assert.ok(found.every((x) => x.quality === 0), '정으로만 파면 온전하다');
  assert.ok(res.length >= 10, `원석 하나 얻는 데 여러 번 (${res.length}번)`);
  assert.ok(res.at(-1).done && !s.nodes.includes(n) && s.dig === null);
  assert.equal(S.bagCount(s), found.reduce((a, x) => a + x.count, 0));
});

test('곡괭이는 넓게 깨지만 드러난 원석을 치면 금이 가 근 수가 준다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  const f = n.face, pc = f.pieces[0], c = pc.cells[0], x = c % f.w, y = (c / f.w) | 0;
  const r = hit(s, 'pick', x, y);
  assert.ok(r.changed.length >= 2, '곡괭이는 옆 칸도 깎는다');
  while (f.cells[c].d > 0) hit(s, 'pick', x, y);
  if (!pc.got) hit(s, 'pick', x, y);
  assert.ok(pc.dmg >= 1);
  for (const cc of pc.cells) while (!pc.got && f.cells[cc].d > 0) hit(s, 'chisel', cc % f.w, (cc / f.w) | 0);
  assert.ok(pc.got);
  assert.ok(QUALITY[Math.min(3, pc.dmg)].mult < 1);
});

test('마구 치면 균열이 쌓여 무너지고 남은 원석을 잃는다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  let r;
  for (let k = 0; k < 40 && s.dig; k++) { s.stamina = 100; r = hit(s, 'pick', 0, 0); }
  assert.equal(r.collapse, true);
  assert.ok(r.lost >= 1);
  assert.equal(s.dig, null);
  assert.ok(!s.nodes.includes(n));
});

test('모르고 파면 한 면에 수십 번·1분 가까이 걸린다', () => {
  let total = 0, secs = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = S.createState(seed);
    S.enterMine(s, 1);
    const n = s.nodes[0];
    standBy(s, n);
    const r = blindDig(s, n);
    total += r.actions; secs += r.secs;
  }
  assert.ok(total / 6 >= 40, `평균 ${total / 6}번`);
  assert.ok(secs / 6 >= 40, `평균 ${secs / 6}초`);
});

test('자리를 떠도 깎은 자국과 균열은 남는다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  hit(s, 'chisel', 0, 0);
  const stab = n.face.stab;
  S.cancelDig(s);
  assert.equal(s.dig, null);
  S.beginDig(s, n.id);
  assert.equal(n.face.cells[0].d, n.face.D - 1);
  assert.equal(n.face.stab, stab);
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
  const n = s.nodes[0];
  standBy(s, n);
  s.stamina = 0;
  assert.equal(S.beginDig(s, n.id).type, 'tired');
  s.stamina = 2;
  assert.equal(S.beginDig(s, n.id).type, 'start');
  assert.equal(hit(s, 'pick', 0, 0).type, 'tired');
  s.stamina = 50;
  s.inv.copper = 30;
  assert.equal(hit(s, 'chisel', 0, 0).type, 'full');
});

test('동작 사이에는 쉬는 틈이 있다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  assert.equal(S.digHit(s, 'chisel', 0, 0).type, 'hit');
  assert.equal(S.digHit(s, 'chisel', 0, 0).type, 'cool');
});

test('팔고 곡괭이·가방을 올린다', () => {
  const s = S.createState(1);
  s.inv = { copper: 20, stone: 5 };
  assert.equal(S.sellAll(s).gain, 610);
  assert.equal(S.bagCount(s), 0);
  s.inv.copper = 8;
  assert.equal(S.upgradePick(s).ok, true);
  assert.equal(S.pickOf(s), PICKS[1]);
  assert.equal(s.inv.copper, undefined);
  assert.equal(s.money, 310);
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
    carefulDig(t, n);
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
  assert.equal(t.v, 5);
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
  assert.equal(t.v, 5);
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
