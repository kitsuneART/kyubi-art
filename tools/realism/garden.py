"""The garden round the sample house: ground, pond, stepping stones, scanned rocks and plants, stone lantern, water basin, garden wall."""
import bpy, os, mathutils as mu
from geo import *
from house import stone, disc, tiles, LAMPS, nz2
import house as HO
PH = os.environ.get('KYU_PH', 'scans'); PLANTS = Scene(); TEXOF = {}
WATER = -.16; PC = V(3.7, -5.3)
def pond(x, y):  # signed distance-like: <0 inside the pond
    a = np.arctan2(y - PC[1], (x - PC[0]) * .72); r = np.hypot((x - PC[0]) * .72, y - PC[1]); return r - (1.55 + .28 * np.sin(a * 2 + .6) + .16 * np.sin(a * 3 + 2) + .07 * np.sin(a * 5))
PATH = np.array([[-6.2, -10.5], [-5.2, -8.6], [-3.6, -7.2], [-2.5, -5.6], [-1.6, -4.0], [-.7, -2.7], [-.2, -1.9]])
def pdist(x, y):
    best = np.full(np.shape(x), 1e9)
    for a, b in zip(PATH, PATH[1:]): d = b - a; k = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1); best = np.minimum(best, np.hypot(x - a[0] - d[0] * k, y - a[1] - d[1] * k))
    return best
def height(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); p = np.stack([x, y, x * 0], -1).reshape(-1, 3); n = fbm(p, .35, 4, 3).reshape(x.shape); house = np.clip(np.maximum(np.maximum(np.abs(x) - 4.6, 2.2 - np.abs(y - 2.7) * 0 - 9), np.maximum(-y - 1.7, y - 6.3)), 0, 2) / 2
    z = n * .10 * house + .55 * np.exp(-(((x + 7) / 2.2) ** 2 + ((y + 2) / 2.6) ** 2)) + .5 * np.exp(-(((x - 7.6) / 2.2) ** 2 + ((y + 2.6) / 2.4) ** 2)); z = z * np.clip((pdist(x, y) - .5) / 1.2, 0, 1); q = pond(x, y); return np.where(q < .55, z * np.clip(q / .55, 0, 1) - .62 * np.clip((.12 - q) / .7, 0, 1) ** .8, z)
def ground():
    n = 150 if LITE else 260; g = np.linspace(-1, 1, n); ax = np.sign(g) * (np.abs(g) * .62 + np.abs(g) ** 3 * .38) * 15; X, Y = np.meshgrid(ax, ax - 1.5); x, y = X.ravel(), Y.ravel(); P = np.stack([x, y, height(x, y)], -1); P[:, 2] += fbm(P * [1, 1, 0], 3.2, 3, 8) * .014; F = np.array([[j * n + i + k for k in q] for j in range(n - 1) for i in range(n - 1) for q in ((0, 1, n + 1), (0, n + 1, n))]); N = smooth(P, F); N *= np.sign(N[:, 2:]); U = np.stack([(x + 15) / 30, (y + 16.5) / 30], -1)
    d = pdist(x, y); w = np.clip((d - .95 - fbm(P * [1, 1, 0], 1.1, 3, 5) * .5) / .35, 0, 1); hs = np.maximum(np.abs(x) - 4.75, np.maximum(-y - 1.95, y - 6.5)); w = np.minimum(w, np.clip((hs + fbm(P * [1, 1, 0], 1.6, 3, 6) * .14) / .18, 0, 1)); w *= np.clip((pond(x, y) - .02) / .2, 0, 1)
    return dict(p=P, n=N, t=P[:, :2] / 3., l=U, c=np.stack([w, w, w], -1), f=fix(P, N, F))
