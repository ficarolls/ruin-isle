"""Builds public/nib.glb: Nib, the shy little shadow of the meadow, our own Tripo model reshaped and moved here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/nib.py -- nib-rigged.glb public/nib.glb

- nib-rigged.glb: the rigged Nib from Tripo Studio (rigged model 01a29e7e-db94-780c-a5de-f5b3c3ba3d65, made from our
  own four views of the accepted picture of the folk, Mixamo skeleton with its sides named the other way round),
  exported as GLB and decoded from Meshopt first: npx @gltf-transform/cli copy nib.meshopt.glb nib-rigged.glb

Tripo made him a thin little man of thin overlapping shells; the picture is a round shy thing with a big head. So
here his shells melt into one closed skin (voxel remesh, the texture carried over by the nearest face), his head
grows 1.3 times,
his legs get shorter and his arms longer and softer (his hands must reach his head), his pale mask turns a quiet grey that keeps its cracks in warm light, and
he gets two big dark lilac eyes of his own (marked `_eyes`, which the game glows softly). The file holds one skinned
body `NibBody` (one material, at most 8 000 triangles) and his motions: Idle, Hide (crouched, both hands on top of his
head, one eye peeping), Peek, Wave (one hand high over his head, small and hopeful) and Run. His height is in the
scene's extras.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import M, Figure, but, gait  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
HEAD, LEGS, ARMS, THICK = 1.3, .66, 1.3, 1.3     # long soft arms, as in the picture: his hands must reach his head


def eye_spots(fig):
    """Where the two small lilac eyes of the Tripo texture sit, one each side."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    uv = fig.body.data.uv_layers.active.data
    found = {1: [], -1: []}
    for f in fig.body.data.polygons:
        u = sum((uv[i].uv for i in f.loop_indices), Vector((0, 0))) / f.loop_total
        c = pixels[int(u.y % 1 * (h - 1)), int(u.x % 1 * (w - 1))]
        p = fig.body.matrix_world @ f.center
        if c[2] > c[1] + .08 and c[0] > c[1] + .02 and c.mean() > .5 and p.x > 0 and p.z > .6:
            found[1 if p.y > 0 else -1].append(p)
    spots = [sum(v, Vector()) / len(v) for v in found.values() if v]
    assert len(spots) == 2, spots
    return spots


def reshape(fig):
    spots = eye_spots(fig)
    hip = fig.at('Hips').z
    shoulders = {side: fig.at(side + 'Arm') for side in ('Left', 'Right')}
    hands = {side: fig.rig.matrix_world @ fig.bones[M + side + 'Hand'].tail_local for side in ('Left', 'Right')}

    def legs(p):
        return Vector((p.x, p.y, p.z * LEGS if p.z < hip else p.z - hip * (1 - LEGS)))

    neck = legs(fig.at('Neck'))
    sh = {side: legs(s) for side, s in shoulders.items()}
    tips = {side: legs(t) for side, t in hands.items()}

    def move(p, weights):
        q = legs(p)
        head = sum(w for n, w in weights.items() if n.endswith(('Head', 'HeadTop_End', 'Neck')))
        q = neck + (q - neck) * (1 + (HEAD - 1) * min(1, head))
        for side in ('Left', 'Right'):
            arm = sum(w for n, w in weights.items() if n.startswith(M + side) and any(k in n for k in ('Arm', 'Hand')))
            if arm:
                axis = (tips[side] - sh[side]).normalized()
                along = (q - sh[side]).dot(axis)
                radial = q - sh[side] - axis * along
                q = q.lerp(sh[side] + axis * along * ARMS + radial * THICK, min(1, arm))
        return q

    fig.warp(move)
    one_skin(fig)
    reskin(fig)
    eyes = [neck + (legs(e) - neck) * HEAD for e in spots]
    paint_mask(fig)
    add_eyes(fig, eyes)
    # Back to 1 tall, feet on the ground.
    top = max((fig.body.matrix_world @ v.co).z for v in fig.body.data.vertices)
    scale = Matrix.Scale(1 / top, 4)
    fig.body.data.transform(scale)
    bpy.context.view_layer.objects.active = fig.rig
    bpy.ops.object.mode_set(mode='EDIT')
    for b in fig.rig.data.edit_bones:
        b.transform(scale)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('RESHAPED, then scaled by', round(1 / top, 3))


