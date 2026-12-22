"""Builds public/nib.glb: Nib, the shy little shadow of the meadow, our own Tripo model with motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/nib.py -- nib-rigged.glb public/nib.glb

- nib-rigged.glb: the rigged Nib from Tripo Studio (made from our own four views of the accepted picture of the folk,
  Mixamo skeleton), exported as GLB and decoded from Meshopt first: npx @gltf-transform/cli copy nib.meshopt.glb nib-rigged.glb

The file holds one skinned body `NibBody` (one material, at most 8 000 triangles) with `_eyes` (1 on its pale mask, where the
game glows the two soft lilac eyes) and its motions: Idle, Hide (it crouches and covers its head), Peek (out from behind its
hands), Wave and Run. Its height is in the scene's extras.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, eye_marks, gait  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
fig = Figure(SOURCE, 'Nib', triangles=6000, turn=False, swap_sides=True)    # its rig named the sides as we see them
# The pale mask and its two lilac eyes: the game glows the lilac in it (src/lab/cast.js, GLOW.lilac).
eye_marks(fig, lambda c: c.mean() > .5, ahead=.0, low=.55)

# Shy: a little hunched, hands together in front, head tipped.
SHY = dict(lean=10, neck=6, tilt=4, left=(24, -16, 40), right=(24, -16, 40), elbows=(-50, -50), curl=(16, 16), drop=.02,
           feet=((0, -.01, 0), (0, .01, 0)), knees=(-4, -4))
fig.clip('Idle', 3.6, [
    (0, SHY),
    (.3, but(SHY, tilt=-3, look=12, drop=.03)),
    (.6, but(SHY, tilt=6, look=-6, neck=10)),
], loop=True)

# Hide: down on its heels, both hands over its head, as in the picture.
DOWN = dict(lean=34, neck=30, left=(150, 20, 30), right=(150, 20, 30), elbows=(-110, -110), curl=(30, 30), drop=.2,
            feet=((.02, .01, 0), (.02, -.01, 0)), toes=(30, 30), knees=(10, 10), floor=.0)
fig.clip('Hide', 1.2, [
    (0, SHY),
    (.35, but(DOWN, drop=.22)),
    (.6, DOWN),
    (.8, but(DOWN, drop=.205, neck=32)),
    (1, DOWN),
])

# Peek: still down, one hand lifts away and the face tips out round it; then back.
PEEK = but(DOWN, neck=10, look=22, tilt=8, right=(70, 30, 0), elbows=(-110, -60), lean=26)
fig.clip('Peek', 2.6, [
    (0, DOWN),
    (.25, PEEK),
    (.5, but(PEEK, look=30, tilt=12)),
    (.7, PEEK),
    (1, DOWN),
])

# Wave: up on its toes, one long arm high, the hand waving from the elbow.
WAVE = dict(lean=-6, neck=-14, tilt=-6, left=(20, -14, 30), right=(20, 128, 0), elbows=(-46, -40), curl=(16, 0), drop=.0)
fig.clip('Wave', 1.8, [
    (0, WAVE),
    (.25, but(WAVE, right=(20, 140, -24), look=6)),
    (.5, but(WAVE, right=(20, 120, 20))),
    (.75, but(WAVE, right=(20, 140, -24), look=-4)),
], loop=True)

gait(fig, 'Run', .56, .34, .12, 30, .05, 40, .03, 8, -70, arms=(0, -6, 0), curl=(20, 20))

fig.write(OUT, 'nib', {'tall': .95})
