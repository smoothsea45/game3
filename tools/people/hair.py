"""머리털·수염: 겹겹의 카드(가닥 그림)를 머리 겉을 따라 흘려 심는다. 그림은 모두가 나눠 쓰는 assets/people/hair.webp (직접 그림)."""
import math, numpy as np
from mathutils import Vector
import mh, skin

COLS = 8
def texture(path, W=2048, H=1024, Q=2):
    """머리채 그림 8칸 (R 가닥 밝기 · G 가닥 옆 기울기(법선) · B 가닥마다 다른 값(윤기 자리) · A 끝으로 갈수록 성겨지는 가닥)
    0~3 곧은 머리채, 4~5 물결, 6 짧고 거친 수염, 7 속눈썹(가는 가닥). 한 칸 폭 ≈ 2.4cm에 가닥 130올 안팎: 실제 머리털 굵기에 가깝다"""
    from PIL import Image
    rng = np.random.default_rng(5); cw, HH = W * Q // COLS, H * Q; out = np.zeros((HH, W * Q, 4), np.float32); out[..., 1] = .5; X = ((np.arange(cw) + .5) / cw)[None, :, None]
    def noise(x, f, seed): r = np.random.default_rng(seed).random(64); x = x * f; i = np.floor(x).astype(int); u = x - i; u = u * u * (3 - 2 * u); return r[i % 64] * (1 - u) + r[(i + 1) % 64] * u
    for c in range(COLS):
        lash = c == 7; n = 34 if lash else (150, 140, 155, 145, 150, 140, 105)[c]; k = 1 if lash else (6, 5, 7, 6, 5, 6, 7)[c]
        x0 = (np.arange(n) + .5) / n if lash else rng.random(n); mid = (np.arange(k) + .5 + rng.normal(size=k) * .22) / k; near = np.abs(mid[None] - x0[:, None]).argmin(1); Lk = rng.uniform(.80, .99, k)
        if lash: end = x0 + (rng.random(n) - .5) * .05; L = .50 + .46 * rng.random(n); hw = np.full(n, .0095); T0 = np.zeros(n); amp = 0; fr = 1
        else:
            conv = rng.uniform(.25, .85, n); end = x0 + (mid[near] - x0) * conv + rng.normal(size=n) * .018; L = np.clip(Lk[near] - np.abs(rng.normal(size=n)) * .13 - .10 * (np.abs(x0 - .5) * 2) ** 3, .42, .995); hw = rng.uniform(.0042, .0078, n) * (1.35 if c == 6 else 1); T0 = .20 * rng.random(n) ** 1.6 + .05 * (np.abs(x0 - .5) * 2) ** 2
            amp, fr = (.007, 1.1) if c < 4 else (.040, 2.4) if c < 6 else (.020, 1.5)
            fly = rng.random(n) < .07; end = np.where(fly, x0 + rng.normal(size=n) * .16, end); hw = np.where(fly, hw * .7, hw); L = np.where(fly, np.clip(L + .1, 0, .995), L)
        ph = (rng.random(k)[near] * 6.28 + rng.normal(size=n) * .30); br = rng.uniform(.50, 1.0, n) * rng.uniform(.80, 1.0, k)[near]; zz = rng.random(n); sp = np.clip(rng.random(k)[near] * .6 + rng.random(n) * .4, 0, 1); xs = X[0, :, 0]
        low = .40 + .22 * noise(xs, 9, c + 3) + .10 * noise(xs, 31, c + 40); hi = noise(xs, 37, c + 71); side = .455 - .05 * noise((np.arange(HH) + .5) / HH, 7, c + 11) - .03 * noise((np.arange(HH) + .5) / HH, 29, c + 23)
        for r0 in range(0, HH, 64):
            t = (np.arange(r0, min(HH, r0 + 64)) + .5) / HH; T = t[:, None, None]; cx = x0 + (end - x0) * T ** 1.5 + amp * np.sin(ph + T * fr * 6.28) * (.25 + .75 * T); w = hw * (1 - .72 * np.clip(T / L, 0, 1) ** (1.2 if lash else 3)) * np.clip((T - T0) / .03 + .3, .3, 1)
            u = (X - cx) / w; on = (np.abs(u) < 1) & (T < L) & (T > T0); h = np.where(on, np.sqrt(np.clip(1 - u * u, 0, 1)) * .30 + zz, -1); i = h.argmax(2); ok = h.max(2) > 0; g = np.take_along_axis(u, i[..., None], 2)[..., 0]
            q = out[r0:r0 + len(t), c * cw:(c + 1) * cw]; clump = .5 + .5 * np.cos((xs[None] - mid[near[i]]) * k * 3.0) if not lash else 1.
            lum = br[i] * (.66 + .34 * np.sqrt(np.clip(1 - g * g, 0, 1))) * (.74 + .26 * zz[i]) * (.80 + .20 * clump); body = np.zeros_like(ok) if lash else (t[:, None] > .150 + .07 * hi[None]) & (t[:, None] < low[None]) & (np.abs(xs[None] - .5) < side[r0:r0 + len(t), None])
            tilt = np.clip(g, -1, 1) * .16 + (0 if lash else np.clip((xs[None] - mid[near[i]]) * k, -1, 1) * .20)
            q[..., 0] = .13 if lash else np.where(ok, lum, .36); q[..., 1] = np.where(ok, .5 + tilt, .5); q[..., 2] = np.where(ok, sp[i], .5); q[..., 3] = np.where(ok | body, 1., 0.)
    # 알파가 0인 곳의 빛깔은 옆 가닥 빛깔로 메운다 (멀리서 어두운 테가 생기지 않게)
    im = [Image.fromarray((np.clip(out[..., k], 0, 1) * 255 + .5).astype('u1')).resize((W, H), Image.LANCZOS if k == 3 else Image.BOX) for k in range(4)]; Image.merge('RGBA', im).save(path, quality=82, alpha_quality=80, method=6, exact=True)

