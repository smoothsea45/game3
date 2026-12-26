"""사람마다의 머리 설계 (heads.py가 읽는다). F = 얼굴형, L = 빛깔과 그림, hair(h, R) = 머리털·수염·모자·장신구
  sex 밑바탕 · k 크기 · ys 옛 목을 자르는 높이(m) · body = 몸을 늘이고 줄임(키·어깨)"""
import math
import numpy as np
import vroid
from heads import sm, stroke, blob, hexc, nrm, noise, normals, MOUTH, NOSE

# ───────── 얼굴에 그리는 것
def scar(pts, w=.0022, c=(.80, .52, .48)):
    """흉터: 도드라진 옅은 살 + 붉은 테"""
    def f(p, C, X, Y, Z, fr, mix, mul): a = stroke(X, Y, pts, w * 2.0, .0011); C = mul(C, c, a * fr * .75); return mul(C, (1.16, 1.10, 1.08), stroke(X, Y, pts, w * .8, .0006) * fr)
    return f
def smudge(at, r, a=.45, c=(.42, .38, .38), seed=1):
    """검댕·돌가루"""
    def f(p, C, X, Y, Z, fr, mix, mul): return mul(C, c, np.clip(blob(X, Y, at, r) * 1.5 - .35 + .22 * noise(X.shape, 5, seed), 0, 1) * a * fr)
    return f
# ───────── 머리에 쓰는 것
def rings(m, n, k=.10): return np.repeat(1 + k * (np.arange(m) % 2 * 2 - 1), n)
def straw(h, at=(0, .150, -.004), tilt=(-.12, .03), c='straw', band='band', R=.120, brim=.092):
    e = np.linspace(0, 1, 9); prof = [(R - .004, -.006)] + [(R + brim * t, -.006 - .016 * t ** 2) for t in e[1:]] + [(R + brim * t, -.002 - .015 * t ** 2) for t in e[::-1]] + [(R - .002, .012), (R - .004, .028), (R - .008, .044), (R - .016, .060), (R - .030, .074), (R - .052, .084), (R - .080, .090), (.004, .092)]
    wv = lambda P: P + np.stack([0 * P[..., 0], .010 * np.sin(np.arctan2(P[..., 0], P[..., 2]) * 3 + .6) * sm(R, R + brim, np.hypot(P[..., 0], P[..., 2])), 0 * P[..., 0]], -1)
    h.turn(prof, c, at=at, tilt=tilt, sq=(1, 1.10), warp=wv, b=rings(len(prof), 29, .07)); h.turn([(R + .003, .002), (R + .003, .012), (R + .001, .024), (R - .003, .025)], band, at=at, tilt=tilt, sq=(1, 1.10))
def witch(h, at=(0, .146, -.006), tilt=(-.10, .06), c='hat', band='band', R=.120, brim=.100, H=.30):
    e = np.linspace(0, 1, 7); u = np.linspace(0, 1, 13)[1:]; prof = [(R - .004, -.004)] + [(R + brim * t, -.004 - .010 * t ** 2) for t in e[1:]] + [(R + brim * t, .000 - .009 * t ** 2) for t in e[::-1]] + [(R * (1 - .92 * t ** .82) + .003, H * t) for t in u]
    def wv(P): x, y, z = P[..., 0], P[..., 1], P[..., 2]; t = np.clip(y / H, 0, 1); a = np.arctan2(x, z); f = sm(R, R + brim, np.hypot(x, z)); return np.stack([x + .075 * t ** 2.2 + .006 * np.sin(y * 70) * t, y + .020 * np.sin(a * 2 + .9) * f - .055 * sm(.55, 1, t) * t, z - .085 * t ** 1.8 + .007 * np.cos(y * 60) * t], -1)
    h.turn(prof, c, at=at, tilt=tilt, sq=(1, 1.10), warp=wv); h.turn([(R + .004, .003), (R + .001, .015), (R - .004, .028), (R - .008, .029)], band, at=at, tilt=tilt, sq=(1, 1.10))
def bycocket(h, at=(0, .148, -.004), tilt=(-.06, .10), c='hat', trim='trim', R=.119):
    """앞이 뾰족하고 뒤가 접힌 깃털 모자"""
    prof = [(R - .002, .000), (R + .030, -.004), (R + .060, .004), (R + .062, .008), (R + .032, .004), (R + .002, .010), (R - .006, .040), (R - .018, .066), (R - .040, .086), (R - .072, .096), (.004, .099)]
    def wv(P): x, y, z = P[..., 0], P[..., 1], P[..., 2]; r = np.hypot(x, z); f = sm(R, R + .06, r); a = np.arctan2(x, z); front = np.clip(np.cos(a), 0, 1) ** 3; back = np.clip(-np.cos(a), -.3, 1); return np.stack([x * (1 + .10 * f * (1 - front)), y + f * (.060 * np.clip(back + .3, 0, 1) - .006 * front), z + .055 * front * f], -1)
    h.turn(prof, c, at=at, tilt=tilt, sq=(1, 1.10), warp=wv, n=32); h.turn([(R + .005, .004), (R + .0065, .012), (R + .0035, .028), (R - .004, .033)], trim, at=at, tilt=tilt, sq=(1, 1.10), warp=wv, n=32)
    h.lock([(.112, .165, .020), (.128, .200, -.020), (.140, .235, -.080), (.128, .250, -.150)], .017, th=.10, n=12, m=6, c='feather', up=(1, .2, 0), root=.35, tip=.05, power=1.2)
