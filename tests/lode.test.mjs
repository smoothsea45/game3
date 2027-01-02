// 채광 시험판의 규칙 (lode.mjs): 모난 덩어리, 겨눔과 힘, 미리 정해진 광맥, 트인 옆면, 큰 바위, 석영 틈과 결정. 떨어진 돌의 움직임 (tumble.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../lode.mjs';
import { hullOf, newBody, stepBody, spin } from '../tumble.mjs';

const roll = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, sum = (v) => v.reduce((a, b) => a + b, 0), avg = (v) => sum(v) / v.length, copy = (L) => JSON.parse(JSON.stringify(L));
const KIND = ['copper', 'quartz'];
/** 같은 막장을 처음 상태로 (칸의 모양은 씨앗에서 나와 그대로라 다시 셈하지 않는다) */
const fresh = (L) => Object.assign(L, R.newFace(L.kind, L.seed));
/** 아무 데나 n번 */
function beat(L, n, seed = 5, p = null) { const r = roll(seed), out = []; for (let i = 0; i < n; i++) out.push(R.strike(L, 0.4 + r() * 1.6, 0.3 + r() * 0.9, p ?? 0.35 + r() * 0.65)); return out; }
/** 사람처럼 n번: 한 곳 둘레에서 튀어나온 데를 골라 치다가 열두 번이면 옆으로 옮긴다 */
function dig(L, n, seed = 5, p = 1) {
  const r = roll(seed * 13 + 5), out = []; let c = [1.2 + (r() - 0.5) * 0.3, 0.75 + (r() - 0.5) * 0.3];
  for (let i = 0; i < n; i++) { if (i && i % 12 === 0) c = [Math.min(1.9, Math.max(0.5, c[0] + (r() - 0.5) * 0.7)), 0.45 + r() * 0.6]; let b = null, bv = 9; for (let k = 0; k < 8; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.20, x = c[0] + Math.cos(a) * d, y = c[1] + Math.sin(a) * d, q = R.topAt(L, x, y).d; if (q < bv) { bv = q; b = [x, y]; } } out.push(R.strike(L, ...b, p)); } return out;
}
/** 겉에 드러난 큰 바위 하나를 고른다 → [x, y, 지금 상태] */
function rock(L, least = 14) { for (let y = 0.35; y < 1.2; y += 0.06) for (let x = 0.6; x < 1.8; x += 0.06) { const b = R.rockOf(L, x, y); if (b && b.kg >= least && b.cover < 0.3) return [x, y, b]; } return null; }
/** 그 바위의 아직 남은 칸이 겉에 보이는 자리 (처음 고른 자리의 칸이 떨어져 나갔으면 다른 데를 찾는다) */
function onRock(L, [x, y, b]) { const own = new Set(b.list.map((c) => c.id)); if (own.has(R.topAt(L, x, y).id)) return [x, y]; for (const c of b.list) for (const f of c.F) if (R.topAt(L, f.x, f.y).id === c.id) return [f.x, f.y]; return null; }
const joined = (h) => { const own = new Map(h.cells.map((c) => [c.id, c])), q = [h.cells[0]]; own.delete(q[0].id); for (let i = 0; i < q.length; i++) for (const f of q[i].F) if (own.has(f.nb)) { q.push(own.get(f.nb)); own.delete(f.nb); } return own.size === 0; };
const seen = (L) => L.crystals.filter((c) => c.st === 0 && R.seenCrystal(L, c)), body = (c, u = 0.5) => [c.x + c.ax * c.len * u, c.y + c.ay * c.len * u];
/** 깨진 결정에서 나온 조각의 무게 (밑동이 벽에 남아 있으면 그만큼 뺀다) */
const shards = (L) => sum(L.crystals.map((c) => (c.st === 3 ? c.kg : c.st === 2 ? c.kg * (1 - R.STUB) : 0)));
/** 틈 앞에서 아직 막힌 자리 */
function shut(L, r) { const Q = R.veinOf(L).cleft; let best = null, bv = 9; for (let k = 0; k < 40; k++) { const a = r() * 6.283, q = Math.sqrt(r()) * 0.75, x = Q.x + Q.a * q * Math.cos(a), y = Q.y + Q.tilt * Q.a * q * Math.cos(a) + Q.b * q * Math.sin(a), t = R.topAt(L, x, y); if (t.open || t.d > Q.z) continue; const v = q - t.d * 3; if (v < bv) { bv = v; best = [x, y]; } } return best; }
/** 석영 띠가 굵은 데를 결정이 보일 때까지 곡괭이로 */
function open(L, p = 0.7) { const r = roll(L.seed + 3); let n = 0; while (n < 40 && !seen(L).length) { const a = shut(L, r); if (!a) break; R.strike(L, ...a, p); n++; } return n; }
/** 돌의 생김새: 캘리퍼스로 재듯 가장 짧은 폭과 가장 긴 길이의 비 */
function flat(P) { let lo = 9, hi = 0; for (let i = 0; i < 120; i++) { const z = (i + 0.5) / 120, r = Math.sqrt(1 - z * z), a = i * 2.399963, x = r * Math.cos(a), y = r * Math.sin(a); let m = 9, M = -9; for (const p of P) { const t = p[0] * x + p[1] * y + p[2] * z; m = Math.min(m, t); M = Math.max(M, t); } lo = Math.min(lo, M - m); hi = Math.max(hi, M - m); } return lo / hi; }
const points = (h) => h.cells.flatMap((c) => c.F.flatMap((f) => f.P));

