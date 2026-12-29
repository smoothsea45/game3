// lifepanels.js — 누나의 집 이야기의 창 (그리기와 단추만): 누나의 집(살림·보태기·저녁·잠)·알림판·일지·광산 것인 광석. 규칙은 life·family·job·stock, 부품은 ui.js
// 상점과 대장간은 panels.js의 창을 같이 쓴다. 같은 창 안에서 옛 이야기의 이름과 규칙이 섞이지 않게 여기서는 옛 이야기를 부르지 않는다
import * as L from './life.mjs';
import * as J from './job.mjs';
import { weekAhead } from './family.mjs';
import { shelf, totals, canGive, ware } from './stock.mjs';
import { JOB, ITEMS, PANTRY, COOK } from './data.mjs';
import { clockText } from './sim.mjs';
import { holdN } from './cook.mjs';
import { ic, esc, rich, win, card, lump, lumpName } from './ui.js';

const n1 = (x) => String(Math.round(x * 10) / 10), won = (x) => Math.floor(x).toLocaleString();
const ICON = { 'food:barley': 'grain', 'food:cheese': 'jang', 'food:salt': 'salt', 'food:oil': 'oil', 'food:honey': 'honey', 'food:bread': 'rice', 'fuel:pine': 'log', 'fuel:oak': 'log', 'fuel:charcoal': 'charcoal' };
export const iconOf = (w) => ICON[w] || (w.startsWith('herb:') ? w.slice(5) : w.startsWith('dish:') ? `d_${w.slice(5)}` : 'chest');

const SOLD = { rice: 'food:barley', jang: 'food:cheese', honey: 'food:honey' };      // 상점의 먹을 것 → 헛간의 이름
/** 상점에서 사는 먹을 것: 몇이면 한 사람 하루치인지 함께 적는다. 산 것은 들고 가서 헛간에 넣는다 */
export const foodCards = (s) => Object.entries(SOLD).map(([k, w]) => { const P = PANTRY[k], have = holdN(s, k), b = (n) => `<button class="${n > 1 ? 'prim' : ''}" data-pantry="${k}" data-n="${n}" ${s.money >= P.cost * n && have + n <= COOK.hold ? '' : 'disabled'}>${n}${P.unit} 💰${P.cost * n}</button>`; return card({ cls: 'two', icon: ICON[w], name: P.name, meta: `한 사람 하루치는 ${n1(1 / ware(w).ration)}${P.unit} · 들고 있는 것 ${have}/${COOK.hold}`, btn: b(1) + b(5) }); }).join('');

