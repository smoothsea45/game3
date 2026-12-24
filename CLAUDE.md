# 의식주

중세 산골 마을 구름골에서 사는 3인칭 3D 웹게임(목표: 스팀에 낼 만한 완성도, 폰에서도 된다). 아버지의 옛집에 온 주인공이 광산·채석·벌목·대장일로 빚을 갚고 집을 짓고, 아버지의 등을 찾는다(6장). 이후 자연 채집(식재료·실) → 의·식·주 만들기. 빌드 없는 정적 웹 + Three.js(`vendor/three.module.js`, r160). 후처리 부품은 `vendor/addons/`(r160 examples/jsm), `index.html`의 importmap으로 `three`·`three/addons/`를 잇는다. 질감·모델·하늘은 `assets/`(Poly Haven CC0, `assets/CREDITS.txt`. 눈앞에서 보는 돌벽·지붕·널·기둥은 1k webp `FINE`, 나머지는 512 jpg).

## 코드 지도
### 규칙 (순수, `tests/`가 지킨다)
- `data.mjs` 자료: 광물(`ITEMS`, kg당 값)·모암(`HOSTS`: 단단함 `hard`·정이 먹히나 `chisel`·결 `look`)·광맥(`ORES`: 광맥 폭 `vein`·원석 kg `yield`·광맥 깊이 `depth`·단단함·나오는 층·모암 비율 `host`·겉빛 `band`/`band2`/`speck`)·암벽 면(`FACE`)·곡괭이/정 수치(`DIG`)·곡괭이(`need` = 들 수 있는 숙련도)·가방·숙련도(`xpNeed`·`levelBonus`: 기력·팔 힘 `arm`·떨림 `sway`·빗나감 `scatter`·손놀림 `ctrl`: 연장 끝이 겨눈 곳을 따라가는 빠르기 `toolPt`)·깊이 보정(`depthScale`: 처음 나는 층보다 깊을수록 광맥 단단함 `hm`·양 증가)·채석장 돌(`STONES`: 무른 돌 `soft`·밀도·kg당 값·숙련도 `need`)·돌 크기(`BLOCKS`)·채석 수치(`QUARRY`)·썰매(`SLED`: 끌 수 있는 무게 `cap0`+`capLv`·kg·m당 기력 `perKgM`·밧줄 `rope`)·수치. 집 일 횟수·시계 `CLOCK`(게임 한 시간 = 실제 70초, 일어남 7시, 상점 6~22시)·광물 녹빛 `rust`
- `world.mjs` 지도: 마을(`VILLAGE`, 울타리 안 폭 `VW`, 동문 밖 채석장 `bed` 3곳·서남쪽 석재 마당 `mason`, 막히는 장식 `props`: 네모 `hw`·`hd` 또는 둥근 `r`. 찾을 때는 번호가 아니라 `kind`로), 광산 층 만들기(`genFloor`: 덩이는 벽에 붙은 칸에만·광맥·보물상자, 씨앗 고정·모든 빈칸 연결 보장), 덩이가 기댄 벽 방향 `wallDir`
- `sim.mjs` 규칙: 움직임·충돌, 채굴(`previewFace(덩이)`: 덩이마다 씨앗이 고정된 막장(광맥 띠 `vein`(`veinAt`)·모암 `host`) — 광산 화면 미리보기와 `beginDig`가 같은 면, 판 깊이 `d`·금 `c`(gw×gh), `faceBase`/`cellAt` → `digStrike(x, y, 힘)` 곡괭이: 넓고 깊게 판다(`PICK_DIG`, 광맥에 금) (광석 막장은 `oreBlow`: 맞은 둘레 드러난 조각마다 금 `fr.dmg`가 쌓이고(조각마다 질김 `fragTough`), 다 갈라진 조각은 통째로 떨어져 `res.chunks`(다각형 `poly`·켜 `k`·두께 `t`) 켜 두께만큼 패임, 위 켜 남은 조각도 같이 떨어지고 밑 켜엔 금 0.3이 번짐. 상태 점 `d`·`c`는 조각 깊이에서 다시 잼. 덩이 금 `L.dmg` ≥ 1이고 드러남 ≥ `POP_AT`(덩어리가 덮으면 그 55%)이면 깨지며 튀어나옴. 옛 저장은 `fragFromDepth`) → `digChisel(x, y)` 정: 좁고 얕게 다듬음. 광석 덩이 순도 `lumpGrade(o, L)`(`GRADE`: 깊이 z가 클수록 높음, 덩이마다 해시로 흔들림, 보석 1)로 가방에 덩이째 넣는다(`res.lumps`). 광석 막장은 정 불가(`nochisel`), 보석 결정은 곡괭이에 닿으면 깨짐(`shattered`, 떼어내기 `pry`는 광석만). 곡괭이 위험 `pickRisk`(보석만, 결정 3cm 앞부터). 곡괭이 위력은 깊이와 무관. 모암은 `HOSTS.hard`만큼 곡괭이에 파이고 `chisel:false`면 정이 안 먹힘(`softHost`) → 광맥이 20% 미만 남으면 끝, 화면용 `digView`), 숙련도, 상자, 의뢰, 팔기·올리기, 하루 살림 `rest`(날짜 `day`, `LIVING` 방세·기름, 빚 `debt`·`DEBT_RATE`), 배 `s.full`(`HUNGER`: 기력 쓴 만큼 `spend`·밤새 줄어듦, `hungerK` 연장 힘, `restK` 잠 회복, `FOOD` 집밥 `eatHome`·주먹밥 `buyRice`/`eatRice`·`s.rice`), 가방 `s.ores` = 원석 덩이 `{id,item,w,p}`(순도 p, `oreKg`·`lumpValue`·`takeOre`: 값·의뢰·재료는 순도만큼), 채석장(`bedNode`·`beginQuarry(s, 돌, 크기)` → 같은 채굴 화면 `s.dig = {bed}`, 면 `face.q`: 먹줄 덩어리·단계 `cut`(무른 돌: 곡괭이로 위·양옆 홈, 덩어리 안을 치면 `chipped`)/`drill`(화강암: 정으로 먹줄 점마다 구멍)/`wedge`(쐐기를 고르게, 한 개만 앞서면 `tight`) → `splitBlock`: 썰매 `s.sled`에 실림), 썰매(`grabSled` G·`haulCap`·`sledSpeedK`: 무게만큼 느리고 `move`에서 kg·m당 기력, 모자라면 `stuck`, 광산에 들어가면 놓음 → `sellStone` 석재 마당), 시각·날씨 `passTime`·`weatherOf(씨앗, 날, 시)`(해·흐림·비·안개), 광산 `enterMine`(1층과 5의 배수, 가 본 곳만)·`descend`·`goVillage`, 저장(v17: 시각·이야기 `story`, v16: 숯 `charcoal`·숯가마 `kiln`·금속 `metal`·팔 물건 `goods`·대장간 일 `work`·대장일 숙련 `skills.smith`, 숯가마 자리 나무 치움, v15: 숲 `trees`·토막 `logs`·집 `house`·광 `store`·연장 `tools`·생활 숙련 `skills`·썰매 `kind`(stone/logs), v14: 채석장·썰매, v13: 배·주먹밥, v12: 날짜·빚, v11: 옛 kg 합계 가방은 2kg 이하 순수 덩이로·잡석은 돈으로, v10: 무게 없는 옛 원석 덩이 면은 버림, 은·월광석은 돈으로, v1~v4 변환: 돌 덩이 제거)
- 대장일(`sim.mjs`): 숯가마 `loadKiln`/`lightKiln`/`takeCharcoal`(`KILN`: 하룻밤, 나무 kg × 20%), 숯 사기 `buyCharcoal`, 쇠부리 `smeltPlan`/`startSmelt`·단조 `canForge`/`startForge` → `s.work.stage`를 누름 하나로 넘긴다(`workPress`/`workRelease`/`workTick`, 일하는 자리 `atWork` = 장소 안내가 뜨는 거리와 같게): 쇠부리 `cold`(불 지피기)→`burn`(누르는 동안 바람, 열 `T`를 `smeltBand` 안에)→`charge`(숯·광석 더)→`burn`→`slag`(쇠똥)→`burn`→`pull`(꺼내기), 단조 `newForge`: 마디마다 열 `seg`·앞뒤 두 면 남은 두께 `cells`, `cold`→`heat`(불 `F`를 풀무로 키우고 `workSlide`로 쇠를 밀어 고루 달굼)→`workCarry`→`strike`(망치 자리 `hx`, 같은 자리 거푸 `same`·굳음 `cold`·다 폄 `flat`이면 헛손질, 이어 치면 가락 `run`, `workFlip` 뒤집기)→쇠는 `quench`(담금질) → `forgeQuality` 0~3(`QUALITY`: 제대로 친 비율, 태움·담금질 놓침 -1, 대장일 숙련 상한), 물건 품질 `s.qual`(값 `goodsValue`)·내 곡괭이 `s.pickQ`(`pickOf` 힘), 쇠막대 `buyIron`, `abandonWork`, `sellGoods`. 화면·소리·막대·카메라 다가가기(`scene.focus`)는 `forge.js`(`#forge`, 벼리기 버튼 `#smPad`). 벼리기는 근접 화면 `smithface.js`(화덕 숯불·모루·물통, 마디 열·두께로 만드는 쇠 한 덩어리 `shape`·물건 꼴 `SHAPE`, 망치·집게·불똥·김, `body.smithing`). 자리 `SMITHY`(가마·화덕·모루, 대장간 앞마당), 빛깔 `heatColor`(data)
- `frag.mjs` 광석 막장 바위 조각(순수): 켜 `LZ`(깊을수록 두껍게 `layerT`)·켜마다 보로노이 조각(깊을수록 크게 `layerG`, `cellOf`·`fragPoly`), 상태 `f.fr = {s, gone, dmg}`, 드러난 켜 `layerAt`·깊이 `fragDepth`, 금 `crackField`(경계까지 거리 e·세기 s)·`crackAt`(조각 경계에서만, 금 간 만큼 이어짐 + 떨어진 자리 턱)
- `forest.mjs` 숲·벌목(순수): 나무 `makeTree`/`genForest`(남문 밖 `FOREST_AREA`, 소나무·참나무), 도끼질 = 줄기 둘레 12칸(`sectorOf`) 중 선 쪽이 파임(`cutSwing`), 처음 판 칸이 홈 `notch`, 남은 단면 `remain`이 `hinge` 아래면 넘어감 `fallCheck`(홈 ≥ 지름 25% + 반대쪽 베기면 홈 쪽으로 곱게, 아니면 덜 붙은 쪽으로·밑동 쪼개짐 `clean:false`), 넘어가는 길 `inFallPath`, 토막 `logsOf`(밑동부터 2.4m, 위로 가늘게)·톱질 횟수 `strokesFor`·값 `logValue`
- `house.mjs` 집 짓기(순수): 단계 `stageOf`, 일 자리 `spotsOf`, 재료 고르기 `pickLogs`(기둥감·보감·서까래감 지름)·모자란 것 `missing`·쓰기 `consume`, 이름 `MAT_NAME`
- `npc.mjs` 마을 사람 13명과 하루: 길목 `NET`·`LINK`를 따라 걷는다. 자리는 **시각만의 함수** `whereIs(s, id)` → `{x, z, face, act, in}`(저장 안 함). 이야기가 붙잡아 둔 자리는 `s.story.place[id]` → `SPOT`. 가까운 사람 `nearFolk`, 밀려나기 `pushOut`
- `story.mjs` 이야기(6장): 걸음 `STEPS`(차례대로, `ok`면 저절로 넘어감 `tickStory`), 대화 마디 `T`(말 `say`: `나:` 내 말·`(…)` 속말, 고르기 `opt`: [글, 다음, 일, 조건]), `startTalk`·`optsOf(s, 마디, seen)`·`endNode`·`runAct`, 덤 이야기 `SIDES`, 업적 `FEATS`, 일지 `journal`, 가리킬 곳 `markOf`, 편지 `LETTER`

