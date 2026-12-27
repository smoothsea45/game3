// 의식주 — 광물·도구·가방 자료 (순수 데이터)
// 나중에 채집(식재료·실)도 같은 "자원 덩이(node)" 틀로 넣는다: kind 로 구분.

// value = 1kg의 값. 귀한 것일수록 깊은 층·단단한 광맥에 있어 캐기 오래 걸리고 어려운 만큼 비싸다
export const ITEMS = {
  stone:    { name: '잡석',     value: 1,    color: 0x8a8580 },   // 옛 저장 호환용: 지금은 덩이마다 순도(나머지가 잡석)로 친다
  copper:   { name: '구리',     value: 75,   color: 0xd9824a },
  iron:     { name: '철',       value: 165,   color: 0xa9b4c2 },
  crystal:  { name: '루멘석',   value: 220,  color: 0x7fe0f0 },   // 옛 저장 호환: 열쇠는 crystal
  gold:     { name: '금',       value: 600,  color: 0xf2c230 },
  emerald:  { name: '에메랄드', value: 1200,  color: 0x2fb36a },
  ruby:     { name: '루비',     value: 1400,  color: 0xe0304a },
  sapphire: { name: '사파이어', value: 1600,  color: 0x2f5fd8 },
  diamond:  { name: '다이아몬드', value: 3600, color: 0xeaf6ff },
};

// 모암(광맥을 품은 통바위). hard = 곡괭이에 덜 파이는 정도(클수록 단단). chisel = 정으로 쪼아 떼어낼 만한가
// 무른 바위(석회암·대리암)는 곡괭이로 크게 떼어내면 되고, 정으로 잘게 쪼아봐야 소용없다 (실제 채광 방식)
// 단단한 바위(화강암)는 곡괭이가 잘 안 먹혀 조금씩만 파이고, 정으로도 조금씩 떼어진다
export const HOSTS = {
  limestone:  { name: '석회암',     hard: 0.55, chisel: false, spark: 0, color: 0xb2ab9e, look: 'bed' },
  granite:    { name: '화강암',     hard: 1.35, chisel: true,  spark: 1, color: 0x9c9088, look: 'grain' },
  marble:     { name: '대리암',     hard: 0.7,  chisel: true,  spark: 0, color: 0xc4bfb4, look: 'marble' },
  kimberlite: { name: '킴벌라이트', hard: 1.5,  chisel: true,  spark: 0.5, color: 0x5a6664, look: 'breccia' },   // 다이아몬드를 품은 푸른 바위(파이프)
};

// 광석 덩이 = 갱도 막장(암벽 한 면)을 가로지르는 광맥 한 줄기.
// spark = 쇠 곡괭이에 부싯돌처럼 불똥이 튀는 정도: 쇠보다 단단한 석영질(모스 6~7 이상)만. 석회암·대리암은 안 튐,
//   구리·철 광맥은 석영 맥석이 섞여 조금 튐
// tier = 필요한 곡괭이 등급, vein = 광맥 반폭(m), yield = 광맥 하나에서 나오는 원석(kg), depth = 광맥이 안쪽으로 이어지는 깊이(m)
// hard = 단단함(클수록 덜 깨지고 덜 깎임), bond = 금속 광맥을 문 석영 맥석이 질긴 만큼 곡괭이에 더디게 갈라진다, floor = 나오기 시작하는 층, weight = 나올 비율
// 겉모습: band = 광맥 바탕색(맥석), band2 = 둘째 바탕색, speck = 광물 알갱이 색, metal = 금속 광택, glow = 보석(반짝임), lum = 스스로 빛난다(루멘석)
// host = 모암 고를 비율 (실제로 그 광물이 나는 바위)
//   구리·철: 석회암과 화강암이 닿은 곳(스카른) / 석영·금: 화강암 속 석영맥 / 에메랄드: 화강암 페그마타이트
//   루비·사파이어: 대리암 속 강옥 / 다이아몬드: 킴벌라이트 파이프
export const ORES = {
  copper:   { kind: 'ore', spark: 0.4, item: 'copper',   tier: 1, vein: [0.09, 0.13],  yield: [6, 8], depth: [0.198, 0.252], hard: 1,   floor: 1,  weight: 6, band: 0x3f8f6a, band2: 0x4a4658, speck: 0xc8a040, rust: [0x3f9277, 1], metal: true, xp: 8,  host: { limestone: 0.6, granite: 0.4 } },
  iron:     { kind: 'ore', spark: 0.6, item: 'iron',     tier: 2, vein: [0.09, 0.13],  yield: [5, 7], depth: [0.198, 0.252], hard: 1.4, bond: 1.28, floor: 3,  weight: 5, band: 0x8a3a22, band2: 0x5a4030, speck: 0x3a3a40, rust: [0x96452a, 0.9], metal: true, xp: 12, host: { limestone: 0.5, granite: 0.5 } },
  crystal:  { kind: 'ore', spark: 1, item: 'crystal',  tier: 2, vein: [0.08, 0.12],  yield: [4, 5],  depth: [0.18, 0.234],  hard: 1.8, floor: 5,  weight: 4, band: 0xc4e8ec, band2: 0x7fb0c2, speck: 0x9cf4ff, glow: true, lum: true, xp: 18, host: { granite: 1 } },
  gold:     { kind: 'ore', spark: 0.8, item: 'gold',     tier: 3, vein: [0.05, 0.08],  yield: [2, 4],   depth: [0.18, 0.234],  hard: 2.0, bond: 2.7, floor: 8,  weight: 3, band: 0xe4ded0, band2: 0xb8a888, speck: 0xf2c230, rust: [0x8a6232, 0.6], metal: true, xp: 26, host: { granite: 1 } },
  emerald:  { kind: 'ore', spark: 1, item: 'emerald',  tier: 3, vein: [0.05, 0.08],  yield: [2, 2],   depth: [0.18, 0.216],  hard: 2.3, floor: 11, weight: 2, band: 0xd6d2c4, band2: 0x5a5448, speck: 0x2fb36a, glow: true, xp: 40, host: { granite: 1 } },
  ruby:     { kind: 'ore', spark: 1, item: 'ruby',     tier: 4, vein: [0.05, 0.07],  yield: [2, 2],   depth: [0.18, 0.216],  hard: 2.6, floor: 13, weight: 2, band: 0xe8e0dc, band2: 0xa89a98, speck: 0xe0304a, glow: true, xp: 48, host: { marble: 1 } },
  sapphire: { kind: 'ore', spark: 1, item: 'sapphire', tier: 4, vein: [0.045, 0.07], yield: [2, 2],   depth: [0.18, 0.216],  hard: 2.7, floor: 15, weight: 2, band: 0xe2e0dc, band2: 0x9a9ca8, speck: 0x2f5fd8, glow: true, xp: 56, host: { marble: 1 } },
  diamond:  { kind: 'ore', spark: 1, item: 'diamond',  tier: 4, vein: [0.04, 0.06],  yield: [1, 2],   depth: [0.18, 0.216],  hard: 3.3, floor: 18, weight: 1, band: 0x3e4a4c, band2: 0x2a3234, speck: 0xf2faff, glow: true, xp: 90, host: { kimberlite: 1 } },
};

