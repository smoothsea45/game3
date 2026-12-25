"""젤다·원신 결의 얼굴: MakeHuman 몸의 정점 번호·뼈 가중치는 그대로 두고, 머리를 설계한 모양(옆모습·앞모습 곡선)으로 옮긴다 (numpy·scipy).
설계 자 = 눈높이가 y 0, 밀리미터 (x 옆, y 위, z 앞), 머리를 키우기 전 크기. 사람마다 다른 것은 D(설계표)뿐이다."""
import functools, collections, math, numpy as np
from scipy.interpolate import PchipInterpolator, RBFInterpolator
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
import mh

NB = 13380; MM = 1e-3
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def nrm(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
def gauss(x, y, sx, sy): return np.exp(-((x / sx) ** 2 + (y / sy) ** 2))

@functools.lru_cache(None)
def topo():
    """몸 그물의 이웃·모서리"""
    F = [f for g, f, _ in mh.base()[2] if g == 'body']; adj = collections.defaultdict(set); ef = collections.defaultdict(set)
    for k, f in enumerate(F):
        for i, a in enumerate(f): b = f[(i + 1) % len(f)]; adj[a].add(b); adj[b].add(a); ef[frozenset((a, b))].add(k)
    return F, adj, ef

@functools.lru_cache(None)
def lids():
    """눈 둘레 고리: G[k] = 정점 28개 (k 0 눈꺼풀 테, + 바깥, - 눈구멍 속). 안쪽 눈꼬리에서 시작해 위꺼풀 → 바깥 눈꼬리 → 아래꺼풀 차례. (왼눈, 오른눈)"""
    F, adj, ef = topo(); v0 = mh.human(male=1, age=.5, asian=.55); L = [7773, 7775]
    while True:      # 네모 그물에서 곧게 나아가면 고리가 된다
        a, b = L[-2:]; fa = ef[frozenset((a, b))]; c = [c for c in adj[b] if c != a and not (ef[frozenset((b, c))] & fa)][0]
        if c == L[0]: break
        L.append(c)
    i = int(np.argmin(v0[L][:, 0])); L = L[i:] + L[:i]
    if v0[L[7]][1] < v0[L[-7]][1]: L = [L[0]] + L[:0:-1]
    rows = {0: L}
    for d in (1, -1):
        a, p = L, None
        for k in range(1, 12):
            q = []
            for i, x in enumerate(a):
                if p is None: c = sorted((b for b in adj[x] if b not in a), key=lambda b: v0[b][2]); q.append(c[-1] if d > 0 else c[0])
                else:
                    fa = ef[frozenset((p[i], x))]; c = [b for b in adj[x] if b != p[i] and not (ef[frozenset((x, b))] & fa)]
                    if len(adj[x]) != 4 or len(c) != 1: q = None; break
                    q.append(c[0])
            if q is None or len(set(q)) < len(q): break
            rows[d * k] = q; p, a = a, q
    G = {k: np.array(r) for k, r in rows.items()}; T = cKDTree(v0[:NB] * np.array([-1, 1, 1])); return G, {k: T.query(v0[r])[1] for k, r in G.items()}

@functools.lru_cache(None)
def ears():
    """귀 정점 무게 0~1 (왼, 오른)"""
    out = []
    for s in 'lr': i, d = mh.target(f'ears/{s}-ear-trans-up'); w = np.zeros(NB); k = i < NB; w[i[k]] = np.linalg.norm(d[k], axis=1) / .2; out.append(np.clip(w, 0, 1))
    return out

BASE = dict(
    C=(0, -12, 45),
    # 옆모습 (z, y): 코·입술을 뺀 이마~턱 / 뒤통수, 앞에서 본 옆폭 (x, y)
    front=[(112, -108), (128, -109), (141, -103), (146.5, -90), (149, -72), (151, -52), (152.5, -30), (153.5, -5), (156, 18), (155, 46), (146, 79), (126, 105), (95, 122), (45, 130)],
    back=[(45, 130), (8, 125), (-22, 110), (-46, 80), (-58, 40), (-58, 6), (-50, -25), (-34, -52), (-10, -80), (20, -104)],
    side=[(0, 130), (36, 119), (56, 100), (69, 75), (75.5, 45), (76, 15), (74.5, -10), (70, -35), (61, -55), (50, -71), (36, -87), (19, -101)],
    nf=[(-70, 1.9), (-50, 1.85), (-35, 2.0), (-20, 2.15), (0, 2.25), (20, 2.2), (45, 2.05), (90, 2.0)], nb=[(-90, 2.0), (90, 2.0)],      # 앞·뒤 가로 단면의 네모난 정도 (고도각, 지수)
    eye=dict(x=33.5, y=0, a=17.5, up=11.0, lo=8.0, inn=-1.8, out=1.4, pu=.46, pl=.56, nu=2.3, nl=2.1, inset=3.0),
    socket=(3.2, 20, 13), cheek=(2.0, 46, -36, 15, 14),
    nose=dict(tip=-36, root=4, h=13.5, h0=1.2, w0=4.6, w1=7.2, drop=8, wing=1.8, wx=7.8, p=1.45),
    mouth=dict(y=-62, a=17, up=4.6, lo=5.6, corner=.6, muzzle=1, lip=1), chin=-97, brow=(35, 24), ear=(-14, 42, .95, 6), res=.12, smooth=1.0, scale=1.13, neck=.86)

def curve(P, C, ix):
    """점들(옆자리, y) → 고도각에 대한 반지름"""
    p = np.array(P, float) * MM; h = np.abs(p[:, 0] - C[ix]) if ix == 2 else np.abs(p[:, 0]); y = p[:, 1] - C[1]; f = np.arctan2(y, h); r = np.hypot(y, h); o = np.argsort(f); f, r = f[o], r[o]; k = np.r_[True, np.diff(f) > 1e-4]
    return PchipInterpolator(f[k], r[k], extrapolate=False), f[k][0], f[k][-1], r[k][0], r[k][-1]

class Shape:
    """설계한 머리 겉면: 가운데 C에서 어느 쪽으로든 반지름 R, 앞에서 본 자리의 깊이 z"""
    def __init__(s, D):
        s.D = D; s.C = np.array(D['C'], float) * MM; s.f, s.b, s.q = [curve(D[k], s.C, i) for k, i in (('front', 2), ('back', 2), ('side', 0))]; s.nf = PchipInterpolator(*np.array(D['nf'], float).T); s.nb = PchipInterpolator(*np.array(D['nb'], float).T)
    def ev(s, c, f): g, a, b, ra, rb = c; return np.where(f < a, ra, np.where(f > b, rb, g(np.clip(f, a, b))))
    def R(s, d):
        f = np.arcsin(np.clip(d[..., 1], -1, 1)); cf = np.maximum(np.cos(f), 1e-6); sx = np.abs(d[..., 0]) / cf; cz = d[..., 2] / cf; Q = s.ev(s.q, f); k = sm(-.35, .35, cz); P = s.ev(s.f, f) * k + s.ev(s.b, f) * (1 - k); g = np.degrees(f); n = s.nf(np.clip(g, -70, 90)) * k + s.nb(np.clip(g, -90, 90)) * (1 - k)
        return ((sx / Q) ** n + (np.abs(cz) / P) ** n + 1e-30) ** (-1 / n)
    def on(s, p): d = nrm(p - s.C); return s.C + d * s.R(d)[..., None]
    def base(s, x, y):
        """앞에서 본 (x, y) mm → 바탕 겉면 z mm"""
        x, y = np.broadcast_arrays(np.asarray(x, float) * MM, np.asarray(y, float) * MM); lo = np.full(x.shape, s.C[2] - .02); hi = np.full(x.shape, .25)
        for _ in range(40): m = (lo + hi) / 2; p = np.stack([x, y, m], -1) - s.C; r = np.linalg.norm(p, axis=-1); q = r < s.R(p / np.maximum(r, 1e-9)[..., None]); lo = np.where(q, m, lo); hi = np.where(q, hi, m)
        return (lo + hi) / 2 / MM
    def relief(s, x, y):
        """바탕 위로 돋우는 것(mm): 눈두덩 패임·볼·코·입술"""
        D = s.D; x = np.asarray(x, float); y = np.asarray(y, float); a = np.abs(x); E = D['eye']; o = np.zeros(np.broadcast(a, y).shape); d, sx, sy = D['socket']; o = o - d * np.exp(-(((a - E['x'] - 1.5) / sx) ** 2 + ((y - E['y'] - 1) / sy) ** 2) ** 1.3); k = D['cheek']; o = o + k[0] * gauss(a - k[1], y - k[2], k[3], k[4])
        n = D['nose']; t = (n['root'] - y) / (n['root'] - n['tip']); tt = np.clip(t, 0, 1); h = (n['h0'] + (n['h'] - n['h0']) * tt ** n['p'] + n.get('hump', 0) * np.exp(-((tt - .45) / .22) ** 2)) * np.exp(-np.maximum(0, -t) * 3.2); dn = np.clip((n['tip'] - y) / n['drop'], 0, 1); h = h * np.where(y < n['tip'], np.sqrt(np.clip(1 - dn ** 2, 0, 1)), 1); w = n['w0'] + (n['w1'] - n['w0']) * tt ** 1.2; o = o + h * np.exp(-(a / w) ** 2)
        o = o + n['wing'] * gauss(a - n['wx'], y - n['tip'] + 3, .46 * n['wx'], 4.2)
        m = D['mouth']; lx = np.clip(1 - (a / (m['a'] * 1.15)) ** 2, 0, 1); yy = y - s.lipy(a); o = o + 1.8 * np.exp(-(yy / 9) ** 2) * np.sqrt(lx) * m['muzzle']; o = o + lx ** .6 * (1.0 * np.exp(-((yy - 2.6) / 1.9) ** 2) + 1.5 * np.exp(-((yy + 3.0) / 2.4) ** 2) - .9 * np.exp(-(yy / 1.0) ** 2)) * m['lip']
        return o
    def lipy(s, a): m = s.D['mouth']; return m['y'] + m['corner'] * np.clip(np.abs(a) / m['a'], 0, 1.3) ** 2
    def z(s, x, y): return s.base(x, y) + s.relief(x, y)
    # 눈꺼풀 선
    def lid(s, t, up):
        E = s.D['eye']; p, n = (E['pu'], E['nu']) if up else (E['pl'], E['nl']); g = np.where(t < p, .5 * t / p, .5 + .5 * (t - p) / (1 - p)); return E['inn'] + (E['out'] - E['inn']) * t + (E['up'] if up else -E['lo']) * (1 - np.abs(2 * g - 1) ** n)
    def lidxy(s, u, up):
        """길이로 고르게 나눈 자리 u(0 안쪽 눈꼬리 ~ 1 바깥) → (x, y) mm"""
        E = s.D['eye']; t = (1 - np.cos(np.linspace(0, np.pi, 400))) / 2; x = E['x'] - E['a'] + 2 * E['a'] * t; y = E['y'] + s.lid(t, up); l = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]; l /= l[-1]; return np.interp(u, l, x), np.interp(u, l, y)
    def rim(s, n=14):
        """눈 테두리 2n점(고리와 같은 차례)과 바깥 방향"""
        u = np.arange(n) / n; a = s.lidxy(u, True); b = s.lidxy(1 - u, False); X, Y = np.r_[a[0], b[0]], np.r_[a[1], b[1]]; tx, ty = np.roll(X, -1) - np.roll(X, 1), np.roll(Y, -1) - np.roll(Y, 1); l = np.hypot(tx, ty) + 1e-9; c = np.minimum(np.arange(2 * n) % n, n - np.arange(2 * n) % n); l = l / (1 - .5 * np.exp(-c ** 2 / 3.)); return X, Y, -ty / l, tx / l      # 눈꼬리에서는 고리를 촘촘히
    def off(s, u, up, d):
        """눈꺼풀 선에서 바깥으로 d mm 나간 자리"""
        e = 1e-3; x, y = s.lidxy(u, up); a, b = s.lidxy(np.clip(u - e, 0, 1), up), s.lidxy(np.clip(u + e, 0, 1), up); tx, ty = b[0] - a[0], b[1] - a[1]; l = np.hypot(tx, ty) + 1e-12; k = 1 if up else -1; return x - k * ty / l * d, y + k * tx / l * d

