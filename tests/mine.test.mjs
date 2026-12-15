import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import { genFloor, isWall, oreTable } from '../world.mjs';
import { ORES, PICKS, FACE, DIG, STAMINA_MAX, xpNeed } from '../data.mjs';

// 광부를 덩이 바로 앞에 세운다
function standBy(s, n) {
  s.player.x = n.x;
  s.player.z = n.z + 1;
  s.player.face = Math.PI;
}

// 쉬는 틈을 기다렸다가 내려친다
function strike(s, x, y, power) {
  S.tick(s, 1);
  return S.digStrike(s, x, y, power);
}
const cellOf = (x, y) => Math.min(FACE.gw - 1, Math.max(0, Math.floor(x / (FACE.w / FACE.gw)))) + FACE.gw * Math.min(FACE.gh - 1, Math.max(0, Math.floor(y / (FACE.h / FACE.gh))));
// 지렛대: 초록 칸 한가운데에서 놓는다
function pryClean(s, k) {
  assert.equal(S.pryHold(s, k, true).type, 'press');
  const d = s.dig.pry;
  while (d.p < (d.zone[0] + d.zone[1]) / 2) S.tick(s, 0.01);
  return S.pryHold(s, null, false);
}
// 사람처럼 캐는 광부: 원석 둘레를 세게 파다가 원석이 비치면 살살. careless면 늘 세게 한가운데
function mineVein(s, n, careless = false) {
  S.beginDig(s, n.id);
  const f = n.face, got = [];
  let strikes = 0, seed = n.id * 7 + 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let g = 0; g < 3000 && s.dig; g++) {
    const l = f.lumps.find((x) => !x.got), k = f.lumps.indexOf(l);
    if (l.loose) { got.push(pryClean(s, k)); continue; }
    const a = rnd() * Math.PI * 2, rr = careless ? 0 : Math.sqrt(rnd()) * l.r * 1.1;
    const x = l.x + Math.cos(a) * rr, y = l.y + Math.sin(a) * rr;
    const i = cellOf(x, y), [fl, own] = S.floorAt(f, i);
    const power = careless ? 1 : own >= 0 && f.t[i] - fl < 0.1 ? 0.35 : 0.95;
    const r = strike(s, x, y, power);
    assert.equal(r.type, 'hit');
    strikes++;
  }
  return { strikes, got };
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

test('한 번에 얻지 못한다: 바위를 수십 번 깎아 드러내고 쇠지레로 떼어내야 손에 들어온다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  assert.equal(S.beginDig(s, n.id).type, 'start');
  const f = n.face;
  assert.ok(f.lumps.length >= 2);
  const l = f.lumps[0];
  const r1 = strike(s, l.x, l.y, 1);
  assert.equal(r1.type, 'hit');
  assert.ok(r1.removed > 0, '내려친 자리가 파인다');
  assert.equal(S.bagCount(s), 0);
  assert.equal(l.loose, false, '한 번에 드러나지 않는다');
  assert.equal(S.pryHold(s, 0, true).type, 'none', '덜 드러난 원석은 떼어낼 수 없다');
  const r = mineVein(s, n);
  assert.equal(r.got.length, f.lumps.length);
  assert.ok(r.strikes / f.lumps.length >= 15, `원석 하나에 ${(r.strikes / f.lumps.length).toFixed(1)}번`);
  assert.ok(r.got.at(-1).done && !s.nodes.includes(n) && s.dig === null);
  assert.equal(S.bagCount(s), r.got.reduce((a, x) => a + x.count, 0));
});

test('드러난 원석 위를 세게 치면 금이 가고, 살살 치거나 옆을 치면 안전하다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  const f = n.face, l = f.lumps[0];
  for (let i = 0; i < f.t.length; i++) { const [fl, own] = S.floorAt(f, i); if (own === 0) f.t[i] = fl; }
  assert.deepEqual(strike(s, l.x, l.y, 0.3).damaged, []);
  assert.deepEqual(strike(s, l.x + l.r * 1.6, l.y, 1).damaged, [], '옆 바위를 세게 치는 건 괜찮다');
  assert.deepEqual(strike(s, l.x, l.y, 1).damaged, [0]);
  assert.equal(l.dmg, 1);
});

test('조심히 캐면 마구 캘 때보다 온전하고 값지다', () => {
  let careQ = 0, wildQ = 0, careV = 0, wildV = 0, careN = 0, wildN = 0, careS = 0, wildS = 0;
  for (let seed = 1; seed <= 6; seed++) {
    for (const wild of [false, true]) {
      const s = S.createState(seed);
      S.enterMine(s, 1);
      const n = s.nodes[0];
      standBy(s, n);
      const r = mineVein(s, n, wild);
      const q = r.got.reduce((a, g) => a + g.quality, 0), v = r.got.reduce((a, g) => a + g.value, 0);
      if (wild) { wildQ += q; wildV += v; wildN += r.got.length; wildS += r.strikes; } else { careQ += q; careV += v; careN += r.got.length; careS += r.strikes; }
    }
  }
  assert.ok(careQ / careN < 0.8, `조심: 원석당 흠 ${(careQ / careN).toFixed(2)}`);
  assert.ok(wildQ / wildN > careQ / careN + 0.6, `마구: 원석당 흠 ${(wildQ / wildN).toFixed(2)}`);
  assert.ok(careV > wildV * 1.4, `값 ${careV} > ${wildV}`);
  assert.ok(careS > wildS, '조심하면 더 오래 걸린다');
});

