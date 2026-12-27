import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as FO from '../forest.mjs';
import * as HO from '../house.mjs';
import { FOREST, HOUSE, LIVING, TREES } from '../data.mjs';

const fresh = () => { const s = S.createState(5); s.tools.axe = 1; s.tools.saw = true; s.tools.adze = true; return s; };
// 나무 둘레 칸 i 쪽에 선다
const standAt = (s, t, i) => { const [ux, uz] = FO.sectorDir(i); s.player.x = t.x + ux * (t.dia / 2 + 0.7); s.player.z = t.z + uz * (t.dia / 2 + 0.7); };
const swing = (s, t, p = 1) => { s.player.cool = 0; s.stamina = 900; return S.fellSwing(s, t.id, p); };
const pine = (s) => { const t = s.trees.find((q) => q.sp === 'pine'); Object.assign(t, { x: 7, z: 29, dia: 0.3, h: 11, lean: [0, 0] }); return t; };

test('숲은 마을 남문 밖에 같은 씨앗이면 같게 서고, 남문 길은 비어 있다', () => {
  const a = S.createState(9), b = S.createState(9);
  assert.deepEqual(a.trees, b.trees);
  assert.ok(a.trees.length >= 20);
  for (const t of a.trees) {
    assert.ok(t.z > 20 && t.z < 35 && t.x > 1 && t.x < 22);
    assert.ok(!(Math.abs(t.x - 12) < 1.5 && t.z < 27), '남문 길');
    assert.ok(!S.blocked({ ...a, where: 'village', trees: [] }, t.x, t.z), '나무 자리는 걸어 들어갈 수 있는 땅');
  }
  // 선 나무는 지나갈 수 없다
  const t = a.trees[0];
  assert.ok(S.blocked(a, t.x, t.z));
});

test('도끼가 없으면 못 벤다, 멀면 안 닿는다', () => {
  const s = S.createState(5), t = pine(s);
  standAt(s, t, 0);
  assert.equal(S.fellSwing(s, t.id, 1).why, 'noaxe');
  s.tools.axe = 1;
  s.player.x += 3;
  assert.equal(S.fellSwing(s, t.id, 1).why, 'far');
});

test('넘길 쪽에 홈을 파고 반대쪽을 베면 홈 쪽으로 곱게 넘어간다 (벤 사람 쪽이 아니다)', () => {
  const s = fresh(), t = pine(s);
  standAt(s, t, 0);   // 동쪽에서 홈
  let n = 0;
  while (FO.notchDepth(t) < FOREST.notchMin * t.dia * 1.2) { swing(s, t); n++; }
  assert.equal(t.st, 'up', '홈만으로는 안 넘어간다');
  standAt(s, t, 6);   // 서쪽(반대)에서 베어 들어간다
  let r;
  for (let k = 0; k < 80 && t.st === 'up'; k++) { r = swing(s, t); n++; }
  assert.equal(t.st, 'fall');
  assert.ok(r.fall.clean);
  assert.ok(Math.cos(t.dir) > 0.95, `동쪽(홈 쪽)으로 넘어간다 ${t.dir}`);
  assert.ok(!r.fall.toward, '뒤에서 벤 사람 쪽이 아니다');
  assert.ok(n >= 10 && n <= 45, `30cm 소나무 도끼질 ${n}번`);
});

test('한쪽에서만 베면 벤 사람 쪽으로 넘어가고 밑동이 쪼개진다', () => {
  const s = fresh(), t = pine(s);
  standAt(s, t, 3);
  let r;
  for (let k = 0; k < 120 && t.st === 'up'; k++) r = swing(s, t);
  assert.equal(t.st, 'fall');
  assert.equal(r.fall.clean, false);
  assert.ok(r.fall.toward, '서 있는 쪽으로 쓰러진다');
  // 그대로 서 있으면 깔린다
  const st0 = s.stamina = 800;
  const ev = [];
  for (let k = 0; k < 40; k++) ev.push(...S.tick(s, 0.1));
  const d = ev.find((e) => e.type === 'treeDown');
  assert.ok(d && d.hit);
  assert.ok(s.stamina <= st0 - FOREST.hit + 1);
  assert.equal(t.st, 'down');
  assert.ok(FO.logsOf(t)[0].split, '밑동 토막이 쪼개졌다');
});