test('같은 씨앗은 같은 막장이고, 같은 자리를 같은 힘으로 치면 같은 결과다', () => {
  for (const kind of KIND) {
    const a = R.newFace(kind, 21), b = R.newFace(kind, 21), c = R.newFace(kind, 22); beat(a, 10); while (!R.warm(b, 1.2, 0.7, 0.2, 9)); beat(b, 10); beat(c, 10);      // 미리 데워 두어도 결과는 같다
    assert.deepEqual(copy(a), copy(b)); assert.notDeepEqual(copy(a).gone, copy(c).gone);
  }
});

test('바위는 빈틈없이 칸으로 나뉜다: 맞닿은 면이 서로 같고, 어느 자리나 제 칸 안에 있다', () => {
  for (const kind of KIND) {
    const L = R.newFace(kind, 6), r = roll(4), ids = new Set(); for (let i = 0; i < 260; i++) { const p = [r() * R.W, r() * R.H, r() * R.DM], id = R.cellAt(L, ...R.bent(L, p)); ids.add(id); assert.ok(R.cellOf(L, id).H.every((h) => p[0] * h[0] + p[1] * h[1] + p[2] * h[2] - h[3] < 0.001), `${p} → 칸 ${id}`); }
    for (const id of ids) { const c = R.cellOf(L, id), n = [0, 0, 0]; for (const f of c.F) { for (let k = 0; k < 3; k++) n[k] += f.n[k] * f.a; if (f.nb < 0) continue; const o = R.cellOf(L, f.nb).F.find((e) => e.nb === id); assert.ok(o, `칸 ${id}와 ${f.nb}`); assert.ok(Math.abs(o.a - f.a) < 2e-6); } assert.ok(Math.hypot(...n) < 1e-5, `칸 ${id}의 겉이 닫혔다 ${Math.hypot(...n)}`); assert.ok(c.vol > 0 && (c.kg > 0 || c.solid === 0), '빈 틈 속이 아니면 무게가 있다'); }
  }
});

test('든 양은 처음부터 정해져 있다: 치는 순서와 힘이 바꾸지 않는다', () => {
  const a = R.newFace('copper', 8), b = R.newFace('copper', 8), ra = dig(a, 40, 5, 0.75); dig(b, 24, 5, 1); let n = 0;
  for (const key in a.gone) if (b.gone[key]) { const p = R.cellOf(a, +key), q = R.cellOf(b, +key); assert.equal(p.min, q.min); assert.equal(p.kg, q.kg); n++; } assert.ok(n > 20, `함께 떨어진 칸 ${n}`);
  assert.ok(Math.abs(sum(ra.map((q) => q.kg)) - a.heap.kg) < 1e-6); assert.ok(Math.abs(sum(ra.flatMap((q) => q.chunks.flatMap((h) => h.cells.map((c) => c.min)))) - a.heap.min) < 1e-6);
  const once = ra.flatMap((q) => q.chunks.flatMap((h) => h.cells.map((c) => c.id))); assert.equal(new Set(once).size, once.length, '한 칸은 한 번만 떨어진다'); assert.equal(once.length, Object.keys(a.gone).length);
});

