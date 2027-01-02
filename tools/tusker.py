"""Builds public/tusker.glb: the Tusker, the meadow's boar of ruin stones, from our own Tripo model, cut into rigid
stone parts here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/tusker.py -- tusker-rigged.glb public/tusker.glb

- tusker-rigged.glb: the Tusker from Tripo Studio (model 01a29ebb-e2e2-7b97-94cc-35bd6ac8fec9, made from our own four
  views of the accepted picture of the meadow's foes), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy tusker.meshopt.glb tusker-rigged.glb. Tripo's four-legged rig of it came out broken,
  so only its body is used.

The body is kept as Tripo made it (no melting): it is cut into stone parts, head with tusks, chest, rump, four legs,
arch and tail, each on one bone of its own, with only a thin joint where two parts meet, as mortar. The head and its
tusks are grown to 1.3 and the tusks turned outward, forward and up, so that from the front and the front quarter
both stand clear of the snout, also with the head low before a charge. Its stone takes the pale cool colour of the
ruins, as the Watcher's does.

A big foe: one skinned body `TuskerBody` (one material, at most 6 000 triangles: at most two of him ever stand on
the screen) and its motions: Idle (it snorts), Walk, Run, Charge (it scrapes a hoof twice with its head low, the
wind-up anyone can read, then rushes; the game moves it), Gore (head low, then the tusks rip up and toss), Hurt,
Thrown (rolled on its side) and Death (it sinks; the game turns it to ash). The blow table and its height and length
are in the scene's extras `tusker`.
"""
import math
import sys
from pathlib import Path

import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged, ruin_stone  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]

# Where its legs stand (the middle of each hoof, seen from above), in the figure's units: 1 tall, looking down +X.
LEGS = {'FL': (.13, .31), 'FR': (.16, -.29), 'BL': (-.37, .25), 'BR': (-.30, -.30)}
NECK = Vector((.21, 0, .44))                             # the head turns about this point
GROW = Vector((.21, 0, .30))                             # and grows about this one, low, so the snout stays off the grass
HEAD = 1.3
TUSKS = {1: Vector((.31, .33, .37)), -1: Vector((.33, -.30, .36))}   # each tusk's root in the cheek
OUTWARD, UPWARD = 26, 12                                 # degrees the tusks are turned, tips out and a little up
REACH = .035                                             # how far from the ivory a point still belongs to a tusk

BONES = [('Root', (0, 0, 0), (0, 0, .3), None),
         ('Chest', (-.08, 0, .5), (.21, 0, .5), 'Root'),
         ('Rump', (-.08, 0, .5), (-.46, 0, .46), 'Chest'),
         ('Head', tuple(NECK), (.6, 0, .3), 'Chest'),
         ('Arch', (-.05, 0, .84), (-.05, 0, 1.0), 'Chest'),
         ('Tail', (-.49, 0, .42), (-.59, 0, .45), 'Rump')]
for leg, (x, y) in LEGS.items():
    BONES.append(('Leg' + leg, (x, y, .31), (x, y, .02), 'Chest' if leg[0] == 'F' else 'Rump'))


