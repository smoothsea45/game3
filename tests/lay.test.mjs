// 숲의 어느 나무든 처음부터 끝까지: 나무꾼이 고른 쪽으로 서서 찍고, 돌아가 베고, 누운 줄기를 따라가며 가지를 치고 켠다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as FO from '../forest.mjs';
import { FOREST } from '../data.mjs';

const DT = 1 / 20;
/** 일하는 자리까지 걸어간다. 몇 초 걸렸나 (못 가면 -1) */
function walk(s, at, max = 14) {
  const w = {}; let still = 0;
  for (let t = 0; t < max; t += DT) { const p = s.player, x = p.x, z = p.z; if (Math.hypot(at.x - x, at.z - z) < 0.1) return t; S.stepTo(s, at, DT, w); still = Math.hypot(p.x - x, p.z - z) < 1e-3 ? still + DT : 0; if (still > 0.3) return Math.hypot(at.x - p.x, at.z - p.z) < 0.5 ? t : -1; }
  return -1;
}
function work(s, t, from) {
  Object.assign(s.player, { x: t.x + Math.cos(from) * (t.dia / 2 + 0.7), z: t.z + Math.sin(from) * (t.dia / 2 + 0.7), cool: 0 }); if (S.blocked(s, s.player.x, s.player.z)) return null;
  s.tools = { axe: 3, saw: true, adze: true }; s.stamina = 1e6; const rest = () => { s.player.cool = 0; s.stamina = 1e6; s.full = 100; };
  for (let deep = -1, side = null, n = 0; t.st === 'up'; n++) {
    assert.ok(n < 80, `나무 ${t.id}: 여든 번 찍어도 안 넘어간다`); const d = t.notch < 0 ? 0 : FO.notchDepth(t) >= FOREST.notchMin * t.dia ? 2 : 1; if (d !== deep) { const q = S.fellSide(s, t); deep = d; side = d === 1 ? null : q; }
    const at = S.fellStance(s, t, side); if (walk(s, at) < 0) return `찍을 자리로 못 간다 ${d}`; rest(); const r = S.fellSwing(s, t.id, 0.9); if (!r.ok) return `도끼질 ${r.why}`;
  }
  if (!t.clean) return '홈 쪽으로 넘어가지 않았다'; if (FO.inFallPath(t, s.player.x, s.player.z)) return '넘어가는 쪽에 서 있다'; t.st = 'down'; t.next = 0; t.prog = 0;
  while (FO.limbsLeft(t)) { if (walk(s, S.limbStance(s, t)) < 0) return `가지 ${t.limb || 0}로 못 간다`; rest(); const r = S.limbSwing(s, t.id, 1); if (!r.ok) return `가지치기 ${t.limb || 0} ${r.why}`; }
  while (t.st === 'down') { if (walk(s, S.sawStance(s, t)) < 0) return `톱 자리 ${t.next}로 못 간다`; for (let k = t.next; t.next === k && t.st === 'down';) { rest(); const r = S.sawStroke(s, t.id, 1); if (!r.ok) return `톱질 ${t.next} ${r.why}`; } }
  for (const L of s.logs) if (FO.outside(L.x, L.z) > 0.8) return '토막이 숲 밖에 있다';
  return '';
}

test('어느 나무든 넘기고 가지 치고 켤 수 있다', () => {
  const bad = []; let n = 0;
  for (let seed = 1; seed <= 6; seed++) for (let i = 0; i < 30; i++) { const s = S.createState(seed); s.where = 'village'; const t = s.trees[i], r = work(s, t, (i * 2.4) % 6.28); if (r == null) continue; n++; if (r) bad.push(`씨앗 ${seed} 나무 ${t.id} (${t.x}, ${t.z}) 방향 ${(t.dir || 0).toFixed(2)}: ${r}`); }
  assert.ok(n > 140, `해 본 나무 ${n}`); assert.deepEqual(bad, []);
});
