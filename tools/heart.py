"""Builds public/villager-heart.glb: the Heart, the Hearth's tall thin woman in a long shawl, who waits for someone to
come back; our own Tripo model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/heart.py -- heart-rigged.glb public/villager-heart.glb

- heart-rigged.glb: the rigged Heart from Tripo Studio (rigged model from base 01a2b188-c644-7c28-ae6d-2a8914767bd4,
  made from our own four views of the accepted sheet of the villagers, Mixamo skeleton), exported as GLB and decoded
  from Meshopt first: npx @gltf-transform/cli copy heart-rigged.meshopt.glb heart-rigged.glb

A villager: one skinned body `HeartBody` (one material, a 512 texture, at most 4 000 triangles, at most 40 bones) with
eyes of her own (tools/folk.py: LeftEye, RightEye and Lids, which the game may also turn to look at the hero), and her
motions: stone (one frame: a hand on her heart, her face lifted to the bridge; the game greys her), wait (she breathes,
looks up at the bridge and blinks), greet (her hand opens toward him). Her height is in the scene's extras `heart`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but  # noqa: E402
from folk import eyes, lift, slim, wrap  # noqa: E402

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
    eyes(fig, iris=(.32, .22, .15), share=.6, tall=.93)
    # Her slate coat a step lighter: in the night square she must not vanish (the pale shawl and hair are left alone).
    def coat(rgb):
        hi, lo = rgb.max(-1), rgb.min(-1)
        return (hi > .1) & (hi < .42) & ((hi - lo) < .15 * hi + .01)
    lift(fig, coat, 1.3)


fig = Figure(SOURCE, 'Heart', triangles=99999, prepare=prepare)
wrap(fig)
# Waiting: a little stooped, arms loose, face lifted toward the bridge.
STAND = dict(lean=5, neck=-8, left=(4, -30, 4), right=(4, -30, 4), elbows=(-14, -14), curl=(18, 18), gaze=(0, 6))
# Her right hand flat on her heart (her chest's left), the left hanging; face lifted higher.
HEART = but(STAND, neck=-10, nod=0, right=(26, -49, 116), elbows=(-14, -125), roll=(0, 60), wrists=(0, -36), curl=(18, 6), thumbs=(0, 10), gaze=(4, 14))
# Greeting: head and eyes down to him, her right hand opened toward him, palm up.
GREET = but(STAND, neck=6, nod=4, lean=8, right=(48, -14, 8), elbows=(-14, -34), roll=(0, 70), curl=(18, 0), gaze=(0, -10))

import os  # noqa: E402
import bpy  # noqa: E402
if 'HEART_PROBE' in os.environ:                          # fit the arm so the hand lies flat on her heart
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    fig.key(0, **STAND)
    tree = BVHTree.FromObject(fig.body, bpy.context.evaluated_depsgraph_get())
    hit = tree.ray_cast(Vector((2, .014, .68)), Vector((-1, 0, 0)), 4)[0]
    knuckle = hit + Vector((.018, .014, .012))
    wrist = knuckle + Vector((.012, -.06, -.06))
    index = knuckle + Vector((0, 0, .013))                # the palm flat on her: thumb side up, fingers to her left
    print('HEART at', [round(x, 3) for x in hit])

    def cost(x):
        fig.key(0, **but(STAND, right=(x[0], x[1], x[2]), elbows=(-14, x[3]), roll=(0, x[4]), wrists=(0, x[5])))
        m = fig.rig.matrix_world
        at = lambda n: m @ fig.pose['mixamorig:' + n].head
        return (at('RightHandMiddle1') - knuckle).length + (at('RightHand') - wrist).length + 2 * (at('RightHandIndex1') - index).length
    for start in ([26, -31, 74, -125, 96, -24], [20, -25, 90, -130, 96, -24], [30, -35, 80, -120, 60, 0]):
      x = start
      best = cost(x)
      for step in (24, 12, 6, 3, 1):
        better = True
        while better:
            better = False
            for i in range(6):
                for d in (step, -step):
                    y = list(x)
                    y[i] += d
                    c = cost(y)
                    if c < best - 1e-5:
                        x, best, better = y, c, True
      print('FIT', x, 'miss', round(best, 4))
      cost(x)
      m = fig.rig.matrix_world
      for n in ('RightArm', 'RightForeArm', 'RightHand', 'RightHandMiddle1', 'RightHandIndex1'):
          print('  ', n, [round(v, 3) for v in m @ fig.pose['mixamorig:' + n].head])
      print('   targets', [round(v, 3) for v in wrist], [round(v, 3) for v in knuckle], [round(v, 3) for v in index])
      break
    raise SystemExit
fig.clip('stone', 1 / 30, [(0, HEART)])
fig.clip('wait', 6.0, [
    (0, HEART),
    (.22, but(HEART, lean=6, drop=.004, look=6)),
    (.25, but(HEART, lean=6, drop=.004, look=6, blink=1)),
    (.28, but(HEART, lean=6, drop=.004, look=6)),
    (.5, but(HEART, neck=-20, look=12, gaze=(8, 18))),
    (.72, but(HEART, lean=6, drop=.004, look=4)),
    (.75, but(HEART, lean=6, drop=.004, look=4, blink=1)),
    (.78, but(HEART, lean=6, drop=.004, look=4)),
], loop=True)
fig.clip('greet', 3.0, [
    (0, HEART),
    (.25, but(GREET, right=(44, -12, 20), elbows=(-14, -60), roll=(0, 40))),
    (.45, GREET),
    (.5, but(GREET, blink=1)),
    (.55, GREET),
    (.8, but(GREET, nod=8)),
    (1, GREET),
])
fig.write(OUT, 'heart', {'tall': 1.8}, texture=512, fingers=True)
