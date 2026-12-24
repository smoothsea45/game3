"""사람들 재단서: 몸·얼굴·옷차림. 옷은 중세 유럽 농촌·광산 마을 차림을 따른다
(무릎 위 웃옷 튜닉 + 다리통 hose + 뒤집어 꿰맨 가죽신/장화 + 어깨 덮개 달린 두건 gugel + 광부 엉덩이 가죽 Arschleder)."""
import math, numpy as np
from mathutils import Vector
import mh, wear, skin, hair
from wear import *
import build as B, time
T0 = [time.time()]
def lap(n): t = time.time(); print('   ', n, round(t - T0[0], 1)); T0[0] = t

FOLK = {
    'hero': dict(size=2048, body=dict(male=1, age=.50, muscle=.60, weight=.48, height=.58, asian=.55), skin=dict(tone=(.72, .525, .415), age=.40, stubble=.45, dirt=.22, blush=.55, brow=(.09, .06, .04), scalp=(.10, .07, .05), seed=3), eyes=(.25, .15, .08), kit='miner', tunic=(.56, .47, .34), hood=(.375, .185, .145), hose=(.17, .145, .125)),
}

FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')
def head_hands(s, R, keep_head=None, arms=0.0, density=(2.0, 1.25)):
    """맨살: 얼굴·목·손 (옷에 가린 살은 뺀다)"""
    m = s.m; sk = dict(R['skin']); sk.setdefault('male', m.p.get('male', 1) > .5); C, Bm, Ro = skin.body_maps(m.raw, 1024 if s.draft else 2048, sk); mat = B.flesh(C, Bm, Ro, C.shape[0]); nz = m.j['neck'].z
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

def tuck(o, m, z):
    """옷자락에 가려지는 다리통을 가늘게 (움직일 때 자락을 뚫고 나오지 않게)"""
    for v in o.data.vertices:
        s = 1 if v.co.x > 0 else -1; a, b = Vector((m.j['l-upper-leg'].x * s, m.j['l-upper-leg'].y, m.j['l-upper-leg'].z)), Vector((m.j['l-knee'].x * s, m.j['l-knee'].y, m.j['l-knee'].z)); t = max(0, min(1.15, (v.co.z - b.z) / (a.z - b.z))); c = b.lerp(a, t); k = max(0, min(1, (v.co.z - z + .03) / .09)); v.co.x += (c.x - v.co.x) * .22 * k; v.co.y += (c.y - v.co.y) * .22 * k
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if min(v.co.z for v in f.verts) > z + .035], context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.update()
def belt(s, objs, z, mat, width=.042, thick=.005, buckle=True, tail=True, metal=None, tilt=0.0, w={'spine_01': .5, 'pelvis': .5}):
    P, O = ring_at(objs, z, 40, .26, tilt=tilt); P2, O2 = ring_at(objs, z, 120, .26, tilt=tilt); lo = strap('belt', P, O, width, thick); hi = strap('belt_hi', P2, O2, width, thick); B.edge_attrs(hi); s.add('belt', lo, hi, mat, dens=1.1, uv='smart', w=None, rigid=w); f = P[0]; out = Vector((0, -1, 0))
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
        k = dict(k); C = hair.Tress(m, k.pop('rs', 5), k.pop('tint', hc), solid); base = C.roots
        if caps: C.roots = lambda f, gap, seed=5, dense=14, base=base: [q for q in base(f, gap, seed, dense) if open_(q[0], q[1])]
        if caps: C.cover = lambda p, n: any(t.ray_cast(Vector(p) + Vector(n) * .001, Vector(n), .07)[0] is not None for t in caps)
        getattr(hair, fn)(m, C, **k); C.V and L.append(C.mesh(s, weigh=weigh))
    s.hair = L + s.hair

