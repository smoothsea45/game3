// folk.js — 마을 사람들 (그리기만): npc.mjs가 정한 자리·일을 사람 모형의 몸짓으로 옮긴다
import * as THREE from 'three';
import { loadPerson } from './people.js';
import { Actor } from './actor.js';
import { present, whereIs, modelOf, inRoom } from './npc.mjs';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// 일 → 바탕 동작·연장·쥔 자세. every = 내려치는 사이(초), hit = [앞으로, 높이](칸)에 맞는다
const ACT = {
  stand: { base: 'idle' }, lean: { base: 'idle' }, read: { base: 'idle' }, arms: { base: 'arms' }, trade: { base: 'idle', mix: ['idle', 'rail', 'arms'] }, sit: { base: 'sit', tool: 'mug', mode: 'cup' }, sitlow: { base: 'sit' }, stir: { base: 'idle', tool: 'ladle', mode: 'stir' }, sweep: { base: 'idle', tool: 'broom', mode: 'sweep' },
  water: { base: 'idle', mode: 'pump', pump: 1 }, hammer: { base: 'idle', tool: 'hammer', mode: 'hammer', every: 1.05, hit: [0.55, 0.46], kind: 'anvil' }, chisel: { base: 'idle', tool: 'hammer', mode: 'chisel', every: 0.8, hit: [0.42, 0.62], kind: 'stone' }, split: { base: 'idle', tool: 'axe', mode: 'split', every: 2.6, hit: [0.82, 0.50], kind: 'wood' }, axe: { base: 'idle', tool: 'axe', mode: 'axe', every: 2.3, hit: [0.76, 0.36], kind: 'wood' },
  hoe: { base: 'idle', tool: 'hoe', mode: 'hoe', every: 1.9, hit: [0.70, 0.02], kind: 'soil' }, hang: { base: 'idle', mode: 'line' }, kneel: { base: 'harvest' }, guard: { base: 'idle', tool: 'spear', mode: 'staff' }, ledger: { base: 'idle', tool: 'book', mode: 'book' }, play: { base: 'idle', mix: ['crouch', 'dance', 'idle'] },
  weave: { base: 'sit' }, carve: { base: 'sit', desk: { y: 0.505, e: -0.03 } }, dine: { base: 'sit', desk: { y: 0.525, e: -0.055 } },      // 누나의 베틀·매형의 작업대·식탁. desk = 집 안에서 말하는 손이 넘어야 할 것(room.js: 작업대 0.47 + 나무토막, 식탁 0.46 + 사발)
};
// CALM: 앉아서 말할 때 팔을 들지 않는다 (소매 밑과 옆구리가 한 겹이라, 팔을 들면 옆구리 옷이 끌려가 찢어져 보인다)
const CANE = new Set(['beom']), CALM = new Set(['dolmi']), SEAT = { sit: 0.465, sitlow: 0.40, weave: 0.465, carve: 0.465, dine: 0.465 };

