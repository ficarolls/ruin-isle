"""Builds public/dorn.glb: Dorn, the island's miner, asleep in the cave until its fire comes back; our own Tripo model
moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/dorn.py -- dorn-rigged.glb public/dorn.glb

- dorn-rigged.glb: the rigged Dorn from Tripo Studio (rigged model from base 01a2b34a-f520-7e3d-9884-3290561ed0d1, made
  from our own four views of the accepted picture of the folk, Mixamo skeleton), exported as GLB and decoded from
  Meshopt first: npx @gltf-transform/cli copy dorn-rigged.meshopt.glb dorn-rigged.glb

A person: one skinned body `DornBody` (one material, at most 8 000 triangles), the scan's own eyes, and his motions:
Statue (asleep where the dark caught him, a hand up to his helmet's lamp, peering; the game greys him), Wake (he
blinks, stretches his back and rubs his neck), Idle (he rocks on his heels, thumbs in his suspenders), Talk (a slow
rumbling talk, one hand turning), Salute (his hand up to the helmet's brim, as in the picture of the folk), Laugh (a big
belly laugh, head back, hands on his belly) and Walk (a heavy rolling walk). His height is in the extras `dorn`.
"""
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Figure, but, gait  # noqa: E402
from finish_glb import finish_glb  # noqa: E402
from folk import reach  # noqa: E402
from castkit import M  # noqa: E402
import math  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TRIANGLES = 7200


def prepare(fig):
    import bmesh
    bm = bmesh.new()                                     # welded first: Tripo splits its points along texture seams
    bm.from_mesh(fig.body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(fig.body.data)
    bm.free()
    fig.thin(TRIANGLES)
    candle(fig)


def candle(fig):
    """A small flame on his helmet's candle (`_flame` 1: the game lights it), on its own bone `Candle` under the head,
    so it can be out while he sleeps (scale 0) and burn once he wakes. Its colour is a gold patch in a free square."""
    import bmesh
    import bpy
    import numpy as np
    from folk import free_squares
    body, rig = fig.body, fig.rig
    P = np.array([v.co for v in body.data.vertices])
    wick = Vector(P[np.argmax(P[:, 2])])
    image = fig.texture()
    w, h = image.size
    (y, x), = free_squares(body, image, 64, 1)
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    px[y:y + 64, x:x + 64, :3] = (1.0, .82, .42)
    image.pixels[:] = px.ravel()
    image.update()
    spot = ((x + 32) / w, (y + 32) / h)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    b = rig.data.edit_bones.new(M + 'Candle')
    b.head, b.tail, b.parent = wick, wick + Vector((0, 0, .05)), rig.data.edit_bones[M + 'Head']
    bpy.ops.object.mode_set(mode='OBJECT')
    group = body.vertex_groups.new(name=M + 'Candle')
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.active
    flame = bm.verts.layers.float.new('_flame')
    rows = []
    for t, r in ((0, .0), (.15, .012), (.4, .016), (.7, .011), (1, .0)):
        rows.append([wick + Vector((r * math.cos(a), r * math.sin(a), .004 + t * .055)) for a in np.linspace(0, 2 * math.pi, 6, endpoint=False)])
    vs = [[bm.verts.new(q) for q in row] for row in rows]
    for a_, b_ in zip(vs, vs[1:]):
        for i in range(6):
            f = bm.faces.new((a_[i], a_[(i + 1) % 6], b_[(i + 1) % 6], b_[i]))
            for loop in f.loops:
                loop[uv].uv = spot
    for row in vs:
        for v in row:
            v[deform][group.index] = 1.0
            v[flame] = 1.0
    bm.to_mesh(body.data)
    bm.free()
    fig.scaled = {M + 'Candle'}
    print('CANDLE at', [round(c, 3) for c in wick])


fig = Figure(SOURCE, 'Dorn', triangles=99999, prepare=prepare)
# His right hand at his helmet's brim, by IK: the wrist beside his brow, the elbow out and down, the fingers along the
# brim toward its middle.
head = fig.at('Head')
reach(fig, 'Right', wrist=head + Vector((.05, -.135, .1)), elbow=head + Vector((0, -.3, -.06)),
      aim=head + Vector((.1, -.035, .135)), key='brim')
_key = fig.key


def key(frame, lit=1.0, **pose):
    """lit: his candle's flame, 0 out .. 1 burning."""
    _key(frame, **pose)
    candle_bone = fig.pose[M + 'Candle']
    candle_bone.scale = (max(lit, .001),) * 3
    candle_bone.keyframe_insert('scale', frame=frame)


fig.key = key
# Standing: broad and planted, a little back on his heels, arms hanging out round his bulk.
STAND = dict(lean=-2, neck=-2, left=(4, -16, 0), right=(4, -16, 0), elbows=(-18, -18), curl=(30, 30), knees=(6, 6))
# His hand to his helmet: the right hand up at the brim, shading his eyes, the head a little turned (the folk's picture).
BRIM = but(STAND, right=(50, 10, 30), elbows=(-18, -110), curl=(30, 4), look=-10, neck=-4, brim=1)
# Thumbs in his suspenders.
THUMBS = but(STAND, left=(30, -2, 34), right=(30, -2, 34), elbows=(-96, -96), curl=(60, 60), thumbs=(0, -20))
LAUGH = but(STAND, lean=-14, neck=-16, left=(40, -4, 40), right=(40, -4, 40), elbows=(-80, -80), curl=(10, 10))

fig.clip('Statue', 2.0, [(0, but(BRIM, lean=6, neck=4, lit=0))], loop=True)
fig.clip('Wake', 2.6, [
    (0, but(BRIM, lean=6, neck=4, lit=0)),
    (.2, but(BRIM, lean=4, neck=2, lit=0)),
    (.3, but(STAND, lean=-12, neck=-14, left=(150, 20, 0), right=(150, 20, 0), elbows=(-30, -30), curl=(10, 10))),
    (.6, but(STAND, right=(70, 0, 60), elbows=(-18, -130), neck=10, look=-14)),
    (1, STAND),
])
fig.clip('Idle', 3.2, [(0, THUMBS), (.25, but(THUMBS, lean=-6, drop=.0)), (.5, but(THUMBS, lean=2, look=8)), (.75, but(THUMBS, lean=-4, look=-6))], loop=True)
fig.clip('Talk', 2.4, [
    (0, but(STAND, right=(40, -6, 24), elbows=(-18, -70), curl=(30, 10))),
    (.33, but(STAND, right=(46, -2, 30), elbows=(-18, -84), roll=(0, 40), curl=(30, 0), nod=6)),
    (.66, but(STAND, right=(38, -8, 20), elbows=(-18, -64), curl=(30, 14), nod=-3, look=6)),
], loop=True)
fig.clip('Salute', 1.8, [(0, STAND), (.35, BRIM), (.7, but(BRIM, nod=8)), (1, BRIM)])
fig.clip('Laugh', 1.6, [
    (0, STAND),
    (.2, LAUGH),
    (.4, but(LAUGH, lean=-18, neck=-20, drop=.01)),
    (.6, but(LAUGH, lean=-10, neck=-12)),
    (.8, but(LAUGH, lean=-18, neck=-20, drop=.01)),
    (1, STAND),
])
gait(fig, 'Walk', 1.1, .26, .07, 3, .02, 22, .025, 5, -24, arms=(10, -16, 0), curl=(40, 40))
fig.write(OUT, 'dorn', {'tall': 1.6}, texture=1024, quality=84)
finish_glb(OUT)                                          # slimmed clips, Meshopt high: as the other cast
