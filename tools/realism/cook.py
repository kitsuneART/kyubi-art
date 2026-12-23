"""Puts the village together and computes its night light.
python cook.py models | build | view <name ...> | bake <house_3d|house_art|house_custom|house_design|misc|land|volume> [size] [samples]      (KYU_PH scans, KYU_OUT working folder)"""
import sys, os, time, glob, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, mathutils as mu, blend as b
OUT = os.environ['KYU_OUT']; os.makedirs(OUT, exist_ok=True); GLOW = .55
HOUSES = ['house_3d', 'house_art', 'house_custom', 'house_design']; MISC = ['gates', 'pagoda', 'street']
UNMAPPED = ('paper', 'lamp', 'glass', 'granite', 'tile', 'metal', 'black', 'bamboo', 'shide', 'rope', 'shade', 'water2', 'scroll', 'brass', 'lacquer')
VOL = dict(u=(-16., 16., 64), y=(-14., 102., 232), w=(-.4, 9.2, 20))   # light volume: beside the path, along it, above the ground
save = lambda n, x: pickle.dump(x, open(f'{OUT}/{n}.pkl', 'wb'), 4); load = lambda n: pickle.load(open(f'{OUT}/{n}.pkl', 'rb'))
def split(Z):
    """pieces -> {(material, 'lm'|'vol'): arrays}"""
    M = {}
    for n, x in Z.items():
        if not x.p: continue
        A = x.arrays(); lm = np.zeros(len(A['p']), bool)
        for a, c, wh in x.ch: lm[a:a + c] = wh is not None and n not in UNMAPPED
        for part, k in (('lm', lm), ('vol', ~lm)):
            if not k.any(): continue
            f = A['f'][k[A['f'][:, 0]]]; ix = np.cumsum(k) - 1; M[(n, part)] = dict({q: A[q][k] for q in 'pntcu'}, f=ix[f], ch=[(ix[a], c, wh, w) for (a, c, wh), (w, _) in zip(x.ch, x.w) if k[a]])
    return M
def pack(ms, size=4096, pad=3):  # shelf packing; every piece gets the detail it was marked with
    C = []
    for m in ms: m['l'] = np.zeros_like(m['u']); C += [(m, a, c, w, hh, k) for a, c, (w, hh), k in m['ch']]
    WH = np.array([(w * k, hh * k) for _, _, _, w, hh, k in C])
    def run(d, write):
        q = np.maximum(2, WH * d); s, l = q.min(1), q.max(1); rt = q[:, 1] > q[:, 0]; o = np.lexsort((-l, -s)); x = y = sh = 0; lim = size - pad * 2
        for i in o:
            li, si = min(l[i], lim), s[i]
            if x + li + pad * 2 > size: x = 0; y += sh; sh = 0
            sh = max(sh, si + pad * 2)
            if y + sh > size: return False
            if write: m, a, c, w, hh, k = C[i]; r = rt[i]; u = m['u'][a:a + c] * [(si if r else li) / max(w, 1e-6), (li if r else si) / max(hh, 1e-6)]; u = u[:, ::-1] if r else u; m['l'][a:a + c] = (u + [x + pad, y + pad]) / size
            x += li + pad * 2
        return True
    lo, hi = 10, 700
    for _ in range(11): d = (lo + hi) / 2; lo, hi = (d, hi) if run(d, False) else (lo, d)
    run(lo, True); print('light map: %d pixels per metre, %d pieces' % (lo, len(C)), flush=True)
def material(n, TEXOF, glow):
    if n in TEXOF: k, d, leaf = TEXOF[n]; a = glob.glob(f'{b.PH}/m/{k}/*alpha*.png'); return b.leafmat(n, dict(d=d, leaf=leaf, a=a[0] if leaf and a else None), 1)
    if n == 'woods': m = bpy.data.materials.new(n); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.01, .02, .01, 1); return m
    return b.material('moss' if n == 'ground' else n, glow)
MA = {}
def mat(n, T):
    if n not in MA: MA[n] = material(n, T, GLOW)
    return MA[n]
