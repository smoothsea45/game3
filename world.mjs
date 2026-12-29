// 의식주 — 지도 만들기 (순수). 칸 (cx, cz)는 [cx, cx+1) × [cz, cz+1) 영역, 중심은 +0.5.
import { ITEMS, ORES, PIPE, rockOf, VEIN_CHANCE, CHEST_CHANCE, SMITHY, KILN, WOOD, KITCHEN, YARD } from './data.mjs';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(...nums) {
  let h = 2166136261;
  for (const n of nums) { h ^= n >>> 0; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  return h >>> 0;
}

export const cellAt = (map, cx, cz) =>
  cx < 0 || cz < 0 || cx >= map.w || cz >= map.h ? '#' : map.cells[cz * map.w + cx];

export const isWall = (map, cx, cz) => cellAt(map, cx, cz) === '#';

// 광맥 덩이가 기댄 벽 방향 [dx, dz] (뒤쪽 = 화면 안쪽 벽을 먼저). 벽이 없으면 null
export function wallDir(map, n) {
  const cx = Math.floor(n.x), cz = Math.floor(n.z);
  for (const d of [[0, -1], [1, 0], [-1, 0], [0, 1]]) if (isWall(map, cx + d[0], cz + d[1])) return d;
  return null;
}

/** 가장 트인 쪽 [dx, dz] (사다리에서 내려섰을 때 볼 곳) */
export function openDir(map, x, z) {
  let best = [0, 1], far = -1;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, d = [Math.sin(a), Math.cos(a)];
    let t = 0;
    while (t < 9 && !isWall(map, Math.floor(x + d[0] * (t + 0.4)), Math.floor(z + d[1] * (t + 0.4)))) t += 0.25;
    if (t > far + 0.01) { far = t; best = d; }
  }
  return best;
}

