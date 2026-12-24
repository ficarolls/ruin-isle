"""Builds the vigil of the Last Keeper: the stone of the square, the stair and the court, the temple on its mountain,
the piers and the rock under everything, and a kit of stones the stage lays along the bridge (they fall when it falls).

blender -b --factory-startup --python-exit-code 1 -P tools/vigil.py -- public/vigil.glb
The export runs tools/pack.py, then npx -y @gltf-transform/cli@4.5.1 meshopt --level high --quantize-position 16.

The guardian statue: from Tripo's rigged standing model the body that wakes (clip Kneel to begin from), from Tripo's
kneeling statue the still copies that kneel on every plinth:
blender -b --factory-startup --python-exit-code 1 -P tools/vigil.py -- sculpt <kneeling.glb> <statue-kneel.glb>
blender -b --factory-startup --python-exit-code 1 -P tools/vigil.py -- guardian <rigged.glb> <kneeling.glb> public/guardian.glb <statue-kneel.glb>
The guardian export is quantized, then runs tools/slim.py and npx -y @gltf-transform/cli@4.5.1 meshopt --level high.
Its bone translations and scales are kept lossless so the giant's kneel stays within a millimetre.

Every size comes from src/levels/vigil/land.js (copied below); test/vigil-world.test.js checks that they agree.
Kit pieces stand on their own origin: floor stones hang from their top face, the rest stand on their foot.
"""
import math
import pathlib
import subprocess
import sys

import bpy

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from finish_glb import CLI, finish_glb

ARGS = sys.argv[sys.argv.index('--') + 1:]

# ---------------------------------------------------------------- land.js
SQUARE_R = 15
BRIDGE_HALF, BRIDGE_SOUTH = 4, 74
BRIDGE_FOOT = math.sqrt(SQUARE_R ** 2 - BRIDGE_HALF ** 2)
STAIR_HALF, STAIR_FROM, STAIR_TO, RISE = 5, -15, -51, 18
COURT_HALF, COURT_SOUTH, COURT_NORTH = 13, -51, -63
DOOR_W, DOOR_H = 5, 8.4
BRAZIER_X, BRAZIER_Z = 11.2, -61.3
BRIDGE_PAIRS = [56, 42, 28]
PAIR_X = 11
SQUARE_STATUES = [-.62, .62, 2.36, -2.36]
GUARDIAN = math.pi / 2
PILLARS = [(64, -118), (71, -115), (78, -112), (85, -109)]
PILLAR_Y = -10
ISLAND = (74, -115)
CLOUDS = -26


def ring_at(angle, r):
    """A point round the square: angle 0 is north, a quarter turn east."""
    return math.sin(angle) * r, -math.cos(angle) * r


def at_(x, y, z):
    return (x, -z, y)


def walkable(x, z, margin=.6):
    """land.js walk(), with the hero's reach: where nothing but floor may stand."""
    if math.hypot(x, z) < SQUARE_R + margin:
        return True
    if abs(x) < BRIDGE_HALF + margin and -margin < z < BRIDGE_SOUTH + margin:
        return True
    if abs(x) < STAIR_HALF + margin and STAIR_TO - 2 - margin < z < margin:
        return True
    return abs(x) < COURT_HALF + margin and COURT_NORTH - margin < z < COURT_SOUTH + margin


def floor(x, z):
    """land.js height()."""
    if z > STAIR_FROM + 1 or math.hypot(x, z) < SQUARE_R:
        return 0
    return min(1, max(0, (STAIR_FROM - z) / (STAIR_FROM - STAIR_TO))) * RISE


def rock_clear(s, x, y, z, sx, sy, sz):
    """A rock that never rises out of the walkable floor: it sinks until its top is under the stone there."""
    for _ in range(40):
        worst = -1
        for i in range(-6, 7):
            for k in range(-6, 7):
                u, v = i / 6, k / 6
                if u * u + v * v >= 1:
                    continue
                px, pz = x + u * sx * 1.1, z + v * sz * 1.1
                if walkable(px, pz):
                    worst = max(worst, y + sy * math.sqrt(max(0, 1 - u * u - v * v)) * 1.1 - floor(px, pz) + .3)
        if worst <= 0:
            break
        y -= worst + .2
    s.rock(x, y, z, sx, sy, sz, detail=3, rough=.2)


def dim(s, first, glow):
    """Carvings made since face `first` glow only this much: a floor stays calm under a fight."""
    s.bm.faces.ensure_lookup_table()
    for face in s.bm.faces[first:]:
        for loop in face.loops:
            r, g, b, a = loop[s.color]
            loop[s.color] = (r, g, b * glow, a)


