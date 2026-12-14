# 의식주

판타지 마을 의·식·주 가게 경영 실시간 3D 웹게임. 빌드 없는 정적 웹 + Three.js(`vendor/three.module.js`, r160).

## 코드 지도
- `sim.mjs` 순수 규칙: 건물·손님·재료·평판·목표·저장 (`createState`, `tick`, `place`, `upgrade`, `demolish`)
- `scene.js` 3D 장면(그리기만): 건물·손님 모델, 낮밤, 카메라, 칸 고르기(`pick`)
- `app.js` UI 진입점: 입력, 상단바·건설 메뉴·정보 패널·소식, 자동 저장
- `tests/*.test.mjs` 규칙 테스트

## 규칙
- 규칙은 `sim.mjs`에만 두고 테스트를 붙인다. `scene.js`·`app.js`는 상태를 읽기만 한다.
- 테스트 `node --test`. 실행 `python3 -m http.server`.
- 작업은 사용자가 요청할 때마다 한다(별도 진행 문서 없음).
- 답변은 결론 먼저, 짧게, 한국어.
