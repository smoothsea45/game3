// 의식주 — 숲·벌목 규칙 (순수: 상태 한 그루씩 다룬다. 기력·숙련·돈은 sim.mjs가 맡는다)
// 좌표: 마을 칸 좌표(x 동쪽, z 남쪽). 줄기 둘레 칸 i의 방향 = (cos, sin)(i·2π/N) — 나무에서 그 칸 쪽으로
import { TREES, FOREST, KILN, WOOD } from './data.mjs';
import { rng, hash } from './world.mjs';
import { NET, LINK, SPOT, near } from './npc.mjs';

const N = FOREST.sectors;
const r3 = (x) => Math.round(x * 1000) / 1000;
export const sectorDir = (i) => [Math.cos((i / N) * Math.PI * 2), Math.sin((i / N) * Math.PI * 2)];
export const angDiff = (i, j) => { const d = Math.abs(i - j) % N; return Math.min(d, N - d); };

// 숲 자리: 마을 남문(목책 z 19, x 11~13) 밖. 길(가운데 x 12)을 비워 둔다
export const FOREST_AREA = { x0: 1.6, x1: 21.4, z0: 20.8, z1: 34.3 };
export function makeTree(id, x, z, seed) {
  const r = rng(seed);
  const sp = r() < 0.3 ? 'oak' : 'pine';
  const dia = r3(sp === 'oak' ? 0.22 + r() * 0.2 : 0.17 + r() * 0.23);
  const la = r() * Math.PI * 2, lm = r() * 0.06;
  return {
    id, sp, x: r3(x), z: r3(z), dia,
    h: Math.round((6.5 + dia * 14 + r() * 1.5) * 100) / 100,
    lean: [r3(Math.cos(la) * lm), r3(Math.sin(la) * lm)],
    cuts: new Array(N).fill(0), notch: -1, st: 'up',
  };
}
// 숯가마 둘레는 비운다 (가마·썰매 댈 자리)
export const nearKiln = (x, z) => Math.hypot(x - KILN.x, z - KILN.z) < 3.2;
// 장작터(톱질대·모탕·더미) 둘레도 비운다
export const nearYard = (x, z) => { const A = WOOD.area; return x > A.x0 && x < A.x1 && z > A.z0 && z < A.z1; };
// 마을 사람이 숲에서 걷고 서는 자리(npc.mjs)와 비요른이 다듬는 누운 통나무 둘레도 비운다
const along = (x, z, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
const TRAIL = [...LINK.map(([a, b]) => [NET[a], NET[b]]), ...Object.values(SPOT).map((p) => [NET[near(p)], p])].filter(([a, b]) => Math.max(a[1], b[1]) > 20);
export const nearWork = (x, z) => Math.hypot(x - 10.4, z - 25.3) < 1.6 || TRAIL.some(([a, b]) => along(x, z, a[0], a[1], b[0], b[1]) < 0.7);
export function genForest(seed, count = 30) {
  const r = rng(hash(seed, 0xf0e57));
  const A = FOREST_AREA, out = [];
  for (let tries = 0; out.length < count && tries < 3000; tries++) {
    const x = A.x0 + r() * (A.x1 - A.x0), z = A.z0 + r() * (A.z1 - A.z0);
    if (Math.abs(x - 12) < 1.5 && z < 27) continue;   // 남문에서 들어오는 길
    if (nearKiln(x, z) || nearYard(x, z) || nearWork(x, z)) continue;     // 숯가마·장작터 자리, 나무꾼 자리
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 2.3)) continue;
    const t = makeTree(out.length + 1, x, z, hash(seed, 0x7ee, out.length)); if (!t.cuts.some((c, i) => layCost(t, i) < LAY_BAD)) continue;      // 어느 쪽으로도 넘길 데가 없는 자리
    out.push(t);
  }
  return out;
}

// 선 자리에서 도끼가 들어가는 줄기 둘레 칸
export function sectorOf(t, px, pz) {
  const a = Math.atan2(pz - t.z, px - t.x);
  return ((Math.round((a / (Math.PI * 2)) * N) % N) + N) % N;
}
// 도끼 세 번이 한 벌: 0 위(비스듬히) · 1 아래(눕혀) · 2 가운데(도끼밥이 떨어진다). 선 쪽을 옮기면 처음부터
export const beatOf = (t, i) => (t.bs != null && angDiff(t.bs, i) <= 1 ? t.bt || 0 : 0);
// 도끼 한 번: 선 쪽 칸이 depth만큼, 옆 칸은 반만 파인다. 처음 판 칸이 홈(수구)이 된다. 몇 번째 박자였는지 돌려준다
export function cutSwing(t, i, depth) {
  if (t.notch < 0) t.notch = i;
  const b = beatOf(t, i); t.bs = i; t.bt = (b + 1) % 3; depth *= FOREST.beat[b];
  t.cuts[i] = r3(Math.min(t.dia, t.cuts[i] + depth));
  for (const j of [(i + 1) % N, (i + N - 1) % N]) t.cuts[j] = r3(Math.min(t.dia, t.cuts[j] + depth * 0.5));
  return b;
}

