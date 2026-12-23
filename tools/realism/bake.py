"""Light: bakes sky, bounced sun and lamps with Cycles. python bake.py <out> <day|night> <atlas|ground|vertex> [size] [spp]
   Pieces with a flat layout share one light map; tiles, stones, rocks and plants store light per vertex."""
import sys, os, time, glob; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pickle, bpy, numpy as np, blend as b, house as h, garden as g
GLOW = .55
def build():
    bpy.ops.wm.read_factory_settings(use_empty=True); h.roof(); h.body(); h.engawa(); h.room(); h.chochin(h.V(-.91, -.92, 2.5)); h.chochin(h.V(2.73, -.92, 2.5)); g.garden(); gr = g.ground(); g.seed(11); M = {}
    for n, x in h.G.items():
        A = x.arrays(); lm = np.zeros(len(A['p']), bool)
        for a, c, wh in x.ch: lm[a:a + c] = wh is not None and n not in ('paper', 'lamp', 'glass', 'granite', 'scroll', 'water2')
        for part, k in (('lm', lm), ('vx', ~lm)):
            if not k.any(): continue
            f = A['f'][k[A['f'][:, 0]]]; id = np.cumsum(k) - 1; M[(n, part)] = dict({q: A[q][k] for q in 'pntcu'}, f=id[f], ch=[(id[a], c, wh, A['p'][a:a + c].mean(0)) for a, c, wh in x.ch if k[a]])
    for n, x in g.PLANTS.items(): M[(n, 'plant')] = x.arrays()
    M[('ground', 'gr')] = gr; pack([m for (n, p), m in M.items() if p == 'lm']); return M
def pack(ms, size=4096, pad=3):  # shelf packing; far garden walls get fewer pixels
    C = []
    for m in ms:
        m['l'] = np.zeros_like(m['u'])
        for a, c, (w, hh), at in m['ch']: far = abs(at[0]) > 6 or at[1] > 6.6 or abs(at[1]) > 1e9; C.append((m, a, c, w, hh, .3 if far else 1. if at[1] < 3.7 and at[2] < 3.4 else .6))
    def run(d, write):
        R = []
        for i, (m, a, c, w, hh, k) in enumerate(C): W, H = max(2, w * d * k), max(2, hh * d * k); R.append((min(W, H), max(W, H), H > W, i))
        R.sort(key=lambda r: (-r[0], -r[1])); x = y = 0; sh = 0
        for s, l, rot, i in R:
            if x + l + pad * 2 > size: x = 0; y += sh; sh = 0
            sh = max(sh, s + pad * 2)
            if y + sh > size: return False
            if write: m, a, c, w, hh, k = C[i]; u = m['u'][a:a + c] * [(l if not rot else s) / max(w, 1e-6), (s if not rot else l) / max(hh, 1e-6)]; u = u[:, ::-1] if rot else u; m['l'][a:a + c] = (u + [x + pad, y + pad]) / size
            x += l + pad * 2
        return True
    lo, hi = 20, 600
    for _ in range(14): d = (lo + hi) / 2; lo, hi = (d, hi) if run(d, False) else (lo, d)
    run(lo, True); print('light map: %d pixels per metre, %d pieces' % (lo, len(C)), flush=True)
def cached():  # building takes a while: keep the result next to the bakes
    f = f"{os.environ.get('KYU_CACHE', '/tmp')}/scene{'_lite' if h.LITE else ''}.pkl"
    if os.path.exists(f): bpy.ops.wm.read_factory_settings(use_empty=True); M, g.TEXOF, L = pickle.load(open(f, 'rb')); h.LAMPS[:] = L; return M
    M = build(); pickle.dump((M, g.TEXOF, h.LAMPS), open(f, 'wb')); return M
