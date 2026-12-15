// 의식주 — 광물·도구·가방 자료 (순수 데이터)
// 나중에 채집(식재료·실)도 같은 "자원 덩이(node)" 틀로 넣는다: kind 로 구분.

export const ITEMS = {
  stone:     { name: '돌',     value: 1,   color: 0x8a8580 },
  copper:    { name: '구리',   value: 5,   color: 0xd9824a },
  iron:      { name: '철',     value: 12,  color: 0xa9b4c2 },
  silver:    { name: '은',     value: 22,  color: 0xe6ecf2 },
  gold:      { name: '금',     value: 45,  color: 0xf2c230 },
  ruby:      { name: '홍옥',   value: 90,  color: 0xe0304a },
  crystal:   { name: '수정',   value: 70,  color: 0x7fe0ff },
  moonstone: { name: '월광석', value: 160, color: 0xc8b8ff },
  gel:       { name: '슬라임 젤', value: 8,  color: 0x7fe07f },
  wing:      { name: '박쥐 날개', value: 14, color: 0x6a5a7a },
  core:      { name: '돌심장',   value: 60, color: 0xff9040 },
};

// 광석 덩이: tier = 캐는 데 필요한 곡괭이 등급, hp = 버티는 힘, drop = [최소, 최대]
// floor = 나오기 시작하는 층, weight = 나올 비중, glow = 어둠에서 빛남
export const ORES = {
  stone:     { kind: 'ore', item: 'stone',     tier: 1, hp: 2,  drop: [1, 2], floor: 1,  weight: 10, rock: 0x6a6560, xp: 1 },
  copper:    { kind: 'ore', item: 'copper',    tier: 1, hp: 3,  drop: [1, 3], floor: 1,  weight: 6,  rock: 0x6a5a50, xp: 2 },
  iron:      { kind: 'ore', item: 'iron',      tier: 2, hp: 5,  drop: [1, 3], floor: 4,  weight: 5,  rock: 0x5a5a62, xp: 3 },
  silver:    { kind: 'ore', item: 'silver',    tier: 2, hp: 6,  drop: [1, 2], floor: 7,  weight: 4,  rock: 0x5a6068, xp: 4 },
  gold:      { kind: 'ore', item: 'gold',      tier: 3, hp: 8,  drop: [1, 2], floor: 10, weight: 3,  rock: 0x625a48, xp: 6 },
  crystal:   { kind: 'ore', item: 'crystal',   tier: 3, hp: 6,  drop: [1, 2], floor: 13, weight: 2,  rock: 0x4a5068, glow: true, xp: 8 },
  ruby:      { kind: 'ore', item: 'ruby',      tier: 4, hp: 10, drop: [1, 2], floor: 15, weight: 2,  rock: 0x58404a, glow: true, xp: 10 },
  moonstone: { kind: 'ore', item: 'moonstone', tier: 4, hp: 12, drop: [1, 1], floor: 18, weight: 1,  rock: 0x4a4868, glow: true, xp: 15 },
};

// 곡괭이: level 1부터. cost = 다음 단계로 올릴 때 드는 것
export const PICKS = [
  { name: '낡은 곡괭이', tier: 1, power: 1 },
  { name: '구리 곡괭이', tier: 2, power: 2, cost: { money: 60, copper: 8 } },
  { name: '철 곡괭이',   tier: 3, power: 3, cost: { money: 250, iron: 12 } },
  { name: '금 곡괭이',   tier: 4, power: 5, cost: { money: 900, gold: 10 } },
  { name: '수정 곡괭이', tier: 4, power: 8, cost: { money: 2500, crystal: 8, ruby: 4 } },
];

export const BAGS = [
  { name: '허리 주머니', size: 20 },
  { name: '천 자루',     size: 40,  cost: { money: 80 } },
  { name: '가죽 가방',   size: 70,  cost: { money: 350 } },
  { name: '광부 배낭',   size: 120, cost: { money: 1200 } },
];

export const STAMINA_MAX = 100;     // 1레벨 기준 (levelBonus 참고)
export const SWING_COST = 2;      // 한 번 휘두를 때 기력
export const SWING_TIME = 0.42;   // 휘두르기 간격(초)
export const SPEED = 4.2;         // 걸음(칸/초)
export const REACH = 1.5;         // 곡괭이가 닿는 거리
export const RADIUS = 0.3;        // 광부 몸 반지름
export const NODE_RADIUS = 0.42;  // 광석 덩이 반지름
export const CHECKPOINT = 5;      // 이 층마다 승강기로 바로 갈 수 있다

// 몬스터: floor 층부터, sight 안에 들어오면 쫓아온다
export const MONSTERS = {
  slime: { name: '슬라임', hp: 3,  speed: 1.3, dmg: 5,  sight: 5, floor: 2,  drop: 'gel',  xp: 3,  radius: 0.32 },
  bat:   { name: '박쥐',   hp: 2,  speed: 2.6, dmg: 6,  sight: 7, floor: 6,  drop: 'wing', xp: 4,  radius: 0.28, fly: true },
  golem: { name: '돌거인', hp: 12, speed: 0.9, dmg: 12, sight: 5, floor: 12, drop: 'core', xp: 12, radius: 0.42 },
};

export const HP_MAX = 50;
export const HURT_TIME = 1.0;      // 맞은 뒤 무적 시간
export const CRIT_BASE = 0.08;     // 치명타 기본 확률
export const CRIT_MULT = 2.5;
export const VEIN_CHANCE = 0.35;   // 3층부터 광맥이 나올 확률
export const CHEST_CHANCE = 0.3;   // 2층부터 보물상자가 나올 확률

// 숙련도: level → level+1 에 필요한 경험치
export const xpNeed = (level) => 10 + level * level * 6;
export const levelBonus = (level) => ({
  stamina: 100 + (level - 1) * 5,
  hp: HP_MAX + (level - 1) * 5,
  crit: Math.min(0.4, CRIT_BASE + (level - 1) * 0.02),
});
