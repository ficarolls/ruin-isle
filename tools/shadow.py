"""Builds public/shadow.glb: the Shadow of the prologue, our own Tripo model with motions made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/shadow.py -- shadow-king.glb shadow-raw.glb
  uv run --no-project --with numpy==2.2.6 python -I tools/slim.py shadow-raw.glb shadow-slim.glb
  npx -y @gltf-transform/cli@4.5.1 meshopt shadow-slim.glb public/shadow.glb --level high

  (thinner clips, then Meshopt: the vigil loads this model and must stay within its 6.5 MB of models; view.js decodes it)

- shadow-king.glb: the hollow king from Tripo Studio (model 01a29a56-428a-7a45-b359-6307f0c816d0, Mixamo skeleton),
  exported as GLB and decoded from Meshopt first: npx @gltf-transform/cli copy shadow-king.meshopt.glb shadow-king.glb

Every motion is posed here, in the figure's own frame (x ahead, y to its left, z up; it is 1 tall). The feet are held by
IK, so they stand where they are put; the result is baked to plain bone turns. A blow's clip has its impact at STRIKE of
its length: src/view/shadow.js plays the part before it over the warning, so a claw lands on the tick the game says.
"""
import json
import math
import random
import struct
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
FPS, STRIKE, M = 30, .6, 'mixamorig:'
SIDES = ('Left', 'Right')
FINGERS = ('Index', 'Middle', 'Ring', 'Pinky')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
bpy.ops.import_scene.gltf(filepath=SOURCE)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o)
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
king = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
king.name, mesh.name, mesh.data.name = 'Shadow', 'ShadowBody', 'ShadowBody'
bones, pose = king.data.bones, king.pose.bones
for pb in pose:
    pb.rotation_mode = 'QUATERNION'


# ---------------------------------------------------------------- cloth: how loose each point of it hangs
def loosen():
    """The game swings the cloth itself. Red says how loose a point hangs: 0 on the body, 1 at the tips of the rags."""
    image = next(n for n in mesh.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    uv, total, count = mesh.data.uv_layers.active.data, np.zeros(len(mesh.data.vertices)), np.zeros(len(mesh.data.vertices))
    for loop in mesh.data.loops:
        u, v = uv[loop.index].uv
        r, g, b, _ = pixels[int(v % 1 * (h - 1)), int(u % 1 * (w - 1))]
        # The rags are the pale violet: lighter than the body, with no ember in them and not the bone of the mask.
        total[loop.vertex_index] += float(r + g + b > .95 and r - b < .06)
        count[loop.vertex_index] += 1
    cloth = total / np.maximum(count, 1)
    layer = mesh.data.color_attributes.new('Loose', 'BYTE_COLOR', 'POINT')
    mesh.data.color_attributes.active_color = layer
    mesh.data.color_attributes.render_color_index = 0
    for i, v in enumerate(mesh.data.vertices):
        p = mesh.matrix_world @ v.co
        hang = max(0, min(1, (.79 - p.z) / .17)) if p.z > .56 else max(0, min(1, (.50 - p.z) / .22))
        k = float(cloth[i] > .5) * hang ** 1.5
        layer.data[i].color = (k, 0, 0, 1)
    print('LOOSE', int(sum(cloth > .5)), 'of', len(cloth))


loosen()

# ---------------------------------------------------------------- posing
goals = {}
for side in SIDES:
    goal = bpy.data.objects.new(side + 'Goal', None)
    scene.collection.objects.link(goal)
    goal.rotation_mode = 'QUATERNION'
    goal.matrix_world = king.matrix_world @ bones[M + side + 'Foot'].matrix_local
    goals[side] = (goal, goal.location.copy(), goal.rotation_quaternion.copy())
    ik = pose[M + side + 'Leg'].constraints.new('IK')
    ik.target, ik.chain_count, ik.use_stretch = goal, 2, False
    pose[M + side + 'Foot'].constraints.new('COPY_ROTATION').target = goal
for o in (king, *(g for g, *_ in goals.values())):
    o.animation_data_create()
AXES = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}
last = {}


def turn(name, axis, degrees):
    pb = pose[M + name]
    head = pb.matrix.translation.copy()
    pb.matrix = Matrix.Translation(head) @ Matrix.Rotation(math.radians(degrees), 4, AXES[axis]) @ Matrix.Translation(-head) @ pb.matrix
    bpy.context.view_layer.update()


