"""옷 짓기 (블렌더). 몸 보조 면을 잘라 옷본을 만들고, 천 시뮬레이션으로 주름을 잡는다. 좌표는 블렌더(z 위, -y 앞), 미터."""
import bpy, bmesh, math, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import mh

def B(v): return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)          # MakeHuman(y 위) → 블렌더(z 위)

class Man:
    """몸 하나: 정점 v(블렌더 좌표), 뼈 가중치 W, 관절 j, 레이캐스트용 나무"""
    def reshape(s, raw): return raw                      # 만화풍(toonkit)이 머리·손발을 바꾸는 자리
    def joints(s, raw): return mh.joints(raw)
    def __init__(s, **p):
        s.p = p; s.raw = s.reshape(mh.human(**p)); s.v = B(s.raw); s.F = mh.base()[2]; s.uv = mh.base()[1]; s.names, s.W = mh.weights()
        s.j = {k: Vector((x[0], -x[2], x[1])) for k, x in s.joints(s.raw).items()}
        g = mh.groups(); s.g = g; b = s.v[g['body']]; s.h = b[:, 2].max()
        s.dom = np.array(s.names)[s.W.argmax(1)]
        s.tree = s.bvh(('body',))
    def bvh(s, keep, push=0):
        used = [f for g, f, _ in s.F if g in keep]; return BVHTree.FromPolygons([tuple(x) for x in s.v], used)

def link(o): bpy.context.scene.collection.objects.link(o); return o
def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o

def from_groups(m, name, groups, keep=None):
    """몸 자료의 면 무리에서 bmesh. 정점 층 'mh'에 원래 번호를 남긴다. keep(정점번호 배열, 면 가운데)→bool"""
    bm = bmesh.new(); lay = bm.verts.layers.int.new('mh'); uvl = bm.loops.layers.uv.new('UVMap'); vs = {}
    for g, f, t in m.F:
        if g not in groups: continue
        c = Vector(m.v[f].mean(0))
        if keep and not keep(f, c): continue
        for i in f:
            if i not in vs: q = bm.verts.new(m.v[i]); q[lay] = i; vs[i] = q
        try: fc = bm.faces.new([vs[i] for i in f])
        except ValueError: continue
        for lp, ti in zip(fc.loops, t): lp[uvl].uv = m.uv[ti]
    bm.normal_update(); return bm

def bisect(bm, co, no, faces=None):
    """평면으로 잘라 no 쪽을 버린다 (faces: 이 면들만)"""
    geom = (list(faces) if faces is not None else list(bm.faces))
    es = {e for f in geom for e in f.edges}; vs = {v for f in geom for v in f.verts}
    lay = bm.verts.layers.int.get('mh'); old = {v: v[lay] for v in bm.verts} if lay else {}
    r = bmesh.ops.bisect_plane(bm, geom=geom + list(es) + list(vs), plane_co=co, plane_no=no, clear_outer=True)
    if lay:       # 잘린 자리의 새 정점: 번호가 평균 나지 않게 이웃 것을 받는다
        new = [v for v in bm.verts if v not in old]
        for _ in range(3):
            for v in list(new):
                q = [w for e in v.link_edges for w in (e.other_vert(v),) if w not in new]
                if q: v[lay] = min(q, key=lambda w: (w.co - v.co).length)[lay]; new.remove(v)
        for v in new: v[lay] = -1
    bm.normal_update(); return r

def loops_of(bm):
    """열린 가장자리 고리들 [정점 차례]"""
    es = [e for e in bm.edges if e.is_boundary]; seen = set(); out = []
    adj = {}
    for e in es:
        for v in e.verts: adj.setdefault(v, []).append(e.other_vert(v))
    for v in adj:
        if v in seen: continue
        L = [v]; seen.add(v); cur = v
        while True:
            nx = [w for w in adj[cur] if w not in seen]
            if not nx: break
            cur = nx[0]; seen.add(cur); L.append(cur)
        out.append(L)
    return out

def push(bm, fn):
    """법선 쪽으로 fn(정점)만큼 띄운다"""
    bm.normal_update(); d = [(v, v.normal * fn(v)) for v in bm.verts]
    for v, x in d: v.co += x

def relax(bm, n=2, k=0.5, fn=None):
    for _ in range(n):
        d = {}
        for v in bm.verts:
            if v.is_boundary: continue
            q = [e.other_vert(v).co for e in v.link_edges]
            if q: d[v] = v.co.lerp(sum(q, Vector()) / len(q), k * (fn(v) if fn else 1))
        for v, c in d.items(): v.co = c

def hang(bm, loop, zs, radius):
    """고리에서 치마를 아래로 이어 뽑는다. radius(각도 이음, 높이 z, 앞 고리 점) → 새 점"""
    ring = list(loop); lay = bm.verts.layers.int['mh']
    for z in zs:
        nr = []
        for v in ring:
            w = bm.verts.new(radius(v.co, z)); w[lay] = v[lay]; nr.append(w)
        n = len(ring)
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            bm.faces.new((a, nr[i], nr[(i + 1) % n], b))
        ring = nr
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update(); return ring

def proxy(m, push_=0.004, head=False, extra=()):
    """천이 부딪칠 성긴 몸: 보조 옷 면 + (머리) + 이미 입은 옷들"""
    bm = from_groups(m, 'proxy', ('helper-tights',)); push(bm, lambda v: push_)
    if head:
        inner = set(range(13380, 13606))
        def keep(f, c): return any(m.dom[i] in ('head', 'neck_01') for i in f)
        b2 = from_groups(m, 'h', ('body',), keep); push(b2, lambda v: push_); me = bpy.data.meshes.new('t'); b2.to_mesh(me); b2.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    for o in extra: bm.from_mesh(o.data)
    o = new_obj('proxy', bm); o.hide_render = True
    o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = 0.004; o.collision.cloth_friction = 10; o.collision.damping = 0.7
    return o

def cloth(o, col, frames=30, sub=2, loose=0.06, pin=None, bend=0.5, tens=12, mass=0.25, gravity=1.0, dist=0.004, quality=5, air=1.0, selfd=0):
    """천 시뮬레이션: 잘게 나눈 옷본(o)을 몸(col) 위에서 늘어뜨린다 → 주름 진 고해상 사본. loose = 여유 천"""
    hi = o.copy(); hi.data = o.data.copy(); hi.name = o.name + '_hi'; link(hi)
    if pin:
        g = hi.vertex_groups.new(name='pin')
        for i, w in pin.items():
            if w > 0: g.add([i], w, 'REPLACE')
    if sub: s = hi.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = sub; apply(hi, 'sub')
    bpy.context.view_layer.objects.active = hi
    m = hi.modifiers.new('cloth', 'CLOTH'); s = m.settings
    s.quality = quality; s.mass = mass; s.tension_stiffness = s.compression_stiffness = tens; s.shear_stiffness = tens * 0.5; s.bending_stiffness = bend; s.air_damping = air
    s.tension_damping = s.compression_damping = 8; s.shear_damping = 5; s.bending_damping = 0.6
    s.shrink_min = -loose; s.effector_weights.gravity = gravity
    if pin: s.vertex_group_mass = 'pin'; s.pin_stiffness = 1.0
    c = m.collision_settings; c.distance_min = dist; c.collision_quality = 2; c.use_self_collision = selfd > 0
    if selfd: c.self_distance_min = selfd; c.self_friction = 5
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
    hide = [x for x in bpy.context.scene.objects if x not in (hi, col) and not x.hide_viewport]
    for x in hide: x.hide_viewport = True
    sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f); bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(hi.evaluated_get(dg))
    hi.modifiers.clear(); hi.data = me; sc.frame_set(1)
    for x in hide: x.hide_viewport = False
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return hi

def apply(o, name):
    dg = bpy.context.evaluated_depsgraph_get(); sv = [(m.name, m.show_viewport) for m in o.modifiers]
    for m in o.modifiers: m.show_viewport = m.name == name
    dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.remove(o.modifiers[name]); o.data = me
    for n, s in sv:
        if n in o.modifiers: o.modifiers[n].show_viewport = s

def subdivided(o, levels=2, name='_hi'):
    hi = o.copy(); hi.data = o.data.copy(); hi.name = o.name + name; link(hi); s = hi.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = levels; apply(hi, 'sub')
    hi.data.polygons.foreach_set('use_smooth', [True] * len(hi.data.polygons)); return hi

