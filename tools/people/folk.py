"""사람들 재단서: 몸·얼굴·옷차림. 옷은 중세 유럽 농촌·광산 마을 차림을 따른다
(무릎 위 웃옷 튜닉 + 다리통 hose + 뒤집어 꿰맨 가죽신/장화 + 어깨 덮개 달린 두건 gugel + 광부 엉덩이 가죽 Arschleder)."""
import math, numpy as np
from mathutils import Vector
import mh, wear, skin, hair
from wear import *
import build as B, time
T0 = [time.time()]
def lap(n): t = time.time(); print('   ', n, round(t - T0[0], 1)); T0[0] = t

THIN = dict(gap=.0125, width=.0165, thick=.0030, layers=3, vary=.55, tip=.10, sway=.07)      # 모자 밑으로 드러난 뒷머리: 가는 다발을 겹쳐야 종이 띠 같지 않다
FOLK = {
    'hero': dict(size=2048, body=dict(male=1, age=.50, muscle=.60, weight=.48, height=.58, asian=.55), skin=dict(tone=(.72, .525, .415), age=.40, stubble=.45, dirt=.22, blush=.55, brow=(.09, .06, .04), scalp=(.10, .07, .05), scalp_line=-.014, seed=3), eyes=(.25, .15, .08), kit='miner', tunic=(.56, .47, .34), hood=(.375, .185, .145), hose=(.17, .145, .125)),
}

FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')
def head_hands(s, R, keep_head=None, arms=0.0, density=(2.0, 1.25)):
    """맨살: 얼굴·목·손 (옷에 가린 살은 뺀다)"""
    m = s.m; sk = dict(R['skin']); sk.setdefault('male', m.p.get('male', 1) > .5); b_ = R.get('beard'); b_ and sk.setdefault('beard_line', (b_.get('cheek', -.052), b_.get('low', -.128), b_.get('wide', .066))); C, Bm, Ro = skin.body_maps(m.raw, 1024 if s.draft else 2048, sk); mat = s.flesh = B.flesh(C, Bm, Ro, C.shape[0]); nz = m.j['neck'].z
    def isface(f, c): return all(m.dom[i] in ('head', 'neck_01') or (m.dom[i][:5] in ('spine', 'clavi') and m.v[i][2] > nz - .07 and abs(m.v[i][0]) < .10) for i in f) and (keep_head is None or keep_head(c))
    def ishand(f, c): return any('hand' in m.dom[i] or m.dom[i].split('_')[0] in FINGERS for i in f) or (arms > 0 and (any('lowerarm' in m.dom[i] for i in f) or (all('upperarm' in m.dom[i] or 'lowerarm' in m.dom[i] for i in f) and min((c - m.j[f'{q}-elbow']).length for q in 'lr') < .20)))
    for nm, fn, d, lv in (('head', isface, density[0], 2), ('hands', ishand, density[1], 1)):
        bm = from_groups(m, nm, ('body',), fn); lo = new_obj(nm, bm); hi = subdivided(lo, 1 if s.draft else lv); p = s.add(nm, lo, hi, mat, dens=d, uv='keep'); p.cage = .003
    e = B.eyeballs(m); p = s.add('eyes', e, subdivided(e, 1), B.picture(skin.iris(256, R.get('eyes', (.24, .14, .08))), .06, 0.0), dens=2.6, uv='keep', w=lambda s, co, W: eyew(s, co, W)); p.cage = .002
def eyew(s, co, W):
    W[:] = 0; l = co[:, 0] > 0; W[l, s.bi['eye_l']] = 1; W[~l, s.bi['eye_r']] = 1; return W

def panels(m):
    """앞판/뒤판 + 소매 앞뒤 + 몸통/소매 나눔"""
    j = m.j; sx = j['l-shoulder'].x - .012; yc = j['l-shoulder'].y
    def f(c, n):
        a = abs(c.x) > sx and c.z > j['l-upper-leg'].z - .02 and (abs(c.x) > sx + .05 or c.z > j['l-shoulder'].z - .10); s = 1 if c.x > 0 else -1
        return (2 + (s > 0) * 2 + (n.y > 0)) if a else int(n.y > 0 if abs(n.y) > .25 else c.y > yc)
    return f
def legs(m):
    def f(c, n): x = 1 if c.x > 0 else 0; q = m.j['l-knee'].x; return x * 2 + int(n.y > 0)
    return f

