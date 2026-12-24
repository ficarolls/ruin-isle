"""Builds public/watcher.glb: the Stone Watcher, guardian of the meadow, our own Tripo model with motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/watcher.py -- watcher-rigged.glb public/watcher.glb

- watcher-rigged.glb: the rigged Watcher from Tripo Studio (rigged model 01a29dcb-7f63-78f0-9e38-78d07364c6e5, made from
  our own four views of the accepted concept, Mixamo skeleton), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy watcher.meshopt.glb watcher-rigged.glb

What the file holds, for the game (src/view):
- One skinned body `WatcherBody`, one material, at most 15 000 triangles. Its right forearm and fist are made 1.4 times
  as big here, as in the concept: the mighty arm is his silhouette and tells which blow comes.
- Two vertex attributes the game lights (three.js lowercases them): `_eyes` (1 around the two eye sockets) and `_seams`
  (1 in the dark gaps between his stones: neck, shoulders, elbows, wrists, waist, knees). The texture is dark there, so a
  shader glows `smoothstep(dark) * _eyes` violet while he is sick and gold when he wakes, and `_seams` violet only while
  he is sick.
- A vertex attribute `_piece`: the four places that break away at the borders of his fight (1 the top of the dome,
  2 the left shoulder's blocks, 3 the whole left arm, 4 the right shoulder's blocks), each its own skin, with `_rest`,
  its rest-pose place: the game hides the skin above each place's cut (extras `pieces.cuts`, `pieces.wave`).
  `WatcherStumps`: closed flat-faced rocks under the places (`_piece` negative, one `_gold` seam each); `WatcherDome`:
  the top of the dome as one closed rock under the head bone, hidden. The extras' `pieces` name the places, the bone
  stones fly from, and which go at each border. `WATCHER_OUTLINE=out.npy` saves his filled outline whole and after each
  border, to check that he reads differently from afar.
- `WatcherColumn`: a broken column under the right hand bone, hidden by default. Its origin is the grip, +Y runs to the
  broken top along its shaft. It is made here and drawn with its own small stone material.
- The scene's extras `watcher` say, for each blow clip, where in the clip its parts fall as shares of its length: `hit`
  where the contact begins, `done` where it ends, `end` where the recovery ends; `hand` names the bone that lands it.
  `tall` is his height in metres in the game (the file is 1 tall, x ahead, y to his left, z up before export).

Every motion is posed here, in the figure's own frame (x ahead, y to its left, z up). The feet are held by IK, so they
stand where they are put; the result is baked to plain bone turns.
"""
import builtins
import json
import math
import os
import struct
import subprocess
import sys

import bmesh
import bpy
import mathutils
import numpy as np
from mathutils import Matrix, Quaternion, Vector

builtins.WATCHER = globals()     # a look script run after this one (WATCHER_LOOK=1) poses from here
SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
FPS, M = 30, 'mixamorig:'
TALL = 5.4                       # metres in the game: about three times the hero
TRIANGLES = 14300                # the limit is 15 000; the column takes the rest
COLUMN_TIP = .55                 # the column's far end above the grip, in model units
MIGHTY = 1.4                     # the right forearm and fist against the left
SIDES = ('Left', 'Right')
FINGERS = ('Index', 'Middle', 'Ring', 'Pinky')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
bpy.ops.import_scene.gltf(filepath=SOURCE)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o)
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
rig.name, body.name, body.data.name = 'Watcher', 'WatcherBody', 'WatcherBody'
bones, pose = rig.data.bones, rig.pose.bones


def head_of(name):
    return rig.matrix_world @ bones[M + name].head_local


def weights_of(v, names):
    groups = body.vertex_groups
    return sum(e.weight for e in v.groups if groups[e.group].name in names)


# ---------------------------------------------------------------- the mighty right arm
def mighty_arm():
    """The forearm grows round its own axis, the fist round its own middle; both by MIGHTY, blended by the skin's
    weights, so the elbow and wrist stay smooth. The fist's middle moves out and a little down, clear of the thigh."""
    elbow, wrist = head_of('RightForeArm'), head_of('RightHand')
    axis = (wrist - elbow).normalized()
    hand_names = {M + 'RightHand'} | {f'{M}RightHand{f}{i}' for f in (*FINGERS, 'Thumb') for i in (1, 2, 3, 4)}
    tips = [rig.matrix_world @ b.tail_local for b in bones if b.name in hand_names]
    fist = (wrist + sum(tips, Vector()) / len(tips)) / 2
    grow = MIGHTY - 1
    new_fist = fist + Vector((0, -.035, -.012))
    for v in body.data.vertices:
        p = body.matrix_world @ v.co
        fore, hand = weights_of(v, {M + 'RightForeArm'}), weights_of(v, hand_names)
        if fore + hand < .01:
            continue
        on = elbow + axis * (p - elbow).dot(axis)
        radial = (p - on) * grow
        along = axis * max(0, (p - elbow).dot(axis)) * .12           # a little longer too, never past the ground
        swell = (p - fist) * grow + (new_fist - fist)
        v.co = body.matrix_world.inverted() @ (p + fore * (radial + along) + hand * (swell + axis * (wrist - elbow).length * .12))
    # The bones follow: the hand's joints move with the fist they sit in.
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    edit = rig.data.edit_bones
    inv = rig.matrix_world.inverted()
    shift = axis * (wrist - elbow).length * .12
    for name in hand_names:
        if name not in edit:
            continue
        b = edit[name]
        for end in ('head', 'tail'):
            p = rig.matrix_world @ getattr(b, end)
            q = p + shift if name == M + 'RightHand' and end == 'head' else fist + (p - fist) * MIGHTY + (new_fist - fist) + shift
            setattr(b, end, inv @ q)
    edit[M + 'RightForeArm'].tail = edit[M + 'RightHand'].head
    bpy.ops.object.mode_set(mode='OBJECT')


mighty_arm()


# ---------------------------------------------------------------- fewer triangles
def thin():
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    now = sum(len(p.vertices) - 2 for p in body.data.polygons)
    mod = body.modifiers.new('Thin', 'DECIMATE')
    mod.decimate_type, mod.ratio, mod.use_collapse_triangulate = 'COLLAPSE', TRIANGLES / now, True
    bpy.ops.object.modifier_move_to_index(modifier='Thin', index=0)
    bpy.ops.object.modifier_apply(modifier='Thin')
    print('TRIANGLES', now, '->', sum(len(p.vertices) - 2 for p in body.data.polygons))


thin()


