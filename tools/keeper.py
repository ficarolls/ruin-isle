"""Builds public/keeper.glb: the Keeper, the old master of the prologue, with his three weapons and his motions.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/keeper.py -- KEEPER.glb UAL1.glb UAL2.glb public/keeper.glb

- KEEPER.glb: the rigged Keeper from Tripo Studio (rigged model 01a29c93-385b-76ae-9955-07b2fbb258d5, made from our own
  four views of the chosen concept, Mixamo skeleton), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy keeper.meshopt.glb keeper.glb
- UAL1.glb, UAL2.glb: the same Quaternius Universal Animation Library 1 and 2 files (CC0) as tools/hero.py takes.

What the file holds, for the game (src/view):
- One skinned body `KeeperBody` and the cape `Cape` as its own skinned mesh on the same skeleton, so the cape can be
  hidden. The cape hangs on the same five chains as the hero's: CapeFR0-4, CapeR0-4, CapeB0-4, CapeL0-4, CapeFL0-4.
- The body carries two vertex attributes the game can light by the powers left: `_HAIR` (1 on the white hair and its
  gold flames) and `_LAVA` (1 on the bare stone arms, 0 elsewhere; the cracks are where the texture is bright orange
  there, so a shader can glow `texture * smoothstep(orange) * _lava`). three.js lowercases them: `_hair`, `_lava`.
- Three weapons as nodes under the right hand bone: `KeeperSword` (its blade, the part that glows, is `KeeperBlade`),
  `KeeperSpear` (its flame tip `KeeperSpearFlame`) and `KeeperHammer` (its head `KeeperHammerHead`). Each weapon's
  origin is the grip: +Y runs along the shaft to the tip or head. The game shows one at a time.
- The scene's extras `keeper` say, for each blow clip, which weapon it uses and where in the clip its parts fall, as
  shares of the clip's length: `hit` where the contact begins, `done` where it ends, `end` where the recovery ends
  (the rest of the clip only settles back to the stance). The game bends a clip so that its hit..done falls on the
  rule's active ticks, as src/view/hero.js does for the hero's strikes. PlungeRise has no contact (all three are 1):
  it raises the hammer and holds it while he hangs and falls; PlungeLand's contact is its first frames. `height` is
  the Keeper's height in metres: the model is 1 tall.

The ordinary motions (stand, run, roll, jump, hit, fall) are Quaternius clips moved onto the skeleton the way
tools/hero.py moves them. The blows are posed here on top of a source frame: the body turns, leans and drops, the
feet stay planted by two-bone IK, the hands reach their marks by IK, the weapon is aimed by the wrist, and for the
two-handed weapons the left hand takes the shaft.
"""
import json
import math
import os
import struct
import subprocess
import sys

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

KEEPER, UAL1, UAL2, OUT = sys.argv[sys.argv.index("--") + 1:][:4]
HEIGHT = 2.2
FPS = 30

# role: (library, clip, frames to keep as [start, end) or None for all); the same roles as the hero's where they match.
ROLES = {
    'Idle': ('ual1', 'Idle_Loop', None),
    'Run': ('ual1', 'Sprint_Loop', None),
    'Dash': ('ual1', 'Roll', None),
    'JumpStart': ('ual1', 'Jump_Start', None),
    'JumpIdle': ('ual1', 'Jump_Loop', None),
    'JumpLand': ('ual1', 'Jump_Land', None),
    'Hit': ('ual1', 'Hit_Chest', None),
    'Down': ('ual1', 'Death01', None),
    # Hurt by the crowd's blows (design decision 17): a light or medium blow staggers him (Hit, the game plays it
    # quick or slow while the rules throw him back), a heavy one throws him onto his back (Knockback) and he gets up (GetUp).
    'Knockback': ('ual2', 'Hit_Knockback', None),
    'GetUp': ('ual2', 'LayToIdle', None),
}
CARRY = {
    'Idle': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .6, 'RightArm': .6, 'RightForeArm': .6, 'RightHand': .6}),
    'Run': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .8, 'RightArm': .8, 'RightForeArm': .8, 'RightHand': .8}),
    'Dash': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .7, 'RightArm': .7, 'RightForeArm': .7, 'RightHand': .7}),
    # In the jump the sword arm would swing the blade back into the cape: it stays near the stance.
    'JumpStart': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .9, 'RightArm': .9, 'RightForeArm': .9, 'RightHand': .9}),
    'JumpIdle': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .6, 'RightArm': .6, 'RightForeArm': .6, 'RightHand': .6}),
    'JumpLand': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .6, 'RightArm': .6, 'RightForeArm': .6, 'RightHand': .6}),
    # Getting up he pushes off with the free hand; the sword arm stays out of the cape he lies on.
    'GetUp': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .8, 'RightArm': .8, 'RightForeArm': .8, 'RightHand': .8}),
}
# Which way the blade points, in the Keeper's frame: ahead, left, up. In the roll out to the right and a little back;
# in the jump out to the right, clear of the legs; when he falls, out to his right, away from the cape he falls on.
AIM = {'Dash': (-.5, -1, .1), 'JumpStart': (.7, -1, .05), 'JumpIdle': (.7, -1, .05), 'JumpLand': (.7, -1, 0), 'Down': (.3, -1, .2), 'Knockback': (.3, -1, .2), 'GetUp': (.3, -1, .2)}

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
TURN = Matrix.Rotation(math.pi / 2, 4, 'Z')


# ---------------------------------------------------------------- loading and the retarget (as tools/hero.py)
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


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
keeper, keeper_actions = load(KEEPER)
for a in keeper_actions:
    bpy.data.actions.remove(a)
if keeper.animation_data:
    keeper.animation_data.action = None
body = next(o for o in keeper.children if o.type == 'MESH')
body.name = body.data.name = 'KeeperBody'
kb = keeper.data.bones
# The figure stands on z = 0, looks down +X with its left at +Y and is 1 tall, as the hero is.
low, high = (min(((body.matrix_world @ v.co).z for v in body.data.vertices)), max((body.matrix_world @ v.co).z for v in body.data.vertices))
print('KEEPER height', round(high - low, 4), 'bones', len(kb), 'triangles', sum(len(p.vertices) - 2 for p in body.data.polygons))
bone_at = lambda name: kb[M + name].head_local
SHOULDER_Z = bone_at('RightArm').z


# ---------------------------------------------------------------- the cape: own bones, own mesh
CHAINS = {'FR': 296.0, 'R': 240.0, 'B': 180.0, 'L': 120.0, 'FL': 64.0}   # degrees round the Keeper: 0 ahead, 90 to his left