def flags():
    seed(5)  # crazy paving: every stone is its own shape
    pts = []
    for a, b in zip(PATH, PATH[1:]):
        L = np.linalg.norm(b - a); t = (b - a) / L; s = V(-t[1], t[0])
        for k in np.arange(0, L, .56):
            for o in (-.46, .06, .5): pts.append(a + t * (k + rng.uniform(-.1, .1)) + s * (o + rng.uniform(-.1, .1)))
    pts = np.array(pts); keep = []; [keep.append(p) for p in pts if all(np.hypot(*(p - q)) > .36 for q in keep)]; pts = np.array(keep)
    for i, p in enumerate(pts):
        a = np.linspace(0, 2 * np.pi, 72, endpoint=False); dr = np.stack([np.cos(a), np.sin(a)], -1); R = np.full(72, .40 + rng.uniform(-.05, .04)); d = pts - p; dd = np.hypot(*d.T); nb = (dd > 0) & (dd < 1.3)
        for v, l in zip(d[nb], dd[nb]): c = dr @ (v / l); R = np.where(c > .05, np.minimum(R, (l / 2 - .022) / np.maximum(c, .05)), R)
        for _ in range(4): R = np.minimum(R, (np.roll(R, 1) + np.roll(R, -1) + R) / 3 * 1.004)
        R *= 1 + .02 * noise(np.stack([np.cos(a), np.sin(a), a * 0 + i * 3.7], -1), 3); rings = [0, .25, .5, .75, .9, .965, 1., 1.01, 1.0]; dz = [0, 0, 0, 0, -.002, -.009, -.024, -.05, -.12]; tl = rng.normal(0, .012, 2); P = []
        for r, z in zip(rings, dz): q = p + dr * (R * r)[:, None]; P.append(np.c_[q, height(q[:, 0], q[:, 1]) * 0 + float(height(p[0], p[1])) + .055 + z + (q - p) @ tl])
        P = np.concatenate(P); m = 72; F = np.array([[j * m + k, j * m + (k + 1) % m, (j + 1) * m + (k + 1) % m] for j in range(8) for k in range(m)] + [[j * m + k, (j + 1) * m + (k + 1) % m, (j + 1) * m + k] for j in range(8) for k in range(m)]); P[:, 2] += fbm(np.c_[P[:, :2], np.full(len(P), i * 5.1)], 5, 4) * .010 * (np.repeat(rings, m) < .99); N = smooth(P, F); N *= np.sign(N[:, 2].sum()); N[:m] = V(0, 0, 1); sk = np.repeat([0, 0, 0, 0, 0, 0, .01, .025, .07], m)[:, None]; U = P[:, :2] - p + np.tile(dr, (9, 1)) * sk; U -= U.min(0); wh = U.max(0); an = rng.random() * 6.3; T = (P[:, :2] - p + np.tile(dr, (9, 1)) * sk) @ np.array([[np.cos(an), np.sin(an)], [-np.sin(an), np.cos(an)]]) / 1.3 + rng.random(2); G['flag'].add(P, N, T, fix(P, N, F), U, tuple(wh), tint(.2, .05))
# ---------- scanned models
CACHE = {}; BRANCH = [.3, 14000] if LITE else [.5, 34000]
def load(n, tri=None, keep=1., grow=1., solid=0):
    """read a scanned glTF as numpy pieces; tri = triangle budget for solid scans, keep/grow = thin out leaves but enlarge them"""
    k = (n, tri, keep, *BRANCH)
    if k in CACHE: return CACHE[k]
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{n}/{n}.gltf'); obs = [o for o in bpy.data.objects if o not in old]; out = []
    for o in [o for o in obs if o.type == 'MESH']:
        if tri and len(o.data.polygons) > tri: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tri / len(o.data.polygons)
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); me.calc_loop_triangles(); nl = len(me.loops); vi = np.empty(nl, 'i'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); uv = np.zeros(nl * 2, 'f'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); no = np.empty(nl * 3, 'f'); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3); T = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('loops', T); mi = np.empty(len(me.loop_triangles), 'i'); me.loop_triangles.foreach_get('material_index', mi); T = T.reshape(-1, 3); M = np.array(o.matrix_world); co = co @ M[:3, :3].T
        for s, sl in enumerate(o.material_slots):
            t = T[mi == s]
            if not len(t): continue
            key = np.c_[vi[t.ravel()], np.round(uv[t.ravel()] * 4096)].astype('i8'); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); l = t.ravel()[ix]; F = inv.reshape(-1, 3); P = co[vi[l]]; N = nz2(no[l] @ M[:3, :3].T); U = uv[l]; mat = sl.material; im = next((x.image for x in mat.node_tree.nodes if x.type == 'TEX_IMAGE' and ('diff' in x.image.name or 'col' in x.image.name.lower() or 'alb' in x.image.name)), None); leaf = mat.node_tree.nodes['Principled BSDF'].inputs['Alpha'].is_linked or 'leaf' in mat.name.lower() or 'leaves' in mat.name.lower()
            if n == 'jacaranda_tree' and 'branches' in mat.name: P, N, U, F = thin(P, N, U, F, vi[l], BRANCH[0], 1., 1200); P, N, U, F = dec(P, U, F, BRANCH[1])
            elif solid and not mat.name.split('.')[0].endswith(('leaves', 'twigs')) and len(F) > solid: P, N, U, F = dec(P, U, F, solid)
            elif keep < 1 and len(F) > 3000: P, N, U, F = thin(P, N, U, F, vi[l], keep, grow)
            out.append((mat.name.split('.')[0], P, N, U, F, leaf, o.name.split('.')[0])); TEXOF[mat.name.split('.')[0]] = (n, bpy.path.abspath(im.filepath) if im else None, leaf)
        e.to_mesh_clear()
    for o in obs: bpy.data.objects.remove(o)
    CACHE[k] = out; return out