test('넘어가는 나무를 피하면 안 맞는다', () => {
  const s = fresh(), t = pine(s);
  standAt(s, t, 3);
  for (let k = 0; k < 120 && t.st === 'up'; k++) swing(s, t);
  // 옆으로 비켜선다
  const [ux, uz] = [Math.cos(t.dir), Math.sin(t.dir)];
  s.player.x = t.x - uz * 4; s.player.z = t.z + ux * 4;
  s.stamina = 800;
  const ev = [];
  for (let k = 0; k < 40; k++) ev.push(...S.tick(s, 0.1));
  assert.equal(ev.find((e) => e.type === 'treeDown').hit, false);
  assert.equal(s.stamina, 800);
});

// 가지를 밑동 쪽부터 다 친다
const limbed = (s, t) => { for (let k = 0; k < 20 && FO.limbsLeft(t); k++) { const st = S.limbStance(s, t); s.player.x = st.x; s.player.z = st.z; s.player.cool = 0; s.stamina = 900; assert.ok(S.limbSwing(s, t.id, 1).cut); } return t; };
// 곱게 넘어뜨린 소나무
function felled(s) {
  const t = pine(s);
  standAt(s, t, 0);
  while (FO.notchDepth(t) < FOREST.notchMin * t.dia * 1.2) swing(s, t);
  standAt(s, t, 6);
  while (t.st === 'up') swing(s, t);
  for (let k = 0; k < 40; k++) S.tick(s, 0.1);
  return t;
}

test('누운 나무는 톱으로 켜서 토막을 낸다: 위로 갈수록 가늘고, 굵은 토막은 100kg 넘게 무겁다', () => {
  const s = fresh(), t = limbed(s, felled(s));
  const logs = FO.logsOf(t);
  assert.ok(logs.length >= 3);
  for (let k = 1; k < logs.length; k++) assert.ok(logs[k].dia < logs[k - 1].dia);
  assert.ok(logs[0].kg > 100 && logs[0].kg < 160, `밑동 ${logs[0].kg}kg`);   // π·0.137²·2.4·820 ≈ 116kg
  assert.ok(!logs[0].split);
  s.tools.saw = false;
  let sp = S.sawSpot(s, t);
  s.player.x = sp.x; s.player.z = sp.z + 0.5;
  assert.equal(S.sawStroke(s, t.id, 1).why, 'nosaw');
  s.tools.saw = true;
  let strokes = 0;
  while (t.st === 'down' && strokes < 200) {
    sp = S.sawSpot(s, t);
    s.player.x = sp.x; s.player.z = sp.z + 0.5;
    s.stamina = 900;
    const r = S.sawStroke(s, t.id, 1);
    assert.ok(r.ok);
    strokes++;
  }
  assert.equal(t.st, 'stump');
  assert.equal(s.logs.length, logs.length);
  assert.ok(strokes >= 20 && strokes < 60, `톱질 ${strokes}번`);
  // 날이 오간 만큼만 켜지고 기력도 그만큼만 든다: 반쯤 밀다 만 것 두 번 = 끝까지 한 번
  const half = (q) => { const a = fresh(), b = limbed(a, felled(a)), p = S.sawSpot(a, b); a.player.x = p.x; a.player.z = p.z + 0.5; a.stamina = 900; for (let k = 0; k < Math.round(4 / q); k++) assert.ok(S.sawStroke(a, b.id, q).ok); return [b.prog, 900 - a.stamina]; };
  const [p1, c1] = half(1), [p2, c2] = half(0.25);
  assert.ok(Math.abs(p1 - p2) < 0.01 && Math.abs(c1 - c2) < 0.01, `${p1} ${p2} · ${c1} ${c2}`);
});