def cotan(p, T):
    """그물의 생김새를 지키는 이웃 평균(코탄젠트 무게)"""
    I, J, W = [], [], []
    for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)): u, v = p[T[:, b]] - p[T[:, a]], p[T[:, c]] - p[T[:, a]]; k = (u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-9); I += [T[:, b], T[:, c]]; J += [T[:, c], T[:, b]]; W += [k, k]
    n = len(p); M = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr(); M.data = np.clip(M.data, .02, 20); return diags(1 / np.maximum(np.asarray(M.sum(1)).ravel(), 1e-9)) @ M

def harmonics(p, use, C, L=11):
    """귀·코·입술·눈을 뺀 매끈한 바탕을 둥근함수로 맞춘다: 방향 → 반지름"""
    from scipy.special import sph_harm_y
    def Y(d): th = np.arccos(np.clip(d[:, 1], -1, 1)); ph = np.arctan2(d[:, 0], d[:, 2]); return np.stack([np.real(sph_harm_y(l, m, th, ph)) for l in range(L + 1) for m in range(l + 1)], 1)
    q = p - C; r = np.linalg.norm(q, axis=1); A = Y((q / r[:, None])[use]); reg = np.concatenate([[2e-6 * (l * (l + 1)) ** 2] * (l + 1) for l in range(L + 1)]); k = np.linalg.solve(A.T @ A + np.diag(reg), A.T @ r[use]); return lambda d: Y(d) @ k

