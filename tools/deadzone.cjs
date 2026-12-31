// 까만 화면(깨진 화소) 찾기: python3 -m http.server 8123 을 켜 두고  node tools/deadzone.cjs [구역 …]
//   구역 = 이름:x0,x1,z0,z1,간격:시각[:층]   또는 @길쌈·@요리·@채집·@채굴·@대장·@나무[:시각] (그 일을 하는 화면을 차례로)·@시험판 (채광 시험판 dig.html. :copper·:quartz로 하나만)   없으면 전부 훑는다. URL0 = 다른 주소
// 휴대폰 그래픽 칩은 음수의 거듭제곱·0벡터 normalize 같은 '정해지지 않은' 셈을 NaN으로 내지만 이 컴퓨터의 소프트웨어 그리기는 그럴듯한 값을 낸다.
// 그래서 셰이더에 그런 셈을 NaN으로 내는 함수를 끼우고(STRICT) 안전장치(scene.js의 SOUND·opaque_fragment)를 뗀 채, 빛 화소에 NaN·Inf가 있는지 센다.
const { chromium } = require('playwright');
const URL0 = process.env.URL0 || 'http://localhost:8123/';
const ZONES = process.argv.slice(2).length ? process.argv.slice(2) : ['마을:2,31,2,18,2.5:9', '마을밤:2,31,2,18,3:20.5', '숲:2,21,20,34,2.5:9.5', '숲밤:2,21,20,34,4:21', '채석장:32,42,4,18,2.5:13', '갱1:1,40,1,40,2:9:1', '갱5:1,40,1,40,2:9:5', '갱12:1,40,1,40,2:9:12', '갱17:1,40,1,40,2:9:17', '갱20:1,40,1,40,2:9:20', '@길쌈:10', '@요리:10', '@채집:10', '@채굴:10', '@대장:10', '@나무:10', '@시험판'];
const WORKS = { 길쌈: ['reap', 'strip', 'split', 'weave', 'sew', 'dye', 'wear'], 요리: ['season', 'guk', 'toen', 'bap', 'gui', 'dora', 'gosa'], 채집: ['gosari', 'chwi', 'pyogo', 'deodeok', 'doraji'] };

