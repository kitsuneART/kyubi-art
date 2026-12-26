"""KYUBI ART: makes the sound library of Sound Studio (sounds/*.mp3) from nothing but maths, so they belong to the site.
Low and dark, but with enough between 500 and 1500 Hz for the small speaker of a phone.
Needs numpy and ffmpeg:  python3 tools/sounds/make.py"""
import os, subprocess, wave
import numpy as np
SR, OUT = 44100, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'sounds')
rng = np.random.default_rng(9)
T = lambda s: np.arange(int(SR * s)) / SR
def fade(x, a=.002, b=.02):
    n, m = int(SR * a), int(SR * b); x = x.copy(); x[:n] *= .5 - .5 * np.cos(np.pi * np.arange(n) / n); x[-m:] *= .5 + .5 * np.cos(np.pi * np.arange(m) / m); return x
def sweep(t, f0, f1, k): return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / k)) / SR)
def band(x, lo, hi):  # smooth band of a signal
    f = np.fft.rfftfreq(len(x), 1 / SR); X = np.fft.rfft(x); return np.fft.irfft(X / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4), len(x))
def soft():  # a fingertip on lacquered wood
    t = T(.12); return .7 * sweep(t, 420, 210, .012) * np.exp(-t / .022) + .8 * sweep(t, 900, 640, .01) * np.exp(-t / .016) + .3 * np.sin(2 * np.pi * 1480 * t) * np.exp(-t / .009) + .5 * band(rng.normal(size=len(t)), 500, 2600) * np.exp(-t / .004)
def silk():  # silk passing by
    t = T(.46); n = rng.normal(size=len(t)); p = t / t[-1]; env = np.sin(np.pi * p ** .72) ** 2.2
    a, b, c = band(n, 260, 620), band(n, 480, 1300), band(n, 1000, 2400); m = np.sin(np.pi * p) ** 1.5
    return env * (a / a.std() * (1 - .5 * m) + b / b.std() * .8 * m + c / c.std() * .22 * m ** 2)
def screen():  # a sliding screen, a low note rising a fifth
    t = T(.3); e = (1 - np.exp(-t / .012)) * np.exp(-t / .075); f = 196 + 98 * (1 - np.exp(-t / .045)); ph = 2 * np.pi * np.cumsum(f) / SR
    air = band(rng.normal(size=len(t)), 500, 2000); return e * (.6 * np.sin(ph) + .6 * np.sin(2 * ph) + .3 * np.sin(4 * ph) + .05 * np.sin(6 * ph)) + .16 * air / air.std() * np.exp(-((t - .05) / .035) ** 2)
def bells():  # two small temple bells, D and A
    t = T(.95); y = np.zeros_like(t)
    for at, f, g in ((0, 293.66, 1), (.1, 440, .8)):
        u = np.maximum(t - at, 0); on = (t >= at) * (1 - np.exp(-u / .004))
        for r, k, d in ((1, .6, .24), (2.01, .7, .2), (2.98, .2, .1), (4.2, .1, .05)): y += on * g * k * np.sin(2 * np.pi * f * r * u) * np.exp(-u / d)
    return y
def ring(t, parts, f):  # a struck body: (ratio, level, decay)
    return sum(k * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, k, d in parts)
def noise(t, lo, hi): x = band(rng.normal(size=len(t)), lo, hi); return x / x.std()
def glass():  # a nail on thin glass
    t = T(.26); return (1 - np.exp(-t / .0012)) * ring(t, ((1, 1, .05), (1.52, .4, .035), (2.76, .3, .02)), 1240) + .12 * noise(t, 1500, 4000) * np.exp(-t / .003)
def digital():  # two tiny steps
    t = T(.1); f = np.where(t < .032, 620, 930); ph = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(ph) + .16 * np.sin(3 * ph)) * (1 - np.exp(-t / .002)) * np.exp(-t / .026)
def mechanical():  # a fine switch: down, then up
    t = T(.13); hit = lambda at, g, f: g * (t >= at) * (noise(t, 700, 3200) * .35 * np.exp(-np.maximum(t - at, 0) / .0035) + np.sin(2 * np.pi * f * np.maximum(t - at, 0)) * np.exp(-np.maximum(t - at, 0) / .011)); return hit(0, 1, 340) + hit(.048, .55, 520)
def futuristic():  # a soft falling glow
    t = T(.2); f = 380 + 760 * np.exp(-t / .035); ph = 2 * np.pi * np.cumsum(f) / SR; return np.sin(ph + 1.1 * np.exp(-t / .05) * np.sin(ph * 1.5)) * (1 - np.exp(-t / .004)) * np.exp(-t / .05)
