"""사람 만들기: python build.py <이름> [--draft] [--shot]  → assets/people/<이름>.bin + _c/_n/_m.webp
몸(mh) → 옷 재단·천 시뮬레이션(wear) → 피부 그림(skin) → 자리 펴기(UV)·굽기(Cycles) → 뼈대·표정과 함께 내보내기."""
import sys, os, time, json, math, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
import mh, wear, skin, pack
from wear import *

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('OUT', os.path.join(HERE, '../../assets/people')); TEX = os.environ.get('PH', 'ph'); TMP = os.environ.get('TMPD', __import__('tempfile').gettempdir())

# ───────── 재질 (굽기용): 색·거칠기·갈래(피부 0, 가죽 .33, 천 .66, 쇠 1)·울퉁불퉁
class Mat:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.n('ShaderNodeOutputMaterial'); s.pos = s.n('ShaderNodeNewGeometry'); s.tc = s.n('ShaderNodeTexCoord'); s.alb = s.rou = s.nrm = None; s.kind = .66
    def n(s, k, **a):
        x = s.t.nodes.new(k)
        for q, v in a.items(): setattr(x, q, v)
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def math(s, op, a, b=None, c=None, clamp=False):
        x = s.n('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, q in enumerate((a, b, c)):
            if q is None: continue
            if isinstance(q, (int, float)): x.inputs[i].default_value = q
            else: s.l(q, x.inputs[i])
        return x.outputs[0]
    def ramp(s, x, a, b, lo=0, hi=1):
        r = s.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); s.l(x, r.inputs[0])
        for i, v in enumerate((a, b, lo, hi)): r.inputs[i + 1].default_value = v
        return r.outputs[0]
    def mix(s, a, b, t, mode='MIX'):
        x = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        for i, q in ((0, t), (6, a), (7, b)):
            if isinstance(q, (int, float)): x.inputs[i].default_value = q
            elif isinstance(q, (tuple, list, np.ndarray)): x.inputs[i].default_value = (*q[:3], 1)
            else: s.l(q, x.inputs[i])
        return x.outputs[2]
    def noise(s, scale, detail=4, rough=.55, seed=0):
        x = s.n('ShaderNodeTexNoise', noise_dimensions='4D'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough; x.inputs['W'].default_value = seed; s.l(s.tc.outputs['Object'], x.inputs['Vector']); return x.outputs[0]
    def z(s): x = s.n('ShaderNodeSeparateXYZ'); s.l(s.pos.outputs['Position'], x.inputs[0]); return x.outputs[2]
    def attr(s, name): x = s.n('ShaderNodeAttribute', attribute_name=name); return x.outputs[2]
    def image(s, path, scale, non=False):
        im = bpy.data.images.load(path, check_existing=True); im.colorspace_settings.name = 'Non-Color' if non else 'sRGB'; x = s.n('ShaderNodeTexImage', image=im, projection='BOX', projection_blend=.25); mp = s.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale,) * 3; mp.inputs['Rotation'].default_value = (0, math.radians(3), 0); s.l(s.tc.outputs['Object'], mp.inputs[0]); s.l(mp.outputs[0], x.inputs[0]); return x
    def bump(s, h, dist, strength=1.0, nrm=None):
        x = s.n('ShaderNodeBump'); x.inputs['Distance'].default_value = dist; x.inputs['Strength'].default_value = strength; s.l(h, x.inputs['Height'])
        if nrm: s.l(nrm, x.inputs['Normal'])
        return x.outputs[0]
    def finish(s):
        s.pb = s.n('ShaderNodeBsdfPrincipled'); s.em = s.n('ShaderNodeEmission'); s.l(s.alb, s.pb.inputs['Base Color'])
        if isinstance(s.rou, (int, float)): v = s.n('ShaderNodeValue'); v.outputs[0].default_value = s.rou; s.rou = v.outputs[0]
        s.l(s.rou, s.pb.inputs['Roughness'])
        if s.nrm: s.l(s.nrm, s.pb.inputs['Normal'])
        s.pb.inputs['Metallic'].default_value = 1 if s.kind > .9 else 0
        ao = s.n('ShaderNodeAmbientOcclusion', samples=16); ao.inputs['Distance'].default_value = .14; s.ao = ao; c = s.n('ShaderNodeCombineColor'); s.l(s.math('ADD', s.math('MULTIPLY', s.math('POWER', ao.outputs['AO'], 1.15), .74), .26), c.inputs[0]); s.l(s.rou, c.inputs[1]); c.inputs[2].default_value = s.kind; getattr(s, 'kindn', None) and s.l(s.kindn, c.inputs[2]); s.orm = c.outputs[0]
        # 색에도 틈 그늘을 조금 (빛 없이도 결이 살게)
        ao2 = s.n('ShaderNodeAmbientOcclusion', samples=8); ao2.inputs['Distance'].default_value = .02; s.albo = s.mix(s.mix(s.alb, (.50, .44, .40), 1.0, 'MULTIPLY'), s.alb, s.ramp(ao2.outputs['AO'], .15, .95)); s.show('pb'); return s
    def show(s, k):
        for q in list(s.out.inputs['Surface'].links): s.t.links.remove(q)
        if k == 'pb': s.l(s.pb.outputs[0], s.out.inputs['Surface'])
        else:
            for q in list(s.em.inputs[0].links): s.t.links.remove(q)
            s.l(s.albo if k == 'alb' else s.orm, s.em.inputs[0]); s.l(s.em.outputs[0], s.out.inputs['Surface'])

def lin3(c): return tuple(float(x) for x in skin.lin(c))
MEAN = {}
def mean_of(path):
    if path not in MEAN:
        from PIL import Image
        MEAN[path] = skin.lin(np.asarray(Image.open(path).convert('RGB').resize((64, 64)), float) / 255).mean((0, 1))
    return MEAN[path]

