"""마을 사람 열한 명의 차림(만화풍). toonkit의 옷본 도구에 앞치마·털깃·투구 같은 것을 더해 한 사람씩 짓는다. CAST의 kit 이름 = 여기 함수 이름.
멀리서도 누군지 알아보게: 사람마다 큰 빛깔 하나 + 남과 다른 윤곽 하나 (밀짚모자·털조끼·깃 단 모자·투구…)"""
from toonkit import *
from toonkit import tint

KEEP = ('cape', 'fur', 'wrap', 'leaf', 'ends', 'cord', 'straw', 'feather', 'hat', 'ribbon', 'towel', 'shoulder0', 'shoulder1', 'shoulder2')       # 가려져도 빼지 않는 것
LOOSE = ('fur', 'wrap', 'leaf', 'ends', 'cord', 'straw', 'feather', 'ribbon', 'towel', 'shoulder0', 'shoulder1', 'shoulder2')      # 가리개로 치지 않는 것
Z = Vector((0, 0, 1))
fine = lambda s, a, b: a if s.draft else b
cream2 = (.98, .90, .70)

# ───────── 다듬기
def tuckskin(s, gap=.0045, deep=.013, reach=.018):
    """옷에 덮인 살은 옷 밑으로 넣는다 (목둘레·소매 끝에서 살이 천을 뚫고 나오지 않게). 옷 가장자리에서 멀어질수록 더 깊이 넣는다"""
    G = [p for p in s.parts if p.name in ('tunic', 'vest', 'cape', 'smock', 'cuff', 'boots', 'hose', 'towel', 'hat')]; T = [treeof(o) for p in G for o in (p.lo, p.hi)]; E = []
    for p in G:
        if p.name in ('hat', 'cuff', 'towel'): continue
        bm = bmesh.new(); bm.from_mesh(p.lo.data); E += [tuple(v.co) for v in bm.verts if v.is_boundary]; bm.free()
    E = cKDTree(np.array(E)) if E else None
    for p in s.parts:
        if p.name not in ('head', 'hands'): continue
        for o in (p.lo, p.hi):
            o.data.update(); mv = []; co = np.array([tuple(v.co) for v in o.data.vertices]); far = E.query(co)[0] if E else np.zeros(len(co)); G_ = gap + (deep - gap) * toon.sm(.012, .050, far)
            for v, g0 in zip(o.data.vertices, G_.tolist()):
                if p.name == 'head' and v.co.z > s.m.j['neck'].z + .07 and not hasattr(s, 'hatT'): continue
                n = v.normal; g0 = gap if p.name == 'head' and v.co.z > s.m.j['neck'].z + .07 else g0; g = [reach - h[3] for h in (t.ray_cast(v.co + n * reach, -n, reach + .020) for t in T) if h[0]]
                if g and min(g) < g0: mv.append((v, n * (min(g) - g0)))
            for v, d in mv: v.co += d
            o.data.update()
