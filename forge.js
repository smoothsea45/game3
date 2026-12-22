// 의식주 — 대장간 미니게임(쇠부리·벼리기) 화면과 손맛. 규칙은 sim.mjs(workPress·workRelease·workTick), 여기는 누름·소리·불똥·막대만
// 누름 하나로 다 한다: 풀무질 = 누르고 있기, 나머지(불 지피기·더 넣기·쇠똥 빼기·꺼내기·망치질·담금질) = 한 번 누르기
import * as S from './sim.mjs';
import { SMITHY, METALS, RECIPES, FORGE, heatColor } from './data.mjs';

const hex = (T) => '#' + heatColor(T).toString(16).padStart(6, '0');
const TMAX = 1.1, pc = (T) => `${Math.max(0, Math.min(100, ((T - 0.2) / (TMAX - 0.2)) * 100))}%`;
// 열 막대 바탕 = 달군 쇠의 실제 빛깔 차례
const RAMP = `linear-gradient(90deg, ${Array.from({ length: 10 }, (_, i) => hex(0.2 + (i / 9) * (TMAX - 0.2))).join(',')})`;
const VERB = { cold: '불 지피기', burn: '풀무질', heat: '풀무질', charge: '숯·광석 넣기', slag: '쇠똥 빼기', pull: '꺼내기', strike: '망치질', quench: '담금질' };
const ICON = { cold: '🔥', burn: '🔥', heat: '🔥', charge: '▪', slag: '⛏', pull: '⛏', strike: '🔨', quench: '⚒' };

