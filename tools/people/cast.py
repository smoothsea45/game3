"""사람마다의 머리 설계 (heads.py가 읽는다). F = 얼굴형, L = 빛깔과 그림, hair(h, R) = 머리털·수염·모자·장신구
  sex 밑바탕 · k 크기 · ys 옛 목을 자르는 높이(m) · body = 몸을 늘이고 줄임(드워프·하프링)"""
import math
import numpy as np
from heads import sm, stroke, blob, hexc, nrm, noise, MOUTH, NOSE

# ───────── 얼굴에 그리는 것
def scar(pts, w=.0022, c=(.80, .52, .48)):
    """흉터: 도드라진 옅은 살 + 붉은 테"""
    def f(p, C, X, Y, Z, fr, mix, mul): a = stroke(X, Y, pts, w * 2.0, .0011); C = mul(C, c, a * fr * .75); return mul(C, (1.16, 1.10, 1.08), stroke(X, Y, pts, w * .8, .0006) * fr)
    return f
def smudge(at, r, a=.45, c=(.42, .38, .38), seed=1):
    """검댕·돌가루"""
    def f(p, C, X, Y, Z, fr, mix, mul): return mul(C, c, np.clip(blob(X, Y, at, r) * 1.5 - .35 + .22 * noise(X.shape, 5, seed), 0, 1) * a * fr)
    return f
def shimmer(c, a=.55):
    """물빛 비늘: 눈 밑과 관자놀이에 반짝이는 작은 점들"""
    def f(p, C, X, Y, Z, fr, mix, mul):
        r = np.random.default_rng(8); q = np.zeros(X.shape); ax = np.abs(X)
        for i in range(40): t = r.uniform(0, 1); cx, cy = .030 + .040 * t + r.normal(0, .002), .028 + .030 * t ** 2 + r.normal(0, .0035); s = r.uniform(.0007, .0017); q = np.maximum(q, (1 - sm(s * .7, s, np.hypot((ax - cx), (Y - cy) * .8))) * r.uniform(.4, 1))
        return mix(C, hexc(c) * 1.15, q * a * fr)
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
def goggles(h, y=.128, c='brass', strap='strap', lens='lens'):
    h.ring((0, y, -.006), (0, 1, .10), .1075, .0052, c=strap, kind='hide', flat=2.0, sq=1.13, n=26, m=5)
    for s in (-1, 1): q = np.array([s * .030, y + .006, .1105]); ax = nrm(np.array([s * .22, .16, 1.])); h.ring(q, ax, .0215, .0052, c=c, kind='metal', flat=1.9, n=16); h.ball(q + ax * .002, (.019, .019, .007), lens, 'metal', n=12, m=6)
    h.tube([(-.010, y + .006, .117), (0, y + .009, .120), (.010, y + .006, .117)], .0034, c, n=5)
def specs(h, c='gold', r=.0225):
    ex, ey = h.b.eye['l'][0], h.b.eye['l'][1] - .003
    for s in (-1, 1): h.ring((s * ex, ey, .1075), (s * .16, .03, 1), r, .00095, c=c, kind='metal', n=22, m=4); h.tube([(s * (ex + r * .98), ey + .004, .1035), (s * .078, ey + .005, .070), (s * .0925, ey + .003, .010)], .0010, c, n=6, m=4)
    h.tube([(-(ex - r) - .0005, ey + .003, .1110), (0, ey + .0065, .1145), (ex - r + .0005, ey + .003, .1110)], .0010, c, n=6, m=4)
def beast(h, kind='cat', c='hair', inner='inner'):
    """귀: 'cat' = VRoid의 고양이 귀, 'bear' = 둥근 곰 귀"""
    if kind == 'cat': h.take('HairSample_Female', keep=lambda P, q: q['i'] < 6, c=lambda i, q: c if i in (0, 1) else inner)
    else:
        for s in (-1, 1): a = s * .62; R = np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]]); q = np.array([s * .088, .205, -.004]); h.ball(q, (.040, .043, .019), c, n=16, m=10, rot=R)['head'] = 1; h.ball(q + [s * .001, -.002, .010], (.026, .028, .013), inner, n=14, m=8, rot=R)['head'] = 1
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