# ---------------------------------------------------------------- where he glows
def texture_colors():
    """The texture's colour (sRGB) under the middle of each face, and under each vertex, the mean of its corners."""
    image = next(n for n in body.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    uv = body.data.uv_layers.active.data
    look = lambda u: pixels[int(u.y % 1 * (h - 1)), int(u.x % 1 * (w - 1))]
    faces = np.array([look(sum((uv[i].uv for i in f.loop_indices), Vector((0, 0))) / f.loop_total) for f in body.data.polygons])
    total, count = np.zeros((len(body.data.vertices), 3)), np.zeros(len(body.data.vertices))
    for loop in body.data.loops:
        total[loop.vertex_index] += look(uv[loop.index].uv)
        count[loop.vertex_index] += 1
    return faces, total / np.maximum(count, 1)[:, None]


def glow_attributes():
    faces, colors = texture_colors()
    weigh = np.array([.3, .59, .11])
    # The sockets: slate-grey faces low on the face, a little blue, one cluster each side.
    eyes = []
    for side in (1, -1):
        found = [body.matrix_world @ f.center for f, c in zip(body.data.polygons, faces)
                 if c @ weigh < .5 and c[2] >= c[0] - .02 and (body.matrix_world @ f.center).z > .6 and (body.matrix_world @ f.center).x > .09
                 and (body.matrix_world @ f.center).y * side > .01]
        if found:
            eyes.append(sum(found, Vector()) / len(found))
    assert len(eyes) == 2, eyes
    print('EYES', [tuple(round(c, 3) for c in e) for e in eyes])
    luma, spread = colors @ weigh, colors.max(1) - colors.min(1)
    dark = (luma < .4) & (spread < .14)
    points = [body.matrix_world @ v.co for v in body.data.vertices]
    eye = body.data.attributes.new('_eyes', 'FLOAT', 'POINT')
    seam = body.data.attributes.new('_seams', 'FLOAT', 'POINT')
    joints = [head_of(n) for n in ('Neck', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand',
                                   'Spine1', 'LeftLeg', 'RightLeg', 'LeftUpLeg', 'RightUpLeg')]
    lit_eyes = lit_seams = 0
    for i, p in enumerate(points):
        e = float(p.x > .08 and any((p - c).length < .03 for c in eyes))   # the whole round window; the brows are not dark
        s = float(bool(dark[i]) and not e and min((p - j).length for j in joints) < .1)
        eye.data[i].value, seam.data[i].value = e, s
        lit_eyes += e
        lit_seams += s
    print('GLOW eyes', lit_eyes, 'seams', lit_seams, 'of', len(points))


glow_attributes()


# ---------------------------------------------------------------- the pieces that break away
# Four places of his stone break away at the borders of his fight (src/view/castfoes.js): the right shoulder's blocks
# and the top of his dome at the first, the left shoulder's blocks and the whole left arm's shell at the second.
# - The skin of each place is marked `_piece` = its number (its edge split from its neighbours) and carries `_rest`, its
#   rest-pose place: the game hides what lies above the place's cut plane (`cuts` in the extras, a plane in the rest
#   pose made a little wavy by CUT_WAVE), per fragment, along a clean line; no vertex moves. The arm's cut hides all of it.
# - Under each place sits a closed rock, `WatcherStumps` (one skinned mesh, each rock rigid on one bone, `_piece` the
#   place's number negative): a stump for the dome and for each shoulder, three rough blocks for the left arm (upper
#   arm, forearm, fist) that nearly touch. Each is a little larger than its hole at the rim, so no gap opens; it is shown
#   once its place has gone. `_gold` marks one thin seam on each, where two of its flat faces meet.
PIECES = {1: 'dome', 2: 'left shoulder', 3: 'left arm', 4: 'right shoulder'}
PIECE_BONES = {1: 'Head', 2: 'LeftArm', 3: 'LeftForeArm', 4: 'RightArm'}
BREAKS = [[4, 1], [3, 2]]                  # which pieces go at the first border and at the second
# Where each place breaks, in the body's frame (he looks down +X, his left is +Y): a point on the plane and its normal.
# The dome loses its top half, each shoulder goes down to a slope; the arm (3) goes whole.
PLANES = {1: ((0, 0, .79), (0, 0, 1)), 2: ((0, .15, .635), (0, .55, .835)), 4: ((0, -.15, .635), (0, -.55, .835))}
CUT_WAVE = .008                            # how far the cut line wanders off its plane (5 cm), as the game draws it
ZONE = .035                                # how far under its plane a place's skin reaches (more than the wave)
STUMP_BONES = {1: 'Head', 2: 'LeftShoulder', 4: 'RightShoulder'}
ARM = [('LeftArm', 'LeftForeArm'), ('LeftForeArm', 'LeftHand'), ('LeftHand', None)]   # the arm's three blocks
CORE_KEEP = .42                            # how much of the arm's girth its blocks keep


def plane_of(k):
    n = Vector(PLANES[k][1]).normalized()
    return n, Vector(PLANES[k][0]).dot(n)


def wave_cut(points, k):
    """How far rest-pose points lie above place k's cut, the wave as the game draws it (src/view/glows.js PIECE_CUT)."""
    if k not in PLANES:
        return np.full(len(points), 1.0)
    n, level = plane_of(k)
    wave = CUT_WAVE * (np.sin(points @ np.array([23., 17., 29.])) * .6 + np.sin(points @ np.array([-41., 37., 13.])) * .4)
    return points @ np.array(n) - level + wave


def make_pieces():
    head, la = head_of('Head'), head_of('LeftArm')
    arm_names = {M + 'LeftArm', M + 'LeftForeArm'} | {g.name for g in body.vertex_groups if g.name.startswith(M + 'LeftHand')}

    def piece_of(v):
        p = body.matrix_world @ v.co
        above = lambda k: p.dot(plane_of(k)[0]) > plane_of(k)[1] - ZONE
        if weights_of(v, {M + 'Head', M + 'HeadTop_End'}) > .3 and p.z > head.z and above(1):
            return 1
        for k, side, names in ((2, 1, {M + 'LeftShoulder', M + 'LeftArm'}), (4, -1, {M + 'RightShoulder', M + 'RightArm'})):
            if p.y * side > .05 and p.z > la.z - .09 and above(k) and (weights_of(v, names) > .3 or p.y * side > .15):
                return k
        if weights_of(v, arm_names) > .5:
            return 3
        return 0
    marks = [piece_of(v) for v in body.data.vertices]
    bm = bmesh.new()
    bm.from_mesh(body.data)
    kind = {}
    for f in bm.faces:
        ks = {marks[v.index] for v in f.verts}
        kind[f] = ks.pop() if len(ks) == 1 else 0
    # Each place its own skin: its edge split from what stays, so no triangle reaches across.
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({kind[f] for f in e.link_faces}) > 1])
    layer = bm.verts.layers.float.new('_piece')
    for f in bm.faces:
        if kind.get(f):
            for v in f.verts:
                v[layer] = kind[f]
    bm.to_mesh(body.data)
    bm.free()
    rest = body.data.attributes.new('_rest', 'FLOAT_VECTOR', 'POINT')
    for i, v in enumerate(body.data.vertices):
        rest.data[i].vector = body.matrix_world @ v.co
    body.data.update()
    for k in PIECES:
        print('PIECE', k, PIECES[k], sum(1 for m in marks if m == k), 'points')


make_pieces()


def hull(points):
    """The convex hull of 2D points, counter-clockwise (Andrew's monotone chain)."""
    pts = sorted(set((round(p[0], 6), round(p[1], 6)) for p in points))
    if len(pts) < 3:
        return pts
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) > 1 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) > 1 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def ring_of(points2d, count, rng, rough=.06):
    """`count` points round a hull, evenly by angle from its middle, each pushed in or out a little."""
    h = hull(points2d)
    c = np.mean(np.array(h), 0)
    ring = []
    for i in range(count):
        a = 2 * math.pi * i / count
        d = np.array([math.cos(a), math.sin(a)])
        best = 0
        for p, q in zip(h, h[1:] + h[:1]):           # the ray from the middle meets the hull's edges
            p, q = np.array(p) - c, np.array(q) - c
            e = q - p
            den = d[0] * e[1] - d[1] * e[0]
            if abs(den) < 1e-12:
                continue
            t = (p[0] * e[1] - p[1] * e[0]) / den
            s = (p[0] * d[1] - p[1] * d[0]) / den
            if t > 0 and -1e-9 <= s <= 1 + 1e-9:
                best = max(best, t)
        ring.append(c + d * best * (1 + rough * (rng.random() - .5)))
    return ring


def basis(n):
    u = (Vector((1, 0, 0)) if abs(n.x) < .9 else Vector((0, 1, 0))).cross(n).normalized()
    return u, n.cross(u)


