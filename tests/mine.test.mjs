import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as F from '../frag.mjs';
import * as R from '../rhythm.mjs';
import { genFloor, isWall, oreTable, oresAt, inPipe } from '../world.mjs';
import { ITEMS, ORES, HOSTS, ROCKS, rockOf, PIPE, CHECKPOINT, PICKS, RECIPES, FACE, DIG, STAMINA_MAX, xpNeed } from '../data.mjs';
import * as D from '../data.mjs';

// 광부를 덩이 바로 앞에 세운다
function standBy(s, n) {
  s.player.x = n.x;
  s.player.z = n.z + 1;
  s.player.face = Math.PI;
}

// 쉬는 틈을 기다렸다가 친다
function strike(s, x, y, power) { S.tick(s, 1); return S.digStrike(s, x, y, power); }
function chisel(s, x, y) { S.tick(s, 1); return S.digChisel(s, x, y); }
const veinY = (f, x) => { const v = f.vein; return v.y0 + v.slope * (x - FACE.w / 2) + v.amp * Math.sin(v.freq * x + v.ph); };
// 사람처럼 캐는 광부: 광석은 덩이 둘레를 곡괭이로 깨 들어가고, 보석은 곡괭이로 금을 내고 정으로 깎아 드러낸다
function mineVein(s, n, P = 0.7) {
  S.beginDig(s, n.id);
  const f = n.face;
  let picks = 0, chis = 0, got = 0;
  for (const L of f.lumps) {
    for (let k = 0; k < 400 && s.dig && !L.t; k++) {
      const a = k * 2.4, rr = L.r * (0.2 + 0.8 * ((k * 0.37) % 1));
      const px = L.x + Math.cos(a) * rr, py = L.y + Math.sin(a) * rr, i = S.cellAt(px, py);
      const vein = S.veinAt(f, px, py) > 0.05 && f.d[i] < f.vd;
      if (!ORES[n.type].glow || (vein && f.c[i] < 0.25) || (!vein && !HOSTS[f.host].chisel)) { const r = strike(s, px, py, P); assert.equal(r.type, 'hit'); picks++; got += r.ore || 0; }
      else { const r = chisel(s, px, py); assert.equal(r.type, 'hit'); chis++; got += r.ore || 0; }
    }
  }
  return { picks, chis, got };
}
function startOn(seed = 1, floor = 1) {
  const s = S.createState(seed);
  S.enterMine(s, floor);
  const n = s.nodes[0];
  standBy(s, n);
  S.beginDig(s, n.id);
  return { s, n, f: n.face };
}
// 보석(석영 결정) 막장: 정을 쓰는 시험용
function startGem(seed = 1) {
  const s = S.createState(seed);
  s.pick = 3;
  S.enterMine(s, 1);
  const n = s.nodes[0];
  n.type = 'crystal'; delete n.face;
  standBy(s, n);
  assert.equal(S.beginDig(s, n.id).type, 'start');
  return { s, n, f: n.face };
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
    // 그 층의 바위에서 나는 것만 있다 (다이아몬드는 킴벌라이트 기둥 속에만)
    for (const n of nodes) { assert.ok(floor >= ORES[n.type].floor); assert.equal(ORES[n.type].host, n.type === 'diamond' ? 'kimberlite' : rockOf(floor)); assert.equal(n.type === 'diamond', inPipe(map, n.x, n.z)); }
    for (const n of nodes) {
      const x = Math.floor(n.x), z = Math.floor(n.z);
      assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => isWall(map, x + dx, z + dz)), '광맥은 벽에 붙어 있다');
    }
  }
});

test('바위가 바뀌면 나는 것도 바뀐다: 승강기가 서는 층에서 갈리고, 층마다 그 바위의 것만 난다', () => {
  const kinds = (f) => oresAt(f).sort();
  assert.deepEqual(kinds(1), ['copper']); assert.deepEqual(kinds(4), ['copper', 'iron']);
  assert.deepEqual(kinds(5), ['crystal', 'garnet']); assert.deepEqual(kinds(9), ['crystal', 'garnet', 'silver']);
  assert.deepEqual(kinds(10), ['tin']); assert.deepEqual(kinds(14), ['emerald', 'gold', 'tin']);
  assert.deepEqual(kinds(15), ['sapphire']); assert.deepEqual(kinds(19), ['ruby', 'sapphire']); assert.deepEqual(kinds(24), ['diamond', 'ruby', 'sapphire']);
  for (const r of ROCKS.slice(1)) assert.equal(r.from % CHECKPOINT, 0, r.rock);
  for (const o of Object.values(ORES)) assert.ok(HOSTS[o.host], o.item);
  // 어느 광석이든 처음 드는 곡괭이부터 차례로 캘 수 있다: 깊을수록 좋은 곡괭이가 든다
  const T = Object.values(ORES).sort((a, b) => a.floor - b.floor); for (let k = 1; k < T.length; k++) assert.ok(T[k].tier >= T[k - 1].tier, T[k].item);
});
test('값의 순서: 철 < 구리 < 주석 < 은 < 금, 석류석·수정 < 에메랄드 < 사파이어 < 루비. 귀한 보석은 덩이가 작고, 값질수록 깊은 데서 난다', () => {
  const v = (...a) => { for (let k = 1; k < a.length; k++) assert.ok(ITEMS[a[k]].value > ITEMS[a[k - 1]].value, `${a[k - 1]} < ${a[k]}`); };
  v('iron', 'copper', 'tin', 'silver', 'gold'); v('garnet', 'crystal', 'emerald', 'sapphire', 'ruby', 'diamond'); assert.ok(ITEMS.gold.value / ITEMS.iron.value > 12 && ITEMS.ruby.value / ITEMS.garnet.value > 15);
  const worth = (o) => (o.yield[0] + o.yield[1]) / 2 * ITEMS[o.item].value, G = ['copper', 'silver', 'gold', 'emerald', 'sapphire', 'ruby'].map((k) => ORES[k]); for (const [a, b] of [[0, 1], [1, 2], [3, 4], [4, 5]]) assert.ok(worth(G[b]) > worth(G[a]) && G[b].floor >= G[a].floor, G[b].item);
  for (const k of ['emerald', 'sapphire', 'ruby', 'diamond']) assert.ok(ORES[k].yield[1] < 1, `${k}: 한 막장에 1kg이 안 된다`);
});
test('킴벌라이트 기둥: 20층부터 층마다 하나 서고, 그 둘레 막장은 다이아몬드다. 다이아몬드는 다른 데서 나지 않는다', () => {
  let far = 0; for (let seed = 1; seed <= 12; seed++) {
    for (const f of [15, 19]) { const F = genFloor(seed, f); assert.ok(!F.map.pipe); assert.ok(F.nodes.every((n) => n.type !== 'diamond')); }
    for (const f of [20, 23, 31]) {
      const F = genFloor(seed, f), D = F.nodes.filter((n) => n.type === 'diamond'); assert.ok(F.map.pipe && F.map.pipe.r >= PIPE.r[0] && F.map.pipe.r <= PIPE.r[1]); assert.ok(D.length >= 1 && D.length <= 6, `${f}층 다이아몬드 ${D.length}`);
      for (const n of F.nodes) { assert.equal(n.type === 'diamond', inPipe(F.map, n.x, n.z)); assert.equal(S.previewFace({ ...n, id: 5 }).host, n.type === 'diamond' ? 'kimberlite' : 'marble'); } if (D.length < F.nodes.length) far++;
    }
  }
  assert.ok(far >= 34, '기둥 밖에는 대리암의 보석이 남는다');
});

