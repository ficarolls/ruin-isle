"""Builds public/flick.glb: Flick, the little flame who lives in Tavi's lantern, our own Tripo body with a face, bones,
light and moods made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/flick.py -- flick-model.glb public/flick.glb

- flick-model.glb: Flick's body from Tripo Studio (model 01a29eda-e545-76d9-94ea-7f117044bcc0, made from our own four
  views of the accepted picture, with eyes and brows but no mouth, not rigged), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy flick.meshopt.glb flick-model.glb

He is fire, and must read inside a lantern on a phone. What the file holds, for the game:
- `FlickBody`, skinned: his melted Tripo body and a face made big: round dark eyes with a gleam always to the upper
  left, brows as thick tongues of flame on their own bones, a mouth that opens wide (`Jaw`) and whose corners lift
  and drop (`MouthL`, `MouthR`). `_heat`: 1 in the white-gold heart of his chest and face, 0 at the ends of his
  quiff, beard, hands and tail, -1 on the face's own pieces (they are not fire). `_flame`: 1 at the tips that lick.
- `FlickAura`, skinned on the same bones, material `Aura`: his body a little larger, for an additive rim that fades
  outward and licks upward, and three sparks (`_spark` 0..1 is each spark's own moment) that leave him and rise.
- Bones: Root (moves and sizes him), Tail, Body, Head, Quiff, Beard, the brows and mouth, two arms with hands. The
  moods are whole bodies, told apart by their outline alone: Laugh (thrown back), Angry (a shout: stretched tall,
  pointing), Scared (flattened to a puddle with two eyes), Sad (curled small over his tail, dimmer; the game cools
  only his rim: extras `flick.cool`), Proud (grows to 1.2, for the lantern) and ProudBlaze (three times as big,
  outside it). Root and Body carry scale in these clips.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402
from finish_glb import finish_glb  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]

# The face, in his own units (1 tall, looking down +X), from the Tripo body: the face plane stands at x = .14.
EYE_Z, EYE_Y, BROW_Z, MOUTH_Z, FACE_X = .625, .052, .682, .572, .142
EYE_R, MOUTH_W = .03 * 1.35, .13 * 1.5
EYE_SHAPE = (.42, .82, 1.12)                       # an eye's sphere scaled (deep, across, up)
BONES = [
    ('Root', (0, 0, .0), (0, 0, .2), None),
    ('Tail', (0, 0, .22), (-.02, 0, .04), 'Root'),
    ('Body', (0, 0, .22), (0, 0, .48), 'Root'),
    ('Head', (0, 0, .48), (0, 0, .78), 'Body'),
    ('Quiff', (-.04, 0, .78), (-.08, 0, 1.0), 'Head'),
    ('Beard', (.1, 0, .54), (.17, 0, .44), 'Head'),
    ('BrowL', (.06, EYE_Y, BROW_Z), (.16, EYE_Y, BROW_Z), 'Head'),
    ('BrowR', (.06, -EYE_Y, BROW_Z), (.16, -EYE_Y, BROW_Z), 'Head'),
    ('Jaw', (.06, 0, MOUTH_Z + .015), (.16, 0, MOUTH_Z - .01), 'Head'),
    ('MouthL', (.15, 0, MOUTH_Z), (.15, MOUTH_W / 2, MOUTH_Z), 'Head'),
    ('MouthR', (.15, 0, MOUTH_Z), (.15, -MOUTH_W / 2, MOUTH_Z), 'Head'),
    ('ArmL', (0, .12, .46), (0, .26, .42), 'Body'),
    ('HandL', (0, .26, .42), (0, .36, .42), 'ArmL'),
    ('ArmR', (0, -.12, .46), (0, -.26, .42), 'Body'),
    ('HandR', (0, -.26, .42), (0, -.36, .42), 'ArmR'),
]
FACE_BONES = {'BrowL', 'BrowR', 'Jaw', 'MouthL', 'MouthR'}
HEART = Vector((.06, 0, .52))                      # the white-gold middle of him
# The face's colours (tools/whiteflame.py sets its own before it builds).
SPOTS = {'eye': (.09, .035, .02), 'shine': (1, .98, .9), 'brow': (.62, .22, .03), 'mouth': (.28, .05, .03), 'tongue': (.95, .4, .25)}


def paint_spots(fig):
    """Small spots of colour for the face, in a corner of his texture nothing else uses."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    at = {}
    for i, (name, rgb) in enumerate(SPOTS.items()):
        pixels[:6, i * 8:i * 8 + 6, :3] = rgb
        at[name] = ((i * 8 + 3) / w, 3 / h)
    image.pixels[:] = pixels.ravel()
    image.update()
    return at


