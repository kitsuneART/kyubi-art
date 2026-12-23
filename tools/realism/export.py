"""Writes the page's files: python export.py <bakes dir> <site dir> [geo] [tex] [sky] [light]. GLB is gzipped; textures are WebP/JPG in two sizes."""
import sys, os, json, gzip, struct, pickle, glob, re, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); Image.MAX_IMAGE_PIXELS = None
import blend as b
BK, OUT = sys.argv[1:3]; DO = sys.argv[3:] or ['geo', 'tex', 'sky', 'light']; R = dict(night=5., day=4.); os.makedirs(OUT + '/hi', exist_ok=True); os.makedirs(OUT + '/lo', exist_ok=True)
enc = lambda a, r: (np.clip(a.astype('f') / r, 0, 1) ** (1 / 3) * 255 + .5).astype('u1')
def load(l): return pickle.load(open(f'{BK}/scene{l}.pkl', 'rb'))
def yup(p): return np.stack([p[:, 0], p[:, 2], -p[:, 1]], -1)
def calm(c, F, p, it=2):  # evens out leftover noise between neighbouring vertices that share a surface
    _, w = np.unique(np.round(p * 2000).astype('i8'), axis=0, return_inverse=True); w = w.ravel(); n = w.max() + 1; E = w[np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]]]; k = np.bincount(w, minlength=n)[:, None]; c = np.stack([np.bincount(w, c[:, i], n) for i in range(3)], -1) / k
    for _ in range(it): s = np.stack([np.bincount(E[:, 0], c[E[:, 1], i], n) + np.bincount(E[:, 1], c[E[:, 0], i], n) for i in range(3)], -1); d = np.bincount(E.ravel(), minlength=n)[:, None]; c = .45 * c + .55 * s / np.maximum(d, 1)
    return c[w]
def glb(M, bakes, f):
    J = dict(asset=dict(version='2.0', generator='kyubi realism'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}]); B = bytearray(); ma = {}
    def acc(a, ct, ty, norm=False, tgt=34962, mm=False):
        while len(B) % 4: B.append(0)
        a = np.ascontiguousarray(a); v = dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=tgt); st = a.strides[0]
        if tgt == 34962: v['byteStride'] = st
        J['bufferViews'].append(v); B.extend(a.tobytes()); x = dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a) if a.ndim > 1 else a.size, type=ty)
        if norm: x['normalized'] = True
        if mm: x['min'] = a[:, :3].min(0).tolist(); x['max'] = a[:, :3].max(0).tolist()
        J['accessors'].append(x); return len(J['accessors']) - 1
    def quant(a, n):
        lo = a.min(0); s = max(float((a.max(0) - lo).max()), 1e-6); q = np.zeros((len(a), n), 'u2'); q[:, :a.shape[1]] = np.round((a - lo) / s * 65535); return q, lo, s
    for (n, part), m in M.items():
        o = np.unique(m['f'].ravel(), return_index=True); order = o[0][np.argsort(o[1])]; re_ = np.full(len(m['p']), -1); re_[order] = np.arange(len(order)); F = re_[m['f']]; g = {k: m[k][order] for k in 'pntc'}; P = yup(g['p']); q, lo, s = quant(P, 4); N = np.zeros((len(P), 4), 'i1'); N[:, :3] = np.round(yup(g['n']) * 127); uv = g['t'] * [1, -1]; uq, ulo, us = quant(uv, 2); at = dict(POSITION=acc(q, 5123, 'VEC3', True, mm=True), NORMAL=acc(N, 5120, 'VEC3', True), TEXCOORD_0=acc(uq, 5123, 'VEC2', True)); c = np.full((len(P), 4), 255, 'u1'); c[:, :3] = np.clip(g['c'] / 3 * 255, 0, 255); at['_TINT'] = acc(c, 5121, 'VEC4', True)
        if 'l' in m: l = m['l'][order]; at['TEXCOORD_1'] = acc(np.round(np.clip(np.stack([l[:, 0], 1 - l[:, 1]], -1), 0, 1) * 65535).astype('u2'), 5123, 'VEC2', True)
        elif n not in ('glass', 'water2'):
            for k, B2 in bakes.items(): c = np.full((len(P), 4), 255, 'u1'); q2 = B2[n + '_' + part]; q2 = q2 if n in ('tile', 'lamp') or 'lea' in n or 'grass' in n or 'fern' in n else calm(q2.astype('f8'), m['f'], m['p'], 14 if n == 'paper' else 2); c[:, :3] = enc(q2[order], R[k]); at['_' + k.upper()] = acc(c, 5121, 'VEC4', True)
        if n not in ma: ma[n] = len(J['materials']); J['materials'].append(dict(name=n))
        ix = acc(F.ravel().astype('u4' if len(P) > 65535 else 'u2'), 5125 if len(P) > 65535 else 5123, 'SCALAR', tgt=34963); J['meshes'].append(dict(name=n + '_' + part, primitives=[dict(attributes=at, indices=ix, material=ma[n])])); J['nodes'].append(dict(mesh=len(J['meshes']) - 1, name=n + '_' + part, translation=lo.tolist(), scale=[s] * 3, extras=dict(uv=[*ulo.tolist(), us], part=part))); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    while len(B) % 4: B.append(0)
    J['buffers'][0]['byteLength'] = len(B); j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); d = struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x004E4942) + bytes(B); z = gzip.compress(d, 7); open(f, 'wb').write(z); print(f, 'raw %.1f MB, gz %.1f MB' % (len(d) / 1e6, len(z) / 1e6), flush=True)
