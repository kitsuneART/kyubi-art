"""The four galleries and the product hall, built from the same timbers, plaster, paper and stone as the village. Visitor enters at y=0 and walks along +y.
python rooms.py build | view <room> | bake <room> <size> <samples> | volume <room>"""
import sys, os, time, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, house as h, garden as g, blend as b, cook as K
from geo import *
from house import plaster, disc, stone, nz2
import town
W, D, H = 8.4, 19.0, 4.1; X = W / 2; ROOMS = ['3d', 'art', 'custom', 'design']; LAMPS = {}; NB = 6; BW = D / NB
T0 = np.array([.95, .9, .85])
def L(n, p, e, r=.06, c=(1, .60, .32)): LAMPS.setdefault(n, []).append((*map(float, p), e, r, c))
def floor(kind):
    AREA[0] = 1.
    if kind == 'wood' or kind == 'dark':
        w = .182
        for i in range(int(W / w) + 1):
            x = -X + (i + .5) * w; y = -rng.uniform(0, 3)
            while y < D: l = rng.uniform(2.4, 3.9); a, c = max(0, y), min(D, y + l); c - a > .05 and beam('hinoki', (x, a + .0008, -.012), (x, c - .0008, -.012), w - .0016, .024, bev=.0014, tn=(np.array([.56, .50, .46]) if kind == 'wood' else np.array([.30, .22, .19])) * tint(.10, .02)); y += l
    if kind == 'tatami':
        for i in range(4):
            for j in range(11):
                x, y = -X + .56 + i * 1.82 + (0 if i < 2 else .0), j * 1.75
                for q in range(2): sheet('tatami', (x, y + q * .875, .0), (1.80, 0, 0), (0, .87, 0), 2, 1, None, tint(.05, .02), (.02, .515 if rng.random() < .5 else .03, .98, .97 if rng.random() < .5 else .94)) if y + q * .875 < D - .4 else None
        for x in (-X + .27, X - .27): [beam('hinoki', (x + q, 0, -.005), (x + q, D, -.005), .13, .02, bev=.002, tn=np.array([.55, .44, .36])) for q in (-.2, -.066, .068, .2)]
    if kind == 'stone':
        y = 0
        while y < D:
            l = rng.choice([.9, 1.2, 1.5]); x = -X - rng.uniform(0, 1.)
            while x < X: w = rng.choice([1.2, 1.5, 1.8]); a, c = max(x, -X), min(x + w, X); e = min(y + l, D); c - a > .05 and sheet('flag', (a + .004, y + .004, 0), (c - a - .008, 0, 0), (0, e - y - .008, 0), 3, 3, lambda P: fbm(P, 1.1, 2) * .0015, tint(.10, .02) * .62); x += w
            y += l
        sheet('shade', (-X, 0, -.012), (W, 0, 0), (0, D, 0), 1, 1)
def ceiling(kind):
    AREA[0] = .6
    if kind == 'coffer':  # board ceiling between fine battens
        for i in range(21): beam('hinoki', (-X + (i + .5) * .4, 0, H), (-X + (i + .5) * .4, D, H), .398, .014, bev=.002, tn=np.array([.62, .50, .42]) * tint(.08))
        for i in range(int(D / .55)): beam('timber', (-X, .3 + i * .55, H - .03), (X, .3 + i * .55, H - .03), .032, .038, bev=.003)
    else:  # open roof timbers: log beams, purlins, boards
        for i in range(int(D / .3)): beam('darkplank', (-X, (i + .5) * .3, H + .62), (X, (i + .5) * .3, H + .62), .298, .02, bev=.002, tn=np.array([.9, .8, .72]) * tint(.12))
        for x in (-2.8, -1.4, 0, 1.4, 2.8): tube('timber', [(x + .02 * np.sin(k), k * D / 10, H + .50) for k in range(11)], .085, 14)
        for i in range(NB + 1): y = min(D - .1, max(.1, i * BW)); t = np.linspace(-1, 1, 9); tube('timber', np.stack([t * X, np.full(9, y), H + .20 + .10 * (1 - t ** 2)], -1), .15, 18, tn=np.array([.9, .85, .8])); [beam('timber', (q, y, H + .3), (q, y, H + .46), .14, .12, (0, 1, 0)) for q in (-2.8, -1.4, 0, 1.4, 2.8)]
        for sx in (-1, 1): sheet('shade', (sx * X, 0 if sx < 0 else D, H - .1), (0, D * -sx, 0) if sx > 0 else (0, D, 0), (0, 0, .8))
