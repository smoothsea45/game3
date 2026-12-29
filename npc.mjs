// npc.mjs — 마을 사람과 그들의 하루 (순수). 자리는 시각만으로 정해진다: 앞자리에서 뒷자리까지 길목(NET)을 따라 걷는다
import { CLOCK } from './data.mjs';

export const FOLK = {
  maro:   { name: '오스윈', role: '촌장', voice: 'old' },
  beom:   { name: '브람', role: '은퇴한 광부', voice: 'old' },
  nuri:   { name: '핀', role: '상인', voice: 'mid' },
  haemi:  { name: '헤이젤', role: '여관 주인', voice: 'woman' },
  dodam:  { name: '브리타', role: '대장장이', voice: 'woman' },
  hansol: { name: '비요른', role: '나무꾼', voice: 'mid' },
  dolmi:  { name: '돌프', role: '석공', voice: 'low' },
  bori:   { name: '피프', role: '말썽꾸러기', voice: 'kid' },
  garam:  { name: '세리안', role: '길드 서기', voice: 'mid' },
  f2:     { name: '아이다', role: '약초 마녀', voice: 'woman' },
  m1:     { name: '테오', role: '농부', voice: 'mid' },
  f1:     { name: '네리아', role: '빨래하는 이', voice: 'woman' },
  m2:     { name: '콘라드', role: '문지기', voice: 'low' },
  // ---- 누나의 집 이야기 (life.mjs) ---- 새 인물은 제 ID를 갖고 모형만 빌린다(model). 이름은 원고를 기다린다: 지금은 호칭과 하는 일로 부른다
  sister:          { name: '누나', role: '', model: 'kin_weaver' },
  husband:         { name: '매형', role: '', model: 'kin_carver' },
  husbands_mother: { name: '사돈어른', role: '', model: 'kin_elder' },
  mine_foreman:    { name: '반장', role: '광산', model: 'beom' },
  shopkeeper:      { name: '상인', role: '상점', model: 'nuri' },
  blacksmith:      { name: '대장장이', role: '대장간', model: 'dodam' },
  gatekeeper:      { name: '문지기', role: '', model: 'm2' },
  farmer:          { name: '농부', role: '', model: 'm1' },
  woodcutter:      { name: '나무꾼', role: '', model: 'hansol' },
  village_child:   { name: '아이', role: '', model: 'bori' },
  old_man:         { name: '노인', role: '', model: 'maro' },
};
/** 이 사람이 쓰는 모형 (assets/people) */
export const modelOf = (id) => (FOLK[id] && FOLK[id].model) || id;
/** 주인공의 모형: 누나의 집은 제 모형, 옛 이야기는 옛 모형 */
export const heroModel = (s) => (s && s.life ? 'kin_young' : 'hero');
/** 지금 하는 이야기의 상태: 누나의 집(life) 또는 옛 이야기(story) */
const tale = (s) => s.life || s.story;

