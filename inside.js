// inside.js — 누나의 집 안 장면의 흐름 (화면만): 어두워진 사이에 방을 차리고 식구들을 자리에 앉힌 뒤 말을 트고, 끝나면 다음 장면이나 문 밖으로 잇는다
// 무엇이 벌어지는지는 life.mjs(homeScene·finish), 방과 카메라 자리는 room.js, 말은 talk.js. 장면의 결과는 말이 끝나는 순간 이미 반영돼 있다: 여기서 끊겨도 잃는 것이 없다
import * as L from './life.mjs';
import { SPOT, FOLK } from './npc.mjs';
import { countOf, shelf } from './stock.mjs';

const SIT = { kind: 'gather', bare: true, seat: 0.465, body: { clip: 'sit', t: 0.5, y: 0, lean: 0.05 } }, STAND = { kind: 'stand', bare: true };      // 걸상에 앉은 나 · 짐을 내려놓고 선 나 (hero.js)
const NIGHT = new Set(['SCENE.FAMILY.001', 'SCENE.FAMILY.002']);      // 하루를 닫는 장면: 일기 한 줄을 보이고 그대로 잠든다

/** o = { get, scene, shell, sfx, open(q), cine(on), save, settle(ms), wait(ms), stand(x, z, face), sleep(note), panel() } */
export function createInside({ get, scene, shell, sfx, open, cine, save, settle, wait, stand, sleep, panel }) {
  const X = { on: false }; let act = '', kind = '', last = '';
  // 대화 화면에 주는 자리: 이야기의 가운데, 자리 전체를 보는 카메라, 그 줄의 화면 일
  const stage = { get c() { return scene.room.stage.c; }, wide: (a) => scene.room.stage.wide(a, act), on(k) { act = k; if (k === 'spoon') scene.room.spoon('table'); } };
  const hold = () => { const W = stage.wide(innerWidth / innerHeight), v = ([x, y, z]) => ({ x, y, z }); scene.rig.shot = { pos: v(W.pos), look: v(W.look), fov: W.fov, k: 99, cut: true }; };
  /** 방을 차리고 사람들을 앉힌다 (어둠 속에서) */
  async function lay(key) {
    const s = get(), H = shelf(s, 'husband'), first = !L.seenScene(s, 'SCENE.FAMILY.001'), sup = L.placeOf(key) === 'table' ? (L.ateToday(s) ? s.family.now : L.peekSupper(s)) : null; kind = L.placeOf(key); act = '';
    s.life.place = { ...L.seatsFor(key) }; const [x, z, face] = SPOT[kind === 'table' ? 't0' : 'w0']; stand(x, z, face);
    const at = key.split('/')[1], spare = countOf(H, 'carve:spoon');      // 첫 저녁에는 내 숟가락이 없다: 창턱에 하나 있거나(깎아 둔 것이 있으면) 아예 없다
    scene.goIn({ kind, spoon: !first || at !== 'start' ? 'table' : spare ? 'sill' : 'none', used: sup ? sup.used : [], short: sup ? sup.short / 4 : 0, sale: Math.max(0, spare - (first ? 1 : 0)), pick: countOf(H, 'tool:pick') > 0, hung: !first });
    hold(); const who = Object.keys(s.life.place), t0 = performance.now(), here = () => who.every((id) => { const o = scene.folk.get(id); return o && o.A && o.A.root.visible; });
    await settle(200); while (!here() && performance.now() - t0 < 20000) await wait(40); await settle(120);
  }
  const start = (key) => { const node = L.nodeOf(key, get()); open({ who: node.who && FOLK[node.who] ? node.who : null, key, node, set: stage }); };
  /** 집에 들어가 key 장면을 튼다 */
  X.enter = async (key) => {
    if (X.on || !key || !scene.room) return; X.on = true; cine(true); sfx.door(); await shell.fade(true, 650); await lay(key); cine(false); start(key); shell.fade(false, 950);
  };
  /** 말이 끝난 장면 (app.js가 알린다) */
  X.ended = (id, pick) => { last = id; X.note = (L.SCENES[id].diary || {})[pick] || ''; };
  /** 말이 다 끝났다: 이어질 장면이 있으면 상을 물리고, 없으면 문 밖으로 나온다 */
  X.leave = async () => {
    const s = get(), id = last, note = X.note, next = id ? L.homeScene(s) : null; last = X.note = ''; cine(true); hold(); save(); await shell.fade(true, 800);
    if (next) { shell.say('상을 물린 뒤'); await lay(next); await wait(700); cine(false); start(next); shell.fade(false, 950); return; }
    const day = L.dateText(s), nap = NIGHT.has(id); if (nap && note) shell.say(day, note);
    s.life.place = {}; scene.goOut(); scene.rig.shot = null; stand(L.DOOR.x, L.DOOR.z, L.DOOR.face); X.on = false; save();
    if (nap) { await wait(1500 + note.length * 60); await sleep(); return; } await settle(150); await shell.fade(false, 700); cine(false); panel();
  };
  /** 방 안에서 끊고 나갈 때 (첫 화면으로) */
  X.drop = () => { if (!X.on) return; X.on = false; const s = get(); s.life.place = {}; scene.goOut(); scene.rig.shot = null; stand(L.DOOR.x, L.DOOR.z, L.DOOR.face); };
  /** 방 안에서 적는 저장: 다시 켜면 문 앞에서 이어 가게 자리만 바꿔 적는다 */
  X.outside = (s) => ({ ...s, player: { ...s.player, ...L.DOOR }, life: { ...s.life, place: {} } });
  X.act = () => (kind === 'table' ? SIT : STAND);
  return X;
}
