import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as J from '../job.mjs';
import { beginLife } from '../life.mjs';
import { night } from '../night.mjs';
import { mine } from '../stock.mjs';
import { rng } from '../world.mjs';
import { JOB, FAMILY, DIG, levelBonus } from '../data.mjs';

const open = (seed = 5) => { const s = beginLife(S.createState(seed)); s.day = JOB.from; s.clock = 7.2; s.stamina = S.maxStamina(s); return s; };
const round = (s) => S.deserialize(S.serialize(s));
const lump = (s, kg, p = 0.8) => S.addLump(s, 'copper', kg, p);

/** 초보의 하루: 진짜 채굴 규칙으로 오전·오후 두 번, 기력이나 시간이 다할 때까지 캔다 */
function novice(seed, sloppy = 1) {
  const s = open(seed), r = rng(seed * 7 + 3); J.hire(s);
  for (const h of [5, 4]) {
    if (!J.goDown(s).ok) break; const end = s.clock + h;
    for (const n of s.nodes.slice()) {
      if (s.clock >= end || s.stamina < 20) break; Object.assign(s.player, { x: n.x, z: n.z, face: 0 }); let b = S.beginDig(s, n.id); if (b.type === 'full') { J.sendUp(s); S.passTime(s, 14); b = S.beginDig(s, n.id); } if (b.type !== 'start') continue;
      let run = 0; S.passTime(s, 6);
      for (let g = 0; s.dig && g < 400; g++) {
        const L = n.face.lumps.filter((l) => !l.t).sort((a, c) => a.z - c.z)[0]; if (!L) break; const lb = levelBonus(s.level), sc = (0.05 + lb.scatter * 0.04) * sloppy, good = r() > 0.25 * sloppy, pw = good ? lb.sweet[0] + 0.05 : 0.4 + r() * 0.6; s.player.cool = 0; run = good ? Math.min(4, run + 1) : 0;
        if (S.bagSpace(s) <= 0) { S.cancelDig(s); J.sendUp(s); S.passTime(s, 20); Object.assign(s.player, { x: n.x, z: n.z }); S.beginDig(s, n.id); }
        if (S.digStrike(s, L.x + (r() - 0.5) * sc * 2, L.y + (r() - 0.5) * sc * 2, pw, run).type === 'tired') break; S.passTime(s, Math.max(DIG.strikeCool, lb.fill * pw) + 0.25); if (s.stamina < 20 || s.clock >= end) break;
      }
      S.cancelDig(s);
    }
    J.comeUp(s);
  }
  return { s, pay: J.settle(s).pay };
}

