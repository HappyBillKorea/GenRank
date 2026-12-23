"""전신 그림 세 장(-a 달리기, -b 달리기, -c 슛 또는 다이빙)에서 관절을 나눠 경기 동작 24장을 만든다.
쓰기: python3 scripts/poses.py  → public/art/{이름}-m.webp (한 줄에 24칸). 칸의 뜻은 src/game/ui/moves.ts 와 같아야 한다."""
import glob, math, os, sys
from multiprocessing import Pool
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ART = os.path.join(os.path.dirname(__file__), "..", "public", "art")
W, H, K = 222, 240, 2            # 원본 크기, 계산할 때의 확대
CELL = (160, 172)
GROUND = 233

def cut(im, poly, soft=1.0):
    m = Image.new("L", (W * K, H * K), 0)
    ImageDraw.Draw(m).polygon([(x * K, y * K) for x, y in poly], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(soft))
    out = im.copy()
    out.putalpha(ImageChops.multiply(im.getchannel("A"), m))
    return out

# 필드 선수: 정면에 가까운 슛 그림(-c). 팔다리가 몸통과 떨어져 있어 깨끗하게 나뉜다.
FIELD = dict(
    torso=[(20, 0), (190, 0), (190, 84), (126, 82), (120, 92), (120, 112), (116, 122), (115, 150), (112, 158), (94, 158), (85, 140), (86, 118), (85, 98), (85, 80), (20, 77)],
    pelvis=(104, 144), shoulders=((80, 91), (118, 91)), hips=((100, 147), (109, 147)),
    armN=dict(up=[(84, 78), (90, 92), (80, 108), (62, 122), (46, 108), (66, 82)], low=[(66, 100), (62, 122), (40, 146), (18, 146), (24, 122), (50, 98)], j=((80, 91), (56, 110), (33, 137))),
    armF=dict(up=[(112, 78), (150, 84), (148, 106), (126, 106), (110, 98)], low=[(138, 84), (176, 90), (176, 112), (138, 108)], j=((118, 91), (142, 99), (164, 103))),
    leg=dict(up=[(88, 134), (122, 134), (126, 160), (125, 184), (118, 190), (104, 188), (98, 172), (88, 160)], low=[(98, 174), (126, 174), (124, 205), (140, 228), (140, 240), (92, 240), (94, 215), (100, 200)], j=((104, 147), (112, 181), (106, 226))),
)
# 골키퍼: 슛 그림이 없어 달리기 그림(-a)에서 나눈다. 앞팔은 가슴 앞에 둔 채로 쓴다.
KEEPER = dict(
    torso=[(60, 0), (200, 0), (200, 125), (140, 128), (136, 150), (118, 160), (98, 158), (96, 128), (100, 104), (98, 80), (60, 70)],
    pelvis=(112, 144), shoulders=((104, 90), (128, 92)), hips=((106, 147), (118, 147)),
    armN=dict(up=[(112, 74), (112, 100), (94, 104), (66, 108), (66, 84), (84, 74)], low=[(66, 92), (98, 98), (98, 140), (60, 140)], j=((104, 90), (80, 99), (80, 126))),
    armF=None,
    leg=dict(up=[(94, 134), (128, 140), (112, 170), (92, 190), (72, 176), (82, 156)], low=[(74, 170), (92, 186), (62, 220), (54, 240), (20, 240), (24, 205), (50, 194)], j=((106, 147), (82, 180), (46, 219))),
)
# 슛 그림의 팔 위치가 다른 선수: 비슷한 유니폼의 팔을 빌리고 몸통을 (dx, dy) 만큼 맞춘다.
BORROW = {"content-webtoons": ("content-gaming-mobile", 5, -8), "services-financial-banks": ("products-vehicles-cars", 0, 0), "services-travel-airlines": ("content-gaming-mobile", 0, 0)}

