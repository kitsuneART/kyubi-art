"""KYUBI ART: makes the four interface sounds (sounds/*.mp3) from nothing but maths, so they belong to the site.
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
def click():  # a fingertip on lacquered wood
    t = T(.12); return .7 * sweep(t, 420, 210, .012) * np.exp(-t / .022) + .8 * sweep(t, 900, 640, .01) * np.exp(-t / .016) + .3 * np.sin(2 * np.pi * 1480 * t) * np.exp(-t / .009) + .5 * band(rng.normal(size=len(t)), 500, 2600) * np.exp(-t / .004)
def whoosh():  # silk passing by
    t = T(.46); n = rng.normal(size=len(t)); p = t / t[-1]; env = np.sin(np.pi * p ** .72) ** 2.2
    a, b, c = band(n, 260, 620), band(n, 480, 1300), band(n, 1000, 2400); m = np.sin(np.pi * p) ** 1.5
    return env * (a / a.std() * (1 - .5 * m) + b / b.std() * .8 * m + c / c.std() * .22 * m ** 2)
def opened():  # a sliding screen, a low note rising a fifth
    t = T(.3); e = (1 - np.exp(-t / .012)) * np.exp(-t / .075); f = 196 + 98 * (1 - np.exp(-t / .045)); ph = 2 * np.pi * np.cumsum(f) / SR
    air = band(rng.normal(size=len(t)), 500, 2000); return e * (.6 * np.sin(ph) + .6 * np.sin(2 * ph) + .3 * np.sin(4 * ph) + .05 * np.sin(6 * ph)) + .16 * air / air.std() * np.exp(-((t - .05) / .035) ** 2)
def ok():  # two small temple bells, D and A
    t = T(.95); y = np.zeros_like(t)
    for at, f, g in ((0, 293.66, 1), (.1, 440, .8)):
        u = np.maximum(t - at, 0); on = (t >= at) * (1 - np.exp(-u / .004))
        for r, k, d in ((1, .6, .24), (2.01, .7, .2), (2.98, .2, .1), (4.2, .1, .05)): y += on * g * k * np.sin(2 * np.pi * f * r * u) * np.exp(-u / d)
    return y
os.makedirs(OUT, exist_ok=True)
for name, y, peak in (('click', click(), .30), ('whoosh', whoosh(), .24), ('open', opened(), .27), ('ok', ok(), .30)):
    y = fade(y, b=.12 if name == 'ok' else .03); y = y / np.abs(y).max() * peak; w = os.path.join(OUT, name + '.wav')
    with wave.open(w, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((y * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', os.path.join(OUT, name + '.mp3')], check=True); os.remove(w)
    S = np.abs(np.fft.rfft(y)) ** 2; fr = np.fft.rfftfreq(len(y), 1 / SR); c = np.cumsum(S) / S.sum()
    print(f"{name:7} {len(y) / SR:.2f}s  {os.path.getsize(os.path.join(OUT, name + '.mp3')) / 1024:.1f} KB  rms {20 * np.log10(y.std()):.0f} dB  energy {fr[np.searchsorted(c, .1)]:.0f}-{fr[np.searchsorted(c, .9)]:.0f} Hz")
