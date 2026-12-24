"""짧은 곡 토막(장 제목·목표를 이룸·잠·잔치 끝)을 악보로 적어 진짜 악기 녹음(MuseScore_General, MIT)으로 켠다.
쓰기: python tools/sound/sting.py <내보낼 폴더>   (fluidsynth, ffmpeg 필요)
가락의 뿌리는 하나다: 레 라 솔 라 파 미 레 — 구름골 가락."""
import struct, subprocess, sys, os, tempfile
SF = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
HARP, LUTE, PSAL, REC, STR, CEL, FID, DRUM, CHOIR, BASS = 46, 24, 15, 74, 48, 42, 40, 116, 52, 43
N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def note(s):
    k = N[s[0]]; s = s[1:]
    if s[0] == '#': k += 1; s = s[1:]
    elif s[0] == 'b': k -= 1; s = s[1:]
    return k + 12 * (int(s) + 1)
def vlq(n):
    b = [n & 127]; n >>= 7
    while n: b.append(n & 127 | 128); n >>= 7
    return bytes(reversed(b))
def midi(parts, bpm):
    """parts: [(악기, 왼오른 0~127, [(시작박, 길이박, '음' 또는 [음..], 세기)], 크기)]"""
    TPQ = 480; tr = []
    tr.append(b'\x00\xff\x51\x03' + struct.pack('>I', int(6e7 / bpm))[1:] + b'\x00\xff\x2f\x00')
    for i, (prog, pan, ev, vol) in enumerate(parts):
        ch = i if i < 9 else i + 1; E = [(0, bytes([0xC0 | ch, prog])), (0, bytes([0xB0 | ch, 10, pan])), (0, bytes([0xB0 | ch, 7, vol])), (0, bytes([0xB0 | ch, 91, 70]))]
        for e in ev:
            t, d, ns, v = e[:4]
            if len(e) > 4:   # 점점 세게·여리게: (박, 값) 목록
                for bt, val in e[4]: E.append((int((t + bt) * TPQ), bytes([0xB0 | ch, 11, val])))
            for n in ([ns] if isinstance(ns, str) else ns): E.append((int(t * TPQ), bytes([0x90 | ch, note(n), v]))); E.append((int((t + d) * TPQ), bytes([0x80 | ch, note(n), 0])))
        E.sort(key=lambda x: (x[0], x[1][0] & 0xF0 == 0x90)); out = b''; last = 0
        for t, b in E: out += vlq(t - last) + b; last = t
        tr.append(out + vlq(TPQ * 2) + b'\xff\x2f\x00')
    return b'MThd' + struct.pack('>IHHH', 6, 1, len(tr), TPQ) + b''.join(b'MTrk' + struct.pack('>I', len(t)) + t for t in tr)
