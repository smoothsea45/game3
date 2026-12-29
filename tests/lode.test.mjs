// 채광 시험판의 규칙 (lode.mjs): 겨눔과 힘, 미리 정해진 광맥, 트인 옆면, 석영 틈과 결정
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../lode.mjs';

const roll = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, sum = (v) => v.reduce((a, b) => a + b, 0), avg = (v) => sum(v) / v.length, copy = (L) => JSON.parse(JSON.stringify(L));
const KIND = ['copper', 'quartz'];
/** 아무 데나 n번 */
function beat(L, n, seed = 5, p = null) { const r = roll(seed), out = []; for (let i = 0; i < n; i++) out.push(R.strike(L, 0.4 + r() * 1.6, 0.3 + r() * 0.9, p ?? 0.35 + r() * 0.65)); return out; }
/** 석영 띠가 굵은 데를 틈이 트일 때까지 */
function open(L, p = 0.7) { const Q = R.veinOf(L).cleft; for (let n = 0; n < 60; n++) { if (L.crystals.some((c) => R.seenCrystal(L, c))) return n; const a = n * 2.4, q = Math.min(0.06, n * 0.004); R.strike(L, Q.x + Math.cos(a) * q * 1.6, Q.y + Math.sin(a) * q * 0.8, p); } return 60; }

test('같은 씨앗은 같은 막장이고, 같은 자리를 같은 힘으로 치면 같은 결과다', () => {
  for (const kind of KIND) {
    const a = R.newFace(kind, 21), b = R.newFace(kind, 21), c = R.newFace(kind, 22); beat(a, 12); beat(b, 12); beat(c, 12);
    assert.deepEqual(copy(a), copy(b)); assert.notDeepEqual(copy(a).gone, copy(c).gone);
  }
});

test('든 양은 처음부터 정해져 있다: 치는 순서와 힘이 바꾸지 않는다', () => {
  const a = R.newFace('copper', 8), b = R.newFace('copper', 8); beat(a, 60, 5, 0.4); beat(b, 25, 99, 1); let n = 0;
  for (const key in a.gone) if (b.gone[key]) { const k = Math.floor(key / 1e6), i = Math.floor((key % 1e6) / 1000) - 100, j = (key % 1000) - 100, p = R.cellOf(a, k, i, j), q = R.cellOf(b, k, i, j); assert.equal(p.min, q.min); assert.equal(p.kg, q.kg); n++; }
  assert.ok(n > 20, `함께 떨어진 칸 ${n}`);
  for (const [L, out] of [[a, null], [R.newFace('copper', 3), 30]]) { const r = out ? beat(L, out) : null; if (r) { assert.ok(Math.abs(sum(r.map((q) => q.kg)) - L.heap.kg) < 1e-6); assert.ok(Math.abs(sum(r.flatMap((q) => q.chunks.flatMap((h) => h.cells.map((c) => c.min)))) - L.heap.min) < 1e-6); } }
});

test('보이는 띠가 곧 든 양이다: 띠가 지나지 않는 칸에는 구리가 없고, 굵게 지나는 칸에 많다', () => {
  const L = R.newFace('copper', 11); let dry = 0, wet = 0;
  for (let k = 0; k < R.N; k++) for (let i = 2; i < R.W / R.G[k] - 2; i += 2) for (let j = 1; j < R.H / R.G[k] - 1; j++) {
    const c = R.cellOf(L, k, i, j); let f = 0, n = 0; for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) for (let q = 0; q < 3; q++) { const u = (a + 0.5) / 7 * 2 - 1, v = (b + 0.5) / 7 * 2 - 1; n++; if (R.bandAt(L, c.x + u * 0.03, c.y + v * 0.03, R.Z[k] + c.t * (q + 0.5) / 3) > 0) f++; }
    if (f / n > 0.6) { wet++; assert.ok(c.min / c.kg > 0.03, `띠가 덮은 칸 ${c.min / c.kg}`); }
    let near = false; for (const p of [...c.poly, [c.x, c.y]]) for (let q = 0; q <= 4; q++) if (R.bandAt(L, p[0], p[1], R.Z[k] + c.t * q / 4) > -0.05) near = true; if (!near) { dry++; assert.equal(c.min, 0); }
  }
  assert.ok(wet > 15 && dry > 100, `${wet} ${dry}`);
});