test('보이는 띠가 곧 든 양이다: 띠가 지나지 않는 칸에는 구리가 없고, 굵게 지나는 칸에 많다', () => {
  const L = R.newFace('copper', 11), r = roll(2), ids = new Set(); let dry = 0, wet = 0; for (let i = 0; i < 700; i++) ids.add(R.cellAt(L, 0.1 + r() * 2.2, 0.45 + r() * 0.6, r() * 0.4));
  for (const id of ids) { const c = R.cellOf(L, id), lo = [9, 9, 9], hi = [-9, -9, -9]; for (const f of c.F) for (const p of f.P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } let n = 0, on = 0, near = false; for (let i = 0; i < 220; i++) { const p = [0, 1, 2].map((k) => lo[k] + (hi[k] - lo[k]) * r()); if (!R.inCell(c, ...p)) continue; const v = R.bandAt(L, ...p); n++; if (v > 0) on++; if (v > -0.12) near = true; } if (n < 40) continue; if (on / n > 0.6) { wet++; assert.ok(c.min / c.kg > 0.03, `띠가 덮은 칸 ${id}: ${c.min / c.kg}`); } if (!near) { dry++; assert.ok(c.min < 0.004, `띠에서 먼 칸 ${id}: ${c.min}`); } }
  assert.ok(wet > 15 && dry > 100, `${wet} ${dry}`);
});

test('띠는 깊이마다 달라진다: 겉에서 가늘던 데가 속에서 굵어지고, 끊긴 데도 있다', () => {
  for (let s = 1; s <= 12; s++) { const L = R.newFace('copper', s), m = R.veinOf(L).map, at = (i, j) => m[(j * R.NX + i) * 4 + 1]; let swell = 0, cut = 0; for (let i = 0; i < R.NX; i++) { let top = 0; for (let j = 8; j < R.NZ - 5; j++) top = Math.max(top, at(i, j)); if (top > at(i, 0) + 0.02) swell++; if (at(i, 0) < 0.004) cut++; } assert.ok(swell > R.NX * 0.15 && cut < R.NX * 0.5, `씨앗 ${s}: ${swell} ${cut}`); assert.ok(R.veinOf(L).fault); }
});

test('석판으로 떨어지지 않는다: 큰 돌은 모난 덩어리다 (두께가 길이의 절반 안팎, 얇은 판은 드물다)', () => {
  // 자연의 돌은 평균하면 네모난 덩어리로 깨지고(도모코시 2020), 충격으로 부서진 조각은 두께가 길이의 절반쯤이다(미치카미 2016). 고친 까닭: 0.2였을 때 석판처럼 보였다
  for (const kind of KIND) { const v = []; for (let s = 1; s <= 5; s++) for (const r of dig(R.newFace(kind, s), 24, s)) for (const h of r.chunks) if (h.kg > 1.2) v.push(flat(points(h))); v.sort((a, b) => a - b); assert.ok(v.length > 50, `${kind} ${v.length}개`); assert.ok(avg(v) > 0.42, `${kind} 평균 ${avg(v).toFixed(2)}`); assert.ok(v[Math.floor(v.length * 0.05)] > 0.26, `${kind} 가장 납작한 축 ${v[Math.floor(v.length * 0.05)].toFixed(2)}`); }
});

test('떨어진 돌 하나는 이어진 한 몸이다 (큰 바위 말고는 한 덩이를 넘지 않는다)', () => {
  for (const kind of KIND) for (const r of dig(R.newFace(kind, 9), 20, 3)) for (const h of r.chunks) { assert.ok(joined(h)); if (!h.big) assert.equal(new Set(h.cells.map((c) => c.lump)).size, 1); }
});

test('약하게 치면 좁게, 세게 치면 넓고 깊게 떨어진다', () => {
  const P = [0.35, 0.5, 0.7, 0.85, 1], kg = P.map(() => []), big = P.map(() => []);
  for (let s = 1; s <= 5; s++) { const L = R.newFace('copper', s); P.forEach((p, i) => { for (const r of dig(fresh(L), 18, s, p)) if (!r.big) { kg[i].push(r.kg); big[i].push(Math.max(0, ...r.chunks.map((h) => h.kg))); } }); }
  const line = kg.map((v) => avg(v).toFixed(2)).join(' '); for (let i = 1; i < P.length; i++) { assert.ok(avg(kg[i]) > avg(kg[i - 1]) * 1.25, line); assert.ok(R.blow(P[i]).R > R.blow(P[i - 1]).R); } assert.ok(avg(kg[4]) > avg(kg[0]) * 8, line);
  assert.ok(avg(kg[0]) < 0.5, `약한 타격 ${line}`); assert.ok(big[0].filter((v) => v < 1.6).length >= big[0].length * 0.95, '약한 타격에 큰 덩어리가 떨어지는 일은 드물다'); assert.ok(avg(big[4]) > 1.3, `센 타격의 큰 덩어리 ${avg(big[4])}`);
});

