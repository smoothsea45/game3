// asks.mjs — 게시판에 붙는 마을 사람들의 부탁 (순수): 산나물·음식·베·옷·벼린 물건. 원석 의뢰는 sim.mjs의 makeOrder
// 한 번이라도 해 본 일만 부탁받는다. 아침마다 묵은 것은 떨어지고 새로 붙는다(fillAsks). 상점보다 값을 더 쳐 주고 그 일의 솜씨도 는다
// 게시판에서 보내도 되고(panels.js), 부탁한 사람에게 직접 건네도 된다(story.mjs의 chat → 'ask')
import { HERBS, DISHES, DISH_Q, SAE, CLOTH_Q, WEAR, RECIPES, QUALITY, DYE } from './data.mjs';
import { rng, hash } from './world.mjs';
import { gainSkill } from './sim.mjs';
import { herbG, takeHerb } from './gather.mjs';
import { packed, dishValue } from './cook.mjs';
import { boltValue, wearValue, dyeName } from './cloth.mjs';
import { present } from './npc.mjs';

// days = 붙어 있는 날(베·옷은 짓는 데 여러 날이라 길다), pay = 상점 값의 몇 배
export const ASK = { max: 3, days: { herb: 5, dish: 5, goods: 8, bolt: 12, wear: 14 }, pay: { herb: 1.5, dish: 1.6, bolt: 1.35, wear: 1.35, goods: 1.35 } };
// 누가 무엇 때문에: [사람, 까닭, 직접 건네면 하는 말]
const WHY = {
  gosari:  [['f2', '잔칫상에 올릴 것이라 연한 것으로', '연한 데만 꺾었구먼. 상에 올려도 부끄럽지 않겠어.'], ['haemi', '말려 두면 겨우내 먹는다', '삶아서 널어야지. 겨울에 이거 한 줌이면 솥이 산다.']],
  chwi:    [['haemi', '저녁 솥에 넣을 나물이 떨어졌다', '마침 솥이 끓어. 저녁에 들러. 네 건 건더기 많이.'], ['m1', '들에 나가 쌈 싸 먹으려고', '잎이 넓네요. 밥 두 덩이는 싸겠어요.']],
  pyogo:   [['haemi', '국물 낼 것이 없다', '냄새 봐. 이거 하나면 맹물도 국이 돼.'], ['garam', '상단 사람들이 찾는다', '갓이 두툼하군요. 장부에 좋은 물건이라고 적겠습니다.']],
  deodeok: [['f2', '기침이 오래가는 이가 있다', '흠집이 없네. 뿌리가 저 캐인 줄도 모르겠어.'], ['beom', '옛날에 굴 앞에서 구워 먹던 맛이 난다', '…흙냄새가 그대로구나. 네 아비도 이걸 좋아했다.']],
  doraji:  [['f2', '말려 두고 겨울에 달이려 한다', '볕에 며칠이면 마르지. 겨울에 목이 쉬거든 찾아오게.'], ['maro', '이맘때면 목이 쉰다', '고맙네. 내일은 목소리가 좀 나오겠구먼.']],
  guk:     [['beom', '이가 성치 않아 맑은 국이 좋다', '…속이 풀린다. 잘 끓였다.'], ['f2', '앓는 이에게 먹일 것이다', '간이 순하네. 앓는 사람 입에는 이게 맞아.']],
  toen:    [['dolmi', '돌을 지고 나면 짭짤한 국이 당긴다', '…짜다. 좋다.'], ['hansol', '산에서 내려오면 뜨거운 국이 제일이다', '크으. 이 맛에 산에서 내려오지.']],
  bap:     [['m1', '일손이 바빠 밥 지을 틈이 없다', '아, 살았다. 호미 들고 먹을게요.'], ['bori', '오늘은 밥이면 다 좋아요', '누룽지도 있어요? 없어요? 그래도 좋아요!']],
  gui:     [['hansol', '고기 대신 이거면 된다', '고기보다 낫네. 고기한테는 비밀이야.'], ['m2', '문 앞에서 냄새만 맡았다', '감사합니다. 오늘 순찰은 조금 늦겠습니다.']],
  dora:    [['maro', '밤새 기침을 했다', '쌉쌀하니 목이 트이는구먼.'], ['f1', '물일을 하면 입맛이 없다', '아삭아삭하네요. 밥 한 그릇 더 먹겠어요.']],
  gosa:    [['nuri', '손님상에 올린다', '이건 제가 먹겠습니다. 손님상은… 내일 차리죠.'], ['maro', '옛 맛이 그립다', '어릴 적 먹던 맛이네. 어머니가 들기름을 아끼지 않으셨지.']],
  bolt:    [['nuri', '아랫마을 장에 내갈 것을 찾는다', '올이 고르네요. 구름골 베라고 크게 써 붙이겠습니다.'], ['f1', '홑이불을 새로 꾸미려 한다', '결이 시원해요. 여름이 기다려지네요.'], ['garam', '상단이 값을 쳐 준다', '세어 봤습니다. 새 수가 맞습니다. 드문 일입니다.']],
  wear:    [['haemi', '불 앞에 서면 땀에 젖는다', '어머, 바람이 들어온다. 솥 앞에서 이런 호사를 다 하네.'], ['garam', '먼 길에 입을 것이다', '가볍군요. 길이 짧아지겠습니다.'], ['m1', '밭에서 입을 홑옷이 있어야겠다', '아까워서 밭에 못 입겠어요. 아니, 입을게요.'], ['m2', '한여름에도 문은 지킨다', '갑옷보다 낫습니다. 이상 없습니다.']],
  nails:   [['hansol', '지붕널이 들떴다', '곧네. 이런 못은 한 번에 들어가.'], ['dolmi', '썰매 바닥이 벌어졌다', '…단단하다.']],
  hoe:     [['m1', '김매던 것이 다 닳았다', '날이 섰네요! 돌을 만나도 안 도망가겠어요.'], ['f2', '뿌리 캘 때 쓴다', '손에 딱 붙네. 산이 놀라겠어.']],
  sickle:  [['m1', '벨 것이 밀렸다', '오늘 안에 다 베겠는데요.'], ['f1', '냇가 풀이 키를 넘는다', '이제 빨래터까지 길이 나겠어요.']],
  bowl:    [['haemi', '손님상에 놓을 그릇이 모자란다', '번쩍번쩍하네. 국밥이 출세했어.'], ['nuri', '찾는 이가 있다', '이건 부르는 게 값입니다. 제가 부르겠지만요.']],
};
const SKILL = { herb: 'herb', dish: 'cook', bolt: 'weave', wear: 'weave', goods: 'smith' }, r5 = (v) => Math.ceil(v / 5) * 5;
export const asksOf = (s) => s.asks || [];
export const askLeft = (s, a) => ASK.days[a.k] - (s.day - a.d);

