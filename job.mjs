// 의식주 — 고용 광부 (순수): 광산에서 고용주의 광석을 캐고, 검수한 광물만큼 품삯을 받는다
// s.job = { since 고용된 날, first 처음 들어간 날, d 세는 날, n 그날 들어간 번수(오전·오후 둘까지), off 그날 일을 마쳤나, in 지금 갱 안인가, tool 'own' 내 곡괭이 | 'lent' 광산에서 빌린 것,
//   load: [{ id, item, w, p }] 지고 있는 광석, tally: { 광물: 검수한 kg } 아직 품삯을 못 받은 몫, log: [{ d, kg: { 광물: kg }, pay }] }
// 캔 광석은 처음부터 광산 것이다: 내 가방(s.ores)에 섞이지 않고, 갱을 나설 때 남김없이 달아 넘긴다. 그래서 따로 내다 팔 길이 없다
// 품삯은 settle() 한 곳에서만 나가고, 그 자리에서 검수표를 비운다. 두 번 불러도 한 번만 받는다
import { JOB } from './data.mjs';
import { enterFloor, goVillage, kg1, pure } from './sim.mjs';
import { coin } from './book.mjs';

const r2 = (x) => Math.round(x * 100) / 100;
const today = (s) => { const J = s.job; if (J.d !== s.day) Object.assign(J, { d: s.day, n: 0, off: false }); return J; };
/** 지금 사람을 구하나 (알림판과 반장이 같은 날짜를 말한다) */
export const hiring = (s) => !s.job && s.day >= JOB.from;
export function hire(s, tool = 'own') { if (!hiring(s)) return { ok: false }; s.job = { since: s.day, first: 0, d: s.day, n: 0, off: false, in: false, tool, load: [], tally: {}, log: [] }; return { ok: true }; }

/** 지금 들어갈 수 있나 → { ok, name '오전'|'오후', why: 'none' 고용 안 됨 · 'in' 이미 갱 안 · 'off' 오늘은 마쳤다 · 'twice' 두 번 들어갔다 · 'late' 늦었다 } */
export function nextShift(s) {
  if (!s.job) return { ok: false, why: 'none' }; const J = today(s); if (J.in) return { ok: false, why: 'in' }; if (J.off) return { ok: false, why: 'off' }; if (J.n >= 2) return { ok: false, why: 'twice' }; if (s.clock >= JOB.last) return { ok: false, why: 'late' };
  return { ok: true, name: J.n >= 1 || s.clock >= JOB.noon ? '오후' : '오전' };
}
/** 갱에 들어간다. 오전 일을 마치고 오후에 들어가기를 고르면 점심때는 지나간다 */
export function goDown(s) {
  const q = nextShift(s); if (!q.ok) return q; const J = s.job, pm = q.name === '오후'; J.n = pm ? 2 : 1; J.first ||= s.day; if (pm) s.clock = Math.max(s.clock, JOB.pm); J.in = true; enterFloor(s, JOB.floor); return q;
}
export const loadKg = (s) => (s.job ? kg1(s.job.load.reduce((a, L) => a + L.w, 0)) : 0);
const wage = (kg) => Object.entries(kg).reduce((a, [k, n]) => a + Math.round(n * (JOB.rate[k] || 0)), 0);
/** 아직 못 받은 품삯 */
export const dueOf = (s) => (s.job ? wage(s.job.tally) : 0);
/** 지고 있는 광석을 달고 골랐을 때의 광물 kg과, 거기까지 더한 검수표 */
const assay = (J) => { const got = {}, tally = { ...J.tally }; for (const L of J.load) got[L.item] = (got[L.item] || 0) + pure(L); for (const k in got) { got[k] = r2(got[k]); tally[k] = r2((tally[k] || 0) + got[k]); } return { got, tally }; };
/** 지금 지고 있는 것을 올리면 느는 품삯 */
export const loadPay = (s) => (s.job ? wage(assay(s.job).tally) - dueOf(s) : 0);
/** 광물 kg의 품삯 */
export const payFor = (item, kg) => wage({ [item]: kg });
/** 지고 있는 광석을 두레박에 실어 올려 보낸다: 위에서 달고 골라 검수한다 → { kg 돌째 무게, got 그 속의 광물 kg, pay 이번에 는 품삯 } (빈손이면 null) */
export function sendUp(s) {
  const J = s.job; if (!J || !J.in || !J.load.length) return null; const kg = loadKg(s), pay = loadPay(s), { got, tally } = assay(J); J.load = []; J.tally = tally; return { kg, got, pay };
}
/** 갱 밖으로 나온다. 지고 있던 것은 갱구에서 모두 검수한다 */
export function comeUp(s) { if (!s.job || !s.job.in) return { ok: false }; const sent = sendUp(s); s.job.in = false; goVillage(s); return { ok: true, sent }; }
/** 품삯을 받는다: 검수표에 오른 만큼 한 번에. 오늘 들어갔다 나왔으면 오늘 일은 그것으로 마친다(어제 치만 받으러 온 아침은 그대로 일할 수 있다) → { ok, pay, kg } */
export function settle(s) {
  const J = s.job; if (!J || J.in) return { ok: false }; today(s); const kg = J.tally, pay = wage(kg); J.tally = {}; if (J.n) J.off = true; if (pay) { coin(s, pay, 'wage'); s.stats.earned += pay; }
  if (Object.keys(kg).length) { J.log.push({ d: s.day, kg, pay }); while (J.log.length > JOB.keep) J.log.shift(); } return { ok: true, pay, kg };
}
/** 오늘(또는 day에) 받은 품삯 */
export const paidOn = (s, day = s.day) => (s.job ? s.job.log.reduce((a, e) => a + (e.d === day ? e.pay : 0), 0) : 0);