### 그리기 (상태를 읽기만)
- `scene.js` 장면 전체: 실사 질감을 삼면 투영 `W(묶음, 색, 크기, 옵션)`(`triplanar`)·땅 섞기 `terrain`·결 따라 감기 `grainUV`로 입힘, 빛깔 다듬기 `TONE`·`SAT`, 마을 `buildVillage`·정거장 `makeStation`(광산 입구·등·궤짝·유품), 불빛 `fireLights`(가까운 것)·`torch`/`TOR`(먼 횃불이 둘레를 비춤), 광석 막장 `makeNode`, 층마다 다른 바위 `STRATA`, 후처리(배경 흐림 `FocusShader`: `shot.focus`가 있을 때만, 거리는 알파 칸에 → 번짐 → `GradeShader`: 밝기 `gam`·알갱이), 깨진 화소 막기 `SOUND`/`okv`·`opaque_fragment`, 품질 `quality`·해상도 저절로 `autoRes`, 코앞 물건 걷힘 `nearFade`(점점이 + 주인공을 가린 것은 몸 둘레만 비침 `heroU`, 새 재질도 `nearFade`로 감싼다)·대화 때 풀잎 걷힘 `userData.fol`, 시야 `los`. 마을은 한 번 지으면 쥐고 있다가 다시 쓰고(`town`), 셰이더는 미리 만든다(`settled` → app `settle`). 도움 `groundAt`(발밑 재질 이름)·`nearFire`·`info`·`_d`(시험용)
- `camera.js` 3인칭 시점(`scene.rig`): yaw 0 = 남쪽에서 북쪽을 본다, 앞 = (−sin, −cos). 벽 피하기 `solidAt`, 굴에서 벽에 붙으면 빈 쪽으로 밀기 `push`, 사람 곁에 서면 옆으로 비켜 상대가 보이게 `beside`, 정한 장면 `shot = {pos, look, fov, k, cut, out, focus, dof}`(대화·첫 화면·유품), 얼굴 빛 `key`
- `sky.js` 하늘·해·달·구름·비와 시각마다의 빛·안개·노출
- `cave.js` 천장 있는 굴(칸 지도 → 거리장 → 표면 그물), 막장 자리는 벽에 구멍을 내고 `makeNode`를 끼운다
- `village.js` 마을 부품 `createVillageKit`: 목골조 집 `house`(짓는 중 `parts`·`grow`)·노점·대장간·우물·수레·갱 수레 `hunt`·풍차·밭·울·잔칫상 `feast`, 나무 `plantTrees`·풀 `plantGrass`(바람), 땅 재질 `groundMat` + 그림 `makeMask`(R 흙·G 돌길·B 건물 밑 그늘·A 풀), 움직이지 않는 그물 합치기 `bake`(움직이는 무리는 `userData.live`). 새 마을 물건은 `buildVillage`의 `still`에 넣으면 저절로 합쳐진다
- `quarry.js` 채석장 벼랑·기중기·사다리(`crane()`을 `build()`보다 먼저)
- `home-scene.js` 숲·통나무·집터·대장간 마당 3D(그리기만): 도끼 자국 칸·홈 모양 밑동, 넘어가는 나무(그루터기+돌림), 누운 나무 톱 자리·켠 정도, 토막, 내 집(`village.js`의 `house`를 단계별 `parts`·`grow`로: 돌 쌓기 → 깎은 기둥 → 뼈대 → 서까래·이엉이 처마부터 → 외·흙벽이 차오름 → 완성), 일 자리
- `people.js` 사람 모형 읽기(`grab`: 눌린 것을 `DecompressionStream`으로 풀고, 없는 브라우저는 `vendor/addons/libs/fflate.module.js` → `unpack`)·피부(살결 `poreTex`·눈 반짝임·테두리 빛 `rimLight`: 스치는 가장자리는 줄인다, 안 그러면 천 주름을 따라 하얀 점선이 난다)/천 재질·동작 섞기·IK·옷자락·표정·시선, `actor.js` 연장 쥔 몸짓(연장 길을 먼저 그리고 두 손이 따라 쥔다: `WAY`·`HOLD`·`LIVE`), `gear.js` 손 연장·짐 모형, `hero.js` 주인공, `folk.js` 마을 사람(한 사람씩 불러옴). 사람 크기 = 미터 × `SCALE` 0.62
- `digface.js` 채굴 근접 화면(별도 장면·후처리): 광산 벽과 같은 통바위 막장(절리 `joints`·틈 그늘, 둘레는 앞으로 휘어 감쌈), 횃불, 광맥(`veinlook.js`)·금·깎인 속살, 확대(`zoom`: 겨눈 쪽을 따라감), 곡괭이 옆 휘두르기(타격감: hit-stop `stopT`·화면 쿵 `punch`·덩이 자리 반짝임 `stepGlint`(깊어도 겉 알갱이에서 가끔, 얕을수록 자주)·큰 돌덩이, `setOnImpact`로 소리·진동, 불똥 `flint`: 날아가는 방향으로 누운 판 `flintMesh`, 양은 `HOSTS/ORES.spark`(석영질)), 고리 색 `risk`(`pickRisk`), 광석 덩이 `makeLump`(`orekit` 모형), 깨진 바닥 `brokenDepth`·`jagged`(기울고 뜯긴 단면, 금 그림도 같은 휨), 곡괭이질 동작(손이 먼저·머리가 뒤따라·박혀 떨림·비집어 빼기), 연장은 `wipe`로 깊이를 지우고 늘 위에(손·팔은 안 그린다), 덩이 위 겉 알갱이 `grains`(납작한 알갱이, 반짝임이 여기서 남), 정+망치 두드리기, 돌조각·먼지·불똥, 면 그물은 캐는 면 안만 1.25cm로 촘촘(`GX`·`GY`, 겉 굴곡은 성긴 그물에서 보간), 조각 막장은 깊이를 `fragDepth`로 재고(`reshape(box)`: 친 둘레만) 금은 3mm 거리 그림 `crackTex`(RG: 조각 경계까지 거리·금 세기, `drawCracks`; 셰이더 `uCrackOn`이 거리로 선을 그려 확대해도 또렷), 떨어지는 다각형 조각 `dropChunk`·`stepSlabs`(소리 `sfx.slab`), 깨지며 튀어나오는 원석(`sfx.pop`), 화면 점 → 면 좌표(`faceAt`), 채석장 면(`face.q`: 바깥 빛 `daylight` — 낮은 해, 밤은 횃불, 바닥·벼랑·부스러기는 돌 빛깔 `out`·분필 먹줄·구멍·쐐기 `syncQuarry` · 갈라지면 `dropSlab`: 먹줄 안의 벽 그대로 `slabGeo`가 미끄러져 떨어지고(`stepSlab`) 그 자리는 움푹 남는다 `qpit`, 재질 `slabMat`은 채석 시작 때 미리 만든다 `warmSlab`, 떨어지는 동안 `ending` → `body.digend`로 조작판을 걷는다)
- `veinlook.js` 막장 셰이더(`faceUniforms`·`setFace`·`faceShader`: 모암 결(석회암 층리·화강암 알갱이·대리암 결·킴벌라이트 각력)·광맥 띠(광석 질감 `uOre`/`uOreN`, 들쭉날쭉한 가장자리·곁가지, 겉은 먼지·녹, 갓 깨진 속은 또렷)·금(거리 그림)·깎인 속살, 채석장은 `uHostEdge` 0이라 벼랑 전체가 한 돌): 광산 막장(scene)과 채굴 화면(digface)이 같이 쓴다
- `orekit.js` 광물·연장 모형(장면·채굴 화면·아이콘이 같이 씀): 광석 질감 `oreTex`(`assets/tex/ore_*`, `tools/ore_tex.py`로 직접 구움: 색 + `_n` RG 법선·B 광석 자리), 물체 삼면 투영 `objTri`, 깨진 돌 `brokenGeo`, 원석 덩이 `makeLumpModel`(순도 = 모암이 붙은 만큼)·보석 `gemMat`(면마다 비치는 빛을 셰이더로: 도형 속성 `aG`·`aE`·`aX`·`aY`, `gemGeo`가 넣는다), 곡괭이 `makePickModel`(단계별)·장갑·팔(지금은 안 씀)
- `smithface.js` 벼리기 근접 화면(마디 열·두께로 만드는 쇠 한 덩어리 `shape`, 불꽃·불똥·떨어지는 쇠껍질), `forgekit.js` 대장간 물건 모형(벼린 쇠 `steelMat`·모루·받침·망치·집게·숯·화덕, 마당의 풀무 `makeBellows`·쇠부리 가마 `makeBloomery`): 근접 화면과 마당이 같은 모형을 쓴다

