// 의식주 — 대장간 일(쇠부리·벼리기·붓기·보석 갈기) 화면과 손맛. 규칙은 sim.mjs(workPress·workRelease·workTick)와 craft.mjs, 여기는 누름·소리·불똥만
// 누름: 풀무질 = 누르면 밀고 놓으면 들린다(톱질과 같다), 나머지(불 지피기·더 넣기·쇠똥 빼기·꺼내기·망치질·담금질) = 한 번 누르기
// 쇠부리도 벼리기도 열 막대가 없다: 불길의 높이와 빛깔, 풀무 소리로 읽는다
// 벼리기는 가까이 보기(smithface.js): 막대·끌기로 쇠(화덕)·망치(모루) 자리를 옮기고, 뒤집기·화덕↔모루 버튼이 따로 있다. 열 막대 없이 쇠 빛깔을 본다
// 붓기·갈기도 가까이 본다(craftkit.js): 붓기는 꾹 누르고 있으면 기울고, 갈기는 누르면 밀고 놓으면 당긴다. 돌이 마르면 물 축이기 버튼
import * as S from './sim.mjs';
import { wetStone, scorched } from './craft.mjs';
import { SMITHY, METALS, RECIPES, FORGE, QUALITY, metalText } from './data.mjs';
import { ic, gl } from './ui.js';

const VERB = { cold: '불 지피기', burn: '풀무질', heat: '풀무질', charge: '숯·광석 넣기', slag: '쇠똥 빼기', pull: '꺼내기', strike: '망치질', quench: '담금질',
  melt: '풀무질', skim: '찌꺼기 걷기', pour: '붓기', cool: '기다리기', break: '거푸집 깨기', rough: '거칠게 갈기', fine: '곱게 갈기', polish: '윤내기', set: '눌러 물리기' };
const ICON = { cold: 'fire', burn: 'fire', heat: 'fire', charge: 'charcoal', slag: 'pick3', pull: 'pick3', strike: 'hammer', quench: 'anvil', melt: 'fire', skim: 'ladle', pour: 'mould', cool: 'mould', break: 'hammer', rough: 'lap', fine: 'lap', polish: 'lap' };
// 가마 앞에서 단계마다 하는 몸짓(stoke.js)과 손에 드는 연장. 누르기 전부터 쥐고 선다
const HAND = { cold: 'light', burn: 'pump', charge: 'charge', slag: 'slag', pull: 'pull' }, TOOL = { light: 'brand', charge: 'shovel', slag: 'poker', pull: 'ltongs' };