test('마을에서 시작하고 벽을 뚫고 지나가지 못한다', () => {
  const s = S.createState(1);
  assert.equal(s.where, 'village');
  s.player.z = 10.7;      // 한데솥과 헛간 사이
  for (let i = 0; i < 200; i++) S.move(s, -1, 0, 0.05);
  assert.ok(s.player.x > 1 + 0.29 - 1e-9);
  assert.ok(s.player.x < 1.6);
});

test('곡괭이로 광맥을 치면 금이 가고 넓고 깊게 파인다', () => {
  const { s, f } = startOn();
  const x = 1.4, y = veinY(f, x);
  const i = S.cellAt(x, y);
  for (let k = 0; k < 6; k++) {
    const r = strike(s, x, y, 0.8);
    assert.equal(r.type, 'hit');
    assert.equal(r.veinHit, true);
    if (k === 0) assert.equal(S.bagCount(s), 0, '한 번 쳐서는 원석이 안 나온다');
  }
  assert.ok(f.d[i] > 0.02, `광맥이 조각째 떨어져 패였다 ${f.d[i]}`);
  // 암반: 처음엔 금만 가고 겉이 조금 부스러지다가, 금이 차면 덩어리째 떨어져 움푹 파인다
  const j = S.cellAt(1.4, y + 0.6);
  const first = strike(s, 1.4, y + 0.6, 0.8);
  assert.ok(f.d[j] < 0.01 && first.chunks.length === 0 && f.c[j] > 0.1, `첫 타 ${f.d[j]}`);
  let chunks = 0;
  for (let k = 0; k < 8; k++) { chunks += strike(s, 1.4, y + 0.6, 0.8).chunks.length; s.stamina = 1000; }
  assert.ok(chunks > 0 && f.d[j] > 0.04, `덩어리 ${chunks} · 깊이 ${f.d[j]}`);
});

test('금 간 선이 곧 떨어지는 조각 경계다: 떨어진 조각 모양 그대로 켜 두께만큼 패인다', () => {
  const { s, f } = startOn(3);
  const x = 1.3, y = 1.5;
  let c = null;
  for (let k = 0; k < 30 && !c; k++) { const r = strike(s, x, y, 0.6); s.stamina = 1000; c = r.chunks[0] || null; }
  assert.ok(c, '조각이 떨어졌다');
  assert.ok(c.poly.length >= 3);
  // 조각 안쪽은 그 켜 밑까지 패이고, 조각 경계 바로 밖 다른 조각은 (안 떨어졌다면) 그대로
  assert.ok(F.fragDepth(f, c.x, c.y) >= F.LZ[c.k + 1] - 1e-9, '조각 자리가 켜 두께만큼 패였다');
  // 금 그림: 아직 안 떨어진 금 간 조각의 경계에서만 금이 보인다
  const fr = f.fr;
  const keys = Object.keys(fr.dmg).map(Number).filter((k) => fr.dmg[k] > 0.25);
  assert.ok(keys.length > 0, '둘레 조각에 금이 갔다');
  let onEdge = 0, inside = 0;
  for (let yy = y - 0.15; yy < y + 0.15; yy += 0.003) for (let xx = x - 0.15; xx < x + 0.15; xx += 0.003) {
    const cr = F.crackAt(f, xx, yy);
    if (cr <= 0) continue;
    const k = F.layerAt(f, xx, yy), q = F.cellOf(fr.s, xx, yy, k);
    if (q.e < 0.0065) onEdge++; else inside++;
  }
  assert.ok(onEdge > 20 && inside === 0, `경계 ${onEdge} · 안쪽 ${inside}`);
});

test('곡괭이질의 가락: 금만 가다가(쿵·쿵) 박힌 조각이 다 갈라지면 둘레까지 한꺼번에 무너진다', () => {
  const beats = []; let quiet = 0, most = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const { s, n, f } = startOn(seed); S.beginDig(s, n.id);
    const L = f.lumps.find((q) => q.z > 0.08) || f.lumps[0]; let since = 0, was = 0;
    for (let k = 0; k < 40 && s.dig && !L.t; k++) {
      const r = strike(s, L.x, L.y, 0.75); s.stamina = 1000; since++;
      assert.ok(r.loose >= 0 && r.loose <= 1);
      if (r.chunks.length) { beats.push(since); most = Math.max(most, r.chunks.length); since = 0; was = 0; continue; }
      quiet++; assert.ok(r.loose > was, `떨어지기 전까지 금이 자란다 ${was} → ${r.loose}`); assert.ok(r.loose < 1); was = r.loose;
    }
  }
  const mean = beats.reduce((a, b) => a + b, 0) / beats.length;
  assert.ok(mean >= 2 && mean <= 4, `초보는 두세 번에 한 번 무너진다 (${mean.toFixed(1)})`);
  assert.ok(quiet > beats.length * 0.8, `금만 가는 때 ${quiet} · 무너지는 때 ${beats.length}`); assert.ok(most >= 6, `한꺼번에 무너진다 (${most}조각)`);
});