def cape_bones():
    """Five chains of four bones (and a fifth at the hem) hang down the cape, as on the hero; then the cape is cut
    from the body and becomes its own mesh. The cape is the red of the texture; the hood and the piece over the
    shoulders stay on the chest and keep its weights, the rest swings."""
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    pixels = image.pixels[:]
    to_arm = keeper.matrix_world.inverted() @ body.matrix_world
    groups = [g.name for g in body.vertex_groups]
    chain_group = {f'Cape{s}{i}': body.vertex_groups.new(name=f'Cape{s}{i}').index for s in CHAINS for i in range(4)}

    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.verts.ensure_lookup_table()
    layer, deform = bm.loops.layers.uv.active, bm.verts.layers.deform.active
    at = {v: to_arm @ v.co for v in bm.verts}

    def texel(u, v):
        k = (min(h - 1, int(v % 1 * h)) * w + min(w - 1, int(u % 1 * w))) * 4
        return pixels[k:k + 3]
    def color(v):
        found = [texel(*l[layer].uv) for l in v.link_loops]
        return [sum(c[i] for c in found) / len(found) for i in range(3)]
    colors = {v: color(v) for v in bm.verts}
    red = lambda c: c[0] > .4 and c[0] > c[1] * 3.2 and c[0] > c[2] * 3.0
    gold = lambda c: c[0] > .5 and c[1] > c[0] * .45 and c[2] < c[1] * .6
    arms = {i for i, n in enumerate(groups) if n.endswith(('Arm', 'ForeArm')) or 'Hand' in n}
    on_arm = lambda v: sum(x for g, x in v[deform].items() if g in arms)

    hem_z = min(at[v].z for v in at if red(colors[v]) and at[v].z > .12)
    top = SHOULDER_Z + .02
    # Red, and the gold zigzag that runs through the red near the hem; never the arms.
    cape = {v for v in at if hem_z - .01 < at[v].z < top + .08 and on_arm(v) < .5 and (red(colors[v]) or gold(colors[v]) and at[v].z < SHOULDER_Z * .55)}
    # Specks of one kind inside the other go to what surrounds them.
    for kind in (True, False):
        left = {v for v in at if (v in cape) == kind}
        while left:
            stack, part = [left.pop()], set()
            while stack:
                v = stack.pop()
                part.add(v)
                for e in v.link_edges:
                    o = e.other_vert(v)
                    if o in left:
                        left.discard(o)
                        stack.append(o)
            if len(part) < 120:
                cape = cape - part if kind else cape | part
    # The hinge: where the cloth leaves the shoulders. Above it the cape is the chest's.
    turn_of = lambda p: math.degrees(math.atan2(p.y, p.x)) % 360
    hinge = SHOULDER_Z - .03
    free = {v: smooth(hinge, hinge - .07, at[v].z) for v in cape}
    for _ in range(6):
        free = {v: (x + sum(free[o] for o in ring) / len(ring)) / 2 if (ring := [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in free]) else x
                for v, x in free.items()}
        free = {v: 0.0 if at[v].z > hinge + .02 else x for v, x in free.items()}

    def between(angle):
        row = sorted(CHAINS.items(), key=lambda c: c[1])
        for (s, a), (t, b) in zip(row, row[1:]):
            if a <= angle <= b:
                return s, t, smooth(0, 1, (angle - a) / (b - a))
        side = row[0][0] if angle < row[0][1] or angle > 330 else row[-1][0]
        return side, side, 0.0

    hanging = [(turn_of(at[v]), at[v]) for v in cape if free[v] > .6]
    print('CAPE shoulder', round(SHOULDER_Z, 3), 'hem', round(hem_z, 3), 'cape', len(cape), 'hanging', len(hanging),
          'angles', sorted({int(a // 20 * 20) for a, _ in hanging}))
    # The front edges lie where the cloth ends round the arms; the corners halfway to the back.
    spread = sorted(a for a, _ in hanging if 20 < a < 340)
    fl, fr = spread[len(spread) * 3 // 100] + 7, spread[len(spread) * 97 // 100] - 7
    CHAINS.update({'FL': fl, 'L': (fl + 180) / 2, 'B': 180.0, 'R': (fr + 180) / 2, 'FR': fr})
    print('CAPE chains at', {k: round(v) for k, v in CHAINS.items()})
    joints = {}
    for side, angle in CHAINS.items():
        mine = [p for a, p in hanging if abs((a - angle + 180) % 360 - 180) < 14]
        bottom = min(p.z for p in mine) + .012
        joints[side] = []
        for i in range(5):
            z = hinge + (bottom - hinge) * i / 4
            band = [p for p in mine if abs(p.z - min(z, hinge - .03)) < .03]
            if len(band) < 5:
                band = sorted(mine, key=lambda p: abs(p.z - z))[:20]
            p = sum(band, Vector()) / len(band)
            joints[side].append(Vector((p.x, p.y, z)))
        print('CAPE', side, len(mine), 'vertices, hem at', round(bottom, 3), [tuple(round(x, 3) for x in p) for p in joints[side]])

    # The hood and the cloth over the shoulders would follow the arms up and tear when they rise high (the Dawn, the
    # hammer): their share of the arms goes to the chest instead.
    chest = groups.index(M + 'Spine2')
    dark_red = lambda c: c[0] > .25 and c[0] > c[1] * 2.6 and c[0] > c[2] * 2.4      # the cloth in its own shade too
    over = {v for v in at if dark_red(colors[v]) and at[v].z > hem_z}
    print('CAPE over the shoulders', len(over), 'vertices freed from the arms')
    for v in cape | over:
        moved = {g: x for g, x in v[deform].items() if g in arms}
        if not moved:
            continue
        for g, x in moved.items():
            del v[deform][g]
            v[deform][chest] = v[deform].get(chest, 0) + x
    for v in cape:
        blend = free[v]
        if blend < .01:
            continue
        s, t, k = between(turn_of(at[v]))
        mine = {}
        for side, share in ((s, 1 - k), (t, k)):
            top_z, hem = joints[side][0].z, joints[side][4].z
            down = max(0.0, min(3.999, (top_z - at[v].z) / (top_z - hem) * 4))
            i, f = int(down), down - int(down)
            low_, f = (i, f - .5) if f > .5 else (i - 1, f + .5)
            for j, x in ((low_, 1 - f), (low_ + 1, f)):
                name = f'Cape{side}{max(0, min(3, j))}'
                mine[chain_group[name]] = mine.get(chain_group[name], 0) + share * x
        old = dict(v[deform].items())
        total = sum(old.values()) or 1
        mixed = {g: x / total * (1 - blend) for g, x in old.items()}
        for g, x in mine.items():
            mixed[g] = mixed.get(g, 0) + x * blend
        keep = sorted(mixed.items(), key=lambda p: -p[1])[:4]
        total = sum(x for _, x in keep)
        v[deform].clear()
        for g, x in keep:
            if x > 0:
                v[deform][g] = x / total

    # Cut the swinging cape from the body; close both sides of the cut.
    joins = [f for f in bm.faces if any(v in cape for v in f.verts) and not all(v in cape for v in f.verts)
             and any(free.get(v, 0) > .03 for v in f.verts)]
    bmesh.ops.delete(bm, geom=joins, context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    cape &= set(bm.verts)
    lips = [e for e in bm.edges if e.is_boundary]
    # The body's lip of the cut is closed across the back below; where the lip runs by the armpits it would follow the
    # arms and drag that closing out into sheets when they rise: the lip and the ring by it hold to the chest instead.
    lip = {v for e in lips for v in e.verts if v not in cape}
    ring1 = {e.other_vert(v) for v in lip for e in v.link_edges} - lip - cape
    for vs, share in ((lip, 1.0), (ring1, .6)):
        for v in vs:
            moved = {g: x * share for g, x in v[deform].items() if g in arms}
            for g, x in moved.items():
                v[deform][g] -= x
                v[deform][chest] = v[deform].get(chest, 0) + x
    for kind in (True, False):
        edges = [e for e in lips if (e.verts[0] in cape) == kind and (e.verts[1] in cape) == kind]
        if edges:
            before = set(bm.faces)
            bmesh.ops.holes_fill(bm, edges=edges, sides=0)
            fresh = [f for f in bm.faces if f not in before]
            for f in fresh:
                f.smooth = True
                edge = next((l.link_loop_radial_next for l in f.loops if l.link_loop_radial_next.face not in fresh), None)
                for c in f.loops:
                    if edge:
                        c[layer].uv = edge[layer].uv
            bmesh.ops.triangulate(bm, faces=fresh)
    # The pieces: what is mostly swinging cape becomes the cape; shreds go.
    left, pieces = set(bm.verts), []
    while left:
        stack, part = [left.pop()], set()
        while stack:
            v = stack.pop()
            part.add(v)
            for e in v.link_edges:
                o = e.other_vert(v)
                if o in left:
                    left.discard(o)
                    stack.append(o)
        pieces.append(part)
    swinging = set()
    for part in pieces:
        share = sum(free.get(v, 0) > .03 for v in part) / len(part)
        print('PIECE', len(part), 'swinging share', round(share, 2))
        if len(part) < 40:
            bmesh.ops.delete(bm, geom=list(part), context='VERTS')
        elif share > .5:
            swinging |= part
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    flag = bm.faces.layers.int.new('cape')
    for f in bm.faces:
        f[flag] = all(v in swinging for v in f.verts)
    print('CAPE open edges left', sum(e.is_boundary for e in bm.edges))
    bm.to_mesh(body.data)
    bm.free()

    bpy.context.view_layer.objects.active = keeper
    bpy.ops.object.mode_set(mode='EDIT')
    edit = keeper.data.edit_bones
    for side, points in joints.items():
        parent = edit[M + 'Spine2']
        for i in range(5):
            b = edit.new(f'Cape{side}{i}')
            b.head = points[i]
            b.tail = points[i + 1] if i < 4 else points[4] + (points[4] - points[3]) * .3
            b.parent = parent
            b.use_connect = i > 0
            parent = b
    bpy.ops.object.mode_set(mode='OBJECT')
    return colors_of_body()


def colors_of_body():
    """The texture's colour at every vertex of the body mesh, by vertex index."""
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    pixels = image.pixels[:]
    uv = body.data.uv_layers.active.data
    sums = [[0.0, 0.0, 0.0, 0] for _ in body.data.vertices]
    for loop in body.data.loops:
        u, v = uv[loop.index].uv
        k = (min(h - 1, int(v % 1 * h)) * w + min(w - 1, int(u % 1 * w))) * 4
        s = sums[loop.vertex_index]
        s[0] += pixels[k]; s[1] += pixels[k + 1]; s[2] += pixels[k + 2]; s[3] += 1
    return [(a / max(n, 1), b / max(n, 1), c / max(n, 1)) for a, b, c, n in sums]


def glow_attributes(colors):
    """_hair: the white hair and its flames, on the head above the brow. _lava: the bare stone arms below the sleeves."""
    groups = {g.index: g.name for g in body.vertex_groups}
    head_z = bone_at('Head').z
    brow = head_z + (high - head_z) * .38
    hair = body.data.attributes.new('_hair', 'FLOAT', 'POINT')
    lava = body.data.attributes.new('_lava', 'FLOAT', 'POINT')
    for v in body.data.vertices:
        r, g, b = colors[v.index]
        p = body.matrix_world @ v.co
        weights = {groups[e.group]: e.weight for e in v.groups}
        on_head = sum(x for n, x in weights.items() if n.endswith(('Head', 'Neck')))
        pale = r > .55 and g > .5 and b > .4 and abs(r - b) < .25           # white hair
        flame = r > .7 and g > .45 and b < .45                              # gold flame tips
        hair.data[v.index].value = float(on_head > .5 and p.z > brow and (pale or flame))
        on_arm = sum(x for n, x in weights.items() if n.endswith(('ForeArm', 'Hand')) or n.endswith('Arm') and 'Fore' not in n)
        skin = r > g * 1.25 and r < .75 and not (r > .45 and g < .2 and b < .2 and r > b * 2.5 and r > .6)   # brown stone, not cape red
        lava.data[v.index].value = float(on_arm > .6 and (skin or r > .7 and g > .35))
    print('GLOW hair', sum(d.value for d in hair.data), 'lava', sum(d.value for d in lava.data), 'of', len(body.data.vertices))


def split_cape():
    """The cape's faces leave the body as their own mesh, `Cape`, skinned to the same skeleton."""
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    flag = body.data.attributes['cape'].data
    for p in body.data.polygons:
        p.select = bool(flag[p.index].value)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    cape = next(o for o in keeper.children if o.type == 'MESH' and o != body)
    cape.name = cape.data.name = 'Cape'
    for o in (body, cape):
        o.data.attributes.remove(o.data.attributes['cape'])
    for name in ('_hair', '_lava'):
        cape.data.attributes.remove(cape.data.attributes[name])
    print('SPLIT body', len(body.data.polygons), 'cape', len(cape.data.polygons))
    return cape


colors = cape_bones()
glow_attributes(colors)
cape_mesh = split_cape()


# ---------------------------------------------------------------- weapons
def material(name, color, glow=0.0, rough=.7, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if glow:
        p.inputs['Emission Color'].default_value = (*color, 1)
        p.inputs['Emission Strength'].default_value = glow
    return m


GOLD = material('KeeperGold', (.86, .55, .16), rough=.4, metal=.6)
WOOD = material('KeeperWood', (.24, .13, .07))
STEEL = material('KeeperSteel', (1.0, .78, .36), glow=1.0, rough=.3)
STONE = material('KeeperStone', (.42, .40, .38), rough=.9)
FLAME = material('KeeperFlame', (1.0, .52, .12), glow=2.0)
CRACK = material('KeeperCrack', (1.0, .45, .08), glow=2.0)


def part(name, mats, build):
    """A mesh made by build(bm, mat_index_of) in the weapon's frame: +Y along the shaft, +X where the knuckles face."""
    mesh = bpy.data.meshes.new(name)
    for m in mats:
        mesh.materials.append(m)
    bm = bmesh.new()
    build(bm)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = False
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    return o


def ring(bm, y, r, n=8, scale=(1, 1)):
    return [bm.verts.new((math.cos(a) * r * scale[0], y, math.sin(a) * r * scale[1])) for a in (i * 2 * math.pi / n for i in range(n))]


def tube(bm, rows, n=8, mat=0, cap=True):
    """rows: [(y, radius)] from bottom to top, a closed tube."""
    loops = [ring(bm, y, r, n) for y, r in rows]
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
            f.material_index = mat
    if cap:
        for lp, flip in ((loops[0], True), (loops[-1], False)):
            f = bm.faces.new(lp[::-1] if flip else lp)
            f.material_index = mat
    return loops


def box(bm, lo, hi, mat=0):
    r = bmesh.ops.create_cube(bm, size=1)
    for v in r['verts']:
        v.co = Vector([lo[i] + (hi[i] - lo[i]) * (v.co[i] + .5) for i in range(3)])
    for f in {f for v in r['verts'] for f in v.link_faces}:
        f.material_index = mat


def blade_shape(bm, y0, length, width, thick, mat=0, tip=.22):
    """A flat diamond-section blade from y0 up, its point the last share tip of its length."""
    rows = [(y0, width), (y0 + length * (1 - tip), width * .92), (y0 + length, 0)]
    loops = []
    for y, wd in rows:
        loops.append([bm.verts.new((wd / 2, y, 0)), bm.verts.new((0, y, thick / 2)), bm.verts.new((-wd / 2, y, 0)), bm.verts.new((0, y, -thick / 2))])
    for a, b in zip(loops, loops[1:]):
        for i in range(4):
            f = bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
            f.material_index = mat
    f = bm.faces.new(loops[0][::-1])
    f.material_index = mat
    bmesh.ops.remove_doubles(bm, verts=loops[-1], dist=1e-6)


def make_sword():
    hilt = part('KeeperSword', [GOLD, WOOD], lambda bm: (
        tube(bm, [(-.055, .014), (.045, .013)], mat=1),
        box(bm, (-.012, .045, -.06), (.012, .065, .06), mat=0),              # guard across, the edges lie along X
        tube(bm, [(-.085, .0), (-.078, .02), (-.062, .02), (-.055, .0)], cap=False)))
    blade = part('KeeperBlade', [STEEL], lambda bm: blade_shape(bm, .065, .40, .016, .05))
    # The edge runs where the knuckles face, so the cut leads with them: the blade's width lies along X.
    for v in blade.data.vertices:
        v.co.x, v.co.z = v.co.z * 1.0, v.co.x
    blade.data.update()
    blade.parent = hilt
    return hilt


def make_spear():
    def build(bm):
        tube(bm, [(-.24, .010), (.68, .010)], n=6, mat=0)
        for y in (-.22, .0, .64):
            tube(bm, [(y - .012, .013), (y + .012, .013)], n=6, mat=1)
    shaft = part('KeeperSpear', [WOOD, GOLD], build)
    flame = part('KeeperSpearFlame', [FLAME], lambda bm: blade_shape(bm, .67, .16, .07, .022, tip=.55))
    flame.parent = shaft
    return shaft


def make_hammer():
    def build(bm):
        tube(bm, [(-.22, .013), (.22, .013)], n=6, mat=0)
        tube(bm, [(-.24, .0), (-.23, .02), (-.20, .02)], n=6, mat=1)
        for y in (-.17, -.06):
            tube(bm, [(y - .01, .016), (y + .01, .016)], n=6, mat=1)
    shaft = part('KeeperHammer', [WOOD, GOLD], build)
    def head(bm):
        box(bm, (-.085, .215, -.048), (.085, .315, .048), mat=0)            # the long axis along X: it strikes with a face
        for x in (-.09, .07):
            box(bm, (x, .21, -.052), (x + .02, .32, .052), mat=1)
        box(bm, (-.05, .225, .048), (.03, .232, .051), mat=2)               # cracks on both broad sides
        box(bm, (-.02, .29, -.051), (.05, .297, -.048), mat=2)
    stone = part('KeeperHammerHead', [STONE, GOLD, CRACK], head)
    stone.parent = shaft
    return shaft


def grip_frame():
    """The grip in the right hand at rest, as src/view/hero.js finds it: X where the knuckles face, Y from the little
    finger to the first (along the shaft), Z toward the palm."""
    hand = kb[M + 'RightHand'].head_local
    at = lambda name: kb[M + f'RightHand{name}1'].head_local - hand
    up = (at('Index') - at('Pinky')).normalized()
    knuckles = (at('Index') + at('Pinky')) / 2
    fingers = knuckles.normalized()
    side = fingers.cross(up).normalized()
    if side.dot(at('Thumb')) < 0:
        side = -side
    fingers = up.cross(side).normalized()
    m = Matrix((fingers, up, side)).transposed().to_4x4()
    m.translation = hand + knuckles * .85 + side * knuckles.length * .3
    return m


GRIP = grip_frame()
WEAPONS = {}
for make in (make_sword, make_spear, make_hammer):
    w = make()
    w.parent = keeper
    w.parent_type = 'BONE'
    w.parent_bone = M + 'RightHand'
    bpy.context.view_layer.update()
    w.matrix_world = keeper.matrix_world @ GRIP
    WEAPONS[w.name] = w
bpy.context.view_layer.update()


# ---------------------------------------------------------------- the retarget plan
libraries = {key: load(path) for key, path in (('ual1', UAL1), ('ual2', UAL2))}
order = []
def walk(bone):
    order.append(bone.name)
    for c in bone.children:
        walk(c)
for b in kb:
    if b.parent is None:
        walk(b)
rest_rel = {}
for name in order:
    b = kb[name]
    rest_rel[name] = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy()
parent_of = {name: (kb[name].parent.name if kb[name].parent else None) for name in order}

leg_keeper = bone_at('LeftUpLeg').z - bone_at('LeftFoot').z
plans = {}
for key, (src, _) in libraries.items():
    plan = {}
    for s_name, t_name in BONES.items():
        if s_name not in src.data.bones:
            continue
        s_m, s_dir = rest(src, s_name)
        t_m, t_dir = rest(keeper, t_name)
        s_rot = (TURN @ s_m).to_quaternion()
        s_dir = TURN.to_3x3() @ s_dir
        bend = aim(s_dir.normalized(), t_dir.normalized(), side_of(src, s_name, True), side_of(keeper, t_name, False))
        plan[t_name] = (s_name, s_rot.inverted(), bend.inverted(), t_m.to_quaternion())
    pelvis = src.data.bones['pelvis'].head_local
    leg = src.data.bones['thigh_l'].head_local.z - src.data.bones['foot_l'].head_local.z
    plans[key] = (plan, (TURN @ src.matrix_world @ pelvis.to_4d()).xyz, leg_keeper / leg)

keeper.rotation_mode = 'QUATERNION'
for pb in keeper.pose.bones:
    pb.rotation_mode = 'QUATERNION'
keeper.animation_data_create()


def use(key, clip):
    src, actions = libraries[key]
    source = next(a for a in actions if a.name == clip)
    src.animation_data_create()
    src.animation_data.action = source
    if hasattr(src.animation_data, 'action_slot') and source.slots:
        src.animation_data.action_slot = source.slots[0]
    return src, source


def bases(key, src, f):
    """Each bone's turn against its parent, and the hips' shift, at frame f (may be fractional) of the source clip."""
    plan, pelvis_rest, scale = plans[key]
    scene.frame_set(int(math.floor(f)), subframe=f - math.floor(f))
    world, out = {}, {}
    for name in order:
        parent = world.get(parent_of[name]) if parent_of[name] else Matrix.Identity(4)
        place = parent @ rest_rel[name]
        if name in plan:
            s_name, s_rest_inv, bend_inv, t_rest = plan[name]
            s_now = (TURN @ src.matrix_world @ src.pose.bones[s_name].matrix).to_quaternion()
            turn = s_now @ s_rest_inv @ bend_inv @ t_rest
            head = place.translation
            if name == M + 'Hips':
                p = (TURN @ src.matrix_world @ src.pose.bones['pelvis'].head.to_4d()).xyz
                head = kb[name].head_local + (p - pelvis_rest) * scale
            want = Matrix.LocRotScale(head, turn, Vector((1, 1, 1)))
        else:
            want = place
        world[name] = want
        out[name] = place.inverted() @ want
    return out


def frame_of(key, clip, f):
    src, _ = use(key, clip)
    return bases(key, src, f)


# ---------------------------------------------------------------- posing on top of a frame
def world(now, name):
    """A bone's matrix in the armature's space for the bases now."""
    chain = []
    while name:
        chain.insert(0, name)
        name = parent_of[name]
    m = Matrix.Identity(4)
    for n in chain:
        m = m @ rest_rel[n] @ now[n]
    return m


def turn_world(now, name, q, pivot=None):
    """Turns a bone by q given in the armature's space, about its own head (or a pivot, for the root)."""
    w = world(now, name)
    if pivot is None:
        r = w.to_quaternion()
        now[name] = now[name] @ (r.inverted() @ q @ r).to_matrix().to_4x4()
    else:
        moved = Matrix.Translation(pivot) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pivot) @ w
        base = (world(now, parent_of[name]) if parent_of[name] else Matrix.Identity(4)) @ rest_rel[name]
        now[name] = base.inverted() @ moved


def point(now, name, child, target):
    """Turns a bone about its head so that its child's head lies on the line to target."""
    head, tip = world(now, name).translation, world(now, child).translation
    q = (tip - head).rotation_difference(target - head)
    turn_world(now, name, q)


def reach(now, upper, lower, end, target, pole=None):
    """Two-bone IK: upper, lower, end are the bone names (hip, knee, foot or shoulder, elbow, wrist). The joint
    bends toward pole, or where it bends now."""
    s, e, w = (world(now, n).translation for n in (upper, lower, end))
    a, b = (kb[lower].head_local - kb[upper].head_local).length, (kb[end].head_local - kb[lower].head_local).length
    d = target - s
    dist = max(abs(a - b) + 1e-4, min(d.length, (a + b) * .999))
    u = d.normalized()
    hint = (pole if pole is not None else e - s)
    p = hint - hint.project(u)
    if p.length < 1e-6:
        p = Vector((0, 0, -1)) - Vector((0, 0, -1)).project(u)
    p.normalize()
    cos_a = (a * a + dist * dist - b * b) / (2 * a * dist)
    elbow = s + u * a * cos_a + p * a * math.sqrt(max(0.0, 1 - cos_a * cos_a))
    point(now, upper, lower, elbow)
    point(now, lower, end, s + u * dist)


def hold_turn(now, name, q):
    """Sets a bone's turn in the armature's space, its head staying where it is."""
    w = world(now, name)
    turn_world(now, name, q @ w.to_quaternion().inverted())


GRIP_LOCAL = (kb[M + 'RightHand'].matrix_local.inverted() @ GRIP)


def grip_now(now):
    """The grip's matrix in the armature's space."""
    return world(now, M + 'RightHand') @ GRIP_LOCAL


def aim_tool(now, way, face=None):
    """Turns the right wrist (the forearm takes most of the twist) so the weapon's +Y points along way and,
    if face is given, its +X (where the knuckles face) toward face."""
    hand, fore = M + 'RightHand', M + 'RightForeArm'
    way = Vector(way).normalized()
    g = grip_now(now).to_3x3()
    need = (g @ Vector((0, 1, 0))).rotation_difference(way)
    if face is not None:
        x = need @ (g @ Vector((1, 0, 0)))
        f = Vector(face) - Vector(face).project(way)
        x -= x.project(way)
        if f.length > 1e-6 and x.length > 1e-6:
            need = Quaternion(way, math.atan2(way.dot(x.cross(f)), x.dot(f))) @ need   # about the shaft: never a flip
    along = (world(now, hand).translation - world(now, fore).translation).normalized()
    twist = 2 * math.atan2(Vector((need.x, need.y, need.z)).dot(along), need.w)
    twist = (twist + math.pi) % (2 * math.pi) - math.pi
    turn_world(now, fore, Quaternion(along, twist * .6))
    g = grip_now(now).to_3x3()
    need = (g @ Vector((0, 1, 0))).rotation_difference(way)
    if face is not None:
        x = need @ (g @ Vector((1, 0, 0)))
        f = Vector(face) - Vector(face).project(way)
        x -= x.project(way)
        if f.length > 1e-6 and x.length > 1e-6:
            need = Quaternion(way, math.atan2(way.dot(x.cross(f)), x.dot(f))) @ need   # about the shaft: never a flip
    turn_world(now, hand, need)


def left_on(now, offset, pole=None):
    """The left hand takes the shaft offset along it from the right hand's grip, its palm round the shaft."""
    g = grip_now(now)
    axis = g.to_3x3() @ Vector((0, 1, 0))
    palm_in = g.to_3x3() @ Vector((0, 0, 1))
    target = g.translation + axis * offset
    # The wrist sits back from the shaft by the hand's own reach, on the palm's side.
    hand = M + 'LeftHand'
    knuckles = (kb[hand + 'Index1'].head_local + kb[hand + 'Pinky1'].head_local) / 2 - kb[hand].head_local
    wrist = target + palm_in * knuckles.length * .25 - (g.to_3x3() @ Vector((1, 0, 0))) * knuckles.length * .8
    reach(now, M + 'LeftArm', M + 'LeftForeArm', hand, wrist, pole)
    # Point the knuckles across the shaft, the little finger to the first along it.
    lw = world(now, hand)
    up = (world(now, hand + 'Index1').translation - world(now, hand + 'Pinky1').translation)
    q = up.rotation_difference(axis)
    turn_world(now, hand, q)
    lw = world(now, hand)
    k = ((world(now, hand + 'Index1').translation + world(now, hand + 'Pinky1').translation) / 2 - lw.translation)
    want = target - lw.translation
    k -= k.project(axis)
    want -= want.project(axis)
    if k.length > 1e-6 and want.length > 1e-6:
        turn_world(now, hand, k.rotation_difference(want))


def fingers_from(now, held, side):
    for name in held:
        if name.startswith(M + side + 'Hand') and name != M + side + 'Hand':
            now[name] = held[name].copy()


# ---------------------------------------------------------------- clips
made, TABLE = [], {}
last = {}


def write(action_name, frames):
    """frames: list of bases; keys every bone (but the cape's) on whole frames."""
    action = bpy.data.actions.new(action_name)
    keeper.animation_data.action = action
    last.clear()
    for f, now in enumerate(frames):
        for name in order:
            pb = keeper.pose.bones[name]
            basis = now[name]
            q = basis.to_quaternion()
            if name in last:
                q.make_compatible(last[name])
            last[name] = q
            pb.rotation_quaternion = q
            if not name.startswith('Cape'):
                pb.keyframe_insert('rotation_quaternion', frame=f)
            if name == M + 'Hips':
                pb.location = basis.translation
                pb.keyframe_insert('location', frame=f)
    made.append(action)
    print('CLIP', action_name, len(frames), 'frames')


GRIP_HELD = frame_of('ual1', 'Sword_Idle', 0)             # the right fist round a hilt
FIST = frame_of('ual1', 'Punch_Cross', 0)                 # both fists

for role, (key, clip, span) in ROLES.items():
    carry = None
    if role in CARRY:
        c_key, c_clip, c_frame, shares = CARRY[role]
        held = frame_of(c_key, c_clip, c_frame)
        carry = {M + k: (held[M + k].to_quaternion(), w) for k, w in shares.items()}
    src, source = use(key, clip)
    start, end = (int(round(v)) for v in source.frame_range)
    if span:
        start, end = span[0], span[1] - 1
    frames = []
    for f in range(start, end + 1):
        now = bases(key, src, f)
        for name, (stance, share) in (carry or {}).items():
            q = now[name].to_quaternion()
            q.make_compatible(stance)
            now[name] = q.slerp(stance, share).to_matrix().to_4x4()
        fingers_from(now, GRIP_HELD, 'Right')
        if role in AIM:
            aim_tool(now, AIM[role])
        frames.append(now)
    write(role, frames)


def ease(kind, t):
    if kind == 'in':
        return t * t * t
    if kind == 'out':
        return 1 - (1 - t) ** 3
    if kind == 'line':
        return t
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    if a is None or b is None:
        return b if a is None else a if t < 1 else b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a + (b - a) * t
    if isinstance(a, tuple) and isinstance(b, tuple) and len(a) == len(b) == 3:
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    return b if t > .5 else a


def arc(a, b, t):
    """Between two marks round the shoulder: on a sphere, so a swing goes round, not through the body."""
    a, b = Vector(a), Vector(b)
    if a.length < 1e-6 or b.length < 1e-6:
        return tuple(a.lerp(b, t))
    q = a.normalized().rotation_difference(b.normalized())
    return tuple((Quaternion().slerp(q, t) @ a.normalized()) * (a.length + (b.length - a.length) * t))


def blow(role, seconds, keys, base, weapon, parts):
    """keys: [(time in seconds, pose, ease into it)]. A pose says, all in the Keeper's own frame at rest (x ahead,
    y to his left, z up, he is 1 tall):
      frame: the source frame of base (lib, clip) the legs and the rest come from,
      yaw: the whole body turns about the hips (degrees, to his left), lean: the chest bends ahead, twist: the chest
      turns to his left against the hips, drop: the hips sink, the feet stay where they stand,
      hand: where the right wrist is, from the right shoulder; elbow: which way the elbow bends,
      way: where the weapon points, face: where its striking face (the knuckles) looks,
      left: a number puts the left hand on the shaft that far from the right; a mark puts its wrist there, from the
      left shoulder; None leaves the left arm to the source.
    parts: (hit, done, end) in seconds: the contact and the end of the recovery."""
    lib, clip = base
    src, _ = use(lib, clip)
    full = []
    for k in keys:
        t, p, e = k if len(k) == 3 else (*k, 'both')
        q = dict(full[-1][1]) if full else {}
        q.update(p)
        full.append((t, q, e))
    frames, n = [], round(seconds * FPS)
    for f in range(n + 1):
        t = f / FPS
        i = max(0, min(len(full) - 2, next((k - 1 for k, (tk, _, _) in enumerate(full) if tk > t), len(full) - 2)))
        (t0, a, _), (t1, b, e) = full[i], full[i + 1]
        u = ease(e, max(0.0, min(1.0, (t - t0) / (t1 - t0))))
        p = {k: (arc(a[k], b[k], u) if k in ('hand', 'lhand') and a.get(k) is not None and b.get(k) is not None else mix(a.get(k), b.get(k), u)) for k in b}
        frames.append(pose(lib, src, p))
    write(role, frames)
    hit, done, end = parts
    TABLE[role] = {'weapon': weapon, 'hit': round(hit / seconds, 3), 'done': round(done / seconds, 3), 'end': round(end / seconds, 3)}


R_SHOULDER, L_SHOULDER = bone_at('RightArm'), bone_at('LeftArm')
CHEST = M + 'Spine2'


def pose(lib, src, p):
    now = bases(lib, src, p.get('frame', 0))
    fingers_from(now, GRIP_HELD, 'Right')
    hips = M + 'Hips'
    feet = {s: (world(now, M + s + 'Foot').translation.copy(), world(now, M + s + 'Foot').to_quaternion()) for s in ('Left', 'Right')}
    pivot = world(now, hips).translation.copy()
    yaw = Quaternion((0, 0, 1), math.radians(p.get('yaw', 0)))
    turn_world(now, hips, yaw, pivot)
    w = world(now, hips)
    m = Matrix.Translation((0, 0, -p.get('drop', 0))) @ w
    base = rest_rel[hips]
    now[hips] = base.inverted() @ m
    ahead, left = yaw @ Vector((1, 0, 0)), yaw @ Vector((0, 1, 0))
    for name, share in (('Spine', .3), ('Spine1', .35), ('Spine2', .35)):
        turn_world(now, M + name, Quaternion(left, math.radians(p.get('lean', 0)) * share))
        turn_world(now, M + name, Quaternion(Vector((0, 0, 1)), math.radians(p.get('twist', 0)) * share))
        turn_world(now, M + name, Quaternion(ahead, math.radians(p.get('tilt', 0)) * share))
    if p.get('look'):
        turn_world(now, M + 'Neck', Quaternion(left, math.radians(p['look'])))
    # The feet: where they stood, turned with the body when it spins.
    spin = p.get('spin_feet', True)
    for s in ('Left', 'Right'):
        at, q = feet[s]
        if spin:
            at = pivot + yaw @ (at - pivot)
            q = yaw @ q
        reach(now, M + s + 'UpLeg', M + s + 'Leg', M + s + 'Foot', at)
        hold_turn(now, M + s + 'Foot', q)
    # The arms reach marks given from each shoulder where it is now, in the frame the body is turned and bent to here
    # (not the source stance's own turn of the chest): x ahead, y to his left, z up.
    frame3 = (Quaternion(Vector((0, 0, 1)), math.radians(p.get('twist', 0))) @ yaw @ Quaternion(Vector((0, 1, 0)), math.radians(p.get('lean', 0)))).to_matrix()
    shoulder = lambda side: world(now, M + side + 'Arm').translation
    if p.get('hand') is not None:
        target = shoulder('Right') + frame3 @ Vector(p['hand'])
        pole = frame3 @ Vector(p['elbow']) if p.get('elbow') else None
        reach(now, M + 'RightArm', M + 'RightForeArm', M + 'RightHand', target, pole)
    # The weapon's aim is given in the body's frame (turned with it, not bent with the chest): a slam ends in the ground ahead.
    body3 = yaw.to_matrix()
    if p.get('way') is not None:
        aim_tool(now, body3 @ Vector(p['way']), body3 @ Vector(p['face']) if p.get('face') else None)
    left_hand = p.get('left')
    if isinstance(left_hand, (int, float)):
        fingers_from(now, FIST, 'Left')
        left_on(now, left_hand, frame3 @ Vector(p['lelbow']) if p.get('lelbow') else None)
    elif isinstance(left_hand, tuple):
        target = shoulder('Left') + frame3 @ Vector(left_hand)
        reach(now, M + 'LeftArm', M + 'LeftForeArm', M + 'LeftHand', target, frame3 @ Vector(p['lelbow']) if p.get('lelbow') else None)
    return now


STANCE = ('ual1', 'Sword_Idle')
READY = dict(frame=0, yaw=0, lean=6, twist=0, drop=.0, hand=(.10, .02, -.20), elbow=(-.3, -1, -.4), way=(1, 0, .25), face=None, left=None)

# Slash: the sword swept flat from his right to his left, the chest turning through. 5 wind-up, 6 contact, 9 recovery.
SWORD_READY = dict(READY, way=(1, -.1, .45), face=(0, 1, 0))
blow('Slash', .62, [
    (0, SWORD_READY),
    (.12, dict(hand=(-.04, -.20, .06), elbow=(-.2, -.4, -1), way=(-.35, -1, .30), face=(1, .2, 0), twist=-38, lean=2, drop=.02), 'out'),
    (.17, dict(hand=(.27, -.02, -.02), way=(1, .15, -.04), face=(0, 1, 0), twist=0, lean=14, drop=.05), 'in'),
    (.22, dict(hand=(.14, .27, -.06), elbow=(0, -.6, -1), way=(-.25, 1, -.12), face=(-1, .2, 0), twist=36, lean=16, drop=.05), 'out'),
    (.45, dict(hand=(.13, .26, -.08), twist=32, lean=14, drop=.045), 'out'),
    (.62, SWORD_READY, 'both'),
], STANCE, 'KeeperSword', (.12, .22, .45))
# Backslash: the back of the hand leads, from his left to his right. The same ticks.
blow('Backslash', .62, [
    (0, SWORD_READY),
    (.12, dict(hand=(.10, .26, .10), elbow=(0, -.6, -1), way=(-.2, 1, .35), face=(1, -.2, 0), twist=36, lean=2, drop=.02), 'out'),
    (.17, dict(hand=(.28, -.02, .0), way=(1, -.15, -.02), face=(0, -1, 0), twist=0, lean=13, drop=.05), 'in'),
    (.22, dict(hand=(.04, -.26, -.04), elbow=(-.2, -.4, -1), way=(-.3, -1, -.08), face=(-1, -.2, 0), twist=-36, lean=15, drop=.05), 'out'),
    (.45, dict(hand=(.03, -.25, -.06), twist=-32, lean=13, drop=.045), 'out'),
    (.53, dict(hand=(.12, -.20, -.14), way=(.8, -.5, -.1), face=(0, 1, 0), twist=-15, lean=10, drop=.03), 'both'),      # round low, clear of the head
    (.62, SWORD_READY, 'both'),
], STANCE, 'KeeperSword', (.12, .22, .45))

# Whirl: the spear held out to the right, the whole body spins once round on the spot. 8 wind-up, 8 contact, 14 recovery.
SPEAR_READY = dict(READY, hand=(.08, -.06, -.22), way=(.45, .2, 1), face=(1, 0, 0))   # upright at his side, the butt clear of the cape
OUT_R = dict(hand=(.06, -.30, -.02), elbow=(0, -.2, -1), way=(.25, -1, .05), face=(1, 0, 0))
blow('Whirl', 1.05, [
    (0, SPEAR_READY, 'both'),
    (.13, dict(OUT_R, yaw=32, lean=10, twist=30, drop=.03, left=(.05, .26, -.05), lelbow=(0, .2, -1)), 'out'),     # coil to the left
    (.17, dict(yaw=-40, twist=-10, drop=.04, lean=8), 'in'),                                                         # unwind: the contact
    (.22, dict(yaw=-200, twist=-20), 'line'),                                                                         # round behind
    (.27, dict(yaw=-345, twist=-14, drop=.05), 'line'),                                                               # past the front again
    (.36, dict(yaw=-368, twist=-6, drop=.05), 'out'),                                                                 # the swing runs out
    (.80, dict(yaw=-360, twist=0, drop=.03, lean=10), 'both'),                                                        # held
    (.93, dict(yaw=-360, hand=(.08, -.26, -.06), way=(.4, -.2, 1), drop=.01, lean=8), 'both'),            # upright first, then in
    (1.05, dict(SPEAR_READY, yaw=-360), 'both'),
], STANCE, 'KeeperSpear', (.133, .27, .80))

# Smash: the hammer in both hands, raised high behind the head, slammed into the ground ahead. 13, 4, 24.
blow('Smash', 1.45, [
    (0, dict(READY, way=(.6, 0, .8), hand=(.16, .05, -.18), left=-.13), 'both'),
    (.30, dict(hand=(-.02, .10, .26), elbow=(0, -1, .4), way=(-.45, 0, .85), face=(0, 0, 1), lean=-14, drop=.02, look=-8, left=-.13, lelbow=(0, 1, .3)), 'out'),
    (.40, dict(hand=(-.04, .12, .30), way=(-.6, 0, .8), lean=-18), 'both'),                                          # the held top
    (.47, dict(hand=(.38, .14, -.20), elbow=(-.2, -1, -.2), way=(.88, 0, -.48), face=(0, 0, -1), lean=30, drop=.08, look=14, left=-.13, lelbow=(-.2, 1, -.2)), 'in'),
    (.60, dict(hand=(.39, .14, -.22), lean=32, drop=.09), 'out'),                                                      # into the stone
    (1.05, dict(hand=(.36, .12, -.19), lean=27, drop=.07), 'both'),
    (1.45, dict(READY, way=(.6, 0, .8), hand=(.16, .05, -.18), left=-.13), 'both'),
], STANCE, 'KeeperHammer', (.45, .53, 1.20))

# Lunge: the spear thrust ahead in both hands while the body dashes. 5, 18, 14.
blow('Lunge', 1.0, [
    (0, dict(SPEAR_READY, left=.22)),
    (.09, dict(hand=(-.03, -.10, -.20), elbow=(-.4, -1, -.3), way=(1, .35, .12), face=(0, 0, -1), lean=0, drop=.03, twist=-25, left=.22, lelbow=(0, 1, -.5)), 'out'),
    (.17, dict(hand=(.36, .06, -.10), lean=26, drop=.08, twist=20, way=(1, 0, .02)), 'in'),
    (.47, dict(hand=(.37, .06, -.11), lean=28, drop=.09), 'line'),
    (.70, dict(hand=(.30, .04, -.14), lean=22, drop=.07), 'out'),
    (1.0, dict(SPEAR_READY, left=.22)),
], STANCE, 'KeeperSpear', (.167, .467, .70))

# Plunge: in the air the hammer goes up high in both hands (the rise, held while he hangs and falls)...
UP_HIGH = dict(hand=(.02, .10, .30), elbow=(0, -1, .4), way=(-.2, 0, 1), face=(1, 0, 0), lean=-10, left=-.13, lelbow=(0, 1, .3), look=6)
blow('PlungeRise', .5, [
    (0, dict(READY, frame=0, way=(.6, 0, .8), hand=(.16, .05, -.18), left=-.13)),
    (.17, dict(UP_HIGH, frame=0), 'out'),
    (.5, dict(UP_HIGH, frame=0, lean=-12), 'both'),
], ('ual1', 'Jump_Loop'), 'KeeperHammer', (.5, .5, .5))
# ...and on landing slams it down ahead: the contact is the first frames.
blow('PlungeLand', 1.0, [
    (0, dict(UP_HIGH, frame=0, drop=0)),
    (.06, dict(hand=(.30, .14, -.30), elbow=(-.2, -1, -.2), way=(.75, 0, -.66), face=(0, 0, -1), lean=24, drop=.03, look=14, left=-.13, lelbow=(-.2, 1, -.2), frame=2), 'in'),
    (.16, dict(lean=26, drop=.04, frame=3), 'out'),
    (.70, dict(lean=20, drop=.03, frame=6), 'both'),
    (1.0, dict(READY, way=(.6, 0, .8), hand=(.16, .05, -.18), left=-.13, frame=10), 'both'),
], ('ual1', 'Jump_Land'), 'KeeperHammer', (.033, .10, .70))

# Dawn: both arms gather up over the head, then are thrown open wide: the light. 24, 3, 30.
blow('Dawn', 1.5, [
    (0, dict(READY)),
    (.30, dict(hand=(.16, .12, -.04), elbow=(0, -1, -.6), way=(.3, 0, 1), left=(.16, -.12, -.04), lelbow=(0, 1, -.6), lean=16, drop=.05, look=12), 'both'),   # gathered at the chest, bowed
    (.40, dict(hand=(.14, .10, .10), elbow=(0, -1, -.4), left=(.14, -.10, .10), lelbow=(0, 1, -.4), lean=8, drop=.04, look=4), 'out'),
    (.45, dict(hand=(.10, -.28, .08), elbow=(0, 0, -1), way=(0, -.6, 1), left=(.10, .28, .08), lelbow=(0, 0, -1), lean=-6, drop=.04, look=-12), 'in'),   # thrown open
    (.95, dict(hand=(.09, -.29, .07), left=(.09, .29, .07), lean=-5, drop=.045, look=-10), 'line'),
    (1.5, dict(READY), 'both'),
], ('ual1', 'Idle_Loop'), None, (.40, .45, .95))


# ---------------------------------------------------------------- write
for key, (src, actions) in libraries.items():
    for child in list(src.children_recursive):
        bpy.data.objects.remove(child)
    bpy.data.objects.remove(src)
    for a in actions:
        bpy.data.actions.remove(a)
for action in made:
    action.use_fake_user = True
keeper.animation_data.action = None
for pb in keeper.pose.bones:
    pb.rotation_quaternion = Quaternion()
    pb.location = Vector()
for image in bpy.data.images:
    if image.size[0] > 1024:
        image.scale(1024, 1024)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS', export_force_sampling=True,
                          export_image_format='JPEG', export_jpeg_quality=88, export_apply=False, export_yup=True,
                          export_attributes=True)


def finish(path):
    """Only the turns and the hips' place move; the cape bones are the game's. The blow table goes in the scene's extras."""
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
    gltf['scenes'][0].setdefault('extras', {})['keeper'] = {'height': HEIGHT, 'fps': FPS, 'blows': TABLE,
                                                           'weapons': sorted(WEAPONS), 'blade': 'KeeperBlade'}
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    rest_ = data[20 + size:]
    out = struct.pack('<III', 0x46546C67, 2, 20 + len(text) + len(rest_)) + struct.pack('<II', len(text), 0x4E4F534A) + text + rest_
    open(path, 'wb').write(out)


finish(OUT)
# KEEPER_RAW=1 skips this for quick looks at the poses.
for step in [] if os.environ.get('KEEPER_RAW') else (['resample', '--tolerance', '0.0005'], ['quantize'], ['prune']):
    subprocess.run(f'npx --yes @gltf-transform/cli@4 {step[0]} "{OUT}" "{OUT}" ' + ' '.join(step[1:]), shell=True, check=True)
print('BLOWS', json.dumps(TABLE))
print('WROTE', OUT)
