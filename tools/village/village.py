"""Builds the village in Blender. usage: python village.py preview|export|bake   (KYU_TEX, KYU_OUT env folders)"""
import bpy, math, sys, os, json, random, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import Kit, T, R, to_object
import parts, land
from land import px, base, h, HOUSES, SPEC, frame, clear
TEX, OUT = os.environ['KYU_TEX'], os.environ['KYU_OUT']; random.seed(9); np.random.seed(9)
MATS = dict(wood=('lacquered_cherry_wood', (1.6, 1.5, 1.4)), planks=('dark_wooden_planks', (.62, .52, .45)), plaster=('white_plaster_02', (1.35, 1.27, 1.15)),
  stone=('japanese_stone_wall', (.8, .8, .78)), path=('grey_stone_path', (1.25, 1.2, 1.15)), ground=('leafy_grass', (.5, .55, .38)), rock=('mossy_rock', (.8, .8, .75)),
  hinoki=('hinoki_planks', (.75, .62, .5)), bark=('sakura_bark', (.55, .45, .42)), red=(None, (.42, .035, .025)), roof=('kawara', (1, 1, 1)), roofcap=(None, (.05, .055, .062)),
  lattice=(None, (.05, .028, .018)), shoji=(None, (.8, .74, .62)), glow=(None, (.9, .6, .3)), metal=(None, (.25, .2, .1)), blossom=(None, (.8, .52, .58)))