def dec(P, U, F, n):  # reduce a solid part of a scan, keeping its photo coordinates
    me = bpy.data.meshes.new('d'); me.from_pydata(P.tolist(), [], F.tolist()); u = me.uv_layers.new(name='u'); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi); u.data.foreach_set('uv', U[vi].astype('f').ravel()); o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(F); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); co = np.array([v.co for v in e.vertices]); vn = np.array([v.normal for v in e.vertices]); uv = np.empty(len(e.loops) * 2, 'f'); e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); vi = np.empty(len(e.loops), 'i'); e.loops.foreach_get('vertex_index', vi); T = np.array([t.loops for t in e.loop_triangles]).ravel(); key = np.c_[vi[T], np.round(uv[T] * 4096)].astype('i8'); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); l = T[ix]; bpy.data.objects.remove(o); return co[vi[l]], nz2(vn[vi[l]]), uv[l], inv.reshape(-1, 3)
def thin(P, N, U, F, vid, keep, grow, whole=400):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    v = vid[F]; n = vid.max() + 1; e = np.r_[v[:, :2], v[:, 1:]]; k, lab = cc(coo_matrix((np.ones(len(e)), e.T), (n, n)), directed=False); L = lab[v[:, 0]]; cnt = np.bincount(L, minlength=k); big = cnt > whole; r = np.random.default_rng(4).random(k); ok = big | (r < keep); f = F[ok[L]]; l = lab[vid]; c = np.zeros((k, 3)); w = np.bincount(l, minlength=k); [np.add.at(c[:, i], l, P[:, i]) for i in range(3)]; c /= np.maximum(w, 1)[:, None]; P = np.where(big[l][:, None], P, c[l] + (P - c[l]) * grow); u, inv = np.unique(f, return_inverse=True); return P[u], N[u], U[u], inv.reshape(-1, 3)
def furnish():  # scanned things in the room
    FL = HO.FL; put(load('small_wooden_table_01'), V(-.42, 1.75, FL + .002), V(1.15, 1.15, .62), 0, V(.62, .5, .42)); A = np.concatenate([q[1] for q in load('small_wooden_table_01')]); z = FL + (A[:, 2].max() - A[:, 2].min()) * .62; put(load('tea_set_01', 9000), V(-.42, 1.75, z), 1., .5, 1.); put(load('ceramic_vase_03'), V(.12, 4.02, FL + .116), .8, 0, V(.8, .8, .8))
def put(parts, pos, s=1., yaw=0., tn=1., leaftn=None, pick=None, centre=True, tilt=0., sink=0.):
    P0 = [q for q in parts if pick is None or q[6] == pick]; A = np.concatenate([q[1] for q in P0]); lo, hi = A.min(0), A.max(0); c = V((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]) if centre else V(0, 0, 0); R = np.array(mu.Euler((tilt, tilt * .6, yaw)).to_matrix()); s = np.broadcast_to(s, 3)
    for m, P, N, U, F, leaf, _ in P0: PLANTS[m].add(((P - c) * s) @ R.T + pos - V(0, 0, sink), nz2(N / s @ R.T), U, F, None, None, np.asarray(tn) if np.ndim(tn) else tn * tint(.08, .02) * (leaftn if leaf and leaftn is not None else 1.))