def step(v, low, high):
    t = np.clip((v - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def colours(body, image):
    """The texture's colour under each point."""
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    me, uv = body.data, body.data.uv_layers.active.data
    sums, counts = np.zeros((len(me.vertices), 3)), np.zeros(len(me.vertices))
    for loop in me.loops:
        u = uv[loop.index].uv
        sums[loop.vertex_index] += px[int(u.y % 1 * (h - 1)), int(u.x % 1 * (w - 1))]
        counts[loop.vertex_index] += 1
    return sums / np.maximum(counts, 1)[:, None]


def largest(co, mask, gap=.05):
    """Of the points in mask, only the biggest bunch whose neighbours lie within gap: a pale edge elsewhere is not
    part of the tusk."""
    index = np.nonzero(mask)[0]
    tree = KDTree(len(index))
    for i, p in enumerate(co[index]):
        tree.insert(p, i)
    tree.balance()
    group = -np.ones(len(index), dtype=int)
    for start in range(len(index)):
        if group[start] >= 0:
            continue
        group[start], todo = start, [start]
        while todo:
            for _, j, _ in tree.find_range(co[index[todo.pop()]], gap):
                if group[j] < 0:
                    group[j] = start
                    todo.append(j)
    keep = np.zeros(len(mask), dtype=bool)
    keep[index[group == np.bincount(group).argmax()]] = True
    return keep


def turn_tusks(co, rgb):
    """The tusks: the pale ivory points outside the snout and the points next to them. Each tusk turns whole about its
    root; only its first few centimetres turn less, so the root stays set in its cheek."""
    co = co.copy()
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    light = rgb.mean(1) > .66
    turn_tusks.masks = {}
    for side, root in TUSKS.items():
        near = np.linalg.norm(co - np.array(root), axis=1)
        # the ivory below the line from the cheek down to the tip: the snout's pale edge above it stays
        mine = light & (y * side > .12) & (x > .26) & (z < root.z + .04 - .5 * (x - root.x)) & (near < .5)
        mine = largest(co, mine)
        # the darker points between and under the ivory ones go along, so no seam of the tusk stays behind
        tree = KDTree(int(mine.sum()))
        for i, p in enumerate(co[mine]):
            tree.insert(p, i)
        tree.balance()
        mine = np.array([tree.find(p)[2] < REACH for p in co]) & (y * side > .1) & (x > .26) & (z < .5)
        w = step(near, .02, .07) * mine
        for i in np.nonzero(w)[0]:
            k = float(w[i])
            spin = (Matrix.Rotation(math.radians(OUTWARD * side * k), 3, 'Z')
                    @ Matrix.Rotation(math.radians(-UPWARD * k), 3, 'Y'))
            co[i] = np.array(root + spin @ (Vector(co[i]) - root))
        turn_tusks.masks[side] = mine
        print('TUSK', side, int(mine.sum()), 'points')
    return co


def texels(mesh, image, points):
    """The texture's pixels under the faces whose corners are all in points (a little grown, so no seam shows)."""
    w, h = image.size
    mask = np.zeros((h, w), dtype=bool)
    uv = mesh.uv_layers.active.data
    for face in mesh.polygons:
        if not all(points[i] for i in face.vertices):
            continue
        corners = np.array([tuple(uv[i].uv) for i in face.loop_indices]) * (w, h)
        for k in range(1, len(corners) - 1):
            a, b, c = corners[0], corners[k], corners[k + 1]
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 2
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 2
            xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, w)), np.arange(max(y0, 0), min(y1, h)))
            p = np.stack([xs + .5, ys + .5], -1)
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9:
                continue
            l1 = ((b[1] - c[1]) * (p[..., 0] - c[0]) + (c[0] - b[0]) * (p[..., 1] - c[1])) / d
            l2 = ((c[1] - a[1]) * (p[..., 0] - c[0]) + (a[0] - c[0]) * (p[..., 1] - c[1])) / d
            grown = .25                                   # about two pixels past each edge of a small face
            inside = (l1 > -grown) & (l2 > -grown) & (1 - l1 - l2 > -grown)
            mask[ys[inside], xs[inside]] = True
    print('IVORY', round(float(mask.mean()), 4), 'of the texture')
    return mask


def paint_tusks_and_eyes(image, before, ivory):
    """The tusks keep out of the stone's recolour: warm ivory, a clear step lighter than the body. The violet eyes
    burn brighter, so even on a phone the two pale tusks and the eyes above them warn at once."""
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    old = before.reshape(h, w, 4)[..., :3]
    luma = old @ np.array([.3, .59, .11], dtype=np.float32)
    warm = np.clip(.42 + luma[..., None] * .7, 0, 1) * np.array([1.0, .93, .78], dtype=np.float32)
    rgb = pixels[..., :3]
    rgb[ivory] = warm[ivory]
    violet = (old[..., 2] - old[..., 1] > .14) & (old[..., 0] - old[..., 1] > .02) & ~ivory
    glow = np.clip(old * 1.35 + np.array([.12, .02, .25], dtype=np.float32), 0, 1)
    rgb[violet] = glow[violet]
    image.pixels[:] = pixels.ravel()
    image.update()
    print('EYES', round(float(violet.mean()), 4), 'of the texture')


