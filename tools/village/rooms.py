"""The four galleries and the product hall. usage: python rooms.py export | bake <room> <day|night> <size> <spp> | preview <room>"""
import bpy, math, sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import village as V
from geo import Kit, T, R, to_object
import parts
OUT = os.environ['KYU_OUT']; W, D, H = 8.4, 19.0, 4.1                         # width (x), depth (y), height
V.MATS.update(floor=('hinoki_planks', (.5, .36, .26)), tatami=('tatami_mat', (.8, .75, .6)), concrete=('plaster_grey_04', (.34, .34, .35)), white=('white_plaster_02', (1.6, 1.56, 1.5)), dark=('dark_wooden_planks', (.32, .27, .24)), black=(None, (.012, .012, .013)), brass=(None, (.6, .42, .16)))
ROOMS = {'3d': dict(floor='concrete', low='dark', wall='plaster', post='wood', win=1), 'art': dict(floor='floor', low=None, wall='white', post='wood', win=0),
         'custom': dict(floor='tatami', low='planks', wall='plaster', post='wood', win=2), 'design': dict(floor='floor', low='red', wall='plaster', post='red', win=1)}
def lantern(k, x, y, z, r=.2, h=.52):
    p = [(r * math.sin(math.pi * (.12 + .76 * i / 10)) ** .55, z + h * i / 10) for i in range(11)]; k.lathe('lamp', p, 14, (x, y, 0), cap=False); k.lathe('lattice', [(r * .55, z - .03), (r * .55, z + .015)], 12, (x, y, 0)); k.lathe('lattice', [(r * .55, z + h - .015), (r * .55, z + h + .03)], 12, (x, y, 0)); k.box('lattice', (x, y, (z + h + H) / 2), (.012, .012, H - z - h))