// ---- 마을 ----
// 목책 안(가로 VW칸 × 세로 VH칸)이 마을, 동쪽 문(z 10~12) 밖이 채석장(동쪽 끝 x ≥ 43은 바위 벼랑), 남문(x 11~13) 밖이 숲
export const VW = 24;
export const VH = 20;   // 마을 목책 안 세로. 그 남쪽(z 20~35)은 숲
export const VILLAGE = (() => {
  const w = 46, h = 36;
  let cells = '';
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const edge = x === 0 || z === 0 || x === w - 1 || z === h - 1;
    const fence = x === VW - 1 && z < VH && !(z >= 10 && z <= 12);
    // 남쪽 목책(z 19)에 남문(x 11~13), 그 밖은 숲. 채석장 남쪽 들판은 숲까지 트여 있다
    const south = z === VH - 1 && x < VW && !(x >= 11 && x <= 13);
    cells += edge || fence || south || x >= 43 ? '#' : '.';
  }
  return {
    map: { w, h, cells, kind: 'village' },
    stations: [
      { type: 'mine',  x: 12, z: 2.2, r: 1.2, name: '광산 입구' },
      { type: 'home',  x: 5.5, z: 8,  r: 1.3, hw: 1.55, hd: 1.2, name: '아버지의 옛집' },
      { type: 'shop',  x: 12, z: 8.5, r: 1.1, hw: 1.2, hd: 0.8, name: '광물 상점' },
      { type: 'smith', x: 18.5, z: 8, r: 1.3, hw: 1.45, hd: 1.05, name: '대장간' },
      { type: 'board', x: 14.6, z: 14.6, r: 0.5, name: '의뢰 게시판' },
      { type: 'mason', x: 4.5, z: 16, r: 1.2, name: '석재·목재 마당' },
      { type: 'plot',  x: 19.6, z: 17.3, r: 0, name: '집터' },
      { type: 'furnace', ...SMITHY.furnace, r: 0.34, name: '제련로' },
      { type: 'hearth',  ...SMITHY.hearth,  r: 0.38, name: '화덕' },
      { type: 'anvil',   ...SMITHY.anvil,   r: 0.2, name: '모루' },
      { type: 'lap',     ...SMITHY.lap,     r: 0.3, open: 1, name: '보석 작업대' },
      { type: 'kiln',    x: KILN.x, z: KILN.z, r: 0.9,  name: '숯가마' },
      { type: 'buck',    x: WOOD.buck.x, z: WOOD.buck.z, r: 0.5, open: 1, name: '톱질대' },
      { type: 'block',   ...WOOD.block, r: 0.2, name: '모탕' },
      { type: 'cook',    x: KITCHEN.at[0].x, z: KITCHEN.at[0].z, r: 0.5, name: '마당 솥' },
      // 길쌈 마당 (open = 걸음을 막지 않는다. 막는 것은 props, need = s.cloth에 그것이 있을 때만)
      { type: 'loom',    x: YARD.loom.x, z: YARD.loom.z, r: 0.55, open: 1, need: 'have', name: '베틀' },
      { type: 'bench',   x: YARD.bench.x, z: YARD.bench.z, r: 0.42, open: 1, name: '작업대' },
      { type: 'rack',    x: YARD.rack.x, z: YARD.rack.z, r: 0.35, open: 1, name: '건조대' },
      { type: 'vat',     x: YARD.vat.x, z: YARD.vat.z, r: 0.24, need: 'vat', name: '염색통' },
      { type: 'patch',   x: 2.4, z: 6.3, r: 1.0, open: 1, name: '쐐기풀밭' },
      { type: 'bed', key: 'limestone', x: 41.8, z: 5.5, r: 0.8, name: '석회암 채석 면' },
      { type: 'bed', key: 'granite',   x: 41.8, z: 11,  r: 0.8, name: '화강암 채석 면' },
      { type: 'bed', key: 'marble',    x: 41.8, z: 16.2, r: 0.8, name: '대리석 채석 면' },
    ],
    // 꾸밈 건물·밭: 지나갈 수 없는 자리 (네모 hw×hd 또는 둥근 r). 그림은 village.js
    props: [
      { kind: 'house', x: 4.1,  z: 3.1, hw: 1.9, hd: 1.4 },
      { kind: 'house', x: 19.9, z: 3.1, hw: 1.85, hd: 1.4 },
      // 숲가의 선돌 (ry = 바라보는 쪽)
      { kind: 'menhir', x: 22.3, z: 23.2, r: 0.32, h: 1.55, seed: 1, ry: -1.35 }, { kind: 'menhir', x: 22.4, z: 28.8, r: 0.30, h: 1.25, seed: 2, ry: -1.7 }, { kind: 'menhir', x: 1.1, z: 25.2, r: 0.30, h: 1.40, seed: 3, ry: 1.4 }, { kind: 'menhir', x: 1.2, z: 31.0, r: 0.32, h: 1.65, seed: 4, ry: 1.75 },
      { kind: 'well',  x: 15.5, z: 12.7, r: 0.44 },
      { kind: 'lap',   ...SMITHY.lap, hw: 0.2, hd: 0.38 },
      { kind: 'cart',  x: 8.3,  z: 5.0, r: 0.75 },
      { kind: 'lamp',  x: 13.1, z: 4.3, r: 0.12 },
      { kind: 'field', x: 28.2, z: 4.9, hw: 3.1, hd: 2.7 },
      { kind: 'yard',  x: 28.2, z: 16.2, hw: 3.1, hd: 1.9 },
      { kind: 'hunt',  x: 10.72, z: 4.4, r: 0.4 },
      { kind: 'crane', x: 41.3, z: 13.65, r: 0.5 },
      // 채석장 남쪽 들판: 벼랑 끝의 큰 바위와 덤불 (s = 덤불 크기)
      { kind: 'crag', x: 44.9, z: 24, r: 2.5 },
      ...[[26.1, 21.4, 1.15], [27.0, 25.9, 1.3], [28.4, 21.0, 0.95], [30.7, 23.6, 1.25], [33.4, 27.4, 1.1], [25.6, 30.6, 1.2], [29.8, 31.3, 1.35], [36.9, 30.4, 1.0]].map(([x, z, s]) => ({ kind: 'bush', x, z, s, r: Math.round(s * 45) / 100 })),
      // 장작터: 톱질대, 장작더미와 부려 놓은 토막 자리
      { kind: 'buck', x: WOOD.buck.x, z: WOOD.buck.z, hw: 0.68, hd: 0.17 }, { kind: 'firepile', ...WOOD.pile }, { kind: 'logpile', ...WOOD.logs },
      // 길쌈 마당: 헛간 기둥·베틀·평상·널대 기둥
      ...YARD.shed.posts.map(([x, z]) => ({ kind: 'post', x, z, r: 0.07 })),
      { kind: 'loom',  x: YARD.loom.x, z: YARD.loom.z + 0.10, hw: 0.30, hd: 0.72, need: 'have' },
      { kind: 'bench', x: YARD.bench.x, z: YARD.bench.z, hw: 0.40, hd: 0.25 },
      { kind: 'rackpost', x: YARD.rack.x, z: YARD.rack.z - YARD.rack.len * 0.31, r: 0.05 }, { kind: 'rackpost', x: YARD.rack.x, z: YARD.rack.z + YARD.rack.len * 0.31, r: 0.05 },
    ],
    spawn: { x: 12, z: 14 },
    mineFront: { x: 12, z: 4.2 },
  };
})();

