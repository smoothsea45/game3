import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../rhythm.mjs';
import { BEAT } from '../data.mjs';

const T = 0.5, dt = 1 / 60;
// 사람이 치는 흉내: 풀리고 gap초 뒤에 누르고 hold초 쥐었다 놓는다. 날은 놓고 .2초 뒤에 닿는다
function chopping(n, gap, hold) {
  const b = R.newBeat(), out = []; let t = 0, hit = null, press = 0, rel = null;
  for (let g = 0; g < 9000 && out.length < n; g++, t += dt) {
    if (hit != null && t >= hit) { R.landed(b, t); hit = null; press = b.free + gap; }
    if (press != null && t >= press) { R.press(b, t); press = null; rel = t + hold; }
    if (rel != null && t >= rel) { R.release(b); rel = null; }
    const s = R.swing(b, t, T); if (s) { out.push({ ...s, t }); hit = t + 0.2; }
  }
  return out;
}

test('고르게 이어 치면 가락이 붙고, 끊겨도 힘은 그대로다', () => {
  const a = chopping(10, 0.05, T + 0.05);
  assert.ok(a.every((q) => q.p === 1)); assert.deepEqual(a.map((q) => q.run), [0, 1, 2, 3, 4, 5, 6, 7, 8, 8]);
  const b = chopping(5, 1.2, T + 0.05);
  assert.ok(b.every((q) => q.p === 1 && q.run === 0), '쉬엄쉬엄 쳐도 벌은 없다');
  const c = chopping(5, 0.05, T + BEAT.hang + 0.3);
  assert.ok(c.every((q) => q.p === 1 && q.run === 0), '오래 치켜들고 있으면 가락만 끊긴다');
  const step = a[5].t - a[4].t; assert.ok(step > 0.9 && step < 1.15, `한 번에 ${step.toFixed(2)}초`);
});

test('톡톡 눌러도 웬만큼은 들고 치고, 박혀 있는 동안 누른 것은 풀리면 든다', () => {
  const a = chopping(6, -0.2, 0.06);
  assert.ok(a.every((q) => q.p >= BEAT.least && q.p < BEAT.least + 0.1), a.map((q) => q.p.toFixed(2)).join());
  assert.equal(a[4].run, 4);
  const b = R.newBeat(); R.press(b, 1); assert.equal(R.press(b, 1.1), false, '누르고 있는 동안 또 누를 수는 없다');
  R.wait(b, 3); R.release(b); assert.equal(R.swing(b, 3.1, T), null); assert.ok(R.swing(b, 3.3, T), '걸어가 자리를 잡은 뒤부터 든다');
});

test('톱: 누르면 밀고 놓으면 당긴다. 오간 만큼만 켜지고, 살짝 눌러도 한 번은 끝까지 오간다', () => {
  const w = R.newSaw(); let q = 0; const run = (s) => { for (let k = 0; k < Math.round(s / dt); k++) q += R.sawStep(w, dt, 0.4).q; };
  R.sawPress(w); run(0.2); assert.ok(Math.abs(w.u - 0.5) < 0.05); run(0.6); assert.equal(w.u, 1, '쥐고 있으면 끝에서 기다린다'); assert.ok(Math.abs(q - 0.5) < 0.01);
  R.sawRelease(w); run(0.5); assert.equal(w.u, 0); assert.ok(Math.abs(q - 1) < 0.01);
  q = 0; R.sawPress(w); run(0.05); R.sawRelease(w); run(1); assert.ok(Math.abs(q - 1) < 0.01, '톡 눌러도 한 번');
  // 이어 켜면 가락이 붙는다. 빨리 두드린다고 팔이 더 빨라지지는 않는다
  const go = (gap) => { const v = R.newSaw(); let s = 0; for (let k = 0; k < 600; k++) { if (k % gap === 0) R.sawPress(v); if (k % gap === Math.floor(gap / 2)) R.sawRelease(v); s += R.sawStep(v, dt, 0.4).q; } return [s, v.run]; };
  const [slow, r1] = go(48), [fast] = go(8); assert.ok(r1 >= 6, `가락 ${r1}`); assert.ok(fast <= 12.6 && slow > 11, `${slow} ${fast}`);
});
