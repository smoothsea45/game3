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
SAME = .22                              # 덮은 것과 뼈 몫이 이만큼 달라야 온전한 한 겹 (모자와 머리·어깨끈과 웃옷처럼 똑같이 움직이는 것은 물릴 까닭이 없다: 물리면 목둘레·모자 앞으로 살이 비친다)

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

def layers(P, N, T, W):
    """한 점의 바깥에 몇 벌이 있나. 속은 늘 겉보다 더 물러난다: 겉옷이 띠에 덮여 물러난 자리에서는 그 밑의 옷도 그만큼 더 물러난다 (거꾸로면 속옷이 겉옷을 뚫고 비친다)"""
    w, C = shells(P, T); ft = C[T[:, 0]]; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); vn = N[T].mean(1); fn *= np.where((fn * vn).sum(1) < 0, -1, 1)[:, None]
    tree = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in t) for t in T], all_triangles=True); n = len(P); size = np.bincount(C, minlength=n)
    # 얇은 띠(끈·허리띠·감은 천)의 옆날과 안쪽 점은 제 몸을 재지 못한다: 옷에 박혀 있어 제가 얹힌 옷에 덮였다고 나온다 → 가까운 겉면의 값을 쓴다
    top = np.ones(n, bool)
    for c in np.nonzero((size > 0) & (size < 900))[0]:
        me = np.where(C == c)[0]; o = np.nonzero(ft != c)[0]; ctr = P[T[o]].mean(1); lo, hi = P[me].min(0) - .08, P[me].max(0) + .08; o = o[((ctr > lo) & (ctr < hi)).all(1)]
        if len(o) < 4: continue
        q = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in t) for t in T[o]], all_triangles=True)
        for i in me:
            h = q.find_nearest(Vector(P[i]), .05)
            if h[0] is not None: top[i] = float(fn[o[h[2]]] @ N[i]) > .55
        if not top[me].any(): top[me] = True
    H = []      # 점마다 [(덮은 면, 한 겹 몫)]
    for i in range(n):
        if not top[i]: H.append(()); continue
        d = Vector(N[i]).normalized(); o = Vector(P[i]); at = 0.0; seen = {}
        for _ in range(10):
            h = tree.ray_cast(o + d * (at + .0004), d, REACH - at)
            if h[0] is None: break
            at += .0004 + h[3]; c = ft[h[2]]
            if float(fn[h[2]] @ np.array(d)) > .25:
                if c == C[i]: seen = {}      # 제 겉면을 지났다: 여기까지는 속이었다
                else: seen[c] = (h[2], min(1, float(np.abs(W[i] - W[T[h[2]]].mean(0)).sum()) / 2 / SAME))
        H.append(tuple(seen.values()))
    m = w.max() + 1; E = np.concatenate([w[T[:, [0, 1]]], w[T[:, [1, 2]]], w[T[:, [2, 0]]]]); E = np.concatenate([E, E[:, ::-1]]); deg = np.maximum(np.bincount(E[:, 0], minlength=m), 1); own = np.array([min(MOST, sum(x[1] for x in h)) for h in H]); has = np.array([len(h) > 0 for h in H]); L = np.zeros(n)
    for turn in range(4):
        q = own.copy()
        for i in np.nonzero(has)[0]: q[i] = max(q[i], max(L[T[f]].max() + k for f, k in H[i]))
        q = np.minimum(q, MOST); R = np.zeros(n)
        for c in np.unique(C[q > 0]):      # 겉옷 가장자리가 살짝 파고들어도 이기도록, 덮인 자리를 같은 옷의 둘레로 넓힌다
            me = np.where((C == c) & top)[0]; al = np.where(C == c)[0]
            for k in range(1, MOST + 1):
                s = me[q[me] >= k - .4]
                if len(s) < 3: break
                t = np.clip((cKDTree(P[s]).query(P[al])[0] - EDGE) / (FADE - EDGE), 0, 1); R[al] += 1 - t * t * (3 - 2 * t)
        # 한 점만 튀지 않게 이웃과 고른다 (이음매의 두 정점은 같은 값)
        z = np.zeros(m); np.maximum.at(z, w, R)
        for _ in range(3): z = z * .5 + np.bincount(E[:, 0], z[E[:, 1]], minlength=m) / deg * .5
        L2 = z[w]
        if np.abs(L2 - L).max() < .05: break
        L = L2
    return L2

def mesh(H, blob, g):
    n = g['n']; lo, hi = np.array(g['lo']), np.array(g['hi']); wide = g.get('wide')
    return np.frombuffer(bytes(blob[g['pos']:g['pos'] + n * 6]), '<u2').reshape(-1, 3) / 65535 * (hi - lo) + lo, np.frombuffer(bytes(blob[g['nor']:g['nor'] + n * 3]), 'i1').reshape(-1, 3) / 127., np.frombuffer(bytes(blob[g['idx']:g['idx'] + g['tri'] * 3 * (4 if wide else 2)]), '<u4' if wide else '<u2').reshape(-1, 3).astype(int)

def neckline(H, blob, P, T):
    """드러난 목(머리 그물은 물리지 않는다) 곁의 옷은 물리지 않는다: 물리면 목살이 깃을 뚫고 들쭉날쭉 비친다"""
    g = next((g for g in H['meshes'] if g['name'] == 'head'), None)
    if g is None: return np.ones(len(P))
    Q, N, _ = mesh(H, blob, g); low = np.nonzero(Q[:, 1] < Q[:, 1].min() + .13)[0]; tree = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in t) for t in T], all_triangles=True)
    out = [i for i in low if tree.ray_cast(Vector(Q[i]) + Vector(N[i]) * .001, Vector(N[i]).normalized(), .10)[0] is None]
    if not out: return np.ones(len(P))
    out = np.nonzero(cKDTree(Q[out]).query(Q)[0] < .08)[0]      # 옷깃 바로 밑에 숨은 목살까지
    t = np.clip((cKDTree(Q[out]).query(P)[0] - .014) / .034, 0, 1); return t * t * (3 - 2 * t)

def add(path):
    H, blob = read(path); out = []
    for g in H['meshes']:
        if g['name'] not in ('body', 'far'): continue
        n = g['n']; P, N, T = mesh(H, blob, g)
        J, Q = (np.frombuffer(bytes(blob[g[k]:g[k] + n * 4]), np.uint8).reshape(-1, 4) for k in ('j', 'w')); W = np.zeros((n, len(H['bones']))); np.add.at(W, (np.arange(n)[:, None], J.astype(int)), Q / 255.); L = layers(P, N, T, W) * neckline(H, blob, P, T); a = np.round(np.clip(L * STEP, 0, 255)).astype('u1')
        if g.get('lay') is None: g['lay'] = len(blob); blob += a.tobytes() + b'\0' * (-n % 4)
        else: blob[g['lay']:g['lay'] + n] = a.tobytes()
        out.append((g['name'], n, [int((np.round(L) == k).sum()) for k in range(MOST + 1)]))
    js = json.dumps(H, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4); open(path, 'wb').write(pack.pack(struct.pack('<I', len(js)) + js + bytes(blob))); return out

if __name__ == '__main__':
    D = os.environ.get('OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/people'))
    for f in sys.argv[1:] or sorted(x[:-4] for x in os.listdir(D) if x.endswith('.bin') and x != 'moves.bin'): p = os.path.join(D, f + '.bin'); a = os.path.getsize(p); print(f, add(p), a, '→', os.path.getsize(p), flush=True)
