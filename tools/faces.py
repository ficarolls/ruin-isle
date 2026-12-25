"""Builds public/faces.glb: faces that act for Tavi (public/hero.glb) and the Keeper (public/keeper.glb).

Runs inside Blender 5.1, without a window:

  blender -b --factory-startup --python-exit-code 1 -P tools/faces.py -- HERO.glb KEEPER.glb public/faces.glb

HERO.glb and KEEPER.glb are public/hero.glb and public/keeper.glb decoded from Meshopt first:
  npx @gltf-transform/cli@4.5.1 copy public/hero.glb hero-plain.glb

The heroes' Tripo faces are painted into their skin. Each face here is one small mesh laid on the head's own surface,
a hair's breadth over it, in the model's space at rest; the game hangs it on the head bone:
- two eye patches (`_part` 1): the white of the eye; the iris, pupil and light are drawn by the game's shader from the
  patch's UV (metres from the eye's centre), so the look can slide without leaving the eye;
- upper and lower lids in the skin's own colour with a dark lash line, which close and narrow the eyes;
- brows as real shapes in the hair's colour (`_part` 3: the game may draw Tavi's over his fringe);
- the mouth (`_part` 2): rows between the upper and the lower lip; its UV runs across (-1..1) and down (0 upper lip,
  1 lower lip), so the game draws the dark inside, the upper teeth and the tongue.
- creases as thin lines of darker skin: the Keeper's crow's feet and the folds beside his mouth, and the wrinkles at the
  side of the nose that only `sneer` opens; a shade under the brow ridge.
Morph targets, 16 a face: blink_L, blink_R, squint, wide, brow_up, brow_down, brow_sad, brow_angry, smile, frown, jaw,
mouth_wide, mouth_round, mouth_press, sneer, chin. A morph moves the face's parts only, never the head.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MORPHS = ['blink_L', 'blink_R', 'squint', 'wide', 'brow_up', 'brow_down', 'brow_sad', 'brow_angry', 'smile', 'frown',
          'jaw', 'mouth_wide', 'mouth_round', 'mouth_press', 'sneer', 'chin']

# Per hero, in metres of the model at rest (1 m tall: the game scales it). The face looks down +X, up is +Z, the
# hero's left is +Y. `mid` is the face's middle line (y); each feature is at a height z.
HEROES = {
    'tavi': dict(
        mid=-.0003, eye=dict(z=.840, apart=.033, w=.027, up=.017, down=.013, tilt=.0012, rest=.70, lower=.60,
                             lash=(.0016, .0030), lower_line=.0002),
        brow=dict(z=.8715, inner=.0105, length=.031, thick=(.0080, .0046), arch=.0038),
        mouth=dict(z=.7885, w=.0165, open=.0175, smile=.0050, lip=.0016),
        creases=[
            # Wrinkles beside the nose: only anger and disgust (sneer) open them.
            dict(points=[(.0085, .8105), (.0100, .8060), (.0118, .8020)], width=.0007, rest=0, sneer=1, tone=.80),
            dict(points=[(.0070, .8150), (.0092, .8120)], width=.0005, rest=0, sneer=1, tone=.82),
        ],
        hair=(.38, .19, .10), skin_ref=(.0, .815), lash=(.10, .055, .045)),
    'keeper': dict(
        mid=.0010, eye=dict(z=.8995, apart=.0160, w=.0189, up=.0084, down=.0065, tilt=-.0008, rest=.74, lower=.70,
                            lash=(.0011, .0021), lower_line=.0006, ridge=.80),
        brow=dict(z=.9125, inner=.0050, length=.0215, thick=(.0064, .0046), arch=.0012),
        # His painted brow arched higher than the new one at its outer end: that much more is filled (y from the middle,
        # z, half width, half height), or a violet patch stays behind the modelled brow's end.
        old_brow=(.0245, .9245, .0115, .0090),
        # Its strokes are cut a few millimetres into his brow: texels that deep under the head's envelope are still skin.
        deep=.012,
        mouth=dict(z=.8655, w=.0092, open=.0095, smile=.0028, lip=.0011),
        creases=[
            # Crow's feet at the outer corner of each eye: two light lines, deeper when he smiles or squints.
            dict(points=[(.0262, .9010), (.0290, .9030), (.0312, .9055)], width=.0005, rest=.7, smile=1, squint=1, tone=.80),
            dict(points=[(.0262, .8975), (.0292, .8962), (.0315, .8945)], width=.0005, rest=.7, smile=1, squint=1, tone=.80),
            # The folds from the nose's wing to beside the mouth.
            dict(points=[(.0085, .8790), (.0108, .8740), (.0122, .8685), (.0126, .8630)], width=.0007, rest=.85, smile=1.2,
                 sneer=1.2, tone=.80),
            # Wrinkles beside the nose, opened by anger and disgust.
            dict(points=[(.0055, .8830), (.0068, .8800), (.0080, .8775)], width=.0005, rest=0, sneer=1, tone=.80),
        ],
        hair=(.50, .47, .44), skin_ref=(.0, .885), lash=(.16, .09, .07)),
}
LAYER = dict(eye=.0011, mouth=.0011, lid=.0019, lash=.0021, brow=.0022)


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    body = max((o for o in bpy.data.objects if o.type == 'MESH' and o.parent is rig), key=lambda o: len(o.data.vertices))
    me = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.transform(body.matrix_world)
    verts = [v.co.copy() for v in me.vertices]
    polys = [list(p.vertices) for p in me.polygons]
    uvs = me.uv_layers.active.data
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    pixels = np.array(image.pixels[:]).reshape(h, w, 4)[:, :, :3]
    corners = [[uvs[p.loop_start + k].uv.copy() for k in range(len(p.vertices))] for p in me.polygons]
    # The body's bounds in glTF space (+Y up): the game finds how the packed body file is scaled from them.
    gl = [(v.x, v.z, -v.y) for v in verts]
    bounds = [[min(p[k] for p in gl) for k in range(3)], [max(p[k] for p in gl) for k in range(3)]]
    return BVHTree.FromPolygons(verts, polys), verts, polys, corners, pixels, bounds


class Head:
    """The head's surface: where a point of the face plane (y, z) lands, its normal and the skin's colour there."""

    def __init__(self, path):
        self.bvh, self.verts, self.polys, self.corners, self.pixels, self.bounds = load(path)

    def colour(self, face, point):
        from mathutils.geometry import barycentric_transform
        poly, corners = self.polys[face], self.corners[face]
        a, b, c = (self.verts[k] for k in poly[:3])
        w = barycentric_transform(point, a, b, c, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
        uv = corners[0] * w.x + corners[1] * w.y + corners[2] * w.z
        h, wd = self.pixels.shape[:2]
        return self.pixels[min(h - 1, max(0, int(uv.y * h))), min(wd - 1, max(0, int(uv.x * wd)))]

    def land(self, y, z):
        """The skin under (y, z), seen from the front: a lock of hair hanging in front of the skin is passed."""
        start = Vector((1, y, z))
        hit = self.bvh.ray_cast(start, Vector((-1, 0, 0)))
        if hit[0] is None:
            return None
        behind = self.bvh.ray_cast(hit[0] - Vector((.0005, 0, 0)), Vector((-1, 0, 0)))
        if behind[0] is not None and hit[0].x - behind[0].x < .03:
            # Two surfaces close together: a strand in front of the forehead, or the inside of a thin shell.
            inner = self.bvh.ray_cast(behind[0] - Vector((.0005, 0, 0)), Vector((-1, 0, 0)))
            if inner[0] is not None and behind[0].x - inner[0].x < .03:
                hit = inner
        p, n, face, _ = hit
        if n.x < 0:
            n = -n
        return p, n.normalized(), face


def blur(field, cells):
    """A separable Gaussian blur of a 2-D field; NaN cells borrow from their neighbours."""
    r = int(cells * 3)
    k = np.exp(-.5 * (np.arange(-r, r + 1) / cells) ** 2)
    k /= k.sum()
    filled = np.where(np.isnan(field), np.nanmean(field), field)
    filled = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 0, filled)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 1, filled)


class Envelope:
    """A smooth skin a little over the face: the face's parts lie on it, so their layers never cross the lumps of the
    model's own skin. Depth x over a grid of (y, z), blurred, and never under the true skin."""
    STEP = .0005

    def __init__(self, head, y0, y1, z0, z1):
        self.y0, self.z0 = y0, z0
        ys, zs = np.arange(y0, y1, self.STEP), np.arange(z0, z1, self.STEP)
        depth = np.full((len(zs), len(ys)), np.nan)
        for j, z in enumerate(zs):
            for i, y in enumerate(ys):
                hit = head.land(float(y), float(z))
                if hit is not None:
                    depth[j, i] = hit[0].x
        hole = np.isnan(depth)
        true = np.where(hole, np.nanmin(depth), depth)
        smooth = true
        for cells in (5, 3, 2):
            smooth = np.maximum(true, blur(smooth, cells))
        self.depth = blur(smooth, 1.5)

    def at(self, y, z):
        """The envelope's point and normal at (y, z), bilinear."""
        fy, fz = (y - self.y0) / self.STEP, (z - self.z0) / self.STEP
        h, w = self.depth.shape
        i, j = min(w - 2, max(0, int(fy))), min(h - 2, max(0, int(fz)))
        ty, tz = min(1, max(0, fy - i)), min(1, max(0, fz - j))
        d = self.depth
        x = (d[j, i] * (1 - ty) + d[j, i + 1] * ty) * (1 - tz) + (d[j + 1, i] * (1 - ty) + d[j + 1, i + 1] * ty) * tz
        dy = ((d[j, i + 1] - d[j, i]) * (1 - tz) + (d[j + 1, i + 1] - d[j + 1, i]) * tz) / self.STEP
        dz = ((d[j + 1, i] - d[j, i]) * (1 - ty) + (d[j + 1, i + 1] - d[j, i + 1]) * ty) / self.STEP
        return Vector((x, y, z)), Vector((1, -dy, -dz)).normalized()