test('겨눔 원은 힘을 실을수록 커지고, 맞는 자리는 늘 그 원 안이다: 가운데일수록 잦다', () => {
  // 사용자: "원이 흔들리지말고, 힘을줄수록 원이 더 커져서, 실제로 때릴때 그 원 안의 무작위(완전무작위는 아니고) 위치를 때리면 좋겠어"
  for (const h of Object.values(R.HANDS)) { let o = R.ringOf(h, 0); assert.equal(o, h.r0); for (let p = 0.12; p <= 1.001; p += 0.04) { const r = R.ringOf(h, p); assert.ok(r > o, `${h.name} 힘 ${p.toFixed(2)}`); o = r; } assert.ok(Math.abs(o - h.r1) < 1e-9 && o > h.r0 * 2); }
  const r = roll(77), D = [], m = [0, 0], n = 6000, far = 0.16; for (let i = 0; i < n; i++) { const [x, y] = R.landAt(1.2, 0.7, far, r(), r()), d = Math.hypot(x - 1.2, y - 0.7) / far; assert.ok(d <= 1 + 1e-9, `원 밖 ${d}`); D.push(d); m[0] += (x - 1.2) / n; m[1] += (y - 0.7) / n; }
  const inside = (k) => D.filter((d) => d < k).length / n; assert.ok(inside(0.5) > 0.5 && inside(0.5) < 0.65, `반지름의 절반 안 ${inside(0.5)} (아무 데나라면 0.25)`); assert.ok(inside(0.8) > 0.87 && inside(0.8) < 0.97, `가장자리는 드물지만 있다 ${inside(0.8)}`); assert.ok(Math.hypot(...m) < far * 0.03, '한쪽으로 쏠리지 않는다');
  const s = R.strike(R.newFace('copper', 4), 1.234, 0.654, 0.8); assert.equal(s.x, 1.234); assert.equal(s.y, 0.654); assert.equal(s.R, R.blow(0.8).R);      // 규칙은 닿은 자리를 더 흔들지 않는다
});

test('초보와 숙련자는 크게 다르다: 원과 빠르기, 같은 시간에 캐는 돌', () => {
  // 사용자: "초보자랑 숙련자 차이가 많이 났으면 좋겠어"
  const { novice, master } = R.HANDS; assert.ok(R.ringOf(novice, 1) > R.ringOf(master, 1) * 4); assert.ok(R.ringOf(novice, R.PICK.least) > R.ringOf(master, 1), '초보는 살살 쳐도 숙련자가 끝까지 실은 것보다 어긋난다'); for (const k of ['fill', 'cool', 'tap']) assert.ok(novice[k] > master[k] * 2, k);
  assert.equal(R.powerAt(novice, 9), 1); for (const h of [novice, master]) assert.ok(R.powerAt(h, 0.14) < R.PICK.least, '잠깐 스친 것은 치지 않는다');
  // 끝까지 실어 치기를 되풀이할 때: 손이 드는 시간은 둘이 같게 0.35초로 둔다
  const rate = (h) => { let kg = 0, n = 0; for (let s = 1; s <= 5; s++) { const L = R.newFace('copper', s), r = roll(s * 31 + 7); let c = null; for (let i = 0; i < 24; i++) { if (i % 3 === 0) { let bv = 9; for (let k = 0; k < 8; k++) { const x = 0.95 + r() * 0.5, y = 0.55 + r() * 0.4, d = R.topAt(L, x, y).d; if (d < bv) { bv = d; c = [x, y]; } } } kg += R.strike(L, ...R.landAt(...c, R.ringOf(h, 1), r(), r()), 1, h.hard).kg; n++; } } return kg / n / Math.max(h.cool, h.fill * (1 - R.PICK.p0) + 0.35); }, a = rate(novice), b = rate(master);
  assert.ok(b > a * 2.2 && b < a * 5, `1분에 초보 ${(a * 60).toFixed(0)}kg, 숙련자 ${(b * 60).toFixed(0)}kg`);
});

test('트인 옆면 곁을 치면 성한 면보다 더 많이 떨어진다', () => {
  const a = [], b = []; for (let s = 1; s <= 14; s++) for (const [x, y] of [[0.7, 0.6], [1.5, 0.8]]) { const L = R.newFace('copper', s); a.push(R.strike(L, x, y, 0.8).kg); fresh(L); for (let i = 0; i < 2; i++) R.strike(L, x + 0.17, y, 1); if (R.depthAt(L, x, y) < 0.004) b.push(R.strike(L, x, y, 0.8).kg); }
  assert.ok(b.length > 15 && avg(b) > avg(a) * 1.4, `${avg(a).toFixed(2)} → ${avg(b).toFixed(2)} (${b.length})`);
});