def key(frame, lean=20, neck=-14, twist=0, tilt=0, look=0, left=(0, 0, 0), right=(0, 0, 0), elbows=(-34, -34), wrists=(12, 12),
        drop=.05, at=(0, 0), feet=((.05, .03, 0), (-.05, -.03, 0)), toes=(0, 0), curl=(5, 5), hips=.25):
    """One pose. lean: the back bends ahead; neck: the head against it; twist: the chest turns to its left; tilt: to its right.
    left, right: (raise ahead, raise to the side, swing inward) of each upper arm, in degrees; drop: how low the hips are."""
    for pb in pose:
        pb.rotation_quaternion, pb.location = Quaternion(), Vector()
    bpy.context.view_layer.update()
    root = pose[M + 'Hips']
    m = root.matrix.copy()
    m.translation += Vector((at[0], at[1], -drop))
    root.matrix = m
    bpy.context.view_layer.update()
    for side, out in zip(SIDES, (24, -24)):               # the knees go ahead and out, so IK never bends them back
        turn(side + 'UpLeg', 'z', out)
        turn(side + 'UpLeg', 'y', -22)
        turn(side + 'Leg', 'y', 44)
    turn('Hips', 'y', lean * hips)
    turn('Hips', 'z', twist * .2)
    for name, share in (('Spine', .3), ('Spine1', .3), ('Spine2', .2)):
        turn(name, 'y', lean * (1 - hips) / 3)
        turn(name, 'z', twist * share)
        turn(name, 'x', tilt / 3)
    for name in ('Neck', 'Head'):
        turn(name, 'y', neck / 2)
        turn(name, 'z', look / 2 - twist * .42)
        turn(name, 'x', -tilt * .3)
    for side, arm, elbow, wrist, bend, way in zip(SIDES, (left, right), elbows, wrists, curl, (1, -1)):
        turn(side + 'Arm', 'x', arm[1] * way)
        turn(side + 'Arm', 'y', -arm[0])
        turn(side + 'Arm', 'z', -arm[2] * way)
        turn(side + 'ForeArm', 'y', elbow)
        turn(side + 'Hand', 'y', wrist)
        for finger in FINGERS:
            for i in (1, 2, 3):
                turn(f'{side}Hand{finger}{i}', 'y', -bend)
        turn(side + 'HandThumb1', 'y', -bend)
    for pb in pose:
        q = pb.rotation_quaternion.copy()
        if pb.name in last:
            q.make_compatible(last[pb.name])
        last[pb.name] = q
        pb.rotation_quaternion = q
        pb.keyframe_insert('rotation_quaternion', frame=frame)
    root.keyframe_insert('location', frame=frame)
    for side, foot, toe in zip(SIDES, feet, toes):
        goal, home, flat = goals[side]
        goal.location = home + Vector(foot)
        goal.rotation_quaternion = Quaternion((0, 1, 0), math.radians(toe)) @ flat
        goal.keyframe_insert('location', frame=frame)
        goal.keyframe_insert('rotation_quaternion', frame=frame)


made = []


def clip(name, seconds, keys, loop=False):
    """keys: [(share of the clip, pose)]; a pose is the arguments of key()."""
    for o in (king, *(g for g, *_ in goals.values())):
        o.animation_data.action = bpy.data.actions.new(f'{name}-{o.name}')
    last.clear()
    frames = round(seconds * FPS)
    for share, p in keys:
        key(share * frames, **p)
    if loop and keys[-1][0] < 1:
        key(frames, **keys[0][1])
    rows = []
    for f in range(frames + 1):
        scene.frame_set(f)
        rows.append({b.name: pose[b.name].matrix.copy() for b in bones})
    made.append((name, rows))
    print('CLIP', name, frames + 1, 'frames')


def but(p, **more):
    return {**p, **more}


STAND = ((.05, .03, 0), (-.05, -.03, 0))
WIDE = ((.09, .06, 0), (-.10, -.06, 0))
PROWL = dict(lean=26, neck=-18, left=(28, 6, 6), right=(34, 6, 6), elbows=(-38, -32), drop=.07)

