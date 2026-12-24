# leaf_tex.py: 참나무 잎가지 그림 굽기 (블렌더 bpy). 잎 하나하나를 만들어 잔가지에 달고 위에서 찍는다 → assets/tex/fol_oak.webp (2×2칸, 칸마다 다른 가지)
#   python tools/leaf_tex.py [출력.webp] [한 칸 크기=512]
import bpy, math, random, sys, os, tempfile
import numpy as np
from mathutils import Vector, Matrix
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'assets', 'tex', 'fol_oak.webp')
S = int(sys.argv[2]) if len(sys.argv) > 2 else 512

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = False; sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = S * 2; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.85
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 1.5; l.angle = 0.6; o = bpy.data.objects.new('sun', l); o.rotation_euler = (math.radians(-38), math.radians(12), 0); sc.collection.objects.link(o)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1.0; co = bpy.data.objects.new('c', c); co.location = (0.5, 0.5, 3); sc.collection.objects.link(co); sc.camera = co
    return sc

def mat(name, rough=0.6):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'C'
    nt.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    if 'Specular IOR Level' in b.inputs: b.inputs['Specular IOR Level'].default_value = 0.15
    return m

LV = 15
def leaf(P, F, C, base, d, up, L, col, r):
    # 물결 가장자리(참나무): 잎자루 → 끝. 가운데 맥을 따라 접히고 끝이 처진다
    d = d.normalized(); side = d.cross(up).normalized(); nz = side.cross(d).normalized(); w0 = 0.25 + r.random() * 0.05; ph = r.random() * 6; fold = 0.25 + r.random() * 0.35; dr = 0.15 + r.random() * 0.4; i0 = len(P); lob = 3.6 + r.random() * 0.8
    for k in range(LV + 1):
        t = k / LV; u = max(0.0, (t - 0.10) / 0.90); w = w0 * (math.sin(math.pi * u ** 0.78) ** 0.62 if 0 < u < 1 else 0.0) * (0.80 + 0.24 * math.sin(u * lob * 6.283 + ph * 0.1 - 1.2)) if u > 0 else 0.012
        if t < 0.10: w = 0.012
        c = base + d * (L * t) - nz * (dr * L * t * t)
        for s in (-1, 0, 1):
            P.append(c + side * (s * w * L) + nz * (abs(s) * fold * w * L)); k2 = 0.80 if s == 0 else (1.0 + 0.10 * u); C.append((col[0] * (1.18 if s == 0 else k2), col[1] * (1.10 if s == 0 else k2), col[2] * (1.25 if s == 0 else k2), 1))
    for k in range(LV):
        a = i0 + k * 3
        F.append((a, a + 1, a + 4, a + 3)); F.append((a + 1, a + 2, a + 5, a + 4))

def twig(P, F, C, a, b, r0, r1, col):
    d = (b - a).normalized(); s = d.cross(Vector((0, 0, 1))); s = s.normalized() if s.length > 1e-4 else Vector((1, 0, 0)); n = s.cross(d); i0 = len(P)
    for (p, r) in ((a, r0), (b, r1)):
        for q in range(5): g = q / 5 * 6.283; P.append(p + (s * math.cos(g) + n * math.sin(g)) * r); C.append((*col, 1))
    for q in range(5): F.append((i0 + q, i0 + (q + 1) % 5, i0 + 5 + (q + 1) % 5, i0 + 5 + q))

