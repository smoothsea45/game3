"""만화풍 머리: VROID=<원본 자리> python tools/people/heads.py [이름…]  → assets/people/<이름>.bin 의 머리를 갈아 끼우고 <이름>_f.webp(살갗) · <이름>_e.webp(눈·눈썹)를 굽는다
  밑바탕은 VRoid의 CC0 머리(vroid.py). 얼굴형을 사람마다 빚고(shape) → 옛 목 그루터기에 이어 붙이고(graft) → 살갗·눈동자·눈썹을 그리고 → 머리털 다발을 골라 얹는다.
  몸·옷은 build.py가 만든 그대로. 이미 갈아 끼운 파일에 다시 돌려도 된다(목 그루터기를 stub으로 남겨 둔다)."""
import bpy, json, math, os, struct, sys, time      # bpy를 먼저 불러야 mathutils가 있다
import numpy as np
from PIL import Image
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter, distance_transform_edt
from scipy.spatial import cKDTree
import layers, pack, vroid
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('OUT', os.path.join(HERE, '../../assets/people')); SRC = os.environ.get('SRC', OUT)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
lin = lambda c: np.where(np.asarray(c, float) <= .04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
hexc = lambda h: lin([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) if isinstance(h, str) else lin(h)
nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# ───────── 그림 자리 (왼쪽 위에서 x, y, 폭, 높이)
FS, FH = 1024, 1280; RECT = {'face': (0, 0, 1024, 1024), 'mouth': (0, 1024, 256, 256), 'white': (256, 1024, 320, 160), 'neck': (576, 1024, 256, 256), 'scalp': (836, 1028, 88, 120), 'plain': (836, 1156, 88, 120)}
EW, EH = 1024, 512; ERECT = {'iris': (0, 0, 256, 256), 'lash': (512, 0, 512, 128), 'brow': (512, 128, 512, 128), 'line': (0, 256, 1024, 256)}

# ───────── 그물 다루기
def tree(P, T): return BVHTree.FromPolygons([tuple(p) for p in np.asarray(P, float).tolist()], [tuple(t) for t in np.asarray(T, int).tolist()], all_triangles=True)
def weld(P, e=2e-5): _, w = np.unique(np.round(P / e).astype(np.int64), axis=0, return_inverse=True); return w.reshape(-1)
def normals(P, T, w=None):
    """자리가 같은 점은 한 법선 (각 넓이로 무게를 준다)"""
    w = weld(P) if w is None else w; a = P[T]; f = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); N = np.zeros((w.max() + 1, 3)); f1 = nrm(f)
    for k in range(3): e1, e2 = nrm(a[:, (k + 1) % 3] - a[:, k]), nrm(a[:, (k + 2) % 3] - a[:, k]); np.add.at(N, w[T[:, k]], f1 * np.arccos(np.clip((e1 * e2).sum(1), -1, 1))[:, None])
    return nrm(N)[w]
def clip(A, T, d):
    """d(점마다 값) ≥ 0 인 쪽만 남긴다. A = 점마다 딸린 값(자리·그림 자리·표정…)을 한 줄로 이은 것. 돌려줌: 새 A, 새 T, 잘린 가장자리 점 번호"""
    A = [a for a in A]; out = []; cut = {}; rim = set()
    def mid(i, j):
        k = (min(i, j), max(i, j))
        if k not in cut: t = d[i] / (d[i] - d[j]); cut[k] = len(A); A.append(A[i] + (A[j] - A[i]) * t); rim.add(cut[k])
        return cut[k]
    for t in T.tolist():
        n = [x for x in t if d[x] >= 0]
        if len(n) == 3: out.append(t)
        elif len(n) == 2: k = next(i for i in range(3) if d[t[i]] < 0); a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; p, q = mid(a, b), mid(a, c); out += [[p, b, c], [p, c, q]]
        elif len(n) == 1: k = next(i for i in range(3) if d[t[i]] >= 0); a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; out.append([a, mid(a, b), mid(a, c)])
    A = np.array(A); T = np.array(out, int).reshape(-1, 3); u = np.unique(T); m = np.full(len(A), -1); m[u] = np.arange(len(u)); return A[u], m[T], np.array(sorted(m[i] for i in rim if m[i] >= 0), int)
def raster(uv, T, rect, V):
    """그림 칸 rect 안의 점마다 덮은 삼각형 위의 값 V. uv는 칸 안 0~1 (v는 아래로)"""
    x0, y0, w, h = rect; M = np.zeros((h, w), bool); A = np.zeros((h, w, V.shape[1]), np.float32); X, Y = uv[:, 0] * w - .5, uv[:, 1] * h - .5
    for a, b, c in T.tolist():
        x, y = X[[a, b, c]], Y[[a, b, c]]; ax, bx, ay, by = max(0, math.floor(x.min())), min(w - 1, math.ceil(x.max())), max(0, math.floor(y.min())), min(h - 1, math.ceil(y.max())); d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(d) < 1e-9 or bx < ax or by < ay: continue
        gx, gy = np.meshgrid(np.arange(ax, bx + 1), np.arange(ay, by + 1)); u = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d; v = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d; q = 1 - u - v; k = (u > -.02) & (v > -.02) & (q > -.02)
        if k.any(): M[gy[k], gx[k]] = True; A[gy[k], gx[k]] = u[k][:, None] * V[a] + v[k][:, None] * V[b] + q[k][:, None] * V[c]
    return M, A
def grow(A, M, r=12):
    """조각 가장자리 밖을 가장 가까운 안쪽 값으로 채운다 (밉맵에 바탕이 새지 않게)"""
    if M.all(): return A
    d, i = distance_transform_edt(~M, return_indices=True); return np.where((d < r)[..., None], A[i[0], i[1]], A)

# ───────── 얼굴형 빚기 (자리: 머리뼈 관절이 0, +x = 왼쪽, 미터)
NOSE, MOUTH = {'m': (.0072, .1214), 'f': (.0215, .1146)}, {'m': -.0085, 'f': .0045}
def shape(b, F):
    """F: eye=(폭, 높이) · eyeat=(벌림, 높이) · tilt(바깥 꼬리 올림, 라디안) · iris(크기) · jaw · chin=(길이, 폭, 앞으로) · cheek · jowl · nose=(앞으로, 폭, 높이, 둥근 끝) · mouth=(폭, 높이) · ridge(눈썹뼈) · bridge(콧대) · hook(콧등 마디) · w(얼굴 너비) · ear(귀 크기)"""
    g = lambda k, d: F.get(k, d); ex, ey = b.eye['l'][0], b.eye['l'][1]; chin = b.parts['face']['P'][:, 1].min(); sx, sy = g('eye', (1, 1)); ax, ay = g('eyeat', (0, 0)); tl = g('tilt', 0); jaw = g('jaw', 0); cl, cw, cz = g('chin', (0, 0, 0)); no, nw, ny, nb = g('nose', (0, 0, 0, 0)); mw, my = g('mouth', (0, 0)); Y0, Z0 = NOSE[b.sex]; M0 = MOUTH[b.sex]; W = 1 + g('w', 0)
    ce, se = math.cos(tl), math.sin(tl)
    def warp(P, eye=True):
        Q = P.copy(); x, y, z = P.T; front = sm(.0, .05, z); s = np.sign(x); ax_ = np.abs(x)
        t = np.clip((ey - y) / (ey - chin), 0, 1.15); low = sm(.12, .62, t)
        Q[:, 0] *= 1 + jaw * low * (1 - .35 * sm(.80, 1.0, t)) * sm(-.02, .03, z) + cw * sm(.72, .98, t) * front
        Q[:, 1] -= cl * sm(.50, 1.0, t) * sm(.02, .07, z); Q[:, 2] += cz * sm(.70, 1.0, t) * front
        c = g('cheek', 0); w = np.exp(-(((ax_ - .058) / .024) ** 2 + ((y - .012) / .026) ** 2)) * front; Q[:, 0] += s * c * w; Q[:, 2] += c * .55 * w
        c = g('jowl', 0); w = np.exp(-(((ax_ - .044) / .017) ** 2 + ((y - (chin + .020)) / .017) ** 2)) * front; Q[:, 0] += s * c * .8 * w; Q[:, 1] -= c * .6 * w; Q[:, 2] += c * .35 * w
        c = g('ridge', 0); w = np.exp(-(((ax_ - .032) / .030) ** 2 + ((y - (ey + .021)) / .011) ** 2)) * front; Q[:, 2] += c * w
        w = np.exp(-((x / .0125) ** 2 + ((y - Y0 - .004) / .0165) ** 2)) * sm(.085, .105, z); Q[:, 2] += no * w; Q[:, 1] += ny * w; w2 = np.exp(-((x / .020) ** 2 + ((y - Y0) / .013) ** 2)) * sm(.075, .098, z); Q[:, 0] += x * nw * w2 * 1.35
        if nb: c = np.array([0, Y0 + .001, Z0 - .010]); d = P - c; r = np.linalg.norm(d, axis=1); w3 = np.exp(-(r / .0165) ** 2) * sm(.080, .100, z); Q += nrm(d) * (nb * w3)[:, None]
        if g('bridge', 0): w = np.exp(-(x / (.0078 + .0030 * sm(ey, Y0, y))) ** 2) * sm(Y0 - .001, Y0 + .011, y) * (1 - sm(ey + .002, ey + .023, y)) * sm(.066, .090, z); Q[:, 2] += g('bridge', 0) * w      # 콧대: 코끝에서 미간까지 선 등줄기
        if g('hook', 0): w = np.exp(-((x / .0095) ** 2 + ((y - Y0 - .013) / .0085) ** 2)) * sm(.080, .100, z); Q[:, 2] += g('hook', 0) * w      # 매부리: 콧등 가운데의 마디
        w = np.exp(-((x / .034) ** 2 + ((y - M0) / .013) ** 2)) * front; Q[:, 0] += x * mw * w; Q[:, 1] += my * w
        if eye:
            dx, dy = ax_ - ex, y - ey; w = (1 - sm(1.0, 2.05, np.sqrt((dx / .037) ** 2 + (dy / .0235) ** 2))) * sm(.03, .055, z); nx, ny_ = (dx * ce - dy * se) * sx, (dx * se + dy * ce) * sy; Q[:, 0] += s * (nx - dx + ax) * w; Q[:, 1] += (ny_ - dy + ay) * w
        Q[:, 0] *= W; return Q
    out = {}; ik = g('iris', 1.0)
    H0 = height(b.parts['face']['P'], b.parts['face']['T'])
    for k, p in b.parts.items():
        P, M = p['P'], p['M']
        if k in ('iris', 'shine'):      # 홍채는 늘 둥글다: 크기만 바꾸고 눈을 따라 옮긴다
            s = np.sign(P[:, 0])[:, None]; c = np.where(s > 0, b.eye['l'], b.eye['r']); f = lambda X: (c + (X - c) * [ik, ik, 1] + np.concatenate([s * ax, s * 0 + ay + F.get('irisy', 0), s * 0], 1)) * [W, 1, 1]
        elif k in ('ear',): f = lambda X: warp(X, False)
        elif k in ('neck', 'scalp'): f = lambda X: warp(X, False)
        else: f = warp
        q = dict(p, P=f(P), M={n: f(P + d) - f(P) if np.abs(d).max() > 1e-7 else d for n, d in M.items()}); out[k] = q
    ear(out['ear'], g('ear', 1))
    # 눈썹: 얼굴 겉에 붙은 채 옮긴다
    by, bt = g('browat', (0, 0)); q = out['brow']; P = q['P']; a = np.abs(P[:, 0]); R = P.copy(); R[:, 1] += ay * .6 + by + (a - .035) * bt; H1 = height(out['face']['P'], out['face']['T']); R[:, 2] = H1(R) + (b.parts['brow']['P'][:, 2] - H0(b.parts['brow']['P'])); q['P'] = R
    return out
def height(P, T, n=241, L=.105):
    """앞에서 본 얼굴 겉의 앞뒤 자리 z(x, y)"""
    k = P[:, 2] > .01; t = T[k[T].all(1)]; uv = np.stack([(P[:, 0] + L) / (2 * L), (P[:, 1] + .06) / (2 * L)], 1); M, A = raster(uv, t, (0, 0, n, n), P[:, 2:3]); A = grow(A, M, 999)[..., 0]; A = gaussian_filter(A, 1.0)
    def f(X): u, v = np.clip((X[:, 0] + L) / (2 * L) * n - .5, 0, n - 1.001), np.clip((X[:, 1] + .06) / (2 * L) * n - .5, 0, n - 1.001); i, j = u.astype(int), v.astype(int); a, c = u - i, v - j; return A[j, i] * (1 - a) * (1 - c) + A[j, i + 1] * a * (1 - c) + A[j + 1, i] * (1 - a) * c + A[j + 1, i + 1] * a * c
    return f
def ear(q, k):
    """귀의 크기"""
    P = q['P']; s = np.sign(P[:, 0])[:, None]; A = np.abs(P); root = np.array([.0865, .046, -.004]); d = np.stack([A[:, 0], P[:, 1], P[:, 2]], 1) - root; R = root + d * (1 + (k - 1) * sm(.000, .012, d[:, 0])[:, None]); q['P'] = np.stack([R[:, 0] * s[:, 0], R[:, 1], R[:, 2]], 1)
def section(P, T, y):
    """높이 y에서 자른 테두리 점들 [n×3]"""
    a = P[T]; d = a[..., 1] - y; o = []
    for i, j in ((0, 1), (1, 2), (2, 0)): k = d[:, i] * d[:, j] < 0; t = d[k, i] / (d[k, i] - d[k, j]); o.append(a[k, i] + (a[k, j] - a[k, i]) * t[:, None])
    return np.concatenate(o)
def around(R, c, n=48):
    """테두리 점들 → 각도마다 반지름 (빈 데는 이웃으로 잇는다). 돌려줌: 반지름, 덮인 몫"""
    a = np.arctan2(R[:, 0] - c[0], R[:, 2] - c[1]); r = np.hypot(R[:, 0] - c[0], R[:, 2] - c[1]); g = (np.arange(n) + .5) / n * 2 * np.pi - np.pi; o = np.argsort(a); a, r = a[o], r[o]; A = np.r_[a - 2 * np.pi, a, a + 2 * np.pi]; gap = np.array([np.abs(np.angle(np.exp(1j * (a - x)))).min() for x in g]); return g, np.interp(g, A, np.r_[r, r, r]), float((gap < .25).mean())

def graft(H, G, sh, b, F, k, ys):
    """새 머리를 몸에 얹는다. 돌려줌: 살갗 그물(자리·그림 자리·표정·뼈·무게), 틀(at: 머리 자리 → 사람 자리)"""
    B = {q['n']: np.array(q['at']) for q in H['bones']}; bi = {q['n']: i for i, q in enumerate(H['bones'])}; old = G['stub'] if 'stub' in G else G['head']; P, T = old['P'], old['T']; W = np.zeros((len(P), len(H['bones']))); np.add.at(W, (np.arange(len(P))[:, None], old['J']), old['W'])
    eye = H.get('eye0') or [float(x) for x in B['eye_l']]; H['eye0'] = [round(x, 5) for x in eye]; yh = eye[1] + F.get('lift', 0) - b.eye['l'][1] * k
    # 옛 목을 자를 높이 ys (사람마다 cast.py에 적는다). 옷깃에 가려 살이 없는 쪽은 이웃 반지름으로 잇는다
    R = section(P, T, ys); c = np.array([0, (R[:, 2].min() + R[:, 2].max()) / 2]); g, r, cover = around(R, c); print('   목 테두리', round(cover, 2), '반지름', r.min().round(3), r.max().round(3), '가운데', c.round(3))
    up = section(P, T, min(ys + .03, yh - .03 * k)); zc = .5 * c[1] + .5 * (up[:, 2].min() + min(up[:, 2].max(), up[:, 2].min() + .10)) / 2; zh = zc + .006 * k + F.get('fwd', 0); at = np.array([0, yh, zh])
    # 새 머리: 얼굴 + 귀 + 머리통 + 목(목 밑동에서 자른다)
    names = list(vroid.MORPH); parts = [(q, sh[q]) for q in ('face', 'ear', 'scalp')]; nk = sh['neck']; cut = -.055 if b.sex == 'm' else -.052; keep = (nk['P'][nk['T']][..., 1] > cut - .03).any(1) & (np.abs(nk['P'][nk['T']][..., 0]) < .12).all(1); A, t, rim = clip(np.concatenate([nk['P'], nk['uv']], 1), nk['T'][keep], np.concatenate([nk['P'], nk['uv']], 1)[:, 1] - cut); parts.append(('neck', dict(P=A[:, :3], uv=A[:, 3:5], T=t, M={n: np.zeros((len(A), 3)) for n in names})))
    V, UV, TT, tag, MM, o = [], [], [], [], {n: [] for n in names}, 0
    for q, p in parts: V.append(p['P']); UV.append(p['uv']); TT.append(p['T'] + o); tag += [q] * len(p['P']); [MM[n].append(p['M'][n]) for n in names]; o += len(p['P'])
    V = np.concatenate(V) * k + at; UV = np.concatenate(UV); TT = np.concatenate(TT); tag = np.array(tag); MM = {n: np.concatenate(d) * k for n, d in MM.items()}; y1 = yh + cut * k
    S = np.zeros((len(V), len(bi))); hd, ne = bi['head'], bi['neck_01']; wh = np.where(tag == 'neck', .30 + .70 * sm(yh - .060 * k, yh - .008 * k, V[:, 1]), 1.0); S[:, hd] = wh; S[:, ne] = 1 - wh
    # 이음 고리: 새 목 밑동 → 옛 목 그루터기
    w = weld(V); e = np.concatenate([TT[:, [0, 1]], TT[:, [1, 2]], TT[:, [2, 0]]]); ed = np.sort(w[e], 1); _, ix, cn = np.unique(ed, axis=0, return_index=True, return_counts=True); be = [e[i] for i in ix[cn == 1] if (np.abs(V[e[i]][:, 1] - y1) < 1e-4).all()]; ids = {}
    for x, y in be: ids.setdefault(w[x], x); ids.setdefault(w[y], y)
    ring = np.array(list(ids.values())); a = np.arctan2(V[ring, 0], V[ring, 2] - zh); ring = ring[np.argsort(a)]; n = len(ring); top = V[ring]; ang = np.arctan2(top[:, 0] - c[0], top[:, 2] - c[1]); rr = np.interp(ang, np.r_[g - 2 * np.pi, g, g + 2 * np.pi], np.r_[r, r, r]); end = np.stack([c[0] + np.sin(ang) * rr, np.full(n, ys), c[1] + np.cos(ang) * rr], 1); K = max(3, int(round((y1 - ys) / .007))); rows = [ring]; kd = cKDTree(P); d, i = kd.query(end, k=4); iw = 1 / (d + .002); iw /= iw.sum(1, keepdims=True); We = (W[i] * iw[..., None]).sum(1)
    nv = [V]; nS = [S]; o = len(V)
    for j in range(1, K + 1):
        t = j / K; q = t * t * (3 - 2 * t); X = top + (end - top) * q; X[:, 1] = top[:, 1] + (ys - top[:, 1]) * t; nv.append(X); nS.append(S[ring] * (1 - q) + We * q); rows.append(np.arange(o, o + n)); o += n
    X = np.stack([c[0] + np.sin(ang) * (rr - .0018), np.full(n, ys - .007), c[1] + np.cos(ang) * (rr - .0018)], 1); nv.append(X); nS.append(We); rows.append(np.arange(o, o + n)); o += n; K += 1      # 옛 목 살갗 바로 밑으로 한 줄 더: 이은 데가 벌어져 뒤가 비치지 않게
    quad = []
    for j in range(K):
        for i in range(n): p, q = rows[j][i], rows[j][(i + 1) % n]; s_, t_ = rows[j + 1][i], rows[j + 1][(i + 1) % n]; quad += [[p, s_, q], [q, s_, t_]]
    quad = np.array(quad); nn = np.concatenate(nv); f = np.cross(nn[quad[:, 1]] - nn[quad[:, 0]], nn[quad[:, 2]] - nn[quad[:, 0]]); mid = nn[quad].mean(1); flip = (f * np.stack([mid[:, 0], 0 * mid[:, 0], mid[:, 2] - zc], 1)).sum(1).sum() < 0
    if flip: quad = quad[:, ::-1]
    # 옛 그루터기 (드러난 가슴팍까지)
    A, t, _ = clip(np.concatenate([P, W], 1), T, ys + .0002 - P[:, 1]); stub = dict(P=A[:, :3], T=t); m0 = o; V = np.concatenate([nn, A[:, :3]]); S = np.concatenate(nS + [A[:, 3:]]); TT = np.concatenate([TT, quad, t + m0]); add = len(V) - len(tag); tag = np.concatenate([tag, ['loft'] * (m0 - len(tag)), ['stub'] * (len(V) - m0)]); UV = np.concatenate([UV, np.zeros((add, 2))]); MM = {n: np.concatenate([d, np.zeros((add, 3))]) for n, d in MM.items()}
    return dict(P=V, uv=UV, T=TT, tag=tag, M=MM, S=S), at, dict(P=A[:, :3], W=A[:, 3:], T=t), (ys, y1, zc)

# ───────── 그리기
def stroke(X, Y, pts, w, soft=.0004, taper=1.0):
    """점들을 잇는 붓 자국의 짙기 (자리·폭은 미터). taper = 양 끝이 가늘어지는 정도"""
    p = np.asarray(pts, float); g = w + soft * 2 + .003; near = (X > p[:, 0].min() - g) & (X < p[:, 0].max() + g) & (Y > p[:, 1].min() - g) & (Y < p[:, 1].max() + g); out = np.zeros(X.shape)
    if not near.any(): return out
    X, Y = X[near], Y[near]; n = 40; t = np.linspace(0, len(p) - 1, n); i = np.minimum(t.astype(int), len(p) - 2); f = t - i; q0, q1, q2, q3 = p[np.maximum(i - 1, 0)], p[i], p[i + 1], p[np.minimum(i + 2, len(p) - 1)]; f = f[:, None]; c = .5 * (2 * q1 + (q2 - q0) * f + (2 * q0 - 5 * q1 + 4 * q2 - q3) * f ** 2 + (3 * q1 - q0 - 3 * q2 + q3) * f ** 3); D = np.full(X.shape, 9.)
    for k in range(n - 1): a, b = c[k], c[k + 1]; d = b - a; u = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / max(d @ d, 1e-12), 0, 1); r = np.hypot(X - a[0] - d[0] * u, Y - a[1] - d[1] * u); e = (k + u) / (n - 1); h = w * .5 * ((1 - taper) + taper * np.sin(np.pi * np.clip(e, .02, .98)) ** .6); D = np.minimum(D, r - h)
    out[near] = 1 - sm(-soft, soft, D); return out
