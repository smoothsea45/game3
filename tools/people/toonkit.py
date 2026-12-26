"""만화풍(젤다·원신 결) 사람 짓기: 빚은 얼굴(toon.py·faces.py) + 덩어리 머리(locks.py) + 칠한 듯한 옷. build.py가 CAST에 있는 이름이면 이쪽으로 넘긴다.
사실풍 옷본(folk.py)과 다른 점: 사진 질감을 쓰지 않는다 · 잔주름을 눌러 큰 주름만 남긴다 · 가장자리마다 빛깔 띠(trim)를 두른다 · 눈과 눈썹은 따로 된 그물('eyes')이다"""
import functools, math, sys, time, numpy as np, bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
import mh, toon, faces, locks, skin, wear, folk
from wear import *
import build as B
from folk import panels, legs, tuck, crease, belt, pouch, neckfront, FINGERS
from toon import lin, nrm, MM

Bl = wear.B      # MakeHuman(= three.js) 자리 → 블렌더 자리

# ───────── 몸
def limbs(raw, hand=1.10, foot=1.10, wide=.90, arm=.90, leg=.95, belly=0.0):
    """만화 비례: 손발은 조금 크게, 어깨는 좁게, 팔다리는 가늘게. belly = 배가 앞으로 나온 만큼(m)"""
    names, W = mh.weights(); j = mh.joints(raw); out = raw.copy(); of = lambda q, pre: W[:, [i for i, n in enumerate(names) if n.endswith('_' + q) and n.split('_')[0] in pre]].sum(1)
    for q in 'lr':
        for pre, at, k in ((('hand', *FINGERS), 'hand', hand), (('foot', 'ball'), 'ankle', foot)): out += (raw - j[f'{q}-{at}']) * (k - 1) * of(q, pre)[:, None]
        for pre, pts, k in ((('upperarm', 'lowerarm'), ('shoulder', 'elbow', 'hand'), arm), (('thigh', 'calf'), ('upper-leg', 'knee', 'ankle'), leg)):
            P = [np.array(j[f'{q}-{p}']) for p in pts]; best = np.full(len(raw), 9.); o = np.zeros_like(raw)
            for A, C in zip(P, P[1:]): d = C - A; t = np.clip(((raw - A) @ d) / (d @ d), 0, 1)[:, None]; v = raw - A - d * t; r = np.linalg.norm(v, axis=1); k_ = r < best; best[k_] = r[k_]; o[k_] = v[k_]
            out += o * (k - 1) * of(q, pre)[:, None]
    limb = np.clip(sum(of(q, ('upperarm', 'lowerarm', 'hand', *FINGERS)) for q in 'lr'), 0, 1); y = raw[:, 1]; k = np.maximum(toon.sm(j['l-upper-leg'][1] - .02, j['l-upper-leg'][1] + .26, y), limb) * (1 - toon.sm(j['neck'][1] - .01, j['neck'][1] + .07, y)); x0 = abs(j['l-shoulder'][0]); t = np.abs(raw[:, 0]) / x0; out[:, 0] -= np.sign(raw[:, 0]) * (1 - wide) * x0 * t / (1 + t ** 6) ** (1 / 6) * k
    if belly: yb = j['spine-3'][1] - .015; q = np.exp(-((y - yb) / np.where(y > yb, .150, .105)) ** 2) * (1 - limb); f = toon.sm(-.06, .10, raw[:, 2]); out[:, 2] += belly * q * f; out[:, 0] *= 1 + belly * 3.2 * q
    out[:, 1] -= out[mh.groups()['body'], 1].min(); return out

class ToonMan(Man):
    def __init__(s, name, **body): s.who = faces.FACE[name]; s.lim = CAST[name].get('limbs', {}); super().__init__(**body)
    def reshape(s, raw): s.face = toon.Face(s.who['D'], limbs(raw, **s.lim)); return s.face.raw
    def joints(s, raw): return s.face.joints(mh.joints(raw))

def smoothn(f, p):
    """설계한 바탕 겉면의 법선 (p = 설계 mm): 얼굴 그늘 가장자리가 그물 모양을 따라 톱니지지 않게"""
    S = f.S; e = 2e-4; q = np.asarray(p, float) * MM; F = lambda x: np.linalg.norm(x - S.C, axis=-1) / S.R(nrm(x - S.C)); return nrm(np.stack([F(q + e * a) - F(q - e * a) for a in np.eye(3)], -1))

