"""Writes everything the site loads into assets/world: python ship.py <out> [town] [rooms] [tex] [light]    (after cook.py and rooms.py)"""
import sys, os, json, pickle, glob, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image; import cook as K, blend as b
from pack import Bin, enc, yup, simpler
Image.MAX_IMAGE_PIXELS = None; OUT = sys.argv[1]; DO = sys.argv[2:] or ['town', 'rooms', 'tex', 'light']; os.makedirs(OUT, exist_ok=True); W = K.OUT; RN = 5.
OUTLINE = {'hinoki', 'darkplank', 'cedar'}
def zone(B, name, Z, lite):
    for (n, p), m in Z.items():
        if lite: m = dict(m, f=simpler(m['f'], m['p'], .003 if n in ('hinoki', 'timber') else .010))   # phones: tiny bevels and curves go, window bars stay
        if len(m['f']): B.mesh(name, n, m, p == 'lm' and 'l' in m, far=.04 if name == 'pagoda' else (.005 if n in ('hinoki', 'timber') else .025) if name.startswith('house') else 0)
def slices(a, step=14.):  # cut the land into strips across the path, so only what is near and in view is drawn
    y = a['p'][a['f']][:, :, 1].mean(1); k = np.floor((y + 20) / step).astype(int)
    for i in np.unique(k): f = a['f'][k == i]; u, inv = np.unique(f, return_inverse=True); yield int(i), dict({q: v[u] for q, v in a.items() if q in 'pntcl'}, f=inv.reshape(-1, 3))
def town(tier):
    D = K.load('town'); M, T = K.load('models'); B = Bin(); lite = tier == 'lo'
    for z in K.HOUSES: zone(B, z, D['zones'][z], lite)
    for z in K.MISC: zone(B, z, D['zones'][z], lite)
    for a in D['ground'][tier]: [B.mesh('land', 'ground', c, True, far=.05, edge=True) for _, c in slices(a)]
    for l, t in enumerate(['lo'] if lite else ['hi', 'lo']):
        for a in D['flags'][t]: [B.mesh('land', 'flag', c, True, far=.02 if t == 'lo' else 0, strip=k, lod=l) for k, c in slices(a)]
    for n, L in M.items():
        for i, x in enumerate(L[1:] if lite and len(L) > 1 else L):
            for mt, a in x: B.mesh('m:' + n, mt, a, lod=i)
    drop = dict(grass=2) if lite else {}
    for n, L in D['inst']['town'].items(): L = L[::drop.get(n.rstrip('0123456789'), 1)]; B.inst(n, L, 'town')
    for n, L in D['inst']['pagoda'].items(): B.inst(n, L, 'pagoda')
    for h, I in D['inst']['houses'].items(): [B.inst(n, L, 'house_' + h) for n, L in I.items()]
    i = D['info']; Y = lambda p: [round(float(q), 4) for q in (p[0], p[2], -p[1])]; e = dict(path=[Y(p) for p in i['path']], land=i['land'], pond=Y(i['pond']), near=[dict(of='house_' + q['of'], pos=Y(q['pos']), yaw=q['yaw']) for q in i['near']], houses=[{**{k: q[k] for k in ('id', 'yaw', 'side')}, **{k: Y(q[k]) for k in ('pos', 'door', 'noren', 'sign', 'label')}} for q in i['houses']], vol=dict(K.VOL), rn=RN); B.j['extra'] = e; B.write(f'{OUT}/town_{tier}.bin')
def rooms():
    R, LM, T = pickle.load(open(W + '/rooms.pkl', 'rb'))
    for n in ('3d', 'art', 'custom', 'design', 'hall'): B = Bin(); zone(B, n, R[n], 0); B.j['extra'] = dict(W=8.4, D=19., H=4.1, vol=dict(lo=[-4, .3, .15], hi=[4, 19.8, 3.6], n=[20, 44, 9])); B.write(f'{OUT}/room_{n}.bin')
    B = Bin(); [B.mesh(n, k, a) for n, L in R['stands'].items() for k, a in L]; B.write(f'{OUT}/stands.bin')