def moved(part, a0, a1, target, ang, mirror=False, dark=1.0):
    """part 의 a0 관절을 target 에 놓고, a0→a1 이 ang 도(0=아래, +=앞)를 향하게 돌린다."""
    if mirror:
        part = part.transpose(Image.FLIP_LEFT_RIGHT); a0 = (W - a0[0], a0[1]); a1 = (W - a1[0], a1[1])
    cur = math.atan2(a1[0] - a0[0], a1[1] - a0[1]); r = math.radians(ang) - cur
    c, s = math.cos(r), math.sin(r)
    # 화면(y 아래) 좌표에서 방향 (sin, cos) 을 r 만큼 돌리는 역변환
    ox, oy, tx, ty = a0[0] * K, a0[1] * K, target[0] * K, target[1] * K
    im = part.transform(part.size, Image.AFFINE, (c, -s, ox - c * tx + s * ty, s, c, oy - s * tx - c * ty), Image.BICUBIC)
    if dark != 1: 
        a = im.getchannel("A"); im = ImageEnhance.Brightness(im.convert("RGB")).enhance(dark).convert("RGBA"); im.putalpha(a)
    return im
def tip(p, a0, a1, ang):
    n = math.dist(a0, a1); return (p[0] + math.sin(math.radians(ang)) * n, p[1] + math.cos(math.radians(ang)) * n)
def rot(p, o, lean):
    r = math.radians(lean); dx, dy = p[0] - o[0], p[1] - o[1]
    return (dx * math.cos(r) - dy * math.sin(r), dx * math.sin(r) + dy * math.cos(r))

def build(rig, parts, p):
    """p: lean, legN/legF=(허벅지, 정강이), armN/armF=(위팔, 아래팔), air=뜬 높이, x"""
    R = rig["pelvis"]; lean = p.get("lean", 0)
    leg = rig["leg"]["j"]
    root = [111 + p.get("x", 0), 0]
    hip = [tuple(a + b for a, b in zip(root, rot(h, R, lean))) for h in rig["hips"]]
    low = -1e9
    for h, k in ((hip[0], "legN"), (hip[1], "legF")):
        kn = tip(h, leg[0], leg[1], p[k][0]); an = tip(kn, leg[1], leg[2], p[k][1]); low = max(low, an[1] + 8, kn[1] + 8)
    if p.get("sit"): low = max(low, hip[0][1] + 14)
    dy = GROUND - low - p.get("air", 0)
    root[1] += dy; hip = [(x, y + dy) for x, y in hip]
    sh = [tuple(a + b for a, b in zip(root, rot(h, R, lean))) for h in rig["shoulders"]]
    out = Image.new("RGBA", (W * K, H * K), (0, 0, 0, 0))
    def limb(at, key, src, spec, dark, mirror=False):
        u, l = p[key]; j = spec["j"]; kn = tip(at, j[0], j[1], u)
        out.alpha_composite(moved(src[1], j[1], j[2], kn, l, mirror, dark)); out.alpha_composite(moved(src[0], j[0], j[1], at, u, mirror, dark))
    fa = rig["armF"] or rig["armN"]
    if rig["armF"] or p.get("both"): limb(sh[1], "armF", parts["armF"], fa, .72)
    limb(hip[1], "legF", parts["leg"], rig["leg"], .68)
    if p.get("behind"): limb(sh[0], "armN", parts["armN"], rig["armN"], 1)
    limb(hip[0], "legN", parts["leg"], rig["leg"], 1) if p.get("under") else None
    t = parts["torso"]
    out.alpha_composite(moved(t, R, (R[0], R[1] + 10), root, -lean))
    if not p.get("under"): limb(hip[0], "legN", parts["leg"], rig["leg"], 1)
    if not p.get("behind"): limb(sh[0], "armN", parts["armN"], rig["armN"], 1)
    return out

def run(i, n, amp=1.08, lean=20, base=12, flex=88, elbow=88, air=5):
    f = 2 * math.pi * i / n; r = {}
    for key, ph in (("legN", f), ("legF", f + math.pi)):
        t = base + 44 * amp * math.sin(ph); r[key] = (t, t - 14 - flex * max(0, math.cos(ph - .25)) ** 1.2)
    for key, ph in (("armN", f + math.pi), ("armF", f)):
        u = -8 + 48 * amp * math.sin(ph); r[key] = (u, u + elbow)
    r.update(lean=lean, air=air * abs(math.sin(f)))
    return r