def shirt(s, R, col, tint, tex='rough_linen', scale=.22, seed=1, dirt=.4, skirt=True, sub=None, **k):
    lo, hi = tunic(s.m, col, sub=sub or (1 if s.draft else 2), **k); hem = min(v.co.z for v in lo.data.vertices)
    if skirt and k.get('length', .33) > .1: s.skirt_from([lo], lo['hip'] + .02, hem)
    lo['hem'] = hem; garment(s, 'tunic', lo, hi, B.fabric(tint, tex, scale, dirt=dirt, dirtz=hem + .10, seed=seed, stripe=R.get('stripe')), panels(s.m), skirt=1.0 if s.chains else None); return lo, hi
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
    lap('튜닉'); e = m.j['l-eye']; head_hands(s, R, keep_head=lambda c: c.y < e.y + .085 or c.z < j['mouth'].z - .03)
    lap('살'); garment(s, 'tunic', lo, hi, B.fabric(R['tunic'], 'rough_linen', .22, dirt=.5, dirtz=.62, seed=1), panels(m), skirt=1.0)
    h = hose(m, bottom=.16, top=hem + .20, loose=.007); tuck(h, m, hem + .02); garment(s, 'hose', h, subdivided(h, 2 if not d else 1), B.fabric(R['hose'], 'caban', .30, dirt=.45, dirtz=.42, hem=False, seed=2), legs(m), dens=.8)
    b = boots(m, height=.30, cuff=.05); garment(s, 'boots', b, subdivided(b, 2 if not d else 1), B.leather((.25, .155, .095), dirt=.55, dirtz=.10, seed=3), legs(m), dens=1.0)
    lea = B.leather((.27, .165, .10), seed=5, scuff=.35)
    P, O = belt(s, [hi], bz, lea); pouch(s, P, O, 9, B.leather((.33, .21, .125), 'fabric_leather_02', .25, seed=7)); 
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

def elder(s, R):
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = shirt(s, R, col, R['tunic'], 'caban', .30, length=.66, rows=12, loose=.020, arms=.030, sleeve=.94, flare=.013, slack=.09, dirt=.25); iron([lo, hi], lo['belt'] - .05, lo['hem'], half=0, rest=.024); legwear(s, (.24, .21, .18), .42, bottom=.10); footwear(s, (.20, .13, .09), .14, 0); head_hands(s, R)
    sash = B.fabric((.33, .13, .09), 'rough_linen', .15, dirt=0, seed=6); belt(s, [hi], lo['belt'], sash, width=.055, thick=.007, buckle=False); cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .30)
    P, C, _ = skull(m, 66, 92, 104, .013, 7, 28, 10)
    for i, r in enumerate(P): k = max(0, 1 - i / 4); P[i] = [p + Vector((0, .018 * k, .020 * k)) for p in r]
    hat(s, shellmesh('hat', P, True, rim(P, C, [(.005, .010), (.007, -.004), (.006, -.022), (-.004, -.024)])), C, B.fabric(R['hat'], 'caban', .22, dirt=0, seed=8))