def even(o, n=8, sel=lambda c: True, k=1):
    """울퉁불퉁한 옷 가장자리를 고른 곡선으로 (고리마다 따로, 안쪽 몇 줄도 따라온다)"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); mv = {}
    for L in loops_of(bm):
        P = np.array([tuple(v.co) for v in L]); on = np.array([bool(sel(v.co)) for v in L])
        if not on.any(): continue
        l = np.linalg.norm(P - np.roll(P, 1, 0), axis=1).mean(); it = int(max(4, n * (.012 / max(l, 1e-4)) ** 2 * 3)); Q = P.copy()
        for i in range(min(it, 600)): Q = Q * .5 + (np.roll(Q, 1, 0) + np.roll(Q, -1, 0)) * .25; Q = Q if i % 2 else Q + (Q - (np.roll(Q, 1, 0) + np.roll(Q, -1, 0)) * .5) * .49
        for v, a, b, q in zip(L, P, Q, on):
            if q: mv[v] = Vector(b - a)
    done = dict(mv); ring = dict(mv)
    for f in (.7, .45, .25, .1):
        nx = {}
        for v, d in ring.items():
            for e in v.link_edges:
                w = e.other_vert(v)
                if w not in done: nx.setdefault(w, []).append(d)
        nx = {w: sum(ds, Vector()) / len(ds) for w, ds in nx.items()}; [done.__setitem__(w, d * f) for w, d in nx.items()]; ring = nx
    for v, d in done.items(): v.co += d
    bm.to_mesh(o.data); bm.free(); o.data.update()
def outside(s, o, under, gap=.005, it=8, far=.070, cap=.055, arms=False, above=None):
    """겉옷이 속옷에 묻힌 자리를 겉 방향으로 밀어 낸다 (어깨처럼 둘레로는 잴 수 없는 데). above = 이보다 높은 데(어깨)는 소매까지 넣고 잰다.
    미는 쪽은 둘레 5cm쯤의 법선을 고른 것: 말려든 가장자리의 법선은 옆을 보아, 그대로 쓰면 귀퉁이가 뿔처럼 튀어 나간다"""
    T = [treeof(u) if arms else trunk(s, u) for u in under]; T_ = [treeof(u) for u in under] if above else T; me = o.data; me.update(); n = len(me.vertices); need = np.zeros(n); E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); deg = np.bincount(E.ravel(), minlength=n).clip(1)
    co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); D = np.empty(n * 3); me.vertices.foreach_get('normal', D); D = D.reshape(-1, 3); L = float(np.median(np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1)))
    for _ in range(int(np.clip((.050 / max(L, 1e-3)) ** 2, 4, 60))): a = np.zeros((n, 3)); np.add.at(a, E[:, 0], D[E[:, 1]]); np.add.at(a, E[:, 1], D[E[:, 0]]); D = D * .5 + a / deg[:, None] * .5
    N = [Vector(x).normalized() for x in D]
    for i, v in enumerate(me.vertices):
        g = [far - h[3] for h in (t.ray_cast(v.co + N[i] * far, -N[i], far + .02) for t in (T_ if above and v.co.z > above else T)) if h[0]]; need[i] = min(cap, max([x + gap for x in g] + [0]))
    add = need.copy()
    for _ in range(it): a = np.zeros(n); np.add.at(a, E[:, 0], add[E[:, 1]]); np.add.at(a, E[:, 1], add[E[:, 0]]); add = np.maximum(need, a / deg)
    for i, v in enumerate(me.vertices): v.co += N[i] * float(add[i])
    me.update()
def noedge(o, sel):
    """이 자리의 가장자리에는 단(빛깔 띠)을 두지 않는다"""
    at = o.data.attributes.get('edge'); v = np.empty(len(o.data.vertices), np.float32); at.data.foreach_get('value', v); v[[bool(sel(q.co)) for q in o.data.vertices]] = 1; at.data.foreach_set('value', v)
def cutaway(p, keep):
    """옷 조각에서 keep(가운데)인 면만 남긴다"""
    for o in (p.lo, p.hi): bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.update()
def onarm(m, t=.35):
    J = {sd: arm(m, sd) for sd in (1, -1)}
    def f(c): a, e, w = J[1 if c.x > 0 else -1]; d = e - a; k = (c - a).dot(d) / d.length_squared; return k > t and (min(((c - p - q * min(1, max(0, (c - p).dot(q) / q.length_squared))).length for p, q in ((a, d), (e, w - e))))) < .13
    return f
def chainto(s, objs, hem):
    """자락 뼈를 웃옷 자락보다 긴 앞치마 끝까지 잇는다 (무릎이 앞치마를 뚫지 않게)"""
    lo = objs[0]; top = lo['hip'] + .02; h0 = lo['hem'] + .015; n = 3; N = B.NSK; s.sk = (top, hem, n); zs = [top - (top - hem) * x for x in (np.arange(n) / n * .96 + .03)] + [hem]; R = [ring_at([lo], max(z, h0), N, .6)[0] for z in zs]; s.chains = [[Vector((R[k][i].x, R[k][i].y, z)) for k, z in enumerate(zs)] for i in range(N)]
def smoothhole(o, sel, it=14, wide=.075):
    """고른 가장자리(진동)를 매끈하게: 둘레는 둘레끼리, 안쪽 wide(m)는 이웃끼리 고른다 (겨드랑이에서 밀리고 접힌 자리가 톱니나 구김으로 남지 않게). 다른 가장자리(앞섶·목둘레·단)는 건드리지 않는다"""
    bm = bmesh.new(); bm.from_mesh(o.data); LL = loops_of(bm); edge = {v for L in LL for v in L}
    for L in LL:
        if not sel(sum((v.co for v in L), Vector()) / len(L)): continue
        n = len(L); gap = max(.003, sum((L[i].co - L[i - 1].co).length for i in range(n)) / n); k = max(it, int(it * (.018 / gap) ** 1.3)); far = lambda v: min((v.co - w.co).length for w in L)
        for _ in range(k): q = [v.co.copy() for v in L]; [setattr(v, 'co', q[i] * .4 + (q[i - 1] + q[(i + 1) % n]) * .3) for i, v in enumerate(L)]
        ring, seen, R = set(L), set(L) | edge, []
        while ring: ring = {e.other_vert(v) for v in ring for e in v.link_edges} - seen; seen |= ring; d = {v: far(v) for v in ring}; ring = {v for v in ring if d[v] < wide}; R += [(v, .8 * (1 - (d[v] / wide) ** 2), [e.other_vert(v) for e in v.link_edges]) for v in ring]
        for _ in range(min(110, max(it, int(it * .6 * (.018 / gap) ** 2)))): q = [sum((x.co for x in N), Vector()) / len(N) for v, w, N in R]; [setattr(v, 'co', v.co.lerp(c, w)) for (v, w, N), c in zip(R, q)]
    bm.to_mesh(o.data); bm.free(); o.data.update()
def snaprim(lo, hi, sel):
    """성긴 옷의 진동을 고운 옷의 진동 선에 꼭 맞춘다 (모자라면 구울 때 가려져 어두워진 소매가 드러난다)"""
    bm = bmesh.new(); bm.from_mesh(hi.data); H = [[v.co.copy() for v in L] for L in loops_of(bm)]; bm.free(); H = [L for L in H if sel(sum(L, Vector()) / len(L))]; bm = bmesh.new(); bm.from_mesh(lo.data)
    for L in loops_of(bm):
        c = sum((v.co for v in L), Vector()) / len(L)
        if not sel(c) or not H: continue
        P = min(H, key=lambda q: (sum(q, Vector()) / len(q) - c).length); n = len(P)
        for v in L: v.co = min(((lambda a, b: a.lerp(b, min(1, max(0, (v.co - a).dot(b - a) / max(1e-12, (b - a).length_squared)))))(P[i - 1], P[i]) for i in range(n)), key=lambda q: (q - v.co).length)
    bm.to_mesh(lo.data); bm.free(); lo.data.update()
def vestof(s, lo, hi, mat, n=8, under=(), away=.009, bell=None, **k):
    """배자를 짓고 진동·앞섶을 고른다"""
    vl, vh = waistcoat(s, lo, hi, mat, bell=bell, **k); orient(vh, s.m); [even(o, n) for o in (vl, vh)]; outside(s, vh, [hi], away, 40 if len(vh.data.vertices) > 6000 else 12); calm(vh, 3); outside(s, vh, [hi], away * .8, 6)
    over(s, [vh], [hi, *under], .008, lo['belt'] + (.10 if under else .02), 2); 0 if not under else calm(vh, 3); side = lambda c: abs(c.x) > .06; up = s.m.j['l-shoulder'].z - .085; n = 60 if len(vh.data.vertices) > 6000 else 26; smoothhole(vh, side); outside(s, vh, [hi], away * .7, n, above=up); smoothhole(vh, side, 6); outside(s, vh, [hi], away * .4, n, above=up); smoothhole(vh, side, 2, .03); settle_near(vl, vh); outside(s, vl, [lo, hi, *under], .007, 3, above=up); smoothhole(vl, side, 2, .04); outside(s, vl, [lo, hi, *under], .005, 2, above=up); snaprim(vl, vh, side); B.edge_attrs(vh); foldattr(vh); return vl, vh

# ───────── 옷 겉에 얹는 도구
def add2(s, name, lo, hi, mat, **k): B.edge_attrs(hi); foldattr(hi); return s.add(name, lo, hi, mat, **{'dens': 1.0, 'uv': 'smart', **k})

def drop(s, objs, mat, z0, z1, wide, at=0.0, name='apron', gap=.008, flare=.010, amp=.006, nf=4, corner=.10, seed=0, nu=12, nv=10, dens=1.0, skirt=1.0, hang_=.30, rise=0.0):
    """겉에 드리운 판 (앞치마·가슴판·겉자락). at = 방향(0 앞, π 뒤), wide = 반폭(m, 또는 위→아래 t의 식). 밑의 주름은 팽팽하게 건너뛰고, 배 밑으로는 곧게 떨어진다"""
    T = [trunk(s, o) for o in objs]; NA, M = 120, 36; zs = np.linspace(z0, z1, M); D = [level(2 * math.pi * i / NA) for i in range(NA)]; R = np.array([[around(T, Vector((0, 0, float(z))), d, .6) for d in D] for z in zs]); c = math.cos(2 * math.pi / NA)
    for _ in range(NA * 2): a, b = np.roll(R, 1, 1), np.roll(R, -1, 1); R = np.maximum(R, 2 * a * b * c / np.maximum(a + b, 1e-6))
    for k in range(1, M): R[k] = np.maximum(R[k], R[k - 1] - hang_ * abs(z0 - z1) / M)
    for _ in range(4): R = R * .5 + (np.roll(R, 1, 1) + np.roll(R, -1, 1)) * .25; R[1:-1] = R[1:-1] * .5 + (R[:-2] + R[2:]) * .25
    q = np.random.default_rng(s.seed + seed); xk, wk, hk = (np.arange(nf) + .5 + q.uniform(-.25, .25, nf)) / nf * 2 - 1, q.uniform(.10, .19, nf), q.uniform(.7, 1.2, nf); fold = lambda x: float((hk * np.exp(-((x - xk) / wk) ** 2)).sum()) - .4
    def rad(a, z): u = a / (2 * math.pi) % 1 * NA; i = int(u); f = u - i; v = min(max((z0 - z) / (z0 - z1), 0), 1) * (M - 1); k = min(int(v), M - 2); g = v - k; h = R[k:k + 2]; return float((h[:, i % NA] * (1 - f) + h[:, (i + 1) % NA] * f) @ [1 - g, g])
    def f(u, v):
        x = u * 2 - 1; z = z0 + rise * (1 - v) * (1 - x * x) + (z1 - z0) * v * (1 - corner * abs(x) ** 5 * v); w = wide(v) if callable(wide) else wide; a = at + x * w / max(rad(at, z), .08); return level(a) * (rad(a, z) + gap + flare * v ** 1.3 + amp * v ** .8 * fold(x)) + Vector((0, 0, z))
    a, b = patch(name, f, nu, nv), patch(name + '_hi', f, fine(s, 60, 110), fine(s, 44, 80)); [(orient(o, s.m), outside(s, o, objs, gap * .55, k)) for o, k in ((b, 16), (a, 2))]; garment(s, name, a, b, mat, dens=dens, skirt=skirt); return a, b      # 뾰족하게 솟은 속옷 귀퉁이가 판을 뚫지 않게 마저 밀어 낸다

def spot(s, objs, k, x, q):
    """겉에서 찾은 자리: k = 'f' 앞·'b' 뒤 (x, 높이), 't' 위 (x, y)"""
    o, d = (Vector((x, -1, q)), Vector((0, 1, 0))) if k == 'f' else (Vector((x, 1, q)), Vector((0, -1, 0))) if k == 'b' else (Vector((x, q, s.m.j['l-shoulder'].z + .22)), Vector((0, 0, -1))); H = [t.ray_cast(o, d, 2)[0] for t in objs]; H = [h for h in H if h]; return min(H, key=lambda h: (h - o).length)

def trunkskin(s):
    """머리를 뺀 몸 (어깨에서 잴 때 턱·귀에 걸리지 않게)"""
    m = s.m
    if not hasattr(s, 'tskin'): hd = np.array([x == 'head' for x in m.dom]); s.tskin = BVHTree.FromPolygons([tuple(x) for x in m.v], [tuple(int(i) for i in f) for g, f, _ in m.F if g == 'body' and not hd[f].any()])
    return s.tskin
def layon(s, objs, pts, mat, width=.03, thick=.005, name='strap', n=28, across=1, wave=0.0, dens=1.0, lift=.0015, skirt=None, w=None, rigid=None, smooth_=10):
    """겉을 따라 얹는 띠 (어깨끈·수건·모자끈). pts = spot에 넘길 자리들, wave = 천이 접힌 골"""
    m = s.m; T = [treeof(o) for o in objs] + [trunkskin(s)]; P = [spot(s, T, *p) if isinstance(p[0], str) else Vector(p) for p in pts]; N = 120; L = np.r_[0, np.cumsum([(b - a).length for a, b in zip(P, P[1:])])]; S_ = smooth_path(P, 300); l = np.r_[0, np.cumsum([(b - a).length for a, b in zip(S_, S_[1:])])]; Q = np.array([[np.interp(x, l, [p[k] for p in S_]) for k in range(3)] for x in np.linspace(0, l[-1], N)])
    near = lambda q, r=.2: min((h for h in (t.find_nearest(q, r) for t in T) if h[0]), key=lambda h: h[3], default=None)
    def out(q, o):      # 바깥(o)에서 재어 가장 겉
        H = [t.ray_cast(q + o * .07, -o, .16) for t in T]; H = [h[0] for h in H if h[0]]; return max(H, key=lambda h: (h - q).dot(o)) if H else q
    O = np.array([0, m.j['neck'].y + .004, 0.]); nn = []
    for q in Q: h = near(Vector(q)); v = np.array(h[1]) if h else np.zeros(3); r = q - O; r[2] = 0; r /= max(np.linalg.norm(r), 1e-6); nn.append(v if v @ (r + [0, 0, .6]) > 0 else -v)
    nn = np.array(nn)
    for _ in range(smooth_ * 2): nn[1:-1] = nn[1:-1] * .5 + (nn[:-2] + nn[2:]) * .25
    nn /= np.linalg.norm(nn, axis=1, keepdims=True); Q = np.array([out(Vector(q), Vector(o)) for q, o in zip(Q, nn)])
    for _ in range(smooth_): Q[1:-1] = Q[1:-1] * .5 + (Q[:-2] + Q[2:]) * .25
    t = np.gradient(Q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); U = np.cross(nn, t); U /= np.linalg.norm(U, axis=1, keepdims=True); wd = (lambda x: width(x)) if callable(width) else (lambda x: width)
    def rows(pick, ac):
        R = []
        for i in pick:
            x = i / (N - 1); w_ = wd(x); e = [(-1, 0), (-1, .7)] + [(-.94 + 1.88 * k / ac, 1) for k in range(ac + 1)] + [(1, .7), (1, 0)]; r = []
            for u, y in e: u = max(-1, min(1, u)); p = Vector(Q[i] + U[i] * u * w_ / 2); g = out(p, Vector(nn[i])); p = p.lerp(g, .8); r.append(p + Vector(nn[i]) * (lift + thick * y * (1 + wave * math.cos(u * 7.5 + x * 5)) * (1 if y < 1 else 1 + .25 * (1 - u * u))))
            R.append(r)
        return R
    pk = [round(k * (N - 1) / n) for k in range(n + 1)]; a, b = ribbon(name, rows(pk, across)), ribbon(name + '_hi', rows(range(N), 10)); ll = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; run_ = np.repeat(np.minimum(ll, ll[-1] - ll), len(b.data.vertices) // N); at = b.data.attributes.new('run', 'FLOAT', 'POINT'); at.data.foreach_set('value', run_.astype(np.float32)); return add2(s, name, a, b, mat, dens=dens, skirt=skirt, w=w, rigid=rigid), Q, nn

def ends(s, K, objs, mat, tails, width=.045, at=0.0, name='ends', skirt=None, rigid=None, lift=.006, nv=8):
    """매듭 K에서 늘어뜨린 천 자락들. tails = [(옆으로, 길이)]"""
    T = [treeof(o) for o in objs]; o = level(at); r = Z.cross(o)
    def surf(x, z): q = r * x + Vector((0, 0, z)) + o * .7; H = [h[0] for h in (t.ray_cast(q, -o, .9) for t in T) if h[0]]; return max(H, key=lambda h: h.dot(o)) if H else r * x + Vector((0, 0, z)) + o * K.dot(o)
    kx = K.dot(r)
    for k, (dx, ln) in enumerate(tails):
        def f(u, v, dx=dx, ln=ln, k=k):
            t = v; z = K.z - ln * t; x = kx + dx * t ** .8 + .005 * math.sin(3.2 * t + k * 2); w = width * (.34 + .66 * toon.sm(0, .30, t)) * (u - .5); p = surf(x + w, z + (w * .4 if k else -w * .4) * toon.sm(.9, 1, t)) + o * (lift + .005 * k + .0035 * math.cos(u * 9 + t * 3 + k)); q = K + r * w + o * .004 - Z * ln * t; e = toon.sm(0, .16, t); return q * (1 - e) + p * e
        a, b = facing2(patch(name, f, 3, nv), o), facing2(patch(name + '_hi', f, 16, 64), o); add2(s, name, a, b, mat, skirt=skirt, rigid=rigid)
def facing2(q, o):
    if sum(p.normal.dot(o) * p.area for p in q.data.polygons) < 0: q.data.flip_normals()
    return q

def knotbow(s, K, at, objs, mat, size=.070, width=.046, tails=((.030, .20), (-.036, .25)), wt={'spine_01': .5, 'pelvis': .5}, skirt=1.0):
    """나비매듭: 고 두 개와 매듭, 늘어진 끈"""
    o = level(at); r = Z.cross(o); a, b = knot(K + o * .010, .0125, 3); add2(s, 'gor', a, b, mat, rigid=wt)
    for sd in (1, -1):
        def f(u, v, sd=sd): g = 2 * math.pi * v; h = .003 + .011 * math.sin(math.pi * min(1, .05 + u * .92)); w = width * (.24 + .76 * math.sin(math.pi * min(1, .10 + u * .80)) ** .8) / 2; return K + r * sd * (.006 + size * u) + o * (.010 + .010 * math.sin(math.pi * u) + h * math.sin(g)) + Z * (.016 * math.sin(math.pi * u * .9) - (.030 + .006 * sd) * u ** 2 + w * math.cos(g))
        add2(s, 'gor', patch('gor', f, 5, 8, False), patch('gor_hi', f, 26, 36, False), mat, rigid=wt)
    ends(s, K, objs, mat, tails, width * .86, at, 'ends', skirt)

def tufts(s, items, mat, name='fur', dens=.6, skirt=1.0, w=None, rigid=None, arch=.30):
    """털·잎 다발: items = [(뿌리, 눕는 쪽, 바깥, 길이, 폭, 들림)] → 끝이 뾰족한 잎 모양 조각"""
    L = []
    for nu, nv in ((2, 3), (8, 14)):
        bm = bmesh.new(); lay = bm.verts.layers.int.new('mh')
        for P, D, N, ln, wd, up in items:
            D = D.normalized(); S_ = N.cross(D).normalized(); rows = []
            for i in range(nv + 1):
                t = i / nv; wt = wd * (.62 + .38 * math.sin(math.pi * min(1, t * 1.5))) * (1 - t ** 2.4) / 2; c = P + D * ln * t + N * (.004 + up * math.sin(math.pi * .62 * t) - up * .35 * t * t)
                rows.append([bm.verts.new(c)] if i == nv else [bm.verts.new(c + S_ * x * wt - N * wd * arch * x * x) for x in np.linspace(-1, 1, nu + 1).tolist()])
            for A, C in zip(rows, rows[1:]):
                for k in range(nu): bm.faces.new((A[k], C[0], A[k + 1]) if len(C) == 1 else (A[k], C[k], C[k + 1], A[k + 1]))
        for v in bm.verts: v[lay] = -1
        bm.normal_update(); L.append(new_obj(name, bm))
    for o in L:      # 바깥을 보게
        me = o.data; n = len(me.polygons) // len(items)
        for i, it in enumerate(items):
            if sum(me.polygons[k].normal.dot(it[2]) for k in range(i * n, i * n + n)) < 0: [me.polygons[k].flip() for k in range(i * n, i * n + n)]
        me.update()
    return add2(s, name, *L, mat, dens=dens, skirt=skirt, w=w, rigid=rigid)

def edging(o, step, sel=None):
    """옷 가장자리를 따라 고르게 뽑은 [(자리, 옷감 밖으로 나가는 쪽, 겉 법선)]"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); out = []
    for L in loops_of(bm):
        P = [v.co.copy() for v in L]; N = [v.normal.copy() for v in L]; D = []
        for v in L: c = sum((f.calc_center_median() for f in v.link_faces), Vector()) / max(1, len(v.link_faces)); d = v.co - c; d -= v.normal * d.dot(v.normal); D.append(d.normalized())
        n = len(P); l = np.r_[0, np.cumsum([(P[(i + 1) % n] - P[i]).length for i in range(n)])]; k = max(3, round(l[-1] / step))
        for q in np.arange(k) * l[-1] / k: i = min(int(np.searchsorted(l, q, 'right') - 1), n - 1); f = (q - l[i]) / max(1e-6, l[i + 1] - l[i]); j = (i + 1) % n; out.append((P[i].lerp(P[j], f), D[i].lerp(D[j], f).normalized(), N[i].lerp(N[j], f).normalized()))
    bm.free(); return [x for x in out if sel is None or sel(*x)]