def folds(o, m, belt=None, amp=1.0, sleeve=1.0, body=1.0, skirt=0.0, seed=0, close=0.0):
    """천 주름을 새긴다(고해상 사본): 겨드랑이에서 뻗는 당김 주름 · 팔오금과 소매 끝에 몰린 주름 · 허리띠 위로 부푼 주름.
    시뮬레이션만으로는 큰 자락 주름만 남아 솜인형처럼 매끈해 보인다. 골은 좁고 등은 둥글게, 세기는 군데군데 다르게"""
    import skin
    me = o.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.empty(n * 3); me.vertices.foreach_get('normal', nr); nr = nr.reshape(-1, 3); sm = skin.sm; fbm = skin.fbm
    ridge = lambda x: np.abs(np.sin(np.pi * x)) ** .72 - .62          # 둥근 등, 좁은 골
    brk = sm(-.30, .35, fbm(co * 15 + 13, 2, seed + 8))          # 주름이 이어지다 끊기다
    w1 = fbm(co * 9, 3, seed + 1); w2 = fbm(co * 9 + 31, 3, seed + 2); spot = sm(-.35, .45, fbm(co * 7 + 77, 2, seed + 3)); h = np.zeros(n); sh = m.j['l-shoulder']; onarm = np.zeros(n)
    for s in (1, -1):
        a, e, w = [np.array(p) for p in arm(m, s)]; L1, L2 = np.linalg.norm(e - a), np.linalg.norm(w - e); d1, d2 = (e - a) / L1, (w - e) / L2; t1 = np.clip((co - a) @ d1 / L1, -.2, 1); t2 = np.clip((co - e) @ d2 / L2, 0, 1.2); q1 = co - a - np.outer(t1 * L1, d1); q2 = co - e - np.outer(t2 * L2, d2); r1, r2 = np.linalg.norm(q1, axis=1), np.linalg.norm(q2, axis=1); k = r2 < r1
        S = np.where(k, L1 + t2 * L2, t1 * L1); q = np.where(k[:, None], q2, q1); d = np.where(k[:, None], d2, d1); u = np.array([0, -1., 0]) - d * (d @ np.array([0, -1., 0]))[:, None]; u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(d, u); th = np.arctan2((q * v).sum(1), (q * u).sum(1)) * s; r = np.minimum(r1, r2)
        on = sm(sh.x - .015, sh.x + .045, co[:, 0] * s) * (r < .17) * sm(-.02, .04, S); onarm = np.maximum(onarm, on); inner = .5 + .5 * np.cos(th - .35)      # 0 = 팔 앞쪽(오금)
        if close and (on > .5).any(): end = S[on > .5].max(); on = on * sm(end - .012, end - .012 - close, S)
        el = np.exp(-((S - L1 + .004) / .058) ** 2); x = S / .034 + .30 * np.sin(th + .6) + .55 * w1; h += on * sleeve * el * (.0100 * ridge(x) * (.16 + .84 * inner) * (.35 + .65 * brk))          # 팔오금에 접힌 주름
        sp = np.exp(-((S - L1 * .50) / .080) ** 2); x = S / .060 + th / np.pi * 1.0 + .60 * w2; h += on * sleeve * sp * .0068 * ridge(x) * (.12 + .88 * brk)                      # 위팔을 감아 도는 당김
        fo = sm(L1 + .045, L1 + .10, S); x = S / .040 - th / np.pi * .5 + .55 * w1; h += on * sleeve * fo * .0062 * ridge(x) * (.15 + .85 * brk)          # 팔뚝에 밀려 쌓인 주름
        # 겨드랑이 앞뒤로 눌려 접힌 세로 주름 (팔이 몸통에 붙는 자리)
        dx = np.abs(co[:, 0]) - (sh.x - .030); off = 1 - sm(sh.x - .005, sh.x + .045, co[:, 0] * s); z0 = a[2]; h += (co[:, 0] * s > 0) * off * body * .0075 * ridge(dx / .030 + .45 * w1 + (co[:, 2] - z0) * 2.2) * np.exp(-(dx / .042) ** 2) * sm(z0 + .015, z0 - .06, co[:, 2]) * sm(z0 - .30, z0 - .12, co[:, 2]) * (.45 + .55 * spot)
    if belt is not None:      # 어깨에서 띠까지 늘어진 넓은 세로 주름: 띠에 가까울수록 깊다
        c0 = co.mean(0); th0 = np.arctan2(co[:, 0], -(co[:, 1] - sh.y)); down = np.clip((sh.z - .02 - co[:, 2]) / max(.05, sh.z - .02 - belt), 0, 1) ** 1.3 * sm(belt - .01, belt + .02, co[:, 2]); h += (1 - onarm) * body * down * .0062 * ridge(th0 * 2.7 + .80 * w1 + .35 * w2) * (.40 + .60 * spot)
    if belt is not None:
        c = co[np.abs(co[:, 2] - belt) < .02].mean(0) if (np.abs(co[:, 2] - belt) < .02).any() else co.mean(0); th = np.arctan2(co[:, 0] - c[0], -(co[:, 1] - c[1])); dz = co[:, 2] - belt; tors = 1 - onarm
        up = sm(.008, .026, dz) * np.exp(-np.clip(dz - .02, 0, 1) / .055); h += tors * body * up * .0058 * ridge(th * 5.4 + .9 * w1) * (.35 + .65 * spot); h += tors * body * np.exp(-((dz - .040) / .022) ** 2) * .0050          # 띠 위로 부푼 천
        dn = sm(-.010, -.030, dz) * np.exp(-np.clip(-dz - .03, 0, 1) / .11); h += tors * dn * .0050 * ridge(th * 6.4 + 1.5 * w2)          # 띠 밑으로 모인 잔주름
        if skirt: h += tors * sm(-.06, -.16, dz) * skirt * .0040 * ridge(th * 5.2 + 1.5 * w1) * spot
    h += (fbm(co * np.array([26, 26, 11]), 3, seed + 5) * .0011 + fbm(co * 60, 2, seed + 6) * .00035)          # 잔 울퉁불퉁
    edge = np.ones(n); bm = bmesh.new(); bm.from_mesh(me); near = {v.index for v in bm.verts if v.is_boundary}
    for step in range(3):
        for i in near: edge[i] = min(edge[i], step / 3)
        bm.verts.ensure_lookup_table(); near = {e.other_vert(bm.verts[i]).index for i in near for e in bm.verts[i].link_edges} - near
    bm.free(); co = co + nr * (h * amp * edge)[:, None]; me.vertices.foreach_set('co', co.ravel()); me.update()

def settle(lo, hi, k=1.0):
    """성긴 옷본의 정점을 주름 진 사본의 같은 정점 자리로 (나눈 그물은 원래 정점이 앞에 온다)"""
    for i, v in enumerate(lo.data.vertices): v.co = v.co.lerp(hi.data.vertices[i].co, k)

def arm(m, s): return [Vector((m.j[k].x * s, m.j[k].y, m.j[k].z)) for k in ('l-shoulder', 'l-elbow', 'l-hand')]
def leg(m, s): return [Vector((m.j[k].x * s, m.j[k].y, m.j[k].z)) for k in ('l-upper-leg', 'l-knee', 'l-ankle')]

def tunic(m, col, name='tunic', length=0.33, sleeve=0.86, loose=0.016, arms=0.02, flare=0.018, rows=7, neck=0.0, vneck=0.45, slack=0.10, belt=True, bend=0.4, frames=26, sub=2, blouse=0.0, hipx=0.0):
    """웃옷: 몸통·소매 + 허리 아래 자락. length = 골반에서 내려오는 길이, sleeve = 팔꿈치~손목 어디까지(0~1, 음수면 위팔까지)"""
    j = m.j; hip = j['l-upper-leg'].z + 0.03
    bm = from_groups(m, name, ('helper-tights',), lambda f, c: not any(m.dom[i][:4] in ('foot', 'ball', 'calf') for i in f)); lay = bm.verts.layers.int['mh']
    bisect(bm, (0, 0, hip), (0, 0, -1))
    for s in (1, -1):
        a, e, w = arm(m, s); p, d = (e + (w - e) * sleeve, (w - e).normalized()) if sleeve >= 0 else (e + (a - e) * -sleeve, (e - a).normalized())
        bisect(bm, p, d, [f for f in bm.faces if f.calc_center_median().x * s > 0.17])
    n = j['neck']; bisect(bm, (0, n.y - 0.02, n.z - 0.005 - neck), Vector((0, -vneck, 1)))
    def lo(v):
        b = m.dom[v[lay]]; return arms if 'arm' in b else loose if ('spine' in b or 'pelvis' in b or 'thigh' in b) else 0.012
    push(bm, lo)
    ring = min(loops_of(bm), key=lambda L: min(v.co.z for v in L)); cx = sum((v.co for v in ring), Vector()) / len(ring)
    def rad(co, z): d = Vector((co.x - cx.x, co.y - cx.y, 0)); return Vector((co.x, co.y, z)) + d.normalized() * flare
    if length > 0.02: hang(bm, ring, [hip - length * i / rows for i in range(1, rows + 1)], rad)
    o = new_obj(name, bm); bz = j['spine-3'].z + 0.005; pin = {}
    for v in o.data.vertices:
        if v.co.z > n.z - 0.03 - neck and abs(v.co.x) < 0.14: pin[v.index] = 1
        if belt and abs(v.co.z - bz) < 0.022 and abs(v.co.x) < 0.3: pin[v.index] = 1
    hi = cloth(o, col, frames=frames, sub=sub, loose=slack, pin=pin, bend=bend); settle(o, hi); o['belt'] = bz; o['hip'] = hip; return o, hi