def blob(X, Y, c, r): return np.exp(-(((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2))
def noise(shape, s, seed): r = np.random.default_rng(seed).normal(size=shape); g = gaussian_filter(r, s); return g / g.std()

class Painter:
    def __init__(p, b, sh, F, L): p.b, p.sh, p.F, p.L = b, sh, F, L; p.C = np.zeros((FH, FS, 3)); p.lit = np.ones((FH, FS)); p.S = hexc(L['skin'])
    def put(p, k, C): x, y, w, h = RECT[k]; p.C[y:y + h, x:x + w] = C
    def face(p, hair=None, at=None, k=1.0, extra=None):
        b, F, L, S = p.b, p.F, p.L, p.S; fc, er = b.parts['face'], b.parts['ear']; f1, e1 = p.sh['face'], p.sh['ear']; R = RECT['face']; tex = lin(b.tex('face')[..., :3]); m = b.sex == 'm'
        uv = np.concatenate([fc['uv'], er['uv']]); T = np.concatenate([fc['T'], er['T'] + len(fc['P'])]); X0 = np.concatenate([fc['P'], er['P']]); X1 = np.concatenate([f1['P'], e1['P']]); w = weld(X1); N1 = normals(X1, T, w); isf = np.r_[np.ones(len(fc['P'])), np.zeros(len(er['P']))]
        M, A = raster(uv, T, R, np.concatenate([X0, X1, N1, isf[:, None]], 1)); p.M = M; X, Y, Z = A[..., 0], A[..., 1], A[..., 2]; on = A[..., 9] > .5; ex, ey = b.eye['l'][:2]; ax = np.abs(X); fr = on * sm(.02, .05, Z); Y0 = NOSE[b.sex][0]; M0 = MOUTH[b.sex]; chin = fc['P'][:, 1].min()
        flat = np.median(tex[M & on & (np.abs(ax - .040) < .008) & (np.abs(Y - (Y0 + .004)) < .006)], 0); D = np.clip(tex / flat, .2, 1.35); far = 1 - fr; g_ = D.mean(-1, keepdims=True); D = g_ + (D - g_) * L.get('tint', .38 if m else .62); D = np.clip(D, .1, 2) ** (F.get('detail', .85) * (1 - .55 * far))[..., None]; C = S * D
        mul = lambda C, c, a: C * (1 + (np.asarray(c, float) - 1) * np.asarray(a)[..., None]); mix = lambda C, c, a: C + (np.asarray(c) - C) * np.asarray(a)[..., None]; warm = np.array([1.0, .60, .50])
        # 볼·코끝·귀 붉은 기
        bl = L.get('blush', .10 if m else .22); C = mul(C, warm, fr * bl * 2.0 * blob(ax, Y, (.052, .021), (.017, .0095))); C = mul(C, warm, fr * bl * .9 * blob(X, Y, (0, Y0 + .004), (.010, .008))); C = mul(C, (1, .74, .66), (~on & M) * .28)
        # 입술
        lc, la = L.get('lip', ('#c8786a', .10) if m else ('#d9706c', .34)); hw = .0185 if m else .0155; up, dn = (.0032, .0052) if m else (.0036, .0056); u = np.clip(ax / hw, 0, 1); T_ = up * (1 - u ** 2.2) * (1 - .22 * np.exp(-(ax / .003) ** 2)); D_ = dn * (1 - u ** 2.6); dy = Y - M0; lip = np.where(dy > 0, 1 - sm(T_ * .55, T_ + .0007, dy), 1 - sm(D_ * .55, D_ + .0012, -dy)) * (1 - sm(.86, 1.0, ax / hw)) * fr; C = mix(C, S * nrm_l(hexc(lc)), lip * la); p.lipmask = lip
        # 나이: 이마·눈가·팔자·눈 밑
        nz = L.get('nose', 0)      # 코: 붉은 코끝, 콧방울 선, 콧구멍, 코 밑 그늘 (앞에서 봐도 코의 모양이 읽히게)
        if nz: C = mul(C, (1, .80, .74), fr * min(1, nz) * .55 * blob(X, Y, (0, Y0 + .004), (.0125, .0085))); C = mul(C, (.80, .62, .56), fr * nz * .62 * (1 - sm(.0075, .0125, ax)) * sm(Y0 - .0012, Y0 - .0034, Y) * sm(Y0 - .0105, Y0 - .0068, Y)); C = mul(C, (.60, .40, .35), fr * nz * .70 * np.maximum(stroke(ax, Y, [(.0100, Y0 + .0070), (.0118, Y0 + .0022), (.0102, Y0 - .0022)], .0011, .0008), blob(ax, Y, (.0054, Y0 - .0030), (.0030, .0012))))
        age = L.get('age', 0); aw = L.get('agew', 1)
        if age:
            ink = np.array([.62, .42, .38]) if m else np.array([.68, .46, .42]); ln = np.zeros(X.shape)
            for g in (1, -1): x = X * g; ln = np.maximum(ln, .95 * stroke(x, Y, [(.0165, Y0 + .004), (.0235, Y0 - .003), (.0290, M0 + .0045), (.0305, M0 - .005)], .0013 * aw, .0009)); ln = np.maximum(ln, .60 * stroke(x, Y, [(ex - .017, ey - .0205), (ex - .003, ey - .0255), (ex + .014, ey - .0225)], .0010 * aw, .0008)); ln = np.maximum(ln, .55 * stroke(x, Y, [(ex + .029, ey + .003), (ex + .037, ey + .009)], .0008 * aw, .0006)); ln = np.maximum(ln, .55 * stroke(x, Y, [(ex + .029, ey - .003), (ex + .038, ey - .005)], .0008 * aw, .0006)); ln = np.maximum(ln, .45 * stroke(x, Y, [(ex + .027, ey - .009), (ex + .034, ey - .015)], .0008 * aw, .0006))
            for i, (yy, ww) in enumerate(((.112, .030), (.123, .034), (.134, .028))): ln = np.maximum(ln, .55 * stroke(X, Y, [(-ww, yy - .0025), (-ww * .4, yy + .0008), (0, yy - .0008), (ww * .4, yy + .0008), (ww, yy - .0025)], .0011 * aw, .0009))
            ln = np.maximum(ln, .6 * stroke(X, Y, [(-.0045, ey + .010), (-.0040, ey + .018)], .0009 * aw, .0007)); ln = np.maximum(ln, .6 * stroke(X, Y, [(.0045, ey + .010), (.0040, ey + .018)], .0009 * aw, .0007)); sh_ = gaussian_filter(ln, 7) * .8; C = mul(C, ink, fr * age * np.clip(ln, 0, 1) * .85); C = mul(C, (.80, .62, .56), fr * age * np.clip(sh_, 0, 1) * .55); C = mul(C, (.86, .72, .68), fr * age * .5 * blob(ax, Y, (ex, ey - .021), (.018, .006)))
        # 주근깨
        fk = L.get('freckle', 0)
        if fk:
            r = np.random.default_rng(L.get('seed', 5)); q = np.zeros(X.shape)
            for i in range(46): g = r.choice([-1, 1]); c = (g * (.012 + abs(r.normal(0, .020))) + 0, .022 + r.normal(0, .0065)); d = np.hypot((X - c[0]), (Y - c[1]) * 1.15); s_ = r.uniform(.00045, .00095); q = np.maximum(q, (1 - sm(s_ * .6, s_ * 1.2, d)) * r.uniform(.45, 1))
            C = mul(C, (.74, .50, .38), fr * q * fk)
        # 까칠한 수염 자리
        st = L.get('stubble', 0)
        if st:
            z = np.maximum(sm(M0 - .006, M0 - .016, Y) * (1 - sm(.060, .078, ax) * sm(-.02, .015, Y)), np.exp(-((Y - (M0 + .0095)) / .0052) ** 2) * (1 - sm(.018, .026, ax))); z = np.maximum(z, sm(.050, .064, ax) * sm(.050, .010, Y)); z *= 1 - lip; g = np.clip(.75 + .25 * noise(X.shape, .9, 3), 0, 1.4); C = mix(C, S * np.array([.52, .50, .56]), np.clip(z * g * st, 0, 1) * (on * sm(-.01, .03, Z)))
        for f in L.get('marks', []): C = f(p, C, X, Y, Z, fr, mix, mul)
        # 이마 위 머리털 밑바탕(민머리로 비치지 않게)과 앞머리 그늘
        lit = np.ones(X.shape); ys, xs = np.nonzero(M); Q, Nn = A[ys, xs, 3:6], nrm(A[ys, xs, 6:9]); hc = p.hairc = hexc(L['line']) if 'line' in L else hexc(L['hair']) * .62; cov = np.zeros(len(ys))
        if L.get('cap', True):
            cap = p.cap(); ct, cu, ca, cP, cT = cap; idx = np.nonzero((Q[:, 1] > .035))[0]
            for i, a, n_ in zip(idx.tolist(), Q[idx].tolist(), Nn[idx].tolist()):
                h = ct.ray_cast(Vector(a) - Vector(n_) * .004, Vector(n_), .016)
                if h[0] is None: continue
                t = cT[h[2]]; a_, b_, c_ = cP[t]; v0, v1, v2 = b_ - a_, c_ - a_, np.array(h[0]) - a_; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; de = d00 * d11 - d01 * d01 or 1e-12; v = (d11 * d20 - d01 * d21) / de; w_ = (d00 * d21 - d01 * d20) / de; uv_ = cu[t[0]] * (1 - v - w_) + cu[t[1]] * v + cu[t[2]] * w_; hh, ww = ca.shape; cov[i] = ca[min(hh - 1, max(0, int(uv_[1] * hh))), min(ww - 1, max(0, int(uv_[0] * ww)))]
        m2 = np.zeros(X.shape); m2[ys, xs] = cov; m2 = gaussian_filter(m2, .8); C = mix(C, hc, np.clip(m2, 0, 1)); p.capmask = m2
        C = grow(C, M); p.put('face', C)
        if hair is not None:
            s = 2; ys, xs = np.nonzero(M[::s, ::s]); B_ = A[::s, ::s]; Q = B_[ys, xs, 3:6] * k + at; Nn = nrm(B_[ys, xs, 6:9]); D0 = nrm(np.array(L.get('sun', (.10, .40, .91)))); v = np.ones(len(ys)); dl = Vector(D0)
            for i, (a, n_) in enumerate(zip(Q.tolist(), Nn.tolist())):
                if hair.ray_cast(Vector(a) + Vector(n_) * .0025, dl, .13)[0] is not None: v[i] = 0
            z = np.ones(M[::s, ::s].shape); z[ys, xs] = v; mk = np.zeros(z.shape, bool); mk[ys, xs] = True; z = grow(z[..., None], mk, 99)[..., 0]; z = np.asarray(Image.fromarray((gaussian_filter(z, 1.15) * 255).astype('u1')).resize((1024, 1024), Image.BICUBIC)) / 255.; lit = np.where(on | ~M, sm(.40, .60, z), 1.); lit = gaussian_filter(lit, .7); p.lit[0:1024, 0:1024] = lit
        p.A = A; return p
    def cap(p):
        """VRoid가 머리통에 씌우는 얇은 머리털 껍질: 이마 털끝 모양이 들어 있다"""
        b = p.b; q = next(q for q in b.v.mesh('Body') if 'HairBack' in q['mat']); u = vroid.used(q); P = (u['P'] - b.O) * vroid.FLIP; P[:, 0] *= 1 + p.F.get('w', 0); a = b.v.image(q['m'])[..., 3]; return tree(P, u['T']), u['uv'], a, P, u['T']
    def rest(p, at, k, y1):
        b, L, S = p.b, p.L, p.S; g = lambda q: lin(np.asarray(Image.fromarray((b.tex(q)[..., :3] * 255).astype('u1')).resize(RECT[q][2:], Image.LANCZOS)) / 255.)
        p.put('mouth', g('mouth')); w = g('white'); p.put('white', w * .5 + w ** 1.5 * .5); p.put('plain', S); p.put('scalp', getattr(p, 'hairc', hexc(L['hair']) * .62))
        x, y, w, h = RECT['neck']; v = np.linspace(0, 1, h)[:, None]; u = (np.arange(w) + .5) / w * 2 - 1; front = np.cos(np.clip(np.abs(u), 0, 1) * np.pi)      # v = 0 위(턱 밑), 1 = 목 밑동; u = 0 앞
        C = np.broadcast_to(S, (h, w, 3)) * (1 + (np.array([.93, .80, .76]) - 1) * (sm(.62, .05, v) * .8)[..., None]); p.put('neck', C); edge = .60 + .12 * np.clip(front, -1, 1); q = 1 - sm(edge - .025, edge + .025, v); p.lit[y:y + h, x:x + w] = 1 - q
    def image(p): a = np.clip(srgb(np.clip(p.C, 0, 1)), 0, 1); return (np.concatenate([a, (.5 + .5 * p.lit)[..., None]], 2) * 255 + .5).astype('u1')
def nrm_l(c): return c / max(c)      # 빛깔만 (밝기는 살빛을 따른다)

IR = (.0131, .0150)      # 홍채 반지름 (m)
def irispaint(I, n=256):
    """I: top·mid·low·ring 빛깔, pupil 크기"""
    z = 4; N = n * z; y, x = np.mgrid[0:N, 0:N]; X = ((x + .5) / N * 2 - 1) * 1.16; Y = -((y + .5) / N * 2 - 1) * 1.16; r = np.hypot(X, Y); th = np.arctan2(Y, X); top, mid, low, ring = (hexc(I[k]) for k in ('top', 'mid', 'low', 'ring')); mix = lambda a, b, t: a + (np.asarray(b) - a) * np.clip(t, 0, 1)[..., None]; rg = np.random.default_rng(7)
    C = mix(np.broadcast_to(top, (N, N, 3)), mid, sm(.55, -.10, Y)); C = mix(C, low, sm(-.05, -.75, Y))
    fib = sum(a * np.sin(th * f + ph) for f, a, ph in ((17, .5, .3), (29, .35, 1.7), (43, .25, .9), (71, .15, 2.2))); C = C * (1 + .13 * fib * sm(.30, .62, r) * (1 - sm(.80, .92, r)))[..., None]      # 홍채 결
    C = mix(C, low * 1.35 + .05, .85 * sm(.50, .62, r) * (1 - sm(.80, .92, r)) * sm(-.18, -.52, Y)); C = mix(C, ring, .55 * sm(.15, .75, Y))                                        # 아래에 고이는 빛 · 위 그늘
    C = mix(C, ring, sm(.80, .93, r + .05 * np.maximum(0, Y)))
    pp = I.get('pupil', .36); q = np.hypot(X / pp, (Y - .02) / (pp * 1.16)); C = mix(C, ring * .22, 1 - sm(.86, 1.10, q)); C = mix(C, mid, .28 * (1 - sm(.35, .8, q)) * sm(.0, -.35, Y))
    d = np.hypot((X + .30) / .17, (Y - .36) / .15); C = mix(C, (1, 1, 1), .92 * (1 - sm(.80, 1.12, d)))      # 비치는 빛은 작은 한 점만
    a = 1 - sm(.985, 1.015, r); o = np.concatenate([srgb(np.clip(C, 0, 1)), a[..., None]], 2); return o.reshape(n, z, n, z, 4).mean((1, 3))
def eyepaint(b, sh, F, L):
    A = np.zeros((EH, EW, 4)); 
    def put(k, q): x, y, w, h = ERECT[k]; A[y:y + h, x:x + w] = q
    ip = irispaint(L['iris']); A[..., :3] = .1; put('iris', ip)
    dark, lite = hexc(L.get('lash', '#2a1a18')), hexc(L.get('lashlite', '#8a4a3a'))
    for k in ('line', 'lash'):
        t = b.tex(k); im = np.asarray(Image.fromarray((t * 255).astype('u1')).resize(ERECT[k][2:], Image.LANCZOS)) / 255.; u = lin(im[..., :3]).mean(2); c = dark + (lite - dark) * (u ** .8 * L.get('lashk', .55))[..., None]; al = im[..., 3] * (1 if k == 'line' or L.get('lashes', b.sex == 'f' or .7) is True else float(L.get('lashes', .7))); put(k, np.concatenate([srgb(c), al[..., None]], 2))
    # 눈썹: 얼굴 자리에서 붓으로
    q = b.parts['brow']; x, y, w, h = ERECT['brow']; M, X = raster(q['uv'], q['T'], (0, 0, w * 2, h * 2), q['P']); X = grow(X, M, 6); ax, Y = np.abs(X[..., 0]), X[..., 1]; B = {**(dict(x=(.016, .066), y=(.082, .0895, .0805), w=(.0042, .0055, .0012)) if b.sex == 'm' else dict(x=(.018, .067), y=(.0945, .1015, .0935), w=(.0028, .0034, .0008))), **L.get('brow', {})}
    t = np.clip((ax - B['x'][0]) / (B['x'][1] - B['x'][0]), 0, 1); y0, y1, y2 = B['y']; yc = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * (2 * y1 - .5 * (y0 + y2)) + t ** 2 * y2; w0, w1, w2 = B['w']; hw = ((1 - t) ** 2 * w0 + 2 * t * (1 - t) * (2 * w1 - .5 * (w0 + w2)) + t ** 2 * w2) * .5; hw = np.maximum(hw, .0002); rough = B.get('rough', .25); hair = np.sin((ax * 1.0 - (Y - yc) * .9) * 2100 + 3 * np.sin(ax * 900)) * .5 + .5; e = np.abs(Y - yc) / hw + rough * (hair - .5); al = (1 - sm(.82, 1.12, e)) * sm(-.0022, .0012, ax - B['x'][0] + (Y - yc) * .35) * (1 - sm(-.0006, .0010, ax - B['x'][1])); bc = hexc(L.get('browc', L['hair'])) * .80; c = bc * (1 + .30 * (hair - .5) * rough / .25)[..., None] * (1 + .22 * np.clip((Y - yc) / hw, -1, 1))[..., None]; al = al * M; o = np.concatenate([srgb(np.clip(c, 0, 1)), al[..., None]], 2); a4 = o.reshape(h, 2, w, 2, 4).mean((1, 3)); a4[..., :3] = srgb(bc); put('brow', a4)
    return (np.clip(A, 0, 1) * 255 + .5).astype('u1')

# ───────── 머리털 (자리: 머리뼈 관절이 0, 밑바탕 크기)
class Hair:
    """다발을 모은다. 다발 = {P, N, uv(가로 0~1, 뿌리→끝 0~1), T, c(빛깔 이름), b(밝기)}"""
    def __init__(h, b, seed=1, sh=None): h.b, h.S, h.sh, h.r = b, [], sh, np.random.default_rng(seed)
    def add(h, q, c='hair', b=None): u = q['uv'].copy(); u[:, 0] = (u[:, 0] - u[:, 0].min()) / max(1e-6, np.ptp(u[:, 0])); q = dict(q, uv=u, c=c, b=1 + h.r.uniform(-.07, .07) if b is None else b); h.S.append(q); return q
    def take(h, name, keep=None, move=None, c='hair', thin=1):
        """VRoid 본보기 머리에서 다발을 가져온다. keep(자리, 다발) → 쓸까 · move(자리, v) → 새 자리 · thin = 줄을 몇 개마다 하나 남길까"""
        for i, q in enumerate(vroid.strands(name, h.b)):
            if keep and not keep(q['P'], dict(q, i=i)): continue
            if thin > 1: q = rows(q, thin)
            if move: P = move(q['P'].copy(), q['uv'][:, 1]); q = dict(q, P=P, N=normals(P, q['T']))
            h.add(q, c(i, q) if callable(c) else c)
        return h
    def lock(h, pts, w, th=.45, n=12, m=8, c='hair', up=None, tip=.02, root=.35, b=None, power=.75, flat=0):
        """길잡이 점(pts)을 따라 가는 다발 하나를 새로 만든다: 납작한 렌즈 꼴 단면, 끝으로 갈수록 가늘게. w = 가장 넓은 폭(반), th = 두께 몫, up = 바깥쪽(두께가 향하는 쪽)"""
        p = np.asarray(pts, float); t = np.linspace(0, len(p) - 1, n); i = np.minimum(t.astype(int), len(p) - 2); f = (t - i)[:, None]; q0, q1, q2, q3 = p[np.maximum(i - 1, 0)], p[i], p[i + 1], p[np.minimum(i + 2, len(p) - 1)]; C = .5 * (2 * q1 + (q2 - q0) * f + (2 * q0 - 5 * q1 + 4 * q2 - q3) * f ** 2 + (3 * q1 - q0 - 3 * q2 + q3) * f ** 3); D = nrm(np.gradient(C, axis=0)); cen = np.array([0, .085, -.005]); U = nrm(C - cen) if up is None else np.broadcast_to(np.asarray(up, float), C.shape); U = nrm(U - D * (U * D).sum(1, keepdims=True)); X = np.cross(D, U); s = np.linspace(0, 1, n); W = np.asarray(w)(s) if callable(w) else w * (root + (1 - root) * sm(0, .30, s)) * np.maximum(tip, 1 - np.clip((s - .30) / .70, 0, 1) ** (1 / power * 1.6)); W = W * np.r_[.02, np.ones(n - 1)]; a = np.arange(m + 1) / m * 2 * np.pi; P = C[:, None] + (np.sin(a)[None, :, None] * X[:, None] + np.cos(a)[None, :, None] * U[:, None] * th * (1 - flat * (np.cos(a)[None, :, None] < 0))) * W[:, None, None]; uv = np.stack(np.broadcast_arrays((a / (2 * np.pi))[None], s[:, None]), -1); g = np.arange(n * (m + 1)).reshape(n, m + 1); T = np.concatenate([np.stack([g[:-1, :-1], g[1:, :-1], g[:-1, 1:]], -1).reshape(-1, 3), np.stack([g[:-1, 1:], g[1:, :-1], g[1:, 1:]], -1).reshape(-1, 3)]); P = P.reshape(-1, 3); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); o = (f * (P[T].mean(1) - C[np.repeat(np.arange(n), m + 1)[T[:, 0]]])).sum(); T = T[:, ::-1] if o < 0 else T; return h.add(dict(P=P, uv=uv.reshape(-1, 2), T=T, N=normals(P, T)), c, b)
    # ── 머리털이 아닌 것(모자·안경·장신구)은 그림 자리 u = .97에 둔다: v = 갈래(천 .2, 가죽 .45, 쇠 .8)
    KIND = {'cloth': .2, 'hide': .45, 'metal': .8}
    def grid(h, P, c, kind='cloth', close=False, b=1, out=None):
        """격자 [n × m × 3] → 겉. out = 바깥쪽을 알려 줄 가운데 점"""
        n, m = P.shape[:2]; g = np.arange(n * m).reshape(n, m); A, B_, C, D = g[:-1, :-1], g[1:, :-1], g[:-1, 1:], g[1:, 1:]; T = np.concatenate([np.stack([A, B_, C], -1).reshape(-1, 3), np.stack([C, B_, D], -1).reshape(-1, 3)]); Q = P.reshape(-1, 3); a = Q[T]; f = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); k = np.linalg.norm(f, axis=1) > 1e-10; T, f, a = T[k], f[k], a[k]
        if out is not None and (f * (a.mean(1) - (out if np.ndim(out) == 1 else np.asarray(out).reshape(-1, 3)[T].mean(1)))).sum() < 0: T = T[:, ::-1]
        if kind == 'hair': uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, m)[None], np.linspace(0, 1, n)[:, None]), -1).reshape(-1, 2)
        else: uv = np.tile([[.97, h.KIND[kind]]], (n * m, 1))
        return h.S.append(dict(P=Q, uv=uv, T=T, N=normals(Q, T), c=c, b=b, item=kind != 'hair')) or h.S[-1]
    def turn(h, prof, c, kind='cloth', n=28, at=(0, 0, 0), sq=(1, 1), tilt=(0, 0), warp=None, b=1, inside=False):
        """회전체: prof = [(반지름, 높이)…]. sq = 좌우·앞뒤 눌림, tilt = (앞으로, 옆으로) 기울임, warp(P) = 더 빚기"""
        pr = np.asarray(prof, float); a = np.arange(n + 1) / n * 2 * np.pi; P = np.stack([pr[:, :1] * np.sin(a) * sq[0], np.repeat(pr[:, 1:2], n + 1, 1), pr[:, :1] * np.cos(a) * sq[1]], -1); ax = np.stack([0 * P[..., 0], P[..., 1], 0 * P[..., 0]], -1)
        if warp: P = warp(P); 
        def R(X): cx, sx, cz, sz = math.cos(tilt[0]), math.sin(tilt[0]), math.cos(tilt[1]), math.sin(tilt[1]); x, y, z = X[..., 0], X[..., 1], X[..., 2]; y, z = y * cx - z * sx, y * sx + z * cx; x, y = x * cz - y * sz, x * sz + y * cz; return np.stack([x, y, z], -1) + np.asarray(at, float)
        return h.grid(R(P), c, kind, b=b, out=R(np.broadcast_to(np.array([0, pr[:, 1].mean(), 0]), P.shape)) if not inside else None)
    def tube(h, pts, r, c, kind='metal', n=12, m=6, tip=1.0, b=1):
        """점들을 잇는 관 (안경테·가죽끈). r = 굵기(수 또는 처음부터 끝까지 고르게 벌린 값들). 둘레의 기준은 앞마디에서 이어받는다 (곧추선 자리에서 뒤집혀 조여지지 않게)"""
        p = np.asarray(pts, float); t = np.linspace(0, len(p) - 1, n); i = np.minimum(t.astype(int), len(p) - 2); f = (t - i)[:, None]; q0, q1, q2, q3 = p[np.maximum(i - 1, 0)], p[i], p[i + 1], p[np.minimum(i + 2, len(p) - 1)]; C = .5 * (2 * q1 + (q2 - q0) * f + (2 * q0 - 5 * q1 + 4 * q2 - q3) * f ** 2 + (3 * q1 - q0 - 3 * q2 + q3) * f ** 3); D = nrm(np.gradient(C, axis=0)); e = [nrm(np.cross(D[0], [.13, 1, .07] if abs(D[0][1]) < .9 else [1, .1, 0]))]
        for d in D[1:]: e.append(nrm(e[-1] - d * np.dot(e[-1], d)))
        u = np.array(e); v = np.cross(D, u); rr = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r) if np.ndim(r) else np.full(n, r); a = np.arange(m + 1) / m * 2 * np.pi; P = C[:, None] + (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * v[:, None]) * rr[:, None, None]; return h.grid(P, c, kind, b=b, out=np.broadcast_to(C[:, None], P.shape))
    def ball(h, c0, r, c, kind='cloth', n=12, m=8, b=1, rot=None):
        """둥근 덩이 (구슬). r = 세 반지름"""
        a, e = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(0, np.pi, m + 1)); P = np.stack([np.sin(e) * np.sin(a), np.cos(e), np.sin(e) * np.cos(a)], -1) * np.broadcast_to(r, 3); P = P @ np.asarray(rot).T if rot is not None else P; return h.grid(P + np.asarray(c0, float), c, kind, b=b, out=np.asarray(c0, float))
    def skull(h, d, lift=0.):
        """머리통 겉의 점: 가운데(0, .09, -.005)에서 d 쪽"""
        if not hasattr(h, 'st'): f, q = h.sh['face'], h.sh['scalp']; h.st = tree(np.concatenate([f['P'], q['P']]), np.concatenate([f['T'], q['T'] + len(f['P'])]))
        c = np.array([0, .09, -.005]); d = nrm(np.asarray(d, float)); z = h.st.ray_cast(Vector(c + d * .3), Vector(-d), .3); return (np.array(z[0]) if z[0] is not None else c + d * .1) + d * lift
    LINE = [(.0, .152, .078), (.024, .150, .076), (.046, .142, .068), (.064, .126, .054), (.076, .104, .036), (.083, .078, .020), (.086, .055, -.018), (.078, .030, -.040), (.062, .012, -.056), (.040, .000, -.064), (.018, -.006, -.066)]
    def swept(h, to, m=22, w=.019, lift=.012, after=(), c='hair', th=.40, jit=.004, rng=(0, 1), rows=2, dense=1.0, b=None, sink=None):
        """이마·옆·뒷덜미에서 to(묶은 자리)로 빗어 모은 머리. after = 묶은 뒤로 흐르는 점들. rng = 머리 선의 어느 만큼(0 이마 ~ 1 뒷덜미). dense > 1 = 가운데를 촘촘히. sink = 뿌리를 살 밑으로 묻는 깊이(뭉툭한 첫머리가 앞머리를 뚫지 않게)"""
        L = np.array(h.LINE); to = np.asarray(to, float); cen = np.array([0, .09, -.005]); r = h.r
        def arc(a, b, t): om = math.acos(np.clip(a @ b, -1, 1)); return (math.sin((1 - t) * om) * a + math.sin(t * om) * b) / max(math.sin(om), 1e-4)
        for j in range(rows):
            for i in range(m):
                u = (i + .5 * (j % 2)) / (m - 1) * 2 - 1; u = np.sign(u) * abs(u) ** dense; a = abs(u) * (rng[1] - rng[0]) + rng[0]; f = np.clip(a, 0, 1) * (len(L) - 1); e = min(int(f), len(L) - 2); q = L[e] + (L[e + 1] - L[e]) * (f - e); q = q * [np.sign(u) if u else 1, 1, 1]; d0, d1 = nrm(q - cen), nrm(to - cen); mid = arc(d0, d1, .5); pts = []
                over = d0 @ d1 < -.55 and mid[1] < .45; way = nrm(np.array([np.sign(q[0] or 1) * .62, .62, -.10]))      # 곧장 가면 얼굴을 지나는 다발은 머리 옆으로 돌아간다
                for s_ in np.linspace(0, .86, 6): d = arc(d0, d1, s_) if not over else arc(d0, way, s_ / .45) if s_ < .45 else arc(way, d1, (s_ - .45) / .55); pts.append(h.skull(d, lift * (.25 + 1.0 * math.sin(math.pi * (.12 + .80 * s_))) * (1 - .35 * j) + r.normal(0, jit * .25) if sink is None or s_ > 0 else -sink))
                h.lock(pts + [to + r.normal(0, jit, 3)] + [np.asarray(x, float) + r.normal(0, jit * 1.6, 3) for x in after], w * r.uniform(.85, 1.15), th=th, n=13, m=6, c=c, root=.5, tip=.10 if after else .45, power=1.1, b=b)
    def slick(h, to, m=24, w=.0215, lift=.011, spread=0., c='hair', th=.25, jit=.003, rng=(0, 1), rows=2, sink=.003, tip=.35, end=None):
        """뒤로 빗어 넘긴 머리: 이마 선에서 정수리를 넘어(귀와 귀를 잇는 축을 돌아) 뒤로 나란히 흐른다. to = 모이는 자리(뒤통수·목덜미), spread = 거기서도 벌어져 있는 몫(0 = 한데 묶음), end = 묶지 않은 끝이 더 내려가는 길이"""
        L = np.array(h.LINE); to = np.asarray(to, float); cen = np.array([0, .09, -.005]); r = h.r; mine = []; t1 = math.atan2(to[1] - .09, to[2] + .005) % (2 * math.pi)
        for j in range(rows):
            for i in range(m):
                u = (i + .5 * (j % 2)) / (m - 1) * 2 - 1; a = abs(u) * (rng[1] - rng[0]) + rng[0]; f = np.clip(a, 0, 1) * (len(L) - 1); e = min(int(f), len(L) - 2); q = (L[e] + (L[e + 1] - L[e]) * (f - e) - cen) * [np.sign(u) if u else 1, 1, 1]; t0 = math.atan2(q[1], q[2]) % (2 * math.pi); t0 = t0 - 2 * math.pi if t0 > 1.75 * math.pi else t0; R = math.hypot(q[1], q[2]); pts = []; short_ = t1 - t0 < .9; side = sm(.20, .60, a)      # 관자놀이부터는 귀 위로 곧장 뒤로 간다
                for s_ in np.linspace(0, .88, 7):
                    t = t0 + (t1 - t0) * s_; k = 1 - (1 - spread) * sm(.30, 1, s_); d = nrm(np.array([q[0] * k + to[0] * sm(.30, 1, s_), math.sin(t) * R, math.cos(t) * R])); g = nrm(q * (1 - s_) + ((to - cen) + [q[0] * spread, 0, 0]) * s_ + np.array([np.sign(q[0]) * .055, .020 * sm(.36, .46, a) * (1 - sm(.62, .72, a)), 0]) * math.sin(math.pi * s_)); d = g if short_ else d * (1 - side) + g * side; pts.append(h.skull(d, -sink if s_ == 0 else lift * (.12 + 1.02 * math.sin(math.pi * (.06 + .82 * s_))) * (1 - .35 * j) + r.normal(0, jit * .25)))
                g = to + [q[0] * spread, 0, abs(q[0]) * spread * .35]; pts.append(g + r.normal(0, jit, 3))
                if end: pts.append(g + [q[0] * spread * .04, -end * r.uniform(.7, 1.2), .004 + abs(q[0]) * spread * .1])
                mine.append(h.lock(pts, w * r.uniform(.88, 1.12), th=th, n=15, m=6, c=c, root=.16, tip=.06 if end else tip, power=1.1, b=1 + r.uniform(-.035, .035)))
        h.melt(mine, lambda P: nrm(P - cen), .45, (.04, .80))
    def fringe(h, m=26, w=.0070, L=.030, lift=.0042, rng=(0, .62), c='hair', back=(0, .5, -1)):
        """이마 선의 잔머리: 뒤로 빗은 머리의 첫머리가 뭉툭하지 않게 살에서 가늘게 돋는다"""
        Q = np.array(h.LINE); cen = np.array([0, .09, -.005]); r = h.r
        for i in range(m):
            u = (i + r.uniform(.2, .8)) / m * 2 - 1; f = (abs(u) * (rng[1] - rng[0]) + rng[0]) * (len(Q) - 1); e = min(int(f), len(Q) - 2); q = (Q[e] + (Q[e + 1] - Q[e]) * (f - e)) * [np.sign(u) or 1, 1, 1]; d = nrm(q - cen); g = nrm(np.asarray(back, float) - d * (np.asarray(back, float) @ d)); l = L * r.uniform(.8, 1.25); k = h.lock([h.skull(d - g * .06, -.001), h.skull(d + g * l * 3, lift * .62), h.skull(d + g * l * 7, lift * .95), h.skull(d + g * l * 12, lift * .15)], w * r.uniform(.8, 1.2), th=.42, n=8, m=5, c=c, root=.12, tip=.10); k['uv'][:, 1] *= .40      # 끝의 밝은 빛깔은 쓰지 않는다: 빗은 머리 밑으로 이어져 보이게
    def curtain(h, part=(.006, .200, .052), n=7, y1=(.030, -.030), w=.0165, sides=(1, -1), c='hair', a0=.62, a1=1.30, lift=.018, th=.42, out=.006, jag=.022):
        """가르마에서 양옆으로 갈라져 이마를 드러내고 뺨을 감싸는 앞머리. jag = 끝이 들쭉날쭉한 길이 (고르면 톱니로 보인다)"""
        r = h.r; q = np.asarray(part, float)
        for s_ in sides:
            for i in range(n):
                t = i / max(1, n - 1); far_ = (.15, .9, .3, 1.15, .0, .75, .4)[(i + (s_ < 0) * 2) % 7]; a = a0 + (a1 - a0) * t; p0 = q + [s_ * .002, .006 * t, -.055 * t]; d = lambda a_, y: np.array([s_ * math.sin(a_), (y - .09) * 9.5, math.cos(a_)]); p1 = h.skull(d(a * .42 + .10 * t, .172), lift * .8); p2 = h.skull(d(a * .92, .128), lift * 1.15); p3 = h.skull(d(a + .22, .078), lift * 1.25 + out * .5); e = h.skull(d(a + .26, .050), lift * 1.1 + out); e[1] = y1[0] + (y1[1] - y1[0]) * (1 - t) + r.normal(0, .004) - jag * far_; m = (p3 + e) / 2 + nrm(np.array([p3[0], 0, p3[2]])) * out * .6; h.lock([p0, p1, p2, p3, m, e], w * (1.12 - .26 * far_) * r.uniform(.92, 1.08), th=th, n=14, m=6, c=c, root=.6, tip=.05, power=.85 + .35 * (far_ < .5))
    def kerchief(h, c='scarf', lift=.028, f0=.66, f1=2.72, wide=1.36):
        """머릿수건: 이마 위에서 뒤통수까지 머리를 덮는다 (머리털은 그 밑으로 눌린다)"""
        U, V = np.linspace(-1, 1, 23), np.linspace(0, 1, 15); P = np.array([[h.skull([math.sin(u * wide), math.cos(u * wide) * math.sin(f0 + (f1 - f0) * v + .16 * u * u * (1 - v)), math.cos(u * wide) * math.cos(f0 + (f1 - f0) * v + .16 * u * u * (1 - v))], lift - .010 * abs(u) ** 6 - .006 * (v < .01) + .0016 * math.sin(v * 26 + u * 5) * sm(.1, .5, v)) for u in U] for v in V]); return h.press(h.grid(P, c, out=np.array([0, .09, -.005])))
    def jaw(h, a, y, lift=0.):
        """얼굴 겉의 점: 세로축에서 a(라디안, 0 = 앞) 쪽으로 높이 y. 턱 아래로 내려가면 턱 끝 높이의 것"""
        if not hasattr(h, 'jt'): f, q = h.sh['face'], h.sh['ear']; h.jt = tree(f['P'], f['T']); h.jy = {}
        k = round(a, 3); d = np.array([math.sin(a), 0, math.cos(a)]); z = h.jt.ray_cast(Vector((d[0] * .3, y, d[2] * .3 - .004)), Vector(-d), .3)
        if k not in h.jy:      # 이 쪽 턱선의 높이
            ys = np.linspace(h.sh['face']['P'][:, 1].min() - .002, .06, 90); ok = [t for t in ys if h.jt.ray_cast(Vector((d[0] * .3, t, d[2] * .3 - .004)), Vector(-d), .3)[0] is not None and np.linalg.norm(np.array(h.jt.ray_cast(Vector((d[0] * .3, t, d[2] * .3 - .004)), Vector(-d), .3)[0])[[0, 2]]) > .055]; h.jy[k] = min(ok) if ok else 0.
        y0 = h.jy[k]
        if y < y0 or z[0] is None: z = h.jt.ray_cast(Vector((d[0] * .3, max(y, y0 + .001), d[2] * .3 - .004)), Vector(-d), .3)
        p = np.array(z[0]) if z[0] is not None else np.array([0, y, 0]) + d * .07; p[1] = y; return p + d * lift, y0
    def melt(h, Q, n, a=.80, v=(.22, .58)):
        """다발들(Q)이 한 덩어리로 보이게: 둥근 바탕의 법선(n = 점 → 법선)을 나눠 쓰고 뿌리와 끝의 빛깔 차이를 줄인다 (다발마다 제 법선을 쓰면 비늘처럼 보인다)"""
        for q in Q: q['N'] = nrm(n(q['P']) * a + q['N'] * (1 - a) + [0, h.r.uniform(-.11, .11), 0]); q['uv'][:, 1] = v[0] + (v[1] - v[0]) * q['uv'][:, 1]
    def beard(h, L=.05, n=17, w=.0095, out=.011, c='beard', side=.046, cheek=.012, tip=.35, jag=.010, split=0, seed=2, th=.42, A=1.46, soul=.30, wave=0., melt=(.80, (.22, .58))):
        """턱수염: 턱을 감싸는 도톰한 덩어리(결 그림이 흐른다) 위에 가는 다발을 얹어 결과 끝을 만든다. L = 턱 끝에서 내려온 길이, side = 귀 앞에서 시작하는 높이, cheek = 뺨 선이 처지는 깊이, tip = 끝이 가운데로 모이는 정도, split = 끝이 둘로 갈라지는 폭, soul = 아랫입술 밑을 비우는 너비(라디안)"""
        r = np.random.default_rng(seed); M0 = MOUTH[h.b.sex]; cy = h.sh['face']['P'][:, 1].min(); U = np.linspace(-1, 1, 41); V = np.linspace(0, 1, 13); ph = r.uniform(0, 6)
        def top(a): t = abs(a) / A; m = M0 + .004 - .020 * math.exp(-(a / soul) ** 4); return m + (side - m) * sm(.42, 1, t) ** 1.15 - cheek * math.sin(math.pi * np.clip((t - .34) / .66, 0, 1))      # 뺨 위의 선
        def low(a): t = abs(a) / A; return cy - L * (1 - sm(.02, .78, t)) ** .85 - .004 * (1 - t)
        def at(a, v, k=1.0):
            y = top(a) + (low(a) - top(a)) * v; p, y0 = h.jaw(a, y); b = np.clip((y0 + .004 - y) / max(.02, L + .02), 0, 1); d = np.array([math.sin(a), 0, math.cos(a)]); o = out * (sm(-.02, .30, v) * (1 - .55 * sm(.55, 1, v))) * (1 - .55 * sm(.62, 1, abs(a) / A)) * k; q = p + d * (o - .0012 * (1 - sm(0, .1, v))); s_ = 1 - tip * b ** 1.3; x = q[0] * s_ + (split * np.sign(a) * b if split else 0); z = q[2] * (1 - .16 * b) - .004 * b + .006 * b * (1 - abs(a) / A); return np.array([x + wave * math.sin(y * 90 + ph) * b, q[1], z])
        P = np.array([[at(u * A, v) for u in U] for v in V]); q = h.grid(P, c, kind='hair', out=np.array([0, .01, .0])); q['uv'][:, 0] = (np.tile(U, len(V)) * 1.5 + 1.5) % 1.0 * .9 + .05; q['uv'][:, 1] = .12 + .78 * q['uv'][:, 1]; q['b'] = .97; K = cKDTree(q['P']); base = q['N']; mine = []
        for j, (v0, v1, m) in enumerate(((.02, .50 + .8 * L, n + 6), (.26 - .6 * L, .80 + .8 * L, n + 2), (.50 - 1.6 * L, 1.0, n))):
            for i in range(m):
                a = ((i + .5 * (j % 2) + r.uniform(-.18, .18)) / (m - 1) * 2 - 1) * A * .985; t = abs(a) / A
                if t > 1: continue
                e = v1 + (jag / max(.02, top(a) - low(a))) * r.uniform(-.4, 1) * (j == 2); X = [at(a, v0, .86), at(a * .995, v0 + (v1 - v0) * .35, 1.10), at(a * .985, v0 + (v1 - v0) * .7, 1.14), at(a * .97, min(e, 1.35), .9)]; mine.append(h.lock(X, w * r.uniform(.85, 1.2) * (1 - .42 * sm(.5, 1, t)), th=th, n=8, m=5, c=c, up=nrm(np.array([math.sin(a), .12, math.cos(a)])), tip=.08, root=.35, power=1.0))
        h.melt(mine, lambda P: base[K.query(P)[1]], *melt)
    def stache(h, L=.030, drop=.012, w=.0052, c='beard', n=5, out=.0045, th=.6, seed=4, gap=.0016, curl=0.):
        """콧수염: 코 밑 가운데에서 윗입술을 따라 양옆으로 흐르는 가는 다발. L = 한쪽 길이, drop = 끝이 처지는 만큼"""
        r = np.random.default_rng(seed); y0 = MOUTH[h.b.sex]
        for s_ in (-1, 1):
            for i in range(n):
                t = i / max(1, n - 1); x0 = gap + .0035 * t; l = L * (1 - .30 * abs(t - .35)) * r.uniform(.94, 1.06); a = lambda x: math.atan2(x, .092); Y = [y0 + .0125 - .0050 * t, y0 + .0105 - .0055 * t, y0 + .0060 - .0060 * t - drop * .22, y0 - .0045 * t - drop]; X = [x0, x0 + l * .30, x0 + l * .68, x0 + l]; G = [.0006, 1., 1.05, .55]; h.lock([h.jaw(s_ * a(x), max(y, h.sh['face']['P'][:, 1].min() + .004), out * g)[0] * [1, 0, 1] + [0, y + (curl * (j == 3)), 0] for j, (x, y, g) in enumerate(zip(X, Y, G))], w * (1 - .18 * t), th=th, n=9, m=6, c=c, up=nrm(np.array([s_ * .35, .15, 1])), tip=.10, root=.55, power=1.0)
    def press(h, q, gap=.004):
        """천 조각(격자) 밑의 머리털을 천 안쪽으로 누른다: 가장자리에서 머리털이 천을 뚫어 톱니가 지지 않게"""
        c = np.array([0, .09, -.005]); t = tree(q['P'], q['T'])
        for s_ in h.S:
            if s_.get('item'): continue
            for i, a in enumerate(s_['P'] - c):
                l = float(np.linalg.norm(a)); d = Vector(a / max(l, 1e-6)); z = t.ray_cast(Vector(c), d, .3)
                if z[0] is not None: k, w = z[3] - gap, 1.
                else: e = t.find_nearest(Vector(c + a), .03); e = None if e[0] is None else np.array(e[0]) - c; k = 0 if e is None else float(np.linalg.norm(e)) - gap; w = 0 if e is None else 1 - sm(.002, .014, float(np.linalg.norm(e / (k + gap) - a / max(l, 1e-6))) * l)      # 천 밖으로 1cm까지는 비스듬히 눕는다
                if w > 0 and l > k: s_['P'][i] = c + a / l * (l + (k - l) * w)
        return q
    def behind(h, reach=.014):
        """귓바퀴를 뚫고 나온 머리털은 귀 뒤로 넘긴다 (귀를 덮고 지나가는 긴 머리는 그대로)"""
        t = tree(h.sh['ear']['P'], h.sh['ear']['T'])
        for q in h.S:
            if q.get('item'): continue
            for i in np.nonzero(np.abs(q['P'][:, 0]) > .070)[0]:
                p = q['P'][i]; s = math.copysign(1, p[0]); z = t.ray_cast(Vector(p), Vector((-s, 0, 0)), reach)
                if z[0] is not None: q['P'][i, 0] = z[0][0] - s * .009
    def tuckin(h, at, ax, R, k=.90, sel=None, brim=0):
        """모자 속으로 들어간 머리털을 누른다: at = 모자 테두리 가운데, ax = 모자가 향한 쪽, R = 테두리 안 반지름, brim = 챙 너비(챙을 뚫고 올라온 머리털을 챙 밑으로)"""
        at, ax = np.asarray(at, float), nrm(np.asarray(ax, float))
        for q in h.S:
            if q.get('item') or (sel and not sel(q)): continue
            d = q['P'] - at; y = d @ ax; r = d - y[:, None] * ax; l = np.linalg.norm(r, axis=1); g = sm(-.012, .010, y); m = np.minimum(1, R * (1 - .55 * np.clip(y / .12, 0, 1) ** 2) * k / np.maximum(l, 1e-6)); y2 = np.where(y > 0, np.minimum(y, .085 * np.sqrt(np.clip(1 - (np.minimum(l, R) / R) ** 2, .0, 1)) + .02), y); q['P'] = at + (y * (1 - g) + y2 * g)[:, None] * ax + r * (1 - g + g * m)[:, None]
            if brim: d = q['P'] - at; y = d @ ax; r = d - y[:, None] * ax; t = np.clip((np.linalg.norm(r, axis=1) - R) / brim, 0, 1); y1 = np.minimum(y, -.014 - .024 * t); q['P'] = np.where(((t > 0) & (y > -.05))[:, None], at + y1[:, None] * ax + r, q['P'])
    def ring(h, c0, ax, R, r, n=16, m=7, flat=1.0, c='cord', kind='cloth', sq=1.0):
        """고리: 가운데 c0, 구멍이 향한 쪽 ax, 큰 반지름 R, 굵기 r (flat = 구멍 방향으로 늘임, sq = 세로로 늘임)"""
        ax = nrm(np.asarray(ax, float)); u = nrm(np.cross(ax, [1, .1, 0] if abs(ax[0]) < .8 else [0, 0, 1])); v = np.cross(ax, u); a, b = np.meshgrid(np.arange(n + 1) / n * 2 * np.pi, np.arange(m + 1) / m * 2 * np.pi, indexing='ij'); d = np.cos(a)[..., None] * u * sq + np.sin(a)[..., None] * v; C = np.asarray(c0, float) + d * R; P = C + d * (r * np.cos(b))[..., None] + ax * (r * flat * np.sin(b))[..., None]; return h.grid(P, c, kind, out=C)
    def plush(h, G, a, col, step=1.75, L=1.0, c='fur', tol=.07, top=.030, wide=.40, own=.30, fork=2, vary=(.10, .66)):
        """옷에 두른 털: 몸 그물에 붙은 털 말이(그림 a에서 빛깔 col인 덩어리)를 떼고, 그 줄을 따라 수염과 같은 결의 도톰한 다발을 양옆으로 눕혀 심는다. 굵은 줄(top 위)은 등에도 한 줄 더. wide = 다발 너비, own = 다발 제 법선의 몫(크면 나무 조각처럼 각져 보인다), vary = 결 그림에서 쓰는 자리(좁을수록 다발 밝기가 고르다)"""
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; g = G['body']; T = g['T']; i = weld(g['P'], 1e-4); t = i[T]; m = i.max() + 1; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (m, m)), directed=False)[1][t[:, 0]]
        uv = g['uv'][T].mean(1); H_, W_ = a.shape[:2]; px = a[np.clip(((1 - uv[:, 1]) * H_).astype(int), 0, H_ - 1), np.clip((uv[:, 0] * W_).astype(int), 0, W_ - 1)] / 255.; gone = np.zeros(len(T), bool); strips = []
        for k in np.unique(l):
            on = l == k
            if on.sum() > 80 and np.linalg.norm(np.median(px[on], 0) - col) < tol: gone |= on; strips.append(np.unique(T[on]))
        keep = np.unique(T[~gone]); body = cKDTree(g['P'][keep]); down = np.array([0, -1., 0]); count = 0
        for v in strips:
            P = g['P'][v]; near = cKDTree(P); c0 = P.mean(0); _, sv, ax = np.linalg.svd(P - c0, full_matrices=False); loop = sv[1] > .35 * sv[0]; ring = False
            if loop:
                q = np.arctan2((P - c0) @ ax[1], (P - c0) @ ax[0]); z = np.sort(q); gap = np.diff(np.r_[z, z[0] + 2 * np.pi]); j = gap.argmax(); io = np.argsort(q); ring = np.linalg.norm(P[io[j]] - P[io[(j + 1) % len(z)]]) < .055; q = (q - (0 if ring else z[(j + 1) % len(z)])) % (2 * np.pi); q /= q.max()
            else: q = (P - c0) @ ax[0]; q = (q - q.min()) / np.ptp(q)
            n = 40 if loop else 14; x = np.arange(n) / n if ring else np.linspace(.02, .98, n); d = np.abs(x[:, None] - q[None]); d = np.minimum(d, 1 - d) if ring else d; w = np.exp(-(d / (.9 / n)) ** 2); w /= w.sum(1, keepdims=True); C = w @ P; G_ = nrm(np.gradient(C, axis=0)); z = P[None] - C[:, None]; rad = float(np.sqrt(np.median((w * ((z ** 2).sum(-1) - (z * G_[:, None]).sum(-1) ** 2)).sum(1))))
            wrap = lambda A, s_: np.stack([np.interp(s_ * n, np.arange(n + 1), np.r_[A[:, e_], A[0, e_]]) if ring else np.interp(s_ * (n - 1), np.arange(n), A[:, e_]) for e_ in range(A.shape[1])], 1)
            for _ in range(3): C = (np.roll(C, 1, 0) + 2 * C + np.roll(C, -1, 0)) / 4 if ring else np.concatenate([C[:1], (C[:-2] + 2 * C[1:-1] + C[2:]) / 4, C[-1:]])
            seg = np.linalg.norm(np.diff(np.concatenate([C, C[:1]]) if ring else C, axis=0), axis=1); tot = seg.sum(); s0 = np.r_[0, np.cumsum(seg)] / tot; K = max(3, round(tot / max(rad * step, .034))); fine = np.linspace(0, 1, K * 2 + 1); C = np.stack([np.interp(fine, s0, np.r_[C[:, e_], C[0, e_]] if ring else C[:, e_]) for e_ in range(3)], 1)
            D = nrm(np.gradient(C, axis=0)); 
            if ring: D[0] = D[-1] = nrm(C[1] - C[-2])
            _, ix = body.query(C, 24); N = nrm(g['N'][keep][ix].mean(1)); O = nrm(C - c0) if loop else np.tile([[0, 0, 1.]], (len(C), 1)); N = nrm(N * np.where((N * O).sum(1, keepdims=True) > 0, 1, 0) + O * .8); N = nrm(N - D * (N * D).sum(1, keepdims=True))
            for _ in range(4): N[1:-1] = nrm(N[:-2] + N[1:-1] * 2 + N[2:]); N = nrm(N - D * (N * D).sum(1, keepdims=True))
            if ring: N[0] = N[-1] = nrm(N[0] + N[-1])
            B = np.cross(D, N); f = h.r.uniform; J_, W2 = g['J'][v], g['W'][v]; en = np.ones(len(C)) if ring else np.clip(np.minimum(fine, 1 - fine) * tot / (rad * 1.3), .30, 1) ** .5; a_ = np.arange(9) / 8 * 2 * np.pi
            tube = C[:, None] + (np.cos(a_)[None, :, None] * N[:, None] + np.sin(a_)[None, :, None] * B[:, None]) * (rad * .94 * en)[:, None, None]; q_ = h.grid(tube, c, 'hair', out=np.broadcast_to(C[:, None], tube.shape)); q_['uv'][:, 1] = .30; q_['uv'][:, 0] = np.abs(np.repeat(fine * tot / .05, 9) % 2 - 1);      # 결이 줄을 가로지르게
            mine = [q_]; sp = max(rad * step, .034); cl = cKDTree(C)
            for y in range(0, len(C) - (1 if ring else 0)):
                for sd, row in [(1 if y % 2 else -1, 1)] + ([(-1 if y % 2 else 1, 0)] if rad > top else []):
                    R_ = rad * en[y]; o, nn, bb, tt = C[y], N[y], B[y] * sd, D[y]; sl = (tt @ down) * 1.3
                    for z in np.linspace(-1, 1, fork):      # 한 자리에 끝이 갈라진 가닥 몇
                        p0, p1 = (.40, 2.05) if row else (-.45, 1.20); p1 *= f(.84, 1.10); slip = tt * ((sl + f(-.25, .25)) * R_ * L + z * sp * f(.10, .26)); sag = down * R_ * f(.20, .60) * L; far_ = f(.08, .58) * L if row else f(.03, .16); pts = []
                        for u in (0, .33, .68, 1): p_ = p0 + (p1 - p0) * u; pts.append(o + tt * z * sp * .24 + (nn * math.cos(p_) + bb * math.sin(p_)) * R_ * (.74 + .30 * min(1, u * 3) + far_ * u ** 2) + slip * u + sag * u ** 2)
                        mine.append(h.lock(pts, sp * wide * f(.86, 1.15) * (.7 + .3 * en[y]), th=.34, n=5, m=4, c=c, up=nrm(nn * .6 + bb * (.8 if row else .3)), root=.85, tip=.03, power=1.0, b=f(.97, 1.03))); mine[-1]['cut'] = (0, f(*vary)); count += 1
            for q_ in mine: ix = near.query(q_['P'])[1]; q_['JW'] = (J_[ix], W2[ix]); q_['fur'] = True; ic = cl.query(q_['P'])[1]; z = q_['P'] - C[ic]; z -= D[ic] * (z * D[ic]).sum(1, keepdims=True); q_['N'] = nrm(nrm(z) * (1.15 - own) + q_['N'] * own)      # 법선은 둥근 말이의 것을 나눠 쓴다: 다발마다 제 법선을 쓰면 비늘처럼 보인다
        T = T[~gone]; r_ = np.full(len(g['P']), -1); r_[keep] = np.arange(len(keep)); G['body'] = {q: (u[keep] if q != 'T' else r_[T]) for q, u in g.items()}; print('   두른 털', len(strips), '줄', count, '다발', int(gone.sum()), '면을 뗌')
    def out(h, at, k, L, bi, cloth=None):
        """한 덩어리로: 빛깔(뿌리→끝 물들임·다발마다 밝기·안쪽 그늘), 뼈 무게(긴 머리는 목·등을 따라간다), 흔들림"""
        P = np.concatenate([q['P'] for q in h.S]); N = np.concatenate([q['N'] for q in h.S]); uv = np.concatenate([q['uv'] for q in h.S]); o = np.cumsum([0] + [len(q['P']) for q in h.S]); T = np.concatenate([q['T'] + a for q, a in zip(h.S, o)]); T = T[np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) > 1e-12]; sid = np.repeat(np.arange(len(h.S)), np.diff(o)); item = np.repeat([bool(q.get('item')) for q in h.S], np.diff(o)); t = uv[:, 1]; C = np.zeros((len(P), 3)); pal = {'hair': (L['hair'], L.get('root'), L.get('tip')), **{k: v if isinstance(v, tuple) else (v, None, None) for k, v in L.get('dyes', {}).items()}}
        for i, q in enumerate(h.S): m = slice(o[i], o[i + 1]); a, r, e = pal[q['c']]; a = hexc(a); r = a * .74 if r is None else hexc(r); e = a * 1.10 if e is None else hexc(e); s = t[m][:, None]; C[m] = a * (q['b'] if np.ndim(q['b']) == 0 else np.asarray(q['b'])[:, None]) if q.get('item') else ((r + (a - r) * sm(.0, .42, s)) * (1 - sm(.45, 1., s)) + e * sm(.45, 1., s)) * q['b']
        tr = tree(P, T); cen = np.array([0, .085, 0.]); d = nrm(P - cen * [1, 0, 1] - np.stack([0 * t, np.clip(P[:, 1], -.02, .085), 0 * t], 1)); occ = np.zeros(len(P))
        for i, (p, u) in enumerate(zip(P.tolist(), d.tolist())):
            x = tr.ray_cast(Vector(p) + Vector(u) * .0035, Vector(u), .06); occ[i] = 0 if x[0] is None else 1
        w = weld(P); nb = np.concatenate([w[T[:, [0, 1]]], w[T[:, [1, 2]]], w[T[:, [2, 0]]]]); nb = np.concatenate([nb, nb[:, ::-1]]); n = w.max() + 1; dg = np.maximum(np.bincount(nb[:, 0], minlength=n), 1); z = np.bincount(w, occ, n) / np.maximum(np.bincount(w, minlength=n), 1)
        for _ in range(4): z = .4 * z + .6 * np.bincount(nb[:, 0], z[nb[:, 1]], n) / dg
        ao = z[w]; ao[np.repeat([bool(q.get('fur')) for q in h.S], np.diff(o))] *= .25; C *= (1 - .42 * ao)[:, None] * (1 - np.array([0, .06, .02])[None] * ao[:, None]); X = P * k + at; J = np.zeros((len(P), 4), int); J[:] = (bi['head'], bi['neck_01'], bi['spine_03'], 0); y = P[:, 1]; a, b2 = sm(-.045, -.115, y), sm(-.11, -.20, y); W = np.stack([1 - a, a * (1 - b2), a * b2, 0 * a], 1)
        for i, q in enumerate(h.S):
            if q.get('head'): W[o[i]:o[i + 1]] = [1, 0, 0, 0]
            if 'JW' in q: J[o[i]:o[i + 1]], W[o[i]:o[i + 1]] = q['JW']; X[o[i]:o[i + 1]] = q['P']
            if q.get('bone'): J[o[i]:o[i + 1], 0] = bi[q['bone']]; W[o[i]:o[i + 1]] = [1, 0, 0, 0]; X[o[i]:o[i + 1]] = q['P']
        v_ = uv[:, 1].copy(); u_ = uv[:, 0].copy()
        for i, q in enumerate(h.S):      # 짧은 털 다발은 결 그림의 한 도막만 쓴다: 통째로 눌러 담으면 유리 조각처럼 보인다
            if 'cut' in q: m = slice(o[i], o[i + 1]); u_[m] = q['cut'][0] + u_[m]; v_[m] = q['cut'][1] + v_[m] * .22
        return dict(P=X, N=N, uv=np.clip(np.stack([np.where(item, u_, u_ * .92 + .01), v_], 1), 0, 1), T=T, col=np.sqrt(np.clip(C, 0, 1)), J=J, W=W, sway=np.where(item, 0, np.clip(sm(.25, 1.0, t) * np.clip((.06 - y) / .20, 0, 1), 0, 1)), sid=sid, tree=tree(X, T))
