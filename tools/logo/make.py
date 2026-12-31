"""Light layers that set the official logo into the background of the home page.

    python3 tools/logo/make.py        (needs numpy, scipy, pillow)

Everything is computed from img/logo.png, which is only read, never changed or redrawn:
  img/logo-back.webp   behind the logo: light that passes around its real outline (shafts), and its own colours on the smoke
  img/logo-light.webp  over the logo, inside its outline only: a thin lit edge, and shade where the light does not reach
  img/smoke.webp       a strip of smoke that repeats sideways without a seam; it drifts in front of the lower clouds
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, zoom, map_coordinates

IMG = Path(__file__).resolve().parents[2] / 'img'
RED, HOT, GOLD = (np.array(c) / 255 for c in ([193, 18, 31], [236, 40, 42], [255, 190, 110]))
CX, CY = .505, .40                     # centre of the golden circle inside the logo: the light stands behind it
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def save(name, rgb, a, q, soft=False):
    # half a step of noise hides the last visible steps of a soft fade; the colour goes on where the picture is
    # see-through (exact), or the compression would draw faint square borders there
    a = np.clip(a, 0, 1)
    if soft: a = np.where(a > .002, np.clip(a + (np.random.default_rng(3).random(a.shape) - .5) / 255, 0, 1), 0)
    im = np.dstack([np.clip(rgb, 0, 1), a])
    Image.fromarray((im * 255 + .5).astype('uint8'), 'RGBA').save(IMG / name, 'WEBP', quality=q, alpha_quality=100 if soft else 85, method=6, exact=soft)  # full quality for alpha: soft gradients show bands otherwise
    print(name, (IMG / name).stat().st_size)


src = np.asarray(Image.open(IMG / 'logo.png').convert('RGBA')).astype(float) / 255


def back(n=320, k=2.0):
    size = int(n * k)
    lg = np.asarray(Image.fromarray((src * 255).astype('uint8')).resize((n, n), Image.LANCZOS)).astype(float) / 255
    o = (size - n) // 2
    al = np.zeros((size, size)); al[o:o + n, o:o + n] = lg[..., 3]
    col = np.zeros((size, size, 3)); col[o:o + n, o:o + n] = lg[..., :3] * lg[..., 3:]
    y, x = np.mgrid[0:size, 0:size].astype(float)
    cx, cy = o + CX * n, o + CY * n
    d = np.hypot(x - cx, y - cy) / n
    free = 1 - blur(al, 1.5)
    lit = free * np.exp(-(d / .5) ** 2 * 1.1)
    # follow the way from each point back to the light and add up what gets past the logo
    shaft = np.zeros_like(lit); N = 90
    for i in range(N):
        s = 1 - .62 * i / N
        shaft += map_coordinates(lit, [cy + (y - cy) * s, cx + (x - cx) * s], order=1) * (.975 ** i)
    shaft /= shaft.max()
    shaft = blur(shaft, 1.6)
    halo = np.exp(-(d / .52) ** 2 * 1.7)
    edge = step(1.0, .55, d)            # everything has faded out before the border of the picture
    spill = np.dstack([blur(col[..., c], n * .075) for c in range(3)])
    warm = np.clip(shaft ** 3 * 1.1 * step(.72, .3, d), 0, .7)[..., None]
    a1, a2 = (shaft ** 1.7 * .5 * edge)[..., None], (halo * .15 * edge)[..., None]
    light = (HOT * (1 - warm) + GOLD * warm) * a1 + RED * a2 + spill * np.array([.24, .07, .07]) * edge[..., None]
    a = light.max(2)
    save('logo-back.webp', np.where(a[..., None] > .012, light / np.maximum(a, 1e-3)[..., None], RED), a, 72, True)


def light(n=720):
    al = np.asarray(Image.fromarray((src[..., 3] * 255).astype('uint8')).resize((n, n), Image.LANCZOS)).astype(float) / 255
    y, x = np.mgrid[0:n, 0:n] / n
    solid = blur(al, 5); gy, gx = np.gradient(solid)
    g = np.hypot(gx, gy) + 1e-6; nx, ny = -gx / g, -gy / g         # points out of the logo
    dx, dy = x - CX, y - CY; r = np.hypot(dx, dy) + 1e-6
    band = np.clip(g / .075, 0, 1) ** 1.5 * step(.35, .9, al)
    up = np.clip(-ny * .75 + nx * .25 * np.sign(dx) + .35, 0, 1)    # light wraps round the upper and outer edges
    rim = band * up * step(.8, .56, y) * step(.12, .4, r)
    shade = (.50 * step(.30, .62, r) * step(.80, .55, y) + .22 * step(.62, .74, y) * step(.24, .46, abs(dx))) * al
    a = np.clip(shade, 0, .6); k = np.clip(rim * .85, 0, 1)
    top = step(.45, .05, y)[..., None]; rc = HOT * (1 - top * .55) + GOLD * top * .55
    A = k + a * (1 - k); rgb = (rc * k[..., None] + np.array([.045, .006, .012]) * (a * (1 - k))[..., None]) / np.maximum(A, 1e-3)[..., None]
    save('logo-light.webp', rgb, A * step(.02, .3, al), 70)


def smoke(w=900, h=300):
    rng = np.random.default_rng(11)

    def noise(fx, fy):                  # smooth noise that repeats after w
        g = rng.random((fy + 3, fx)); g = np.hstack([g, g[:, :3]])
        yy, xx = np.mgrid[0:h, 0:w].astype(float)
        return lambda ox=0, oy=0: map_coordinates(g[:, :fx], [np.clip((yy / h * fy + 1 + oy), 0, fy + 2), (xx / w * fx + ox) % fx], order=3, mode='grid-wrap')
    oct = [(noise(4 * 2 ** i, 2 * 2 ** i), .55 ** i) for i in range(5)]
    warp = sum(f() * a for f, a in oct[:3]) - 1
    v = sum(f(warp * .9 * 2 ** i, warp * .5 * 2 ** i) * a for i, (f, a) in enumerate(oct)) / sum(a for _, a in oct)
    v = (v - v.min()) / (v.max() - v.min())
    yy = np.mgrid[0:h, 0:w][0] / h
    a = step(.34, .88, v) * step(0, .42, yy) * step(1, .62, yy)
    a = blur(a, 5, mode=('nearest', 'wrap')) * step(0, .12, yy) * step(1, .88, yy)
    t = v[..., None]
    save('smoke.webp', np.array([.13, .02, .03]) * (1 - t) + np.array([.54, .21, .20]) * t, a * .95, 50)


back(); light(); smoke()
