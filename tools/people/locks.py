"""덩어리 머리털: 가마에서 흘러내리는 굵은 다발을 겹친다 (젤다·원신 결, numpy만). 자리는 설계 mm (toon.py)
두피 자리 (a, r, h): a = 가마를 도는 각(0 이마, 90 왼쪽 귀, 180 뒤통수), r = 가마에서 내려온 각, h = 머리뼈에서 뜬 mm. 긴 머리는 (x, y, z) 자리를 바로 준다"""
import math, numpy as np
from scipy.interpolate import PchipInterpolator
from toon import MM, sm, nrm, grid

class Scalp:
    def __init__(s, f, tilt=24, side=0):
        s.f = f; s.S = f.S; t = math.radians(tilt); k = math.radians(side); s.W = nrm(np.array([math.sin(k), math.cos(t), -math.sin(t)])); s.X = nrm(np.array([1, 0, 0]) - s.W * s.W[0]); s.F = np.cross(s.X, s.W)
    def dir(s, a, r): a, r = np.radians(a), np.radians(r); return np.cos(r)[..., None] * s.W + np.sin(r)[..., None] * (np.cos(a)[..., None] * s.F + np.sin(a)[..., None] * s.X)
    def pt(s, a, r, h):
        d = s.dir(np.asarray(a, float), np.asarray(r, float)); return s.S.C / MM + d * (s.S.R(d) / MM + np.asarray(h, float))[..., None]
    def sk(s, x, y, z, h=0):
        """어림한 자리 (x, y, z)를 머리뼈 겉으로 옮기고 h mm 띄운다"""
        d = nrm(np.array([x, y, z], float) - s.S.C / MM); return s.S.C / MM + d * (s.S.R(d[None])[0] / MM + h)
    def fa(s, x, y, h=0): return np.array([x, y, float(s.S.z(x, y)) + h])      # 앞에서 본 얼굴 겉
    def out(s, p):
        """머리 가운데에서 바깥 방향 (목 아래로는 옆으로만)"""
        q = p - s.S.C / MM; q = q * np.array([1, 1, 1.0]); q[..., 1] = np.where(q[..., 1] < 0, q[..., 1] * .35, q[..., 1]); return nrm(q)

