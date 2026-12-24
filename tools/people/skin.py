"""피부·눈 그림을 직접 칠한다 (numpy + PIL). MakeHuman UV 위에 자리 그림(pos)을 만들고, 자리마다 홍조·입술·수염자국·눈썹·모공·주름을 얹는다."""
import numpy as np, math
from PIL import Image, ImageDraw, ImageFilter
import mh

def lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t[..., None] if np.ndim(t) == np.ndim(a) - 1 else a + (b - a) * t

def noise3(p, seed=0):
    """값 잡음 [-1, 1]"""
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f)
    def h(x, y, z):
        n = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 974634777) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; n = (n ^ (n >> 16)); return (n & 0xffff) / 32767.5 - 1
    x, y, z = i[..., 0], i[..., 1], i[..., 2]; r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): r = r + h(x + dx, y + dy, z + dz) * (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
    return r
def fbm(p, o=4, seed=0): return sum(noise3(p * 2 ** k, seed + k * 7) * .5 ** k for k in range(o)) / 1.9

def cells(p, seed=0):
    """워리 잡음: 가장 가까운 점까지 거리"""
    i = np.floor(p).astype(np.int64); f = p - i; best = np.full(p.shape[:-1], 9.)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + np.array([dx, dy, dz]); n = (c[..., 0] * 374761393 + c[..., 1] * 668265263 + c[..., 2] * 1440662683 + seed * 97) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; n ^= n >> 16
                o = np.stack([(n & 1023) / 1023, ((n >> 10) & 1023) / 1023, ((n >> 20) & 1023) / 1023], -1); best = np.minimum(best, ((np.array([dx, dy, dz]) + o - f) ** 2).sum(-1))
    return np.sqrt(best)

def raster(v, S, box=(0, 0, 1, 1), groups=('body',), tex=None):
    """UV 네모 box를 S×S로: 자리마다 3D 자리와 덮였는지. (삼각형마다 무게중심 좌표)"""
    uv, F = mh.base()[1], mh.base()[2]; x0, y0, x1, y1 = box; W = S; H = round(S * (y1 - y0) / (x1 - x0)); P = np.zeros((H, W, 3), np.float32); M = np.zeros((H, W), bool)
    for g, f, t in F:
        if g not in groups: continue
        q = uv[t]
        if q[:, 0].max() < x0 or q[:, 0].min() > x1 or q[:, 1].max() < y0 or q[:, 1].min() > y1: continue
        px = (q[:, 0] - x0) / (x1 - x0) * W - .5; py = (1 - (q[:, 1] - y0) / (y1 - y0)) * H - .5
        for a, b, c in ((0, 1, 2), (0, 2, 3)):
            if c >= len(f): continue
            X, Y = px[[a, b, c]], py[[a, b, c]]; ax, bx, ay, by = max(0, math.floor(X.min() - .5)), min(W - 1, math.ceil(X.max() + .5)), max(0, math.floor(Y.min() - .5)), min(H - 1, math.ceil(Y.max() + .5))
            if ax > bx or ay > by: continue
            d = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2])
            if abs(d) < 1e-9: continue
            gx, gy = np.meshgrid(np.arange(ax, bx + 1), np.arange(ay, by + 1)); l0 = ((Y[1] - Y[2]) * (gx - X[2]) + (X[2] - X[1]) * (gy - Y[2])) / d; l1 = ((Y[2] - Y[0]) * (gx - X[2]) + (X[0] - X[2]) * (gy - Y[2])) / d; l2 = 1 - l0 - l1; e = -.04
            k = (l0 >= e) & (l1 >= e) & (l2 >= e); p = l0[..., None] * v[f[a]] + l1[..., None] * v[f[b]] + l2[..., None] * v[f[c]]
            P[gy[k], gx[k]] = p[k]; M[gy[k], gx[k]] = True
    return P, M

