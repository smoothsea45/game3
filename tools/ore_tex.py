# 광맥 질감 굽기: 광석마다 이어 붙는(타일) 그림 두 장 — ore_<이름>.webp(빛깔), ore_<이름>_n.webp(R·G 법선, B 광물 자리)
# 한 장 = 실제 0.4m. 현실의 광석 모습을 따라 직접 그린다(외부 그림 없음):
#   구리 = 석영 속 황동광(놋쇠빛)·반동광(자줏빛 녹) 덩이, 철 = 쇳빛 적철석 띠와 붉은 흙빛, 금 = 젖빛 석영 틈을 따라 낀 자연금,
#   석영 = 뾰족한 결정 무더기, 에메랄드 = 석영·흑운모 속 육각 기둥, 루비·사파이어 = 대리암 속 강옥, 다이아몬드 = 킴벌라이트 속 팔면체
# 쓰기: python3 tools/ore_tex.py assets/tex [이름…]
import sys
import numpy as np
from scipy.spatial import cKDTree
from PIL import Image

N = 1024
yy, xx = np.mgrid[0:N, 0:N] / N

def spec(seed, lo, hi, beta=1.6):   # 이어 붙는 잡음(주파수 lo~hi), 0~1
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.normal(size=(N, N)))
    k = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N))
    a = np.where((k >= lo) & (k <= hi), np.maximum(k, 1) ** -beta, 0)
    v = np.real(np.fft.ifft2(f * a))
    return np.clip(0.5 + (v - v.mean()) / (v.std() * 5), 0, 1)

def warp(seed, amp, lo=3, hi=24):
    return (xx + (spec(seed, lo, hi) - .5) * amp) % 1, (yy + (spec(seed + 1, lo, hi) - .5) * amp) % 1

def voro(n, seed, X=None, Y=None, squash=1.0):
    r = np.random.default_rng(seed)
    X = xx if X is None else X; Y = yy if Y is None else Y
    p = r.random((n, 2)) * [1, 1]
    if squash != 1: p[:, 1] = p[:, 1]
    t = cKDTree(p % 1, boxsize=1)
    d, i = t.query(np.stack([X % 1, Y % 1], -1).reshape(-1, 2) % 1, k=2, workers=-1)
    d = d.reshape(N, N, 2); i = i.reshape(N, N, 2)
    c = p[i[..., 0]]
    dx = (X - c[..., 0] + .5) % 1 - .5; dy = (Y - c[..., 1] + .5) % 1 - .5
    return d[..., 0], d[..., 1] - d[..., 0], i[..., 0], dx, dy, r

def facets(n, seed, tilt=1.0, X=None, Y=None):   # 결정 낱알마다 기운 면: 높이, 낱알 난수, 경계 틈
    d1, e, i, dx, dy, r = voro(n, seed, X, Y)
    sx, sy, b, v = r.normal(size=n), r.normal(size=n), r.random(n), r.random(n)
    s = 1 / np.sqrt(n)
    return (sx[i] * dx + sy[i] * dy) * tilt + b[i] * s * .35, v[i], np.clip(e / (s * .12), 0, 1)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, m):
    m = m[..., None] if np.ndim(m) == 2 and np.ndim(a + 0 * np.asarray(b)) == 3 or np.ndim(m) == 2 else m
    return a * (1 - m) + b * m
C = lambda *c: np.array(c, float)
flat = lambda c: np.broadcast_to(c, (N, N, 3)).copy()

def cracks(seed, lo=2, hi=40, w=.012):   # 잔금 그물: 잡음의 등고선
    a = np.abs(spec(seed, lo, hi, 1.9) - .5)
    return 1 - ss(0, w, a)

def quartz(seed, white=1.0, stain=.3):
    X, Y = warp(seed, .03, 6, 40)
    h, v, e = facets(620, seed + 2, .55, X, Y); h2, v2, e2 = facets(5200, seed + 3, .35, X, Y)
    cl = spec(seed + 4, 2, 60); fine = spec(seed + 5, 60, 500, .6)
    col = mix(flat(C(.50, .50, .50)), C(.83, .81, .77), ss(.25, .72, cl * .75 + v * .25))
    col *= (.86 + .2 * v + .08 * v2 + .12 * (fine - .5))[..., None]
    col *= (.92 + .08 * e)[..., None]
    ck = cracks(seed + 6)
    col = mix(col, C(.34, .27, .2), ck * .55)
    st = ss(.55, .8, spec(seed + 7, 2, 30)) * stain
    col = mix(col, col * C(.88, .72, .54), st)
    return col * white, h * 1.0 + h2 * .7 + (fine - .5) * .0016 + (cl - .5) * .02 - ck * .004, ck