def seen(p, tri, C):
    """바깥에서 가운데로 쏜 빛에 처음 맞는 정점 (콧구멍·입속·눈구멍 속은 빠진다)"""
    import bpy
    from mathutils.bvhtree import BVHTree
    T = BVHTree.FromPolygons(p.tolist(), tri.tolist()); out = np.zeros(len(p), bool)
    for i, q in enumerate(p): d = q - C; r = np.linalg.norm(d); d = d / r; h = T.ray_cast(tuple(C + d * .35), tuple(-d), .5); out[i] = h[0] is not None and .35 - h[3] < r + .0012
    return out

@functools.lru_cache(None)
def ref():
    """본보기 머리(보통 어른, 눈높이 0): 키·나이·남녀가 달라도 얼굴 자리는 늘 이 머리에서 찾고, 목 아래에서 제 몸에 잇는다"""
    v = mh.human(male=1, age=.5, asian=.55); return v[:NB] - np.array([0, mh.joints(v)['l-eye'][1], 0]), mh.joints(v)['l-eye'][0]

RING = {0: 0, 1: .55, 2: 1.7, 3: 3.5}      # 눈꺼풀 고리가 눈 테두리에서 나간 거리 mm
class Face:
    """raw(MakeHuman 자리, 미터)의 머리를 설계 D로 옮긴다 → s.raw"""
    def __init__(s, D, raw):
        D = {**BASE, **D}; s.D = D; s.S = S = Shape(D); j = mh.joints(raw); s.O = np.array([0, j['l-eye'][1], 0]); neck = j['neck'][1] - s.O[1]; s.piv = np.array([0, -.100, .030]); k = D['scale']; s.G = lids(); p0 = raw[:NB] - s.O
        zone = (p0[:, 1] > neck - .035) & (np.abs(p0[:, 0]) < .125); s.idx = idx = np.where(zone)[0]; s.loc = loc = np.full(NB, -1); loc[idx] = np.arange(len(idx)); F, adj, _ = topo(); s.tri = T = np.array([t for f in F if zone[f].all() for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3])) if len(f) == 4]); s.P0 = P0 = p0[idx]; s.P = P = ref()[0][idx] if D.get('norm', True) else P0; C0 = np.array([0, -.018, .045]); vis = seen(P, loc[T], C0)
        ew = [e[idx] for e in ears()]; ear = (ew[0] > .5) | (ew[1] > .5); earz = ear | (ew[0] > .02) & (np.abs(P[:, 0]) > .066) | (ew[1] > .02) & (np.abs(P[:, 0]) > .066); q = P - C0; r = np.linalg.norm(q, axis=1); d = q / r[:, None]
        good = vis & ((P[:, 1] > -.118) | ((P[:, 1] > -.125) & (P[:, 2] > .12))) & (P[:, 1] > (-.055 - .062 * sm(.0, .14, P[:, 2]))); feat = ((np.abs(P[:, 0]) < .021) & (P[:, 1] < .002) & (P[:, 1] > -.056) & (P[:, 2] > .145)) | ((np.abs(P[:, 0]) < .026) & (P[:, 1] < -.062) & (P[:, 1] > -.092) & (P[:, 2] > .13)); eyz = np.zeros(len(idx), bool)
        for Gr in s.G:
            for q_ in Gr: a = loc[Gr[q_]]; eyz[a[a >= 0]] |= q_ <= 3
        R0 = harmonics(P, good & ~earz & ~feat & ~eyz, C0); b = C0 + d * R0(d)[:, None]; res = r - R0(d)
        # 겉면을 따라 자리 옮기기: 표식 → 설계 자리
        E, M, N = D['eye'], D['mouth'], D['nose']; A, B = [], []
        def an(o, t):
            o = np.array(o, float) * MM
            if len(o) > 2: e = nrm(o - C0); a = C0 + e * R0(e[None])[0]
            else: i = np.argmin((P[:, 0] - o[0]) ** 2 + (P[:, 1] - o[1]) ** 2 + 1e3 * (P[:, 2] < .03)); a = b[i] + np.array([o[0] - P[i, 0], o[1] - P[i, 1], 0])
            A.append(a); B.append(S.on(np.array(t, float) * MM) if len(t) > 2 else np.array([t[0], t[1], S.base(t[0], t[1])]) * MM)
        for sx in (1, -1):
            an((sx * 22.5, -74.5), (sx * M['a'], M['y'] + M['corner'])); an((sx * 18, -46), (sx * N['wx'] * 1.35, N['tip'] - 4)); an((sx * 35, 19), (sx * D['brow'][0], D['brow'][1])); an((sx * 60, -60, 60), (sx * 60, -58, 60)); an((sx * 74, 40, 40), (sx * 75, 44, 40)); an((sx * 50, 60, 120), (sx * 50, 64, 120))
        for y0, y1 in ((-73.5, M['y']), (-66, M['y'] + M['up']), (-85.5, M['y'] - M['lo']), (-40, N['tip']), (-51.3, N['tip'] - N['drop']), (0, 1), (-105, D['chin']), (45, 48), (18, 20)): an((0, y0), (0, y1))
        for o in ((0, 113, 38), (0, 40, -56), (0, -20, -45), (0, 90, 120)): an(o, (o[0], o[1] * (1.1 if o[1] > 0 else 1), o[2]))
        X, Y, nx, ny = s.rim = S.rim()
        for sx, Gr in ((1, s.G[0]), (-1, s.G[1])):
            for i in range(0, 28, 2): A.append(b[loc[Gr[3][i]]]); x, y = X[i] + nx[i] * 3.5, Y[i] + ny[i] * 3.5; B.append(np.array([sx * x, y, S.base(x, y)]) * MM)
        A, B = np.array(A), np.array(B); nb = b + RBFInterpolator(A, B - A, kernel='thin_plate_spline', smoothing=1e-7, degree=1)(b); base = S.on(nb)
        ij = np.array([(loc[a], loc[c]) for a in idx for c in adj[a] if loc[c] >= 0]); n = len(idx); Wm = coo_matrix((np.ones(len(ij)), (ij[:, 0], ij[:, 1])), (n, n)).tocsr(); Av = diags(1 / np.asarray(Wm.sum(1)).ravel()) @ Wm; lz = vis & (np.abs(P[:, 0]) < .027) & (P[:, 1] < -.062) & (P[:, 1] > -.090) & (P[:, 2] > .13); rg = np.zeros(n, bool)
        for sx, Gr in ((1, s.G[0]), (-1, s.G[1])):       # 눈꺼풀 고리는 제자리에 두고 둘레 그물을 고르게 편다 (눈을 키우며 볼이 접히지 않게)
            for k_ in range(-9, 4): i = loc[Gr[k_]]; rg[i] = True; q_ = max(k_, 0); x, y = X + nx * RING[q_], Y + ny * RING[q_]; base[i] = np.stack([sx * x, y, S.base(x, y)], 1) * MM
        Cw = cotan(b, loc[T]); ex = ref()[1] if D.get('norm', True) else mh.joints(raw)['l-eye'][0]; good |= (np.hypot(np.abs(P[:, 0]) - ex, P[:, 1]) < .030) & (P[:, 2] > .135) & ~rg; free = good & ~rg & ~lz & ~ear
        for i in range(400): a = Cw @ base; base[free] = base[free] * .3 + a[free] * .7; base = S.on(base) if i % 4 == 3 else base
        T_ = base + nrm(base - S.C) * (res * D['res'])[:, None]; T_[:, 2] += S.relief(base[:, 0] / MM, base[:, 1] / MM) * MM * sm(.02, .07, base[:, 2] - .045)
        # 보이는 살갗은 설계한 자리로, 나머지(콧구멍·입속·귀 뒤·목)는 매끈하게 따라오게 푼다
        w = np.zeros(n); U = np.zeros((n, 3)); g2 = good & ~ear; w[g2] = 1; U[g2] = (s.grow(T_) - P)[g2]; w[lz] = .6; inn = ~vis & (np.abs(P[:, 0]) < .052) & (P[:, 1] < -.045) & (P[:, 1] > -.135) & (P[:, 2] > .04)
        m0, m1 = np.array([0, -.0745, .128]), np.array([0, M['y'], S.base(0, M['y']) - 24]) * MM; mk = np.array([M['a'] / 22.5 * .9, .5, .62]); w[inn] = .5; U[inn] = (s.grow(m1 + (P - m0) * mk) - P)[inn]
        for e, sx in zip(ew, (1, -1)):       # 귀: 모양 그대로 옮기고 돌린다
            y, z, es, wing = D['ear']; c = P[e > .9]; c0 = c[np.abs(c[:, 0]) < np.quantile(np.abs(c[:, 0]), .25)].mean(0); a = math.radians(wing) * sx; Rm = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); d_ = nrm(np.array([sx * .07, y * MM, z * MM]) - S.C)
            for _ in range(8): c1 = S.C + d_ * S.R(d_[None])[0]; d_ = nrm(np.array([c1[0], y * MM, z * MM]) - S.C)
            q = e > .9; w[q] = 3; U[q] = (s.grow(c1 - np.array([sx * .0015, 0, 0]) + (P[q] - c0) @ Rm.T * es) - P[q])
        low = P0[:, 1] < neck - .020; w[low] = 6; U[low] = (P0 - P)[low]; nk = (P[:, 1] < -.128) & ~low & (np.abs(P[:, 0]) < .075); c = np.array([0, 0, .012]); t = sm(neck - .015, neck + .015, P0[:, 1])[:, None] * (1 - D['neck']); w[nk] = .12; U[nk] = (P0 - P + (c - P0) * np.array([1, 0, 1]) * t)[nk]
        L = identity(n) - Av; s.w, s.U, s.L = w, U, .35 * D['smooth'] * (L.T @ L) + 1e-7 * identity(n); s.lidfit(w, U, 0); s.lu = splu((diags(w) + s.L).tocsc()); s.X = s.solve(U)
        s.raw = raw.copy(); s.raw[idx] = P + s.X + s.O; s.helpers(raw); s.eye = s.world(np.array([[sx * E['x'], E['y'], S.z(E['x'], E['y']) - 12] for sx in (1, -1)]))
    def grow(s, p): return s.piv + (p - s.piv) * s.D['scale']
    def world(s, p): return s.grow(np.asarray(p, float) * MM) + s.O                              # 설계 mm → MakeHuman 미터
    def design(s, v): return ((np.asarray(v, float) - s.O - s.piv) / s.D['scale'] + s.piv) / MM      # 거꾸로
    def solve(s, U): return np.stack([s.lu.solve(s.w * U[:, c]) for c in range(3)], 1)
    def lidfit(s, w, U, shut):
        """눈꺼풀 고리 자리. shut 0 뜸 ~ 1 감음 (위꺼풀이 아래로 내려와 덮는다)"""
        S = s.S; E = s.D['eye']; X, Y, nx, ny = s.rim; up = np.arange(28) <= 14; u = np.where(up, np.arange(28) / 14, (28 - np.arange(28)) / 14); lx, ly = S.lidxy(u, False); hx, hy = S.lidxy(u, True); cy = ly + (hy - ly) * .16      # 감은 선
        for sx, Gr in ((1, s.G[0]), (-1, s.G[1])):
            for k in sorted(Gr):
                ids = s.loc[Gr[k]]
                if k > 6 or k < -9: continue
                if k > 3:       # 바깥 고리는 셋째 고리를 따라 조금씩만
                    if shut: U[ids] += mv * (.62, .34, .14)[k - 4]
                    continue
                if k >= 0:
                    x, y = X + nx * RING[k], Y + ny * RING[k]; dep = (-1.5, -.35, .2, .1)[k]
                    if shut: x3, y3 = X + nx * 6.5, Y + ny * 6.5; g = (0, .12, .32, .60)[k]; y = np.where(up, y + ((cy + (y3 - cy) * g) - y) * shut, y + (cy - ly) * shut * (.8, .75, .6, .4)[k]); x = np.where(up, x + (lx + (x3 - lx) * g - x) * shut, x); dep = dep + shut * np.where(up, (1.4, .9, .9, .8)[k], 0)
                else: x = E['x'] + (X - E['x']) * (1 + .05 * min(-k, 3)); y = E['y'] + (Y - E['y']) * (1 + .09 * min(-k, 3)); dep = -1.5 - 2.0 * -k
                new = s.grow(np.stack([sx * x, y, S.z(x, y) + dep], 1) * MM) - s.P[ids]; mv = new - U[ids]; w[ids] = 6 if k == 3 else 30; U[ids] = new
    def helpers(s, raw):
        """몸 밖 정점(옷본·관절 표식)도 둘레 살갗을 따라 옮긴다"""
        q = raw[NB:] - s.O; near = (q[:, 1] > s.P0[:, 1].min()) & (np.abs(q[:, 0]) < .14); d, i = cKDTree(s.P0).query(q[near], k=24); w = 1 / (d + .004) ** 2; s.raw[NB:][near] += ((s.P + s.X - s.P0)[i] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)
    def joints(s, j):
        """머리 쪽 관절 자리를 새 머리에 맞춘다"""
        j = dict(j); j['l-eye'], j['r-eye'] = s.eye; return j
    @functools.lru_cache(None)
    def morph(s, name):
        """표정: 온 몸 정점의 변위(미터)"""
        out = np.zeros((mh.NV, 3))
        if name == 'blink': U = s.U.copy(); s.lidfit(np.zeros(len(s.w)), U, 1); out[s.idx] = s.solve(U) - s.X; return out
        k = s.D['scale']; m = s.D['mouth']; mx = m['a'] / 22.5
        for u, a, f in UNITS[name]:
            i, d = mh.unit(u); q = i < NB; out[i[q]] += d[q] * a * k * np.array(f if f else (mx, .85, .8))
        e = np.zeros(mh.NV, bool)
        for Gr in s.G: e[np.concatenate([Gr[q] for q in Gr if q <= 3])] = True
        if name in ('open', 'smile', 'ooh'): out[e] = 0
        return out