test('띠는 깊이마다 달라진다: 겉에서 가늘던 데가 속에서 굵어지고, 끊긴 데도 있다', () => {
  for (let s = 1; s <= 12; s++) { const L = R.newFace('copper', s), m = R.veinOf(L).map, at = (i, j) => m[(j * R.NX + i) * 4 + 1]; let swell = 0, cut = 0; for (let i = 0; i < R.NX; i++) { let top = 0; for (let j = 8; j < R.NZ - 5; j++) top = Math.max(top, at(i, j)); if (top > at(i, 0) + 0.02) swell++; if (at(i, 0) < 0.004) cut++; } assert.ok(swell > R.NX * 0.15 && cut < R.NX * 0.5, `씨앗 ${s}: ${swell} ${cut}`); assert.ok(R.veinOf(L).fault); }
});

test('약하게 치면 좁게, 세게 치면 넓고 깊게 떨어진다', () => {
  const P = [0.35, 0.5, 0.7, 0.85, 1], kg = P.map(() => []), wide = P.map(() => []);
  for (let s = 1; s <= 8; s++) P.forEach((p, i) => { for (const [x, y] of [[0.5, 0.5], [1.2, 0.9], [1.9, 0.6]]) { const r = R.strike(R.newFace('copper', s), x, y, p); kg[i].push(r.kg); wide[i].push(sum(r.chunks.map((h) => h.cells.length))); } });
  for (let i = 1; i < P.length; i++) { assert.ok(avg(kg[i]) > avg(kg[i - 1]) * 1.5, kg.map((v) => avg(v).toFixed(2)).join(' ')); assert.ok(R.blow(P[i]).R > R.blow(P[i - 1]).R); }
  // 타고난 금으로 이미 들뜬 덩어리는 약하게 쳐도 통째로 떨어질 수 있다. 드물어야 한다
  assert.ok(wide[0].filter((n) => n <= 2).length >= wide[0].length * 0.9, `약한 타격이 떨군 칸 ${wide[0]}`); assert.ok(avg(wide[4]) > 20);
});

test('맞는 자리는 놓을 때 보인 자리다: 숨은 오차가 없고, 떨림은 되돌려 겨눌 수 있을 만큼 느리다', () => {
  const r = R.strike(R.newFace('copper', 4), 1.234, 0.654, 0.8); assert.equal(r.x, 1.234); assert.equal(r.y, 0.654); assert.equal(r.R, R.blow(0.8).R);
  const far = (h, p) => { let m = 0, v = 0, o = null; for (let t = 0; t < 40; t += 1 / 60) { const w = R.wobble(h, p, t), d = Math.hypot(...w); m = Math.max(m, d); if (o) v = Math.max(v, Math.hypot(w[0] - o[0], w[1] - o[1]) * 60); o = w; } return [m, v]; }, { novice, master } = R.HANDS;
  const of = (h, p) => far(h, p)[0] / R.blow(p).R;      // 고리 반지름에 견준 떨림
  assert.ok(far(novice, 0.35)[0] < 0.01, '초보도 약한 타격은 바르다'); assert.ok(of(novice, 1) > 0.4 && of(novice, 1) < 0.8, `초보의 센 타격은 흔들리되 고리 안이다 ${of(novice, 1)}`); assert.ok(of(master, 1) < 0.16, `숙련자는 끝까지 실어도 거의 안 흔들린다 ${of(master, 1)}`); assert.ok(far(novice, 1)[1] < 1.35 / 2, `가장 빠른 떨림 ${far(novice, 1)[1]}: 막대를 끝까지 민 빠르기(초당 1.35m)의 절반 아래`);
});

test('숙련은 떨림과 빠르기만 바꾼다', () => {
  const { novice, master } = R.HANDS; assert.deepEqual(Object.keys(novice).sort(), ['cool', 'fill', 'name', 'sway', 'tap']); for (const k of ['cool', 'fill', 'sway', 'tap']) assert.ok(master[k] < novice[k]);
  assert.equal(R.powerAt(novice, 9), 1); assert.ok(R.powerAt(master, 0.8) > R.powerAt(novice, 0.8)); assert.ok(R.powerAt(novice, 0.2) < R.PICK.least, '잠깐 스친 것은 치지 않는다');
});

test('트인 옆면 곁을 치면 성한 면보다 더 많이 떨어진다', () => {
  const a = [], b = []; for (let s = 1; s <= 14; s++) for (const [x, y] of [[0.7, 0.6], [1.5, 0.8]]) { a.push(R.strike(R.newFace('copper', s), x, y, 0.45).kg); const L = R.newFace('copper', s); R.strike(L, x + 0.19, y, 0.8); if (!R.layerAt(L, x, y)) b.push(R.strike(L, x, y, 0.45).kg); }
  assert.ok(b.length > 15 && avg(b) > avg(a) * 1.35, `${avg(a).toFixed(2)} → ${avg(b).toFixed(2)}`);
});