HEAD = (0.64, 0.145, 1.0, 0.825)     # 머리 조각이 든 UV 네모
EARS = (0.005, 0.54, 0.155, 0.64); HANDS = (0.355, 0.005, 0.77, 0.2); ARMS = (0.0, 0.715, 0.76, 0.975)

class UVMap:
    """3D 점 → MakeHuman UV (가장 가까운 면의 무게중심 좌표)"""
    def __init__(s, v, keep):
        from mathutils.bvhtree import BVHTree
        s.uv = mh.base()[1]; s.v = v; s.tri = []; s.tt = []
        for g, f, t in mh.base()[2]:
            if g == 'body' and all(keep(i) for i in f):
                for a, b, c in ((0, 1, 2), (0, 2, 3)):
                    if c < len(f): s.tri.append((f[a], f[b], f[c])); s.tt.append((t[a], t[b], t[c]))
        s.t = BVHTree.FromPolygons([tuple(x) for x in v], s.tri)
    def bary(s, i, p):
        a, b, c = (s.v[k] for k in s.tri[i]); e0, e1, e2 = b - a, c - a, p - a; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; D = d00 * d11 - d01 * d01 or 1e-12; y, z = (d11 * d20 - d01 * d21) / D, (d00 * d21 - d01 * d20) / D; return 1 - y - z, y, z
    def __call__(s, p):
        q, n, i, d = s.t.find_nearest(tuple(p)); w = s.bary(i, np.array(q)); return sum(s.uv[k] * x for k, x in zip(s.tt[i], w))
    def front(s, x, y):
        """정면에서 본 (x, y)의 얼굴 겉 3D 점"""
        h = s.t.ray_cast((x, y, 1.0), (0, 0, -1)); return np.array(h[0]) if h[0] else None

def mask(name, box, size):
    im = Image.open(f'{mh.MPFB}/textures/mpfb_{name}.jpg').convert('L'); W, H = im.size; x0, y0, x1, y1 = box
    return np.asarray(im.crop((x0 * W, (1 - y1) * H, x1 * W, (1 - y0) * H)).resize(size, Image.BICUBIC), float) / 255

def comb(P, M, F, n=26, seed=1):
    """겉을 따라 F(3D 방향) 쪽으로 번진 잡음 0~1: 살갗에 그리는 머리결 (올이 이마로 풀려 머리선이 오린 듯하지 않게)"""
    H, W = M.shape; dv, du = np.gradient(P.astype(np.float64), axis=(0, 1)); a, b, c = (du * du).sum(-1), (du * dv).sum(-1), (dv * dv).sum(-1); e, f = (du * F).sum(-1), (dv * F).sum(-1); D = a * c - b * b + 1e-18; x, y = (c * e - b * f) / D, (a * f - b * e) / D; l = np.hypot(x, y) + 1e-12; x, y = x / l, y / l
    ns = np.random.default_rng(seed).random((H, W)); gy, gx = np.mgrid[0:H, 0:W].astype(np.float64); acc = ns.copy()
    for sg in (1, -1):
        px, py = gx.copy(), gy.copy()
        for i in range(n): ix, iy = np.clip(np.rint(px), 0, W - 1).astype(int), np.clip(np.rint(py), 0, H - 1).astype(int); px += sg * x[iy, ix]; py += sg * y[iy, ix]; ix, iy = np.clip(np.rint(px), 0, W - 1).astype(int), np.clip(np.rint(py), 0, H - 1).astype(int); acc += ns[iy, ix]
    acc /= 2 * n + 1; return np.clip((acc - .5) * math.sqrt(2 * n + 1) * .95 + .5, 0, 1)