sw = lambda d, a=20, b=100, c=0: [(0, a), (d * .2, int(a + (b - a) * .4)), (d * .45, b), (d * .75, int(b * .6)), (d * .97, c)]
S = {
 # 목표를 이룸: 하프와 류트가 가락 앞머리만
 'quest': (76, 4.2, [(HARP, 58, [(0, 3, 'D4', 66), (.5, 3, 'A4', 74), (1, 3, 'D5', 82), (1.5, 4, ['F5', 'A4'], 78)], 100), (LUTE, 78, [(0, 3, 'D3', 58), (1.5, 3, 'A3', 50)], 84), (STR, 64, [(1.4, 3, ['D4', 'A4'], 40, sw(3, 10, 70))], 60)]),
 # 솜씨가 늚
 'level': (92, 3.4, [(LUTE, 60, [(0, 1, 'A3', 72), (.33, 1, 'D4', 76), (.66, 1, 'F4', 80), (1, 3, ['A4', 'D4'], 84)], 100), (PSAL, 76, [(1, 3, 'D5', 60), (1.33, 3, 'A5', 52)], 78)]),
 # 장 제목: 큰북 하나, 낮은 줄이 부풀고 하프가 가락을 얹는다
 'chapter': (66, 9.5, [(DRUM, 64, [(0, 2, 'D2', 92), (.12, 2, 'A1', 60), (4, 2, 'D2', 60)], 104), (CEL, 54, [(0, 7.5, ['D2', 'A2'], 76, sw(7.5, 30, 104))], 92), (BASS, 70, [(0, 7.5, 'D2', 66, sw(7.5, 30, 96))], 84), (STR, 64, [(1, 6.5, ['D3', 'A3', 'F4'], 60, sw(6.5, 10, 88))], 74), (HARP, 74, [(1, 5, 'D4', 78), (2, 5, 'A4', 84), (2.5, 5, 'G4', 74), (3, 5, 'A4', 80), (4, 5, 'F4', 78), (4.5, 5, 'E4', 70), (5, 6, ['D4', 'A3'], 80)], 106)]),
 # 잠
 'sleep': (58, 7.5, [(HARP, 60, [(0, 4, 'A4', 64), (.75, 4, 'F4', 60), (1.5, 4, 'E4', 56), (2.25, 5, 'D4', 58), (3, 5, 'A3', 50), (3.75, 6, 'D3', 46)], 100), (STR, 68, [(1.5, 5, ['D3', 'A3'], 44, sw(5, 10, 74))], 66)]),
 # 갱으로 내려감: 낮은 줄만
 'under': (60, 9, [(CEL, 50, [(0, 8, ['D2', 'A2'], 60, sw(8, 10, 100))], 92), (BASS, 78, [(0, 8, 'D2', 60, sw(8, 10, 94))], 88), (CHOIR, 64, [(2, 6, ['D3', 'F3'], 40, sw(6, 0, 60))], 56), (HARP, 72, [(2, 5, 'D3', 48), (3.5, 5, 'F3', 44), (4, 5, 'E3', 40)], 86)]),
 # 업적
 'feat': (84, 4.5, [(PSAL, 64, [(0, 2, 'D4', 74), (.25, 2, 'A4', 74), (.5, 3, 'D5', 82), (1.25, 4, ['F5', 'A4'], 74)], 96), (LUTE, 52, [(0, 3, 'D3', 64), (1.25, 3, 'D3', 60)], 86), (DRUM, 64, [(0, 1, 'D2', 60)], 80)]),
 # 집을 다 짓다·이야기의 끝: 가락을 온전히
 'finale': (72, 18, [
   (HARP, 74, [(i * .5, 3, n, 70) for i, n in enumerate(['D3', 'A3', 'D4', 'F4', 'C3', 'G3', 'C4', 'E4', 'Bb2', 'F3', 'Bb3', 'D4', 'A2', 'E3', 'A3', 'C#4'])] + [(8 + i * .25, 5, n, 66 + i * 3) for i, n in enumerate(['D3', 'A3', 'D4', 'F#4', 'A4', 'D5'])], 96),
   (REC, 56, [(0, 1, 'D5', 78), (1, .5, 'A5', 84), (1.5, .5, 'G5', 78), (2, 1, 'A5', 84), (3, .5, 'F5', 80), (3.5, .5, 'E5', 74), (4, 1.5, 'D5', 80), (5.5, .5, 'F5', 76), (6, 1, 'E5', 80), (7, 1, 'C#5', 74), (8, 5, 'D5', 82, sw(5, 70, 104))], 84),
   (STR, 64, [(0, 2, ['D3', 'A3', 'F4'], 62, sw(2, 50, 84, 70)), (2, 2, ['C3', 'G3', 'E4'], 62, sw(2, 60, 88, 74)), (4, 2, ['Bb2', 'F3', 'D4'], 66, sw(2, 64, 94, 80)), (6, 2, ['A2', 'E3', 'C#4'], 66, sw(2, 70, 100, 84)), (8, 7, ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'], 74, sw(7, 80, 116))], 92),
   (CEL, 48, [(0, 2, 'D2', 66), (2, 2, 'C2', 66), (4, 2, 'Bb1', 70), (6, 2, 'A1', 72), (8, 6, 'D2', 78, sw(6, 90, 112))], 90),
   (DRUM, 64, [(0, 1, 'D2', 66), (4, 1, 'D2', 70), (6, 1, 'D2', 66), (7, 1, 'D2', 74), (7.5, 1, 'D2', 80), (8, 2, 'D2', 104)], 100)]),
}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); only = sys.argv[2:]
    for k, (bpm, secs, parts) in S.items():
        if only and k not in only: continue
        with tempfile.TemporaryDirectory() as d:
            open(d + '/a.mid', 'wb').write(midi(parts, bpm))
            subprocess.run(['fluidsynth', '-ni', '-g', '0.9', '-r', '44100', '-o', 'synth.reverb.room-size=0.82', '-o', 'synth.reverb.level=0.62', '-o', 'synth.reverb.width=0.9', '-o', 'synth.reverb.damp=0.35', '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', d + '/a.wav', '-af', f'atrim=0:{secs},afade=t=out:st={secs * .62:.2f}:d={secs * .38:.2f},highpass=f=35,loudnorm=I=-19:TP=-2:LRA=11', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '4', f'{out}/{k}.mp3'], check=True)
        print(k, os.path.getsize(f'{out}/{k}.mp3') // 1024, 'KB')