test('도끼 세 번이 한 벌: 위 → 아래 → 가운데에서 도끼밥이 크게 떨어지고, 선 쪽을 옮기면 처음부터', () => {
  const s = fresh(), t = pine(s), d = [], b = [];
  standAt(s, t, 0);
  for (let k = 0; k < 6; k++) { const r = swing(s, t, 0.9); d.push(r.depth); b.push(r.beat); assert.equal(r.chip, k % 3 === 2); }
  assert.deepEqual(b, [0, 1, 2, 0, 1, 2]);
  const c0 = t.cuts[0]; swing(s, t, 0.9); swing(s, t, 0.9); const c2 = t.cuts[0]; swing(s, t, 0.9); const c3 = t.cuts[0];
  assert.ok(c3 - c2 > (c2 - c0) / 2 * 1.5, '세 번째가 가장 깊다');
  s.player.cool = 0; assert.equal(S.fellSwing(s, t.id, 0.9, true).beat, 0);
  swing(s, t, 0.9); standAt(s, t, 6); s.player.cool = 0;
  assert.equal(S.fellSwing(s, t.id, 0.9, true).beat, 0, '반대쪽으로 돌면 위부터');
  // 가락이 붙으면 조금 더 먹힌다 (벌은 없다)
  assert.equal(S.runK(0), 1);
  assert.ok(S.runK(8) > 1.2 && S.runK(99) === S.runK(8));
});

test('가지치기: 밑동 쪽부터 끝으로 하나씩, 다 쳐야 톱이 들어간다', () => {
  const s = fresh(), t = felled(s), n = FO.LIMBS[t.sp];
  s.trees = [t];
  assert.equal(FO.limbsLeft(t), n);
  const sp = S.sawSpot(s, t);
  s.player.x = sp.x; s.player.z = sp.z + 0.5;
  assert.equal(S.sawStroke(s, t.id, 1).why, 'limbs');
  let last = 0;
  for (let k = 0; k < n; k++) {
    const p = FO.limbPoint(t, k), a = Math.hypot(p.x - t.x, p.z - t.z);
    assert.ok(a > last, '끝 쪽으로 나아간다'); last = a;
    const st = S.limbStance(s, t);
    assert.ok(!S.blocked(s, st.x, st.z), '설 수 있는 데 선다');
    assert.ok(Math.hypot(st.x - p.x, st.z - p.z) < 0.75, '손이 닿는다');
    s.player.x = st.x; s.player.z = st.z; s.player.cool = 0;
    assert.equal(S.limbSwing(s, t.id, 0.2).cut, false, '힘이 모자라면 덜 끊긴다'); s.player.cool = 0;
    const r = S.limbSwing(s, t.id, 0.8);
    assert.ok(r.ok && r.cut && r.k === k);
  }
  assert.equal(S.limbSwing(s, t.id, 1).why, 'none');
  s.player.x = sp.x; s.player.z = sp.z + 0.5;
  assert.ok(S.sawStroke(s, t.id, 1).ok);
  // 줄기 어디에 서 있든 곁이면 일을 잡는다 (걸어서 다음 자리로 간다)
  for (const a of [1, 4, 7]) { s.player.x = t.x + Math.cos(t.dir) * a - Math.sin(t.dir) * 0.8; s.player.z = t.z + Math.sin(t.dir) * a + Math.cos(t.dir) * 0.8; assert.equal(S.nearFallen(s), t); }
  s.player.x += 6 * -Math.sin(t.dir); s.player.z += 6 * Math.cos(t.dir);
  assert.equal(S.nearFallen(s), null);
});

test('넘어진 줄기는 그루터기 앞에 눕고, 톱질은 톱 자국 옆에 줄기와 직각으로 서서 한다', () => {
  const s = fresh(), t = felled(s);
  s.trees = [t];
  const sp = S.sawSpot(s, t), ux = Math.cos(t.dir), uz = Math.sin(t.dir);
  assert.ok(FO.slip(t) > t.dia / 2, '밑동이 그루터기와 겹치지 않는다');
  assert.ok(Math.abs(Math.hypot(sp.x - t.x, sp.z - t.z) - FOREST.logLen - FO.slip(t)) < 0.01);
  for (const side of [1, -1]) {
    s.player.x = sp.x - uz * side * 0.9 + ux * 0.4; s.player.z = sp.z + ux * side * 0.9 + uz * 0.4;
    const st = S.sawStance(s, t), dx = st.x - sp.x, dz = st.z - sp.z;
    assert.ok(Math.abs(dx * ux + dz * uz) < 1e-6, '톱 자국 바로 옆');
    const lat = dz * ux - dx * uz;
    assert.ok(Math.sign(lat) === side && Math.abs(lat) > 0.4 && Math.abs(lat) < 0.65, `지금 선 쪽 ${lat}`);
    let n = 0;
    while (!S.stepTo(s, st, 0.05) && n < 60) n++;
    assert.ok(n > 0 && n < 60 && Math.hypot(s.player.x - st.x, s.player.z - st.z) < 0.03, `걸어가 선다 ${n}`);
    assert.ok(Math.sin(s.player.face) * -dx + Math.cos(s.player.face) * -dz > 0.99 * Math.hypot(dx, dz), '줄기를 본다');
  }
});