LIPS = None
def face_marks(v):
    """얼굴 자리표: 눈·코끝·입술·턱 높이를 재어 '어른 남자 얼굴' 자(canonical)로 옮기는 데 쓴다"""
    global LIPS
    if LIPS is None:
        import os; LIPS = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lips.npy'))      # 입술 정점 번호 (mpfb_lips 그림에서 고름)
    j = mh.joints(v); e = j['l-eye']; b = v[:13380]; hd = b[(b[:, 1] > j['neck'][1]) & (np.abs(b[:, 0]) < .004) & (b[:, 2] > e[2] - .02)]; nose = hd[hd[:, 2].argmax()]; L = v[LIPS]; c = hd[hd[:, 1] < L[:, 1].min() - .010]; chin = c[c[:, 2].argmax()]
    q = v[mh.groups()['helper-l-eye']]; return dict(eyer=float(np.linalg.norm(q - e, axis=1).mean()), eye=e, nose=nose[1], lips=L[:, 1].mean(), chin=chin[1], lipx=L[:, 0].max(), top=b[:, 1].max(), neck=j['neck'], head=j['head'], kx=e[0] / .0311, k=(e[1] - L[:, 1].mean()) / .0759,
                ys=[chin[1] - 1, chin[1], L[:, 1].mean(), nose[1], e[1], e[1] + 1], yc=[-1 - .0997, -.0997, -.0759, -.0399, 0, 1 / ((e[1] - L[:, 1].mean()) / .0759)])

def beard_edge(x, y, z, cheek=-.052, low=-.128, wide=.066):
    """기른 수염 자리까지 부호 있는 거리(안이 +). 얼굴자 좌표. 살갗 그림과 수염 덩어리(folk.beardcap)가 같이 쓴다"""
    a = np.abs(x); top = np.where(a > .012, cheek - np.maximum(0, .034 - a) * .75, -.0925); top = np.where(a < .027, np.minimum(top, -.0885), top)
    return np.minimum(np.minimum(top - y, y - low), np.minimum(wide - a, z + .080))