clip('Idle', 2.6, [
    (0, PROWL),
    (.28, but(PROWL, lean=31, neck=-24, drop=.085, tilt=5, look=10, left=(36, 10, 4), curl=(14, 2), elbows=(-46, -30))),
    (.55, but(PROWL, lean=24, neck=-12, drop=.06, tilt=-3, look=-4, right=(42, 12, 8), curl=(2, 16), elbows=(-34, -46))),
    (.78, but(PROWL, lean=29, neck=-26, drop=.08, tilt=-6, look=-12, curl=(9, 9))),
], loop=True)


def gait(name, seconds, stride, lift, lean, drop, swing, bob, sway, elbows, steps=16):
    """A walk made of planted feet: a foot on the ground moves back at one speed, so it cannot slide in the game."""
    keys = []
    for i in range(steps + 1):
        t = i / steps
        feet, toes = [], []
        for phase, side in ((0, 1), (.5, -1)):
            p = (t + phase) % 1
            if p < .5:
                x, z, toe = stride * (.5 - p * 2), 0, 0
                toe = max(0, p - .38) / .12 * 24
            else:
                q = (p - .5) * 2
                s = q * q * (3 - 2 * q)
                x, z, toe = stride * (s - .5), lift * math.sin(math.pi * q) ** .8, 24 - 48 * q if q < .8 else -14 * (1 - q) / .2
            feet.append((x, side * .02, z))
            toes.append(toe)
        a = 2 * math.pi * t
        keys.append((t, dict(
            lean=lean + 3 * math.cos(2 * a), neck=-lean * .75 - 3 * math.cos(2 * a), twist=swing * .45 * math.cos(a), tilt=sway * math.sin(a), look=0,
            left=(30 - swing * math.cos(a), 8, 4), right=(30 + swing * math.cos(a), 8, 4),
            elbows=(elbows - 10 * math.cos(a), elbows + 10 * math.cos(a)), curl=(8 - 5 * math.cos(a), 8 + 5 * math.cos(a)),
            drop=drop + bob * math.cos(2 * a), at=(0, .022 * math.sin(a)), feet=feet, toes=toes)))
    clip(name, seconds, keys)


gait('Walk', 1.16, .29, .075, 26, .075, 26, .016, 7, -34)
gait('Run', .70, .42, .13, 50, .11, 58, .024, 9, -52)

# ---------------------------------------------------------------- the three claws
OPEN = (-9, 4)
S = STRIKE
clip('Rake', 1.5, [
    (0, PROWL),
    (.24, dict(lean=12, neck=-8, twist=-46, tilt=8, right=(14, 74, -34), left=(46, 12, 10), elbows=(-44, -66), wrists=(10, -24), curl=(6, -9), drop=.085, at=(-.03, -.01), feet=WIDE)),
    (.44, dict(lean=10, neck=-8, twist=-62, tilt=12, right=(24, 86, -44), left=(54, 14, 12), elbows=(-48, -74), wrists=(10, -34), curl=(6, -12), drop=.095, at=(-.05, -.02), feet=WIDE)),
    (.545, dict(lean=22, neck=-14, twist=-30, tilt=4, right=(48, 70, -10), left=(26, 14, 4), elbows=(-40, -46), wrists=(10, -20), curl=(6, -8), drop=.10, at=(.02, 0), feet=((.06, .05, 0), (.05, -.05, .07)), toes=(0, -10))),
    (S, dict(lean=38, neck=-26, twist=26, tilt=-10, right=(62, 26, 34), left=(-12, 20, 0), elbows=(-34, -12), wrists=(10, 4), curl=(6, 2), drop=.125, at=(.07, .01), feet=((-.06, .05, 0), (.17, -.04, 0)), toes=(12, 0))),
    (.70, dict(lean=44, neck=-32, twist=62, tilt=-14, right=(40, 6, 76), left=(-34, 22, 0), elbows=(-38, -22), wrists=(10, 16), curl=(6, 10), drop=.14, at=(.08, .02), feet=((-.06, .05, 0), (.17, -.04, 0)), toes=(16, 0))),
    (.80, dict(lean=42, neck=-30, twist=56, tilt=-12, right=(38, 6, 70), left=(-28, 22, 0), elbows=(-38, -26), wrists=(10, 14), curl=(6, 10), drop=.135, at=(.07, .02), feet=((-.05, .05, 0), (.15, -.04, 0)), toes=(12, 0))),
    (1, PROWL),
])
mirror = lambda p: {**p, **{k: -v for k, v in p.items() if k in ('twist', 'tilt', 'look')}, 'left': p['right'], 'right': p['left'],
                    'elbows': p['elbows'][::-1], 'wrists': p['wrists'][::-1], 'curl': p['curl'][::-1], 'toes': p.get('toes', (0, 0))[::-1],
                    'at': (p['at'][0], -p['at'][1]), 'feet': tuple((x, -y, z) for x, y, z in p['feet'][::-1])}
