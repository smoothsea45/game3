# 의식주

판타지 마을 3D 웹게임. 1부 광산 채굴 → 이후 자연 채집(식재료·실) → 의·식·주 만들기. 빌드 없는 정적 웹 + Three.js(`vendor/three.module.js`, r160). 후처리 부품은 `vendor/addons/`(r160 examples/jsm), `index.html`의 importmap으로 `three`·`three/addons/`를 잇는다. 질감·모델·하늘은 `assets/`(Poly Haven CC0, `assets/CREDITS.txt`).

## 코드 지도
- `data.mjs` 자료: 광물(`ITEMS`, kg당 값)·모암(`HOSTS`: 단단함 `hard`·정이 먹히나 `chisel`·결 `look`)·광맥(`ORES`: 광맥 폭 `vein`·원석 kg `yield`·광맥 깊이 `depth`·단단함·나오는 층·모암 비율 `host`·겉빛 `band`/`band2`/`speck`)·암벽 면(`FACE`)·곡괭이/정 수치(`DIG`)·곡괭이·가방·숙련도(`xpNeed`·`levelBonus`)·수치. 채집물도 같은 덩이 틀(`kind`)로 넣을 예정
- `world.mjs` 지도: 마을(`VILLAGE`), 광산 층 만들기(`genFloor`: 덩이는 벽에 붙은 칸에만·광맥·보물상자, 씨앗 고정·모든 빈칸 연결 보장), 덩이가 기댄 벽 방향 `wallDir`
- `sim.mjs` 규칙: 움직임·충돌, 채굴(`previewFace(덩이)`: 덩이마다 씨앗이 고정된 막장(광맥 띠 `vein`(`veinAt`)·모암 `host`) — 광산 화면 미리보기와 `beginDig`가 같은 면, 판 깊이 `d`·금 `c`(gw×gh), `faceBase`/`cellAt` → `digStrike(x, y, 힘)` 곡괭이: 바위를 부수고 광맥에 금을 냄(원석 안 나옴) → `digChisel(x, y)` 정: 금 간 광맥을 깎아 원석 kg 단위로 얻음(금 안 간 곳·바위는 거의 안 깎임) 모암은 `HOSTS.hard`만큼 곡괭이에 파이고 `chisel:false`면 정이 안 먹힘(`softHost`) → 광맥이 20% 미만 남으면 끝, 화면용 `digView`), 숙련도, 상자, 의뢰, 팔기·올리기, 저장(v8: 모암 없는 옛 면은 버림, 은·월광석은 돈으로, v1~v4 변환: 돌 덩이 제거)
- `scene.js` 3D 장면(그리기만, 어두운 판타지 톤): 실사 스캔 질감을 삼면 투영(`triplanar`)·땅 섞기(`terrain`)로 입힘, HDRI 하늘·반사, glTF 소품(통·상자·등불·화덕·이끼 바위), 로딩 진행(`ready`·`progress`), 데스크톱만 GTAO, 두건 쓴 광부(관절을 코드로 움직임: 걷기·휘두르기·환호, 벽 뒤 윤곽), 횃불·화로·불티, 버팀목, 광산 벽 = 칸 지도를 따른 높이 지도 한 덩어리 통바위, 광석 덩이 = 벽을 조금 파고든 막장 면(`makeNode`·`patchAttrs`: 채굴 화면과 같은 `previewFace`·`faceShader`, 둘레는 벽 빛깔로 이어짐), 큰 광맥, 상자, 파편, 빛 번짐·색보정 후처리, 카메라(`orbit`·`zoom`)
- `digface.js` 채굴 근접 화면(별도 장면·후처리): 광산 벽과 같은 통바위 막장(절리 `joints`·틈 그늘, 둘레는 앞으로 휘어 감쌈), 횃불, 광맥(`veinlook.js`)·금·깎인 속살, 확대(`zoom`: 겨눈 쪽을 따라감), 곡괭이 옆 휘두르기, 정+망치 두드리기, 돌조각·먼지·불똥·튀어나오는 원석, 화면 점 → 면 좌표(`faceAt`)
- `veinlook.js` 막장 셰이더(`faceUniforms`·`setFace`·`faceShader`: 모암 결(석회암 층리·화강암 알갱이·대리암 결·킴벌라이트 각력)·광맥 띠(`veinCol`)·금·깎인 속살): 광산 막장(scene)과 채굴 화면(digface)이 같이 쓴다
- `app.js` 진입점: 입력(키보드·마우스·터치 막대·두 손가락, 터치 채굴은 막대 = 조준·⛏/🔨 버튼 = 힘), HUD, 패널(상점·대장간·집·광산 입구·의뢰), 떠오르는 글자, 자동 저장
- `sound.js` 합성 효과음
- `shop/` 이전 가게 경영 시제품(독립, 테스트 `tests/shop.test.mjs`)
- `tests/*.test.mjs` 규칙 테스트

## 규칙
- 채굴 순서: 곡괭이로 광맥·암반을 부숨 → 정으로 깎아 원석. 원석 품질 등급은 매기지 않는다.
- 광산에서 보이는 덩이와 채굴 화면은 같은 것으로 보여야 한다: 통바위 벽에 드러난 같은 막장(`previewFace`·`veinlook.js`).
- 실제 채광에 기댄다: 광물마다 실제 모암, 무른 바위는 곡괭이·단단한 바위는 정. 귀한 광물일수록 깊고 단단하고 드물다. 부산물 광물(공작석 등)은 넣지 않는다(사용자 요구).
- 채굴은 한 번 눌러 얻는 구조로 되돌리지 않는다(사용자 요구: 사실적이고 조작·시간이 들고 그만큼 값지게). 돌은 캐는 대상이 아니다.
- 채굴을 퍼즐로 만들지 않는다(칸·지뢰찾기·찾기 금지). 어려움은 머리가 아니라 몸으로: 조준·힘 조절·시간·기력. 기력은 넉넉하게(1000~).
- 광산 벽을 줄이거나 숨기지 않는다(가려진 광부는 윤곽으로 보임).
- 규칙은 `sim.mjs`·`world.mjs`에만 두고 테스트를 붙인다. `scene.js`·`app.js`는 상태를 읽고 sim 함수만 부른다.
- 테스트 `node --test`. 실행 `python3 -m http.server`.
- 작업은 사용자가 요청할 때마다 한다(별도 진행 문서 없음).
- 커밋 전 `node tools/stamp.mjs`: `index.html`의 importmap·스크립트·CSS에 `?v=날짜` 버전을 붙여 휴대폰 옛 캐시를 막는다(새 .js/.mjs 모듈도 자동 등록).
- 배포: `main`에 푸시하면 GitHub Pages(https://smoothsea45.github.io/game3/)에 자동 반영.
- 답변은 결론 먼저, 짧게, 한국어.
