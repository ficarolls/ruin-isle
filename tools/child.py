"""Builds public/villager-child.glb: the Hearth's small child in a hooded blue-grey coat far too big for them, up on
tiptoe to see; our own Tripo model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/child.py -- child-rigged.glb public/villager-child.glb

- child-rigged.glb: the rigged child from Tripo Studio (rigged model from base 01a2b1cc-f8ed-7172-97e5-b31c6f2323e7,
  made from our own four views of the accepted sheet of the villagers, Mixamo skeleton), exported as GLB and decoded
  from Meshopt first: npx @gltf-transform/cli copy child-rigged.meshopt.glb child-rigged.glb

A villager: one skinned body `ChildBody` (one material, a 1024 texture, at most 4 000 triangles, at most 40 bones) with
eyes of their own (tools/folk.py) and two bones in the coat's skirt, CoatFront and CoatBack, so its hem swings. Motions:
stone (one frame: on tiptoe, a hand shading the eyes; the game greys them), look (up on tiptoe, peering one way and the
other), run (a loop in place, no root motion, the hem flying), roll (one second, a tumble like the hero's roll). Their
height is in the scene's extras `child`.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import M, Figure, but, gait  # noqa: E402
from finish_glb import finish_glb  # noqa: E402
from folk import blink, eyes, slim, wrap  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TRIANGLES = 3500                                         # the eyes and lids bring about 450 more: 4 000 in all


def hem(fig):
    """CoatFront and CoatBack hang from the hips; the coat's skirt below the hips follows them more the lower it is
    (none at the hips, most at the hem), the boots under it stay on the legs."""
    import bpy
    from mathutils import Vector
    rig, body = fig.rig, fig.body
    hips = rig.matrix_world @ fig.bones[M + 'Hips'].head_local
    zs = [v.co.z for v in body.data.vertices]
    boot = min(zs) + (hips.z - min(zs)) * .28            # the boot tops: under this the legs alone
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    inv = rig.matrix_world.inverted()
    for name, ahead in ((M + 'CoatFront', 1), (M + 'CoatBack', -1)):
        b = rig.data.edit_bones.new(name)
        b.head = inv @ (hips + Vector((ahead * .02, 0, 0)))
        b.tail = inv @ (hips + Vector((ahead * .06, 0, -(hips.z - boot))))
        b.parent = rig.data.edit_bones[M + 'Hips']
    bpy.ops.object.mode_set(mode='OBJECT')
    groups = {n: body.vertex_groups.new(name=n) for n in (M + 'CoatFront', M + 'CoatBack')}
    legs = {g.index for g in body.vertex_groups if 'UpLeg' in g.name or g.name.endswith('Leg')}
    moved = 0
    for v in body.data.vertices:
        if not (boot < v.co.z < hips.z):
            continue
        share = ((hips.z - v.co.z) / (hips.z - boot)) ** 1.2 * .8
        side = max(0.0, min(1.0, .5 + (v.co.x - hips.x) * 12))   # front of the coat to CoatFront, back to CoatBack
        leg = sum(e.weight for e in v.groups if e.group in legs)
        if leg <= 0:
            continue
        for e in v.groups:
            e.weight *= 1 - share
        groups[M + 'CoatFront'].add([v.index], share * side, 'REPLACE')
        groups[M + 'CoatBack'].add([v.index], share * (1 - side), 'REPLACE')
        moved += 1
    print('HEM on', moved, 'points')


def prepare(fig):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(fig.body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(fig.body.data)
    bm.free()
    fig.thin(TRIANGLES)
    slim(fig)
    # The hood's shadow and their dark fringe crowd the eyes: their middles, read off the face map (.local tool), given.
    eyes(fig, hint=((.048, .80), (-.048, .80)), share=.5, tall=.78)
    hem(fig)


fig = Figure(SOURCE, 'Child', triangles=99999, prepare=prepare)
wrap(fig)
plain = fig.key


SKIRT = None                                             # a function of the frame, while a gait is keyed


def key(frame, skirt=(0, 0), spin=0, **pose):
    """skirt: (front, back) swing of the coat's hem in degrees, + outward from the legs; spin: the whole body turned
    head over heels about the hips (the roll)."""
    plain(frame, **pose)
    if spin:
        import bpy
        fig.turn('Hips', 'y', spin)
        low = min(v.co.z for v in fig.body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices)
        hips = fig.pose[M + 'Hips']
        m = hips.matrix.copy()
        m.translation.z -= low - .005                    # the tucked body rolls on the ground, never under it nor above
        hips.matrix = m
        bpy.context.view_layer.update()
        fig.pose[M + 'Hips'].keyframe_insert('rotation_quaternion', frame=frame)
        fig.pose[M + 'Hips'].keyframe_insert('location', frame=frame)
    if SKIRT:
        skirt = SKIRT(frame)
    fig.turn('CoatFront', 'y', -skirt[0])
    fig.turn('CoatBack', 'y', skirt[1])
    for n in ('CoatFront', 'CoatBack'):
        fig.pose[M + n].keyframe_insert('rotation_quaternion', frame=frame)


fig.key = key
STAND = dict(lean=2, neck=-4, left=(4, -28, 4), right=(4, -28, 4), elbows=(-14, -14), curl=(20, 20))
# On tiptoe toward the fire, leaning to it, the right hand flat over the eyes against its light, the left reaching to it.
TIPTOE = dict(lean=7, neck=-12, right=(80, -10, 40), elbows=(-22, -110), left=(42, -18, 8), wrists=(10, -20), curl=(14, 4),
              toes=(34, 34), drop=-.045, skirt=(6, -6))
fig.clip('stone', 1 / 30, [(0, TIPTOE)])
fig.clip('look', 3.0, [
    (0, TIPTOE),
    (.3, but(TIPTOE, look=26, twist=8, skirt=(6, -2))),
    *blink(.5, 3.0, but(TIPTOE, look=26, twist=8)),
    (.8, but(TIPTOE, look=-24, twist=-8, skirt=(2, -6))),
], loop=True)
# The run in place (the game moves them): the hem flies out ahead and kicks behind twice a stride.
SKIRT = lambda f: (16 + 10 * math.cos(4 * math.pi * f / 15), 12 - 10 * math.cos(4 * math.pi * f / 15))
gait(fig, 'run', .5, .3, .1, 14, .03, 40, .03, 8, -80, arms=(28, -16, 10), curl=(40, 40), steps=16)
SKIRT = None
# The roll, as the hero's: tucked small, head over heels once. The feet leave their goals for it (no IK), and the
# hands may go below the hips.
for side in ('Left', 'Right'):
    for bone in ('Leg', 'Foot'):
        for c in fig.pose[M + side + bone].constraints:
            c.influence = 0
TUCK = but(STAND, lean=50, neck=40, left=(70, 0, 40), right=(70, 0, 40), elbows=(-110, -110), curl=(60, 60), guard=False)
fig.clip('roll', 1.0, [
    (0, but(STAND, lean=24, drop=.08, skirt=(10, -6), guard=False)),
    (.15, but(TUCK, drop=.2, spin=40, skirt=(30, 10))),
    (.35, but(TUCK, drop=.12, spin=130, skirt=(40, 30))),
    (.55, but(TUCK, drop=.0, spin=220, skirt=(20, 50))),
    (.75, but(TUCK, drop=.14, spin=300, skirt=(-10, 30))),
    (.9, but(STAND, lean=20, drop=.08, spin=355, skirt=(-14, 10), guard=False)),
    (1, but(STAND, skirt=(0, 0), guard=False)),
])
fig.write(OUT, 'child', {'tall': 1.1}, texture=1024, quality=80, fingers=True)
finish_glb(OUT)                                          # slimmed clips, Meshopt high: as the other cast
