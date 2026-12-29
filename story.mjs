// story.mjs — 이야기·대화·일지·업적 (순수). 화면은 app.js·talk.js가 이 결과를 읽어 그린다
import { coin } from './book.mjs';
import { FOOD, CLOCK, HOUSE, HUNGER, PANTRY, COOK, CLOTH, SKILLS } from './data.mjs';
import { oreKg, takeOre, addLump } from './sim.mjs';
import { FOLK, SPOT, present, whereIs, nextOut } from './npc.mjs';
import { herbG } from './gather.mjs';
import { tamed, packed, dishName } from './cook.mjs';
import { wornOf } from './cloth.mjs';
import { asksOf, haveAsk, giveAsk, askName, askThanks } from './asks.mjs';

export const LETTER = ['루멘데일의 브람이 쓴다.', '로언이 떠난 지 열두 해다. 이제는 너에게 말해야겠다.', '상인 길드가 네 아비 집을 치우겠다고 한다. 벽에는 아직 그 사람 곡괭이가 걸려 있다.', '늙은이 고집으로도 더는 못 막겠구나. 와서 네 눈으로 보고, 네가 정해라.', '길은 잊었겠지만, 거인은 너를 기억할 게다.'];
export const CHAPTERS = [null,
  { name: '낡은 곡괭이', line: '거인은 아직 꿈을 꾼다' },
  { name: '불씨', line: '숯이 없으면 불이 없고, 불이 없으면 쇠도 없다' },
  { name: '내 집', line: '굴뚝 하나가 느는 일' },
  { name: '깊은 곳', line: '돌이 울면, 거인이 뒤척이는 거야' },
  { name: '귀환등', line: '다 돌아올 때까지 끄지 않는 등' },
  { name: '루멘데일의 하루', line: '' },
];
const F = (s) => s.story.flags, has = (s, k) => !!F(s)[k];
const LOAN = 300, NEED = { char: 10, iron: 4, crystal: 3 };

// ---- 이야기의 걸음 ---- who = 이야기할 사람, talk = 첫 마디, ok = 저절로 넘어가는 조건, st = 가리킬 곳
export const STEPS = [
  { id: 'maro1', ch: 1, goal: '촌장 오스윈과 이야기한다', who: 'maro', talk: 'maro1' },
  { id: 'beom1', ch: 1, goal: '광산 앞의 브람을 찾아간다', who: 'beom', talk: 'beom1' },
  { id: 'mine1', ch: 1, goal: (s) => `구리 광맥을 캔다 (${oreKg(s, 'copper')} / 3kg)`, did: '구리 광맥을 캤다', ok: (s) => oreKg(s, 'copper') >= 3 || s.stats.earned > 0, st: 'mine', ore: 'copper', tip: '벽에서 푸른 녹이 슨 자리를 찾는다. 같은 데를 거푸 치면 금이 이어진다' },
  { id: 'nuri1', ch: 1, goal: '핀에게 원석을 보여 준다', who: 'nuri', talk: 'nuri1' },
  { id: 'sell1', ch: 1, goal: '원석을 판다', ok: (s) => s.stats.earned > 0, who: 'nuri', st: 'shop' },
  { id: 'haemi1', ch: 1, goal: '헤이젤의 솥에서 배를 채운다', who: 'haemi', talk: 'haemi1' },
  { id: 'sleep1', ch: 1, goal: '집에서 눈을 붙인다', ok: (s) => s.day > (F(s).d0 ?? s.day), st: 'home', enter: (s) => { F(s).d0 = s.day; } },
  { id: 'dodam1', ch: 2, goal: '대장장이 브리타를 만난다', who: 'dodam', talk: 'dodam1' },
  { id: 'hansol1', ch: 2, goal: '나무꾼 비요른에게 벌목을 배운다', who: 'hansol', talk: 'hansol1' },
  { id: 'fell1', ch: 2, goal: '숲에서 나무를 한 그루 넘긴다', ok: (s) => (s.stats.trees || 0) > 0, at: [12, 25], tip: '넘길 쪽을 먼저 굵기의 1/4쯤 파고, 반대쪽을 친다' },
  { id: 'kiln1', ch: 2, goal: '장작을 숯가마에 쌓고 불을 지핀다', ok: (s) => !!(s.kiln && s.kiln.lit != null) || s.charcoal >= NEED.char, st: 'kiln', tip: '누운 나무는 가지를 치고 톱으로 켠다. 토막을 가마 곁 장작터로 끌고 와 짧게 켜고 쪼갠 다음, 가마에 한 아름씩 쌓는다' },
  { id: 'char1', ch: 2, goal: (s) => `숯을 브리타에게 가져간다 (${Math.min(NEED.char, s.charcoal)} / ${NEED.char}kg)`, who: 'dodam', did: '숯을 브리타에게 가져다주었다', talk: (s) => (s.charcoal >= NEED.char ? 'char1' : 'char0'), st: (s) => (s.charcoal >= NEED.char ? null : 'kiln'), tip: '숯은 하룻밤이 지나야 구워진다' },
  { id: 'forge1', ch: 2, goal: '제련로에서 쇠를 얻어 하나를 벼린다', ok: (s) => (s.stats.forged || 0) > 0, st: (s) => (Object.values(s.metal || {}).some((v) => v > 0.2) ? 'hearth' : 'furnace'), tip: '구리 원석이면 구리 대접, 철 원석이면 못이나 약초괭이를 벼릴 수 있다' },
  { id: 'dodam2', ch: 2, goal: '브리타에게 벼린 것을 보인다', who: 'dodam', talk: 'dodam2' },
  { id: 'maro2', ch: 2, goal: '오스윈에게 길등을 켜자고 한다', who: 'maro', talk: 'maro2' },
  { id: 'garam1', ch: 3, goal: '길드 서기 세리안과 이야기한다', who: 'garam', talk: 'garam1', enter: (s) => { s.story.garam = true; } },
  { id: 'loan1', ch: 3, goal: (s) => `아버지의 빚을 갚는다 (${Math.min(LOAN, s.money)} / ${LOAN}실버)`, who: 'garam', did: '아버지의 빚을 갚았다', talk: (s) => (s.money >= LOAN ? 'loan1' : 'loan0'), ok: (s) => s.story.loan <= 0 },
  { id: 'plot1', ch: 3, goal: `집터를 산다 (${HOUSE.price.toLocaleString()}실버)`, ok: (s) => !!s.house, st: 'plot', enter: (s) => { s.story.garam = false; } },
  { id: 'dolmi1', ch: 3, goal: '석공 돌프에게 돌 다루는 법을 듣는다', who: 'dolmi', talk: 'dolmi1' },
  { id: 'build1', ch: 3, goal: (s) => (s.house && HOUSE.stages[s.house.stage] ? `집을 짓는다 · ${HOUSE.stages[s.house.stage].name}` : '집을 짓는다'), did: '집을 다 지었다', ok: (s) => !!(s.house && s.house.done), st: 'plot' },
  { id: 'maro3', ch: 3, goal: '오스윈에게 집을 다 지었다고 알린다', who: 'maro', talk: 'maro3' },
  { id: 'beom2', ch: 4, goal: '광산 앞에서 브람의 이야기를 듣는다', who: 'beom', talk: 'beom2' },
  { id: 'deep1', ch: 4, goal: (s) => `갱 5층까지 내려간다 (${Math.min(5, s.deepest)} / 5)`, did: '갱 5층까지 내려갔다', ok: (s) => s.deepest >= 5, st: 'mine', down: true, tip: '깊을수록 돌이 단단하다. 좋은 곡괭이와 여행빵을 챙긴다' },
  { id: 'deep2', ch: 4, goal: '8층 무너진 갱에서 아버지의 등을 찾는다', enter: (s) => { F(s).seek = 1; }, ok: (s) => has(s, 'lamp'), st: 'mine', down: true, tip: '8층 어딘가, 버팀목이 부러진 막다른 곳' },
  { id: 'beom3', ch: 4, goal: '브람에게 등을 보여 준다', who: 'beom', talk: 'beom3' },
  { id: 'dodam3', ch: 5, goal: '브리타에게 등을 맡긴다', who: 'dodam', talk: 'dodam3' },
  { id: 'mats1', ch: 5, goal: (s) => `쇠 ${NEED.iron}kg과 수정 ${NEED.crystal}kg을 브리타에게 준다 (쇠 ${Math.min(NEED.iron, s.metal.iron || 0)} · 수정 ${Math.min(NEED.crystal, oreKg(s, 'crystal'))})`, who: 'dodam', did: '쇠와 수정을 브리타에게 건넸다', talk: (s) => ((s.metal.iron || 0) >= NEED.iron && oreKg(s, 'crystal') >= NEED.crystal ? 'mats1' : 'mats0') },
  { id: 'wait1', ch: 5, goal: '등이 다 되기를 하룻밤 기다린다', ok: (s) => s.day > (F(s).d5 ?? s.day), st: 'home', enter: (s) => { F(s).d5 = s.day; } },
  { id: 'light1', ch: 5, goal: '해 질 녘, 광산 앞에서 귀환등을 켠다', ok: (s) => has(s, 'lit'), at: [12.75, 4.7], tip: '저녁 6시부터 켤 수 있다' },
  { id: 'free', ch: 6, goal: null },
];
const IDX = Object.fromEntries(STEPS.map((q, i) => [q.id, i]));
export const stepOf = (s) => STEPS[s.story.step] || STEPS[STEPS.length - 1];
export const isStep = (s, id) => stepOf(s).id === id;
export const past = (s, id) => s.story.step > IDX[id];

