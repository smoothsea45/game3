// 의식주 — 임시 대사 자료. 확정 원고가 아니다: 원고가 오면 이 파일의 해당 장면만 갈아 끼운다(규칙은 life.mjs가 읽기만 한다)
// 형식은 docs/SCENE-FORMAT.md. status: '초안' = docs/story의 초안을 옮긴 것(src 커밋), '임시' = 원고가 없어 Claude가 흐름만 이으려고 적은 것
// 줄: { who, text, mood, act, to } — who: 인물 ID, 'me' 주인공, 없으면 지문. to: 듣는 사람(말하는 사람이 그쪽을 본다. 없으면 나). act: 화면 일(app.js). need/not: 이때만 나오는 줄(life.mjs의 FACT). {…}: 셈해서 채우는 자리(life.mjs의 FILL)
// 마디: lines → choices(고른 답 id·next·do) 또는 끝. ask = 물어보기만(답으로 치지 않는다), leave = 그만둔다, back = 다시 그 마디의 답을 고른다. do/done의 일은 장면이 끝날 때 한꺼번에 반영한다(life.mjs의 DO)
const l = (who, text, mood, o) => ({ who, text, ...(mood && { mood }), ...o }), me = (text, mood, o) => l('me', text, mood, o), say = (text, o) => ({ text, ...o });
const S = 'sister', H = 'husband', M = 'husbands_mother', B = 'mine_foreman', K = 'shopkeeper';

export const ARRIVAL = [      // 새 놀이의 첫 글 (임시. GDD 6.1·7장의 내용만)
  '고향에서는 더 먹고살 길이 없었다.',
  '낡은 옷에 작은 가방 하나. 아껴 쓰면 사흘쯤 버틸 돈이 있다.',
  '하나뿐인 누나가 이 마을로 시집와 산다. 잘 지낸다고 했다.',
];

// 광산에 다니는 줄 모르던 누나가 품삯 이야기로 처음 안다: 안 가겠다고 약속했을 때 / 말만 안 했을 때
const FOUND = [ l(S, '어디서 받았는데?', '보통', { not: ['knowsMine'] }), me('광산.', '', { not: ['knowsMine'] }), l(S, '……안 간다며.', '굳음', { need: ['promised'], not: ['knowsMine'] }), me('응. 갔어.', '', { need: ['promised'], not: ['knowsMine'] }), l(S, '……가기 전에 말을 하지.', '굳음', { not: ['promised', 'knowsMine'] }) ];

