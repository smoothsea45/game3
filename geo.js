// geo.js — 구워 둔 큰 조형물 읽기 (tools/sculpt.py가 만든 assets/geo/*.bin: 거인·섬·용 …). 그리기만
import * as THREE from 'three';
import { at } from './files.js';

const G = new Map(), P = new Map();
async function bytes(url) {
  const r = await fetch(at(new URL(url, import.meta.url))); if (!r.ok) throw new Error(`${url} ${r.status}`); const b = new Uint8Array(await r.arrayBuffer()); if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer;
  if (typeof DecompressionStream === 'function') return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js'); const o = gunzipSync(b); return o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength);
}
function read(buf, name) {
  const D = new DataView(buf), hl = D.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), U = new Uint8Array(buf); let o = 4 + hl;
  // 켜마다 나눈 바이트를 모으고 점마다의 차이를 되돌린다
  const take = (n, k, T, delta) => { const N = n * k, s = T.BYTES_PER_ELEMENT, a = new Uint8Array(N * s); for (let b = 0; b < s; b++) for (let i = 0; i < N; i++) a[i * s + b] = U[o++]; const c = new T(a.buffer); if (delta) for (let j = 0; j < k; j++) for (let i = 1; i < n; i++) c[j * n + i] += c[j * n + i - 1]; return c; };
  for (const [key, h] of Object.entries(H)) {
    const n = h.v, q = take(n, 3, Int16Array, true), m = take(n, 3, Int8Array, false), c = take(n, 4, Uint8Array, true), I = take(h.i, 1, Uint32Array, true), p = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), M = new Float32Array(n);
    for (let i = 0; i < n; i++) M[i] = c[3 * n + i] / 255;
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { p[i * 3 + j] = h.lo[j] + (q[j * n + i] + 32768) / 65535 * (h.hi[j] - h.lo[j]); N[i * 3 + j] = m[j * n + i] / 127; C[i * 3 + j] = c[j * n + i] / 127.5; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('moss', new THREE.BufferAttribute(M, 1)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(I) : I, 1)); g.userData.keep = 1; g.userData.at = h; G.set(key, g);
  }
  void name;
}
/** 묶음 하나를 읽어 둔다 (여러 번 불러도 한 번만) */
export const loadGeo = (name) => { if (!P.has(name)) P.set(name, bytes(`./assets/geo/${name}.bin`).then((b) => read(b, name))); return P.get(name); };
/** 읽어 둔 조형물의 그물 (빛깔 = 정점: 1이 제 빛깔 그대로, 그늘이 들어 있다). 없으면 null */
export const geoOf = (name) => G.get(name) || null;