// 들어갈수록(층이 깊을수록) 같은 광석도 광맥이 단단해지고 양이 많아진다 (실제: 겉은 풍화된 산화대라 무르지만
// 금속이 빗물에 씻겨 빠져 있고, 깊은 곳은 신선한 단단한 암석에 금속이 그대로 남아 있다)
// d = 그 광석이 처음 나오는 층보다 몇 층 더 깊은가
export const depthScale = (d) => ({ hard: Math.min(2, 0.75 + 0.065 * d), yield: Math.min(2.2, 1 + 0.08 * d) });

// 막장 면(미터, 점 gw×gh). rock = 겉면 기준 두께. maxDig = 겉면에서 더 들어갈 수 없는 깊이
export const FACE = { w: 2.8, h: 2.1, gw: 56, gh: 42, rock: 0.34, maxDig: 0.45 };
export const DIG = {
  strikeCool: 0.7,    // 곡괭이: 내려친 뒤 다시 내려칠 수 있을 때까지(초). 힘은 그동안에도 모인다(끊기지 않게)
  strikeCost: [1.1, 3.3], // 곡괭이 기력: 힘 0일 때 ~ 힘 1일 때
  power0: 0.08,       // 누르자마자 힘
  // 곡괭이가 제일 잘 먹히는 힘 구간(숙련도 따라 넓어짐, levelBonus.sweet): 초보 70~80% → 숙련 60~90%. 끝까지 치켜들면 빗맞고 힘이 샌다
  sweet0: [0.7, 0.8], sweet1: [0.6, 0.9],
  fill0: 1.65,        // 초보: 힘이 0.08→1 차오르는 데 걸리는 초 (숙련될수록 빨라진다, levelBonus.fill). 길면 치고 기다리는 사이에 가락이 끊긴다
  chiselCool: 0.7,    // 정: 망치질 간격(초)
  chiselCost: 1,
};

// 곡괭이: level 1부터. power = 곡괭이 한 번에 깨는 양(좋을수록 광맥에 금이 빨리 감). need = 들 수 있는 숙련도(무거운 곡괭이는 힘이 있어야 든다). cost = 올릴 때 드는 것
// 재질은 현실대로 쇠: 구리·금은 물러서 바위를 치면 끝이 뭉개진다(청동기 광부도 구리가 아니라 청동 곡괭이를 썼다). 무뎌진 끝은 대장간에서 다시 벼리고, 날에 강철을 붙였다
// (강철 곡괭이의 석영 = 쇠를 붙일 때 뿌리는 규사. 4kg은 게임 편의로 많다)
export const PICKS = [
  { name: '낡은 곡괭이', tier: 1, power: 1, need: 1 },
  { name: '벼린 곡괭이', tier: 2, power: 2, need: 3,  cost: { money: 540 } },
  { name: '철 곡괭이',   tier: 3, power: 3, need: 6,  cost: { money: 1400, iron: 6 } },
  { name: '강철 날 곡괭이', tier: 4, power: 4, need: 10, cost: { money: 5200, iron: 14 } },
  { name: '강철 곡괭이', tier: 4, power: 6, need: 14, cost: { money: 14000, iron: 15, crystal: 4 } },
];

export const BAGS = [
  { name: '아마 자루',     size: 30 },
  { name: '천 배낭',     size: 60,  cost: { money: 500 } },
  { name: '큰 천 배낭',  size: 100, cost: { money: 2000 } },
  { name: '가죽 배낭',   size: 160, cost: { money: 7000 } },
];

