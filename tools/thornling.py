"""Builds public/thornling.glb: the Thornling, the forest's ball of thorns, made whole here in Blender (no scan: its
form is simple, and a scan blurred it into a lump).

Runs inside Blender 5.1, without a window:

  blender -b -P tools/thornling.py -- public/thornling.glb

What it is, after the accepted picture of the new foes: an almost black violet core; five thick bent bands of plum
bark wound round it, two tones, leaving a gap at the front for its face; a sixth band, the visor, that closes over
that gap; eighteen pale bone thorns of four sides all round; two violet eyes in the gap (`_sick` 1: they glow;
`_eyes` 1); four root feet. Every part is closed. One material `Props` of plain vertex colours.

Its motions: Idle (it breathes, its eyes peek), Walk (it scuttles on its feet), RollWind (the feet tuck and the visor
shuts over its eyes: the wind-up anyone can read), Roll (it rolls like a wheel, looped; the game moves it), Burst (it
swells and shivers, then the thorns snap out: the game shoots the needles all round), Hurt, Thrown (it tumbles) and
Death (the bands spring open and fall away as rings, the core shrinks to ash). The blow table and its height are in
the scene's extras `thornling`.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1:][0]
TALL = .7                        # metres in the game
C = Vector((0, 0, .5))           # the core's middle (units before Rigged makes it 1 tall)
R = .36                          # the core's radius
FACE = Vector((1, 0, .12)).normalized()      # where it looks: the gap in its bands
CORE = (.09, .045, .11)
BARK = ((.36, .21, .25), (.27, .15, .19))
BONE = (.82, .74, .62)
EYE = (.62, .34, .95)
GAP = 40                         # degrees round the face where no band crosses

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.color.new('Col')
layers = {n: bm.verts.layers.float.new(n) for n in ('_sick', '_eyes', '_part')}
# _part says which bone a point follows: 0 body, 1-5 the bands, 6 the visor, 11-14 the feet.


def tag(verts, part, colour, sick=0.0, eyes=0.0):
    for v in verts:
        v[layers['_part']], v[layers['_sick']], v[layers['_eyes']] = part, sick, eyes
    for f in {f for v in verts for f in v.link_faces}:
        for loop in f.loops:
            loop[col] = (*colour, 1)


def frame_of(n):
    n = Vector(n).normalized()
    a = n.cross(Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((1, 0, 0))).normalized()
    return a, n.cross(a)


def tube(path, width, thick, part, colour, closed=False, sides=4):
    """A flattened closed tube (a band of bark) along points lying on the core."""
    rings = []
    n = len(path)
    for i, p in enumerate(path):
        ahead = (path[(i + 1) % n] - path[i - 1]) if closed else (path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
        out = (p - C).normalized()
        across = ahead.cross(out).normalized()
        pts = [p + across * width * math.cos(2 * math.pi * k / sides + math.pi / 4) + out * thick * math.sin(2 * math.pi * k / sides + math.pi / 4)
               for k in range(sides)]
        rings.append([bm.verts.new(q) for q in pts])
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    tag([v for r in rings for v in r], part, colour)


# The core.
core = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=R, matrix=Matrix.Translation(C))['verts']
tag(core, 0, CORE)

# Five bands round it, each a great circle broken where it would cross the face.
rng = np.random.default_rng(4)
open_face = math.cos(math.radians(GAP))
for k in range(5):
    tilt = Vector(rng.normal(0, 1, 3)).normalized()
    if abs(tilt.dot(FACE)) > .7:
        tilt = tilt.cross(FACE).normalized()
    a, b = frame_of(tilt)
    pts = [(d, C + d * (R + .03)) for d in ((a * math.cos(t) + b * math.sin(t)).normalized()
                                             for t in (2 * math.pi * i / 40 for i in range(40)))]
    if all(d.dot(FACE) <= open_face for d, _ in pts):
        tube([p for _, p in pts][::2], .085, .075, k + 1, BARK[k % 2], closed=True)
        continue
    start = next(i for i, (d, _) in enumerate(pts) if d.dot(FACE) > open_face)
    order = pts[start:] + pts[:start]                  # begins in the gap: every run is one arc
    arcs, run = [], []
    for d, p in order:
        if d.dot(FACE) > open_face:
            if len(run) > 2:
                arcs.append(run)
            run = []
        else:
            run.append(p)
    if len(run) > 2:
        arcs.append(run)
    for arc in arcs:
        tube(arc[::2] + ([arc[-1]] if len(arc) % 2 == 0 else []), .085, .075, k + 1, BARK[k % 2])

# The visor: a band arc over the top of the face, on its own bone: it swings down and shuts over the eyes.
side = FACE.cross(Vector((0, 0, 1))).normalized()
arc = []
for i in range(9):
    t = math.radians(-50 + 100 * i / 8)
    d = (FACE * math.cos(t) * .55 + Vector((0, 0, 1)) * .83 + side * math.sin(t) * .6).normalized()
    arc.append(C + d * (R + .06))
tube(arc, .09, .055, 6, BARK[0])

# Thorns: four-sided cones in pale bone, spread evenly (a golden spiral), none in the face.
golden = math.pi * (3 - math.sqrt(5))
made = 0
for i in range(26):
    z = 1 - 2 * (i + .5) / 26
    d = Vector((math.cos(golden * i) * math.sqrt(1 - z * z), math.sin(golden * i) * math.sqrt(1 - z * z), z))
    if d.dot(FACE) > .72 or d.z < -.75 or made >= 18:
        continue
    a, b = frame_of(d)
    base = C + d * (R - .02)
    foot = [bm.verts.new(base + (a * math.cos(q) + b * math.sin(q)) * .09) for q in (0, math.pi / 2, math.pi, 1.5 * math.pi)]
    tip = bm.verts.new(C + d * (R + .34))
    for q in range(4):
        bm.faces.new((foot[q], foot[(q + 1) % 4], tip))
    bm.faces.new(list(reversed(foot)))
    tag(foot + [tip], 0, BONE)
    made += 1
print('THORNS', made)

# Teal leaves tucked between the bands, as in the picture: small closed wedges lying on the core.
LEAF = (.30, .47, .44)
for i, d in enumerate((Vector((.2, .8, .5)), Vector((-.5, -.6, .6)), Vector((-.7, .5, -.2)), Vector((.3, -.85, -.1)), Vector((-.2, .2, .95)), Vector((-.9, -.1, .3)))):
    d.normalize()
    a, b = frame_of(d)
    tilt = a * math.cos(i * 1.3) + b * math.sin(i * 1.3)
    side_ = d.cross(tilt).normalized()
    base = C + d * (R + .01)
    tip = base + tilt * .16 + d * .05
    l, r_, top = (bm.verts.new(base + side_ * s * .05 + tilt * .06) for s in (1, -1, 0))
    top.co = base + d * .025 + tilt * .06
    b0, t0 = bm.verts.new(base), bm.verts.new(tip)
    leaf = [l, r_, top, b0, t0]
    for f in ((b0, l, top), (b0, top, r_), (l, t0, top), (top, t0, r_), (b0, r_, t0), (b0, t0, l)):
        bm.faces.new(f)
    tag(leaf, 0, LEAF)

# Eyes: two violet almonds set in the gap, a little sunk, slanted angry.
for s in (1, -1):
    centre = C + (FACE * .96 + side * .34 * s + Vector((0, 0, .03))).normalized() * (R + .005)
    out = (centre - C).normalized()
    across = Vector((0, 0, 1)).cross(out).normalized()
    up = out.cross(across).normalized()
    ring = [bm.verts.new(centre + across * math.cos(t) * .085 + up * (math.sin(t) * .04 - .025 * math.cos(t) * s))
            for t in (2 * math.pi * q / 8 for q in range(8))]
    hub, back = bm.verts.new(centre + out * .02), bm.verts.new(centre - out * .05)
    for q in range(8):
        bm.faces.new((ring[q], ring[(q + 1) % 8], hub))
        bm.faces.new((ring[(q + 1) % 8], ring[q], back))
    tag(ring + [hub, back], 0, EYE, sick=1.0, eyes=1.0)

# Four root feet under the ball.
FEET = ((.15, .17), (.15, -.17), (-.15, .17), (-.15, -.17))
for k, (x, y) in enumerate(FEET):
    top, low = Vector((x * .8, y * .8, .25)), Vector((x * 1.25, y * 1.25, 0))
    rings = []
    for t, r in ((0, .07), (.5, .055), (1, .03)):
        p = top.lerp(low, t) + Vector((x, y, 0)) * .25 * math.sin(math.pi * t)
        rings.append([bm.verts.new(p + Vector((math.cos(q), math.sin(q), 0)) * r) for q in (2 * math.pi * i / 5 for i in range(5))])
    for i in range(2):
        for q in range(5):
            bm.faces.new((rings[i][q], rings[i][(q + 1) % 5], rings[i + 1][(q + 1) % 5], rings[i + 1][q]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    tag([v for r in rings for v in r], 11 + k, BARK[1])
    tag(rings[-1], 11 + k, BONE)

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
me = bpy.data.meshes.new('Thornling')
bm.to_mesh(me)
bm.free()
body = bpy.data.objects.new('Thornling', me)
bpy.context.scene.collection.objects.link(body)
mat = bpy.data.materials.new('Props')
mat.use_nodes = True
node = mat.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name = 'Col'
mat.node_tree.links.new(node.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
me.materials.append(mat)
for p in me.polygons:
    p.use_smooth = False
print('TRIANGLES', len(me.polygons))

# Bones, in the units Rigged gives the body (1 tall, feet on z = 0).
names = {0: 'Body', **{i: f'Band{i}' for i in range(1, 6)}, 6: 'Visor', 11: 'LegFL', 12: 'LegFR', 13: 'LegBL', 14: 'LegBR'}
parts = np.array([d.value for d in me.attributes['_part'].data])
for part, name in names.items():
    g = body.vertex_groups.new(name=name)
    g.add([int(i) for i in np.nonzero(parts == part)[0]], 1.0, 'REPLACE')
me.attributes.remove(me.attributes['_part'])
zs = [v.co.z for v in me.vertices]
low, high = min(zs), max(zs)


def u(p):
    return tuple((np.array(p, float) - (0, 0, low)) / (high - low))


c = (C.x, C.y, C.z)
BONES = [('Root', u((0, 0, low)), u((0, 0, low + .2)), None), ('Body', u(c), u((c[0] + .3, 0, c[2])), 'Root')]
BONES += [(f'Band{i}', u(c), u((c[0], 0, c[2] + .3)), 'Body') for i in range(1, 6)]
BONES += [('Visor', u(c), u((c[0] + .3, 0, c[2] + .2)), 'Body')]
for name, (x, y) in zip(('LegFL', 'LegFR', 'LegBL', 'LegBR'), FEET):
    BONES.append((name, u((x * .8, y * .8, .25)), u((x * 1.25, y * 1.25, 0)), 'Root'))
fig = Rigged(body, 'Thornling', triangles=99999, bones=BONES, rigid='keep')
LEGS = ('FL', 'FR', 'BL', 'BR')
BANDS = [f'Band{i}' for i in range(1, 6)]


def pose(lean=0, roll=0, spin=0, tuck=0.0, swell=1.0, squash=1.0, visor=0.0, open_=0.0, core=1.0, at=(0, 0, 0), legs=None):
    """spin: the ball turns forward like a wheel; roll: onto its side; tuck: the feet drawn in; swell: the ball grows
    (thorns out); visor: 0 up, 1 shut over the eyes; open_: the bands spring open and tip away (death); core: its size."""
    q, s = squash, swell
    t = max(.05, 1 - tuck)
    turns = {'Body': (roll, lean + spin, 0), 'Visor': (0, 50 * visor, 0)}
    shrink = core ** .5
    scales = {'Root': (1 / q ** .5, q, 1 / q ** .5), 'Body': (s * shrink,) * 3}
    for i, b in enumerate(BANDS):
        turns[b] = ((-1) ** i * 70 * open_, (i - 2) * 25 * open_, 0)
        scales[b] = ((1 + .35 * open_) / shrink,) * 3        # the rings spring open, never past 1.5 his size
    for leg in LEGS:
        turns['Leg' + leg] = (0, (legs or {}).get(leg, 0), 0)
        scales['Leg' + leg] = (t, t, t)
    return dict(at=at, turns=turns, scales=scales)


fig.clip('Idle', 1.6, [(0, pose()), (.35, pose(squash=.95, swell=1.03, visor=.15)), (.7, pose(lean=6, squash=1.02))], loop=True)


def walk_keys(n=8, swing=26):
    keys = []
    for i in range(n):
        t = i / n
        a = math.sin(2 * math.pi * t) * swing
        h = abs(math.sin(2 * math.pi * t))
        keys.append((t, pose(lean=6, squash=1 - .05 * h, at=(0, 0, .02 * h), legs={'FL': a, 'BR': a, 'FR': -a, 'BL': -a})))
    return keys


fig.clip('Walk', .6, walk_keys(), loop=True)
CURLED = pose(tuck=1, squash=.94, lean=-8, visor=1)
fig.clip('RollWind', .7, [(0, pose()), (.45, pose(tuck=.7, squash=.88, lean=-14, visor=.8)), (1, CURLED)])
fig.clip('Roll', .5, [(i / 4, pose(tuck=1, visor=1, spin=90 * i, at=(0, 0, -.02))) for i in range(5)], loop=True)
fig.clip('Burst', 1.3, [
    (0, pose()),
    (.3, pose(swell=1.12, squash=.9, lean=-4, visor=.5)),
    (.42, pose(swell=1.08, squash=.92, lean=4, visor=.5)),
    (.5, pose(swell=1.14, squash=.9, lean=-4, visor=.6)),
    (.56, pose(swell=1.34, squash=1.06, at=(0, 0, .05))),
    (.7, pose(swell=1.2)),
    (1, pose()),
], hit=.56, done=.62, end=.9)
fig.clip('Hurt', .5, [(0, pose()), (.3, pose(lean=-24, squash=.86, visor=.4, at=(-.05, 0, 0))), (1, pose())])
fig.clip('Thrown', 1.0, [
    (0, pose()),
    (.3, pose(tuck=.8, visor=1, roll=90, at=(0, -.1, .3))),
    (.6, pose(tuck=.8, visor=1, roll=200, at=(0, -.25, .05))),
    (1, pose(tuck=.4, visor=.4, roll=180, at=(0, -.3, 0), squash=.92)),
])
fig.clip('Death', 1.4, [(0, pose()), (.3, pose(open_=.45, squash=.9)), (1, pose(open_=1, core=.15, tuck=1, squash=.8))])

fig.write(OUT, 'thornling', {'tall': TALL}, texture=256, quality=80)