// ---- 길목 ---- (돌길·흙길 위의 점과 이어진 곳)
export const NET = {
  mine: [12, 4.7], nw: [9.7, 6.7], ne: [14.4, 6.7], w1: [9.9, 9.6], e1: [14.1, 9.8], pz: [12, 11.5], rw: [7.4, 11.0], hm: [5.05, 10.5],
  mw: [4.9, 13.4], ms: [5.6, 14.9], fr: [9.6, 12.3], so: [12.4, 15.6], gs: [12.5, 19.4], fo: [12.0, 23.0], kl: [9.8, 22.9],
  e2: [17.0, 11.3], sm: [18.5, 10.7], e3: [21.6, 11.6], ge: [23.6, 11.5], q1: [30, 11], q2: [38.6, 11], ql: [39.6, 6.6], qm: [39.6, 15.4],
  h1a: [7.6, 6.2], h1: [4.6, 5.0], h2a: [16.4, 5.9], h2: [19.0, 5.1], bd: [14.6, 15.7], pl: [16.9, 16.9], fd: [27.9, 8.2], wl: [14.6, 12.2],
};
export const LINK = 'mine-nw mine-ne nw-w1 ne-e1 w1-pz e1-pz w1-rw rw-hm hm-mw mw-ms rw-fr fr-pz fr-so pz-so so-gs gs-fo fo-kl e1-e2 pz-wl wl-e2 e2-sm e2-e3 sm-e3 e3-ge ge-q1 q1-q2 q2-ql q2-qm nw-h1a h1a-h1 ne-h2a h2a-h2 so-bd bd-pl q1-fd wl-bd'.split(' ').map((x) => x.split('-'));
const NB = {}; for (const k of Object.keys(NET)) NB[k] = []; for (const [a, b] of LINK) { NB[a].push(b); NB[b].push(a); }
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const near = (p) => Object.keys(NET).reduce((m, k) => (len(NET[k], p) < len(NET[m], p) ? k : m), 'pz');
const memo = new Map();
/** 두 자리를 잇는 길: 점들 [[x, z], …] */
export function route(a, b) {
  const key = `${a}|${b}`; if (memo.has(key)) return memo.get(key);
  let out; if (len(a, b) < 2.2) out = [a, b]; else {
    const A = near(a), B = near(b), D = { [A]: 0 }, P = {}, Q = [A];
    while (Q.length) { Q.sort((x, y) => D[x] - D[y]); const k = Q.shift(); if (k === B) break; for (const n of NB[k]) { const d = D[k] + len(NET[k], NET[n]); if (D[n] === undefined || d < D[n]) { D[n] = d; P[n] = k; if (!Q.includes(n)) Q.push(n); } } }
    const mid = []; for (let k = B; k; k = P[k]) mid.unshift(NET[k]); out = [a, ...mid, b];
    // 첫·끝 길목이 되돌아가는 자리면 건너뛴다
    if (out.length > 3 && len(out[0], out[2]) < len(out[1], out[2])) out.splice(1, 1); if (out.length > 3 && len(out[out.length - 1], out[out.length - 3]) < len(out[out.length - 2], out[out.length - 3])) out.splice(out.length - 2, 1);
  }
  memo.set(key, out); return out;
}