def one_skin(fig):
    """Tripo built him of thin shells laid over each other (the petal cape over the chest and arms): they flicker
    and tear once he moves. Melt them into one closed skin, thin it, and carry the texture over by the nearest face."""
    body = fig.body
    source = body.copy()
    source.data = body.data.copy()
    fig.scene.collection.objects.link(source)
    uv_name = body.data.uv_layers.active.name
    for mod in list(body.modifiers):
        body.modifiers.remove(mod)
    bpy.context.view_layer.objects.active = body
    melt = body.modifiers.new('Melt', 'REMESH')
    melt.mode, melt.voxel_size, melt.use_smooth_shade = 'VOXEL', .007, True
    bpy.ops.object.modifier_apply(modifier='Melt')
    thin = body.modifiers.new('Thin', 'DECIMATE')
    thin.ratio = 6000 / max(1, sum(len(p.vertices) - 2 for p in body.data.polygons))
    thin.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='Thin')
    body.data.uv_layers.new(name=uv_name)
    move = body.modifiers.new('Paint', 'DATA_TRANSFER')
    move.object, move.use_loop_data, move.data_types_loops, move.loop_mapping = source, True, {'UV'}, 'POLYINTERP_NEAREST'
    bpy.ops.object.modifier_apply(modifier='Paint')
    if not body.data.materials:
        body.data.materials.append(source.data.materials[0])
    bpy.data.objects.remove(source)
    print('ONE SKIN', sum(len(p.vertices) - 2 for p in body.data.polygons), 'triangles')


def reskin(fig):
    """Tripo's skin hangs his arms on the shoulders: weigh the reshaped body anew by Blender's bone heat."""
    fig.body.vertex_groups.clear()
    for mod in list(fig.body.modifiers):
        if mod.type == 'ARMATURE':
            fig.body.modifiers.remove(mod)
    bpy.ops.object.select_all(action='DESELECT')
    fig.body.select_set(True)
    fig.rig.select_set(True)
    bpy.context.view_layer.objects.active = fig.rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    # Bone heat leaves points of the thin overlapping shells (the petal cape) unweighted: they stay behind and tear.
    # Each such point takes the weights of the nearest weighted point; then all weights are smoothed and normalised.
    from mathutils.kdtree import KDTree
    verts = fig.body.data.vertices
    weighted = [v for v in verts if any(e.weight > .01 for e in v.groups)]
    tree = KDTree(len(weighted))
    for i, v in enumerate(weighted):
        tree.insert(v.co, i)
    tree.balance()
    lonely = 0
    for v in verts:
        if not any(e.weight > .01 for e in v.groups):
            _, i, _ = tree.find(v.co)
            for e in weighted[i].groups:
                fig.body.vertex_groups[e.group].add([v.index], e.weight, 'REPLACE')
            lonely += 1
    bpy.ops.object.select_all(action='DESELECT')
    fig.body.select_set(True)
    bpy.context.view_layer.objects.active = fig.body
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=.6, repeat=4)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('RESKINNED', len(fig.body.vertex_groups), 'groups,', lonely, 'points took a neighbour')


def paint_mask(fig):
    """The bone-white mask turns a pale grey that keeps its cracks in warm light; a dark lilac spot for the eyes."""
    image = fig.texture()
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = pixels[..., :3]
    pale = (rgb.mean(-1) > .62) & (rgb.max(-1) - rgb.min(-1) < .16)
    rgb[pale] = rgb[pale] * np.array([.76, .76, .8], dtype=np.float32)
    pixels[:6, :6, :3] = (.22, .12, .36)                       # the eyes' own dark lilac, in a corner nothing else uses
    image.pixels[:] = pixels.ravel()
    image.update()
    print('MASK', int(pale.sum()), 'pixels')