def smith(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .22, length=.27, sleeve=-.30, loose=.015, arms=.022, slack=.09, dirt=.55); iron([lo, hi], lo['belt'] - .05, lo['hem']); legwear(s, R['hose'], lo['hem']); footwear(s); head_hands(s, R, arms=1.0)
    bz = lo['belt']; ap = front_apron(m, [hi], bz + .01, .48, 9.5, bib=j['l-shoulder'].z - .075, gap=.009, n=25, rows=13); tuck_under([lo, hi], ap); garment(s, 'apron', ap, subdivided(ap, 1 if s.draft else 3), B.leather((.27, .165, .10), 'fabric_leather_02', .45, seed=9, scuff=.8, dirt=.45, dirtz=1.0, dirtc=(.07, .06, .055)), skirt=1.0); belt(s, [hi, ap], bz, B.leather((.18, .11, .07), seed=5), buckle=True)
    for sx in (1, -1):      # 가슴판 어깨끈 (목 뒤로)
        pts = []; outs = []; T = [BVHTree.FromPolygons([tuple(v.co) for v in o.data.vertices], [tuple(q.vertices) for q in o.data.polygons]) for o in (hi, ap)] + [m.bvh(('helper-tights', 'body'))]; zc = j['l-shoulder'].z - .10; way = [(math.pi * i / 13, zc) for i in range(14)] + [(math.pi, zc + (bz - zc) * i / 7) for i in range(1, 8)]
        for a, z in way:
            x = .075 + .005 * math.sin(a) if z == zc else .075 - .045 * (zc - z) / (zc - bz); c = Vector((sx * x, j['l-shoulder'].y, z)); dr = Vector((0, -math.cos(a), math.sin(a) * 1.15)).normalized(); h = [t.ray_cast(c + dr * .4, -dr, .5) for t in T]; h = [q[0] for q in h if q[0]] or [c + dr * .1]; b_ = max(h, key=lambda q: (q - c).length); pts.append(b_ + dr * .004); outs.append(dr)
        bm = bmesh.new(); R_ = [[bm.verts.new(p + Vector((x * .013, 0, 0)) + o * y) for x, y in ((-1, 0), (-1, .004), (1, .004), (1, 0))] for p, o in zip(pts, outs)]
        for A, C in zip(R_, R_[1:]):
            for k in range(3): bm.faces.new((A[k], C[k], C[k + 1], A[k + 1]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); t = new_obj('strap', bm); garment(s, f'strap{sx}', t, subdivided(t, 2), B.leather((.20, .12, .075), seed=5), uv='smart', dens=.8)
    kl, kh = kerchief(m, proxy(m, .006, head=True, extra=[lo]), sub=1 if s.draft else 2); garment(s, 'kerchief', kl, kh, B.fabric(R['scarf'], 'rough_linen', .16, dirt=.0, seed=7), lambda c, n: int(c.x > 0), dens=1.0)

def merchant(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'crepe_satin' if False else 'caban', .22, length=.34, sleeve=.92, loose=.014, arms=.018, slack=.08, dirt=.05); legwear(s, R['hose'], lo['hem']); footwear(s, (.17, .10, .07), .15, 0, dirt=.2); head_hands(s, R)
    c2 = proxy(m, .005, extra=[lo]); vl, vh = torso_shell(m, 'surcoat', gap=.040, open_=.055, rows=6, flare=.012, col=c2, sub=1 if s.draft else 2, slack=.04, armhole=.022, bend=1.5); garment(s, 'surcoat', vl, vh, B.fabric(R['coat'], 'knitted_fleece', .3, dirt=.05, seed=4), panels(m), skirt=1.0)
    rolltrim(s, vl, (.30, .21, .14), .0155); belt(s, [hi], lo['belt'], B.leather((.16, .09, .06), seed=5), metal=B.metal((.72, .56, .26), .3, rust=0)); P, O = ring_at([hi], lo['belt'], 40, .26); pouch(s, P, O, 6, B.leather((.36, .20, .11), 'fabric_leather_02', .25, seed=7), (.10, .05, .12))
    o, C = felt_hat(m, crown=.07, brim=.050, curl=.040, droop=.004); hat(s, o, C, B.fabric(R['hat'], 'caban', .22, dirt=0, seed=8))

def rolltrim(s, o, tint, r=.012, name='trim', skirt=1.0, seed=4):
    """가장자리에 말아 붙인 양털: 둘레를 따라가는 도톰한 줄 + 곱슬한 겉"""
    from mathutils import noise
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); loops = loops_of(bm); lows, highs = [], []
    def tube(P, NR, seg, N, lump, out, closed=True):
        n = len(P); k0 = len(out[0])
        for i in range(n):
            d = (P[(i + 1) % n] - P[i - 1]).normalized(); a = NR[i] - d * NR[i].dot(d); a.normalize(); q = d.cross(a)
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
        for step, N, lump, out in ((.022, 6, False, lo_), (.0042 if not s.draft else .0065, 18 if not s.draft else 12, True, hi_)):
            n = max(8, round(T[-1] / step)); Q = [at(T[-1] * i / n) for i in range(n)]; P = [q[0] + q[1] * r * .35 for q in Q]
            for _ in range(2 if not lump else 6): P = [(P[i - 1] + P[i] * 2 + P[(i + 1) % n]) * .25 for i in range(n)]
            tube(P, [q[1] for q in Q], None, N, lump, out)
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

def beardcap(s, R, depth=.012, chin=.022, cheek=-.052, low=-.128, tint=None, wide=.066):
    """수염 덩어리: 얼굴 살을 떠서 바깥으로 부풀린다. 표정(입 벌림)을 그대로 따라간다"""
    m = s.m; f = skin.face_marks(m.raw); e = f['eye']
    def mark(p): return p[0] / f['kx'], float(np.interp(p[2], f['ys'], f['yc'])), (-p[1] - e[2]) / f['k']
    def zone(x, y, z): a = abs(x); top = cheek - max(0, .034 - a) * .75 if a > .012 else -.0925; return z > -.080 and low < y < top and a < wide and not (a < .027 and y > -.0885)
    bm = from_groups(m, 'beard', ('body',), lambda q, c: all(m.dom[i] in ('head', 'neck_01') for i in q) and zone(*mark(c))); bm.normal_update(); D = {v: (0 if v.is_boundary else 9) for v in bm.verts}
    for _ in range(12):
        for g in bm.edges: a, b = g.verts; L = g.calc_length(); D[a] = min(D[a], D[b] + L); D[b] = min(D[b], D[a] + L)
    uvl = bm.loops.layers.uv.verify(); N = {v: v.normal.copy() for v in bm.verts}
    for v in bm.verts:
        x, y, z = mark(v.co); k = min(1, D[v] / .016); k = k * k * (3 - 2 * k); c = math.exp(-(x / .026) ** 2) * min(1, max(0, (-.072 - y) / .02)); v.co += N[v] * (-.0008 + depth * k) + Vector((0, -chin * .35, -chin)) * k * c
    for q in bm.faces:
        for lp in q.loops: x, y, z = mark(lp.vert.co); lp[uvl].uv = (math.atan2(x, z + .09) / 3.0 + .5, y * 6)
    o = new_obj('beard', bm); garment(s, 'beard', o, subdivided(o, 1 if s.draft else 2), B.strandmat(tint or R['hair'], 5, 46, 1.5), lambda c, n: 0, dens=1.3)