// ---- 하는 일 자리 ---- [x, z, 보는 각(0 = 남쪽 +z), 몸짓]
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, S0 = 0;
// 누나의 집 안: 마을 지도에서 멀리 떨어진 한 칸(room.js가 짓는다). at = 걸상 가운데(t 식탁·w2 작업대)나 서는 자리(w0·w1) [x, z, 보는 각] (방 가운데에서 칸)
export const ROOM = { x: -34, z: 8, w: 3.1, d: 2.4, at: { t0: [-1.20, 0.10, E], t1: [-0.55, -0.34, S0], t2: [0.10, 0.10, W], t3: [-0.55, 0.54, N], w0: [0.30, 0.86, 2.50], w1: [0.86, -0.52, 0.10], w2: [1.34, 0.14, W] } };
export const inRoom = (x, z) => Math.abs(x - ROOM.x) < ROOM.w / 2 + 0.3 && Math.abs(z - ROOM.z) < ROOM.d / 2 + 0.3;
const inside = (k, act) => { const [x, z, f] = ROOM.at[k], go = act === 'stand' ? 0 : 0.21; return [ROOM.x + x + Math.sin(f) * go, ROOM.z + z + Math.cos(f) * go, f, act]; };      // 앉는 사람은 걸상 가운데에서 0.21칸 앞에 선다 (people.js의 sitOn과 짝)
export const SPOT = {
  h1: [4.6, 4.7, N, 'in'], h2: [19.0, 4.8, N, 'in'], out: [12.5, 27.5, S0, 'in'], hmIn: [4.4, 9.4, N, 'in'], hOut: [12.0, -0.6, N, 'in'],
  gate: [11.25, 13.2, 0.3, 'lean'], fireW: [7.36, 13.75, 1.79, 'sit'], fireE: [9.50, 14.25, -2.33, 'sit'], fireN: [8.84, 12.35, -0.29, 'sit'], fireS: [8.0, 14.55, 2.75, 'stand'],
  pot: [7.95, 12.85, 0.7, 'stir'], board: [14.35, 15.35, N, 'read'], well: [15.05, 13.45, 2.6, 'water'], plaza: [12.9, 12.2, -2.4, 'arms'], plaza2: [12.22, 11.55, 0.8, 'arms'],
  shop: [12.0, 8.62, S0, 'trade'], smith: [19.12, 7.97, S0, 'hammer'], smithIdle: [18.0, 9.62, S0, 'arms'],
  mineSeat: [14.05, 5.0, -1.15, 'sitlow'], chop: [15.86, 17.58, -0.6, 'split'], wood: [10.11, 24.87, 0.6, 'axe'], kiln: [9.55, 22.35, -1.9, 'arms'],
  stoneQ: [38.9, 9.1, 0.9, 'chisel'], stoneM: [4.95, 16.25, 0.25, 'chisel'], hoe: [27.2, 5.15, 0.5, 'hoe'], hoe2: [29.0, 4.7, -1.2, 'hoe'], wash: [7.9, 3.0, 2.4, 'hang'], herb: [22.05, 17.5, 0.85, 'kneel'], herb2: [8.7, 16.7, -2.5, 'kneel'], guard: [13.85, 18.2, -2.3, 'guard'], guardE: [22.7, 12.85, -2.1, 'guard'], ledger: [13.35, 13.0, -0.9, 'ledger'],
  // 누나의 집 안: t0~t3 식탁(나·누나·매형·시어머니), w0~w2 작업대(나·누나·매형)
  t0: inside('t0', 'dine'), t1: inside('t1', 'dine'), t2: inside('t2', 'dine'), t3: inside('t3', 'dine'), w0: inside('w0', 'stand'), w1: inside('w1', 'stand'), w2: inside('w2', 'carve'),
  // 누나의 집 마당: 문 앞·베틀·작업대·솥·빗자루질
  doorS: [5.95, 10.0, 0.35, 'stand'], loomS: [2.02, 11.84, S0, 'weave'], benchS: [2.05, 14.32, S0, 'carve'], potH: [2.1, 8.74, S0, 'stir'], yardH: [4.35, 11.1, 0.9, 'sweep'], hangS: [1.72, 13.3, W, 'hang'],
  mineL: [10.4, 5.6, 2.7, 'stand'], mineR: [13.5, 5.8, -2.6, 'stand'], lamp: [12.9, 4.35, -2.2, 'stand'],
  end1: [10.1, 6.1, 2.6, 'stand'], end2: [10.9, 6.6, 2.85, 'stand'], end3: [11.7, 6.95, 3.05, 'stand'], end4: [12.75, 6.9, -3.0, 'stand'], end5: [13.6, 6.5, -2.75, 'stand'], end6: [9.75, 5.2, 2.0, 'stand'], end7: [14.4, 5.9, -2.4, 'stand'], end8: [10.45, 5.3, 2.35, 'stand'], end9: [13.7, 5.35, -2.3, 'stand'], end10: [11.3, 6.0, 2.95, 'stand'],
};
// 하루: [시작 시각, 자리]. 첫 줄 앞(새벽)은 마지막 자리에 있다
export const DAY = {
  maro:   [[7.0, 'fireW'], [9.2, 'board'], [11.4, 'plaza'], [12.6, 'fireW'], [14.2, 'well'], [15.0, 'plaza'], [17.6, 'fireW'], [21.6, 'h2']],
  beom:   [[6.6, 'mineSeat'], [12.2, 'fireN'], [13.4, 'mineSeat'], [18.8, 'fireN'], [22.2, 'h2']],
  nuri:   [[5.8, 'shop'], [22.0, 'h1']],
  haemi:  [[5.7, 'pot'], [21.9, 'h1']],
  dodam:  [[6.3, 'smith'], [12.2, 'smithIdle'], [13.2, 'smith'], [19.4, 'fireS'], [22.4, 'h2']],
  hansol: [[6.8, 'wood'], [12.0, 'fireE'], [13.3, 'chop'], [17.4, 'kiln'], [19.0, 'fireE'], [22.0, 'out']],
  dolmi:  [[6.9, 'stoneQ'], [12.6, 'stoneM'], [19.2, 'plaza2'], [21.4, 'h1']],
  f2:     [[7.6, 'herb'], [10.6, 'well'], [11.6, 'herb2'], [16.0, 'fireE'], [18.6, 'h1']],
  m1:     [[6.4, 'hoe'], [12.3, 'board'], [13.4, 'hoe2'], [18.2, 'plaza'], [20.6, 'out']],
  f1:     [[7.2, 'well'], [8.6, 'wash'], [11.7, 'well'], [12.4, 'fireS'], [13.6, 'wash'], [17.0, 'well'], [18.4, 'h1']],
  m2:     [[6.0, 'guard'], [14.0, 'guardE'], [20.0, 'guard'], [23.5, 'out']],
  garam:  [[9.0, 'ledger'], [17.5, 'out']],
  sister:          [[6.5, 'loomS'], [12.1, 'hangS'], [13.0, 'loomS'], [17.8, 'hmIn']],
  husband:         [[7.0, 'benchS'], [17.6, 'hmIn']],
  husbands_mother: [[6.3, 'potH'], [8.8, 'yardH'], [11.0, 'potH'], [13.2, 'yardH'], [15.8, 'potH'], [18.0, 'hmIn']],
  mine_foreman:    [[6.0, 'mineR'], [20.6, 'h2']],
  shopkeeper:      [[5.8, 'shop'], [22.0, 'h1']],
  old_man:         [[7.6, 'fireW'], [9.2, 'plaza'], [12.6, 'fireW'], [15.0, 'plaza'], [17.6, 'fireW'], [20.6, 'h2']],
};
Object.assign(DAY, { blacksmith: DAY.dodam, gatekeeper: DAY.m2, farmer: DAY.m1, woodcutter: DAY.hansol });
// 피프: 마당 이곳저곳을 뛰어다닌다
{
  const B = [[10.7, 12.4, 2.2], [13.7, 11.0, -1.0], [9.4, 10.6, 1.2], [6.5, 11.9, 0.4], [11.4, 16.2, 3.0], [13.4, 13.8, -2.0], [14.9, 11.9, 2.4], [10.2, 7.3, 0.6], [12.6, 12.9, -2.6]];
  B.forEach(([x, z, f], i) => { SPOT['b' + i] = [x, z, f, 'play']; }); SPOT.bEat = [9.11, 14.66, -2.33, 'sit'];
  const D = DAY.bori = []; for (let h = 7.8, i = 0; h < 19.3; h += 0.26, i++) { if (h > 12.1 && h < 13.0) { if (D[D.length - 1][1] !== 'bEat') D.push([h, 'bEat']); continue; } D.push([Math.round(h * 100) / 100, 'b' + (i * 4) % B.length]); } D.push([19.4, 'h1']); DAY.village_child = D;
}
export const WALK = 1.05, JOG = 2.6;   // 걷기·뛰기 빠르기(칸/초)