def build_place(out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    from stone import R, Stone, made  # noqa: E402

    # ------------------------------------------------------------ the kit the stage lays along the bridge
    for i in range(3):
        s = Stone(f'k_slab{i}')
        s.block(0, -.26, 0, 1.6, .26, 1.0, bevel=.05, rough=.025, tint=.3 + .2 * i)
        s.done()
    s = Stone('k_beam')                    # the body of the deck under one metre of slabs, and its corbels
    s.block(0, -1.9, 0, BRIDGE_HALF * 2 + 1.3, 1.64, 1.0, bevel=.04, rough=.02, tint=.3)
    for side in (-1, 1):
        s.block(side * (BRIDGE_HALF + .55), -2.35, 0, .5, .5, .9, bevel=.06, rough=.03, tint=.5)
    s.done()
    s = Stone('k_wall')                    # one metre of parapet with its coping
    s.block(0, 0, 0, .58, .78, 1.0, bevel=.07, rough=.03, tint=.45)
    s.block(0, .78, 0, .74, .16, 1.04, bevel=.05, rough=.02, tint=.8)
    s.done()
    s = Stone('k_lantern')                 # a lantern post: a block whose four windows hold the warm light
    s.block(0, 0, 0, .8, .62, .8, bevel=.06, rough=.03, tint=.5)
    s.block(0, .62, 0, .5, .5, .76, bevel=0, rough=0, tint=0, glow=1)
    s.block(0, .62, 0, .76, .5, .5, bevel=0, rough=0, tint=0, glow=1)
    for dx, dz in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        s.block(dx * .3, .62, dz * .3, .2, .5, .2, bevel=.03, rough=.01, tint=.55)
    s.block(0, 1.12, 0, .92, .18, .92, bevel=.06, rough=.02, tint=.8)
    s.block(0, 1.3, 0, .5, .14, .5, bevel=.05, rough=.02, tint=.7)
    s.done()
    # The bowl a guardian holds out: a wide shallow dish with a carved band, the coals glow. 1 m across.
    s = Stone('k_bowl')
    s.drum(0, 0, 0, .16, .08, sides=14, top=.2, bevel=.02, tint=.4)
    s.drum(0, .08, 0, .26, .2, sides=18, top=.5, bevel=.03, tint=.55)
    s.drum(0, .28, 0, .5, .07, sides=18, top=.48, bevel=.02, tint=.75)
    for k in range(12):
        a = math.tau * k / 12
        s.block(math.sin(a) * .39, .15, math.cos(a) * .39, .17, .045, .03, yaw=a, roll=.6 * (1 if k % 2 else -1), bevel=.008, rough=0, tint=.9)
    first = len(s.bm.verts)
    s.ball(0, .3, 0, .4, detail=2, tint=.1, glow=1)
    s.bm.verts.ensure_lookup_table()
    for v in s.bm.verts[first:]:
        # Only a low dome of coals shows over the rim; below, the coals stay inside the bowl's walls.
        v.co.z = .3 + (v.co.z - .3) * (.18 if v.co.z > .3 else .3)
        v.co.x *= .92
        v.co.y *= .92
    s.done()
    s = Stone('k_rock')
    s.rock(0, 0, 0, 1, 1, 1, detail=2, rough=.14)
    s.done(weighted=False)

    # ------------------------------------------------------------ the square: rings of slabs round a carved sun
    s = Stone('square')
    s.drum(0, -1.3, 0, SQUARE_R + 1.25, 1.2, sides=72, bevel=.12, rough=0, tint=.3)   # its top under the slabs
    rings = [(0, 3.2, 1), (3.2, 5.6, 14), (5.6, 8.1, 22), (8.1, 10.6, 30), (10.6, 13.0, 38), (13.0, SQUARE_R + 1.2, 48)]
    for r0, r1, n in rings:
        if n == 1:
            s.drum(0, -.14, 0, r1 - .04, .14, sides=40, bevel=.04, rough=0, tint=.2)
            continue
        for k in range(n):
            a0, a1 = math.tau * k / n, math.tau * (k + 1) / n
            a, r = (a0 + a1) / 2 + (.5 / n if n % 4 else 0), (r0 + r1) / 2
            s.block(math.sin(a) * r, -.12, -math.cos(a) * r, r * (a1 - a0) - .07, .12, r1 - r0 - .07, yaw=-a, bevel=.04, rough=.018, tint=.25 + R.random() * .5)
    first = len(s.bm.faces)
    s.sun((0, .01, 0), (0, 1, 0), 2.9, depth=.05, up=(0, 0, -1))
    dim(s, first, 0)
    s.ring((0, .01, 0), (0, 1, 0), 6.8, 7.15, .035, glow=0, tint=.8, n=80)
    # The parapet round it, open to the bridge, the stair, and the bay where the guardian kneels; lanterns in it.
    n = 64
    for k in range(n):
        a = math.tau * (k + .5) / n
        if abs(a - math.pi) < .31 or a < .38 or a > math.tau - .38 or abs(a - GUARDIAN) < .2:
            continue
        x, z = ring_at(a, SQUARE_R + .55)
        if k % 6 == 3:
            s.block(x, 0, z, .8, .62, .8, yaw=-a, bevel=.06, rough=.03, tint=.5)
            s.block(x, .62, z, .52, .5, .52, yaw=-a, bevel=0, rough=0, tint=0, glow=1)
            s.block(x, 1.12, z, .92, .18, .92, yaw=-a, bevel=.06, rough=.02, tint=.8)
            s.block(x, 1.3, z, .5, .14, .5, yaw=-a, bevel=.05, rough=.02, tint=.7)
        else:
            w = math.tau * (SQUARE_R + .55) / n + .02
            s.block(x, 0, z, w, .78, .58, yaw=-a, bevel=.07, rough=.03, tint=.45)
            s.block(x, .78, z, w + .04, .16, .74, yaw=-a, bevel=.05, rough=.02, tint=.8)
    # The guardian's bay: a ledge out over the drop where it kneels.
    gx, gz = ring_at(GUARDIAN, SQUARE_R + 2.4)
    s.block(gx, -1.4, gz, 6.4, 1.4, 6.4, yaw=-GUARDIAN, bevel=.12, rough=.02, tint=.35)
    s.done()

    # ------------------------------------------------------------ the stair up to the court, and the court
    s = Stone('court')
    steps = 40
    tread = (STAIR_FROM - STAIR_TO) / steps
    for i in range(steps):
        top = (i + .5) * RISE / steps
        z = STAIR_FROM - (i + .5) * tread
        for k, w in enumerate((3.4, 3.2, 3.4)):
            x = -STAIR_HALF + sum((3.4, 3.2, 3.4)[:k]) + w / 2
            s.block(x, -2, z, w - .05, top + 2, tread + .03, bevel=.05, rough=.02, tint=.3 + .15 * k)
    for side in (-1, 1):                 # the stair's side walls, stepped with it, with a lantern at the top
        for i in range(steps):
            top = (i + .5) * RISE / steps
            s.block(side * (STAIR_HALF + .35), -2, STAIR_FROM - (i + .5) * tread, .7, top + 2.9, tread + .02, bevel=.06, rough=.03, tint=.45)
        for i in range(0, steps, 4):         # lanterns climb with the stair
            top = (i + .5) * RISE / steps
            z = STAIR_FROM - (i + .5) * tread
            s.block(side * (STAIR_HALF + .35), top + .9, z, .8, .62, .8, bevel=.06, rough=.03, tint=.5)
            s.block(side * (STAIR_HALF + .35), top + 1.52, z, .52, .5, .52, bevel=0, rough=0, tint=0, glow=1)
            s.block(side * (STAIR_HALF + .35), top + 2.02, z, .92, .18, .92, bevel=.06, rough=.02, tint=.8)
    # The stair's body: masonry under the steps, down into the rock.
    s.block(0, -12, (STAIR_FROM + STAIR_TO) / 2, 2 * STAIR_HALF + 1.4, 11.6, STAIR_FROM - STAIR_TO - 2, bevel=.12, rough=.02, tint=.3)
    # The court's floor: a block of masonry, flagstones in rows, a ring carved before the door.
    s.block(0, RISE - 8.1, (COURT_SOUTH + COURT_NORTH) / 2, COURT_HALF * 2 + 1.4, 8, COURT_SOUTH - COURT_NORTH + 1, bevel=.1, rough=0, tint=.3)
    z = COURT_SOUTH
    row = 0
    while z > COURT_NORTH:
        d = min(1.5, z - COURT_NORTH)
        x = -COURT_HALF - .7 + (.8 if row % 2 else 0)
        if row % 2:
            s.block(-COURT_HALF - .3, RISE - .12, z - d / 2, .78, .12, d - .06, bevel=.03, rough=.015)
        while x < COURT_HALF + .7:
            w = min(1.6, COURT_HALF + .7 - x)
            s.block(x + w / 2, RISE - .12, z - d / 2, w - .06, .12, d - .06, bevel=.035, rough=.018, tint=.25 + R.random() * .5)
            x += w
        z -= d
        row += 1
    s.ring((0, RISE + .01, COURT_NORTH + 5.5), (0, 1, 0), 4.2, 4.55, .035, glow=0, tint=.8, n=60)
    first = len(s.bm.faces)
    s.sun((0, RISE + .01, COURT_NORTH + 5.5), (0, 1, 0), 3.6, depth=.04, up=(0, 0, -1))
    dim(s, first, 0)
    for side in (-1, 1):                 # the court's parapet, with lanterns at its corners
        for k in range(int(COURT_SOUTH - COURT_NORTH)):
            zz = COURT_SOUTH - k - .5
            if k in (0, 11) or k == int(COURT_SOUTH - COURT_NORTH) - 1:
                s.block(side * (COURT_HALF + .45), RISE, zz, .8, .62, .8, bevel=.06, rough=.03, tint=.5)
                s.block(side * (COURT_HALF + .45), RISE + .62, zz, .52, .5, .52, bevel=0, rough=0, tint=0, glow=1)
                s.block(side * (COURT_HALF + .45), RISE + 1.12, zz, .92, .18, .92, bevel=.06, rough=.02, tint=.8)
            else:
                s.block(side * (COURT_HALF + .45), RISE, zz, .58, .78, 1.0, bevel=.07, rough=.03, tint=.45)
                s.block(side * (COURT_HALF + .45), RISE + .78, zz, .74, .16, 1.04, bevel=.05, rough=.02, tint=.8)
        for k in range(int(COURT_HALF - STAIR_HALF - .5)):
            xx = side * (STAIR_HALF + 1.2 + k)
            s.block(xx, RISE, COURT_SOUTH + .45, 1.0, .78, .58, bevel=.07, rough=.03, tint=.45)
            s.block(xx, RISE + .78, COURT_SOUTH + .45, 1.04, .16, .74, bevel=.05, rough=.02, tint=.8)
        # Two great braziers in the court's north corners: the temple's own gold fire, out of the duel's ground.
        bx = side * BRAZIER_X
        s.drum(bx, RISE, BRAZIER_Z, .9, .4, sides=12, top=.75, tint=.3)
        s.drum(bx, RISE + .4, BRAZIER_Z, .45, 1.5, sides=10, flutes=True, tint=.4)
        s.drum(bx, RISE + 1.9, BRAZIER_Z, 1.3, .45, sides=14, top=1.45, tint=.6)
        s.ball(bx, RISE + 2.35, BRAZIER_Z, .95, detail=2, tint=.1, glow=1)
    for v in s.bm.verts:                   # only the top of the brazier coals shows over the rim
        if v.co.z > RISE + 2.36 and abs(abs(v.co.x) - BRAZIER_X) < 1.2 and abs(v.co.y + BRAZIER_Z) < 1.2:
            v.co.z = RISE + 2.36 + (v.co.z - RISE - 2.36) * .25
    s.done()

    # ------------------------------------------------------------ the temple: a stepped face, an arcade on each side,
    # two towers whose windows burn, a great round window over the door and a dome behind
    s = Stone('temple')
    # The face stands back from the court's edge: its plinth, buttresses and door frames come out up to 1.2 m.
    y0, face = RISE, COURT_NORTH - 1.8
    # The face round the door: a stepped plinth, big courses, two carved bands.
    for side in (-1, 1):
        x_in, x_out = side * (DOOR_W / 2 + 1.4), side * 9
        for k in range(3):
            a, b = sorted((x_in + side * k * .35, x_out + side * .4))
            s.block((a + b) / 2, y0 - .05 + k * .35, face + .9 - k * .4, b - a, .38, 1.0, bevel=.06, rough=.02, tint=.45)
        s.wall(x_in, face - 1, x_out, face - 1, lambda t: y0 + 15, thick=2.2, foot=y0 + 1.0, long=2.6, course=1.5)
        for band in (5.6, 10.8):
            a, b = sorted((x_in, x_out))
            s.block((a + b) / 2, y0 + band, face + .25, b - a, .5, .5, bevel=.08, rough=.01, tint=.85)
        for k in range(2):           # buttresses with burning slits between them
            x = side * (4.6 + k * 3.6)
            s.block(x, y0, face + .3, 1.4, 13.2 - k * 1.8, 1.6, bevel=.14, rough=.04, tint=.5)
            s.block(x, y0 + 13.2 - k * 1.8, face + .3, 1.8, .5, 2, bevel=.1, rough=.02, tint=.85)
        s.block(side * 6.4, y0 + 3.2, face - .02, .7, 5.4, .3, bevel=0, rough=0, tint=0, glow=1)
        s.block(side * 6.4, y0 + 2.8, face + .25, 1.3, .4, .6, bevel=.05, rough=.01, tint=.7)
    # The door: three frames stepping back into the wall, a lintel; above it the round window, the sun of the island.
    for k in range(3):
        w, h = DOOR_W + 2.6 - k * .9, DOOR_H + 1.2 - k * .45
        for side in (-1, 1):
            s.block(side * (w / 2 - .35), y0, face + .6 - k * .7, .7, h, .75, bevel=.08, rough=.02, tint=.75 - k * .15)
        s.block(0, y0 + h, face + .6 - k * .7, w + .2, .7, .75, bevel=.08, rough=.02, tint=.8 - k * .15)
    s.block(0, y0 + DOOR_H + 1.9, face - .6, DOOR_W + 6.4, 6.4, 1.2, bevel=.1, rough=.02, tint=.5)
    s.ring((0, y0 + DOOR_H + 5.2, face + .05), (0, 0, 1), 2.1, 2.7, .35, glow=0, tint=.85)
    s.ring((0, y0 + DOOR_H + 5.2, face - .2), (0, 0, 1), 0, 2.1, .05, glow=1, tint=0)
    for k in range(8):
        a = math.tau * k / 8
        s.block(math.sin(a) * 1.1, y0 + DOOR_H + 5.2 + math.cos(a) * 1.1 - .1, face - .1, .22, .22, .4, bevel=.02, rough=0, tint=.7)
    s.block(0, y0 + 15, face - 1, 19.5, 1.1, 2.8, bevel=.14, rough=.03, tint=.8)
    s.block(0, y0 + 16.1, face - 1.6, 12, 3.4, 2.2, bevel=.12, rough=.02, tint=.5)
    s.block(0, y0 + 19.5, face - 1.6, 13, .7, 2.6, bevel=.1, rough=.02, tint=.8)
    # The threshold: the court's stone runs on under the frames to the dark of the doorway.
    s.block(0, y0 - 8.1, (COURT_NORTH + face - 2.4) / 2, DOOR_W + 3.2, 8.1, COURT_NORTH - face + 2.6, bevel=.06, rough=.01, tint=.35)
    # The dark inside of the door, deep behind the frames.
    s.block(0, y0, face - 2.4, DOOR_W + .4, DOOR_H + .2, .3, bevel=0, rough=0, tint=0)
    # Arcades: lower wings set back on each side, their arches lit from within.
    for side in (-1, 1):
        for k in range(4):
            x = side * (10.8 + k * 3.4)
            s.block(x - side * 1.55, y0, face - 3, .9, 7.4, 1.6, bevel=.08, rough=.03, tint=.5)
            s.arch(x, face - 3, y0 + 4.6, 1.15, 1.4, .55, n=7)
            s.block(x, y0, face - 3.9, 2.3, 5.9, .3, bevel=0, rough=0, tint=0, glow=1)
        s.block(side * 22.3, y0, face - 3, .9, 7.4, 1.6, bevel=.08, rough=.03, tint=.5)
        s.block(side * 16.6, y0 + 7.4, face - 3, 13, .6, 2.2, bevel=.08, rough=.02, tint=.8)
        s.block(side * 16.6, y0 + 8, face - 4.6, 12.6, 2.4, 4, bevel=.1, rough=.03, tint=.4)
        s.block(side * 16.6, y0 - 4, face - 4.6, 13.6, 4, 5.4, bevel=.1, rough=.03, tint=.35)
    # The towers: tall drums with burning slits and a lantern at the top that holds the light.
    for side in (-1, 1):
        tx, tz = side * 11.6, face - 7
        s.drum(tx, y0, tz, 3.2, 2, sides=16, bevel=.12, tint=.3)
        s.drum(tx, y0 + 2, tz, 2.7, 22, sides=16, top=2.35, bevel=.1, tint=.4)
        for lvl in (6, 12.5, 19):
            s.block(tx, y0 + lvl, tz + 2.45, .55, 3.2, .3, bevel=0, rough=0, tint=0, glow=1)
        s.drum(tx, y0 + 24, tz, 2.9, .8, sides=16, bevel=.1, tint=.8)
        s.drum(tx, y0 + 24.8, tz, 2.1, 4.2, sides=12, top=1.9, bevel=.08, tint=.5)
        for k in range(4):
            a = math.tau * k / 4 + math.pi / 4 + .3
            s.block(tx + math.sin(a) * 1.95, y0 + 25.3, tz + math.cos(a) * 1.95, .8, 2.8, .3, yaw=a, bevel=0, rough=0, tint=0, glow=1)
        s.drum(tx, y0 + 29, tz, 2.5, .5, sides=12, bevel=.08, tint=.8)
        s.drum(tx, y0 + 29.5, tz, 1.25, 4.4, sides=8, top=.05, bevel=.02, tint=.6)
    # The hall behind and its dome.
    s.block(0, y0, face - 14, 22, 18, 16, bevel=.16, rough=.04, tint=.35)
    s.drum(0, y0 + 18, face - 15, 9.6, 6, sides=28, bevel=.14, tint=.4)
    for k in range(12):
        a = math.tau * k / 12
        s.block(math.sin(a) * 9.62, y0 + 19.2, face - 15 + math.cos(a) * 9.62, .6, 3.4, .3, yaw=a, bevel=0, rough=0, tint=0, glow=1)
    s.drum(0, y0 + 24, face - 15, 10.1, .8, sides=28, bevel=.12, tint=.8)
    s.ball(0, y0 + 24.8, face - 15, 8.8, detail=3, tint=.5, glow=0)
    s.drum(0, y0 + 32.8, face - 15, 1.5, 3, sides=10, bevel=.06, tint=.8)
    s.block(0, y0 + 33.3, face - 15, 2.2, 1.6, 2.2, bevel=0, rough=0, tint=0, glow=1)
    s.done()

    # ------------------------------------------------------------ piers, plinths and the rock under everything
    s = Stone('piers')
    # Under the square: its masonry cone, a ring of corbels, then rock down into the clouds.
    s.drum(0, -9, 0, SQUARE_R - 1.5, 7.8, sides=48, top=SQUARE_R + 1.1, bevel=.1, rough=0, tint=.35)
    for k in range(40):
        a = math.tau * k / 40
        x, z = ring_at(a, SQUARE_R + .7)
        s.block(x, -2.4, z, .7, 1.2, .9, yaw=-a, bevel=.06, rough=.03, tint=.5)
    for k in range(14):
        a = math.tau * k / 14 + R.uniform(-.1, .1)
        x, z = ring_at(a, R.uniform(7, 12))
        s.rock(x, -16 - R.uniform(0, 6), z, R.uniform(5, 8), R.uniform(8, 12), R.uniform(5, 8), detail=3, rough=.2)
    # The bridge's piers: a column under every pair of guardians, a cross beam that carries their plinths.
    for z in BRIDGE_PAIRS + [BRIDGE_SOUTH - 1.5]:
        s.drum(0, CLOUDS - 4, z, 3.2, -CLOUDS + 1.6, sides=16, top=2.5, bevel=.1, rough=.03, tint=.35)
        s.block(0, -3.8, z, 2 * (BRIDGE_HALF + 1.2), 1.6, 3.4, bevel=.1, rough=.02, tint=.4)
        s.block(0, -2.6, z, 2 * (BRIDGE_HALF + .8), .6, 2.6, bevel=.06, rough=.02, tint=.5)
        if z in BRIDGE_PAIRS:
            for side in (-1, 1):
                s.block(side * (PAIR_X + BRIDGE_HALF + .8) / 2, -2.6, z, PAIR_X - BRIDGE_HALF - .2, 1, 2.6, bevel=.08, rough=.02, tint=.4)
                s.block(side * PAIR_X, -1.5, z, 6.4, 1.5, 7, bevel=.12, rough=.02, tint=.35)
                s.drum(side * PAIR_X, CLOUDS - 4, z, 2.6, -CLOUDS + 2.5, sides=12, top=2, bevel=.1, rough=.03, tint=.3)
        for side in (-1, 1):
            s.rock(side * R.uniform(.5, 2), CLOUDS + R.uniform(-1, 3), z + R.uniform(-1.5, 1.5), R.uniform(4, 6), R.uniform(4, 7), R.uniform(4, 6), detail=3, rough=.2)
    # The plinths round the square, on brackets out of its cone.
    for a in SQUARE_STATUES:
        x, z = ring_at(a, SQUARE_R + 6.2)
        s.block(x, -1.5, z, 6.4, 1.5, 6.4, yaw=-a, bevel=.12, rough=.02, tint=.35)
        mx, mz = ring_at(a, SQUARE_R + 2.6)
        s.block(mx, -2.4, mz, 2.8, 1.6, 5.6, yaw=-a, bevel=.08, rough=.02, tint=.4)
        s.drum(x, CLOUDS - 6, z, 2.6, -CLOUDS + 4.5, sides=12, top=2, bevel=.1, rough=.03, tint=.3)
    gx, gz = ring_at(GUARDIAN, SQUARE_R + 2.4)
    s.drum(gx, CLOUDS - 6, gz, 2.6, -CLOUDS + 4.6, sides=12, top=2.2, bevel=.1, rough=.03, tint=.3)
    # Far to the east, a small island over the clouds: a town whose windows burn, and the four beacons in a row.
    ix, iz = ISLAND
    for k in range(9):
        a = k / 9 * math.tau
        s.rock(ix + math.cos(a) * R.uniform(8, 16), PILLAR_Y - 10 - R.uniform(0, 6), iz + math.sin(a) * R.uniform(6, 12), R.uniform(9, 14), 9, R.uniform(8, 12), detail=2, rough=.2)
    s.drum(ix, PILLAR_Y - 3, iz, 24, 3, sides=20, top=21, bevel=.3, rough=.4, tint=.25)
    for k in range(22):
        x, z = ix + R.uniform(-16, 16), iz + R.uniform(-10, 10)
        if any(math.hypot(x - px, z - pz) < 4 for px, pz in PILLARS):
            continue                        # the beacons stand clear
        h = R.uniform(1.5, 5)
        s.block(x, PILLAR_Y, z, R.uniform(1.5, 3), h, R.uniform(1.5, 3), yaw=R.uniform(0, 3), bevel=.1, rough=0, tint=.5)
        s.block(x, PILLAR_Y + h * .45, z, R.uniform(1.6, 3.1), h * .25, .4, yaw=R.uniform(0, 3), bevel=0, rough=0, tint=0, glow=1)
    for px, pz in PILLARS:
        s.drum(px, PILLAR_Y, pz, 1.8, 2.2, sides=12, top=1.4, bevel=.06, tint=.5)
        s.drum(px, PILLAR_Y + 2.2, pz, 2.2, .6, sides=14, top=2.6, bevel=.06, tint=.7)
    s.done(weighted=False)

    # The mountain that carries the court and the temple: cliffs out of the clouds under it, a summit behind it.
    s = Stone('mountain')
    CN = COURT_NORTH
    for k in range(30):                    # beside the stair and under the court, rising to them
        x = R.choice((-1, 1)) * R.uniform(STAIR_HALF + 4, COURT_HALF + 12)
        z = R.uniform(CN - 8, STAIR_FROM - 2)
        top = RISE * min(1, max(0, (STAIR_FROM - z) / (STAIR_FROM - STAIR_TO))) - 1.5
        rock_clear(s, x, top - R.uniform(4, 10), z, R.uniform(5, 9), R.uniform(8, 13), R.uniform(5, 9))
    for k in range(16):                    # the cliff face under the court, down into the clouds
        x, z = R.uniform(-28, 28), R.uniform(STAIR_TO - 2, STAIR_FROM - 6)
        rock_clear(s, x, R.uniform(-30, -12), z, R.uniform(8, 13), R.uniform(14, 20), R.uniform(8, 12))
    for side in (-1, 1):                   # shoulders round the wings
        for k in range(7):
            rock_clear(s, side * R.uniform(24, 40), RISE + R.uniform(-18, -4), R.uniform(CN - 16, CN + 14), R.uniform(7, 11), R.uniform(12, 20), R.uniform(7, 11))
    for side in (-1, 1):                   # crags close round the temple, stacked rocks that narrow to a point
        for k in range(5):
            x, z = side * R.uniform(26, 40), R.uniform(CN - 22, CN - 2)
            base, tall = RISE - 6, R.uniform(20, 36) * (1.25 - abs(x) / 60)
            for j in range(4):
                w = (1 - j / 4.6) * R.uniform(5, 8)
                rock_clear(s, x + R.uniform(-1.5, 1.5), base + tall * j / 4, z + R.uniform(-1.5, 1.5), w, tall / 3.2, w)
    for k in range(9):                     # the summit behind the dome: the temple stands at the mountain's foot
        x, z = R.uniform(-34, 34), R.uniform(CN - 24, CN - 48)
        tall = 46 - abs(x) * .6
        for j in range(5):
            w = (1 - j / 5.5) * R.uniform(9, 14)
            s.rock(x + R.uniform(-2, 2), RISE - 14 + tall * j / 5, z, w, tall / 3.4, w, detail=2, rough=.2)
    for k in range(14):                    # far crags, lower, round the summit
        x, z = R.uniform(-70, 45), R.uniform(CN - 40, CN - 80)
        tall = 30 + (1 - abs(x) / 70) * 24
        s.rock(x, tall * .15 - 18, z, R.uniform(8, 13), tall, R.uniform(8, 13), detail=2, rough=.18)
    s.done(weighted=False)

    # ------------------------------------------------------------ occlusion into the vertex colour, then out
    material = bpy.data.materials.new('stone')
    for thing in made:
        thing.data.materials.append(material)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 32
    scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 2.4
    for thing in made:
        for other in made:
            other.hide_render = other is not thing and other.name.startswith('k_')
        if thing.name.startswith('k_'):
            for other in made:
                other.hide_render = other is not thing
        colors = thing.data.color_attributes['Color'].data
        old = [tuple(c.color) for c in colors]
        # Floors take only near occlusion: their big slabs have few corners, a far reach would paint triangles on them.
        scene.world.light_settings.distance = .3 if thing.name in ('square', 'court') else 2.4
        bpy.ops.object.select_all(action='DESELECT')
        thing.select_set(True)
        bpy.context.view_layer.objects.active = thing
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        colors = thing.data.color_attributes['Color'].data
        for slot, was in zip(colors, old):
            slot.color = (slot.color[0], was[1], was[2], 1)
    for thing in made:
        thing.hide_render = False
        thing.data.materials.clear()
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True, export_normals=True, export_texcoords=False,
                              export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False)
    tris = {t.name: sum(len(p.vertices) - 2 for p in t.data.polygons) for t in made}
    print('TRIANGLES', sum(tris.values()), tris)
    # Nothing may stand in the way where the land says the hero walks: a ray down from head height finds only floor.
    for thing in made:
        thing.hide_viewport = thing.name.startswith('k_')
    bpy.context.view_layer.update()
    graph, bad = bpy.context.evaluated_depsgraph_get(), []
    BRAZIER = [(-BRAZIER_X, BRAZIER_Z), (BRAZIER_X, BRAZIER_Z)]
    for i in range(-60, 61):
        for k in range(int((COURT_NORTH - 1) * 4), int((BRIDGE_SOUTH + 1) * 4)):
            x, z = i * .25, k * .25
            if not walkable(x, z, -.3) or any(math.hypot(x - bx, z - bz) < 1.9 for bx, bz in BRAZIER):
                continue
            y = floor(x, z)
            # From high above: anything over walkable floor, however tall, is in the way.
            hit, at, *_ = bpy.context.scene.ray_cast(graph, at_(x, y + 60, z), (0, 0, -1), distance=61)
            if hit and at.z > y + .35 + .5 * (z < STAIR_FROM and z > STAIR_TO):
                bad.append((x, z, round(at.z - y, 2)))
    print('IN THE WAY', len(bad), bad[:12])
    if bad:
        raise RuntimeError(f'{len(bad)} spots of walkable floor have stone over them')
    finish_glb(out, animated=False, pack=True, position_bits=16)


