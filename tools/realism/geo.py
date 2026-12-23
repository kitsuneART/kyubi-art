"""Mesh building blocks for the photoreal house: every timber, tile and stone is its own piece with its own grain."""
import numpy as np
import os
LITE = os.environ.get('KYU_LITE') == '1'  # lighter roof, stones and plants for phones; everything with a light map stays identical
rng = np.random.default_rng(9)
def seed(n): rng.bit_generator.state = np.random.default_rng(n).bit_generator.state
V = lambda *a: np.array(a, float)
nz = lambda v: v / max(np.linalg.norm(v), 1e-9)
def noise(p, s=1.0, seed=0):  # smooth value noise, p (n,3)
    q = np.atleast_2d(p) * s + seed * 17.13; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = (i[:, 0] + dx) * 73856093 ^ (i[:, 1] + dy) * 19349663 ^ (i[:, 2] + dz) * 83492791; h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff
                r = r + (h / 0x7fffffff) * (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
    return r * 2 - 1
fbm = lambda p, s=1., o=4, seed=0: sum(noise(p, s * 2 ** k, seed + k) * .5 ** k for k in range(o))
# boards found in the scanned wood photos: every plank uses one real plank of the photo. (texture, runs along v?, edges px, metres)
ROWS = {'hinoki': (0, [0, 158, 314, 473, 630, 785, 943, 1104, 1258, 1416, 1576, 1730, 1891, 2047], 1.89), 'weathered': (1, [124, 344, 573, 806, 1032, 1262, 1493, 1724, 1947], 2.), 'darkplank': (0, [115, 330, 551, 778, 1022, 1256, 1483, 1705, 1932], 2.), 'cedar': (1, [7, 152, 298, 443, 588, 733, 880, 1029, 1176, 1321, 1474, 1620, 1765, 1907], 1.6)}
SCALE = dict(timber=.62, plaster=2., clay=2., stone=2., granite=1.1, tile=1., tatami=1.8, moss=3., gravel=2.25, paper=1., glass=1., black=1., red=1., wall=1.9, bamboo=1., cloth=1., rock=2., lamp=1.)

XF = []         # where the piece under construction stands: a stack of (rotation, position)
AREA = [1.]     # how much light-map detail the piece deserves
INST = {}       # repeated pieces (roof tiles, lanterns, plants ...): model name -> list of (3x3, position, tint)
class at:       # with at(pos, yaw): ... builds in local coordinates
    def __init__(s, p, yaw=0.): c, q = np.cos(yaw), np.sin(yaw); s.m = (np.array([[c, -q, 0], [q, c, 0], [0, 0, 1.]]), np.asarray(p, float))
    def __enter__(s): R, t = XF[-1] if XF else (np.eye(3), np.zeros(3)); XF.append((R @ s.m[0], R @ s.m[1] + t))
    def __exit__(s, *a): XF.pop()
def world(p): return np.asarray(p, float) if not XF else XF[-1][0] @ np.asarray(p, float) + XF[-1][1]
def inst(name, M, p, tn=1.):
    M = np.asarray(M, float); R = XF[-1][0] if XF else np.eye(3); INST.setdefault(name, []).append((R @ M, world(p), np.ones(3) * tn))
class Group:
    """pieces of one material; lm=True pieces get a place in the light map, the others store light per vertex"""
    def __init__(s): s.p, s.n, s.t, s.u, s.c, s.f, s.ch, s.w, s.k = [], [], [], [], [], [], [], [], 0
    def add(s, P, N, T, F, U=None, wh=None, tint=1.):  # U: chart coordinates in metres
        P = np.asarray(P, float); N = np.asarray(N, float); at = P.mean(0)
        if XF: R, t = XF[-1]; P = P @ R.T + t; N = N @ R.T
        s.w.append((AREA[0], at)); s.p.append(P); s.n.append(N); s.t.append(np.asarray(T, float)); s.f.append(np.asarray(F, int) + s.k)
        c = np.ones((len(P), 3)) * np.asarray(tint); s.c.append(c); s.ch.append((s.k, len(P), wh)); s.u.append(np.zeros((len(P), 2)) if U is None else np.asarray(U, float)); s.k += len(P)
    def arrays(s): return dict(p=np.concatenate(s.p), n=np.concatenate(s.n), t=np.concatenate(s.t), c=np.concatenate(s.c), u=np.concatenate(s.u), f=np.concatenate(s.f))
class Scene(dict):
    def __missing__(s, k): s[k] = Group(); return s[k]
G = Scene()
def tint(a=.12, w=.03): v = 1 + rng.uniform(-a, a); return np.clip(np.array([v * (1 + rng.uniform(-w, w)), v, v * (1 - rng.uniform(-w, w))]), .3, 1.6)

def grain(mat, L, W, wmax):
    """texture coordinates for a piece: length runs along the grain, W runs round it, starting at a random spot or on one real plank"""
    if mat in ROWS:
        v, e, m = ROWS[mat]; i = rng.integers(len(e) - 1); a, b = (e[i] + 9) / 2048, (e[i + 1] - 9) / 2048; o = rng.random(); w = a + (b - a) * np.clip(np.asarray(W) / max(wmax, 1e-6), 0, 1); l = np.asarray(L) / m + o
        return np.stack([w, l] if v else [l, w], -1)
    m = SCALE.get(mat, 1.); o = rng.random(2); return np.stack([np.asarray(W) / m + o[0], np.asarray(L) / m + o[1]], -1)
def beam(mat, p0, p1, w, h, up=(0, 0, 1), bev=.005, seg=1, wob=0., tn=None, bow=0., taper=1.):
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); d = p1 - p0; L = np.linalg.norm(d); t = d / L; up = np.asarray(up, float); s = nz(np.cross(t, up)); n = np.cross(s, t); b = min(bev, w * .3, h * .3); a, c = w / 2, h / 2
    R = np.array([[a, -c + b], [a, c - b], [a - b, c], [-a + b, c], [-a, c - b], [-a, -c + b], [-a + b, -c], [a - b, -c], [a, -c + b]]); M = np.array([[1, 0], [1, 0], [0, 1], [0, 1], [-1, 0], [-1, 0], [0, -1], [0, -1], [1, 0]]); e = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=1))]
    P, N, Lc, Wc, Fl = [], [], [], [], []; se = rng.random(3) * 90
    for j in range(seg + 1):
        k = j / seg; c0 = p0 + d * k; sc = 1 + (taper - 1) * k; ww = noise(np.array([se + k * L * 1.3, se[::-1] + k * L * 1.1]), 1)[:2] * wob
        P.append(c0 + n * (bow * 4 * k * (1 - k)) + (R[:, :1] * sc + ww[0]) * s + (R[:, 1:] * sc + ww[1]) * n); N.append(M[:, :1] * s + M[:, 1:] * n); Lc += [k * L] * 9; Wc += list(e)
    for j in range(seg):
        for i in range(8): q = j * 9 + i; Fl += [[q, q + 1, q + 10], [q, q + 10, q + 9]]
    P, N = np.concatenate(P), np.concatenate(N); T = grain(mat, Lc, Wc, e[-1]); U = np.stack([Lc, Wc], -1); k0 = len(P)
    if mat in ROWS: T = grain(mat, Lc, np.where((np.array(Wc) > e[2] - 1e-6) & (np.array(Wc) < e[6] - 1e-6), np.array(Wc) - e[2], e[-1] * .02 + np.abs(np.array(Wc) - e[-1] * .5)), max(w, h))
    P2, N2, T2, U2 = [P], [N], [T], [U]
    for j, sg in ((0, -1), (seg, 1)):
        P2.append(P[j * 9:j * 9 + 8]); N2.append(np.tile(t * sg, (8, 1))); T2.append(grain('timber', R[:8, 0] * .4, R[:8, 1], h)if mat not in ROWS else T[j * 9:j * 9 + 8]); U2.append(U[j * 9:j * 9 + 8]); Fl += [[k0, k0 + i + 1, k0 + i] if sg < 0 else [k0, k0 + i, k0 + i + 1] for i in range(1, 7)]; k0 += 8
    F = np.array(Fl); F[:16 * seg] = F[:16 * seg]; G[mat].add(np.concatenate(P2), np.concatenate(N2), np.concatenate(T2), fix(np.concatenate(P2), np.concatenate(N2), F), np.concatenate(U2), (L, e[-1]), tint() if tn is None else tn)
