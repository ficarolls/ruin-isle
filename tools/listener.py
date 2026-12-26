"""Builds public/listener.glb: the Listener, the blind crystal beast of the cave, from our own Tripo model of the
accepted picture guardian-3 (its views made as an edit of that picture), shaped further and given her parts here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/listener.py -- listener-model.glb public/listener.glb
  LISTENER_STAGE=shape ... writes only the shaped body, for looks

- listener-model.glb: the Listener's body from Tripo Studio (model 01a2b17c-a0f3-7d7c-8962-9c097e12ca34, made from our
  own four views of guardian-3 with ears, crystals and cracks taken out), exported as GLB and decoded from Meshopt
  first: npx @gltf-transform/cli copy listener.meshopt.glb listener-model.glb

She looks down +X, her left is +Y, z up, feet on z = 0, 9 m long. Here her shoulder caps grow and stand out of her
outline, and her back rises to a hump over the third plate, as in the picture.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
STAGE = os.environ.get('LISTENER_STAGE', 'all')
LONG = 9.0                                              # metres, nose to rump
HUMP_AT, HUMP, HUMP_WIDE = 1.0, .42, 1.6                # over the third plate: where (x), how high, how wide (metres)
CAPS = 1.28                                             # how much the shoulder caps grow


def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    body.data.transform(body.matrix_world)
    body.matrix_world.identity()
    P = np.array([v.co for v in body.data.vertices])
    # Her head is the low wedge at one end of her length: the end whose lowest points stand highest.
    x = P[:, 0]
    if np.median(P[x > x.max() - .1][:, 2]) < np.median(P[x < x.min() + .1][:, 2]):
        P[:, 0], P[:, 1] = -P[:, 0], -P[:, 1]
    P -= [(P[:, 0].max() + P[:, 0].min()) / 2, 0, P[:, 2].min()]
    P *= LONG / np.ptp(P[:, 0])
    body.data.vertices.foreach_set('co', P.ravel())
    body.data.update()
    body.name = body.data.name = 'ListenerBody'
    return body


# Her six feet on the ground (x, y in metres), read off the scan's lowest points: the front pair under her head, the
# middle pair spread widest, the hind pair between.
FEET = [(2.5, 1.2), (2.5, -1.2), (-.75, 3.2), (-.75, -3.2), (-2.9, 2.3), (-2.9, -2.3)]


def shape(body):
    P = np.array([v.co for v in body.data.vertices])
    high = P[:, 2].max()
    # The shoulder caps: round each leg, at the top of the leg (under the plates' edge), the body swells outward.
    for fx, fy in FEET:
        near = P[(np.hypot(P[:, 0] - fx, P[:, 1] - fy * .85) < 1.1) & (P[:, 2] > high * .28) & (P[:, 2] < high * .55)]
        if len(near) < 20:
            continue
        c = near.mean(0)
        d = np.linalg.norm((P - c) * [1, 1, 1.2], axis=1)
        k = np.clip(1 - d / 1.15, 0, 1) ** 2
        P += (P - c) * (CAPS - 1) * k[:, None]
        print('CAP at', c.round(2))
    # The hump: her back rises over the third plate, the higher a point the more.
    up = np.clip((P[:, 2] - high * .5) / (high * .5), 0, 1) ** 1.5
    P[:, 2] += HUMP * np.exp(-((P[:, 0] - HUMP_AT) / HUMP_WIDE) ** 2) * up
    body.data.vertices.foreach_set('co', P.ravel())
    body.data.update()
    print('SHAPED', np.ptp(P, 0).round(2))


body = load()
shape(body)
if STAGE == 'shape':
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
    print('WROTE shape', OUT)
    sys.exit(0)

# --- her skeleton -------------------------------------------------------------------------------------------------------
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from castkit import Rigged  # noqa: E402

TRIANGLES = 10050                                        # the body; ears, crystals and cracks bring the rest
P = np.array([v.co for v in body.data.vertices])


def top(x):
    """The height of her back at x."""
    near = P[np.abs(P[:, 0] - x) < .25]
    return float(near[:, 2].max()) if len(near) else 2.5


EDGES = np.linspace(3.4, -4.5, 9)                        # the eight plates' front edges, nose to rump, and the last back edge
HIPS = {'F': ((2.69, 1.57, 1.95), FEET[0]), 'M': ((-.62, 2.62, 1.97), FEET[2]), 'H': ((-2.75, 1.87, 1.93), FEET[4])}
BONES = [('Root', (0, 0, 0), (0, 0, 1), None), ('Body', (-3.2, 0, 2.7), (2.8, 0, 2.9), 'Root'),
         ('Head', (3.0, 0, 2.5), (4.6, 0, 1.5), 'Body')]
for k in range(8):
    f, b = EDGES[k], EDGES[k + 1]
    BONES.append((f'Plate{k + 1}', (f, 0, top(f) - .45), (b, 0, top(b) - .15), 'Body'))
for leg, ((hx, hy, hz), (fx, fy)) in HIPS.items():
    for side, s in (('L', 1), ('R', -1)):
        hip, foot = Vector((hx, s * hy, hz)), Vector((fx, s * abs(fy), .25))
        knee = Vector((fx + (hx - fx) * .3, s * (abs(fy) + .25), 1.1))
        BONES += [(f'Leg{leg}{side}1', tuple(hip), tuple(knee), 'Body'), (f'Leg{leg}{side}2', tuple(knee), tuple(foot), f'Leg{leg}{side}1')]

TALL = float(P[:, 2].max())                              # Rigged works 1 tall: every length below is shared by it
BONES = [(n, tuple(c / TALL for c in h), tuple(c / TALL for c in t), p) for n, h, t, p in BONES]
fig = Rigged(body, 'Listener', TRIANGLES, BONES)
# The plates are stone: each point of her back shell follows one plate wholly (a band of .3 m blends at each seam).
names = {g.index: g.name for g in body.vertex_groups}
groups = {g.name: g for g in body.vertex_groups}
shell = 0
for v in body.data.vertices:
    x, z = v.co.x * TALL, v.co.z * TALL
    if z < top(x) - 1.3 or z < 2.3 or x > EDGES[0] + .2:
        continue
    k = int(np.clip(np.searchsorted(-EDGES, -x) - 1, 0, 7))
    for e in list(v.groups):
        groups[names[e.group]].remove([v.index])
    groups[f'Plate{k + 1}'].add([v.index], 1.0, 'REPLACE')
    shell += 1
print('SHELL', shell, 'points on the plates')

# --- her parts: glass ears, crystals in two clusters and two low on her flanks, violet cracks ------------------------
import bmesh  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

M_ = 1 / TALL                                           # metres to Rigged's units
tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())


def surface(x, y, above=9.0):
    """Her surface under (x, y), dropping from above, in metres."""
    hit = tree.ray_cast(Vector((x * M_, y * M_, above * M_)), Vector((0, 0, -1)), 20)
    return (Vector(hit[0]) * TALL, Vector(hit[1])) if hit[0] else (None, None)


PB = bmesh.new()
COL = PB.loops.layers.color.new('Col')
LAYER = {n: PB.verts.layers.float.new(n) for n in ('_sick', '_glass', '_piece')}
OWNER = {}                                              # vert -> bone


def part(verts, colour, bone, glass=0.0, sick=0.0, piece=0):
    for v in verts:
        v[LAYER['_glass']], v[LAYER['_sick']], v[LAYER['_piece']] = glass, sick, piece
        OWNER[v] = bone
    for f in {f for v in verts for f in v.link_faces}:
        for loop in f.loops:
            if loop.vert in verts:
                loop[COL] = (*colour, 1)


def grid(rows, closed=False, cap=True):
    vs = [[PB.verts.new(p * M_) for p in row] for row in rows]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n if closed else n - 1):
            PB.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if closed and cap:
        PB.faces.new(list(reversed(vs[0])))
        PB.faces.new(vs[-1])
    return [v for row in vs for v in row]


def tube(path, radii, n=6):
    rows = []
    for i, p in enumerate(path):
        ahead = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = ahead.cross(Vector((0, 0, 1)) if abs(ahead.z) < .9 else Vector((1, 0, 0))).normalized()
        b = ahead.cross(a)
        rows.append([p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * radii[i] for k in range(n)])
    return grid(rows, closed=True)


VEIN, STUMP, CRACK = (.74, .71, .84), (.42, .40, .55), (.55, .3, .85)
PANES = [(.95, .62, .86), (.55, .82, .96), (.72, .58, .96)]
CRYSTAL = [(.96, .66, .90), (.60, .86, .96)]
EAR_ROOT = {}
EAR_LONG = 4.25                                          # each wing almost three of the hero's heights
# The ears: a short thick stalk grows out of her brow plate and swells into the wing's rim without a joint; the wing is
# a leaf of glass, narrow below and broad above, its veins branching from a midrib, its panes larger toward the top.
for side, s in (('L', 1), ('R', -1)):
    base, _ = surface(3.75, s * .62)
    root = base - Vector((0, 0, .25))
    tip = root + Vector((-.35, s * .8, 1.0))            # the stalk's end, where the wing begins
    EAR_ROOT[side] = (root, tip)
    up = Vector((-.22, s * .62, 1)).normalized()
    across = up.cross(Vector((1, 0, 0))).normalized() * s
    across = (across * .7 + Vector((0, s, 0)) * .3).normalized()
    normal = up.cross(across).normalized()

    def wing(t, r, tip=tip, up=up, across=across, normal=normal):
        """t across (-1..1), r along (0..1): narrow at the foot, broadest at .68, round at the top; cupped a little."""
        half = 2.0 * math.sin(math.pi * min(r, .999) ** .75) ** .8 * (1 if r < .68 else math.sqrt(max(0.0, 1 - ((r - .68) / .32) ** 2 * .6)))
        return tip + up * (r * EAR_LONG) + across * (t * (half * 1.0 + .22 * (1 - r))) + normal * (.35 * math.sin(math.pi * r) * (1 - t * t))
    # The stalk: thick, swelling as it meets the wing's foot.
    stalk = tube([root + (tip - root) * k for k in np.linspace(0, 1, 6)] + [wing(0, .06)], [.36, .34, .31, .3, .32, .38, .3], n=10)
    part(stalk, VEIN, f'Ear{side}1')
    RIBS = [.1, .27, .47, .72]                            # where the side veins leave the midrib: closer below, wider above
    rise = .2

    def vein_r(i, t):
        if i < 0:
            return .02                                   # the wing's foot, where it grows out of the stalk
        return min(.985, RIBS[i] + rise * abs(t)) if i < len(RIBS) else .985
    def bone_of(r):
        return f'Ear{side}2' if r < .5 else f'Ear{side}3'
    # Panes: between the midrib, the rim and two side veins, on each side; each a thin closed plate of its own colour.
    colour = 0
    for i in range(-1, len(RIBS)):
        for sgn in (1, -1):
            rows = []
            for u in np.linspace(.04, .96, 5):
                t = sgn * u
                lo, hi = vein_r(i, t), vein_r(i + 1, t)
                rows.append([wing(t, r) for r in np.linspace(lo + .012, hi - .012, 4)])
            front = [[p + normal * .03 for p in row] for row in rows]
            back = [[p - normal * .03 for p in row] for row in rows]
            mid_r = (vein_r(i, .5) + vein_r(i + 1, .5)) / 2
            part(grid([f + list(reversed(b)) for f, b in zip(front, back)], closed=True), PANES[colour % 3], bone_of(mid_r), glass=1.0)
            colour += 1
    # The midrib, the side veins branching up and out, and the thick rim that the stalk swells into.
    part(tube([wing(0, r) for r in np.linspace(.0, .5, 5)], list(np.linspace(.16, .1, 5)), n=6), VEIN, f'Ear{side}2')
    part(tube([wing(0, r) for r in np.linspace(.5, .97, 5)], list(np.linspace(.1, .06, 5)), n=6), VEIN, f'Ear{side}3')
    for i, r0 in enumerate(RIBS):
        for sgn in (1, -1):
            path = [wing(sgn * u, vein_r(i, sgn * u)) for u in np.linspace(0, 1, 6)]
            part(tube(path, list(np.linspace(.09, .05, 6)), n=5), VEIN, bone_of(r0))
    # The rim: one closed curve from the stalk's swelling up one side, over the top and down the other back into it.
    half = [wing(-1, r) for r in np.linspace(0, .97, 14)]
    loop = [wing(0, .0)] + half + [wing(t, .992) for t in np.linspace(-.7, .7, 5)] + [wing(1, r) for r in np.linspace(.97, 0, 14)] + [wing(0, .0)]
    cut = [i for i, p in enumerate(loop) if (p - tip).dot(up) >= EAR_LONG * .5]
    a_, b_ = cut[0], cut[-1]
    part(tube(loop[:a_ + 1], [.15] * (a_ + 1), n=6), VEIN, f'Ear{side}2')
    part(tube(loop[a_:b_ + 1], [.13] * (b_ - a_ + 1), n=6), VEIN, f'Ear{side}3')
    part(tube(loop[b_:], [.15] * (len(loop) - b_), n=6), VEIN, f'Ear{side}2')
# Her face is the smooth shield alone; `_shield` (0 at its middle, 1 at its rim, -1 elsewhere) lets the game open a slow
# violet ring on it when she beams.
FACE_C, FACE_N = Vector((4.25, 0, 1.55)), Vector((1, 0, -.5)).normalized()
# Crystals: a tall cluster over the third plate, a smaller one over the sixth; each leans out over a broken stump.
CRYSTALS = [(1.0, 0, 2.6), (1.25, .45, 1.8), (.75, -.4, 1.6), (1.35, -.2, 1.1), (.6, .3, 1.0),
            (-1.95, .1, 1.5), (-1.75, -.4, 1.0), (-2.15, .45, .9), (.2, 2.45, .7), (-.7, -2.55, .6)]
for n, (x, y, tall) in enumerate(CRYSTALS):
    k = int(np.clip(np.searchsorted(-EDGES, -x) - 1, 0, 7))
    base, normal = surface(x, y)
    upd = (normal.normalized() * .5 + Vector((0, 0, 1)) * .5).normalized()
    upd = (upd + Vector((0, y * .25, 0))).normalized()
    r = .2 + .12 * tall / 2.6
    part(tube([base - upd * .25, base + upd * .12], [r * 1.1, r * 1.05], n=6), STUMP, f'Plate{k + 1}', piece=-(n + 1))
    rot = Vector((0, 0, 1)).rotation_difference(upd).to_matrix()
    ring = lambda c, rr: [c + rot @ Vector((rr * math.cos(2 * math.pi * i / 6), rr * math.sin(2 * math.pi * i / 6), 0)) for i in range(6)]
    vs = grid([ring(base + upd * .12, r), ring(base + upd * tall * .8, r)], closed=True, cap=False)
    tip = PB.verts.new((base + upd * tall) * M_)
    PB.faces.new(list(reversed(vs[:6])))
    for i in range(6):
        PB.faces.new((vs[6 + i], vs[6 + (i + 1) % 6], tip))
    part(vs + [tip], CRYSTAL[n % 2], f'Plate{k + 1}', glass=1.0, piece=n + 1)
# Violet cracks: two thin raised seams over each plate (`_sick` 1: violet in her sickness, gold once healed).
rng = np.random.default_rng(5)
for k in range(8):
    f, b = EDGES[k], EDGES[k + 1]
    for c in range(2):
        x0, y0 = rng.uniform(b + .2, f - .2), rng.uniform(-1.8, 1.8)
        path = []
        for t in np.linspace(-1, 1, 6):
            p, nrm = surface(x0 + .25 * t, y0 + .55 * t * (1 if c else -1) + .1 * math.sin(4 * t))
            if p is not None:
                path.append(p + nrm.normalized() * .04)
        if len(path) > 2:
            part(tube(path, [.035] * len(path), n=4), CRACK, f'Plate{k + 1}', glass=1.0, sick=1.0)
bmesh.ops.recalc_face_normals(PB, faces=PB.faces)
print('PARTS', len(PB.faces), 'faces')

# Their bones, children of the head: three for each ear (the stalk, the wing's lower half, its upper half).
rig = fig.rig
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
eb = rig.data.edit_bones
for side, (root, tip) in EAR_ROOT.items():
    up = Vector((-.22, (1 if side == 'L' else -1) * .62, 1)).normalized()
    for name, h, t, parent in ((f'Ear{side}1', root, tip, 'Head'), (f'Ear{side}2', tip, tip + up * EAR_LONG * .5, f'Ear{side}1'),
                               (f'Ear{side}3', tip + up * EAR_LONG * .5, tip + up * EAR_LONG, f'Ear{side}2')):
        b = eb.new(name)
        b.head, b.tail, b.parent = h * M_, t * M_, eb[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for pb in rig.pose.bones:
    pb.rotation_mode = 'QUATERNION'
order = list(PB.verts)
owners = [OWNER.get(v, 'Head') for v in order]
mesh = bpy.data.meshes.new('ListenerParts')
PB.to_mesh(mesh)
PB.free()
parts = bpy.data.objects.new('ListenerParts', mesh)
fig.scene.collection.objects.link(parts)
mat = bpy.data.materials.new('Parts')                    # plain vertex colours; `_glass` marks what shimmers
mat.use_nodes = True
vc = mat.node_tree.nodes.new('ShaderNodeVertexColor')
vc.layer_name = 'Col'
mat.node_tree.links.new(vc.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
mesh.materials.append(body.data.materials[0])
mesh.materials.append(mat)
for poly in mesh.polygons:
    poly.material_index = 1
    poly.use_smooth = True
count = len(body.data.vertices)
bpy.ops.object.select_all(action='DESELECT')
parts.select_set(True)
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
# Her body's own points get white in the parts' colour layer: a viewer that multiplies by it must not blacken her.
col = body.data.color_attributes.get('Col')
if col:
    data = np.array([c.color[:] for c in col.data], dtype=np.float32)
    corners = col.domain == 'CORNER'
    if corners:
        loop_vert = np.array([l.vertex_index for l in body.data.loops])
        data[loop_vert < count] = 1
    else:
        data[:count] = 1
    col.data.foreach_set('color', data.ravel())
groups = {g.name: g for g in body.vertex_groups}
for i, bone in enumerate(owners):
    g = groups.get(bone) or body.vertex_groups.new(name=bone)
    groups[bone] = g
    g.add([count + i], 1.0, 'REPLACE')
fig.bones, fig.pose = rig.data.bones, rig.pose.bones
shield = body.data.attributes.new('_shield', 'FLOAT', 'POINT')
faced = 0
for v in body.data.vertices[:count]:
    p = v.co * TALL
    d = p - FACE_C
    flat = (d - FACE_N * d.dot(FACE_N)).length
    if flat < 1.05 and v.normal.dot(FACE_N) > .3 and abs(d.dot(FACE_N)) < .6:
        shield.data[v.index].value = flat / 1.05
        faced += 1
    else:
        shield.data[v.index].value = -1
for i in range(count, len(body.data.vertices)):
    shield.data[i].value = -1
print('SHIELD', faced, 'points on her face')
print('JOINED', len(body.data.polygons), 'faces,', len(rig.data.bones), 'bones')

# --- her motions --------------------------------------------------------------------------------------------------------
LEGS = [f'{leg}{side}' for leg in 'FMH' for side in 'LR']
TRIPOD = {'FL': 0, 'MR': 0, 'HL': 0, 'FR': .5, 'ML': .5, 'HR': .5}   # three feet down while three step


def lpose(pitch=0, roll=0, yaw=0, nod=0, turn=0, tilt=0, plates=0, ripple=0, phase=0, legs=None, splay=0, at=(0, 0, 0),
          ears=(0, 0), fold=0, tremble=0, lag=0, front=0):
    """Degrees and metres. pitch tips her front down, roll leans her to her right, yaw turns her left; nod, turn, tilt
    the same for her head. plates opens every plate (+ lifts its back edge), ripple a wave down them at phase (0..1).
    legs: {leg: (swing ahead, lift, knee)}; splay spreads all legs outward (lifting the feet). at: where she moves.
    ears: (spread out, swing back) of both ears; fold bends their wings flat back (fear); tremble shivers the wing tops;
    lag bends the wings behind a turn of her head (they follow late); front raises her head and first two plates."""
    turns = {'Body': (roll, pitch, yaw), 'Head': (tilt, nod - front, turn)}
    for side, s in (('L', 1), ('R', -1)):
        turns[f'Ear{side}1'] = (-s * ears[0], -ears[1], 0)
        turns[f'Ear{side}2'] = (-s * tremble, fold * .6, -lag * .6)
        turns[f'Ear{side}3'] = (s * tremble, fold, -lag)
    for k in range(8):
        lift = front * (1 if k == 0 else .6 if k == 1 else 0)
        turns[f'Plate{k + 1}'] = (0, -(plates + lift + ripple * math.sin(2 * math.pi * (phase - k / 8))), 0)
    for name in LEGS:
        swing, lift, knee = (legs or {}).get(name, (0, 0, 0))
        s = 1 if name[1] == 'L' else -1
        turns[f'Leg{name}1'] = (s * (lift + splay), 0, swing)
        turns[f'Leg{name}2'] = (s * knee, 0, 0)
    return dict(turns=turns, at=tuple(c / TALL for c in at))


def gait(t, stride, lift, knee=6):
    """Tripod steps at share t of a stride: each leg swings back while down and ahead while up."""
    legs = {}
    for name, off in TRIPOD.items():
        p = (t + off) % 1
        if p < .5:
            legs[name] = (stride * (1 - 4 * p), 0, 0)
        else:
            q = (p - .5) * 2
            legs[name] = (stride * (-1 + 2 * (3 * q * q - 2 * q ** 3)), lift * math.sin(math.pi * q), knee * math.sin(math.pi * q))
    return legs


SLEEP = lpose(pitch=8, nod=16, plates=-2, splay=19, at=(0, 0, -.62), ears=(-6, 34), fold=40)
REST = lpose(nod=4, ears=(8, 0))
fig.clip('Sleep', 4.0, [(0, SLEEP), (.5, lpose(pitch=8, nod=17, plates=-1, splay=19, at=(0, 0, -.6), ears=(-6, 32), fold=38))], loop=True)
fig.clip('Rest', 4.0, [(s, lpose(nod=4 + 2 * math.sin(2 * math.pi * s), ripple=2, phase=s, ears=(8 + 3 * math.sin(2 * math.pi * s), 0), tremble=2 * math.sin(6 * math.pi * s), at=(0, 0, .03 * math.sin(2 * math.pi * s))))
                       for s in np.linspace(0, 1, 8, endpoint=False)], loop=True)
fig.clip('Wake', 3.0, [(0, SLEEP), (.35, lpose(pitch=6, nod=6, plates=4, splay=12, at=(0, 0, -.4))),
                       (.6, lpose(pitch=-4, nod=-14, plates=6, ripple=4, phase=.3, at=(0, 0, .1), ears=(22, -6), tremble=6)), (1, REST)])
fig.clip('WalkSoft', 1.8, [(s, lpose(roll=1.5 * math.sin(2 * math.pi * s), nod=4, turn=4 * math.sin(2 * math.pi * s), ripple=1.5, phase=s, ears=(12, 0), tremble=3 * math.sin(4 * math.pi * s),
                                     legs=gait(s, 13, 9), at=(0, 0, .04 * abs(math.sin(2 * math.pi * s)))))
                           for s in np.linspace(0, 1, 12, endpoint=False)], loop=True)
fig.clip('Charge', .9, [(s, lpose(pitch=8, nod=14, roll=2.5 * math.sin(2 * math.pi * s), plates=3, ears=(-4, 30), fold=24, legs=gait(s, 22, 14, 10),
                                  at=(0, 0, .08 * abs(math.sin(2 * math.pi * s)))))
                        for s in np.linspace(0, 1, 10, endpoint=False)], loop=True)
fig.clip('Sweep', 1.6, [(0, REST), (.3, lpose(yaw=-14, turn=-40, nod=10, roll=-3, lag=-16)), (.5, lpose(yaw=16, turn=48, nod=12, roll=4, lag=22)),
                        (.7, lpose(yaw=10, turn=30, nod=8, lag=10)), (1, REST)], hit=.42, done=.6, end=.9)
fig.clip('Beam', 2.2, [(0, REST), (.3, lpose(pitch=-3, nod=-22, plates=8, at=(0, 0, .03), ears=(20, -10))), (.4, lpose(pitch=-4, nod=-24, plates=10, at=(0, 0, .04), ears=(22, -12), tremble=8)),
                       (.8, lpose(pitch=-4, nod=-24, plates=10, ripple=3, phase=.5, at=(0, 0, .04), ears=(22, -12), tremble=-8)), (1, REST)], hit=.4, done=.8, end=.95)
fig.clip('Hurt', .7, [(0, REST), (.25, lpose(roll=7, pitch=-4, tilt=-12, nod=-10, plates=12, ripple=6, at=(0, 0, .1), ears=(-8, 24), fold=34, tremble=10)), (1, REST)])
fig.clip('Tired', 3.0, [(0, lpose(pitch=6, nod=22, plates=-1, splay=8, at=(0, 0, -.3))),
                        (.5, lpose(pitch=4, nod=19, plates=2, splay=8, at=(0, 0, -.22)))], loop=True)
fig.clip('Knee', 2.0, [(0, REST), (.6, lpose(pitch=14, nod=24, plates=-1, legs={'FL': (10, 24, 30), 'FR': (10, 24, 30)}, at=(0, 0, -.5))),
                       (1, lpose(pitch=15, nod=26, plates=-1, legs={'FL': (10, 25, 30), 'FR': (10, 25, 30)}, at=(0, 0, -.52)))])
# Healed: her face to the light: head and first two plates rise, hind legs bend a little, ears laid wide and trembling once.
HIND = {'HL': (0, -4, 14), 'HR': (0, -4, 14)}
fig.clip('Healed', 3.0, [(0, REST), (.4, lpose(front=25, nod=-6, plates=4, legs=HIND, at=(0, 0, -.08), ears=(26, -6))),
                         (.55, lpose(front=25, nod=-8, plates=5, legs=HIND, at=(0, 0, -.08), ears=(28, -6), tremble=9)),
                         (.7, lpose(front=25, nod=-8, plates=5, legs=HIND, at=(0, 0, -.08), ears=(28, -6), tremble=-6)),
                         (1, lpose(front=26, nod=-8, plates=6, legs=HIND, at=(0, 0, -.08), ears=(28, -6)))])
# For the cave's rules: Snap, a blow of the head (contact at .57 s, tick 34 of 60), ears forward in the wind-up; Listen,
# head searching slowly, ears up; Shake, splinters shaken off her back; Face, her face held to the light, breathing.
fig.clip('Snap', .7, [(0, REST), (.45, lpose(pitch=-3, nod=-16, turn=-6, ears=(4, -22), plates=3)),
                      (.81, lpose(pitch=6, nod=22, turn=4, ears=(6, -14), plates=5, at=(.35, 0, -.04))), (1, REST)], hit=.81, done=.9, end=.98)
fig.clip('Listen', 4.0, [(s, lpose(nod=-4, turn=26 * math.sin(2 * math.pi * s), tilt=4 * math.sin(2 * math.pi * s), ears=(16, -10),
                                   tremble=3 * math.sin(6 * math.pi * s))) for s in np.linspace(0, 1, 8, endpoint=False)], loop=True)
fig.clip('Shake', 1.5, [(s, lpose(roll=6 * math.sin(10 * math.pi * s) * (1 - s), plates=4 + 6 * (1 - s), ripple=10 * (1 - s), phase=s * 3,
                                  tremble=10 * math.sin(12 * math.pi * s) * (1 - s), ears=(6, 10 * (1 - s)), fold=20 * (1 - s)))
                        for s in np.linspace(0, 1, 13)])
fig.clip('Face', 3.0, [(0, lpose(front=25, nod=-8, plates=4, legs=HIND, at=(0, 0, -.08), ears=(26, -6))),
                       (.5, lpose(front=26, nod=-9, plates=6, legs=HIND, at=(0, 0, -.06), ears=(27, -6), tremble=2))], loop=True)
fig.write(OUT, 'listener', {'tall': TALL}, texture=2048, quality=82)
if os.environ.get('LISTENER_PACK', '1') == '1':
    from finish_glb import finish_glb
    finish_glb(OUT)                                     # slimmed clips, Meshopt high: as the other cast