def tuck(o, m, z, cut=None):
    """옷자락에 가려지는 다리통을 가늘게 (움직일 때 자락을 뚫고 나오지 않게). cut = 이 위는 버린다"""
    for v in o.data.vertices:
        s = 1 if v.co.x > 0 else -1; a, b = Vector((m.j['l-upper-leg'].x * s, m.j['l-upper-leg'].y, m.j['l-upper-leg'].z)), Vector((m.j['l-knee'].x * s, m.j['l-knee'].y, m.j['l-knee'].z)); t = max(0, min(1.15, (v.co.z - b.z) / (a.z - b.z))); c = b.lerp(a, t); k = max(0, min(1, (v.co.z - z + .03) / .09)); v.co.x += (c.x - v.co.x) * .22 * k; v.co.y += (c.y - v.co.y) * .22 * k
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if min(v.co.z for v in f.verts) > (cut or z + .035)], context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.update()
def snug(o, n): hi = subdivided(o, n); settle(o, hi); return hi      # 나눈 뒤 성긴 것도 그 겉에 맞춘다
def belt(s, objs, z, mat, width=.042, thick=.005, buckle=True, tail=True, metal=None, tilt=0.0, w={'spine_01': .5, 'pelvis': .5}):
    P2, O2 = ring_over(objs, z, 120, .26, width * .5, tilt); P, O = P2[::3], O2[::3]; lo = strap('belt', P, O, width, thick); hi = strap('belt_hi', P2, O2, width, thick); B.edge_attrs(hi); s.add('belt', lo, hi, mat, dens=1.1, uv='smart', w=None, rigid=w); f = P[0]; out = Vector((0, -1, 0))
    if buckle: M = metal or B.metal(); b = torus('buckle', f + out * (thick + .004), .021, .0032, (math.pi / 2, 0, 0), 16, 6, True); s.add('buckle', b, subdivided(b, 1), M, dens=1.2, uv='smart', rigid=w); q = box('tongue', (.004, .004, .040), f + out * (thick + .007) + Vector((-.004, 0, 0)), (0, math.pi / 2, 0), .001, 1); s.add('tongue', q, subdivided(q, 1), M, dens=1, uv='smart', rigid=w)
    if tail:      # 고리를 지나 늘어진 띠 끝
        i = 37; a = P[i] + O[i] * (thick + .003); pts = [a + Vector((0, 0, -.004)), a + Vector((-.004, 0, -.05)) + O[i] * .006, a + Vector((-.006, 0, -.11)) + O[i] * .006, a + Vector((-.004, 0, -.165)) + O[i] * .003]; side = Vector((0, 0, 1)).cross(O[i]).normalized()
        bm = bmesh.new(); R_ = []
        for p in pts: R_.append([bm.verts.new(p + side * x * width * .42 + O[i] * y) for x, y in ((-1, 0), (1, 0), (1, .003), (-1, .003))])
        for A, C in zip(R_, R_[1:]):
            for k in range(4): bm.faces.new((A[k], A[(k + 1) % 4], C[(k + 1) % 4], C[k]))
        bm.faces.new(R_[0]); bm.faces.new(R_[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); t = new_obj('tail', bm); hi = subdivided(t, 2); s.add('tail', t, hi, mat, dens=1, uv='smart', skirt=1.0 if s.chains else None); B.edge_attrs(hi)
    return P, O

def pouch(s, P, O, i, mat, size=(.095, .045, .11), drop=.05, w={'pelvis': 1}):
    p = P[i] + O[i] * (size[1] / 2 + .006) + Vector((0, 0, -drop)); a = math.atan2(O[i].x, -O[i].y); b = box('pouch', size, p, (0, 0, a), .018, 3, .82); h = subdivided(b, 1); B.edge_attrs(h); s.add('pouch', b, h, mat, dens=1, uv='smart', rigid=w); f = box('flap', (size[0] * .98, size[1] * .62, size[2] * .52), p + O[i] * size[1] * .28 + Vector((0, 0, size[2] * .22)), (0, 0, a), .010, 2, .9); h = subdivided(f, 1); B.edge_attrs(h); s.add('flap', f, h, mat, dens=1, uv='smart', rigid=w)
    t = torus('toggle', p + O[i] * (size[1] * .62) + Vector((0, 0, -size[2] * .02)), .007, .0035, (math.pi / 2, 0, a), 10, 5); s.add('toggle', t, subdivided(t, 1), B.metal((.45, .34, .2), .4), dens=1, uv='smart', rigid=w)

def garment(s, name, lo, hi, mat, cls=None, **k):
    orient(lo, s.m); orient(hi, s.m)
    if cls: B.seam_by(lo, cls); B.seam_by(hi, cls)
    B.edge_attrs(hi); return s.add(name, lo, hi, mat, **k)

def dress(s, R):
    KITS[R['kit']](s, R)
    if R.get('cap'): haircap(s, R, **R['cap'])
    if R.get('beard'): beardcap(s, R, **R['beard'])

HEADGEAR = ('hat', 'kerchief', 'coif', 'hood')
def grow(s, R, only=None):
    """속눈썹·머리채·수염 (뼈대가 선 뒤 build가 부른다). 모자·수건에 가린 자리에는 심지 않는다"""
    m = s.m; H = hair.Cards(m, 3, (.05, .035, .03)); hair.lashes(m, H); L = [H.mesh(s)]; hc = R.get('hair', (.10, .07, .05)); tree = lambda o: BVHTree.FromPolygons([tuple(v.co) for v in o.data.vertices], [tuple(q.vertices) for q in o.data.polygons])
    caps = [tree(p.lo) for p in s.parts if p.name in HEADGEAR]; solid = [tree(p.lo) for p in s.parts if p.name in ('tunic', 'cape', 'vest', 'surcoat')]; chin = m.j['mouth'].z - .045
    def open_(p, n):      # 모자에 덮이지 않았거나, 덮인 자리의 가장자리 바로 안쪽
        return any(all(t.ray_cast(Vector(p) + Vector((0, 0, dz)) + Vector(n) * .001, Vector(n), .07)[0] is None for t in caps) for dz in (0, -.014, -.024))
    def weigh(V):
        W = np.zeros((len(V), len(s.bones))); k = np.clip((V[:, 2] - (chin - .09)) / .08, 0, 1); k = k * k * (3 - 2 * k); W[:, s.bi['head']] = k; W[:, s.bi['neck_01']] = (1 - k) * .45; W[:, s.bi['spine_03']] = (1 - k) * .55; return W
    for fn, k in R.get('cards', []):
        k = dict(k); on = [tree(p.lo) for p in s.parts if p.name == ('beard' if fn == 'whiskers' else 'haircap' if k.pop('over', 0) else None)]; C = hair.Tress(m, k.pop('rs', 5), k.pop('tint', hc), solid + on); C.cloth = solid; base = C.roots      # on: 밑에 깔린 덩어리 겉에 눕힌다 (파묻혀 조각나 보이지 않게)
        if caps: C.roots = lambda f, gap, seed=5, dense=14, base=base: [q for q in base(f, gap, seed, dense) if open_(q[0], q[1])]
        C.caps = caps or []
        if caps: C.cover = lambda p, n: any(t.ray_cast(Vector(p) + Vector(n) * .001, Vector(n), .07)[0] is not None for t in caps)
        getattr(hair, fn)(m, C, **k); C.V and L.append(C.mesh(s, weigh=weigh))
    s.hair = L + s.hair

def shirt(s, R, col, tint, tex='rough_linen', scale=.22, seed=1, dirt=.4, skirt=True, sub=None, **k):
    lo, hi = tunic(s.m, col, sub=sub or (1 if s.draft else 2), **k); hem = min(v.co.z for v in lo.data.vertices)
    if skirt and k.get('length', .33) > .1: s.skirt_from([lo], lo['hip'] + .02, hem)
    lo['hem'] = hem; garment(s, 'tunic', lo, hi, B.fabric(tint, tex, scale, dirt=dirt, dirtz=hem + .10, seed=seed, stripe=R.get('stripe')), panels(s.m), skirt=1.0 if s.chains else None); return lo, hi
def crease(s, lo, hi, amp=1.0, belt=True, **k):
    """입힌 웃옷에 주름을 새긴다 (다림질 뒤, 띠·앞치마를 두르기 전)"""
    if not s.draft or s.fine: q = subdivided(hi, 1 if not s.draft else 2, '_f'); hi.data = q.data; bpy.data.objects.remove(q)
    k.setdefault('seed', s.seed); folds(hi, s.m, belt=lo['belt'] if belt else None, amp=amp, **k)
    if belt: cinch([lo, hi], lo['belt'])
    B.edge_attrs(hi)
LINEN = (.80, .77, .70)
def smock(s, tint=LINEN, neck=0.0, **k): lo, hi = collar(s.m, neck, **k); garment(s, 'smock', lo, hi, B.fabric(tint, 'rough_linen', .11, dirt=.10, hem=False, seed=11, vary=.10), lambda c, n: int(c.x > 0), dens=1.3)
def neckfront(o):
    bm = bmesh.new(); bm.from_mesh(o.data); L = max(loops_of(bm), key=lambda L: sum(v.co.z for v in L) / len(L)); z = min(L, key=lambda v: v.co.y + abs(v.co.x) * .6).co.z; bm.free(); return z
def lace(s, lo, hi, tint, to=None, rows=7, under=LINEN, cord=(.34, .24, .15), half=.011, **k):
    """앞섶 끈. to = 내려가는 높이(없으면 허리띠 위까지)"""
    z0 = neckfront(lo) - .002; q = lacing(s.m, [lo, hi], z0, to if to is not None else lo['belt'] + .045, rows, half, **k)
    for nm, mt in (('slit', B.fabric(under, 'rough_linen', .11, dirt=.12, hem=False, seed=12)), ('slithem', B.fabric(tint, 'rough_linen', .16, dirt=.1, hem=False, seed=13)), ('lace', B.leather(cord, seed=5, scuff=.2, hem=False))): a, b = q[nm]; B.edge_attrs(b); s.add(nm, a, b, mt, dens=1.2 if nm != 'slit' else .9, uv='smart')
def cuffs(s, lo, tint=LINEN, **k): a, b = cuff(s.m, lo, sub=1 if s.draft else 2, **k); garment(s, 'cuff', a, b, B.fabric(tint, 'rough_linen', .14, dirt=.22, hem=False, seed=14), lambda c, n: 0 if n.z < 0 else 1, dens=1.0)
def legwear(s, tint, hem, tex='caban', bottom=.16, wrap=None, seed=2, dens=.8):
    m = s.m; h = hose(m, bottom=bottom, top=hem + .20, loose=.007); tuck(h, m, hem + .02); hh = subdivided(h, 1 if s.draft else 2)
    if wrap: wraps(hh, m, z0=bottom, z1=m.j['l-knee'].z - .05); wraps(h, m, z0=bottom, z1=m.j['l-knee'].z - .05, deep=.0025)
    garment(s, 'hose', h, hh, B.fabric(tint, tex, .30, dirt=.45, dirtz=.42, hem=False, seed=seed), legs(m), dens=dens)
def footwear(s, tint=(.25, .155, .095), height=.30, cuff=.05, seed=3, dirt=.55):
    b = boots(s.m, height=height, cuff=cuff); garment(s, 'boots', b, subdivided(b, 1 if s.draft else 2), B.leather(tint, dirt=dirt, dirtz=.10, seed=seed), legs(s.m), dens=1.0)
def hat(s, o, C, mat, sub=2, dens=1.0): garment(s, 'hat', o, subdivided(o, 1 if s.draft else sub), mat, lambda c, n: int(c.x > 0), dens=dens, rigid='head')
def braid(s, pts, r, mat, name='braid', turns=9):
    """땋은 머리: 세 가닥이 엇갈리는 굵은 줄"""
    def tube(N, seg, R, lump):
        bm = bmesh.new(); lay = bm.verts.layers.int.new('mh'); uvl = bm.loops.layers.uv.new('UVMap'); rows = []
        for i in range(seg + 1):
            t = i / seg; x = t * (len(pts) - 1); k = min(len(pts) - 2, int(x)); p = pts[k].lerp(pts[k + 1], x - k); d = (pts[k + 1] - pts[k]).normalized(); a = d.cross(Vector((1, 0, 0))).normalized(); q = Vector((1, 0, 0)); rr = R * (1 - .45 * t ** 3) * (.55 if t > .96 else 1); row = []
            for j in range(N): f = 2 * math.pi * j / N; w = 1 + lump * abs(math.sin(t * turns * math.pi + (1 if math.cos(f) > 0 else -1) * math.pi / 4 * 2)) - lump * .6 * (abs(math.cos(f)) < .25); v = bm.verts.new(p + (q * math.cos(f) * 1.25 + a * math.sin(f) * .85) * rr * w); v[lay] = -1; row.append(v)
            rows.append(row)
        for i, (A, Bb) in enumerate(zip(rows, rows[1:])):
            for j in range(N):
                g = bm.faces.new((A[j], Bb[j], Bb[(j + 1) % N], A[(j + 1) % N])); s_ = (i / seg * turns * 2) % 1
                for lp, (u, v) in zip(g.loops, ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))): lp[uvl].uv = (u / N * .3 + v / seg * turns * .12, 1 - v / seg)
        bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)
    s.add(name, tube(8, 22, r, .22), tube(28, 160, r, .34), mat, dens=1.1, uv='smart')

