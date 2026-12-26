"""VRoid(픽시브 VRoid 프로젝트, CC0) 머리 읽기: 얼굴·귀·목·머리통·눈·눈썹 그물과 표정, 머리털 다발.
  원본(.vrm)은 저장소에 넣지 않는다: https://opengameart.org/content/vroid-studio-cc0-models 를 풀어 VROID 환경변수로 그 자리를 알려 준다.
  자리는 머리뼈 관절을 0으로 둔 미터, +z가 얼굴 앞(원본은 -z)."""
import io, json, os, struct
import numpy as np

DIR = os.environ.get('VROID', 'vroid')
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

class Vrm:
    """VRM 0.x(= glTF 한 덩어리)를 numpy로"""
    def __init__(s, name):
        b = open(os.path.join(DIR, name + '.vrm'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.J = json.loads(b[20:20 + n]); o = 20 + n; m = struct.unpack('<I', b[o:o + 4])[0]; s.b = b[o + 8:o + 8 + m]; s.nodes = s.J['nodes']; s.par = {c: i for i, q in enumerate(s.nodes) for c in q.get('children', [])}
    def acc(s, i):
        a = s.J['accessors'][i]; c = NC[a['type']]; d = np.dtype(CT[a['componentType']])
        if 'bufferView' in a: v = s.J['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or d.itemsize * c; q = np.frombuffer(s.b, np.uint8, count=st * (a['count'] - 1) + d.itemsize * c, offset=o); q = np.lib.stride_tricks.as_strided(q, (a['count'], d.itemsize * c), (st, 1)).copy().view(d).reshape(a['count'], c)
        else: q = np.zeros((a['count'], c), d)
        if 'sparse' in a: sp = a['sparse']; I, V = sp['indices'], sp['values']; vi, vv = s.J['bufferViews'][I['bufferView']], s.J['bufferViews'][V['bufferView']]; ii = np.frombuffer(s.b, CT[I['componentType']], sp['count'], vi.get('byteOffset', 0) + I.get('byteOffset', 0)); q[ii] = np.frombuffer(s.b, d, sp['count'] * c, vv.get('byteOffset', 0) + V.get('byteOffset', 0)).reshape(-1, c)
        return q
    def world(s, i):
        M = np.eye(4)
        while i is not None: q = s.nodes[i]; t = np.eye(4); t[:3, 3] = q.get('translation', (0, 0, 0)); x, y, z, w = q.get('rotation', (0, 0, 0, 1)); R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]); t[:3, :3] = R * np.array(q.get('scale', (1, 1, 1))); M = t @ M; i = s.par.get(i)
        return M
    def joint(s, name): return s.world(next(i for i, q in enumerate(s.nodes) if q.get('name') == name))[:3, 3]
    def mesh(s, name):
        m = next(x for x in s.J['meshes'] if x['name'].startswith(name)); out = []
        for p in m['primitives']: A = p['attributes']; out.append(dict(mat=s.J['materials'][p['material']]['name'], m=p['material'], P=s.acc(A['POSITION']).astype(float), N=s.acc(A['NORMAL']).astype(float), uv=s.acc(A['TEXCOORD_0']).astype(float), T=s.acc(p['indices']).reshape(-1, 3).astype(int), names=(p.get('extras') or m.get('extras') or {}).get('targetNames') or [], tg=p.get('targets', [])))
        return out
    def image(s, m):
        """재질 m의 그림 (RGBA 0~1)"""
        from PIL import Image
        t = s.J['materials'][m]['pbrMetallicRoughness']['baseColorTexture']['index']; v = s.J['bufferViews'][s.J['images'][s.J['textures'][t]['source']]['bufferView']]; o = v.get('byteOffset', 0); return np.asarray(Image.open(io.BytesIO(s.b[o:o + v['byteLength']])).convert('RGBA'), float) / 255

FLIP = np.array([-1., 1, -1])
# 쓰는 표정: 우리 이름 → VRoid 표정 섞기
MORPH = {
    'blink': {'EYE_Close': 1}, 'joy': {'EYE_Joy': 1}, 'soft': {'EYE_Sorrow': 1}, 'wide': {'EYE_Surprised': .7},
    'open': {'MTH_A': 1}, 'ee': {'MTH_E': 1}, 'ooh': {'MTH_U': .6, 'MTH_O': .4}, 'smile': {'MTH_Fun': 1}, 'grin': {'MTH_Joy': 1}, 'down': {'MTH_Sorrow': 1},
    'brow': {'BRW_Surprised': 1}, 'frown': {'BRW_Angry': 1}, 'worry': {'BRW_Sorrow': 1},
}
KEY = (('FaceMouth', 'mouth'), ('EyeWhite', 'white'), ('Eyeline', 'line'), ('Eyelash', 'lash'), ('FaceBrow', 'brow'), ('EyeIris', 'iris'), ('EyeHighlight', 'shine'), ('EyeExtra', None))

def used(q, morph=None):
    """그물 하나에서 쓰는 꼭짓점만 추린다"""
    u = np.unique(q['T']); m = np.full(len(q['P']), -1); m[u] = np.arange(len(u)); return dict(P=q['P'][u], N=q['N'][u], uv=q['uv'][u], T=m[q['T']], M={k: d[u] for k, d in (morph or {}).items()}, m=q['m'], mat=q['mat'])

class Base:
    """밑바탕 머리 (sex: 'm' | 'f'). s.parts[이름] = {P, N, uv, T, M}; 살갗은 face·ear·neck·scalp"""
    def __init__(s, sex):
        s.sex = sex; v = s.v = Vrm({'m': 'Base_Male', 'f': 'Base_Female'}[sex]); s.J = h = v.joint('J_Bip_C_Head'); s.O = O = np.array([h[0], h[1], h[2]]); F = v.mesh('Face'); B = v.mesh('Body'); nm = [n.split('_Fcl_')[-1] for n in F[0]['names']]; put = lambda P: (P - O) * FLIP; s.parts = {}
        def morphs(q): return {k: sum(v.acc(q['tg'][nm.index(a)]['POSITION']).astype(float) * w for a, w in mix.items() if a in nm) * FLIP + 0. for k, mix in MORPH.items()}
        skins = iter(('face', 'ear'))
        for q in F:
            k = next((b for a, b in KEY if a in q['mat']), 'skin')
            if k is None: continue
            p = used(q, morphs(q)); s.parts[next(skins) if k == 'skin' else k] = p
        sk = [q for q in B if 'Body_00_SKIN' in q['mat']]; s.parts['neck'] = used(sk[0]); s.parts['scalp'] = used(sk[3])
        for p in s.parts.values(): p['P'] = put(p['P']); p['N'] = p['N'] * FLIP; p['M'] = {k: p['M'][k] if k in p['M'] else np.zeros_like(p['P']) for k in MORPH}
        s.eye = {sd: s.parts['iris']['P'][s.parts['iris']['P'][:, 0] * g > 0].mean(0) for sd, g in (('l', 1), ('r', -1))}      # +x = 왼쪽 눈
    def tex(s, part): return s.v.image(s.parts[part]['m'])

def strands(name, like=None):
    """머리털 다발 [{P, N, uv, T}] (머리뼈 관절이 0). like = 이 밑바탕(Base)의 머리통에 맞춰 크기를 고른다"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    v = Vrm(name); O = v.joint('J_Bip_C_Head'); out = []; k = 1.0
    if like is not None: top = lambda w: max(q['P'][np.unique(q['T'])][:, 1].max() for q in w.mesh('Body') if 'Body_00_SKIN' in q['mat']); k = (top(like.v) - like.O[1]) / (top(v) - O[1])
    for m in (x['name'] for x in v.J['meshes'] if 'Hair' in x['name']):
        for mi, q in enumerate(v.mesh(m)):
            u, inv = np.unique(np.round(q['P'], 5), axis=0, return_inverse=True); inv = inv.reshape(-1); a = inv[q['T']]; g = coo_matrix((np.ones(len(a) * 2), (np.r_[a[:, 0], a[:, 1]], np.r_[a[:, 1], a[:, 2]])), (len(u),) * 2); L = connected_components(g, directed=False)[1][inv]
            for c in np.unique(L[np.unique(q['T'])]): t = q['T'][L[q['T'][:, 0]] == c]; ids = np.unique(t); w = np.full(len(q['P']), -1); w[ids] = np.arange(len(ids)); out.append(dict(P=(q['P'][ids] - O) * FLIP * k, N=q['N'][ids] * FLIP, uv=q['uv'][ids], T=w[t], mi=mi, src=name))
    return out
