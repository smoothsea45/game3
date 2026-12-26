// 의식주 — 집 짓기 규칙 (순수: 집터 자리·단계별 일 자리·재료 고르기. 기력·돈은 sim.mjs)
import { HOUSE } from './data.mjs';

// 기둥 자리: 정면 3줄(가운데 칸 나눔) × 앞뒤 2줄
export function postSpots() {
  const out = [];
  for (const iz of [-1, 1]) for (const ix of [-1, 0, 1]) out.push({ x: HOUSE.x + ix * HOUSE.w / 2, z: HOUSE.z + iz * HOUSE.d / 2 });
  return out;
}
// 단계마다 일하는 자리 (가서 서서 일한다)
export function spotsOf(key) {
  const { x, z, w, d } = HOUSE;
  if (key === 'level') {
    const out = [];
    for (const iz of [-1, 1]) for (const ix of [-1, 0, 1]) out.push({ x: x + ix * w * 0.33, z: z + iz * d * 0.25 });
    return out;
  }
  if (key === 'base' || key === 'frame') return postSpots();
  // 치목: 집터 앞마당에 통나무를 눕혀 놓고 깎는다
  if (key === 'hew') return [-1.8, -1.08, -0.36, 0.36, 1.08, 1.8].map((dx) => ({ x: x + dx, z: z + d / 2 + 1.5 }));
  if (key === 'roof') {
    const out = [], e = 0.75;
    for (const ix of [-1, 0, 1]) out.push({ x: x + ix * w * 0.4, z: z - d / 2 - e }, { x: x + ix * w * 0.4, z: z + d / 2 + e });
    out.push({ x: x - w / 2 - e, z }, { x: x + w / 2 + e, z });
    return out;
  }
  if (key === 'wall') {
    const e = 0.45;
    return [
      { x: x - w / 4, z: z - d / 2 - e }, { x: x + w / 4, z: z - d / 2 - e },
      { x: x - w / 4, z: z + d / 2 + e }, { x: x + w / 4, z: z + d / 2 + e },
      { x: x - w / 2 - e, z }, { x: x + w / 2 + e, z },
    ];
  }
  return [];
}
export const stageOf = (h) => (h && h.stage < HOUSE.stages.length ? HOUSE.stages[h.stage] : null);

// 통나무 고르기: 기둥감·보감은 굵고 성한 것(쪼개진 것 빼고), 서까래감은 아무거나(가는 것부터)
const fits = (kind) => (L) => (kind === 'post' ? L.dia >= HOUSE.post && !L.split : kind === 'beam' ? L.dia >= HOUSE.beam && !L.split : true);
export function pickLogs(logs, kind, n) {
  const idx = logs.map((L, i) => i).filter((i) => fits(kind)(logs[i])).sort((a, b) => logs[a].dia - logs[b].dia);
  return idx.length >= n ? idx.slice(0, n) : null;
}
// 이 단계를 시작할 재료가 있나: 모자란 것 { 이름: 모자란 양 }
export function missing(h, st) {
  const out = {};
  const logs = h.mats.logs.slice();
  for (const [k, v] of Object.entries(st.need)) {
    if (k === 'post' || k === 'beam' || k === 'pole') {
      const have = logs.filter(fits(k)).length;
      if (have < v) out[k] = v - have;
      else { const take = pickLogs(logs, k, v); take.sort((a, b) => b - a).forEach((i) => logs.splice(i, 1)); }
    } else if ((h.mats[k] || 0) < v) out[k] = Math.ceil(v - (h.mats[k] || 0));
  }
  return out;
}
// 재료를 쓴다 (missing이 비었을 때만)
export function consume(h, st) {
  for (const [k, v] of Object.entries(st.need)) {
    if (k === 'post' || k === 'beam' || k === 'pole') {
      const take = pickLogs(h.mats.logs, k, v);
      h.used = h.used || [];
      take.sort((a, b) => b - a).forEach((i) => h.used.push({ ...h.mats.logs.splice(i, 1)[0], as: k }));
    } else h.mats[k] = Math.round((h.mats[k] - v) * 10) / 10;
  }
}
export const MAT_NAME = { stone: '돌(kg)', post: '기둥감 통나무(지름 20cm 이상)', beam: '보감 통나무(지름 24cm 이상)', pole: '서까래감 통나무', thatch: '밀짚 단', clay: '진흙 짐' };