def kettle(h, at=(0, .136, -.002), tilt=(-.05, 0), R=.124):
    """창지기의 넓은 챙 쇠모자 (가운데 등줄기)"""
    prof = [(R - .004, -.004), (R + .024, -.020), (R + .050, -.034), (R + .052, -.031), (R + .026, -.015), (R + .001, .002), (R - .002, .026), (R - .010, .052), (R - .026, .076), (R - .050, .094), (R - .082, .104), (.004, .107)]
    wv = lambda P: P + np.stack([0 * P[..., 0], .010 * np.exp(-(P[..., 0] / .010) ** 2) * sm(.01, .05, P[..., 1]) + .012 * np.exp(-(P[..., 0] / .010) ** 2) * sm(.09, .105, P[..., 1]), 0 * P[..., 0]], -1)
    h.turn(prof, 'steel', 'metal', n=36, at=at, tilt=tilt, sq=(1, 1.12), warp=wv); h.turn([(R + .004, -.002), (R + .005, .004), (R + .004, .014), (R + .000, .016)], 'brass', 'metal', at=at, tilt=tilt, sq=(1, 1.12))
    for i in range(10): a = i / 10 * 2 * math.pi + .3; h.ball((math.sin(a) * (R + .005) + at[0], at[1] + .006, math.cos(a) * (R + .005) * 1.12 + at[2]), .0038, 'brass', 'metal', n=6, m=4)
def specs(h, c='gold', r=.0225):
    ex, ey = h.b.eye['l'][0], h.b.eye['l'][1] - .003
    for s in (-1, 1): h.ring((s * ex, ey, .1075), (s * .16, .03, 1), r, .00095, c=c, kind='metal', n=22, m=4); h.tube([(s * (ex + r * .98), ey + .004, .1035), (s * .078, ey + .005, .070), (s * .0925, ey + .003, .010)], .0010, c, n=6, m=4)
    h.tube([(-(ex - r) - .0005, ey + .003, .1110), (0, ey + .0065, .1145), (ex - r + .0005, ey + .003, .1110)], .0010, c, n=6, m=4)
def under(h, sex='m', c='under'): h.take('HairSample_Male' if sex == 'm' else 'HairSample_Female', keep=lambda P, q: q['i'] >= (67 if sex == 'm' else 66), c=c)
def bun(h, at, r, c='hair', n=9):
    """틀어 올린 머리: 공 둘레를 감아 도는 굵은 다발"""
    at = np.array(at); g = h.r; h.ball(at, r * .80, 'under', 'hair')
    for i in range(n): a = i / n * 2 * math.pi; ax = nrm(np.array([math.cos(a), math.sin(a), .25])); u = nrm(np.cross(ax, [0, .3, 1])); v = np.cross(ax, u); t = np.linspace(.0, 1.25 * math.pi, 7); h.lock([at + r * (np.cos(x) * u + np.sin(x) * v) * .96 for x in t], r * .36, th=.5, n=11, m=6, c=c, root=.5, tip=.2)
def braid(h, pts, w, c='hair', turns=9, tie=None, tail=.05, b=None):
    """땋은 머리: 길잡이 점을 따라 도톰한 마디가 번갈아 겹친다"""
    p = np.asarray(pts, float); t = np.linspace(0, len(p) - 1, turns * 2 + 1); C = np.stack([np.interp(t, np.arange(len(p)), p[:, i]) for i in range(3)], 1); D = nrm(np.gradient(C, axis=0)); up = nrm(C - [0, .02, -.01]); X = nrm(np.cross(D, up)); U = np.cross(X, D)
    for i in range(turns * 2):
        s = 1 if i % 2 else -1; k = w * (1 - .35 * i / (turns * 2)); q = C[i]; L = np.linalg.norm(p[-1] - p[0]) / turns; h.lock([q + s * X[i] * k * .95 - D[i] * L * .25 + U[i] * k * .1, q + s * X[i] * k * .75 + D[i] * L * .25 + U[i] * k * .55, q - s * X[i] * k * .15 + D[i] * L * .80 + U[i] * k * .45, q - s * X[i] * k * .55 + D[i] * L * 1.15], k * .72, th=.75, n=7, m=6, c=c, up=U[i], root=.55, tip=.35, b=b)
    e, d = C[-1], D[-1]
    if tie: h.ring(e + d * .004, d, w * .52, w * .22, c=tie, flat=1.8)
    for i in range(4): a = i / 4 * 2 * math.pi; o = (math.cos(a) * X[-1] + math.sin(a) * U[-1]) * w * .35; h.lock([e + o * .6, e + d * tail * .4 + o * 1.4, e + d * tail + o * .5], w * .42, th=.6, n=6, m=5, c=c, root=.6)


