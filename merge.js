// merge.js — 그물 합치기 (그리기 횟수 줄이기)
// bake: 움직이지 않는 그물을 재질·구역마다 하나로. shade: 그림자는 재질과 상관없으니 한 무리의 그림자를 통째로 한 덩어리로.
import * as THREE from 'three';

/** 움직이지 않는 그물을 재질·구역마다 하나로. 빛깔만 다른 재질(userData.fam·twin)은 빛깔을 정점에 실어 같이 합친다 (userData.live 무리·스프라이트·인스턴스·정점 빛깔은 그대로). clear: 비치는 재질도 합친다, but(그물): 참이면 빼놓는다 */
export function bake(group, cell = 14, clear = false, but = null) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), buckets = new Map(), drop = [], m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  const walk = (o) => {
    if (o.userData.live || o.userData.shade) return;
    if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && (clear || !o.material.transparent || o.material.userData.fuse) && !o.material.vertexColors && !o.children.length && !(but && but(o))) {
      v.setFromMatrixPosition(o.matrixWorld);
      const k = `${o.material.userData.twin ? o.material.userData.fam : o.material.uuid}:${o.castShadow}:${Math.floor(v.x / cell)}:${Math.floor(v.z / cell)}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(o); drop.push(o);
    }
    for (const c of o.children) walk(c);
  };
  walk(group);
  // 삼각형 몇 안 되는 덩어리는 구역을 나눠 봐야 그리기 횟수만 는다: 같은 재질끼리 한데 모은다
  const few = new Map(); for (const [k, L] of buckets) { let n = 0; for (const o of L) n += (o.geometry.index || o.geometry.attributes.position).count / 3; if (n < 500) { const q = k.split(':').slice(0, -2).join(':'); if (few.has(q)) { few.get(q).push(...L); buckets.delete(k); } else few.set(q, L); } }
  for (const list of buckets.values()) {
    let nv = 0, ni = 0; const mix = list.some((o) => o.material !== list[0].material), mat = mix ? list[0].material.userData.twin() : list[0].material;
    for (const o of list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), C = mix ? new Float32Array(nv * 3) : null;
    let a = 0, b = 0;
    for (const o of list) {
      const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = o.material.color;
      m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m4).toArray(P, (a + i) * 3);
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3);
        if (u) { UV[(a + i) * 2] = u.getX(i); UV[(a + i) * 2 + 1] = u.getY(i); }
        if (C) { C[(a + i) * 3] = c.r; C[(a + i) * 3 + 1] = c.g; C[(a + i) * 3 + 2] = c.b; }
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) I[b++] = a + g.index.getX(i); else for (let i = 0; i < p.count; i++) I[b++] = a + i;
      a += p.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    const m = new THREE.Mesh(g, mat); m.castShadow = list[0].castShadow; m.receiveShadow = true; m.userData.noAO = !!mat.alphaTest;
    group.add(m);
  }
  for (const o of drop) { o.removeFromParent(); if (!o.geometry.userData.keep) o.geometry.dispose(); }
  return group;
}

/** 재질이 여럿인 그물을 재질마다 하나씩으로 나눈다 (bake로 합칠 수 있게) */
export function loosen(m) {
  const G = m.geometry, I = G.index.array, out = new THREE.Group(); out.position.copy(m.position); out.quaternion.copy(m.quaternion); out.scale.copy(m.scale);
  for (const q of G.groups) {
    const map = new Map(), idx = []; for (let i = q.start; i < q.start + q.count; i++) { let k = map.get(I[i]); if (k === undefined) map.set(I[i], k = map.size); idx.push(k); }
    const g = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(G.attributes)) { const A = new Float32Array(map.size * a.itemSize); for (const [from, to] of map) for (let c = 0; c < a.itemSize; c++) A[to * a.itemSize + c] = a.array[from * a.itemSize + c]; g.setAttribute(name, new THREE.BufferAttribute(A, a.itemSize)); }
    g.setIndex(idx); const o = new THREE.Mesh(g, m.material[q.materialIndex]); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; out.add(o);
  }
  if (!G.userData.keep) G.dispose(); return out;
}
/** 원통의 두 마구리를 한 재질로 묶는다: 그리기 셋이 둘로 준다 */
export function pairCaps(g) { const [a, b, c] = g.groups; if (c) { g.clearGroups(); g.addGroup(a.start, a.count, 0); g.addGroup(b.start, b.count + c.count, 1); } return g; }

// ---- 그림자 묶기 ----
// 그림자 지도에는 모양만 있으면 된다. 본 화면에는 안 나오는 그물(SHADE)을 만들어 그림자 지도를 그릴 때만 켠다
const SHADE = new Map(), FLIP = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const shadeMat = (side) => { if (!SHADE.has(side)) { const m = new THREE.MeshBasicMaterial({ name: 'shade' }); m.visible = false; m.shadowSide = side; SHADE.set(side, m); } return SHADE.get(side); };
/** 그림자 지도를 그리는 동안만 묶은 그물을 켠다 (렌더러마다 한 번) */
export function hookShadow(renderer) {
  const sm = renderer.shadowMap, draw = sm.render;
  sm.render = function (...a) { for (const m of SHADE.values()) m.visible = true; try { return draw.apply(this, a); } finally { for (const m of SHADE.values()) m.visible = false; } };
}
// 촘촘한 모형은 점을 칸(grid)으로 모아 성기게 만든다: 그림자 한 점보다 잔 굴곡은 보이지 않는다
function thin(P, I, grid) {
  const map = new Map(), id = new Uint32Array(P.length / 3), S = [], J = [], K = 1 << 17, h = K / 2;
  for (let i = 0; i < id.length; i++) {
    const k = (Math.round(P[i * 3] / grid) + h) + (Math.round(P[i * 3 + 1] / grid) + h) * K + (Math.round(P[i * 3 + 2] / grid) + h) * K * K; let q = map.get(k);
    if (q === undefined) { q = S.length / 4; map.set(k, q); S.push(0, 0, 0, 0); } id[i] = q; S[q * 4] += P[i * 3]; S[q * 4 + 1] += P[i * 3 + 1]; S[q * 4 + 2] += P[i * 3 + 2]; S[q * 4 + 3]++;
  }
  for (let i = 0; i < I.length; i += 3) { const a = id[I[i]], b = id[I[i + 1]], c = id[I[i + 2]]; if (a !== b && b !== c && a !== c) J.push(a, b, c); }
  const Q = new Float32Array(S.length / 4 * 3); for (let q = 0; q < Q.length / 3; q++) for (let k = 0; k < 3; k++) Q[q * 3 + k] = S[q * 4 + k] / S[q * 4 + 3];
  return [Q, J];
}
/** root 아래 움직이지 않는 그물들의 그림자를 한 덩어리로 (cell: 이 크기의 칸마다, 0 = 통째로).
 *  dense: 삼각형이 이보다 많은 그물은 반지름/fine 칸으로 성기게.
 *  live 무리(자리가 고정이면 userData.still을 같이 적어 묶는다)·숨은 것·인스턴스·뼈대·잎(alphaTest)은 저마다 그대로 그린다. 한 무리가 통째로 움직이는 것은 그 무리에 부른다 */
export function foldShadow(root, { cell = 0, dense = 300, fine = 9 } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), B = new Map(), done = [];
  const walk = (o) => {
    if (o !== root && ((o.userData.live && !o.userData.still) || !o.visible)) return;
    if (o.isMesh && o.castShadow && !o.isInstancedMesh && !o.isSkinnedMesh && !o.customDepthMaterial && !o.morphTargetInfluences) {
      const ms = [].concat(o.material);
      if (!ms.some((m) => m.alphaTest > 0 || m.displacementMap || !m.visible)) {
        v.setFromMatrixPosition(o.matrixWorld); const G = o.geometry; if (cell && G.boundingSphere === null) G.computeBoundingSphere(); if (cell) v.copy(G.boundingSphere.center).applyMatrix4(o.matrixWorld);
        const k = `${ms[0].shadowSide ?? FLIP[ms[0].side]}:${cell ? Math.floor(v.x / cell) + ',' + Math.floor(v.z / cell) : ''}`; if (!B.has(k)) B.set(k, []); B.get(k).push(o); done.push(o);
      }
    }
    for (const c of o.children) walk(c);
  };
  walk(root); if (done.length < 2) return root;
  for (const [k, list] of B) {
    const parts = []; let nv = 0, ni = 0;
    for (const o of list) {
      const p = o.geometry.attributes.position, ix = o.geometry.index; m4.multiplyMatrices(inv, o.matrixWorld); let P = new Float32Array(p.count * 3), I;
      for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m4).toArray(P, i * 3);
      if (ix) I = ix.array; else { I = new Uint32Array(p.count); for (let i = 0; i < p.count; i++) I[i] = i; }
      if (m4.determinant() < 0) { I = Uint32Array.from(I); for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } }
      if (I.length / 3 > dense) { const s = m4.getMaxScaleOnAxis(), G = o.geometry; if (!G.boundingSphere) G.computeBoundingSphere(); [P, I] = thin(P, I, Math.min(0.09, Math.max(0.006, G.boundingSphere.radius * s / fine))); }
      parts.push([P, I]); nv += P.length / 3; ni += I.length; o.castShadow = false;
    }
    const P = new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let a = 0, b = 0;
    for (const [p, i] of parts) { P.set(p, a * 3); for (let q = 0; q < i.length; q++) I[b++] = a + i[q]; a += p.length / 3; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(g, shadeMat(+k.split(':')[0])); m.castShadow = true; m.userData.shade = true; root.add(m);
  }
  return root;
}
