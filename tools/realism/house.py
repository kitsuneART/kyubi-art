"""The sample house: timber-framed minka with a curved irimoya tile roof, engawa, shoji and a tatami room. Metres, z up, front = -y."""
from geo import *
FL, X0, D, EN = .52, 3.64, 5.46, .95                       # floor height, half width, depth, engawa depth
EX, YF, YB = X0 + 1.02, -EN - .78, D + .92; YC, HD = (YF + YB) / 2, (YB - YF) / 2; DG = 1.55; XG = EX - DG + .42  # eaves, half depth, hip depth, verge
ZE = 2.92; H = lambda d: ZE + .40 * d + .068 * d * d
def setup(bays=4, depth=5.46, en=.95, ze=2.92, over=1.02, front=.78, back=.92, dg=1.55, fl=.52, hip=False, rise=.30, half=None):
    """size of the next house: number of 1.82 m bays, depth, eaves; hip=True ends in a point or a skirt roof instead of a gable"""
    global FL, X0, D, EN, EX, YF, YB, YC, HD, DG, XG, ZE, UP
    FL, X0, D, EN, ZE, UP = fl, half or bays * .91, depth, en, ze, rise; EX, YF, YB = X0 + over, -EN - front, D + back; YC, HD = (YF + YB) / 2, (YB - YF) / 2; DG = dg; XG = EX - DG + (0 if hip else .42)
UP = .30
INSTANCED = [False]  # True: roof tiles become repeated pieces instead of unique geometry
def lift(u, U, d): return UP * np.clip((np.abs(u) / U - .4) / .6, 0, 1.05) ** 2.3 * np.clip(1 - d / 2.6, 0, 1) ** 1.6
def surf(side, u, d, off=0.):  # a point on a roof slope: u along the eave, d inward (plan), off along the normal
    u, d = np.asarray(u, float), np.asarray(d, float); U = EX if side in 'fb' else HD; z = H(d) + lift(u, U, d); g = .40 + .136 * d; k = 1 / np.sqrt(1 + g * g); dd = d - off * g * k; z = z + off * k
    if side == 'f': return np.stack([u, YF + dd, z], -1)
    if side == 'b': return np.stack([-u, YB - dd, z], -1)
    if side == 'l': return np.stack([-EX + dd, YC - u, z], -1)
    return np.stack([EX - dd, YC + u, z], -1)