def fabric(tint, tex='caban', scale=.35, rough=.92, bump=.0006, seams=False, dirt=.35, dirtz=.55, wear_=.25, hem=True, seed=0, vary=.18, dirtc=(.20, .15, .105), stripe=None, tintk=1.0):
    """천: 스캔 짜임 × 물들인 빛깔 + 얼룩·밑단 때·해진 모서리 + 감침질"""
    m = Mat('천'); p = f'{TEX}/{tex}_diff.jpg'; im = m.image(p, scale); mean = mean_of(p); norm = m.mix(im.outputs[0], tuple(1 / max(.02, x) for x in mean), 1.0, 'MULTIPLY'); bw = m.n('ShaderNodeRGBToBW'); m.l(norm, bw.inputs[0]); g = m.n('ShaderNodeCombineColor'); [m.l(bw.outputs[0], g.inputs[i]) for i in range(3)]
    t = lin3(tint); c = m.mix(t, m.mix(g.outputs[0], (1, 1, 1), 1 - tintk), 1.0, 'MULTIPLY')
    if stripe: w = m.n('ShaderNodeTexWave', bands_direction=stripe.get('dir', 'X')); w.inputs['Scale'].default_value = stripe.get('scale', 12); m.l(m.tc.outputs['Object'], w.inputs[0]); c = m.mix(c, lin3(stripe['color']), m.math('MULTIPLY', m.ramp(w.outputs[1], .72, .78), stripe.get('k', .8)))
    v = m.noise(7, 5, .6, seed); c = m.mix(c, m.mix(c, (1 - vary * 1.9,) * 3, 1.0, 'MULTIPLY'), m.ramp(v, .42, .72)); c = m.mix(c, m.mix(c, (1 + vary, 1 + vary, 1 + vary * .8), 1.0, 'MULTIPLY'), m.ramp(m.noise(3.2, 3, .5, seed + 4), .52, .75))
    pt = m.ramp(m.pos.outputs['Pointiness'], .52, .60); c = m.mix(c, m.mix(c, (1.7, 1.6, 1.45), 1.0, 'MULTIPLY'), m.math('MULTIPLY', pt, wear_)); d = m.math('MULTIPLY', m.ramp(m.math('ADD', m.z(), m.math('MULTIPLY', m.noise(9, 5, .65, seed + 9), .5)), dirtz + .32, dirtz - .05), dirt); c = m.mix(c, lin3(dirtc), d)
    h = m.math('MULTIPLY', bw.outputs[0], 1.0); nr = m.bump(h, bump)
    if hem:
        e, a = m.attr('edge'), m.attr('arc'); gro = m.math('ADD', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', e, .014)), .0016, .0004), m.math('MULTIPLY', m.ramp(e, .003, .0), .0)); st = m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', e, .0115)), .0012, .0004), m.ramp(m.math('SINE', m.math('MULTIPLY', a, 2 * math.pi / .0085)), -.15, .25))
        sm_ = m.attr('seam'); sg = m.math('MULTIPLY', m.ramp(sm_, .0022, .0003), 1.0 if seams else 0.0); H = m.math('ADD', m.math('MULTIPLY', st, .8), m.math('MULTIPLY', m.math('ADD', gro, sg), -1.0)); nr = m.bump(H, .0016, 1.0, nr); c = m.mix(c, m.mix(c, (.45, .42, .4), 1.0, 'MULTIPLY'), m.math('MULTIPLY', m.math('ADD', gro, sg, clamp=True), .6)); c = m.mix(c, m.mix(c, (1.8, 1.7, 1.5), 1.0, 'MULTIPLY'), m.math('MULTIPLY', st, .55))
    m.alb = c; m.rou = m.math('SUBTRACT', rough, m.math('MULTIPLY', pt, .06)); m.nrm = nr; m.kind = .66; return m.finish()

def leather(tint=(.30, .18, .10), tex='brown_leather', scale=.30, rough=.55, bump=.0012, wear_=.6, dirt=.3, dirtz=.12, hem=True, seed=0, scuff=.5, dirtc=(.25, .19, .13)):
    m = Mat('가죽'); p = f'{TEX}/{tex}_diff.jpg'; im = m.image(p, scale); norm = m.mix(im.outputs[0], tuple(1 / max(.01, x) for x in mean_of(p)), 1.0, 'MULTIPLY'); bw = m.n('ShaderNodeRGBToBW'); m.l(norm, bw.inputs[0]); g = m.n('ShaderNodeCombineColor'); [m.l(bw.outputs[0], g.inputs[i]) for i in range(3)]
    c = m.mix(lin3(tint), g.outputs[0], 1.0, 'MULTIPLY'); v = m.noise(9, 5, .6, seed); c = m.mix(c, m.mix(c, (.45, .42, .40), 1.0, 'MULTIPLY'), m.ramp(v, .45, .75)); sc = m.math('MULTIPLY', m.ramp(m.noise(26, 6, .7, seed + 3), .56, .70), scuff); c = m.mix(c, m.mix(c, (2.0, 1.8, 1.6), 1.0, 'MULTIPLY'), sc)
    pt = m.ramp(m.pos.outputs['Pointiness'], .515, .60); c = m.mix(c, m.mix(c, (2.5, 2.2, 1.9), 1.0, 'MULTIPLY'), m.math('MULTIPLY', pt, wear_)); d = m.math('MULTIPLY', m.ramp(m.math('ADD', m.z(), m.math('MULTIPLY', m.noise(11, 5, .65, seed + 9), .25)), dirtz + .16, dirtz - .02), dirt); c = m.mix(c, lin3(dirtc), d); nr = m.bump(bw.outputs[0], bump); nr = m.bump(m.noise(60, 4, .6, seed + 5), .0012, .6, nr)
    if hem:
        e, a = m.attr('edge'), m.attr('arc'); st = m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', e, .0065)), .0011, .0004), m.ramp(m.math('SINE', m.math('MULTIPLY', a, 2 * math.pi / .0075)), -.2, .2)); gro = m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', e, .0065)), .0018, .0008); nr = m.bump(m.math('SUBTRACT', st, m.math('MULTIPLY', gro, .7)), .0014, 1.0, nr); c = m.mix(c, lin3((.62, .52, .38)), m.math('MULTIPLY', st, .6))
    m.alb = c; m.rou = m.math('ADD', rough, m.math('SUBTRACT', m.math('MULTIPLY', d, .3), m.math('MULTIPLY', pt, .12))); m.nrm = nr; m.kind = .33; return m.finish()

def fur(tint=(.42, .30, .20), seed=0, scale=.22):
    """털가죽: 곱슬 털 스캔 + 결"""
    m = Mat('털'); p = f'{TEX}/curly_teddy_natural_diff.jpg'; im = m.image(p, scale); norm = m.mix(im.outputs[0], tuple(1 / max(.02, x) for x in mean_of(p)), 1.0, 'MULTIPLY'); bw = m.n('ShaderNodeRGBToBW'); m.l(norm, bw.inputs[0]); k = m.ramp(bw.outputs[0], .55, 1.15); n = m.noise(140, 4, .7, seed); h = m.math('ADD', m.math('MULTIPLY', k, .7), m.math('MULTIPLY', n, .6)); c = m.mix(m.mix(lin3(tint), (.22, .2, .18), 1.0, 'MULTIPLY'), m.mix(lin3(tint), (1.35, 1.3, 1.2), 1.0, 'MULTIPLY'), m.ramp(h, .45, 1.05)); c = m.mix(c, m.mix(c, (.6, .55, .5), 1.0, 'MULTIPLY'), m.ramp(m.noise(8, 4, .6, seed + 2), .45, .7)); m.alb = c; m.rou = .95; m.nrm = m.bump(h, .006); m.kind = .66; return m.finish()