def drop():  # a drop in a stone basin
    t = T(.22); f = 520 + 620 * (1 - np.exp(-t / .03)); return np.sin(2 * np.pi * np.cumsum(f) / SR) * (1 - np.exp(-t / .003)) * np.exp(-t / .038)
def koto():  # one plucked string and its fifth
    t = T(.5); y = np.zeros_like(t)
    for at, f, g in ((0, 392, 1), (.055, 587.33, .75)):
        u = np.maximum(t - at, 0); y += g * (t >= at) * (1 - np.exp(-u / .002)) * sum(np.sin(2 * np.pi * f * k * u) / k ** 1.5 * np.exp(-u * k ** .7 / .11) for k in range(1, 7))
    return y
def wind():  # a longer breath of night air
    t = T(.62); p = t / t[-1]; m = np.sin(np.pi * p); return np.sin(np.pi * p ** .85) ** 2 * (noise(t, 200, 520) * (1 - .4 * m) + .7 * m * noise(t, 420, 1000))
def warp():  # a low glide rising and gone
    t = T(.42); p = t / t[-1]; f = 210 + 520 * p ** 2; ph = 2 * np.pi * np.cumsum(f) / SR; return np.sin(np.pi * p ** .8) ** 2 * (np.sin(ph) + .5 * np.sin(1.505 * ph) + .25 * noise(t, 600, 1800))
def blade():  # a blade leaving its sheath, far away
    t = T(.5); p = t / t[-1]; return np.sin(np.pi * np.minimum(p * 1.9, 1)) ** 1.5 * noise(t, 1100, 3000) * .5 + ring(np.maximum(t - .13, 0), ((1, .5, .1), (1.47, .35, .08), (2.09, .2, .05)), 1480) * (t >= .13) * (1 - np.exp(-np.maximum(t - .13, 0) / .006))
def crystal():  # three light notes going up
    t = T(.8); y = np.zeros_like(t)
    for at, f, g in ((0, 587.33, .8), (.075, 739.99, .8), (.15, 880, 1)):
        u = np.maximum(t - at, 0); y += g * (t >= at) * (1 - np.exp(-u / .003)) * ring(u, ((1, 1, .16), (2.76, .16, .05)), f)
    return y
def signal():  # a calm two-tone answer
    t = T(.36); y = np.zeros_like(t)
    for at, f, g in ((0, 523.25, .8), (.09, 783.99, 1)):
        u = np.maximum(t - at, 0); y += g * (t >= at) * (1 - np.exp(-u / .006)) * np.exp(-u / .07) * (np.sin(2 * np.pi * f * u) + .15 * np.sin(6 * np.pi * f * u))
    return y
def gong():  # a small bronze gong, one stroke
    t = T(1.1); return (1 - np.exp(-t / .006)) * ring(t, ((1, .8, .34), (1.48, .5, .26), (2.02, .5, .2), (2.74, .35, .13), (4.1, .15, .06)), 233.08)

def heard(y):  # how loud the ear finds it: loudest 50 ms, weighted like the ear (A curve)
    f = np.maximum(np.fft.rfftfreq(len(y), 1 / SR), 1); a = 12194 ** 2 * f ** 4 / ((f ** 2 + 20.6 ** 2) * np.sqrt((f ** 2 + 107.7 ** 2) * (f ** 2 + 737.9 ** 2)) * (f ** 2 + 12194 ** 2)) * 1.26
    w = np.fft.irfft(np.fft.rfft(y) * a, len(y)); n = int(SR * .05); return np.sqrt(np.convolve(w ** 2, np.ones(n) / n).max())
os.makedirs(OUT, exist_ok=True)
for fn, db in ((soft, -29), (glass, -30), (digital, -30), (mechanical, -29), (futuristic, -30), (screen, -28), (drop, -29), (koto, -28), (silk, -29), (wind, -30), (warp, -29), (blade, -31), (bells, -27), (crystal, -27), (signal, -28), (gong, -27)):
    name = fn.__name__; y = fn(); y = fade(y, a=.001, b=min(.12, len(y) / SR * .25)); y *= min(10 ** ((db + 5) / 20) / heard(y), .5 / np.abs(y).max()); w = os.path.join(OUT, name + '.wav')
    with wave.open(w, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((y * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', os.path.join(OUT, name + '.mp3')], check=True); os.remove(w)
    P = np.abs(np.fft.rfft(y)) ** 2; fr = np.fft.rfftfreq(len(y), 1 / SR); c = np.cumsum(P) / P.sum()
    print(f"{name:11} {len(y) / SR:.2f}s {os.path.getsize(os.path.join(OUT, name + '.mp3')) / 1024:5.1f} KB  peak {np.abs(y).max():.2f}  heard {20 * np.log10(heard(y)):.0f} dB  {fr[np.searchsorted(c, .1)]:.0f}-{fr[np.searchsorted(c, .9)]:.0f} Hz")