def make_stumps():
    """The closed rocks under the places that break (see above): one skinned mesh, rigid on their bones, flat faces."""
    (stone, half), _ = stone_patches()
    rng = np.random.default_rng(11)
    bm = bmesh.new()
    piece, gold = bm.verts.layers.float.new('_piece'), bm.verts.layers.float.new('_gold')
    uv = bm.loops.layers.uv.new('UVMap')
    deform = bm.verts.layers.deform.verify()
    names = []

    def group(name):
        if name not in names:
            names.append(name)
        return names.index(name)
    world = body.matrix_world
    co = [world @ v.co for v in body.data.vertices]
    marks = [int(round(d.value)) for d in body.data.attributes['_piece'].data]

    def rock(k, bone, top, bottom, seam_at, lift=None, shoulder=None):
        """A closed rock between a top ring and a bottom ring (as many points each; `shoulder`, a ring between them,
        gives its rim a thick edge before it narrows), its top split along the chord
        from point 0 to point seam_at into two flat faces (the second raised by `lift` toward its rim), a thin gold
        strip along that chord."""
        g = group(M + bone)
        m = len(top)
        if lift:
            # The far half is raised a little toward its rim: two large flat faces meeting at the chord.
            a, b = top[0], top[seam_at]
            axis = (b - a).normalized()
            for i in range(1, seam_at):
                off = top[i] - a
                side = (off - axis * off.dot(axis)).length
                top[i] = top[i] + lift[0] * side * lift[1]
        verts = []
        rings = (top, shoulder, bottom) if shoulder else (top, bottom)
        for ring in rings:
            row = []
            for p in ring:
                v = bm.verts.new(p)
                v[piece], v[deform][g] = -k, 1.0
                row.append(v)
            verts.append(row)
        t, b = verts[0], verts[-1]
        faces = [bm.faces.new(t[:seam_at + 1]), bm.faces.new(t[seam_at:] + t[:1])]
        faces.append(bm.faces.new(list(reversed(b))))
        for hi, lo in zip(verts, verts[1:]):
            for i in range(m):
                faces.append(bm.faces.new((lo[i], lo[(i + 1) % m], hi[(i + 1) % m], hi[i])))
        # The seam: a thin strip just over the chord, glowing.
        a, c = top[0], top[seam_at]
        n = sum(((p - top[0]).cross(q - top[0]) for p, q in zip(top[1:], top[2:])), Vector()).normalized()
        if n.dot(sum(top, Vector()) / m - sum(bottom, Vector()) / m) < 0:
            n = -n                                   # the strip lies on the outside of the cap
        across = n.cross(c - a).normalized() * .0025
        strip = [bm.verts.new(p) for p in (a - across + n * .0015, c - across + n * .0015, c + across + n * .0015, a + across + n * .0015)]
        for v in strip:
            v[piece], v[gold], v[deform][g] = -k, 1.0, 1.0
        faces.append(bm.faces.new(strip))
        for f in faces:
            for loop in f.loops:
                p = loop.vert.co
                loop[uv].uv = (stone[0] + (p.x + p.y) * half * .8, stone[1] + p.z * half * .8)

    # A stump under each plane: its top the place's cross-section at the plane (a little larger), its bottom smaller, deep in him.
    for k in (1, 2, 4):
        n, level = plane_of(k)
        u, w = basis(n)
        cut = []
        for f in body.data.polygons:
            ids = list(f.vertices)
            if not all(marks[i] == k for i in ids):
                continue
            for i, j in zip(ids, ids[1:] + ids[:1]):
                hi, hj = co[i].dot(n) - level, co[j].dot(n) - level
                if hi * hj < 0:
                    p = co[i] + (co[j] - co[i]) * (hi / (hi - hj))
                    cut.append((p.dot(u), p.dot(w)))
        # And the skin's own points about the cut (at the edge of the place an edge may not cross it inside).
        cut += [(p.dot(u), p.dot(w)) for p, m in zip(co, marks) if m == k and abs(p.dot(n) - level) < .012]
        # Its top is the hull of the cut itself (no corner of the hole is cut off), a little larger, roughly outward.
        ring = [np.array(q) for q in hull(cut)]
        middle = np.mean(np.array(ring), 0)
        on = lambda q, s, depth: n * (level - depth) + u * (middle[0] + (q[0] - middle[0]) * s) + w * (middle[1] + (q[1] - middle[1]) * s)
        grow = [1.02 + .03 * rng.random() for q in ring]
        top = [on(q, g, -.002) for q, g in zip(ring, grow)]
        # Its rim is a thick edge: it goes down straight a little before it narrows into him.
        edge = [on(q, g - .01, .03) for q, g in zip(ring, grow)]
        depth = .09 if k == 1 else .07
        bottom = [on(q, .55 + .1 * rng.random(), depth * (.85 + .3 * rng.random())) for q in ring]
        rock(k, STUMP_BONES[k], top, bottom, len(top) // 2, lift=(n, .08), shoulder=edge)
        print('STUMP', k, 'across', round(max((a - b).length for a in top for b in top) * TALL, 2), 'm')
    # The arm: three blocks along its bones, each its girth's CORE_KEEP, nearly touching.
    local = rig.matrix_world
    for bone, nxt in ARM:
        a = local @ bones[M + bone].head_local
        b = local @ bones[M + nxt].head_local if nxt else a + (a - local @ bones[M + 'LeftForeArm'].head_local) * .6
        axis = (b - a).normalized()
        u, w = basis(axis)
        near = [p for p, m in zip(co, marks) if m == 3 and .15 < (p - a).dot(axis) / (b - a).length < .85]
        assert len(near) > 10, (bone, len(near))
        section = [((p - a).dot(u), (p - a).dot(w)) for p in near]
        ring = ring_of(section, 8, rng, .12)
        start, end = a + (b - a) * .04, a + (b - a) * .96
        top = [start + u * q[0] * CORE_KEEP + w * q[1] * CORE_KEEP for q in ring]
        bottom = [end + u * q[0] * CORE_KEEP * (.8 + .15 * rng.random()) + w * q[1] * CORE_KEEP * (.8 + .15 * rng.random()) for q in ring]
        rock(3, bone, list(reversed(top)), list(reversed(bottom)), 4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # A stump under the skin moves as the skin round it does (a shoulder's skin follows the arm as well as the
    # shoulder): each of its corners takes the weights of the nearest point of its place's skin, so no gap opens in any
    # pose. The arm's blocks stay rigid on their own bones.
    from mathutils.kdtree import KDTree
    groups = body.vertex_groups
    for k in (1, 2, 4):
        ids = [i for i, m in enumerate(marks) if m == k]
        tree = KDTree(len(ids))
        for j, i in enumerate(ids):
            tree.insert(co[i], j)
        tree.balance()
        for v in bm.verts:
            if int(round(v[piece])) != -k:
                continue
            _, j, _ = tree.find(v.co)
            src = body.data.vertices[ids[j]]
            v[deform].clear()
            for e in src.groups:
                if e.weight > .01:
                    v[deform][group(groups[e.group].name)] = e.weight
    mesh = bpy.data.meshes.new('WatcherStumps')
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = False
    mesh.materials.append(body.data.materials[0])
    stumps = bpy.data.objects.new('WatcherStumps', mesh)
    scene.collection.objects.link(stumps)
    for name in names:
        stumps.vertex_groups.new(name=name)
    stumps.parent = rig
    stumps.matrix_world = Matrix.Identity(4)
    stumps.modifiers.new('Armature', 'ARMATURE').object = rig
    for name in ('_eyes', '_seams'):
        mesh.attributes.new(name, 'FLOAT', 'POINT')
    rest = mesh.attributes.new('_rest', 'FLOAT_VECTOR', 'POINT')
    for i, v in enumerate(mesh.vertices):
        rest.data[i].vector = v.co
    print('STUMPS', len(mesh.polygons), 'faces')
    return stumps


def make_dome_rock():
    """The top of the dome as one closed rock, `WatcherDome` under the head bone, hidden: at the first border it falls
    from his head whole, moss and all, and lies by him. Its outside is the dome's skin above the cut, its underside the
    cut itself (marked as the dome's break, so it is drawn as one); its origin at its middle."""
    n, level = plane_of(1)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    layer = bm.verts.layers.float.get('_piece')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(int(round(v[layer])) != 1 for v in f.verts)], context='FACES')
    world = body.matrix_world
    for v in bm.verts:
        v.co = world @ v.co
    cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * level, plane_no=n, clear_inner=True)
    edges = [e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]
    filled = bmesh.ops.holes_fill(bm, edges=edges, sides=0)
    for f in filled['faces']:
        for v in f.verts:
            v[layer] = -1.0
    for v in bm.verts:
        if v[layer] > 0:
            v[layer] = 0.0
    deform = bm.verts.layers.deform.active
    if deform:
        bm.verts.layers.deform.remove(deform)
    middle = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    for v in bm.verts:
        v.co -= middle
    mesh = bpy.data.meshes.new('WatcherDome')
    bm.to_mesh(mesh)
    bm.free()
    for name in ('_rest',):
        if name in mesh.attributes:
            mesh.attributes.remove(mesh.attributes[name])
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.materials.clear()
    mesh.materials.append(body.data.materials[0])
    rock = bpy.data.objects.new('WatcherDome', mesh)
    scene.collection.objects.link(rock)
    rock.parent, rock.parent_type, rock.parent_bone = rig, 'BONE', M + 'Head'
    rock.matrix_world = Matrix.Translation(middle)
    print('DOME ROCK', len(mesh.polygons), 'faces')
    return rock


