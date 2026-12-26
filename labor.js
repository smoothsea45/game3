// 의식주 — 숲·집터 몸일: 도끼질·톱질·집 짓기 (Space·⛏ 버튼 하나로)
// 일마다 손맛이 다르다:
//   도끼질(fell)·자귀질(swing) = 누르고 있다가(치켜들기) 놓으면 내려친다. 자귀는 알맞은 힘이 따로 있다
//   톱질·달구질·이엉·흙(rhythm) = 박자 맞춰 누른다. 서두르거나 늘어지면 헛일(기력만 든다)
//   돌·기둥 들기(heave) = 누르고 버틴다. 들리면 조금씩 자리를 잡지만 너무 오래 버티면 힘이 풀려 놓친다
import * as S from './sim.mjs';
import { TREES, HOUSE, TOOLS } from './data.mjs';
import { MAT_NAME } from './house.mjs';

const nowS = () => performance.now() / 1000;
// 박자(초): 한 번 밀고 당기기·내리찧기에 걸리는 알맞은 사이 (확실하지 않음: 손톱질 분당 40~60번 정도로 잡았다)
const BEAT = { saw: 0.9, level: 1.3, roof: 1.1, wall: 1.0 };
const SWEET = [0.65, 0.9];   // 자귀: 너무 약하면 안 먹고 너무 세면 결을 뜯는다
const LIFT_T = 1.0, PUSH_T = 0.45, STRAIN_T = 2.6;
const TOOL = { level: 'tamp', hew: 'adze' };