def rows(q, k):
    """다발의 줄(v)을 k개마다 하나만 남긴다: 줄 사이를 이어 붙인다 (끝점과 뿌리는 그대로)"""
    v = np.round(q['uv'][:, 1], 4); L = np.unique(v); keep = set(L[::k].tolist()) | {L[0], L[-1], L[-2]} if len(L) > 6 else set(L.tolist()); near = np.array(sorted(keep)); t = near[np.abs(near[None] - v[:, None]).argmin(1)]; P, u = q['P'], q['uv']; m = np.arange(len(P)); ok = np.isin(v, near); idx = np.nonzero(ok)[0]; X = np.stack([u[:, 0], v * 8], 1); T_ = cKDTree(X[idx]); m[~ok] = idx[T_.query(np.stack([u[~ok, 0], t[~ok] * 8], 1))[1]]; T = m[q['T']]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; a = P[T]; T = T[np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) > 1e-9]; T = T[np.unique(np.sort(T, 1), axis=0, return_index=True)[1]]; g = np.unique(T); w = np.full(len(P), -1); w[g] = np.arange(len(g)); return dict(q, P=P[g], N=q['N'][g], uv=u[g], T=w[T])

# ───────── 담기
def mend(q):
    """길이가 0인 법선을 이웃 점의 것으로 메운다 (얇은 다발은 앞뒷면이 서로 지운다): 그대로 두면 휴대폰 칩에서 까만 화소가 된다"""
    N, T, P = np.array(q['N'], float), q['T'], q['P']; bad = lambda: np.linalg.norm(N, axis=1) < .5
    for _ in range(4):
        z = bad()
        if not z.any(): return q if _ == 0 else dict(q, N=N)
        S = np.zeros(N.shape); [np.add.at(S, T[:, i], N[T[:, j]]) for i in range(3) for j in range(3) if i != j]; z &= np.linalg.norm(S, axis=1) > 1e-6; N[z] = nrm(S[z])
    z = bad(); N[z] = nrm(P[z] - P.mean(0) + [0, 1e-4, 0]); return dict(q, N=N)
