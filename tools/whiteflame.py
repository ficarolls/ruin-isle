"""Builds public/whiteflame.glb: the White Flame, the proud cold flame inside the forest's burning tree, made from
Flick's own body and tools (tools/flick.py): Flick is gold and round, this one is his opposite, white-gold, narrow and
upright, chin up, eyes half shut, arms crossed.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/whiteflame.py -- flick-model.glb public/whiteflame.glb

- flick-model.glb: Flick's own body from Tripo Studio (see tools/flick.py), here pressed narrow and whitened.

What the file holds is Flick's kind of file, so the game can light it as it lights him: `WhiteFlameBody` (skinned, its
face's own pieces, `_heat` and `_flame`) and `WhiteFlameAura` (material `Aura`, the additive rim and three sparks), on
Flick's bones. Motions: Idle (arms crossed, chin up), Peek (only its eyes above the fire of the hollow), StepOut (it
rises out and stands), LookOver (looks Flick up and down), TurnBack (turns its back, arms crossed), Bow (a small bow
to Tavi), IntoBlade (stretches thin and goes along his arm into the sword). Its height is in the extras `whiteflame`.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import flick  # noqa: E402
from castkit import Rigged  # noqa: E402
from finish_glb import finish_glb  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
NARROW = .6                                              # across and deep, against Flick's round body

# Its face: smaller eyes set closer, half shut under low flat brows; cold colours, no orange.
flick.EYE_Y, flick.EYE_R, flick.FACE_X = .046, .03, flick.FACE_X * NARROW
flick.BROW_Z = flick.EYE_Z + .026
flick.MOUTH_W = flick.MOUTH_W * .62
flick.EYE_SHAPE = (.42, .86, .58)
flick.HEART = Vector((flick.HEART.x * NARROW, 0, flick.HEART.z + .04))
flick.SPOTS = {'eye': (.06, .08, .15), 'shine': (1, 1, 1), 'brow': (.36, .42, .6), 'mouth': (.3, .26, .36), 'tongue': (.85, .74, .8)}
BONES = [(n, (h[0] * NARROW, h[1] * NARROW, h[2]), (t[0] * NARROW, t[1] * NARROW, t[2]), p) for n, h, t, p in flick.BONES
         if n not in flick.FACE_BONES]
E, B, M, X = flick.EYE_Y, flick.BROW_Z, flick.MOUTH_Z, flick.FACE_X
BONES += [('BrowL', (X - .08, E, B), (X + .02, E, B), 'Head'), ('BrowR', (X - .08, -E, B), (X + .02, -E, B), 'Head'),
          ('Jaw', (X - .08, 0, M + .015), (X + .02, 0, M - .01), 'Head'),
          ('MouthL', (X + .01, 0, M), (X + .01, flick.MOUTH_W / 2, M), 'Head'),
          ('MouthR', (X + .01, 0, M), (X + .01, -flick.MOUTH_W / 2, M), 'Head')]


def prepare(fig):
    """Pressed narrow, and its texture turned white-gold: Flick's own light and dark, without his orange."""
    for v in fig.body.data.vertices:
        v.co.x *= NARROW
        v.co.y *= NARROW
    image = fig.texture()
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    lum = px[..., :3] @ np.array([.3, .55, .15], np.float32)
    lum = (lum - lum.min()) / max(1e-6, lum.max() - lum.min())
    white, gold = np.array([1, .99, .95], np.float32), np.array([.93, .84, .58], np.float32)
    px[..., :3] = gold * (1 - lum[..., None] ** .7) + white * lum[..., None] ** .7
    image.pixels[:] = px.ravel()
    image.update()


fig = Rigged(SOURCE, 'WhiteFlame', triangles=3200, bones=BONES, melted=3200, prepare=prepare)
for name in flick.FACE_BONES:
    group = fig.body.vertex_groups.get(name)
    if group:
        fig.body.vertex_groups.remove(group)
bpy.ops.object.select_all(action='DESELECT')
fig.body.select_set(True)
bpy.context.view_layer.objects.active = fig.body
bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
bpy.ops.object.mode_set(mode='OBJECT')
for name in flick.FACE_BONES:
    fig.body.vertex_groups.new(name=name)
