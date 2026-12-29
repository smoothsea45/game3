// 의식주 — 누나의 집 이야기 (순수): 지금 할 일, 장면, 일기, 누가 무엇을 아는지, 저녁상. 말은 drafts.mjs(임시)에서 읽는다
// s.life = { done: { 장면 ID: { rev, pick, d } } 끝난 장면(다시 실행하지 않는다), now: { id, pick } | null 답까지 고르고 아직 안 끝난 장면(껐다 켜면 그 답부터),
//   path 고른 길('' 미정 · mine · open · weave · apprentice · search), pick 곡괭이를 받았나, diary: [{ d, t }], promise: { 약속: { to, d, broke 처음 어긴 날 } },
//   knows: { 사람: { 아는 일: { d, … } } } 보거나 들은 일만, told 품삯 이야기를 식구들이 들은 날, met·heard 만난 사람, place: { 사람: SPOT } 장면 때문에 붙박인 자리, goal 마지막으로 알린 할 일 }
// 장면의 결과(물건·돈·약속·일기·끼니)는 finish() 한 곳에서 한꺼번에 반영한다. 그 앞에서 끊기면 아무것도 바뀌지 않는다
import { JOB, PANTRY, RATION, CLOCK, SEASON, seasonOf } from './data.mjs';
import { SCENES, HELLO, CHAT, ARRIVAL } from './drafts.mjs';
import { FOLK, SPOT, inRoom, whereIs, nextOut, present } from './npc.mjs';
import { shelf, put, take, countOf, ware, worthOf } from './stock.mjs';
import { newFamily, supper, ateToday, giveMoney, giveGoods, needOf } from './family.mjs';
import { hiring, hire, nextShift, goDown, settle, dueOf, paidOn, loadKg } from './job.mjs';
import { bagSpace } from './sim.mjs';

export { SCENES, ARRIVAL, FOLK };
export const EVENING = 17;      // 저녁을 먹을 수 있는 때
export const DOOR = { x: 5.6, z: 10.0, face: 0 };      // 누나의 집 문 앞
const TABLE = { sister: 't1', husband: 't2', husbands_mother: 't3' }, BENCH = { sister: 'w1', husband: 'w2' };
const KIN = ['sister', 'husband', 'husbands_mother'];

// ---- 시작 ----
export const newLife = () => ({ done: {}, now: null, path: '', pick: 0, diary: [], promise: {}, knows: {}, told: 0, met: {}, heard: {}, place: { sister: 'doorS' }, goal: '' });
/** 새 놀이: 첫봄 도착일 늦은 오후, 남문을 막 들어섰다 */
export function beginLife(s) {
  s.story = null; s.life = newLife(); s.clock = 16.2; Object.assign(s.player, { x: 12.1, z: 15.3, face: Math.PI }); s.orders = [];
  // 살림: 누나와 매형의 벌이는 세 식구 살림의 1.1배(누나 85%), 먹을 것은 세 식구 사흘 치. 넷이 되면 하루 40실버쯤 모자란다
  s.family = newFamily([{ id: 'sister', earn: 335 }, { id: 'husband', earn: 59 }, { id: 'husbands_mother' }, { id: 'young_brother', me: 1 }], 120, { goal: 3, keep: 40 });
  const H = shelf(s, 'home'), d = s.day; put(H, 'food:barley', 48, { d }); put(H, 'food:cheese', 3, { d }); put(H, 'fuel:pine', 26, { d }); put(H, 'carve:spoon', 3, { d });
  const W = shelf(s, 'husband'); put(W, 'carve:spoon', 4, { d }); put(W, 'tool:pick', 1, { d });      // 매형의 것: 팔려고 깎은 숟가락과 낡은 곡괭이
  s.kitchen.pot = 1; s.cloth.have = 1; return s;
}
/** 저장을 읽은 뒤: 장면 도중에 끊겼으면 사람들을 제자리로 돌리고 집 안에 있던 주인공은 문 앞에 세운다 */
export function adoptLife(s) {
  const L = s.life; if (!L) return s; L.place = L.done['TEMP.ARRIVE'] ? {} : { sister: 'doorS' }; if (s.where === 'village' && inRoom(s.player.x, s.player.z)) Object.assign(s.player, DOOR); return s;
}