UNITS = {'open': [('mouth-open', 1, None)], 'smile': [('mouth-corner-puller', 1, None)], 'frown': [('eyebrows-left-down', 1, (1, 1, 1)), ('eyebrows-right-down', 1, (1, 1, 1)), ('mouth-depression', .35, None)], 'brow': [('eyebrows-left-up', 1, (1, 1, 1)), ('eyebrows-right-up', 1, (1, 1, 1))], 'ooh': [('mouth-pursing', .7, None), ('mouth-protusion', .5, None)]}

# ── 얼굴에 얹는 조각: 눈알 판·속눈썹·쌍꺼풀 줄·눈썹 (설계 mm). 정점마다 표정을 따라갈 몸 정점 bind
def grid(r, c, flip=False):
    a = np.arange(r - 1)[:, None] * c + np.arange(c - 1)[None]; a = a.ravel(); q = np.stack([a, a + 1, a + c + 1, a + c], 1); q = q[:, ::-1] if flip else q; return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])

def eyeplate(f, side, n=20, m=15):
    """눈알 판: 얼굴 겉에서 살짝 들어간 휜 판. eye = (바깥쪽 x, y, 위꺼풀까지 거리, 좌우)"""
    S = f.S; E = S.D['eye']; a = E['a'] * 1.10; y0, y1 = E['y'] - E['lo'] - 3, E['y'] + E['up'] + 3; x, y = np.meshgrid(np.linspace(-a, a, n), np.linspace(y0, y1, m)); z = S.base(E['x'] + x, y) + S.relief(E['x'] + x, y) * .5 - E['inset']; t = np.clip((x + E['a']) / (2 * E['a']), 0, 1); top = E['y'] + S.lid(t, True) - y
    return dict(v=np.stack([side * (E['x'] + x), y, z], -1).reshape(-1, 3), tri=grid(m, n, side < 0), eye=np.stack([x, y - E['y'], top, np.full(x.shape, side)], -1).reshape(-1, 4))

