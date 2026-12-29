// panels.js — 창(양피지 한 장): 상점·대장간·집·집터·가마·마당·채석·의뢰·광산·솥·길쌈 마당(평상·베틀·쪽독)·꾸러미(일지·상태·가방·숙련·약도·설정)·쉬어 가기
// 상태를 읽어 그리고, 누르면 sim.mjs의 함수를 부른다. 규칙은 없다
import * as S from './sim.mjs';
import * as ST from './tale.mjs';
import { ITEMS, ORES, AXES, LIVING, FOOD, HUNGER, DEBT_RATE, STONES, BLOCKS, levelBonus, xpNeed, TREES, TOOLS, HOUSE, SUPPLY, SKILLS, skillNeed, KILN, WOOD, SMITHY, METALS, QUALITY, IRONBAR, CHARCOAL, RECIPES, HERBS, HERB, DISHES, PANTRY, COOK, MEAL_FX, DISH_Q, SAE, CLOTH, CLOTH_Q, WEAR, HOSTS, rockOf, metalText } from './data.mjs';
import { MAT_NAME, missing } from './house.mjs';
import * as G from './gather.mjs';
import * as CK from './cook.mjs';
import * as CL from './cloth.mjs';
import * as AK from './asks.mjs';
import { fireKg } from './woodyard.mjs';
import { FOLK } from './npc.mjs';
import { sums, WHY } from './book.mjs';
import { oresAt } from './world.mjs';
import { ic, lump, lumpName, rich, esc, gl, win, card, req } from './ui.js';
import { drawMap } from './map.js';
import { createLifePanels, foodCards } from './lifepanels.js';

// 설명: 접어 두고 필요할 때만 펼친다
const hint = (t) => `<details class="hint"><summary>설명</summary>${t}</details>`;
const dot = (item) => lump(item, 0, 1);
const TIER = { iron: 1, copper: 1, tin: 2, garnet: 2, crystal: 2, silver: 3, gold: 4, emerald: 5, sapphire: 5, ruby: 5, diamond: 6 };
const barIcon = (k) => `${k}bar`;
const recipeIcon = (k) => ({ hoe: 'homi', cpick: 'pick2', ipick: 'pick3', gpick: 'pick4', iaxe: 'axe2', nails: 'nails', bowl: 'bowl', sickle: 'sickle', saw: 'saw', adze: 'adze' }[k] || `g_${k}`);
const MAT_ICON = { stone: 'granite', thatch: 'thatch', clay: 'clay' };
const HOLD_ICON = { rice: 'grain', jang: 'jang', salt: 'salt', oil: 'oil', honey: 'honey' }, dishIcon = (k) => `d_${k}`;
const fxRange = (k) => { const f = MEAL_FX[DISHES[k].fx], p = (x) => Math.round(x * 100); return f ? f.text.replace('$', `${p(f.v[0])}~${p(f.v[3])}`) : ''; };
const pct = (a, b, c = '') => `<div class="meter ${c}"><i style="width:${Math.max(0, Math.min(100, (a / b) * 100))}%"></i></div>`;
const stat = (name, val, sub = '', meter = '') => `<div class="stat"><span>${name}</span><b>${val}</b>${meter}${sub ? `<small>${sub}</small>` : ''}</div>`;
const freshName = (f) => (f >= 0.6 ? '아직 싱싱하다' : f >= 0.35 ? '조금 시들었다' : '시들었다'), stateName = (q) => (q >= 0.85 ? '좋다' : q >= 0.6 ? '쓸 만하다' : '거칠다');
const toneIcon = (k, b) => `${k}${b.c < 0.10 ? 0 : b.c < 0.42 ? 1 : b.c < 0.70 ? 2 : 3}`, evenName = (q) => (q >= 0.85 ? '아주 고르다' : q >= 0.65 ? '고르다' : q >= 0.45 ? '들쭉날쭉하다' : '거칠다'), whiteName = (w) => (w >= 0.75 ? '눈처럼 희다' : w >= 0.45 ? '희어졌다' : '누렇다');
const none = (icon, t) => `<div class="none">${ic(icon, 72)}<p>${t}</p></div>`;
export const cargoName = (sl) => (sl.kind === 'logs' ? `통나무 ${sl.logs.length}토막` : sl.kind === 'fire' ? '장작' : STONES[sl.stone].name);
const cargoIcon = (sl) => (sl.kind === 'logs' || sl.kind === 'fire' ? 'log' : sl.stone);