def tongue(bm, root, side, length=.085, thick=.022, rise=.01, n=8, m=8):
    """A brow as a tongue of flame: thick at the inner end, thinning to a point that curls up at the outer end."""
    rings = []
    for i in range(n + 1):
        t = i / n
        centre = root + Vector((0, side * length * t, rise * t * t))
        r = thick * (1 - .85 * t) * (1 if t > .1 else .7 + 3 * t)
        rings.append([bm.verts.new(centre + Vector((math.cos(a) * r * .6, 0, math.sin(a) * r)))
                      for a in (2 * math.pi * k / m for k in range(m))])
    for a_, b_ in zip(rings, rings[1:]):
        for k in range(m):
            bm.faces.new((a_[k], a_[(k + 1) % m], b_[(k + 1) % m], b_[k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])


def face(fig):
    """Eyes, brows and mouth as their own shapes, joined into the body and tied to their bones."""
    spots = paint_spots(fig)
    uv_name = fig.body.data.uv_layers.active.name
    pieces = []

    def shape(make, colour, weigh):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new(uv_name)
        make(bm)
        for f in bm.faces:
            for loop in f.loops:
                loop[uv].uv = spots[colour]
        pieces.append((bm, weigh))

    for side in (1, -1):
        def eye(bm, side=side):
            made = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=EYE_R)
            bmesh.ops.scale(bm, vec=EYE_SHAPE, verts=made['verts'])
            bmesh.ops.translate(bm, vec=(FACE_X + .004, side * EYE_Y, EYE_Z), verts=made['verts'])
        shape(eye, 'eye', lambda p: {'Head': 1})

        def shine(bm, side=side):
            # The gleam sits to the upper left as we look at him, in both eyes alike.
            made = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=.011)
            bmesh.ops.translate(bm, vec=(FACE_X + .021, side * EYE_Y - .013, EYE_Z + .017), verts=made['verts'])
        shape(shine, 'shine', lambda p: {'Head': 1})

        def brow(bm, side=side):
            tongue(bm, Vector((FACE_X + .01, side * (EYE_Y - .04), BROW_Z)), side)
        shape(brow, 'brow', lambda p, side=side: {'BrowL' if side > 0 else 'BrowR': 1})

    def mouth(bm):
        # A deep lens: the top lip row fixed to the head, the bottom row to the jaw, the corners to their bones.
        top, bottom = [], []
        n = 12
        for i in range(n + 1):
            t = i / n
            y = (t - .5) * MOUTH_W
            curve = .03 * math.sin(math.pi * t)
            top.append(bm.verts.new((FACE_X + .012, y, MOUTH_Z + .004 * math.sin(math.pi * t))))
            bottom.append(bm.verts.new((FACE_X + .012, y, MOUTH_Z - curve)))
        for i in range(n):
            bm.faces.new((top[i], top[i + 1], bottom[i + 1], bottom[i]))
        bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=.01)

    def lips(p):
        side = 'MouthL' if p.y > 0 else 'MouthR'
        out = min(1, abs(p.y) / (MOUTH_W / 2)) ** 2
        w = {side: out}
        if p.z < MOUTH_Z - .002:
            w['Jaw'] = 1 - out * .5
        else:
            w['Head'] = 1 - out
        return w
    shape(mouth, 'mouth', lips)

    def tongue_in(bm):
        made = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=.03)
        bmesh.ops.scale(bm, vec=(.4, 1.3, .5), verts=made['verts'])
        bmesh.ops.translate(bm, vec=(FACE_X + .006, 0, MOUTH_Z - .02), verts=made['verts'])
    shape(tongue_in, 'tongue', lambda p: {'Jaw': 1})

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


def heat_marks(fig, face_from):
    """`_heat` from his white-gold heart out to the ends of him; `_flame` at the tips that lick."""
    body = fig.body
    names = {g.index: g.name for g in body.vertex_groups}
    heat = body.data.attributes.new('_heat', 'FLOAT', 'POINT')
    flame = body.data.attributes.new('_flame', 'FLOAT', 'POINT')
    for v in body.data.vertices:
        p = body.matrix_world @ v.co
        w = {names[e.group]: e.weight for e in v.groups}
        if v.index >= face_from:
            heat.data[v.index].value, flame.data[v.index].value = -1, 0
            continue
        far = (p - HEART)
        far.y *= .8
        h = max(0, 1 - far.length / .42)
        heat.data[v.index].value = h ** .8
        tip = max(0, (p.z - .8) / .2) * (w.get('Quiff', 0) + w.get('Head', 0)) + max(0, (.22 - p.z) / .22) * (w.get('Tail', 0) + w.get('Root', 0))
        tip += max(0, abs(p.y) - .28) / .08 * (w.get('HandL', 0) + w.get('HandR', 0)) * .4
        flame.data[v.index].value = min(1, tip)