def ribbon(f, a, b, lift, side, cols=None):
    """두 줄(안 a, 바깥 b: 자리마다 (x, y)) 사이의 띠. lift = 겉면에서 뜬 mm (안, 가운데, 바깥)"""
    a, b = np.array(a, float).T if np.shape(a)[0] == 2 else np.array(a, float), np.array(b, float).T if np.shape(b)[0] == 2 else np.array(b, float); n = len(a); R = []
    for t, l in zip((0, .5, 1), lift): p = a + (b - a) * t; R.append(np.stack([side * p[:, 0], p[:, 1], f.S.z(p[:, 0], p[:, 1]) + l], 1))
    return dict(v=np.concatenate(R), tri=grid(3, n, side < 0), n=n)

def lash(f, side, wide=(.9, 2.7), wing=(4.2, 1.6), n=30):
    """위 속눈썹: 눈꺼풀 선을 따라 굵어지다 바깥으로 삐친다"""
    S = f.S; u = np.linspace(0, 1, n); w = wide[0] + (wide[1] - wide[0]) * sm(0, .8, u); w = w * sm(-.10, .10, u); a = np.stack(S.off(u, True, -.45), 1); b = np.stack(S.off(u, True, w), 1); k = sm(.80, 1.0, u)[:, None]; tip = np.array(S.lidxy(1.0, True)) + np.array(wing); b = b * (1 - k) + (b[-1] * .25 + tip * .75) * k; k2 = sm(.93, 1.0, u)[:, None]; a = a * (1 - k2) + tip * k2; r = ribbon(f, a, b, (-.3, .75, .35), side); r['u'] = np.tile(u, 3); return r