export const STAMINA_MAX = 1000;    // 1레벨 기준 (levelBonus 참고)
// 하루 살림: 방세·등잔 기름은 자고 일어날 때마다 낸다. 못 낸 만큼 빚이 된다
// (옛 광부도 초·연장 값을 제 돈으로 대고 늘 빚에 쪼들렸다). 값은 고정 — 숙련될수록 같은 기력으로 더 벌어 남는다
export const LIVING = { rent: 80, oil: 30 };
// 배: 일할수록(기력을 쓸수록) 꺼지고 밤새 조금 더 꺼진다. 끼니는 집에서, 여행빵은 상점에서 사서 들고 다니며 먹는다
// 배가 고프면 연장 힘이 빠지고 자도 기력이 덜 찬다
export const FOOD = {
  home: { name: '집에서 한 끼', price: 60, full: 50 },
  rice: { name: '여행빵', price: 18, full: 15 },
  stew: { name: '스튜', price: 40, full: 60 },              // 헤이젤의 솥 (낮~저녁)
  own:  { name: '내 부엌에서 한 끼', price: 35, full: 50 },   // 내 집에서 지어 먹으면 싸다
};
export const HUNGER = {
  start: 80, perStamina: 0.05, night: 15,
  weak: 30, weakMin: 0.6,      // 배가 이 아래면 연장 힘이 줄어 0에서 weakMin배
  restFull: 40, restMin: 0.5,  // 잘 때 배가 이 아래면 기력이 덜 찬다 (0이면 restMin만큼)
  carry: 6,                    // 여행빵은 이만큼까지 들고 다닌다
};
export const DEBT_RATE = 0.05;   // 빚 하루 이자
export const START_MONEY = 200;
// ---- 채석장 (마을 동쪽 밖) ----
// 석재: 무른 돌(석회암·대리석)은 곡괭이로 덩어리 둘레(위·양옆)에 홈을 파고 바닥에 쐐기를 박아 떼어 낸다(로마 채석 방식).
// 단단한 돌(화강암)은 정으로 둘레에 구멍을 한 줄로 뚫고 구멍마다 쐐기를 박아 쪼갠다(쐐기·깃 plug and feathers).
// 떼어 낸 돌은 썰매에 실어 직접 끌고 마을 석재 마당에 판다. density = kg/m³, value = 1kg 값, need = 뜰 수 있는 숙련도
export const STONES = {
  limestone: { name: '석회암', host: 'limestone', soft: true,  density: 2500, value: 1.8, need: 1, xp: 0.04 },
  granite:   { name: '화강암', host: 'granite',   soft: false, density: 2650, value: 2.7, need: 1, xp: 0.06 },
  marble:    { name: '대리석', host: 'marble',    soft: true,  density: 2700, value: 5, need: 5, xp: 0.08 },
};
// 떠낼 덩어리 크기(m): w 가로 · h 높이 · d 안쪽 깊이
export const BLOCKS = [
  { name: '작은 돌', w: 0.4, h: 0.3, d: 0.3 },
  { name: '중간 돌', w: 0.6, h: 0.4, d: 0.4 },
  { name: '큰 돌',   w: 0.9, h: 0.55, d: 0.5 },
];
export const QUARRY = {
  top: 0.75,        // 덩어리 윗변 높이(면 위에서 m, 아래로 갈수록 큼)
  band: 0.08,       // 홈 너비: 덩어리 바깥쪽으로
  holeGap: 0.16,    // 화강암 구멍 간격 (현실: 손으로 뜨는 돌은 10~20cm 간격)
  holeDepth: 0.08,  // 쐐기를 박을 구멍 깊이
  wedgeGap: 0.2,    // 무른 돌 바닥 쐐기 간격
  wedgeLead: 0.4,   // 쐐기 하나만 먼저 깊이 박을 수 없다 (가장 덜 박힌 쐐기보다 이만큼까지)
  chipMax: 0.5,     // 덩어리 안쪽을 잘못 쳐서 깨 먹을 수 있는 최대 비율
};
// 썰매: 혼자 끌 수 있는 무게는 숙련도(힘)만큼. 무거울수록 느리고 1m마다 기력이 든다
// (현실: 마른 땅 나무 썰매는 무게의 0.3~0.5배 힘이 들어 수백 kg은 여럿이나 굴림목·소가 끌었다 — 혼자 끄는 건 게임 편의)
export const SLED = { cap0: 280, capLv: 45, perKgM: 0.012, rope: 1.5, grab: 2.0 };
export const SPEED = 3.0;         // 잰걸음(칸/초, 1칸 ≈ 1.6m → 4.8m/초)
export const RUN = 4.4;           // 달리기
// 하루 시계: 게임 한 시간 = 실제 hour초. wake 기상, late에 멈춤(잠들어야 다음 날), 가게는 open~close시
export const CLOCK = { hour: 70, start: 7.4, wake: 7, late: 25.5, open: 6, close: 22 };
export const RUN_COST = 0.15;     // 달릴 때 한 칸마다 드는 기력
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
  steady: Math.min(0.5, (level - 1) * 0.05),   // (옛 값) 팔 힘: 오래 들어도 덜 떨린다
  arm: Math.min(1.5, 0.5 + (level - 1) * 0.06),          // 곡괭이 힘: 초보는 광맥에 금 내기가 더디다
  chisel: Math.min(3, 1 + (level - 1) * 0.12),            // 정 솜씨: 숙련될수록 한 번에 더 많이 깎아낸다 (곡괭이와 무관)
  edge: Math.min(1, 0.45 + (level - 1) * 0.04),           // 정 끝 다루기: 금이 안 간 생바위도 먹히는 정도. 숙련 15면 곡괭이로 금을 내지 않아도 정만으로 캔다
  chiselCool: Math.max(0.36, DIG.chiselCool - (level - 1) * 0.024),   // 망치질 간격(초): 숙련될수록 빠르다
  sway: Math.max(0.35, 1.7 - (level - 1) * 0.09),        // 팔 떨림 배율: 초보일수록 크게 흔들린다
  scatter: Math.max(0.004, 0.045 - (level - 1) * 0.0035), // 내려친 곳이 겨눈 곳에서 빗나가는 정도(m)
  ctrl: Math.min(1, (level - 1) / 14),                    // 손놀림(0~1): 연장을 겨눈 곳으로 옮기는 빠르기·정확함
  ...pickRhythm(level),
});
// 곡괭이 박자: 숙련될수록 잘 먹히는 힘 구간이 넓어지고 힘이 빨리 찬다.
// 가장 빠를 때(숙련 15)는 누르는 순간부터 차오른 힘이 잘 먹히는 구간에 닿는 때 = 곡괭이를 다시 내려칠 수 있는 때 → 쉼 없이 이어 친다
function pickRhythm(level) {
  const k = Math.min(1, Math.max(0, (level - 1) / 14));
  const sweet = [DIG.sweet0[0] + (DIG.sweet1[0] - DIG.sweet0[0]) * k, DIG.sweet0[1] + (DIG.sweet1[1] - DIG.sweet0[1]) * k].map((v) => Math.round(v * 1000) / 1000);
  const fast = DIG.strikeCool / (DIG.sweet1[0] - DIG.power0);
  return { sweet, fill: Math.round((DIG.fill0 + (fast - DIG.fill0) * k) * 1000) / 1000 };
}