def prepare(fig):
    body = fig.body
    me = body.data
    co = np.array([tuple(v.co) for v in me.vertices])
    co = turn_tusks(co, colours(body, fig.texture()))
    ivory = texels(me, fig.texture(), turn_tusks.masks[1] | turn_tusks.masks[-1])

    # Parts, each on one bone; only a thin band where two meet shares. The legs first: the head never takes a hoof.
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    weights = {}
    leg_all = np.zeros(len(co))
    for leg, (lx, ly) in LEGS.items():
        d = np.hypot(x - lx, y - ly)
        weights['Leg' + leg] = (1 - step(z, .22, .30)) * (1 - step(d, .13, .18))
        leg_all += weights['Leg' + leg]

    # The head with its tusks grows to 1.3; the band x .18-.28 is the joint.
    head = step(x, .18, .28)
    grow = 1 + (HEAD - 1) * head * (1 - leg_all)
    co = np.array(GROW) + (co - np.array(GROW)) * grow[:, None]
    for v, c in zip(me.vertices, co):
        v.co = Vector(c)

    arch = step(z, .80, .86) * (1 - step(np.abs(x + .05), .12, .15)) * (1 - step(np.abs(y), .18, .22))
    tail = step(-x, .49, .52) * (1 - step(np.abs(y), .06, .09))
    weights['Arch'] = arch * (1 - leg_all)
    weights['Tail'] = tail * (1 - leg_all) * (1 - arch)
    rest = np.clip(1 - leg_all - weights['Arch'] - weights['Tail'], 0, 1)
    weights['Head'] = rest * head
    rest = rest * (1 - head)
    front = step(x, -.15, -.03)
    weights['Chest'], weights['Rump'] = rest * front, rest * (1 - front)
    total = sum(weights.values())
    for name, w in weights.items():
        g = body.vertex_groups.new(name=name)
        for i in np.nonzero(w > .002)[0]:
            g.add([int(i)], float(w[i] / total[i]), 'REPLACE')
    for name, w in weights.items():
        print('PART', name, int((w / total > .5).sum()), 'points')

    # Simplified shell by shell: Tripo made him of separate stone shells, and a collapse never joins two of them.
    fig.thin(6000)
    image = fig.texture()
    before = np.array(image.pixels[:], dtype=np.float32)
    ruin_stone(fig)
    paint_tusks_and_eyes(image, before, ivory)


fig = Rigged(SOURCE, 'Tusker', triangles=10 ** 7, bones=BONES, turn=180, prepare=prepare, rigid='keep')
LEG_NAMES = tuple(LEGS)


def pose(lean=0, head=0, head_side=0, legs=None, rump=0, arch=0, tail=0, roll=0, at=(0, 0, 0)):
    """lean: body tips its front down; head: nods down; legs: {leg: degrees swung back (+) or forward (-)};
    rump: the back half sags (+) or lifts; roll: falls on its side."""
    turns = {'Chest': (roll, lean, 0), 'Rump': (0, -rump, 0), 'Head': (0, head, head_side), 'Arch': (0, arch, 0),
             'Tail': (0, 0, tail)}
    for leg in LEG_NAMES:
        turns['Leg' + leg] = (0, (legs or {}).get(leg, 0), 0)
    return dict(turns=turns, at=at)


# Its head is held a little low, tusks forward and up: that is what says it charges.
fig.clip('Idle', 2.6, [
    (0, pose(head=6, lean=2)),
    (.3, pose(head=11, lean=3, at=(0, 0, -.006))),
    (.45, pose(head=0, lean=2, at=(0, 0, .004), tail=20)),
    (.7, pose(head=8, lean=2)),
], loop=True)