def hose(m, name='hose', top=None, loose=0.006, calf=0.004, bottom=0.10, wrinkle=0.0):
    """바지(다리통). top = 위쪽 높이"""
    j = m.j; bm = from_groups(m, name, ('helper-tights',), lambda f, c: any(m.dom[i][:5] in ('thigh', 'calf_', 'foot_', 'pelvi') for i in f)); lay = bm.verts.layers.int['mh']
    bisect(bm, (0, 0, top or j['l-upper-leg'].z + 0.05), (0, 0, 1)); bisect(bm, (0, 0, bottom), (0, 0, -1))
    kz = j['l-knee'].z
    push(bm, lambda v: calf + (loose - calf) * min(1, max(0, (v.co.z - kz + 0.08) / 0.2)))
    return new_obj(name, bm)

def boots(m, name='boots', height=0.26, thick=0.007, cuff=0.045, sole=0.016, heel=0.010):
    """장화: 발 보조 면을 부풀리고 밑창·접힌 목을 단다"""
    j = m.j; bm = from_groups(m, name, ('helper-tights',), lambda f, c: any(m.dom[i][:4] in ('foot', 'ball', 'calf') for i in f)); lay = bm.verts.layers.int['mh']
    bisect(bm, (0, 0, height), (0, 0, 1)); ank = j['l-ankle'].z
    relax(bm, 3, 0.5, lambda v: 1 if v.co.z < 0.05 and v.co.y < j['l-foot-1'].y + 0.05 else 0.25)
    push(bm, lambda v: thick + (0.006 if v.co.z > ank + 0.03 else 0) + (0.004 if v.co.y < j['l-foot-1'].y and v.co.z > 0.012 else 0))
    for v in bm.verts: v.co.z = max(v.co.z, 0.004)
    # 접힌 목
    if cuff:
        for L in [L for L in loops_of(bm) if min(v.co.z for v in L) > height - 0.03]:
            c = sum((v.co for v in L), Vector()) / len(L); ring = L
            for dz, r in ((0.004, 0.004), (-0.002, 0.011), (-cuff * 0.5, 0.012), (-cuff, 0.010), (-cuff - 0.002, 0.004)):
                nr = []
                for v in L:
                    d = Vector((v.co.x - c.x, v.co.y - c.y, 0)).normalized(); w = bm.verts.new((v.co.x + d.x * r, v.co.y + d.y * r, height + dz + 0.006 * math.sin(3 * math.atan2(d.y, d.x) + c.x * 9))); w[lay] = v[lay]; nr.append(w)
                k = len(L)
                for i in range(k): bm.faces.new((ring[i], nr[i], nr[(i + 1) % k], ring[(i + 1) % k]))
                ring = nr
    o = new_obj(name, bm); bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.verts.layers.int['mh']; bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # 밑창: 발바닥 둘레를 따라 두툼한 판
    for s in (1, -1):
        pts = [v.co for v in bm.verts if v.co.x * s > 0 and v.co.z < 0.05]; a0 = min(pts, key=lambda p: p.y); a1 = max(pts, key=lambda p: p.y); N = 26; ax = (a1 - a0); ax.z = 0; L = ax.length; ax.normalize(); nx = Vector((-ax.y, ax.x, 0)); prof = []
        for i in range(N // 2 + 1):
            t = i / (N // 2); q = [p for p in pts if abs((p - a0).dot(ax) / L - t) < 0.09]
            hi_, lo_ = max((p - a0).dot(nx) for p in q), min((p - a0).dot(nx) for p in q); prof.append((t, hi_, lo_))
        def edge(t, w): return a0 + ax * (t * L) + nx * w
        out = []
        for t, h, l in prof: e = math.sqrt(max(0, 1 - (2 * min(max(t, 0.02), 0.98) - 1) ** 6)); mid = (h + l) / 2; out.append(edge(t * 1.02 - 0.01, mid + (h - mid) * (0.55 + 0.5 * e)))
        for t, h, l in reversed(prof): e = math.sqrt(max(0, 1 - (2 * min(max(t, 0.02), 0.98) - 1) ** 6)); mid = (h + l) / 2; out.append(edge(t * 1.02 - 0.01, mid + (l - mid) * (0.55 + 0.5 * e)))
        vf = min((v for v in bm.verts if v.co.x * s > 0 and v[lay] and v.co.z < 0.03), key=lambda v: (v.co - j['l-foot-1'] * 1).length if s > 0 else (v.co - Vector((-j['l-foot-1'].x, j['l-foot-1'].y, j['l-foot-1'].z))).length)[lay]
        va = min((v for v in bm.verts if v.co.x * s > 0), key=lambda v: (v.co - Vector((j['l-ankle'].x * s, j['l-ankle'].y + 0.03, 0))).length)[lay]
        rings = []
        for z, g in ((sole + 0.004, 0.001), (sole, 0.004), (0.0, 0.003)):
            r = []
            for p in out:
                t = (p - a0).dot(ax) / L; w = bm.verts.new((p.x + (p - (a0 + a1) / 2).normalized().x * g, p.y + (p - (a0 + a1) / 2).normalized().y * g, z + (0.006 * max(0, 1 - t / 0.25) ** 2 if z == 0 else 0))); w[lay] = vf if t < 0.36 else va; r.append(w)
            rings.append(r)
        k = len(out)
        for A, Bb in zip(rings, rings[1:]):
            for i in range(k): bm.faces.new((A[i], Bb[i], Bb[(i + 1) % k], A[(i + 1) % k]))
        for i in range(k // 2 - 1 + 1):
            q = (rings[-1][i], rings[-1][i + 1], rings[-1][k - 2 - i], rings[-1][k - 1 - i])
            if len(set(q)) == 4: bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o

def headshell(m, gap=0.012):
    """머리 둘레를 재는 자: 눈·입 안쪽을 뺀 머리·목 나무"""
    return m.bvh(('body', 'helper-tights'))

def hood(m, col, name='hood', cape=0.30, gap=0.016, open_=0.115, peak=0.03, frames=26, sub=2, nu=30, nv=22, bend=2.5, slack=0.035, back=0.0, neckloose=0.02, only_cape=False, low=0.0):
    """두건(고깔 두건 + 어깨 덮개). 얼굴 구멍에서 뒤로 넘어가 목을 지나 어깨 자락으로 이어지는 통"""
    j = m.j; tree = headshell(m); ch = j['jaw']; top = m.h; hd = j['head']
    pivot = Vector((0, j['jaw'].y + 0.045, j['neck'].z + 0.035)); center0 = Vector((0, j['head-2'].y, j['l-eye'].z - 0.01))
    bm = bmesh.new(); lay = bm.verts.layers.int.new('mh'); rows = []
    face_y = j['l-eye'].y + 0.012; zc = j['mouth'].z + 0.035
    # 1) 얼굴 구멍 → 뒤통수 → 목: 턱 밑을 축으로 도는 면마다 머리를 감싼 고리
    NA = 12
    for k in range(NA + 1):
        a = k / NA; ang = math.radians(4 + 84 * a)
        n_up = Vector((0, math.sin(ang), math.cos(ang)))                    # 면 안에서 '위' 쪽: 앞에서는 z, 끝에서는 +y(뒤)
        c = pivot + n_up * (0.115 - 0.045 * a); row = []
        for i in range(nu):
            f = 2 * math.pi * i / nu; d = Vector((math.sin(f), 0, 0)) - n_up * math.cos(f)      # f=0 턱 밑/목 앞, π 정수리/뒤목
            far = c + d * 0.4; h = tree.ray_cast(far, -d, 0.4)
            r = (h[0] - c).length if h[0] else 0.09
            up = max(0, -math.cos(f)) if False else (1 - math.cos(f)) / 2
            g = gap + peak * math.sin(math.pi * min(1, a * 1.25)) * up ** 3 + neckloose * a * (0.4 + 0.6 * up)
            row.append((c, d, r + g))
        rows.append(row)
    # 고리마다 반지름을 고르게 (귀·코가 비치지 않게)
    R = np.array([[x[2] for x in r] for r in rows])
    for _ in range(3): R = np.maximum(R, (np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 2 * 0.985); R[1:-1] = np.maximum(R[1:-1], (R[:-2] + R[2:]) / 2 * 0.97)
    for _ in range(2): R = R * 0.5 + (np.roll(R, 1, 1) + np.roll(R, -1, 1)) * 0.25
    V = []
    # 얼굴 앞 테두리: 달걀꼴로 앞으로 살짝
    lip = []
    for i in range(nu):
        f = 2 * math.pi * i / nu; w = 0.083 + 0.006 * math.sin(f) ** 2; up = (1 - math.cos(f)) / 2
        z = zc - math.cos(f) * open_ * (1.02 if math.cos(f) < 0 else 1.10); y = face_y + 0.004 + 0.034 * (1 - up) ** 2 + 0.030 * math.sin(f) ** 2 - 0.012 * up ** 3
        lip.append(Vector((math.sin(f) * w, y, z)))
    V.append(lip)
    for k in range(NA + 1): V.append([rows[k][i][0] + rows[k][i][1] * R[k][i] for i in range(nu)])
    # 앞(턱 밑)은 테두리에서 목 앞까지 고르게 늘어뜨린다
    for i in range(nu):
        up = (1 - math.cos(2 * math.pi * i / nu)) / 2; k0 = max(0, 1 - up / 0.45); end = V[NA + 1][i].copy()
        for r in range(1, NA + 1):
            t = r / (NA + 1); q = V[0][i].lerp(end, t); q.y -= 0.012 * math.sin(math.pi * t); q.z -= 0.010 * math.sin(math.pi * t); V[r][i] = V[r][i].lerp(q, k0 ** 0.7)
        V[1][i] = V[1][i].lerp(V[0][i], 0.35 * (1 - k0)); V[2][i] = V[2][i].lerp(V[1][i], 0.15 * (1 - k0))
    # 2) 어깨 자락: 목 고리에서 밖·아래로
    nr = V[-1]; c = sum(nr, Vector()) / nu; NC = max(3, round(cape / 0.035)); sh = j['l-shoulder']
    for k in range(1, NC + 1):
        t = k / NC; row = []
        for i, p in enumerate(nr):
            d = Vector((p.x - c.x, (p.y - c.y), 0)).normalized(); wide = 0.05 + abs(d.x) ** 1.5 * 0.07
            s = cape * t; out = min(s, wide + 0.1) * (0.82 if abs(d.x) > 0.5 else 0.6); drop = (s ** 1.25) * (0.8 if abs(d.x) > 0.5 else 1.0) * 0.9
            row.append(Vector((p.x + d.x * out, p.y + d.y * out, p.z - drop + 0.012)))
        V.append(row)
    if only_cape:
        V = V[NA - 1:]
        for r in range(min(5, len(V))):      # low: 앞 깃을 낮춘다 (긴 턱·수염이 깃에 파묻히지 않게)
            for i, p in enumerate(V[r]): k = low * max(0, math.cos(2 * math.pi * i / nu)) ** 1.5 * (1 - r / 5); p.z -= k; p.y -= k * .55
    vs = [[bm.verts.new(p) for p in r] for r in V]
    for v in bm.verts: v[lay] = -1
    for A, Bb in zip(vs, vs[1:]):
        for i in range(nu): bm.faces.new((A[i], A[(i + 1) % nu], Bb[(i + 1) % nu], Bb[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = new_obj(name, bm); pin = {}
    if only_cape: pin = {i: 1 for i in range(nu * 2)}
    for r in range(0, 0 if only_cape else 9):
        for i in range(nu):
            up = (1 - math.cos(2 * math.pi * i / nu)) / 2; w = 1 if r < 2 else max(max(0, up - 0.45) * 1.8 if r < 8 else 0, (0.75 - r * 0.07) * (up < 0.45))
            if w > 0: pin[r * nu + i] = min(1, w)
    hi = cloth(o, col, frames=frames, sub=sub, loose=slack, pin=pin, bend=bend, tens=14, selfd=0.003 if sub > 1 else 0); settle(o, hi); return o, hi

def ring_at(objs, z, n=48, r=0.24, c=(0, 0), tilt=0.0):
    """높이 z에서 겉옷 둘레를 밖에서 안으로 재어 고리 점을 얻는다"""
    trees = []
    for o in objs: me = o.data; trees.append(BVHTree.FromPolygons([tuple(v.co) for v in me.vertices], [tuple(p.vertices) for p in me.polygons]))
    P = []
    for i in range(n):
        a = 2 * math.pi * i / n; d = Vector((math.sin(a), -math.cos(a), 0)); zz = z + tilt * d.y; o0 = Vector((c[0], c[1], zz)) + d * r; best = 0
        for t in trees:
            h = t.ray_cast(o0, -d, r)
            if h[0]: best = max(best, r - (h[0] - o0).length)
        P.append((d, best, zz))
    R = np.array([p[1] for p in P])
    for _ in range(2): R = np.maximum(R, (np.roll(R, 1) + np.roll(R, -1)) / 2)
    for _ in range(3): R = R * .5 + (np.roll(R, 1) + np.roll(R, -1)) * .25
    return [Vector((c[0], c[1], P[i][2])) + P[i][0] * R[i] for i in range(n)], [p[0] for p in P]

def strap(name, pts, outs, width=0.04, thick=0.004, up=Vector((0, 0, 1)), closed=True, gap=0.001):
    """가죽 띠: 가운데 줄 pts와 바깥 방향 outs를 따라 네모 단면"""
    bm = bmesh.new(); n = len(pts); R = []
    for p, o in zip(pts, outs):
        u = up if isinstance(up, Vector) else Vector(up)
        R.append([bm.verts.new(p + o * gap + u * (-width / 2)), bm.verts.new(p + o * (gap + thick) + u * (-width / 2 + 0.002)), bm.verts.new(p + o * (gap + thick) + u * (width / 2 - 0.002)), bm.verts.new(p + o * gap + u * (width / 2))])
    for i in range(n if closed else n - 1):
        a, b = R[i], R[(i + 1) % n]
        for k in range(3): bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    if not closed: bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)

def box(name, size, at, rot=(0, 0, 0), bevel=0.004, seg=2, taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper and v.co.z > 0: v.co.x *= taper; v.co.y *= taper
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, affect='EDGES', profile=0.6)
    from mathutils import Euler
    M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4(); bmesh.ops.transform(bm, matrix=M, verts=bm.verts); return new_obj(name, bm)

def torus(name, at, R, r, rot=(0, 0, 0), seg=20, sides=6, square=False, scale=(1, 1, 1)):
    from mathutils import Euler
    bm = bmesh.new(); vs = []
    for i in range(seg):
        a = 2 * math.pi * i / seg; c = Vector((math.cos(a), math.sin(a), 0))
        if square: c = Vector((max(-1, min(1, c.x * 1.35)), max(-1, min(1, c.y * 1.35)), 0))
        vs.append([bm.verts.new((c.x * (R + r * math.cos(2 * math.pi * k / sides)) * scale[0], c.y * (R + r * math.cos(2 * math.pi * k / sides)) * scale[1], r * math.sin(2 * math.pi * k / sides) * scale[2])) for k in range(sides)])
    for i in range(seg):
        for k in range(sides): bm.faces.new((vs[i][k], vs[(i + 1) % seg][k], vs[(i + 1) % seg][(k + 1) % sides], vs[i][(k + 1) % sides]))
    M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4(); bmesh.ops.transform(bm, matrix=M, verts=bm.verts); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)

def under(parts, deep=.085, rim=.028):
    """앞치마에 덮인 속옷 자락을 도려낸다 (둘레 rim만큼은 남긴다): 다리가 밀 때 속옷 주름이 앞치마를 뚫고 나오지 않게"""
    ap = [p for p in parts if p.name == 'apron']; tu = [p for p in parts if p.name == 'tunic']
    if not ap or not tu: return
    t = BVHTree.FromPolygons([tuple(v.co) for v in ap[0].lo.data.vertices], [tuple(q.vertices) for q in ap[0].lo.data.polygons]); bm = bmesh.new(); bm.from_mesh(tu[0].lo.data); dead = []
    for f in bm.faces:
        c = f.calc_center_median(); o = Vector((c.x, c.y + .02, 0)); 
        if o.length < 1e-4: continue
        o.normalize(); sd = Vector((-o.y, o.x, 0)); hit = lambda q: t.ray_cast(q - o * .012, o, deep)[0] is not None
        if hit(c) and hit(c + sd * rim) and hit(c - sd * rim) and hit(c - Vector((0, 0, rim * 1.6))) and hit(c + Vector((0, 0, rim * 1.3))): dead.append(f)      # 위쪽도 남긴다: 가슴판 윗선 뒤로 구멍이 보이지 않게
    n = len(dead); bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(tu[0].lo.data); bm.free(); tu[0].lo.data.update(); print('앞치마 밑', n)

def cull(parts, keep=(), reach=0.4, leak=1, loose=()):
    """다른 옷에 완전히 가린 면을 뺀다 (둘레 한 겹은 남긴다). loose = 가리개로 치지 않을 것: 띠·주머니 밑을 비우면 몸을 굽힐 때 그 틈으로 속옷이 보인다"""
    dirs = []
    for i in range(26): z = 1 - (i + .5) / 26 * .95; a = i * 2.399963; r = math.sqrt(1 - z * z); dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    VS, FS = [], []
    for p in (q for q in parts if q.name not in loose): k0 = len(VS); VS += [tuple(v.co) for v in p.lo.data.vertices]; FS += [tuple(i + k0 for i in q.vertices) for q in p.lo.data.polygons]
    T = BVHTree.FromPolygons(VS, FS); n0 = n1 = 0; under(parts)
    hems = [min(v.co.z for v in p.lo.data.vertices) for p in parts if p.name == 'tunic']; leg = max(.52, hems[0] + .24) if hems and loose else .52      # 달릴 때 뒤로 뻗은 다리가 잘려 보이지 않게 자락 위로 넉넉히
    for pi, p in enumerate(parts):
        if p.name in keep: continue
        bm = bmesh.new(); bm.from_mesh(p.lo.data); bm.normal_update(); hid = set()
        for f in bm.faces:
            c = f.calc_center_median(); M = f.normal.to_track_quat('Z', 'Y').to_matrix(); out = 0
            for d in dirs:
                w = M @ d
                if not T.ray_cast(c + f.normal * .0015, w, reach)[0]: out += 1
                if out > leak: break
            if out <= leak: hid.add(f)
        if p.name == 'hose': hid = {f for f in hid if f.calc_center_median().z > leg}      # 치마가 펄럭일 때 보이는 정강이는 남긴다
        core = [f for f in hid if all(g in hid for v in f.verts for g in v.link_faces)]; n0 += len(bm.faces); n1 += len(core); bmesh.ops.delete(bm, geom=core, context='FACES'); bm.to_mesh(p.lo.data); bm.free(); p.lo.data.update()
    print('가려진 면', n1, '/', n0)

def orient(o, m):
    """이어진 조각마다 법선이 몸 바깥을 보게 뒤집는다"""
    if not hasattr(m, 'tights'): m.tights = m.bvh(('helper-tights', 'body'))
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); left = set(bm.faces)
    while left:
        st = [left.pop()]; isl = list(st)
        while st:
            f = st.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g in left: left.discard(g); st.append(g); isl.append(g)
        k = 0
        for f in isl:
            c = f.calc_center_median(); h = m.tights.find_nearest(c)
            if h[0]: k += f.normal.dot((c - h[0]).normalized() if h[3] > .002 else h[1]) * f.calc_area()
        if k < 0: bmesh.ops.reverse_faces(bm, faces=isl)
    bm.normal_update(); bm.to_mesh(o.data); bm.free(); o.data.update()

# ───────── 머리에 쓰는 것
def skull(m, front=60, side=98, back=118, gap=.010, nt=9, np_=28, tilt=12, puff=0.0, lowside=0.0, sink=False):
    """머리통을 감싸는 면: 꼭대기에서 가장자리(앞·옆·뒤 각도)까지. 돌려줌: 점 [줄][칸], 가운데, 자"""
    tree = m.bvh(('body',)); C = Vector((0, m.j['head-2'].y, m.j['l-eye'].z + .030)); t = math.radians(tilt); up = Vector((0, math.sin(t), math.cos(t))); fw = Vector((0, -math.cos(t), math.sin(t))); R = np.zeros((nt + 1, np_)); D = [[None] * np_ for _ in range(nt + 1)]
    for i in range(nt + 1):
        for k in range(np_):
            f = 2 * math.pi * k / np_; c = math.cos(f); mx = side + ((front - side) * c ** 2 if c > 0 else (back - side) * c ** 2); th = math.radians(mx * i / nt); d = (up * math.cos(th) + (fw * math.cos(f) + Vector((math.sin(f), 0, 0))) * math.sin(th)).normalized(); h = tree.ray_cast(C + d * .4, -d, .4); R[i, k] = (h[0] - C).length if h[0] else .1; D[i][k] = d
    R[0] = R[0].mean()
    for _ in range(4): R[1:] = np.maximum(R[1:], (np.roll(R, 1, 1)[1:] + np.roll(R, -1, 1)[1:]) / 2 * .995); R[1:-1] = np.maximum(R[1:-1], (R[:-2] + R[2:]) / 2 * .99)
    for _ in range(2): R[1:] = R[1:] * .5 + (np.roll(R, 1, 1)[1:] + np.roll(R, -1, 1)[1:]) * .25
    P = [[C + D[i][k] * (R[i, k] + (gap + puff * max(0, math.sin(math.pi * (.32 + .68 * i / nt))) ** .7 if not sink else (gap + puff * math.sin(math.pi * (.30 + .70 * i / nt)) ** .7) * min(1, (nt - i) / 1.6) - (.0035 if i == nt else 0))) for k in range(np_)] for i in range(nt + 1)]; return P, C, (up, fw)

def shellmesh(name, P, close_top=True, extra=()):
    bm = bmesh.new(); lay = bm.verts.layers.int.new('mh'); uvl = bm.loops.layers.uv.new('UVMap'); rows = [[bm.verts.new(sum(P[0], Vector()) / len(P[0]))]] if close_top else [[bm.verts.new(p) for p in P[0]]]
    for r in list(P[1:]) + list(extra): rows.append([bm.verts.new(p) for p in r])
    for v in bm.verts: v[lay] = -1
    n = len(P[1]); nr = len(rows) - 1
    for i, (A, Bb) in enumerate(zip(rows, rows[1:])):
        for k in range(n):
            j = (k + 1) % n; q = [(A[0], k + .5, i), (Bb[k], k, i + 1), (Bb[j], k + 1, i + 1)] if len(A) == 1 else [(A[k], k, i), (Bb[k], k, i + 1), (Bb[j], k + 1, i + 1), (A[j], k + 1, i)]; f = bm.faces.new([x[0] for x in q])
            for lp, x in zip(f.loops, q): lp[uvl].uv = (x[1] / n, 1 - x[2] / nr)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)

def rim(P, C, steps):
    """가장자리에서 바깥으로 뻗는 챙: steps [(밖으로, 아래로)]"""
    last = P[-1]; out = []
    for o, d in steps: out.append([p + (Vector((p.x - C.x, p.y - C.y, 0)).normalized()) * (o if not callable(o) else o(k / len(last))) + Vector((0, 0, -d if not callable(d) else -d(k / len(last)))) for k, p in enumerate(last)])
    return out

def kerchief(m, col, front=58, side=100, back=124, gap=.012, tail=.092, sub=2, slack=.05):
    """머릿수건: 이마에서 뒷목까지 감싸고 뒤에 자락이 늘어진다"""
    P, C, _ = skull(m, front, side, back, gap, 8, 28, 14); o = shellmesh('kerchief', P); bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.verts.layers.int['mh']; bm.verts.ensure_lookup_table(); n = 28; last = [bm.verts[1 + 7 * n + k] for k in range(n)]; ks = list(range(10, 19)); ring = [last[k] for k in ks]; b = C.y + .11
    for r in range(1, 6):
        t = r / 5; nr = []
        for i, v in enumerate([last[k] for k in ks]):
            x = (i / 8 * 2 - 1); w = bm.verts.new((v.co.x * (1 - .35 * t) + x * .012 * t, v.co.y + .034 * t + .012 * t * (1 - abs(x)), v.co.z - tail * t * (1 - .55 * abs(x) ** 1.5))); w[lay] = -1; nr.append(w)
        for i in range(8): bm.faces.new((ring[i], nr[i], nr[i + 1], ring[i + 1]))
        ring = nr
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); pin = {v.index: 1.0 for v in o.data.vertices if v.co.y < C.y + .02 or v.co.z > m.j['l-eye'].z + .02}
    hi = cloth(o, col, frames=22, sub=sub, loose=slack, pin=pin, bend=.6, tens=14); settle(o, hi); return o, hi

def rollrim(P, C, wide=.0085, tall=.0165, lift=.55, seed=0):
    """모자 끝을 둥글게 말아 올린 테 (성긴 것, 고운 것)"""
    import skin
    ring = P[-1]; n = len(ring); L = []
    for sub_, N in ((1, 8), (3, 18)):
        pts = []
        for i in range(n * sub_):
            t = i / sub_; a = int(t); f = t - a; p0, p1, p2, p3 = (ring[(a + d) % n] for d in (-1, 0, 1, 2)); pts.append(.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
        bm = bmesh.new(); R = []
        for i, p in enumerate(pts):
            o = Vector((p.x - C.x, p.y - C.y, 0)).normalized(); w = float(skin.fbm(np.array([[p.x * 14, p.y * 14, seed]]), 2, seed)[0]); row = []
            for k in range(N): f = 2 * math.pi * k / N; row.append(bm.verts.new(p + o * (wide * (math.cos(f) + lift) * (1 + .20 * w)) + Vector((0, 0, tall * (math.sin(f) + .62) * (1 + .16 * w) + .0030 * w))))
            R.append(row)
        for i in range(len(R)):
            A, B2 = R[i], R[(i + 1) % len(R)]
            for k in range(N): bm.faces.new((A[k], B2[k], B2[(k + 1) % N], A[(k + 1) % N]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); L.append(new_obj('hatrim', bm))
    return L

def felt_hat(m, crown=.075, brim=.055, gap=.012, droop=.012, curl=.0, tip=0.0, front=66, side=88, back=98):
    """둥근 털모자: 머리통 + 챙"""
    P, C, _ = skull(m, front, side, back, gap, 7, 28, 10)
    for i, r in enumerate(P):
        k = max(0, 1 - i / 5)
        for q, p in enumerate(r): r[q] = p + Vector((0, .012 * k + tip * k * k * .5, crown * (.34 * k ** .8 - .13 * k ** 5) + tip * k * k))
    return shellmesh('hat', P, True, rim(P, C, [(.006, .004), (brim * .35, -.002 + droop * .1 - curl * .3), (brim * .7, droop * .5 - curl * .6), (brim, droop - curl), (brim * .98, droop - curl + .006), (brim * .5, droop * .4 - curl * .4 + .007), (.004, .010)])), C

def torso_shell(m, name, top=None, bottom=0.0, gap=.03, open_=.03, armhole=.0, rows=0, flare=.012, col=None, sub=2, slack=.05, frames=22, bend=.8, neck=.02, sleeve=None):
    """소매 없는 겉옷(조끼·겉저고리): 앞이 open_만큼 트였다"""
    j = m.j; hip = j['l-upper-leg'].z + .03; sx = j['l-shoulder'].x
    bm = from_groups(m, name, ('helper-tights',), lambda f, c: not any(m.dom[i][:4] in ('foot', 'ball', 'calf') for i in f)); lay = bm.verts.layers.int['mh']; bisect(bm, (0, 0, hip), (0, 0, -1))
    for s in (1, -1):
        a, e, w = arm(m, s)
        if sleeve is None: bisect(bm, a + Vector((s * (.012 + armhole), 0, 0)), Vector((s, 0, -.25)), [f for f in bm.faces if f.calc_center_median().x * s > .10])
        else: d = (e - a).normalized(); bisect(bm, a + (e - a) * sleeve, d, [f for f in bm.faces if f.calc_center_median().x * s > .17])
    n = j['neck']; bisect(bm, (0, n.y - .01, n.z - neck), Vector((0, -.55, 1))); push(bm, lambda v: gap * (1 if v.co.z < j['l-shoulder'].z - .05 else .75))
    ring = min(loops_of(bm), key=lambda L: min(v.co.z for v in L)); cx = sum((v.co for v in ring), Vector()) / len(ring)
    if rows: hang(bm, ring, [hip - .055 * i for i in range(1, rows + 1)], lambda co, z: Vector((co.x, co.y, z)) + Vector((co.x - cx.x, co.y - cx.y, 0)).normalized() * flare)
    if bottom: bisect(bm, (0, 0, bottom), (0, 0, -1))
    if open_ is not None:       # 앞을 튼다
        fr = [f for f in bm.faces if f.calc_center_median().y < 0 and abs(f.calc_center_median().x) < open_ and f.normal.y < .2]; bmesh.ops.delete(bm, geom=fr, context='FACES')
        for v in bm.verts:
            if v.is_boundary and v.co.y < 0 and abs(v.co.x) < open_ + .03 and v.co.z < n.z - .06: v.co.x += (math.copysign(open_, v.co.x) - v.co.x) * .7
    o = new_obj(name, bm)
    if col: pin = {v.index: 1 for v in o.data.vertices if v.co.z > j['l-shoulder'].z + .02}; hi = cloth(o, col, frames=frames, sub=sub, loose=slack, pin=pin, bend=bend, tens=14); settle(o, hi)
    else: hi = subdivided(o, sub)
    return o, hi

def soften(o, z1, it=36, k=1.0):
    """z1 아래 자락의 잔구김을 편다 (둘레가 줄지 않게 앞뒤로 민다). 높이는 그대로"""
    me = o.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); deg = np.bincount(E.ravel(), minlength=n).clip(1)[:, None]; w = np.clip((z1 - co[:, 2]) / .10, 0, 1)[:, None] * k
    if len(E) == 0 or w.max() <= 0: return
    for i in range(it * 2):
        a = np.zeros((n, 2)); np.add.at(a, E[:, 0], co[E[:, 1], :2]); np.add.at(a, E[:, 1], co[E[:, 0], :2]); co[:, :2] += (.50 if i % 2 == 0 else -.51) * w * (a / deg - co[:, :2])
    me.vertices.foreach_set('co', co.ravel()); me.update()

def tuck_under(objs, cover, gap=.008):
    """objs(속옷)의 정점이 cover(앞치마)보다 앞으로 나오면 그 뒤로 넣는다"""
    t = BVHTree.FromPolygons([tuple(v.co) for v in cover.data.vertices], [tuple(p.vertices) for p in cover.data.polygons]); Z = [v.co.z for v in cover.data.vertices]; z0, z1 = min(Z), max(Z); cy = .02
    for o in objs:
        for v in o.data.vertices:
            if not z0 - .03 < v.co.z < z1: continue
            d = Vector((v.co.x, v.co.y - cy, 0))
            if d.length < .02 or d.y > 0: continue
            d.normalize(); q = Vector((v.co.x, v.co.y, max(v.co.z, z0 + .002))) - d * .07; h = t.ray_cast(q, d, .13)
            if h[0] is None: continue
            over = .07 - ((h[0] - q).length - gap)
            if over > 0: v.co -= d * over
        o.data.update()

def iron(objs, z1, z0, half=62, deep=.012, rest=.026, side=.45):
    """깊은 치마 주름을 다린다: 각도마다 둘레를 재어 고르게 편 뒤, 그보다 deep(앞)·rest(둘레) 넘게 꺼진 주름을 끌어낸다"""
    n = 96; zs = np.arange(z0 - .01, z1 + .02, .02); hi = objs[-1]; soften(hi, z1, 36 if len(hi.data.vertices) > 9000 else 14)
    if len(objs) > 1: settle(objs[0], hi)
    t = BVHTree.FromPolygons([tuple(v.co) for v in hi.data.vertices], [tuple(p.vertices) for p in hi.data.polygons if p.center.z < z1 + .06 and abs(p.center.x) < .36]); V = np.array([tuple(v.co) for v in hi.data.vertices]); V = V[(V[:, 2] < z1) & (V[:, 2] > z0) & (np.abs(V[:, 0]) < .36)]; cy = float((V[:, 1].min() + V[:, 1].max()) / 2); R = np.zeros((len(zs), n))
    for k, z in enumerate(zs):
        for i in range(n):
            a = 2 * math.pi * i / n; d = Vector((math.sin(a), -math.cos(a), 0)); h = t.ray_cast(Vector((0, cy, float(z))) + d * .8, -d, .8); R[k, i] = .8 - (h[0] - Vector((0, cy, float(z))) - d * .8).length if h[0] else 0
    for k in range(len(zs) - 2, -1, -1):
        if (R[k] == 0).mean() > .3: R[k] = R[k + 1]
    for k in range(1, len(zs)):
        if (R[k] == 0).mean() > .3: R[k] = R[k - 1]
    S = R.copy()
    for _ in range(14): S = np.maximum(S * .985, (np.roll(S, 1, 1) + 2 * S + np.roll(S, -1, 1)) / 4)
    for _ in range(4): S[1:-1] = (S[:-2] + 2 * S[1:-1] + S[2:]) / 4
    for o in objs:
        for v in o.data.vertices:
            if not z0 - .03 < v.co.z < z1 or abs(v.co.x) > .40: continue
            x, y = v.co.x, v.co.y - cy; r = math.hypot(x, y)
            if r < 1e-4: continue
            a = math.atan2(x, -y); u = (a / (2 * math.pi) % 1) * n; i = int(u) % n; f = u - int(u); w = min(max((v.co.z - zs[0]) / .02, 0), len(zs) - 1.001); k = int(w); g = w - k; ii = (i + 1) % n
            q = (S[k, i] * (1 - f) + S[k, ii] * f) * (1 - g) + (S[k + 1, i] * (1 - f) + S[k + 1, ii] * f) * g; e = min(1, max(0, (half + 22 - abs(math.degrees(a))) / 22)); e = e * e * (3 - 2 * e); top = min(1, max(0, (z1 - v.co.z) / .06)); d = deep * e + rest * (1 - e); fold = q - r
            if fold <= 0: continue
            nf = d * (1 - math.exp(-fold / d)); nr = q - nf; r2 = r + (nr - r) * top; v.co.x = x * r2 / r; v.co.y = y * r2 / r + cy
        o.data.update()

def front_apron(m, objs, top, length, width=8.5, bib=None, gap=.008, n=13, rows=9, flare=.02, back=False):
    """앞치마: 겉옷 둘레를 재어 앞(또는 뒤)에 드리운 천. bib = 가슴판 윗높이"""
    bm = bmesh.new(); L = []; zs = [top - length * r / (rows - 1) for r in range(rows)]; c0 = 24 if back else 0
    if bib: zs = [bib - (bib - top) * r / 5 for r in range(5)] + zs
    for z in zs:
        t = max(0, (top - z) / length); Q, N = ring_at(objs, z, 48, .25 + .25 * min(1, t * 1.5)); w = width * (1 - .22 * (1 - min(1, t * 6))) if z <= top else width * .52 + width * .30 * (1 - (z - top) / max(.01, (bib or top) - top)) ** 1.5; row = []
        for i in range(n): a = (c0 + (i / (n - 1) * 2 - 1) * w) % 48; k = int(a) % 48; f = a - int(a); p = Q[k].lerp(Q[(k + 1) % 48], f); o = N[k].lerp(N[(k + 1) % 48], f).normalized(); row.append(bm.verts.new(p + o * (gap + flare * t)))
        L.append(row)
    for A, C in zip(L, L[1:]):
        for i in range(n - 1): bm.faces.new((A[i], C[i], C[i + 1], A[i + 1]))
    return new_obj('apron', bm)

def ring_over(objs, z, n, r, half, tilt=0.0):
    """띠가 지나는 고리: 띠 너비 안에서 가장 바깥 겉을 지나고, 팽팽하게 당겨 오목한 데를 건너뛴다"""
    P, O = ring_at(objs, z, n, r, tilt=tilt); R = np.array([math.hypot(p.x, p.y) for p in P])
    for dz in (-half, -half / 2, half / 2, half): R = np.maximum(R, [math.hypot(p.x, p.y) for p in ring_at(objs, z + dz, n, r, tilt=tilt)[0]])
    c = math.cos(2 * math.pi / n)
    for _ in range(n * 6): a, b = np.roll(R, 1), np.roll(R, -1); R = np.maximum(R, 2 * a * b * c / (a + b))
    Q = [Vector((p.x, p.y, 0)).normalized() * q + Vector((0, 0, p.z)) for p, q in zip(P, R)]
    return Q, [(Vector((0, 0, 1)).cross(Q[i - 1] - Q[(i + 1) % n])).normalized() for i in range(n)]

def cinch(objs, belt, deep=.007, half=.024):
    """띠 두른 자리는 조인다 (주름이 띠를 뚫고 나오지 않게)"""
    for o in objs:
        V = [v for v in o.data.vertices if abs(v.co.z - belt) < half * 2.2 and abs(v.co.x) < .34]
        if not V: continue
        cx, cy = sum(v.co.x for v in V) / len(V), sum(v.co.y for v in V) / len(V)
        for v in V:
            d = Vector((v.co.x - cx, v.co.y - cy, 0)); r = d.length
            if r > .02: v.co -= d / r * deep * math.exp(-((v.co.z - belt) / half) ** 2)
        o.data.update()

def treeof(o): return BVHTree.FromPolygons([tuple(v.co) for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])

def sweep(name, paths, r, N=4, cap=True):
    """줄(점들)을 따라 가는 관: 끈·실·술. paths = [[점…]…], r = 굵기 또는 r(t)"""
    bm = bmesh.new()
    for P in paths:
        R = []; ref = None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = d.cross(ref) if ref else d.cross(Vector((0, 1, 0)) if abs(d.y) < .8 else Vector((1, 0, 0))); a.normalize(); b = d.cross(a); ref = b; q = r(i / (len(P) - 1)) if callable(r) else r
            R.append([bm.verts.new(p + (a * math.cos(2 * math.pi * k / N) + b * math.sin(2 * math.pi * k / N)) * q) for k in range(N)])
        for A, C in zip(R, R[1:]):
            for k in range(N): bm.faces.new((A[k], A[(k + 1) % N], C[(k + 1) % N], C[k]))
        if cap: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)

def smooth_path(P, n):
    """점 몇 개 → 부드러운 n점 줄 (Catmull-Rom)"""
    out = []; m_ = len(P) - 1
    for i in range(n):
        x = i / (n - 1) * m_; k = min(m_ - 1, int(x)); f = x - k; a, b, c, d = P[max(0, k - 1)], P[k], P[k + 1], P[min(m_, k + 2)]; out.append(.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - 3 * c + d - a) * f ** 3))
    return out