export function newStory() { return { step: 0, ch: 1, loan: LOAN, flags: {}, met: {}, heard: {}, side: {}, place: { maro: 'gate' }, garam: false, feats: [] }; }
/** 새 놀이: 남문을 막 들어선 이른 아침 */
export function beginStory(s) { s.story = newStory(); Object.assign(s.player, { x: 12.1, z: 15.3, face: Math.PI }); return s; }

/** 이야기가 없던 옛 저장: 사람들은 제 일과대로 있고, 이미 한 일은 저절로 지나간다 */
export function adopt(s) { if (!s.story) { s.story = newStory(); s.story.place = {}; } return s; }

function go(s, ev) {
  const st = s.story, was = st.ch; st.step = Math.min(STEPS.length - 1, st.step + 1); const q = stepOf(s); st.ch = q.ch; if (q.enter) q.enter(s); if (st.place) st.place = {};
  ev.push({ type: 'step', step: q }); if (q.ch !== was) ev.push({ type: 'chapter', ch: q.ch }); return ev;
}
/** 저절로 넘어가는 걸음을 넘긴다. 돌려줌: 일어난 일 [{ type: 'step' | 'chapter' | 'feat' }] */
export function tickStory(s) {
  const ev = []; if (!s.story) return ev; for (let i = 0; i < 8; i++) { const q = stepOf(s); if (!q.ok || !q.ok(s)) break; go(s, ev); }
  for (const f of FEATS) if (!s.story.feats.includes(f.id) && f.ok(s)) { s.story.feats.push(f.id); ev.push({ type: 'feat', feat: f }); }
  return ev;
}
export const goalText = (s) => { if (!s.story) return null; const g = stepOf(s).goal, t = typeof g === 'function' ? g(s) : g, w = t && whenOf(s); return w ? `${t} (${w})` : t; };
/** 찾아갈 사람이 집에 들었거나 마을을 떠났으면 언제 나오나: '아침 9시에 온다' */
export function whenOf(s) {
  const q = stepOf(s); if (!q.who || q.at || (typeof q.st === 'function' ? q.st(s) : q.st)) return ''; const n = nextOut(s, q.who); if (!n) return ''; const h = Math.ceil(n.h);
  return `${h < 12 ? '아침' : h < 18 ? '낮' : '저녁'} ${h > 12 ? h - 12 : h}시에 ${n.away ? '온다' : '나온다'}`;
}

/** 일지: 이 장에서 한 일·지금 할 일·덤 이야기·업적 */
export function journal(s) {
  const q = stepOf(s), C0 = CHAPTERS[q.ch], fix = (g) => (typeof g === 'function' ? g(s) : g);
  return { ch: q.ch, name: C0.name, line: C0.line, now: goalText(s), tip: q.tip || '', done: STEPS.filter((x, i) => x.ch === q.ch && i < s.story.step).map((x) => x.did || fix(x.goal)),
    past: CHAPTERS.slice(1, q.ch).map((c, i) => ({ ch: i + 1, name: c.name })), sides: Object.entries(SIDES).filter(([k]) => s.story.side[k]).map(([k, S0]) => ({ key: k, name: S0.name, who: FOLK[S0.who].name, goal: fix(S0.goal), done: s.story.side[k] === 3 })),
    feats: FEATS.map((f) => ({ ...f, got: s.story.feats.includes(f.id) })), met: Object.keys(s.story.met).filter((k) => FOLK[k]).map((k) => ({ id: k, ...FOLK[k] })) };
}

/** 지금 갈 곳(나침반 표시): { x, z, who?, up?, down? } 또는 null */
export function markOf(s) {
  if (!s.story) return null; const q = stepOf(s), v = (x) => (typeof x === 'function' ? x(s) : x);
  if (s.where === 'mine') {
    const near = (L) => L.slice().sort((a, b) => Math.hypot(a.x - s.player.x, a.z - s.player.z) - Math.hypot(b.x - s.player.x, b.z - s.player.z))[0], st = (t) => s.stations.find((o) => o.type === t);
    if (q.ore) return near(s.nodes.filter((n) => n.type === q.ore)) || st('down'); const rel = st('relic'); if (rel) return rel; if (q.down) return st('down'); if (q.goal && (q.who || q.st || q.at)) return st('up'); return null;
  }
  const w = v(q.st); if (q.at) return { x: q.at[0], z: q.at[1] }; if (w) return s.stations.find((o) => o.type === w) || null;
  if (q.who) { const p = whereIs(s, q.who), n = nextOut(s, q.who) || p; return p ? { x: n.x, z: n.z, who: q.who, in: p.in } : null; } return null;      // 만날 수 없는 때에는 다음에 만날 자리를 가리킨다
}

// ---- 덤 이야기 ----
export const SIDES = {
  horse: { name: '나무 그리핀 깃털이', who: 'bori', goal: (s) => (s.story.side.horse === 2 ? '피프에게 나무 그리핀을 돌려준다' : '광산 상자에서 피프의 나무 그리핀을 찾는다 (2층 아래)') },
  quartz: { name: '빛을 모으는 돌', who: 'nuri', goal: (s) => `핀에게 수정 4kg을 가져다준다 (${Math.min(4, oreKg(s, 'crystal'))} / 4kg)` },
  mill: { name: '맷돌감', who: 'haemi', goal: '화강암 한 덩이를 썰매로 헤이젤의 솥까지 끌고 간다' },
  cook: { name: '아버지의 솥', who: 'haemi', goal: (s) => (!tamed(s) ? '우리 집 서쪽 마당의 솥을 길들인다' : '내 손으로 지은 음식을 헤이젤에게 싸 간다') },
  herb: { name: '거인의 식탁', who: 'f2', goal: (s) => (s.story.side.herb === 2 ? '파스닙이나 람피온을 캐서 아이다에게 보여 준다' : `남문 밖 숲에서 야생 아스파라거스를 꺾어 아이다에게 보여 준다 (${Math.min(FERN, herbG(s, 'gosari'))} / ${FERN}g)`) },
  loom: { name: '어머니의 베틀', who: 'f1', goal: (s) => { const c = s.cloth; return s.story.side.loom === 2 ? (c.wear.length ? '지은 옷을 네리아에게 보여 준다' : '작업대에서 쐐기풀 튜닉을 짓는다') : momCloth(s) ? '다 짠 천을 네리아에게 보여 준다' : c.yarn.length || (c.loom && c.loom.weft) ? '어머니가 짜던 천을 마저 짠다' : c.tae.length ? '작업대에서 속껍질을 째 실 한 타래를 만든다' : c.cut && c.cut.n >= CLOTH.bunch ? '작업대에서 쐐기풀을 훑는다' : '옛집 뒤 밭에서 쐐기풀을 벤다'; } },
};
const momCloth = (s) => s.cloth.bolt.some((b) => b.mom);
const FERN = 60, fernQ = (s) => { let a = 0, b = 0; for (const e of s.basket) if (e.k === 'gosari') { a += e.q * e.g; b += e.g; } return b ? a / b : 0; }, rootOf = (s) => s.basket.filter((e) => e.k === 'deodeok' || e.k === 'doraji').sort((a, b) => b.q - a.q)[0];
export const openSides = (s) => Object.keys(SIDES).filter((k) => s.story.side[k] === 1 || s.story.side[k] === 2);
/** 광산 상자를 열었을 때: 나무 그리핀이 들어 있나 */
export function chestFind(s) { if (s.story && s.story.side.horse === 1 && s.floor >= 2) { s.story.side.horse = 2; return '나무 그리핀'; } return null; }
/** 싸 온 음식 가운데 가장 잘된 것 */
const best = (s) => packed(s).slice().sort((a, b) => b.q - a.q)[0], foraged = (s) => s.basket.length > 0 || Object.keys(s.stats.herbK || {}).length > 0;
/** 받침에 맞춰 을·를 */
const eul = (t) => t + ((t.charCodeAt(t.length - 1) - 0xac00) % 28 ? '을' : '를');
const granite = (s) => { const q = s.sled; if (!q || q.kind !== 'stone' || q.stone !== 'granite') return false; const p = SPOT.pot; return Math.hypot(q.x - p[0], q.z - p[1]) < 4.5; };