function along(P, d) {
  for (let i = 0; i + 1 < P.length; i++) { const L = len(P[i], P[i + 1]); if (d <= L || i + 2 === P.length) { const t = L > 0 ? Math.min(1, d / L) : 1; return { x: P[i][0] + (P[i + 1][0] - P[i][0]) * t, z: P[i][1] + (P[i + 1][1] - P[i][1]) * t, face: Math.atan2(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) }; } d -= L; }
  return { x: P[0][0], z: P[0][1], face: 0 };
}
export const pathLen = (P) => { let L = 0; for (let i = 0; i + 1 < P.length; i++) L += len(P[i], P[i + 1]); return L; };

/** 마을에 있는 사람들 (이야기가 나아갈수록 떠났던 이웃이 돌아온다) */
export function present(s) {
  if (s.life) return LIFE;
  const ch = s.story ? s.story.ch : 1, L = ['maro', 'beom', 'nuri', 'haemi', 'dodam', 'hansol', 'dolmi', 'bori', 'f2'];
  if (ch >= 2) L.push('f1'); if (ch >= 3) L.push('m1'); if (ch >= 4) L.push('m2');
  if (s.story && (s.story.garam || (ch >= 3 && s.day % 5 === 0))) L.push('garam');
  return L;
}
const LIFE = ['sister', 'husband', 'husbands_mother', 'mine_foreman', 'shopkeeper', 'blacksmith', 'gatekeeper', 'farmer', 'woodcutter', 'village_child', 'old_man'];
/** 이야기 때문에 다른 자리에 있어야 하는 사람 → 자리 이름 */
export function placeOf(s, id) { const q = tale(s), p = q && q.place; return p && p[id]; }
export const placed = (s, id) => !!placeOf(s, id);