def trot(name, seconds, swing, bounce):
    keys = []
    for i in range(8):
        t = i / 8
        s = math.sin(2 * math.pi * t) * swing
        keys.append((t, pose(legs={'FL': s, 'BR': s, 'FR': -s, 'BL': -s}, head=6 + 3 * math.cos(4 * math.pi * t),
                             rump=2 * math.sin(4 * math.pi * t),
                             at=(0, 0, abs(math.sin(2 * math.pi * t)) * bounce), tail=10 * math.sin(2 * math.pi * t))))
    fig.clip(name, seconds, keys, loop=True)


trot('Walk', .9, 22, .012)
trot('Run', .5, 34, .025)

# Before the charge: chest low, head lifted against it, so the tusks point at you.
LOW = pose(lean=8, head=8, rump=-4, legs={'FL': -10, 'FR': -10, 'BL': 10, 'BR': 10}, at=(-.03, 0, -.01))
SCRAPE = pose(lean=8, head=8, rump=-4, legs={'FL': -10, 'FR': 34, 'BL': 10, 'BR': 10}, at=(-.03, 0, -.01))
fig.clip('Charge', 2.0, [
    (0, pose(head=6, lean=2)),
    (.12, LOW), (.22, SCRAPE), (.32, LOW), (.42, SCRAPE), (.52, LOW),
    (.6, pose(lean=12, head=12, legs={'FL': -40, 'FR': -30, 'BL': 40, 'BR': 30}, at=(.04, 0, .03))),
    (.75, pose(lean=12, head=12, legs={'FL': 36, 'FR': 26, 'BL': -30, 'BR': -40}, at=(.04, 0, .05))),
    (.9, pose(lean=12, head=12, legs={'FL': -40, 'FR': -30, 'BL': 40, 'BR': 30}, at=(.04, 0, .03))),
    (1, pose(head=6, lean=2)),
], hit=.6, done=.9, end=.98)

fig.clip('Gore', 1.6, [
    (0, pose(head=6, lean=2)),
    (.4, pose(lean=10, head=28, legs={'FL': -16, 'FR': -16, 'BL': 6, 'BR': 6}, at=(-.04, 0, 0))),
    (.5, pose(lean=12, head=32, legs={'FL': -18, 'FR': -18, 'BL': 6, 'BR': 6}, at=(-.05, 0, 0))),
    (.58, pose(lean=-14, head=-30, legs={'FL': -30, 'FR': -30, 'BL': 10, 'BR': 10}, at=(.06, 0, .06), arch=-6)),
    (.7, pose(lean=-10, head=-24, legs={'FL': -20, 'FR': -20, 'BL': 8, 'BR': 8}, at=(.05, 0, .03))),
    (1, pose(head=6, lean=2)),
], hit=.56, done=.66, end=.86)

fig.clip('Hurt', .5, [(0, pose(head=6, lean=2)), (.3, pose(lean=-8, head=-12, head_side=12, at=(-.04, 0, .01))),
                      (1, pose(head=6, lean=2))])
fig.clip('Thrown', 1.4, [
    (0, pose(head=6)),
    (.3, pose(roll=40, head=-10, legs={'FL': -30, 'FR': 20, 'BL': 30, 'BR': -20}, at=(0, -.1, .15))),
    (.6, pose(roll=90, head=10, legs={'FL': -40, 'FR': -20, 'BL': 40, 'BR': 20}, at=(0, -.2, .22))),
    (1, pose(roll=86, head=14, legs={'FL': -20, 'FR': -10, 'BL': 20, 'BR': 10}, at=(0, -.2, .2))),
])
fig.clip('Death', 1.8, [
    (0, pose(head=6)),
    (.3, pose(lean=6, head=20, legs={'FL': -20, 'FR': -20, 'BL': 20, 'BR': 20}, at=(0, 0, -.05))),
    (.7, pose(lean=4, head=30, roll=10, rump=8, legs={'FL': -60, 'FR': -60, 'BL': 60, 'BR': 60}, at=(0, 0, -.15))),
    (1, pose(lean=4, head=34, roll=14, rump=10, legs={'FL': -70, 'FR': -70, 'BL': 70, 'BR': 70}, at=(0, 0, -.18))),
])

fig.write(OUT, 'tusker', {'tall': 1.6, 'long': 2.0}, texture=512, quality=82, quantize=True)   # no custom marks to lose