names = lambda parts: sorted({q[6] for q in parts})
def rocks():
    seed(6); q = 1500 if LITE else 4000; A, B = load('rock_moss_set_01', q), load('rock_moss_set_02', q); L = [(A, n) for n in names(A)] + [(B, n) for n in names(B)]
    a = np.linspace(0, 2 * np.pi, 400); th = 0.; k = 0
    while th < 2 * np.pi - .12:   # ring of rocks at the water's edge
        r = np.linspace(.5, 4, 300); x, y = PC[0] + r * np.cos(th), PC[1] + r * np.sin(th); i = np.argmin(np.abs(pond(x, y) - .06)); P, n = L[rng.integers(len(L))]; sz = rng.uniform(.17, .42) if k % 4 else rng.uniform(.45, .6); sz = min(sz, .24) if 3.4 < th < 5.6 else sz; put(P, V(x[i], y[i], WATER - .05), sz * V(1, 1, rng.uniform(.8, 1.15)), rng.random() * 6.3, V(.56, .72, .90), None, n, tilt=rng.normal(0, .08), sink=.14 * sz); th += (.62 * sz + .05) / r[i] * 1.6; k += 1
    for x, y, s, i in ((6.9, -2.8, .95, 5), (7.9, -3.5, .6, 8), (6.2, -2.2, .5, 10), (-6.6, -1.9, .9, 2), (-5.6, -2.6, .45, 7), (-7.4, -3.1, .6, 11), (-1.0, -7.7, .5, 9), (-.5, -8.7, .6, 4), (5.6, 1.2, .5, 6), (-3.5, -9., .5, 12)): P, n = L[i]; put(P, V(x, y, float(height(x, y))), s, rng.random() * 6.3, V(.56, .72, .90), None, n, sink=.2 * s)
def plants(lod=1):
    seed(7); lod = .16 if LITE else .5
    F = load('fern_02'); S1 = load('searsia_lucida', keep=.13 if LITE else .30, grow=2.4 if LITE else 1.7, solid=700 if LITE else 2500); GR = load('grass_medium_01'); S4 = load('shrub_04', keep=.5, grow=1.3); on = lambda x, y: V(x, y, float(height(x, y)))
    for x, y, s, i in ((-5.0, -1.6, 1., 2), (-5.4, -.4, .85, 1), (-5.7, .9, 1.1, 0), (-7.8, -1.4, 1.25, 0), (-7.0, -3.2, .8, 2), (7.0, -1.5, 1.2, 1), (8.3, -2.6, 1.2, 0), (5.7, -2.0, .8, 3), (6.6, -5.6, .9, 2), (5.6, .2, .95, 1), (7.4, -6.6, 1.1, 0), (1.0, -8.0, .75, 3), (-1.9, -8.1, .7, 4), (5.8, 2.8, 1.2, 0), (-5.8, 3.2, 1.2, 1)): n = names(S1); put(S1, on(x, y), s * V(1.05, 1.05, .82), rng.random() * 6.3, V(.8, .92, .7), None, n[i], sink=.05)
    fn = names(F)
    for x, y, s in ((-4.75, -2.3, .7), (-6.2, -2.7, .9), (6.4, -3.4, .8), (5.9, -3.7, .6), (2.1, -7.2, .7), (4.9, -7.2, .8), (-4.1, -3.2, .55), (2.0, -3.5, .6), (4.9, -3.2, .6), (-2.9, -7.9, .6), (7.4, -4.2, .8), (-8.2, -2.9, .9), (3.2, -2.35, .5)): put(F, on(x, y), s, rng.random() * 6.3, V(.8, .9, .72), None, fn[rng.integers(len(fn))])
    gn = [x for x in names(GR) if 'tall' in x or 'small' in x]; n = 0
    while n < 620 * lod:
        x, y = rng.uniform(-9, 9), rng.uniform(-11, 7.5); d = pdist(x, y); q = pond(x, y); inh = abs(x) < 4.9 and -2.0 < y < 6.6
        if d < .75 or q < .12 or inh: continue
        near = np.exp(-(d - .95) ** 2 / .1) + np.exp(-(q - .4) ** 2 / .1) + .10 + .5 * (fbm(np.array([[x, y, 0.]]), .5, 2, 4)[0] > .22)
        if rng.random() > near: continue
        put(GR, on(x, y), rng.uniform(.5, .95), rng.random() * 6.3, V(.72, .82, .55) * tint(.15, .06), None, gn[rng.integers(len(gn))]); n += 1