def wool(tint=(.74, .66, .52), seed=0):
    """곱슬한 양털 (테두리)"""
    m = Mat('양털'); v = m.noise(150, 4, .6, seed); w = m.noise(420, 3, .6, seed + 3); h = m.math('ADD', m.math('MULTIPLY', v, .8), m.math('MULTIPLY', w, .4)); c = m.mix(m.mix(lin3(tint), (.38, .33, .27), 1.0, 'MULTIPLY'), m.mix(lin3(tint), (1.15, 1.12, 1.08), 1.0, 'MULTIPLY'), m.ramp(h, .42, .82)); c = m.mix(c, m.mix(c, (.70, .62, .52), 1.0, 'MULTIPLY'), m.ramp(m.noise(9, 4, .6, seed + 2), .45, .7)); m.alb = c; m.rou = .95; m.nrm = m.bump(h, .003); m.kind = .66; return m.finish()

def hairgain(c):
    """어두운 머리는 그림 색보다 밝게 (실제 갈색 머리 반사율은 0.05~0.1)"""
    l = float(np.dot(lin3(c)[:3], (.3, .59, .11))); return 1 + 1.6 * math.exp(-l / .06)

def strandmat(color, seed=0, around=70, along=2.2, flesh=None):
    """머리털 덩어리(모자처럼 씌운 면): UV의 v를 따라 흐르는 가닥. flesh = 살 재질: 가장자리로 갈수록 올이 성겨지며 같은 얼굴 그림이 드러난다"""
    m = Mat('머리'); u = m.n('ShaderNodeUVMap', uv_map='UVMap'); mp = m.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (around, along, 1); m.l(u.outputs[0], mp.inputs[0]); x = m.n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = 3.2; x.inputs['Detail'].default_value = 5; x.inputs['Roughness'].default_value = .62; x.inputs['Distortion'].default_value = .4; m.l(mp.outputs[0], x.inputs['Vector']); h = x.outputs[0]; g = hairgain(color); c = m.mix(m.mix(lin3(color), (.35 * g, .33 * g, .32 * g), 1.0, 'MULTIPLY'), m.mix(lin3(color), (1.35 * g, 1.3 * g, 1.25 * g), 1.0, 'MULTIPLY'), m.ramp(h, .30, .72)); m.rou = .84; H = h
    if flesh:
        def pic(im): t = m.n('ShaderNodeTexImage', image=im, interpolation='Cubic'); q = m.n('ShaderNodeUVMap', uv_map='skin'); m.l(q.outputs[0], t.inputs[0]); return t.outputs[0]
        k = m.ramp(m.math('ADD', m.math('DIVIDE', m.attr('inside'), .010), m.math('MULTIPLY', m.math('SUBTRACT', h, .5), 2.2)), .40, .80); c = m.mix(pic(flesh.ims[0]), c, k); H = m.math('ADD', m.math('MULTIPLY', h, k), m.math('MULTIPLY', m.math('MULTIPLY', pic(flesh.ims[1]), .275), m.math('SUBTRACT', 1, k))); m.rou = m.math('ADD', m.math('MULTIPLY', k, .84), m.math('MULTIPLY', pic(flesh.ims[2]), m.math('SUBTRACT', 1, k))); m.kindn = m.math('MULTIPLY', k, .33)
    m.alb = c; m.nrm = m.bump(H, .004); m.kind = .33; m.finish()
    if flesh: [setattr(q, 'only_local', True) for q in m.t.nodes if q.type == 'AMBIENT_OCCLUSION']      # 얼굴이 수염 가장자리에 그늘을 지우지 않게
    return m

def metal(tint=(.42, .40, .38), rough=.42, seed=0, rust=.3):
    m = Mat('쇠'); v = m.noise(60, 5, .65, seed); c = m.mix(lin3(tint), m.mix(lin3(tint), (.35, .30, .28), 1.0, 'MULTIPLY'), m.ramp(v, .45, .7)); r = m.math('MULTIPLY', m.ramp(m.noise(30, 5, .7, seed + 2), .55, .68), rust); m.alb = m.mix(c, lin3((.30, .15, .08)), r); m.rou = m.math('ADD', rough, m.math('MULTIPLY', r, .4)); m.nrm = m.bump(v, .0008); m.kind = 1; return m.finish()

def wood(tint=(.36, .25, .16), rough=.7, seed=0):
    m = Mat('나무'); w = m.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction='X'); w.inputs['Scale'].default_value = 18; w.inputs['Distortion'].default_value = 5; w.inputs['Detail'].default_value = 3; m.l(m.tc.outputs['Object'], w.inputs[0]); m.alb = m.mix(lin3(tint), m.mix(lin3(tint), (.5, .45, .4), 1.0, 'MULTIPLY'), w.outputs[1]); m.rou = rough; m.nrm = m.bump(w.outputs[1], .0008); m.kind = .33; return m.finish()

