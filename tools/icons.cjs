// 아이템 그림 굽기: node tools/icons.cjs out.png [http://localhost:8000] [icons|icons2]  (저장소 뿌리를 서버로 띄워 두고) → webp로 줄여 assets/ui/items.webp (icons2 → items2.webp)
const { chromium } = require('playwright');
(async () => {
  const [out = 'items.png', base = 'http://localhost:8000', page = 'icons'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log(e.message));
  await p.goto(`${base}/tools/${page}.html`); await p.waitForFunction(() => window.DONE, null, { timeout: 90000 });
  require('fs').writeFileSync(out, Buffer.from((await p.evaluate(() => window.DONE)).split(',')[1], 'base64'));
  console.log(JSON.stringify(await p.evaluate(() => window.NAMES))); await b.close();
})();
