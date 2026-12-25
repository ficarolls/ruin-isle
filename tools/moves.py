"""Renders the pictures of the Moves page: one still pose of the Keeper per row of src/app/moves.js, in its order, in one strip.

Runs inside Blender 5.1, without a window (take the GPU lock first, as for every render):

  blender -b -P tools/moves.py -- public/keeper.glb public/moves-keeper.webp

- The file of the game is Meshopt-packed, which Blender cannot read: it is unpacked first with
  npx -y @gltf-transform/cli@4.5.1 copy, next to the output, and that copy is deleted after.
- POSES below says, for each row in the order of the table, the clip of keeper.glb and where in it the pose is, as a
  share between the contact's start and end from the file's extras (`keeper.blows`): the frame where the blow lands.
  The weapon shown is the clip's own (extras again); the Dawn holds none.
- Every pose is lit as the game lights him: the texture, the bronze weapons' own glow, the hair and the arm cracks
  burning. One scale for all poses, each centred in its square cell: the Keeper is the same size in every row.
- The strip is CELL pixels high and CELL times the rows wide, transparent around him, WebP. The page draws cell i at
  -i * its size (src/app/moves.js, `sprite`).
"""
import json
import math
import os
import pathlib
import struct
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
CELL = int(os.environ.get('CELL', '112'))
# Row id: (clip, share of the way from the contact's start to its end, below 0 is before the contact, in the wind-up;
# degrees he is turned about the vertical, for the spinning blows that would show his back at their contact).
POSES = [
    # keeper-weapons: one cell for each row of src/app/moves.js, in its order, each with its own weapon in hand.
    ('chain', 'Slash', .45, 0),
    ('launch', 'Launch', .6, 0),
    ('wheel', 'Wheel', .3, 180),
    ('rise', 'Rise', .5, 0),
    ('aircut', 'Air1', .5, 0),
    ('sweep', 'Sweep', .5, 180),
    ('thrusts', 'Thrust', .5, 0),
    ('throw', 'Throw', .5, 0),
    ('volley', 'Throw', -.55, 0),
    ('storm', 'Storm', .55, 0),
    ('lunge', 'Lunge', .1, 0),
    ('dive', 'DiveLand', .4, 0),
    ('whirl', 'Whirl', .5, 0),
    ('smashes', 'Smash', -.35, 0),
    ('crack', 'Crack', .5, 0),
    ('breaker', 'Breaker', -.2, 0),
    ('ram', 'Ram', .4, 0),
    ('plunge', 'PlungeLand', .3, 0),
    ('upswing', 'Upswing', .6, 0),
    ('dawn', 'Dawn', .5, 0),
]
# The camera looks at him from in front and to his right, a little from above: the weapon's line reads in every blow.
VIEW = Vector((2.3, -3.3, 1.0))
WEAPONS = ('KeeperSword', 'KeeperSpear', 'KeeperHammer')


def extras(path):
    data = open(path, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    return json.loads(data[20:20 + size])['scenes'][0]['extras']['keeper']


table = extras(SRC)['blows']
plain = str(pathlib.Path(OUT).with_suffix('.unpacked.glb'))
subprocess.run(f'npx -y @gltf-transform/cli@4.5.1 copy "{SRC}" "{plain}"', shell=True, check=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=plain)
os.remove(plain)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
sc = bpy.context.scene
standing = arm.matrix_world.copy()
sc.render.engine = 'BLENDER_EEVEE'
sc.eevee.taa_render_samples = 16
sc.render.resolution_x = sc.render.resolution_y = CELL * 2          # drawn at twice the size, then halved: smooth edges
sc.render.film_transparent = True
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes['Background']
bg.inputs[0].default_value = (.32, .30, .42, 1)                     # the dusk of the vigil
bg.inputs[1].default_value = .8
key = bpy.data.objects.new('key', bpy.data.lights.new('key', 'SUN'))
key.data.energy, key.data.color = 2.6, (1, .9, .76)
key.rotation_euler = (math.radians(55), 0, math.radians(20))
rim = bpy.data.objects.new('rim', bpy.data.lights.new('rim', 'SUN'))
rim.data.energy, rim.data.color = 3.2, (.62, .72, 1)                # a cold light from behind draws his outline
rim.rotation_euler = (math.radians(-60), 0, math.radians(200))
for light in (key, rim):
    sc.collection.objects.link(light)

# The game's shader burns the hair (`_hair`) and the arm cracks (`_lava`) where the texture is orange: so here too.
for m in bpy.data.objects['KeeperBody'].data.materials:
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    if not bsdf.inputs['Base Color'].links:
        continue
    tex = bsdf.inputs['Base Color'].links[0].from_socket
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tex, sep.inputs[0])
    orange = nt.nodes.new('ShaderNodeMath')
    orange.operation = 'SUBTRACT'
    nt.links.new(sep.outputs[0], orange.inputs[0])
    nt.links.new(sep.outputs[2], orange.inputs[1])
    ramp = nt.nodes.new('ShaderNodeMapRange')
    ramp.interpolation_type = 'SMOOTHSTEP'
    ramp.inputs[1].default_value, ramp.inputs[2].default_value = .22, .5
    nt.links.new(orange.outputs[0], ramp.inputs[0])
    total = None
    for name, k in (('_lava', 2.6), ('_hair', 1.7)):
        at = nt.nodes.new('ShaderNodeAttribute')
        at.attribute_name = name
        mul = nt.nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = k
        nt.links.new(at.outputs['Fac'], mul.inputs[0])
        if total is None:
            total = mul
        else:
            add = nt.nodes.new('ShaderNodeMath')
            nt.links.new(total.outputs[0], add.inputs[0])
            nt.links.new(mul.outputs[0], add.inputs[1])
            total = add
    glow = nt.nodes.new('ShaderNodeMath')
    glow.operation = 'MULTIPLY'
    nt.links.new(total.outputs[0], glow.inputs[0])
    nt.links.new(ramp.outputs[0], glow.inputs[1])
    nt.links.new(tex, bsdf.inputs['Emission Color'])
    nt.links.new(glow.outputs[0], bsdf.inputs['Emission Strength'])

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.type = 'ORTHO'
cam.location = Vector((0, 0, .5)) + VIEW
cam.rotation_euler = (-VIEW).to_track_quat('-Z', 'Y').to_euler()
bpy.context.view_layer.update()
view = cam.matrix_world.inverted()
home, right, up = cam.location.copy(), cam.matrix_world.to_3x3() @ Vector((1, 0, 0)), cam.matrix_world.to_3x3() @ Vector((0, 1, 0))