class Cards:
    def __init__(s, m, seed=1, tint=(.10, .07, .05)): s.tint = skin.lin(tint); s.m = m; s.V, s.N, s.UV, s.T, s.C = [], [], [], [], []; s.rng = np.random.default_rng(seed); s.tree = m.bvh(('body',))
    def strand(s, root, nrm, d, length, seg=5, lift=.006, grav=.35, sway=.06, r0=.35):
        p = Vector(root) + nrm * (.001 if r0 < .6 else lift * r0); d = d.normalized(); P = [p.copy()]; Ns = [nrm.copy()]
        for i in range(seg):
            t = (i + 1) / seg; d = (d + Vector((0, 0, -1)) * grav + Vector(s.rng.normal(size=3) * sway)).normalized(); p = p + d * (length / seg); q, n, _, dist = s.tree.find_nearest(p); sd = (p - q).dot(n) if q else 1; want = lift * (r0 + (1 - r0) * t)
            if q and sd < want and dist < .05: p = p + n * (want - sd)
            nn = n if q and dist < .06 else Ns[-1]; P.append(p.copy()); Ns.append((nn * .8 + Ns[-1] * .2).normalized())
        return P, Ns
    def card(s, P, Ns, width, col, taper=.55, twist=0.0, bulge=.25, root=.55, vary=.30):
        k0 = len(s.V); n = len(P); sh = 1 + vary * (s.rng.random() * 2 - 1); flip = s.rng.random() < .5
        for i, (p, nr) in enumerate(zip(P, Ns)):
            t = i / (n - 1); d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized(); side = d.cross(nr); side = side.normalized() if side.length > 1e-5 else Vector((1, 0, 0)); a = twist * t; side = side * math.cos(a) + nr * math.sin(a); w = width * (1 - (1 - taper) * t) / 2
            for e in (-1, 0, 1):
                s.V.append(p + side * w * e + nr * (0 if e else width * bulge * .5)); s.N.append((nr + side * e * .55).normalized()); u = (e + 1) / 2; u = 1 - u if flip else u; s.UV.append(((col + .03 + .94 * u) / COLS, 1 - t * .985 - .005)); s.C.append(sh * (root + (1.12 - root) * min(1, t * 1.6)))
        for i in range(n - 1):
            for e in (0, 1): a = k0 + i * 3 + e; s.T += [(a, a + 3, a + 4), (a, a + 4, a + 1)]
    def mesh(s, P, weigh=None, rigid='head', morphs=None):
        V = np.array([tuple(v) for v in s.V]); J = np.zeros((len(V), 4), int); W = np.zeros((len(V), 4)); W[:, 0] = 1; J[:, 0] = P.bi[rigid]
        if weigh is not None: W0 = weigh(V); J = np.argsort(-W0, 1)[:, :4]; W = np.take_along_axis(W0, J, 1); W /= W.sum(1, keepdims=True)
        T = np.array(s.T); lv = T.ravel(); uv = np.array(s.UV)[lv]; n = np.array([tuple(x) for x in s.N])[lv]; return {'v': V, 'tri': np.arange(len(lv)).reshape(-1, 3), 'uv': uv, 'n': n, 'J': J, 'W': W, 'vid': lv, 'root': np.array(s.R, int) if len(getattr(s, 'R', [])) == len(s.V) else np.full(len(s.V), -1), 'tint': np.asarray(s.tint, float)[None, :] * (np.array(s.C)[:, None] if len(s.C) == len(s.V) else np.ones((len(s.V), 1)))}

