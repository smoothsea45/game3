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
    def fa(s, x, y, h=0):
        """앞에서 본 얼굴 겉 (턱 밑처럼 앞면이 없는 자리는 그 위의 겉에서 잰다: 안 그러면 목 쪽으로 꺾여 들어간다)"""
        for q in np.arange(y, 1e-6 + max(y, 0), 3.0):
            z = float(s.S.z(x, q))
            if z > 78: break
        return np.array([x, y, z + h])
    def out(s, p):
        """머리 가운데에서 바깥 방향 (목 아래로는 옆으로만)"""
        q = p - s.S.C / MM; q = q * np.array([1, 1, 1.0]); q[..., 1] = np.where(q[..., 1] < 0, q[..., 1] * .35, q[..., 1]); return nrm(q)

def spline(P, m):
    P = np.array(P, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; l = l / l[-1]; u = np.linspace(0, 1, m)
    # 매끈한 곡선(Catmull-Rom 모양의 3차 허밋)
    T = np.gradient(P, l, axis=0) if len(P) > 2 else np.repeat((P[1:] - P[:-1]), 2, 0); i = np.clip(np.searchsorted(l, u, 'right') - 1, 0, len(P) - 2); h = (l[i + 1] - l[i])[:, None]; t = ((u - l[i])[:, None]) / h
    return (2 * t ** 3 - 3 * t ** 2 + 1) * P[i] + (t ** 3 - 2 * t ** 2 + t) * h * T[i] + (-2 * t ** 3 + 3 * t ** 2) * P[i + 1] + (t ** 3 - t ** 2) * h * T[i + 1]

LOD = 1      # .5 = 멀리서 보는 성긴 머리
PARTS = {'': 0, 'brow': 1, 'tail': 2, 'cord': 3, 'beard': 4, 'cloth': 5, 'braid': 6, 'pin': 7, 'tie': 8}      # tail 등으로 늘어진 머리, braid 어깨 앞으로 늘어진 땋은 머리, tie 그 끝 끈, cloth 천, pin 비녀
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
        P = np.array([q if isinstance(q, np.ndarray) else np.array(q[1:], float) if q[0] == 'p' else s.sc.pt(np.float64(q[0]), np.float64(q[1]), q[2]) for q in K]); s.k += 1; o.pop('brow', 0); q = lock(P, o.pop('out', None) or s.sc.out, w, t, id=s.k, **{'tone': s.rng.normal() * .045, **o}); q['part'] = np.full(len(q['v']), PARTS[s.group]); s.L.append(q); return s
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
    def ball(s, c, R, ax=(0, 1, 0), flat=1.0, tone=-.22, n=14, m=8):
        """속을 채우는 공 (쪽·상투의 속)"""
        n, m = (n, m) if LOD == 1 else (8, 5); a, b = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(-np.pi / 2, np.pi / 2, m)); ax = nrm(np.array(ax, float)); e1 = nrm(np.cross(ax, [.12, .3, 1.])); e2 = np.cross(ax, e1); d = (np.cos(b) * np.cos(a))[..., None] * e1 + (np.cos(b) * np.sin(a))[..., None] * e2 + (np.sin(b) * flat)[..., None] * ax; v = (np.array(c, float) + d * R).reshape(-1, 3); nn = nrm(d.reshape(-1, 3)); t = grid(m, n + 1); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); t = t if (f * nn[t[:, 0]]).sum() > 0 else t[:, ::-1]
        s.k += 1; s.L.append(dict(v=v, n=nn, root=np.repeat(np.array(c, float)[None], len(v), 0), uv=np.stack([a / 2 / np.pi * 6 % 1, b / np.pi + .5], -1).reshape(-1, 2), tri=t, tone=np.full(len(v), tone), id=np.full(len(v), s.k), part=np.full(len(v), PARTS[s.group]))); return s
    def coil(s, c, R, ax=(0, 1, 0), n=7, turn=.55, flat=.9, w=1.18, t=.30, low=-58, high=74, hand=1, a0=0, jit=.10):
        """쪽·당고·상투: 공 둘레를 비스듬히 감아 올라가 꼭대기에서 모이는 굵은 다발 n개. ax = 꼭대기 방향, low·high = 감는 위도, w·t = 고르게 나눈 폭·반지름에 대한 폭·두께"""
        c = np.array(c, float); ax = nrm(np.array(ax, float)); e1 = nrm(np.cross(ax, [.12, .3, 1.])); e2 = np.cross(ax, e1); s.ball(c, R * .90, ax, flat); out = lambda Q: nrm((Q - c) / np.array([1, 1, 1.]))
        for i in range(n):
            j = s.rng.normal(size=2) * jit; K = []
            for u in np.linspace(0, 1, 7): la = np.radians(low + (high - low) * u ** .9); lo = a0 + hand * (2 * np.pi * (i / n + turn * u) + j[0]); k = R * (1 + .05 * j[1]); K.append(c + ((np.cos(lo) * e1 + np.sin(lo) * e2) * np.cos(la) + ax * np.sin(la) * flat) * k)
            s.one(K, 2 * np.pi * R / n * w, R * t, m=12, out=out, root=.70, peak=.36, tip=.22, blunt=1)
        return s
    def plait(s, P, w, n, t=.42, thin=.45, out=None, end=0):
        """땋은 머리: 등뼈 P를 따라 좌우에서 번갈아 가운데로 접혀 드는 통통한 마디 n개. thin = 끝에서 가늘어지는 만큼 → 끝 자리와 방향"""
        Q = spline(P, 8 * n + 1); T = nrm(np.gradient(Q, axis=0)); o = out or s.sc.out; U = o(Q); U = nrm(U - T * (U * T).sum(1, keepdims=True)); X = np.cross(T, U); L = np.linalg.norm(np.diff(Q, axis=0), axis=1).sum() / n
        for i in range(n):
            g = 1 if i % 2 else -1; j = min(8 * n, 8 * i + 4); c, a, u, x = Q[j], T[j], U[j], X[j]; k = 1 - thin * (i / n) ** 1.4; W = w * k; H = W * t
            s.one([c + x * g * W * .40 - a * L * 1.05 - u * H * .25, c + x * g * W * .43 - a * L * .30 + u * H * .30, c + x * g * W * .24 + a * L * .50 + u * H * .50, c - x * g * W * .10 + a * L * 1.15 + u * H * .22, c - x * g * W * .30 + a * L * 1.55 - u * H * .25], W * .56, H * .95, m=9, out=lambda q, u=u, x=x, g=g: np.repeat((nrm(u + x * g * .45))[None], len(q), 0), root=.55, peak=.45, tip=.35, blunt=1, tone=s.rng.normal() * .03 - .02)
        return Q[-1], T[-1]
    def strip(s, rows, tone=0.0):
        """천 조각: 줄마다 점들 rows[i][k] → 양면으로 보이는 판 (머리에 묶은 끈·리본)"""
        V = np.array(rows, float); r, c = V.shape[:2]; du, dv = np.gradient(V, axis=0), np.gradient(V, axis=1); n = nrm(np.cross(du, dv) + 1e-9).reshape(-1, 3); v = V.reshape(-1, 3); t = grid(r, c); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = n if (f * n[t[:, 0]]).sum() > 0 else -n; a, b = np.meshgrid(np.linspace(0, 1, c), np.linspace(0, 1, r)); s.k += 1; s.L.append(dict(v=v, n=n, root=v, uv=np.stack([a, b], -1).reshape(-1, 2), tri=t, tone=np.full(len(v), tone) - .12 * (np.abs(a.ravel() - .5) > .42), id=np.full(len(v), s.k), part=np.full(len(v), PARTS[s.group]))); return s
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

