"""사람 모형 눌러 담기(손실 없음): python tools/people/pack.py            → assets/people/*.bin 가운데 아직 안 누른 것을 누른다
  꼭짓점마다 앞 꼭짓점과의 차이(지그재그)를 바이트 층으로 나눠 gzip. 푸는 쪽은 people.js의 unpack (자리·길이는 그대로라 머리글 하나로 읽는다)"""
import glob, gzip, json, os, struct, sys
import numpy as np

def runs(H):
    """묶음마다 (자리, 개수, 칸, 바이트)"""
    for g in H['meshes']:
        n = g['n']; yield g['pos'], n, 3, 2; yield g['nor'], n, 3, 1; yield g['uv'], n, 2, 2; yield g['j'], n, 4, 1; yield g['w'], n, 4, 1; yield g['idx'], g['tri'], 3, 4 if g.get('wide') else 2
        if g.get('col') is not None: yield g['col'], n, 3, 1
        if g.get('lay') is not None: yield g['lay'], n, 1, 1
        if g.get('dye') is not None: yield g['dye'], n, 1, 1
        for m in g.get('morph') or []: yield m['at'], n, 3, 1

def fold(raw, n, c, el):
    U = {1: np.uint8, 2: np.uint16, 4: np.uint32}[el]; I = {1: np.int8, 2: np.int16, 4: np.int32}[el]; a = np.frombuffer(raw, U).reshape(n, c)
    d = np.diff(a.astype(np.int64), axis=0, prepend=0).astype(U).astype(I).astype(np.int64); by = ((d << 1) ^ (d >> 63)).astype(U).T.copy().view(np.uint8).reshape(c, n, el)
    return b''.join(by[:, :, k].tobytes() for k in range(el))

def pack(raw):
    hl = struct.unpack_from('<I', raw, 0)[0]; H = json.loads(raw[4:4 + hl]); at0 = 4 + hl; out = bytearray(raw)
    for at, n, c, el in runs(H): out[at0 + at:at0 + at + n * c * el] = fold(raw[at0 + at:at0 + at + n * c * el], n, c, el)
    return gzip.compress(bytes(out), 9, mtime=0)

if __name__ == '__main__':
    D = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/people'); a = b = 0
    for f in sorted(glob.glob(os.path.join(D, '*.bin'))):
        r = open(f, 'rb').read(); a += len(r)
        if r[:2] != b'\x1f\x8b': r = gzip.compress(r, 9, mtime=0) if os.path.basename(f) == 'moves.bin' else pack(r); open(f, 'wb').write(r)
        b += len(r)
    print(f'{a / 1048576:.2f}MB → {b / 1048576:.2f}MB')
