"""Builds public/flick.glb: Flick, the little flame who lives in Tavi's lantern, our own Tripo body with a face, bones
and moods made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/flick.py -- flick-model.glb public/flick.glb

- flick-model.glb: Flick's body from Tripo Studio (model 01a29eda-e545-76d9-94ea-7f117044bcc0, made from our own four
  views of the accepted picture, with eyes and brows but no mouth, not rigged), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy flick.meshopt.glb flick-model.glb

He must read inside a lantern 8 cm high on a phone, so his face is made big and simple here: two round dark eyes
with a spark of light, two chunky brows on their own bones, a mouth that opens (`Jaw`) and whose corners lift and
drop (`MouthL`, `MouthR`). Bones: Root (moves him), Tail, Body, Head, Quiff, Beard, the brows and mouth, and two arms
with hands. `_flame` marks the tips of his quiff and tail (1) against his face and hands (0), for the game's flicker.
Clips: Idle and his five moods, as in the picture: Laugh, Angry (he points), Scared (squashed, arms up), Sad (small,
drooping: the game also cools his colour) and Proud (big, fists up). Sad and Proud also say, in the scene's extras
`flick.size`, how much the game scales him for them.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]

# The face, in his own units (1 tall, looking down +X), from the Tripo body: the face plane stands at x = .14.
EYE_Z, EYE_Y, BROW_Z, MOUTH_Z, FACE_X = .625, .048, .672, .58, .142
BONES = [
    ('Root', (0, 0, .0), (0, 0, .2), None),
    ('Tail', (0, 0, .22), (-.02, 0, .04), 'Root'),
    ('Body', (0, 0, .22), (0, 0, .48), 'Root'),
    ('Head', (0, 0, .48), (0, 0, .78), 'Body'),
    ('Quiff', (-.04, 0, .78), (-.08, 0, 1.0), 'Head'),
    ('Beard', (.1, 0, .56), (.17, 0, .44), 'Head'),
    ('BrowL', (.06, EYE_Y, BROW_Z), (.16, EYE_Y, BROW_Z), 'Head'),
    ('BrowR', (.06, -EYE_Y, BROW_Z), (.16, -EYE_Y, BROW_Z), 'Head'),
    ('Jaw', (.08, 0, MOUTH_Z + .01), (.16, 0, MOUTH_Z - .01), 'Head'),
    ('MouthL', (.15, 0, MOUTH_Z), (.15, .05, MOUTH_Z), 'Head'),
    ('MouthR', (.15, 0, MOUTH_Z), (.15, -.05, MOUTH_Z), 'Head'),
    ('ArmL', (0, .12, .46), (0, .26, .42), 'Body'),
    ('HandL', (0, .26, .42), (0, .36, .42), 'ArmL'),
    ('ArmR', (0, -.12, .46), (0, -.26, .42), 'Body'),
    ('HandR', (0, -.26, .42), (0, -.36, .42), 'ArmR'),
]
FACE_BONES = {'BrowL', 'BrowR', 'Jaw', 'MouthL', 'MouthR'}


def paint_spots(fig):
    """Three small spots of colour for the face, in a corner of his texture nothing else uses."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    spots = {'eye': (.11, .05, .03), 'shine': (1, .97, .85), 'brow': (.42, .17, .05), 'mouth': (.33, .07, .04), 'tongue': (.85, .33, .22)}
    at = {}
    for i, (name, rgb) in enumerate(spots.items()):
        pixels[:6, i * 8:i * 8 + 6, :3] = rgb
        at[name] = ((i * 8 + 3) / w, 3 / h)
    image.pixels[:] = pixels.ravel()
    image.update()
    return at


