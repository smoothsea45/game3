// asks.mjs — 게시판에 붙는 마을 사람들의 부탁 (순수): 약초·음식·천·옷·벼린 물건. 원석 의뢰는 sim.mjs의 makeOrder
// 한 번이라도 해 본 일만 부탁받는다. 아침마다 묵은 것은 떨어지고 새로 붙는다(fillAsks). 상점보다 값을 더 쳐 주고 그 일의 솜씨도 는다
// 게시판에서 보내도 되고(panels.js), 부탁한 사람에게 직접 건네도 된다(story.mjs의 chat → 'ask')
import { coin } from './book.mjs';
import { HERBS, DISHES, DISH_Q, SAE, CLOTH_Q, RECIPES, QUALITY, DYE } from './data.mjs';
import { rng, hash } from './world.mjs';
import { gainSkill } from './sim.mjs';
import { herbG, takeHerb } from './gather.mjs';
import { packed, dishValue } from './cook.mjs';
import { boltValue, wearValue, dyeName } from './cloth.mjs';
import { present } from './npc.mjs';

// days = 붙어 있는 날(천·옷은 짓는 데 여러 날이라 길다), pay = 상점 값의 몇 배
export const ASK = { max: 3, days: { herb: 5, dish: 5, goods: 8, bolt: 12, wear: 14 }, pay: { herb: 1.5, dish: 1.6, bolt: 1.35, wear: 1.35, goods: 1.35 } };
// 누가 무엇 때문에: [사람, 까닭, 직접 건네면 하는 말]
const WHY = {
  gosari:  [['f2', '약을 달이는데 연한 순이 모자라다', '연한 데만 꺾었구먼. 솥이 좋아하겠어.'], ['haemi', '봄 손님은 이것부터 찾는다', '똑똑 부러지는 것 좀 봐. 이건 소금만 쳐도 되겠다.']],
  chwi:    [['haemi', '저녁 솥에 넣을 잎이 떨어졌다', '마침 솥이 끓어. 저녁에 들러. 네 건 건더기 많이.'], ['m1', '빵에 끼워 들에 나가려고', '잎이 넓네요. 빵 두 덩이는 싸겠어요.']],
  pyogo:   [['haemi', '국물 낼 것이 없다', '냄새 봐. 이거 하나면 맹물도 수프가 돼.'], ['garam', '왕도에서 찾는 이가 있다', '갓 끝이 아직 말려 있군요. 장부에 좋은 물건이라고 적겠습니다.']],
  deodeok: [['f2', '앓고 난 이에게 단 것을 먹이려 한다', '흠집이 없네. 꿀 없이도 달겠어.'], ['beom', '옛날에 갱 앞에서 구워 먹던 맛이 난다', '…흙냄새가 그대로구나. 네 아비는 이걸 재에 묻어 두고 갱에 들어갔다. 나올 때쯤이면 익는다고.']],
  doraji:  [['f2', '말려 두고 겨울에 달이려 한다', '볕에 며칠이면 마르지. 겨울에 목이 쉬거든 찾아오게.'], ['maro', '이맘때면 목이 쉰다', '고맙네. 내일은 목소리가 좀 나오겠구먼.']],
  guk:     [['beom', '이가 성치 않아 맑은 수프가 좋다', '…속이 풀린다. 잘 끓였다.'], ['f2', '앓는 이에게 먹일 것이다', '간이 순하네. 앓는 이 입에는 이게 맞아.']],
  toen:    [['dolmi', '돌을 지고 나면 짭짤한 게 당긴다', '…짜다. 좋다.'], ['hansol', '산에서 내려오면 뜨거운 수프가 제일이다', '크으. 이 맛에 산에서 내려오지.']],
  bap:     [['m1', '일손이 바빠 끼니 챙길 틈이 없다', '아, 살았다. 괭이 들고 먹을게요.'], ['bori', '오늘은 따뜻하면 다 좋아요', '바닥에 눌은 것도 있어요? 없어요? 그래도 좋아요!']],
  gui:     [['hansol', '고기 대신 이거면 된다', '고기보다 낫네. 고기한테는 비밀이야.'], ['m2', '문 앞에서 냄새만 맡았다', '감사합니다. 오늘 순찰은 조금 늦겠습니다.']],
  dora:    [['maro', '밤새 기침을 했다', '쌉쌀하니 목이 트이는구먼.'], ['f1', '종일 물에 있으면 입맛이 없다', '아삭아삭하네요. 빵 하나 더 먹겠어요.']],
  gosa:    [['nuri', '손님 식탁에 올린다', '이건 제가 먹겠습니다. 손님 식탁은… 내일 차리죠.'], ['maro', '옛 맛이 그립다', '어릴 적 먹던 맛이네. 어머니가 호두기름을 아끼지 않으셨지.']],
  bolt:    [['nuri', '아랫마을 장에 내갈 것을 찾는다', '올이 고르네요. 루멘데일 천이라고 크게 써 붙이겠습니다.'], ['f1', '홑이불을 새로 꾸미려 한다', '결이 시원해요. 냇물을 덮고 자는 것 같겠어요.'], ['garam', '길드가 값을 쳐 준다', '세어 봤습니다. 올 수가 맞습니다. 드문 일입니다.']],
  wear:    [['haemi', '불 앞에 서면 땀에 젖는다', '어머, 바람이 들어온다. 솥 앞에서 이런 호사를 다 하네.'], ['garam', '먼 길에 입을 것이다', '가볍군요. 길이 짧아지겠습니다.'], ['m1', '밭에서 입을 홑옷이 있어야겠다', '아까워서 밭에 못 입겠어요. 아니, 입을게요.'], ['m2', '한여름에도 문은 지킨다', '갑옷보다 낫습니다. 이상 없습니다.']],
  nails:   [['hansol', '지붕널이 들떴다', '곧네. 이런 못은 한 번에 들어가.'], ['dolmi', '썰매 바닥이 벌어졌다', '…단단하다.']],
  hoe:     [['m1', '김매던 것이 다 닳았다', '날이 섰네요! 돌을 만나도 안 도망가겠어요.'], ['f2', '뿌리 캘 때 쓴다', '손에 딱 붙네. 올해는 무릎이 덜 아프겠어.']],
  sickle:  [['m1', '벨 것이 밀렸다', '오늘 안에 다 베겠는데요.'], ['f1', '냇가 풀이 키를 넘는다', '이제 냇가까지 길이 나겠어요.']],
  bowl:    [['haemi', '손님 식탁에 놓을 그릇이 모자란다', '번쩍번쩍하네. 스튜가 출세했어.'], ['nuri', '찾는 이가 있다', '이건 부르는 게 값입니다. 제가 부르겠지만요.']],
  knife:   [['haemi', '부엌칼이 닳아 꼬챙이가 됐다', '양파가 소리도 없이 썰리네. 손가락 조심해야겠다.'], ['f2', '마른 뿌리를 썰어야 한다', '날이 얇네. 뿌리가 썰린 줄도 모르겠어.']],
  shoe:    [['m1', '밭 가는 말이 편자를 잃었다', '딱 맞아요. 오늘은 말도 저도 안 절겠네요.'], ['garam', '왕도까지 타고 갈 말이 있다', '네 짝 가운데 이것만 반듯합니다. 나머지 셋이 부끄럽겠군요.']],
  spoon:   [['maro', '옆 마을에 아기가 태어났다', '은수저를 물고 태어난 셈이구먼. 잘 클 게야.'], ['nuri', '은수저를 찾는 손님이 있다', '은은 거짓말을 못 합니다. 달아 보면 되니까요.']],
  sring:   [['m2', '어머니 생신이 다가온다', '감사합니다. 또 아껴 두고 안 끼시겠지만요.'], ['f1', '빨래하다가 냇물에 하나 흘렸다', '이번엔 빼 두고 빨게요. 냇물이 반지를 좋아해서요.']],
  gring:   [['garam', '길드장에게 보낼 것이다', '무게가 눈금에 딱 맞습니다. 드문 일입니다.'], ['nuri', '혼인을 앞둔 손님이 있다', '이런 건 포장이 절반인데, 이번엔 포장이 지겠네요.']],
  plate:   [['haemi', '나무 접시가 다 갈라졌다', '닦으면 달빛 같네. 오늘은 손님보다 접시를 먼저 봤어.'], ['garam', '길드 식탁에 놓는다', '긁힌 데가 없군요. 아깝게도 저희는 앉아서 먹을 틈이 없습니다.']],
  bell:    [['maro', '아침을 알리던 종에 금이 갔다', '소리가 맑구먼. 늦잠 자는 이들한테는 미안하게 됐네.'], ['m2', '문에 달아 둘 종이 있어야 한다', '언덕 너머까지 들리겠습니다. 이제 소리 지르지 않아도 됩니다.']],
  rstone:  [['maro', '글씨가 자꾸 작아진다', '허허, 글씨가 작아진 게 아니었구먼.'], ['garam', '장부 글씨가 잘다', '잘 보입니다. 제가 틀린 데도 하나 보이는군요. 못 본 걸로 하시지요.']],
  pane:    [['m2', '순찰 등이 바람에 꺼진다', '바람이 불어도 안 꺼집니다. 밤이 한 뼘 멀어졌습니다.'], ['beom', '옛 등의 창이 깨진 채다', '…맑구나. 그때 이런 등이었으면 조금 더 멀리 봤을 거다.']],
  rgarnet: [['f1', '잔칫날 낄 것이 하나 있었으면 한다', '산딸기 같아요. 먹고 싶어지는 게 흠이네요.'], ['nuri', '붉은 알을 찾는 손님이 있다', '불 앞에 대면 속까지 붉죠. 이런 건 저녁에 팔아야 합니다.']],
  remerald: [['garam', '길드장 부인이 찾는다', '초록이 깊군요. 값은 묻지 말라 하셨으니 묻지 않겠습니다.'], ['nuri', '왕도에 보낼 물건이다', '이런 게 가게에 있으면 잠을 못 잡니다. 얼른 보내고 자겠습니다.']],
  rsapphire: [['garam', '왕도 수도원장의 반지에 이 돌을 쓴다', '하늘빛이라 쓴다더군요. 저는 무게만 봅니다.'], ['nuri', '푸른 알이 아니면 안 된다는 손님이다', '하늘을 조금 떼어 온 것 같네요. 표 나지 않을 만큼만요.']],
  rruby:   [['garam', '왕도 세공인이 놀랄 것을 찾는다', '…장부에 적기 전에 한 번만 더 보겠습니다.'], ['nuri', '가장 비싼 반지를 달라는 손님이다', '제 가게를 다 팔아도 반쪽밖에 못 사겠는데요. 다행히 제가 사는 게 아닙니다.']],
  rdiamond: [['garam', '이름을 밝히지 않은 분이 찾는다', '세상에서 가장 단단한 돌이라지요. 용케 다듬으셨습니다.'], ['nuri', '부르는 게 값이라는 손님이다', '손이 떨려서 포장을 못 하겠습니다. 그냥 쥐고 뛰겠습니다.']],
};
const SKILL = { herb: 'herb', dish: 'cook', bolt: 'weave', wear: 'weave', goods: 'smith' }, r5 = (v) => Math.ceil(v / 5) * 5;
export const asksOf = (s) => s.asks || [];
export const askLeft = (s, a) => ASK.days[a.k] - (s.day - a.d);

