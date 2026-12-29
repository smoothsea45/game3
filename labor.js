// 의식주 — 숲·장작터·집터 몸일 (Space·둥근 단추 하나). 누르면 든다(민다), 놓으면 친다(당긴다)
// 박자 막대도 힘 칸도 없다. 연장이 풀리는 때에 이어 들면 가락이 붙고(rhythm.mjs), 그만큼 깊이 먹히고 도끼밥과 소리가 커진다. 끊겨도 벌은 없다
//   치는 일: 도끼질 fell(위·아래·가운데 세 번이 한 벌)·가지치기 limb·장작 패기 split·자귀질·달구질·돌과 기둥 들어 놓기·짚과 흙 얹기
//   켜는 일: 누운 줄기 saw·톱질대 buck — 날이 누르는 대로 오간다
//   나르는 일: 가마에 쌓기 stack — 누르면 더미에서 한 아름 안고, 놓으면 아궁이로 가 쌓는다
// 일을 잡으면 알맞은 자리로 저절로 걸어가 서고, 하나가 끝나면 다음 자리로 옮겨 간다 (걷기 막대를 움직이면 그만둔다)
import * as S from './sim.mjs';
import * as R from './rhythm.mjs';
import * as W from './woodyard.mjs';
import * as FO from './forest.mjs';
import { BEAT, FOREST, TREES, HOUSE, TOOLS, SPEED } from './data.mjs';
import { MAT_NAME } from './house.mjs';

const TOOL = { level: 'tamp', hew: 'adze' }, LAY = { base: 'lift', frame: 'lift', roof: 'over', wall: 'smear' };
const NAME = { fell: '도끼질', limb: '가지치기', saw: '톱질', buck: '짧게 켜기', split: '장작 패기', stack: '가마에 쌓기' }, ICON = { fell: '🪓', limb: '🪓', saw: '🪚', buck: '🪚', split: '🪓', stack: '🪵' };
const isSaw = (j) => j.kind === 'saw' || j.kind === 'buck', clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;