def fix(P, N, F):  # make every triangle face the way its normals point
    c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); m = N[F].sum(1); b = (c * m).sum(1) < 0; F = F.copy(); F[b] = F[b][:, [0, 2, 1]]; return F
def box(mat, c, s, **k):  # centre, size, longest side = grain
    c, s = np.asarray(c, float), np.asarray(s, float); a = int(np.argmax(s)); e = np.zeros(3); e[a] = s[a] / 2; o = [i for i in range(3) if i != a]; up = np.zeros(3); up[o[1]] = 1; beam(mat, c - e, c + e, s[o[0]], s[o[1]], up, **k)
def sheet(mat, o, u, v, nu=1, nv=1, f=None, tn=None, tex=None, two=False):  # flat or displaced panel from corner o
    o, u, v = map(lambda x: np.asarray(x, float), (o, u, v)); A, B = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); A, B = A.ravel(), B.ravel(); lu, lv = np.linalg.norm(u), np.linalg.norm(v); n = nz(np.cross(u, v)); P = o + A[:, None] * u + B[:, None] * v; N = np.tile(n, (len(P), 1))
    if f is not None: P = P + n * f(P)[:, None]
    T = np.stack([A * lu, B * lv], -1) / SCALE.get(mat, 1.) + rng.random(2) if tex is None else np.stack([tex[0] + A * (tex[2] - tex[0]), tex[1] + B * (tex[3] - tex[1])], -1)
    F = [[j * (nu + 1) + i + x for x in q] for j in range(nv) for i in range(nu) for q in ((0, 1, nu + 2), (0, nu + 2, nu + 1))]; G[mat].add(P, N, T, F, np.stack([A * lu, B * lv], -1), (lu, lv), tint(.04, .01) if tn is None else tn)
