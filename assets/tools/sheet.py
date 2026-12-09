# 把 raw/<任务名>/ 里的候选拼成一张带编号的总览图：python3 -I sheet.py <任务名> <倍数> [输出.png]
import os, sys
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, '..', 'raw')


def sheet(name, k, out=None, cols=None, bg=(255, 240, 248, 255)):
    d = os.path.join(RAW, name)
    fs = sorted(f for f in os.listdir(d) if f.endswith('.png'))
    ims = [Image.open(os.path.join(d, f)).convert('RGBA') for f in fs]
    w = max(i.width for i in ims) * k; h = max(i.height for i in ims) * k
    cols = cols or (8 if w <= 64 else 4 if w <= 128 else 4)
    rows = (len(ims) + cols - 1) // cols
    pad = 14
    S = Image.new('RGBA', (cols * (w + 6), rows * (h + pad + 4)), bg)
    dr = ImageDraw.Draw(S)
    for n, im in enumerate(ims):
        x = (n % cols) * (w + 6); y = (n // cols) * (h + pad + 4)
        big = im.resize((im.width * k, im.height * k), Image.NEAREST)
        S.paste(big, (x, y + pad), big)
        dr.text((x + 2, y), fs[n][:-4], fill=(60, 40, 80, 255))
    S.save(out or os.path.join(RAW, name + '.sheet.png'))
    return out or os.path.join(RAW, name + '.sheet.png')


if __name__ == '__main__':
    print(sheet(sys.argv[1], int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else None))