END_RAKE = dict(lean=42, neck=-30, twist=56, tilt=-12, right=(38, 6, 70), left=(-28, 22, 0), elbows=(-38, -26), wrists=(10, 14), curl=(6, 10), drop=.135, at=(.07, .02), feet=((-.05, .05, 0), (.15, -.04, 0)), toes=(12, 0))
clip('Back', 1.2, [
    (0, END_RAKE),
    (.30, mirror(dict(lean=20, neck=-16, twist=-66, tilt=14, right=(30, 88, -42), left=(48, 12, 40), elbows=(-44, -70), wrists=(10, -34), curl=(8, -12), drop=.11, at=(.02, -.02), feet=((.05, .05, 0), (-.02, -.05, 0))))),
    (.50, mirror(dict(lean=28, neck=-18, twist=-34, tilt=4, right=(52, 72, -8), left=(26, 14, 8), elbows=(-40, -44), wrists=(10, -20), curl=(6, -8), drop=.12, at=(.04, 0), feet=((0, .05, 0), (.08, -.05, .07)), toes=(4, -10)))),
    (S, mirror(dict(lean=42, neck=-30, twist=30, tilt=-12, right=(60, 24, 36), left=(-14, 20, 0), elbows=(-34, -10), wrists=(10, 6), curl=(6, 2), drop=.14, at=(.09, .01), feet=((-.08, .05, 0), (.18, -.04, 0)), toes=(14, 0)))),
    (.72, mirror(dict(lean=48, neck=-36, twist=66, tilt=-16, right=(38, 6, 78), left=(-36, 22, 0), elbows=(-38, -24), wrists=(10, 16), curl=(6, 10), drop=.155, at=(.10, .02), feet=((-.08, .05, 0), (.18, -.04, 0)), toes=(18, 0)))),
    (.82, mirror(dict(lean=44, neck=-32, twist=58, tilt=-12, right=(38, 6, 70), left=(-28, 22, 0), elbows=(-38, -28), wrists=(10, 14), curl=(6, 10), drop=.14, at=(.08, .02), feet=((-.06, .05, 0), (.15, -.04, 0)), toes=(12, 0)))),
    (1, PROWL),
])
LOW = dict(lean=72, neck=-52, left=(56, -6, 12), right=(56, -6, 12), elbows=(-6, -6), wrists=(-6, -6), curl=(14, 14), drop=.21, at=(.05, 0), feet=((.13, .06, 0), (-.12, -.06, 0)), toes=(0, 22))
HIGH = dict(lean=-26, neck=18, left=(168, 4, 14), right=(168, 4, 14), elbows=(-40, -40), wrists=(-20, -20), curl=(16, 16), drop=.015, at=(-.04, 0), feet=((.05, .05, 0), (-.10, -.06, 0)), toes=(0, 10))
clip('Crush', 1.6, [
    (0, but(PROWL, drop=.10)),
    (.10, but(PROWL, lean=40, drop=.14, left=(-10, 14, 0), right=(-10, 14, 0))),
    (.34, but(HIGH, lean=-14, left=(140, 14, 8), right=(140, 14, 8))),
    (.48, HIGH),
    (.55, but(HIGH, lean=10, neck=-6, left=(126, 0, 14), right=(126, 0, 14), elbows=(-20, -20), drop=.09, at=(.02, 0))),
    (S, LOW),
    (.64, but(LOW, lean=66, neck=-48, drop=.185)),
    (.69, but(LOW, lean=73, neck=-54, drop=.212)),
    (.84, but(LOW, lean=66, neck=-50, drop=.19)),
    (1, but(PROWL, lean=36, drop=.10)),
])

