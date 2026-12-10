# 百日行情的像素素材：一次生成，挑图另做（pick.py）。
#   PIXELLAB_API_KEY=dummy python3 -I gen.py [任务名…]      不给名字 = 全部；raw/<任务名>/ 里已经有图的跳过，不重复花额度
# 第一批图（ICONS / MASCOT / HEADS）的画风参照是项目方另一个游戏（heiwabouken 仓库，私有）里自己画的皮肤和图标，
# 没有搬进这个公开仓库：要重跑那几样，HEIWA=那个仓库的本地路径。EDITS 只用 raw/ 里已经生成的图，不需要它。
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pl

RAW = os.path.join(HERE, '..', 'raw')
REF = os.path.join(HERE, '..', '.cache', 'refs')                 # 皮肤裁出来的头像参照，临时文件，不进仓库
HEIWA = os.environ.get('HEIWA')


def heiwa(*parts):
    if not HEIWA:
        sys.exit('这个任务的画风参照在 heiwabouken 仓库里：HEIWA=/path/to/heiwabouken PIXELLAB_API_KEY=dummy python3 -I gen.py ' +
                 ' '.join(sys.argv[1:]))
    return os.path.join(HEIWA, 'assets', *parts)


# 项目方图标的 51 色（palette.json，从 heiwabouken 的 icon-candidates/tools 抄过来的）+ 蒸汽波那几样（粉、薰衣草、青、柠檬黄）
PAL = json.load(open(os.path.join(HERE, 'palette.json'))) + \
    ['#ff9de2', '#c5a3ff', '#8ff5ff', '#fff3a1', '#ff71ce', '#7a5cff', '#4fd1c5', '#ffffff']

ICON_STYLE = ('tiny 12x12 inventory icon hand-drawn in Aseprite: 1px dark plum outline (#2f2338) around every shape, '
              'flat pastel fills, at most one lighter highlight tone, no gradients, no dithering, no anti-aliasing, '
              'chunky simple readable silhouette, centered')
CHAR_STYLE = ('cute chibi pixel art exactly like the references: big head, small body, soft pastel colours, '
              'outlines coloured darker than their fill (never pure black), flat shading with one shadow tone, '
              'no dithering, no anti-aliasing, full body, front view, centered')
HEAD_STYLE = ('cute chibi pixel art head and shoulders like the references: soft pastel colours, outlines darker than the fill '
              '(never pure black), flat shading, big simple eyes, no dithering, no anti-aliasing, centered')

MASCOT_REFS = ['吉萝丝-白色水手服', '少诺-雪兔', '艾格莉特-海边假日', '月满免-魔法疗愈']
ICON_REFS = ['chest', 'tarot', 'crown', 'sleep']
NUM = {2: 'these two', 3: 'these three', 4: 'these four'}


def several(items):
    if len(items) == 1:
        return items[0]
    return f'one single item per image, each image randomly shows exactly one of {NUM[len(items)]}: ' + ', '.join(items)


ICONS = {   # 一次请求四样，颜色家族尽量不撞，好分拣
    'i1': ['a retro lavender CRT computer monitor showing a tiny red and green candlestick chart', 'a pink piggy bank',
           'a folded cream newspaper with a red headline', 'a purple crystal ball on a golden stand'],
    'i2': ['a red rocket flying upward with an orange flame', 'a mint green 3.5 inch floppy disk',
           'a cute black swan', 'a golden hourglass with pink sand'],
    'i3': ['a shiny silver CD-ROM disc with rainbow reflections', 'a blue earth globe on a small stand',
           'a tear-off calendar page with a red star', 'a golden trophy cup'],
    'i4': ['an open pink book with a white question mark', 'a lavender gear cog', 'a yellow lightning bolt',
           'a red alarm siren light'],
    'i5': ['a cute pink bull head with little horns', 'a cute mint green bear head', 'a white swan with a yellow beak',
           'a stack of gold coins'],
    'e1': ['an iridescent soap bubble with an @ sign inside', 'an orange steel I-beam girder', 'a black oil drop',
           'a big blue ocean wave'],
    'e2': ['a cute white robot head with a cyan antenna', 'a green leaf with a tiny white wind turbine',
           'a white medical face mask', 'a pink shopping bag with a heart'],
    'e3': ['a grey storm cloud with a yellow percent sign', 'a brown compass with a red needle',
           'a red and white megaphone', 'a lavender speech bubble with three dots'],
}
# 第二批图标（美股版）：画风参照换成这个仓库里第一批挑中的图标（assets/final/ic-*.png），不再需要 heiwabouken
ICONS2 = {
    'j1': ['a lavender trash bin with a lid', 'a white speaker with three pink sound waves',
           'a golden bell with a red ribbon', 'a white classical bank building with columns and a pink triangular roof'],
    'j2': ['a brown wooden judge gavel', 'a wicker basket full of tiny colorful bar chart blocks',
           'a magnifying glass with a pink handle', 'a cream envelope with a red wax seal'],
}
LOCAL_ICON_REFS = ['pig', 'cup', 'gear', 'book']
HEADS = {
    'r1': ['chibi head of a kind old man with grey hair, a flat cap and a small grey mustache',
           'chibi head of a young guy with spiky red hair and a white sports headband',
           'chibi head of a bald old man with round glasses and a white beard'],
    'r2': ['chibi head of a cute boxy silver robot with glowing cyan eyes',
           'chibi head of a cool guy with slicked back black hair, pink sunglasses and a gold chain'],
}
MASCOT = {
    'ma': 'original chibi girl mascot: long mint green twin tails whose tips turn darker green like chive leaves, '
          'a small two-leaf green sprout growing on top of her head, big friendly eyes, pastel pink oversized hoodie '
          'with a small white heart on the chest, white shorts, pink shoes, standing, cheerful smile',
    'mb': 'original chibi girl mascot: short mint green bob hair with a green chive sprout ahoge on top, '
          'big lavender headphones around her neck, pastel pink sailor uniform with a mint ribbon, '
          'white socks, standing, happy smile',
}


