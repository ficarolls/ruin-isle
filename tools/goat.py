"""Builds public/goat.glb: the goat on the meadow's narrow path, our own Tripo body with bones and motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/goat.py -- goat-model.glb public/goat.glb

- goat-model.glb: the goat from Tripo Studio (model 01a29f28-2faf-7618-810f-917bf6e2050a, made from our own four views
  of the accepted picture of the meadow's beasts, not rigged), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy goat.meshopt.glb goat-model.glb

One skinned body `GoatBody` (one material, at most 3 000 triangles) and its motions: Idle, Graze (head down, tearing
grass), Look (the head comes up and turns to you, bored), Trot, Butt (it rears back, head low, then rams: the blow
table says when) and Chew (it looks at you and chews, side to side). Its height is in the scene's extras `goat`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
BONES = [('Root', (0, 0, 0), (0, 0, .3), None),
         ('Body', (-.22, 0, .52), (.17, 0, .55), 'Root'),
         ('Neck', (.17, 0, .55), (.23, 0, .72), 'Body'),
         ('Head', (.23, 0, .72), (.35, 0, .6), 'Neck'),
         ('Tail', (-.24, 0, .55), (-.33, 0, .63), 'Body')]
for x, end in ((.18, 'F'), (-.18, 'B')):
    for y, side in ((.11, 'L'), (-.11, 'R')):
        BONES += [(f'Leg{end}{side}', (x, y, .4), (x, y, .18), 'Body'),
                  (f'Foot{end}{side}', (x, y, .18), (x, y, .0), f'Leg{end}{side}')]
fig = Rigged(SOURCE, 'Goat', triangles=2900, bones=BONES, turn=180, melted=2900)
LEGS = ('FL', 'FR', 'BL', 'BR')


def pose(lean=0, neck=0, head=0, turn=0, chew=0, tail=0, legs=None, feet=None, at=(0, 0, 0)):
    """lean: the body tips its front down; neck, head: bow down (+); turn: the head turns to its left; chew: the head
    rolls a little side to side; legs, feet: {leg: swung back (+) or forward (-)}."""
    turns = {'Body': (0, lean, 0), 'Neck': (0, neck, turn * .5), 'Head': (chew, head, turn * .5), 'Tail': (0, -tail, 0)}
    for leg in LEGS:
        turns['Leg' + leg] = (0, (legs or {}).get(leg, 0), 0)
        turns['Foot' + leg] = (0, (feet or {}).get(leg, 0), 0)
    return dict(turns=turns, at=at)


fig.clip('Idle', 3, [(0, pose()), (.4, pose(head=-6, tail=20)), (.7, pose(head=4, turn=10))], loop=True)
GRAZE = pose(lean=8, neck=60, head=30, legs={'FL': -8, 'FR': -8})
fig.clip('Graze', 2.4, [
    (0, GRAZE),
    (.3, pose(lean=8, neck=62, head=36, chew=6, legs={'FL': -8, 'FR': -8})),
    (.6, pose(lean=8, neck=58, head=26, chew=-6, legs={'FL': -8, 'FR': -8}, tail=20)),
], loop=True)
fig.clip('Look', 1.6, [(0, GRAZE), (.4, pose(neck=-10, head=-6, turn=40)), (1, pose(neck=-10, head=-4, turn=44))])


def trot(name, seconds, swing):
    import math
    keys = []
    for i in range(8):
        t = i / 8
        s = math.sin(2 * math.pi * t) * swing
        keys.append((t, pose(legs={'FL': s, 'BR': s, 'FR': -s, 'BL': -s},
                             feet={'FL': max(0, -s) * .9, 'BR': max(0, -s) * .9, 'FR': max(0, s) * .9, 'BL': max(0, s) * .9},
                             head=-4, at=(0, 0, abs(math.sin(2 * math.pi * t)) * .02), tail=20)))
    fig.clip(name, seconds, keys, loop=True)


trot('Trot', .6, 30)
fig.clip('Butt', 1.6, [
    (0, pose()),
    (.35, pose(lean=-24, neck=20, head=40, legs={'FL': -50, 'FR': -40, 'BL': -10, 'BR': -10}, feet={'FL': 40, 'FR': 30}, at=(-.06, 0, .1))),
    (.48, pose(lean=-28, neck=24, head=44, legs={'FL': -56, 'FR': -46, 'BL': -12, 'BR': -12}, feet={'FL': 44, 'FR': 34}, at=(-.08, 0, .14))),
    (.56, pose(lean=14, neck=30, head=46, legs={'FL': 20, 'FR': 20, 'BL': 30, 'BR': 30}, at=(.18, 0, 0))),
    (.66, pose(lean=10, neck=26, head=40, legs={'FL': 10, 'FR': 10, 'BL': 20, 'BR': 20}, at=(.2, 0, 0))),
    (1, pose()),
], hit=.55, done=.65, end=.9)
fig.clip('Chew', 1.2, [
    (0, pose(neck=-12, head=-4)),
    (.25, pose(neck=-12, head=-4, chew=8)),
    (.5, pose(neck=-12, head=-2)),
    (.75, pose(neck=-12, head=-4, chew=-8)),
], loop=True)

fig.write(OUT, 'goat', {'tall': 1.15}, texture=512, quality=82)
