"""Builds public/hero.glb: our Tripo hero with Quaternius motions moved onto its skeleton.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/hero.py -- HERO.glb UAL1.glb UAL2.glb public/hero.glb
  The export runs tools/slim.py and npx -y @gltf-transform/cli@4.5.1 meshopt --level high.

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
import pathlib
import struct
import subprocess
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from finish_glb import finish_glb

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
    # The shore: Tavi wakes lying in the foam and gets up (the scene holds the clip's first frame, then plays it).
    'GetUp': ('ual2', 'LayToIdle', None),
}
# On the run the sword arm comes from the sword stance: held low, the blade forward and down, never up past the face.
# bone: share of the stance (the rest keeps the sprint's swing).
CARRY = {
    'Run': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .8, 'RightArm': .8, 'RightForeArm': .8, 'RightHand': .8}),
    # In the roll the fists come to the face; the sword arm stays at the side.
    'Dash': ('ual1', 'Sword_Idle', 0, {'RightShoulder': .7, 'RightArm': .7, 'RightForeArm': .7, 'RightHand': .7}),
}
# Which way the blade points, in the hero's frame: ahead, left, up. In the roll it is held out to the right and a little
# back, near the axis the body turns about, so it meets neither the head nor the ground.
AIM = {'Dash': (-.5, -1, .1), 'GetUp': (.3, -1, .2)}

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


CHAINS = {'FR': 296.0, 'R': 240.0, 'B': 180.0, 'L': 120.0, 'FL': 64.0}   # degrees round the hero: 0 ahead, 90 to his left
HINGE = {'FR': .600, 'R': .605, 'B': .590, 'L': .605, 'FL': .600}       # where each chain leaves the shoulders (the hero is 1 tall)


def cape_bones():
    """Five chains of four bones (and a fifth at the hem) hang down the cape: two front edges, two corners behind the
    arms, the back. The game swings them.

    The model is one closed skin: the cape's lining runs on into the tunic and the sleeves. First each vertex is told
    apart, cape or body: by its red, and where the texture is too dark to say, by its place, since the body is what the
    middle of the trunk or of a limb sees first. The cape is cut free where it swings. The body's side of the cut is
    carried up under the hood, the cape's side is closed, so nothing gapes when the cape flies.
    The piece over each shoulder lies on the arm: it keeps the arm's weights."""
    mesh = next(o for o in hero.children if o.type == 'MESH')
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    pixels = image.pixels[:]
    to_arm = hero.matrix_world.inverted() @ mesh.matrix_world
    groups = [g.name for g in mesh.vertex_groups]
    chain_group = {f'Cape{s}{i}': mesh.vertex_groups.new(name=f'Cape{s}{i}').index for s in CHAINS for i in range(4)}

    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    # Texture seams split the vertices; the colours stay on the faces' corners, so the skin can be whole here.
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
    red = lambda c: c[0] > .5 and c[0] > c[1] * 2.4 and c[0] > c[2] * 2.4
    colors = {v: color(v) for v in bm.verts}

    # --- cape or body
    skin = BVHTree.FromBMesh(bm)
    back = to_arm.inverted()
    bone = lambda name: hero.data.bones[M + name]
    middle = lambda z: Vector((.035, 0, z))
    limbs = [(bone(s + a).head_local, bone(s + b).head_local) for s in ('Left', 'Right')
             for a, b in (('Arm', 'ForeArm'), ('ForeArm', 'Hand'), ('UpLeg', 'Leg'), ('Leg', 'Foot'))]
    def near(p, a, b):
        t = max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared))
        return a + (b - a) * t
    def seen(p):
        """Nothing stands between p and the middle of the trunk or of a limb."""
        for q in [middle(p.z)] + [near(p, a, b) for a, b in limbs]:
            a, b = back @ q, back @ p
            hit = skin.ray_cast(a, (b - a).normalized())[3]
            if hit is None or hit > (b - a).length * .985:
                return True
        return False
    tunic = lambda p: p.z < .45 and ((p.x - .035) / .105) ** 2 + (p.y / .125) ** 2 < 1
    hands = {i for i, n in enumerate(groups) if 'Hand' in n}
    cape = set()
    for v, p in at.items():
        if red(colors[v]):
            if p.z > .2:
                cape.add(v)
        elif .2 < p.z < .57 and sum(x for g, x in v[deform].items() if g in hands) < .3 and not tunic(p) and not seen(p):
            cape.add(v)
    for _ in range(4):
        turn = {v for v in at if .2 < at[v].z < .57
                and sum((e.other_vert(v) in cape) != (v in cape) for e in v.link_edges) * 5 > len(v.link_edges) * 3}
        if not turn:
            break
        cape ^= turn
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
            if len(part) < 150:
                cape = cape - part if kind else cape | part

    # --- how freely each cape vertex swings: 0 on the shoulders and the hood, 1 on the hanging cloth
    arms = {i for i, n in enumerate(groups) if n.endswith(('Arm', 'ForeArm')) or 'Hand' in n}
    turn_of = lambda p: math.degrees(math.atan2(p.y, p.x - .02)) % 360
    def between(angle):
        """The two chains an angle lies between, and the share of the second."""
        row = sorted(CHAINS.items(), key=lambda c: c[1])
        for (s, a), (t, b) in zip(row, row[1:]):
            if a <= angle <= b:
                return s, t, smooth(0, 1, (angle - a) / (b - a))
        side = row[0][0] if angle < row[0][1] or angle > 330 else row[-1][0]
        return side, side, 0.0
    free = {}
    for v in cape:
        s, t, k = between(turn_of(at[v]))
        hinge = HINGE[s] * (1 - k) + HINGE[t] * k
        on_arm = sum(x for g, x in v[deform].items() if g in arms) if at[v].z > .5 else 0
        free[v] = smooth(hinge, hinge - .06, at[v].z) * (1 - smooth(.35, .75, on_arm) * smooth(.50, .54, at[v].z))
    for _ in range(6):
        free = {v: (x + sum(free[o] for o in ring) / len(ring)) / 2 if (ring := [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in free]) else x
                for v, x in free.items()}
        free = {v: 0.0 if at[v].z > .64 else x for v, x in free.items()}

    # --- the joints: the middle of the cloth at five heights
    hanging = [(turn_of(at[v]), at[v]) for v in cape if free[v] > .6]
    joints = {}
    for side, angle in CHAINS.items():
        mine = [p for a, p in hanging if abs((a - angle + 180) % 360 - 180) < 14]
        bottom = min(p.z for p in mine) + .012
        joints[side] = []
        for i in range(5):
            z = HINGE[side] + (bottom - HINGE[side]) * i / 4
            band = [p for p in mine if abs(p.z - min(z, .54)) < .025]
            p = sum(band, Vector()) / len(band)
            joints[side].append(Vector((p.x, p.y, z)))
        print('CAPE', side, len(mine), 'vertices, hem at', round(bottom, 3), [tuple(round(x, 3) for x in p) for p in joints[side]])

    # --- weights
    for v in cape:
        blend = free[v]
        if blend < .01:
            continue
        s, t, k = between(turn_of(at[v]))
        mine = {}
        for side, share in ((s, 1 - k), (t, k)):
            top, hem = joints[side][0].z, joints[side][4].z
            down = max(0.0, min(3.999, (top - at[v].z) / (top - hem) * 4))
            i, f = int(down), down - int(down)
            # A bone turns the cloth between its joint and the next; near a joint two bones share it.
            low, f = (i, f - .5) if f > .5 else (i - 1, f + .5)
            for j, x in ((low, 1 - f), (low + 1, f)):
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

    # --- where the cape met the arms and the tunic the paint is almost brown: clean red and clean linen instead
    reds = sorted(((colors[v][0], v) for v in cape if .4 < at[v].z < .5 and red(colors[v])), key=lambda p: p[0])
    clean = reds[len(reds) // 2][1].link_loops[0][layer].uv.copy()
    gold = lambda c: c[0] > .6 and .3 < c[1] < .8 and c[2] < .4
    dirty = {v for v in cape if .33 < at[v].z < .60 and not red(colors[v]) and not gold(colors[v])}
    chest = sorted(((colors[v][0], v) for v in at if v not in cape and .58 < at[v].z < .63 and at[v].x > .08 and at[v].y < -.01), key=lambda p: p[0])
    linen = chest[len(chest) // 2][1].link_loops[0][layer].uv.copy()
    print('CAPE red', [round(x, 2) for x in texel(*clean)], 'linen', [round(x, 2) for x in texel(*linen)])
    for f in bm.faces:
        if any(v in dirty for v in f.verts) and all(v in cape for v in f.verts):
            for l in f.loops:
                l[layer].uv = clean
    shade = {v for v in at if v not in cape and .37 < at[v].z < .465 and .085 < abs(at[v].y) < .13 and at[v].x > -.005
             and colors[v][0] < .82 and colors[v][0] > colors[v][2] * 1.45}
    for f in bm.faces:
        if any(v in shade for v in f.verts) and not any(v in cape or at[v].z < .37 for v in f.verts):
            for l in f.loops:
                l[layer].uv = linen

    # --- cut the cape free, then close both sides of the cut
    joins = [f for f in bm.faces if any(v in cape for v in f.verts) and not all(v in cape for v in f.verts)
             and any(free.get(v, 0) > .03 for v in f.verts)]
    bmesh.ops.delete(bm, geom=joins, context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    alive = set(bm.verts)
    cape &= alive
    lips = [e for e in bm.edges if e.is_boundary]
    inside = to_arm.inverted().to_3x3()
    report = [len(joins), 0, 0]
    carried = set()
    for kind in (True, False):
        edges = {e for e in lips if (e.verts[0] in cape) == kind and (e.verts[1] in cape) == kind}
        while edges:
            stack, part = [edges.pop()], []
            while stack:
                e = stack.pop()
                part.append(e)
                for v in e.verts:
                    for o in v.link_edges:
                        if o in edges:
                            edges.discard(o)
                            stack.append(o)
            tall = max(at[v].z for e in part for v in e.verts)
            wide = max(at[v].y for e in part for v in e.verts) - min(at[v].y for e in part for v in e.verts)
            if not kind and tall > .55 and wide > .08:
                # The body's upper lip goes on up under the hood, the sleeves' up along the arms, drawn in a little.
                lip = {v for e in part for v in e.verts}
                def raise_(v, rise, draw):
                    p = at[v]
                    if sum(x for g, x in v[deform].items() if g in arms) > .5:
                        a, b = limbs[0] if p.y > 0 else limbs[4]
                        c, up = near(p, a, b), (a - b).normalized() * rise
                    else:
                        c, up = middle(p.z), Vector((0, 0, max(0.0, min(rise, .69 - p.z))))
                    return c + (p - c) * (1 - draw) + up
                for rise, draw in ((.035, .06), (.05, .22)):
                    new = {}
                    for v in lip:
                        up = raise_(v, rise, draw)
                        n = new[v] = bm.verts.new(back @ up)
                        at[n] = up
                        for g, x in v[deform].items():
                            n[deform][g] = x
                    grown = []
                    for e in part:
                        a, b = e.verts
                        if e.link_loops and e.link_loops[0].vert == a:
                            a, b = b, a
                        f = bm.faces.new((a, b, new[b], new[a]))
                        f.smooth = True
                        carried.add(f)
                        for c in f.loops:
                            c[layer].uv = linen
                        grown.append(bm.edges.get((new[a], new[b])))
                    part, lip = grown, set(new.values())
                report[1] += 1
            else:
                before = set(bm.faces)
                bmesh.ops.holes_fill(bm, edges=part, sides=0)
                fresh = [f for f in bm.faces if f not in before]
                for f in fresh:
                    f.smooth = True
                    edge = next((l.link_loop_radial_next for l in f.loops if l.link_loop_radial_next.face not in fresh), None)
                    for c in f.loops:
                        c[layer].uv = edge[layer].uv if edge else clean
                bmesh.ops.triangulate(bm, faces=fresh)
                report[2] += len(fresh)
    # Nothing thinner than a shred stays.
    left = set(bm.verts)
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
        print('PIECE', len(part), 'cape' if next(iter(part)) in cape else 'body')
        if len(part) < 60:
            bmesh.ops.delete(bm, geom=list(part), context='VERTS')
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    print('CAPE cut', report[0], 'faces;', report[1], 'lips carried up;', report[2], 'holes closed; open edges left', sum(e.is_boundary for e in bm.edges))
    # What each face was: 1 the cape's cloth, 2 the body's lip carried up under the hood. mark_mantle() reads it.
    kinds = [2 if f in carried else int(all(v in cape for v in f.verts)) for f in bm.faces]
    side = bm.faces.layers.int.new('cape_side')    # a new layer moves the faces: index them, not by the old ones
    for f, k in zip(bm.faces, kinds):
        f[side] = k
    bm.to_mesh(mesh.data)
    bm.free()

    bpy.context.view_layer.objects.active = hero
    bpy.ops.object.mode_set(mode='EDIT')
    edit = hero.data.edit_bones
    for side, points in joints.items():
        parent = edit[M + 'Spine2']
        for i in range(5):
            b = edit.new(f'Cape{side}{i}')
            # The last bone only marks the hem: the game aims the bone above it there.
            b.head = points[i]
            b.tail = points[i + 1] if i < 4 else points[4] + (points[4] - points[3]) * .3
            b.parent = parent
            b.use_connect = i > 0
            parent = b
    bpy.ops.object.mode_set(mode='OBJECT')


cape_bones()


def split_cape():
    """The cape becomes its own mesh `Cape` on the same skeleton, so the game can hide it: every face that hangs
    mostly on the cape's bones. The hood and the piece over the shoulders stay on the body."""
    mesh = next(o for o in hero.children if o.type == 'MESH')
    chains = {g.index for g in mesh.vertex_groups if g.name.startswith('Cape')}
    swing = [sum(g.weight for g in v.groups if g.group in chains) for v in mesh.data.vertices]
    picked = [p.index for p in mesh.data.polygons if sum(swing[i] for i in p.vertices) / len(p.vertices) > .3]
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for i in picked:
        mesh.data.polygons[i].select = True
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    piece = next(o for o in hero.children if o.type == 'MESH' and o != mesh)
    piece.name = piece.data.name = 'Cape'
    print('CAPE mesh', len(piece.data.polygons), 'faces; body', len(mesh.data.polygons))


split_cape()


# --- The texture: one 2048 atlas, Tripo's islands scattered over it. These read and paint it face by face.
def texture_array(image):
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def raster(tri, w, h, pad=0.0):
    """The texels whose middle lies in a UV triangle, or within pad texels of its edges: rows and columns."""
    tri = np.asarray(tri, np.float64) * (w, h)
    x0, y0 = np.maximum(np.floor(tri.min(0) - pad - 1).astype(int), 0)
    x1, y1 = np.minimum(np.ceil(tri.max(0) + pad + 1).astype(int), (w, h))
    if x1 <= x0 or y1 <= y0:
        return np.zeros(0, int), np.zeros(0, int)
    ys, xs = np.mgrid[y0:y1, x0:x1]
    a, b, c = tri
    turn = 1 if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0 else -1
    inside = np.ones(ys.shape, bool)
    for p, q in ((a, b), (b, c), (c, a)):
        e = q - p
        inside &= turn * (e[0] * (ys + .5 - p[1]) - e[1] * (xs + .5 - p[0])) / max(math.hypot(*e), 1e-9) >= -pad
    return ys[inside], xs[inside]


def face_texels(mesh, w, h, pad=0.0):
    """For every face: the texels under it (at least the one under its middle)."""
    uv = np.empty(len(mesh.loops) * 2)
    mesh.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    out = []
    for f in mesh.polygons:
        pts = uv[f.loop_start:f.loop_start + f.loop_total]
        parts = [raster((pts[0], pts[i], pts[i + 1]), w, h, pad) for i in range(1, len(pts) - 1)]
        ys, xs = np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts])
        if not len(ys):
            u, v = pts.mean(0)
            ys, xs = np.array([min(h - 1, int(v % 1 * h))]), np.array([min(w - 1, int(u % 1 * w))])
        out.append((ys, xs))
    return out


RED = lambda c: (c[..., 0] > .5) & (c[..., 0] > c[..., 1] * 2.4) & (c[..., 0] > c[..., 2] * 2.4)
# Blue-green, or the pale lines drawn on it: green or blue reaches the red. Cream, skin, leather and red never do.
COOL = lambda c: (c[..., 1] > c[..., 0] - .01) | (c[..., 2] > c[..., 0])


def mark_mantle():
    """`_mantle` (three.js reads `_mantle`): 1 on the red hood and shoulder mantle left on the body, and on the pale
    torn shreds at its hem where the cape was cut away, 0 elsewhere; the game dyes the mantle by it. The shreds take
    the mantle's red as well, so none shows white undyed. Every vertex on the mantle's border is split in two, one
    copy for each side, so the dye stops at the edge; the normals are kept, so the split cannot be seen. The `Cape`
    mesh is the same cloth: 1 on all of it."""
    body = next(o for o in hero.children if o.type == 'MESH' and o.name != 'Cape')
    cape = next(o for o in hero.children if o.name == 'Cape')
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    px = texture_array(image)[..., :3]
    me = body.data
    texels = face_texels(me, w, h)
    share = lambda test: np.array([test(px[ys, xs]).mean() for ys, xs in texels])
    red, light = share(RED), share(lambda c: c.mean(-1) > .55)
    mean = np.array([px[ys, xs].mean(0) for ys, xs in texels])
    gold = (mean[:, 0] > .6) & (mean[:, 1] > .3) & (mean[:, 1] < .8) & (mean[:, 2] < .4) & (red < .5)
    side = np.zeros(len(me.polygons), np.int32)
    me.attributes['cape_side'].data.foreach_get('value', side)

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.transform(hero.matrix_world.inverted() @ body.matrix_world)
    bm.faces.ensure_lookup_table()
    centers = [f.calc_center_median() for f in bm.faces]
    z = np.array([p.z for p in centers])
    # The mantle: red cloth above the belt, and what cape_bones() told for cape and kept on the body (not the gold clasps).
    mantle = (red > .5) & (z > .45) | (side == 1) & ~gold
    hem = z[mantle].min()
    # The shreds: thin pale cloth just under the mantle (a ray straight through it comes out at once), or pale cloth
    # the middle of the trunk and of the arms does not see first, joined to the mantle.
    tree = BVHTree.FromBMesh(bm)
    near_mantle = KDTree(int(mantle.sum()))
    for k, i in enumerate(np.flatnonzero(mantle)):
        near_mantle.insert(centers[i], k)
    near_mantle.balance()
    bone = lambda name: hero.data.bones[M + name].head_local
    limbs = [(bone(s + a), bone(s + b)) for s in ('Left', 'Right') for a, b in (('Arm', 'ForeArm'), ('ForeArm', 'Hand'))]
    def seen(p):
        for q in [Vector((.035, 0, p.z))] + [a + (b - a) * max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared)) for a, b in limbs]:
            d = p - q
            if tree.ray_cast(q, d.normalized(), d.length * .97)[0] is None:
                return True
        return False
    shred = set()
    hidden = set()
    for f in bm.faces:
        i = f.index
        if mantle[i] or gold[i] or light[i] < .5 or not hem - .03 < z[i] < .7:
            continue
        if near_mantle.find(centers[i])[2] < .03 and tree.ray_cast(centers[i] - f.normal * 1e-4, -f.normal, .012)[0] is not None:
            shred.add(i)
        elif not seen(centers[i]):
            hidden.add(i)
    # The body's lip that cape_bones() carried up under the hood is the cut itself: flat linen, it showed as white
    # tatters between the hood's points. It is the mantle's underside now.
    shred.update(int(i) for i in np.flatnonzero(side == 2))
    front = [f for f in bm.faces if mantle[f.index] or f.index in shred]
    while front:
        nxt = []
        for f in front:
            for e in f.edges:
                for g in e.link_faces:
                    if g.index in hidden:
                        hidden.discard(g.index)
                        shred.add(g.index)
                        nxt.append(g)
        front = nxt
    for i in shred:
        mantle[i] = True
    # The shreds' corners all go to one texel in the middle of the mantle's clean red.
    whole = [i for i in np.flatnonzero(mantle) if red[i] == 1]
    pick = max(whole, key=lambda i: len(texels[i][0]))
    uv_layer = bm.loops.layers.uv.active
    clean = sum((l[uv_layer].uv for l in bm.faces[pick].loops), Vector((0, 0))) / len(bm.faces[pick].loops)
    for i in shred:
        for l in bm.faces[i].loops:
            l[uv_layer].uv = clean

    normals = [Vector(c.vector) for c in me.corner_normals]
    border = [e for e in bm.edges if len({bool(mantle[f.index]) for f in e.link_faces}) > 1]
    bmesh.ops.split_edges(bm, edges=border)
    bm.transform((hero.matrix_world.inverted() @ body.matrix_world).inverted())
    bm.faces.ensure_lookup_table()
    marks = [0.0] * len(bm.verts)
    bm.verts.index_update()
    for f in bm.faces:
        if mantle[f.index]:
            for v in f.verts:
                marks[v.index] = 1.0
    bm.to_mesh(me)
    bm.free()
    me.normals_split_custom_set(normals)
    me.attributes.remove(me.attributes['cape_side'])
    me.attributes.new('_mantle', 'FLOAT', 'POINT').data.foreach_set('value', marks)
    cape.data.attributes.new('_mantle', 'FLOAT', 'POINT').data.foreach_set('value', [1.0] * len(cape.data.vertices))
    if 'cape_side' in cape.data.attributes:
        cape.data.attributes.remove(cape.data.attributes['cape_side'])
    print('MANTLE', int(mantle.sum()), 'faces,', len(shred), 'shreds made red,', int(sum(marks)), 'of', len(marks),
          'body vertices; border edges split', len(border))


