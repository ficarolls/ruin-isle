"""Builds public/thornling.glb: the Thornling, the forest's ball of wrapped roots and thorns, our own Tripo body with
bones and motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/thornling.py -- thornling-model.glb public/thornling.glb

- thornling-model.glb: the Thornling from Tripo Studio (model 01a2b015-2d2e-74f4-b74f-15d97804e2fa, made from our own
  four views of the accepted picture of the new foes, not rigged), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy thornling.meshopt.glb thornling-model.glb
  Tripo made the ball two thirds as deep as it is wide: it is made round here.

A small foe: one skinned body `ThornlingBody` (one material, at most 1 500 triangles) and its motions: Idle (it
breathes, peeks), Walk (it scuttles on four root feet), RollWind (it tucks its feet and curls, the wind-up anyone can
read), Roll (it rolls, looped; the game moves it and bounces it off trees), Burst (it swells and shivers, then its
thorns snap out: the game shoots the needles all round), Hurt, Thrown (it tumbles) and Death (it sags and sinks; the
game turns it to ash). Root and Body carry scale. The blow table and its height are in the scene's extras `thornling`.
"""
import sys
from pathlib import Path

from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged, eye_marks  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
CENTRE = .56                     # the ball's middle over its feet, in its own units (1 tall)
BONES = [('Root', (0, 0, 0), (0, 0, .2), None),
         ('Body', (0, 0, CENTRE), (.3, 0, CENTRE), 'Root')]
for x, end in ((.16, 'F'), (-.16, 'B')):
    for y, side in ((.2, 'L'), (-.2, 'R')):
        BONES.append((f'Leg{end}{side}', (x, y, .24), (x * 1.2, y * 1.2, 0), 'Root'))


def round_it(fig):
    """Tripo's ball is flat front to back: grown to round, about its own middle."""
    body = fig.body
    xs = [v.co.x for v in body.data.vertices]
    ys = [v.co.y for v in body.data.vertices]
    k = (max(ys) - min(ys)) / (max(xs) - min(xs))
    mid = (max(xs) + min(xs)) / 2
    body.data.transform(Matrix.Translation((mid, 0, 0)) @ Matrix.Diagonal((k, 1, 1, 1)) @ Matrix.Translation((-mid, 0, 0)))
    print('ROUND: depth grown', round(k, 2))


fig = Rigged(SOURCE, 'Thornling', triangles=1450, bones=BONES, melted=1450, prepare=round_it, rigid=True)
LEGS = ('FL', 'FR', 'BL', 'BR')


def ball_whole(fig, above=.27):
    """The ball is one rigid thing: what lies above the feet follows the body alone, so tucking the feet never
    pinches it."""
    groups = fig.body.vertex_groups
    body, legs = groups['Body'], [groups['Leg' + k] for k in LEGS]
    high = [v.index for v in fig.body.data.vertices if v.co.z > above]
    for g in legs:
        g.remove(high)
    body.add(high, 1.0, 'REPLACE')
    print('BALL whole:', len(high), 'points on the body alone')


ball_whole(fig)
# `_eyes`: the two dark slits in the front gap of its roots; the game makes them glow violet.
eye_marks(fig, lambda c: c.max() < .16, ahead=.1, low=.35)


def pose(lean=0, roll=0, spin=0, tuck=0.0, swell=1.0, squash=1.0, at=(0, 0, 0), legs=None):
    """lean: tips forward (- back); spin: the ball turns forward about its middle (rolling); roll: onto its side;
    tuck: 0..1 the feet drawn in under the ball; swell: the ball alone grows (thorns out); squash < 1 flattens all;
    legs: {leg: swung back (+) or forward (-)}."""
    k, s = squash, swell
    t = max(.05, 1 - tuck)
    turns = {'Body': (roll, lean + spin, 0)}
    scales = {'Root': (1 / k ** .5, k, 1 / k ** .5), 'Body': (s, s, s)}
    for leg in LEGS:
        turns['Leg' + leg] = (0, (legs or {}).get(leg, 0), 0)
        scales['Leg' + leg] = (t, t, t)
    return dict(at=at, turns=turns, scales=scales)


fig.clip('Idle', 1.6, [(0, pose()), (.35, pose(squash=.94, swell=1.03)), (.7, pose(lean=6, squash=1.02))], loop=True)


def walk_keys(n=8, swing=26):
    import math
    keys = []
    for i in range(n):
        t = i / n
        a = math.sin(2 * math.pi * t) * swing
        keys.append((t, pose(lean=6, squash=1 - .05 * abs(math.sin(4 * math.pi * t)), at=(0, 0, .02 * abs(math.sin(4 * math.pi * t))),
                             legs={'FL': a, 'BR': a, 'FR': -a, 'BL': -a})))
    return keys


fig.clip('Walk', .6, walk_keys(), loop=True)
CURLED = pose(tuck=1, squash=.92, lean=-8)
fig.clip('RollWind', .7, [(0, pose()), (.45, pose(tuck=.7, squash=.85, lean=-14)), (1, CURLED)])
fig.clip('Roll', .5, [(i / 4, pose(tuck=1, spin=90 * i, at=(0, 0, -.04))) for i in range(5)], loop=True)
fig.clip('Burst', 1.3, [
    (0, pose()),
    (.3, pose(swell=1.12, squash=.9, lean=-4)),
    (.42, pose(swell=1.08, squash=.92, lean=4)),
    (.5, pose(swell=1.14, squash=.9, lean=-4)),
    (.56, pose(swell=1.32, squash=1.08, at=(0, 0, .06))),
    (.7, pose(swell=1.2, squash=1.0)),
    (1, pose()),
], hit=.56, done=.62, end=.9)
fig.clip('Hurt', .5, [(0, pose()), (.3, pose(lean=-24, squash=.85, at=(-.06, 0, 0))), (1, pose())])
fig.clip('Thrown', 1.0, [
    (0, pose()),
    (.3, pose(tuck=.8, roll=90, at=(0, -.1, .3))),
    (.6, pose(tuck=.8, roll=200, at=(0, -.25, .05))),
    (1, pose(tuck=.4, roll=180, at=(0, -.3, 0), squash=.9)),
])
fig.clip('Death', 1.4, [(0, pose()), (.4, pose(squash=.75, swell=.95, lean=10)), (1, pose(squash=.4, swell=.85, tuck=.6, lean=16))])

fig.write(OUT, 'thornling', {'tall': .7}, texture=512, quality=80)