def flesh(C, B, R, S, seed=0):
    """피부 그림(UVMap = MakeHuman 자리)"""
    m = Mat('살'); q = []; m.ims = []
    for nm, a, non in (('c', C, False), ('b', np.repeat(np.clip(B[..., None] * 1.5 + .5, 0, 1), 3, 2), True), ('r', np.repeat(R[..., None], 3, 2), True)):
        im = bpy.data.images.new(f'skin_{nm}', S, S, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; x = np.ones((S, S, 4), np.float32); x[..., :3] = skin.lin(a) if nm == 'c' else a; im.pixels.foreach_set(x[::-1].ravel()); im.update(); m.ims.append(im); t = m.n('ShaderNodeTexImage', image=im, interpolation='Cubic'); u = m.n('ShaderNodeUVMap', uv_map='UVMap'); m.l(u.outputs[0], t.inputs[0]); q.append(t.outputs[0])
    m.alb = q[0]; m.rou = q[2]; m.nrm = m.bump(q[1], .0011); m.kind = 0; f = m.finish(); f.pb.inputs['Subsurface Weight'].default_value = .12; f.pb.inputs['Subsurface Radius'].default_value = (.012, .005, .003); f.pb.inputs['Subsurface Scale'].default_value = 1; return f

def picture(arr, rough=.1, kind=0.0):
    """작은 그림 한 장 (눈알 등): UVMap 그대로"""
    m = Mat('그림'); H, W = arr.shape[:2]; im = bpy.data.images.new('pic', W, H, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; x = np.ones((H, W, 4), np.float32); x[..., :3] = skin.lin(arr); im.pixels.foreach_set(x[::-1].ravel()); im.update(); t = m.n('ShaderNodeTexImage', image=im); u = m.n('ShaderNodeUVMap', uv_map='UVMap'); m.l(u.outputs[0], t.inputs[0]); m.alb = t.outputs[0]; m.rou = rough; m.kind = kind; f = m.finish(); f.albo = f.alb; return f      # 눈: 눈꺼풀 그늘은 실시간 셰이더가 준다 (그림에 구우면 흰자가 갈색으로 죽는다)

def plain(color, rough=.6, kind=.33): m = Mat('민무늬'); c = m.n('ShaderNodeRGB'); c.outputs[0].default_value = (*lin3(color), 1); m.alb = c.outputs[0]; m.rou = rough; m.kind = kind; return m.finish()

def edge_attrs(o):
    """가장자리까지 거리(edge)·가장자리를 따라 잰 길이(arc)·박음선까지 거리(seam)를 정점 속성으로"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    me = o.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); cnt = np.zeros(len(me.edges), int); le = np.empty(len(me.loops), int); me.loops.foreach_get('edge_index', le); np.add.at(cnt, le, 1); seam = np.empty(len(me.edges), bool); me.edges.foreach_get('use_seam', seam)
    L = np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1); G = coo_matrix((L, (E[:, 0], E[:, 1])), (n, n)).tocsr(); arc = np.zeros(n); be = E[cnt == 1]
    adj = {}
    for a, b in be: adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    seen = set()
    for a in adj:
        if a in seen: continue
        cur, s = a, 0.0; seen.add(a)
        while True:
            arc[cur] = s; nx = [b for b in adj[cur] if b not in seen]
            if not nx: break
            s += np.linalg.norm(co[nx[0]] - co[cur]); cur = nx[0]; seen.add(cur)
    def dist(src):
        if len(src) == 0: return np.full(n, 1.), np.zeros(n)
        d, p, s = dijkstra(G, directed=False, indices=np.unique(src), limit=.04, min_only=True, return_predecessors=True); return np.where(np.isfinite(d), d, 1.), np.where(s >= 0, arc[np.maximum(s, 0)], 0)
    d, a = dist(be.ravel()); q, _ = dist(E[seam].ravel())
    for k, x in (('edge', d), ('arc', a), ('seam', q)):
        at = me.attributes.get(k) or me.attributes.new(k, 'FLOAT', 'POINT'); at.data.foreach_set('value', x.astype(np.float32))

def seam_by(o, cls):
    """면을 갈래(cls(가운데, 법선, 뼈))로 나눠 갈래가 바뀌는 모서리를 이음선으로 (앞판·뒤판 재단)"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); K = {f: cls(f.calc_center_median(), f.normal) for f in bm.faces}
    for _ in range(3):      # 한 칸짜리 튀어나온 갈래를 이웃에 맞춘다
        for f in bm.faces:
            q = [K[g] for e in f.edges for g in e.link_faces if g is not f]
            if q and q.count(K[f]) <= 1: K[f] = max(set(q), key=q.count)
    for e in bm.edges: e.seam = len(e.link_faces) == 2 and K[e.link_faces[0]] != K[e.link_faces[1]]
    bm.to_mesh(o.data); bm.free()

# ───────── 옷 한 점
class Part:
    def __init__(s, name, lo, hi, mat, dens=1.0, w=None, skirt=None, uv='panel', cls=None, rigid=None, keepuv=False):
        s.name, s.lo, s.hi, s.mat, s.dens, s.w, s.skirt, s.uv, s.cls, s.rigid = name, lo, hi, mat, dens, w, skirt, uv, cls, rigid; s.dye = 0      # dye = 게임에서 물들인 빛깔을 입힐 천

WIDE = ('tunic', 'surcoat', 'vest', 'cape', 'hood')      # 주름이 깊은 옷: 굽는 거리를 넉넉히
NSK = 12         # 자락 뼈 줄 수
class Person:
    def __init__(s, name, body, draft=False, man=None):
        s.name = name; s.draft = draft; bpy.ops.wm.read_factory_settings(use_empty=True); s.m = man() if man else Man(**body); s.parts = []; s.hair = []; s.chains = None; s.fine = False; s.seed = sum(map(ord, name)) % 97
    def add(s, *a, **k): p = Part(*a, **k); s.parts.append(p); return p

    # 만화풍(toonkit)이 덧붙이는 자리
    def normals(s, n, vi, part): return n
    def more(s): return []
    def header(s): return {}
    # 뼈대: 자리 + 쉬는 회전(공통 자세로 맞추는 회전의 역)
    def rig(s):
        R = json.load(open(f'{mh.MPFB}/rigs/standard/rig.game_engine.json')); g = mh.groups(); v = s.m.v; mv = json.load(open(os.path.join(OUT, 'moves.json'))); B = mv['bones']; par = {b: (B[p] if p is not None else None) for b, p in zip(B, mv['parent'])}
        def at(b, e='head'): h = R[b][e]; return v[g[h['cube_name']]].mean(0) if h['strategy'] == 'CUBE' else v[h['vertex_indices']].mean(0)
        P = {b: at(b) for b in B}; src = {b: np.array(x) for b, x in mv['rest'].items()}; src = {b: np.array([x[0], -x[2], x[1]]) for b, x in src.items()}   # 블렌더 좌표
        kid = {f'upperarm_{q}': f'lowerarm_{q}' for q in 'lr'} | {f'lowerarm_{q}': f'hand_{q}' for q in 'lr'} | {f'thigh_{q}': f'calf_{q}' for q in 'lr'} | {f'calf_{q}': f'foot_{q}' for q in 'lr'} | {f'foot_{q}': f'ball_{q}' for q in 'lr'}
        for q in 'lr':
            for f in ('thumb', 'index', 'middle', 'ring', 'pinky'): kid[f'{f}_01_{q}'] = f'{f}_02_{q}'; kid[f'{f}_02_{q}'] = f'{f}_03_{q}'
        A = {}
        def rot(a, b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
        for b in B:
            p = par[b]; Ap = A[p] if p else np.eye(3); q = b[-1]
            if b.startswith('hand'):
                f0, f1 = P[f'middle_01_{q}'] - P[b], src[f'middle_01_{q}'] - src[b]; w0, w1 = P[f'index_01_{q}'] - P[f'pinky_01_{q}'], src[f'index_01_{q}'] - src[f'pinky_01_{q}']
                def fr(a, c): x = a / np.linalg.norm(a); z = np.cross(x, c); z /= np.linalg.norm(z); return np.stack([x, np.cross(z, x), z], 1)
                A[b] = fr(f1, w1) @ fr(f0, w0).T
            elif b.startswith('foot'):
                d0, d1 = P[f'ball_{q}'] - P[b], src[f'ball_{q}'] - src[b]; A[b] = rot((d0[0], d0[1], 0), (d1[0], d1[1], 0))
            elif b.startswith('ball'): A[b] = Ap
            elif b in kid: A[b] = rot(Ap @ (P[kid[b]] - P[b]), src[kid[b]] - src[b]) @ Ap
            elif b[-4:-2] == '03': A[b] = Ap
            else: A[b] = np.eye(3)
        s.bones = [{'n': b, 'p': par[b], 'at': P[b], 'R': A[b].T} for b in B]
        for q, e in (('l', 'l-eye'), ('r', 'r-eye')): s.bones.append({'n': f'eye_{q}', 'p': 'head', 'at': np.array(s.m.j[e]), 'R': np.eye(3)})
        if s.chains:
            for i, c in enumerate(s.chains):
                for k, p in enumerate(c): s.bones.append({'n': f'sk{i}_{k}', 'p': 'pelvis' if k == 0 else f'sk{i}_{k - 1}', 'at': np.array(p), 'R': np.eye(3)})
        s.bi = {b['n']: i for i, b in enumerate(s.bones)}; s.pos = P

    def legr(s):
        """다리 굵기(허벅지 위·무릎·발목): 자락이 밀릴 거리"""
        m = s.m; out = []; V = m.v[m.g['helper-tights']]; V = V[V[:, 0] > .02]
        for a, b, t in (('l-upper-leg', 'l-knee', .35), ('l-upper-leg', 'l-knee', .97), ('l-knee', 'l-ankle', .92)): p, q = np.array(m.j[a]), np.array(m.j[b]); c = p + (q - p) * t; d = V[np.abs(V[:, 2] - c[2]) < .025]; out.append(round(float(np.quantile(np.linalg.norm(d[:, :2] - c[:2], axis=1), .8)), 4))
        return out

    def skirt_from(s, objs, top, hem, n=3):
        """자락 둘레에 뼈 줄을 세운다"""
        s.sk = (top, hem, n); s.chains = []; zs = [top - (top - hem) * t for t in (np.arange(n) / n * .96 + .03)]; rings = [ring_at(objs, z, NSK, .6)[0] for z in zs]; end = ring_at(objs, hem + .02, NSK, .6)[0]
        s.chains = [[rings[k][i] for k in range(n)] + [Vector((*end[i][:2], hem))] for i in range(NSK)]

    # 정점 가중치
    def weigh(s, p, co, mhi):
        names = s.m.names; W0 = s.m.W; n = len(co); W = np.zeros((n, len(s.bones)), np.float32); ix = [s.bi.get(x, s.bi['pelvis']) for x in names]
        if p.rigid:
            for b, k in ({p.rigid: 1} if isinstance(p.rigid, str) else p.rigid).items(): W[:, s.bi[b]] = k
            return W
        if not hasattr(s, 'kd'):
            keep = np.concatenate([s.m.g['helper-tights'], [i for i in s.m.g['body'] if s.m.dom[i] in ('head', 'neck_01') or 'hand' in s.m.dom[i]]]); s.kdi = keep; s.kd = KDTree(len(keep)); [s.kd.insert(s.m.v[i], a) for a, i in enumerate(keep)]; s.kd.balance()
        for a in range(n):
            if mhi is not None and mhi[a] >= 0: w = W0[mhi[a]]
            else:
                q = s.kd.find_n(co[a], 8); d = np.array([x[2] for x in q]); k = 1 / (d + .004) ** 2; k /= k.sum(); w = sum(W0[s.kdi[x[1]]] * y for x, y in zip(q, k))
            np.add.at(W[a], ix, w)
        if p.w: W = p.w(s, co, W)
        if p.skirt is not None and s.chains:
            top, hem, m = s.sk; t = np.clip((top - co[:, 2]) / (top - hem), 0, 1); c = np.mean([[q[0].x, q[0].y] for q in s.chains], 0); ang = np.arctan2(co[:, 0] - c[0], -(co[:, 1] - c[1])) / (2 * np.pi) * NSK % NSK; i0 = np.floor(ang).astype(int) % NSK; f = ang - np.floor(ang); lv = np.clip(t / .96 * m - .03 * m, 0, m - 1e-3); blend = np.clip((t - .02) / .22, 0, 1) * p.skirt; S = np.zeros_like(W)
            for a in range(n):
                if blend[a] <= 0: continue
                k = int(lv[a]); g = lv[a] - k; g = g * g * (3 - 2 * g)
                for i, wi in ((i0[a], 1 - f[a]), ((i0[a] + 1) % NSK, f[a])):
                    # 관절 k와 k-1 사이를 부드럽게
                    lo_ = max(0, k - 1) if g < .5 else k; mixk = .5 + g if g < .5 else 1.0
                    S[a, s.bi[f'sk{i}_{k}']] += wi * mixk; S[a, s.bi[f'sk{i}_{lo_}']] += wi * (1 - mixk)
            W = W * (1 - blend[:, None]) + S * blend[:, None]
        return W

    def assemble(s, size):
        """성긴 옷들을 한 그물로 모으고 자리를 편다"""
        V, F, L, MI, PI, UV0 = [], [], [], [], [], []; off = 0
        for pi, p in enumerate(s.parts):
            me = p.lo.data; a = me.attributes.get('mh'); n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); V.append(co.reshape(-1, 3)); mi = np.full(n, -1)
            if a: a.data.foreach_get('value', mi)
            MI.append(mi); u = me.uv_layers.get('UVMap')
            for f in me.polygons: F.append([i + off for i in f.vertices]); PI.append(pi); UV0.append([tuple(u.data[k].uv) for k in f.loop_indices] if u else [(0, 0)] * len(f.vertices))
            off += n
        V = np.concatenate(V); s.MI = np.concatenate(MI); me = bpy.data.meshes.new('LP'); me.from_pydata([tuple(x) for x in V], [], F); o = link(bpy.data.objects.new('LP', me)); s.lp = o; me.polygons.foreach_set('use_smooth', [True] * len(F)); src = me.uv_layers.new(name='UVMap'); at = me.uv_layers.new(name='atlas'); pa = me.attributes.new('part', 'INT', 'FACE'); pa.data.foreach_set('value', PI)
        fl = [x for q in UV0 for uv in q for x in uv]; src.data.foreach_set('uv', fl); at.data.foreach_set('uv', fl); me.update(); s.PI = np.array(PI)
        # 이음선: 옛 그물의 seam을 옮긴다
        key = {}; off = 0
        for p in s.parts:
            q = p.lo.data
            for e in q.edges:
                if e.use_seam: key[tuple(sorted((e.vertices[0] + off, e.vertices[1] + off)))] = 1
            off += len(q.vertices)
        for e in me.edges: e.use_seam = tuple(sorted(e.vertices)) in key
        me.uv_layers.active = at; at.active_render = True; bpy.context.view_layer.objects.active = o; o.select_set(True)
        def sel(fn):
            bpy.ops.object.mode_set(mode='OBJECT'); [setattr(f, 'select', bool(fn(s.parts[s.PI[f.index]]))) for f in me.polygons]; [setattr(e, 'select', False) for e in me.edges]; [setattr(v, 'select', False) for v in me.vertices]; me.update(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE')
        me.polygons.foreach_set('select', [False] * len(F)); bpy.context.scene.tool_settings.use_uv_select_sync = True
        if any(p.uv == 'panel' for p in s.parts): sel(lambda p: p.uv == 'panel'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0)
        if any(p.uv == 'smart' for p in s.parts): sel(lambda p: p.uv == 'smart'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0)
        sel(lambda p: True); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT'); at = me.uv_layers['atlas']; uv = np.empty(len(me.loops) * 2, np.float32); at.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); lp = np.empty(len(me.polygons), int); me.polygons.foreach_get('loop_total', lp); fp = np.repeat(s.PI, lp); uv *= np.array([p.dens for p in s.parts])[fp][:, None]; at.data.foreach_set('uv', uv.ravel())
        sel(lambda p: True); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=3.0 / size, shape_method='AABB' if s.draft else 'CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
        off = 0; Ws = []
        for p in s.parts: n = len(p.lo.data.vertices); Ws.append(s.weigh(p, V[off:off + n], s.MI[off:off + n])); off += n
        W = np.concatenate(Ws); idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-6); s.J, s.WW, s.V = idx, w, V

    def bake(s, size):
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.render.bake.margin = 0 if getattr(s, 'crisp', 0) else max(4, size // 256); me = s.lp.data
        if not sc.world: sc.world = bpy.data.worlds.new('w')
        ims = {k: bpy.data.images.new(k, size // (2 if k == 'm' and not s.draft else 1), size // (2 if k == 'm' and not s.draft else 1), float_buffer=False) for k in 'cnm'}
        for k in 'nm': ims[k].colorspace_settings.name = 'Non-Color'
        ims['c'].colorspace_settings.name = 'sRGB'; ims['n'].generated_color = (.5, .5, 1, 1)
        for p in s.parts: p.lo.hide_render = True; p.hi.hide_render = False; p.hi.hide_viewport = False; p.hi.data.materials.clear(); p.hi.data.materials.append(p.mat.m)
        s.lp.hide_render = True; tgt = bpy.data.materials.new('tgt'); tgt.use_nodes = True; node = tgt.node_tree.nodes.new('ShaderNodeTexImage'); tgt.node_tree.nodes.active = node; tm = {}
        G = {}
        for pi, p in enumerate(s.parts): G.setdefault('small' if p.uv == 'smart' and p.rigid else p.name, []).append(pi)
        groups = []
        for gn, ids in G.items():
            bm = bmesh.new(); bm.from_mesh(me); l = bm.faces.layers.int['part']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[l] not in ids], context='FACES'); q = bpy.data.meshes.new('b'); bm.to_mesh(q); bm.free(); o = link(bpy.data.objects.new(f'bake_{gn}', q)); q.materials.append(tgt); q.uv_layers.active = q.uv_layers['atlas']; q.uv_layers['atlas'].active_render = True; o.hide_render = True; groups.append((o, [s.parts[i] for i in ids], min(getattr(s.parts[i], 'cage', .030 if gn in WIDE else .012) for i in ids)))
        s.bk = [g[0] for g in groups]; sc.render.use_persistent_data = True
        for key, typ, show, spp in (('n', 'NORMAL', 'pb', 3 if s.draft else 6), ('c', 'EMIT', 'alb', 3 if s.draft else 6), ('m', 'EMIT', 'orm', 3 if s.draft else 6)):
            node.image = ims[key]; sc.cycles.samples = spp
            for p in s.parts: p.mat.show(show)
            for o, ps, cage in groups:
                bpy.ops.object.select_all(action='DESELECT'); [p.hi.select_set(True) for p in ps]; o.select_set(True); o.hide_render = False; bpy.context.view_layer.objects.active = o
                bpy.ops.object.bake(type=typ, use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=.03 + cage, use_clear=False, normal_space='TANGENT', margin=sc.render.bake.margin); o.hide_render = True
        for p in s.parts: p.mat.show('pb')
        s.ims = {}; A = {}
        for k, im in ims.items(): z = im.size[0]; a = np.empty(z * z * 4, np.float32); im.pixels.foreach_get(a); A[k] = np.clip(a.reshape(z, z, 4)[::-1, :, :3], 0, 1)
        A['m'][..., 0] = np.where(A['m'].sum(2) > .004, .28 + .72 * A['m'][..., 0], 0); nz = A['n'][..., 2] * 2 - 1; from scipy.ndimage import binary_dilation as dil; bad = dil(nz < .30, iterations=2)      # 깊은 주름: 굽는 광선이 건너편 주름 안쪽을 맞아 뒤집힌 법선 → 둘레로 메운다
        def solid(on):      # 조각 가장자리 한 줄은 검은 바탕과 섞여 있다 → 벗겨 내고 안쪽 빛깔로 메운다 (한 줄 벗기면 사라지는 작은 조각은 그대로)
            if not getattr(s, 'crisp', 0): return on
            from scipy.ndimage import binary_erosion as ero, label; q = ero(on, iterations=1); lb, n = label(on, np.ones((3, 3))); keep = np.zeros(n + 1, bool); keep[np.unique(lb[q])] = True; return q | (on & ~keep[lb])
        for k in A: s.ims[k] = (fill(A[k], solid(A[k].sum(2) > .004) if k in 'cm' else ~bad & (solid(A['c'].sum(2) > .004) if getattr(s, 'crisp', 0) else True)) * 255 + .5).astype('u1')

    def export(s, size, morph=()):
        from PIL import Image
        os.makedirs(OUT, exist_ok=True); q = {'c': 84, 'n': 80, 'm': 74}
        for k, a in s.ims.items(): Image.fromarray(a).save(f'{OUT}/{s.name}_{k}.webp', quality=q[k], method=6)
        me = s.lp.data; nl = len(me.loops); vi = np.empty(nl, int); me.loops.foreach_get('vertex_index', vi); uv = np.empty(nl * 2, np.float32); me.uv_layers['atlas'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); nr = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', T); T = T.reshape(-1, 3); tp = np.empty(len(me.loop_triangles), int); me.loop_triangles.foreach_get('polygon_index', tp); hd = np.array([p.name in ('head', 'eyes', 'beard') for p in s.parts])[s.PI][tp]; lt = np.empty(len(me.polygons), int); me.polygons.foreach_get('loop_total', lt); nr = s.normals(nr, vi, np.repeat(s.PI, lt))
        blob = b''; H = {'name': s.name, 'hair': 1, 'h': round(float(s.m.h), 4), 'bones': [], 'meshes': []}; Y = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)     # 블렌더 → three (y 위, +z 앞)
        C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float); bi = s.bi
        for b in s.bones: H['bones'].append({'n': b['n'], 'p': bi[b['p']] if b['p'] else -1, 'at': Y(b['at']).round(5).tolist(), 'R': (C @ b['R'] @ C.T).round(6).ravel().tolist()})
        def put(a): nonlocal blob; at = len(blob); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4); return at
        mark = np.concatenate([np.full(len(p.lo.data.vertices), round(p.dye * 255), 'u1') for p in s.parts])
        def mesh(name, tri, loops_uv, loops_n, vid, J, W, V, morphs=None, col=None, dye=None):
            key = np.concatenate([vid[:, None], np.round(loops_uv * 8192).astype(int), np.round(loops_n * 64).astype(int)], 1); u, inv = np.unique(key[tri.ravel()], axis=0, return_inverse=True); inv = inv.reshape(-1); first = np.full(len(u), -1); order = tri.ravel(); first[inv[::-1]] = order[::-1]; idx = inv.reshape(-1, 3); vv = vid[first]; p = Y(V[vv]); lo, hi = p.min(0), p.max(0); m = {'name': name, 'n': len(first), 'tri': len(idx), 'lo': lo.round(5).tolist(), 'hi': hi.round(5).tolist()}
            m['pos'] = put(np.round((p - lo) / (hi - lo) * 65535).astype('<u2')); m['nor'] = put(np.round(np.clip(Y(loops_n[first]), -1, 1) * 127).astype('i1')); m['uv'] = put(np.round(np.clip(loops_uv[first], 0, 1) * 65535).astype('<u2')); m['j'] = put(J[vv].astype('u1')); w = np.round(W[vv] * 255).astype(int); w[:, 0] += 255 - w.sum(1); m['w'] = put(w.astype('u1')); m['idx'] = put(idx.astype('<u2' if len(first) < 65536 else '<u4').ravel()); m['wide'] = int(len(first) >= 65536)
            if dye is not None and dye.any(): m['dye'] = put(dye[vv].astype('u1'))
            if col is not None: m['col'] = put(np.round(np.clip(col[vv], 0, 1) * 255).astype('u1'))
            if morphs:
                m['morph'] = []
                for k, d in morphs.items(): e = Y(d[vv]); mx = float(np.abs(e).max()) or 1; m['morph'].append({'n': k, 'k': round(mx, 6), 'at': put(np.round(e / mx * 127).astype('i1'))})
            H['meshes'].append(m)
        mor = s.morphs(s.MI) if morph else None
        mesh('body', T[~hd], uv, nr, vi, s.J, s.WW, s.V, dye=mark); mesh('head', T[hd], uv, nr, vi, s.J, s.WW, s.V, mor)
        if s.hair: h = merge(s.hair); mesh('hair', h['tri'], h['uv'], h['n'], h['vid'], h['J'], h['W'], h['v'], s.morphs(h['root']) if morph and (h['root'] >= 0).any() else None, h['col'])
        for nm, h, bind in s.more(): mesh(nm, h['tri'], h['uv'], h['n'], np.arange(len(h['v'])), h['J'], h['W'], h['v'], s.morphs(bind) if morph and bind else None, h['col'])
        H.update(s.header())
        # 멀리서 보는 성긴 그물
        o = s.lp.copy(); o.data = s.lp.data.copy(); link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .24; d.use_collapse_triangulate = True; apply(o, 'd'); q = o.data; kd = KDTree(len(s.V)); [kd.insert(x, i) for i, x in enumerate(s.V)]; kd.balance(); near = [kd.find(v.co)[1] for v in q.vertices]; n2 = len(q.loops); v2 = np.empty(n2, int); q.loops.foreach_get('vertex_index', v2); u2 = np.empty(n2 * 2, np.float32); q.uv_layers['atlas'].data.foreach_get('uv', u2); r2 = np.empty(n2 * 3, np.float32); q.corner_normals.foreach_get('vector', r2); q.calc_loop_triangles(); t2 = np.empty(len(q.loop_triangles) * 3, int); q.loop_triangles.foreach_get('loops', t2); c2 = np.empty(len(q.vertices) * 3); q.vertices.foreach_get('co', c2)
        mesh('far', t2.reshape(-1, 3), u2.reshape(-1, 2), r2.reshape(-1, 3), v2, s.J[near], s.WW[near], c2.reshape(-1, 3), dye=mark[near])
        if getattr(s, 'out', 0): H['out'] = s.out      # 팔을 이만큼(라디안) 벌리고 선다: 배나 두꺼운 겉옷에 팔이 파묻히지 않게
        if s.chains: H['skirt'] = {'n': NSK, 'k': s.sk[2], 'r': [round(x + getattr(s, 'pad', 0), 4) for x in s.legr()] if getattr(s, 'pad', 0) else s.legr(), 'end': [Y(np.array(c[-1])).round(4).tolist() for c in s.chains]}
        uvw = np.array([[uv[t] for t in tri] for tri in T[~hd][::7]]); e1, e2 = uvw[:, 1] - uvw[:, 0], uvw[:, 2] - uvw[:, 0]; pw = s.V[vi[T[~hd][::7]]]; ar = np.linalg.norm(np.cross(pw[:, 1] - pw[:, 0], pw[:, 2] - pw[:, 0]), axis=1).sum(); H['upm'] = round(float(math.sqrt(np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / ar)), 4)     # 1미터가 그림에서 차지하는 폭
        H['size'] = size; js = json.dumps(H, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4); open(f'{OUT}/{s.name}.bin', 'wb').write(pack.pack(struct.pack('<I', len(js)) + js + blob)); import layers; print('겹', layers.add(f'{OUT}/{s.name}.bin')); import undercoat; print('머리털 밑바탕', undercoat.add(f'{OUT}/{s.name}.bin', s.ims['c'])); print(s.name, [(m['name'], m['n'], m['tri']) for m in H['meshes']], len(blob) // 1024, 'KB', '뼈', len(s.bones))

    def morphs(s, MI):
        """표정: 눈 감기·입 벌림·웃음·찡그림·눈썹 올림 (얼굴 단위 자료를 얼굴 크기에 맞춰)"""
        k = skin.face_marks(s.m.raw)['k'] * .97; n = len(MI); U = {'blink': [('eye-left-closure', 1), ('eye-right-closure', 1)], 'open': [('mouth-open', 1)], 'smile': [('mouth-corner-puller', 1)], 'frown': [('eyebrows-left-down', 1), ('eyebrows-right-down', 1), ('mouth-depression', .35)], 'brow': [('eyebrows-left-up', 1), ('eyebrows-right-up', 1)], 'ooh': [('mouth-pursing', .7), ('mouth-protusion', .5)]}; out = {}
        for q, L in U.items():
            D = np.zeros((mh.NV + 1, 3))
            for nm, w in L:
                for race, rw in (('asian', s.m.p.get('asian', .6)), ('caucasian', 1 - s.m.p.get('asian', .6))): i, d = mh.unit(nm, race); D[i] += d * w * rw * k
            D = np.stack([D[:, 0], -D[:, 2], D[:, 1]], 1); out[q] = D[np.where(MI >= 0, MI, mh.NV)]
        return out

def fill(img, M):
    """밀고 당기기(push-pull): 빈칸을 둘레 색으로 메운다"""
    if min(M.shape) <= 3: return np.where(M[..., None], img, (img * M[..., None]).sum((0, 1)) / max(1, M.sum()))
    h, w = M.shape; f = M[..., None].astype(np.float32); s = (img * f).reshape(h // 2, 2, w // 2, 2, -1).sum((1, 3)); n = f.reshape(h // 2, 2, w // 2, 2, 1).sum((1, 3)); lo = fill(s / np.maximum(n, 1e-6), n[..., 0] > 0); return np.where(M[..., None], img, lo.repeat(2, 0).repeat(2, 1))

def merge(L):
    out = {k: [] for k in ('v', 'tri', 'uv', 'n', 'J', 'W', 'vid', 'col', 'root')}; nv = nl = 0
    for h in L: out['v'].append(h['v']); out['tri'].append(h['tri'] + nl); out['uv'].append(h['uv']); out['n'].append(h['n']); out['J'].append(h['J']); out['W'].append(h['W']); out['vid'].append(h['vid'] + nv); out['col'].append(np.tile(np.asarray(h['tint'], float), (len(h['v']), 1)) if np.ndim(h['tint']) == 1 else h['tint']); out['root'].append(np.asarray(h.get('root', np.full(len(h['v']), -1)), int)); nv += len(h['v']); nl += len(h['uv'])
    return {k: np.concatenate(v) for k, v in out.items()}

def eyeballs(m, color=(.24, .14, .08)):
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); lay = bm.verts.layers.int.new('mh'); g = mh.groups()
    for side in 'lr':
        q = m.v[g[f'helper-{side}-eye']]; c = q.mean(0); c = np.array(m.j[f'{side}-eye']); r = np.linalg.norm(q - c, axis=1).mean() * .985; rows = []; N = 18
        for k in range(9):
            a = math.radians((0, 9, 17, 25, 33, 45, 60, 78, 96)[k]); b = .06 * max(0, 1 - (a / math.radians(29)) ** 2); R = r * (1 + b); rows.append([bm.verts.new((c[0] + math.sin(a) * math.sin(2 * math.pi * i / N) * R, c[1] - math.cos(a) * R, c[2] + math.sin(a) * math.cos(2 * math.pi * i / N) * R)) for i in range(N if k else 1)])
            for v in rows[-1]: v[lay] = -1
        def uvof(k, i): a = (0, 9, 17, 25, 33, 45, 60, 78, 96)[k] / 70 * .5; return (.5 + math.sin(2 * math.pi * i / N) * min(a, .5), .5 + math.cos(2 * math.pi * i / N) * min(a, .5))
        for k in range(8):
            for i in range(N):
                j = (i + 1) % N; vs = [(rows[0][0], 0, 0), (rows[1][i], 1, i), (rows[1][j], 1, i + 1)] if k == 0 else [(rows[k][i], k, i), (rows[k + 1][i], k + 1, i), (rows[k + 1][j], k + 1, i + 1), (rows[k][j], k, i + 1)]; f = bm.faces.new([x[0] for x in vs])
                for lp, x in zip(f.loops, vs): lp[uvl].uv = uvof(x[1], x[2])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj('eyes', bm)

def run(name, draft=False, shot=False):
    sys.stdout.reconfigure(line_buffering=True)
    import folk; t0 = time.time(); R = folk.FOLK[name]; s = Person(name, R['body'], draft); folk.dress(s, R); wear.cull(s.parts, keep=('eyes', 'buckle', 'tongue', 'tail')); print('입힘', round(time.time() - t0, 1)); size = R.get('size', 1536) // (2 if draft else 1); s.rig(); folk.grow(s, R); s.hair += [C.mesh(s, weigh=lambda V: s.weigh(Part('trim', None, None, None, skirt=1.0 if s.chains else None), V, None)) for C in getattr(s, 'late', [])]; s.assemble(size); print('펴기', round(time.time() - t0, 1)); s.bake(size); print('굽기', round(time.time() - t0, 1)); s.export(size, True); print('끝', round(time.time() - t0, 1))
    if shot:
        sys.path.insert(0, os.environ.get('REND', '.')); import rend
        for o in s.bk: o.hide_render = True
        s.lp.hide_render = True; cam = rend.setup(420, 620, 16); h = s.m.h; E = s.m.j['l-eye']
        for i, (y, at, d, p) in enumerate(((22, (0, 0, h * .52), 3.3, 5), (160, (0, 0, h * .52), 3.3, 6), (18, (0, -.05, E.z - .03), .72, 2), (200, (0, 0, h * .8), 1.7, 8))): rend.shot(cam, f'{TMP}/{name}_{i}.png', yaw=y, at=at, dist=d, pitch=p)
        print('찍기', round(time.time() - t0, 1))

if __name__ == '__main__':
    sys.modules['build'] = sys.modules['__main__']; sys.stdout.reconfigure(line_buffering=True); import toonkit
    if sys.argv[1] in toonkit.CAST and '--real' not in sys.argv: toonkit.run(sys.argv[1], '--draft' in sys.argv)
    else: run(sys.argv[1], '--draft' in sys.argv, '--shot' in sys.argv)