export const SCENES = {
  // ---- 첫날 ----
  'TEMP.ARRIVE': { rev: 1, status: '임시', title: '누나의 집', once: true, nodes: {
    start: { lines: [
      l(S, '……너야?', '걱정'), me('응. 나.'), l(S, '언제 왔어. 밥은.', '걱정'), me('방금. 아직.'),
      l(S, '소매가 이게 뭐야. 바느질감 늘었네.', '보통'), say('작업대 앞에 앉은 매형이 고개를 든다.'),
      l(H, '처남인가. 앉아서 인사하네. 다리가 이래서.', '미소'), l(M, '사돈총각이지요? 저녁 다 됐어요. 들어와요.', '미소'),
    ], choices: [ { id: 'in', text: '예. 들어갈게요.', do: ['supper'] }, { id: 'later', text: '마을을 조금 둘러보고 올게요.' } ] } },
    diary: { in: '누나 집에 왔다. 매형이 다리를 다쳤다는 건 몰랐다.', later: '누나 집에 왔다. 매형이 다리를 다쳤다는 건 몰랐다.' } },

  'SCENE.FAMILY.001': { rev: 1, status: '초안', src: '8866873', title: '네 번째 숟가락', once: true, meal: true, nodes: {
    start: { lines: [
      say('식탁 옆 빈자리에 내 가방이 놓여 있다. 숟가락은 셋이다.'),
      l(M, '얘야, 내가 설거지통에 하나 빠뜨렸니?', '보통', { to: S }), l(S, '아뇨. 제가 다 씻었는데요.', '', { to: M }), l(M, '그런데 어째 셋밖에……', '걱정', { to: S }), say('시어머니가 나를 본다. 나도 내 앞을 내려다본다.'),
      l(M, '아이고. 셋이 맞지.', '미소'), me('저는 누나 다 먹으면 그때 먹을게요.'), l(S, '얘가 언제부터 내 밥 다 먹는 걸 기다렸다고.', '미소'),
      l(H, '처남. 자네 등 뒤에, 창턱에 있는 거. 그거 좀 집어 보겠나?', '보통', { need: ['spoon'] }), say('갓 깎은 나무 숟가락 하나. 자루 끝이 왼쪽으로 조금 휘었다.', { need: ['spoon'], act: 'sill' }),
      l(S, '여보, 그거 내일 장에 가져갈 거잖아.', '걱정', { to: H, need: ['spoon', 'market'] }), l(H, '응. 내일은 하나 덜 가져가지.', '미소', { to: S, need: ['spoon', 'market'] }),
      l(S, '여보, 그거 팔려고 깎은 거잖아.', '걱정', { to: H, need: ['spoon'], not: ['market'] }), l(H, '응. 하나 더 깎지 뭐.', '미소', { to: S, need: ['spoon'], not: ['market'] }),
      l(M, '이리 줘 봐요. 한번 헹구게.', '미소', { need: ['spoon'], act: 'spoon' }),
      l(H, '그럼 오늘은 내 것부터 쓰게. 난 뜨거울 땐 못 먹어.', '미소', { not: ['spoon'] }), l(M, '내가 중간에 씻어 줄게요.', '미소', { not: ['spoon'] }),
    ], choices: [
      { id: 'keep', text: '저, 이거 다음에도 제가 써도 돼요?', next: 'keep', do: ['spoon'], need: ['spoon'] },
      { id: 'repay', text: '내일 장에 가실 때 제가 짐 들게요.', next: 'repay', do: ['spoon', 'promise:carry:sister'], need: ['spoon', 'market'] },
      { id: 'quiet', text: '(말없이 가방을 의자 밑으로 옮긴다.)', next: 'quiet', do: ['spoon'], need: ['spoon'] },
    ] },
    keep: { lines: [ l(H, '그럼. 어느 건지 알아보겠나?', '미소'), me('예. 이게 좀 휘어서요.'), l(H, '……그렇게 금방 알아보겠나?', '보통'), say('누나가 웃는다.', { who: S, mood: '웃음', narr: 1 }) ] },
    repay: { lines: [ l(S, '아침 일찍 나가는데?'), me('깨워 줘.'), l(S, '한 번만 깨운다.', '미소'), l(M, '그럼 내가 두 번째로 깨워 줄게요.', '미소') ] },
    quiet: { lines: [ l(M, '거기는 발에 채여요. 저 못에 걸어요.'), l(S, '거긴 내 자리예요, 어머니.', '', { to: M }), l(M, '네 건 벌써 안쪽으로 옮겨 놨다.', '미소', { to: S }) ] } },
    diary: { keep: '내 숟가락은 자루가 왼쪽으로 조금 휘었다.', repay: '누나가 아침에 장에 갈 때 짐을 들겠다고 했다.', quiet: '문 옆에 내 가방을 걸 자리가 생겼다.', '': '매형과 숟가락을 번갈아 썼다.' } },

  // ---- 둘째 날 저녁부터 ----
  'SCENE.FAMILY.002': { rev: 1, status: '초안', src: '8866873', title: '오래된 곡괭이', once: true, place: 'work', nodes: {
    start: { lines: [
      say('작업대 아래로 낡은 곡괭이 자루가 비죽 나와 있다. 발을 옮기다 멈췄다.', { need: ['oldpick'], act: 'pick' }),
      l(H, '걸리겠지? 자꾸 저쪽으로 굴러가네.', '미소', { need: ['oldpick'] }), me('매형이 쓰시던 거예요?', '', { need: ['oldpick'] }), l(H, '응. 저기 자루 가운데 반들반들한 데 있지. 거기가 내 왼손 자리야.', '보통', { need: ['oldpick'], act: 'pick' }),
      l(H, '처남, 오늘은 일자리 좀 알아봤나?', '보통', { not: ['oldpick'] }), me('아직요.', '', { not: ['oldpick'] }),
      l(H, '처남. 혹시 광산에 가 볼 생각은 없나?', '보통'), l(S, '여보.', '굳음', { to: H }), l(H, '처음엔 짐 나를 사람이 필요하거든. 내가 아는 사람한테……', '보통', { to: S }), l(S, '다른 얘기 해.', '굳음', { to: H }),
      l(H, '나도 아는 일이고. 처음부터 제대로 가르쳐 주면……', '걱정', { to: S }), l(S, '당신은 제대로 안 배워서 그렇게 됐어?', '굳음', { to: H }), say('매형이 누나를 본다. 누나는 그 눈을 피하지 못한다.', { to: H }),
      l(S, '……미안해. 당신한테 그러려던 게 아닌데.', '슬픔', { to: H }), l(H, '알아.', '보통', { to: S }), l(S, '그날 저녁에 사람 둘이 우리 집 문을 두드렸어.', '굳음', { to: H }), l(S, '난 당신이 열쇠를 또 잊고 간 줄 알고, 안에서 한참을 뭐라고 했어.', '슬픔', { to: H }),
      say('누나가 내 쪽으로 돌아선다.'), l(S, '너는 가지 마. 부탁할게.', '걱정'),
    ], choices: [
      { id: 'mine', text: '한번 해 볼게요. 매형이 가르쳐 주세요.', next: 'mine', do: ['path:mine'] }, { id: 'promise', text: '알았어. 광산에는 안 갈게.', next: 'promise', do: ['path:open', 'promise:nomine:sister'] },
      { id: 'weave', text: '누나, 내가 베 짜는 일 좀 거들면 안 돼?', next: 'weave', do: ['path:weave'] }, { id: 'apprentice', text: '누나가 아는 집에 일 배울 자리 좀 물어봐 줄래?', next: 'apprentice', do: ['path:apprentice'] },
      { id: 'search', text: '내일 내가 좀 더 알아볼게.', next: 'search', do: ['path:search'] },
    ] },
    mine: { lines: [ l(S, '내 말 들었지?', '굳음'), me('응. 들었어.'), l(H, '……오늘은 이거 여기 두게. 내일 아침에 나하고 자루부터 보세.', '보통', { need: ['oldpick'] }), l(H, '내일 아침에 나하고 짐 나르는 얘기부터 하세.', '보통', { not: ['oldpick'] }), l(S, '어느 갱으로 가는지, 그건 적어 놓고 가.', '걱정') ] },
    promise: { lines: [ l(S, '……누나 얼굴 좀 봐.', '걱정'), me('안 가. 약속할게.'), l(S, '응.', '미소'), l(H, '그럼 내일은 다른 일 얘기를 해 보세. 내가 아는 집도 몇 군데 있어.', '보통') ] },
    weave: { lines: [ l(S, '너 실타래 잡아 줄 때 맨날 팔 아프다고 도망갔잖아.', '미소'), me('그때는 누나가 나보다 컸잖아.'), l(S, '……팔 한번 벌려 봐.', '보통'), say('누나가 내 양쪽 소맷단을 번갈아 본다.'), l(S, '다음에 실 감을 때 불러 줄게. 소매는 걷고 와.', '미소') ] },
    apprentice: { lines: [ l(S, '물어볼 수야 있지. 근데 처음엔 밥 먹여 주고 손에 쥐여 주는 건 얼마 없을 거야.', '걱정'), me('어디로 가면 돼?'), l(S, '나하고 같이 가. 얼굴은 네가 보여야지.', '보통') ] },
    search: { lines: [ l(S, '그럼 광산은?', '걱정'), me('아직 모르겠어.'), l(H, '그럼 내일 누가 얼마 준다고 하면, 밥도 주는지 꼭 물어보게. 그게 꽤 커.', '보통') ] } },
    diary: {
      mine: '매형에게 광산 일을 배우겠다고 했다. 내일 아침에 같이 곡괭이를 살펴보기로 했다. 누나는 어느 갱으로 가는지 알려 달라고 했다.', promise: '누나한테 광산에 들어가지 않겠다고 약속했다. 내일 매형과 다른 일자리를 알아보기로 했다.',
      weave: '다음 일감이 오면 누나를 거든다.', apprentice: '누나와 거래처에 가서 일 배울 자리를 묻기로 했다. 처음엔 밥값 빼고 손에 남는 게 적다고 한다.', search: '내일 직접 일자리를 알아본다. 품삯을 들으면 끼니도 주는지 물어볼 것.' } },

  // ---- 셋째 날 아침: 연장 점검 ----
  'TEMP.TOOLS': { rev: 1, status: '임시', title: '자루부터', once: true, who: H, nodes: {
    start: { lines: [ l(H, '왔나. 자루부터 보게. 금 간 데는 눈보다 손이 먼저 알아.', '보통'), say('자루 가운데가 반들반들하다. 금은 없다.'), l(H, '머리도 흔들어 보고. 헐거우면 옆 사람이 다쳐.', '보통'), me('안 흔들려요.'),
      l(H, '그럼 가져가게. 지금 자리가 비었는지, 얼마를 주는지는 나도 몰라. 반장한테 꼭 먼저 물어보게.', '보통'), l(H, '벽에 푸르스름한 띠가 보이면 그게 구리야. 끝까지 치켜들지 말고, 칠 할쯤 들었을 때 놓게.', '미소') ], done: ['takepick'] } },
    diary: { '': '매형의 곡괭이를 받았다. 자루 가운데가 닳아 반들반들하다.' } },

  // ---- 광산 ----
  'TEMP.HIRE': { rev: 1, status: '임시', title: '광산의 품삯', once: true, who: B, nodes: {
    start: { lines: [ l(B, '일자리 보러 왔나.', '보통'), me('예. 캐는 사람을 구한다고 들었어요.'), l(B, '캔 건 전부 광산 거야. 품삯은 검수한 구리로 치네. 1kg에 {rate}실버. 돌 무게는 안 쳐.', '보통'), l(B, '오전에 한 번, 오후에 한 번 들어가고. 그만두고 싶으면 언제든 나와서 말해. 그날 치는 그 자리에서 주네.', '보통') ],
      choices: [ { id: 'yes', text: '하겠습니다.', next: 'yes', do: ['hire'] }, { id: 'meal', text: '점심도 주나요?', next: 'meal', ask: true }, { id: 'no', text: '조금 더 생각해 볼게요.', leave: true } ] },
    meal: { lines: [ l(B, '안 주네. 싸 오든지, 참든지.', '보통') ], back: 'start' },
    yes: { lines: [ l(B, '연장은 있고?', '보통'), me('예. 여기요.', '', { need: ['mypick'] }), l(B, '됐네. 들어가 봐.', '보통', { need: ['mypick'] }), me('없어요.', '', { not: ['mypick'] }), l(B, '저기 있는 것 쓰게. 나갈 때 돌려놓고.', '보통', { not: ['mypick'] }),
      l(B, '가방이 차면 사다리 밑 두레박에 실어 올려. 위에서 내가 달아 놓을 테니.', '보통') ] } },
    diary: { yes: '첫 갱에서 구리를 캐기로 했다. 캔 것은 광산 것이고, 품삯은 검수한 구리 1kg에 {rate}실버다. 점심은 안 준다.' } },
  'TEMP.PAY': { rev: 1, status: '임시', title: '품삯', who: B, nodes: { start: { lines: [ l(B, '검수한 구리가 {kg}kg. {pay}실버네. 세어 보게.', '보통', { need: ['due'] }), l(B, '오늘은 달 것이 없군. 들어가 쉬게.', '보통', { not: ['due'] }) ], done: ['pay'] } },
    first: '검수한 구리 {kg}kg, 첫 품삯 {pay}실버를 받았다.' },

  'TEMP.PIT': { rev: 1, status: '임시', title: '어느 갱', who: S, nodes: { start: { lines: [ me('첫 갱이야. 사다리 하나 내려가면 바로 거기.'), l(S, '첫 갱. ……적어 뒀어.', '보통'), l(S, '바뀌면 바뀐 날에 말해.', '걱정') ], done: ['learn:sister:pit'] } } },

  // ---- 저녁상 (날마다) ----
  'TEMP.SUPPER': { rev: 1, status: '임시', title: '저녁상', meal: true, nodes: {
    start: { lines: [
      say('{table}'), say('{mine}', { need: ['ateMine'] }), say('죽이 묽다. 다 같이 조금씩 덜 담았다.', { need: ['short'] }),
      l(M, '헛간에 먹을 것이 늘었던데요. 사돈총각이 넣어 뒀지요?', '미소', { need: ['gaveFood'] }), me('예. 오다가 샀어요.', '', { need: ['gaveFood', 'shopped'] }), me('예.', '', { need: ['gaveFood'], not: ['shopped'] }), l(M, '그릇 이리 줘요. 조금 더 담게.', '미소', { need: ['gaveFood'], not: ['short'] }),
      l(S, '아까 준 돈, 장부에 적어 뒀어. 너 쓸 건 남긴 거지?', '걱정', { need: ['gaveMoney'] }), me('응.', '', { need: ['gaveMoney'] }),
      l(M, '어제 받은 돈으로 보리를 {stocked}컵 들여놨어요.', '미소', { need: ['spentMine'] }),
      l(M, '먹을 것이 {days}쯤 남았네. 아껴 끓여야겠다.', '걱정', { to: S, need: ['low'], not: ['gaveFood', 'spentMine'] }),
      l(S, '손 이리 줘 봐. ……물집 터뜨리지 마.', '걱정', { need: ['worked', 'knowsMine', 'firstWork'] }), l(H, '첫날은 다들 그래. 자루를 너무 꽉 쥐어서.', '미소', { need: ['worked', 'knowsMine', 'firstWork'] }),
    ], choices: [
      { id: 'amount', text: '오늘 품삯 받았어. {wage}실버.', next: 'amount', do: ['tell:amount'], need: ['wageNew'] }, { id: 'tell', text: '오늘 품삯 받았어.', next: 'tell', do: ['tell:wage'], need: ['wageNew'] }, { id: 'quiet', text: '(말없이 먹는다.)', next: 'quiet', need: ['wageNew'] },
    ] },
    amount: { lines: [ ...FOUND, l(H, '첫 품삯이구먼. 고생했네.', '미소', { need: ['firstWage'] }), l(H, '고생했네.', '미소', { not: ['firstWage'] }),
      l(S, '보탠 거 말고는 네가 갖고 있어. 신발부터 사.', '미소', { need: ['gaveAny'] }), l(S, '네가 번 거니까 네가 갖고 있어. 신발부터 사.', '보통', { not: ['gaveAny'] }) ] },
    tell: { lines: [ ...FOUND, l(S, '다친 데는?', '걱정'), me('없어.'), l(M, '그럼 됐어요. 식기 전에 먹어요.', '미소') ] },
    quiet: { lines: [ say('다들 그릇을 비웠다. 품삯 얘기는 하지 않았다.') ] } },
    diary: {} },
};