# ---------------------------------------------------------------- the guardian statue
STATUE_TALL = 10.2                      # standing: its kneel is about as tall as the still copies
KNEEL_TALL = 8.6                        # the kneeling statue, top of the hair
NEAR, FAR, RIGGED, WAKING = 6000, 1500, 14000, 12000   # triangles of the near and far still copies and of the rigged one
# The kneel, as directions in the model's own space (Tripo: up +Z, forward -X, its left -Y): the right knee on the
# stone, the left foot forward, the back straight, the head bowed, both hands holding the bowl out before the chest.
BELT = .40                              # the statue's belt, as a share of its kneeling height
SMOOTH = 14                             # rounds of weight smoothing over the waking statue's surface
KNEEL = [
    ('mixamorig:RightUpLeg', (.06, .02, -1)), ('mixamorig:RightLeg', (1, 0, -.08)), ('mixamorig:RightFoot', (.55, 0, -.85)),
    ('mixamorig:LeftUpLeg', (-1, -.08, .1)), ('mixamorig:LeftLeg', (.05, 0, -1)), ('mixamorig:LeftFoot', (-1, 0, -.15)),
    ('mixamorig:Spine', (-.12, 0, 1)), ('mixamorig:Spine1', (-.1, 0, 1)), ('mixamorig:Spine2', (-.08, 0, 1)),
    ('mixamorig:Neck', (-.45, 0, 1)), ('mixamorig:Head', (-1.05, 0, 1)),
    ('mixamorig:LeftArm', (-.3, -.24, -.92)), ('mixamorig:LeftForeArm', (-.94, .34, -.02)), ('mixamorig:LeftHand', (-.8, .4, -.3)),
    ('mixamorig:RightArm', (-.3, .24, -.92)), ('mixamorig:RightForeArm', (-.94, -.34, -.02)), ('mixamorig:RightHand', (-.8, -.4, -.3)),
]


