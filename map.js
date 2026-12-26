// map.js — 손으로 그린 약도 (그리기만): 마을 전체, 또는 갱에서 지나온 자리. 붓선이라 조금씩 떨린다
import { VILLAGE, VW, VH, isWall } from './world.mjs';
import { HOUSE, KILN, YARD } from './data.mjs';
import { NET, LINK, SPOT, FOLK, present, whereIs } from './npc.mjs';

const INK = '#3a2614', RED = '#9a2f1d', PALE = 'rgba(74,48,18,.55)';
const rnd = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export function drawMap(cv, s, o = {}) {
  const D = Math.min(2, devicePixelRatio || 1), r = cv.getBoundingClientRect(), W = r.width || 700, mine = s.where === 'mine';
  const m = s.map, X0 = mine ? -0.6 : -1.2, Z0 = mine ? -0.6 : -6.6, FULL = 46.4, part = !mine && W < 480 && innerHeight > innerWidth, WW = mine ? m.w + 1.2 : part ? 26.4 : FULL, HH = mine ? m.h + 1.2 : 35.6, H = W * HH / WW; cv.style.aspectRatio = `${WW} / ${HH}`;
  cv.width = Math.round(W * D); cv.height = Math.round(H * D); const g = cv.getContext('2d'); let k = W / WW, ox = part ? Math.min(X0 + FULL - WW, Math.max(X0, s.player.x - WW / 2)) : X0, oz = Z0;      // 폰을 세워 들면 주인공 둘레만 크게
  g.lineCap = g.lineJoin = 'round';
  if (mine) {      // 지나온 자리에 맞춰 종이를 꽉 채운다
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const i of o.seen || []) { const x = i % m.w, z = Math.floor(i / m.w); if (isWall(m, x, z)) continue; a = Math.min(a, x); c = Math.max(c, x + 1); b = Math.min(b, z); d = Math.max(d, z + 1); }
    if (c > a) { const w = Math.min(WW, Math.max(13, c - a + 3, (d - b + 3) * WW / HH)), h = w * HH / WW; k = W / w; ox = Math.min(X0 + WW - w, Math.max(X0, (a + c - w) / 2)); oz = Math.min(Z0 + HH - h, Math.max(Z0, (b + d - h) / 2)); }
  }
  g.setTransform(k * D, 0, 0, k * D, -ox * k * D, -oz * k * D);
  const px = 1 / k; let seed = 1;   // px = 화면 1점의 길이(칸)
  // 붓선: 잘게 나눠 조금 떨고, 굵기도 흔들린다
  const line = (P, w = 1.4, c = INK, dash = 0) => {
    g.strokeStyle = c; for (let i = 0; i + 1 < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / 0.55)); let x = ax, y = ay;
      for (let j = 1; j <= n; j++) { const t = j / n, q = j === n ? 0 : 0.055, nx = ax + (bx - ax) * t + (rnd(seed++) - 0.5) * q, ny = ay + (by - ay) * t + (rnd(seed++) - 0.5) * q; if (!dash || j % 2) { g.lineWidth = w * px * (0.75 + rnd(seed) * 0.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (nx - x) * (dash ? 0.75 : 1), y + (ny - y) * (dash ? 0.75 : 1)); g.stroke(); } x = nx; y = ny; } }
  };
  const box = (x, z, w, h, lw, c) => line([[x - w, z - h], [x + w, z - h], [x + w, z + h], [x - w, z + h], [x - w, z - h]], lw, c);
  // 글자는 모아 두었다가 겹치지 않는 자리를 찾아 적는다: 앞 것이 먼저, 사람 이름(pri 1)은 자리가 없으면 뺀다 (작은 종이에서는 잔글씨도)
  const tiny = k < 8;
  const TX = [], text = (t, x, z, size = 13, c = INK, font = 'Song, serif', pri = 0) => TX.push({ t, x, z, h: Math.max(size * (tiny ? 0.86 : 1), 10.5) * px, c, font, pri: pri || (tiny && size < 14 ? (14 - size) / 10 : 0) });
  const write = () => {
    const R = []; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 * px; g.strokeStyle = 'rgba(236,222,190,.85)';
    for (const o of TX.sort((a, b) => a.pri - b.pri)) {
      if (part && (o.x < ox + 0.4 || o.x > ox + WW - 0.4)) continue;
      g.font = `${o.h}px ${o.font}`; const w = g.measureText(o.t).width + 3 * px, h = o.h * 1.08, y = o.pri >= 1 ? h * 1.0 : 0, C = o.pri >= 1 ? [[0, -y], [0, y], [w * 0.5 + h * 0.5, 0], [-w * 0.5 - h * 0.5, 0], [w * 0.4, -y], [-w * 0.4, -y], [w * 0.4, y], [-w * 0.4, y]] : [[0, 0], [0, h * 0.5], [0, -h * 0.5], [w * 0.3, 0], [-w * 0.3, 0], [0, h], [w * 0.55, h * 0.4], [-w * 0.55, h * 0.4]];
      let at = null; for (const [dx, dz] of C) { const b = [o.x + dx - w / 2, o.z + dz - h / 2, w, h]; if (!R.some((r) => b[0] < r[0] + r[2] && r[0] < b[0] + b[2] && b[1] < r[1] + r[3] && r[1] < b[1] + b[3])) { at = b; break; } } if (!at) { if (o.pri) continue; at = [o.x - w / 2, o.z - h / 2, w, h]; }
      R.push(at); g.fillStyle = o.c; g.strokeText(o.t, at[0] + w / 2, at[1] + h / 2); g.fillText(o.t, at[0] + w / 2, at[1] + h / 2);
    }
  };
  const house = (x, z, w = 1.5) => { const h = w * 0.62; g.fillStyle = 'rgba(120,80,34,.16)'; g.beginPath(); g.moveTo(x - w, z); g.lineTo(x, z - h * 1.35); g.lineTo(x + w, z); g.fill(); line([[x - w * 1.12, z + 0.04], [x, z - h * 1.4], [x + w * 1.12, z + 0.04]], 1.8); line([[x - w * 0.84, z - 0.12], [x - w * 0.84, z + h], [x + w * 0.84, z + h], [x + w * 0.84, z - 0.12]], 1.3); line([[x - 0.2, z + h], [x - 0.2, z + h * 0.35], [x + 0.24, z + h * 0.35], [x + 0.24, z + h]], 1); };
  const tree = (x, z, q = 1) => { line([[x, z], [x, z - 0.34 * q]], 1, PALE); g.strokeStyle = PALE; g.lineWidth = 1.1 * px; g.beginPath(); g.moveTo(x - 0.34 * q, z - 0.3 * q); g.lineTo(x, z - 1.15 * q); g.lineTo(x + 0.34 * q, z - 0.3 * q); g.closePath(); g.stroke(); };
  const me = () => { const p = s.player, a = p.face; g.save(); g.translate(p.x, p.z); g.rotate(-a); g.fillStyle = RED; g.strokeStyle = '#f3e6c8'; g.lineWidth = 1.5 * px; const q = Math.max(0.55, 9 * px); g.beginPath(); g.moveTo(0, q); g.lineTo(q * 0.62, -q * 0.7); g.lineTo(0, -q * 0.32); g.lineTo(-q * 0.62, -q * 0.7); g.closePath(); g.fill(); g.stroke(); g.restore(); };
  const goal = (q) => { if (!q) return; const c = Math.max(0.42, 7 * px), e = c * 0.9; if (part && (q.x < ox + e || q.x > ox + WW - e)) q = { x: q.x < ox + e ? ox + e : ox + WW - e, z: q.z };      // 종이 밖이면 그쪽 가장자리에
    g.save(); g.translate(q.x, q.z - (q.who ? c * 2.4 : 0)); g.rotate(Math.PI / 4); g.fillStyle = '#c8871f'; g.strokeStyle = INK; g.lineWidth = 1.4 * px; g.fillRect(-c / 2, -c / 2, c, c); g.strokeRect(-c / 2, -c / 2, c, c); g.restore(); };

  if (mine) {
    const seen = o.seen || new Set(), on = (x, z) => !isWall(m, x, z) && seen.has(z * m.w + x);
    // 바닥은 한 덩어리로 엷게, 벽은 이어 붙인 붓선(모서리를 둥글려)과 바깥쪽 빗금
    g.fillStyle = 'rgba(120,82,38,.16)'; g.beginPath(); const E = new Map(), add = (ax, az, bx, bz) => { const q = ax + ',' + az; if (!E.has(q)) E.set(q, []); E.get(q).push([bx, bz]); };
    for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) { if (!on(x, z)) continue; g.rect(x, z, 1, 1); if (isWall(m, x, z - 1)) add(x, z, x + 1, z); if (isWall(m, x + 1, z)) add(x + 1, z, x + 1, z + 1); if (isWall(m, x, z + 1)) add(x + 1, z + 1, x, z + 1); if (isWall(m, x - 1, z)) add(x, z + 1, x, z); }
    g.fill(); const into = new Set(); for (const L of E.values()) for (const q of L) into.add(q.join()); const heads = [...E.keys()].sort((a, b) => into.has(a) - into.has(b));
    for (const h of heads) while ((E.get(h) || []).length) {
      let P = [h.split(',').map(Number)], q = h; for (let L; (L = E.get(q)) && L.length;) { const n = L.pop(); P.push(n); q = n.join(); }
      const shut = P.length > 3 && P[0].join() === P[P.length - 1].join(); P = P.map(([x, z], i) => (i === 0 || i === P.length - 1 ? [x, z] : [x + (rnd(x * 7 + z * 13) - 0.5) * 0.3, z + (rnd(x * 11 + z * 5) - 0.5) * 0.3]));
      for (let t = 0; t < 2; t++) { const Q = shut ? [] : [P[0]]; for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]]; Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } Q.push(shut ? Q[0] : P[P.length - 1]); P = Q; }
      line(P, 2.0); let run = 0; for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); run += L; if (run < 0.34 || L < 1e-3) continue; run = rnd(seed++) * 0.12; const t = 0.16 + rnd(seed++) * 0.26, nx = dz / L, nz = -dx / L, sk = 0.4; line([[b[0] + nx * 0.07, b[1] + nz * 0.07], [b[0] + (nx + dx / L * sk) * t, b[1] + (nz + dz / L * sk) * t]], 1, PALE); }
    }
    const near = (q) => seen.has(Math.floor(q.z) * m.w + Math.floor(q.x)); const NAME = { up: '올라가는 길', down: '내려가는 길', chest: '궤짝' };
    for (const q of s.nodes) if (near(q)) { g.fillStyle = RED; g.globalAlpha = 0.55; g.beginPath(); g.arc(q.x, q.z, Math.max(0.1, 2.6 * px), 0, 7); g.fill(); g.globalAlpha = 1; }
    for (const q of s.stations) if (NAME[q.type] && near(q) && !q.opened) { if (q.type === 'up') { line([[q.x - 0.2, q.z - 0.5], [q.x - 0.2, q.z + 0.5]], 1.5); line([[q.x + 0.2, q.z - 0.5], [q.x + 0.2, q.z + 0.5]], 1.5); for (const t of [-0.3, 0, 0.3]) line([[q.x - 0.2, q.z + t], [q.x + 0.2, q.z + t]], 1.2); } else { g.strokeStyle = INK; g.lineWidth = 1.6 * px; g.beginPath(); g.arc(q.x, q.z, 0.4, 0, 7); g.stroke(); } const low = isWall(m, Math.floor(q.x), Math.floor(q.z + 1)) || isWall(m, Math.floor(q.x), Math.floor(q.z + 2)); text(NAME[q.type], q.x, q.z + (low ? -1 : 1) * (0.75 + 12 * px), 12); }
    write(); goal(o.mark && near(o.mark) ? o.mark : null); me(); return (s.player.z - oz) * k;
  }
  // 산·벼랑
  for (let i = 0; i < 17; i++) { const x = -1 + i * 2.9 + rnd(i) * 1.2; if (Math.abs(x - 12) < 4.6) continue; const h = 1.5 + rnd(i + 40) * 1.2, b = 0.2 - rnd(i + 9) * 0.5; line([[x - 1.5, b], [x - 0.35, b - h], [x + 0.15, b - h * 0.86], [x + 1.6, b]], 1.4, PALE); for (let j = 0; j < 3; j++) line([[x + 0.1 + j * 0.3, b - h * (0.72 - j * 0.2)], [x + 0.32 + j * 0.42, b - h * (0.32 - j * 0.1)]], 0.8, PALE); }
  for (let z = 2; z < 19; z += 1.5) line([[43.2 + rnd(z) * 0.4, z], [43.9, z + 0.6], [43.3, z + 1.5]], 1.5, PALE);
  // 길·울타리
  for (const [a, b] of LINK) line([NET[a], NET[b]], 2.2, 'rgba(120,82,38,.34)');
  const F = 0.5, E = VW - 0.5, B = VH - 0.5; line([[11, B], [F, B], [F, F], [8.5, F]], 1.6); line([[15.5, F], [E, F], [E, 10]], 1.6); line([[E, 13], [E, B], [14, B]], 1.6); for (let i = 0; i < 38; i++) { const x = F + 0.6 + i * 0.6; if (x < 11 || (x > 14 && x < E)) line([[x, B - 0.22], [x, B + 0.2]], 0.9); }
  // 숲
  const T = (s.trees || []).filter((t) => t.st === 'up'); for (const t of T) if (t.x < 44 && t.z < 28.6) tree(t.x, t.z + 0.4, 0.95);
  // 이 땅의 것들: 떠 있는 섬·나는 용·큰 버섯·룬돌
  const isle = (x, z, q) => { g.fillStyle = 'rgba(120,82,38,.12)'; const U = [[-1.35, 0], [-0.7, -0.20], [0.5, -0.24], [1.35, 0]], L = [[1.35, 0], [0.75, 0.42], [0.42, 1.0], [0.06, 1.42], [-0.22, 0.86], [-0.80, 0.50], [-1.35, 0]], P = [...U, ...L].map(([a, b]) => [x + a * q, z + b * q]); g.beginPath(); g.moveTo(...P[0]); for (const p of P) g.lineTo(...p); g.fill(); line(P, 1.3); line([[x - 0.5 * q, z + 0.22 * q], [x - 0.28 * q, z + 0.62 * q]], 0.8, PALE); line([[x + 0.3 * q, z + 0.2 * q], [x + 0.24 * q, z + 0.72 * q]], 0.8, PALE); tree(x - 0.55 * q, z - 0.12 * q, 0.85 * q); tree(x + 0.15 * q, z - 0.18 * q, 1.05 * q); line([[x + 1.0 * q, z + 0.08 * q], [x + 1.06 * q, z + 1.9 * q]], 1, PALE, 1); };
  for (const [x, z, q] of [[21.6, -4.6, 1.25], [29.4, -5.0, 0.95], [3.0, -4.9, 0.95], [41.2, -4.7, 1.1]]) if (!part || Math.abs(x - ox - WW + 2.2) > 3.2) isle(x, z, q);      // 폰에서는 나침반 자리를 비운다
  { const x = 35.2, z = -4.7; line([[x - 2.0, z - 0.30], [x - 1.15, z - 0.85], [x - 0.25, z], [x + 0.55, z - 0.95], [x + 1.55, z - 0.60]], 1.6); line([[x - 2.0, z - 0.30], [x - 1.35, z - 0.28], [x - 0.95, z + 0.05], [x - 0.25, z]], 1.1); line([[x + 1.55, z - 0.60], [x + 0.95, z - 0.40], [x + 0.65, z - 0.02], [x - 0.05, z + 0.06]], 1.1); line([[x + 0.72, z + 0.34], [x + 0.25, z + 0.10], [x - 0.35, z + 0.12], [x - 0.95, z + 0.45], [x - 1.45, z + 0.42], [x - 1.75, z + 0.62]], 1.5); line([[x + 0.72, z + 0.34], [x + 1.02, z + 0.26], [x + 0.78, z + 0.14]], 1.2); }
  const cap = (x, z, q) => { g.fillStyle = 'rgba(154,47,29,.30)'; g.strokeStyle = INK; g.lineWidth = 1.2 * px; g.beginPath(); g.ellipse(x, z, 0.62 * q, 0.50 * q, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); line([[x - 0.15 * q, z], [x - 0.20 * q, z + 0.55 * q], [x + 0.20 * q, z + 0.55 * q], [x + 0.14 * q, z]], 1.1); g.fillStyle = 'rgba(246,234,206,.9)'; for (const [a, b] of [[-0.26, -0.16], [0.06, -0.32], [0.30, -0.12]]) { g.beginPath(); g.arc(x + a * q, z + b * q, 0.075 * q, 0, 7); g.fill(); } };
  for (const [x, z, q] of [[23.0, 26.6, 1.35], [24.5, 27.4, 0.85], [0.6, 23.2, 1.1], [21.6, 21.6, 0.95], [16.6, 27.9, 1.1]]) cap(x, z, q);
  for (const q of VILLAGE.props) if (q.kind === 'rune') { line([[q.x - 0.20, q.z + 0.3], [q.x - 0.16, q.z - 0.42], [q.x + 0.04, q.z - 0.58], [q.x + 0.20, q.z - 0.36], [q.x + 0.22, q.z + 0.3]], 1.2); line([[q.x - 0.05, q.z - 0.22], [q.x + 0.08, q.z - 0.02], [q.x - 0.05, q.z + 0.14]], 0.8, PALE); }
  // 잠든 거인: 머리 위엔 숲, 이마엔 띠, 감은 눈. 벌린 입이 갱 입구다
  { const P = [[8.9, 1.1], [8.3, -0.7], [8.5, -2.5], [9.7, -3.8], [12, -4.2], [14.3, -3.8], [15.5, -2.5], [15.7, -0.7], [15.1, 1.1]]; g.fillStyle = 'rgba(120,82,38,.15)'; g.beginPath(); g.moveTo(...P[0]); for (const p of P) g.lineTo(...p); g.closePath(); g.fill(); line(P, 1.9);
    for (const [x, z, q] of [[9.7, -3.55, 0.95], [10.8, -3.95, 1.2], [12, -4.1, 1.35], [13.2, -3.95, 1.2], [14.3, -3.55, 0.95]]) tree(x, z, q);
    line([[8.55, -2.30], [10, -2.72], [12, -2.88], [14, -2.72], [15.45, -2.30]], 1.5); line([[8.42, -1.86], [10, -2.26], [12, -2.42], [14, -2.26], [15.58, -1.86]], 1.2); g.fillStyle = '#c8871f'; g.beginPath(); g.moveTo(12, -3.0); g.lineTo(12.3, -2.64); g.lineTo(12, -2.28); g.lineTo(11.7, -2.64); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2 * px; g.stroke();
    for (const e of [-1, 1]) { const x = 12 + e * 1.85; line([[x - e * 1.0, -1.32], [x, -1.62], [x + e * 1.15, -1.22]], 2.0); line([[x - 0.95, -0.96], [x - 0.4, -0.70], [x + 0.4, -0.70], [x + 0.95, -0.96]], 1.5); line([[x - 0.6, -0.46], [x, -0.36], [x + 0.6, -0.46]], 0.8, PALE); }
    line([[11.62, -1.30], [11.40, -0.35], [11.30, -0.02], [12, 0.16], [12.70, -0.02], [12.60, -0.35]], 1.4); }
  // 건물·자리
  const st = (t) => VILLAGE.stations.find((q) => q.type === t); { const q = st('mine'); g.strokeStyle = INK; g.fillStyle = 'rgba(40,24,10,.72)'; g.lineWidth = 2 * px; g.beginPath(); g.moveTo(q.x - 1.1, q.z); g.arc(q.x, q.z - 0.5, 1.1, Math.PI, 0); g.lineTo(q.x + 1.1, q.z); g.closePath(); g.fill(); g.stroke(); text('광산', q.x, q.z + 0.75, 15); }
  for (const q of VILLAGE.props) { if (q.kind === 'house') house(q.x, q.z + 0.2, 1.5); if (q.kind === 'well') { g.strokeStyle = INK; g.lineWidth = 1.6 * px; g.beginPath(); g.arc(q.x, q.z, 0.42, 0, 7); g.stroke(); text('우물', q.x + 1.35, q.z, 11.5); } if (q.kind === 'field') { box(q.x, q.z, q.hw, q.hd, 1.3); for (let i = 1; i < 7; i++) line([[q.x - q.hw + i * 0.88, q.z - q.hd + 0.2], [q.x - q.hw + i * 0.88, q.z + q.hd - 0.2]], 0.8, PALE); text('밭', q.x, q.z, 13); } }
  house(5.5, 8, 1.6); text(s.house && s.house.done ? '옛집' : '우리 집', 5.5, 9.75, 13); house(12, 8.5, 1.4); text('상점', 12, 10.05, 13); house(18.5, 8, 1.6); text('대장간', 18.5, 9.8, 13);
  if (s.house && s.house.done) { house(HOUSE.x, HOUSE.z, 1.9); text('내 집', HOUSE.x, HOUSE.z + 1.95, 13.5, RED); } else { box(HOUSE.x, HOUSE.z, HOUSE.w / 2, HOUSE.d / 2, 1.1, PALE); text('집터', HOUSE.x, HOUSE.z, 12.5); }
  { const q = st('mason'); line([[q.x - 0.9, q.z - 0.3], [q.x - 0.1, q.z - 0.7], [q.x + 0.8, q.z - 0.3], [q.x + 0.8, q.z + 0.4], [q.x - 0.1, q.z + 0.8], [q.x - 0.9, q.z + 0.4], [q.x - 0.9, q.z - 0.3]], 1.3); text('석재 마당', q.x, q.z + 1.35, 12.5); }
  { const [x, z] = SPOT.pot; g.strokeStyle = INK; g.lineWidth = 1.4 * px; g.beginPath(); g.arc(x + 0.3, z + 0.4, 0.42, 0, 7); g.stroke(); text('솥', x + 0.3, z + 1.25, 12); }
  { const q = st('cook'); g.strokeStyle = INK; g.lineWidth = 1.4 * px; g.beginPath(); g.arc(q.x, q.z, 0.36, 0, 7); g.stroke(); text('마당 솥', q.x, q.z + 0.85, 11.5); }
  { for (const [x, z] of YARD.patch) line([[x - 0.10, z - 0.12], [x, z + 0.12], [x + 0.10, z - 0.12]], 1.1, PALE); text('은쐐기밭', 2.35, 4.7, 11.5); if (s.cloth && s.cloth.have) { const l = YARD.loom; box(l.x, l.z, 0.32, 0.6, 1.3); for (let i = -1; i < 2; i++) line([[l.x + i * 0.16, l.z - 0.6], [l.x + i * 0.16, l.z + 0.6]], 0.8, PALE); text('베틀', l.x + 1.1, l.z, 11.5); } if (s.cloth && s.cloth.vat) { const v = YARD.vat; g.strokeStyle = INK; g.lineWidth = 1.4 * px; g.beginPath(); g.arc(v.x, v.z, 0.26, 0, 7); g.stroke(); text('염색통', v.x, v.z + 0.7, 11); } }
  { const q = st('board'); box(q.x, q.z, 0.4, 0.28, 1.4); text('게시판', q.x, q.z + 0.85, 11.5); }
  { g.strokeStyle = INK; g.lineWidth = 1.6 * px; g.beginPath(); g.arc(KILN.x, KILN.z, 0.75, Math.PI, 0); g.closePath(); g.stroke(); text('숯가마', KILN.x, KILN.z + 0.75, 12.5); }
  text('숲', 17.4, 24.6, 20); text('채석장', 36.6, 7.6, 18); for (const q of VILLAGE.stations.filter((t) => t.type === 'bed')) text({ limestone: '석회암', granite: '화강암', marble: '대리석' }[q.key], q.x - 1.4, q.z, 11.5, '#6a4a26');
  // 만난 사람들
  if (s.story) for (const id of present(s)) { if (!s.story.met[id]) continue; const q = whereIs(s, id); if (!q || q.in) continue; g.fillStyle = '#4a3218'; g.beginPath(); g.arc(q.x, q.z, Math.max(0.16, 3.2 * px), 0, 7); g.fill(); text(FOLK[id].name, q.x, q.z, 11, '#6a2a18', 'UiSans, sans-serif', 1); }
  // 방위: 네 갈래 별
  { const R = part ? 1.25 : 2.3, x = part ? ox + WW - 2.2 : 35.6, z = part ? -3.6 : 24.6; g.strokeStyle = PALE; g.lineWidth = 1.1 * px; for (const q of [0.56, 0.64]) { g.beginPath(); g.arc(x, z, R * q, 0, 7); g.stroke(); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 - Math.PI / 2, p = [x + Math.cos(a) * R, z + Math.sin(a) * R]; for (const e of [-1, 1]) { const b = a + e * Math.PI / 4, q = [x + Math.cos(b) * R * 0.26, z + Math.sin(b) * R * 0.26]; g.fillStyle = i === 0 ? (e < 0 ? RED : 'rgba(154,47,29,.45)') : e < 0 ? INK : 'rgba(90,60,26,.30)'; g.beginPath(); g.moveTo(x, z); g.lineTo(...p); g.lineTo(...q); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 0.9 * px; g.stroke(); } }
    text('북', x, z - R - (part ? 0.55 : 0.75), 13, RED); }
  write(); goal(o.mark); me(); return (s.player.z - oz) * k;      // 주인공이 그려진 높이(점): 낮은 화면에서는 거기까지 굴려 보여 준다
}