// ---- 곁에 서서 나누는 말 ---- [글, need, not] 위에서부터 맞는 것 가운데 하나씩 돌아가며
export const HELLO = { sister: '왜.', husband: '왔나.', husbands_mother: '왔어요?', mine_foreman: '음.', shopkeeper: '어서 오게.', blacksmith: '볼일 있나.', gatekeeper: '…….', farmer: '못 보던 얼굴이네.', woodcutter: '어.', village_child: '아저씨 누구예요?', old_man: '누구네 손님인가.' };
export const CHAT = {
  sister: [['이 단까지는 오늘 해 떨어지기 전에 끝내야 해.'], ['그 옷 이따 벗어 놔. 소맷단 좀 보게.'], ['어제 받은 건 잘 넣어 뒀지?', ['k.sister.amount']], ['어제 준 돈은 세 내는 데 먼저 쓸게.', ['gaveLast']], ['해 지기 전에는 나와.', ['hired', 'knowsMine']]],
  husband: [['이쪽 결이 자꾸 일어나네. 나무가 덜 말랐어.'], ['멀리는 못 가도 손은 멀쩡해. 고칠 것 있으면 가져오게.'], ['힘 빼고 치게. 자루가 울리면 헛친 거야.', ['hired']], ['두레박 줄은 꼭 두 번 당겨 보게.', ['hired']]],
  husbands_mother: [['물은 길어다 놨어요. 손 씻고 와요.'], ['보리는 헛간 안쪽에 둬요. 바깥쪽은 눅눅해.'], ['네 누나한테 물으면 또 괜찮다고 할 테니 내게 물어요.']],
  shopkeeper: [['보리는 컵으로 팔아. 외상은 안 되고.'], ['고갯길이 열려 있을 때 사 두는 게 싸지.']],
  blacksmith: [['연장은 있는 사람한테만 팔아.'], ['불 앞이라 말 길게 못 해.']],
  gatekeeper: [['해 지면 문 닫는다.'], ['묵을 데는 있고?', [], ['hired']]],
  farmer: [['밭 가장자리는 밟지 말게. 싹 났어.'], ['비가 한 번 와 줘야 하는데.']],
  woodcutter: [['넘어가는 쪽에는 서지 마.'], ['장작 필요하면 해 지기 전에 말해.']],
  village_child: [['아저씨 저 집에서 자요?'], ['개구리 잡았는데 도망갔어요.']],
  old_man: [['예전엔 저 갱에 스무 명씩 들어갔지.'], ['누가 새로 오면 말이 많아. 며칠 지나면 잠잠해져.']],
  mine_foreman: [['사람은 봄 사흘째부터 쓰네. 그날 아침에 오게.', ['early']], ['사다리는 한 사람씩.', ['hired']], ['벽이 푸르스름한 데를 쳐. 거기가 구리야.', ['hired']], ['오늘은 됐네. 내일 오게.', ['off']]],
};