face_from = flick.face(fig)
flick.heat_marks(fig, face_from)
# Its arms cooler than its middle, so the crossed arms read against the white of its chest.
names = {g.index: g.name for g in fig.body.vertex_groups}
heat = fig.body.data.attributes['_heat']
for v in fig.body.data.vertices:
    if v.index < face_from:
        arm = sum(e.weight for e in v.groups if names[e.group] in ('ArmL', 'ArmR', 'HandL', 'HandR'))
        heat.data[v.index].value *= 1 - .75 * min(1, arm)
halo = flick.aura(fig, face_from)
halo.name = halo.data.name = 'WhiteFlameAura'
halo.parent = fig.rig
halo.modifiers.new('Skin', 'ARMATURE').object = fig.rig
mood = flick.mood


def turned(pose, degrees):
    """The whole of it turned about its own upright line (TurnBack)."""
    pose['turns']['Root'] = (0, 0, degrees)
    return pose


# Proud and cold: chin up, arms crossed high on its chest, brows low over half-shut eyes, one corner of the mouth up.
PROUD = dict(nod=-14, lean=-4, lift=(-12, -8), worry=(2, 2), corners=(-10, 6), up=(8, 8), ahead=(104, 104), wrists=(34, 34),
             quiff=10, body=(.97, 1.04))
fig.clip('Idle', 3.0, [
    (0, mood(**PROUD)),
    (.5, mood(**{**PROUD, 'nod': -16, 'at': (0, 0, .01), 'quiff': 16, 'tail': 8, 'body': (.95, 1.07)})),
], loop=True)
# Peek: sunk in the hollow's fire to its eyes, glancing; the game places it so its eyes sit at the fire's top.
PEEK = dict(nod=-4, lift=(-4, -4), worry=(-8, -8), up=(8, 8), ahead=(104, 104), wrists=(34, 34), at=(0, 0, -.56))
fig.clip('Peek', 2.4, [
    (0, mood(**PEEK)),
    (.35, mood(**{**PEEK, 'tip': 8, 'at': (0, .01, -.56)})),
    (.7, mood(**{**PEEK, 'tip': -8, 'at': (0, -.01, -.55)})),
], loop=True)
fig.clip('StepOut', 1.6, [
    (0, mood(**PEEK)),
    (.4, mood(**{**PROUD, 'lean': 10, 'nod': 0, 'at': (.05, 0, -.2), 'size': (.9, 1.12)})),
    (.75, mood(**{**PROUD, 'at': (.12, 0, .03), 'size': (.98, 1.04)})),
    (1, mood(**{**PROUD, 'at': (.12, 0, 0)})),
])
# LookOver: eyes and chin travel down Flick and back up, slowly, with a tilt of the head.
fig.clip('LookOver', 3.0, [
    (0, mood(**PROUD)),
    (.35, mood(**{**PROUD, 'nod': 14, 'tip': 6, 'lift': (-2, 4)})),
    (.65, mood(**{**PROUD, 'nod': 10, 'tip': -4})),
    (1, mood(**{**PROUD, 'nod': -18, 'corners': (-6, 12)})),
])
fig.clip('TurnBack', 1.2, [
    (0, turned(mood(**PROUD), 0)),
    (.5, turned(mood(**{**PROUD, 'nod': -20, 'quiff': 20}), 100)),
    (1, turned(mood(**{**PROUD, 'nod': -18}), 180)),
])
# Bow: a small bow to Tavi, arms uncrossed, one hand to its chest, then up again, proud as before.
BOW = dict(lean=32, nod=18, lift=(4, 4), worry=(4, 4), corners=(8, 8), up=(-20, 10), ahead=(10, 80), wrists=(0, 30))
fig.clip('Bow', 1.8, [(0, mood(**PROUD)), (.4, mood(**BOW)), (.65, mood(**BOW)), (1, mood(**PROUD))])
# IntoBlade: it stretches thin and long and slides away along his arm, smaller and smaller, into the sword.
fig.clip('IntoBlade', 1.2, [
    (0, mood(**PROUD)),
    (.3, mood(**{**PROUD, 'up': (60, 60), 'ahead': (0, 0), 'lean': 30, 'size': (.7, 1.4)})),
    (.7, mood(**{**PROUD, 'up': (80, 80), 'ahead': (0, 0), 'lean': 70, 'size': (.35, 1.2), 'at': (.3, 0, .1)})),
    (1, mood(**{**PROUD, 'lean': 90, 'size': (.05, .2), 'at': (.6, 0, .15)})),
])
fig.write(OUT, 'whiteflame', {'tall': .5}, texture=1024)
finish_glb(OUT)                                     # slimmed clips, Meshopt high: as the other cast