def point(a=.75):
    """줄을 성기게 한 다발은 끝이 뭉툭하게 잘려 보인다: 줄마다 가운데로 모아 뾰족하게"""
    def f(P, v): r = np.unique(np.round(v * 80), return_inverse=True)[1].reshape(-1); n = np.bincount(r); c = np.stack([np.bincount(r, P[:, i]) / n for i in range(3)], 1)[r]; return P + (c - P) * (sm(a, 1, v) * .94)[:, None]
    return f

def tail(h, pts, w=.015, m=9, wide=.028, th=.5, n=13, seed=3, c='hair'):
    """묶은 자리에서 흘러내리는 꽁지: 넓은 다발 몇이 부채처럼 겹친다"""
    p = np.asarray(pts, float); r = np.random.default_rng(seed); s = sm(0, .5, np.linspace(0, 1, len(p)))
    for i in range(m): a = (i / (m - 1) * 2 - 1) + r.normal(0, .08); b = (-1 if i % 2 else 1) * r.uniform(.4, 1); q = p.copy(); q[-1] = p[-2] + (p[-1] - p[-2]) * r.uniform(.55, 1.15) * (1 - .35 * abs(a)); h.lock(list(q + np.stack([a * wide * (.22 + .78 * s), 0 * s, b * wide * .30 * (.4 + .6 * s)], 1)), w * r.uniform(.85, 1.1), th=th, n=n, m=6, c=c, up=(a * .5, .1, -1), root=.5)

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
    """촌장 오스윈: 뒤로 빗어 어깨까지 내린 흰머리, 금 고리로 묶은 긴 수염, 이마의 금테"""
    under(h); h.take('HairSample_Male', keep=rng((40, 66))); h.swept((0, .060, -.112), m=22, w=.0205, lift=.015, dense=1.35, rng=(0, .80), jit=.007); tail(h, [(0, .060, -.112), (0, .036, -.144), (0, -.030, -.158), (0, -.105, -.150), (0, -.170, -.128)], w=.0175, m=9, wide=.036); h.ring((0, .052, -.124), (0, -.45, -.89), .0190, .0055, c='gold', kind='metal', flat=1.5); h.fringe(m=34, rng=(0, .60))
    for s in (-1, 1): [h.lock([h.skull((s * .62, .50, .52 - .12 * i), .012), h.skull((s * .92, .10, .36 - .22 * i), .016), (s * (.098 + .004 * i), .030, .034 - .022 * i), (s * (.095 + .005 * i), -.040, .040 - .024 * i), (s * .082, -.105 - .012 * i, .050 - .02 * i)], .0125, th=.45, n=12, root=.4) for i in range(3)]
    h.beard(L=.215, n=11, rows=3, w=.0155, tuck=.72, fwd=.010, up=.012); h.stache(L=.078, drop=.034, w=.0110); h.brows(w=.0068, L=.046, drop=.007); h.ring((0, -.190, .094), (0, 1, -.05), .0200, .0050, c='gold', kind='metal', flat=1.6)
    h.circlet(y=.136, a=1.22, lift=.0045); h.ball(h.skull([0, .43, 1.], .0065), (.0062, .0078, .0045), 'gem', 'metal', n=8, m=6)
def h_beom(h, R):
    """드워프 브람: 쇠빛 머리를 뒤로 묶고, 구리 고리를 끼운 두 갈래 땋은 수염, 이마의 광부 안경"""
    under(h); h.take('HairSample_Male', keep=rng((40, 66))); h.swept((0, .090, -.122), m=20, w=.020, lift=.014, dense=1.3, rng=(0, .85), jit=.005); tail(h, [(0, .090, -.122), (0, .078, -.154), (0, .026, -.176), (0, -.038, -.168)], w=.0150, m=8, wide=.026, n=11); h.ring((0, .086, -.134), (0, -.30, -.95), .0175, .0060, c='strap', flat=1.5); h.fringe(m=30, rng=(0, .60)); h.beard(L=.105, n=13, rows=3, w=.0170, tuck=.35, out=.014, up=.022, wide=1.02); h.stache(L=.072, drop=.026, w=.0135, out=.009); h.brows(w=.0085, L=.045, lift=.006, drop=.002)
    for s in (-1, 1): braid(h, [(s * .026, -.085, .108), (s * .036, -.130, .118), (s * .040, -.185, .112)], .0150, c='beard', turns=4, tie='copper', tail=.030); h.ring((s * .0385, -.158, .116), (0, 1, 0), .0150, .0042, c='copper', kind='metal', flat=1.8)
    goggles(h)
