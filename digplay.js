// digplay.js — 채굴·채석 화면의 조작과 띠 (화면만): 겨누기·힘·정 두드리기. 규칙은 sim.mjs(digStrike·digChisel)
// 곡괭이: 겨누고 → 누르는 동안 치켜들고 → 놓으면 내려친다 (금을 낸다)
// 정: 누르고 있는 동안 가리킨 자리를 망치로 일정하게 두드린다 (금 간 광맥을 깎아 원석을 얻는다)
import * as S from './sim.mjs';
import { ITEMS, ORES, HOSTS, PICKS, DIG, FACE, STONES, BLOCKS, QUARRY, levelBonus } from './data.mjs';
import { chain } from './rhythm.mjs';
import { payFor } from './job.mjs';
import { ic, lump, rich, esc } from './ui.js';

const dot = (item) => lump(item, 0, 1);
// 힘이 30%도 안 찼을 때 놓으면 곡괭이를 내리지 않는다(헛누름 취소: 짧게 여러 번 눌러도 쌓이지 않게)
const PICK_MIN = 0.3;

/** A = { s, scene, sfx, toast, teach, save, onLevelUp, touch(), stick, $, hidden() , onStart() } */
export function createDigplay(A) {
  const { scene, sfx, toast, teach, $ } = A;
  const D = { gem: false };
  // 품삯을 받고 캘 때는 광석이 광산 것이다: 값 대신 그 속의 광물 무게만큼 나올 품삯을 적는다
  const hired = () => !!(A.s.job && A.s.job.in), purest = (L) => L.reduce((a, q) => a + S.pure(q), 0), worth = (item, L, v) => (hired() ? `품삯 ${payFor(item, purest(L))}실버` : `${(v || 0).toLocaleString()}실버어치`);
  const WHY = {
    weak: (r) => `곡괭이가 약하다. ${ITEMS[ORES[r.node.type].item].name}에는 ${PICKS[ORES[r.node.type].tier - 1].name} 이상이 필요하다`,
    tired: () => '기력이 없다. 집에서 자고 오자',
    full: () => (hired() ? '더 질 수 없다. 사다리로 가 올려 보내자' : '가방이 꽉 찼다. 핀에게 팔고 오자'),
    nochisel: () => '광석은 곡괭이로 캔다. 정은 보석 결정에 쓴다',
    skill: (r) => `숙련도 ${r.need} 이상이라야 이 돌을 뜰 줄 안다`,
    sled: () => '썰매에 이미 돌이 있다. 석재 마당에 팔고 오자',
    heavy: (r) => `혼자 끌 수 있는 무게(${r.cap}kg)를 넘는다. 더 작은 돌을 뜨자`,
  };
  let warned = null;
  function refuse(r) {
    if (!WHY[r.type]) return false;
    if (r.type === 'weak') sfx.weak(); else sfx.no();
    if (warned !== r.type) toast(WHY[r.type](r), 2400);
    warned = r.type;
    return true;
  }
  D.forget = () => { warned = null; };
  D.start = (id = null) => {
    const s = A.s, r = S.beginDig(s, id);
    if (r.type === 'miss') { if (s.where === 'mine') { sfx.swish(); } return r; }
    if (refuse(r)) return r;
    warned = null;
    if (r.type === 'start') {
      begin(r);
      teach('dig', A.touch() ? '왼쪽 막대로 겨눈다 · 곡괭이 버튼을 누르고 있다가 막대가 밝은 띠에 들면 뗀다' : '마우스로 겨눈다 · 누르고 있다가 막대가 밝은 띠에 들면 놓는다', 9);
      if (D.gem) teach('gem', '보석 결정은 곡괭이에 깨진다 · 고리가 붉어지면 정으로 바꿔 둘레를 깎는다', 8);
    }
    return r;
  };
  function begin(r) {
    sfx.ok();
    A.onStart();
    hold = null; run = 0; lastHit = -9; fly.clear();
    syncGem(r.node);
    D.setTool(r.node.bed && !STONES[r.node.stone].soft ? 'chisel' : 'pick');
    say('');
  }
  // 채석 면에서 돌 뜨기 시작 (크기를 골라서)
  D.quarry = (key, size) => {
    const r = S.beginQuarry(A.s, key, size);
    if (refuse(r) || r.type !== 'start') return;
    warned = null;
    begin(r);
    if (STONES[key].soft) teach('softq', '먹줄 바깥(위·양옆)에 곡괭이로 홈을 판다 · 안쪽을 치면 덩어리가 깨진다 · 홈이 다 파이면 바닥 쐐기를 망치로 고르게', 10);
    else teach('hardq', '정으로 먹줄 점마다 구멍을 뚫는다 · 다 뚫으면 구멍마다 쐐기를 고르게 두드려 쪼갠다', 10);
  };
  D.stop = () => { if (A.s.dig) S.cancelDig(A.s); hold = null; scene.digStop(); };

  // ---- 겨누기·힘 ----
  let aimPt = null;   // 면 좌표(m), 흔들림 전: 겨누려는 곳
  let toolPt = null;  // 연장 끝이 실제로 가 있는 곳: 겨눈 곳을 손놀림(숙련도)만큼 빠르고 정확하게 따라간다
  let hold = null;    // { kind: 'strike', t0 } | { kind: 'chisel', next }
  let tool = 'pick', swayAmp = 0, swayOff = [0, 0];
  Object.defineProperties(D, { hold: { get: () => hold }, tool: { get: () => tool } });
  D.setAim = (x, y) => { aimPt = { x, y }; };
  D.dropAim = () => { aimPt = null; };
  // 정은 보석 막장에서만 꺼낸다 (광석은 곡괭이로만)
  function syncGem(n) {
    const g = !!(n && (n.bed || n.quarry || (ORES[n.type] && ORES[n.type].glow)));
    if (g === D.gem && $('padChisel').style.display === (g ? '' : 'none')) return;
    D.gem = g;
    $('padChisel').style.display = g ? '' : 'none';
    document.querySelector('#tools [data-tool="chisel"]').style.display = g ? '' : 'none';
    if (!g && tool === 'chisel' && !hold) D.setTool('pick');
  }
  D.setTool = (t) => {
    if (hold) return;
    tool = t;
    scene.digTool(t);
    document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    $('padPick').classList.toggle('sel', t === 'pick');
    $('padChisel').classList.toggle('sel', t === 'chisel');
  };
  D.aimFrom = (e) => { const p = scene.digAt(e.clientX, e.clientY); if (p) aimPt = p; };
  const holdSecs = () => (hold && hold.kind === 'strike' ? Math.max(0, (performance.now() - hold.t0) / 1000) : 0);
  // 힘: 누르는 순간부터 차오른다(곡괭이를 추스르는 동안에도). 숙련될수록 빨리 찬다
  const powerAt = (secs) => Math.min(1, DIG.power0 + secs / levelBonus(A.s.level).fill);
  const powerNow = () => powerAt(holdSecs());
  D.press = () => {
    if (!A.s.dig || hold || !aimPt) return;
    // 힘은 누르는 순간부터 모인다: 곡괭이를 추스르는 동안(cool)도 끊기지 않고, 그새 놓으면 추스르자마자 내려친다
    if (tool === 'pick') hold = { kind: 'strike', t0: performance.now() };
    else { hold = { kind: 'chisel', next: 0 }; chiselTick(); }
  };
  D.release = () => {
    const h = hold;
    hold = null;
    if (!h || !A.s.dig || h.kind !== 'strike') return;
    const pw = powerAt(Math.max(0, (performance.now() - h.t0) / 1000));
    if (pw < PICK_MIN) return;
    strike(pw);
  };
  let pending = 0;   // 곡괭이를 추스르는 중에 놓은 한 번: 추스르자마자 내려친다 (하나만 기다린다)
  let lastTip = 0;
  function tip(text, color, gap = 3500) {
    const now = performance.now();
    if (now - lastTip < gap) return;
    lastTip = now;
    say(text, color);
  }
  // 가락: 밝은 띠에서 놓아 쉬지 않고 이어 친 횟수. 붙을수록 금이 빨리 번지고 소리와 몸짓이 실린다 (표시는 하지 않는다)
  let run = 0, lastHit = -9;
  const fly = new Map();   // 떼어 낸 덩이가 아래 줄에 닿는 때: 그 전에는 줄에 그리지 않는다
  // 곡괭이가 팔 힘에 비해 무거운 정도(1 = 넉넉, 클수록 버거움)
  const heavy = () => 1 + Math.max(0, (S.pickOf(A.s).need || 1) + 3 - A.s.level) * 0.12;
  // 정을 쥔 손의 떨림 배율: 곡괭이 무게·치켜든 힘을 걷어낸다
  const chiselSway = () => 0.4 / heavy();
  function strike(power) {
    const s = A.s;
    if (!aimPt || !s.dig) return;
    // 초보·무거운 곡괭이일수록, 세게 칠수록 겨눈 곳에서 빗나간다
    const sc = levelBonus(s.level).scatter * heavy() * (0.3 + 0.7 * power) * Math.sqrt(Math.random()), sa = Math.random() * Math.PI * 2;
    const t = toolPt || aimPt;
    const x = t.x + swayOff[0] + Math.cos(sa) * sc, y = t.y + swayOff[1] + Math.sin(sa) * sc;
    const lb = levelBonus(s.level), now = performance.now() / 1000, next = chain(run, S.inSweet(power, lb.sweet), now - lastHit, (lb.sweet[1] - DIG.power0) * lb.fill);
    const r = S.digStrike(s, x, y, power, next);
    if (r.type === 'cool') { clearTimeout(pending); pending = setTimeout(() => { if (A.s.dig) strike(power); }, s.player.cool * 1000 + 20); return; }
    if (r.type === 'none' || refuse(r)) return;
    run = next; lastHit = now; sfx.heft(power * 0.8);
    scene.digHit(r);   // 소리·진동은 곡괭이가 박히는 순간(onImpact)에
    if (r.quarry) { quarryTip(r); return; }
    const o = ORES[r.node.type];
    if (r.shattered && r.shattered.length) {
      const lost = r.shattered.reduce((a, b) => a + b.lost, 0);
      tip(`${ITEMS[o.item].name} 결정이 곡괭이에 깨졌다 (−${S.kg1(lost)}kg) — 결정 둘레는 정으로`, '#ff9070', 1200);
    } else if (r.veinHit && r.cracked && o.glow) tip('광맥에 금이 갔다 — 결정이 보이면 정으로 깎아내자', '#ffd070');
    // 바위가 무너지며 덩이가 튀어나오는 때에 맞춰 알린다
    if (r.ore) { for (const b of r.lumps) fly.set(b.i, now + 1.35); setTimeout(() => showOre(r), 430); }
    if (r.done) done(r);
  }
  // 정: 누르는 동안 일정한 박자로 두드린다
  function chiselTick() {
    const s = A.s;
    if (!hold || hold.kind !== 'chisel' || !s.dig || !aimPt) return;
    const now = performance.now();
    if (now < hold.next || s.player.cool > 0) return;
    hold.next = now + levelBonus(s.level).chiselCool * 1000;   // 박자도 숙련도를 따라 빨라진다
    // 정: 힘을 주지 않는다. 손 떨림만(숙련도), 곡괭이 무게·힘과 무관
    const ck = chiselSway(), t = toolPt || aimPt;
    const r = S.digChisel(s, t.x + swayOff[0] * ck, t.y + swayOff[1] * ck);
    if (r.type === 'cool' || r.type === 'none') return;
    if (refuse(r)) { hold = null; return; }
    scene.digHit(r);
    const q = r.quarry && r.node.face.q; setTimeout(() => (q && q.phase === 'wedge' && !r.miss ? sfx.wedge(q.wedges ? q.wedges.reduce((a, w) => a + w.k, 0) / q.wedges.length : 0) : sfx.chisel(r.removed > 0.02, r.hole ? r.hole.k : r.quarry ? 0 : shown(r.node.face))), 80);
    if (r.quarry) { quarryTip(r); return; }
    if (r.hard) tip('금이 안 간 광맥은 정이 먹히지 않는다 — 곡괭이로 먼저 깨자', '#c0c8d8');
    else if (r.softHost) tip(`${HOSTS[r.node.face.host].name}은 무르다 — 곡괭이로 떼어내자`, '#c0c8d8');
    else if (!r.veinHit) tip('그냥 바위다. 광맥 띠를 깎자', '#a09888');
    if (r.ore) setTimeout(() => showOre(r), 120);
    if (r.done) done(r);
  }
  /** 겨눈 곳 가까이 박힌 원석이 얼마나 드러났나 (0~1) */
  const shown = (f) => { let ex = 0; if (aimPt) for (const L of f.lumps) if (!L.t && Math.hypot(L.x - aimPt.x, L.y - aimPt.y) < L.r + 0.06) ex = Math.max(ex, S.lumpExposure(f, L) / 0.75); return Math.min(1, ex); };
  // 채석: 단계가 바뀌거나 잘못 쳤을 때 짧게 알린다
  function quarryTip(r) {
    if (r.chipped) tip(`덩어리 안쪽을 쳤다 — ${r.chipped}kg 깨져 나갔다. 먹줄 바깥 홈을 치자`, '#ff9070', 1400);
    else if (r.phaseTo === 'wedge') { sfx.ok(); tip(STONES[r.node.stone].soft ? '홈이 다 파였다 — 바닥 쐐기를 망치(2)로 고르게 박자' : '구멍을 다 뚫었다 — 구멍마다 쐐기를 고르게 두드리자', '#ffd070', 2600); D.setTool('chisel'); }
    else if (r.tight) tip('쐐기가 더 안 들어간다 — 다른 쐐기도 고르게 두드리자', '#e8c890');
    else if (r.miss) tip(r.node.face.q.phase === 'wedge' ? '쐐기 머리에 망치를 대자' : '먹줄 점(구멍 자리)에 정을 대자', '#a09888');
    else if (r.softHost) tip(`${STONES[r.node.stone].name}은 무르다 — 곡괭이로 홈부터 파자`, '#c0c8d8');
    if (r.split) {
      hold = null;
      sfx.break();
      setTimeout(() => toast(`돌이 떨어졌다. ${STONES[r.split.stone].name} ${r.split.w}kg${r.split.chips ? ` · 깨 먹은 ${r.split.chips}kg` : ''} — 썰매로 석재 마당까지 끌고 가자`, 4200), 900);
      A.onLevelUp(r.levelUp);
      A.save();
    }
  }
  function done(r) {
    hold = null;
    const f = r.node.face, n = f.lumps.filter((L) => L.t === 1).length, it = ITEMS[ORES[r.node.type].item];
    setTimeout(() => toast(`광맥을 다 캤다 · ${it.name} ${n}덩이 ${f.taken}kg · ${worth(ORES[r.node.type].item, f.lumps.filter((L) => L.t === 1), f.got)}`, 3400), 1100);
    A.save();
  }

  // ---- 매 프레임: 팔 떨림과 조준 표시 ----
  D.tick = (dt, time) => {
    const s = A.s, stick = A.stick;
    if (!s.dig) { scene.digAim(null); ui(); return; }
    chiselTick();
    const held = holdSecs();
    // 팔 떨림: 숙련도가 낮을수록, 곡괭이가 팔 힘에 비해 무거울수록 크다
    const lb = levelBonus(s.level), tired = s.stamina < S.maxStamina(s) * 0.1 ? 0.02 : 0;
    const pw = hold && hold.kind === 'strike' ? powerNow() : 0;
    // 끝까지 치켜든 뒤(힘 최대)부터 떨리기 시작해, 오래 버틸수록 심해진다
    const tFull = (1 - DIG.power0) * lb.fill;
    const strain = hold && hold.kind === 'strike' && pw >= 1 ? 0.012 + 0.045 * Math.min(1, (held - tFull) / 1.5) : 0;
    const want = (0.004 + strain + tired) * lb.sway * heavy();
    scene.digPanMode(A.touch());
    swayAmp += (want - swayAmp) * Math.min(1, dt * 6);
    const tremble = strain * lb.sway * heavy();
    swayOff = [swayAmp * (Math.sin(time * 1.9) + 0.5 * Math.sin(time * 4.7 + 1)), swayAmp * (Math.cos(time * 1.4) + 0.5 * Math.sin(time * 3.9 + 2))];
    // 막대로 조준을 옮긴다: 살짝 기울이면 천천히, 끝까지 밀면 빠르게
    const v = S.digView(s);
    if (v) syncGem(v);
    if (A.sticky() && v && !aimPt) { const q = v.face.q; aimPt = q ? { x: (q.x0 + q.x1) / 2, y: q.y0 } : { x: FACE.w / 2, y: v.face.vein.y0 }; }      // 채석은 먹줄 윗변에서 시작
    // 숙련될수록 막대로 빠르고 곱게 옮긴다. 정은 섬세한 일이라 더 천천히·곱게(살짝 기울이면 아주 조금)
    const sm = Math.hypot(stick.x, stick.y);
    if (aimPt && sm > 0.08) {
      const fast = tool === 'chisel' ? 0.45 + 0.55 * lb.ctrl : 1.1 + 0.7 * lb.ctrl, curve = tool === 'chisel' ? 2.2 : 1.6;
      const sp = fast * Math.pow(Math.min(1, sm), curve) / sm * dt;
      aimPt = { x: Math.min(FACE.w - 0.03, Math.max(0.03, aimPt.x + stick.x * sp)), y: Math.min(FACE.h - 0.03, Math.max(0.03, aimPt.y + stick.y * sp)) };
    }
    ui();
    if (!aimPt) { toolPt = null; scene.digAim(null); return; }
    // 연장 끝이 겨눈 곳을 따라간다: 초보는 굼뜨고 지나쳤다 돌아오며, 숙련되면 바로 붙는다
    if (!toolPt) toolPt = { x: aimPt.x, y: aimPt.y, vx: 0, vy: 0 };
    const wN = 7 + 25 * lb.ctrl, zeta = 0.55 + 0.45 * lb.ctrl, n = Math.min(12, Math.ceil(dt / 0.008)), h = Math.min(dt, 0.1) / n;
    for (let q = 0; q < n; q++) for (const [p, w] of [['x', 'vx'], ['y', 'vy']]) {
      toolPt[w] += (wN * wN * (aimPt[p] - toolPt[p]) - 2 * zeta * wN * toolPt[w]) * h;
      toolPt[p] += toolPt[w] * h;
    }
    const k = tool === 'chisel' ? chiselSway() : 1, power = hold && hold.kind === 'strike' ? powerNow() : 0;
    // 고리 색으로 알린다: 곡괭이가 보석 결정을 깰 자리면 붉게, 정은 그 자리에서 밝게
    const ax = toolPt.x + swayOff[0] * k, ay = toolPt.y + swayOff[1] * k;
    const aR = tool === 'pick' ? 0.09 + 0.1 * (hold ? power : 0.5) : 0.04;
    const risk = !v ? 0 : v.quarry ? (tool === 'pick' ? S.chipRisk(v.face, ax, ay, aR) : 0) : S.pickRisk(v.face, ax, ay, aR, !!ORES[v.type].glow);
    scene.digAim({ x: ax, y: ay, power, held: !!hold, shake: tremble * 0.6, risk, sweet: lb.sweet });
  };

  // ---- 알림 한 줄·캔 덩이 줄 ----
  let msgT = 0;
  function say(text, color = '#e8dcc0') {
    const el = $('digMsg');
    el.innerHTML = rich(esc(text));
    el.style.color = color;
    el.classList.toggle('on', !!text);
    clearTimeout(msgT);
    if (text) msgT = setTimeout(() => el.classList.remove('on'), 2600);
  }
  // 큰 숫자 카드 대신: 원석 덩이가 위 줄에 툭 들어온다(oreRow) + 짧은 한 줄
  function showOre(r) {
    const it = ITEMS[r.item];
    // 광석 덩이마다 순도(안쪽 깊이 묻힌 덩이일수록 높다), 보석은 결정 그대로
    const b = r.lumps[r.lumps.length - 1], gem = ORES[r.node.type].glow, low = !gem && b.p < 0.6; if (r.tool !== 'pick') sfx.put(); if (gem || b.p >= 0.85) setTimeout(() => sfx.gem(), 140);
    say((r.lumps.length > 1 ? `${it.name} ${r.lumps.length}덩이 ${S.kg1(r.ore)}kg` : gem ? `${it.name} 결정 ${b.w}kg` : `${it.name} 덩이 ${b.w}kg · 순도 ${Math.round(b.p * 100)}%`) + ` · ${worth(r.item, r.lumps, r.value)}`, low ? '#e8c890' : '#ffd890');
    if (S.bagSpace(A.s) <= 0) setTimeout(() => toast(hired() ? '더 질 수 없다. 사다리로 가 올려 보내자' : '가방이 찼다. 마을에 가서 팔자', 2200), 700);
    A.onLevelUp(r.levelUp);
    A.save();
  }
  let oreKey = '', oreCount = 0, oreNode = -1;
  // 이 광맥에서 떼어 낸 덩이들: 크기는 무게에 비례(세제곱근), 떼어 낸 차례대로
  function oreRow(v) {
    const now = performance.now() / 1000, got = v.face.lumps.map((L, i) => [L, i]).filter(([L, i]) => L.t === 1 && !(fly.get(i) > now)).sort((a, b) => (a[0].at || 0) - (b[0].at || 0));
    const key = `${v.id}:${got.length}`;
    if (key === oreKey) return;
    const grew = v.id === oreNode && got.length > oreCount;
    oreKey = key; oreNode = v.id; oreCount = got.length;
    const max = 16, shown = got.slice(-max);
    $('digOre').innerHTML = got.length
      ? (got.length > max ? `<span class="more">+${got.length - max}</span>` : '') + shown.map(([L, i], k) => {
        const sz = Math.round(30 * Math.cbrt(Math.max(0.3, L.w)));
        return lump(ORES[v.type].item, v.id * 7 + i, L.p == null ? 1 : L.p, sz, grew && k === shown.length - 1 ? 'new' : '');
      }).join('')
      : '';
  }

  // ---- 채굴 화면 띠 ----
  let digKey = '';
  function ui() {
    const v = S.digView(A.s), el = $('dig'), on = !!v && !A.hidden(), touch = A.touch();
    document.body.classList.toggle('digend', !v && scene.digEnding);   // 떨어진 것을 보는 동안은 조작판·표시를 걷는다
    if (on !== !el.hidden) { el.hidden = !on; document.body.classList.toggle('digging', on); if (!on) { aimPt = null; toolPt = null; hold = null; } }
    if (!on) { digKey = ''; return; }
    if (v.quarry) { quarryUI(v); return; }
    oreRow(v);
    const key = `${v.id}:${v.taken}:${touch}:${tool}`;
    if (key !== digKey) {
      digKey = key;
      const it = ITEMS[ORES[v.type].item];
      $('digName').innerHTML = `${dot(ORES[v.type].item)}<span><b>${it.name} 광맥</b><small>${HOSTS[v.face.host].name}</small></span><em>${v.taken}<small> / ${v.total}kg</small>${v.face.got ? `<i>${hired() ? `품삯 ${payFor(ORES[v.type].item, purest(v.face.lumps.filter((L) => L.t === 1)))}` : v.face.got.toLocaleString()}실버</i>` : ''}</em><u style="width:${Math.min(100, (v.taken / v.total) * 100)}%"></u>`;
      $('digHint').textContent = tool === 'pick' ? '누르고 있다가 밝은 띠에서 놓기' : '누르고 있으면 두드린다 · 휠로 가까이';
    }
    const g = $('gauge'), fill = $('gfill');
    if (tool === 'pick') {
      $('glabel').textContent = '힘';
      const pw = hold && hold.kind === 'strike' ? powerNow() : 0;
      fill.style.width = `${pw * 100}%`;
      pickGauge(g, pw);
    } else {
      $('glabel').textContent = '드러남';
      fill.style.width = `${shown(v.face) * 100}%`;
      g.className = 'vein';
    }
  }
  // 힘 막대: 잘 먹히는 구간(숙련도 따라 넓어짐)을 밝은 띠로, 그 안이면 금빛·넘치면 붉게
  function pickGauge(g, pw) {
    const sw = levelBonus(A.s.level).sweet, z = $('gzone');
    z.style.left = `${sw[0] * 100}%`; z.style.width = `${(sw[1] - sw[0]) * 100}%`;
    g.className = `pick ${pw > 0 && pw < PICK_MIN ? 'low' : S.inSweet(pw, sw) ? 'sweet' : pw > sw[1] ? 'over' : ''}`;
  }
  // 채석 띠: 무슨 돌을 뜨는지, 지금 단계, 진행 막대
  function quarryUI(v) {
    const q = v.face.q, S0 = STONES[v.stone], key = `q:${v.stone}:${q.phase}:${A.touch()}:${tool}`;
    if (key !== digKey) {
      digKey = key;
      $('digOre').innerHTML = ''; oreKey = '';
      $('digName').innerHTML = `${ic(v.stone)}<span><b>${S0.name} ${BLOCKS[q.size].name}</b><small>약 ${S.blockKg(v.stone, q.size)}kg</small></span>`;
      $('digHint').textContent = q.phase === 'cut' ? '먹줄 바깥(위·양옆)에 홈을 판다 · 약하게 치면 좁게 파인다'
        : q.phase === 'drill' ? '먹줄 점에 정을 대고 두드려 구멍을 뚫는다'
        : '쐐기를 돌아가며 고르게 두드린다';
    }
    const g = $('gauge'), fill = $('gfill');
    if (tool === 'pick' && q.phase === 'cut') {
      const pw = hold && hold.kind === 'strike' ? powerNow() : 0;
      $('glabel').textContent = '힘';
      fill.style.width = `${pw * 100}%`;
      pickGauge(g, pw);
      return;
    }
    const prog = q.phase === 'cut' ? S.channelProgress(v.face).min : q.phase === 'drill' ? q.holes.reduce((a, h) => a + h.d / QUARRY.holeDepth, 0) / q.holes.length : q.wedges.reduce((a, w) => a + w.k, 0) / q.wedges.length;
    $('glabel').textContent = q.phase === 'cut' ? '홈' : q.phase === 'drill' ? '구멍' : '쐐기';
    fill.style.width = `${Math.min(1, prog) * 100}%`;
    g.className = 'vein';
  }
  return D;
}
