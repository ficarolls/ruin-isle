"""Builds public/crab.glb: the Wrecker Crab of the shore, a crab as tall as a man behind a shield of ship's hull, made
whole here in Blender from clean parts (a shell, planks and a claw are cleaner built than scanned).

Runs inside Blender 5.1, without a window:

  blender -b -P tools/crab.py -- public/crab.glb

What it is, after the accepted picture of the new foes (about 1.7 m to the top of its raised claw, 2 m across): a broad
slate carapace with a ridged rim and two violet eyes under a heavy brow (`_sick`, `_eyes`); six jointed legs with pale
tips; on its right one giant claw, the upper finger on its own bone (`Pincer`), violet cracks in it (`_sick`); on its
left a curved piece of a ship's hull held as a shield: planks, two iron bands, a brass porthole with pale glass. One
material `Props` of plain vertex colours.

Its motions: Idle, Walk (a sideways scuttle; the game moves it), Guard (the shield raised before it), Smash (the claw
high and down), Snip (the pincer snaps ahead), Bash (a shove with the shield), Hurt, Thrown (on its back) and Death (it
sinks and crumbles to ash). Blow table and height in the scene's extras `crab`.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1:][0]
TALL = 1.7
SHELL = (.36, .34, .48)
SHELL_RIM = (.5, .48, .62)
UNDER = (.62, .56, .6)
CLAW = (.82, .76, .68)
LEG = (.4, .36, .48)
EYE = (.66, .38, 1.0)
CRACK = (.55, .3, .85)
WOOD = ((.46, .31, .21), (.4, .27, .18))
IRON = (.24, .24, .27)
BRASS = (.52, .44, .3)
GLASS = (.6, .72, .78)

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.color.new('Col')
layers = {n: bm.verts.layers.float.new(n) for n in ('_sick', '_eyes')}
OWNER = {}


def tag(verts, bone, colour, sick=0.0, eyes=0.0):
    for v in verts:
        v[layers['_sick']], v[layers['_eyes']] = sick, eyes
        OWNER[v] = bone
    for f in {f for v in verts for f in v.link_faces}:
        for loop in f.loops:
            if loop.vert in verts:
                loop[col] = (*colour, 1)


def grid(rows, closed=True, cap=True):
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


def lathe(c, axis, profile, n=10, squash=1.0):
    a, b = frame(axis)
    return grid([[c + axis * s + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n) * squash) * r for k in range(n)]
                 for s, r in profile])


def tube(path, radii, n=6):
    rows = []
    for i, p in enumerate(path):
        a, b = frame(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        rows.append([p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * radii[i] for k in range(n)])
    return grid(rows)


# The carapace: a broad low dome, its rim ridged, a heavy brow over two eyes, a pale underside.
C = Vector((0, 0, .72))
dome = [(-.3, .0), (-.28, .55), (-.12, .82), (.08, .88), (.3, .78), (.48, .52), (.56, .0)]
tag(lathe(C, Vector((0, 0, 1)), dome, n=16, squash=.82), 'Body', SHELL)
tag(lathe(C + Vector((0, 0, -.02)), Vector((0, 0, 1)), [(-.03, .8), (0, .9), (.04, .86)], n=16, squash=.82), 'Body', SHELL_RIM)
tag(lathe(C + Vector((0, 0, -.32)), Vector((0, 0, 1)), [(0, .0), (.02, .55), (.1, .7)], n=12, squash=.82), 'Body', UNDER)
for s in (1, -1):
    tag(lathe(C + Vector((.6, s * .24, .42)), Vector((1, 0, .2)), [(0, .1), (.08, .14), (.18, .06)], n=8), 'Body', SHELL_RIM)
    tag(lathe(C + Vector((.68, s * .24, .36)), Vector((1, s * .3, 0)), [(0, .01), (.035, .065), (.08, .01)], n=6), 'Body', EYE, sick=1.0, eyes=1.0)
# Six jointed legs, three a side, pale tips.
LEGS = {}
for k, x in enumerate((.35, 0, -.35)):
    for side, s in (('L', 1), ('R', -1)):
        hip = C + Vector((x, s * .55, -.2))
        knee = Vector((x * 1.5, s * 1.25, 1.02))           # the knee arches high over the shell's rim
        foot = Vector((x * 1.8, s * 1.6, 0))
        name = f'Leg{"FMH"[k]}{side}'
        LEGS[name] = (hip, knee, foot)
        tag(tube([hip, hip.lerp(knee, .5) + Vector((0, 0, .08)), knee], [.11, .1, .085], n=6), name + '1', LEG)
        tag(tube([knee, knee.lerp(foot, .45) + Vector((0, s * .06, 0)), foot], [.085, .065, .015], n=6), name + '2', LEG)
        tag(tube([knee.lerp(foot, .7), foot], [.05, .012], n=5), name + '2', CLAW)
# The giant claw on its right: a thick arm, a great pincer whose upper finger moves.
SHOULDER, ELBOW, WRIST = C + Vector((.45, -.62, .1)), Vector((.7, -1.2, 1.3)), Vector((1.0, -1.1, 1.62))
tag(tube([SHOULDER, ELBOW, WRIST], [.17, .16, .17], n=8), 'Arm1', SHELL)
palm = WRIST + Vector((.35, 0, .2))
tag(lathe(WRIST - Vector((.05, 0, .02)), (palm - WRIST).normalized(), [(0, .18), (.15, .36), (.42, .42), (.6, .28)], n=10, squash=.75), 'Arm2', SHELL)
lower = lathe(palm + Vector((.12, 0, -.12)), Vector((1, 0, -.35)), [(0, .28), (.35, .24), (.7, .11), (.88, .01)], n=8, squash=.6)
tag(lower, 'Arm2', CLAW)
upper = lathe(palm + Vector((.08, 0, .16)), Vector((1, 0, .25)), [(0, .22), (.35, .2), (.66, .1), (.8, .01)], n=8, squash=.6)
tag(upper, 'Pincer', CLAW)
for k in range(3):
    p0 = WRIST + Vector((.05 + .12 * k, .1 - .1 * k, .1 + .05 * k))
    tag(tube([p0, p0 + Vector((.12, .05, .08)), p0 + Vector((.2, -.02, .16))], [.016, .016, .012], n=4), 'Arm2', CRACK, sick=1.0)
# The shield on its left: a curved piece of a ship's hull, planks, two iron bands, a brass porthole with pale glass.
SH_SHOULDER, SH_ELBOW = C + Vector((.45, .62, 0)), Vector((.75, .95, .62))
tag(tube([SH_SHOULDER, SH_ELBOW], [.11, .1], n=6), 'ShieldArm', SHELL)
SH_C = Vector((1.0, 1.0, .75))
facing = Vector((1, .25, 0)).normalized()
across = Vector((0, 0, 1)).cross(facing).normalized()
for n in range(5):
    y0 = (n - 2) * .22
    rows = []
    for z in np.linspace(-.6, .6, 4):
        bend = .12 * (1 - (y0 / .5) ** 2)
        row = []
        for d in (-.04, .04):
            for yy in (y0 - .1, y0 + .1):
                row.append(SH_C + across * yy + Vector((0, 0, z + .02 * math.sin(n * 2.3))) + facing * (d + bend - .06 * abs(yy)))
        rows.append([row[0], row[1], row[3], row[2]])
    tag(grid(rows), 'Shield', WOOD[n % 2])
for z in (-.35, .35):
    rows = [[SH_C + across * yy + Vector((0, 0, z + dz)) + facing * (.07 + .12 * (1 - (yy / .5) ** 2) - .06 * abs(yy)) for yy in np.linspace(-.55, .55, 7)]
            for dz in (-.04, .04)]
    rows = [r + [p + facing * -.03 for p in reversed(r)] for r in rows]
    tag(grid(rows), 'Shield', IRON)
port = SH_C + facing * .2 + Vector((0, 0, .02))
tag(lathe(port, facing, [(-.02, .15), (.02, .2), (.05, .2), (.06, .15)], n=12), 'Shield', BRASS)
tag(lathe(port, facing, [(0, .0), (.03, .15), (.035, .0)], n=12), 'Shield', GLASS)

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
order = list(bm.verts)
owners = [OWNER.get(v, 'Body') for v in order]
me = bpy.data.meshes.new('CrabBody')
bm.to_mesh(me)
bm.free()
body = bpy.data.objects.new('CrabBody', me)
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
u = lambda p: tuple((np.array(p, float) - (0, 0, low)) / H)
BONES = [('Root', u((0, 0, low)), u((0, 0, low + .2)), None), ('Body', u(C), u(C + Vector((.4, 0, 0))), 'Root'),
         ('Arm1', u(SHOULDER), u(WRIST), 'Body'), ('Arm2', u(WRIST), u(palm + Vector((.4, 0, 0))), 'Arm1'),
         ('Pincer', u(palm + Vector((.08, 0, .16))), u(palm + Vector((.8, 0, .35))), 'Arm2'),
         ('ShieldArm', u(SH_SHOULDER), u(SH_ELBOW), 'Body'), ('Shield', u(SH_ELBOW), u(SH_C), 'ShieldArm')]
for name, (hip, knee, foot) in LEGS.items():
    BONES += [(name + '1', u(hip), u(knee), 'Body'), (name + '2', u(knee), u(foot), name + '1')]
fig = Rigged(body, 'Crab', triangles=99999, bones=BONES, rigid='keep')
TRIPOD = {'LegFL': 0, 'LegMR': 0, 'LegHL': 0, 'LegFR': .5, 'LegML': .5, 'LegHR': .5}


def pose(pitch=0, roll=0, yaw=0, arm=(0, 0), pincer=0, shield=(0, 0), legs=None, at=(0, 0, 0), size=1.0):
    """arm: (raise, swing in) of the claw arm; pincer opens its upper finger (+); shield: (raise, swing in) of the
    shield; legs: {leg: (swing, lift)}; at in metres; size: all of it (death)."""
    turns = {'Body': (roll, pitch, yaw), 'Arm1': (0, -arm[0], arm[1]), 'Pincer': (0, -pincer, 0),
             'ShieldArm': (0, -shield[0], -shield[1])}
    for name, s in TRIPOD.items():
        sw, lift = (legs or {}).get(name, (0, 0))
        side = 1 if name.endswith('L') else -1
        turns[name + '1'] = (side * lift, 0, sw)
    return dict(turns=turns, at=tuple(c / H for c in at), scales={'Root': (size,) * 3})


def scuttle(s, stride=14, lift=14):
    legs = {}
    for name, off in TRIPOD.items():
        p = (s + off) % 1
        legs[name] = (stride * math.cos(2 * math.pi * p), lift * max(0, math.sin(2 * math.pi * p)))
    return legs


fig.clip('Idle', 2.0, [(0, pose(pincer=6)), (.5, pose(pincer=14, arm=(4, 0), shield=(2, 0), at=(0, 0, .02)))], loop=True)
fig.clip('Walk', .8, [(s, pose(roll=3 * math.sin(2 * math.pi * s), legs=scuttle(s), pincer=8, at=(0, 0, .02 * abs(math.sin(4 * math.pi * s)))))
                      for s in np.linspace(0, 1, 8, endpoint=False)], loop=True)
fig.clip('Guard', 1.0, [(0, pose()), (.4, pose(shield=(25, 30), pitch=6, arm=(-10, 0))), (1, pose(shield=(26, 32), pitch=6, arm=(-10, 0)))])
fig.clip('Smash', 1.4, [(0, pose()), (.4, pose(arm=(45, 10), pincer=30, pitch=-10, at=(0, 0, .05))), (.55, pose(arm=(-30, 10), pincer=4, pitch=14, at=(.1, 0, -.04))),
                        (.7, pose(arm=(-28, 10), pincer=4, pitch=12)), (1, pose())], hit=.55, done=.7, end=.95)
fig.clip('Snip', .9, [(0, pose()), (.3, pose(arm=(10, -20), pincer=40, pitch=-4)), (.45, pose(arm=(6, -30), pincer=-4, pitch=6, at=(.15, 0, 0))), (1, pose())],
         hit=.45, done=.55, end=.9)
fig.clip('Bash', 1.0, [(0, pose()), (.35, pose(shield=(10, -10), yaw=10, at=(-.1, 0, 0))), (.5, pose(shield=(20, 25), yaw=-12, at=(.25, 0, 0))), (1, pose())])
fig.clip('Hurt', .6, [(0, pose()), (.3, pose(pitch=-12, roll=8, arm=(20, 10), shield=(14, 0), at=(-.1, 0, .04))), (1, pose())])
fig.clip('Thrown', 1.2, [(0, pose()), (.4, pose(roll=90, at=(0, -.3, .5))), (.7, pose(roll=160, at=(0, -.6, .4))), (1, pose(roll=180, at=(0, -.7, 1.2)))])
fig.clip('Death', 1.6, [(0, pose()), (.4, pose(pitch=12, arm=(-30, 0), shield=(-20, 0), legs={k: (0, -14) for k in TRIPOD}, at=(0, 0, -.2))),
                        (1, pose(pitch=14, size=.1, at=(0, 0, -.25)))])
fig.write(OUT, 'crab', {'tall': TALL}, texture=256, quality=80, quantize=True)