# ---------------------------------------------------------------- what it can do beyond claws
COIL = dict(lean=62, neck=-44, left=(-40, 22, 0), right=(-40, 22, 0), elbows=(-30, -30), wrists=(20, 20), curl=(4, 4), drop=.235, feet=((.03, .07, 0), (-.05, -.07, 0)), toes=(8, 14))
AIR = dict(lean=-8, neck=2, left=(150, 24, 0), right=(150, 24, 0), elbows=(-62, -62), wrists=(-24, -24), curl=(-10, -10), drop=.0, feet=((.06, .06, .15), (-.13, -.05, .11)), toes=(28, 52))
clip('Leap', 1.9, [
    (0, PROWL),
    (.16, but(COIL, drop=.20)),
    (.235, COIL),
    (.30, dict(lean=14, neck=-20, left=(96, 30, 0), right=(96, 30, 0), elbows=(-20, -20), curl=(-6, -6), drop=-.01, feet=((.02, .05, .02), (-.08, -.05, .02)), toes=(48, 58))),
    (.42, AIR),
    (.53, but(AIR, lean=12, neck=-14, left=(164, 10, 8), right=(164, 10, 8), feet=((.12, .06, .12), (-.02, -.06, .10)), toes=(4, 10))),
    (S, but(LOW, drop=.235, lean=76, feet=((.10, .08, 0), (-.10, -.08, 0)))),
    (.64, but(LOW, drop=.205, lean=68, feet=((.10, .08, 0), (-.10, -.08, 0)))),
    (.70, but(LOW, drop=.23, lean=74, feet=((.10, .08, 0), (-.10, -.08, 0)))),
    (.86, but(LOW, drop=.20, lean=66, neck=-50, feet=((.09, .07, 0), (-.09, -.07, 0)))),
    (1, but(PROWL, lean=36, drop=.10)),
])
clip('Rush', 1.5, [
    (0, PROWL),
    (.20, dict(lean=56, neck=-42, twist=-34, right=(-30, 40, -10), left=(70, 6, 20), elbows=(-60, -50), curl=(6, -8), drop=.17, at=(-.04, 0), feet=((.12, .06, 0), (-.16, -.06, 0)), toes=(0, 20))),
    (.44, dict(lean=64, neck=-50, twist=-46, right=(-44, 46, -14), left=(80, 6, 26), elbows=(-66, -54), curl=(8, -12), drop=.20, at=(-.06, 0), feet=((.12, .06, 0), (-.17, -.06, 0)), toes=(0, 26))),
    (.52, dict(lean=58, neck=-44, twist=-20, right=(20, 30, 0), left=(30, 8, 8), elbows=(-40, -30), curl=(6, -8), drop=.14, at=(.06, 0), feet=((-.14, .05, .03), (.12, -.05, .06)), toes=(40, -6))),
    (S, dict(lean=30, neck=-26, twist=34, tilt=-8, right=(104, 18, 24), left=(-26, 24, 0), elbows=(-30, -16), wrists=(10, -12), curl=(6, 0), drop=.12, at=(.06, 0), feet=((-.14, .05, 0), (.17, -.05, 0)), toes=(26, 0))),
    (.70, dict(lean=16, neck=-18, twist=54, tilt=-12, right=(142, 10, 40), left=(-38, 28, 0), elbows=(-34, -30), wrists=(10, -10), curl=(6, 6), drop=.10, at=(.06, 0), feet=((-.14, .05, 0), (.17, -.05, 0)), toes=(26, 0))),
    (.82, dict(lean=24, neck=-20, twist=40, tilt=-8, right=(100, 10, 34), left=(-20, 22, 0), elbows=(-34, -34), curl=(6, 8), drop=.11, at=(.05, 0), feet=((-.10, .05, 0), (.13, -.05, 0)), toes=(16, 0))),
    (1, but(PROWL, lean=34, drop=.10)),
])
# The game turns the whole figure round once over the impact.
WHIRL = dict(lean=34, neck=-26, twist=0, right=(22, 58, -30), left=(22, 58, -30), elbows=(-8, -8), wrists=(0, 0), curl=(-6, -6), drop=.16, feet=((.05, .06, 0), (-.05, -.06, 0)), toes=(8, 8))
clip('Sweep', 1.5, [
    (0, PROWL),
    (.24, dict(lean=44, neck=-30, twist=-50, tilt=0, right=(10, 44, -60), left=(78, 0, 60), elbows=(-34, -22), curl=(10, -6), drop=.17, feet=((.06, .07, 0), (-.08, -.07, 0)))),
    (.42, dict(lean=50, neck=-34, twist=-62, tilt=0, right=(6, 52, -70), left=(84, 0, 70), elbows=(-34, -18), curl=(12, -9), drop=.19, feet=((.06, .07, 0), (-.08, -.07, 0)))),
    (.52, WHIRL),
    (S, but(WHIRL, lean=30, drop=.15)),
    (.68, but(WHIRL, lean=28, right=(26, 46, -10), left=(26, 46, -10), drop=.14)),
    (1, PROWL),
])
ARCH = dict(lean=-34, neck=-8, left=(-30, 52, 0), right=(-30, 52, 0), elbows=(-50, -50), wrists=(26, 26), curl=(12, 12), drop=.05, at=(-.05, 0), feet=((.08, .07, 0), (-.12, -.07, 0)), toes=(0, 14))
BLOW = dict(lean=34, neck=-34, left=(-44, 44, 0), right=(-44, 44, 0), elbows=(-34, -34), wrists=(26, 26), curl=(-10, -10), drop=.13, at=(.05, 0), feet=((.12, .08, 0), (-.13, -.08, 0)), toes=(0, 22))
clip('Breath', 2.2, [
    (0, PROWL),
    (.16, but(PROWL, lean=44, neck=-30, drop=.13, left=(50, -4, 40), right=(50, -4, 40), elbows=(-70, -70), curl=(16, 16))),
    (.38, but(ARCH, lean=-24)),
    (.52, ARCH),
    (S, BLOW),
    (.64, but(BLOW, lean=30, neck=-30, twist=3)),
    (.68, but(BLOW, lean=36, neck=-36, twist=-3)),
    (.72, but(BLOW, lean=31, neck=-31, twist=3)),
    (.78, but(BLOW, lean=36, neck=-34)),
    (1, but(PROWL, lean=42, neck=-20, drop=.12)),
])
PLUNGE = dict(lean=70, neck=-58, twist=24, tilt=-6, right=(62, -4, 14), left=(-34, 40, 0), elbows=(-40, -4), wrists=(16, -4), curl=(-6, 14), drop=.225, at=(.03, 0), feet=((.14, .06, 0), (-.16, -.05, .02)), toes=(0, 44))
clip('Pillars', 2.7, [
    (0, PROWL),
    (.14, dict(lean=-6, neck=-6, twist=-24, right=(120, 26, 0), left=(20, 20, 0), elbows=(-40, -60), wrists=(10, -20), curl=(6, 12), drop=.05, at=(-.02, 0), feet=WIDE)),
    (.30, dict(lean=-18, neck=2, twist=-30, right=(166, 14, 0), left=(14, 28, 0), elbows=(-46, -34), wrists=(10, -20), curl=(8, 20), drop=.03, at=(-.04, 0), feet=WIDE)),
    (.355, PLUNGE),
    (.39, but(PLUNGE, drop=.205, lean=66)),
    (.42, but(PLUNGE, drop=.228, lean=72)),
    (.55, but(PLUNGE, neck=-70, look=8)),
    (S, but(PLUNGE, neck=-72, lean=66, drop=.215)),
    (.78, but(PLUNGE, neck=-66, lean=68, look=-6)),
    (1, but(PROWL, lean=38, drop=.11)),
])
clip('Last', 3.4, [
    (0, PROWL),
    (.10, dict(lean=34, neck=-30, left=(40, 20, 0), right=(-14, 20, 0), drop=.09, feet=((-.12, .05, 0), (.10, -.05, .06)), toes=(24, -8))),
    (.20, dict(lean=30, neck=-28, left=(10, 26, 0), right=(30, 26, 0), drop=.08, feet=((.10, .05, .06), (-.12, -.05, 0)), toes=(-8, 24))),
    (.34, dict(lean=6, neck=-10, left=(96, 40, 0), right=(96, 40, 0), elbows=(-40, -40), curl=(-10, -10), drop=.04, feet=WIDE)),
    (.50, but(HIGH, lean=-30, neck=26, left=(172, 14, 6), right=(172, 14, 6), curl=(18, 18))),
    (.56, but(HIGH, lean=-32, neck=28, left=(174, 12, 8), right=(174, 12, 8), curl=(20, 20), drop=.005)),
    (S, LOW),
    (.63, but(LOW, drop=.19, lean=68)),
    (.67, but(LOW, drop=.212, lean=73)),
    (.84, but(LOW, lean=60, neck=-50, drop=.18)),
    (1, but(PROWL, lean=16, neck=-24, drop=.05)),
])