class ToonPerson(B.Person):
    crisp = 1      # 굽기: 조각 가장자리의 섞인 줄을 벗기고 메운다
    def __init__(s, name, R, draft=False):
        super().__init__(name, None, draft, man=lambda: ToonMan(name, **R['body'])); s.R = R; s.look = {**toon.LOOK, **faces.FACE[name]['look']}; locks.LOD = 1; s.h0 = locks.STYLE[name](s.m.face)
        s.D = {k: np.concatenate([Bl(s.m.face.morph(k)), np.zeros((1, 3))]) for k in ('blink', 'open', 'smile', 'frown', 'brow', 'ooh')}
    def morphs(s, MI):
        if isinstance(MI, tuple): ids, w = MI; return {k: (d[ids] * w[..., None]).sum(1) for k, d in s.D.items()}
        return {k: d[np.where(MI >= 0, MI, mh.NV)] for k, d in s.D.items()}
    def weigh(s, p, co, mhi):
        """build.Person.weigh와 같은 셈을 한꺼번에 (자락 뼈는 그대로 맡긴다)"""
        if p.rigid: return super().weigh(p, co, mhi)
        if not hasattr(s, 'kt'): m = s.m; keep = np.concatenate([m.g['helper-tights'], [i for i in m.g['body'] if m.dom[i] in ('head', 'neck_01') or 'hand' in m.dom[i]]]); s.kti = keep; s.kt = cKDTree(m.v[keep]); s.W1 = np.zeros((len(m.W), len(s.bones)), np.float32); np.add.at(s.W1.T, [s.bi.get(x, s.bi['pelvis']) for x in m.names], m.W.T)
        d, i = s.kt.query(co, k=8); k = 1 / (d + .004) ** 2; k /= k.sum(1, keepdims=True); W = (s.W1[s.kti[i]] * k[..., None]).sum(1); on = mhi >= 0; W[on] = s.W1[mhi[on]]
        if p.name == 'vest':      # 소매 없는 겉옷: 겨드랑이 밑은 팔이 아니라 몸통을 따라가고, 이웃끼리 고르게 움직인다 (팔을 내릴 때 구겨지지 않게)
            z = s.m.j['l-shoulder'].z; q = .85 * (1 - toon.sm(z - .075, z - .005, co[:, 2]))
            for sd in 'lr': u = s.bi[f'upperarm_{sd}']; d = W[:, u] * q; W[:, u] -= d; W[:, s.bi['spine_03']] += d * .6; W[:, s.bi[f'clavicle_{sd}']] += d * .4
            d, i = cKDTree(co).query(co, k=9); k = 1 / (d + .012); k /= k.sum(1, keepdims=True)
            for _ in range(5): W = (W[i] * k[..., None]).sum(1)
        if hasattr(s, 'neckfit') and p.name in ('tunic', 'vest', 'smock', 'git', 'dongjeong', 'strap', 'cape', 'towel', 'fur'):      # 목둘레는 맨살과 똑같이 움직인다 (살이 옷깃을 뚫고 나오지 않게)
            m = s.m
            if not hasattr(s, 'bt'): ids = m.g['body']; s.bti = ids[(m.v[ids][:, 2] > m.j['l-shoulder'].z - .22) & (m.v[ids][:, 2] < m.j['neck'].z + .06)]; s.bt = cKDTree(m.v[s.bti])
            z = m.j['l-shoulder'].z; q = toon.sm(z - .10, z - .035, co[:, 2]) * (1 - toon.sm(.12, .19, np.abs(co[:, 0])))
            if q.max() > 0: d, i = s.bt.query(co, k=5); k = 1 / (d + .003) ** 2; k /= k.sum(1, keepdims=True); W = W * (1 - q[:, None]) + (s.W1[s.bti[i]] * k[..., None]).sum(1) * q[:, None]
        if p.name == 'tunic':      # 넓은 소매 끝은 손이 아니라 아래팔을 따라간다 (손목을 굽힐 때 소맷부리가 뾰족하게 끌려 나오지 않게)
            for sd, g in (('l', 1), ('r', -1)):
                _, e, w = arm(s.m, g); e, w = np.array(e), np.array(w); u = (w - e) / np.linalg.norm(w - e); x = co - e; r = np.linalg.norm(x - (x @ u)[:, None] * u, axis=1); H = [i for n, i in s.bi.items() if n.endswith(f'_{sd}') and (n.startswith('hand') or n.split('_')[0] in FINGERS)]; d = W[:, H] * toon.sm(.036, .056, r)[:, None]; W[:, H] -= d; W[:, s.bi[f'lowerarm_{sd}']] += d.sum(1)
        if p.w: W = p.w(s, co, W)
        if p.skirt is not None and s.chains:      # 허리보다 낮게 처진 소맷부리는 자락이 아니라 팔이다
            N = B.NSK; top, hem, m = s.sk; t = np.clip((top - co[:, 2]) / (top - hem), 0, 1); c = np.mean([[q[0].x, q[0].y] for q in s.chains], 0); ang = np.arctan2(co[:, 0] - c[0], -(co[:, 1] - c[1])) / (2 * np.pi) * N % N; i0 = np.floor(ang).astype(int) % N; f = ang - np.floor(ang); lv = np.clip(t / .96 * m - .03 * m, 0, m - 1e-3); blend = np.clip((t - .02) / .22, 0, 1) * p.skirt * (1 - toon.sm(.15, .5, W[:, [i for x, i in s.bi.items() if x.startswith(('lowerarm', 'hand'))]].sum(1))); S = np.zeros_like(W); a = np.arange(len(co)); q = lv.astype(int); g = lv - q; g = g * g * (3 - 2 * g); up = np.where(g < .5, np.maximum(0, q - 1), q); mk = np.where(g < .5, .5 + g, 1.0); I = np.array([[s.bi[f'sk{i}_{j}'] for j in range(m)] for i in range(N)])
            for i, wi in ((i0, 1 - f), ((i0 + 1) % N, f)): np.add.at(S, (a, I[i, q]), wi * mk); np.add.at(S, (a, I[i, up]), wi * (1 - mk))
            W = W * (1 - blend[:, None]) + S * blend[:, None]
        return W
    def near(s, p, k=6):
        """설계 자리 p에서 가까운 얼굴 정점 k개와 무게 (표정을 따라가게)"""
        f = s.m.face; T = cKDTree(f.design(f.raw[f.idx])); d, i = T.query(p, k=k); w = 1 / (d + 1.5) ** 2; return f.idx[i], w / w.sum(1, keepdims=True)
    def normals(s, n, vi, tp):
        """얼굴은 설계한 겉면의 법선을 쓴다 (코와 귀, 목은 그물 그대로)"""
        f = s.m.face; ids = s.MI[vi]; head = np.array([p.name == 'head' for p in s.parts])[tp] & (ids >= 0); u = np.unique(ids[head]); q = f.design(f.raw[u]); r = np.linalg.norm(q * MM - f.S.C, axis=1) / MM; R = f.S.R(nrm(q * MM - f.S.C)) / MM; rl = f.S.relief(q[:, 0], q[:, 1]) * toon.sm(60, 110, q[:, 2]); w = np.exp(-(np.maximum(0, np.abs(r - R - np.clip(rl, 0, 30)) - 1.5) / 5) ** 2) * (.90 - .30 * np.clip(rl / 9, 0, 1)); nb = Bl(smoothn(f, q)); at = np.searchsorted(u, ids[head]); out = n.copy(); out[head] = nrm(nb[at] * w[at][:, None] + n[head] * (1 - w[at])[:, None]); return out
    def clean(s):
        """얼굴 자리는 굽지 않은 것으로 되돌린다: 법선 0, 틈 그늘 없음"""
        from PIL import Image, ImageDraw
        me = s.lp.data; uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['atlas'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); hd = [i for i, p in enumerate(s.parts) if p.name == 'head']
        for k, v in (('n', (128, 128, 255)), ('m', None)):
            a = s.ims[k]; z = a.shape[0]; im = Image.new('L', (z, z)); d = ImageDraw.Draw(im)
            for q in me.polygons:
                if s.PI[q.index] in hd: d.polygon([(uv[i][0] * z, (1 - uv[i][1]) * z) for i in q.loop_indices], fill=1, outline=1, width=3)
            M = np.asarray(im) > 0
            if v: a[M] = v
            else: a[M, 0] = 255; a[M, 2] = 0

    def eyemesh(s):
        """눈알 판 + 속눈썹·아래 선·쌍꺼풀·눈썹. 판: uv = (바깥 x, y) mm를 (·+25)/50, col.r = 위꺼풀까지 거리/25. 선: uv 0, col = 빛깔의 제곱근"""
        f = s.m.face; W = faces.FACE[s.name]; L = s.look; G = f.G; out = []; dark, hb, sk = lin(L.get('lash', (.16, .09, .08))), lin(L.get('brow', L['hair'])), lin(L['shade'])
        def ring(sd, k, u, up): x = u * 14; i = np.clip(x.astype(int), 0, 13); t = x - i; R = G[0 if sd > 0 else 1][k]; a, b = (R[i], R[i + 1]) if up else (R[(28 - i) % 28], R[27 - i]); return np.stack([a, b], 1), np.stack([1 - t, t], 1)
        def put(q, uv, col, bind): v = q['v']; n = len(v); ids, w = bind if bind else (np.zeros((n, 1), int), np.zeros((n, 1))); k = ids.shape[1]; ids = np.pad(ids, ((0, 0), (0, 4 - k))); w = np.pad(w, ((0, 0), (0, 4 - k))); out.append(dict(v=v, n=smoothn(f, v), uv=np.broadcast_to(uv, (n, 2)), col=np.broadcast_to(col, (n, 3)), tri=q['tri'], ids=ids, w=w))
        for sd in (1, -1):
            e = toon.eyeplate(f, sd); x = e['eye']; put(e, np.clip((x[:, :2] + 25) / 50, .02, 1), np.stack([np.clip(x[:, 2] / 25, 0, 1), x[:, 2] * 0 + .5, x[:, 2] * 0 + 1], 1), None)
            a = toon.lash(f, sd, **W['lash']); put(a, (0, 0), np.sqrt(dark), ring(sd, 0, a['u'], True)); a = toon.underline(f, sd); put(a, (0, 0), np.sqrt(dark * .5 + sk * .5), ring(sd, 0, a['u'], False)); a = toon.crease(f, sd, up=W['crease']); put(a, (0, 0), np.sqrt(sk * .75), ring(sd, 3, a['u'], True))
            if W['brows']: a = toon.brow(f, sd, W['brows']); put(a, (0, 0), np.sqrt(hb), s.near(a['v'], 4))
        o = 0
        for q in out: q['tri'] = q['tri'] + o; o += len(q['v'])
        h = {k: np.concatenate([q[k] for q in out]) for k in ('v', 'n', 'uv', 'col', 'tri', 'ids', 'w')}; J = np.zeros((o, 4), int); J[:, 0] = s.bi['head']; W4 = np.zeros((o, 4)); W4[:, 0] = 1; return dict(h, v=Bl(f.world(h['v'])), n=Bl(h['n']), J=J, W=W4, bind=(h['ids'], h['w']))

    def hairmesh(s, h):
        f = s.m.face; n = len(h['v']); v = Bl(f.world(h['v'])); p = h['part']; bi = s.bi; hd, nk, sp = bi['head'], bi['neck_01'], bi['spine_03']; J = np.zeros((n, 4), int); J[:] = (hd, nk, sp, 0); W = np.zeros((n, 4)); W[:, 0] = 1; t = h['uv'][:, 1]; sm = toon.sm
        q = p == 2; a, b = sm(.04, .26, t), sm(.22, .60, t); W[q] = np.stack([1 - a, a * (1 - b), b, 0 * a], 1)[q]                       # 묶은 머리는 등을 따라간다
        q = p == 4; k = sm(-112, -205, h['v'][:, 1]) * .55; W[q] = np.stack([1 - k, k * .4, k * .6, 0 * k], 1)[q]                          # 긴 수염 끝은 가슴에 얹힌다
        q = (p == 6) | (p == 8); a, b = sm(-62, -128, h['v'][:, 1]), sm(-118, -215, h['v'][:, 1]); W[q] = np.stack([1 - a, a * (1 - b), a * b, 0 * a], 1)[q]      # 어깨 앞으로 늘어진 땋은 머리는 가슴에 얹힌다
        v = s.rest(v, p); c = locks.tints(h, s.look, s.R.get('cord', (.62, .20, .16))); m = (p == 1) | (p == 4); ids, w = s.near(h['root'], 6); return dict(v=v, n=Bl(h['n']), uv=np.clip(h['uv'], 0, 1), col=np.sqrt(np.clip(c, 0, 1)), tri=h['tri'], J=J, W=W, bind=(ids, w * m[:, None]) if m.any() else None)
    def rest(s, v, p, near=.004):
        """늘어진 땋은 머리·긴 수염은 옷 속에 묻히지 않고 옷 위에 얹힌다: 높이마다 묻힌 만큼 통째로 밖으로 민다"""
        if not hasattr(s, 'clothT'): s.clothT = [treeof(q.lo) for q in s.parts if q.name in ('tunic', 'cape', 'vest', 'apron', 'cowl', 'git', 'fur')]
        O = s.m.j['neck']; v = v.copy()
        for grp in ((6, 8), (4,)):
            ids = np.nonzero(np.isin(p, grp) & (v[:, 2] < O.z + .03))[0]
            if not len(ids) or not s.clothT: continue
            z = v[ids, 2]; k = np.floor((O.z + .03 - z) / .012).astype(int); need = np.zeros(k.max() + 1); mid = np.array([v[ids[k == b]].mean(0) if (k == b).any() else (0, -1, 0) for b in range(len(need))])
            for b in range(len(need)):
                d = Vector((mid[b][0], mid[b][1] - O.y, 0))
                if d.length < 1e-4: continue
                d.normalize()
                for i in ids[k == b][::3]: q = Vector(v[i]); o = q - d * .25; h = max([.65 - x[3] for x in (T.ray_cast(o + d * .65, -d, .65) for T in s.clothT) if x[0]] or [0]); need[b] = max(need[b], min(.07, h + near - .25))
            for _ in range(3): need = np.maximum(need, np.r_[need[1:], need[-1]] * .8); need = np.maximum(need, np.convolve(np.pad(need, 1, 'edge'), [.25, .5, .25], 'valid'))
            u = (O.z + .03 - z) / .012 - .5; g = np.interp(u, np.arange(len(need)), need); D = mid[k] - np.array([0, O.y, 0]); D[:, 2] = 0; D /= np.maximum(np.linalg.norm(D, axis=1, keepdims=True), 1e-6); v[ids] += D * g[:, None]
        return v
    def tuckhair(s, h, sink=.006):
        """모자를 쓴 사람: 모자보다 밖으로 나온 머리털을 모자 속으로 눌러 넣고, 속에 다 묻힌 조각은 버린다"""
        if not hasattr(s, 'hatT'): return h
        C = s.hatC; ring = np.array([tuple(p - C) for p in s.hatP]); an = np.arctan2(ring[:, 0], -ring[:, 1]); o = np.argsort(an); an, zr = np.r_[an[o] - 2 * np.pi, an[o], an[o] + 2 * np.pi], np.tile(ring[o, 2], 3); v = h['v'].copy(); inn = np.zeros(len(v), bool)
        for i, p in enumerate(v):
            d = Vector(p) - C; edge = float(np.interp(math.atan2(d.x, -d.y), an, zr)); up = d.z - edge
            if up < -.030: continue
            r = d.length; q = s.hatT.ray_cast(C + d / r * .4, -d / r, .4)
            if q[0]: lim = .4 - q[3] - sink; k = min(1, (up + .030) / .030); v[i] = tuple(C + d / r * (min(r, lim) * k + r * (1 - k))) if r > lim else p; inn[i] = up > .012
        t = h['tri']; h = dict(h, v=v, tri=t[~inn[t].all(1)]); return h
    def more(s):
        """몸·얼굴 말고 따로 싣는 그물 [(이름, 그물, 표정)]"""
        h = s.tuckhair(s.hairmesh(s.h0)); locks.LOD = .5; g = s.tuckhair(s.hairmesh(locks.STYLE[s.name](s.m.face))); locks.LOD = 1; e = s.eyemesh(); return [('hair', h, h['bind']), ('hairfar', g, None), ('eyes', e, e['bind'])]
    def header(s):
        W = faces.FACE[s.name]; f = s.m.face; return dict(style='toon', eye={k: [round(float(x), 4) for x in v] for k, v in W['iris'].items()}, crown=f.world(np.array([0, 8, 45.])).round(4).tolist())

# ───────── 칠한 듯한 재질
CREAM, INDIGO, OCHRE, BRICK = (.90, .84, .71), (.17, .27, .42), (.88, .68, .33), (.70, .22, .15)
def tint(c, k): return tuple(min(1, float(x) * y) for x, y in zip(c, k))
def dye(color, trim=None, band=.024, line=(.84, .64, .30), pat=0, grad=None, soft=.5, light=.35, seed=0, kind=.66, rough=.9, lines=True, inset=0.0, fold=1.0, mark=None, markc=CREAM, deep=(.58, .50, .60), low=None, bars=None):
    """물들인 천: 넓은 붓 얼룩 + 아래로 짙어짐 + 모서리는 밝게. trim = 가장자리 빛깔 띠(폭 band), 양쪽에 가는 줄 line, pat = 마름모 무늬 간격(m), mark = 무늬(자리 식)와 그 빛깔 markc, low = (높이, 빛깔): 그 밑의 치마"""
    m = B.Mat('물들인 천'); c0 = B.lin3(color); dk, lt = tint(c0, (.66, .56, .62)), tint([x + .012 for x in c0], (1.20, 1.16, 1.08)); dp = tint(c0, deep)
    if low: q = m.n('ShaderNodeSeparateXYZ'); m.l(m.pos.outputs['Position'], q.inputs[0]); c1 = B.lin3(low[1]); on = m.math('MULTIPLY', m.math('LESS_THAN', q.outputs[2], low[0]), m.math('LESS_THAN', m.math('ABSOLUTE', q.outputs[0]), m.math('ADD', .26, m.math('MULTIPLY', m.math('SUBTRACT', low[0], q.outputs[2]), .40)))); c0, dk, lt, dp = (m.mix(a, b, on) for a, b in ((c0, c1), (dk, tint(c1, (.66, .56, .62))), (lt, tint([x + .012 for x in c1], (1.20, 1.16, 1.08))), (dp, tint(c1, deep))))
    c = m.mix(c0, dk, m.math('MULTIPLY', m.ramp(m.noise(5.5, 2, .5, seed), .50, .64), soft * .55)); c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(m.noise(4.2, 1, .4, seed + 4), .52, .64), soft * .55))
    if grad: c = m.mix(c, dk, m.math('MULTIPLY', m.ramp(m.z(), grad[1], grad[0]), .62))
    fo = m.attr('fold'); c = m.mix(c, dp, m.math('MULTIPLY', m.ramp(fo, .22, .62), .62 * fold)); c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(fo, -.25, -.95), .50 * fold))      # 주름: 골은 짙게, 등은 밝게 칠한다
    c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(m.pos.outputs['Pointiness'], .515, .575), light)); H = None
    if mark: k = mark(m); c = m.mix(c, m.mix(B.lin3(markc), tint(B.lin3(markc), (.80, .74, .78)), m.math('MULTIPLY', m.ramp(m.noise(7, 2, .5, seed + 7), .5, .64), .5)), k)      # 무늬(문장)
    for a, b in (bars[1] if bars else ()): c = m.mix(c, B.lin3(bars[0]), m.math('MULTIPLY', m.math('GREATER_THAN', m.attr('run'), a), m.math('LESS_THAN', m.attr('run'), b)))      # 끝에서 잰 가로줄 (수건)
    if trim:
        e, a = m.math('SUBTRACT', m.attr('edge'), inset), m.attr('arc'); q = m.math('ABSOLUTE', m.math('SUBTRACT', e, band / 2)); on = m.ramp(q, band / 2 + .0006, band / 2 - .0008); t0 = B.lin3(trim); tc = m.mix(t0, tint(t0, (.70, .62, .70)), m.math('MULTIPLY', m.ramp(m.noise(6, 2, .5, seed + 9), .5, .64), .5)); c = m.mix(c, tc, on); H = on
        if lines: ln = m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', q, band / 2 - .0030)), .0016, .0007); c = m.mix(c, B.lin3(line), ln); H = m.math('ADD', H, m.math('MULTIPLY', ln, .5))
        if pat:      # 마름모 이음 무늬
            u = m.math('ABSOLUTE', m.math('SUBTRACT', m.math('FRACT', m.math('DIVIDE', a, pat)), .5)); d = m.math('ADD', m.math('MULTIPLY', u, 2.0), m.math('DIVIDE', q, band * .30)); k = m.ramp(d, .84, .70); k2 = m.ramp(d, .40, .28); c = m.mix(c, B.lin3(line), m.math('MULTIPLY', k, m.math('SUBTRACT', 1.0, k2))); H = m.math('ADD', H, m.math('MULTIPLY', k, .4))
        m.nrm = m.bump(H, .0016)
    m.alb = c; m.rou = rough; m.kind = kind; return m.finish()

