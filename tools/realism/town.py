"""The village: four trade houses, neighbours, pagoda, gates, garden walls, path, pond and planting, on the layout the site already uses
(tools/village/land.py). Everything that repeats (tiles, lanterns, rocks, plants) is stored once and placed many times.   Metres, x right, y ahead, z up."""
import sys, os, json, bpy
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'village'))
import land as LA, house as h, garden as g
from geo import *
from house import stone, disc, shoji, plaster, ridge, oni, surf, tiles, nz2
ZONES = {}; LAMPS = []   # zone name -> its pieces; lamps in world space (x, y, z, strength)
px = lambda y: 2.6 * np.sin(np.asarray(y) * .062) + .8 * np.sin(np.asarray(y) * .021 + 1)
base = lambda y: .055 * np.maximum(0, y) - .012 * np.maximum(0, np.asarray(y) - 70)
POND = V(float(px(27.6)) + 6.0, 27.6); WL = float(base(27.6)) - .17
NEAR = [(14, 1, 21., .3, 'custom'), (36, -1, 21., .35, 'design'), (55, 1, 22., .3, 'art'), (74, -1, 21., .3, '3d')]   # houses further back: y, side, distance, turn, which model
def lamp(p, e=1., r=.0): LAMPS.append((*world(p), e))
def zone(n):
    ZONES[n] = dict(G); G.clear()

# ---------- the land
def pond(x, y): a = np.arctan2(y - POND[1], x - POND[0]); r = np.hypot((x - POND[0]) * 1.12, y - POND[1]); return r - (2.0 + .30 * np.sin(a * 2 + .6) + .18 * np.sin(a * 3 + 2) + .08 * np.sin(a * 5))
def seg(x, y, a, b): d = b - a; k = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1); return np.hypot(x - a[0] - d[0] * k, y - a[1] - d[1] * k)
DOORS = {}
def pads():
    P = [(*LA.frame(H)[:2], LA.frame(H)[2], 4.6, 2.5) for H in LA.HOUSES] + [(float(px(y)) + s * o, y, float(base(y)) + .5, 5.5, 5.) for y, s, o, *_ in NEAR] + [(float(px(98)) - 1, 101, float(base(98)) + .35, 5., 3.)]
    return P
def height(x, y, detail=True):
    x, y = np.asarray(x, float), np.asarray(y, float); d = np.abs(x - px(y)); far = np.maximum(0, d - 17); n = .22 * np.sin(x * .31 + 1.3) * np.cos(y * .27) + .12 * np.sin(x * .83 + y * .61)
    hill = 11 * (1 - np.exp(-(far / 17) ** 1.7)) + np.maximum(0, far - 14) * .16; back = np.maximum(0, y - 108) * .26; z = base(y) + hill * (.8 + .2 * np.sin(y * .11 + x * .05)) + back + n * np.clip((d - 2.4) / 3, 0, 1)
    if detail: z = z + fbm(np.stack([x.ravel(), y.ravel(), x.ravel() * 0], -1), .55, 3, 3).reshape(x.shape) * .07 * np.clip((d - 1.9) / 1.2, 0, 1)
    for X, Y, Z, r, f in pads(): k = np.clip((np.hypot(x - X, y - Y) - r) / f, 0, 1); k = k * k * (3 - 2 * k); z = Z - .06 + (z - Z + .06) * k
    for a, b in DOORS.values(): k = np.clip((seg(x, y, a, b) - .8) / 1.4, 0, 1); z = base(y) + (z - base(y)) * k
    q = pond(x, y); z = np.where(q < 1.4, base(POND[1]) + (z - base(POND[1])) * np.clip((q - .1) / 1.3, 0, 1), z); return z - .75 * np.clip((.12 - q) / .8, 0, 1) ** .8
hz = lambda x, y: float(height(np.array([x]), np.array([y]))[0])
def pathd(x, y):  # distance to the edge of the paved way
    d = np.abs(x - px(y)) - 1.45
    for a, b in DOORS.values(): d = np.minimum(d, seg(x, y, a, b) - .8)
    return np.where(y > 97, np.maximum(d, y - 97), d)
def hugs(x, y):  # distance to the nearest house wall (rough)
    d = np.full(np.shape(x), 1e9)
    for H in LA.HOUSES:
        X, Y, _, w = LA.frame(H); c, s = np.cos(w), np.sin(w); u = (x - X) * c + (y - Y) * s; v = -(x - X) * s + (y - Y) * c; d = np.minimum(d, np.maximum(np.abs(u) - SPEC[H['id']]['bays'] * .91 - .3, np.maximum(v - 3.1, -v - 3.9)))
    return d
LAND = (-32., 34., -20., 108.)   # the part of the land that has its own light map
def ground():
    out = {}
    for tier, (nx, ny) in dict(hi=(170, 420), lo=(84, 190)).items():
        u = np.linspace(-1, 1, nx); ux = np.sign(u) * (np.abs(u) * .17 + np.abs(u) ** 2.6 * .83) * 82; y = np.r_[np.linspace(-34, -14, 12)[:-1], np.linspace(-14, 104, ny), np.linspace(104, 150, 16)[1:]]; X, Y = np.meshgrid(ux, y); X = X + px(Y); x, y2 = X.ravel(), Y.ravel(); z = height(x, y2); P = np.stack([x, y2, z], -1); n = nx; m = len(y)
        F = np.array([[j * n + i + k for k in q] for j in range(m - 1) for i in range(n - 1) for q in ((0, 1, n + 1), (0, n + 1, n))]); N = smooth(P, F); N *= np.sign(N[:, 2:]); nn = fbm(P * [1, 1, 0], 1.1, 3, 5)
        w = np.clip((pathd(x, y2) - .16 - nn * .42) / .35, 0, 1); w = np.minimum(w, np.clip((hugs(x, y2) - .5 + nn * .2) / .3, 0, 1)); w *= np.clip((pond(x, y2) - .02) / .2, 0, 1); a, b, c, d = LAND; l = np.stack([(x - a) / (b - a), (y2 - c) / (d - c)], -1)
        A = dict(p=P, n=N, t=P[:, :2] / 3., l=np.clip(l, .002, .998), c=np.stack([w] * 3, -1), f=fix(P, N, F)); fy = P[A['f'][:, 0], 1]; e = np.r_[-99, np.arange(0, 100, 14), 999]; out[tier] = [sub(A, (fy >= p) & (fy < q)) for p, q in zip(e, e[1:])]
    return out
