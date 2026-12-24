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
- brows as real shapes in the hair's colour;
- the mouth (`_part` 2): rows between the upper and the lower lip; its UV runs across (-1..1) and down (0 upper lip,
  1 lower lip), so the game draws the dark inside, the upper teeth and the tongue.
Morph targets, at most 14 a face: blink_L, blink_R, squint, wide, brow_up, brow_down, brow_sad, brow_angry, smile,
frown, jaw, mouth_wide, mouth_round, mouth_press. A morph moves the face's parts only, never the head.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MORPHS = ['blink_L', 'blink_R', 'squint', 'wide', 'brow_up', 'brow_down', 'brow_sad', 'brow_angry', 'smile', 'frown',
          'jaw', 'mouth_wide', 'mouth_round', 'mouth_press']

# Per hero, in metres of the model at rest (1 m tall: the game scales it). The face looks down +X, up is +Z, the
# hero's left is +Y. `mid` is the face's middle line (y); each feature is at a height z.
HEROES = {
    'tavi': dict(
        mid=-.003, eye=dict(z=.840, apart=.033, w=.027, up=.017, down=.013, tilt=.0012, rest=.80, lower=.90,
                            lash=(.0016, .0030), lower_line=.0005),
        brow=dict(z=.8715, inner=.0105, length=.031, thick=(.0080, .0046), arch=.0038),
        mouth=dict(z=.788, w=.0145, open=.0170, smile=.0050),
        hair=(.38, .19, .10), skin_ref=(.0, .815), lash=(.10, .055, .045)),
    'keeper': dict(
        mid=.0018, eye=dict(z=.8995, apart=.0158, w=.0140, up=.0062, down=.0048, tilt=-.0008, rest=.62, lower=.74,
                            lash=(.0009, .0017), lower_line=.0007),
        brow=dict(z=.9105, inner=.0050, length=.0195, thick=(.0058, .0042), arch=.0010),
        mouth=dict(z=.8655, w=.0084, open=.0085, smile=.0026),
        hair=(.66, .61, .56), skin_ref=(.0, .885), lash=(.16, .09, .07)),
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
        squeezed = open_ + (shut - open_) * min(1, squint * .35)
        return squeezed + (shut - squeezed) * blink

    def lower_edge(a):
        rest = lower(a) * e['lower']
        raised = lower(a) * .25 + upper(a) * .05
        return rest + (raised - rest) * min(1, squint * .9 + smile * .45)

    lid, lash, low, line = [], [], [], []
    lash_in, lash_out = e['lash']
    lid_rows = (0, .08, .2, .38, .62, 1)                   # dense at the edge, where the lid meets the eye
    for a in span:
        edge, top = lid_edge(a), upper(a) * 1.04 + up * .6
        top = max(top, edge + .001)
        lid += [(a, edge - .0002 + (top - edge + .0002) * r, 'lid', 'skin', 0, (0, 0)) for r in lid_rows]
        u = (a + w / 2 * 1.12) / (w * 1.12)
        thick = (lash_in + (lash_out - lash_in) * u ** 1.4) * math.sin(math.pi * min(1, .12 + u * .88)) ** .35
        flick = .0018 * smooth_step(.80, 1, u)
        lash += [(a + flick * .6, edge - thick * .6 + flick, 'lash', 'lash', 0, (0, 0)),
                 (a + flick * .45, edge - thick * .05 + flick * .7, 'lash', 'lash', 0, (0, 0)),
                 (a + flick * .3, edge + thick * .45 + flick * .4, 'lash', 'lash', 0, (0, 0))]
        ledge, bottom = lower_edge(a), lower(a) * 1.05 - down * .7
        bottom = min(bottom, ledge - .001)
        low += [(a, ledge + .0002 + (bottom - ledge - .0002) * r, 'lid', 'skin', 0, (0, 0)) for r in lid_rows[:5] + (1,)]
        lt = e['lower_line'] * math.sin(math.pi * min(1, max(0, u)))
        line += [(a, ledge + lt * .3, 'lash', 'line', 0, (0, 0)), (a, ledge - lt, 'lash', 'line', 0, (0, 0))]
    return white, [(lid, cols, 6), (lash, cols, 3), (low, cols, 6), (line, cols, 2)]


def brow_part(b, side, state):
    """A brow: 15 columns from the inner end to the outer, three rows across; both ends taper round."""
    up, down, sad, angry = (state.get(k, 0) for k in ('brow_up', 'brow_down', 'brow_sad', 'brow_angry'))
    cols, points = 15, []
    for k in range(cols):
        u = k / (cols - 1)                                   # 0 at the inner end, 1 at the outer
        along = b['inner'] + b['length'] * u - (down * .0025 + angry * .0022) * (1 - u)
        z = b['arch'] * math.sin(math.pi * min(1, u * 1.1)) * (1 + up * .5 - down * .4)
        z += up * .0055 + down * -.0030 + sad * (.0060 * (1 - u) ** 1.4 - .0018 * u) + angry * (-.0050 * (1 - u) ** 1.2 + .0016 * u)
        t = b['thick'][0] + (b['thick'][1] - b['thick'][0]) * u ** 1.3
        t *= (.35 + .65 * math.sin(math.pi / 2 * min(1, u / .18))) * (.25 + .75 * math.cos(math.pi / 2 * max(0, (u - .7) / .3)))
        points += [(along, z - t * .45, 'brow', 'hair0', 0, (0, 0)), (along, z + t * .05, 'brow', 'hair1', 0, (0, 0)),
                   (along, z + t * .55, 'brow', 'hair2', 0, (0, 0))]
    return points


def mouth_part(m, state):
    smile, frown, jaw, wide, rnd, press = (state.get(k, 0) for k in ('smile', 'frown', 'jaw', 'mouth_wide', 'mouth_round', 'mouth_press'))
    cols, rows, points = 15, 5, []
    half = m['w'] * (1 + .45 * wide + .25 * smile - .45 * rnd - .10 * press)
    for k in range(cols):
        a = -1 + 2 * k / (cols - 1)
        bulge = max(0, 1 - a * a)
        corner = (m['smile'] * smile - m['smile'] * .9 * frown) * a * a
        top = corner + .0005 * bulge * (1 - press) + rnd * m['open'] * .22 * bulge ** .5
        drop = (m['open'] * jaw + m['open'] * .28 * wide + m['open'] * .62 * rnd) * bulge ** (.55 if rnd else .7)
        line = .0011 * (1 - .55 * press) * (.35 + .65 * bulge ** .3)
        bottom = top - line - drop + frown * .0012 * bulge
        x = a * half * (1 - .25 * rnd * (1 - bulge))
        for r in range(rows):
            t = r / (rows - 1)
            points.append((x, top + (bottom - top) * t, 'mouth', 'mouth', 2, (a, t)))
    return points


def lip_part(m, state):
    """A soft shade under the lower lip, which follows the mouth as it opens."""
    smile, frown, jaw, wide, rnd = (state.get(k, 0) for k in ('smile', 'frown', 'jaw', 'mouth_wide', 'mouth_round'))
    points, half = [], m['w'] * .75 * (1 + .35 * wide - .3 * rnd)
    for k in range(11):
        a = -1 + 2 * k / 10
        bulge = max(0, 1 - a * a)
        drop = (m['open'] * jaw + m['open'] * .28 * wide + m['open'] * .62 * rnd) * bulge ** .7
        y = (m['smile'] * smile - m['smile'] * .9 * frown) * a * a * .6 - .0016 - drop
        t = .0012 * bulge ** .8
        points += [(a * half, y - t * .2, 'lash', 'shade', 0, (0, 0)), (a * half, y - t * 1.6, 'lash', 'shade', 0, (0, 0))]
    return points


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
        add(lip_part(cfg['mouth'], state), lambda base: grid(base, 11, 2), None, (0, cfg['mouth']['z']))
        return pts, faces

    # The eyes stand `apart` from the middle: shift each eye's points outward after the layout.
    def place(state):
        pts, faces = layout(state)
        out, normals, colours, parts, uvs = [], [], [], [], []
        for i, (y, z, layer, kind, part, uv) in enumerate(pts):
            hit = head.land(y, z)
            face = hit[2] if hit else None
            p, n = envelope.at(y, z)
            out.append(p + n * LAYER[layer])
            normals.append(n)
            if kind == 'skin':
                c = head.colour(face, hit[0]) if face is not None else skin
                c = c if sum(c) > .55 * sum(skin) else skin   # the old painted eye under a lid: the skin, not its paint
            elif kind.startswith('hair'):
                # Darker where the brow meets the lid, lighter along its top: hair, not a sticker.
                c = tuple(v * (.62, 1, 1.15)[int(kind[-1])] for v in cfg['hair'])
            elif kind in ('lash', 'line'):
                c = cfg['lash'] if kind == 'lash' else tuple(v * .78 for v in skin)
            elif kind == 'shade':
                c = tuple(v * .84 for v in (head.colour(face, hit[0]) if face is not None else skin))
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
    """Marks, in the skin texture, the painted eyes, brows and mouth the new face covers: tools/skin.py paints them out."""
    cfg, head = HEROES[name], Head(path)
    from mathutils.geometry import barycentric_transform
    h, w = head.pixels.shape[:2]
    marks = np.zeros((h, w), np.uint8)
    e, b, m = cfg['eye'], cfg['brow'], cfg['mouth']
    regions = []
    for side in (1, -1):
        y = cfg['mid'] + side * e['apart']
        regions.append((y - e['w'] * .85, y + e['w'] * .85, e['z'] - e['down'] * 1.9, e['z'] + e['up'] * 1.7))
        y0, y1 = cfg['mid'] + side * (b['inner'] - .004), cfg['mid'] + side * (b['inner'] + b['length'] + .005)
        regions.append((min(y0, y1), max(y0, y1), b['z'] - .007, b['z'] + .009))
    regions.append((cfg['mid'] - m['w'] * 1.6, cfg['mid'] + m['w'] * 1.6, m['z'] - .006, m['z'] + .004))
    for y0, y1, z0, z1 in regions:
        for yi in np.arange(y0, y1, .0004):
            for zi in np.arange(z0, z1, .0004):
                hit = head.land(float(yi), float(zi))
                if hit is None:
                    continue
                p, n, face = hit
                poly, corners = head.polys[face], head.corners[face]
                a_, b_, c_ = (head.verts[k] for k in poly[:3])
                bw = barycentric_transform(p, a_, b_, c_, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
                uv = corners[0] * bw.x + corners[1] * bw.y + corners[2] * bw.z
                marks[min(h - 1, max(0, int(uv.y * h))), min(w - 1, max(0, int(uv.x * w)))] = 255
    # Blender's image rows run up from the bottom: the PNG's run down.
    import struct, zlib
    rows = b''.join(b'\x00' + marks[h - 1 - r].tobytes() for r in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 0, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')
    open(out, 'wb').write(png)
    print(name, 'marked', int((marks > 0).sum()), 'texels')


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