/** 해 본 일마다 부탁받을 수 있는 것 [갈래, 이름] */
export function known(s) {
  const K = s.stats.herbK || {}, M = (s.kitchen && s.kitchen.made) || {}, C = s.cloth || { made: {} }, L = [];
  for (const k of Object.keys(HERBS)) if (K[k]) L.push(['herb', k]);
  for (const k of Object.keys(DISHES)) if (M[k] && !DISHES[k].tame) L.push(['dish', k]);
  if (C.made.bolt) L.push(['bolt', 'bolt']); if (C.made.wear) L.push(['wear', 'wear']);
  const mk = s.stats.made || {}; for (const [k, R] of Object.entries(RECIPES)) if (R.sell && (mk[k] || s.stats.forged && !R.how && !R.smith)) L.push(['goods', k]);      // 반지·붓기·보석은 한 번 만들어 봐야
  return L.filter(([, id]) => who(s, id).length);
}
const who = (s, id) => { const P = present(s); return WHY[id].map((e, i) => [e[0], i]).filter(([w]) => P.includes(w)); };

function make(s, [k, id], r) {
  const W = who(s, id), [w, t] = W[Math.floor(r() * W.length)], a = { k, id, who: w, t, d: s.day };
  if (k === 'herb') { a.n = (HERBS[id].how === 'dig' ? 120 : 80) + 20 * Math.floor(r() * 5); a.reward = r5(HERBS[id].value * a.n / 100 * ASK.pay.herb); a.xp = 1 + a.n / 100; }
  else if (k === 'dish') { a.q = Math.min(2, Math.max(0, s.kitchen.made[id] - 1 - (r() < 0.6 ? 1 : 0))); a.reward = r5(dishValue(id, a.q) * ASK.pay.dish); a.xp = 1.5 + 0.5 * a.q; }
  else if (k === 'goods') { a.q = Math.min(2, Math.floor((s.skills.smith.lv - 1) / 2 * r() * 1.4)); a.reward = r5(RECIPES[id].sell * QUALITY[a.q].k * ASK.pay.goods); a.xp = 2 + 0.5 * a.q; }
  else {      // 천·옷: 올 수·솜씨·빛깔(염색통이 있을 때만). 지금 솜씨로 될 만한 것까지
    const lv = s.skills.weave.lv, top = SAE.filter((e) => e.need <= lv).length - 1; a.sae = Math.min(top, Math.floor(r() * (top + 1))); a.q = Math.min(2, Math.floor(r() * (1 + lv / 4))); a.c = s.cloth.vat && r() < 0.6 ? DYE[1 + Math.floor(r() * Math.min(4, 1 + lv / 2))][0] : 0;
    const ref = { sae: a.sae, q: a.q, w: 0.8, c: a.c }; a.reward = r5((k === 'bolt' ? boltValue(ref) : wearValue(ref)) * ASK.pay[k]); a.xp = (k === 'bolt' ? 2 : 3) + 0.5 * a.q;
  }
  return a;
}
/** 아침마다: 날이 다 된 부탁은 떨어지고, 빈자리에 새로 붙는다 */
export function fillAsks(s) {
  if (s.life) return (s.asks = []);      // 누나의 집 이야기의 부탁은 원고가 온 뒤에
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
/** 이 부탁에 내줄 수 있는 것들 (싼 것부터). 입고 있는 옷과 어머니의 천은 빼 둔다 */
const fits = (s, a) => (a.k === 'dish' ? packed(s).filter((e) => e.k === a.id && e.q >= a.q).sort((x, y) => x.q - y.q) : (s.cloth[a.k] || []).filter((e) => !e.mom && e.id !== s.cloth.worn && e.sae >= a.sae && e.q >= a.q && (a.c ? e.c >= a.c - 0.02 : true)).sort((x, y) => cost[a.k](x) - cost[a.k](y)));
const pile = (s, a) => { const n = s.goods[a.id] || 0, Q = (s.qual && s.qual[a.id]) || []; let hi = 0; for (let q = Math.max(1, a.q); q < 4; q++) hi += Q[q] || 0; return a.q ? Math.min(n, hi) : n; };
export function haveAsk(s, a) { const need = a.k === 'herb' ? a.n : 1, have = a.k === 'herb' ? Math.floor(herbG(s, a.id)) : a.k === 'goods' ? pile(s, a) : fits(s, a).length; return { have, need, ok: have >= need }; }
export function giveAsk(s, i) {
  const a = asksOf(s)[i]; if (!a) return { ok: false }; if (!haveAsk(s, a).ok) return { ok: false, why: 'less' };
  if (a.k === 'herb') takeHerb(s, a.id, a.n);
  else if (a.k === 'goods') { const Q = s.qual && s.qual[a.id]; s.goods[a.id] -= 1; if (Q) { let q = a.q; while (q < 4 && !(Q[q] > 0)) q++; if (q < 4) Q[q] -= 1; } if (s.goods[a.id] <= 0) { delete s.goods[a.id]; if (s.qual) delete s.qual[a.id]; } }
  else { const e = fits(s, a)[0], L = a.k === 'dish' ? s.kitchen.pack : s.cloth[a.k]; L.splice(L.indexOf(e), 1); }
  coin(s, a.reward, 'ask'); s.stats.earned = (s.stats.earned || 0) + a.reward; s.stats.orders += 1; s.stats.asks = (s.stats.asks || 0) + 1; s.asks.splice(i, 1);
  return { ok: true, ask: a, reward: a.reward, skill: SKILL[a.k], skillUp: gainSkill(s, SKILL[a.k], a.xp) };
}

// ---- 적힌 글 ----
export function askName(a) {
  if (a.k === 'herb') return `${HERBS[a.id].name} ${a.n}g`; if (a.k === 'dish') return `${a.q ? `${DISH_Q[a.q]} ` : ''}${DISHES[a.id].name} 한 그릇`;
  if (a.k === 'goods') return `${a.q ? `${QUALITY[a.q].name} ` : ''}${RECIPES[a.id].name}`; const c = a.c ? `${dyeName(a.c)} ` : '', q = a.q ? `${CLOTH_Q[a.q]} ` : '';
  return a.k === 'bolt' ? `${q}${c}${SAE[a.sae].name} 한 필` : `${q}${c}${SAE[a.sae].wear} 한 벌`;
}
export const askWhy = (a) => WHY[a.id][a.t][1];
export const askThanks = (a) => WHY[a.id][a.t][2];
export const askSkill = (a) => SKILL[a.k];
