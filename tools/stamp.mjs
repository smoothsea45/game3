// 배포 전 버전 찍기: index.html과 dig.html(채광 시험판)의 모든 내 파일 주소에 ?v=버전을 붙인다.
// 휴대폰 브라우저가 예전 파일을 쥐고 있지 않게 한다. 사용: node tools/stamp.mjs
// 그림·모형·소리(assets/)는 내용표(?h=해시)를 붙인다: 바뀐 파일만 새로 받는다 → files.js(코드가 읽는 표)·style.css·index.html
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date();
const v = now.toISOString().replace(/[-:T]/g, '').slice(0, 12);   // 예: 202612151340

// assets/ 의 내용표
const FILES = {}, walk = (d) => { for (const e of readdirSync(join(root, d), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = `${d}/${e.name}`; if (e.isDirectory()) walk(f); else if (!/\.txt$/.test(f)) FILES[f] = createHash('sha1').update(readFileSync(join(root, f))).digest('hex').slice(0, 8); } };
walk('assets');
writeFileSync(join(root, 'files.js'), `// files.js — tools/stamp.mjs가 적는다 (손대지 않는다): 파일마다 내용표. 바뀐 그림·모형만 새로 받고, 옛것이 새 코드와 섞이지 않는다
export const FILES = {
${Object.entries(FILES).map(([f, h]) => `  '${f}': '${h}',`).join('\n')}
};
/** assets/ 주소에 내용표를 붙인다 */
export const at = (u) => { const s = String(u), i = s.indexOf('assets/'), h = i < 0 || s.includes('?') ? '' : FILES[s.slice(i)]; return h ? s + '?h=' + h : s; };
`);
const mark = (t) => t.replace(/(assets\/[\w./-]+\.(?:woff2|webp|png|jpg))(?:\?h=\w+)?/g, (m, f) => (FILES[f] ? `${f}?h=${FILES[f]}` : m));
{ const p = join(root, 'style.css'), a = readFileSync(p, 'utf8'), b = mark(a); if (a !== b) writeFileSync(p, b); }

// 첫 화면에서 import로 불러오는 내 모듈 (루트의 .js·.mjs)
const PAGES = { 'index.html': 'app.js', 'dig.html': 'lodeplay.js' };      // 화면마다 처음 부르는 모듈
const mods = readdirSync(root).filter((f) => /\.(m?js)$/.test(f) && !Object.values(PAGES).includes(f));
const imports = { three: `./vendor/three.module.js?v=${v}`, 'three/addons/': './vendor/addons/' };
for (const f of mods) imports[`./${f}`] = `./${f}?v=${v}`;

for (const [page, main] of Object.entries(PAGES)) {
  const path = join(root, page);
  let html = readFileSync(path, 'utf8');
  html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">${JSON.stringify({ imports })}</script>`);
  html = html.replace(new RegExp(`<script type="module" src="${main.replace('.', '\\.')}[^"]*"></script>`), `<script type="module" src="${main}?v=${v}"></script>`);
  html = mark(html);
  html = html.replace(/href="style\.css[^"]*"/, `href="style.css?v=${v}"`);
  html = html.replace(/<meta name="version" content="[^"]*">/, `<meta name="version" content="${v}">`);
  writeFileSync(path, html);
}
console.log('version', v);