P = [run(i, 8) for i in range(8)] + [
    dict(lean=9, legN=(28, -10), legF=(-18, -34), armN=(-28, 36), armF=(34, 86)),                         # 8 대기
    dict(lean=12, legN=(36, -12), legF=(-20, -44), armN=(-34, 30), armF=(40, 92)),                        # 9 대기(낮게)
    dict(lean=-6, legN=(-52, -128), legF=(16, 0), armN=(62, 88), armF=(-62, -40), under=1),               # 10 다리 뒤로
    dict(lean=-14, legN=(70, 66), legF=(8, -4), armN=(-70, -46), armF=(66, 92)),                          # 11 임팩트
    dict(lean=-22, legN=(108, 100), legF=(-2, -14), armN=(-84, -70), armF=(74, 110), air=8),              # 12 팔로스루
    dict(lean=-30, legN=(74, 52), legF=(26, -62), armN=(-60, -30), armF=(60, 100)),                       # 13 태클 진입
    dict(lean=-52, legN=(84, 88), legF=(62, -30), armN=(-34, -20), armF=(20, 70), sit=1, x=-6),          # 14 슬라이딩
    dict(lean=34, legN=(-34, -74), legF=(44, -20), armN=(96, 118), armF=(70, 60), x=-10),                 # 15 휘청
    dict(lean=-6, legN=(34, -62), legF=(-14, -76), armN=(-158, -176), armF=(158, 176), air=16),           # 16 환호 도약
    dict(lean=-10, legN=(16, 4), legF=(-16, -20), armN=(-146, -190), armF=(140, 188)),                    # 17 환호 착지
] + [run(i, 4, .5, 25, 8, 46, 48, 1) for i in range(4)] + [                                               # 18-21 지친 달리기
    dict(lean=-4, legN=(58, 24), legF=(-6, -16), armN=(-58, -30), armF=(52, 80)),                         # 22 받기
    dict(lean=24, legN=(10, -4), legF=(-10, -20), armN=(150, -40), armF=(140, -30)),                      # 23 아쉬움
]
G = dict(enumerate(P)); 
for i, p in list(G.items()): G[i] = dict(p, lean=p["lean"] * .5 - (6 if i < 8 or 17 < i < 22 else 0))
G[8] = dict(lean=2, legN=(-30, 2), legF=(34, 2), armN=(-62, 24)); G[9] = dict(lean=6, legN=(-44, 10), legF=(48, -4), armN=(-74, -20))
G[13] = dict(lean=26, legN=(-40, -50), legF=(52, -10), armN=(60, 110)); G[16] = dict(P[16], lean=-10); G[17] = dict(P[17], lean=-12)

def sheet(key):
    load = lambda s: Image.open(f"{ART}/{key}-{s}.webp").convert("RGBA").resize((W * K, H * K), Image.LANCZOS)
    c = load("c"); keeper = c.getchannel("A").crop((0, 0, W * K, 70 * K)).getextrema()[1] < 128
    rig, src = (KEEPER, load("a")) if keeper else (FIELD, c)
    parts = {"torso": cut(src, rig["torso"]), "leg": [cut(src, rig["leg"][k]) for k in ("up", "low")], "armN": [cut(src, rig["armN"][k]) for k in ("up", "low")]}
    parts["armF"] = [cut(src, rig["armF"][k]) for k in ("up", "low")] if rig["armF"] else parts["armN"]
    if key in BORROW:
        donor, dx, dy = BORROW[key]
        d = Image.open(f"{ART}/{donor}-c.webp").convert("RGBA").resize((W * K, H * K), Image.LANCZOS)
        for a in ("armN", "armF"): parts[a] = [cut(d, rig[a][k]) for k in ("up", "low")]
        up = [(84, 0)] + rig["torso"][1:-1] if key == "content-webtoons" else rig["torso"]
        parts["torso"] = cut(ImageChops.offset(src, dx * K, dy * K), up)
    out = Image.new("RGBA", (CELL[0] * len(P), CELL[1]), (0, 0, 0, 0))
    for i in range(len(P)):
        if keeper and i in (14, 15): f = c if i == 14 else c.rotate(-24, Image.BICUBIC, center=(100 * K, 190 * K))
        elif i == 11 and not keeper: f = c
        else: f = build(rig, parts, G[i] if keeper else P[i])
        out.paste(f.resize(CELL, Image.LANCZOS), (i * CELL[0], 0))
    return out

def write(k): sheet(k).save(f"{ART}/{k}-m.webp", quality=66, method=4)

if __name__ == "__main__":
    keys = sys.argv[1:] or sorted(os.path.basename(f)[:-7] for f in glob.glob(f"{ART}/*-c.webp"))
    with Pool() as pool: pool.map(write, keys)
    print(len(keys), "명")
