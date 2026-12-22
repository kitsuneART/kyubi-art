"""Shape of the land: the path, the ground height, and where everything stands (Blender axes: x right, y ahead, z up)."""
import math, random, numpy as np
px = lambda y: 2.6 * math.sin(y * .062) + .8 * math.sin(y * .021 + 1)
base = lambda y: .055 * max(0, y) - .012 * max(0, y - 70)
def h(x, y):
    d = abs(x - px(y)); far = max(0, d - 17); n = .22 * math.sin(x * .31 + 1.3) * math.cos(y * .27) + .12 * math.sin(x * .83 + y * .61)
    hill = 11 * (1 - math.exp(-(far / 17) ** 1.7)) + max(0, far - 14) * .16; back = max(0, y - 96) * .22 if d < 60 else max(0, y - 96) * .3
    return base(y) + hill * (.8 + .2 * math.sin(y * .11 + x * .05)) + back + n * min(1, max(0, d - 2.2) / 3)
HOUSES = [  # id, distance along the path, side, turn toward the visitor
    dict(id='3d', y=20, side=-1, off=9.6, turn=.42), dict(id='art', y=37, side=1, off=10.0, turn=.42),
    dict(id='custom', y=55, side=-1, off=9.8, turn=.42), dict(id='design', y=72, side=1, off=10.2, turn=.42)]
SPEC = {
 '3d': dict(w=8.4, d=6, h=2.75, bays=4, wains=1.0, mat='plaster', low='planks', open=['g', 's', 'd', 's'], floors=2, sidewin=1,
            up=dict(w=6.4, d=4.6, h=2.0, bays=3, wains=.7, open=['g', 's', 'g'], rh=1.9)),
 'art': dict(w=10, d=6.4, h=3.0, bays=5, wains=.9, mat='plaster', low='plaster', open=['s', 's', 'd', 's', 's'], rh=3.3, gable=.5, sidewin=1),
 'custom': dict(w=8.6, d=6, h=2.8, bays=4, wains=2.0, mat='plaster', low='planks', open=['s', 'd', 's', 'g'], rh=3.6, gable=.42, sidewin=1),
 'design': dict(w=9, d=6.2, h=2.8, bays=5, wains=1.0, mat='plaster', low='red', open=['s', 'g', 'd', 'g', 's'], floors=2, sidewin=1,
            up=dict(w=7, d=4.8, h=2.05, bays=4, wains=.7, open=['g', 's', 's', 'g'], rh=2.0)),
}
def frame(H):
    """position and yaw of a house: its front (-y) looks at the path, turned a little toward the visitor"""
    x = px(H['y']) + H['side'] * H['off']; yaw = -H['side'] * (math.pi / 2 - H['turn'])
    return x, H['y'], base(H['y']) + .05, yaw
def clear(x, y, r=1.0):
    if abs(x - px(y)) < 2.6 + r: return False
    return all(math.hypot(x - frame(H)[0], y - H['y']) > 7.4 + r for H in HOUSES) and not (abs(x - px(94)) < 7 and 86 < y < 104)
