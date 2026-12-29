# 고유 ID 목록

Claude가 관리한다. ID는 뜻 없는 표식이다. 표시 이름이 바뀌어도 ID는 바꾸지 않고, 지운 ID는 다른 대상에 다시 쓰지 않는다. 물건 이름의 기준은 `data.mjs`이며, 어긋나면 코드가 맞다.

## 인물

새 인물은 모두 새 ID를 받는다. ChatGPT가 제안하면 Claude가 겹치지 않는지 보고 여기에 적는다. 아래 모형 ID는 인물 ID로 쓰지 않는다.

| 인물 ID | 지금 화면의 이름 | 모형 ID | 근거 |
|---|---|---|---|
| `young_brother` | 나 | `kin_young` | `CAST.FAMILY` 개정 1(초안) |
| `sister` | 누나 | `kin_weaver` | 〃 |
| `husband` | 매형 | `kin_carver` | 〃 |
| `husbands_mother` | 사돈어른 | `kin_elder` | 〃. 이름이 올 때까지 쓰는 호칭 |
| `mine_foreman` | 반장(광산) | `beom` | 임시. 원고 없음 |
| `shopkeeper` | 상인(상점) | `nuri` | 임시. 원고 없음 |
| `blacksmith` | 대장장이(대장간) | `dodam` | 임시. 원고 없음 |
| `gatekeeper` | 문지기 | `m2` | 임시. 원고 없음 |
| `farmer` | 농부 | `m1` | 임시. 원고 없음 |
| `woodcutter` | 나무꾼 | `hansol` | 임시. 원고 없음 |
| `village_child` | 아이 | `bori` | 임시. 원고 없음 |
| `old_man` | 노인 | `maro` | 임시. 원고 없음 |

기준은 `npc.mjs`의 `FOLK`다(주인공의 모형만 `heroModel`). 이름과 모형은 그 자리만 고치면 바뀐다. 이미 저장에 적히는 ID라 바꾸지 않는다. 가족의 ID는 원고의 제안을 겹치지 않는지 보고 그대로 썼다. 원고의 대사에서 주인공은 `me`로 적는다.

## 모형

파일은 `assets/people/<모형 ID>.bin`. 모습은 `docs/ANALYSIS.md` 10번 표에 있다.

- 새 이야기의 가족: `kin_young` `kin_weaver` `kin_carver` `kin_elder`. `docs/handoff/S-004.md`에 딸려 온 시안이다. 뼈대와 동작은 옛 모형과 같이 쓰고, 갈아입을 옷과 멀리서 쓰는 간단한 모습은 없다. **만든 사람과 사용 조건이 적혀 있지 않아 확인이 필요하다.**
- 옛 이야기의 주인공: `hero`, 갈아입은 옷 `hero_mosi`
- 마을 사람: `maro` `beom` `nuri` `haemi` `dodam` `hansol` `dolmi` `bori` `garam` `f1` `f2` `m1` `m2`

옛 이야기(`story.mjs`)에서는 이 이름이 인물의 ID이기도 하다. 새 이야기의 인물은 `FOLK`의 `model`에 모형을 따로 적는다. 새 이야기에서 쓰지 않는 모형은 `garam` `f1` `f2` `haemi` `dolmi`다.

## 장소

기준은 `world.mjs`의 `VILLAGE.stations`다. 원고에는 이 ID나 우리말 이름을 쓰면 된다. 표시 이름은 판타지 제거 때 바뀐다.

| ID | 지금 이름 | ID | 지금 이름 |
|---|---|---|---|
| `mine` | 광산 입구 | `kiln` | 숯가마 |
| `home` | 아버지의 옛집 | `buck` · `block` | 톱질대 · 모탕 |
| `shop` | 광물 상점 | `cook` | 마당 솥 |
| `smith` | 대장간 | `loom` | 베틀 |
| `board` | 게시판 | `bench` · `rack` · `vat` | 작업대 · 건조대 · 염색통 |
| `mason` | 석재·목재 마당 | `patch` | 쐐기풀밭 |
| `furnace` · `hearth` · `anvil` | 제련로 · 화덕 · 모루 | `bed` | 채석 면(석회암·화강암·대리석) |
| `lap` | 보석 작업대 | `plot` | 집터 |

`home`은 새 이야기에서 누나의 집이다. 집 안은 장면이 벌어질 때만 들어간다(`room.js`). 원고에서는 `table`(식탁)과 `work`(매형의 작업대) 두 자리를 쓸 수 있다.

## 물건

- **광물** `iron` 철 · `copper` 구리 · `tin` 주석 · `silver` 은 · `gold` 금 · `garnet` 석류석 · `crystal` 수정 · `emerald` 에메랄드 · `sapphire` 사파이어 · `ruby` 루비 · `diamond` 다이아몬드
- **석재** `limestone` 석회암 · `granite` 화강암 · `marble` 대리석
- **나무** `pine` 소나무 · `oak` 참나무
- **채집** `gosari` 야생 아스파라거스 · `chwi` 마늘냉이 · `pyogo` 느타리버섯 · `deodeok` 파스닙 · `doraji` 람피온
- **찬장** `rice` 보리 · `jang` 양젖 치즈 · `salt` 소금 · `oil` 호두기름 · `honey` 꿀
- **음식** `guk` 느타리버섯 수프 · `toen` 허브 치즈 수프 · `bap` 마늘냉이 보리 필라프 · `gui` 꿀 바른 파스닙 구이 · `dora` 람피온 볶음 · `gosa` 아스파라거스 볶음
- **벼린 것** `nails` 못 · `knife` 칼 · `shoe` 편자 · `hoe` 약초괭이 · `sickle` 낫 · `iaxe` 쇠도끼 · `cpick` 벼린 곡괭이 · `ipick` 철 곡괭이 · `gpick` 강철 날 곡괭이
- **붓고 간 것** `bowl` 구리 대접 · `spoon` 은수저 · `plate` 주석 접시 · `bell` 청동 종 · `rstone` 읽기돌 · `pane` 등불 창 · 반지 `sring` `gring` `rgarnet` `remerald` `rsapphire` `rruby` `rdiamond`

### 재고 장부의 ID

장부(`stock.mjs`)에서는 `갈래:이름`으로 적는다. 갈래가 달라 이름이 겹쳐도 섞이지 않는다.

- `ore:` 원석 · `metal:` 금속 · `made:` 벼리고 붓고 간 것 · `herb:` 채집한 것 · `dish:` 음식. 이름은 위 목록과 같다(`ore:copper`, `dish:guk`).
- **먹을 것** `food:barley` 보리 · `food:cheese` 양젖 치즈 · `food:salt` 소금 · `food:oil` 호두기름 · `food:honey` 꿀 · `food:bread` 여행빵
- **땔감** `fuel:pine` 소나무 장작 · `fuel:oak` 참나무 장작 · `fuel:charcoal` 숯
- **천** `cloth:tae` 속껍질 · `cloth:yarn` 실 · `cloth:bolt` 천 · `cloth:wear` 옷
- **깎은 것과 연장** `carve:spoon` 나무 숟가락 · `tool:pick` 낡은 곡괭이

옛 코드의 `rice`는 찬장에서는 보리, 가방에서는 여행빵이다. 장부에서는 `food:barley`와 `food:bread`로 갈라 적는다. 원고에는 장부의 ID를 쓴다.