def face(fig):
    """Eyes, brows and mouth as their own small shapes, joined into the body and tied to their bones."""
    spots = paint_spots(fig)
    pieces = []                                          # (bmesh, bone weights for every point)

    def shape(make, colour, weigh):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new(fig.body.data.uv_layers.active.name)
        make(bm)
        for f in bm.faces:
            for loop in f.loops:
                loop[uv].uv = spots[colour]
        pieces.append((bm, weigh))

    for side in (1, -1):
        def eye(bm, side=side):
            made = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=.03)
            bmesh.ops.scale(bm, vec=(.45, .85, 1.15), verts=made['verts'])
            bmesh.ops.translate(bm, vec=(FACE_X + .006, side * EYE_Y, EYE_Z), verts=made['verts'])
        shape(eye, 'eye', lambda p: {'Head': 1})

        def shine(bm, side=side):
            made = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=.008)
            bmesh.ops.translate(bm, vec=(FACE_X + .02, side * EYE_Y + .008, EYE_Z + .012), verts=made['verts'])
        shape(shine, 'shine', lambda p: {'Head': 1})

        def brow(bm, side=side):
            made = bmesh.ops.create_cube(bm, size=1)
            bmesh.ops.scale(bm, vec=(.022, .068, .02), verts=made['verts'])
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=.007,
                            segments=2, affect='EDGES')
            bmesh.ops.translate(bm, vec=(FACE_X + .008, side * EYE_Y, BROW_Z), verts=bm.verts)
        shape(brow, 'brow', lambda p, side=side: {'BrowL' if side > 0 else 'BrowR': 1})

    def mouth(bm):
        # A soft lens: the top lip row fixed to the head, the bottom row to the jaw, the corners to their bones.
        top, bottom = [], []
        n = 10
        for i in range(n + 1):
            t = i / n
            y = (t - .5) * .13
            curve = .02 * math.sin(math.pi * t)
            top.append(bm.verts.new((FACE_X + .012, y, MOUTH_Z + .002)))
            bottom.append(bm.verts.new((FACE_X + .012, y, MOUTH_Z - curve)))
        for i in range(n):
            bm.faces.new((top[i], top[i + 1], bottom[i + 1], bottom[i]))
        bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=.008)

    def mouth_weights(p):
        side = 'MouthL' if p.y > 0 else 'MouthR'
        out = min(1, abs(p.y) / .065) ** 2
        low = p.z < MOUTH_Z - .001
        w = {side: out}
        if low:
            w['Jaw'] = 1 - out * .5
        else:
            w['Head'] = 1 - out
        return w
    shape(mouth, 'mouth', mouth_weights)

    # Join every piece into the body, then set the pieces' weights by hand.
    body = fig.body
    count = len(body.data.vertices)
    objects = []
    for bm, weigh in pieces:
        mesh = bpy.data.meshes.new('FlickFace')
        bm.to_mesh(mesh)
        bm.free()
        for p in mesh.polygons:
            p.use_smooth = True
        mesh.materials.append(body.data.materials[0])      # so the join adds no empty slot
        o = bpy.data.objects.new('FlickFace', mesh)
        fig.scene.collection.objects.link(o)
        o['weigh'] = len(objects)
        objects.append((o, weigh))
    bpy.ops.object.select_all(action='DESELECT')
    ranges, start = [], count
    for o, weigh in objects:
        ranges.append((start, start + len(o.data.vertices), weigh))
        start += len(o.data.vertices)
        o.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    groups = {g.name: g for g in body.vertex_groups}
    for a, b, weigh in ranges:
        for i in range(a, b):
            v = body.data.vertices[i]
            for g in list(v.groups):
                body.vertex_groups[g.group].remove([i])
            for name, w in weigh(body.matrix_world @ v.co).items():
                if w > 0:
                    groups[name].add([i], w, 'REPLACE')
    print('FACE', start - count, 'points')
    return count


def flame_marks(fig, face_from):
    """`_flame`: 1 at the tips of his quiff and tail, 0 on his face, hands and the face's own pieces."""
    body = fig.body
    names = {g.index: g.name for g in body.vertex_groups}
    mark = body.data.attributes.new('_flame', 'FLOAT', 'POINT')
    for v in body.data.vertices:
        p = body.matrix_world @ v.co
        w = {names[e.group]: e.weight for e in v.groups}
        tip = max(0, (p.z - .82) / .18) * (w.get('Quiff', 0) + w.get('Head', 0)) + max(0, (.2 - p.z) / .2) * (w.get('Tail', 0) + w.get('Root', 0))
        mark.data[v.index].value = 0 if v.index >= face_from else min(1, tip)


fig = Rigged(SOURCE, 'Flick', triangles=4600, bones=BONES, melted=4600)
# The heat skin must not move his face pieces nor give the body to the face's bones.
for name in FACE_BONES:
    group = fig.body.vertex_groups.get(name)
    if group:
        fig.body.vertex_groups.remove(group)
bpy.ops.object.select_all(action='DESELECT')
fig.body.select_set(True)
bpy.context.view_layer.objects.active = fig.body
bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
bpy.ops.object.mode_set(mode='OBJECT')
for name in FACE_BONES:
    fig.body.vertex_groups.new(name=name)