def flip(K): return [[np.array(q, float) * np.array([-1, 1, 1]) for q in k] for k in K]
LINE = lambda *r: (lambda a: np.interp(np.abs(a), [0, 40, 60, 76, 86, 100, 114, 136, 180], r))      # 머리선: 이마 가운데 → 귀 → 목덜미 (가마에서 내려온 각)

def haemi(f):
    """해미: 밤색 머리를 가운데서 갈라 귀 위로 부풀려 넘기고 정수리 뒤에 크게 틀어 올렸다. 귀 앞과 목덜미에 흘러내린 잔머리"""
    c = Scalp(f, 20); H = Hair(c, 21); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(64, 68, 76, 76, 70, 72, 100, 120, 124), lambda a, r: 4 + 0 * a); B = P(0, 122, -46); x0 = 3; into = lambda x, y, z: B + P(x, y, z)
    for g in (1, -1):      # 앞에서 뒤로 부풀려 넘긴 결: 가르마·이마 옆·관자놀이·귀 위·귀 뒤·목덜미 → 틀어 올린 자리
        K = [[sk(x0 + g * .3, 101, 114, 2), sk(x0 + g * 3, 112, 94, 9), sk(g * 13, 121, 58, 14), sk(g * 14, 124, 14, 14), sk(g * 8, 124, -14, 10), into(g * 4, -4, 22)],
             [sk(x0 + g * .5, 97, 119, 2), sk(x0 + g * 17, 99, 116, 16), sk(g * 44, 98, 88, 21), sk(g * 48, 104, 36, 19), sk(g * 30, 118, -8, 13), into(g * 13, -10, 20)],
             [sk(x0 + g * .5, 92, 124, 2), sk(x0 + g * 26, 82, 121, 17), sk(g * 62, 66, 92, 22), sk(g * 73, 70, 40, 20), sk(g * 50, 92, -16, 15), into(g * 22, -14, 10)],
             [sk(x0 + g * 1.5, 86, 128, 1), sk(x0 + g * 30, 66, 126, 15), sk(g * 72, 40, 90, 20), sk(g * 81, 38, 40, 20), sk(g * 62, 66, -18, 16), into(g * 27, -20, 0)],
             [sk(g * 48, 40, 126, 0), sk(g * 70, 26, 96, 12), sk(g * 81, 10, 66, 16), sk(g * 81, 8, 26, 18), sk(g * 62, 40, -26, 16), into(g * 26, -26, -8)],
             [sk(g * 72, -36, 18, 0), sk(g * 70, -22, 2, 10), sk(g * 64, -4, -16, 14), sk(g * 50, 34, -40, 16), into(g * 19, -32, -12)],
             [sk(g * 40, -80, -14, 0), sk(g * 40, -52, -34, 9), sk(g * 36, -10, -52, 14), sk(g * 26, 46, -56, 16), into(g * 11, -36, -13)],
             [sk(g * 3, -88, -8, 0), sk(g * 4, -56, -44, 9), sk(g * 4, -10, -62, 14), sk(g * 3, 48, -62, 16), into(g * 2, -38, -12)]]
        H.sheet(K, 10, t=4.6, nv=18, sub=4, open_=2, jag=0, vary=0, root=.10, dark=.14)
        # 귀 앞으로 흘러내린 잔머리: 볼을 감싸듯 안으로 말린다
        H.one([sk(g * 55, 48, 118, 6), sk(g * 72, 20, 96, 14), sk(g * 78, -20, 88, 13), sk(g * 74, -54, 88, 10), sk(g * 62, -72, 98, 9)], 17, 8, m=13, roll=g * -10, root=.45, peak=.42, tip=.05)
        H.one([sk(g * 66, 34, 100, 6), sk(g * 78, 4, 80, 13), sk(g * 80, -32, 72, 11), sk(g * 74, -58, 74, 10)], 12, 6, m=11, roll=g * -8, root=.45, peak=.4)
        H.one([sk(g * 40, -58, -24, 6), sk(g * 47, -84, -14, 11), P(g * 50, -108, -8), P(g * 46, -122, 0)], 10, 5, m=10, root=.5, peak=.4)
    # 이마 옆으로 흐르는 짧은 앞머리
    H.one([sk(x0, 94, 121, 4), sk(-8, 84, 130, 17), fa(-26, 58, 17), fa(-40, 38, 11), fa(-52, 26, 9)], 20, 8, m=12, roll=8, root=.45, peak=.42); H.one([sk(x0 + 1, 94, 121, 4), sk(12, 86, 130, 16), fa(26, 62, 15), fa(39, 44, 10), fa(50, 34, 8)], 16, 7, m=12, roll=-8, root=.45, peak=.42)
    H.coil(B, 41, ax=(0, .80, -.60), n=6, turn=.62, flat=.88, hand=-1)      # 틀어 올린 머리
    # 머릿수건: 앞머리와 튼 머리 사이로 귀 뒤까지 두른 흰 띠
    H.group = 'cloth'; d = np.linspace(-1, 1, 7) if LOD == 1 else np.linspace(-1, 1, 3); T = lambda q, w, h: [sk(94 * np.sin(q), 14 + 104 * np.cos(q), 34 - 36 * (1 - np.cos(q)) + w * x, h + 2.4 * (1 - x * x) - 5.0 * abs(x) ** 5) for x in d]; H.strip([T(q, 15 - 5 * abs(q) / 2, 20.5 + 6.5 * sm(.1, .7, abs(q)) - 18 * sm(1.35, 1.95, abs(q))) for q in np.radians(np.linspace(-112, 112, 41 if LOD == 1 else 17))]); H.group = ''
    return H.done()

def nuri(f):
    """누리: 뒤로 빗어 넘겨 귀밑에서 밖으로 말리는 적갈색 머리, 끝을 말아 올린 콧수염, 뾰족한 턱수염 (모자는 옷에서)"""
    c = Scalp(f, 22); H = Hair(c, 31); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(66, 68, 73, 72, 68, 70, 100, 118, 122), lambda a, r: 4 + 0 * a); big = dict(root=.60, peak=.45, blunt=1)
    H.sheet([[(74, 44, 5), (80, 74, 15), (84, 98, 18), (82, 118, 24), (76, 126, 38)], [(112, 40, 5), (116, 80, 17), (118, 108, 20), (114, 130, 27), (108, 136, 44)], [(180, 38, 5), (180, 84, 19), (180, 114, 22), (180, 138, 28), (180, 146, 46)], [(248, 40, 5), (244, 80, 17), (242, 108, 20), (246, 130, 27), (252, 136, 44)], [(286, 44, 5), (280, 74, 15), (276, 98, 18), (278, 118, 24), (284, 126, 38)]], 11, t=9, nv=16, open_=.72, jag=.08, vary=.08, tone=-.06)
    H.sheet([[(66, 44, 7), (76, 72, 20), (80, 94, 27), (76, 110, 36)], [(180, 40, 8), (180, 80, 26), (180, 108, 33), (180, 128, 50)], [(294, 44, 7), (284, 72, 20), (280, 94, 27), (284, 110, 36)]], 9, t=10, open_=.68, jag=.10, vary=.12, flick=12)
    for g in (1, -1):      # 구레나룻
        H.one([sk(g * 66, 46, 100, 4), sk(g * 77, 14, 82, 12), sk(g * 78, -22, 74, 8), sk(g * 73, -40, 78, 4)], 20, 7, m=10, roll=g * -8, root=.7, peak=.35); H.one([sk(g * 60, 48, 110, 3), sk(g * 72, 22, 94, 9), sk(g * 73, 0, 92, 6)], 14, 6, m=8, root=.7, peak=.35)
    H.group = 'beard'
    for g in (1, -1):      # 콧수염: 넓게 뻗다가 끝을 위로 돌돌 말았다
        H.one([fa(g * .5, -50, 1), fa(g * 9, -52, 9), fa(g * 22, -57, 14), fa(g * 37, -58, 15), fa(g * 50, -49, 17), fa(g * 55, -37, 20), fa(g * 48, -31, 23), fa(g * 43, -37, 22)], 15.5, 11, m=18, roll=g * 6, root=.55, peak=.28, tip=.16, blunt=1)
        H.one([fa(g * 3, -47.5, 1), fa(g * 13, -49, 9), fa(g * 28, -53, 13), fa(g * 42, -52, 14), fa(g * 51, -43, 18)], 9, 8, m=12, roll=g * -4, root=.5, peak=.4, blunt=1, tone=.03)
    H.one([fa(0, -73, 0), fa(0, -81, 7), P(0, -98, 150), P(0, -118, 152), P(0, -136, 146)], 19, 12, m=12, root=.55, peak=.35, tip=.05)      # 턱수염
    for g in (1, -1): H.one([fa(g * 5, -76, 0), fa(g * 8, -86, 7), P(g * 7.5, -104, 146), P(g * 3.5, -124, 147)], 13, 9, m=10, roll=g * 14, root=.55, peak=.38)
    return H.done()