def h_nuri(h, R):
    """하프링 핀: 곱슬거리는 밤빛 머리, 말아 올린 콧수염, 깃털 모자"""
    under(h); h.take('HairSample_Male', keep=rng((39, 66)), move=lambda P, v: P + np.stack([.006 * np.sin(P[:, 1] * 170 + P[:, 2] * 60) * v, 0 * v, .006 * np.cos(P[:, 1] * 160) * v], 1)); r = np.random.default_rng(6)
    for i in range(34):
        a = (i / 33 * 2 - 1) * 2.7; f = abs(a) < .95; y = r.uniform(.112, .124) if f else r.uniform(.050, .112); d = np.array([math.sin(a), 0, math.cos(a)]); p0 = h.skull(d + [0, .70, 0], .010); p1 = h.skull(d + [0, (y - .09) * 9, 0], .016 if f else .022); t = np.cross(d, [0, 1, 0]) * r.choice([-1, 1]); l = .012 if f else r.uniform(.026, .040); h.lock([p0, p1, p1 + [0, -l, 0] + d * .006 + t * .008, p1 + [0, -l * 1.35, 0] + t * .018 - d * .002, p1 + [0, -l * 1.0, 0] + t * .026 + d * .004], .0105 if f else .0140, th=.6, n=12, m=6, root=.5)
    at, ax = (0, .148, -.004), (.10, 1, -.06); h.tuckin(at, ax, .119); bycocket(h, at=at); h.stache(L=.058, drop=-.004, w=.0062, curl=.010, n=2, out=.005); h.lock([h.on(0, -.024, -.002)[0], h.on(0, -.031, .009)[0], h.on(0, -.036, .010)[0] + [0, -.004, .002], h.on(0, -.038, .006)[0] + [0, -.022, .004]], .0115, th=.75, n=8, m=6, c='beard', up=(0, 0, 1), root=.6)
def h_haemi(h, R):
    """여관 주인 헤이젤: 가르마를 탄 앞머리, 느슨하게 틀어 올린 머리, 풀빛 머릿수건"""
    under(h, 'f'); h.swept((0, .100, -.118), m=22, w=.020, lift=.012, jit=.005, rng=(.10, 1)); bun(h, (0, .100, -.150), .043); h.curtain(part=(.020, .196, .050), n=7, y1=(.028, -.012), w=.0165); h.kerchief(f0=.92, f1=2.60, wide=1.30, lift=.030)
    for s in (-1, 1): h.lock([(s * .066, .118, .042), (s * .084, .070, .046), (s * .094, .018, .046), (s * .090, -.030, .046), (s * .084, -.064, .038)], .0085, th=.5, n=11, m=5, tip=.04, b=1.15); h.lock([(s * .010, .058, -.128), (s * .026, .030, -.142), (s * .034, -.012, -.140)], .013, th=.25, n=7, m=5, c='scarf', tip=.4)
