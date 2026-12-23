"""The Fire Crag's rock as a height over the plane (numpy only, so tools/crag.py and quick looks share it).

The crag of out/crag-path.png lies in the sea like a sleeping animal: three long backs one behind the other, each a
crest that rises along its length with broad flanks of 25-40 degrees toward the meadow's path and a steep face to the
sea; the peak (52 m) on the hindmost, the green shoulder in front running down into the meadow, the cleft mass with
the fall. The smooth backs are then broken into broad facets: the plane is cut into cells of about 7 m and in each cell
the rock is the plane that touches it at the cell's middle; neighbouring planes are blended over 1.2 m, so edges are
round and every stone has light, half light and shadow under a low sun.

Coordinates: u to the right of the path's view, v away from it (metres); `world(u, v)` gives the game's x, z.
"""
import numpy as np

# The path's view: right and away, on the game's plane (x east, z south).
RIGHT, DEPTH = np.array([.9, -.43]), np.array([-.43, -.9])
RIGHT, DEPTH = RIGHT / np.linalg.norm(RIGHT), DEPTH / np.linalg.norm(DEPTH)
BOWL = np.array([-45.6, -35.9])
BOWL_UV = np.array([12.0, 9.0])
C = BOWL - BOWL_UV[0] * RIGHT - BOWL_UV[1] * DEPTH


def world(u, v):
    return C[0] + u * RIGHT[0] + v * DEPTH[0], C[1] + u * RIGHT[1] + v * DEPTH[1]


def view(x, z):
    d = np.stack([np.asarray(x) - C[0], np.asarray(z) - C[1]], -1)
    return d @ RIGHT, d @ DEPTH


def curve(points, u):
    """A smooth profile through (u, value) points (monotone cubic), flat beyond its ends."""
    p = np.array(points, dtype=float)
    return np.interp(u, p[:, 0], p[:, 1]) * 0 + _pchip(p[:, 0], p[:, 1], np.clip(u, p[0, 0], p[-1, 0]))


def _pchip(xs, ys, x):
    h = np.diff(xs)
    d = np.diff(ys) / h
    m = np.zeros_like(ys)
    for k in range(1, len(xs) - 1):
        if d[k - 1] * d[k] > 0:
            w1, w2 = 2 * h[k] + h[k - 1], h[k] + 2 * h[k - 1]
            m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k])
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    t = (x - xs[i]) / h[i]
    t2, t3 = t * t, t * t * t
    return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1]
            + (t3 - t2) * h[i] * m[i + 1])


# The tiers of the crag, as the picture stacks them: each a broad green back (a plane, a little tilted) over steep
# rounded faces. (name, u, v, half length along u, half depth along v, top at its middle, rise per metre to the right,
# rise per metre away, steepness of its faces in rise per metre, roundness of its edge in metres.)
TIERS = [
    ('shoulder', 24, -15, 22, 9, 9.5, -.24, .05, 1.1, 4),
    ('lower', -10, -10, 17, 8, 20, .08, .1, 2.2, 2.5),
    ('left', -40, -2, 17, 12, 36, .12, .12, 2.6, 2.5),
    ('west', -63, 5, 14, 10, 22, .35, .1, 2.2, 2.5),
    ('mid', -6, 4, 13, 8, 31, .15, .1, 2.4, 2),
    ('peak', -10, 17, 15, 10, 50, .12, .05, 2.6, 2.5),
    ('tongue', 13, 9, 10, 7.5, 46, 0, 0, 2.8, 1.5),
    ('cleft', 6, -4, 6, 5, 27, .1, .15, 3, 1.5),
]
FLOOR = -8.0


def tier_height(t, u, v):
    name, cu, cv, a, b, top, gu, gv, steep, round_ = t
    du, dv = (u - cu) / a, (v - cv) / b
    # A rounded box's outside distance in metres (superellipse of power 4).
    r = (np.abs(du) ** 4 + np.abs(dv) ** 4) ** .25
    out = np.maximum(r - 1, 0) * min(a, b)
    plane = top + gu * (u - cu) + gv * (v - cv)
    soft = np.where(out < round_, out * out / (2 * round_), out - round_ / 2)
    return plane - steep * soft * 2


def smax(a, b, k=2.5):
    h = np.clip(.5 + .5 * (a - b) / k, 0, 1)
    return a * h + b * (1 - h) + k * h * (1 - h)


def smooth_height(u, v):
    h = np.full(np.shape(u), FLOOR)
    for t in TIERS:
        h = smax(h, tier_height(t, u, v), 1.5)
    return np.maximum(h, FLOOR)


def facets(u, v, cell=8.0, blend=.9, seed=7):
    """The smooth rock broken into broad planes: each cell's tangent plane, blended softly at the cells' borders."""
    rng = np.random.default_rng(seed)
    u0, u1, v0, v1 = np.min(u) - cell, np.max(u) + cell, np.min(v) - cell, np.max(v) + cell
    gu, gv = np.meshgrid(np.arange(u0, u1, cell), np.arange(v0, v1, cell))
    cu = (gu + rng.uniform(.15, .85, gu.shape) * cell).ravel()
    cv = (gv + rng.uniform(.15, .85, gv.shape) * cell).ravel()
    e = .5
    ch = smooth_height(cu, cv)
    du = (smooth_height(cu + e, cv) - smooth_height(cu - e, cv)) / (2 * e)
    dvv = (smooth_height(cu, cv + e) - smooth_height(cu, cv - e)) / (2 * e)
    pu, pv = np.ravel(u), np.ravel(v)
    # The nearest few cells of each point and their planes.
    d2 = (pu[:, None] - cu[None, :]) ** 2 + (pv[:, None] - cv[None, :]) ** 2
    near = np.argsort(d2, axis=1)[:, :4]
    dist = np.sqrt(np.take_along_axis(d2, near, 1))
    planes = ch[near] + du[near] * (pu[:, None] - cu[near]) + dvv[near] * (pv[:, None] - cv[near])
    w = np.exp(-(dist - dist[:, :1]) / blend * 2.2)
    flat = (planes * w).sum(1) / w.sum(1)
    # Facets only where there is rock; the sea floor stays the floor, and the smooth form keeps its crests.
    smooth = smooth_height(pu, pv)
    out = np.where(smooth > FLOOR + .5, np.minimum(flat, smooth + 2.0), smooth)
    return out.reshape(np.shape(u))