def plain_tunic():
    """The skirt of the tunic, back and sides, came with a blue-green panel and a pale emblem drawn on it, like the
    dress of a hero of another game. It becomes the tunic's own plain cream, with a little of the light it had: every
    face of the skirt that shows blue-green, and the pale faces between, are painted over in the texture, and so is
    the margin around their islands up to 4 texels, where no other face reads, so no blue seeps in at a seam."""
    body = next(o for o in hero.children if o.type == 'MESH' and o.name != 'Cape')
    cape = next(o for o in hero.children if o.name == 'Cape')
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    px = texture_array(image)
    me = body.data
    texels = face_texels(me, w, h)
    to_arm = hero.matrix_world.inverted() @ body.matrix_world
    z = np.array([(to_arm @ f.center).z for f in me.polygons])
    cool = np.array([COOL(px[ys, xs, :3]).mean() for ys, xs in texels])
    light = np.array([px[ys, xs, :3].mean() for ys, xs in texels])
    # Below the belt and the scarf's ends, above the knees.
    skirt = (z > .25) & (z < .53)
    panel = skirt & (cool > .02)
    ring = {}
    for e in me.edges:
        a, b = e.vertices
        ring.setdefault(a, []).append(b)
        ring.setdefault(b, []).append(a)
    faces_of = {}
    for f in me.polygons:
        for v in f.vertices:
            faces_of.setdefault(v, []).append(f.index)
    for _ in range(3):
        grow = set()
        for i in np.flatnonzero(panel):
            for v in me.polygons[i].vertices:
                grow.update(j for j in faces_of[v] if skirt[j] and not panel[j] and light[j] > .5)
        panel[list(grow)] = True
    # The cream: what the plain skirt is, in the middle.
    plain = np.concatenate([px[ys, xs, :3] for i, (ys, xs) in enumerate(texels)
                            if skirt[i] and not panel[i] and cool[i] == 0 and light[i] > .6])
    plain = plain[(plain[:, 0] - plain[:, 2] > .15)]
    cream = np.median(plain, 0)
    # Who reads which texel: the panel, or anything else (the rest of the body and the cape).
    owner = np.zeros((h, w), np.uint8)
    for o in (body, cape):
        for (ys, xs) in face_texels(o.data, w, h, pad=.75):
            owner[ys, xs] = 2
    pad = face_texels(me, w, h, pad=.75)
    for i in np.flatnonzero(panel):
        ys, xs = pad[i]
        owner[ys, xs] = 1
    paint = owner == 1
    grown = paint.copy()
    for _ in range(4):
        g = grown.copy()
        g[1:] |= grown[:-1]; g[:-1] |= grown[1:]; g[:, 1:] |= grown[:, :-1]; g[:, :-1] |= grown[:, 1:]
        grown = g
    paint |= grown & (owner == 0)
    # The light: the old brightness, blurred far past the emblem's lines and kept within a few percent.
    lum = px[..., :3].mean(-1) * paint
    def blur(a, r):
        k = np.exp(-.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2)
        k /= k.sum()
        a = np.apply_along_axis(lambda m: np.convolve(m, k, 'same'), 0, a)
        return np.apply_along_axis(lambda m: np.convolve(m, k, 'same'), 1, a)
    ys, xs = np.nonzero(paint)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    m = paint[y0:y1, x0:x1].astype(np.float64)
    soft = blur(lum[y0:y1, x0:x1], 24) / np.maximum(blur(m, 24), 1e-6)
    shade = np.clip(.5 * (soft / np.median(soft[m > 0]) - 1), -.07, .04)
    # A faint weave, the same everywhere, so the cloth is not a flat hole.
    grain = np.random.default_rng(7).normal(0, .012, m.shape)
    grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 1, 1)) / 3
    region = px[y0:y1, x0:x1]
    new = cream[None, None, :] * (1 + shade + grain)[..., None]
    region[..., :3] = np.where(m[..., None] > 0, np.clip(new, 0, 1), region[..., :3])
    image.pixels.foreach_set(px.ravel())
    image.update()
    print('TUNIC', int(panel.sum()), 'faces painted cream', [round(float(c), 3) for c in cream], int(paint.sum()), 'texels')


