// trial.mjs — 맛보기(?try): 앞 이야기 없이 채집·요리·직조·대장일(벼리기·붓기·보석 갈기)을 바로 해 보는 상태 (순수). 진짜 저장은 건드리지 않는다
import { PANTRY, CLOTH, TREES } from './data.mjs';
import * as S from './sim.mjs';
import { beginStory, STEPS, FEATS } from './story.mjs';
import { addHerb } from './gather.mjs';
import { fillAsks } from './asks.mjs';

export const TRY_TIP = '맛보기 · 집 서쪽 마당에 솥과 베틀이 있고, 그 북쪽이 쐐기풀밭이다. 대장간에는 녹인 금속과 보석을 챙겨 두었고, 남문 밖에는 숲과 장작터가 있다. 진짜 저장은 그대로다';
export function trialState(seed = 7) {
  const s = beginStory(S.createState(seed)), c = s.cloth, d = s.day = 4, up = (k, lv) => { s.skills[k] = { lv, xp: 0 }; };
  Object.assign(s, { clock: 9.2, money: 1500, level: 8, deepest: 16, charcoal: 30, full: 80, stamina: S.maxStamina ? S.maxStamina(s) : s.stamina }); Object.assign(s.metal, { iron: 6, copper: 3, tin: 2.4, silver: 0.2, gold: 0.06 }); for (const [k, w] of [['crystal', 1.2], ['garnet', 0.4], ['emerald', 0.3], ['ruby', 0.3]]) S.addLump(s, k, w, 1); S.addGood(s, 'sring', 1); S.addGood(s, 'gring', 1); Object.assign(s.player, { x: 4.5, z: 11.9, face: -1.95 });
  Object.assign(s.story, { step: STEPS.length - 1, ch: 6, loan: 0, garam: true, place: {}, flags: { fire: 1, lamps: 1, lamp: 1, lit: 1 }, side: { herb: 3, cook: 3, loom: 3, horse: 3, mill: 3, quartz: 3 } });
  Object.assign(s.tools, { axe: 2, saw: true, adze: true, hoe: 2, sickle: 2 }); up('herb', 3); up('cook', 3); up('weave', 4); up('smith', 4); up('fell', 3);
  for (const [sp, dia] of [['pine', 0.29], ['pine', 0.26], ['oak', 0.25]]) s.wood.logs.push({ id: s.nextId++, sp, len: 2.4, dia, kg: Math.round(Math.PI * (dia / 2) ** 2 * 2.4 * TREES[sp].dens), split: false }); s.wood.fire.pine = 60;
  s.kitchen.pot = 1; for (const k of Object.keys(PANTRY)) s.kitchen.hold[k] = 8; s.kitchen.made = { guk: 3, bap: 2, gui: 2 };
  for (const [k, g] of [['chwi', 260], ['pyogo', 180], ['deodeok', 260], ['doraji', 240], ['gosari', 200]]) addHerb(s, k, g, 0.9);
  Object.assign(c, { have: 1, vat: 1, sew: 1, cut: { n: CLOTH.bunch * 2, q: 0.95, d }, tae: [{ q: 0.9, w: 0.82, hang: 0, wet: 0 }, { q: 0.88, w: 0.5, hang: 1, wet: 1 }], yarn: [{ sae: 1, q: 0.9, w: 0.8 }, { sae: 1, q: 0.88, w: 0.8 }], loom: { sae: 1, q: 0.9, w: 0.8, N: CLOTH.rows, rows: [], ready: d, weft: null },
    bolt: [{ id: 1, sae: 1, q: 2, v: 0.8, w: 0.85, c: 0, u: 0 }], wear: [{ id: 2, k: 'jeoksam', sae: 1, q: 2, v: 0.82, w: 0.85, c: 0.56, u: 0.1 }], next: 3, made: { bolt: 2, wear: 1 } });
  s.stats.herbK = { gosari: 1, chwi: 1, pyogo: 1, deodeok: 1, doraji: 1 }; s.stats.forged = 1; fillAsks(s); s.story.feats = FEATS.filter((f) => f.ok(s)).map((f) => f.id); return s;
}