def copper():
    col, h, ck = quartz(10, .92, .7)
    X, Y = warp(40, .10, 4, 40)
    f = spec(41, 2, 90, 1.5) + .06 * (spec(42, 30, 200, 1) - .5)
    m = ss(.515, .53, f)
    dis = voro(420, 47); m = np.maximum(m, (dis[0] < .006 + .008 * dis[5].random(420)[dis[2]]) * ss(.38, .5, f))
    g, v, e = facets(1500, 43, .9, X, Y); g2, v2, e2 = facets(9000, 44, .6, X, Y)
    fine = spec(45, 80, 500, .4)
    brass = flat(C(.68, .55, .31)) * (.62 + .45 * v + .22 * v2 + .2 * (fine - .5))[..., None]
    born = mix(flat(C(.33, .235, .255)), C(.225, .24, .31), ss(.35, .65, v2)) * (.7 + .5 * v)[..., None]
    s = mix(brass, born, ss(.5, .62, spec(46, 3, 40, 1.4)) * .85)
    s *= (.78 + .22 * e)[..., None]
    rim = ss(.47, .515, f) * (1 - m)
    col = mix(col, C(.22, .17, .13), rim * .55)
    gr = ss(.56, .7, spec(48, 3, 50, 1.3)) * np.maximum(rim, ck * .8)
    col = mix(col, C(.17, .40, .30), gr * .75)
    col = mix(col, s, m)
    return col, h * (1 - m) + m * (g * .9 + g2 * .5 + .006), m

def iron():
    X, Y = warp(60, .14, 2, 30)
    band = spec(61, 2, 60, 1.6) * .55 + .45 * (.5 + .5 * np.sin((Y * 7 + (spec(62, 2, 16) - .5) * 3.0) * 2 * np.pi))
    m = ss(.38, .5, band + (spec(70, 30, 300, .8) - .5) * .25)
    g, v, e = facets(1300, 63, .8, X, Y); g2, v2, e2 = facets(12000, 64, .8, X, Y); fine = spec(65, 80, 500, .4)
    steel = flat(C(.36, .355, .37)) * (.5 + .55 * v + .4 * v2 + .25 * (fine - .5))[..., None]
    steel = mix(steel, steel * C(1.15, .82, .72), ss(.45, .7, spec(66, 3, 40)) * .7)
    steel *= (.8 + .2 * e)[..., None]
    q, qh, ck = quartz(67, .8, 1)
    och = mix(flat(C(.34, .175, .115)), C(.46, .30, .19), spec(68, 6, 200, 1)) * (.75 + .5 * fine)[..., None]
    och = mix(och, q * C(.95, .72, .6), ss(.56, .66, spec(69, 3, 50)) * .8)
    col = mix(och, steel, m)
    col = mix(col, C(.30, .11, .06), ck * .6 * m)
    return col, m * (g + g2 * .8 + .005) + (1 - m) * ((fine - .5) * .006 + qh * .4), m * .9