test('한자리를 거푸 치면 끝내 떨어진다 (약한 타격도, 정도, 반쯤 덮인 돌도)', () => {
  for (const kind of KIND) for (let s = 1; s <= 4; s++) {
    const L = R.newFace(kind, s); beat(L, 8, s + 3, 0.7);
    for (const [x, y] of [[0.6, 0.5], [1.2, 0.75], [1.8, 1.0]]) for (const [how, least] of [['strike', 24], ['tap', 45]]) { const t = R.topAt(L, x, y), id = t.id; if (t.open || t.d > 0.3 || R.cellOf(L, id).fixed) continue; let n = 0; while (!R.isGone(L, id) && n < 90) { how === 'tap' ? R.tap(L, x, y) : R.strike(L, x, y, 0.35); n++; } assert.ok(n <= least, `${kind}${s} ${how} ${n}번`); }
  }
});

test('한 번이 무겁다: 거듭 친 것까지 셈해도 지금 광산(초보 한 번에 2.26kg)보다 많다', () => {
  // 사용자가 해 보고 "조금만 더 캐기 힘들었으면"이라고 해서 7kg에서 내렸다. 벽을 한 자리씩 세 바퀴 훑는다
  let kg = 0, n = 0; for (const s of [1, 2, 3]) { const L = R.newFace('copper', s), r = roll(s * 9 + 1); for (let i = 0; i < 54; i++) { kg += R.strike(L, 0.55 + (i % 6) * 0.25 + r() * 0.08, 0.45 + Math.floor(i % 18 / 6) * 0.28 + r() * 0.08, 0.9).kg; n++; } } assert.ok(kg / n > 2.26 * 1.2 && kg / n < 5.5, `${(kg / n).toFixed(2)}kg`);
});

test('세게 쳐도 한 번에 다 무너지지 않는다: 성한 돌은 먼저 벌어지는 일이 많고, 거푸 치면 떨어진다', () => {
  const N = [[], [], []], num = [], kgs = []; for (const kind of KIND) for (let s = 1; s <= 6; s++) { const L = R.newFace(kind, s); for (const [x, y] of [[0.7, 0.5], [1.2, 0.75], [1.7, 1.0]]) { const lump = Math.floor(R.topAt(L, x, y).id / 16); for (const v of N) { const a = R.strike(L, x, y, 1), t = R.topAt(L, x, y); if (!a.big) { num.push(a.chunks.length); kgs.push(a.kg); } v.push(R.cellOf(L, t.id).fixed || Math.floor(t.id / 16) !== lump ? 1 : 0); } } }
  const [one, two, three] = N.map(avg); assert.ok(one < 0.6, `한 번에 떨어진 몫 ${one}`); assert.ok(two > one && three > 0.9, `세 번째까지 ${three}`); assert.ok(avg(num) < 3.2 && Math.max(...kgs) < 13, `돌 ${avg(num)}개, 가장 많이 ${Math.max(...kgs)}kg`);
});

test('조금씩 떨어지다가 가끔 큰 바위가 통째로 떨어진다: 끝까지 실은 타격 열 번 남짓에 한 번', () => {
  // 사용자: "처음엔 조금씩조금씩 깨지다가 세게 빵 치면 한번에 큰게 떨어질때도 있어야 손맛이 나지 않겠어? 물론 맨날 그러면 재미없고 한번씩은"
  for (const kind of KIND) { const small = [], big = []; let n = 0; for (let s = 1; s <= 5; s++) for (const r of dig(R.newFace(kind, s), 36, s)) { n++; if (r.big) big.push(r.chunks[0].kg); else small.push(r.kg); } small.sort((a, b) => a - b); const mid = small[small.length >> 1];
    assert.ok(n / big.length > 8 && n / big.length < 20, `${kind} ${(n / big.length).toFixed(1)}번에 한 번`); assert.ok(mid > 0.8 && mid < 3.6 && small.at(-1) < 13, `${kind} 보통 ${mid.toFixed(1)}kg, 가장 많이 ${small.at(-1).toFixed(1)}kg`); assert.ok(big.every((v) => v >= R.MASS.least && v < 80) && avg(big) > mid * 5, `${kind} 큰 것 ${big.map((v) => v.toFixed(0))}kg`); }
});

