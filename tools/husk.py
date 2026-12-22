"""Builds public/husk.glb: the small shade of the vigil's crowd, our Tripo model with Quaternius motions.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/husk.py -- HUSK.glb UAL1.glb UAL2.glb public/husk.glb

- HUSK.glb: the rigged husk from Tripo Studio (model 01a29c82-3b65-73ae-a10d-4d84b12cdda0, Mixamo skeleton), exported as
  GLB and decoded from Meshopt first: npx @gltf-transform/cli copy husk.meshopt.glb husk.glb
- UAL1.glb, UAL2.glb: as for tools/hero.py, the free Standard files of Quaternius Universal Animation Library 1 and 2 (CC0).

The crowd is drawn as instances of one mesh whose bones the game bakes into a texture (src/view/horde.js). So the
body is small: under 1,500 triangles, 22 bones, two bones a vertex, one 256 px picture. The claws ride on the hands.
A clip's moment of impact is at STRIKE of its length: the game plays the part before it over the warning.
"""
import json
import math
import struct
import subprocess
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

HUSK, UAL1, UAL2, OUT = sys.argv[sys.argv.index('--') + 1:][:4]
TRIANGLES, PICTURE = 1450, 256

# role: (library, clip, first frame, last frame or None)
ROLES = {
    'Idle': ('ual2', 'Zombie_Idle_Loop', 0, None),
    'Walk': ('ual2', 'Zombie_Walk_Fwd_Loop', 0, None),
    'Strike': ('ual2', 'Zombie_Scratch', 0, None),
    'Hit': ('ual1', 'Hit_Chest', 0, None),
    'Die': ('ual1', 'Death01', 0, None),
    'Rise': ('ual2', 'LayToIdle', 0, None),
}

M = 'mixamorig:'
BONES = {'pelvis': 'Hips', 'spine_01': 'Spine', 'spine_02': 'Spine1', 'spine_03': 'Spine2', 'neck_01': 'Neck', 'Head': 'Head'}
for s, side in (('l', 'Left'), ('r', 'Right')):
    BONES.update({
        f'clavicle_{s}': f'{side}Shoulder', f'upperarm_{s}': f'{side}Arm', f'lowerarm_{s}': f'{side}ForeArm',
        f'hand_{s}': f'{side}Hand', f'thigh_{s}': f'{side}UpLeg', f'calf_{s}': f'{side}Leg', f'foot_{s}': f'{side}Foot',
        f'ball_{s}': f'{side}ToeBase',
    })
BONES = {k: M + v for k, v in BONES.items()}
KEPT = set(BONES.values())
UPRIGHT = {'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'}
# The Quaternius mannequin looks down -Y with its left at +X; a Tripo figure looks down +X with its left at +Y.
TURN = Matrix.Rotation(math.pi / 2, 4, 'Z')


def load(path):
    before, actions = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == 'MESH' and o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    arm = next(o for o in new if o.name in bpy.data.objects and o.type == 'ARMATURE')
    return arm, [a for a in bpy.data.actions if a not in actions]


def aim(frm, to, side_from=None, side_to=None):
    """The turn that points frm along to and, if given, side_from along side_to."""
    q = frm.rotation_difference(to)
    if side_from is not None:
        s = q @ side_from
        s -= s.project(to)
        t = side_to - side_to.project(to)
        if s.length > 1e-6 and t.length > 1e-6:
            q = s.rotation_difference(t) @ q
    return q


def rest(arm, name):
    b = arm.data.bones[name]
    m = arm.matrix_world @ b.matrix_local
    return m, (arm.matrix_world @ b.tail_local) - (arm.matrix_world @ b.head_local)


