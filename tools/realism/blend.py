"""numpy pieces -> Blender (Cycles): materials from scanned photos, day and night light, previews."""
import bpy, numpy as np, os, mathutils as mu
PH = os.environ.get('KYU_PH', 'scans')
# material: (texture, colour multiplier, roughness, bump strength)
MATS = dict(timber=('fine_grained_wood', (1.0, 1.16, 1.32), .68, 1.6), hinoki=('hinoki_planks', (1, 1, 1), .55, 1.), darkplank=('dark_wooden_planks', (.95, 1., 1.05), .7, 1.2), weathered=('weathered_planks', (1, 1, 1), .75, 1.2), cedar=('japanese_cedar_planks', (.62, .8, 1.5), .5, 1.), plaster=('grey_plaster_03', (1.45, 1.5, 1.6), .95, .5), clay=('clay_plaster', (1.15, 1.32, 1.55), .95, 1.), tile=('rock_surface', (.31, .45, .66), .42, .6), granite=('rock_surface', (1.25, 1.4, 1.6), .85, 1.6), flag=('rock_surface', (1.05, 1.18, 1.3), .8, 1.6), tatami=('tatami_mat', (1, 1, .95), .8, 1.), paper=(None, (.86, .82, .74), .9, 0), lamp=(None, (.9, .84, .74), .9, 0), glass=(None, (.02, .02, .02), .04, 0), black=(None, (.018, .014, .013), .3, 0), metal=(None, (.25, .16, .07), .35, 0), cloth=(None, (.8, .74, .6), .85, 0), scroll=(None, (.8, .76, .66), .9, 0), moss=('concrete_moss', (.62, .68, .7), .95, 1.), gravel=('gravel_floor', (.62, .68, .76), .9, 1.), bamboo=(None, (.38, .30, .14), .45, 0), wall=('japanese_stone_wall', (.8, .8, .8), .85, 1.), water2=(None, (.02, .025, .02), .02, 0), pebble=('rock_surface', (1.1, 1.2, 1.3), .85, 0), rope=(None, (.30, .20, .09), .95, 0), red=('fine_grained_wood', (3.1, .36, .26), .42, .8), green=('fine_grained_wood', (.10, .42, .30), .6, .6), shide=(None, (.85, .82, .76), .9, 0), shade=(None, (.06, .045, .035), .95, 0), white=('grey_plaster_03', (1.95, 2.02, 2.15), .95, .35), concrete=('grey_plaster_03', (.62, .64, .68), .55, .5), brass=(None, (.55, .36, .14), .3, 0), lacquer=(None, (.25, .25, .25), .22, 0), linen=(None, (.55, .50, .42), .95, 0))
BUMP = 1.  # 0 while baking: the page adds the fine relief itself
IM = {}
def img(f, srgb=True):
    if f not in IM: IM[f] = bpy.data.images.load(f); IM[f].colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    return IM[f]
def material(n, glow=0.):
    t, c, r, b = MATS[n]; m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; P = N['Principled BSDF']; b = b * BUMP; a = N.new('ShaderNodeAttribute'); a.attribute_name = 'tint'; mx = N.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; L.new(a.outputs['Color'], mx.inputs[0]); mx.inputs[1].default_value = c; out = mx.outputs[0]
    if t:
        uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UV0'; i = N.new('ShaderNodeTexImage'); i.image = img(f'{PH}/t/{t}_d.jpg'); L.new(uv.outputs[0], i.inputs[0]); m2 = N.new('ShaderNodeVectorMath'); m2.operation = 'MULTIPLY'; L.new(i.outputs[0], m2.inputs[0]); L.new(out, m2.inputs[1]); out = m2.outputs[0]
        j = N.new('ShaderNodeTexImage'); j.image = img(f'{PH}/t/{t}_n.jpg', False); L.new(uv.outputs[0], j.inputs[0]); nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'UV0'; nm.inputs[0].default_value = b; L.new(j.outputs[0], nm.inputs[1]); L.new(nm.outputs[0], P.inputs['Normal'])
        k = N.new('ShaderNodeTexImage'); k.image = img(f'{PH}/t/{t}_r.jpg', False); L.new(uv.outputs[0], k.inputs[0]); mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; L.new(k.outputs[0], mm.inputs[0]); mm.inputs[1].default_value = r / .75; L.new(mm.outputs[0], P.inputs['Roughness'])
    else: P.inputs['Roughness'].default_value = r
    if n == 'scroll': uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UV0'; i = N.new('ShaderNodeTexImage'); i.image = img(f'{PH}/t/scroll_d.jpg'); L.new(uv.outputs[0], i.inputs[0]); out = i.outputs[0]
    if n == 'moss':  # moss giving way to gravel by the painted mask
        g = N.new('ShaderNodeTexImage'); g.image = img(f'{PH}/t/gravel_floor_d.jpg'); L.new(uv.outputs[0], g.inputs[0]); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(a.outputs['Color'], x.inputs[0]); m4 = N.new('ShaderNodeVectorMath'); m4.operation = 'MULTIPLY'; m4.inputs[1].default_value = (.58, .69, .82); L.new(g.outputs[0], m4.inputs[0]); L.new(m4.outputs[0], x.inputs[6]); m3 = N.new('ShaderNodeVectorMath'); m3.operation = 'MULTIPLY'; m3.inputs[1].default_value = c; L.new(i.outputs[0], m3.inputs[0]); L.new(m3.outputs[0], x.inputs[7]); out = x.outputs[2]
    L.new(out, P.inputs['Base Color'])
    if n == 'metal': P.inputs['Metallic'].default_value = 1
    if n == 'glass': P.inputs['Alpha'].default_value = .15
    if n in ('paper', 'lamp'):
        P.inputs['Emission Color'].default_value = (1, .62, .33, 1) if glow > 0 else (1, .97, .9, 1); P.inputs['Emission Strength'].default_value = glow * (1. if n == 'paper' else 5.) if glow > 0 else (1.1 if n == 'paper' else 0)
        if n == 'paper': P.inputs['Transmission Weight'].default_value = 0
    return m
