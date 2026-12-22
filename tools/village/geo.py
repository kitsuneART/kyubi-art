"""Small geometry kit: collects faces per material with real-world UVs, then turns them into Blender meshes."""
import math, numpy as np
from collections import defaultdict

SCALE = dict(wood=2.0, planks=2.4, plaster=3.0, stone=2.6, path=3.2, ground=5.0, roof=1.2, bark=1.6, rock=2.5,
             red=2.0, hinoki=2.4, tatami=1.9, concrete=4.0, metal=1.0)

def T(x=0, y=0, z=0):
    m = np.eye(4); m[:3, 3] = (x, y, z); return m
def R(ax, a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[ax]
    m[i, i] = m[j, j] = c; m[i, j] = -s; m[j, i] = s; return m

class Kit:
    def __init__(s): s.g = defaultdict(lambda: dict(v=[], f=[], uv=[], n=0)); s.m = [np.eye(4)]
    def push(s, m): s.m.append(s.m[-1] @ m)
    def pop(s): s.m.pop()
    def add(s, mat, v, f, uv):
        """v (n,3), f list of index tuples, uv list of per-corner (u,v) in metres (divided by the material scale)"""
        g = s.g[mat]; v = np.asarray(v, float); M = s.m[-1]
        g['v'].append(v @ M[:3, :3].T + M[:3, 3]); k = SCALE.get(mat.split('.')[0], 1.0)
        g['f'] += [tuple(i + g['n'] for i in q) for q in f]
        g['uv'] += [[(a / k, b / k) for a, b in q] for q in uv]; g['n'] += len(v)
    def box(s, mat, c, d, rot=None, off=None):
        d = np.asarray(d, float); h = d / 2; c = np.asarray(c, float)
        P = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * h
        F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        ax = [(1, 2), (1, 2), (0, 2), (0, 2), (0, 1), (0, 1)]
        o = (c.sum() * 1.37) % 7 if off is None else off
        uv = []
        for q, (a, b) in zip(F, ax):
            if d[b] > d[a]: a, b = b, a         # grain follows the long side
            uv.append([(P[i][a] + o, P[i][b] + o * .7) for i in q])
        if rot is not None: P = P @ rot[:3, :3].T
        s.add(mat, P + c, F, uv)
    def grid(s, mat, fn, nu, nv, uvfn, flip=False):
        v = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        t = [uvfn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        f = []
        for j in range(nv):
            for i in range(nu):
                a = j * (nu + 1) + i; q = (a, a + 1, a + nu + 2, a + nu + 1); f.append(q[::-1] if flip else q)
        s.add(mat, v, f, [[t[i] for i in q] for q in f])
    def lathe(s, mat, prof, seg, c=(0, 0, 0), cap=True, phase=0):
        """prof: [(radius, z)] bottom to top"""
        c = np.asarray(c, float); v = []; f = []; uv = []; n = len(prof)
        for r, z in prof:
            for k in range(seg):
                a = 2 * math.pi * k / seg + phase; v.append(c + (r * math.cos(a), r * math.sin(a), z))
        for j in range(n - 1):
            for k in range(seg):
                a, b = j * seg + k, j * seg + (k + 1) % seg; f.append((a, b, b + seg, a + seg))
                R0 = max(prof[j][0], prof[j + 1][0]) * 2 * math.pi / seg
                uv.append([(k * R0, prof[j][1]), ((k + 1) * R0, prof[j][1]), ((k + 1) * R0, prof[j + 1][1]), (k * R0, prof[j + 1][1])])
        if cap:
            for j, o in ((0, -1), (n - 1, 1)):
                if prof[j][0] > 1e-3:
                    q = [j * seg + k for k in range(seg)][::o]; f.append(tuple(q)); uv.append([(v[i][0], v[i][1]) for i in q])
        s.add(mat, v, f, uv)
    def tube(s, mat, pts, rad, seg=8):
        pts = np.asarray(pts, float); v = []; f = []; uv = []; L = 0; Ls = []
        a = None
        for i, p in enumerate(pts):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; d /= np.linalg.norm(d) + 1e-9
            if a is None: a = np.cross(d, np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([0, 1., 0]))
            a = a - d * (a @ d); a /= np.linalg.norm(a); b = np.cross(d, a)      # carry the frame along: no twists
            if i: L += np.linalg.norm(p - pts[i - 1])
            Ls.append(L); r = rad[i] if hasattr(rad, '__len__') else rad
            v += [p + r * (math.cos(t) * a + math.sin(t) * b) for t in np.arange(seg) * 2 * math.pi / seg]
        r0 = rad[0] if hasattr(rad, '__len__') else rad
        for j in range(len(pts) - 1):
            for k in range(seg):
                a, b = j * seg + k, j * seg + (k + 1) % seg; f.append((a, b, b + seg, a + seg)); w = 2 * math.pi * r0 / seg
                uv.append([(Ls[j], k * w), (Ls[j], (k + 1) * w), (Ls[j + 1], (k + 1) * w), (Ls[j + 1], k * w)])
        s.add(mat, v, f, uv)

def to_object(name, g, bpy, smooth=35):
    me = bpy.data.meshes.new(name); me.from_pydata(np.concatenate(g['v']).tolist(), [], g['f'])
    u = me.uv_layers.new(name='UV0'); u.data.foreach_set('uv', np.array([c for q in g['uv'] for c in q], 'f').ravel())
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if smooth:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(smooth))
    return o