def aura(fig, face_from):
    """A copy of his body, a little larger, for the additive rim; and three sparks."""
    body = fig.body
    copy = body.copy()
    copy.data = body.data.copy()
    fig.scene.collection.objects.link(copy)
    copy.name = copy.data.name = 'FlickAura'
    bm = bmesh.new()
    bm.from_mesh(copy.data)
    bm.verts.ensure_lookup_table()
    gone = [v for v in bm.verts if v.index >= face_from]
    bmesh.ops.delete(bm, geom=gone, context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=.35, verts=bm.verts, edges=bm.edges)   # a rim needs no detail
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for v in bm.verts:
        v.co += v.normal * .022
    # Three sparks: small diamonds at his chest; the shader lifts each in its own time.
    deform = bm.verts.layers.deform.verify()
    body_group = copy.vertex_groups['Body'].index
    spark_layer = bm.verts.layers.float.get('_spark') or bm.verts.layers.float.new('_spark')
    for phase, at in ((.1, (.05, .1, .55)), (.45, (.02, -.12, .6)), (.8, (-.02, .04, .7))):
        made = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=.016)
        bmesh.ops.translate(bm, vec=at, verts=made['verts'])
        for v in made['verts']:
            v[deform].clear()
            v[deform][body_group] = 1.0
            v[spark_layer] = phase
    bm.to_mesh(copy.data)
    bm.free()
    mat = bpy.data.materials.new('Aura')
    copy.data.materials.clear()
    copy.data.materials.append(mat)
    print('AURA', len(copy.data.vertices), 'points')
    return copy


def mood(nod=0, lean=0, tip=0, quiff=0, tail=0, beard=0, lift=(0, 0), worry=(0, 0), jaw=0, corners=(0, 0),
         up=(0, 0), ahead=(0, 0), wrists=(0, 0), at=(0, 0, 0), size=(1, 1), body=(1, 1)):
    """All angles in degrees. nod: head tips forward; lean: body forward (- back); tip: head leans to his right;
    quiff: back; tail: swings to his left. Per side (left, right): lift raises a brow, worry lifts its inner end
    (- frowns it down), corners lift the mouth's corners (- frown), up raises an arm, ahead swings it forward, wrists
    bend the hand up. jaw opens the mouth; at moves him. size: (across, up) of all of him; body: of his body alone."""
    l, r = 1, -1
    return dict(at=at, scales={'Root': (size[0], size[1], size[0]), 'Body': (body[0], body[1], body[0])}, turns={
        'Body': (0, lean, 0), 'Tail': (0, 0, tail), 'Head': (tip, nod, 0), 'Quiff': (0, -quiff, 0), 'Beard': (0, beard, 0),
        'BrowL': (-worry[0] * l, -lift[0], 0), 'BrowR': (-worry[1] * r, -lift[1], 0),
        'Jaw': (0, jaw, 0), 'MouthL': (corners[0] * l, 0, 0), 'MouthR': (corners[1] * r, 0, 0),
        'ArmL': (up[0] * l, 0, -ahead[0] * l), 'ArmR': (up[1] * r, 0, -ahead[1] * r),
        'HandL': (wrists[0] * l, 0, 0), 'HandR': (wrists[1] * r, 0, 0)})