def beom(f):
    """범: 관자놀이가 벗겨진 쇳빛 짧은 머리를 뒤로 쓸어 넘겼다. 턱을 따라 짧고 거친 수염, 팔자로 처진 콧수염, 숯검댕 눈썹"""
    c = Scalp(f, 22); H = Hair(c, 41); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(lambda a: np.interp(np.abs(a), [0, 14, 30, 46, 62, 76, 86, 100, 114, 136, 180], [58, 56, 46, 52, 70, 74, 69, 70, 98, 118, 122]), lambda a, r: 5 + 0 * a)
    # 뒷덜미와 옆: 짧게 쳐서 아래로 눕고 끝이 거칠다
    H.sheet([[(66, 52, 5), (76, 72, 13), (82, 88, 14), (80, 102, 13)], [(108, 44, 6), (114, 76, 15), (117, 100, 14), (114, 118, 16)], [(180, 42, 6), (180, 82, 17), (180, 110, 13), (180, 132, 17)], [(252, 44, 6), (246, 76, 15), (243, 100, 14), (246, 118, 16)], [(294, 52, 5), (284, 72, 13), (278, 88, 14), (280, 102, 13)]], 15, t=7, open_=.66, jag=.12, vary=.10, flick=5, tone=-.05)
    # 이마에서 뒤로 넘긴 굵은 결: 머리선에 낮게 붙어 나와 정수리에서 높아지고 뒤통수에서 뻗친다
    S_ = [[sk(66, 54, 104, -1), sk(72, 62, 84, 7), sk(75, 68, 42, 15), sk(68, 60, -12, 20), P(60, 30, -62)], [sk(47, 95, 96, -1), sk(51, 100, 80, 7), sk(52, 106, 36, 17), sk(46, 92, -26, 22), P(38, 52, -84)], [sk(22, 98, 114, -1), sk(24, 110, 100, 8), sk(24, 126, 50, 19), sk(20, 112, -24, 24), P(14, 66, -94)]]
    H.sheet(S_ + [[sk(0, 92, 124, -1), sk(0, 108, 108, 9), sk(0, 130, 52, 20), sk(0, 114, -26, 25), P(1, 70, -96)]] + flip(S_[::-1]), 8, t=4.4, nv=18, open_=.64, jag=.12, vary=.14, flick=6, root=.30, dark=.22, width=[1.2, .8, 1.5, 1.0, .7, 1.4, .9, 1.1])
    for x0, dx, w, h in ((7, -7, 21, 30), (-15, -6, 20, 27), (28, 8, 20, 25), (-36, -7, 18, 22)): H.one([sk(x0, 100, 112, 3), sk(x0 + dx * .3, 118, 86, h * .55), sk(x0 + dx * .7, 130, 40, h), sk(x0 + dx, 122, -10, h + 4), P(x0 + dx * 1.4, 112 - abs(x0) * .4, -58)], w, 7, m=13, roll=dx * .8, root=.30, peak=.50)
    for g in (1, -1): H.one([sk(g * 64, 50, 102, 2), sk(g * 73, 26, 92, 8), sk(g * 76, -6, 82, 8), sk(g * 75, -34, 78, 7)], 19, 7, m=10, roll=g * -6, root=.7, peak=.4)      # 구레나룻
    H.group = 'beard'
    def jaw(k, L): return [[sk(74, 6, 74, -2), sk(76, -22, 72, 6 * k), sk(72, -50, 74, 10 * k), P(66, -84 - L * .2, 78)], [sk(68, -30, 96, -2), sk(68, -50, 98, 8 * k), sk(62, -76, 102, 12 * k), P(53, -112 - L * .5, 104)], [sk(50, -55, 124, -2), sk(49, -70, 124, 8 * k), sk(43, -96, 122, 13 * k), P(34, -134 - L * .8, 122)], [fa(20, -82, -2), fa(21, -92, 7 * k), sk(18, -116, 124, 13 * k), P(13, -150 - L, 132)], [fa(0, -84, -2), fa(0, -94, 8 * k), sk(0, -119, 126, 14 * k), P(1, -156 - L, 134)]]
    both = lambda B: B + flip(B[-2::-1])
    H.sheet(both(jaw(.8, 4)), 15, t=8, nv=12, open_=.52, jag=.14, vary=.14, tone=-.08); H.sheet(both(jaw(1.15, -8)), 12, t=9, nv=12, open_=.50, jag=.16, vary=.16, flick=3)
    for g in (1, -1):
        H.one([fa(g * 1, -56, -1), fa(g * 10, -58, 8), fa(g * 22, -66, 13), fa(g * 31, -82, 13), fa(g * 34, -100, 15)], 19, 11, m=12, roll=g * 10, root=.5, peak=.40, blunt=1); H.one([fa(g * 4, -53, -1), fa(g * 14, -55, 8), fa(g * 27, -63, 12), fa(g * 38, -80, 14)], 12, 8, m=10, roll=g * -4, root=.5, peak=.4)
    H.group = 'brow'
    for g in (1, -1):
        for x0, y0, x1, y1, w in ((6, 6.5, 24, 16.5, 9), (15, 10.5, 37, 21.5, 10.5), (27, 15, 49, 22.5, 10), (38, 17.5, 59, 17, 8)): H.one([fa(g * x0, y0, -1), fa(g * (x0 * .6 + x1 * .4), y0 * .5 + y1 * .5 + .5, 6), fa(g * x1, y1, 7)], w, 6, roll=g * -8, m=7, root=.45, peak=.42, brow=1)
    return H.done()