def miner(s, R):
    m, j, d = s.m, s.m.j, s.draft; sub = 1 if d else 2; col = proxy(m, .005)
    lo, hi = tunic(m, col, length=.36, loose=.017, arms=.020, sleeve=.88, sub=sub, slack=.10); bz = lo['belt']; hem = min(v.co.z for v in lo.data.vertices); s.skirt_from([lo], lo['hip'] + .02, hem)
    crease(s, lo, hi); lap('튜닉'); e = m.j['l-eye']; head_hands(s, R, keep_head=lambda c: c.y < e.y + .085 or c.z < j['mouth'].z - .03)
    lap('살'); garment(s, 'tunic', lo, hi, B.fabric(R['tunic'], 'rough_linen', .22, dirt=.5, dirtz=.62, seed=1), panels(m), skirt=1.0)
    h = hose(m, bottom=.16, top=hem + .20, loose=.007); tuck(h, m, hem + .02); garment(s, 'hose', h, subdivided(h, 2 if not d else 1), B.fabric(R['hose'], 'caban', .30, dirt=.45, dirtz=.42, hem=False, seed=2), legs(m), dens=.8)
    b = boots(m, height=.30, cuff=.05); garment(s, 'boots', b, subdivided(b, 2 if not d else 1), B.leather((.25, .155, .095), dirt=.55, dirtz=.10, seed=3), legs(m), dens=1.0)
    lea = B.leather((.27, .165, .10), seed=5, scuff=.35)
    P, O = belt(s, [hi, lo], bz, lea); pouch(s, P, O, 9, B.leather((.33, .21, .125), 'fabric_leather_02', .25, seed=7)); 
    # 광부 엉덩이 가죽: 허리띠 뒤에 매단 반달 가죽
    n = 15; rows = 12; bm = bmesh.new(); L = []; top = bz - .015
    for r in range(rows):
        t = r / (rows - 1); z = top - .30 * t; Q, N = ring_at([hi], z, 48, .5); w = 7.5 * math.sqrt(max(.05, 1 - (max(0, t - .35) / .72) ** 2)); row = []
        for i in range(n): a = 24 + (i / (n - 1) * 2 - 1) * w; k = int(a) % 48; f = a - int(a); p = Q[k].lerp(Q[(k + 1) % 48], f); o = N[k].lerp(N[(k + 1) % 48], f).normalized(); row.append(bm.verts.new(p + o * (.007 + .012 * t)))
        L.append(row)
    for A, C in zip(L, L[1:]):
        for i in range(n - 1): bm.faces.new((A[i], C[i], C[i + 1], A[i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); ap = new_obj('apron', bm)
    if sum(p.normal.y for p in ap.data.polygons) < 0: ap.data.flip_normals()
    garment(s, 'apron', ap, subdivided(ap, 3), B.leather((.33, .215, .13), 'fabric_leather_02', .4, seed=9, scuff=.7, dirtz=.55, dirt=.35), skirt=1.0)
    lap('소품'); col2 = proxy(m, .005, head=True, extra=[lo]); hl, hh = hood(m, col2, cape=.27, sub=sub); hw = j['neck'].z
    garment(s, 'hood', hl, hh, B.fabric(R['hood'], 'caban', .26, dirt=.0, wear_=.35, seed=4, vary=.16), lambda c, n: int(c.x > 0) + 2 * int(c.z < hw - .0), dens=1.1); lap('두건')

def cape_only(s, col, tint, length=.24, tex='caban', trim=None, sub=None, seed=4, **k):
    hl, hh = hood(s.m, col, 'cape', cape=length, sub=sub or (1 if s.draft else 2), only_cape=True, slack=.05, bend=1.2, **k); garment(s, 'cape', hl, hh, B.fabric(tint, tex, .26, dirt=.0, wear_=.3, seed=seed), lambda c, n: int(c.y > .0), dens=.9)

def scarf(s, lo, tint, **k):
    """머릿수건: 뒤통수 매듭으로 주름이 모인다. side를 크게 하면 귀까지 덮는다"""
    m = s.m; kl, kh = kerchief(m, proxy(m, .006, head=True, extra=[lo]), sub=2 if s.draft else 3, **k); K = treeof(kh).ray_cast(Vector((0, 1, m.j['l-eye'].z - .035)), Vector((0, -1, 0)))[0]; gather(kh, K, seed=s.seed); mt = B.fabric(tint, 'rough_linen', .16, dirt=.0, seed=7); garment(s, 'kerchief', kl, kh, mt, lambda c, n: int(c.x > 0), dens=1.0); a, b = knot(K + Vector((0, .004, 0)), seed=s.seed); B.edge_attrs(b); s.add('knot', a, b, mt, dens=1.0, uv='smart', rigid='head')

def feltcap(s, R):
    """도톰한 테를 말아 올린 털모자. 꼭대기가 살짝 주저앉아 한쪽으로 기운다"""
    m = s.m; P, C, _ = skull(m, 64, 91, 106, .0095, 8, 28, 10)
    for i, r in enumerate(P): k = max(0, 1 - i / 6); P[i] = [p + Vector((.012 * k * k, .012 * k, .019 * k ** .8 - .007 * k ** 5)) for p in r]
    mt = B.fabric(R['hat'], 'caban', .20, dirt=0, seed=8, wear_=.4); hat(s, shellmesh('hat', P), C, mt); a, b = rollrim(P, C, seed=s.seed); B.edge_attrs(b); s.add('hatrim', a, b, mt, dens=1.0, uv='smart', rigid='head')

def elder(s, R):
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = shirt(s, R, col, R['tunic'], 'caban', .30, length=.66, rows=12, loose=.020, arms=.030, sleeve=.94, flare=.013, slack=.09, dirt=.25); iron([lo, hi], lo['belt'] - .05, lo['hem'], half=0, rest=.024); crease(s, lo, hi, skirt=1.0); legwear(s, (.24, .21, .18), .42, bottom=.10); footwear(s, (.20, .13, .09), .14, 0); head_hands(s, R)
    sash = B.fabric((.33, .13, .09), 'rough_linen', .15, dirt=0, seed=6); belt(s, [hi, lo], lo['belt'], sash, width=.055, thick=.007, buckle=False); cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .30, low=.034)
    feltcap(s, R)

def smith(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .22, length=.27, sleeve=-.30, loose=.015, arms=.022, slack=.09, dirt=.55); iron([lo, hi], lo['belt'] - .05, lo['hem']); crease(s, lo, hi); lace(s, lo, hi, R['tunic'], neckfront(lo) - .085, 3, half=.009, hang_=.045); legwear(s, R['hose'], lo['hem']); footwear(s); head_hands(s, R, arms=1.0)
    bz = lo['belt']; ap = front_apron(m, [hi], bz + .01, .48, 9.5, bib=j['l-shoulder'].z - .075, gap=.009, n=25, rows=13); tuck_under([lo, hi], ap); garment(s, 'apron', ap, snug(ap, 1 if s.draft else 3), B.leather((.27, .165, .10), 'fabric_leather_02', .45, seed=9, scuff=.8, dirt=.45, dirtz=1.0, dirtc=(.07, .06, .055)), skirt=1.0); belt(s, [hi, lo, ap], bz, B.leather((.18, .11, .07), seed=5), buckle=True)
    for sx in (1, -1):      # 가슴판 어깨끈 (목 뒤로)
        pts = []; outs = []; T = [BVHTree.FromPolygons([tuple(v.co) for v in o.data.vertices], [tuple(q.vertices) for q in o.data.polygons]) for o in (hi, ap)] + [m.bvh(('helper-tights',))]; zc = j['l-shoulder'].z - .10; way = [(math.pi * i / 13, zc) for i in range(14)] + [(math.pi, zc + (bz - zc) * i / 7) for i in range(1, 8)]
        for a, z in way:
            x = .075 + .005 * math.sin(a) if z == zc else .075 - .045 * (zc - z) / (zc - bz); c = Vector((sx * x, j['l-shoulder'].y, z)); dr = Vector((0, -math.cos(a), math.sin(a) * 1.15)).normalized(); h = [t.ray_cast(c + dr * .4, -dr, .5) for t in T]; h = [q[0] for q in h if q[0]] or [c + dr * .1]; b_ = max(h, key=lambda q: (q - c).length); pts.append(b_ + dr * .004); outs.append(dr)
        bm = bmesh.new(); R_ = [[bm.verts.new(p + Vector((x * .013, 0, 0)) + o * y) for x, y in ((-1, 0), (-1, .004), (1, .004), (1, 0))] for p, o in zip(pts, outs)]
        for A, C in zip(R_, R_[1:]):
            for k in range(3): bm.faces.new((A[k], C[k], C[k + 1], A[k + 1]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); t = new_obj('strap', bm); garment(s, f'strap{sx}', t, subdivided(t, 2), B.leather((.20, .12, .075), seed=5), uv='smart', dens=.8)
    scarf(s, lo, R['scarf'], front=70, side=112, back=126)      # 불똥이 튀는 일: 머리를 깊이 싼다

def merchant(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'crepe_satin' if False else 'caban', .22, length=.34, sleeve=.92, loose=.014, arms=.018, slack=.08, dirt=.05); crease(s, lo, hi, .8); legwear(s, R['hose'], lo['hem']); footwear(s, (.17, .10, .07), .15, 0, dirt=.2); head_hands(s, R)
    c2 = proxy(m, .005, extra=[lo]); vl, vh = torso_shell(m, 'surcoat', gap=.040, open_=.055, rows=6, flare=.012, col=c2, sub=1 if s.draft else 2, slack=.04, armhole=.022, bend=1.5); folds(vh, m, None, .8, sleeve=0, seed=s.seed + 3); garment(s, 'surcoat', vl, vh, B.fabric(R['coat'], 'knitted_fleece', .3, dirt=.05, seed=4), panels(m), skirt=1.0); z0 = neckfront(lo); bl, bh = buttons(m, [lo, hi], z0 - .014, lo['belt'] + .040, 8); B.edge_attrs(bh); s.add('buttons', bl, bh, B.metal((.72, .56, .26), .3, rust=0), dens=1.4, uv='smart')
    rolltrim(s, vl, (.30, .21, .14), .0155); belt(s, [hi, lo], lo['belt'], B.leather((.16, .09, .06), seed=5), metal=B.metal((.72, .56, .26), .3, rust=0)); P, O = ring_at([hi], lo['belt'], 40, .26); pouch(s, P, O, 6, B.leather((.36, .20, .11), 'fabric_leather_02', .25, seed=7), (.10, .05, .12))
    o, C = felt_hat(m, crown=.07, brim=.050, curl=.040, droop=.004); hat(s, o, C, B.fabric(R['hat'], 'caban', .22, dirt=0, seed=8))

def rolltrim(s, o, tint, r=.012, name='trim', skirt=1.0, seed=4):
    """가장자리에 말아 붙인 양털: 둘레를 따라가는 도톰한 줄 + 곱슬한 겉"""
    from mathutils import noise
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); loops = loops_of(bm); lows, highs = [], []
    def frames(P, NR, step):
        """줄을 따라 비틀리지 않게 옮긴 틀에, 겉 방향으로 돌린 각만 고르게 펴서 더한다 (모서리에서 관이 꼬여 까만 삼각형이 나지 않게)"""
        n = len(P); D = [(P[(i + 1) % n] - P[i - 1]).normalized() for i in range(n)]; a = D[0].orthogonal().normalized(); A, th, w = [], [], []
        for i in range(n + 1):
            d = D[i % n]; a = (a - d * a.dot(d)).normalized(); A.append(a); v = NR[i % n] - d * NR[i % n].dot(d); t = math.atan2(d.dot(a.cross(v)), a.dot(v)); w.append(v.length_squared + 1e-4); th.append(th[-1] + (t - th[-1] + math.pi) % (2 * math.pi) - math.pi if th else t)
        turn = th[n] - th[0]; X = np.concatenate([np.array(th[:n]) + turn * k for k in (-1, 0, 1)]); Y = np.tile(w[:n], 3); k = max(1, round(.045 / step)); m_ = min(3 * k, n - 1); g = np.exp(-(np.arange(-m_, m_ + 1) / k) ** 2 / 2); Z = np.convolve(X * Y, g, 'same') / np.convolve(Y, g, 'same')
        return D, [A[i] * math.cos(Z[n + i]) + D[i].cross(A[i]) * math.sin(Z[n + i]) for i in range(n)]
    def tube(P, NR, seg, N, lump, out, closed=True):
        n = len(P); k0 = len(out[0]); D, A = frames(P, NR, seg)
        for i in range(n):
            a = A[i]; q = D[i].cross(a)
            for j in range(N):
                f = 2 * math.pi * j / N; u = a * math.cos(f) + q * math.sin(f); p = P[i] + u * r * (1.0 if lump else 1.02)
                p = p + u * noise.noise(P[i] * 38 + u * .6) * r * .42
                if lump: c = abs(noise.noise(p * 95 + Vector((seed, 0, 0)))) * 1.5 + abs(noise.noise(p * 210)) * .6; p = p + u * (c * .0070 - .0024)
                out[0].append(p)
        for i in range(n):
            for j in range(N): out[1].append((k0 + i * N + j, k0 + i * N + (j + 1) % N, k0 + (i + 1) % n * N + (j + 1) % N, k0 + (i + 1) % n * N + j)); out[2].append(i % 14 == 0); out[3].append((i, j, N))
    lo_, hi_ = ([], [], [], []), ([], [], [], [])
    for L in loops:
        C = [v.co.copy() for v in L]; K = [v.normal.copy() for v in L]; T = [0.0]
        for i in range(len(C)): T.append(T[-1] + (C[(i + 1) % len(C)] - C[i]).length)
        def at(t):
            i = max(0, np.searchsorted(T, t, 'right') - 1); i = min(i, len(C) - 1); f = (t - T[i]) / max(1e-6, T[i + 1] - T[i]); return C[i].lerp(C[(i + 1) % len(C)], f), K[i].lerp(K[(i + 1) % len(C)], f).normalized()
        for step, N, lump, out in ((.018, 8, False, lo_), (.0042 if not s.draft else .0065, 18 if not s.draft else 12, True, hi_)):
            n = max(8, round(T[-1] / step)); Q = [at(T[-1] * i / n) for i in range(n)]; P = [q[0] + q[1] * r * .35 for q in Q]
            for _ in range(3 if not lump else 9): P = [(P[i - 1] + P[i] * 2 + P[(i + 1) % n]) * .25 for i in range(n)]
            tube(P, [q[1] for q in Q], T[-1] / n, N, lump, out)
    bm.free(); R_ = []
    for nm, (V, F, S, U) in (('lo', lo_), ('hi', hi_)):
        q = bmesh.new(); vs = [q.verts.new(v) for v in V]; fs = [q.faces.new([vs[i] for i in f]) for f in F]
        if nm == 'lo':      # 이음선: 안쪽 한 줄 + 군데군데 고리
            for f, cut, (i, j, N) in zip(fs, S, U):
                l = f.loops; e0 = q.edges.get((l[0].vert, l[3].vert)); e1 = q.edges.get((l[0].vert, l[1].vert))
                if j == N // 2 and e0: e0.seam = True
                if cut and e1: e1.seam = True
        bmesh.ops.recalc_face_normals(q, faces=q.faces); R_.append(new_obj(f'{name}_{nm}', q))
    B.edge_attrs(R_[1]); s.add(name, R_[0], R_[1], B.wool(tint, seed), dens=.55, uv='panel', skirt=skirt).cage = .010

def beardcap(s, R, depth=.012, chin=.022, cheek=-.052, low=-.128, tint=None, wide=.066, fwd=.35, rest=True):
    """수염 덩어리: 얼굴 살을 떠서 바깥으로 부풀린다. 표정(입 벌림)을 그대로 따라간다"""
    m = s.m; f = skin.face_marks(m.raw); e = f['eye']
    def mark(p): return p[0] / f['kx'], float(np.interp(p[2], f['ys'], f['yc'])), (-p[1] - e[2]) / f['k']
    edge = lambda p: float(skin.beard_edge(*mark(p), cheek, low, wide)); lip = lambda p: (lambda x, y, z: abs(x) < .031 and y > -.0825)(*mark(p))
    # 수염 자리보다 넉넉히 뜬다: 바깥 띠는 얼굴과 똑같은 살 그림이라 경계가 보이지 않는다
    bm = from_groups(m, 'beard', ('body',), lambda q, c: all(m.dom[i] in ('head', 'neck_01') for i in q) and edge(c) > -.011 and not lip(c)); bm.normal_update()
    me0 = bpy.data.meshes.new('b0'); bm.to_mesh(me0); o0 = link(bpy.data.objects.new('b0', me0)); h0 = subdivided(o0, 2); inside = [edge(v.co) for v in h0.data.vertices]; [bpy.data.objects.remove(q) for q in (h0, o0)]
    bm.loops.layers.uv.new('skin'); uvl, sk = bm.loops.layers.uv['UVMap'], bm.loops.layers.uv['skin']; N = {v: v.normal.copy() for v in bm.verts}
    for q in bm.faces:
        for lp in q.loops: lp[sk].uv = lp[uvl].uv
    for v in bm.verts:
        x, y, z = mark(v.co); k = max(0, min(1, (edge(v.co) + .001) / .018)); k = k * k * (3 - 2 * k); c = math.exp(-(x / .026) ** 2) * min(1, max(0, (-.072 - y) / .02)); v.co += N[v] * (.0005 + depth * k * (.40 + .60 * min(1, max(0, (-.066 - y) / .022)))) + Vector((0, -chin * fwd, -chin)) * k * c
    over = [BVHTree.FromPolygons([tuple(v.co) for v in q.lo.data.vertices], [tuple(g.vertices) for g in q.lo.data.polygons]) for q in s.parts if rest and q.name in ('tunic', 'cape', 'vest', 'surcoat', 'coat')]      # 긴 수염은 옷 속에 묻히지 않고 옷 위에 얹힌다
    for v in bm.verts:
        for t in over:
            q, n, _, d = t.find_nearest(v.co)
            if q is not None and d < .05 and (v.co - q).dot(n) < .009: x, y, z = mark(v.co); v.co += n * (.009 - (v.co - q).dot(n)) * max(0, min(1, (.040 - abs(x)) / .014)) * max(0, min(1, (z + .062) / .030))      # 턱 앞쪽만 (옆은 깃 속으로)
    for q in bm.faces:
        for lp in q.loops: x, y, z = mark(lp.vert.co); lp[uvl].uv = (math.atan2(x, z + .09) / 3.0 + .5, y * 6)
    o = new_obj('beard', bm); hi = subdivided(o, 2); hi.visible_shadow = False; at = hi.data.attributes.new('inside', 'FLOAT', 'POINT'); at.data.foreach_set('value', inside); settle(o, hi); o.data.uv_layers.remove(o.data.uv_layers['skin']); garment(s, 'beard', o, hi, B.strandmat(tint or R['hair'], 5, 46, 1.5, s.flesh), lambda c, n: 0, dens=1.3)

def woodman(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'caban', .28, length=.30, sleeve=.80, loose=.018, arms=.024, slack=.10, dirt=.5); crease(s, lo, hi); legwear(s, R['hose'], lo['hem'], wrap=True, bottom=.13); footwear(s, (.24, .15, .09), .15, 0); head_hands(s, R)
    if R.get('hat'): feltcap(s, R)
    c2 = proxy(m, .005, extra=[lo]); vl, vh = torso_shell(m, 'vest', gap=.040, open_=.050, rows=2, flare=.010, col=c2, sub=1 if s.draft else 2, slack=.02, armhole=.02, bend=3); garment(s, 'vest', vl, vh, B.leather(R['fur'], 'fabric_leather_02', .42, seed=3, scuff=.55, dirt=.3, dirtz=.75), panels(m), skirt=1.0); rolltrim(s, vl, R.get('trim', (.66, .58, .45)), .0165)
    lea = B.leather((.22, .135, .08), seed=5); P, O = belt(s, [hi, vh], lo['belt'], lea, width=.05); pouch(s, P, O, 31, B.leather((.30, .19, .11), 'fabric_leather_02', .25, seed=7))

def cook(s, R):
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .24, length=.64, rows=12, loose=.014, arms=.020, sleeve=R.get('sleeve', .55), flare=.020, slack=.08, dirt=.25); iron([lo, hi], lo['belt'] - .05, lo['hem']); crease(s, lo, hi, close=.05); smock(s); cuffs(s, lo); R.get('lace', True) and lace(s, lo, hi, R['tunic']); legwear(s, (.30, .26, .21), .42, bottom=.10); footwear(s, (.22, .14, .09), .13, 0); head_hands(s, R, arms=1.0)
    bz = lo['belt']; ap = front_apron(m, [hi], bz + .012, .56, 8.0, gap=.008, flare=.012, n=25, rows=15); tuck_under([lo, hi], ap); garment(s, 'apron', ap, snug(ap, 1 if s.draft else 3), B.fabric(R['apron'], 'rough_linen', .16, dirt=.35, dirtz=.55, seed=9), skirt=1.0); belt(s, [hi, lo, ap], bz + .008, B.fabric(R['apron'], 'rough_linen', .12, dirt=0, seed=6), width=.022, thick=.005, buckle=False, tail=False)
    if R.get('scarf'): scarf(s, lo, R['scarf'], side=117, back=126)
    else:
        n = j['neck']; hd = j['head-2']; braid(s, [Vector((0, hd.y + .085, j['l-eye'].z - .01)), Vector((0, n.y + .075, n.z + .02)), Vector((.02, n.y + .100, n.z - .10)), Vector((.035, n.y + .115, n.z - .22)), Vector((.03, n.y + .110, n.z - .33))], .019, B.strandmat(R['hair'], 3, 40, 14))

