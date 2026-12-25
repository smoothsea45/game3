"""사람마다의 얼굴 설계표 (toon.Face가 읽는다). 맨얼굴만 보고도 누군지 알아야 한다: 얼굴형·눈매·코·입·눈썹을 함께 바꾼다. 자는 밀리미터, 눈높이가 0"""
import numpy as np
from toon import BASE, sm

def form(chin=0, point=1, jaw=1, cheek=1, temple=1, top=0, brow=0, muzzle=0, back=1):
    """바탕 머리에서 얼굴형 바꾸기: chin 턱이 내려온 mm(+ 길게), point 턱끝·jaw 턱뼈·cheek 볼·temple 관자놀이 폭 배수, top 정수리 높이, brow·muzzle 이마뼈·입 둘레가 나온 mm"""
    dn = lambda y: y - chin * sm(-30, -105, y) + top * sm(40, 130, y); ys, ks = [-112, -87, -60, -30, 5, 60, 131], [point, point * .4 + jaw * .6, jaw, cheek, temple * .5 + cheek * .5, temple, 1]
    front = [(z + brow * np.exp(-((y - 20) / 16) ** 2) + muzzle * np.exp(-((y + 62) / 24) ** 2), dn(y)) for z, y in BASE['front']]; side = [(x * np.interp(y, ys, ks), dn(y)) for x, y in BASE['side']]; return dict(front=front, side=side, back=[(45 + (z - 45) * back, dn(y)) for z, y in BASE['back']])

FACE = {
    # 주인공: 스무 살 안팎. 짧고 부드러운 턱, 크고 맑은 눈, 곧은 눈썹
    'hero': dict(D=dict(**form(chin=-5, point=.92, jaw=.95, cheek=.99), chin=-93, eye=dict(x=33.5, y=0, a=18.2, up=10.4, lo=8.0, inn=-1.9, out=1.6, pu=.47, pl=.58, nu=2.5, nl=2.1, inset=3.0), nose=dict(tip=-33, root=3, h=12, h0=1.0, w0=4.2, w1=6.4, drop=7, wing=1.4, wx=6.8, p=1.5), mouth=dict(y=-58, a=15.5, up=3.0, lo=4.2, corner=.9, muzzle=.8, lip=.75), scale=1.25),
        look=dict(tone=(.965, .800, .680), flush=.34, lips=.30, hair=(.33, .185, .105), brow=(.26, .145, .085), freckle=.0), iris=dict(r=(8.2, 9.4), c=(-1.0, .5), top=(.070, .028, .012), low=(.70, .31, .07), ring=(.035, .014, .010)),
        brows=[(11.5, 16.2, 1.7), (20, 18.6, 2.9), (34, 21.2, 2.8), (47, 19.6, 1.5), (55, 15.4, .3)], lash=dict(wide=(.9, 2.6), wing=(3.8, 1.2)), crease=3.6),
    # 마로 할아버지: 둥글고 넓은 얼굴, 주먹코, 처진 작은 눈, 큰 귀, 덥수룩한 흰 눈썹
    'maro': dict(D=dict(**form(chin=-9, point=1.18, jaw=1.13, cheek=1.09, temple=1.0, top=-8, brow=2.5, muzzle=1.5), chin=-90, eye=dict(x=33, y=0, a=14.5, up=6.6, lo=5.4, inn=.6, out=-2.4, pu=.42, pl=.52, nu=2.2, nl=2.1, inset=3.0), socket=(4.4, 20, 13), cheek=(5.5, 44, -28, 17, 13), nose=dict(tip=-34, root=2, h=19.5, h0=2.0, w0=6.4, w1=12.5, drop=11, wing=4.6, wx=13, p=1.25), mouth=dict(y=-63, a=17, up=2.6, lo=4.4, corner=.4, muzzle=1.2, lip=.7), brow=(34, 20), ear=(-16, 40, 1.24, 13), scale=1.34, neck=.95),
        look=dict(tone=(.925, .725, .600), flush=.36, lips=.35, nose=1.05, hair=(.90, .885, .85), brow=(.93, .92, .89), wrinkle=1, lash=(.30, .20, .17),
            lines=[([(15, -31, .2), (22, -38, 1), (27, -50, 1), (28, -60, .2)], 1.2, .55), ([(48, 1, .2), (54, 4, 1), (59, 8, .2)], .9, .5), ([(49, -3, .2), (55, -4, 1), (61, -3, .2)], .9, .5), ([(48, -7, .2), (54, -11, 1), (59, -15, .2)], .9, .5), ([(17, -10, .2), (26, -15, 1), (38, -15, 1), (46, -10, .2)], 1.0, .45), ([(2, 42, .6), (18, 44.5, 1), (34, 42, .2)], 1.0, .45), ([(2, 53, .6), (16, 55.5, 1), (30, 54, .2)], 1.0, .40), ([(2, 64, .6), (13, 66, 1), (24, 65, .2)], 1.0, .30), ([(4, 12, .2), (5, 18, 1), (4.5, 24, .2)], 1.0, .5)]),
        iris=dict(r=(6.6, 7.2), c=(-.6, .2), top=(.030, .040, .050), low=(.22, .32, .36), ring=(.015, .018, .022)),
        brows=[(9, 13.5, 3.2), (20, 19.5, 5.2), (34, 21.5, 5.4), (47, 17.5, 4.4), (57, 8.5, .8)], lash=dict(wide=(.7, 1.5), wing=(1.8, -1.2)), crease=3.0),
    # 가람: 서른 안팎의 서기. 길고 갸름한 얼굴, 가늘고 치켜 올라간 눈, 곧고 높은 코, 얇은 입
    'garam': dict(D=dict(**form(chin=4, point=.88, jaw=.90, cheek=.935, temple=.955, top=2), chin=-104, eye=dict(x=31.5, y=0, a=18.6, up=7.0, lo=5.4, inn=-3.0, out=3.2, pu=.50, pl=.60, nu=2.3, nl=2.0, inset=3.0), socket=(3.6, 20, 12), cheek=(1.6, 44, -30, 14, 16), nose=dict(tip=-38, root=8, h=13.2, h0=2.8, w0=4.3, w1=6.2, drop=7.5, wing=1.4, wx=6.6, p=1.2, hump=.6), mouth=dict(y=-66, a=15.5, up=2.2, lo=3.4, corner=-.4, muzzle=.6, lip=.6), brow=(34, 21), ear=(-16, 42, .95, 4), scale=1.18, neck=.80),
        look=dict(tone=(.950, .820, .735), flush=.10, lips=.24, hair=(.150, .145, .205), brow=(.10, .095, .13), lash=(.07, .055, .07), shade=(.74, .50, .47)),
        iris=dict(r=(6.8, 7.8), c=(-.8, .5), top=(.030, .030, .055), low=(.24, .28, .46), ring=(.012, .012, .022)),
        brows=[(11.5, 13.2, 1.1), (21, 16.0, 1.9), (35, 20.6, 1.9), (48, 22.6, 1.2), (57, 19.8, .25)], lash=dict(wide=(.8, 2.5), wing=(5.0, 2.6)), crease=2.8),
}