### 화면·입력
- `app.js` 진입점: `phase` load → title → play(cine·roll), 입력(마우스 잠금 둘러보기·키보드·터치·`pad.js` 게임패드), 곁에 선 것에 할 일 `list`/`doUse`(E 첫째·T 둘째)·일 `actionDown`(Space·왼쪽 단추·`#act`), 이야기 흐름(`intro`·`party`·`ending`·`roll`), 저장(`uisikju-mine-v1`, 설정 `uisikju-opt`). 시험: `?play`(첫 화면 건너뜀)·`?hold`(해상도 고정)·`window.__game`
- `hud.js` 나침반·할 일(누르면 도움말 `goalTip`)·몸 상태·시각·돈·금빛 표시, `talk.js` 대화(어깨 너머 ↔ 얼굴, 실제 머리뼈 자리를 천천히 따라감 `heads`, 막는 것 없는 쪽 고르기), `shell.js` 첫 화면·편지·장 제목·맺음말, `panels.js` 양피지 창 전부(내 정보 탭: 일지·상태·가방·숙련·약도·설정), `map.js` 손그림 약도(갱은 확대·벽 빗금), `digplay.js` 채굴 화면 조작·띠, `credits.js` 맺음말
- `ui.js` 인터페이스 부품(그림만): 아이템 그림표 `ic`/`lump`(`assets/ui/items.webp` 10×8칸 = `CELLS` 차례, `tools/icons.html`+`node tools/icons.cjs`로 게임 모델을 구움), 글 속 이모지→그림 `rich`(패널·HUD·알림이 모두 지남), 선 그림 `gl`, 창 `win`(머리·탭·몸·아래 단추)·카드 `card`·조건 조각 `req`. 새 창은 `panels.js`에 이 부품으로 만든다
- `labor.js` 숲·집터 몸일 입력(Space 하나): 도끼질·자귀질 = 누르다 놓기(자귀는 알맞은 힘 칸), 톱질·달구질·이엉·흙벽 = 박자 맞춰 누르기(`BEAT`, 너그러움 = 숙련 `zone`), 돌·기둥 들기 = 누르고 버티기(오래 버티면 `buildSlip`), 화면 아래 일 막대 `#work`, 장면에 넘길 손 연장·자세 `act()`
- `forge.js` 대장간 화면·소리·막대
- `sound.js` 녹음 묶음 `fx`·둘레 소리 고리·음악(때·곳마다)·굴 울림. 합성음은 쓰지 않는다(사용자 취향: 합성 긁힘·딸깍·둔탁한 퍽은 "짜친다")