def bays(n, s):
    AREA[0] = 1.; post = dict(tn=town.RED * .9 * tint(.05)) if s.get('red') else {}
    for sx in (-1, 1):
        R = 0 if sx < 0 else np.pi
        for i in range(NB + 1): y = min(D - .08, max(.08, i * BW)); beam('timber', (sx * (X - .07), y, 0), (sx * (X - .07), y, H + .1), .17, .17, (0, 1, 0), seg=6, wob=.002, bev=.012, **post)
        for z, hh, w in ((.05, .12, .16), (2.86, .11, .13), (H - .08, .20, .15)): beam('timber', (sx * (X - .06), 0, z), (sx * (X - .06), D, z), w, hh, seg=10, wob=.0015, bev=.008, **post)
        for i in range(NB):
            a, c = i * BW + .085, (i + 1) * BW - .085; y0 = c if sx > 0 else a; v = V(0, (a - c) * sx, 0); P = lambda m, z0, z1: sheet(m, (sx * X, y0 if sx > 0 else y0, z0), v, (0, 0, z1 - z0), 8, 6, lambda P: fbm(P, 1.5, 3) * .003, tint(.02, .005))
            low = s.get('low'); z0 = .11
            if low:
                m = int((c - a) / .2); [beam(low, (sx * (X - .012), a + (j + .5) * (c - a) / m, .1), (sx * (X - .012), a + (j + .5) * (c - a) / m, .96), (c - a) / m - .002, .018, (1, 0, 0), bev=.003, tn=np.array(s.get('lowt', (.95, .82, .72))) * tint(.1)) for j in range(m)]; box('timber', (sx * (X - .03), (a + c) / 2, .98), (.08, c - a, .05), bev=.006, **post); z0 = 1.0
            if s['wall'] == 'paper' or s['wall'] == 'mixed' and (i + (sx > 0)) % 2:
                AREA[0] = 1.
                with at((sx * (X - .035), (a + c) / 2, 0), -sx * np.pi / 2): k = 4 if not low else 4; w = (c - a) / k; [h.shoji(-(c - a) / 2 + j * w, -(c - a) / 2 + (j + 1) * w, .012 if j % 2 else -.02, z0 - .02, 2.81) for j in range(k)]
            else: P('plaster' if s['wall'] == 'mixed' else s['wall'], z0, 2.81)
            if s.get('top') == 'ranma':
                with at((sx * (X - .03), (a + c) / 2, 0), -sx * np.pi / 2): town.lattice(-(c - a) / 2, (c - a) / 2, 0, 2.93, H - .2, step=.09, **post); sheet('paper', (-(c - a) / 2, .03, 2.92), (c - a, 0, 0), (0, 0, H - 3.1))
            else: P(s['wall'] if s['wall'] not in ('paper', 'mixed') else 'plaster', 2.92, H - .18)