def mat(n):
    if n in bpy.data.materials: return bpy.data.materials[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t, c = MATS[n]
    b.inputs['Roughness'].default_value = .4 if n in ('red', 'roof', 'roofcap') else .85
    if t:
        i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{TEX}/{t}_d.jpg', check_existing=True); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UV0'
        x = nt.nodes.new('ShaderNodeVectorMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = c
        nt.links.new(u.outputs[0], i.inputs[0]); nt.links.new(i.outputs[0], x.inputs[0]); nt.links.new(x.outputs[0], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*c, 1)
    return m

def tree(seed):
    """A sakura: trunk and branches as tubes, blossom cards at the ends. Returns kit and cards [(pos, size, normal)]"""
    r = random.Random(seed); k = Kit(); cards = []
    def grow(p, d, L, rad, lv):
        n = 5; pts = [p.copy()]; rs = [rad]; q = p.copy(); dd = d.copy()
        for i in range(n):
            dd = dd + np.array([r.gauss(0, .17), r.gauss(0, .17), r.gauss(.02 if lv < 2 else -.05, .1)]); dd /= np.linalg.norm(dd); q = q + dd * L / n; pts.append(q.copy()); rs.append(rad * (1 - .55 * (i + 1) / n))
            if lv >= 2: 
                for _ in range(2 if lv == 2 else 3): cards.append((q + np.array([r.gauss(0, .22) for _ in range(3)]), r.uniform(.75, 1.25)))
        if lv < 3: k.tube('bark', pts, rs, 9 if lv == 0 else 6 if lv == 1 else 4)
        if lv == 3: return
        m = (4, 4, 4)[lv]; a0 = r.uniform(0, 6.28)
        for i in range(m):
            t = r.uniform(.5, 1) if i < m - 1 else 1; j = min(n, max(1, int(round(t * n)))); a = a0 + i * 6.283 / m + r.gauss(0, .3); sp = (.95, .9, .95)[lv]
            nd = dd * math.cos(sp) + math.sin(sp) * np.array([math.cos(a), math.sin(a), r.uniform(-.05, .45)]); nd /= np.linalg.norm(nd)
            grow(pts[j], nd, L * r.uniform(.68, .85), rs[j] * .72, lv + 1)
    k.lathe('bark', [(.5, -.3), (.36, .1), (.28, .35)], 9, cap=False)
    lean = np.array([r.uniform(-.3, .3), r.uniform(-.3, .3), 1.]); grow(np.array([0, 0, .2]), lean / np.linalg.norm(lean), r.uniform(2.4, 2.9), .27, 0)
    return k, cards

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    k = Kit(); info = dict(houses=[], lanterns=[], trees=[], poles=[])
    for H in HOUSES:
        x, y, z, yaw = frame(H); M = T(x, y, z) @ R('z', yaw); k.push(M); a = parts.house(k, SPEC[H['id']]); k.pop()
        w = lambda p: (M @ np.array([*p[:3], 1]))[:3].tolist()
        info['houses'].append(dict(id=H['id'], pos=[x, y, z], yaw=yaw, door=w(a['door']), noren=w(a['noren']) + [a['noren'][3]], sign=w(a['sign']), side=H['side']))
        for sx in (-1, 1):
            s = SPEC[H['id']]; info['lanterns'].append(w((sx * (s['w'] / 2 - .1), -s['d'] / 2 - 1.55, .55 + s['h'] - .42)) + [1.25])
        for sx in (-1, 1): info['lanterns'].append(w((a['door'][0] + sx * 1.15, -SPEC[H['id']]['d'] / 2 - .85, .55 + SPEC[H['id']]['h'] - .42)) + [.9])
    yaw = lambda y: -math.atan(px(y + .5) - px(y - .5))
    k.push(T(px(8), 8, base(8)) @ R('z', yaw(8))); parts.torii(k); k.pop()
    for y in (84, 87, 90): k.push(T(px(y), y, h(px(y), y)) @ R('z', yaw(y))); parts.torii(k, 4.2, 4.6, .21); k.pop()
    k.push(T(px(98) - 1, 101, h(px(98), 98) - .3)); parts.pagoda(k); k.pop()
    for i, y in enumerate((12.5, 28.5, 45, 63.5, 80)):
        for s in ((-1, 1) if i in (0, 4) else ((-1,) if i % 2 else (1,))): x = px(y) + s * 2.7; k.push(T(x, y, h(x, y)) @ R('z', i)); parts.toro(k, 1.0); k.pop()
    # lantern poles along the path
    for i, y in enumerate((15, 24, 31.5, 41, 49, 59, 67, 77)):
        s = (1, 1, -1, -1, 1, 1, -1, -1)[i]; x = px(y) + s * 2.45; z = h(x, y); H0 = 3.1
        k.box('wood', (x, y, z + H0 / 2 - .1), (.13, .13, H0 + .2)); k.box('wood', (x - s * .35, y, z + H0 - .2), (1.0, .1, .1)); k.box('roofcap', (x, y, z + H0 + .03), (.2, .2, .06)); info['lanterns'].append([x - s * .75, y, z + H0 - .28, 1.15])
    # rocks
    import mathutils
    for i in range(46):
        y = random.uniform(2, 92); s = random.choice((-1, 1)); x = px(y) + s * random.uniform(2.3, 14)
        if i > 12 and not clear(x, y, .6): continue
        if i <= 12: x = px(y) + s * random.uniform(2.1, 2.7)
        rr = random.uniform(.18, .42) if i <= 12 else random.uniform(.3, 1.1); off = mathutils.Vector((random.uniform(0, 99),) * 3)
        n, mm = 14, 9; sx, sy, sz = (random.uniform(.8, 1.3) for _ in range(3))
        def f(u, v):
            a, b = u * 2 * math.pi, (v - .5) * math.pi; d = mathutils.Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))
            q = rr * (1 + .55 * mathutils.noise.noise(d * 1.1 + off) + .2 * mathutils.noise.noise(d * 3 + off)); return (x + d.x * q * sx, y + d.y * q * sy, h(x, y) + d.z * q * sz * .7)
        k.grid('rock', f, n, mm, lambda u, v: (u * 6 * rr, v * 3 * rr))
    obs = {}
    for n, g in k.g.items():
        o = to_object(n, g, bpy); o.data.materials.append(mat(n)); obs[n] = o
    # land and path
    L = Kit(); xs = np.linspace(-1, 1, 111); X = lambda u: math.copysign(abs(2 * u - 1) ** 1.6, 2 * u - 1) * 74
    L.grid('ground', lambda u, v: (X(u) + px(v * 150 - 22), v * 150 - 22, h(X(u) + px(v * 150 - 22), v * 150 - 22)), 110, 150, lambda u, v: (X(u) + px(v * 150 - 22), v * 150 - 22))
    def P(u, v): y = -14 + v * 108; x = px(y) + (u - .5) * 3.5; return (x, y, base(y) + .075 - .16 * abs(2 * u - 1) ** 6 + .012 * math.sin(x * 5) * math.sin(y * 4.3))
    L.grid('path', P, 10, 130, lambda u, v: ((u - .5) * 3.5, v * 108))
    for H in HOUSES:                                                                                # stepping path to each door
        d = next(i for i in info['houses'] if i['id'] == H['id'])['door']; a = np.array([px(H['y'] - 1.5), H['y'] - 1.5]); b = np.array(d[:2]); L0 = np.linalg.norm(b - a); t = (b - a) / L0; nrm = np.array([-t[1], t[0]])
        b = b + t * .9; L0 += .9
        def Q(u, v): q = a + (b - a) * v + nrm * (u - .5) * 1.9; return (q[0], q[1], max(h(*q), base(q[1])) + .06 - .1 * abs(2 * u - 1) ** 6)
        L.grid('path', Q, 6, 14, lambda u, v: ((u - .5) * 1.9 + 9, v * L0), flip=np.cross(np.array([*nrm, 0]), np.array([*t, 0]))[2] < 0)
    for n, g in L.g.items(): o = to_object(n, g, bpy, 180); o.data.materials.append(mat(n)); obs[n] = o
    # sakura
    tk = []; 
    for i in range(3):
        kk, cards = tree(20 + i); o = to_object(f'tree{i}', kk.g['bark'], bpy, 60); o.data.materials.append(mat('bark')); o.location.z = -500; tk.append((o, cards))
    spots = [(-5.2, 3.5, 1.15), (6, 5, 1.0), (-6.3, 29, 1.1), (5.4, 27, .95), (6.6, 47, 1.1), (-6, 45, .9), (-6.5, 64, 1.1), (6, 63, .95), (7, 82, 1.1), (-6.5, 80, 1.1), (-5.6, 91, 1.0), (7.5, 93, 1.1), (15, 12, 1.2), (-16, 9, 1.2), (17, 27, 1.2), (-17, 34, 1.3), (18, 55, 1.2), (-18, 70, 1.25), (13, 90, 1.3), (-14, 90, 1.3)]
    for i, (dx, y, s) in enumerate(spots):
        x = px(y) + dx; info['trees'].append(dict(k=i % 3, p=[x, y, h(x, y)], s=s, r=(i * 2.4) % 6.283))
    info['cards'] = [[[round(float(c), 3) for c in p] + [round(s, 2)] for p, s in cards] for _, cards in tk]
    info['path'] = [[px(y), y, base(y)] for y in range(-14, 96, 2)]
    # distant conifers
    fir = []
    while len(fir) < 260:
        y = random.uniform(-18, 124); x = px(y) + random.choice((-1, 1)) * random.uniform(17, 66)
        if y > 104: x = px(y) + random.uniform(-60, 60)
        fir.append([round(x, 2), round(y, 2), round(h(x, y) - .3, 2), round(random.uniform(6, 13), 1)])
    info['fir'] = fir
    return obs, tk, info

