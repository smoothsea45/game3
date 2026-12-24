// credits.js — 맺음말 두루마리 (글만). 재료마다 만든 곳과 쓰는 조건을 밝힌다
const S = (h, ...L) => `<section><h2>${h}</h2>${L.map((x) => `<p>${x}</p>`).join('')}</section>`;
export const CREDITS = `<h1>의식주</h1><p class="lead">구름골 이야기</p>
${S('구름골 사람들', '마로 · 범 · 누리 · 도담', '해미 · 한솔 · 돌미 · 보리 · 가람', '동문과 남문을 지키는 두 사람', '빨래터와 밭의 두 사람')}
${S('사람의 몸과 움직임', 'MakeHuman 인체 자료 <small>CC0</small>', 'Universal Animation Library 1 · 2 — Quaternius <small>CC0</small>')}
${S('땅과 돌과 하늘', 'Poly Haven 질감 · 모형 · 하늘 <small>CC0</small>')}
${S('소리', 'Impact Sounds — Kenney <small>CC0</small>')}
${S('글자', '송명 — 손글씨가 아닌 새김글 <small>SIL OFL 1.1</small>', '고운바탕 <small>SIL OFL 1.1</small>', 'Pretendard <small>SIL OFL 1.1</small>')}
${S('엔진', 'three.js <small>MIT</small>')}
<p class="end">다 나올 때까지 끄지 않는 등</p>`;
