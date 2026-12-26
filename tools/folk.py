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


def eyes(fig, lash=(.10, .07, .07), lids_open=110, low=.80, share=.47, tall=.96, hint=None):
    """Lids over the scan's own eyes; see the module's notes. lids_open: how far the lids fold up at rest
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
    # One line through both eye centres (same depth and height) for the lids to turn about. Each lid lies on a
    # sphere round a point behind its eye, just outside the scan's eye: closed it covers the eye, folded up it hides
    # inside the brow.
    cx, cz = float(np.mean([c[0] for c in centre])), float(np.mean([c[2] for c in centre]))
    ys = [float(c[1]) for c in centre]
    depth = ew * .9
    lr = depth + .003
    theta = math.asin(min(.95, (ew / 2 + .002) / lr))  # the lid's half width, as an angle
    pivots = [Vector((cx - depth, y, cz)) for y in ys]
    squash = eh / ew

    # Paint: a skin and a lash patch for the lids, in a free square of the texture.
    for size in (128, 96, 64):
        try:
            ((sy, sx),) = free_squares(body, image, size, 1)
            break
        except SystemExit:
            continue
    else:
        raise SystemExit('no room in the texture for the lids')
    skin_hit = tree.ray_cast(Vector((2, float(np.mean(ys)), cz + eh * .9)), Vector((-1, 0, 0)), 4)
    skin = colour(skin_hit).copy()
    px[sy:sy + size // 2, sx:sx + size, :3] = skin
    px[sy + size // 2:sy + size, sx:sx + size, :3] = lash
    image.pixels[:] = px.ravel()
    image.update()
    skin_uv = ((sx + size / 2) / w, (sy + size / 4) / h)
    lash_uv = ((sx + size / 2) / w, (sy + size * 3 / 4) / h)

    rig = fig.rig
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    lids = rig.data.edit_bones.new(M + 'Lids')
    inv = rig.matrix_world.inverted()
    mid = (pivots[0] + pivots[1]) / 2
    lids.head, lids.tail = inv @ mid, inv @ (mid + Vector((lr, 0, 0)))
    lids.parent, lids.use_deform = rig.data.edit_bones[M + 'Head'], True
    bpy.ops.object.mode_set(mode='OBJECT')
    body.vertex_groups.new(name=M + 'Lids')
    fig.lids_open = lids_open
    fig.eye_at, fig.eye_gap = [Vector(c) for c in centre], gap

    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.active
    gi = {g.name: g.index for g in body.vertex_groups}
    fold = math.radians(lids_open)
    for p in pivots:
        rows = []
        for el in np.linspace(-theta - .12, theta + .4, 7):
            row = []
            for az in np.linspace(-theta - .1, theta + .1, 9):
                d = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el) * squash))
                row.append(p + (Matrix.Rotation(-fold, 3, 'Y') @ d) * lr)
            rows.append(row)
        vs = [[bm.verts.new(q) for q in row] for row in rows]
        for row in vs:
            for v in row:
                v[deform][gi[M + 'Lids']] = 1.0
        for i, (ra, rb) in enumerate(zip(vs, vs[1:])):
            for j in range(len(ra) - 1):
                f = bm.faces.new((ra[j], rb[j], rb[j + 1], ra[j + 1]))
                for loop in f.loops:
                    loop[uv].uv = lash_uv if loop.vert in vs[0] else skin_uv   # its lower edge: a dark lash line
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(body.data)
    bm.free()
    print('LIDS', round(lr, 4), 'deep', round(depth, 4), 'half', round(math.degrees(theta), 1))


def wrap(fig):
    """fig.key takes blink=0 (open) .. 1 (shut); glances come from the head (look, nod)."""
    plain = fig.key

    def key(frame, blink=0.0, **pose):
        plain(frame, **pose)
        fig.turn('Lids', 'y', fig.lids_open * blink)
        fig.pose[M + 'Lids'].keyframe_insert('rotation_quaternion', frame=frame)
    fig.key = key


def blink(at, seconds, pose):
    """Three keys for one blink of 0.12 s at share `at` of a clip `seconds` long."""
    half = .06 / seconds
    return [(at - half, pose), (at, {**pose, 'blink': 1}), (at + half, pose)]


def box_blur(rgb, r):
    """A box blur of r texels each way (twice, close to a gaussian)."""
    out = rgb
    for _ in range(2):
        for axis in (0, 1):
            pad = np.pad(out, [(r + 1, r) if a == axis else (0, 0) for a in range(2)] + [(0, 0)], mode='edge')
            c = np.cumsum(pad, axis=axis, dtype=np.float64)
            hi = np.take(c, range(2 * r + 1, c.shape[axis]), axis=axis)
            lo = np.take(c, range(0, c.shape[axis] - 2 * r - 1), axis=axis)
            out = ((hi - lo) / (2 * r + 1)).astype(np.float32)
    return out


def tint(fig, weight, colour, strength=1.0, blur=0):
    """Blends colour into the texture by weight(point, bone weights) from 0 to 1, found at each corner of each
    triangle and spread smoothly across it (no blotches from face to face): a cold flush on a nose and fingers."""
    body = fig.body
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    uv = body.data.uv_layers.active.data
    names = {g.index: g.name for g in body.vertex_groups}
    col = np.array(colour, np.float32)
    soft = box_blur(px[..., :3], blur) if blur else None   # blur: smooth the skin there instead of colouring it
    at = {}
    for v in body.data.vertices:
        at[v.index] = weight(body.matrix_world @ v.co, {names[e.group]: e.weight for e in v.groups}) * strength
    done = 0
    for poly in body.data.polygons:
        ks = np.array([at[i] for i in poly.vertices[:3]])
        if ks.max() <= 0 or len(poly.vertices) != 3:
            continue
        pts = np.array([uv[i].uv for i in poly.loop_indices]) * (w, h)
        x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 1, (w - 1, h - 1))
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        a, b, c = pts
        det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(det) < 1e-9:
            continue
        l1 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / det
        l2 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / det
        l3 = 1 - l1 - l2
        inside = (l1 > -.08) & (l2 > -.08) & (l3 > -.08)
        k = np.clip(l1 * ks[0] + l2 * ks[1] + l3 * ks[2], 0, 1)[..., None]
        block = px[y0:y1 + 1, x0:x1 + 1, :3]
        target = soft[y0:y1 + 1, x0:x1 + 1] if blur else block * col
        mixed = block * (1 - k) + target * k
        block[inside] = mixed[inside]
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


def reach(fig, side, wrist, elbow, aim, key='reach'):
    """One hand set by IK: its forearm reaches `wrist`, the elbow bends toward `elbow`, the hand points at `aim` (all
    points in the figure's frame). fig.key then takes `key`=0..1, how much the hand follows (keyed per pose)."""
    from mathutils import Vector
    marks = []
    for name, at in (('Wrist', wrist), ('Elbow', elbow), ('Aim', aim)):
        e = bpy.data.objects.new(f'{fig.rig.name}{side}{name}', None)
        fig.scene.collection.objects.link(e)
        e.location = Vector(at)
        marks.append(e)
    ik = fig.pose[f'{M}{side}ForeArm'].constraints.new('IK')
    ik.target, ik.pole_target, ik.chain_count, ik.pole_angle = marks[0], marks[1], 2, -1.5708
    point = fig.pose[f'{M}{side}Hand'].constraints.new('DAMPED_TRACK')
    point.target, point.track_axis = marks[2], 'TRACK_Y'
    plain = fig.key

    def keyed(frame, **pose):
        k = pose.pop(key, 0)
        plain(frame, **pose)
        for c in (ik, point):
            c.influence = k
            c.keyframe_insert('influence', frame=frame)
    fig.key = keyed
