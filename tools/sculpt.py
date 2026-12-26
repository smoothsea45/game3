# 조각: 부피(거리장)를 붙이고 깎아 빚은 큰 조형물 → 줄인 그물 + 정점 그늘 → assets/geo/<이름>.bin (gzip)
#   $PY tools/sculpt.py giant [--fast]        numpy · scipy · bpy(그물 줄이기)
# 파일: u32 머리말 길이, JSON {name: {v, i, lo, hi, ...}}, 그다음 (Int16 자리×3, Int8 법선×3, Uint8 빛깔×4)·Uint16/32 번호를 켜마다 차이로 담아 gzip
import sys, json, gzip, os
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('GEO', os.path.join(HERE, '..', 'assets', 'geo'))
FAST = '--fast' in sys.argv; KEEP = 0.012
F = np.float32

def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * 0.25
def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * k * 0.25
def sst(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rot(rx=0, ry=0, rz=0):
    c, s = np.cos, np.sin
    X = np.array([[1, 0, 0], [0, c(rx), -s(rx)], [0, s(rx), c(rx)]]); Y = np.array([[c(ry), 0, s(ry)], [0, 1, 0], [-s(ry), 0, c(ry)]]); Z = np.array([[c(rz), -s(rz), 0], [s(rz), c(rz), 0], [0, 0, 1]]); return Y @ X @ Z

class Clay:
    """모눈 위의 거리장. X·Y·Z = 자리(필요하면 휘거나 접어서 쓴다)"""
    def __init__(s, lo, hi, h):
        s.lo = np.array(lo, float); s.h = h; s.n = np.ceil((np.array(hi) - s.lo) / h).astype(int) + 1
        s.X, s.Y, s.Z = np.meshgrid(*[(s.lo[i] + np.arange(s.n[i]) * h).astype(F) for i in range(3)], indexing='ij'); s.P = (s.X, s.Y, s.Z)
    def ell(s, c, r, R=None, P=None):
        X, Y, Z = P or s.P; x, y, z = X - F(c[0]), Y - F(c[1]), Z - F(c[2])
        if R is not None: R = R.astype(F); x, y, z = R[0, 0] * x + R[1, 0] * y + R[2, 0] * z, R[0, 1] * x + R[1, 1] * y + R[2, 1] * z, R[0, 2] * x + R[1, 2] * y + R[2, 2] * z
        a, b, d = [F(q) for q in r]; k0 = np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / d) ** 2); k1 = np.sqrt((x / (a * a)) ** 2 + (y / (b * b)) ** 2 + (z / (d * d)) ** 2) + F(1e-6); return k0 * (k0 - 1) / k1
    def box(s, c, h, r=0.05, P=None):
        X, Y, Z = P or s.P; q = [np.abs(A - F(m)) - F(b - r) for A, m, b in zip((X, Y, Z), c, h)]; return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - F(r)
    def cap(s, a, b, ra, rb, P=None, lat=False):
        X, Y, Z = P or s.P; a, b = np.array(a, float), np.array(b, float); ba = b - a; L2 = max(1e-9, ba @ ba); x, y, z = X - F(a[0]), Y - F(a[1]), Z - F(a[2]); t = np.clip((x * F(ba[0]) + y * F(ba[1]) + z * F(ba[2])) / F(L2), 0, 1); d = np.sqrt((x - t * F(ba[0])) ** 2 + (y - t * F(ba[1])) ** 2 + (z - t * F(ba[2])) ** 2) - (F(ra) + t * F(rb - ra))
        if not lat: return d
        L = np.sqrt(L2); return d, (F(ba[0]) * y - F(ba[1]) * x) / F(L), t
    def chain(s, pts, rad, k=0.15, P=None, sub=3, groove=None, near=0.45):
        """점들을 매끈하게 이은 줄기 (둘레 near 안만 잰다). groove = (깊이, 간격): 결을 따라 골을 판다"""
        p, r = smooth(pts, rad, sub); X, Y, Z = P or s.P; q = np.array(p); m = max(r) + near; lo, hi = q.min(0) - m, q.max(0) + m; on = (X > lo[0]) & (X < hi[0]) & (Y > lo[1]) & (Y < hi[1]) & (Z > lo[2]) & (Z < hi[2]); Q = (X[on], Y[on], Z[on]); d = None; g = None
        for i in range(len(p) - 1):
            if groove: e, u, t = s.cap(p[i], p[i + 1], r[i], r[i + 1], Q, True); rr = r[i] + (r[i + 1] - r[i]) * t; v = u / np.maximum(rr, 0.05); m = d is None; g = v if m else np.where(e < d0, v, g); w = np.clip(rr / 0.36, 0, 1.2) ** 1.5; R = w if m else np.where(e < d0, w, R); d0 = e if m else np.minimum(e, d0)
            else: e = s.cap(p[i], p[i + 1], r[i], r[i + 1], Q)
            d = e if d is None else smin(d, e, k)
        if groove: d = d + F(groove[0]) * R * (0.5 - 0.5 * np.cos(g * F(np.pi * groove[1])) - 0.35)
        out = np.full(s.n, F(9)); out[on] = d; return out
    def noise(s, scale, seed, oct=1):
        out = np.zeros(s.n, F); amp = 1.0; tot = 0
        for o in range(oct):
            r = np.random.default_rng(seed * 31 + o); W = []; m = []
            for i in range(3):
                x = np.arange(s.n[i]) * s.h / scale; k = int(x[-1]) + 5; j = np.floor(x).astype(int); f = x - j; w = np.zeros((s.n[i], k), F); q = np.arange(s.n[i])
                for e, c in enumerate([(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f ** 2 + 4) / 6, (-3 * f ** 3 + 3 * f ** 2 + 3 * f + 1) / 6, f ** 3 / 6]): w[q, j + e] = c
                W.append(w); m.append(k)
            L = r.uniform(-1, 1, m).astype(F); a = np.tensordot(W[0], L, (1, 0)); a = np.tensordot(a, W[1], (1, 1)); a = np.tensordot(a, W[2], (1, 1)); out += a * F(amp); tot += amp; amp *= 0.5; scale *= 0.5
        return out * F(2.2 / tot)
    def chisel(s, d, size, seed, tilt=0.10, crack=0.03, width=0.05, band=0.22, squash=(1, 1, 1), mask=None):
        """바위 결: 제각각 기운 판(보로노이)과 그 사이 틈"""
        r = np.random.default_rng(seed); near = np.abs(d) < band; Q = np.stack([A[near] for A in s.P], 1).astype(np.float64); sq = np.array(squash, float); w = np.stack([s.noise(size * 0.9, seed + 9 + i)[near] for i in range(3)], 1) * size * 0.16; lo, hi = Q.min(0) - size, Q.max(0) + size; n = np.ceil((hi - lo) / (size * sq)).astype(int); g = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3); C = lo + (g + r.uniform(0.08, 0.92, g.shape)) * size * sq
        T = cKDTree(C / sq); D, I = T.query((Q + w) / sq, k=2, workers=-1); N = r.normal(size=(len(C), 3)); N /= np.linalg.norm(N, axis=1, keepdims=True); off = r.uniform(-1, 1, len(C)); q = Q - C[I[:, 0]]; e = tilt * np.einsum('ij,ij->i', q, N[I[:, 0]]) + tilt * size * 0.22 * off[I[:, 0]]; e += crack * np.exp(-((D[:, 1] - D[:, 0]) / width) ** 2)
        if mask is not None: e *= mask[near]
        out = d.copy(); out[near] += e.astype(F); return out