// 남은 단면: 원판을 점으로 나눠 어느 칸 자국(현의 활꼴)에도 안 든 점의 비율과 그 무게중심
const DISC = (() => {
  const out = [];
  for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) if (i * i + j * j <= 100) out.push([i / 10, j / 10]);
  return out;
})();
export function remain(t) {
  const R = t.dia / 2;
  let n = 0, cx = 0, cz = 0;
  for (const [px, pz] of DISC) {
    let cut = false;
    for (let i = 0; i < N && !cut; i++) {
      if (t.cuts[i] <= 0) continue;
      const [ux, uz] = sectorDir(i);
      if ((px * ux + pz * uz) * R > R - t.cuts[i]) cut = true;
    }
    if (!cut) { n++; cx += px; cz += pz; }
  }
  return { frac: n / DISC.length, cx: n ? cx / n : 0, cz: n ? cz / n : 0 };
}
// 홈 깊이: 처음 판 칸과 그 옆
export const notchDepth = (t) => (t.notch < 0 ? 0 : Math.max(t.cuts[t.notch], t.cuts[(t.notch + 1) % N], t.cuts[(t.notch + N - 1) % N]));
// 뒤쪽(홈 반대편 120° 넘게) 베기가 들어갔나
export const backCut = (t) => t.notch >= 0 && t.cuts.some((c, j) => angDiff(j, t.notch) >= 4 && c > t.dia * 0.15);

// 넘어가는지 본다. 넘어가면 방향(라디안, x→z)과 곱게 넘어갔는지(clean)를 돌려준다
export function fallCheck(t) {
  const rm = remain(t);
  if (rm.frac >= FOREST.hinge) return null;
  const h = hash(t.id, Math.round(t.cuts.reduce((a, b) => a + b, 0) * 1000));
  const jit = ((h % 1000) / 1000 - 0.5);
  if (notchDepth(t) >= FOREST.notchMin * t.dia && backCut(t)) {
    // 홈 쪽으로: 기운 쪽으로 조금 비껴 간다
    const [ux, uz] = sectorDir(t.notch);
    const side = ux * t.lean[1] - uz * t.lean[0];
    return { dir: Math.atan2(uz, ux) + Math.max(-0.15, Math.min(0.15, side * 2)) + jit * 0.08, clean: true };
  }
  // 홈이 없거나 얕다: 덜 붙은 쪽(남은 나무 반대편)으로 기운 만큼 비껴 갑자기 넘어가고 밑동이 쪼개진다
  const dx = -rm.cx + t.lean[0] * 4, dz = -rm.cz + t.lean[1] * 4;
  return { dir: Math.atan2(dz, dx) + jit * 0.9, clean: false };
}

// 넘어가는 나무에 맞는 자리인가 (줄기 + 가지가 퍼진 너비)
export function inFallPath(t, px, pz) {
  const ux = Math.cos(t.dir), uz = Math.sin(t.dir);
  const vx = px - t.x, vz = pz - t.z;
  const along = vx * ux + vz * uz, lat = Math.abs(vx * uz - vz * ux);
  if (along < -0.2 || along > t.h + 0.5) return false;
  return lat < 0.45 + (along / t.h) * (1.1 + t.dia * 4);
}
// 넘어가는 각도(0 = 섬, π/2 = 누움): 처음엔 느리고 점점 빨라진다
export const fallAngle = (ft) => (Math.PI / 2) * Math.min(1, Math.pow(Math.max(0, ft) / FOREST.fallT, 2.2));