def collar(m, neck=0.0, up=.014, vneck=.45, gap=.0045, pleat=.0017, sub=3):
    """속옷(아마 셔츠) 깃: 웃옷 목둘레 위로 조금 보이는 띠. 끈으로 조인 잔주름 → (성긴 것, 고운 것)"""
    n = m.j['neck']; d = Vector((0, -vneck, 1)).normalized(); p0 = Vector((0, n.y - .02, n.z - .005 - neck))
    bm = from_groups(m, 'smock', ('body',), lambda f, c: all(m.dom[i] in ('head', 'neck_01') or m.dom[i][:5] in ('spine', 'clavi', 'upper') for i in f) and c.z > n.z - .12 and abs(c.x) < .17)
    bisect(bm, p0 + d * up, d); bisect(bm, p0 - d * .040, -d)
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    push(bm, lambda v: gap); lo = new_obj('smock', bm); hi = subdivided(lo, sub); c = sum((v.co for v in hi.data.vertices), Vector()) / len(hi.data.vertices)
    for v in hi.data.vertices:
        t = up - (v.co - p0).dot(d); th = math.atan2(v.co.x - c.x, -(v.co.y - c.y)); band = max(0, 1 - max(0, t - .0035) / .0012) if t < .0047 else 0
        v.co += v.normal * (band * .0014 + (1 - band) * pleat * (abs(math.sin(th * 34 + 1.4 * math.sin(th * 5))) ** .7 - .4))
    hi.data.update(); return lo, hi

