"""Builds public/slasher.glb: the Slasher, the meadow's straw-and-stick scarecrow, our own Tripo model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/slasher.py -- slasher-rigged.glb public/slasher.glb

- slasher-rigged.glb: the rigged Slasher from Tripo Studio (rigged model 01a29ed1-db6c-7d41-991d-6eb3f6007d77, made from
  our own four views of the accepted picture of the meadow's foes, Mixamo skeleton), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy slasher.meshopt.glb slasher-rigged.glb

A small foe: one skinned body `SlasherBody` (one material, at most 1 500 triangles with its sickle), the sickle
`SlasherSickle` under the right hand (shown), and its motions: Idle, Walk, Slash (the sickle goes high over its
head, then a long diagonal cut), Bash (the plank shield draws back, then shoves), Hurt, Thrown (knocked over
backwards) and Death (it falls in a heap; the game turns it to ash). The blow table and its height are in the
scene's extras `slasher`.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, calm, gait, paint, patch, prop  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]


def planes(fig):
    # Calm planes, and the pale wooden mask as the brightest thing on him.
    calm(fig, 8, lift=lambda c: 1 + .22 * ((c.mean(-1) > .62) & (c.max(-1) - c.min(-1) < .14)))


# Its rig names the sides as we see them, and it already looks down +X.
fig = Figure(SOURCE, 'Slasher', triangles=1380, turn=False, swap_sides=True, prepare=planes)


def make_sickle():
    steel = patch(fig, lambda c: c.min() > .55 and c.max() - c.min() < .1)                     # the pale mask's wood
    wood = patch(fig, lambda c: c[0] > c[1] + .05 > c[2] + .05 and .25 < c.mean() < .5)        # the shield's planks

    def build(bm, uv):
        import bmesh
        made = bmesh.ops.create_cube(bm, size=1)                                               # the handle
        bmesh.ops.scale(bm, vec=(.025, .26, .025), verts=made['verts'])
        bmesh.ops.translate(bm, vec=(0, .06, 0), verts=made['verts'])
        for f in {f for v in made['verts'] for f in v.link_faces}:
            paint(f, uv, *wood)
        # The blade: a flat crescent from the handle's top, curling forward.
        n, rows = 9, []
        for i in range(n + 1):
            a = math.pi * .95 * i / n
            r = .2
            centre = Vector((r * (1 - math.cos(a)) * .9, .19 + r * math.sin(a), 0))
            width = .045 * (1 - i / (n + 1)) + .004
            rows.append([bm.verts.new(centre + Vector((0, 0, z))) for z in (-.008, .008)] +
                        [bm.verts.new(centre + Vector((-width * math.cos(a), width * math.sin(a), 0)))])
        for a_, b_ in zip(rows, rows[1:]):
            for i, j in ((0, 2), (2, 1), (1, 0)):
                f = bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
                paint(f, uv, *steel)

    hand = fig.bones['mixamorig:RightHand']
    grip = fig.rig.matrix_world @ (hand.head_local + (hand.tail_local - hand.head_local) * 2)
    return prop(fig, 'SlasherSickle', build, 'RightHand', grip, Vector((1, 0, .4)))


make_sickle()

# A lean crouch, weight forward, the sickle low and ready, the shield up.
READY = dict(lean=16, neck=-12, left=(54, 10, 40), right=(24, 10, 0), elbows=(-80, -40), curl=(40, 60), drop=.05,
             feet=((.06, .04, 0), (-.06, -.04, 0)), knees=(6, 6))
fig.clip('Idle', 2.4, [
    (0, READY),
    (.5, but(READY, lean=20, drop=.065, tilt=4, look=8)),
], loop=True)
gait(fig, 'Walk', 1.0, .26, .08, 18, .05, 26, .015, 8, -50, arms=(24, 6, 10), curl=(40, 60))

# Slash: the sickle goes high over its head and back (the wind-up anyone can read), then a long cut down across.
fig.clip('Slash', 1.6, [
    (0, READY),
    (.38, but(READY, lean=-8, neck=-16, twist=-34, right=(170, 30, 0), elbows=(-80, -50), drop=.03)),
    (.5, but(READY, lean=-10, neck=-18, twist=-40, right=(176, 34, -10), elbows=(-80, -56), drop=.03)),
    (.58, but(READY, lean=34, neck=-20, twist=30, right=(50, -6, 70), elbows=(-60, -10), drop=.08,
              feet=((.16, .04, 0), (-.08, -.04, 0)))),
    (.7, but(READY, lean=38, neck=-18, twist=40, right=(30, -10, 90), elbows=(-60, -10), drop=.09,
             feet=((.16, .04, 0), (-.08, -.04, 0)))),
    (1, READY),
], hit=.56, done=.66, end=.86, hand='RightHand')

# Bash: the plank shield draws back to its shoulder, then a shove ahead with the whole body.
fig.clip('Bash', 1.4, [
    (0, READY),
    (.4, but(READY, lean=-6, twist=30, left=(30, 30, 60), elbows=(-120, -40), drop=.07, feet=((.0, .04, 0), (-.1, -.04, 0)))),
    (.55, but(READY, lean=30, twist=-20, left=(90, 0, 20), elbows=(-30, -40), drop=.05, feet=((.2, .04, 0), (-.06, -.04, 0)))),
    (.65, but(READY, lean=32, twist=-22, left=(92, 0, 18), elbows=(-28, -40), drop=.05, feet=((.2, .04, 0), (-.06, -.04, 0)))),
    (1, READY),
], hit=.54, done=.64, end=.85, hand='LeftHand')

fig.clip('Hurt', .5, [
    (0, READY),
    (.3, but(READY, lean=-14, neck=10, tilt=8, drop=.04, right=(10, 30, 0), left=(30, 30, 30))),
    (1, READY),
])
fig.clip('Thrown', 1.2, [
    (0, READY),
    (.25, but(READY, lean=-40, neck=20, left=(40, 60, 0), right=(40, 60, 0), elbows=(-10, -10), drop=.05,
              feet=((.2, .05, .1), (.1, -.05, .14)))),
    (.6, but(READY, lean=-70, neck=30, left=(60, 80, 0), right=(60, 80, 0), elbows=(-10, -10), drop=.35,
             feet=((.3, .05, .1), (.25, -.05, .14)), floor=-1)),
    (1, but(READY, lean=-80, neck=20, left=(20, 70, 0), right=(20, 70, 0), elbows=(-10, -10), drop=.4,
            feet=((.35, .05, .02), (.3, -.05, .04)), floor=-1)),
])
fig.clip('Death', 1.6, [
    (0, READY),
    (.3, but(READY, lean=30, neck=30, drop=.15, right=(0, 0, 0), left=(0, 0, 0), elbows=(-10, -10), knees=(20, 20))),
    (.7, but(READY, lean=60, neck=40, drop=.36, right=(-10, 10, 0), left=(-10, 10, 0), elbows=(0, 0), knees=(30, 30), floor=-1)),
    (1, but(READY, lean=70, neck=40, drop=.42, right=(-10, 20, 0), left=(-10, 20, 0), elbows=(0, 0), knees=(30, 30), floor=-1)),
])

fig.write(OUT, 'slasher', {'tall': 1.9}, texture=448, quality=80)
