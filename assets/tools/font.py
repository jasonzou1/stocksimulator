# 像素字体：把 Fusion Pixel 12px Proportional SC（SIL OFL 1.1，© TakWolf）按 index.html 里真正出现的字裁成子集，
# 改名（OFL 的保留字体名条款：改过的版本不许再叫 Fusion Pixel）后以 base64 woff2 嵌进 <style id="pxfont">。
#   python3 -I font.py          重新裁字、写回 index.html
#   python3 -I font.py --check  只核对：页面里每个非 ASCII 字都在嵌进去的字体里，缺字退出码 1
# 字表 = index.html 里除字体本身以外的全部字符 + ASCII 可打印字符。新闻、公司名都由脚本里的模板拼出来，
# 所以模板里有的字就是游戏里可能出现的全部字。改了文案就要重跑一次（smoke.js 的 ⑪ 会拦住忘了重跑的）。
import base64, io, os, re, sys, tarfile, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.abspath(os.path.join(HERE, '..', '..', 'index.html'))
CACHE = os.path.join(HERE, '..', '.cache')
PKG = 'https://registry.npmjs.org/@fontsource/fusion-pixel-12px-proportional-sc/-/fusion-pixel-12px-proportional-sc-5.3.1.tgz'
WOFF2 = 'package/files/fusion-pixel-12px-proportional-sc-latin-400-normal.woff2'   # 名字叫 latin，其实是整套字
FAMILY = 'BRI Pixel'
BLOCK = re.compile(r'(<style id="pxfont"[^>]*>)(.*?)(</style>)', re.S)


def source():
    p = os.path.join(CACHE, 'fusion-pixel-12px-sc.woff2')
    if not os.path.exists(p):
        os.makedirs(CACHE, exist_ok=True)
        raw = urllib.request.urlopen(PKG, timeout=120).read()
        with tarfile.open(fileobj=io.BytesIO(raw)) as t:
            open(p, 'wb').write(t.extractfile(WOFF2).read())
    return p


def page_chars(html):
    body = BLOCK.sub(r'\1\3', html)
    return {c for c in body if ord(c) > 126}


def build():
    from fontTools import subset
    from fontTools.ttLib import TTFont
    html = open(HTML, encoding='utf-8').read()
    f = TTFont(source())
    cmap = f.getBestCmap()
    want = {chr(c) for c in range(32, 127)} | page_chars(html)
    have = ''.join(sorted(c for c in want if ord(c) in cmap))
    miss = ''.join(sorted(c for c in want if ord(c) not in cmap))
    opt = subset.Options()
    opt.flavor = 'woff2'; opt.hinting = False; opt.layout_features = []; opt.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opt.notdef_outline = False; opt.glyph_names = False
    sub = subset.Subsetter(opt)
    sub.populate(text=have)
    sub.subset(f)
    for rec in f['name'].names:            # 改名，版权和许可证那几条原样留着
        if rec.nameID in (1, 4, 16):
            rec.string = FAMILY
        elif rec.nameID in (3, 6):
            rec.string = 'BRI-Pixel-Regular'
    f['name'].setName('Subset of Fusion Pixel Font 12px Proportional SC (OFL-1.1), renamed per the Reserved Font Name clause',
                      10, 3, 1, 0x409)
    buf = io.BytesIO(); f.flavor = 'woff2'; f.save(buf)
    data = base64.b64encode(buf.getvalue()).decode()
    # covered / fallback 两行给 tests/smoke.js 的 ⑪ 读：页面里出现了这两行以外的字 = 改了文案没重跑这个脚本
    cov = ''.join(c for c in have if ord(c) > 126)
    css = ('\n/* 像素字体：Fusion Pixel 12px Proportional SC 的子集（SIL OFL 1.1，© 2022 TakWolf），按保留字体名条款改名 BRI Pixel。'
           '由 assets/tools/font.py 生成，别手改 */\n'
           f'/* covered:{cov.replace("*/", "")} */\n/* fallback:{miss} */\n'
           f'@font-face{{font-family:"{FAMILY}";src:url(data:font/woff2;base64,{data}) format("woff2");font-display:block}}\n')
    new = BLOCK.sub(lambda m: m.group(1) + css + m.group(3), html, count=1)
    if new == html and BLOCK.search(html) is None:
        raise SystemExit('index.html 里找不到 <style id="pxfont">')
    open(HTML, 'w', encoding='utf-8').write(new)
    print(f'{len(have)} 字 · woff2 {len(buf.getvalue())//1024} KB · base64 {len(data)//1024} KB · 字体里没有、走后备字体的：{miss or "无"}')


def check():
    from fontTools.ttLib import TTFont
    html = open(HTML, encoding='utf-8').read()
    m = BLOCK.search(html)
    b = re.search(r'base64,([A-Za-z0-9+/=]+)', m.group(2) if m else '')
    if not b:
        print('红：index.html 里没有嵌像素字体'); sys.exit(1)
    cmap = TTFont(io.BytesIO(base64.b64decode(b.group(1)))).getBestCmap()
    src = TTFont(source()).getBestCmap()
    lack = sorted(c for c in page_chars(html) if ord(c) not in cmap and ord(c) in src)
    if lack:
        print('红：这些字原字体里有、嵌进去的子集里没有（改了文案没重跑 font.py）：' + ''.join(lack)); sys.exit(1)
    print(f'绿：页面里的字都在嵌入的字体里（{len(cmap)} 个码位）')


if __name__ == '__main__':
    check() if '--check' in sys.argv else build()