test('가락이 붙으면 금이 더 빨리 간다. 어긋난 힘은 반만 남고, 오래 쉬면 처음부터', () => {
  const crack = (run) => { const { s, n, f } = startOn(4); S.beginDig(s, n.id); S.tick(s, 1); return S.digStrike(s, f.lumps[0].x, f.lumps[0].y, 0.75, run).loose; };
  assert.ok(crack(D.BEAT.max) > crack(0) * 1.15 && crack(D.BEAT.max) < crack(0) * 1.35);
  const span = 1.2; let run = 0; for (let k = 0; k < 20; k++) run = R.chain(run, true, span, span); assert.equal(run, D.BEAT.max);
  assert.equal(R.chain(6, false, span, span), 3); assert.equal(R.chain(6, true, span + D.BEAT.slack + 0.01, span), 0); assert.equal(R.chain(0, false, 1, span), 0);
});

test('광석 덩이 위 암반은 금이 번질수록 작은 조각에서 큰 덩어리로 떨어지고, 드러나면 깨지며 덩이가 튀어나온다', () => {
  const { s, f } = startOn(2);
  const L = f.lumps.find((q) => q.z > q.r * 1.5) || f.lumps[0];
  const sizes = [];
  let r = null, k = 0;
  for (; k < 80 && !L.t; k++) {
    const a = k * 2.4, rr = 0.03 * ((k * 0.37) % 1);
    r = strike(s, L.x + Math.cos(a) * rr, L.y + Math.sin(a) * rr, 0.6); s.stamina = 1000;
    for (const c of r.chunks) sizes.push(c.r);
  }
  assert.equal(L.t, 1, '덩이가 나왔다');
  assert.ok(r.lumps.some((b) => b.i === f.lumps.indexOf(L)), '마지막 타격에 튀어나옴');
  assert.ok(k > 4, `한두 번에 나오지 않는다 (${k}번)`);
  assert.ok(sizes.length >= 2 && Math.max(...sizes.slice(1)) > sizes[0] * 1.3, `덩어리 ${sizes.map((v) => Math.round(v * 100)).join(' ')}`);
});

test('정은 금 간 광맥을 잘 깎고, 광맥 속 보석 결정이 드러나면 빠져나온다', () => {
  const { s, f } = startGem();
  const x = 0.3;
  const y = veinY(f, x);
  // 금 안 간 광맥: 정이 거의 안 먹힌다
  const hard = chisel(s, x + 0.5, veinY(f, x + 0.5));
  assert.equal(hard.hard, true);
  // 곡괭이로 깬 뒤: 훨씬 많이 깎인다
  strike(s, x, y, 0.8);
  const soft = chisel(s, x, y);
  assert.ok(soft.removed > hard.removed * 1.5, `${soft.removed} > ${hard.removed}`);
  // 광맥 속 원석 덩이: 둘레를 깎을수록 조금씩 드러나다가, 다 드러나면 빠져나온다
  const L = f.lumps.find((q) => !q.t);
  const seen = [];
  let ore = 0;
  for (let k = 0; k < 400 && !L.t; k++) {
    const a = k * 2.4, rr = L.r * (0.3 + 0.7 * ((k * 0.37) % 1));
    const px = L.x + Math.cos(a) * rr, py = L.y + Math.sin(a) * rr;
    if (S.veinAt(f, px, py) > 0.05 && f.c[S.cellAt(px, py)] < 0.25 && S.pickRisk(f, px, py, 0.17, true) < 0.2) ore += strike(s, px, py, 0.8).ore || 0;
    else ore += chisel(s, px, py).ore;
    seen.push(S.lumpExposure(f, L));
  }
  assert.equal(L.t, 1, '덩이가 빠져나왔다');
  assert.ok(ore > 0 && S.bagCount(s) > 0, '원석이 나왔다');
  assert.ok(seen.some((e) => e > 0.2 && e < 0.6), '중간쯤 드러난 때가 있다');
});

test('정으로 바위만 깎으면 원석이 안 나온다', () => {
  const { s, f } = startGem();
  const x = 1.4, y = veinY(f, x) + 0.6;
  for (let k = 0; k < 30; k++) { if (k % 3 === 0) strike(s, x, y, 1); assert.equal(chisel(s, x, y).ore, 0); }
  assert.equal(S.bagCount(s), 0);
});

test('광석 광맥 하나를 다 캐려면 곡괭이를 수십 번 휘두른다 (정은 안 쓴다)', () => {
  let tot = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const { s, n, f } = startOn(seed);
    const r = mineVein(s, n);
    assert.ok(r.picks >= 10 && r.chis === 0, `곡괭이 ${r.picks} · 정 ${r.chis}`);
    assert.ok(r.got >= f.n * 0.6 && r.got <= f.n + 0.05, `원석 ${r.got}/${f.n}`);
    assert.equal(S.bagCount(s), S.kg1(r.got));
    assert.ok(s.ores.length === f.lumps.filter((L) => L.t === 1).length, '덩이째 가방에 든다');
    assert.ok(!s.dig && !s.nodes.includes(n), '다 캐면 광맥이 사라진다');
    tot += r.got;
  }
  assert.ok(tot > 0);
});

test('기력은 넉넉하다: 1000으로 광맥 여럿을 캐고, 세게 칠수록 더 든다', () => {
  assert.equal(STAMINA_MAX, 1000);
  const { s, n } = startOn();
  const a = s.stamina;
  strike(s, 0.3, 0.3, 1);
  const heavy = a - s.stamina;
  strike(s, 0.5, 0.3, 0.1);
  const light = a - heavy - s.stamina;
  assert.ok(heavy > light * 2);
  const g = startGem(), b = g.s.stamina;
  chisel(g.s, 0.7, 0.3);
  assert.equal(b - g.s.stamina, DIG.chiselCost);
  S.cancelDig(s);
  const before = s.stamina;
  mineVein(s, n);
  const used = before - s.stamina;
  assert.ok(used > 60 && used < 350, `한 광맥 기력 ${used.toFixed(0)}`);
});

test('자리를 떠도 깎은 자리는 남는다', () => {
  const { s, n } = startOn();
  const y = veinY(n.face, 1) + 0.6;
  for (let k = 0; k < 6; k++) { strike(s, 1, y, 0.8); s.stamina = 1000; }
  const d = n.face.d.slice();
  S.cancelDig(s);
  assert.equal(s.dig, null);
  S.beginDig(s, n.id);
  assert.deepEqual(n.face.d, d);
  assert.ok(d[S.cellAt(1, y)] > 0.03);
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
  s.stamina = D.DIG.strikeCost[1];
  assert.equal(S.beginDig(s, n.id).type, 'start');
  assert.equal(strike(s, 1, 1, 1).type, 'hit');
  assert.equal(strike(s, 1, 1, 1).type, 'tired');
  s.stamina = 50;
  S.addLump(s, 'copper', 30, 1);
  assert.equal(chisel(s, 1, 1).type, 'full');
});

