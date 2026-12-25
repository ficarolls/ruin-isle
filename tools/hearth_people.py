"""The five grey people of the sleeping Hearth, for tools/hearth.py: bodies the game already owns (Orrin's, Granny
Odd's, and Tavi's from hero.glb without his cloak, smaller, for the child), each posed once with its own bones, the
pose baked into a still mesh, thinned to about 1 600 triangles (the file's 700 KB allow no more). hearth.py lays a shawl over each head and shoulders (so
no one is known by face or hair) and paints them as one grey stone.

`people()` runs before hearth.py builds the rest (each body loads into a fresh scene) and returns, for each person,
its points and triangles in its own frame (looking down +X, feet on z = 0, Blender's axes) and where its head, neck,
chest and hips are.
"""
import math
import sys
import os
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import M, Figure  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TRIANGLES = 1600

# Who, from which body, how tall, and the pose (castkit.Figure.key's words, degrees).
CAST = [
    # Warming his hands at a fire that is gone, bent over it.
    ('warmer', 'orrin', 1.82, dict(lean=16, neck=18, left=(55, -32, 26), right=(55, -32, 26), elbows=(-58, -58), wrists=(-30, -30), curl=(25, 25))),
    # An old woman, hands held low to the ashes.
    ('old', 'granny', 1.5, dict(lean=22, neck=24, left=(46, -40, 22), right=(46, -40, 22), elbows=(-34, -34), wrists=(-40, -40), curl=(20, 20), drop=.04)),
    # Turned away from the fire, arms folded under the cloth, head down.
    ('away', 'orrin', 1.7, dict(lean=6, neck=26, left=(34, -36, 72), right=(34, -36, 72), elbows=(-104, -104), curl=(40, 40))),
    # A woman with one hand at her heart, the other held out to the ashes.
    ('heart', 'granny', 1.62, dict(lean=10, neck=14, twist=-8, left=(30, -38, 74), right=(54, -36, 14), elbows=(-118, -30), curl=(30, 15))),
    # The child, on tiptoe, looking south for someone with a hand flat at its brow.
    ('child', 'hero', 1.08, dict(lean=-4, neck=-8, look=6, left=(4, -14, 0), right=(150, 14, 10), elbows=(-12, -95), wrists=(0, 20), curl=(15, 0), toes=(22, 22), feet=((0, 0, .03), (0, 0, .03)), guard=False)),
]


def bake(fig, name):
    """The posed body as a still mesh: the bones' pose applied, the cloak dropped, thinned."""
    bpy.context.scene.frame_set(0)
    bodies = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in ('Cape',) and 'Goal' not in o.name and len(o.data.vertices) > 200]
    body = max(bodies, key=lambda o: len(o.data.vertices))
    deps = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(body.evaluated_get(deps))
    still = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(still)
    still.matrix_world = body.matrix_world
    bpy.context.view_layer.objects.active = still
    mod = still.modifiers.new('Thin', 'DECIMATE')
    mod.ratio = min(1, TRIANGLES / max(1, sum(len(p.vertices) - 2 for p in mesh.polygons)))
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    co = np.array([tuple(still.matrix_world @ v.co) for v in still.data.vertices])
    tris = np.array([tuple(p.vertices) for p in still.data.polygons if len(p.vertices) == 3])
    marks = {k: np.array(tuple(fig.rig.matrix_world @ fig.pose[M + b].head)) for k, b in
             (('head', 'Head'), ('neck', 'Neck'), ('chest', 'Spine2'), ('hips', 'Hips'), ('top', 'HeadTop_End'))}
    return co, tris, marks


def people():
    out = []
    for name, source, tall, pose in CAST:
        # The models in public/ are packed with meshopt, which Blender's glTF importer does not read: HEARTH_MODELS names a
        # folder of the same files unpacked (npx @gltf-transform/cli copy public/X.glb DIR/X.glb).
        models = Path(os.environ.get('HEARTH_MODELS', ROOT / 'public'))
        fig = Figure(str(models / f'{source}.glb'), name.title(), triangles=10 ** 6)
        for o in [o for o in bpy.data.objects if o.name == 'Cape' or o.name.startswith('Cape')]:
            bpy.data.objects.remove(o)
        fig.key(0, **pose)
        co, tris, marks = bake(fig, name)
        # Feet on the ground, the height the Hearth wants.
        low, high = co[:, 2].min(), marks['top'][2]
        k = tall / (high - low)
        co = (co - [0, 0, low]) * k
        marks = {m: (p - [0, 0, low]) * k for m, p in marks.items()}
        out.append({'name': name, 'co': co, 'tris': tris, 'marks': marks, 'tall': tall})
        print('PERSON', name, len(tris), 'triangles', round(tall, 2), 'm')
    return out