def width(side, d): return (np.where(d < EX - XG, EX - d, XG) if side in 'fb' else HD - d)
# ---------- tiles (sangawara): pan and roll, lapped, each slightly out of line
S = np.array([0, .34, .68, .80, .90, 1.0]) if LITE else np.array([0, .1, .24, .4, .55, .68, .75, .82, .88, .94, 1.0]); Q = len(S); PZ = np.where(S < .68, -.013 * np.sin(np.pi * S / .68), .036 * np.sin(np.pi * (S - .68) / .32))
def tiles(side, dmax, tw=.262, ex=.215):
    ds = np.linspace(0, dmax, 400); arc = np.r_[0, np.cumsum(np.hypot(np.diff(ds), np.diff(H(ds))))]; n = int(arc[-1] / ex) + 1; U = EX if side in 'fb' else HD; m = int(U / tw) + 1
    for r in range(n):
        d0, d1 = np.interp([r * ex, r * ex + ex * 1.18], arc, ds); w0, w1 = float(width(side, d0)), float(width(side, d1)); lip = .05 if r == 0 else .021
        for c in range(-m, m):
            a, b = c * tw, (c + 1) * tw
            if a > w0 + .02 or b < -w0 - .02: continue
            if INSTANCED[0]:
                wm = float(width(side, (d0 + d1) / 2)); l, h2 = max(a, -wm), min(b, wm)
                if h2 - l < .3 * tw: continue
                j = rng.normal(0, [.0022, .0016, .0035], 3); p = surf(side, l + j[0], d0, .021 + .012 + j[1]); q = surf(side, l + j[0] - j[2], d1, .002 + .012 + j[1]); x = surf(side, l + .05, (d0 + d1) / 2) - surf(side, l, (d0 + d1) / 2); x = nz(x); y = q - p; z = nz(np.cross(x, y)); age = np.clip(1 + fbm(world(p)[None], .7, 3)[0] * .28, .6, 1.4); inst('tile', np.stack([x * (h2 - l) / .262, y / (.215 * 1.18), z], -1), p, tint(.17, .035) * age)
                if r == 0 and h2 - l > .9 * tw: o3 = np.array({'f': (0, -1, 0), 'b': (0, 1, 0), 'l': (-1, 0, 0), 'r': (1, 0, 0)}[side], float); inst('tilecap', np.stack([nz(np.cross([0, 0, 1], o3)), o3, V(0, 0, 1)], -1), surf(side, l + .84 * tw, 0, .012) + o3 * .004, tint(.1))
                continue
            j = rng.normal(0, [.0022, .0016, .0035], 3); rows = []; hh = PZ + .012 + j[1]
            for d, w, o, sk in ((d1, w1, .002, j[2]), ((d0 + d1) / 2, (w0 + w1) / 2, .013, 0), (d0 + .004, w0, .024, -j[2]), (d0, w0, .021, -j[2])):
                u = np.clip(a + S * tw + j[0] + sk, -w, w); rows.append(surf(side, u, np.full(Q, d), hh + o))
            lp = rows[3] - np.array([0, 0, lip]); P = np.concatenate(rows + [rows[3], lp]); q = Q; F = [[y * q + i + x for x in z] for y in ((0, 1, 4) if LITE else (0, 1, 2, 4)) for i in range(q - 1) for z in ((0, 1, q + 1), (0, q + 1, q))]; F = np.array(F)
            up = surf(side, a, d0, 1.) - surf(side, a, d0, 0.); N = smooth(P, F)
            sg = np.sign((N[:3 * Q] @ up).sum()); N *= sg or 1; F = F if sg > 0 else F[:, [0, 2, 1]]; out = {'f': (0, -1, 0), 'b': (0, 1, 0), 'l': (-1, 0, 0), 'r': (1, 0, 0)}[side]
            N[4 * Q:] = nz(np.array(out, float) + [0, 0, .1]); o = rng.random(2); T = np.stack([np.tile(S * tw, 6), np.repeat([.27, .13, .01, 0, 0, -lip], Q)], -1) + o; age = np.clip(1 + fbm(P[:1], .7, 3)[0] * .28, .6, 1.4)
            G['tile'].add(P, N, T, fix(P, N, F), None, None, tint(.17, .035) * age)
            if r == 0 and abs(a + .84 * tw) < w0 - .02:      # round end tile under each roll
                c0 = surf(side, a + .84 * tw, 0, .012); o3 = np.array(out, float); R = [(.0, .012), (.012, .017), (.02, .010), (.030, .009), (.034, .016), (.044, .016), (.047, .008), (.047, -.03)]; disc('tile', c0 + o3 * .004, o3, R)
def disc(mat, c, ax, R, k=18, tn=None):
    if LITE and mat == 'tile': k, R = 10, R[::2] + R[-1:]
    ax = nz(np.asarray(ax, float)); s = nz(np.cross(ax, [0, 0, 1] if abs(ax[2]) < .9 else [1, 0, 0])); b = np.cross(ax, s); a = np.linspace(0, 2 * np.pi, k + 1); P = np.array([c + ax * z + (np.cos(x) * s + np.sin(x) * b) * r for r, z in R for x in a]); F = np.array([[j * (k + 1) + i + x for x in q] for j in range(len(R) - 1) for i in range(k) for q in ((0, 1, k + 2), (0, k + 2, k + 1))]); N = smooth(P, F); g = (N @ ax).sum()
    if g < 0: N = -N
    G[mat].add(P, N, P[:, [0, 2]] * 1. + rng.random(2), fix(P, N, F), None, None, tint(.1) if tn is None else tn)