def dodam(f):
    """도담: 짙붉은 머리를 정수리 뒤에서 높이 묶어 삐죽삐죽 뻗쳤다. 이마에는 뾰족한 앞머리"""
    c = Scalp(f, 24, 3); H = Hair(c, 51); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(66, 70, 77, 77, 70, 72, 100, 118, 122), lambda a, r: 4 + 0 * a); B = P(0, 112, -52); into = lambda x, y, z: B + P(x, y, z)
    for g in (1, -1):
        K = [[sk(g * 1, 100, 117, 2), sk(g * 14, 112, 98, 13), sk(g * 26, 124, 56, 17), sk(g * 22, 122, 4, 16), into(g * 9, 4, 14)],
             [sk(g * 30, 90, 117, 2), sk(g * 44, 94, 94, 14), sk(g * 54, 98, 50, 17), sk(g * 40, 106, -4, 16), into(g * 15, 0, 8)],
             [sk(g * 56, 62, 110, 1), sk(g * 69, 58, 84, 11), sk(g * 73, 60, 42, 14), sk(g * 54, 78, -14, 15), into(g * 18, -7, 1)],
             [sk(g * 70, 30, 88, 1), sk(g * 78, 24, 60, 9), sk(g * 78, 26, 20, 13), sk(g * 58, 50, -26, 14), into(g * 17, -14, -5)],
             [sk(g * 73, -30, 16, 0), sk(g * 68, -14, -4, 9), sk(g * 58, 12, -30, 13), sk(g * 40, 48, -46, 14), into(g * 12, -20, -8)],
             [sk(g * 40, -78, -14, 0), sk(g * 38, -46, -36, 9), sk(g * 32, 0, -54, 13), sk(g * 20, 52, -58, 14), into(g * 6, -24, -8)],
             [sk(g * 2, -88, -8, 0), sk(g * 3, -50, -46, 9), sk(g * 3, 0, -62, 13), sk(g * 2, 54, -64, 14), into(g * 1, -25, -8)]]
        H.sheet(K, 8, t=5.2, nv=16, sub=4, open_=2, jag=0, vary=0, root=.10, dark=.14)
        H.one([sk(g * 60, 56, 108, 5), sk(g * 73, 28, 92, 12), sk(g * 77, -8, 84, 10), sk(g * 72, -48, 88, 9)], 19, 8, m=11, roll=g * -8, root=.55, peak=.38); H.one([sk(g * 68, 40, 92, 5), sk(g * 78, 10, 72, 11), sk(g * 78, -22, 66, 9)], 14, 7, m=9, roll=g * -6, root=.55, peak=.38)
    # 앞머리: 정수리 앞에서 쏟아지는 뾰족한 다발. 왼쪽으로 쏠렸다
    for a, b, d, e, w in (((-6, 108, 108), (-22, 84, 24), (-34, 52, 17), (-44, 20, 9), 24), ((-2, 110, 106), (-8, 86, 27), (-16, 52, 19), (-25, 14, 9), 25), ((4, 110, 106), (10, 86, 26), (9, 56, 19), (2, 26, 11), 19), ((8, 108, 107), (26, 84, 24), (36, 52, 17), (42, 16, 9), 26), ((12, 104, 108), (42, 76, 21), (55, 44, 14), (61, 6, 8), 21), ((-12, 104, 108), (-40, 78, 21), (-53, 50, 14), (-60, 18, 8), 18)): H.one([sk(*a, 6), fa(*b), fa(*d), fa(*e)], w, 10, m=11, root=.60, peak=.38, tip=.03)
    # 머리에 동인 띠: 앞머리를 눌러 이마 위로 지나 묶은 머리 밑에서 맨다. 끝 두 가닥이 뒤로 늘어진다
    H.group = 'cloth'; d = np.linspace(-1, 1, 7) if LOD == 1 else np.linspace(-1, 1, 3); wd = lambda a: np.interp(abs(a), [0, 40, 62, 90, 180], [24.5, 24, 21.5, 20.5, 19.5]); H.strip([[sk(88 * np.sin(np.radians(a)), 67 - 20 * (1 - np.cos(np.radians(a))) + 11 * x, 100 * np.cos(np.radians(a)), wd(a) + 2.6 * (1 - x * x) - 4.5 * abs(x) ** 5) for x in d] for a in np.linspace(-180, 180, 65 if LOD == 1 else 27)])
    for g, l in ((1, 62), (-1, 74)): H.strip([[sk(g * (5 + 15 * t_) + w_ * (1 - .3 * t_), 24 - l * t_, -92, 22 + 9 * np.sin(2.2 * t_)) for w_ in np.linspace(-9, 9, 3)] for t_ in np.linspace(0, 1, 9 if LOD == 1 else 4)])
    H.group = ''
    # 묶은 머리: 사방으로 뻗친 굵은 가시
    H.group = 'cord'; H.cord(B + P(0, 6, -6), 17, 17); H.group = ''
    for x, y, z, w, l in ((0, .95, -.55, 40, 118), (.55, .80, -.62, 36, 112), (-.55, .82, -.60, 36, 116), (.95, .30, -.62, 34, 104), (-.95, .32, -.60, 34, 108), (.36, .30, -1.1, 40, 128), (-.38, .34, -1.1, 40, 124), (0, -.20, -1.1, 42, 142), (.62, -.45, -.95, 32, 122), (-.60, -.42, -.95, 32, 128)):
        d = nrm(P(x, y, z)); s_ = B + P(0, 8, -8); H.one([s_ + d * 4, s_ + d * l * .30 + P(0, 5, 0), s_ + d * l * .68 + P(0, -2, 0), s_ + d * l + P(0, -20 - 14 * (y < .5), 0)], w, w * .42, m=11, out=lambda q, s_=s_: nrm(q - s_ + P(0, 14, 0)), roll=x * 10, root=.42, peak=.42, tip=.03)
    return H.done()