def ends(n, s):
    AREA[0] = 1.; aw = 3.2; w = s['wall'] if s['wall'] not in ('paper', 'mixed') else s.get('end', 'clay'); post = dict(tn=town.RED * .9 * tint(.05)) if s.get('red') else {}
    for sx in (-1, 1):
        x0 = -X if sx < 0 else aw / 2; sheet(w, (x0, D, 0), (X - aw / 2, 0, 0), (0, 0, H), 8, 10, lambda P: fbm(P, 1.5, 3) * .003, tint(.02, .005)); beam('timber', (sx * aw / 2, D - .06, 0), (sx * aw / 2, D - .06, H), .2, .2, (0, 1, 0), seg=6, wob=.003, bev=.014, **post); sheet(w, (sx * aw / 2, D + (0 if sx > 0 else 1.1), .2), (0, 1.1 * sx if sx > 0 else -1.1, 0), (0, 0, H - .9), 4, 8, None, 1.)
        beam('timber', (sx * aw / 2 if sx > 0 else -X, D - .03, 2.86), (X if sx > 0 else sx * aw / 2, D - .03, 2.86), .12, .11, **post)
    sheet(w, (-aw / 2, D, 3.2), (aw, 0, 0), (0, 0, H - 3.2), 6, 3, None, 1.); beam('timber', (-aw / 2 - .3, D - .06, 3.16), (aw / 2 + .3, D - .06, 3.16), .16, .16, seg=5, wob=.003, bev=.012, **post); sheet('white' if n == 'art' else 'clay', (-aw / 2, D + 1.1, .2), (aw, 0, 0), (0, 0, 3.3), 8, 8, lambda P: fbm(P, 1.3, 3) * .004, 1.); [beam('hinoki', (-aw / 2, D + .11 + q * .22, .2), (aw / 2, D + .11 + q * .22, .2), .219, .04, bev=.003, tn=np.array([.40, .29, .24]) * tint(.06)) for q in range(5)]; beam('timber', (-aw / 2, D, .13), (aw / 2, D, .13), .12, .24, tn=T0 * .8); sheet('shade', (-aw / 2, D, 3.4), (0, 1.1, 0), (aw, 0, 0))
    if s['ceil'] == 'open': sheet(w, (-X, D, H), (W, 0, 0), (0, 0, .7), 10, 2, None, 1.); sheet(w, (X, 0, H), (-W, 0, 0), (0, 0, .7), 10, 2, None, 1.)
    L(n, (0, D + .35, 3.15), .8, .1)
    # the wall behind the visitor, with the sliding entrance
    AREA[0] = .4; sheet(w, (X, 0, 0), (-W, 0, 0), (0, 0, H), 10, 6, lambda P: fbm(P, 1.5, 3) * .003, 1.)
    with at((0, .02, 0), np.pi): [h.shoji(-1.84 + j * .92, -.92 + j * .92, .0 if j % 2 else -.03, .02, 2.3) for j in range(4)]; beam('timber', (-2., 0, 2.36), (2., 0, 2.36), .14, .14, **post); [beam('timber', (q, 0, 0), (q, 0, 2.4), .15, .15, (0, 1, 0), **post) for q in (-1.92, 1.92)]
def pendant(n, x, y, z, s=1.3, e=2.2):
    lamp0 = h.LAMPS[:]; h.chochin(V(x, y, z), s); h.LAMPS[:] = lamp0; tube('black', [(x, y, z + .1), (x, y, H + .5 if n in ('custom', '3d') else H)], .005, 6); L(n, (x, y, z - .24 * s), e, .12)
def spot(n, x, y, tx, e=5., z=None):  # black track light aimed at the wall or a stand
    z = H - .42 if z is None else z; d = nz(V(tx - x, 0, 1.6 - z)); p = V(x, y, z); tube('black', [p - d * .02, p + d * .17], .045, 16, tn=1.); disc('brass', p + d * .16, d, [(0, -.02), (.036, -.02), (.04, .0), (.046, .012), (.046, -.03)], 16, 1.); tube('black', [p, (x, y, z + .14)], .010, 8); disc('lamp', p + d * .155, d, [(0, 0), (.034, 0)], 14, 1.); L(n, p + d * .2, e, .03, (1, .80, .60))