// ---- 숲 (마을 남문 밖) · 벌목 ----
// 나무: dens = 갓 벤 생나무 kg/m³ (확실하지 않음: 소나무 생재 800 안팎, 참나무 생재 1000 안팎 — 물기에 따라 크게 다름)
// hard = 도끼·톱이 더디게 먹히는 정도, value = 통나무 kg당 값, xp = 벌목 숙련 경험치(kg당)
export const TREES = {
  pine: { name: '소나무', dens: 820, hard: 1, value: 1.7, xp: 0.03 },
  oak:  { name: '참나무', dens: 1000, hard: 1.6, value: 2.6, xp: 0.045 },
};
// 도끼질: 줄기 둘레를 sectors칸으로 나눠 선 쪽 칸이 파인다(옆 칸은 반만).
// 넘어갈 쪽에 먼저 홈(수구)을 지름 notchMin 이상 파고 반대쪽을 베어 들어가면(추구) 홈 쪽으로 넘어간다.
// 홈 없이 베면 아무 쪽(대개 덜 붙은 쪽)으로 갑자기 넘어가고 밑동이 쪼개진다(현실: 바버체어).
export const FOREST = {
  sectors: 12,
  cutK: 0.023,       // 도끼 한 번에 파이는 깊이(m) 계수 = cutK × 힘^0.8 × 도끼 × 숙련 ÷ 단단함 × beat
  beat: [0.8, 0.8, 1.4],   // 도끼 세 번이 한 벌: 위를 비스듬히 → 아래를 눕혀 → 가운데를 쳐 도끼밥을 떼어 낸다 (현실의 찍는 차례)
  notchMin: 0.25,    // 홈 깊이(지름 비율)
  hinge: 0.14,       // 남은 단면이 이 비율 아래면 넘어간다
  fallT: 2.4,        // 넘어가기 시작해서 땅에 닿기까지(초)
  hit: 300,          // 넘어가는 나무에 맞으면 잃는 기력
  logLen: 2.4,       // 토막 길이(m): 한 칸 기둥감 (확실하지 않음: 시골집 기둥 2.1~2.7m)
  poleDia: 0.2,      // 이보다 가는 토막은 서까래감
  sawK: 40,          // 톱질 횟수(밀고 당기기 한 번) = 지름(m) × sawK × 단단함 ÷ 톱 솜씨
  limbCost: 1.8,     // 가지 하나 치는 기력
  bole: 0.82,        // 나무 높이 중 토막을 낼 수 있는 줄기 비율
  regrow: 5,         // 그루터기 자리에 새 나무가 서기까지(일) — 게임 편의(현실은 수십 년)
  swingCost: [2, 5], // 도끼 기력: 힘 0 ~ 1
  sawCost: 1.4,      // 톱질 한 번 기력
  cool: 0.3,         // 박힌 도끼를 뽑아 다시 치켜들기까지(초)
};
// 몸일의 가락: 누르면 연장을 들고(밀고) 놓으면 내리친다(당긴다). 연장이 풀리는 때에 바로 이어 들면 가락이 붙어 조금씩 더 잘 먹힌다. 끊겨도 벌은 없다
// lift = 다 치켜들기까지(초) [처음, 숙련], haul = 톱을 한 번 밀거나 당기는 초, rest = 박힌 연장이 풀리기까지, least = 살짝 눌러도 이만큼은 들고 친다
// slack = 풀린 뒤 이만큼 안에 이어 들면 가락, hang = 다 치켜든 채 이만큼 넘게 머물면 끊긴다, gain = 가락 하나에 더 먹히는 정도(max까지)
export const BEAT = { lift: [0.50, 0.34], haul: [0.44, 0.32], rest: 0.27, least: 0.5, slack: 0.42, hang: 0.55, max: 8, gain: 0.03 };
export const AXES = [
  { name: '도끼',      power: 1,   need: 1, cost: { money: 120 } },
  { name: '쇠도끼',    power: 1.4, need: 4, cost: { money: 900, iron: 3 } },
  { name: '강철 도끼', power: 1.9, need: 9, cost: { money: 3800, iron: 8 } },
];
export const TOOLS = {
  saw:  { name: '톱',   cost: { money: 180 } },
  adze: { name: '자귀', cost: { money: 150 } },   // 통나무를 깎아 기둥을 다듬는 연장
  hoe:  { name: '약초괭이', cost: { money: 90 } },    // 뿌리를 캐는 연장 (벼려 만들면 더 잘 든다)
};
// 생활 숙련(마비노기·킹덤컴처럼 하는 만큼 오른다): 벌목·목수
export const SKILLS = { fell: '벌목', carp: '목수', smith: '대장일', herb: '약초', cook: '요리', weave: '직조' };
export const skillNeed = (lv) => 8 + lv * lv * 5;
export const skillBonus = (lv) => ({
  power: Math.min(1.6, 0.6 + (lv - 1) * 0.07),   // 도끼·자귀가 먹히는 힘
  saw: Math.min(1.8, 0.8 + (lv - 1) * 0.08),     // 톱질 한 번에 켜는 양
  zone: Math.min(0.34, 0.16 + (lv - 1) * 0.015), // 박자를 맞출 너그러움(초)
  work: Math.min(1.8, 0.8 + (lv - 1) * 0.08),    // 집 짓는 일 한 번의 양
  hand: Math.min(1.7, 0.9 + (lv - 1) * 0.07),    // 약초 뜯고 괭이질하는 손놀림
});

// ---- 집 짓기 (마을 동남쪽 집터) ----
// 오두막 두 칸: 정면 2칸(한 칸 2.1m) × 측면 1칸. 주춧돌 위에 기둥 6개, 보·도리, 서까래, 밀짚 지붕, 흙벽(나무 뼈대에 외를 엮어 흙을 바르는 중세 유럽 시골집과 같다)
// (현실: 민가는 터 닦기 → 기단·주춧돌 → 치목 → 기둥 세우기·보 얹기(상량) → 서까래·지붕 → 벽 순. 이웃이 품앗이로 몇 주.
//  혼자 짓는 것·재료 양은 게임 편의)
// how: rhythm = 박자 맞춰 누르기, swing = 누르고 있다 알맞은 힘에서 놓기, heave = 누르고 버티기(너무 오래 버티면 미끄러짐)
// work = 자리마다 해야 할 일의 양, need = 그 단계를 시작할 때 쓰는 재료
export const HOUSE = {
  price: 1500,
  x: 19.6, z: 14.6, w: 4.2, d: 2.8,   // 마을 동남쪽 빈 땅, 남향(문이 +z)
  stages: [
    { key: 'level', name: '터 다지기',        how: 'rhythm', work: 5,  need: {},                       verb: '땅 다지기' },
    { key: 'base',  name: '주춧돌 놓기', how: 'heave',  work: 4,  need: { stone: 900 },           verb: '돌 들어 놓기' },
    { key: 'hew',   name: '기둥 다듬기',      how: 'swing',  work: 5,  need: { post: 6 }, tool: 'adze', verb: '자귀질' },
    { key: 'frame', name: '기둥·보 세우기',   how: 'heave',  work: 5,  need: { beam: 3 },              verb: '들어 세우기' },
    { key: 'roof',  name: '서까래·짚 지붕 얹기', how: 'rhythm', work: 5,  need: { pole: 8, thatch: 40 },  verb: '짚 얹기' },
    { key: 'wall',  name: '흙벽 바르기',      how: 'rhythm', work: 5,  need: { clay: 30 },             verb: '흙 바르기' },
  ],
  cost: { rhythm: 1.6, swing: 3.5, heave: 5 },   // 일 한 번(양 1)에 드는 기력
  post: 0.2, beam: 0.24,                          // 기둥감·보감 통나무 지름(m) 이상
};
// 상점에서 집터로 날라다 주는 재료 (나중엔 직접: 밀짚 = 농사, 흙 = 흙 구덩이)
export const SUPPLY = {
  thatch: { name: '밀짚 단', price: 6, pack: 10 },
  clay:   { name: '진흙 한 짐', price: 5, pack: 10 },
};