def hide(color=(.40, .25, .15), stitch=(.80, .66, .44), seed=0, soft=.7, light=.75, edge=.0075, grad=None):
    """가죽: 넓은 얼룩 + 닳아 밝은 모서리 + 가장자리 바늘땀"""
    m = B.Mat('가죽'); c0 = B.lin3(color); dk, lt = tint(c0, (.60, .50, .50)), tint([x + .015 for x in c0], (1.45, 1.36, 1.22)); c = m.mix(c0, dk, m.math('MULTIPLY', m.ramp(m.noise(8, 3, .5, seed), .48, .64), soft * .6)); c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(m.noise(6, 2, .5, seed + 4), .55, .68), soft * .45))
    if grad: c = m.mix(c, dk, m.math('MULTIPLY', m.ramp(m.z(), grad[1], grad[0]), .6))
    c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(m.pos.outputs['Pointiness'], .515, .575), light)); H = m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', m.attr('edge'), edge)), .0022, .0010)
    if stitch: st = m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', m.attr('edge'), edge)), .0014, .0007), m.ramp(m.math('SINE', m.math('MULTIPLY', m.attr('arc'), 2 * math.pi / .012)), -.25, .05)); c = m.mix(c, dk, m.math('MULTIPLY', H, .6)); c = m.mix(c, B.lin3(stitch), st)
    m.nrm = m.bump(m.math('MULTIPLY', H, -1.0), .0012); m.alb = c; m.rou = .6; m.kind = .33; return m.finish()

def gauze(seed=0, hem=.017, close=None, fold=1.0, edge=.0042, armpit=None, band=None):
    """쐐기풀 옷감: 흰 바탕에 그늘만 칠한다(빛깔은 게임에서 물든 만큼 곱한다 → Part.dye). 홑겹이라 시접이 겹친 줄이 비치고, 굵은 올이 가로로 드문드문 지난다. close = (x, z): 앞자락 여밈선, band = (폭, 빛깔, 무늬 간격): 가장자리에 수놓은 띠"""
    m = B.Mat('옷감'); c0, dk, lt = (.84, .84, .83), (.47, .49, .60), (1.0, 1.0, 1.0); q = m.n('ShaderNodeSeparateXYZ'); m.l(m.pos.outputs['Position'], q.inputs[0]); X, Y, Z = q.outputs[0], q.outputs[1], q.outputs[2]
    c = m.mix(c0, lt, m.math('MULTIPLY', m.ramp(m.noise(4.2, 1, .4, seed + 4), .50, .64), .35)); mp = m.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (3, 3, 170); m.l(m.tc.outputs['Object'], mp.inputs[0]); nz = m.n('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1; nz.inputs['Detail'].default_value = 1; m.l(mp.outputs[0], nz.inputs['Vector']); c = m.mix(c, dk, m.math('MULTIPLY', m.ramp(nz.outputs[0], .55, .66), .13))
    fo = m.attr('fold'); c = m.mix(c, dk, m.math('MULTIPLY', m.ramp(fo, .18, .62), .72 * fold)); c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(fo, -.25, -.95), .60 * fold)); c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(m.pos.outputs['Pointiness'], .515, .575), .45)); e = m.attr('edge'); near = lambda x, at, w=.0014: m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', x, at)), w, w * .45)
    pit = m.math('SQRT', m.math('ADD', m.math('POWER', m.math('SUBTRACT', m.math('ABSOLUTE', X), armpit[0]), 2.0), m.math('POWER', m.math('SUBTRACT', Z, armpit[1]), 2.0))) if armpit else None      # 겨드랑이는 솔기가 몰려 지저분하다
    up = None
    if armpit: ns = m.n('ShaderNodeSeparateXYZ'); m.l(m.pos.outputs['Normal'], ns.inputs[0]); up = m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', X), armpit[0] + .035, armpit[0] + .050), m.ramp(ns.outputs[2], -.10, .05))      # 소매는 어깨에서 접힌 한 장이라 겉쪽에는 솔기가 없다 (밑에만)
    L = [m.math('MULTIPLY', m.math('MULTIPLY', near(m.attr('seam'), edge), m.ramp(pit, .075, .115)), m.math('SUBTRACT', 1.0, up)) if armpit else near(m.attr('seam'), edge)] + ([near(e, hem)] if hem else [])
    if close: L.append(m.math('MULTIPLY', near(X, close[0], .0018), m.math('MULTIPLY', m.math('LESS_THAN', Y, 0.0), m.math('LESS_THAN', Z, close[1]))))
    if hem: c = m.mix(c, lt, m.math('MULTIPLY', m.ramp(e, hem, hem - .001), .45))      # 접어 박은 단은 두 겹이라 더 희다
    if band:      # 수놓은 띠: 두 줄 사이에 마름모와 점
        w, bc, pt = band; q = m.math('ABSOLUTE', m.math('SUBTRACT', e, w * .62)); u = m.math('ABSOLUTE', m.math('SUBTRACT', m.math('FRACT', m.math('DIVIDE', m.attr('arc'), pt)), .5)); d = m.math('ADD', m.math('MULTIPLY', u, 2.0), m.math('DIVIDE', q, w * .30)); k = m.math('MULTIPLY', m.ramp(d, .92, .80), m.math('SUBTRACT', 1.0, m.ramp(d, .52, .42))); k = m.math('MAXIMUM', k, m.ramp(d, .24, .16)); ln = m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', q, w * .40)), .0018, .0009); c = m.mix(c, bc, m.math('MULTIPLY', m.math('MAXIMUM', k, ln), .92))
    H = L[0]
    for l in L: c = m.mix(c, dk, m.math('MULTIPLY', l, .62))
    for l in L[1:]: H = m.math('MAXIMUM', H, l)
    m.nrm = m.bump(m.math('MULTIPLY', H, -1.0), .0010); m.alb = c; m.rou = .9; return m.finish()

def shine(color=(.86, .66, .30), steel=False):
    """쇠붙이·놋쇠. steel = 잘 닦은 쇠판(투구·어깨받이): 녹 얼룩 없이 푸른 기 도는 넓은 붓자국만"""
    m = B.Mat('쇠'); c0 = B.lin3(color); m.alb = m.mix(m.mix(c0, tint(c0, (.80, .83, .90) if steel else (.62, .52, .50)), m.math('MULTIPLY', m.ramp(m.noise(9 if steel else 24, 1 if steel else 2, .5, 3), *((.42, .66) if steel else (.50, .62))), .55 if steel else .6)), tint([x + .03 for x in c0], (1.3, 1.3, 1.3)), m.math('MULTIPLY', m.ramp(m.pos.outputs['Pointiness'], .515, .575), .8)); m.rou = .35; m.kind = 1; return m.finish()

# ───────── 옷본 도움
def foldattr(o, wide=.032, deep=.0050):
    """주름 골(+)·등(-)을 정점 속성 'fold'로: 둘레 wide(m)를 고른 면보다 얼마나 꺼졌나 (칠할 때 골은 짙게, 등은 밝게)"""
    from scipy.sparse import coo_matrix, diags
    me = o.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(n * 3); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); le = np.empty(len(me.loops), int); me.loops.foreach_get('edge_index', le); cnt = np.bincount(le, minlength=len(E)); bd = np.zeros(n, bool); bd[E[cnt == 1].ravel()] = True; e = np.r_[E[(cnt == 1) | ~(bd[E[:, 0]] | bd[E[:, 1]])], E[(cnt > 1) & (bd[E[:, 0]] ^ bd[E[:, 1]])]]
    i, j = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]; keep = ~(bd[i] & ~bd[j]); A = coo_matrix((np.ones(keep.sum()), (i[keep], j[keep])), (n, n)).tocsr(); A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A; L = float(np.median(np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1))); it = int(np.clip((wide / max(L, 1e-4)) ** 2, 6, 260)); q = co
    for _ in range(it): q = q * .5 + (A @ q) * .5
    v = ((q - co) * no).sum(1); w = v
    for _ in range(3): w = w * .5 + (A @ w) * .5
    w = (w - np.median(w)) / deep; at = me.attributes.get('fold') or me.attributes.new('fold', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.clip(w, -2, 2).astype(np.float32)); me.update()
def garment(s, name, lo, hi, mat, cls=None, **k): folk.garment(s, name, lo, hi, mat, cls, **k); foldattr(hi)
def calm(o, n=8, k=.5):
    """잔주름을 다려 큰 주름만 남긴다 (열린 가장자리는 가장자리끼리만 고른다)"""
    from scipy.sparse import coo_matrix, diags
    me = o.data; N = len(me.vertices); co = np.empty(N * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); le = np.empty(len(me.loops), int); me.loops.foreach_get('edge_index', le); cnt = np.bincount(le, minlength=len(E)); bd = np.zeros(N, bool); bd[E[cnt == 1].ravel()] = True; e = E[(cnt == 1) | ~(bd[E[:, 0]] | bd[E[:, 1]])]; e = np.r_[e, E[(cnt > 1) & (bd[E[:, 0]] ^ bd[E[:, 1]])]]; i, j = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]; keep = ~(bd[i] & ~bd[j]); A = coo_matrix((np.ones(keep.sum()), (i[keep], j[keep])), (N, N)).tocsr(); A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    for q in range(n): co = co + (A @ co - co) * k; co = co + (A @ co - co) * -(k * .92)      # 부피를 지키는 다림질(타우빈)
    me.vertices.foreach_set('co', co.ravel()); me.update()

def press(s, lo, hi, amp=.45, n=14, **k): crease(s, lo, hi, amp, **k); calm(hi, n if not s.draft else 6); settle_near(lo, hi); B.edge_attrs(hi)
def settle_near(lo, hi):
    """성긴 옷을 다린 고운 옷의 겉에 붙인다"""
    t = treeof(hi)
    for v in lo.data.vertices:
        h = t.find_nearest(v.co, .03)
        if h[0]: v.co = v.co.lerp(h[0], .9)
    lo.data.update()

def trunk(s, o):
    """옷 o에서 팔을 뺀 면만의 나무 (둘레를 잴 때 소매에 걸리지 않게)"""
    m = s.m
    if not hasattr(s, 'tk'): ids = m.g['helper-tights']; s.tk = cKDTree(m.v[ids]); s.tarm = np.array([m.dom[i].split('_')[0] in ('upperarm', 'lowerarm', 'hand', *FINGERS) for i in ids])
    me = o.data; co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); arm_ = s.tarm[s.tk.query(co)[1]] & (co[:, 2] < m.j['l-shoulder'].z - .06); return BVHTree.FromPolygons(co.tolist(), [tuple(p.vertices) for p in me.polygons if not arm_[list(p.vertices)].any()])

def girdle(s, objs, z, n, half, r=.42):
    """허리 고리: 띠 너비 안의 가장 바깥을 지나 팽팽하게 당긴 자리와 바깥 방향"""
    T = [trunk(s, o) for o in objs]; D = [level(2 * math.pi * i / n) for i in range(n)]; R = np.array([max(around(T, Vector((0, 0, z + dz)), d, r) for dz in (-half, -half / 2, 0, half / 2, half)) for d in D]); c = math.cos(2 * math.pi / n)
    for _ in range(n * 6): a, b = np.roll(R, 1), np.roll(R, -1); R = np.maximum(R, 2 * a * b * c / np.maximum(a + b, 1e-6))
    Q = [d * float(q) + Vector((0, 0, z)) for d, q in zip(D, R)]; return Q, [Vector((0, 0, 1)).cross(Q[i - 1] - Q[(i + 1) % n]).normalized() for i in range(n)]