test('큰 바위: 둘레가 먼저 다 끊기고, 그 뒤 힘껏 쳐야 한 몸으로 떨어진다', () => {
  let seenRock = 0; for (const kind of KIND) for (let s = 1; s <= 5; s++) {
    const L = R.newFace(kind, s), b = rock(L); if (!b) continue; let r = null, n = 0, snap = false; const at = () => onRock(L, b);
    for (; n < 40 && !snap; n++) { const p = at(); if (!p) break; r = R.strike(L, ...p, 1); assert.ok(!r.big, `${kind}${s} ${n}번째: 끊기기도 전에 떨어졌다`); snap = r.snap; } if (!snap) continue; seenRock++;
    const p = at(), now = R.rockOf(L, ...p), M = Object.assign(R.newFace(kind, s), copy(L)); assert.ok(now.kg >= R.MASS.least && now.loose > 0.9, `${kind}${s} 끊긴 정도 ${now.loose}`);
    assert.ok(!R.strike(M, ...p, 0.5).big, '약하게 쳐서는 바로 떨어지지 않는다'); r = R.strike(L, ...p, 1); assert.ok(r.big, `${kind}${s} 힘껏 쳤는데 그대로다`); const h = r.chunks[0]; assert.ok(h.big && !r.chunks.slice(1).some((q) => q.big)); assert.ok(Math.abs(h.kg - now.kg) < 1e-6 && joined(h), '남아 있던 그대로 한 몸이다'); assert.ok(flat(points(h)) > 0.36, `${kind}${s} 두께 ${flat(points(h)).toFixed(2)}`);
  } assert.ok(seenRock >= 6, `${seenRock}개`);
});

test('큰 바위는 약하게라도 거푸 치면 끝내 떨어진다', () => {
  let n = 0; for (const kind of KIND) for (let s = 1; s <= 3; s++) { const L = R.newFace(kind, s), b = rock(L); if (!b) continue; for (const [c, f] of b[2].rim) L.cr[R.pair(c.id, f.nb)] = 0.94; let k = 0; while (k < 30) { const p = onRock(L, b); k++; if (!p || R.strike(L, ...p, 0.4).big) break; } assert.ok(k > 1 && k < 12, `${kind}${s} ${k}번`); n++; } assert.ok(n >= 4, `${n}개`);
});

test('석영: 큰 바위가 떨어져도 틈 뒤의 결정은 다치지 않는다', () => {
  let n = 0; for (let s = 1; s <= 8; s++) { const L = R.newFace('quartz', s), Q = R.veinOf(L).cleft; for (let y = Q.y - 0.3; y < Q.y + 0.3 && n < 40; y += 0.06) for (let x = Q.x - 0.4; x < Q.x + 0.4; x += 0.08) { const b = R.rockOf(L, x, y); if (!b || b.kg < R.MASS.least || b.cover > R.MASS.cover) continue; for (const c of b.list) for (const w of L.crystals) assert.notEqual(c.id, R.cellAt(L, w.x, w.y, w.z + 0.012), '결정이 뿌리를 댄 바위는 큰 바위에 들지 않는다'); for (const [c, f] of b.rim) L.cr[R.pair(c.id, f.nb)] = 0.95; const was = L.crystals.map((c) => R.seenCrystal(L, c)), r = R.strike(L, x, y, 1); if (!r.big) continue; n++; for (const e of r.crystals) assert.ok(was[e.i] || e.type === 'free', `씨앗 ${s}: 안 보이던 결정 ${e.type}`); } } assert.ok(n >= 8, `${n}개`);
});

test('떠 있는 돌이 남지 않는다: 남은 칸은 모두 성한 바위에 이어져 있다', () => {
  let big = 0; for (const kind of KIND) for (let s = 1; s <= 3; s++) { const L = R.newFace(kind, s); beat(L, 12, s * 7); big += dig(L, 26, s).filter((r) => r.big).length; const ok = new Set(); for (const id of Object.keys(L.gone).map(Number)) for (const f of R.cellOf(L, id).F) { if (f.nb < 0 || R.isGone(L, f.nb) || ok.has(f.nb)) continue; const own = new Set([f.nb]), q = [f.nb]; let held = false; for (let i = 0; i < q.length && !held; i++) { const c = R.cellOf(L, q[i]); if (c.fixed || q.length > 40) { held = true; break; } for (const e of c.F) { if (e.nb < 0 || R.isGone(L, e.nb) || own.has(e.nb)) continue; if (ok.has(e.nb)) { held = true; break; } own.add(e.nb); q.push(e.nb); } } assert.ok(held, `${kind}${s}: 칸 ${f.nb}가 떠 있다`); for (const i of own) ok.add(i); } }
  assert.ok(big >= 3, `큰 바위 ${big}개`);
});

