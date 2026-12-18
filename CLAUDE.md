# 의식주

판타지 마을 3D 웹게임. 1부 광산 채굴·채석 → 2부 주(숲 벌목·집 짓기) → 이후 자연 채집(식재료·실) → 의·식·주 만들기. 빌드 없는 정적 웹 + Three.js(`vendor/three.module.js`, r160). 후처리 부품은 `vendor/addons/`(r160 examples/jsm), `index.html`의 importmap으로 `three`·`three/addons/`를 잇는다. 질감·모델·하늘은 `assets/`(Poly Haven CC0, `assets/CREDITS.txt`).

## 코드 지도
- `data.mjs` 자료: 광물(`ITEMS`, kg당 값)·모암(`HOSTS`: 단단함 `hard`·정이 먹히나 `chisel`·결 `look`)·광맥(`ORES`: 광맥 폭 `vein`·원석 kg `yield`·광맥 깊이 `depth`·단단함·나오는 층·모암 비율 `host`·겉빛 `band`/`band2`/`speck`)·암벽 면(`FACE`)·곡괭이/정 수치(`DIG`)·곡괭이(`need` = 들 수 있는 숙련도)·가방·숙련도(`xpNeed`·`levelBonus`: 기력·팔 힘 `arm`·떨림 `sway`·빗나감 `scatter`·손놀림 `ctrl`: 연장 끝이 겨눈 곳을 따라가는 빠르기 `toolPt`)·깊이 보정(`depthScale`: 처음 나는 층보다 깊을수록 광맥 단단함 `hm`·양 증가)·채석장 돌(`STONES`: 무른 돌 `soft`·밀도·kg당 값·숙련도 `need`)·돌 크기(`BLOCKS`)·채석 수치(`QUARRY`)·썰매(`SLED`: 끌 수 있는 무게 `cap0`+`capLv`·kg·m당 기력 `perKgM`·밧줄 `rope`)·수치. 채집물도 같은 덩이 틀(`kind`)로 넣을 예정
- `world.mjs` 지도: 마을(`VILLAGE`, 울타리 안 폭 `VW`, 동문 밖 채석장 `bed` 3곳·서남쪽 석재 마당 `mason`), 광산 층 만들기(`genFloor`: 덩이는 벽에 붙은 칸에만·광맥·보물상자, 씨앗 고정·모든 빈칸 연결 보장), 덩이가 기댄 벽 방향 `wallDir`
- `sim.mjs` 규칙: 움직임·충돌, 채굴(`previewFace(덩이)`: 덩이마다 씨앗이 고정된 막장(광맥 띠 `vein`(`veinAt`)·모암 `host`) — 광산 화면 미리보기와 `beginDig`가 같은 면, 판 깊이 `d`·금 `c`(gw×gh), `faceBase`/`cellAt` → `digStrike(x, y, 힘)` 곡괭이: 넓고 깊게 판다(`PICK_DIG`, 광맥에 금) (광석 막장은 `oreBlow`: 맞은 둘레 드러난 조각마다 금 `fr.dmg`가 쌓이고(조각마다 질김 `fragTough`), 다 갈라진 조각은 통째로 떨어져 `res.chunks`(다각형 `poly`·켜 `k`·두께 `t`) 켜 두께만큼 패임, 위 켜 남은 조각도 같이 떨어지고 밑 켜엔 금 0.3이 번짐. 상태 점 `d`·`c`는 조각 깊이에서 다시 잼. 덩이 금 `L.dmg` ≥ 1이고 드러남 ≥ `POP_AT`(덩어리가 덮으면 그 55%)이면 깨지며 튀어나옴. 옛 저장은 `fragFromDepth`) → `digChisel(x, y)` 정: 좁고 얕게 다듬음. 광석 덩이 순도 `lumpGrade(o, L)`(`GRADE`: 깊이 z가 클수록 높음, 덩이마다 해시로 흔들림, 보석 1)로 가방에 덩이째 넣는다(`res.lumps`). 광석 막장은 정 불가(`nochisel`), 보석 결정은 곡괭이에 닿으면 깨짐(`shattered`, 떼어내기 `pry`는 광석만). 곡괭이 위험 `pickRisk`(보석만, 결정 3cm 앞부터). 곡괭이 위력은 깊이와 무관. 모암은 `HOSTS.hard`만큼 곡괭이에 파이고 `chisel:false`면 정이 안 먹힘(`softHost`) → 광맥이 20% 미만 남으면 끝, 화면용 `digView`), 숙련도, 상자, 의뢰, 팔기·올리기, 하루 살림 `rest`(날짜 `day`, `LIVING` 방세·기름, 빚 `debt`·`DEBT_RATE`), 배 `s.full`(`HUNGER`: 기력 쓴 만큼 `spend`·밤새 줄어듦, `hungerK` 연장 힘, `restK` 잠 회복, `FOOD` 집밥 `eatHome`·주먹밥 `buyRice`/`eatRice`·`s.rice`), 가방 `s.ores` = 원석 덩이 `{id,item,w,p}`(순도 p, `oreKg`·`lumpValue`·`takeOre`: 값·의뢰·재료는 순도만큼), 채석장(`bedNode`·`beginQuarry(s, 돌, 크기)` → 같은 채굴 화면 `s.dig = {bed}`, 면 `face.q`: 먹줄 덩어리·단계 `cut`(무른 돌: 곡괭이로 위·양옆 홈, 덩어리 안을 치면 `chipped`)/`drill`(화강암: 정으로 먹줄 점마다 구멍)/`wedge`(쐐기를 고르게, 한 개만 앞서면 `tight`) → `splitBlock`: 썰매 `s.sled`에 실림), 썰매(`grabSled` G·`haulCap`·`sledSpeedK`: 무게만큼 느리고 `move`에서 kg·m당 기력, 모자라면 `stuck`, 광산에 들어가면 놓음 → `sellStone` 석재 마당), 저장(v16: 숯 `charcoal`·숯가마 `kiln`·금속 `metal`·팔 물건 `goods`·대장간 일 `work`·대장일 숙련 `skills.smith`, 숯가마 자리 나무 치움, v15: 숲 `trees`·토막 `logs`·집 `house`·광 `store`·연장 `tools`·생활 숙련 `skills`·썰매 `kind`(stone/logs), v14: 채석장·썰매, v13: 배·주먹밥, v12: 날짜·빚, v11: 옛 kg 합계 가방은 2kg 이하 순수 덩이로·잡석은 돈으로, v10: 무게 없는 옛 원석 덩이 면은 버림, 은·월광석은 돈으로, v1~v4 변환: 돌 덩이 제거)
- `scene.js` 3D 장면(채석장 벼랑·석재 마당·썰매 `makeSled`/`updateSled`·밧줄 포함)(그리기만, 어두운 판타지 톤): 실사 스캔 질감을 삼면 투영(`triplanar`)·땅 섞기(`terrain`)로 입힘, HDRI 하늘·반사, glTF 소품(통·상자·등불·화덕·이끼 바위), 로딩 진행(`ready`·`progress`), 데스크톱만 GTAO, 두건 쓴 광부(관절을 코드로 움직임: 걷기·휘두르기·환호, 벽 뒤 윤곽), 횃불·화로·불티, 버팀목, 광산 벽 = 칸 지도를 따른 높이 지도 한 덩어리 통바위, 광석 덩이 = 벽을 조금 파고든 막장 면(`makeNode`·`patchAttrs`: 채굴 화면과 같은 `previewFace`·`faceShader`, 둘레는 벽 빛깔로 이어짐), 큰 광맥, 상자, 파편, 빛 번짐·색보정 후처리, 카메라(`orbit`·`zoom`)
- `digface.js` 채굴 근접 화면(별도 장면·후처리): 광산 벽과 같은 통바위 막장(절리 `joints`·틈 그늘, 둘레는 앞으로 휘어 감쌈), 횃불, 광맥(`veinlook.js`)·금·깎인 속살, 확대(`zoom`: 겨눈 쪽을 따라감), 곡괭이 옆 휘두르기(타격감: hit-stop `stopT`·화면 쿵 `punch`·덩이 자리 반짝임 `stepGlint`(깊어도 겉 알갱이에서 가끔, 얕을수록 자주)·큰 돌덩이, `setOnImpact`로 소리·진동, 불똥 `flint`: 날아가는 방향으로 누운 판 `flintMesh`, 양은 `HOSTS/ORES.spark`(석영질)), 고리 색 `risk`(`pickRisk`), 광석 덩이 `makeLump`(울퉁불퉁한 덩이, 꼭짓점 색으로 광물·녹·바위 비율 = 순도, 금속 광택 `aMet`), 덩이 위 겉 알갱이 `grains`(납작한 알갱이, 반짝임이 여기서 남), 정+망치 두드리기, 돌조각·먼지·불똥, 면 그물은 캐는 면 안만 1.25cm로 촘촘(`GX`·`GY`, 겉 굴곡은 성긴 그물에서 보간), 조각 막장은 깊이를 `fragDepth`로 재고(`reshape(box)`: 친 둘레만) 금은 3mm 거리 그림 `crackTex`(RG: 조각 경계까지 거리·금 세기, `drawCracks`; 셰이더 `uCrackOn`이 거리로 선을 그려 확대해도 또렷), 떨어지는 다각형 조각 `dropChunk`·`stepSlabs`(소리 `sfx.slab`), 깨지며 튀어나오는 원석(`sfx.pop`), 화면 점 → 면 좌표(`faceAt`), 채석장 면(`face.q`: 낮빛 `daylight`·분필 먹줄·구멍·쐐기 `syncQuarry`·떨어지는 덩어리 `dropSlab`)
- `frag.mjs` 광석 막장 바위 조각(순수): 켜 `LZ`(깊을수록 두껍게 `layerT`)·켜마다 보로노이 조각(깊을수록 크게 `layerG`, `cellOf`·`fragPoly`), 상태 `f.fr = {s, gone, dmg}`, 드러난 켜 `layerAt`·깊이 `fragDepth`, 금 `crackField`(경계까지 거리 e·세기 s)·`crackAt`(조각 경계에서만, 금 간 만큼 이어짐 + 떨어진 자리 턱)
- `veinlook.js` 막장 셰이더(`faceUniforms`·`setFace`·`faceShader`: 모암 결(석회암 층리·화강암 알갱이·대리암 결·킴벌라이트 각력)·광맥 띠(`veinCol`: 석영 결정 모자이크 `xtal`(배율 고정: 자리마다 바꾸면 화소 잡음), 결정 단위 황화물 덩이, 겉(산화대)만 공작석·갈철석 얼룩·녹슨 황화물, 깨진 속살은 황화물 광택, 바위 법선 대신 매끈한 굴곡 `vH`(결정 경계처럼 끊기는 높이는 쓰지 말 것)·거친 겉(roughness 0.66)·멀면 결 흐림)·금(거리 그림)·깎인 속살): 광산 막장(scene)과 채굴 화면(digface)이 같이 쓴다
- `forest.mjs` 숲·벌목(순수): 나무 `makeTree`/`genForest`(남문 밖 `FOREST_AREA`, 소나무·참나무), 도끼질 = 줄기 둘레 12칸(`sectorOf`) 중 선 쪽이 파임(`cutSwing`), 처음 판 칸이 홈 `notch`, 남은 단면 `remain`이 `hinge` 아래면 넘어감 `fallCheck`(홈 ≥ 지름 25% + 반대쪽 베기면 홈 쪽으로 곱게, 아니면 덜 붙은 쪽으로·밑동 쪼개짐 `clean:false`), 넘어가는 길 `inFallPath`, 토막 `logsOf`(밑동부터 2.4m, 위로 가늘게)·톱질 횟수 `strokesFor`·값 `logValue`
- `house.mjs` 집 짓기(순수): 단계 `stageOf`, 일 자리 `spotsOf`, 재료 고르기 `pickLogs`(기둥감·보감·서까래감 지름)·모자란 것 `missing`·쓰기 `consume`, 이름 `MAT_NAME`
- `home-scene.js` 숲·통나무·집터 3D(그리기만): 도끼 자국 칸·홈 모양 밑동, 넘어가는 나무(그루터기+돌림), 누운 나무 톱 자리·켠 정도, 토막, 단계별 집(말뚝·다진 터·기단·주춧돌·기둥·보·서까래·이엉·흙벽·완성 문·굴뚝), 일 자리 고리
- 대장일(`sim.mjs`): 숯가마 `loadKiln`/`lightKiln`/`takeCharcoal`(`KILN`: 하룻밤, 나무 kg × 20%), 쇠부리 `smeltPlan`/`startSmelt`(광석 덩이 → 숯 kg = 광석 kg × `METALS.char`, 쇠 = 광물 kg × `frac`) → `bellows`로 열 `s.work.T`를 띠(`smeltBand`) 안에(위면 `loss`), `workTick`, 단조 `canForge`/`startForge`(`RECIPES`: 연장 `gives`·팔 것 `sell`) → 화덕 곁 `bellows`로 달구고(화덕 밖이면 빨리 식음) 모루 곁 `hammerStrike`(`FORGE.min` 아래면 금), `abandonWork`, `sellGoods`. 자리 `SMITHY`(가마·화덕·모루, 대장간 앞마당), 빛깔 `heatColor`(data)
- `labor.js` 숲·집터·대장간 몸일 입력(Space 하나): 풀무질 = 박자, 망치질 = 누르다 놓기, 도끼질·자귀질 = 누르다 놓기(자귀는 알맞은 힘 칸), 톱질·달구질·이엉·흙벽 = 박자 맞춰 누르기(`BEAT`, 너그러움 = 숙련 `zone`), 돌·기둥 들기 = 누르고 버티기(오래 버티면 `buildSlip`), 화면 아래 일 막대 `#work`, 장면에 넘길 손 연장·자세 `act()`
- `app.js` 진입점: 입력(키보드·마우스·터치 막대·두 손가락, 터치 채굴은 막대 = 조준·⛏/🔨 버튼 = 힘), HUD, 패널(상점(볏짚·진흙)·대장간(도끼·톱·자귀)·집·집터 `plotPanel`·석재·목재 마당·광산 입구·의뢰·설정 ⚙: 소리·게임 초기화), 토막 싣기 E, 떠오르는 글자, 자동 저장
- `sound.js` 합성 효과음
- `shop/` 이전 가게 경영 시제품(독립, 테스트 `tests/shop.test.mjs`)
- `tests/*.test.mjs` 규칙 테스트