if __name__ == '__main__':                            # tools/whiteflame.py imports the tools above
    fig = Rigged(SOURCE, 'Flick', triangles=3200, bones=BONES, melted=3200)
    for name in FACE_BONES:                                # the heat skin must not give his body to the face's bones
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
    heat_marks(fig, face_from)
    halo = aura(fig, face_from)
    halo.parent = fig.rig
    halo.modifiers.new('Skin', 'ARMATURE').object = fig.rig


    CALM = dict(up=(-20, -20), corners=(12, 12), worry=(10, 10), lift=(6, 6))
    fig.clip('Idle', 2.4, [
        (0, mood(**CALM)),
        (.5, mood(**{**CALM, 'up': (-14, -14), 'lean': 3, 'tail': 12, 'quiff': 8, 'at': (0, 0, .012), 'body': (.97, 1.04)})),
    ], loop=True)

    # Laugh: thrown back, mouth wide open, fists up.
    LAUGH = dict(lean=-22, nod=20, lift=(16, 16), worry=(6, 6), jaw=48, corners=(30, 30), up=(70, 70), ahead=(30, 30), wrists=(50, 50),
                 quiff=20, tail=-10)
    fig.clip('Laugh', 1.0, [
        (0, mood(**LAUGH)),
        (.25, mood(**{**LAUGH, 'lean': -32, 'jaw': 54, 'at': (0, 0, .03), 'tail': 16, 'up': (82, 82), 'body': (.96, 1.06)})),
        (.5, mood(**{**LAUGH, 'lean': -22, 'jaw': 44, 'at': (0, 0, -.01)})),
        (.75, mood(**{**LAUGH, 'lean': -32, 'jaw': 54, 'at': (0, 0, .03), 'tail': -16, 'up': (82, 82), 'body': (.96, 1.06)})),
    ], loop=True)

    # Angry is a shout: stretched tall and thin, leaning in, one hand pointing, mouth wide.
    ANGRY = dict(nod=8, lean=12, lift=(-8, -8), worry=(-30, -30), jaw=44, corners=(-16, -16), up=(-10, 16), ahead=(0, 84),
                 quiff=-20, size=(.82, 1.38))
    fig.clip('Angry', 1.2, [
        (0, mood(**ANGRY)),
        (.5, mood(**{**ANGRY, 'jaw': 52, 'ahead': (0, 90), 'at': (.015, 0, 0), 'size': (.8, 1.42)})),
    ], loop=True)

    # Scared: flattened to a puddle, only two wide eyes and a little open mouth above it.
    SCARED = dict(nod=-6, lift=(18, 18), worry=(30, 30), jaw=26, corners=(-8, -8), up=(0, 0), ahead=(-30, -30),
                  size=(1.55, .42), quiff=-30, tail=0)
    fig.clip('Scared', .8, [
        (0, mood(**SCARED)),
        (.5, mood(**{**SCARED, 'size': (1.62, .38), 'tip': 6, 'at': (0, .01, 0)})),
    ], loop=True)

    # Sad: curled small over his own tail, dimmer, head bowed but the face still to us, brows lifted in the middle, the
    # mouth turned down; the game dims him and cools only his rim (extras flick.cool).
    SAD = dict(nod=14, lean=28, lift=(12, 12), worry=(34, 34), corners=(-26, -26), up=(-50, -50), ahead=(40, 40), quiff=-30,
               beard=10, tail=60, size=(.74, .7))
    fig.clip('Sad', 3.0, [
        (0, mood(**SAD)),
        (.5, mood(**{**SAD, 'nod': 17, 'at': (0, 0, -.008), 'size': (.74, .68)})),
    ], loop=True)

    # Proud: chest out, fists flexed up, a smirk, the quiff blazing back. In the lantern he grows to 1.2 and presses on
    # its frame; ProudBlaze, three times as big, is for outside it.
    PROUD = dict(nod=-10, lean=-10, lift=(4, 0), worry=(-10, 6), jaw=6, corners=(30, 4), up=(76, 76), ahead=(-10, -10), wrists=(76, 76),
                 quiff=26, size=(1.2, 1.2), body=(1.1, 1))
    fig.clip('Proud', 2.0, [
        (0, mood(**PROUD)),
        (.5, mood(**{**PROUD, 'at': (0, 0, .01), 'nod': -13, 'size': (1.22, 1.23)})),
    ], loop=True)
    fig.clip('ProudBlaze', 2.0, [
        (0, mood(**{**PROUD, 'size': (3, 3)})),
        (.5, mood(**{**PROUD, 'at': (0, 0, .04), 'nod': -13, 'size': (3.06, 3.08)})),
    ], loop=True)

    # Beam: arms flung wide, beaming, up on his toes ("Hello! Big fan. Huge."). Shrink: a little smaller, mouth
    # pulled down, brows up in the middle ("...Rude.").
    BEAM = dict(lean=-8, nod=-6, lift=(20, 20), worry=(12, 12), jaw=30, corners=(36, 36), up=(62, 62), ahead=(-6, -6), wrists=(40, 40),
                quiff=18, body=(.96, 1.06))
    fig.clip('Beam', 1.2, [
        (0, mood(**BEAM)),
        (.5, mood(**{**BEAM, 'at': (0, 0, .03), 'up': (72, 72), 'jaw': 36, 'body': (.94, 1.1)})),
    ], loop=True)
    SHRINK = dict(nod=10, lean=6, lift=(14, 14), worry=(26, 26), jaw=4, corners=(-16, -16), up=(-46, -46), ahead=(24, 24),
                  quiff=-16, tail=20, size=(.86, .84))
    fig.clip('Shrink', 1.0, [(0, mood(**CALM)), (.35, mood(**SHRINK)), (1, mood(**{**SHRINK, 'nod': 12, 'tip': 4}))])

    fig.write(OUT, 'flick', {'tall': .17, 'cool': {'Sad': 1}}, texture=1024)
    finish_glb(OUT)                                     # slimmed clips, Meshopt high: as the other cast
