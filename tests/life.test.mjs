import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sim.mjs';
import * as L from '../life.mjs';
import * as N from '../npc.mjs';
import * as F from '../family.mjs';
import * as J from '../job.mjs';
import * as D from '../drafts.mjs';
import { night } from '../night.mjs';
import { shelf, countOf, worthOf, mine } from '../stock.mjs';
import { buyPantry } from '../cook.mjs';
import { CLOCK, JOB, LIVING } from '../data.mjs';
import { VILLAGE } from '../world.mjs';

const round = (s) => L.adoptLife(S.deserialize(S.serialize(s)));
const start = (seed = 11) => L.beginLife(S.createState(seed));
/** 장면을 끝까지 넘긴다. picks = 고를 답 id들 (남으면 첫 답). keep이 참이면 마디마다 껐다 켠다 → { s, lines, notes } */
function play(s, key, picks = [], keep = false) {
  const lines = [], notes = []; let k = key; picks = [...picks];
  while (k) { const n = L.nodeOf(k, s); assert.ok(n.say.length, `${k} 말이 없다`); lines.push(...n.say); let i = -1; if (n.opt) { i = n.opt.findIndex((o) => o[2] === picks[0]); if (i >= 0) picks.shift(); else i = 0; } const r = L.endNode(s, n, i); notes.push(...r.notes); if (keep) s = round(s); k = r.next; }
  return { s, lines, notes };
}
const say = (r) => r.lines.map((x) => x.text).join('\n');
const talk = (s, id, picks, keep) => { const q = L.startTalk(s, id); return q.key === 'chat' ? assert.fail(`${id}: ${q.node.say[0].text}`) : play(s, q.key, picks, keep); };
/** 첫날과 둘째 날을 넘기고 셋째 날 아침에 선다 */
function upTo3(s, answer = 'mine', keep = false) {
  const R = (x) => (keep ? round(x) : x); s = talk(s, 'sister', ['in'], keep).s; s = play(s, L.homeScene(s), ['keep'], keep).s; night(s); s = R(s);
  L.restTill(s); s = play(s, L.homeScene(s), [], keep).s; s = play(s, L.homeScene(s), [answer], keep).s; night(s); return R(s);
}
/** 셋째 날: 연장을 받고, 고용되고, 구리를 캐고, 품삯을 받는다 */
function firstWage(s, keep = false) {
  const R = (x) => (keep ? round(x) : x); s = R(talk(s, 'husband', [], keep).s); s = R(talk(s, 'mine_foreman', ['yes'], keep).s);
  for (const kg of [26, 21]) { assert.ok(L.enterPit(s).ok); s = R(s); S.addLump(s, 'copper', kg, 0.8); s = R(s); s.clock += 3; J.comeUp(s); s = R(s); }
  const r = play(s, 'TEMP.PAY/start', [], keep); return { s: r.s, pay: J.paidOn(r.s), notes: r.notes, said: say(r) };
}