def add(name, parts, T): return [b.mesh(f'{name}_{n}', dict(m, l=m.get('l', np.zeros((len(m['p']), 2)))), mat(n, T)) for n, m in parts]
def scatter(I, M, T, skip=(), tier=1):
    for n, L in I.items():
        if not L or n.rstrip('0123456789') in skip: continue
        src = add(n, M[n][min(tier, len(M[n]) - 1)], T); [bpy.context.scene.collection.objects.unlink(o) for o in src]
        for R, p, c in L:
            m = np.eye(4); m[:3, :3] = R; m[:3, 3] = p
            for o in src: q = bpy.data.objects.new(n, o.data); q.matrix_world = mu.Matrix(m); bpy.context.scene.collection.objects.link(q)
def scene(zones, inst, D, T, M, skip=(), tier=1, land=True):
    bpy.ops.wm.read_factory_settings(use_empty=True); MA.clear(); b.IM.clear(); O = {}
    for z in zones: O[z] = [(k, add(z, [(k[0], m)], T)[0]) for k, m in D['zones'][z].items()]
    for I in inst: scatter(I, M, T, skip, tier)
    if land: O['land'] = add('ground', [('ground', a) for a in D['ground']['hi']], T) + add('flag', [('flag', a) for a in D['flags']['lo']], T)
    return O
def joined(ms, T):
    k, F, I = 0, [], []
    for i, (_, m) in enumerate(ms): F.append(m['f'] + k); I.append(np.full(len(m['f']), i, 'i')); k += len(m['p'])
    o = b.mesh('bake', dict({q: np.concatenate([m[q] for _, m in ms]) for q in 'pntcl'}, f=np.concatenate(F)), mat(ms[0][0], T)); [o.data.materials.append(mat(n, T)) for n, _ in ms[1:]]; o.data.polygons.foreach_set('material_index', np.concatenate(I)); o.data.update(); return o