def scalp_points(m, n, fn, seed=2):
    """머리 겉에서 fn(점, 얼굴자 좌표)이 참인 곳을 고르게 뽑는다 → (점, 법선)"""
    rng = np.random.default_rng(seed); f = skin.face_marks(m.raw); e = f['eye']; F = [(q, g) for g, q, _ in m.F if g == 'body' and all(m.dom[i] in ('head', 'neck_01') for i in q)]; C = []; A = []
    for q, _ in F:
        a, b, c = (m.v[q[i]] for i in (0, 1, 2)); nr = np.cross(b - a, c - a); C.append(q); A.append(np.linalg.norm(nr))
    A = np.array(A); A /= A.sum(); out = []; tries = 0
    while len(out) < n and tries < 60:
        for i in rng.choice(len(C), n * 2, p=A):
            q = C[i]; u, v = rng.random(2); a, b, c, d = (m.v[q[k]] for k in (0, 1, 2, 3 if len(q) > 3 else 2)); p = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * u * v + d * (1 - u) * v; nr = np.cross(b - a, d - a) if len(q) > 3 else np.cross(b - a, c - a); nr /= np.linalg.norm(nr) + 1e-9; x = p[0] / f['kx']; y = float(np.interp(p[2], f['ys'], f['yc'])); z = (-p[1] - e[2]) / f['k']
            if fn(x, y, z): out.append((Vector(p), Vector(nr), (x, y, z)))
            if len(out) >= n: break
        tries += 1
    return out

def lashes(m, H):
    """속눈썹: 보조 면(helper)에 눈알에서 떨어진 만큼 그림의 뿌리→끝을 맞춘다"""
    f = skin.face_marks(m.raw); r0 = f['eyer']
    for s in 'lr':
        c = np.array(m.j[f'{s}-eye'])
        for k in (1, 2):
            fs = [q for g, q, _ in m.F if g == f'helper-{s}-eyelashes-{k}']; ids = sorted({i for q in fs for i in q}); d = {i: np.linalg.norm(m.v[i] - c) - r0 for i in ids}; lo, hi = min(d.values()), max(d.values()); k0 = len(H.V); at = {i: k0 + n for n, i in enumerate(ids)}
            for i in ids: a = math.atan2(m.v[i][2] - c[2], m.v[i][0] - c[0]); H.V.append(Vector(m.v[i])); H.N.append(Vector((0, -.6, .8 if k == 2 else -.2)).normalized()); H.UV.append(((7.03 + .94 * ((a / math.pi) % 1)) / COLS, 1 - (d[i] - lo) / (hi - lo) * .97 - .01))
            for q in fs: a = [at[i] for i in q]; H.T += [(a[0], a[1], a[2])] + ([(a[0], a[2], a[3])] if len(a) > 3 else [])