def build_guardian(source, kneel_source, out, sculpt=None):
    import bmesh
    from mathutils import Matrix, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent is rig)
    for o in list(bpy.data.objects):
        if o not in (rig, body):
            bpy.data.objects.remove(o)
    # Names the duel's picture finds them by.
    rig.name, body.name, body.data.name = 'guardian_rig', 'guardian_body', 'guardian_body'
    # Stand it on the origin, facing game south (+z: Blender -Y), STATUE_TALL high.
    low = min((body.matrix_world @ v.co).z for v in body.data.vertices)
    high = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    hips = rig.data.bones['mixamorig:Hips'].head_local
    k = STATUE_TALL / (high - low)
    rig.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation((-hips.x, -hips.y, -low)) @ rig.matrix_world
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    body.data.materials.clear()
    for layer in list(body.data.uv_layers):
        body.data.uv_layers.remove(layer)
    # The rigged copy stays light: fewer triangles, weights kept.
    decimate(body, RIGGED)

    # The kneel: each bone turned so it points where KNEEL says (in the model's space, now turned to face -Y).
    turn = Matrix.Rotation(math.pi / 2, 3, 'Z')
    pose = rig.pose.bones
    hip = pose['mixamorig:Hips']
    drop = (hip.head.z - .262 * STATUE_TALL / 1.0)
    hip.matrix = Matrix.Translation((0, 0, -drop)) @ hip.matrix
    bpy.context.view_layer.update()
    for name, direction in KNEEL:
        pb = pose[name]
        want = (turn @ Vector(direction)).normalized()
        now = (pb.matrix.to_3x3() @ Vector((0, 1, 0))).normalized()
        spin = now.rotation_difference(want).to_matrix()
        pb.matrix = Matrix.Translation(pb.matrix.translation) @ (spin @ pb.matrix.to_3x3()).to_4x4()
        bpy.context.view_layer.update()
    for pb in pose:
        pb.keyframe_insert('location', frame=1)
        pb.keyframe_insert('rotation_quaternion', frame=1)
        pb.keyframe_insert('scale', frame=1)
    rig.animation_data.action.name = 'Kneel'
    # The rigged body rests its knee and toes on the stone: lift the kneel so its lowest point is the floor.
    posed = body.copy()
    posed.data = body.data.copy()
    bpy.context.scene.collection.objects.link(posed)
    bpy.context.view_layer.objects.active = posed
    bpy.ops.object.select_all(action='DESELECT')
    posed.select_set(True)
    for m in list(posed.modifiers):
        if m.type == 'ARMATURE':
            bpy.ops.object.modifier_apply(modifier=m.name)
    lowest = min((posed.matrix_world @ v.co).z for v in posed.data.vertices)
    bpy.data.objects.remove(posed)
    hip.matrix = Matrix.Translation((0, 0, -lowest)) @ hip.matrix
    bpy.context.view_layer.update()
    hip.keyframe_insert('location', frame=1)
    # The still copies come from the kneeling statue (one calm mass under its cloak, made for that): the same height
    # and facing as the rigged kneel, so the woken one can take its place under the dust of the wake.
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=kneel_source)
    parts = [o for o in bpy.data.objects if o not in known and o.type == 'MESH']
    for o in [o for o in bpy.data.objects if o not in known and o.type != 'MESH']:
        bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    still = bpy.context.view_layer.objects.active
    still.parent = None
    still.data.materials.clear()
    for layer in list(still.data.uv_layers):
        still.data.uv_layers.remove(layer)
    pts = [still.matrix_world @ v.co for v in still.data.vertices]
    lo, hi = min(p.z for p in pts), max(p.z for p in pts)
    cx, cy = (min(p.x for p in pts) + max(p.x for p in pts)) / 2, (min(p.y for p in pts) + max(p.y for p in pts)) / 2
    k = KNEEL_TALL / (hi - lo)
    # Tripo's front looks down -X: turned a quarter so it faces game south like the rigged one.
    still.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation((-cx, -cy, -lo)) @ still.matrix_world
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    still.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # The cupped hands: the most forward stone between 45 and 70 % of the height. The bowl sits in them.
    band = [v.co for v in still.data.vertices if .45 * KNEEL_TALL < v.co.z < .7 * KNEEL_TALL]
    front = min(v.y for v in band)
    hands = [v for v in band if v.y < front + .55]
    bowl_at = Vector((sum(v.x for v in hands) / len(hands), front + .45, max(v.z for v in hands) - .1))
    stills = []
    for name, faces in (('statue_near', NEAR), ('statue_far', FAR)):
        copy = still.copy()
        copy.data = still.data.copy()
        copy.name = copy.data.name = name
        bpy.context.scene.collection.objects.link(copy)
        decimate(copy, faces)
        stills.append(copy)
    # The one that wakes is the same stone: the kneeling statue skinned to the rig. Each of its points takes the bone
    # weights of the nearest points of Tripo's rigged body as it kneels, and is carried back to where the rest pose
    # would hold it, so the clip Kneel shows exactly the still statue and every other pose bends it like that body.
    from mathutils import kdtree
    head = rig.matrix_world @ pose['mixamorig:Head'].head
    neck = [v.co for v in still.data.vertices if .78 * KNEEL_TALL < v.co.z < .86 * KNEEL_TALL]
    shift = Vector((sum(v.x for v in neck) / len(neck) - head.x, sum(v.y for v in neck) / len(neck) - head.y, 0))
    hip.matrix = Matrix.Translation(shift) @ hip.matrix
    bpy.context.view_layer.update()
    hip.keyframe_insert('location', frame=1)
    graph = bpy.context.evaluated_depsgraph_get()
    posed = body.evaluated_get(graph).to_mesh()
    tree = kdtree.KDTree(len(posed.vertices))
    for i, v in enumerate(posed.vertices):
        tree.insert(body.matrix_world @ v.co, i)
    tree.balance()
    groups = {g.index: g.name for g in body.vertex_groups}
    weights = [{groups[g.group]: g.weight for g in v.groups if g.weight > .01} for v in body.data.vertices]
    skin = {pb.name: (rig.matrix_world @ pb.matrix) @ (rig.matrix_world @ pb.bone.matrix_local).inverted() for pb in pose}
    waking = still.copy()
    waking.data = still.data.copy()
    waking.name = waking.data.name = 'guardian_body'
    bpy.context.scene.collection.objects.link(waking)
    decimate(waking, WAKING)
    waking.vertex_groups.clear()
    vgroups = {name: waking.vertex_groups.new(name=name) for name in skin}
    # Weights from the body, then smoothed over the statue's own surface: stone between two bones bends gently
    # instead of tearing where its nearest body points change from one limb to another.
    mixes = []
    for v in waking.data.vertices:
        mix = {}
        near = tree.find_n(v.co, 8)
        total = sum(1 / (d + .05) for _, _, d in near)
        for _, i, d in near:
            for name, w in weights[i].items():
                mix[name] = mix.get(name, 0) + w * (1 / (d + .05)) / total
        mixes.append(mix)
    around = [[] for _ in waking.data.vertices]
    for e in waking.data.edges:
        a_, b_ = e.vertices
        around[a_].append(b_)
        around[b_].append(a_)
    for _ in range(SMOOTH):
        smooth = []
        for i, mix in enumerate(mixes):
            merged = dict(mix)
            for j in around[i]:
                for name, w in mixes[j].items():
                    merged[name] = merged.get(name, 0) + w
            n = len(around[i]) + 1
            smooth.append({name: w / n for name, w in merged.items() if w / n > .005})
        mixes = smooth
    legs = ('UpLeg', 'Leg', 'Foot', 'Toe')
    for v, mix in zip(waking.data.vertices, mixes):
        # Below the belt the stone cloak is one rigid skirt on the hips (it can crack off the knees as the statue
        # stands); above it no leg bone pulls at the stone.
        if v.co.z < BELT * KNEEL_TALL:
            mix = {'mixamorig:Hips': 1}
        else:
            mix = {name: w for name, w in mix.items() if not any(k in name for k in legs)} or {'mixamorig:Spine': 1}
        top = sorted(mix.items(), key=lambda kv: -kv[1])[:4]
        # Weights are stored in steps of 1/255: round them first, so the pose the file plays is the pose solved here.
        norm = sum(w for _, w in top) or 1
        top = [(name, round(w / norm * 255) / 255) for name, w in top]
        norm = sum(w for _, w in top) or 1
        blend = Matrix(((0, 0, 0, 0), (0, 0, 0, 0), (0, 0, 0, 0), (0, 0, 0, 0)))
        for name, w in top:
            vgroups[name].add([v.index], w / norm, 'REPLACE')
            blend = blend + skin[name] * (w / norm)
        v.co = blend.inverted_safe() @ v.co
    body.evaluated_get(graph).to_mesh_clear()
    # Under the skirt, Tripo's own legs: they are what walks once the statue stands.
    import bmesh
    legged = bmesh.new()
    legged.from_mesh(body.data)
    deform = legged.verts.layers.deform.active
    names = {g.index: g.name for g in body.vertex_groups}
    def on_legs(vert):
        total = sum(vert[deform].values()) or 1
        return sum(w for g, w in vert[deform].items() if any(k in names[g] for k in legs)) / total > .5
    bmesh.ops.delete(legged, geom=[f for f in legged.faces if not all(on_legs(v) for v in f.verts)], context='FACES')
    legged.to_mesh(body.data)
    legged.free()
    body.name = body.data.name = 'guardian_legs'
    waking.name = waking.data.name = 'guardian_body'
    parts = [waking, body]
    waking.parent = rig
    modifier = waking.modifiers.new('rig', 'ARMATURE')
    modifier.object = rig
    bpy.data.objects.remove(still)
    print('KNEEL tall', KNEEL_TALL, 'bowl', tuple(bowl_at))
    bowl = bpy.data.objects.new('bowl', None)
    bowl.location = bowl_at
    bpy.context.scene.collection.objects.link(bowl)
    carved = []
    if sculpt:
        # The still copies are the sculpture made by `sculpt`: light meshes with normal and occlusion maps.
        for thing in stills:
            bpy.data.objects.remove(thing)
        bpy.data.objects.remove(bowl)
        known = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=sculpt)
        for o in [o for o in bpy.data.objects if o not in known]:
            o.name = o.name.split('.')[0]
            if o.type == 'MESH':
                o.data.materials.clear()    # its maps ship apart, as public/guardian-normal.jpg and -occlusion.jpg
                o.hide_render = True        # and they stand where the waking body bakes: they must not shade it
                carved.append(o)
        stills = []
    # Stone colour for every copy: R occlusion, G a tint, B no glow; occlusion baked on the kneeling one.
    for thing in stills + parts:
        mesh = thing.data
        while mesh.color_attributes:
            mesh.color_attributes.remove(mesh.color_attributes[0])
        attribute = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        mesh.color_attributes.active_color_index = 0
        mesh.color_attributes.render_color_index = 0
        for slot in attribute.data:
            slot.color = (1, .12, 0, 1)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 1.4
    material = bpy.data.materials.new('stone')
    for thing in stills + parts:
        thing.data.materials.append(material)
    for thing in stills + parts:
        for other in stills + parts:
            other.hide_render = other is not thing and (thing in stills or other in stills)
        bpy.ops.object.select_all(action='DESELECT')
        thing.select_set(True)
        bpy.context.view_layer.objects.active = thing
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        for slot in thing.data.color_attributes['Color'].data:
            slot.color = (slot.color[0], .12, 0, 1)
    for thing in stills + parts + carved:
        thing.hide_render = False
    for thing in stills + parts:
        thing.data.materials.clear()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_normals=True, export_texcoords=bool(sculpt),
                              export_materials='NONE',
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_animations=True, export_animation_mode='ACTIONS', export_skins=True, export_morph=False)
    print('TRIANGLES', {t.name: len(t.data.polygons) for t in stills + parts})
    subprocess.run(f'{CLI} quantize "{out}" "{out}"', shell=True, check=True)
    finish_glb(out, preserve_linear=True)


