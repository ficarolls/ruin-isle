"""Builds public/digger.glb: the Digger, the cave's mole-like brute, made whole here in Blender from clean parts (its
roof-tile shell and shovel claws are cleaner built than scanned).

Runs inside Blender 5.1, without a window:

  blender -b -P tools/digger.py -- public/digger.glb

What it is, after the accepted picture of the new foes (about 1.4 m high, hunched, 2 m long): a heavy dark plum body
with a mole's round back under a shell of slate roof tiles in rows; a low head with a pale bony snout like a beak and two
small violet eyes (`_sick` 1, `_eyes` 1); two enormous pale shovel claws on thick arms; short hind legs; a few violet
cracks on its skin (`_sick` 1); between its claws a lump of ore with violet crystals in it. One material `Props` of
plain vertex colours.

Its motions: Idle (it breathes, claws scraping), Walk (a heavy knuckle walk on its claws), Dive (it digs in nose first
and sinks out of sight; the game raises its heap of earth), Rise (it bursts up out of the ground, claws high), Swipe (a
wide claw sweep), Slam (both claws high, down on the ground), Hurt, Thrown (it rolls on its back) and Death (it slumps and
crumbles to ash). Blow table and height in the scene's extras `digger`.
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
TALL = 1.4
SKIN = (.4, .26, .36)
SKIN_DARK = (.28, .17, .25)
TILE = ((.34, .35, .47), (.28, .29, .4))
BONE = (.84, .78, .7)
EYE = (.66, .38, 1.0)
CRACK = (.55, .3, .85)
ORE = (.38, .34, .36)
CRYSTAL = (.62, .5, .98)

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.color.new('Col')
layers = {n: bm.verts.layers.float.new(n) for n in ('_sick', '_eyes')}
OWNER = {}
rng = np.random.default_rng(6)


def tag(verts, bone, colour, sick=0.0, eyes=0.0):
    for v in verts:
        v[layers['_sick']], v[layers['_eyes']] = sick, eyes
        OWNER[v] = bone
    for f in {f for v in verts for f in v.link_faces}:
        for loop in f.loops:
            if loop.vert in verts:
                loop[col] = (*colour, 1)


def grid(rows, closed=False, cap=True):
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n if closed else n - 1):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if closed and cap:
        bm.faces.new(list(reversed(vs[0])))
        bm.faces.new(vs[-1])
    return [v for row in vs for v in row]


def frame(axis):
    axis = axis.normalized()
    a = axis.cross(Vector((0, 0, 1)) if abs(axis.z) < .9 else Vector((1, 0, 0))).normalized()
    return a, axis.cross(a)


def lathe(c, axis, profile, n=12, squash=1.0):
    a, b = frame(axis)
    rows = [[c + axis * s + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n) * squash) * r for k in range(n)] for s, r in profile]
    return grid(rows, closed=True)


def tube(path, radii, n=6):
    rows = []
    for i, p in enumerate(path):
        a, b = frame(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        rows.append([p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * radii[i] for k in range(n)])
    return grid(rows, closed=True)


def slab(c, size, normal, ahead, thick=.05, n=6, bend=.0):
    """A rounded flat slab (a tile, a claw blade) of size (along ahead, across), lying on normal."""
    normal, ahead = normal.normalized(), ahead.normalized()
    across = normal.cross(ahead).normalized()
    ahead = across.cross(normal).normalized()
    rows = []
    for j in range(4):
        t = (j / 3) * 2 - 1
        ring = []
        for k in range(n):
            a = 2 * math.pi * k / n
            p = c + ahead * (math.cos(a) * size[0] / 2) + across * (math.sin(a) * size[1] / 2) + normal * (t * thick / 2 - bend * math.cos(a) ** 2)
            ring.append(p)
        rows.append(ring)
    return grid([rows[0], rows[3]], closed=True)


# The body: a hunched mole's barrel, broad over the shoulders, its back round.
TAIL, SHOULDER = Vector((-.85, 0, .45)), Vector((.25, 0, .82))
SPINE = (SHOULDER - TAIL).normalized()
PROFILE = [(0, .1), (.15, .32), (.4, .5), (.65, .56), (.85, .5), (1.0, .32), (1.08, .1)]
L = (SHOULDER - TAIL).length
tag(lathe(TAIL, SPINE, [(t * L, r) for t, r in PROFILE], n=12, squash=.85), 'Body', SKIN)
# The shell: four rows of slate roof tiles over the back, each row overlapping the one behind it.
# The tiles grow from the rump to the shoulders and lie tight, overlapping like a roof.
for row, (t, k_size, count) in enumerate(((.2, .55, 6), (.34, .68, 6), (.49, .8, 5), (.65, .92, 5), (.82, 1.0, 4))):
    r = float(np.interp(t, [p[0] for p in PROFILE], [p[1] for p in PROFILE]))
    c0 = TAIL.lerp(SHOULDER, t)
    for k, ang in enumerate(np.linspace(-1.15, 1.15, count) + (.1 if row % 2 else 0)):
        normal = Vector((0, math.sin(ang), math.cos(ang) * .85))
        c = c0 + normal.normalized() * (r * .99) + SPINE * .02
        tag(slab(c, (.34 * k_size, (.36 * r / .5 + .05) * k_size), normal + SPINE * .45, SPINE, thick=.05, n=6, bend=.015), 'Body', TILE[(row + k) % 2])
# The head, low and forward, a pale bony snout like a beak, two small violet eyes.
HEAD = Vector((.48, 0, .72))
tag(lathe(HEAD - Vector((.16, 0, 0)), Vector((1, 0, -.25)), [(0, .1), (.08, .26), (.2, .27), (.3, .2), (.36, .08)], n=10), 'Head', SKIN_DARK)
tag(lathe(HEAD + Vector((.12, 0, -.03)), Vector((1, 0, -.6)), [(0, .16), (.1, .15), (.24, .09), (.34, .02)], n=8, squash=.8), 'Head', BONE)
for s in (1, -1):
    eye = lathe(HEAD + Vector((.12, s * .19, .08)), Vector((.6, s, .1)), [(0, .01), (.015, .035), (.03, .01)], n=6)
    tag(eye, 'Head', EYE, sick=1.0, eyes=1.0)
# Two enormous shovel claws on thick arms.
ARMS = {}
for side, s in (('L', 1), ('R', -1)):
    shoulder = Vector((.22, s * .42, .7))
    elbow = Vector((.42, s * .6, .45))
    wrist = Vector((.62, s * .55, .22))
    ARMS[side] = (shoulder, elbow, wrist)
    tag(tube([shoulder, elbow, wrist], [.2, .17, .15], n=8), f'Arm{side}1', SKIN)
    tag(lathe(wrist - Vector((.03, 0, 0)), Vector((1, 0, -.3)), [(0, .08), (.04, .19), (.12, .2), (.17, .1)], n=8), f'Arm{side}2', SKIN_DARK)
    for f, spread in enumerate((-.17, 0, .17)):            # three great blades fused into a shovel
        base = wrist + Vector((.1, s * spread, -.02))
        tip = base + Vector((.6, s * spread * .8, -.32))
        blade = lathe(base, tip - base, [(0, .11), (.2, .13), (.45, .085), ((tip - base).length, .012)], n=6, squash=.42)
        tag(blade, f'Arm{side}2', BONE)
# Short hind legs.
LEGS = {}
for side, s in (('L', 1), ('R', -1)):
    hip = Vector((-.5, s * .32, .38))
    foot = Vector((-.45, s * .4, .06))
    LEGS[side] = (hip, foot)
    tag(tube([hip, foot], [.14, .11], n=7), f'Leg{side}', SKIN_DARK)
    for k in (-1, 0, 1):
        tag(lathe(foot + Vector((.05, k * .05, -.02)), Vector((1, 0, -.4)), [(0, .03), (.06, .025), (.1, .003)], n=5), f'Leg{side}', BONE)
# Violet cracks on its skin: thin raised seams on the flanks.
for s in (1, -1):
    for j in range(2):
        t0 = rng.uniform(.3, .7)
        path = []
        for t in np.linspace(-1, 1, 5):
            tt = t0 + .06 * t
            r = float(np.interp(tt, [p[0] for p in PROFILE], [p[1] for p in PROFILE]))
            ang = s * (1.25 + .18 * t + .1 * j)
            path.append(TAIL.lerp(SHOULDER, tt) + Vector((0, math.sin(ang), math.cos(ang) * .85)).normalized() * (r * .9) + Vector((0, 0, -.12 * j)))
        tag(tube(path, [.018] * 5, n=4), 'Body', CRACK, sick=1.0)
# A lump of ore between its claws, violet crystals in it (it stays where it lies: on the root).
ORE_C = Vector((1.05, 0, .1))
tag(lathe(ORE_C - Vector((0, 0, .1)), Vector((0, 0, 1)), [(0, .14), (.1, .2), (.18, .15), (.24, .04)], n=7), 'Ore', ORE)
for k, (dx, dy, h) in enumerate(((0, 0, .24), (.06, .08, .16), (-.05, -.07, .14))):
    base = ORE_C + Vector((dx, dy, .08))
    up = Vector((dx * 2, dy * 2, 1)).normalized()
    tag(lathe(base, up, [(0, .04), (h * .8, .045), (h, .0)], n=5), 'Ore', CRYSTAL, sick=1.0)

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
order = list(bm.verts)
owners = [OWNER.get(v, 'Body') for v in order]
me = bpy.data.meshes.new('DiggerBody')
bm.to_mesh(me)
bm.free()
body = bpy.data.objects.new('DiggerBody', me)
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
for name in sorted(set(owners)):
    g = body.vertex_groups.new(name=name)
    g.add([i for i, o in enumerate(owners) if o == name], 1.0, 'REPLACE')
zs = [v.co.z for v in me.vertices]
low, high = min(zs), max(zs)
H = high - low


def u(p):
    return tuple((np.array(p, float) - (0, 0, low)) / H)


BODY_C = TAIL.lerp(SHOULDER, .55)
BONES = [('Root', u((0, 0, low)), u((0, 0, low + .2)), None), ('Body', u(BODY_C), u(BODY_C + SPINE * .3), 'Root'),
         ('Head', u(HEAD - Vector((.12, 0, 0))), u(HEAD + Vector((.3, 0, -.1))), 'Body'),
         ('Ore', u(ORE_C - Vector((0, 0, .1))), u(ORE_C + Vector((0, 0, .2))), 'Root')]
for side, (shoulder, elbow, wrist) in ARMS.items():
    BONES += [(f'Arm{side}1', u(shoulder), u(wrist), 'Body'), (f'Arm{side}2', u(wrist), u(wrist + Vector((.4, 0, -.2))), f'Arm{side}1')]
for side, (hip, foot) in LEGS.items():
    BONES.append((f'Leg{side}', u(hip), u(foot), 'Body'))
fig = Rigged(body, 'Digger', triangles=99999, bones=BONES, rigid='keep')


def pose(pitch=0, roll=0, yaw=0, nod=0, arms=((0, 0), (0, 0)), claws=(0, 0), legs=(0, 0), at=(0, 0, 0), size=1.0, ore=1.0):
    """pitch: nose down (+); arms: per side (raise ahead, swing out) degrees; claws: each claw curls (+ down);
    legs: each leg swings ahead; at: metres; size: all of it (death); ore: the ore lump's size (0 when it is not there)."""
    turns = {'Body': (roll, pitch, yaw), 'Head': (0, nod, 0)}
    for (side, s), (raise_, out), curl, leg in zip((('L', 1), ('R', -1)), arms, claws, legs):
        turns[f'Arm{side}1'] = (-s * out, -raise_, 0)
        turns[f'Arm{side}2'] = (0, curl, 0)
        turns[f'Leg{side}'] = (0, -leg, 0)
    return dict(turns=turns, at=tuple(c / H for c in at), scales={'Root': (size,) * 3, 'Ore': (max(ore, .001),) * 3})


