// 의식주 — 광물·도구·가방 자료 (순수 데이터)
// 나중에 채집(식재료·실)도 같은 "자원 덩이(node)" 틀로 넣는다: kind 로 구분.

// value = 한 근(단위)의 값. 캐기가 오래 걸리고 손이 많이 가는 만큼 비싸다
export const ITEMS = {
  stone:     { name: '돌',     value: 2,   color: 0x8a8580 },
  copper:    { name: '구리',   value: 15,  color: 0xd9824a },
  iron:      { name: '철',     value: 35,  color: 0xa9b4c2 },
  silver:    { name: '은',     value: 65,  color: 0xe6ecf2 },
  gold:      { name: '금',     value: 130, color: 0xf2c230 },
  ruby:      { name: '홍옥',   value: 260, color: 0xe0304a },
  crystal:   { name: '수정',   value: 200, color: 0x7fe0ff },
  moonstone: { name: '월광석', value: 480, color: 0xc8b8ff },
};

// 광석 덩이: tier = 캐는 데 필요한 곡괭이 등급, hp = 깨기까지 쌓아야 할 금(곡괭이 힘 단위)
// drop = 보통 등급일 때 근 수 [최소, 최대], floor = 나오기 시작하는 층, weight = 나올 비중, glow = 어둠에서 빛남
export const ORES = {
  stone:     { kind: 'ore', item: 'stone',     tier: 1, hp: 3,  drop: [1, 2], floor: 1,  weight: 10, rock: 0x6a6560, xp: 1 },
  copper:    { kind: 'ore', item: 'copper',    tier: 1, hp: 8,  drop: [2, 3], floor: 1,  weight: 6,  rock: 0x6a5a50, xp: 4 },
  iron:      { kind: 'ore', item: 'iron',      tier: 2, hp: 14, drop: [2, 3], floor: 4,  weight: 5,  rock: 0x5a5a62, xp: 6 },
  silver:    { kind: 'ore', item: 'silver',    tier: 2, hp: 16, drop: [2, 3], floor: 7,  weight: 4,  rock: 0x5a6068, xp: 8 },
  gold:      { kind: 'ore', item: 'gold',      tier: 3, hp: 24, drop: [1, 2], floor: 10, weight: 3,  rock: 0x625a48, xp: 12 },
  crystal:   { kind: 'ore', item: 'crystal',   tier: 3, hp: 22, drop: [1, 2], floor: 13, weight: 2,  rock: 0x4a5068, glow: true, xp: 15 },
  ruby:      { kind: 'ore', item: 'ruby',      tier: 4, hp: 40, drop: [1, 2], floor: 15, weight: 2,  rock: 0x58404a, glow: true, xp: 20 },
  moonstone: { kind: 'ore', item: 'moonstone', tier: 4, hp: 50, drop: [1, 1], floor: 18, weight: 1,  rock: 0x4a4868, glow: true, xp: 30 },
};

// 원석 등급: 흠(빗나간 타격)·깨짐(떼어내다 힘을 너무 줌)이 적을수록 높다. mult = 근 수 배율
export const GRADES = [
  { name: '하품',   mult: 0.5, color: '#9a9080' },
  { name: '보통',   mult: 1,   color: '#d8d0c0' },
  { name: '상품',   mult: 1.6, color: '#8ad0ff' },
  { name: '최상품', mult: 2.5, color: '#ffd24a' },
];

// 곡괭이: level 1부터. cost = 다음 단계로 올릴 때 드는 것
export const PICKS = [
  { name: '낡은 곡괭이', tier: 1, power: 1 },
  { name: '구리 곡괭이', tier: 2, power: 2, cost: { money: 150, copper: 8 } },
  { name: '철 곡괭이',   tier: 3, power: 3, cost: { money: 700, iron: 12 } },
  { name: '금 곡괭이',   tier: 4, power: 5, cost: { money: 2400, gold: 10 } },
  { name: '수정 곡괭이', tier: 4, power: 8, cost: { money: 7000, crystal: 8, ruby: 4 } },
];

export const BAGS = [
  { name: '허리 주머니', size: 30 },
  { name: '천 자루',     size: 60,  cost: { money: 250 } },
  { name: '가죽 가방',   size: 100, cost: { money: 1000 } },
  { name: '광부 배낭',   size: 160, cost: { money: 3500 } },
];

export const STAMINA_MAX = 100;     // 1레벨 기준 (levelBonus 참고)
export const SWING_COST = 2;      // 한 번 내려칠 때 기력
export const PRY_COST = 1;        // 한 번 떼어내려 힘줄 때 기력
export const SWING_TIME = 0.42;   // 휘두르기 간격(초)
export const SPEED = 4.2;         // 걸음(칸/초)
export const REACH = 1.5;         // 곡괭이가 닿는 거리
export const RADIUS = 0.3;        // 광부 몸 반지름
export const NODE_RADIUS = 0.42;  // 광석 덩이 반지름
export const CHECKPOINT = 5;      // 이 층마다 승강기로 바로 갈 수 있다

// 결(내려칠 자리) 폭·바늘 빠르기: 등급이 높을수록 좁고 빠르다. 정확 = 결 가운데 이 비율 안
export const SEAM_WIDTH = [0.26, 0.2, 0.16, 0.13];
export const NEEDLE_SPEED = [0.9, 1.1, 1.3, 1.5];
export const PERFECT_PART = 0.35;
export const VEIN_CHANCE = 0.35;   // 3층부터 광맥이 나올 확률
export const CHEST_CHANCE = 0.3;   // 2층부터 보물상자가 나올 확률

// 숙련도: level → level+1 에 필요한 경험치
export const xpNeed = (level) => 10 + level * level * 6;
export const levelBonus = (level) => ({
  stamina: 100 + (level - 1) * 5,
  seam: Math.min(0.08, (level - 1) * 0.008),   // 손끝 감각: 결이 넓어진다
});