def mesh(n, A, mat):
    me = bpy.data.meshes.new(n); F = A['f']; me.vertices.add(len(A['p'])); me.vertices.foreach_set('co', A['p'].astype('f').ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype('i').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype='i')); me.update(calc_edges=True)
    for u, k in (('UV0', 't'), ('UV1', 'l')):
        if k in A: me.uv_layers.new(name=u).data.foreach_set('uv', A[k][F.ravel()].astype('f').ravel())
    c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[A['c'], np.ones(len(A['c']))].astype('f').ravel()); me.normals_split_custom_set_from_vertices(A['n'].astype('f')); me.materials.append(mat); o = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(o); return o
def light(kind, lamps, sun=True):
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; t = nt.nodes.new('ShaderNodeTexEnvironment'); t.image = bpy.data.images.load(f"{PH}/h/{'kloofendal_48d_partly_cloudy_puresky' if kind == 'day' else 'qwantani_moonrise_puresky'}.hdr"); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value[2] = SKYROT[kind]; nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs[0]); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[0].default_value = 0
    cl = nt.nodes.new('ShaderNodeVectorMath'); cl.operation = 'MINIMUM'; cl.inputs[1].default_value = (4, 4, 4); nt.links.new(t.outputs[0], cl.inputs[0]); ml = nt.nodes.new('ShaderNodeVectorMath'); ml.operation = 'MULTIPLY'; ml.inputs[1].default_value = (1, 1, 1) if kind == 'day' else (.10, .095, .12); nt.links.new(cl.outputs[0], ml.inputs[0]); nt.links.new(ml.outputs[0], bg.inputs[0])
    if sun: l = bpy.data.lights.new('sun', 'SUN'); l.energy = 9. if kind == 'day' else .16; l.angle = .02; l.color = (1, .87, .70) if kind == 'day' else (.80, .82, 1.); o = bpy.data.objects.new('sun', l); sc.collection.objects.link(o); o.rotation_euler = mu.Vector(SUN[kind]).to_track_quat('Z', 'Y').to_euler()
    if kind == 'night':
        for x, y, z, e in lamps: l = bpy.data.lights.new('p', 'POINT'); l.energy = 25 * e; l.color = (1, .60, .32); l.shadow_soft_size = .06; l.use_shadow = True; o = bpy.data.objects.new('p', l); sc.collection.objects.link(o); o.location = (x, y, z)
SKYROT = dict(day=1.758, night=0.)  # turns the photographed sky so its sun stands where our sun does
SUN = dict(day=(-.62, -.62, .62), night=(.5, -.62, .72))
def cycles(spp, thr=0):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp; s.cycles.use_adaptive_sampling = True; s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 4; s.cycles.transparent_max_bounces = 12; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False; s.cycles.sample_clamp_indirect = 4; s.view_settings.view_transform = 'AgX'
    if thr: s.render.threads_mode = 'FIXED'; s.render.threads = thr
    return s
def shot(f, loc, at, lens=32, res=(960, 540), spp=24, ex=0.):
    s = cycles(spp); s.cycles.use_denoising = True; c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (mu.Vector(at) - mu.Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); s.camera = o; s.render.resolution_x, s.render.resolution_y = res; s.view_settings.exposure = ex; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.filepath = f; bpy.ops.render.render(write_still=True)

def leafmat(n, info, tn):  # scanned plant or rock with its own photo textures
    m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; P = N['Principled BSDF']; uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UV0'; i = N.new('ShaderNodeTexImage'); i.image = img(info['d']); L.new(uv.outputs[0], i.inputs[0]); a = N.new('ShaderNodeAttribute'); a.attribute_name = 'tint'; mx = N.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; L.new(i.outputs[0], mx.inputs[0]); L.new(a.outputs['Color'], mx.inputs[1]); L.new(mx.outputs[0], P.inputs['Base Color']); P.inputs['Roughness'].default_value = .6 if info['leaf'] else .85
    if info.get('a'): k = N.new('ShaderNodeTexImage'); k.image = img(info['a'], False); L.new(uv.outputs[0], k.inputs[0]); L.new(k.outputs[0], P.inputs['Alpha'])
    elif info['leaf']: L.new(i.outputs[1], P.inputs['Alpha'])
    return m
