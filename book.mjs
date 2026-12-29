// 의식주 — 돈 장부 (순수). 돈이 드나들 때마다 갈래와 함께 적는다. 돈은 반드시 coin()으로만 바꾼다(tests/stock.test.mjs가 지킨다)
// s.book = [{ d 날, in: { 갈래: 실버 }, out: { 갈래: 실버 } }] 오래된 날부터, KEEP일까지. 빚이 느는 것은 돈이 움직인 것이 아니라 적지 않는다
export const KEEP = 14;
export const WHY = {
  wage: '품삯', ore: '원석', stone: '돌과 나무', herb: '약초', dish: '음식', cloth: '천과 옷', goods: '벼린 물건', char: '숯', ask: '부탁', find: '얻은 돈',
  food: '끼니', live: '살림값', tool: '연장과 가방', build: '집 짓기', smith: '대장간', debt: '빚 갚기', home: '가족에게', etc: '그 밖',
};
/** 돈 n을 받거나(+) 낸다(−). 갈래 why는 WHY의 열쇠 */
export function coin(s, n, why) {
  if (!Number.isFinite(n)) throw new Error('돈이 숫자가 아니다'); if (!WHY[why]) throw new Error(`모르는 갈래 ${why}`);
  s.money += n; if (!n) return n;
  const B = s.book ||= []; let e = B[B.length - 1]; if (!e || e.d !== s.day) { B.push(e = { d: s.day, in: {}, out: {} }); while (B.length > KEEP) B.shift(); }
  const k = n > 0 ? 'in' : 'out'; e[k][why] = (e[k][why] || 0) + Math.abs(n); return n;
}
/** 적었던 지출을 무른다 (시작한 일을 버려 삯을 돌려받을 때: 번 돈이 아니다) */
export function uncoin(s, n, why) {
  s.money += n; let left = n; for (const e of (s.book || []).slice().reverse()) { const t = Math.min(left, e.out[why] || 0); if (t > 0) { e.out[why] -= t; if (!e.out[why]) delete e.out[why]; left -= t; } if (!left) break; }
}
/** 오늘까지 days일 동안: { got, spent, in, out } 갈래마다 큰 것부터 [[갈래, 실버]] */
export function sums(s, days = 7) {
  const r = { in: {}, out: {} }; for (const e of s.book || []) if (e.d > s.day - days) for (const k of ['in', 'out']) for (const [w, n] of Object.entries(e[k])) r[k][w] = (r[k][w] || 0) + n;
  const list = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]), all = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  return { got: all(r.in), spent: all(r.out), in: list(r.in), out: list(r.out) };
}
