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

// 광석 덩이(암벽 한 면): tier = 필요한 곡괭이 등급, pieces = 묻힌 원석 수, size = 원석 하나가 차지하는 칸(=근)
// rockHp = 깊은 암층 한 겹을 깨는 데 드는 타격(겉의 풍화층은 1), floor = 나오기 시작하는 층, glow = 어둠에서 빛남
export const ORES = {
  copper:    { kind: 'ore', item: 'copper',    tier: 1, pieces: [2, 3], size: [2, 4], rockHp: 2, floor: 1,  weight: 6, rock: 0x6a5a50, xp: 3 },
  iron:      { kind: 'ore', item: 'iron',      tier: 2, pieces: [2, 3], size: [2, 4], rockHp: 2, floor: 3,  weight: 5, rock: 0x5a5a62, xp: 4 },
  silver:    { kind: 'ore', item: 'silver',    tier: 2, pieces: [2, 2], size: [2, 4], rockHp: 3, floor: 7,  weight: 4, rock: 0x5a6068, xp: 6 },
  gold:      { kind: 'ore', item: 'gold',      tier: 3, pieces: [1, 2], size: [2, 4], rockHp: 3, floor: 10, weight: 3, rock: 0x625a48, xp: 9 },
  crystal:   { kind: 'ore', item: 'crystal',   tier: 3, pieces: [1, 2], size: [3, 5], rockHp: 3, floor: 13, weight: 2, rock: 0x4a5068, glow: true, xp: 11 },
  ruby:      { kind: 'ore', item: 'ruby',      tier: 4, pieces: [1, 2], size: [2, 3], rockHp: 4, floor: 15, weight: 2, rock: 0x58404a, glow: true, xp: 16 },
  moonstone: { kind: 'ore', item: 'moonstone', tier: 4, pieces: [1, 1], size: [2, 3], rockHp: 4, floor: 18, weight: 1, rock: 0x4a4868, glow: true, xp: 24 },
};

// 원석 상태: 곡괭이로 원석을 건드린 횟수(dmg)만큼 금이 가고 근 수가 준다
export const QUALITY = [
  { name: '온전한', mult: 1,    color: '#ffd24a' },
  { name: '흠집 난', mult: 0.7, color: '#d8d0c0' },
  { name: '금 간',   mult: 0.45, color: '#e0a050' },
  { name: '부서진',  mult: 0.25, color: '#e06050' },
];

// 채굴 도구. stamina = 기력, cool = 다음 동작까지(초), shock = 암벽 균열이 쌓이는 양
export const TOOLS = {
  tap:    { name: '망치로 두드리기', stamina: 0, cool: 0.35, shock: 0.8 },
  chisel: { name: '정과 망치',       stamina: 1, cool: 0.45, shock: 2 },
  pick:   { name: '곡괭이',          stamina: 3, cool: 0.8,  shock: 6 },
};
export const FACE_W = 8;
export const FACE_H = 6;
export const STAB_MAX = 100;   // 균열이 이만큼 쌓이면 무너진다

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

export const STAMINA_MAX = 100;     // 1레벨 기준 (levelBonus 참고)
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
  stamina: 100 + (level - 1) * 5,
  steady: Math.min(0.3, (level - 1) * 0.03),   // 손끝 감각: 균열이 덜 쌓인다
});