// ---- 약초·버섯·뿌리 (채집) ----
// how: snap = 줄기를 쥐고 당겨 꺾기, leaf = 잎자루 따기, twist = 비틀어 떼기, dig = 약초괭이로 둘레 흙을 걷고 뿌리 뽑기
// g = 낱개 하나 무게(g, 큰 것 기준), value = 상점·여관에 파는 값(100g), wait = 다시 나기까지(일) [조금 남겼을 때, 다 땄을 때]
// 이 세계의 약초는 현실의 풀을 본떴다: 용꼬리순 = 고사리(유럽·북미의 타조고비처럼 말린 순을 삶아 먹는다), 실버리프 = 참취, 등불버섯 = 표고, 만드라고라 = 더덕, 람피온 = 람피온초롱꽃(뿌리를 먹는 실제 유럽 채소. 도라지와 같은 초롱꽃과)
// 현실: 고사리는 순이 펴지기 전 연한 데서 꺾고, 참취는 가운데 새순과 잎 몇 장을 남겨야 또 난다. 표고는 죽은 참나무에 나며
//   밑동을 비틀어 뗀다(오리건주립대·코넬대 재배 안내). 뿌리는 둘레 흙부터 살살 걷어야 상하지 않는다.
//   철이 저마다 다르고(고사리·참취 봄, 표고 봄·가을, 더덕·도라지 가을) 뿌리가 자라는 데 몇 해가 걸리지만 게임에서는 늘, 며칠 만에 난다 (게임 편의)
export const HERBS = {
  gosari:  { name: '용꼬리순', how: 'snap',  verb: '꺾기',   g: 15,  value: 22, wait: [2, 4], where: '숲의 볕 드는 빈터', desc: '용이 꼬리를 만 모양. 날로는 못 먹고, 삶아서 하룻밤 우린다' },
  chwi:    { name: '실버리프', how: 'leaf',  verb: '따기',   g: 7,   value: 26, wait: [2, 4], where: '큰 나무 그늘', desc: '잎 뒤가 은빛이다. 쌉쌀하고 향이 짙어 어디에나 어울린다' },
  pyogo:   { name: '등불버섯', how: 'twist', verb: '비틀어 따기', g: 30, value: 34, wait: [1, 1], where: '쓰러진 참나무 · 비 온 뒤', desc: '갓이 은은히 빛난다. 덜 핀 것이 좋고, 국물이 깊어진다' },
  deodeok: { name: '만드라고라', how: 'dig',   verb: '캐기',   g: 120, value: 60, wait: [5, 5], where: '숲 덤불 · 큰 나무 둘레', desc: '뽑으면 비명을 지른다. 두들겨 펴서 구우면 순하다' },
  doraji:  { name: '람피온',   how: 'dig',   verb: '캐기',   g: 80,  value: 45, wait: [5, 5], where: '볕 드는 풀밭 · 보랏빛 꽃', desc: '종을 닮은 꽃의 뿌리. 쓴맛은 소금에 문질러 뺀다' },
};
// 채집 수치. 포기 안의 치수는 미터
export const HERB = {
  reach: 1.0,                 // 곁에 서는 거리(칸)
  stand: 0.54, standDig: 0.68, // 포기에서 무릎 꿇는 자리까지(m): 손으로 딸 때·호미로 팔 때
  cost: { snap: 1.2, leaf: 0.7, twist: 1.5, hoe: [1.6, 4.4], pull: 3 },   // 기력
  grid: 46, span: 0.69,       // 흙 구덩이: 한 변 칸 수·길이(m)
  scoop: [0.030, 0.095], len: 0.19, half: 0.066,   // 괭이가 파고드는 깊이(힘 0 ~ 1)·당기는 길이·날 반폭
  slope: 1.75,                // 흙이 무너지지 않는 비탈(기울기, 60° 남짓)
  hoeCool: 0.42,              // 괭이를 다시 치켜들기까지(초)
  loose: 0.42,                // 뿌리를 문 흙이 이만큼 아래면 통째로 빠진다
  rainFor: 3,                 // 비 온 뒤 버섯이 돋아 스러지기까지(일)
  hoeK: [0, 0.9, 1.0, 1.12, 1.28],                // 괭이 품질(거친·쓸 만한·잘 벼린·명품)만큼 흙이 잘 먹힌다
  cap: 3000,                  // 약초 바구니에 드는 무게(g)
  wilt: { gosari: 0.16, chwi: 0.2, pyogo: 0.12, deodeok: 0.04, doraji: 0.04 },   // 하루에 시드는 정도
};

// ---- 부엌·요리 ---- (우리 집 서쪽 마당: 돌 셋을 괴고 무쇠솥을 걸었다)
// 자리: 솥 가운데(칸)와 앉은이가 보는 쪽 ry(0 = 남쪽). 나머지 치수는 미터, x = 앉은이 왼쪽, z = 앞 (솥 가운데에서)
export const KITCHEN = {
  at: [{ x: 2.1, z: 9.3, ry: 0 }], reach: 1.15,
  seat: 0.66,                       // 앉는 자리: 솥 뒤로 이만큼
  board: [0.54, -0.33], grill: [-0.54, -0.33],     // 도마(왼쪽)·화로(오른쪽)
};
// 찬장에 두고 쓰는 것 (상점에서 산다)
export const PANTRY = {
  rice: { name: '보리', unit: '컵', cost: 14 },
  jang: { name: '양젖 치즈', unit: '덩이', cost: 8 },
  salt: { name: '소금', unit: '줌', cost: 4 },
  oil:  { name: '호두기름', unit: '병', cost: 12 },
  honey: { name: '꿀', unit: '숟갈', cost: 9 },
};
// 음식: herb = 드는 약초(g), use = 찬장에서 드는 것, steps = 차례로 하는 일(cook.mjs), full = 배, fx = 그날 하루의 기운
// 현실: 맑은 수프는 은근한 불에 우리고(팔팔 끓이면 탁하다), 치즈는 뜨거운 물에 풀되 팔팔 끓이면 엉긴다, 통보리는 센불 → 넘치기 전에 불을 빼고 → 졸이고 → 뜸, 억센 뿌리는 두들겨 펴서 기름과 꿀을 발라 약한 숯불에,
//   쓴 뿌리는 소금에 주물러 쓴물을 빼고, 고사리순은 삶아 하룻밤 우린다. 시간만 몇십 초로 줄였다 (게임 편의)
export const DISHES = {
  guk:    { name: '등불버섯 수프', herb: { pyogo: 110 },   use: { salt: 1 },         steps: ['cut', 'soup'],    full: 35, fx: 'light',  desc: '은근한 불에 맑게 우린다' },
  toen:   { name: '허브 치즈 수프', herb: { chwi: 50 },     use: { jang: 1 },         steps: ['cut', 'toen'],    full: 40, fx: 'slow',   desc: '치즈를 녹이고, 잎은 잠깐만' },
  bap:    { name: '실버리프 보리 필라프', herb: { chwi: 40 },     use: { rice: 2, oil: 1 }, steps: ['bap'],            full: 65, fx: 'arm',    desc: '센불에 올려 졸이고 뜸을 들인다' },
  gui:    { name: '꿀 바른 만드라고라', herb: { deodeok: 90 },  use: { oil: 1, honey: 1 }, steps: ['pound', 'grill'], full: 45, fx: 'vigor',  desc: '두들겨 펴서 숯불에 굽는다' },
  dora:   { name: '람피온 볶음', herb: { doraji: 70 },   use: { salt: 1, oil: 1 }, steps: ['rub', 'fry'],     full: 30, fx: 'breath', desc: '소금에 주물러 쓴물을 뺀다' },
  blanch: { name: '용꼬리순 삶기', herb: { gosari: 80 },   use: {},                  steps: ['blanch'],         pre: true, got: '삶은 용꼬리순', desc: '삶아서 하룻밤 물에 우린다' },
  gosa:   { name: '용꼬리순 볶음', soak: true,             use: { salt: 1, oil: 1 }, steps: ['fry'],            full: 40, fx: 'sleep',  desc: '우린 용꼬리순을 호두기름에 볶는다' },
  // 음식이 아니라 솥 일: 오래 비워 둔 무쇠솥은 녹을 벗기고, 달군 채 호두기름을 얇게 먹여 길을 들인다 (현실: 말리고 바르고 태우기를 여러 번 되풀이한다. 한 번은 게임 편의. 호두기름은 아마씨·들기름처럼 굳는 기름이라 길들이기에 맞다)
  season: { name: '솥 길들이기',  herb: {},               use: { oil: 1 },          steps: ['scrub', 'season'], tame: true,            desc: '녹을 벗기고, 달궈서 호두기름을 먹인다' },
};
// 먹은 날 하루의 기운: v = 솜씨 0~3마다
export const MEAL_FX = {
  light:  { name: '속이 편하다', v: [0.06, 0.10, 0.14, 0.18], text: '기력이 $% 덜 든다' },
  slow:   { name: '든든하다',    v: [0.20, 0.30, 0.40, 0.50], text: '배가 $% 천천히 꺼진다' },
  arm:    { name: '팔심',        v: [0.05, 0.08, 0.11, 0.15], text: '연장 힘 +$%' },
  vigor:  { name: '기운이 돈다', v: [0.08, 0.13, 0.18, 0.24], text: '먹는 대로 기력 +$%' },
  breath: { name: '숨이 트인다', v: [0.10, 0.16, 0.22, 0.30], text: '갱에서 기력이 $% 덜 든다' },
  sleep:  { name: '깊은 잠',     v: [0.05, 0.08, 0.11, 0.15], text: '자고 나면 기력이 $% 더 찬다' },
};
export const DISH_Q = ['서툰', '먹을 만한', '맛깔난', '기막힌'];
export const COOK = {
  hold: 12,                          // 찬장에 두는 한 가지 (개)
  pack: 3,                           // 싸 들고 다니는 음식
  logs: 5, catch: 1.5, burn: 36, log: 0.31, ember: 0.10,   // 장작: 한 번에 때는 수·불붙는 초·타는 초·하나의 불기운·숯불 하나의 불기운
  spill: [1.12, 0.62],               // 이보다 세게 끓으면 넘친다 [뚜껑을 열었을 때, 덮었을 때]
  grade: [0.42, 0.68, 0.86],         // 솜씨 1·2·3이 되는 몫
  // 칼질: n 덩이, L 길이(m), w 알맞은 두께, v 칼이 나아가는 빠르기(m/초)
  cut: { pyogo: { n: 4, L: [0.062, 0.076], w: 0.0125, v: 0.026 }, chwi: { n: 2, L: [0.20, 0.22], w: 0.040, v: 0.080 } },
};