def bake(o, size, spp, margin=4):
    o.data.uv_layers.active = o.data.uv_layers['UV1']; im = bpy.data.images.new('lm', *size, float_buffer=True)
    for m in o.data.materials: N = m.node_tree.nodes; i = N.new('ShaderNodeTexImage'); i.image = im; u = N.new('ShaderNodeUVMap'); u.uv_map = 'UV1'; m.node_tree.links.new(u.outputs[0], i.inputs[0]); N.active = i
    s = b.cycles(spp); s.cycles.use_adaptive_sampling = False; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=margin, margin_type='EXTEND', use_clear=True); a = np.empty(size[0] * size[1] * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(size[1], size[0], 4)[::-1, :, :3].astype('f2')
def probes(P, spp):
    """light arriving from the six directions at every point: tiny triangles that see the scene but are not seen by it"""
    m = bpy.data.materials.new('probe'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.8, .8, .8, 1); dirs = np.concatenate([np.eye(3), -np.eye(3)]); tri = []
    for d in dirs: s = np.roll(d, 1); q = np.cross(d, s); tri.append(np.stack([d * .004 + .004 * (np.cos(a) * s + np.sin(a) * q) for a in (0, 2.094, 4.189)]))
    tri = np.array(tri); V = (P[:, None, None] + tri[None]).reshape(-1, 3); k = len(V); A = dict(p=V, n=np.tile(np.repeat(dirs, 3, 0), (len(P), 1)), t=np.zeros((k, 2)), c=np.ones((k, 3)), f=np.arange(k).reshape(-1, 3)); o = b.mesh('probes', A, m); c = o.data.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c; o.visible_diffuse = o.visible_shadow = False
    s = b.cycles(spp); s.cycles.use_adaptive_sampling = False; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; print('probes', len(P), flush=True); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS'); a = np.empty(k * 4, 'f'); o.data.color_attributes['bake'].data.foreach_get('color', a); return a.reshape(len(P), 6, 3, 4)[..., :3].mean(2).astype('f2')
VIEWS = {  # name: (standing: y along path, side, height) (looking at the same way), lens
 'gate': ((-13.5, .2, 4.6), (12, 0, 4.0), 26), 'start': ((4, .3, 1.85), (18, -3.2, 2.9), 24), '3d': ((10.8, 1, 1.75), (20.5, -8.2, 2.7), 24), 'pond': ((20.5, .5, 1.75), (30, 6, 1.2), 24), 'art': ((27.2, -1, 1.75), (37.5, 8.4, 2.8), 24), 'custom': ((45, 1, 1.75), (55.5, -8.4, 2.8), 24), 'design': ((62, -1, 1.75), (72.5, 8.6, 2.9), 24), 'end': ((74, 0, 2.), (99, -.5, 7), 24), 'top': ((-20, -14, 26), (34, 0, 2), 22)}
if __name__ == '__main__':
    what = sys.argv[1]; t = time.time()
    if what == 'models' and sys.argv[2:]: import models, garden; M, T = load('models'); M['sakura'] = models.sakura(); save('models', (M, {**T, **garden.TEXOF})); sys.exit(print('sakura', round(time.time() - t), 's'))
    if what == 'models': import models, garden; M = models.build(); save('models', (M, garden.TEXOF)); print(len(M), 'models', round(time.time() - t), 's')
    if what == 'build':
        import town; info, I = town.layout(); D = dict(info=info, inst=I, lamps=town.LAMPS, zones={z: split(x) for z, x in town.ZONES.items()}, ground=town.ground(), flags=town.flags())
        for z in HOUSES: pack([m for (n, p), m in D['zones'][z].items() if p == 'lm'])
        pack([m for z in MISC for (n, p), m in D['zones'][z].items() if p == 'lm']); save('town', D); print('built', round(time.time() - t), 's')
    if what in ('view', 'bake'): D = load('town'); M, T = load('models'); I = D['inst']; HI = I['houses']; print('loaded', round(time.time() - t), 's', flush=True)
    if what == 'view':
        scene(HOUSES + MISC, [I['town'], I['pagoda'], *HI.values()], D, T, M, (), 1); b.light('night', D['lamps'], True); print('scene', round(time.time() - t), 's', flush=True); L = D['info']['path']; ys = [p[1] for p in L]; at = lambda y, s, h: (float(np.interp(y, ys, [p[0] for p in L])) + s, y, float(np.interp(y, ys, [p[2] for p in L])) + h)
        for n in sys.argv[2:]: p, q, lens = VIEWS[n]; b.shot(f'{OUT}/v_{n}.png', at(*p), at(*q), lens, (960, 540), 12, 2.); print(n, round(time.time() - t), 's', flush=True)
    if what == 'bake':
        n = sys.argv[2]; size = int(sys.argv[3]); spp = int(sys.argv[4]); near = lambda q, r: [l for l in D['lamps'] if np.hypot(l[0] - q[0], l[1] - q[1]) < r]; b.BUMP = 0; no = ('tile', 'tilecap', 'grass', 'fir', 'chochin', 'fern', 'andon')
        if n in HOUSES:
            q = next(x for x in D['info']['houses'] if 'house_' + x['id'] == n)['pos']; Z = D['zones'][n]; D['zones'][n] = {k: m for k, m in Z.items() if k[1] != 'lm'}; scene([n], [{k: [x for x in v if np.hypot(x[1][0] - q[0], x[1][1] - q[1]) < 14] for k, v in I['town'].items()}], D, T, M, no); b.light('night', near(q, 16), False); r = bake(joined([(k[0], m) for k, m in Z.items() if k[1] == 'lm'], T), (size, size), spp)
        elif n == 'misc':
            Z = [(k, m) for z in MISC for k, m in D['zones'][z].items()]
            for z in MISC: D['zones'][z] = {k: m for k, m in D['zones'][z].items() if k[1] != 'lm'}
            scene(MISC, [I['town']], D, T, M, no); b.light('night', D['lamps'], False); r = bake(joined([(k[0], m) for k, m in Z if k[1] == 'lm'], T), (size, size), spp)
        elif n == 'land':
            G = D['ground']['hi']; D['ground'] = dict(hi=[]); scene(HOUSES + MISC, [I['town']], D, T, M, no); b.light('night', D['lamps'], False); r = bake(joined([('ground', a) for a in G], T), (size, size * 2), spp, 2)
        elif n == 'volume':
            scene(HOUSES + MISC, [I['town']], D, T, M, no); b.light('night', D['lamps'], False); import town; ax = [np.linspace(a, c, k) for a, c, k in (VOL['u'], VOL['y'], VOL['w'])]; W, Y, X = np.meshgrid(ax[2], ax[1], ax[0], indexing='ij'); P = np.stack([X.ravel() + town.px(Y.ravel()), Y.ravel(), W.ravel() + town.base(Y.ravel())], -1); r = []
            r = probes(P, spp).reshape(len(ax[2]), len(ax[1]), len(ax[0]), 6, 3)
        np.savez(f'{OUT}/lm_{n}.npz', map=r); print('BAKED', n, r.shape, float(r.astype('f').mean()), round(time.time() - t), 's', flush=True)
