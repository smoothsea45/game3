// pad.js — 게임패드 읽기 (표준 배치). 왼쪽 막대 = 걷기, 오른쪽 막대 = 둘러보기, A = 하기·말 걸기(E), X·RT = 일(Space), B = 닫기, Y = 내 정보, LB = 주먹밥, RB = 썰매, L3·LT = 달리기, 시작 = 메뉴
const dead = (x, y) => { const l = Math.hypot(x, y); if (l < 0.16) return [0, 0]; const k = Math.min(1, (l - 0.16) / 0.8) / l; return [x * k, y * k]; };
const MAP = { use: [0], back: [1], act: [2, 7], menu: [3], rice: [4], sled: [5], view: [8], pause: [9], run: [10, 6], up: [12], down: [13], left: [14], right: [15] };
export function createPad() {
  const st = { on: false, mx: 0, my: 0, lx: 0, ly: 0, now: {}, was: {} };
  st.down = (k) => !!st.now[k] && !st.was[k]; st.up = (k) => !st.now[k] && !!st.was[k]; st.held = (k) => !!st.now[k];
  st.read = () => {
    st.was = st.now; st.now = {}; const g = navigator.getGamepads && [...navigator.getGamepads()].find((p) => p && p.connected && p.axes.length >= 2);
    if (!g) { st.on = false; st.mx = st.my = st.lx = st.ly = 0; return st; }
    [st.mx, st.my] = dead(g.axes[0], g.axes[1]); [st.lx, st.ly] = dead(g.axes[2] || 0, g.axes[3] || 0);
    for (const [k, ids] of Object.entries(MAP)) st.now[k] = ids.some((i) => g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.4));
    if (st.mx || st.my || st.lx || st.ly || Object.values(st.now).some(Boolean)) st.on = true; return st;
  };
  st.buzz = (ms = 60, k = 0.5) => { try { const g = [...navigator.getGamepads()].find((p) => p && p.vibrationActuator); g && g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.6 }); } catch { /* 없으면 넘어간다 */ } };
  return st;
}
