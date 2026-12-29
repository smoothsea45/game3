// 의식주 — 하룻밤 (순수): 하루가 끝날 때 일어나는 일을 한 차례로 모은다. 자는 길이 여럿이어도 이것 하나만 부른다
import { rest, weatherOf } from './sim.mjs';
import { basketNight } from './gather.mjs';
import { kitchenNight } from './cook.mjs';
import { clothNight } from './cloth.mjs';
import { asksOf, fillAsks } from './asks.mjs';
import { familyDay } from './family.mjs';

/** 하루를 마치고 다음 날 아침이 된다 → { …rest의 결과, family 가족의 하루, asked 새 부탁이 붙었나 } */
export function night(s) {
  const family = familyDay(s), r = rest(s);      // 가족 셈은 날짜가 바뀌기 전에
  basketNight(s); kitchenNight(s); clothNight(s, weatherOf(s.seed, s.day - 1, 13).kind === '맑음');
  const had = asksOf(s).length; fillAsks(s); return { ...r, family, asked: !had && asksOf(s).length > 0 };
}