def woodman(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'caban', .28, length=.30, sleeve=.80, loose=.018, arms=.024, slack=.10, dirt=.5); legwear(s, R['hose'], lo['hem'], wrap=True, bottom=.13); footwear(s, (.24, .15, .09), .15, 0); head_hands(s, R)
    c2 = proxy(m, .005, extra=[lo]); vl, vh = torso_shell(m, 'vest', gap=.040, open_=.050, rows=2, flare=.010, col=c2, sub=1 if s.draft else 2, slack=.02, armhole=.02, bend=3); garment(s, 'vest', vl, vh, B.leather(R['fur'], 'fabric_leather_02', .42, seed=3, scuff=.55, dirt=.3, dirtz=.75), panels(m), skirt=1.0); rolltrim(s, vl, R.get('trim', (.66, .58, .45)), .0165)
    lea = B.leather((.22, .135, .08), seed=5); P, O = belt(s, [hi, vh], lo['belt'], lea, width=.05); pouch(s, P, O, 31, B.leather((.30, .19, .11), 'fabric_leather_02', .25, seed=7))

def cook(s, R):
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .24, length=.64, rows=12, loose=.014, arms=.020, sleeve=R.get('sleeve', .55), flare=.020, slack=.08, dirt=.25); iron([lo, hi], lo['belt'] - .05, lo['hem']); legwear(s, (.30, .26, .21), .42, bottom=.10); footwear(s, (.22, .14, .09), .13, 0); head_hands(s, R, arms=1.0)
    bz = lo['belt']; ap = front_apron(m, [hi], bz + .012, .56, 8.0, gap=.008, flare=.012, n=25, rows=15); tuck_under([lo, hi], ap); garment(s, 'apron', ap, subdivided(ap, 1 if s.draft else 3), B.fabric(R['apron'], 'rough_linen', .16, dirt=.35, dirtz=.55, seed=9), skirt=1.0); belt(s, [hi, ap], bz + .008, B.fabric(R['apron'], 'rough_linen', .12, dirt=0, seed=6), width=.022, thick=.005, buckle=False, tail=False)
    if R.get('scarf'): kl, kh = kerchief(m, proxy(m, .006, head=True, extra=[lo]), sub=1 if s.draft else 2); garment(s, 'kerchief', kl, kh, B.fabric(R['scarf'], 'rough_linen', .16, dirt=.0, seed=7), lambda c, n: int(c.x > 0), dens=1.0)
    else:
        n = j['neck']; hd = j['head-2']; braid(s, [Vector((0, hd.y + .085, j['l-eye'].z - .01)), Vector((0, n.y + .075, n.z + .02)), Vector((.02, n.y + .100, n.z - .10)), Vector((.035, n.y + .115, n.z - .22)), Vector((.03, n.y + .110, n.z - .33))], .019, B.strandmat(R['hair'], 3, 40, 14))

def haircap(s, R, front=57, side=88, back=112, gap=.004, puff=.008, tilt=14, tint=None, part=None):
    """머리숱 덩어리: 가장자리는 살갗에 스며든다 (멀리서도 이것이 머리로 보인다)"""
    if any(p.name in ('kerchief', 'coif', 'hood') for p in s.parts): gap, puff = .0015, .002      # 수건 밑에 눌린 머리
    P, C, _ = skull(s.m, front, side, back, gap, 9, 32, tilt, puff, sink=True); o = shellmesh('haircap', P); garment(s, 'haircap', o, subdivided(o, 1 if s.draft else 2), B.strandmat(tint or R['hair'], 1), lambda c, n: 0, dens=1.0, rigid='head')