// ---- 자료 ----
test('대사 자료: 사람·조건·일·다음 마디·표정이 모두 있는 것이고, 확정 원고라고 하지 않는다', () => {
  const s = start(), MOOD = ['', '보통', '미소', '웃음', '걱정', '굳음', '슬픔']; s.job = null;
  for (const [id, C] of Object.entries(D.SCENES)) {
    assert.ok(['초안', '임시'].includes(C.status), id); assert.ok(Number.isInteger(C.rev), id); if (C.status === '초안') assert.match(C.src, /^[0-9a-f]{7}/, `${id} 원고 커밋`);
    for (const [at, q] of Object.entries(C.nodes)) {
      for (const x of q.lines) { assert.ok(!x.who || x.who === 'me' || N.FOLK[x.who], `${id}/${at} ${x.who}`); assert.ok(MOOD.includes(x.mood || ''), `${id}/${at} ${x.mood}`); for (const k of [...(x.need || []), ...(x.not || [])]) assert.ok(L.FACT[k], `${id}/${at} 조건 ${k}`); }
      const ids = (q.choices || []).map((c) => c.id); assert.equal(new Set(ids).size, ids.length); for (const c of q.choices || []) { if (c.next) assert.ok(C.nodes[c.next], `${id}/${c.next}`); for (const k of [...(c.need || []), ...(c.not || [])]) assert.ok(L.FACT[k], k); } if (q.back) assert.ok(C.nodes[q.back]);
    }
    for (const k of Object.keys(C.diary || {})) assert.ok(!k || Object.values(C.nodes).some((q) => (q.choices || []).some((c) => c.id === k)), `${id} 일기 ${k}`);
  }
  for (const [id, C] of Object.entries(D.CHAT)) { assert.ok(N.FOLK[id], id); assert.ok(D.HELLO[id], id); for (const [, need = [], not = []] of C) for (const k of [...need, ...not]) if (!k.startsWith('k.')) assert.ok(L.FACT[k], k); }
  for (const id of N.present(s)) assert.ok(D.CHAT[id] && D.HELLO[id], `${id} 할 말이 없다`);
});
test('듣는 사람: 둘러앉은 자리에서 부르는 말과 시선이 맞고, 그 자리에 없는 사람을 보지 않는다', () => {
  const CALL = { sister: [[/여보|당신/, 'husband'], [/, 어머니|^어머니,/, 'husbands_mother']], husbands_mother: [[/^얘야/, 'sister']] }; let n = 0;
  for (const [id, C] of Object.entries(D.SCENES)) for (const [at, q] of Object.entries(C.nodes)) for (const x of q.lines) {
    const seats = C.meal || C.place === 'work' ? Object.keys(L.seatsFor(`${id}/${at}`)) : [];
    if (x.to) { n++; assert.ok(seats.includes(x.to) && x.to !== x.who && x.who !== 'me', `${id}/${at} ${x.text} → ${x.to}`); }
    if (seats.length) for (const [re, to] of CALL[x.who] || []) if (re.test(x.text)) assert.equal(x.to, to, `${id}/${at} ${x.text}`);
  }
  assert.ok(n >= 20);
});

// ---- 사람들 ----
test('새 이야기의 사람들은 저마다 제 ID와 모형이 있고, 하루 종일 걸을 수 있는 자리에 있으며, 겹쳐 서지 않는다', () => {
  const s = start(); L.adoptLife(s); s.life.place = {}; const bad = new Set(), B = [...VILLAGE.stations.filter((o) => o.hw), ...VILLAGE.props.filter((o) => o.kind === 'house')]; const models = N.present(s).map(N.modelOf); assert.equal(new Set(models).size, models.length, '한 모형을 둘이 쓴다');
  for (const day of [1, 2, 3, 8]) for (let h = CLOCK.wake; h < CLOCK.late; h += 0.02) {
    s.day = day; s.clock = h; const P = N.present(s).map((id) => [id, N.whereIs(s, id)]); for (const [id, q] of P) assert.ok(q && Number.isFinite(q.x), `${id} ${h}`);
    const Q = P.filter(([, q]) => !q.in && !q.v); for (let i = 0; i < Q.length; i++) { const [id, q] = Q[i]; if (!['trade', 'hammer'].includes(q.act) && B.some((o) => Math.abs(q.x - o.x) < o.hw - 0.05 && Math.abs(q.z - o.z) < o.hd - 0.05)) bad.add(`${id} ${h.toFixed(1)}시 ${q.act} 건물 속`); for (let j = i + 1; j < Q.length; j++) if (Math.hypot(q.x - Q[j][1].x, q.z - Q[j][1].z) < 0.5) bad.add(`${id}·${Q[j][0]} ${h.toFixed(1)}시`); }
  }
  assert.deepEqual([...bad], []);
});
test('할 일이 가리키는 사람은 그때 만날 수 있거나, 언제 나오는지 알려 준다', () => {
  const s = start(); assert.equal(L.markOf(s).who, 'sister'); assert.ok(!N.whereIs(s, 'sister').in, '도착한 저녁, 누나는 문 앞에 있다'); const q = upTo3(start()); assert.equal(L.aimOf(q).id, 'tools'); q.clock = 7.4; const m = L.markOf(q), w = N.whereIs(q, 'husband'); assert.ok(!w.in || /시에 나온다/.test(L.goalText(q))); assert.ok(Math.hypot(m.x - 2.05, m.z - 14.3) < 0.5);
});

