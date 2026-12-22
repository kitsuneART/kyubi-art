"""Sculpts the fox as a smooth implicit surface over the open rigged skeleton, weights it, and writes fox.glb.
usage: python fox.py <Fox.glb> <out.glb>   Skeleton and animation: tomkranis (CC-BY 4.0), original model: PixelMannen (CC0)."""
import sys, json, struct, math, numpy as np, bpy, bmesh
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
src, out = sys.argv[1:3]; b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); BIN = b[28 + n:]
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; t = {5126: 'f4', 5123: 'u2', 5121: 'u1'}[a['componentType']]
    return np.frombuffer(BIN, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
sk = g['skins'][0]; J = [g['nodes'][j]['name'].rsplit('_', 1)[0] for j in sk['joints']]; P = [np.linalg.inv(m)[:3, 3] for m in acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)]; pos = dict(zip(J, P))
s = .55; X, Y, Z = np.meshgrid(np.arange(-15, 15.1, s), np.arange(-2, 88, s), np.arange(-48, 70, s), indexing='ij'); A = np.abs(X)
def cone(a, b, ra, rb, x=A, sc=(1, 1, 1)):
    a, b = np.array(a, float), np.array(b, float); d = b - a; q = (x - a[0], Y - a[1], Z - a[2]); L = (d * d).sum() + 1e-9; t = np.clip((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / L, 0, 1); r = ra + (rb - ra) * t
    return (np.sqrt(((q[0] - d[0] * t) / sc[0]) ** 2 + ((q[1] - d[1] * t) / sc[1]) ** 2 + ((q[2] - d[2] * t) / sc[2]) ** 2) - r) * min(sc)
def ell(c, r, x=A): c = np.array(c, float); k = np.sqrt(((x - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2); return (k - 1) * min(r)
def U(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def sub(a, b, k): h = np.clip(.5 - .5 * (a + b) / k, 0, 1); return a * (1 - h) - b * h + k * h * (1 - h)
f = ell((0, 50, 12), (8.2, 12.2, 15), X); f = U(f, ell((0, 50.5, -8), (7.4, 9.2, 17), X), 5); f = U(f, ell((0, 51, -27.5), (7.4, 9.4, 12.5), X), 5)            # chest, waist, rump
f = U(f, cone((0, 54, 20), (0, 62.5, 35.5), 10.2, 7.4, X, (.9, 1, 1)), 5); f = U(f, cone((0, 44, 23), (0, 55, 34), 5.6, 5.2, X), 5)                       # neck and throat
f = U(f, ell((0, 63.6, 41), (6.9, 6.7, 8.2), X), 3.5); f = U(f, ell((4.3, 60, 42), (3.7, 4.2, 5.2)), 2.6)                                               # skull, cheeks
f = U(f, cone((0, 61.2, 48), (0, 58.6, 61.6), 3.7, 1.75, X, (.86, 1, 1)), 3); f = U(f, cone((0, 57.9, 47), (0, 57.0, 59.4), 2.6, 1.2, X), 1.2)         # muzzle, lower jaw
f = U(f, ell((2.7, 66.2, 47), (2.1, 1.5, 2.6)), 1.6); f = sub(f, ell((4.3, 63.4, 49.8), (1.5, 1.35, 1.9)), 1.1)                                          # brow, eye socket
f = sub(f, cone((0, 57.75, 54.5), (0, 57.7, 63), .1, .16, X, (6, 1, 1)), .35)                                                                          # mouth line
ear = cone((4.7, 68, 39.4), (7.9, 79.2, 37.8), 4.5, .55, A, (1, 1, .5)); ear = sub(ear, cone((5.0, 69, 41.5), (7.8, 78, 39), 3.3, .2, A, (1, 1, .6)), .5); f = U(f, ear, 1.4)
leg = cone((5, 47, 18), (6.4, 31, 15.2), 6.2, 3.3); leg = U(leg, cone((6.4, 31, 15.2), (6.7, 13, 17.2), 2.9, 1.65), 1.5); leg = U(leg, cone((6.7, 13, 17.2), (6.8, 3.6, 18.4), 1.7, 1.65), 1); leg = U(leg, ell((6.8, 2.1, 20.6), (2.5, 2.0, 3.7)), 1); f = U(f, leg, 3)
h = cone((4.4, 47.5, -28), (6.4, 33, -24.5), 7.4, 4.3); h = U(h, cone((6.4, 33, -24.5), (6.9, 16.5, -37), 3.8, 1.7), 2); h = U(h, cone((6.9, 16.5, -37), (6.9, 4, -33.2), 1.65, 1.55), 1); h = U(h, ell((6.9, 2.1, -30.6), (2.4, 2.0, 3.7)), 1); f = U(f, h, 3)
for zt in (22.6, -28.6):                                                                                                                              # toes
    for dx in (-.75, .75): f = sub(f, cone((6.85 + dx, 3.4, zt), (6.85 + dx, 0, zt + 2), .16, .2), .4)
v, F, _, _ = marching_cubes(gaussian_filter(f.astype('f4'), .5), 0, spacing=(s,) * 3); v += (-15, -2, -48)
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('f'); me.from_pydata(v.tolist(), [], F[:, ::-1].tolist()); o = bpy.data.objects.new('f', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
vg = o.vertex_groups.new(name='keep'); hd = np.where(v[:, 2] > 38)[0]; vg.add([int(i) for i in np.where(v[:, 2] <= 38)[0]], 1, 'REPLACE'); vg.add([int(i) for i in hd], .15, 'REPLACE')
m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 13000 / len(F)); m.vertex_group = 'keep'; m.vertex_group_factor = 1; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .4; m.iterations = 2
me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); E = np.array([[e.verts[0].index, e.verts[1].index] for e in bm.edges]); bm.free()
v = np.array([q.co for q in me.vertices], 'f4'); N = np.array([q.normal for q in me.vertices], 'f4'); I = np.array([list(p.vertices) for p in me.polygons], 'u2').ravel()
# weights: nearest bone segments, legs only on their own side, then smoothed along the surface
seg = {'b_Hip': [(0, 52, -34), (0, 54, -20)], 'b_Spine01': [(0, 54, -20), (0, 53, -2)], 'b_Spine02': [(0, 53, 0), (0, 51, 20)], 'b_Neck': [(0, 55, 25), (0, 60, 33)], 'b_Head': [(0, 62, 39), (0, 58, 62)]}
def leg4(p, ch): return {ch[i]: [pos_[ch[i]], pos_[ch[i + 1]] if i + 1 < len(ch) else pos_[ch[i]] + np.array([0, -1.5, 4])] for i in range(len(ch))}
pos_ = pos; key = lambda q: q
for sd in ('Left', 'Right'):
    for ch in ([f'b_{sd}UpperArm', f'b_{sd}ForeArm', f'b_{sd}Hand'], [f'b_{sd}Leg01', f'b_{sd}Leg02', f'b_{sd}Foot01', f'b_{sd}Foot02']): seg.update(leg4(None, [key(c) for c in ch]))
W = np.zeros((len(v), len(J)))
for k, (a, c) in seg.items():
    a, c = np.array(a, float), np.array(c, float); d = c - a; t = np.clip(((v - a) @ d) / (d @ d), 0, 1); dist = np.linalg.norm(v - a - t[:, None] * d, axis=1); limb = any(q in k for q in ('Arm', 'Hand', 'Leg', 'Foot'))
    if limb: dist = dist * (1.0 if not ('UpperArm' in k or 'Leg01' in k) else 1.15) + 60 * (v[:, 0] * np.sign(a[0]) < -.3) + (3 if 'UpperArm' in k or 'Leg01' in k else 0)
    else: dist = dist * .72 + 30 * (v[:, 1] < 33)
    W[:, J.index(k)] = dist
used = W.max(0) > 0; Q = np.where(used, W, 1e3); Q = np.exp(-(Q - Q.min(1, keepdims=True)) / 1.8)
deg = np.bincount(E.ravel(), minlength=len(v))[:, None]
for _ in range(9): R = np.zeros_like(Q); np.add.at(R, E[:, 0], Q[E[:, 1]]); np.add.at(R, E[:, 1], Q[E[:, 0]]); Q = .4 * Q + .6 * R / np.maximum(deg, 1)
ix = np.argsort(-Q, 1)[:, :4]; w = np.take_along_axis(Q, ix, 1).astype('f4'); w /= w.sum(1, keepdims=True)
# coat: r = red marking, g = fur length, b = bare dark skin
x, y, z = v.T; ax = np.abs(x); S = lambda a, c, t: (lambda q: q * q * (3 - 2 * q))(np.clip((t - a) / (c - a), 0, 1)); head = S(36, 44, z) * S(52, 57, y)
L = 1.55 + 1.75 * S(20, 30, z) * S(66, 52, y) * S(36, 44, y) + .5 * S(40, 30, z) * S(56, 62, y) + .7 * S(47, 41, y) * S(33, 38, y) * S(24, 14, z) * S(-22, -12, z); L *= 1 - .82 * S(44, 56, z) * head; L *= 1 - .35 * head; cheek = np.exp(-(((ax - 7.5) / 2.5) ** 2 + ((y - 58) / 4) ** 2 + ((z - 40) / 4) ** 2)); L += 1.3 * cheek
L *= 1 - .8 * S(34, 16, y); earm = S(69.5, 72, y) * S(34, 36, z); L *= 1 - .72 * earm; eye = np.sqrt((ax - 4.35) ** 2 + ((y - 63.4) * 1.15) ** 2 + ((z - 50.2) * .7) ** 2); L *= S(1.4, 3.2, eye) * .9 + .1; L *= S(63.2, 60.5, z) * .92 + .08
inner = earm * S(.1, .55, N[:, 2]); dark = np.maximum(S(2.1, 1.55, eye), S(61.6, 62.4, z) * S(57.4, 58, y)); 
mark = np.maximum.reduce([np.exp(-((ax - 2.3 - (y - 66.5) * .28) / .62) ** 2) * S(66.8, 67.8, y) * S(74, 71, y) * S(39, 42, z) * (1 - earm), np.exp(-((ax / .6) ** 2)) * S(67, 68.4, y) * S(38, 41, z), S(3.3, 2.3, eye) * S(3.6, 5.4, ax) * .9, np.exp(-(((y - 59.4 + (47 - z) * .16) / .5) ** 2)) * S(37, 39, z) * S(47.5, 45, z) * S(4, 5, ax), np.exp(-(((y - 57.6 + (47 - z) * .1) / .45) ** 2)) * S(38, 40, z) * S(46.5, 44.5, z) * S(4, 5, ax), S(73.5, 77.5, y) * .8])
col = np.clip(np.stack([mark, np.clip(L / 3.6, 0, 1), np.maximum(dark, inner * .45), np.ones_like(x)], 1), 0, 1)
comb = np.stack([np.sign(x) * .12 * np.ones_like(x), -.35 * np.ones_like(x), -1 + 0 * x], 1); lg = S(36, 26, y)[:, None]; comb = comb * (1 - lg) + np.array([0, -1, -.15]) * lg; comb = comb * (1 - earm[:, None]) + np.array([0, 1, -.2]) * earm[:, None]; th = (S(22, 28, z) * S(60, 50, y) * S(38, 42, y))[:, None]; comb = comb * (1 - th) + np.array([0, -1, .1]) * th
comb -= N * (comb * N).sum(1, keepdims=True); comb /= np.linalg.norm(comb, axis=1, keepdims=True) + 1e-6
# write: keep the nodes, skin and animations, replace the mesh
keep = [sk['inverseBindMatrices']] + [i for a in g['animations'] for q in a['samplers'] for i in (q['input'], q['output'])]; na, nv, blob, mp = [], [], b'', {}
def put(a, ct, ty, tgt=None, norm=False, mm=False):
    global blob
    blob += b'\0' * (-len(blob) % 4); vw = dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes); vw.update(dict(target=tgt) if tgt else {}); nv.append(vw); blob += a.tobytes(); d = dict(bufferView=len(nv) - 1, componentType=ct, count=len(a), type=ty)
    if norm: d['normalized'] = True
    if mm: a2 = a.reshape(len(a), -1); d['min'] = a2.min(0).tolist(); d['max'] = a2.max(0).tolist()
    na.append(d); return len(na) - 1
for i in keep:
    if i not in mp: a = g['accessors'][i]; mp[i] = put(np.ascontiguousarray(acc(i)), a['componentType'], a['type'], mm=a['type'] == 'SCALAR')
i8 = lambda a: np.concatenate([np.round(a * 127), np.zeros((len(a), 1))], 1).astype('i1')
pr = dict(attributes=dict(POSITION=put(v, 5126, 'VEC3', 34962, mm=True), NORMAL=put(N, 5126, 'VEC3', 34962), COLOR_0=put((col * 255).astype('u1'), 5121, 'VEC4', 34962, True), _COMB=put(i8(comb), 5120, 'VEC4', 34962, True), JOINTS_0=put(ix.astype('u1'), 5121, 'VEC4', 34962), WEIGHTS_0=put(w, 5126, 'VEC4', 34962)), indices=put(I, 5123, 'SCALAR', 34963), material=0)
sk['inverseBindMatrices'] = mp[sk['inverseBindMatrices']]
for a in g['animations']:
    for q in a['samplers']: q['input'], q['output'] = mp[q['input']], mp[q['output']]
g.update(accessors=na, bufferViews=nv, buffers=[dict(byteLength=len(blob))], meshes=[dict(name='fox', primitives=[pr])], materials=[dict(name='fur')]); [g.pop(q, None) for q in ('images', 'textures', 'samplers')]; g['asset']['copyright'] = 'Skeleton and animation (c) tomkranis CC-BY 4.0; original model PixelMannen CC0; resculpted for KYUBI ART'
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob += b'\0' * (-len(blob) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob); print('fox', len(v), len(I) // 3, 'tris')
if len(sys.argv) > 3:
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; o.hide_render = True; o2 = bpy.data.objects.new('g', me); sc.collection.objects.link(o2); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); cc = np.ones((len(v), 4)); cc[:, 1] = cc[:, 2] = 1 - col[:, 0] * .85; cc[:, :3] *= (1 - col[:, 2] * .85)[:, None] * .7; ca.data.foreach_set('color', cc.astype('f').ravel())
    mt = bpy.data.materials.new('m'); mt.use_nodes = True; at = mt.node_tree.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; mt.node_tree.links.new(at.outputs[0], mt.node_tree.nodes['Principled BSDF'].inputs['Base Color']); me.materials.append(mt); wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.35, .4, .5, 1); l = bpy.data.lights.new('s', 'SUN'); l.energy = 3; lo = bpy.data.objects.new('s', l); sc.collection.objects.link(lo); lo.rotation_euler = (.7, .5, 0)
    import mathutils; o2.rotation_euler.x = math.pi / 2; sc.render.resolution_x, sc.render.resolution_y = 900, 700
    for i, (p, t, l) in enumerate((((150, -110, 60), (0, -5, 42), 60), ((40, -130, 75), (0, -45, 62), 90))): c = bpy.data.cameras.new('c'); c.lens = l; c.clip_end = 999; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); co.location = p; co.rotation_euler = (mathutils.Vector(t) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; sc.render.filepath = f'{sys.argv[3]}/fx{i}.png'; bpy.ops.render.render(write_still=True)