def linear(c):
    """sRGB to the linear light glTF's COLOR_0 holds."""
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)


def smooth_step(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def eye_parts(e, side, state):
    """One eye: its white patch, upper lid, upper lash line, lower lid and lower line, as lists of points.
    Each point: (along, up, layer, colour-kind, part, uv). `along` grows outward from the nose."""
    w, up, down, tilt = e['w'], e['up'], e['down'], e['tilt']
    blink = state.get('blink_' + ('L' if side > 0 else 'R'), 0)
    squint, wide, smile = state.get('squint', 0), state.get('wide', 0), state.get('smile', 0)
    upper = lambda a: up * (max(0, 1 - (a / (w / 2)) ** 2)) ** .55 + tilt * a / (w / 2)
    lower = lambda a: -down * (max(0, 1 - (a / (w / 2)) ** 2)) ** .65 + tilt * a / (w / 2) * .6
    # The white: its centre and three rings of 28 points, fine enough to lie on the curve of the face.
    white = [(0, 0, 'eye', 'white', 1, (0, 0))]
    for ring in (.4, .75, 1):
        for k in range(28):
            t = math.tau * k / 28
            a = w / 2 * math.copysign(abs(math.cos(t)) ** .85, math.cos(t))
            b = upper(a) * 1.06 if math.sin(t) > 0 else lower(a) * 1.04
            b = b * abs(math.sin(t)) ** .2 + tilt * a / (w / 2) * (1 - abs(math.sin(t)) ** .2) * .8
            white.append((a * ring, b * ring, 'eye', 'white', 1, (a * ring, b * ring)))
    # The upper lid's edge: at rest it hides the top of the white; wide lifts it, a blink brings it to the lower edge.
    cols = 13
    span = [-w / 2 * 1.12 + w * 1.12 * k / (cols - 1) for k in range(cols)]

    def lid_edge(a):
        rest = lower(a) + (upper(a) - lower(a)) * e['rest']
        open_ = rest + (upper(a) * 1.04 - rest) * wide
        shut = lower(a) * .82 + (upper(a) - lower(a)) * .04
        squeezed = open_ + (shut - open_) * min(1, squint * .45)
        return squeezed + (shut - squeezed) * blink

    def lower_edge(a):
        rest = lower(a) * e['lower']
        raised = lower(a) * .25 + upper(a) * .05
        return rest + (raised - rest) * min(1, squint * .9 + smile * .85)

    lid, lash, low, line = [], [], [], []
    lash_in, lash_out = e['lash']
    lid_rows = (0, .08, .2, .38, .62, 1)                   # dense at the edge, where the lid meets the eye
    for a in span:
        edge, top = lid_edge(a), upper(a) * 1.04 + up * .6
        top = max(top, edge + .001)
        # Under a heavy brow (the Keeper's `ridge`) the lid darkens toward its middle; its far row lies on the skin itself.
        shade = lambda r: 1 - (1 - e.get('ridge', 1)) * math.sin(math.pi * r) ** 1.4
        lid += [(a, edge - .0002 + (top - edge + .0002) * r, 'lid', f'skin:{shade(r):.3f}' if r < 1 else 'edge', 0, (0, 0))
                for r in lid_rows]
        u = (a + w / 2 * 1.12) / (w * 1.12)
        thick = (lash_in + (lash_out - lash_in) * u ** 1.4) * math.sin(math.pi * min(1, .12 + u * .88)) ** .35
        flick = .0018 * smooth_step(.80, 1, u)
        lash += [(a + flick * .6, edge - thick * .6 + flick, 'lash', 'lash', 0, (0, 0)),
                 (a + flick * .45, edge - thick * .05 + flick * .7, 'lash', 'lash', 0, (0, 0)),
                 (a + flick * .3, edge + thick * .45 + flick * .4, 'lash', 'lash', 0, (0, 0))]
        ledge, bottom = lower_edge(a), lower(a) * 1.05 - down * .7
        bottom = min(bottom, ledge - .001)
        # The lower lid in the face's own skin: sampled under the old painted eye it came out grey, a bag that made him old.
        low += [(a, ledge + .0002 + (bottom - ledge - .0002) * r, 'lid', 'skinref' if r < 1 else 'edge', 0, (0, 0)) for r in lid_rows]
        lt = e['lower_line'] * math.sin(math.pi * min(1, max(0, u)))
        line += [(a, ledge + lt * .3, 'lash', 'line', 0, (0, 0)), (a, ledge - lt, 'lash', 'line', 0, (0, 0))]
    return white, [(lid, cols, 6), (lash, cols, 3), (low, cols, 6), (line, cols, 2)]


def brow_part(b, side, state):
    """A brow: 15 columns from the inner end to the outer, three rows across; both ends taper round."""
    up, down, sad, angry = (state.get(k, 0) for k in ('brow_up', 'brow_down', 'brow_sad', 'brow_angry'))
    cols, points = 15, []
    for k in range(cols):
        u = k / (cols - 1)                                   # 0 at the inner end, 1 at the outer
        along = b['inner'] + b['length'] * u - (down * .0030 + angry * .0030 + sad * .0026) * (1 - u) ** 1.2
        z = b['arch'] * math.sin(math.pi * min(1, u * 1.1)) * (1 + up * .5 - down * .4)
        z += up * .0073 + down * -.0042 + sad * (.0080 * (1 - u) ** 1.4 - .0024 * u) + angry * (-.0072 * (1 - u) ** 1.1 - .0012 + .0018 * u)
        t = b['thick'][0] + (b['thick'][1] - b['thick'][0]) * u ** 1.3
        t *= (.35 + .65 * math.sin(math.pi / 2 * min(1, u / .18))) * (.25 + .75 * math.cos(math.pi / 2 * max(0, (u - .7) / .3)))
        points += [(along, z - t * .45, 'brow', 'hair0', 3, (0, 0)), (along, z + t * .05, 'brow', 'hair1', 3, (0, 0)),
                   (along, z + t * .55, 'brow', 'hair2', 3, (0, 0))]
    return points


def mouth_lines(m, state, a):
    """Where the mouth's upper and lower lip lines lie at `a` (-1..1 across): x, top, bottom."""
    smile, frown, jaw, wide, rnd, press, sneer, chin = (state.get(k, 0) for k in
        ('smile', 'frown', 'jaw', 'mouth_wide', 'mouth_round', 'mouth_press', 'sneer', 'chin'))
    half = m['w'] * (1 + .50 * wide + .28 * smile - .45 * rnd - .10 * press + .12 * sneer)
    bulge = max(0, 1 - a * a)
    corner = (m['smile'] * 1.3 * smile - m['smile'] * 1.2 * frown - m['smile'] * .5 * chin) * a * a
    top = corner + .0005 * bulge * (1 - press) + rnd * m['open'] * .22 * bulge ** .5
    top += sneer * m['open'] * .30 * bulge ** .4 * (.4 + .6 * abs(a))      # the upper lip lifts off the teeth
    drop = (m['open'] * jaw + m['open'] * .30 * wide + m['open'] * .62 * rnd) * bulge ** (.55 if rnd else .7)
    line = .0011 * (1 - .55 * press) * (.35 + .65 * bulge ** .3)
    bottom = top - line - drop + frown * .0014 * bulge + chin * .0012 * bulge
    x = a * half * (1 - .25 * rnd * (1 - bulge))
    return x, top, bottom


def mouth_part(m, state):
    cols, rows, points = 15, 5, []
    for k in range(cols):
        a = -1 + 2 * k / (cols - 1)
        x, top, bottom = mouth_lines(m, state, a)
        for r in range(rows):
            t = r / (rows - 1)
            points.append((x, top + (bottom - top) * t, 'mouth', 'mouth', 2, (a, t)))
    return points


def lip_part(m, state):
    """The lips round the mouth: a soft upper lip with its bow, a shade under the lower lip, shadows at the corners."""
    chin = state.get('chin', 0)
    upper, lower, corners = [], [], []
    for k in range(13):
        a = -1.06 + 2.12 * k / 12
        x, top, bottom = mouth_lines(m, state, max(-1, min(1, a)))
        bow = m['lip'] * (.55 + .45 * math.cos(math.pi * min(1, abs(a) / .5)) ** 2 * (1 - .35 * math.exp(-(a / .12) ** 2)))
        bow *= max(0, 1 - a * a) ** .5
        upper += [(x, top + .0002, 'lash', 'lip0', 0, (0, 0)), (x, top + .0002 + bow, 'lash', 'lip1', 0, (0, 0))]
        t = .0013 * max(0, 1 - a * a) ** .8 * (1 + .6 * chin)
        lower += [(x * .8, bottom - .0010 - t * .2, 'lash', 'shade', 0, (0, 0)), (x * .8, bottom - .0010 - t * 1.6, 'lash', 'edge', 0, (0, 0))]
    for side in (1, -1):
        x, top, bottom = mouth_lines(m, state, side)
        mid = (top + bottom) / 2
        for k in range(5):
            u = k / 4
            w = .0007 * math.sin(math.pi * min(1, .15 + u * .85))
            px = x + side * u * .0024
            corners += [(px, mid - u * .0010 + w, 'lash', 'corner', 0, (0, 0)), (px, mid - u * .0010 - w, 'lash', 'corner', 0, (0, 0))]
    return upper, lower, corners


def crease_part(c, side, state, mid):
    """A crease: a thin line of darker skin along a few points, as deep as its rest and the morphs that open it say."""
    depth = c.get('rest', 0) + sum(c.get(k, 0) * state.get(k, 0) for k in ('smile', 'squint', 'sneer', 'frown', 'chin'))
    pts, out = c['points'], []
    n = 9
    for k in range(n):
        u = k / (n - 1)
        f = u * (len(pts) - 1)
        i = min(len(pts) - 2, int(f))
        t = f - i
        y = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t
        z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t
        dy, dz = pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]
        length = math.hypot(dy, dz) or 1
        ny, nz = -dz / length, dy / length
        w = c['width'] * min(1.6, depth) * math.sin(math.pi * u) ** .7 / 2
        tone = f"crease:{c['tone']:.3f}"
        out += [(y + ny * w, z + nz * w, 'lash', tone, 0, (0, 0)), (y - ny * w, z - nz * w, 'lash', tone, 0, (0, 0))]
    return [(side * y, z, layer, kind, part, uv) for y, z, layer, kind, part, uv in out]


