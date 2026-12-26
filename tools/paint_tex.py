"""손으로 칠한 듯한 겉그림 만들기 (사진 없이): 모양(돌·널·기와·짚…)을 높이로 빚고 → 덩어리마다 빛깔과 명암을 주고 → 붓자국으로 다시 그린다.
python3 tools/paint_tex.py [이름…]  → assets/tex/p_<이름>_diff·_nor·_arm.webp 와 평균 빛깔 assets/tex/paint.json (scene.js TONE이 쓴다)"""
import sys, os, json, math, fcntl
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('OUT', os.path.join(HERE, '..', 'assets', 'tex')); N = 1024
rnd = np.random.default_rng
mix = lambda a, b, t: a + (b - a) * t
clip = lambda a, lo=0., hi=1.: np.clip(a, lo, hi)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
blur = lambda a, s: gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode='wrap')
rgb = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.
E = lambda a: a[..., None]
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) + .5      # Y는 위에서 아래로


def value(x, y, fx, fy, seed):
    """이어 붙는 부드러운 잡음 0~1 (x·y = 0~1, fx·fy = 칸 수)"""
    r = rnd(seed).random((fy, fx)).astype(np.float32); u, v = x * fx, y * fy; i, j = np.floor(u).astype(int), np.floor(v).astype(int); f, g = u - i, v - j; f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g); i0, i1, j0, j1 = i % fx, (i + 1) % fx, j % fy, (j + 1) % fy
    return mix(mix(r[j0, i0], r[j0, i1], f), mix(r[j1, i0], r[j1, i1], f), g)


def fbm(fx, fy, seed, o=4, k=.5, x=None, y=None):
    x, y = X / N if x is None else x, Y / N if y is None else y; s = 0; a = 1; t = 0
    for q in range(o): s = s + a * value(x, y, fx << q, fy << q, seed + q * 17); t += a; a *= k
    return s / t