mark_mantle()
plain_tunic()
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


def aim_blade(now, way):
    """Turns the sword arm's wrist so that the blade points along way. The blade leaves the fist from the little finger
    to the first, as the game's grip holds it. The forearm takes most of the twist, as a real one does."""
    hand, fore = M + 'RightHand', M + 'RightForeArm'
    blade = (rest_rel[hand + 'Index1'].translation - rest_rel[hand + 'Pinky1'].translation).normalized()
    chain = []
    b = hero.data.bones[hand]
    while b:
        chain.insert(0, b.name)
        b = b.parent
    def world(last):
        m = Matrix.Identity(4)
        for name in chain[:chain.index(last) + 1]:
            m = m @ rest_rel[name] @ now[name]
        return m.to_quaternion()
    def turn(name, q):
        w = world(name)
        now[name] = now[name] @ (w.inverted() @ q @ w).to_matrix().to_4x4()
    need = (world(hand) @ blade).rotation_difference(Vector(way).normalized())
    along = world(fore) @ rest_rel[hand].translation.normalized()
    twist = 2 * math.atan2(Vector((need.x, need.y, need.z)).dot(along), need.w)
    twist = (twist + math.pi) % (2 * math.pi) - math.pi
    turn(fore, Quaternion(along, twist * .7))
    turn(hand, (world(hand) @ blade).rotation_difference(Vector(way).normalized()))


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
        for name, (stance, share) in (carry or {}).items():
            q = now[name].to_quaternion()
            q.make_compatible(stance)
            now[name] = q.slerp(stance, share).to_matrix().to_4x4()
        if role in AIM:
            aim_blade(now, AIM[role])
        for name in order:
            pb = hero.pose.bones[name]
            basis = now[name]
            q = basis.to_quaternion()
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
                          export_image_format='JPEG', export_jpeg_quality=88, export_apply=False, export_yup=True,
                          export_attributes=True)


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
finish_glb(OUT)
print('WROTE', OUT)