def swept(m, H, n=90, length=.10, line=.060, lift=.013, tail=.05, width=.015, wave=True):
    """뒤로 넘긴 머리: 앞머리선 → 뒤로, 뒤통수 → 아래로"""
    top = lambda x, y, z: y > line - .012 - max(0, abs(x) - .045) * 1.2 or (z < -.06 and y > -.02)
    hair.locks(m, H, n, lambda p, nr, c: Vector((c[0] * 2.0, 1.0, .15 if c[1] > .06 else -.6)), length, top, width, lift, .10, .8, wave=wave)
    hair.locks(m, H, n // 2, lambda p, nr, c: Vector((c[0] * 1.5, .25, -1)), length * .6 + tail, lambda x, y, z: z < -.070 and -.045 < y < .02, width, lift * .8, .35, .6, wave=wave, seed=23)
def bowl(m, H, n=130, length=.085, line=.058, lift=.012, width=.014, wave=False, bangs=.045):
    """바가지머리: 정수리에서 사방으로"""
    top = Vector((0, m.j['head-2'].y + .012, m.h)); hair.locks(m, H, n, lambda p, nr, c: Vector((p.x - top.x, p.y - top.y, -.01)).normalized() + Vector((0, 0, -.35)), length, lambda x, y, z: y > line - .004 or (z < -.03 and y > -.03) or (abs(x) > .06 and y > .005), width, lift, .20, .85, wave=wave)
    hair.locks(m, H, 34, lambda p, nr, c: Vector((c[0] * 2.5, -.55, -.8)), bangs, lambda x, y, z: z > -.05 and line - .004 < y < line + .02 and abs(x) < .055, width, lift * .8, .30, .8, wave=wave, seed=29)
hair.swept = swept; hair.bowl = bowl

def mason(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .24, length=.31, sleeve=.35, loose=.018, arms=.024, slack=.10, dirt=.55); iron([lo, hi], lo['belt'] - .05, lo['hem']); legwear(s, R['hose'], lo['hem'], wrap=True, bottom=.13); footwear(s, (.27, .19, .13), .16, 0); head_hands(s, R, arms=1.0)
    bz = lo['belt']; ap = front_apron(m, [hi], bz + .01, .38, 8.5, gap=.009, n=25, rows=12); tuck_under([lo, hi], ap); garment(s, 'apron', ap, subdivided(ap, 1 if s.draft else 3), B.leather((.38, .29, .20), 'fabric_leather_02', .45, seed=9, scuff=.8, dirt=.5, dirtz=1.0, dirtc=(.55, .52, .47)), skirt=1.0); belt(s, [hi, ap], bz, B.leather((.22, .14, .09), seed=5))
    o, C = felt_hat(m, crown=.10, brim=.095, droop=.022, front=68, side=84, back=90); hat(s, o, C, B.fabric(R['hat'], 'hessian_230', .16, dirt=.0, seed=8, bump=.002, wear_=.4))

def child(s, R):
    m = s.m; col = proxy(m, .004); lo, hi = shirt(s, R, col, R['tunic'], 'rough_linen', .22, length=.24, rows=6, sleeve=.62, loose=.016, arms=.022, slack=.09, dirt=.5); legwear(s, R['hose'], lo['hem'], bottom=.12); footwear(s, (.28, .19, .12), .11, 0); head_hands(s, R, arms=1.0); belt(s, [hi], lo['belt'], B.fabric((.40, .30, .18), 'hessian_230', .1, seed=6, dirt=0), width=.022, thick=.006, buckle=False)
    if R.get('cape'): cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .13)

def clerk(s, R):
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = shirt(s, R, col, R['tunic'], 'caban', .30, length=.64, rows=12, loose=.015, arms=.018, sleeve=.95, flare=.010, slack=.07, dirt=.05); iron([lo, hi], lo['belt'] - .05, lo['hem'], half=0, rest=.022); legwear(s, (.09, .085, .09), .42, bottom=.10); footwear(s, (.10, .07, .06), .13, 0, dirt=.15); head_hands(s, R); belt(s, [hi], lo['belt'], B.leather((.10, .065, .05), seed=5), width=.03, metal=B.metal((.70, .55, .28), .3, rust=0)); cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .16)
    P, C, _ = skull(m, 62, 86, 100, .012, 7, 28, 10)
    for i, r in enumerate(P): k = max(0, 1 - i / 6); P[i] = [Vector((p.x * (1 + .10 * k), p.y + .010 * k, p.z + .018 * min(1, k * 2.2))) for p in r]
    hat(s, shellmesh('hat', P, True, rim(P, C, [(.004, .006), (.005, -.002)])), C, B.fabric(R['hat'], 'caban', .22, dirt=0, seed=8)); P, O = ring_at([hi], lo['belt'] - .02, 40, .26); pouch(s, P, O, 32, B.leather((.27, .15, .09), 'fabric_leather_02', .3, seed=7), (.17, .05, .13), .05)