### 도구
- `tools/people/` 사람 만들기(블렌더 `bpy`): `build.py <이름>` = 몸 `mh.py`(MakeHuman CC0, 자리 `MPFB`) → 옷 `wear.py`(천 시뮬레이션) → 머리털 `hair.py`(가는 다발 `THIN`을 겹친다: 굵으면 종이 띠처럼 보인다. 두건·모자 `caps`에 닿는 다발은 버리지 않고 눕힌다: 버리면 맨살 구멍이 난다. 수염 `whiskers`는 얇은 바탕 `beardcap` 위에 올로 길이를 내고, 앞쪽 긴 올은 `drape`로 옷깃 위에 얹는다: 바탕을 두껍게 부풀리면 올이 그 속에 묻혀 턱이 맨 널빤지가 된다) → 피부 `skin.py` → 굽기 → 눌러 담기 `pack.py`(점마다 차이를 바이트 켜로 나눠 gzip, 손실 없음, 12.1 → 4.9MB) → `assets/people/<이름>.bin`+webp. 모형을 손으로 바꿨으면 `pack.py`를 돌린다. 차림은 `folk.py`, 동작은 `moves.py`(Quaternius UAL CC0)
- `tools/sound/` 소리 묶기·짧은 곡, `tools/fonts.py` 글꼴 추리기(**글을 고치면 다시 돌린다**: 쓰인 글자만 담겨 있다), `tools/icons.*` 아이콘 굽기, `tools/ore_tex.py` 광석 질감, `tools/stamp.mjs` 버전 찍기, `tools/deadzone.cjs` 까만 화면(깨진 화소) 전수 검사
- `shop/` 이전 가게 경영 시제품(독립, 테스트 `tests/shop.test.mjs`)

