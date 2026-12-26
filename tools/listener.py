"""Builds public/listener.glb: the Listener, the blind crystal beast of the cave, from our own Tripo model of the
accepted picture guardian-3 (its views made as an edit of that picture), shaped further and given her parts here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/listener.py -- listener-model.glb public/listener.glb
  LISTENER_STAGE=shape ... writes only the shaped body, for looks

- listener-model.glb: the Listener's body from Tripo Studio (model 01a2b17c-a0f3-7d7c-8962-9c097e12ca34, made from our
  own four views of guardian-3 with ears, crystals and cracks taken out), exported as GLB and decoded from Meshopt
  first: npx @gltf-transform/cli copy listener.meshopt.glb listener-model.glb

She looks down +X, her left is +Y, z up, feet on z = 0, 9 m long. Here her shoulder caps grow and stand out of her
outline, and her back rises to a hump over the third plate, as in the picture.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
STAGE = os.environ.get('LISTENER_STAGE', 'all')
LONG = 9.0                                              # metres, nose to rump
HUMP_AT, HUMP, HUMP_WIDE = 1.0, .42, 1.6                # over the third plate: where (x), how high, how wide (metres)
CAPS = 1.28                                             # how much the shoulder caps grow


def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    body.data.transform(body.matrix_world)
    body.matrix_world.identity()
    P = np.array([v.co for v in body.data.vertices])
    # Her head is the low wedge at one end of her length: the end whose lowest points stand highest.
    x = P[:, 0]
    if np.median(P[x > x.max() - .1][:, 2]) < np.median(P[x < x.min() + .1][:, 2]):
        P[:, 0], P[:, 1] = -P[:, 0], -P[:, 1]
    P -= [(P[:, 0].max() + P[:, 0].min()) / 2, 0, P[:, 2].min()]
    P *= LONG / np.ptp(P[:, 0])
    body.data.vertices.foreach_set('co', P.ravel())
    body.data.update()
    body.name = body.data.name = 'ListenerBody'
    return body


# Her six feet on the ground (x, y in metres), read off the scan's lowest points: the front pair under her head, the
# middle pair spread widest, the hind pair between.
FEET = [(2.5, 1.2), (2.5, -1.2), (-.75, 3.2), (-.75, -3.2), (-2.9, 2.3), (-2.9, -2.3)]


def shape(body):
    P = np.array([v.co for v in body.data.vertices])
    high = P[:, 2].max()
    # The shoulder caps: round each leg, at the top of the leg (under the plates' edge), the body swells outward.
    for fx, fy in FEET:
        near = P[(np.hypot(P[:, 0] - fx, P[:, 1] - fy * .85) < 1.1) & (P[:, 2] > high * .28) & (P[:, 2] < high * .55)]
        if len(near) < 20:
            continue
        c = near.mean(0)
        d = np.linalg.norm((P - c) * [1, 1, 1.2], axis=1)
        k = np.clip(1 - d / 1.15, 0, 1) ** 2
        P += (P - c) * (CAPS - 1) * k[:, None]
        print('CAP at', c.round(2))
    # The hump: her back rises over the third plate, the higher a point the more.
    up = np.clip((P[:, 2] - high * .5) / (high * .5), 0, 1) ** 1.5
    P[:, 2] += HUMP * np.exp(-((P[:, 0] - HUMP_AT) / HUMP_WIDE) ** 2) * up
    body.data.vertices.foreach_set('co', P.ravel())
    body.data.update()
    print('SHAPED', np.ptp(P, 0).round(2))


body = load()
shape(body)
if STAGE == 'shape':
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
    print('WROTE shape', OUT)
    sys.exit(0)
