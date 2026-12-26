"""Builds public/ringer.glb: the Ringer, the cave's blind bat whose head is a bell, made whole here in Blender from
clean parts (no scan: a bell and glass wings are cleaner built than scanned).

Runs inside Blender 5.1, without a window:

  blender -b -P tools/ringer.py -- public/ringer.glb

What it is, after the accepted picture of the new foes (the size of a dog, about .9 m tall in flight): a small dark
plum body; for a head a pale stone bell opening ahead and a little down, a carved band round it, its inside dark
violet with a clapper that glows (`_sick` 1); no eyes; two bat wings, each an arm of three bony fingers with panes of
violet glass between them (`_glass` 1); two clawed legs tucked under it, a short tail. One material `Props` of plain
vertex colours.

Its motions: Idle (it hovers, wings beating slowly), Fly (a quick flapping loop; the game moves it), Cry (it throws its
bell up and rings: the clapper swings, the bell shivers; the game sends the sound), Dive (it folds and swoops, bell
first), Hurt, Thrown (it tumbles) and Death (it falls, wings folding, and crumbles to ash). Blow table and height in
the scene's extras `ringer`.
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
TALL = .9
BODY = (.42, .27, .4)
BODY_DARK = (.28, .17, .27)
BELL = (.78, .74, .68)
BAND = (.6, .56, .52)
INSIDE = (.16, .08, .24)
CLAP = (.66, .38, 1.0)
BONE = (.5, .38, .48)
GLASS = (.7, .55, .98)
CLAW = (.82, .76, .68)

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.color.new('Col')
layers = {n: bm.verts.layers.float.new(n) for n in ('_sick', '_glass')}
OWNER = {}


def tag(verts, bone, colour, sick=0.0, glass=0.0):
    for v in verts:
        v[layers['_sick']], v[layers['_glass']] = sick, glass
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


def lathe(c, axis, profile, n=14):
    """A closed solid of revolution about axis from c: profile [(along, radius)] out and back."""
    a, b = frame(axis)
    rows = [[c + axis * s + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * r for k in range(n)] for s, r in profile]
    return grid(rows, closed=True)


def tube(path, radii, n=6):
    rows = []
    for i, p in enumerate(path):
        a, b = frame(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        rows.append([p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * radii[i] for k in range(n)])
    return grid(rows, closed=True)


def blob(c, r, squash=(1, 1, 1), n=10, m=7):
    rows = [[c + Vector((r * squash[0] * math.sin(math.pi * j / m) * math.cos(2 * math.pi * i / n),
                         r * squash[1] * math.sin(math.pi * j / m) * math.sin(2 * math.pi * i / n),
                         r * squash[2] * math.cos(math.pi * j / m))) for i in range(n)] for j in range(1, m)]
    vs = grid(rows, closed=True, cap=False)
    top, bottom = bm.verts.new(c + Vector((0, 0, r * squash[2]))), bm.verts.new(c - Vector((0, 0, r * squash[2])))
    for i in range(n):
        bm.faces.new((vs[(i + 1) % n], vs[i], top))
        bm.faces.new((vs[-n + i], vs[-n + (i + 1) % n], bottom))
    return vs + [top, bottom]


# The body, a short neck, the tail.
BODY_C = Vector((-.22, 0, .55))
tag(blob(BODY_C, .22, (1.3, .9, .95)), 'Body', BODY)
tag(tube([Vector((-.46, 0, .52)), Vector((-.6, 0, .46)), Vector((-.68, 0, .38))], [.06, .04, .015], n=5), 'Tail', BODY_DARK)
# The bell: its crown at the neck, opening ahead and a little down.
BELL_C = Vector((-.02, 0, .58))
AXIS = Vector((1, 0, -.35)).normalized()
outer = [(0, .015), (.012, .075), (.04, .11), (.1, .125), (.18, .135), (.26, .16), (.32, .2), (.37, .25), (.395, .275)]
inner = [(.385, .25), (.33, .19), (.22, .125), (.09, .07)]
tag(lathe(BELL_C, AXIS, outer + inner, n=12), 'Head', BELL)
tag(lathe(BELL_C + AXIS * .2, AXIS, [(-.012, .162), (.02, .176), (.052, .168)], n=12), 'Head', BAND)
tag(lathe(BELL_C, AXIS, [(.06, .02), (.07, .085), (.3, .17), (.33, .17), (.32, .02)], n=12), 'Head', INSIDE)
tag(tube([BELL_C + AXIS * .08, BELL_C + AXIS * .22], [.012, .012], n=4), 'Clapper', INSIDE)
tag(blob(BELL_C + AXIS * .26, .045, n=6, m=4), 'Clapper', CLAP, sick=1.0)
# The wings: an arm and three fingers each, violet glass between them.
WINGS = {}
for side, s in (('L', 1), ('R', -1)):
    shoulder = Vector((-.16, s * .12, .66))
    elbow = Vector((-.2, s * .5, .86))
    wrist = Vector((-.32, s * .78, .8))
    tips = [Vector((-.04, s * 1.3, .96)), Vector((-.44, s * 1.28, .6)), Vector((-.72, s * .95, .46))]
    WINGS[side] = (shoulder, elbow, wrist)
    tag(tube([shoulder, elbow, wrist], [.035, .03, .025], n=5), f'Wing{side}1', BONE)
    for t in tips:
        tag(tube([wrist, wrist.lerp(t, .5) + Vector((0, 0, .03)), t], [.02, .015, .006], n=4), f'Wing{side}2', BONE)
    # Panes: between the arm and the first finger, and between each pair of fingers; each a thin closed plate.
    edges = [[shoulder, elbow, wrist]] + [[wrist, wrist.lerp(t, .5) + Vector((0, 0, .03)), t] for t in tips] + [[wrist, Vector((-.46, s * .3, .56)), Vector((-.4, s * .12, .58))]]
    for i, (e0, e1) in enumerate(zip(edges, edges[1:])):
        bone = f'Wing{side}1' if i == 0 else f'Wing{side}2'
        rows = []
        for u in np.linspace(.0, 1, 4):
            p0 = e0[0].lerp(e0[1], u * 2) if u < .5 else e0[1].lerp(e0[2], u * 2 - 1)
            p1 = e1[0].lerp(e1[1], u * 2) if u < .5 else e1[1].lerp(e1[2], u * 2 - 1)
            row = [p0.lerp(p1, w) - Vector((0, 0, .04 * math.sin(math.pi * w) * u)) for w in np.linspace(.05, .95, 4)]
            rows.append(row)
        up = [[p + Vector((0, 0, .008)) for p in row] for row in rows]
        dn = [[p - Vector((0, 0, .008)) for p in row] for row in rows]
        tag(grid([a + list(reversed(b)) for a, b in zip(up, dn)], closed=True), bone, GLASS, glass=1.0)
# Two clawed legs tucked under the body.
LEGS = {}
for side, s in (('L', 1), ('R', -1)):
    hip = Vector((-.28, s * .09, .44))
    foot = Vector((-.22, s * .12, .26))
    LEGS[side] = (hip, foot)
    tag(tube([hip, Vector((-.32, s * .12, .34)), foot], [.06, .045, .035], n=5), f'Leg{side}', BODY_DARK)
    for k in (-1, 0, 1):
        tag(tube([foot, foot + Vector((.07, k * .04, -.07))], [.014, .003], n=4), f'Leg{side}', CLAW)

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
order = list(bm.verts)
owners = [OWNER.get(v, 'Body') for v in order]
me = bpy.data.meshes.new('RingerBody')
bm.to_mesh(me)
bm.free()
body = bpy.data.objects.new('RingerBody', me)
bpy.context.scene.collection.objects.link(body)
mat = bpy.data.materials.new('Props')
mat.use_nodes = True
node = mat.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name = 'Col'
mat.node_tree.links.new(node.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
me.materials.append(mat)
for p in me.polygons:
    p.use_smooth = True
print('TRIANGLES', len(me.polygons))
for name in sorted(set(owners)):
    g = body.vertex_groups.new(name=name)
    g.add([i for i, o in enumerate(owners) if o == name], 1.0, 'REPLACE')
zs = [v.co.z for v in me.vertices]
low, high = min(zs), max(zs)


def u(p):
    return tuple((np.array(p, float) - (0, 0, low)) / (high - low))


BONES = [('Root', u((0, 0, low)), u((0, 0, low + .2)), None), ('Body', u(BODY_C), u(BODY_C + Vector((.2, 0, 0))), 'Root'),
         ('Head', u(BELL_C), u(BELL_C + AXIS * .3), 'Body'), ('Clapper', u(BELL_C + AXIS * .08), u(BELL_C + AXIS * .26), 'Head'),
         ('Tail', u((-.46, 0, .52)), u((-.68, 0, .38)), 'Body')]
for side, (shoulder, elbow, wrist) in WINGS.items():
    BONES += [(f'Wing{side}1', u(shoulder), u(wrist), 'Body'), (f'Wing{side}2', u(wrist), u(wrist + (wrist - shoulder).normalized() * .3), f'Wing{side}1')]
for side, (hip, foot) in LEGS.items():
    BONES.append((f'Leg{side}', u(hip), u(foot), 'Body'))
fig = Rigged(body, 'Ringer', triangles=99999, bones=BONES, rigid='keep')


def pose(beat=0.0, fold=0.0, pitch=0, roll=0, bell=0, ring=0, clap=0, tuck=0.0, at=(0, 0, 0), size=1.0):
    """beat: the wings' stroke (+1 down .. -1 up); fold: wings drawn in; pitch: nose down (+); bell: the bell tips up (-)
    or down (+); ring: the bell shivers; clap: the clapper swings; tuck: legs drawn up; size: all of it (death)."""
    turns = {'Body': (roll, pitch, 0), 'Head': (ring, bell, 0), 'Clapper': (0, clap, 0), 'Tail': (0, -10 * beat, 0)}
    for side, s in (('L', 1), ('R', -1)):
        turns[f'Wing{side}1'] = (-s * (40 * beat - 60 * fold), 0, s * 30 * fold)
        turns[f'Wing{side}2'] = (-s * (20 * beat - 70 * fold), 0, s * 40 * fold)
        turns[f'Leg{side}'] = (0, -50 * tuck, 0)
    return dict(turns=turns, at=tuple(c / (high - low) for c in at), scales={'Root': (size, size, size)})


def flap(n, beat, lift, pitch=0, base=0.0, **more):
    return [(i / n, pose(beat=base + beat * math.cos(2 * math.pi * i / n), pitch=pitch, at=(0, 0, lift * math.sin(2 * math.pi * i / n)), **more))
            for i in range(n)]


fig.clip('Idle', 1.2, flap(8, .35, .03, base=-.45, tuck=.3), loop=True)   # wings held high: its claws are its lowest point
fig.clip('Fly', .5, flap(6, 1.0, .05, pitch=10, tuck=.8), loop=True)
fig.clip('Cry', 1.4, [(0, pose(tuck=.3)), (.3, pose(beat=.9, bell=-35, pitch=-14, tuck=.3, at=(0, 0, .08))),
                      (.45, pose(beat=-.6, bell=-40, ring=8, clap=40, pitch=-16, tuck=.3, at=(0, 0, .1))),
                      (.55, pose(beat=.4, bell=-40, ring=-8, clap=-40, pitch=-16, tuck=.3, at=(0, 0, .1))),
                      (.65, pose(beat=-.4, bell=-38, ring=6, clap=30, pitch=-14, tuck=.3, at=(0, 0, .09))),
                      (1, pose(tuck=.3))], hit=.45, done=.7, end=.95)
fig.clip('Dive', 1.0, [(0, pose(tuck=.5)), (.3, pose(beat=1, pitch=-10, tuck=.8, at=(0, 0, .12))),
                       (.55, pose(fold=1, pitch=50, bell=10, tuck=1, at=(.5, 0, -.2))), (.75, pose(fold=.6, pitch=30, tuck=1, at=(.8, 0, -.3))),
                       (1, pose(tuck=.5))], hit=.6, done=.75, end=.95)
fig.clip('Hurt', .5, [(0, pose(tuck=.3)), (.3, pose(beat=.8, pitch=-25, roll=12, ring=10, tuck=.6, at=(-.08, 0, .04))), (1, pose(tuck=.3))])
fig.clip('Thrown', 1.0, [(0, pose(tuck=.3)), (.3, pose(fold=.4, pitch=-120, roll=30, at=(-.3, 0, .2))),
                         (.6, pose(fold=.6, pitch=-240, roll=50, at=(-.6, 0, .1))), (1, pose(fold=.3, pitch=-360, at=(-.7, 0, 0)))])
fig.clip('Death', 1.6, [(0, pose(tuck=.3)), (.35, pose(fold=.7, pitch=40, roll=25, tuck=1, at=(0, 0, -.25))),
                        (.6, pose(fold=1, pitch=70, roll=40, tuck=1, at=(0, 0, -.5))), (1, pose(fold=1, pitch=80, tuck=1, size=.1, at=(0, 0, -.55)))])
fig.write(OUT, 'ringer', {'tall': TALL}, texture=256, quality=80)
