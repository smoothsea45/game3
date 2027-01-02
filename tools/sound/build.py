"""녹음(모두 CC0, 출처는 assets/CREDITS.txt)을 다듬어 게임 소리로 묶는다.
쓰기: python tools/sound/build.py <녹음 폴더> <assets/snd> [fx|loops|music|kitchen ...]  (녹음 폴더 = CREDITS의 주소 끝 이름마다 한 폴더, 묶음은 그 안의 x/)
fx.mp3 = 짧은 소리를 한 줄로 이어 붙인 것, fx.json = 이름 → [[시작, 길이], ...]. 맨 앞 딸깍 하나로 해독기마다 다른 앞 여백을 맞춘다. fx2 = 부엌 소리(kitchen), fx3 = 보석 갈기·종(craft), fx4 = 바위(stone).
Freesound 녹음은 <녹음 폴더>/freesound/<번호>.mp3 (그 쪽의 미리 듣기 파일)로 둔다."""
import glob, json, os, subprocess, sys
import numpy as np
from scipy import signal as sg
from scipy.ndimage import median_filter, uniform_filter1d
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import sting
SR = 44100
SRC, OUT = sys.argv[1], sys.argv[2]; WHAT = sys.argv[3:] or ['fx', 'loops', 'music']
_c = {}
def load(pat, ch=1, ss=0, t=None):
    k = (pat, ch, ss, t)
    if k in _c: return _c[k].copy()
    fs = sorted(glob.glob(os.path.join(SRC, pat))); assert fs, pat
    p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(ss)] + (['-t', str(t)] if t else []) + ['-i', fs[0], '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    a = np.frombuffer(p, np.float32).astype(np.float64).reshape(-1, ch); a = a[:, 0] if ch == 1 else a; _c[k] = a; return a.copy()
def bf(a, kind, f, n=2): return sg.sosfilt(sg.butter(n, np.array(f) / (SR / 2), kind, output='sos'), a, axis=0)
hp = lambda a, f, n=2: bf(a, 'highpass', f, n)
lp = lambda a, f, n=2: bf(a, 'lowpass', f, n)
def shelf(a, f, db): b = lp(a, f, 1); return a + b * (10 ** (db / 20) - 1)              # 낮은 쪽을 올리거나 내린다
def pitch(a, r): n = int(len(a) / r); return np.interp(np.arange(n) * r, np.arange(len(a)), a)
def gain(a, pk): m = np.abs(a).max(); return a * (pk / m) if m > 0 else a
def rmsn(a, r, pk=None):   # 크기를 맞춘다. 뾰족한 머리는 눌러 딸깍거리지 않게
    pk = pk or min(0.95, r * 4.0)
    e = np.sqrt(np.convolve(a ** 2, np.ones(2205) / 2205, 'same')).max(); a = a * (r / max(e, 1e-6)); m = np.abs(a).max()
    return np.tanh(a / pk) * pk if m > pk else a
def env(a):
    w = 220; return np.sqrt(np.convolve(a ** 2, np.ones(w) / w, 'same'))
def trim(a, thr=0.06, pre=0.004):
    e = env(a); i = np.argmax(e > e.max() * thr); return a[max(0, i - int(pre * SR)):]
def fade(a, i=0.002, o=0.05):
    n, m = int(i * SR), int(o * SR); a = a.copy(); a[:n] *= np.linspace(0, 1, n); m = min(m, len(a)); a[-m:] *= np.linspace(1, 0, m) ** 1.5; return a
def cut(a, d, o=0.08, thr=0.06): return fade(trim(a, thr)[:int(d * SR)], 0.001, o)
def hits(a, gap=0.18, thr=0.3):
    e = env(a); t = e.max() * thr; out = []; last = -1e9; up = False
    for i in range(0, len(e), 64):
        if e[i] > t and not up and i - last > gap * SR: out.append(i); last = i; up = True
        if e[i] < t * 0.35: up = False
    return out
def split(a, n, d, gap=0.18, thr=0.3, o=0.08):
    H = hits(a, gap, thr); r = []
    for i, h in enumerate(H):
        e = min(h + int(d * SR), H[i + 1] - int(0.012 * SR) if i + 1 < len(H) else len(a)); q = a[max(0, h - int(0.006 * SR)):e]
        if len(q) > 0.05 * SR: r.append(fade(q, 0.001, min(o, len(q) / SR * .5)))
    r.sort(key=lambda q: -np.abs(q).max()); return r[:n]
def mix(*L):
    """[(소리, 크기, 늦춤초), ...]"""
    n = max(len(a) + int(d * SR) for a, g, d in L); o = np.zeros(n)
    for a, g, d in L: i = int(d * SR); o[i:i + len(a)] += a * g
    return o

def fx():
    F = {}; W = '100-cc0-metal-and-wood-sfx/x/'; R = '80-cc0-rpg-sfx/x/'; K = '35-wooden-crackshitsdestructions/x/'; S = '68-workshop-sounds/x/workshop_-_'; Z = 'fantozzis-footsteps-grasssand-stone/x/Fantozzi-'
    LR = [f'{s}{i}' for i in (1, 2, 3) for s in 'LR']
    leaf = [gain(cut(load(f'different*/x/leaves0{i}.ogg'), .4), 1) for i in (1, 2)]
    # 발소리
    F['stepStone'] = [rmsn(shelf(lp(cut(load(f'{Z}Stone{k}.flac'), .30), 7000, 1), 260, 3), .13) for k in LR]
    F['stepDirt'] = [rmsn(lp(cut(load(f'{Z}Sand{k}.flac'), .30), 6500, 1), .12) for k in LR]
    wk = hp(load('cc0-nature*/x/11_Footsteps_In_Forest.mp3'), 160); st = split(wk, 40, .30, .28, .22, .12); st = [q for q in st if len(q) > .24 * SR][4:28:3]
    F['stepGrass'] = [rmsn(lp(q, 7000, 1), .125) for q in st[:7]]
    F['stepWood'] = [rmsn(cut(load(f'different*/x/wood0{i}.ogg'), .28), .14) for i in (1, 2, 3)]
    # 나무 일
    body = [cut(load(W + f'wood_hit_0{i}.ogg'), .26) for i in (7, 9, 5)]
    F['axe'] = [rmsn(mix((gain(cut(load(K + f'impactwood{i}.mp3.flac'), .42, .2), 1), .8, 0), (gain(body[k % 3], 1), .75, 0)), .27) for k, i in enumerate(('07', '10', '12', '13', '14', '23'))]
    F['hew'] = [rmsn(mix((gain(cut(load(W + f'wood_hit_0{i}.ogg'), .25), 1), .7, 0), (gain(cut(load(W + f'wood_cracking_0{j}.ogg'), .22), 1), .5, .015)), .18) for i, j in ((6, 1), (4, 2), (8, 4), (3, 1))]
    F['fiber'] = [rmsn(cut(load(K + f'crack{i}.mp3.flac'), 1.5, .5), .17) for i in ('01', '03', '05')]
    F['treefall'] = [rmsn(mix((gain(cut(load(K + 'crack02.mp3.flac'), 2.2, .5), 1), .55, 0), (gain(trim(load('tree-chop*/*.ogg')), 1), .2, .9), (gain(shelf(cut(load(K + 'impactwood09.mp3.flac'), 1.9, .9), 200, 6), 1), .95, 1.35), (gain(lp(load('cave-in/*.ogg'), 700), 1), .5, 1.35)), .32)]
    saw = load('30-cc0-sfx-loops/x/saw.ogg'); F['saw'] = [rmsn(lp(q, 7000, 1), .13) for q in split(saw, 4, .34, .16, .25)]
    F['woodSet'] = [rmsn(shelf(cut(load(W + f'wood_slam_0{i}.ogg'), .42, .16), 220, 4), .24) for i in (2, 3, 4)]
    F['creak'] = [rmsn(cut(load(W + f'wood_squeak_0{i}.ogg'), .45, .15), .08) for i in (1, 2)]
    F['knock'] = [rmsn(cut(load(W + f'wood_hammer_0{i}.ogg'), .22), .16) for i in (1, 2)]
    # 쇠 일
    bh = cut(load('blacksmiths-hammer/*.wav'), .5, .3, .03); fg = split(load('hammer-on-anvil/*.ogg'), 2, 1.1, .3, .25, .6)
    F['anvil'] = [rmsn(mix((gain(bh, 1), .85, 0), (gain(fg[i % len(fg)], 1), .50, 0)) if i < 4 else gain(fg[0], 1), .24) for i in range(4)]; F['anvil'] = [rmsn(pitch(q, r), .24) for q, r in zip(F['anvil'], (1, .965, 1.035, 1.01))]
    F['anvilDull'] = [rmsn(lp(pitch(cut(load(W + f'hammer_0{i}.ogg'), .26), .72), 3800), .18) for i in (1, 2, 4)]
    F['clink'] = [rmsn(cut(load(S + f'{k}.wav'), .5, .25), .10) for k in ('clink1', 'clink2', 'clink3')]
    tp = split(load(S + 'metal_tapping.wav'), 5, .30, .2, .3); st = [cut(load(R + f'item_stone_0{i}.ogg'), .25) for i in (4, 2, 3)]
    F['chisel'] = [rmsn(mix((gain(q, 1), .8, 0), (gain(st[i % 3], 1), .55, .004)), .17) for i, q in enumerate(tp)]
    F['wedge'] = [rmsn(q, .2) for q in split(load(S + 'more_metal_hammering.wav'), 4, .34, .2, .3)]
    # 돌
    P = lambda i: np.concatenate([subprocess_mp3(f'assets/sfx/pick{i}.mp3')]); M = lambda i: subprocess_mp3(f'assets/sfx/metal{i}.mp3')
    F['pick'] = [rmsn(cut(P(i), .5, .2, .03), .26) for i in range(5)]; F['metal'] = [rmsn(cut(M(i), .5, .25, .03), .17) for i in range(5)]
    F['stones'] = [rmsn(cut(load(R + f'stones_0{i}.ogg'), 1.0, .3), .16) for i in (1, 2, 3)]
    F['rock'] = [rmsn(cut(load(f), .6, .2), .24) for f in ('breaking-rock/*.ogg', 'moving-boulder/boulder_drop*.ogg', R + 'stones_04.ogg')]
    F['cavein'] = [rmsn(cut(load('cave-in/*.ogg'), 3.6, 1.6), .26)]
    F['drag'] = [rmsn(cut(load('moving-boulder/move_boulder*.ogg'), .66, .2), .14)]
    # 흙·짚·물
    F['ram'] = [rmsn(shelf(lp(q, 900), 150, 5), .30) for q in split(load(S + 'wood_on_wood_thuds.wav'), 3, .34, .3, .3)]
    F['thatch'] = [rmsn(mix((pitch(leaf[i % 2], .8 + .12 * i), 1, 0), (hp(gain(cut(load(f'{Z}Sand{LR[i]}.flac'), .3), 1), 1500), .35, .03), (pitch(leaf[(i + 1) % 2], .95), .7, .10)), .10) for i in range(3)]
    F['mud'] = [rmsn(pitch(cut(load('different*/x/mud02.ogg'), .26), r), .16) for r in (.62, .72, .8)]
    F['shovel'] = [rmsn(cut(load('shovel-sound/*.ogg'), .85, .3), .13)]
    hs = np.concatenate([load(f'steam-release-sounds/x/steam_hisses_-_Marker_#{i}.wav')[int(.1 * SR):int(1.5 * SR)] for i in (1, 2, 3)])
    F['quench'] = [rmsn(fade(mix((hp(gain(np.tile(hs, 3)[:int(1.6 * SR)], 1), 900) * np.exp(-np.arange(int(1.6 * SR)) / SR * 2.2), 1, 0), (gain(load('30-cc0-sfx-loops/x/water_boiling.ogg')[:int(2.2 * SR)], 1) * np.exp(-np.arange(int(2.2 * SR)) / SR * 1.5), .55, .05)), .004, .7), .17)]
    wd = load('wind1/wind1.wav', ss=4, t=6); n = int(.62 * SR); e = np.sin(np.linspace(0, np.pi, n)) ** 1.4
    F['bellows'] = [rmsn(mix((gain(hp(lp(wd[i * SR:i * SR + n], 1500), 140), 1) * e, 1, 0), (gain(hp(lp(hs[:n] if len(hs) > n else np.tile(hs, 4)[:n], 2600), 300), 1) * e ** 2, .28, 0)), .15) for i in (0, 2, 4)]
    F['kindle'] = [rmsn(mix((gain(load('fire-crackling/*.wav')[:int(1.6 * SR)], 1), .8, .1), (gain(hp(lp(wd[SR * 3:SR * 3 + n], 900), 90), 1) * e, .6, 0)), .16)]
    # 손에 쥐는 것
    F['coin'] = [rmsn(cut(load(R + f'item_coins_0{i}.ogg'), 1.2, .4), .12) for i in (1, 2, 3, 4)]
    F['page'] = [rmsn(cut(load(f'10-book*/x/book_flip.{i}.ogg'), .75, .25, .12), .085) for i in (1, 4, 6, 8, 3)]
    F['tick'] = [rmsn(cut(load(R + f'wood_0{i}.ogg'), .2, .1), .07) for i in (1, 2)]
    F['dull'] = [rmsn(cut(load(W + 'wood_hit_05.ogg'), .28, .1), .15)]
    F['put'] = [rmsn(cut(load(R + 'item_stone_01.ogg'), .6, .2), .12), rmsn(cut(load(R + 'item_wood_03.ogg'), .33, .1), .12)]
    F['eat'] = [rmsn(lp(cut(load(f'7-eating*/x/crunch.{i}.ogg'), .5, .15), 3800, 1), .06) for i in (3, 5, 6)]
    F['bowl'] = [rmsn(cut(load(f'cutlery-sounds/{k}.ogg'), .38, .2), .08) for k in ('cup_on_table_01', 'fork_on_dish_01', 'fork_on_dish_02')]
    F['swallow'] = [rmsn(cut(load(f'liquid*/x/swallow-0{i}.flac'), .45, .15), .06) for i in (1, 3)]
    F['doorOpen'] = [rmsn(mix((gain(cut(load(W + 'lock_open_01.ogg'), .3), 1), .35, 0), (gain(cut(load(W + 'door_open_01.ogg'), .43, .15), 1), .9, .10), (gain(cut(load(W + 'wood_squeak_01.ogg'), .48, .2), 1), .32, .22)), .13)]
    F['doorClose'] = [rmsn(shelf(cut(load(W + f'wood_close_0{i}.ogg'), .44, .18), 200, 3), .16) for i in (1, 2)]
    F['cloth'] = [rmsn(hp(pitch(leaf[i], .55), 500), .06) for i in (0, 1)]
    sw = lambda a, n: (lambda e: a[:n] * e)(np.sin(np.linspace(0, np.pi, n)) ** 2.2)
    F['whoosh'] = [rmsn(bf(sw(wd[int(i * SR):], int(.26 * SR)), 'bandpass', (260, 2400)), .10) for i in (.3, 1.7, 3.1)]
    # 손끝으로 뜯는 하프 (악기 녹음, MIT 음색)
    H = sting.HARP; P2 = sting.PSAL
    F['harp'] = [rmsn(fade(tune(100, 2.0, [(H, 64, [(0, 2, a, 78), (.16, 2, b, 84), (.34, 3, c, 88)], 110), (P2, 70, [(.34, 3, c, 40)], 60)]), .001, .9), .11) for a, b, c in (('D5', 'A5', 'D6'), ('F5', 'A5', 'C6'), ('A4', 'E5', 'A5'))]
    # 짐승
    F['owl'] = [rmsn(lp(cut(load('birdcricket*/x/birdNight.wav'), .84, .2), 2500), .07)]
    F['bird'] = [rmsn(cut(load(f'birdcricket*/x/{k}.wav'), 1.1, .3), .05) for k in ('bird', 'bird2')]
    pack(F, 'fx')
def pack(F, name):
    idx = {}; out = [np.zeros(int(.1 * SR)), np.array([0, .9, -.9, .5, 0]), np.zeros(int(.15 * SR))]; t = sum(map(len, out))
    for k, L in F.items():
        idx[k] = []
        for a in L:
            a = np.clip(a, -1, 1); idx[k].append([round(t / SR, 4), round(len(a) / SR, 4)]); g = np.zeros(int(.05 * SR)); out += [a, g]; t += len(a) + len(g)
    save(np.concatenate(out), name, q='5'); json.dump(dict(mark=.1, s=idx), open(f'{OUT}/{name}.json', 'w'), separators=(',', ':')); print(name, round(t / SR, 1), 's', len(F), 'kinds')
def kitchen():
    """부엌 소리: 짧은 것은 둘째 묶음 fx2, 끓는 소리·지글거림은 고리"""
    F = {}; W = '40-cc0-water*/x/'; P = 'cut-peel-a-pumpkin/'; H = 'kitchen-sound-effects/'; C = 'cutlery-sounds/'
    kb = split(load(H + 'kitchencuttingboard01.wav'), 8, .24, .3, .25, .10); crisp = [hp(cut(load(P + f'cut_pumpkin_0{i}.ogg'), .12, .06, .3), 1600) for i in (1, 3)]
    F['slice'] = [rmsn(mix((gain(lp(q[:int(.17 * SR)], 6200, 1), 1), .85, .008), (gain(crisp[i % 2], 1), .42, 0)), .13) for i, q in enumerate(kb[:5])]
    F['knock2'] = [rmsn(shelf(lp(pitch(q, .74), 4200, 1), 240, 5), .22) for q in kb[1:5]]
    F['squish'] = [rmsn(lp(cut(load(W + f'slime_{i}.ogg'), .34, .12), 5200, 1), .085) for i in ('02', '05', '11', '15')]
    F['plop'] = [rmsn(lp(cut(load(W + f'splash_{i}.ogg'), .42, .16), 6500, 1), .11) for i in ('09', '10', '15', '06')]
    n = int(1.15 * SR); F['trickle'] = [rmsn(hp(lp(load(W + 'loop_water_01.ogg')[int(s * SR):int(s * SR) + n], 5200, 1), 240) * np.sin(np.linspace(0, np.pi, n)) ** .7, .075) for s in (.2, 1.6)]
    fr = load(H + 'fryingpan01.wav'); m = int(1.5 * SR); F['sizzle'] = [rmsn(fade(lp(fr[int(s * SR):int(s * SR) + m], 9500, 1) * np.exp(-np.arange(m) / SR * 2.3), .012, .3), .10) for s in (.05, 38.6, 26.0)]
    F['lid'] = [rmsn(mix((gain(pitch(cut(load(C + 'cup_on_table_01.ogg'), .38, .2), r), 1), .8, 0), (gain(pitch(cut(load(C + f'fork_on_dish_0{i}.ogg'), .25, .15), r * .92), 1), .5, .01)), .12) for i, r in ((1, .52), (2, .58), (1, .63))]
    pack(F, 'fx2')
    b = lambda f, ss=0, t=None: load(f, 2, ss, t); loop(hp(b('boiling-water-loops/cooking_without*.ogg'), 70), 7.4, 'amb_boil', .07, 2.4); loop(hp(b('boiling-water-loops/cooking_with_cover*.ogg'), 60), 3.6, 'amb_boilLid', .06, 1.2)
    loop(lp(b(H + 'fryingpan01.wav', 8, 16), 9000, 1), 13, 'amb_fry', .05, 2.5); print(LOOPS)
def craft():
    """보석 가는 소리(돌에 돌 긁기)와 청동 종"""
    F = {}; n = int(.46 * SR); e = np.sin(np.linspace(0, np.pi, n)) ** .8
    F['grind'] = [rmsn(lp(hp(load(f'scrapes/x/scrape-{i}.wav')[int(.25 * SR):int(.25 * SR) + n], 260), 7500, 1) * e, .10) for i in (4, 5, 6, 8)]
    def ring(i, r, up):   # 음을 올리면 울림이 짧아진다: 잦아드는 만큼 도로 키워 길이를 되찾는다
        a = trim(load(f'bell-dingschimes/bell_ding{i}.wav')); a = a * 10 ** (np.minimum(np.arange(len(a)) / SR, 1.7) * up / 20); return fade(pitch(a, r), .001, .55)
    F['bell'] = [rmsn(ring(4, 1.75, 17), .13), rmsn(ring(3, 1.75, 11), .13)]
    pack(F, 'fx3')
def stone():
    """바위 소리(채광 시험판): 돌이 떨어지고 부딪고 깨지는 녹음만 쓴다. 나무와 자갈 녹음은 넣지 않는다(사용자 지적: "합판위에 자갈떨어지는거같아")
    돌은 널빤지처럼 울지 않는다: 둔하게 부딪고 바로 죽으며, 거친 겉이 으스러지는 소리가 짧게 따른다. 클수록 낮다(주먹 돌 1.5~2kHz, 머리만 한 돌 800~1200Hz, 큰 바위 800Hz 아래)
    자갈 소리가 되지 않게 녹음에서 부딪힘 하나씩만 떼어 쓴다: 이름 = (녹음, 시작 ms, 길이 초)"""
    F = {}; B = '75-cc0-breaking-falling-hit-sfx/x/bfh1_'; P = '80-cc0-rpg-sfx/x/'; V = '100-cc0-sfx-2/x/sfx100v2_'; RB = 'breaking-rock/rock_break*.ogg'
    # 돌에 돌이 부딪는 머리
    brk, brk2, item, item2, two, three, four, fall, roll, f4, f7 = (RB, 0, .16), (RB, 15, .10), (P + 'item_stone_01.ogg', 284, .07), (P + 'item_stone_01.ogg', 262, .10), (P + 'stones_02.ogg', 240, .05), (P + 'stones_03.ogg', 170, .045), (P + 'stones_04.ogg', 50, .06), (B + 'rock_falling_02.ogg', 2, .09), (B + 'rock_falling_01.ogg', 218, .10), (B + 'rock_falling_04.ogg', 8, .05), (B + 'rock_falling_07.ogg', 39, .09)
    # 땅이 받는 소리: 낮고 바로 죽는 것 (hit_*는 무엇에 부딪는지 적혀 있지 않은 녹음이다)
    gnd, gnd2, gnd3, hit8, wall, grate = ('impact/x/qubodupImpact/qubodupImpactStone.flac', 0, .14), (V + 'hit_02.ogg', 0, .12), (B + 'hit_07.ogg', 80, .05), (B + 'hit_08.ogg', 8, .17), ('battle-at-sea/cannon_hit_wall_1.ogg', 385, .10), ('moving-boulder/move_boulder*.ogg', 645, .10)
    # 으스러지는 소리: 늘 어둡고 작게 깐다
    cr, cr2, cr3, cr4, cr5, cr6 = (P + 'item_stone_01.ogg', 0, .20), (V + 'stones_01.ogg', 0, .30), (V + 'stones_02.ogg', 0, .30), (B + 'rock_falling_03.ogg', 0, .30), (RB, 0, .30), (B + 'rock_falling_09.ogg', 0, .30)
    def h(k, r, g=1., at=0., hi=5500, o=.7): a = load(k[0]); i = int(k[1] / 1000 * SR); q = lp(pitch(a[i:i + int(k[2] * SR)], r), hi, 1); return gain(fade(q, .0008, len(q) / SR * o), 1), g, at
    low = lambda k, r, g: h(k, r, g, 0, 3000); dust = lambda k, r, g, at=.003, hi=4500: h(k, r, g, at, hi, .5)
    fin = lambda r, pk, d, *L: rmsn(fade(mix(*L)[:int(d * SR)], .0006, .05), r, pk)
    # 곡괭이가 바위를 친다: 깡. 진짜 곡괭이가 암벽을 치는 녹음(bite)과 마른 닿는 소리(tak)에 또렷한 쇳소리(kang)를 얹는다. 셋을 게임에서 칠 때마다 다르게 골라 겹친다(사용자 요구: "최대한 현실적으로 몇가지 섞어서 나오게해줘")
    # 곡괭이 머리는 한 덩이 쇠라 우는 높이가 정해져 있고, 맞은 자리와 세기에 따라 그 가운데 앞서는 것만 달라진다. 그래서 녹음마다 높이를 10% 안에서만 옮겨 모두 한 쇠의 높이 718·1436·2154·2872·4308Hz에 맞춘다
    ear = lambda a: np.sqrt(np.convolve(shelf(hp(a, 80), 1500, -4) ** 2, np.ones(4410) / 4410, 'same')).max()      # 귀에 들리는 크기: 낮은 쪽을 덜 센다
    def lv(a, v, pk=.95): a = a * (v / ear(a)); return np.tanh(a / pk) * pk if np.abs(a).max() > pk else a
    def clean(q, keep, n=2048):
        """쇳소리가 우는 높이들 사이에 낀 잡음(공방의 울림)을 keep만큼만 남긴다. 머리 20ms는 그대로 둔다"""
        f, t, Z = sg.stft(np.pad(q, n), SR, nperseg=n, noverlap=n - n // 8); M = np.abs(Z) + 1e-9; G = np.clip(1 - (1.7 * median_filter(M, size=(45, 1), mode='nearest') / M) ** 2, 0, 1); G = uniform_filter1d(uniform_filter1d(G, 3, axis=0), 3, axis=1)
        y = sg.istft(Z * (keep + (1 - keep) * G), SR, nperseg=n, noverlap=n - n // 8)[1][n:n + len(q)]; w = np.clip((.022 - np.arange(len(q)) / SR) / .016, 0, 1); w = w * w * (3 - 2 * w); return q * w + y * (1 - w)
    def one(f, r, s, d, lo, tau, head=1., top=0, keep=1.):
        """녹음 f의 s초 타격 하나를 r배 높이로 d초. 소리가 솟는 바로 그 표본부터 뗀다(겹쳐도 두 번 친 것처럼 들리지 않게). tau = 그만큼 더 빨리 잦아든다(초), head = 쇠끼리 부딪는 머리를 줄인 몫, top = 4.5kHz 위를 줄인다(dB)"""
        a = load(f'freesound/{f}.mp3'); i = max(0, int(s * SR) - 529); e = np.abs(hp(a[i:i + 1058], 500)); i = max(0, i + int(np.argmax(e > e.max() * .12)) - 26); q = np.pad(a[i:i + int((d * r + .02) * SR)], 4096)
        q = hp(sg.resample(q, round(len(q) / r))[int(4096 / r) - 24:][:int(d * SR)], lo); q = q + bf(q, 'highpass', 4500, 1) * (10 ** (top / 20) - 1); n = np.arange(len(q)) / SR; q = q * (head + (1 - head) * np.clip((n - .0006) / .01, 0, 1) ** .7) * np.exp(-n / tau)
        q = fade(q, .0004, d * .45); return clean(q, keep) if keep < 1 else q
    PIPE, FORGE, TUBE, ANVIL = (530216, 1.073, -7, .65), (137836, .99, -4, .65), (96132, 1., 0, 1), (434339, 1.05, -4, 1)       # 쇠파이프 · 대장간 모루 · 맑은 쇠관 · 큰 모루: (녹음, 높이, 위쪽, 잡음)
    F['kang'] = [lv(shelf(mix(*[(lv(one(k[0], k[1], s, .6, 350, .4, .85, *k[2:]), 1, 1e9), 10 ** (g / 20), 0) for k, s, g in L]), 1700, 4), .11, .62) for L in (      # (녹음, 몇 초, 크기 dB). 대장간 소리를 몸통으로 삼고 낮은 쪽을 살린다: 쇠파이프나 쇠관이 앞서거나 높은 소리만 남으면 '깡'이 아니라 유리 깨지는 소리에 가까워진다
        [(FORGE, 14.408, 0), (TUBE, .031, -9)], [(FORGE, 15.050, 0), (PIPE, 40.453, -4)], [(FORGE, 17.618, 0), (TUBE, .031, -9)], [(FORGE, 21.289, 0), (PIPE, 40.453, 3)], [(FORGE, 15.050, 0), (PIPE, 30.269, 0)], [(FORGE, 17.618, 0), (PIPE, 12.879, -4)],
        [(FORGE, 14.408, 0), (PIPE, 10.647, -4)], [(FORGE, 15.050, 0), (PIPE, 23.745, -2), (TUBE, .031, -10)], [(FORGE, 21.289, 0), (PIPE, 19.437, -4), (TUBE, .031, -11)], [(FORGE, 17.618, 0), (PIPE, 24.305, -4)],
        [(FORGE, 14.408, 0), (ANVIL, 15.446, -9)], [(FORGE, 17.618, 0), (ANVIL, 17.006, -9)], [(FORGE, 15.050, 0), (ANVIL, 18.690, -9)])]
    F['bite'] = [lv(one(202103, 1.10, s, .36, 60, .1), .07, .42) for s in (.456, 1.849, 3.152, 4.456, 5.793)]
    F['tak'] = [lv(one(457585, 1., s, .12, 200, 9), .033, .25) for s in (2.528, 3.126, 5.966, 12.156, 12.749, 14.971, 18.687, 19.667)]
    F['rockS'] = [fin(.15, .5, .2, *L) for L in (
        [h(item2, 1.05), h(f7, 1.2, .55, .034, 3500), low(gnd, 1.1, .25)], [h(four, .9, 1, 0, 9000), h(f4, 1.05, .55, .034, 3500), dust(cr2, 1.05, .2, .003, 5000)], [h(fall, 1.2), h(four, 1.4, .55, .034, 3500), h(four, 1.05, .2, .055)],
        [h(two, 1.05, 1, 0, 3500), low(hit8, 1.5, .12)], [h(item, .75, 1, 0, 9000), h(fall, 1.05, .35, .007, 9000), dust(cr6, .9, .4, .025, 2000)], [h(fall, 1.05, 1, 0, 3500), h(f4, 1.4, .2, .021), h(three, 1.2, .55, .042, 3500)])]
    F['rockM'] = [fin(.22, .6, .36, *L) for L in (
        [h(item, .65, 1, 0, 3500), h(roll, .6, .2, .05, 3500), h(roll, .9, .2, .063, 9000), low(gnd2, .75, .9)], [h(brk2, .65, 1, 0, 3500), h(fall, .75, .2, .007, 3500), h(f4, .9, .55, .02), h(item, .9, .35, .07, 9000)], [h(f7, .9, 1, 0, 3500), low(gnd, .75, .9)],
        [h(brk2, .9, 1, 0, 3500), low(hit8, .9, .9), dust(cr, .7, .7, .012, 5000)], [h(fall, .55, 1, 0, 3500), h(four, .9, .35, .013, 3500), h(item, .75, .55, .026), low(gnd, .75, .9)], [h(brk2, .55), h(fall, .75, .2, .013, 3500), low(gnd, .9, .9)])]
    # 큰 바위가 땅에 박힌다: 낮고 무겁게 쿵, 밑에서 잔돌이 으스러진다 (더 낮추거나 길게 끌면 폭죽·대포 소리가 된다)
    F['rockL'] = [fin(.34, .95, .8, *L) for L in (
        [h(brk, .45, 1, 0, 9000), h(brk2, .85, .7, .006, 3500), low(gnd, .65, 1.2), dust(cr4, .7, .6, .015, 1800), dust(cr2, .75, .2, .06, 2600)], [h(brk, .55), h(brk2, .55, .5, .035), h(item2, .9, .5, .08, 3500), low(wall, .55, .9), dust(cr5, .7, .9, .015, 1800)],
        [h(brk2, .55, 1, 0, 3500), h(item, .55, .5, .006, 3500), low(gnd, .65, .9), dust(cr, .6, .4, .015, 1800)])]
    # 벽에서 떨어져 나온다: 쩍 갈라지고 짧게 부서진다
    F['tear'] = [fin(.24, .7, .42, *L) for L in (
        [h(brk, .9, 1, 0, 3500), low(gnd2, .7, .7), dust(cr4, .85, .5, .012), dust(cr3, .55, .5, .03, 2000)], [h(brk2, .5), h(item2, .8, .7), low(gnd3, .7, .7), dust(cr3, .55, 1.1), dust(cr4, .85, .6, .003, 2000)], [h(item, .8), low(gnd2, .9, .7), dust(cr5, .85, .5, .03, 3000), dust(cr, .45, 1, .03, 3000)],
        [h(brk, .75), low(gnd3, .7, .5), dust(cr4, .85, .9, 0, 3000)], [h(brk2, .8, 1, 0, 9000), low(wall, .7, .7), dust(cr2, .85, 1, .012), dust(cr, .65, 1, .012, 3000)])]
    # 큰 바위가 통째로 떨어져 나온다: 깊게 쩍, 쩌적 → 제 턱을 갈며 미끄러진다
    slide = lambda r, g: (gain(fade(lp(pitch(load('moving-boulder/move_boulder*.ogg'), r), 1500, 1)[:int(.55 * SR)], .04, .30), 1), g, .15)
    F['burst'] = [fin(.32, .95, 1., *L) for L in (
        [h(brk2, .4, 1, 0, 3500), h(brk, .45, .5, .006, 3500), low(gnd, .6, .7), dust(cr5, .8, .6, .004, 2600), h(item2, .55, .8, .06, 3500), dust(cr4, .7, .5, .07, 3000), slide(1., .15)],
        [h(item2, .7, 1, 0, 3500), h(three, .7, .5), low(grate, .6, .7), dust(cr, .8, .9, 0, 2600), h(brk2, .45, .8, .08, 3500), dust(cr2, .55, .5, .10, 2000), slide(.85, .15)],
        [h(brk2, .5, 1, 0, 3500), h(two, .55, .5), low(gnd, .9, .4), dust(cr, .45, .6, .004, 5000), h(brk2, .45, .8, .11, 3500), dust(cr3, .55, .8, .10, 2000), slide(.92, .15)])]
    # 둘레가 끊긴다: 뚝, 뚜둑. 아직 벽에 걸려 있다
    F['rip'] = [fin(.19, .7, .7, *L) for L in (
        [h(item, .7, 1, 0, 3000), low(grate, .75, .6), h(three, .7, .7, .05, 3000), h(item2, .85, .45, .17), h(two, .6, .44, .22), dust(cr5, .55, .7, 0, 2600)], [h(two, .5), low(grate, .9, .3), h(fall, .6, .7, .05, 3000), h(three, .7, .45, .14, 3000), h(brk, .5, .44, .21), dust(cr4, .45, .4, 0, 2600)])]
    # 들뜬 바위를 쳤을 때 속에서 나는 먹먹한 소리 · 틈에서 흘러내리는 부스러기
    F['loose'] = [fin(.20, .55, .3, *L) for L in ([low(gnd2, .7, 1), low(gnd, .62, .6), dust(cr, .6, .35, .004, 1600)], [low(gnd, .7, 1), low(wall, .7, .6), dust(cr5, .6, .4, .004, 1600)])]
    F['grit'] = [fin(.09, .5, .5, *L) for L in ([dust(cr4, .8, 1, 0, 3200), dust(cr2, .7, .6, .12, 3000)], [dust(cr2, .8, 1, 0, 3200), dust(cr4, .7, .6, .09, 3000)], [dust(cr, 1., 1, 0, 3200), dust(cr4, .9, .6, .14, 3000)])]
    pack(F, 'fx4')
def tune(bpm, secs, parts):
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        open(d + '/a.mid', 'wb').write(sting.midi(parts, bpm)); subprocess.run(['fluidsynth', '-ni', '-g', '0.9', '-r', str(SR), '-o', 'synth.reverb.level=0.5', '-F', d + '/a.wav', sting.SF, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); a = subprocess_mp3(d + '/a.wav')
    return a[:int(secs * SR)]
def subprocess_mp3(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(np.float64)
def save(a, name, q='5', extra=()):
    ch = 1 if a.ndim == 1 else a.shape[1]; p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', *extra, '-c:a', 'libmp3lame', '-q:a', q, f'{OUT}/{name}.mp3'], stdin=subprocess.PIPE); p.communicate(a.astype(np.float32).tobytes()); print(name, os.path.getsize(f'{OUT}/{name}.mp3') // 1024, 'KB')

def loop(a, secs, name, r, x=2.5, q='6'):
    """이음매 없는 둘레 소리: 끝을 처음에 겹쳐 섞고, 앞뒤로 0.25초씩 이어 붙여 둔다 (해독기의 앞 여백과 무관하게 돈다)"""
    n, m = int(secs * SR), int(x * SR); a = a[:n + m]; assert len(a) >= n + m, (name, len(a) / SR); w = np.sin(np.linspace(0, np.pi / 2, m)); w = w[:, None] if a.ndim > 1 else w
    b = a[:n].copy(); b[:m] = b[:m] * w + a[n:n + m] * w[::-1]; e = np.sqrt((b ** 2).mean()); b *= r / e; pk = np.abs(b).max(); lim = min(.9, r * 6); b = np.tanh(b / lim) * lim if pk > lim else b
    p = int(.25 * SR); save(np.concatenate([b[-p:], b, b[:p]]), name, q); LOOPS[name] = round(n / SR, 5)
LOOPS = {}
def loops():
    st = lambda f, ss=0, t=None: load(f, 2, ss, t)
    birds = st('park-ambiences/park_ambience_birds.wav', 58, 32); loop(hp(hp(birds, 420), 420), 27, 'amb_day', .05)
    wind = st('park-ambiences/park_ambience_wind.wav', 32, 40); loop(hp(wind, 90), 24, 'amb_wind', .05)
    loop(hp(st('cc0-nature*/x/09_Night_River_Crickets_Frogs.mp3', 60, 34), 260), 28, 'amb_night', .04)
    loop(hp(st('amb-rain-loop-1/*.wav', 5, 30), 60), 22, 'amb_rain', .07)
    loop(load('fireplace*/*.wav'), 22, 'amb_fire', .05)
    loop(hp(st('dripping*/*.flac'), 80), 17, 'amb_cave', .035, 2.4)
    json.dump(LOOPS, open(OUT + '/loops.json', 'w'), separators=(',', ':'))
def music():
    T = {'title': ('medieval-the-bards-tale/The_Bards_Tale.mp3', 0, None), 'inn': ('medieval-the-old-tower-inn/The_Old_Tower_Inn.mp3', 0, None), 'harvest': ('medieval-harvest-season/harvestseason*.mp3', 0, None), 'explore': ('medieval-exploration/Exploration*.mp3', 0, None), 'lament': ('fantasy-lament*/Lament_for_a_Warriors_Soul.mp3', 0, None), 'feast': ('medieval-rejoicing/Rejoicing*.mp3', 0, None), 'dance': ('medieval-minstrel-dance/Minstrel_Dance*.mp3', 0, None)}
    for k, (f, ss, t) in T.items():
        p = sorted(glob.glob(os.path.join(SRC, f)))[0]; e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
        I = float([l for l in e.split('\n') if 'I:' in l][-1].split()[1]); g = -20 - I
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-af', f'volume={g:.2f}dB,alimiter=limit=0.89:level=0', '-map_metadata', '-1', '-vn', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', f'{OUT}/m_{k}.mp3'], check=True); print(k, round(I, 1), 'LUFS', os.path.getsize(f'{OUT}/m_{k}.mp3') // 1024, 'KB')
for w in WHAT: globals()[w]()