def sub(A, k): f = A['f'][k]; u, inv = np.unique(f, return_inverse=True); return dict({q: v[u] for q, v in A.items() if q not in ('f', 'ch', 'w')}, f=inv.reshape(-1, 3))
def flags():
    """crazy paving over the whole way: no two stones alike"""
    seed(5); C = []; y = -13.6
    while y < 97.2:
        for o in np.linspace(-1.12, 1.12, 4): C.append((float(px(y)) + o + rng.uniform(-.2, .2), y + rng.uniform(-.2, .2)))
        y += .69
    for a, b in DOORS.values():
        L = np.linalg.norm(b - a); t = (b - a) / L; s = V(-t[1], t[0]); [C.append(tuple(a + t * (k + rng.uniform(-.12, .12)) + s * (o + rng.uniform(-.12, .12)))) for k in np.arange(.4, L + .1, .62) for o in (-.52, .06, .56) if abs((a + t * k)[0] - px((a + t * k)[1])) > 1.45]
    C = np.array(C); keep = []; [keep.append(p) for p in C if all(np.hypot(*(p - q)) > .43 for q in keep[-60:]) and (len(keep) < 60 or np.min(np.hypot(*(np.array(keep) - p).T)) > .43)]; C = np.array(keep); out = dict(hi=[], lo=[])
    for i, p in enumerate(C):
        d = C - p; dd = np.hypot(*d.T); nb = (dd > 0) & (dd < 1.7); r0, tl, an, tn, o2 = .52 + rng.uniform(-.06, .05), rng.normal(0, .009, 2), rng.random() * 6.3, tint(.22, .05), rng.random(2); z0 = float(base(p[1])) + .055 + rng.normal(0, .005)
        for tier, m, rings, dz in (('hi', 40, [0, .5, .86, .955, 1., 1.012, 1.], [0, 0, -.001, -.008, -.026, -.05, -.13]), ('lo', 22, [0, .8, .96, 1.01, 1.], [0, 0, -.007, -.035, -.12])):
            a = np.linspace(0, 2 * np.pi, m, endpoint=False); dr = np.stack([np.cos(a), np.sin(a)], -1); R = np.full(m, r0)
            for v, l in zip(d[nb], dd[nb]): c = dr @ (v / l); R = np.where(c > .05, np.minimum(R, (l / 2 - .021) / np.maximum(c, .05)), R)
            for _ in range(2): R = np.minimum(R, (np.roll(R, 1) + np.roll(R, -1) + R) / 3 * 1.004)
            R = R * (1 + .02 * noise(np.stack([np.cos(a), np.sin(a), a * 0 + i * 3.7], -1), 3)); k = len(rings); q = np.concatenate([p + dr * (R * r)[:, None] for r in rings]); z = base(q[:, 1]) - base(p[1]) + z0 + np.repeat(dz, m) + (q - p) @ tl + fbm(np.c_[q, np.full(len(q), i * 5.1)], 5, 3) * .010 * (np.repeat(rings, m) < .99); P = np.c_[q, z]
            F = np.array([[j * m + s, j * m + (s + 1) % m, (j + 1) * m + (s + 1) % m] for j in range(k - 1) for s in range(m)] + [[j * m + s, (j + 1) * m + (s + 1) % m, (j + 1) * m + s] for j in range(k - 1) for s in range(m)]); F = F[m * 0:]; N = smooth(P, F); N *= np.sign(N[:, 2].sum()); N[:m] = V(0, 0, 1); sk = np.repeat([0] * (k - 2) + [.03, .09], m)[:, None]; T = (q - p + np.tile(dr, (k, 1)) * sk) @ np.array([[np.cos(an), np.sin(an)], [-np.sin(an), np.cos(an)]]) / 1.3 + o2; sh = np.repeat([1] * (k - 3) + [.85, .5, .2], m)[:, None]; A, B, c0, d0 = LAND
            out[tier].append(dict(p=P, n=N, t=T, c=tn * sh, l=np.stack([(q[:, 0] - A) / (B - A), (q[:, 1] - c0) / (d0 - c0)], -1), f=fix(P, N, F)))
    res = {}
    for t, L in out.items():
        e = np.r_[-99, np.arange(0, 100, 14), 999]; res[t] = []
        for a, b in zip(e, e[1:]):
            S = [x for x, c in zip(L, C) if a <= c[1] < b]
            if not S: continue
            k = np.r_[0, np.cumsum([len(x['p']) for x in S])]; res[t].append(dict({q: np.concatenate([x[q] for x in S]) for q in 'pntcl'}, f=np.concatenate([x['f'] + o for x, o in zip(S, k)])))
    print('paving stones', len(C)); return res

# ---------- houses
SPEC = {'3d': dict(bays=4, front='gosw', side='plaster', low='darkplank', up=3, upk='k'), 'art': dict(bays=5, front='wgogs', side='plaster', low='plaster'), 'custom': dict(bays=4, front='sogk', side='cedar', low='cedar'), 'design': dict(bays=5, front='kgogk', side='clay', low='darkplank', up=3, upk='k', red=True)}
RED = np.array([1.9, .20, .13])
def lattice(x0, x1, y, z0, z1, mat='timber', step=.075, **k):  # upright bars in front of paper
    n = max(3, int((x1 - x0) / step)); [beam(mat, (x0 + (i + .5) * (x1 - x0) / n, y, z0), (x0 + (i + .5) * (x1 - x0) / n, y, z1), .024, .034, (0, 1, 0), bev=.003, **k) for i in range(n)]
    for z in (z0 + .03, z0 + (z1 - z0) * .36, z1 - .03): box(mat, ((x0 + x1) / 2, y + .012, z), (x1 - x0, .04, .05), bev=.004, **k)