const STRICT = () => {
  const T = ['float', 'vec2', 'vec3', 'vec4'], C = { float: [''], vec2: ['.x', '.y'], vec3: ['.x', '.y', '.z'], vec4: ['.x', '.y', '.z', '.w'] }, D = ['float sN_() { return uintBitsToFloat(0x7fc00000u); }'];
  D.push('float sP(float x, float y) { return (x < 0.0 || (x == 0.0 && y <= 0.0)) ? sN_() : pow(x, y); }', 'float sS(float x) { return x < 0.0 ? sN_() : sqrt(x); }', 'float sI(float x) { return x <= 0.0 ? sN_() : inversesqrt(x); }', 'float sA(float x) { return abs(x) > 1.0 ? sN_() : acos(x); }', 'float sB(float x) { return abs(x) > 1.0 ? sN_() : asin(x); }', 'float sL(float x) { return x <= 0.0 ? sN_() : log2(x); }', 'float sG(float x) { return x <= 0.0 ? sN_() : log(x); }');
  for (const t of T) { if (t !== 'float') for (const [f, two] of [['sP', 1], ['sS', 0], ['sI', 0], ['sA', 0], ['sB', 0], ['sL', 0], ['sG', 0]]) D.push(`${t} ${f}(${t} x${two ? `, ${t} y` : ''}) { return ${t}(${C[t].map((c) => `${f}(x${c}${two ? `, y${c}` : ''})`).join(', ')}); }`); D.push(`${t} sV(${t} x) { return dot(x, x) < 1.2e-38 ? ${t}(sN_()) : normalize(x); }`); }
  D.push('#define pow sP', '#define sqrt sS', '#define inversesqrt sI', '#define acos sA', '#define asin sB', '#define log2 sL', '#define log sG', '#define normalize sV'); const pre = D.join('\n') + '\n', f = WebGL2RenderingContext.prototype.shaderSource; window.__strict = 0;
  WebGL2RenderingContext.prototype.shaderSource = function (sh, src) {
    if (src.includes('precision highp int;')) { window.__strict++; src = src.replace(/bool okv\(vec3 c\) \{[^\n]*?1e9; \}/, 'bool okv(vec3 c) { return true; }').replace(/\{ uvec3 nb = floatBitsToUint\(outgoingLight\)[^\n]*\n/, '').replace('outgoingLight = min(vec3(5.0), max(vec3(0.0), outgoingLight));', '').replace('precision highp int;', 'precision highp int;\n' + pre); }
    return f.call(this, sh, src);
  };
};

// 한 화면을 그려 깨진 화소를 세고(shot), 어느 물건인지 하나씩 그려 찾는다(blame)
const TOOLS = async () => {
  const T3 = await import('three'), { scene, camera, renderer } = window.__lode ? window.__lode.face._d : window.__game.scene._d, w = 240, h = 520, rt = new T3.WebGLRenderTarget(w, h, { type: T3.HalfFloatType, samples: 2 }), buf = new Uint16Array(w * h * 4);
  const shot = (sc = scene, cam = camera) => { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf); renderer.setRenderTarget(null); let c = 0; for (let i = 0; i < buf.length; i++) if (i % 4 < 3 && (buf[i] & 0x7c00) === 0x7c00) c++; return c; };
  const blame = (sc = scene, cam = camera) => {
    const vis = [], who = []; sc.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isSprite) && o.material) vis.push(o); }); const lay = vis.map((o) => o.layers.mask); vis.forEach((o) => { o.layers.mask = 0; });
    vis.forEach((o, i) => { o.layers.mask = lay[i]; if (shot(sc, cam)) who.push([].concat(o.material).map((m) => `${m.type} ${m.customProgramCacheKey ? String(m.customProgramCacheKey()).slice(0, 30) : ''}`).join(',')); o.layers.mask = 0; }); vis.forEach((o, i) => { o.layers.mask = lay[i]; }); return who;
  };
  window.__dz = { shot, blame };
};
// 일하는 화면: 시작해서 누르고 놓기를 되풀이하며 본다
const WORK = async ([kind, list]) => {
  const g = window.__game, s = g.state, { shot, blame } = window.__dz, W = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], K = await import('/cook.mjs'), G = await import('/gather.mjs'), D = await import('/data.mjs'); let n = 0; Object.assign(s.tools, { hoe: 2, sickle: 2 }); s.skills.weave.lv = 3;
  const c = s.cloth; Object.assign(c, { have: 1, vat: 1, sew: 1, wear: [{ id: 901, k: 'jeoksam', sae: 1, q: 2, v: 0.8, w: 0.8, c: 0.5, u: 0.2 }] });
  for (const k of list) {
    s.stamina = 900; g.panels.close(); let up = () => {}, down = () => {}, end = () => {};
    if (kind === '길쌈') {
      if (k === 'wear') { s.player.x = 6.5; s.player.z = 13.5; c.worn = 901; g.cloth.dressUp(); } else {
        if (k === 'reap') { c.stand.forEach((p) => { p.n = 7; p.age = 9; }); Object.assign(s.player, { x: 2.3, z: 8 }); } else { const q = g.CL.seatOf(k, {}); Object.assign(s.player, { x: q.x, z: q.z - 0.3 }); }
        Object.assign(c, { cut: { n: 60, q: 0.95, d: s.day }, tae: [{ q: 0.9, w: 0.8, hang: 0, wet: 0 }, { q: 0.9, w: 0.6, hang: 1, wet: 1 }], yarn: [{ sae: 1, q: 0.9, w: 0.8 }, { sae: 1, q: 0.9, w: 0.8 }], bolt: [{ id: 1, sae: 1, q: 2, v: 0.8, w: 0.85, c: 0, u: 0 }], loom: { sae: 1, q: 0.9, w: 0.8, N: 34, rows: Array.from({ length: 8 }, () => 0.95), ready: 0, weft: null } }); g.cloth.start(k, 0);
      } down = g.cloth.down; up = g.cloth.up; end = () => { if (g.CL.working(s)) { g.CL.dropCloth(s); s.cloth.on = null; } };
    } else if (kind === '요리') {
      const E = D.DISHES[k]; s.basket = []; s.kitchen.pot = E.tame ? 0 : 1; for (const [h, w] of Object.entries(E.herb || {})) G.addHerb(s, h, w + 20, 0.9); for (const [u, m] of Object.entries(E.use || {})) s.kitchen.hold[u] = m + 2; Object.assign(s.player, { x: 2.1, z: 8.85 }); g.cook.start(k); down = g.cook.down; up = g.cook.up; end = () => { if (s.kitchen.on) K.dropCook(s); };
    } else { const h = s.herbs.find((q) => q.k === k && !q.wait); if (!h) continue; Object.assign(s.player, { x: h.x + 0.35, z: h.z + 0.85 }); g.gather.start(h.id); down = g.gather.down; up = g.gather.up; end = () => g.gather.stop(); }
    await W(2600); for (let i = 0; i < 8; i++) { (i % 2 ? up : down)(); await W(420); n++; const px = shot(); if (px) { out.push({ k, i, pixels: px, who: blame() }); break; } if (kind === '요리' && i % 3 === 2 && s.kitchen.on && !s.kitchen.on.res) { const C = s.kitchen.on, st = D.DISHES[k].steps; if (C.i + 1 < st.length) { C.sc.push({ k: C.st.k, v: 0.9, t: [] }); C.i++; C.st = K.STEP[st[C.i]].make(C, Math.random); C.wait = 0.2; } } } end(); await W(300);
  }
  return { n, out };
};