def lin(c): return tuple((v / 255 / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in c)
GREEN = [(92, 116, 46), (80, 106, 42), (104, 126, 52), (70, 94, 40), (118, 134, 58), (88, 110, 50)]
BARK = lin((92, 76, 58))

def spray(seed, kind):
    r = random.Random(seed); P, F, C = [], [], []; Pt, Ft, Ct = [], [], []
    def rnd(a, b): return a + (b - a) * r.random()
    def lv(p, d, k=1.0):
        c = lin(r.choice(GREEN)); j = rnd(0.78, 1.18); g = rnd(-0.05, 0.05); L = rnd(0.078, 0.112) * k
        up = Vector((rnd(-0.6, 0.6), rnd(-0.35, 0.75), 1.0)); leaf(P, F, C, p, d, up, L, (c[0] * j * (1 + g), c[1] * j, c[2] * j * (1 - g)), r)
    def tuft(p, d, n, k=1.0):      # 참나무는 잔가지 끝에 잎이 모여 난다
        a0 = math.atan2(d.y, d.x)
        for i in range(n):
            a = a0 + (i / max(1, n - 1) - 0.5) * rnd(3.4, 4.6) + rnd(-0.25, 0.25); q = Vector((math.cos(a), math.sin(a), rnd(-0.35, 0.55))); lv(p + Vector((rnd(-0.012, 0.012), rnd(-0.012, 0.012), rnd(-0.02, 0.03))), q, k)
    def branch(a, ang, L, r0, depth, z):
        n = max(2, int(L / 0.075)); p = a; g = ang
        for i in range(n):
            g += rnd(-0.16, 0.16) + (math.pi / 2 - g) * 0.03; q = p + Vector((math.cos(g), math.sin(g), rnd(-0.12, 0.12))) * (L / n); t = i / n
            u, v = (q.x - 0.5) / 0.365, (q.y - 0.49) / 0.385; th = math.atan2(v, u)      # 둘레가 들쭉날쭉한 둥근 꼴 안에서 자란다 (칸 밖으로 잘리지 않게)
            if q.y > 0.2 and u * u + v * v > 0.86 + 0.14 * math.sin(3 * th + seed) + 0.10 * math.sin(5 * th + seed * 2) or not (0.12 < q.x < 0.88 and 0.0 <= q.y < 0.88): break
            twig(Pt, Ft, Ct, p, q, r0 * (1 - 0.75 * t), r0 * (1 - 0.75 * (i + 1) / n), BARK)
            if depth > 0 and i > 0 or depth == 1 and L < 0.3:
                s = 1 if (i % 2) else -1; branch(q, g + s * rnd(0.55, 1.05), L * rnd(0.42, 0.62) * (1 - 0.35 * t), r0 * 0.55, depth - 1, z)
            if depth < 2:
                for s in (-1, 1):
                    if r.random() < 0.62: lv(q, Vector((math.cos(g + s * rnd(0.6, 1.2)), math.sin(g + s * rnd(0.6, 1.2)), rnd(-0.2, 0.5))))
            p = q
        tuft(p, Vector((math.cos(g), math.sin(g), 0)), r.randint(6, 9) if depth < 2 else 8)
    if kind == 0:      # 아래에서 위로 뻗는 가지
        branch(Vector((0.5, 0.0, 0)), math.pi / 2 + rnd(-0.12, 0.12), 0.80, 0.0085, 2, 0)
    else:      # 부채처럼 벌어진 끝가지
        for i in range(5): branch(Vector((0.5, 0.06, rnd(-0.04, 0.04))), math.pi / 2 + (i - 2) * 0.42 + rnd(-0.12, 0.12), rnd(0.52, 0.80) * (1 - 0.10 * abs(i - 2)), 0.006, 1, 0)
    for nm, (p, f, c) in {'leaf': (P, F, C), 'twig': (Pt, Ft, Ct)}.items():
        me = bpy.data.meshes.new(nm); me.from_pydata([tuple(v) for v in p], [], f); me.update(); ca = me.color_attributes.new('C', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.array(c, dtype=np.float32).ravel()); me.materials.append(mat(nm)); o = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(o)
        for q in me.polygons: q.use_smooth = True
    return len(F)

def bleed(im):      # 비치는 곳에 둘레 잎빛을 번지게 (작게 줄어도 테두리가 하얗거나 까맣게 안 뜨게)
    a = im[..., 3:4].copy(); c = im[..., :3] * a; w = a.copy(); out = im[..., :3].copy(); have = a[..., 0] > 0.02
    for k in range(9):
        r = 2 ** k; cc = sum(np.roll(np.roll(c, y, 0), x, 1) for x in (-r, 0, r) for y in (-r, 0, r)); ww = sum(np.roll(np.roll(w, y, 0), x, 1) for x in (-r, 0, r) for y in (-r, 0, r)); fill = (~have) & (ww[..., 0] > 1e-3); out[fill] = (cc / np.maximum(ww, 1e-5))[fill]; have |= fill; c, w = cc / 9, ww / 9
    return np.concatenate([out, a], -1)

tiles = []
for i, (seed, kind) in enumerate(((3, 0), (8, 1), (13, 0), (34, 1))):
    sc = reset(); n = spray(seed, kind); fp = os.path.join(tempfile.gettempdir(), f'leaf{i}.png'); sc.render.filepath = fp; bpy.ops.render.render(write_still=True)
    im = np.asarray(Image.open(fp).convert('RGBA'), dtype=np.float32) / 255; im = im.reshape(S, 2, S, 2, 4); al = im[..., 3:4]; m = al.mean((1, 3)); im = np.concatenate([(im[..., :3] * al).mean((1, 3)) / np.maximum(m, 1e-4), m], -1)
    print('칸', i, '잎 면', n, '덮은 비율 %.2f' % (im[..., 3] > 0.5).mean()); tiles.append(bleed(im))
at = np.concatenate([np.concatenate(tiles[:2], 1), np.concatenate(tiles[2:], 1)], 0); img = Image.fromarray((np.clip(at, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA'); img.save(OUT, quality=86, method=6, exact=True); print(OUT, img.size, os.path.getsize(OUT) // 1024, 'KB')