test('한자리를 거푸 치면 끝내 떨어진다 (약한 타격도, 정도, 반쯤 덮인 돌도)', () => {
  for (const kind of KIND) for (let s = 1; s <= 5; s++) {
    const L = R.newFace(kind, s); beat(L, 10, s + 3, 0.7);
    for (const [x, y] of [[0.6, 0.5], [1.2, 0.75], [1.8, 1.0]]) { if (R.openAt(L, x, y)) continue; let k0 = R.layerAt(L, x, y), n = 0; while (R.layerAt(L, x, y) === k0 && n < 40) { R.strike(L, x, y, 0.35); n++; } assert.ok(n <= 24, `${kind}${s} 약한 타격 ${n}번`); if (R.openAt(L, x, y) || R.layerAt(L, x, y) > 4) continue; k0 = R.layerAt(L, x, y); n = 0; while (R.layerAt(L, x, y) === k0 && n < 80) { R.tap(L, x, y); n++; } assert.ok(n <= 45, `${kind}${s} 정 ${n}번`); }
  }
});

test('하루 타격이 절반이 되게 한 번이 무겁다 (지금 광산의 초보는 한 번에 2.26kg)', () => {
  let kg = 0, n = 0; for (let s = 1; s <= 6; s++) { const L = R.newFace('copper', s), r = roll(s * 9); for (let i = 0; i < 24; i++) { kg += R.strike(L, 0.4 + (i % 8) * 0.22 + r() * 0.05, 0.42 + Math.floor(i / 8) * 0.28 + r() * 0.05, 0.85).kg; n++; } } assert.ok(kg / n > 2.26 * 2, `${(kg / n).toFixed(2)}kg`);
});

test('떠 있는 돌이 남지 않는다: 옆과 밑이 다 빠진 칸은 없다', () => {
  for (const kind of KIND) for (let s = 1; s <= 4; s++) { const L = R.newFace(kind, s); beat(L, 45, s * 7); let n = 0; for (let k = 0; k < R.N - 1; k++) for (let i = 1; i < R.W / R.G[k] - 1; i++) for (let j = 1; j < R.H / R.G[k] - 1; j++) { if (R.isGone(L, k, i, j)) continue; const c = R.cellOf(L, k, i, j); if (c.nb.some((e) => !R.isGone(L, k, e.i, e.j))) continue; if ([[c.x, c.y], ...c.poly.map((p) => [c.x + (p[0] - c.x) * 0.7, c.y + (p[1] - c.y) * 0.7])].every(([x, y]) => { const q = R.cellAt(L, x, y, k + 1); return R.isGone(L, k + 1, q.i, q.j); })) n++; } assert.equal(n, 0, `${kind}${s}`); }
});

test('석영: 어느 막장이나 결정 열둘이 틈 안에 숨어 있고, 보이기 전에는 다치지 않는다', () => {
  for (let s = 1; s <= 24; s++) {
    const L = R.newFace('quartz', s); assert.equal(L.crystals.length, 12, `씨앗 ${s}`); assert.ok(L.crystals.filter((c) => c.len >= 0.11).length >= 4); assert.ok(!L.crystals.some((c) => R.seenCrystal(L, c)));
    let n = 0; const Q = R.veinOf(L).cleft; for (; n < 60; n++) { const was = L.crystals.map((c) => R.seenCrystal(L, c)); if (was.some((v) => v)) break; const a = n * 2.4, q = Math.min(0.06, n * 0.004), r = R.strike(L, Q.x + Math.cos(a) * q * 1.6, Q.y + Math.sin(a) * q * 0.8, 0.8); for (const e of r.crystals) assert.ok(was[e.i] || e.type === 'free', `씨앗 ${s} ${n}번째 ${e.type}`); }
    assert.ok(n >= 1 && n <= 30, `씨앗 ${s}: ${n}번 만에 보였다`); assert.ok(L.crystals.every((c) => c.st !== 2 && !c.crack));
  }
});