const turnOf = (D, h) => { let i = D.length - 1; if (h >= D[0][0]) for (let k = 0; k < D.length; k++) if (h >= D[k][0]) i = k; return i; };      // 이 시각이 하루의 몇째 줄인가
/** 지금 어디서 무엇을 하나: { x, z, face, act, v(걷는 빠르기), in(집 안) } */
export function whereIs(s, id) {
  const fix = placeOf(s, id), h = s.clock;
  if (fix && SPOT[fix]) { const q = SPOT[fix]; return { x: q[0], z: q[1], face: q[2], act: q[3], v: 0, in: q[3] === 'in' }; }
  const D = DAY[id]; if (!D) return null; const i = turnOf(D, h);
  const cur = SPOT[D[i][1]], prev = SPOT[D[(i + D.length - 1) % D.length][1]], t = h < D[0][0] ? 1e9 : (h - D[i][0]) * CLOCK.hour, P = route([prev[0], prev[1]], [cur[0], cur[1]]), L = pathLen(P), kid = modelOf(id) === 'bori', v = kid ? JOG : WALK, d = t * v;
  if (d < L) { const q = along(P, d); return { ...q, act: kid ? 'run' : 'walk', v, in: false }; }
  return { x: cur[0], z: cur[1], face: cur[2], act: cur[3], v: 0, in: cur[3] === 'in' };
}
/** 집 안에 있거나 마을을 떠나 만날 수 없을 때, 다음에 만날 자리와 시각: { x, z, h, away 마을 밖 } (나와 있으면 null) */
export function nextOut(s, id) {
  const q = whereIs(s, id), D = DAY[id]; if (!q || !q.in || !D || placeOf(s, id)) return null; const i = turnOf(D, s.clock);
  for (let k = 1; k < D.length; k++) { const [h, key] = D[(i + k) % D.length], p = SPOT[key]; if (p[3] !== 'in') return { x: p[0], z: p[1], h, away: D[i][1] === 'out' }; } return null;
}
const OVER = ['trade', 'hammer'];   // 판매대·모루 너머에서도 말을 건다
/** 이야기할 만큼 가까운 사람 (가장 가까운 한 사람) */
export function nearFolk(s, reach = 1.25) {
  if (s.where !== 'village') return null; let best = null, bd = reach; const p = s.player, fx = Math.sin(p.face), fz = Math.cos(p.face);
  for (const id of present(s)) { const q = whereIs(s, id); if (!q || q.in) continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), R = OVER.includes(q.act) ? reach + 0.55 : reach; if (d > R) continue; const c = d > 0.3 ? (dx * fx + dz * fz) / d : 1, w = d - c * 0.25 - (OVER.includes(q.act) ? 0.4 : 0); if (w < bd) { bd = w; best = { id, ...q, d }; } }
  return best;
}
/** 사람과 겹치면 밀어낸다 */
export function pushOut(s, list, r = 0.36) {
  const p = s.player; let hit = false;
  for (const q of list) { if (!q || q.in) continue; const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); hit = true; } }
  return hit;
}