def save(im, f, q, **k): im.save(f, quality=q, **k)
if 'geo' in DO:
    for l, d in (('', 'hi'), ('_lite', 'lo')):
        M, T, L = load(l); bk = {}
        for k in ('night', 'day'):
            f = f'{BK}/vertex_{k}{l}.npz'
            if os.path.exists(f): bk[k] = np.load(f)
            else: print('no bake yet', f); bk[k] = {n + '_' + p: np.full((len(m['p']), 3), .25) for (n, p), m in M.items()}
        glb(M, bk, f'{OUT}/{d}/house.bin')
if 'tex' in DO:
    PH = b.PH; M, T, L = load(''); meta = dict(range=R, lamps=[[float(x), float(z), float(-y), float(e)] for x, y, z, e in L], mats={}); used = {'moss' if n == 'ground' else n for n, p in M if p != 'plant'}
    big = {'fine_grained_wood', 'hinoki_planks', 'rock_surface', 'concrete_moss', 'gravel_floor', 'dark_wooden_planks'}
    def pair(t, d, nr, r, alpha=None, hi=1024, name=None):
        A = Image.open(d).convert('RGB'); 
        for q, sz in (('hi', hi), ('lo', 1024 if 'rock' in t else max(512, hi // 2))):
            im = A.resize((sz, sz), Image.LANCZOS) if A.width != sz else A
            if alpha: im = im.convert('RGBA'); im.putalpha(Image.open(alpha).convert('L').resize((sz, sz), Image.LANCZOS))
            im.save(f'{OUT}/{q}/{t}.webp', quality=84 if q == 'hi' else 78, method=5)
            if nr: n = np.asarray(Image.open(nr).convert('RGB').resize((sz, sz), Image.LANCZOS)).copy(); n[..., 2] = np.asarray(Image.open(r).convert('L').resize((sz, sz), Image.LANCZOS)) if r else 190; Image.fromarray(n).save(f'{OUT}/{q}/{t}_n.jpg', quality=86 if q == 'hi' else 82, subsampling=0)
    done = set()
    for n in sorted(used | {'gravel'}):
        t, c, r, bp = b.MATS[n]; meta['mats'][n] = dict(tex=t, color=c, rough=r, bump=bp)
        if t and t not in done: done.add(t); pair(t, f'{PH}/t/{t}_d.jpg', f'{PH}/t/{t}_n.jpg', f'{PH}/t/{t}_r.jpg', hi=2048 if t in big else 1024)
    Image.open(f'{PH}/t/scroll_d.jpg').save(f'{OUT}/hi/scroll.webp', quality=88); Image.open(f'{PH}/t/scroll_d.jpg').resize((256, 725)).save(f'{OUT}/lo/scroll.webp', quality=85); meta['mats']['scroll']['tex'] = 'scroll'; meta['mats']['scroll']['color'] = (1, 1, 1)
    plants = {n for n, p in M if p == 'plant'}
    for n, (k, d, leaf) in T.items():
        if n not in plants: continue
        a = [x for x in glob.glob(f'{PH}/m/{k}/*alpha*.png')] if leaf else []; ng = glob.glob(d.replace('_diff_', '_nor_gl_')); rg = glob.glob(d.replace('_diff_', '_rough_')); key = os.path.basename(d).split('_diff')[0] + ('_a' if a else ''); solid = not leaf; meta['mats'][n] = dict(tex=key, color=(1, 1, 1), rough=.62 if leaf else .85, bump=1. if ng and solid else 0, leaf=bool(leaf and a))
        if key not in done: done.add(key); pair(key, d, ng[0] if ng and solid else None, rg[0] if rg else None, a[0] if a else None, hi=1024)
    json.dump(meta, open(OUT + '/scene.json', 'w')); print('textures', {q: round(sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/{q}/*') if 'house' not in f) / 1e6, 1) for q in ('hi', 'lo')}, flush=True)
if 'sky' in DO:
    import bpy
    for k, f, gain in (('day', 'kloofendal_48d_partly_cloudy_puresky_4k', 1.),):
        i = bpy.data.images.load(f'{b.PH}/h/{f}.hdr'); w, h = i.size; a = np.empty(w * h * 4, 'f'); i.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1, :, :3][: int(h * .55)] * gain; im = Image.fromarray(enc(a, 4.)); im.save(f'{OUT}/hi/sky_{k}.webp', quality=88, method=5); im.resize((2048, im.height // 2), Image.LANCZOS).save(f'{OUT}/lo/sky_{k}.webp', quality=82)
if 'light' in DO:
    for w in ('atlas', 'ground'):
        for k in ('night', 'day'):
            f = f'{BK}/{w}_{k}.npz'
            if not os.path.exists(f): f = f'{BK}/q/{w}_{k}.npz'
            f = f.replace('.npz', '_dn.npz') if os.path.exists(f.replace('.npz', '_dn.npz')) else f
            if not os.path.exists(f): print('missing', w, k); Image.new('RGB', (8, 8), (110, 110, 110)).save(f'{OUT}/hi/{w}_{k}.webp'); Image.new('RGB', (8, 8), (110, 110, 110)).save(f'{OUT}/lo/{w}_{k}.webp'); continue
            a = np.load(f)['map'].astype('f'); im = Image.fromarray(enc(a, R[k])); im.save(f'{OUT}/hi/{w}_{k}.webp', quality=90, method=5); im.resize((min(2048, im.width // 2 if w == 'atlas' else 1024),) * 2, Image.BOX).save(f'{OUT}/lo/{w}_{k}.webp', quality=86); print(w, k, a.shape, float(np.percentile(a, 99.9)), flush=True)