def body(s):
    """walls of the ground floor; the front is described bay by bay: s shoji, g shoji with glass, o entrance, w wall with window, k lattice"""
    X0, D, FL = h.X0, h.D, h.FL; nb = s['bays']; zp = 2.95; zk = FL + 1.82; post = .125; xs = np.linspace(-X0, X0, nb + 1); ys = np.linspace(0, D, 4); RT = dict(tn=RED * tint(.05)) if s.get('red') else {}
    AREA[0] = 1.
    for x in xs: beam('timber', (x, 0, .3), (x, 0, zp), post, post, (0, 1, 0), seg=5, wob=.0025, bev=.009)
    for z, hh, w in ((.36, .16, .15), (zp + .02, .2, .14), (zk + .055, .11, .1)): beam('timber', (-X0 - .1, 0, z), (X0 + .1, 0, z), w, hh, seg=10, wob=.002, bev=.008)
    AREA[0] = .3
    for x in xs: beam('timber', (x, D, .3), (x, D, zp), post, post, (0, 1, 0), bev=.009)
    for z, hh, w in ((.36, .16, .15), (zp + .02, .2, .14), (zk + .055, .11, .1)): beam('timber', (-X0 - .1, D, z), (X0 + .1, D, z), w, hh, bev=.008)
    plaster((X0, D + .012, .44), (-2 * X0, 0, 0), (0, 0, zp - .44), s['side'] if s['side'] in ('plaster', 'clay') else 'plaster'); AREA[0] = .7
    for x in (-X0, X0):
        sg = np.sign(x); [beam('timber', (x, y, .3), (x, y, zp), post, post, (0, 1, 0), seg=4, wob=.0025, bev=.009) for y in ys[1:-1]]
        for z, hh, w in ((.36, .16, .15), (zp + .02, .2, .14), (zk + .055, .11, .1), (FL + .92, .09, .09)): beam('timber', (x, -.05, z), (x, D + .05, z), w, hh, seg=6, wob=.002, bev=.008)
        for a, b in zip(ys, ys[1:]):
            boards = lambda m, z0, z1: [beam(m, (x + sg * .03, a + (i + .5) * (b - a) / 11, z0), (x + sg * .03, a + (i + .5) * (b - a) / 11, z1), (b - a) / 11 - .002, .018, (sg, 0, 0), bev=.003, tn=np.array([.95, .82, .72]) * tint(.12)) for i in range(11)]
            top = s['side'] if s['side'] in ('plaster', 'clay') else None
            if top: sheet(top, (x + sg * .012, a if sg > 0 else b, FL + .9), (0, (b - a) * sg, 0), (0, 0, zp - FL - .9), 6, 6, lambda P: fbm(P, 1.6, 3) * .003)
            else: boards('darkplank', FL + .97, zp - .06)
            if s['low'] in ('darkplank', 'cedar'): boards('darkplank', .42, FL + .9)
            else: sheet('plaster', (x + sg * .012, a if sg > 0 else b, .42), (0, (b - a) * sg, 0), (0, 0, FL + .5), 6, 4, lambda P: fbm(P, 1.6, 3) * .003)
            for i in range(4): y = a + i * (b - a) / 3; beam('timber', (x + sg * .05, y, .42), (x + sg * .05, y, FL + .9), .035, .022, (sg, 0, 0), bev=.004)
            box('timber', (x + sg * .07, (a + b) / 2, FL + .955), (.09, b - a, .03), bev=.006)
        for y in ((ys[0] + ys[1]) / 2, (ys[1] + ys[2]) / 2):
            for i in range(13): beam('timber', (x + sg * .05, y - .55 + i * .0917, FL + 1.1), (x + sg * .05, y - .55 + i * .0917, FL + 1.68), .026, .03, (1, 0, 0), bev=.003)
            for z in (FL + 1.08, FL + 1.7): box('timber', (x + sg * .05, y, z), (.07, 1.22, .045))
            sheet('paper', (x + sg * .02, y - .55 * sg, FL + 1.1), (0, 1.1 * sg, 0), (0, 0, .6))
    AREA[0] = 1.; zs, ze = FL + .02, zk; e = post / 2; dx = 0
    for (a, b), c in zip(zip(xs, xs[1:]), s['front']):
        plaster((a, -.008, zk + .5), (b - a, 0, 0), (0, 0, zp - zk - .5)); box('timber', ((a + b) / 2, 0, zk + .5), (b - a - post, .06, .05)); n = 15; [beam('timber', (a + e + (i + .5) * (b - a - post) / n, 0, zk + .11), (a + e + (i + .5) * (b - a - post) / n, 0, zk + .48), .016, .022, (0, 1, 0), bev=.002, **RT) for i in range(n)]; sheet('paper', (a, .02, zk + .11), (b - a, 0, 0), (0, 0, .37)); w2 = (b - a - post) / 2 + .01; x1 = a + e; xc = (a + b) / 2
        if c == 'w':
            plaster((a, -.008, FL + .62), (b - a, 0, 0), (0, 0, zk - FL - .62), 'clay' if s['side'] == 'clay' else 'plaster')
            for i in range(12): x = a + (i + .5) * (b - a) / 12; beam('darkplank', (x, -.03, FL), (x, -.03, FL + .62), (b - a) / 12 - .002, .018, (0, 1, 0), bev=.003, tn=np.array([.95, .82, .72]) * tint(.12))
            box('timber', (xc, -.04, FL + .64), (b - a - post, .07, .045)); lattice(xc - .5, xc + .5, -.045, FL + .92, FL + 1.55, step=.09); [box('timber', (xc, -.045, z), (1.14, .075, .05)) for z in (FL + .9, FL + 1.57)]; sheet('paper', (xc - .5, -.012, FL + .92), (1., 0, 0), (0, 0, .64))
        elif c == 'k': lattice(a + e, b - e, -.03, FL + .03, zk, step=.082, **RT); sheet('paper', (a + e, .03, FL + .3), (b - a - post, 0, 0), (0, 0, zk - FL - .3)); beam('hinoki', (a + e, .03, FL + .16), (b - e, .03, FL + .16), .02, .28, bev=.002, tn=np.array([.6, .5, .42]))
        elif c == 'o': dx = xc; shoji(x1 - .02, x1 + w2 * .42, .012, zs, ze); shoji(x1 + 2 * w2 - w2 * .42, x1 + 2 * w2, .012, zs, ze)
        else: shoji(x1, x1 + w2, .012, zs, ze, c == 'g'); shoji(x1 + w2 - .02, x1 + 2 * w2 - .02, -.024, zs, ze, c == 'g')
        for z, hh in ((FL, .05), (zk, .04)): beam('timber', (a, -.006, z), (b, -.006, z), .13, hh, bev=.004, tn=np.array([1.25, 1.12, 1.]))
    return dx
def engawa(s, dx):
    X0, D, FL, EN = h.X0, h.D, h.FL, h.EN; yo = -EN + .06; n = 8; w = (EN - .02) / n; AREA[0] = 1.
    for i in range(n):
        y = -.075 - (i + .5) * w * .97; cut = np.sort(np.r_[-X0 - .06, rng.uniform(-1.6, 1.6), X0 + .06])
        for a, b in zip(cut, cut[1:]): beam('hinoki', (a + .001, y, FL - .035 + rng.normal(0, .0012)), (b - .001, y, FL - .035 + rng.normal(0, .0012)), w * .97 - .006, .03, bev=.004, seg=6, wob=.0008, tn=np.array([.80, .70, .62]) * tint(.13, .03))
    beam('timber', (-X0 - .1, yo + .02, FL - .13), (X0 + .1, yo + .02, FL - .13), .1, .15, seg=10, wob=.002, bev=.008)
    for x in np.linspace(-X0, X0, s['bays'] + 1):
        beam('timber', (x, yo, .16), (x, yo, 2.62), .115, .115, (0, 1, 0), seg=6, wob=.003, bev=.012); beam('timber', (x, yo, 2.45), (x, .0, 2.55), .07, .12, seg=3, wob=.002)
        for y in (yo, -.2): stone(V(x, y, .02), V(.17, .16, .15), n=8)
    beam('timber', (-X0 - .55, yo, 2.72), (X0 + .55, yo, 2.72), .13, .19, seg=14, wob=.004, bev=.012); AREA[0] = .4
    for x in np.arange(-X0, X0 + .1, .91): beam('timber', (x, -.1, .3), (x, yo, .3), .07, .08)
    for x0, x1, y in ((-X0 - .12, X0 + .12, 0), (-X0 - .12, X0 + .12, D)):
        x = x0
        while x < x1 - .05: l = min(rng.uniform(.5, .9), x1 - x); stone(V(x + l / 2, y, .05), V(l / 2 - .006, .14, .235), .3, 'granite', 7); x += l
    for x in (-X0, X0):
        y = .15
        while y < D - .15: l = min(rng.uniform(.5, .9), D - .12 - y); stone(V(x, y + l / 2, .05), V(.14, l / 2 - .006, .235), .3, 'granite', 7); y += l
    stone(V(dx, -EN - .28, .13), V(.95, .24, .16), .35, 'granite', 18); stone(V(dx + .05, -EN - .82, .03), V(.6, .24, .1), .55, 'granite', 14)
