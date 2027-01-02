// credits.js — 맺음말 두루마리 (글만). 재료마다 만든 곳과 쓰는 조건을 밝힌다
const S = (h, ...L) => `<section><h2>${h}</h2>${L.map((x) => `<p>${x}</p>`).join('')}</section>`;
/** name = 이야기의 이름, old = 옛 이야기(그 마을 사람들의 이름과 맺음말을 같이 적는다) */
export const credits = (name, old) => `<h1>의식주</h1><p class="lead">${name}</p>
${old ? S('루멘데일 사람들', '오스윈 · 브람 · 핀 · 브리타', '헤이젤 · 비요른 · 돌프 · 피프 · 세리안', '아이다 · 네리아 · 테오 · 콘라드') : ''}
${S('사람의 몸과 움직임', 'VRoid Studio 견본 얼굴 — pixiv <small>CC0</small>', 'MakeHuman 인체 자료 <small>CC0</small>', '가족 네 사람은 이 놀이를 위해 빚었다 <small>CC0</small>', 'Universal Animation Library 1 · 2 — Quaternius <small>CC0</small>')}
${S('땅과 돌과 하늘', '땅 · 돌 · 나무 · 구름 그림은 이 놀이를 위해 그렸다', 'Poly Haven 질감 · 하늘 <small>CC0</small>')}
${S('음악', '첫 화면 The Bard’s Tale', '마을 The Old Tower Inn · Harvest Season · Exploration', '밤 Lament for a Warrior’s Soul', '잔치 Minstrel Dance · Rejoicing', 'RandomMind <small>CC0</small>', '짧은 곡은 이 놀이를 위해 썼다 <small>MuseScore_General 음색 MIT</small>')}
${S('소리', 'rubberduck · qubodup · bart · StarNinjas · TinyWorlds', 'themightyglider · yorgen · Thimras · AntumDeluge · PagDev', 'kheetor · VishwaJai · Kresiek The Furry · Luke.RUSTLTD · Aj_', 'bretbernhoft · PWL', '<small>OpenGameArt.org, 모두 CC0</small>', 'spookymodem · MiraclesHappen · thefilmbakery', 'brittmosel · BMacZero · draftcraft', '<small>Freesound.org, 모두 CC0</small>', 'Impact Sounds — Kenney <small>CC0</small>')}
${S('글자', '송명 — 손글씨가 아닌 새김글 <small>SIL OFL 1.1</small>', '고운바탕 <small>SIL OFL 1.1</small>', 'Pretendard <small>SIL OFL 1.1</small>')}
${S('엔진', 'three.js <small>MIT</small>', 'fflate <small>MIT</small>')}${old ? '\n<p class="end">다 돌아올 때까지 끄지 않는 등</p>' : ''}`;