def peasant(s, R):
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = shirt(s, R, col, R['tunic'], R.get('tex', 'rough_linen'), .24, length=.33, sleeve=R.get('sleeve', .85), loose=.017, arms=.021, slack=.10, dirt=.45); legwear(s, R['hose'], lo['hem'], wrap=R.get('wrap'), bottom=.13); footwear(s, (.24, .155, .10), .15 if R.get('wrap') else .24, 0 if R.get('wrap') else .04); head_hands(s, R, arms=1.0 if R.get('sleeve', .85) < .6 else 0); belt(s, [hi], lo['belt'], B.leather((.22, .14, .09), seed=5), width=.034)
    if R.get('hat'): o, C = felt_hat(m, crown=.085, brim=.075, droop=.012, front=68, side=86, back=92); hat(s, o, C, B.fabric(R['hat'], 'hessian_230', .16, dirt=0, seed=8, bump=.002, wear_=.4))
    elif R.get('coif'): P, C, _ = skull(m, 58, 112, 122, .008, 9, 30, 12); garment(s, 'coif', *(lambda o: (o, subdivided(o, 1 if s.draft else 2)))(shellmesh('coif', P)), B.fabric(R['coif'], 'rough_linen', .15, dirt=.0, seed=7, seams=True), lambda c, n: int(c.x > 0), rigid='head')
    if R.get('cape'): cape_only(s, proxy(m, .005, extra=[lo]), R['cape'], .22)