export function createForge({ get, scene, sfx, toast, onLevelUp, save, floatText, el, onDrop }) {
  let smith = false, linger = null, spark = 0, note = '', noteT = 0, shown = false, sureT = 0, pourT = 0;
  function quit() {
    if (!S.leaveWork(get()).ok) return;
    toast('하던 일은 그대로 있다 — 돌아와 이어 하자', 2400);
    save();
  }
  el.fquit.onclick = quit;
  // 버리기: 두 번 눌러야 버린다
  el.fdrop.onclick = () => { if (sureT > 0) { sureT = 0; onDrop(); } else { sureT = 3; sfx.no(); } };
  const active = () => S.atWork(get());
  const say = (t, sec = 1.1) => { note = t; noteT = sec; };
  const smithing = () => active() && get().work.kind !== 'smelt', hammering = () => active() && get().work.kind === 'forge';      // 가까이 보는 일(벼리기·붓기·갈기) / 그 가운데 자리를 겨누는 일(벼리기)
  const verb = () => (!active() ? '' : hammering() && get().work.stage === 'strike' && S.forgeCold(get().work) ? '화덕으로' : VERB[get().work.stage]);
  const icon = () => { const w = get().work; return ic(ICON[w.stage] || 'g_' + (RECIPES[w.key].base || w.key)); };      // 물리기는 바탕 반지 그림
  const hold = () => get().work.stage === 'pour';      // 꾹 누르고 있어야 하는 일
  const pumping = (w) => ['burn', 'heat', 'melt'].includes(w.stage);

  function done(r) {
    const s = get();
    if (r.skillUp) toast(`대장일 ${s.skills.smith.lv}레벨`, 2000);
    onLevelUp(r.levelUp);
    if (r.did === 'pull') {
      linger = { t: 2, x: s.player.x, z: s.player.z };
      toast(`${METALS[r.metal].name} ${metalText(r.metal, r.kg)}을 꺼냈다${r.lost > 0 ? ` (${metalText(r.metal, r.lost)} 탔다)` : ' — 하나도 안 태웠다!'}`, 3200);
    } else if (r.done) {
      const R = RECIPES[r.done];
      if (r.done === 'bell') setTimeout(() => sfx.bell(), 600); else sfx.gem();
      toast(`${QUALITY[r.q].name} ${R.name} 완성${R.gives ? ' — 바로 쓴다' : ` (💰${Math.round(R.sell * QUALITY[r.q].k)})`}`, 3600);
    }
    save();
  }
  function down() {
    const s = get();
    if (!s.work || !active()) return false;
    const r = S.workPress(s), H = SMITHY.hearth;
    if (!r.ok) { if (r.why === 'tired') { sfx.no(); toast('기력이 없다 — 쉬었다 하자. 하던 일은 그대로 있다'); } return true; }
    if (s.work && s.work.kind === 'smelt') return true;      // 쇠부리: 몸이 먼저 움직이고, 일은 그다음에 된다 (events의 workHand)
    if (r.did === 'light') { sfx.kindle(); scene.interact(); scene.sparks(H.x, 0.85, H.z, 0xffa040, 26, 0.8); say('불이 붙었다'); save(); }
    else if (r.did === 'back') { sfx.iron(); say('굳었다 — 다시 달구자', 1.4); }
    else if (r.did === 'strike') {
      const dull = r.cold || r.flat || r.same;
      scene.smithHit(r);
      setTimeout(() => { sfx.anvil(r.good ? 0.85 + r.run * 0.03 : 0.6, r.T, dull); if (r.good && navigator.vibrate) navigator.vibrate(14 + r.run * 3); }, 55);
      if (r.cold) say('여긴 굳었다'); else if (r.flat) say('여긴 다 폈다 — 옆으로'); else if (r.same) say('같은 자리다 — 옮겨 치자'); else if (r.run >= 3) say('가락이 붙었다!', 0.8); else if (r.good) noteT = 0;
      if (r.sideDone) say('이쪽은 됐다 — 뒤집자!', 1.6);
      if (r.shaped) sfx.ok();
      if (r.done) { scene.smithEnd(); done(r); } else if (r.skillUp) toast(`대장일 ${s.skills.smith.lv}레벨`, 2000);
      return true;
    } else if (r.did === 'skim') sfx.dross();
    else if (r.did === 'crack' || r.did === 'open') { scene.smithHit(r); setTimeout(() => { sfx.clay(r.did === 'open'); if (navigator.vibrate) navigator.vibrate(r.did === 'open' ? 26 : 14); }, 58); }
    else if (r.did === 'press' || r.did === 'set') { sfx.press(); if (navigator.vibrate) navigator.vibrate(10); } else if (r.did === 'quench') {
      sfx.steam(); scene.smithQuench();
      if (!r.quench) floatText('빛깔이 안 맞았다', s.player.x, s.player.z, '#ffb080');
    }
    if (r.done) done(r);
    return true;
  }
  /** 가마 앞 손일이 막 된 순간: 불이 옮는다·숯이 쏟아진다·쇠똥 길이 뚫린다·집게가 쇳덩이를 문다 */
  function handDone(k) {
    const w = get().work, at = scene.furnaceAt(); if (!w || !at) return; const M = at.mouth, R = at.rim;
    if (k === 'light') { sfx.kindle(); scene.sparks(M.x, M.y + 0.05, M.z, 0xffa040, 22, 0.6); say('불이 붙었다', 1.6); }
    else if (k === 'charge') { sfx.pour(); scene.sparks(R.x, R.y, R.z, 0xff8030, 26, 0.8); say('숯과 광석을 켜켜이 넣었다', 1.8); }
    else if (k === 'slag') { sfx.slag(); scene.sparks(M.x, M.y, M.z, 0xff9030, 34, 0.7); say('쇠똥이 흘러나온다', 1.8); }
    else if (k === 'pull') { sfx.bloom(w.out); scene.sparks(M.x, M.y + 0.05, M.z, 0xffb040, 30, 0.8); }
    if (k !== 'pull') save();
  }
  function up() {
    S.workRelease(get());
  }
  // 화덕 ↔ 모루, 뒤집기
  function carry() { const r = S.workCarry(get()); if (r.ok) { sfx.iron(); save(); } }
  function turn() { if (active() && get().work.kind === 'grind') { const r = wetStone(get()); if (r.ok) sfx.wetten(r.stage === 'polish'); return; } const r = S.workFlip(get()); if (r.ok) sfx.iron(); }
  // 막대를 쥔 채 다른 손가락으로 눌러도 되게 click이 아니라 pointerdown
  for (const [b, f] of [[el.smMove, carry], [el.smFlip, turn]]) b.addEventListener('pointerdown', (e) => { e.preventDefault(); f(); });
  function events(ev) {
    for (const e of ev) {
      if (e.type === 'workTired') { sfx.no(); toast('기력이 없다 — 쉬었다 하자. 하던 일은 그대로 있다'); }
      else if (e.type === 'bellows') {
        // 바람이 숯 사이로 들어가면 불이 으르렁댄다. 뚜껑이 들릴 때는 가죽이 숨을 들이켠다
        const w = get().work; if (!w || !active()) continue; const smelt = w.kind === 'smelt', T = smelt ? w.T : w.F, P = smelt ? SMITHY.furnace : SMITHY.hearth;
        if (e.push) { sfx.bellows(Math.max(0, T - 0.4)); spark = 0.1; if (T > 0.5) scene.sparks(P.x, smelt ? 1.02 : 0.55, P.z, T > 0.9 ? 0xfff0c0 : 0xff9040, 3 + Math.round(9 * (T - 0.5)), 0.7); } else sfx.inhale();
      }
      else if (e.type === 'workHand') handDone(e.k);
      else if (e.type === 'workDone') { if (e.r.done) scene.smithEnd(e.r.did === 'cast' ? 0.5 : 0.15); done(e.r); }
      else if (e.type === 'pour') { if (!e.on) say('끊겼다 — 굳기 전에 마저 붓자', 1.8); }
      else if (e.type === 'grind') { sfx.grind(e.push, e.stage, e.dry, e.run); if (e.push && !e.dry && e.run >= 3) say('가락이 붙었다!', 0.8); if (e.push && navigator.vibrate) navigator.vibrate(e.stage === 'rough' ? 12 : 7); }
      else if (e.type === 'workStage') {
        if (e.stage === 'pour') sfx.iron(); else if (e.stage === 'cool') sfx.steam(0.35); else if (['fine', 'polish', 'set'].includes(e.stage)) { sfx.put(true); save(); } else sfx.ok();
      }
    }
  }
  function tick(dt) {
    const s = get(), w = s.work, on = !!w && active(), look = !on && scene.smithShow;      // look = 다 된 것을 들여다보는 동안
    const sm = (on && w.kind !== 'smelt') || look;
    if (sm !== smith) { smith = sm; document.body.classList.toggle('smithing', sm); el.smPad.hidden = !sm; }
    if (on !== shown) { shown = on; el.forge.hidden = !on; sureT = 0; } document.body.classList.toggle('forging', on || look); document.body.classList.toggle('showing', look); document.body.classList.toggle('nostick', sm && !hammering());
    if (linger && ((linger.t -= dt) <= 0 || Math.hypot(s.player.x - linger.x, s.player.z - linger.z) > 0.35)) linger = null;      // 꺼낸 쇳덩이를 잠깐 본다 (걸으면 바로 풀린다)
    scene.focus((on && w.kind === 'smelt') || linger ? { x: SMITHY.furnace.x - 0.38, z: SMITHY.furnace.z + 0.5, yaw: 1.08, pitch: 0.2, y: 0.6, dist: 2.7 } : null);
    if (!on) return;
    noteT -= dt; sureT -= dt;
    el.fdrop.textContent = sureT > 0 ? '정말 버리기' : '버리기';
    el.fdrop.className = sureT > 0 ? 'sure' : '';
    const smelt = w.kind === 'smelt', P = smelt ? SMITHY.furnace : SMITHY.hearth;
    if (w.kind === 'cast' && w.run && (pourT -= dt) <= 0) { pourT = 1.15; sfx.melt(); } else if (!w.run) pourT = 0;
    if (w.on && !sm && (spark -= dt) <= 0) { spark = 0.16; scene.sparks(P.x, smelt ? 1.0 : 0.55, P.z, w.T > 0.95 ? 0xfff0c0 : 0xff9040, w.T > 1 ? 7 : 2, 0.6); }
    const st = w.stage;
    if (!smelt) return w.kind === 'forge' ? forgeUI(w, st) : craftUI(w, st);
    const band = S.smeltBand(w), hot = w.T > band[1], prog = w.prog / w.need;
    el.forge.className = `${hot ? 'hot' : ''} ${st}`;
    el.fname.textContent = METALS[w.metal].name;
    el.fpct.textContent = `${Math.round(prog * 100)}%`;
    el.fprog.style.width = `${prog * 100}%`;
    const guide = { cold: '가마에 불부터 지피자', burn: hot ? '흰 불길 — 쇳물이 탄다. 쉬자' : w.T > band[1] - 0.05 ? '한 박자 쉬자' : w.T >= band[0] ? (w.metal === 'iron' ? '좋다 — 쉬지 말고 고르게' : '좋다 — 이 빛깔로 천천히') : w.bel ? '불이 오른다…' : '누르고 떼고, 고르게 풀무질하자',
      charge: '불이 가라앉는다 — 더 넣자', slag: '쇠똥이 찼다 — 빼내자', pull: '다 녹았다 — 쇳덩이를 꺼내자' }[st];
    message(guide, !w.hand && (['charge', 'slag', 'pull'].includes(st) || hot));
  }
  function message(guide, urgent) {
    el.fmsg.textContent = noteT > 0 && !urgent ? note : guide;
    el.fmsg.classList.toggle('now', urgent);
  }
  /** 옆 단추의 그림과 글 (바뀔 때만 다시 그린다) */
  function face(b, k, html, text) { if (b.dataset.k === k) return; b.dataset.k = k; b.querySelector('span').innerHTML = html; b.querySelector('small').textContent = text; }
  function title(w) { const p = Math.round(S.forgeProg(w) * 100); el.fname.textContent = RECIPES[w.key].name; el.fpct.textContent = `${p}%`; el.fprog.style.width = `${p}%`; }
  // 붓기·보석 갈기: 쇳물 빛깔과 돌의 물기를 보고 안다
  function craftUI(w, st) {
    const dry = w.kind === 'grind' && st !== 'set' && w.wet <= 0 && !w.dip && !w.swap, over = st === 'melt' && scorched(w), M = RECIPES[w.key].melt;
    el.forge.className = over ? 'hot' : ''; title(w);
    el.smMove.hidden = true; el.smFlip.hidden = w.kind !== 'grind' || st === 'set'; if (st === 'polish') face(el.smFlip, 'dust', gl('dust'), '가루 묻히기'); else face(el.smFlip, 'drop', gl('drop'), '물 축이기'); el.smFlip.classList.toggle('now', dry);
    const guide = { cold: '화덕에 불부터 지피자', melt: over ? '너무 달았다 — 주석이 탄다. 쉬자' : M && w.T > M[0] ? (w.melt < 0.5 ? '덩이가 무너진다 — 이대로 고르게' : '거의 다 녹았다') : w.bel ? '달아오른다…' : '누르고 떼고, 고르게 풀무질하자',
      skim: '위에 뜬 찌꺼기를 걷어 내자', pour: w.run ? '좋다 — 끊지 말고 끝까지' : w.fill > 0 ? '굳기 전에 마저 붓자' : '꾹 눌러 끊지 않고 붓자', cool: '굳기를 기다리자', break: '거푸집을 두드려 깨자',
      rough: `누르면 밀고 떼면 당긴다 — ${w.key === 'pane' ? '판판하게' : '둥글게'} 갈자`, fine: '고운 판에서 흠을 지우자', polish: '가죽에 문질러 윤을 내자', set: '테두리를 돌아가며 눌러 물리자' }[st];
    message(dry ? (st === 'polish' ? '가루가 떨어졌다 — 새로 묻히자' : '돌이 말랐다 — 물을 축이자') : w.dip ? (st === 'polish' ? '고운 가루를 묻힌다' : '물을 축인다') : guide, dry || over);
  }
  // 벼리기: 이름과 한 줄 말만. 열·두께는 쇠를 보고 안다
  function forgeUI(w, st) {
    const W = S.warmOf(w), iron = !!RECIPES[w.key].metal.iron, lo = Math.min(...w.seg), hi = Math.max(...w.seg), burn = hi > W.burn, ready = lo >= W.ready, cold = S.forgeCold(w);
    const flipNow = st === 'strike' && !cold && S.sideDone(w), go = st === 'heat' ? ready || burn : st === 'strike' && cold;
    el.forge.className = burn && st === 'heat' ? 'hot' : ''; title(w); face(el.smFlip, 'turn', gl('turn'), '뒤집기');
    el.smFlip.hidden = st !== 'strike'; el.smMove.hidden = !['heat', 'strike'].includes(st);
    if (st === 'heat') face(el.smMove, 'anvil', ic('anvil'), '모루로'); else face(el.smMove, 'fire', ic('fire'), '화덕으로');
    el.smFlip.classList.toggle('now', flipNow); el.smMove.classList.toggle('now', go);
    const guide = { cold: '화덕에 불부터 지피자', heat: burn ? (iron ? '흰 불똥 — 쇠가 탄다! 모루로' : '너무 달았다 — 녹는다! 모루로') : ready ? (iron ? '고루 노랗다 — 모루로!' : '고루 달았다 — 모루로!') : hi > W.ready && hi - lo > 0.12 ? '덜 단 쪽을 불 가운데로 밀자' : w.bel ? '달아오른다…' : '누르고 떼고, 고르게 풀무질하자',
      strike: cold ? '굳었다 — 화덕으로' : flipNow ? '이쪽은 됐다 — 뒤집자' : '자리를 옮겨 가며 두드리자', quench: w.T > FORGE.quench[1] ? '앵두빛까지 식기를…' : '지금! 물에 담그자' }[st];
    message(guide, burn && st === 'heat' || go || flipNow || (st === 'quench' && w.T <= FORGE.quench[1]));
  }
  // 광부 자세. 풀무 뒤와 가마 앞을 오가는 한 걸음 동안에는 다음 연장을 들고 걷는다
  function act() {
    const w = get().work;
    if (w.kind === 'smelt') { const k = HAND[w.stage], tool = TOOL[k] || 'none'; return w.step ? { kind: null, tool } : { kind: 'stoke', k, tool, t: w.hand ? w.hand.t : null, at: scene.furnaceAt }; }
    return { kind: null, tool: w.kind === 'grind' ? 'none' : 'hammer' };
  }
  /** 불이 얼마나 센가 (0~1): 타는 소리의 크기 */
  const blaze = () => { const w = get().work; return !w || w.away || w.kind === 'grind' ? 0 : Math.max(0, Math.min(1, ((w.kind === 'smelt' ? w.T : pumping(w) ? w.F : 0.4) - 0.4) * 1.8)); };
  return { quit, active, smithing, hammering, hold, carry, turn, verb, icon, down, up, tick, act, events, blaze };
}
