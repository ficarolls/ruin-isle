"""Builds public/tusker.glb: the Tusker, the meadow's stone boar, our own Tripo model with bones and motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/tusker.py -- tusker-rigged.glb public/tusker.glb

- tusker-rigged.glb: the Tusker from Tripo Studio (model 01a29ebb-e2e2-7b97-94cc-35bd6ac8fec9, made from our own four
  views of the accepted picture of the meadow's foes), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy tusker.meshopt.glb tusker-rigged.glb. Tripo's four-legged rig of it came out broken
  (legs below the ground, a head chain in a leg), so only its body is used: the bones are made here.

A big foe: one skinned body `TuskerBody` (one material, at most 3 000 triangles) and its motions: Idle (it snorts),
Walk, Charge (it scrapes a hoof twice with its head low, the wind-up anyone can read, then rushes; the game moves it),
Gore (head low, then the tusks rip up and toss), Hurt, Thrown (rolled on its side) and Death (it sinks and breaks;
the game turns it to ash). The blow table and its height and length are in the scene's extras `tusker`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
BONES = [('Root', (0, 0, 0), (0, 0, .3), None),
         ('Body', (-.3, 0, .55), (.25, 0, .58), 'Root'),
         ('Head', (.25, 0, .58), (.56, 0, .3), 'Body'),
         ('Crest', (-.05, 0, .78), (-.05, 0, 1.0), 'Body'),
         ('Tail', (-.42, 0, .55), (-.59, 0, .45), 'Body')]
for x, end in ((.33, 'F'), (-.33, 'B')):
    for y, side in ((.28, 'L'), (-.28, 'R')):
        BONES += [(f'Leg{end}{side}', (x, y, .42), (x, y, .2), 'Body'),
                  (f'Foot{end}{side}', (x, y, .2), (x, y, .0), f'Leg{end}{side}')]

fig = Rigged(SOURCE, 'Tusker', triangles=2900, bones=BONES, turn=180, melted=2900)
LEGS = ('FL', 'FR', 'BL', 'BR')


def pose(lean=0, head=0, head_side=0, legs=None, feet=None, crest=0, tail=0, roll=0, at=(0, 0, 0)):
    """lean: body tips its front down; head: nods down; legs, feet: {leg: degrees swung forward (-) or back (+)};
    roll: falls on its side."""
    turns = {'Body': (roll, lean, 0), 'Head': (0, head, head_side), 'Crest': (0, crest, 0), 'Tail': (0, 0, tail)}
    for leg in LEGS:
        turns['Leg' + leg] = (0, (legs or {}).get(leg, 0), 0)
        turns['Foot' + leg] = (0, (feet or {}).get(leg, 0), 0)
    return dict(turns=turns, at=at)


fig.clip('Idle', 2.6, [
    (0, pose()),
    (.3, pose(head=6, lean=1, at=(0, 0, -.006))),
    (.45, pose(head=-8, at=(0, 0, .004), tail=20)),
    (.7, pose(head=2)),
], loop=True)


def trot(name, seconds, swing, bounce):
    keys = []
    for i in range(8):
        t = i / 8
        import math
        a = 2 * math.pi * t
        s = math.sin(a) * swing
        keys.append((t, pose(legs={'FL': s, 'BR': s, 'FR': -s, 'BL': -s},
                             feet={'FL': max(0, -s) * .8, 'BR': max(0, -s) * .8, 'FR': max(0, s) * .8, 'BL': max(0, s) * .8},
                             head=4 + 3 * math.cos(2 * a), at=(0, 0, abs(math.sin(a)) * bounce), tail=10 * math.sin(a))))
    fig.clip(name, seconds, keys, loop=True)


trot('Walk', .9, 24, .015)
trot('Run', .5, 38, .03)

LOW = pose(lean=8, head=24, legs={'FL': -10, 'FR': -10, 'BL': 10, 'BR': 10}, at=(-.03, 0, -.03))
fig.clip('Charge', 2.0, [
    (0, pose()),
    (.12, LOW),
    (.22, pose(lean=8, head=24, legs={'FL': -10, 'FR': 30, 'BL': 10, 'BR': 10}, feet={'FR': 30}, at=(-.03, 0, -.03))),
    (.32, LOW),
    (.42, pose(lean=8, head=24, legs={'FL': -10, 'FR': 30, 'BL': 10, 'BR': 10}, feet={'FR': 30}, at=(-.03, 0, -.03))),
    (.52, LOW),
    (.6, pose(lean=12, head=30, legs={'FL': -40, 'FR': -30, 'BL': 40, 'BR': 30}, at=(.04, 0, .03))),
    (.75, pose(lean=12, head=30, legs={'FL': 40, 'FR': 30, 'BL': -30, 'BR': -40}, feet={'FL': 30, 'FR': 30}, at=(.04, 0, .05))),
    (.9, pose(lean=12, head=30, legs={'FL': -40, 'FR': -30, 'BL': 40, 'BR': 30}, at=(.04, 0, .03))),
    (1, pose()),
], hit=.6, done=.9, end=.98)

fig.clip('Gore', 1.6, [
    (0, pose()),
    (.4, pose(lean=10, head=34, legs={'FL': -16, 'FR': -16, 'BL': 6, 'BR': 6}, at=(-.04, 0, -.04))),
    (.5, pose(lean=12, head=38, legs={'FL': -18, 'FR': -18, 'BL': 6, 'BR': 6}, at=(-.05, 0, -.05))),
    (.58, pose(lean=-14, head=-34, legs={'FL': -30, 'FR': -30, 'BL': 10, 'BR': 10}, at=(.06, 0, .06), crest=-6)),
    (.7, pose(lean=-10, head=-28, legs={'FL': -20, 'FR': -20, 'BL': 8, 'BR': 8}, at=(.05, 0, .03))),
    (1, pose()),
], hit=.56, done=.66, end=.86)

fig.clip('Hurt', .5, [
    (0, pose()),
    (.3, pose(lean=-8, head=-16, head_side=12, at=(-.04, 0, .01))),
    (1, pose()),
])
fig.clip('Thrown', 1.4, [
    (0, pose()),
    (.3, pose(roll=40, head=-10, legs={'FL': -30, 'FR': 20, 'BL': 30, 'BR': -20}, at=(0, -.1, .15))),
    (.6, pose(roll=90, head=10, legs={'FL': -40, 'FR': -20, 'BL': 40, 'BR': 20}, at=(0, -.2, .02))),
    (1, pose(roll=86, head=14, legs={'FL': -20, 'FR': -10, 'BL': 20, 'BR': 10}, at=(0, -.2, .0))),
])
fig.clip('Death', 1.8, [
    (0, pose()),
    (.3, pose(lean=6, head=20, legs={'FL': -20, 'FR': -20, 'BL': 20, 'BR': 20}, feet={'FL': 40, 'FR': 40, 'BL': -30, 'BR': -30}, at=(0, 0, -.08))),
    (.7, pose(lean=4, head=30, roll=10, legs={'FL': -70, 'FR': -70, 'BL': 70, 'BR': 70}, feet={'FL': 60, 'FR': 60, 'BL': -60, 'BR': -60}, at=(0, 0, -.2))),
    (1, pose(lean=4, head=34, roll=14, legs={'FL': -80, 'FR': -80, 'BL': 80, 'BR': 80}, feet={'FL': 70, 'FR': 70, 'BL': -70, 'BR': -70}, at=(0, 0, -.24))),
])

fig.write(OUT, 'tusker', {'tall': 1.5, 'long': 1.8}, texture=512, quality=80)
