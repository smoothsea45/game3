// 의식주 — 몸일의 가락 (순수: 시각만 받는다). 누르면 연장을 들고(밀고), 놓으면 친다(당긴다)
// 박자를 재거나 틀렸다고 하지 않는다. 연장이 풀리는 때에 바로 이어 들면 가락(run)이 붙어 조금 더 잘 먹힐 뿐, 끊겨도 벌은 없다
import { BEAT } from './data.mjs';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** 숙련 lv의 팔: 처음에는 느리고 손에 익으면 빠르다 */
export const armT = (lv, pair = BEAT.lift) => pair[0] + (pair[1] - pair[0]) * clamp((lv - 1) / 11, 0, 1);

// ---- 치는 일 (도끼·자귀·달굿대, 들어 놓는 일) ----
// down 누른 때, at 들기 시작한 때, rel 놓았나, free 연장이 풀리는 때, run 이어진 가락
export const newBeat = () => ({ down: null, at: null, rel: false, free: -99, air: false, run: 0, chain: false });
export function press(b, t) { if (b.down != null) return false; b.down = t; b.rel = false; return true; }
export function release(b) { if (b.down != null) b.rel = true; }
/** 아직 자리를 잡는 중(걸어가는 중)이면 드는 때를 미룬다 */
export function wait(b, t) { if (b.at != null) b.at = Math.max(b.at, t); else if (b.down != null) b.down = t; b.free = Math.max(b.free, t); }
export const power = (b, t, lift) => (b.at == null ? 0 : clamp((t - b.at) / lift, 0, 1));
/** 매 순간: 놓았고 웬만큼 들렸으면 내리친다 → { p 치켜든 만큼, run } */
export function swing(b, t, lift) {
  if (b.air || b.down == null) return null;
  if (b.at == null) { if (t < b.free) return null; b.at = Math.max(b.down, b.free); b.chain = b.at - b.free <= BEAT.slack; }
  const p = power(b, t, lift); if (!b.rel || p < BEAT.least) return null;
  b.run = b.chain && t - b.at <= lift + BEAT.hang ? Math.min(BEAT.max, b.run + 1) : 0; b.down = b.at = null; b.rel = false; b.air = true; return { p, run: b.run };
}
/** 날이 닿았다: rest초 뒤에 다시 들 수 있다 */
export function landed(b, t, rest = BEAT.rest) { b.air = false; b.free = t + rest; }
export const resting = (b, t) => (b.down != null || b.air ? 0 : t - b.free);
/** 곡괭이의 가락: 잘 먹히는 힘으로 쉬지 않고 이어 치면 하나씩 붙는다. 힘이 어긋나면 반만 남고, 오래 쉬면 처음부터. gap = 앞선 곡괭이질에서 지난 초, span = 한 번 치켜드는 초 */
export const chain = (run, sweet, gap, span) => (gap > span + BEAT.slack ? 0 : sweet ? Math.min(BEAT.max, run + 1) : run >> 1);

// ---- 오가는 일 (톱·풀무) ----
// u 날이 나간 만큼(0 당긴 자리 ~ 1 다 민 자리), dir 지금 가는 쪽, want 다음 밀기를 눌러 두었나
export const newSaw = () => ({ u: 0, dir: 0, want: false, held: false, still: 0, run: 0 });
export function sawPress(w) { w.held = true; if (w.dir !== 1) w.want = true; }
export function sawRelease(w) { w.held = false; }
/** dt초 동안 오간 만큼(한 번 밀고 당기기 = 1)·민 만큼 fwd·방금 방향이 바뀌었는지: 살짝 눌러도 끝까지 한 번은 오간다. T = 한 번 미는 초, Tb = 돌아오는 초 */
export function sawStep(w, dt, T, Tb = T) {
  let left = dt, moved = 0, turn = 0, fwd = 0;
  for (let g = 0; g < 4 && left > 1e-6; g++) {
    if (!w.dir) { if (!w.want) { w.still += left; break; } w.run = w.still <= BEAT.slack ? Math.min(BEAT.max, w.run + 1) : 0; w.want = false; w.dir = 1; w.still = 0; turn = 1; }
    if (w.dir > 0) { const d = Math.min(1 - w.u, left / T); w.u += d; moved += d; fwd += d; left -= d * T; if (w.u < 1 - 1e-6) break; w.u = 1; if (w.held) { w.still += left; if (w.still > BEAT.hang) w.run = 0; break; } w.dir = -1; w.still = 0; turn = -1; }
    else { const d = Math.min(w.u, left / Tb); w.u -= d; moved += d; left -= d * Tb; if (w.u > 1e-6) break; w.u = 0; w.dir = 0; w.still = 0; }
  }
  return { q: moved / 2, turn, fwd };
}
