"""What the Hearth's villagers share in Blender 5.1, on top of castkit's Figure: at most 40 bones, and eyes of their
own that blink, glance and look at the hero.

A villager's tool calls, inside its Figure's prepare:

  slim(fig)                     # ring and pinky join the middle finger; third joints and leaf ends go
  eyes(fig, iris=(...))         # two eye domes on LeftEye / RightEye, one pair of lids on Lids

then poses with fig.key(..., gaze=(left, up), blink=0..1) once wrap(fig) has run.

The eyes: each is a small dome over the scan's own eye (found by rays from the front onto its pupil and white), its
white, iris, pupil and shine painted into a free square of the texture. A dome turns about its own centre on its bone,
so the painted iris moves across it: a glance, or a look at the hero (the game may turn the two bones itself). Both
lids are one shell each on a sphere a little larger than its eye, round the same line through both eye centres, on one
bone `Lids`: at rest they lie folded up under the brow, a skin rim with a dark lash line over the eye's top; turned
down about that line they close.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from castkit import M

KEEP_FINGERS = ('Thumb', 'Index', 'Middle')


def slim(fig):
    """At most 40 bones: the ring and pinky fingers' weights go to the middle finger, every third finger joint's to the
    second, and those bones go with the leaf ends (HeadTop_End, Toe_End, the fourth joints)."""
    body, rig = fig.body, fig.rig
    into = {}
    for b in rig.data.bones:
        n = b.name[len(M):] if b.name.startswith(M) else b.name
        if n.endswith('_End') or n.endswith('4'):
            into[b.name] = b.parent.name if b.parent else None
            continue
        for side in ('Left', 'Right'):
            for finger in ('Ring', 'Pinky', *KEEP_FINGERS):
                for i in (1, 2, 3):
                    if n == f'{side}Hand{finger}{i}':
                        keep = finger if finger in KEEP_FINGERS else 'Middle'
                        target = f'{M}{side}Hand{keep}{min(i, 2)}'
                        if target != b.name:
                            into[b.name] = target
    groups = {g.name: g for g in body.vertex_groups}
    for name, target in into.items():
        if name not in groups:
            continue
        g = groups[name]
        t = groups.get(target) or body.vertex_groups.new(name=target)
        groups[target] = t
        for v in body.data.vertices:
            for e in v.groups:
                if e.group == g.index and e.weight > 0:
                    t.add([v.index], e.weight, 'ADD')
        body.vertex_groups.remove(g)
        groups.pop(name)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name in into:
        eb = rig.data.edit_bones.get(name)
        if eb:
            rig.data.edit_bones.remove(eb)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('BONES', len(rig.data.bones), 'after slimming')


def used_texels(body, w, h, grow=6):
    mask = np.zeros((h, w), bool)
    uv = body.data.uv_layers.active.data
    for poly in body.data.polygons:
        pts = np.array([uv[i].uv for i in poly.loop_indices]) * (w, h)
        x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - grow, 0)
        x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + grow, (w - 1, h - 1))
        if x1 >= x0 and y1 >= y0:
            mask[y0:y1 + 1, x0:x1 + 1] = True
    return mask


def free_squares(body, image, size, count):
    """count squares of size texels that no triangle's box touches, apart from each other by a square."""
    w, h = image.size
    taken = used_texels(body, w, h)
    found = []
    for y in range(0, h - size, 16):
        for x in range(0, w - size, 16):
            if not taken[y:y + size, x:x + size].any() and all(abs(y - a) >= size or abs(x - b) >= size for a, b in found):
                found.append((y, x))
                if len(found) == count:
                    return found
    raise SystemExit(f'only {len(found)} free squares of {size} texels for the eyes')


