// shell.js — 놀이의 겉장 (화면만): 첫 화면·편지·장 제목·어둠·맺음말. 규칙은 없다
import * as THREE from 'three';
import { esc } from './ui.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 첫 화면에서 천천히 지나가는 장면들: [시작 자리, 끝 자리, 바라보는 곳, 화각, 초]
const REEL = [
  [[12.9, 0.95, 20.6], [12.35, 1.15, 17.2], [12.0, 1.35, 6], 44, 15],
  [[5.4, 0.72, 16.2], [7.2, 0.86, 16.9], [8.4, 0.62, 12.6], 40, 14],
  [[16.4, 0.82, 11.9], [17.6, 0.80, 11.4], [19.2, 0.72, 7.9], 38, 13],
  [[21.5, 4.6, 22.5], [16.0, 5.6, 24.0], [11.4, 0.6, 9.5], 42, 16],
];

export function createShell({ $, scene }) {
  const el = $('shell'), veil = $('veil'), card = $('chapter'); const X = { title: false, busy: false }; let skip = null;
  /** 어둠: on이면 덮고 아니면 걷는다 */
  X.fade = async (on, ms = 700, text = '') => { veil.style.transitionDuration = `${ms}ms`; if (on) { veil.innerHTML = text ? `<p>${text}</p>` : ''; veil.hidden = false; void veil.offsetWidth; veil.classList.add('on'); } else veil.classList.remove('on'); await wait(ms + 40); if (!on) { veil.hidden = true; veil.innerHTML = ''; } };
  /** 어둠 속에 뜨는 글 */
  X.say = (t, sub = '') => { veil.innerHTML = `<p>${esc(t)}</p>${sub ? `<small>${esc(sub)}</small>` : ''}`; };
  /** 장 제목 */
  let chT = 0; X.chapter = (n, name, line) => { clearTimeout(chT); card.innerHTML = `<small>${typeof n === 'number' ? `${n}장` : esc(n)}</small><h1>${esc(name)}</h1><i></i>${line ? `<p>${esc(line)}</p>` : ''}`; card.hidden = false; card.classList.remove('in'); void card.offsetWidth; card.classList.add('in'); chT = setTimeout(() => { card.hidden = true; }, 6200); };
  /** 새 놀이의 첫 글: 한 줄씩 나타난다. 누르면 넘어간다 */
  X.letter = (lines) => new Promise((done) => {
    el.className = 'letter'; el.hidden = false; el.innerHTML = `<div class="paper">${lines.map((l, i) => `<p style="animation-delay:${0.5 + i * 1.7}s" class="${i === 0 ? 'head' : ''}">${esc(l)}</p>`).join('')}</div><button class="go" style="animation-delay:${0.9 + lines.length * 1.7}s">길을 나선다</button>`;
    let all = false; const b = el.querySelector('.go'), t0 = performance.now(); skip = () => { if (performance.now() - t0 < 350) return; if (!all && performance.now() - t0 < (1.2 + lines.length * 1.7) * 1000) { all = true; el.classList.add('all'); return; } skip = null; el.classList.add('out'); setTimeout(() => { el.hidden = true; el.innerHTML = ''; }, 900); done(); }; el.onpointerdown = (e) => { e.preventDefault(); skip && skip(); }; b.onclick = null;
  });
  X.next = () => { if (skip) skip(); };
  /** 만든 이야기·쓴 재료 */
  X.credits = (html, secs = 46) => new Promise((done) => { el.className = 'credits'; el.hidden = false; el.innerHTML = `<div class="roll" style="animation-duration:${secs}s">${html}</div>`; const t0 = performance.now(); const end = () => { if (performance.now() - t0 < 1500) return; clearTimeout(tm); skip = null; el.classList.add('out'); setTimeout(() => { el.hidden = true; el.innerHTML = ''; }, 900); done(); }, tm = setTimeout(end, secs * 1000); skip = end; el.onpointerdown = end; });

  // ---- 첫 화면 ----
  let reel = 0, rt = 0, cutT = 0; const pos = new THREE.Vector3(), look = new THREE.Vector3(), shot = { pos, look, fov: 42, k: 99, cut: true };
  X.open = (items, foot, name) => {
    X.title = true; document.body.classList.add('titling'); el.className = 'title'; el.hidden = false; el.onpointerdown = null; skip = null; el.innerHTML = `<div class="logo"><h1>의식주</h1><p>${esc(name)}</p></div><nav>${items.map((q, i) => `<button data-i="${i}" ${q.off ? 'disabled' : ''}><b>${q.name}</b>${q.sub ? `<small>${q.sub}</small>` : ''}</button>`).join('')}</nav><footer>${foot}</footer>`;
    const bs = [...el.querySelectorAll('nav button')]; bs.forEach((b) => { b.onclick = () => items[+b.dataset.i].run(); b.onpointerenter = () => { sel = +b.dataset.i; mark(); }; }); sel = 0; list = bs; mark(); rt = 0; reel = 0;
  };
  let list = [], sel = 0; const mark = () => list.forEach((b, i) => b.classList.toggle('on', i === sel)); X.move = (k) => { if (!X.title) return; do { sel = (sel + k + list.length) % list.length; } while (list[sel].disabled); mark(); }; X.enter = () => { if (X.title && list[sel]) list[sel].click(); };
  X.shut = () => { X.title = false; list = []; document.body.classList.remove('titling'); el.hidden = true; el.innerHTML = ''; scene.rig.shot = null; };
  X.tick = (dt) => {
    if (!X.title) return; rt += dt; const [a, b, l, fov, T] = REEL[reel]; const u = Math.min(1, rt / T), e = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
    pos.set(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e); look.set(l[0], l[1], l[2]); shot.fov = innerWidth < innerHeight ? fov * 1.35 : fov; scene.rig.shot = shot;
    const left = T - rt; $('dim').style.opacity = left < 0.8 ? 1 - left / 0.8 : cutT > 0 ? cutT / 0.8 : 0; cutT = Math.max(0, cutT - dt); if (rt >= T) { reel = (reel + 1) % REEL.length; rt = 0; cutT = 0.8; }
  };
  return X;
}
