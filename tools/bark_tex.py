# 나무껍질 그림 만들기: Poly Haven(CC0) 원본에서 큰 얼룩만 펴서 이어 붙여도 되풀이가 안 보이게 하고 크기를 줄인다
# 쓰는 법: python3 tools/bark_tex.py <원본 폴더>   (원본: <이름>_1k.jpg = 빛깔, <이름>_nor_gl.jpg, <이름>_arm.jpg)
import sys, os
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'tex')
JOBS = {'jolcham_oak_bark_01': ((512, 1024), 0.82), 'pine_bark': ((1024, 1024), 0.6)}      # 크기(실물 비율대로), 얼룩을 펴는 정도

lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)


def blur(a, s):
    """가장자리가 이어지는 흐림 (푸리에)"""
    h, w = a.shape[:2]; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.fftfreq(w)[None]
    k = np.exp(-2 * (np.pi * s) ** 2 * (fx * fx + fy * fy))
    return np.stack([np.fft.ifft2(np.fft.fft2(a[..., i]) * k).real for i in range(a.shape[2])], -1)


def scars(a):
    """껍질이 벗겨져 허옇게 드러난 자리 (되풀이되면 바로 눈에 띈다): 0~1 부드러운 가림"""
    l = a.mean(-1); sat = 1 - a.min(-1) / np.clip(a.max(-1), 1e-4, None); near = blur(l[..., None], 60)[..., 0]
    m = ((l > near * 2.0) & (sat < 0.62)).astype(np.float64)
    m = (blur(m[..., None], 9)[..., 0] > 0.10).astype(np.float64)                                   # 잔 점은 버리고 덩어리만, 둘레까지 넉넉히
    return np.clip(blur(m[..., None], 7) * 2.6 - 0.5, 0, 1)


for name, (size, flat) in JOBS.items():
    a = lin(np.asarray(Image.open(f'{SRC}/{name}_1k.jpg').convert('RGB')).astype(np.float64) / 255)
    cut = scars(a) if name == 'pine_bark' else None; move = (a.shape[0] // 3, -a.shape[1] // 3)
    if cut is not None:
        a = a * (1 - cut) + np.roll(a, move, (0, 1)) * cut
        l = a.mean(-1, keepdims=True); a = a * np.minimum(1, blur(l, 24) * 1.9 / np.clip(l, 1e-4, None))      # 남은 잔 흰 점
    mean = a.reshape(-1, 3).mean(0); low = np.clip(blur(a, a.shape[1] / 11), 0.004, None)
    a = a * (mean / low) ** flat; a *= mean / a.reshape(-1, 3).mean(0)
    Image.fromarray((np.clip(srgb(a), 0, 1) * 255 + 0.5).astype(np.uint8)).resize(size, Image.LANCZOS).save(f'{OUT}/{name}_diff.webp', quality=80, method=6)
    for k, f, q in (('nor_gl', 'nor.webp', 82), ('arm', 'arm.jpg', 82)):
        p = f'{SRC}/{name}_{k}.jpg'
        if not os.path.exists(p): continue
        im = Image.open(p).convert('RGB')
        if cut is not None: b = np.asarray(im).astype(np.float64); im = Image.fromarray((b * (1 - cut) + np.roll(b, move, (0, 1)) * cut + 0.5).astype(np.uint8))
        im = im.resize(size if k == 'nor_gl' else (size[0] // 2 if name == 'pine_bark' else size[0], size[1] // 2 if name == 'pine_bark' else size[1]), Image.LANCZOS)
        im.save(f'{OUT}/{name}_{f}', quality=q, **({'method': 6} if f.endswith('webp') else {}))
    print(name, 'mean', mean.round(3))