def spline(P, m):
    P = np.array(P, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; l = l / l[-1]; u = np.linspace(0, 1, m)
    # 매끈한 곡선(Catmull-Rom 모양의 3차 허밋)
    T = np.gradient(P, l, axis=0) if len(P) > 2 else np.repeat((P[1:] - P[:-1]), 2, 0); i = np.clip(np.searchsorted(l, u, 'right') - 1, 0, len(P) - 2); h = (l[i + 1] - l[i])[:, None]; t = ((u - l[i])[:, None]) / h
    return (2 * t ** 3 - 3 * t ** 2 + 1) * P[i] + (t ** 3 - 2 * t ** 2 + t) * h * T[i] + (-2 * t ** 3 + 3 * t ** 2) * P[i + 1] + (t ** 3 - t ** 2) * h * T[i + 1]

LOD = 1      # .5 = 멀리서 보는 성긴 머리
PARTS = {'': 0, 'brow': 1, 'tail': 2, 'cord': 3, 'beard': 4}
RX = np.array([-1, -.58, 0, .58, 1, 0.]); RH = np.array([0, .72, 1, .72, 0, -.30])
def lock(P, out, w, t, m=11, roll=0, root=.62, peak=.38, tip=.04, blunt=0, id=0, tone=0.0, ridge=1.0):
    """다발 하나: 등뼈 P(자리들), 폭 w·두께 t mm. 뿌리 root배 → peak에서 가장 넓고 → 끝 tip배로 뾰족. → dict(v, n, uv, tri, tone)"""
    m = m if LOD == 1 else max(5, round(m * LOD)); RINGS, RINGH, NX, NU = (RX, RH, [-.92, -.5, 0, .5, .92, 0], [.38, .86, 1, .86, .38, -1]) if LOD == 1 else (RX[[0, 2, 4, 5]], RH[[0, 2, 4, 5]], [-.92, 0, .92, 0], [.38, 1, .38, -1]); nt = len(RINGS)
    Q = spline(P, m); T = nrm(np.gradient(Q, axis=0)); U = out(Q); U = nrm(U - T * (U * T).sum(1, keepdims=True)); X = np.cross(T, U); a = np.radians(np.asarray(roll, float)) * np.ones(m); X, U = X * np.cos(a)[:, None] + U * np.sin(a)[:, None], U * np.cos(a)[:, None] - X * np.sin(a)[:, None]
    s = np.linspace(0, 1, m); k = np.where(s < peak, root + (1 - root) * sm(0, peak, s), tip + (1 - tip) * np.clip(1 - np.clip((s - peak) / (1 - peak), 0, 1) ** (2.0 if not blunt else 3.2), 0, 1) ** (1.0 if not blunt else .8)); W = w / 2 * k; H = t * (.35 + .65 * k) * np.where(s > .97, .3, 1)
    # 뿌리 끝을 둥글게 닫는다 (한 고리 뒤로 물러나 오므린다)
    Q = np.r_[(Q[0] - T[0] * w * root * .16 - U[0] * t * .35)[None], Q]; X, U, s = np.r_[X[:1], X], np.r_[nrm(U[:1] - T[:1] * .9), U], np.r_[0, s]; W, H = np.r_[W[0] * .55, W], np.r_[H[0] * .25, H]; m += 1
    V = Q[:, None] + X[:, None] * (RINGS[None, :, None] * W[:, None, None]) + U[:, None] * (RINGH[None, :, None] * H[:, None, None]); n = len(RINGS); v = V.reshape(-1, 3); tri = [(j, (j + 1) % n, nt - 1) for j in range(nt - 2)]
    for i in range(m - 1):
        for j in range(n): a0, b0 = i * n + j, i * n + (j + 1) % n; tri += [(a0, b0, b0 + n), (a0, b0 + n, a0 + n)]
    e = (m - 1) * n; tri += [(e + j, e + (j + 1) % n, e + nt - 1) for j in range(nt - 2)]; N = nrm(X[:, None] * (np.array(NX)[None, :, None] * ridge) + U[:, None] * np.array(NU)[None, :, None]).reshape(-1, 3)
    uv = np.stack(np.broadcast_arrays((RINGS * .5 + .5)[None, :], s[:, None]), -1).reshape(-1, 2).copy(); uv[nt - 1::n, 0] = .5; under = np.tile(np.array([.12, 0, 0, 0, .12, .5]) if LOD == 1 else np.array([.12, 0, .12, .5]), m); ao = .34 * (1 - sm(0, .45, s)).repeat(n); return dict(v=v, n=N, uv=uv, tri=np.array(tri), tone=tone + .10 * s.repeat(n) - ao - under, id=np.full(len(v), id), root=np.repeat(Q[1][None], len(v), 0))

def join(L):
    o = 0; T = []
    for q in L: T.append(q['tri'] + o); o += len(q['v'])
    return {**{k: np.concatenate([q[k] for q in L]) for k in ('v', 'n', 'uv', 'tone', 'id', 'part', 'root')}, 'tri': np.concatenate(T)}

class Hair:
    """머리 모양 하나를 짓는다. 자 = Scalp"""
    def __init__(s, sc, seed=1): s.sc = sc; s.rng = np.random.default_rng(seed); s.L = []; s.k = 0; s.group = ''
    def spine(s, K): return np.array([s.sc.pt(*q[1:]) if q[0] == 's' else np.array(q[1:], float) for q in K])
    def one(s, K, w, t, **o):
        """K = [(a, r, h)..] 두피 자리, 또는 ('p', x, y, z)"""
        P = np.array([q if isinstance(q, np.ndarray) else np.array(q[1:], float) if q[0] == 'p' else s.sc.pt(np.float64(q[0]), np.float64(q[1]), q[2]) for q in K]); s.k += 1; o.pop('brow', 0); q = lock(P, s.sc.out, w, t, id=s.k, **{'tone': s.rng.normal() * .045, **o}); q['part'] = np.full(len(q['v']), PARTS[s.group]); s.L.append(q); return s
    def fan(s, keys, n, w, t, jit=(2.5, 3, 1.2), roll=8, vary=.18, **o):
        """앞뒤 열쇠 다발 사이를 n개로 채운다. keys = [[(a, r, h)..], ..] (같은 개수의 자리). w·t 는 수 또는 열쇠마다의 목록"""
        A = np.array(keys, float); u0 = np.linspace(0, 1, len(A)); I = [PchipInterpolator(u0, A[:, i]) if len(A) > 2 else (lambda x, i=i: A[0, i] + (A[1, i] - A[0, i]) * x) for i in range(A.shape[1])]; at = lambda q, x: float(np.interp(x, np.linspace(0, 1, len(q)), q)) if np.ndim(q) else q
        for x in np.linspace(0, 1, n):
            j = s.rng.normal(size=3) * jit; g = np.linspace(.3, 1, A.shape[1])[:, None]; K = np.array([f(x) for f in I]) + np.array([j[0], 0, 0]) * g + np.array([0, j[1], j[2]]) * g ** 2; f = 1 + s.rng.normal() * vary; s.one([tuple(q) for q in K], at(w, x) * f, at(t, x) * (1 + s.rng.normal() * .12), roll=s.rng.normal() * roll, **o)
        return s
    def sheet(s, keys, n, t=6, nv=13, sub=4, open_=.62, jag=.10, vary=.08, tone=0.0, flick=0, root=.10, dark=.30, width=None):
        """한 겹 머리판: 열쇠 곡선(왼→오)을 매끈하게 잇고 다발 n개로 골을 낸다. 뿌리 쪽은 붙어 있고 길이의 open_부터 끝이 갈라져 뾰족해진다 (open_ ≥ 1 = 안 갈라짐)
        t = 다발 등이 솟은 mm, jag = 다발 가장자리가 짧은 만큼, vary = 다발마다 다른 길이, flick = 끝이 밖으로 들리는 mm, width = 다발마다의 폭 비율"""
        if LOD != 1: nv, sub = max(6, round(nv * LOD)), 2
        G = np.stack([spline(s.spine(K) if isinstance(K[0], tuple) and isinstance(K[0][0], str) else np.array([q if isinstance(q, np.ndarray) else s.sc.pt(np.float64(q[0]), np.float64(q[1]), q[2]) for q in K]), 33) for K in keys]); x = np.linspace(0, 1, len(keys)); gu = np.linspace(0, 1, 97); gs = np.linspace(0, 1, 33); G = (PchipInterpolator(x, G, axis=0) if len(keys) > 2 else lambda q: G[0] + (G[1] - G[0]) * np.asarray(q)[:, None, None])(gu)
        du, ds = np.gradient(G, axis=0), np.gradient(G, axis=1); N = nrm(np.cross(du, ds)); N = N * np.where((N * s.sc.out(G.reshape(-1, 3)).reshape(G.shape)).sum(-1).mean() < 0, -1, 1); from scipy.interpolate import RegularGridInterpolator as RG; fP, fN = RG((gu, gs), G, bounds_error=False, fill_value=None), RG((gu, gs), N, bounds_error=False, fill_value=None)
        e = np.r_[0, np.cumsum(width if width is not None else 1 + .28 * s.rng.uniform(-1, 1, n))]; e = e / e[-1]; c = np.linspace(-1, 1, sub + 1); sv = np.linspace(0, 1, nv); Lk = 1 + vary * s.rng.uniform(-1, 1, n) - vary * .5
        for i in range(n):
            u0, u1 = e[i], e[i + 1]; uc = (u0 + u1) / 2 + (u1 - u0) * .18 * s.rng.uniform(-1, 1); ln = Lk[i] * (1 - jag * np.abs(c) ** 1.6); S_ = sv[:, None] * np.where(sv[:, None] > open_, 1 + (ln - 1) * sm(open_, 1, sv)[:, None], 1); tp = np.clip((sv - open_) / max(1e-6, 1 - open_), 0, 1) ** 1.7 if open_ < 1 else sv * 0; u = (u0 + u1) / 2 + (u1 - u0) / 2 * c[None]; u = u + (uc - u) * (tp * .96)[:, None]; q = np.stack([np.broadcast_to(u, (nv, sub + 1)), np.clip(S_, 0, 1.15)], -1); p, nn = fP(q), nrm(fN(q)); prof = (np.sqrt(np.clip(1 - (c * .96) ** 2, 0, 1)) - .28) / .72; env = sm(0, root, sv) * (1 - .55 * tp); p = p + nn * (t * prof[None] * env[:, None] + flick * (tp ** 1.5)[:, None])[..., None]
            du_, ds_ = np.gradient(p, axis=1), np.gradient(p, axis=0); nl = nrm(np.cross(du_, ds_) + 1e-9); nl = nl * np.where((nl * nn).sum(-1, keepdims=True) < 0, -1, 1); nl = nrm(nl + nn * .35); s.k += 1; tn = tone + s.rng.normal() * .05; v = p.reshape(-1, 3); tri = grid(nv, sub + 1); f = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); tri = tri if (f * nl.reshape(-1, 3)[tri[:, 0]]).sum() > 0 else tri[:, ::-1]
            s.L.append(dict(v=v, n=nl.reshape(-1, 3), root=np.broadcast_to(p[:1], p.shape).reshape(-1, 3), uv=np.stack(np.broadcast_arrays(c[None] * .5 + .5, sv[:, None]), -1).reshape(-1, 2), tri=tri, tone=(tn + .10 * sv[:, None] - dark * (1 - sm(0, .40, sv))[:, None] - .10 * np.abs(c[None]) ** 3).ravel(), id=np.full(len(v), s.k), part=np.full(len(v), PARTS[s.group])))
        return s
    def cord(s, c, rx, h, n=16):
        """묶은 끈: 세 번 감은 고리"""
        a = np.linspace(0, 2 * np.pi, n + 1); y = np.linspace(h / 2, -h / 2, 13); r = rx + 1.7 * np.abs(np.sin(np.linspace(0, 3 * np.pi, 13))) - 2.5 * (np.abs(np.linspace(-1, 1, 13)) ** 6); A, I = np.meshgrid(a, np.arange(13)); v = np.stack([np.sin(A) * r[I], y[I], np.cos(A) * r[I]], -1).reshape(-1, 3); nn = nrm(np.stack([np.sin(A), 0 * A, np.cos(A)], -1).reshape(-1, 3) + np.array([0, 1, 0]) * (np.gradient(-r) * 1.2)[I].reshape(-1, 1)); t = grid(13, n + 1); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); t = t if (f * nn[t[:, 0]]).sum() > 0 else t[:, ::-1]; s.L.append(dict(v=v + c, n=nn, root=v + c, uv=np.stack([A / 2 / np.pi, I / 12], -1).reshape(-1, 2), tri=t, tone=np.zeros(len(v)), id=np.zeros(len(v), int), part=np.full(len(v), 3))); return s
    def cap(s, line, h, na=56, nr=14, tone=-.16):
        """머리털 밑판: 가마에서 머리선 line(a) → r 까지 덮는 껍질. h(a, r) = 뜬 mm (가장자리는 살에 묻힌다)"""
        na, nr = (na, nr) if LOD == 1 else (24, 6); a = np.linspace(0, 360, na + 1); u = np.linspace(0, 1, nr); A, Ug = np.meshgrid(a, u); L = line(((A + 180) % 360) - 180); R = L * Ug; H = h(((A + 180) % 360) - 180, R) * np.sqrt(np.clip(1 - (Ug ** 6), 0, 1)) - 1.5 * Ug ** 6; v = s.sc.pt(A, R, H); n = s.sc.out(v.reshape(-1, 3)); t = grid(nr, na + 1); c = np.cross(v.reshape(-1, 3)[t[:, 1]] - v.reshape(-1, 3)[t[:, 0]], v.reshape(-1, 3)[t[:, 2]] - v.reshape(-1, 3)[t[:, 0]]); t = t if (c * n[t[:, 0]]).sum() > 0 else t[:, ::-1]
        s.L.append(dict(v=v.reshape(-1, 3), n=n, root=v.reshape(-1, 3), uv=np.stack([A / 360 * 40 % 1, Ug], -1).reshape(-1, 2), tri=t, tone=np.full(v.size // 3, tone), id=np.zeros(v.size // 3), part=np.zeros(v.size // 3, int))); return s
    def done(s): return join(s.L)

# ── 사람마다의 머리 모양
def hero(f):
    """밤색 더벅머리: 왼쪽 가르마에서 오른쪽으로 쓸어내린 앞머리, 귀 앞 옆머리, 뒷덜미는 밖으로 삐친다"""
    H = Hair(Scalp(f, 26, 4), 5); H.cap(lambda a: np.interp(np.abs(a), [0, 40, 62, 74, 84, 100, 114, 136, 180], [69, 72, 78, 76, 70, 72, 98, 119, 122]), lambda a, r: 7 + 0 * a)
    big = dict(root=.80, peak=.50, blunt=1)
    # 1층 뒷덜미: 목을 덮고 끝이 밖으로 말린다
    H.sheet([[(104, 62, 4), (112, 94, 11), (118, 116, 8), (116, 131, 17)], [(146, 60, 4), (148, 98, 13), (150, 124, 7), (147, 143, 18)], [(182, 60, 4), (181, 100, 13), (181, 128, 6), (184, 149, 19)], [(216, 60, 4), (212, 98, 13), (210, 124, 7), (213, 143, 18)], [(256, 62, 4), (248, 94, 11), (242, 116, 8), (244, 131, 17)]], 11, t=8, open_=.60, jag=.10, vary=.10, flick=9, tone=-.06)
    # 2층 뒤통수: 큰 잎 모양 다발
    H.sheet([[(92, 36, 6), (101, 66, 17), (107, 90, 21), (104, 107, 26)], [(140, 34, 6), (144, 72, 22), (146, 98, 23), (142, 119, 32)], [(182, 34, 6), (181, 74, 24), (180, 102, 24), (184, 125, 35)], [(222, 34, 6), (217, 72, 22), (214, 98, 23), (218, 119, 32)], [(268, 36, 6), (259, 66, 17), (253, 90, 21), (256, 107, 26)]], 9, t=11, open_=.55, jag=.12, vary=.16, flick=13)
    # 3층 정수리에서 사방으로: 가마를 덮는 넓은 다발
    H.fan([[(96, 8, 8), (104, 38, 21), (110, 66, 25), (104, 92, 30)], [(140, 6, 8), (142, 40, 23), (143, 72, 27), (136, 98, 35)], [(180, 5, 8), (180, 40, 23), (180, 74, 28), (186, 101, 37)], [(222, 6, 8), (218, 40, 23), (216, 72, 27), (223, 98, 35)], [(264, 8, 8), (256, 38, 21), (250, 66, 25), (256, 92, 30)]], 7, 44, 13, jit=(3, 5, 2.5), roll=12, **big)
    # 옆: 귀를 반쯤 덮는 다발
    for g in (1, -1): H.fan([[(g * 66, 40, 9), (g * 77, 70, 17), (g * 84, 92, 16), (g * 90, 110, 17)], [(g * 94, 40, 9), (g * 100, 72, 18), (g * 104, 96, 18), (g * 111, 116, 24)]], 3, 32, 10, jit=(2, 4, 1.5), roll=9, **big)
    # 귀 앞 옆머리: 볼까지 내려온 뾰족한 다발
    for g, l in ((1, 0), (-1, 4)): H.one([(g * 56, 48, 10), (g * 62, 78, 15), (g * 66, 102, 12), (g * 63, 124 + l, 7)], 24, 9, roll=g * -10, root=.7, peak=.45); H.one([(g * 70, 52, 10), (g * 75, 84, 15), (g * 77, 106, 11), (g * 73, 121 + l, 11)], 18, 7, roll=g * -6)
    # 앞쪽 정수리: 가마에서 앞·옆으로 넘어오는 큰 다발
    H.fan([[(58, 10, 10), (66, 38, 22), (72, 62, 23), (76, 84, 23)], [(30, 10, 11), (38, 36, 24), (48, 58, 25), (57, 80, 21)]], 2, 42, 13, jit=(2, 3, 1), roll=8, **big)
    H.fan([[(-104, 10, 9), (-94, 40, 21), (-88, 66, 22), (-84, 88, 24)], [(-64, 10, 11), (-62, 38, 24), (-62, 62, 25), (-68, 86, 23)], [(-26, 9, 12), (-28, 36, 25), (-36, 58, 27), (-50, 82, 21)]], 3, 44, 14, jit=(2, 3, 1), roll=8, **big)
    H.one([(8, 8, 12), (0, 34, 26), (-10, 56, 27), (-26, 78, 20)], 38, 13, roll=6, **big)
    # 앞머리: 왼쪽 가르마에서 오른쪽으로 쓸린다. 끝은 눈썹 언저리
    b = dict(root=.86, peak=.42)
    H.one([(26, 38, 12), (4, 62, 23), (-14, 84, 18), (-27, 105, 12)], 34, 11, roll=5, **b); H.one([(22, 42, 12), (-16, 64, 22), (-38, 84, 18), (-52, 104, 12)], 34, 11, roll=8, **b); H.one([(24, 40, 13), (10, 66, 25), (2, 86, 20), (-8, 102, 15)], 24, 9, roll=-4, **b); H.one([(20, 46, 12), (-30, 66, 20), (-52, 88, 15), (-61, 113, 9)], 26, 9, roll=8, **b)
    H.one([(24, 38, 12), (36, 62, 22), (45, 84, 18), (47, 105, 12)], 32, 11, roll=-6, **b); H.one([(24, 44, 12), (46, 66, 20), (56, 88, 15), (59, 114, 9)], 26, 9, roll=-8, **b); H.one([(25, 42, 13), (27, 66, 24), (27, 86, 19), (21, 100, 15)], 17, 8, roll=-4, **b)
    # 삐친 가닥: 짧고 굵게, 흐름을 거스르지 않게
    H.one([(150, 4, 12), (60, 10, 26), (24, 26, 38), (6, 38, 47)], 15, 7, root=.9, peak=.3); H.one([(-150, 14, 14), (-142, 36, 30), (-136, 56, 38), (-128, 70, 47)], 18, 8, root=.9, peak=.3); H.one([(130, 20, 16), (126, 44, 32), (120, 62, 39), (112, 74, 46)], 16, 8, root=.9, peak=.3)
    return H.done()

def maro(f):
    """마로: 털모자 밑으로 삐져나온 흰 머리, 볼에서 가슴까지 내려오는 큰 수염, 콧수염, 숱 많은 눈썹"""
    c = Scalp(f, 22); H = Hair(c, 9); R = H.rng; P = lambda *q: np.array(q, float); fa, sk = c.fa, c.sk; big = dict(root=.55, peak=.45, blunt=1); H.cap(lambda a: np.interp(np.abs(a), [0, 50, 72, 82, 100, 116, 136, 180], [62, 66, 72, 68, 70, 100, 116, 120]), lambda a, r: 4 + 0 * a)
    # 뒷머리: 모자 속에서 나와 목덜미를 덮고 밖으로 뻗친다
    H.sheet([[(78, 40, 5), (83, 74, 14), (86, 96, 18), (82, 112, 26)], [(112, 40, 5), (117, 80, 16), (119, 106, 23), (114, 128, 36)], [(180, 38, 5), (180, 84, 19), (180, 112, 25), (180, 140, 40)], [(248, 40, 5), (243, 80, 16), (241, 106, 23), (246, 128, 36)], [(282, 40, 5), (277, 74, 14), (274, 96, 18), (278, 112, 26)]], 13, t=9, open_=.60, jag=.12, vary=.12, flick=10, tone=-.06)
    H.sheet([[(90, 40, 8), (96, 72, 22), (99, 90, 29), (94, 102, 42)], [(180, 38, 8), (180, 78, 27), (180, 100, 35), (180, 120, 54)], [(270, 40, 8), (264, 72, 22), (261, 90, 29), (266, 102, 42)]], 9, t=11, open_=.58, jag=.12, vary=.14, flick=12)
    # 귀밑머리: 모자 테 밑에서 나와 귀 앞을 덮고 구레나룻으로 이어진다 (관자놀이가 맨살로 비지 않게)
    for g in (1, -1):
        for x0, y0, z0, x1, y1, z1, x2, y2, z2, w in ((74, 64, 58, 80, 24, 56, 77, -26, 62, 20), (72, 64, 74, 79, 28, 72, 76, -20, 78, 21), (66, 66, 90, 76, 34, 86, 74, -10, 90, 18), (58, 68, 102, 71, 44, 98, 74, 14, 94, 14)): H.one([sk(g * x0, y0, z0, 4), sk(g * (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 10), sk(g * x1, y1, z1, 10), sk(g * x2, y2, z2, 7)], w, 8, m=9, roll=g * -8, root=.7, peak=.42, tone=-.03)
    # 수염: 구레나룻에서 턱을 돌아 반대쪽까지 한 덩어리, 끝이 다발로 갈라진다
    H.group = 'beard'
    def beard(k, up, L, w): return [[sk(g * 76, 14 + up, 60, -2.5), sk(g * 77, -18 + up, 64, 8 * k), sk(g * 72, -52, 68, 15 * k), P(g * 64 * w, -96, 74 + 5 * k), P(g * 53 * w, -128 - L * .3, 80 + 6 * k)] for g in (1,)] + [[sk(66, -26 + up, 100, -2.5), sk(66, -48 + up * .5, 102, 10 * k), sk(60, -78, 106, 18 * k), P(52 * w, -122, 112 + 8 * k), P(41 * w, -152 - L * .6, 110 + 8 * k)], [sk(47, -50 + up, 128, -2.5), sk(48, -66 + up * .5, 128, 10 * k), sk(43, -92, 126, 19 * k), P(36 * w, -140, 134 + 9 * k), P(26 * w, -178 - L * .9, 126 + 8 * k)], [fa(24, -70 + up * .5, -2.5), fa(25, -80, 9 * k), sk(22, -104, 128, 20 * k), P(18 * w, -152, 148 + 9 * k), P(13 * w, -200 - L, 134 + 8 * k)], [fa(0, -76 + up * .3, -2.5), fa(0, -85, 10 * k), sk(0, -108, 130, 21 * k), P(1, -156, 152 + 9 * k), P(3, -208 - L, 136 + 8 * k)]]
    def both(B): return B + [[q * np.array([-1, 1, 1]) for q in K] for K in B[-2::-1]]
    H.sheet(both(beard(.72, 0, 0, 1.04)), 15, t=9, nv=14, open_=.66, jag=.10, vary=.10, tone=-.10)
    H.sheet(both(beard(1.0, -9, -30, .92)), 11, t=12, nv=14, open_=.60, jag=.13, vary=.13, flick=4)
    # 콧수염: 입을 덮고 옆으로 흘러 끝이 말린다
    for g in (1, -1):
        H.one([fa(g * 1, -49, -1), fa(g * 9, -52, 9), fa(g * 24, -58, 16), fa(g * 40, -73, 18), fa(g * 52, -92, 22), fa(g * 62, -100, 32)], 21, 13, m=13, roll=g * 8, root=.45, peak=.42, blunt=1)
        H.one([fa(g * 3, -45.5, -1), fa(g * 12, -47, 9), fa(g * 27, -52, 14), fa(g * 42, -63, 17), fa(g * 54, -72, 24), fa(g * 62, -70, 32)], 13, 10, m=12, roll=g * -4, root=.5, peak=.40, blunt=1)
        H.one([fa(g * 6, -54, 4), fa(g * 18, -61, 13), fa(g * 31, -76, 17), fa(g * 40, -98, 24)], 14, 10, m=11, roll=g * 14, root=.5, peak=.45, tone=-.05)
    # 눈썹: 숱 많은 다발 (표정을 따라 움직인다)
    H.group = 'brow'
    for g in (1, -1):
        for x0, y0, x1, y1, w in ((9, 11, 26, 23, 10), (17, 14.5, 38, 26.5, 11.5), (28, 18, 49, 23.5, 11), (38, 18.5, 57, 14, 9.5), (45, 17, 61, 4, 7)): H.one([fa(g * x0, y0, -1), fa(g * (x0 * .6 + x1 * .4), y0 * .5 + y1 * .5 + 1.5, 6.5), fa(g * x1, y1, 7.5)], w, 6.5, roll=g * -8, m=7, root=.45, peak=.42, brow=1)
    return H.done()

def garam(f):
    """가람: 가르마에서 갈라져 볼을 스치는 긴 앞머리, 나머지는 귀 뒤로 빗어 목덜미에서 묶고 등으로 늘어뜨린다"""
    c = Scalp(f, 20); H = Hair(c, 4); R = H.rng; fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(lambda a: np.interp(np.abs(a), [0, 40, 60, 76, 86, 100, 114, 136, 180], [67, 70, 77, 76, 70, 72, 100, 121, 126]), lambda a, r: 4 + 0 * a); tie = P(0, -74, -58); x0 = 5
    # 옆·뒤: 가르마에서 귀 위를 지나 묶은 자리로 모인다
    for g in (1, -1):
        r = lambda a, b, z: sk(x0 + g * a, b, z, 3)
        K = [[r(1, 112, 108), sk(x0 + g * 26, 104, 104, 13), sk(g * 66, 68, 92, 14), sk(g * 79, 30, 56, 10), sk(g * 74, 4, 16, 9), P(g * 44, -38, -30), tie + P(g * 11, 1, 5)],
             [r(1, 122, 84), sk(x0 + g * 30, 114, 80, 15), sk(g * 72, 74, 62, 16), sk(g * 80, 32, 32, 14), sk(g * 70, 0, -4, 12), P(g * 39, -40, -39), tie + P(g * 9, 1, 0)],
             [r(1, 127, 52), sk(x0 + g * 32, 118, 48, 16), sk(g * 72, 76, 24, 18), sk(g * 74, 32, -4, 17), sk(g * 58, -6, -28, 14), P(g * 30, -44, -50), tie + P(g * 6, 1, -5)],
             [r(1, 126, 18), sk(x0 + g * 28, 116, 8, 17), sk(g * 60, 76, -18, 19), sk(g * 56, 30, -38, 17), sk(g * 40, -8, -50, 14), P(g * 19, -46, -60), tie + P(g * 3, 1, -9)],
             [r(0, 122, -8), sk(x0 + g * 8, 108, -28, 17), sk(g * 14, 76, -46, 18), sk(g * 10, 30, -58, 17), sk(g * 6, -8, -62, 14), P(g * 3, -46, -68), tie + P(0, 1, -12)]]
        H.sheet(K, 9, t=3.6, nv=18, sub=4, open_=2, jag=0, vary=0, root=.12, dark=.16, tone=0.0)
        # 귀 뒤로 넘어가다 흘러내린 가는 가닥
        H.one([sk(g * 78, 26, 40, 11), sk(g * 78, 2, 18, 12), P(g * 66, -44, 2), P(g * 58, -84, 6), P(g * 54, -118, 18)], 13, 6, m=11, roll=g * -10, root=.5, peak=.4)
    # 앞머리: 이마를 가르고 광대를 스쳐 턱까지 (넓은 두 장이 끝에서 갈라진다)
    for g, l in ((1, 0), (-1, -10)):
        H.sheet([[sk(x0 + g * .5, 98, 119, 3), sk(x0 + g * 15, 90, 128, 17), sk(g * 43, 58, 130, 19), sk(g * 62, 14, 114, 15), P(g * 66, -38, 108), P(g * 56, -88 + l, 110)],
                 [sk(x0 + g * .5, 108, 105, 3), sk(x0 + g * 24, 98, 114, 18), sk(g * 63, 56, 108, 20), sk(g * 76, 4, 86, 15), P(g * 73, -56, 86), P(g * 63, -114 + l, 94)],
                 [sk(x0 + g * .5, 116, 90, 3), sk(x0 + g * 34, 104, 94, 18), sk(g * 73, 56, 86, 18), sk(g * 81, 4, 64, 13), P(g * 75, -56, 66), P(g * 66, -104 + l, 78)]], 4, t=6, nv=17, open_=.55, jag=.05, vary=.10, root=.14, dark=.16, width=[.8, 1.25, 1.1, .75])
        H.one([sk(x0 + g * .5, 97, 120, 4), sk(x0 + g * 13, 90, 131, 19), fa(g * 35, 52, 18), fa(g * 48, 18, 12), fa(g * 48, -12, 9)], 12, 7, m=13, roll=g * -12, root=.5, peak=.34)
    H.one([sk(x0 + 1, 97, 119, 4), sk(2, 89, 133, 20), fa(-9, 54, 17), fa(-13, 28, 11), fa(-9, 8, 9)], 9, 5, m=12, root=.5, peak=.34)
    # 묶은 머리: 등으로 내려간다
    H.group = 'tail'
    for i, (x, z, w, l, t) in enumerate(((0, -4, 36, 300, 17), (12, 2, 27, 258, 13), (-12, 1, 27, 276, 13), (4, -12, 25, 226, 12), (-5, 8, 22, 318, 10))): H.one([tie + P(x * .25, 4, z * .3), tie + P(x * .8, -24, z - 14), tie + P(x * 1.3, -100, z - 26), tie + P(x * 1.2, -l * .70, z - 21), tie + P(x * .5 + 5, -l, z - 6)], w, t, m=14, roll=x * .6, root=.5, peak=.40)
    H.group = 'cord'; H.cord(tie + P(0, -4, -3), 12.5, 15)
    return H.done()
STYLE = {'hero': hero, 'maro': maro, 'garam': garam}
