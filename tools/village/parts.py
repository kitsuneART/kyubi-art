"""Japanese building parts: curved tiled roofs, shoji, houses, torii, stone lanterns, pagoda."""
import math, numpy as np
from geo import T, R

def roof(k, w, d, z, H, ridge, lift=.45, thick=.16, mat='roof', gable=0.0, caps=True):
    """Curved hip roof centred on the origin. w,d = eave size; ridge = ridge length; gable>0 puts a gabled top (irimoya)."""
    prof = lambda v: H * (.62 * v + .38 * v * v)
    top = 1 - gable if gable else 1.0
    def side(wid, run, rl, rot, end):
        k.push(R('z', rot)); vm = top
        def p(u, v, dz=0):
            v = v * vm; half = (wid / 2) * (1 - v) + (rl / 2) * v; x = (2 * u - 1) * half; y = -run * (1 - v)
            return (x, y, z + prof(v) + lift * abs(2 * u - 1) ** 3 * (1 - v) ** 2 + dz)
        sl = math.hypot(run, H) * vm
        k.grid(mat, p, 18, 9, lambda u, v: ((2 * u - 1) * ((wid / 2) * (1 - v * vm) + rl / 2 * v * vm), v * sl))
        k.grid('wood', lambda u, v: p(u, v * .55, -thick), 12, 3, lambda u, v: (u * wid, v * 2), flip=True)       # soffit
        k.grid('wood', lambda u, v: p(u, 0, -thick * (1 - v)), 12, 1, lambda u, v: (u * wid, v * thick))           # fascia
        if caps:                                                                                                   # round eave tiles + rafters
            n = int(wid / .3)
            for i in range(n):
                q = p((i + .5) / n, 0); k.push(T(q[0], q[1] + .05, q[2] - .01) @ R('x', math.pi / 2)); k.lathe('roofcap', [(.085, 0), (.085, .11)], 8); k.pop()
            n = int(wid / .55)
            for i in range(n):
                u = (i + .5) / n; a = np.array(p(u, .02, -thick - .06)); b = np.array(p(u, .42, -thick - .06)); b[0] = a[0]
                L = np.linalg.norm(b - a); k.box('wood', (a + b) / 2, (.08, L, .1), R('x', math.atan2(b[2] - a[2], b[1] - a[1])))
        k.pop()
    run_y, run_x = d / 2, w / 2
    side(w, run_y, ridge, 0, 0); side(w, run_y, ridge, math.pi, 0)
    side(d, run_x if not gable else run_x, 0 if not gable else 0, math.pi / 2, 1); side(d, run_x, 0, -math.pi / 2, 1)
    # hip ridges
    for sx in (-1, 1):
        for sy in (-1, 1):
            pts = []
            for i in range(9):
                v = i / 8 * top; hx = (w / 2) * (1 - v) + (ridge / 2) * v; pts.append((sx * hx, sy * (d / 2) * (1 - v), z + prof(v) + lift * (1 - v) ** 2 + .05))
            k.tube('roofcap', pts, .11, 6)
    if gable:
        zt = z + prof(top); hw = (w / 2) * gable + (ridge / 2) * top; hd = (d / 2) * gable; H2 = H - prof(top) + .5 * gable * d * .35
        over = .45
        for sy in (-1, 1):
            def g(u, v): return ((2 * u - 1) * (hw + over), sy * (hd + .12) * (1 - v), zt + H2 * (.75 * v + .25 * v * v) + .1 * abs(2 * u - 1) ** 3)
            k.grid(mat, g, 14, 5, lambda u, v: ((2 * u - 1) * (hw + over), v * math.hypot(hd, H2)), flip=sy > 0)
            k.grid('wood', lambda u, v: tuple(np.array(g(u, v)) - (0, 0, .1)), 6, 3, lambda u, v: (u * hw * 2, v), flip=sy < 0)
        for sx in (-1, 1):
            x = sx * (hw - .1); f = (0, 1, 2) if sx > 0 else (2, 1, 0); P = [(x, -hd, zt - .05), (x, hd, zt - .05), (x, 0, zt + H2 - .1)]
            k.add('plaster', P, [f], [[(P[i][1], P[i][2]) for i in f]])
            for sy in (-1, 1):                                                                                      # barge boards
                a = np.array((sx * (hw + over), sy * (hd + .12), zt)); b = np.array((sx * (hw + over), 0, zt + H2)); L = np.linalg.norm(b - a)
                k.box('wood', (a + b) / 2 - (0, 0, .1), (.07, L + .1, .24), R('x', math.atan2(b[2] - a[2], b[1] - a[1])))
        ridge2, zr = (hw + over) * 2, zt + H2
    else: ridge2, zr = ridge, z + H
    if ridge2 > .5:
        k.box('roofcap', (0, 0, zr + .1), (ridge2 + .1, .26, .3)); k.box('roofcap', (0, 0, zr + .28), (ridge2 + .2, .36, .07))
        for sx in (-1, 1): k.push(T(sx * (ridge2 / 2 + .05), 0, zr + .2) @ R('y', math.pi / 2)); k.lathe('roofcap', [(.24, -.08), (.27, 0), (.2, .08)], 10); k.pop()
    return zr