# ───────── 덩이 머리채: 가운데가 도톰한 다발을 결 따라 흘려 겹겹이 얹는다 (카드보다 단단하고 머리 같다)
E5 = (-1, -.55, 0, .55, 1)
class Tress(Cards):
    """merge()가 받는 꼴은 Cards와 같다. marks(점) → 얼굴자 (x, y, z)"""
    def __init__(s, m, seed=1, tint=(.10, .07, .05), solid=()):
        super().__init__(m, seed, tint); l = float(np.dot(np.asarray(s.tint, float)[:3], (.3, .59, .11))); s.tint = np.clip(np.asarray(s.tint, float) * (1.50 + 1.40 * math.exp(-l / .06)), 0, 1); f = skin.face_marks(m.raw); e = f['eye']; s.f = f; s.R = []      # R: 정점마다 뿌리의 몸 정점(표정 따라가기)
        s.mark = lambda p: (p[0] / f['kx'], float(np.interp(p[2], f['ys'], f['yc'])), (-p[1] - e[2]) / f['k']); s.solid = solid; s.cover = None; s.chin = m.j['mouth'].z - .06
    def near(s, p):
        """가장 가까운 겉(몸, 옷): (점, 법선, 부호 있는 거리)"""
        best = None
        for t in (s.tree, *s.solid):
            q, n, _, d = t.find_nearest(p)
            if q is None: continue
            sd = (p - q).dot(n)
            if best is None or sd < best[2]: best = (q, n, sd if d < .06 else d)
        return best
    def flow(s, root, nrm, dirfn, length, seg=7, lift=.010, r0=.35, grav=.25, stiff=.45, sway=.03, stop=None):
        """결(dirfn)을 따라 흐르다가 머리를 벗어나면 처진다. 겉에서 lift만큼 떠 있다"""
        p = Vector(root) + nrm * lift * r0; P, Ns = [p.copy()], [nrm.copy()]; g0 = Vector(dirfn(p, nrm, s.mark(p))); d = (g0 - nrm * g0.dot(nrm)).normalized(); w = Vector(s.rng.normal(size=3) * sway); h = length / seg
        for i in range(seg):
            t = (i + 1) / seg; q, n, sd = s.near(p); on = max(0, min(1, 1 - (sd - lift) / .03)); g = Vector(dirfn(p, n, s.mark(p))); g = g - n * g.dot(n) * on; g = g.normalized() if g.length > 1e-5 else d
            d = (d * stiff + g * (1 - stiff) * on + Vector((0, 0, -1)) * grav * (1.15 - on) + w * t).normalized(); p = p + d * h; q, n, sd = s.near(p); want = lift * (r0 + (1 - r0) * min(1, t * 2.2)) * (1 - .35 * t)
            if sd < want: p = p + n * (want - sd)
            elif sd < want + .02 and on > .2: p = p - n * (sd - want) * .5 * on
            hid = s.cover is not None and i > 0 and s.cover(p, n)
            if hid: p = p - n * max(0, sd - .003)
            P.append(p.copy()); Ns.append((n * (.75 * on + .15) + Ns[-1] * (1 - .75 * on)).normalized())
            if hid or (stop and stop(p, s.mark(p))) or (i > 1 and n.z > .55 and p.z < s.chin): break      # 어깨에 닿으면 거기서 끝난다
        return P, Ns
    def lock(s, P, Ns, width, thick, col, tip=.22, root=.62, belly=.28, twist=0.0, shade=1.0, dark=.55, vid=-1, E=E5, flip=False):
        n = len(P); k0 = len(s.V); sp = max(.38, min(1, sum((b - a).length for a, b in zip(P, P[1:])) / (width * 4.2)))      # 짧은 다발에는 그림의 끝쪽만 쓴다 (가닥이 눌려 뭉툭해지지 않게)
        for i, (p, nr) in enumerate(zip(P, Ns)):
            t = i / (n - 1); d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized(); side = d.cross(nr); side = side.normalized() if side.length > 1e-5 else Vector((1, 0, 0)); nr = side.cross(d).normalized(); a = twist * t; side, nr = side * math.cos(a) + nr * math.sin(a), nr * math.cos(a) - side * math.sin(a)
            b = min(1, t / belly); c = max(0, (t - belly) / (1 - belly)); w = width * ((root + (1 - root) * b * (2 - b)) if t < belly else 1 - (1 - tip) * c ** 1.7); h = thick * min(1, .35 + 2.6 * t) * (1 - .72 * c ** 1.6)
            for e in E: s.V.append(p + side * (w / 2 * e) + nr * h * (1 - e * e)); s.N.append((nr + side * (4 * e * h / w * .85)).normalized()); s.UV.append(((col + .015 + .97 * (e + 1) / 2) / COLS, 1 - ((1 - sp * t) if flip else (1 - sp + sp * t)) * .985 - .006)); s.C.append(shade * (dark + (1 - dark) * min(1, t * 3.2)) * (1 - .30 * e * e)); s.R.append(vid)
        for i in range(n - 1):
            for e in range(len(E) - 1): a = k0 + i * len(E) + e; s.T += [(a, a + len(E), a + len(E) + 1), (a, a + len(E) + 1, a + 1)]
    def roots(s, fn, gap, seed=5, dense=14):
        """겉에 고르게 흩은 뿌리 자리"""
        L = scalp_points(s.m, 2600, fn, seed); K = []
        for q in L:
            if all((q[0] - r[0]).length_squared > gap * gap for r in K): K.append(q)
        return K
    def col(s, wave): return int(s.rng.choice([4, 5] if wave else [0, 1, 2, 3]))

