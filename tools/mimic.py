"""Builds public/mimic.glb: the Mimic, the forest's dead tree that walks while nobody looks, our own Tripo model
moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/mimic.py -- mimic-rigged.glb public/mimic.glb

- mimic-rigged.glb: the rigged Mimic from Tripo Studio (rigged model 01a2b105-e782-764e-b5dc-cc09e64c0735, made from our
  own four views of the accepted picture of the new foes, Mixamo skeleton), exported as GLB and decoded from Meshopt
  first: npx @gltf-transform/cli copy mimic-rigged.meshopt.glb mimic-rigged.glb

A big foe: one skinned body `MimicBody` (one material, at most 3 000 triangles), its two eye slits in the dark hollow
marked (`_eyes`: the game lights them violet), and its motions: Tree (it stands as a tree, arms raised as branches,
stock still but for a sway in the wind), Wake (the tree comes alive: the branches drop to arms), Idle, Walk (it creeps
on its roots), Cross (both branch arms go up and back behind its crown, the wind-up anyone can read, then cut down
crosswise in an X), Sweep (one arm drawn far back low, then a long sweep at the legs), Hurt, Thrown (knocked over
backwards) and Death (it falls like a felled tree; the game turns it to ash). The blow table and its height are in
the scene's extras `mimic`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, calm, eye_marks, gait  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]


def planes(fig):
    # Its two eye slits first (in the dark hollow high on the trunk), then big calm planes of bark, no speckle.
    eye_marks(fig, lambda c: c.max() < .26, ahead=-1, low=.56)
    calm(fig, 8)


fig = Figure(SOURCE, 'Mimic', triangles=2900, prepare=planes)

# Standing as a tree: upright, both arms raised high and out like two forked boughs, fingers spread.
TREE = dict(lean=0, neck=-4, left=(150, 40, 0), right=(150, 40, 0), elbows=(-30, -30), curl=(-10, -10), drop=.0)
READY = dict(lean=14, neck=-10, left=(30, 30, 10), right=(30, 30, 10), elbows=(-40, -40), curl=(30, 30), drop=.03,
             feet=((.05, .05, 0), (-.05, -.05, 0)), knees=(6, 6))
fig.clip('Tree', 4.0, [(0, TREE), (.5, but(TREE, tilt=3, left=(146, 42, 0), right=(152, 38, 0)))], loop=True)
fig.clip('Wake', .8, [(0, TREE), (.4, but(TREE, lean=6, left=(100, 50, 0), right=(100, 50, 0), neck=-14)), (1, READY)])
fig.clip('Idle', 2.4, [(0, READY), (.5, but(READY, lean=18, drop=.04, tilt=3, look=10))], loop=True)
gait(fig, 'Walk', 1.4, .2, .06, 16, .04, 20, .012, 6, -40, arms=(24, 30, 10), curl=(30, 30))

# Cross: both branch arms up and back behind the crown, then down crosswise.
fig.clip('Cross', 1.7, [
    (0, READY),
    (.38, but(READY, lean=-12, neck=-20, left=(170, 30, -20), right=(170, 30, -20), elbows=(-60, -60), drop=.02)),
    (.5, but(READY, lean=-14, neck=-22, left=(176, 34, -24), right=(176, 34, -24), elbows=(-64, -64), drop=.02)),
    (.58, but(READY, lean=30, neck=-8, left=(60, -10, 60), right=(60, -10, 60), elbows=(-10, -10), drop=.08,
              feet=((.14, .05, 0), (-.06, -.05, 0)))),
    (.7, but(READY, lean=34, neck=-6, left=(40, -14, 70), right=(40, -14, 70), elbows=(-10, -10), drop=.09,
             feet=((.14, .05, 0), (-.06, -.05, 0)))),
    (1, READY),
], hit=.56, done=.68, end=.88, hand='RightHand')

# Sweep: the right arm drawn far back and low, then a long sweep at the legs.
fig.clip('Sweep', 1.5, [
    (0, READY),
    (.4, but(READY, lean=10, twist=-40, right=(-30, 60, 0), elbows=(-40, -20), drop=.08, feet=((.0, .05, 0), (-.12, -.05, 0)))),
    (.56, but(READY, lean=26, twist=40, right=(40, 70, 80), elbows=(-40, -10), drop=.12, feet=((.18, .05, 0), (-.06, -.05, 0)))),
    (.68, but(READY, lean=28, twist=46, right=(30, 70, 90), elbows=(-40, -10), drop=.12, feet=((.18, .05, 0), (-.06, -.05, 0)))),
    (1, READY),
], hit=.54, done=.66, end=.86, hand='RightHand')

fig.clip('Hurt', .5, [(0, READY), (.3, but(READY, lean=-14, neck=10, tilt=8, drop=.03)), (1, READY)])
fig.clip('Thrown', 1.2, [
    (0, READY),
    (.25, but(READY, lean=-40, neck=20, left=(40, 60, 0), right=(40, 60, 0), elbows=(-10, -10), drop=.05,
              feet=((.2, .05, .1), (.1, -.05, .14)))),
    (.6, but(READY, lean=-70, neck=30, left=(60, 80, 0), right=(60, 80, 0), elbows=(-10, -10), drop=.3,
             feet=((.3, .05, .1), (.25, -.05, .14)), floor=-1)),
    (1, but(READY, lean=-80, neck=20, left=(20, 70, 0), right=(20, 70, 0), elbows=(-10, -10), drop=.36,
            feet=((.35, .05, .02), (.3, -.05, .04)), floor=-1)),
])
# Death: it stiffens back into a tree and falls over like a felled trunk.
fig.clip('Death', 1.8, [
    (0, READY),
    (.3, but(TREE, lean=6, neck=0)),
    (.75, but(TREE, lean=60, neck=10, drop=.3, floor=-1)),
    (1, but(TREE, lean=80, neck=10, drop=.42, floor=-1)),
])

fig.write(OUT, 'mimic', {'tall': 3.4}, texture=512, quality=80, fingers=False, quantize=True)