face_from = face(fig)
flame_marks(fig, face_from)


def mood(nod=0, lean=0, tip=0, quiff=0, tail=0, beard=0, lift=(0, 0), worry=(0, 0), jaw=0, corners=(0, 0),
         up=(0, 0), ahead=(0, 0), wrists=(0, 0), at=(0, 0, 0)):
    """All in degrees. nod: head tips forward; lean: body forward; tip: head leans to his right; quiff: back; tail:
    swings to his left. Per side (left, right): lift raises a brow, worry lifts its inner end (- frowns it down),
    corners lift the mouth's corners (- frown), up raises an arm, ahead swings it forward, wrists bend the hand up.
    jaw opens the mouth; at moves him."""
    l, r = 1, -1
    return dict(at=at, turns={
        'Body': (0, lean, 0), 'Tail': (0, 0, tail), 'Head': (tip, nod, 0), 'Quiff': (0, -quiff, 0), 'Beard': (0, beard, 0),
        'BrowL': (-worry[0] * l, -lift[0], 0), 'BrowR': (-worry[1] * r, -lift[1], 0),
        'Jaw': (0, jaw, 0), 'MouthL': (corners[0] * l, 0, 0), 'MouthR': (corners[1] * r, 0, 0),
        'ArmL': (up[0] * l, 0, -ahead[0] * l), 'ArmR': (up[1] * r, 0, -ahead[1] * r),
        'HandL': (wrists[0] * l, 0, 0), 'HandR': (wrists[1] * r, 0, 0)})


CALM = dict(up=(-20, -20), corners=(8, 8))
fig.clip('Idle', 2.4, [
    (0, mood(**CALM)),
    (.5, mood(**{**CALM, 'up': (-14, -14), 'lean': 3, 'tail': 10, 'quiff': 6, 'at': (0, 0, .01)})),
], loop=True)

LAUGH = dict(nod=-14, lift=(14, 14), worry=(4, 4), jaw=34, corners=(28, 28), up=(60, 60), ahead=(20, 20), wrists=(40, 40))
fig.clip('Laugh', 1.0, [
    (0, mood(**LAUGH)),
    (.25, mood(**{**LAUGH, 'nod': -22, 'jaw': 40, 'at': (0, 0, .03), 'tail': 14, 'up': (74, 74)})),
    (.5, mood(**{**LAUGH, 'nod': -10, 'jaw': 28, 'at': (0, 0, -.01)})),
    (.75, mood(**{**LAUGH, 'nod': -22, 'jaw': 40, 'at': (0, 0, .03), 'tail': -14, 'up': (74, 74)})),
], loop=True)

ANGRY = dict(nod=10, lean=10, lift=(-8, -8), worry=(-26, -26), jaw=26, corners=(-18, -18), up=(-10, 20), ahead=(0, 70),
             quiff=-12)
fig.clip('Angry', 1.2, [
    (0, mood(**ANGRY)),
    (.5, mood(**{**ANGRY, 'jaw': 34, 'ahead': (0, 76), 'at': (.01, 0, 0)})),
], loop=True)

SCARED = dict(nod=6, lean=12, lift=(16, 16), worry=(28, 28), jaw=30, corners=(-8, -8), up=(70, 70), ahead=(30, 30),
              wrists=(30, 30), at=(0, 0, -.06), quiff=-24, tail=0)
fig.clip('Scared', .8, [
    (0, mood(**SCARED)),
    (.5, mood(**{**SCARED, 'at': (0, .01, -.07), 'tip': 6})),
], loop=True)

SAD = dict(nod=22, lean=12, lift=(4, 4), worry=(30, 30), corners=(-24, -24), up=(-50, -50), quiff=-30, beard=10,
           at=(0, 0, -.02))
fig.clip('Sad', 3.0, [
    (0, mood(**SAD)),
    (.5, mood(**{**SAD, 'nod': 26, 'at': (0, 0, -.03)})),
], loop=True)

PROUD = dict(nod=-10, lean=-8, lift=(4, 0), worry=(-10, 6), corners=(26, 2), up=(70, 70), ahead=(-10, -10), wrists=(70, 70),
             quiff=14)
fig.clip('Proud', 2.0, [
    (0, mood(**PROUD)),
    (.5, mood(**{**PROUD, 'at': (0, 0, .015), 'nod': -13})),
], loop=True)

fig.write(OUT, 'flick', {'tall': .17, 'size': {'Sad': .8, 'Proud': 1.25}}, texture=1024)