// ---- 하는 일 ---- 돌려줌: 알림 글(없으면 undefined) 또는 { panel } 같은 화면 일
export const stewPrice = (s) => (s.story.side.mill === 3 ? 20 : FOOD.stew.price);
const ACT = {
  next: (s, ev) => { go(s, ev); }, flag: (s, ev, k) => { F(s)[k] = 1; }, side: (s, ev, k, n) => { s.story.side[k] = +n; ev.push({ type: 'side', key: k, n: +n }); },
  rice: (s, ev, n) => { s.rice = Math.min(HUNGER.carry, s.rice + +n); return `여행빵 +${n}`; }, coin: (s, ev, n) => { coin(s, +n, 'find'); return `+${n}실버`; },
  pantry: (s, ev, k, n) => { s.kitchen.hold[k] = Math.min(COOK.hold, (s.kitchen.hold[k] || 0) + +n); return `${PANTRY[k].name} +${n}${PANTRY[k].unit}`; }, taste: (s) => { const e = best(s); if (!e) return; s.kitchen.pack.splice(s.kitchen.pack.indexOf(e), 1); return `${eul(dishName(e.k, e.q))} 건넸다`; },
  tools: (s) => { s.tools.axe = Math.max(1, s.tools.axe); s.tools.saw = true; return '도끼와 톱을 얻었다'; }, hoe: (s) => { s.tools.hoe = Math.max(1, +s.tools.hoe || 0); return '약초괭이를 얻었다'; },
  meal: (s) => { s.full = 100; return '배가 든든하다'; }, stew: (s) => { const p = stewPrice(s); if (s.money < p) return '돈이 모자라다'; coin(s, -p, 'food'); s.full = Math.min(100, s.full + FOOD.stew.full); return `스튜 −${p}실버`; },
  buyrice: (s) => { if (s.rice >= HUNGER.carry) return '더는 못 넣는다'; if (s.money < FOOD.rice.price) return '돈이 모자라다'; coin(s, -FOOD.rice.price, 'food'); s.rice++; return `여행빵 −${FOOD.rice.price}실버`; },
  char: (s) => { s.charcoal = Math.round((s.charcoal - NEED.char) * 10) / 10; F(s).fire = 1; return `숯 −${NEED.char}kg`; },
  loan: (s) => { coin(s, -LOAN, 'debt'); s.story.loan = 0; return `−${LOAN}실버 · 빚을 다 갚았다`; },
  mats: (s) => { s.metal.iron = Math.round((s.metal.iron - NEED.iron) * 10) / 10; takeOre(s, 'crystal', NEED.crystal); return '쇠와 수정을 건넸다'; },
  quartz: (s) => { takeOre(s, 'crystal', 4); coin(s, 1300, 'ask'); return '수정 −4kg · +1,300실버'; }, mill: (s) => { s.sled = null; return '화강암을 내려놓았다'; }, gift: (s) => { addLump(s, 'emerald', 0.2, 1); return '초록 돌 0.2kg'; },
  panel: (s, ev, p) => { ev.push({ type: 'panel', panel: p }); }, party: (s, ev) => { s.clock = 19.1; s.story.place = { maro: 'p1', haemi: 'p2', dodam: 'p3', nuri: 'p4', bori: 'p5', beom: 'p6', hansol: 'p7', dolmi: 'p8' }; ev.push({ type: 'party' }); }, scatter: (s, ev) => { s.story.place = {}; ev.push({ type: 'scatter' }); },
  sickle: (s) => { s.tools.sickle = Math.max(1, +s.tools.sickle || 0); return '낫과 껍질칼을 얻었다'; },
  loom: (s) => { const c = s.cloth; c.have = 1; if (!c.loom) c.loom = { sae: 1, q: 0.94, w: 0.72, N: CLOTH.mom + CLOTH.rows, rows: Array.from({ length: CLOTH.mom }, (_, i) => 0.95 + 0.04 * Math.sin(i * 1.7)), ready: s.day, weft: null, mom: CLOTH.mom }; return '베틀이 돌아왔다'; },
  ask: (s, ev, i) => { const r = giveAsk(s, +i); if (!r.ok) return; s.story.gave = { id: r.ask.id, t: r.ask.t }; return `+${r.reward}실버${r.skillUp ? ` · ${SKILLS[r.skill]} ${s.skills[r.skill].lv}레벨` : ''}`; },
  sew: (s) => { s.cloth.sew = 1; return '바느질을 배웠다'; }, vat: (s) => { s.cloth.vat = 1; return '염색통을 얻었다'; },
  gather: (s, ev) => { s.story.place = { beom: 'end4', maro: 'end3', dodam: 'end5', nuri: 'end2', haemi: 'end1', hansol: 'end8', dolmi: 'end6', bori: 'end10', f2: 'end9', f1: 'end7' }; ev.push({ type: 'gather' }); }, light: (s, ev) => { F(s).lit = 1; ev.push({ type: 'light' }); }, credits: (s, ev) => { s.story.place = {}; ev.push({ type: 'credits' }); },
};
// 집들이 자리: 새 집 앞마당
Object.assign(SPOT, { p1: [18.25, 17.0, 0.75, 'arms'], p2: [19.32, 16.60, 0.1, 'stand'], p3: [20.02, 16.52, -0.05, 'arms'], p4: [20.72, 16.66, -0.4, 'stand'], p5: [21.42, 17.45, -1.2, 'stand'], p6: [17.95, 17.85, 1.35, 'stand'], p7: [18.72, 16.48, 0.4, 'arms'], p8: [21.55, 18.15, -1.7, 'arms'] });