def paint_head(v, S=1536, tone=(.78, .585, .475), blush=.5, lips=(.66, .37, .34), brow=(.10, .07, .05), browt=1.0, browy=0.0, stubble=0.0, beard=(.12, .10, .09), age=.4, freckle=0.0, dirt=0.0, scalp=None, scalp_line=0.0, scalp_k=.72, scalp_part=False, beard_line=None, seed=1, eyeshade=.35, male=True):
    """머리 조각: 색(sRGB 0~1), 울퉁불퉁(높이 mm쯤), 거칠기"""
    P, M = raster(v, S, HEAD); H, W = M.shape; f = face_marks(v); k, kx, e = f['k'], f['kx'], f['eye']; X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; c = np.ones((H, W, 3)) * lin(tone); R = np.full((H, W), .52); B = np.zeros((H, W))
    um = UVMap(v, lambda i: v[i][1] > f['neck'][1] - .06 and abs(v[i][0]) < .12); yk = np.interp(Y, f['ys'], f['yc']); xk = X / kx; ax = np.abs(xk); zk = (Z - e[2]) / k      # 얼굴 자(canonical) 좌표
    def pt(x, y, r, ry=None): return np.exp(-(((ax - x) / r) ** 2 + ((yk - y) / (ry or r)) ** 2)) * (zk > -.055)
    front = sm(-.07, -.01, zk)
    # 바탕: 이마는 누렇고 볼·코는 붉다
    n1 = fbm(P * 60, 4, seed); n2 = fbm(P * 220, 3, seed + 3); n3 = fbm(P * 24, 3, seed + 5)
    red = lin((.72, .36, .30)); yel = lin((.82, .64, .46)); c = mix(c, yel, .30 * pt(0, .05, .05, .03) * front)
    ck = pt(.043, -.034, .021, .018); ns = pt(0, -.038, .014, .013); r = np.clip(ck * .8 + ns * .75 + pt(0, -.100, .016, .012) * .3 + mask('ears', HEAD, (W, H)) * .5, 0, 1) * blush
    c = mix(c, red, np.clip(r * (.42 + .22 * n1), 0, .6)); c *= (1 + .07 * n1 + .05 * n2 + .05 * n3)[..., None]
    if freckle: q = cells(P * 330, seed); s = sm(.34, .12, q) * sm(-.1, .5, fbm(P * 90, 2, seed + 9)) * np.clip(pt(.032, -.026, .036, .022) + pt(0, -.018, .016, .02), 0, 1); c = mix(c, lin((.45, .26, .16)), np.clip(s * freckle, 0, .8))
    q = cells(P * 45, seed + 2); c = mix(c, lin((.40, .22, .15)), sm(.07, .02, q) * .4 * (fbm(P * 30, 2, seed) > .3))
    # 눈두덩·눈밑 그늘
    ey = pt(.0311, -.0125, .017, .006) * eyeshade * .8 + pt(.0311, .0095, .019, .007) * eyeshade * .55 + pt(.017, .001, .007, .010) * eyeshade * .5
    c = mix(c, lin((.50, .29, .27)), np.clip(ey * (.55 + .3 * age), 0, .7)); el = mask('eyelids', HEAD, (W, H)); c = mix(c, c * lin((.88, .76, .74)), el * .5)
    rb = f['eyer']; dl = np.minimum(*[np.abs(np.linalg.norm(P - np.array([sx * e[0], e[1], e[2]]), axis=-1) - rb) for sx in (1, -1)]); up = sm(-.004, .003, yk); rim = sm(.0024 * k, .0008 * k, dl) * (zk > -.004) * (.35 + .65 * up); c = mix(c, lin((.10, .06, .05)), rim * .8)
    # 입술
    L = mask('lips', HEAD, (W, H)); L = np.asarray(Image.fromarray((L * 255).astype('u1')).filter(ImageFilter.GaussianBlur(S / 420)), float) / 255
    lc = lin(lips) * (1 + .12 * n2[..., None]); c = mix(c, lc, np.clip(L * (.85 if not male else .62), 0, 1)); R -= .14 * L; B += L * .10 * np.sin(xk * 2600 + 1.5 * n2) * sm(.0, .4, L)
    c = mix(c, c * .42, np.clip(pt(.0078, -.0475, .0040, .0026), 0, 1) * .8); c = mix(c, red * .8, pt(.0170, -.0425, .004, .007) * .35 * blush)
    # 수염자국: 턱·콧수염·구레나룻
    low = sm(-.040, -.062, yk + (ax - .03) * .55); bz = np.clip(low * sm(.020, .034, ax + np.maximum(0, -yk - .080) * 1.6) + sm(-.088, -.098, yk) + pt(0, -.0575, .026, .0065) * 1.25 + sm(.056, .062, ax) * sm(.008, -.012, yk) * .8 * sm(-.085, -.07, zk), 0, 1) * sm(-.150, -.118, yk) * sm(-.100, -.075, zk) * (1 - np.clip(L * 1.6, 0, 1)) * sm(-.036, -.046, yk + (ax > .05) * -.05)
    if stubble: d = sm(.40, .18, cells(P * np.array([1100, 800, 1100]), seed + 4)); a = np.clip(bz * (.30 + .75 * d) * stubble * (1 + .4 * n1), 0, .92); c = mix(c, lin(beard), a); B += d * bz * .05 * stubble
    # 모공·잔주름
    po = cells(P * 620, seed + 1); pores = sm(.0, .5, po); B += (pores - .5) * .055 * (.6 + .9 * np.clip(ns + ck, 0, 1)) * (1 - L) + n2 * .03; c *= (1 - .10 * (1 - pores) * np.clip(ns + ck + .3, 0, 1))[..., None]
    w = 0
    for i, y0 in enumerate((.040, .051, .062)): w = w + np.exp(-((yk - y0 - .004 * np.cos(xk * 45) - .002 * n1) / .0011) ** 2) * sm(.045, .02, ax) * (.9 - .15 * i)
    for i in range(3): w = w + np.exp(-((yk + .001 - (i - 1) * .30 * (ax - .046) - (i - 1) * .0022) / .0009) ** 2) * sm(.047, .051, ax) * sm(.066, .055, ax) * .8
    nl = ax - (.0185 + .0165 * np.clip((-yk - .040) / .036, 0, 1.25) ** .8); w = w + np.exp(-(nl / .0016) ** 2) * sm(-.037, -.045, yk) * sm(-.090, -.074, yk) * .9 + np.exp(-((ax - .0065 - .0015 * n1) / .001) ** 2) * sm(.012, .017, yk) * sm(.034, .026, yk) * .6 + np.exp(-((yk + .0185 - 14 * (ax - .031) ** 2) / .0012) ** 2) * sm(.015, .021, ax) * sm(.048, .040, ax) * .7
    ag = np.clip((age - .3) * 1.5, .12, 1.25) * front; B -= w * .55 * ag; c = mix(c, c * lin((.80, .66, .62)), np.clip(w * .55 * ag, 0, .8))
    if age > .6: q = sm(.13, .05, cells(P * 70, seed + 8)) * (fbm(P * 40, 2, seed + 12) > .0); c = mix(c, lin((.42, .27, .18)), q * .4 * (age - .5) * 2)
    R -= .10 * np.clip(pt(0, .045, .035, .02) + ns + ck * .5, 0, 1) * front; R += .05 * n2
    if scalp is not None:        # 머리털 자리: 정수리~뒤통수~관자놀이 (모자 밑으로 비치는 짧은 머리)
        hl = yk - (.066 + scalp_line) + .055 * sm(.046, .070, ax) - .010 * sm(.02, .05, ax); back = sm(-.070, -.095, zk) * sm(-.075, -.050, yk); G = np.array([0, f['top'], e[2] - .090 * k]) - P; G /= np.linalg.norm(G, axis=-1, keepdims=True) + 1e-9
        if scalp_part: sd = np.where(X >= 0, 1., -1.); G = G * .55 + np.stack([sd, 0 * sd, -.35 + 0 * sd], -1) * .75
        s_ = comb(P, M, G, max(8, round(26 * S / 1536)), seed + 6); a = np.clip(sm(-.0060, .0080, hl + .0075 * (s_ - .5) * 2 + .0025 * n1) + back, 0, 1); a = a * (1 - .36 * np.exp(-((X + .0006 * n1) / .0011) ** 2) * front) if scalp_part else a; c = mix(c, lin(scalp) * (.55 + .85 * s_[..., None]) * (1 + .2 * n2[..., None]), np.clip(a * (scalp_k + (1 - scalp_k) * s_), 0, .97)); R = R * (1 - a) + .94 * a; B += a * (s_ - .5) * .16
    if beard_line is not None:        # 기른 수염 둘레: 볼·목에서 올이 성겨지며 살로 풀린다 (수염 덩어리가 오려 붙인 듯하지 않게)
        dz = beard_edge(xk, yk, zk, *beard_line); G = np.stack([np.sign(X) * .10, 0 * X - 1, 0 * X + .22], -1); s2 = comb(P, M, G, max(8, round(22 * S / 1536)), seed + 16); out_ = .013 - .008 * sm(.036, .026, ax) * sm(-.110, -.095, yk)
        a = sm(-1, .25, (dz + .0060 * (s2 - .5) * 2 + .0020 * n1) / out_) * (1 - np.clip(L * 2, 0, 1)); a = a * a * (.62 + .38 * s2); c = mix(c, lin(beard) * (.60 + .85 * s2[..., None]) * (1 + .2 * n2[..., None]), np.clip(a, 0, .96)); R = R * (1 - a) + .90 * a; B += a * (s2 - .5) * .14
    if dirt: a = sm(.05, .5, fbm(P * 38, 4, seed + 20)) * (.35 + .65 * np.clip(ck + pt(0, .05, .05, .03) + pt(.03, -.09, .03), 0, 1)); c = mix(c, lin((.16, .12, .09)), np.clip(a * dirt, 0, .7)); R += a * dirt * .2
    img = srgb(c)
    # 눈썹·속눈썹 줄: 가는 털을 한 올씩 (4배 크게 그려 줄인다)
    Q = 3; big = Image.new('L', (W * Q, H * Q), 0); D = ImageDraw.Draw(big); rng = np.random.default_rng(seed)
    def uvpx(p): u = um(p); return ((u[0] - HEAD[0]) / (HEAD[2] - HEAD[0]) * W * Q, (1 - (u[1] - HEAD[1]) / (HEAD[3] - HEAD[1])) * H * Q)
    n = int(300 * browt); yy = lambda y: float(np.interp(y, f['yc'], f['ys']))
    for sd in (1, -1):
        for i in range(n):
            t = (i + rng.random()) / n; wd = .0052 * (1 - .55 * t) * (.55 + .45 * min(1, t * 6)) * browt ** .5; o = rng.normal() * .42; y = .0182 + browy + .0058 * math.sin(min(1, t * 1.25) * math.pi * .62) - .017 * max(0, t - .62) ** 1.3 + o * wd
            x = .0125 + .040 * t; a = math.radians((78 - 62 * min(1, t * 2.4)) - o * 34 + rng.normal() * 9); ln = (.0055 + .003 * rng.random()) * (1 - .25 * t)
            p0 = um.front(sd * x * kx, yy(y)); p1 = um.front(sd * (x + math.cos(a) * ln) * kx, yy(y + math.sin(a) * ln * .8))
            if p0 is None or p1 is None: continue
            A, C = uvpx(p0), uvpx(p1)
            if abs(A[0] - C[0]) + abs(A[1] - C[1]) > 90 * Q * S / 1536: continue
            D.line([A, C], fill=int(150 + 90 * rng.random()), width=max(1, round(Q * S / 1536 * 1.15)))
    ba = np.asarray(big.resize((W, H), Image.LANCZOS), float) / 255; img = img * (1 - ba[..., None] * .95) + np.array(brow) * ba[..., None] * .95; B += ba * .09
    return np.clip(img, 0, 1), B, np.clip(R, .2, 1), M