def over(s, objs, under, gap=.007, z1=9., it=3):
    """겉에 입은 것(objs)이 속옷(under)에 묻히지 않게, 둘레 방향으로 gap만큼 밖으로 민다"""
    T = [trunk(s, o) for o in under]; C = [v.co for o in under for v in o.data.vertices]; cy = sum(v.y for v in C) / len(C)
    for o in objs:
        V = o.data.vertices; add = np.zeros(len(V)); D = [None] * len(V)
        for i, v in enumerate(V):
            if v.co.z > z1: continue
            d = Vector((v.co.x, v.co.y - cy, 0)); r = d.length; d /= max(r, 1e-6); D[i] = d; add[i] = min(.06, max(0, around(T, Vector((0, cy, v.co.z)), d, .6) + gap - r))
        E = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); deg = np.bincount(E.ravel(), minlength=len(V)).clip(1); need = add.copy()
        for _ in range(it * (4 if len(V) > 4000 else 1)): a = np.zeros(len(V)); np.add.at(a, E[:, 0], add[E[:, 1]]); np.add.at(a, E[:, 1], add[E[:, 0]]); add = np.maximum(need, a / deg)
        for i, v in enumerate(V):
            if D[i] is not None: v.co += D[i] * float(add[i])
        o.data.update()

def band(name, P, Q, up, width, thick, across=6):
    """띠: 모서리가 둥근 납작한 단면 (가운데까지 잰 거리가 있어 바늘땀이 가장자리에만 난다)"""
    w = width / 2; X = [(-w, 0), (-w, thick * .6), (-w + thick * .4, thick)] + [(-w + thick * .4 + (width - thick * .8) * k / across, thick) for k in range(1, across)] + [(w - thick * .4, thick), (w, thick * .6), (w, 0)]; bm = bmesh.new(); R = [[bm.verts.new(p + q * (.001 + y) + (up if isinstance(up, Vector) else up[i]) * x) for x, y in X] for i, (p, q) in enumerate(zip(P, Q))]
    for A, C in zip(R, R[1:] + R[:1]):
        for k in range(len(X) - 1): bm.faces.new((A[k], C[k], C[k + 1], A[k + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)

def patch(name, fn, nu, nv, closed=False):
    """식 fn(u, v) → 자리로 만든 판. u는 둘레(closed면 이어짐), v는 가로지르는 쪽"""
    bm = bmesh.new(); lay = bm.verts.layers.int.new('mh'); R = [[bm.verts.new(fn(i / nu, k / nv)) for k in range(nv + 1)] for i in range(nu if closed else nu + 1)]
    for v in bm.verts: v[lay] = -1
    for i in range(nu):
        A, C = R[i], R[(i + 1) % len(R)]
        for k in range(nv): bm.faces.new((A[k], C[k], C[k + 1], A[k + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)

def around(objs, O, d, r=.45):
    """O에서 d 쪽으로 잰 가장 바깥 겉까지 거리"""
    best = 0
    for t in objs:
        h = t.ray_cast(O + d * r, -d, r)
        if h[0]: best = max(best, r - h[3])
    return best
def level(a): return Vector((math.sin(a), -math.cos(a), 0))      # 0 = 앞, π = 뒤

def cowl(s, objs, mat, rings=((.014, .044, .034, .026, 0.0, .11, .010), (.050, .038, .026, .022, 2.1, .10, -.007)), hood=True, wt={'spine_03': .7, 'neck_01': .3}):
    """목에 두른 두건: 도톰한 고리를 겹쳐 두르고, 두건 주머니는 등 뒤로 젖혀 늘어뜨린다. rings = (목 밑에서 높이, 앞이 내려온 만큼, 반폭, 반높이, 결 자리, 주름, 비스듬함)"""
    m = s.m; j = m.j; nz = j['neck'].z; cy = j['neck'].y + .002; T = [m.bvh(('helper-tights',)), m.bvh(('body',)), *[treeof(o) for o in objs]]; N = 72; keep = []
    for z0, drop, w, h, ph, amp, tilt in rings:
        zc = lambda a, z0=z0, drop=drop, tilt=tilt: nz + z0 - drop * (.5 + .5 * math.cos(a)) ** 1.3 + tilt * math.sin(a + .6); rb = np.array([max(around(T, Vector((0, cy, zc(a) + dz)), level(a), .24) for dz in (-h * .7, -h * .2)) for a in np.arange(N) / N * 2 * math.pi])
        for _ in range(6): rb = np.maximum(rb, (np.roll(rb, 1) + np.roll(rb, -1)) / 2)
        for _ in range(10): rb = rb * .5 + (np.roll(rb, 1) + np.roll(rb, -1)) * .25
        rad = lambda a, rb=rb: float(np.interp(a / (2 * math.pi) % 1 * N, np.arange(N + 1), np.r_[rb, rb[0]])); keep.append((zc, rad))
        def f(u, v, w=w, h=h, ph=ph, amp=amp, zc=zc, rad=rad):
            a = 2 * math.pi * u; b = 2 * math.pi * v; big = 1 + .15 * math.cos(a - .5 + ph); c, q = math.cos(b), math.sin(b); g = 1 + amp * (math.sin(3 * b + 3 * a + ph) * .65 + math.sin(2 * b - 5 * a + ph * 2.3) * .35)      # 비틀린 주름
            return Vector((0, cy, zc(a))) + level(a) * (rad(a) + w * .60 + w * abs(c) ** .85 * math.copysign(1, c) * g * big) + Vector((0, 0, h * q * g * big - .14 * w * c))
        lo, hi = patch('cowl', f, 26, 9, True), patch('cowl_hi', f, 150, 48, True); B.edge_attrs(hi); s.add('cowl', lo, hi, mat, dens=.9, uv='smart', rigid=wt)
    if hood:
        zc, rad = keep[0]; sp = [(.024, .036), (.056, .046), (.082, .004), (.082, -.052), (.058, -.104), (.022, -.128), (.006, -.092)]
        def f(u, v):
            x = u * 2 - 1; a = math.pi + x * 1.30; c = max(0, math.cos(x * math.pi / 2)) ** .75; P = [(r * (.55 + .45 * c), z * (c if z < 0 else 1)) for r, z in sp]; t = v * (len(P) - 1); k = min(len(P) - 2, int(t)); g = t - k; p0, p1, p2, p3 = (P[max(0, min(len(P) - 1, k + e))] for e in (-1, 0, 1, 2)); q = [.5 * (2 * p1[e] + (p2[e] - p0[e]) * g + (2 * p0[e] - 5 * p1[e] + 4 * p2[e] - p3[e]) * g * g + (3 * p1[e] - p0[e] - 3 * p2[e] + p3[e]) * g ** 3) for e in (0, 1)]
            fo = .0050 * math.sin(x * 8 + v * 3) * math.sin(math.pi * v) + .007 * math.exp(-((v - .42) / .10) ** 2) * c; return Vector((0, cy, zc(a))) + level(a) * (rad(a) + q[0] + fo) + Vector((0, 0, q[1] + .008 * math.sin(x * 6) * v))
        a, b = patch('bag', f, 16, 10), patch('bag_hi', f, 90, 60); B.edge_attrs(b); s.add('bag', a, b, mat, dens=.9, uv='smart', rigid={'spine_03': 1})

def drape(s, W, k):
    """팔을 따라가는 몫을 k로 줄이고 나머지는 등뼈에 맡긴다"""
    W = W.copy()
    for q in 'lr':
        up, lo = s.bi[f'upperarm_{q}'], [s.bi[b] for b in s.bi if b.endswith('_' + q) and b.split('_')[0] in ('lowerarm', 'hand', *FINGERS)]; a = W[:, up] + W[:, lo].sum(1); W[:, lo] = 0; W[:, up] = a * k; W[:, s.bi[f'clavicle_{q}']] += a * (1 - k) * .4; W[:, s.bi['spine_03']] += a * (1 - k) * .6
    return W

def mantle(s, objs, mat, length=.15, gap=.010, flare=.022, amp=.010, nf=9, open_=None, stand=0.0, top=.006, low=0.0, seed=0, cols=30, rows=7, back=0.0, follow=.60):
    """어깨 덮개: 가슴 속 한 점에서 본 겉면(어깨·팔·가슴)에 살짝 띄워 두르고, 아래로 갈수록 벌어지며 굵은 주름이 잡힌다.
    open_ = (위, 아래) 앞이 트인 반각, stand = 세운 깃, low = 앞깃을 낮춤, back = 뒷자락을 더 길게"""
    m = s.m; j = m.j; sh = j['l-shoulder']; nk = j['neck']; O = Vector((0, nk.y + .006, sh.z - .055)); T = [m.bvh(('helper-tights',)), *[treeof(o) for o in objs]]; NA, NF = 90, 64; F = np.radians(np.linspace(80, -64, NF)); cf, sf = np.cos(F), np.sin(F)
    R = np.array([[around(T, O, (level(2 * math.pi * i / NA) * float(cf[k]) + Vector((0, 0, float(sf[k])))).normalized(), .5) for k in range(NF)] for i in range(NA)])
    for k in range(NF - 2, -1, -1): R[:, k] = np.where(R[:, k] <= .01, R[:, k + 1], R[:, k])
    for k in range(1, NF): R[:, k] = np.where(R[:, k] <= .01, R[:, k - 1], R[:, k])
    for _ in range(5): R = np.maximum(R, (np.roll(R, 1, 0) + np.roll(R, -1, 0)) / 2); R[:, 1:-1] = np.maximum(R[:, 1:-1], (R[:, :-2] + R[:, 2:]) / 2)
    for _ in range(8): R = R * .5 + (np.roll(R, 1, 0) + np.roll(R, -1, 0)) * .25; R[:, 1:-1] = R[:, 1:-1] * .5 + (R[:, :-2] + R[:, 2:]) * .25
    rng = np.random.default_rng(s.seed + seed); ak = (np.arange(nf) + rng.uniform(-.28, .28, nf)) * 2 * math.pi / nf + .2; wk = rng.uniform(.16, .30, nf); hk = rng.uniform(.6, 1.1, nf)
    fold = lambda a: float((hk * np.exp(-(((a - ak + math.pi) % (2 * math.pi) - math.pi) / wk) ** 2)).sum()) - .55
    H = np.r_[R, R[:1]]
    @functools.lru_cache(None)
    def mer(key):      # 한 방향의 자오선: 목에서 자락까지 길이로 고르게
        a = key * 2 * math.pi / 1440; u = a / (2 * math.pi) % 1 * NA; i = int(u); r = H[i] * (1 - u + i) + H[i + 1] * (u - i); z = O.z + r * sf; fr = max(0, math.cos(a)); zt = nk.z + top - low * fr ** 1.5; zb = sh.z - length - back * max(0, -math.cos(a)) ** 2; k0 = np.interp(-zt, -z, np.arange(NF)); k1 = np.interp(-zb, -z, np.arange(NF)); q = np.linspace(k0, max(k1, k0 + 1), 60); rr = np.interp(q, np.arange(NF), r); ff = np.interp(q, np.arange(NF), F); X = rr * np.cos(ff); Z = rr * np.sin(ff); l = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Z)))]; return X, Z, ff, l / l[-1], l[-1]
    def f(u, v):
        t = v if not stand else max(0, (v - .16) / .84); g = open_[0] + (open_[1] - open_[0]) * t ** .8 if open_ else 0; a = g + (2 * math.pi - 2 * g) * u if open_ else 2 * math.pi * u; X, Z, ff, l, L = mer(round(a / (2 * math.pi) * 1440) % 1440); x, z, e = np.interp(t, l, X), np.interp(t, l, Z), np.interp(t, l, ff); d = level(a) * math.cos(e) + Vector((0, 0, math.sin(e))); q = O + level(a) * float(x) + Vector((0, 0, float(z))) + d * (gap + flare * t ** 2 + amp * t ** 1.2 * fold(a) * min(1, L / .16)) - Vector((0, 0, .006 * t * fold(a)))
        if stand and v < .16: h = 1 - v / .16; q += Vector((0, 0, stand * h)) + level(a) * stand * (.10 + .30 * h) * h
        return q
    lo, hi = patch('cape', f, cols, rows, not open_), patch('cape_hi', f, 200, 60, not open_); garment(s, 'cape', lo, hi, mat, lambda c, n: int(c.y > .0), dens=.9, w=lambda s, co, W: drape(s, W, follow)); return lo, hi

