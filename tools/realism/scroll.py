"""Paints the ink scroll that hangs in the alcove: python scroll.py <scans folder>"""
import sys, numpy as np
from PIL import Image
from geo import fbm
W, H = 512, 1450; Y, X = np.mgrid[0:H, 0:W]; p = np.c_[X.ravel() / W, Y.ravel() / W, 0 * X.ravel()]; F = lambda *a: fbm(p, *a).reshape(H, W)[..., None]
paper = np.array([214, 204, 180.]) * (1 + .03 * F(30, 3) + .03 * F(3, 3, 4)); im = paper.copy(); k = np.clip((92 - np.hypot(X - 330, Y - 430)) / 3, 0, 1)[..., None] * (.86 + .1 * F(18, 3, 9)); im = im * (1 - k) + np.array([164, 34, 26.]) * k
for i, (b, a, d, s) in enumerate(((560, 150, .30, 1.6), (760, 210, .52, 2.1), (960, 190, .80, 2.8))):
    e = Y - (b - a * fbm(np.c_[np.arange(W) / W, np.full(W, i * 7.7), np.zeros(W)], s, 5, i * 11))[None]; w = np.clip((np.clip(e / 3, 0, 1) * np.exp(-np.clip(e, 0, None) / (170 + 40 * i)))[..., None] * d * (1 + .35 * F(9, 4, i + 20)), 0, 1); im = im * (1 - w) + np.array([26, 25, 27.]) * w
im[1290:1334, 60:104] = [158, 30, 24]; im[1298:1326:9, 66:98] = paper[1298:1326:9, 66:98]
c = (np.zeros((H + 300, W + 110, 3)) + [70, 24, 22]) * (1 + .05 * np.random.default_rng(2).normal(size=(H + 300, W + 110, 1))); c[170:170 + H, 55:55 + W] = im; Image.fromarray(np.clip(c, 0, 255).astype('u1')).resize((512, 1450)).save(sys.argv[1] + '/t/scroll_d.jpg', quality=90)