// ---- 광산 층 ----
function smooth(grid, w, h) {
  const out = grid.slice();
  for (let z = 1; z < h - 1; z++) for (let x = 1; x < w - 1; x++) {
    let n = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && grid[(z + dz) * w + x + dx]) n++;
    out[z * w + x] = n >= 5 ? 1 : n <= 3 ? 0 : grid[z * w + x];
  }
  return out;
}

function bfs(open, w, h, start) {
  const dist = new Int32Array(w * h).fill(-1);
  const q = [start];
  dist[start] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], x = c % w, z = (c / w) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      const n = nz * w + nx;
      if (dist[n] < 0 && open(n)) { dist[n] = dist[c] + 1; q.push(n); }
    }
  }
  return dist;
}

/** 그 층의 바위에서 나는 광석 [[열쇠, 비율], …] (킴벌라이트 기둥의 다이아몬드는 빼고) */
export function oreTable(floor) {
  const rock = rockOf(floor);
  return Object.entries(ORES).filter(([, o]) => o.host === rock && floor >= o.floor).map(([type, o]) => [type, o.weight]);
}
/** 그 층에서 볼 수 있는 광석 전부 (다이아몬드까지) */
export const oresAt = (floor) => [...oreTable(floor).map(([t]) => t), ...(floor >= PIPE.from ? ['diamond'] : [])];
/** (x, z)가 킴벌라이트 기둥 속인가 */
export const inPipe = (map, x, z) => !!map.pipe && Math.hypot(x - map.pipe.x, z - map.pipe.z) < map.pipe.r;

function pick(table, r) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [t, w] of table) if ((x -= w) < 0) return t;
  return table[table.length - 1][0];
}