def room(s, dx):  # what you see through the open doors: tatami, clay walls, painted sliding doors, floor lamps
    X0, FL = h.X0, h.FL; y1 = 3.64; zc = 2.72; AREA[0] = .5; nb = s['bays']
    for i in range(nb):
        for j in range(4): x, y = -X0 + .06 + i * 1.79, .07 + j * .875; sheet('tatami', (x, y, FL), (1.785, 0, 0), (0, .87, 0), 2, 1, None, tint(.06, .02), (.02, .515 if rng.random() < .5 else .03, .98, .97 if rng.random() < .5 else .94))
    for i in range(int(X0 * 2 / .4)): x = -X0 + (i + .5) * .4; beam('hinoki', (x, 0, zc), (x, y1, zc), .398, .012, bev=.002, tn=np.array([.7, .58, .48]) * tint(.08))
    for i in range(6): y = .3 + i * .6; beam('timber', (-X0, y, zc - .025), (X0, y, zc - .025), .03, .035, bev=.003)
    plaster((-X0 + .02, 0, FL), (0, y1, 0), (0, 0, 2.3), 'clay'); plaster((X0 - .02, y1, FL), (0, -y1, 0), (0, 0, 2.3), 'clay'); plaster((-X0, y1 + .02, FL), (2 * X0, 0, 0), (0, 0, 2.3), 'clay'); beam('timber', (-X0, y1, FL + 1.88), (X0, y1, FL + 1.88), .1, .09)
    n = 4
    for i in range(n): x = dx - n * .47 + i * .94; sheet('cloth', (x + .03, y1 - .01, FL + .03), (.88, 0, 0), (0, 0, 1.78), 1, 1, None, np.array([.86, .8, .68])); [box('black', (x + q, y1 - .02, FL + .92), (.022, .03, 1.82), bev=.004) for q in (.015, .925)]; [box('black', (x + .47, y1 - .02, FL + z), (.94, .03, .022), bev=.004) for z in (.015, 1.82)]; disc('metal', V(x + (.82 if i % 2 else .12), y1 - .022, FL + .85), (0, -1, 0), [(0, 0), (.024, .001), (.03, .005), (.034, .0)])
    for x, y in ((dx - 1.25, 2.4), (dx + 1.45, 1.7), (-X0 + .8, 1.2), (X0 - .8, 1.3)):
        if abs(x) < X0 - .3: inst('andon', np.eye(3), (x, y, FL)); lamp((x, y, FL + .34), 1.1)
def upper(s, zf, zs):  # upper floor: plaster and lattice windows
    X0, D = h.X0, h.D; nb = s['up']; zp = h.ZE + .03; xs = np.linspace(-X0, X0, nb + 1); ys = np.linspace(0, D, 3); RT = dict(tn=RED * tint(.05)) if s.get('red') else {}; AREA[0] = .75
    for x in xs: beam('timber', (x, 0, zf), (x, 0, zp), .12, .12, (0, 1, 0), seg=3, wob=.002, bev=.009); beam('timber', (x, D, zf), (x, D, zp), .12, .12, (0, 1, 0), bev=.009)
    for y in ys[1:-1]: [beam('timber', (x, y, zf), (x, y, zp), .12, .12, (0, 1, 0), bev=.009) for x in (-X0, X0)]
    for z, hh in ((zs, .12), (zp - .08, .18), (zp - .42, .08)): [beam('timber', (-X0 - .1, y, z), (X0 + .1, y, z), .13, hh, seg=8, wob=.002, bev=.008) for y in (0, D)]; [beam('timber', (x, -.05, z), (x, D + .05, z), .13, hh, seg=6, wob=.002, bev=.008) for x in (-X0, X0)]
    for a, b in zip(xs, xs[1:]): sheet('paper', (a, .02, zs + .05), (b - a, 0, 0), (0, 0, zp - .42 - zs)); lattice(a + .06, b - .06, -.02, zs + .06, zp - .46, step=.085, **RT); plaster((a, -.008, zp - .4), (b - a, 0, 0), (0, 0, .35)); plaster((a, -.008, zf), (b - a, 0, 0), (0, 0, zs - zf))
    plaster((X0, D + .01, zf), (-2 * X0, 0, 0), (0, 0, zp - zf))
    for x in (-X0, X0): sg = np.sign(x); sheet('plaster', (x + sg * .012, 0 if sg > 0 else D, zf), (0, D * sg, 0), (0, 0, zp - zf), 8, 5, lambda P: fbm(P, 1.6, 3) * .003); y = D / 2; sheet('paper', (x + sg * .02, y - .5 * sg, zs + .15), (0, sg, 0), (0, 0, .75)); [beam('timber', (x + sg * .05, y - .5 + i * .083, zs + .13), (x + sg * .05, y - .5 + i * .083, zs + .92), .026, .03, (1, 0, 0), bev=.003) for i in range(13)]; [box('timber', (x + sg * .05, y, z), (.07, 1.1, .045)) for z in (zs + .13, zs + .92)]
    box('hinoki', (0, .9, zf + .02), (2 * X0, 1.8, .02)); AREA[0] = .75
def skirt(front):  # lower roof of a two-storey house: slopes against the upper walls
    for sd in 'fb': tiles(sd, front)
    for sd in 'lr': tiles(sd, h.DG)
    eaves(front)
    for sd, sy in (('f', 1), ('b', -1)):
        for sx in (-1, 1): q = sx * sy; d = np.linspace(h.DG - .02, .10, 12); ridge(surf(sd, q * (h.EX - d), d, .035), 3, .2, .064); oni(surf(sd, q * (h.EX - .02), .03, .13), (sx, -sy, 0), .66)
    for y, sg in ((0, 0),): pass