def hang_cape():
    """The game swings the cloak; still, it hangs down and a little back, half way from the shape it was made in."""
    back = arm.matrix_world.inverted().to_3x3() @ Vector((1, 0, 0))
    for side in ('FR', 'R', 'B', 'L', 'FL'):
        for j in range(5):
            arm.pose.bones[f'Cape{side}{j}'].rotation_quaternion = Quaternion()
        bpy.context.view_layer.update()
        for j in range(5):
            pb = arm.pose.bones[f'Cape{side}{j}']
            m = pb.matrix.copy()
            y = (m.to_3x3() @ Vector((0, 1, 0))).normalized()
            want = y.lerp((Vector((0, 0, -1)) - back * .25).normalized(), .5).normalized()
            q = y.rotation_difference(want)
            pb.matrix = Matrix.Translation(m.translation) @ q.to_matrix().to_4x4() @ Matrix.Translation(-m.translation) @ m
            bpy.context.view_layer.update()


def pose(clip, share, turn=0):
    arm.matrix_world = Matrix.Rotation(math.radians(turn), 4, 'Z') @ standing
    action = bpy.data.actions[clip]
    arm.animation_data.action = action
    if action.slots:
        arm.animation_data.action_slot = action.slots[0]
    s, e = action.frame_range
    blow = table[clip]
    at = blow['hit'] + share * (blow['done'] - blow['hit']) if share >= 0 else blow['hit'] * (1 + share)
    f = s + (e - s) * at
    sc.frame_set(int(f), subframe=f - int(f))
    for w in WEAPONS:
        for o in [bpy.data.objects[w], *bpy.data.objects[w].children_recursive]:
            o.hide_render = blow['weapon'] != w
    hang_cape()


def bounds():
    """His outline in the camera's plane: the low and high corner of every drawn vertex."""
    deps = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9, 1e9)), Vector((-1e9, -1e9))
    drawn = [bpy.data.objects['KeeperBody'], bpy.data.objects['Cape']]
    drawn += [o for w in WEAPONS for o in [bpy.data.objects[w], *bpy.data.objects[w].children_recursive] if not o.hide_render]
    for o in drawn:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(deps)
        mesh = ev.to_mesh()
        to_view = view @ ev.matrix_world
        for v in mesh.vertices:
            p = to_view @ v.co
            lo.x, lo.y, hi.x, hi.y = min(lo.x, p.x), min(lo.y, p.y), max(hi.x, p.x), max(hi.y, p.y)
        ev.to_mesh_clear()
    return lo, hi


# One scale for all: the widest pose fits its cell with a margin.
frames = []
for row, clip, share, turn in POSES:
    pose(clip, share, turn)
    lo, hi = bounds()
    frames.append((row, clip, share, turn, (lo + hi) / 2, hi - lo))
cam.data.ortho_scale = max(max(size.x, size.y) for *_, size in frames) * 1.08

strip = np.zeros((CELL, CELL * len(POSES), 4), dtype=np.float32)
shot = str(pathlib.Path(OUT).with_suffix('.cell.png'))
for i, (row, clip, share, turn, centre, size) in enumerate(frames):
    pose(clip, share, turn)
    cam.location = home + right * centre.x + up * centre.y
    sc.render.filepath = shot
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(shot)
    big = np.array(image.pixels[:], dtype=np.float32).reshape(CELL * 2, CELL * 2, 4)
    bpy.data.images.remove(image)
    # Halved with the colour weighted by its cover, so the edge does not darken into the empty pixels around it.
    big[..., :3] *= big[..., 3:]
    small = big.reshape(CELL, 2, CELL, 2, 4).mean(axis=(1, 3))
    small[..., :3] /= np.maximum(small[..., 3:], 1e-6)
    strip[:, i * CELL:(i + 1) * CELL] = small
    print('POSE', row, clip, share, f'{size.x:.2f}x{size.y:.2f}')
os.remove(shot)

out = bpy.data.images.new('moves', CELL * len(POSES), CELL, alpha=True)
out.pixels[:] = strip.ravel()
out.filepath_raw = OUT
out.file_format = 'WEBP'
# The pixels are already in the picture's colours: the save must not grade them again.
sc.view_settings.view_transform, sc.view_settings.look = 'Standard', 'None'
sc.render.image_settings.file_format = 'WEBP'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.quality = int(os.environ.get('QUALITY', '72'))
out.save_render(OUT, scene=sc)
print('WROTE', OUT, os.path.getsize(OUT), 'bytes')