test('치고 나면 쉬는 틈이 있다', () => {
  const { s } = startGem();
  assert.equal(S.digStrike(s, 1, 1, 0.5).type, 'hit');
  assert.equal(S.digStrike(s, 1, 1, 0.5).type, 'cool');
  S.tick(s, 1);
  assert.equal(S.digChisel(s, 1, 1).type, 'hit');
  assert.equal(S.digChisel(s, 1, 1).type, 'cool');
});

test('팔고 곡괭이·가방을 올린다', () => {
  const s = S.createState(1);
  s.money = 0;
  // 값은 덩이마다 순도만큼: 구리 10kg 덩이(순도 50%) = 구리 5kg 값
  const a = S.addLump(s, 'copper', 10, 0.5);
  S.addLump(s, 'copper', 15, 1);
  assert.equal(S.bagCount(s), 25);
  assert.equal(S.oreKg(s, 'copper'), 20);
  assert.equal(S.lumpValue(a), 5 * ITEMS.copper.value);
  assert.equal(S.sell(s, a.id).gain, 5 * ITEMS.copper.value);
  assert.equal(S.sellAll(s).gain, 15 * ITEMS.copper.value);
  assert.equal(S.bagCount(s), 0);
  // 재료로 쓸 때도 순도만큼: 순도 높은 덩이부터 쓰고, 덜 쓴 덩이는 남는다
  S.addLump(s, 'iron', 4, 0.5);
  S.addLump(s, 'iron', 5, 1);
  s.pick = 2; s.money = 1900;
  // 무거운 곡괭이는 숙련도(힘)가 있어야 든다
  assert.equal(S.upgradePick(s).ok, false);
  s.level = PICKS[2].need;
  assert.equal(S.upgradePick(s).ok, true);
  assert.equal(S.pickOf(s), PICKS[2]);
  assert.equal(S.oreKg(s, 'iron'), 1);
  assert.deepEqual(s.ores.map((L) => [L.w, L.p]), [[2, 0.5]]);
  assert.equal(s.money, 500);
  assert.equal(S.upgradeBag(s).ok, true);
  assert.equal(S.upgradeBag(s).ok, false);
});

test('승강기는 5층마다, 자면 기력이 찬다', () => {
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
  s.money = 0;
  assert.equal(s.orders.length, 3);
  const o = s.orders[0];
  assert.equal(S.deliver(s, 0).ok, false);
  S.addLump(s, o.item, o.n * 2, 0.5);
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
  assert.equal(t.v, S.SAVE_V);
  assert.equal(t.level, 1);
  assert.equal(t.orders.length, 3);
  assert.ok(t.stations.some((x) => x.type === 'board'));
});