test('그루터기는 막고 누운 줄기는 넘어 다닌다. 물건에 끼면 빠져나온다', () => {
  const s = fresh(), t = felled(s);
  s.trees = [t];
  assert.ok(S.blocked(s, t.x, t.z));
  const m = FO.logPoint(t, 1);
  assert.ok(!S.blocked(s, m.x, m.z));
  s.player.x = t.x + 0.05; s.player.z = t.z;
  for (let k = 0; k < 12; k++) S.move(s, 0, 1, 0.05);
  assert.ok(!S.blocked(s, s.player.x, s.player.z), '걸어 나온다');
});

test('토막은 썰매에 힘닿는 만큼 실어 끌고 가 목재 마당에 판다', () => {
  const s = fresh(), t = limbed(s, felled(s));
  for (let k = 0; k < 300 && t.st === 'down'; k++) { const sp = S.sawSpot(s, t); s.player.x = sp.x; s.player.z = sp.z + 0.5; s.stamina = 900; S.sawStroke(s, t.id, 1); }
  const logs = s.logs.slice().sort((a, b) => b.kg - a.kg);
  const L0 = logs[0];
  s.player.x = L0.x; s.player.z = L0.z + 0.5;
  assert.ok(S.loadLog(s, L0.id).ok);
  assert.equal(s.sled.kind, 'logs');
  // 썰매에서 먼 토막은 못 싣는다
  const far = s.logs[0];
  s.sled.x = far.x + 10;
  s.player.x = far.x; s.player.z = far.z + 0.5;
  assert.equal(S.loadLog(s, far.id).why, 'sledfar');
  // 힘닿는 만큼만
  s.sled.x = far.x; s.sled.z = far.z;
  s.sled.w = S.haulCap(s) - 10;
  assert.equal(S.loadLog(s, far.id).why, 'heavy');
  s.sled.w = L0.kg;
  // 마당으로 끌고 가 판다
  const st = s.stations.find((q) => q.type === 'mason');
  Object.assign(s.sled, { x: st.x + 1, z: st.z });
  const m0 = s.money, v = s.sled.value;
  assert.ok(v > 50);
  assert.ok(S.sellStone(s).ok);
  assert.equal(s.money, m0 + v);
  assert.equal(s.sled, null);
});