def room(k, n):
    s = ROOMS[n]; info = dict(lamps=[]); X = W / 2
    q = lambda m, a, b, c, d, f: k.grid(m, lambda u, v: tuple(np.array(a) + (np.array(b) - a) * u + (np.array(c) - a) * v), d, f, lambda u, v: (u * np.linalg.norm(np.array(b) - a), v * np.linalg.norm(np.array(c) - a)))
    q(s['floor'], (-X, 0, 0), (X, 0, 0), (-X, D, 0), 8, 18)
    if n in ('custom',): k.box('hinoki', (0, D / 2, .012), (1.7, D, .03))
    q('dark', (X, 0, H), (-X, 0, H), (X, D, H), 4, 8)
    bays = 6; bw = D / bays
    for i in range(bays + 1):
        y = i * bw; k.box(s['post'], (0, y, H - .16), (W, .2, .3))
        for sx in (-1, 1): k.box(s['post'], (sx * (X - .08), y, H / 2), (.2, .2, H))
    for sx in (-1.6, 1.6): k.box('wood', (sx, D / 2, H - .04), (.12, D, .12))
    for sx in (-1, 1):
        for i in range(bays):
            y = (i + .5) * bw; k.push(T(sx * X, y, 0) @ R('z', -sx * math.pi / 2)); w0 = s['wall']; low = s['low']; a = .95 if low else 0
            if low: k.box(low, (0, .04, a / 2), (bw, .06, a)); k.box('wood', (0, 0, a), (bw, .1, .07))
            top = 2.85; paper = s['win'] == 2 and i % 2 == (sx > 0)
            if paper:
                for e in (-1, 1): k.push(T(e * bw * .235, .02, a)); parts.shoji(k, bw * .46, top - a, 5, 6, 'window'); k.pop()
            else: k.box(w0, (0, .05, (a + top) / 2), (bw, .06, top - a))
            k.box('wood', (0, 0, top + .03), (bw, .1, .08))
            if s['win']: k.push(T(0, .02, top + .07)); parts.shoji(k, bw - .2, H - top - .4, 9, 2, 'window'); k.pop()
            else: k.box(w0, (0, .05, (top + H) / 2), (bw, .06, H - top))
            k.pop()
    # far wall with an alcove (tokonoma); entrance wall behind the visitor
    aw = 3.2
    for sx in (-1, 1): k.box(s['wall'], (sx * (aw / 2 + (X - aw / 2) / 2), D, H / 2), (X - aw / 2, .1, H)); k.box(s['post'], (sx * aw / 2, D - .08, H / 2), (.22, .22, H))
    k.box(s['wall'], (0, D, (3.1 + H) / 2), (aw, .1, H - 3.1)); k.box(s['post'], (0, D - .08, 3.1), (aw, .2, .2)); k.box('white' if n == 'art' else 'plaster', (0, D + 1.1, H / 2), (aw + .1, .08, H)); k.box('wood', (0, D + .55, .13), (aw, 1.1, .26))
    for sx in (-1, 1): k.box('plaster', (sx * aw / 2, D + .55, H / 2), (.06, 1.1, H))
    k.box('dark', (0, D + .55, 3.14), (aw, 1.1, .05))
    k.box(s['wall'], (0, -.04, H / 2), (W, .08, H)); k.push(T(0, .06, 0) @ R('z', math.pi)); k.pop()
    if n in ('3d', 'design', 'custom'):
        for i in range(4 if n != 'design' else 6):
            y = 2.6 + i * (4.6 if n != 'design' else 2.8); x = (-1.9 if i % 2 else 1.9) if n == 'design' else 0; z = 2.9 if n == 'design' else 3.05; lantern(k, x, y, z, .27 if n == 'custom' else .21); info['lamps'].append([x, y, z + .2])
    if n == 'art':                                                              # track lights and a bench
        for sx in (-1, 1):
            k.box('black', (sx * 1.9, D / 2, H - .36), (.05, D - 1, .05))
            for i in range(7): y = 1.6 + i * 2.6; k.push(T(sx * 1.9, y, H - .5) @ R('y', -sx * .6)); k.lathe('black', [(.05, -.16), (.05, .1)], 10); k.pop(); info['lamps'].append([sx * 1.9, y, H - .6])
        k.box('hinoki', (0, 12, .42), (.6, 2.2, .09)); [k.box('black', (0, 12 + e * .85, .19), (.5, .06, .38)) for e in (-1, 1)]
    if n == 'custom':                                                           # a maker's table with paper, rolls and tools
        k.box('hinoki', (0, D - 2.2, .74), (2.6, .95, .07)); [k.box('wood', (a * 1.15, D - 2.2 + b * .36, .35), (.09, .09, .7)) for a in (-1, 1) for b in (-1, 1)]
        for i in range(5): k.box('white', (-.7 + i * .33, D - 2.2 + .1 * math.sin(i * 2), .782 + i * .003), (.42, .3, .003), R('z', .3 * math.sin(i * 3)))
        for i in range(4): k.push(T(.75 + i * .09, D - 2.45, .81) @ R('x', math.pi / 2 + .05)); k.lathe('white', [(.035, -.3), (.035, .3)], 10); k.pop()
    if n == '3d':                                                               # shelves with filament spools at the end wall
        for sx in (-1, 1):
            for j in range(3):
                k.box('wood', (sx * 2.95, D - .3, 1.0 + j * .62), (1.9, .42, .04))
                for i in range(4): k.push(T(sx * 2.95 - .66 + i * .44, D - .32, 1.22 + j * .62) @ R('x', math.pi / 2)); m = ('red', 'black', 'white', 'red', 'black')[(i + j * 2) % 5]; k.lathe('black', [(.19, -.1), (.19, -.08)], 20); k.lathe(m, [(.155, -.08), (.155, .08)], 20); k.lathe('black', [(.19, .08), (.19, .1)], 20); k.pop()
    return info