// ---- 첫날 ----
test('새 놀이는 옛 이야기 없이, 세 식구가 사흘 먹을 것이 있는 집에 도착하며 시작한다', () => {
  const s = start(); assert.equal(s.story, null); assert.equal(s.day, 1); assert.equal(s.job, null); assert.equal(s.debt, 0); const food = worthOf(shelf(s, 'home'), 'ration'); assert.ok(food > 8.5 && food < 10.5, `${food}`);
  const W = F.weekAhead(s); assert.ok(W.daily.gap > 20 && W.daily.gap < 60, `넷이면 하루 ${W.daily.gap}실버 모자란다`); assert.ok(W.daily.earn > W.daily.need - 78, '셋일 때는 근근이 맞았다'); assert.ok(s.money / 78 > 2.5 && s.money / 78 < 3.6, '사흘쯤 버틸 돈');
});
test('첫 저녁: 네 번째 숟가락. 숟가락이 팔 것에서 집 것으로 옮겨 가고, 끼니는 한 번만 준다', () => {
  let s = start(); assert.equal(L.homeScene(s), null, '누나를 만나기 전에는 집에 들어가지 않는다'); let r = talk(s, 'sister', ['in']); assert.equal(L.homeScene(s), 'SCENE.FAMILY.001/start'); const f0 = worthOf(shelf(s, 'home'), 'ration'), full = s.full;
  r = play(s, L.homeScene(s), ['keep']); assert.ok(!say(r).includes('장에'), '장날이 없으니 장 이야기는 하지 않는다'); assert.equal(countOf(shelf(s, 'home'), 'carve:spoon'), 4); assert.equal(countOf(shelf(s, 'husband'), 'carve:spoon'), 3);
  assert.ok(Math.abs(f0 - worthOf(shelf(s, 'home'), 'ration') - 4) < 0.01); assert.ok(s.full > full); assert.equal(s.life.diary.at(-1).t, '내 숟가락은 자루가 왼쪽으로 조금 휘었다.'); assert.ok(L.seenScene(s, 'SCENE.FAMILY.001')); assert.equal(L.homeScene(s), null, '첫날에는 곡괭이 이야기가 없다'); assert.equal(L.aimOf(s).id, 'sleep');
  const left = worthOf(shelf(s, 'home'), 'ration'), n = night(s); assert.equal(n.family.short, 0); assert.ok(worthOf(shelf(s, 'home'), 'ration') >= left - 0.01, '밤에 또 먹지 않는다');
});
test('팔 숟가락이 없으면 매형 것을 나눠 쓴다', () => { const s = start(); s.stocks.husband = s.stocks.husband.filter((e) => e.w !== 'carve:spoon'); talk(s, 'sister', ['in']); const r = play(s, L.homeScene(s)); assert.match(say(r), /내 것부터 쓰게/); assert.ok(!say(r).includes('창턱')); assert.equal(s.life.diary.at(-1).t, '매형과 숟가락을 번갈아 썼다.'); assert.ok(F.ateToday(s)); });
test('첫 저녁을 미뤄도 사흘째까지는 이어지고, 그 뒤에는 보통 저녁상이 된다', () => {
  const s = start(); talk(s, 'sister', ['later']); night(s); assert.equal(L.homeScene(s), null, '이튿날 아침부터 저녁상을 차리지 않는다'); s.clock = 18; assert.equal(L.homeScene(s), 'SCENE.FAMILY.001/start'); s.day = 4; assert.equal(L.homeScene(s), 'TEMP.SUPPER/start');
});