def strips(base, cols):
    """Quads of a strip laid out as pairs (edge, far edge) per column."""
    faces = []
    for k in range(cols - 1):
        i = base + 2 * k
        faces.append((i, i + 2, i + 3, i + 1))
    return faces


def grid(base, cols, rows):
    faces = []
    for k in range(cols - 1):
        for r in range(rows - 1):
            i = base + k * rows + r
            faces.append((i, i + rows, i + rows + 1, i + 1))
    return faces


def build(name, path, cfg):
    head = Head(path)
    e, b, m = cfg['eye'], cfg['brow'], cfg['mouth']
    reach = e['apart'] + e['w'] * 1.5
    envelope = Envelope(head, cfg['mid'] - reach, cfg['mid'] + reach, m['z'] - .02, b['z'] + .016)
    skin_hit = head.land(*cfg['skin_ref'])
    skin = tuple(head.colour(skin_hit[2], skin_hit[0]))

    def layout(state):
        """Every point of the face in one fixed order, and the faces that join them."""
        pts, faces = [], []

        def add(points, maker, side=None, at=(0, 0)):
            base = len(pts)
            for along, up, layer, kind, part, uv in points:
                y = cfg['mid'] + (side * along if side is not None else along) + at[0]
                pts.append((y, at[1] + up, layer, kind, part, (uv[0] * (side or 1), uv[1])))
            faces.extend(maker(base))

        e = cfg['eye']
        for side in (1, -1):
            white, rest = eye_parts(e, side, state)
            def rings(b):
                faces = [(b, b + 1 + k, b + 1 + (k + 1) % 28) for k in range(28)]
                for r in range(2):
                    i0, i1 = b + 1 + 28 * r, b + 1 + 28 * (r + 1)
                    faces += [(i0 + k, i1 + k, i1 + (k + 1) % 28, i0 + (k + 1) % 28) for k in range(28)]
                return faces
            add(white, rings, side, (side * e['apart'], e['z']))
            for strip, cols, rows in rest:
                add(strip, lambda b, c=cols, r=rows: grid(b, c, r), side, (side * e['apart'], e['z']))
        b = cfg['brow']
        for side in (1, -1):
            add(brow_part(b, side, state), lambda base: grid(base, 15, 3), side, (0, b['z']))
        add(mouth_part(cfg['mouth'], state), lambda base: grid(base, 15, 5), None, (0, cfg['mouth']['z']))
        upper, lower, corners = lip_part(cfg['mouth'], state)
        add(upper, lambda base: grid(base, 13, 2), None, (0, cfg['mouth']['z']))
        add(lower, lambda base: grid(base, 13, 2), None, (0, cfg['mouth']['z']))
        add(corners, lambda base: grid(base, 5, 2) + grid(base + 10, 5, 2), None, (0, cfg['mouth']['z']))
        for c in cfg.get('creases', []):
            for side in (1, -1):
                add(crease_part(c, side, state, cfg['mid']), lambda base: grid(base, 9, 2), None, (0, 0))
        return pts, faces

    # The eyes stand `apart` from the middle: shift each eye's points outward after the layout.
    def place(state):
        pts, faces = layout(state)
        out, normals, colours, parts, uvs = [], [], [], [], []
        for i, (y, z, layer, kind, part, uv) in enumerate(pts):
            hit = head.land(y, z)
            face = hit[2] if hit else None
            if kind in ('edge',) or kind.startswith('crease'):
                # The far row of a lid and the creases lie on the skin itself: no step where they meet it.
                if hit is not None:
                    p, n = hit[0], hit[1]
                else:
                    p, n = envelope.at(y, z)
                out.append(p + n * (.0004 if kind == 'edge' else .0007))
            else:
                p, n = envelope.at(y, z)
                out.append(p + n * LAYER[layer])
            normals.append(n)
            under = head.colour(face, hit[0]) if face is not None else skin
            under = under if sum(under) > .55 * sum(skin) else skin   # an old painted feature: the skin, not its paint
            if kind == 'skinref':
                c = skin
            elif kind == 'skin' or kind == 'edge':
                c = under
            elif kind.startswith('skin:') or kind.startswith('crease:'):
                c = tuple(v * float(kind.split(':')[1]) for v in under)
            elif kind.startswith('hair'):
                # Darker where the brow meets the lid, lighter along its top: hair, not a sticker.
                c = tuple(v * (.62, 1, 1.15)[int(kind[-1])] for v in cfg['hair'])
            elif kind == 'lash':
                c = cfg['lash']
            elif kind == 'line':
                c = tuple(v * .86 for v in under)
            elif kind == 'shade':
                c = tuple(v * .84 for v in under)
            elif kind == 'corner':
                c = tuple(v * .66 for v in under)
            elif kind == 'lip0':
                c = tuple(v * k for v, k in zip(under, (.86, .70, .68)))   # the lip's edge, rosy and a little dark
            elif kind == 'lip1':
                c = under
            else:
                c = (1, 1, 1)
            colours.append(linear(c) if kind != 'eye' and kind != 'mouth' else tuple(c))
            parts.append(part)
            uvs.append(uv)
        return out, normals, colours, parts, uvs, faces

    base = place({})
    # Every face looks out of the head (+X), so the game may draw one side only and light it as the skin.
    pts = base[0]
    fixed = []
    for f in base[5]:
        a, b, c = (pts[i] for i in f[:3])
        fixed.append(tuple(reversed(f)) if (b - a).cross(c - a).x < 0 else f)
    base = base[:5] + (fixed,)
    data = dict(zip(('points', 'normals', 'colours', 'parts', 'uvs', 'faces'), base))
    data['keys'] = {m: place({m: 1})[0] for m in MORPHS}
    data['bounds'] = head.bounds
    print(name, 'points', len(data['points']), 'faces', len(data['faces']))
    return data