def ridge(pts, layers, w, rt, step=.27, gap=.0):  # stacked flat tiles and a round cap, following a line
    pts = np.asarray(pts, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; at = lambda s: np.array([np.interp(s, L, pts[:, i]) for i in range(3)]); n = max(2, int(L[-1] / step))
    for l in range(layers):
        ww = w * (1 - .07 * l); o = (l % 2) * .5
        for i in range(n + 1):
            a, b = np.clip((np.array([i, i + 1]) - o) / n * L[-1], 0, L[-1])
            if b - a < .03: continue
            z = V(0, 0, l * .031 + rng.normal(0, .0012)); beam('tile', at(a + .002) + z, at(b - .002) + z, ww + rng.normal(0, .004), .026, bev=.006, tn=tint(.16, .03))
    z = layers * .031
    for i in range(n):
        a, b = i / n * L[-1], min(L[-1], (i + 1.12) / n * L[-1]); p, q = at(a), at(b); t = nz(q - p); s = nz(np.cross(t, [0, 0, 1])); up = np.cross(s, t); M = 7 if LITE else 13; an = np.linspace(-.25, np.pi + .25, M); P, N = [], []
        for k, r in ((0, rt + .008), (.1, rt + .008), (.13, rt), (1, rt - .004)): e = np.cos(an)[:, None] * s + np.sin(an)[:, None] * up; P.append(p + (q - p) * k + V(0, 0, z) + e * r); N.append(e)
        P, N = np.concatenate(P), np.concatenate(N); F = np.array([[j * M + i2 + x for x in y] for j in range(3) for i2 in range(M - 1) for y in ((0, 1, M + 1), (0, M + 1, M))]); G['tile'].add(P, N, np.stack([np.tile(an * rt, 4), np.repeat([0, .03, .04, .3], M)], -1) + rng.random(2), fix(P, N, F), None, None, tint(.15, .03))
def oni(c, ax, s=1.):  # ridge-end ornament: a relief plate with a boss and curling shoulders
    n = 26 if LITE or INSTANCED[0] else 44; g = np.linspace(-1, 1, n); X, Y = np.meshgrid(g, g); X, Y = X.ravel(), Y.ravel(); R = np.hypot(X, Y - .05); top = 1.0 - .55 * np.abs(X) ** 1.6 + .10 * np.cos(X * 9); half = .62 + .30 * np.clip(-(Y + .1), 0, 1) ** 1.2 + .07 * np.sin(Y * 8); ed = np.minimum((top - 0 - Y) * .9, (half - np.abs(X))); z = .05 * np.clip(ed / .07, 0, 1) ** .5
    z += .055 * np.exp(-(R / .3) ** 6) * (1 + .25 * np.cos(np.arctan2(Y - .05, X) * 3 + R * 14)); z += .018 * (np.abs(R - .43) < .05); 
    for sx in (-1, 1): q = np.hypot(X - sx * .62, Y + .62); z += .035 * np.exp(-(q / .27) ** 4) * (.65 + .35 * np.cos(np.arctan2(Y + .62, (X - sx * .62) * sx) + q * 26))
    ax = nz(np.asarray(ax, float)); sd = nz(np.cross([0, 0, 1], ax)); k = ed > -.045; ids = np.full(n * n, -1); ids[k] = np.arange(k.sum()); q = np.minimum(1, np.where(ed < 0, 0, 1)); P = c + s * (.2 * X[:, None] * sd + .23 * Y[:, None] * V(0, 0, 1)) + ax * (z * s * q - .02 * (1 - q))[:, None]; F = [[j * n + i + x for x in y] for j in range(n - 1) for i in range(n - 1) for y in ((0, 1, n + 1), (0, n + 1, n))]; F = ids[np.array(F)]; F = F[(F >= 0).all(1)]; P = P[k]; N = smooth(P, F); N *= np.sign((N @ ax).sum()); G['tile'].add(P, N, P[:, [0, 2]] + P[:, [1, 1]], fix(P, N, F), None, None, 1.05)
    beam('tile', c - ax * .03 - V(0, 0, .2 * s), c - ax * .03 + V(0, 0, .1 * s), .2 * s, .05, ax, bev=.02)
def roof():
    seed(1)
    for s in 'fb': tiles(s, HD - .02)
    for s in 'lr': tiles(s, DG + .06)
    zt = H(HD); xs = np.linspace(-XG - .02, XG + .02, 13); ridge(np.stack([xs, np.full(13, YC), zt + .02 + .05 * (np.abs(xs) / XG) ** 2.5], -1), 6, .27, .085)
    for sx in (-1, 1): oni(V(sx * (XG + .09), YC, zt + .16), (sx, 0, 0), 1.25)
    for sd, sy in (('f', 1), ('b', -1)):
        for sx in (-1, 1):
            q = sx * sy; d = np.linspace(HD - .12, EX - XG + .52, 9); ridge(surf(sd, np.full(9, q * (XG - .2)), d, .045), 3, .2, .066); oni(surf(sd, q * (XG - .2), EX - XG + .43, .15), (0, -sy, .0), .72)      # descending ridges
            d = np.linspace(DG + .1, .10, 12); ridge(surf(sd, q * (EX - d), d, .035), 3, .2, .064); oni(surf(sd, q * (EX - .02), .03, .13), (sx, -sy, 0), .66)                                                 # hip ridges
            for k in range(14): d0, d1 = np.linspace(EX - XG + .06, HD - .05, 15)[k:k + 2]; beam('tile', surf(sd, q * (XG - .02), d0, .035), surf(sd, q * (XG - .02), d1 + .02, .03), .15, .05, bev=.02)                 # verge tiles
    # gables: barge boards, pendant, lattice over boards
    for sx in (-1, 1):
        xw = sx * (EX - DG - .02); zb = H(DG) + .05
        for i in range(24):
            y = np.linspace(-HD + DG, HD - DG, 25)[i:i + 2]; ym = y.mean(); zt2 = float(H(HD - abs(ym))) - .12
            if zt2 - zb > .06: beam('darkplank', (xw, YC + ym, zb), (xw, YC + ym, zt2), .2, .024, (1, 0, 0))
        for i in range(-9, 10):
            y = i * .2; zt2 = float(H(HD - abs(y))) - .2
            if zt2 - zb > .1: beam('timber', (xw + sx * .04, YC + y, zb), (xw + sx * .04, YC + y, zt2), .045, .05, (1, 0, 0))
        for k, z in enumerate((zb + .05, zb + .5)): yy = np.interp(z + .22, H(np.linspace(DG, HD, 50)), HD - np.linspace(DG, HD, 50)); beam('timber', (xw + sx * .07, YC - yy, z), (xw + sx * .07, YC + yy, z), .06, .12 if k == 0 else .07, seg=4, wob=.002)
        for sd, sy in (('f', 1), ('b', -1)):
            for k in range(12): d0, d1 = np.linspace(EX - XG - .1, HD, 13)[k:k + 2]; a, b = surf(sd, sx * sy * (XG - .06), d0, -.12), surf(sd, sx * sy * (XG - .06), d1, -.12); beam('timber', a, b + (b - a) * .02, .05, .2, bev=.008, tn=np.array([.8, .78, .75])); beam('timber', a + V(sx * .03, 0, .07), b + V(sx * .03, 0, .07), .03, .05, bev=.006)
        oy = np.array([[0, .34], [.1, .3], [.13, .2], [.22, .17], [.25, .06], [.18, -.02], [.1, .02], [.09, -.1], [.05, -.2], [0, -.24]]); plate('timber', V(sx * (XG + .0), YC, H(HD) - .52), (sx, 0, 0), np.r_[oy, oy[-2:0:-1] * [-1, 1]], .045); disc('timber', V(sx * (XG + .025), YC, H(HD) - .42), (sx, 0, 0), [(0, .03), (.03, .028), (.05, .01), (.05, 0)])
    for sd in 'fblr':  # closed sheathing between tiles and boards: no daylight through the roof
        ds = np.linspace(.03, (HD if sd in 'fb' else DG + .1), 26); k = np.linspace(-1, 1, 41); P = np.concatenate([surf(sd, k * float(width(sd, d)), np.full(41, d), -.027) for d in ds]); F = np.array([[j * 41 + i + x for x in y] for j in range(25) for i in range(40) for y in ((0, 1, 42), (0, 42, 41))]); N = smooth(P, F); N *= -np.sign(N[:, 2].sum()); G['timber'].add(P, N, P[:, :2] / .62, fix(P, N, F), None, None, .7)
    # under the eaves: boards, two tiers of rafters, fascia
    for sd in 'fblr':
        U = EX if sd in 'fb' else HD; m = int(U / .303)
        for i in range(-m, m + 1):
            u = i * .303 + (.0 if sd in 'fb' else .1); d9 = min(1.95, U - abs(u) - .05)
            if d9 < .2: continue
            for a, b, o, w, h in ((.05, min(d9, .95), -.075, .046, .055), (.55, d9, -.135, .055, .066)):
                if b - a > .1: beam('timber', surf(sd, u, a, o), surf(sd, u, b, o), w, h, bev=.004)
        e = np.linspace(-U, U, 25)
        for a, b in zip(e, e[1:]): beam('timber', surf(sd, a, .045, -.022), surf(sd, b, .045, -.022), .07, .05, bev=.006); beam('timber', surf(sd, a * (U - .55) / U, .55, -.105), surf(sd, b * (U - .55) / U, .55, -.105), .06, .05, bev=.006)
        for r in range(10):
            d0 = .06 + r * .2; w = U - d0 - .1; e = np.linspace(-w, w, 7)
            for a, b in zip(e, e[1:]): p, q = surf(sd, a, d0, -.038), surf(sd, b, d0, -.038); beam('hinoki', p, q, .196, .014, surf(sd, 0, d0, 1) - surf(sd, 0, d0, 0), bev=.002, tn=np.array([.62, .5, .42]) * tint(.1))
    for sx in (-1, 1):
        for sd, sy in (('f', 1), ('b', -1)): beam('timber', surf(sd, sx * sy * (EX - .1), .1, -.13), surf(sd, sx * sy * (EX - 1.9), 1.9, -.16), .1, .13, seg=5)
def plate(mat, c, ax, o, t):
    ax = nz(np.asarray(ax, float)); sd = nz(np.cross([0, 0, 1], ax)); n = len(o); m = o.mean(0); q = c + o[:, :1] * sd + o[:, 1:] * V(0, 0, 1); P = [np.r_[[c + m[0] * sd + V(0, 0, m[1]) + ax * t / 2], q + ax * t / 2]]; N = [np.tile(ax, (n + 1, 1))]; F = [[0, i + 1, (i + 1) % n + 1] for i in range(n)]; k = n + 1
    for i in range(n): a, b = q[i], q[(i + 1) % n]; nn = nz(np.cross(b - a, ax)); nn = nn * (np.sign(nn @ (a - P[0][0])) or 1); P.append(np.array([a + ax * t / 2, b + ax * t / 2, b - ax * t / 2, a - ax * t / 2])); N.append(np.tile(nn, (4, 1))); F += [[k, k + 1, k + 2], [k, k + 2, k + 3]]; k += 4
    P, N = np.concatenate(P), np.concatenate(N); G[mat].add(P, N, P[:, [1, 2]] / .6, fix(P, N, np.array(F)), None, None, .9)

T0 = np.array([.95, .9, .85])
def shoji(x0, x1, y, z0, z1, glass=False):
    w = x1 - x0; hk = .30; f = .034; pt = np.array([1.75, 1.5, 1.25])
    k = dict(tn=pt * tint(.05)); box('timber', (x0 + f / 2, y, (z0 + z1) / 2), (f, .03, z1 - z0), bev=.003, **k); box('timber', (x1 - f / 2, y, (z0 + z1) / 2), (f, .03, z1 - z0), bev=.003, **k)
    for z, h in ((z0 + .035, .07), (z1 - .025, .05), (z0 + hk + .02, .04)): box('timber', ((x0 + x1) / 2, y, z), (w - f * 2, .028, h), bev=.003, **k)
    for i in range(3): beam('hinoki', (x0 + f, y, z0 + .07 + (i + .5) * (hk - .07) / 3), (x1 - f, y, z0 + .07 + (i + .5) * (hk - .07) / 3), .012, (hk - .07) / 3 - .001, bev=.002, tn=np.array([.66, .55, .46]) * tint(.08))
    a, b = z0 + hk + .04, z1 - .05; g = .42 if glass else 0
    if glass: box('timber', ((x0 + x1) / 2, y, a + g), (w - f * 2, .024, .02), bev=.002, **k); sheet('glass', (x0 + f, y - .002, a), (w - 2 * f, 0, 0), (0, 0, g)); a += g
    for i in range(1, 4): box('timber', (x0 + f + (w - 2 * f) * i / 4, y - .006, (a + b) / 2), (.0065, .012, b - a), bev=.001, **k)
    n = 6 if glass else 8
    for i in range(1, n): box('timber', ((x0 + x1) / 2, y - .006, a + (b - a) * i / n), (w - 2 * f, .012, .0065), bev=.001, **k)
    sheet('paper', (x0 + f, y + .002, a), (w - 2 * f, 0, 0), (0, 0, b - a), 4, 6)
def plaster(o, u, v, mat='plaster'): sheet(mat, o, u, v, 6, 6, lambda P: fbm(P, 1.6, 3) * .003)
def body():
    seed(2)
    zp = 2.95; zk = FL + 1.82; post = .125; xs = np.linspace(-X0, X0, 5); ys = np.linspace(0, D, 4)
    for x in xs:
        for y in (0, D): beam('timber', (x, y, .3), (x, y, zp), post, post, (0, 1, 0), seg=5, wob=.0025, bev=.009)
    for y in ys[1:-1]:
        for x in (-X0, X0): beam('timber', (x, y, .3), (x, y, zp), post, post, (0, 1, 0), seg=5, wob=.0025, bev=.009)
    for y in (0, D):
        for z, h, w in ((.36, .16, .15), (zp + .02, .2, .14), (zk + .055, .11, .1)): beam('timber', (-X0 - .1, y, z), (X0 + .1, y, z), w, h, seg=12, wob=.002, bev=.008)
    for x in (-X0, X0):
        for z, h, w in ((.36, .16, .15), (zp + .02, .2, .14), (zk + .055, .11, .1), (FL + .92, .09, .09)): beam('timber', (x, -.05, z), (x, D + .05, z), w, h, seg=8, wob=.002, bev=.008)
        # side walls: clay plaster over upright cedar boards
        for a, b in zip(ys, ys[1:]):
            s = np.sign(x); sheet('plaster', (x + s * .012, a if s > 0 else b, FL + .9), (0, (b - a) * s, 0), (0, 0, zp - FL - .9), 6, 6, lambda P: fbm(P, 1.6, 3) * .003); n = 11
            for i in range(n): y = a + (i + .5) * (b - a) / n; beam('darkplank', (x + s * .03, y, .42), (x + s * .03, y, FL + .9), (b - a) / n - .002, .018, (s, 0, 0), bev=.003, tn=np.array([.95, .82, .72]) * tint(.12))
            for i in range(4): y = a + i * (b - a) / 3; beam('timber', (x + s * .05, y, .42), (x + s * .05, y, FL + .9), .035, .022, (s, 0, 0), bev=.004)
            box('timber', (x + s * .07, (a + b) / 2, FL + .955), (.09, b - a, .03), bev=.006)
        y = (ys[1] + ys[2]) / 2
        for i in range(13): beam('timber', (x + np.sign(x) * .05, y - .55 + i * .0917, FL + 1.1), (x + np.sign(x) * .05, y - .55 + i * .0917, FL + 1.68), .026, .03, (1, 0, 0), bev=.003)
        for z in (FL + 1.08, FL + 1.7): box('timber', (x + np.sign(x) * .05, y, z), (.07, 1.22, .045))
        sheet('paper', (x + np.sign(x) * .02, y - .55 * np.sign(x), FL + 1.1), (0, 1.1 * np.sign(x), 0), (0, 0, .6))
    plaster((X0, D + .012, .44), (-2 * X0, 0, 0), (0, 0, zp - .44))
    # front, bay by bay
    for a, b in zip(xs, xs[1:]): plaster((a, -.008, zk + .5), (b - a, 0, 0), (0, 0, zp - zk - .5)); box('timber', ((a + b) / 2, 0, zk + .5), (b - a - post, .06, .05)); n = 15; [beam('timber', (a + post / 2 + (i + .5) * (b - a - post) / n, 0, zk + .11), (a + post / 2 + (i + .5) * (b - a - post) / n, 0, zk + .48), .016, .022, (0, 1, 0), bev=.002) for i in range(n)]; sheet('paper', (a, .02, zk + .11), (b - a, 0, 0), (0, 0, .37))
    a, b = xs[0], xs[1]; plaster((a, -.008, FL + .62), (b - a, 0, 0), (0, 0, zk - FL - .62), 'clay')
    for i in range(12): x = a + (i + .5) * (b - a) / 12; beam('darkplank', (x, -.03, FL), (x, -.03, FL + .62), (b - a) / 12 - .002, .018, (0, 1, 0), bev=.003, tn=np.array([.95, .82, .72]) * tint(.12))
    box('timber', ((a + b) / 2, -.04, FL + .64), (b - a - post, .07, .045)); xc = (a + b) / 2
    for i in range(12): beam('timber', (xc - .5 + i * .0909, -.045, FL + .92), (xc - .5 + i * .0909, -.045, FL + 1.55), .03, .035, (0, 1, 0), bev=.003)
    for z in (FL + .9, FL + 1.57): box('timber', (xc, -.045, z), (1.14, .075, .05))
    sheet('paper', (xc - .5, -.012, FL + .92), (1., 0, 0), (0, 0, .64))
    zs, ze = FL + .02, zk + .0; e = post / 2; w = (1.82 * 2 - post) / 4 + .012; x0 = xs[1] + e
    shoji(x0, x0 + w, .012, zs, ze, True); shoji(x0 + .1, x0 + .1 + w, -.024, zs, ze); shoji(x0 + 3 * w - .04, x0 + 4 * w - .04, .012, zs, ze, True); shoji(x0 + 2 * w + .22, x0 + 3 * w + .22, -.024, zs, ze); w2 = (1.82 - post) / 2 + .01; x1 = xs[3] + e; shoji(x1, x1 + w2, .012, zs, ze); shoji(x1 + w2 - .02, x1 + 2 * w2 - .02, -.024, zs, ze, True)
    for z, h in ((FL, .05), (zk - .0, .04)): beam('timber', (xs[1], -.006, z), (xs[4], -.006, z), .13, h, bev=.004, tn=np.array([1.25, 1.12, 1.]))
def engawa():
    seed(3)
    yo = -EN + .06; n = 8; w = (EN - .02) / n
    for i in range(n):
        y = -.075 - (i + .5) * w * .97; cut = np.sort(np.r_[-X0 - .06, rng.uniform(-1.6, 1.6), X0 + .06])
        for a, b in zip(cut, cut[1:]): beam('hinoki', (a + .001, y, FL - .035 + rng.normal(0, .0012)), (b - .001, y, FL - .035 + rng.normal(0, .0012)), w * .97 - .006, .03, bev=.004, seg=6, wob=.0008, tn=np.array([.80, .70, .62]) * tint(.13, .03))
    beam('timber', (-X0 - .1, yo + .02, FL - .13), (X0 + .1, yo + .02, FL - .13), .1, .15, seg=10, wob=.002, bev=.008)
    for x in np.linspace(-X0, X0, 5):
        beam('timber', (x, yo, .16), (x, yo, 2.62), .115, .115, (0, 1, 0), seg=6, wob=.003, bev=.012); beam('timber', (x, yo, 2.45), (x, .0, 2.55), .07, .12, seg=3, wob=.002)
        for y in (yo, -.2): stone(V(x, y, .06), V(.17, .16, .11))
    beam('timber', (-X0 - .55, yo, 2.72), (X0 + .55, yo, 2.72), .13, .19, seg=14, wob=.004, bev=.012)
    for x in np.arange(-X0, X0 + .1, .91): beam('timber', (x, -.1, .3), (x, yo, .3), .07, .08)
    # base course of cut stone
    for x0, x1, y in ((-X0 - .12, X0 + .12, 0), (-X0 - .12, X0 + .12, D)):
        x = x0
        while x < x1 - .05: l = min(rng.uniform(.42, .8), x1 - x); stone(V(x + l / 2, y, .13), V(l / 2 - .006, .14, .155), .3, 'granite'); x += l
    for x in (-X0, X0):
        y = .15
        while y < D - .15: l = min(rng.uniform(.42, .8), D - .12 - y); stone(V(x, y + l / 2, .13), V(.14, l / 2 - .006, .155), .3, 'granite'); y += l
    stone(V(-.2, -EN - .28, .13), V(.95, .24, .16), .35, 'granite', 26); stone(V(-.05, -EN - .82, .03), V(.5, .24, .1), .55, 'granite', 20)
def stone(c, r, sq=.5, mat='granite', n=11, rough=.05):
    n = max(6, int(n * .62)) if LITE else n  # a rounded block: superellipsoid with worn, uneven faces
    g = np.linspace(-1, 1, n); P, F, k = [], [], 0
    for a in range(3):
        for s in (-1, 1): A, B = np.meshgrid(g, g); q = np.zeros((n * n, 3)); q[:, a] = s; q[:, (a + 1) % 3] = A.ravel(); q[:, (a + 2) % 3] = B.ravel(); P.append(q); F += [[k + j * n + i + x for x in y] for j in range(n - 1) for i in range(n - 1) for y in ((0, 1, n + 1), (0, n + 1, n))]; k += n * n
    Q = np.concatenate(P); e = 2 / sq; Q = Q / (np.abs(Q) ** e).sum(1, keepdims=True) ** (1 / e); se = rng.random(3) * 50; nn = nz2(Q); m = r.min(); Pw = Q * r; Pw = Pw + nn * (fbm(Pw + se, 2.2 / max(.25, r.max()), 4)[:, None] * rough * m * 2 + noise(Pw + se, 26)[:, None] * .0022); F = np.array(F)
    _, inv = np.unique(np.round(Q, 5), axis=0, return_inverse=True); inv = inv.ravel(); w0 = np.zeros((inv.max() + 1, 3)); w0[inv] = Pw; F = fix(Pw, nn, F); N = smooth(w0, inv[F]); 
    if (N * (w0 - w0.mean(0))).sum() < 0: N = -N
    N = N[inv]; P = Pw + c; ax = np.abs(nn).argmax(1); T = np.where((ax == 0)[:, None], P[:, [1, 2]], np.where((ax == 1)[:, None], P[:, [0, 2]], P[:, [0, 1]])) / SCALE.get(mat, 1.) + rng.random(2); G[mat].add(P, N, T, fix(P, N, F), None, None, tint(.14, .03))
nz2 = lambda v: v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)
def room():
    seed(4)
    y1 = 3.64; zc = 2.72
    for i in range(4):
        for j in range(2):
            for q in range(2): x, y = -X0 + .06 + i * 1.79, .07 + j * 1.75 + q * .875; sheet('tatami', (x, y, FL), (1.785, 0, 0), (0, .87, 0), 2, 1, None, tint(.06, .02), (.02, .515 if rng.random() < .5 else .03, .98, .985 if False else (.97 if rng.random() < .5 else .94)))
    for i in range(18): x = -X0 + (i + .5) * 2 * X0 / 18; [beam('hinoki', (x + q, 0, zc), (x + q, y1, zc), .2, .012, bev=.002, tn=np.array([.7, .58, .48]) * tint(.08)) for q in (-.1, .1)]
    for i in range(9): y = .2 + i * .42; beam('timber', (-X0, y, zc - .025), (X0, y, zc - .025), .03, .035, bev=.003, tn=T0 * 1.3)
    plaster((-X0 + .02, 0, FL), (0, y1, 0), (0, 0, 2.3), 'clay'); plaster((X0 - .02, y1, FL), (0, -y1, 0), (0, 0, 2.3), 'clay')
    # back wall: alcove (tokonoma) left of centre, sliding painted doors right
    a, b = -1.5, .55; plaster((a, y1 + .7, FL), (b - a, 0, 0), (0, 0, 2.3), 'clay'); plaster((a, y1, FL), (0, .7, 0), (0, 0, 2.3), 'clay'); plaster((b, y1 + .7, FL), (0, -.7, 0), (0, 0, 2.3), 'clay'); plaster((-X0, y1, FL), (a + X0, 0, 0), (0, 0, 2.3), 'clay')
    [beam('hinoki', (a, y1 + .05 + q * .14, FL + .1), (b, y1 + .05 + q * .14, FL + .1), .139, .03, bev=.002, tn=np.array([.42, .3, .25])) for q in range(5)]; beam('timber', (a, y1, FL + .06), (b, y1, FL + .06), .09, .12, tn=T0 * .7); beam('timber', (a, y1, FL + 1.95), (b, y1, FL + 1.95), .09, .1); tube('timber', [(b, y1, FL), (b + .01, y1, FL + 1.1), (b - .005, y1, zc)], .055, 16, tn=T0 * 1.6); beam('timber', (a, y1, FL), (a, y1, zc), .1, .1, (0, 1, 0))
    for i in range(3): x = b + .08 + i * 1.0; sheet('cloth', (x + .03, y1, FL + .03), (.94, 0, 0), (0, 0, 1.78), 1, 1, None, np.array([.86, .8, .68])); [box('black', (x + (.015 if s < 0 else .985), y1 - .01, FL + .92), (.022, .03, 1.82), bev=.004) for s in (-1, 1)]; [box('black', (x + .5, y1 - .01, FL + z), (1., .03, .022), bev=.004) for z in (.015, 1.82)]; disc('metal', V(x + (.88 if i % 2 else .12), y1 - .012, FL + .85), (0, -1, 0), [(0, 0), (.024, .001), (.03, .005), (.034, .0)])
    beam('timber', (-X0, y1, FL + 1.88), (X0, y1, FL + 1.88), .1, .09); plaster((b, y1, FL + 1.92), (X0 - b, 0, 0), (0, 0, .4), 'clay')
    sheet('scroll', ((a + b) / 2 - .24, y1 + .68, FL + .52), (.48, 0, 0), (0, 0, 1.36), 1, 1, None, 1., (0, 0, 1, 1)); tube('black', [((a + b) / 2 - .27, y1 + .67, FL + .52), ((a + b) / 2 + .27, y1 + .67, FL + .52)], .013, 10); andon(V(-2.45, 1.4, FL)); andon(V(2.5, 2.5, FL)); andon(V(.95, 3.05, FL), .8); beam('timber', (b + .075, y1 + .012, FL), (b + .075, y1 + .012, FL + 1.9), .08, .05, (0, 1, 0), tn=T0 * 1.2)