// ---- 끊김과 이어짐 ----
test('답을 고르기 전에 끊기면 아무것도 바뀌지 않고 처음부터, 고른 뒤에 끊기면 그 답부터 잇는다. 끝난 장면은 다시 하지 않는다', () => {
  let s = start(); talk(s, 'sister', ['in']); s = round(s); const key = L.homeScene(s), was = S.serialize(s); L.nodeOf(key, s); assert.equal(S.serialize(s), was, '말을 읽기만 해서는 아무것도 바뀌지 않는다'); s = round(s); assert.equal(S.serialize(s), was); assert.equal(L.homeScene(s), key); assert.equal(countOf(shelf(s, 'home'), 'carve:spoon'), 3);
  const n = L.nodeOf(key, s), r = L.endNode(s, n, n.opt.findIndex((o) => o[2] === 'quiet')); assert.equal(r.next, 'SCENE.FAMILY.001/quiet'); assert.equal(countOf(shelf(s, 'home'), 'carve:spoon'), 3, '아직 옮기지 않았다'); s = round(s); assert.equal(L.homeScene(s), 'SCENE.FAMILY.001/quiet'); assert.equal(F.ateToday(s), false);
  play(s, L.homeScene(s)); assert.equal(countOf(shelf(s, 'home'), 'carve:spoon'), 4); assert.equal(s.life.done['SCENE.FAMILY.001'].pick, 'quiet'); assert.match(s.life.diary.at(-1).t, /가방을 걸 자리/); s = round(s); const d = s.life.diary.length; L.endNode(s, L.nodeOf('SCENE.FAMILY.001/quiet', s)); assert.equal(countOf(shelf(s, 'home'), 'carve:spoon'), 4); assert.equal(s.life.diary.length, d);
});
test('반장과 말하다 끊기면 반장에게서 잇는다: 집에 들어가도 그 말이 나오지 않는다', () => {
  let s = upTo3(start()); talk(s, 'husband'); const q = L.startTalk(s, 'mine_foreman'), r = L.endNode(s, q.node, q.node.opt.findIndex((o) => o[2] === 'yes')); assert.equal(r.next, 'TEMP.HIRE/yes'); s = round(s); assert.equal(s.job, null); s.clock = 18; assert.equal(L.homeScene(s), 'TEMP.SUPPER/start'); s.clock = 9; assert.equal(L.startTalk(s, 'mine_foreman').key, 'TEMP.HIRE/yes'); talk(s, 'mine_foreman'); assert.ok(s.job); assert.equal(s.life.now, null);
});

// ---- 오래된 곡괭이 ----
test('곡괭이 이야기는 둘째 날 저녁부터 나흘째까지, 저녁을 먹고 나서, 일을 구하기 전에만', () => {
  const s = start(); talk(s, 'sister', ['in']); play(s, L.homeScene(s)); night(s); assert.equal(L.homeScene(s), null); s.clock = 18; assert.equal(L.homeScene(s), 'TEMP.SUPPER/start'); play(s, L.homeScene(s)); assert.equal(L.homeScene(s), 'SCENE.FAMILY.002/start');
  const late = round(s); late.day = 5; assert.notEqual(L.homeScene(late), 'SCENE.FAMILY.002/start'); const got = round(s); got.day = 3; J.hire(got); assert.notEqual(L.homeScene(got), 'SCENE.FAMILY.002/start');
});
test('광산을 고르면 다음 날 아침 매형과 자루를 본 뒤에야 곡괭이가 넘어오고, 고용되기 전에는 일도 벌이도 없다', () => {
  const s = start(); let q = upTo3(s); assert.equal(q.life.path, 'mine'); assert.equal(q.life.pick, 0); assert.equal(q.job, null); assert.equal(countOf(shelf(q, 'husband'), 'tool:pick'), 1); assert.equal(L.enterPit(q).ok, false); talk(q, 'husband'); assert.equal(q.life.pick, 1); assert.equal(countOf(shelf(q, 'husband'), 'tool:pick'), 0); assert.equal(q.job, null);
  assert.equal(L.aimOf(q).who, 'mine_foreman'); talk(q, 'mine_foreman', ['meal', 'yes']); assert.equal(q.job.tool, 'own'); assert.equal(q.money, start().money); assert.ok(L.knows(q, 'sister', 'mine'));
});
test('어제 못 받은 품삯은 이튿날 아침에 받고, 그날도 일하러 들어간다. 반장이 들어간 저녁에는 저녁상을 가리킨다', () => {
  let s = upTo3(start()); s = talk(s, 'husband').s; s = talk(s, 'mine_foreman', ['yes']).s; assert.ok(L.enterPit(s).ok); S.addLump(s, 'copper', 20, 0.8); s.clock = 18; J.comeUp(s); const due = J.dueOf(s); assert.ok(due > 0);
  assert.equal(L.aimOf(s).id, 'pay'); s.clock = 21; assert.equal(L.aimOf(s).id, 'supper', '반장이 집에 들어간 뒤에는 저녁부터 먹는다'); s = play(s, L.homeScene(s)).s; night(s); s = round(s); assert.equal(L.aimOf(s).id, 'pay');
  const t = L.startTalk(s, 'mine_foreman').node.opt.map((o) => o[0]); assert.ok(t.includes('못 받은 품삯을 받으러 왔습니다.') && !t.includes('오늘은 여기까지 하겠습니다.'), t.join());
  const m = s.money; s = play(s, 'TEMP.PAY/start').s; assert.equal(s.money, m + due); assert.equal(L.aimOf(s).id, 'work'); assert.equal(J.nextShift(s).name, '오전'); assert.ok(L.enterPit(s).ok); J.comeUp(s);
  s = play(s, 'TEMP.PAY/start').s; assert.equal(s.money, m + due, '두 번 받지 않는다'); assert.equal(J.nextShift(s).why, 'off'); assert.equal(L.aimOf(s).id, 'share');
});
test('시어머니는 남은 먹을 것을 날수로 재지 않고 말로 한다', () => {
  const s = upTo3(start()); s.clock = 18; for (const [n, w] of [[23, '한두 숟갈'], [27, '한 끼'], [33, '반나절 치'], [44, '하루 치'], [52, '하루 반 치']]) { s.stocks.home = s.stocks.home.filter((e) => !e.w.startsWith('food:')).concat([{ w: 'food:barley', n, q: 1, d: s.day }]); const t = L.nodeOf('TEMP.SUPPER/start', s).say.map((x) => x.text).join(' '); assert.ok(t.includes(`${w}쯤 남았네`), `${n}: ${t}`); }
});
test('다른 답도 그대로 적히고 광산 길은 열려 있다. 약속을 어겨도 누나는 듣기 전까지 모른다', () => {
  for (const a of ['weave', 'apprentice', 'search', 'promise']) { const s = upTo3(start(), a); assert.equal(s.life.done['SCENE.FAMILY.002'].pick, a); assert.equal(s.life.diary.some((e) => e.t === D.SCENES['SCENE.FAMILY.002'].diary[a]), true); talk(s, 'mine_foreman', ['yes']); assert.equal(s.job.tool, 'lent'); assert.equal(s.life.pick, 0); assert.equal(L.knows(s, 'sister', 'mine'), null); }
  const s = upTo3(start(), 'promise'); talk(s, 'mine_foreman', ['yes']); assert.equal(s.life.promise.nomine.broke, 0, '고용만으로는 어긴 것이 아니다'); L.enterPit(s); assert.equal(s.life.promise.nomine.broke, 3); S.addLump(s, 'copper', 20, 0.8); J.comeUp(s); play(s, 'TEMP.PAY/start'); s.clock = 18; let r = play(round(s), L.homeScene(s), ['quiet']); assert.ok(!/광산|안 간다며/.test(say(r)), '말하지 않았으면 아무도 꺼내지 않는다'); assert.equal(L.knows(r.s, 'sister', 'mine'), null);
  r = play(s, L.homeScene(s), ['tell']); assert.match(say(r), /안 간다며/); assert.ok(L.knows(s, 'sister', 'mine'));
});

