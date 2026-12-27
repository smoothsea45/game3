"""글꼴 추리기: 게임 글에 나오는 글자만 골라 assets/fonts/*.woff2로 담는다 (글을 고친 뒤 다시 돌린다).
사용: python tools/fonts.py <푼 꾸러미가 든 폴더>
  꾸러미(모두 SIL OFL 1.1): npm pack @fontsource/song-myung@5 @fontsource/gowun-batang@5 pretendard 를 받아 각각 풀어 둔다"""
import glob, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); SRC = sys.argv[1]; OUT = os.path.join(ROOT, 'assets/fonts')
text = set(map(chr, range(0x20, 0x7f))) | set('·…—–‘’“”×→←↑↓−′″°％℃①②③④⑤▪▸◆✓')
for f in glob.glob(os.path.join(ROOT, '*.js')) + glob.glob(os.path.join(ROOT, '*.mjs')) + [os.path.join(ROOT, 'index.html')]:
    text |= {c for c in open(f, encoding='utf8').read() if '\uac00' <= c <= '\ud7a3' or '\u3131' <= c <= '\u318e'}
find = lambda pat: next(iter(sorted(glob.glob(os.path.join(SRC, '**', pat), recursive=True))), None)
FONTS = {'song': ['song-myung-korean-400-normal.woff2', 'song-myung-latin-400-normal.woff2'], 'batang': ['gowun-batang-korean-400-normal.woff2', 'gowun-batang-latin-400-normal.woff2'], 'batang-b': ['gowun-batang-korean-700-normal.woff2', 'gowun-batang-latin-700-normal.woff2'], 'ui': ['Pretendard-Regular.woff2'], 'ui-b': ['Pretendard-Bold.woff2']}
os.makedirs(OUT, exist_ok=True)
for name, files in FONTS.items():
    for k, pat in enumerate(files):
        p = find(pat); assert p, pat
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'palt', 'tnum']; o.name_IDs = [1, 2, 13, 14]; o.notdef_outline = True; o.hinting = False
        f = TTFont(p); s = subset.Subsetter(o); have = set(f.getBestCmap()); u = [ord(c) for c in text if ord(c) in have]; s.populate(unicodes=u); s.subset(f); f.flavor = 'woff2'; dst = os.path.join(OUT, name + ('-l' if k else '') + '.woff2'); f.save(dst); print(dst, len(u), os.path.getsize(dst) // 1024, 'KB')
print('글자', len(text))