def eaves(front):
    AREA[0] = .5
    for sd in 'fblr':
        dm = front if sd in 'fb' else h.DG; ds = np.linspace(.03, dm, 20); k = np.linspace(-1, 1, 33); P = np.concatenate([surf(sd, k * float(h.width(sd, d)), np.full(33, d), -.027) for d in ds]); F = np.array([[j * 33 + i + x for x in y] for j in range(19) for i in range(32) for y in ((0, 1, 34), (0, 34, 33))]); N = smooth(P, F); N *= -np.sign(N[:, 2].sum()); G['shade'].add(P, N, P[:, :2] / .62, fix(P, N, F), None, None, .7)
        U = h.EX if sd in 'fb' else h.HD; m = int(U / .303)
        for i in range(-m, m + 1):
            u = i * .303 + (.0 if sd in 'fb' else .1); d9 = min(1.75, U - abs(u) - .05)
            if d9 < .2: continue
            for a, b, o, w, hh in ((.05, min(d9, .95), -.075, .046, .055), (.55, d9, -.135, .055, .066)):
                if b - a > .1: beam('timber', surf(sd, u, a, o), surf(sd, u, b, o), w, hh, bev=.004)
        e = np.linspace(-U, U, 19)
        for a, b in zip(e, e[1:]): beam('timber', surf(sd, a, .045, -.022), surf(sd, b, .045, -.022), .07, .05, bev=.006); beam('timber', surf(sd, a * (U - .55) / U, .55, -.105), surf(sd, b * (U - .55) / U, .55, -.105), .06, .05, bev=.006)
        for r in range(9):
            d0 = .06 + r * .2; w = U - d0 - .1; e = np.linspace(-w, w, 6)
            for a, b in zip(e, e[1:]): p, q = surf(sd, a, d0, -.038), surf(sd, b, d0, -.038); beam('hinoki', p, q, .196, .014, surf(sd, 0, d0, 1) - surf(sd, 0, d0, 0), bev=.002, tn=np.array([.62, .5, .42]) * tint(.1))
def house(k):
    s = SPEC[k]; seed(100 + list(SPEC).index(k)); nb = s['bays']; info = {}
    with at((0, -2.73, 0)):  # origin: centre of the walls
        if s.get('up'):
            hx = s['up'] * .91 + .0; h.setup(nb); DGF = .9 - h.YF; h.setup(nb, dg=h.EX - hx, hip=True); skirt(DGF); zs = float(h.H(DGF)) + .16; dx = body(s); engawa(s, dx); room(s, dx); ex = h.X0
            with at((0, .9, 0)):
                h.setup(s['up'], depth=3.64, en=0., ze=zs + 1.42, over=.95, front=.85, back=.85, dg=1.3); upper(s, 3.0, zs); AREA[0] = .5; h.roof()
            h.setup(nb)
        else: h.setup(nb); AREA[0] = .5; h.roof(); dx = body(s); engawa(s, dx); room(s, dx)
        for x in np.linspace(-h.X0, h.X0, nb + 1)[:-1] + .91:
            if abs(abs(x - dx) - 1.82) < .1 or nb == 5 and abs(abs(x - dx) - 1.82) < .1: inst('chochin', np.eye(3), (x, -.92, 2.5)); lamp((x, -.92, 2.3), 1.4)
        for q in (-1, 1): inst('chochin', np.eye(3) * .8, (dx + q * .62, -.98, 2.52)); lamp((dx + q * .62, -.98, 2.35), .7)
        info = dict(door=world((dx, -h.EN - 1.75, 0)), noren=world((dx, -.06, 2.33)), sign=world((dx, -1.36, 3.46)), dx=dx, label=world((dx, -1.4, 4.0)))
    return info

# ---------- gate, pagoda, walls, posts
def torii(w=4.6, hh=5.0, r=.23, rope=True):
    AREA[0] = .7
    for sx in (-1, 1):
        L = np.linspace(0, 1, 9); tube('red', [(sx * (w / 2 + .2 * (1 - t)), 0, -.3 + t * (hh + .3)) for t in L], [r * (1.06 - .14 * t) for t in L], 28, tw=1.); lathe('granite', [(.0, -.4), (.46, -.4), (.47, .14), (.44, .21), (.34, .27), (r + .02, .28)], (sx * (w / 2 + .19), 0, 0), 28); lathe('black', [(r * 1.12, .24), (r * 1.13, .3), (r * 1.11, .78), (r * 1.06, .8)], (sx * (w / 2 + .18), 0, 0), 28)
        for t in (.35, .62): lathe('black', [(r * 1.0, -.035), (r * 1.03, -.03), (r * 1.03, .03), (r * 1.0, .035)], (sx * (w / 2 + .2 * (1 - t)), 0, -.3 + t * (hh + .3)), 24)
    cur = lambda x, z: z + .30 * np.abs(x / (w / 2 + 1.2)) ** 2.4
    def arc(m, z, th, dp, ov, tn=None):
        x = np.linspace(-w / 2 - ov, w / 2 + ov, 25); a = np.stack([x, x * 0, cur(x, z)], -1); R = np.array([[-dp / 2 + .015, -th / 2], [dp / 2 - .015, -th / 2], [dp / 2, -th / 2 + .015], [dp / 2 + .02, th / 2 - .015], [dp / 2 + .005, th / 2], [-dp / 2 - .005, th / 2], [-dp / 2 - .02, th / 2 - .015], [-dp / 2, -th / 2 + .015]])
        for i in range(8):
            p, q = R[i], R[(i + 1) % 8]; n = nz(V(0, q[1] - p[1], -(q[0] - p[0]))); P = np.concatenate([a + [0, p[0], p[1]], a + [0, q[0], q[1]]]); F = np.array([[j + x for x in y] for j in range(24) for y in ((0, 1, 26), (0, 26, 25))]); N = np.tile(n, (50, 1)); T = np.stack([np.r_[p[0], q[0]].repeat(25) / .62 + np.r_[p[1], q[1]].repeat(25), np.tile(x, 2) / 1.9], -1); G[m].add(P, N, T, fix(P, N, F), np.stack([np.tile(x - x[0], 2), np.repeat([0, np.hypot(*(q - p))], 25)], -1), (x[-1] - x[0], np.hypot(*(q - p))), 1. if tn is None else tn)
        for e in (0, -1): P = a[e] + np.c_[np.zeros(8), R]; n = V(-1 if e == 0 else 1, 0, 0); N = np.tile(n, (8, 1)); G[m].add(P, N, R / .6, fix(P, N, np.array([[0, i, i + 1] for i in range(1, 7)])), None, None, 1.)
    arc('red', hh + .13, .26, .40, 1.0); arc('red', hh + .34, .17, .50, 1.16); arc('black', hh + .46, .08, .62, 1.26); beam('red', (-w / 2 - .72, 0, hh - .82), (w / 2 + .72, 0, hh - .82), .2, .30, seg=10, wob=.002, bev=.012, tn=1.); beam('red', (0, 0, hh - .68), (0, 0, hh + .02), .16, .3, (0, 1, 0), bev=.01, tn=1.)
    for sx in (-1, 1): [beam('red', (sx * (w / 2 + .05 + q), -.16, hh - .63), (sx * (w / 2 + .05 + q), .16, hh - .63), .1, .07, bev=.01, tn=.9) for q in (-.31, .31)]
    if rope:  # twisted straw rope with paper streamers
        t = np.linspace(0, 1, 120); x = (t - .5) * (w - .4); z = hh - 1.12 - .30 * (1 - (2 * t - 1) ** 2); rr = .035 + .055 * np.sin(np.pi * t) ** .8
        for k in range(3): a = t * 60 + k * 2.094; tube('rope', np.stack([x, -.18 + np.cos(a) * rr * .55, z + np.sin(a) * rr * .55], -1), rr * .72, 8, tn=1.)
        for q in (.2, .4, .6, .8):
            X = (q - .5) * (w - .4); Z = float(np.interp(q, t, z)) - .06
            for j in range(4): o = .05 * (j % 2); sheet('shide', (X - .05 + o, -.2 - .004 * j, Z - .11 * (j + 1)), (.1, 0, -.02), (0, .002, .115), 1, 1, None, 1.)
