// hero.js — 주인공 (그리기만): 상태를 읽어 몸짓·손 연장·등짐·등불을 맞춘다. 몸짓 자체는 actor.js, 모형은 people.js·gear.js
import * as THREE from 'three';
import { loadPerson } from './people.js';
import { Actor, WAY } from './actor.js';
import { createGear } from './gear.js';
import { wornOf } from './cloth.mjs';
import { heroModel } from './npc.mjs';
import { clothTone } from './loomkit.js';

// 몸에 다는 자리(키 1.75로 맞춘 m): 허리 등·등짐(k = 크기)·등짐에 꽂은 곡괭이. 새 주인공은 어깨가 낮고 머리가 커서 내려 달고, 왼 허리에 제 가방이 있어 등을 오른쪽에 단다
const FIT = { hero: { belt: [0.205, 0.99, 0.06], pack: [0, 1.235, -0.125], k: [1, 1, 1], pick: [0.17, 0.80, 0] }, kin_young: { belt: [-0.185, 0.90, 0.05], pack: [0, 1.075, -0.112], k: [0.93, 0.94, 0.98], pick: [0.17, 0.63, -0.01] } }, fitOf = (n) => FIT[n] || FIT.hero;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export function createHero({ scene, T, lamp }) {
  const gear = createGear(T), root = new THREE.Group(); scene.add(root);
  const H = { gear, root, actor: null, speed: 0, heading: 0, onStep: null, ready: false, lift: 0 };
  let A = null, px = null, pz = null, step = 0, wear = {}, idle = 0, use = 0, lampAt = new THREE.Vector3();
  // 옷: 지은 옷을 입으면 그 옷을 입은 모형으로 갈아 끼운다. 처음 입을 때 불러오고, 셰이더가 다 되면(H.fresh → scene heat) 바꾼다
  // 바탕 모형은 이야기가 정한다(npc.mjs heroModel). 누나의 집의 모형에는 아직 갈아입을 옷이 없다: 무엇을 입어도 옛 모형으로 돌아가지 않게 그대로 둔다
  const LOOK = { jeoksam: 'hero_mosi' }, bodies = {}; let look = 'hero', asked = '', lost = '', next = null, dyed = '', pre = false;
  const rest = (t) => { for (const k in t.geos) t.geos[k].G.dispose(); for (const q of t.tex) q && q.dispose(); };      // 벗어 둔 모형은 그래픽 메모리에서 내린다 (다시 입으면 저절로 올라간다)
  const mount = (name, t) => {
    const old = A; A = H.actor = bodies[name] ||= new Actor(t, gear); if (old && old !== A) { old.root.removeFromParent(); rest(old.t); } root.add(A.root); A.relaxed = 1; look = name; wear = A.worn || {}; if (A.skirt) A.skirt.reset(); if (A.worn) return; A.worn = wear;
    // 허리 등(왼쪽)·손에 든 등
    wear.belt = A.hang('pelvis', gear.make('lantern'), fitOf(name).belt, null, 0.12); wear.belt.userData.over = [0.96, 0.28]; const palm = A.rest('hand_l').add(A.side.l); wear.hand = A.hang('hand_l', gear.make('lantern'), [palm.x / A.K, palm.y / A.K, palm.z / A.K], null, 0.13); wear.hand.visible = false;
  };
  H.load = (name = 'hero') => loadPerson(name).then((t) => { mount(name, t); H.ready = true; return H; });
  /** 입은 옷에 맞춘다: 모형 갈아 끼우기 + 물든 빛깔 */
  function clothes(s) {
    const base = heroModel(s), w = base === 'hero' ? wornOf(s) : null, to = (w && LOOK[w.k]) || base, C = s.cloth; if (!pre && base === 'hero' && C && (C.wear.length || (C.on && C.on.k === 'sew'))) { pre = true; loadPerson(LOOK.jeoksam).catch(() => {}); }      // 바느질을 잡으면 미리 불러 둔다
    if (to !== look && asked !== to) { asked = to; loadPerson(to).then((t) => { next = { name: to, t, L: null }; }).catch((e) => { lost = to; console.error('옷', e); }); }
    if (next && next.name === to && to !== look && !A.busy) { if (next.ok || (bodies[to] && bodies[to].worn)) { mount(to, next.t); asked = ''; next = null; dyed = ''; } }
    const D = A.t.dye; if (w && D && look === to) { const k = `${w.id}:${w.c}:${w.w}:${w.u}`; if (k !== dyed) { dyed = k; const c = clothTone(w); D.value.set(c[0], c[1], c[2], w.u || 0); } }
  }
  /** 갈아입을 모형의 재질을 미리 만들게 내준다 (한 번) */
  H.fresh = () => { if (!next || next.L) return null; const n = next, P = bodies[n.name] ||= new Actor(n.t, gear); next.L = []; P.root.traverse((o) => { if (o.isMesh) next.L.push(o); }); if (H.onLook) H.onLook(P.root); return n.L; };
  /** 입은 옷(이야기의 주인공)이 모형에 나타났나. 못 불러왔으면 하던 모습 그대로 간다 */
  Object.defineProperty(H, 'dressed', { get: () => !next && (!asked || asked === lost) });
  H.warmed = () => { if (next) next.ok = true; };
  // 등짐(가방 단계)과 그 위에 꽂은 곡괭이
  function dress(s, pick, onBack) {
    const F = fitOf(look), bag = s.bag || 1; if (wear.bagLv !== bag) { if (wear.pack) wear.pack.removeFromParent(); wear.bagLv = bag; wear.pack = A.hang('spine_03', gear.make('pack', bag), F.pack); wear.pack.scale.set(...F.k); }
    const k = `${pick}:${bag}`; if (wear.pickLv !== k) { if (wear.pick) wear.pick.removeFromParent(); wear.pickLv = k; const z = bag > 1 ? -0.355 - bag * 0.006 : -0.245; wear.pick = A.hang('spine_03', gear.make('pick', pick), [F.pick[0], F.pick[1], z + F.pick[2]], [0.06, 0, 0.40]); wear.pick.children.length && (wear.pick.rotation.order = 'ZXY', wear.pick.rotation.y = Math.PI / 2); } wear.pick.visible = onBack; if (wear.pack) wear.pack.visible = !H.bare;
  }
  /** 매 프레임. ui.act = 하는 일 { kind, tool, p, strain, u } */
  H.update = (dt, s, ui, o = {}) => {
    if (!A) return; clothes(s); const p = s.player, a = ui.act || null, mine = s.where === 'mine'; if (px == null || Math.hypot(p.x - px, p.z - pz) > 3) { px = p.x; pz = p.z; H.heading = p.face; if (A.skirt) A.skirt.reset(); }
    const v = Math.min(5.2, Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-3)); px = p.x; pz = p.z; H.speed = damp(H.speed, v, 14, dt); if (H.speed < 0.04) H.speed = 0;
    let df = p.face - H.heading; df = Math.atan2(Math.sin(df), Math.cos(df)); const turn = clamp(df * 11, -9, 9); H.heading += Math.abs(turn * dt) > Math.abs(df) ? df : turn * dt;
    if (A.glad && !(a && (a.glad || a.calm))) A.faceT.smile = A.faceT.brow = A.glad = 0;
    // 무엇을 쥐나: 일감 앞에 서면 연장을 겨눠 쥐고, 걸을 때는 늘어뜨린다. 광산에서는 곡괭이를 어깨에 멘다
    const tool = a && a.tool && a.tool !== 'none' ? a.tool : null, still = H.speed < 0.7, haul = !!(s.sled && s.sled.held && s.where === 'village'); let mode = 'none', kind = null, lv = 1;
    if (A.busy && A.way) { mode = A.mode; kind = A.heldKind; lv = A.heldLv || 1; }
    else if (a && a.kind === 'gather') { mode = 'gather'; kind = a.tool; lv = a.lv || (s.tools && +s.tools.hoe) || 1; A.gat = a; if (a.glad || a.calm) { A.faceT.smile = A.glad = a.glad ? 0.9 : a.calm; A.faceT.brow = a.calm || 0; } }
    else if (a && a.kind === 'saw') { mode = 'saw'; kind = 'saw'; } else if (a && a.kind === 'heave') mode = 'heave'; else if (a && a.kind === 'stoke') { mode = 'stoke'; kind = a.tool; A.fw = a; } else if (haul) mode = 'haul';
    else if (tool) { kind = tool; lv = tool === 'axe' ? (s.tools && s.tools.axe) || 1 : tool === 'pick' ? ui.pick || 1 : 1; const way = a.way && WAY[a.way] ? a.way : tool; mode = tool === 'saw' ? 'trail' : still && WAY[way] ? way : 'trail'; if (o.bare) { mode = 'none'; kind = null; } }
    else if (mine) { kind = 'pick'; lv = ui.pick || 1; mode = 'shoulder'; }
    A.equip(kind, lv); A.heldLv = lv; A.setMode(mode); A.raiseTo = a && a.kind === 'ready' ? clamp(a.p ?? 1, 0, 1) : 0; A.sawAt = a && a.at ? a.at : null; A.sawStand = !!(a && a.stand); if (a) { A.sawU = a.u ?? A.sawU; A.lift = a.kind === 'heave' ? a.p : 0; A.strain = a.strain || 0; }
    H.bare = !!(a && a.bare); dress(s, ui.pick || 1, ui.pick !== 0 && !(mine && kind === 'pick') && !H.bare);      // pick 0 = 아직 곡괭이가 없다
    // 등불: 굴속·밤에는 왼손에 든다 (두 손 일이면 허리에)
    const two = !['none', 'shoulder', 'trail'].includes(mode) || A.busy, lit = mine || (o.dark || 0) > 0.45, inHand = lit && !two && !s.dig; A.layer('lantern', inHand ? 1 : 0, 'armL'); wear.hand.visible = inHand; wear.belt.visible = !inHand; A.gripL = damp(A.gripL || 0, inHand ? 1 : 0, 8, dt);
    const L = inHand ? wear.hand : wear.belt; for (const w of [wear.hand, wear.belt]) w.userData.horn.emissiveIntensity = lit ? 2.6 : 0.05;
    // 서서 기다리면 가끔 다른 몸짓
    idle = still && mode === 'none' && !ui.talk ? idle + dt : 0; if (idle > 11) { idle = -6 - Math.random() * 8; A.play(['arms', 'rail'][Math.floor(Math.random() * 1)] || 'arms', { mask: 'arms', fade: 0.5 }); }
    if (!still && A.shot && A.shot.c.name === 'arms') A.stop();
    A.seat = (a && a.seat) || 0; A.root.position.set(p.x, o.y || 0, p.z); A.root.rotation.y = H.heading; A.look = o.look || null; A.wind = o.wind ?? 0.5;
    A.update(dt, { speed: H.speed, turn: still ? 0 : turn, gait: haul ? 'push' : 'walk', drag: haul ? clamp(0.35 + (s.sled.w || 0) / 400, 0.4, 1) : 0 });
    // 발 디딤 (소리·흙먼지)
    if (A.walking > 0.4) { const ph = (A.phase * 2) % 1, side = A.phase < 0.5 ? 0 : 1; if (side !== step) { step = side; H.onStep && H.onStep(H.speed, side); } void ph; }
    if (lamp) { L.getWorldPosition(lampAt); lampAt.y -= 0.07; lampAt.x += Math.sin(H.heading) * 0.1; lampAt.z += Math.cos(H.heading) * 0.1; lamp.position.copy(lampAt); H.lamp = lampAt; H.lit = lit; }
  };
  /** 내려친다. 맞는 순간에 onHit를 부르고, 그때까지 걸리는 초를 돌려준다 */
  H.strike = (pt, onHit) => { if (!A) { onHit && onHit(); return 0; } return A.strike(pt ? new THREE.Vector3(pt.x, pt.y, pt.z) : null, onHit); };
  H.use = (clip = 'use', mask = 'upper') => { if (A && !A.busy) A.play(clip, { mask, fade: 0.16 }); };
  Object.defineProperty(H, 'busy', { get: () => !!(A && A.busy && A.st < A.lead + A.way.T) });
  H.face = (y) => { H.heading = y; };
  H.show = (on) => { root.visible = on; };
  return H;
}