def place_trees(tk, info, dens=1.0):
    for t in info['trees']:
        o, cards = tk[t['k']]; c = o.copy(); bpy.context.scene.collection.objects.link(c); c.location = t['p']; c.scale = (t['s'],) * 3; c.rotation_euler.z = t['r']
        if f'bl{t["k"]}' not in bpy.data.meshes:
            v, f = [], []; r = np.random.default_rng(3)
            for p in cards:
                for _ in range(5):
                    a = r.normal(size=3); a /= np.linalg.norm(a); b = np.cross(a, r.normal(size=3)); b /= np.linalg.norm(b); s = .13 * p[1]; q = p[0] + r.normal(size=3) * .24 * p[1]; n = len(v); v += [q - a * s - b * s, q + a * s - b * s, q + a * s + b * s, q - a * s + b * s]; f.append((n, n + 1, n + 2, n + 3))
            me = bpy.data.meshes.new(f'bl{t["k"]}'); me.from_pydata(v, [], f); me.materials.append(mat('blossom'))
        b = bpy.data.objects.new('bl', bpy.data.meshes[f'bl{t["k"]}']); bpy.context.scene.collection.objects.link(b); b.location, b.scale, b.rotation_euler = c.location, c.scale, c.rotation_euler

def cycles(s): 
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = s; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'AgX'; return sc
if __name__ == '__main__':
    mode = sys.argv[1]; obs, tk, info = build(); print({n: len(o.data.polygons) for n, o in obs.items()}, [len(t[0].data.polygons) for t in tk], [len(t[1]) for t in tk])
    if mode == 'preview':
        place_trees(tk, info); sc = cycles(24); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .65, .9, 1)
        l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.5; l.angle = .02; lo = bpy.data.objects.new('s', l); sc.collection.objects.link(lo); lo.rotation_euler = (.9, .15, .5)
        sc.render.resolution_x, sc.render.resolution_y = 960, 540
        for i, (y0, dx, up, ty) in enumerate([(-7, 0, 2.4, 14), (12, .8, 2.2, 21), (29, -1, 2.2, 38), (76, 0, 2.4, 98)]):
            c = bpy.data.cameras.new('c'); c.lens = 26; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); co.location = (px(y0) + dx, y0, base(y0) + up)
            import mathutils
            tx = px(ty) + (0 if i in (0, 3) else -6 if i == 1 else 6); co.rotation_euler = (mathutils.Vector((tx, ty, base(ty) + 2.6 + (3 if i == 3 else 0))) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
            sc.render.filepath = f'{OUT}/prev{i}.png'; bpy.ops.render.render(write_still=True)
    LAND, SKIP = ('ground', 'path'), ('lattice', 'shoji', 'glow', 'roofcap', 'metal')
    if mode in ('export', 'bake'):
        sets = dict(land=[obs[n] for n in LAND], build=[o for n, o in obs.items() if n not in LAND + SKIP])
        for n, o in obs.items(): o.data.uv_layers.new(name='UV1')
        def sel(l):
            bpy.ops.object.select_all(action='DESELECT')
            for o in l: o.select_set(True)
            bpy.context.view_layer.objects.active = l[0]
        for o in sets['land']:                                              # flat projection: ground left 3/4, path right 1/4
            me = o.data; g = o.name == 'ground'; co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); li = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', li)
            if g: u = (co[:, 0] + 80) / 160 * .74 + .005; v = (co[:, 1] + 24) / 154
            uv = np.stack([u, v], 1)[li] if g else None
            if g: me.uv_layers.active = me.uv_layers['UV1']; me.uv_layers['UV1'].data.foreach_set('uv', uv.astype('f').ravel())
        o = obs['path']; me = o.data; me.uv_layers.active = me.uv_layers['UV1']; co = np.array([v.co for v in me.vertices]); li = np.array([l.vertex_index for l in me.loops]); first = 11 * 131
        uv = np.zeros((len(co), 2)); 
        for i in range(len(co)):
            if i < first: uv[i] = (.76 + .1 * (i % 11) / 10, .01 + .98 * (i // 11) / 130)
            else: j = i - first; hh = j // 105; j %= 105; uv[i] = (.88 + .1 * (j % 7) / 6, .01 + hh * .25 + .22 * (j // 7) / 14)
        me.uv_layers['UV1'].data.foreach_set('uv', uv[li].astype('f').ravel())
        for o in sets['build']: o.data.uv_layers.active = o.data.uv_layers['UV1']
        sel(sets['build']); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0008, area_weight=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    if mode == 'export':
        for t, (o, _) in enumerate(tk): o.location.z = 0
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.export_scene.gltf(filepath=f'{OUT}/village.glb', export_image_format='NONE', export_materials='PLACEHOLDER', export_apply=True, use_selection=True, export_animations=False)
        json.dump(info, open(f'{OUT}/village.json', 'w'), separators=(',', ':')); print('exported', os.path.getsize(f'{OUT}/village.glb') // 1024, 'KB')
    if mode == 'bake':                                                      # bake <land|build> <sky|sun|night> <size> <samples>
        name, kind, size, spp = sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); place_trees(tk, info); sc = cycles(spp); sc.cycles.max_bounces = 3; sc.cycles.diffuse_bounces = 3; sc.cycles.use_denoising = False; sc.cycles.sample_clamp_indirect = 4
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; nt = w.node_tree
        if kind == 'sky': bg.inputs[0].default_value = (.62, .78, 1, 1); bg.inputs[1].default_value = 1
        elif kind == 'sun':
            bg.inputs[1].default_value = 0; l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.14; l.color = (1, .9, .76); lo = bpy.data.objects.new('s', l); sc.collection.objects.link(lo); lo.rotation_euler = (.75, .25, .5)
        else:
            bg.inputs[0].default_value = (.5, .22, .34, 1); bg.inputs[1].default_value = .035
            for p in info['lanterns']:
                l = bpy.data.lights.new('p', 'POINT'); l.energy = 16 * p[3]; l.color = (1, .36, .13); l.shadow_soft_size = .16; lo = bpy.data.objects.new('p', l); sc.collection.objects.link(lo); lo.location = (p[0], p[1], p[2] - .25)
            for n, c, e in (('shoji', (1, .55, .24), 1.5), ('glow', (1, .5, .18), 5)):
                b = bpy.data.materials[n].node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e
        img = bpy.data.images.new('lm', size, size, float_buffer=True); done = set()
        for o in sets[name]:
            m = o.data.materials[0]
            if m.name in done: continue
            done.add(m.name); n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; u = m.node_tree.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UV1'; m.node_tree.links.new(u.outputs[0], n.inputs[0]); m.node_tree.nodes.active = n
        sel(sets[name]); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'} if kind == 'sun' else {'DIRECT', 'INDIRECT'}, margin=6, margin_type='EXTEND', use_clear=True)
        a = np.empty(size * size * 4, 'f'); img.pixels.foreach_get(a); np.save(f'{OUT}/lm_{name}_{kind}.npy', a.reshape(size, size, 4)[::-1, :, :3].astype('f2')); print('baked', name, kind, float(a.mean()))