def trees():
    seed(8)
    I = load('island_tree_02', keep=.06 if LITE else .13, grow=3. if LITE else 2.05, solid=6000 if LITE else 16000); J = load('jacaranda_tree', keep=.014 if LITE else .03, grow=4.6 if LITE else 3.3, solid=6000 if LITE else 14000); on = lambda x, y: V(x, y, float(height(x, y)))
    for m, *_ in I: pass
    put(I, on(7.4, -1.6), 1.12, 1.1, 1., V(2.9, .50, .36), sink=.1); put(I, on(-7.6, .6), 1.25, 3.9, 1., sink=.1); put(J, V(-6.5, 12.5, 0), .52, .4, 1., sink=.1); put(J, V(5.5, 13.5, 0), .6, 2.7, 1., sink=.1)
# ---------- cut stone, made as one solid and then weathered
def carved(mat, parts, c, vox=.012, rough=.004, tri=16000):
    tri = tri // 3 if LITE else tri
    import bmesh; bm = bmesh.new()
    for kind, a in parts:
        if kind == 'prism':  # rings of k-gons: [(radius, z)...]
            k, prof, rot = a; rs = [[bm.verts.new((r * np.cos(2 * np.pi * i / k + rot), r * np.sin(2 * np.pi * i / k + rot), z)) for i in range(k)] for r, z in prof]; [bm.faces.new((p[i], p[(i + 1) % k], q[(i + 1) % k], q[i])) for p, q in zip(rs, rs[1:]) for i in range(k)]; bm.faces.new(rs[0][::-1]); bm.faces.new(rs[-1])
        if kind == 'box': x, s, y = a; bmesh.ops.create_cube(bm, size=1, matrix=mu.Matrix.Translation(x) @ mu.Matrix.Rotation(y, 4, 'Z') @ mu.Matrix.Diagonal((*s, 1)))
    me = bpy.data.meshes.new('x'); bm.to_mesh(me); o = bpy.data.objects.new('x', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vox; m = o.modifiers.new('s', 'SMOOTH'); m.iterations = 3; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); P = np.empty(len(e.vertices) * 3, 'f'); e.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype(float); F = np.empty(len(e.loop_triangles) * 3, 'i'); e.loop_triangles.foreach_get('vertices', F); F = F.reshape(-1, 3); N = smooth(P, F); P += N * (fbm(P, 5, 4) * rough * 1.6 + np.minimum(0, fbm(P, 22, 3) + .1) * rough)[:, None]
    bpy.data.objects.remove(o); me = bpy.data.meshes.new('y'); me.from_pydata(P.tolist(), [], F.tolist()); o = bpy.data.objects.new('y', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tri / len(F)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); P = np.array([v.co for v in e.vertices]); F = np.array([t.vertices for t in e.loop_triangles]); bpy.data.objects.remove(o); N = smooth(P, F)
    ax = np.abs(N[F].sum(1)).argmax(1); Pn, Nn, Tn, Fn, k = [], [], [], [], 0
    for q, uv in ((0, [1, 2]), (1, [0, 2]), (2, [0, 1])): f = F[ax == q]; u, inv = np.unique(f, return_inverse=True); Pn.append(P[u]); Nn.append(N[u]); Tn.append(P[u][:, uv] / 1.2 + q * .37); Fn.append(inv.reshape(-1, 3) + k); k += len(u)
    P, N, T, F = map(np.concatenate, (Pn, Nn, Tn, Fn)); top = np.clip(N[:, 2:] * .8 + fbm(P, 6, 3)[:, None] * .7, 0, 1); G[mat].add(P + c, N, T, F, None, None, np.array([1, 1, 1.]) * (1 - top) + np.array([.62, .82, .38]) * top)