export function createFolk({ scene, gear, MOBILE = false }) {
  const root = new THREE.Group(), P = new Map(), F = { root, list: [], onHit: null, onStep: null, talk: null, ready: false }; scene.add(root); let busy = 0, frame = 0;
  const head = new THREE.Vector3(), v = new THREE.Vector3(), fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere();
  function load(o) {
    o.loading = true; busy++; loadPerson(modelOf(o.id), { max: 1024, aux: MOBILE ? 512 : 1024 }).then((t) => { const A = o.A = new Actor(t, gear, {}); A.relaxed = 1; o.h = t.H.h * 0.62; A.root.visible = false; root.add(A.root); }).catch((e) => { console.warn('사람을 못 불러왔다', o.id, e.message); }).finally(() => { busy--; });
  }
  F.get = (id) => P.get(id); F.height = (id) => (P.get(id)?.h || 1.05);
  /** 머리 자리 (이야기 화면이 바라볼 곳) */
  F.head = (id, out = new THREE.Vector3()) => { const o = P.get(id); if (!o || !o.A) return null; return o.A.faceAt(out); };
  /** 얼굴을 볼 때 물러설 몫 (머리가 큰 모형) */
  F.big = (id) => P.get(id)?.A?.big || 1;
  // 여럿이 둘러앉은 자리: 말하는 사람(F.eye)은 듣는 사람(F.to, 없으면 나)을 보고, 나머지는 말하는 사람을 본다. 내가 말할 때(F.eye 없음)는 다들 나를 본다
  F.eye = F.to = null; const eyes = new THREE.Vector3(), gaze = (id) => { const q = F.eye && F.eye === id ? F.to : F.eye; return q && F.head(q, eyes) ? eyes : null; };
  F.clear = () => { for (const o of P.values()) if (o.A) o.A.root.visible = false; };
  F.speak = (id, on, mood = null) => { const o = P.get(id); if (!o || !o.A) return; o.A.talkT = on ? 0.3 : 0; o.mood = mood; };
  /** 매 프레임. o = { camera, hero: Vector3(머리), wind } */
  F.update = (dt, s, o) => {
    root.visible = s.where === 'village'; F.list = []; if (!root.visible) return; frame++; const ids = present(s), cam = o.camera, px = s.player.x, pz = s.player.z;
    fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const want = [];
    for (const id of ids) {
      const q = whereIs(s, id); if (!q) continue; let c = P.get(id); if (!c) P.set(id, c = { id, x: q.x, z: q.z, yaw: q.face, acc: 0, next: 0, act: '', mixT: 0 }); q.id = id; F.list.push(q);
      const d = Math.hypot(q.x - cam.position.x, q.z - cam.position.z); c.d = d; if (!c.A) { if (!c.loading && !q.in) want.push([d, c]); continue; }
      const A = c.A, talk = F.talk === id; A.root.visible = !q.in && d < 46 && (!o.only || o.only(q.x, q.z)); if (!A.root.visible) { c.x = q.x; c.z = q.z; continue; }
      // 자리·향
      const jump = Math.hypot(q.x - c.x, q.z - c.z) > 1.5, v0 = Math.hypot(q.x - c.x, q.z - c.z) / Math.max(dt, 1e-3); c.x = q.x; c.z = q.z; const go = q.v > 0 && !talk, sp = go ? (jump ? q.v : Math.min(q.v * 1.6, v0)) : 0;
      let to = q.face; if (talk && !['hammer', 'trade'].includes(q.act)) to = Math.atan2(px - q.x, pz - q.z); else if (talk) to = q.face + clamp(wrap(Math.atan2(px - q.x, pz - q.z) - q.face), -0.7, 0.7); if (SEAT[q.act]) to = q.face + (talk ? clamp(wrap(to - q.face), -0.3, 0.3) : 0);
      const df = wrap(to - c.yaw), turn = jump ? 0 : clamp(df * 6, -5, 5); c.yaw = jump ? to : wrap(c.yaw + (Math.abs(turn * dt) > Math.abs(df) ? df : turn * dt));
      A.root.position.set(q.x, c.y = o.stand ? o.stand(q.x, q.z) : 0, q.z); A.root.rotation.y = c.yaw;
      // 하는 일
      const act = go ? 'go' : talk && !SEAT[q.act] ? 'talk' : q.act, D = ACT[act] || ACT.stand; if (act !== c.act) { c.act = act; c.mixT = 0; c.next = 0.6 + Math.random(); c.mixI = 0; }
      const body = modelOf(id), cane = CANE.has(id) && !SEAT[q.act];      // 지팡이는 옛 이야기의 브람만
      if (act === 'go' || act === 'talk') { A.equip(cane ? 'cane' : null); A.setMode(cane ? 'cane' : 'none'); A.setBase(act === 'talk' && !cane ? 'talk' : 'idle', 0.4); }
      else {
        const settled = Math.abs(df) < 0.5; let base = D.base; if (D.mix) { c.mixT -= dt; if (c.mixT < 0) { c.mixT = 7 + Math.random() * 9; c.mixI = Math.floor(Math.random() * D.mix.length); } base = D.mix[c.mixI]; } if (SEAT[act] && talk && !CALM.has(body)) base = 'sittalk'; A.setBase(base, 0.55);
        const hold = settled && !(talk && D.mode === 'cup'); A.equip(hold && D.tool ? D.tool : cane ? 'cane' : null); A.setMode(hold && D.mode ? D.mode : cane ? 'cane' : 'none');
        if (D.pump) A.lift = 0.5 - 0.5 * Math.cos(c.pt = (c.pt || 0) + dt * 2.6);
        if (D.every && settled && A.way) { c.next -= dt; A.raiseTo = c.next < 0.75 ? clamp(1 - c.next / 0.75, 0, 1) : 0; if (c.next <= 0 && !A.busy) { c.next = D.every * (0.9 + Math.random() * 0.25); const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); v.set(q.x + fx * D.hit[0], D.hit[1], q.z + fz * D.hit[0]); const p = v.clone(); A.strike(p, () => F.onHit && F.onHit(D.kind, p, c.d)); } }
      }
      A.seat = SEAT[act] || 0; A.desk = D.desk && inRoom(q.x, q.z) ? D.desk : null; A.look = talk || (!go && Math.hypot(px - q.x, pz - q.z) < 2.3 && !D.every) ? gaze(id) || o.hero : null; A.faceT = talk ? { smile: 0.18, ...(c.mood || {}) } : { smile: body === 'bori' || body === 'nuri' ? 0.25 : 0.06 }; A.wind = o.wind ?? 0.4;
      // 멀거나 안 보이면 성기게 움직인다
      ball.center.set(q.x, 0.55, q.z); ball.radius = 1.0; const seen = fr.intersectsSphere(ball), every = talk ? 1 : !seen ? 12 : d > 20 ? 4 : d > 11 ? 2 : 1; c.acc += dt; A.setFar(!talk && d > (MOBILE ? 5 : 10)); if (every > 1 && (frame + c.id.length) % every) continue; const st = Math.min(c.acc, 0.12); c.acc = 0; A.update(st, { speed: sp, turn: go ? turn : 0, gait: body === 'beom' ? 'stroll' : 'walk' });
      if (A.walking > 0.4 && d < 9) { const side = A.phase < 0.5 ? 0 : 1; if (side !== c.side) { c.side = side; F.onStep && F.onStep(q.x, q.z, sp, d); } }
    }
    for (const [id, c] of P) if (c.A && !ids.includes(id)) c.A.root.visible = false;
    if (busy < 1 && want.length) { want.sort((a, b) => a[0] - b[0]); load(want[0][1]); } F.ready = !want.length && !busy;
  };
  return F;
}