def room(n):
    seed(200 + ROOMS.index(n)); s = {'3d': dict(wall='clay', low='darkplank', floor='stone', ceil='open', top='ranma'), 'art': dict(wall='white', floor='wood', ceil='coffer'), 'custom': dict(wall='mixed', low='cedar', lowt=(1, .95, .9), floor='tatami', ceil='open', end='clay'), 'design': dict(wall='clay', floor='dark', ceil='coffer', top='ranma', red=True)}[n]
    floor(s['floor']); ceiling(s['ceil']); bays(n, s); ends(n, s)
    if n == 'art':  # a museum: picture rail, wall washers, a bench to sit on
        AREA[0] = .8
        for sx in (-1, 1):
            box('black', (sx * 1.95, D / 2, H - .26), (.04, D - 1, .045), bev=.004); [spot(n, sx * 1.95, 1.55 + i * BW / 1.0 + 0, sx * X, 5.5) for i in range(6)]; [box('black', (sx * 1.95, y, H - .13), (.012, .012, .24)) for y in np.arange(1, D, 3)]
            beam('brass', (sx * (X - .012), .2, 2.80), (sx * (X - .012), D - .2, 2.80), .012, .018, bev=.003)
        for q in range(3): beam('hinoki', (-.2 + q * .2, 11, .43), (-.2 + q * .2, 13.1, .43), .196, .05, bev=.008, seg=5, tn=np.array([.5, .38, .30]) * tint(.08))
        for y in (11.4, 12.7): [beam('timber', (x, y, 0), (x, y, .4), .07, .07, (0, 1, 0), bev=.008) for x in (-.22, .22)]; beam('timber', (-.24, y, .34), (.24, y, .34), .05, .08)
        for y in (3.2, 9.5, 15.8): pendant(n, 0, y, 3.55, 1.5, 1.4)
    if n == '3d':  # print house: work benches at the end, spools of filament on shelves, paper lanterns
        for y in (3.0, 7.6, 12.2, 16.6): pendant(n, 0, y, 3.45, 1.35, 2.4)
        for sx in (-1, 1):
            AREA[0] = .8
            for z in (.95, 1.55, 2.15): beam('hinoki', (sx * 2.9 - 1.0, D - .22, z), (sx * 2.9 + 1.0, D - .22, z), .36, .035, bev=.005, tn=np.array([.5, .4, .33]) * tint(.05)); [beam('timber', (sx * 2.9 + q, D - .06, z - .10), (sx * 2.9 + q, D - .34, z - .10), .03, .06) for q in (-.8, .8)]
            cols = [(.55, .02, .015), (.7, .62, .5), (.02, .02, .022), (.42, .24, .06), (.06, .10, .16)]
            for j, z in enumerate((.95, 1.55, 2.15)):
                for i in range(5): spool(V(sx * 2.9 - .78 + i * .39, D - .24, z + .122), cols[(i * 2 + j * 3 + (sx > 0)) % 5])
            spot(n, sx * 1.4, D - 2.2, sx * 3.0, 4.)
        for sx in (-1, 1): [spot(n, sx * .9, y, sx * 2.6, 3.6, 3.75) for y in (4.8, 8.4, 12., 15.6)]; box('black', (sx * .9, D / 2, 3.92), (.04, D - 2, .04), bev=.004)
    if n == 'custom':  # the maker's room: a long table with paper, brushes, wood samples and rolls
        for y in (3.0, 7.6, 12.2): pendant(n, 0, y, 3.35, 1.7, 2.8)
        table(n, V(0, D - 1.75, 0)); pendant(n, -.7, D - 1.75, 2.55, 1.1, 1.8); pendant(n, .7, D - 1.75, 2.55, 1.1, 1.8)
        for sx in (-1, 1): [spot(n, sx * .9, y, sx * 2.6, 2.6, 3.75) for y in (4.8, 8.4, 12., 15.6)]
    if n == 'design':  # red columns and hanging lights at different heights
        for i in range(9): pendant(n, (-1, 1, 0)[i % 3] * (1.7 if i % 3 < 2 else .0), 2.0 + i * 1.95, (3.5, 3.2, 3.65)[i % 3], (1., 1.25, .8)[i % 3], 1.7)
        for sx in (-1, 1): [spot(n, sx * .9, y, sx * 2.6, 3., 3.85) for y in (4.8, 8.4, 12., 15.6)]