def haircap(s, R, front=57, side=88, back=112, gap=.004, puff=.008, tilt=14, tint=None, part=None):
    """머리숱 덩어리: 가장자리는 살갗에 스며든다 (멀리서도 이것이 머리로 보인다)"""
    if any(p.name in ('kerchief', 'coif', 'hood') for p in s.parts): gap, puff = .0015, .002      # 수건 밑에 눌린 머리
    P, C, _ = skull(s.m, front, side, back, gap, 9, 32, tilt, puff, sink=True); o = shellmesh('haircap', P); hi = subdivided(o, 1 if s.draft else 2); C0 = Vector((0, s.m.j['head-2'].y, s.m.j['l-eye'].z + .03))
    for t in [treeof(p.lo) for p in s.parts if p.name in HEADGEAR]:      # 모자를 뚫고 나오지 않게 눌러 넣는다
        for q in (o, hi):
            for v in q.data.vertices:
                d = v.co - C0; r = d.length; h = t.ray_cast(C0, d / r, .3)
                if h[0] is not None and r > h[3] - .0055: v.co = C0 + d / r * (h[3] - .0055)
    garment(s, 'haircap', o, hi, B.strandmat(tint or R['hair'], 1), lambda c, n: 0, dens=1.0, rigid='head')

def mason(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .24, length=.31, sleeve=.35, loose=.018, arms=.024, slack=.10, dirt=.55); iron([lo, hi], lo['belt'] - .05, lo['hem']); crease(s, lo, hi, close=.05); cuffs(s, lo, R['tunic'], thick=.0075, back=.034); lace(s, lo, hi, R['tunic'], neckfront(lo) - .09, 3, half=.009, hang_=.045); legwear(s, R['hose'], lo['hem'], wrap=True, bottom=.13); footwear(s, (.27, .19, .13), .16, 0); head_hands(s, R, arms=1.0)
    bz = lo['belt']; ap = front_apron(m, [hi], bz + .01, .38, 8.5, gap=.009, n=25, rows=12); tuck_under([lo, hi], ap); garment(s, 'apron', ap, snug(ap, 1 if s.draft else 3), B.leather((.38, .29, .20), 'fabric_leather_02', .45, seed=9, scuff=.8, dirt=.5, dirtz=1.0, dirtc=(.55, .52, .47)), skirt=1.0); belt(s, [hi, lo, ap], bz, B.leather((.22, .14, .09), seed=5))
    o, C = felt_hat(m, crown=.10, brim=.095, droop=.022, front=68, side=84, back=90); hat(s, o, C, B.fabric(R['hat'], 'hessian_230', .16, dirt=.0, seed=8, bump=.002, wear_=.4))