def make(n):
    k = Kit(); i = room(k, n); obs = {}
    for m, g in k.g.items(): o = to_object(f'{n}:{m}', g, bpy); o.data.uv_layers.new(name='UV1'); o.data.materials.append(V.mat(m)) if m in V.MATS else o.data.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m)); obs[m] = o
    ls = [o for m, o in obs.items() if m not in ('window', 'lamp', 'lattice', 'black')]
    for o in ls: o.data.uv_layers.active = o.data.uv_layers['UV1']
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ls]; bpy.context.view_layer.objects.active = ls[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.002, area_weight=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); return obs, ls, i
def lights(n, kind, obs, info):
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
    def em(m, c, e): b = bpy.data.materials[m]; b.use_nodes = True; p = b.node_tree.nodes['Principled BSDF']; p.inputs['Emission Color'].default_value = (*c, 1); p.inputs['Emission Strength'].default_value = e
    if 'window' in obs: em('window', (1, .95, .88) if kind == 'day' else (.55, .16, .14), 5 if kind == 'day' else .7)
    if 'lamp' in obs: em('lamp', (1, .72, .42) if kind == 'day' else (1, .42, .15), 1.2 if kind == 'day' else 24)
    def area(p, sz, e, c):
        l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = sz; l.energy = e; l.color = c; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = p
    if n == 'art':
        area((0, D / 2, H - .4), (2.6, D - 2), 420 if kind == 'day' else 26, (1, .97, .93) if kind == 'day' else (1, .5, .3))
        for p in info['lamps']:
            l = bpy.data.lights.new('s', 'SPOT'); l.energy = 110 if kind == 'day' else 190; l.spot_size = 1.15; l.spot_blend = .9; l.color = (1, .86, .68) if kind == 'day' else (1, .62, .36); o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.location = p; import mathutils; o.rotation_euler = mathutils.Vector((math.copysign(2.3, p[0]), 0, -1.55)).to_track_quat('-Z', 'Y').to_euler()
    area((0, D + .4, 3.05), (2.2, .4), 45 if kind == 'day' else 110, (1, .82, .6) if kind == 'day' else (1, .35, .16))
if __name__ == '__main__':
    mode = sys.argv[1]; bpy.ops.wm.read_factory_settings(use_empty=True)
    if mode == 'export':
        J = {}
        for n in ROOMS:
            bpy.ops.wm.read_factory_settings(use_empty=True); obs, ls, i = make(n); J[n] = i; bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/room_{n}.glb', export_image_format='NONE', export_materials='PLACEHOLDER', use_selection=True, export_animations=False)
        json.dump(dict(rooms=J, W=W, D=D, H=H), open(f'{OUT}/rooms.json', 'w')); print('exported')
    else:
        n = sys.argv[2]; kind = sys.argv[3]; obs, ls, info = make(n); lights(n, kind, obs, info); sc = V.cycles(int(sys.argv[5]) if len(sys.argv) > 5 else 40)
        if mode == 'preview':
            import mathutils; c = bpy.data.cameras.new('c'); c.lens = 22; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); co.location = (.6, .9, 1.65); co.rotation_euler = (mathutils.Vector((-.3, 12, 1.5)) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; sc.render.resolution_x, sc.render.resolution_y = 800, 450; sc.render.filepath = f'{OUT}/room_{n}_{kind}.png'; bpy.ops.render.render(write_still=True)
        else:
            size = int(sys.argv[4]); sc.cycles.use_denoising = False; sc.cycles.max_bounces = sc.cycles.diffuse_bounces = 4; sc.cycles.sample_clamp_indirect = 5; img = bpy.data.images.new('lm', size, size, float_buffer=True)
            for o in ls:
                m = o.data.materials[0]; m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; u = m.node_tree.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UV1'; m.node_tree.links.new(u.outputs[0], t.inputs[0]); m.node_tree.nodes.active = t
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=5, margin_type='EXTEND', use_clear=True); a = np.empty(size * size * 4, 'f'); img.pixels.foreach_get(a); np.save(f'{OUT}/lm_room_{n}_{kind}.npy', a.reshape(size, size, 4)[::-1, :, :3].astype('f2')); print('baked', n, kind, float(a.mean()))