def paint_plain(v, box, S, tone=(.78, .585, .475), dirt=0.0, seed=1, nails=False, blush=.5, age=.4, red=.25):
    """귀·손: 바탕 살빛 + 마디·손톱"""
    P, M = raster(v, S, box); H, W = M.shape; c = np.ones((H, W, 3)) * lin(tone); n1 = fbm(P * 60, 4, seed); n2 = fbm(P * 240, 3, seed + 3); B = n2 * .05; R = np.full((H, W), .56)
    c = mix(c, lin((.70, .38, .31)), np.clip(.20 * blush + (.12 if red > .1 or nails else .03) * n1 + (red if not nails else 0), 0, .6)); c *= (1 + .08 * n1 + .05 * n2)[..., None]
    if nails:
        N = mask('fingernails', box, (W, H)); c = mix(c, lin((.80, .60, .53)), N * .7); R -= .22 * N; w = np.abs(np.sin(fbm(P * 130, 2, seed) * 9)); B -= sm(.12, .0, w) * .12 * (.5 + age); c = mix(c, c * .82, sm(.10, .0, w) * .35)
        kn = sm(.35, .75, fbm(P * 110, 2, seed + 6)); c = mix(c, lin((.66, .37, .30)), kn * .22)
    if dirt: a = sm(-.05, .5, fbm(P * 55, 4, seed + 20)); c = mix(c, lin((.14, .11, .085)), np.clip(a * dirt * 1.2, 0, .75)); R += a * dirt * .15
    return srgb(np.clip(c, 0, 1)), B, np.clip(R, .2, 1), M