def smooth(P, F):
    N = np.zeros_like(P); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for i in range(3): np.add.at(N, F[:, i], c)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
def tube(mat, pts, r, k=10, tn=None, cap=True, tw=1.):
    pts = np.asarray(pts, float); r = np.broadcast_to(r, len(pts)); a = np.linspace(0, 2 * np.pi, k + 1); P, N, T = [], [], []; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; s = None; o = rng.random(2); m = SCALE.get(mat, 1.)
    for i, p in enumerate(pts):
        t = nz(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]); s = nz(np.cross(t, [0, 0, 1] if abs(t[2]) < .9 else [1, 0, 0])) if s is None else nz(s - t * (s @ t)); b = np.cross(t, s); q = np.cos(a)[:, None] * s + np.sin(a)[:, None] * b; P.append(p + q * r[i]); N.append(q); T.append(np.stack([a / 6.2832 * max(1, round(6.28 * r.max() / m * tw)) + o[0], np.full(k + 1, L[i] / m + o[1])], -1))
    F = [[j * (k + 1) + i + x for x in q] for j in range(len(pts) - 1) for i in range(k) for q in ((0, 1, k + 2), (0, k + 2, k + 1))]; P, N, T = map(np.concatenate, (P, N, T))
    if cap:
        for j, sg in ((0, -1), (len(pts) - 1, 1)):
            q0 = len(P); t = nz(pts[1] - pts[0]) if j == 0 else nz(pts[-1] - pts[-2]); P = np.r_[P, P[j * (k + 1):j * (k + 1) + k]]; N = np.r_[N, np.tile(t * sg, (k, 1))]; T = np.r_[T, T[j * (k + 1):j * (k + 1) + k]]; F += [[q0, q0 + i, q0 + i + 1] for i in range(1, k - 1)]
    G[mat].add(P, N, T, fix(P, N, np.array(F)), None, None, tint() if tn is None else tn)
def lathe(mat, prof, c, k=24, tn=None, ang=None):  # profile (radius, z)
    prof = np.asarray(prof, float); a = np.linspace(0, 2 * np.pi, k + 1); n = len(prof); P = np.array([[r * np.cos(x), r * np.sin(x), z] for r, z in prof for x in a]); F = np.array([[j * (k + 1) + i + x for x in q] for j in range(n - 1) for i in range(k) for q in ((0, 1, k + 2), (0, k + 2, k + 1))]); d = np.gradient(prof, axis=0); N = np.array([nz(V(np.cos(x) * dz, np.sin(x) * dz, -dr)) for dr, dz in d for x in a])
    N *= np.sign(((np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])) * N[F].sum(1)).sum()) or 1; T = np.stack([np.tile(a / 6.2832, n), np.repeat(prof[:, 1], k + 1)], -1); G[mat].add(P + np.asarray(c), N, T, F, None, None, tint(.05) if tn is None else tn)