## 규칙
- 채굴 순서: 광석은 곡괭이로만 깬다: 덮은 암반에 금이 쌓임 → 금 간 경계 모양 그대로 조각이 떨어져 패임(보이는 금 = 떨어질 조각 경계) → 깊을수록 큰 덩어리 → 마지막에 깨지며 원석이 튀어나옴(원석이 겉에 저절로 생겨 보이면 안 된다; 덩이는 처음에 모두 3cm 이상 묻혀 있다). 보석은 곡괭이로 큰 바위를 걷어 냄 → 정으로 깎아 광맥 속 원석 덩이(`face.lumps`: 무게 `w` 제각각, 반지름 ∝ 무게^(1/3))를 드러냄 → 다 드러나면(`lumpExposure` ≥ 0.75) 빠져나옴. 갑자기 생기지 않고 보이며 드러나야 한다. 보석·석영은 숙련될수록 정이 세지고 빨라져(`levelBonus.chisel`·`chiselCool`·`edge`: 금 안 간 바위도 먹힘) 숙련 15쯤이면 정만으로 빨리 온전히 캔다(사용자 요구). 보석·석영(`glow`) 결정은 곡괭이에 깨진다(`shattered`, 순도 없음). 광석 순도는 연장과 무관하게 덩이 깊이로 정해진다(곡괭이질이 잡석을 붙이면 안 된다). 가방·무게는 0.1kg 단위(`kg1`). 원석 품질 등급은 매기지 않는다.
- 채석: 무른 돌(석회암·대리석)은 곡괭이 홈 + 바닥 쐐기, 화강암은 정 구멍(먹줄 따라 16cm마다) + 쐐기(plug and feather). 뜬 돌은 썰매를 직접 끌어 석재 마당에 판다. 혼자 끄는 것·값은 게임 편의(현실은 굴림대·소·여럿).
- 벌목(현실: 넘길 쪽에 수구(홈)를 지름 1/4~1/3 파고 반대쪽에서 추구(베기)를 넣어 경첩을 남기면 홈 쪽으로 넘어간다. 홈 없이 베면 갈라지며 엉뚱하게 넘어간다(바버체어)). 넘어가는 나무에 맞으면 기력 -300·밀려남. 톱질로 2.4m 토막, 썰매로 나른다. 그루터기 5일 뒤 새 나무는 게임 편의.
- 집(초가 두 칸): 터 다지기 → 기단·주춧돌 → 기둥 다듬기(자귀) → 기둥·보 세우기 → 서까래·이엉 → 흙벽. 단계를 시작할 때 재료를 쓴다. 혼자 짓기·볏짚·진흙을 상점에서 사는 것은 게임 편의(현실은 품앗이, 볏짚은 농사). 다 지으면 방세 없음·싼 밥·광(원석 보관).
- 대장일(현실: 숯 → 쇠부리(괴련철 제련로, 풀무로 바람) → 단야(달군 쇠를 망치로)). 쇠 빛깔이 곧 열(노랑 1100℃대가 가장 무르다 → 검붉음 700℃대 아래는 굳어 안 펴진다). 숯 하룻밤·제련 몇십 초·대장간 마당 빌려 쓰기는 게임 편의.
- 현실성을 최대한 살린다(사용자 요구): 구리·금 곡괭이 같은 없던 연장은 넣지 않는다. 곡괭이는 낡은 → 벼린 → 철 → 강철 날 → 강철. 1인칭 화면에 손·팔을 그리지 않는다(길고 어색하다는 지적). 채굴 화면·광산은 어둡지 않게.
- 벼리기는 킹덤컴2의 대장간 일을 본뜬다(사용자 요구): 열 막대 없이 쇠 빛깔로, 자리를 옮겨 가며, 앞뒤로, 다시 달구기에는 벌 없음, 품질 4단계.
- 대장간 미니게임(사용자 요구: 오래 걸리고 불합리하면 안 된다): 쇠부리 20~40초·벼리기 10~60초 안, 서툴러도 진행이 뒤로 가지 않고 끝까지 된다(손해는 쇠 20%까지·낮은 품질). 화덕↔모루를 걸어 오가게 하지 않는다. 지금 할 일이 글자로 적힌 큰 버튼(`#act`+`#actTx`)이 늘 보여야 한다. 나가기(`leaveWork`, 하던 일 남음 → `resumeWork`)와 버리기(두 번 눌러 확인, `abandonWork`) 버튼도 늘 보인다.
- 생활 숙련(`s.skills`: 벌목·목수·대장일)은 하는 만큼 오른다. 돈은 다음 단계(연장·집터)와 자기 성장에 쓰게 한다(사용자 요구: 돈 자체보다 강해지고 높아지는 데 쓸 때 기쁨).
- 광산에서 보이는 덩이와 채굴 화면은 같은 것으로 보여야 한다: 통바위 벽에 드러난 같은 막장(`previewFace`·`veinlook.js`).
- 곡괭이 박자(사용자 요구): 잘 먹히는 힘 구간(`levelBonus.sweet`, `pickWork`)은 초보 70~80% → 숙련 15에 60~90%로 넓어진다. 끝까지 치켜들면 오히려 덜 파인다. 힘은 누르는 순간부터 찬다(추스르는 동안도 끊김 없음). 차는 빠르기(`levelBonus.fill`)는 숙련될수록 빨라지고, 가장 빠를 때 구간 시작에 닿는 때 = 다시 내려칠 수 있는 때(`DIG.strikeCool`)로 맞춰 쉼 없이 이어 친다. 힘 막대에 밝은 띠로 보인다.
- 곡괭이 힘이 30%(`PICK_MIN`) 안 됐을 때 놓으면 취소(헛누름이 쌓여 곡괭이질하지 않게). 추스르는 중 놓은 한 번만 기다렸다 친다.
- 전체화면: HUD ⛶ 버튼, 터치 기기는 처음 누를 때 한 번 저절로(Fullscreen API). 아이폰은 요소 전체화면이 없어 `manifest.webmanifest`(display fullscreen)·apple 메타로 홈 화면에 추가해 연다.
- 채굴 화면 파편은 원석 덩이보다 작게·적게: 떨어지는 조각은 잘게 부서져 떨어지고(한 번에 10개까지), 부스러기는 1cm 안팎.
- 숙련도·곡괭이로 손맛이 달라진다: 초보는 떨림·빗나감이 크고 금 내기가 더디다. 정 두드리는 박자도 숙련(`chiselCool`)을 따른다(광산·채석장 같이). 무거운 곡괭이는 숙련도가 있어야 든다.
- 채굴 화면 터치: 한 손가락 끌기 = 화면 이동(조준 아님), 조준은 왼쪽 막대. 연장(곡괭이·정)은 바위에 가리지 않게 늘 위에 그린다.
- 막대를 쥔 채 누르는 버튼은 `click`이 아니라 `pointerdown`으로 받고, `#stickZone`(z 14)보다 위(z 15)에 둔다(폭 360px에서 버튼을 덮는다).
- 터치 막대는 붙박이: 걷기·채굴, 누르기 전·후 자리와 크기가 같아야 한다(사용자 요구). 조작은 막대 가운데(`#stick`)에서 잰다, 잡는 곳은 `#stickZone`. 떠다니는 막대로 되돌리지 않는다.
- 검토·설계 때마다 현실에서는 어떤지 같이 확인해 답한다(근거·출처, 모르면 "확실하지 않음"). 게임 편의로 현실과 다르게 둔 규칙은 그렇다고 밝힌다(사용자 요구).
- 실제 채광에 기댄다: 광물마다 실제 모암, 무른 바위는 곡괭이·단단한 바위는 정. 귀한 광물일수록 깊고 단단하고 드물다. 부산물 광물(공작석 등)은 넣지 않는다(사용자 요구).
- 채굴은 한 번 눌러 얻는 구조로 되돌리지 않는다(사용자 요구: 사실적이고 조작·시간이 들고 그만큼 값지게). 돌은 캐는 대상이 아니다.
- 채굴을 퍼즐로 만들지 않는다(칸·지뢰찾기·찾기 금지). 어려움은 머리가 아니라 몸으로: 조준·힘 조절·시간·기력. 기력은 넉넉하게(1000~).
- 광산 벽을 줄이거나 숨기지 않는다(카메라가 벽을 피해 다가온다).
- 화면 글은 짧게(사용자 요구: 구구절절 싫다). 설명은 늘 보이는 곳에 두지 않고 접는다: 창은 `hint()`(ⓘ 설명 펼치기), 할 일의 도움말은 할 일을 눌러 펼친다. 처음 해 보는 일만 한 번 알려 준다(`teach`, 그 일이 끝나면 저절로 지워진다). 모바일 창은 위 ✕·아래 닫기가 늘 보여야 하고 조작판이 덮으면 안 된다.
- 모바일은 키 없이 모두 되어야 한다: 곁에 선 것에 할 일은 `#uses` 단추와 둥근 `#act` 단추로 된다(둘에 같은 일을 겹쳐 띄우지 않는다). 새 화면은 412×892·860×400·데스크톱을 다 본다.
- 스팀에 낼 만한 완성도(사용자 요구: 가볍고 대충 만든 모바일 게임 느낌이 나면 안 된다). 눈높이 3인칭, 진짜 사람 비례, 머리 위 떠다니는 이름표·느낌표 없음, 번쩍이는 단추·이모지 없음. 창은 양피지 한 장, 글꼴은 송명·고운바탕·Pretendard.
- 이야기는 담담하게: 말은 짧게, 설명 대신 물건과 버릇으로. 사람마다 하루가 있고(낮 일터 → 저녁 솥 곁 → 밤 집) 밤에는 가게가 닫힌다.
- 그림·소리 재료는 CC0만(글꼴 OFL, 악기 소리 MIT 음원집으로 켠 곡). 넣을 때마다 `assets/CREDITS.txt`와 `credits.js`에 적는다.
- 성능 어림(412×892, 배율 1.25): 한 장면 그리기 100~320번, 삼각형 20~55만. 넘기면 합치기(`bake`)·인스턴스부터 본다.
- 셰이더에서 음수가 될 수 있는 값의 `pow`·`sqrt`, 0벡터 `normalize`, 거꾸로 된 `smoothstep(큰, 작은)`은 쓰지 않는다(정점 빛깔·법선은 가장자리 화소에서 0 아래·1 위로 넘어간다). 휴대폰 칩은 NaN을 내고, 한 화소만 깨져도 번짐이 화면을 네모나게 까맣게 덮는다(사용자 지적: 진행 불가). 이 컴퓨터의 소프트웨어 그리기로는 안 보이므로 셰이더를 고치면 `node tools/deadzone.cjs`를 돌린다.
- 보석은 스스로 빛나지 않는다(현실). 쇠붙이는 비칠 것이 어두우면 새까맣게 나오니 `metalness`를 낮추고 바탕빛을 준다.
- 세로 화면 위쪽은 짐 → 나침반 → 할 일이 저마다 한 줄씩이다(겹침 지적). 새 표시를 넣으면 `getBoundingClientRect`로 겹침을 잰다.
- 규칙은 `.mjs`(sim·world·npc·story·house·forest·frag)에만 두고 테스트를 붙인다. `scene.js`·`app.js`는 상태를 읽고 sim 함수만 부른다.
- 테스트 `node --test`. 실행 `python3 -m http.server`. 문법은 `node --input-type=module --check < 파일.js`로 본다(`node --check`는 모듈의 문법 오류를 놓친다). 한 줄로 이어 쓴 함수 가운데에 `//` 설명을 넣지 않는다.
- 작업은 사용자가 요청할 때마다 한다(별도 진행 문서 없음).
- 커밋 전 `node tools/stamp.mjs`: `index.html`의 importmap·스크립트·CSS에 `?v=날짜` 버전을 붙여 휴대폰 옛 캐시를 막는다(새 .js/.mjs 모듈도 자동 등록).
- 배포: `main`에 푸시하면 GitHub Pages(https://smoothsea45.github.io/game3/)에 자동 반영.
- 답변은 결론 먼저, 짧게, 한국어.