def dilate(img, M, n=10):
    """칠한 자리 밖으로 색을 번지게 (이음매 방지)"""
    M = M.copy(); img = img.copy()
    for _ in range(n):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            m2 = np.roll(M, (dy, dx), (0, 1)); k = m2 & ~M; img[k] = np.roll(img, (dy, dx), (0, 1))[k]; M |= k
    return img

def body_maps(v, S=2048, head=None, plain=None):
    """MakeHuman UV 전체 크기 그림 3장(색·높이·거칠기)으로 모은다"""
    head = head or {}; plain = plain or {}; C = np.ones((S, S, 3), np.float32) * np.array(head.get('tone', (.78, .585, .475))); B = np.zeros((S, S), np.float32); R = np.full((S, S), .55, np.float32)
    def put(box, r):
        img, b, ro, M = r; x0, y0, x1, y1 = box; w, h = round((x1 - x0) * S), round((y1 - y0) * S); X, Y = round(x0 * S), round((1 - y1) * S)
        img = dilate(img, M, 14); b = dilate(b, M, 14); ro = dilate(ro, M, 14); q = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.BICUBIC if w > a.shape[1] else Image.LANCZOS))
        m = np.asarray(Image.fromarray((M * 255).astype('u1')).filter(ImageFilter.MaxFilter(21)).resize((w, h)), float) > 20; sl = (slice(Y, Y + h), slice(X, X + w))
        for ch in range(3): C[sl + (ch,)][m] = q(img[..., ch])[m]
        B[sl][m] = q(b)[m]; R[sl][m] = q(ro)[m]
    com = {k: head[k] for k in ('tone', 'dirt', 'seed', 'blush', 'age') if k in head}; put(EARS, paint_plain(v, EARS, round((EARS[2] - EARS[0]) * S), **com)); put(ARMS, paint_plain(v, ARMS, round((ARMS[2] - ARMS[0]) * S / 2), **{**com, 'red': .04, 'dirt': com.get('dirt', 0) * .35})); put(HANDS, paint_plain(v, HANDS, round((HANDS[2] - HANDS[0]) * S), nails=True, **{**com, **plain})); put(HEAD, paint_head(v, round((HEAD[2] - HEAD[0]) * S), **head)); return C, B, R

