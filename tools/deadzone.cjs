// 까만 화면(깨진 화소) 찾기: python3 -m http.server 8123 을 켜 두고  node tools/deadzone.cjs [구역 …]
//   구역 = 이름:x0,x1,z0,z1,간격:시각[:층]   없으면 마을·숲·채석장(낮·밤)과 갱 네 곳을 훑는다. URL0 = 다른 주소
// 휴대폰 그래픽 칩은 음수의 거듭제곱·0벡터 normalize 같은 '정해지지 않은' 셈을 NaN으로 내지만 이 컴퓨터의 소프트웨어 그리기는 그럴듯한 값을 낸다.
// 그래서 셰이더에 그런 셈을 NaN으로 내는 함수를 끼우고(STRICT) 안전장치(scene.js의 SOUND·opaque_fragment)를 뗀 채, 빛 화소에 NaN·Inf가 있는지 센다.
const { chromium } = require('playwright');
const URL0 = process.env.URL0 || 'http://localhost:8123/';
const ZONES = process.argv.slice(2).length ? process.argv.slice(2) : ['마을:2,31,2,18,2.5:9', '마을밤:2,31,2,18,3:20.5', '숲:2,21,20,34,2.5:9.5', '숲밤:2,21,20,34,4:21', '채석장:32,42,4,18,2.5:13', '갱1:1,40,1,40,2:9:1', '갱5:1,40,1,40,2:9:5', '갱9:1,40,1,40,2:9:9', '갱14:1,40,1,40,2:9:14'];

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

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  for (const z of ZONES) {
    const [name, box, hour, floor = ''] = z.split(':'), ctx = await b.newContext({ viewport: { width: 240, height: 520 }, hasTouch: true, isMobile: true }), p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.addInitScript(STRICT);
    await p.goto(URL0 + 'shop/'); await p.evaluate(async ([hour, floor]) => { const S = await import('/sim.mjs'), s = S.createState(7); Object.assign(s, { clock: hour, day: 3, level: 6, deepest: 20 }); if (floor) { S.enterMine(s, floor < 5 ? 1 : 5 * Math.floor(floor / 5)); for (let k = 0; k < 9 && s.floor < floor; k++) S.descend(s); } localStorage.setItem('uisikju-mine-v1', S.serialize(s)); }, [+hour, +floor]);
    await p.goto(URL0 + '?play&hold'); await p.waitForFunction(() => window.__game && window.__game.phase === 'play' && window.__game.scene.settled, null, { timeout: 240000 }); await p.waitForTimeout(4000);
    const r = await p.evaluate(async (B) => {
      const T3 = await import('three'), g = window.__game, { scene, camera, renderer } = g.scene._d, w = 240, h = 520, rt = new T3.WebGLRenderTarget(w, h, { type: T3.HalfFloatType, samples: 2 }), buf = new Uint16Array(w * h * 4), out = [], [x0, x1, z0, z1, st] = B, T = performance.now(); renderer.shadowMap.autoUpdate = false; let n = 0;
      const shot = () => { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf); let c = 0; for (let i = 0; i < buf.length; i++) if (i % 4 < 3 && (buf[i] & 0x7c00) === 0x7c00) c++; return c; };
      for (let x = x0; x <= x1; x += st) for (let z = z0; z <= z1; z += st) { if (g.S.blocked(g.state, x, z)) continue; for (let a = 0; a < 8; a++) for (const pt of [0.05, 0.5]) {
        const ya = a / 8 * Math.PI * 2; camera.position.set(x, 1.05 + pt * 1.4, z); camera.lookAt(x - Math.sin(ya) * Math.cos(pt), camera.position.y - Math.sin(pt), z - Math.cos(ya) * Math.cos(pt)); camera.updateMatrixWorld(); const c = shot(); n++; if (!c) continue;
        const vis = [], who = []; scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isSprite) && o.material) vis.push(o); }); const lay = vis.map((o) => o.layers.mask); vis.forEach((o) => { o.layers.mask = 0; });      // 어느 물건인가: 하나씩 그려 본다
        vis.forEach((o, i) => { o.layers.mask = lay[i]; if (shot()) who.push([].concat(o.material).map((m) => `${m.type} ${m.customProgramCacheKey ? String(m.customProgramCacheKey()).slice(0, 30) : ''}`).join(',')); o.layers.mask = 0; }); vis.forEach((o, i) => { o.layers.mask = lay[i]; }); out.push({ x, z, yaw: +ya.toFixed(2), pitch: pt, pixels: c, who }); if (out.length > 9) return { n, out };
      } if (performance.now() - T > 480000) return { n, out, cut: [x, z] }; }
      return { n, out };
    }, box.split(',').map(Number)); await ctx.close(); bad += r.out.length; console.log(`${r.out.length ? '✗' : '✓'} ${name}: ${r.n}개 시점, 깨진 시점 ${r.out.length}${r.cut ? ` (시간이 다 되어 ${r.cut}까지)` : ''}`); for (const q of r.out) console.log('   ', JSON.stringify(q));
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