dome_rock = make_dome_rock()


def ruin_stone():
    """His stone is the pale cool stone of the ruins he was built from, not the warm pink Tripo gave it: every stone
    pixel keeps its light and shade and loses its colour. Moss, the banner, its gold, the nest and the eggs keep theirs."""
    image = next(n for n in body.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = pixels[..., :3]
    top, low = rgb.max(-1), rgb.min(-1)
    sat = (top - low) / np.maximum(top, 1e-4)
    luma = rgb @ np.array([.3, .59, .11], dtype=np.float32)
    warm = (rgb[..., 0] >= rgb[..., 1] - .02) & (rgb[..., 1] >= rgb[..., 2] - .04)
    k = warm * np.clip((.5 - sat) / .12, 0, 1) * np.clip((luma - .22) / .1, 0, 1)
    stone = (luma * 1.04)[..., None] * np.array([1.0, .975, .965], dtype=np.float32)
    rgb[:] = rgb * (1 - k[..., None]) + np.clip(stone, 0, 1) * k[..., None]
    image.pixels[:] = pixels.ravel()
    image.update()
    print('STONE', round(float(k.mean()), 3), 'of the texture')


ruin_stone()


# ---------------------------------------------------------------- the column he tears out
def stone_patches():
    """Two quiet places of the body's texture, plain stone and moss: the column's UVs point there, so it reads as his stone."""
    image = next(n for n in body.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    best = {}
    step, size = 32, 24
    for y in range(0, h - size, step):
        for x in range(0, w - size, step):
            patch = pixels[y:y + size, x:x + size]
            mean, spread = patch.mean((0, 1)), patch.std((0, 1)).sum()
            kind = 'stone' if mean.min() > .62 and mean.max() - mean.min() < .06 else 'moss' if mean[1] > mean[2] + .3 and mean[1] > mean[0] - .02 else None
            if kind and spread < best.get(kind, (9,))[0]:
                best[kind] = (spread, ((x + size / 2) / w, (y + size / 2) / h), size / w)
    print('PATCHES', {k: (round(v[0], 3), tuple(round(c, 3) for c in v[1])) for k, v in best.items()})
    return best['stone'][1:], best['moss'][1:]


def make_column():
    """A broken fluted column of the ruins: the grip at the origin, the shaft along +Y, at the far end a scroll capital
    (a round cushion, a square slab, a scroll on each side), at the near end a jagged break. Made in the hand's own
    frame and put in the fist. Its UVs point at a quiet patch of plain stone and of moss in the body's texture."""
    (stone, half), (moss, _) = stone_patches()
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    n, r, low, top = 20, .085, -.17, COLUMN_TIP - .03
    flutes = lambda k: 1 - .09 * (k % 2)

    def ring(y, radius, fluted=False, jag=0.0):
        return [bm.verts.new((math.cos(2 * math.pi * i / n) * radius * (flutes(i) if fluted else 1),
                              y + jag * (math.sin(i * 2.7) * .7 + math.cos(i * 5.1) * .45),
                              math.sin(2 * math.pi * i / n) * radius * (flutes(i) if fluted else 1))) for i in range(n)]

    def skin(rows, cap_low=True, cap_high=True):
        for a_, b_ in zip(rows, rows[1:]):
            for i in range(n):
                bm.faces.new((a_[i], a_[(i + 1) % n], b_[(i + 1) % n], b_[i]))
        if cap_low:
            bm.faces.new(list(reversed(rows[0])))
        if cap_high:
            bm.faces.new(rows[-1])

    # The shaft: fluted, broken below; a plain neck, then the round cushion of the capital.
    skin([ring(low, r, True, .04), ring(low + .03, r, True), ring(top - .08, r * .97, True), ring(top - .07, r * .97),
          ring(top - .05, r * 1.02), ring(top - .03, r * 1.22), ring(top - .015, r * 1.3)], cap_high=False)
    # The square slab on top, and a scroll at each side under it, rolled along Z.
    slab = bmesh.ops.create_cube(bm, size=1)['verts']
    bmesh.ops.scale(bm, vec=(r * 3.1, .034, r * 2.5), verts=slab)
    bmesh.ops.translate(bm, vec=(0, top + .002, 0), verts=slab)
    for side in (1, -1):
        for radius, depth in ((.046, r * 2.3), (.03, r * 2.45), (.014, r * 2.6)):
            scroll = bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=radius, radius2=radius, depth=depth)['verts']
            bmesh.ops.translate(bm, vec=(side * r * 1.45, top - .035 + (.046 - radius) * .4, 0), verts=scroll)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        c = f.calc_center_median()
        flat = abs(f.normal.y) > .7 or abs(f.normal.z) > .9      # ends and the scrolls' faces: one quiet spot
        mossy = not flat and (top - .06 < c.y < top - .02 and c.x > .02 or c.y < low + .06 and c.x > .03)   # a tuft at the neck and the break
        centre = moss if mossy else stone
        for loop in f.loops:
            co = loop.vert.co
            loop[uv].uv = (centre[0] + (0 if flat else (co.x + co.z) * half * 1.5), centre[1] + (0 if flat else co.y * half * .5))
    mesh = bpy.data.meshes.new('WatcherColumn')
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = abs(poly.normal.y) < .7
    mesh.materials.append(body.data.materials[0])
    column = bpy.data.objects.new('WatcherColumn', mesh)
    scene.collection.objects.link(column)
    # The shaft runs on from the fist where the forearm points, tilted a little ahead: a club that carries the swing
    # out past the fist.
    hand = bones[M + 'RightHand']
    fist = rig.matrix_world @ (hand.head_local + (hand.tail_local - hand.head_local) * 1.25)
    along = (rig.matrix_world @ hand.head_local - rig.matrix_world @ bones[M + 'RightForeArm'].head_local).normalized()
    frame = Matrix.Translation(fist) @ (along + Vector((.25, 0, 0))).normalized().to_track_quat('Y', 'Z').to_matrix().to_4x4()
    column.parent, column.parent_type, column.parent_bone = rig, 'BONE', M + 'RightHand'
    column.matrix_world = frame
    print('COLUMN', len(mesh.polygons), 'faces')
    return column


column = make_column()
stumps = make_stumps()
COLUMN_REST = column.matrix_world.copy()          # where it sits in the fist in the rest pose


# ---------------------------------------------------------------- posing
for pb in pose:
    pb.rotation_mode = 'QUATERNION'
goals = {}
for side in SIDES:
    goal = bpy.data.objects.new(side + 'Goal', None)
    scene.collection.objects.link(goal)
    goal.rotation_mode = 'QUATERNION'
    goal.matrix_world = rig.matrix_world @ bones[M + side + 'Foot'].matrix_local
    goals[side] = (goal, goal.location.copy(), goal.rotation_quaternion.copy())
    ik = pose[M + side + 'Leg'].constraints.new('IK')
    ik.target, ik.chain_count, ik.use_stretch = goal, 2, False
    pose[M + side + 'Foot'].constraints.new('COPY_ROTATION').target = goal
for o in (rig, *(g for g, *_ in goals.values())):
    o.animation_data_create()
AXES = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}
last = {}