def h_dodam(h, R):
    """대장장이 브리타: 높이 묶은 불꽃 같은 붉은 머리, 청록 머리띠"""
    under(h, 'f'); h.swept((0, .190, -.088), m=8, w=.020, lift=.005, jit=.003, rng=(.12, .40), rows=1, sink=.004); h.swept((0, .190, -.088), m=20, w=.020, lift=.014, jit=.005, rng=(.42, 1), sink=.003); h.take('HairSample_Female', keep=rng((6, 8), (10, 13), (14, 17))); r = np.random.default_rng(5)
    for i in range(15): a, b, e = r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(.75, 1.12); h.lock([(a * .012, .195 + b * .010, -.092), (a * .034, .235 + b * .012, -.135), (a * .062, .190 + b * .022, -.200 - .015 * b), (a * .072, .085 * (2 - e) + b * .02, -.222), (a * .050 + .01, -.030 * e, -.205 - .02 * b), (a * .040, -.090 * e, -.180)], .0185, th=.5, n=13, m=6)
    for a, b, w in ((.026, .050, .0135), (.040, .062, .0115)): h.lock([h.skull((a, .100, .046), .010), h.skull((a + .008, .082, .074), .015), h.skull((b, .052, .092), .016), h.skull((b + .006, .024, .098), .012), h.skull((b + .008, .004, .098), .008)], w, th=.42, n=11, m=6)      # 앞머리 사이로 속머리와 이마가 들여다보이던 자리
    h.ring((0, .196, -.098), (0, .75, -.66), .0190, .0070, c='band', flat=1.5); h.kerchief(c='band', lift=.031, f0=1.06, f1=1.34, wide=1.36)
def h_hansol(h, R):
    """곰 수인 비요른: 헝클어진 갈기 머리, 둥근 곰 귀, 얼굴을 두른 짧은 수염"""
    def mane(P, v):
        e = P[v.argmax()]; front = e[2] > .035 and abs(e[0]) < .10; return P + np.stack([.010 * v * np.sign(P[:, 0]) + (.016 * np.sign(e[0] + .012) * v ** 2 if front else 0), (.030 * v ** 2 if front else -.018 * v), .010 * v * (P[:, 2] < 0) * -1], 1)
    h.take('Sakurada_Fumiriya', keep=rng((0, 58), (75, 82)), thin=2, move=mane); under(h); h.beard(L=.062, n=15, rows=4, w=.0150, tuck=.10, out=.014, up=.038, wide=1.05, th=.7); h.stache(L=.050, drop=.024, w=.0120, out=.008); h.brows(w=.0085, L=.046, lift=.005, drop=.004); beast(h, 'bear')
def h_dolmi(h, R):
    """드워프 석공 돌프: 뒤로 넘긴 짙은 머리, 가슴을 덮는 네모난 수염, 가죽 이마띠"""
    under(h); h.take('HairSample_Male', keep=rng((40, 66))); h.swept((0, .150, -.112), m=18, w=.021, lift=.016, rng=(0, .50), jit=.007, sink=.004); bun(h, (0, .150, -.132), .036); h.fringe(m=28, rng=(0, .48)); h.beard(L=.140, n=15, rows=4, w=.0185, tuck=-.12, out=.015, up=.030, wide=1.0, th=.65); h.stache(L=.066, drop=.034, w=.0150, out=.011, n=3); h.brows(w=.0095, L=.044, lift=.007, drop=-.002); h.turn([(.1030, -.001), (.1058, .007), (.1058, .018), (.1020, .026)], 'strap', 'hide', at=(0, .119, -.004), tilt=(-.10, 0), sq=(1, 1.10), n=30); h.ring((0, -.120, .112), (0, 1, 0), .0320, .0050, c='iron', kind='metal', flat=2.2, sq=.55)
def h_bori(h, R):
    """고양이 귀 아이 피프: 보송보송한 단발, 끝이 흰 귀와 꼬리"""
    h.take('AvatarSample_F', keep=rng((0, 51), (53, 63))); under(h, 'f'); beast(h, 'cat')
    y = R.get('tail', .60); q = h.tube([(0, y, -.085), (.022, y - .035, -.165), (.075, y - .005, -.245), (.120, y + .110, -.275), (.110, y + .225, -.255), (.062, y + .300, -.250)], [.013, .0185, .0205, .0215, .0225, .0225, .0205, .0150, .0015], 'hair', 'hair', n=30, m=11); q['bone'] = 'pelvis'
    v = q['uv'][:, 1]; q['uv'][:, 1] = .08 + .30 * v + .62 * np.clip((v - .62) / .20, 0, 1) ** 2 * (3 - 2 * np.clip((v - .62) / .20, 0, 1))      # 끝자락만 희다