// ---- 직조·옷 ---- (우리 집 서쪽 마당: 집 뒤 은쐐기밭 → 남쪽 헛간의 베틀과 작업대)
// 은쐐기풀 = 모시(쐐기풀과)를 본뜬 이 세계의 풀. 유럽에서도 쐐기풀로 천을 짰다(확실함: 중세~1차 대전 때 쐐기풀 천). 하늘잎 = 쪽·대청 같은 파란 물감 풀
// 현실의 차례(모시짜기): 베기 → 껍질을 벗겨 훑기 → 물에 적셔 볕에 바래기(네댓 번) → 째기 → 삼기(잇기) → 날기·매기 → 짜기. 물들이기는 파란 풀물에 담갔다 바람을 쐬면 푸르러진다
//   게임 편의: 시간 단축, 날기·매기(날실을 가지런히 풀 먹여 감는 일)는 하룻밤으로 줄임, 풀이 며칠 만에 자람(현실은 한 해 세 번), 한 감 = 옷 한 벌
// 자리: 칸. ry 0 = 앉은이가 남쪽을 본다. 나머지 치수는 미터
export const YARD = {
  loom: { x: 2.02, z: 12.05, ry: 0, seat: 0.33 },         // 바디 자리. 앉는 곳은 그 북쪽 seat(m): 엉덩이는 0.27m 더 뒤에 온다
  bench: { x: 2.05, z: 14.05, ry: 0, seat: 0.42 },        // 작업대 가운데. 남쪽 가장자리에 걸터앉는다
  rack: { x: 1.16, z: 14.1, ry: Math.PI / 2, len: 2.3 },  // 건조대
  vat: { x: 3.22, z: 13.78, ry: 0, seat: 0.62 },          // 염색통
  shed: { x: 2.02, z: 12.1, hw: 0.86, hd: 1.02, posts: [[1.2, 11.12], [2.86, 11.12], [1.2, 13.04], [2.86, 13.04]] },   // 헛간: 베틀 위의 지붕
  reach: 1.05,
  // 은쐐기풀 포기 (집 북서쪽 밭)
  patch: [[1.55, 5.55], [2.15, 5.45], [2.75, 5.6], [3.3, 5.5], [1.5, 6.3], [2.1, 6.2], [2.72, 6.35], [3.3, 6.25], [1.55, 7.05], [2.2, 6.95], [2.8, 7.1]],
};
// 실의 굵기: n = 한 폭(30cm 남짓)에 든 날실을 80올씩 센 수(모시의 '새'). 열이 넘으면 요정천이라 부른다. tol 가르기 어려운 정도, need 직조 숙련
export const SAE = [
  { n: 7,  name: '은쐐기천', wear: '은쐐기 튜닉', yarn: '굵은 실', tol: 1,    need: 1, k: 1 },
  { n: 9,  name: '잔올 은쐐기천', wear: '잔올 은쐐기 튜닉', yarn: '가는 실', tol: 1.28, need: 3, k: 1.35 },
  { n: 11, name: '요정천', wear: '요정천 튜닉', yarn: '요정실', tol: 1.62, need: 7, k: 1.9 },
];
export const CLOTH = {
  stalks: 7, ripe: 5, young: 3,      // 한 포기 줄기 수, 다 익는 날, 벨 수는 있는 날
  hand: 4, bunch: 20,                // 처음 한 손에 베는 줄기 수, 한 번 훑는 데 드는 대
  ribs: 5, slivers: 4,               // 한 번에 훑는 가닥, 한 타래에서 째는 가닥
  rows: 34,                          // 한 감 = 북이 건너가는 횟수
  mom: 26,                           // 어머니의 천에 남은 줄
  seams: 3, stitch: 14,              // 바느질: 솔기 수, 솔기 하나의 땀(위아래 합쳐)
  grade: [0.50, 0.72, 0.88],         // 솜씨 1·2·3이 되는 몫
  tae: 6, yarn: 8, bolt: 6,          // 쌓아 두는 수
  sun: { wet: 0.30, dry: 0.15, dull: 0.05 },   // 하룻밤 널어 희어지는 몫 (맑은 날 물 축임·맑은 날·궂은 날)
  value: { tae: 26, yarn: 60, bolt: 230, wear: 420 },   // 파는 값의 바탕
  cost: { reap: 3.2, strip: 1.4, split: 1.0, weave: 1.5, sew: 0.7, dye: 1.2 },   // 기력 (베기 한 번·초당·북 한 번·땀 하나)
  cool: [0.05, 0.08, 0.11, 0.14],    // 은쐐기 옷: 한낮 바깥일 기력이 덜 든다 (솜씨마다)
};
export const CLOTH_Q = ['거친', '고른', '고운', '빼어난'];
export const WEAR = { jeoksam: { name: '은쐐기 튜닉', desc: '바람이 드나든다' } };
// 하늘잎 물: 담갔다 꺼내 바람을 쐬기를 거듭할수록 짙어진다. at = 이 깊이부터 이 이름
export const DYE = [[0, '흰빛'], [0.10, '새벽빛'], [0.30, '하늘빛'], [0.50, '호수빛'], [0.68, '바닷빛'], [0.82, '밤하늘빛']];