def fill(a):  # probes that ended up inside walls take the light of their neighbours
    a = a.astype('f8'); L = a.mean((-1, -2)); bad = L < np.percentile(L, 50) * .10; w = (~bad).astype('f8')[..., None, None]
    for _ in range(4):
        s = np.zeros_like(a); k = np.zeros_like(w)
        for ax in range(3):
            for d in (-1, 1): r = np.roll(a * w, d, ax); q = np.roll(w, d, ax); s += r; k += q
        g = (w == 0) & (k > 0); a = np.where(g, s / np.maximum(k, 1e-9), a); w = np.where(g, 1., w)
    return a
def volume(f, out, r):  # colour (average of six directions) and a direction vector
    a = fill(np.load(f)['map']); lum = a @ [.3, .55, .15]; m = a.mean(3); q = np.stack([lum[..., 0] - lum[..., 3], lum[..., 2] - lum[..., 5], -(lum[..., 1] - lum[..., 4])], -1) / 2 / np.maximum(m @ [.3, .55, .15], 1e-6)[..., None]; q = q / np.maximum(1, np.linalg.norm(q, axis=-1, keepdims=True) / 1.4); A = np.zeros((*m.shape[:3], 8), 'u1'); A[..., :3] = enc(m, r); A[..., 3] = 255; A[..., 4:7] = np.round((q / 1.4 * .5 + .5) * 255); A[..., 7] = 255; import gzip; z = np.concatenate([(np.diff(c.ravel().astype('i2'), prepend=0) & 255).astype('u1') for c in np.moveaxis(A[..., [0, 1, 2, 4, 5, 6]], -1, 0)]).tobytes(); open(out, 'wb').write(gzip.compress(z, 9, mtime=0)); print(os.path.basename(out), m.shape, os.path.getsize(out) // 1024, 'KB')
def lights():
    for n in K.HOUSES + ['misc', 'land'] + ['room_' + r for r in ('3d', 'art', 'custom', 'design')]:
        f = f'{W}/lm_{n}_dn.npz'; f = f if os.path.exists(f) else f'{W}/lm_{n}.npz'
        if not os.path.exists(f): print('missing', n); continue
        im = Image.fromarray(enc(np.load(f)['map'], RN)); hi = 2048; k = lambda w: (w, w * im.height // im.width); im.resize(k(hi), Image.BOX).save(f'{OUT}/lm_{n}.webp', quality=88, method=6); im.resize(k(1024), Image.BOX).save(f'{OUT}/lm_{n}_s.webp', quality=84, method=6)
    for n in ['volume'] + ['vol_' + r for r in ('3d', 'art', 'custom', 'design')]:
        if os.path.exists(f'{W}/lm_{n}.npz'): volume(f'{W}/lm_{n}.npz', f'{OUT}/{n}.bin', RN)
def tex():
    M, T = K.load('models'); D = K.load('town'); R, _, T2 = pickle.load(open(W + '/rooms.pkl', 'rb')); T = {**T, **T2}; used = {n for z in D['zones'].values() for n, _ in z} | {n for r in ('3d', 'art', 'custom', 'design', 'hall') for n, _ in R[r]} | {m for L in M.values() for x in L for m, _ in x} | {m for L in R['stands'].values() for m, _ in L} | {'moss', 'gravel', 'flag', 'cloth'}; mats = {}; done = set()
    big = {'fine_grained_wood', 'hinoki_planks', 'rock_surface', 'concrete_moss', 'gravel_floor'}
    def pair(key, d, nr, r, alpha=None, hi=1024, lin=False):
        A = Image.open(d); own = A.mode == 'RGBA'; al = A.getchannel('A') if own else Image.open(alpha).convert('L') if alpha else None
        if al:  # let leaf colour run a little past its edge, so small versions have no dark rim
            c = np.asarray(A.convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype('f'); m = (np.asarray(al.resize((1024, 1024), Image.LANCZOS)).astype('f') / 255)[..., None] ** 2; acc, wt = c * m, m.copy()
            for _ in range(6):
                acc = sum(np.roll(acc, s, x) for s in (-1, 1) for x in (0, 1)) / 4 * .98 + acc * .4; wt = sum(np.roll(wt, s, x) for s in (-1, 1) for x in (0, 1)) / 4 * .98 + wt * .4
            A = Image.fromarray(np.where(m > .6, c, np.where(wt > 1e-4, acc / np.maximum(wt, 1e-4), (c * m).sum((0, 1)) / m.sum())).clip(0, 255).astype('u1'))
        A = A.convert('RGB')
        for q, sz in (('', hi), ('_s', 1024 if key in ('rock_surface', 'rock_moss_set_01', 'rock_moss_set_02', 'blossom', 'woods') else 512)):
            im = A.resize((sz, sz), Image.LANCZOS)
            if al: im = im.convert('RGBA'); im.putalpha(al.resize((sz, sz), Image.LANCZOS))
            im.save(f'{OUT}/t_{key}{q}.webp', quality=80 if not q else 74, method=6)
            if nr: n = np.asarray(Image.open(nr).convert('RGB').resize((sz, sz), Image.LANCZOS)).copy(); n[..., 2] = np.asarray(Image.open(r).convert('L').resize((sz, sz), Image.LANCZOS)) if r else 190; Image.fromarray(n).save(f'{OUT}/t_{key}_n{q}.webp', quality=82 if not q else 76, method=6)
    for n in sorted(used - {'ground', 'woods', 'blossom'}):
        if n in T:
            k, d, leaf = T[n]; a = glob.glob(f'{b.PH}/m/{k}/*alpha*.png') if leaf else []; ng, rg = glob.glob(d.replace('_diff_', '_nor_gl_')), glob.glob(d.replace('_diff_', '_rough_')); key = os.path.basename(d).split('_diff')[0] + ('_a' if a else ''); mats[n] = dict(tex=key, color=(1, 1, 1), rough=.62 if leaf else .85, bump=1. if ng and not leaf else 0, leaf=bool(leaf and a))
            if key not in done: done.add(key); pair(key, d, ng[0] if ng and not leaf else None, rg[0] if rg else None, a[0] if a else None)
        else:
            t, c, r, bp = b.MATS[n]; mats[n] = dict(tex=t, color=c, rough=r, bump=bp)
            if t and t not in done: done.add(t); pair(t, f'{b.PH}/t/{t}_d.jpg', f'{b.PH}/t/{t}_n.jpg', f'{b.PH}/t/{t}_r.jpg', hi=2048 if t in big else 1024)
    mats['blossom'] = dict(tex='blossom', color=(1, 1, 1), rough=.7, bump=0, leaf=True); pair('blossom', W + '/blossom_d.png', None, None); mats['woods'] = dict(tex='woods', color=(1, 1, 1), rough=.9, bump=0, leaf=True)
    C = Image.new('RGBA', (1536, 1024)); N = Image.new('RGB', (1536, 1024), (128, 128, 128))
    for i in range(3):
        a = np.asarray(Image.open(f'{W}/wood{i}_col.png').convert('RGBA')).astype('f') / 255; c = np.clip(a[..., :3], 0, 1) ** (1 / 2.2); al = a[..., 3:]; mean = (c * al).sum((0, 1)) / al.sum(); c = np.where(al > .1, c, mean); C.paste(Image.fromarray((np.concatenate([c, al], -1) * 255).astype('u1')), (i * 512, 0)); n = np.asarray(Image.open(f'{W}/wood{i}_nor.png').convert('RGBA')).astype('f'); n = np.where(n[..., 3:] > 20, n[..., :3], 128); N.paste(Image.fromarray(np.stack([n[..., 0], n[..., 2], 255 - n[..., 1]], -1).astype('u1')), (i * 512, 0))
    for q, sz in (('', (1536, 1024)), ('_s', (768, 512))): C.resize(sz, Image.LANCZOS).save(f'{OUT}/t_woods{q}.webp', quality=82, method=6); N.resize(sz, Image.LANCZOS).save(f'{OUT}/t_woods_n{q}.webp', quality=78, method=6)
    json.dump(mats, open(OUT + '/mats.json', 'w'), separators=(',', ':')); print(len(mats), 'materials,', len(done), 'textures')
if 'town' in DO: [town(t) for t in ('hi', 'lo')]
if 'rooms' in DO: rooms()
if 'light' in DO: lights()
if 'tex' in DO: tex()
sz = lambda k: sum(os.path.getsize(f) for f in glob.glob(OUT + '/*') if k(f)) / 1e6; print('computer %.1f MB, phone %.1f MB (all places together)' % (sz(lambda f: not f.endswith('_s.webp') and '_lo' not in f), sz(lambda f: '_hi' not in f and (not f.endswith('.webp') or f.endswith('_s.webp')))))
