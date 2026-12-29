// 의식주 — 가족 살림 (순수): 한집 식구가 벌고, 먹고, 때고, 세를 내고, 모자라면 사거나 굶는다. 주마다 장부를 본다
// s.family = { folk: [{ id, eat 하루 끼니 몫, earn 하루에 버는 돈(재료비를 뺀 몫) }], money 집안 돈, owe 밀린 세, away: { id: 밖에서 먹은 몫 }, gave: { money, food, fuel } 오늘 주인공이 낸 것, log: [하루 기록] }
// 물건은 s.stocks.home 선반에 있다. 아직 게임에는 가족이 없다(원고를 기다린다): s.family가 null이면 아무 일도 하지 않는다. 지금은 모의실험이 쓴다
// 아직 안 이은 것: 주인공의 배(s.full)와 집밥. 가족을 게임에 넣을 때 주인공의 끼니를 이 선반에서 먹게 하고, 그 몫을 여기서 두 번 빼지 않게 한다
import { LIVING, FAMILY, seasonOf } from './data.mjs';
import { coin } from './book.mjs';
import { shelf, spoil, use, worthOf, give } from './stock.mjs';

const r2 = (x) => Math.round(x * 100) / 100, sum = (L, f) => L.reduce((a, e) => a + f(e), 0);
const none = () => ({ money: 0, food: 0, fuel: 0 });
export const newFamily = (folk, money = 0) => ({ folk: folk.map((p) => ({ eat: 1, earn: 0, ...p })), money, owe: 0, away: {}, gave: none(), log: [] });

/** 그날 드는 것: { food 끼니(사람·하루), fuel 장작 kg, fee 방세와 기름 } */
export const needOf = (s, day = s.day) => ({ food: sum(s.family.folk, (p) => p.eat), fuel: FAMILY.fuel[seasonOf(day)], fee: (s.house && s.house.done ? 0 : LIVING.rent) + LIVING.oil });
/** 밖에서 먹었다 (도제의 점심): 그만큼 오늘 집에서 덜 먹는다. 제 몫보다 많이는 못 던다 */
export function ateOut(s, id, n) { const p = s.family.folk.find((x) => x.id === id); if (!p) return { ok: false }; s.family.away[id] = Math.min(p.eat, r2((s.family.away[id] || 0) + n)); return { ok: true }; }

// ---- 주인공이 보탠다 ----
export function giveMoney(s, n) { if (!s.family || !Number.isInteger(n) || n <= 0) return { ok: false, why: 'none' }; if (s.money < n) return { ok: false, why: 'money' }; coin(s, -n, 'home'); s.family.money = r2(s.family.money + n); s.family.gave.money += n; return { ok: true }; }
export function giveGoods(s, w, n) {
  if (!s.family) return { ok: false, why: 'none' }; const L = shelf(s, 'home'), a = worthOf(L, 'ration'), b = worthOf(L, 'fire'), r = give(s, 'home', w, n);
  if (r.ok) { s.family.gave.food = r2(s.family.gave.food + worthOf(L, 'ration') - a); s.family.gave.fuel = r2(s.family.gave.fuel + worthOf(L, 'fire') - b); } return r;
}

// ---- 하루 정산 ----
/** 하루가 저문다 (날짜가 바뀌기 전에 부른다). 번 돈 → 먹기 → 때기 → 세. 끼니가 먼저고 세는 밀릴 수 있다 → 그날 기록 */
export function familyDay(s) {
  const F = s.family; if (!F) return null; const L = shelf(s, 'home'), N = needOf(s), P = FAMILY.price, r = { d: s.day, earn: {}, gave: F.gave, food: 0, bought: 0, short: 0, fuel: 0, fuelBought: 0, cold: 0, fee: 0, spent: 0, lost: 0 };
  for (const p of F.folk) if (p.earn) { r.earn[p.id] = p.earn; F.money = r2(F.money + p.earn); }
  // 있는 것부터 쓰고, 모자란 만큼 돈이 닿는 데까지 산다
  const fill = (key, need, price) => { const got = use(L, key, need).got, miss = Math.max(0, need - got), buy = Math.min(miss, F.money / price), pay = r2(buy * price); F.money = Math.max(0, r2(F.money - pay)); r.spent = r2(r.spent + pay); return [r2(got), r2(buy), miss - buy < 0.005 ? 0 : r2(miss - buy)]; };
  [r.food, r.bought, r.short] = fill('ration', Math.max(0, N.food - sum(Object.values(F.away), (n) => n)), P.food);
  [r.fuel, r.fuelBought, r.cold] = fill('fire', N.fuel, P.fuel);
  const due = r2(F.owe + N.fee); r.fee = Math.min(F.money, due); F.money = r2(F.money - r.fee); F.owe = r2(due - r.fee); r.spent = r2(r.spent + r.fee);
  r.lost = r2(worthOf(spoil(L, s.day + 1), 'ration'));      // 내일이면 상할 것은 버린다
  r.money = F.money; r.owe = F.owe; F.away = {}; F.gave = none(); F.log.push(r); while (F.log.length > FAMILY.keep) F.log.shift(); return r;
}

// ---- 주간 장부 ----
/** 앞으로 days일: 드는 것·가진 것·벌 것(지난 이레의 하루 평균, 없으면 식구마다 적힌 벌이)·모자란 돈 lack과 권하는 몫 share. 사지 않고 선반에서 쓸 것은 뺀다 */
export function weekAhead(s, days = 7) {
  const F = s.family, L = shelf(s, 'home').filter((e) => e.n > 0), P = FAMILY.price; let food = 0, fuel = 0, fee = F.owe;
  for (let i = 0; i < days; i++) { const N = needOf(s, s.day + i); food += N.food; fuel += N.fuel; fee += N.fee; }
  const haveFood = worthOf(L, 'ration'), haveFuel = worthOf(L, 'fire'), past = F.log.slice(-7), earn = past.length ? sum(past, (r) => sum(Object.values(r.earn), (n) => n)) / past.length : sum(F.folk, (p) => p.earn);
  const cost = r2(Math.max(0, food - haveFood) * P.food + Math.max(0, fuel - haveFuel) * P.fuel + fee), income = r2(earn * days), lack = Math.max(0, r2(cost - income - F.money));
  return { days, food, haveFood, fuel, haveFuel, fee, cost, income, money: F.money, lack, share: Math.ceil(lack / 5) * 5, foodDays: r2(haveFood / (food / days)), fuelDays: fuel ? r2(haveFuel / (fuel / days)) : Infinity };
}
/** 지난 days일에 있었던 일 */
export function weekPast(s, days = 7) { const L = s.family.log.filter((r) => r.d > s.day - 1 - days); return { days: L.length, earn: r2(sum(L, (r) => sum(Object.values(r.earn), (n) => n))), gave: { money: sum(L, (r) => r.gave.money), food: r2(sum(L, (r) => r.gave.food)), fuel: r2(sum(L, (r) => r.gave.fuel)) }, spent: r2(sum(L, (r) => r.spent)), short: r2(sum(L, (r) => r.short)), cold: r2(sum(L, (r) => r.cold)), lost: r2(sum(L, (r) => r.lost)) }; }