def tail(h, pts, w=.015, m=9, wide=.028, th=.5, n=13, seed=3, c='hair'):
    """묶은 자리에서 흘러내리는 꽁지: 넓은 다발 몇이 부채처럼 겹친다"""
    p = np.asarray(pts, float); r = np.random.default_rng(seed); s = sm(0, .5, np.linspace(0, 1, len(p)))
    for i in range(m): a = (i / (m - 1) * 2 - 1) + r.normal(0, .08); b = (-1 if i % 2 else 1) * r.uniform(.4, 1); q = p.copy(); q[-1] = p[-2] + (p[-1] - p[-2]) * r.uniform(.55, 1.15) * (1 - .35 * abs(a)); h.lock(list(q + np.stack([a * wide * (.22 + .78 * s), 0 * s, b * wide * .30 * (.4 + .6 * s)], 1)), w * r.uniform(.85, 1.1), th=th, n=n, m=6, c=c, up=(a * .5, .1, -1), root=.5)

# ───────── 짧은 머리
BANG = (0, 1, 2, 10, 11, 12, 13, 20, 21, 22)      # HairSample_Male에서 이마로 내려오는 다발
def short(h, side={}, up={}, front=.52, sides=.80, back=1.0, crown=.84, wave=0., skip=(), c='under'):
    """짧은 머리: 본보기 하나를 사람마다 다르게 자른다. side = 다발을 옆으로 돌리는 각도, up = 다발 끝을 위로 넘기는 각도, front·sides·back = 길이 몫, crown = 정수리 부피, wave = 곱슬기(m)"""
    for i, q in enumerate(vroid.strands('HairSample_Male', h.b)):
        if 23 <= i <= 38 or i in skip: continue
        P, v = q['P'], q['uv'][:, 1]
        if i < 67:
            k = front if i in BANG else back if 39 <= i <= 50 else sides; x, y, z = P[:, 0], P[:, 1], P[:, 2] + .005; y = np.where(y < .125, .125 - (.125 - y) * k, y); y = np.where(y > .170, .170 + (y - .170) * crown, y)
            t = math.radians(side.get(i, 0)) * sm(.10, .85, v); g = 1 - .24 * np.abs(np.sin(t)); x, z = (x * np.cos(t) + z * np.sin(t)) * g, (z * np.cos(t) - x * np.sin(t)) * g
            t = math.radians(up.get(i, 0)) * sm(.12, 1, v); r = np.maximum(np.hypot(x, z), 1e-5); e = y - .09; r2 = np.maximum(r * np.cos(t) - e * np.sin(t), .002); y = .09 + e * np.cos(t) + r * np.sin(t); P = np.stack([x * r2 / r, y, z * r2 / r - .005], 1)
            if wave: P = P + np.stack([wave * np.sin(P[:, 1] * 170 + P[:, 2] * 60 + i) * v, 0 * v, wave * np.cos(P[:, 1] * 160 + i) * v], 1)
        h.add(dict(q, P=P, N=normals(P, q['T'])), 'hair' if i < 67 else c)
def crop(h, L=.020, w=.0085, lift=.0055, n=320, whorl=(.10, .90, -.42), high=-9, curl=0., th=.62, back=.6, c='hair', seed=9, melt=(.80, (.22, .58))):
    """바짝 깎은 머리: 머리 선 위쪽을 짧은 다발로 덮는다. whorl = 가마(여기서 바깥으로 눕는다), high = 이 높이(방향의 y)보다 위만, curl = 끝이 말리는 정도, back = 이마 쪽을 뒤로 넘기는 정도"""
    r = np.random.default_rng(seed); Q = np.array(h.LINE); cen = np.array([0, .09, -.005]); D = nrm(Q - cen); az, el = np.arctan2(D[:, 0], D[:, 2]), np.arcsin(D[:, 1]); o = nrm(np.array(whorl)); mine = []
    for i in range(int(n * 1.7)):
        y = 1 - (i + .5) / (n * 1.7) * 1.62; t = i * 2.399963 + r.uniform(-.2, .2); e = math.sqrt(max(0, 1 - y * y)); d = nrm(np.array([math.sin(t) * e, y, math.cos(t) * e]) + r.normal(0, .02, 3)); a = abs(math.atan2(d[0], d[2]))
        edge = math.asin(d[1]) - np.interp(a, az, el)
        if d[1] < high or edge < .02: continue
        g = d - o * (d @ o); g = g - d * (g @ d) if np.linalg.norm(g) > 1e-3 else np.array([1., 0, 0]); f = sm(.35, .95, d[2]) * back; g = nrm(nrm(g) * (1 - f) + nrm(np.array([d[0] * .5, .9, -.7]) - d * (np.array([d[0] * .5, .9, -.7]) @ d)) * f); q = np.cross(d, g) * r.choice([-1, 1]) * curl; l = L * r.uniform(.8, 1.2) / .1 * (.42 + .58 * sm(.02, .34, edge))      # 머리 선 가까이는 짧게: 살 위로 비어져 나오지 않는다
        mine.append(h.lock([h.skull(d - g * l * .25, -.002), h.skull(d + g * l * .30 + q * .3, lift * .9), h.skull(d + g * l * .68 + q, lift * 1.15), h.skull(d + g * l + q * 1.8, lift * (.55 + 1.2 * curl))], w * r.uniform(.85, 1.15), th=th, n=6, m=5, c=c, root=.55, tip=.12, power=1.0))
    h.melt(mine, lambda P: nrm(P - cen), *melt)