def smooth(pts, rad, sub):
    p = np.array(pts, float); r = np.array(rad, float); n = len(p); P, R = [], []
    for i in range(n - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(n - 1, i + 2)]
        for j in range(sub): t = j / sub; P.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)); R.append(r[i] + (r[i + 1] - r[i]) * t)
    return P + [p[-1]], R + [r[-1]]

def nets(d):
    """표면 그물(surface nets): 부호가 바뀌는 칸마다 점 하나"""
    s = d < 0; n = np.array(d.shape) - 1; cnt = np.zeros(n, np.int32); acc = np.zeros((3, *n), F); sl = lambda o: tuple(slice(o[i], o[i] + n[i]) for i in range(3))
    for ax in range(3):
        for u in (0, 1):
            for v in (0, 1):
                o = [0, 0, 0]; o[(ax + 1) % 3], o[(ax + 2) % 3] = u, v; e = list(o); e[ax] = 1; a, b = d[sl(o)], d[sl(e)]; c = (a < 0) != (b < 0); t = np.where(c, a / np.where(c, a - b, 1), 0); cnt += c
                for i in range(3): acc[i] += np.where(c, t if i == ax else o[i], 0)
    m = cnt > 0; idx = np.full(n, -1, np.int64); idx[m] = np.arange(m.sum()); I = np.stack(np.nonzero(m), 1); V = I + np.stack([acc[i][m] / cnt[m] for i in range(3)], 1); T = []
    for ax in range(3):
        b1, b2 = (ax + 1) % 3, (ax + 2) % 3; lo = [slice(None)] * 3; hi = [slice(None)] * 3; lo[ax] = slice(0, -1); hi[ax] = slice(1, None); c = s[tuple(lo)] != s[tuple(hi)]; J = np.stack(np.nonzero(c), 1); J = J[(J[:, b1] > 0) & (J[:, b2] > 0) & (J[:, b1] < n[b1]) & (J[:, b2] < n[b2])]; fl = s[tuple(J.T)]
        def at(u, v): q = J.copy(); q[:, b1] -= u; q[:, b2] -= v; return idx[tuple(q.T)]
        a, b, e, f = at(1, 1), at(0, 1), at(0, 0), at(1, 0); fl = fl[:, None]; T.append(np.where(fl, np.stack([a, b, e], 1), np.stack([a, e, b], 1))); T.append(np.where(fl, np.stack([a, e, f], 1), np.stack([a, f, e], 1)))
    return V, np.concatenate(T)

def biggest(V, T, keep=1, cut=0.02):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = len(V); g = coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (n, n)); k, L = connected_components(g, False); c = np.bincount(L); ok = np.isin(L, np.nonzero(c > c.max() * cut)[0]); m = np.cumsum(ok) - 1; T = T[ok[T].all(1)]; return V[ok], m[T]