def child(s, R):
    m = s.m; col = proxy(m, .004); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .22, length=.24, rows=6, sleeve=.62, loose=.016, arms=.022, slack=.09, dirt=.5); crease(s, lo, hi, .7); legwear(s, R['hose'], lo['hem'], bottom=.12); footwear(s, (.28, .19, .12), .11, 0); head_hands(s, R, arms=1.0); belt(s, [hi, lo], lo['belt'], B.fabric((.40, .30, .18), 'hessian_230', .1, seed=6, dirt=0), width=.022, thick=.006, buckle=False)
    if R.get('cape'): cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .13)

def clerk(s, R):
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = shirt(s, R, col, R['tunic'], 'caban', .30, length=.64, rows=12, loose=.015, arms=.018, sleeve=.95, flare=.010, slack=.07, dirt=.05); iron([lo, hi], lo['belt'] - .05, lo['hem'], half=0, rest=.022); crease(s, lo, hi, .75, skirt=1.0); legwear(s, (.09, .085, .09), .42, bottom=.10); footwear(s, (.10, .07, .06), .13, 0, dirt=.15); head_hands(s, R); belt(s, [hi, lo], lo['belt'], B.leather((.10, .065, .05), seed=5), width=.03, metal=B.metal((.70, .55, .28), .3, rust=0)); cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .16)
    P, C, _ = skull(m, 62, 86, 100, .012, 7, 28, 10)
    for i, r in enumerate(P): k = max(0, 1 - i / 6); P[i] = [Vector((p.x * (1 + .10 * k), p.y + .010 * k, p.z + .018 * min(1, k * 2.2))) for p in r]
    hat(s, shellmesh('hat', P, True, rim(P, C, [(.004, .006), (.005, -.002)])), C, B.fabric(R['hat'], 'caban', .22, dirt=0, seed=8)); P, O = ring_at([hi], lo['belt'] - .02, 40, .26); pouch(s, P, O, 32, B.leather((.27, .15, .09), 'fabric_leather_02', .3, seed=7), (.17, .05, .13), .05)