def fist_probes():
    """The lowest-lying points of each fist, kept against its hand bone: where they go, the fist goes."""
    names = {g.index: g.name for g in body.vertex_groups}
    probes = {}
    for side in SIDES:
        rest = (rig.matrix_world @ bones[M + side + 'Hand'].matrix_local).inverted()
        held = [body.matrix_world @ v.co for v in body.data.vertices
                if sum(e.weight for e in v.groups if names[e.group].startswith(M + side + 'Hand')) > .6]
        probes[side] = [rest @ p for p in held[::max(1, len(held) // 160)]]
    return probes


PROBES = fist_probes()
FLOOR = .008                      # a fist stops this high above the ground, unless a blow puts it there


def lowest(side):
    m = rig.matrix_world @ pose[M + side + 'Hand'].matrix
    return min((m @ p).z for p in PROBES[side])


def turn(name, axis, degrees):
    pb = pose[M + name]
    head = pb.matrix.translation.copy()
    pb.matrix = Matrix.Translation(head) @ Matrix.Rotation(math.radians(degrees), 4, AXES[axis]) @ Matrix.Translation(-head) @ pb.matrix
    bpy.context.view_layer.update()


def key(frame, lean=8, neck=-6, twist=0, tilt=0, look=0, left=(6, -6, 0), right=(8, -4, 0), elbows=(-16, -12), wrists=(0, 0),
        drop=.015, at=(0, 0), feet=((0, 0, 0), (0, 0, 0)), toes=(0, 0), knees=(0, 0), hips=.3, floor=FLOOR, aim=None):
    """One pose. lean: the back bends ahead; neck: the head bows against it; twist: the chest turns to its left; tilt:
    the body leans to its right; look: the head turns left. left, right: (raise ahead, raise to the side, swing inward)
    of each upper arm, in degrees from the A-pose; elbows bend the forearm up ahead; drop: how low the hips are; at:
    where the hips are ahead and to the left; feet: each foot's goal moved (ahead, left, up); toes: a heel lifted;
    knees: a knee turned out."""
    for pb in pose:
        pb.rotation_quaternion, pb.location = Quaternion(), Vector()
    bpy.context.view_layer.update()
    root = pose[M + 'Hips']
    m = root.matrix.copy()
    m.translation += Vector((at[0], at[1], -drop))
    root.matrix = m
    bpy.context.view_layer.update()
    for side, out, knee in zip(SIDES, (10, -10), knees):          # the knees go ahead and out, so IK never bends them back
        turn(side + 'UpLeg', 'z', out + knee * (1 if side == 'Left' else -1))
        turn(side + 'UpLeg', 'y', -14)
        turn(side + 'Leg', 'y', 26)
    turn('Hips', 'y', lean * hips)
    turn('Hips', 'z', twist * .25)
    turn('Hips', 'x', tilt * .2)
    for name, share in (('Spine', .3), ('Spine1', .3), ('Spine2', .2)):
        turn(name, 'y', lean * (1 - hips) / 3)
        turn(name, 'z', twist * share)
        turn(name, 'x', tilt * .27)
    for name in ('Neck', 'Head'):
        turn(name, 'y', neck / 2)
        turn(name, 'z', look / 2 - twist * .3)
        turn(name, 'x', -tilt * .3)
    for side, arm, elbow, wrist, way in zip(SIDES, (left, right), elbows, wrists, (1, -1)):
        turn(side + 'Arm', 'x', arm[1] * way)
        turn(side + 'Arm', 'y', -arm[0])
        turn(side + 'Arm', 'z', -arm[2] * way)
        turn(side + 'ForeArm', 'y', elbow)
        turn(side + 'Hand', 'y', wrist)
    if aim:                                               # the column points where the blow goes
        hand = pose[M + 'RightHand']
        held = (rig.matrix_world @ hand.matrix) @ (rig.matrix_world @ bones[M + 'RightHand'].matrix_local).inverted() @ COLUMN_REST
        now = (held.to_3x3() @ Vector((0, 1, 0))).normalized()
        if aim == 'out':                                  # away from his middle, level
            way = rig.matrix_world @ hand.head - rig.matrix_world @ pose[M + 'Spine1'].head
            way.z = 0
            way = (way.normalized() + Vector((0, 0, -.12))).normalized()
        else:
            way = Vector(aim).normalized()
        q = now.rotation_difference(way)
        head = hand.matrix.translation.copy()
        hand.matrix = Matrix.Translation(head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-head) @ hand.matrix
        bpy.context.view_layer.update()
    for side in SIDES:                                    # a fist never goes into the ground: the elbow bends first
        for _ in range(16):
            if lowest(side) >= floor:
                break
            turn(side + 'ForeArm', 'y', -6)
    for pb in pose:
        q = pb.rotation_quaternion.copy()
        if pb.name in last:
            q.make_compatible(last[pb.name])
        last[pb.name] = q
        pb.rotation_quaternion = q
        pb.keyframe_insert('rotation_quaternion', frame=frame)
    root.keyframe_insert('location', frame=frame)
    for side, foot, toe in zip(SIDES, feet, toes):
        goal, home, flat = goals[side]
        goal.location = home + Vector(foot)
        goal.rotation_quaternion = Quaternion((0, 1, 0), math.radians(toe)) @ flat
        goal.keyframe_insert('location', frame=frame)
        goal.keyframe_insert('rotation_quaternion', frame=frame)


made, TABLE = [], {}


def clip(name, seconds, keys, loop=False, hit=None, done=None, end=None, hand='RightHand', hits=None):
    """keys: [(share of the clip, pose)]; a pose is the arguments of key(). hit, done, end: shares of a blow."""
    for o in (rig, *(g for g, *_ in goals.values())):
        o.animation_data.action = bpy.data.actions.new(f'{name}-{o.name}')
    last.clear()
    frames = round(seconds * FPS)
    for share, p in keys:
        key(share * frames, **p)
    if loop and keys[-1][0] < 1:
        key(frames, **keys[0][1])
    rows = []
    floors = [(share * frames, p.get('floor', FLOOR)) for share, p in keys]
    for f in range(frames + 1):
        scene.frame_set(f)
        floor = min(fl for at, fl in floors if abs(at - f) <= max(2, frames * .08)) if any(abs(at - f) <= max(2, frames * .08) for at, fl in floors) else FLOOR
        for side in SIDES:                                # also between the keys
            for _ in range(16):
                if lowest(side) >= floor:
                    break
                turn(side + 'ForeArm', 'y', -6)
        rows.append({b.name: pose[b.name].matrix.copy() for b in bones})
    made.append((name, rows))
    if hit is not None:
        def reach(share):
            # How far from his middle the landing part is at this moment, in metres on the ground.
            m = rig.matrix_world @ rows[round(share * frames)][M + hand]
            at = m @ Vector((0, bones[M + hand].length, 0))
            return round(math.hypot(at.x, at.y) * TALL, 2)
        def club(share):
            # From the fist to the column's far end, in metres on the ground: the club hits along this line.
            rest = (rig.matrix_world @ bones[M + 'RightHand'].matrix_local).inverted()
            m = rig.matrix_world @ rows[round(share * frames)][M + 'RightHand']
            tip = m @ rest @ COLUMN_REST @ Vector((0, COLUMN_TIP, 0))
            return [reach(share), round(math.hypot(tip.x, tip.y) * TALL, 2)]
        TABLE[name] = {'hit': hit, 'done': done, 'end': end, 'hand': hand, 'reach': reach(hit),
                       **({'line': club(hit)} if name.startswith('Club') else {}),
                       **({'hits': hits, 'reaches': [reach(x) for x in hits]} if hits else {})}
    print('CLIP', name, frames + 1, 'frames')


def but(p, **more):
    return {**p, **more}


# ---------------------------------------------------------------- the motions
STAND = dict()
IDLE = dict(lean=8, neck=-6, left=(6, -6, 0), right=(8, -4, 0), elbows=(-16, -12), drop=.015)
SLEEP = dict(lean=12, neck=30, left=(2, -10, 0), right=(2, -10, 0), elbows=(-6, -6), drop=.025)
WIDE = ((.0, .03, 0), (-.0, -.03, 0))

clip('Idle', 3.2, [
    (0, IDLE),
    (.5, but(IDLE, lean=10, neck=-4, drop=.022, left=(8, -5, 0), right=(10, -3, 0), elbows=(-20, -16))),
], loop=True)

clip('Fist', 2.0, [
    (0, IDLE),
    (.30, dict(lean=-10, neck=-16, twist=-18, tilt=6, right=(156, 14, 0), left=(30, 12, 0), elbows=(-30, -48), drop=.03, feet=WIDE)),
    (.50, dict(lean=-14, neck=-20, twist=-22, tilt=8, right=(174, 16, 0), left=(34, 14, 0), elbows=(-34, -40), drop=.035, feet=WIDE)),
    (.58, dict(floor=-.004, lean=34, neck=-24, twist=10, tilt=-2, right=(58, 4, 0), left=(-10, 20, 0), elbows=(-20, -4), drop=.075, feet=WIDE)),
    (.66, dict(floor=-.004, lean=36, neck=-22, twist=12, tilt=-2, right=(54, 4, 0), left=(-12, 20, 0), elbows=(-20, -4), drop=.08, feet=WIDE)),
    (.85, dict(lean=22, neck=-14, twist=4, right=(30, 0, 0), left=(10, 6, 0), elbows=(-18, -20), drop=.04, feet=WIDE)),
    (1, IDLE),
], hit=.58, done=.66, end=.85)

clip('Sleep', 4, [(0, SLEEP), (.5, but(SLEEP, neck=31, drop=.026))], loop=True)

clip('Wake', 3.4, [
    (0, SLEEP),
    (.18, but(SLEEP, tilt=4, look=6)),
    (.28, but(SLEEP, tilt=-4, look=-6, neck=24)),
    (.40, but(SLEEP, tilt=2, neck=14, lean=10)),
    (.56, dict(lean=-12, neck=-22, left=(20, 34, 0), right=(24, 30, 0), elbows=(-50, -50), drop=.0, tilt=0)),
    (.66, dict(lean=-14, neck=-24, left=(26, 40, 0), right=(30, 36, 0), elbows=(-60, -60), drop=-.005)),
    (.78, dict(lean=16, neck=-10, left=(14, 4, 0), right=(16, 6, 0), elbows=(-24, -20), drop=.05, feet=((0, 0, .05), (0, 0, 0)), toes=(-10, 0))),
    (.86, dict(lean=14, neck=-8, left=(10, -2, 0), right=(12, 0, 0), elbows=(-20, -16), drop=.04, feet=WIDE)),
    (1, IDLE),
])


def gait(name, seconds, stride, lift, lean, drop, swing, bob, sway, elbows, steps=16):
    """A heavy walk of planted feet: a foot on the ground moves back at one speed, so it cannot slide in the game."""
    keys = []
    for i in range(steps):
        t = i / steps
        feet, toes = [], []
        for phase in (0, .5):
            p = (t + phase) % 1
            if p < .5:
                x, z, toe = stride * (.5 - p * 2), 0, max(0, p - .4) / .1 * 16
            else:
                q = (p - .5) * 2
                s = q * q * (3 - 2 * q)
                x, z, toe = stride * (s - .5), lift * math.sin(math.pi * q) ** .8, 16 - 30 * q if q < .8 else -8 * (1 - q) / .2
            feet.append((x, 0, z))
            toes.append(toe)
        a = 2 * math.pi * t
        keys.append((t, dict(
            lean=lean + 2 * math.cos(2 * a), neck=-4 - 2 * math.cos(2 * a), twist=swing * .4 * math.cos(a), tilt=sway * math.sin(a), look=0,
            left=(6 - swing * math.cos(a), -4, 0), right=(8 + swing * math.cos(a), -2, 0),
            elbows=(elbows - 8 * math.cos(a), elbows + 8 * math.cos(a)),
            drop=drop + bob * math.cos(2 * a), at=(0, .02 * math.sin(a)), feet=feet, toes=toes)))
    clip(name, seconds, keys, loop=True)


gait('Walk', 1.5, .2, .06, 10, .03, 16, .012, 7, -18)

SWEEP_WIND = dict(lean=14, neck=-10, twist=-56, tilt=8, right=(-10, 46, -10), left=(30, 10, 10), elbows=(-24, -26), drop=.05, feet=WIDE)
clip('Sweep', 2.2, [
    (0, IDLE),
    (.18, dict(lean=8, neck=-8, twist=-24, tilt=4, right=(14, 44, 0), left=(20, 6, 0), elbows=(-20, -22), drop=.03, feet=WIDE)),
    (.36, SWEEP_WIND),
    (.48, but(SWEEP_WIND, twist=-64, right=(-16, 50, -14))),
    (.56, dict(lean=18, neck=-12, twist=-4, tilt=0, right=(40, 40, 30), left=(10, 14, 0), elbows=(-24, -6), drop=.08, feet=WIDE)),
    (.66, dict(lean=26, neck=-14, twist=52, tilt=-8, right=(46, 26, 96), left=(-14, 20, 0), elbows=(-24, -12), drop=.075, feet=WIDE)),
    (.84, dict(lean=18, neck=-10, twist=40, tilt=-4, right=(34, 20, 70), left=(0, 10, 0), elbows=(-20, -20), drop=.05, feet=WIDE)),
    (1, IDLE),
], hit=.54, done=.68, end=.84)


def pound(side, share, before):
    """A fist up, then down onto the ground ahead: one stone flies at `share`."""
    up = dict(lean=4, neck=-14, twist=-14 if side == 'right' else 14, right=(110, 10, 0), left=(110, 10, 0), elbows=(-60, -60), drop=.04, feet=WIDE)
    down = dict(floor=-.004, lean=26, neck=-20, twist=8 if side == 'right' else -8, right=(44, 4, 0), left=(48, 4, 0), elbows=(-10, -10), drop=.07, feet=WIDE)
    other = 'left' if side == 'right' else 'right'
    up[other], down[other] = (20, 10, 0), (10, 14, 0)
    return [(share - before, up), (share, down), (share + .04, but(down, drop=.075))]


clip('Stones', 3, [(0, IDLE), *pound('right', .30, .14), *pound('left', .50, .10), *pound('right', .70, .10), (.86, but(IDLE, lean=20, drop=.04)), (1, IDLE)],
     hit=.30, done=.74, end=.86, hits=[.30, .50, .70])

CLUB = dict(lean=6, neck=-8, twist=-10, right=(30, 26, 0), left=(10, 4, 0), elbows=(-16, -96), wrists=(0, 30), drop=.03, feet=WIDE)
clip('TearColumn', 2.8, [
    (0, IDLE),
    (.28, dict(lean=44, neck=-20, twist=24, right=(70, -6, 40), left=(30, 10, 0), elbows=(-20, -14), drop=.12, feet=WIDE)),
    (.40, dict(lean=46, neck=-22, twist=26, right=(72, -6, 42), left=(36, 10, 0), elbows=(-20, -20), drop=.13, feet=WIDE)),
    (.62, dict(lean=-16, neck=-24, twist=-6, right=(160, 14, 0), left=(40, 20, 0), elbows=(-20, -30), drop=.02, feet=WIDE)),
    (.76, dict(lean=-18, neck=-26, twist=-8, right=(164, 16, 0), left=(50, 24, 0), elbows=(-24, -34), drop=.0, feet=WIDE)),
    (1, CLUB),
], hit=.40, done=.40, end=.76, hand='RightHand')
clip('ClubIdle', 3, [(0, CLUB), (.5, but(CLUB, lean=9, drop=.04, elbows=(-20, -98)))], loop=True)
clip('ClubLeft', 2.0, [
    (0, CLUB),
    (.36, dict(lean=0, neck=-12, twist=-60, tilt=8, right=(30, 100, -40), left=(20, 10, 0), elbows=(-20, -70), wrists=(0, 20), drop=.05, feet=WIDE)),
    (.46, dict(lean=-2, neck=-12, twist=-66, tilt=10, right=(34, 106, -46), left=(20, 10, 0), elbows=(-20, -76), wrists=(0, 20), drop=.055, feet=WIDE)),
    (.56, dict(lean=18, neck=-12, twist=0, right=(50, 70, 30), left=(10, 14, 0), elbows=(-20, -12), wrists=(0, 0), drop=.07, feet=WIDE, aim='out')),
    (.66, dict(lean=22, neck=-14, twist=56, tilt=-8, right=(56, 46, 90), left=(-10, 20, 0), elbows=(-24, -10), drop=.075, feet=WIDE, aim='out')),
    (.84, dict(lean=14, neck=-10, twist=30, right=(40, 30, 50), left=(0, 10, 0), elbows=(-20, -40), wrists=(0, 20), drop=.05, feet=WIDE)),
    (1, CLUB),
], hit=.54, done=.68, end=.84)
clip('ClubRight', 2.0, [
    (0, CLUB),
    (.36, dict(lean=4, neck=-12, twist=50, tilt=-6, right=(96, 24, 100), left=(0, 16, 0), elbows=(-20, -80), wrists=(0, 30), drop=.05, feet=WIDE)),
    (.46, dict(lean=2, neck=-12, twist=56, tilt=-8, right=(104, 26, 108), left=(-4, 18, 0), elbows=(-20, -84), wrists=(0, 30), drop=.055, feet=WIDE)),
    (.56, dict(lean=18, neck=-12, twist=0, right=(60, 60, 20), left=(10, 14, 0), elbows=(-20, -20), drop=.07, feet=WIDE, aim='out')),
    (.66, dict(lean=20, neck=-14, twist=-56, tilt=8, right=(20, 84, -40), left=(30, 10, 10), elbows=(-24, -10), drop=.075, feet=WIDE, aim='out')),
    (.84, dict(lean=12, neck=-10, twist=-30, right=(26, 50, -10), left=(20, 6, 0), elbows=(-20, -50), wrists=(0, 20), drop=.05, feet=WIDE)),
    (1, CLUB),
], hit=.54, done=.68, end=.84)

clip('Charge', 2.6, [
    (0, IDLE),
    (.26, dict(lean=34, neck=-24, twist=-30, left=(-30, 20, 0), right=(-34, 24, 0), elbows=(-40, -40), drop=.11, feet=((.06, .03, 0), (-.08, -.03, 0)), toes=(0, 20))),
    (.36, dict(lean=38, neck=-26, twist=-34, left=(-36, 22, 0), right=(-40, 26, 0), elbows=(-44, -44), drop=.12, feet=((.06, .03, 0), (-.08, -.03, 0)), toes=(0, 24))),
    (.46, dict(lean=48, neck=-30, twist=30, left=(30, 0, 30), right=(-10, 30, 0), elbows=(-70, -30), drop=.06, feet=((-.06, .03, 0), (.1, -.03, .05)), toes=(20, 0))),
    (.56, dict(lean=50, neck=-32, twist=36, left=(30, 0, 30), right=(-12, 30, 0), elbows=(-76, -30), drop=.05, feet=((.1, .03, .04), (-.04, -.03, 0)), toes=(0, 20))),
    (.66, dict(lean=46, neck=-30, twist=34, left=(30, 0, 30), right=(-10, 30, 0), elbows=(-76, -30), drop=.06, feet=((-.04, .03, 0), (.1, -.03, .04)), toes=(20, 0))),
    (.74, dict(lean=-14, neck=8, twist=-10, tilt=10, left=(20, 40, 0), right=(30, 44, 0), elbows=(-30, -30), drop=.04, feet=WIDE)),
    (.86, dict(lean=6, neck=14, tilt=-6, look=14, left=(10, 10, 0), right=(12, 12, 0), elbows=(-20, -20), drop=.05, feet=WIDE)),
    (1, IDLE),
], hit=.46, done=.74, end=.86, hand='RightArm')

KNEEL = dict(lean=6, neck=24, tilt=-4, left=(44, 2, 24), right=(22, 12, 0), elbows=(-64, -12), drop=.155, at=(-.01, 0),
             feet=((.12, .03, 0), (-.2, -.01, .0)), toes=(0, 72), knees=(8, -4), floor=-.004)

clip('Knee', 2.0, [
    (0, IDLE),
    (.12, dict(lean=-20, neck=-18, tilt=-8, left=(20, 30, 0), right=(24, 34, 0), elbows=(-30, -30), drop=.02, feet=WIDE)),
    (.30, dict(lean=-8, neck=-6, tilt=6, left=(10, 20, 0), right=(14, 24, 0), elbows=(-20, -20), drop=.07, feet=((.05, .02, 0), (-.08, -.01, .04)), toes=(0, 40))),
    (.50, but(KNEEL, lean=18, neck=30, drop=.165)),
    (.62, but(KNEEL, lean=10, neck=26, drop=.15)),
    (1, KNEEL),
])
clip('Kneel', 3, [(0, KNEEL), (.5, but(KNEEL, lean=10, neck=28, drop=.16))], loop=True)

TIRED = dict(lean=26, neck=8, left=(18, -6, 0), right=(22, -4, 0), elbows=(-8, -6), drop=.05, feet=WIDE)
clip('Tired', 2.4, [(0, TIRED), (.5, but(TIRED, lean=32, neck=12, drop=.065, tilt=3))], loop=True)

clip('Healed', 4.6, [
    (0, KNEEL),
    (.12, but(KNEEL, tilt=6, twist=8)),
    (.22, but(KNEEL, tilt=-6, twist=-8, neck=10)),
    (.32, but(KNEEL, tilt=2, lean=16, neck=4)),
    (.48, but(KNEEL, lean=8, neck=-22, look=8, left=(26, 10, 0), right=(30, 0, 0))),
    (.70, dict(lean=18, neck=-12, left=(14, 4, 0), right=(18, 0, 0), elbows=(-30, -10), drop=.06, feet=((.06, .02, 0), (-.06, -.01, 0)), toes=(0, 20))),
    (.86, dict(lean=-4, neck=-12, look=-10, tilt=4, left=(4, -6, 0), right=(6, -4, 0), elbows=(-12, -10), drop=.0)),
    (1, but(IDLE, neck=-10, tilt=4)),
])

SIT = dict(lean=10, neck=6, left=(36, 0, 10), right=(40, 0, 10), elbows=(-40, -40), drop=.19, at=(-.07, 0),
           feet=((.17, .03, 0), (.17, -.03, 0)), toes=(-24, -24), knees=(14, 14), hips=.5)
clip('Sit', 3, [
    (0, IDLE),
    (.30, dict(lean=26, neck=-4, left=(30, 10, 0), right=(34, 10, 0), elbows=(-30, -30), drop=.10, at=(-.02, 0))),
    (.62, but(SIT, drop=.20, lean=2, neck=-6)),
    (.80, but(SIT, drop=.185)),
    (1, SIT),
])
clip('Sitting', 3.4, [(0, SIT), (.5, but(SIT, lean=12, neck=10, drop=.192))], loop=True)

# ---------------------------------------------------------------- bake and write
def outline(path, frame=20):
    """His filled outline from the front in his rest clip: whole, after the first border and after the second, saved
    as one numpy array (`WATCHER_OUTLINE=out.npy`): a check that the breaks change how he reads from afar."""
    rig.animation_data.action = bpy.data.actions['Idle']
    scene.frame_set(frame)
    mesh = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    mesh.calc_loop_triangles()
    co = np.array([body.matrix_world @ v.co for v in mesh.vertices])
    piece = np.array([d.value for d in body.data.attributes['_piece'].data])
    tris = np.array([list(t.vertices) for t in mesh.loop_triangles])
    u, v = co[:, 1], co[:, 2]                         # he looks down +X: the front shows Y across and Z up
    size = 600
    scale = (size - 20) / max(np.ptp(u), np.ptp(v))
    px, py = (u - (u.min() + u.max()) / 2) * scale + size / 2, size / 2 - (v - (v.min() + v.max()) / 2) * scale
    ys, xs = np.mgrid[0:size, 0:size] + .5
    shots = []
    k = piece[tris]
    rest = np.array([d.vector for d in body.data.attributes['_rest'].data])[tris].mean(1)
    above = {kk: wave_cut(rest, kk) > 0 for kk in PIECES}
    st = stumps.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    st.calc_loop_triangles()
    sco = np.array([v.co for v in st.vertices])
    sk = np.array([d.value for d in stumps.data.attributes['_piece'].data])
    stris = np.array([list(t.vertices) for t in st.loop_triangles])
    masks = []
    for gone in ([], BREAKS[0], BREAKS[0] + BREAKS[1]):
        hide = np.zeros(len(tris), bool)
        for kk in gone:
            hide |= (k[:, 0] == kk) & above[kk]
        masks.append((~hide, np.isin(-sk[stris[:, 0]], gone)))
    spx = (sco[:, 1] - (u.min() + u.max()) / 2) * scale + size / 2
    spy = size / 2 - (sco[:, 2] - (v.min() + v.max()) / 2) * scale
    for show, shown in masks:
        img = np.zeros((size, size), bool)
        for t in tris[show]:
            fill(img, px, py, *t, xs, ys)
        for t in stris[shown]:
            fill(img, spx, spy, *t, xs, ys)
        shots.append(img)
    np.save(path, np.array(shots))
    body.to_mesh_clear()
    stumps.to_mesh_clear()
    print('OUTLINE', path, [int(s.sum()) for s in shots])


def fill(img, px, py, a, b, c, xs, ys):
    """Fills one triangle of screen points into a boolean picture."""
    size = img.shape[0]
    x0, x1 = int(max(0, min(px[a], px[b], px[c]))), int(min(size - 1, max(px[a], px[b], px[c]) + 1))
    y0, y1 = int(max(0, min(py[a], py[b], py[c]))), int(min(size - 1, max(py[a], py[b], py[c]) + 1))
    d = (py[b] - py[c]) * (px[a] - px[c]) + (px[c] - px[b]) * (py[a] - py[c])
    if x1 < x0 or y1 < y0 or abs(d) < 1e-9:
        return
    X, Y = xs[y0:y1 + 1, x0:x1 + 1], ys[y0:y1 + 1, x0:x1 + 1]
    l1 = ((py[b] - py[c]) * (X - px[c]) + (px[c] - px[b]) * (Y - py[c])) / d
    l2 = ((py[c] - py[a]) * (X - px[c]) + (px[a] - px[c]) * (Y - py[c])) / d
    img[y0:y1 + 1, x0:x1 + 1] |= (l1 >= 0) & (l2 >= 0) & (l1 + l2 <= 1)


def bake_and_write():
    order = []


    def walk(bone):
        order.append(bone)
        for child in bone.children:
            walk(child)


    for b in bones:
        if b.parent is None:
            walk(b)
    for pb in pose:
        for c in list(pb.constraints):
            pb.constraints.remove(c)
    for goal, *_ in goals.values():
        bpy.data.objects.remove(goal)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    rest = {b.name: (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy() for b in order}
    for name, rows in made:
        action = bpy.data.actions.new(name)
        rig.animation_data.action = action
        before = {}
        for f, row in enumerate(rows):
            for b in order:
                if b.name.endswith(('_End', '4')):
                    continue                                   # the tips of toes, head and fingers move nothing
                local = (row[b.parent.name].inverted() @ row[b.name]) if b.parent else row[b.name]
                basis = rest[b.name].inverted() @ local
                q = basis.to_quaternion()
                if b.name in before:
                    q.make_compatible(before[b.name])
                before[b.name] = q
                pose[b.name].rotation_quaternion = q
                pose[b.name].keyframe_insert('rotation_quaternion', frame=f)
                if b.parent is None:
                    pose[b.name].location = basis.translation
                    pose[b.name].keyframe_insert('location', frame=f)
        action.use_fake_user = True
    if os.environ.get('WATCHER_OUTLINE'):
        outline(os.environ['WATCHER_OUTLINE'])
    rig.animation_data.action = None
    for pb in pose:
        pb.rotation_quaternion, pb.location = Quaternion(), Vector()
    for image in bpy.data.images:
        if image.size[0] > 1024:
            image.scale(1024, 1024)
    body.data.materials[0].name = 'WatcherStone'
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS', export_force_sampling=True,
                              export_image_format='JPEG', export_jpeg_quality=88, export_apply=False, export_yup=True,
                              export_attributes=True)


    def finish(path):
        """Only the turns, and the hips' place, move. The blow table and his height go in the scene's extras."""
        data = open(path, 'rb').read()
        size = struct.unpack('<I', data[12:16])[0]
        gltf = json.loads(data[20:20 + size])
        for animation in gltf['animations']:
            keep = [c for c in animation['channels'] if c['target']['path'] == 'rotation' and not gltf['nodes'][c['target']['node']]['name'].endswith(('_End', '4'))
                    or c['target']['path'] == 'translation' and gltf['nodes'][c['target']['node']]['name'] == M + 'Hips']
            used = sorted({c['sampler'] for c in keep})
            animation['samplers'] = [animation['samplers'][i] for i in used]
            for c in keep:
                c['sampler'] = used.index(c['sampler'])
            animation['channels'] = keep
        gltf['scenes'][0]['extras'] = {'watcher': {'tall': TALL, 'blows': TABLE, 'pieces': {'names': PIECES, 'bones': {k: M + b for k, b in PIECE_BONES.items()}, 'breaks': BREAKS,
            'cuts': {k: [*plane_of(k)[0], plane_of(k)[1]] if k in PLANES else [0, 0, 0, -1] for k in PIECES}, 'wave': CUT_WAVE}}}
        text = json.dumps(gltf, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        tail = data[20 + size:]
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(text) + len(tail)) + struct.pack('<II', len(text), 0x4E4F534A) + text + tail)


    finish(OUT)
    for step, *more in (['weld'], ['resample', '--tolerance', '0.0006'], ['prune', '--keep-attributes', 'true', '--keep-leaves', 'true']):
        subprocess.run(f'npx --yes @gltf-transform/cli@4 {step} "{OUT}" "{OUT}" ' + ' '.join(more), shell=True, check=True)
    # Packed as the vigil packs its models: thinner clips, Meshopt high, its few moves and scales kept lossless.
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from finish_glb import finish_glb
    finish_glb(OUT, animated=True, preserve_linear=True)
    print('WROTE', OUT)


if 'WATCHER_LOOK' not in os.environ:          # a look script goes on from the posed rig instead
    bake_and_write()