def underline(f, side, wide=.75, frm=.30, n=20):
    S = f.S; u = np.linspace(frm, 1, n); w = wide * sm(frm, frm + .3, u); r = ribbon(f, np.stack(S.off(u, False, -.25), 1), np.stack(S.off(u, False, w), 1), (-.3, .25, .15), side); r['u'] = np.tile(u, 3); return r
def crease(f, side, up=3.4, wide=.65, a=.10, b=.97, n=22):
    S = f.S; u = np.linspace(a, b, n); w = wide * np.sqrt(np.clip(np.sin(np.pi * np.linspace(0, 1, n)), 0, 1)); d = up * (.55 + .45 * np.sin(np.pi * np.clip(u * .9 + .05, 0, 1))); r = ribbon(f, np.stack(S.off(u, True, d), 1), np.stack(S.off(u, True, d + w), 1), (.12, .25, .12), side); r['u'] = np.tile(u, 3); return r
def brow(f, side, P, lift=.9, n=22):
    """눈썹: P = [(x, y, 반폭)..] 안쪽에서 바깥으로"""
    p = np.array(P, float); t = np.linspace(0, 1, len(p)); u = np.linspace(0, 1, n); q = np.stack([PchipInterpolator(t, p[:, i])(u) for i in range(3)], 1); d = np.gradient(q[:, :2], axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); o = np.stack([-d[:, 1], d[:, 0]], 1) * q[:, 2:]; return ribbon(f, q[:, :2] - o, q[:, :2] + o, (.1, lift, .1), side)

