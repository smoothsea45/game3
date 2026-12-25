"""옷 겹 차례: python tools/people/layers.py [이름…]  → assets/people/<이름>.bin 의 정점마다 '바깥에 몇 벌이 더 덮고 있나'(lay)를 적는다
  무릎을 굽히면 안 옷이 겉옷을 뚫고 나온다. 그림을 그릴 때 덮인 겹일수록 깊이를 조금 뒤로 물려(people.js layBias) 겉옷이 늘 이긴다."""
import bpy, gzip, json, os, struct, sys      # bpy를 먼저 불러야 mathutils가 있다
import numpy as np
from scipy.spatial import cKDTree
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import pack
REACH, STEP, MOST = .060, 64, 3       # 이만큼 안에 덮은 옷을 찾는다 (m) · 한 겹 = 64/255
EDGE, FADE = .035, .090                 # 겉옷 가장자리 밖으로도 이만큼은 뒤로 물린 채 → 여기서 0

def unfold(raw, n, c, el):
    U = {1: np.uint8, 2: np.uint16, 4: np.uint32}[el]; a = np.frombuffer(raw, np.uint8).reshape(el, c, n); z = np.zeros((c, n), np.int64)
    for k in range(el): z |= a[k].astype(np.int64) << (8 * k)
    return np.cumsum((z >> 1) ^ -(z & 1), axis=1).astype(U).T.tobytes()

def read(path):
    r = open(path, 'rb').read(); z = r[:2] == b'\x1f\x8b'; r = bytearray(gzip.decompress(r) if z else r); hl = struct.unpack_from('<I', r, 0)[0]; H = json.loads(bytes(r[4:4 + hl])); at0 = 4 + hl
    if z:
        for at, n, c, el in pack.runs(H): r[at0 + at:at0 + at + n * c * el] = unfold(bytes(r[at0 + at:at0 + at + n * c * el]), n, c, el)
    return H, bytearray(r[at0:])

def shells(P, T):
    """붙어 있는 조각(옷 한 벌)마다 번호. 그림 이음매로 갈라진 정점은 자리로 다시 잇는다"""
    _, w = np.unique(np.round(P * 20000).astype(int), axis=0, return_inverse=True); w = w.reshape(-1); E = w[T]; r = np.arange(w.max() + 1)
    while True:
        m = r[E].min(1); q = r.copy(); [np.minimum.at(q, E[:, k], m) for k in range(3)]; q = q[q]
        if (q == r).all(): return w, r[w]
        r = q

def layers(P, N, T):
    w, C = shells(P, T); ft = C[T[:, 0]]; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); vn = N[T].mean(1); fn *= np.where((fn * vn).sum(1) < 0, -1, 1)[:, None]
    tree = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in t) for t in T], all_triangles=True); n = len(P); L = np.zeros(n)
    for i in range(n):
        d = Vector(N[i]).normalized(); o = Vector(P[i]); at = 0.0; seen = set()
        for _ in range(10):
            h = tree.ray_cast(o + d * (at + .0004), d, REACH - at)
            if h[0] is None: break
            at += .0004 + h[3]; c = ft[h[2]]
            if c != C[i] and float(fn[h[2]] @ np.array(d)) > .25: seen.add(c)
        L[i] = min(MOST, len(seen))
    # 겉옷 가장자리가 살짝 파고들어도 이기도록, 덮인 자리를 같은 옷의 둘레로 넓힌다
    R = np.zeros(n)
    for c in np.unique(C[L > 0]):
        me = np.where(C == c)[0]
        for k in range(1, MOST + 1):
            q = me[L[me] >= k]
            if len(q) < 3: break
            t = np.clip((cKDTree(P[q]).query(P[me])[0] - EDGE) / (FADE - EDGE), 0, 1); R[me] += 1 - t * t * (3 - 2 * t)
    L = R
    # 한 점만 튀지 않게 이웃과 고른다 (이음매의 두 정점은 같은 값)
    m = w.max() + 1; q = np.zeros(m); np.maximum.at(q, w, L); E = np.concatenate([w[T[:, [0, 1]]], w[T[:, [1, 2]]], w[T[:, [2, 0]]]]); E = np.concatenate([E, E[:, ::-1]]); deg = np.maximum(np.bincount(E[:, 0], minlength=m), 1)
    for _ in range(3): q = q * .5 + np.bincount(E[:, 0], q[E[:, 1]], minlength=m) / deg * .5
    return q[w]

def add(path):
    H, blob = read(path); out = []
    for g in H['meshes']:
        if g['name'] not in ('body', 'far'): continue
        n = g['n']; lo, hi = np.array(g['lo']), np.array(g['hi']); P = np.frombuffer(bytes(blob[g['pos']:g['pos'] + n * 6]), '<u2').reshape(-1, 3) / 65535 * (hi - lo) + lo; N = np.frombuffer(bytes(blob[g['nor']:g['nor'] + n * 3]), 'i1').reshape(-1, 3) / 127.; T = np.frombuffer(bytes(blob[g['idx']:g['idx'] + g['tri'] * 3 * (4 if g.get('wide') else 2)]), '<u4' if g.get('wide') else '<u2').reshape(-1, 3).astype(int)
        L = layers(P, N, T); a = np.round(np.clip(L * STEP, 0, 255)).astype('u1')
        if g.get('lay') is None: g['lay'] = len(blob); blob += a.tobytes() + b'\0' * (-n % 4)
        else: blob[g['lay']:g['lay'] + n] = a.tobytes()
        out.append((g['name'], n, [int((np.round(L) == k).sum()) for k in range(MOST + 1)]))
    js = json.dumps(H, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4); open(path, 'wb').write(pack.pack(struct.pack('<I', len(js)) + js + bytes(blob))); return out

if __name__ == '__main__':
    D = os.environ.get('OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/people'))
    for f in sys.argv[1:] or sorted(x[:-4] for x in os.listdir(D) if x.endswith('.bin') and x != 'moves.bin'): p = os.path.join(D, f + '.bin'); a = os.path.getsize(p); print(f, add(p), a, '→', os.path.getsize(p), flush=True)