def hansol(f):
    """한솔: 붉은 더벅머리가 갈기처럼 뒤로 뻗쳤다. 볼을 덮고 가슴께까지 내려온 덥수룩한 수염"""
    c = Scalp(f, 24); H = Hair(c, 61); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(64, 67, 74, 74, 70, 72, 100, 120, 124), lambda a, r: 6 + 0 * a); big = dict(root=.70, peak=.42, blunt=1)
    H.sheet([[(84, 54, 5), (93, 84, 16), (98, 104, 16), (92, 122, 26)], [(130, 50, 5), (134, 92, 20), (136, 116, 18), (130, 138, 30)], [(180, 48, 5), (180, 96, 22), (180, 124, 18), (180, 148, 34)], [(230, 50, 5), (226, 92, 20), (224, 116, 18), (230, 138, 30)], [(276, 54, 5), (267, 84, 16), (262, 104, 16), (268, 122, 26)]], 11, t=10, open_=.58, jag=.12, vary=.12, flick=12, tone=-.06)
    H.sheet([[(78, 34, 7), (90, 64, 23), (95, 86, 28), (88, 102, 42)], [(132, 32, 7), (136, 70, 29), (138, 96, 32), (130, 116, 48)], [(180, 30, 7), (180, 72, 31), (180, 100, 34), (180, 122, 54)], [(228, 32, 7), (224, 70, 29), (222, 96, 32), (230, 116, 48)], [(282, 34, 7), (270, 64, 23), (265, 86, 28), (272, 102, 42)]], 9, t=13, open_=.52, jag=.14, vary=.16, flick=14)
    # 이마에서 뒤로 넘어가는 갈기: 바탕 한 겹 위에 제멋대로 뻗친 다발
    S_ = [[sk(62, 62, 106, -1), sk(71, 70, 84, 12), sk(78, 72, 40, 21), sk(74, 62, -14, 26), P(74, 34, -62)], [sk(40, 88, 114, -1), sk(47, 100, 94, 14), sk(52, 112, 44, 25), sk(48, 98, -20, 30), P(46, 62, -88)], [sk(18, 96, 119, -1), sk(21, 114, 102, 15), sk(24, 134, 50, 28), sk(22, 118, -20, 33), P(16, 80, -100)]]
    H.sheet(S_ + [[sk(-2, 96, 120, -1), sk(-2, 116, 104, 16), sk(-2, 138, 52, 29), sk(-1, 120, -22, 34), P(0, 84, -102)]] + flip(S_[::-1]), 7, t=6.5, nv=18, open_=.60, jag=.14, vary=.16, flick=9, root=.30, dark=.24, width=[1.1, .8, 1.5, 1.0, 1.4, .7, 1.2])
    for x0, y0, dx, w, h, e in ((12, 98, 14, 34, 34, (30, 150, -14)), (-18, 97, -8, 34, 31, (-34, 146, -22)), (38, 90, 12, 28, 27, (66, 118, -18)), (-44, 86, -12, 28, 26, (-74, 108, -20)), (-4, 99, -10, 26, 38, (-10, 164, 6))): H.one([sk(x0, y0, 113 - abs(x0) * .12, 2), sk(x0 + dx * .4, y0 + 20, 92, h * .62), sk(x0 + dx * .9, y0 + 34, 46, h), P(*e)], w, 13, m=13, roll=dx * .7, root=.34, peak=.46, tip=.03)
    H.fan([[(100, 14, 12), (106, 40, 32), (110, 62, 38), (104, 80, 54)], [(180, 10, 14), (180, 40, 36), (180, 66, 43), (180, 86, 62)], [(260, 14, 12), (254, 40, 32), (250, 62, 38), (256, 80, 54)]], 5, 44, 15, jit=(3, 4, 3), roll=9, **big)
    for g in (1, -1):
        H.one([sk(g * 60, 62, 104, 3), sk(g * 73, 50, 84, 17), sk(g * 81, 36, 48, 23), P(g * 100, 26, 8)], 32, 12, m=11, roll=g * -8, **big); H.one([sk(g * 68, 38, 94, 3), sk(g * 78, 18, 74, 14), sk(g * 82, -8, 44, 20), P(g * 97, -26, 14)], 28, 11, m=11, roll=g * -8, **big)
        H.one([sk(g * 67, 40, 98, 2), sk(g * 76, 10, 84, 10), sk(g * 77, -24, 80, 10), sk(g * 74, -48, 80, 12)], 24, 9, m=10, roll=g * -8, root=.7, peak=.4)
        H.one([sk(g * 34, 88, 120, 2), sk(g * 50, 84, 110, 15), sk(g * 66, 62, 98, 17), fa(g * 63, 34, 9)], 19, 8, m=10, root=.6, peak=.4)
    H.one([sk(6, 100, 116, 3), sk(-4, 104, 122, 20), fa(-17, 78, 20), fa(-20, 52, 12)], 16, 8, m=10, root=.6, peak=.4)
    H.group = 'beard'
    def beard(k, up, L, w): return [[sk(77, 8 + up, 62, -2.5), sk(80, -20 + up, 66, 10 * k), sk(76, -54, 70, 18 * k), P(70 * w, -92, 74 + 6 * k), P(60 * w, -120 - L * .3, 78 + 8 * k)], [sk(68, -26 + up, 98, -2.5), sk(69, -48 + up * .5, 100, 12 * k), sk(64, -78, 106, 20 * k), P(56 * w, -116, 112 + 9 * k), P(45 * w, -142 - L * .6, 110 + 10 * k)], [sk(48, -53 + up, 128, -2.5), sk(50, -70 + up * .5, 126, 12 * k), sk(45, -96, 124, 21 * k), P(38 * w, -130, 134 + 10 * k), P(27 * w, -164 - L * .9, 128 + 10 * k)], [fa(24, -76 + up * .5, -2.5), fa(25, -86, 10 * k), sk(23, -110, 126, 22 * k), P(18 * w, -142, 148 + 10 * k), P(12 * w, -180 - L, 138 + 9 * k)], [fa(0, -79 + up * .3, -2.5), fa(0, -89, 11 * k), sk(0, -112, 128, 23 * k), P(1, -145, 151 + 10 * k), P(2, -186 - L, 140 + 9 * k)]]
    both = lambda B: B + flip(B[-2::-1]); H.sheet(both(beard(.75, 0, 0, 1.05)), 13, t=11, nv=14, open_=.62, jag=.12, vary=.14, tone=-.10); H.sheet(both(beard(1.02, -8, -28, .94)), 9, t=14, nv=14, open_=.56, jag=.16, vary=.18, flick=7)
    for g in (1, -1):
        H.one([fa(g * 1, -50, -1), fa(g * 10, -53, 10), fa(g * 27, -60, 17), fa(g * 44, -74, 20), fa(g * 58, -86, 28)], 24, 14, m=12, roll=g * 8, root=.45, peak=.42, blunt=1); H.one([fa(g * 3, -46.5, -1), fa(g * 14, -48, 10), fa(g * 31, -54, 15), fa(g * 48, -64, 20), fa(g * 60, -66, 28)], 14, 10, m=11, roll=g * -4, root=.5, peak=.4, blunt=1)
    H.group = 'brow'
    for g in (1, -1):
        for x0, y0, x1, y1, w in ((9, 11.5, 26, 21.5, 9.5), (18, 15.5, 39, 24.5, 11), (30, 18.5, 51, 21.5, 10.5), (41, 18, 60, 12.5, 8.5)): H.one([fa(g * x0, y0, -1), fa(g * (x0 * .6 + x1 * .4), y0 * .5 + y1 * .5 + 1.2, 6.5), fa(g * x1, y1, 7.5)], w, 6.5, roll=g * -8, m=7, root=.45, peak=.42, brow=1)
    return H.done()

def dolmi(f):
    """돌미: 잿빛 머리를 정수리로 끌어올려 상투를 틀었다. 턱을 따라 두른 짧고 빽빽한 수염 (콧수염은 없다)"""
    c = Scalp(f, 14); H = Hair(c, 71); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(70, 74, 82, 84, 78, 76, 100, 116, 118), lambda a, r: 4 + 0 * a); B = P(0, 143, 32); into = lambda x, y, z: B + P(x * 1.25, y * .8, z)
    for g in (1, -1):
        K = [[sk(g * 1, 82, 126, 0), sk(g * 3, 98, 112, 8), sk(g * 4, 112, 82, 11), into(g * 3, -8, 16)], [sk(g * 34, 78, 122, 0), sk(g * 36, 92, 104, 9), sk(g * 28, 110, 76, 12), into(g * 9, -9, 12)], [sk(g * 62, 54, 104, 0), sk(g * 66, 70, 86, 9), sk(g * 50, 100, 60, 12), into(g * 14, -11, 5)], [sk(g * 76, 18, 76, 0), sk(g * 78, 42, 62, 9), sk(g * 62, 88, 42, 13), into(g * 16, -12, -2)], [sk(g * 74, -28, 20, 0), sk(g * 76, 10, 12, 10), sk(g * 62, 70, 6, 14), into(g * 14, -13, -9)], [sk(g * 42, -74, -12, 0), sk(g * 50, -20, -36, 10), sk(g * 40, 60, -40, 14), into(g * 9, -14, -14)], [sk(g * 2, -84, -6, 0), sk(g * 3, -24, -56, 10), sk(g * 3, 62, -60, 14), into(g * 1, -15, -17)]]
        H.sheet(K, 9, t=4.2, nv=15, sub=4, open_=2, jag=0, vary=0, root=.10, dark=.12)
        H.one([sk(g * 58, 58, 108, 2), sk(g * 70, 34, 92, 7), sk(g * 73, 8, 90, 6)], 11, 5, m=8, root=.5, peak=.4)
    H.group = 'cord'; H.cord(B + P(0, -2, 0), 18, 13); H.group = ''; H.coil(B + P(0, 20, -3), 28, ax=(0, 1, -.25), n=5, turn=.55, flat=.80, t=.34)
    H.group = 'beard'      # 턱수염: 구레나룻에서 턱 밑으로 두툼하게 돌아간다
    def jaw(k, L): return [[sk(78, 16, 68, -2), sk(82, -14, 68, 9 * k), sk(80, -46, 68, 14 * k), P(76, -78 - L * .3, 72)], [sk(76, -34, 92, -2), sk(77, -54, 92, 11 * k), sk(70, -78, 94, 16 * k), P(60, -108 - L * .6, 100)], [sk(60, -68, 114, -2), sk(58, -80, 114, 11 * k), sk(50, -100, 112, 17 * k), P(41, -126 - L * .9, 118)], [sk(32, -84, 134, -2), sk(31, -94, 130, 10 * k), sk(26, -112, 122, 18 * k), P(20, -138 - L, 130)], [fa(0, -87, -2), fa(0, -96, 9 * k), sk(0, -114, 126, 18 * k), P(0, -142 - L, 133)]]
    both = lambda B_: B_ + flip(B_[-2::-1]); H.sheet(both(jaw(.8, 2)), 15, t=9, nv=11, open_=.60, jag=.10, vary=.10, tone=-.08); H.sheet(both(jaw(1.12, -8)), 11, t=11, nv=11, open_=.56, jag=.12, vary=.12, flick=2)
    H.group = 'brow'
    for g in (1, -1):
        for x0, y0, x1, y1, w in ((5, 9.5, 24, 14, 11.5), (15, 11.5, 38, 17, 12.5), (28, 12.5, 52, 15.5, 12), (41, 12, 62, 8, 9.5)): H.one([fa(g * x0, y0, -1), fa(g * (x0 * .6 + x1 * .4), y0 * .5 + y1 * .5 + .6, 7), fa(g * x1, y1, 8)], w, 7, roll=g * -8, m=7, root=.5, peak=.42, brow=1)
    return H.done()