def pagoda():
    AREA[0] = .35; z = 0; stoneb = [box('granite', (0, 0, .15), (7.6, 7.6, .9), bev=.03), box('granite', (0, 0, .62), (6.6, 6.6, .24), bev=.03)]
    for i in range(6): box('granite', (0, -3.9 - i * .28, .5 - i * .13), (2.2, .3, .26), bev=.02)
    z = .74
    for i in range(5):
        w = 4.9 - i * .52; hh = 2.05 - i * .1; a = w / 2; xs = np.linspace(-a, a, 4)
        for k in range(4):
            with at((0, 0, z), k * np.pi / 2):
                for x in xs[:-1]: tube('red', [(x, -a, 0), (x, -a, hh)], .1, 14, tn=1.)
                for q, m in ((.12, .16), (hh * .62, .1), (hh - .1, .18)): beam('red', (-a - .1, -a, q), (a + .1, -a, q), .13, m, bev=.01, tn=.95)
                for j, (p, q) in enumerate(zip(xs, xs[1:])):
                    if j == 1: sheet('paper', (p + .1, -a + .03, .2), (q - p - .2, 0, 0), (0, 0, hh * .62 - .25)); lattice(p + .1, q - .1, -a + .0, .2, hh * .62 - .04, 'red', .1, tn=.8)
                    else: sheet('plaster', (p, -a + .02, .2), (q - p, 0, 0), (0, 0, hh * .62 - .2)); lattice(p + .25, q - .25, -a - .0, .45, hh * .62 - .2, 'green', .09, tn=1.)
                    sheet('plaster', (p, -a + .02, hh * .62), (q - p, 0, 0), (0, 0, hh * .38))
                for x in xs:  # bracket sets under the eaves
                    for l in range(3): box('red', (x, -a - .10 - l * .16, hh - .02 + l * .11), (.12, .42, .09), bev=.008, tn=.9); box('red', (x, -a - .14 - l * .18, hh + .04 + l * .11), (.55 + l * .12, .11, .08), bev=.008, tn=.9)
                if i: y = -a - .5; [beam('red', (-a - .5, y, q), (a + .5, y, q), .06, .06, bev=.008, tn=1.) for q in (.12, .34, .58)]; [beam('red', (x, y, -.05), (x, y, .66), .07, .07, (0, 1, 0), bev=.008, tn=1.) for x in np.linspace(-a - .5, a + .5, 6)[:-1]]
        with at((0, 0, z + hh + .2 - .0)):
            ov = 1.45; h.setup(half=a, depth=2 * a, en=0, ze=0., over=ov, front=ov, back=ov, dg=a + ov, hip=True, rise=.42); top = i == 4; dm = h.HD - .1 if top else ov + .55
            with at((0, -a, 0)):
                for sd in 'fblr': tiles(sd, dm, .30, .26)
                eaves(dm)
                for sd, sy in (('f', 1), ('b', -1)):
                    for sx in (-1, 1): d = np.linspace(dm, .10, 9); ridge(surf(sd, sx * sy * (h.EX - d), d, .035), 3, .2, .07, .4); oni(surf(sd, sx * sy * (h.EX - .02), .03, .13), (sx, -sy, 0), .7)
            zt = float(h.H(h.HD - .1 if top else ov + .3))
        lamp((0, -a - .9, z + 1.1), 1.2 if i == 0 else .5); z += hh + .2 + (zt if top else zt - .05)
    lathe('metal', [(.5, -.1), (.5, .1), (.34, .16), (.3, .34), (.1, .5), (.06, .7)], (0, 0, z), 24); tube('metal', [(0, 0, z), (0, 0, z + 4.1)], [.05, .025], 10)
    for i in range(9): lathe('metal', [(.05, -.01), (.33 - i * .017, -.02), (.35 - i * .017, 0), (.33 - i * .017, .03), (.05, .02)], (0, 0, z + .95 + i * .27), 20)
    lathe('metal', [(0, 0), (.09, .08), (.1, .16), (.03, .3), (0, .36)], (0, 0, z + 3.95), 14)
def wall(a, b):  # plastered garden wall on a stone footing with its own tile roof
    a, b = V(*a, 0), V(*b, 0); t = nz(b - a); L = np.linalg.norm(b - a); s = V(t[1], -t[0], 0); AREA[0] = .35; n = int(L / 1.9)
    for i in range(n):
        p, q = a + t * L * i / n, a + t * L * (i + 1) / n; z = float(base((p[1] + q[1]) / 2)) - .02
        with at((0, 0, z)):
            for k in (1, -1): sheet('wall', (p if k > 0 else q) + s * .17 * k - V(0, 0, .35), (q - p) * k, V(0, 0, .9), 4, 3); sheet('plaster', (p if k > 0 else q) + s * .13 * k + V(0, 0, .55), (q - p) * k, V(0, 0, 1.12), 8, 4, lambda P: fbm(P, 1.2, 3) * .006)
            sheet('wall', p - s * .17 + V(0, 0, .55), q - p, s * .34, 2, 1); [beam('timber', x, x + V(0, 0, 1.75), .1, .31, s, bev=.008) for x in ([p, q] if i == n - 1 else [p])]
            for zz in (.58, 1.12, 1.64): [beam('timber', p + s * .135 * k + V(0, 0, zz), q + s * .135 * k + V(0, 0, zz), .05, .07 if zz != 1.12 else .05, seg=3, wob=.003) for k in (1, -1)]
            m = 7; W = (L / n) / m
            for k in (1, -1):
                for r in range(3):
                    for j in range(m): d0 = .46 - r * .16; x = t * k * -1; o = (p if k < 0 else q) + x * 0 + (t if k < 0 else -t) * j * W; P = o + s * d0 * k + V(0, 0, 1.72 + (.46 - d0) * .62 + .034 + rng.normal(0, .002)); y = nz(V(*(-s[:2] * k), .62)); X = t if k < 0 else -t; inst('tile', np.stack([X * W / .262, y * .92, nz(np.cross(X, y))], -1), P, tint(.17, .03))
            ridge([p + (q - p) * k + V(0, 0, 2.0) for k in np.linspace(0, 1, 3)], 2, .2, .062)