test('집터를 사서 재료를 부리고 단계마다 자리를 돌며 일해 집을 짓는다', () => {
  const s = fresh();
  s.money = 100000;
  assert.ok(S.buyPlot(s).ok);
  assert.equal(S.buyPlot(s).ok, false);
  const work = (q = 1) => {
    let guard = 0;
    while (S.houseStage(s) && guard++ < 2000) {
      const sp = S.houseSpots(s).find((p) => !p.done);
      s.player.x = sp.x; s.player.z = sp.z;
      s.stamina = 900;
      const r = S.buildWork(s, sp.i, q);
      if (!r.ok) return r;
      if (r.stageDone) return r;
    }
  };
  // 터 다지기는 재료가 없어도 된다
  assert.equal(work().stageDone, 'level');
  // 기단: 돌이 모자라면 못 한다
  let r = work();
  assert.equal(r.why, 'mats');
  assert.equal(r.miss.stone, 900);
  s.sled = { kind: 'stone', stone: 'granite', size: 1, w: 950, value: 1, x: HOUSE.x, z: HOUSE.z + 2, held: false };
  assert.ok(S.deliverToPlot(s).ok);
  assert.equal(work().stageDone, 'base');
  // 치목: 기둥감(굵고 성한 통나무) 6개
  const log = (dia, split = false) => ({ sp: 'pine', len: 2.4, dia, kg: 100, split });
  s.house.mats.logs.push(log(0.25), log(0.21), log(0.3, true), log(0.15));
  r = work();
  assert.equal(r.why, 'mats');
  assert.equal(r.miss.post, 4);
  s.house.mats.logs.push(log(0.22), log(0.23), log(0.24), log(0.22), log(0.27), log(0.28), log(0.26));
  s.tools.adze = false;
  assert.equal(work().why, 'tool');
  s.tools.adze = true;
  assert.equal(work().stageDone, 'hew');
  // 보: 남은 굵은 것 3개 (쪼개진 것은 안 됨)
  assert.equal(work().stageDone, 'frame');
  assert.equal(s.house.mats.logs.filter((L) => L.split).length, 1);
  // 지붕: 서까래감 8 + 볏짚
  for (let k = 0; k < 8; k++) s.house.mats.logs.push(log(0.12));
  assert.equal(work().why, 'mats');
  for (let k = 0; k < 4; k++) assert.ok(S.buySupply(s, 'thatch').ok);
  assert.equal(work().stageDone, 'roof');
  for (let k = 0; k < 3; k++) S.buySupply(s, 'clay');
  const rr = work();
  assert.equal(rr.stageDone, 'wall');
  assert.ok(rr.houseDone && s.house.done);
  // 내 집: 방세가 없고, 부엌 밥이 싸고, 광에 원석을 둔다
  assert.equal(S.livingCost(s), LIVING.oil);
  const m0 = s.money;
  S.rest(s);
  assert.equal(m0 - s.money, LIVING.oil);
  S.addLump(s, 'copper', 2, 0.5);
  assert.ok(S.storeAll(s).ok);
  assert.equal(s.ores.length, 0);
  assert.ok(S.takeStore(s, s.store[0].id).ok);
  // 다 지은 집 안으로는 못 들어간다
  assert.ok(S.blocked(s, HOUSE.x, HOUSE.z));
});

test('박자·힘을 못 맞추면 같은 일에 기력이 더 든다', () => {
  const run = (q) => {
    const s = fresh(); s.money = 5000; S.buyPlot(s);
    let used = 0;
    while (S.houseStage(s).key === 'level') {
      const sp = S.houseSpots(s).find((p) => !p.done);
      s.player.x = sp.x; s.player.z = sp.z; s.stamina = 900;
      S.buildWork(s, sp.i, q); used += 900 - s.stamina;
    }
    return used;
  };
  assert.ok(run(0.4) > run(1) * 2);
});

test('숙련: 벌목을 할수록 벌목 숙련이 올라 도끼가 더 깊이 먹힌다', () => {
  const s = fresh(), t = pine(s);
  standAt(s, t, 0);
  const d1 = swing(s, t).depth;
  s.skills.fell.lv = 8;
  const d8 = swing(s, t).depth;
  assert.ok(d8 > d1 * 1.4);
  const u = fresh();
  assert.ok(S.gainSkill(u, 'fell', 200) >= 2);
});

test('그루터기 자리에 며칠 지나면 새 나무가 선다', () => {
  const s = fresh(), t = s.trees[0];
  Object.assign(t, { st: 'stump', day: s.day });
  for (let d = 0; d < FOREST.regrow; d++) S.rest(s);
  assert.equal(s.trees.find((q) => q.id === t.id).st, 'up');
});

test('14판 저장은 숲·연장·숙련을 붙여 불러온다', () => {
  const s = S.createState(3);
  s.v = 14;
  for (const k of ['trees', 'logs', 'house', 'store', 'tools', 'skills']) delete s[k];
  s.sled = { stone: 'granite', size: 0, w: 100, value: 240, x: 30, z: 11, held: false };
  const t = S.deserialize(JSON.stringify(s));
  assert.equal(t.v, S.SAVE_V);
  assert.ok(t.trees.length > 10 && t.tools.axe === 0 && t.skills.fell.lv === 1);
  assert.equal(t.sled.kind, 'stone');
});
