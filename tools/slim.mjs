// slim.mjs — 너무 촘촘한 glTF 모형 추리기: node tools/slim.mjs <모형 폴더> <남길 비율 0~1> [원본 .bin 폴더]
// 삼각형 700개가 안 되는 부품(손잡이 철사 따위)은 그대로 둔다: 가는 것은 깨진다. 점은 원래 것 가운데서 고르므로(법선·그림 자리 그대로) 재질·그림은 손대지 않는다. meshoptimizer(MIT)는 NODE_PATH로 준다 — 게임에는 싣지 않는다
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const { MeshoptSimplifier: M, MeshoptEncoder: E } = await import(pathToFileURL(createRequire(join(process.env.NODE_PATH || '.', 'x.js')).resolve('meshoptimizer')).href); await M.ready; await E.ready;
const [dir, ratio, from = dir] = process.argv.slice(2), name = basename(dir), g = JSON.parse(readFileSync(join(from, `${name}.gltf`))), bin = readFileSync(join(from, `${name}.bin`));
const KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const read = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], K = KIND[a.componentType], n = WIDE[a.type], out = new K(a.count * n), sz = K.BYTES_PER_ELEMENT, st = v.byteStride || sz * n, o = (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++) { const b = bin.buffer.slice(bin.byteOffset + o + k * st, bin.byteOffset + o + k * st + sz * n); out.set(new K(b), k * n); } return out; };
const chunks = [], acc = [], views = []; let size = 0, t0 = 0, t1 = 0;
const put = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (b.length % 4)) % 4; views.push({ buffer: 0, byteOffset: size, byteLength: b.length, target }); chunks.push(b, Buffer.alloc(pad)); size += b.length + pad; return views.length - 1; };
const seen = new Map();
for (const m of g.meshes) for (const p of m.primitives) {
  const key = JSON.stringify([p.indices, p.attributes]); if (seen.has(key)) { Object.assign(p, seen.get(key)); continue; }
  const idx = Uint32Array.from(read(p.indices)), A = Object.fromEntries(Object.entries(p.attributes).filter(([k]) => k !== 'TANGENT').map(([k, i]) => [k, read(i)])), n = A.POSITION.length / 3, at = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { at.set(A.NORMAL.subarray(i * 3, i * 3 + 3), i * 5); at.set(A.TEXCOORD_0.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
  const want = Math.round(idx.length / 3 * ratio) * 3, [out, err] = idx.length / 3 < 700 ? [idx, 0] : M.simplifyWithAttributes(idx, A.POSITION, 3, at, 5, [0.6, 0.6, 0.6, 1.2, 1.2], null, want, 0.05);
  const [map, cnt] = E.reorderMesh(Uint32Array.from(out), true, true), re = Uint32Array.from(out, (v) => map[v]); t0 += idx.length / 3; t1 += out.length / 3; console.log(`  ${m.name}: ${idx.length / 3} → ${out.length / 3} (어긋남 ${(err * 100).toFixed(2)}%), 점 ${n} → ${cnt}`);
  const q = { attributes: {} };
  for (const [k, a] of Object.entries(A)) { const w = a.length / n, b = new Float32Array(cnt * w); for (let i = 0; i < n; i++) if (map[i] !== 0xffffffff) b.set(a.subarray(i * w, i * w + w), map[i] * w); const c = { bufferView: put(b, 34962), componentType: 5126, count: cnt, type: { 2: 'VEC2', 3: 'VEC3', 4: 'VEC4' }[w] }; if (k === 'POSITION') { c.min = [0, 1, 2].map((d) => { let v = Infinity; for (let i = d; i < b.length; i += 3) v = Math.min(v, b[i]); return v; }); c.max = [0, 1, 2].map((d) => { let v = -Infinity; for (let i = d; i < b.length; i += 3) v = Math.max(v, b[i]); return v; }); } acc.push(c); q.attributes[k] = acc.length - 1; }
  const ix = cnt > 65535 ? re : Uint16Array.from(re); acc.push({ bufferView: put(ix, 34963), componentType: cnt > 65535 ? 5125 : 5123, count: re.length, type: 'SCALAR' }); q.indices = acc.length - 1; seen.set(key, q); Object.assign(p, q);
}
g.accessors = acc; g.bufferViews = views; g.buffers = [{ byteLength: size, uri: `${name}.bin` }]; writeFileSync(join(dir, `${name}.bin`), Buffer.concat(chunks)); writeFileSync(join(dir, `${name}.gltf`), JSON.stringify(g));
console.log(`${name}: 삼각형 ${t0} → ${t1}, ${Math.round(bin.length / 1024)} → ${Math.round(size / 1024)}KB`);