# ───────── 머리 모양
rng = lambda *a: (lambda P, q: any(x <= q['i'] <= y for x, y in a))
def h_hero(h, R):
    """짧게 다듬은 밤색 머리: 옆가르마에서 이마를 드러내며 옆으로 넘긴 앞머리"""
    side = {0: -24, 1: -50, 2: -34, 10: -12, 11: 20, 12: -15, 13: 40, 20: 10, 21: -10, 22: 14}      # 이마에 내리던 다발을 옆으로 돌리는 각도
    def trim(P, v, a, k):
        y = P[:, 1]; y = np.where(y < .125, .125 - (.125 - y) * k, y); y = np.where(y > .170, .170 + (y - .170) * .84, y); t = math.radians(a) * sm(.10, .85, v); c, s = np.cos(t), np.sin(t); x, z = P[:, 0], P[:, 2] + .005; g = 1 - .24 * np.abs(s); return np.stack([(x * c + z * s) * g, y, (z * c - x * s) * g - .005], 1)
    for i in range(67):
        if not 23 <= i <= 38: h.take('HairSample_Male', keep=lambda P, q, i=i: q['i'] == i, move=lambda P, v, i=i: trim(P, v, side.get(i, 0), .52 if i in side else .80 if i < 23 else 1))
    h.take('HairSample_Male', keep=lambda P, q: 67 <= q['i'])
def h_maro(h, R):
    """촌장 오스윈: 뒤로 빗어 목덜미에서 묶은 흰머리, 가슴께까지 다듬은 흰 수염"""
    under(h); h.slick((0, .040, -.110), m=26, lift=.0110, jit=.004); tail(h, [(0, .040, -.110), (0, .018, -.134), (0, -.030, -.142), (0, -.085, -.128)], w=.0150, m=8, wide=.026, n=11); h.ring((0, .034, -.120), (0, -.50, -.86), .0165, .0048, c='cord', flat=1.5); h.fringe(m=34, rng=(0, .60)); h.beard(L=.100, side=.052, out=.0140, tip=.46, jag=.022, w=.0110, cheek=.010); h.stache(L=.038, drop=.020, w=.0066, out=.0055)
def h_beom(h, R):
    """은퇴 광부 브람: 뒤로 빗어 넘긴 짧은 쇠빛 머리, 턱을 덮은 희끗한 수염"""
    under(h); h.slick((0, .022, -.092), m=26, w=.0200, lift=.0095, spread=.72, rng=(0, .98), end=.020); h.fringe(m=36, rng=(0, .62)); h.beard(L=.044, side=.050); h.stache(L=.034, drop=.016, w=.0062)
def h_nuri(h, R):
    """상인 핀: 귀밑까지 굽이치는 밤빛 머리, 가지런한 콧수염, 깃털 모자"""
    short(h, side={0: -30, 1: -58, 2: -42, 10: -22, 11: 34, 12: -26, 13: 52, 20: 18, 21: -20, 22: 24}, front=.60, sides=1.05, back=1.12, wave=.0045); at, ax = (0, .148, -.004), (.10, 1, -.06); h.tuckin(at, ax, .119); bycocket(h, at=at); h.stache(L=.026, drop=.006, w=.0042, n=4, out=.0034)
def h_haemi(h, R):
    """여관 주인 헤이젤: 가르마를 타 뒤로 틀어 올린 밤빛 머리, 풀빛 머릿수건"""
    under(h, 'f'); h.swept((0, .100, -.118), m=22, w=.020, lift=.012, jit=.005, rng=(.10, 1)); bun(h, (0, .100, -.150), .043); h.curtain(part=(.020, .194, .050), n=6, y1=(.052, .012), w=.0150, lift=.015); h.kerchief(f0=.92, f1=2.60, wide=1.30, lift=.028)
    for s in (-1, 1): h.lock([(s * .070, .112, .040), (s * .086, .068, .044), (s * .092, .026, .044), (s * .088, -.012, .044), (s * .083, -.036, .038)], .0070, th=.5, n=11, m=5, tip=.04, b=1.08); h.lock([(s * .010, .058, -.128), (s * .026, .030, -.142), (s * .034, -.012, -.140)], .013, th=.25, n=7, m=5, c='scarf', tip=.4)