// 누운 나무에서 나오는 토막: 밑동부터 logLen씩, 위로 갈수록 가늘다
export function logsOf(t) {
  const L = FOREST.logLen, top = t.h * FOREST.bole, out = [];
  for (let k = 0; (k + 1) * L <= top; k++) {
    const d = diaAt(t, (k + 0.5) * L);
    if (d < 0.09) break;
    out.push({ sp: t.sp, len: L, dia: d, kg: Math.round(Math.PI * (d / 2) ** 2 * L * TREES[t.sp].dens), split: k === 0 && !t.clean, ...(k ? {} : { butt: 1 }) });      // butt: 굵은 끝이 도끼로 벤 자리
  }
  return out;
}
// 가지: 밑동 쪽부터 끝으로 차례로 친다 (현실의 가지치기 차례). k번째 가지가 줄기에 붙은 높이는 그림(home-scene의 crown)과 같은 식·같은 씨앗
export const LIMBS = { pine: 6, oak: 8 };
export const limbsLeft = (t) => Math.max(0, LIMBS[t.sp] - (t.limb || 0));
const limbUp = (t, k) => { const y0 = t.h * (t.sp === 'pine' ? 0.6 : 0.38), n = LIMBS[t.sp]; return t.sp === 'pine' ? y0 + (t.h - y0) * (k / n) * 0.9 : y0 + (t.h * 1.02 - y0) * Math.min(1, k / (n - 2)) * 0.55; };
export const limbAt = (t, k) => { if (t.sp !== 'pine') return limbUp(t, k); const r = rng(hash(t.id, 77)); for (let i = 0; i < k * 4; i++) r(); return limbUp(t, k) + r() * 0.3 - 0.6; };
export const CUT_H = 0.42;      // 도끼로 벤 높이 (그루터기 높이)
// 사람이 걸어 다닐 수 있는 숲. 넘어간 나무가 이 밖으로 나가면 가지도 못 치고 켜지도 못한다
const OPEN = { x0: 1.25, x1: 22.75, z0: 20.25, z1: 34.75 };
/** i쪽으로 넘기기 꺼려지는 정도 (나무꾼은 트인 쪽으로 넘긴다): 그 길에 선 나무 수. LAY_BAD 이상이면 숲 밖으로 나가 손이 안 닿거나 가마·장작터를 덮친다 */
export const LAY_BAD = 50, outside = (x, z) => Math.hypot(Math.max(0, OPEN.x0 - x, x - OPEN.x1), Math.max(0, OPEN.z0 - z, z - OPEN.z1));
export function layCost(t, i, trees = []) {
  const [ux, uz] = sectorDir(i), L = limbUp(t, LIMBS[t.sp] - 1) + slip(t), out = outside(t.x + ux * L, t.z + uz * L), A = WOOD.area; if (out > 0.9) return LAY_BAD * (1 + out);
  for (let a = 0.6; a < L + 0.8; a += 0.4) { const x = t.x + ux * a, z = t.z + uz * a, m = a > L * 0.5 ? 0.8 : 0.35; if ((x > A.x0 - m && x < A.x1 + m && z > A.z0 - m && z < A.z1 + m) || Math.hypot(x - KILN.x, z - KILN.z) < 1.3 + m) return LAY_BAD; }
  let n = 0; for (const q of trees) { if (q.id === t.id || q.st !== 'up') continue; const vx = q.x - t.x, vz = q.z - t.z, a = vx * ux + vz * uz; if (a > 0.3 && a < L + 0.6 && Math.abs(vx * uz - vz * ux) < (q.dia + t.dia) / 2 + (a > L * 0.5 ? 0.45 : 0.2)) n++; } return n;
}
// 누운 줄기에서 k번째 가지가 있는 데: 벤 자리부터 잰 길이 + 미끄러진 만큼
export const limbPoint = (t, k) => { const a = limbAt(t, k) - CUT_H + slip(t); return { x: t.x + Math.cos(t.dir) * a, z: t.z + Math.sin(t.dir) * a }; };
export const diaAt = (t, y) => r3(t.dia * Math.pow(Math.max(0, 1 - y / t.h), 0.8));
// 넘어진 줄기는 밑동이 그루터기에서 미끄러져 그만큼 앞에 눕는다
export const slip = (t) => r3(t.dia * 0.62 + 0.03);
// 톱질 자리 k: 밑동에서 (k+1)·logLen 떨어진 곳. 끝나면 토막 k가 떨어져 나온다
export const cutPoint = (t, k) => { const a = (k + 1) * FOREST.logLen + slip(t); return { x: t.x + Math.cos(t.dir) * a, z: t.z + Math.sin(t.dir) * a }; };
export const logPoint = (t, k) => { const a = (k + 0.5) * FOREST.logLen + slip(t); return { x: t.x + Math.cos(t.dir) * a, z: t.z + Math.sin(t.dir) * a }; };
export const strokesFor = (t, k) => Math.ceil(diaAt(t, (k + 1) * FOREST.logLen) * FOREST.sawK * TREES[t.sp].hard);
export const logValue = (L) => Math.round(L.kg * TREES[L.sp].value * (L.split ? 0.3 : 1));