// ---- 앎 ---- 본 사람과 들은 사람만 안다
export const knows = (s, who, k) => (s.life.knows[who] || {})[k] || null;
export function learn(s, who, k, v = {}) { for (const id of [].concat(who)) (s.life.knows[id] ||= {})[k] = { d: s.day, ...v }; }
export function note(s, t) { const D = s.life.diary; if (t && !(D.length && D[D.length - 1].t === t)) D.push({ d: s.day, t }); while (D.length > 80) D.shift(); }

// ---- 보탠다 ---- 돈은 장부를 쥔 누나에게 건네고, 먹거리는 헛간에 넣는다(저녁을 지을 때 시어머니가 본다)
export function handMoney(s, n) { const r = giveMoney(s, n); if (r.ok) { learn(s, 'sister', 'gave', { n: s.family.gave.money }); if (!s.life.firstGave) { s.life.firstGave = s.day; note(s, `누나에게 ${n}실버를 건넸다.`); } } return r; }
export function handGoods(s, w, n) { const r = giveGoods(s, w, n); if (r.ok && !s.life.firstFood && ware(w).ration) { s.life.firstFood = s.day; note(s, `헛간에 ${jong(amt({ w, n }), '을', '를')} 넣었다.`); } return r; }
/** 저녁상을 미리 본다 (아무것도 바꾸지 않는다): 무엇을 먹고, 그 가운데 내가 넣은 것이 무엇이고, 먹고 나면 며칠 치가 남나 */
export function peekSupper(s) {
  const c = { day: s.day, full: s.full, house: s.house, family: structuredClone(s.family), stocks: { home: structuredClone(shelf(s, 'home')) } }, r = supper(c), left = worthOf(c.stocks.home, 'ration');
  return { ...r, left, days: left / needOf(s).food };
}

// ---- 조건 (원고의 need·not) ----
const gave = (s) => (s.family ? s.family.gave : { money: 0, food: 0, fuel: 0 }), last = (s) => { const g = s.family && s.family.log; return g && g.length && g[g.length - 1].d === s.day - 1 ? g[g.length - 1] : null; };
const spentMine = (s) => { const r = last(s); return r && r.gave.money > 0 ? Math.min(r.stocked, Math.floor(r.gave.money / PANTRY.rice.cost)) : 0; };
export const FACT = {
  market: () => false,      // 장날 일정이 아직 없다
  spoon: (s) => countOf(shelf(s, 'husband'), 'carve:spoon') >= 1, oldpick: (s) => countOf(shelf(s, 'husband'), 'tool:pick') >= 1, mypick: (s) => !!s.life.pick,
  early: (s) => !s.job && s.day < JOB.from, hired: (s) => !!s.job, off: (s) => !!(s.job && s.job.d === s.day && s.job.off), due: (s) => dueOf(s) > 0,
  worked: (s) => !!(s.job && s.job.d === s.day && s.job.n > 0), firstWork: (s) => !!(s.job && s.job.first === s.day), firstWage: (s) => !!(s.job && s.job.log.length && s.job.log[0].d === s.day),
  wageNew: (s) => paidOn(s) > 0 && !s.life.told, knowsMine: (s) => !!knows(s, 'sister', 'mine'), promised: (s) => !!s.life.promise.nomine,
  gaveFood: (s) => gave(s).food > 0, gaveMoney: (s) => gave(s).money > 0, gaveAny: (s) => gave(s).food + gave(s).money + gave(s).fuel > 0, gaveLast: (s) => !!(last(s) && last(s).gave.money > 0), spentMine: (s) => spentMine(s) > 0,
  shopped: (s) => { const e = s.book[s.book.length - 1]; return !!(e && e.d === s.day && e.out.food > 0); }, ateMine: (s) => peekSupper(s).mine.length > 0, short: (s) => peekSupper(s).short > 0, low: (s) => peekSupper(s).days < 1.5,
};
const fact = (s, k) => (k.startsWith('k.') ? !!knows(s, k.split('.')[1], k.split('.')[2]) : FACT[k](s));
export const fits = (s, x) => (x.need || []).every((k) => fact(s, k)) && !(x.not || []).some((k) => fact(s, k));