// ---- 대화 ---- say: 차례로 나오는 말('나:'로 시작하면 내 말, '(…)'는 속말). opt: [글, 갈 곳, 하는 일, 조건]. act: 끝날 때 하는 일
export const T = {
  // 1장
  maro1: { who: 'maro', say: ['거기 서 보게. …그 걸음걸이. 로언의 아이로구먼.', '나는 촌장 오스윈일세. 자네가 요만할 때 보고 처음이야.', '먼 길 왔는데 좋은 소식을 먼저 못 전해 미안하네. 자네 아비 집은 상인 길드 손에 넘어갔어.', '빚이 삼백 실버 남았고, 그 집에서 자려면 하루에 여든 실버를 내야 하네.'], opt: [['아버지가 왜 빚을 졌습니까?', 'maro1a'], ['마을이 조용하네요.', 'maro1b'], ['일할 데가 있을까요?', 'maro1c']] },
  maro1a: { who: 'maro', say: ['광산이 무너지던 해에, 다친 이들 치유사 삯을 제 이름으로 댔지. 그 빚이야.', '마을이 같이 갚아야 할 것을, 마을이 먼저 비어 버렸네.'], opt: [['마을이 조용하네요.', 'maro1b'], ['일할 데가 있을까요?', 'maro1c']] },
  maro1b: { who: 'maro', say: ['예전에는 해만 지면 등불이 강처럼 흘렀네. 그래서 루멘데일, 빛의 골짜기야. 지금은 기름이 아까워 못 켜.', '그래도 남은 이들끼리 하루하루 넘기고 있지.'], opt: [['저 산이 정말 거인입니까?', 'maro1d'], ['아버지가 왜 빚을 졌습니까?', 'maro1a'], ['일할 데가 있을까요?', 'maro1c']] },
  maro1d: { who: 'maro', say: ['아이들한테는 그렇게 말하지. 산은 잠든 거인이고, 맑은 돌은 거인의 꿈이 얼어붙은 거라고.', '어른들은 뭐라고 하느냐고? 아이들한테나 하는 말이라고 하지. 속으로는 다 믿으면서.'], opt: [['아버지가 왜 빚을 졌습니까?', 'maro1a'], ['일할 데가 있을까요?', 'maro1c']] },
  maro1c: { who: 'maro', say: ['있지. 거인은 아직 꿈을 꾸니까.', '북쪽 광산 앞에 브람이 앉아 있을 걸세. 자네 아비 짝패였지. 곡괭이질은 그 친구한테 배우게.'], act: 'next' },
  beom1: { who: 'beom', say: ['…왔구나. 편지가 닿기는 닿았어.', '그 곡괭이, 벽에 걸려 있던 거지. 자루는 내가 두 번 갈았다. 날은 네 아비가 쓰던 그대로고.', '잘 들어라. 돌은 힘으로 깨는 게 아니다. 같은 데를 거푸 치면 금이 간다. 금이 이어지면 저절로 떨어져.', '힘은 칠 할쯤 찼을 때가 제일 좋다. 끝까지 치켜들면 손목만 상해.'], opt: [['그날 무슨 일이 있었습니까?', 'beom1a'], ['해 보겠습니다.', 'beom1b']] },
  beom1a: { who: 'beom', say: ['아직은 아니다. 네가 산을 좀 알고 나면, 그때 하자.', '산을 모르는 놈한테 산 이야기를 하면 미움만 남거든.'], opt: [['해 보겠습니다.', 'beom1b']] },
  beom1b: { who: 'beom', say: ['구리부터 캐라. 벽에 푸른 녹이 슨 자리가 구리 광맥이다.', '이것도 가져가고. 배가 꺼지면 팔이 먼저 안다.'], act: 'rice:2|next' },
  nuri1: { who: 'nuri', say: ['어서 옵쇼! …어라, 처음 뵙는 얼굴인데 눈매가 낯이 익네요.', '핀이라고 합니다. 이 마을에 하나 남은 장사꾼이죠. 하나뿐이라 제가 제일 쌉니다. 제일 비싸기도 하고요.', '오, 구리로군요. 돌이 덜 붙을수록 값을 더 쳐 드립니다. 깊이 박힌 놈이 대개 맑아요.'], opt: [['거래합시다.', null, 'next|panel:shop'], ['아버지를 아십니까?', 'nuri1a']] },
  nuri1a: { who: 'nuri', say: ['로언 씨요? 깎아 달라는 말을 한 번도 안 하던 분이죠. 장사꾼은 그런 손님을 평생 못 잊습니다.'], opt: [['거래합시다.', null, 'next|panel:shop']] },
  haemi1: { who: 'haemi', say: ['얼굴이 그게 뭐야. 뭐 좀 먹고 다니는 거야?', '앉아. 첫 그릇은 그냥 주는 거야. 두 번째부터는 돈 받고.'], act: 'meal', go: 'haemi1a' },
  haemi1a: { who: 'haemi', say: ['네 아버지도 여기서 먹었어. 꼭 그 자리에 앉아서.', '배가 고프면 팔에 힘이 안 들어가고, 자도 잔 것 같지가 않아. 그러니 꼬박꼬박 먹어.'], opt: [['잘 먹었습니다.', 'haemi1c', 'next'], ['그날 이야기를 들을 수 있을까요?', 'haemi1b']] },
  haemi1b: { who: 'haemi', say: ['그건 브람한테 들어. 그 사람이 할 말이야.', '재촉하지는 말고. 열두 해를 삼킨 말이라 목에 걸려 있을 거야.'], opt: [['잘 먹었습니다.', 'haemi1c', 'next']] },
  haemi1c: { who: 'haemi', say: ['그래. 오늘은 일찍 자. 첫날은 다들 욕심내다 앓아눕거든.'] },
  // 2장
  dodam1: { who: 'dodam', say: ['화덕? 식었어. 보면 알잖아.', '숯이 없어. 숯 굽던 집이 떠난 뒤로 불씨 살릴 일이 없었거든.', '쇠가 있어도 불이 없으면, 대장장이는 그냥 팔 굵은 사람이야.'], opt: [['제가 숯을 구해 오면요?', 'dodam1a'], ['다른 데서 사면 안 됩니까?', 'dodam1b']] },
  dodam1b: { who: 'dodam', say: ['핀이 재를 섞어 파는 거? 그걸로는 못 하나도 못 벼려. 불이 안 올라가.'], opt: [['제가 숯을 구해 오면요?', 'dodam1a']] },
  dodam1a: { who: 'dodam', say: ['…네가? 한 자루는 있어야 해. 열 킬로쯤.', '남문 밖 숲에 숯가마가 있어. 나무는 비요른한테 물어봐. 종일 숲에 있으니까.'], act: 'next' },
  hansol1: { who: 'hansol', say: ['어이, 조심! …아, 사람이네. 발소리가 꼭 사슴 같았어.', '숯? 브리타가 시켰구나. 그 친구가 뭘 부탁하는 건 여름에 눈 오는 것보다 드문데.', '자, 내가 쓰던 도끼야. 톱도 가져가. 내 손에는 이제 작거든.'], act: 'tools', go: 'hansol1a' },
  hansol1a: { who: 'hansol', say: ['넘길 쪽을 먼저 파. 굵기의 사분의 일쯤. 그다음 반대쪽을 치면 판 쪽으로 넘어가.', '거꾸로 하면? 그때는 나무가 고르지, 네가 고르는 게 아니야.', '넘어가기 시작하면 옆으로 비켜. 뒤도 말고, 옆으로.', '숯은 통나무째로는 안 구워져. 짧게 켜고, 쪼개고, 틈 없이 쌓아. 장작터는 가마 옆에 있어.'], act: 'next' },
  char0: { who: 'dodam', say: ['숯은? 가마는 하룻밤 걸려. 불 지피고, 자고 와.'] },
  char1: { who: 'dodam', say: ['…소리부터 다르네. 부딪치면 쇳소리가 나는 게 잘 구운 숯이야.', '불 붙이는 거 볼래? 세 해 만이야.'], act: 'char', go: 'char1a' },
  char1a: { who: 'dodam', say: ['밖에 있는 가마랑 화덕은 네가 써도 돼.', '쇠는 빛깔을 보고 치는 거야. 노랄 때 치고, 붉어지면 다시 넣어. 급하면 쇠가 갈라져.', '뭐든 하나 벼려 와. 못이든 그릇이든. 그거 보고 네가 어떤 사람인지 정할게.'], act: 'next' },
  dodam2: { who: 'dodam', say: ['어디 봐.', (s) => (bestQ(s) >= 2 ? '…손이 아버지를 닮았네. 그 사람도 쇠를 볼 줄 알았어.' : '울퉁불퉁하네. 그래도 버티겠어. 첫 물건은 다 그래.'), '심부름 하나만 더 해 줘. 길등에 쓸 고리를 벼려 놨거든.', '촌장한테 말해. 오늘 밤부터 켜자고. 불이 있는데 길이 어두우면 이상하잖아.'], act: 'coin:80|next' },
  maro2: { who: 'maro', say: ['길등을? …허허. 브리타가 그랬단 말이지.', '기름은 내가 대겠네. 몇 해 만에 밤길이 밝겠구먼.', '자네가 오고 나서 굴뚝 연기가 하나 늘었어. 이런 건 늙은이 눈에 제일 먼저 보인다네.'], act: 'flag:lamps|next' },
  // 3장
  garam1: { who: 'garam', say: ['로언 씨 댁 되시지요. 상인 길드 서기 세리안입니다.', '장부대로 말씀드리겠습니다. 남은 빚이 삼백 실버, 이자는 없습니다. 제가 뺐습니다.', '고마워하실 일은 아닙니다. 계산이 복잡해서요.'], opt: [['지금 갚겠습니다. (300실버)', 'garam1b', 'loan|next', (s) => s.money >= LOAN], ['조금만 기다려 주십시오.', 'garam1a', 'next'], ['아버지를 아십니까?', 'garam1c']] },
  garam1c: { who: 'garam', say: ['뵌 적은 없습니다. 제가 서기가 된 건 그 뒤의 일이라서요.', '다만 장부에 매달 같은 날 줄이 그어져 있더군요. 돌아가신 분 이름으로 누가 다달이 갚아 온 겁니다. 다리를 저는 노인이라고만 적혀 있습니다.'], opt: [['지금 갚겠습니다. (300실버)', 'garam1b', 'loan|next', (s) => s.money >= LOAN], ['조금만 기다려 주십시오.', 'garam1a', 'next']] },
  garam1a: { who: 'garam', say: ['마을에 머무는 동안은 기다리겠습니다. 낮에는 게시판 앞에 있습니다.'] },
  garam1b: { who: 'garam', say: ['…받았습니다. 열두 해 된 장부를 오늘 닫는군요.', '한 말씀만 드리지요. 집세를 하루 여든 실버씩 내시느니, 집터를 사시는 편이 쌉니다. 제 장사에는 손해지만요.'] },
  loan0: { who: 'garam', say: ['아직 모자라시군요. 괜찮습니다. 저는 기다리는 일을 잘합니다. 서기니까요.'] },
  loan1: { who: 'garam', say: ['준비되셨습니까.'], opt: [['여기 있습니다. (300실버)', 'garam1b', 'loan|next'], ['조금 뒤에요.', null]] },
  dolmi1: { who: 'dolmi', say: ['돌이 필요하다고.', '화강암은 구멍을 내고 쐐기를 박아. 석회암은 홈을 파고. 돌마다 말이 달라.', '쐐기는 고르게 때려. 하나만 앞서가면 돌이 삐져서 엉뚱하게 갈라진다.', '동문 밖이야. 급하면 돌이 먼저 알아.'], act: 'next' },
  maro3: { who: 'maro', say: ['굴뚝에 연기가 오르더군. 마을에 연기 하나 느는 게 얼마 만인지.', '집들이를 해야지! 다들 부르겠네. 오늘 저녁일세.'], act: 'party', go: 'party1' },
  party1: { who: 'haemi', say: ['솥째 들고 왔어. 새집에는 첫 음식 냄새가 배어야 하거든.'], act: 'meal', go: 'party2' },
  party2: { who: 'dodam', say: ['문고리. 내가 쳤어. 안 떨어질 거야.'], go: 'party3' },
  party3: { who: 'nuri', say: ['저는 박수를 가져왔습니다! …농담이고요, 이건 덤입니다.'], act: 'coin:200', go: 'party4' },
  party4: { who: 'bori', say: ['여기서 자고 가도 돼요? 저 자면서 발 안 차요. 진짜예요.'], opt: [['그럼. 자리는 넉넉해.', 'party5'], ['어른들한테 허락 먼저 받고.', 'party5']] },
  party5: { who: 'beom', say: ['…네 아비가 봤으면.', '내일 아침에 광산 앞으로 오너라. 이제 말할 때가 됐다.'], act: 'scatter|next' },
  // 4장
  beom2: { who: 'beom', say: ['앉아라. 오래된 이야기다.', '열두 해 전 가을에, 여덟째 층 큰 갱이 울었다. 돌이 우는 건 거인이 뒤척이는 거야. 그러면 무너진다.', '안에 열일곱이 있었다. 네 아비가 마지막 버팀목을 어깨로 받쳤다.', '열여섯이 나왔지. 나도 그중 하나다. 이 다리로.', '네 아비 등은 아직 거기 있을 게다. 사람은 못 데려와도, 등은 데려와야지.'], opt: [['왜 이제야 말씀하십니까?', 'beom2a'], ['빚을 갚아 온 게 브람 씨지요?', 'beom2b', null, (s) => s.story.loan <= 0], ['제가 가겠습니다.', 'beom2c']] },
  beom2a: { who: 'beom', say: ['네가 거인을 미워할까 봐 그랬다. 잠든 놈은 잘못이 없거든. 욕심내서 너무 깊이 판 건 우리였어.'], opt: [['빚을 갚아 온 게 브람 씨지요?', 'beom2b', null, (s) => s.story.loan <= 0], ['제가 가겠습니다.', 'beom2c']] },
  beom2b: { who: 'beom', say: ['…안경 쓴 녀석이 쓸데없는 걸 적어 놨구나.', '목숨값을 은화로 갚을 수야 있나. 그냥, 다달이 그 이름을 소리 내어 말하고 싶었던 게야.'], opt: [['제가 가겠습니다.', 'beom2c']] },
  beom2c: { who: 'beom', say: ['서두르지 마라. 깊은 데서는 천천히 가는 놈이 제일 빨리 돌아온다.'], act: 'next' },
  relic: { who: null, say: ['(무너진 돌 틈에 등 하나가 걸려 있다.)', '(버팀목에 닳은 자국이 있다. 어깨가 닿았을 높이다.)', '(등 속의 초가 밑동까지 타 있다. 끝까지 켜 두었던 것이다.)', '나: …이제 올라가요, 아버지.'], act: 'flag:lamp' },
  beom3: { who: 'beom', say: ['…….', '그래. 이 흠집. 내가 떨어뜨려서 난 거다. 네 아비가 사흘을 놀렸지.', '옛날에는 광산 앞에 등을 하나 걸었다. 들어간 이가 다 나올 때까지 끄지 않는 등이야. 귀환등이라고 했다.', '그날 밤 뒤로는 아무도 못 켰다. 켜면, 영영 못 끌 테니까.'], opt: [['이제 켤 때가 됐습니다.', 'beom3a'], ['아버지는 끝까지 등을 켜 두셨어요.', 'beom3a']] },
  beom3a: { who: 'beom', say: ['…브리타한테 가 봐라. 이 등을 다시 짤 손은 그 아이뿐이다.'], act: 'next' },
  // 5장
  dodam3: { who: 'dodam', say: ['이게 로언 아저씨 등이야?', '틀은 살릴 수 있어. 고리하고 지붕은 새로 쳐야 해.', '쇠 4킬로, 그리고 맑은 수정 3킬로. 둥글게 갈아서 유리 대신 끼울 거야. 맑은 돌은 촛불을 모아서 멀리 보내거든.'], act: 'next' },
  mats0: { who: 'dodam', say: ['쇠 4킬로, 수정 3킬로. 수정은 5층부터 나와. 정으로 살살 떼어 내.'] },
  mats1: { who: 'dodam', say: ['됐어. 하룻밤만 줘.', '…아니, 안 도와줘도 돼. 이건 내가 하고 싶어.'], act: 'mats|next' },
  lamp0: { who: null, say: ['(아직 해가 높다. 저녁 여섯 시가 지나면 켜자.)'] },
  end1: { who: 'dodam', say: ['다 됐어. 심지는 네가 붙여.'], act: 'gather|light', go: 'end2' },
  end2: { who: 'beom', say: ['로언. 다들 나왔다.'], go: 'end3' },
  end3: { who: 'maro', say: ['…이제는 꺼도 되겠구먼.'], go: 'end4' },
  end4: { who: 'beom', say: ['아니, 켜 두자. 내일 들어갈 사람이 또 있으니까.'], go: 'end5' },
  end5: { who: 'bori', say: ['저 불은 언제 꺼요?'], opt: [['다들 돌아오면.', null, 'credits']] },
  // 덤 이야기
  horse1: { who: 'bori', say: ['혹시 나무 그리핀 못 봤어요? 이름이 깃털이예요.', '광산 구경하다가… 아니, 구경 안 했어요. 그냥 깃털이가 혼자 날아 들어간 거예요.', '안에 있는 상자에 누가 넣어 놨을지도 몰라요.'], opt: [['찾아볼게.', null, 'side:horse:1'], ['혼자 들어가면 안 돼.', 'horse1a']] },
  horse1a: { who: 'bori', say: ['알아요. 그래서 깃털이만 들어간 거라니까요.'], opt: [['…찾아볼게.', null, 'side:horse:1']] },
  horse2: { who: 'bori', say: ['깃털이다! 부리가 까매졌네. 고마워요!', '이거 드릴게요. 제 보물인데요, 물에 넣으면 더 초록색이에요.'], act: 'gift|side:horse:3' },
  quartz1: { who: 'nuri', say: ['저, 큰 건수가 하나 있는데요. 왕도 수도원에서 맑은 수정을 찾습니다. 눈 어두운 필경사들이 읽기돌을 간다는군요.', '4킬로만 모아 주시면 1,300실버. 상점 값보다 훨씬 좋죠. 제 몫은… 조금만 뗐습니다.'], opt: [['모아 보지요.', null, 'side:quartz:1'], ['생각해 보겠습니다.', null]] },
  quartz2: { who: 'nuri', say: ['이야, 녹지 않는 얼음 같네요! 이걸로 필경사들이 밤새 책을 베낄 겁니다. 가엾게도.'], act: 'quartz|side:quartz:3' },
  mill1: { who: 'haemi', say: ['맷돌이 다 닳았어. 밀을 갈아도 밀이 그대로 나와.', '화강암 한 덩이만 끌어다 줄래? 돌프한테 쪼아 달라고 할게. 앞으로 스튜는 반값에 줄 테니까.'], opt: [['끌고 오겠습니다.', null, 'side:mill:1'], ['다음에요.', null]] },
  cook1: { who: 'haemi', say: ['바구니에서 숲 냄새가 나네. 약초 했구나?', '너희 집 서쪽 마당에 솥이 하나 걸려 있지. 네 아버지 거야. 수프 하나는 나보다 나았어. 분하게도.', '오래 비워 둬서 녹이 슬었을 거야. 짚으로 벅벅 벗기고, 불에 달궈서 호두기름을 먹여. 쇠솥은 그렇게 길들이는 거야.'], opt: [['해 보겠습니다.', 'cook1b'], ['다음에요.', null]] },
  cook1b: { who: 'haemi', say: ['자, 호두기름. 보리랑 치즈, 소금도 조금 넣었어. 첫 솥은 빈손으로 거는 거 아니야.', '뭐든 되면 한 그릇 싸 와. 싱거우면 싱겁다고 해 줄게.'], act: 'pantry:oil:3|pantry:rice:2|pantry:jang:1|pantry:salt:2|side:cook:1' },
  cook2: { who: 'haemi', say: ['어디 보자.', (s) => { const e = best(s), q = e ? e.q : 1; return ['…불은 볼 줄 아네. 간은, 음. 간은 다음에 보자.', '먹을 만해. 먹을 만한 게 제일 어려운 거야.', '어, 잠깐만. 한 숟갈만 더.', '(헤이젤은 말없이 그릇을 비웠다.) …네 아버지 수프가 딱 이랬어.'][q]; }, '솥 안쪽에 글자 있지? “물은 손등까지.” 그거 내가 가르쳐 준 거야. 하도 못 외워서 긁어 놨더라.', '남으면 나한테 가져와. 값은 쳐 줄게.'], act: 'taste|pantry:honey:2|pantry:rice:2|side:cook:3' },
  herb1: { who: 'f2', say: ['젊은이. 거인한테서 돌만 얻어 오나?', '거인은 식탁도 차려 준다네. 손이 있는 이한테만.', '남문 밖 볕 드는 데에 야생 아스파라거스가 올라왔어. 한 줌만 꺾어 와 보게. 손을 보면 가르칠지 말지 알거든.'], opt: [['꺾어 오겠습니다.', null, 'side:herb:1'], ['다음에요.', null]] },
  herb2: { who: 'f2', say: [(s) => (fernQ(s) >= 0.85 ? '…연한 데만 똑 꺾었구먼. 할 줄 아네.' : '밑동이 질겨. 씹다가 이 나가겠네. 조금 위를 쥐게. 연한 데는 저절로 꺾여.'), '오래 삶지 말게. 끓는 물에 잠깐이면 돼.', '자, 이건 내 약초괭이야. 뿌리는 이걸로 캐. 줄기 둘레부터 파고, 뿌리가 보이면 손에서 힘을 빼.', '파스닙 잎은 맨손으로 훑지 말고. 즙이 묻은 살이 볕을 받으면 덴 것처럼 부풀거든. 뿌리는 순하네.'], act: 'hoe|side:herb:2' },
  herb3: { who: 'f2', say: [(s) => { const r = rootOf(s); return r && r.q >= 0.85 ? `상처 하나 없네. ${r.k === 'deodeok' ? '파스닙이' : '람피온이'} 저 캐인 줄도 모르겠어.` : '긁힌 데가 있네. 괜찮아. 거인이 화내는 건 욕심이지, 서툰 손이 아니야.'; }, '다 캐지는 말게. 남겨 두면 숲이 또 차려 줘. 네 할머니가 그랬어.', '이건 호두기름이야. 뿌리 요리는 이게 반이지.'], act: 'pantry:oil:2|side:herb:3' },
  loom1: { who: 'f1', say: ['저, 지금 비요른 씨가 댁 헛간으로 베틀을 옮기고 있어요. 놀라지 마시라고요. 원래 그 댁 거예요.', '어머님이 떠나시던 날 맡기셨어요. 금방 찾으러 온다고. 그래서 열두 해째 맡아 두는 중이었고요.', '(베틀 소리를 들으며 잠든 적이 있는 것 같다.)', '짜다 만 천도 그대로 걸려 있어요. 제가 이으면 결이 달라질까 봐 손을 못 댔어요.'], opt: [['제가 이어 보겠습니다.', 'loom1b'], ['저는 짤 줄 모릅니다.', 'loom1a']] },
  loom1a: { who: 'f1', say: ['저도 몰랐어요. 어머님이 앉혀 놓고 가르쳐 주셨죠. 손보다 발이 먼저 외운다고.'], opt: [['…해 보겠습니다.', 'loom1b']] },
  loom1b: { who: 'f1', say: ['씨실이 모자라니까 쐐기풀부터 베셔야 해요. 댁 뒤에 밭 있죠? 그것도 어머님이 심으신 거예요.', '베어서 훑고, 째고, 비벼 이으면 실이 돼요. 벤 날 바로 훑으세요. 마르면 고집을 부려요. 맨손이면 따가워요. 살살 만지면 더 쏘니까, 밑동을 꽉 쥐세요.', '낫이랑 껍질칼은 이거 쓰세요. 이건 제 거예요. 드리는 거고요.'], act: 'sickle|loom|side:loom:1' },
  loom2: { who: 'f1', say: ['(네리아는 손끝으로 천을 쓸어 내려갔다. 한 군데서 손이 멈췄다.)', '여기서부터네요. 결이 조금 달라요.', '다른데, 이어졌어요. 그럼 된 거예요.', '천은 옷이 돼야 끝나는 거래요. 솔기 박는 법은 지금 배우고 가세요. 바늘은 이걸로요.'], act: 'sew|side:loom:2' },
  loom3: { who: 'f1', say: [(s) => (wornOf(s) ? '입고 오셨네요.' : '입고 오시지. 개어 두면 접힌 자리만 기억하는데.'), (s) => (wornOf(s) ? '(네리아는 깃을 한 번 바로잡아 주고 한참 보았다.) …어깨가 꼭 맞네요.' : '(네리아는 튜닉을 펼쳐 햇빛에 비춰 보았다.) …솔기가 곧네요.'), '어머님은 여름마다 대청 물을 들이셨어요. 그 염색통도 저희 집에 있어요. 오늘 보낼게요.', '하나씩 다 돌려드리고 나니까, 이제 제 건 빨랫줄뿐이네요.'], act: 'vat|side:loom:3' },
  thanks: { say: [(s) => askThanks(s.story.gave)] },
  mill2: { who: 'haemi', say: ['세상에, 이걸 혼자 끌고 왔어? 허리 부러지면 어쩌려고!', '약속은 약속이지. 스튜 반값. 평생이야.'], act: 'mill|side:mill:3' },
};
const bestQ = (s) => { let q = s.pickQ || 0; for (const a of Object.values(s.qual || {})) a.forEach((n, i) => { if (n > 0) q = Math.max(q, i); }); return q; };

