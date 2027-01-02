"""Builds public/blot.glb: the Blot, the meadow's grinning ball of mud, our own Tripo body with bones and motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/blot.py -- blot-model.glb public/blot.glb

- blot-model.glb: the Blot from Tripo Studio (model 01a29ef0-db92-76cf-95c3-1d9cb95d3b07, made from our own four views
  of the accepted picture of the meadow's foes, not rigged), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy blot.meshopt.glb blot-model.glb

A small foe: one skinned body `BlotBody` (one material, at most 1 500 triangles) and its motions: Idle (it bounces),
Hop (how it moves), Bite (it rocks back and squashes, the wind-up anyone can read, then lunges mouth first), Slam (it
springs high, hangs, and drops flat on what is under it), Hurt, Thrown and Death (it slumps into a puddle; the game
turns it to ash). Root and Body carry scale: it squashes and stretches. The blow table and its height are in the
scene's extras `blot`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
BONES = [('Root', (0, 0, 0), (0, 0, .15), None),
         ('Body', (0, 0, .15), (0, 0, .7), 'Root'),
         ('Grass', (0, 0, .7), (0, 0, 1.0), 'Body'),
         ('LegL', (0, .1, .17), (0, .1, 0), 'Root'),
         ('LegR', (0, -.1, .17), (0, -.1, 0), 'Root'),
         ('ArmL', (0, .3, .28), (0, .44, .26), 'Body'),
         ('ArmR', (0, -.3, .28), (0, -.44, .26), 'Body')]
fig = Rigged(SOURCE, 'Blot', triangles=1420, bones=BONES, melted=1420)


def pose(lean=0, tip=0, grass=0, arms=(0, 0), legs=(0, 0), at=(0, 0, 0), squash=1.0, body=1.0, roll=0):
    """lean: tips forward (- back); squash: < 1 flattens all of it, > 1 stretches it up; body: the ball alone; arms:
    raised (+); legs: swung forward (-); roll: falls on its side."""
    k, b = squash, body
    return dict(at=at, scales={'Root': (1 / k ** .5, k, 1 / k ** .5), 'Body': (1 / b ** .5, b, 1 / b ** .5)}, turns={
        'Body': (roll, lean, tip), 'Grass': (0, -grass, 0), 'ArmL': (arms[0], 0, 0), 'ArmR': (-arms[1], 0, 0),
        'LegL': (0, legs[0], 0), 'LegR': (0, legs[1], 0)})


fig.clip('Idle', 1.2, [
    (0, pose()),
    (.5, pose(squash=.9, at=(0, 0, 0), grass=10, arms=(-10, -10))),
], loop=True)
fig.clip('Hop', .7, [
    (0, pose(squash=.8, arms=(20, 20))),
    (.25, pose(squash=1.15, at=(0, 0, .25), lean=8, legs=(20, 20), grass=-14, arms=(40, 40))),
    (.55, pose(squash=1.05, at=(0, 0, .3), lean=4, grass=-10, arms=(30, 30))),
    (.85, pose(squash=.78, at=(0, 0, 0), grass=16, arms=(0, 0))),
], loop=True)
fig.clip('Bite', 1.2, [
    (0, pose()),
    (.4, pose(lean=-22, squash=.72, at=(-.06, 0, 0), grass=20, arms=(50, 50))),
    (.5, pose(lean=-26, squash=.68, at=(-.08, 0, 0), grass=24, arms=(60, 60))),
    (.6, pose(lean=30, squash=1.25, at=(.35, 0, .12), grass=-24, arms=(-30, -30), legs=(40, 40))),
    (.72, pose(lean=24, squash=.9, at=(.38, 0, 0), grass=-10)),
    (1, pose()),
], hit=.58, done=.7, end=.9)
fig.clip('Slam', 1.8, [
    (0, pose()),
    (.2, pose(squash=.65, grass=20, arms=(30, 30))),
    (.38, pose(squash=1.3, at=(0, 0, .7), grass=-20, arms=(80, 80), legs=(20, 20))),
    (.52, pose(squash=1.1, at=(0, 0, .8), grass=-10, arms=(90, 90))),
    (.6, pose(squash=.45, at=(0, 0, 0), grass=30, arms=(-20, -20), legs=(-30, -30))),
    (.72, pose(squash=.55, at=(0, 0, 0), grass=20)),
    (1, pose()),
], hit=.6, done=.66, end=.9)
fig.clip('Hurt', .5, [(0, pose()), (.3, pose(lean=-20, squash=.8, tip=12, at=(-.05, 0, 0))), (1, pose())])
fig.clip('Thrown', 1.1, [
    (0, pose()),
    (.3, pose(roll=80, at=(0, -.1, .3), squash=1.1)),
    (.6, pose(roll=170, at=(0, -.25, .05))),
    (1, pose(roll=180, at=(0, -.3, 0), squash=.85)),
])
fig.clip('Death', 1.4, [
    (0, pose()),
    (.4, pose(squash=.6, grass=30, arms=(-30, -30))),
    (1, pose(squash=.3, body=.8, grass=50, arms=(-40, -40))),
])

fig.write(OUT, 'blot', {'tall': .8}, texture=512, quality=80)