def spool(c, col):
    R = lambda r, a: [(r * np.cos(a), r * np.sin(a))]; col = np.array(col)
    for q in (-.036, .036): disc('black', c + V(0, q, 0), (0, -1, 0), [(.026, -.002), (.098, -.002), (.1, 0), (.098, .002), (.026, .002)], 28, 1.)
    disc('lacquer', c, (0, -1, 0), [(.086, -.034), (.0875, -.028), (.0865, -.02), (.0875, -.012), (.0865, -.004), (.0875, .004), (.0865, .012), (.0875, .02), (.0865, .028), (.086, .034)], 28, np.clip(col / .25, 0, 3))
def table(n, c):
    AREA[0] = 1.2; z = .74
    for q in range(5): beam('hinoki', c + V(-1.5, -.44 + q * .22, z), c + V(1.5, -.44 + q * .22, z), .218, .055, bev=.007, seg=6, wob=.001, tn=np.array([.78, .66, .56]) * tint(.08))
    for x in (-1.3, 1.3): [beam('timber', c + V(x, y, 0), c + V(x, y, z - .03), .09, .09, (0, 1, 0), bev=.01) for y in (-.42, .42)]; beam('timber', c + V(x, -.42, .16), c + V(x, .42, .16), .05, .08)
    beam('timber', c + V(-1.3, 0, .16), c + V(1.3, 0, .16), .05, .08); zt = z + .028
    for i in range(7): a = rng.normal(0, .25); p = c + V(-.85 + rng.uniform(-.25, .25), rng.uniform(-.16, .1), zt + .002 + i * .0012); u = V(np.cos(a), np.sin(a), 0) * .42; v = V(-np.sin(a), np.cos(a), 0) * .3; sheet('shide', p - u / 2 - v / 2, u, v, 6, 5, lambda P: np.maximum(0, fbm(P, 3, 2)) * .008, 1.)
    for i in range(6): p = c + V(-.15 + i * .05, .28 + .015 * (i % 2), zt + .032); tube('shide', [p - V(0, .3, 0) * .5 + V(.2, 0, 0), p + V(0, .3, 0) * .5 + V(.2, 0, 0)], .028, 16, tn=np.array([1, .96, .88]) * tint(.08))
    lathe('granite', [(0, 0), (.05, 0), (.062, .02), (.06, .09), (.052, .11), (.047, .11), (.05, .08), (.045, .02), (0, .015)], c + V(.62, .22, zt), 24)
    for i in range(7): a = i * .9; q = V(np.cos(a) * .03, np.sin(a) * .03, 0); p = c + V(.62, .22, zt) + q; e = p + q * 1.6 + V(0, 0, .22 + .03 * (i % 3)); tube('bamboo', [p + V(0, 0, .02), e], .0045, 8); tube('black', [e, e + nz(e - p) * .035], [.007, .002], 8)
    for i, m in enumerate(('hinoki', 'timber', 'darkplank', 'cedar', 'hinoki', 'timber')): beam(m, c + V(.86 + (i % 3) * .16, -.30 + (i // 3) * .2, zt + .010), c + V(.86 + (i % 3) * .16, -.13 + (i // 3) * .2, zt + .010), .13, .018, bev=.003, tn=[1., 1.5, 1., 1.1, .5, .8][i] * np.ones(3))
    beam('brass', c + V(.2, -.36, zt + .003), c + V(.72, -.33, zt + .003), .03, .004, bev=.001); g.PLANTS.clear(); g.put(g.load('tea_set_01', 5000), c + V(-1.25, .24, zt), .9, .7, 1.)
def hall():  # dark wall of charred boards and a stone floor for the single work
    seed(230); AREA[0] = 1.
    for i in range(110): x = -11 + (i + .5) * .2; beam('darkplank', (x, 0, 0), (x, 0, 6.2), .197, .024, (0, 1, 0), bev=.004, tn=np.array([.30, .27, .26]) * tint(.16))
    for z in (.1, 3.4): beam('timber', (-11, -.05, z), (11, -.05, z), .07, .16, seg=16, wob=.002, tn=T0 * .4)
    y = -13.
    while y < 0:
        l = 1.3; x = -11 - rng.uniform(0, 1.)
        while x < 11: w = rng.choice([1.3, 1.95, 2.6]); sheet('flag', (x + .003, y + .003, 0), (w - .006, 0, 0), (0, l - .006, 0), 2, 2, None, tint(.10, .02) * .30); x += w
        y += l
def stands():
    """what products stand on or hang in; the page copies these per product"""
    M = {}; g.PLANTS.clear(); G.clear()
    def keep(n): M[n] = [(k, x.arrays()) for k, x in G.items() if x.p]; G.clear()
    seed(240); AREA[0] = 1.; w = .86; hh = .92
    def plinth(top, body, tn=None, tn2=None):
        for i in range(4):
            with at((0, 0, 0), i * np.pi / 2): [beam(body, (-w / 2 + (j + .5) * w / 4, -w / 2 + .012, .07), (-w / 2 + (j + .5) * w / 4, -w / 2 + .012, hh - .02), w / 4 - .0015, .022, (0, 1, 0), bev=.003, tn=tn * tint(.06, .02)) for j in range(4)]; beam('timber', (-w / 2, -w / 2, .02), (-w / 2, -w / 2, hh), .045, .045, (0, 1, 0), bev=.006, tn=tn2); beam('timber', (-w / 2, -w / 2 + .01, .055), (w / 2, -w / 2 + .01, .055), .04, .09, bev=.006, tn=tn2)
    plinth(0, 'hinoki', np.array([.55, .44, .37])); [beam('timber', (-w / 2 - .03, -w / 2 + .06 + q * .185, hh + .018), (w / 2 + .03, -w / 2 + .06 + q * .185, hh + .018), .184, .036, bev=.006, tn=T0 * .8) for q in range(5)]; keep('stand_custom')
    plinth(0, 'darkplank', np.array([.55, .48, .44]), T0 * .6); stone(V(0, 0, hh + .02), V(w / 2 + .03, w / 2 + .03, .022), .12, 'granite', 13, .02); keep('stand_3d')
    plinth(0, 'red', np.array([.9, .9, .9]), T0 * .5); box('black', (0, 0, hh + .018), (w + .07, w + .07, .036), bev=.008, tn=1.); beam('brass', (-w / 2 - .036, 0, hh + .018), (w / 2 + .036, 0, hh + .018), w + .078, .006, bev=.001, tn=1.); keep('stand_design')
    k = 64; lathe('lacquer', [(0, 0), (1.27, 0), (1.29, .012), (1.29, .13), (1.275, .15), (1.25, .155), (.86, .155), (.80, .165), (.78, .19), (.78, .60), (.80, .625), (.88, .64), (.90, .655), (.90, .69), (.885, .705), (.86, .71), (0, .71)], (0, 0, 0), k * 2, tn=np.array([.018, .015, .016]) / .25); lathe('brass', [(.901, .664), (.906, .666), (.906, .680), (.901, .682)], (0, 0, 0), k * 2, tn=1.); lathe('brass', [(1.291, .05), (1.296, .052), (1.296, .062), (1.291, .064)], (0, 0, 0), k * 2, tn=1.); keep('stand_hall')
    # picture frame: one moulded side, 1 m long along x; the page stretches and turns it
    pr = np.array([[0, .012], [.0, .045], [.006, .052], [.02, .052], [.026, .046], [.034, .044], [.040, .036], [.052, .034], [.058, .028], [.060, .020], [.060, 0]]); x = np.array([0., 1.]); nn = len(pr)
    dn = np.gradient(pr, axis=0); N = nz2(np.c_[np.zeros(nn), dn[:, 1], -dn[:, 0]] * -1); N[:, 1:] = np.where((N[:, 2:] < -.2), -N[:, 1:], N[:, 1:]); P = np.array([[a, -q[0], q[1]] for a in x for q in pr]); NN = np.array([[0, -n[1], n[2]] for a in x for n in N]); F = np.array([[i + z for z in y] for i in range(nn - 1) for y in ((0, 1, nn + 1), (0, nn + 1, nn))]); G['timber'].add(P, NN, np.stack([np.tile(np.r_[0, np.cumsum(np.hypot(*np.diff(pr, axis=0).T))], 2) / .62, np.repeat([0, .5], nn)], -1), fix(P, NN, F), None, None, T0 * .55); keep('frame')
    return M
VIEWS = {'a': ((0, .9, 1.7), (0, 7, 1.6)), 'b': ((-.4, 9, 1.65), (3.2, 13, 1.6)), 'c': ((.3, 13.2, 1.7), (0, 19, 1.5))}
def light(n):
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.01, .012, .02, 1)
    for x, y, z, e, r, c in LAMPS[n]: l = bpy.data.lights.new('p', 'POINT'); l.energy = 25 * e; l.color = c; l.shadow_soft_size = r; o = bpy.data.objects.new('p', l); sc.collection.objects.link(o); o.location = (x, y, z)
if __name__ == '__main__':
    what = sys.argv[1]; t = time.time(); f = K.OUT + '/rooms.pkl'
    if what == 'build':
        R = {}
        for n in ROOMS: G.clear(); g.PLANTS.clear(); room(n); Z = K.split(dict(G)); Z.update({(k, 'vol'): x.arrays() for k, x in g.PLANTS.items()}); K.pack([m for (k, p), m in Z.items() if p == 'lm']); R[n] = Z; print(n, sum(len(m['f']) for m in Z.values()), {k[0]: len(m['f']) for k, m in Z.items()})
        G.clear(); g.PLANTS.clear(); hall(); R['hall'] = K.split(dict(G)); R['stands'] = stands(); pickle.dump((R, LAMPS, g.TEXOF), open(f, 'wb')); print({n: sum(len(a['f']) for _, a in x) for n, x in R['stands'].items()}, round(time.time() - t), 's')
    else:
        R, LM, T = pickle.load(open(f, 'rb')); LAMPS.update(LM); n = sys.argv[2]; bpy.ops.wm.read_factory_settings(use_empty=True); Z = R[n]; K.GLOW = .4
        if what == 'view':
            [K.add(n, [(k[0], m)], T) for k, m in Z.items()]; light(n)
            for v in sys.argv[3:]: b.shot(f'{K.OUT}/r_{n}_{v}.png', VIEWS[v][0], VIEWS[v][1], 22, (960, 540), 10, .6)
        if what == 'bake':
            b.BUMP = 0; [K.add(n, [(k[0], m)], T) for k, m in Z.items() if k[1] != 'lm']; light(n); r = K.bake(K.joined([(k[0], m) for k, m in Z.items() if k[1] == 'lm'], T), (int(sys.argv[3]),) * 2, int(sys.argv[4])); np.savez(f'{K.OUT}/lm_room_{n}.npz', map=r)
        if what == 'volume':
            b.BUMP = 0; [K.add(n, [(k[0], m)], T) for k, m in Z.items()]; light(n); P = np.stack([a.ravel() for a in np.meshgrid(np.linspace(-4, 4, 20), np.linspace(.3, 19.8, 44), np.linspace(.15, 3.6, 9), indexing='ij')], -1).reshape(20, 44, 9, 3).transpose(2, 1, 0, 3).reshape(-1, 3); r = K.probes(P, 32).reshape(9, 44, 20, 6, 3); np.savez(f'{K.OUT}/lm_vol_{n}.npz', map=r)
        print('DONE', what, n, round(time.time() - t), 's')
