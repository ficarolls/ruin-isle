"""Builds public/hero.glb: our Tripo hero with Quaternius motions moved onto its skeleton.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/hero.py -- HERO.glb UAL1.glb UAL2.glb public/hero.glb

- HERO.glb: the rigged temple apprentice from Tripo Studio (model 01a29522-8c4d-7849-8464-e8f9a9d1ecc3,
  Mixamo skeleton), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy hero-b1-pro.meshopt.glb hero-b1-pro.glb
- UAL1.glb, UAL2.glb: Unreal-Godot/UAL1_Standard.glb and UAL2_Standard.glb from the free Standard zips of
  Quaternius Universal Animation Library 1 and 2 (CC0), https://quaternius.itch.io/universal-animation-library
  and https://quaternius.itch.io/universal-animation-library-2. The files without root motion, not *_RM.

Each game role gets one clip, named by the role. A clip is moved bone by bone: every mapped bone keeps the
turn it makes away from a shared pose. That pose is the hero's own rest pose, which the source skeleton is
first bent into by aiming each of its bones where the hero's bone points.
"""
import json
import math
import struct
import subprocess
import sys

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

HERO, UAL1, UAL2, OUT = sys.argv[sys.argv.index("--") + 1:][:4]

# role: (library, clip, frames to keep as [start, end) or None for all)
ROLES = {
    'Idle': ('ual1', 'Idle_Loop', None),
    'Run': ('ual1', 'Sprint_Loop', None),
    'Strike1': ('ual2', 'Sword_Regular_A', None),
    'Strike2': ('ual2', 'Sword_Regular_B', None),
    'Strike3': ('ual2', 'Sword_Regular_C', None),
    'Dash': ('ual1', 'Roll', None),
    'JumpStart': ('ual1', 'Jump_Start', None),
    'JumpIdle': ('ual1', 'Jump_Loop', None),
    'JumpLand': ('ual1', 'Jump_Land', None),
    'Hit': ('ual1', 'Hit_Chest', None),
    'Down': ('ual1', 'Death01', None),
    'Cheer': ('ual1', 'Dance_Loop', None),
}
# On the run the sword arm comes from the sword stance: held low, the blade forward and down, never up past the face.
# bone: share of the stance (the rest keeps the sprint's swing).
CARRY = {'Run': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .8, 'RightArm': .8, 'RightForeArm': .8, 'RightHand': .8})}

M = 'mixamorig:'
BONES = {
    'pelvis': 'Hips', 'spine_01': 'Spine', 'spine_02': 'Spine1', 'spine_03': 'Spine2', 'neck_01': 'Neck', 'Head': 'Head',
}
for s, side in (('l', 'Left'), ('r', 'Right')):
    BONES.update({
        f'clavicle_{s}': f'{side}Shoulder', f'upperarm_{s}': f'{side}Arm', f'lowerarm_{s}': f'{side}ForeArm',
        f'hand_{s}': f'{side}Hand', f'thigh_{s}': f'{side}UpLeg', f'calf_{s}': f'{side}Leg', f'foot_{s}': f'{side}Foot',
        f'ball_{s}': f'{side}ToeBase',
    })
    for finger, name in (('index', 'Index'), ('middle', 'Middle'), ('ring', 'Ring'), ('pinky', 'Pinky'), ('thumb', 'Thumb')):
        for i in (1, 2, 3):
            BONES[f'{finger}_0{i}_{s}'] = f'{side}Hand{name}{i}'
BONES = {k: M + v for k, v in BONES.items()}
UPRIGHT = {'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'}

# The Quaternius mannequin looks down -Y with its left at +X; the Tripo hero looks down +X with its left at +Y.
TURN = Matrix.Rotation(math.pi / 2, 4, 'Z')


def load(path):
    before = set(bpy.data.objects)
    actions = set(bpy.data.actions)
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


def side_of(arm, name, src):
    """A second direction that fixes a bone's roll: knees and elbows bend forward, the body faces forward,
    the palm keeps its width. Both skeletons are seen in the hero's frame: forward +X, left +Y."""
    forward, left = Vector((1, 0, 0)), Vector((0, 1, 0))
    if src:
        if name in UPRIGHT or name.startswith(('foot_', 'ball_')):
            return left
        if name.startswith(('thigh_', 'calf_', 'upperarm_', 'lowerarm_', 'clavicle_')):
            return forward
        if name.startswith('hand_'):
            bones, s = arm.data.bones, name[-1]
            return TURN.to_3x3() @ (bones[f'index_01_{s}'].head_local - bones[f'pinky_01_{s}'].head_local)
        return None
    short = name[len(M):]
    if short in {'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'} or short.endswith(('Foot', 'ToeBase')):
        return left
    if short.endswith(('UpLeg', 'Leg', 'Arm', 'ForeArm', 'Shoulder')):
        return forward
    if short.endswith('Hand'):
        bones = arm.data.bones
        return bones[f'{name}Index1'].head_local - bones[f'{name}Pinky1'].head_local
    return None