def pour(name, H, M):
    """그물들을 .bin으로. M[이름] = {P, N, uv, T, J, W, col?, lay?, dye?, morph?}"""
    M = {k: mend(q) for k, q in M.items()}; blob = bytearray(); H['meshes'] = []
    def put(a): at = len(blob); blob.extend(a.tobytes()); blob.extend(b'\0' * (-len(blob) % 4)); return at
    for k, q in M.items():
        n = len(q['P']); lo, hi = q['P'].min(0), q['P'].max(0); wide = n > 65535; g = {'name': k, 'n': n, 'tri': len(q['T']), 'lo': lo.round(5).tolist(), 'hi': hi.round(5).tolist()}; lo, hi = np.array(g['lo']), np.maximum(np.array(g['hi']), np.array(g['lo']) + 1e-5)
        g['pos'] = put(np.round(np.clip((q['P'] - lo) / (hi - lo), 0, 1) * 65535).astype('<u2')); g['nor'] = put(np.round(np.clip(q['N'], -1, 1) * 127).astype('i1')); g['uv'] = put(np.round(np.clip(q['uv'], 0, 1) * 65535).astype('<u2')); g['j'] = put(q['J'].astype('u1')); w = np.round(q['W'] / np.maximum(q['W'].sum(1, keepdims=True), 1e-9) * 255).astype(int); i = w.argmax(1); w[np.arange(n), i] += 255 - w.sum(1); g['w'] = put(w.astype('u1')); g['idx'] = put(q['T'].astype('<u4' if wide else '<u2').ravel()); g['wide'] = int(wide)
        if 'col' in q: g['col'] = put(np.round(np.clip(q['col'], 0, 1) * 255).astype('u1'))
        for e in ('lay', 'dye'):
            if e in q: g[e] = put(np.asarray(q[e]).astype('u1'))
        if 'morph' in q:
            g['morph'] = []
            for e, d in q['morph'].items(): mx = float(np.abs(d).max()) or 1; g['morph'].append({'n': e, 'k': round(mx, 6), 'at': put(np.round(d / mx * 127).astype('i1'))})
        H['meshes'].append(g)
    js = json.dumps(H, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4); open(f'{OUT}/{name}.bin', 'wb').write(pack.pack(struct.pack('<I', len(js)) + js + bytes(blob)))