test('쇠지레: 일찍 놓으면 꿈쩍 않고, 초록 칸이면 깔끔, 넘기면 흠, 끝까지 버티면 쩍 갈라진다', () => {
  const setup = () => {
    const s = S.createState(2);
    S.enterMine(s, 1);
    const n = s.nodes[0];
    standBy(s, n);
    S.beginDig(s, n.id);
    const f = n.face;
    for (let i = 0; i < f.t.length; i++) { const [fl, own] = S.floorAt(f, i); if (own === 0) f.t[i] = fl; }
    const r = strike(s, f.lumps[0].x + f.lumps[0].r * 1.5, f.lumps[0].y, 0.2);
    assert.ok(f.lumps[0].loose && r.loosened.includes(0));
    return { s, f };
  };
  let { s, f } = setup();
  const st = s.stamina;
  assert.equal(S.pryHold(s, 0, true).type, 'press');
  assert.equal(s.stamina, st - DIG.pryCost);
  assert.equal(S.pryHold(s, null, false).type, 'early');
  assert.equal(f.lumps[0].got, false);
  const ok = pryClean(s, 0);
  assert.equal(ok.type, 'got');
  assert.equal(ok.how, 'clean');
  assert.equal(ok.quality, 0);
  ({ s, f } = setup());
  S.pryHold(s, 0, true);
  while (s.dig.pry.p <= s.dig.pry.zone[1] + 0.01) S.tick(s, 0.01);
  const rough = S.pryHold(s, null, false);
  assert.equal(rough.how, 'rough');
  assert.equal(rough.quality, 1);
  ({ s, f } = setup());
  S.pryHold(s, 0, true);
  let ev = [];
  for (let i = 0; i < 1000 && !ev.length; i++) ev = S.tick(s, 0.01);
  assert.equal(ev[0].snapped, true);
  assert.equal(ev[0].quality, 2);
  assert.ok(f.lumps[0].got && !s.dig.pry);
});

test('기력은 넉넉하다: 1000으로 광맥 여럿을 캐고, 세게 칠수록 더 든다', () => {
  assert.equal(STAMINA_MAX, 1000);
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  const a = s.stamina;
  strike(s, 0.2, 0.2, 1);
  const heavy = a - s.stamina;
  strike(s, 0.4, 0.2, 0.1);
  const light = a - heavy - s.stamina;
  assert.ok(heavy > light * 2);
  S.cancelDig(s);
  const before = s.stamina;
  mineVein(s, n);
  const used = before - s.stamina;
  assert.ok(used > 60 && used < 330, `한 광맥 기력 ${used.toFixed(0)}`);
});

test('자리를 떠도 깎은 자리는 남는다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  strike(s, 1, 1, 1);
  const t = n.face.t.slice();
  S.cancelDig(s);
  assert.equal(s.dig, null);
  S.beginDig(s, n.id);
  assert.deepEqual(n.face.t, t);
  assert.ok(t[cellOf(1, 1)] < FACE.rock - 0.03);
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
  s.stamina = 4;
  assert.equal(S.beginDig(s, n.id).type, 'start');
  assert.equal(strike(s, 1, 1, 1).type, 'hit');
  assert.equal(strike(s, 1, 1, 1).type, 'tired');
  s.stamina = 50;
  s.inv.copper = 30;
  assert.equal(strike(s, 1, 1, 0.5).type, 'full');
});

test('내려친 뒤에는 쉬는 틈이 있다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  assert.equal(S.digStrike(s, 1, 1, 0.5).type, 'hit');
  assert.equal(S.digStrike(s, 1, 1, 0.5).type, 'cool');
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
    mineVein(t, n);
  }
  assert.equal(S.serialize(s), S.serialize(c));
});

test('경험치가 차면 레벨이 오르고 최대 기력·체력이 는다', () => {
  const s = S.createState(1);
  assert.equal(S.gainXp(s, xpNeed(1)), 1);
  assert.equal(s.level, 2);
  assert.equal(S.maxStamina(s), STAMINA_MAX + 50);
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
  assert.equal(t.v, 6);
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
  assert.equal(t.v, 6);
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

test('칸 파기 시절(5판) 저장은 깎던 면을 버리고 새 판으로 불러온다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const old = JSON.parse(S.serialize(s));
  old.v = 5;
  old.nodes[0].face = { w: 8, h: 6, D: 3, cells: [], pieces: [], marks: {}, stab: 20 };
  old.stamina = 40;
  const t = S.deserialize(JSON.stringify(old));
  assert.equal(t.v, 6);
  assert.equal(t.nodes[0].face, undefined);
  assert.equal(t.stamina, S.maxStamina(t));
  assert.equal(t.dig, null);
});
