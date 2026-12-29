// 의식주 — 가족 살림 (순수): 한집 식구가 벌고, 먹고, 때고, 세를 내고, 모자라면 사거나 굶는다. 주마다 장부를 본다
// s.family = { folk: [{ id, eat 하루 끼니 몫, earn 하루에 버는 돈(재료비를 뺀 몫), me 주인공 }], money 집안 돈, owe 밀린 세, goal 채워 두려는 먹을 것(며칠 치. 없으면 그날 모자란 만큼만 산다),
//   away: { id: 밖에서 먹은 몫 }, gave: { money, food, fuel } 오늘 주인공이 낸 것, mine: { 물건: 내가 넣어 아직 남은 양 }, now 오늘의 셈(저녁을 먹으면 열리고 밤에 닫힌다), log: [하루 기록] }
// 물건은 s.stocks.home 선반에 있다. s.family가 null이면(옛 이야기) 아무 일도 하지 않는다
// 하루 끼니는 저녁상 supper()에서 한 번만 꺼낸다: 밤의 정산 familyDay()는 이미 먹었으면 다시 빼지 않는다. 주인공(me)도 그때 제 몫만큼 배가 찬다
import { LIVING, FAMILY, PANTRY, RATION, seasonOf } from './data.mjs';
import { coin } from './book.mjs';
import { shelf, spoil, use, put, ware, worthOf, give } from './stock.mjs';

const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000, sum = (L, f) => L.reduce((a, e) => a + f(e), 0);
const none = () => ({ money: 0, food: 0, fuel: 0 });
export const newFamily = (folk, money = 0, o = {}) => ({ folk: folk.map((p) => ({ eat: 1, earn: 0, ...p })), money, owe: 0, goal: 0, away: {}, gave: none(), mine: {}, now: null, log: [], ...o });

/** 그날 드는 것: { food 끼니(사람·하루), fuel 장작 kg, fee 방세와 기름 } */
export const needOf = (s, day = s.day) => ({ food: sum(s.family.folk, (p) => p.eat), fuel: FAMILY.fuel[seasonOf(day)], fee: (s.house && s.house.done ? 0 : LIVING.rent) + LIVING.oil });
/** 밖에서 먹었다 (도제의 점심): 그만큼 오늘 집에서 덜 먹는다. 제 몫보다 많이는 못 던다 */
export function ateOut(s, id, n) { const p = s.family.folk.find((x) => x.id === id); if (!p) return { ok: false }; s.family.away[id] = Math.min(p.eat, r2((s.family.away[id] || 0) + n)); return { ok: true }; }

// ---- 주인공이 보탠다 ----
export function giveMoney(s, n) { if (!s.family || !Number.isInteger(n) || n <= 0) return { ok: false, why: 'none' }; if (s.money < n) return { ok: false, why: 'money' }; coin(s, -n, 'home'); s.family.money = r2(s.family.money + n); s.family.gave.money += n; return { ok: true }; }
export function giveGoods(s, w, n) {
  if (!s.family) return { ok: false, why: 'none' }; const L = shelf(s, 'home'), a = worthOf(L, 'ration'), b = worthOf(L, 'fire'), r = give(s, 'home', w, n);
  if (r.ok) { s.family.gave.food = r2(s.family.gave.food + worthOf(L, 'ration') - a); s.family.gave.fuel = r2(s.family.gave.fuel + worthOf(L, 'fire') - b); const M = s.family.mine ||= {}; M[w] = r3((M[w] || 0) + r.n); } return r;
}

// ---- 하루 정산 ----
/** 오늘의 셈을 연다: 그날 번 돈은 이때 한 번만 들어온다 */
function open(s) {
  const F = s.family; if (F.now && F.now.d === s.day) return F.now;
  const r = F.now = { d: s.day, ate: 0, earn: {}, gave: null, food: 0, bought: 0, short: 0, used: [], mine: [], fuel: 0, fuelBought: 0, cold: 0, fee: 0, stocked: 0, spent: 0, lost: 0 };
  for (const p of F.folk) if (p.earn) { r.earn[p.id] = p.earn; F.money = r2(F.money + p.earn); } return r;
}
/** 있는 것부터 쓰고, 모자란 만큼 돈이 닿는 데까지 산다 → [선반에서, 산 것, 모자란 것, 쓴 줄들] */
function fill(F, L, r, key, need, price) {
  const u = use(L, key, need), miss = Math.max(0, need - u.got), buy = Math.min(miss, F.money / price), pay = r2(buy * price); F.money = Math.max(0, r2(F.money - pay)); r.spent = r2(r.spent + pay);
  return [r2(u.got), r2(buy), miss - buy < 0.005 ? 0 : r2(miss - buy), u.used];
}
/** 내가 넣은 것 가운데 쓴 만큼을 던다 → [{ w, n }] (같은 물건이면 내 것부터 쓴 셈으로 친다) */
function fromMine(F, used) { const M = F.mine ||= {}, out = []; for (const { w, n } of used) { const m = r3(Math.min(n, M[w] || 0)); if (m <= 0) continue; M[w] = r3(M[w] - m); if (M[w] < 0.001) delete M[w]; const e = out.find((x) => x.w === w); if (e) e.n = r3(e.n + m); else out.push({ w, n: m }); } return out; }
const merge = (L) => { const out = []; for (const { w, n } of L) { const e = out.find((x) => x.w === w); if (e) e.n = r3(e.n + n); else out.push({ w, n }); } return out; };

