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

// 광석 덩이(암벽 한 면): tier = 필요한 곡괭이 등급, lumps = 묻힌 원석 덩이 수, size = 원석 반지름(m)
// hard = 바위 단단함(클수록 한 번에 덜 깎임), floor = 나오기 시작하는 층, glow = 어둠에서 빛남
export const ORES = {
  copper:    { kind: 'ore', item: 'copper',    tier: 1, lumps: [2, 3], size: [0.09, 0.13], hard: 1,   floor: 1,  weight: 6, rock: 0x6a5a50, stain: 0x3f9a7a, xp: 8 },
  iron:      { kind: 'ore', item: 'iron',      tier: 2, lumps: [2, 3], size: [0.09, 0.13], hard: 1.4, floor: 3,  weight: 5, rock: 0x5a5a62, stain: 0xa8502a, xp: 12 },
  silver:    { kind: 'ore', item: 'silver',    tier: 2, lumps: [2, 2], size: [0.09, 0.13], hard: 1.7, floor: 7,  weight: 4, rock: 0x5a6068, stain: 0x2e323c, xp: 18 },
  gold:      { kind: 'ore', item: 'gold',      tier: 3, lumps: [1, 2], size: [0.09, 0.13], hard: 2.0, floor: 10, weight: 3, rock: 0x625a48, stain: 0xe0d8c4, xp: 26 },
  crystal:   { kind: 'ore', item: 'crystal',   tier: 3, lumps: [1, 2], size: [0.11, 0.15], hard: 2.0, floor: 13, weight: 2, rock: 0x4a5068, glow: true, stain: 0xd0e0f0, xp: 32 },
  ruby:      { kind: 'ore', item: 'ruby',      tier: 4, lumps: [1, 2], size: [0.08, 0.11], hard: 2.6, floor: 15, weight: 2, rock: 0x58404a, glow: true, stain: 0xb84868, xp: 45 },
  moonstone: { kind: 'ore', item: 'moonstone', tier: 4, lumps: [1, 1], size: [0.08, 0.11], hard: 3.0, floor: 18, weight: 1, rock: 0x4a4868, glow: true, stain: 0xa0c0ec, xp: 70 },
};

// 원석 상태: 원석 가까이서 세게 내려친 횟수(dmg)만큼 금이 가고 근 수가 준다
export const QUALITY = [
  { name: '온전한', mult: 1,    color: '#ffd24a' },
  { name: '흠집 난', mult: 0.7, color: '#d8d0c0' },
  { name: '금 간',   mult: 0.45, color: '#e0a050' },
  { name: '부서진',  mult: 0.25, color: '#e06050' },
];

// 암벽 면(미터). 바위 두께 ROCK, 원석 윗면은 바닥에서 원석 크기만큼 솟아 있다
export const FACE = { w: 2.8, h: 2.1, gw: 40, gh: 30, rock: 0.34 };
export const DIG = {
  strikeCool: 0.3,    // 내려친 뒤 다음 휘두르기까지(초)
  strikeCost: [1, 4], // 기력: 힘 0일 때 ~ 힘 1일 때
  pryCost: 2,
  safePower: 0.5,     // 이보다 세게 원석을 치면 금이 간다
  looseAt: 0.8,       // 원석이 이만큼 드러나면 떼어낼 수 있다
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