def decimate(thing, faces):
    now = sum(len(p.vertices) - 2 for p in thing.data.polygons)
    if now <= faces:
        return
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.select_all(action='DESELECT')
    thing.select_set(True)
    m = thing.modifiers.new('d', 'DECIMATE')
    m.ratio = faces / now
    with bpy.context.temp_override(object=thing):
        bpy.ops.object.modifier_move_to_index(modifier='d', index=0)
        bpy.ops.object.modifier_apply(modifier='d')



# ---------------------------------------------------------------- the kneeling statue as sculpture
SCULPT = (('statue_near', 16000), ('statue_near_phone', 6000), ('statue_far', 3000))
NORMAL_SIZE, OCCLUSION_SIZE = 1024, 512


def kneeling_statue(source):
    """Tripo's kneeling statue, KNEEL_TALL high, centred on the origin and facing game south (Blender -Y)."""
    from mathutils import Matrix
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=source)
    parts = [o for o in bpy.data.objects if o not in known and o.type == 'MESH']
    for o in [o for o in bpy.data.objects if o not in known and o.type != 'MESH']:
        bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    still = bpy.context.view_layer.objects.active
    still.parent = None
    still.data.materials.clear()
    for layer in list(still.data.uv_layers):
        still.data.uv_layers.remove(layer)
    pts = [still.matrix_world @ v.co for v in still.data.vertices]
    lo, hi = min(p.z for p in pts), max(p.z for p in pts)
    cx, cy = (min(p.x for p in pts) + max(p.x for p in pts)) / 2, (min(p.y for p in pts) + max(p.y for p in pts)) / 2
    k = KNEEL_TALL / (hi - lo)
    # Tripo's front looks down -X: turned a quarter so it faces game south like the rigged one.
    still.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation((-cx, -cy, -lo)) @ still.matrix_world
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    still.select_set(True)
    bpy.context.view_layer.objects.active = still
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Tripo's mesh can come in loose sheets: joined where they touch, so no edge tears when it is made light.
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.002)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth()
    return still