def peasant(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], R.get('tex', 'rough_linen'), .24, length=.33, sleeve=R.get('sleeve', .85), loose=.017, arms=.021, slack=.10, dirt=.45); crease(s, lo, hi, close=.05 if R.get('sleeve', .85) < .6 else 0); smock(s); (None if R.get('cape') else lace(s, lo, hi, R['tunic'], neckfront(lo) - .10, 4, half=.009, hang_=.05)); R.get('sleeve', .85) < .6 and cuffs(s, lo, R['tunic'], thick=.0075, back=.034); legwear(s, R['hose'], lo['hem'], wrap=R.get('wrap'), bottom=.13); footwear(s, (.24, .155, .10), .15 if R.get('wrap') else .24, 0 if R.get('wrap') else .04); head_hands(s, R, arms=1.0 if R.get('sleeve', .85) < .6 else 0); belt(s, [hi, lo], lo['belt'], B.leather((.22, .14, .09), seed=5), width=.034)
    if R.get('hat'): o, C = felt_hat(m, crown=.085, brim=.075, droop=.012, front=68, side=86, back=92); hat(s, o, C, B.fabric(R['hat'], 'hessian_230', .16, dirt=0, seed=8, bump=.002, wear_=.4))
    elif R.get('coif'): P, C, _ = skull(m, 58, 112, 122, .008, 9, 30, 12); garment(s, 'coif', *(lambda o: (o, subdivided(o, 1 if s.draft else 2)))(shellmesh('coif', P)), B.fabric(R['coif'], 'rough_linen', .15, dirt=.0, seed=7, seams=True), lambda c, n: int(c.x > 0), rigid='head')
    if R.get('cape'): cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .22)