def make(name, data):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in data['points']], [], data['faces'])
    mesh.update()
    colour = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(data['colours']):
        colour.data[i].color = (*c, 1)
    part = mesh.attributes.new('_part', 'FLOAT', 'POINT')
    for i, p in enumerate(data['parts']):
        part.data[i].value = p
    uv = mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices):
            uv.data[li].uv = data['uvs'][vi]
    mesh.normals_split_custom_set_from_vertices([tuple(n) for n in data['normals']])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj['body_min'], obj['body_max'] = data['bounds']
    obj.shape_key_add(name='Basis')
    for m in MORPHS:
        key = obj.shape_key_add(name=m)
        for i, p in enumerate(data['keys'][m]):
            key.data[i].co = p
    return obj


def mask(name, path, out):
    """Where each texel of the face's skin lies on the face (y, z), and which lie under the painted eyes, brows and mouth
    that the new face covers: tools/skin.py repaints those from the skin round them, on the face, not in the texture
    (Tripo cuts a face into many islands of the texture)."""
    cfg, head = HEROES[name], Head(path)
    h, w = head.pixels.shape[:2]
    e, b, m = cfg['eye'], cfg['brow'], cfg['mouth']
    # Ellipses round the painted features: (y, z, half width, half height).
    regions = []
    for side in (1, -1):
        regions.append((cfg['mid'] + side * (e['apart'] + e['w'] * .08), e['z'] + (e['up'] - e['down']) * .45, e['w'] * 1.02, (e['up'] + e['down']) * 1.05))
        regions.append((cfg['mid'] + side * (b['inner'] + b['length'] / 2), b['z'] + .001, b['length'] * .72, .0085))
        if 'old_brow' in cfg:
            oy, oz, ow, oh = cfg['old_brow']
            regions.append((cfg['mid'] + side * oy, oz, ow, oh))
    regions.append((cfg['mid'], m['z'] - .001, m['w'] * 1.7, .0065))
    y0, y1 = cfg['mid'] - .07, cfg['mid'] + .07
    z0, z1 = m['z'] - .035, b['z'] + .03
    tx, ty, fy, fz, inside = [], [], [], [], []
    seen = np.zeros((h, w), bool)
    for poly, corners in zip(head.polys, head.corners):
        pts = [head.verts[k] for k in poly]
        if len(pts) < 3:
            continue
        normal = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        if normal.x <= 0 or not any(y0 < p.y < y1 and z0 < p.z < z1 for p in pts):
            continue
        for tri in ((0, k, k + 1) for k in range(1, len(pts) - 1)):
            P = [pts[i] for i in tri]
            U = [(corners[i].x * w, corners[i].y * h) for i in tri]
            xs, ys = [u[0] for u in U], [u[1] for u in U]
            det = (U[1][1] - U[2][1]) * (U[0][0] - U[2][0]) + (U[2][0] - U[1][0]) * (U[0][1] - U[2][1])
            if abs(det) < 1e-9:
                continue
            for py in range(max(0, int(min(ys)) - 1), min(h, int(max(ys)) + 2)):
                for px in range(max(0, int(min(xs)) - 1), min(w, int(max(xs)) + 2)):
                    cx, cy = px + .5, py + .5
                    l0 = ((U[1][1] - U[2][1]) * (cx - U[2][0]) + (U[2][0] - U[1][0]) * (cy - U[2][1])) / det
                    l1 = ((U[2][1] - U[0][1]) * (cx - U[2][0]) + (U[0][0] - U[2][0]) * (cy - U[2][1])) / det
                    l2 = 1 - l0 - l1
                    if min(l0, l1, l2) < -.02 or seen[py, px]:
                        continue
                    seen[py, px] = True
                    p = P[0] * l0 + P[1] * l1 + P[2] * l2
                    # A strand of hair in front of the face is no skin to repaint.
                    hit = head.land(p.y, p.z)
                    if hit is None or abs(hit[0].x - p.x) > cfg.get('deep', .002):
                        continue
                    tx.append(px)
                    ty.append(h - 1 - py)          # Blender's rows run up: the picture's run down
                    fy.append(p.y)
                    fz.append(p.z)
                    inside.append(any(((p.y - ry) / rw) ** 2 + ((p.z - rz) / rh) ** 2 < 1 for ry, rz, rw, rh in regions))
    # Where the face blushes: the cheeks below the eyes and the tip of the nose.
    blush = [(cfg['mid'] + side * e['apart'] * 1.15, e['z'] - (e['down'] + .018), .022, .55) for side in (1, -1)]
    blush.append((cfg['mid'], e['z'] - .03, .009, .35))
    np.savez(out, tx=np.array(tx), ty=np.array(ty), fy=np.array(fy), fz=np.array(fz), inside=np.array(inside), size=np.array([w, h]),
             blush=np.array(blush))
    print(name, 'face texels', len(tx), 'to repaint', int(np.sum(inside)))


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    if args[0] == 'mask':
        mask(args[1], args[2], args[3])
        sys.exit(0)
    hero_path, keeper_path, out = args[:3]
    made = {name: build(name + '_face', path, HEROES[name]) for name, path in (('tavi', hero_path), ('keeper', keeper_path))}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name, data in made.items():
        make(name + '_face', data)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_normals=True, export_texcoords=True,
                              export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_attributes=True, export_morph=True, export_morph_normal=False, export_animations=False, export_extras=True)