// ---- 첫 품삯: 간직한 경우와 보탠 경우 ----
const evening = (s, pick) => { s.clock = Math.max(s.clock, 17.2); return play(s, L.homeScene(s), [pick]); };
test('같은 처음에서: 첫 품삯을 간직한 경우와 먹거리를 사서 보탠 경우', () => {
  const both = [0, 1].map(() => firstWage(upTo3(start()))), [a, b] = both.map((x) => x.s), pay = both[0].pay; assert.equal(pay, both[1].pay); assert.ok(pay > 100); assert.equal(a.money, b.money); assert.match(both[0].said, new RegExp(`${pay}실버`)); assert.ok(a.life.diary.some((e) => e.t.includes('첫 품삯')));
  // ㄴ: 보리 열 컵을 사서 헛간에 넣는다
  const cost = b.money; for (let i = 0; i < 10; i++) assert.ok(buyPantry(b, 'rice', 1).ok); const spent = cost - b.money; assert.ok(L.handGoods(b, 'food:barley', 10).ok); assert.equal(mine(b).filter((e) => e.w === 'food:barley').length, 0);
  const left = (s) => worthOf(shelf(s, 'home'), 'ration'), before = [left(a), left(b)]; assert.ok(Math.abs(before[1] - before[0] - 1.8) < 0.02); const ra = evening(a, 'quiet'), rb = evening(b, 'amount');
  assert.equal(a.family.now.short, 0); assert.equal(b.family.now.short, 0, '먹을 것이 남아 있으면 둘 다 먹는다'); assert.ok(Math.abs(a.full - b.full) < 0.01); assert.equal(a.money - b.money, spent, '지갑의 차이는 산 값 그대로'); assert.equal(a.family.money, b.family.money, '집안 돈은 같다: 돈을 낸 것이 아니다');
  assert.ok(!/내가 넣은|헛간에 먹을 것이 늘었/.test(say(ra)) && !/품삯 받았|첫 품삯/.test(say(ra)), say(ra)); assert.match(say(rb), /내가 넣은 것이다/); assert.match(say(rb), /헛간에 먹을 것이 늘었던데요/); assert.match(say(rb), /첫 품삯이구먼/); assert.equal(L.knows(a, 'sister', 'wage'), null); assert.equal(L.knows(b, 'sister', 'amount').n, pay);
  night(a); night(b); assert.ok(left(b) >= left(a), '이튿날 아침 남은 먹을 것'); assert.ok(b.family.money >= a.family.money); assert.ok(left(b) + b.family.money / 78 > left(a) + a.family.money / 78 + 1.5, '보탠 만큼 살림이 넉넉하다'); assert.equal(a.day, 4); assert.equal(L.aimOf(a).id, 'work'); assert.equal(L.aimOf(b).id, 'work');
});
test('돈으로 보태면 누나가 장부에 적고, 이튿날 그 돈으로 산 보리를 시어머니가 말한다', () => {
  const { s } = firstWage(upTo3(start())), m = s.money, h = s.family.money; assert.ok(L.handMoney(s, 60).ok); assert.equal(s.money, m - 60); assert.equal(s.family.money, h + 60); assert.equal(L.handMoney(s, 1e6).ok, false); let r = evening(s, 'tell'); assert.match(say(r), /장부에 적어 뒀어/); night(s); const got = s.family.log.at(-1).stocked; assert.ok(got > 0); r = evening(s, ''); if (got) assert.match(say(r), new RegExp(`보리를 ${Math.min(got, 4)}컵 들여놨어요`)); assert.ok(!/오늘 품삯 받았어/.test(say(r)));
});
test('먹을 것과 돈이 다 떨어지면 죽이 묽어지고, 다 같이 덜 먹는다', () => { const s = upTo3(start()); s.stocks.home = s.stocks.home.filter((e) => !e.w.startsWith('food:')); s.family.money = 0; for (const p of s.family.folk) p.earn = 0; s.clock = 18; const r = play(s, L.homeScene(s)); assert.match(say(r), /죽이 묽다/); assert.ok(s.family.now.short > 3.9); });

