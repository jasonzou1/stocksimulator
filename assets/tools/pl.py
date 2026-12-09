# PixelLab v2 小客户端（只用标准库）。密钥只从环境变量 PIXELLAB_API_KEY 读，不打印、不落盘。
# 在 Claude Code 云端会话里，代理会替换 Authorization 头：PIXELLAB_API_KEY=dummy 就能跑。
import base64, hashlib, json, os, tempfile, time, urllib.request, urllib.error

BASE = 'https://api.pixellab.ai/v2'
LOG = os.environ.get('PIXELLAB_LOG') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'usage.log')


def req(method, path, body=None, timeout=180):
    key = os.environ.get('PIXELLAB_API_KEY')
    if not key:
        raise SystemExit('PIXELLAB_API_KEY 没设置（云端会话里设成 dummy，代理会换成真的）')
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, method=method,
                               headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(r, timeout=timeout) as resp:
                return resp.status, json.loads(resp.read().decode() or 'null')
        except urllib.error.HTTPError as e:
            txt = e.read().decode(errors='replace')
            if e.code == 429 and attempt < 3:      # 同时最多 4 个任务，第 5 个会 429：等一会儿再试
                time.sleep(20 * (attempt + 1)); continue
            try:
                return e.code, json.loads(txt)
            except Exception:
                return e.code, {'raw': txt[:500]}
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt < 3:
                time.sleep(5 * 2 ** attempt); continue
            return 0, {'raw': str(e)}


def b64(path):
    return base64.b64encode(open(path, 'rb').read()).decode()


def img(path, w=None, h=None):
    from struct import unpack
    raw = open(path, 'rb').read()
    W, H = unpack('>II', raw[16:24])
    o = {'image': {'type': 'base64', 'base64': base64.b64encode(raw).decode()}}
    o['width'], o['height'] = w or W, h or H
    return o


def poll(job, every=5, limit=900):
    t0 = time.time()
    while time.time() - t0 < limit:
        code, res = req('GET', '/background-jobs/' + job)
        if (res or {}).get('status') in ('completed', 'failed', 'cancelled', 'error'):
            return res
        time.sleep(every)
    return {'status': 'timeout'}


def images(res):
    """完成的 job 里所有 base64 图（字段名在不同接口里不一样，逐层找）。"""
    out = []

    def walk(o):
        if isinstance(o, dict):
            if o.get('type') == 'base64' and isinstance(o.get('base64'), str):
                out.append(o['base64']); return
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk((res or {}).get('last_response') or res)
    return out


def usage(res):
    lr = (res or {}).get('last_response') or {}
    return lr.get('usage') or (res or {}).get('usage')


def log(rec):
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(json.dumps(rec, ensure_ascii=False) + '\n')


def run(path, body, outdir, tag):
    """POST 一个后台任务，等它做完，把图按 00.png、01.png… 存进 outdir（去重）。返回张数。"""
    code, res = req('POST', path, body)
    job = (res or {}).get('background_job_id')
    if not job:
        log({'op': path, 'tag': tag, 'code': code, 'err': json.dumps(res, ensure_ascii=False)[:300]})
        print(tag, 'POST', code, json.dumps(res, ensure_ascii=False)[:300])
        return 0
    res = poll(job)
    os.makedirs(outdir, exist_ok=True)
    seen, n = set(), 0
    for b in images(res):
        raw = base64.b64decode(b)
        h = hashlib.md5(raw).hexdigest()
        if h in seen:
            continue
        seen.add(h)
        open(os.path.join(outdir, f'{n:02d}.png'), 'wb').write(raw)
        n += 1
    log({'op': path, 'tag': tag, 'desc': body.get('description'), 'n': n, 'status': res.get('status'), 'usage': usage(res)})
    print(tag, res.get('status'), n, 'images', usage(res))
    return n
