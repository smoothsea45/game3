// 배포 전 버전 찍기: index.html의 모든 내 파일 주소에 ?v=버전을 붙인다.
// 휴대폰 브라우저가 예전 파일을 쥐고 있지 않게 한다. 사용: node tools/stamp.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date();
const v = now.toISOString().replace(/[-:T]/g, '').slice(0, 12);   // 예: 202612151340

// 첫 화면에서 import로 불러오는 내 모듈 (루트의 .js·.mjs)
const mods = readdirSync(root).filter((f) => /\.(m?js)$/.test(f) && f !== 'app.js');
const imports = { three: `./vendor/three.module.js?v=${v}`, 'three/addons/': './vendor/addons/' };
for (const f of mods) imports[`./${f}`] = `./${f}?v=${v}`;

const path = join(root, 'index.html');
let html = readFileSync(path, 'utf8');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">${JSON.stringify({ imports })}</script>`);
html = html.replace(/<script type="module" src="app\.js[^"]*"><\/script>/, `<script type="module" src="app.js?v=${v}"></script>`);
html = html.replace(/href="style\.css[^"]*"/, `href="style.css?v=${v}"`);
html = html.replace(/<meta name="version" content="[^"]*">/, `<meta name="version" content="${v}">`);
writeFileSync(path, html);
console.log('version', v);