# ---------------------------------------------------------------- the story's own
random.seed(5)
CURLED = dict(lean=96, neck=34, left=(66, -10, 50), right=(66, -10, 50), elbows=(-84, -84), wrists=(20, 20), curl=(20, 20), drop=.335, at=(-.02, 0), feet=((.05, .06, 0), (-.05, -.06, 0)), toes=(12, 12), hips=.4)
ROAR = dict(lean=-30, neck=-26, left=(16, 76, -18), right=(16, 76, -18), elbows=(-42, -42), wrists=(-24, -24), curl=(-12, -12), drop=.075, at=(-.03, 0), feet=((.10, .09, 0), (-.10, -.09, 0)))
shake = lambda p, i, by=1: but(p, lean=p['lean'] + (4 if i % 2 else -3) * by, twist=(5 if i % 2 else -5) * by, neck=p['neck'] + (-5 if i % 2 else 4) * by,
                               tilt=random.uniform(-4, 4) * by, elbows=tuple(e + random.uniform(-8, 8) * by for e in p['elbows']))
clip('Rise', 6.0, [
    (0, CURLED),
    (.14, but(CURLED, lean=92, drop=.325, twist=4)),
    (.27, but(CURLED, lean=97, drop=.335, twist=-5)),
    (.36, dict(lean=84, neck=6, twist=-16, right=(78, 24, 0), left=(66, -8, 40), elbows=(-80, -16), curl=(20, 0), drop=.30, feet=((.05, .06, 0), (-.06, -.06, 0)), toes=(8, 14), hips=.36)),
    (.46, dict(lean=76, neck=-20, twist=10, right=(60, 14, 0), left=(82, 26, 0), elbows=(-14, -14), curl=(0, 6), drop=.26, feet=((.10, .07, 0), (-.08, -.07, 0)), toes=(0, 16))),
    (.60, dict(lean=56, neck=-34, twist=0, right=(40, 12, 0), left=(44, 12, 0), elbows=(-26, -26), drop=.16, feet=WIDE, toes=(0, 10))),
    (.70, dict(lean=30, neck=10, left=(16, 14, 0), right=(16, 14, 0), elbows=(-30, -30), drop=.07, feet=WIDE)),
    (.77, dict(lean=46, neck=-10, left=(40, -2, 40), right=(40, -2, 40), elbows=(-72, -72), curl=(18, 18), drop=.13, feet=WIDE)),
    (.815, ROAR),
    *[(.84 + i * .022, shake(ROAR, i)) for i in range(5)],
    (1, PROWL),
])
clip('Roar', 100 / 60, [
    (0, dict(lean=48, neck=10, left=(56, -6, 54), right=(56, -6, 54), elbows=(-88, -88), curl=(20, 20), drop=.16, feet=WIDE)),
    (.16, dict(lean=62, neck=16, left=(62, -8, 60), right=(62, -8, 60), elbows=(-94, -94), curl=(22, 22), drop=.20, feet=WIDE)),
    (.26, but(ROAR, lean=-38, drop=.05)),
    *[(.32 + i * .052, shake(ROAR, i, 1.4)) for i in range(11)],
    (1, PROWL),
])
SPENT = dict(lean=64, neck=16, twist=14, right=(62, 4, 0), left=(20, 6, 14), elbows=(-24, -8), wrists=(10, -20), curl=(6, 0), drop=.20, feet=((.10, .07, 0), (-.12, -.06, 0)), toes=(0, 26))
clip('Tired', 1.1, [(0, SPENT), (.42, but(SPENT, lean=54, neck=2, drop=.18, tilt=4)), (.60, but(SPENT, lean=56, neck=6, drop=.185))], loop=True)
KNEES = dict(lean=26, neck=34, left=(6, 8, 0), right=(2, 8, 0), elbows=(-14, -12), wrists=(6, 6), curl=(5, 5), drop=.30, at=(.05, 0), feet=((-.20, .03, .03), (-.21, -.03, .03)), toes=(62, 62), hips=.1)
clip('Kneel', 2.0, [(0, KNEES), (.45, but(KNEES, lean=18, neck=26, tilt=3)), (.62, but(KNEES, lean=21, neck=30))], loop=True)
clip('Die', 2.2, [
    (0, KNEES),
    (.07, but(KNEES, lean=54, neck=-34, left=(40, 20, 0), right=(40, 20, 0), curl=(-10, -10))),
    (.20, but(KNEES, lean=-44, neck=-34, left=(20, 88, -24), right=(20, 88, -24), elbows=(-24, -24), curl=(-14, -14), drop=.28)),
    *[(.27 + i * .06, shake(but(KNEES, lean=-46, neck=-38, left=(24, 92, -26), right=(24, 92, -26), elbows=(-24, -24), curl=(-14, -14), drop=.27), i, 1.5)) for i in range(7)],
    (.80, but(KNEES, lean=-20, neck=10, left=(-10, 40, 0), right=(-10, 40, 0))),
    (1, but(KNEES, lean=60, neck=40, left=(30, 6, 0), right=(30, 6, 0), drop=.34)),
])