// ---- 저장 ----
test('어디서 껐다 켜도 결과가 같다: 품삯도 먹을 것도 두 번 주거나 빼지 않는다', () => {
  const run = (keep) => { const R = (x) => (keep ? round(x) : x); let { s } = firstWage(upTo3(start(), 'mine', keep), keep); s = R(s); buyPantry(s, 'rice', 6); s = R(s); L.handGoods(s, 'food:barley', 6); s = R(s); L.handMoney(s, 30); s = R(s); s.clock = 18; s = play(s, L.homeScene(s), ['amount'], keep).s; night(s); s = R(s); const m = s.money, f = worthOf(shelf(s, 'home'), 'ration'); s = R(R(s)); assert.equal(s.money, m); assert.equal(worthOf(shelf(s, 'home'), 'ration'), f); return s; };
  const a = run(false), b = run(true); for (const k of ['money', 'day', 'clock', 'full', 'debt']) assert.equal(a[k], b[k], k); assert.deepEqual(JSON.parse(JSON.stringify(a.family)), JSON.parse(JSON.stringify(b.family))); assert.deepEqual(a.stocks, b.stocks); assert.deepEqual(a.job, b.job); assert.deepEqual(a.life.diary, b.life.diary); assert.deepEqual(a.life.done, b.life.done);
});
test('집안 세는 살림에서 나가고 주인공 지갑에서 따로 빠지지 않는다', () => { const s = start(); talk(s, 'sister', ['in']); play(s, L.homeScene(s)); const m = s.money, r = night(s); assert.equal(s.money, m); assert.equal(r.family.fee, LIVING.rent + LIVING.oil); });
test('한 철을 그냥 두어도 멈추지 않는다: 할 일·말·살림이 날마다 나온다', () => {
  const s = upTo3(start()); for (let i = 0; i < 40; i++) { for (const h of [7.2, 12, 17.5, 21]) { s.clock = h; assert.ok(L.goalText(s)); L.markOf(s); L.tickStory(s); for (const id of N.present(s)) assert.ok(L.startTalk(s, id).node.say.length); } if (L.homeScene(s)) play(s, L.homeScene(s)); night(s); } assert.ok(s.family.money >= 0);
});
