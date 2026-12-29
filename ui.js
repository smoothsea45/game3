// 의식주 — 인터페이스 부품(그림·창틀 조각만, 규칙 없음): 아이템 그림표, 선 그림, 이모지→그림 바꾸기
// 아이템 그림 = assets/ui/items.webp (tools/icons.html이 게임 모델로 구움, 10×8칸)
const CELLS = ['copper_h0', 'copper_h1', 'copper_h2', 'copper_l0', 'copper_l1', 'iron_h0', 'iron_h1', 'iron_h2', 'iron_l0', 'iron_l1', 'gold_h0', 'gold_h1', 'gold_h2', 'gold_l0', 'gold_l1',
  'crystal_0', 'crystal_1', 'crystal_2', 'emerald_0', 'emerald_1', 'emerald_2', 'ruby_0', 'ruby_1', 'ruby_2', 'sapphire_0', 'sapphire_1', 'sapphire_2', 'diamond_0', 'diamond_1', 'diamond_2',
  'pick1', 'pick2', 'pick3', 'pick4', 'pick5', 'bag1', 'bag2', 'bag3', 'bag4', 'axe1', 'axe2', 'axe3', 'saw', 'adze', 'hoe', 'sickle', 'nails', 'bowl', 'copperbar', 'ironbar', 'goldbar', 'charcoal', 'coin', 'rice', 'meal', 'thatch', 'clay',
  'limestone', 'granite', 'marble', 'log', 'sled', 'hammer', 'chisel', 'house', 'chest', 'anvil', 'kiln', 'lamp', 'fire', 'scroll', 'moon'];
const AT = new Map(CELLS.map((n, i) => [n, i]));
// 들나물·살림 그림 = assets/ui/items2.webp (tools/icons2.html, 8×6칸)
const CELLS2 = ['gosari', 'chwi', 'pyogo', 'deodeok', 'doraji', 'darae', 'homi', 'd_guk', 'd_toen', 'd_bap', 'd_gui', 'd_dora', 'd_gosa', 'grain', 'jang', 'salt', 'oil', 'knife', 'sticks', 'paddle', 'ladle', 'brush', 'wisp', 'pot',
  'ramie', 'tae', 'yarn', 'loom', 'needle', 'mosi', 'shuttle', 'shoe', 'indigo', 'bolt0', 'bolt1', 'bolt2', 'bolt3', 'wear0', 'wear1', 'wear2', 'wear3', 'honey'];
const AT2 = new Map(CELLS2.map((n, i) => [n, i]));
// 새 광석과 만든 물건 = assets/ui/items3.webp (tools/icons3.html, 8×4칸. 물건은 앞에 g_)
const CELLS3 = ['tin_h0', 'tin_h1', 'tin_h2', 'tin_l0', 'tin_l1', 'silver_h0', 'silver_h1', 'silver_h2', 'silver_l0', 'silver_l1', 'garnet_0', 'garnet_1', 'garnet_2', 'tinbar', 'silverbar', 'g_knife',
  'g_shoe', 'g_spoon', 'g_plate', 'g_bell', 'g_rstone', 'g_pane', 'g_sring', 'g_gring', 'g_rgarnet', 'g_remerald', 'g_rsapphire', 'g_rruby', 'g_rdiamond', 'lap', 'mould'];
const AT3 = new Map(CELLS3.map((n, i) => [n, i])), cell = (cls, px, i, w, h) => `<i class="ic ${cls}" style="${px ? `--s:${px}px;` : ''}background-position:${((i % w) / (w - 1)) * 100}% ${(Math.floor(i / w) / (h - 1)) * 100}%"></i>`;
// 그림 한 칸. px를 안 주면 글자 크기에 맞춘다(1.5em)
export function ic(name, px = 0, cls = '') {
  if (AT3.has(name)) return cell(`three ${cls}`, px, AT3.get(name), 8, 4);
  if (AT2.has(name)) return cell(`two ${cls}`, px, AT2.get(name), 8, 6);
  return cell(cls, px, AT.get(name) ?? AT.get('limestone'), 10, 8);
}
const METAL = { copper: 1, iron: 1, gold: 1, tin: 1, silver: 1 };
// 원석 덩이 그림: 순도가 낮으면 모암이 많이 붙은 모습, 덩이마다 모양이 조금씩 다르다
export const lumpName = (item, id = 0, p = 1) => (METAL[item] ? (p >= 0.6 ? `${item}_h${id % 3}` : `${item}_l${id % 2}`) : `${AT.has(item + '_0') || AT3.has(item + '_0') ? item : 'crystal'}_${id % 3}`);
export const lump = (item, id, p, px, cls) => ic(lumpName(item, id, p), px, cls);