def take(H, blob):
    M = {}
    for g in H['meshes']:
        P, N, T = layers.mesh(H, blob, g); n = g['n']; G = lambda k, d, c: np.frombuffer(bytes(blob[g[k]:g[k] + n * c * np.dtype(d).itemsize]), d).reshape(n, c); q = dict(P=P, N=N, T=T, uv=G('uv', '<u2', 2) / 65535., J=G('j', 'u1', 4).astype(int), W=G('w', 'u1', 4) / 255.)
        if g.get('col') is not None: q['col'] = G('col', 'u1', 3) / 255.
        for k in ('lay', 'dye'):
            if g.get(k) is not None: q[k] = G(k, 'u1', 1)[:, 0].astype(int)
        M[g['name']] = q
    return M
def bare(g, Q):
    """목에 닿은 깃·목수건은 깊이를 물리지 않는다 (lay 0). 몸을 만들 때의 값은 옛 목에 맞춘 것이라 새 머리의 목(Q)에 다시 맞춘다: 물린 자리로 목살이 들쭉날쭉 비친다"""
    if 'lay' not in g: return
    d = cKDTree(Q[Q[:, 1] < Q[:, 1].min() + .13]).query(g['P'])[0]; t = sm(.018, .055, d); C = layers.shells(g['P'], g['T'])[1]
    for c in np.unique(C):
        m = C == c
        if m.sum() < 900 and np.median(d[m]) < .040: t[m] = 0      # 목을 두른 것은 통째로
    g['lay'] = np.round(g['lay'] * t).astype(int)