// ---- 셈해서 채우는 말 ----
const n1 = (x) => String(Math.round(x * 10) / 10), jong = (t, a, b) => { const c = t.charCodeAt(t.length - 1); return t + (c >= 0xac00 ? ((c - 0xac00) % 28 ? a : b) : /[013678gml]$/.test(t) ? a : b); };      // 앞말의 받침에 맞춘 토씨 (kg = 킬로그램)
const amt = ({ w, n }) => `${ware(w).name} ${ware(w).unit === 'g' ? Math.round(n) : n1(n)}${ware(w).unit}`, list = (L) => L.map(amt).join(', ');
export const goodsText = list;
const FILL = {
  table: (s) => { const U = peekSupper(s).used, has = (w) => U.some((u) => u.w === w && u.n > 0.05), side = U.filter((u) => u.w !== 'food:barley' && u.n > 0.05).map((u) => ware(u.w).name); return `${has('food:barley') || !side.length ? '보리죽 네 그릇.' : ''}${side.length ? ` ${jong(side.join(', '), '이', '가')} 상에 올랐다.` : ''}`.trim(); },
  mine: (s) => `${jong(list(peekSupper(s).mine.filter((u) => u.n > 0.05)), '은', '는')} 내가 넣은 것이다.`, days: (s) => { const d = peekSupper(s).days; return d < 0.1 ? '한두 숟갈' : d < 0.3 ? '한 끼' : d < 0.75 ? '반나절 치' : d < 1.25 ? '하루 치' : '하루 반 치'; }, rate: () => String(JOB.rate.copper), stocked: (s) => String(spentMine(s)),
  kg: (s) => n1(Object.values(s.job.tally).reduce((a, b) => a + b, 0)), pay: (s) => String(dueOf(s)), wage: (s) => String(paidOn(s)),
};
const fill = (s, t) => t.replace(/\{(\w+)\}/g, (_, k) => FILL[k](s));

// ---- 장면 ----
/** 이 마디를 대화 화면이 읽는 꼴로: { scene, at, who, say: [{ who, text, mood, act }], opt } */
export function nodeOf(key, s) {
  const [id, at = 'start'] = key.split('/'), C = SCENES[id], q = C.nodes[at], from = q.back ? C.nodes[q.back] : q;
  const say = q.lines.filter((x) => fits(s, x)).map((x) => ({ who: x.who || null, text: fill(s, x.text), mood: x.mood || '', act: x.act || '', narr: !!x.narr, to: x.to || '' })), opt = (from.choices || []).filter((c) => fits(s, c) && !(q.back && c.next === at)).map((c) => [fill(s, c.text), c.next ? `${id}/${c.next}` : null, c.id]);
  return { scene: id, at, who: C.who || (say.find((x) => x.who && x.who !== 'me') || {}).who || null, say, opt: opt.length ? opt : null };
}
export const seenScene = (s, id) => !!s.life.done[id];
const atHome = (id) => !!(SCENES[id].meal || SCENES[id].place === 'work');      // 집 안에서 벌어지는 장면
/** 끊긴 장면을 이을 열쇠: 고른 답의 마디부터 */
export function resumeKey(s) { const N = s.life && s.life.now; if (!N) return null; for (const [, q] of Object.entries(SCENES[N.id].nodes)) for (const c of q.choices || []) if (c.id === N.pick) return `${N.id}/${c.next || 'start'}`; return null; }