// ---- 잡담 ---- [말, 조건]
const C = {
  maro: [['아침마다 울타리를 한 바퀴 돈다네. 말뚝이 몇 개인지 이제 다 외웠어.'], ['비가 오면 무릎이 먼저 알지. 구름보다 빠르다네.', (s, w) => w.rain > 0.2], ['밤길에 등이 있으니 별이 덜 보여. 그래도 나는 등이 좋네.', (s) => has(s, 'lamps')], ['젊어서는 나도 광부였네. 사흘 만에 그만뒀지만.'], ['테오네가 돌아왔어. 밭에 사람이 있으니 허수아비도 덜 외로워 보이는구먼.', (s) => s.story.ch >= 3], ['의뢰 게시판도 가끔 봐 주게. 값은 상점보다 후하다네.'], ['가만히 귀를 대 보게. 거인 숨소리가 들리나? …안 들려? 나도 그렇다네.']],
  beom: [['깊은 데 구리가 맑다. 겉에 있는 건 빗물이 다 씻어 갔거든.'], ['보석은 곡괭이로 치지 마라. 바위만 걷어 내고 정으로 살살 해라.', (s) => s.deepest >= 5], ['갱에 들어가면 말수를 줄여라. 돌이 하는 말을 못 듣는다.'], ['다리? 비 오는 날만 빼면 멀쩡하다. 오늘은 안 멀쩡하고.', (s, w) => w.rain > 0.2], ['저 불 보이냐. 올라올 때는 저것만 보고 와라.', (s) => has(s, 'lit')], ['광부는 돌에서 태어난다고들 하지. 우리 어머니가 들으면 역정 내신다.']],
  nuri: [['싸게 사서 비싸게 판다고들 하는데, 저는 비싸게 사서 더 비싸게 팝니다.'], ['비 오는 날은 손님이 없죠. 그래서 비 오는 날 오시는 분은 기억해 둡니다.', (s, w) => w.rain > 0.2], ['밤에는 문을 닫습니다. 어둠 속에서는 금이나 놋이나 똑같아 보이거든요.'], ['브리타 씨 물건은 안 깎습니다. 깎았다가 망치를 본 적이 있어서요.', (s) => has(s, 'fire')], ['장사꾼 속담에, 주머니가 무거우면 걸음이 느리다고 했죠. 덜어 드릴까요?']],
  haemi: [['국물은 새벽부터 끓여. 급하게 끓이면 급한 맛이 나거든.'], ['비요른은 세 그릇 먹고, 브람은 반 그릇 남겨. 솥이 하나라 다행이지.'], ['비 오는 날은 스튜지. 맑은 날도 스튜고.', (s, w) => w.rain > 0.2], ['피프 저 녀석, 지붕 타는 걸 보면 하루에 산을 두 번은 넘겠어.']],
  dodam: [['쇠는 거짓말 안 해. 그래서 편해.'], ['망치는 팔로 치는 게 아니야. 떨어뜨리는 거지.'], ['불 좋다. 이 소리 그리웠어.', (s) => has(s, 'fire')], ['화덕이 식으니까 손도 식더라.', (s) => !has(s, 'fire')], ['네 곡괭이 날, 좀 무뎌졌어. 원석 좋은 거 있으면 가져와.']],
  hansol: [['나무 넘어가는 소리 들어 봤어? 처음엔 한숨 쉬고, 그다음에 울어.'], ['그루터기에도 닷새면 새순이 나. 숲은 뒤끝이 없어.'], ['참나무 숯은 오래가고, 소나무 숯은 빨리 뜨거워. 다들 그렇지 뭐.'], ['비 맞은 나무는 미끄러워. 오늘은 도끼를 꼭 쥐어.', (s, w) => w.rain > 0.2], ['낮잠? 그건 게으른 놈이 자는 거고. 난 점심 먹고 눈만 잠깐 감아.']],
  dolmi: [['돌은 안 급해.'], ['대리석은 예쁘지. 예쁜 건 쉽게 깨지고.'], ['…말 많이 했네, 오늘.'], ['집 주춧돌, 봤다. 반듯하더라.', (s) => s.house && s.house.stage >= 2]],
  bori: [['저 오늘 우물까지 숨 안 쉬고 뛰었어요!'], ['어른들은 왜 앉으면 “아이고” 해요?'], ['깃털이가 그러는데요, 산속에 등이 하나 있대요.', (s) => s.story.side.horse === 3 && !has(s, 'lamp')], ['저 등 이름이 귀환등이래요. 귀한 등인 줄 알았어요.', (s) => has(s, 'lit')], ['비 웅덩이 세 개 밟았어요. 하나는 일부러 안 밟았어요.', (s, w) => w.rain > 0.1], ['발이 먼저 뛰는 거예요. 제가 그런 거 아니에요.']],
  garam: [['숫자는 사람을 속이지 않습니다. 사람이 숫자를 속이지요.'], ['이 마을 장부가 요즘 재미있습니다. 줄어드는 줄만 알았는데 늘더군요.', (s) => s.story.ch >= 4], ['헤이젤 씨 스튜는 장부에 적기 곤란합니다. 값에 비해 너무 맛있어서요.'], ['제 생일은 자주 잊습니다. 마감일은 잊은 적이 없습니다만.']],
  f2: [['이 풀은 멍든 데 붙이고, 저 풀은 마음 상한 데 달여 먹어.'], ['네 할머니한테 약초를 배웠지. 아직도 이름은 헷갈려.'], ['해 지면 이슬 맞지 말고 들어가.'], ['빗자루? 저건 마당 쓰는 거야. 타는 건 집에 있고.']],
  f1: [['우물물이 다시 맑아졌어요. 광산에서 일하는 소리가 나면 꼭 이래요.'], ['돌아올까 말까 했는데, 밤에 등이 켜졌다는 말을 들었어요. 그래서 짐 쌌죠.'], ['빨래는 바람 부는 날이 제일이죠.'], ['널어 둔 속껍질은 저녁에 물을 한 번 더 축이세요. 젖은 채로 해를 봐야 희어져요.', (s) => !!s.story.side.loom], ['덜컥, 탁. 그 소리가 나는 날은 빨래가 빨리 말라요. 정말이에요.', (s) => s.story.side.loom >= 2]],
  m1: [['땅은 사람 떠난 걸 금방 알아요. 돌아온 것도 금방 알고요.'], ['약초괭이 하나 벼려 주실래요? 돌을 치면 날이 도망가요.'], ['밀이 익으면 헤이젤 씨가 파이를 굽는대요. 그때는 꼭 오세요.']],
  m2: [['문은 닫으려고 지키는 게 아닙니다. 돌아올 이들 때문에 지키는 거죠.'], ['밤에 숲에 가실 거면 등을 챙기십시오.'], ['오늘도 이상 없습니다. 이상 없는 게 제 일입니다.'], ['용 말입니까? 열두 해 동안 딱 한 번 봤습니다. 구름이었습니다만.']],
};
const HELLO = {
  maro: (h) => (h < 11 ? '일찍 나왔구먼.' : h < 18 ? '왔는가.' : '저녁은 들었나?'), beom: (h) => (h < 18 ? '왔느냐.' : '무사히 올라왔구나.'), nuri: () => '어서 옵쇼!', haemi: (h) => (h < 10 ? '아침은 먹었어?' : h < 18 ? '배고프지?' : '늦었네. 앉아.'), dodam: () => '왜.', hansol: () => '어이!', dolmi: () => '…음.', bori: () => '저 불렀어요?', garam: () => '안녕하십니까.', f2: () => '오, 젊은이.', f1: () => '안녕하세요!', m1: () => '아, 안녕하세요.', m2: () => '이상 없습니다.',
};