def lantern(c, s=1.):
    pr = lambda k, prof, rot=np.pi / 6: ('prism', (k, [(r * s, z * s) for r, z in prof], rot)); q = np.linspace(0, 1, 7)
    P = [pr(6, [(.36, 0), (.36, .1), (.31, .13), (.24, .2), (.2, .24)]), pr(24, [(.125, .2), (.12, .32), (.122, .5), (.142, .51), (.142, .57), (.122, .58), (.118, .8), (.13, .92)]), pr(6, [(.15, .9), (.3, .99), (.32, 1.0), (.32, 1.07), (.24, 1.08)]), pr(6, [(.235, 1.07), (.235, 1.1)]), pr(6, [(.235, 1.36), (.235, 1.4)]), pr(6, [(.16, 1.37)] + [(.47 - .36 * k ** .75, 1.42 + .24 * k) for k in q]), pr(6, [(.2, 1.35), (.45, 1.385), (.47, 1.43), (.3, 1.44)]), pr(20, [(.10, 1.64), (.11, 1.69), (.06, 1.71), (.1, 1.76), (.115, 1.82), (.09, 1.88), (.02, 1.95)])]
    for i in range(6): a = np.pi / 6 + i * np.pi / 3; P.append(('box', (tuple(s * V(.205 * np.cos(a), .205 * np.sin(a), 1.23)), (.055 * s, .055 * s, .3 * s), a))); P.append(('box', (tuple(s * V(.435 * np.cos(a), .435 * np.sin(a), 1.455)), (.1 * s, .055 * s, .07 * s), a)))
    carved('granite', P, c); [sheet('lamp', c + s * V(.165 * np.cos(a) + .09 * np.sin(a), .165 * np.sin(a) - .09 * np.cos(a), 1.1), s * V(-.18 * np.sin(a), .18 * np.cos(a), 0), V(0, 0, .26 * s), 1, 2, None, .55) for a in np.arange(6) * np.pi / 3]; LAMPS.append((*(c + V(0, 0, 1.23 * s)), 2.6)); LAMPS.append((-.475, 3.85, HO.FL + 1.85, .30))
def basin(c):  # tsukubai: round stone bowl, bamboo spout and ladle
    k = 40; carved('granite', [('prism', (k, [(.27, 0), (.33, .1), (.35, .25), (.33, .38), (.305, .43), (.235, .432), (.215, .40), (.19, .3)], 0))], c, .011, .006, 9000); a = np.linspace(0, 2 * np.pi, 25); G['water2'].add(np.r_[[c + V(0, 0, .39)], c + np.stack([.222 * np.cos(a), .222 * np.sin(a), a * 0 + .39], -1)], np.tile(V(0, 0, 1), (26, 1)), np.zeros((26, 2)), np.array([[0, i, i + 1] for i in range(1, 25)]))
    p = c + V(.52, .12, 0); node = lambda n, r: r * (1 + .09 * (np.abs(np.arange(n) % 5) == 0)); tube('bamboo', [p + V(0, 0, z) for z in np.linspace(-.1, .82, 11)], node(11, .032), 14); tube('bamboo', [p + V(.06 - .46 * t, .012 - .1 * t, .74 - .11 * t) for t in np.linspace(0, 1, 11)], node(11, .021), 12, cap=False); tube('bamboo', [c + V(-.42 + t * .84, -.05 + t * .1, .452) for t in np.linspace(0, 1, 8)], .009, 8); tube('bamboo', [c + V(.36, .035, .43), c + V(.36, .035, .50)], .034, 14)