def hairline(line, side=.052, ear=-.012):
    """머리선: 이마 line, 관자놀이에서 내려와 귀 뒤로"""
    def fn(x, y, z):
        a = abs(x); y0 = line - .050 * max(0, min(1, (a - .040) / .026)) - .008 * max(0, min(1, (a - .014) / .03))
        if z < -.070: y0 = -.070 + .055 * max(0, min(1, (z + .105) / .035))      # 뒤통수: 목덜미까지
        return y > y0
    return fn

def crop(m, H, line=.060, gap=.0215, length=.105, g=(0, .85, -.55), spread=1.2, lift=.011, thick=.0048, width=.030, grav=.30, wave=False, part=None, below=None, layers=2, sway=.05, stiff=.42, seed=5, zone=None, vary=.35, curl=0.0, face=None, whorl=None):
    """머리 전체를 머리채로 덮는다. g = 빗은 쪽(고른 방향, 겉면에 눕힌다). part = 가르마 x 자리(양옆으로 가른다). below = 이보다 내려가면 멈춘다(바가지 머리)"""
    hl = zone or hairline(line); inside = hl if face is None else (lambda x, y, z: hl(x, y, z) and z < face)      # face: 모자 밑 앞머리는 심지 않는다 (이 깊이보다 뒤만)
    up = g[1] > .3
    def fn(p, n, k):
        x, y, z = k; s_ = 1 if x > (part or 0) else -1; q = Vector(g) + Vector((x * spread * 6, 0, 0))
        if g[1] > .3: q.z += 1.7 * max(0, min(1, (z + .085) / .06)) * max(0, min(1, (y - line + .045) / .03)); q.x *= 1 - .7 * max(0, min(1, (z + .085) / .06))      # 넘긴 머리: 앞머리선은 위로 섰다가 뒤로 눕는다
        if up and z < -.052 and y < .030: q = Vector((-s_ * .10, .30, 1.15))      # 올린 머리: 목덜미에서 위로 빗어 올린다
        if whorl is not None: d = Vector((p.x, p.y - m.j['head-2'].y - whorl, 0)); q = q + d * (1.5 * max(0, n.z) ** .7 / max(d.length, .004))      # 가마에서 사방으로
        if part is not None: q = q + Vector((s_ * .9 * max(0, min(1, (y - .01) / .05)), 0, 0))
        return q
    # 넘긴 머리: 숱 많은 다발은 머리선에서 조금 물러나 시작하고, 머리선에는 끝이 풀린 잔머리를 얹어 이마로 자연스레 사라진다
    off = lambda a, b=None: (lambda x, y, z: inside(x, y - a, z) and (b is None or not inside(x, y - b, z)))
    zones = [(inside, gap * (1 + .12 * (layers - 1 - k)), 0) for k in range(layers)] if not up else [(off(.012), gap * (1 + .12 * (layers - 1 - k)), 0) for k in range(layers)] + [(off(.003, .019), .0082, 1), (off(-.002, .010), .0060, 2)]
    for layer, (zn, gp, wisp) in enumerate(zones):
        R = sorted(H.roots(zn, gp, seed + layer), key=lambda q: (q[0].z + q[0].y * -.35 * (1 if up else 0)) * (1 if up else 1))
        for p, nr, k in R:
            L = length(k) if callable(length) else length; L *= (1, .85, .55)[wisp] * (1 - vary / 2 + vary * H.rng.random()); lf = lift * ((.55 + .45 * layer) if not wisp else (1.0, 1.25)[wisp - 1]) * (.8 + .5 * H.rng.random()); P, N = H.flow(p, nr, fn, L, 6, lf, .40, grav, stiff, sway, (lambda q, kk: below(kk)) if below else None)
            if len(P) < 3: continue
            K = [H.mark(q) for q in P]
            if up and any(t.ray_cast(q + n * .001, -n, .045)[0] is not None for q, n in zip(P, N) for t in getattr(H, 'caps', [])): continue      # 두건 겉으로 삐져나온 다발
            if up and any(q[2] > K[0][2] + .012 for q in K[1:]): continue      # 뒤로 넘긴 머리가 얼굴 앞으로 흘러내리지 않게
            if any(abs(a) > (.096 if b > -.07 else .125) for a, b, _ in K) or (H.cover and g[1] <= .32 and len(P) < 5): continue      # 귀·모자 챙에 밀려 옆으로 뻗친 다발은 버린다
            H.lock(P, N, width * (1, .56, .42)[wisp] * (.78 + .5 * H.rng.random()), thick * (1, .7, .4)[wisp] * (.75 + .6 * H.rng.random()), H.col(wave), flip=wisp == 2, dark=(.60 if up else .55, .66, .85)[wisp], root=(.34 if up else .26, .22, .70)[wisp], twist=float(H.rng.normal() * (.22 + curl)) * (.4 if up else 1), shade=(.80 if layer == 0 and layers > 1 else 1.0) * (.86 + .28 * H.rng.random()))