def side_of(name, src):
    """A second direction that fixes a bone's roll: knees and elbows bend forward, the body faces forward."""
    forward, left = Vector((1, 0, 0)), Vector((0, 1, 0))
    short = name if src else name[len(M):]
    if short in UPRIGHT or short in {'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'} or \
            short.startswith(('foot_', 'ball_')) or short.endswith(('Foot', 'ToeBase')):
        return left
    if short.startswith(('thigh_', 'calf_', 'upperarm_', 'lowerarm_', 'clavicle_', 'hand_')) or \
            short.endswith(('UpLeg', 'Leg', 'Arm', 'ForeArm', 'Shoulder', 'Hand')):
        return forward
    return None


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
husk, own = load(HUSK)
for a in own:
    bpy.data.actions.remove(a)
if husk.animation_data:
    husk.animation_data.action = None
husk.name = 'Husk'
body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent == husk)
body.name = body.data.name = 'HuskBody'


# ---------------------------------------------------------------- fewer bones: fingers and ends go to their kept parent
def kept_parent(bone):
    while bone and bone.name not in KEPT:
        bone = bone.parent
    return bone.name if bone else M + 'Hips'


groups = {g.name: g for g in body.vertex_groups}
for name in KEPT:
    if name not in groups:
        groups[name] = body.vertex_groups.new(name=name)
moves = {g.name: kept_parent(husk.data.bones.get(g.name)) for g in body.vertex_groups if g.name not in KEPT}
for v in body.data.vertices:
    gained = {}
    for ge in v.groups:
        name = body.vertex_groups[ge.group].name
        if name in moves:
            gained[moves[name]] = gained.get(moves[name], 0) + ge.weight
    for name, weight in gained.items():
        groups[name].add([v.index], weight, 'ADD')
for name in moves:
    body.vertex_groups.remove(body.vertex_groups[name])
bpy.context.view_layer.objects.active = husk
bpy.ops.object.mode_set(mode='EDIT')
for b in list(husk.data.edit_bones):
    if b.name not in KEPT:
        husk.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- fewer triangles, two bones a vertex
bpy.context.view_layer.objects.active = body
body.select_set(True)
faces = sum(len(p.vertices) - 2 for p in body.data.polygons)
decimate = body.modifiers.new('Fewer', 'DECIMATE')
decimate.ratio = TRIANGLES / faces
decimate.use_collapse_triangulate = True
bpy.ops.object.modifier_move_to_index(modifier='Fewer', index=0)
bpy.ops.object.modifier_apply(modifier='Fewer')
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=2)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
bpy.ops.object.shade_smooth()
print('TRIANGLES', sum(len(p.vertices) - 2 for p in body.data.polygons), 'from', faces)

# ---------------------------------------------------------------- motions, moved bone by bone as in tools/hero.py
libraries = {key: load(path) for key, path in (('ual1', UAL1), ('ual2', UAL2))}
order = []


def walk(bone):
    order.append(bone.name)
    for c in bone.children:
        walk(c)


for b in husk.data.bones:
    if b.parent is None:
        walk(b)
rest_rel = {}
for name in order:
    b = husk.data.bones[name]
    rest_rel[name] = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy()
hb = husk.data.bones
leg_husk = hb[M + 'LeftUpLeg'].head_local.z - hb[M + 'LeftFoot'].head_local.z
plans = {}
for key, (src, _) in libraries.items():
    plan = {}
    for s_name, t_name in BONES.items():
        if s_name not in src.data.bones or t_name not in husk.data.bones:
            continue
        s_m, s_dir = rest(src, s_name)
        t_m, t_dir = rest(husk, t_name)
        bend = aim((TURN.to_3x3() @ s_dir).normalized(), t_dir.normalized(), side_of(s_name, True), side_of(t_name, False))
        plan[t_name] = (s_name, (TURN @ s_m).to_quaternion().inverted(), bend.inverted(), t_m.to_quaternion())
    leg = src.data.bones['thigh_l'].head_local.z - src.data.bones['foot_l'].head_local.z
    plans[key] = (plan, (TURN @ src.matrix_world @ src.data.bones['pelvis'].head_local.to_4d()).xyz, leg_husk / leg)

for pb in husk.pose.bones:
    pb.rotation_mode = 'QUATERNION'
husk.animation_data_create()


