"""Pieces that are stored once and placed many times. MODELS[name] = [near, middle, far], each a list of (material, arrays); far may be missing."""
import bpy, house as h, garden as g, numpy as np
import os
from geo import *
from house import nz2
def take():
    r = []
    for n, x in list(G.items()): r.append((n, x.arrays()))
    G.clear(); return r
def tile(level):
    S = {0: np.array([0, .1, .24, .4, .55, .68, .75, .82, .88, .94, 1.0]), 1: np.array([0, .34, .68, .80, .90, 1.0]), 2: np.array([0, .68, .84, 1.])}[level]; z = np.where(S < .68, -.013 * np.sin(np.pi * S / .68), .036 * np.sin(np.pi * (S - .68) / .32)); q = len(S); L = .2537; rows = []
    ys = {0: ((0, .012, 0), (.004, .003, 0), (L * .5, .001, 0), (L, 0, 0)), 1: ((0, .003, 0), (L, 0, 0)), 2: ((0, .003, 0), (L, 0, 0))}[level]
    for y, k, _ in (ys if level else ((0, -.002, 0), (.004, .002, 0), (L * .5, .001, 0), (L, 0, 0))): rows.append(np.stack([S * .262, np.full(q, y), z + k], -1))
    P = np.concatenate(rows); n = len(rows); F = [[j * q + i + x for x in y] for j in range(n - 1) for i in range(q - 1) for y in ((0, 1, q + 1), (0, q + 1, q))]; N = smooth(P, np.array(F)); N *= np.sign(N[:, 2].sum())
    e = rows[0]; k = len(P); P = np.concatenate([P, e, e - [0, 0, .024]]); N = np.concatenate([N, np.tile(V(0, -1, .1), (2 * q, 1))]); F += [[k + i + x for x in y] for i in range(q - 1) for y in ((0, 1, q + 1), (0, q + 1, q))]; F = fix(P, N, np.array(F)); G['tile'].add(P, N, P[:, :2] * 1. + P[:, 2:] * [0, 1], F, None, None, 1.); return take()
def one(f, *a): seed(31); G.clear(); f(*a); return take()
def ground0(parts):  # stand every scan on its own base point
    A = np.concatenate([q[1] for q in parts]); lo, hi = A.min(0), A.max(0); c = V((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]); return [(m, dict(p=P - c, n=N, t=U, c=np.ones((len(P), 3)), f=F)) for m, P, N, U, F, *_ in parts]
def tree0(parts):  # trees stand on their trunk, not on the middle of the crown
    T = [q for q in parts if not q[5]]; A = np.concatenate([q[1] for q in T]); z = A[:, 2].min(); b = A[A[:, 2] < z + .25 * 1].mean(0); return [(m, dict(p=P - V(b[0], b[1], z), n=N, t=U, c=np.ones((len(P), 3)), f=F)) for m, P, N, U, F, *_ in parts]
def low(parts, r):  # fewer triangles for solid parts
    return [(m, P, *(lambda q: (q[1], q[2], q[3]))(g.dec(P, U, F, r)) , leaf, nm) if False else (m, *g.dec(P, U, F, r), leaf, nm) if not leaf and len(F) > r else (m, P, N, U, F, leaf, nm) for m, P, N, U, F, leaf, nm in parts]
def picks(parts, n): return [q for q in parts if q[6] == n]
def lamp3(f, *a): return one(f, *a)
def chochin(k):
    z = np.linspace(0, 1, 49 if k == 0 else 11); r = (.05 + .125 * np.sin(np.pi * (.08 + .84 * z)) ** .62) + (.0035 * np.abs(np.sin(z * np.pi * 15)) if k == 0 else 0); lathe('lamp', np.stack([r, (z - 1) * .44], -1), V(0, 0, 0), 28 if k == 0 else 12, tn=1.)
    for q in (.004, -.447): lathe('black', np.array([[.0, q + .02], [.075, q + .02], [.078, q], [.078, q - .018], [0, q - .018]]), V(0, 0, 0), 20 if k == 0 else 10)
    tube('black', [V(0, 0, .02), V(0, 0, .16)], .004, 6 if k == 0 else 4)
def culm():
    z = np.linspace(0, 1.95, 14 if True else 0); r = .031 * (1 + .10 * (np.arange(14) % 4 == 0)); tube('bamboo', np.stack([z * 0, z * 0, z], -1), r, 8, tn=1.)