/** 해 본 일마다 부탁받을 수 있는 것 [갈래, 이름] */
export function known(s) {
  const K = s.stats.herbK || {}, M = (s.kitchen && s.kitchen.made) || {}, C = s.cloth || { made: {} }, L = [];
  for (const k of Object.keys(HERBS)) if (K[k]) L.push(['herb', k]);
  for (const k of Object.keys(DISHES)) if (M[k] && !DISHES[k].pre && !DISHES[k].tame) L.push(['dish', k]);
  if (C.made.bolt) L.push(['bolt', 'bolt']); if (C.made.wear) L.push(['wear', 'wear']);
  if (s.stats.forged) for (const k of Object.keys(RECIPES)) if (RECIPES[k].sell) L.push(['goods', k]);
  return L.filter(([, id]) => who(s, id).length);
}
const who = (s, id) => { const P = present(s); return WHY[id].map((e, i) => [e[0], i]).filter(([w]) => P.includes(w)); };

function make(s, [k, id], r) {
  const W = who(s, id), [w, t] = W[Math.floor(r() * W.length)], a = { k, id, who: w, t, d: s.day };
  if (k === 'herb') { a.n = (HERBS[id].how === 'dig' ? 120 : 80) + 20 * Math.floor(r() * 5); a.reward = r5(HERBS[id].value * a.n / 100 * ASK.pay.herb); a.xp = 1 + a.n / 100; }
  else if (k === 'dish') { a.q = Math.min(2, Math.max(0, s.kitchen.made[id] - 1 - (r() < 0.6 ? 1 : 0))); a.reward = r5(dishValue(id, a.q) * ASK.pay.dish); a.xp = 1.5 + 0.5 * a.q; }
  else if (k === 'goods') { a.q = Math.min(2, Math.floor((s.skills.smith.lv - 1) / 2 * r() * 1.4)); a.reward = r5(RECIPES[id].sell * QUALITY[a.q].k * ASK.pay.goods); a.xp = 2 + 0.5 * a.q; }
  else {      // 베·옷: 새 수·솜씨·빛깔(쪽독이 있을 때만). 지금 솜씨로 될 만한 것까지
    const lv = s.skills.weave.lv, top = SAE.filter((e) => e.need <= lv).length - 1; a.sae = Math.min(top, Math.floor(r() * (top + 1))); a.q = Math.min(2, Math.floor(r() * (1 + lv / 4))); a.c = s.cloth.vat && r() < 0.6 ? DYE[1 + Math.floor(r() * Math.min(4, 1 + lv / 2))][0] : 0;
    const ref = { sae: a.sae, q: a.q, w: 0.8, c: a.c }; a.reward = r5((k === 'bolt' ? boltValue(ref) : wearValue(ref)) * ASK.pay[k]); a.xp = (k === 'bolt' ? 2 : 3) + 0.5 * a.q;
  }
  return a;
}
/** 아침마다: 날이 다 된 부탁은 떨어지고, 빈자리에 새로 붙는다 */
export function fillAsks(s) {
  s.asks = asksOf(s).filter((a) => askLeft(s, a) > 0); const L = known(s), r = rng(hash(s.seed, s.day, 905 + 31 * (s.asked || 0)));
  while (s.asks.length < Math.min(ASK.max, Math.ceil(L.length / 2))) {
    const kinds = [...new Set(L.map(([k]) => k))].filter((k) => !s.asks.some((a) => a.k === k)), from = L.filter(([k, id]) => (!kinds.length || kinds.includes(k)) && !s.asks.some((a) => a.id === id)); if (!from.length) break;      // 되도록 갈래가 겹치지 않게
    s.asks.push(make(s, from[Math.floor(r() * from.length)], r));
  }
  return s.asks;
}
export function rerollAsks(s) { s.asked = (s.asked || 0) + 1; s.asks = []; return fillAsks(s); }

