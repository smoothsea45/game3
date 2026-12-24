"""사람 몸 만들기: MakeHuman(CC0) 기본 몸 + 변형을 섞어 나이·성별·체격·이목구비가 다른 사람을 만든다 (numpy만).
자료: `pip download anny --no-deps` 를 풀면 나오는 anny/data/mpfb2 (CC0). 자리는 환경변수 MPFB."""
import os, gzip, json, functools
import numpy as np

MPFB = os.environ.get('MPFB', '/tmp/claude-0/s/214790760411/scratchpad/dl/an/anny/data/mpfb2')
NV = 19158

@functools.lru_cache(None)
def target(path):
    f = f'{MPFB}/targets/{path}.target.gz'
    if not os.path.exists(f): return None
    idx, d = [], []
    for L in gzip.open(f, 'rt'):
        if not L.strip() or L[0] == '#': continue
        a = L.split(); idx.append(int(a[0])); d.append([float(x) for x in a[1:4]])
    return np.array(idx, int), np.array(d, float).reshape(-1, 3)

@functools.lru_cache(None)
def base():
    """verts(데시미터, y 위, +z 앞) uvs, faces[(무리, [v..], [vt..])]"""
    v, vt, faces, g = [], [], [], None
    for L in open(f'{MPFB}/3dobjs/base.obj'):
        a = L.split()
        if not a: continue
        if a[0] == 'v': v.append([float(x) for x in a[1:4]])
        elif a[0] == 'vt': vt.append([float(x) for x in a[1:3]])
        elif a[0] == 'g': g = a[1]
        elif a[0] == 'f':
            q = [x.split('/') for x in a[1:]]
            faces.append((g, [int(x[0]) - 1 for x in q], [int(x[1]) - 1 for x in q]))
    return np.array(v), np.array(vt), faces

@functools.lru_cache(None)
def groups():
    G = json.load(open(f'{MPFB}/mesh_metadata/basemesh_vertex_groups.json'))
    return {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in G.items()}

@functools.lru_cache(None)
def weights():
    W = json.load(open(f'{MPFB}/rigs/standard/weights.game_engine.json'))['weights']
    names = sorted(W); M = np.zeros((NV, len(names)), np.float32)
    for j, n in enumerate(names):
        for i, w in W[n]: M[i, j] = w
    M /= np.maximum(M.sum(1, keepdims=True), 1e-6)
    return names, M

def _part(x, stops):
    """x(0~1)를 [(값, 이름)..] 사이에서 두 이름의 비율로"""
    for (a, na), (b, nb) in zip(stops, stops[1:]):
        if x <= b: k = (x - a) / (b - a); return {na: 1 - k, nb: k}
    return {stops[-1][1]: 1.0}

def human(male=1.0, age=0.5, muscle=0.5, weight=0.5, height=0.5, proportions=0.6, asian=0.6, cup=0.5, firm=0.5, details=None):
    """age: 0.19=아이(12살쯤) 0.5=젊은이(25) 1=노인(90). 돌려줌: verts(미터, 발바닥 y=0, +z 앞)"""
    v = base()[0].copy()
    def add(path, w):
        if abs(w) < 1e-4: return
        t = target(path)
        if t is not None: v[t[0]] += t[1] * w
    G = {'male': male, 'female': 1 - male}
    A = _part(age, [(0, 'baby'), (0.1875, 'child'), (0.5, 'young'), (1.0, 'old')])
    M = _part(muscle, [(0, 'minmuscle'), (0.5, 'averagemuscle'), (1, 'maxmuscle')])
    W = _part(weight, [(0, 'minweight'), (0.5, 'averageweight'), (1, 'maxweight')])
    C = _part(cup, [(0, 'mincup'), (0.5, 'averagecup'), (1, 'maxcup')]); F = _part(firm, [(0, 'minfirmness'), (0.5, 'averagefirmness'), (1, 'maxfirmness')])
    H = ('minheight', (0.5 - height) * 2) if height < 0.5 else ('maxheight', (height - 0.5) * 2)
    P = ('uncommonproportions', (0.5 - proportions) * 2) if proportions < 0.5 else ('idealproportions', (proportions - 0.5) * 2)
    for g, gw in G.items():
        for a, aw in A.items():
            for r, rw in (('asian', asian), ('caucasian', 1 - asian)): add(f'macrodetails/{r}-{g}-{a}', gw * aw * rw)
            for m, mw in M.items():
                for w, ww in W.items():
                    k = gw * aw * mw * ww
                    if k < 1e-4: continue
                    add(f'macrodetails/universal-{g}-{a}-{m}-{w}', k)
                    add(f'macrodetails/height/{g}-{a}-{m}-{w}-{H[0]}', k * H[1])
                    add(f'macrodetails/proportions/{g}-{a}-{m}-{w}-{P[0]}', k * P[1])
                    if g == 'female':
                        for c, cw in C.items():
                            for f, fw in F.items(): add(f'breast/{g}-{a}-{m}-{w}-{c}-{f}', k * cw * fw)
    for path, w in (details or {}).items():
        # 'nose/nose-hump' : -1~1 → decr/incr (또는 이름 그대로), 'l-..'은 양쪽에
        opts = [('decr', 'incr'), ('down', 'up'), ('in', 'out'), ('backward', 'forward'), ('concave', 'convex'), ('compress', 'uncompress')]
        names = [path, path.replace('/l-', '/r-')] if '/l-' in path else [path]
        for p in names:
            if target(p) is not None: add(p, w); continue
            for lo, hi in opts:
                if target(f'{p}-{lo}') is not None or target(f'{p}-{hi}') is not None: add(f'{p}-{lo if w < 0 else hi}', abs(w)); break
            else: raise KeyError(p)
    ground = v[groups()['joint-ground']].mean(0)[1]
    v[:, 1] -= ground
    # 발바닥을 정확히 0으로
    body = v[groups()['body']]; v[:, 1] -= body[:, 1].min()
    return v * 0.1

def joints(v):
    g = groups()
    return {k[6:]: v[i].mean(0) for k, i in g.items() if k.startswith('joint-')}

def unit(name, race='asian'):
    """표정 변형 (정점 번호, 미터 변위)"""
    t = target(f'expression/units/{race}/{name}')
    return t[0], t[1] * 0.1