def reduce(V, T, want, keep=None):
    """keep = 점마다 0~1: 1에 가까울수록 촘촘히 남긴다"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], T.tolist()); me.update(); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, want / len(T)); m.use_collapse_triangulate = True
    if keep is not None:
        g = ob.vertex_groups.new(name='k'); q = np.round((1 - np.clip(keep, 0, 1) * 0.94) * 16).astype(int)      # 블렌더는 무게가 클수록 먼저 줄인다
        for w in range(1, 17): g.add(np.nonzero(q == w)[0].tolist(), w / 16, 'REPLACE')
        m.vertex_group = 'k'; m.vertex_group_factor = KEEP
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(ev.vertices) * 3, F); ev.vertices.foreach_get('co', v); ev.calc_loop_triangles(); t = np.empty(len(ev.loop_triangles) * 3, np.int32); ev.loop_triangles.foreach_get('vertices', t); return v.reshape(-1, 3).astype(float), t.reshape(-1, 3)

def order(V, T):
    """번호를 이웃끼리 모은다 (눌러 담기 좋게)"""
    k = np.lexsort((np.round(V[:, 0] * 2), np.round(V[:, 2] * 2), np.round(V[:, 1] * 2))); inv = np.empty(len(V), int); inv[k] = np.arange(len(V)); T = inv[T]; r = T.argmin(1); T = np.stack([T[np.arange(len(T)), (r + i) % 3] for i in range(3)], 1); return V[k], T[np.lexsort((T[:, 1], T[:, 0]))]

def finish(c, d, want, tint, ao=((0.10, 1.0), (0.25, 0.9), (0.55, 0.8), (1.1, 0.6)), floor=None, dense=None, moss=None, occ=None):
    """거리장 → 줄인 그물. 법선과 그늘은 거리장에서 바로 잰다. tint(P, N, ao) → RGB(0~1, 0.5 = 그대로), moss(P, N, ao) → 이끼가 끼는 정도(0 없음 ~ 0.5 보통 ~ 1)"""
    V, T = nets(d); V, T = biggest(V, T); full = len(T); at = lambda f, p: map_coordinates(f, ((p - c.lo) / c.h).T, order=1, mode='nearest'); W = V * c.h + c.lo
    W, T = reduce(W, T, want, dense(W) if dense else None) if want < len(T) else (W, T)
    if floor is not None: keep = (W[T][:, :, 1] > floor).any(1); T = T[keep]; u = np.unique(T); m = np.full(len(W), -1); m[u] = np.arange(len(u)); W, T = W[u], m[T]      # 땅속은 줄인 뒤에 버린다 (먼저 자르면 가장자리에 삼각형이 몰린다)
    W, T = order(W, T); e = c.h * 1.2; N = np.stack([at(d, W + np.eye(3)[i] * e) - at(d, W - np.eye(3)[i] * e) for i in range(3)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; A = np.ones(len(W))
    for r, k in ao: A *= 1 - k * 0.5 * np.clip(1 - np.maximum(at(d if occ is None else occ, W + N * r), 0) / r, 0, 1) ** 1.3
    C = np.clip(tint(W, N, A), 0, 1); print(f'  칸 {d.shape} 그물 {full} → {len(T)} 점 {len(W)}'); return W, T, N, C, np.clip(moss(W, N, A), 0, 1) if moss else np.full(len(W), 0.5)

def join(ps):
    n = np.cumsum([0] + [len(p[0]) for p in ps]); return tuple(np.concatenate([p[i] + (n[j] if i == 1 else 0) for j, p in enumerate(ps)]) for i in range(5))

def pack(path, parts):
    H, B = {}, []; extra = parts.pop('extra', {})
    dl = lambda a: np.concatenate([a[:1], np.diff(a.astype(np.int64), axis=0)]).astype(a.dtype)
    planes = lambda a: a.reshape(-1, order='F').view(np.uint8).reshape(-1, a.dtype.itemsize).T.tobytes()
    for name, (V, T, N, C, A) in parts.items():
        lo, hi = V.min(0), V.max(0); q = np.round((V - lo) / (hi - lo) * 65535 - 32768).astype(np.int16); I = T.reshape(-1).astype(np.uint32); H[name] = dict(v=len(V), i=len(I), lo=[round(float(x), 4) for x in lo], hi=[round(float(x), 4) for x in hi]); c = np.concatenate([np.round(C * 255), np.round(A[:, None] * 255)], 1).astype(np.uint8); B += [planes(dl(q)), planes(np.round(N * 127).astype(np.int8)), planes(dl(c)), planes(dl(I[:, None]))]
    for k, e in extra.items(): H[k].update(e)
    j = json.dumps(H).encode(); raw = len(j).to_bytes(4, 'little') + j + b''.join(B); z = gzip.compress(raw, 9, mtime=0); open(path, 'wb').write(z); print(f'{path} {len(raw)//1024}K → {len(z)//1024}K')

# ---------------------------------------------------------------- 조형물
def giant():
    """잠든 거인: 갱 입구(너비 2.4, 높이 2.45)가 입이다. 원점 = 갱 문 앞 땅, +z가 마을 쪽"""
    c = Clay((-4.9, -0.3, -5.6), (4.9, 7.6, 0.75), 0.075 if FAST else 0.045); X, Y, Z = c.P; lean = np.maximum(Y - 2.8, 0) * F(0.13); ax = np.sqrt(X * X + F(0.0004)); S = (ax, Y, Z + lean); C0 = (X, Y, Z + lean)
    d = smin(c.ell((0, 4.15, -3.4), (3.05, 2.95, 2.25), P=C0), c.ell((0, 2.4, -3.3), (2.95, 2.5, 2.05), P=C0), 0.7); fore = c.ell((0, 5.65, -2.5), (2.45, 1.30, 1.30), P=C0); d = smin(d, fore, 0.6); d = smin(d, c.ell((1.95, 3.62, -1.72), (0.98, 0.66, 0.80), P=S), 0.4)
    # 눈두덩 아래 감긴 눈
    d = smin(d, c.chain([(0.0, 4.98, -1.16), (0.50, 5.06, -0.92), (1.15, 5.20, -0.90), (1.85, 5.10, -1.16), (2.45, 4.72, -1.72), (2.7, 4.30, -2.1)], [0.24, 0.29, 0.34, 0.33, 0.28, 0.20], P=S), 0.22)
    d = smax(d, -c.ell((1.22, 4.42, -0.50), (0.92, 0.46, 0.60), rot(0, 0.22, 0.05), P=S), 0.26); d = smin(d, c.ell((1.22, 4.33, -1.36), (0.80, 0.50, 0.54), rot(0, 0.20, 0), P=S), 0.06); u = (ax - F(1.22)) / F(0.76); ly = F(4.09) + F(0.17) * u * u; lash = np.exp(-((Y - ly) / F(0.045)) ** 2) * sst(1.10, 0.92, np.abs(u))
    d = d + F(0.10) * lash; d = d + F(0.035) * np.exp(-((Y - (F(4.70) - F(0.12) * u * u)) / F(0.035)) ** 2) * sst(1.0, 0.7, np.abs(u)); d = smin(d, c.ell((1.26, 3.90, -1.28), (0.70, 0.14, 0.36), rot(0, 0.2, 0.04), P=S), 0.12)
    # 코
    n = smin(c.chain([(0, 4.98, -1.12), (0, 4.45, -0.86), (0, 3.80, -0.52), (0, 3.42, -0.36)], [0.26, 0.25, 0.33, 0.42], P=C0), c.ell((0, 3.36, -0.34), (0.56, 0.42, 0.52), P=C0), 0.2); n = smin(n, c.ell((0.52, 3.27, -0.70), (0.36, 0.31, 0.42), P=S), 0.12); n = smax(n, -c.ell((0.25, 3.02, -0.34), (0.15, 0.17, 0.24), P=S), 0.07); d = smin(d, n, 0.18)
    # 콧수염은 문틀 양옆으로 흘러내리고, 턱수염은 땅까지 내려온다
    A3 = (ax, Y, Z); gr = lambda a, n: (a, n); hair = None; mixp = lambda a, b, t: [p + (q - p) * t for p, q in zip(a, b)]
    locks = []
    for i in range(6):
        t = i / 5; w = 0.16 * np.sin(i * 2.3 + 0.6); v = 0.18 * np.cos(i * 2.6); f = 0.13 * (i % 2); p = [mixp((1.92, 3.02, -1.22), (3.02, 4.55, -2.42), t), mixp((2.16, 2.20, -0.84 + f), (3.40, 3.25, -2.10 + f), t), mixp((2.30, 1.35, -0.68 + f), (3.66, 1.95, -1.90 + f), t), mixp((2.48, 0.62, -0.56 + f), (4.02, 0.82, -1.66 + f), t), mixp((2.78, 0.05, -0.36 + f), (4.40, 0.10, -1.36 + f), t), mixp((3.05, -0.30, -0.18 + f), (4.70, -0.30, -1.12 + f), t)]
        p[1][0] += w; p[2][0] -= v; p[3][0] += w; q = c.chain(p, [0.26, 0.38, 0.41, 0.36, 0.27, 0.16], groove=gr(0.15, 2.0), P=A3, k=0.1); locks.append(q); hair = q if hair is None else smin(hair, q, 0.025)
    for (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) in [((2.05, 6.25, -1.95), (2.78, 5.65, -2.10), (3.02, 4.75, -2.32)), ((1.55, 6.62, -2.10), (2.62, 6.20, -2.45), (3.20, 5.05, -2.75))]: q = c.chain([(x0, y0, z0), (x1, y1, z1), (x2, y2, z2), (x2 - 0.02, y2 - 0.8, z2 - 0.05)], [0.16, 0.32, 0.34, 0.26], groove=gr(0.13, 2.0), P=S); locks.append(q); hair = smin(hair, q, 0.03)
    mus = c.chain([(0.02, 3.02, -0.50), (0.42, 2.98, -0.26), (1.02, 2.90, -0.14), (1.56, 2.52, -0.14), (1.80, 1.75, -0.24), (1.90, 0.95, -0.24), (2.20, 0.38, -0.02), (2.58, 0.36, 0.22), (2.72, 0.60, 0.26)], [0.13, 0.25, 0.36, 0.43, 0.42, 0.36, 0.28, 0.18, 0.07], groove=gr(0.14, 2.0), P=A3); br = c.chain([(0.38, 5.10, -0.72), (1.0, 5.32, -0.62), (1.75, 5.26, -0.86), (2.45, 4.92, -1.36), (2.85, 4.55, -1.72)], [0.12, 0.20, 0.24, 0.19, 0.07], groove=gr(0.07, 1.6), P=S)
    # 수염 고리: 돌로 깎은 띠
    ring = smax(c.cap((1.86, 1.40, -0.24), (1.90, 0.95, -0.24), 0.53, 0.50, P=A3), np.abs(Y - F(1.18)) - F(0.14), 0.05); ring = ring + F(0.035) * np.exp(-((np.abs(Y - F(1.18)) - F(0.085)) / F(0.02)) ** 2)
    # 귀
    e = c.ell((3.28, 4.28, -2.95), (0.22, 0.62, 0.42), rot(0.1, -0.5, 0), P=S); e = smin(e, c.chain([(3.32, 4.55, -3.0), (3.62, 5.05, -3.2), (3.88, 5.42, -3.42)], [0.28, 0.17, 0.05], P=S), 0.2); e = smax(e, -c.ell((3.50, 4.36, -2.72), (0.16, 0.42, 0.26), rot(0.1, -0.5, 0), P=S), 0.08); d = smin(d, e, 0.12)
    d = smin(d, c.ell((0, 3.1, -5.2), (4.7, 3.9, 2.2)), 0.6)      # 뒤의 산
    base = d
    soft = np.maximum(np.exp(-(((ax - 1.2) / 1.0) ** 2 + ((Y - 4.25) / 0.60) ** 2) ** 2), np.exp(-((X / 0.75) ** 2 + ((Y - 3.7) / 0.9) ** 2) ** 2)); d = c.chisel(d, 0.95, 5, tilt=0.14, crack=0.05, width=0.05, squash=(1.2, 0.8, 1), mask=1 - 0.88 * soft); d = c.chisel(d, 0.34, 6, tilt=0.11, crack=0.0, width=0.03, mask=1 - 0.8 * soft); d = d + c.noise(0.30, 3, 2) * F(0.018)
    # 이마띠: 룬을 새긴 돌 관, 한가운데 루멘석 자리
    top = base.copy(); by = F(5.92) + F(0.14) * np.exp(-(X / 0.55) ** 2); bh = F(0.21) + F(0.17) * np.exp(-(X / 0.40) ** 2); zs = lambda x, y: next((z for z in np.arange(0.5, -4.5, -0.01) if map_coordinates(top, ((np.array([x, y, z]) - c.lo) / c.h)[:, None], order=1)[0] < 0), -2.0); gz = zs(0, 6.08)
    band = smax(smax(smax(top - F(0.17), -(top + F(0.12)), 0.02), np.abs(Y - by) - bh, 0.05), -(Z + F(3.4)), 0.05); band = band + F(0.05) * np.exp(-((np.abs(Y - by) - bh + F(0.065)) / F(0.022)) ** 2); gem = c.ell((0, 6.08, gz + 0.19), (0.16, 0.23, 0.20)); band = smin(band, c.ell((0, 6.08, gz + 0.10), (0.27, 0.35, 0.18)), 0.04); band = smax(band, -gem, 0.03)
    marks = []
    for x in [0.46, 0.76, 1.06, 1.36, 1.66, 1.96]:
        for k in (-1, 1): q = np.array([k * x, 5.92, zs(k * x, 5.92)]); g = np.array([map_coordinates(top, ((q + np.eye(3)[i] * 0.12 - c.lo) / c.h)[:, None], order=1)[0] - map_coordinates(top, ((q - np.eye(3)[i] * 0.12 - c.lo) / c.h)[:, None], order=1)[0] for i in range(3)]); g /= np.linalg.norm(g); marks.append([round(float(v), 3) for v in [*(q + g * 0.182), *g]])
    face = d; hair = hair + c.noise(0.35, 8, 2) * F(0.030); mus = mus + c.noise(0.30, 9, 2) * F(0.022); br = br + c.noise(0.25, 10, 2) * F(0.022); d = smin(smin(smin(face, hair, 0.08), mus, 0.05), br, 0.05); carved = np.minimum(band, ring); d = smax(d, -c.box((0, 1.0, -1.2), (1.21, 1.47, 1.9), 0.12), 0.08); d = smax(d, -(Y + F(0.12)), 0.02)
    at = lambda f, p: map_coordinates(f, ((p - c.lo) / c.h).T, order=1, mode='nearest')
    def tint(P, N, A):
        h = np.minimum(np.minimum(at(hair, P), at(mus, P)), at(br, P)) - at(face, P); w = sst(0.06, -0.06, h)[:, None]; x, y = np.abs(P[:, 0]), P[:, 1]; lidm = np.exp(-(((x - 1.22) / 0.70) ** 2 + ((y - 4.36) / 0.34) ** 2) ** 2)[:, None]; nose = np.exp(-((x / 0.55) ** 2 + ((y - 3.4) / 0.5) ** 2))[:, None]
        K = np.stack([at(q, P) for q in locks + [mus, br]], 1); tone = np.array([1.0, 0.90, 1.04, 0.87, 1.0, 0.90, 0.93, 1.03, 1.10, 1.06])[K.argmin(1)][:, None]; skin = np.array([0.52, 0.47, 0.405]); beard = np.array([0.53, 0.565, 0.53]) * tone; C = skin * (1 - w) + beard * w; C = C + (np.array([0.61, 0.535, 0.45]) - C) * np.clip(lidm * 0.8 + nose * 0.4, 0, 1) * (1 - w); L = (np.clip(at(lash, P), 0, 1) * (1 - w[:, 0]))[:, None]; C = C * (1 - 0.72 * L); a = A[:, None]; return C * (0.30 + 0.70 * a) * (np.array([0.93, 0.98, 1.10]) * (1 - a) + a)
    def moss(P, N, A): x, y = np.abs(P[:, 0]), P[:, 1]; f = np.exp(-(((x - 0.9) / 1.9) ** 2 + ((y - 4.0) / 0.95) ** 2) ** 2); return np.clip(0.50 - 0.50 * f + 0.38 * sst(5.9, 6.4, y) - 0.34 * sst(1.6, 0.5, y), 0, 1)
    def dense(P): x, y = np.abs(P[:, 0]), P[:, 1]; return np.clip(np.exp(-(((x - 1.22) / 0.9) ** 2 + ((y - 4.2) / 0.40) ** 2) ** 2) + 0.40 * sst(-2.6, -1.6, P[:, 2]), 0, 1) * sst(-0.05, 0.1, P[:, 1])
    gold = lambda P, N, A: np.array([0.5, 0.5, 0.5]) * (0.35 + 0.65 * A[:, None])
    return {'giant': finish(c, d, 9000 if FAST else 16000, tint, floor=-0.10, dense=dense, moss=moss), 'crown': finish(c, carved, 2600, gold), 'extra': {'giant': {'runes': marks, 'gem': [0, 6.08, round(float(gz + 0.19), 3)]}}}

def hand():
    """거인의 손: 땅에 얹은 손등과 네 손가락. 원점 = 가운뎃손가락 끝 땅"""
    c = Clay((-1.9, -0.25, -4.3), (2.4, 2.6, 0.45), 0.06 if FAST else 0.032); X, Y, Z = c.P; d = smin(c.ell((0.18, 0.92, -1.75), (0.98, 0.52, 0.92), rot(0.10, 0, 0)), c.chain([(0.30, 1.05, -2.3), (0.55, 1.35, -3.2), (0.8, 1.6, -4.4)], [0.66, 0.74, 0.95], k=0.3), 0.35)
    for i, (x, L) in enumerate([(-0.62, 0.90), (-0.20, 1.0), (0.24, 0.98), (0.66, 0.80)]):
        r = 0.245 - 0.018 * abs(i - 1.3); q = c.chain([(x * 0.92 + 0.10, 1.02, -1.30), (x, 1.06, -0.98 * L + 0.05), (x - 0.02, 0.62, -0.42 * L), (x - 0.05, 0.20, -0.16 * L)], [r * 1.05, r, r * 0.90, r * 0.78], k=0.12); q = smin(q, c.ell((x, 1.12, -0.95 * L + 0.04), (r * 1.12, 0.17, 0.20)), 0.10); q = smin(q, c.ell((x - 0.01, 0.80, -0.55 * L), (r * 1.02, 0.15, 0.17)), 0.08); q = smin(q, c.ell((x - 0.055, 0.215, -0.045 * L), (r * 0.56, 0.17, 0.055), rot(-0.55, 0, 0)), 0.02); d = smin(d, q, 0.10)
    d = smin(d, c.chain([(-0.62, 0.78, -1.85), (-1.12, 0.50, -1.42), (-1.36, 0.26, -0.98), (-1.42, 0.16, -0.72)], [0.30, 0.27, 0.23, 0.17], k=0.12), 0.18); d = c.chisel(d, 0.62, 15, tilt=0.13, crack=0.040, width=0.04, mask=sst(-0.1, -1.6, Z) * F(0.75) + F(0.25)); d = c.chisel(d, 0.24, 16, tilt=0.11, crack=0.0, width=0.02); d = d + c.noise(0.24, 13, 2) * F(0.014); d = smax(d, -(Y + F(0.12)), 0.02)
    def tint(P, N, A): a = A[:, None]; return np.array([0.52, 0.485, 0.43]) * (0.34 + 0.66 * a) * (np.array([0.93, 0.98, 1.10]) * (1 - a) + a)
    return {'hand': finish(c, d, 3000 if FAST else 4500, tint, floor=-0.10)}

def lin(h, k=1.0): return np.array([((v / 255 + 0.055) / 1.055) ** 2.4 if v / 255 > 0.04045 else v / 255 / 12.92 for v in (h >> 16 & 255, h >> 8 & 255, h & 255)]) * 0.5 * k      # 0.5 = 재질 빛깔 그대로

def isle_(seed, R, L, n, hold=None, want=4200, h=0.15, hi=None):
    """하늘에 뜬 섬: 풀 덮인 윗면(y = 0 언저리), 아래로 늘어진 바위. hold(c, d) → [(거리장, 빛깔)] 위에 얹을 것"""
    c = Clay((-R * 1.35, -L * 1.12, -R * 1.2), (R * 1.35, hi or R * 0.95, R * 1.2), h * (1.5 if FAST else 1)); X, Y, Z = c.P; r = np.random.default_rng(seed); wob = c.noise(R * 0.55, seed, 2); rr = np.sqrt((X / 1.22) ** 2 + (Z / 1.0) ** 2) + wob * F(R * 0.13)
    top = F(0.10) * R * np.exp(-(rr / F(R * 0.55)) ** 2) + c.noise(R * 0.4, seed + 3) * F(R * 0.030); d = smax(rr - F(R) * (1 - 0.22 * np.clip(-Y / F(R * 0.45), 0, 1.4) ** 1.2), Y - top, 0.18); d = smax(d, -(Y + F(R * 0.42)), 0.4)
    for i in range(n): a = i * 2.4 + r.uniform(0, 0.8); q = R * 0.66 * np.sqrt((i + 0.3) / n); x, z = np.cos(a) * q * 1.22, np.sin(a) * q; k = (1 - 0.62 * q / R) * r.uniform(0.75, 1.15); d = smin(d, c.chain([(x, -R * 0.16, z), (x * 0.96, -R * 0.36 - L * 0.22 * k, z * 0.96), (x * 0.88 + r.normal() * 0.2, -R * 0.36 - L * 0.62 * k, z * 0.88), (x * 0.82, -R * 0.36 - L * 0.80 * k, z * 0.82)], [R * 0.40 * k, R * 0.31 * k, R * 0.13 * k, 0.05], k=0.3, sub=2, near=1.2), 0.35)
    d = c.chisel(d, R * 0.24, seed + 5, tilt=0.20, crack=0.12, width=1.6 * c.h, band=0.6, squash=(1, 1.7, 1), mask=sst(-0.1, -0.7, Y)); d = c.chisel(d, R * 0.12, seed + 6, tilt=0.12, crack=0.0, band=0.5, squash=(1, 1.5, 1), mask=sst(0.0, -0.5, Y)); land = d; parts = [(smax(e, -(Y + F(0.45)), 0.05), q) for e, q in (hold(c, top) if hold else [])]; at = lambda f, p: map_coordinates(f, ((p - c.lo) / c.h).T, order=1, mode='nearest')
    up = np.min([e for e, _ in parts], 0); d = np.minimum(land, up)
    def tint(P, N, A):
        K = np.stack([at(land, P)] + [at(e, P) for e, _ in parts], 1).argmin(1); y = P[:, 1] / L; an = np.arctan2(P[:, 2], P[:, 0]); g = sst(-0.10, 0.02, P[:, 1] + R * 0.055 + R * 0.035 * np.sin(an * 11 + np.sin(an * 5) * 2))[:, None]; rock = lin(0xa89a8c) + (lin(0x6f6a78) - lin(0xa89a8c)) * np.clip(-y * 1.25, 0, 1)[:, None]; C = rock * (1 - g) + (lin(0x74983c) + (lin(0x95b04e) - lin(0x74983c)) * (np.sin(P[:, 0] * 1.7) * np.sin(P[:, 2] * 2.1) * 0.5 + 0.5)[:, None]) * g
        for i, (_, q) in enumerate(parts): m = K == i + 1; C[m] = q(P[m], N[m]) if callable(q) else q
        a = A[:, None]; return C * (0.42 + 0.58 * a) * (np.array([0.90, 0.96, 1.12]) * (1 - a) + a)
    ao = ((0.4, 1.0), (1.0, 0.8), (2.4, 0.6)); return join([finish(c, land, want[0], tint, ao=ao, occ=d, dense=lambda P: sst(-R * 0.16, -R * 0.08, P[:, 1]) * sst(R * 0.55, R * 0.75, np.hypot(P[:, 0] / 1.22, P[:, 2]))), finish(c, up, want[1], tint, ao=ao, occ=d)])      # 바위와 그 위의 것은 따로 줄인다 (같이 줄이면 바위 금에 삼각형을 다 빼앗긴다)

def tree_(c, x, y, z, s, seed, kind=0):
    r = np.random.default_rng(seed); t = c.cap((x, y - 0.2, z), (x + 0.1 * s, y + 0.9 * s, z), 0.13 * s, 0.09 * s)
    if kind: e = None; \
        [e := (q if e is None else np.minimum(e, q)) for q in [smax(np.sqrt((c.X - F(x)) ** 2 + (c.Z - F(z)) ** 2) - (F(y + (1.4 + i * 0.75) * s) - c.Y) * F(0.42 - i * 0.03), F(y + (0.45 + i * 0.62) * s) - c.Y, 0.05) * F(0.9) for i in range(3)]]
    else: e = None; \
        [e := (q if e is None else smin(e, q, 0.12 * s)) for q in [c.ell((x + np.cos(i * 2.1) * 0.42 * s * (i > 0), y + (1.45 + (i == 0) * 0.35 + r.uniform(-0.15, 0.15)) * s, z + np.sin(i * 2.1) * 0.42 * s * (i > 0)), (0.62 * s, 0.52 * s, 0.62 * s)) for i in range(4)]]; e = e + c.noise(0.35 * s, seed, 1) * F(0.10 * s)
    a, b = (lin(0x4f7a3a), lin(0x7ea24a)) if kind else (lin(0x4f7f34), lin(0x86a94a)); return [(t, lin(0x7a5a3e)), (e, lambda P, N: a + (b - a) * np.clip(N[:, 1:2] * 0.6 + 0.4, 0, 1))]

def isles():
    """떠 있는 섬 셋: 옛 탑이 선 큰 섬, 나무 한 그루 섬, 돌문이 남은 섬"""
    def big(c, top):
        o = []; X, Y, Z = c.P; tw = smax(np.sqrt((X - F(1.7)) ** 2 + (Z + F(0.6)) ** 2) - (F(1.02) - np.clip(Y, 0, 9) * F(0.045)), Y - F(5.0), 0.05); tw = np.minimum(tw, smax(np.sqrt((X - F(1.7)) ** 2 + (Z + F(0.6)) ** 2) - F(1.12), np.abs(Y - F(4.75)) - F(0.36), 0.05)); tw = smax(tw, -c.box((1.7, 0.75, 0.4), (0.34, 0.75, 0.7), 0.1), 0.05)
        for y, a in ((2.2, 0.4), (3.3, 2.0), (4.75, 0.6), (4.75, 2.2), (4.75, 3.8)): tw = smax(tw, -c.ell((1.7 + np.cos(a) * 1.0, y, -0.6 + np.sin(a) * 1.0), (0.24, 0.36, 0.34)), 0.03)
        o.append((tw, lin(0xd8c8a8))); e = smax(np.sqrt((X - F(1.7)) ** 2 + (Z + F(0.6)) ** 2) - np.maximum(F(8.6) - Y, 0) ** 1.18 * F(0.36), F(5.0) - Y, 0.04) * F(0.8); o.append((e, lin(0x3f6aa8))); o.append((c.ell((1.7, 8.62, -0.6), (0.16, 0.24, 0.16)), lin(0xe8b84a)))
        w = smax(c.box((-1.6, 0.9, 0.2), (1.25, 0.95, 0.95), 0.05), -(Y + 9), 0.1); o.append((w, lin(0xe2d4b4))); a = np.abs(Z - F(0.2)); o.append((smax(smax(a * F(0.78) + (Y - F(3.35)) * F(0.62), np.abs(X + F(1.6)) - F(1.5), 0.04), F(1.7) - Y, 0.04), lin(0xc05a3c)))
        for x, z, s, k in ((-4.6, 1.4, 1.3, 0), (4.6, 1.2, 1.2, 0), (4.2, -2.6, 1.4, 1), (-3.8, -2.6, 1.5, 1), (0.0, 3.6, 1.0, 0), (-5.6, -0.6, 1.1, 1), (5.9, -0.8, 1.0, 1)): o += tree_(c, x, 0.1, z, s, int(abs(x * 10 + z)), k)
        return o
    def lone(c, top): o = tree_(c, 0.2, 0.25, 0, 2.3, 5, 0); return o + tree_(c, -2.0, 0.05, 0.8, 0.8, 7, 1) + [(c.box((1.7, 0.2, 0.9), (0.4, 0.45, 0.35), 0.1), lin(0xb0a698))]
    def gate(c, top):
        X, Y, Z = c.P; u = np.sqrt(X ** 2 + (Y - F(1.9)) ** 2); a = smax(np.abs(u - F(1.35)) - F(0.30), np.abs(Z) - F(0.42), 0.06); a = np.where(Y > 1.9, a, smax(np.abs(np.abs(X) - F(1.35)) - F(0.30), np.abs(Z) - F(0.42), 0.06)); a = smax(a, -c.ell((1.35, 3.5, 0), (1.1, 0.75, 1.0)), 0.05); a = c.chisel(a, 0.6, 41, tilt=0.10, crack=0.05, width=0.05, band=0.4); o = [(a, lin(0xcabfae))]
        for x, z, s, k in ((-2.7, 0.6, 1.0, 1), (2.6, -0.7, 0.9, 0)): o += tree_(c, x, 0.05, z, s, int(x * 10 + 40), k)
        return o
    return {'isle0': isle_(3, 7.2, 10.5, 9, big, (3200, 4600), 0.15, 9.4), 'isle1': isle_(8, 3.2, 5.6, 6, lone, (1500, 1300), 0.10, 5.6), 'isle2': isle_(12, 3.8, 6.0, 6, gate, (1700, 1700), 0.10, 4.2)}

def dragon():
    """나는 용: 날개를 편 몸. 앞 = +z, 어깨가 원점. 날갯짓은 셰이더가 |x|로 휜다"""
    c = Clay((-2.75, -0.62, -2.6), (2.75, 0.85, 1.75), 0.055 if FAST else 0.030); X, Y, Z = c.P; ax = np.sqrt(X * X + F(0.0001)); S = (ax, Y, Z); d = c.chain([(0, 0.02, 0.35), (0, 0.0, 0.0), (0, -0.04, -0.45), (0, 0.0, -0.85)], [0.20, 0.27, 0.25, 0.15], k=0.15); d = smin(d, c.chain([(0, 0.05, 0.30), (0, 0.17, 0.62), (0, 0.27, 0.92), (0, 0.26, 1.15)], [0.18, 0.125, 0.10, 0.10], k=0.08), 0.10); tail = c.chain([(0, 0.0, -0.75), (0, 0.04, -1.25), (0, 0.02, -1.75), (0, 0.06, -2.25)], [0.155, 0.095, 0.055, 0.02], k=0.06); d = smin(d, tail, 0.08); d = np.minimum(d, smax(smax(np.abs(Y - F(0.06)) - F(0.022), np.abs(X) - F(0.24) + np.abs(Z + F(2.18)) * F(0.85), 0.01), -(Z + F(2.52)), 0.01))
    hd = smin(c.ell((0, 0.29, 1.24), (0.125, 0.105, 0.17)), c.ell((0, 0.245, 1.44), (0.078, 0.062, 0.17)), 0.06); hd = smin(hd, c.ell((0.072, 0.355, 1.27), (0.045, 0.034, 0.07), P=S), 0.03); d = smin(d, hd, 0.05); horn = c.chain([(0.065, 0.36, 1.18), (0.10, 0.45, 1.05), (0.11, 0.50, 0.88)], [0.034, 0.024, 0.008], P=S, k=0.02)
    for z in np.arange(-1.9, 0.95, 0.19): y0 = 0.24 if -0.5 < z < 0.3 else 0.02 + 0.24 * max(0, 1 - abs(z + 0.1) / 1.4) if z < 0.3 else 0.22 + 0.17 * (z - 0.3) / 0.6; horn = np.minimum(horn, c.cap((0, y0 - 0.03, z), (0, y0 + 0.085, z - 0.07), 0.036, 0.006))
    leg = smin(c.chain([(0.17, -0.08, -0.58), (0.24, -0.20, -0.86), (0.20, -0.27, -1.18), (0.19, -0.30, -1.32)], [0.125, 0.085, 0.045, 0.035], P=S, k=0.05), c.chain([(0.17, -0.10, 0.20), (0.24, -0.24, 0.06), (0.21, -0.30, -0.18)], [0.09, 0.055, 0.035], P=S, k=0.05), 0.02); d = smin(d, leg, 0.06)
    arm = [(0.14, 0.12, 0.10), (0.78, 0.36, 0.26), (1.35, 0.30, 0.42)]; W = arm[-1]; tips = [(2.62, 0.16, 0.02), (2.25, 0.12, -0.92), (1.62, 0.10, -1.32), (0.92, 0.10, -1.28)]; bone = c.chain(arm, [0.085, 0.058, 0.048], P=S, k=0.04)
    for t in tips: bone = smin(bone, c.chain([W, tuple(W[i] * 0.45 + t[i] * 0.55 + (0.06 if i == 1 else 0) for i in range(3)), t], [0.036, 0.024, 0.010], P=S, k=0.02), 0.02)
    poly = [(0.10, 0.12), (0.78, 0.28), (1.35, 0.44), (2.0, 0.34), (2.62, 0.02), (2.36, -0.40), (2.25, -0.92), (1.90, -0.98), (1.62, -1.32), (1.26, -1.16), (0.92, -1.28), (0.62, -0.95), (0.12, -0.72)]; q = None; ins = np.zeros(c.n, bool)
    for i in range(len(poly)):
        (x0, z0), (x1, z1) = poly[i], poly[(i + 1) % len(poly)]; ex, ez = x1 - x0, z1 - z0; t = np.clip(((ax - F(x0)) * F(ex) + (Z - F(z0)) * F(ez)) / F(ex * ex + ez * ez), 0, 1); e = (ax - F(x0) - t * F(ex)) ** 2 + (Z - F(z0) - t * F(ez)) ** 2; q = e if q is None else np.minimum(q, e); cr = ((Z > z0) != (Z > z1)) & (ax < (x1 - x0) * (Z - z0) / ((z1 - z0) or 1e-9) + x0); ins ^= cr
    q = np.sqrt(q) * np.where(ins, F(-1), F(1)); ys = F(0.12) + F(0.24) * np.sin(np.clip(ax / F(1.35), 0, 1) * F(1.9)) * F(1.0) - F(0.13) * np.clip((ax - 1.2) / 1.4, 0, 1) - F(0.05) * np.cos(np.clip(-Z, 0, 1.4) * 2.2) * 0; web = smax(np.abs(Y - ys + np.clip(-Z, 0, 1.4) * F(0.10)) - F(0.026 if not FAST else 0.045), q, 0.02); d0 = np.minimum(d, bone); al = np.minimum(np.minimum(d0, web), horn); at = lambda f, p: map_coordinates(f, ((p - c.lo) / c.h).T, order=1, mode='nearest')
    def tint(P, N, A):
        K = np.stack([at(d0, P), at(web, P), at(horn, P)], 1).argmin(1); b = np.clip(-N[:, 1:2] * 1.2, 0, 1); C = lin(0xb0402c) * (1 - b) + lin(0xf2d49a) * b; r = np.hypot(np.abs(P[:, 0]) - 1.35, P[:, 2] - 0.42)[:, None]; m = K == 1; C[m] = (lin(0xc8502e) + (lin(0xf4bc62) - lin(0xc8502e)) * np.clip(r / 1.4, 0, 1))[m]; C[K == 2] = lin(0xf2e6c8); return C * (0.5 + 0.5 * A[:, None])
    return {'dragon': finish(c, al, 5200, tint, ao=((0.06, 1.0), (0.15, 0.8)))}

if __name__ == '__main__':
    import time
    names = [a for a in sys.argv[1:] if not a.startswith('-')]
    for n in names: os.makedirs(OUT, exist_ok=True); pack(os.path.join(OUT, n + '.bin'), globals()[n]())