def build(only=None):
    M = {}; ok = lambda n: only is None or n in only; h.LAMPS.clear()
    M['tile'] = [tile(0), tile(1), tile(2)]; cap = lambda R, k: one(h.disc, 'tile', V(0, 0, 0), V(0, -1, 0), R, k, 1.); M['tilecap'] = [cap([(.0, .012), (.012, .017), (.02, .010), (.030, .009), (.034, .016), (.044, .016), (.047, .008), (.047, -.03)], 16), cap([(0, .014), (.047, .012), (.047, -.03)], 8)]
    M['andon'] = [one(h.andon, V(0, 0, 0))]; M['chochin'] = [one(chochin, 0), one(chochin, 1)]; M['culm'] = [one(culm)]; h.LAMPS.clear()
    def toro(tri): g.carved.__defaults__ = (.012, .004, tri); r = one(g.lantern, V(0, 0, 0)); g.carved.__defaults__ = (.012, .004, 16000); return r
    M['toro'] = [toro(9000), toro(1800)]; h.LAMPS.clear()
    def tree(n, tiers):
        r = []
        for keep, grow, solid, br in tiers: g.BRANCH[:] = br; g.CACHE.clear(); r.append(tree0(low(g.load(n, keep=keep, grow=grow, solid=solid), solid)))
        return r
    if ok('sakura'): M['sakura'] = sakura()
    if ok('maple'): M['maple'] = tree('island_tree_02', [(.055, 3.1, 7000, [.5, 1]), (.018, 5.2, 1800, [.5, 1]), (.007, 8., 500, [.5, 1])])
    def rock(tri): A, B = g.load('rock_moss_set_01', tri), g.load('rock_moss_set_02', tri); L = [(A, n) for n in g.names(A)] + [(B, n) for n in g.names(B)]; return [ground0(picks(p, n)) for p, n in L]
    R = [rock(t) for t in (2600, 700, 160)]
    for i in range(12): M[f'rock{i}'] = [r[i % len(r)] for r in R]
    S = [g.load('searsia_lucida', keep=k, grow=q, solid=s) for k, q, s in ((.16, 2.2, 700), (.05, 3.8, 250), (.018, 6., 90))]
    for i, n in enumerate(g.names(S[0])[:4]): M[f'shrub{i}'] = [ground0(picks(s, n)) for s in S]
    F = g.load('fern_02'); f2 = g.names(F)
    for i in range(4): M[f'fern{i}'] = [ground0(picks(F, f2[i % len(f2)]))]
    X = g.load('grass_medium_01'); gn = [x for x in g.names(X) if 'tall' in x or 'small' in x]
    for i in range(4): q = picks(X, gn[i % len(gn)]); M[f'grass{i}'] = [ground0(q), ground0([half(p, .34, 1.9) for p in q])]
    for i in range(3): P = np.array([[-.5, 0, 0], [.5, 0, 0], [.5, 0, 1], [-.5, 0, 1]], float) * [.62, 1, 1]; R2 = np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.]]); U = np.array([[i / 3, 0], [(i + 1) / 3, 0], [(i + 1) / 3, 1], [i / 3, 1]]); M[f'fir{i}'] = [[('woods', dict(p=np.r_[P, P @ R2.T], n=np.r_[np.tile(V(0, -1, 0), (4, 1)), np.tile(V(1, 0, 0), (4, 1))], t=np.r_[U, U], c=np.ones((8, 3)), f=np.array([[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]])))]]
    return M
def sakura():
    """scanned trunk and branches, with blossom sprays where the scan carried its leaves"""
    r = []; q = None; garden = g
    for solid, br, N, size in ((7000, [.5, 20000], 1900, 2.3), (1700, [.25, 5000], 700, 3.6), (420, [.1, 900], 240, 5.9)):
        g.BRANCH[:] = br; g.CACHE.clear(); A = low(g.load('jacaranda_tree', keep=.03, grow=1., solid=solid), solid); W = [x for x in A if not x[5]]; q = np.concatenate([x[1] for x in A if x[5]]) if q is None else q; q = q[q[:, 2] - W[0][1][:, 2].min() > 7.6]
        rr = np.random.default_rng(5); c = q[rr.permutation(len(q))]; v = 1.; keep = c
        while True:
            _, i = np.unique(np.floor(c / v).astype(int), axis=0, return_index=True); keep = c[i]
            if len(keep) <= N: break
            v *= 1.06
        T = tree0(W + [('blossom', q[:1], q[:1] * 0, q[:1, :2], np.zeros((0, 3), int), True, '')])[:-1]; off = T[0][1]['p'][0] - W[0][1][0]; keep = keep + off; mid = V(0, 0, 11); k = len(keep); n = nz2(keep - mid); a = rr.random(k) * 6.283; ref = nz2(rr.normal(size=(k, 3)) * [1, 1, .55]); t = nz2(np.cross(n * .6 + ref, [0, 0, 1.])); w = nz2(np.cross(t, ref)); w *= np.sign(w[:, 2:] + 1e-6); s = size * rr.uniform(.75, 1.25, k)[:, None]; P, N2, U, F = [], [], [], []; uv = np.stack([rr.integers(2, size=k), rr.integers(2, size=k)], -1) * .5; fl = rr.random(k) < .5
        for j, (x, y) in enumerate(((-1, -1), (0, -1), (1, -1), (-1, 1), (0, 1), (1, 1))): P.append(keep + (t * x + w * y) * s / 2 + np.cross(t, w) * s * (.10 if x == 0 else -.05)); N2.append(nz2(n + [0, 0, .25] + .35 * t * x + .35 * w * y)); X = np.where(fl, -x, x); U.append(uv + np.stack([X * .245 + .25, np.full(k, y * .245 + .25)], -1))
        P, N2, U = (np.stack(z, 1).reshape(-1, z[0].shape[-1]) for z in (P, N2, U)); F = (np.array([[0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4]])[None] + np.arange(k)[:, None, None] * 6).reshape(-1, 3); depth = np.clip((np.linalg.norm((keep - mid) / [11, 9, 8], axis=1) - .25) / .75, 0, 1)
        r.append(T + [('blossom', dict(p=P, n=N2, t=U, c=np.repeat(.55 + .45 * depth, 6)[:, None] * np.ones(3) * np.repeat(rr.uniform(.85, 1.1, (k, 1)), 6, 0), f=F))]); print('sakura', k, 'sprays')
    g.TEXOF['blossom'] = ('blossom', os.environ['KYU_OUT'] + '/blossom_d.png', True); return r
def half(p, k, grow): m, P, N, U, F, leaf, nm = p; _, vid = np.unique(np.round(P, 5), axis=0, return_inverse=True); return (m, *g.thin(P, N, U, F, vid.ravel(), k, grow, 10 ** 9), leaf, nm)
if __name__ == '__main__':
    import time; t = time.time(); M = build(); print(round(time.time() - t), 's'); print({n: [sum(len(a['f']) for _, a in x) for x in L] for n, L in M.items()})