/** 이 사람과 말을 시작한다 → { who, key, node, i } (없으면 null) */
export function startTalk(s, id, wx = { rain: 0 }) {
  const q = stepOf(s), S = s.story; S.met[id] = 1; let key = null; const t = typeof q.talk === 'function' ? q.talk(s) : q.talk;
  if (q.who === id && t) key = t;
  else if (id === 'bori' && past(s, 'mine1') && !S.side.horse) key = 'horse1'; else if (id === 'bori' && S.side.horse === 2) key = 'horse2';
  else if (id === 'nuri' && S.side.quartz === 1 && oreKg(s, 'crystal') >= 4) key = 'quartz2'; else if (id === 'nuri' && !S.side.quartz && S.ch >= 3 && s.deepest >= 5 && !has(s, 'askq')) { key = 'quartz1'; F(s).askq = 1; }
  else if (id === 'haemi' && S.side.cook === 1 && best(s)) key = 'cook2'; else if (id === 'haemi' && S.side.mill === 1 && granite(s)) key = 'mill2'; else if (id === 'haemi' && !S.side.cook && foraged(s) && !has(s, 'askc')) { key = 'cook1'; F(s).askc = 1; } else if (id === 'haemi' && !S.side.mill && past(s, 'dolmi1') && !has(s, 'askm')) { key = 'mill1'; F(s).askm = 1; }
  else if (id === 'f2' && !S.side.herb && !has(s, 'askh')) { key = 'herb1'; F(s).askh = 1; } else if (id === 'f2' && S.side.herb === 1 && herbG(s, 'gosari') >= FERN) key = 'herb2'; else if (id === 'f2' && S.side.herb === 2 && rootOf(s)) key = 'herb3';
  else if (id === 'f1' && S.side.loom === 1 && momCloth(s)) key = 'loom2'; else if (id === 'f1' && S.side.loom === 2 && s.cloth.wear.length) key = 'loom3'; else if (id === 'f1' && !S.side.loom && !has(s, 'askl')) { key = 'loom1'; F(s).askl = 1; }
  return { who: id, key: key || 'chat', node: key ? T[key] : chat(s, id, wx) };
}
const EASY = ['dodam', 'bori', 'hansol'];      // 말을 놓는 사이
/** 할 말이 따로 없을 때: 인사와 잡담, 그 사람이 하는 일 */
function chat(s, id, wx) {
  const L = (C[id] || [['…']]).filter(([, c]) => !c || c(s, wx)), n = s.story.heard[id] = (s.story.heard[id] || 0) + 1, line = L[(n + s.day) % L.length][0], h = s.clock, opt = [];
  asksOf(s).forEach((a, i) => { if (a.who === id && haveAsk(s, a).ok) opt.push([`${askName(a)}, 가져왔${EASY.includes(id) ? '어' : '습니다'}.`, 'thanks', `ask:${i}`]); });      // 게시판에 붙인 부탁을 직접 건넨다
  if (id === 'nuri') { opt.push(['거래합시다.', null, 'panel:shop']); if (s.story.ch >= 3 && s.deepest >= 5 && !s.story.side.quartz) opt.push(['좋은 일거리 있습니까?', 'quartz1']); }
  if (id === 'haemi') { opt.push([`스튜 한 그릇 (${stewPrice(s)}실버)`, null, 'stew', (q) => q.full < 98], [`여행빵 하나 (${FOOD.rice.price}실버)`, null, 'buyrice']); if (s.story.side.cook === 3 && best(s)) opt.push(['만든 음식을 가져왔습니다.', null, 'panel:dish']); if (!s.story.side.cook && foraged(s)) opt.push(['솥을 써 보고 싶습니다.', 'cook1']); if (past(s, 'dolmi1') && !s.story.side.mill) opt.push(['도와드릴 일 있습니까?', 'mill1']); }
  if (id === 'dodam') opt.push(['연장을 보고 싶어.', null, 'panel:smith']);
  if (id === 'dolmi') opt.push(['돌을 팔겠습니다.', null, 'panel:mason']);
  if (id === 'maro') opt.push(['의뢰가 있습니까?', null, 'panel:board']);
  if (id === 'f2' && !s.story.side.herb) opt.push(['약초 다루는 법을 배우고 싶습니다.', 'herb1']); if (id === 'f1' && !s.story.side.loom) opt.push(['베틀 이야기를 듣고 싶습니다.', 'loom1']);
  if (opt.length) opt.push(['다음에 봅시다.', null]);
  return { who: id, say: [HELLO[id] ? HELLO[id](h) : '…', line], opt: opt.length ? opt : null };
}
export const nodeOf = (key) => T[key];
export const lineOf = (s, l) => (typeof l === 'function' ? l(s) : l);
/** 고를 수 있는 말. seen = 이 대화에서 이미 들은 마디(열쇠) — 다시 묻지 않는다(그것뿐이면 남긴다) */
export const optsOf = (s, node, seen = null) => { const L = (node.opt || []).filter((o) => !o[3] || o[3](s)), R = seen ? L.filter((o) => !(o[1] && !o[2] && seen.has(o[1]))) : L; return R.length ? R : L; };
/** 하는 일 문자열을 푼다: 'rice:2|next' → { notes, ev } */
export function runAct(s, act) {
  const ev = [], notes = []; if (!act) return { ev, notes };
  for (const a of act.split('|')) { const [k, ...p] = a.split(':'), r = ACT[k](s, ev, ...p); if (r) notes.push(r); } return { ev, notes };
}
/** 마디를 끝낸다(고른 말 i, 없으면 -1) → { next: 다음 마디 열쇠 | null, ev, notes } */
export function endNode(s, node, i = -1, seen = null) {
  if (i >= 0) { const o = optsOf(s, node, seen)[i], r = runAct(s, o[2]); return { next: o[1] || null, ...r }; }
  const r = runAct(s, node.act); return { next: node.go || null, ...r };
}
/** 귀환등을 켤 수 있는 자리·때 */
export const lampReady = (s) => !!s.story && isStep(s, 'light1') && s.where === 'village' && Math.hypot(s.player.x - 12.75, s.player.z - 4.7) < 1.5;
export const lampHour = (s) => s.clock >= 17.9;