/** A = 창이 쓰는 것들(panels.js와 같다), kit = panels.js의 부품 { hint, stat, purse } */
export function createLifePanels(A, { hint, stat, purse }) {
  const { sfx, toast, save } = A; let give = 0;      // 건넬 돈 (밀어서 정한다)
  const amount = (w, n) => `${n1(n)}${ware(w).unit}`;

  // ---- 누나의 집 ----
  /** 누나에게 건넬 돈: 밀어서 정하고, 내게 얼마가 남는지 같이 본다 */
  const purseCard = (s) => `<div class="give"><span class="pic">${ic('coin', 48)}</span><span class="nm">누나에게 건넬 돈 <em id="gvN">💰${give}</em><small id="gvL">내게 남는 돈 💰${won(s.money - give)}</small></span><button class="prim" id="gvGo" ${give ? '' : 'disabled'}>건네기</button><div class="gv"><button data-gv="-10" aria-label="10 덜">−10</button><input type="range" id="gvR" min="0" max="${s.money}" step="1" value="${give}" aria-label="건넬 돈"><button data-gv="10" aria-label="10 더">+10</button></div></div>`;
  /** 저녁을 먹었으면 무엇을 먹고 그 가운데 내 것이 무엇이었는지, 아니면 어제의 셈 */
  function meal(s) {
    const F = s.family, r = L.ateToday(s) ? F.now : null, y = F.log[F.log.length - 1];
    if (r) return `<h3>오늘 저녁</h3><div class="grid2">${stat('먹은 것', L.goodsText(r.used.filter((u) => u.n > 0.05)) || '없다', r.short > 0.05 ? '<span class="bad">모자라서 다 같이 덜 먹었다</span>' : r.bought > 0.05 ? '모자란 것은 집안 돈으로 샀다' : '네 식구가 먹었다')}${stat('그 가운데 내가 넣은 것', r.mine.length ? L.goodsText(r.mine.filter((u) => u.n > 0.05)) : '없다')}</div>`;
    if (!y || y.d !== s.day - 1) return ''; const got = Object.values(y.earn).reduce((a, n) => a + n, 0), g = y.gave;
    return `<h3>어제의 살림</h3><div class="grid2">${stat('들어온 돈', `💰${won(got + g.money)}`, g.money ? `누나와 매형 ${won(got)} · 내가 건넨 돈 ${won(g.money)}` : '누나와 매형이 벌었다')}${stat('나간 돈', `💰${won(y.spent)}`, [y.fee ? `세와 기름 ${won(y.fee)}` : '', y.stocked ? `보리 ${y.stocked}컵을 들였다` : '', y.short > 0.05 ? '<span class="bad">먹을 것이 모자랐다</span>' : ''].filter(Boolean).join(' · '))}</div>`;
  }
  function home(s) {
    const F = s.family, W = weekAhead(s), D = W.daily, H = totals(shelf(s, 'home')), food = Object.keys(H).filter((w) => ware(w).ration), fuel = Object.keys(H).filter((w) => ware(w).fire), key = L.homeScene(s), ate = L.ateToday(s), G = canGive(s), mine = Object.keys(G).filter((w) => G[w] > 0.05), g = F.gave;
    give = Math.min(give, s.money); const today = [g.money ? `💰${won(g.money)}` : '', g.food > 0.005 ? `먹을 것 한 사람 ${n1(g.food)}일 치` : '', g.fuel > 0.05 ? `땔감 ${n1(g.fuel)}kg` : ''].filter(Boolean).join(' · ');
    // 들고 온 것이 있으면 그것부터 보인다
    const goods = mine.map((w) => { const W1 = ware(w), n = Math.floor(G[w] * 10) / 10, one = !/^(herb|fuel)/.test(w) && n > 1; return card({ cls: one ? 'two' : '', icon: iconOf(w), name: `${W1.name} <em>${amount(w, n)}</em>`, meta: W1.ration ? `한 사람 ${n1(n * W1.ration)}일 치` : `${n1(n * W1.fire)}kg만큼 탄다`, btn: `${one ? `<button data-gw="${w}" data-n="1">1${W1.unit}</button>` : ''}<button class="prim" data-gw="${w}" data-n="${n}">${one ? '모두 ' : ''}넣기</button>` }); }).join('');
    const body = meal(s) + `<h3>살림</h3><div class="grid2">${
      stat('먹을 것', `${n1(W.foodDays)}일 치`, food.map((w) => `${ware(w).name} ${amount(w, H[w])}`).join(' · ') || '헛간이 비었다')}${
      stat('땔감', `${n1(W.fuelDays)}일 치`, fuel.map((w) => `${ware(w).name} ${amount(w, H[w])}`).join(' · ') || '없다')}${
      stat('집안 돈', `💰${won(F.money)}`, F.owe ? `<span class="bad">밀린 세 ${won(F.owe)}</span>` : '누나가 장부를 쥐고 있다')}${
      D.gap > 0.5 ? stat('하루에 모자란 돈', `<span class="bad">💰${won(D.gap)}</span>`, `버는 돈 ${won(D.earn)} · 드는 돈 ${won(D.need)} · 이대로면 ${D.lasts}일 버틴다`) : stat('하루에 남는 돈', `💰${won(-D.gap)}`, `버는 돈 ${won(D.earn)} · 드는 돈 ${won(D.need)}`)}</div>
      <h3>보태기 ${today ? `<small>오늘 ${today}</small>` : ''}</h3>${goods ? `<div class="cards">${goods}</div>` : ''}${s.money > 0 ? purseCard(s) : ''}${goods ? '' : '<p class="soft">상점에서 먹을 것을 사 오면 여기서 헛간에 넣는다.</p>'}` +
      hint('저녁이면 시어머니가 헛간에 있는 것으로 상을 차린다. 밤이면 누나가 집안 돈으로 세와 기름값을 내고, 남으면 보리를 들여놓는다. 보태지 않고 가지고 있어도 된다.');
    const big = key ? `<button class="big prim" id="lfIn">${L.homeVerb(s, key)}</button>` : ate ? '<button class="big prim" id="sleep">잔다</button>' : s.clock < L.EVENING ? '<button class="big prim" id="lfRest">저녁까지 쉰다</button>' : '<button class="big prim" id="sleep">잔다</button>';
    return win({ icon: 'house', title: '누나의 집', sub: `${L.dateText(s)} · ${clockText(s)}`, purse: `<small>내 돈</small> ${purse(s)}`, body, foot: big });
  }

  // ---- 알림판 ----
  function board(s) {
    const J0 = s.job, when = s.day < JOB.from ? `${L.dateOf(JOB.from)} 아침부터` : '지금', pay = Object.entries(JOB.rate).map(([k, v]) => `검수한 ${ITEMS[k].name} 1kg에 💰${v}`).join(', ');
    return win({ icon: 'scroll', title: '알림판', body: `<div class="notes"><article class="note ${J0 ? 'ok' : ''}">${lump('copper', 0, 1)}<h4>광산에서 사람을 구함</h4><small class="by">${when} · 광산 앞 반장에게</small><p>${pay}</p><small>돌 무게는 치지 않는다. 캔 것은 모두 광산의 것이다. 오전에 한 번, 오후에 한 번. 점심은 주지 않는다. 나와서 말하면 그날 치를 그 자리에서 준다.</small>${J0 ? '<b class="has">일하고 있다</b>' : ''}</article></div>` });
  }

  // ---- 일지 ----
  function log(s, W) {
    const Q = L.journal(s), li = (t, sub) => `<li>${esc(t)}<small>${sub}</small></li>`, pay = s.job ? s.job.log.slice(-7).reverse() : [];
    return W({ icon: 'scroll', title: '일지', sub: `${L.dateText(s)} · ${clockText(s)}`, body:
      `<div class="page"><section><h3>지금 할 일</h3><div class="now"><b>${esc(Q.now)}</b>${Q.tip ? `<p>${esc(Q.tip)}</p>` : ''}</div><h3>일기</h3>${Q.diary.length ? `<ul class="jl">${Q.diary.map((e) => li(e.t, L.dateOf(e.d))).join('')}</ul>` : '<p>아직 적은 것이 없다.</p>'}</section>
      <section><h3>품삯 <small>지난 이레</small></h3>${pay.length ? `<ul class="jl">${pay.map((e) => li(`💰${e.pay}`, `${L.dateOf(e.d)} · 검수한 ${Object.entries(e.kg).map(([k, n]) => `${ITEMS[k].name} ${n1(n)}kg`).join(', ')}`)).join('')}</ul>` : '<p>아직 받은 품삯이 없다.</p>'}
      <h3>만난 사람 <small>${Q.met.length}</small></h3>${Q.met.length ? `<div class="chips">${Q.met.map((q) => `<span><b>${q.name}</b>${q.role ? ` <small>${q.role}</small>` : ''}</span>`).join('')}</div>` : '<p>아직 없다.</p>'}</section></div>` });
  }

  // ---- 지고 있는 광산의 광석 ---- 내 것이 아니라 고를 수도 팔 수도 없다
  function load(s) {
    const T = s.job && s.job.load.length ? s.job.load : null, due = J.dueOf(s); if (!T && !due) return '';
    return `<h3>광산의 광석 <small>${T ? `${J.loadKg(s)}kg · 내 것이 아니다` : ''}</small></h3>${T ? `<div class="slots">${T.map((q) => `<span class="slot t1">${ic(lumpName(q.item, q.id, q.p))}<span class="n">${q.w}<small>kg</small></span></span>`).join('')}</div>` : ''}<div class="chips">${T ? `<span>올려 보내면 품삯 💰${J.loadPay(s)}</span>` : ''}${due ? `<span>검수를 마친 품삯 💰${due}</span>` : ''}</div>`;
  }

  // ---- 단추 ----
  function wire(p, render, close) {
    const s = A.s, $ = (id) => p.querySelector(`#${id}`), all = (q, fn) => p.querySelectorAll(q).forEach((b) => (b.onclick = () => fn(b))), R = $('gvR');
    const set = (n) => { give = Math.min(s.money, Math.max(0, Math.round(n))); if (R) R.value = give; $('gvN').innerHTML = rich(`💰${give}`); $('gvL').innerHTML = rich(`내게 남는 돈 💰${won(s.money - give)}`); $('gvGo').disabled = !give; };
    if (R) R.oninput = () => set(+R.value); all('[data-gv]', (b) => set(give + Number(b.dataset.gv)));
    if ($('gvGo')) $('gvGo').onclick = () => { const n = give, r = L.handMoney(s, n); if (!r.ok) return; give = 0; sfx.coin(); toast(`누나에게 ${n}실버를 건넸다`, 2400); save(); render(); };
    all('[data-gw]', (b) => { const w = b.dataset.gw, n = Number(b.dataset.n), r = L.handGoods(s, w, n); if (r.ok) { sfx.put(); toast(`헛간에 넣었다: ${ware(w).name} ${amount(w, n)}`, 2400); save(); } render(); });
    if ($('lfIn')) $('lfIn').onclick = () => { const key = L.homeScene(s); close(); A.goHome(key); };
    if ($('lfRest')) $('lfRest').onclick = () => { close(); A.restTill(); };
  }
  return { home, board, log, load, wire };
}
