// 의식주 — 광물·도구·가방 자료 (순수 데이터)
// 나중에 채집(식재료·실)도 같은 "자원 덩이(node)" 틀로 넣는다: kind 로 구분.

// value = 한 근(단위)의 값. 원석 하나를 파내기가 오래 걸리고 어려운 만큼 비싸다
export const ITEMS = {
  stone:     { name: '돌',     value: 2,   color: 0x8a8580 },   // 옛 저장 호환용(광산에는 안 나옴)
  copper:    { name: '구리',   value: 30,  color: 0xd9824a },
  iron:      { name: '철',     value: 70,  color: 0xa9b4c2 },
  silver:    { name: '은',     value: 130, color: 0xe6ecf2 },
  gold:      { name: '금',     value: 260, color: 0xf2c230 },
  ruby:      { name: '홍옥',   value: 520, color: 0xe0304a },
  crystal:   { name: '수정',   value: 400, color: 0x7fe0ff },
  moonstone: { name: '월광석', value: 950, color: 0xc8b8ff },
};

// 광석 덩이 = 갱도 막장(암벽 한 면)을 가로지르는 광맥 한 줄기.
// tier = 필요한 곡괭이 등급, vein = 광맥 반폭(m), yield = 광맥 하나에서 나오는 원석(근), depth = 광맥이 안쪽으로 이어지는 깊이(m)
// hard = 단단함(클수록 덜 깨지고 덜 깎임), floor = 나오기 시작하는 층
// 겉모습: band = 광맥 바탕색(맥석·산화광물), speck = 광물 알갱이 색, metal = 알갱이가 금속 광택, glow = 어둠에서 빛남
export const ORES = {
  copper:    { kind: 'ore', item: 'copper',    tier: 1, vein: [0.09, 0.13], yield: [12, 16], depth: [0.11, 0.14], hard: 1,   floor: 1,  weight: 6, band: 0x3f8f6a, band2: 0x4a4658, speck: 0xc8a040, metal: true, xp: 8 },
  iron:      { kind: 'ore', item: 'iron',      tier: 2, vein: [0.09, 0.13], yield: [10, 14], depth: [0.11, 0.14], hard: 1.4, floor: 3,  weight: 5, band: 0x8a3a22, band2: 0x5a4030, speck: 0x3a3a40, metal: true, xp: 12 },
  silver:    { kind: 'ore', item: 'silver',    tier: 2, vein: [0.07, 0.11], yield: [8, 11],  depth: [0.1, 0.13], hard: 1.7, floor: 7,  weight: 4, band: 0xb8b4aa, band2: 0x55585e, speck: 0xd8dde4, metal: true, xp: 18 },
  gold:      { kind: 'ore', item: 'gold',      tier: 3, vein: [0.05, 0.08], yield: [5, 8],   depth: [0.1, 0.13], hard: 2.0, floor: 10, weight: 3, band: 0xe4ded0, band2: 0xb8a888, speck: 0xf2c230, metal: true, xp: 26 },
  crystal:   { kind: 'ore', item: 'crystal',   tier: 3, vein: [0.08, 0.12], yield: [5, 7],   depth: [0.1, 0.13], hard: 2.0, floor: 13, weight: 2, band: 0xd8e4ec, band2: 0x9ab0c0, speck: 0x7fe0ff, glow: true, xp: 32 },
  ruby:      { kind: 'ore', item: 'ruby',      tier: 4, vein: [0.05, 0.08], yield: [3, 5],   depth: [0.1, 0.12],  hard: 2.6, floor: 15, weight: 2, band: 0xe8e0dc, band2: 0xa89a98, speck: 0xe0304a, glow: true, xp: 45 },
  moonstone: { kind: 'ore', item: 'moonstone', tier: 4, vein: [0.05, 0.07], yield: [2, 4],   depth: [0.1, 0.12],  hard: 3.0, floor: 18, weight: 1, band: 0xd0d8ec, band2: 0x8890b0, speck: 0xc8b8ff, glow: true, xp: 70 },
};

// 막장 면(미터, 점 gw×gh). rock = 겉면 기준 두께. maxDig = 겉면에서 더 들어갈 수 없는 깊이
export const FACE = { w: 2.8, h: 2.1, gw: 56, gh: 42, rock: 0.34, maxDig: 0.45 };
export const DIG = {
  strikeCool: 0.3,    // 곡괭이: 내려친 뒤 다음 휘두르기까지(초)
  strikeCost: [1, 3], // 곡괭이 기력: 힘 0일 때 ~ 힘 1일 때
  chiselCool: 0.3,    // 정: 망치질 간격(초)
  chiselCost: 1,
};

// 곡괭이: level 1부터. power = 곡괭이 한 번에 깨는 양. cost = 다음 단계로 올릴 때 드는 것
export const PICKS = [
  { name: '낡은 곡괭이', tier: 1, power: 1 },
  { name: '구리 곡괭이', tier: 2, power: 2, cost: { money: 300, copper: 8 } },
  { name: '철 곡괭이',   tier: 3, power: 3, cost: { money: 1400, iron: 12 } },
  { name: '금 곡괭이',   tier: 4, power: 4, cost: { money: 4800, gold: 10 } },
  { name: '수정 곡괭이', tier: 4, power: 6, cost: { money: 14000, crystal: 8, ruby: 4 } },
];

export const BAGS = [
  { name: '허리 주머니', size: 30 },
  { name: '천 자루',     size: 60,  cost: { money: 500 } },
  { name: '가죽 가방',   size: 100, cost: { money: 2000 } },
  { name: '광부 배낭',   size: 160, cost: { money: 7000 } },
];

export const STAMINA_MAX = 1000;    // 1레벨 기준 (levelBonus 참고)
export const SPEED = 4.2;         // 걸음(칸/초)
export const REACH = 1.5;         // 곡괭이가 닿는 거리
export const RADIUS = 0.3;        // 광부 몸 반지름
export const NODE_RADIUS = 0.42;  // 광석 덩이 반지름
export const CHECKPOINT = 5;      // 이 층마다 승강기로 바로 갈 수 있다

export const VEIN_CHANCE = 0.35;   // 3층부터 광맥이 나올 확률
export const CHEST_CHANCE = 0.3;   // 2층부터 보물상자가 나올 확률

// 숙련도: level → level+1 에 필요한 경험치
export const xpNeed = (level) => 10 + level * level * 6;
export const levelBonus = (level) => ({
  stamina: 1000 + (level - 1) * 50,
  steady: Math.min(0.5, (level - 1) * 0.05),   // 팔 힘: 오래 들어도 덜 떨린다
});