# 吉祥物「韭菜酱」选的是 mb（mb 那一批本身就带了笑、欢呼、星星眼、拿韭菜……）；缺的哭、吓到、发愁、犯困
# 用 edit-images-v2 在 mb 的四张上改表情：同一个人、姿势跟着原图走
EDIT_BASES = ['mb/00', 'mb/06', 'mb/05', 'mb/12']
EDITS = {
    'xc': 'same girl crying: big tears streaming down her cheeks, sad frowning mouth, eyebrows tilted down, keep her outfit and hair exactly',
    'xs': 'same girl shocked: wide open round eyes with tiny pupils, small open mouth, a blue sweat drop beside her head, keep her outfit and hair exactly',
    'xw': 'same girl worried: nervous wavy mouth, eyebrows raised, a blue sweat drop on her head, keep her outfit and hair exactly',
    'xz': 'same girl sleepy: eyes closed, a small drool bubble, a tiny "z z" above her head, keep her outfit and hair exactly',
}


# 眨眼、说话两帧：只在 mb/00（待机那张）上改，桌宠待机时眨眼、说话时张嘴
EDIT_BASES2 = ['mb/00']
EDITS2 = {
    'xb': 'same girl blinking: both eyes closed as two short curved lines, gentle smile, keep her outfit, pose and hair exactly',
    'xt': 'same girl talking: eyes open, small round open mouth as if saying a word, keep her outfit, pose and hair exactly',
}


def heads_refs():
    """项目方皮肤的头部裁成 32×32，当头像的画风参照。"""
    from PIL import Image
    out = []
    os.makedirs(os.path.join(REF, 'head32'), exist_ok=True)
    for n in MASCOT_REFS:
        im = Image.open(heiwa('skin', n + '.png')).convert('RGBA')
        x0 = (im.width - 32) // 2
        p = os.path.join(REF, 'head32', n + '.png')
        im.crop((x0, 4, x0 + 32, 36)).save(p)
        out.append(p)
    return out


def jobs(want):
    J = {}
    for k, items in ICONS.items():
        if k not in want:
            continue
        J[k] = ('/generate-with-style-v2', {
            'description': several(items),
            'style_images': [pl.img(heiwa('icon-candidates', 'v2', 'ref16', r + '.png')) for r in ICON_REFS],
            'style_description': ICON_STYLE, 'no_background': True,
            'target_palette': {'colors': PAL, 'name': 'pastel vaporwave icons', 'max_colors': 8}})
    for k, desc in MASCOT.items():
        if k not in want:
            continue
        J[k] = ('/generate-with-style-v2', {
            'description': desc,
            'style_images': [pl.img(heiwa('skin', r + '.png')) for r in MASCOT_REFS],
            'style_description': CHAR_STYLE, 'no_background': True})
    hr = None
    for k, items in HEADS.items():
        if k not in want:
            continue
        hr = hr or heads_refs()
        J[k] = ('/generate-with-style-v2', {
            'description': several(items),
            'style_images': [pl.img(p) for p in hr],
            'style_description': HEAD_STYLE, 'no_background': True})
    for k, items in ICONS2.items():
        if k not in want:
            continue
        J[k] = ('/generate-with-style-v2', {
            'description': several(items),
            'style_images': [pl.img(os.path.join(HERE, '..', 'final', 'ic-' + r + '.png')) for r in LOCAL_ICON_REFS],
            'style_description': ICON_STYLE, 'no_background': True,
            'target_palette': {'colors': PAL, 'name': 'pastel vaporwave icons', 'max_colors': 8}})
    for k, desc in EDITS2.items():
        if k in want:
            J[k] = ('/edit-images-v2', {
                'method': 'edit_with_text', 'description': desc, 'no_background': True,
                'image_size': {'width': 64, 'height': 64},
                'edit_images': [pl.img(os.path.join(RAW, b + '.png')) for b in EDIT_BASES2]})
    for k, desc in EDITS.items():
        if k in want and all(os.path.exists(os.path.join(RAW, b + '.png')) for b in EDIT_BASES):
            J[k] = ('/edit-images-v2', {
                'method': 'edit_with_text', 'description': desc, 'no_background': True,
                'image_size': {'width': 64, 'height': 64},
                'edit_images': [pl.img(os.path.join(RAW, b + '.png')) for b in EDIT_BASES]})
    return J


def main(names):
    every = [*ICONS, *ICONS2, *MASCOT, *HEADS, *EDITS, *EDITS2]
    todo = [k for k in (names or every) if not (os.path.isdir(os.path.join(RAW, k)) and os.listdir(os.path.join(RAW, k)))]
    J = jobs(set(todo))
    print('todo', todo)
    with ThreadPoolExecutor(4) as ex:            # 同时最多 4 个后台任务
        for k, n in zip(todo, ex.map(lambda k: pl.run(J[k][0], J[k][1], os.path.join(RAW, k), k), todo)):
            pass


if __name__ == '__main__':
    main(sys.argv[1:])
