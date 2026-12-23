"""전신 그림(-a 달리기, -c 슛 또는 다이빙)을 관절 부위로 나눠 한 줄에 담는다.
쓰기: python3 scripts/rig-parts.py  → public/art/{이름}-r.webp (8칸: 몸통, 뒤팔 위·아래, 앞팔 위·아래, 다리 위·아래, 다이빙 그림).
칸의 순서와 관절 자리는 src/game/ui/rig.ts 와 같아야 한다. 동작은 게임이 실시간으로 만든다."""
import glob, os, sys
from multiprocessing import Pool
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ART = os.path.join(os.path.dirname(__file__), "..", "public", "art")
W, H, K = 222, 240, 2            # 원본 크기, 계산할 때의 확대
CELL = (160, 172)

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
    cells = [parts["torso"], *parts["armN"], *parts["armF"], *parts["leg"], c]
    out = Image.new("RGBA", (CELL[0] * len(cells), CELL[1]), (0, 0, 0, 0))
    for i, f in enumerate(cells): out.paste(f.resize(CELL, Image.LANCZOS), (i * CELL[0], 0))
    return out

def write(k): sheet(k).save(f"{ART}/{k}-r.webp", quality=82, method=4)

if __name__ == "__main__":
    keys = sys.argv[1:] or sorted(os.path.basename(f)[:-7] for f in glob.glob(f"{ART}/*-c.webp"))
    with Pool() as pool: pool.map(write, keys)
    print(len(keys), "명")