test('사흘째 아침부터 사람을 구하고, 한 번만 고용된다', () => {
  const s = open(); s.day = JOB.from - 1; assert.equal(J.hiring(s), false); assert.equal(J.hire(s).ok, false); assert.equal(s.job, null); assert.equal(J.goDown(s).why, 'none');
  s.day = JOB.from; assert.ok(J.hire(s, 'lent').ok); assert.equal(s.job.tool, 'lent'); assert.equal(J.hire(s).ok, false);
});
test('하루에 두 번까지 들어간다: 오후에 들어가면 점심때가 지나 있고, 늦거나 마친 뒤에는 못 들어간다', () => {
  const s = open(); J.hire(s); assert.equal(J.nextShift(s).name, '오전'); J.goDown(s); assert.equal(s.where, 'mine'); assert.equal(s.floor, JOB.floor); assert.equal(J.goDown(s).why, 'in'); J.comeUp(s); assert.equal(s.where, 'village');
  assert.equal(J.nextShift(s).name, '오후'); J.goDown(s); assert.ok(s.clock >= JOB.pm); J.comeUp(s); assert.equal(J.nextShift(s).why, 'twice');
  const late = open(); J.hire(late); late.clock = JOB.noon + 0.5; assert.equal(J.nextShift(late).name, '오후'); J.goDown(late); J.comeUp(late); assert.equal(J.nextShift(late).why, 'twice', '점심을 넘겨 온 날은 오후 한 번뿐이다');
  const off = open(); J.hire(off); J.goDown(off); J.comeUp(off); J.settle(off); assert.equal(J.nextShift(off).why, 'off'); night(off); assert.equal(J.nextShift(off).ok, true, '다음 날 아침에는 다시 들어간다'); off.clock = JOB.last; assert.equal(J.nextShift(off).why, 'late');
});
test('캔 광석은 처음부터 광산 것이다: 내 가방에도, 가게에도, 집 선반에도 오르지 않는다', () => {
  const s = open(), m = s.money; J.hire(s); J.goDown(s); lump(s, 12); lump(s, 9); assert.equal(s.ores.length, 0); assert.equal(J.loadKg(s), 21); assert.equal(S.bagCount(s), 21, '무게는 그대로 진다'); assert.equal(mine(s).filter((e) => e.w.startsWith('ore:')).length, 0);
  S.sellAll(s); assert.equal(s.money, m); const up = J.comeUp(s); assert.equal(up.sent.kg, 21); assert.equal(J.loadKg(s), 0); assert.equal(s.ores.length, 0); S.sellAll(s); assert.equal(s.money, m, '갱을 나선 뒤에도 팔 것이 없다');
  const pay = J.settle(s).pay; assert.equal(s.money, m + pay); S.sellAll(s); assert.equal(s.money, m + pay);
});
test('품삯은 돌 무게가 아니라 검수한 구리로 치고, 나눠 올려도 합이 같다', () => {
  const one = open(), two = open(); for (const s of [one, two]) { J.hire(s); J.goDown(s); } lump(one, 10, 0.5); lump(one, 10, 0.9); J.comeUp(one); lump(two, 10, 0.5); const a = J.sendUp(two); assert.equal(a.kg, 10); assert.ok(a.got.copper < a.kg); lump(two, 10, 0.9); J.comeUp(two);
  assert.equal(J.dueOf(one), Math.round(one.job.tally.copper * JOB.rate.copper)); assert.equal(J.dueOf(one), J.dueOf(two)); assert.equal(J.sendUp(two), null, '갱 밖에서는 올릴 것이 없다');
});
test('품삯은 한 번만 나간다: 거듭 청해도, 저장했다 불러도, 하루가 지나도', () => {
  let s = open(); J.hire(s); J.goDown(s); lump(s, 20, 0.7); s = round(s); assert.equal(J.loadKg(s), 20, '갱 안에서 껐다 켜도 지고 있던 것이 남는다'); assert.equal(s.job.in, true); J.comeUp(s); s = round(s); const m = s.money, due = J.dueOf(s); assert.ok(due > 0);
  assert.equal(J.settle(s).pay, due); assert.equal(s.money, m + due); s = round(s); assert.equal(J.settle(s).pay, 0); assert.equal(s.money, m + due); assert.equal(J.paidOn(s), due); assert.equal(s.job.log.length, 1); night(s); assert.equal(J.settle(s).pay, 0); assert.equal(J.paidOn(s), 0); assert.equal(J.paidOn(s, s.day - 1), due); assert.equal(s.money, m + due);
});
test('일을 마치지 않고 자도 검수한 몫은 남아 다음 날 받는다', () => {
  const s = open(); J.hire(s); J.goDown(s); lump(s, 10, 0.8); J.comeUp(s); const due = J.dueOf(s), m = s.money; night(s); assert.equal(J.dueOf(s), due); assert.equal(J.settle(s).pay, due); assert.equal(s.money, m + due);
});
test('들어가기만 하고 캐지 않으면 품삯이 없다', () => { const s = open(), m = s.money; J.hire(s); J.goDown(s); S.passTime(s, 300); J.comeUp(s); assert.equal(J.settle(s).pay, 0); assert.equal(s.money, m); assert.equal(s.job.log.length, 0); });
test('초보의 하루 품삯은 하루 밥값의 1.5~2.5배다', () => {
  const X = Array.from({ length: 6 }, (_, i) => novice(i + 1).pay), avg = X.reduce((a, b) => a + b, 0) / X.length, food = FAMILY.price.food; assert.ok(avg > 1.5 * food && avg < 2.5 * food, `평균 ${avg.toFixed(0)}실버 = 밥값의 ${(avg / food).toFixed(2)}배`);
  const low = Array.from({ length: 4 }, (_, i) => novice(i + 1, 1.6).pay); assert.ok(low.reduce((a, b) => a + b, 0) / low.length > food, '서툴러도 제 밥값은 넘게 번다');
});
test('옛 저장에는 일자리도 새 이야기도 없다', () => { const s = S.createState(3), o = JSON.parse(S.serialize(s)); assert.equal(o.v, S.SAVE_V ?? o.v); delete o.life; delete o.job; o.v = 22; const q = S.deserialize(JSON.stringify(o)); assert.equal(q.job, null); assert.equal(q.life, null); });