# ── 얼굴 그림: 색을 넓게 칠하고 선은 몇 개만 (설계 자 위에서 거리로 그린다)
def lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def mix(a, b, t): t = np.clip(t, 0, 1); return a + (np.asarray(b) - a) * t[..., None]
def stroke(x, y, P, w=1.0, soft=.5):
    """꺾은선 P[(x, y, 굵기 배수)..]에서의 거리로 그린 붓자국 0~1 (mm)"""
    P = np.array(P, float); P = P if P.shape[1] > 2 else np.c_[P, np.ones(len(P))]; t = np.linspace(0, 1, len(P)); u = np.linspace(0, 1, 40); Q = np.stack([PchipInterpolator(t, P[:, i])(u) for i in range(3)], 1); out = np.zeros(x.shape); x0, x1, y0, y1 = Q[:, 0].min() - 4, Q[:, 0].max() + 4, Q[:, 1].min() - 4, Q[:, 1].max() + 4; k = (x > x0) & (x < x1) & (y > y0) & (y < y1)
    if not k.any(): return out
    d, i = cKDTree(Q[:, :2]).query(np.stack([x[k], y[k]], 1)); h = np.maximum(Q[i, 2], 1e-3) * w / 2; out[k] = np.clip((h + soft / 2 - d) / soft, 0, 1) * sm(0, .25, Q[i, 2]); return out

