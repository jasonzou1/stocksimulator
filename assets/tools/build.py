# 把挑中的像素图拼成一张图集，连同 CSS 精灵类、favicon 一起写进 index.html：python3 -I build.py
# 挑图只在下面 ICONS / HEADS / MASCOT 三张表（名字 → raw/<任务>/<编号>）。图集另存 assets/atlas.png，挑中的单张存 assets/final/。
# 页面里用 <i class="spr ic-名字"></i>（头像 hd-、吉祥物 pt-）；--s 是放大倍数（像素图只按整数倍放大），默认 2；
# --ox / --oy 是从格子左上角往里偏几像素（只露吉祥物半身时用）。
import base64, io, os, re
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
A = os.path.abspath(os.path.join(HERE, '..'))
HTML = os.path.abspath(os.path.join(A, '..', 'index.html'))

ICONS = {   # 16×16，内容 12 像素居中（照项目方自己图标的画法）
    'chart': 'i1/04', 'pig': 'i1/01', 'paper': 'i1/02', 'ball': 'i1/07', 'rocket': 'i2/00', 'floppy': 'i2/05',
    'bswan': 'i2/02', 'glass': 'i2/03', 'cd': 'i3/00', 'globe': 'i3/01', 'cal': 'i3/06', 'cup': 'i3/03',
    'book': 'i4/00', 'gear': 'i4/01', 'bolt': 'i4/02', 'siren': 'i4/03', 'bull': 'i5/00', 'bear': 'i5/01',
    'wswan': 'i5/02', 'coins': 'i5/03', 'bubble': 'e1/00', 'beam': 'e1/01', 'oil': 'e1/02', 'wave': 'e1/03',
    'robot': 'e2/00', 'leaf': 'e2/01', 'mask': 'e2/02', 'bag': 'e2/03', 'storm': 'e3/00', 'compass': 'e3/01',
    'mega': 'e3/02', 'chat': 'e3/03',
    # 第二批（美股版）：回收站、音量、开收盘钟、联储大楼、法槌（监管）、ETF 篮子、放大镜（做空报告）、信封（8-K 公告）
    'trash': 'j1/00', 'speaker': 'j1/01', 'bell': 'j1/02', 'bank': 'j1/03', 'gavel': 'j2/40', 'basket': 'j2/01',
    'lens': 'j2/02', 'mail': 'j2/03',
}
HEADS = {   # 32×32 头像：五位对手 + 你（吉祥物的头，从 mb/00 裁）
    'zhang': 'r1/00', 'li': 'r1/02', 'wang': 'r1/03', 'bot': 'r2/00', 'qiang': 'r2/05', 'me': 'crop:mb/00',
}
MASCOT = {  # 64×64 吉祥物「韭菜酱」：mb 那一批 + 在 mb/00 上改出来的四种表情（x*），身子一模一样，只换脸
    'idle': 'mb/00', 'wave': 'mb/13', 'happy': 'mb/05', 'joy': 'mb/08', 'star': 'mb/09', 'peace': 'mb/03',
    'leek': 'mb/14', 'love': 'mb/15', 'cry': 'xc/01', 'shock': 'xs/00', 'worry': 'xw/00', 'sleep': 'xz/00',
    'blink': 'xb/00', 'talk': 'xt/00',      # 待机时眨眼、说话时张嘴：都在 mb/00 上只改脸
}
G = 2   # 图集里每格四周留的空白：放大后贴图边缘不会把隔壁格子的像素带进来


def load(ref, size):
    if ref.startswith('crop:'):
        im = Image.open(os.path.join(A, 'raw', ref[5:] + '.png')).convert('RGBA')
        bb = im.getbbox()
        cx = (bb[0] + bb[2]) // 2
        return im.crop((cx - 16, bb[1] - 1, cx + 16, bb[1] + 31))
    im = Image.open(os.path.join(A, 'raw', ref + '.png')).convert('RGBA')
    assert im.size == (size, size), (ref, im.size)
    return im


def build():
    # 前缀跟着表走，不按名字猜：图标和吉祥物都有 wave（金融海啸的浪 / 挥手），按名字猜会两格抢一个类名
    groups = [(ICONS, 16, 16, 'ic'), (HEADS, 32, 8, 'hd'), (MASCOT, 64, 6, 'pt')]     # (表, 格子边长, 每行几格, 类名前缀)
    placed, y = [], 0
    width = max(cols * (sz + 2 * G) for _, sz, cols, _ in groups)
    for tab, sz, cols, pre in groups:
        for n, (name, ref) in enumerate(tab.items()):
            x = (n % cols) * (sz + 2 * G) + G
            yy = y + (n // cols) * (sz + 2 * G) + G
            placed.append((f'{pre}-{name}', load(ref, sz), x, yy, sz))
        y += ((len(tab) + cols - 1) // cols) * (sz + 2 * G)
    atlas = Image.new('RGBA', (width, y), (0, 0, 0, 0))
    os.makedirs(os.path.join(A, 'final'), exist_ok=True)
    for name, im, x, yy, sz in placed:
        atlas.paste(im, (x, yy))
        im.save(os.path.join(A, 'final', name + '.png'))
    buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
    atlas.save(os.path.join(A, 'atlas.png'), optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode()
    W, H = atlas.size
    rules = [f'.spr{{--s:2;--w:16;--h:16;--ox:0;--oy:0;display:inline-block;flex:none;vertical-align:middle;width:calc(var(--w)*var(--s)*1px);height:calc(var(--h)*var(--s)*1px);'
             f'background:url(data:image/png;base64,{b64}) no-repeat calc((var(--x) + var(--ox))*var(--s)*-1px) calc((var(--y) + var(--oy))*var(--s)*-1px)/calc({W}px*var(--s)) calc({H}px*var(--s));image-rendering:pixelated}}']
    for name, im, x, yy, sz in placed:
        size = '' if sz == 16 else f';--w:{sz};--h:{sz}'
        rules.append(f'.{name}{{--x:{x};--y:{yy}{size}}}')
    css = ('\n/* 像素图集：assets/tools/build.py 生成，别手改。图是 PixelLab 照项目方自己画的皮肤 / 图标的画风生成的，'
           '挑图记录在 build.py 的 ICONS / HEADS / MASCOT */\n' + '\n'.join(rules) + '\n')
    html = open(HTML, encoding='utf-8').read()
    blk = re.compile(r'(<style id="atlas">)(.*?)(</style>)', re.S)
    if not blk.search(html):
        raise SystemExit('index.html 里找不到 <style id="atlas">')
    html = blk.sub(lambda m: m.group(1) + css + m.group(3), html, count=1)
    # favicon：吉祥物的头
    fb = io.BytesIO(); [p for p in placed if p[0] == 'hd-me'][0][1].save(fb, 'PNG', optimize=True)
    ico = f'<link rel="icon" id="favicon" href="data:image/png;base64,{base64.b64encode(fb.getvalue()).decode()}">'
    html = re.sub(r'<link rel="icon" id="favicon"[^>]*>', lambda m: ico, html, count=1)
    open(HTML, 'w', encoding='utf-8').write(html)
    print(f'atlas {W}×{H} · {len(buf.getvalue()) // 1024} KB · {len(placed)} 张')


if __name__ == '__main__':
    build()