def top4(S): i = np.argsort(-S, 1)[:, :4]; w = np.take_along_axis(S, i, 1); return i, w / np.maximum(w.sum(1, keepdims=True), 1e-9)
def corners(q, uvc, N=None):
    """모서리마다의 그림 자리(uvc: [면, 3, 2])로 꼭짓점을 가른다"""
    T = q['T']; key = np.concatenate([T.reshape(-1, 1), np.round(uvc.reshape(-1, 2) * 16384).astype(int)], 1); u, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = T.reshape(-1)[ix]; return v, uvc.reshape(-1, 2)[ix], inv.reshape(-1, 3)
def decimate(q, ratio):
    """멀리서 보는 성긴 그물 (블렌더 decimate)"""
    me = bpy.data.meshes.new('d'); me.from_pydata([tuple(p) for p in q['P'].tolist()], [], [tuple(t) for t in q['T'].tolist()]); uv = me.uv_layers.new(name='u'); uv.data.foreach_set('uv', q['uv'][q['T'].reshape(-1)].astype(np.float32).ravel()); o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg).to_mesh(); n = len(e.vertices); P = np.empty(n * 3); e.vertices.foreach_get('co', P); P = P.reshape(-1, 3); e.calc_loop_triangles(); m = len(e.loop_triangles); T = np.empty(m * 3, int); e.loop_triangles.foreach_get('vertices', T); Lp = np.empty(m * 3, int); e.loop_triangles.foreach_get('loops', Lp); uv = np.empty(len(e.loops) * 2, np.float32); e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[Lp].reshape(-1, 3, 2); r = dict(P=P, T=T.reshape(-1, 3)); v, uu, tt = corners(r, uv); i = cKDTree(q['P']).query(P[v])[1]; out = dict(P=P[v], uv=uu, T=tt, N=normals(P[v], tt)); [out.__setitem__(k, q[k][i]) for k in ('J', 'W', 'col', 'dye') if k in q]; bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return out