def shoji(k, w, h, cols=3, rows=6, paper='shoji'):
    """A sliding panel in the xz plane, facing -y, bottom centre at the origin."""
    k.add(paper, [(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]])
    b = .05
    for x in (-w / 2 + b / 2, w / 2 - b / 2): k.box('lattice', (x, -.025, h / 2), (b, .05, h))
    k.box('lattice', (0, -.025, h - b / 2), (w, .05, b)); k.box('lattice', (0, -.03, .17), (w, .04, .34))
    for i in range(1, cols): k.box('lattice', (-w / 2 + w * i / cols, -.015, h / 2), (.018, .03, h))
    for j in range(1, rows): k.box('lattice', (0, -.015, .34 + (h - .34) * j / rows), (w, .03, .018))

def wall(k, w, h, wains=1.0, mat='plaster', low='planks'):
    """Timber frame wall in the xz plane facing -y."""
    if wains: k.box(low, (0, 0, wains / 2), (w, .1, wains))
    k.box(mat, (0, .01, (h + wains) / 2), (w, .08, h - wains))
    k.box('wood', (0, -.03, wains), (w, .1, .1)); k.box('wood', (0, -.03, h - .09), (w, .14, .18))

def body(k, w, d, h, z, spec, front=True):
    """One storey: posts, walls, and openings with shoji. Front faces -y."""
    n = spec['bays']; bw = w / n
    for sy in (-1, 1):
        for i in range(n + 1): k.box('wood', (-w / 2 + i * bw, sy * d / 2, z + h / 2), (.17, .17, h))
    for sx in (-1, 1):
        k.box('wood', (sx * w / 2, 0, z + h / 2), (.17, .17, h))
        for sy in (-1, 1):
            k.push(T(sx * w / 2, sy * d / 4, z) @ R('z', sx * math.pi / 2)); wall(k, d / 2, h, spec['wains'], spec['mat'], spec['low'])
            if spec.get('sidewin') and sy < 0: k.push(T(0, -.07, 1.05)); shoji(k, 1.3, 1.1, 4, 4); k.pop()
            k.pop()
    for i in range(n):
        x = -w / 2 + (i + .5) * bw; k.push(T(x, d / 2, z) @ R('z', math.pi)); wall(k, bw, h, spec['wains'], spec['mat'], spec['low']); k.pop()
        k.push(T(x, -d / 2, z)); o = spec['open'][i]
        if o == 'w': wall(k, bw, h, spec['wains'], spec['mat'], spec['low'])
        else:
            dh = 2.05; k.box('wood', (0, 0, dh + .06), (bw, .16, .12)); k.box(spec['mat'], (0, .01, (dh + h) / 2 + .06), (bw, .08, h - dh - .12)); k.box('wood', (0, -.03, h - .09), (bw, .14, .18))
            if o == 's':
                for sx in (-1, 1): k.push(T(sx * bw / 4, .02 * sx, 0)); shoji(k, bw / 2 - .02, dh, 3, 6); k.pop()
            elif o == 'g':                                                                       # lattice window over boards
                k.box(spec['low'], (0, .02, .35), (bw, .08, .7)); k.push(T(0, .03, .7))
                k.add('shoji', [(-bw / 2, 0, 0), (bw / 2, 0, 0), (bw / 2, 0, dh - .7), (-bw / 2, 0, dh - .7)], [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]])
                for j in range(int(bw / .1)): k.box('lattice', (-bw / 2 + .05 + j * .1, -.05, (dh - .7) / 2), (.035, .05, dh - .7))
                k.box('lattice', (0, -.06, (dh - .7) / 2), (bw, .03, .05)); k.pop()
            elif o == 'd':                                                                       # the entrance: warm light behind a noren
                k.add('glow', [(-bw / 2, .7, 0), (bw / 2, .7, 0), (bw / 2, .7, dh), (-bw / 2, .7, dh)], [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]])
                for sx in (-1, 1): k.box('planks', (sx * bw / 2, .35, dh / 2), (.06, .7, dh))
                k.box('planks', (0, .35, dh), (bw, .7, .05)); k.box('hinoki', (0, .35, .01), (bw, .7, .04))
        k.pop()