def h_garam(h, R):
    """엘프 서기 세리안: 가운데서 갈라 허리까지 내린 백금빛 머리, 가는 금테 안경"""
    h.take('Sendagaya_Shino', keep=rng((19, 42))); under(h, 'f'); h.take('AvatarSample_G', keep=rng((11, 13))); h.take('AvatarSample_G', keep=rng((14, 14)), move=lambda P, v: P + np.stack([-.007 * sm(.25, .7, v), 0 * v, -.004 * sm(.25, .7, v)], 1)); h.take('AvatarSample_D_Darkness', keep=rng((25, 25), (27, 28), (31, 33), (37, 39), (44, 44)), thin=5, move=point()); h.take('AvatarSample_F', keep=rng((27, 29), (33, 34), (36, 45), (53, 58))); specs(h)
def h_f2(h, R):
    """숲 마녀 아이다: 어깨로 내린 은빛 땋은 머리, 약초를 꽂은 뾰족 모자"""
    under(h, 'f'); h.swept((.050, .000, -.085), m=22, w=.020, lift=.012, jit=.005, rng=(.14, 1)); h.curtain(part=(-.012, .188, .056), n=6, y1=(.020, -.020), w=.0160); at, ax = (0, .146, -.006), (.06, 1, -.10); h.tuckin(at, ax, .120); braid(h, [(.052, .000, -.085), (.092, -.045, -.050), (.104, -.095, .020), (.092, -.155, .078), (.080, -.225, .098)], .0215, turns=8, tie='band', tail=.05); witch(h, at=at)
    for i, (x, z) in enumerate(((.100, .078), (.110, .060), (.092, .092))): h.lock([(x, .160, z), (x + .012, .185, z + .010), (x + .022 + .008 * i, .215 - .01 * i, z + .004)], .0075, th=.25, n=7, m=5, c='herb', up=(.6, 0, .8), root=.3); h.ball((x + .010, .174 + .004 * i, z + .016), .0070, 'berry', n=8, m=6)
def h_m1(h, R):
    """농부 테오: 볕에 그을린 갈색 머리, 밀짚모자"""
    h.take('HairSample_Male', keep=lambda P, q: not 23 <= q['i'] <= 38, move=lambda P, v: P + np.stack([.004 * np.sin(P[:, 1] * 160) * v, 0 * v, .004 * np.cos(P[:, 1] * 150) * v], 1)); at, ax = (0, .152, -.006), (.03, 1, -.14); h.tuckin(at, ax, .120, brim=.092); straw(h, at=at, tilt=(-.14, .03))
def h_f1(h, R):
    """물의 요정 네리아: 물결치며 내려가는 청록 머리, 지느러미 귀, 진주 핀"""
    wave = lambda P, v: P + np.stack([.010 * np.sin(P[:, 1] * 46 + P[:, 2] * 20) * sm(.3, .9, v), 0 * v, .008 * np.cos(P[:, 1] * 40 + P[:, 0] * 30) * sm(.3, .9, v)], 1)
    h.take('Sendagaya_Shino', keep=rng((12, 42)), move=wave); under(h, 'f'); h.take('AvatarSample_F', keep=rng((22, 50), (53, 58)))
    for s in (-1, 1): [h.lock([(s * .086, .052 - .012 * i, .000), (s * (.112 + .004 * (2 - i)), .070 - .026 * i, -.012), (s * (.158 - .012 * i), .098 - .050 * i, -.034)], .0125, th=.14, n=8, m=6, c='fin', up=(0, .25, 1), root=.5, power=1.3) for i in range(3)]; h.S[-1]['head'] = h.S[-2]['head'] = h.S[-3]['head'] = 1
    pin = [h.top((.80, .34 - .135 * i, .56 - .05 * i), .0015) for i in range(3)]; [h.ball(p, .0074 - .0010 * i, 'pearl', 'metal', n=12, m=8) for i, p in enumerate(pin)]