test('석영: 어느 막장이나 결정 열둘이 틈 안에 숨어 있고, 보이기 전에는 다치지 않는다', () => {
  for (let s = 1; s <= 24; s++) {
    const L = R.newFace('quartz', s), r = roll(s); assert.equal(L.crystals.length, 12, `씨앗 ${s}`); assert.ok(L.crystals.filter((c) => c.len >= 0.11).length >= 4); assert.equal(seen(L).length, 0);
    let n = 0; for (; n < 40; n++) { const was = L.crystals.map((c) => R.seenCrystal(L, c)); if (was.some((v) => v)) break; const a = shut(L, r); if (!a) break; for (const e of R.strike(L, ...a, 0.8).crystals) assert.ok(was[e.i] || e.type === 'free', `씨앗 ${s} ${n}번째 ${e.type}`); }
    assert.ok(n >= 1 && n <= 16, `씨앗 ${s}: ${n}번 만에 보였다`); assert.ok(L.crystals.every((c) => c.st !== 2 && !c.crack));
  }
});

test('석영: 정만으로 캘 수 있다. 바위를 두드려 틈을 열고, 보이는 결정을 누르고 있으면 온전히 떨어진다. 하나도 깨지지 않는다', () => {
  // 고친 까닭: 결정의 몸통에 정이 닿으면 금이 가게 해 두어, 보이는 대로 누르면 모두 조각이 났다
  const whole = []; for (let s = 1; s <= 6; s++) {
    const L = R.newFace('quartz', s), r = roll(s + 40); let n = 0, at = null; while (!seen(L).length && n < 90) { if (n % 5 === 0) at = shut(L, r) || at; R.tap(L, ...at); n++; } assert.ok(seen(L).length, `씨앗 ${s}: 정 ${n}번에도 결정이 안 보인다`);
    for (let turn = 0; turn < 70 && L.crystals.some((c) => !c.st); turn++) {
      const c = seen(L)[0]; if (c) { const u = [0, 0.5, 1][turn % 3], need = Math.ceil(R.gripOf(c)); let k = 0; while (!c.st && k < 30) { const [x, y] = body(c, u), q = R.chiselAt(L, x, y); if (q.i >= 0) assert.ok(Math.hypot(q.x - L.crystals[q.i].x, q.y - L.crystals[q.i].y) <= L.crystals[q.i].r * 1.3, '날은 밑동 둘레에 닿는다'); R.tap(L, x, y); k++; } assert.equal(c.st, 1, `씨앗 ${s}: 보이는 결정을 ${k}번 두드렸다`); assert.ok(k <= need + 12, `씨앗 ${s}: ${k}번 (밑동 ${need}번)`); continue; }
      const a = shut(L, r); if (!a) break; for (let k = 0; k < 8 && !seen(L).length; k++) R.tap(L, ...a);
    }
    assert.ok(L.crystals.every((c) => c.st !== 2 && !c.crack), `씨앗 ${s}: 정에 결정이 다쳤다`); assert.ok(!R.heapOf(L).shard); whole.push(R.heapOf(L).whole.length);
  }
  assert.ok(avg(whole) >= 8, `온전한 결정 ${whole}`);
});

test('석영: 보이는 결정을 곡괭이로 치면 깨지고, 깨진 조각도 남는다', () => {
  for (let s = 1; s <= 8; s++) { const L = R.newFace('quartz', s); open(L); const c = seen(L)[0]; assert.ok(c, `씨앗 ${s}`); const i = L.crystals.indexOf(c), at = [0, 0.5, 1].map((u) => body(c, u)).find(([x, y]) => R.openAt(L, x, y)) || body(c, 1); let e = null; for (let n = 0; n < 3 && !e; n++) e = R.strike(L, ...at, 0.8).crystals.find((q) => q.i === i && (q.type === 'broke' || q.type === 'free')); assert.ok(e, `씨앗 ${s}`); if (e.type === 'broke') assert.ok(c.st > 1); assert.ok(Math.abs((R.heapOf(L).shard || 0) - shards(L)) < 1e-9); }
});

