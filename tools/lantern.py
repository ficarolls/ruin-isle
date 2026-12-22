"""Builds public/lantern.glb: Tavi's lantern with its little door, Flick's home, made here in Blender 5.1 (no Tripo).

  blender -b -P tools/lantern.py -- public/lantern.glb

The file is 1 tall (its height in the game is in the scene's extras `lantern.tall`), its door looks down +X like the
cast. Nodes, for src/view:
- `Lantern`: the bronze body, cap, ring and base (material `Bronze`, the inside `BronzeIn`).
- `LanternDoor`: the door, its origin on the hinge at the door's left edge (seen from the front); turning it about
  its own +Z (Blender's +Z, three.js +Y) by up to 110 degrees opens it. Its pane is `LanternPane` (material `Pane`,
  which the game lights while Flick is home). The clip `DoorOpen` swings it open over .5 s.
- `LanternSeat`: an empty where Flick sits, inside, at the middle of the window.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1:][0]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30


def material(name, rgb, rough=.45, metal=.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


BRONZE = material('Bronze', (.34, .15, .05))          # linear: a warm dark bronze under the game's bright sun
PANE = material('Pane', (1.0, .78, .38), rough=.2, metal=0)
INSIDE = material('BronzeIn', (.09, .04, .015), rough=.7, metal=.3)   # the inside is dark: his light shows on it


def lathe(bm, profile, n=28, ribs=0, rib=0.0):
    """A body of revolution about Z from [(radius, z)], with `ribs` soft vertical ribs of depth `rib`."""
    rows = []
    for r, z in profile:
        row = []
        for i in range(n):
            a = 2 * math.pi * i / n
            k = 1 + (rib * max(0, math.cos(a * ribs)) ** 6 if ribs else 0)
            row.append(bm.verts.new((math.cos(a) * r * k, math.sin(a) * r * k, z)))
        rows.append(row)
    for a_, b_ in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a_[i], a_[(i + 1) % n], b_[(i + 1) % n], b_[i]))
    if profile[0][0] > 0:
        bm.faces.new(list(reversed(rows[0])))
    if profile[-1][0] > 0:
        bm.faces.new(rows[-1])
    return rows


def obj(name, bm, mat, smooth=True, bevel=0.0):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    for p in mesh.polygons:
        p.use_smooth = smooth
    if bevel:
        mod = o.modifiers.new('Soft', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, 2, 'ANGLE'
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='Soft')
    return o


# ---------------------------------------------------------------- the body: a round barrel with a window in front
W = .315                                    # the barrel's radius at the door
bm = bmesh.new()
lathe(bm, [(0, .0), (.14, .0), (.24, .04), (.3, .13), (.322, .27), (.318, .42), (.29, .54), (.24, .6), (0, .6)], ribs=4, rib=.035)
body = obj('LanternShell', bm, BRONZE)
# An inner wall so the window does not look into an empty shell.
bm = bmesh.new()
lathe(bm, [(.25, .12), (.27, .3), (.25, .52)], ribs=0)
inner = obj('LanternInner', bm, INSIDE)
for p in inner.data.polygons:
    p.flip()
bpy.ops.object.select_all(action='DESELECT')
inner.select_set(True)
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
# The window: a box cut from the front, where the door sits.
cut = bpy.data.objects.new('Cut', bpy.data.meshes.new('Cut'))
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, vec=(.3, .32, .36), verts=bm.verts)
bmesh.ops.translate(bm, vec=(.3, 0, .33), verts=bm.verts)
bm.to_mesh(cut.data)
bm.free()
scene.collection.objects.link(cut)
mod = body.modifiers.new('Window', 'BOOLEAN')
mod.object, mod.operation, mod.solver = cut, 'DIFFERENCE', 'EXACT'
bpy.context.view_layer.objects.active = body
bpy.ops.object.modifier_apply(modifier='Window')
bpy.data.objects.remove(cut)
# Cap, knob and ring on top; bands round the middle; a rounded foot.
bm = bmesh.new()
lathe(bm, [(.27, .56), (.33, .6), (.335, .64), (.29, .7), (.2, .75), (.11, .78), (0, .79)])
cap = obj('LanternCap', bm, BRONZE)
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=.07, radius2=.06, depth=.07)
bmesh.ops.translate(bm, vec=(0, 0, .82), verts=bm.verts)
knob = obj('LanternKnob', bm, BRONZE, bevel=.01)
bpy.ops.mesh.primitive_torus_add(major_radius=.11, minor_radius=.036, major_segments=28, minor_segments=12,
                                 location=(0, 0, .95), rotation=(math.pi / 2, 0, 0))
torus = bpy.context.active_object
torus.data.materials.append(BRONZE)
for p in torus.data.polygons:
    p.use_smooth = True
for z, r in ((.13, .3), (.53, .3)):
    bm = bmesh.new()
    lathe(bm, [(r, z - .025), (r + .022, z - .015), (r + .022, z + .015), (r, z + .025)])
    band = obj(f'LanternBand{z}', bm, BRONZE)
# Join all bronze into one mesh.
parts = [o for o in scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = body.data.name = 'Lantern'

# ---------------------------------------------------------------- the door, hinged at its left edge
DOOR_W, DOOR_H, DOOR_Z = .32, .36, .33
bm = bmesh.new()
for lo, hi in (((-.0, -DOOR_W / 2, -DOOR_H / 2), (.03, DOOR_W / 2, -DOOR_H / 2 + .045)),
               ((-.0, -DOOR_W / 2, DOOR_H / 2 - .045), (.03, DOOR_W / 2, DOOR_H / 2)),
               ((-.0, -DOOR_W / 2, -DOOR_H / 2), (.03, -DOOR_W / 2 + .045, DOOR_H / 2)),
               ((-.0, DOOR_W / 2 - .045, -DOOR_H / 2), (.03, DOOR_W / 2, DOOR_H / 2))):
    made = bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=[h - l for h, l in zip(hi, lo)], verts=made['verts'])
    bmesh.ops.translate(bm, vec=[(h + l) / 2 for h, l in zip(hi, lo)], verts=made['verts'])
for side in (-1, 1):                                   # hinge knuckles
    made = bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=.018, radius2=.018, depth=.06)
    bmesh.ops.translate(bm, vec=(.015, -DOOR_W / 2 - .01, side * DOOR_H * .3), verts=made['verts'])
made = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=.022)   # a little knob to pull
bmesh.ops.translate(bm, vec=(.04, DOOR_W / 2 - .07, 0), verts=made['verts'])
door = obj('LanternDoor', bm, BRONZE, smooth=False, bevel=.012)
bm = bmesh.new()
made = bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, vec=(.008, DOOR_W - .08, DOOR_H - .08), verts=made['verts'])
bmesh.ops.translate(bm, vec=(.012, 0, 0), verts=made['verts'])
pane = obj('LanternPane', bm, PANE, smooth=False)
pane.parent = door
# Origin on the hinge: the door's left edge as seen from the front (its -Y side), at the barrel's skin.
hinge = Vector((W - .005, -DOOR_W / 2 - .01, DOOR_Z))
door.location = hinge + Vector((0, DOOR_W / 2 + .01, 0))
for v in door.data.vertices:
    v.co += Vector((0, DOOR_W / 2 + .01, 0))
for v in pane.data.vertices:
    v.co += Vector((0, DOOR_W / 2 + .01, 0))
door.location = hinge
seat = bpy.data.objects.new('LanternSeat', None)
seat.location = (.13, 0, DOOR_Z - .17)                 # in the doorway: he leans out of it
scene.collection.objects.link(seat)
seat.parent = body

# ---------------------------------------------------------------- open the door: one clip
door.animation_data_create()
door.animation_data.action = bpy.data.actions.new('DoorOpen')
door.rotation_mode = 'XYZ'
for frame, deg in ((0, 0), (9, 120), (12, 106), (15, 110)):
    door.rotation_euler = (0, 0, math.radians(-deg))
    door.keyframe_insert('rotation_euler', frame=frame)
door.animation_data.action.use_fake_user = True
scene.frame_set(0)                                     # the file's rest: the door shut

tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == 'MESH' for p in o.data.polygons)
print('TRIANGLES', tris)
scene['lantern'] = {'tall': .28}
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS', export_yup=True,
                          export_extras=True, export_apply=True)
print('WROTE', OUT)
