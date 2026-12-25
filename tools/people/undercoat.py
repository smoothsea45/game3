"""머리털 밑바탕: python tools/people/undercoat.py [이름…]  → assets/people/<이름>_c.webp 에서 머리털·수염에 속속들이 덮인 살을 머리 빛으로 칠한다
  덩어리 머리는 다발 사이 틈으로 두피가 살빛 점으로 비친다. 만화풍 사람만 (굽기 끝에 build.py가 부른다)."""
import bpy, math, os, sys      # bpy를 먼저 불러야 mathutils가 있다
import numpy as np
from PIL import Image
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter, distance_transform_edt
import layers
NEAR, WIDE = .036, (36, 60)      # 머리털을 찾는 거리(m) · 살에서 사방으로 이만큼(도) 기울여 봐도 모두 막혀야 덮인 것

def uvs(blob, g): return np.frombuffer(bytes(blob[g['uv']:g['uv'] + g['n'] * 4]), '<u2').reshape(-1, 2) / 65535
def raster(uv, T, S, V=None):
    """그림 S×S의 점마다 덮은 삼각형이 있나, V가 있으면 그 점의 값도"""
    M = np.zeros((S, S), bool); A = None if V is None else np.zeros((S, S, V.shape[1]), np.float32); X, Y = uv[:, 0] * S - .5, (1 - uv[:, 1]) * S - .5
    for a, b, c in T.tolist():
        x, y = X[[a, b, c]], Y[[a, b, c]]; x0, x1, y0, y1 = max(0, math.floor(x.min())), min(S - 1, math.ceil(x.max())), max(0, math.floor(y.min())), min(S - 1, math.ceil(y.max())); d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(d) < 1e-9: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); u = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d; v = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d; w = 1 - u - v; k = (u > -.05) & (v > -.05) & (w > -.05)
        if not k.any(): continue
        M[gy[k], gx[k]] = True
        if V is not None: A[gy[k], gx[k]] = u[k][:, None] * V[a] + v[k][:, None] * V[b] + w[k][:, None] * V[c]
    return M, A
def cover(H, blob, S):
    """덮인 몫 S×S (0~1)과 밑바탕 빛깔(선형)"""
    G = {g['name']: g for g in H['meshes']}; h = G['hair']; hP, _, hT = layers.mesh(H, blob, h); tree = BVHTree.FromPolygons([tuple(p) for p in hP], [tuple(t) for t in hT.tolist()], all_triangles=True); g = G['head']; P, N, T = layers.mesh(H, blob, g); s = S // 2
    M, A = raster(uvs(blob, g), T, s, np.concatenate([P, N], 1)); X, n = A[M][:, :3], A[M][:, 3:]; n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6); a = np.cross(n, np.where(np.abs(n[:, 1:2]) < .8, [[0, 1., 0]], [[0, 0, 1.]])); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(n, a)
    D = np.stack([n] + [n * math.cos(e) + (a * math.cos(w) + b * math.sin(w)) * math.sin(e) for e in map(math.radians, WIDE) for w in np.arange(6) * math.pi / 3 + e], 1).tolist(); hit = np.fromiter((all(tree.ray_cast(Vector(p), Vector(d), NEAR)[0] is not None for d in L) for p, L in zip(X.tolist(), D)), float, len(X))
    C = np.zeros((s, s)); C[M] = hit; d, i = distance_transform_edt(~M, return_indices=True); C = np.where(d < 4, C[i[0], i[1]], 0); C = np.where(d < 4, gaussian_filter(C, .9), 0); C = np.asarray(Image.fromarray((C * 255).astype('u1')).resize((S, S), Image.BILINEAR)) / 255.
    other = np.zeros((S, S), bool)
    for q in ('body',): other |= raster(uvs(blob, G[q]), layers.mesh(H, blob, G[q])[2], S)[0]
    col = np.frombuffer(bytes(blob[h['col']:h['col'] + h['n'] * 3]), np.uint8).reshape(-1, 3) / 255.; return np.where(other, 0, C), np.median(col, 0) ** 2 * .60, float(hit.mean())
def add(path, im=None, q=84):
    H, blob = layers.read(path)
    if H.get('style') != 'toon' or not any(g['name'] == 'hair' for g in H['meshes']): return None
    f = path[:-4] + '_c.webp'; A = np.asarray(Image.open(f).convert('RGB') if im is None else Image.fromarray(im)); C, hue, share = cover(H, blob, A.shape[0]); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); B = lin(A / 255.); B = B + (hue - B) * C[..., None]; B = np.where(B <= .0031308, B * 12.92, 1.055 * np.maximum(B, 1e-9) ** (1 / 2.4) - .055)
    Image.fromarray((np.clip(B, 0, 1) * 255 + .5).astype('u1')).save(f, quality=q, method=6); return round(share, 3), (np.maximum(hue, 0) ** (1 / 2.2)).round(2).tolist()

if __name__ == '__main__':
    D = os.environ.get('OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/people'))
    for f in sys.argv[1:] or sorted(x[:-4] for x in os.listdir(D) if x.endswith('.bin') and x != 'moves.bin'): p = os.path.join(D, f); a = os.path.getsize(p + '_c.webp'); print(f, add(p + '.bin'), a, '→', os.path.getsize(p + '_c.webp'), flush=True)