KITS = dict(miner=miner, elder=elder, smith=smith, merchant=merchant, woodman=woodman, cook=cook, mason=mason, child=child, clerk=clerk, peasant=peasant)
HAIRK = dict(line=.062)
FOLK.update({
    'maro': dict(body=dict(male=1, age=.93, muscle=.42, weight=.45, height=.47, asian=.55), skin=dict(tone=(.74, .545, .435), age=.95, blush=.5, brow=(.76, .71, .62), browt=1.5, stubble=.5, beard=(.62, .60, .57), scalp=(.60, .56, .50), scalp_line=-.004, seed=11), eyes=(.23, .16, .10), kit='elder', tunic=(.30, .35, .40), cape=(.20, .24, .17), hat=(.24, .21, .18), hair=(.80, .75, .66), cards=[('whiskers', dict(length=.036, chin=2.2, width=.0110, mous=.038, curl=.14, gap=.0060)), ('crop', dict(line=.050, length=.135, g=(0, .30, -1), face=-.052, wave=True, lift=.009, grav=.5, **THIN))], cap=dict(front=60, side=92, back=116), beard=dict(depth=.011, chin=.016, rest=False)),
    'dodam': dict(body=dict(male=0, age=.52, muscle=.86, weight=.52, height=.62, asian=.6, cup=.35), skin=dict(scalp_part=True, scalp_k=.95, tone=(.68, .485, .375), age=.42, blush=.7, brow=(.07, .05, .04), dirt=.42, scalp=(.07, .05, .04), lips=(.62, .36, .32), seed=12), eyes=(.18, .11, .06), kit='smith', tunic=(.50, .43, .33), hose=(.20, .17, .15), scarf=(.42, .16, .10), hair=(.08, .055, .04), cards=[('parted', dict(line=.060))], cap=dict(front=55, side=90, back=112)),
    'nuri': dict(body=dict(male=1, age=.68, muscle=.45, weight=.90, height=.46, asian=.5), skin=dict(tone=(.76, .55, .44), age=.62, blush=.95, brow=(.16, .10, .06), stubble=.25, beard=(.20, .13, .08), scalp=(.18, .11, .07), seed=13), eyes=(.22, .16, .09), kit='merchant', tunic=(.58, .43, .16), coat=(.33, .09, .10), hose=(.16, .19, .13), hat=(.20, .24, .13), hair=(.20, .125, .075), cards=[('whiskers', dict(length=.020, chin=1.9, cheek=-.090, wide=.027, mous=.040, gap=.0066, width=.008)), ('crop', dict(line=.052, length=.085, g=(0, .30, -1), face=-.052, wave=True, lift=.009, **THIN))], cap=dict(front=60, side=92, back=114), beard=dict(depth=.008, chin=.018, wide=.026)),
    'hansol': dict(body=dict(male=1, age=.60, muscle=.92, weight=.58, height=.66, asian=.45), skin=dict(tone=(.68, .48, .37), age=.55, blush=.7, brow=(.17, .10, .06), browt=1.5, stubble=.9, beard=(.18, .11, .065), dirt=.18, scalp=(.19, .115, .065), scalp_line=-.008, seed=14), eyes=(.26, .20, .11), kit='woodman', tunic=(.32, .36, .23), hose=(.29, .22, .16), fur=(.40, .285, .19), hair=(.23, .14, .08), hat=(.33, .17, .11), cards=[('whiskers', dict(length=.038, chin=1.6, mous=.036)), ('crop', dict(line=.050, length=.100, g=(0, .30, -1), face=-.052, wave=True, lift=.009, grav=.5, **THIN))], cap=dict(front=60, side=92, back=116), beard=dict(depth=.013, chin=.026)),
    'haemi': dict(body=dict(male=0, age=.70, muscle=.5, weight=.70, height=.45, asian=.6, cup=.6, firm=.4), skin=dict(scalp_part=True, scalp_k=.93, tone=(.76, .565, .455), age=.6, blush=.95, brow=(.14, .095, .07), scalp=(.13, .09, .065), lips=(.70, .38, .34), seed=15), eyes=(.20, .13, .07), kit='cook', tunic=(.60, .40, .20), apron=(.78, .74, .65), scarf=(.80, .76, .67), hair=(.16, .11, .08), cards=[('parted', dict(line=.060))], cap=dict(front=55, side=90, back=112)),
    'dolmi': dict(body=dict(male=1, age=.76, muscle=.75, weight=.60, height=.52, asian=.55), skin=dict(tone=(.67, .48, .375), age=.75, blush=.6, brow=(.37, .30, .23), stubble=1.0, beard=(.36, .33, .30), dirt=.12, scalp=(.33, .30, .27), seed=16), eyes=(.21, .15, .09), kit='mason', tunic=(.52, .50, .46), hose=(.33, .29, .24), hat=(.55, .42, .24), hair=(.36, .33, .30), beard=dict(depth=.009, chin=.016, cheek=-.066), cards=[('whiskers', dict(length=.022, chin=1.3, cheek=-.066, mous=.038)), ('crop', dict(line=.048, length=.060, g=(0, .30, -1), face=-.052, lift=.008, **THIN))], cap=dict(front=62, side=92, back=116)),
    'bori': dict(body=dict(male=.4, age=.205, muscle=.5, weight=.5, height=.5, asian=.65), skin=dict(tone=(.78, .585, .47), age=.12, blush=.9, brow=(.13, .085, .055), freckle=.7, scalp=(.14, .09, .055), scalp_k=.94, scalp_line=-.020, male=False, lips=(.72, .42, .38), dirt=.12, seed=17), eyes=(.22, .14, .07), kit='child', tunic=(.36, .42, .46), hose=(.42, .33, .23), cape=(.62, .44, .16), hair=(.17, .11, .065), cards=[('crop', dict(line=.050, length=.125, g=(0, 0, -1), spread=.25, gap=.0148, layers=3, lift=.0105, thick=.0050, width=.027, grav=.50, vary=.22, sway=.05, whorl=.018, over=1, below=lambda k: k[1] < (.024 if k[2] > -.045 and abs(k[0]) < .052 else -.012 if k[2] > -.09 else -.040)))], cap=dict(front=57, side=97, back=120, gap=.0015, puff=.003, tint=(.105, .068, .040))),
    'garam': dict(body=dict(male=1, age=.54, muscle=.38, weight=.38, height=.68, asian=.6), skin=dict(tone=(.76, .58, .475), age=.45, blush=.25, brow=(.06, .045, .04), browt=.8, stubble=.08, scalp=(.06, .045, .04), eyeshade=.6, seed=18), eyes=(.15, .11, .08), kit='clerk', tunic=(.13, .125, .14), cape=(.30, .27, .24), hat=(.11, .10, .11), hair=(.07, .055, .05), cards=[('crop', dict(line=.050, length=.12, g=(0, .30, -1), face=-.050, lift=.006, grav=.5, **{**THIN, 'gap': .0118, 'width': .0155, 'sway': .025, 'vary': .20}, below=lambda k: k[1] < -.088))], cap=dict(front=58, side=98, back=126, puff=.008)),
    'beom': dict(body=dict(male=1, age=.90, muscle=.60, weight=.50, height=.50, asian=.55), skin=dict(tone=(.66, .475, .375), age=.92, blush=.6, brow=(.62, .55, .46), browt=1.3, stubble=1.0, beard=(.50, .48, .45), dirt=.25, scalp=(.45, .43, .40), seed=19), eyes=(.24, .20, .15), kit='miner', tunic=(.42, .37, .31), hood=(.25, .31, .35), hose=(.24, .21, .18), hair=(.62, .57, .49), cards=[('whiskers', dict(length=.030, chin=1.5, mous=.034)), ('crop', dict(line=.050, length=.05, g=(0, .2, -1), face=-.055, lift=.006, layers=1, thick=.0035, width=.024))], cap=dict(front=60, side=88, back=100), beard=dict(depth=.010, chin=.016)),
    'm1': dict(body=dict(male=1, age=.52, muscle=.6, weight=.52, height=.55, asian=.6), skin=dict(tone=(.70, .505, .395), age=.45, stubble=.6, dirt=.15, scalp=(.12, .08, .055), seed=21), eyes=(.21, .14, .08), kit='peasant', tunic=(.30, .36, .43), hose=(.35, .28, .20), coif=(.76, .71, .61), sleeve=.45, hair=(.13, .09, .06), cards=[('crop', dict(line=.054, length=.055, g=(0, .2, -1), face=-.050, lift=.006, layers=1, thick=.0035, width=.024))], cap=dict(front=58, side=92, back=116)),
    'm2': dict(body=dict(male=1, age=.70, muscle=.55, weight=.62, height=.50, asian=.4), skin=dict(tone=(.69, .495, .385), age=.68, stubble=.8, beard=(.24, .16, .10), blush=.8, scalp=(.24, .16, .10), seed=22), eyes=(.25, .20, .13), kit='peasant', tunic=(.45, .32, .19), hose=(.22, .20, .18), cape=(.35, .39, .24), hat=(.50, .39, .24), wrap=True, tex='caban', hair=(.26, .17, .105), cards=[('whiskers', dict(length=.017, chin=1.05, mous=.030, low=-.118)), ('crop', dict(line=.050, length=.075, g=(0, .30, -1), face=-.052, wave=True, lift=.009, **THIN))], cap=dict(front=60, side=96, back=122), beard=dict(depth=.009, chin=.004, low=-.118)),
    'f1': dict(body=dict(male=0, age=.50, muscle=.5, weight=.48, height=.5, asian=.65, cup=.45), skin=dict(scalp_part=True, scalp_k=.93, tone=(.77, .58, .47), age=.32, blush=.8, brow=(.10, .065, .045), scalp=(.12, .08, .05), scalp_line=-.012, lips=(.70, .39, .35), seed=23), eyes=(.20, .13, .07), kit='cook', tunic=(.40, .24, .22), apron=(.63, .57, .46), sleeve=.80, hair=(.15, .095, .06), scarf=(.50, .56, .58), cards=[('parted', dict(line=.060))], cap=dict(front=55, side=90, back=112)),
    'f2': dict(body=dict(male=0, age=.82, muscle=.45, weight=.58, height=.42, asian=.6, cup=.5, firm=.3), skin=dict(scalp_part=True, scalp_k=.93, tone=(.73, .54, .435), age=.85, blush=.7, brow=(.58, .51, .43), scalp=(.46, .44, .41), lips=(.64, .38, .34), seed=24), eyes=(.22, .17, .12), kit='cook', tunic=(.29, .33, .30), apron=(.50, .44, .36), scarf=(.36, .27, .20), sleeve=.85, hair=(.55, .53, .50), cards=[('parted', dict(line=.058))], cap=dict(front=56, side=90, back=112)),
})
# 얼굴 생김새: MakeHuman 얼굴 손잡이 (-1~1, l-은 양쪽). 사람마다 코·턱·광대·눈매·입이 다르다
h, n, c, k, m, e, b, f, r, a, q = 'head/head-', 'nose/nose-', 'chin/chin-', 'cheek/l-cheek-', 'mouth/mouth-', 'eyes/l-eye-', 'eyebrows/eyebrows-', 'forehead/forehead-', 'ears/l-ear-', 'asym/asym-', 'neck/neck-'
FACE = {
    'hero':   {h+'oval': .3, c+'bones': .45, c+'prominent': .35, c+'width': .2, k+'bones': .45, k+'volume': -.35, n+'scale-vert': .2, n+'hump': .3, n+'width2': -.2, b+'trans-forward': .35, m+'scale-horiz': .15, a+'nose-2-l': .25},
    'maro':   {h+'rectangular': .35, h+'scale-vert': .06, r+'scale': .4, r+'lobe': .9, n+'scale-vert': .4, n+'hump': .65, n+'point': -.4, k+'bones': .8, k+'volume': -.7, f+'scale-vert': .1, f+'temple': -.4, e+'eyefold': -.6, e+'bag': .7, m+'angles': .3, c+'prominent': .4},
    'dodam':  {h+'square': .2, h+'oval': .2, c+'bones': .42, c+'width': .12, c+'height': .1, k+'bones': .7, n+'scale-horiz': .15, n+'hump': .4, a+'nose-2-l': .6, m+'scale-horiz': .3, m+'lowerlip-volume': .35, e+'scale': -.1, b+'angle': .3, q+'scale-horiz': .2},
    'nuri':   {h+'round': .5, h+'fat': .5, k+'volume': .6, q+'double': .9, c+'height': -.3, n+'scale-horiz': .4, n+'volume': .55, n+'point-width': .7, n+'scale-vert': -.2, e+'scale': -.25, e+'bag': .4, m+'scale-horiz': .2, k+'trans': .3},
    'hansol': {h+'rectangular': .5, c+'bones': .75, c+'width': .45, c+'prominent': .5, c+'cleft': .7, b+'trans-forward': .42, n+'scale-horiz': .35, n+'width1': .4, n+'scale-depth': .25, k+'bones': .45, q+'scale-horiz': .6, f+'scale-vert': -.2, e+'scale': -.2, m+'scale-horiz': .25, m+'upperlip-volume': -.3, r+'scale': .2},
    'haemi':  {h+'round': .5, k+'volume': .6, k+'bones': .35, n+'scale-vert': -.25, n+'point-width': .4, m+'scale-horiz': .35, m+'angles': .45, m+'dimples': .5, e+'bag': .3, e+'eyefold': -.2, q+'double': .4, c+'height': -.1, c+'width': .15},
    'dolmi':  {h+'square': .45, h+'scale-horiz': .15, f+'scale-vert': -.3, b+'trans-forward': .5, b+'trans-down': .4, n+'scale-horiz': .6, n+'hump': .8, n+'flaring': .4, a+'nose-1-r': .6, k+'bones': .5, c+'bones': .75, c+'prognathism': .45, m+'scale-horiz': .1, m+'lowerlip-height': -.3, r+'scale': .3, r+'flap': .4},
    'bori':   {h+'round': .3, e+'scale': .35, n+'scale-vert': -.3, n+'point': .45, r+'wing': .8, k+'volume': .35, c+'width': -.2, m+'scale-horiz': -.1},
    'garam':  {h+'invertedtriangular': .3, h+'scale-horiz': -.25, h+'scale-vert': .2, k+'bones': .55, k+'volume': -.6, k+'inner': -.4, n+'scale-horiz': -.4, n+'scale-vert': .4, n+'hump': .35, n+'point-width': -.5, m+'scale-horiz': .1, m+'upperlip-volume': -.4, m+'lowerlip-volume': -.3, m+'angles': -.25, c+'width': -.25, e+'trans-in': .35, c+'prominent': .35, e+'height2': -.3, b+'angle': .25, e+'bag': .4},
    'beom':   {h+'diamond': .6, k+'volume': -.9, k+'bones': .95, n+'scale-vert': .2, n+'volume': .7, n+'hump': .55, n+'point-width': .5, a+'jaw-1-l': .6, a+'nose-3-r': .5, c+'prognathism': .55, c+'jaw-drop': .4, e+'bag': .9, e+'eyefold': -.7, r+'scale': .55, r+'lobe': .6, f+'temple': -.5, m+'lowerlip-volume': -.3, m+'scale-horiz': .2},
    'm1':     {h+'oval': .5, n+'scale-horiz': .2, n+'point': .35, r+'wing': .7, c+'prominent': -.5, c+'height': -.2, e+'trans-out': .3, m+'upperlip-volume': .35},
    'm2':     {h+'square': .3, h+'fat': .55, n+'scale-vert': .35, n+'width3': .5, n+'curve': .45, c+'width': .4, k+'volume': .4, a+'eye-1-l': .5, b+'trans-down': .3},
    'f1':     {h+'oval': .4, n+'scale-horiz': -.25, n+'point': .4, e+'scale': .22, m+'scale-horiz': -.1, m+'lowerlip-volume': .45, m+'upperlip-volume': .25, c+'width': -.3, k+'bones': .35},
    'f2':     {h+'round': .3, k+'volume': -.5, k+'bones': .7, n+'point': -.45, n+'scale-vert': .15, n+'hump': .35, c+'prominent': .55, c+'prognathism': .35, m+'upperlip-volume': -.6, m+'lowerlip-volume': -.5, m+'scale-horiz': -.1, e+'bag': .8, e+'eyefold': -.8, q+'double': .4},
}
for _n, _d in FACE.items(): FOLK[_n]['body']['details'] = _d
# 주인공 앞머리: 두건 밖으로 보이는 이마 쪽만 심는다. 가마에서 흘러 옆으로 쓸리고, 쓸린 쪽으로 갈수록 길다
FOLK['hero'].update(hair=(.13, .085, .055), cards=[('crop', dict(line=.057, length=.098, g=(1.05, .05, -1), spread=.20, gap=.0112, width=.0145, thick=.0028, layers=3, lift=.0070, vary=.60, tip=.08, grav=.36, sway=.065, stiff=.55, whorl=.020, over=1, under=2,
    below=lambda k: k[1] < (.043 - .22 * max(0, k[0] + .02) if k[2] > -.045 and abs(k[0]) < .050 else -.002)))], cap=dict(front=57, side=92, back=110, gap=.0015, puff=.003, tint=(.062, .041, .027)))