def scale(H, G, k):
    """몸을 늘이고 줄인다 (키·어깨): 그물과 뼈 자리를 같이"""
    for q in G.values(): q['P'] = q['P'] * k; q['N'] = nrm(q['N'] / k)
    for q in H['bones']: q['at'] = [round(float(x), 5) for x in np.array(q['at']) * k]
    H['h'] = round(H['h'] * float(k[1]), 4)
    if H.get('eye0'): H['eye0'] = [float(x) for x in np.array(H['eye0']) * k]
    if H.get('skirt'): H['skirt']['end'] = [[round(float(x), 4) for x in np.array(e) * k] for e in H['skirt']['end']]
    if H.get('skirt') and H['skirt'].get('r'): H['skirt']['r'] = [round(float(x * (k[0] + k[2]) / 2), 4) for x in H['skirt']['r']]
def unhat(H, G):
    """몸 그물에 붙어 있던 옛 모자(머리뼈만 따르는 덩어리)를 뗀다"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; hb = [q['n'] for q in H['bones']].index('head')
    for k in ('body', 'far'):
        g = G[k]; w = ((g['J'] == hb) * g['W']).sum(1); T = g['T']
        if k == 'body': i = weld(g['P'], 1e-4); t = i[T]; m = i.max() + 1; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (m, m)), directed=False); l = lab[t[:, 0]]; a = np.bincount(l, w[T].mean(1)) / np.maximum(np.bincount(l), 1); on = a[l] > .95; uv = g['uv'][T[on]].mean(1); print('   옛 모자', int(on.sum()), '면')
        else:
            on = np.zeros(len(T), bool)
            if len(uv): on = (cKDTree(uv).query(g['uv'][T].mean(1))[0] < .010) & (w[T].min(1) > .9)
        T = T[~on]; u = np.unique(T); r = np.full(len(g['P']), -1); r[u] = np.arange(len(u)); G[k] = {q: (v[u] if q != 'T' else r[T]) for q, v in g.items()}

def seal(name, g):
    """옷 그림에서 조각과 조각 사이를 저마다 가장 가까운 조각의 빛깔로 메운다. 구울 때는 큰 칸으로 어림해 메워서, 옆 조각 빛깔이 이음매에 가는 줄로 비쳤다"""
    uv = np.stack([g['uv'][:, 0], 1 - g['uv'][:, 1]], 1); o = {}; from scipy.ndimage import label
    n = len(g['P']); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; e = np.concatenate([g['T'][:, [0, 1]], g['T'][:, [1, 2]]]); isl = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)[1]; got = {}
    for k in 'cnm':
        a = np.asarray(Image.open(f'{SRC}/{name}_{k}.webp').convert('RGB')); h, w = a.shape[:2]
        if (h, w) not in got:
            on, v = raster(uv, g['T'], (0, 0, w, h), isl[:, None].astype(np.float32)); I = np.where(on, np.round(v[..., 0]), -1); q = np.pad(I, 1, constant_values=-1); c = on & (q[:-2, 1:-1] == I) & (q[2:, 1:-1] == I) & (q[1:-1, :-2] == I) & (q[1:-1, 2:] == I); lb, m = label(on); keep = np.zeros(m + 1, bool); keep[np.unique(lb[c])] = True; got[h, w] = distance_transform_edt(~(c | (on & ~keep[lb])), return_indices=True)
        d, i = got[h, w]; o[k] = np.where((d < 20)[..., None], a[i[0], i[1]], a)
    return o
def recolor(name, H, M, S, o):
    """손·팔 같은 몸의 살도 새 살빛으로 (o = 옷 그림 셋)"""
    c, m = o['c'] / 255., np.asarray(Image.fromarray(o['m']).resize(o['c'].shape[1::-1], Image.BILINEAR), float) / 255; g = M['body']; on = raster(np.stack([g['uv'][:, 0], 1 - g['uv'][:, 1]], 1), g['T'], (0, 0, c.shape[1], c.shape[0]), g['P'][:, :1])[0]; sk = on & (m[..., 2] < .13)
    if sk.sum() > 200:
        L = lin(c); old = np.median(L[sk], 0); a = gaussian_filter((m[..., 2] < .13).astype(float), 1.0)[..., None]; new = S * np.clip(L / old, .30, 1.6) ** .85; L = L + (new - L) * np.clip(a * 1.5 - .25, 0, 1); o['c'] = (srgb(np.clip(L, 0, 1)) * 255 + .5).astype('u1'); print('   살빛', srgb(old).round(2), '→', srgb(S).round(2), int(sk.sum()))
    H['skin'] = [round(float(x), 4) for x in S]

# ───────── 한 사람
BASES = {}
def make(name, R, fast=False):
    """R: sex · k(크기) · F(얼굴형) · L(빛깔·그림) · hair(h, R): 머리털 다발 고르기"""
    if os.path.realpath(SRC) == os.path.realpath(OUT): sys.exit('SRC(옛 몸)와 OUT(나올 곳)은 달라야 한다: 이미 얹은 머리 위에 또 얹게 된다')
    t0 = time.time(); lap = lambda q: print(f'{name} {q}', round(time.time() - t0, 1), flush=True); src = f'{SRC}/{name}.bin'; H, blob = layers.read(src); G = take(H, blob); b = BASES.get(R['sex']) or BASES.setdefault(R['sex'], vroid.Base(R['sex'])); F, L, k = R.get('F', {}), R['L'], R.get('k', 1.06); sh = shape(b, F); fresh = 'stub' not in G
    if fresh: unhat(H, G)
    sc = np.array(R.get('body', (1, 1, 1)), float) / np.array(H.get('sc', (1, 1, 1)), float)
    if np.abs(sc - 1).max() > 1e-6: scale(H, G, sc)
    H['sc'] = [float(x) for x in R.get('body', (1, 1, 1))]
    if fresh:      # 처음: 멀리서 보는 그물에서 옛 머리를 뺀다 (그림 자리로 알아본다)
        h, f = G['head'], G['far']; m = raster(np.stack([h['uv'][:, 0], 1 - h['uv'][:, 1]], 1), h['T'], (0, 0, 1024, 1024), h['P'][:, :1])[0]; c = f['uv'][f['T']].mean(1); on = m[np.clip(((1 - c[:, 1]) * 1024).astype(int), 0, 1023), np.clip((c[:, 0] * 1024).astype(int), 0, 1023)]; T = f['T'][~on]; u = np.unique(T); w = np.full(len(f['P']), -1); w[u] = np.arange(len(u)); G['far'] = {q: (v[u] if q != 'T' else w[T]) for q, v in f.items()}
        lo = h['P'][:, 1].min(); top = {q['n']: q['at'][1] for q in H['bones']}['head'] + .02; kp = (h['P'][h['T']][..., 1] < top).all(1); T = h['T'][kp]; u = np.unique(T); w = np.full(len(h['P']), -1); w[u] = np.arange(len(u)); G['stub'] = dict(P=h['P'][u], N=h['N'][u], uv=h['uv'][u], T=w[T], J=h['J'][u], W=h['W'][u])
    q, at, stub, (ys, y1, zc) = graft(H, G, sh, b, F, k, R['ys']); bi = {x['n']: i for i, x in enumerate(H['bones'])}; lap('목 이음')
    h = Hair(b, sum(map(ord, name)), sh); R['hair'](h, R); h.behind(); R.get('fur') and h.plush(G, np.asarray(Image.open(f'{SRC}/{name}_c.webp').convert('RGB')), **R['fur']); ho = h.out(at, k, L, bi); lap(f'머리털 {len(h.S)}다발 {len(ho["T"])}면')
    p = Painter(b, sh, F, L); extra = R.get('extra'); hats = [] 
    p.face(hair=ho['tree'], at=at, k=k); p.rest(at, k, y1); lap('살갗')
    # 그림 자리
    P, T, tag = q['P'], q['T'], q['tag']; X = np.zeros((len(P), 2)); x0, y0, w, hh = RECT['face']; f = np.isin(tag, ('face', 'ear')); X[f] = q['uv'][f] * [w, hh] + [x0, y0]; mid = lambda r: np.array([RECT[r][0] + RECT[r][2] / 2, RECT[r][1] + RECT[r][3] / 2]); X[tag == 'scalp'] = mid('scalp'); X[tag == 'stub'] = mid('plain'); C = X[T]; nk = np.isin(tag, ('neck', 'loft')); x0, y0, w, hh = RECT['neck']; a = np.arctan2(P[:, 0], P[:, 2] - zc) / (2 * np.pi) + .5; v = np.clip((at[1] + .022 * k - P[:, 1]) / (at[1] + .022 * k - ys), 0, 1); tn = nk[T].all(1) | (nk[T].any(1) & (tag[T] != 'stub').all(1)); A = a[T]; far = (A.max(1) - A.min(1)) > .5; A = np.where(far[:, None] & (A < .5), 1., A); C[tn] = np.stack([x0 + 2 + A * (w - 4), y0 + 2 + v[T] * (hh - 4)], -1)[tn]; UV = np.stack([C[..., 0] / FS, 1 - C[..., 1] / FH], -1)
    N = normals(P, T); vid, uv, tt = corners(dict(T=T), UV); J, W = top4(q['S'][vid]); Pw = P[vid]; tg = tag[vid]; z = (Pw[:, 2] - at[2]) / k; prox = np.where(np.isin(tg, ('face', 'scalp')), 1.0, 0) * (1 - sm(-.30, -.72, N[vid][:, 1]) * (tg == 'face') * sm(MOUTH[b.sex] - .016, MOUTH[b.sex] - .026, (Pw[:, 1] - at[1]) / k)); near = cKDTree(P[tag == 'ear']).query(Pw)[0]; prox = np.minimum(prox, np.where(tg == 'face', 1, .9)); col = np.stack([prox, np.zeros(len(vid)), np.zeros(len(vid))], 1); names = list(vroid.MORPH); head = dict(P=Pw, N=N[vid], uv=uv, T=tt, J=J, W=W, col=col, morph={n: q['M'][n][vid] for n in names})
    # 입속·흰자 (밝기를 납작하게)
    for r in ('mouth', 'white'):
        s = sh[r]; x0, y0, w, hh = RECT[r]; u = np.stack([(x0 + 1 + np.clip(s['uv'][:, 0], 0, 1) * (w - 2)) / FS, 1 - (y0 + 1 + np.clip(s['uv'][:, 1], 0, 1) * (hh - 2)) / FH], 1); n = len(s['P']); o = len(head['P']); hd = np.zeros((n, 4), int); hd[:] = (bi['head'], 0, 0, 0); ww = np.zeros((n, 4)); ww[:, 0] = 1; add = dict(P=s['P'] * k + at, N=normals(s['P'], s['T']), uv=u, J=hd, W=ww, col=np.tile([[0, 1., 0]], (n, 1)))
        for e in add: head[e] = np.concatenate([head[e], add[e]])
        head['T'] = np.concatenate([head['T'], s['T'] + o]); head['morph'] = {e: np.concatenate([d, s['M'][e] * k]) for e, d in head['morph'].items()}
    # 눈 (홍채 → 눈꺼풀 선 → 속눈썹 → 눈썹 차례로 겹쳐 그린다)
    E = {e: [] for e in ('P', 'N', 'uv', 'T', 'col')}; mo = {e: [] for e in names}; o = 0
    for r in ('iris', 'line', 'lash', 'brow'):
        s, s0 = sh[r], b.parts[r]; x0, y0, w, hh = ERECT[r]
        if r == 'iris': c = np.where(s0['P'][:, :1] > 0, b.eye['l'], b.eye['r']); d = s0['P'] - c; u = np.stack([.5 + d[:, 0] / (2 * IR[0] * 1.16), .5 - d[:, 1] / (2 * IR[1] * 1.16)], 1)
        else: u = s0['uv']
        u = np.clip(u, 0, 1); E['uv'].append(np.stack([(x0 + 1 + u[:, 0] * (w - 2)) / EW, 1 - (y0 + 1 + u[:, 1] * (hh - 2)) / EH], 1)); E['P'].append(s['P'] * k + at); E['N'].append(normals(s['P'], s['T'])); E['T'].append(s['T'] + o); E['col'].append(np.tile([[1. if r == 'iris' else 0, 1. if r == 'brow' else 0, 0]], (len(u), 1))); [mo[e].append(s['M'][e] * k) for e in names]; o += len(u)
    E = {e: np.concatenate(v) for e, v in E.items()}; n = len(E['P']); J = np.zeros((n, 4), int); J[:, 0] = bi['head']; W = np.zeros((n, 4)); W[:, 0] = 1; eyes = dict(E, J=J, W=W, morph={e: np.concatenate(v) for e, v in mo.items()})
    # 뼈: 머리는 목 위 관절에서 돈다, 눈은 새 자리
    for x in H['bones']:
        if x['n'] == 'head': x['at'] = [0.0, round(float(at[1]), 5), round(float(at[2]), 5)]
        if x['n'] in ('eye_l', 'eye_r'): c = (sh['iris']['P'][sh['iris']['P'][:, 0] * (1 if x['n'][-1] == 'l' else -1) > 0].mean(0)) * k + at; x['at'] = [round(float(e), 5) for e in c]
    hair = dict(P=ho['P'], N=ho['N'], uv=ho['uv'], T=ho['T'], J=ho['J'], W=ho['W'], col=ho['col'], dye=np.round(ho['sway'] * 255)); fz = np.isin(ho['sid'], [i for i, x in enumerate(h.S) if x.get('fur')]); plain = hair      # 먼 모습에는 옷에 두른 털을 넣지 않는다 (먼 몸 그물에 옛 말이가 있다)
    if fz.any(): u = np.nonzero(~fz)[0]; w = np.full(len(fz), -1); w[u] = np.arange(len(u)); t = w[hair['T']]; plain = {e: (x[u] if e != 'T' else t[(t >= 0).all(1)]) for e, x in hair.items()}
    [bare(G[e], head['P']) for e in ('body', 'far')]
    M = {'body': G['body'], 'head': head, 'eyes': eyes, 'hair': hair, 'far': G['far'], 'headfar': decimate(head, .30), 'hairfar': decimate(plain, .22), 'stub': G['stub']}
    if extra: extra(M, at, k, bi, H, L)
    art = seal(name, G['body']); recolor(name, H, G, p.S, art); [Image.fromarray(art[e]).save(f'{OUT}/{name}_{e}.webp', quality=q_, method=6) for e, q_ in (('c', 86), ('n', 84), ('m', 78))]; H.pop('eye', 0); H.pop('hair', 0); H.update(style='vr', crown=(at + k * np.array([0, .085, -.004])).round(4).tolist(), face=(at + k * np.array([0, .058, -.002])).round(4).tolist() + [round(k, 4)], tops=round(float(ho['P'][:, 1].max()), 4)); pour(name, H, M); Image.fromarray(p.image(), 'RGBA').save(f'{OUT}/{name}_f.webp', quality=88, method=6, exact=True); Image.fromarray(eyepaint(b, sh, F, L), 'RGBA').save(f'{OUT}/{name}_e.webp', quality=90, method=6, exact=True, alpha_quality=95)
    lap(' '.join(f'{e}:{len(m["T"])}' for e, m in M.items()) + f' · {os.path.getsize(f"{OUT}/{name}.bin") // 1024}KB f{os.path.getsize(f"{OUT}/{name}_f.webp") // 1024}KB e{os.path.getsize(f"{OUT}/{name}_e.webp") // 1024}KB'); return p

def locktex():
    """머리털 결 그림 lock.webp: VRoid 본보기 머리 그림에서 결만 뽑는다 (평균 .8, 좌우로 이어진다)"""
    v = vroid.Vrm('HairSample_Female'); q = max(v.mesh('Hair'), key=lambda q: len(q['uv'])); a = lin(v.image(q['m'])[..., :3]).mean(2); a = np.asarray(Image.fromarray((a * 65535).astype('<u2').astype('i4')).resize((256, 512), Image.LANCZOS), float) / 65535; a = a / gaussian_filter(a, (60, 40), mode=('nearest', 'wrap')); a = np.clip(.8 * (1 + (a - 1) * 1.15), 0, 1); a[:, 242:] = .8; Image.fromarray((a * 255 + .5).astype('u1')).convert('RGB').save(f'{OUT}/lock.webp', quality=82, method=6)

if __name__ == '__main__':
    import cast
    if not os.path.exists(f'{OUT}/lock.webp') or 'lock' in sys.argv: locktex()
    for n in [a for a in sys.argv[1:] if a != 'lock'] or cast.CAST: make(n, cast.CAST[n])