def bori(f):
    """보리: 보릿짚 빛 더벅머리. 동그랗게 부풀어 귀를 덮고, 정수리에 이삭처럼 솟은 가닥"""
    H = Hair(Scalp(f, 28, -5), 81); fa, sk = H.sc.fa, H.sc.sk; P = lambda *q: np.array(q, float); H.cap(LINE(66, 69, 76, 77, 72, 72, 100, 120, 124), lambda a, r: 8 + 0 * a); big = dict(root=.80, peak=.50, blunt=1); b = dict(root=.84, peak=.44)
    H.sheet([[(94, 60, 5), (104, 92, 17), (110, 114, 14), (106, 128, 12)], [(140, 58, 5), (143, 98, 19), (145, 124, 13), (142, 138, 11)], [(180, 58, 5), (180, 100, 20), (180, 128, 13), (180, 142, 11)], [(220, 58, 5), (217, 98, 19), (215, 124, 13), (218, 138, 11)], [(266, 60, 5), (256, 92, 17), (250, 114, 14), (254, 128, 12)]], 9, t=9, open_=.62, jag=.10, vary=.10, flick=-3, tone=-.06)
    H.sheet([[(84, 34, 7), (93, 66, 22), (98, 92, 24), (94, 110, 20)], [(134, 32, 7), (138, 74, 27), (140, 102, 26), (136, 120, 24)], [(180, 32, 7), (180, 76, 29), (180, 106, 27), (184, 126, 26)], [(226, 32, 7), (222, 74, 27), (220, 102, 26), (224, 120, 24)], [(276, 34, 7), (267, 66, 22), (262, 92, 24), (266, 110, 20)]], 9, t=12, open_=.58, jag=.12, vary=.14, flick=4)
    H.fan([[(98, 8, 10), (106, 38, 27), (112, 66, 32), (106, 92, 33)], [(142, 6, 10), (144, 40, 29), (145, 72, 34), (138, 98, 37)], [(180, 5, 10), (180, 40, 29), (180, 74, 35), (186, 102, 39)], [(220, 6, 10), (216, 40, 29), (214, 72, 34), (221, 98, 37)], [(262, 8, 10), (254, 38, 27), (248, 66, 32), (254, 92, 33)]], 7, 46, 14, jit=(3, 5, 2.5), roll=10, **big)
    for g in (1, -1):      # 귀를 덮는 둥근 옆머리
        H.fan([[(g * 64, 38, 11), (g * 75, 70, 24), (g * 82, 96, 24), (g * 84, 116, 13)], [(g * 92, 38, 11), (g * 98, 72, 25), (g * 102, 100, 25), (g * 104, 122, 14)]], 3, 34, 12, jit=(2, 4, 1.5), roll=8, **big)
        H.one([(g * 54, 46, 12), (g * 61, 78, 20), (g * 66, 102, 17), (g * 67, 121, 7)], 25, 10, roll=g * -10, root=.7, peak=.45)
    H.fan([[(58, 10, 12), (66, 38, 28), (72, 62, 30), (76, 84, 28)], [(28, 10, 13), (36, 36, 30), (46, 58, 31), (56, 80, 25)]], 2, 42, 14, jit=(2, 3, 1), roll=8, **big); H.fan([[(-104, 10, 11), (-94, 40, 27), (-88, 66, 29), (-84, 88, 29)], [(-64, 10, 13), (-62, 38, 30), (-62, 62, 31), (-66, 86, 27)], [(-26, 9, 14), (-28, 36, 31), (-36, 58, 32), (-46, 82, 25)]], 3, 44, 15, jit=(2, 3, 1), roll=8, **big)
    # 앞머리: 눈썹 위까지 내려온 한 겹이 들쭉날쭉 갈라진다. 그 위로 몇 가닥
    fr = lambda a, r1, h=0: [(a * .42, 30, 13), (a * .74, 52, 27 + h), (a * .97, 76, 23 + h), (a * 1.04, r1, 11 + h)]
    H.sheet([fr(-66, 104), fr(-42, 100), (fr(-16, 95)), fr(10, 97), fr(36, 95), fr(64, 103)], 9, t=8, nv=14, open_=.50, jag=.16, vary=.09, root=.16, dark=.22)
    H.one([(q * 1.0) if isinstance(q, np.ndarray) else q for q in fr(-29, 96, 4)], 27, 9, m=11, roll=5, tip=.05, **b); H.one(fr(23, 93, 4), 26, 9, m=11, roll=-4, tip=.05, **b); H.one(fr(-4, 88, 5), 20, 8, m=11, roll=3, tip=.05, **b)
    # 정수리에 솟은 가닥
    H.one([(150, 4, 15), (70, 4, 31), (24, 11, 45), (6, 24, 51)], 15, 8, m=11, root=.75, peak=.35, tip=.03); H.one([(170, 6, 15), (160, 8, 30), (156, 20, 42), (160, 33, 45)], 12, 7, m=10, root=.75, peak=.35, tip=.03)
    return H.done()

