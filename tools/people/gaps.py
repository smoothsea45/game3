"""머리 사이 구멍 찾기: gaps.py [이름…]
정면과 좌우에서 나란한 광선을 쏘아, 머리털에 둘러싸인 작은 살·속머리 조각(게임에서는 살빛 점이나 틈으로 보인다)을 적는다.
GAPS=<그림.png>을 주면 무엇이 보이는지 빛깔로 그린다 (살 = 살구, 머리털 = 밤, 속머리 = 남보라, 모자·장신구 = 노랑). VROID가 있어야 한다. 눈은 셈에 없어 눈 자리가 비어 보인다."""
import os, sys, math, numpy as np
import cast, vroid
from heads import Hair, shape
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import label, binary_dilation
from PIL import Image

N, WIDE = 230, .30      # 한 변의 광선 수, 보는 폭(m)
COL = np.array([(250, 214, 190), (120, 60, 30), (40, 20, 60), (200, 170, 40), (90, 110, 120)], 'u1')
def look(sh, h, az, el=.12):
    """한 방향에서 처음 닿는 것: 0 살 · 1 머리털 · 2 속머리 · 3 모자·장신구 · -1 빔"""
    f = np.array([math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)]); r = np.array([math.cos(az), 0, -math.sin(az)]); u = np.cross(f, r); V, T, C, o = [], [], [], 0
    for q, c in [(sh[k], 0) for k in ('face', 'scalp', 'ear') if k in sh] + [(q, 3 if q.get('item') else 2 if q.get('c') == 'under' else 1) for q in h.S]: V.append(q['P']); T.append(q['T'] + o); C += [c] * len(q['T']); o += len(q['P'])
    t = BVHTree.FromPolygons([tuple(v) for v in np.concatenate(V)], [tuple(map(int, e)) for e in np.concatenate(T)]); I = np.full((N, N), -1)
    for j in range(N):
        for i in range(N):
            z = t.ray_cast(Vector(np.array([0, .085, 0]) + r * (i / N - .5) * WIDE + u * (.5 - j / N) * WIDE + f * .4), Vector(-f), 1.0)
            if z[0] is not None: I[j, i] = C[z[2]]
    return I
def holes(I):
    lb, m = label(np.isin(I, (0, 2))); out = []
    for k in range(1, m + 1):
        g = lb == k; e = binary_dilation(g, iterations=2) & ~g
        if 3 <= g.sum() <= 420 and np.mean(I[e] == 1) > .86: y, x = np.argwhere(g).mean(0); out.append((int(g.sum()), int(x), int(y), '살' if (I[g] == 0).mean() > .5 else '속머리'))
    return sorted(out, reverse=True)

if __name__ == '__main__':
    base, pic = {}, []
    for n in sys.argv[1:] or cast.CAST:
        R = cast.CAST[n]; b = base.get(R['sex']) or base.setdefault(R['sex'], vroid.Base(R['sex'])); sh = shape(b, R.get('F', {})); h = Hair(b, sum(map(ord, n)), sh); R['hair'](h, R); row = [look(sh, h, az) for az in (-.62, 0, .62)]
        for az, I in zip(('왼쪽', '정면', '오른쪽'), row): print(n, az, holes(I)[:6])
        pic.append(np.concatenate([COL[I] for I in row], 1))
    if os.environ.get('GAPS'): Image.fromarray(np.concatenate(pic, 0)).save(os.environ['GAPS'])