// ---- 숯가마 (남문 밖 숲 어귀) ----
// 쪼갠 장작을 가마에 켜켜이 쌓고 불을 지펴 막으면 하룻밤 뒤 숯이 된다
// (현실: 숯은 넣은 나무 무게의 15~25%. 통나무째로는 성기게 쌓이고 속까지 고루 구워지지 않아 짧게 켜고 쪼갠 장작을 쓴다(FAO 숯 교본). 며칠 걸리는 것을 하룻밤으로 줄인 것은 게임 편의)
export const KILN = { x: 8.6, z: 21.8, cap: 900, yield: 0.2, min: 30 };
// 장작터(숯가마 곁): 토막을 톱질대에 얹어 짧게 켜고 → 모탕에 세워 도끼로 쪼개고 → 장작을 쌓는다
// buck 톱질대(cut = 가운데에서 톱 자국까지) · block 모탕 · pile 장작더미 · logs 부려 놓은 토막. area 안에는 나무·약초가 나지 않는다
export const WOOD = {
  buck: { x: 6.05, z: 23.55, cut: 0.35 }, block: { x: 7.42, z: 24.0 }, pile: { x: 6.98, z: 22.45, hw: 0.58, hd: 0.24 }, logs: { x: 5.0, z: 22.35, hw: 1.2, hd: 0.34 },
  area: { x0: 3.4, x1: 8.8, z0: 21.4, z1: 25.6 },
  bolts: 5,        // 토막(2.4m) 하나 = 다섯 도막: 네 번 켠다
  sawK: 15,        // 도막 켜는 톱질 횟수 = 지름 × sawK × 단단함 (허리 높이 톱질대에 얹으면 땅에서 켤 때보다 훨씬 수월하다)
  bite: 0.27,      // 도끼 한 번에 벌어지는 정도 = bite × 힘 × 도끼 × 숙련 ÷ (지름 × 결 grain × 옹이)
  grain: { pine: 1, oak: 1.15 }, knot: { pine: 0.16, oak: 0.08 }, knotK: 1.8,   // 결이 곧으면 쩍 갈라진다. 옹이 진 도막은 더 질기다
  thin: 0.13,      // 이보다 가는 도막은 반으로만 쪼갠다
  swing: [1.8, 4.2], arm: 30, armCost: 2.4,   // 도끼 기력 · 한 아름(kg)과 그 기력
  capLogs: 16, capFire: 1200,
  value: { pine: 2.9, oak: 3.8 },   // 장작 kg당 값: 켜고 쪼갠 품이 붙는다. 참나무는 재목으로도 귀해 통나무 값과 덜 벌어진다
};