def h_dodam(h, R):
    """대장장이 브리타: 이마를 드러내고 높이 묶은 붉은 밤빛 머리, 청록 머리띠"""
    under(h, 'f'); h.swept((0, .172, -.102), m=22, w=.0195, lift=.0105, jit=.004, rng=(0, 1), sink=.003); h.fringe(m=32, rng=(0, .55), lift=.005); r = np.random.default_rng(5)
    for i in range(13): a, b, e = r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(.80, 1.10); h.lock([(a * .012, .176 + b * .010, -.106), (a * .028, .196 + b * .010, -.142), (a * .044, .160 + b * .018, -.186 - .010 * b), (a * .050, .080 * (2 - e) + b * .015, -.198), (a * .038, .000 - .030 * (e - .8), -.186 - .012 * b), (a * .026, -.055 * e, -.166)], .0165, th=.5, n=13, m=6)
    for s, y in ((-1, .010), (1, .026)): h.lock([h.skull((s * .62, .42, .62), .006), h.skull((s * .86, .16, .52), .011), h.skull((s * .92, -.18, .44), .010), (s * .083, y, .046)], .0068, th=.5, n=10, m=5, tip=.05)
    h.ring((0, .177, -.112), (0, .62, -.78), .0175, .0062, c='band', flat=1.5); h.kerchief(c='band', lift=.0225, f0=1.06, f1=1.34, wide=1.36)
def h_hansol(h, R):
    """나무꾼 비요른: 뒤로 쓸어 넘긴 덥수룩한 갈색 머리, 얼굴을 두른 짙은 수염"""
    short(h, side={0: -22, 1: -40, 2: -30, 10: -12, 11: 30, 12: -18, 13: 42, 20: 16, 21: -10, 22: 22}, front=.62, sides=1.10, back=1.22, crown=.94, wave=.003, skip=(0, 2, 10, 12, 20, 21)); h.slick((0, .100, -.112), m=17, w=.0225, lift=.0200, spread=.75, jit=.006, rng=(0, .38), end=.022); h.beard(L=.062, side=.054, out=.0135, tip=.40, jag=.016, w=.0110); h.stache(L=.036, drop=.018, w=.0066, out=.0055)
def h_dolmi(h, R):
    """석공 돌프: 바짝 깎은 검은 머리, 짧고 네모난 수염, 가죽 이마띠"""
    under(h); crop(h, L=.034, w=.0125, lift=.0060, n=250, th=.34, back=.5); h.beard(L=.022, side=.052, out=.0095, tip=.12, jag=.005, w=.0085); h.stache(L=.031, drop=.012, w=.0056); h.press(h.turn([(.1045, -.001), (.1070, .006), (.1070, .015), (.1035, .022)], 'strap', 'hide', at=(0, .121, -.004), tilt=(-.10, 0), sq=(1, 1.10), n=30), .002)
def h_bori(h, R):
    """아이 피프: 아무렇게나 자라 삐죽삐죽한 모랫빛 머리"""
    short(h, side={0: 16, 1: -20, 2: 10, 10: 22, 11: -8, 12: -24, 13: 20, 20: -14, 21: 18, 22: -10, 4: 10, 8: -12, 15: 12, 18: -10}, front=.66, sides=1.0, back=1.10, crown=1.02, wave=.0035)
def h_garam(h, R):
    """길드 서기 세리안: 뒤로 단정히 빗어 목덜미에서 묶은 검은 머리, 가는 테 안경"""
    under(h); h.slick((0, .030, -.108), m=26, lift=.0100); tail(h, [(0, .030, -.108), (0, .006, -.128), (0, -.045, -.134), (0, -.105, -.118)], w=.0125, m=7, wide=.018, n=11); h.ring((0, .024, -.117), (0, -.55, -.84), .0150, .0050, c='cord', flat=1.7); h.fringe(m=36, rng=(0, .62)); specs(h)
def h_f2(h, R):
    """약초꾼 아이다: 어깨로 내린 은빛 땋은 머리, 약초를 꽂은 뾰족 모자"""
    under(h, 'f'); h.slick((.050, .002, -.086), m=26, lift=.0115, w=.0245, jit=.004, rng=(.06, 1)); h.curtain(part=(-.012, .188, .056), n=6, y1=(.040, .004), w=.0145, lift=.015); at, ax = (0, .146, -.006), (.06, 1, -.10); h.tuckin(at, ax, .120); braid(h, [(.052, .000, -.085), (.092, -.045, -.050), (.104, -.095, .020), (.092, -.155, .078), (.080, -.225, .098)], .0195, turns=8, tie='band', tail=.05); witch(h, at=at)
    for i, (x, z) in enumerate(((.100, .078), (.110, .060), (.092, .092))): h.lock([(x, .160, z), (x + .012, .185, z + .010), (x + .022 + .008 * i, .215 - .01 * i, z + .004)], .0075, th=.25, n=7, m=5, c='herb', up=(.6, 0, .8), root=.3); h.ball((x + .010, .174 + .004 * i, z + .016), .0070, 'berry', n=8, m=6)
def h_m1(h, R):
    """농부 테오: 볕에 그을린 얼굴, 모자 밑으로 삐져나온 짧은 머리"""
    short(h, side={0: -34, 1: -62, 2: -48, 10: -30, 11: 40, 12: -36, 13: 58, 20: 26, 21: -28, 22: 32}, front=.42, sides=.70, back=.92, wave=.002); at, ax = (0, .152, -.006), (.03, 1, -.14); h.tuckin(at, ax, .120, brim=.092); straw(h, at=at, tilt=(-.14, .03))
