"""동작 옮기기: Quaternius Universal Animation Library 1·2 (CC0) → 우리 뼈대용 동작 묶음 assets/people/moves.{json,bin}
모든 뼈의 쉬는 자세 회전을 단위로 맞춘 '공통 자세' 기준 지역 회전만 남긴다 (사람마다 다른 팔·다리 방향은 모델 쪽 뼈 rest 회전으로 푼다).
python moves.py <ual1.glb> <ual2.glb> <나갈 폴더>"""
import sys, json, struct, os
import numpy as np

BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [f'{b}_{s}' for s in 'lr' for b in ('clavicle', 'upperarm', 'lowerarm', 'hand')] + \
        [f'{f}_0{k}_{s}' for s in 'lr' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for k in (1, 2, 3)] + [f'{b}_{s}' for s in 'lr' for b in ('thigh', 'calf', 'foot', 'ball')]
PARENT = {'pelvis': None, 'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'head': 'neck_01'}
for s in 'lr':
    PARENT.update({f'clavicle_{s}': 'spine_03', f'upperarm_{s}': f'clavicle_{s}', f'lowerarm_{s}': f'upperarm_{s}', f'hand_{s}': f'lowerarm_{s}', f'thigh_{s}': 'pelvis', f'calf_{s}': f'thigh_{s}', f'foot_{s}': f'calf_{s}', f'ball_{s}': f'foot_{s}'})
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        for k in (1, 2, 3): PARENT[f'{f}_0{k}_{s}'] = f'hand_{s}' if k == 1 else f'{f}_0{k - 1}_{s}'

def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qinv(q): return q * np.array([-1, -1, -1, 1.])
def qrot(q, v): qv = np.concatenate([v, np.zeros(v.shape[:-1] + (1,))], -1); return qmul(qmul(q, qv), qinv(q))[..., :3]
def qnorm(q): return q / np.linalg.norm(q, axis=-1, keepdims=True)

def alias(n):
    """UAL1(DEF-…) 이름 → 언리얼식 이름"""
    m = {'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02', 'DEF-spine.003': 'spine_03', 'DEF-neck': 'neck_01', 'DEF-head': 'head', 'Head': 'head'}
    if n in m: return m[n]
    if n.startswith('DEF-'):
        b, s = n[4:].rsplit('.', 1); s = s.lower(); t = {'shoulder': 'clavicle', 'upper_arm': 'upperarm', 'forearm': 'lowerarm', 'hand': 'hand', 'thigh': 'thigh', 'shin': 'calf', 'foot': 'foot', 'toe': 'ball'}
        if b in t: return f'{t[b]}_{s}'
        f, k = b.split('.'); return f"{f.replace('f_', '')}_{k}_{s}"
    return n

class Glb:
    def __init__(s, p):
        b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20 + n]); s.b = b[20 + n + 8:]
        s.nodes = s.j['nodes']; s.name = [alias(x.get('name', '')) for x in s.nodes]; s.par = [None] * len(s.nodes)
        for i, x in enumerate(s.nodes):
            for c in x.get('children', []): s.par[c] = i
        s.idx = {n: i for i, n in enumerate(s.name)}
        # 바인드 자세(역바인드 행렬)에서 쉬는 자세
        sk = s.j['skins'][0]; M = s.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); s.bind = {s.name[k]: np.linalg.inv(m) for k, m in zip(sk['joints'], M)}
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); t = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        return np.frombuffer(s.b, t, a['count'] * n, o).reshape(-1, n).astype(float)
    def clip(s, name, fps=30):
        a = next(x for x in s.j['animations'] if x['name'] == name); T = max(s.j['accessors'][q['input']]['max'][0] for q in a['samplers']); n = max(2, round(T * fps) + 1); t = np.linspace(0, T, n); L = {}
        for c in a['channels']:
            q = a['samplers'][c['sampler']]; ti = s.acc(q['input'])[:, 0]; v = s.acc(q['output']); p = c['target']['path']; k = np.clip(np.searchsorted(ti, t, 'right') - 1, 0, max(0, len(ti) - 2))
            if len(ti) == 1: r = np.repeat(v[:1], n, 0)
            else:
                f = np.clip((t - ti[k]) / np.maximum(ti[k + 1] - ti[k], 1e-9), 0, 1)[:, None]; A, B = v[k], v[k + 1]
                if p == 'rotation': B = np.where((A * B).sum(1, keepdims=True) < 0, -B, B)
                r = A + (B - A) * f
                if p == 'rotation': r = qnorm(r)
            L[(c['target']['node'], p)] = r
        W = {}
        def world(i):
            if i in W: return W[i]
            x = s.nodes[i]; r = L.get((i, 'rotation'), np.repeat([x.get('rotation', [0, 0, 0, 1])], n, 0)).astype(float); p = L.get((i, 'translation'), np.repeat([x.get('translation', [0, 0, 0])], n, 0)).astype(float); sc = np.array(x.get('scale', [1, 1, 1]), float)
            if s.par[i] is None: W[i] = (r, p, sc)
            else: R, P, S = world(s.par[i]); W[i] = (qmul(R, r), P + qrot(R, p * S), S * sc)
            return W[i]
        return {b: world(s.idx[b]) for b in BONES}, n, T

