"""Compact files for the web. A .bin is gzip( length, JSON, streams ); numbers are quantised, stored as differences and split by byte, which gzip then packs well.
Decoder: tools/village/src/load.js"""
import gzip, json, struct, numpy as np, meshoptimizer as mo
def yup(p): return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
def simpler(F, P, err, edge=False):
    """fewer triangles over the same points, never further than err metres from the original"""
    f = F.astype('u4').ravel(); d = np.zeros(len(f), 'u4'); n = mo.simplify(d, f, P.astype('f4').copy(order='C'), target_index_count=0, target_error=err, options=5 if edge else 4); return d[:n].reshape(-1, 3)
enc = lambda a, r: (np.clip(a.astype('f') / r, 0, 1) ** (1 / 3) * 255 + .5).astype('u1')
class Bin:
    def __init__(s): s.b = []; s.n = 0; s.j = dict(meshes=[], sets=[], extra={})
    def raw(s, x): o = s.n; s.b.append(x); s.n += len(x); return o
    def u16(s, a):  # (n, k) -> per column: zigzag difference, low bytes then high bytes
        a = np.asarray(a).astype('i4').reshape(len(a), -1); d = np.diff(a, axis=0, prepend=0) & 0xffff; d = np.where(d > 32767, d - 65536, d); z = ((d << 1) ^ (d >> 31)).astype('u4') & 0xffff; o = s.n
        for c in z.T: s.raw((c & 255).astype('u1').tobytes()); s.raw((c >> 8).astype('u1').tobytes())
        return o
    def u8(s, a):
        a = np.asarray(a).astype('i4').reshape(len(a), -1); d = (np.diff(a, axis=0, prepend=0) & 255).astype('u1'); o = s.n; [s.raw(c.tobytes()) for c in d.T]; return o
    def idx(s, F):  # vertices are ordered by first use, so "newest vertex minus index" stays small
        f = F.ravel().astype('i8'); hw = np.maximum.accumulate(np.r_[-1, f])[:-1] + 1; z = (hw - f).astype('u4'); o = s.n; [s.raw(((z >> k) & 255).astype('u1').tobytes()) for k in (0, 8, 16)]; return o
    def idx2(s, F):  # any order: differences, three bytes
        d = np.diff(F.ravel().astype('i8'), prepend=0); z = ((d << 1) ^ (d >> 63)).astype('u4'); o = s.n; [s.raw(((z >> k) & 255).astype('u1').tobytes()) for k in (0, 8, 16)]; return o
    def mesh(s, name, mat, m, uv1=None, far=0, edge=False, **x):
        ft = m['f']; u, first = np.unique(ft.ravel(), return_index=True); order = u[np.argsort(first)]; re_ = np.full(len(m['p']), -1); re_[order] = np.arange(len(order)); F = re_[ft]; g = {k: m[k][order] for k in 'pntc'}; P = yup(g['p']); lo = P.min(0); sc = max(float((P.max(0) - lo).max()), 1e-6); t = g['t'] * [1, -1]; t = t - np.floor(t.min(0)); tl = t.min(0); ts = max(float((t.max(0) - tl).max()), 1e-6)
        n = np.round(yup(g['n']) / np.maximum(np.linalg.norm(g['n'], axis=1, keepdims=True), 1e-9) * 127).astype('i4'); j = dict(n=name, m=mat, v=len(P), i=int(F.size), lo=[round(float(q), 5) for q in lo], s=round(sc, 6), tl=[round(float(q), 5) for q in tl], ts=round(ts, 6), p=s.u16(np.round((P - lo) / sc * 65535)), nr=s.u8(n), t=s.u16(np.round((t - tl) / ts * 65535)), c=s.u8(np.clip(g['c'] / 3 * 255, 0, 255).round()), f=s.idx(F), **x)
        if far:
            f2 = simpler(F, P, far, edge)
            if len(f2) < len(F) * .8: j['f2'] = s.idx2(f2); j['i2'] = int(f2.size)
        if uv1: l = m['l'][order]; j['l'] = s.u16(np.round(np.clip(np.stack([l[:, 0], 1 - l[:, 1]], -1), 0, 1) * 65535))
        s.j['meshes'].append(j)
    def inst(s, name, L, group, **x):  # placements: position, 3x3, tint
        if not L: return
        R = np.array([l[0] for l in L]); P = yup(np.array([l[1] for l in L])); C = np.array([l[2] for l in L]); Y = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float); R = Y @ R @ Y.T; o = np.lexsort((P[:, 1].round(1), P[:, 0].round(0), P[:, 2].round(0))) if len(L) > 60 else np.arange(len(L)); R, P, C = R[o], P[o], C[o]; lo = P.min(0); sc = max(float((P.max(0) - lo).max()), 1e-6); rs = float(np.abs(R).max()); s.j['sets'].append(dict(n=name, g=group, k=len(L), lo=[round(float(q), 5) for q in lo], s=round(sc, 6), rs=round(rs, 6), p=s.u16(np.round((P - lo) / sc * 65535)), r=s.u16(np.round(R.reshape(-1, 9) / rs * 32767) + 32768), c=s.u8(np.clip(C / 3 * 255, 0, 255).round()), **x))
    def write(s, f):
        j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); d = struct.pack('<I', len(j)) + j + b''.join(s.b); z = gzip.compress(d, 9, mtime=0); open(f, 'wb').write(z); print(f.split('/')[-1], 'raw %.1f MB, packed %.2f MB, %dk triangles' % (len(d) / 1e6, len(z) / 1e6, sum(m['i'] for m in s.j['meshes']) // 3000), flush=True)