LOOK = dict(tone=(.955, .800, .690), blush=(.93, .52, .42), shade=(.80, .50, .42), lip=(.82, .50, .45), line=(.36, .17, .15), flush=.30, lips=.45, tan=0, wrinkle=0, stubble=0, hair=(.2, .13, .09))
def paint(f, S, look, P=None, M=None):
    """머리 UV 네모의 색(sRGB)·거칠기"""
    import skin
    L = {**LOOK, **look}; P, M = skin.raster(f.raw, S, skin.HEAD) if P is None else (P, M); H, W = M.shape; q = f.design(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; a = np.abs(x); D = f.D; E, N, Mo = D['eye'], D['nose'], D['mouth']; fr = sm(45, 95, z); c = np.ones((H, W, 3)) * lin(L['tone']); R = np.full((H, W), .62); bl, sh, ln = lin(L['blush']), lin(L['shade']), lin(L['line'])
    g = lambda cx, cy, sx, sy: gauss(a - cx, y - cy, sx, sy) * fr
    c = mix(c, lin(L['tone']) * np.array([1.03, 1.05, 1.08]), .5 * g(0, 50, 48, 34))                                   # 이마는 조금 밝게
    c = mix(c, bl, L['flush'] * (g(45, -26, 17, 11) + .75 * gauss(x, y - N['tip'], N['w1'] * 1.5, 8) * fr + .35 * g(0, D['chin'] + 4, 16, 9)))      # 볼·코끝·턱의 붉은 기
    er = skin.mask('ears', skin.HEAD, (W, H)); c = mix(c, bl, er * .55 * (.4 + L['flush']))
    c = mix(c, sh, .30 * sm(-98, -122, y) * sm(120, 60, z) + .16 * sm(-104, -125, y))                                  # 턱 밑
    # 눈 둘레
    X, Y = E['x'], E['y']; c = mix(c, sh, .26 * g(X + 1, Y + E['up'] * .75, E['a'] * .95, 6.5) + .20 * g(X - E['a'] * .9, Y + 3, 7, 10) + .16 * g(X, Y - E['lo'] - 3, E['a'] * .8, 3.5) * (1 + L['wrinkle']))
    # 코: 콧등 옆면은 밑으로 갈수록 짙은 그늘, 밑면은 또렷한 그늘, 콧등과 코끝은 밝게 (빛이 앞에서 와도 코가 보인다). k = 사람마다의 세기
    n1 = N['tip'] - N['drop']; k = L.get('nose', .75); t = np.clip((N['root'] - y) / (N['root'] - N['tip']), 0, 1); w = N['w0'] + (N['w1'] - N['w0']) * t; ya = sm(N['root'] + 7, N['root'] - 12, y) * sm(n1 - 2.5, n1 + 2.5, y)
    c = mix(c, sh, k * (.13 + .32 * t) * np.exp(-((a - w * .98 - 1.6) / (2.0 + 1.6 * t)) ** 2) * ya * fr); c = mix(c, bl, k * .30 * g(N['wx'] * .86, N['tip'] - 3.0, 3.4, 4.2))
    c = mix(c, sh, k * .95 * sm(n1 + 3.0, n1 + .6, y) * sm(n1 - 4.6, n1 - .6, y) * sm(N['wx'] * 1.10, N['wx'] * .62, a) * fr); c = mix(c, sh, k * .34 * gauss(x, y - n1 + 4.2, N['wx'] * .62, 3.2) * fr)
    for sx in (1, -1): c = mix(c, ln, k * .36 * stroke(x * sx, y, [(N['wx'] * .92, N['tip'] + 2.2, .2), (N['wx'] * 1.16, N['tip'] - 2.0, 1), (N['wx'] * 1.10, n1 + 2.4, 1), (N['wx'] * .84, n1 + .4, .3)], 1.0, .9) * fr)
    c = mix(c, ln, .62 * g(N['wx'] * .50, n1 + 1.5, 1.9, .95)); hi = np.minimum(1, lin(L['tone']) * 1.24 + .03); c = mix(c, hi, k * .50 * gauss(x, 0 * x, 1.5 + 1.1 * t, 1) * sm(N['root'] - 2, N['root'] - 12, y) * sm(N['tip'] - 1, N['tip'] + 5, y) * fr); c = mix(c, np.ones(3) * .98, k * .34 * gauss(x, y - N['tip'] - 1.2, 2.4, 2.1) * fr)
    # 입: 윗입술은 어둡게, 아랫입술은 밝게, 다문 선은 가늘게
    ly = f.S.lipy(a); t = np.clip(a / Mo['a'], 0, 1.4); yy = y - ly; u = Mo['up'] * (1 - t ** 2.2) * (1 - .22 * np.exp(-(a / 2.2) ** 2)); l = Mo['lo'] * np.clip(1 - t ** 2.4, 0, 1); lp = lin(L['lip']); k = fr * (t < 1.02); c = mix(c, lp * .90, L['lips'] * sm(u + .5, u - .7, yy) * sm(-.3, .3, yy) * k); c = mix(c, lp, L['lips'] * sm(-l - .8, -l + 1.0, yy) * sm(.2, -.4, yy) * k); c = mix(c, np.ones(3) * .95, L['lips'] * .5 * gauss(x, yy + l * .5, Mo['a'] * .28, 1.0) * fr)
    w = .85 * (1 - .55 * t ** 2) * (t < 1.06); c = mix(c, ln, .95 * np.clip((w - np.abs(yy)) / .45 + .5, 0, 1) * fr * (t < 1.06)); c = mix(c, ln, .5 * g(Mo['a'] * 1.03, Mo['y'] + Mo['corner'] * 1.05, 1.2, .9)); c = mix(c, sh, .42 * gauss(x, y - Mo['y'] + Mo['lo'] + 3.2, Mo['a'] * .50, 1.9) * fr)
    for P_, w_, al in L.get('lines', ()):
        for sx in (1, -1): c = mix(c, ln if al > .5 else sh, al * stroke(x * sx, y, P_, w_, .8) * fr)
    for P_, w_, al, cc in L.get('marks', ()): c = mix(c, lin(cc), al * stroke(x, y, P_, w_, .8 if w_ < 4 else 5) * fr)      # 한쪽에만 있는 것: 흉터·검댕 (x는 왼쪽이 +)
    if L['stubble']: b = np.clip(sm(-44, -66, y + (a - 30) * .5) * sm(12, 30, a + np.maximum(0, -y - 82) * 1.6) + sm(-80, -90, y) + g(0, Mo['y'] + 9, 24, 4) * 1.1, 0, 1) * sm(-135, -112, y) * sm(8, 34, z) * (1 - np.clip(sm(u + 1, u, yy) * sm(-l - 1, -l, yy) * (t < 1), 0, 1)); c = mix(c, lin(L['hair']), L['stubble'] * b)
    if 'freckle' in L: n = skin.cells(np.stack([x, y, x * 0], -1) / 4.2, 5); c = mix(c, sh * .8, .55 * L['freckle'] * sm(.30, .16, n) * np.clip(g(30, -20, 22, 9) + g(0, -16, 12, 8), 0, 1))
    if L.get('scalp') is not None:      # 머리털 밑바탕: 살이 비치지 않게 머리 빛으로
        hl = L['scalp'](x, y, z); c = mix(c, lin(L['hair']) * .72, sm(-1.5, 1.5, hl)); R = R + .2 * sm(-1.5, 1.5, hl)
    return srgb(c), R, M