def fursel(s, o, mat, r=.020, sel=None, fall=.35, seed=0, name='fur', skirt=1.0, rigid=None, inn=.5, point=1.0, step=.017):
    """가장자리에 두른 털: 겹겹이 누운 다발을 새긴 도톰한 말이. 바깥 줄은 다발 끝이 삐죽삐죽 내려오고(point), 옷 쪽 줄도 조금 들쭉날쭉하다. fall = 아래로 처지는 만큼"""
    q = np.random.default_rng(s.seed + seed); st = .024; E = edging(o, st, sel); P, D, N = (np.array([tuple(e[k]) for e in E]) for k in range(3)); C = P - D * r * inn + N * r * .30; near_ = lambda i: np.linalg.norm(P[(i + 1) % len(E)] - P[i]) < st * 1.8
    segs = []; cur = [0]      # 이어진 토막마다
    for i in range(1, len(E)):
        if near_(i - 1): cur.append(i)
        else: segs.append(cur); cur = [i]
    segs.append(cur); wrap = near_(len(E) - 1) and len(segs) > 0
    if wrap and len(segs) > 1: segs[0] = segs.pop() + segs[0]; wrap = False
    A0, A1 = -1.45, 4.10; down = np.array([0, 0, -1.]); LO, HI = [], []
    for sg in segs:
        if len(sg) < 3: continue
        ring = wrap and len(segs) == 1; I = sg + ([sg[0]] if ring else []); c, d, n = C[I], D[I], N[I]
        for _ in range(3): c[1:-1] = c[1:-1] * .5 + (c[:-2] + c[2:]) * .25; d[1:-1] = d[1:-1] * .5 + (d[:-2] + d[2:]) * .25; n[1:-1] = n[1:-1] * .5 + (n[:-2] + n[2:]) * .25
        d /= np.linalg.norm(d, axis=1, keepdims=True); n = n - d * (n * d).sum(1, keepdims=True); n /= np.linalg.norm(n, axis=1, keepdims=True); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; tot = L[-1]; w = .021 * r / .020
        K = 2 * max(2, round(tot / step / 2)); kx = np.linspace(0, tot, K + 1); kx[1:-1] += q.uniform(-.22, .22, K - 1) * tot / K; tip = np.where(np.arange(K + 1) % 2, q.uniform(.70, 1.25, K + 1), 0.); tip2 = np.where(np.arange(K + 1) % 2, 0., q.uniform(.5, 1.1, K + 1)); tip2[[0, -1]] = tip2[[0, -1]].mean()
        petals = []
        for k, a_ in enumerate(np.arange(2.75, -.75, -.52)):
            m_ = max(3, round(tot / w)); xs = (np.arange(m_) + (k % 2) * .5 + q.uniform(-.22, .22, m_)) * tot / m_
            petals.append(np.stack([xs, a_ + q.uniform(-.14, .14, m_), w * q.uniform(.52, .78, m_), q.uniform(1.0, 1.45, m_), q.uniform(-.35, .35, m_), q.uniform(.75, 1.15, m_)], 1))
        petals = np.concatenate(petals)
        def height(x, a_):      # (자리, 각) → (높이, 밑동에서 끝까지 0~1)
            H = np.full(x.shape, .0); T_ = np.zeros(x.shape)
            for px, pa, pw, pl, lean, hh in petals:
                t_ = (pa - a_) / pl; ok = (t_ > 0) & (t_ < 1); dx = x - px - lean * w * t_
                if ring: dx = (dx + tot / 2) % tot - tot / 2
                ok &= np.abs(dx) < pw
                if not ok.any(): continue
                tt = t_[ok]; g = pw * (1 - tt ** 2.3) ** .75 * (.55 + .45 * np.minimum(1, tt * 3)); u = np.abs(dx[ok]) / np.maximum(g, 1e-6); h = np.where(u < 1, hh * (.10 + .34 * tt ** 1.2) + .16 * (1 - u * u), 0); hv = H[ok]; tv = T_[ok]; up = h > hv; hv[up] = h[up]; tv[up] = tt[up]; H[ok] = hv; T_[ok] = tv
            return H, T_
        def surf(x, a_, h):
            at = lambda V: np.stack([np.interp(x, L, V[:, k]) for k in range(3)], -1); cc, dd, nn = at(c), at(d), at(n); en = 1 if ring else np.clip(np.minimum(x, tot - x) / (r * 1.1), 0, 1) ** .5; R = r * (.66 + h) * en
            f1_, f2_ = np.interp(x, kx, tip) * np.exp(-((a_ + .42) / .52) ** 2), np.interp(x, kx, tip2) * np.exp(-((a_ - 2.55) / .50) ** 2); g = dd * .62 + down * (.30 + fall); g /= np.linalg.norm(g, axis=-1, keepdims=True)
            return cc + (dd * np.cos(a_)[..., None] + nn * np.sin(a_)[..., None]) * R[..., None] + down * (r * fall * .5 * np.maximum(0, np.cos(a_)))[..., None] + g * (r * .95 * point * f1_ * en)[..., None] - dd * (r * .50 * point * f2_ * en)[..., None]
        for fine_, out_ in ((0, LO), (1, HI)):
            x1 = kx if not fine_ else np.linspace(0, tot, max(12, round(tot / (.0040 if s.draft else .0024))) + 1); a1 = np.array([A0, -.42, .55, 1.55, 2.55, A1]) if not fine_ else np.linspace(A0, A1, 57 if s.draft else 91); x, a_ = np.meshgrid(x1, a1, indexing='ij'); h, T_ = height(x, a_)
            if not fine_: h = np.full(h.shape, .32)
            V = surf(x, a_, h); out_.append((V if not ring else V[:-1], T_ if not ring else T_[:-1], ring))
    def mesh(L_, nm):
        VV, FF, TT = [], [], []
        for V, T_, ring in L_:
            nu, nv = V.shape[0], V.shape[1]; k0 = sum(len(v) for v in VV); VV.append(V.reshape(-1, 3)); TT.append(T_.reshape(-1)); FF += [(k0 + i * nv + k, k0 + ((i + 1) % nu) * nv + k, k0 + ((i + 1) % nu) * nv + k + 1, k0 + i * nv + k + 1) for i in range(nu if ring else nu - 1) for k in range(nv - 1)]
        VV = np.concatenate(VV); me = bpy.data.meshes.new(nm); me.from_pydata(VV.tolist(), [], FF); me.attributes.new('mh', 'INT', 'POINT').data.foreach_set('value', [-1] * len(VV)); ob = wear.link(bpy.data.objects.new(nm, me)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update(); return ob, np.concatenate(TT), VV
    a, _, V0 = mesh(LO, name); b, T_, V1 = mesh(HI, name + '_hi'); tc = cKDTree(C)
    for x in (a, b):
        g = sum(f.normal.dot(f.center - Vector(C[int(tc.query(tuple(f.center))[1])])) * f.area for f in x.data.polygons)
        if g < 0: x.data.flip_normals()
    add2(s, name, a, b, mat, dens=.8, skirt=skirt, rigid=rigid); b.data.attributes['fold'].data.foreach_set('value', np.interp(T_, [0, .25, .7, 1], [.62, .25, -.35, -.95]).astype(np.float32)); return s.parts[-1]

def pinch(s, objs, A, d, L, z0, z1, sd, gap=.0015):
    """감은 자리의 바지통을 다리에 붙인다 (그 위로는 불룩하게 남는다)"""
    T = s.m.bvh(('helper-tights', 'body'))
    for o in objs:
        for v in o.data.vertices:
            if v.co.x * sd < .01: continue
            q = v.co - A; t = q.dot(d) / L; k = float(toon.sm(z0 - .05, z0 + .03, t) * (1 - toon.sm(z1 - .02, z1 + .06, t)))
            if k <= 0: continue
            c = A + d * L * t; r = v.co - c; R = r.length
            if R > .16 or R < 1e-4: continue
            r /= R; h = T.ray_cast(c + r * .14, -r, .14); tg = (.14 - h[3] if h[0] else .04) + gap
            if R > tg: v.co = c + r * (R + (tg - R) * k)
        o.data.update()
def wrapped(s, objs, limb, z0, z1, mat, thick=.0050, turns=0, name='wrap', sides=(1, -1), nv=8, r0=.12, dens=.9, slant=1.0, squeeze=()):
    """팔뚝·종아리에 두른 것: 가죽 통, turns > 0 이면 비스듬히 감은 천띠"""
    m = s.m
    for sd in sides:
        A, C = {'arm': lambda: arm(m, sd)[1:], 'calf': lambda: leg(m, sd)[1:], 'knee': lambda: (leg(m, sd)[1].lerp(leg(m, sd)[0], .24), leg(m, sd)[1].lerp(leg(m, sd)[2], .24))}[limb](); d = (C - A).normalized(); L = (C - A).length; pinch(s, squeeze, A, d, L, z0, z1, sd) if squeeze else 0; T = [treeof(o) for o in objs] + [m.bvh(('helper-tights', 'body'))]; u = d.cross(Z).normalized() if abs(d.z) < .9 else Vector((1, 0, 0)); u = (u - d * u.dot(d)).normalized(); v = d.cross(u); N = 40; rr = lambda c, q: max([r0 - h[3] for h in (t.ray_cast(c + q * r0, -q, r0) for t in T) if h[0]] or [.02])
        G = np.array([[rr(A + d * L * (z0 + (z1 - z0) * k / 10), u * math.cos(2 * math.pi * i / N) + v * math.sin(2 * math.pi * i / N)) for i in range(N)] for k in range(11)])
        G0 = G
        for _ in range(4): G = np.maximum(G, (np.roll(G, 1, 1) + np.roll(G, -1, 1)) / 2)
        for _ in range(4): G = G * .5 + (np.roll(G, 1, 1) + np.roll(G, -1, 1)) * .25
        G = np.maximum(G, G0 + .001)
        def f(x, y, big=1.0):
            t = -.05 + y * 1.10; k = min(9.999, max(0, t * 10)); k0 = int(k); i = (x % 1) * N; i0 = int(i) % N; g = i - int(i); r = (G[k0, i0] * (1 - g) + G[k0, (i0 + 1) % N] * g) * (1 - k + k0) + (G[k0 + 1, i0] * (1 - g) + G[k0 + 1, (i0 + 1) % N] * g) * (k - k0); e0 = min(1, max(0, t) / .05, max(0, 1 - t) / .05); an = 2 * math.pi * x; h = thick * (.35 + .65 * e0) if 0 <= t <= 1 else -.001
            if turns and 0 <= t <= 1: q = (t * turns + x * slant) % 1; h += thick * .75 * (1 - q) * min(1, q * 9)
            return A + d * L * (z0 + (z1 - z0) * min(1, max(0, t))) + (u * math.cos(an) + v * math.sin(an)) * (r + h) * big
        a, b = patch(name, lambda x, y: f(x, y, 1 / math.cos(math.pi / 12)), 12, nv, True), patch(name + '_hi', f, 64, fine(s, 60, 110), True)      # 성긴 열두모 통은 모서리만큼 키운다 (면 가운데로 바지가 비쳐 나오지 않게)
        for q in (a, b):
            if sum((p.center - A - d * (p.center - A).dot(d)).dot(p.normal) for p in q.data.polygons) < 0: q.data.flip_normals()
        add2(s, name, a, b, mat, dens=dens, rigid=f'lowerarm_{"l" if sd > 0 else "r"}' if limb == 'arm' else None)

def ringscarf(s, objs, mat, rings, wt={'spine_03': .7, 'neck_01': .3}):
    """목에 두른 천 고리. rings = [(고리 반지름, 반폭, 반높이, 결 자리, 주름, 띄움)] — 겉의 둘레가 그 반지름이 되는 높이에 얹힌다"""
    m = s.m; j = m.j; nz = j['neck'].z; cy = j['neck'].y + .002; T = [trunkskin(s), *[treeof(o) for o in objs]]; N = 72; zs = np.linspace(nz + .075, nz - .12, 60)
    G = np.array([[around(T, Vector((0, cy, float(z))), level(a), .30) for z in zs] for a in np.arange(N) / N * 2 * math.pi])
    for r0, w, h, ph, amp, up in rings:
        zc = np.array([zs[k[0]] if len(k := np.nonzero(g >= r0)[0]) else zs[-1] for g in G])
        for _ in range(14): zc = zc * .5 + (np.roll(zc, 1) + np.roll(zc, -1)) * .25
        zf = lambda a, zc=zc: float(np.interp(a / (2 * math.pi) % 1 * N, np.arange(N + 1), np.r_[zc, zc[0]]))
        def f(u, v, w=w, h=h, ph=ph, amp=amp, r0=r0, up=up, zf=zf):
            a = 2 * math.pi * u; b = 2 * math.pi * v; big = 1 + .15 * math.cos(a - .5 + ph); c, q = math.cos(b), math.sin(b); g = 1 + amp * (math.sin(3 * b + 3 * a + ph) * .65 + math.sin(2 * b - 5 * a + ph * 2.3) * .35)
            return Vector((0, cy, zf(a) + h * .55 + up)) + level(a) * (r0 + w * .10 + w * abs(c) ** .85 * math.copysign(1, c) * g * big) + Vector((0, 0, h * q * g * big - .20 * w * c))
        lo, hi = patch('cowl', f, 24, 8, True), patch('cowl_hi', f, 140, 44, True); add2(s, 'cowl', lo, hi, mat, dens=.9, rigid=wt)
def tied(s, objs, mat, rings, tails, side=0.0, width=.050, wt={'spine_03': .7, 'neck_01': .3}, lift=.010):
    """목수건: 두른 고리와 앞(side)에서 묶어 늘어뜨린 끝"""
    ringscarf(s, objs, mat, rings, wt); C = [p for p in s.parts if p.name == 'cowl'][0]; T = treeof(C.hi); H = [h[0] for h in (T.ray_cast(Vector((side, -1, float(z))), Vector((0, 1, 0))) for z in np.linspace(-.16, .06, 23) + s.m.j['neck'].z) if h[0]]; K = min(H, key=lambda h: h.y) + Vector((0, -.004, -.004)); a, b = knot(K, .0165, 5); add2(s, 'gor', a, b, mat, rigid=wt); ends(s, K, [C.lo, *objs], mat, tails, width, 0.0, 'ends', None, None, lift)

# ───────── 재질
def quiltline(o, m, n=26, deep=.0042, na=9):
    """누비: 몸통은 세로 골 n줄, 소매는 팔을 따라 na줄"""
    J = {sd: arm(m, sd) for sd in (1, -1)}; nr = [v.normal.copy() for v in o.data.vertices]
    for v, q in zip(o.data.vertices, nr):
        x = v.co.x; sd = 1 if x > 0 else -1; a, e, w = J[sd]; A, C = (a, e) if (v.co - a).dot(e - a) < (e - a).length_squared else (e, w); d = (C - A).normalized(); p = v.co - A; r = p - d * p.dot(d); on = float(toon.sm(a.x * sd + .005, a.x * sd + .035, x * sd)); u = Vector((0, -1, 0)); u = (u - d * u.dot(d)).normalized(); g = math.atan2(r.dot(d.cross(u)), r.dot(u)) / (2 * math.pi) * na; b = math.atan2(x, -v.co.y) / (2 * math.pi) * n; f = lambda k: abs(math.sin(math.pi * k)) ** .55 - 1; v.co += q * deep * (f(b) * (1 - on) + f(g) * on)
    o.data.update()

def starmark(x0, z0, k=1.0):
    """루멘데일의 문장: 등불별 (네 갈래로 길게 뻗은 별과 가는 고리)"""
    def f(m):
        q = m.n('ShaderNodeSeparateXYZ'); m.l(m.pos.outputs['Position'], q.inputs[0]); X = m.math('ABSOLUTE', m.math('DIVIDE', m.math('SUBTRACT', q.outputs[0], x0), k)); Z_ = m.math('ABSOLUTE', m.math('DIVIDE', m.math('SUBTRACT', q.outputs[2], z0), k)); front = m.math('LESS_THAN', q.outputs[1], 0.0); R = m.math('SQRT', m.math('ADD', m.math('MULTIPLY', X, X), m.math('MULTIPLY', Z_, Z_)))
        big = m.ramp(m.math('ADD', m.math('POWER', m.math('DIVIDE', X, .036), .52), m.math('POWER', m.math('DIVIDE', Z_, .052), .52)), 1.03, .97); u, v = m.math('MULTIPLY', m.math('ADD', X, Z_), .7071), m.math('MULTIPLY', m.math('ABSOLUTE', m.math('SUBTRACT', X, Z_)), .7071); small = m.ramp(m.math('ADD', m.math('POWER', m.math('DIVIDE', u, .021), .60), m.math('POWER', m.math('DIVIDE', v, .021), .60)), 1.03, .97); ring = m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', R, .0265)), .0018, .0010), m.math('GREATER_THAN', m.math('MINIMUM', X, Z_), .0045)); return m.math('MULTIPLY', m.math('MAXIMUM', m.math('MAXIMUM', big, small), ring), front)
    return f
def cloudmark(x0, z0, k=1.0):
    """구름 문장: 동그라미 네 개와 밑받침 + 아래로 두 줄 (가슴 앞)"""
    def f(m):
        q = m.n('ShaderNodeSeparateXYZ'); m.l(m.pos.outputs['Position'], q.inputs[0]); X, Y, Z_ = q.outputs[0], q.outputs[1], q.outputs[2]; best = None
        def disc(x, z, r, sx=1.0): dx = m.math('MULTIPLY', m.math('SUBTRACT', X, x0 + x * k), 1 / sx); dz = m.math('SUBTRACT', Z_, z0 + z * k); return m.math('SUBTRACT', r * k, m.math('SQRT', m.math('ADD', m.math('MULTIPLY', dx, dx), m.math('MULTIPLY', dz, dz))))
        def bar(z, w, h): return m.math('MINIMUM', m.math('SUBTRACT', w * k, m.math('ABSOLUTE', m.math('SUBTRACT', X, x0))), m.math('SUBTRACT', h * k, m.math('ABSOLUTE', m.math('SUBTRACT', Z_, z0 + z * k))))
        for d in (disc(-.040, .000, .022), disc(-.014, .016, .030), disc(.020, .010, .026), disc(.044, -.002, .018), bar(-.012, .046, .011), bar(-.040, .030, .0042), bar(-.054, .016, .0042)): best = d if best is None else m.math('MAXIMUM', best, d)
        return m.math('MULTIPLY', m.ramp(best, -.0006, .0006), m.math('LESS_THAN', Y, 0.0))
    return f

# ───────── 머리에 쓰는 것
def wear_hat(s, P, C, mat, extra=(), name='hat', rigid='head', dens=1.0, gap=.011):
    """머리통 줄 P와 챙 extra → 모자 (머리털을 눌러 넣을 수 있게 속도 적어 둔다)"""
    T = s.m.bvh(('body',))
    for r in P:
        for i, p in enumerate(r):
            d = (p - C).normalized(); h = T.ray_cast(C + d * .4, -d, .4)
            if h[0] and (p - C).length < .4 - h[3] + gap: r[i] = C + d * (.4 - h[3] + gap)
    o = shellmesh(name, P, True, extra(P) if callable(extra) else extra); s.hatC = C; s.hatT = treeof(shellmesh('hatin', P)); s.hatP = [Vector(p) for p in P[-1]]; hi = subdivided(o, fine(s, 1, 2)); bpy.data.objects.remove(bpy.data.objects['hatin']); garment(s, name, o, hi, mat, lambda c, n: int(c.x > 0), dens=dens, rigid=rigid); return o, hi

def bycocket(s, color, trim, plume):
    """깃 꽂은 챙모자: 앞은 새 부리처럼 뾰족이 나오고 뒤와 옆은 말아 올렸다"""
    m = s.m; P, C, _ = skull(m, 66, 88, 104, .017, 7, 28, 10)
    for i, r in enumerate(P): k = max(0, 1 - i / 5.5); P[i] = [p + Vector((0, .010 * k, .046 * k ** .8 - .012 * k ** 5)) for p in r]
    F = lambda t: max(0, math.cos(2 * math.pi * t)) ** 1.4; O_ = lambda t: .016 + .078 * F(t); U = lambda t: .062 * (1 - F(t)) ** 1.2 * (1 + .10 * math.cos(4 * math.pi * t)) - .010 * F(t); at = lambda k, th=0: (lambda t: O_(t) * k + th * (1 - .4 * F(t)), lambda t: -(U(t) * k ** 1.5) + th * F(t) * .8)
    o, hi = wear_hat(s, P, C, dye(color, trim, .010, (.98, .88, .60), seed=8, soft=.8), lambda P: [rim(P, C, [q])[0] for q in (at(.22), at(.6), at(1.0), at(1.0, .0055), at(.6, .0055), at(.12, .0065))])
    ring = [p.lerp(q, .10) + (p - C).normalized() * .0035 for p, q in zip(P[-2], P[-1])]; n = len(ring); Q = [(p - C) for p in ring]; Q = [Vector((q.x, q.y, 0)).normalized() for q in Q]; R1 = [ring[i // 1] for i in range(n)]; a, b = band('belt', R1, Q, Z, .017, .004, 1), band('belt_hi', smoothring(R1, 112), smoothring(Q, 112), Z, .017, .004); add2(s, 'ribbon', a, b, dye(trim, seed=3), rigid='head')
    K = P[-2][8].copy() + (P[-2][8] - C).normalized() * .010; d = Vector((.30, .62, .62)).normalized(); feather(s, K, d, Vector((.80, -.10, .35)).normalized(), .200, .052, plume)

def smoothring(R, n):
    """닫힌 고리 점들을 매끈한 n점으로"""
    k = len(R); out = []
    for i in range(n):
        t = i / n * k; a = int(t); f = t - a; p0, p1, p2, p3 = (R[(a + d) % k] for d in (-1, 0, 1, 2)); out.append(.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
    return out

def feather(s, K, d, n, L, w, mat, rigid='head'):
    """깃털: 뒤로 휘며 끝이 늘어진 잎 모양 (가장자리가 두 군데 갈라졌다)"""
    r = d.cross(n).normalized()
    def f(u, v):
        x = u * 2 - 1; t = v; c = K + d * L * (t - .10 * t ** 3) - Z * L * .42 * t ** 2.6 + n * .012 * math.sin(math.pi * t); h = w * .5 * (math.sin(math.pi * (.06 + .94 * t) ** .72) ** .75) * (1 - .30 * math.exp(-((t - .46 - .05 * x) / .022) ** 2) * (x > 0) - .28 * math.exp(-((t - .68) / .020) ** 2) * (x < 0)); return c + r * h * x + n * (.006 * (1 - abs(x)) - .004)
    a, b = patch('feather', f, 4, 9), patch('feather_hi', f, 24, 90); add2(s, 'feather', a, b, mat, rigid=rigid)

def kettle(s, iron, strap_):
    """쇠 투구: 둥근 머리통에 비스듬히 내려온 챙, 가운데 세로 이랑, 못 박은 띠"""
    m = s.m; P, C, _ = skull(m, 68, 86, 96, .018, 8, 32, 8)
    for i, r in enumerate(P):
        k = max(0, 1 - i / 7.5); z = [p.z for p in r]; mz = sum(z) / len(z)
        P[i] = [Vector((p.x * (1 + .03 * k), p.y + .004 * k, p.z + .026 * k ** .9)) for p in r]
        if i == len(P) - 1: P[i] = [Vector((p.x, p.y, p.z * .55 + mz * .45)) for p in P[i]]
    o, hi = wear_hat(s, P, C, iron, lambda P: rim(P, C, [(.004, .003), (.022, .009), (.046, .021), (.060, .031), (.062, .036), (.046, .029), (.020, .017), (.002, .010)]))
    n = len(P[-1]); R1 = [p + Vector((p.x - C.x, p.y - C.y, 0)).normalized() * .0020 + Z * .012 for p in P[-1]]; Q = [Vector((p.x - C.x, p.y - C.y, 0)).normalized() for p in P[-1]]; add2(s, 'ribbon', band('b', R1, Q, Z, .022, .0045, 1), band('b_hi', smoothring(R1, 128), smoothring(Q, 128), Z, .022, .0045), strap_, rigid='head')
    T = treeof(hi); cr = []      # 가운데 이랑
    for a in np.linspace(-62, 74, 15): d = Vector((0, math.sin(math.radians(a)), math.cos(math.radians(a)))); h = T.ray_cast(C + d * .4, -d, .4); cr.append((h[0], d)) if h[0] else 0
    X = [[p + Vector((x, 0, 0)) + d * y for x, y in ((-.010, -.002), (-.0045, .0065), (.0045, .0065), (.010, -.002))] for p, d in cr]; r = ribbon('ridge', X); add2(s, 'ribbon', r, subdivided(r, 2), strap_, rigid='head')
    for i in range(0, n, 4): p = R1[i] + Q[i] * .0050; q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=1, radius=.0052); [setattr(v, 'co', v.co + p) for v in q.verts]; q = new_obj('rivet', q); s.add('toggle', q, subdivided(q, 1), strap_, dens=.8, uv='smart', rigid='head')

def strawhat(s, objs, at=(0, .0, .02), axis=(0, .93, .36), color=(.88, .72, .38), ribbon_=(.62, .24, .18)):
    """등에 걸친 밀짚모자: 납작한 머리통과 넓은 챙, 결은 둥글게 엮은 짚. 목에 건 끈으로 매달려 있다"""
    m = s.m; j = m.j; ax = Vector(axis).normalized(); e1 = Vector((1, 0, 0)); e2 = ax.cross(e1); T = [treeof(o) for o in objs]; z = j['l-shoulder'].z - .105 + at[2]; back = max(h[0].y for h in (t.ray_cast(Vector((0, 1, z)), Vector((0, -1, 0))) for t in T) if h[0]); K = Vector((at[0], back + .040 + at[1], z)); prof = [(0, .076), (.040, .076), (.070, .070), (.088, .052), (.094, .026), (.097, .006), (.118, .000), (.152, -.006), (.182, -.014), (.186, -.018), (.180, -.021), (.142, -.012), (.100, -.004)]; l = np.r_[0, np.cumsum([math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(prof, prof[1:])])]
    def clear(p, x):      # 챙은 등과 어깨에 닿으면 휘어 얹힌다 (팔을 앞으로 모아도 어깨에 파묻히지 않게 옆으로 갈수록 더 띄운다)
        y = max([h[0].y for h in (t.ray_cast(Vector((p.x, 1, p.z)), Vector((0, -1, 0))) for t in T) if h[0]], default=-1); return Vector((p.x, max(p.y, y + .006 + .005 * (1 - toon.sm(l[8], l[10], x)) + .16 * max(0, abs(p.x) - .06)), p.z))
    def f(u, v, rough=1.0): a = 2 * math.pi * u; x = v * l[-1]; r, h = float(np.interp(x, l, [p[0] for p in prof])), float(np.interp(x, l, [p[1] for p in prof])); g = .0016 * abs(math.sin(math.pi * x / .0125)) * rough * (r > .004); wob = .010 * math.sin(2 * a + .6) * max(0, (r - .10) / .10); return clear(K + (e1 * math.cos(a) * (r + g * .3) + e2 * math.sin(a) * (r + g * .3)) + ax * (h + g + wob), x)
    def g(name, nu, vs, rough): bm = bmesh.new(); R_ = [[bm.verts.new(f(i / nu, v, rough)) for i in range(nu)] for v in vs[1:]]; c = bm.verts.new(f(0, 0, 0)); [bm.faces.new((c, R_[0][i], R_[0][(i + 1) % nu])) for i in range(nu)]; [bm.faces.new((A[i], C[i], C[(i + 1) % nu], A[(i + 1) % nu])) for A, C in zip(R_, R_[1:]) for i in range(nu)]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)
    a, b = g('straw', 22, (l / l[-1]).tolist(), 0), g('straw_hi', 96, np.linspace(0, 1, fine(s, 110, 170)).tolist(), 1); add2(s, 'straw', a, b, dye(color, seed=4, soft=.8, light=.5, deep=(.60, .48, .40)), rigid='spine_03', dens=.9)
    P = [K + (e1 * math.cos(t) + e2 * math.sin(t)) * .0965 + ax * .016 for t in np.arange(28) / 28 * 2 * math.pi]; Q = [(p - K - ax * .016).normalized() for p in P]; add2(s, 'ribbon', band('r', P, Q, ax, .020, .003, 1), band('r_hi', smoothring(P, 112), smoothring(Q, 112), ax, .020, .003), dye(ribbon_, seed=5), rigid='spine_03')
    return K

# ───────── 차림
def tuckcuff(m, lo, hi, back):
    """걷은 단 속으로 소매 끝을 오므린다 (안 그러면 불룩한 소매가 단을 뚫고 들쭉날쭉 비친다). 단 바로 위부터는 차츰 다시 불룩해진다"""
    bm = bmesh.new(); bm.from_mesh(lo.data); K = []
    for L in loops_of(bm):
        c = sum((v.co for v in L), Vector()) / len(L)
        if abs(c.x) < .20: continue
        a, e, w = arm(m, 1 if c.x > 0 else -1); d = ((w - e) if (c - e).dot(w - e) > 0 else (e - a)).normalized(); u = d.cross(Z).normalized(); v_ = d.cross(u); q = np.array([tuple(v.co - c) for v in L]); th = np.arctan2(q @ np.array(v_), q @ np.array(u)); o = np.argsort(th); K.append((c, d, u, v_, np.r_[th[o] - 2 * math.pi, th[o], th[o] + 2 * math.pi], np.tile((q @ np.array(d))[o], 3), np.tile(np.hypot(q @ np.array(u), q @ np.array(v_))[o], 3)))
    bm.free()
    for ob in (lo, hi):
        for c, d, u, v_, th, ax, ra in K:
            for v in ob.data.vertices:
                p = v.co - c; t = p.dot(d)
                if p.length > .20 or not -.13 < t < .04: continue
                x, y = p.dot(u), p.dot(v_); r = math.hypot(x, y); g = math.atan2(y, x); b = float(np.interp(g, th, ax)) - t; big = float(np.interp(g, th, ra)) + .0008 + .42 * max(0, b - back * 1.45)
                if .01 < big < r < float(ra.max()) + .045: v.co += (u * x + v_ * y) / r * (big - r)
        ob.data.update()
def base(s, mat, length, amp=.60, cuffs=None, skin_=0, chest=.07, vee=None, shin=False, **k):
    """웃옷 한 벌을 짓고 다린다 → (성긴 것, 고운 것, 자락 끝). skin_ = 드러난 팔(1 팔뚝, 2 어깨까지), vee = 앞섶을 V로 튼 자리"""
    m = s.m; lo, hi = top(s, proxy(m, .006), length, **k); press(s, lo, hi, amp); bare(s, arms=skin_, chest=chest, vee=vee, legs_=shin)
    if vee: [vcut(o, *vee, m.j['neck'].y + .004) for o in (lo, hi)]
    [even(o, 8, lambda c: c.z > m.j['l-shoulder'].z - .02 and abs(c.x) < .16) for o in (lo, hi)]; garment(s, 'tunic', lo, hi, mat(lo['hem']) if callable(mat) else mat, panels(m), skirt=1.0)
    if cuffs: noedge(hi, onarm(m)); tuckcuff(m, lo, hi, .030); a, b = cuff(m, lo, .030, .0085, .010, fine(s, 1, 2)); garment(s, 'cuff', a, b, cuffs, lambda c, n: 0 if n.z < 0 else 1, dens=1.0)
    return lo, hi, lo['hem']
def vneck(s, low=.080, wide=.066, up=.030): z = s.m.j['neck'].z; return Vector((-.004, 0, z - low)), Vector((wide, 0, z + up)), Vector((-wide, 0, z + up))
def crossback(s, objs, mat, x0, z0, x1, z1, width=.026, thick=.0045):
    """가슴판 어깨끈: 어깨를 넘어 등에서 엇갈린다"""
    sh = s.m.j['l-shoulder']; ny = s.m.j['neck'].y
    for g in (1, -1): layon(s, objs, [('f', g * x0, z0 - .012), ('f', g * (x0 + .012), (z0 + sh.z) / 2 + .02), ('t', g * (x0 + .022), ny + .004), ('b', g * x0 * .75, sh.z - .03), ('b', g * (x0 * .75 - (x0 * .75 + x1) * .5), (sh.z + z1) / 2), ('b', -g * x1, z1)], mat, width, thick, lift=.002 + .002 * (g > 0))

def haemi(s, R):
    """해미(밥집): 겨자빛 치마저고리에 소매를 걷고, 단을 두른 흰 앞치마를 가슴까지 둘렀다. 붉은 띠는 등 뒤에서 나비로 묶었다"""
    m = s.m; j = m.j; red, must, white = (.68, .24, .17), (.84, .60, .25), (.93, .89, .80); lo, hi, hem = base(s, lambda hem: dye(must, red, .022, cream2, pat=.030, grad=(hem, hem + .55), seed=1), .62, .55, dye(white, red, .005, lines=False, seed=3), 1, rows=3, loose=.012, sleeve=.10, arms=.020, flare=.016, slack=.08, bell=dict(nf=10, amp=.026, flare=.085, seed=1)); O_ = [hi, lo]; bz = lo['belt']; sh = j['l-shoulder'].z
    trousers(s, dye((.55, .46, .38), seed=2), hem, up=.08, loose=.004); shoes(s, hide((.46, .27, .16), seed=3), .14, 0); mt = dye(white, red, .010, (.95, .72, .40), seed=9, inset=.010, soft=.4, light=.5, deep=(.72, .66, .74)); z0 = sh - .088; a, b = drop(s, O_, mt, z0, bz - .01, lambda t: .078 + .050 * t, flare=0, amp=.001, corner=0, nu=8, nv=6, skirt=None, gap=.007); c, d = drop(s, O_, mt, bz + .012, hem + .10, lambda t: .165 + .045 * t, flare=.014, amp=.010, nf=5, seed=2, corner=.16)
    crossback(s, [hi, b], dye(white, seed=9, soft=.4), .070, z0, .055, bz + .01, .024); sash = dye(red, seed=6, soft=.7); bigbelt(s, [hi, lo, b, d], bz + .004, sash, width=.044, thick=.008, tail=False); K = spot(s, [treeof(p.hi) for p in s.parts if p.name in ('belt', 'tunic')], 'b', 0, bz + .004); knotbow(s, K, math.pi, [hi, lo, d], sash, .078, .052)

def nuri(s, R):
    """누리(장터 상인): 금단 두른 포도줏빛 긴 배자를 풀어 헤치고, 불룩한 배에 짙푸른 띠를 둘렀다. 깃 꽂은 챙모자"""
    m = s.m; j = m.j; wine, gold, green = (.52, .13, .17), (.88, .68, .32), (.20, .40, .32); lo, hi, hem = base(s, lambda hem: dye((.90, .74, .42), (.60, .30, .16), .016, cream2, grad=(hem, hem + .5), seed=1), .27, .62, loose=.016, arms=.036, sleeve=.94, flare=.018, slack=.12, bell=dict(nf=8, amp=.012, gap=.016, flare=.036, seed=1, rows=(6, 32))); O_ = [hi, lo]; bz = lo['belt']; brass = shine((.90, .70, .32)); trousers(s, dye((.30, .24, .25), seed=2, grad=(.2, .7)), hem, up=.33); shoes(s, hide((.33, .20, .14), seed=3, grad=(0, .22)), .30, .055)
    sash = dye(green, gold, .008, cream2, lines=False, inset=.004, seed=6); bigbelt(s, O_, bz - .012, sash, width=.082, thick=.011, tail=False); cutaway(s.parts[-1], lambda c: c.y < 0 and abs(c.x) < .096); girth = s.parts[-1].hi; K = spot(s, [treeof(girth)], 'f', .046, bz - .014); a, b = knot(K + Vector((0, -.004, 0)), .017, 4); add2(s, 'gor', a, b, sash, rigid={'spine_01': .5, 'pelvis': .5}); ends(s, K, O_, sash, ((.012, .21), (-.016, .27)), .052, 0.0, 'ends', 1.0)
    vl, vh = vestof(s, lo, hi, dye(wine, gold, .019, (1, .92, .66), pat=.026, grad=(hem - .1, hem + .6), seed=4, light=.5), gap=.034, open_=.078, rows=7, flare=.015, pit=.175, shoulder=.016, under=[girth, s.parts[[q.hi for q in s.parts].index(girth)].lo], away=.012, bell=dict(nf=9, amp=.016, gap=.034, flare=.056, seed=4, rows=(7, 40))); s.skirt_from([vl], lo['hip'] + .02, min(v.co.z for v in vl.data.vertices)); furry = dye((.86, .76, .60), seed=5, soft=.7, light=.6, deep=(.62, .50, .46)); fursel(s, vh, furry, .026, lambda p, d, n: p.z > j['l-shoulder'].z - .11 and abs(p.x) < .125, fall=.10, point=.8, step=.020)
    P, O = girdle(s, [vh, hi], bz - .05, 40, .02); bag(s, P, O, 32, hide((.50, .30, .17), seed=7), brass, (.125, .055, .125), .02); baldric(s, [vh, vl, hi], hide((.36, .20, .13), seed=5), brass, side=-1, width=.026, thick=.005, end=bz - .04); bycocket(s, green, gold, dye((.90, .34, .22), seed=9, soft=.9))

def beom(s, R):
    """범(은퇴한 광부): 빛바랜 쪽빛 두건과 어깨 덮개, 닳은 가죽 조끼, 엉덩이 가죽. 다친 무릎에는 천을 감았다"""
    m = s.m; j = m.j; slate, lea = (.31, .40, .50), (.45, .31, .21); lo, hi, hem = base(s, lambda hem: dye((.62, .62, .58), slate, .020, (.80, .76, .62), lines=False, grad=(hem, hem + .5), seed=1), .28, .72, loose=.016, arms=.022, sleeve=.92, flare=.020, slack=.09, bell=dict(nf=9, amp=0.014, gap=0.015, flare=0.044, seed=2, rows=(6, 32))); O_ = [hi, lo]; bz = lo['belt']; iron = shine((.60, .56, .50)); trousers(s, dye((.38, .34, .33), seed=2, grad=(.2, .7)), hem, up=.33); shoes(s, hide((.36, .24, .16), seed=3, grad=(0, .22)), .27, .045)
    vl, vh = vestof(s, lo, hi, hide(lea, seed=6, soft=1.0, light=.9), gap=.027, open_=.016, rows=3); dark = hide((.30, .20, .14), seed=5, edge=.006); O2 = [vh, vl, hi, lo]; bigbelt(s, O2, bz, dark, brass=iron); studs(s, [vh, vl], [bz + .06, bz + .115, bz + .17], iron, .0095, .030); hipleather(s, [vh, hi], bz - .018, hide((.42, .28, .19), seed=9), .27)
    H_ = [o for q in s.parts if q.name == 'hose' for o in (q.lo, q.hi)]; wrapped(s, H_, 'knee', .0, 1.0, dye((.88, .84, .74), seed=8, soft=.9), .006, 5, sides=(-1,), nv=10, squeeze=H_); wrapped(s, [lo], 'arm', .55, .93, hide((.40, .27, .18), seed=11), .0055, name='bracer')
    mantle(s, O2, dye(slate, (.72, .70, .60), .010, lines=False, seed=4, soft=.8), .085, flare=.026, amp=.013, nf=9, follow=.70); cowl(s, O2, dye(slate, seed=4, soft=.9, light=.6))

def dodam(s, R):
    """도담(대장장이): 소매 없는 삼베 웃옷에 두꺼운 가죽 앞치마, 팔뚝 가죽. 걷어붙인 팔에 그을음"""
    m = s.m; j = m.j; brown = (.47, .28, .165); lo, hi, hem = base(s, lambda hem: dye((.88, .80, .66), (.24, .44, .48), .016, (.95, .88, .70), lines=False, grad=(hem, hem + .4), seed=1), .17, .55, None, 2, .09, loose=.010, arms=.012, sleeve=-.93, flare=.016, slack=.07, rows=4, neck=.004, vneck=.50, bell=dict(nf=8, amp=0.014, gap=0.015, flare=0.03, seed=3, rows=(4, 24))); O_ = [hi, lo]; bz = lo['belt']; sh = j['l-shoulder'].z; iron = shine((.62, .60, .60)); trousers(s, dye((.27, .29, .36), seed=2, grad=(.2, .7)), hem, up=.36, loose=.012, puff=.022); s.pad = .008; shoes(s, hide((.30, .19, .14), seed=3, grad=(0, .22)), .30, .055)
    mt = hide(brown, seed=9, soft=1.0, light=1.0, edge=.010); z0 = sh - .080; a, b = drop(s, O_, mt, z0, bz - .012, lambda t: .080 + .055 * t ** 1.4, flare=0, amp=.001, corner=0, nu=8, nv=6, skirt=None, gap=.009); H_ = [q.hi for q in s.parts if q.name == 'hose']; c, d = drop(s, [*O_, *H_], mt, bz + .012, j['l-knee'].z + .070, lambda t: .150 + .026 * t, flare=.018, amp=.008, nf=3, seed=2, corner=.12, gap=.010); chainto(s, [lo], j['l-knee'].z + .070); dark = hide((.27, .17, .12), seed=5, edge=.006); crossback(s, [hi, b], dark, .072, z0, .050, bz + .01, .028, .005); P, O = bigbelt(s, [hi, lo, b, d], bz + .004, dark, width=.050, thick=.009, brass=iron, plate=(.056, .054))
    for x in (.066, -.066): h = spot(s, [treeof(b)], 'f', x, z0 - .014); q = torus('toggle', h + Vector((0, -.006, 0)), .010, .0036, (math.pi / 2, 0, 0), 14, 6); s.add('toggle', q, subdivided(q, 1), iron, dens=1, uv='smart', rigid={'spine_03': 1})
    wrapped(s, [m_ for m_ in O_], 'arm', .40, .94, hide((.36, .22, .14), seed=11), .0065, name='bracer'); bag(s, P, O, 31, hide((.40, .25, .15), seed=7), iron, (.080, .045, .095), .040)

def hansol(s, R):
    """한솔(나무꾼): 풀빛 웃옷에 두툼한 털 조끼, 걷은 소매, 넓은 가죽띠"""
    m = s.m; j = m.j; green = (.36, .47, .25); lo, hi, hem = base(s, lambda hem: dye(green, CREAM, .020, (.62, .34, .20), pat=.034, grad=(hem, hem + .5), seed=1), .28, .66, dye((.46, .57, .33), seed=3), 1, loose=.016, arms=.026, sleeve=.14, flare=.020, slack=.10, bell=dict(nf=10, amp=0.016, gap=0.018, flare=0.048, seed=4, rows=(6, 32))); O_ = [hi, lo]; bz = lo['belt']; brass = shine((.80, .60, .32)); trousers(s, dye((.42, .33, .25), seed=2, grad=(.2, .7)), hem, up=.33); fur_ = dye((.83, .70, .50), seed=5, soft=1.0, light=.9, deep=(.62, .52, .50))
    shoes(s, hide((.42, .26, .15), seed=3, grad=(0, .24)), .33, 0); vl, vh = vestof(s, lo, hi, hide((.50, .32, .19), seed=6, soft=1.0, light=.9), gap=.036, open_=.050, rows=2, flare=.012, shoulder=.030, pit=.19, away=.012, bell=dict(nf=8, amp=.010, gap=.030, flare=.026, seed=6, rows=(3, 16))); sh = j['l-shoulder']; hole_ = lambda p: abs(p.x) > .135 and p.z > sh.z - .22; fursel(s, vh, fur_, .036, lambda p, d, n: p.z > sh.z - .06 and abs(p.x) < .15, fall=.10, step=.026); fursel(s, vh, fur_, .021, lambda p, d, n: hole_(p), fall=.30, seed=1, step=.020); fursel(s, vh, fur_, .021, lambda p, d, n: p.z < bz - .05, fall=.5, seed=2, step=.020); fursel(s, vh, fur_, .019, lambda p, d, n: bz + .045 <= p.z <= sh.z - .06 and abs(p.x) < .13 and p.y < 0, fall=.3, seed=3, step=.020)
    b_ = [q for q in s.parts if q.name == 'boots'][0]; [fursel(s, b_.hi, fur_, .028, lambda p, d, n, g=g: p.x * g > 0 and p.z > .28, fall=1.2, inn=.2, seed=5 + g, step=.024, skirt=None, rigid=f'calf_{"l" if g > 0 else "r"}') for g in (1, -1)]
    dark = hide((.31, .19, .12), seed=5, edge=.007); P, O = bigbelt(s, [vh, vl, hi, lo], bz, dark, width=.062, thick=.010, brass=brass, plate=(.070, .066)); bag(s, P, O, 9, hide((.54, .34, .20), seed=7), brass, (.120, .055, .125), .045); wrapped(s, [lo], 'arm', .52, .94, hide((.40, .25, .15), seed=11), .0065, name='bracer')

def dolmi(s, R):
    """돌미(석공): 돌가루 앉은 잿빛 웃옷, 무릎까지 오는 투박한 앞치마, 팔뚝에 감은 천"""
    m = s.m; j = m.j; lo, hi, hem = base(s, lambda hem: dye((.70, .64, .54), (.42, .44, .48), .018, (.86, .80, .66), lines=False, grad=(hem, hem + .5), seed=1), .22, .66, dye((.78, .72, .62), seed=3), 1, loose=.016, arms=.028, sleeve=.06, flare=.018, slack=.10, neck=.010, bell=dict(nf=9, amp=0.014, gap=0.015, flare=0.036, seed=5, rows=(5, 28))); O_ = [hi, lo]; bz = lo['belt']; iron = shine((.58, .56, .54)); trousers(s, dye((.42, .40, .42), seed=2, grad=(.2, .7)), hem, up=.33); shoes(s, hide((.40, .29, .20), seed=3, grad=(0, .2)), .20, .03)
    c, d = drop(s, [*O_, *[q.hi for q in s.parts if q.name == 'hose']], hide((.55, .42, .28), seed=9, soft=1.0, light=1.0, edge=.011), bz + .012, j['l-knee'].z - .01, lambda t: .185 + .020 * t, flare=.016, amp=.010, nf=4, seed=2, corner=.20, gap=.010); chainto(s, [lo], j['l-knee'].z - .01); dark = hide((.33, .23, .16), seed=5, edge=.007); P, O = bigbelt(s, [hi, lo, d], bz + .004, dark, width=.056, thick=.010, brass=iron, plate=(.060, .058)); bag(s, P, O, 31, hide((.46, .33, .22), seed=7), iron, (.100, .050, .105), .042); linen = dye((.90, .85, .74), seed=8, soft=.9); wrapped(s, [lo], 'arm', .22, .95, linen, .0055, 7)
    H_ = [o for q in s.parts if q.name == 'hose' for o in (q.lo, q.hi)]; wrapped(s, H_, 'calf', .16, .64, dye((.80, .74, .62), seed=8, soft=.9), .006, 6, squeeze=H_)

def towel(s, objs, mat, x=.075, ln=.22, width=.075):
    """목에 건 수건: 뒷목을 돌아 가슴 양쪽으로 늘어진다"""
    j = s.m.j; ny, nz, sh = j['neck'].y, j['neck'].z, j['l-shoulder'].z; T = [treeof(o) for o in objs]; body = s.m.bvh(('body',)); side = lambda g: [('f', g * x, nz - ln * k) for k in ((1.0, .55, .28) if g > 0 else (.86, .50, .26))] + [('t', g * (x - .006), ny - .012)]; bk = lambda x_: ('b', x_, nz + .006 - abs(x_) * .1)
    layon(s, objs, side(1) + [bk(.040), bk(0), bk(-.040)] + side(-1)[::-1], mat, lambda t: width * (1 - .38 * math.exp(-((t - .5) / .20) ** 2)), .0065, 'towel', 30, 3, .32, lift=.003)

def bori(s, R):
    """보리(아이): 물려 입어 헐렁한 하늘빛 웃옷에 걷어 접은 소매, 노란 목도리, 짧은 바지"""
    m = s.m; j = m.j; sky, sun = (.38, .60, .74), (.96, .74, .26); lo, hi, hem = base(s, lambda hem: dye(sky, CREAM, .016, (.92, .60, .30), pat=.026, grad=(hem, hem + .35), seed=1), .165, .70, dye(CREAM, seed=3), 1, shin=True, loose=.020, arms=.030, sleeve=.22, flare=.020, slack=.12, rows=5, bell=dict(nf=8, amp=0.014, gap=0.018, flare=0.042, seed=6, rows=(5, 28))); O_ = [hi, lo]; bz = lo['belt']; kz = j['l-knee'].z; trousers(s, dye((.56, .42, .28), CREAM, .010, lines=False, seed=2), hem, bottom=kz - .02, up=.20, loose=.022); shoes(s, hide((.52, .32, .19), seed=3, grad=(0, .16)), .17, .035)
    P, O = bigbelt(s, O_, bz, hide((.44, .28, .17), seed=5, edge=.005), width=.030, thick=.006, brass=shine(), plate=(.032, .032)); bag(s, P, O, 9, hide((.60, .40, .24), seed=7), shine(), (.070, .038, .075), .030); tied(s, O_, dye(sun, seed=6, soft=.8, light=.6), ((.066, .021, .019, 0.0, .11, .000), (.054, .016, .015, 2.1, .10, .012)), ((.026, .13), (-.022, .17)), .022, .044)

def f2(s, R):
    """고은(약초 할멈): 쑥빛 저고리에 흰 동정, 자줏빛 긴 치마, 어깨에 두른 숄, 약초가 비어져 나온 망태"""
    m = s.m; j = m.j; sage, plum, moss = (.62, .70, .52), (.50, .34, .44), (.36, .43, .28); V_ = vneck(s, .070, .056, .026); lo, hi, hem = base(s, lambda hem: dye(sage, plum, .016, cream2, lines=False, grad=(hem, hem + .5), seed=1, low=(hem + .56, plum)), .56, .60, None, 0, .13, V_, rows=3, loose=.014, arms=.026, sleeve=.92, flare=.014, slack=.09, bell=dict(nf=11, amp=.024, flare=.070, seed=1)); O_ = [hi, lo]; bz = lo['belt']; trousers(s, dye((.70, .66, .58), seed=2), hem, up=.08, loose=.004); shoes(s, hide((.42, .28, .19), seed=3), .12, 0)
    laced(s, O_, V_, hide((.40, .26, .17), seed=8, edge=.02), shine((.86, .66, .34)), 3); sash = dye(moss, sage, .004, lines=False, inset=.004, seed=6); P, O = bigbelt(s, O_, bz, sash, width=.050, thick=.008, tail=False); bag(s, P, O, 9, dye((.72, .58, .36), (.46, .33, .20), .008, lines=False, seed=7), shine((.60, .42, .24)), (.130, .062, .120), .060); q = P[9] + O[9] * .040 - Z * .012; r = np.random.default_rng(4); side = Z.cross(O[9]); tufts(s, [(q + side * float(x) + O[9] * float(r.uniform(-.014, .014)), (Z + side * float(x) * 9 + O[9] * float(r.uniform(-.1, .5))).normalized(), O[9], float(r.uniform(.060, .095)), .026, .012) for x in np.linspace(-.042, .042, 9)], dye((.42, .60, .28), seed=8, soft=1.0, light=.8), 'leaf', skirt=None, rigid={'pelvis': 1})
    shawl = dye((.88, .80, .66), plum, .010, (.62, .70, .46), pat=0, seed=10, soft=.7, inset=.006); a, b = mantle(s, O_, shawl, .150, gap=.012, flare=.030, amp=.012, open_=(.16, .62), low=.030, back=.09, cols=36, rows=9, follow=.62); outside(s, b, [hi], .010, 30, arms=True); calm(b, 4); outside(s, b, [hi], .008, 6, arms=True); outside(s, a, [lo, hi], .010, 3, arms=True); fr = edging(b, .017, lambda p, d, n: d.z < -.35); tufts(s, [(p - d * .004, (d * .4 - Z).normalized(), n, .030, .0085, .002) for p, d, n in fr], dye((.88, .80, .66), seed=11), 'fur', skirt=None, w=lambda s, co, W: drape(s, W, .62), arch=.1)

def m1(s, R):
    """두레(농부): 걷어붙인 옅은 하늘빛 일옷, 통 넓은 바지에 각반, 목수건, 등에 걸친 밀짚모자"""
    s.pad = .009; m = s.m; j = m.j; V_ = vneck(s, .095, .060, .030); lo, hi, hem = base(s, lambda hem: dye((.58, .69, .74), (.34, .42, .52), .014, CREAM, lines=False, grad=(hem, hem + .5), seed=1), .20, .72, dye((.70, .79, .82), seed=3), 1, .15, V_, loose=.018, arms=.028, sleeve=.10, flare=.020, slack=.11, rows=5, bell=dict(nf=9, amp=0.014, gap=0.015, flare=0.04, seed=7, rows=(5, 28))); O_ = [hi, lo]; bz = lo['belt']; trousers(s, dye((.70, .59, .42), seed=2, grad=(.2, .8)), hem, up=.33, loose=.016, puff=.032); shoes(s, hide((.45, .30, .19), seed=3, grad=(0, .2)), .20, 0); H_ = [o for q in s.parts if q.name == 'hose' for o in (q.lo, q.hi)]; wrapped(s, H_, 'calf', .22, .76, dye((.86, .78, .62), seed=8, soft=.9), .006, 7, squeeze=H_)
    rope = dye((.52, .36, .22), seed=5, soft=.8); P, O = bigbelt(s, O_, bz, rope, width=.034, thick=.009, tail=False); K = spot(s, [treeof(s.parts[-1].hi)], 'f', -.045, bz); a, b = knot(K + Vector((0, -.003, 0)), .012, 4); add2(s, 'gor', a, b, rope, rigid={'spine_01': .5, 'pelvis': .5}); ends(s, K, O_, rope, ((.010, .12), (-.012, .16)), .022, 0.0, 'ends', 1.0); bag(s, P, O, 31, dye((.62, .50, .34), (.40, .30, .20), .008, lines=False, seed=7), shine((.60, .42, .24)), (.100, .050, .110), .042)
    tied(s, O_, dye((.70, .28, .20), CREAM, .006, lines=False, seed=12, soft=.8, light=.6), ((.070, .021, .018, 0.0, .11, .000), (.057, .016, .014, 2.1, .10, .010)), ((.022, .085), (-.020, .110)), .012, .044)

def f1(s, R):
    """샘(빨래하는 이): 물 빠진 장밋빛 치마에 쪽빛 조끼, 걷은 소매와 흰 앞치마, 푸른 띠"""
    m = s.m; j = m.j; rose, blue, white = (.82, .55, .52), (.27, .40, .54), (.94, .91, .85); lo, hi, hem = base(s, lambda hem: dye(rose, white, .020, blue, grad=(hem, hem + .6), seed=1), .68, .55, dye(white, seed=3), 1, .09, rows=3, loose=.004, arms=.022, sleeve=.12, flare=.014, slack=.0, neck=.018, vneck=.55, bell=dict(nf=10, amp=.026, flare=.080, seed=1)); O_ = [hi, lo]; bz = lo['belt']; trousers(s, dye((.80, .74, .68), seed=2), hem, up=.08, loose=.004); shoes(s, hide((.48, .32, .22), seed=3), .13, 0); a, b = collar(m, .018, up=.012, vneck=.55); garment(s, 'smock', a, b, dye(white, seed=11, soft=.4), lambda c, n: int(c.x > 0), dens=1.2)
    vl, vh = vestof(s, lo, hi, dye(blue, (.90, .80, .58), .009, lines=False, seed=4, light=.6), gap=.022, open_=.016, rows=0, scoop=(.092, .105), shoulder=.002); O2 = [vh, vl, hi, lo]; mt = dye(white, blue, .008, inset=.012, lines=False, seed=9, soft=.4, light=.5, deep=(.72, .68, .78)); c, d = drop(s, O2, mt, bz + .012, hem + .16, lambda t: .135 + .040 * t, flare=.014, amp=.009, nf=4, seed=2, corner=.24); sash = dye(blue, seed=6, soft=.7); bigbelt(s, [*O2, d], bz + .004, sash, width=.036, thick=.007, tail=False); K = spot(s, [treeof(p.hi) for p in s.parts if p.name in ('belt', 'tunic', 'vest')], 'b', 0, bz + .004); knotbow(s, K, math.pi, [*O2, d], sash, .066, .042, ((.026, .22), (-.030, .28)))

def m2(s, R):
    """아람(문지기): 누빈 속갑옷 위에 구름 문장을 새긴 쪽빛 겉옷, 쇠 투구, 가죽띠"""
    m = s.m; j = m.j; navy, gold = (.20, .32, .50), (.86, .70, .38); lo, hi = top(s, proxy(m, .006), .30, bell=dict(nf=9, amp=.012, gap=.014, flare=.040, seed=1, rows=(6, 32)), loose=.018, arms=.022, sleeve=.93, flare=.018, slack=.07); press(s, lo, hi, .30); quiltline(hi, m); settle_near(lo, hi); hem = lo['hem']; O_ = [hi, lo]; bz = lo['belt']; bare(s); garment(s, 'tunic', lo, hi, dye((.76, .66, .47), (.46, .31, .20), .012, lines=False, grad=(hem, hem + .5), seed=1), panels(m), skirt=1.0); brass = shine((.86, .68, .34)); iron = shine((.60, .63, .68), True); trousers(s, dye((.30, .30, .36), seed=2, grad=(.2, .7)), hem, up=.33); shoes(s, hide((.30, .20, .15), seed=3, grad=(0, .24)), .34, .06)
    sh = j['l-shoulder'].z; vl, vh = vestof(s, lo, hi, dye(navy, CREAM, .014, gold, grad=(hem, hem + .6), seed=4, light=.6, mark=starmark(0, sh - .135, 1.9), markc=(.94, .90, .80)), gap=.026, open_=0, rows=5, flare=.015, bell=dict(nf=9, amp=.014, gap=.030, flare=.046, seed=1, rows=(6, 32))); O2 = [vh, vl, hi, lo]; dark = hide((.32, .19, .13), seed=5, edge=.007); P, O = bigbelt(s, O2, bz, dark, width=.054, thick=.009, brass=brass, plate=(.058, .056)); bag(s, P, O, 9, hide((.46, .29, .18), seed=7), brass, (.100, .050, .110), .042); wrapped(s, [lo], 'arm', .48, .95, hide((.38, .23, .15), seed=11), .0065, name='bracer')
    pauldrons(s, O2, hide((.38, .23, .15), seed=13, edge=.008), brass); ringscarf(s, O2, dye((.66, .30, .22), seed=12, soft=.8), ((.082, .022, .019, 0.0, .10, .000), (.068, .017, .015, 2.1, .10, .012))); kettle(s, iron, brass)

def pauldrons(s, objs, mat, brass):
    """어깨받이: 두꺼운 가죽판 두 장이 겉옷 위로 어깨를 덮는다. 둘레는 팔을 도는 한 원이라 앞뒤 끝이 가슴에 끌려가지 않는다"""
    m = s.m; T = [treeof(o) for o in objs]; G = np.linspace(-1.25, 1.25, 23); F = np.stack([G * 0 + 1, np.cos(G), np.sin(G)], 1); ts = np.linspace(-.056, .090, 9)
    for sd in (1, -1):
        a, e, w = arm(m, sd); d = (e - a).normalized(); C = a + d * .024; up = (Z - d * Z.dot(d)).normalized(); fr = d.cross(up) * (1 if d.cross(up).y < 0 else -1); K = []
        for t in ts: q = np.array([around(T, C + d * float(t), up * math.cos(g) + fr * math.sin(g), .15) for g in G]); q = np.minimum(q, np.quantile(q, .55) + .014); c = np.linalg.lstsq(F, q, rcond=None)[0]; c[0] += max(0, float(np.quantile(q - F @ c, .92))); K.append(c)
        K = np.array(K)
        for _ in range(3): K[1:-1] = K[1:-1] * .5 + (K[:-2] + K[2:]) * .25
        for k, (t0, t1, half, lift) in enumerate(((-.056, .044, 1.32, .012), (.026, .086, 1.18, .007))):
            def f(u, v, t0=t0, t1=t1, half=half, k=k, lift=lift, K=K): x = u * 2 - 1; g = x * half; mid = t0 + (t1 - t0) * .60; t = mid + (t0 + (t1 - t0) * v - mid) * (1 - .55 * abs(x) ** 3.4); c = [np.interp(t, ts, K[:, i]) for i in range(3)]; r = c[0] + c[1] * math.cos(g) + c[2] * math.sin(g) + lift + (.010 * math.sin(math.pi * min(1, v * .92)) if k == 0 else .004 * v) * (1 - abs(x) ** 3) + .0025 * max(0, (v - .88) / .12); return C + d * t + (up * math.cos(g) + fr * math.sin(g)) * float(r)
            A, Bb = patch(f'shoulder{k}', f, 12, 5), patch(f'shoulder{k}_hi', f, 60, 40); add2(s, f'shoulder{k}', A, Bb, mat, rigid={f'upperarm_{"l" if sd > 0 else "r"}': .62 if k == 0 else .85, f'clavicle_{"l" if sd > 0 else "r"}': .38 if k == 0 else .15})
            q = f(.5, .60); n = (q - (C + d * .02)).normalized(); b = torus('toggle', q + n * .002, .0058, .0052, tuple(n.to_track_quat('Z', 'Y').to_euler()), 12, 6); s.add('toggle', b, subdivided(b, 1), brass, dens=1, uv='smart', rigid={f'upperarm_{"l" if sd > 0 else "r"}': .62 if k == 0 else .85, f'clavicle_{"l" if sd > 0 else "r"}': .38 if k == 0 else .15})
