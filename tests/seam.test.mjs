// 광맥 띠: 광석 자리끼리 굴 겉면을 따라 이어지고, 겉모습만 바꾸며(자리·양은 그대로), 굴 그물을 한 조각도 잃지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { genFloor, wallDir, hash } from '../world.mjs';
import { previewFace } from '../sim.mjs';
import { FACE } from '../data.mjs';
import { spotOf, inSpot, seamNet, seamSkin, PORT } from '../seam.mjs';
import { readFileSync } from 'node:fs';

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(new URL('../vendor/three.module.js', import.meta.url).href)}, shortCircuit: true } : n(s, c); }`));
const { buildCave } = await import('../cave.js');

/** 게임과 같은 차례로 한 층의 굴과 띠를 만든다. net()은 자리부터 새로 만든다 (길을 놓으며 자리의 띠 끝 높이가 조금 바뀔 수 있다) */
function dig(seed, floor, fine = 0.2) {
  const f = genFloor(seed, floor); f.nodes.forEach((n, i) => { n.id = 100 + i; n.fl = floor; });
  const marks = () => f.nodes.flatMap((n) => { const d = wallDir(f.map, n); return d ? [spotOf(n, d, previewFace(n))] : []; }), spots = marks();
  const tall = f.stations.filter((q) => q.type === 'up').map((q) => ({ x: q.x, z: q.z, r: 0.75 })), sd = hash(seed, floor), cave = buildCave(f.map, { faces: spots.map(({ x, z, dx, dz }) => ({ x, z, dx, dz })), tall, seed: sd, fine });
  const H = fine, at = new Map(), V = (i, k, j) => { const q = (j * 4096 + i) * 64 + k; let v = at.get(q); if (v === undefined) { const x = i * H - 0.5, z = j * H - 0.5; at.set(q, v = cave.dist(x, z) > 1.1 ? 1 : cave.field(x, k * H - 0.4, z)); } return v; };
  const F = (x, y, z) => { const a = Math.max(0, (x + 0.5) / H), b = Math.max(0, (y + 0.4) / H), c = Math.max(0, (z + 0.5) / H), i = Math.floor(a), k = Math.floor(b), j = Math.floor(c), u = a - i, v = b - k, w = c - j, L = (p, q, t) => p + (q - p) * t; return L(L(L(V(i, k, j), V(i, k + 1, j), v), L(V(i + 1, k, j), V(i + 1, k + 1, j), v), u), L(L(V(i, k, j + 1), V(i, k + 1, j + 1), v), L(V(i + 1, k, j + 1), V(i + 1, k + 1, j + 1), v), u), w); };
  return { f, cave, F, net: () => { const spots = marks(); return { spots, paths: seamNet({ F, w: f.map.w, h: f.map.h, tall }, spots, sd) }; } };
}
const FLOORS = [[77, 1], [78, 3], [79, 5], [80, 8], [81, 12], [83, 18]], made = FLOORS.map(([seed, floor]) => { const m = dig(seed, floor), { spots, paths } = m.net(); return { seed, floor, ...m, spots, paths }; }), nets = made.map((m) => m.paths);

test('광맥 띠: 같은 씨앗이면 같은 띠가 나고, 광석 자리와 막장은 그대로다', () => {
  made.forEach((m) => { assert.deepEqual(m.net().paths, m.paths); });
  const a = genFloor(77, 1), b = genFloor(77, 1), n = { ...a.nodes[0], id: 7, fl: 1 }, was = structuredClone(previewFace(n)); spotOf(n, wallDir(a.map, n), previewFace(n)); assert.deepEqual(a, b); assert.deepEqual(previewFace(n), was);
});

test('광맥 띠: 같은 광석 자리는 모두 띠로 이어진다 (길이 막힌 자리만 빼고)', () => {
  let all = 0, cut = 0;
  made.forEach(({ spots, floor }, i) => {
    const net = nets[i];
    for (const type of new Set(spots.map((q) => q.type))) {
      const L = spots.filter((q) => q.type === type), up = new Map(L.map((q) => [q.id, q.id])), top = (v) => (up.get(v) === v ? v : top(up.get(v)));
      // 바로 붙은 자리는 막장이 겹쳐 한 줄이다. 가지(from 없음)는 같은 광석의 다른 띠에서 갈라져 나온 것
      for (const p of L) for (const q of L) if (Math.hypot(p.x - q.x, p.z - q.z) < 1.45 && p.dx === q.dx && p.dz === q.dz) up.set(top(p.id), top(q.id));
      const P = net.filter((p) => p.type === type && p.to != null); let trunk = null; for (const p of P) { if (p.from != null) { up.set(top(p.from), top(p.to)); trunk ??= p.to; } else { assert.ok(trunk != null, '가지가 줄기보다 먼저 났다'); up.set(top(p.to), top(trunk)); } }
      const groups = new Set(L.map((q) => top(q.id))).size; all += L.length; cut += groups - 1; assert.ok(groups <= Math.max(1, Math.ceil(L.length / 3)), `${floor}층 ${type}: ${L.length}자리가 ${groups}무리로 끊겼다`);
    }
  });
  assert.ok(cut <= all * 0.08, `이어지지 않은 자리가 많다: ${cut}/${all}`);
});

test('광맥 띠: 굴 겉에 붙어 가고, 바닥에 묻히거나 다른 막장을 덮거나 허공을 건너지 않는다', () => {
  made.forEach(({ spots, F, floor }, i) => {
    let n = 0, off = 0, hop = 0; for (const p of nets[i]) {
      const m = p.w.length; assert.equal(p.p.length, m * 3); assert.equal(p.n.length, m * 3); assert.ok(p.p.every(Number.isFinite) && p.w.every((w) => w >= 0 && w < 0.12));
      for (let k = 3; k < m - 3; k++) {
        const [x, y, z] = p.p.slice(k * 3, k * 3 + 3); n++; assert.ok(y > 0.24, `${floor}층: 띠가 바닥에 묻혔다 ${y}`); if (Math.abs(F(x, y, z)) > 0.08) off++;
        if (Math.hypot(x - p.p[k * 3 - 3], y - p.p[k * 3 - 2], z - p.p[k * 3 - 1]) > 0.35) hop++; for (const q of spots) if (q.id !== p.from && q.id !== p.to && k > 8 && k < m - 8) assert.ok(!inSpot(q, x, y, z, -0.18), `${floor}층: 띠가 다른 막장을 가로지른다`);
      }
    }
    assert.ok(off < n * 0.01, `${floor}층: 겉에서 뜬 점 ${off}/${n}`); assert.ok(hop <= 1, `${floor}층: 건너뛴 데 ${hop}`);
    // 자리에서 나서는 머리도 벽 속에 묻히지 않는다 (뾰족한 모서리에 붙은 자리에서 띠가 끊겨 보이던 문제)
    for (const p of nets[i]) for (const [id, a, b] of [[p.from, 0, 4], [p.to, p.w.length - 4, p.w.length]]) if (id != null) for (let k = a; k < b; k++) assert.ok(F(...p.p.slice(k * 3, k * 3 + 3)) < 0.12, `${floor}층 ${id}: 띠의 시작이 벽 속에 묻혔다`);
  });
});

test('광맥 띠: 막장의 띠와 높이·굵기가 맞물리며 나선다', () => {
  const D = []; for (const { spots, paths } of made) {
    const by = new Map(spots.map((q) => [q.id, q])); for (const p of paths) for (const [id, k, one] of [[p.from, 0, 1], [p.to, p.w.length - 1, -1]]) {
      if (id == null) continue; const q = by.get(id), at = (i) => { const x = p.p[i * 3] - q.x, z = p.p[i * 3 + 2] - q.z; return x * q.tx + z * q.tz; }, al = at(k), e = q.ends[al > 0 ? 1 : 0];
      assert.ok(Math.abs(Math.abs(al) - (PORT - 0.14)) < 0.03, `나서는 자리 ${al}`); assert.ok(e.on && Math.abs(p.p[k * 3 + 1] - e.at(Math.abs(al))) < 0.01, '나서는 높이'); assert.ok(Math.abs(p.w[k] - e.wide(Math.abs(al))) < 0.004, '나서는 굵기');
      for (let n = 1; n < 4; n++) { const i = k + one * n, a = Math.abs(at(i)); if (a < 0.95) D.push(Math.abs(p.p[i * 3 + 1] - e.at(a))); }      // 면이 끝나는 데까지 함께 간다
    }
    for (const q of spots) for (const e of q.ends) assert.ok(e.y >= 0.42 && e.y <= 1.08 && e.w * 2 < FACE.h * 0.42 * 0.12, '띠는 광석 자리보다 가늘다');
  }
  D.sort((a, b) => a - b); assert.ok(D[Math.floor(D.length * 0.9)] < 0.04, `이음매가 어긋난다: ${D[Math.floor(D.length * 0.9)]}`);
});

test('광맥 띠: 굴 그물의 세모를 한 조각도 잃거나 겹치지 않고, 띠가 없는 데 줄이 서지 않는다', () => {
  let cross = 0; made.forEach(({ cave, floor, paths }) => {
    const P = cave.geo.attributes.position.array, I = cave.geo.index.array, { rest, bands } = seamSkin({ P, N: cave.geo.attributes.normal.array, I }, paths), key = (a, b, c) => `${a},${b},${c}`, left = new Set(); for (let t = 0; t < I.length; t += 3) left.add(key(I[t], I[t + 1], I[t + 2]));
    const under = new Map(), take = (k) => assert.ok(left.delete(k), '세모가 겹치거나 없던 것이다'); for (let t = 0; t < rest.length; t += 3) take(key(rest[t], rest[t + 1], rest[t + 2]));
    let ghost = 0; for (const b of [...bands].sort((p, q) => p.over - q.over)) {
      assert.equal(b.a.length, b.id.length * 4); assert.equal(b.b.length, b.id.length * 4); assert.equal(b.k.length, b.id.length * 2); assert.ok(b.a.every(Number.isFinite) && b.b.every(Number.isFinite) && b.k.every((k) => k >= 0 && k <= 1));
      for (let t = 0; t < b.index.length; t += 3) {
        const T = [b.index[t], b.index[t + 1], b.index[t + 2]], e = T.map((v) => b.id[v]), k = key(...e), d = T.map((v) => b.a[v * 4]), long = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([p, q]) => Math.hypot(P[e[p] * 3] - P[e[q] * 3], P[e[p] * 3 + 1] - P[e[q] * 3 + 1], P[e[p] * 3 + 2] - P[e[q] * 3 + 2]))) / 0.42;
        // 두 광석의 띠가 엇갈리는 세모는 아래 띠에 한 번, 위에 덧그리는 띠(over)에 한 번 더 든다
        if (b.over) { cross++; assert.ok(under.has(k) && under.get(k) !== b.type, '덧그리는 띠 밑에 다른 광석의 띠가 없다'); } else { take(k); under.set(k, b.type); }
        if (Math.min(...d) < 0 && Math.max(...d) > 0 && Math.max(...d) - Math.min(...d) > long * 1.3) ghost++;
      }
    }
    assert.equal(left.size, 0); assert.ok(ghost <= 12, `${floor}층: 헛줄 ${ghost}`); assert.ok(bands.length > 0);
  });
  assert.ok(cross > 0, '엇갈리는 데가 한 곳도 없다');
});

test('광맥 띠: 굴을 지을 때 벽과 띠를 합치면 처음 굴 그대로다 (띠가 없는 층도 된다)', () => {
  const m = made[0], count = (g) => g.index.count / 3, faces = m.spots.map(({ x, z, dx, dz }) => ({ x, z, dx, dz })), plain = buildCave(m.f.map, { faces, seed: 5 }), full = buildCave(m.f.map, { faces: dig(77, 1).net().spots, seed: 5 });
  assert.deepEqual(plain.bands, []); assert.equal(count(plain.geo), count(full.geo) + full.bands.filter((b) => !b.over).reduce((n, b) => n + count(b.geo), 0));
  for (const b of full.bands) for (const k of ['position', 'normal', 'color', 'aBa', 'aBb', 'aBk']) assert.ok(b.geo.attributes[k] && b.geo.attributes[k].count === b.geo.attributes.position.count, k);
  // 면 셰이더와 띠의 식이 같은 상수를 쓴다
  const look = readFileSync(new URL('../veinlook.js', import.meta.url), 'utf8'); assert.ok(look.includes("from './seam.mjs'") && look.includes('RUN.toFixed'), '면 셰이더가 RUN을 따로 적었다');
});