// ---- 업적 ----
export const FEATS = [
  { id: 'first', name: '첫 조각', desc: '광맥을 하나 캤다', ok: (s) => s.stats.mined >= 1 },
  { id: 'timber', name: '넘어간다!', desc: '나무를 한 그루 넘겼다', ok: (s) => (s.stats.trees || 0) >= 1 },
  { id: 'smith', name: '불을 다스리는 손', desc: '쇠를 하나 벼렸다', ok: (s) => (s.stats.forged || 0) >= 1 },
  { id: 'fine', name: '눈에 띄는 솜씨', desc: '가장 좋은 품질로 만들었다', ok: (s) => bestQ(s) >= 3 },
  { id: 'stone', name: '돌과 말하는 법', desc: '돌 다섯 덩이를 떠서 팔았다', ok: (s) => (s.stats.stones || 0) >= 5 },
  { id: 'debt', name: '닫힌 장부', desc: '아버지의 빚을 갚았다', ok: (s) => s.story.loan <= 0 },
  { id: 'home', name: '내 집', desc: '집을 다 지었다', ok: (s) => !!(s.house && s.house.done) },
  { id: 'd5', name: '다섯 길 아래', desc: '5층에 내려갔다', ok: (s) => s.deepest >= 5 },
  { id: 'd10', name: '돌이 우는 곳', desc: '10층에 내려갔다', ok: (s) => s.deepest >= 10 },
  { id: 'd18', name: '거인의 심장', desc: '18층에 내려갔다', ok: (s) => s.deepest >= 18 },
  { id: 'gem', name: '거인의 눈', desc: '보석을 손에 넣었다', ok: (s) => ['emerald', 'ruby', 'sapphire', 'diamond'].some((k) => oreKg(s, k) > 0) },
  { id: 'order', name: '믿을 만한 사람', desc: '의뢰 열 건을 마쳤다', ok: (s) => s.stats.orders >= 10 },
  { id: 'rich', name: '넉넉한 살림', desc: '모두 1만 실버를 벌었다', ok: (s) => s.stats.earned >= 10000 },
  { id: 'herbs', name: '거인의 식탁', desc: '약초 다섯 가지를 다 해 보았다', ok: (s) => Object.keys(s.stats.herbK || {}).length >= 5 },
  { id: 'root', name: '모르게 캐기', desc: '뿌리를 상처 없이 캤다', ok: (s) => (s.stats.clean || 0) >= 1 },
  { id: 'meal', name: '첫 식탁', desc: '내 손으로 한 끼를 지었다', ok: (s) => (s.stats.meals || 0) >= 1 },
  { id: 'taste', name: '솥이 기억하는 맛', desc: '가장 좋은 솜씨로 음식을 지었다', ok: (s) => (s.stats.fine || 0) >= 1 },
  { id: 'cloth', name: '이어 짠 천', desc: '어머니가 짜던 천을 마저 짰다', ok: (s) => s.story.side.loom >= 1 && (s.cloth.made.bolt || 0) >= 1 },
  { id: 'wear', name: '밭에서 어깨까지', desc: '쐐기풀을 베어 옷을 한 벌 지었다', ok: (s) => (s.cloth.made.wear || 0) >= 1 },
  { id: 'wing', name: '바람 한 겹', desc: '고운 쐐기풀 천으로 빼어난 옷을 지었다', ok: (s) => s.cloth.wear.some((w) => w.sae === 2 && w.q === 3) },
  { id: 'horse', name: '깃털이의 귀환', desc: '피프의 나무 그리핀을 찾아 주었다', ok: (s) => s.story.side.horse === 3 },
  { id: 'night', name: '별을 본 사람', desc: '자정이 넘도록 깨어 있었다', ok: (s) => s.clock >= 24 },
  { id: 'lamp', name: '귀환등', desc: '광산 앞에 등을 켰다', ok: (s) => has(s, 'lit') },
];
export { FOLK, present, CLOCK };
