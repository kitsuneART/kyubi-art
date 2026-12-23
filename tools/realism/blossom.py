"""Cherry blossom: models flowers petal by petal, gathers them on twigs and photographs four clusters (colour + alpha, surface direction). python blossom.py <out>"""
import bpy, sys, numpy as np, mathutils as mu
OUT = sys.argv[1]; R = np.random.default_rng(12); bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
nz = lambda v: v / np.linalg.norm(v); V, F, C = [], [], []; off = 0
def put(P, f, c):
    global off; V.append(P); F.extend([tuple(int(i) + off for i in q) for q in f]); C.append(c); off += len(P)
def frame(d): d = nz(d); a = nz(np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0])); return np.stack([a, np.cross(d, a), d], -1)
def flower(c, d, r, open_):
    M = frame(d) @ np.array(mu.Matrix.Rotation(R.random() * 6.3, 3, 'Z')); tone = np.array([.93, .60 + R.uniform(-.08, .10), .68 + R.uniform(-.06, .08)])
    for k in range(5):
        a = k * 1.2566 + R.normal(0, .07); n, m = 9, 7; t = np.linspace(0, 1, n); w = np.linspace(-1, 1, m); T, W = np.meshgrid(t, w, indexing='ij'); half = .46 * np.sin(np.pi * np.clip(T, 0, 1) ** .8 * .86 + .06) ** .8; notch = np.where(T > .86, (T - .86) * np.exp(-(W / .28) ** 2) * 1.0, 0); x = (T - notch) * r; y = W * half * r; cup = open_ + R.normal(0, .08); z = r * (cup * T ** 1.4 * .55 + .16 * W ** 2 * T - .10 * T ** 3 + .02 * np.sin(W * 7 + T * 3 + R.random() * 6)); P = np.stack([x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a), z], -1).reshape(-1, 3)
        col = tone[None] * (.62 + .42 * T.reshape(-1, 1) ** .6); col[:, 1:] += .16 * (T.reshape(-1, 1) - .3) * [1, .9]; col[:, 1] -= .16 * np.exp(-(T.ravel() / .16) ** 2); put(P @ M.T + c, [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)], np.clip(col, .02, 1))
    for k in range(12): a = R.random() * 6.3; q = .28 + R.random() * .22; e = np.array([np.cos(a) * q * .7, np.sin(a) * q * .7, q * .9]) * r; stick(np.zeros(3), e, .012 * r, M, c, (.9, .62, .66)); g = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, -1.]]) * .035 * r + e; put(g @ M.T + c, [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (5, 2, 1), (5, 3, 2), (5, 4, 3), (5, 1, 4)], np.tile([.9, .62, .16], (6, 1)))
def stick(p, q, r, M, c, col):
    d = q - p; B = frame(d); a = np.linspace(0, 6.283, 6)[:-1]; ring = r * (np.cos(a)[:, None] * B[:, 0] + np.sin(a)[:, None] * B[:, 1]); put(np.r_[p + ring, q + ring * .8] @ M.T + c, [(i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)], np.tile(col, (10, 1)))
I3 = np.eye(3)
def cluster(o, n, spread, a0=-.44, z0=-.06, up=.012, step=.125):
    tw = [o + np.array([a0, R.normal(0, .05), z0])]
    for i in range(7): tw.append(tw[-1] + np.array([step, R.normal(0, .03), R.normal(up, .03)]))
    for a, b in zip(tw, tw[1:]): stick(a, b, .009, I3, 0 * o, (.10, .062, .052))
    for i in range(n):
        k = R.random() * 6.9; j = int(k); p = tw[j] + (tw[j + 1] - tw[j]) * (k - j); d = nz(R.normal(size=3) * [.8, 1, .9] + [0, -.45, .12]); L = R.uniform(.05, .13) * spread; c = p + d * L; stick(p, c, .0032, I3, 0 * o, (.36, .30, .13)); bud = R.random() < .13; flower(c, d, R.uniform(.030, .036) if bud else R.uniform(.050, .066), 1.9 if bud else R.uniform(.35, .9))
    for i in range(5): p = tw[R.integers(1, 7)]; d = nz(R.normal(size=3)); n = nz(np.cross(d, [0, 1, .2])); t = np.linspace(0, 1, 5); w = .016 * np.sin(np.pi * t); P = np.concatenate([p + d * (t[:, None] * .09) + n * w[:, None], p + d * (t[:, None] * .09) - n * w[:, None]]); put(P, [(i, i + 1, i + 6, i + 5) for i in range(4)], np.tile([.34, .17, .07], (10, 1)))
for i in range(4):  # a main twig with side sprays, filling its quarter of the picture
    o = np.array([i % 2, 0, i // 2], float); cluster(o, (52, 60, 44, 56)[i], 1.1, -.42, -.04, .006, .115)
    cluster(o, (34, 40, 30, 38)[i], 1., -.34, .08, .034, .09); cluster(o, (34, 30, 40, 36)[i], 1., -.30, -.12, -.032, .09); cluster(o, 16 + 5 * i, .9, -.12, .24, .012, .06); cluster(o, 28 - 4 * i, .9, -.2, -.30, .004, .065)
me = bpy.data.meshes.new('b'); me.from_pydata(np.concatenate(V).tolist(), [], F); me.polygons.foreach_set('use_smooth', [True] * len(F)); a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.concatenate(C), np.ones(off)].astype('f').ravel()); ob = bpy.data.objects.new('b', me); s.collection.objects.link(ob); print('faces', len(F))
m = bpy.data.materials.new('m'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; e = N.new('ShaderNodeEmission'); out = N['Material Output']; c = N.new('ShaderNodeAttribute'); c.attribute_name = 'c'; ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .10; ao.samples = 16; L.new(c.outputs[0], ao.inputs[0]); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[0].default_value = .62; L.new(c.outputs[0], mx.inputs[6]); L.new(ao.outputs[0], mx.inputs[7]); L.new(mx.outputs[2], e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); me.materials.append(m)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2; cam.location = (.5, -9, .5); cam.rotation_euler = (np.pi / 2, 0, 0); s.collection.objects.link(cam); s.camera = cam; s.render.resolution_x = s.render.resolution_y = 1024; s.render.film_transparent = True; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.view_settings.view_transform = 'Raw'; s.render.image_settings.color_mode = 'RGBA'
s.render.filepath = OUT + '/blossom_col.png'; bpy.ops.render.render(write_still=True); g = N.new('ShaderNodeNewGeometry'); v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[1].default_value = v.inputs[2].default_value = (.5, .5, .5); L.new(g.outputs['Normal'], v.inputs[0]); L.new(v.outputs[0], e.inputs[0]); s.render.filepath = OUT + '/blossom_nor.png'; s.cycles.samples = 8; bpy.ops.render.render(write_still=True)

im = bpy.data.images.load(OUT + '/blossom_col.png'); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; q = np.empty(w * h * 4, 'f'); im.pixels.foreach_get(q); q = q.reshape(-1, 4); q[:, :3] = np.clip(q[:, :3], 0, 1) ** (1 / 2.2); im.pixels.foreach_set(q.ravel()); im.filepath_raw = OUT + '/blossom_d.png'; im.file_format = 'PNG'; im.save()