fig.clip('Idle', 2.0, [(0, pose()), (.5, pose(pitch=-3, nod=-4, arms=((6, 0), (4, 0)), claws=(8, 4), at=(0, 0, .02)))], loop=True)
fig.clip('Walk', 1.0, [(s, pose(roll=4 * math.sin(2 * math.pi * s), yaw=5 * math.sin(2 * math.pi * s),
                                 arms=((22 * math.sin(2 * math.pi * s), 4), (-22 * math.sin(2 * math.pi * s), 4)),
                                 legs=(-18 * math.sin(2 * math.pi * s), 18 * math.sin(2 * math.pi * s)), at=(0, 0, .03 * abs(math.sin(2 * math.pi * s)))))
                       for s in np.linspace(0, 1, 8, endpoint=False)], loop=True)
fig.clip('Dive', 1.4, [(0, pose()), (.3, pose(pitch=30, nod=20, arms=((60, 10), (60, 10)), claws=(30, 30), at=(.1, 0, 0))),
                       (.6, pose(pitch=55, nod=30, arms=((80, 20), (80, 20)), claws=(40, 40), at=(.3, 0, -.6), ore=0)),
                       (1, pose(pitch=60, nod=30, arms=((80, 20), (80, 20)), claws=(40, 40), at=(.4, 0, -1.6), ore=0))])