// ---- 내줄 것 ----
const cost = { bolt: boltValue, wear: wearValue };
/** 이 부탁에 내줄 수 있는 것들 (싼 것부터). 입고 있는 옷과 어머니의 베는 빼 둔다 */
const fits = (s, a) => (a.k === 'dish' ? packed(s).filter((e) => e.k === a.id && e.q >= a.q).sort((x, y) => x.q - y.q) : (s.cloth[a.k] || []).filter((e) => !e.mom && e.id !== s.cloth.worn && e.sae >= a.sae && e.q >= a.q && (a.c ? e.c >= a.c - 0.02 : true)).sort((x, y) => cost[a.k](x) - cost[a.k](y)));
const pile = (s, a) => { const n = s.goods[a.id] || 0, Q = (s.qual && s.qual[a.id]) || []; let hi = 0; for (let q = Math.max(1, a.q); q < 4; q++) hi += Q[q] || 0; return a.q ? Math.min(n, hi) : n; };
export function haveAsk(s, a) { const need = a.k === 'herb' ? a.n : 1, have = a.k === 'herb' ? Math.floor(herbG(s, a.id)) : a.k === 'goods' ? pile(s, a) : fits(s, a).length; return { have, need, ok: have >= need }; }
export function giveAsk(s, i) {
  const a = asksOf(s)[i]; if (!a) return { ok: false }; if (!haveAsk(s, a).ok) return { ok: false, why: 'less' };
  if (a.k === 'herb') takeHerb(s, a.id, a.n);
  else if (a.k === 'goods') { const Q = s.qual && s.qual[a.id]; s.goods[a.id] -= 1; if (Q) { let q = a.q; while (q < 4 && !(Q[q] > 0)) q++; if (q < 4) Q[q] -= 1; } if (s.goods[a.id] <= 0) { delete s.goods[a.id]; if (s.qual) delete s.qual[a.id]; } }
  else { const e = fits(s, a)[0], L = a.k === 'dish' ? s.kitchen.pack : s.cloth[a.k]; L.splice(L.indexOf(e), 1); }
  s.money += a.reward; s.stats.earned = (s.stats.earned || 0) + a.reward; s.stats.orders += 1; s.stats.asks = (s.stats.asks || 0) + 1; s.asks.splice(i, 1);
  return { ok: true, ask: a, reward: a.reward, skill: SKILL[a.k], skillUp: gainSkill(s, SKILL[a.k], a.xp) };
}

// ---- 적힌 글 ----
export function askName(a) {
  if (a.k === 'herb') return `${HERBS[a.id].name} ${a.n}g`; if (a.k === 'dish') return `${a.q ? `${DISH_Q[a.q]} ` : ''}${DISHES[a.id].name} 한 그릇`;
  if (a.k === 'goods') return `${a.q ? `${QUALITY[a.q].name} ` : ''}${RECIPES[a.id].name}`; const c = a.c ? `${dyeName(a.c)} ` : '', q = a.q ? `${CLOTH_Q[a.q]} ` : '';
  return a.k === 'bolt' ? `${q}${c}${SAE[a.sae].name} 한 감` : `${q}${c}${a.sae ? `${SAE[a.sae].name} 적삼` : WEAR.jeoksam.name} 한 벌`;
}
export const askWhy = (a) => WHY[a.id][a.t][1];
export const askThanks = (a) => WHY[a.id][a.t][2];
export const askSkill = (a) => SKILL[a.k];