def dabs(src, ang, cell, L, W, seed, tone=.05, cover=1., wob=.18, order=None, rag=.5, hue=.012):
    """붓자국 한 겹: 칸마다 하나씩 놓은 붓점(반길이 L, 반폭 W, 방향 ang)을 그 자리 빛깔 하나로 칠한다. 겹치면 order(없으면 아무렇게나)가 큰 것이 위"""
    G = N // cell; r = rnd(seed); cx = (np.arange(G)[None, :] + r.random((G, G))) * cell; cy = (np.arange(G)[:, None] + r.random((G, G))) * cell; iy, ix = cy.astype(int) % N, cx.astype(int) % N
    col = src[iy, ix] * (1 + r.normal(0, tone, (G, G, 1))) + r.normal(0, hue, (G, G, 3)); th = (ang if np.isscalar(ang) else ang[iy, ix]) + r.normal(0, wob, (G, G)); ls, ws = L * (.7 + .6 * r.random((G, G))), W * (.7 + .6 * r.random((G, G))); on = r.random((G, G)) < cover; pr = r.random((G, G)) if order is None else order[iy, ix] + r.random((G, G)) * .02; sd = r.random((G, G)) * 97
    gx, gy = (X // cell).astype(int), (Y // cell).astype(int); best = np.full((N, N), -1e9, np.float32); out = src.copy(); K = int(math.ceil(max(L, W) * 1.3 / cell)) + 0; ca, sa = np.cos(th), np.sin(th)
    for dy in range(-K, K + 1):
        for dx in range(-K, K + 1):
            j, i = (gy + dy) % G, (gx + dx) % G; ux = X - (cx[j, i] + (gx + dx - i) * cell); uy = Y - (cy[j, i] + (gy + dy - j) * cell); c, s = ca[j, i], sa[j, i]
            a, b = (ux * c + uy * s) / ls[j, i], (uy * c - ux * s) / ws[j, i]; q = a * a * a * a + b * b
            if rag: h = np.sin(np.floor(b * 3.5 + sd[j, i]) * 12.9898) * 43758.5453; q = q + (h - np.floor(h)) * rag * a * a
            m = (q < 1) & on[j, i] & (pr[j, i] > best); best[m] = pr[j, i][m]; out[m] = col[j, i][m]
    return out


def grad(h): return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5


def cells(P, warp=None, k=7, soft=5., ax=1., ay=1.):
    """보로노이 칸: 가장 가까운 점 번호, 칸 가장자리까지 거리(px, 모서리는 둥글게), 칸 안 자리(px). ax·ay = 자의 눈금(크면 그쪽으로 좁다)"""
    Q = P * N * np.array([ax, ay]); box = np.array([N * ax, N * ay]); T = cKDTree(Q, boxsize=box); x, y = X.copy(), Y.copy()
    if warp is not None: x, y = x + warp[0], y + warp[1]
    q = np.stack([(x * ax) % box[0], (y * ay) % box[1]], -1).reshape(-1, 2); d, i = T.query(q, k=k, workers=-1); wrap = lambda v: v - box * np.round(v / box); a = Q[i[:, 0]]; m = np.full(len(q), 0., np.float64)
    for j in range(1, k): b = wrap(Q[i[:, j]] - a); e = (d[:, j] ** 2 - d[:, 0] ** 2) / (2 * np.maximum(np.linalg.norm(b, axis=1), 1e-6)); m += np.exp(-e / soft)
    o = wrap(q - a); return i[:, 0].reshape(N, N), (-soft * np.log(np.maximum(m, 1e-12))).reshape(N, N).astype(np.float32), (o / np.array([ax, ay])).reshape(N, N, 2).astype(np.float32)


def relax(P, it=3, ax=1., ay=1., k=.6):
    """점을 고르게 편다 (칸 크기가 비슷해지게)"""
    r = rnd(1); s = np.array([ax, ay])
    for _ in range(it): q = r.random((60000, 2)); T = cKDTree((P % 1) * s, boxsize=s); i = T.query(q * s)[1]; d = q - P[i] % 1; d -= np.round(d); c = np.bincount(i, minlength=len(P)); P = P % 1 + k * np.stack([np.bincount(i, d[:, a], len(P)) / np.maximum(c, 1) for a in (0, 1)], 1)
    return P % 1


def lay(nx, ny, seed, jx=.28, jy=.16, brick=.5):
    r = rnd(seed); return np.array([((i + .5 + brick * (j % 2) + r.uniform(-jx, jx)) / nx % 1, ((j + .5 + r.uniform(-jy, jy)) / ny) % 1) for j in range(ny) for i in range(nx)])


def pick(pal, n, seed, var=.05):
    r = rnd(seed); P = np.array([rgb(c) for c in pal]); a, b = r.integers(0, len(P), n), r.integers(0, len(P), n); c = mix(P[a], P[b], r.random((n, 1)) * .5); return c * (1 + r.normal(0, var, (n, 1)))


def ink(c, mask, col, k=1.): return mix(c, np.broadcast_to(np.asarray(col, np.float32), c.shape), E(clip(mask * k)))


def stones(P, pal, seed, gap, bevel, side=0., tilt=.35, ax=1., ay=1., wob=6., crack=.0, var=.06, soft=5.):
    """돌무더기 겉: 둥글린 돌마다 빛깔·기울기, 가장자리 밝은 줄, 틈 그늘. side = 위에서 빛이 드는 몫(벽 1, 바닥 0)"""
    w = [(fbm(9, 9, seed + 3) - .5) * wob * 2 + (fbm(40, 40, seed + 5, 2) - .5) * wob * .7, (fbm(9, 9, seed + 4) - .5) * wob * 2 + (fbm(40, 40, seed + 6, 2) - .5) * wob * .7]; i, d, o = cells(P, w, soft=soft, ax=ax, ay=ay); r = rnd(seed + 9); n = len(P)
    t = clip((d - gap) / bevel); dome = 1 - (1 - t) ** 2.2; ti = r.normal(0, tilt, (n, 2)); lift = r.random(n) * .25; h = dome * (1 + lift[i]) + (o * ti[i]).sum(-1) / 60 * t; inn = sm(-.4, 1.2, (d - gap))
    c = pick(pal, n, seed + 1, var)[i]; lum = 1 + .16 * (h - 1.05); lum += side * clip(-o[..., 1] / 46, -1, 1) * .11; lum += (fbm(5, 5, seed + 21) - .5) * .16 + (fbm(22, 22, seed + 22, 3) - .5) * .14; c = c * E(lum)
    if crack:      # 돌에 난 금 몇 줄
        z = fbm(6, 6, seed + 31, 4) - .5; line = np.exp(-(z / .010) ** 2) * sm(.52, .62, fbm(5, 5, seed + 33, 2)) * t; c = c * E(1 - crack * line); h = h - line * .12; c = c * E(1 + crack * .6 * np.roll(line, 3, 0))
    return c, h, d, i, inn, t


def rim(c, h, s, k, side=0.):
    """모서리 밝은 줄: 둘레보다 솟은 자리. side 1이면 위쪽 모서리만"""
    e = clip((h - blur(h, s)) * 2.2); gy = blur(grad(h)[1], 1.2); top = mix(1., clip(.5 + gy * 40), side); return c * E(1 + k * e * top)


# ---- 겉 하나씩: (빛깔 sRGB, 높이, 법선 세기, 거칠기) ----
def cobble():
    """돌길: 크고 작은 둥근 돌, 틈에 흙과 이끼. 틈 너비가 자리마다 다르다"""
    r = rnd(12); P = relax(np.r_[lay(6, 6, 3, .34, .26), r.random((14, 2))], 1, k=.45); gw = 5 + 13 * sm(.35, .75, fbm(5, 5, 13, 3)); c, h, d, i, inn, t = stones(P, [0xbfb096, 0xaea48f, 0xcab998, 0xa39b8c, 0xb8a585, 0xb4aa97], 11, gw, 17, tilt=.30, wob=9, crack=.22, soft=11.)
    g = fbm(7, 7, 41, 5); dirt = mix(rgb(0x86704f), rgb(0xa08a62), E(g)); moss = mix(rgb(0x6f7f3c), rgb(0x92a24e), E(fbm(30, 30, 43, 3))); low = mix(dirt, moss, E(sm(.50, .64, fbm(4, 4, 45, 4)))); low = dabs(low, fbm(4, 4, 46, 2) * 6, 16, 12, 5, 47, .06, 1); low = low * E(.80 + .24 * sm(-8, 8, d - gw)); c = rim(c, h, 9, .42); c = mix(low, c, E(inn)); a = fbm(4, 4, 7, 3) * 6.3
    c = dabs(c, a, 32, 26, 13, 1, .03, .9); c = dabs(mix(c, rim(c, h, 7, .20), .8), a + .8, 16, 13, 6, 2, .04, .7); f = mix(low, c, E(sm(-3.5, .5, d - gw))); f = f * E(1 - .30 * np.exp(-((d - gw + 1) / 3.4) ** 2)); f = f * E(1 + .13 * np.exp(-((d - gw - 7) / 3.5) ** 2) * sm(.35, .65, fbm(12, 12, 47, 2)))
    return f, h * 9 * inn, 1.0, .92 - .10 * t


def stonewall():
    P = relax(np.r_[lay(5, 7, 5, .36, .20), rnd(6).random((10, 2))], 1, ay=1.5, k=.45); c, h, d, i, inn, t = stones(P, [0xb6aa98, 0xa59a8a, 0xc4b8a2, 0x958d82, 0xb09f86, 0xa8a196], 23, 4 + 7 * sm(.4, .8, fbm(5, 7, 25, 3)), 18, side=1, tilt=.42, ay=1.5, wob=9, crack=.3, soft=8.)
    low = mix(rgb(0x5a4c3e), rgb(0x78685a), E(fbm(9, 9, 51, 3))); c = rim(c, h, 8, .75, .85); a = fbm(4, 4, 8, 3) * 2.2 - 1.1
    c = dabs(c, a, 32, 28, 12, 3, .035, .9); c = dabs(rim(c, h, 7, .22, 1), a * .6, 16, 15, 5.5, 4, .045, .65); gw = 4 + 7 * sm(.4, .8, fbm(5, 7, 25, 3)); f = mix(low, c, E(sm(-3, 1, d - gw))); f = f * E(1 - .30 * np.exp(-((d - gw + 1) / 3.5) ** 2)); return f, h * 11 * inn, 1.15, .95 - .08 * t


def rock():
    """바위: 비스듬히 쪼개진 큰 면들이 부드럽게 만난다. 면마다 밝기가 다르고 금은 드물다"""
    r = rnd(61); w = [(fbm(4, 4, 63, 3) - .5) * 90, (fbm(4, 4, 64, 3) - .5) * 90]; h = 0
    for m, sf, k, sd, ax in ((13, 26., 1., 65, 1.1), (44, 12., .36, 66, 1.25)):      # 큰 면, 그 위의 작은 면: 이웃한 기울기를 물려 부드러운 능선이 된다
        q = rnd(sd); P = relax(q.random((m, 2)), 1, k=.4); T = cKDTree(P * N * [ax, 1], boxsize=[N * ax, N]); D, I = T.query(np.stack([((X + w[0]) * ax) % (N * ax), (Y + w[1]) % N], -1).reshape(-1, 2), k=6, workers=-1); ti = q.normal(0, 1, (m, 2)) * [.14, .20]; W = np.exp(-(D - D[:, :1]) / sf); W /= W.sum(1, keepdims=True); o = np.stack([(X + w[0]).ravel()[:, None] - P[I, 0] * N, (Y + w[1]).ravel()[:, None] - P[I, 1] * N], -1); o -= N * np.round(o / N); h = h + k * ((o * ti[I]).sum(-1) * W).sum(1).reshape(N, N)
    h = h + (fbm(6, 6, 67, 5) - .5) * 16; gx, gy = grad(blur(h, 2.)); lit = clip(.5 + gy * 1.5 - gx * .45); base = mix(rgb(0xa89f92), rgb(0xc6bba8), E(fbm(3, 3, 69, 4))); c = base * E(.80 + .32 * lit); c = mix(c, rgb(0x868a98) * E(.86 + .3 * lit), E(clip(.46 - lit) * 1.3)); a = fbm(3, 3, 70, 2) * 2.2 - .5
    c0 = c; c = dabs(c, a, 64, 62, 26, 5, .022, .95, hue=.007); c = dabs(mix(c, c0, .6), a + .3, 32, 32, 12, 6, .028, .85, hue=.007); e = clip((h - blur(h, 14)) / 8, -1, 1); c = c * E(1 + .16 * e); z = fbm(4, 4, 71, 5) - .5; ck = np.exp(-(z / .0065) ** 2) * sm(.60, .70, fbm(3, 3, 72, 2)); c = ink(c, ck, rgb(0x5c5450), .7); c = c * E(1 + .22 * np.roll(ck, 5, 0) * (1 - ck)); c = dabs(c, a + .5, 16, 15, 5, 7, .035, .4, hue=.007)
    return c, h * .8 - ck * 6, .7, .95


def facets(n, seed, amp, warp, ax=1., ay=1.):
    """맞물린 모난 면: 높이를 준 점들을 세모로 이어 꺾인 면을 만든다 (이어 붙게 3×3으로 되풀이). (높이 px, 면 번호, 기울기 x, 기울기 y)"""
    from scipy.spatial import Delaunay
    r = rnd(seed); S = np.array([ax, ay]); P = relax(r.random((n, 2)), 2, k=.6); z = r.normal(0, 1, n) * amp; T = np.concatenate([P + [i, j] for j in (-1, 0, 1) for i in (-1, 0, 1)]) * N * S; Z = np.tile(z, 9); D = Delaunay(T)
    q = (np.stack([(X + warp[0]) % N, (Y + warp[1]) % N], -1) * S).reshape(-1, 2); i = D.find_simplex(q); V = D.simplices; p0, p1, p2 = T[V[:, 0]], T[V[:, 1]], T[V[:, 2]]; z0, z1, z2 = Z[V[:, 0]], Z[V[:, 1]], Z[V[:, 2]]
    d1, d2, e1, e2 = p1 - p0, p2 - p0, z1 - z0, z2 - z0; det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; gx, gy = (e1 * d2[:, 1] - e2 * d1[:, 1]) / det, (e2 * d1[:, 0] - e1 * d2[:, 0]) / det
    h = z0[i] + (q[:, 0] - p0[i, 0]) * gx[i] + (q[:, 1] - p0[i, 1]) * gy[i]; key = np.round((T[V].mean(1) % (N * S)) * 8).astype(np.int64); f = lambda v: v.reshape(N, N).astype(np.float32)
    return f(h), f((key[i, 0] * 7919 + key[i, 1] * 104729) % 9973), f(gx[i] * ax), f(gy[i] * ay)


def cave():
    """굴 벽: 모난 바위 면이 서로 맞물려 꺾인다. 위를 보는 면은 밝고 따뜻하게, 처진 면은 서늘하게, 튀어나온 모서리엔 밝은 붓자국. 가는 금은 긋지 않는다 (채굴 화면의 진짜 금과 헷갈리지 않게)"""
    w = [(fbm(4, 4, 163, 3) - .5) * 60, (fbm(4, 4, 164, 3) - .5) * 60]; w2 = [(fbm(9, 9, 173, 3) - .5) * 30, (fbm(9, 9, 174, 3) - .5) * 30]
    A = facets(26, 165, 30, w, 1.15, .80); B = facets(110, 166, 9.5, w, 1.1, .85); C = facets(430, 167, 2.4, w2, 1.05, .9); h = A[0] + B[0] + C[0]
    lit = (A[3] * 1.5 - A[2] * .7) * 1.0 + (B[3] * 1.5 - B[2] * .7) * .85 + (C[3] * 1.5 - C[2] * .7) * .35; hs = blur(h, 2.4); lap = -(np.roll(hs, 1, 0) + np.roll(hs, -1, 0) + np.roll(hs, 1, 1) + np.roll(hs, -1, 1) - 4 * hs); hb = blur(h, 7); lb = -(np.roll(hb, 4, 0) + np.roll(hb, -4, 0) + np.roll(hb, 4, 1) + np.roll(hb, -4, 1) - 4 * hb) / 16
    t = clip(.52 + lit * .50 + (fbm(3, 3, 169, 4) - .5) * .34 + ((A[1] * .37 + B[1] * .61) % 1 - .5) * .10); d, m, l = rgb(0x777380), rgb(0xa2978b), rgb(0xc8baa4); c = np.where(E(t) < .5, mix(d, m, E(sm(0, 1, t * 2))), mix(m, l, E(sm(0, 1, t * 2 - 1))))
    up = clip(lap * 2.6) * .9; dn = clip(-lb * 9.) ; c = mix(c, np.broadcast_to(rgb(0x524d5c), c.shape), E(clip(dn) * .55)); c = mix(c, np.broadcast_to(rgb(0xe6dac2), c.shape), E(clip(up) * .55)); a = np.arctan2(B[3] + A[3] * .8, B[2] + A[2] * .8) + 1.57
    c0 = c; c = dabs(c, a, 32, 38, 15, 25, .022, .95, hue=.008); c = dabs(mix(c, c0, .70), a + .3, 16, 20, 7, 26, .026, .85, hue=.008); c = dabs(mix(c, c0, .45), a - .2, 16, 13, 4, 27, .03, .5, hue=.008)
    return c, blur(h, 1.6) * 1.25 + (fbm(10, 10, 171, 4) - .5) * 7, .62, .95


def plaster():
    b = fbm(3, 3, 81, 5); c = mix(rgb(0xe9dcc2), rgb(0xf7eedb), E(b)); a = fbm(3, 3, 82, 3) * 5; c = dabs(c, a, 64, 66, 30, 8, .018, 1, hue=.006); c = dabs(mix(c, mix(rgb(0xe9dcc2), rgb(0xf7eedb), E(b)), .5), a + .7, 32, 38, 12, 9, .020, .8, hue=.005); z = fbm(4, 4, 83, 5) - .5; on = sm(.60, .70, fbm(3, 3, 84, 2)); line = np.exp(-(z / .006) ** 2) * on; c = c * E(1 - .16 * line); c = c * E(1 + .05 * np.roll(line, 3, 0)); h = b * 5 + fbm(20, 20, 85, 3) * 1.6 - line * 1.2; return c, h, .8, .96


def dirt():
    b = fbm(4, 4, 91, 5); c = mix(rgb(0xa1835a), rgb(0xc6a878), E(b)); a = fbm(3, 3, 92, 3) * 4; c = dabs(c, a, 64, 58, 24, 10, .018, 1, hue=.006); c = dabs(c, a + .5, 32, 30, 11, 11, .026, .6, hue=.006); r = rnd(93); P = r.random((70, 2)); i, d, o = cells(P, [(fbm(30, 30, 94, 2) - .5) * 9, (fbm(30, 30, 95, 2) - .5) * 9], soft=2.); R = (5 + 15 * r.random(70) ** 2.2)[i]; q = np.hypot(o[..., 0], o[..., 1] * 1.25) / R; in_ = sm(1.06, .92, q); hh = np.sqrt(clip(1 - q * q)); pc = pick([0xb5a78e, 0xa39682, 0xc9b895], 70, 96)[i]; pc = pc * E(.80 + .30 * hh); c = c * E(1 - .28 * sm(1.5, 1.0, q) * (1 - in_)); c = mix(c, pc, E(in_)); h = b * 10 + hh * R * .35; return c, h, .9, .97


def grass():
    """풀밭 바닥: 짧은 붓자국. 빛깔은 셰이더가 다시 입히므로 밝기 결만 쓸모 있다"""
    b = fbm(5, 5, 101, 5); c = mix(rgb(0x6f8f35), rgb(0xa9bd55), E(sm(.25, .75, b))); a = 1.57 + (fbm(5, 5, 102, 3) - .5) * 2.4; c = dabs(c, a, 32, 24, 9, 12, .05, 1, wob=.5); c = dabs(c, a, 16, 17, 3.6, 13, .09, .9, wob=.6, order=Y / N * 0 + fbm(9, 9, 103, 2)); c = dabs(c * 1.06, a, 16, 13, 2.4, 14, .12, .35, wob=.7); return c, b * 8 + c[..., 1] * 7, .8, .98


def _grain(seed, across, along, knots, freq, vert):
    """나뭇결 흐름: 옹이를 비껴 흐르는 줄. (흐름 값 psi, 결 방향, 옹이 세기)"""
    u, v = (Y, X) if vert else (X, Y); r = rnd(seed); psi = v + (fbm(2, along, seed + 1, 3) if vert else fbm(along, 2, seed + 1, 3)) * 0; w = fbm(across, along, seed + 2, 3) if vert else fbm(along, across, seed + 2, 3); psi = psi + (w - .5) * 34; kn = np.zeros((N, N), np.float32)
    for (ku, kv, R) in knots: du = (u - ku + N / 2) % N - N / 2; dv = (v - kv + N / 2) % N - N / 2; q = (du / (R * 2.6)) ** 2 + (dv / R) ** 2; psi = psi + np.sign(dv) * R * .85 * np.exp(-q * .8) * (1 - np.exp(-np.abs(dv) / (R * .35))); kn = np.maximum(kn, np.exp(-((du / (R * .62)) ** 2 + (dv / (R * .42)) ** 2) ** 1.5))
    gx, gy = grad(blur(psi, 1.5)); return psi, np.arctan2(-gx, gy) if not vert else np.arctan2(-gx, gy), kn


def planks():
    """널 13장 (결은 가로). 널마다 빛깔·옹이·이 빠진 모서리"""
    M = 13; r = rnd(111); H = N / M; row = np.floor(Y / H).astype(int); t = Y / H - row; edge = (value(X / N, (row + .5) / M, 14, M, 112) - .5) * 3.4 + (value(X / N, (row + .5) / M, 60, M, 113) - .5) * 1.8; d = np.minimum(t, 1 - t) * H + edge - 1.6; ks = [(r.random() * N, (j + .32 + .36 * r.random()) * H, 9 + 7 * r.random()) for j in range(M) for _ in range(1 if r.random() < .75 else 0)]; psi, a, kn = _grain(114, 26, 3, ks, 1, False)
    c = pick([0xa98a66, 0x9c7c58, 0xb79a76, 0x93765a, 0xa88f72], M, 115, .06)[row]; c = c * E(1 + (fbm(3, 40, 116, 3) - .5) * .22); s = np.sin(psi * .62 + fbm(4, 30, 117, 2) * 9) * .5 + .5; ln = sm(.80, 1., s) * sm(.35, .65, fbm(5, 40, 118, 3)); c = dabs(c, a, 32, 70, 5.5, 15, .045, 1, wob=.03); c = c * E(1 - .26 * ln); c = c * E(1 + .12 * np.roll(ln, 2, 0)); c = ink(c, kn, rgb(0x5e4128), .8); c = dabs(c, a, 16, 34, 2.4, 16, .06, .55, wob=.03)
    e = sm(0, 2.6, d); c = c * E(1 + .30 * np.exp(-((d - 4) / 2.2) ** 2) * mix(.35, 1, t < .5)); c = mix(np.broadcast_to(rgb(0x4a3524), c.shape), c, E(e)); h = sm(-1, 6, d) * 7 - ln * 1.3 - kn * 1.5 + r.random(M)[row] * 2.5; return c, h, 1.0, .9


def beam():
    """각재: 세로 결, 긴 갈라짐 몇 줄, 자귀 자국"""
    r = rnd(121); ks = [(r.random() * N, r.random() * N, 13 + 9 * r.random()) for _ in range(5)]; psi, a, kn = _grain(124, 7, 2, ks, 1, True); a = a; base = mix(rgb(0x8f7657), rgb(0xb49a78), E(fbm(14, 2, 126, 4))); s = np.sin(psi * .40 + fbm(24, 3, 127, 2) * 8) * .5 + .5; ln = sm(.80, 1., s) * sm(.35, .62, fbm(30, 4, 128, 3)); adz = value(X / N, Y / N, 9, 15, 129); c = base * E(.94 + .12 * adz); c = dabs(c, a, 32, 84, 7, 17, .045, 1, wob=.03); c = c * E(1 - .24 * ln) * E(1 + .12 * np.roll(ln, 2, 1)); c = ink(c, kn, rgb(0x5a4028), .8)
    z = fbm(9, 1, 131, 3, x=X / N + (fbm(3, 3, 132, 2) - .5) * .03) - .5; on = sm(.55, .66, fbm(5, 3, 133, 2)); wd = .0045 + .010 * value(X / N, Y / N, 5, 4, 134); ck = np.exp(-(z / wd) ** 2) * on; c = ink(c, ck, rgb(0x46321f), .85); c = c * E(1 + .22 * np.roll(ck, 4, 1) * (1 - ck)); c = dabs(c, a, 16, 40, 2.8, 18, .06, .5, wob=.03); return c, adz * 7 - ln * 1.2 - ck * 7 - kn * 2, .95, .92


def rings():
    """통나무 자른 면: 조금 비뚤어진 나이테, 짙은 속살과 밝은 겉살, 볕에 튼 금 몇 줄, 둘레에 껍질 (그림 한 장 = 동그라미 하나)"""
    x, y = (X / N - .5) * 2, (Y / N - .5) * 2; r0 = np.hypot(x, y); t = np.arctan2(y, x); th = (t / (2 * np.pi)) % 1; lob = (value(th, r0 * 0 + .5, 5, 1, 301) - .5) * .10 + (value(th, r0 * 0 + .5, 13, 1, 302) - .5) * .045
    px, py = x - .10 * (1 - clip(r0)), y + .07 * (1 - clip(r0)); p = np.hypot(px, py) * (1 + lob); q = clip(p); z = (q ** .86) * 13 + (fbm(5, 5, 303, 3) - .5) * .5; f = z % 1; late = sm(.52, .93, f) * sm(1., .955, f); i = np.floor(z).astype(int)
    c = mix(rgb(0xc08a52), rgb(0xe9cf9c), E(sm(.30, .62, q))); c = c * E(1 + (np.asarray(rnd(304).random(40))[np.clip(i, 0, 39)] - .5) * .13) * E(1 + (fbm(6, 6, 305, 3) - .5) * .16); c = mix(c, c * [.66, .55, .43], E(late * .78)); c = ink(c, np.exp(-(q / .035) ** 2), rgb(0x7a5230), .8)
    ck = np.zeros((N, N), np.float32); g = rnd(306)
    for k in range(6):      # 볕에 마르며 튼 금: 겉에서 속으로 쐐기꼴
        a = k * 1.05 + g.random() * .7; L0 = .30 + .55 * g.random(); d = np.abs((t + (fbm(4, 4, 310 + k, 2) - .5) * .16 - a + np.pi) % (2 * np.pi) - np.pi) * q; w = .017 * clip((q - (1 - L0)) / L0) + .0008; ck = np.maximum(ck, sm(w, w * .35, d) * sm(1 - L0, 1 - L0 + .04, q))
    c = dabs(c, t + 1.5708, 16, 26, 3.4, 31, .04, .9, wob=.10, rag=.8); c = ink(c, ck, rgb(0x5a3a22), .85); bk = sm(.895, .925, q); c = mix(c, np.broadcast_to(rgb(0xf3e0b4), c.shape), E(np.exp(-((q - .885) / .018) ** 2) * .55)); b = mix(rgb(0x4d3828), rgb(0x7c5f45), E(fbm(26, 26, 307, 3))); c = mix(c, b, E(bk)); c = ink(c, np.exp(-((q - .905) / .012) ** 2), rgb(0x3a281b), .8)
    return c, -late * 2.2 - ck * 6 - bk * 1.5 + (fbm(7, 40, 308, 2) - .5) * 1.4, .9, .93


def bark_():
    """소나무 껍질: 세로로 긴 비늘 판, 판마다 밝은 모서리, 골은 짙은 갈색"""
    P = relax(rnd(141).random((64, 2)), 2, ax=2.9, ay=1., k=.6); c, h, d, i, inn, t = stones(P, [0x9c7f62, 0x92755a, 0xa4876a, 0x987458, 0x94795f], 143, 4 + 6 * sm(.4, .7, fbm(9, 4, 146, 3)), 17, side=.2, tilt=.18, ax=2.9, wob=22, var=.03, soft=7.); gw = 4 + 6 * sm(.4, .7, fbm(9, 4, 146, 3)); low = mix(rgb(0x5a4030), rgb(0x73543c), E(fbm(9, 5, 145, 3))); c = rim(c, h, 7, .28, 0); c = dabs(mix(low, c, E(inn)), 1.57, 32, 48, 9, 19, .03, .95, wob=.12); c = dabs(rim(c, h, 5, .14, 0), 1.57, 16, 26, 4.2, 20, .035, .6, wob=.15); f = mix(low, c, E(sm(-3, 2, d - gw))); return f, h * 11 * inn, 1.1, .95


def oak():
    """참나무 껍질: 세로로 길게 이어지고 갈라지는 두둑과 골"""
    w = (fbm(3, 2, 151, 4) - .5) * .16; z = np.abs(((fbm(8, 1, 152, 3, x=X / N + w) * 5.6 + (fbm(5, 4, 157, 3) - .5) * .8) % 1) - .5) * 2; h = sm(.02, .80, z) * .8 + (fbm(26, 5, 153, 3) - .5) * .35; base = mix(rgb(0x8f816b), rgb(0xa79a82), E(fbm(8, 3, 155, 3))); lo = rgb(0x65543f); c = mix(np.broadcast_to(lo, base.shape), base, E(sm(.0, .50, h))); c = c * E(1 + .22 * sm(.62, .95, h)); gx = blur(grad(h)[0], 1.); c = c * E(1 + clip(gx * 5, -.13, .13)); c = dabs(c, 1.57 + clip(gx, -.2, .2), 32, 60, 7, 21, .045, .95, wob=.07); c = dabs(c, 1.57, 16, 30, 3.2, 22, .06, .6, wob=.09); mo = sm(.62, .74, fbm(4, 4, 156, 4)) * sm(.4, .8, h); c = ink(c, mo, rgb(0x7f8c4c), .40); return c, h * 12, 1.0, .96


def thatch():
    """이엉: 처마까지 한 결로 곱게 빗어 내린 밀짚 (v 위 = 용마루). 단이 보이지 않게 이어지고, 비와 볕에 바랜 얼룩이 결을 따라 흐른다"""
    w = X / N + (fbm(4, 3, 162, 3) - .5) * .030; straw = fbm(120, 5, 164, 2, x=w) * .55 + fbm(46, 3, 165, 2, x=w) * .45; c = mix(rgb(0x9a7740), rgb(0xdcbd7c), E(sm(.28, .74, straw))); old = sm(.46, .72, fbm(9, 3, 166, 4, x=w)); c = mix(c, c * [.80, .84, .90], E(old * .75)); a = 1.57 + (fbm(6, 4, 167, 3) - .5) * .42
    c = dabs(c, a, 16, 60, 4.2, 23, .07, 1, wob=.05, rag=.9); c = dabs(c, a, 16, 36, 2.3, 24, .11, .8, wob=.08, rag=.9); lay_ = np.zeros((N, N), np.float32)
    for k in range(5):      # 군데군데 끊기는 겹 자국: 다발 끝이 살짝 들린 자리
        z = (Y / N - (k + .5) / 5 + (fbm(5, 1, 170 + k, 3) - .5) * .13 + (fbm(34, 1, 180 + k, 2) - .5) * .035 + .5) % 1 - .5; on = sm(.44, .60, fbm(5, 2, 190 + k, 3)); lay_ = lay_ + np.where(z < 0, np.exp(z / .030), np.exp(-z / .006)) * on * .5
    c = c * E(1 - .34 * np.roll(lay_, 5, 0)) * E(1 + .16 * lay_); st = blur(c, .8).mean(-1); return c, st * 17 + straw * 6 + lay_ * 5, .9, .97


def scale():
    """비늘 기와: 아래 끝이 둥근 장을 반 장씩 어긋나게 덮는다 (8단 × 10장, 한 단 = 지붕 도형의 한 단). 빛깔은 재질이 입히므로 그림은 밝은 잿빛이고 장마다 밝기와 물든 정도만 다르다"""
    M, K = 8, 10; H, B = N / M, N / K; r = rnd(191); n = M * K; row = np.floor(Y / H).astype(int); t = Y / H - row; wob = (value(X / N, Y / N, 30, 24, 192) - .5) * .07; R = .50; cut = r.random(n) * .07
    def at(j, tt):      # j단의 장: 번호, 둥근 끝 안쪽 거리(1 = 가운데 줄), 가로 자리
        q = X / B - .5 * (j % 2) + wob; k = np.floor(q).astype(int); i = (j % M) * K + k % K; a = (q - k - .5) * 2.04; s_ = np.maximum(0, (tt - (.97 - cut[i] - R)) / R); return i, 1 - np.hypot(s_, a), a, s_
    i0, d0, a0, s0 = at(row, t); i1, d1, a1, s1 = at(row + 1, t - 1); _, dp, _, _ = at(row - 1, t + 1); in0 = sm(-.02, .06, d0)
    pal = pick([0xd6d0c6, 0xbfb9b2, 0xe4ddd0, 0xaeabab, 0xcdc4b6], n, 193, .07); f = lambda i, a, tt: pal[i] * E((1.06 - .16 * a * a) * mix(.80, 1.05, sm(-.1, 1., tt)))
    g = np.repeat(E(.62 + (fbm(7, 7, 194, 4) - .5) * .36 + (fbm(30, 14, 196, 2) - .5) * .26), 3, 2); g = dabs(g, 1.57, 32, 36, 10, 27, .05, .95, wob=.12, hue=.010); g = dabs(g, 1.57, 16, 18, 4, 28, .07, .6, wob=.16, hue=.012); g = g / .62      # 붓결은 장의 경계를 넘지 않게 밝기로만 곱한다
    sh = lambda d: 1 - .52 * np.exp(-clip(-d, 0, 9) / .26) * (d < 0); c0, c1 = f(i0, a0, t) * g * E(sh(dp)), f(i1, a1, t - 1) * g * E(sh(d0)); rimk = np.exp(-((d0 - .12) / .060) ** 2) * sm(.02, .4, s0); c0 = c0 * E(1 + .26 * rimk); c = mix(c1, c0, E(in0))
    ln = np.exp(-(d0 / .035) ** 2) * sm(-.1, .2, t); c = c * E(1 - .30 * ln); return c, in0 * (6 + 9 * t + 5 * (1 - a0 * a0) + r.random(n)[i0] * 3), 1.0, .82


def _course(M, K, seed, jit, dx=.5):
    """한 단에 K장씩 M단: (장 번호, 장 안 가로 0~1, 세로 0(위)~1(아래 끝), 장 폭 px)"""
    r = rnd(seed); H = N / M; row = np.minimum(np.floor(Y / H).astype(int), M - 1); id_ = np.zeros((N, N), int); u = np.zeros((N, N), np.float32); wd = np.zeros((N, N), np.float32); wob = (value(X / N, Y / N, 40, M * 3, seed + 1) - .5) * 3
    for j in range(M):
        s = np.cumsum(np.r_[0, 1 + r.uniform(-jit, jit, K)]); s = s / s[-1] * N; off = (dx * (j % 2) + r.uniform(-.1, .1)) * N / K; m = row == j; x = (X[m] + wob[m] - off) % N; k = np.searchsorted(s, x, side='right') - 1; k = np.clip(k, 0, K - 1); id_[m] = j * K + k; u[m] = (x - s[k]) / (s[k + 1] - s[k]); wd[m] = s[k + 1] - s[k]
    return row, id_, u, Y / H - row, wd


def shingle():
    """너와: 8단, 장마다 아래 끝 높이와 빛깔이 다르다. 한 단 = 지붕 도형의 한 단"""
    M, K = 8, 9; row, i, u, t, wd = _course(M, K, 171, .32); r = rnd(172); n = M * K; H = N / M; cut = (r.random(n) * .10)[i] + (value(u, (i % 97) / 97., 5, 97, 173) - .5) * .05; e = np.minimum(u, 1 - u) * wd; bot = (1 - cut - t) * H; corner = 9.; d = np.minimum(e, bot); q = np.hypot(clip(corner - e, 0, 99), clip(corner - bot, 0, 99)); d = np.where((e < corner) & (bot < corner), corner - q, d); in_ = sm(1.2, 3.2, d)
    c = pick([0xa58b72, 0x94806c, 0xb59a7e, 0x8a7b70, 0xa08674], n, 174, .08)[i]; psi = u * wd; ln = sm(.82, 1, np.sin((psi + (fbm(5, 9, 175, 3) - .5) * 30) * .55 + i * 1.7) * .5 + .5) * sm(.35, .6, fbm(20, 9, 176, 2)); c = c * E(mix(.70, 1.08, sm(.0, .55, t))); c = dabs(c, 1.57, 32, 40, 7, 25, .05, .95, wob=.05); c = c * E(1 - .20 * ln); c = c * E(1 + .30 * np.exp(-((bot - 6) / 3.4) ** 2) + .12 * np.exp(-((e - 4) / 2.4) ** 2)); c = dabs(c, 1.57, 16, 22, 3, 26, .06, .45, wob=.06); lo = pick([0x584839, 0x4d4034], n, 177)[(i + K) % n]; c = mix(lo * .85, c, E(in_)); h = in_ * (5 + 11 * t + (r.random(n) * 4)[i]) - ln * .8; return c, h, 1.0, .9


def tile():
    """둥근 기와: 8단 × 11장"""
    M, K = 8, 11; row, i, u, t, wd = _course(M, K, 181, .06, .0); r = rnd(182); n = M * K; H = N / M; a = (u - .5) * 2; end = 1 - .05 - .13 * a * a - (r.random(n) * .04)[i]; bot = (end - t) * H; in_ = sm(-.6, 1.6, np.minimum(bot, (1 - np.abs(a)) * wd * .5 - 2)); dome = np.sqrt(clip(1 - (a * .96) ** 2)); c = pick([0xc67a50, 0xb5683f, 0xd08d62, 0xad6a4a, 0xbd8260], n, 183, .08)[i]; c = c * E(.68 + .42 * dome) * E(mix(.70, 1.06, sm(0, .5, t))); c = dabs(c, 1.57, 32, 32, 8, 27, .05, .95, wob=.08); c = c * E(1 + .30 * np.exp(-((bot - 6) / 3.4) ** 2) * dome + .14 * np.exp(-((a + .25) / .16) ** 2)); c = dabs(c, 1.57, 16, 18, 3.6, 28, .06, .5, wob=.1); mo = sm(.62, .74, fbm(5, 5, 184, 4)); c = ink(c, mo, rgb(0x7f8a50), .45); c = mix(np.broadcast_to(rgb(0x553526), c.shape), c, E(in_)); return c, in_ * (dome * 13 + t * 9), 1.0, .85


# ---- 잎 카드 (알파) ----
class Card:
    """잎을 한 장씩 그려 쌓는 그림: 뒤엣것은 짙고 앞엣것은 밝다. 두 곱절로 그려 줄인다"""
    def __init__(s, w, h): s.w, s.h = w, h; s.im = Image.new('RGBA', (w * 2, h * 2), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)
    def poly(s, P, c): s.d.polygon([(float(x) * 2, float(y) * 2) for x, y in P], fill=tuple(int(max(0, min(1, v)) * 255) for v in c) + (255,))
    def leaf(s, x, y, a, L, W, c, fold=.10, tip=.62):
        """잎 한 장: (x, y) 꼭지에서 a 쪽으로 길이 L. 가운데 줄을 두고 한쪽이 밝다"""
        t = np.linspace(0, 1, 9); w = W * np.sin(np.pi * t ** tip) ** .85; ca, sa = math.cos(a), math.sin(a); p = lambda u, v: (x + ca * u * L - sa * v, y + sa * u * L + ca * v); up = [p(u, -v) for u, v in zip(t, w)]; dn = [p(u, v) for u, v in zip(t, w)]; mid = [p(u, 0) for u in t]; k = 1 if ca > 0 else -1      # 위를 본 반쪽이 밝다
        s.poly(up + mid[::-1], np.array(c) * (1 + fold * k)); s.poly(dn + mid[::-1], np.array(c) * (1 - fold * k)); s.d.line([(q[0] * 2, q[1] * 2) for q in mid[:-1]], fill=tuple(int(max(0, min(1, v * (1.0 + fold * 1.6))) * 255) for v in c) + (255,), width=2)
    def blade(s, x, y, a, L, W, c0, c1, bend=0., n=7):
        """풀잎·솔잎: 밑동 넓고 끝이 뾰족한 휜 띠, 밑에서 끝으로 빛깔이 옮아간다"""
        P = []; px, py, A = x, y, a
        for i in range(n + 1): t = i / n; w = W * (1 - t) ** .75 * .5; P.append((px - math.sin(A) * w, py + math.cos(A) * w, px + math.sin(A) * w, py - math.cos(A) * w)); px += math.cos(A) * L / n; py += math.sin(A) * L / n; A += bend / n
        for i in range(n): a0, b0 = P[i], P[i + 1]; s.poly([a0[:2], b0[:2], b0[2:], a0[2:]], mix(np.array(c0), np.array(c1), (i + .5) / n))
    def out(s, name, q=88):
        a = np.asarray(s.im.resize((s.w, s.h), Image.LANCZOS)).astype(np.float32) / 255; al, c = a[..., 3:], a[..., :3]; acc = c * al; W = al.copy()      # 잎 밖에도 잎 빛깔을 번져 둔다 (가장자리가 검게 물들지 않게)
        for r in (2, 6, 18, 60): g = lambda v: gaussian_filter(v, (r, r, 0)); w = np.maximum(0, 1 - W) * .98; acc = acc + g(c * al) * w; W = W + g(al) * w
        c = np.where(al > .02, c, acc / np.maximum(W, 1e-4)); Image.fromarray((np.concatenate([clip(c), al], -1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, f'p_fol_{name}.webp'), quality=q, method=6, exact=True)


GREEN = [rgb(c) for c in (0x3f6a30, 0x557f35, 0x6f983d, 0x8db04a, 0xabc65e)]
def green(t): t = max(0., min(3.999, t * 4)); i = int(t); return mix(GREEN[i], GREEN[i + 1], t - i)


def fol_oak():
    """잎가지 네 가지 (2×2): 둥근 잎 뭉치. 뒤는 짙고 앞·위는 밝다"""
    C = Card(1024, 1024); r = rnd(201)
    for q in range(4):
        ox, oy = (q % 2) * 512, (q // 2) * 512; cx, cy = ox + 256 + r.uniform(-6, 6), oy + 232; ph = r.random(3) * 6.283; edge = lambda a: 178 + 16 * math.sin(a * 3 + ph[0]) + 13 * math.sin(a * 5 + ph[1]) + 9 * math.sin(a * 8 + ph[2])
        for k in range(3): C.blade(ox + 256, oy + 510, -1.57 + (k - 1) * .34, 250, 13, rgb(0x5c4a34), rgb(0x55702f), (1 - k) * .10)
        for k in range(250):
            z = k / 250; a = r.random() * 6.283; u = (r.random() ** .5) if z > .30 else r.uniform(.55, 1.); R = edge(a) * u; x, y = cx + math.cos(a) * R, cy + math.sin(a) * R * .98; b = math.atan2(y - cy - 60, x - cx) + r.normal(0, .55); l = r.uniform(40, 58) * (1.06 - .20 * z); t = .02 + .66 * z ** 1.25 + .20 * (cy - y) / 190 + r.normal(0, .07) - .10 * u * (z < .3); C.leaf(x - math.cos(b) * l * .5, y - math.sin(b) * l * .5, b, l, l * .28, green(t), .085)
    C.out('oak')


def fol_fir():
    """전나무 가지 한 장: 밑동(아래 가운데)에서 끝까지 곁가지, 아래로 처진 솔잎"""
    C = Card(1024, 512); r = rnd(211); dk, lt = rgb(0x2c5140), rgb(0x7fa458)
    s_ = np.array(mix(dk, lt, .10)); C.poly([(520, 0), (1024, 0), (1024, 512), (520, 512)], s_)
    for i in range(1500): z = i / 1500; x, y = r.uniform(520, 1024), r.uniform(-10, 512); C.blade(x, y, 1.57 + r.normal(0, .5), r.uniform(26, 48), 9, mix(dk, lt, clip(z * .30 + r.normal(0, .05))), mix(dk, lt, clip(z * .46 + .06)), r.uniform(-.4, .4), 4)      # 오른쪽 칸: 비치지 않는 속(짙은 솔잎)
    C.poly([(494, 0), (519, 0), (519, 512), (494, 512)], (0, 0, 0)); C.d.rectangle([988, 0, 1038, 1024], fill=(0, 0, 0, 0)); C.blade(256, 511, -1.57, 470, 15, rgb(0x59432f), rgb(0x4a5a30)); T = []
    for k in range(15): t = .05 + .90 * k / 14; L = 236 * (1 - t) ** .72 * (.75 + .25 * min(1, t * 6)) + 26; [T.append((256, 508 - 468 * t, -1.57 + s * (1.16 - .38 * t), L * r.uniform(.88, 1.08), t)) for s in (-1, 1)]
    T.append((256, 200, -1.57, 180, .8))
    for ps in range(3):
        for x, y, a, L, t in T:
            n = int(L / 6.5) + 3
            for i in range(n): u = (i + r.random()) / n; px, py = x + math.cos(a) * L * u, y + math.sin(a) * L * u + 16 * u * u; sd = 1 if (i + ps) % 2 else -1; b = a + sd * r.uniform(.45, .95); l = r.uniform(26, 40) * (1 - .35 * u); z = ps / 2 * .55 + u * .38 + r.normal(0, .06); C.blade(px, py, b, l, 9.5 - 1.6 * ps, mix(dk, lt, clip(z * .7)), mix(dk, lt, clip(z * 1.05 + .06)), sd * -.3, 4)
    C.out('fir')


def fol_pine():
    """소나무 잎다발: 가운데에서 바깥으로 부챗살처럼 퍼진 솔잎 뭉치"""
    C = Card(512, 512); r = rnd(221); dk, lt = rgb(0x35583a), rgb(0x92b05a)
    for k in range(17): a = k / 17 * 6.283 + r.normal(0, .1); C.blade(256 + math.cos(a) * 40, 256 + math.sin(a) * 40, a, 150, 9, rgb(0x6a5038), rgb(0x55652f))
    for ps in range(4):
        for k in range(17):
            a0 = k / 17 * 6.283 + ps * .19 + r.normal(0, .06); R0 = r.uniform(112, 168); cx, cy = 256 + math.cos(a0) * R0, 256 + math.sin(a0) * R0
            for i in range(26): b = a0 + (i / 25 - .5) * 2.9 + r.normal(0, .1); l = r.uniform(44, 74) * (1 - .30 * abs(i / 25 - .5) * 2); z = ps / 3 * .62 + r.normal(0, .07) - math.sin(a0) * .16; C.blade(cx - math.cos(a0) * 14, cy - math.sin(a0) * 14, b, l, 7.2, mix(dk, lt, clip(z * .75)), mix(dk, lt, clip(z + .22)), 0, 3)
    C.out('pine')


def fol_leaf():
    """배춧잎 뭉치"""
    C = Card(512, 512); r = rnd(231); dk, lt = rgb(0x5d8a3c), rgb(0xcbd98a)
    for ps in range(4):
        for k in range(9 - ps): a = k / (9 - ps) * 6.283 + ps * .5 + r.normal(0, .1); l = 215 - ps * 38; C.leaf(256 + math.cos(a) * 8, 256 + math.sin(a) * 8, a, l, l * .34, mix(dk, lt, clip(.12 + ps * .24 + r.normal(0, .05))), .07, .85)
    C.out('leaf')


def fol_fern():
    """고사리 잎줄기 하나: 마주난 작은 잎이 끝으로 갈수록 짧아진다 (home-scene.js가 부챗살로 휘어 심는다)"""
    C = Card(256, 512); r = rnd(241); dk, lt = rgb(0x4b7430), rgb(0xa6c35a); n = 25; C.blade(128, 511, -1.57, 480, 9, rgb(0x6b7a3a), lt)
    for ps in (0, 1):
        for i in range(n):
            t = i / n; y = 474 - 446 * t ** .94; l = (116 * math.sin(math.pi * min(1, .20 + t * .84)) ** .75 * (1.06 - .52 * t) + 7) * r.uniform(.95, 1.05)
            for q in (-1, 1): C.leaf(128, y, -1.57 + q * (1.24 - .42 * t), l * (1 - .10 * ps), l * .115 + 3.4, mix(dk, lt, clip(.18 + t * .62 + ps * .16 + r.normal(0, .03))), .09, .45)
    C.leaf(128, 40, -1.57, 30, 6, lt); C.out('fern')


def fol_grass():
    """풀포기(왼쪽)와 꽃이 핀 풀포기(오른쪽)"""
    C = Card(1024, 512); r = rnd(251); dk, lt = rgb(0x5a8330), rgb(0xc3d66c)
    for h in (0, 1):
        for k in range(58): z = k / 58; x = h * 512 + 256 + r.normal(0, 74); x = min(max(x, h * 512 + 60), h * 512 + 452); a = -1.57 + (x - h * 512 - 256) / 300 + r.normal(0, .16); C.blade(x, 512, a, r.uniform(150, 300) * (1.1 - .35 * z), r.uniform(15, 23), mix(dk, lt, .02 + .18 * z), mix(dk, lt, clip(.30 + .60 * z + r.normal(0, .08))), r.normal(0, .5), 6)
        if h:
            for k in range(9):
                x, y, R = h * 512 + 256 + (k - 4) * 42 + r.uniform(-12, 12), r.uniform(70, 250), r.uniform(21, 29); C.blade(x + r.uniform(-12, 12), 420, math.atan2(y - 420, 0.001), 420 - y, 7, dk, mix(dk, lt, .5), 0, 4)
                for p in range(6): a = p / 6 * 6.283 + k; C.leaf(x, y, a, R * 1.25, R * .46, mix(rgb(0xf6cf4e), rgb(0xffe88c), r.random()), .05, .8)
                C.d.ellipse([(x - 6) * 2, (y - 6) * 2, (x + 6) * 2, (y + 6) * 2], fill=(214, 128, 38, 255))
    C.out('grass')


def fol_ivy():
    """벽을 타는 덩굴 네 가지 (2×2, 위가 벽 위쪽): 담쟁이 · 늘어진 담쟁이 / 덩굴장미 · 등나무꽃"""
    C = Card(1024, 1024); r = rnd(261); dk, lt = rgb(0x35622f), rgb(0xa9c858)
    def ivyleaf(x, y, a, L, c, fold=.10):      # 다섯 갈래 담쟁이 잎: 꼭지 (x, y), a 쪽으로 L
        ca, sa = math.cos(a), math.sin(a); p = lambda u, v: (x + ca * u * L - sa * v * L, y + sa * u * L + ca * v * L); half = [(0, 0), (-.06, .16), (.10, .46), (.28, .30), (.48, .44), (.60, .20), (1, 0)]; k = 1 if ca > 0 else -1
        C.poly([p(u, -v) for u, v in half], np.array(c) * (1 + fold * k)); C.poly([p(u, v) for u, v in half], np.array(c) * (1 - fold * k)); C.d.line([(q[0] * 2, q[1] * 2) for q in (p(0, 0), p(.9, 0))], fill=tuple(int(max(0, min(1, v * 1.16)) * 255) for v in c) + (255,), width=2)
    def rose(x, y, R, c0, c1):
        for ring, (n, q, l) in enumerate(((7, 1., .0), (6, .74, .35), (5, .48, .7), (3, .26, 1.))):
            for k in range(n): a = k / n * 6.283 + ring * .6; C.leaf(x, y, a, R * q, R * q * .46, mix(c0, c1, l + r.normal(0, .05)), .05, .8)
    for q in range(4):
        ox, oy = (q % 2) * 512, (q // 2) * 512; ph = r.random(4) * 6.283; tail = [60, 210, 90, 60][q]; n = [200, 210, 170, 130][q]
        wid = lambda y: (208 - (y - 40) / 440 * (130 if q == 1 else 60)) * (.86 + .14 * math.sin(y / 38 + ph[0]))
        for k in range(4): x = ox + 256 + (k - 1.5) * 70; C.blade(x, oy + 8, 1.57 + r.normal(0, .06), 400, 9, rgb(0x6b5238), rgb(0x5c7238), r.uniform(-.2, .2), 9)
        for k in range(n):
            z = k / n; y = 26 + (400 if q != 1 else 430) * r.random() ** (.9 if q != 1 else 1.1); w = wid(y); x = r.uniform(-1, 1) * w; b = 1.57 + r.normal(0, .55) + x / 420; l = r.uniform(44, 70) * (1.05 - .22 * z) * (1 - .25 * (y > 380)); t = clip(.02 + .62 * z ** 1.2 + .16 * (1 - y / 460) + r.normal(0, .07)); ivyleaf(ox + 256 + x, oy + y, b, l, mix(dk, lt, t))
        if q == 1:
            for k in range(9): x0 = 60 + k * 49 + r.uniform(-14, 14); y0 = r.uniform(300, 400); [ivyleaf(ox + x0 + r.normal(0, 7), oy + y0 + j * 17, 1.57 + (j % 2 - .5) * 1.3, 36 - j * 2.2, mix(dk, lt, .35 + .08 * j)) for j in range(int(r.uniform(3, 6)))]
        if q == 2:
            for k in range(17): a = r.random() * 6.283; u = r.random() ** .6; x, y = 256 + math.cos(a) * 178 * u, 236 + math.sin(a) * 190 * u; R = r.uniform(26, 40); [ivyleaf(ox + x, oy + y, j * 2.1 + k, R * 1.5, mix(dk, lt, .5)) for j in range(3)]; pk = r.random(); rose(ox + x, oy + y, R, mix(rgb(0xd8506c), rgb(0xf0a8b4), pk), mix(rgb(0xf6b0b8), rgb(0xfff0e0), pk))
        if q == 3:
            for k in range(13):
                x0 = 62 + k * 32 + r.uniform(-10, 10); y0 = r.uniform(110, 240); L = r.uniform(150, 230); sw = r.normal(0, .12)
                for j in range(58): u = j / 58; w = 27 * (1 - u) ** .6 + 4; x = x0 + sw * u * L + r.uniform(-1, 1) * w; c = mix(mix(rgb(0x7a68c8), rgb(0xc8b4f0), clip(.2 + .6 * r.random() + .2 * (1 - u))), rgb(0xf6ecff), .35 * (r.random() > .8)); C.leaf(ox + x, oy + y0 + u * L, 1.57 + r.normal(0, .8), r.uniform(15, 21), 7.5, c, .09, .8)
    C.out('ivy', 84)


def clouds():
    """뭉게구름 여덟 덩이 (4×2칸): 큰 공 위에 작은 공이 거듭 돋은 덩어리. 빨강 = 위에서 받는 빛, 초록 = 옆(오른쪽)에서 받는 빛, 파랑 = 속 깊이, 알파 = 모양 (빛깔은 sky.js가 시각마다 입힌다)"""
    S = 512; out = np.zeros((S * 2, S * 4, 4), np.float32); gy, gx = np.mgrid[0:S, 0:S].astype(np.float32) + .5
    for q in range(8):
        r = rnd(300 + q * 7); wide = [1., .82, 1., .62, .92, 1., .7, .85][q]; tall = [.62, .80, .46, .95, .70, .36, .86, .55][q]; pk = r.uniform(-.35, .35); B = []
        for k in range(9): x = (k / 8 * 2 - 1) * wide * .74 + r.uniform(-.05, .05); e = max(.10, 1 - ((x - pk * wide) / (wide * .98)) ** 2); R = (.15 + .23 * e * tall) * r.uniform(.85, 1.15); B.append((x, R * .30 + e * tall * .42 * r.uniform(.4, 1.), r.uniform(-.1, .1), R))
        lv = B
        for g, (n, k0, k1) in enumerate(((12, .40, .62), (8, .36, .56), (3, .38, .52))):      # 덩어리마다 위·옆으로 작은 덩어리가 돋는다
            nx = []
            for x, y, z, R in lv:
                for _ in range(n): u = r.uniform(-.12, 1); a = r.uniform(0, 6.283); c = math.sqrt(max(0, 1 - u * u)); k = r.uniform(k0, k1); d = np.array([c * math.cos(a), u, c * math.sin(a)]) * R * (1.02 - k * .32); nx.append((x + d[0], y + d[1], z + d[2], R * k))
            nx = [b for b in nx if b[1] > .0 and b[2] > -.25]; B = B + nx; lv = [nx[i] for i in r.permutation(len(nx))[:170]]
        px = lambda x, y: (S * (.5 + x * .47), S * (.86 - y * .80)); Z = np.full((S, S), -9., np.float32)
        for x, y, z, R in B:
            cx, cy = px(x, y); Rx = R * S * .47; i0, i1, j0, j1 = [int(np.clip(v, 0, S)) for v in (cx - Rx, cx + Rx + 1, cy - Rx, cy + Rx + 1)]
            if i1 <= i0 or j1 <= j0: continue
            d = Rx * Rx - (gx[j0:j1, i0:i1] - cx) ** 2 - (gy[j0:j1, i0:i1] - cy) ** 2; h = np.where(d > 0, z * S * .47 + np.sqrt(np.maximum(d, 0)), -9e3); Z[j0:j1, i0:i1] = np.maximum(Z[j0:j1, i0:i1], h)
        G = lambda v, s: gaussian_filter(v, s, mode='nearest'); on = (Z > -9).astype(np.float32); lo = Z[Z > -9].min(); H = np.where(Z > -9, Z, lo); H = G(H, 3.4) * .45 + G(H, 9) * .55; ny, nx_ = np.gradient(H); L = np.sqrt(nx_ ** 2 + ny ** 2 + 1); top = .5 + .5 * (ny / L * .86 + .42 / L); side = .5 + .5 * (-nx_ / L); deep = clip((G(H, 26) - H) / 46 + .25)
        w = fbm(6, 6, 330 + q, 5, x=gx / S, y=gy / S); base = (S * .86 - gy) / S; al = sm(.38, .62, G(on, 2.0)); al = al * sm(.0, .075, base + (w - .5) * .10); wisp = sm(.30, .55, G(on, 15)) * .32 * sm(.42, .72, w) * sm(-.06, .08, base); al = np.maximum(al, wisp); pt = lambda v: G(v, 1.) ; top = pt(top); edge = np.minimum(np.minimum(gx, S - gx), np.minimum(gy, S - gy)); al = al * sm(2, 16, edge)
        j, i = (q // 4) * S, (q % 4) * S; out[j:j + S, i:i + S] = np.stack([top, side, deep, al], -1)
    Image.fromarray((clip(out) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'p_clouds.webp'), quality=90, method=6, exact=True)


FOL = {'fol_oak': fol_oak, 'fol_fir': fol_fir, 'fol_pine': fol_pine, 'fol_leaf': fol_leaf, 'fol_fern': fol_fern, 'fol_grass': fol_grass, 'fol_ivy': fol_ivy, 'clouds': clouds}
SET = {'cobble': cobble, 'stonewall': stonewall, 'rock': rock, 'cave': cave, 'plaster': plaster, 'dirt': dirt, 'grass': grass, 'planks': planks, 'beam': beam, 'rings': rings, 'bark': bark_, 'oak': oak, 'thatch': thatch, 'shingle': shingle, 'tile': tile, 'scale': scale}


def save(name, c, h, nk, rough, small=512):
    """diff(sRGB) · nor(위가 +) · arm(빨강 그늘, 초록 거칠기, 파랑 높이: 땅 그림을 섞을 때 쓴다). 평균 빛(선형)을 돌려준다"""
    c = clip(blur(c.astype(np.float32), .55)); lin = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); hb = blur(h.astype(np.float32), .9); gx, gy = grad(hb); n = np.stack([-gx * nk, gy * nk, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    ao = 1 - .55 * clip((blur(h, 9) - h) / 14.); lo, hi = np.percentile(hb, [2, 98]); arm = np.stack([ao, np.broadcast_to(rough, ao.shape), clip((hb - lo) / max(hi - lo, 1e-6))], -1)
    W = lambda a, k, sz=N, q=86: Image.fromarray((clip(a) * 255 + .5).astype(np.uint8)).resize((sz, sz), Image.LANCZOS).save(os.path.join(OUT, f'p_{name}_{k}.webp'), quality=q, method=6)
    W(c, 'diff'); W(n * .5 + .5, 'nor', small, 88); W(arm, 'arm', small, 82); m = (lin * E(mix(1, ao, .8))).reshape(-1, 3).mean(0); return [round(float(v), 4) for v in m]


def main(names):
    f = os.path.join(OUT, 'paint.json')
    for k in names or [*SET, *FOL]:
        if k in FOL: FOL[k](); continue
        m = save(k, *SET[k]())
        with open(f, 'a+') as F: fcntl.flock(F, fcntl.LOCK_EX); F.seek(0); T = json.loads(F.read() or '{}'); T[k] = m; F.seek(0); F.truncate(); json.dump(T, F, sort_keys=True)      # 여러 개를 나란히 돌려도 된다


if __name__ == '__main__': main(sys.argv[1:])
