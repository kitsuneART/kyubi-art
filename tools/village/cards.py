"""Makes the textures nobody ships ready-made: kawara roof tiles, sakura blossom cards, conifer card, moon. usage: cards.py kawara|blossom|fir|moon"""
import sys, os, math, numpy as np
from PIL import Image
TEX = os.environ['KYU_TEX']; what = sys.argv[1]; rng = np.random.default_rng(4)
def noise(n, o=5, seed=0):
    r = np.random.default_rng(seed); s = np.zeros((n, n)); a = 1
    for i in range(o):
        k = 4 * 2 ** i; g = r.random((k, k)); g = np.pad(g, (0, 1), 'wrap'); x = np.arange(n) * k / n; i0 = x.astype(int); f = x - i0; f = f * f * (3 - 2 * f)
        t = g[np.ix_(i0, i0)] * (1 - f)[None] + g[np.ix_(i0, i0 + 1)] * f[None]; b = g[np.ix_(i0 + 1, i0)] * (1 - f)[None] + g[np.ix_(i0 + 1, i0 + 1)] * f[None]
        s += a * (t * (1 - f)[:, None] + b * f[:, None]); a *= .5
    return (s - s.min()) / (s.max() - s.min())
def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return Image.fromarray(((n * .5 + .5) * 255).astype('uint8'))
if what == 'kawara':
    N = 1024; y, x = np.mgrid[0:N, 0:N] / N; u = (x * 4) % 1; v = ((1 - y) * 5) % 1; col = np.floor(x * 4).astype(int); row = np.floor((1 - y) * 5).astype(int)
    d = np.abs(u - .5) / .3; rib = np.sqrt(np.clip(1 - d * d, 0, 1)); pan = .28 * (np.abs(((u + .5) % 1) - .5) / .5) ** 2
    H = np.maximum(rib * .95, pan) + .26 * (1 - v) + noise(N, 6, 1) * .05; tint = rng.random((5, 4))[row % 5, col % 4]
    crev = np.clip((d - .9) * 6, 0, 1) * np.clip((1.35 - d) * 4, 0, 1); n = noise(N, 6, 2); lich = np.clip((noise(N, 5, 7) - .62) * 5, 0, 1)
    b = (.2 + .07 * tint + .1 * (n - .5)) * (1 - .55 * crev) * (1 - .55 * np.exp(-(v / .05) ** 2)); c = np.dstack([b * .96, b * 1.0, b * 1.07]) * (1 - .35 * lich[..., None]) + lich[..., None] * .35 * np.array([.24, .26, .2])
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).save(f'{TEX}/kawara_d.jpg', quality=93); normal(H, N / 26).save(f'{TEX}/kawara_n.jpg', quality=93)
elif what == 'moon':
    N = 1024; n = noise(N, 7, 11); m = noise(N, 6, 5); y, x = np.mgrid[0:N, 0:N] / N * 2 - 1; r = np.hypot(x, y); H = n * .5
    for _ in range(110):
        cx, cy = rng.uniform(-1, 1, 2); s = .006 + .05 * rng.random() ** 5; q = np.hypot(x - cx, y - cy) / s; H += s * .8 * (np.exp(-((q - 1) / .22) ** 2) - .8 * (q < 1) * (1 - q * q))
    gy, gx = np.gradient(H); sh = 1 + np.clip((gx * .7 + gy * .7) * 16, -.35, .35); mar = np.clip((m - .42) * 3.4, 0, 1); b = (.95 - .5 * mar) * (.8 + .35 * n) * sh; limb = np.sqrt(np.clip(1 - r * r, 0, 1)) ** .35; b = np.clip(b * limb, 0, 1)
    a = np.clip((1 - r) * N / 3, 0, 1); Image.fromarray((np.dstack([b, b, b, a]) * 255).astype('uint8')).save(f'{TEX}/moon.png')