def eyes(fig, iris=(.30, .19, .12), white=(.95, .93, .89), lash=(.10, .07, .07), lids_open=104, low=.80, share=.47, tall=.96, hint=None):
    """Eye domes and lids over the scan's eyes; see the module's notes. lids_open: how far the lids fold up at rest
    (degrees); low: the share of the figure's height under which no eye is looked for; share: the eye's width in the
    gap between the pupils; tall: its height in its width; hint: ((y, z), (y, z)), each eye's middle, for a face where hair or a hood come close."""
    body = fig.body
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    uvs = body.data.uv_layers.active.data

    def colour(hit):
        poly = body.data.polygons[hit[2]]
        u = np.mean([uvs[li].uv for li in poly.loop_indices], 0)
        return px[int(u[1] % 1 * (h - 1)), int(u[0] % 1 * (w - 1)), :3]

    zs = [v.co.z for v in body.data.vertices]
    top = max(zs)
    dark, bright = [], []
    for z in np.arange(low * top, top, .0015):
        for y in np.arange(-.08, .08, .0015):
            hit = tree.ray_cast(Vector((2, y, z)), Vector((-1, 0, 0)), 4)
            if hit[0]:
                c = colour(hit)
                if c.max() < .22:
                    dark.append(np.array(hit[0]))
                elif c.min() > .78 and c.max() - c.min() < .12:
                    bright.append(np.array(hit[0]))
    dark, bright = np.array(dark), np.array(bright)
    # Each eye from its pupil: the dark hits on each side (near hint, when a figure gives one: a dark lock of hair or
    # a hood's shadow beside the eye must not pull it away), their median, then the cluster round it. The dome is as
    # wide as share of the gap between the pupils: the folk's eyes are big.
    centre = []
    for k, side in enumerate((1, -1)):
        if hint:                                         # the eye's middle, measured on the figure's face map
            hit = tree.ray_cast(Vector((2, hint[k][0], hint[k][1])), Vector((-1, 0, 0)), 4)[0]
            centre.append(np.array(hit))
            continue
        d = dark[dark[:, 1] * side > .006]
        c = np.median(d, 0)
        for _ in range(2):
            d = d[np.linalg.norm(d - c, axis=1) < .02]
            c = np.median(d, 0)
        centre.append(c)
    gap = abs(centre[0][1] - centre[1][1])
    ew, eh = gap * share, gap * share * tall
    print('EYES at', [np.round(c, 4).tolist() for c in centre], 'gap', round(gap, 4), 'eye', round(ew, 4), 'x', round(eh, 4))
    # One line through both eye centres (same depth and height) for the lids to turn about.
    cx, cz = float(np.mean([c[0] for c in centre])), float(np.mean([c[2] for c in centre]))
    ys = [float(c[1]) for c in centre]
    theta = math.radians(52)                             # the dome's angular radius
    R = (ew / 2) / math.sin(theta)
    depth = R * math.cos(theta) + .0025                  # its rim sunk a little into the face
    pivots = [Vector((cx - depth, y, cz)) for y in ys]
    squash = eh / ew                                     # the dome is an ellipsoid: lower than it is wide

    # Paint: an eye square per side (white, iris, pupil, shine, lash arc), and a skin and a lash patch for the lids.
    for size in (160, 128, 96):
        try:
            (ey, ex), (sy, sx) = free_squares(body, image, size, 2)
            break
        except SystemExit:
            continue
    else:
        raise SystemExit('no room in the texture for the eyes')
    skin_hit = tree.ray_cast(Vector((2, 0, cz + eh * .2)), Vector((-1, 0, 0)), 4)
    skin = colour(skin_hit).copy()
    gy, gx = np.mgrid[0:size, 0:size]
    r = np.hypot(gx - size / 2 + .5, gy - size / 2 + .5) / (size / 2)
    eye_px = np.empty((size, size, 3), np.float32)
    eye_px[:] = white
    ir = .62 * math.sin(theta)                           # iris radius, in the square's half size
    eye_px[r < ir] = iris
    eye_px[r < ir * .78] = np.array(iris) * .72
    eye_px[r < ir * .48] = (.04, .03, .03)
    shine = np.hypot(gx - size / 2 - size * .1, gy - size / 2 - size * .11) / (size / 2)
    eye_px[shine < .09] = (1, 1, 1)
    px[ey:ey + size, ex:ex + size, :3] = eye_px
    px[sy:sy + size // 2, sx:sx + size, :3] = skin
    px[sy + size // 2:sy + size, sx:sx + size, :3] = lash
    image.pixels[:] = px.ravel()
    image.update()
    eye_uv = lambda du, dv: ((ex + size / 2 + du * size / 2 * .98) / w, (ey + size / 2 + dv * size / 2 * .98) / h)
    skin_uv = ((sx + size / 2) / w, (sy + size / 4) / h)
    lash_uv = ((sx + size / 2) / w, (sy + size * 3 / 4) / h)

    # Bones: LeftEye, RightEye at the pivots, Lids between them, all children of the head.
    rig = fig.rig
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    head = rig.data.edit_bones[M + 'Head']
    inv = rig.matrix_world.inverted()
    for name, p in ((M + 'LeftEye', pivots[0]), (M + 'RightEye', pivots[1]), (M + 'Lids', (pivots[0] + pivots[1]) / 2)):
        b = rig.data.edit_bones.new(name)
        b.head, b.tail = inv @ p, inv @ (p + Vector((R, 0, 0)))
        b.parent, b.use_deform = head, True
    bpy.ops.object.mode_set(mode='OBJECT')
    for name in (M + 'LeftEye', M + 'RightEye', M + 'Lids'):
        if name not in body.vertex_groups:
            body.vertex_groups.new(name=name)
    fig.eye_r, fig.lids_open = R, lids_open
    fig.eye_at, fig.eye_gap = [Vector(c) for c in centre], gap

    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.active
    gi = {g.name: g.index for g in body.vertex_groups}

    def sphere(p, rad, az, el, rot=0.0):
        """A point on the sphere round p: az across (to +y), el up, both radians; then turned up by rot about y."""
        d = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el) * squash))
        d = Matrix.Rotation(-rot, 3, 'Y') @ d
        return p + d * rad

    def faces(rows, closed, uvs_of, group):
        vs = [[bm.verts.new(q) for q in row] for row in rows]
        for row in vs:
            for v in row:
                v[deform][gi[group]] = 1.0
        n = len(vs[0])
        made = []
        for a, b in zip(vs, vs[1:]):
            for i in range(n if closed else n - 1):
                j = (i + 1) % n
                made.append(bm.faces.new((a[i], b[i], b[j], a[j])))
        for f in made:
            for loop in f.loops:
                loop[uv].uv = uvs_of(loop.vert)
        return vs

    for p, group in zip(pivots, (M + 'LeftEye', M + 'RightEye')):
        # The dome: rings round its apex out to the angular radius; uv by its footprint seen from the front.
        rows = []
        for t in np.linspace(.15, 1, 5):
            rows.append([p + Vector((R * math.cos(t * theta), R * math.sin(t * theta) * math.cos(a), R * math.sin(t * theta) * math.sin(a) * squash))
                         for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)])
        dome_uv = lambda v, p=p: eye_uv((v.co.y - p.y) / R, (v.co.z - p.z) / (R * squash))
        vs = faces(rows, True, dome_uv, group)
        apex = bm.verts.new(p + Vector((R, 0, 0)))
        apex[deform][gi[group]] = 1.0
        for i in range(14):
            f = bm.faces.new((apex, vs[0][i], vs[0][(i + 1) % 14]))
            for loop in f.loops:
                loop[uv].uv = dome_uv(loop.vert)
        # The lid: a shell on a sphere 1.07 times the eye's, closed over it, then folded up by lids_open.
        lr, edge = R * 1.07, math.radians(lids_open)
        rows = []
        for el in np.linspace(-theta - .1, theta + .35, 7):
            rows.append([sphere(p, lr, az, el, edge) for az in np.linspace(-theta - .12, theta + .12, 9)])
        vs = faces(rows, False, lambda v: skin_uv, M + 'Lids')
        for row in vs[:1]:                               # its lower edge: a dark lash line
            for v in row:
                for f in v.link_faces:
                    for loop in f.loops:
                        if loop.vert is v:
                            loop[uv].uv = lash_uv
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(body.data)
    bm.free()