def h_m2(h, R):
    """창지기 콘라드: 짧은 모랫빛 머리, 넓은 챙 쇠모자"""
    h.take('HairSample_Male', keep=lambda P, q: not 23 <= q['i'] <= 38); at, ax = (0, .136, -.002), (0, 1, -.05); h.tuckin(at, ax, .124); kettle(h, at=at); [h.tube([(s * .108, .118, .020), (s * .096, .040, .030), (s * .060, -.028, .052), (0, -.058, .076)], .0040, 'strap', 'hide', n=12, m=5) for s in (-1, 1)]

CAST = {
    'hero': dict(sex='m', k=1.06, ys=1.468, F=dict(eye=(.90, .80), eyeat=(0, .001), iris=.86, jaw=.075, chin=(.002, .16, .0065), nose=(.0065, .42, .0005, .0020), ridge=.004, tilt=-.01), hair=h_hero,
        L=dict(skin='#f2ccae', hair='#604430', tip='#775740', line='#463225', lashes=.45, lip=('#c07a68', .22), iris=dict(top='#33261b', mid='#5f472f', low='#8a6c49', ring='#1f1610', calm=1), brow=dict(w=(.0050, .0060, .0016)))),
    'maro': dict(sex='m', k=1.05, ys=1.312, F=dict(eye=(.88, .74), eyeat=(0, .001), iris=.86, tilt=-.06, jaw=.03, nose=(.006, .30, 0, .002), ridge=.004, cheek=.002, ear=(1.12, None)), hair=h_maro,
        L=dict(skin='#f0cbb0', hair='#e9e6df', root='#b9b6b8', tip='#fffdf6', age=.95, blush=.20, lashes=.35, dyes=dict(beard=('#ebe8e1', '#c2bfc0', '#fffef8'), brow='#f1eee8', under=('#b8b5b6', '#a09da0', '#c8c5c6'), gold='#e2b04a', gem='#3fa77c'), iris=dict(top='#2c3e50', mid='#54788c', low='#a9d2da', ring='#182430'), browc='#d8d5d0')),
    'beom': dict(sex='m', k=1.13, ys=1.176, body=(1.10, .80, 1.12), F=dict(eye=(.84, .70), eyeat=(-.001, .001), iris=.84, tilt=.02, jaw=.12, chin=(-.004, .16, .002), nose=(.010, .62, -.001, .0045), ridge=.006, cheek=.005, jowl=.004, w=.05, ear=(1.18, None)), hair=h_beom,
        L=dict(skin='#d9a27c', hair='#83878f', root='#565a62', tip='#a9adb3', age=.85, blush=.34, lashes=.3, dyes=dict(beard=('#8b8f96', '#5e626a', '#b4b8bc'), brow='#7c8088', under='#5a5e66', copper='#c8763e', brass='#c99a45', strap='#5b3a24', lens='#4e8f98'), iris=dict(top='#4a3010', mid='#8a6224', low='#e0b25a', ring='#241606'), marks=[scar([(-.040, .100), (-.048, .078), (-.054, .052), (-.056, .030)])])),
    'nuri': dict(sex='m', k=1.04, ys=1.042, body=(.86, .76, .88), fur=dict(col=(.85, .74, .58), top=.02), F=dict(eye=(1.0, .92), iris=.98, tilt=-.03, jaw=.10, chin=(-.007, .06, 0), nose=(.003, .30, .001, .0030), cheek=.006, jowl=.004, w=.04, ear=(1.12, 'nub')), hair=h_nuri,
        L=dict(skin='#f5cbac', hair='#7d3d22', tip='#a85c30', blush=.50, age=.18, dyes=dict(beard=('#7d3d22', '#5c2a16', '#a05428'), fur=('#f0cf92', '#cc9a58', '#fbe2ac'), hat='#2f7a4c', trim='#c89a3c', feather=('#d8452e', '#a82a1c', '#f4b04a'), under='#5a2a18'), iris=dict(top='#27421a', mid='#4f8a30', low='#c2e276', ring='#142408'))),
    'haemi': dict(sex='f', k=1.05, ys=1.304, F=dict(eye=(.94, .84), iris=.94, tilt=-.07, jaw=.04, chin=(-.002, .06, 0), cheek=.003, nose=(.001, .12, 0, .001), w=.02), hair=h_haemi,
        L=dict(skin='#f9d3b8', hair='#8c3f22', root='#64290f', tip='#b8643a', freckle=.75, blush=.36, age=.16, lip=('#cf625c', .42), dyes=dict(scarf='#4f8a5c', under='#5f2814'), iris=dict(top='#4a2410', mid='#8a4a20', low='#e59a54', ring='#241008'))),
    'dodam': dict(sex='f', k=1.06, ys=1.472, F=dict(eye=(.98, .86), iris=.94, tilt=.09, jaw=.08, chin=(.003, .10, .001), ridge=.002, nose=(.002, .12, 0, .001), cheek=.001), hair=h_dodam,
        L=dict(skin='#cf9168', hair='#a8301c', root='#6e160e', tip='#f0803a', blush=.20, lip=('#b4504a', .40), lashk=.35, dyes=dict(band='#2f7d84', under='#6a160e'), brow=dict(w=(.0044, .0052, .0014), y=(.0915, .1010, .0960)), iris=dict(top='#6a2808', mid='#c86a12', low='#ffd260', ring='#2c0f04'), marks=[smudge((.052, .012), (.013, .007), .5), smudge((-.018, .118), (.012, .006), .35, seed=3), scar([(-.052, .024), (-.040, .014)], .0018)])),
    'hansol': dict(sex='m', k=1.15, ys=1.752, fur=dict(col=(.81, .68, .48)), F=dict(eye=(.88, .76), iris=.88, tilt=-.04, jaw=.10, chin=(.002, .14, .002), nose=(.004, .40, 0, .0035), ridge=.005, cheek=.004, w=.03, ear=(.70, None)), hair=h_hansol,
        L=dict(skin='#e6b48e', hair='#8a4a1f', root='#5c2c10', tip='#c47a38', blush=.34, age=.22, lashes=.4, dyes=dict(beard=('#8a4a1f', '#5e2e12', '#bd7436'), brow='#6a3614', under='#54280e', inner='#e2b48a', fur=('#e6c184', '#b98a4e', '#f7dca4')), iris=dict(top='#2e3a10', mid='#5f7a24', low='#c6d870', ring='#161c06'))),
    'dolmi': dict(sex='m', k=1.13, ys=1.112, body=(1.12, .80, 1.12), F=dict(eye=(.82, .66), eyeat=(-.0005, 0), iris=.82, tilt=.06, jaw=.16, chin=(-.003, .22, .002), nose=(.009, .78, -.001, .0050), ridge=.008, cheek=.003, w=.06, ear=(1.14, None)), hair=h_dolmi,
        L=dict(skin='#b67e58', hair='#3f302a', root='#241a17', tip='#6a5246', age=.55, blush=.18, lashes=.3, dyes=dict(beard=('#493830', '#2a1f1b', '#7a6052'), brow='#32261f', under='#241a17', strap='#7a4a28', iron='#8d949c'), iris=dict(top='#24180e', mid='#4e3a24', low='#a5855a', ring='#120b06'), marks=[smudge((.046, .020), (.016, .010), .55, (1.25, 1.28, 1.32)), smudge((-.040, .106), (.018, .006), .5, (1.22, 1.25, 1.3), seed=2)])),
    'bori': dict(sex='f', k=1.0, ys=1.062, F=dict(eye=(1.12, 1.14), eyeat=(.001, -.004), iris=1.12, tilt=.06, chin=(-.007, -.04, 0), cheek=.003, jowl=.002, nose=(-.0035, -.10, -.001, 0), mouth=(-.08, .001), w=.02, ear=(.62, None)), hair=h_bori, tail=.63,
        L=dict(skin='#fbdac0', hair='#d98a34', root='#a85c1c', tip='#fff0d6', blush=.46, freckle=.30, dyes=dict(under='#a45a1e', inner=('#fff1dc', '#f3c8a2', '#fffaf0')), brow=dict(w=(.0030, .0034, .0009)), iris=dict(top='#0f4a3c', mid='#22976c', low='#a9f2a8', ring='#062a22', slit=True, pupil=.42))),
    'garam': dict(sex='m', k=1.03, ys=1.694, F=dict(eye=(1.02, .82), iris=.94, tilt=.10, jaw=-.05, chin=(.004, -.06, .001), nose=(.002, -.10, 0, 0), w=-.02, ear=(1.06, 'elf')), hair=h_garam,
        L=dict(skin='#fbe2d2', hair='#d9d2c0', root='#a59c94', tip='#f4efe2', line='#a69da6', blush=.08, lashk=.25, lash='#2a2430', dyes=dict(gold='#d9ac4e', under='#a89f98'), browc='#a89c8c', brow=dict(y=(.0815, .0895, .0850), w=(.0034, .0040, .0009)), iris=dict(top='#26305e', mid='#4a66a8', low='#a8d0f2', ring='#121834'))),
    'f2': dict(sex='f', k=1.05, ys=1.216, F=dict(eye=(.86, .70), iris=.84, tilt=-.08, jaw=.05, chin=(.001, .05, .003), nose=(.006, .26, -.001, .0022), cheek=.004, ear=(1.06, None)), hair=h_f2,
        L=dict(skin='#f0c9b0', hair='#cfcdd8', root='#9e9bab', tip='#f0eef4', age=.95, blush=.40, lashes=.5, lip=('#b8605c', .30), dyes=dict(hat='#5b3f78', band='#c79a3f', herb='#6a9a4a', berry='#c23a3a', under='#a5a2b0'), browc='#b4b1bd', iris=dict(top='#3c2450', mid='#76509a', low='#d2b0ec', ring='#1c1028'))),
    'm1': dict(sex='m', k=1.06, ys=1.612, F=dict(eye=(1.0, 1.0), iris=1.0, tilt=-.04, jaw=.05, chin=(0, .06, 0), nose=(.002, .22, 0, .0018), cheek=.002, w=.015), hair=h_m1,
        L=dict(skin='#dba27a', hair='#4a3022', root='#2c1b12', tip='#78523a', blush=.36, freckle=.60, dyes=dict(straw='#e3bd68', band='#a8432f', under='#2c1b12'), brow=dict(w=(.0050, .0056, .0014)), iris=dict(top='#2a1c0c', mid='#6a4a22', low='#d2a058', ring='#160d06'))),
    'f1': dict(sex='f', k=1.04, ys=1.392, F=dict(eye=(1.05, 1.06), iris=1.08, tilt=.03, chin=(.001, -.04, 0), nose=(-.001, -.06, 0, 0), ear=(.62, None)), hair=h_f1,
        L=dict(skin='#f6e4e2', hair='#2f7f92', root='#1a4a66', tip='#a2ecdc', blush=.16, lip=('#d77a8e', .40), lash='#142a38', lashlite='#2f7f92', dyes=dict(fin=('#7adbd6', '#4fb0c0', '#d6fff4'), pearl='#fff4ea', under='#1f5470'), browc='#2a6478', iris=dict(top='#0c4a68', mid='#1f9ab0', low='#b4fff0', ring='#06283a'), marks=[shimmer('#c8fff6')])),
    'm2': dict(sex='m', k=1.06, ys=1.664, F=dict(eye=(.94, .84), iris=.92, tilt=.03, jaw=.09, chin=(.003, .10, .002), nose=(.004, .16, 0, .001), ridge=.004, cheek=.001), hair=h_m2,
        L=dict(skin='#e9bd9a', hair='#a5814c', root='#74582e', tip='#cdaa70', stubble=.34, age=.12, blush=.12, lashes=.5, dyes=dict(steel='#8e99a6', brass='#cfa24c', strap='#5b3a24', under='#6e532c'), brow=dict(y=(.0800, .0880, .0815), w=(.0050, .0056, .0014)), iris=dict(top='#1c3a5a', mid='#3a76a4', low='#a8dcf2', ring='#0e2036'), marks=[scar([(.030, .034), (.044, .020), (.054, .002)])])),
}
CAST['hero_mosi'] = CAST['hero']      # 옷만 갈아입은 같은 사람