def h_f1(h, R):
    """빨래터의 네리아: 옆가르마를 타고 등까지 내린 연한 갈색 머리, 반만 모아 묶음"""
    wave = lambda P, v: np.stack([P[:, 0] * (1 - .10 * sm(.02, -.22, P[:, 1])) + .007 * np.sin(P[:, 1] * 46 + P[:, 2] * 20) * sm(.3, .9, v), np.where(P[:, 1] < .02, .02 - (.02 - P[:, 1]) * .74, P[:, 1]), P[:, 2] + .006 * np.cos(P[:, 1] * 40 + P[:, 0] * 30) * sm(.3, .9, v)], 1)
    h.take('Sendagaya_Shino', keep=rng((19, 42)), move=wave); under(h, 'f'); h.swept((0, .120, -.122), m=21, w=.0190, lift=.013, jit=.004, rng=(0, .56)); h.curtain(part=(.024, .192, .050), n=6, y1=(.046, -.004), w=.0145, lift=.015); tail(h, [(0, .120, -.122), (0, .108, -.146), (0, .060, -.158), (0, -.010, -.150)], w=.0135, m=7, wide=.022, n=11); h.ring((0, .117, -.130), (0, .10, -1), .0160, .0052, c='cord', flat=1.5)
def h_m2(h, R):
    """문지기 콘라드: 짧게 친 모랫빛 머리, 넓은 챙 쇠모자"""
    short(h, side={0: -40, 1: -70, 2: -55, 10: -36, 11: 48, 12: -42, 13: 66, 20: 32, 21: -34, 22: 38}, front=.34, sides=.58, back=.80); at, ax = (0, .136, -.002), (0, 1, -.05); h.tuckin(at, ax, .124); kettle(h, at=at); [h.tube([(s * .108, .118, .020), (s * .096, .040, .030), (s * .060, -.028, .052), (0, -.058, .076)], .0040, 'strap', 'hide', n=12, m=5) for s in (-1, 1)]