export function createLabor({ get, scene, sfx, toast, onLevelUp, save, floatText, teach, el }) {
  let job = null;       // 누르고 있는 일
  let beat = null;      // 박자 일: { key, at, T, zone }

  // 지금 Space로 할 일: 집 짓는 자리 > 톱질 자리 > 선 나무
  function target() {
    const s = get();
    if (s.where !== 'village' || s.dig) return null;
    if (S.atWork(s)) return null;   // 대장간 일은 forge.js
    const sp = S.nearSpot(s);
    if (sp) { const st = S.houseStage(s); return { kind: 'build', how: st.how, i: sp.i, st, key: `b${s.house.stage}:${sp.i}`, tool: TOOL[st.key] || 'none' }; }
    const f = S.nearFallen(s);
    if (f) return { kind: 'saw', how: 'rhythm', id: f.id, key: `s${f.id}:${f.next}`, tool: 'saw' };
    const t = S.nearTree(s);
    if (t) return { kind: 'fell', how: 'charge', id: t.id, key: `f${t.id}`, tool: 'axe' };
    return null;
  }
  const label = (w) => (!w ? '' : w.kind === 'build' ? w.st.verb : w.kind === 'saw' ? '톱질' : '도끼질');
  const icon = (w) => (!w ? '⛏' : w.kind === 'fell' ? '🪓' : w.kind === 'saw' ? '🪚' : w.how === 'heave' ? '💪' : w.tool === 'adze' ? '🪓' : '🔨');

  function face(x, z) { const p = get().player; p.face = Math.atan2(x - p.x, z - p.z); }

  // ---- 누름·뗌 ----
  function down() {
    const s = get(), w = target();
    if (!w) return false;
    if (w.kind === 'fell') {
      if (!S.axeOf(s)) { sfx.no(); toast('도끼가 없다 — 마을 대장간에서 산다', 2400); return true; }
      teach('fell', '넘길 쪽을 먼저 찍어 홈을 낸다 · 반대편으로 돌아가 베면 홈 쪽으로 넘어간다', 10000);
      job = { ...w, t0: nowS() + Math.max(0, s.player.cool) };
      return true;
    }
    if (w.kind === 'saw' && !s.tools.saw) { sfx.no(); toast('톱이 없다 — 대장간에서 산다', 2400); return true; }
    if (w.kind === 'build' && w.st.tool && !s.tools[w.st.tool]) { sfx.no(); toast(`${TOOLS[w.st.tool].name}가 있어야 한다 — 대장간에서 산다`, 2400); return true; }
    if (w.how === 'rhythm') { rhythmPress(w); return true; }
    if (w.how === 'swing') { teach('hew', '누르고 있다가 밝은 칸에서 뗀다 · 세면 결을 뜯는다'); job = { ...w, t0: nowS() + Math.max(0, s.player.cool) }; return true; }
    if (w.how === 'heave') {
      teach('heave', '누르고 버티면 들린다 · 붉은 막대가 차기 전에 떼고 숨을 고른다', 8000);
      job = { ...w, t0: nowS(), next: 0, strain: 0 };
      return true;
    }
    return false;
  }
  function up() {
    const j = job;
    job = null;
    if (!j) return;
    if (j.kind === 'fell') fell(j, power(j));
    else if (j.how === 'swing') hew(j, power(j));
  }
  const power = (j) => Math.min(1, 0.08 + Math.max(0, nowS() - j.t0) / 0.85);

  function why(r) {
    const m = { far: '조금 더 다가서자', tired: '기력이 없다 — 쉬었다 하자', noaxe: '도끼가 없다', nosaw: '톱이 없다' }[r.why];
    if (m) { sfx.no(); toast(m); }
    if (r.why === 'mats') { sfx.no(); toast(`재료가 모자라다: ${Object.entries(r.miss).map(([k, n]) => `${MAT_NAME[k]} ${n}`).join(', ')}`, 3200); }
  }

  // ---- 도끼질 ----
  function fell(j, p) {
    const s = get(), t = S.treeById(s, j.id);
    if (!t || scene.hero.busy) return;
    const c = S.fellSwing(s, j.id, p, true);
    if (!c.ok) { if (c.why === 'cool') setTimeout(() => { if (!job) fell(j, p); }, Math.max(0, s.player.cool) * 1000 + 20); else why(c); return; }
    face(t.x, t.z);
    // 날이 닿는 순간에 깎인다
    scene.chop(scene.cutPoint(t, c.sector), 0xe8cf98, 4 + Math.round(p * 7), () => {
      const r = S.fellSwing(s, j.id, p);
      if (!r.ok) return;
      sfx.chop(p, t.sp === 'oak');
      if (r.skillUp) toast(`벌목 ${s.skills.fell.lv}레벨 — 도끼가 더 깊이 먹힌다`, 2200);
      onLevelUp(r.levelUp);
      if (r.fall) {
        sfx.creak();
        if (r.fall.toward) toast('우지끈 — 나무가 이쪽으로 기운다! 피해라!', 2600);
        else if (r.fall.clean) setTimeout(() => toast('찍은 홈 쪽으로 넘어간다', 1800), 300);
        else toast('홈 없이 베어 밑동이 쪼개지며 엉뚱한 쪽으로 넘어간다!', 2600);
      }
    });
  }

  // ---- 자귀질 ----
  function hew(j, p) {
    const s = get();
    const q = p < SWEET[0] ? Math.max(0.15, (p / SWEET[0]) * 0.75) : p <= SWEET[1] ? 1 : Math.max(0.1, 1 - (p - SWEET[1]) * 7);
    if (scene.hero.busy) return;
    const c = S.buildWork(s, j.i, q, true);
    if (!c.ok) { why(c); return; }
    const sp = S.houseSpots(s)[j.i] || HOUSE;
    face(sp.x, sp.z);
    scene.chop({ x: sp.x, y: 0.35, z: sp.z }, 0xead6a8, q >= 1 ? 9 : 4, () => {
      const r = S.buildWork(s, j.i, q);
      if (!r.ok) return;
      s.player.cool = 0.4;
      sfx.hew(p);
      if (q < 0.5) floatText(p < SWEET[0] ? '약하다' : '결이 뜯겼다', sp.x, sp.z, '#ff9070');
      built(r);
    });
  }

  // ---- 박자 일 (톱질·달구질·이엉·흙벽) ----
  function rhythmPress(w) {
    const s = get(), now = nowS();
    const skill = w.kind === 'saw' ? 'fell' : 'carp';
    const T = w.kind === 'saw' ? BEAT.saw : BEAT[w.st.key], zone = S.skillOf(s, skill).zone;
    let q;
    if (!beat || beat.key !== w.key || now - beat.at > T * 2.2) q = 0.6;   // 첫 번은 자리 잡기
    else {
      const e = Math.abs(now - beat.at - T);
      q = e <= zone ? 1 - (0.25 * e) / zone : Math.max(0.1, 0.75 - (e - zone) * 2.2);
    }
    if (w.kind === 'saw') teach('saw', '막대가 밝은 칸에 들 때마다 누른다 · 서두르면 톱이 낀다', 8000);
    else teach('rhythm', '막대가 밝은 칸에 들 때마다 누른다', 6000);
    beat = { key: w.key, at: now, T, zone, kind: w.kind, tool: w.tool, q, id: w.id };
    if (w.kind === 'saw') {
      const sp0 = S.sawSpot(s, S.treeById(s, w.id)) || s.player, r = S.sawStroke(s, w.id, q);
      if (!r.ok) { beat = null; why(r); return; }
      beat.stand = S.sawStance(s, r.tree);
      sfx.saw(q);
      if (q < 0.5) floatText('톱이 낀다', s.player.x, s.player.z, '#ff9070');
      if (r.log) {
        scene.dust(sp0.x, sp0.z, 0x8a7a5c, 5); scene.dust(sp0.x, sp0.z, 0xc8a06a, 6, 'chip');
        sfx.thud();
        toast(`${TREES[r.log.sp].name} 토막 ${r.log.dia * 100 | 0}cm · ${r.log.kg}kg${r.log.split ? ' (밑동이 쪼개져 값이 적다)' : ''}${r.done ? ' — 다 켰다' : ''}`, 2400);
        teach('log', '토막은 썰매에 싣는다 · 끌고 가 숯가마·집터·돌프의 마당에 부린다', 8000);
        beat = null;
        save();
      }
      if (r.skillUp) toast(`벌목 ${s.skills.fell.lv}레벨 — 톱이 잘 나간다`, 2200);
      onLevelUp(r.levelUp);
      return;
    }
    const r = S.buildWork(s, w.i, q);
    if (!r.ok) { beat = null; why(r); return; }
    const sp = S.houseSpots(s)[w.i] || HOUSE;
    face(sp.x, sp.z);
    if (w.st.key === 'level') scene.chop({ x: sp.x, y: 0.03, z: sp.z }, 0x8a7458, 6, () => { sfx.ram(); scene.dust(sp.x, sp.z, 0x8a7458, 5); });
    else { scene.interact(); scene.dust(sp.x, sp.z, w.st.key === 'roof' ? 0xd8c080 : 0x7a5e42, 5, w.st.key === 'roof' ? 'straw' : 'soil'); w.st.key === 'roof' ? sfx.thatch() : sfx.mud(); }
    if (q < 0.5) floatText('박자가 어긋났다', sp.x, sp.z, '#ff9070');
    built(r);
  }

  function built(r) {
    const s = get();
    if (r.skillUp) toast(`목수 ${s.skills.carp.lv}레벨 — 손이 빨라졌다`, 2200);
    onLevelUp(r.levelUp);
    if (r.houseDone) { sfx.gem(); toast('집이 다 지어졌다!', 3600); beat = null; save(); }
    else if (r.stageDone) { sfx.ok(); toast(`${HOUSE.stages.find((q) => q.key === r.stageDone).name} 끝 → 다음: ${S.houseStage(s).name}`, 3200); beat = null; save(); }
    else if (r.spotDone) sfx.ok();
  }

  // ---- 매 프레임: 들기·화면 막대·자세 ----
  function tick(dt, moving) {
    const s = get(), now = nowS();
    if (job && (moving || s.dig || s.where !== 'village')) job = null;
    if (job && job.how === 'heave') {
      const p = Math.min(1, (now - job.t0) / LIFT_T);
      const sp = S.houseSpots(s)[job.i];
      if (sp) face(sp.x, sp.z);
      if (p >= 0.6) {
        job.strain += dt / STRAIN_T;
        job.next -= dt;
        if (job.next <= 0) {
          job.next = PUSH_T;
          const r = S.buildWork(s, job.i, 1);
          if (!r.ok) { why(r); job = null; }
          else { if (sp) scene.dust(sp.x, sp.z, 0x8a7a60, 3); job.st && job.st.key === 'base' ? sfx.drag() : sfx.creak(); built(r); if (r.spotDone || r.stageDone) job = null; }
        }
        if (job && job.strain >= 1) {
          S.buildSlip(s, job.i);
          sfx.thud(); sfx.no();
          if (sp) scene.dust(sp.x, sp.z, 0x8a7a60, 12);
          toast('힘이 풀려 놓쳤다 — 맞춰 둔 게 조금 틀어졌다', 2400);
          job = null;
        }
      }
    }
    if (beat && (moving || now - beat.at > beat.T * 2.2)) beat = null;
    if (beat && beat.stand) S.stepTo(s, beat.stand, dt);      // 톱 자국 옆에 줄기와 직각으로 선다
    meter(now);
  }

  // 화면 아래 일 막대: 힘·박자·버팀
  let shown = false;
  function meter(now) {
    const w = job || beat;
    const box = el.work;
    if (!w) { if (shown) { box.hidden = true; shown = false; document.body.classList.remove('working'); } return; }
    if (!shown) document.body.classList.add('working');
    shown = true;
    box.hidden = false;
    let fill = 0, zone = null, needle = null, name = '', sub = '', danger = false;
    if (job && (job.kind === 'fell' || job.how === 'swing')) {
      fill = power(job);
      name = job.kind === 'fell' ? '도끼 치켜들기' : '자귀 치켜들기';
      if (job.how === 'swing') zone = SWEET;
      sub = '떼면 내려친다';
    } else if (job && job.how === 'heave') {
      fill = Math.min(1, (now - job.t0) / LIFT_T);
      needle = null;
      danger = job.strain;
      name = fill < 0.6 ? '들어 올리는 중…' : '버티며 자리 잡는 중';
      sub = job.strain > 0.7 ? '힘이 풀린다 — 떼자!' : '';
    } else if (beat) {
      const span = beat.T * 1.7, x = (now - beat.at) / span;
      needle = Math.min(1, x);
      zone = [(beat.T - beat.zone) / span, (beat.T + beat.zone) / span];
      name = beat.kind === 'saw' ? '톱질' : '박자';
      sub = beat.q >= 0.9 ? '좋다' : beat.q < 0.5 ? '어긋났다' : '';
    }
    const s = get();
    if (beat && beat.kind === 'saw') {
      const t = S.nearFallen(s), sp = t && S.sawSpot(s, t);
      if (sp) name = `톱질 ${sp.k + 1}/${sp.n}토막 · ${Math.min(100, Math.round((sp.prog / sp.need) * 100))}%`;
    } else if ((job && job.kind === 'build') || (beat && beat.kind === 'build')) {
      const st = S.houseStage(s), i = (job || target() || {}).i, sp = i != null && S.houseSpots(s)[i];
      if (st && sp) name = `${st.verb} · ${Math.round((sp.prog / st.work) * 100)}%`;
    }
    el.wname.textContent = name;
    el.wsub.textContent = sub;
    el.wfill.style.width = `${Math.round(fill * 100)}%`;
    el.wfill.style.display = needle == null ? '' : 'none';
    el.wzone.style.display = zone ? '' : 'none';
    if (zone) { el.wzone.style.left = `${zone[0] * 100}%`; el.wzone.style.width = `${(zone[1] - zone[0]) * 100}%`; }
    el.wneedle.style.display = needle == null ? 'none' : '';
    if (needle != null) el.wneedle.style.left = `${needle * 100}%`;
    el.wstrain.style.width = `${Math.round(Math.min(1, danger || 0) * 100)}%`;
  }

  // 장면에 넘길 손 연장·자세
  function act() {
    const now = nowS();
    const w = job || beat || target();
    if (!w) return null;
    const tool = w.tool || 'none';
    if (job && job.how === 'heave') return { kind: 'heave', tool, hold: true, p: Math.min(1, (now - job.t0) / LIFT_T), strain: job.strain };
    if (job) return { kind: 'ready', tool, p: power(job) };
    if (beat && beat.kind === 'saw') return { kind: 'saw', tool, u: Math.min(1, (now - beat.at) / 0.62), at: scene.sawPoint(beat.id) };
    if (beat && tool === 'tamp') return { kind: 'ready', tool, p: Math.min(1, Math.max(0, now - beat.at - 0.3) * 2.4) };   // 다시 들어 올려 다음 박자를 기다린다
    return { kind: null, tool };
  }

  return { target, label, icon, down, up, tick, act, get busy() { return !!(job || beat); }, cancel() { job = null; beat = null; } };
}