def build_sculpt(source, out):
    """The still statue as sculpture: light copies with one set of UVs, and normal and occlusion maps baked from
    Tripo's full statue, so the form, not the triangles, is what the eye sees."""
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    high = kneeling_statue(source)
    high.name = 'high'
    band = [v.co for v in high.data.vertices if .45 * KNEEL_TALL < v.co.z < .7 * KNEEL_TALL]
    front = min(v.y for v in band)
    hands = [v for v in band if v.y < front + .55]
    bowl_at = Vector((sum(v.x for v in hands) / len(hands), front + .45, max(v.z for v in hands) - .1))
    # The near copy: made light, smooth, unwrapped once; the lighter copies come from it and keep its UVs.
    near = high.copy()
    near.data = high.data.copy()
    near.name = near.data.name = SCULPT[0][0]
    bpy.context.scene.collection.objects.link(near)
    decimate(near, SCULPT[0][1])
    bpy.ops.object.select_all(action='DESELECT')
    near.select_set(True)
    bpy.context.view_layer.objects.active = near
    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.004, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    images = {}
    for kind, size in (('normal', NORMAL_SIZE), ('occlusion', OCCLUSION_SIZE)):
        image = bpy.data.images.new('guardian_' + kind, size, size, alpha=False, float_buffer=False)
        image.colorspace_settings.name = 'Non-Color'
        images[kind] = image
    material = bpy.data.materials.new('guardian_stone')
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes['Principled BSDF']
    texel = {kind: nodes.new('ShaderNodeTexImage') for kind in images}
    for kind, node in texel.items():
        node.image = images[kind]
    bump = nodes.new('ShaderNodeNormalMap')
    links.new(texel['normal'].outputs['Color'], bump.inputs['Color'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    links.new(texel['occlusion'].outputs['Color'], shader.inputs['Base Color'])
    near.data.materials.append(material)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 64
    scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 1.6
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = .25
    scene.render.bake.max_ray_distance = .7
    scene.render.bake.margin = 6
    for kind, bake in (('normal', 'NORMAL'), ('occlusion', 'AO')):
        nodes.active = texel[kind]
        bpy.ops.object.select_all(action='DESELECT')
        high.select_set(True)
        near.select_set(True)
        bpy.context.view_layer.objects.active = near
        bpy.ops.object.bake(type=bake)
        images[kind].file_format = 'JPEG'
        # Also beside the GLB as a file of its own: the game loads the maps apart (public/guardian-<kind>.jpg).
        images[kind].filepath_raw = str(pathlib.Path(out).with_name(f'guardian-{kind}.jpg'))
        scene.render.image_settings.quality = 90
        images[kind].save()
    # Lighter copies for the phone and for far away: the same UVs and maps.
    copies = [near]
    for name, faces in SCULPT[1:]:
        copy = near.copy()
        copy.data = near.data.copy()
        copy.name = copy.data.name = name
        scene.collection.objects.link(copy)
        decimate(copy, faces)
        copies.append(copy)
    bpy.data.objects.remove(high)
    for thing in copies:
        # No vertex colours: they would all say the same (occlusion lives in its map); the game fills them in.
        while thing.data.color_attributes:
            thing.data.color_attributes.remove(thing.data.color_attributes[0])
    bowl = bpy.data.objects.new('bowl', None)
    bowl.location = bowl_at
    scene.collection.objects.link(bowl)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_normals=True, export_texcoords=True,
                              export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=88,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False)
    print('SCULPT', {t.name: len(t.data.polygons) for t in copies}, 'bowl', tuple(bowl_at))

if ARGS[0] == 'sculpt':
    build_sculpt(*ARGS[1:])
elif ARGS[0] == 'guardian':
    build_guardian(*ARGS[1:])
else:
    build_place(ARGS[0])