# ---------------------------------------------------------------- bake and write
order = []


def walk(bone):
    order.append(bone)
    for child in bone.children:
        walk(child)


for b in bones:
    if b.parent is None:
        walk(b)
for pb in pose:
    for c in list(pb.constraints):
        pb.constraints.remove(c)
for goal, *_ in goals.values():
    bpy.data.objects.remove(goal)
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
rest = {b.name: (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy() for b in order}
for name, rows in made:
    action = bpy.data.actions.new(name)
    king.animation_data.action = action
    before = {}
    for f, row in enumerate(rows):
        for b in order:
            if b.name.endswith(('_End', '4')):
                continue                                   # the tips of toes, head and fingers move nothing
            local = (row[b.parent.name].inverted() @ row[b.name]) if b.parent else row[b.name]
            basis = rest[b.name].inverted() @ local
            q = basis.to_quaternion()
            if b.name in before:
                q.make_compatible(before[b.name])
            before[b.name] = q
            pose[b.name].rotation_quaternion = q
            pose[b.name].keyframe_insert('rotation_quaternion', frame=f)
            if b.parent is None:
                pose[b.name].location = basis.translation
                pose[b.name].keyframe_insert('location', frame=f)
    action.use_fake_user = True
king.animation_data.action = None
for pb in pose:
    pb.rotation_quaternion, pb.location = Quaternion(), Vector()
for image in bpy.data.images:
    if image.size[0] > 1024:
        image.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS', export_force_sampling=True,
                          export_image_format='JPEG', export_jpeg_quality=90, export_apply=False, export_yup=True,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False)