/** A = 진입점이 주는 것들 (app.js에서 만든다) */
export function createPanels(A) {
  const { $, sfx, toast, save, opt } = A;
  let panel = null, panelKey = '', shopTab = 'sell', menuTab = 'log', forgeTab = 'smelt', bedKey = null, sel = null, resetArmed = 0, dropArmed = 0;
  const purse = (s) => `💰<b>${s.money.toLocaleString()}</b>`;
  const LP = createLifePanels(A, { hint, stat, purse });      // 누나의 집 이야기(s.life)일 때의 창

  // ---- 짐 칸(가방·상점·집 광이 같이 쓴다) ----
  function lumpItems(s, list = s.ores) {
    return [...list].sort((a, b) => TIER[b.item] - TIER[a.item] || S.lumpValue(b) - S.lumpValue(a)).map((L) => ({ key: `L${L.id}`, L, icon: lumpName(L.item, L.id, L.p), n: `${L.w}`, unit: 'kg', tier: TIER[L.item], name: `${ITEMS[L.item].name} ${ORES[L.item].glow ? '결정' : '원석'}`, value: S.lumpValue(L) }));
  }
  /** 다래끼에 든 것 (종류마다 한 칸) */
  function herbItems(s) {
    return Object.keys(HERBS).filter((k) => G.herbG(s, k) > 0).map((k) => { const L = s.basket.filter((e) => e.k === k), g = G.herbG(s, k), avg = (f) => L.reduce((a, e) => a + f(e) * e.g, 0) / g; return { key: `H${k}`, herb: k, icon: k, n: g, unit: 'g', tier: 1, name: HERBS[k].name, desc: HERBS[k].desc, value: G.herbValue(s, k), rows: [['상태', stateName(avg((e) => e.q))], ['싱싱함', L.every((e) => e.d === s.day) ? '오늘 캤다' : freshName(avg((e) => G.freshOf(s, e)))]] }; });
  }
  function restItems(s) {
    const out = [];
    if (s.rice) out.push({ key: 'rice', icon: 'rice', n: s.rice, tier: 0, name: FOOD.rice.name, desc: `배 +${FOOD.rice.full}`, act: `<button id="eatNow" class="big prim" ${s.full < 99.5 ? '' : 'disabled'}>먹기</button>` });
    if (s.story && s.story.side.horse === 2) out.push({ key: 'horse', icon: 'log', n: 1, tier: 0, name: '나무 그리핀 깃털이', desc: '피프가 찾던 그리핀. 부리가 까매졌다' });
    if (s.story && s.story.flags.lamp && !s.story.flags.lit) out.push({ key: 'relic', icon: 'lamp', n: 1, tier: 0, name: '아버지의 등', desc: '옆에 난 흠집. 속의 초는 밑동까지 탔다' });
    CK.packed(s).forEach((e, i) => out.push({ key: `P${i}`, icon: dishIcon(e.k), n: 1, unit: '그릇', tier: 1 + e.q, name: CK.dishName(e.k, e.q), desc: `배 +${CK.fullOf(e.k, e.q)} · ${CK.fxText(e.k, e.q)}`, rows: [['만든 날', e.d === s.day ? '오늘' : '어제 · 오늘까지 먹는다']], act: `<button class="big prim" data-eatpack="${i}">먹기</button>` }));
    if (s.charcoal) out.push({ key: 'char', icon: 'charcoal', n: s.charcoal, unit: 'kg', tier: 0, name: '숯', desc: '제련로와 화덕에 쓴다' });
    for (const [k, v] of Object.entries(s.metal)) if (v > 0) out.push({ key: `M${k}`, icon: barIcon(k), n: METALS[k].fine ? Math.round(v * 1000) : v, unit: METALS[k].fine ? 'g' : 'kg', tier: TIER[k], name: METALS[k].name, desc: { iron: '모루에서 벼려 연장을 만든다', copper: '두드려 그릇을, 주석을 섞어 종을 만든다', tin: '부어서 접시를, 구리에 섞어 청동을 만든다', silver: '수저와 반지를 만든다', gold: '반지를 만든다' }[k] });
    for (const [k, v] of Object.entries(s.goods)) if (v) out.push({ key: `G${k}`, good: k, icon: recipeIcon(k), n: v, tier: 1 + Math.max(0, ((s.qual && s.qual[k]) || []).reduce((a, n, q) => (n ? q : a), 0)), name: RECIPES[k].name, act: G.canUse(s, k) ? `<button data-usetool="${k}" class="big prim">내가 쓰기</button>` : '', desc: ((s.qual && s.qual[k]) || []).map((n, q) => (n ? `${QUALITY[q].name} ${n}` : '')).filter(Boolean).reverse().join(' · ') || '손수 만든 것', value: S.goodsValue(s, k) });
    return out;
  }
  /** 쐐기풀 줄기·속껍질·실·천·옷 */
  function clothItems(s, sell = false) {
    const c = s.cloth, out = []; if (!c) return out; const put = (k, i, o) => out.push({ key: `C${k}${i}`, cl: `${k}:${i}`, n: 1, unit: '', value: CL.clothValue(k, c[k][i]), ...o });
    if (!sell && c.cut) out.push({ key: 'Ccut', icon: 'ramie', n: c.cut.n, unit: '대', tier: 0, name: '쐐기풀 줄기', desc: CL.dryOf(s) > 0 ? '말라 간다. 얼른 훑자' : '작업대에서 훑으면 속껍질이 나온다' });
    c.tae.forEach((e, i) => { if (!e.hang) put('tae', i, { icon: 'tae', tier: 1, unit: '묶음', name: '쐐기풀 속껍질', desc: '갈라 이으면 실이 된다', rows: [['결', evenName(e.q)], ['빛깔', whiteName(e.w)]] }); });
    c.yarn.forEach((e, i) => put('yarn', i, { icon: 'yarn', tier: 1 + e.sae, unit: '타래', name: SAE[e.sae].yarn, desc: `${SAE[e.sae].name}을 짠다`, rows: [['굵기', evenName(e.q)], ['빛깔', whiteName(e.w)]] }));
    c.bolt.forEach((e, i) => !(sell && e.mom) && put('bolt', i, { icon: toneIcon('bolt', e), tier: 1 + e.q, unit: '필', name: `${CLOTH_Q[e.q]} ${CL.boltName(e)}`, desc: e.mom ? '어머니와 이어 짠 천' : '옷 한 벌 감', rows: e.u > 0.2 ? [['얼룩', '있다']] : [] }));
    c.wear.forEach((e, i) => { if (sell && (e.mom || c.worn === e.id)) return; put('wear', i, { icon: toneIcon('wear', e), tier: 1 + e.q, unit: '벌', name: `${CLOTH_Q[e.q]} ${CL.wearName(e)}`, desc: coolText(e), act: `<button class="big prim" data-wear="${e.id}">${c.worn === e.id ? '벗기' : '입기'}</button>` }); }); return out;
  }
  const coolText = (w) => `${WEAR[w.k].desc} · 한낮 바깥일 기력 -${Math.round(CL.coolOf(w) * 100)}%`;
  const slot = (e) => `<button class="slot t${e.tier} ${sel === e.key ? 'on' : ''}" data-sel="${e.key}" title="${e.name}">${ic(e.icon)}<span class="n">${e.n}<small>${e.unit || ''}</small></span>${e.L && e.L.p < 1 ? `<u><i style="width:${Math.round(e.L.p * 100)}%"></i></u>` : ''}</button>`;
  const slotGrid = (list, min = 0) => `<div class="slots">${list.map(slot).join('')}${'<span class="slot none"></span>'.repeat(Math.max(0, min - list.length))}</div>`;
  // 고른 것 자세히 (mode: sell 팔기 · bag 보기 · take 광에서 꺼내기)
  function detail(list, mode) {
    const e = list.find((q) => q.key === sel) || list[0];
    if (!e) return '';
    const L = e.L;
    const rows = L ? [
      ['무게', `${L.w}kg`],
      ...(L.p < 1 ? [['순도', `${Math.round(L.p * 100)}%<span class="purity"><i style="width:${Math.round(L.p * 100)}%"></i></span>`], ['광물', `${S.kg1(S.pure(L))}kg`], ['잡석', `${S.kg1(L.w - S.pure(L))}kg`]] : []),
      ['값', `💰${e.value}`],
    ] : [['가진 것', `${e.n}${e.unit || '개'}`], ...(e.rows || []), ...(e.herb || e.cl ? [['값', `💰${e.value}`]] : [])];
    const btn = L ? (mode === 'sell' ? `<button class="big prim" data-sell="${L.id}">팔기 💰${e.value}</button>` : mode === 'take' ? `<button class="big prim" data-take="${L.id}">꺼내기</button>` : '')
      : mode === 'sell' && e.good ? `<button class="big prim" data-goods="${e.good}">모두 팔기 💰${e.value}</button>` : mode === 'sell' && e.herb ? `<button class="big prim" data-herb="${e.herb}">모두 팔기 💰${e.value}</button>` : mode === 'sell' && e.cl ? `<button class="big prim" data-sellcl="${e.cl}">팔기 💰${e.value}</button>` : e.act && mode === 'bag' ? e.act : '';
    return `<aside class="detail t${e.tier}"><div class="stage">${ic(e.icon)}</div><div class="di"><h3>${e.name}</h3>${e.desc ? `<p>${e.desc}</p>` : ''}<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>${btn}</aside>`;
  }
  const split = (list, mode, min) => {
    if (list.length && !list.some((e) => e.key === sel)) sel = list[0].key;
    return `<div class="split">${detail(list, mode)}${slotGrid(list, min)}</div>`;
  };
  // 드는 것 조각들: 가진 것과 견줘 갖췄으면 풀빛
  const costChips = (s, c) => Object.entries(c).map(([k, v]) => (k === 'money' ? req(s.money >= v, `💰${v}`) : req(S.oreKg(s, k) >= v, `${dot(k)}${ITEMS[k].name} ${S.oreKg(s, k)}/${v}kg`))).join('');

  // ---- 가게·일터 ----
  function shopPanel(s) {
    const total = s.ores.reduce((a, L) => a + S.lumpValue(L), 0), kinds = [...new Set(s.ores.map((L) => L.item))];
    const tabs = `<nav class="tabs">${(s.life ? [['buy', '사기'], ['sell', '팔기']] : [['sell', '팔기'], ['buy', '사기']]).map(([k, n]) => `<button data-shop="${k}" class="${shopTab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
    const list = [...lumpItems(s), ...restItems(s).filter((e) => e.good), ...herbItems(s), ...clothItems(s, true)];
    const body = shopTab === 'sell'
      ? (list.length ? (kinds.length > 1 ? `<div class="quick">${kinds.map((k) => `<button data-sellkind="${k}">${dot(k)}${ITEMS[k].name} 모두 💰${s.ores.filter((L) => L.item === k).reduce((a, L) => a + S.lumpValue(L), 0)}</button>`).join('')}</div>` : '') + split(list, 'sell', 18) : none(`bag${s.bag}`, '팔 것이 없다')) + (s.life ? '' : hint('덩이마다 순도(광물 비율)만큼 값을 쳐 준다. 붙은 잡석은 값이 없다. 곡괭이·의뢰에 쓸 것은 남겨 두자.'))
      : `<div class="cards">${card({ icon: 'rice', name: FOOD.rice.name, meta: `배 +${FOOD.rice.full} · 가진 것 ${s.rice}/${HUNGER.carry}`, btn: `<button id="buyRice" class="prim" ${s.money >= FOOD.rice.price && s.rice < HUNGER.carry ? '' : 'disabled'}>💰${FOOD.rice.price}</button>` })}${
        s.life ? foodCards(s) : Object.entries(PANTRY).map(([k, P]) => card({ icon: HOLD_ICON[k], name: `${P.name} <em>한 ${P.unit}</em>`, meta: `솥에 쓴다 · 찬장에 ${CK.holdN(s, k)}/${COOK.hold}`, btn: `<button class="prim" data-pantry="${k}" ${s.money >= P.cost && CK.holdN(s, k) < COOK.hold ? '' : 'disabled'}>💰${P.cost}</button>` })).join('')}${
        s.house && !s.house.done ? Object.entries(SUPPLY).map(([k, U]) => card({ icon: k, name: `${U.name} ×${U.pack}`, meta: `집터로 날라 준다 · 집터에 ${s.house.mats[k] || 0}`, btn: `<button class="prim" data-supply="${k}" ${s.money >= U.price * U.pack ? '' : 'disabled'}>💰${U.price * U.pack}</button>` })).join('') : ''}</div>`;
    return win({ icon: 'coin', title: s.life ? '상점' : '핀의 상점', sub: s.life ? '' : `가방 ${S.bagCount(s)} / ${S.bagOf(s).size}kg`, purse: purse(s), tabs, body, foot: shopTab === 'sell' && !s.life ? `<button class="big prim" id="sellAll" ${s.ores.length ? '' : 'disabled'}>원석 모두 팔기 💰${total}</button>` : '' });
  }
  function smithPanel(s) {
    const np = S.nextPick(s), nb = S.nextBag(s), pk = S.pickOf(s), bg = S.bagOf(s), ax = S.axeOf(s), na = S.nextAxe(s), ai = AXES.indexOf(na) + 1;
    const wood = (na ? card({ icon: `axe${ai || 1}`, name: na.name, meta: `힘 ${ax ? `${ax.power} → ` : ''}<b class="up">${na.power}</b>`, chips: req(s.level >= na.need, `숙련도 ${na.need}`) + costChips(s, na.cost), btn: `<button id="buyAxe" class="prim" ${S.afford(s, na.cost) && s.level >= na.need ? '' : 'disabled'}>${ax ? '바꾸기' : '사기'}</button>` })
      : card({ icon: 'axe3', name: ax.name, meta: '최고 도끼', cls: 'own' })) +
      Object.entries(TOOLS).map(([k, T]) => card({ icon: recipeIcon(k), name: T.name, meta: { saw: '누운 나무를 토막 낸다', adze: '통나무를 깎아 기둥을 다듬는다', hoe: '파스닙·람피온을 캔다' }[k], cls: s.tools[k] ? 'own' : '', chips: s.tools[k] ? '' : costChips(s, T.cost), btn: s.tools[k] ? '<span class="has">있음</span>' : `<button class="prim" data-tool="${k}" ${S.afford(s, T.cost) ? '' : 'disabled'}>사기</button>` })).join('');
    return win({ icon: 'anvil', title: s.life ? '대장간' : '브리타의 대장간', sub: `숙련도 ${s.level}`, purse: purse(s), body: `<div class="cards">${
      np ? card({ icon: `pick${s.pick + 1}`, name: np.name, meta: `힘 ${pk.power} → <b class="up">${np.power}</b> · 등급 ${pk.tier} → <b class="up">${np.tier}</b>`, chips: req(s.level >= np.need, `숙련도 ${np.need}`) + costChips(s, np.cost), btn: `<button id="upPick" class="prim" ${S.afford(s, np.cost) && s.level >= np.need ? '' : 'disabled'}>만들기</button>` })
        : card({ icon: `pick${s.pick}`, name: pk.name, meta: '최고 곡괭이', cls: 'own' })}${
      nb ? card({ icon: `bag${s.bag + 1}`, name: nb.name, meta: `${bg.size} → <b class="up">${nb.size}kg</b>`, chips: costChips(s, nb.cost), btn: `<button id="upBag" class="prim" ${S.afford(s, nb.cost) ? '' : 'disabled'}>사기</button>` })
        : card({ icon: `bag${s.bag}`, name: bg.name, meta: '최고 가방', cls: 'own' })}${s.life ? '' : wood}</div>` + (s.life ? '' :
      hint('쇠가 있으면 마당 화덕·모루(대장간 앞)에서 손수 벼려 품삯을 아낀다. 쇠는 제련로에서 광석을 숯불에 녹여 얻는다.')) });
  }
  // 대장간 마당: 녹이기(제련로)·벼리기·붓기(화덕과 모루)·보석 갈기(작업대)
  const FTAB = [['smelt', '녹이기', 'fire'], ['forge', '벼리기', 'anvil'], ['cast', '붓기', 'mould'], ['grind', '보석 갈기', 'lap']];
  const FHINT = {
    smelt: `누르면 풀무를 밀고 떼면 풀무가 들린다. 쉬지 않고 고르게 이어 가면 불이 노랗게 달아올라 잘 녹는다. 흰 불길이 솟으면 쇠가 타니 한 박자 쉰다. 중간에 숯·광석을 더 넣고 쇠똥을 뺀다.<br>광물 무게 가운데 남는 금속: ${Object.entries(METALS).map(([k, M]) => `${ITEMS[k].name} ${Math.round(M.frac * 1000) / 10}%`).join(' · ')}.`,
    forge: '<b>화덕</b> 누르고 떼며 풀무질, 막대로 쇠를 밀어 고루 노랗게. 흰빛이면 탄다. 구리·은·금은 무르니 앵두빛이면 넉넉하고, 더 달구면 녹는다.<br><b>모루</b> 막대로 망치 자리를 옮겨 가며 친다. 같은 자리를 거푸 치면 헛손질. 한쪽이 다 펴지면 뒤집는다. 식으면 다시 달군다(벌 없음).<br><b>담금질</b> 앵두빛일 때 물에(쇠 연장만).<br>제대로 친 비율이 품질이다: 거친 → 쓸 만한 → 잘 벼린(대장일 2) → 명품(대장일 6). 내 곡괭이는 품질만큼 힘이 세다.',
    cast: '<b>녹이기</b> 누르고 떼며 풀무질하면 덩이가 주저앉아 쇳물이 된다. 주석은 빛나기도 전에 녹으니 살살 달군다.<br><b>걷기</b> 위에 뜬 찌꺼기를 걷어 낸다.<br><b>붓기</b> 꾹 눌러 끊지 않고 붓는다. 끊기면 그 자리에 흠이 남는다.<br><b>깨기</b> 굳으면 흙 거푸집을 두드려 깬다.<br>종은 구리 넷에 주석 하나를 섞은 청동이라야 맑게 운다.',
    grind: '<b>갈기</b> 누르면 밀고 떼면 당긴다. 사암에서 둥글게, 금강사 판에서 곱게, 가죽에서 윤을 낸다.<br><b>물 축이기</b> 돌이 마르면 헛갈리고 흠이 난다. 젖은 윤이 사라지면 물을 축인다.<br><b>물리기</b> 반지는 테두리를 돌아가며 눌러 돌을 물린다.<br>루비와 사파이어는 사암보다 단단해 금강사로 시작한다. 다이아몬드는 갈 것이 없어 결정 그대로 윤만 낸다.' };
  function forgePanel(s) {
    const tab = forgeTab, chips = `<div class="chips"><span>${ic('charcoal')}숯 ${s.charcoal}kg</span>${Object.entries(METALS).filter(([k]) => s.metal[k] > 0).map(([k, M]) => `<span>${ic(barIcon(k))}${M.name} ${metalText(k, s.metal[k])}</span>`).join('')}</div>`;
    const T = s.work ? '' : `<nav class="tabs">${FTAB.map(([k, n]) => `<button data-ftab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
    const W = (body, foot = '') => win({ icon: s.work ? 'anvil' : FTAB.find(([k]) => k === tab)[2], title: '대장간 마당', sub: `한 번 빌리는 값 💰${SMITHY.fee}`, purse: purse(s), tabs: T, body: chips + body, foot });
    if (s.work) {
      const w = s.work, sm = w.kind === 'smelt', k = sm ? w.prog / w.need : S.forgeProg(w), fresh = w.kind === 'grind' ? !w.all && !w.taps : w.stage === 'cold';
      return W(card({ icon: sm ? barIcon(w.metal) : recipeIcon(w.key), name: `${sm ? METALS[w.metal].name : RECIPES[w.key].name} <em>${Math.round(k * 100)}%</em>`, meta: fresh ? '버리면 넣은 것을 모두 돌려받는다' : sm ? '버리면 넣은 광석을 잃는다' : w.kind === 'grind' ? (RECIPES[w.key].base ? '버리면 돌을 잃는다. 반지는 돌려받는다' : '버리면 돌을 잃는다') : '버려도 금속은 돌려받는다', chips: pct(k, 1), btn: '<button id="abandon" class="danger">버리기</button>' }), S.nearWork(s) ? '<button class="big prim" id="resume">이어서 하기</button>' : '');
    }
    const fee = s.money >= SMITHY.fee ? '' : req(false, `빌리는 값 💰${SMITHY.fee}`);
    if (tab === 'smelt') return W(`<div class="cards">${Object.entries(METALS).map(([k, M]) => {
      const P = S.smeltPlan(s, k), n = P.take.length;
      return card({ icon: barIcon(k), name: `${M.name}${n ? ` <em>${metalText(k, P.out)}</em>` : ''}`, chips: (n ? req(true, `${dot(M.ore)}원석 ${P.w}kg`) + req(s.charcoal >= P.char, `${ic('charcoal')}숯 ${s.charcoal}/${P.char}kg`) : req(false, `${dot(M.ore)}가방에 ${ITEMS[M.ore].name} 원석이 없다`)) + fee, btn: `<button class="prim" data-smelt="${k}" ${n && s.charcoal >= P.char && !fee ? '' : 'disabled'}>시작</button>` });
    }).join('')}${card({ icon: 'charcoal', name: `숯 ${CHARCOAL.pack}kg`, meta: '숯가마에서 직접 구우면 더 싸다', btn: `<button id="buyChar" ${s.money >= CHARCOAL.price ? '' : 'disabled'}>💰${CHARCOAL.price}</button>` })}${s.charcoal >= CHARCOAL.out ? card({ icon: 'charcoal', name: `숯 ${CHARCOAL.out}kg`, meta: '남는 숯을 브리타에게 판다', btn: `<button id="sellChar" class="prim">팔기 💰${CHARCOAL.sell}</button>` }) : ''}</div>${hint(FHINT.smelt)}`);
    // 지금 만들 수 있는 것이 먼저, 이미 가진 내 연장은 맨 뒤
    const list = Object.entries(RECIPES).filter(([, R]) => (R.how || 'forge') === tab).map(([k, R]) => ({ k, R, c: S.canForge(s, k) })), rank = (e) => (e.c.ok ? 0 : e.c.why === 'have' ? 2 : 1);
    return W(`<div class="cards">${list.sort((a, b) => rank(a) - rank(b)).map(({ k, R, c }) => {
      const have = c.why === 'have', n = R.base ? s.goods[R.base] || 0 : 0;
      return card({ icon: recipeIcon(k), name: R.name, cls: have ? 'own' : '', meta: R.gives ? (have ? '이미 있다' : '내 연장') : `💰${R.sell} ~ ${Math.round(R.sell * QUALITY[3].k)} (품질만큼)`,
        chips: have ? '' : (c.why === 'weak' ? req(false, `숙련도 ${c.need}`) : c.why === 'smith' ? req(false, `대장일 ${c.need}`) : '') + Object.entries(R.metal || {}).map(([m, kg]) => req((s.metal[m] || 0) >= kg - 1e-9, `${ic(barIcon(m))}${METALS[m].name} ${metalText(m, s.metal[m] || 0)} / ${metalText(m, kg)}`)).join('') + Object.entries(R.gem || {}).map(([m, kg]) => req(S.oreKg(s, m) >= kg - 1e-9, `${dot(m)}${ITEMS[m].name} ${S.oreKg(s, m)}/${kg}kg`)).join('') + (R.base ? req(n > 0, `${ic(recipeIcon(R.base))}${RECIPES[R.base].name} ${n}/1`) : '') + (R.char ? req(s.charcoal >= R.char, `${ic('charcoal')}숯 ${s.charcoal}/${R.char}kg`) : '') + fee, btn: have ? '<span class="has">있음</span>' : `<button class="prim" data-forge="${k}" ${c.ok ? '' : 'disabled'}>시작</button>` });
    }).join('')}${tab === 'forge' ? card({ icon: 'ironbar', name: `쇠막대 ${IRONBAR.kg}kg`, meta: '제련로에서 직접 녹이면 더 싸다', btn: `<button id="buyIron" ${s.money >= IRONBAR.price ? '' : 'disabled'}>💰${IRONBAR.price}</button>` }) : ''}</div>${hint(FHINT[tab])}`);
  }
  // 숯가마: 장작을 쌓고(가마 앞에서 몸으로) → 불 지피기 → 하룻밤 → 숯
  function kilnPanel(s) {
    const k = s.kiln, lit = k && k.lit != null, ready = S.kilnReady(s), few = k && !lit && k.kg < KILN.min, pile = fireKg(s.wood.fire);
    const state = !k ? '비었다' : ready ? `숯이 다 됐다 — ${S.kilnYield(s)}kg` : lit ? '타는 중 — 자고 오면 숯이 된다' : few ? `장작을 ${KILN.min}kg은 채워야 불이 붙는다` : `불을 지피면 하룻밤 뒤 숯 ${S.kilnYield(s)}kg`;
    return win({ icon: 'kiln', title: '숯가마', sub: `가진 숯 ${s.charcoal}kg`, body:
      card({ icon: ready ? 'charcoal' : lit ? 'fire' : 'log', name: state, meta: `장작 ${k ? k.kg : 0} / ${KILN.cap}kg`, chips: pct(k ? k.kg : 0, KILN.cap), btn: ready ? '<button id="takeChar" class="prim">숯 꺼내기</button>' : `<button id="lightKiln" class="prim" ${k && k.kg && !lit && !few ? '' : 'disabled'}>불 지피기</button>` }) +
      card({ icon: 'log', name: `장작더미 <em>${pile}kg</em>`, meta: pile ? '가마 앞에 서서 한 아름씩 쌓는다' : '장작터에서 토막을 켜고 쪼갠다' }) +
      hint(`통나무째로는 속까지 구워지지 않는다. 짧게 켜고 쪼개 빈틈없이 쌓은 다음 흙과 돌로 막고 불을 지핀다. 장작 무게의 ${Math.round(KILN.yield * 100)}%가 숯이 된다. 제련로·화덕에 쓴다.`) });
  }
  const mealCard = (s, F) => card({ icon: 'meal', name: F.name, meta: `배 ${Math.round(s.full)} → <b class="up">${Math.min(100, Math.round(s.full + F.full))}</b>`, chips: pct(s.full, 100, 'green'), btn: `<button id="eatHome" class="prim" ${s.money >= F.price && s.full < 99.5 ? '' : 'disabled'}>먹기 💰${F.price}</button>` });
  function homePanel(s) {
    if (s.life) return LP.home(s);
    const cost = S.livingCost(s);
    return win({ icon: 'moon', title: '아버지의 옛집', sub: `${s.day}일째 · ${S.clockText(s)}`, purse: purse(s), body: `<div class="cards">${
      card({ icon: `pick${s.pick}`, name: '기력', meta: `${Math.floor(s.stamina)} / ${S.maxStamina(s)}`, chips: pct(s.stamina, S.maxStamina(s), 'amber') + (S.restK(s) < 1 ? req(false, `배고파 ${Math.round(S.restK(s) * 100)}%만 찬다`) : '') })}${
      mealCard(s, S.homeMeal(s))}${
      card({ icon: 'lamp', name: '오늘 밤 살림값', meta: `방세 💰${LIVING.rent} · 등잔 기름 💰${LIVING.oil}`, btn: `<b class="${s.money >= cost ? '' : 'bad'}">💰${cost}</b>` })}${
      s.debt ? card({ icon: 'scroll', name: '밀린 살림값', meta: `하루 이자 ${Math.round(DEBT_RATE * 100)}%`, btn: `<b class="bad">💰${s.debt}</b>` }) : ''}</div>`,
      foot: '<button class="big prim" id="sleep">자고 일어나기</button>' });
  }
  // 집터: 사기 → 단계별 재료·일 → 다 지으면 내 집 (잠·밥·광)
  function plotPanel(s) {
    const h = s.house;
    if (!h) {
      return win({ icon: 'house', title: '집터', purse: purse(s), body: `<div class="hero">${ic('house', 128)}<div><h3>오두막 두 칸, 내 손으로</h3><div class="chips"><span>방세 없음</span><span>${ic('meal')}내 부엌 💰${FOOD.own.price}</span><span>${ic('chest')}창고(원석 보관)</span></div></div></div>
        ${hint('사면 내 손으로 집을 짓는다: 터 다지기 → 주춧돌 → 기둥 다듬기 → 기둥·보 세우기 → 서까래·짚 지붕 → 흙벽. 돌은 채석장(동쪽)에서, 통나무는 남문 밖 숲에서 썰매로 날라 온다.')}`,
        foot: `<button class="big prim" id="buyPlot" ${s.money >= HOUSE.price ? '' : 'disabled'}>집터 사기 💰${HOUSE.price}</button>` });
    }
    if (h.done) {
      const list = lumpItems(s, s.store);
      return win({ icon: 'house', title: '내 집', sub: `${s.day}일째 · ${S.clockText(s)} · 등잔 기름 💰${S.livingCost(s)}`, purse: purse(s), body:
        `<div class="cards">${card({ icon: 'moon', name: '기력', meta: `${Math.floor(s.stamina)} / ${S.maxStamina(s)}`, chips: pct(s.stamina, S.maxStamina(s), 'amber') })}${mealCard(s, S.homeMeal(s))}</div>
        <h3>창고 <small>${list.length}덩이</small><button id="storeAll" ${s.ores.length ? '' : 'disabled'}>가방 원석 넣기</button></h3>${list.length ? split(list, 'take', 12) : none('chest', '창고가 비었다')}`,
        foot: '<button class="big prim" id="sleep">자고 일어나기</button>' });
    }
    const st = S.houseStage(s), miss = missing(h, st), toolOk = !st.tool || s.tools[st.tool];
    const prog = h.started ? h.prog.reduce((a, v) => a + Math.min(v, st.work), 0) / (h.prog.length * st.work) : 0;
    const need = Object.entries(st.need).map(([k, v]) => req(!miss[k], `${ic(MAT_ICON[k] || 'log')}${MAT_NAME[k]} ${v}${miss[k] ? ` · ${miss[k]} 모자람` : ''}`)).join('');
    return win({ icon: 'house', title: '집터', sub: `${h.stage + 1} / ${HOUSE.stages.length}단계`, body:
      `<ol class="steps">${HOUSE.stages.map((q, i) => `<li class="${i < h.stage ? 'done' : i === h.stage ? 'now' : ''}"><i>${i < h.stage ? gl('check') : i + 1}</i>${q.name}</li>`).join('')}</ol>` +
      card({ icon: { rhythm: 'hammer', swing: 'adze', heave: 'granite' }[st.how], name: `${st.name}${h.started ? ` <em>${Math.round(prog * 100)}%</em>` : ''}`, meta: { rhythm: '누르면 들고 놓으면 내려친다', swing: '누르면 들고 놓으면 내려찍는다', heave: '누르면 들고 놓으면 얹는다' }[st.how], chips: (h.started ? pct(prog, 1) + `<small>빛나는 자리마다 ${st.verb}</small>` : need || req(true, '재료 없이 맨손과 다짐돌로')) + (toolOk ? '' : req(false, `${TOOLS[st.tool].name} (대장간)`)) }) +
      (s.sled && s.sled.kind !== 'fire' ? card({ icon: 'sled', name: `${cargoName(s.sled)} <em>${s.sled.w}kg</em>`, chips: S.sledAtPlot(s) ? '' : req(false, '집터 곁까지 끌고 오자'), btn: `<button id="deliver" class="prim" ${S.sledAtPlot(s) ? '' : 'disabled'}>부리기</button>` }) : '') +
      `<h3>쌓인 재료</h3><div class="chips"><span>${ic('granite')}돌 ${h.mats.stone}kg</span><span>${ic('log')}통나무 ${h.mats.logs.length}</span><span>${ic('thatch')}밀짚 ${h.mats.thatch}</span><span>${ic('clay')}진흙 ${h.mats.clay}</span></div>` +
      hint('밀짚·진흙은 상점에서 사면 집터로 날라 준다. 돌·통나무는 썰매째 끌고 와 부린다.') });
  }
  function bedPanel(s) {
    const S0 = STONES[bedKey], cap = S.haulCap(s);
    return win({ icon: bedKey, title: `${S0.name} 채석 면`, sub: `kg당 💰${S0.value}`, body:
      (s.level < S0.need || s.sled ? `<div class="reqs">${s.level < S0.need ? req(false, `숙련도 ${S0.need}`) : ''}${s.sled ? req(false, '썰매에 이미 짐이 있다') : ''}</div>` : '') + `<div class="cards">${
      BLOCKS.map((B, i) => {
        const kg = S.blockKg(bedKey, i), ok = kg <= cap && s.level >= S0.need && !s.sled;
        return card({ html: ic(bedKey, 32 + i * 12), name: `${B.name} <em>💰${Math.round(kg * S0.value)}</em>`, meta: `${Math.round(B.w * 100)}×${Math.round(B.h * 100)}×${Math.round(B.d * 100)}cm · 약 ${kg}kg`, chips: kg <= cap ? req(true, `썰매 빠르기 ${Math.round(Math.max(0.12, 0.75 * (1 - 0.85 * kg / cap)) / 0.75 * 100)}%`) : req(false, `혼자 못 끈다 (${cap}kg까지)`), btn: `<button class="prim" data-quarry="${i}" ${ok ? '' : 'disabled'}>뜨기</button>` });
      }).join('')}</div>` + hint(`${S0.soft ? '무른 돌: 곡괭이로 덩어리 위·양옆 먹줄 바깥에 홈을 파고, 바닥 쐐기를 망치로 고르게 박아 떼어 낸다.' : '단단한 돌: 정으로 먹줄을 따라 구멍을 뚫고, 구멍마다 쐐기를 고르게 박아 쪼갠다.'} 떼어 낸 돌은 썰매로 끌어 마을 석재 마당에 판다.`) });
  }
  // 솥: 캐 본 산나물로 할 수 있는 음식·찬장·싸 둔 음식
  const needChip = (n) => req(n.ok, `${ic(n.kind === 'hold' ? HOLD_ICON[n.k] : n.k)}${n.name} ${n.have}/${n.want}${n.unit}`);
  const larder = (s) => `<div class="chips">${Object.entries(PANTRY).map(([k, P]) => `<span>${ic(HOLD_ICON[k])}${P.name} ${CK.holdN(s, k)}${P.unit}</span>`).join('')}</div>`;
  const packCards = (s, btn) => CK.packed(s).map((e, i) => card({ icon: dishIcon(e.k), name: CK.dishName(e.k, e.q), meta: `배 +${CK.fullOf(e.k, e.q)} · ${CK.fxText(e.k, e.q)}`, btn: btn(e, i) })).join('');
  function cookPanel(s) {
    if (!CK.tamed(s)) return win({ icon: 'pot', title: '아버지의 솥', sub: '오래 비워 두어 녹이 슬었다', purse: purse(s), body:
      card({ icon: 'wisp', name: DISHES.season.name, meta: DISHES.season.desc, chips: CK.needOf(s, 'season').map(needChip).join(''), btn: `<button class="prim" data-cook="season" ${CK.canCook(s, 'season').ok ? '' : 'disabled'}>시작</button>` }) + hint('무쇠솥은 비워 두면 녹이 슨다. 짚으로 녹을 벗기고, 불에 달궈 호두기름을 얇게 먹이면 검게 윤이 나고 눌어붙지 않는다. 호두기름은 핀의 상점에 있다.') });
    const book = CK.MENU.filter((k) => CK.knows(s, k)), more = CK.MENU.filter((k) => !CK.knows(s, k)).length, P = CK.packed(s);
    const row = (k) => { const D = DISHES[k], b = s.kitchen.made[k] || 0, c = CK.canCook(s, k); return card({ icon: dishIcon(k), name: `${D.name}${b ? ` <em>${DISH_Q[b - 1]}</em>` : ''}`, meta: `배 +${CK.fullOf(k, Math.max(0, b - 1))} · ${b ? CK.fxText(k, b - 1) : fxRange(k)}`, chips: CK.needOf(s, k).map(needChip).join(''), btn: `<button class="prim" data-cook="${k}" ${c.ok ? '' : 'disabled'}>만들기</button>` }); };
    return win({ icon: 'pot', title: '아버지의 솥', sub: s.buff ? `오늘 · ${CK.fxText(s.buff.k, s.buff.q)}` : '“물은 손등까지”', purse: purse(s), body: `<h3>찬장</h3>${larder(s)}` + (book.length ? `<h3>요리책</h3><div class="cards">${book.map(row).join('')}</div>` : none('darae', '숲에서 약초나 버섯을 캐 오자')) + (book.length && more ? `<p><small>새 약초를 캐면 요리가 더 적힌다 · ${more}가지 남음</small></p>` : '') +
      (P.length ? `<h3>싸 둔 음식 <small>${P.length} / ${COOK.pack}</small></h3><div class="cards">${packCards(s, (e, i) => `<button class="prim" data-eatpack="${i}">먹기</button>`)}</div>` : '') +
      hint('불은 장작으로 다스린다. 소리와 김, 빛깔을 보고 장작을 넣고 뺀다. 싱싱한 약초를 고르게 다듬고 알맞게 익힐수록 맛깔나고 기운도 세다. 기운은 하루 한 가지, 자고 나면 사라진다. 싸 둔 음식은 이튿날까지 먹는다.') });
  }
  const dishPanel = (s) => win({ icon: 'meal', title: '헤이젤에게 음식 팔기', purse: purse(s), body: CK.packed(s).length ? `<div class="cards">${packCards(s, (e, i) => `<button class="prim" data-selldish="${i}">팔기 💰${CK.dishValue(e.k, e.q)}</button>`)}</div>` : none('pot', '싸 온 음식이 없다') });
  // ---- 직조 마당 ---- 줄기 → 속껍질 → 실 → 천 → 옷
  const chain = (s, on) => { const c = s.cloth, L = [['ramie', '쐐기풀 줄기', c.cut ? c.cut.n : 0], ['tae', '쐐기풀 속껍질', c.tae.length], ['yarn', '실', c.yarn.length], ['bolt0', '천', c.bolt.length], ['wear0', '옷', c.wear.length]]; return `<ol class="chain">${L.map(([i, n, k], j) => `<li class="${on === j ? 'from' : on + 1 === j ? 'to' : ''}">${ic(i)}<b>${k}</b><small>${n}</small></li>`).join('')}</ol>`; };
  const JOBN = { strip: '쐐기풀 훑기', split: '가르기·잇기', sew: '바느질', weave: '천 짜기', dye: '대청 물들이기' };
  const doing = (s) => { const C = CL.working(s); return C ? `<div class="cards">${card({ icon: { strip: 'mosi', split: 'yarn', sew: 'needle' }[C.k] || 'loom', name: `하던 일 <em>${JOBN[C.k]}</em>`, btn: '<button class="prim" id="clGo">이어 하기</button>', chips: `<button class="link" id="clDrop">${Date.now() - dropArmed < 4000 ? '한 번 더 누르면 버린다' : '버리기'}</button>` })}</div>` : ''; };
  const go = (s, k, a, t) => `<button class="prim" data-cl="${k}" data-a="${a}" ${CL.canDo(s, k, a).ok ? '' : 'disabled'}>${t}</button>`;
  function benchPanel(s) {
    const c = s.cloth, lv = s.skills.weave.lv, cut = c.cut ? c.cut.n : 0, dry = CL.dryOf(s), hg = CL.hung(s).length, nt = c.tae.length - hg;
    return win({ icon: 'mosi', title: '작업대', sub: `직조 ${lv}`, body: chain(s, -9) + doing(s) + `<div class="cards">${
      card({ icon: 'tae', name: '쐐기풀 훑기', meta: '겉껍질을 벗겨 속껍질만', chips: req(cut >= CLOTH.bunch, `쐐기풀 줄기 ${cut}/${CLOTH.bunch}`) + (cut && dry > 0 ? req(false, dry > 0.3 ? '바싹 말랐다' : '말라 간다') : ''), btn: go(s, 'strip', 0, '훑기') })}${
      SAE.map((E, i) => (i && lv < SAE[i - 1].need ? '' : card({ icon: 'yarn', name: `째기·삼기 <em>${E.yarn}</em>`, meta: `${E.name} 짤 실`, cls: lv < E.need ? 'own' : '', chips: lv < E.need ? req(false, `직조 ${E.need}`) : req(nt > 0, `쐐기풀 속껍질 ${nt}/1`) + (!nt && hg ? req(false, '건조대에서 걷어 오자') : ''), btn: go(s, 'split', i, '가르기') }))).join('')}</div><h3>옷 짓기</h3>${
      c.bolt.length ? `<div class="cards">${c.bolt.map((b, i) => card({ icon: toneIcon('bolt', b), name: `${CLOTH_Q[b.q]} ${CL.boltName(b)}`, meta: `${WEAR.jeoksam.name} 한 벌 감`, chips: c.sew ? '' : req(false, '바느질을 아직 모른다'), btn: go(s, 'sew', i, '짓기') })).join('')}</div>` : '<p>천을 짜 오면 옷을 짓는다.</p>'}` +
      hint('줄기는 벤 날 훑어야 껍질이 잘 벗겨진다. 속껍질은 물에 적셔 볕에 널수록 희어진다. 희고 고른 실이라야 고운 천이 된다. 직조가 늘면 더 가늘게 가른다.') });
  }
  function loomPanel(s) {
    const c = s.cloth, L = c.loom, W = (body) => win({ icon: 'loom', title: '어머니의 베틀', sub: `직조 ${s.skills.weave.lv}`, body: chain(s, 2) + doing(s) + `<div class="cards">${body}</div>` + hint('실 한 타래는 날실로 건다. 풀을 먹여 하룻밤 말린 다음, 다른 한 타래를 씨실로 북에 넣어 짠다. 발판을 밟아 날실을 벌리고 북을 보내고 바디로 친다. 고르게 칠수록 짱짱하다.') });
    if (L) { const n = L.rows.length, wait = !CL.loomReady(s), y = c.yarn.filter((e) => e.sae === L.sae || L.mom).length; return W(card({ icon: 'bolt0', name: L.mom ? '어머니가 짜던 천' : SAE[L.sae].name, meta: wait ? '풀 먹인 날실이 마르는 중 · 내일 짠다' : n ? `${n} / ${L.N}줄` : '날실을 걸어 두었다', chips: pct(n, L.N) + (L.weft ? '' : req(y > 0, `씨실로 쓸 ${L.mom ? '실' : SAE[L.sae].yarn} ${y}/1타래`)), btn: go(s, 'weave', 0, n ? '이어 짜기' : '짜기') })); }
    const K = CL.warpable(s); return W(K.length ? K.map((i) => { const n = c.yarn.filter((y) => y.sae === i).length; return card({ icon: 'yarn', name: `${SAE[i].name} <em>${SAE[i].yarn} ${n}타래</em>`, meta: '날실을 걸고 풀을 먹인다 · 내일 짠다', chips: req(true, '날실 한 타래') + req(n > 1, '씨실 한 타래'), btn: `<button class="prim" data-warp="${i}">날실 걸기</button>` }); }).join('') : none('yarn', '걸 실이 없다. 작업대에서 속껍질을 가르자'));
  }
  function vatPanel(s) {
    const c = s.cloth; return win({ icon: 'indigo', title: '염색통', sub: '담글수록 짙어진다', body: doing(s) + (c.bolt.length ? `<div class="cards">${c.bolt.map((b, i) => card({ icon: toneIcon('bolt', b), name: `${CLOTH_Q[b.q]} ${CL.boltName(b)}`, meta: b.u > 0.2 ? '얼룩이 있다' : '', btn: go(s, 'dye', i, '물들이기') })).join('')}</div>` : none('bolt0', '물들일 천이 없다')) + hint('대청 물은 통 안에서는 누런 풀빛이다. 건져 바람을 쐬면 푸르러진다. 다 푸르러진 다음에 다시 담가야 얼룩이 안 진다.') });
  }
  const wardrobe = (s) => `<h3>옷</h3><div class="cards">${s.cloth.wear.map((w) => card({ icon: toneIcon('wear', w), name: `${CLOTH_Q[w.q]} ${CL.wearName(w)}`, meta: coolText(w), chips: s.cloth.worn === w.id ? req(true, '입고 있다') : '', btn: `<button class="${s.cloth.worn === w.id ? 'plain' : 'prim'}" data-wear="${w.id}">${s.cloth.worn === w.id ? '벗기' : '입기'}</button>` })).join('')}</div>`;
  function masonPanel(s) {
    const sl = s.sled, st = s.stations.find((q) => q.type === 'mason'), near = sl && st && Math.hypot(sl.x - st.x, sl.z - st.z) <= st.r + 2.7;
    return win({ icon: 'granite', title: '돌프의 석재 마당', purse: purse(s), body:
      (sl ? card({ icon: cargoIcon(sl), name: `${cargoName(sl)} <em>${sl.w}kg</em>`, chips: near ? '' : req(false, '썰매를 마당까지 끌고 오자'), btn: `<button id="sellStone" class="prim" ${near ? '' : 'disabled'}>팔기 💰${sl.value}</button>` }) : none('sled', '썰매가 비었다')) +
      `<h3>시세 <small>kg당</small></h3><div class="chips">${Object.entries(STONES).map(([k, S0]) => `<span>${ic(k)}${S0.name} 💰${S0.value}${s.level < S0.need ? ` <small>숙련도 ${S0.need}</small>` : ''}</span>`).join('')}${Object.entries(TREES).map(([k, T]) => `<span>${ic('log')}${T.name} 💰${T.value} <small>장작 ${WOOD.value[k]}</small></span>`).join('')}</div>` +
      hint('채석장(동쪽 문 밖)에서 뜬 돌, 숲(남문 밖)에서 켠 통나무나 쪼갠 장작을 썰매째 끌고 오면 무게만큼 사 준다. 밑동이 쪼개진 토막은 값이 적다.') });
  }
  function minePanel(s) {
    return win({ icon: 'lamp', title: '갱 들머리', sub: `가장 깊이 ${s.deepest}층`, body: `<div class="cards">${
      S.checkpoints(s).map((f) => card({ html: `<strong>${f}</strong>`, cls: 'floor', name: `${f}층 <em>${HOSTS[rockOf(f)].name}</em>`, chips: `<div class="mini">${oresAt(f).map((o) => lump(ORES[o].item, 0, 1, 26)).join('')}</div>`, btn: `<button class="prim" data-floor="${f}">내려가기</button>` })).reverse().join('')}</div>` + hint('바위가 바뀌면 나는 광물도 바뀐다: 석회암 → 운모편암 → 화강암 → 대리암. 깊을수록 귀한 것이 난다. 5층마다 승강기로 바로 갈 수 있다.') });
  }
  function boardPanel(s) {
    if (s.life) return LP.board(s);
    const note = (o) => `<article class="note ${o.ok ? 'ok' : ''}">${o.icon}<h4>${o.name}</h4>${o.why ? `<small class="by"><b>${o.who}</b> ${o.why}</small>` : ''}${o.bar}<small>${o.have}</small><p>💰<b>${o.reward}</b> <span>${o.xp}</span></p><button class="${o.ok ? 'prim' : ''}" ${o.at} ${o.ok ? '' : 'disabled'}>건네기</button></article>`;
    const L = AK.asksOf(s).map((a, i) => { const h = AK.haveAsk(s, a), ico = a.k === 'herb' ? a.id : a.k === 'dish' ? dishIcon(a.id) : a.k === 'goods' ? recipeIcon(a.id) : toneIcon(a.k, a); return note({ ok: h.ok, icon: ic(ico), name: AK.askName(a), who: FOLK[a.who].name, why: AK.askWhy(a), bar: a.k === 'herb' ? pct(h.have, h.need, h.ok ? 'green' : '') : '', have: `${a.k === 'herb' ? `가진 것 ${h.have} / ${h.need}g` : h.ok ? '가지고 있다' : '아직 없다'} · ${AK.askLeft(s, a)}일 남음`, reward: a.reward, xp: `${SKILLS[AK.askSkill(a)]} 솜씨`, at: `data-ask="${i}"` }); });
    return win({ icon: 'scroll', title: '의뢰 게시판', purse: purse(s), body: `${L.length ? `<h3>마을 사람들의 부탁</h3><div class="notes">${L.join('')}</div><h3>원석</h3>` : ''}<div class="notes">${
      s.orders.map((o, i) => {
        const have = S.oreKg(s, o.item), ok = have >= o.n;
        return note({ ok, icon: dot(o.item), name: `${ITEMS[o.item].name} ${o.n}kg`, bar: pct(have, o.n, ok ? 'green' : ''), have: `가진 것 ${have} / ${o.n}kg`, reward: o.reward, xp: `경험치 ${o.xp}`, at: `data-deliver="${i}"` });
      }).join('')}</div>` + hint('상점보다 값을 더 쳐 주고 솜씨도 는다. 해 본 일이 늘면 부탁도 늘고, 아침마다 새로 붙는다. 부탁한 사람에게 직접 건네도 된다.'), foot: `<button class="big plain" id="reroll">새 의뢰 💰${S.REROLL_COST}</button>` });
  }

  // 돈 장부: 지난 이레 동안 갈래마다 들어오고 나간 돈
  const bookRows = (s) => {
    const B = sums(s, 7), row = (L) => `<div class="chips">${L.map(([k, n]) => `<span>${WHY[k]} <b>${n.toLocaleString()}</b></span>`).join('') || '<span>없음</span>'}</div>`; if (!B.got && !B.spent) return '';
    return `<h3>돈 장부 <small>지난 7일</small></h3><div class="grid2">${stat('들어온 돈', `💰${B.got.toLocaleString()}`, row(B.in))}${stat('나간 돈', `💰${B.spent.toLocaleString()}`, row(B.out))}</div>`;
  };
  // ---- 내 정보: 일지·상태·가방·숙련·약도·설정 ----
  const TABS = [['log', '일지'], ['stat', '상태'], ['bag', '가방'], ['skill', '숙련'], ['map', '지도'], ['opt', '설정']];
  function menuPanel(s) {
    const T = `<nav class="tabs">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${menuTab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
    const W = (o) => win({ ...o, tabs: T, purse: purse(s) }), need = xpNeed(s.level);
    if (menuTab === 'log' && s.life) return LP.log(s, W);
    if (menuTab === 'log') {
      const J = ST.journal(s), li = (t, cls = '') => `<li class="${cls}">${t}</li>`, got = J.feats.filter((f) => f.got).length;
      return W({ icon: 'scroll', title: '일지', sub: `${s.day}일째 · ${S.clockText(s)}`, body:
        `<div class="page"><section><h3>${J.ch}장 · ${J.name}</h3>${J.line ? `<p>${J.line}</p>` : ''}${J.now ? `<div class="now"><small>지금 할 일</small><b>${esc(J.now)}</b>${J.tip ? `<p>${esc(J.tip)}</p>` : ''}</div>` : '<p>등은 밤마다 켜진다. 하고 싶은 일을 하면 된다.</p>'}<ul class="jl">${J.done.slice().reverse().map((t) => li(esc(t), 'done')).join('')}</ul>${J.past.length ? `<h3>지난 장</h3><ul class="jl">${J.past.map((c) => li(`${c.ch}장 · ${c.name}`, 'done')).reverse().join('')}</ul>` : ''}</section>
        <section><h3>부탁받은 일</h3>${J.sides.length ? `<ul class="jl">${J.sides.map((q) => li(`${q.name}<small>${q.done ? `${q.who}의 부탁을 들어주었다` : esc(q.goal)}</small>`, q.done ? 'done' : '')).join('')}</ul>` : '<p>아직 없다.</p>'}
        <h3>만난 사람 <small>${J.met.length}</small></h3>${J.met.length ? `<div class="chips">${J.met.map((q) => `<span><b>${q.name}</b> <small>${q.role}</small></span>`).join('')}</div>` : '<p>아직 없다.</p>'}</section></div>
        <h3>이룬 일 <small>${got} / ${J.feats.length}</small></h3><div class="fts">${J.feats.slice().sort((a, b) => b.got - a.got).map((f) => `<div class="ft ${f.got ? '' : 'off'}"><b>${f.name}</b><small>${f.desc}</small></div>`).join('')}</div>` });
    }
    if (menuTab === 'stat') {
      const pk = S.pickOf(s), bg = S.bagOf(s), ax = S.axeOf(s), sm = S.maxStamina(s), st = s.stats, np = S.nextPick(s);
      const eq = (icon, name, sub, off) => `<div class="eq ${off ? 'off' : ''}">${ic(icon)}<b>${name}</b><small>${sub}</small></div>`, rec = (n, v) => `<div><b>${v}</b><small>${n}</small></div>`;
      return W({ icon: 'lamp', title: `${s.life ? "나" : "광부"} <em>${s.level}</em>`, sub: s.life ? ST.dayText(s) : `${s.day}일째 · ${s.house && s.house.done ? '내 집' : `오늘 밤 살림값 💰${S.livingCost(s)}`}`, body:
        `<div class="vitals">${stat('기력', `${Math.floor(s.stamina)} / ${sm}`, '', pct(s.stamina, sm, 'amber'))}${stat('배', `${Math.round(s.full)} / 100`, s.full < HUNGER.weak ? '<span class="bad">배고프다. 연장 힘이 빠진다</span>' : '', pct(s.full, 100, s.full < HUNGER.weak ? 'red' : 'green'))}${stat('경험치', `${s.xp} / ${need}`, '', pct(s.xp, need))}${s.buff ? stat('오늘의 기운', MEAL_FX[s.buff.fx].name, CK.fxText(s.buff.k, s.buff.q)) : ''}${s.debt ? stat('<span class="bad">밀린 살림값</span>', `💰${s.debt}`, `하루 이자 ${Math.round(DEBT_RATE * 100)}%`) : ''}</div>
        <h3>연장</h3><div class="equip">${ST.hasPick(s) ? eq(`pick${s.pick}`, pk.name, `힘 ${pk.power}${np ? ` · 다음 숙련도 ${np.need}` : ''}`) : eq('pick1', '곡괭이', '없음', true)}${eq(`bag${s.bag}`, bg.name, `${S.bagCount(s)} / ${bg.size}kg`)}${eq(`axe${ax ? AXES.indexOf(ax) + 1 : 1}`, ax ? ax.name : '도끼', ax ? `힘 ${ax.power}` : '없음', !ax)}${eq('saw', '톱', s.tools.saw ? '있음' : '없음', !s.tools.saw)}${eq('adze', '자귀', s.tools.adze ? '있음' : '없음', !s.tools.adze)}${eq('homi', '약초괭이', s.tools.hoe ? QUALITY[s.tools.hoe - 1].name : '없음', !s.tools.hoe)}${eq('sickle', '낫', s.tools.sickle ? QUALITY[s.tools.sickle - 1].name : '없음', !s.tools.sickle)}</div>${s.cloth && s.cloth.wear.length ? wardrobe(s) : ''}
        ${bookRows(s)}<h3>기록</h3><div class="recs">${rec('최고 층', s.deepest)}${rec('캔 덩이', st.mined)}${rec('곡괭이질', st.swings)}${rec('번 돈', st.earned)}${rec('상자', st.chests)}${rec('의뢰', st.orders)}${rec('벤 나무', st.trees || 0)}${rec('딴 약초', st.herbs || 0)}${rec('지은 음식', st.meals || 0)}${rec('벤 쐐기풀', st.ramie || 0)}${rec('짠 천', (s.cloth && s.cloth.made.bolt) || 0)}${rec('지은 옷', (s.cloth && s.cloth.made.wear) || 0)}</div>` });
    }
    if (menuTab === 'skill') {
      const b = levelBonus(s.level), n = levelBonus(s.level + 1), p100 = (x) => `${Math.round(x * 100)}%`;
      const up = (a, c, f = (x) => x, better = 1) => (Math.abs(c - a) > 1e-9 && Math.sign(c - a) === better ? ` <span class="up">→ ${f(c)}</span>` : '');
      const life = `<div class="cards">${Object.entries(SKILLS).map(([k, name]) => {
        const K = s.skills[k], q = S.skillOf(s, k);
        return card({ icon: { fell: 'axe2', carp: 'house', smith: 'anvil', herb: 'darae', cook: 'pot', weave: 'loom' }[k], name: `${name} <em>${K.lv}</em>`, chips: `${pct(K.xp, skillNeed(K.lv))}`,
          meta: `${k === 'fell' ? `도끼 힘 ×${q.power.toFixed(2)} · 톱 ×${q.saw.toFixed(2)}` : k === 'smith' ? `망치 ×${q.power.toFixed(2)} · 풀무 ×${q.work.toFixed(2)}` : k !== 'carp' ? `손놀림 ×${q.hand.toFixed(2)}` : `일손 ×${q.work.toFixed(2)}`}${['herb', 'cook', 'weave'].includes(k) ? '' : ` · 박자 너그러움 ${q.zone.toFixed(2)}초`}` });
      }).join('')}</div>`;
      return W({ icon: `pick${s.pick}`, title: `숙련 <em>${s.level}</em>`, sub: '하는 만큼 오른다', body:
        stat('광부 경험치', `${s.xp} / ${need}`, '', pct(s.xp, need)) + '<div class="grid2">' +
        stat('기력 최대', `${b.stamina}${up(b.stamina, n.stamina)}`) +
        stat('곡괭이 팔 힘', `${p100(b.arm)}${up(b.arm, n.arm, p100)}`, '금이 나는 빠르기') +
        stat('정 솜씨', `${p100(b.chisel)}${up(b.chisel, n.chisel, p100)}`, '한 번에 깎는 양') +
        stat('팔 떨림', `×${b.sway.toFixed(2)}${up(b.sway, n.sway, (x) => '×' + x.toFixed(2), -1)}`, '낮을수록 좋다') +
        stat('빗나감', `${(b.scatter * 100).toFixed(1)}cm${up(b.scatter, n.scatter, (x) => (x * 100).toFixed(1) + 'cm', -1)}`, '낮을수록 좋다') +
        stat('손놀림', `${p100(b.ctrl)}${up(b.ctrl, n.ctrl, p100)}`, '연장이 겨눈 곳을 따라가는 빠르기') +
        stat('잘 먹히는 힘', `${p100(b.sweet[0])}~${p100(b.sweet[1])}`, `힘 차는 시간 ${b.fill.toFixed(2)}초`) +
        '</div><h3>생활 숙련</h3>' + life + `<h3>약초</h3><div class="cards">${Object.entries(HERBS).map(([k, H]) => { const n = (s.stats.herbK || {})[k] || 0; return card({ icon: k, name: H.name, meta: H.where, cls: n ? '' : 'own', chips: n ? `<span>${n}번 땄다</span>` : '<span>아직 못 만났다</span>' }); }).join('')}</div>` });
    }
    if (menuTab === 'bag') {
      const bg = S.bagOf(s), list = [...lumpItems(s), ...restItems(s), ...herbItems(s), ...clothItems(s)], hg = G.basketG(s);
      return W({ icon: `bag${s.bag}`, title: bg.name, sub: `${S.bagCount(s)} / ${bg.size}kg`, body: pct(S.bagCount(s), bg.size, S.bagSpace(s) <= 0 ? 'red' : '') +
        (list.length ? split(list, 'bag', 24) : s.life && LP.load(s) ? '' : none(`bag${s.bag}`, '가방이 비었다')) + (s.life ? LP.load(s) : '') + (hg ? `<p>${ic('darae')} 약초 바구니 ${hg} / ${HERB.cap}g</p>` : '') + (s.store.length ? `<p>${ic('chest')} 집 창고에 원석 ${s.store.length}덩이</p>` : '') });
    }
    if (menuTab === 'map') return W({ icon: 'scroll', title: s.where === 'mine' ? (s.life ? '첫 갱' : `갱 ${s.floor}층`) : s.life ? '마을 지도' : '루멘데일 지도', sub: s.where === 'mine' ? '지나온 자리만 그려진다' : '', body: '<canvas id="mapCv"></canvas>' });
    return W({ icon: 'anvil', title: '설정', body: optRows() });
  }

  // ---- 설정 ----
  const row = (n, sub, c) => `<div class="row"><span class="grow">${n}${sub ? `<small>${sub}</small>` : ''}</span>${c}</div>`;
  const seg = (key, list) => `<div class="seg">${list.map(([v, n]) => `<button data-opt="${key}" data-v="${v}" class="${String(opt[key]) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const rng = (key, a, b, st) => `<input type="range" data-rng="${key}" min="${a}" max="${b}" step="${st}" value="${opt[key]}" aria-label="${key}">`;
  function optRows() {
    const armed = Date.now() - resetArmed < 4000, touch = A.touch();
    return `<h3>소리</h3>${row('음악', '', rng('music', 0, 1, 0.05))}${row('둘레 소리', '바람·새·비·불·물', rng('amb', 0, 1, 0.05))}${row('일하는 소리', '', rng('sfx', 0, 1, 0.05))}
      <h3>화면</h3>${row('그림 품질', '자동은 기기 빠르기에 맞춘다', seg('gfx', [['auto', '자동'], ['low', '낮게'], ['mid', '보통'], ['high', '높게']]))}${row('화면 흔들림', '', seg('shake', [[1, '켜기'], [0, '끄기']]))}${row('대화 글 빠르기', '', seg('text', [['slow', '느리게'], ['mid', '보통'], ['fast', '빠르게'], ['now', '한 번에']]))}${A.canFs() ? row('전체화면', '', `<button id="optFs" class="plain">${A.isFs() ? '끄기' : '켜기'}</button>`) : ''}
      <h3>조작</h3>${row('둘러보기 빠르기', '', rng('sens', 0.4, 2, 0.1))}${row('위아래 뒤집기', '', seg('invert', [[0, '끄기'], [1, '켜기']]))}${touch ? row('조작판 높이', '막대·버튼 자리', seg('lift', [['low', '낮게'], ['mid', '보통'], ['high', '높게']])) : ''}<h3>조작법</h3>${keysHtml()}
      ${A.inGame() ? `<h3>놀이</h3>${row('첫 화면으로', '하던 데까지 저장된다', '<button id="optTitle" class="plain">나가기</button>')}${row('처음부터', '이야기·돈·연장·숙련이 모두 지워진다', `<button id="optReset" class="danger">${armed ? '한 번 더 누르면 지운다' : '지우고 다시'}</button>`)}` : ''}`;
  }
  const K = (...k) => k.map((x) => `<kbd>${x}</kbd>`).join('');
  function keysHtml() {
    const L = A.touch() ? [['왼쪽 막대', '걷기 · 끝까지 밀면 달리기'], ['화면 끌기', '둘러보기 · 두 손가락으로 가까이'], ['연장 버튼', '일하기 (캐기·베기·켜기·메질)'], ['떠오르는 글', '말 걸기·열기·싣기'], ['채굴', '막대로 겨누고 곡괭이를 누르고 있다가 뗀다']]
      : A.padOn() ? [['왼쪽 막대', '걷기 (누르면 달리기)'], ['오른쪽 막대', '둘러보기'], ['A', '말 걸기·열기·싣기'], ['X · RT', '일하기'], ['Y', '내 정보'], ['LB · RB', '여행빵 · 썰매'], ['B', '나가기']]
        : [[K('W', 'A', 'S', 'D'), '걷기'], [K('Shift') + ' ' + K('Ctrl'), '달리기 · 살살 걷기'], ['마우스', '둘러보기 (화면을 누르면 잡힌다, 휠로 가까이)'], [K('E'), '말 걸기·열기·싣기'], [K('T'), '곁의 다른 일'], ['왼쪽 단추 ' + K('Space'), '일하기 (캐기·베기·켜기·메질)'], [K('1') + K('2'), '채굴 중 곡괭이·정'], [K('F') + ' ' + K('G'), '여행빵 · 썰매 밧줄'], [K('Tab') + ' ' + K('M') + ' ' + K('I'), '일지 · 지도 · 가방'], [K('Esc'), '나가기 · 쉬어 가기']];
    return `<dl class="keys">${L.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  }
  const pausePanel = (s) => win({ icon: 'lamp', title: '쉬어 가기', sub: `${ST.dayText(s)} · ${S.clockText(s)}`, body: `<div class="rest">${[['', '계속하기', 'data-close'], ['log', '일지', 'data-tab="log"'], ['map', '지도', 'data-tab="map"'], ['opt', '설정', 'data-tab="opt"'], ['', '첫 화면으로', 'id="optTitle"']].map(([, n, a]) => `<button ${a}>${n}</button>`).join('')}</div>` });
  const optPanel = () => win({ icon: 'anvil', title: '설정', body: optRows() });

  const DRAW = { shop: shopPanel, menu: menuPanel, smith: smithPanel, home: homePanel, bed: bedPanel, mason: masonPanel, mine: minePanel, forge: forgePanel, kiln: kilnPanel, cook: cookPanel, dish: dishPanel, bench: benchPanel, loom: loomPanel, vat: vatPanel, plot: plotPanel, board: boardPanel, pause: pausePanel, opt: optPanel };
  function render() {
    const p = $('panel');
    document.body.classList.toggle('paneled', !!panel);   // 창이 열리면 놀이 표시와 터치 조작판을 가린다
    if (!panel) { p.hidden = true; return; }
    p.hidden = false;
    // 같은 창을 다시 그릴 때는 보던 자리를 지킨다
    const pk = `${panel}:${panel === 'menu' ? menuTab : shopTab}`, old = p.querySelector('.wb'), top = pk === panelKey && old ? old.scrollTop : 0;
    p.innerHTML = rich(DRAW[panel](A.s));
    p.classList.toggle('open', pk.split(':')[0] !== panelKey.split(':')[0]);
    if (panelKey && pk !== panelKey && pk.split(':')[0] === panelKey.split(':')[0]) sfx.page && sfx.page();
    panelKey = pk;
    p.querySelector('.wb').scrollTop = top;
    wire(p);
    if (panel === 'menu' && menuTab === 'map') { const y = drawMap($('mapCv'), A.s, { mark: ST.markOf(A.s), seen: A.seen() }), b = p.querySelector('.wb'); if (b.scrollHeight > b.clientHeight + 8) b.scrollTop = y - b.clientHeight / 2; }
  }
  function wire(p) {
    const s = A.s, all = (q, fn) => p.querySelectorAll(q).forEach((b) => (b.onclick = () => fn(b))), on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    const sold = (r) => { if (r.ok) { sfx.coin(); toast(`💰${r.gain} 벌었다`); } render(); };
    all('[data-sel]', (b) => { sel = b.dataset.sel; render(); });
    all('[data-shop]', (b) => { shopTab = b.dataset.shop; render(); });
    all('[data-close]', close);
    all('[data-sell]', (b) => sold(S.sell(s, Number(b.dataset.sell))));
    all('[data-sellkind]', (b) => sold(S.sellAll(s, b.dataset.sellkind)));
    on('sellAll', () => sold(S.sellAll(s)));
    all('[data-deliver]', (b) => { const r = S.deliver(s, Number(b.dataset.deliver)); if (r.ok) { sfx.coin(); toast(`의뢰를 마쳤다 💰${r.reward}`); A.onLevelUp(r.levelUp); } else toast(r.reason); render(); });
    on('upPick', () => { const r = S.upgradePick(s); r.ok ? (sfx.coin(), sfx.iron(), toast(`${S.pickOf(s).name}을(를) 만들었다`)) : toast(r.reason); render(); });
    on('upBag', () => { const r = S.upgradeBag(s); r.ok ? (sfx.coin(), sfx.cloth(), toast(`${S.bagOf(s).name}을(를) 샀다`)) : toast(r.reason); render(); });
    all('[data-ask]', (b) => { const r = AK.giveAsk(s, Number(b.dataset.ask)); if (r.ok) { sfx.coin(); toast(`${FOLK[r.ask.who].name}에게 보냈다 💰${r.reward}`, 2600); if (r.skillUp) setTimeout(() => toast(`${SKILLS[r.skill]} ${s.skills[r.skill].lv}레벨`, 2000), 1200); save(); } render(); });
    on('reroll', () => { const r = S.rerollOrders(s); if (r.ok) { AK.rerollAsks(s); sfx.page(); } else toast(r.reason); render(); });
    all('[data-quarry]', (b) => { const k = bedKey, i = Number(b.dataset.quarry); close(); A.startQuarry(k, i); });
    on('sellStone', () => { const r = S.sellStone(s); if (r.ok) { sfx.coin(); toast(`짐을 팔았다 💰${r.gain}`); save(); } render(); });
    on('eatHome', () => { const r = S.eatHome(s); if (r.ok) { sfx.bowl(); sfx.eat(); toast('배가 든든하다'); } render(); });
    on('eatNow', () => { A.eatRice(); render(); });
    on('buyRice', () => { const r = S.buyRice(s); if (r.ok) sfx.coin(); render(); });
    all('[data-tab]', (b) => { panel = 'menu'; menuTab = b.dataset.tab; sel = null; render(); });
    all('[data-opt]', (b) => { const v = b.dataset.v; opt[b.dataset.opt] = v === '0' || v === '1' ? Number(v) : v; A.saveOpt(); render(); });
    p.querySelectorAll('[data-rng]').forEach((b) => { b.oninput = () => { opt[b.dataset.rng] = Number(b.value); A.saveOpt(); }; b.onchange = () => { if (b.dataset.rng === 'sfx') sfx.ok(); }; });
    on('optFs', () => { A.toggleFs(); setTimeout(render, 250); });
    on('optTitle', () => { close(); A.toTitle(); });
    on('optReset', () => { if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); render(); return; } resetArmed = 0; close(); A.resetGame(); });
    all('[data-goods]', (b) => { const r = S.sellGoods(s, b.dataset.goods); if (r.ok) { sfx.coin(); toast(`${r.n}개 팔았다 💰${r.gain}`); save(); } render(); });
    all('[data-herb]', (b) => { const r = G.sellHerbs(s, b.dataset.herb); if (r.ok) { sfx.coin(); toast(`${HERBS[b.dataset.herb].name} ${r.g}g 팔았다 💰${r.gain}`); save(); } render(); });
    all('[data-cook]', (b) => { const k = b.dataset.cook; if (!CK.canCook(s, k).ok) return render(); close(); A.cook(k); });
    all('[data-pantry]', (b) => { const k = b.dataset.pantry, r = CK.buyPantry(s, k, Number(b.dataset.n || 1)); if (r.ok) { sfx.coin(); save(); } else toast(r.why === 'full' ? (s.life ? '더는 들고 갈 수 없다. 헛간에 넣고 오자' : '찬장이 찼다') : '돈이 모자라다'); render(); });
    all('[data-eatpack]', (b) => { const r = CK.eatPacked(s, +b.dataset.eatpack); if (r.ok) { sfx.eat(); toast(r.fx === 'vigor' ? `든든하다 · 기력 +${r.gain}` : `든든하다 · 배 +${r.full}`); save(); } render(); });
    all('[data-selldish]', (b) => { const r = CK.sellPacked(s, +b.dataset.selldish); if (r.ok) { sfx.coin(); toast(`${CK.dishName(r.k, r.q)} 💰${r.gain}`); save(); } render(); });
    all('[data-usetool]', (b) => { const k = b.dataset.usetool, r = G.useTool(s, k); if (r.ok) { sfx.iron(); toast(`${QUALITY[r.q].name} ${RECIPES[k].name}${k === 'hoe' ? '를' : '을'} 쓴다`); save(); } render(); });
    all('[data-cl]', (b) => { const k = b.dataset.cl, a = +b.dataset.a; if (!CL.canDo(s, k, a).ok) return render(); close(); A.cloth(k, a); });
    on('clGo', () => { close(); A.clothResume(); }); on('clDrop', () => { if (Date.now() - dropArmed > 4000) { dropArmed = Date.now(); render(); return; } dropArmed = 0; CL.dropCloth(s); sfx.thud(); save(); render(); });
    all('[data-warp]', (b) => { const r = CL.setWarp(s, +b.dataset.warp); if (r.ok) { sfx.cloth(); sfx.treadle && sfx.treadle(); toast('날실을 걸고 풀을 먹였다 · 내일 짠다', 2600); save(); } render(); });
    all('[data-sellcl]', (b) => { const [k, i] = b.dataset.sellcl.split(':'), r = CL.sellCloth(s, k, +i); if (r.ok) { sfx.coin(); toast(`${{ tae: '속껍질 한 묶음', yarn: '실 한 타래', bolt: '천 한 필', wear: '옷 한 벌' }[k]} 💰${r.gain}`); save(); } render(); });
    all('[data-wear]', (b) => { const r = CL.wearIt(s, +b.dataset.wear); if (r.ok) { sfx.cloth(); toast(r.on ? `${CL.wearName(r.w)} · 입었다` : '벗어 두었다'); save(); if (r.on && s.where === 'village') { close(); A.dressUp(); return; } } render(); });
    all('[data-smelt]', (b) => {
      const r = S.startSmelt(s, b.dataset.smelt);
      if (!r.ok) { toast({ char: `숯이 모자라다 (${r.need}kg)`, money: '가마 빌릴 돈이 없다', busy: '하던 일부터 끝내자', none: '넣을 광석이 없다' }[r.why] || '못 한다', 2600); return render(); }
      sfx.pour(); close(); toast('가마에 광석과 숯을 넣었다', 1800); save();
    });
    all('[data-forge]', (b) => {
      const r = S.startForge(s, b.dataset.forge);
      if (!r.ok) { toast({ metal: '금속이 모자라다. 먼저 제련로에서 녹이자', gem: '갈 원석이 모자라다', base: '물릴 반지가 없다. 먼저 벼리자', money: '화덕 빌릴 돈이 없다', busy: '하던 일부터 끝내자', have: '이미 있다', weak: `숙련도 ${r.need} 이상이라야 다룬다`, smith: `대장일 숙련 ${r.need} 이상이라야 한다`, char: `숯 ${r.need}kg이 든다` }[r.why] || '못 한다', 2600); return render(); }
      const how = RECIPES[b.dataset.forge].how; if (how === 'grind') sfx.put(); else sfx.iron(); close(); toast(how === 'cast' ? '도가니를 화덕에 묻었다' : how === 'grind' ? '돌을 손잡이에 붙였다' : '화덕에 얹었다', 1800); save();
    });
    on('buyIron', () => { const r = S.buyIron(s); if (r.ok) { sfx.coin(); save(); } render(); });
    on('sellChar', () => { const r = S.sellCharcoal(s); if (r.ok) { sfx.coin(); toast(`숯 ${r.n}kg을 팔았다 💰${r.gain}`); save(); } render(); });
    on('buyChar', () => { const r = S.buyCharcoal(s); if (r.ok) { sfx.coin(); save(); } render(); });
    all('[data-ftab]', (b) => { forgeTab = b.dataset.ftab; render(); });
    on('abandon', () => { A.dropWork(); render(); });
    on('resume', () => { S.resumeWork(s); close(); });
    on('lightKiln', () => { A.lightKiln(); render(); });
    on('takeChar', () => { A.takeChar(); render(); });
    on('buyAxe', () => { const r = S.buyAxe(s); r.ok ? (sfx.coin(), sfx.iron(), toast(`${S.axeOf(s).name}을(를) 샀다`)) : toast(r.reason); render(); });
    all('[data-tool]', (b) => { const r = S.buyTool(s, b.dataset.tool); r.ok ? (sfx.coin(), sfx.iron(), toast(`${TOOLS[b.dataset.tool].name}을(를) 샀다`)) : toast(r.reason); render(); });
    all('[data-supply]', (b) => { const U = SUPPLY[b.dataset.supply], r = S.buySupply(s, b.dataset.supply); r.ok ? (sfx.coin(), toast(`${U.name} ${U.pack}을(를) 집터로 날라 준다`)) : toast(r.reason); render(); });
    on('buyPlot', () => { const r = S.buyPlot(s); if (r.ok) { sfx.coin(); sfx.gem(); toast('집터를 샀다. 말뚝 자리부터 다지자', 3600); save(); } else toast(r.reason); render(); });
    on('deliver', () => { const r = S.deliverToPlot(s); if (r.ok) { sfx.thud(); toast(r.kind === 'logs' ? '통나무를 집터에 부렸다' : `돌 ${r.w}kg을 집터에 부렸다`); save(); } else toast(r.why === 'far' ? '썰매를 집터 곁까지 끌고 오자' : '집터가 없다'); render(); });
    on('storeAll', () => { const r = S.storeAll(s); r.ok ? (sfx.pour(), toast(`원석 ${r.n}덩이를 창고에 넣었다`)) : toast('넣을 원석이 없다'); save(); render(); });
    all('[data-take]', (b) => { const r = S.takeStore(s, Number(b.dataset.take)); if (!r.ok) toast(r.reason || '꺼낼 수 없다'); render(); });
    on('sleep', () => { close(); A.sleep(); }); if (s.life) LP.wire(p, render, close);
    all('[data-floor]', (b) => { close(); A.toFloor(Number(b.dataset.floor)); });
  }
  function close() { if (!panel) return; panel = null; panelKey = ''; $('panel').hidden = true; document.body.classList.remove('paneled'); A.onClose && A.onClose(); }
  function show(type, o = {}) { if (o.bed) bedKey = o.bed; if (o.ftab) forgeTab = o.ftab; panel = type; sel = null; shopTab = A.s.life ? 'buy' : 'sell'; A.onOpen && A.onOpen(); render(); }
  // 넘기기 (게임패드 LB·RB, 키보드 Q·E)
  function flip(k) { if (panel === 'menu') { const i = TABS.findIndex((t) => t[0] === menuTab); menuTab = TABS[(i + k + TABS.length) % TABS.length][0]; sel = null; render(); } else if (panel === 'shop') { shopTab = shopTab === 'sell' ? 'buy' : 'sell'; render(); } else if (panel === 'forge') { forgeTab = forgeTab === 'smelt' ? 'forge' : 'smelt'; render(); } }
  return { get open() { return panel; }, get tab() { return menuTab; }, show, close, render, flip, menu(tab) { menuTab = tab || menuTab; show('menu'); } };
}