def iris(S=256, color=(.24, .14, .08), seed=3):
    """눈알 그림: 흰자(실핏줄·가장자리 그늘) + 홍채 결 + 눈동자. 가운데가 눈동자"""
    y, x = np.mgrid[0:S, 0:S]; X = (x + .5) / S * 2 - 1; Y = (y + .5) / S * 2 - 1; r = np.hypot(X, Y); a = np.arctan2(Y, X); p = np.stack([np.cos(a) * 3, np.sin(a) * 3, r * 2], -1); rng = np.random.default_rng(seed)
    w = lin((.86, .83, .79)); c = np.ones((S, S, 3)) * w; vein = sm(.05, .0, np.abs(fbm(np.stack([X * 4, Y * 4, X * 0 + seed], -1), 4, seed))) * sm(.45, 1.0, r); c = mix(c, lin((.70, .36, .32)), vein * .35); c = mix(c, lin((.62, .42, .38)), sm(.7, 1.05, r) * .55)
    ri = .47; fib = fbm(np.stack([np.cos(a) * 9, np.sin(a) * 9, r * 3], -1), 3, seed + 1); ic = lin(color) * (1 + .55 * fib[..., None]); ic = mix(ic, lin(np.array(color) * 1.9), sm(.44 * ri / .47, .22 * ri / .47, r) * .55 * (1 + fib * .4)); ic = mix(ic, ic * .25, sm(ri * .80, ri * 1.0, r)); c = mix(c, ic, sm(ri + .025, ri - .02, r)); c = mix(c, lin((.012, .010, .010)), sm(.195, .165, r)); return srgb(np.clip(c, 0, 1))