def slit(o, half=.012, z1=9.):
    """앞 가운데를 위에서 자락 끝까지 half 폭으로 튼다"""
    bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.verts.layers.int.get('mh') or bm.verts.layers.int.new('mh'); bm.normal_update(); old = set(bm.verts)
    for x in (half, -half): f = [f for f in bm.faces if f.calc_center_median().y < 0 and f.normal.y < .3 and abs(f.calc_center_median().x) < .12]; bmesh.ops.bisect_plane(bm, geom=list({v for q in f for v in q.verts}) + list({e for q in f for e in q.edges}) + f, plane_co=(x, 0, 0), plane_no=(1, 0, 0), dist=1e-5)
    for v in bm.verts:
        if v not in old: v[lay] = -1
    bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) < half - 1e-4 and f.calc_center_median().y < 0 and f.normal.y < .3 and f.calc_center_median().z < z1], context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.update()

def vcut(o, X, A, C, y0):
    """앞섶을 V로 튼다: 여밈 자리 X에서 목 양옆 A(+x)·C(-x)로 올라가는 두 빗금 사이의 앞쪽 면을 뺀다"""
    bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.verts.layers.int.get('mh') or bm.verts.layers.int.new('mh'); bm.normal_update(); old = set(bm.verts); front = lambda: [f for f in bm.faces if f.calc_center_median().y < y0 and abs(f.calc_center_median().x) < .14 and f.calc_center_median().z > X.z - .05]; N = []
    for S_ in (A, C): d = S_ - X; N.append(Vector((d.z, 0, -d.x)).normalized() * (1 if d.x > 0 else -1)); f = front(); bmesh.ops.bisect_plane(bm, geom=list({v for q in f for v in q.verts}) + list({e for q in f for e in q.edges}) + f, plane_co=X, plane_no=N[-1], dist=1e-5)
    for v in bm.verts:
        if v not in old: v[lay] = -1
    bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in front() if all((f.calc_center_median() - X).dot(n) < 0 for n in N)], context='FACES'); loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context='VERTS'); bm.to_mesh(o.data); bm.free(); o.data.update()

def within(o, m, X, A, C, wide=.017):
    """V로 튼 앞섶 안의 맨살만 남긴다: 섶에 가려질 살은 조금 밀어 넣고, 더 바깥은 뺀다 (천을 뚫고 나오지 않게)"""
    N = []; nk = m.j['neck']
    for S_ in (A, C): d = S_ - X; N.append(Vector((d.z, 0, -d.x)).normalized() * (1 if d.x > 0 else -1))
    out = lambda p: max((p - X).dot(n) for n in N) if p.y < nk.y + .01 else nk.z + .020 - p.z      # 섶 밖으로 나간 만큼
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); front = lambda: [f for f in bm.faces if f.calc_center_median().y < nk.y + .01 and f.calc_center_median().z < nk.z + .05]
    for n in N: bisect(bm, X + n * wide, n, front())
    bisect(bm, Vector((0, 0, nk.z + .020 - wide)), Vector((0, 0, -1)), [f for f in bm.faces if f.calc_center_median().y >= nk.y + .01]); bm.normal_update()
    for v in bm.verts:
        if v.co.z < nk.z + .05: v.co -= v.normal * .012 * float(toon.sm(.000, .014, out(v.co)))
    bm.to_mesh(o.data); bm.free(); o.data.update()

def facing(o):
    """앞을 보게 (열린 판은 앞뒤를 스스로 모른다)"""
    if sum(p.normal.y * p.area for p in o.data.polygons) > 0: o.data.flip_normals()
    return o