// 장면이 끝날 때 하는 일 → 알림 글(없으면 undefined)
const DO = {
  supper: (s, ev) => { ev.push({ type: 'supper' }); },
  spoon: (s) => { const L = shelf(s, 'husband'), e = countOf(L, 'carve:spoon') >= 1 && take(L, 'carve:spoon', 1); if (e) put(shelf(s, 'home'), 'carve:spoon', 1, { d: e[0].d }); },
  path: (s, ev, k) => { s.life.path = k; if (k === 'mine') learn(s, ['sister', 'husband'], 'mine'); },
  promise: (s, ev, k, to) => { s.life.promise[k] = { to, d: s.day, broke: 0 }; },
  takepick: (s) => { const e = take(shelf(s, 'husband'), 'tool:pick', 1); if (!e) return; s.life.pick = 1; return '낡은 곡괭이를 받았다'; },
  hire: (s) => { hire(s, s.life.pick ? 'own' : 'lent'); return '광산에 일자리를 얻었다'; },
  pay: (s, ev) => { const first = !s.job.log.length, kg = FILL.kg(s), r = settle(s); if (!r.ok) return; if (r.pay && first) note(s, SCENES['TEMP.PAY'].first.replace('{kg}', kg).replace('{pay}', r.pay)); ev.push({ type: 'paid', pay: r.pay }); return r.pay ? `품삯 +${r.pay}실버` : undefined; },
  learn: (s, ev, who, k) => { learn(s, who, k); },
  tell: (s, ev, k) => { s.life.told = s.day; learn(s, KIN, 'wage'); learn(s, KIN, 'mine'); if (k === 'amount') learn(s, KIN, 'amount', { n: paidOn(s) }); },
};
/** 장면을 끝낸다: 고른 답과 마지막 마디의 일을 한꺼번에 반영한다 */
function finish(s, id, at) {
  const L = s.life, C = SCENES[id], pick = (L.now && L.now.id === id && L.now.pick) || '', ev = [], notes = [], jobs = []; if (C.once && L.done[id]) { L.now = null; return { next: null, ev, notes }; }
  for (const q of Object.values(C.nodes)) for (const c of q.choices || []) if (c.id === pick) jobs.push(...(c.do || [])); jobs.push(...(C.nodes[at].done || []));
  for (const j of jobs) { const [k, ...p] = j.split(':'), r = DO[k](s, ev, ...p); if (r) notes.push(r); }
  if (C.meal) { const r = supper(s); s.clock = Math.max(18.6, s.clock) + 0.5; learn(s, 'husbands_mother', 'food'); ev.push({ type: 'ate', meal: r }); }
  if (C.once) L.done[id] = { rev: C.rev, pick, d: s.day }; note(s, C.diary && C.diary[pick] && fill(s, C.diary[pick])); L.now = null; ev.push({ type: 'scene', id, pick }); return { next: null, ev, notes };
}

// ---- 곁에 서서 나누는 말 ----
export function startTalk(s, id) {
  const L = s.life, N = L.now; L.met[id] = 1; const run = (k) => ({ who: id, key: k.includes('/') ? k : `${k}/start`, node: nodeOf(k, s) }); if (N && SCENES[N.id].who === id) return run(resumeKey(s));      // 끊긴 말을 잇는다
  if (id === 'sister' && !seenScene(s, 'TEMP.ARRIVE')) return run('TEMP.ARRIVE'); if (KIN.includes(id) && !seenScene(s, 'TEMP.ARRIVE')) return run('TEMP.ARRIVE');
  if (id === 'husband' && toolsDue(s)) return run('TEMP.TOOLS'); if (id === 'mine_foreman' && hiring(s)) return run('TEMP.HIRE'); return { who: id, key: 'chat', node: chat(s, id) };
}
const toolsDue = (s) => s.life.path === 'mine' && !s.life.pick && s.day > s.life.done['SCENE.FAMILY.002'].d && FACT.oldpick(s);
function chat(s, id) {
  const C = (CHAT[id] || [['……']]).filter(([, need, not]) => fits(s, { need, not })), n = s.life.heard[id] = (s.life.heard[id] || 0) + 1, line = C.length ? C[(n + s.day) % C.length][0] : '……', opt = [];
  if (id === 'sister') { opt.push(['집에 돈을 보탤게.', null, 'panel:home']); if (s.job && knows(s, 'sister', 'mine') && !knows(s, 'sister', 'pit')) opt.push(['어느 갱인지 말한다.', 'TEMP.PIT/start', '']); }
  if (id === 'shopkeeper') opt.push(['장을 보러 왔어요.', null, 'panel:shop']);
  if (id === 'mine_foreman' && s.job) { const q = nextShift(s); if (q.ok) opt.push([`${q.name} 일 들어가겠습니다.`, null, 'down']); if (s.job.n && !s.job.off) opt.push(['오늘은 여기까지 하겠습니다.', 'TEMP.PAY/start', '']); else if (dueOf(s)) opt.push(['못 받은 품삯을 받으러 왔습니다.', 'TEMP.PAY/start', '']); }
  if (opt.length) opt.push(['다음에요.', null, '']); return { who: id, chat: 1, say: [{ who: id, text: `${HELLO[id] || ''} ${line}`.trim() }], opt: opt.length ? opt : null };
}
export const optsOf = (s, node) => node.opt || [];
export const lineOf = (s, l) => l;
/** 마디를 끝낸다(고른 말 i, 없으면 −1) → { next, ev, notes }. 답을 고르면 바로 적어 둔다: 거기서 끊겨도 그 답부터 잇는다 */
export function endNode(s, node, i = -1) {
  if (node.chat) { const o = i >= 0 ? node.opt[i] : null; if (!o) return { next: null, ev: [], notes: [] }; const ev = []; if (o[2] === 'down') ev.push({ type: 'down' }); else if (o[2]) ev.push({ type: 'panel', panel: o[2].split(':')[1] }); return { next: o[1], ev, notes: [] }; }
  const C = SCENES[node.scene], q = C.nodes[node.at], from = q.back ? C.nodes[q.back] : q; if (i < 0) return finish(s, node.scene, node.at);
  const c = (from.choices || []).find((x) => x.id === node.opt[i][2]); if (c.leave) return { next: null, ev: [], notes: [] }; if (c.ask) return { next: `${node.scene}/${c.next}`, ev: [], notes: [] };
  s.life.now = { id: node.scene, pick: c.id }; return c.next ? { next: `${node.scene}/${c.next}`, ev: [{ type: 'keep' }], notes: [] } : finish(s, node.scene, node.at);
}