def mat2q(M):
    from math import sqrt
    M = M / np.linalg.norm(M, axis=0); t = np.trace(M)
    if t > 0: s = sqrt(t + 1) * 2; q = [(M[2, 1] - M[1, 2]) / s, (M[0, 2] - M[2, 0]) / s, (M[1, 0] - M[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(M))); j, k = (i + 1) % 3, (i + 2) % 3; s = sqrt(1 + M[i, i] - M[j, j] - M[k, k]) * 2; q = [0, 0, 0, 0]; q[i] = s / 4; q[j] = (M[j, i] + M[i, j]) / s; q[k] = (M[k, i] + M[i, k]) / s; q[3] = (M[k, j] - M[j, k]) / s
    return qnorm(np.array(q, float))

def rest(g):
    """바인드 자세: 뼈마다 (세계 회전, 자리)"""
    return {b: (mat2q(g.bind[b][:3, :3]), g.bind[b][:3, 3]) for b in BONES}

def canon(g, name):
    """공통 자세 기준 지역 회전 [프레임, 뼈, 4]와 골반 자리(골반 높이 = 1)"""
    W, n, T = g.clip(name); R = rest(g); D = {b: qmul(W[b][0], np.repeat([qinv(R[b][0])], n, 0)) for b in BONES}
    Q = np.stack([D[b] if PARENT[b] is None else qmul(qinv(D[PARENT[b]]), D[b]) for b in BONES], 1)
    for i in range(1, n): f = (Q[i] * Q[i - 1]).sum(-1) < 0; Q[i][f] *= -1
    P = (W['pelvis'][1] - R['pelvis'][1]) / R['pelvis'][1][1]; return Q, P, T

if __name__ == '__main__':
    g1, g2 = Glb(sys.argv[1]), Glb(sys.argv[2]); out = sys.argv[3]
    for g in (g1, g2):
        R = rest(g); print('rest', {b: R[b][1].round(3).tolist() for b in ('pelvis', 'head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'middle_01_l', 'thumb_01_l', 'thigh_l', 'calf_l', 'foot_l', 'ball_l')})
    a, b = rest(g1), rest(g2); print('두 묶음의 쉬는 자리 차이', max(np.abs(a[k][1] - b[k][1]).max() for k in BONES).round(4))
    CLIPS = [(g1, 'idle', 'Idle_Loop', 1), (g1, 'walk', 'Walk_Loop', 1), (g1, 'stroll', 'Walk_Formal_Loop', 1), (g1, 'jog', 'Jog_Fwd_Loop', 1), (g1, 'sprint', 'Sprint_Loop', 1), (g1, 'talk', 'Idle_Talking_Loop', 1), (g1, 'torch', 'Idle_Torch_Loop', 1),
             (g1, 'kneel', 'Fixing_Kneeling', 0), (g1, 'use', 'Interact', 0), (g1, 'pick', 'PickUp_Table', 0), (g1, 'push', 'Push_Loop', 1), (g1, 'sitdown', 'Sitting_Enter', 0), (g1, 'sit', 'Sitting_Idle_Loop', 1), (g1, 'sittalk', 'Sitting_Talking_Loop', 1), (g1, 'situp', 'Sitting_Exit', 0),
             (g1, 'crouchwalk', 'Crouch_Fwd_Loop', 1), (g1, 'crouch', 'Crouch_Idle_Loop', 1), (g1, 'hit', 'Hit_Chest', 0), (g1, 'dance', 'Dance_Loop', 1),
             (g2, 'arms', 'Idle_FoldArms_Loop', 1), (g2, 'lantern', 'Idle_Lantern_Loop', 1), (g2, 'no', 'Idle_No_Loop', 0), (g2, 'yes', 'Yes', 0), (g2, 'rail', 'Idle_Rail_Loop', 1), (g2, 'eat', 'Consume', 0), (g2, 'harvest', 'Farm_Harvest', 1), (g2, 'plant', 'Farm_PlantSeed', 0), (g2, 'water', 'Farm_Watering', 1),
             (g2, 'open', 'Chest_Open', 0), (g2, 'knock', 'Hit_Knockback', 0), (g2, 'wake', 'LayToIdle', 0), (g2, 'chop', 'TreeChopping_Loop', 1), (g2, 'carry', 'Walk_Carry_Loop', 1)]
    head = {'bones': BONES, 'parent': [PARENT[b] and BONES.index(PARENT[b]) for b in BONES], 'fps': 30, 'clips': {}}; blob = b''
    R = rest(g2); H = R['pelvis'][1][1]; head['rest'] = {b: (R[b][1] / H).round(5).tolist() for b in BONES}
    for g, k, n, loop in CLIPS:
        Q, P, T = canon(g, n); m = len(Q)
        # 거의 안 움직이는 뼈는 한 장만
        still = [bool(np.abs(Q[:, i] - Q[0, i]).max() < 0.004) for i in range(len(BONES))]
        q = np.clip(np.round(Q * 32767), -32767, 32767).astype('<i2'); p = np.clip(np.round(P * 16384), -32767, 32767).astype('<i2')
        head['clips'][k] = {'n': m, 'T': round(T, 4), 'loop': loop, 'at': len(blob), 'still': ''.join('1' if x else '0' for x in still)}
        blob += p.tobytes() + b''.join(q[:1, i].tobytes() if still[i] else q[:, i].tobytes() for i in range(len(BONES)))
        if len(blob) % 4: blob += b'\0' * (4 - len(blob) % 4)
    os.makedirs(out, exist_ok=True); open(f'{out}/moves.json', 'w').write(json.dumps(head, separators=(',', ':'))); open(f'{out}/moves.bin', 'wb').write(__import__('gzip').compress(blob, 9, mtime=0)); print(len(CLIPS), '동작', len(blob) // 1024, 'KB')