## 규칙
- 채굴 순서: 광석은 곡괭이로만 깬다: 덮은 암반에 금이 쌓임 → 금 간 경계 모양 그대로 조각이 떨어져 패임(보이는 금 = 떨어질 조각 경계) → 깊을수록 큰 덩어리 → 마지막에 깨지며 원석이 튀어나옴(원석이 겉에 저절로 생겨 보이면 안 된다; 덩이는 처음에 모두 3cm 이상 묻혀 있다). 보석은 곡괭이로 큰 바위를 걷어 냄 → 정으로 깎아 광맥 속 원석 덩이(`face.lumps`: 무게 `w` 제각각, 반지름 ∝ 무게^(1/3))를 드러냄 → 다 드러나면(`lumpExposure` ≥ 0.75) 빠져나옴. 갑자기 생기지 않고 보이며 드러나야 한다. 보석·석영(`glow`) 결정은 곡괭이에 깨진다(`shattered`, 순도 없음). 광석 순도는 연장과 무관하게 덩이 깊이로 정해진다(곡괭이질이 잡석을 붙이면 안 된다). 가방·무게는 0.1kg 단위(`kg1`). 원석 품질 등급은 매기지 않는다.
- 채석: 무른 돌(석회암·대리석)은 곡괭이 홈 + 바닥 쐐기, 화강암은 정 구멍 + 쐐기(plug and feather). 뜬 돌은 썰매를 직접 끌어 석재 마당에 판다. 혼자 끄는 것·값은 게임 편의(현실은 굴림대·소·여럿).
- 벌목(현실: 넘길 쪽에 수구(홈)를 지름 1/4~1/3 파고 반대쪽에서 추구(베기)를 넣어 경첩을 남기면 홈 쪽으로 넘어간다. 홈 없이 베면 갈라지며 엉뚱하게 넘어간다(바버체어)). 넘어가는 나무에 맞으면 기력 -300·밀려남. 톱질로 2.4m 토막, 썰매로 나른다. 그루터기 5일 뒤 새 나무는 게임 편의.
- 집(초가 두 칸): 터 다지기 → 기단·주춧돌 → 기둥 다듬기(자귀) → 기둥·보 세우기 → 서까래·이엉 → 흙벽. 단계를 시작할 때 재료를 쓴다. 혼자 짓기·볏짚·진흙을 상점에서 사는 것은 게임 편의(현실은 품앗이, 볏짚은 농사). 다 지으면 방세 없음·싼 밥·광(원석 보관).
- 대장일(현실: 숯 → 쇠부리(괴련철 제련로, 풀무로 바람) → 단야(달군 쇠를 망치로)). 쇠 빛깔이 곧 열(노랑 1100℃대 → 검붉음 700℃대 아래는 치면 금). 숯 하룻밤·제련 몇십 초·대장간 마당 빌려 쓰기는 게임 편의.
- 생활 숙련(`s.skills`: 벌목·목수·대장일)은 하는 만큼 오른다. 돈은 다음 단계(연장·집터)와 자기 성장에 쓰게 한다(사용자 요구: 돈 자체보다 강해지고 높아지는 데 쓸 때 기쁨).
- 광산에서 보이는 덩이와 채굴 화면은 같은 것으로 보여야 한다: 통바위 벽에 드러난 같은 막장(`previewFace`·`veinlook.js`).
- 숙련도·곡괭이로 손맛이 달라진다: 초보는 떨림·빗나감이 크고 금 내기가 더디다. 무거운 곡괭이는 숙련도가 있어야 든다.
- 채굴 화면 터치: 한 손가락 끌기 = 화면 이동(조준 아님), 조준은 왼쪽 막대. 연장(곡괭이·정)은 바위에 가리지 않게 늘 위에 그린다.
- 검토·설계 때마다 현실에서는 어떤지 같이 확인해 답한다(근거·출처, 모르면 "확실하지 않음"). 게임 편의로 현실과 다르게 둔 규칙은 그렇다고 밝힌다(사용자 요구).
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