// 글 속 이모지를 그림으로 (알림·버튼·패널이 모두 이걸 지난다)
const EMO = { '💰': 'coin', '🍚': 'meal', '🍙': 'rice', '🎒': 'bag3', '⛏': 'pick3', '🔨': 'hammer', '🛷': 'sled', '🪓': 'axe2', '🪚': 'saw', '🪵': 'log', '⚒': 'anvil', '🪨': 'granite', '🔥': 'fire', '💪': 'limestone' };
const RE = new RegExp(`(${Object.keys(EMO).join('|')})\uFE0F?`, 'gu');
export const rich = (h) => String(h).replace(RE, (_, e) => ic(EMO[e]));
export const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// 단추는 그 위에서 누르기 시작해 떼었을 때만 눌린다. 누르는 순간 창·일 화면이 뜨면(#act·#uses) 떼는 손가락의 클릭이 그 자리에 새로 뜬 단추(닫기·나가기·사기)에 떨어지기 때문이다.
// roots(창·일 화면)가 막 떴을 때는 거푸 누른 것도 잠깐(wait) 받지 않는다. 키보드·게임패드로 누른 것(detail 0)은 그대로 받는다
export function guardClicks(roots, wait = 400) {
  const at = new Map(), downs = new Map(), btn = (e) => (e.target && e.target.closest ? e.target.closest('button, summary') : null), now = () => performance.now(), fresh = (b) => roots.some((r) => r.contains(b) && now() - (at.get(r) ?? -1e9) < wait);
  const ob = new MutationObserver((L) => { for (const m of L) if (!m.target.hidden) at.set(m.target, now()); }); for (const r of roots) ob.observe(r, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('pointerdown', (e) => { const b = btn(e); downs.set(e.pointerId, { b: b && !fresh(b) ? b : null }); }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { const q = downs.get(e.pointerId); setTimeout(() => { if (downs.get(e.pointerId) === q) downs.delete(e.pointerId); }, 700); }, true);
  addEventListener('click', (e) => { const b = btn(e); if (!b || !e.detail || [...downs.values()].some((q) => q.b === b)) return; e.stopImmediatePropagation(); e.preventDefault(); }, true);
}

// 선 그림(버튼용)
const P = {
  talk: '<path d="M4 5.5h16v10.5h-8.5L7 20v-4H4z"/><path d="M8 9.2h8M8 12.3h5.2"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/><circle cx="12" cy="12" r="6.4"/>',
  help: '<path d="M8.6 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.6 1.1-1.6 2.3"/><path d="M12 18v.1"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  turn: '<path d="M5 9a8 8 0 0 1 14 1M19 4v6h-6M19 15a8 8 0 0 1-14-1M5 20v-6h6"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  lock: '<rect x="5.5" y="11" width="13" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  sound: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  exit: '<path d="M13 4H5.5v16H13M10 12h10.5M17 8.5l3.5 3.5-3.5 3.5"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  drop: '<path d="M12 3.4c3.7 4.6 5.9 7.6 5.9 10.7a5.9 5.9 0 0 1-11.8 0c0-3.1 2.2-6.1 5.9-10.7z"/><path d="M9.1 14.4a2.9 2.9 0 0 0 2.3 2.6"/>',
  dust: '<path d="M5.5 16c1.7-2.6 3.9-3.9 6.5-3.9s4.8 1.3 6.5 3.9M4 19.5h16M8.6 8.6v.1M12 6.8v.1M15.6 8.4v.1M10.4 3.9v.1M14.2 4.3v.1"/>',
};
export const gl = (n) => `<svg class="gl" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// 창 한 장: 머리(그림·이름·돈) + 몸(스크롤) + 아래 단추
export const win = ({ icon, title, sub = '', purse = '', tabs = '', body, foot = '' }) => `<header class="wh">${icon ? `<span class="wi">${ic(icon, 44)}</span>` : ''}<div class="wt"><h2>${title}</h2>${sub ? `<small>${sub}</small>` : ''}</div>${purse ? `<div class="purse">${purse}</div>` : ''}<button class="x" data-close aria-label="닫기">${gl('close')}</button></header>${tabs}
  <div class="wb">${body}</div><div class="foot">${foot}<button class="big ghost" data-close>닫기</button></div>`;
// 카드 한 장: 그림 · 이름 · 설명 · 조건표 · 오른쪽 단추
export const card = ({ icon, html = '', name, meta = '', chips = '', btn = '', cls = '' }) => `<article class="card ${cls}"><span class="pic">${icon ? ic(icon, 52) : html}</span><div class="cb"><b class="nm">${name}</b>${meta ? `<small>${meta}</small>` : ''}${chips ? `<div class="reqs">${chips}</div>` : ''}</div>${btn ? `<div class="ca">${btn}</div>` : ''}</article>`;
// 조건 조각: 갖췄으면 풀빛, 모자라면 붉게
export const req = (ok, t) => `<span class="req ${ok ? 'ok' : 'no'}">${t}</span>`;