def blender(M, kind, sun, want):
    O = {}; J = []
    for (n, p), m in M.items():
        if p == 'plant': k, d, leaf = g.TEXOF[n]; a = glob.glob(f'{b.PH}/m/{k}/*alpha*.png'); mat = b.leafmat(n, dict(d=d, leaf=leaf, a=a[0] if leaf and a else None), 1)
        else: mat = b.material('moss' if n == 'ground' else n, GLOW if kind == 'night' else 0.)
        if want((n, p)): J.append(((n, p), m, mat))
        else: O[(n, p)] = b.mesh(n + '_' + p, m, mat)
    k = 0; F, mi = [], []
    for i, (_, m, _) in enumerate(J): F.append(m['f'] + k); mi.append(np.full(len(m['f']), i, 'i')); k += len(m['p'])
    o = b.mesh('bake', dict({q: np.concatenate([m[q] for _, m, _ in J]) for q in 'pntc'}, l=np.concatenate([m.get('l', np.zeros((len(m['p']), 2))) for _, m, _ in J]), f=np.concatenate(F)), J[0][2]); [o.data.materials.append(x[2]) for x in J[1:]]; o.data.polygons.foreach_set('material_index', np.concatenate(mi)); o.data.update()
    b.light(kind, h.LAMPS, False)
    J0 = o
    if sun: bg = bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[1].default_value = 0; import mathutils as mu; l = bpy.data.lights.new('sun', 'SUN'); l.energy = 9; l.angle = .02; l.color = (1, .87, .70); o = bpy.data.objects.new('sun', l); bpy.context.scene.collection.objects.link(o); o.rotation_euler = mu.Vector(b.SUN['day']).to_track_quat('Z', 'Y').to_euler()
    return J0, [(x[0], len(x[1]['p'])) for x in J]
if __name__ == '__main__':
    out, kind, what = sys.argv[1:4]; size = int(sys.argv[4]) if len(sys.argv) > 4 else 1024; spp = int(sys.argv[5]) if len(sys.argv) > 5 else 16; os.makedirs(out, exist_ok=True); t = time.time(); M = cached(); print('built', round(time.time() - t), 's', flush=True); res = {}
    for sun in ((False, True) if kind == 'day' else (False,)):
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        b.BUMP = 0; o, parts = blender(M, kind, sun, lambda k: k[0] not in ('glass', 'water2') and k[1] in dict(atlas=('lm',), ground=('gr',), vertex=('vx', 'plant'))[what]); sel = [o]; s = b.cycles(spp); s.cycles.use_adaptive_sampling = False; bpy.ops.object.select_all(action='DESELECT'); pf = {'INDIRECT'} if sun else {'DIRECT', 'INDIRECT'}
        if what == 'vertex':
            for o in sel: c = o.data.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c; o.select_set(True)
            bpy.context.view_layer.objects.active = sel[0]; bpy.ops.object.bake(type='DIFFUSE', pass_filter=pf, target='VERTEX_COLORS')
            for o in sel: a = np.empty(len(o.data.vertices) * 4, 'f'); o.data.color_attributes['bake'].data.foreach_get('color', a); a = a.reshape(-1, 4)[:, :3]; k = 0
            for (n, p), c in parts: res[n + '_' + p] = res.get(n + '_' + p, 0) + a[k:k + c]; k += c
        else:
            o.data.uv_layers.active = o.data.uv_layers['UV1']; im = bpy.data.images.new('lm', size, size, float_buffer=True)
            for m in o.data.materials: N = m.node_tree.nodes; i = N.new('ShaderNodeTexImage'); i.image = im; u = N.new('ShaderNodeUVMap'); u.uv_map = 'UV1'; m.node_tree.links.new(u.outputs[0], i.inputs[0]); N.active = i
            o.select_set(True); bpy.context.view_layer.objects.active = sel[0]; bpy.ops.object.bake(type='DIFFUSE', pass_filter=pf, margin=4, margin_type='EXTEND', use_clear=True); a = np.empty(size * size * 4, 'f'); im.pixels.foreach_get(a); res['map'] = res.get('map', 0) + a.reshape(size, size, 4)[::-1, :, :3]
        print(kind, what, 'sun' if sun else 'sky/lamps', round(time.time() - t), 's', flush=True)
    if 'map' in res: res['map'] = res['map'].astype('f2')
    np.savez(f"{out}/{what}_{kind}{'_lite' if h.LITE else ''}.npz", **res)