// ---- 대장간 마당: 제련로·화덕·모루 ----
// 위치는 대장간 앞마당. 실제 대장간처럼 화덕 바로 옆에 모루가 있어 제자리에서 몸만 돌려 일한다
export const SMITHY = {
  furnace: { x: 21.4, z: 9.6 },
  hearth:  { x: 15.9, z: 9.6 },
  anvil:   { x: 16.9, z: 10.0 },
  furnaceAt: { x: 21.05, z: 10.7 },   // 일할 때 서는 자리: 가마 앞(긴 쇠꼬챙이·집게가 아궁이에 닿는다) / 화덕과 모루 사이(한 걸음에 둘 다 닿는다)
  lightAt:   { x: 21.28, z: 10.5 },   // 불을 지필 때: 아궁이 앞에 무릎을 꿇는다
  chargeAt:  { x: 21.2, z: 10.3 },    // 더 넣을 때: 숯삽이 가마 아가리에 닿는다
  bellowsAt: { x: 20.55, z: 10.5 },   // 풀무질하는 자리: 가마 앞 왼쪽으로 비껴 놓인 풀무의 손잡이 뒤. 가마 앞까지 한 걸음
  forgeAt:   { x: 16.25, z: 10.8 },
  fee: 20,   // 대장간 가마·화덕 빌리는 값(한 번) — 나중에 내 대장간을 지으면 없앤다
};
// 쇳물 아닌 쇠: 제련해 얻는 금속 덩이 (광석 덩이의 광물 kg × frac)
// frac 현실 근거: 황동석 구리 약 35%, 적철석 철 약 70%(제련 손실로 60%쯤 남김 — 확실하지 않음), 자연금 은 섞여 90%쯤
export const METALS = {
  copper: { name: '구리 덩이', ore: 'copper', frac: 0.35, char: 1.2, band: [0.54, 0.86], color: 0xd9824a },
  iron:   { name: '쇠덩이',   ore: 'iron',   frac: 0.6,  char: 1.6, band: [0.64, 0.98],  color: 0x8a8e94 },
  gold:   { name: '금덩이',   ore: 'gold',   frac: 0.9,  char: 0.8, band: [0.5, 0.84],  color: 0xf2c230 },
};
// 손풀무: 누르면 뚜껑을 눌러 바람을 밀고, 놓으면 뚜껑이 들리며 바람을 머금는다(그동안은 바람이 없다). 다 눌린 채 누르고 있어도 바람은 안 난다
// 한 번에 1초쯤: 옛 가마를 되살린 실험에서 풀무질이 1분에 60번이다(Wareham Forge). push·lift = 미는 초·드는 초, cost = 한 번에 드는 기력
export const BELLOWS = { push: 0.52, lift: 0.36, cost: 1.1 };
// 제련: 불 지피기 → 풀무질 → 숯·광석 더 넣기 → 풀무질 → 쇠똥 빼기 → 풀무질 → 쇳덩이 꺼내기
// 불은 풀무질의 빠르기를 따른다: 고르게 이어 가면 그 빛깔에 머문다. 쇠는 쉬지 않고 세게(가장 뜨거워야 한다), 구리·금은 조금 천천히
// (현실의 괴련로 순서 그대로. 실제로는 몇 시간 걸리고 숯·광석을 여러 번 켜켜이 넣는다 — 시간만 게임 편의. char = 광석 kg당 숯 kg, 확실하지 않음)
export const SMELT = {
  cap: 30,                       // 한 번에 넣는 광석(kg)
  rise: 0.33, leak: 0.235,       // 바람이 나가는 동안 오르고(초당), 뜨거울수록 빨리 식는다(0.2와의 차이에 곱한다)
  lag: 3.2,                      // 불은 바람보다 조금 늦게 따라온다
  need: (w) => 14 + w * 0.4,     // 알맞은 빛깔에서 녹이는 초
  core: 1.5,                     // 가장 좋은 빛깔에서는 이만큼 빨리 녹는다
  slow: 0.25,                    // 덜 달아도 이만큼은 녹는다(멈추지 않는다)
  charge: 0.35, slag: 0.7,       // 숯·광석을 더 넣는 때, 쇠똥을 빼는 때(진행)
  loss: 0.3, lossMax: 0.2,       // 불이 너무 세면 쇳물이 타 버린다(흰 불길로 보낸 때의 몫), 많아야 이만큼
};
// 풀무질 사이의 손일: 누르면 몸을 움직이는 초 T, 그 일이 일어나는 때 at(불이 붙는다·숯이 쏟아진다·쇠똥이 터진다·쇳덩이를 문다). 그동안 누른 것은 다음 풀무질로 이어진다
export const SMELT_HAND = { light: { T: 1.36, at: 0.62 }, charge: { T: 1.45, at: 0.6 }, slag: { T: 1.35, at: 0.5 }, pull: { T: 1.75, at: 0.5 } };
// 숯을 직접 굽지 않고 대장간에서 사기 (값은 직접 굽는 것보다 비싸게)
// 숯 1kg에 장작 5kg이 든다 → 장작보다 조금 낫게 팔리고, 사면 더 비싸다. pack kg을 price에 사고, out kg을 sell에 판다
export const CHARCOAL = { pack: 5, price: 100, out: 10, sell: 160 };
// 쇠막대 사기: 제련을 못 할 때(쇠 캐기 전)도 벼리기를 해 볼 수 있다
export const IRONBAR = { kg: 0.5, price: 190 };
// 단조(킹덤컴2의 대장간 일을 본떴다): 막대 없이 쇠 빛깔을 보고 한다.
//   화덕: 풀무로 불을 키우고 쇠를 좌우로 밀어 고루 달군다 → 모루: 망치 자리를 옮겨 가며 친다. 같은 자리를 거푸 치면 둔한 소리만 난다 → 뒤집어 반대쪽도 → 식으면 다시 화덕(벌 없음) → 담금질
//   품질 = 제대로 친 망치질의 비율. 태우거나 담금질을 놓치면 한 단계 내려간다
// 빛깔이 열이다: 노랑(1100~1200℃) 가장 무르다 → 주황 → 검붉으면(약 700℃ 아래) 굳어서 안 펴진다. 흰빛으로 튀면 쇠가 탄다
export const FORGE = {
  fire: 0.57, ash: 0.50, // 바람이 나가는 동안 불이 오르고(초당), 쉬면 가라앉는다(0.4와의 차이에 곱한다)
  soak: 0.95, core: 0.34, // 불 한가운데에서 달아오르는 빠르기, 불 한가운데 너비(쇠 길이 비율)
  slide: 0.8,        // 막대 끝까지 밀 때 쇠·망치가 움직이는 빠르기(쇠 길이/초)
  ready: 0.84,       // 이만하면 모루로 가져갈 만하다
  burn: 1.02,        // 이 위는 쇠가 탄다(불똥)
  cool: 0.045,       // 모루 위에서 식는 빠르기(초당)
  min: 0.46,         // 이 아래면 굳었다
  good: 0.6,         // 이 위라야 제대로 먹힌다
  same: 0.6,         // 바로 앞 자리에서 이만큼(마디)은 옮겨 쳐야 한다
  beat: [0.32, 0.95],// 이 사이로 이어 치면 가락이 붙는다(더 잘 펴진다)
  strikeCool: 0.3,
  cost: 2.4,         // 망치질 기력
  quench: [0.48, 0.7], quenchCool: 0.13,   // 담금질: 앵두빛일 때 물에 넣는다
};
// 품질: k = 파는 값 배율, pw = 내 연장 힘 배율, lv = 대장일 숙련이 이만해야 나온다, at = 제대로 친 비율
export const QUALITY = [
  { name: '거친', k: 1, pw: 1, lv: 1, at: 0 },
  { name: '쓸 만한', k: 1.15, pw: 1.04, lv: 1, at: 0.5 },
  { name: '잘 벼린', k: 1.35, pw: 1.08, lv: 2, at: 0.7 },
  { name: '명품', k: 1.7, pw: 1.15, lv: 6, at: 0.86 },
];
// 벼려 만드는 것: hits = 망치질 수(대강, 앞뒤 합쳐), parts = 마디, metal = 드는 금속(kg), char = 숯(강철을 만들 때: 쇠를 숯에 묻어 달구면 탄소가 스며 강철이 된다),
// smith = 필요한 대장일 숙련. gives = 내 연장이 된다, sell = 상점에 파는 값
export const RECIPES = {
  nails:  { name: '못 한 줌',    metal: { iron: 0.3 },   hits: 6, parts: 3,  sell: 150 },
  hoe:    { name: '약초괭이',    metal: { iron: 0.4 },   hits: 10, parts: 4, sell: 200 },
  sickle: { name: '낫',          metal: { iron: 0.5 },   hits: 14, parts: 5, sell: 250 },
  bowl:   { name: '구리 그릇',   metal: { copper: 0.8 }, hits: 12, parts: 4, sell: 300 },
  cpick:  { name: '벼린 곡괭이', metal: { iron: 0.8 },   hits: 14, parts: 5, gives: { pick: 2 } },
  ipick:  { name: '철 곡괭이',   metal: { iron: 3.6 },   hits: 20, parts: 5, gives: { pick: 3 } },
  iaxe:   { name: '쇠도끼',      metal: { iron: 1.8 },   hits: 18, parts: 5, gives: { axe: 2 } },
  gpick:  { name: '강철 날 곡괭이', metal: { iron: 4.5 }, char: 10, smith: 3, hits: 24, parts: 5, gives: { pick: 4 } },
};
// 쇠 빛깔 = 열 (검정 → 검붉음 → 앵두빛 → 주황 → 노랑 → 흰빛). 현실의 단조 빛깔 순서를 0~1.1 열에 맞춤
const HEAT = [[0, 0x2a2624], [0.3, 0x3a1a14], [0.42, 0x6a1408], [0.6, 0xb02810], [0.8, 0xff6410], [0.95, 0xffc040], [1.1, 0xfff4d0]];
export function heatColor(T) {
  for (let i = 1; i < HEAT.length; i++) if (T <= HEAT[i][0]) {
    const [t0, a] = HEAT[i - 1], [t1, b] = HEAT[i], k = Math.max(0, (T - t0) / (t1 - t0));
    const ch = (sh) => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
    return (ch(16) << 16) | (ch(8) << 8) | ch(0);
  }
  return HEAT[HEAT.length - 1][1];
}