def bamboo(a, b):  # split-bamboo fence
    a, b = V(*a, 0), V(*b, 0); t = nz(b - a); L = np.linalg.norm(b - a); s = V(t[1], -t[0], 0); n = int(L / .062); AREA[0] = .3
    for i in range(n): p = a + t * L * (i + .5) / n; z = float(base(p[1])); inst('culm', np.diag([1, 1, rng.uniform(.98, 1.03)]) @ np.array([[np.cos(i), -np.sin(i), 0], [np.sin(i), np.cos(i), 0], [0, 0, 1.]]), p + V(0, 0, z - .1) + s * rng.normal(0, .004), tint(.2, .08))
    for i in range(int(L / 1.8) + 1): p = a + t * min(L, i * 1.8); z = float(base(p[1])); beam('timber', p + V(0, 0, z - .2) - s * .06, p + V(0, 0, z + 1.95) - s * .06, .11, .11, s, seg=3, wob=.003)
    for zz in (.35, .85, 1.35, 1.78):
        for q in np.arange(0, L - .1, 2.4): p, r = a + t * q, a + t * min(L, q + 2.45); tube('bamboo', [p + s * .04 + V(0, 0, float(base(p[1])) + zz), r + s * .04 + V(0, 0, float(base(r[1])) + zz)], .026, 10)
def post(y, sd):  # lantern post by the path
    x = float(px(y)) + sd * 2.15; z = float(base(y)); H = 2.75; AREA[0] = .6
    with at((x, y, z)): beam('timber', (0, 0, -.2), (0, 0, H), .12, .12, (0, 1, 0), seg=6, wob=.004, bev=.012); beam('timber', (sd * .2, 0, H - .22), (-sd * .72, 0, H - .22), .08, .09, seg=3, bev=.01); beam('timber', (0, 0, H - .75), (-sd * .42, 0, H - .26), .05, .06); beam('darkplank', (-.3 * 1, 0, H + .04), (.3, 0, H + .04), .34, .03, bev=.006); stone(V(0, 0, 0), V(.2, .2, .13), n=9); inst('chochin', np.eye(3) * 1.05, (-sd * .58, 0, H - .42)); lamp((-sd * .58, 0, H - .62), 1.5)

# ---------- planting: scanned models placed by hand and by rule
def rot(yaw, s=1., tilt=0.): c, q = np.cos(yaw), np.sin(yaw); k, t = np.cos(tilt), np.sin(tilt); return np.array([[c, -q, 0], [q, c, 0], [0, 0, 1.]]) @ np.array([[1, 0, 0], [0, k, -t], [0, t, k]]) @ np.diag(np.broadcast_to(s, 3) * 1.)
ROCKT = V(.56, .72, .90)
def plant():
    seed(17); on = lambda x, y, d=0.: V(x, y, hz(x, y) - d); U = rng.uniform
    free = lambda x, y, m=.5: pathd(np.array([x]), np.array([y]))[0] > m and hugs(np.array([x]), np.array([y]))[0] > m and pond(x, y) > m * .5
    # cherry trees, maples and garden pines
    for i, (dx, y, s) in enumerate([(-6.2, 3.0, .86), (6.6, 4.6, .82), (-6.6, 30.5, .8), (6.4, 16.2, .7), (5.8, 46, .8), (-5.6, 43.5, .7), (-6.0, 64.5, .82), (5.6, 61.5, .72), (6.4, 83, .8), (-6.0, 82, .84), (-5.2, 93, .72), (6.6, 94, .78), (14, 10, .9), (-15, 8, .95), (-14, 31, .9), (14.5, 47, .95), (-16, 67, .95), (13.5, 90, .95), (-13, 91, .95), (-11, 4, .85), (11.5, -2, .9)]): x = float(px(y)) + dx; inst('sakura', rot(i * 2.4, s * .39 * U(.94, 1.06)), on(x, y, .12), tint(.08, .05))
    for i, (dx, y, s) in enumerate([(9.0, 25.2, 1.0), (-9.5, 45.5, 1.05), (8.8, 63.0, 1.), (-8.2, 27.0, 1.0), (4.9, 79.6, .8), (-4.4, 13.0, .72), (-10.5, 79, 1.15), (11.5, 20, 1.1)]): x = float(px(y)) + dx; inst('maple', rot(i * 1.9 + .4, s * U(.95, 1.05)), on(x, y, .1), tint(.1, .06))
    # rocks: round the pond, along the way, and in groups
    a = 0.
    while a < 2 * np.pi - .1: r = np.linspace(.8, 4, 200); x, y = POND[0] + r * np.cos(a), POND[1] + r * np.sin(a); i = int(np.argmin(np.abs(pond(x, y) - .06))); sz = U(.2, .42) if rng.random() < .75 else U(.45, .62); inst('rock%d' % rng.integers(12), rot(U(0, 6.3), sz * V(1, 1, U(.8, 1.1)), rng.normal(0, .08)), V(x[i], y[i], WL - .05 - .14 * sz), ROCKT * tint(.1, .03)); a += (.66 * sz + .05) / r[i] * 1.6
    k = 0
    while k < 74:
        y = U(-10, 97); sd = rng.choice((-1, 1)); near = k < 34; d = U(1.75, 2.7) if near else U(3, 13); x = float(px(y)) + sd * d
        if not free(x, y, .18 if near else .7): continue
        for j in range(1 if near else rng.integers(1, 4)): s = U(.18, .42) if near else U(.35, 1.05) * (1 if j == 0 else .5); X, Y = x + j * U(-.9, .9), y + j * U(-.9, .9); inst('rock%d' % rng.integers(12), rot(U(0, 6.3), s, rng.normal(0, .08)), on(X, Y, .18 * s), ROCKT * tint(.12, .03))
        k += 1
    # shrubs and ferns: against houses, walls, rocks
    k = 0; big = [(np.array(p[:2])) for n in INST if n.startswith('rock') for _, p, _ in INST[n]]
    while k < 150:
        y = U(-10, 98); sd = rng.choice((-1, 1)); d = 2.6 + abs(rng.normal(0, 4.5)); x = float(px(y)) + sd * d; hg = hugs(np.array([x]), np.array([y]))[0]
        if not free(x, y, .55) or (hg > 2.2 and rng.random() < .45): continue
        inst('shrub%d' % rng.integers(4), rot(U(0, 6.3), U(.6, 1.2) * V(1.05, 1.05, .85)), on(x, y, .05), V(.8, .92, .7) * tint(.15, .06)); k += 1
    for q in big:
        if rng.random() < .62: a = U(0, 6.3); x, y = q + U(.25, .6) * V(np.cos(a), np.sin(a)); free(x, y, .1) and inst('fern%d' % rng.integers(4), rot(U(0, 6.3), U(.45, .9)), on(x, y), V(.8, .9, .72) * tint(.15, .05))
    k = 0
    while k < 120:
        y = U(-8, 97); sd = rng.choice((-1, 1)); x = float(px(y)) + sd * (1.7 + abs(rng.normal(0, 3.4)))
        if free(x, y, .25): inst('fern%d' % rng.integers(4), rot(U(0, 6.3), U(.4, .85)), on(x, y), V(.8, .9, .72) * tint(.15, .05)); k += 1
    n = 0; N = 2600; X = []; Y = []
    while n < N:
        y = U(-13, 98, 400); x = px(y) + rng.choice((-1, 1), 400) * (1.45 + np.abs(rng.normal(0, 3.6, 400))); d = pathd(x, y); q = pond(x, y); w = hugs(x, y); f = fbm(np.stack([x, y, x * 0], -1), .5, 2, 4); near = np.exp(-(d - .2) ** 2 / .05) + np.exp(-(q - .35) ** 2 / .08) + .5 * np.exp(-(w - .7) ** 2 / .06) + .08 + .55 * (f > .18); ok = (d > .06) & (q > .12) & (w > .35) & (rng.random(400) < near); X.append(x[ok]); Y.append(y[ok]); n += ok.sum()
    X, Y = np.concatenate(X)[:N], np.concatenate(Y)[:N]; Z = height(X, Y); [inst('grass%d' % rng.integers(4), rot(U(0, 6.3), U(.5, .95)), V(x, y, z), V(.72, .82, .55) * tint(.18, .07)) for x, y, z in zip(X, Y, Z)]
    # far woods on the hills
    k = 0
    while k < 330:
        y = U(-24, 142); d = U(17.5, 62); x = float(px(y)) + rng.choice((-1, 1)) * d
        if y > 112: x = float(px(y)) + U(-60, 60)
        if any(np.hypot(x - q[0], y - q[1]) < 8.5 for q in pads()): continue
        s = U(7, 14); inst('fir%d' % rng.integers(3), rot(U(0, 3), V(s, s, s)), on(x, y, .3), tint(.2, .06)); k += 1