export function createLabor({ get, scene, sfx, toast, onLevelUp, save, teach, buzz = () => {}, closed = () => false, el }) {
  const B = R.newBeat(), saw = R.newSaw();
  let job = null, clock = 0, stuck = 0, far = false, pend = null, grunt = 0, task = null, rest = ['', 1]; let way = {};      // far = 아직 자리로 걸어가는 중, pend = 손으로 하는 일이 닿는 때, task = 카메라가 비켜 설 쪽
  const standing = (t) => { const k = t.id + t.cuts.join(); if (rest[0] !== k) rest = [k, FO.remain(t).frac]; return rest[1]; };      // 남은 단면
  const treeOf = (j) => S.treeById(get(), j.id);

  // ---- 지금 할 일: 집 짓는 자리 > 장작터 > 누운 나무 / 선 나무(가까운 쪽) ----
  function target() {
    const s = get(); if (s.where !== 'village' || s.dig || closed() || S.atWork(s)) return null;      // 대장간 일은 forge.js. closed = 아직 맡지 않은 일이다
    const sp = S.nearSpot(s); if (sp) { const st = S.houseStage(s); return { kind: 'build', i: sp.i, st, key: `b${s.house.stage}:${sp.i}`, tool: TOOL[st.key] || 'none', skill: 'carp' }; }
    const y = W.yardTask(s); if (y) return yard(y);
    const f = S.nearFallen(s), t = S.nearTree(s), p = s.player;
    if (f && t) { const a = Math.abs((p.x - f.x) * Math.sin(f.dir) - (p.z - f.z) * Math.cos(f.dir)), b = Math.hypot(p.x - t.x, p.z - t.z) - t.dia / 2; return b < a - 0.15 ? tree('fell', t) : lying(f); }
    return f ? lying(f) : t ? tree('fell', t) : null;
  }
  const yard = (k) => ({ kind: k, key: k, tool: { buck: 'saw', split: 'axe', stack: 'none' }[k], skill: 'fell' }), tree = (k, t) => ({ kind: k, id: t.id, key: k + t.id, tool: k === 'saw' ? 'saw' : 'axe', skill: 'fell' }), lying = (t) => tree(FO.limbsLeft(t) ? 'limb' : 'saw', t);
  const label = (w) => (!w ? '' : w.kind === 'build' ? w.st.verb : NAME[w.kind]);
  const icon = (w) => (!w ? '⛏' : w.kind !== 'build' ? ICON[w.kind] : LAY[w.st.key] === 'lift' ? '💪' : w.tool === 'adze' ? '🪓' : '🔨');
  /** 하던 일이 끝났으면 이어서 할 일 */
  function follow(s, j) {
    if (j.kind === 'build') { const st = S.houseStage(s), sp = st && S.houseSpots(s)[j.i]; return st && st.key === j.st.key && sp && !sp.done ? j : null; }
    if (j.kind === 'fell') { const t = treeOf(j); return t && t.st === 'up' ? j : null; }
    if (j.kind === 'limb' || j.kind === 'saw') { const t = treeOf(j); if (!t || t.st !== 'down') return null; const n = lying(t); return n.kind === j.kind ? j : n; }
    if (j.kind === 'stack') return B.air || W.fireKg(s.wood.fire) > 0 && W.kilnRoom(s) > 0 ? j : null;
    const w = s.wood, k = w.cut ? 'buck' : w.on || w.bolts.length ? 'split' : w.logs.length ? 'buck' : null; return !k ? null : k === j.kind ? j : yard(k);
  }
  /** 일하는 자리 */
  function stance(s, j) {
    const t = j.id != null ? treeOf(j) : null; if (j.kind === 'fell') { const deep = t.notch < 0 ? 0 : FO.notchDepth(t) >= FOREST.notchMin * t.dia ? 2 : 1; if (j.deep !== deep) { const side = S.fellSide(s, t); j.deep = deep; j.side = deep === 1 ? null : side; } return S.fellStance(s, t, j.side); }
    return j.kind === 'limb' ? S.limbStance(s, t) : j.kind === 'saw' ? S.sawStance(s, t) : j.kind === 'stack' ? W.YARD_AT[B.air ? 'stack' : 'arm'] : W.YARD_AT[j.kind] || null;
  }
  /** 연장이 닿는 자리가 보이게 카메라가 옆으로 돌아 선다 (camera.js의 task): 비켜 선 각 · 내려보는 각 · 거리 */
  const SIDE = { fell: [1.0, 0.15, 2.3], limb: [0.95, 0.30, 2.5], saw: [1.0, 0.30, 2.1], buck: [0.95, 0.24, 2.2], split: [1.05, 0.22, 2.2] };
  function aside(j, at) {
    const V = SIDE[j.kind]; if (!V || !at) return; const t = j.id != null ? treeOf(j) : null, key = `${j.key}:${Math.round(at.face * 1.5)}`; if (task && task.key === key) return;
    task = { key, face: at.face, a: V[0], pitch: V[1], dist: V[2], away: j.kind === 'limb' || j.kind === 'saw' ? { x: Math.cos(t.dir), z: Math.sin(t.dir) } : null };
  }
  function approach(s, at, dt) {
    if (!at) return true; const p = s.player, x = p.x, z = p.z, d = Math.hypot(at.x - x, at.z - z); if (d < 0.03) { p.face = at.face; stuck = 0; way = {}; return true; }
    S.stepTo(s, at, dt, way);
    stuck = Math.hypot(p.x - x, p.z - z) < SPEED * dt * 0.2 ? stuck + dt : 0; if (stuck > 0.3) { p.face = at.face; return true; } return d < 0.1;
  }

  // ---- 누름·뗌 ----
  function lacks(s, j) {
    const no = (m) => { sfx.no(); toast(m, 2400); return true; };
    if (j.tool === 'axe' && !S.axeOf(s)) return no('도끼가 없다 · 브리타의 대장간에서 산다'); if (j.tool === 'saw' && !s.tools.saw) return no('톱이 없다 · 브리타의 대장간에서 산다');
    if (j.kind === 'build' && j.st.tool && !s.tools[j.st.tool]) return no(`${TOOLS[j.st.tool].name}가 있어야 한다 · 브리타의 대장간에서 산다`); return false;
  }
  const TIP = { fell: ['fell', '누르면 치켜들고 놓으면 내리친다 · 넘길 쪽에 홈을 낸 뒤 반대쪽으로 돌아가 벤다', 11], limb: ['limb', '밑동 쪽 가지부터 쳐 나간다', 6], saw: ['saw', '누르면 밀고 놓으면 당긴다', 7], buck: ['buck', '토막을 짧게 켠다 · 누르면 밀고 놓으면 당긴다', 7], split: ['split', '모탕에 세워 결 따라 쪼갠다', 6], stack: ['stack', '누르면 한 아름 안고 놓으면 쌓는다', 7], build: ['build', '누르면 들고 놓으면 내려놓는다', 7] };
  function down() {
    const s = get(), w = job && follow(s, job) || target(); if (!w) return false; if (lacks(s, w)) { job = null; return true; }
    if (!job || job.key !== w.key) { if (!job) Object.assign(B, R.newBeat(), { free: clock }); job = w; stuck = 0; } teach(...TIP[w.kind]); if (isSaw(w)) R.sawPress(saw); else R.press(B, clock); return true;
  }
  function up() { R.release(B); R.sawRelease(saw); }
  function stop() { job = null; pend = null; far = false; task = null; way = {}; Object.assign(B, R.newBeat(), { free: clock }); Object.assign(saw, R.newSaw()); }
  function why(r) {
    const m = { far: '조금 더 다가서자', tired: '기력이 없다 · 쉬었다 하자', noaxe: '도끼가 없다', nosaw: '톱이 없다', full: '가마가 다 찼다', lit: '불이 붙은 가마다' }[r.why]; if (m) { sfx.no(); toast(m); }
    if (r.why === 'mats') { sfx.no(); toast(`재료가 모자라다: ${Object.entries(r.miss).map(([k, n]) => `${MAT_NAME[k]} ${n}`).join(', ')}`, 3200); } stop();
  }
  function grew(r) { const s = get(); if (r.skillUp) toast(`${job && job.skill === 'carp' ? `목수 ${s.skills.carp.lv}레벨 · 손이 빨라졌다` : `벌목 ${s.skills.fell.lv}레벨 · 팔에 익었다`}`, 2200); onLevelUp(r.levelUp); }

  // ---- 한 번 치기 ----
  /** 연장을 내리친다: 날이 닿는 순간 f를 부른다 */
  const blow = (pt, o, f) => { sfx.heft(o.p); scene.chop(pt, 0xe8cf98, o.n, () => { R.landed(B, clock); f(); }, o); };
  function strike(j, q) {
    const s = get(), t = j.id != null ? treeOf(j) : null, k = q.run / BEAT.max;
    if (j.kind === 'fell') {
      const c = S.fellSwing(s, j.id, q.p, true); if (!c.ok) return why(c); const big = c.beat === 2 && q.p > 0.5;
      blow(scene.cutPoint(t, c.sector, c.beat), { p: q.p, n: Math.round((big ? 7 : 3) + q.p * 4 + k * 5), big: big ? 2 + Math.round(k * 4) : 0, dir: c.sector * Math.PI / 6, shake: (big ? 0.42 : 0.24) + k * 0.12, tree: t }, () => {
        const r = S.fellSwing(s, j.id, q.p, false, q.run); if (!r.ok) return; sfx.fell(q.p, r.beat, t.sp === 'oak', k); buzz(12 + 18 * q.p + (big ? 16 : 0), 0.25 + 0.3 * q.p + (big ? 0.2 : 0)); grew(r);
        const m = standing(t); if (!r.fall && m < 0.42) sfx.strain(1 - m / 0.42);
        if (r.fall) { sfx.creak(); save(); if (r.fall.toward) toast('우지끈 · 나무가 이쪽으로 기운다! 피해라!', 2600); else if (r.fall.clean) setTimeout(() => toast('찍은 홈 쪽으로 넘어간다', 1800), 300); else toast('홈 없이 베어 밑동이 쪼개지며 엉뚱한 쪽으로 넘어간다!', 2600); }
      });
    } else if (j.kind === 'limb') {
      const c = S.limbSwing(s, j.id, q.p, true); if (!c.ok) return why(c);
      blow(scene.limbPoint(t.id, c.k) || { x: c.at.x, y: 0.3, z: c.at.z }, { p: q.p, n: 3 + Math.round(q.p * 3), shake: 0.18 }, () => {
        const r = S.limbSwing(s, j.id, q.p); if (!r.ok) return; sfx.limb(q.p, r.cut, k); buzz(12 + 14 * q.p, 0.3); grew(r); if (r.cut && !r.left) { save(); toast('가지를 다 쳤다 · 톱으로 토막을 낸다', 2000); }
      });
    } else if (j.kind === 'split') {
      const c = W.splitSwing(s, q.p, true); if (!c.ok) return why(c); const through = (c.bolt.b || 0) + W.biteOf(s, c.bolt, q.p, q.run) >= 1;      // 쩍 갈라지는 도끼는 모탕까지 내려간다
      blow(scene.woodAt('split', through), { p: q.p, n: 2 + Math.round(q.p * 3), shake: 0.26 + k * 0.1 }, () => {
        const r = W.splitSwing(s, q.p, false, q.run); if (!r.ok) return; sfx.split(q.p, r.split, r.knot, k); buzz(r.split ? 34 : 20, r.split ? 0.65 : 0.4); grew(r); if (r.done) { save(); if (!s.wood.bolts.length && !s.wood.cut && !s.wood.logs.length) toast(`다 쪼갰다 · 장작 ${W.fireKg(s.wood.fire)}kg`, 2400); }
      });
    } else if (j.kind === 'stack') sfx.armful();
    else {
      const st = j.st, c = S.buildWork(s, j.i, q.p, true); if (!c.ok) return why(c); const sp = S.houseSpots(s)[j.i] || HOUSE, amt = Math.min(1, q.p * 1.05) * S.runK(q.run), done = () => { const r = S.buildWork(s, j.i, amt); if (r.ok) built(r); };
      if (st.key === 'level') { sfx.heft(q.p); scene.chop({ x: sp.x, y: 0.03, z: sp.z }, 0x8a7458, 6, () => { R.landed(B, clock); sfx.ram(); buzz(24, 0.5); scene.dust(sp.x, sp.z, 0x8a7458, 5); done(); }, { shake: 0.3 }); }
      else if (st.key === 'hew') blow({ x: sp.x, y: 0.35, z: sp.z }, { p: q.p, n: 6 + Math.round(k * 5), shake: 0.2 }, () => { sfx.hew(q.p); buzz(14, 0.35); done(); });
      else { const over = LAY[st.key]; pend = { t: over === 'lift' ? 0.26 : 0.2, T: over === 'lift' ? 0.26 : 0.2, f: () => { R.landed(B, clock); if (over === 'lift') { st.key === 'base' ? sfx.set() : sfx.thud(); buzz(26, 0.5); scene.dust(sp.x, sp.z, 0x8a7a60, 5); } else if (over === 'over') { sfx.thatch(); scene.dust(sp.x, sp.z, 0xd8c080, 5, 'straw'); } else { sfx.mud(); scene.dust(sp.x, sp.z, 0x7a5e42, 5, 'soil'); } done(); } }; }
    }
  }
  function built(r) {
    const s = get(); grew(r);
    if (r.houseDone) { sfx.gem(); toast('집이 다 지어졌다!', 3600); save(); } else if (r.stageDone) { sfx.ok(); toast(`${HOUSE.stages.find((q) => q.key === r.stageDone).name} 끝 → 다음: ${S.houseStage(s).name}`, 3200); save(); } else if (r.spotDone) sfx.ok();
  }

  // ---- 켜기 ----
  function drag(j, dt) {
    const s = get(), T = R.armT(s.skills.fell.lv, BEAT.haul), m = R.sawStep(saw, dt, T), buck = j.kind === 'buck'; if (m.turn) { const c = buck ? W.buckNow(s) : S.sawSpot(s, treeOf(j)); sfx.stroke(m.turn > 0, c ? c.prog / c.need : 0, saw.run / BEAT.max); if (m.turn > 0) buzz(7, 0.14); } if (m.q <= 0) return;
    const r = buck ? W.buckStroke(s, m.q, saw.run) : S.sawStroke(s, j.id, m.q, saw.run); if (!r.ok) return why(r); grew(r); const f = r.prog / r.need;
    if (f > 0.78 && (grunt -= dt) <= 0) { grunt = 0.5; sfx.strain(f - 0.5); }      // 다 켜 갈 즈음 결이 우지직거린다
    if (r.log || r.bolt) { saw.u = 0; saw.dir = 0; saw.want = saw.want || saw.held; sfx.dropLog(r.log ? r.log.kg : 24); buzz(46, 0.6); scene.rig.shake = Math.max(scene.rig.shake || 0, r.log ? 0.5 : 0.22); }
    if (r.log) { const L = r.log; toast(`${TREES[L.sp].name} 토막 ${Math.round(L.dia * 100)}cm · ${L.kg}kg · ${FO.logValue(L)}실버어치${L.split ? ' (밑동이 쪼개져 값이 적다)' : ''}`, 2600); teach('log', '토막은 썰매에 싣는다 · 장작터에서 쪼개거나 돌프의 마당에 판다', 8); save(); }
    else if (r.done) save();
  }

  // ---- 매 순간 ----
  function tick(dt, moving) {
    clock += dt; const s = get(); if (job && (moving || s.dig || s.where !== 'village' || S.atWork(s))) stop();
    if (pend && (pend.t -= dt) <= 0) { const f = pend.f; pend = null; f(); }
    if (job && !B.air) { const n = follow(s, job); if (!n) stop(); else if (n !== job) { if (lacks(s, n)) stop(); else { if (isSaw(n) !== isSaw(job)) { const h = isSaw(job) ? saw.held : B.down != null && !B.rel; Object.assign(B, R.newBeat(), { free: clock, run: B.run }); Object.assign(saw, R.newSaw()); if (h && isSaw(n)) R.sawPress(saw); else if (h) R.press(B, clock); } job = n; stuck = 0; teach(...TIP[n.kind]); } } }
    if (job) {
      const j = job; if (j.kind === 'build') { const sp = S.houseSpots(s)[j.i]; if (sp && Math.hypot(sp.x - s.player.x, sp.z - s.player.z) > 0.05) s.player.face = Math.atan2(sp.x - s.player.x, sp.z - s.player.z); }
      const at = stance(s, j); far = !approach(s, at, dt); aside(j, at);
      if (isSaw(j)) { if (!far) drag(j, dt); }
      else {
        if (far && !B.air) R.wait(B, clock);
        if (j.kind === 'stack' && B.air && !far && !pend) pend = { t: 0.24, T: 0.24, f: () => { R.landed(B, clock, 0.05); const r = W.stack(s); if (!r.ok) return why(r); sfx.stack(); buzz(18, 0.35); if (!r.left || W.kilnRoom(s) <= 0) { toast(`가마에 장작 ${r.total}kg을 쌓았다 · 불을 지피자`, 2600); save(); } } };
        const q = R.swing(B, clock, R.armT(s.skills[j.skill].lv)); if (q) strike(j, q);
      }
      if (job && (isSaw(job) ? !saw.dir && !saw.held && saw.still > 1.6 : R.resting(B, clock) > 1.6) && !far) stop();
    }
    scene.rig.task = job ? task : null; meter();
  }

  // 화면 아래: 하는 일과 얼마나 했나 (실처럼 가는 막대 하나)
  let shown = false;
  function meter() {
    if (!job) { if (shown) { el.work.hidden = true; shown = false; document.body.classList.remove('working'); } return; } if (!shown) { document.body.classList.add('working'); el.work.hidden = false; shown = true; }
    const s = get(), j = job; let name = label(j), sub = '', f = 0;
    if (j.kind === 'fell') { const t = treeOf(j), need = FOREST.notchMin * t.dia, n = FO.notchDepth(t), i = FO.sectorOf(t, s.player.x, s.player.z), m = standing(t), back = t.notch >= 0 && FO.angDiff(i, t.notch) >= 3; sub = back ? (n < need ? '홈이 얕다' : '베어 들어간다') : n >= need ? '홈이 알맞다 · 반대쪽으로' : '홈 내기'; f = back ? clamp((1 - m) / (1 - FOREST.hinge), 0, 1) : clamp(n / need, 0, 1); }
    else if (j.kind === 'limb') { const t = treeOf(j), n = FO.LIMBS[t.sp]; sub = `${Math.min(n, (t.limb || 0) + 1)} / ${n}`; f = (t.limb || 0) / n; }
    else if (j.kind === 'saw') { const c = S.sawSpot(s, treeOf(j)); if (c) { sub = `${c.k + 1} / ${c.n} 토막`; f = c.prog / c.need; } }
    else if (j.kind === 'buck') { const c = W.buckNow(s); if (c) { sub = `${c.n + 1} / ${c.of}`; f = c.prog / c.need; } }
    else if (j.kind === 'split') { const b = W.boltNow(s); sub = `남은 도막 ${s.wood.bolts.length + (s.wood.on ? 1 : 0)}`; f = b ? ((b.n || 0) + Math.min(1, b.b || 0)) / W.splitsOf(b) : 1; }
    else if (j.kind === 'stack') { const k = s.kiln ? s.kiln.kg : 0; sub = `${Math.round(k)}kg`; f = clamp(k / (k + W.fireKg(s.wood.fire) || 1), 0, 1); }
    else { const sp = S.houseSpots(s)[j.i], st = S.houseStage(s); if (sp && st) f = sp.prog / st.work; }
    el.wname.textContent = name; el.wsub.textContent = sub; el.wfill.style.width = `${Math.round(clamp(f, 0, 1) * 100)}%`;
  }

  // 장면에 넘길 손 연장·자세
  const hand = (e, y, z, w = 0.17) => ({ l: [e * w, y, z], fist: 0.45, fast: 22, f: [-e * 0.25, -0.1, 0.95], z: [0, 0.9, 0.2] }), both = (y, z, w) => ({ right: hand(-1, y, z, w), left: hand(1, y, z, w) });
  function act() {
    const s = get(), j = job || target(); if (!j) return null; const t = j.id != null ? treeOf(j) : null; let way = null; if (j.kind === 'fell' && t) way = `axe${FO.beatOf(t, FO.sectorOf(t, s.player.x, s.player.z))}`; else if (j.kind === 'limb') way = 'axe0'; else if (j.kind === 'split') way = 'split';
    const base = { kind: null, tool: j.tool, way }; if (!job) return base; const lift = R.armT(s.skills[j.skill].lv), p = B.air ? 1 : R.power(B, clock, lift), dn = pend ? 1 - pend.t / pend.T : 0;
    if (isSaw(j)) return far ? base : { kind: 'saw', tool: 'saw', u: saw.u / 2, stand: j.kind === 'buck', at: j.kind === 'buck' ? scene.woodAt('buck') : scene.sawPoint(j.id) };
    if (j.kind === 'stack') { const air = B.air, bend = air ? (pend ? Math.sin(Math.PI / 2 * dn) : 0) : p > 0 ? 1 - Math.abs(2 * p - 1) : 0; return { kind: 'gather', tool: null, load: air || p > 0.5 ? 1 : 0, body: { clip: 'idle', t: 0.4, lean: 0.10 + bend * 0.95, nod: 0.25, y: 0, k: 14 }, ...both(lerp(air || p > 0.5 ? 1.02 : 0.96, 0.52, bend), lerp(0.36, 0.56, bend), 0.19) }; }
    if (j.kind === 'build' && LAY[j.st.key]) { const m = LAY[j.st.key], h = pend ? 1 - dn : B.air ? 0 : p; if (m === 'lift') return { kind: 'heave', tool: 'none', hold: true, p: h, strain: 0.2 * h }; const y = m === 'over' ? lerp(0.95, 1.78, h) : lerp(0.50, 1.05, h), z = pend ? lerp(0.40, 0.62, dn) : 0.40; return { kind: 'gather', tool: null, body: { clip: 'idle', t: 0.4, lean: m === 'over' ? 0.05 : lerp(0.6, 0.12, h), nod: m === 'over' ? -0.3 * h : 0.2, y: 0, k: 14 }, ...both(y, z, 0.16) }; }
    return { ...base, kind: 'ready', p: B.air ? 0 : p };
  }
  return { target, label, icon, down, up, tick, act, get busy() { return !!job; }, get kind() { return job ? job.kind : null; }, get now() { return job; }, cancel: stop, _b: B, _w: saw };
}
