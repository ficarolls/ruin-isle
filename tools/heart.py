"""Builds public/villager-heart.glb: the Heart, the Hearth's tall thin woman in a long shawl, who waits for someone to
come back; our own Tripo model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/heart.py -- heart-rigged.glb public/villager-heart.glb

- heart-rigged.glb: the rigged Heart from Tripo Studio (rigged model from base 01a2b188-c644-7c28-ae6d-2a8914767bd4,
  made from our own four views of the accepted sheet of the villagers, Mixamo skeleton), exported as GLB and decoded
  from Meshopt first: npx @gltf-transform/cli copy heart-rigged.meshopt.glb heart-rigged.glb

A villager: one skinned body `HeartBody` (one material, a 1024 texture, at most 4 000 triangles, at most 40 bones) with
eyes of her own (tools/folk.py: LeftEye, RightEye and Lids, which the game may also turn to look at the hero), and her
motions: stone (one frame: a hand on her heart, her face lifted to the bridge; the game greys her), wait (she breathes,
looks up at the bridge and blinks), greet (her hand opens toward him). Her height is in the scene's extras `heart`.
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but  # noqa: E402
from finish_glb import finish_glb  # noqa: E402
from folk import blink, eyes, lift, slim, wrap  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TRIANGLES = 3500                                         # the eyes and lids bring about 450 more: 4 000 in all


def prepare(fig):
    import bmesh
    bm = bmesh.new()                                     # welded first: Tripo splits its points along texture seams
    bm.from_mesh(fig.body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(fig.body.data)
    bm.free()
    fig.thin(TRIANGLES)
    slim(fig)
    eyes(fig, share=.6, tall=.93)
    # Her slate coat a step lighter: in the night square she must not vanish (the pale shawl and hair are left alone).
    def coat(rgb):
        hi, lo = rgb.max(-1), rgb.min(-1)
        return (hi > .1) & (hi < .42) & ((hi - lo) < .15 * hi + .01)
    lift(fig, coat, 1.3)
    # The shawl's front hangs from her shoulders, not from her arms: where the hand comes to rest on it, the arms'
    # pull tore little triangles. Its points in front of her chest follow the chest alone.
    names = {g.index: g.name for g in fig.body.vertex_groups}
    chest = fig.body.vertex_groups['mixamorig:Spine2']
    freed = 0
    for v in fig.body.data.vertices:
        if v.co.x > .045 and abs(v.co.y) < .075 and .5 < v.co.z < .82:
            arm = [e for e in v.groups if 'Arm' in names[e.group] or 'Hand' in names[e.group] or 'Shoulder' in names[e.group]]
            moved = sum(e.weight for e in arm)
            if moved > 0:
                for e in arm:
                    e.weight = 0
                chest.add([v.index], moved, 'ADD')
                freed += 1
    print('SHAWL freed from the arms at', freed, 'points')


fig = Figure(SOURCE, 'Heart', triangles=99999, prepare=prepare)
wrap(fig)


def hand_on_heart():
    """Her right hand flat on her heart, by IK: the forearm reaches the wrist's place on her breast (the elbow out to
    her side and down), the hand points up to her left shoulder. Its pull is keyed: 1 while the hand is there."""
    import bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromObject(fig.body, bpy.context.evaluated_depsgraph_get())
    breast = Vector(tree.ray_cast(Vector((2, .012, .665)), Vector((-1, 0, 0)), 4)[0])
    marks = {}
    for name, at in (('Wrist', breast + Vector((.028, -.034, -.022))), ('Elbow', Vector((.03, -.2, .58))),
                     ('Shoulder', Vector((breast.x, .085, .76)))):
        e = bpy.data.objects.new('Heart' + name, None)
        fig.scene.collection.objects.link(e)
        e.location = at
        marks[name] = e
    ik = fig.pose['mixamorig:RightForeArm'].constraints.new('IK')
    ik.target, ik.pole_target, ik.chain_count, ik.pole_angle = marks['Wrist'], marks['Elbow'], 2, -1.5708
    aim = fig.pose['mixamorig:RightHand'].constraints.new('DAMPED_TRACK')
    aim.target, aim.track_axis = marks['Shoulder'], 'TRACK_Y'
    fig.movers_extra = list(marks.values())
    return ik, aim


IK, AIM = hand_on_heart()
_key = fig.key


def key(frame, onheart=0, **pose):
    _key(frame, **pose)
    for c in (IK, AIM):
        c.influence = onheart
        c.keyframe_insert('influence', frame=frame)


fig.key = key
# Waiting: a little stooped, arms loose, face lifted toward the bridge.
STAND = dict(lean=5, neck=-8, left=(4, -30, 4), right=(4, -30, 4), elbows=(-14, -14), curl=(18, 18))
# Her right hand flat on her heart (her chest's left), the left hanging; face lifted higher.
HEART = but(STAND, neck=-10, nod=0, right=(30, -20, 80), elbows=(-14, -120), curl=(18, 4), thumbs=(0, 10), onheart=1)
# Greeting: head and eyes down to him, her right hand opened toward him, palm up.
GREET = but(STAND, neck=6, nod=4, lean=8, right=(48, -14, 8), elbows=(-14, -34), roll=(0, 70), curl=(18, 0))

fig.clip('stone', 1 / 30, [(0, HEART)])
fig.clip('wait', 6.0, [
    (0, HEART),
    (.18, but(HEART, lean=6, drop=.004, look=6)),
    *blink(.25, 6.0, but(HEART, lean=6, drop=.004, look=6)),
    (.5, but(HEART, neck=-20, look=12)),
    (.68, but(HEART, lean=6, drop=.004, look=4)),
    *blink(.75, 6.0, but(HEART, lean=6, drop=.004, look=4)),
], loop=True)
fig.clip('greet', 3.0, [
    (0, HEART),
    (.25, but(GREET, right=(44, -12, 20), elbows=(-14, -60), roll=(0, 40))),
    (.45, GREET),
    *blink(.52, 3.0, GREET),
    (.8, but(GREET, nod=8)),
    (1, GREET),
])
fig.write(OUT, 'heart', {'tall': 1.8}, texture=1024, quality=80, fingers=True)
finish_glb(OUT)                                          # slimmed clips, Meshopt high: as the other cast