def ribbon(name, R):
    """열린 띠: 줄마다 단면 점들 R[i] → 그물 (양 끝은 막는다)"""
    bm = bmesh.new(); lay = bm.verts.layers.int.new('mh'); V = [[bm.verts.new(p) for p in r] for r in R]
    for r in V:
        for v in r: v[lay] = -1
    for A, C in zip(V, V[1:]):
        for k in range(len(A) - 1): bm.faces.new((A[k], C[k], C[k + 1], A[k + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new_obj(name, bm)

def crossed(s, lo, hi, mat, white, X, A, C, width=.040, run=.112, thick=.0036):
    """깃과 동정: 목둘레를 따라 돌아 앞에서 엇갈린다. 안깃은 밑으로 들어가고, 겉깃은 입은 이의 오른쪽(-x)으로 내려간다(우임) → 겉깃 끝 자리"""
    m = s.m; bm = bmesh.new(); bm.from_mesh(hi.data); L = max(loops_of(bm), key=lambda L: sum(v.co.z for v in L) / len(L)); P = [v.co.copy() for v in L]; bm.free(); at = front_of([hi, lo]); T = treeof(hi); i = min(range(len(P)), key=lambda k: abs(P[k].x - X.x) + abs(P[k].z - X.z) + (9 if P[k].y > m.j['neck'].y else 0)); P = P[i:] + P[:i]
    if P[len(P) // 6].x > X.x: P = [P[0]] + P[1:][::-1]      # 여밈 자리 → 오른쪽(-x) 목 → 뒷목 → 왼쪽(+x) 목
    dn = (X - C).normalized(); up = (X - A).normalized(); one = [at(X.x + dn.x * t, X.z + dn.z * t) for t in (.021, .014, .007)]; two = [at(X.x + up.x * t, X.z + up.z * t) for t in np.linspace(.0, run, 10)]; P = one + P + two; l = np.r_[0, np.cumsum([(b - a).length for a, b in zip(P, P[1:])])]; l0 = l[-1]; N = 170; Q = np.array([[np.interp(x, l, [p[k] for p in P]) for k in range(3)] for x in np.linspace(0, l0, N)])
    for _ in range(26): Q[1:-1] = Q[1:-1] * .5 + (Q[:-2] + Q[2:]) * .25
    n = []
    for q in Q: h = T.find_nearest(Vector(q)); n.append(np.array(h[1]))
    n = np.array(n)
    for _ in range(14): n[1:-1] = n[1:-1] * .5 + (n[:-2] + n[2:]) * .25
    n /= np.linalg.norm(n, axis=1, keepdims=True); t = np.gradient(Q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); U = np.cross(n, t); U /= np.linalg.norm(U, axis=1, keepdims=True); x = np.linspace(0, l0, N); lift = .0012 + .0052 * toon.sm(l0 - run - .11, l0 - run - .03, x)
    def rows(a, b, y0, th, pick, across):
        w = b - a; pr = [(a, 0), (a, th * .7), (a + th * .5, th)] + [(a + th * .5 + (w - th) * k / across, th) for k in range(1, across)] + [(b - th * .5, th), (b, th * .7), (b, 0)]; out = []
        for i in pick:
            r = []
            for u, y in pr:
                q = Vector(Q[i] + U[i] * u); o = Vector(n[i])
                if u > .003: h = T.find_nearest(q, .03); q = h[0] if h[0] else q
                r.append(q + o * (float(lift[i]) + y0 + y))
            out.append(r)
        for _ in range(3): out[1:-1] = [[r[k] * .5 + (p[k] + c[k]) * .25 for k in range(len(r))] for p, r, c in zip(out, out[1:], out[2:])]
        return out
    I = list(range(N)); J = [i for i in I if .015 < x[i] < l0 - run + .046]; wt = lambda s, co, W: drape(s, W, .0)
    for nm, a, b, y0, th, pk, mt, d in (('git', -.0055, width - .0055, 0, thick, I, mat, 1), ('dongjeong', -.0075, .0110, thick * .8, .0022, J, white, 0)):
        g, h = ribbon(nm, rows(a, b, y0, th, pk[::4] + ([pk[-1]] if (len(pk) - 1) % 4 else []), 1)), ribbon(nm + '_hi', rows(a, b, y0, th, pk, 6)); B.edge_attrs(h); foldattr(h); s.add(nm, g, h, mt, dens=1.15, uv='smart', w=wt); s.parts[-1].dye = d
    e = Q[-1] + U[-1] * (width / 2 - .0055) + n[-1] * (float(lift[-1]) + thick); return Vector(e)

def bow(s, K, objs, mat, tails=((.016, .108), (-.018, .140)), width=.030):
    """고름: 매듭 하나, 왼쪽(+x)으로 뉜 고 하나, 늘어뜨린 두 가닥"""
    at = front_of(objs); wt = {'spine_03': .55, 'spine_02': .45}; a, b = knot(K + Vector((0, -.004, 0)), .0098, 3); L = [('gor', a, b)]
    def petal(u, v): w = .0055 + width * .50 * toon.sm(0, .45, u) * (1 - .35 * toon.sm(.8, 1, u)); h = .0025 + .0075 * math.sin(math.pi * min(1, .08 + u * .92)); g = 2 * math.pi * v; return K + Vector((.003 + .070 * u, -.007 - h * .6 + h * math.sin(g), -.002 - .020 * u ** 1.6 + w * math.cos(g)))
    L.append(('gor', patch('gor', petal, 5, 6, False), patch('gor_hi', petal, 30, 30, False)))
    for k, (dx, ln) in enumerate(tails):
        def f(u, v, dx=dx, ln=ln, k=k): t = v; z = K.z - .004 - ln * t; x = K.x + dx * t ** .8 + .004 * math.sin(3.2 * t + k * 2); w = width * (.30 + .70 * toon.sm(0, .16, t)) * (u - .5); p = at(x + w, z + (w * .5 if k else -w * .5) * toon.sm(.9, 1, t), .0085 + .0045 * k + .003 * math.sin(math.pi * u)); q = K + Vector((w, -.004, -.004 - ln * t)); e = toon.sm(.0, .10, t); return q * (1 - e) + p * e
        L.append(('gor', facing(patch('gor', f, 3, 8)), facing(patch('gor_hi', f, 14, 60))))
    for nm, a, b in L: B.edge_attrs(b); foldattr(b); s.add(nm, a, b, mat, dens=1.1, uv='smart', rigid=wt); s.parts[-1].dye = 1

def isocut(bm, phi, near=.16):
    """phi(자리) = 0 인 매끈한 선을 따라 잘라 phi > 0 쪽을 버린다 (면을 골라 버리면 가장자리가 톱니가 된다)"""
    lay = bm.verts.layers.int['mh']; val = {v: phi(v.co) for v in bm.verts}
    def cross(a, b):
        lo, hi = 0., 1.; up = val[a] > 0
        for _ in range(18): x = (lo + hi) / 2; lo, hi = (x, hi) if (phi(a.co.lerp(b.co, x)) > 0) == up else (lo, x)
        return (lo + hi) / 2
    snap = {}      # 자를 자리가 있던 점에 바싹 붙으면 그 점을 옮겨 쓴다 (실 같은 세모를 남기지 않게)
    for e in bm.edges:
        a, b = e.verts
        if (val[a] > 0) == (val[b] > 0): continue
        x = cross(a, b)
        for v, w, y in ((a, b, x), (b, a, 1 - x)):
            if y < near: snap.setdefault(v, []).append(v.co.lerp(w.co, y))
    for v, q in snap.items(): v.co = sum(q, Vector()) / len(q); val[v] = 0.
    for e in [e for e in bm.edges if val[e.verts[0]] * val[e.verts[1]] < 0]:
        a, b = e.verts; lo, hi = 0., 1.; up = val[a] > 0
        for _ in range(18): x = (lo + hi) / 2; lo, hi = (x, hi) if (phi(a.co.lerp(b.co, x)) > 0) == up else (lo, x)
        k = a[lay] if lo < .5 else b[lay]; _, v = bmesh.utils.edge_split(e, a, (lo + hi) / 2); v[lay] = k; val[v] = 0.
    for f in list(bm.faces):
        q = [v for v in f.verts if val[v] == 0.]
        if len(q) == 2 and min(val[v] for v in f.verts) < 0 < max(val[v] for v in f.verts) and not any({q[0], q[1]} == set(e.verts) for e in f.edges): bmesh.utils.face_split(f, q[0], q[1])
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if sum(val.get(v, 0) for v in f.verts) > 0], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
def mainland(bm):
    """가장 큰 조각만 남긴다"""
    left = set(bm.faces); isl = []
    while left:
        st = [left.pop()]; q = list(st)
        while st:
            for e in st.pop().edges:
                for g in e.link_faces:
                    if g in left: left.discard(g); st.append(g); q.append(g)
        isl.append(q)
    big = max(isl, key=len); bmesh.ops.delete(bm, geom=[f for q in isl if q is not big for f in q], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')

def waistcoat(s, lo, hi, mat, gap=.026, open_=.012, rows=4, flare=.014, shoulder=.004, neck=.012, pit=.20, bell=None, scoop=None):
    """배자: 소매 없는 겉옷. scoop = 앞목을 (반폭, 깊이)만큼 둥글게 파서 어깨끈처럼 남긴다. 진동을 둥글게 도려내고, 엉덩이 아래로 자락을 내리고, 앞을 튼다. bell = 자락을 종 모양으로 새로 짓는다"""
    m = s.m; j = m.j; hip = j['l-upper-leg'].z + .03; low = ('foot', 'ball', 'calf', 'hand', 'lowerarm', *FINGERS); bm = from_groups(m, 'vest', ('helper-tights',), lambda f, c: not any(m.dom[i].split('_')[0] in low for i in f) and not (all('arm' in m.dom[i] for i in f) and abs(c.x) > j['l-shoulder'].x + .06)); bisect(bm, (0, 0, hip), (0, 0, -1)); sh = j['l-shoulder']
    def hole(p, k=.055): u = abs(p.x) - (sh.x + .012 + shoulder + .22 * (p.z - sh.z)); v = p.z - sh.z + pit; h = max(k - abs(u - v), 0) / k; return min(u, v) - h * h * k * .25      # 어깨에서 겨드랑이 아래까지 U자
    isocut(bm, hole)
    if scoop: isocut(bm, lambda p, k=.05: (lambda u, v: min(u, v, j['neck'].y + .012 - p.y) - max(k - abs(u - v), 0) ** 2 / k * .25)(scoop[0] - abs(p.x), p.z - sh.z + scoop[1]))
    mainland(bm)
    n = j['neck']; bisect(bm, (0, n.y - .01, n.z - neck), Vector((0, -.55, 1))); push(bm, lambda v: gap * (1 if v.co.z < j['l-shoulder'].z - .05 else .70)); ring = min(loops_of(bm), key=lambda L: min(v.co.z for v in L)); cx = sum((v.co for v in ring), Vector()) / len(ring); hang(bm, ring, [hip - .05 * i for i in range(1, rows + 1)], lambda co, z: Vector((co.x, co.y, z)) + Vector((co.x - cx.x, co.y - cx.y, 0)).normalized() * flare)
    vl = new_obj('vest', bm); vh = cloth(vl, proxy(m, .005, extra=[lo]), frames=22, sub=1 if s.draft else 2, loose=.015, pin={v.index: 1 for v in vl.data.vertices if v.co.z > j['l-shoulder'].z + .02 - max(0, neck - .012) * 1.8}, bend=3, tens=14); settle(vl, vh); z1 = lo['belt'] + .02
    calm(vh, 8); over(s, [vh], [hi], .009, z1); calm(vh, 4); over(s, [vh], [hi], .007, z1, 1); settle_near(vl, vh)
    if bell: vl['hip'] = lo['hip']; robe(s, [vl, vh], min(v.co.z for v in vl.data.vertices), **bell)
    [slit(o, open_) for o in (vl, vh)] if open_ else 0; garment(s, 'vest', vl, vh, mat, panels(m), skirt=1.0); return vl, vh

def baldric(s, objs, mat, brass, side=1, width=.034, thick=.0065, top=None, end=None):
    """어깨에서 반대쪽 허리로 비스듬히 멘 가죽 끈"""
    m = s.m; j = m.j; S_ = Vector((-side * .072, 0, j['l-shoulder'].z + .045)); H = Vector((side * .150, 0, (end or j['spine-3'].z) + .01)); u = (H - S_).normalized(); v = Vector((0, 1, 0)); n = u.cross(v).normalized(); O = Vector((0, j['neck'].y + .01, 0)) + (S_ + H) / 2; T = [treeof(o) for o in objs]; N = 160; A = np.arange(N) * 2 * math.pi / N; D = [(u * math.cos(a) + v * math.sin(a)).normalized() for a in A]; R = np.array([max(around(T, O + n * q, d, .42) for q in (-width * .4, 0, width * .4)) for d in D]); c = math.cos(2 * math.pi / N)
    for _ in range(N * 4): a, b = np.roll(R, 1), np.roll(R, -1); R = np.maximum(R, 2 * a * b * c / np.maximum(a + b, 1e-6))      # 팽팽하게
    P = [O + d * float(r) for d, r in zip(D, R)]; Q = [n.cross(P[(i + 1) % N] - P[i - 1]).normalized() for i in range(N)]; Q = [q if q.dot(d) > 0 else -q for q, d in zip(Q, D)]; a, b = band('strap', P[::4], Q[::4], n, width, thick, 1), band('strap_hi', P, Q, n, width, thick); B.edge_attrs(b); s.add('strap', a, b, mat, dens=1.1, uv='smart')
    i = min(range(N), key=lambda i: (P[i] - Vector((-side * .035, P[i].y, j['l-shoulder'].z - .10))).length + (9 if D[i].y > 0 else 0)); q = Q[i]; M = Matrix((n, q.cross(n).normalized(), q)).transposed().to_euler(); t = torus('buckle', P[i] + q * (thick + .003), width * .62, .0042, tuple(M), 20, 8, True, (1.0, .82, 1)); s.add('buckle', t, subdivided(t, 1), brass, dens=1.3, uv='smart', rigid={'spine_03': 1})

def studs(s, objs, zs, brass, r=.0085, x=0.0):
    """앞섶 단추"""
    T = [treeof(o) for o in objs]; O = Vector((0, s.m.j['neck'].y, 0))
    for z in zs: h = around(T, O + Vector((x, 0, z)), Vector((0, -1, 0)), .3); q = torus('toggle', O + Vector((x, -h - .003, z)), r * .55, r * .52, (math.pi / 2, 0, 0), 14, 8); s.add('toggle', q, subdivided(q, 1), brass, dens=1, uv='smart', rigid={'spine_03': .6, 'spine_02': .4})

def bare(s, arms=0.0, density=(2.2, 1.0), chest=.07, vee=None, legs_=False):
    """맨살: 얼굴·목·손 (arms 1 = 팔뚝까지, 2 = 어깨까지, legs_ = 종아리)"""
    m = s.m; f = m.face; S = 1024 if s.draft else 2048; L = dict(s.look); tone = np.array(L['tone']); C = np.ones((S, S, 3), np.float32) * tone; x0, y0, x1, y1 = skin.HEAD; w = round((x1 - x0) * S); P, M = skin.raster(f.raw, w, skin.HEAD); im, _, M = toon.paint(f, w, L, P, M)
    # 앞머리·수염이 얼굴에 드리운 그늘 (늘 같은 자리: 만화 그림처럼)
    h = s.h0; k = np.isin(h['part'][h['tri'][:, 0]], (0, 4)); T = BVHTree.FromPolygons(h['v'].tolist(), h['tri'][k].tolist()); q = f.design(P); on = M & (q[..., 2] > 55) & (q[..., 1] > -95) & (np.abs(q[..., 0]) < 82); d = Vector((.06, .74, .67)).normalized(); X = q[on]; hit = np.fromiter((T.ray_cast(Vector(p) + d * 2.5, d, 46)[0] is not None for p in X.tolist()), float, len(X)); sh = np.zeros(M.shape); sh[on] = hit; g = np.where(M, 1.0, 0.0); sh = gaussian_filter(sh, 1.5) / np.maximum(gaussian_filter(g, 1.5), .2); lc = lin(im); im = toon.srgb(lc * (1 - .62 * np.clip(sh, 0, 1)[..., None] * (1 - np.array([.80, .56, .54])))); im = skin.dilate(im, M, 10); H = im.shape[0]; t = round((1 - y1) * S); C[t:t + H, S - w:S] = im[:S - t, :]
    o = np.zeros((S, S), np.float32); mats = [B.flesh(C, o, o + .6, S), B.flesh(C, o, o + .6, S)]; mats[0].albo = mats[0].alb; nz = m.j['neck'].z
    def isface(f, c): return all(m.dom[i] in ('head', 'neck_01') or (m.dom[i][:5] in ('spine', 'clavi') and m.v[i][2] > nz - chest and abs(m.v[i][0]) < .10) for i in f)
    def ishand(f, c): return any('hand' in m.dom[i] or m.dom[i].split('_')[0] in FINGERS for i in f) or (arms > 0 and (any('lowerarm' in m.dom[i] for i in f))) or (arms > 1 and any('upperarm' in m.dom[i] for i in f)) or (legs_ and any(m.dom[i][:4] == 'calf' for i in f))
    for nm, fn, dn, mt in (('head', isface, density[0], mats[0]), ('hands', ishand, density[1], mats[1])): bm = from_groups(m, nm, ('body',), fn); lo = new_obj(nm, bm); hi = subdivided(lo, 1); p = s.add(nm, lo, hi, mt, dens=dn, uv='keep'); p.cage = .003
    if vee: [within(o, m, *vee) for o in (s.parts[-2].lo, s.parts[-2].hi)]

def bracer(s, lo, mat, z0=.52, z1=.93, thick=.0055):
    """손목 가죽: 아래팔을 감싸는 도톰한 통"""
    m = s.m
    for sd in (1, -1):
        a, e, w = arm(m, sd); d = (w - e).normalized(); L = (w - e).length; T = m.bvh(('helper-tights', 'body')); u = d.cross(Vector((0, 0, 1))).normalized(); v = d.cross(u); N = 40; tl = [treeof(lo), T]
        def rr(t, i):
            c = e + d * L * t; q = u * math.cos(2 * math.pi * i / N) + v * math.sin(2 * math.pi * i / N); o = c + q * .10; best = .02
            for tr in tl:
                h = tr.ray_cast(o, -q, .10)
                if h[0]: best = max(best, .10 - h[3])
            return best
        G = np.array([[rr(z0 + (z1 - z0) * k / 8, i) for i in range(N)] for k in range(9)])
        for _ in range(4): G = np.maximum(G, (np.roll(G, 1, 1) + np.roll(G, -1, 1)) / 2)
        for _ in range(4): G = G * .5 + (np.roll(G, 1, 1) + np.roll(G, -1, 1)) * .25
        def f(x, y):
            t = -.05 + y * 1.10; k = min(7.999, max(0, t * 8)); k0 = int(k); i = (x % 1) * N; i0 = int(i) % N; g = i - int(i); r = (G[k0, i0] * (1 - g) + G[k0, (i0 + 1) % N] * g) * (1 - k + k0) + (G[k0 + 1, i0] * (1 - g) + G[k0 + 1, (i0 + 1) % N] * g) * (k - k0); e0 = min(1, max(0, t) / .05, max(0, 1 - t) / .05); an = 2 * math.pi * x; return e + d * L * (z0 + (z1 - z0) * min(1, max(0, t))) + (u * math.cos(an) + v * math.sin(an)) * (r + (thick * (.35 + .65 * e0) if 0 <= t <= 1 else -.001))
        a_, b_ = patch('bracer', f, 14, 8, True), patch('bracer_hi', f, 64, 40, True); B.edge_attrs(b_); s.add('bracer', a_, b_, mat, dens=1.0, uv='smart', rigid=f'lowerarm_{"l" if sd > 0 else "r"}')

def hipleather(s, objs, top, mat, length=.28):
    """광부 엉덩이 가죽(Arschleder): 허리띠 뒤에 매단 반달 가죽"""
    n = 15; rows = 12; bm = bmesh.new(); L = []
    for r in range(rows):
        t = r / (rows - 1); Q, N = ring_at(objs, top - length * t, 48, .5); w = 7.5 * math.sqrt(max(.05, 1 - (max(0, t - .35) / .72) ** 2)); row = []
        for i in range(n): a = 24 + (i / (n - 1) * 2 - 1) * w; k = int(a) % 48; f = a - int(a); p = Q[k].lerp(Q[(k + 1) % 48], f); o = N[k].lerp(N[(k + 1) % 48], f).normalized(); row.append(bm.verts.new(p + o * (.007 + .012 * t)))
        L.append(row)
    for A, C in zip(L, L[1:]):
        for i in range(n - 1): bm.faces.new((A[i], C[i], C[i + 1], A[i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); ap = new_obj('apron', bm)
    if sum(p.normal.y for p in ap.data.polygons) < 0: ap.data.flip_normals()
    garment(s, 'apron', ap, subdivided(ap, 3), mat, skirt=1.0)

def bigbelt(s, objs, z, mat, width=.046, thick=.008, brass=None, plate=(.052, .048), tail=True):
    P2, O2 = girdle(s, objs, z, 120, width * .5); P, O = P2[::3], O2[::3]; up = Vector((0, 0, 1)); wt = {'spine_01': .5, 'pelvis': .5}; lo, hi = band('belt', P, O, up, width, thick, 1), band('belt_hi', P2, O2, up, width, thick); B.edge_attrs(hi); s.add('belt', lo, hi, mat, dens=1.1, uv='smart', rigid=wt)
    if tail:      # 고리를 지나 늘어진 띠 끝
        i = 37; w = width * .42; pts = [P[i] + O[i] * (thick + .003) + Vector((-.006 * t, 0, -.165 * t)) + O[i] * .007 * math.sin(math.pi * min(1, t * 1.2)) for t in np.linspace(0, 1, 13).tolist()]; side = up.cross(O[i]).normalized()
        def f(u, v): t = v * 12; k = min(11, int(t)); q = pts[k].lerp(pts[k + 1], t - k); x = u * 2 - 1; return q + side * x * w * (1 if v < .93 else 1 - ((v - .93) / .07) ** 2 * .55 * abs(x)) + O[i] * .0035 * (1 - x ** 4)
        a, b = patch('tail', f, 3, 6), patch('tail_hi', f, 14, 60); B.edge_attrs(b); s.add('tail', a, b, mat, dens=1, uv='smart', skirt=1.0 if s.chains else None)
    if brass:      # 네모 버클: 두툼한 테와 가로쇠
        f = P[0] + Vector((0, -1, 0)) * (thick + .0045); q = torus('buckle', f, plate[1] * .52, .0052, (math.pi / 2, 0, 0), 24, 8, True, (plate[0] / plate[1], 1, 1)); s.add('buckle', q, subdivided(q, 1), brass, dens=1.3, uv='smart', rigid=wt); q = box('tongue', (.0065, .0055, plate[1] * .95), f + Vector((-.002, -.004, 0)), (0, math.pi / 2, 0), .0015, 2); s.add('tongue', q, subdivided(q, 1), brass, dens=1, uv='smart', rigid=wt)
    return P, O

def bag(s, P, O, i, mat, brass, size=(.115, .055, .115), drop=.045):
    """허리 주머니: 도톰한 몸 + 덮개 + 놋단추"""
    w = {'pelvis': 1}; p = P[i] + O[i] * (size[1] / 2 + .007) + Vector((0, 0, -drop)); a = math.atan2(O[i].x, -O[i].y); q = box('pouch', size, p, (0, 0, a), .022, 4, .80); h = subdivided(q, 1); B.edge_attrs(h); s.add('pouch', q, h, mat, dens=1, uv='smart', rigid=w); q = box('flap', (size[0] * 1.02, size[1] * .72, size[2] * .60), p + O[i] * size[1] * .24 + Vector((0, 0, size[2] * .22)), (0, 0, a), .016, 3, .88); h = subdivided(q, 1); B.edge_attrs(h); s.add('flap', q, h, mat, dens=1, uv='smart', rigid=w); t = torus('toggle', p + O[i] * (size[1] * .66) + Vector((0, 0, -size[2] * .03)), .009, .0045, (math.pi / 2, 0, a), 14, 6); s.add('toggle', t, subdivided(t, 1), brass, dens=1, uv='smart', rigid=w)

def robe(s, objs, hem, nf=9, amp=.016, gap=.016, flare=.045, seed=0, rows=(13, 56), up=.02):
    """긴 자락을 새로 짓는다: 골반에서 잘라 내고, 두 다리를 넉넉히 감싸며 아래로 벌어지는 종 모양에 굵은 주름 몇 개만 넣어 잇는다.
    (천 시뮬레이션의 긴 자락은 다리 사이로 접혀 들어가 찢어진 것처럼 보인다)"""
    m = s.m; z1 = objs[0]['hip'] + up; N = 240; A = np.arange(N) * 2 * math.pi / N; D = np.stack([np.sin(A), -np.cos(A)], 1); lim = min(.36, 2.05 * m.j['l-shoulder'].x); V = np.array(m.v[m.g['helper-tights']]); V = V[np.abs(V[:, 0]) < lim]; q = V[np.abs(V[:, 2] - z1) < .03]; c = np.array([0., (q[:, 1].min() + q[:, 1].max()) / 2]); zs = np.linspace(z1, hem, 36); H = []
    for z in zs:
        q = V[np.abs(V[:, 2] - z) < .03][:, :2] - c; h = (q @ D.T).max(0); w = np.arange(-50, 51); H.append(np.stack([np.roll(h, -k) / math.cos(2 * math.pi * k / N) for k in w]).min(0))      # 두 다리를 함께 감싼 볼록한 둘레
    H = np.maximum.accumulate(np.array(H), 0)
    for _ in range(60): H = H * .5 + (np.roll(H, 1, 1) + np.roll(H, -1, 1)) * .25
    for _ in range(10): H[1:-1] = H[1:-1] * .5 + (H[:-2] + H[2:]) * .25
    H = np.maximum.accumulate(H, 0); r = np.random.default_rng(s.seed + seed); ak = (np.arange(nf) + r.uniform(-.22, .22, nf)) * 2 * math.pi / nf + math.pi / nf; wk = r.uniform(.13, .20, nf); hk = r.uniform(.7, 1.15, nf); st = r.uniform(-.10, .16, nf); wrap = lambda a: (a + math.pi) % (2 * math.pi) - math.pi
    fold = lambda a, t: float((hk * np.exp(-(wrap(a - ak) / wk) ** 2) * np.clip((t - st) / (1 - st), 0, 1) ** .9).sum()) - .45 * t
    def R(a, t): u = a / (2 * math.pi) % 1 * N; i = int(u); f = u - i; v = t * (len(zs) - 1); j = min(int(v), len(zs) - 2); g = v - j; h = H[j:j + 2]; return float((h[:, i % N] * (1 - f) + h[:, (i + 1) % N] * f) @ [1 - g, g]) + gap + flare * t ** 1.25 + amp * fold(a, t)
    for o, n in zip(objs, rows):
        bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.verts.layers.int.get('mh') or bm.verts.layers.int.new('mh'); bisect(bm, (0, 0, z1), (0, 0, -1), [f for f in bm.faces if abs(f.calc_center_median().x) < lim and min(v.co.z for v in f.verts) < z1 + .05]); low = lambda: min(loops_of(bm), key=lambda L: sum(v.co.z for v in L) / len(L)); L = low()
        old = {v: v[lay] for v in L}
        if len(L) < 60: bmesh.ops.subdivide_edges(bm, edges=[bm.edges.get((L[i], L[(i + 1) % len(L)])) for i in range(len(L))], cuts=1); L = low()
        for i, v in enumerate(L):
            if v not in old: v[lay] = old.get(L[i - 1], old.get(L[(i + 1) % len(L)], -1))      # 사이에 낀 점은 이웃의 몸 번호를 받는다
        P = np.array([tuple(v.co) for v in L]); a0 = np.unwrap(np.arctan2(P[:, 0], -(P[:, 1] - c[1]))); r0 = np.hypot(P[:, 0], P[:, 1] - c[1]); sg = 1 if a0[-1] > a0[0] else -1; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[P, P[:1]], axis=0), axis=1))]; un = sg * 2 * math.pi * l[:-1] / l[-1]; un += (a0 - un).mean(); ring = L
        for k in range(1, n + 1):
            t = k / n; b = toon.sm(0, .30, t); e = toon.sm(0, .22, t); nr = []
            for i, v in enumerate(L): a = float(a0[i] + (un[i] - a0[i]) * b); q = r0[i] * (1 - e) + R(a, t) * e; w = bm.verts.new((c[0] + math.sin(a) * q, c[1] - math.cos(a) * q, z1 + (hem - z1) * t - .010 * t * fold(a, t))); w[lay] = v[lay]; nr.append(w)
            for i in range(len(L)): bm.faces.new((ring[i], nr[i], nr[(i + 1) % len(L)], ring[(i + 1) % len(L)]))
            ring = nr
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.update()

def top(s, col, length, amp=.45, calm_=14, bell=None, **k):
    """웃옷(튜닉·두루마기) → (성긴 것, 고운 것). 자락 뼈도 세운다"""
    lo, hi = tunic(s.m, col, length=length if bell is None else .10, sub=1 if s.draft else 2, **k); hem = min(v.co.z for v in lo.data.vertices)
    if bell is not None: hem = lo['hip'] - length; robe(s, [lo, hi], hem, **bell)
    lo['hem'] = hem; s.skirt_from([lo], lo['hip'] + .02, hem); return lo, hi
def trousers(s, mat, hem, bottom=.10, up=.20, loose=.012, puff=0.0):
    m = s.m; h = hose(m, bottom=bottom, top=hem + up, loose=loose, calf=.008); tuck(h, m, hem + .02, hem + up)
    if puff:      # 통 넓은 바지: 장화 목 위로 불룩하게 얹히고 굵은 주름이 잡힌다
        for v in h.data.vertices: q = 1 if v.co.x > 0 else -1; c = m.j['l-knee'].x * q; a = math.atan2(v.co.x - c, -(v.co.y - m.j['l-knee'].y)); z = v.co.z; k = float(toon.sm(.315, .375, z) * (1 - toon.sm(.50, .70, z))); v.co += v.normal * k * puff * (1 + .34 * math.sin(3 * a + 1.3 * q + z * 9) + .16 * math.sin(7 * a + 2 * q)) - Vector((0, 0, .012 * k))
        h.data.update()
    garment(s, 'hose', h, subdivided(h, 1 if s.draft else 2), mat, legs(m), dens=.7)
def shoes(s, mat, height=.30, cuff=.055): b = boots(s.m, height=height, cuff=cuff, thick=.011, sole=.020, heel=.014); garment(s, 'boots', b, subdivided(b, 1 if s.draft else 2), mat, legs(s.m), dens=.9)
def cape(s, lo, mat, length=.26, **k): hl, hh = hood(s.m, proxy(s.m, .005, extra=[lo]), 'cape', cape=length, sub=1 if s.draft else 2, only_cape=True, slack=.04, bend=1.6, **k); calm(hh, 10); garment(s, 'cape', hl, hh, mat, lambda c, n: int(c.y > .0), dens=.9)

# ───────── 옷차림 (마을 사람 열한 명은 kits.py)
def wander(s, R):
    """주인공: 미색 웃옷 위에 쪽빛 배자, 벽돌빛 두건, 어깨끈, 손목 가죽, 광부 엉덩이 가죽, 장화"""
    m = s.m; j = m.j; col = proxy(m, .005); lo, hi = top(s, col, .30, loose=.014, arms=.019, sleeve=.90, slack=.08, flare=.024); press(s, lo, hi, .70); hem = lo['hem']; bare(s)
    garment(s, 'tunic', lo, hi, dye(CREAM, INDIGO, .026, OCHRE, pat=.028, grad=(hem, hem + .45), seed=1), panels(m), skirt=1.0); trousers(s, dye((.40, .33, .27), seed=2, grad=(.2, .7)), hem, up=.33); shoes(s, hide((.44, .27, .16), seed=3, grad=(.0, .22))); brass = shine()
    vl, vh = waistcoat(s, lo, hi, dye(INDIGO, OCHRE, .013, (.98, .88, .62), seed=6, grad=(hem + .1, hem + .6), light=.6)); dark = hide((.34, .20, .12), seed=5, edge=.006); O_ = [hi, lo, vh, vl]; P, O = bigbelt(s, O_, lo['belt'], dark, brass=brass); bag(s, P, O, 9, hide((.50, .31, .18), seed=7), brass)
    baldric(s, O_, dark, brass, end=lo['belt']); hipleather(s, [vh, hi], lo['belt'] - .018, hide((.52, .33, .20), seed=9), .24); bracer(s, lo, hide((.42, .26, .15), seed=11)); mantle(s, O_, dye(BRICK, OCHRE, .012, (.98, .88, .62), seed=4, soft=.7), .045, flare=.024, amp=.012, nf=9, follow=.75); cowl(s, O_, dye(BRICK, seed=4, soft=.8, light=.6))

def grandpa(s, R):
    """마로: 청회색 두루마기, 이끼빛 어깨 덮개, 붉은 띠, 말아 올린 털모자"""
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = top(s, col, .62, rows=3, loose=.020, arms=.028, sleeve=.94, flare=.016, slack=.08, bell=dict(nf=9, amp=.036, flare=.055, seed=1)); press(s, lo, hi, .60); hem = lo['hem']; bare(s)
    garment(s, 'tunic', lo, hi, dye((.36, .47, .60), CREAM, .030, (.62, .34, .20), pat=.034, grad=(hem, hem + .60), seed=1), panels(m), skirt=1.0); trousers(s, dye((.36, .31, .27), seed=2), hem, up=.08, loose=.004); shoes(s, hide((.38, .25, .16), seed=3), .15, 0)
    sash = dye((.72, .27, .18), OCHRE, .004, lines=False, inset=.004, seed=6); bigbelt(s, [hi, lo], lo['belt'], sash, width=.062, thick=.011); mantle(s, [hi, lo], dye((.40, .50, .27), (.86, .78, .55), .018, (.30, .38, .19), seed=8, soft=.7), .125, gap=.013, flare=.030, amp=.013, open_=(.12, .44), low=.040, back=.05, cols=32, rows=8); felt(s, (.50, .33, .21))

def felt(s, color, gap=.019):
    """털모자: 도톰한 테를 말아 올렸고 꼭대기가 한쪽으로 주저앉았다"""
    m = s.m; P, C, _ = skull(m, 71, 91, 106, gap, 8, 28, 9)
    for i, r in enumerate(P): k = max(0, 1 - i / 6.5); P[i] = [p + Vector((.030 * k ** 2, .016 * k, .052 * k ** .85 - .018 * k ** 5)) for p in r]
    mt = dye(color, seed=8, soft=.8); o = shellmesh('hat', P); s.hatC = C; s.hatT = treeof(o); s.hatP = [Vector(p) for p in P[-1]]; garment(s, 'hat', o, subdivided(o, 1 if s.draft else 2), mt, lambda c, n: int(c.x > 0), dens=1.0, rigid='head'); a, b = rollrim(P, C, wide=.0135, tall=.0255, lift=.50, seed=s.seed); B.edge_attrs(b); s.add('hatrim', a, b, dye(tuple(x * .86 for x in color), seed=9, soft=.9), dens=1.0, uv='smart', rigid='head')

def scribe(s, R):
    """가람: 먹빛 두루마기에 금빛 단, 세운 깃이 달린 잿빛 어깨 덮개, 문서 가방"""
    m = s.m; j = m.j; col = proxy(m, .006); lo, hi = top(s, col, .66, rows=3, loose=.013, arms=.016, sleeve=.96, flare=.014, slack=.06, bell=dict(nf=8, amp=.034, flare=.060, seed=3)); press(s, lo, hi, .50); hem = lo['hem']; bare(s); gold = (.82, .64, .32); O_ = [hi, lo]
    garment(s, 'tunic', lo, hi, dye((.165, .175, .265), (.36, .12, .13), .026, gold, pat=.028, grad=(hem, hem + .55), seed=1, light=.6), panels(m), skirt=1.0); trousers(s, dye((.15, .15, .20), seed=2), hem, up=.08, loose=.005); shoes(s, hide((.20, .15, .15), stitch=None, seed=3), .15, 0); brass = shine((.84, .67, .34)); P, O = bigbelt(s, O_, lo['belt'], hide((.27, .13, .11), stitch=None, seed=5), width=.034, thick=.006, brass=brass, plate=(.040, .038)); bag(s, P, O, 31, hide((.42, .24, .15), seed=7), brass, (.17, .055, .13), .055)
    baldric(s, O_, hide((.27, .13, .11), stitch=None, seed=5), brass, side=-1, width=.022, thick=.005, end=lo['belt'] - .03); mantle(s, O_, dye((.27, .29, .38), gold, .012, (.98, .90, .66), seed=8, light=.6), .115, gap=.012, flare=.026, amp=.010, open_=(.13, .30), stand=.030, back=.05, cols=32, rows=8)

def laced(s, objs, V, mat, brass, n=4, out=.010, top=.88):
    """앞트임(V)을 가죽끈으로 엮는다: 양 섶의 쇠고리를 지그재그로 오가고 위에서 묶어 늘어뜨린다"""
    import kits; X, A, C = V; at = lambda S_, t, e=0: (X.x + (S_.x - X.x) * t + e * (1 if S_.x > X.x else -1), X.z + (S_.z - X.z) * t); T = [treeof(o) for o in objs]; q = [.10 + (top - .10) * k / (n - 1) for k in range(n)]
    for k in range(n - 1):
        for S0, S1, h in ((A, C, 0), (C, A, 1)): a, b = at(S0, q[k], out), at(S1, q[k + 1], out); kits.layon(s, objs, [('f', *a), ('f', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ('f', *b)], mat, .0072, .0042, 'gor', 12, 1, dens=.8, lift=.0022 + .0016 * h, smooth_=6)
    for S0 in (A, C):
        g = 1 if S0.x > X.x else -1; a = at(S0, q[-1], out); kits.layon(s, objs, [('f', *a), ('f', a[0] + g * .010, a[1] - .030), ('f', a[0] + g * .004, a[1] - .075), ('f', a[0] + g * .012, a[1] - .105)], mat, .0068, .0040, 'gor', 14, 1, dens=.8, lift=.0040, smooth_=6)
        for t in q: h = kits.spot(s, T, 'f', *at(S0, t, out)); o = torus('toggle', h + Vector((0, -.0022, 0)), .0072, .0024, (math.pi / 2, 0, 0), 12, 5); s.add('toggle', o, subdivided(o, 1), brass, dens=1, uv='smart', rigid={'spine_03': 1})
def ramie(s, R):
    """주인공이 지어 입은 은쐐기풀 튜닉: 앞트임을 가죽끈으로 엮고 단에 수를 놓은 넉넉한 웃옷, 걷어 올린 소매, 붉은 허리천 위에 가죽띠. 옷감의 빛깔은 게임에서 물든 만큼 입힌다(dye)"""
    import kits; m = s.m; j = m.j; col = proxy(m, .005); nz = j['neck'].z; V_ = Vector((0, 0, nz - .120)), Vector((.050, 0, nz + .030)), Vector((-.050, 0, nz + .030)); lo, hi = top(s, col, .215, loose=.022, arms=.032, sleeve=.34, slack=.09, flare=.012, rows=4, bell=dict(nf=9, amp=.016, gap=.015, flare=.054, seed=3, rows=(5, 30))); press(s, lo, hi, .62); hem = lo['hem']; bare(s, arms=1.0, chest=.17, vee=V_); [vcut(o, *V_, j['neck'].y + .004) for o in (lo, hi)]
    stitch = (.026, (.52, .40, .34), .030); cloth_ = gauze(1, hem=0, armpit=(j['l-shoulder'].x + .02, j['l-shoulder'].z - .11), band=stitch); garment(s, 'tunic', lo, hi, cloth_, panels(m), skirt=1.0); s.parts[-1].dye = 1; a, b = cuff(m, lo, .030, .0080, .010, 1 if s.draft else 2); garment(s, 'cuff', a, b, gauze(2, hem=.006), lambda c, n: 0 if n.z < 0 else 1, dens=1.0); s.parts[-1].dye = 1
    O_ = [hi, lo]; dark, brass = hide((.32, .20, .13), seed=5, edge=.005), shine(); trousers(s, dye((.45, .38, .32), seed=2, grad=(.2, .7)), hem, up=.33, loose=.012, puff=.022); s.pad = .012; shoes(s, hide((.44, .27, .16), seed=3, grad=(.0, .22)))
    red = dye((.66, .20, .16), OCHRE, .007, (.98, .88, .62), lines=False, inset=.004, seed=6); bigbelt(s, O_, lo['belt'], red, width=.082, thick=.009, tail=False); sash = s.parts[-1]; K = kits.spot(s, [treeof(sash.hi)], 'f', .070, lo['belt'] - .010); kits.ends(s, K, O_, red, ((.016, .22), (-.004, .28)), .050, 0.0, 'ends', 1.0); P, O = bigbelt(s, [sash.hi, *O_], lo['belt'], dark, width=.036, thick=.008, brass=brass, plate=(.046, .046)); bag(s, P, O, 9, hide((.50, .31, .18), seed=7), brass, (.096, .046, .098), .040)
    laced(s, O_, V_, hide((.36, .22, .14), seed=8, edge=.02), brass)

CAST = {
    'hero': dict(kit=wander, size=2048, body=dict(male=1, age=.44, asian=.55, weight=.46, muscle=.60, height=.56)),
    'hero_mosi': dict(kit=ramie, like='hero', size=2048, body=dict(male=1, age=.44, asian=.55, weight=.46, muscle=.60, height=.56)),
    'maro': dict(kit=grandpa, size=1536, body=dict(male=1, age=.72, asian=.5, weight=.66, muscle=.45, height=.34)),
    'garam': dict(kit=scribe, size=1536, body=dict(male=1, age=.50, asian=.5, weight=.40, muscle=.45, height=.70), cord=(.62, .20, .16)),
    'haemi': dict(kit='haemi', size=1536, out=.07, limbs=dict(wide=.98, arm=1.06, leg=1.0, hand=1.05, belly=.022), body=dict(male=0, age=.62, asian=.5, weight=1.0, muscle=.40, height=.49, cup=.6, firm=.5)),
    'nuri': dict(kit='nuri', size=1536, out=.15, limbs=dict(wide=.98, arm=1.02, leg=.98, belly=.085), body=dict(male=1, age=.62, asian=.5, weight=.98, muscle=.35, height=.42)),
    'beom': dict(kit='beom', size=1536, out=.05, limbs=dict(hand=1.16, arm=.88), body=dict(male=1, age=.80, asian=.5, weight=.40, muscle=.60, height=.52)),
    'dodam': dict(kit='dodam', size=1536, limbs=dict(wide=.95, arm=1.02, hand=1.12), body=dict(male=0, age=.46, asian=.5, weight=.52, muscle=.95, height=.67, cup=.40)),
    'hansol': dict(kit='hansol', size=1536, out=.08, limbs=dict(wide=1.04, arm=1.04, hand=1.22, foot=1.2, leg=1.02), body=dict(male=1, age=.52, asian=.5, weight=.74, muscle=1.0, height=.74)),
    'dolmi': dict(kit='dolmi', size=1536, out=.07, limbs=dict(wide=1.06, arm=1.14, hand=1.26, foot=1.2, leg=1.05, belly=.030), body=dict(male=1, age=.62, asian=.5, weight=.88, muscle=.95, height=.45)),
    'bori': dict(kit='bori', size=1536, limbs=dict(wide=.92, hand=1.14, foot=1.2, arm=.92), body=dict(male=.5, age=.205, asian=.5, weight=.5, muscle=.5, height=.44)),
    'f2': dict(kit='f2', size=1536, limbs=dict(wide=.92, hand=1.08, belly=.010), body=dict(male=0, age=.92, asian=.5, weight=.55, muscle=.35, height=.33, cup=.4, firm=.3)),
    'm1': dict(kit='m1', size=1536, out=.05, limbs=dict(wide=.96, hand=1.2, foot=1.22, arm=.84, leg=.90), body=dict(male=1, age=.45, asian=.5, weight=.30, muscle=.55, height=.65)),
    'f1': dict(kit='f1', size=1536, limbs=dict(wide=.86, arm=.84, hand=1.04, foot=1.02, leg=.90), body=dict(male=0, age=.44, asian=.5, weight=.38, muscle=.40, height=.60, cup=.4), cord=(.30, .48, .66)),
    'm2': dict(kit='m2', size=1536, out=.08, limbs=dict(wide=1.0, arm=.96), body=dict(male=1, age=.55, asian=.5, weight=.52, muscle=.75, height=.65)),
}
for k_, R_ in CAST.items():      # 옷만 갈아입은 같은 사람
    if 'like' in R_: faces.FACE[k_], locks.STYLE[k_] = faces.FACE[R_['like']], locks.STYLE[R_['like']]
def run(name, draft=False):
    t0 = time.time(); lap = lambda q: print(f'{name} {q}', round(time.time() - t0, 1), flush=True); R = CAST[name]; s = ToonPerson(name, R, draft); lap('얼굴'); import kits; kit = R['kit'] if callable(R['kit']) else getattr(kits, R['kit']); 0 if callable(R['kit']) else setattr(s, 'neckfit', 1); s.out = R.get('out', 0); kit(s, R); 0 if callable(R['kit']) else kits.tuckskin(s); wear.cull(s.parts, keep=('eyes', 'buckle', 'tongue', 'tail', 'cowl', 'bag', 'bracer', 'git', 'dongjeong', 'gor', *kits.KEEP), loose=('belt', 'tail', 'buckle', 'tongue', 'pouch', 'flap', 'toggle', 'strap', 'apron', 'git', 'dongjeong', 'gor', *kits.LOOSE)); lap('입힘'); size = R['size'] // (2 if draft else 1); s.rig(); s.assemble(size); lap('펴기'); s.bake(size); s.clean(); lap('굽기'); s.export(size, True); lap('끝')