def goeun(f):
    """고은: 은발을 가운데서 갈라 곱게 빗어 목덜미에 쪽을 찌고 나무 비녀를 꽂았다"""
    c = Scalp(f, 20); H = Hair(c, 91); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(69, 72, 81, 86, 82, 76, 100, 122, 126), lambda a, r: 4 + 0 * a); B = P(0, -46, -72); x0 = 0
    for g in (1, -1):
        r = lambda a, b, z: sk(x0 + g * a, b, z, 2); K = [[r(1, 85, 121), sk(g * 22, 81, 119, 9), sk(g * 58, 53, 108, 12), sk(g * 78, 12, 84, 12), sk(g * 78, -13, 30, 13), sk(g * 57, -31, -20, 12), B + P(g * 16, 6, 18)],
             [r(1, 102, 106), sk(g * 26, 98, 102, 11), sk(g * 65, 69, 86, 14), sk(g * 80, 26, 56, 14), sk(g * 72, 0, 2, 14), sk(g * 46, -22, -40, 13), B + P(g * 14, 11, 12)],
             [r(1, 118, 82), sk(g * 28, 112, 78, 12), sk(g * 67, 79, 54, 16), sk(g * 75, 40, 16, 16), sk(g * 58, 6, -28, 15), sk(g * 34, -16, -52, 13), B + P(g * 11, 15, 8)],
             [r(1, 129, 40), sk(g * 26, 122, 34, 13), sk(g * 60, 86, 12, 17), sk(g * 62, 42, -20, 17), sk(g * 42, 4, -46, 15), sk(g * 22, -14, -60, 13), B + P(g * 7, 17, 5)],
             [r(0, 126, 8), sk(g * 18, 116, -6, 14), sk(g * 38, 82, -32, 17), sk(g * 32, 38, -50, 17), sk(g * 22, 2, -60, 14), sk(g * 10, -14, -66, 12), B + P(g * 2, 18, 3)]]
        H.sheet(K, 9, t=3.0, nv=18, sub=4, open_=2, jag=0, vary=0, root=.10, dark=.14)
        K = [[sk(g * 74, -34, 12, 0), sk(g * 66, -40, -6, 8), sk(g * 48, -46, -26, 11), B + P(g * 17, -2, 14)], [sk(g * 46, -80, -6, 0), sk(g * 42, -70, -22, 8), sk(g * 32, -62, -36, 10), B + P(g * 13, -10, 13)], [sk(g * 2, -88, -6, 0), sk(g * 2, -78, -26, 8), sk(g * 2, -68, -44, 10), B + P(g * 2, -14, 12)]]; H.sheet(K, 4, t=3.0, nv=10, sub=4, open_=2, jag=0, vary=0, root=.12, dark=.14)
        H.one([sk(g * 64, 40, 106, 5), sk(g * 77, 10, 88, 9), sk(g * 78, -22, 80, 8), sk(g * 75, -46, 82, 5)], 9, 5, m=11, roll=g * -8, root=.45, peak=.4)      # 흘러내린 잔머리
    H.coil(B + P(0, -2, -9), 31, ax=(0, -.10, -1), n=6, turn=.60, flat=.72, t=.28)
    H.group = 'pin'; a = np.linspace(-1, 1, 9); C = [B + P(x * 58, 6 + x * 4, -10) for x in a]
    for g in (1, -1): H.one([B + P(0, 5, -13), B + P(g * 30, 5 + g * 3, -13), B + P(g * 50, 5 + g * 5, -13), B + P(g * 57, 5 + g * 6, -13)], 6.5, 5, m=7, root=1, peak=.9, tip=.9, blunt=1, out=lambda q: np.repeat(P(0, .3, -1)[None], len(q), 0))
    H.ball(B + P(60, 11.5, -11), 5.6, tone=.10, n=10, m=7); H.ball(B + P(-58, -1.5, -11), 4.4, tone=0, n=10, m=7)
    return H.done()

def dure(f):
    """두레: 짧고 억센 검은 갈색 머리가 밤송이처럼 위로 뻗쳤다 (밀짚모자는 등에)"""
    c = Scalp(f, 26, 5); H = Hair(c, 101); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(62, 65, 72, 73, 66, 66, 92, 112, 116), lambda a, r: 7 + 0 * a); big = dict(root=.66, peak=.40, tip=.03)
    H.sheet([[(80, 56, 6), (88, 74, 13), (93, 88, 12), (92, 98, 14)], [(130, 54, 6), (134, 80, 15), (135, 98, 12), (132, 110, 15)], [(180, 54, 6), (180, 86, 17), (180, 106, 12), (180, 122, 16)], [(230, 54, 6), (226, 80, 15), (225, 98, 12), (228, 110, 15)], [(280, 56, 6), (272, 74, 13), (267, 88, 12), (268, 98, 14)]], 15, t=7, open_=.56, jag=.14, vary=.14, flick=5, tone=-.06)
    H.sheet([[(82, 38, 8), (92, 58, 21), (97, 74, 25), (92, 86, 34)], [(132, 36, 8), (137, 64, 26), (139, 82, 28), (134, 96, 38)], [(180, 36, 8), (180, 66, 28), (180, 88, 30), (180, 104, 42)], [(228, 36, 8), (223, 64, 26), (221, 82, 28), (226, 96, 38)], [(278, 38, 8), (268, 58, 21), (263, 74, 25), (268, 86, 34)]], 11, t=9, open_=.50, jag=.16, vary=.18, flick=8)
    # 정수리: 저마다 다른 쪽으로 솟은 짧고 굵은 가시
    for i, (a, r, l, w) in enumerate(((10, 40, 27, 32), (48, 44, 25, 31), (-34, 44, 26, 31), (88, 42, 27, 32), (-78, 42, 28, 32), (128, 40, 31, 33), (-122, 40, 30, 33), (176, 40, 33, 34), (30, 14, 30, 32), (-60, 14, 31, 32), (120, 14, 33, 33), (-150, 14, 34, 33))): q = (1 if a >= 0 else -1) * (1 if i % 2 else -1); H.one([(a, max(1, r - 15), 8), (a, r - 4, 9 + l * .42), (a + 3 * q, r + 7, 9 + l * .78), (a + 6 * q, r + 17, 9 + l * 1.05)], w, 13, m=8, roll=(i % 3 - 1) * 7, root=.80, peak=.32, tip=.03)
    # 이마: 짧게 쳐서 앞으로 비죽비죽 내려온 앞머리
    for i, (a, w, r1, h) in enumerate(((-60, 24, 88, 12), (-43, 26, 92, 14), (-25, 27, 86, 18), (-7, 26, 91, 15), (11, 27, 85, 19), (29, 27, 92, 14), (46, 26, 87, 16), (61, 24, 90, 12))): H.one([(a * .72, 44, 8), (a * .90, 58, 21), (a, 73, 22), (a * 1.05 + (i % 2 * 2 - 1) * 2, r1, h)], w, 11, m=9, roll=-a * .10, root=.74, peak=.38, tip=.03)
    for g in (1, -1): H.one([(g * 60, 54, 9), (g * 67, 74, 15), (g * 71, 92, 11), (g * 71, 106, 6)], 17, 7, m=9, roll=g * -6, root=.7, peak=.4); H.one([(g * 72, 54, 9), (g * 77, 74, 15), (g * 80, 88, 14)], 18, 7, m=8, roll=g * -6, root=.7, peak=.4)
    return H.done()