fig.clip('Rise', 1.2, [(0, pose(pitch=-30, nod=-20, arms=((120, 30), (120, 30)), claws=(-20, -20), at=(0, 0, -1.5), ore=0)),
                       (.45, pose(pitch=-25, nod=-22, arms=((130, 35), (130, 35)), claws=(-30, -30), at=(0, 0, .15), ore=0)),
                       (.7, pose(pitch=-10, arms=((90, 20), (90, 20)), at=(0, 0, .05), ore=0)), (1, pose(ore=0))])
fig.clip('Swipe', 1.1, [(0, pose()), (.35, pose(yaw=20, roll=-6, arms=((40, 60), (10, 0)), claws=(-20, 0))),
                        (.5, pose(yaw=-25, roll=8, arms=((50, -30), (10, 0)), claws=(30, 0))), (1, pose())], hit=.48, done=.6, end=.9)
fig.clip('Slam', 1.4, [(0, pose()), (.4, pose(pitch=-25, nod=-15, arms=((140, 20), (140, 20)), claws=(-30, -30), at=(0, 0, .1))),
                       (.55, pose(pitch=20, nod=15, arms=((30, 10), (30, 10)), claws=(40, 40), at=(.1, 0, -.05))),
                       (.7, pose(pitch=18, nod=12, arms=((28, 10), (28, 10)), claws=(38, 38), at=(.1, 0, -.05))), (1, pose())], hit=.55, done=.7, end=.95)
fig.clip('Hurt', .6, [(0, pose()), (.3, pose(pitch=-14, roll=8, nod=-12, arms=((30, 20), (20, 10)), at=(-.1, 0, .03))), (1, pose())])
fig.clip('Thrown', 1.2, [(0, pose()), (.3, pose(pitch=-70, roll=40, at=(-.3, 0, .3))), (.6, pose(pitch=-160, roll=90, at=(-.6, 0, .4))),
                         (1, pose(pitch=-180, roll=180, at=(-.8, 0, .9)))])
fig.clip('Death', 1.6, [(0, pose()), (.4, pose(pitch=25, roll=15, nod=25, arms=((-10, 30), (-10, 30)), at=(0, 0, -.1))),
                        (1, pose(pitch=30, roll=20, nod=30, size=.1, at=(0, 0, -.15)))])
fig.write(OUT, 'digger', {'tall': TALL}, texture=256, quality=80, quantize=True)