// 채굴·대장·나무 일: 근접 화면(막장·벼리기)은 제 장면과 카메라가 따로 있다
const JOBS = async (kind) => {
  const g = window.__game, s = g.state, S = g.S, D = await import('/data.mjs'), M = await import('/world.mjs'), d = g.scene._d, { shot, blame } = window.__dz, W = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; let n = 0;
  const see = (k, i, q = d) => { n++; const px = shot(q.scene, q.camera); if (px) out.push({ k, i, pixels: px, who: blame(q.scene, q.camera) }); return px; }, tap = async (a, b) => { g.actionDown(); await W(a); g.actionUp(); await W(b); };
  Object.assign(s, { stamina: 1000, full: 100, level: 8, pick: 4, bag: 4, charcoal: 90, money: 5000 }); s.metal.iron = 9; g.panels.close();
  if (kind === '채굴') for (const [type, f] of [['copper', 1], ['iron', 3], ['garnet', 5], ['crystal', 6], ['silver', 7], ['tin', 10], ['gold', 12], ['emerald', 13], ['sapphire', 15], ['ruby', 17], ['diamond', 20]]) {
    let F = null; for (let q = 0; q < 60 && !(F && F.nodes.some((k) => k.type === type)); q++) F = M.genFloor(50 + q, f); if (s.where === 'mine') S.goVillage(s); await W(300); S.enterMine(s, 1); F.nodes.forEach((q, i) => { q.id = 1000 + i; }); Object.assign(s, { floor: f, map: F.map, nodes: F.nodes, ores: [] });
    const v = s.nodes.find((q) => q.type === type), e = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([a, c]) => !M.isWall(s.map, Math.floor(v.x) + a, Math.floor(v.z) + c)) || [0, 1]; s.player.x = v.x + e[0] * 0.95; s.player.z = v.z + e[1] * 0.95; await W(1600); see(type + ' 벽', 0); g.dig.start(v.id); await W(900); if (see(type, 0, d.dig())) continue;
    for (let i = 1; i < 7 && s.dig; i++) { s.stamina = 1000; const L = v.face.lumps.filter((l) => !l.t).sort((a, c) => a.z - c.z)[0]; if (L) g.dig.setAim(L.x, L.y); g.press(); await W(780); g.release(); await W(260); if (see(type, i, d.dig())) break; } g.dig.stop(); await W(200);
  } else if (kind === '대장') {
    const F = D.SMITHY.lightAt, H = D.SMITHY.hearthAt || D.SMITHY.hearth; s.ores = [{ id: 1, item: 'iron', w: 8, p: 0.7 }]; Object.assign(s.player, { x: F.x, z: F.z, face: Math.PI }); S.startSmelt(s, 'iron'); await W(700); see('불 지피기', 0); await tap(60, 500); see('불 지피기', 1); await W(1300);
    // 풀무질 → 숯 넣기 → 쇠똥 빼기 → 꺼내기: 단계마다 연장을 쥐고 기다리는 때, 일하는 때, 끝난 때를 본다
    for (const [k, at] of [['풀무질', 0], ['숯 넣기', D.SMELT.charge], ['쇠똥 빼기', D.SMELT.slag], ['꺼내기', 1]]) { const w = s.work; if (!w) break; w.T = 0.85; w.prog = Math.max(w.prog, w.need * at - 0.02); await tap(420, 420); see(k, 0); await tap(60, 480); see(k, 1); await W(420); see(k, 2); await W(900); } await W(300); see('쇳덩이', 0); s.work = null; await W(300);
    Object.assign(s.player, { x: H.x, z: H.z + (D.SMITHY.hearthAt ? 0 : 0.6), face: Math.PI }); S.startForge(s, 'sickle'); await W(500); await tap(60, 700); for (let i = 0; i < 9 && s.work; i++) { await tap(120, 640); if (see('화덕', i, d.smith())) break; } g.forge.carry(); await W(500); for (let i = 0; i < 7 && s.work; i++) { S.workAimAt(s, 0.2 + i * 0.1); await tap(80, 330); if (see('모루', i, d.smith())) break; } s.work = null; await W(600);
    // 붓기와 보석 갈기: 단계마다 일하는 때와 끝난 때, 다 만든 것을 들여다보는 때
    Object.assign(s.metal, { copper: 5, tin: 5, silver: 1, gold: 1 }); s.skills.smith.lv = 6; Object.assign(s.goods, { sring: 2, gring: 4 }); for (const m of ['crystal', 'garnet', 'emerald', 'sapphire', 'ruby', 'diamond']) s.ores.push({ id: 9000 + s.ores.length, item: m, w: 1, p: 1 });
    for (const key of ['plate', 'bell', 'rstone', 'pane', 'rgarnet', 'remerald', 'rsapphire', 'rruby', 'rdiamond']) {
      const A = D.RECIPES[key].how === 'grind' ? D.SMITHY.lapAt : H, seen = {}; Object.assign(s, { stamina: 1000, charcoal: 90, money: 5000 }); Object.assign(s.player, { x: A.x, z: A.z + (A === H ? 0.6 : 0), face: Math.PI }); const r = S.startForge(s, key); if (!r.ok) { out.push({ k: key, i: 0, pixels: -1, who: [JSON.stringify(r)] }); continue; } await W(500);
      for (let i = 0, t0 = performance.now(); i < 90 && s.work && performance.now() - t0 < 60000; i++) { const st = s.work.stage; if (st === 'pour') { g.actionDown(); await W(700); if (!seen[st] && see(key + ' ' + st, 0, d.smith())) break; await W(2600); g.actionUp(); } else await tap(420, 340); if (!s.work) break; if (st === 'melt') s.work.T = Math.max(s.work.T, D.RECIPES[key].melt[0] + 0.04); seen[st] = (seen[st] || 0) + 1; if (seen[st] < 3 && see(key + ' ' + st, seen[st], d.smith())) break; }
      await W(500); see(key + ' 다 됨', 0, d.smith()); s.work = null; await W(1900); }
  } else {
    const T = s.trees.find((q) => q.st === 'up' && q.sp === 'pine') || s.trees[0], down = () => { s.player.x = 14; s.player.z = 19; }, go = (q) => Object.assign(s.player, { x: q.x, z: q.z, face: q.face }), work = async (k, m) => { for (let i = 0; i < m; i++) { await tap(180, 520); if (see(k, i)) break; } g.labor.cancel(); down(); await W(200); };
    s.tools.saw = Math.max(1, s.tools.saw || 0); s.axe = Math.max(1, s.axe || 0); go({ x: T.x - 0.75, z: T.z + 0.1, face: 1.57 }); await W(900); await work('도끼질', 8);
    Object.assign(T, { st: 'down', dir: 0.61, clean: true, notch: 1, cuts: [0.045, 0.089, 0.045, 0, 0, 0, 0.1, 0.19, 0.1, 0, 0, 0], next: 0, prog: 0, limb: 2 }); go(S.limbStance(s, T)); await W(900); await work('가지치기', 5); T.limb = 6; go(S.sawStance(s, T)); await W(700); await work('톱질', 6);
    const yard = (o) => { s.wood = Object.assign({ logs: [], cut: null, bolts: [], on: null, fire: { pine: 160, oak: 60 } }, o); }; yard({ logs: [{ id: 901, sp: 'pine', len: 2.4, dia: 0.29, kg: 130, split: false }] }); go({ x: 6.05, z: 24.2, face: Math.PI }); await W(700); await work('켜기', 6);
    yard({ bolts: [0, 1, 2].map((i) => ({ id: 950 + i, sp: 'pine', dia: 0.27, kg: 24, knot: false })) }); go({ x: 7.42, z: 24.7, face: Math.PI }); await W(700); await work('쪼개기', 8); yard({}); s.kiln = null; go({ x: 7.2, z: 22.9, face: 0 }); await W(700); await work('쌓기', 5);
  }
  return { n, out };
};