def front_of(objs):
    """앞에서 보아 가장 앞에 나온 겉 (성긴 옷·고운 옷 가운데)"""
    T = [treeof(o) for o in objs]
    def at(x, z, off=0.0): h = [t.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0] for t in T]; h = [q.y for q in h if q]; return Vector((x, (min(h) if h else -.12) - off, z))
    return at

def lacing(m, objs, z0, z1, rows=7, half=.011, hang_=.07):
    """앞섶: 벌어진 틈(strip)·접힌 섶 가장자리(hem)·엇갈린 끈(cord). objs = 웃옷(성긴 것, 고운 것). → {이름: (성긴 것, 고운 것)}"""
    at = front_of(objs)
    wd = lambda f: half * (1 - .72 * f ** 1.5); zz = lambda f: z0 + (z1 - z0) * f; out = {}
    def strip(n, k):
        bm = bmesh.new(); L = [[bm.verts.new(at(wd(i / n) * (j / k * 2 - 1), zz(i / n), .0030)) for j in range(k + 1)] for i in range(n + 1)]
        for A, C in zip(L, L[1:]):
            for j in range(k): bm.faces.new((A[j], C[j], C[j + 1], A[j + 1]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = new_obj('slit', bm)
        if sum(p.normal.y for p in o.data.polygons) > 0: o.data.flip_normals()
        return o
    out['slit'] = (strip(rows * 3, 2), strip(rows * 6, 6))
    side = lambda s_, n: [at(s_ * (wd(i / n) + .0016), zz(i / n), .0022) for i in range(n + 1)]
    out['slithem'] = (sweep('slithem', [side(1, rows * 2), side(-1, rows * 2)], .0034, 4), sweep('slithem_hi', [smooth_path(side(1, rows * 2), rows * 8), smooth_path(side(-1, rows * 2), rows * 8)], .0033, 10))
    P = []; f = lambda i: (i + .35) / rows
    for i in range(rows - 1):
        for s_ in (1, -1): a, b = at(s_ * (wd(f(i)) + .0055), zz(f(i)), .0036), at(-s_ * (wd(f(i + 1)) + .0055), zz(f(i + 1)), .0036); c = at(0, (a.z + b.z) / 2, .0066 + .0022 * (s_ > 0)); P.append([a, c, b])
    top = f(0)
    for s_ in (1, -1):      # 위에서 매어 늘어뜨린 끈 끝
        a = at(s_ * (wd(top) + .0055), zz(top), .0036); q = [a, at(s_ * .004, zz(top) + .001, .0092), at(-s_ * .006, zz(top) - .010, .0078)]; k = [q[-1]] + [at(-s_ * (.008 + .010 * g), zz(top) - .010 - hang_ * (.8 if s_ > 0 else 1.0) * g, .0066) for g in (.35, .7, 1.0)]; P.append(q); P.append(k)
    out['lace'] = (sweep('lace', P, .0019, 3), sweep('lace_hi', [smooth_path(q, 14) for q in P], .0017, 8)); return out

def cuff(m, lo, back=.030, thick=.0065, front=.010, sub=2):
    """걷어 접은 소매 끝: 웃옷 소매 고리를 감싸는 도톰한 띠 둘 → (성긴 것, 고운 것)"""
    src = bmesh.new(); src.from_mesh(lo.data); src.normal_update(); bm = bmesh.new()
    for L in loops_of(src):
        c = sum((v.co for v in L), Vector()) / len(L)
        if abs(c.x) < .20: continue
        s_ = 1 if c.x > 0 else -1; a, e, w = arm(m, s_); d = ((w - e) if (c - e).dot(w - e) > 0 else (e - a)).normalized(); R = []; prof = [(-back * .7, .0005), (-back, thick * .75), (-back * .55, thick), (-.002, thick * 1.05), (front, thick * .70), (front * .9, -.0010), (-.006, -.0040)]
        for v in L: o = v.co - c; o -= d * o.dot(d); o.normalize(); R.append([bm.verts.new(v.co + d * x + o * y) for x, y in prof])
        for i in range(len(R)):
            for k in range(len(prof) - 1): bm.faces.new((R[i][k], R[(i + 1) % len(R)][k], R[(i + 1) % len(R)][k + 1], R[i][k + 1]))
    src.free(); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); q = new_obj('cuff', bm); hi = subdivided(q, sub + 1); settle(q, hi)
    import skin
    n = len(hi.data.vertices); co = np.array([tuple(v.co) for v in hi.data.vertices]); nr = np.array([tuple(v.normal) for v in hi.data.vertices]); w1 = skin.fbm(co * 14, 3, 5)
    for s_ in (1, -1):
        a, e, w = [np.array(x) for x in arm(m, s_)]; d = (w - e) / np.linalg.norm(w - e); k = co[:, 0] * s_ > 0; z = (co - e) @ d; r = co - e - np.outer(z, d); u = np.array([0, -1., 0]); u = u - d * (d @ u); u /= np.linalg.norm(u); v = np.cross(d, u); th = np.arctan2(r @ v, r @ u); co[k] += (nr * (.0019 * (np.abs(np.sin(np.pi * (z / .0125 + th / np.pi * 1.0 + 1.1 * w1))) ** .7 - .5))[:, None])[k]
    hi.data.vertices.foreach_set('co', co.ravel()); hi.data.update(); return q, hi

def buttons(m, objs, z0, z1, n=8, r=.0052):
    at = front_of(objs); L = []
    for lv in (1, 3):
        bm = bmesh.new()
        for i in range(n):
            h = at(0, z0 + (z1 - z0) * i / (n - 1)); q = bmesh.ops.create_icosphere(bm, subdivisions=lv, radius=r); [setattr(v, 'co', Vector((v.co.x, v.co.y * .72, v.co.z)) + h + Vector((0, -r * .45, 0))) for v in q['verts']]
        L.append(new_obj('buttons', bm))
    return L

def knot(K, r=.0135, seed=0):
    """매듭: 천을 감아 묶은 혹 (성긴 것, 고운 것)"""
    import skin
    L = []
    for u, v in ((8, 5), (40, 24)):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
        for q in bm.verts:
            p = np.array(q.co) / r; w = float(skin.fbm(p[None] * 1.6 + seed, 2, seed)[0]); h = .10 * (abs(math.sin(4.2 * (p[2] * 1.2 + p[0] * .8 + .6 * w))) ** .6 - .5) if v > 6 else 0
            q.co = Vector((p[0] * 1.35, p[1] * .72, p[2] * 1.05)) * r * (1 + h) + Vector(K)
        L.append(new_obj('knot', bm))
    return L

def gather(o, K, n=13, amp=.0075, near=.075, base=.0026, seed=0):
    """매듭(K)으로 모이는 주름: 머릿수건"""
    import skin
    me = o.data; N = len(me.vertices); co = np.empty(N * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.empty(N * 3); me.vertices.foreach_get('normal', nr); nr = nr.reshape(-1, 3); D = co - np.array(K); r = np.linalg.norm(D, axis=1); ph = np.arctan2(D[:, 0], D[:, 2]); w = skin.fbm(co * 13, 3, seed); sp = skin.sm(-.4, .4, skin.fbm(co * 17 + 9, 2, seed + 2))
    h = (np.abs(np.sin(np.pi * (ph / (2 * np.pi) * n + .8 * w))) ** .72 - .6) * (base + amp * np.exp(-np.clip(r - .03, 0, 1) / near)) * (.45 + .55 * sp) + skin.fbm(co * 45, 3, seed + 4) * .0006; co += nr * h[:, None]; me.vertices.foreach_set('co', co.ravel()); me.update()

def wraps(o, m, turns=9, z0=.09, z1=.42, deep=.0035):
    """각반: 다리에 비스듬히 감은 띠 (고해상 면을 켜켜이 밀어 만든다)"""
    for s in (1, -1):
        a, b = Vector((m.j['l-knee'].x * s, m.j['l-knee'].y, m.j['l-knee'].z)), Vector((m.j['l-ankle'].x * s, m.j['l-ankle'].y, m.j['l-ankle'].z)); ax = (a - b).normalized()
        for v in o.data.vertices:
            if v.co.x * s <= 0 or not z0 < v.co.z < z1: continue
            r = v.co - b; h = r.dot(ax); d = r - ax * h; ang = math.atan2(d.x * s, -d.y) / (2 * math.pi); t = (h / ((z1 - z0) / turns) + ang) % 1; v.co += d.normalized() * (deep * (1 - t) + deep * .8)