// ---- 저녁 ----
export const supperOpen = (s) => seenScene(s, 'TEMP.ARRIVE') && !ateToday(s) && (s.clock >= EVENING || s.day === 1);      // 첫날은 도착하자마자 저녁상이다
const pickDue = (s) => !seenScene(s, 'SCENE.FAMILY.002') && s.day >= 2 && s.day <= 4 && s.clock >= EVENING && !s.job;
/** 집에 들어가 이어질 장면: 끊긴 장면 → 저녁상(첫 저녁은 「네 번째 숟가락」, 사흘이 지났으면 생략) → 오래된 곡괭이 → 없으면 null */
export function homeScene(s) { const N = s.life.now; if (N && atHome(N.id)) return resumeKey(s); if (supperOpen(s)) return !seenScene(s, 'SCENE.FAMILY.001') && s.day <= 3 ? 'SCENE.FAMILY.001/start' : 'TEMP.SUPPER/start'; return ateToday(s) && pickDue(s) ? 'SCENE.FAMILY.002/start' : null; }
/** 장면이 벌어지는 동안 사람들이 있을 자리 */
export const placeOf = (key) => (SCENES[key.split('/')[0]].place === 'work' ? 'work' : 'table');
export const seatsFor = (key) => (placeOf(key) === 'work' ? BENCH : TABLE);
/** 집에 들어가 할 일의 이름 */
export const homeVerb = (s, key) => (s.life.now ? '하던 이야기 잇기' : SCENES[key.split('/')[0]].meal ? '저녁을 먹는다' : '식구들과 앉는다');
/** 저녁까지 쉰다 (고를 때만 시간이 지나간다) */
export function restTill(s) { if (s.clock >= EVENING) return { ok: false }; s.clock = EVENING + 0.4; return { ok: true }; }