export function createForge({ get, scene, sfx, toast, onLevelUp, save, floatText, el, onDrop }) {
  let puff = 0, spark = 0, note = '', noteT = 0, shown = false, barKey = '', flash = -1, flashT = 0, used = 0;
  el.fheat.style.background = RAMP;
  let sureT = 0;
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
  const verb = () => (active() ? VERB[get().work.stage] : '');
  const icon = () => ICON[get().work.stage];
  const hold = () => ['burn', 'heat'].includes(get().work.stage);   // 누르고 있는 일인가

  function done(r) {
    const s = get();
    if (r.skillUp) toast(`대장일 ${s.skills.smith.lv}레벨`, 2000);
    onLevelUp(r.levelUp);
    if (r.did === 'pull') {
      sfx.gem();
      scene.sparks(SMITHY.furnace.x, 0.5, SMITHY.furnace.z + 0.6, 0xffb040, 36, 1);
      toast(`${METALS[r.metal].name} ${r.kg}kg을 꺼냈다${r.lost > 0 ? ` (${r.lost}kg 탔다)` : ' — 하나도 안 태웠다!'}`, 3200);
    } else if (r.done) {
      const R = RECIPES[r.done];
      sfx.gem();
      toast(`${r.fine ? '잘 벼린 ' : ''}${R.name} 완성${R.gives ? ' — 바로 쓴다' : ` — 상점에 판다 (💰${Math.round(R.sell * (r.fine ? FORGE.fine : 1))})`}`, 3400);
    }
    save();
  }
  function down() {
    const s = get();
    if (!s.work || !active()) return false;
    const r = S.workPress(s), F = SMITHY.furnace, A = SMITHY.anvil, H = SMITHY.hearth;
    if (!r.ok) { if (r.why === 'tired') { sfx.no(); toast('기력이 없다 — 쉬었다 하자. 하던 일은 그대로 있다'); } return true; }
    used++;
    const smelt = s.work ? s.work.kind === 'smelt' : r.did === 'pull', P = smelt ? F : H;
    if (r.did === 'light') { sfx.bellows(1); sfx.crack(); scene.interact(); scene.sparks(P.x, smelt ? 0.4 : 0.85, P.z + (smelt ? 0.5 : 0), 0xffa040, 26, 0.8); say('불이 붙었다'); save(); }
    else if (r.did === 'blow') puff = 0;
    else if (r.did === 'charge') { sfx.thud(); scene.interact(); scene.sparks(F.x, 1.5, F.z, 0xff8030, 30, 0.9); say('숯과 광석을 켜켜이 넣었다'); save(); }
    else if (r.did === 'slag') { sfx.slab(0.05); scene.interact(); scene.sparks(F.x, 0.25, F.z + 0.6, 0xff9030, 40, 0.7); say('쇠똥이 흘러나온다'); save(); }
    else if (r.did === 'strike') {
      flash = r.i; flashT = 0.25;
      scene.strike({ x: A.x, y: 0.78, z: A.z }, r.flat ? 0x8a8078 : r.T > 0.75 ? 0xffd060 : 0xff7a30, r.flat ? 3 : r.sure ? 22 : 9);
      sfx.anvil(r.flat ? 0.4 : r.sure ? 1 : 0.7, r.T);
      if (r.sure && !r.flat && navigator.vibrate) navigator.vibrate(18);
      say(r.flat ? '여긴 다 폈다' : r.partDone ? '다 펴졌다!' : r.sure ? '제대로 맞았다!' : '빗맞았다', 0.7);
      if (r.shaped) say('모양이 났다 — 앵두빛일 때 물에!', 2);
      if (r.done) done(r); else if (r.skillUp) toast(`대장일 ${s.skills.smith.lv}레벨`, 2000);
      return true;
    } else if (r.did === 'quench') {
      sfx.steam();
      scene.sparks(H.x + 0.75, 0.45, H.z + 0.2, 0xd8e4ea, 40, 0.8);
      if (!r.quench) floatText('빛깔이 안 맞았다', s.player.x, s.player.z, '#ffb080');
    }
    if (r.done || r.did === 'pull') done(r);
    return true;
  }
  function up() {
    const r = S.workRelease(get());
    if (r.did === 'take') { sfx.anvil(0.3, 1); say('모루로! 두꺼운 마디를 치자', 1.6); }
    else if (r.did === 'rest' && get().work && get().work.stage === 'heat') say('아직 덜 달았다', 0.9);
  }
  function events(ev) {
    for (const e of ev) {
      if (e.type === 'workTired') { sfx.no(); toast('기력이 없다 — 쉬었다 하자. 하던 일은 그대로 있다'); }
      else if (e.type === 'workDone') done(e.r);
      else if (e.type === 'workStage') { sfx.ok(); if (e.stage === 'heat' && active()) say('굳었다 — 다시 달구자', 1.6); }
    }
  }
  function tick(dt) {
    const s = get(), w = s.work, on = !!w && active();
    if (on !== shown) { shown = on; el.forge.hidden = !on; document.body.classList.toggle('forging', on); if (!on) used = 0; sureT = 0; }
    scene.focus(on ? (w.kind === 'smelt' ? { x: SMITHY.furnace.x, z: SMITHY.furnace.z + 0.2, yaw: -0.6 } : w.stage === 'strike' ? { x: SMITHY.anvil.x, z: SMITHY.anvil.z, yaw: 0.75 } : { x: SMITHY.hearth.x + 0.3, z: SMITHY.hearth.z + 0.3, yaw: 0.75 }) : null);
    if (!on) return;
    noteT -= dt; flashT -= dt; sureT -= dt;
    el.fdrop.textContent = sureT > 0 ? '정말 버리기' : '버리기';
    el.fdrop.className = sureT > 0 ? 'sure' : '';
    const smelt = w.kind === 'smelt', P = smelt ? SMITHY.furnace : SMITHY.hearth;
    if (w.on) {
      if ((puff -= dt) <= 0) { puff = 0.62; sfx.bellows(1); }
      if ((spark -= dt) <= 0) { spark = 0.16; scene.sparks(P.x, smelt ? 1.45 : 0.85, P.z, w.T > 0.95 ? 0xfff0c0 : 0xff9040, w.T > FORGE.burn ? 7 : 2, 0.6); }
    }
    // 막대들
    const st = w.stage, band = st === 'quench' ? FORGE.quench : smelt ? S.smeltBand(w) : st === 'strike' ? [FORGE.min, FORGE.burn] : [FORGE.take, FORGE.burn];
    el.fband.style.left = pc(band[0]); el.fband.style.width = `calc(${pc(band[1])} - ${pc(band[0])})`;
    el.fpt.style.left = pc(w.T);
    const good = w.T >= band[0] && w.T <= band[1], hot = w.T > band[1] && st !== 'quench';
    el.forge.className = `${good ? 'good' : ''} ${hot ? 'hot' : ''} ${st}`;
    const prog = smelt ? w.prog / w.need : S.forgeProg(w);
    el.fname.textContent = `${smelt ? METALS[w.metal].name : RECIPES[w.key].name}`;
    el.fpct.textContent = `${Math.round(prog * 100)}%`;
    el.fprog.style.width = `${prog * 100}%`;
    el.fpiece.hidden = st !== 'strike';
    if (st === 'strike') {
      const key = `${w.key}:${w.bar.length}`;
      if (key !== barKey || el.fbits.children.length !== w.bar.length) { barKey = key; el.fbits.innerHTML = w.bar.map(() => '<i></i>').join(''); }
      const u = S.forgeAt(w), N = w.bar.length, cur = Math.min(N - 1, Math.floor(u * N));
      w.bar.forEach((b, i) => {
        const e = el.fbits.children[i], k = b.left / b.n;
        e.style.setProperty('--h', `${(26 + 74 * k * Math.min(1, b.n / 4 + 0.3))}%`);
        e.style.setProperty('--c', hex(w.T)); e.className = `${k === 0 ? 'flat' : ''} ${i === cur ? 'cur' : ''} ${i === flash && flashT > 0 ? 'hit' : ''}`;
      });
      el.fham.style.left = `${u * 100}%`;
      el.fham.className = flashT > 0.12 ? 'down' : '';
    }
    const guide = { cold: '가마에 불부터 지피자', burn: w.on ? (hot ? '너무 세다 — 떼자!' : good ? '좋다, 이 빛깔!' : '불이 오른다…') : w.T < band[0] ? '꾹 눌러 바람을 넣자' : good ? '밝은 칸에 붙잡아 두자' : '식기를 기다리자',
      charge: '불이 가라앉는다 — 더 넣자', slag: '쇠똥이 찼다 — 빼내자', pull: '다 녹았다 — 쇳덩이를 꺼내자',
      heat: w.on ? (hot ? '불똥이 튄다 — 쇠가 탄다! 떼자' : good ? '노랗다 — 지금 떼자!' : '달아오른다…') : '꾹 눌러 노랗게 달구자', strike: '두꺼운 마디가 망치 밑에 오면 친다', quench: w.T > band[1] ? '조금 더 식기를…' : '지금! 물에 담그자' }[st];
    const urgent = ['charge', 'slag', 'pull'].includes(st) || (st === 'heat' && good) || hot || (st === 'quench' && good);
    el.fmsg.textContent = noteT > 0 && !urgent ? note : st === 'cold' && !smelt ? '화덕에 불부터 지피자' : guide;
    el.fmsg.classList.toggle('now', urgent);
  }
  // 광부 자세
  function act() {
    const w = get().work;
    if (w.on) return { kind: 'pump', tool: 'none', p: 0.5 - 0.5 * Math.cos((puff / 0.62) * Math.PI * 2) };
    return w.stage === 'strike' ? { kind: 'ready', tool: 'hammer' } : { kind: null, tool: w.stage === 'burn' || w.stage === 'heat' ? 'none' : 'hammer' };
  }
  return { quit, active, verb, icon, hold, down, up, tick, act, events };
}