def wrap(fig):
    """fig.key takes gaze=(left, up) degrees for both eyes and blink=0 (open) .. 1 (shut)."""
    plain = fig.key

    def key(frame, gaze=(0, 0), blink=0.0, **pose):
        plain(frame, **pose)
        for side in ('LeftEye', 'RightEye'):
            fig.turn(side, 'z', gaze[0])
            fig.turn(side, 'y', -gaze[1])
            fig.pose[M + side].keyframe_insert('rotation_quaternion', frame=frame)
        fig.turn('Lids', 'y', fig.lids_open * blink)
        fig.pose[M + 'Lids'].keyframe_insert('rotation_quaternion', frame=frame)
    fig.key = key


def tint(fig, weight, colour, strength=1.0):
    """Blends colour into the texture under every face, by weight(face centre, face's bone weights) from 0 to 1: a cold
    flush on a nose, cheeks and fingers. Texels are found per face by its uv triangle (a little grown)."""
    body = fig.body
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    uv = body.data.uv_layers.active.data
    names = {g.index: g.name for g in body.vertex_groups}
    col = np.array(colour, np.float32)
    done = 0
    for poly in body.data.polygons:
        groups = {}
        for vi in poly.vertices:
            for e in body.data.vertices[vi].groups:
                groups[names[e.group]] = groups.get(names[e.group], 0) + e.weight / len(poly.vertices)
        k = weight(poly.center, groups) * strength
        if k <= 0:
            continue
        pts = np.array([uv[i].uv for i in poly.loop_indices]) * (w, h)
        x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 1, (w - 1, h - 1))
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        inside = np.ones(gx.shape, bool)
        a, b, c = pts[0], pts[1], pts[2]
        sign = 1 if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0 else -1
        for p, q in ((a, b), (b, c), (c, a)):
            inside &= sign * ((q[0] - p[0]) * (gy - p[1]) - (q[1] - p[1]) * (gx - p[0])) >= -1.5 * np.hypot(q[0] - p[0], q[1] - p[1])
        block = px[y0:y1 + 1, x0:x1 + 1, :3]
        block[inside] = block[inside] * (1 - k) + (block[inside] * col) * k
        done += 1
    image.pixels[:] = px.ravel()
    image.update()
    print('TINT on', done, 'faces')


def lift(fig, test, gain):
    """Lightens texels that test(rgb array) picks, by gain (a coat a step lighter, so it holds in the night)."""
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    pick = test(rgb)
    rgb[pick] = np.clip(rgb[pick] * gain, 0, 1)
    image.pixels[:] = px.ravel()
    image.update()
    print('LIFT', int(pick.sum()), 'texels')