LAMPS = []
def andon(c, s=1.):  # floor lamp
    w, h = .15 * s, .62 * s
    for x in (-w, w):
        for y in (-w, w): beam('black', c + V(x, y, 0), c + V(x, y, h), .018, .018, (0, 1, 0), bev=.003)
    for z in (.1 * s, h - .02):
        for q in (-w, w): beam('black', c + V(-w, q, z), c + V(w, q, z), .014, .018); beam('black', c + V(q, -w, z), c + V(q, w, z), .014, .018)
    for i in range(4): d = [V(1, 0, 0), V(0, 1, 0), V(-1, 0, 0), V(0, -1, 0)][i]; u = [V(0, 1, 0), V(-1, 0, 0), V(0, -1, 0), V(1, 0, 0)][i]; sheet('lamp', c + d * (w - .006) - u * w + V(0, 0, .1 * s), u * 2 * w, (0, 0, h - .12 * s), 1, 4, None, 1.)
    LAMPS.append((*(c + V(0, 0, h * .55)), 1.))
def chochin(c, s=1.):  # ribbed paper lantern
    z = np.linspace(0, 1, 49); r = (.05 + .125 * np.sin(np.pi * (.08 + .84 * z)) ** .62) + .0035 * np.abs(np.sin(z * np.pi * 15)); lathe('lamp', np.stack([r * s, (z - 1) * .44 * s], -1), c, 28, tn=1.)
    for q in (.004, -.447): lathe('black', np.array([[.0, q + .02], [.075, q + .02], [.078, q], [.078, q - .018], [0, q - .018]]) * s, c, 24)
    tube('black', [c + V(0, 0, .02), c + V(0, 0, .16)], .004, 6); LAMPS.append((*(c - V(0, 0, .2)), 1.4))