def keep_moving_channels(path):
    """Only the turns, and the hips' place, move. The rest equal the rest pose and would be read for nothing."""
    data = open(path, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + size])
    for animation in gltf['animations']:
        keep = [c for c in animation['channels'] if c['target']['path'] == 'rotation' and not gltf['nodes'][c['target']['node']]['name'].endswith(('_End', '4'))
                or c['target']['path'] == 'translation' and gltf['nodes'][c['target']['node']]['name'] == M + 'Hips']
        used = sorted({c['sampler'] for c in keep})
        animation['samplers'] = [animation['samplers'][i] for i in used]
        for c in keep:
            c['sampler'] = used.index(c['sampler'])
        animation['channels'] = keep
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    tail = data[20 + size:]
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(text) + len(tail)) + struct.pack('<II', len(text), 0x4E4F534A) + text + tail)


keep_moving_channels(OUT)
# Fewer triangles where the shape is smooth: a phone draws it twice, once for its shadow.
for step, *more in (['weld'], ['simplify', '--ratio', '0.62', '--error', '0.0025'], ['resample', '--tolerance', '0.0006'], ['quantize'], ['prune', '--keep-attributes', 'true', '--keep-leaves', 'true']):
    subprocess.run(f'npx --yes @gltf-transform/cli@4 {step} "{OUT}" "{OUT}" ' + ' '.join(more), shell=True, check=True)
print('WROTE', OUT)
