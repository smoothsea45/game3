// 의식주 — 이야기 갈림길 (순수): 새 놀이는 누나의 집(life.mjs), 옛 저장은 하던 이야기(story.mjs). 화면은 이것만 부른다
// 두 이야기는 상태도 자료도 섞이지 않는다: s.life가 있으면 s.story는 null이고, 옛 저장은 그 반대다
import * as OLD from './story.mjs';
import * as LIFE from './life.mjs';
import { FOLK } from './npc.mjs';

const T = (s) => (s.life ? LIFE : OLD);
export { FOLK };
export const { CHAPTERS, SIDES, stepOf, lampReady, lampHour, chestFind } = OLD;
export const LETTER = LIFE.ARRIVAL;
/** 새 놀이를 시작한다 */
export const begin = (s) => LIFE.beginLife(s);
/** 저장을 읽은 뒤 */
export const adopt = (s) => (s.life ? LIFE.adoptLife(s) : OLD.adopt(s));
export const startTalk = (s, id, wx) => T(s).startTalk(s, id, wx);
export const nodeOf = (key, s) => T(s).nodeOf(key, s);
export const lineOf = (s, l) => T(s).lineOf(s, l);
export const optsOf = (s, node, seen) => T(s).optsOf(s, node, seen);
export const endNode = (s, node, i, seen) => T(s).endNode(s, node, i, seen);
export const tickStory = (s) => T(s).tickStory(s);
export const goalText = (s) => T(s).goalText(s);
export const markOf = (s) => T(s).markOf(s);
export const journal = (s) => T(s).journal(s);
/** 할 일의 도움말과 그 일이 부르는 사람 */
export const tipOf = (s) => (s.life ? LIFE.aimOf(s).tip || '' : OLD.stepOf(s).tip || '');
export const callerOf = (s) => (s.life ? LIFE.aimOf(s).who : OLD.stepOf(s).who);
/** 할 일 위에 작게 적는 말(새 이야기는 장이 없어 비운다), 첫 화면의 이어 하기에 적는 말과 그 이야기의 이름 */
export const headOf = (s) => { if (s.life) return ''; const q = OLD.stepOf(s); return `${q.ch}장 · ${OLD.CHAPTERS[q.ch].name}`; };
export const saveText = (s) => (s.life ? LIFE.dateText(s) : `${s.day}일째 · ${OLD.stepOf(s).ch}장`);
export const subtitle = (s) => (s.life ? '첫 품삯' : '루멘데일 이야기');
/** 날짜 글 */
export const dayText = (s) => (s.life ? LIFE.dateText(s) : `${s.day}일째`);
/** 내 손에 곡괭이가 있나 (새 이야기에서는 받거나 사거나, 일할 때 빌린다) */
export const hasPick = (s) => !s.life || !!s.life.pick || s.pick > 1 || !!(s.job && s.job.in);
/** 아직 첫걸음인가 (금빛 표시를 한 번 알려 줄 때) */
export const isNew = (s) => (s.life ? !LIFE.seenScene(s, 'TEMP.ARRIVE') : s.story.step === 0);
/** 가게를 지키는 사람 */
export const keeperOf = (s, type) => (s.life ? { shop: 'shopkeeper', smith: 'blacksmith' } : { shop: 'nuri', smith: 'dodam', mason: 'dolmi' })[type];