bpy.ops.wm.read_factory_settings(use_empty=True)
# Keys land on whole frames: 30 a second keeps a fast cut smooth.
bpy.context.scene.render.fps = 30
hero, hero_actions = load(HERO)
for a in hero_actions:
    bpy.data.actions.remove(a)
if hero.animation_data:
    hero.animation_data.action = None


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def cape_bones():
    """Three chains of four bones (and a fifth at the hem) hang down the cape: right side, back, left side. The game swings them.
    The cape is the red of the texture below the shoulders; above, on the shoulders and the hood, it keeps
    the body's weights and blends into the chains over a hand's width."""
    mesh = next(o for o in hero.children if o.type == 'MESH')
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    pixels = image.pixels[:]
    uv = mesh.data.uv_layers.active.data
    color = {}
    for loop in mesh.data.loops:
        if loop.vertex_index not in color:
            u, v = uv[loop.index].uv
            x, y = min(w - 1, int(u % 1 * w)), min(h - 1, int(v % 1 * h))
            k = (y * w + x) * 4
            color[loop.vertex_index] = pixels[k:k + 3]
    spine = hero.data.bones[M + 'Spine2']
    axis = Vector((spine.head_local.x, spine.head_local.y))
    top = hero.data.bones[M + 'LeftArm'].head_local.z - 0.03
    places = {}
    to_arm = hero.matrix_world.inverted() @ mesh.matrix_world
    red = lambda r, g, b: r > .5 and r > g * 2.4 and r > b * 2.4
    gold = lambda r, g, b: r > .6 and .3 < g < .8 and b < .4
    cloth = {v.index for v in mesh.data.vertices if red(*color[v.index])}
    # The gold hem stripe borders the red: take it in up to four edges away.
    links = {}
    for e in mesh.data.edges:
        a, b = e.vertices
        links.setdefault(a, []).append(b); links.setdefault(b, []).append(a)
    edge = set(cloth)
    for _ in range(4):
        edge = {n for i in edge for n in links.get(i, ()) if n not in cloth and gold(*color[n])}
        cloth |= edge
    # Close the pinholes: a vertex whose neighbours are mostly cape is cape, or it would hang behind as a string.
    for _ in range(3):
        cloth |= {i for i, ns in links.items() if i not in cloth and sum(n in cloth for n in ns) * 5 >= len(ns) * 3}
    for index in cloth:
        co = to_arm @ mesh.data.vertices[index].co
        if not .15 < co.z < top:
            continue
        flat = Vector((co.x, co.y)) - axis
        places[index] = (math.degrees(math.atan2(flat.y, flat.x)) % 360, co, flat.length)
    chains = {'R': 245.0, 'B': 180.0, 'L': 115.0}
    joints = {}
    for side, angle in chains.items():
        near = [(co, rad) for a, co, rad in places.values() if abs((a - angle + 180) % 360 - 180) < 22]
        bottom = min(co.z for co, _ in near) + .01
        joints[side] = []
        for i in range(5):
            z = top - (top - bottom) * i / 4
            band = sorted([(rad, co) for co, rad in near if abs(co.z - z) < .03], key=lambda p: -p[0])
            band = band[:max(1, len(band) // 2)]
            joints[side].append(sum((co for _, co in band), Vector()) / len(band))
        print('CAPE', side, len(near), 'vertices, hem at', round(bottom, 3))
    bpy.context.view_layer.objects.active = hero
    bpy.ops.object.mode_set(mode='EDIT')
    edit = hero.data.edit_bones
    for side, points in joints.items():
        parent = edit[M + 'Spine2']
        for i in range(5):
            bone = edit.new(f'Cape{side}{i}')
            # The last bone only marks the hem: the game aims the bone above it there.
            bone.head = points[i]
            bone.tail = points[i + 1] if i < 4 else points[4] + (points[4] - points[3]) * .3
            bone.parent = parent
            bone.use_connect = i > 0
            parent = bone
    bpy.ops.object.mode_set(mode='OBJECT')
    groups = {g.index: g.name for g in mesh.vertex_groups}
    new = {f'Cape{s}{i}': mesh.vertex_groups.new(name=f'Cape{s}{i}') for s in chains for i in range(4)}
    for index, (a, co, _) in places.items():
        v = mesh.data.vertices[index]
        blend = smooth(top, top - .10, co.z)
        mine = {}
        gap = {s: abs((a - c + 180) % 360 - 180) for s, c in chains.items()}
        spread = {s: max(0.0, 1 - d / 70) for s, d in gap.items()}
        if not any(spread.values()):
            spread[min(gap, key=gap.get)] = 1.0
        total = sum(spread.values())
        for s, weight in spread.items():
            if not weight:
                continue
            z0, z4 = joints[s][0].z, joints[s][4].z
            t = max(0.0, min(3.999, (z0 - co.z) / (z0 - z4) * 4))
            k, f = int(t), t - int(t)
            mine[f'Cape{s}{k}'] = mine.get(f'Cape{s}{k}', 0) + weight / total * (1 - f * .5)
            if k < 3:
                mine[f'Cape{s}{k + 1}'] = mine.get(f'Cape{s}{k + 1}', 0) + weight / total * f * .5
        old = {groups[g.group]: g.weight for g in v.groups if g.weight > 0}
        old_total = sum(old.values()) or 1
        mine_total = sum(mine.values()) or 1
        mixed = {n: (1 - blend) * x / old_total for n, x in old.items()}
        for n, x in mine.items():
            mixed[n] = mixed.get(n, 0) + blend * x / mine_total
        keep = dict(sorted(mixed.items(), key=lambda p: -p[1])[:4])
        total = sum(keep.values())
        for n in old:
            mesh.vertex_groups[n].remove([index])
        for n, x in keep.items():
            (new.get(n) or mesh.vertex_groups[n]).add([index], x / total, 'REPLACE')
    # The model is one surface: under the cape, faces join the cloth to the legs and the tunic.
    # They would stretch into strings when the cape swings, so they go; nobody sees under the cape.
    free = {i for i, (_, co, _) in places.items() if co.z < top - .10}
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    joins = [f for f in bm.faces if any(v.index in free for v in f.verts) and not all(v.index in cloth for v in f.verts)]
    bmesh.ops.delete(bm, geom=joins, context='FACES_ONLY')
    bm.to_mesh(mesh.data)
    bm.free()
    print('CAPE weights on', len(places), 'vertices; cut', len(joins), 'joining faces')


cape_bones()
libraries = {}
for key, path in (('ual1', UAL1), ('ual2', UAL2)):
    libraries[key] = load(path)

# The hero's own pose for every bone, parents first.
order = []
def walk(bone):
    order.append(bone.name)
    for c in bone.children:
        walk(c)
for b in hero.data.bones:
    if b.parent is None:
        walk(b)
target_of = {v: k for k, v in BONES.items()}
rest_rel = {}
for name in order:
    b = hero.data.bones[name]
    rest_rel[name] = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy()

hb = hero.data.bones
leg_hero = hb[M + 'LeftUpLeg'].head_local.z - hb[M + 'LeftFoot'].head_local.z
plans = {}
for key, (src, _) in libraries.items():
    plan = {}
    for s_name, t_name in BONES.items():
        if s_name not in src.data.bones:
            continue
        s_m, s_dir = rest(src, s_name)
        t_m, t_dir = rest(hero, t_name)
        s_rot = (TURN @ s_m).to_quaternion()
        s_dir = TURN.to_3x3() @ s_dir
        bend = aim(s_dir.normalized(), t_dir.normalized(), side_of(src, s_name, True), side_of(hero, t_name, False))
        # target world turn = source world turn now * (source rest turn)^-1 * bend^-1 * target rest turn
        plan[t_name] = (s_name, s_rot.inverted(), bend.inverted(), t_m.to_quaternion())
    pelvis = src.data.bones['pelvis'].head_local
    # The pelvis moves as far as the legs are long, so feet stay on the floor.
    leg = src.data.bones['thigh_l'].head_local.z - src.data.bones['foot_l'].head_local.z
    plans[key] = (plan, (TURN @ src.matrix_world @ pelvis.to_4d()).xyz, leg_hero / leg)

hero.rotation_mode = 'QUATERNION'
for pb in hero.pose.bones:
    pb.rotation_mode = 'QUATERNION'
hero.animation_data_create()
scene = bpy.context.scene


def use(key, clip):
    src, actions = libraries[key]
    source = next(a for a in actions if a.name == clip)
    src.animation_data_create()
    src.animation_data.action = source
    if hasattr(src.animation_data, 'action_slot') and source.slots:
        src.animation_data.action_slot = source.slots[0]
    return src, source


def bases(key, src, f):
    """Each hero bone's turn against its parent, and the hips' shift, at frame f of the source clip."""
    plan, pelvis_rest, scale = plans[key]
    scene.frame_set(f)
    world, out = {}, {}
    for name in order:
        parent = world.get(hero.data.bones[name].parent.name) if hero.data.bones[name].parent else Matrix.Identity(4)
        place = parent @ rest_rel[name]
        if name in plan:
            s_name, s_rest_inv, bend_inv, t_rest = plan[name]
            s_now = (TURN @ src.matrix_world @ src.pose.bones[s_name].matrix).to_quaternion()
            turn = s_now @ s_rest_inv @ bend_inv @ t_rest
            head = place.translation
            if name == M + 'Hips':
                p = (TURN @ src.matrix_world @ src.pose.bones['pelvis'].head.to_4d()).xyz
                head = hero.data.bones[name].head_local + (p - pelvis_rest) * scale
            want = Matrix.LocRotScale(head, turn, Vector((1, 1, 1)))
        else:
            want = place
        world[name] = want
        out[name] = place.inverted() @ want
    return out


made = []
for role, (key, clip, span) in ROLES.items():
    carry = None
    if role in CARRY:
        c_key, c_clip, c_frame, shares = CARRY[role]
        c_src, _ = use(c_key, c_clip)
        held = bases(c_key, c_src, c_frame)
        carry = {M + k: (held[M + k].to_quaternion(), w) for k, w in shares.items()}
    src, source = use(key, clip)
    start, end = (int(round(v)) for v in source.frame_range)
    if span:
        start, end = span[0], span[1] - 1
    action = bpy.data.actions.new(role)
    hero.animation_data.action = action
    last = {}
    for f in range(start, end + 1):
        now = bases(key, src, f)
        for name in order:
            pb = hero.pose.bones[name]
            basis = now[name]
            q = basis.to_quaternion()
            if carry and name in carry:
                stance, share = carry[name]
                q.make_compatible(stance)
                q = q.slerp(stance, share)
            if name in last:
                q.make_compatible(last[name])
            last[name] = q
            pb.rotation_quaternion = q
            # The game swings the cape bones itself: a clip would only hold them at rest.
            if not name.startswith('Cape'):
                pb.keyframe_insert('rotation_quaternion', frame=f - start)
            if name == M + 'Hips':
                pb.location = basis.translation
                pb.keyframe_insert('location', frame=f - start)
    made.append(action)
    print('ROLE', role, clip, end - start + 1, 'frames')

# Only the hero and its clips leave Blender.
for key, (src, actions) in libraries.items():
    for child in list(src.children_recursive):
        bpy.data.objects.remove(child)
    bpy.data.objects.remove(src)
    for a in actions:
        bpy.data.actions.remove(a)
for action in made:
    action.use_fake_user = True
hero.animation_data.action = None
for pb in hero.pose.bones:
    pb.rotation_quaternion = Quaternion()
    pb.location = Vector()

for image in bpy.data.images:
    if image.size[0] > 1024:
        image.scale(1024, 1024)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS', export_force_sampling=True,
                          export_image_format='JPEG', export_jpeg_quality=88, export_apply=False, export_yup=True)


def keep_moving_channels(path):
    """Sampling writes a turn, a place and a size for every bone of every clip. Only the turns and the hips' place
    move: the rest equal the rest pose, and the cape bones are the game's. The game would read each one."""
    data = open(path, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + size])
    nodes = gltf['nodes']
    for animation in gltf['animations']:
        keep = []
        for channel in animation['channels']:
            name, kind = nodes[channel['target']['node']]['name'], channel['target']['path']
            if name.startswith('Cape') or kind == 'scale' or kind == 'translation' and name != M + 'Hips':
                continue
            keep.append(channel)
        used = sorted({c['sampler'] for c in keep})
        animation['samplers'] = [animation['samplers'][i] for i in used]
        for c in keep:
            c['sampler'] = used.index(c['sampler'])
        animation['channels'] = keep
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    rest = data[20 + size:]
    out = struct.pack('<III', 0x46546C67, 2, 20 + len(text) + len(rest)) + struct.pack('<II', len(text), 0x4E4F534A) + text + rest
    open(path, 'wb').write(out)


keep_moving_channels(OUT)
# Fewer keys where a bone moves in a straight line, positions and turns in fewer bits; prune drops what no channel uses.
for step in (['resample', '--tolerance', '0.0005'], ['quantize'], ['prune']):
    subprocess.run(f'npx --yes @gltf-transform/cli@4 {step[0]} "{OUT}" "{OUT}" ' + ' '.join(step[1:]), shell=True, check=True)
print('WROTE', OUT)