/** 저녁상: 오늘 끼니를 꺼내 먹는다 (하루에 한 번. 이미 먹었으면 그 셈을 그대로 돌려준다) → 오늘의 셈 */
export function supper(s) {
  const F = s.family; if (!F) return null; const r = open(s); if (r.ate) return r; r.ate = 1;
  const need = Math.max(0, needOf(s).food - sum(Object.values(F.away), (n) => n)); let used; [r.food, r.bought, r.short, used] = fill(F, shelf(s, 'home'), r, 'ration', need, FAMILY.price.food);
  r.used = merge(used); r.mine = fromMine(F, used); const me = F.folk.find((p) => p.me);      // 모자라면 다 같이 덜 먹는다
  if (me && need > 0) s.full = Math.round(Math.min(100, s.full + RATION.full * Math.max(0, me.eat - (F.away[me.id] || 0)) * (1 - r.short / need)) * 1e4) / 1e4; return r;
}
export const ateToday = (s) => !!(s.family && s.family.now && s.family.now.d === s.day && s.family.now.ate);

/** 하루가 저문다 (날짜가 바뀌기 전에 부른다). 번 돈 → 먹기 → 때기 → 세 → 채워 두기. 끼니가 먼저고 세는 밀릴 수 있다 → 그날 기록 */
export function familyDay(s) {
  const F = s.family; if (!F) return null; const L = shelf(s, 'home'), P = FAMILY.price, r = open(s); supper(s); const N = needOf(s); let used;
  [r.fuel, r.fuelBought, r.cold, used] = fill(F, L, r, 'fire', N.fuel, P.fuel); fromMine(F, used);
  const due = r2(F.owe + N.fee); r.fee = Math.min(F.money, due); F.money = r2(F.money - r.fee); F.owe = r2(due - r.fee); r.spent = r2(r.spent + r.fee);
  const bad = spoil(L, s.day + 1); r.lost = r2(worthOf(bad, 'ration')); fromMine(F, bad);      // 내일이면 상할 것은 버린다
  // 남은 돈으로 먹을 것을 goal일 치까지 채운다 (보리를 컵으로 산다. 밀린 세가 있으면 못 산다)
  if (F.goal && !F.owe) { const want = F.goal * needOf(s, s.day + 1).food - worthOf(L, 'ration'), n = Math.max(0, Math.floor(Math.min(want / ware('food:barley').ration, (F.money - (F.keep || 0)) / PANTRY.rice.cost))); if (n) { put(L, 'food:barley', n, { d: s.day }); r.stocked = n; F.money = r2(F.money - n * PANTRY.rice.cost); r.spent = r2(r.spent + n * PANTRY.rice.cost); } }
  r.gave = F.gave; r.money = F.money; r.owe = F.owe; r.left = worthOf(L, 'ration'); F.away = {}; F.gave = none(); F.now = null; F.log.push(r); while (F.log.length > FAMILY.keep) F.log.shift(); return r;
}

// ---- 주간 장부 ----
/** 앞으로 days일: 드는 것·가진 것·벌 것(지난 이레의 하루 평균, 없으면 식구마다 적힌 벌이)·모자란 돈 lack과 권하는 몫 share. 사지 않고 선반에서 쓸 것은 뺀다 */
export function weekAhead(s, days = 7) {
  const F = s.family, L = shelf(s, 'home').filter((e) => e.n > 0), P = FAMILY.price; let food = 0, fuel = 0, fee = F.owe;
  for (let i = 0; i < days; i++) { const N = needOf(s, s.day + i); food += N.food; fuel += N.fuel; fee += N.fee; }
  const haveFood = worthOf(L, 'ration'), haveFuel = worthOf(L, 'fire'), past = F.log.slice(-7), earn = past.length ? sum(past, (r) => sum(Object.values(r.earn), (n) => n)) / past.length : sum(F.folk, (p) => p.earn);
  const cost = r2(Math.max(0, food - haveFood) * P.food + Math.max(0, fuel - haveFuel) * P.fuel + fee), income = r2(earn * days), lack = Math.max(0, r2(cost - income - F.money));
  // 하루로 나눠 본 살림: 드는 것 need, 버는 것 earn, 모자라는 것 gap(남으면 음수), 지금 가진 것으로 메울 수 있는 날 lasts
  const T = needOf(s), need = r2(T.food * P.food + T.fuel * P.fuel + T.fee), gap = r2(need - earn), save = haveFood * P.food + haveFuel * P.fuel + F.money - F.owe, daily = { need, earn: r2(earn), gap, lasts: gap > 0 ? Math.max(0, Math.floor(save / gap)) : Infinity };
  return { daily, days, food, haveFood, fuel, haveFuel, fee, cost, income, money: F.money, lack, share: Math.ceil(lack / 5) * 5, foodDays: r2(haveFood / (food / days)), fuelDays: fuel ? r2(haveFuel / (fuel / days)) : Infinity };
}
/** 지난 days일에 있었던 일 */
export function weekPast(s, days = 7) { const L = s.family.log.filter((r) => r.d > s.day - 1 - days); return { days: L.length, earn: r2(sum(L, (r) => sum(Object.values(r.earn), (n) => n))), gave: { money: sum(L, (r) => r.gave.money), food: r2(sum(L, (r) => r.gave.food)), fuel: r2(sum(L, (r) => r.gave.fuel)) }, spent: r2(sum(L, (r) => r.spent)), short: r2(sum(L, (r) => r.short)), cold: r2(sum(L, (r) => r.cold)), lost: r2(sum(L, (r) => r.lost)) }; }