def add_eyes(fig, spots):
    """Two big round eyes, set into the mask and skinned to the head."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    image = fig.texture()
    corner = (2.5 / image.size[0], 2.5 / image.size[1])
    for at in spots:
        made = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=.052)
        bmesh.ops.scale(bm, vec=(.5, 1, 1.2), verts=made['verts'])
        bmesh.ops.translate(bm, vec=at + Vector((.03, 0, 0)), verts=made['verts'])
    for f in bm.faces:
        for loop in f.loops:
            loop[uv].uv = corner
    mesh = bpy.data.meshes.new('NibEyes')
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    eyes = bpy.data.objects.new('NibEyes', mesh)
    fig.scene.collection.objects.link(eyes)
    eyes.data.materials.append(fig.body.data.materials[0])
    group = eyes.vertex_groups.new(name=M + 'Head')
    group.add(range(len(mesh.vertices)), 1.0, 'REPLACE')
    count = len(fig.body.data.vertices)
    bpy.ops.object.select_all(action='DESELECT')
    eyes.select_set(True)
    fig.body.select_set(True)
    bpy.context.view_layer.objects.active = fig.body
    bpy.ops.object.join()
    mark = fig.body.data.attributes.new('_eyes', 'FLOAT', 'POINT')
    for i in range(len(fig.body.data.vertices)):
        mark.data[i].value = float(i >= count)
    print('EYES', len(fig.body.data.vertices) - count, 'points')


fig = Figure(SOURCE, 'Nib', triangles=6400, turn=False, swap_sides=True, prepare=reshape)

# Shy: a little hunched, hands together under his chin, head tipped.
SHY = dict(lean=10, neck=8, tilt=5, left=(40, -12, 50), right=(40, -12, 50), elbows=(-70, -70), curl=(20, 20), drop=.02,
           feet=((0, -.01, 0), (0, .01, 0)), knees=(-4, -4))
fig.clip('Idle', 3.6, [
    (0, SHY),
    (.3, but(SHY, tilt=-3, look=12, drop=.03)),
    (.6, but(SHY, tilt=7, look=-6, neck=12)),
], loop=True)

# Hide: down on his heels, both hands up over his face; one eye peeps between them.
DOWN = dict(lean=22, neck=26, tilt=10, look=14, left=(160, -20, 40), right=(160, -20, 40), elbows=(0, 0), wrists=(20, 20),
            curl=(10, 10), drop=.16, feet=((.02, .01, 0), (.02, -.01, 0)), toes=(26, 26), knees=(10, 10), floor=.0, guard=False)
fig.clip('Hide', 1.2, [
    (0, SHY),
    (.35, but(DOWN, drop=.18)),
    (.6, DOWN),
    (.8, but(DOWN, drop=.165, tilt=12)),
    (1, DOWN),
])

# Peek: still down, one hand lifts from his head and the face turns out round it; then back.
PEEK = but(DOWN, neck=8, look=26, tilt=14, right=(90, 10, 0), elbows=(0, -30), lean=18)
fig.clip('Peek', 2.6, [
    (0, DOWN),
    (.25, PEEK),
    (.5, but(PEEK, look=32, tilt=16)),
    (.7, PEEK),
    (1, DOWN),
])

# Wave: up on his toes, one hand up high beside his big head, waving from the wrist; small and hopeful.
WAVE = dict(lean=-4, neck=-16, tilt=-8, left=(36, -10, 44), right=(0, 100, -40), elbows=(-64, 0), curl=(20, 0), drop=.0,
            toes=(10, 10))
fig.clip('Wave', 1.8, [
    (0, WAVE),
    (.25, but(WAVE, right=(0, 104, -56), wrists=(0, -30), look=6)),
    (.5, but(WAVE, right=(0, 96, -24), wrists=(0, 30))),
    (.75, but(WAVE, right=(0, 104, -56), wrists=(0, -30), look=-4)),
], loop=True)

gait(fig, 'Run', .5, .3, .1, 28, .04, 40, .03, 8, -74, arms=(0, -6, 0), curl=(20, 20))

fig.write(OUT, 'nib', {'tall': .95})