def layout():
    """everything in place; returns the information the page needs"""
    h.INSTANCED[0] = True; info = dict(houses=[], path=[[float(px(y)), y, float(base(y))] for y in range(-14, 100, 2)], land=LAND, pond=[*map(float, POND), WL]); HI = {}
    for H in LA.HOUSES:  # door positions first: the ground follows them
        nb = SPEC[H['id']]['bays']; dx = -nb * .91 + (SPEC[H['id']]['front'].index('o') + .5) * 1.82; X, Y, Z, w = LA.frame(H); c, s = np.cos(w), np.sin(w); q = V(dx, -2.73 - .95 - .9); d = V(X + c * q[0] - s * q[1], Y + s * q[0] + c * q[1]); y0 = d[1] - .35 * abs(d[0] - px(d[1])) * .5; DOORS[H['id']] = (V(float(px(y0)), y0), d)
    for H in LA.HOUSES:
        X, Y, Z, w = LA.frame(H); n0 = {k: len(v) for k, v in INST.items()}
        with at((X, Y, Z), w): i = house(H['id'])
        zone('house_' + H['id']); f = lambda p: [float(q) for q in p]; dv = f(i['door']); info['houses'].append(dict(id=H['id'], pos=[X, Y, Z], yaw=float(w), door=dv, noren=f(i['noren']) + [1.6], sign=f(i['sign']), label=f(i['label']), side=H['side'])); HI[H['id']] = {k: v[n0.get(k, 0):] for k, v in INST.items() if len(v) > n0.get(k, 0)}
        for k in list(INST): INST[k] = INST[k][:n0.get(k, 0)]
    yaw = lambda y: -float(np.arctan((px(y + .5) - px(y - .5))))
    with at((float(px(8)), 8, float(base(8))), yaw(8)): seed(21); torii()
    for y in (84, 87, 90):
        with at((float(px(y)), y, float(base(y))), yaw(y)): torii(3.9, 4.2, .19, False)
    zone('gates')
    with at((float(px(98)) - 1, 101, float(base(98)) + .35)): seed(22); pagoda()
    zone('pagoda'); T = {'pagoda': dict(INST)}; INST.clear(); seed(23); X = lambda y, o: (float(px(y)) + o, y)
    wall(X(9.5, 8.2), X(20.5, 7.6)); wall(X(31, -8.2), X(42, -8.0)); wall(X(66.5, -8.4), X(78.5, -7.6)); bamboo(X(47, 8.2), X(60.5, 8.4)); bamboo(X(-6, -7.5), X(2, -8.4))
    for i, y in enumerate((14.2, 23.8, 31.5, 41, 49, 59, 67, 77)): post(y, (1, 1, -1, -1, 1, 1, -1, -1)[i])
    for i, (y, s) in enumerate(((3.5, -1), (11.4, 1), (11.4, -1), (45.6, -1), (63.4, 1), (80.6, 1), (80.6, -1), (94.5, 1), (94.5, -1))): x = float(px(y)) + s * 2.35; inst('toro', rot(i * 1.1, 1.05), (x, y, hz(x, y) - .03)); LAMPS.append((x, y, hz(x, y) + 1.26, 1.9))
    x, y = POND + V(1.1, 2.55); inst('toro', rot(.4), (x, y, hz(x, y) - .03)); LAMPS.append((x, y, hz(x, y) + 1.2, 2.2))
    zone('street'); plant(); T['town'] = dict(INST); T['houses'] = HI; INST.clear()
    info['near'] = [dict(of=k, pos=[float(px(y)) + s * o, y, float(base(y)) + .5], yaw=-s * (np.pi / 2 - t)) for y, s, o, t, k in NEAR]; print({k: sum(len(x.f) and sum(len(f) for f in x.f) for x in z.values()) for k, z in ZONES.items()}); print({k: {n: len(v) for n, v in t.items()} for k, t in T.items() if k != 'houses'}, {k: {n: len(v) for n, v in t.items()} for k, t in HI.items()}); return info, T