KITS = dict(miner=miner, elder=elder, smith=smith, merchant=merchant, woodman=woodman, cook=cook, mason=mason, child=child, clerk=clerk, peasant=peasant)
HAIRK = dict(line=.062)
FOLK.update({
    'maro': dict(body=dict(male=1, age=.93, muscle=.42, weight=.45, height=.47, asian=.55), skin=dict(tone=(.74, .545, .435), age=.95, blush=.5, brow=(.62, .60, .56), browt=1.5, stubble=.5, beard=(.62, .60, .57), seed=11), eyes=(.23, .16, .10), kit='elder', tunic=(.30, .35, .40), cape=(.20, .24, .17), hat=(.24, .21, .18), hair=(.80, .75, .66), cards=[('whiskers', dict(length=.050, chin=1.75, gap=.0098, width=.0165, thick=.003, lift=.008, mous=.044, curl=.30)), ('crop', dict(line=.050, length=.135, g=(0, .30, -1), face=-.052, wave=True, lift=.009, grav=.5))], cap=dict(front=60, side=92, back=116), beard=dict(depth=.018, chin=.075)),
    'dodam': dict(body=dict(male=0, age=.52, muscle=.86, weight=.52, height=.62, asian=.6, cup=.35), skin=dict(tone=(.68, .485, .375), age=.42, blush=.7, brow=(.07, .05, .04), dirt=.42, scalp=(.07, .05, .04), lips=(.62, .36, .32), seed=12), eyes=(.18, .11, .06), kit='smith', tunic=(.50, .43, .33), hose=(.20, .17, .15), scarf=(.42, .16, .10), hair=(.08, .055, .04), cards=[('crop', dict(line=.060, length=.09, g=(0, 1, -.35), spread=-1.2, lift=.0034, thick=.0024, width=.024, sway=.02, layers=2, gap=.0150, vary=.2, grav=.05))], cap=dict(front=55, side=90, back=112)),
    'nuri': dict(body=dict(male=1, age=.68, muscle=.45, weight=.90, height=.46, asian=.5), skin=dict(tone=(.76, .55, .44), age=.62, blush=.95, brow=(.16, .10, .06), stubble=.25, beard=(.20, .13, .08), scalp=(.18, .11, .07), seed=13), eyes=(.22, .16, .09), kit='merchant', tunic=(.58, .43, .16), coat=(.33, .09, .10), hose=(.16, .19, .13), hat=(.20, .24, .13), hair=(.20, .125, .075), cards=[('whiskers', dict(length=.022, chin=2.1, cheek=-.090, wide=.027, mous=.040)), ('crop', dict(line=.052, length=.085, g=(0, .30, -1), face=-.052, wave=True, lift=.009))], cap=dict(front=60, side=92, back=114), beard=dict(depth=.008, chin=.018, wide=.026)),
    'hansol': dict(body=dict(male=1, age=.60, muscle=.92, weight=.58, height=.66, asian=.45), skin=dict(tone=(.68, .48, .37), age=.55, blush=.7, brow=(.17, .10, .06), browt=1.5, stubble=.9, beard=(.18, .11, .065), dirt=.18, scalp=(.19, .115, .065), seed=14), eyes=(.26, .20, .11), kit='woodman', tunic=(.32, .36, .23), hose=(.29, .22, .16), fur=(.40, .285, .19), hair=(.23, .14, .08), cards=[('whiskers', dict(length=.040, chin=1.6, mous=.036)), ('crop', dict(line=.058, length=.135, g=(0, .95, -.50), lift=.013, wave=True, width=.032, grav=.32))], cap=dict(front=56, side=98, back=122, puff=.013), beard=dict(depth=.013, chin=.026)),
    'haemi': dict(body=dict(male=0, age=.70, muscle=.5, weight=.70, height=.45, asian=.6, cup=.6, firm=.4), skin=dict(tone=(.76, .565, .455), age=.6, blush=.95, brow=(.14, .095, .07), scalp=(.13, .09, .065), lips=(.70, .38, .34), seed=15), eyes=(.20, .13, .07), kit='cook', tunic=(.60, .40, .20), apron=(.78, .74, .65), scarf=(.80, .76, .67), hair=(.16, .11, .08), cards=[('crop', dict(line=.060, length=.09, g=(0, .9, -.20), part=0.0, spread=-1.2, lift=.0034, thick=.0024, width=.024, sway=.02, layers=2, gap=.0150, vary=.2, grav=.05))], cap=dict(front=55, side=90, back=112)),
    'dolmi': dict(body=dict(male=1, age=.76, muscle=.75, weight=.60, height=.52, asian=.55), skin=dict(tone=(.67, .48, .375), age=.75, blush=.6, brow=(.30, .27, .24), stubble=1.0, beard=(.36, .33, .30), dirt=.12, scalp=(.33, .30, .27), seed=16), eyes=(.21, .15, .09), kit='mason', tunic=(.52, .50, .46), hose=(.33, .29, .24), hat=(.55, .42, .24), hair=(.36, .33, .30), beard=dict(depth=.009, chin=.016, cheek=-.066), cards=[('whiskers', dict(length=.018, chin=1.25, cheek=-.070, mous=.038)), ('crop', dict(line=.048, length=.060, g=(0, .30, -1), face=-.052, lift=.008, thick=.004, width=.026))], cap=dict(front=62, side=92, back=116)),
    'bori': dict(body=dict(male=.4, age=.205, muscle=.5, weight=.5, height=.5, asian=.65), skin=dict(tone=(.78, .585, .47), age=.12, blush=.9, brow=(.13, .085, .055), freckle=.7, scalp=(.14, .09, .055), scalp_line=-.020, male=False, lips=(.72, .42, .38), dirt=.12, seed=17), eyes=(.22, .14, .07), kit='child', tunic=(.36, .42, .46), hose=(.42, .33, .23), cape=(.62, .44, .16), hair=(.17, .11, .065), cards=[('crop', dict(line=.050, length=.125, g=(0, 0, -1), spread=.25, gap=.0165, layers=3, lift=.0145, thick=.0050, width=.027, grav=.50, vary=.22, sway=.05, whorl=.018, below=lambda k: k[1] < (.024 if k[2] > -.045 and abs(k[0]) < .052 else -.012 if k[2] > -.09 else -.040)))], cap=dict(front=57, side=97, back=120, gap=.0015, puff=.003)),
    'garam': dict(body=dict(male=1, age=.54, muscle=.38, weight=.38, height=.68, asian=.6), skin=dict(tone=(.76, .58, .475), age=.45, blush=.25, brow=(.06, .045, .04), browt=.8, stubble=.08, scalp=(.06, .045, .04), eyeshade=.6, seed=18), eyes=(.15, .11, .08), kit='clerk', tunic=(.13, .125, .14), cape=(.30, .27, .24), hat=(.11, .10, .11), hair=(.07, .055, .05), cards=[('crop', dict(line=.050, length=.17, g=(0, .30, -1), face=-.050, lift=.008, thick=.004, sway=.02, grav=.5, vary=.12, below=lambda k: k[1] < -.062))], cap=dict(front=58, side=98, back=126, puff=.008)),
    'beom': dict(body=dict(male=1, age=.90, muscle=.60, weight=.50, height=.50, asian=.55), skin=dict(tone=(.66, .475, .375), age=.92, blush=.6, brow=(.50, .48, .45), browt=1.3, stubble=1.0, beard=(.50, .48, .45), dirt=.25, scalp=(.45, .43, .40), seed=19), eyes=(.24, .20, .15), kit='miner', tunic=(.42, .37, .31), hood=(.25, .31, .35), hose=(.24, .21, .18), hair=(.62, .57, .49), cards=[('whiskers', dict(length=.030, chin=1.5, mous=.034)), ('crop', dict(line=.050, length=.05, g=(0, .2, -1), face=-.055, lift=.006, layers=1, thick=.0035, width=.024))], cap=dict(front=60, side=88, back=100), beard=dict(depth=.010, chin=.016)),
    'm1': dict(body=dict(male=1, age=.52, muscle=.6, weight=.52, height=.55, asian=.6), skin=dict(tone=(.70, .505, .395), age=.45, stubble=.6, dirt=.15, scalp=(.12, .08, .055), seed=21), eyes=(.21, .14, .08), kit='peasant', tunic=(.30, .36, .43), hose=(.35, .28, .20), coif=(.76, .71, .61), sleeve=.45, hair=(.13, .09, .06), cards=[('crop', dict(line=.054, length=.055, g=(0, .2, -1), face=-.050, lift=.006, layers=1, thick=.0035, width=.024))], cap=dict(front=58, side=92, back=116)),
    'm2': dict(body=dict(male=1, age=.70, muscle=.55, weight=.62, height=.50, asian=.4), skin=dict(tone=(.69, .495, .385), age=.68, stubble=.8, beard=(.24, .16, .10), blush=.8, scalp=(.24, .16, .10), seed=22), eyes=(.25, .20, .13), kit='peasant', tunic=(.45, .32, .19), hose=(.22, .20, .18), cape=(.35, .39, .24), hat=(.50, .39, .24), wrap=True, tex='caban', hair=(.26, .17, .105), cards=[('whiskers', dict(length=.026, chin=1.4, mous=.032)), ('crop', dict(line=.050, length=.075, g=(0, .30, -1), face=-.052, wave=True, lift=.009))], cap=dict(front=60, side=96, back=122), beard=dict(depth=.009, chin=.012)),
    'f1': dict(body=dict(male=0, age=.50, muscle=.5, weight=.48, height=.5, asian=.65, cup=.45), skin=dict(tone=(.77, .58, .47), age=.32, blush=.8, brow=(.10, .065, .045), scalp=(.12, .08, .05), lips=(.70, .39, .35), seed=23), eyes=(.20, .13, .07), kit='cook', tunic=(.40, .24, .22), apron=(.63, .57, .46), sleeve=.80, hair=(.15, .095, .06), cards=[('crop', dict(line=.060, length=.135, g=(0, .75, -.42), part=0.0, lift=.007, thick=.0040, width=.030, sway=.015, vary=.12, grav=.1, stiff=.35))], cap=dict(front=54, side=96, back=122, puff=.006)),
    'f2': dict(body=dict(male=0, age=.82, muscle=.45, weight=.58, height=.42, asian=.6, cup=.5, firm=.3), skin=dict(tone=(.73, .54, .435), age=.85, blush=.7, brow=(.46, .43, .40), scalp=(.46, .44, .41), lips=(.64, .38, .34), seed=24), eyes=(.22, .17, .12), kit='cook', tunic=(.29, .33, .30), apron=(.50, .44, .36), scarf=(.36, .27, .20), sleeve=.85, hair=(.55, .53, .50), cards=[('crop', dict(line=.058, length=.09, g=(0, .9, -.20), part=0.0, spread=-1.2, lift=.0034, thick=.0024, width=.024, sway=.02, layers=2, gap=.0150, vary=.2, grav=.05))], cap=dict(front=56, side=90, back=112)),
})
FOLK['hero'].update(hair=(.13, .085, .055), cards=[('crop', dict(line=.060, length=.055, g=(.4, -.35, -1), lift=.007, layers=2, thick=.0038, width=.025, sway=.10))], cap=dict(front=55, side=88, back=100))