// 채광 시험판: 겉 → 겨눌 때·때리는 때·떨어진 뒤 → (석영) 트인 틈과 정 → 발밑. 시간은 손으로 넘겨 그리는 만큼만 걸린다
const LODE = async (kinds) => {
  const g = window.__lode, R = g.R, { shot, blame } = window.__dz, out = []; let n = 0; g.face._d.composer.render = () => {}; window.requestAnimationFrame = () => 0;
  const go = (ms) => { for (let i = 0; i < ms / 1000 * 60; i++) { g.step(1 / 60); g.face.render(1 / 60, { aim: { ...g.aim(), pan: false }, tool: g.S.tool, down: g.S.down }); } }, see = (k, i) => { n++; const px = shot(); if (px) out.push({ k, i, pixels: px, who: blame() }); return px; };
  for (const kind of kinds) {
    g.show(kind); go(400); see(kind + ' 겉', 0); const V = R.veinOf(g.L), at = (i) => (kind === 'quartz' ? [V.cleft.x + Math.cos(i * 2.4) * Math.min(0.14, i * 0.014), V.cleft.y + Math.sin(i * 2.4) * Math.min(0.07, i * 0.007)] : [0.25 + (i * 0.37) % 1.9, 0.5 + (i * 0.23) % 0.5]);
    const gem = () => g.L.crystals.find((q) => q.st === 0 && R.seenCrystal(g.L, q)); for (let i = 0; i < 14 && !(kind === 'quartz' && gem()); i++) { [g.S.x, g.S.y] = at(i); g.press('pick'); go(i % 4 === 3 ? 450 : kind === 'quartz' ? 900 : 1500); if (see(kind + ' 겨눔', i)) break; g.release(); go(260); if (see(kind + ' 타격', i)) break; go(900); if (see(kind + ' 뒤', i)) break; }
    if (kind === 'quartz') { const c = gem(); g.tool('chisel'); for (let i = 0; c && i < 40 && !c.st; i++) { const a = i * 1.9; g.face.tap(c.x + Math.cos(a) * c.r * 1.15, c.y + Math.sin(a) * c.r * 1.15, () => R.tap(g.L, c.x + Math.cos(a) * c.r * 1.15, c.y + Math.sin(a) * c.r * 1.15)); go(170); if (i % 4 === 0 && see('정', i)) break; } go(300); see('정 뒤', 0); g.tool('pick'); const b = gem() || c; for (let i = 0; b && i < 3; i++) { [g.S.x, g.S.y] = [b.x + b.ax * b.len * 0.5, b.y + b.ay * b.len * 0.5]; g.press('pick'); go(1200); g.release(); go(260); if (see('깨뜨리기', i)) break; go(700); } }
    g.look(true); go(1500); see(kind + ' 발밑', 0); g.look(false); go(300);
  }
  return { n, out, kg: Math.round(R.heapOf(g.L).kg), gems: g.L.crystals.map((c) => c.st).join('') };
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  for (const z of ZONES) {
    const work = z[0] === '@', [name, box, hour, floor = ''] = work ? [z.slice(1).split(':')[0], '', z.split(':')[1] || '10'] : z.split(':'), ctx = await b.newContext({ viewport: { width: 240, height: 520 }, hasTouch: true, isMobile: true }), p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.addInitScript(STRICT);
    const lode = name === '시험판'; if (lode) { await p.goto(URL0 + 'dig.html?hold'); await p.waitForFunction(() => window.__lode && window.__lode.ready, null, { timeout: 240000 }); await p.evaluate(TOOLS); } else { await p.goto(URL0 + 'shop/'); await p.evaluate(async ([hour, floor]) => { const S = await import('/sim.mjs'), V = await import('/save.mjs'), ST = await import('/tale.mjs'), s = ST.begin(S.createState(7)); Object.assign(s, { run: V.newRun(), clock: hour, day: 3, level: 6, deepest: 20 }); if (floor) { S.enterMine(s, floor < 5 ? 1 : 5 * Math.floor(floor / 5)); for (let k = 0; k < 9 && s.floor < floor; k++) S.descend(s); } V.createVault(localStorage, { read: (t) => t, write: S.serialize }).save(s); }, [+hour, +floor]);
    await p.goto(URL0 + '?play&hold'); await p.waitForFunction(() => window.__game && window.__game.phase === 'play' && window.__game.scene.settled, null, { timeout: 240000 }); await p.waitForTimeout(4000); await p.evaluate(TOOLS);
      // 적어 둔 저장이 정말 읽혔나: 안 읽히면 갱과 밤을 본다면서 새로 시작한 낮 마을만 돌게 된다
      const at = await p.evaluate(() => { const s = window.__game.state; return { floor: s.where === 'mine' ? s.floor : 0, clock: s.clock }; }); if (at.floor !== +floor || Math.abs(at.clock - hour) > 0.5) { console.log(`✗ ${name}: 저장이 읽히지 않았다 (${JSON.stringify(at)})`); bad++; await ctx.close(); continue; } }
    const r = lode ? await p.evaluate(LODE, z.split(':')[1] ? [z.split(':')[1]] : ['copper', 'quartz']) : work && !WORKS[name] ? await p.evaluate(JOBS, name) : work ? await p.evaluate(WORK, [name, WORKS[name]]) : await p.evaluate(async (B) => {
      const g = window.__game, { camera, renderer } = g.scene._d, { shot, blame } = window.__dz, out = [], [x0, x1, z0, z1, st] = B, T = performance.now(); renderer.shadowMap.autoUpdate = false; let n = 0;
      for (let x = x0; x <= x1; x += st) for (let z = z0; z <= z1; z += st) { if (g.S.blocked(g.state, x, z)) continue; for (let a = 0; a < 8; a++) for (const pt of [0.05, 0.5]) {
        const ya = a / 8 * Math.PI * 2; camera.position.set(x, 1.05 + pt * 1.4, z); camera.lookAt(x - Math.sin(ya) * Math.cos(pt), camera.position.y - Math.sin(pt), z - Math.cos(ya) * Math.cos(pt)); camera.updateMatrixWorld(); const c = shot(); n++; if (!c) continue;
        out.push({ x, z, yaw: +ya.toFixed(2), pitch: pt, pixels: c, who: blame() }); if (out.length > 9) return { n, out };
      } if (performance.now() - T > 480000) return { n, out, cut: [x, z] }; }
      return { n, out };
    }, box.split(',').map(Number)); await ctx.close(); bad += r.out.length; console.log(`${r.out.length ? '✗' : '✓'} ${name}: ${r.n}개 시점, 깨진 시점 ${r.out.length}${r.cut ? ` (시간이 다 되어 ${r.cut}까지)` : ''}${r.kg ? ` (캔 돌 ${r.kg}kg${r.gems ? `, 결정 ${r.gems}: 1 뗌 2 밑동만 남음 3 깨져 다 나옴` : ''})` : ''}`); for (const q of r.out) console.log('   ', JSON.stringify(q));
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
