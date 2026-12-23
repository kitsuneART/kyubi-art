"""Far trees: photographs of scanned conifers from the side (colour + alpha, and surface direction). python woods.py <out folder>"""
import bpy, sys, os, numpy as np, mathutils as mu
PH = os.environ.get('KYU_PH', 'scans'); OUT = sys.argv[1]; W, H = 512, 1024
def go(i, model, pick, turn):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{model}/{model}.gltf'); T = {}
    for o in bpy.data.objects:
        if o.type == 'MESH': T.setdefault(o.name.split('_LOD')[0], []).append(o)
    print(model, {k: sum(len(o.data.polygons) for o in v) for k, v in T.items()}, flush=True); k = sorted(T)[pick % len(T)]; keep = set(T[k])
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in keep: bpy.data.objects.remove(o)
    P = np.array([o.matrix_world @ mu.Vector(c) for o in keep for c in o.bound_box]); lo, hi = P.min(0), P.max(0); h = hi[2] - lo[2]; c = (lo + hi) / 2
    for n, a in enumerate(turn):  # two or three turned copies make a fuller crown
        for o in keep: q = o.copy(); s.collection.objects.link(q); q.matrix_world = mu.Matrix.Rotation(a, 4, 'Z') @ mu.Matrix.Scale(1 - .07 * n, 4) @ mu.Matrix.Translation((-c[0], -c[1], -lo[2])) @ o.matrix_world
    for o in keep: bpy.data.objects.remove(o)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = h * 1.02; cam.location = (0, -50, h * .5); cam.rotation_euler = (np.pi / 2, 0, 0); s.collection.objects.link(cam); s.camera = cam; s.render.resolution_x, s.render.resolution_y = W, H; s.render.film_transparent = True; s.render.engine = 'CYCLES'; s.cycles.samples = 12; s.cycles.transparent_max_bounces = 24; s.cycles.max_bounces = 1; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    for kind in ('col', 'nor'):
        for m in bpy.data.materials:
            if not m.node_tree or 'Principled BSDF' not in m.node_tree.nodes: continue
            N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; e = N.get('E') or N.new('ShaderNodeEmission'); e.name = 'E'; al = p.inputs['Alpha']; tr = N.get('T') or N.new('ShaderNodeBsdfTransparent'); tr.name = 'T'; mx = N.get('M') or N.new('ShaderNodeMixShader'); mx.name = 'M'
            if al.is_linked: L.new(al.links[0].from_socket, mx.inputs[0])
            else: mx.inputs[0].default_value = 1
            L.new(tr.outputs[0], mx.inputs[1]); L.new(e.outputs[0], mx.inputs[2]); out = next(n for n in N if n.type == 'OUTPUT_MATERIAL'); L.new(mx.outputs[0], out.inputs[0])
            if kind == 'col':
                if p.inputs['Base Color'].is_linked: L.new(p.inputs['Base Color'].links[0].from_socket, e.inputs[0])
            else: g = N.new('ShaderNodeNewGeometry'); v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[1].default_value = v.inputs[2].default_value = (.5, .5, .5); L.new(g.outputs['Normal'], v.inputs[0]); L.new(v.outputs[0], e.inputs[0])
        s.render.filepath = f'{OUT}/wood{i}_{kind}.png'; bpy.ops.render.render(write_still=True)
J = [('fir_sapling_medium', 0, (0, 2.2)), ('fir_sapling_medium', 1, (0, 1.4)), ('pine_sapling_medium', 0, (0,))]; i = int(sys.argv[2]); go(i, *J[i])