def use(key, clip):
    src, actions = libraries[key]
    source = next(a for a in actions if a.name == clip)
    src.animation_data_create()
    src.animation_data.action = source
    if hasattr(src.animation_data, 'action_slot') and source.slots:
        src.animation_data.action_slot = source.slots[0]
    return src, source


def bases(key, src, f):
    """Each husk bone's turn against its parent, and the hips' shift, at frame f of the source clip."""
    plan, pelvis_rest, scale = plans[key]
    scene.frame_set(f)
    world, out = {}, {}
    for name in order:
        parent = world.get(husk.data.bones[name].parent.name) if husk.data.bones[name].parent else Matrix.Identity(4)
        place = parent @ rest_rel[name]
        if name in plan:
            s_name, s_rest_inv, bend_inv, t_rest = plan[name]
            turn = (TURN @ src.matrix_world @ src.pose.bones[s_name].matrix).to_quaternion() @ s_rest_inv @ bend_inv @ t_rest
            head = place.translation
            if name == M + 'Hips':
                p = (TURN @ src.matrix_world @ src.pose.bones['pelvis'].head.to_4d()).xyz
                head = husk.data.bones[name].head_local + (p - pelvis_rest) * scale
            want = Matrix.LocRotScale(head, turn, Vector((1, 1, 1)))
        else:
            want = place
        world[name] = want
        out[name] = place.inverted() @ want
    return out


made = []
for role, (key, clip, first, last_frame) in ROLES.items():
    src, source = use(key, clip)
    start, end = (int(round(v)) for v in source.frame_range)
    start, end = max(start, first), end if last_frame is None else last_frame
    action = bpy.data.actions.new(role)
    husk.animation_data.action = action
    last = {}
    for f in range(start, end + 1):
        now = bases(key, src, f)
        for name in order:
            pb = husk.pose.bones[name]
            q = now[name].to_quaternion()
            if name in last:
                q.make_compatible(last[name])
            last[name] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f - start)
            if name == M + 'Hips':
                pb.location = now[name].translation
                pb.keyframe_insert('location', frame=f - start)
    made.append(action)
    print('ROLE', role, clip, end - start + 1, 'frames')

for key, (src, actions) in libraries.items():
    for child in list(src.children_recursive):
        bpy.data.objects.remove(child)
    bpy.data.objects.remove(src)
    for a in actions:
        bpy.data.actions.remove(a)
for action in made:
    action.use_fake_user = True
husk.animation_data.action = None
for pb in husk.pose.bones:
    pb.rotation_quaternion, pb.location = Quaternion(), Vector()
for image in bpy.data.images:
    if image.size[0] > PICTURE:
        image.scale(PICTURE, PICTURE)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS', export_force_sampling=True,
                          export_image_format='JPEG', export_jpeg_quality=85, export_apply=False, export_yup=True)


def keep_moving_channels(path):
    """Only the turns and the hips' place move: sampled scales and the other places equal the rest pose."""
    data = open(path, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + size])
    nodes = gltf['nodes']
    for animation in gltf['animations']:
        keep = [c for c in animation['channels'] if not (c['target']['path'] == 'scale' or
                c['target']['path'] == 'translation' and nodes[c['target']['node']]['name'] != M + 'Hips')]
        used = sorted({c['sampler'] for c in keep})
        animation['samplers'] = [animation['samplers'][i] for i in used]
        for c in keep:
            c['sampler'] = used.index(c['sampler'])
        animation['channels'] = keep
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    rest_bytes = data[20 + size:]
    out = struct.pack('<III', 0x46546C67, 2, 20 + len(text) + len(rest_bytes)) + struct.pack('<II', len(text), 0x4E4F534A) + text + rest_bytes
    open(path, 'wb').write(out)


keep_moving_channels(OUT)
for step in (['resample', '--tolerance', '0.0005'], ['quantize'], ['prune']):
    subprocess.run(f'npx --yes @gltf-transform/cli@4 {step[0]} "{OUT}" "{OUT}" ' + ' '.join(step[1:]), shell=True, check=True)
print('WROTE', OUT)