else:
    import bpy, mathutils
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.cycles.transparent_max_bounces = 24
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .95; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 1.1; lo = bpy.data.objects.new('s', l); sc.collection.objects.link(lo); lo.rotation_euler = (.6, .4, 0)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co
    if what == 'blossom':
        def mk(name, col, tr=.35):
            m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); d = nt.nodes.new('ShaderNodeBsdfDiffuse'); t = nt.nodes.new('ShaderNodeBsdfTranslucent'); x = nt.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = tr
            for q in (d, t): q.inputs[0].default_value = (*col, 1)
            nt.links.new(d.outputs[0], x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs[0]); return m
        P = [mk('p0', (.93, .69, .74)), mk('p1', (.9, .56, .64)), mk('p2', (.96, .82, .85))]; ctr = mk('c', (.62, .12, .2)); tw = mk('t', (.1, .05, .04), 0); bud = mk('b', (.75, .2, .32)); leaf = mk('l', (.3, .13, .08))
        def poly(v, f, m):
            me = bpy.data.meshes.new('m'); me.from_pydata([tuple(q) for q in v], [], f); me.materials.append(m); o = bpy.data.objects.new('m', me); sc.collection.objects.link(o)
        def flower(p, n, s, m):
            q = mathutils.Vector(n).to_track_quat('Z', 'Y').to_matrix(); a0 = rng.uniform(0, 6)
            for k in range(5):
                a = a0 + k * 2 * math.pi / 5; ca, sa = math.cos(a), math.sin(a); prof = [(0, .02), (.3, .17), (.6, .29), (.85, .25), (1, .1), (.92, 0)]; L = [(r_, wd) for r_, wd in prof] + [(r_, -wd) for r_, wd in prof[-2::-1]]
                v = [mathutils.Vector((r_ * ca - wd * sa, r_ * sa + wd * ca, .32 * r_ ** 1.6 + abs(wd) * .25)) * s for r_, wd in L]; v = [q @ i + mathutils.Vector(p) for i in v]; poly(v, [tuple(range(len(v)))], m)
            v = [q @ (mathutils.Vector((math.cos(t) * .13, math.sin(t) * .13, .07)) * s) + mathutils.Vector(p) for t in np.linspace(0, 6.28, 9)[:-1]]; poly(v, [tuple(range(8))], ctr)
        for q in range(4):
            ox, oy = (q % 2) * 2.0, (q // 2) * 2.0
            for i in range(5):
                a = rng.uniform(0, 6.28); b = a + rng.normal(0, .4); p0 = np.array([ox, oy, -.5]); p1 = p0 + [.8 * math.cos(a), .8 * math.sin(a), 0]; nn = np.array([-math.sin(a), math.cos(a), 0]) * .012; poly([p0 - nn, p0 + nn, p1 + nn * .5, p1 - nn * .5], [(0, 1, 2, 3)], tw)
            for i in range(78):
                rr = .8 * math.sqrt(rng.random()) * (.75 + .25 * math.sin(3 * rng.random())); a = rng.uniform(0, 6.28); z = .5 * math.sqrt(max(0, 1 - (rr / .86) ** 2)) * rng.uniform(-.8, 1); p = (ox + rr * math.cos(a), oy + rr * math.sin(a), z)
                n = np.array([math.cos(a) * rr * 1.1 + rng.normal(0, .35), math.sin(a) * rr * 1.1 + rng.normal(0, .35), .75]); flower(p, n, rng.uniform(.1, .15), P[int(rng.choice(3, p=[.45, .2, .35]))])
        c.ortho_scale = 4; co.location = (1, 1, 5); sc.render.resolution_x = sc.render.resolution_y = 1024
    else:
        bpy.ops.import_scene.gltf(filepath=os.environ['KYU_FIR']); obs = [o for o in sc.objects if o.type == 'MESH']; print([(o.name, tuple(round(v, 1) for v in o.dimensions)) for o in obs]); best = max(obs, key=lambda o: o.dimensions.z)
        for o in obs:
            if o is not best: o.hide_render = True
        H = best.dimensions.z; bb = [best.matrix_world @ mathutils.Vector(v) for v in best.bound_box]; mx = sum(v.x for v in bb) / 8; my = sum(v.y for v in bb) / 8; mz = min(v.z for v in bb); c.ortho_scale = H * 1.02; co.location = (mx, my - 30, mz + H / 2); co.rotation_euler = (math.pi / 2, 0, 0); sc.render.resolution_x = 512; sc.render.resolution_y = 1024
    sc.render.filepath = f'{TEX}/{what}.png'; sc.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True)