def house(k, s):
    w, d, h = s['w'], s['d'], s['h']; b = .55
    k.box('stone', (0, 0, b / 2 - .6), (w + .7, d + .7, b + 1.2)) 
    ew = 1.25; fy = -d / 2 - ew / 2 - .1                                                          # engawa
    k.box('hinoki', (0, fy, b + .06), (w + .4, ew, .08))
    for i in range(s['bays'] + 1):
        x = -w / 2 + i * w / s['bays']; k.box('wood', (x, -d / 2 - ew, b + h / 2 - .1), (.15, .15, h - .05)); k.box('stone', (x, -d / 2 - ew, -.2), (.36, .36, 1.2)); k.box('wood', (x, -d / 2 - ew, .42), (.13, .13, .3))
    k.box('wood', (0, -d / 2 - ew, b + h - .15), (w + .4, .15, .22))
    dx = -w / 2 + (s['open'].index('d') + .5) * w / s['bays']
    for i in range(3): k.box('stone', (dx, fy - ew / 2 - .25 - .34 * i, -.05 - .19 * i), (1.9 + .15 * i, .42, 1.0))
    body(k, w, d, h, b, s); z = b + h
    if s.get('floors', 1) == 2:
        roof(k, w + 2.9, d + 3.6, z - .12, 1.35, w - 1.2, .3); z2 = z + .95; s2 = dict(s, **s['up']); body(k, s2['w'], s2['d'], s2['h'], z2, s2)
        zr = roof(k, s2['w'] + 2.4, s2['d'] + 2.4, z2 + s2['h'] - .1, s2['rh'], s2['w'] * .5, .42, gable=.52)
    else: zr = roof(k, w + 3.0, d + 3.9, z - .12, s['rh'], w * .55, .5, gable=s.get('gable', .5))
    return dict(door=(dx, -d / 2 - ew - 1.6, .0), noren=(dx, -d / 2 - .06, b + 2.0, w / s['bays'] - .2), sign=(dx, -d / 2 - ew - .12, b + h + .38), top=zr)

def torii(k, w=5.2, h=5.6, r=.27, mat='red'):
    for sx in (-1, 1):
        k.tube(mat, [(sx * (w / 2 + .22), 0, -.3), (sx * (w / 2 + .1), 0, h * .5), (sx * w / 2, 0, h)], [r * 1.05, r, r * .92], 18)
        k.lathe('stone', [(.52, -.4), (.52, .22), (.4, .34)], 18, (sx * (w / 2 + .2), 0, 0))
        k.lathe('roofcap', [(r * 1.14, .3), (r * 1.12, .75)], 18, (sx * (w / 2 + .19), 0, 0))
    cur = lambda x, z: z + .32 * abs(x / (w / 2 + 1.25)) ** 2.4
    for mat2, zz, th, dp, ov in ((mat, h + .16, .34, .5, 1.05), ('roofcap', h + .43, .2, .66, 1.28)):
        L = w / 2 + ov; n = 16
        for i in range(n):
            a, b = -L + 2 * L * i / n, -L + 2 * L * (i + 1) / n; za, zb = cur(a, zz), cur(b, zz)
            k.box(mat2, ((a + b) / 2, 0, (za + zb) / 2), (math.hypot(b - a, zb - za) + .012, dp, th), R('y', -math.atan2(zb - za, b - a)))
    k.box(mat, (0, 0, h - .95), (w + 1.5, .24, .36)); k.box('roofcap', (0, -.02, h - .36), (.62, .2, .84))
    for sx in (-1, 1): k.box(mat, (sx * (w / 2 + .32), 0, h - .75), (.12, .36, .1))

def toro(k, s=1.0):
    q = lambda p: [(a * s, b * s) for a, b in p]; ph = math.pi / 6
    k.lathe('stone', q([(.42, -.2), (.42, .12), (.36, .2), (.2, .26)]), 6, phase=ph)
    k.lathe('stone', q([(.17, .24), (.145, .6), (.18, .66), (.145, .72), (.16, 1.12)]), 12)
    k.lathe('stone', q([(.18, 1.1), (.38, 1.24), (.4, 1.32), (.26, 1.36)]), 6, phase=ph)
    for i in range(6): a = i * math.pi / 3 + ph; k.box('stone', (.235 * s * math.cos(a), .235 * s * math.sin(a), 1.53 * s), (.075 * s, .075 * s, .36 * s), R('z', a))
    k.lathe('glow', q([(.17, 1.36), (.17, 1.7)]), 6, phase=ph, cap=False)
    k.lathe('stone', q([(.25, 1.68), (.52, 1.74), (.5, 1.82), (.3, 1.94), (.1, 2.06)]), 6, phase=ph)
    k.lathe('stone', q([(.06, 2.04), (.12, 2.14), (.1, 2.24), (.01, 2.36)]), 10)

def pagoda(k, n=5):
    z = 0; k.box('stone', (0, 0, .2), (8.4, 8.4, 1.6)); z = 1.0
    for i in range(n):
        w = 5.4 - i * .62; h = 2.3 - i * .12
        s = dict(bays=3, wains=.7, mat='plaster', low='red', open=['g', 's' if i else 'd', 'g'])
        body(k, w, w, h, z, s); k.box('red', (0, 0, z + .02), (w + 1.3, w + 1.3, .1))
        roof(k, w + 3.4, w + 3.4, z + h - .1, 1.15 if i < n - 1 else 2.2, .3, .5, caps=i < 2); z += h + .75
    k.tube('metal', [(0, 0, z + .8), (0, 0, z + 4.6)], [.1, .04], 8)
    for i in range(7): k.lathe('metal', [(.36 - i * .03, 0), (.4 - i * .03, .06), (.36 - i * .03, .12)], 14, (0, 0, z + 1.5 + i * .32))