def saem(f):
    """샘: 물빛 도는 짙은 머리를 한 가닥으로 땋아 왼쪽 어깨 앞으로 늘어뜨렸다. 눈썹을 스치는 옆으로 넘긴 앞머리"""
    c = Scalp(f, 22, -4); H = Hair(c, 111); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(66, 69, 76, 77, 71, 72, 100, 121, 126), lambda a, r: 4 + 0 * a); B = P(38, -92, -16); x0 = -14
    r = lambda b, z: sk(x0, b, z, 2)
    K = [[r(94, 122), sk(26, 88, 122, 14), sk(63, 54, 108, 18), sk(79, 18, 86, 17), sk(83, -20, 60, 15), sk(74, -62, 30, 13), B + P(9, 8, 12)],      # 왼쪽(땋은 쪽): 귀를 덮으며 내려와 모인다
         [r(110, 100), sk(30, 106, 94, 16), sk(70, 72, 72, 20), sk(82, 30, 40, 19), sk(78, -16, 14, 17), sk(62, -60, -6, 14), B + P(7, 8, 5)],
         [r(124, 72), sk(30, 118, 62, 17), sk(68, 80, 38, 21), sk(74, 34, 4, 20), sk(62, -14, -22, 18), sk(46, -58, -30, 15), B + P(3, 8, -3)],
         [r(129, 36), sk(22, 122, 26, 18), sk(50, 82, -8, 21), sk(48, 34, -32, 20), sk(38, -14, -46, 18), sk(26, -58, -46, 16), B + P(-3, 7, -7)],
         [r(122, 0), sk(4, 112, -16, 18), sk(12, 78, -40, 20), sk(8, 32, -54, 19), sk(6, -14, -58, 18), sk(6, -60, -52, 16), B + P(-8, 5, -8)],
         [sk(-18, 116, 4, 12), sk(-28, 106, -12, 18), sk(-32, 74, -34, 20), sk(-34, 30, -46, 19), sk(-28, -18, -50, 17), sk(-14, -66, -46, 15), B + P(-11, 1, -7)],
         [sk(-20, 126, 34, 8), sk(-46, 112, 22, 18), sk(-64, 74, 2, 20), sk(-66, 26, -18, 19), sk(-54, -26, -30, 16), sk(-30, -74, -34, 14), B + P(-11, -4, -5)],
         [sk(-20, 124, 70, 3), sk(-52, 102, 60, 17), sk(-74, 66, 42, 19), sk(-80, 20, 16, 17), sk(-68, -36, -6, 14), sk(-38, -82, -18, 12), B + P(-9, -8, -2)],
         [sk(-18, 106, 110, 2), sk(-48, 82, 110, 15), sk(-73, 46, 94, 17), sk(-83, 4, 64, 15), sk(-76, -44, 26, 12), sk(-44, -88, 0, 10), B + P(-6, -10, 2)]]
    H.sheet(K, 17, t=4.2, nv=19, sub=4, open_=2, jag=0, vary=0, root=.10, dark=.14)
    # 앞머리: 오른쪽으로 치우친 가르마에서 왼쪽으로 길게 쓸어 넘긴다
    b = dict(root=.62, peak=.40, tip=.03)
    H.one([sk(x0, 97, 120, 5), sk(0, 90, 130, 21), fa(22, 58, 22), fa(42, 28, 14), fa(56, 2, 9)], 31, 10, m=13, roll=-7, **b); H.one([sk(x0 - 1, 97, 120, 5), sk(-5, 90, 131, 22), fa(7, 60, 22), fa(19, 34, 14), fa(26, 16, 9)], 26, 9, m=13, roll=-5, **b); H.one([sk(x0 + 2, 98, 119, 5), sk(10, 92, 126, 20), fa(38, 62, 21), sk(62, 20, 112, 16), sk(70, -26, 100, 11), sk(64, -60, 104, 8)], 26, 10, m=14, roll=-9, **b)
    H.one([sk(x0 - 2, 97, 120, 5), sk(-24, 90, 126, 19), fa(-40, 58, 20), sk(-62, 22, 112, 14), sk(-72, -22, 98, 11), sk(-67, -58, 100, 9)], 26, 10, m=14, roll=9, **b); H.one([sk(x0 - 1, 97, 120, 5), sk(-20, 90, 129, 20), fa(-27, 60, 20), fa(-38, 34, 13), fa(-46, 14, 9)], 22, 9, m=12, roll=6, **b)
    # 관자놀이를 덮는 뒤쪽 앞머리 (쓸어 넘긴 다발과 땋은 머리 사이에 맨살 띠가 남지 않게)
    b2 = {**b, 'root': 1.05}; H.one([sk(x0 + 4, 97, 118, 5), sk(24, 84, 126, 17), sk(54, 58, 117, 18), sk(75, 18, 98, 15), sk(80, -26, 82, 11), sk(74, -66, 84, 8)], 38, 9, m=14, roll=-9, **b2); H.one([sk(x0 - 3, 96, 119, 5), sk(-33, 80, 123, 17), sk(-59, 53, 112, 17), sk(-76, 12, 93, 14), sk(-79, -34, 80, 11), sk(-72, -76, 84, 8)], 37, 9, m=14, roll=9, **b2)
    # 오른쪽 귀 앞으로 흘러내린 긴 옆머리
    H.one([sk(-66, 48, 96, 8), sk(-79, 10, 76, 16), sk(-80, -40, 66, 13), P(-72, -92, 70), P(-64, -128, 82)], 18, 8, m=13, roll=8, root=.45, peak=.42)
    # 땋은 머리
    H.group = 'braid'; W_ = [B + P(-2, 4, 0), B + P(12, -10, 12), P(62, -122, 22), P(74, -148, 52), P(72, -186, 78), P(66, -236, 86), P(62, -288, 84), P(61, -326, 82)]
    e, d = H.plait(W_, 42, 13, t=.46, thin=.42, out=lambda q: nrm(np.stack([q[..., 0] * 0 + .45, q[..., 1] * 0 + .12, np.where(q[..., 1] > -130, .4, 1.) + 0 * q[..., 0]], -1)))
    H.group = 'tie'; H.cord(e + P(0, 1, 0), 9.5, 13); H.group = 'braid'
    for x, z, l, w in ((0, 0, 46, 21), (7, 3, 38, 14), (-7, 2, 40, 14)): H.one([e + P(x * .3, 0, z), e + P(x * .8, -l * .4, z + 3), e + P(x * .6, -l, z)], w, 9, m=8, root=.5, peak=.42, out=lambda q: np.repeat(P(.3, .1, 1)[None], len(q), 0))
    return H.done()

def aram(f):
    """아람: 투구 밑으로 단정히 드러난 갈색 머리, 짧은 구레나룻, 반듯한 콧수염"""
    c = Scalp(f, 22); H = Hair(c, 121); fa, sk = c.fa, c.sk; P = lambda *q: np.array(q, float); H.cap(LINE(64, 67, 73, 73, 68, 70, 98, 118, 122), lambda a, r: 4 + 0 * a)
    H.sheet([[(76, 44, 5), (82, 72, 13), (86, 92, 14), (84, 106, 14)], [(112, 42, 5), (116, 78, 15), (118, 104, 14), (115, 122, 16)], [(180, 40, 5), (180, 82, 17), (180, 112, 14), (180, 137, 18)], [(248, 42, 5), (244, 78, 15), (242, 104, 14), (245, 122, 16)], [(284, 44, 5), (278, 72, 13), (274, 92, 14), (276, 106, 14)]], 15, t=7, nv=15, open_=.74, jag=.08, vary=.06, flick=4, tone=-.04)
    for g in (1, -1): H.one([sk(g * 66, 46, 100, 3), sk(g * 76, 18, 84, 9), sk(g * 77, -16, 76, 7), sk(g * 75, -34, 76, 4)], 20, 6, m=10, roll=g * -6, root=.75, peak=.35, blunt=1); H.one([sk(g * 60, 50, 108, 3), sk(g * 72, 24, 94, 8), sk(g * 74, 4, 90, 5)], 14, 5, m=8, root=.7, peak=.35)
    H.group = 'beard'
    for g in (1, -1): H.one([fa(g * .5, -51, 0), fa(g * 8, -53, 7), fa(g * 18, -58, 9.5), fa(g * 27, -65, 9), fa(g * 32, -71, 8)], 13, 8, m=12, roll=g * 6, root=.65, peak=.35, blunt=1); H.one([fa(g * 2, -48.5, 0), fa(g * 11, -50, 6.5), fa(g * 22, -55, 8.5), fa(g * 30, -61, 8)], 9, 6, m=10, roll=g * -4, root=.6, peak=.4, blunt=1, tone=.03)
    return H.done()
def tints(h, look, cord=(.62, .20, .16)):
    """정점마다의 빛깔(선형): 머리털은 덩어리마다 짙고 옅게, 끈·비녀는 제 빛깔"""
    from toon import lin
    k = np.clip(1 + h['tone'][:, None], .2, 1.6); c = lin(look['hair']) * k
    for q, v in ((PARTS['cord'], cord), (PARTS['tie'], cord), (PARTS['cloth'], look.get('cloth', (.90, .86, .76))), (PARTS['pin'], look.get('pin', (.46, .27, .15)))): c = np.where((h['part'] == q)[:, None], lin(v) * (k if q in (5, 7) else 1), c)
    return c

STYLE = {'hero': hero, 'maro': maro, 'garam': garam, 'haemi': haemi, 'nuri': nuri, 'beom': beom, 'dodam': dodam, 'hansol': hansol, 'dolmi': dolmi, 'bori': bori, 'f2': goeun, 'm1': dure, 'f1': saem, 'm2': aram}
