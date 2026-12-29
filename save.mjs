// save.mjs — 회차 저장 (순수): 두 자리(a·b)에 번갈아 적고, 그날 첫 기록(dawn)을 따로 둔다. 저장소는 밖에서 받는다(store = localStorage 꼴)
// 봉투 = { f 꼴, run 회차, n 차례, day 날, sum 검사값, data 상태 글 }. 검사값이 안 맞거나 상태를 못 읽으면 망가진 것으로 보고 앞선 기록을 쓴다
export const FORMAT = 1;
export const KEYS = { a: 'uisikju-run-a', b: 'uisikju-run-b', dawn: 'uisikju-run-dawn', broken: 'uisikju-run-broken' };
export const OLD_KEY = 'uisikju-mine-v1';      // 새 이야기로 옮기지 않기로 한 옛 저장 (GDD 결정 기록)
const SLOTS = ['a', 'b', 'dawn'];

/** 회차 이름표: 겹치지 않게 때와 우연을 섞는다 */
export const newRun = (now = Date.now(), r = Math.random()) => `r${now.toString(36)}-${Math.floor(r * 36 ** 5).toString(36).padStart(5, '0')}`;

function sumOf(text) { let h = 2166136261, g = 5381; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h = Math.imul(h ^ c, 16777619); g = Math.imul(g, 33) ^ c; } return `${(h >>> 0).toString(36)}.${(g >>> 0).toString(36)}.${text.length}`; }
const signed = (e) => sumOf([e.f, e.run, e.n, e.day, e.data].join('\n'));

export function seal(run, n, day, data) { const e = { f: FORMAT, run, n, day, data }; return JSON.stringify({ ...e, sum: signed(e) }); }
/** 봉투를 연다 → { e } | { bad: 'broken' | 'newer' } */
export function unseal(text) {
  let e; try { e = JSON.parse(text); } catch { return { bad: 'broken' }; }
  if (!e || typeof e !== 'object') return { bad: 'broken' };
  if (Number.isInteger(e.f) && e.f > FORMAT) return { bad: 'newer' };
  if (typeof e.data !== 'string' || typeof e.run !== 'string' || !Number.isInteger(e.n) || e.sum !== signed(e)) return { bad: 'broken' };
  return { e };
}

/** 저장고. read = 상태 글 → 상태(못 읽으면 던진다), write = 상태 → 글, top = 읽을 수 있는 가장 새 저장 판 */
export function createVault(store, { read, write, top = Infinity }) {
  let n = 0, last = null, dawn = null;      // last = 마지막으로 온전한 자리, dawn = 그날 첫 기록이 적힌 '회차:날'
  const get = (k) => store.getItem(KEYS[k]);
  const put = (k, text) => { store.setItem(KEYS[k], text); if (get(k) !== text) throw new Error('덜 적힌 저장'); };

  return {
    /** → { status: 'none' 없음 | 'ok' | 'recovered' 앞선 기록으로 되돌림 | 'broken' 하나도 못 읽음 | 'newer' 더 새 판에서 적음, state?, day? } */
    load() {
      let raw; try { raw = SLOTS.map((k) => [k, get(k)]).filter((x) => x[1] != null); } catch { return { status: 'none' }; }
      if (!raw.length) return { status: 'none' };
      const good = [], bad = []; let newer = false;
      for (const [k, text] of raw) {
        const { e, bad: why } = unseal(text); if (!e) { if (why === 'newer') newer = true; else bad.push(k); continue; }
        try { if (JSON.parse(e.data).v > top) { newer = true; continue; } good.push({ k, e, state: read(e.data) }); } catch { bad.push(k); }
      }
      n = Math.max(0, ...good.map((g) => g.e.n));
      // 망가졌거나 못 읽은 것은 덮이기 전에 따로 남긴다
      if (bad.length || newer) try { store.setItem(KEYS.broken, JSON.stringify(Object.fromEntries(raw))); } catch { /* 자리가 없으면 그냥 둔다 */ }
      if (newer) return { status: 'newer' };
      if (!good.length) return { status: 'broken' };
      good.sort((p, q) => q.e.n - p.e.n || (p.k === 'dawn') - (q.k === 'dawn')); const g = good[0]; last = g.k === 'dawn' ? null : g.k;
      const d = good.find((x) => x.k === 'dawn'); dawn = d ? `${d.e.run}:${d.e.day}` : null;
      return { status: bad.length ? 'recovered' : 'ok', state: g.state, day: g.e.day };
    },
    /** 적는다. 마지막으로 온전한 자리는 건드리지 않는다 → 됐나 */
    save(s) {
      try {
        const text = seal(s.run, n + 1, s.day, write(s)), k = last === 'a' ? 'b' : 'a'; put(k, text); n += 1; last = k;
        const id = `${s.run}:${s.day}`; if (id !== dawn) { put('dawn', text); dawn = id; }
        return true;
      } catch { return false; }
    },
    /** 새 회차: 앞 회차의 기록을 치운다(망가진 것을 남겨 둔 자리는 그대로) */
    clear() { for (const k of SLOTS) try { store.removeItem(KEYS[k]); } catch { /* 무시 */ } last = null; dawn = null; },
    dropOld() { try { store.removeItem(OLD_KEY); } catch { /* 무시 */ } },
  };
}