test('석영: 정은 밑동을 떼고, 곡괭이는 깨뜨리고, 정으로 몸통을 치면 금이 간다', () => {
  let freed = 0; for (let s = 1; s <= 8; s++) {
    const L = R.newFace('quartz', s); open(L); const i = L.crystals.findIndex((c) => R.seenCrystal(L, c)), c = L.crystals[i], M = copy(L), B = copy(L);
    // 덮은 바위를 치우고 밑동을 돌아가며
    let n = 0; while (c.st === 0 && n < 130) { const foot = R.openAt(L, c.x, c.y), a = n * 1.9; R.tap(L, foot ? c.x + Math.cos(a) * c.r * 1.15 : c.x, foot ? c.y + Math.sin(a) * c.r * 1.15 : c.y); n++; } assert.equal(c.st, 1, `씨앗 ${s}: 정 ${n}번`); assert.equal(c.crack, 0); freed++; assert.equal(R.heapOf(L).whole.length, L.crystals.filter((q) => q.st === 1).length);
    // 곡괭이로 결정 위를
    const m = M.crystals[i], tip = [m.x + m.ax * m.len, m.y + m.ay * m.len], hitAt = [0, 0.5, 1].map((u) => [m.x + m.ax * m.len * u, m.y + m.ay * m.len * u]).find(([x, y]) => R.openAt(M, x, y)) || tip, r = R.strike(M, hitAt[0], hitAt[1], 0.8); assert.ok(r.crystals.some((e) => e.i === i && e.type === 'broke'), `씨앗 ${s}`); assert.equal(M.crystals[i].st, 2); assert.ok(Math.abs(R.heapOf(M).shard - sum(M.crystals.filter((q) => q.st === 2).map((q) => q.kg))) < 1e-9, '깨진 조각도 남는다');
    // 정으로 끝을
    const b = B.crystals[i]; if (R.openAt(B, b.x + b.ax * b.len * 0.85, b.y + b.ay * b.len * 0.85) && Math.hypot(b.ax, b.ay) * b.len * 0.85 > b.r * 2) { const q = R.tap(B, b.x + b.ax * b.len * 0.85, b.y + b.ay * b.len * 0.85); if (q.crystals.some((e) => e.i === i)) assert.ok(b.crack > 0, `씨앗 ${s}`); }
  }
  assert.equal(freed, 8);
});

test('뗀 결정은 뗀 차례대로 자리를 받는다: 깔개에서 겹치지 않는다', () => {
  let most = 0; for (let s = 1; s <= 6; s++) { const L = R.newFace('quartz', s); open(L); for (const i of [...L.crystals.keys()].reverse()) { const c = L.crystals[i]; for (let n = 0; n < 90 && !c.st && R.seenCrystal(L, c); n++) { const a = n * 1.9, foot = R.openAt(L, c.x, c.y); R.tap(L, foot ? c.x + Math.cos(a) * c.r * 1.15 : c.x, foot ? c.y + Math.sin(a) * c.r * 1.15 : c.y); } } const got = L.crystals.filter((c) => c.st === 1), no = got.map((c) => c.no).sort((a, b) => a - b); assert.deepEqual(no, got.map((_, i) => i)); most = Math.max(most, got.length); } assert.ok(most >= 4, `가장 많이 뗀 것 ${most}`);
});

test('떠났다 돌아와도 그대로다: 상태는 JSON으로 온전히 남는다', () => {
  for (const kind of KIND) { const L = R.newFace(kind, 17); beat(L, 15); const M = copy(L); assert.deepEqual(copy(L), M); const a = beat(L, 8, 31), b = beat(M, 8, 31); assert.deepEqual(a.map((r) => [r.kg, r.loose, r.chunks.length]), b.map((r) => [r.kg, r.loose, r.chunks.length])); assert.deepEqual(copy(L), copy(M)); }
});

test('광석 막장의 셈이 가볍다: 빠른 칸 찾기가 해시로 찾은 것과 같다', () => {
  const L = R.newFace('copper', 77), r = roll(9); for (let n = 0; n < 4000; n++) { const x = -0.1 + r() * 2.6, y = -0.1 + r() * 1.7, k = Math.floor(r() * R.N), c = { ...R.cellAt(L, x, y, k) }; let d = 9, bi = 0, bj = 0; const g = R.G[k]; for (let j = Math.floor(y / g) - 1; j <= Math.floor(y / g) + 1; j++) for (let i = Math.floor(x / g) - 1; i <= Math.floor(x / g) + 1; i++) { const [a, b] = R.seedAt(L.seed, k, i, j), q = (a - x) ** 2 + (b - y) ** 2; if (q < d) { d = q; bi = i; bj = j; } } assert.deepEqual([c.i, c.j], [bi, bj]); }
});
