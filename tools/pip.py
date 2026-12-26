"""Builds public/pip.glb: Pip, the forest's child who was playing hide-and-seek when the fire went out, our own Tripo
model moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/pip.py -- pip-rigged.glb public/pip.glb

- pip-rigged.glb: the rigged Pip from Tripo Studio (rigged model from base 01a2b12c-088a-77b2-a3a2-df797e799e07, made
  from our own four views of the accepted picture of the folk, Mixamo skeleton), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy pip-rigged.meshopt.glb pip-rigged.glb

A person: one skinned body `PipBody` (one material, at most 8 000 triangles) and his motions: Statue (asleep in ash,
crouched mid-game with a finger on his lips; the game greys him), Wake (he stretches, blinks and looks round), Idle
(he bobs on his toes and peers about), Talk (a whisper, a hand at his mouth), Shh (finger to lips, eyes wide), Giggle
(hands over his mouth, shoulders shaking), Hide (crouched small, both arms over his head, peeping), Run (a quick
scurry). His height is in the scene's extras `pip`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, gait  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
fig = Figure(SOURCE, 'Pip', triangles=7600)

# Standing: weight on his toes, a little forward, ready to dash off; hands loose.
STAND = dict(lean=6, neck=-6, left=(12, -14, 8), right=(12, -14, 8), elbows=(-30, -30), curl=(20, 20), drop=.008)
# Shh: the right forefinger at his lips, the left hand on his knee, crouched a little, eyes wide (head forward).
SHH = dict(lean=14, neck=-4, nod=-6, left=(30, -10, 20), right=(70, 6, 40), elbows=(-30, -120), curl=(20, 70), thumbs=(0, 40),
           drop=.05, knees=(6, 6), feet=((.04, .03, 0), (-.04, -.03, 0)))
# Hide: crouched as small as he can, both arms over his head, peeping out from under an elbow.
HIDE = dict(lean=34, neck=10, look=14, left=(140, 10, 40), right=(140, 10, 40), elbows=(-100, -100), curl=(30, 30), drop=.2,
            knees=(14, 14), feet=((.05, .05, 0), (-.05, -.05, 0)))

fig.clip('Statue', 2.0, [(0, but(SHH, drop=.06))], loop=True)
fig.clip('Wake', 2.2, [
    (0, but(SHH, drop=.06)),
    (.35, but(STAND, lean=-8, neck=-16, left=(150, 20, 0), right=(150, 20, 0), elbows=(-20, -20), curl=(0, 0), drop=0)),
    (.6, but(STAND, look=30, neck=-10)),
    (.8, but(STAND, look=-30, neck=-8)),
    (1, STAND),
])
fig.clip('Idle', 3.0, [
    (0, STAND),
    (.25, but(STAND, drop=.0, look=18, tilt=2)),
    (.5, but(STAND, drop=.016, look=0, lean=10)),
    (.75, but(STAND, drop=.0, look=-20, tilt=-2)),
], loop=True)
fig.clip('Talk', 2.4, [
    (0, but(STAND, right=(60, 0, 40), elbows=(-30, -110), curl=(20, 30), lean=10)),
    (.3, but(STAND, right=(62, 2, 44), elbows=(-30, -114), nod=6, lean=12)),
    (.6, but(STAND, right=(58, 0, 38), elbows=(-30, -106), nod=-3, look=8, lean=10)),
], loop=True)
fig.clip('Shh', 1.6, [(0, STAND), (.3, SHH), (.8, but(SHH, nod=-8)), (1, SHH)])
fig.clip('Giggle', 1.4, [
    (0, STAND),
    (.2, but(STAND, left=(70, 0, 40), right=(70, 0, 40), elbows=(-120, -120), curl=(30, 30), lean=14, nod=8)),
    (.4, but(STAND, left=(72, 0, 42), right=(72, 0, 42), elbows=(-122, -122), curl=(30, 30), lean=10, nod=2, tilt=4)),
    (.6, but(STAND, left=(70, 0, 40), right=(70, 0, 40), elbows=(-120, -120), curl=(30, 30), lean=16, nod=10, tilt=-4)),
    (.8, but(STAND, left=(72, 0, 42), right=(72, 0, 42), elbows=(-122, -122), curl=(30, 30), lean=10, nod=2)),
    (1, STAND),
])
fig.clip('Hide', 2.0, [(0, HIDE), (.5, but(HIDE, look=-6, neck=12)), (.75, but(HIDE, look=18, neck=6))], loop=True)
gait(fig, 'Run', .5, .3, .1, 16, .03, 40, .03, 8, -70, arms=(20, -10, 10), curl=(40, 40))

fig.write(OUT, 'pip', {'tall': 1.05})
