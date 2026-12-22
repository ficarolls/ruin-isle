"""Builds public/orrin.glb: Orrin as a man, the Keeper before the king took him, our own Tripo model with motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/orrin.py -- orrin-rigged.glb public/orrin.glb

- orrin-rigged.glb: the rigged Orrin from Tripo Studio (made from our own four views of the accepted picture, Mixamo
  skeleton), exported as GLB and decoded from Meshopt first: npx @gltf-transform/cli copy orrin.meshopt.glb orrin-rigged.glb

The file holds one skinned body `OrrinBody` (one material, at most 8 000 triangles), a plain teaching sword
`OrrinSword` under the right hand (hidden by default; origin the grip, +Y to the point) and his motions: Idle, Talk,
Laugh, Welcome (arms open), Teach (he shows a slow cut with the sword: the game shows the sword for it) and Spark
(he cups his hands and holds them out: the game puts the spark in them). His height is in the scene's extras.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, paint, patch, prop  # noqa: E402
from mathutils import Vector  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
fig = Figure(SOURCE, 'Orrin', triangles=7500)


def make_sword():
    steel = patch(fig, lambda c: c.min() > .45 and c.max() - c.min() < .08)                       # the grey cuffs
    leather = patch(fig, lambda c: c[0] > c[1] + .08 > c[2] + .08 and .2 < c.mean() < .5)         # the boots

    def build(bm, uv):
        import bmesh
        parts = [((.05, .5, .014), .3, steel),             # blade
                 ((.12, .02, .03), .02, steel),            # guard
                 ((.022, .1, .022), -.04, leather),        # grip
                 ((.035, .035, .035), -.1, steel)]         # pommel
        for size, y, colour in parts:
            made = bmesh.ops.create_cube(bm, size=1)
            bmesh.ops.scale(bm, vec=size, verts=made['verts'])
            bmesh.ops.translate(bm, vec=(0, y, 0), verts=made['verts'])
            for f in {f for v in made['verts'] for f in v.link_faces}:
                paint(f, uv, *colour)
        tip = [v for v in bm.verts if v.co.y > .54]
        for v in tip:                                    # a point, not a slab
            v.co.x *= .15

    hand = fig.bones['mixamorig:RightHand']
    grip = fig.rig.matrix_world @ (hand.head_local + (hand.tail_local - hand.head_local) * 2.2)
    along = (fig.rig.matrix_world @ hand.tail_local) - (fig.rig.matrix_world @ hand.head_local)
    return prop(fig, 'OrrinSword', build, 'RightHand', grip, Vector((1, 0, 0)) + along.normalized() * .2)


make_sword()

# A warm, easy stance: weight on one leg, arms loose at his sides.
STAND = dict(lean=2, neck=-4, tilt=-2, left=(-4, -26, 4), right=(-4, -26, 4), elbows=(12, 12), roll=(-30, -30), curl=(26, 26), drop=.004,
             feet=((.0, .01, 0), (.0, -.01, 0)))
fig.clip('Idle', 4.2, [
    (0, STAND),
    (.35, but(STAND, tilt=2, look=8, lean=3, drop=.008)),
    (.7, but(STAND, tilt=-3, look=-6, neck=-2)),
], loop=True)

SAY = dict(lean=2, neck=-4, left=(30, -6, 14), right=(40, -2, 18), elbows=(-66, -70), roll=(40, 40), curl=(14, 14), drop=.004)
fig.clip('Talk', 2.6, [
    (0, SAY),
    (.2, but(SAY, nod=6, right=(46, 4, 24), roll=(40, 60), look=6)),
    (.45, but(SAY, nod=-3, left=(36, 2, 20), roll=(60, 40), look=-4)),
    (.7, but(SAY, nod=5, right=(42, 0, 14), tilt=2)),
], loop=True)

# A laugh from the belly: head back, a hand on his middle, shoulders shaking.
LAUGH = dict(lean=-10, neck=-22, left=(30, -8, 40), right=(20, 14, 0), elbows=(-92, -40), roll=(0, 50), curl=(20, 10), drop=.008)
fig.clip('Laugh', 2.2, [
    (0, STAND),
    (.15, LAUGH),
    (.3, but(LAUGH, lean=-6, neck=-16, drop=.014)),
    (.45, but(LAUGH, lean=-12, neck=-24, drop=.006)),
    (.6, but(LAUGH, lean=-5, neck=-14, drop=.014)),
    (.75, but(LAUGH, lean=6, neck=4, drop=.01, left=(30, -8, 40), right=(30, 6, 10))),
    (1, STAND),
])

# Welcome: both arms open wide, palms up, chest out.
OPEN = dict(lean=-6, neck=-10, left=(24, 58, 0), right=(24, 58, 0), elbows=(-16, -16), roll=(80, 80), curl=(6, 6), drop=.004)
fig.clip('Welcome', 2.4, [
    (0, STAND),
    (.3, OPEN),
    (.7, but(OPEN, left=(26, 62, 0), right=(26, 62, 0), neck=-12)),
    (1, STAND),
])

# Teach: sword up in guard, a slow clear cut down and across, hold, back to guard.
GUARD = dict(lean=6, neck=-6, twist=-12, left=(30, 6, 30), right=(46, 10, 20), elbows=(-60, -70), wrists=(0, 20), curl=(40, 60),
             feet=((.06, .03, 0), (-.06, -.03, 0)), drop=.02)
fig.clip('Teach', 3.4, [
    (0, GUARD),
    (.25, but(GUARD, twist=-30, right=(120, 30, -10), elbows=(-60, -50), lean=-2)),
    (.42, but(GUARD, twist=24, right=(50, 6, 70), elbows=(-60, -12), lean=14, drop=.04)),
    (.6, but(GUARD, twist=26, right=(46, 4, 72), elbows=(-60, -10), lean=14, drop=.04, look=-10)),
    (.85, GUARD),
    (1, GUARD),
], hit=.42, done=.5, end=.85)

# Spark: hands cupped together in front of the chest, then held out to you.
CUP = dict(lean=4, neck=8, left=(44, -10, 34), right=(44, -10, 34), elbows=(-70, -70), roll=(70, 70), curl=(30, 30), drop=.006)
fig.clip('Spark', 3, [
    (0, STAND),
    (.3, CUP),
    (.6, but(CUP, left=(60, -8, 28), right=(60, -8, 28), elbows=(-40, -40), neck=0, lean=8)),
    (.9, but(CUP, left=(62, -8, 28), right=(62, -8, 28), elbows=(-36, -36), neck=-2, lean=8)),
    (1, but(CUP, left=(62, -8, 28), right=(62, -8, 28), elbows=(-36, -36), neck=-2, lean=8)),
])

fig.write(OUT, 'orrin', {'tall': 1.8})