def whiskers(m, H, length=.040, chin=1.5, gap=.0072, lift=.0026, thick=.0014, width=.0115, cheek=-.050, low=-.128, wide=.068, wave=True, grav=.35, mous=.030, sway=.07, curl=.18):
    """수염 다발: 볼·턱선은 아래로, 턱 끝은 길게. 콧수염은 인중에서 양옆 아래로. 수염 덩어리(beardcap) 겉에 눕힌다. 뿌리의 몸 정점을 기억해 입이 움직이면 같이 움직인다"""
    from mathutils.kdtree import KDTree
    ids = [i for i in m.g['body'] if m.dom[i] in ('head', 'neck_01')]; kd = KDTree(len(ids)); [kd.insert(m.v[i], i) for i in ids]; kd.balance()
    top = lambda a: cheek - max(0, .034 - a) * .75 if a > .012 else -.0905
    def zone(x, y, z): a = abs(x); return z > -.068 and low < y < top(a) and a < wide and not (a < .026 and y > -.0885)
    fn = lambda p, n, k: Vector((-k[0] * 3.0, -.30, -1.0))
    cloth = getattr(H, 'cloth', []); by = lambda p: min([t.find_nearest(p)[3] or 9 for t in cloth] or [9]); under = lambda p, n: any(t.ray_cast(Vector(p) + Vector(n) * .001, Vector(n), .06)[0] is not None for t in cloth)
    for p, nr, (x, y, z) in sorted(H.roots(zone, gap, 7), key=lambda q: q[0].z):
        a = abs(x)
        if a > .024 and (under(p, nr) or by(Vector(p)) < .007): continue      # 깃에 덮인 자리에는 심지 않고, 옆 수염은 깃에 닿으면 끝난다 (옷 사이로 조각나 보이지 않게)
        stop = (lambda q, k: by(q) < .007) if a > .024 else None; c = max(0, 1 - a / .042); e = max(0, min(1, (top(a) - y) / .016)); b = max(0, min(1, (z + .068) / .030)); k = (.45 + .55 * e) * (.50 + .50 * b)      # 볼 위쪽·턱 뒤쪽 가장자리는 짧고 가늘게
        L = length * (.60 + (chin - .60) * c ** 1.2) * (.8 + .4 * H.rng.random()) * (.55 + .45 * k); P, N = H.flow(p, nr, fn, L, 4, lift * (.8 + .5 * H.rng.random()), .60, grav, .55, sway, stop); H.lock(P, N, width * k * (.8 + .5 * H.rng.random()), thick * k * (.8 + .5 * H.rng.random()), 6 if not wave else H.col(True), tip=.12, twist=float(H.rng.normal() * curl), shade=.92 + .22 * H.rng.random(), dark=.90, vid=kd.find(p)[1], E=(-1, 0, 1))
    if not mous: return
    f = H.f; n = 7
    for row in range(2):
        for i in range(n):
            for s_ in (1, -1):
                t = (i + .5) / n; x = s_ * (.0015 + .0185 * t) * f['kx']; y = float(np.interp(-.0535 - .0028 * row - .004 * t, f['yc'], f['ys'])); h = H.tree.ray_cast(Vector((x, -1, y)), Vector((0, 1, 0)))
                if h[0] is None: continue
                P, N = H.flow(h[0], h[1], lambda p, n_, k: Vector((s_ * (.55 + .5 * t), -.10, -.62 - .4 * t)), mous * (.70 + .55 * t) * (.85 + .3 * H.rng.random()), 5, .0042 * (1 + .5 * row), .35, .10, .5, .05); H.lock(P, N, .0085 * (.85 + .4 * H.rng.random()), .0020, 6 if not wave else H.col(True), tip=.16, shade=.84 + .26 * H.rng.random(), dark=.80, vid=kd.find(h[0])[1], E=(-1, 0, 1))

if __name__ == '__main__':
    import os; texture(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/people/hair.webp'))