def fence():
    seed(9)  # plastered garden wall on a stone footing with its own little tile roof
    def run(a, b):
        a, b = V(*a, 0), V(*b, 0); t = nz(b - a); L = np.linalg.norm(b - a); s = V(t[1], -t[0], 0)
        for q in (1, -1): sheet('wall', a + s * .17 * q if q > 0 else b - s * .17, t * L * q, V(0, 0, .55), 24, 3); sheet('plaster', (a + s * .13 * q if q > 0 else b - s * .13) + V(0, 0, .55), t * L * q, V(0, 0, 1.12), 40, 4, lambda P: fbm(P, 1.2, 3) * .006); sheet('wall', (a if q > 0 else a) + s * .13 * min(q, 0) + V(0, 0, .55), t * L, s * .13, 4, 1)
        for x in np.arange(0, L + .1, 1.9): beam('timber', a + t * x, a + t * x + V(0, 0, 1.7), .1, .31, s, bev=.008)
        for z in (.58, 1.12, 1.64): [beam('timber', a + s * .135 * q + V(0, 0, z), b + s * .135 * q + V(0, 0, z), .05, .07 if z != 1.12 else .05, seg=16, wob=.003) for q in (1, -1)]
        n = int(L / .25)
        for q in (1, -1):
            for r in range(3):
                for i in range(n):
                    d0, d1 = .46 - r * .16, .46 - r * .16 - .19; q1 = HO.Q; o = rng.normal(0, .003); u = (i + HO.S) * L / n; hh = HO.PZ + .012 + o; f = lambda d, k: a + np.outer(u, t) + s * d * q + np.stack([hh * 0, hh * 0, 1.72 + (.46 - d) * .62 + hh + k], -1); e = f(d0, .022); P = np.concatenate([f(d1, .002), e, e, e - V(0, 0, .035)]); F = np.array([[y * q1 + j + x for x in z] for y in (0, 2) for j in range(q1 - 1) for z in ((0, 1, q1 + 1), (0, q1 + 1, q1))]); N = smooth(P, F); N *= np.where(np.arange(4 * q1) < 2 * q1, np.sign(N[:2 * q1, 2].sum()), np.sign((N[2 * q1:] @ (s * q)).sum()))[:, None]; G['tile'].add(P, N, np.stack([np.tile(HO.S * .25, 4), np.repeat([.2, 0, 0, .03], q1)], -1) + rng.random(2), fix(P, N, F), None, None, tint(.17, .03))
        HO.ridge([a + t * k + V(0, 0, 2.0) for k in np.linspace(0, L, 5)], 2, .2, .062)
    run((-9.6, 8.6), (9.6, 8.6)); run((-9.6, -4.), (-9.6, 8.6)); run((9.6, 8.6), (9.6, -8.))
def pebbles():
    seed(10); n = 0
    while n < (400 if LITE else 900):
        x, y = rng.uniform(-8, 4), rng.uniform(-11, 0); d = pdist(x, y)
        if d > 1.35 or d < .3 or pond(x, y) < .1: continue
        r = rng.gamma(2., .006) + .006; q = V(x, y, float(height(x, y)) + r * .15); g = np.array([[0, 0, 1.], [.89, 0, .45], [.28, .85, .45], [-.72, .53, .45], [-.72, -.53, .45], [.28, -.85, .45], [.72, .53, -.45], [-.28, .85, -.45], [-.89, 0, -.45], [-.28, -.85, -.45], [.72, -.53, -.45]]); F = np.array([[0, i, i % 5 + 1] for i in range(1, 6)] + [[i, 5 + (i - 2) % 5 + 1, 5 + i] for i in range(1, 6)] + [[i, 5 + i, i % 5 + 1] for i in range(1, 6)]); sc = r * rng.uniform(.7, 1.3, 3) * V(1.2, 1, .6); an = rng.random() * 6.3; Rm = np.array([[np.cos(an), np.sin(an), 0], [-np.sin(an), np.cos(an), 0], [0, 0, 1]]); G['pebble'].add((g * sc) @ Rm + q, (g) @ Rm, g[:, :2] * .02 + rng.random(2), fix(g, g, F), None, None, tint(.4, .08)); n += 1
def garden(): furnish(); flags(); rocks(); plants(); trees(); lantern(V(5.55, -2.75, float(height(5.55, -2.75)) - .03), 1.); basin(V(-3.3, -2.45, float(height(-3.3, -2.45)) - .03)); fence(); pebbles()