test('석영: 부러지고 남은 밑동도 나온다. 정이면 통째로, 곡괭이면 부서져서', () => {
  // 고친 까닭: 부러진 결정의 밑동을 정도 곡괭이도 모른 체해서, 아무리 쳐도 벽에 박혀 있었다
  let n = 0; for (let s = 1; s <= 10; s++) {
    const L = R.newFace('quartz', s); open(L); for (let k = 0; k < 8; k++) { const c = seen(L)[0]; if (c) R.strike(L, ...body(c), 0.55); else open(L); }
    L.crystals.forEach((c, i) => { if (c.st !== 2) return; n++; for (const [how, few, most] of [['tap', 8, 26], ['strike', 4, 7]]) { const M = copy(L), m = M.crystals[i], ev = [], least = R.seenCrystal(M, m) ? few : most; let k = 0; while (m.st === 2 && k < 40) { ev.push(...(how === 'tap' ? R.tap(M, ...body(m, 0.1)) : R.strike(M, m.x, m.y, 0.6)).crystals); k++; } assert.equal(m.st, 3, `씨앗 ${s}: ${how} ${k}번에도 남았다`); assert.ok(k <= least, `씨앗 ${s}: ${how} ${k}번 (${least}번 안에)`); assert.ok(ev.some((e) => e.i === i && e.type === 'stub')); assert.ok(Math.abs(R.heapOf(M).shard - shards(M)) < 1e-9); } });
  } assert.ok(n >= 6, `밑동 ${n}개`);
});

test('석영: 결정도 밑동도 허공에 남지 않는다: 뿌리를 댄 바위가 떨어지면 함께 떨어진다', () => {
  const foot = (L, c) => R.cellAt(L, c.x, c.y, c.z + 0.012); let n = 0;
  for (let s = 1; s <= 24; s++) { const L = R.newFace('quartz', s); for (const c of L.crystals) assert.ok(!R.isGone(L, foot(L, c)), `씨앗 ${s}: 처음부터 뿌리가 빈 데 있다`); }
  for (let s = 1; s <= 6; s++) { const L = R.newFace('quartz', s), Q = R.veinOf(L).cleft, r = roll(s * 77); for (let i = 0; i < 22; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.8, q = R.strike(L, Q.x + Q.a * d * Math.cos(a), Q.y + Q.b * d * Math.sin(a), 0.9); for (const c of L.crystals) assert.ok(c.st & 1 || !L.gone[foot(L, c)], `씨앗 ${s} ${i}번째: 뿌리 없이 남았다`); n += q.crystals.filter((e) => e.type === 'stub').length; } } assert.ok(n > 10, `나온 밑동 ${n}`);
});

test('뗀 결정은 뗀 차례대로 자리를 받는다: 깔개에서 겹치지 않는다', () => {
  for (let s = 1; s <= 5; s++) { const L = R.newFace('quartz', s); open(L); open(L); for (const c of [...L.crystals].reverse()) for (let n = 0; n < 40 && !c.st && R.seenCrystal(L, c); n++) R.tap(L, ...body(c)); const got = L.crystals.filter((c) => c.st === 1); assert.deepEqual(got.map((c) => c.no).sort((a, b) => a - b), got.map((_, i) => i)); }
});

test('떠났다 돌아와도 그대로다: 상태는 JSON으로 온전히 남는다', () => {
  for (const kind of KIND) { const L = R.newFace(kind, 17); beat(L, 6); dig(L, 14, 3); const M = copy(L), a = dig(L, 12, 31), b = dig(M, 12, 31), of = (v) => v.map((r) => [r.kg, r.loose, r.chunks.length, r.snap, r.big]); assert.deepEqual(of(a), of(b)); assert.deepEqual(copy(L), copy(M)); }
});

test('떨어진 돌은 모두 바닥에 내려앉아 멎는다: 가라앉지도, 떠 있지도, 벽 속으로 들어가지도 않는다', () => {
  const r = roll(8); let n = 0; for (let s = 1; s <= 4; s++) for (const q of dig(R.newFace(KIND[s % 2], s), 20, s)) for (const h of q.chunks) {
    const pts = hullOf(points(h).map((p) => [p[0] - h.x, h.y - p[1], h.z - p[2]])), b = newBody(pts, [h.x - R.W / 2, 0.36 + R.H - h.y, -h.z], [r() - 0.5, 0.2, 0.6], [r() * 3, r() * 3 - 1.5, r() * 3 - 1.5]); let t = 0; while (!b.done && t < 4) { stepBody(b, 1 / 60, () => 0, () => 0, 1.1); t += 1 / 60; }
    const y = pts.map((p) => spin(b, p)[1] + b.x[1]), z = pts.map((p) => spin(b, p)[2] + b.x[2]); assert.ok(b.done, `${h.kg.toFixed(1)}kg이 ${t.toFixed(1)}초에도 안 멎었다`); assert.ok(Math.min(...y) > -0.012 && Math.min(...y) < 0.012, `가장 낮은 점 ${Math.min(...y)}`); assert.ok(Math.max(...z) < 1.4 && b.x[2] > -0.05, `앞뒤 ${b.x[2]}`); n++;
  } assert.ok(n > 60, `${n}개`);
});