CAST = {
    'hero': dict(sex='m', k=1.06, ys=1.468, F=dict(eye=(.90, .80), eyeat=(0, .001), iris=.86, jaw=.075, chin=(.002, .16, .0065), nose=(.0065, .42, .0005, .0020), ridge=.004, tilt=-.01), hair=h_hero,
        L=dict(skin='#f2ccae', hair='#604430', tip='#775740', line='#463225', lashes=.45, lip=('#c07a68', .22), iris=dict(top='#33261b', mid='#5f472f', low='#8a6c49', ring='#1f1610'), brow=dict(w=(.0050, .0060, .0016)))),
    'maro': dict(sex='m', k=1.05, ys=1.312, F=dict(eye=(.80, .60), eyeat=(0, .0005), iris=.80, tilt=-.10, jaw=-.01, chin=(.005, .04, .003), nose=(.0100, .28, -.0022, .0022), bridge=.0050, hook=.0025, ridge=.005, cheek=.004, w=-.015, ear=1.14), hair=h_maro,
        L=dict(agew=1.5, nose=0.9, brow=dict(w=(.0068, .0076, .0024), rough=.5), skin='#e9c3a6', hair='#d3cec4', root='#aba69d', tip='#e6e2d8', line='#b0a99e', age=1.0, blush=.20, lashes=.25, dyes=dict(beard=('#dad5cb', '#b0aba2', '#ebe7de'), under='#a5a098', cord='#5d4130'), iris=dict(top='#2b3238', mid='#53626b', low='#80909a', ring='#171c20'), browc='#b5aea3')),
    'beom': dict(sex='m', k=1.08, ys=1.375, body=(1.06, .935, 1.06), F=dict(eye=(.80, .60), eyeat=(-.001, .0005), iris=.80, tilt=-.03, jaw=.11, chin=(-.002, .20, .004), nose=(.0085, .74, -.0010, .0045), bridge=.0035, hook=.0030, ridge=.007, cheek=.003, jowl=.003, w=.035, ear=1.16), hair=h_beom,
        L=dict(agew=1.5, nose=0.9, brow=dict(w=(.0078, .0088, .0026), rough=.5), skin='#d6a07c', hair='#7a7672', root='#5c5955', tip='#97928c', line='#77706a', age=.95, blush=.30, lashes=.25, dyes=dict(beard=('#8f8a84', '#6a6661', '#aaa49c'), brow='#6f6a65', under='#5c5955'), iris=dict(top='#2c221a', mid='#54432f', low='#80694a', ring='#1a130e'), marks=[scar([(-.040, .100), (-.048, .078), (-.054, .052), (-.056, .030)])])),
    'nuri': dict(sex='m', k=1.04, ys=1.330, body=(1, .97, 1), fur=dict(col=(.85, .74, .58), top=.02, wide=.34, own=0., vary=(.40, .44), step=1.35, L=.95), F=dict(eye=(.88, .70), iris=.84, tilt=.03, jaw=.02, chin=(.004, .00, .005), nose=(.0095, .16, .0022, .0018), bridge=.0050, cheek=.003, ear=1.04), hair=h_nuri,
        L=dict(nose=0.5, skin='#ecc3a2', hair='#5a3a28', root='#40281b', tip='#6e4c36', line='#4a3022', blush=.24, age=.30, lashes=.35, dyes=dict(beard=('#54362a', '#3f271c', '#6a4834'), fur=('#ead0a2', '#e2c594', '#efd9b0'), hat='#2f7a4c', trim='#c89a3c', feather=('#d8452e', '#a82a1c', '#f4b04a'), under='#40281b'), iris=dict(top='#2a2c1c', mid='#525638', low='#7f8258', ring='#17190e'), brow=dict(w=(.0044, .0050, .0012), y=(.0840, .0920, .0850)))),
    'haemi': dict(sex='f', k=1.05, ys=1.304, F=dict(eye=(.84, .66), iris=.79, tilt=-.06, jaw=.045, chin=(-.001, .10, .002), cheek=.0035, jowl=.002, nose=(.0060, .30, 0, .0022), bridge=.0034, w=.02), hair=h_haemi,
        L=dict(nose=0.45, brow=dict(w=(.0034, .0040, .0010)), skin='#f0c8aa', hair='#6d4029', root='#4d2b1a', tip='#855539', line='#54301e', freckle=.55, blush=.32, age=.16, lip=('#c0665a', .34), lash='#33211a', lashlite='#5a3828', lashes=.42, dyes=dict(scarf='#4f8a5c', under='#4d2b1a'), iris=dict(top='#2e1e14', mid='#5e3f26', low='#8b6640', ring='#1a100a'))),
    'dodam': dict(sex='f', k=1.05, ys=1.413, body=(.97, .96, .97), F=dict(eye=(.85, .66), iris=.79, tilt=.05, jaw=.085, chin=(.003, .18, .004), ridge=.002, nose=(.0066, .26, .0002, .0014), bridge=.0046, cheek=.0015), hair=h_dodam,
        L=dict(nose=0.45, brow=dict(w=(.0046, .0054, .0014), y=(.0920, .1005, .0950)), skin='#c98c64', hair='#5e2f22', root='#42201a', tip='#774433', line='#48241b', blush=.18, lip=('#a8544a', .34), lash='#2a1812', lashlite='#4a2c20', lashes=.42, dyes=dict(band='#2f7d84', under='#42201a'), iris=dict(top='#33230f', mid='#66491f', low='#93703a', ring='#1c1206'), marks=[smudge((.052, .012), (.013, .007), .5), smudge((-.018, .118), (.012, .006), .35, seed=3), scar([(-.052, .024), (-.040, .014)], .0018)])),
    'hansol': dict(sex='m', k=1.10, ys=1.621, body=(.95, .925, .95), fur=dict(col=(.81, .68, .48), wide=.34, own=0., vary=(.40, .44), step=1.35, L=.95), F=dict(eye=(.82, .66), iris=.82, tilt=-.05, jaw=.10, chin=(.002, .16, .004), nose=(.0085, .52, 0, .0035), bridge=.0050, ridge=.006, cheek=.003, w=.025), hair=h_hansol,
        L=dict(nose=0.7, brow=dict(w=(.0068, .0080, .0022), rough=.4), skin='#e2b08c', hair='#6f472c', root='#4c2e1b', tip='#8a5e3d', line='#4f3220', blush=.28, age=.30, lashes=.3, dyes=dict(beard=('#74482b', '#50301b', '#8d5e3a'), brow='#553420', under='#4c2e1b', fur=('#e2c494', '#dcbd8c', '#e6cd9e')), iris=dict(top='#26302c', mid='#4d5d54', low='#7b8d7f', ring='#141a17'))),
    'dolmi': dict(sex='m', k=1.09, ys=1.376, body=(1.07, .99, 1.07), F=dict(eye=(.80, .62), eyeat=(.0010, 0), iris=.80, tilt=.03, jaw=.13, chin=(-.002, .24, .003), nose=(.0065, .92, -.0005, .0050), bridge=.0025, ridge=.008, cheek=.003, w=.045, ear=1.02), hair=h_dolmi,
        L=dict(nose=0.8, brow=dict(w=(.0066, .0074, .0022), y=(.0800, .0872, .0815)), skin='#a9744f', hair='#2f2723', root='#221b18', tip='#463a33', line='#2b2320', age=.35, blush=.12, lashes=.3, dyes=dict(beard=('#332a26', '#231c19', '#4a3d36'), brow='#2a221e', under='#231c19', strap='#7a4a28'), iris=dict(top='#1f1610', mid='#3b2a1d', low='#5d4632', ring='#120c08'), marks=[smudge((.046, .020), (.016, .010), .55, (1.25, 1.28, 1.32)), smudge((-.040, .106), (.018, .006), .5, (1.22, 1.25, 1.3), seed=2)])),
    'bori': dict(sex='f', k=1.0, ys=1.062, F=dict(eye=(.96, .84), eyeat=(.001, -.003), iris=.90, tilt=.00, chin=(-.006, .00, .001), cheek=.0035, jowl=.002, nose=(-.0010, .04, .0008, .0016), mouth=(-.04, .001), w=.02), hair=h_bori,
        L=dict(nose=0.25, brow=dict(w=(.0032, .0036, .0010)), skin='#f3cfb0', hair='#96703f', root='#74532d', tip='#ad8857', line='#74532d', blush=.40, freckle=.60, lash='#33241a', lashlite='#5c4230', lashes=.36, dyes=dict(under='#74532d'), iris=dict(top='#2c2418', mid='#5a4a30', low='#8a7550', ring='#18130c'))),
    'garam': dict(sex='m', k=1.03, ys=1.525, body=(.96, .90, .96), F=dict(eye=(.88, .66), iris=.82, tilt=.05, jaw=.02, chin=(.004, .08, .005), nose=(.0095, -.02, .0004, .0004), bridge=.0062, cheek=.002, w=-.02), hair=h_garam,
        L=dict(nose=0.45, brow=dict(y=(.0820, .0890, .0845), w=(.0036, .0042, .0010)), skin='#eed0ba', hair='#3a3431', root='#2a2523', tip='#4d4541', line='#3a3330', blush=.08, age=.22, lashes=.35, dyes=dict(gold='#a98a52', under='#2a2523', cord='#2c3550'), iris=dict(top='#2c3034', mid='#565e64', low='#838c92', ring='#17191c'))),
    'f2': dict(sex='f', k=1.05, ys=1.216, F=dict(eye=(.80, .58), iris=.76, tilt=-.09, jaw=.02, chin=(.004, .10, .006), nose=(.0085, .24, -.0020, .0018), bridge=.0048, hook=.0026, ridge=.002, cheek=.0050, w=-.005, ear=1.08), hair=h_f2,
        L=dict(agew=1.35, nose=0.8, brow=dict(w=(.0034, .0040, .0011)), skin='#e6bd9f', hair='#b8b2a8', root='#8f8a81', tip='#cfcac0', line='#968f85', age=1.0, blush=.30, lashes=.35, lash='#3a2e2a', lashlite='#6a5a50', lip=('#b0665a', .26), dyes=dict(hat='#5b3f78', band='#c79a3f', herb='#6a9a4a', berry='#c23a3a', under='#8f8a81'), browc='#a19a90', iris=dict(top='#2b2f28', mid='#555c4c', low='#828a74', ring='#171a15'))),
    'm1': dict(sex='m', k=1.06, ys=1.548, body=(.98, .96, .98), F=dict(eye=(.86, .72), eyeat=(.0012, 0), iris=.84, tilt=-.03, jaw=.06, chin=(.005, .10, .005), nose=(.0080, .54, .0004, .0030), bridge=.0030, ridge=.004, cheek=.002, w=.010, ear=1.12), hair=h_m1,
        L=dict(nose=0.7, brow=dict(w=(.0054, .0062, .0016)), skin='#d29a72', hair='#43301f', root='#2f2116', tip='#5a4330', line='#3a2a1c', blush=.34, freckle=.35, stubble=.30, age=.12, lashes=.35, dyes=dict(straw='#e3bd68', band='#a8432f', under='#2f2116'), iris=dict(top='#2a1c10', mid='#553a22', low='#80603c', ring='#160e07'))),
    'f1': dict(sex='f', k=1.04, ys=1.350, body=(.98, .97, .98), F=dict(eye=(.86, .70), iris=.80, tilt=.01, jaw=.025, chin=(.002, .08, .003), nose=(.0058, .06, .0004, .0008), bridge=.0040, cheek=.0015), hair=h_f1,
        L=dict(nose=0.3, brow=dict(w=(.0032, .0037, .0009)), skin='#f0cfb8', hair='#7a5a3c', root='#5a4029', tip='#94724f', line='#60462e', blush=.24, lip=('#c4726a', .34), lash='#2e211a', lashlite='#54402f', lashes=.45, dyes=dict(under='#5a4029', cord='#46607a'), iris=dict(top='#26323a', mid='#4b6270', low='#7a93a0', ring='#141b20'))),
    'm2': dict(sex='m', k=1.06, ys=1.581, body=(.97, .95, .97), F=dict(eye=(.84, .66), iris=.84, tilt=.01, jaw=.10, chin=(.004, .22, .006), nose=(.0085, .32, 0, .0016), bridge=.0058, hook=.0022, ridge=.006, cheek=.002, w=.005), hair=h_m2,
        L=dict(nose=0.65, brow=dict(y=(.0805, .0880, .0820), w=(.0052, .0060, .0016)), skin='#e2b592', hair='#8a7350', root='#66543a', tip='#a18a66', line='#6b583c', stubble=.36, age=.25, blush=.14, lashes=.35, dyes=dict(steel='#8e99a6', brass='#cfa24c', strap='#5b3a24', under='#66543a'), iris=dict(top='#2a333c', mid='#4f6472', low='#7d93a0', ring='#161c22'), marks=[scar([(.030, .034), (.044, .020), (.054, .002)])])),
}
CAST['hero_mosi'] = CAST['hero']      # 옷만 갈아입은 같은 사람