// ---- 지금 할 일 ----
/** { id, t 글, tip 도움말, who | st 갈 곳 } */
export function aimOf(s) {
  const L = s.life, J = s.job; if (!seenScene(s, 'TEMP.ARRIVE')) return { id: 'arrive', t: '누나의 집을 찾아간다', who: 'sister' }; if (s.where === 'mine') { const w = loadKg(s); return { id: 'dig', t: w ? `구리를 캔다 (지고 있는 광석 ${n1(w)}kg)` : '벽의 푸르스름한 띠에서 구리를 캔다', tip: '가방이 차면 사다리로 돌아와 올려 보낸다. 언제든 나가도 된다', ...(bagSpace(s) < 2 ? { st: 'up' } : { ore: 'copper' }) }; }
  if (!seenScene(s, 'SCENE.FAMILY.001') && s.day === 1) return { id: 'supper1', t: '누나의 집에서 저녁을 먹는다', st: 'home' }; if (ateToday(s)) return homeScene(s) ? { id: 'talk', t: '집에서 식구들과 앉는다', st: 'home' } : { id: 'sleep', t: '집에서 잔다', st: 'home' }; if (s.clock >= EVENING && (!dueOf(s) || nextOut(s, 'mine_foreman'))) return { id: 'supper', t: '집에서 저녁을 먹는다', st: 'home' };
  if (L.path === 'mine' && !L.pick && FACT.oldpick(s) && s.day > L.done['SCENE.FAMILY.002'].d) return { id: 'tools', t: '매형과 곡괭이를 살펴본다', who: 'husband' };
  if (!seenScene(s, 'SCENE.FAMILY.002') && s.day <= 4 && !J) return { id: 'look', t: '마을을 둘러본다. 저녁은 집에서 먹는다', tip: '집에서 저녁까지 쉴 수도 있다' };
  if (!J) return L.path === 'mine' ? { id: 'hire', t: '광산 앞 반장을 찾아간다', who: 'mine_foreman' } : { id: 'seek', t: '일자리를 찾는다', tip: '이번 판에서는 광산 일만 끝까지 이어진다', who: 'mine_foreman' };
  if (dueOf(s)) return { id: 'pay', t: `반장에게 품삯을 받는다 (${dueOf(s)}실버)`, tip: `${J.d === s.day && J.n ? '오후에 더 들어가고' : '오늘 일을 하고'} 나서 한꺼번에 받아도 된다`, who: 'mine_foreman' };
  const q = nextShift(s); if (paidOn(s) > 0 && !q.ok) return { id: 'share', t: '집에 모자란 것을 보고, 얼마나 보탤지 정한다', tip: '돈을 누나에게 건네거나, 상점에서 먹거리를 사다 헛간에 넣는다. 그대로 가지고 있어도 된다', st: 'home' };
  return q.ok ? { id: 'work', t: `${q.name} 일을 하러 간다`, tip: '쉬어도 된다. 품삯은 캔 만큼만 나온다', who: 'mine_foreman' } : { id: 'free', t: '저녁때까지 쉰다', st: 'home' };
}
export const goalText = (s) => { const a = aimOf(s), n = a.who && s.where === 'village' && nextOut(s, a.who); return n ? `${a.t} (${n.h < 12 ? '아침' : '낮'} ${n.h > 12 ? Math.ceil(n.h) - 12 : Math.ceil(n.h)}시에 나온다)` : a.t; };
/** 나침반이 가리킬 곳 */
export function markOf(s) {
  const a = aimOf(s), P = s.player; if (s.where === 'mine') { const near = (L) => L.slice().sort((x, y) => Math.hypot(x.x - P.x, x.z - P.z) - Math.hypot(y.x - P.x, y.z - P.z))[0]; return (a.ore && near(s.nodes.filter((n) => n.type === a.ore))) || s.stations.find((o) => o.type === 'up') || null; }
  if (a.st) return s.stations.find((o) => o.type === a.st) || null; if (!a.who) return null; const p = whereIs(s, a.who), n = nextOut(s, a.who) || p; return p ? { x: n.x, z: n.z, who: a.who, in: p.in } : null;
}
/** 할 일이 바뀌었나 (소리와 저장) */
export function tickStory(s) {
  const D = s.life.place; if (D.sister === 'doorS' && seenScene(s, 'TEMP.ARRIVE') && Math.hypot(SPOT.doorS[0] - s.player.x, SPOT.doorS[1] - s.player.z) > 7) delete D.sister;      // 맞이하던 누나는 내가 멀어지면 제 일로 돌아간다 (눈앞에서 사라지지 않게)
  const id = `${s.day}:${aimOf(s).id}`; if (s.life.goal === id) return []; const first = !s.life.goal; s.life.goal = id; return first ? [] : [{ type: 'step' }]; }
/** 갱에 들어간다: 광산에 가지 않겠다던 약속을 어긴 날도 적는다(누나는 듣거나 볼 때까지 모른다) */
export function enterPit(s) { const q = goDown(s); if (q.ok) { const p = s.life.promise.nomine; if (p && !p.broke) p.broke = s.day; } return q; }
const SEASON_NAME = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
export const dateOf = (day) => `${SEASON_NAME[seasonOf(day)]} ${(day - 1) % SEASON + 1}일`, dateText = (s) => dateOf(s.day);
/** 아침에 뜨는 한 줄: 어제 남긴 돈과 먹을 것으로 오늘을 시작한다. r = night()의 결과 */
export const morning = (s, r) => { const F = s.family; return [`내 돈 ${s.money}실버`, `집안 돈 ${Math.floor(F.money)}실버`, `먹을 것 ${n1(worthOf(shelf(s, 'home'), 'ration') / needOf(s).food)}일 치`, r && r.hungry ? '배가 고파 잠을 설쳤다' : ''].filter(Boolean).join(' · '); };
export function journal(s) { return { now: goalText(s), tip: aimOf(s).tip || '', diary: s.life.diary.slice().reverse(), met: Object.keys(s.life.met).map((k) => ({ id: k, ...FOLK[k] })) }; }
export { present, giveMoney, giveGoods, ateToday, RATION, CLOCK, SPOT };