export function genFloor(seed, floor) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const r = rng(hash(seed, floor, attempt));
    const w = 24 + Math.min(12, floor), h = 22 + Math.min(10, floor);
    let g = new Array(w * h);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      g[z * w + x] = x < 1 || z < 1 || x >= w - 1 || z >= h - 1 ? 1 : r() < 0.44 ? 1 : 0;
    }
    for (let i = 0; i < 5; i++) g = smooth(g, w, h);

    // 가장 큰 빈 영역만 남긴다
    let best = null;
    const seen = new Uint8Array(w * h);
    for (let c = 0; c < w * h; c++) {
      if (g[c] || seen[c]) continue;
      const d = bfs((n) => !g[n], w, h, c);
      const region = [];
      for (let i = 0; i < d.length; i++) if (d[i] >= 0) { region.push(i); seen[i] = 1; }
      if (!best || region.length > best.length) best = region;
    }
    if (!best || best.length < w * h * 0.33) continue;
    const inRegion = new Uint8Array(w * h);
    for (const c of best) inRegion[c] = 1;
    for (let c = 0; c < w * h; c++) g[c] = inRegion[c] ? 0 : 1;

    const openAround = (c) => {
      const x = c % w, z = (c / w) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (g[(z + dz) * w + x + dx]) return false;
      return true;
    };
    const roomy = best.filter(openAround);
    if (roomy.length < 4) continue;
    const spawnC = roomy[Math.floor(r() * roomy.length)];
    const dist = bfs((n) => !g[n], w, h, spawnC);
    let stairsC = roomy[0];
    for (const c of roomy) if (dist[c] > dist[stairsC]) stairsC = c;
    if (dist[stairsC] < 8) continue;

    // 광석 덩이: 벽 옆을 더 좋아한다. 놓을 때마다 모든 빈칸이 이어져 있는지 확인
    const blocked = new Uint8Array(w * h);
    const near = (c, o, k) => Math.abs((c % w) - (o % w)) <= k && Math.abs(((c / w) | 0) - ((o / w) | 0)) <= k;
    const cand = best.filter((c) => !near(c, spawnC, 2) && !near(c, stairsC, 1));
    const wallSide = (c) => g[c - 1] || g[c + 1] || g[c - w] || g[c + w];
    const want = Math.min(14, Math.round(best.length * 0.03) + 3 + Math.floor(floor / 4));
    const table = oreTable(floor);
    const nodes = [];
    const freeCount = best.length;
    for (let tries = 0; nodes.length < want && tries < want * 8; tries++) {
      const c = cand[Math.floor(r() * cand.length)];
      if (blocked[c] || !wallSide(c)) continue;   // 광맥은 통바위 벽에 드러난다: 벽에 붙은 칸에만
      blocked[c] = 1;
      const d = bfs((n) => !g[n] && !blocked[n], w, h, spawnC);
      let reach = 0;
      for (let i = 0; i < d.length; i++) if (d[i] >= 0) reach++;
      if (reach !== freeCount - nodes.length - 1) { blocked[c] = 0; continue; }
      const type = pick(table, r);
      nodes.push({ type, x: (c % w) + 0.5, z: ((c / w) | 0) + 0.5 });
    }

    // 깊은 층: 대리암 속에 킴벌라이트 기둥이 하나. 그 둘레 막장은 모두 다이아몬드
    const map = { w, h, cells: '', kind: 'mine' };
    if (floor >= PIPE.from && nodes.length) {
      const n = nodes.reduce((a, q) => (r() < 1 / (nodes.indexOf(q) + 1) ? q : a), nodes[0]), a = r() * 6.283;
      map.pipe = { x: Math.round((n.x + Math.cos(a) * 0.9) * 100) / 100, z: Math.round((n.z + Math.sin(a) * 0.9) * 100) / 100, r: Math.round((PIPE.r[0] + r() * (PIPE.r[1] - PIPE.r[0])) * 100) / 100 };
      for (const q of nodes) if (inPipe(map, q.x, q.z)) q.type = 'diamond';
    }

    // 큰 광맥: 그 층에서 가장 귀한 광석이 크게
    if (floor >= 3 && nodes.length && r() < VEIN_CHANCE) {
      const best = table.reduce((a, [t]) => (ITEMS[ORES[t].item].value > ITEMS[ORES[a].item].value ? t : a), table[0][0]);
      const n = nodes[Math.floor(r() * nodes.length)];
      Object.assign(n, { type: n.type === 'diamond' ? n.type : best, big: true });
    }

    // 보물상자: 입구에서 먼 곳
    const keeps = (c) => {
      blocked[c] = 1;
      const d = bfs((n) => !g[n] && !blocked[n], w, h, spawnC);
      let reach = 0;
      for (let i = 0; i < d.length; i++) if (d[i] >= 0) reach++;
      blocked[c] = 0;
      return reach === freeCount - nodes.length - 1;
    };
    let chest = null;
    if (floor >= 2 && r() < CHEST_CHANCE) {
      const far = cand.filter((c) => !blocked[c] && dist[c] > dist[stairsC] * 0.5).sort((a, b) => dist[b] - dist[a]);
      for (const c of far.slice(0, 12)) {
        if (keeps(c)) { chest = c; blocked[c] = 1; break; }
      }
    }

    let cells = '';
    for (let c = 0; c < w * h; c++) cells += g[c] ? '#' : '.';
    map.cells = cells;
    const cx = (c) => (c % w) + 0.5, cz = (c) => ((c / w) | 0) + 0.5;
    return {
      map,
      spawn: { x: cx(spawnC), z: cz(spawnC) + 0.8 },
      stations: [
        { type: 'up', x: cx(spawnC), z: cz(spawnC) - 0.2, r: 0, name: '밧줄 사다리' },
        { type: 'down', x: cx(stairsC), z: cz(stairsC), r: 0, name: '아래층 구멍' },
        ...(chest != null ? [{ type: 'chest', x: cx(chest), z: cz(chest), r: 0.4, name: '보물상자', opened: false }] : []),
      ],
      nodes,
    };
  }
  throw new Error('층을 만들지 못함');
}