def gold():
    col, h, ck = quartz(80, 1.08, .55)
    a = np.abs(spec(81, 2, 34, 1.8) - .5); b = spec(82, 8, 120, 1.2)
    ru = 1 - ss(0, .05, a)
    col = mix(col, C(.42, .25, .13), ru * ss(.42, .62, spec(83, 4, 80)) * .75)
    m = (a < .020 * ss(.50, .66, b) + .006 * ss(.55, .62, b)) * 1.0
    d1, e0, i, dx, dy, r = voro(500, 85); m = np.maximum(m, (d1 < .0055 * r.random(500)[i]) * (a < .10))
    m = np.clip(np.asarray(Image.fromarray((m * 255).astype('uint8')).resize((N // 2, N // 2), 3).resize((N, N), 3)) / 255., 0, 1); m = ss(.35, .6, m)
    g, v, e = facets(5200, 86, .8)
    au = flat(C(.98, .72, .30)) * (.72 + .4 * v)[..., None]
    col = mix(col, C(.25, .17, .1), ss(.0, .6, ru) * (1 - m) * .12)
    return mix(col, au, m), h + m * (.007 + g * .8), m

def druse(n, seed, hexk=True):   # 뾰족한 결정 무더기(위에서 본 육각뿔)
    X, Y = warp(seed, .01)
    d1, e, i, dx, dy, r = voro(n, seed + 1, X, Y)
    an = r.random(n) * np.pi; lx, ly = r.normal(size=n) * .35, r.normal(size=n) * .35
    s = 1 / np.sqrt(n); a = an[i]
    hx = np.zeros((N, N)); face = np.zeros((N, N), int)
    for k in range(6):
        t = a + k * np.pi / 3; p = dx * np.cos(t) + dy * np.sin(t)
        face = np.where(p > hx, k, face); hx = np.maximum(hx, p)
    hh = -hx * 1.1 + (lx[i] * dx + ly[i] * dy)
    return hh, r.random(n)[i], np.clip(e / (s * .1), 0, 1), face, r

def crystal():
    h, v, e, face, r = druse(210, 100); h2, v2, e2, f2, _ = druse(1500, 110)
    big = ss(.38, .5, spec(103, 2, 24))
    H = h * big + h2 * (1 - big); V = v * big + v2 * (1 - big); E = e * big + e2 * (1 - big); F = np.where(big > .5, face, f2)
    sh = np.array([1.0, .82, .66, .74, .9, 1.06])[F]
    fine = spec(104, 60, 500, .5); veil = spec(105, 4, 90, 1.2)
    col = mix(flat(C(.60, .66, .70)), C(.93, .95, .96), ss(.3, .75, veil)) * (sh * (.75 + .3 * V) * (.72 + .28 * E))[..., None]
    col = mix(col, col * C(.95, .80, .6), ss(.6, .8, spec(106, 2, 20)) * .5)
    return col * (.95 + .1 * fine)[..., None], H, ss(.2, .8, E) * .85

def prisms(seed, n, L, Wd, cA, cB, base, bh, endhex=.35):
    r = np.random.default_rng(seed); col = base.copy(); h = bh.copy(); m = np.zeros((N, N))
    str_ = spec(seed + 5, 40, 400, .4)
    for q in range(n):
        cx, cy, a = r.random(), r.random(), r.random() * np.pi
        l, w = L * (.45 + r.random()), Wd * (.55 + .8 * r.random())
        dx = (xx - cx + .5) % 1 - .5; dy = (yy - cy + .5) % 1 - .5
        if r.random() < endhex:   # 단면(육각)
            hx = np.max([np.abs(dx * np.cos(a + k * np.pi / 3) + dy * np.sin(a + k * np.pi / 3)) for k in range(3)], 0)
            M = hx < w * .75; sh = 1.0 + .12 * np.cos(hx / w * 14); H = .010 + 0 * hx - np.maximum(0, hx - w * .6) * 1.2
        else:
            u = dx * np.cos(a) + dy * np.sin(a); t = -dx * np.sin(a) + dy * np.cos(a)
            tip = np.maximum(0, np.abs(u) - l * .5 + (np.abs(t) * .5))
            M = (np.abs(t) < w * .5) & (tip <= 0)
            k = np.floor((t / w + .5) * 3)
            sh = np.choose(np.clip(k, 0, 2).astype(int), [.62, 1.12, .8]) * (.9 + .25 * np.sin(t / w * 60 + str_ * 6) * .3)
            H = .012 - np.maximum(0, np.abs(t) - w * .17) * .9
        inner = spec(seed + 6 + q % 3, 8, 200, 1.1)
        c = mix(flat(cA), cB, np.clip(ss(.35, .75, inner) * .8 + (sh - .8) * .4, 0, 1)) * sh[..., None]
        edge = M.astype(float)
        rimd = np.clip(np.asarray(Image.fromarray((edge * 255).astype('uint8')).resize((N // 4, N // 4), 1).resize((N, N), 2)) / 255., 0, 1)
        col = mix(col, col * .45, np.where(M, 0, rimd * .8)); col = np.where(M[..., None], c, col)
        h = np.where(M, H + (str_ - .5) * .001, h); m = np.where(M, 1., m)
    return col, h, m

def marble(seed):
    X, Y = warp(seed, .02); g, v, e = facets(4200, seed + 1, .8, X, Y); fine = spec(seed + 2, 60, 500, .4)
    col = flat(C(.80, .775, .74)) * (.78 + .22 * v + .12 * (fine - .5))[..., None] * (.85 + .15 * e)[..., None]
    col = mix(col, C(.50, .47, .45), cracks(seed + 3, 2, 12, .05) * .4)
    return col, g + (fine - .5) * .002

def emerald():
    q, h, ck = quartz(130, .98, .35)
    d1, e, i, dx, dy, r = voro(900, 131, *warp(132, .05))
    bi = ss(.52, .56, spec(133, 3, 70, 1.4)) * (e > .004)
    q = mix(q, C(.09, .085, .08) * 1.0, bi * .92)
    c, h, m = prisms(140, 26, .11, .026, C(.01, .22, .11), C(.12, .62, .36), q, h + bi * (r.normal(size=900)[i] * dx) * .8)
    return c, h, m
def ruby():
    b, h = marble(150); return prisms(151, 30, .05, .030, C(.32, .01, .04), C(.72, .10, .17), b, h, .5)
def sapphire():
    b, h = marble(170); return prisms(171, 28, .065, .026, C(.02, .05, .30), C(.16, .30, .70), b, h, .4)

def diamond():
    X, Y = warp(190, .04, 3, 30); g, v, e = facets(260, 191, .5, X, Y); g2, v2, e2 = facets(6000, 192, .7); fine = spec(193, 50, 500, .5)
    cl = ss(.55, .6, v) * ss(.2, .9, e)
    col = mix(flat(C(.20, .25, .255)), C(.36, .36, .33), cl * .8) * (.7 + .35 * v2 + .3 * (fine - .5))[..., None]
    ol = (voro(1100, 194)[0] < .0055); col = np.where(ol[..., None], C(.26, .29, .18) * (.7 + .5 * v2)[..., None], col)
    h = g + g2 + cl * .004; m = np.zeros((N, N)); r = np.random.default_rng(195)
    for q in range(46):
        cx, cy, a, s = r.random(), r.random(), r.random() * np.pi, .010 + .016 * r.random() ** 2
        dx = (xx - cx + .5) % 1 - .5; dy = (yy - cy + .5) % 1 - .5
        u = dx * np.cos(a) + dy * np.sin(a); t = -dx * np.sin(a) + dy * np.cos(a)
        M = np.abs(u) + np.abs(t) < s; k = (u > 0) * 2 + (t > 0)
        sh = np.array([.62, 1.05, .82, 1.25])[k] * (.9 + .3 * spec(196 + q % 2, 20, 200, .8))
        col = np.where(M[..., None], C(.80, .88, .93) * sh[..., None], col); h = np.where(M, .02 - (np.abs(u) + np.abs(t)) * .9, h); m = np.where(M, 1., m)
    return col, h, m

ALL = dict(copper=copper, iron=iron, gold=gold, crystal=crystal, emerald=emerald, ruby=ruby, sapphire=sapphire, diamond=diamond)
def bake(k, out):
    col, h, m = ALL[k]()
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / 2
    dx, dy = np.clip(dx, -2.5, 2.5), np.clip(dy, -2.5, 2.5); l = np.sqrt(dx * dx + dy * dy + 1)
    n = np.stack([-dx / l * .5 + .5, dy / l * .5 + .5, m], -1)   # G는 위쪽(+v)이 양
    Image.fromarray((np.clip(col, 0, 1) * 255).astype('uint8')).save(f'{out}/ore_{k}.webp', quality=84, method=6)
    Image.fromarray((np.clip(n, 0, 1) * 255).astype('uint8')).resize((768, 768), 3).save(f'{out}/ore_{k}_n.webp', quality=72, method=6)
if __name__ == '__main__':
    from multiprocessing import Pool
    names = sys.argv[2:] or list(ALL)
    with Pool(4) as p: p.starmap(bake, [(k, sys.argv[1]) for k in names])