test('2판 저장(몬스터 있던 때)은 전리품을 돈으로 바꿔 불러온다', () => {
  const s = S.createState(1);
  const old = JSON.parse(S.serialize(s));
  Object.assign(old, { v: 2, money: 0, hp: 30, monsters: [{ id: 99 }], inv: { gel: 2, copper: 1 } });
  old.orders[0] = { item: 'wing', n: 2, reward: 40, xp: 4 };
  const t = S.deserialize(JSON.stringify(old));
  assert.equal(t.v, S.SAVE_V);
  assert.equal(t.money, 16);
  assert.equal(t.inv, undefined);
  assert.deepEqual(t.ores.map((L) => [L.item, L.w, L.p]), [['copper', 1, 1]]);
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

test('옛 저장(5판)은 깎던 면을 버리고 새 판으로 불러온다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const old = JSON.parse(S.serialize(s));
  old.v = 5;
  old.nodes[0].face = { w: 8, h: 6, D: 3, cells: [], pieces: [], marks: {}, stab: 20 };
  old.stamina = 40;
  const t = S.deserialize(JSON.stringify(old));
  assert.equal(t.v, S.SAVE_V);
  assert.equal(t.nodes[0].face, undefined);
  assert.equal(t.stamina, S.maxStamina(t));
  assert.equal(t.dig, null);
});

test('원석 덩이 시절(6판) 저장은 깎던 면을 버린다', () => {
  const s = S.createState(1);
  S.enterMine(s, 1);
  const old = JSON.parse(S.serialize(s));
  old.v = 6;
  old.nodes[0].face = { t: [0.3], lumps: [{ x: 1, y: 1, r: 0.1 }] };
  const t = S.deserialize(JSON.stringify(old));
  assert.equal(t.v, S.SAVE_V);
  assert.equal(t.nodes[0].face, undefined);
});

test('옛 저장(20판): 값이 바뀌어도 지닌 원석은 옛 값만큼 남고, 금덩이는 g으로 줄고, 갱 안이었으면 그 층을 새로 판다', () => {
  const s = S.createState(7); S.enterMine(s, 1); s.deepest = 12; S.enterFloor(s, 7); s.v = 20; s.orders = [{ item: 'iron', n: 8, reward: 900, xp: 5 }]; s.metal = { gold: 2, iron: 3 }; s.goods = { nails: 2, hoe: 1 }; s.money = 100;
  const OLD = { iron: 165, copper: 75, gold: 600, emerald: 1200, sapphire: 1600, crystal: 220 }; s.ores = [['iron', 3, 0.6], ['copper', 2, 0.5], ['gold', 1.5, 0.7], ['emerald', 0.6, 1], ['sapphire', 0.4, 1], ['crystal', 1, 1]].map(([item, w, p], i) => ({ id: 9000 + i, item, w, p })); s.store = [{ id: 9100, item: 'iron', w: 5, p: 0.8 }]; s.nodes[0].type = 'copper';
  const was = [...s.ores, ...s.store].reduce((a, L) => a + L.w * L.p * OLD[L.item], 0) + 100 + 2 * 150 + 200; const t = S.deserialize(JSON.stringify(s)); assert.equal(t.v, S.SAVE_V);
  const now = [...t.ores, ...t.store].reduce((a, L) => a + L.w * L.p * ITEMS[L.item].value, 0) + t.money + 2 * RECIPES.nails.sell + RECIPES.hoe.sell; assert.ok(now >= was - 2 && now < was * 1.25, `${Math.round(was)} → ${Math.round(now)}`);
  assert.equal(t.metal.iron, 3); assert.equal(t.metal.gold, 0.048); assert.equal(t.where, 'mine'); assert.equal(t.floor, 7); for (const n of t.nodes) assert.equal(ORES[n.type].host, 'schist'); assert.ok(t.orders.length && t.orders.every((o) => ITEMS[o.item])); assert.ok(!S.blocked || !S.blocked(t, t.player.x, t.player.z));
});

test('모암에 맞는 연장: 무른 석회암은 곡괭이로 크게 파이고 정은 소용없다, 화강암은 곡괭이가 덜 먹힌다', () => {
  const hit = (host) => {
    const { s, f } = startGem(1);
    f.host = host;
    const x = 1.4, y = Math.min(FACE.h - 0.1, veinY(f, x) + 0.6);
    const a = strike(s, x, y, 0.8);
    const b = chisel(s, x + 0.3, y);
    return { pick: a.removed, chisel: b.removed, soft: b.softHost };
  };
  const lime = hit('limestone'), gran = hit('granite');
  assert.ok(lime.pick > gran.pick * 2, `석회암 ${lime.pick} · 화강암 ${gran.pick}`);
  assert.equal(lime.chisel, 0);
  assert.equal(lime.soft, true);
  assert.ok(gran.chisel > 0);
  assert.equal(gran.soft, false);
});

test('막장은 덩이마다 정해져 있다: 광산에서 미리 본 광맥이 채굴 화면과 같다', () => {
  const s = S.createState(5);
  S.enterMine(s, 1);
  const n = s.nodes[0];
  const pre = S.previewFace(n);
  standBy(s, n);
  S.beginDig(s, n.id);
  assert.deepEqual(n.face.vein, pre.vein);
  assert.equal(n.face.host, pre.host);
});

test('들어갈수록 같은 광석도 광맥이 단단하고 양이 많다', () => {
  const s = S.createState(2);
  S.enterFloor(s, 1);
  const n = s.nodes.find((q) => q.type === 'copper');
  const shallow = S.previewFace(n), deep = S.previewFace({ ...n, fl: 12 });
  assert.ok(deep.hm > shallow.hm && shallow.hm < 1, `단단함 ${shallow.hm} → ${deep.hm}`);
  assert.ok(deep.n > shallow.n, `양 ${shallow.n} → ${deep.n}`);
});

test('팔 힘이 약하고 곡괭이가 나쁠수록 광맥에 금이 더디게 간다', () => {
  const crack = (level, pick) => {
    const { s, f } = startOn(1);
    s.level = level; s.pick = pick;
    const x = 1.4, y = veinY(f, x), i = S.cellAt(x, y);
    strike(s, x, y, 0.7);
    return f.c[i];
  };
  const weak = crack(1, 1), strong = crack(10, 1), better = crack(1, 3);
  assert.ok(strong > weak * 1.6, `힘 ${weak} → ${strong}`);
  assert.ok(better > weak * 1.8, `곡괭이 ${weak} → ${better}`);
});

test('원석 덩이는 무게가 제각각이고 크기는 무게에 비례한다', () => {
  const { f } = startOn(4);
  const ws = f.lumps.map((L) => L.w);
  assert.ok(new Set(ws).size > 1, `무게 ${ws}`);
  assert.ok(Math.abs(ws.reduce((a, b) => a + b, 0) - f.n) < 0.05);
  const [a, b] = [...f.lumps].sort((p, q) => p.w - q.w).filter((L, i, arr) => i === 0 || i === arr.length - 1);
  assert.ok(Math.abs(b.r / a.r - Math.cbrt(b.w / a.w)) < 0.02);
});

test('보석 결정은 곡괭이에 깨지고, 금속 광석은 곡괭이로 쳐도 무게가 그대로다', () => {
  const hitLump = (type) => {
    const { s, n, f } = startOn(1);
    n.type = type;
    if (type === 'ruby') delete f.fr;   // 보석 막장은 조각 없이 깎인다
    const L = f.lumps[0];
    for (let i = 0; i < f.d.length; i++) if (Math.hypot(S.cellAt(L.x, L.y) % FACE.gw - i % FACE.gw, ((S.cellAt(L.x, L.y) / FACE.gw) | 0) - ((i / FACE.gw) | 0)) < 3) f.d[i] = L.z - L.r * 0.5;   // 반쯤 드러냄
    const w0 = L.w;
    const r = strike(s, L.x, L.y, 0.8);
    return { w0, w: L.w, r };
  };
  const gem = hitLump('ruby');
  assert.ok(gem.r.shattered.length === 1 && gem.w < gem.w0, `루비 ${gem.w0} → ${gem.w}`);
  const metal = hitLump('copper');
  assert.equal(metal.r.shattered.length, 0);
  assert.equal(metal.w, metal.w0);
});

test('정으로 깎는 양은 곡괭이와 상관없고 숙련도가 오를수록 많다', () => {
  const cut = (level, pick) => {
    const { s, f } = startGem(1);
    s.level = level; s.pick = pick;
    const x = 1.4, y = veinY(f, x);
    for (let i = 0; i < f.c.length; i++) f.c[i] = 1;   // 금이 다 갔다고 치고
    return chisel(s, x, y).removed;
  };
  assert.equal(cut(1, 1), cut(1, 3));
  assert.ok(cut(10, 1) > cut(1, 1) * 1.5);
});

test('곡괭이는 넓고 깊게, 정은 좁고 얕게 판다', () => {
  const a = startGem(3), b = startGem(3);
  const x = 1.4, y = veinY(a.f, x), i = S.cellAt(x, y);
  for (let k = 0; k < 3; k++) { strike(a.s, x, y, 0.8); chisel(b.s, x, y); }
  const wide = (f) => f.d.filter((d) => d > 0.003).length;
  assert.ok(a.f.d[i] > b.f.d[i] * 1.3, `곡괭이 ${a.f.d[i]} · 정 ${b.f.d[i]}`);
  assert.ok(a.f.d[i] > 0.02, '곡괭이 세 번이면 2cm 넘게 파인다');
  assert.ok(wide(a.f) > wide(b.f) * 3, '곡괭이 자국이 훨씬 넓다');
});

test('광석은 곡괭이로만 캔다: 덩이 순도는 정해져 있고 안쪽 깊이 묻힌 덩이일수록 높다', () => {
  const { s, n, f } = startOn(2);
  assert.equal(chisel(s, 1, 1).type, 'nochisel');
  const o = ORES[n.type];
  // 같은 막장에서 깊이만 바꿔 본다
  const L = f.lumps[0], g = (z) => S.lumpGrade(o, { ...L, z });
  assert.ok(g(0.16) > g(0.03) + 0.3, `${g(0.03)} → ${g(0.16)}`);
  // 여러 막장의 덩이: 깊을수록 평균 순도가 높고, 다 0~1 사이
  const shallow = [], deep = [];
  for (let seed = 1; seed <= 30; seed++) {
    const t = S.createState(seed); S.enterMine(t, 1);
    for (const q of t.nodes) for (const M of S.previewFace(q).lumps) {
      const p = S.lumpGrade(ORES[q.type], M);
      assert.ok(p > 0 && p < 1, `${p}`);
      (M.z < 0.07 ? shallow : deep).push(p);
    }
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(avg(deep) > avg(shallow) + 0.15, `얕은 ${avg(shallow)} · 깊은 ${avg(deep)}`);
  // 곡괭이로만 캐도 덩이 순도는 그대로 (곡괭이가 바위를 더 붙이지 않는다)
  const r = mineVein(s, n);
  assert.ok(r.got > 0 && r.chis === 0);
  assert.ok(s.ores.every((B) => f.lumps.some((M) => M.t === 1 && M.p === B.p && S.lumpGrade(o, M) === B.p)));
});

test('보석 결정은 곡괭이에 닿으면 깨진다: 고리가 결정 3cm 앞부터 붉어지고, 정으로 드러내면 온전히 나온다', () => {
  const { s, f } = startGem(2);
  const L = f.lumps.find((q) => q.z - q.r > 0.04) || f.lumps[0];
  const R = 0.15;
  for (const q of f.lumps) if (q !== L && Math.hypot(q.x - L.x, q.y - L.y) < 0.35) q.t = 2;   // 둘레 다른 결정은 치운다
  assert.equal(S.pickRisk(f, L.x, L.y, R, false), 0, '광석은 위험 없음');
  const rs = [S.pickRisk(f, L.x, L.y, R, true)];
  let broke = null;
  for (let k = 0; k < 80 && !L.t && !broke; k++) {
    const r = strike(s, L.x + 0.02 * Math.sin(k), L.y, 0.4); s.stamina = 1000;
    rs.push(S.pickRisk(f, L.x, L.y, R, true));
    broke = (r.shattered || []).find((q) => q.i === f.lumps.indexOf(L)) || null;
  }
  assert.ok(rs[0] < 0.3 && broke && rs[rs.length - 2] > 0.6, rs.map((r) => r.toFixed(2)).join(' '));
  assert.ok(L.w < L.w0 || L.t === 2, '결정이 깨져 줄었다');
  // 다른 결정: 정으로만 드러내면 무게 그대로, 순도 1
  const M = f.lumps.find((q) => !q.t && q !== L && Math.hypot(q.x - L.x, q.y - L.y) > 0.3);
  if (M) {
    for (let k = 0; k < 3000 && !M.t; k++) {
      const a = k * 2.4, rr = M.r * (0.2 + 0.8 * ((k * 0.37) % 1)), px = M.x + Math.cos(a) * rr, py = M.y + Math.sin(a) * rr;
      if (S.veinAt(f, px, py) > 0.05 && f.c[S.cellAt(px, py)] < 0.25 && S.pickRisk(f, px, py, 0.1, true) < 0.1) strike(s, px, py, 0.2); else chisel(s, px, py);
      s.stamina = 1000;
    }
    assert.equal(M.t, 1);
    assert.equal(M.w, M.w0);
    assert.equal(M.p, 1);
  }
});

test('숙련되면 정만으로도 석영을 온전히, 빨리 캔다', () => {
  const run = (level) => {
    const { s, n, f } = startGem(3); s.level = level; s.bag = 4;
    let k = 0;
    for (const L of f.lumps) for (let a = 0; !L.t && k < 3000 && s.dig; k++, a += 2.4) { s.stamina = 900; s.full = 100; const r = L.r * Math.sqrt((k % 7) / 7); chisel(s, L.x + Math.cos(a) * r, L.y + Math.sin(a) * r); }
    assert.ok(f.lumps.every((L) => L.t === 1 && L.w === L.w0), '하나도 안 깨진다');
    return k;
  };
  const novice = run(1), able = run(6), master = run(15);
  assert.ok(able < 260 && able < novice * 0.7, `${novice} → ${able}`);
  assert.ok(master < 120, `${master}`);
});

test('자고 일어날 때마다 방세·기름을 낸다: 못 내면 빚(이자)이 쌓인다', () => {
  const { LIVING, DEBT_RATE } = D;
  const cost = LIVING.rent + LIVING.oil;
  const s = S.createState(1);
  s.money = cost + 50; s.stamina = 0; s.full = 100;
  let r = S.rest(s);
  assert.equal(s.day, 2); assert.equal(s.money, 50); assert.equal(r.hungry, false);
  assert.equal(s.stamina, S.maxStamina(s));
  s.money = 50; s.stamina = 0; s.full = 100;
  r = S.rest(s);
  assert.equal(s.debt, cost - 50);
  // 빚엔 이자가 붙고, 돈이 생기면 자는 날 먼저 갚는다
  const d0 = s.debt;
  s.money = 1000; s.full = 100;
  r = S.rest(s);
  assert.equal(r.interest, Math.ceil(d0 * DEBT_RATE));
  assert.equal(s.debt, 0);
  assert.equal(s.money, 1000 - cost - d0 - r.interest);
  assert.equal(s.day, 4);
});

test('일할수록 배가 꺼지고, 배고프면 연장 힘이 빠지며 자도 기력이 덜 찬다. 집밥·주먹밥으로 채운다', () => {
  const { FOOD, HUNGER } = D;
  const { s, f } = startOn(2);
  const f0 = s.full;
  strike(s, 0.5, f.vein.y0, 1); s.player.cool = 0;
  assert.ok(s.full < f0, '곡괭이질에 배가 꺼진다');
  // 배고프면 같은 곡괭이질에 덜 파인다
  const dig = (full) => { const t = startOn(2); t.s.full = full; const i = S.cellAt(1, t.f.vein.y0); strike(t.s, 1, t.f.vein.y0, 1); return t.f.c[i]; };   // 한 번에 간 금
  assert.ok(dig(0) < dig(80) * 0.85, `${dig(0)} < ${dig(80)}`);
  // 자기 전 배가 고프면 기력이 덜 찬다, 밤새 배가 꺼진다
  s.full = 0; s.stamina = 0; s.money = 1000;
  let r = S.rest(s);
  assert.equal(r.hungry, true);
  assert.equal(s.stamina, Math.round(S.maxStamina(s) * HUNGER.restMin));
  s.full = 50; r = S.rest(s);
  assert.equal(s.full, 50 - HUNGER.night);
  // 집밥
  s.money = FOOD.home.price; s.full = 10;
  assert.ok(S.eatHome(s).ok); assert.equal(s.full, 10 + FOOD.home.full); assert.equal(s.money, 0);
  assert.equal(S.eatHome(s).why, 'money');
  // 주먹밥: 사서 들고 다니다 먹는다
  s.money = 1000; s.rice = 0;
  assert.ok(S.buyRice(s).ok); assert.equal(s.rice, 1);
  s.full = 20; assert.ok(S.eatRice(s).ok); assert.equal(s.full, 20 + FOOD.rice.full); assert.equal(s.rice, 0);
  assert.equal(S.eatRice(s).why, 'none');
  for (let k = 0; k < 10; k++) S.buyRice(s);
  assert.equal(s.rice, HUNGER.carry);
});

// ---- 채석장 ----
function atBed(key, level = 1) {
  const s = S.createState(3);
  s.level = level;
  const st = s.stations.find((q) => q.type === 'bed' && q.key === key);
  s.player.x = st.x - st.r - 0.8; s.player.z = st.z;
  return { s, st };
}
// 홈 따라 곡괭이, 구멍·쐐기는 정 (사람처럼)
function cutBlock(s, power = 0.3) {
  const q = S.digNode(s).face.q, pts = [], b = 0.04;
  for (let x = q.x0 - b; x <= q.x1 + b; x += 0.05) pts.push([x, q.y0 - b]);
  for (let y = q.y0; y <= q.y1; y += 0.05) { pts.push([q.x0 - b, y]); pts.push([q.x1 + b, y]); }
  let last = null, picks = 0, taps = 0;
  for (let k = 0; k < 5000 && s.dig; k++) {
    S.tick(s, 1); s.stamina = Math.max(s.stamina, 50);
    if (q.phase === 'cut') { const [x, y] = pts[k % pts.length]; last = S.digStrike(s, x, y, power); picks++; }
    else if (q.phase === 'drill') { const h = q.holes.find((o) => o.d < D.QUARRY.holeDepth); last = S.digChisel(s, h.x, h.y); taps++; }
    else { const w = q.wedges.reduce((a, o) => (o.k < a.k ? o : a)); last = S.digChisel(s, w.x, w.y); taps++; }
  }
  return { last, picks, taps };
}

test('마을 동쪽 문 밖에 채석장이 있고, 마을에서 걸어서 닿는다', () => {
  const s = S.createState(1);
  const beds = s.stations.filter((q) => q.type === 'bed');
  assert.deepEqual(beds.map((b) => b.key).sort(), ['granite', 'limestone', 'marble']);
  for (const b of beds) assert.ok(b.x > 30, '목책 밖');
  assert.ok(s.stations.some((q) => q.type === 'mason'));
  // 마을 광장에서 채석 면 앞까지 막힘 없이 걸어간다 (동쪽 문)
  s.player.x = 12; s.player.z = 11;
  for (let k = 0; k < 2000 && s.player.x < 40.2; k++) S.move(s, 1, (11 - s.player.z) * 0.5, 0.05);
  assert.ok(s.player.x > 40, `x ${s.player.x}`);
});

test('무른 돌: 곡괭이로 위·양옆 홈을 파고 바닥 쐐기를 고르게 박으면 덩어리가 썰매에 실린다', () => {
  const { s } = atBed('limestone');
  assert.equal(S.beginQuarry(s, 'limestone', 1).type, 'start');
  const q = S.digNode(s).face.q;
  assert.equal(q.phase, 'cut');
  // 정으로는 홈이 안 파인다
  S.tick(s, 1);
  assert.equal(S.digChisel(s, q.x0 - 0.04, q.y0).softHost, true);
  const r = cutBlock(s);
  assert.ok(r.picks >= 30, `곡괭이 ${r.picks}`);
  assert.ok(r.last.split && r.last.done && !s.dig);
  const full = S.blockKg('limestone', 1);
  assert.ok(s.sled && s.sled.held && s.sled.w > full * 0.85 && s.sled.w <= full, `${s.sled.w}/${full}`);
  assert.equal(s.sled.value, Math.round(s.sled.w * D.STONES.limestone.value));
  // 썰매에 돌이 있으면 또 못 뜬다
  assert.equal(S.beginQuarry(s, 'limestone', 0).type, 'sled');
});

test('덩어리 안쪽을 곡괭이로 치면 깨져 가벼워지고, 조준 고리가 미리 붉어진다', () => {
  const { s } = atBed('limestone');
  S.beginQuarry(s, 'limestone', 1);
  const f = S.digNode(s).face, q = f.q, cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2;
  assert.ok(S.chipRisk(f, cx, cy, 0.15) > 0.9);
  assert.equal(S.chipRisk(f, q.x0 - 0.2, q.y0 - 0.2, 0.1), 0);
  S.tick(s, 1);
  const r = S.digStrike(s, cx, cy, 1);
  assert.ok(r.chipped > 0 && q.chips > 0);
});

test('쐐기는 하나만 깊이 박을 수 없다: 고르게 돌아가며 두드려야 한다', () => {
  const { s } = atBed('limestone');
  S.beginQuarry(s, 'limestone', 0);
  const q = S.digNode(s).face.q;
  for (let k = 0; k < 3000 && q.phase === 'cut'; k++) { S.tick(s, 1); s.stamina = 500; const e = k % 3, t = (k * 0.37) % 1; S.digStrike(s, e === 0 ? q.x0 - 0.04 + t * (q.x1 - q.x0 + 0.08) : e === 1 ? q.x0 - 0.04 : q.x1 + 0.04, e === 0 ? q.y0 - 0.04 : q.y0 + t * (q.y1 - q.y0), 0.3); }
  assert.equal(q.phase, 'wedge');
  const w0 = q.wedges[0];
  let tight = false;
  for (let k = 0; k < 20; k++) { S.tick(s, 1); const r = S.digChisel(s, w0.x, w0.y); tight = tight || !!r.tight; }
  assert.ok(tight && w0.k <= D.QUARRY.wedgeLead + 1e-6 && s.dig, `k ${w0.k}`);
});

test('화강암: 정으로 먹줄 점마다 구멍을 뚫고 쐐기를 박아 쪼갠다 (곡괭이는 홈을 못 낸다)', () => {
  const { s } = atBed('granite');
  assert.equal(S.beginQuarry(s, 'granite', 0).type, 'start');
  const q = S.digNode(s).face.q;
  assert.equal(q.phase, 'drill');
  assert.ok(q.holes.length >= 8);
  S.tick(s, 1);
  assert.equal(S.digChisel(s, q.x0 + 0.1, q.y0 + 0.15).miss, true, '구멍 자리가 아니면 안 들어간다');
  const r = cutBlock(s);
  assert.ok(r.taps > 80 && r.taps < 130 && r.picks === 0, `정 ${r.taps}`);
  assert.ok(r.last.split && s.sled && s.sled.stone === 'granite');
});

test('뜰 수 있는 돌·크기: 대리석은 숙련도 5부터, 혼자 끌 수 없는 무게는 못 뜬다', () => {
  assert.equal(S.beginQuarry(atBed('marble', 1).s, 'marble', 0).type, 'skill');
  assert.equal(S.beginQuarry(atBed('marble', 5).s, 'marble', 0).type, 'start');
  assert.equal(S.beginQuarry(atBed('limestone', 1).s, 'limestone', 2).type, 'heavy');
  const t = atBed('limestone', 12).s;
  assert.ok(S.blockKg('limestone', 2) <= S.haulCap(t));
  assert.equal(S.beginQuarry(t, 'limestone', 2).type, 'start');
});

test('썰매: 무거울수록 느리고 걸은 만큼 기력이 든다, 기력이 없으면 안 움직이고 놓았다 다시 잡는다, 석재 마당에서 판다', () => {
  const s = S.createState(1);
  s.player.x = 30; s.player.z = 11;
  s.sled = { stone: 'limestone', size: 1, w: 240, value: 384, x: 31.5, z: 11, held: true };
  assert.ok(S.sledSpeedK(s) < 0.5);
  const x0 = s.player.x, st0 = s.stamina;
  for (let k = 0; k < 40; k++) S.move(s, -1, 0, 0.05);
  const went = x0 - s.player.x;
  assert.ok(went > 0.5 && went < 40 * 0.05 * D.SPEED * 0.5, `걸음 ${went}`);
  assert.ok(Math.abs((st0 - s.stamina) - 240 * D.SLED.perKgM * went) < 0.5, '1m마다 기력');
  assert.ok(Math.hypot(s.sled.x - s.player.x, s.sled.z - s.player.z) <= D.SLED.rope + 1e-3, '밧줄 길이만큼 뒤따른다');
  // 기력이 없으면 꿈쩍 안 한다 → 놓고 맨몸으로 걷는다
  s.stamina = 0.01;
  assert.equal(S.move(s, -1, 0, 0.05), false);
  assert.ok(S.grabSled(s).ok && !s.sled.held);
  assert.equal(S.move(s, -1, 0, 0.05), true);
  s.stamina = 1000;
  assert.ok(S.grabSled(s).ok && s.sled.held);
  // 석재 마당까지 끌고 가야 판다
  assert.equal(S.sellStone(s).why, 'far');
  const m = s.stations.find((q) => q.type === 'mason');
  s.player.x = m.x + 2; s.player.z = m.z; s.sled.x = m.x + 3; s.sled.z = m.z;
  const money = s.money;
  const r = S.sellStone(s);
  assert.ok(r.ok && s.money === money + 384 && !s.sled);
});

test('광산에 내려가면 썰매는 마을에 두고 간다', () => {
  const s = S.createState(1);
  s.sled = { stone: 'granite', size: 0, w: 95, value: 228, x: 20, z: 11, held: true };
  S.enterMine(s, 1);
  assert.equal(s.sled.held, false);
  assert.equal(S.hauling(s), false);
});

test('곡괭이 박자: 잘 먹히는 힘 구간은 초보 70~80% → 숙련 60~90%, 힘은 숙련될수록 빨리 찬다', () => {
  const { DIG, levelBonus } = D;
  assert.deepEqual(levelBonus(1).sweet, [0.7, 0.8]);
  assert.deepEqual(levelBonus(15).sweet, [0.6, 0.9]);
  assert.deepEqual(levelBonus(40).sweet, [0.6, 0.9]);
  const a = levelBonus(1).sweet, m = levelBonus(8).sweet;
  assert.ok(m[0] < a[0] && m[1] > a[1], '중간 숙련은 그 사이');
  assert.ok(levelBonus(1).fill > levelBonus(8).fill && levelBonus(8).fill > levelBonus(15).fill);
  // 가장 빠를 때: 누르는 순간부터 잘 먹히는 구간에 닿는 때 = 곡괭이를 다시 내려칠 수 있는 때 (쉼 없는 박자)
  const L = levelBonus(15);
  assert.ok(Math.abs((L.sweet[0] - DIG.power0) * L.fill - DIG.strikeCool) < 0.01);
  // 초보도 구간에 닿기 전에 곡괭이는 이미 추슬러져 있다 (끊김 없음)
  assert.ok((levelBonus(1).sweet[0] - DIG.power0) * levelBonus(1).fill >= DIG.strikeCool);
  // 시간·기력당 일이 그 숙련도의 구간 안에서 가장 크다. 끝까지 치켜들면 오히려 덜 판다
  for (const lv of [1, 8, 15]) {
    const { sweet, fill } = levelBonus(lv);
    const perSec = (p) => S.pickWork(p, sweet) / Math.max(DIG.strikeCool, (p - DIG.power0) * fill);
    const perSta = (p) => S.pickWork(p, sweet) / (DIG.strikeCost[0] + (DIG.strikeCost[1] - DIG.strikeCost[0]) * p);
    const ps = Array.from({ length: 101 }, (_, i) => i / 100);
    for (const f of [perSec, perSta]) { const b = ps.reduce((x, p) => (f(p) > f(x) ? p : x), 0); assert.ok(b >= sweet[0] - 1e-9 && b <= sweet[1] + 1e-9, `숙련 ${lv}: 최고 ${b}`); }
    assert.ok(perSec((sweet[0] + sweet[1]) / 2) > perSec(1) * 1.3);
  }
  const dig = (p) => { const { s, n } = startOn(); const y = veinY(n.face, 1) + 0.6; let rm = 0; for (let k = 0; k < 6; k++) { rm += strike(s, 1, y, p).removed; s.stamina = 1000; } return rm; };
  assert.ok(dig(0.75) > dig(1), `${dig(0.75)} > ${dig(1)}`);
  assert.equal(S.inSweet(0.75, [0.7, 0.8]), true); assert.equal(S.inSweet(0.65, [0.7, 0.8]), false); assert.equal(S.inSweet(0.65, [0.6, 0.9]), true);
});
