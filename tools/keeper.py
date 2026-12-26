"""Builds public/keeper.glb: the Keeper, the old master of the prologue, with his three weapons and his motions.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/keeper.py -- KEEPER.glb UAL1.glb UAL2.glb public/keeper.glb
  The export runs tools/slim.py and npx -y @gltf-transform/cli@4.5.1 meshopt --level high (except KEEPER_RAW=1).

- KEEPER.glb: the rigged Keeper from Tripo Studio (rigged model 01a29c93-385b-76ae-9955-07b2fbb258d5, made from our own
  four views of the chosen concept, Mixamo skeleton), exported as GLB and decoded from Meshopt first:
  npx @gltf-transform/cli copy keeper.meshopt.glb keeper.glb
- UAL1.glb, UAL2.glb: the same Quaternius Universal Animation Library 1 and 2 files (CC0) as tools/hero.py takes.

What the file holds, for the game (src/view):
- One skinned body `KeeperBody` and the cloak `Cape` as its own skinned mesh on the same skeleton, so it can be
  hidden. The cloak is made here, not cut from the Tripo skin: one closed sheet with a front, a back and a rim, from
  under the mantle to the calves, its gold zigzag near the hem; its colours are flat patches of the body's own texture
  (its UVs point there), so the body's material draws it. Under it the body's back is closed as tunic. It hangs on the
  same five chains as the hero's cape: CapeFL0-4, CapeL0-4, CapeB0-4, CapeR0-4, CapeFR0-4, weighted across chains and
  down each chain smoothly, held by the chest at the top. It covers both shoulders under the mantle and flares to a bell
  at the hem, in four broad folds; its `_fold` attribute (-1 deep in a fold and on the lining, 1 on a ridge, three.js
  `_fold`) lets the game's material shade the red from scarlet ridges to wine folds.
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
  it raises the hammer and holds it while he hangs and falls; PlungeLand's contact is its first frames (the spear's
  DiveRise and DiveLand the same way). `height` is
  the Keeper's height in metres: the model is 1 tall.

The ordinary motions (stand, run, roll, jump, hit, fall) are Quaternius clips moved onto the skeleton the way
tools/hero.py moves them. The blows are posed here on top of a source frame: the body turns, leans and drops, the
feet stay planted by two-bone IK, the hands reach their marks by IK, the weapon is aimed by the wrist, and for the
two-handed weapons the left hand takes the shaft.
"""
import json
import math
import os
import pathlib
import struct
import subprocess
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from finish_glb import finish_glb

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


# ---------------------------------------------------------------- the cloak: own bones, own mesh
# The Tripo skin paints the cloak on the body as one shell with the back, so cut out of it the cloak is torn: holes,
# strips that part, the sash showing through. The cloth below the mantle leaves the body, the back is closed as tunic,
# and the cloak is made here whole: one closed sheet with a front, a back and a rim, from under the mantle to the calves.
ZCUT = .745               # the body's red cloth below this goes; the mantle, the hood roll and the clasp above it stay
HEM = .15                 # the hem at the back, the model 1 tall: the calves; the front edges hang a little higher
THICK = .007              # the cloth's thickness: heavy wool
SPAN = (97.0, 263.0)      # round the cloak's axis from its left front edge to its right one at the hem, 0 ahead, 90 to his left
SPAN_TOP = (113.0, 247.0) # and under the mantle: over the backs of both shoulders, behind the arms that pass in front of it
# The cloak's cross-section is at least an ellipse round its axis, wider than deep: across both shoulders under the
# mantle (half width, depth behind the axis), widening down to a bell at the hem.
BELL_TOP, BELL_HEM = (.195, .165), (.305, .245)
FOLDS = 4                 # broad folds down the back, deepening from the shoulder blades to the hem
TEETH = 9                 # the gold zigzag near the hem: teeth across the back
COLUMNS = TEETH * 4
CHAINS = {}               # side -> place across the cloak, 0 to 1; set by make_cloak
red = lambda c: c[0] > .25 and c[0] > c[1] * 2.6 and c[0] > c[2] * 2.4          # the cloak's red, in its shades
gold = lambda c: c[0] > .5 and c[1] > c[0] * .45 and c[2] < c[1] * .6


def texture():
    image = next(i for i in bpy.data.images if i.size[0] > 0)
    w, h = image.size
    a = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[:, :, :3]


def patch(tex, target, radius=20):
    """The middle of the most even square of the texture in the target colour, as a UV: a face whose corners all
    take it is one flat colour, also far off where the mipmaps blur."""
    h, w, _ = tex.shape
    d = np.linalg.norm(tex - np.array(target, np.float32), axis=2).astype(np.float64)
    k = 2 * radius + 1
    def windows(a):
        s = np.pad(a.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        return s[k:, k:] - s[:-k, k:] - s[k:, :-k] + s[:-k, :-k]
    mean = windows(d) / (k * k)
    for limit in (.05, .08, .12, .2, .35):
        full = windows((d < limit).astype(np.float64)) >= k * k
        if full.any():
            y, x = np.unravel_index(np.where(full, mean, np.inf).argmin(), mean.shape)
            got = tex[y + radius, x + radius]
            print('PATCH', tuple(round(float(c), 3) for c in target), '->', tuple(round(float(c), 3) for c in got), 'within', limit)
            return ((x + radius + .5) / w, (y + radius + .5) / h)
    raise RuntimeError(f'no patch of {target}')


def strip_cloth():
    """Takes the red cloth below the mantle off the body and closes the back under it as tunic. Returns the colours
    the new cloak takes (as UVs into the body's texture) and the axis the cloak hangs round."""
    tex = texture()
    h, w, _ = tex.shape
    to_arm = keeper.matrix_world.inverted() @ body.matrix_world
    groups = [g.name for g in body.vertex_groups]
    arms = {i for i, n in enumerate(groups) if n.endswith(('Arm', 'ForeArm')) or 'Hand' in n}
    chest = groups.index(M + 'Spine2')

    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    layer, deform = bm.loops.layers.uv.active, bm.verts.layers.deform.active
    at = {v: to_arm @ v.co for v in bm.verts}
    def color(v):
        found = [tex[min(h - 1, int(l[layer].uv[1] % 1 * h)), min(w - 1, int(l[layer].uv[0] % 1 * w))] for l in v.link_loops]
        return [float(sum(c[i] for c in found) / len(found)) for i in range(3)] if found else [0.0, 0.0, 0.0]
    colors = {v: color(v) for v in bm.verts}
    on_arm = lambda v: sum(x for g, x in v[deform].items() if g in arms)

    # The cloth that goes: red (with its gold band) below the mantle, never the arms' sleeves or the boots.
    shins = {i for i, n in enumerate(groups) if n.endswith(('Leg', 'Foot', 'ToeBase')) and not n.endswith('UpLeg')}
    on_shin = lambda v: sum(x for g, x in v[deform].items() if g in shins)
    reddish = lambda c: c[0] > .2 and c[0] > c[1] * 2 and c[0] > c[2] * 1.8      # the red in its lit and shaded tones
    dark = lambda c: max(c) < .16                                                  # its inside, in shadow
    teal = lambda c: c[1] > c[0] * 1.2 and c[2] > c[0] * 1.2
    bones_ = [(bone_at(f'{s}Arm'), bone_at(f'{s}ForeArm'), bone_at(f'{s}Hand')) for s in ('Left', 'Right')]
    def off_arm(p):
        # How far a point lies from the bones of the nearer arm: the sleeve and the skin hug them, a hanging rag does not.
        def seg(a, b):
            t = max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared))
            return (p - a.lerp(b, t)).length
        if min((p - c).length for _, _, c in bones_) < .17 or p.z < .55:
            return 0.0                                     # the hand and its fingers, the forearm
        return min(min(seg(a, b), seg(b, c)) for a, b, c in bones_)
    shoulders = {i for i, n in enumerate(groups) if n.endswith('Shoulder')}
    on_shoulder = lambda v: sum(x for g, x in v[deform].items() if g in shoulders)
    cloth = {v for v in bm.verts if .1 < at[v].z < ZCUT and (red(colors[v]) or on_shin(v) < .5 and (
        reddish(colors[v]) and on_arm(v) < .5 or gold(colors[v]) and at[v].z < .45 and at[v].x < .08
        or dark(colors[v]) and on_arm(v) < .5 and at[v].z > .35 and at[v].x < -.01
        or (dark(colors[v]) or reddish(colors[v])) and at[v].z > .4 and at[v].x < -.03                # rags the arms carried
        or on_arm(v) + on_shoulder(v) > .5 and .4 < at[v].z and (at[v].x < -.035 or off_arm(at[v]) > .06 and at[v].x < .03)   # rags by the arm
        or teal(colors[v]) and .35 < at[v].z < .62 and at[v].x < -.035))}                              # the sash's loose tails
    targets = {
        'red': np.median([colors[v] for v in cloth if red(colors[v]) and at[v].z > .3], axis=0),
        'gold': np.median([colors[v] for v in cloth if gold(colors[v])], axis=0),
    }
    legs = {i for i, n in enumerate(groups) if n.endswith(('UpLeg', 'Leg'))}
    trousers = [colors[v] for v in bm.verts if .22 < at[v].z < .4 and sum(x for g, x in v[deform].items() if g in legs) > .6
                and not red(colors[v]) and not gold(colors[v]) and v not in cloth]
    targets['tunic'] = np.median(trousers, axis=0)
    targets['lining'] = targets['red'] * .78
    uv = {k: patch(tex, t) for k, t in targets.items()}

    gone = [f for f in bm.faces if sum(v in cloth for v in f.verts) >= 2]
    bmesh.ops.delete(bm, geom=gone, context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # Shreds the cut leaves hanging go too.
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
    pieces.sort(key=len, reverse=True)
    print('BODY pieces after the cut', [len(p) for p in pieces[:12]])
    for part in pieces[1:]:
        if len(part) < 400 and any(e.is_boundary for v in part for e in v.link_edges):
            bmesh.ops.delete(bm, geom=list(part), context='VERTS')

    # Profile of what the cloak hangs over, before the back is closed: the body without its arms.
    keep_faces = [f for f in bm.faces if all(on_arm(v) < .4 for v in f.verts)]
    index = {v: i for i, v in enumerate(bm.verts)}
    tree = BVHTree.FromPolygons([tuple(at[v]) for v in bm.verts], [[index[v] for v in f.verts] for f in keep_faces])

    # The mantle over the shoulders would follow the arms up and tear when they rise high (the Dawn, the hammer):
    # its share of the arms goes to the chest. So do the lips of the cut and the ring by them, which the fill spans.
    mantle = {v for v in bm.verts if red(colors[v]) and at[v].z >= ZCUT - .03}
    lip = {v for e in bm.edges if e.is_boundary for v in e.verts}
    ring1 = {e.other_vert(v) for v in lip for e in v.link_edges} - lip
    for vs, share in ((mantle, 1.0), (lip, 1.0), (ring1, .6)):
        for v in vs:
            moved = {g: x * share for g, x in v[deform].items() if g in arms}
            for g, x in moved.items():
                v[deform][g] -= x
                v[deform][chest] = v[deform].get(chest, 0) + x
    # Close the back: each hole gets a soap film, finely cut and relaxed, coloured as the tunic.
    boundary = [e for e in bm.edges if e.is_boundary]
    print('BODY open edges after the cut', len(boundary))
    # Marks in layers: the cut ops below may move the elements, which leaves Python's handles on them dead.
    old = bm.faces.layers.int.new('old')
    edge_mark = bm.verts.layers.int.new('lip')
    for f in bm.faces:
        f[old] = 1
    for e in boundary:
        for v in e.verts:
            v[edge_mark] = 1
    # Each run of open edges is closed by a fan from its middle, then cut finer and relaxed into a soap film. A fan
    # closes any hole, also one whose lip touches itself.
    todo = set(boundary)
    while todo:
        stack, part = [todo.pop()], []
        while stack:
            e = stack.pop()
            part.append(e)
            for v in e.verts:
                for o in v.link_edges:
                    if o in todo:
                        todo.discard(o)
                        stack.append(o)
        centre = bm.verts.new(sum((v.co for e in part for v in e.verts), Vector()) / (2 * len(part)))
        for e in part:
            l = next(l for l in e.link_loops)
            f = bm.faces.new((l.link_loop_next.vert, l.vert, centre))
            f[old] = 0
            f.material_index = l.face.material_index
    new_faces = lambda: [f for f in bm.faces if not f[old]]
    print('BODY holes filled', len(new_faces()))
    for _ in range(5):
        fresh = new_faces()
        inner = list({e for f in fresh for e in f.edges if len(e.link_faces) == 2 and not any(g[old] for g in e.link_faces) and e.calc_length() > .03})
        if not inner:
            break
        bmesh.ops.subdivide_edges(bm, edges=inner, cuts=1, use_grid_fill=False)
        bmesh.ops.triangulate(bm, faces=[f for f in new_faces() if len(f.verts) > 3], ngon_method='BEAUTY')
        fresh = new_faces()
        bmesh.ops.beautify_fill(bm, faces=fresh, edges=list({e for f in fresh for e in f.edges if not any(g[old] for g in e.link_faces)}))
    fresh = new_faces()
    layer, deform = bm.loops.layers.uv.active, bm.verts.layers.deform.active
    rim = {v for v in bm.verts if any(f[old] for f in v.link_faces)}
    film = {v for f in fresh for v in f.verts} - rim
    for _ in range(60):
        moved = {}
        for v in film:
            ring = [e.other_vert(v) for e in v.link_edges]
            moved[v] = sum((r.co for r in ring), Vector()) / len(ring)
        for v, p in moved.items():
            v.co = v.co.lerp(p, .7)
    # Its weights: spread from the lip inward.
    weights = {v: dict(v[deform].items()) for v in rim}
    todo = set(film)
    while todo:
        ready = [v for v in todo if any(e.other_vert(v) in weights for e in v.link_edges)]
        if not ready:
            break
        for v in ready:
            ring = [weights[e.other_vert(v)] for e in v.link_edges if e.other_vert(v) in weights]
            mix_ = {}
            for wgt in ring:
                for g, x in wgt.items():
                    mix_[g] = mix_.get(g, 0) + x / len(ring)
            weights[v] = mix_
        todo -= set(ready)
    for _ in range(8):
        new = {}
        for v in film:
            ring = [weights[e.other_vert(v)] for e in v.link_edges] + [weights[v]]
            mix_ = {}
            for wgt in ring:
                for g, x in wgt.items():
                    mix_[g] = mix_.get(g, 0) + x / len(ring)
            new[v] = mix_
        weights.update(new)
    # Away from its lip the film is the back itself: it moves with the spine at its height, not with a leg that would
    # pull it out behind him in the run.
    hops, ring_, d = {v: 0 for v in rim}, list(rim), 0
    while ring_:
        d += 1
        ring_ = [o for v in ring_ for e in v.link_edges if (o := e.other_vert(v)) in film and o not in hops]
        for o in ring_:
            hops.setdefault(o, d)
    spine = [(bone_at(n).z, groups.index(M + n)) for n in ('Hips', 'Spine', 'Spine1', 'Spine2')]
    for v in film:
        z, own = (to_arm @ v.co).z, {}
        for (z0, g0), (z1, g1) in zip(spine, spine[1:]):
            if z < z1:
                k = max(0.0, min(1.0, (z - z0) / (z1 - z0)))
                own = {g0: 1 - k, g1: k}
                break
        own = own or {spine[-1][1]: 1.0}
        t = min(1.0, hops.get(v, 9) / 4)
        mixed = {g: x * (1 - t) for g, x in weights[v].items()}
        for g, x in own.items():
            mixed[g] = mixed.get(g, 0) + x * t
        weights[v] = mixed
    for v in film:
        keep = sorted(weights[v].items(), key=lambda p: -p[1])[:4]
        total = sum(x for _, x in keep) or 1
        v[deform].clear()
        for g, x in keep:
            v[deform][g] = x / total
    for f in fresh:
        f.smooth = True
        for c in f.loops:
            c[layer].uv = uv['tunic']
    bmesh.ops.recalc_face_normals(bm, faces=fresh)
    bm.faces.layers.int.remove(old)
    bm.verts.layers.int.remove(edge_mark)
    print('BODY fill', len(fresh), 'faces', len(film), 'inner vertices; open edges left', sum(e.is_boundary for e in bm.edges))
    bm.to_mesh(body.data)
    bm.free()
    return uv, tree


def hang_profile(tree, axis):
    """How far out the cloth hangs at each angle and height: the body's farthest surface above that height, as a
    cloth falls from the shoulders, plus room for it."""
    angles = [SPAN[0] - 20 + i for i in range(int(SPAN[1] - SPAN[0]) + 41)]
    heights = [ZCUT + .03 - i * .005 for i in range(int((ZCUT + .03 - HEM + .02) / .005) + 1)]
    out = {}
    for a in angles:
        d = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0))
        for z in heights:
            o, far = Vector((axis.x, axis.y, z)), 0.0
            for _ in range(8):
                hit = tree.ray_cast(o, d)
                if hit[0] is None:
                    break
                far = max(far, (hit[0] - Vector((axis.x, axis.y, z))).length)
                o = hit[0] + d * 1e-4
            out[a, round(z, 4)] = far
        # A cloth falls from the widest point above it; where the arm hides the side, the trunk just below the armpit.
        for i, z in enumerate(heights):
            top = max(out[a, round(y, 4)] for y in heights[:i + 1] + [y for y in heights[i:] if y > z - .15])
            out[a, round(z, 4), 'hang'] = top
    out = {(a, z): r for (a, z, *k), r in out.items() if k}
    def radius(a, z):
        a0 = int(math.floor(a))
        zs = min(heights, key=lambda x: abs(x - z))
        r = [out[(max(angles[0], min(angles[-1], a0 + k)), round(zs, 4))] for k in range(-9, 10)]
        return sum(r) / len(r)         # smoothed round the body: no dents where a bone sticks out
    return radius


def make_cloak(uv, tree):
    axis = Vector(((bone_at('Hips').x + bone_at('Spine2').x) / 2, bone_at('Hips').y, 0))
    radius = hang_profile(tree, axis)
    hinge = SHOULDER_Z - .03
    top_z = ZCUT + .02
    def hem_at(u):
        return HEM + .025 * abs(2 * u - 1) ** 3
    def angle_at(u, z):
        t = smooth(top_z, top_z - .4, z)
        a0, a1 = SPAN_TOP[0] + (SPAN[0] - SPAN_TOP[0]) * t, SPAN_TOP[1] + (SPAN[1] - SPAN_TOP[1]) * t
        return a0 + (a1 - a0) * u
    # Rows by height above the hem; the gold band's two edges zig up and down a tooth every four columns.
    BAND = (.094, .076)
    MIDDLE = int((top_z - HEM - .02 - .14) / .032)
    def rows_at(u):
        drop = top_z - hem_at(u)
        step = (drop - .02 - .14) / (MIDDLE + 1)
        return [drop, drop - .02] + [drop - .02 - step * i for i in range(1, MIDDLE + 1)] + [.14, .116, BAND[0], BAND[1], .054, .028, 0]
    band_row = MIDDLE + 4
    n_rows = len(rows_at(.5))
    zig = lambda c: (1, 0, -1, 0)[c % 4] * .015
    def bell(a, z):
        # The least radius at this angle and height: the ellipse of the cross-section.
        t = max(0.0, min(1.0, (top_z - z) / (top_z - HEM))) ** 1.25
        wide, deep = (x + (y - x) * t for x, y in zip(BELL_TOP, BELL_HEM))
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        return 1 / math.sqrt((ca / deep) ** 2 + (sa / wide) ** 2)
    def fold(u):
        # Ridges at the quarters of each half, a valley down the middle of the back and at the front edges.
        return -math.cos(2 * math.pi * FOLDS * u)
    sheet = []                                                   # [column][row] -> (outer, inner, height, z, angle, shade)
    for c in range(COLUMNS + 1):
        u = c / COLUMNS
        col = []
        for j, hh in enumerate(rows_at(u)):
            if j in (band_row, band_row + 1):
                hh += zig(c)
            z = hem_at(u) + hh
            a = angle_at(u, z)
            d = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0))
            low = max(0.0, (top_z - z) / (top_z - HEM))
            r = max(radius(a, min(z, ZCUT)) + .006 + .015 * low + .03 * low ** 1.6, bell(a, z))
            if j == 0:
                r = max(radius(a, ZCUT), bell(a, z)) - .006       # tucked under the mantle's edge
            deep = .004 + .034 * low ** 1.1                       # the folds open from the shoulder blades down
            r += deep * fold(u)
            p = axis + d * r + Vector((0, 0, z))
            # The shade the game's material reads: ridges catch the light, the folds between them sink to wine,
            # the cloth under the mantle lies in its shadow.
            shade = .9 * fold(u) * min(1.0, .25 + low * 1.4) - .55 * smooth(top_z - .09, top_z, z)
            col.append((p, p - d * THICK, z, u, shade))
        sheet.append(col)

    # The chains run down the cloak: the two front ones a little in from the edges, one in the middle of the back.
    names = ['FL', 'L', 'B', 'R', 'FR']
    for k, side in enumerate(names):
        CHAINS[side] = .03 + .94 * k / 4             # across the cloak, 0 its left front edge, 1 its right
    joints = {}
    for side, u in CHAINS.items():
        c = u * COLUMNS
        c0 = min(COLUMNS - 1, int(c))
        f = c - c0
        def mid(z):
            # The mid-surface of the cloak at this column and height, between its rows.
            col = [((sheet[c0][j][0] + sheet[c0][j][1]) / 2).lerp((sheet[c0 + 1][j][0] + sheet[c0 + 1][j][1]) / 2, f) for j in range(n_rows)]
            for p, q in zip(col, col[1:]):
                if q.z <= z <= p.z:
                    return p.lerp(q, (p.z - z) / max(1e-6, p.z - q.z))
            return col[-1]
        bottom = hem_at(u) + .012
        joints[side] = [mid(hinge + (bottom - hinge) * i / 4) for i in range(5)]
        print('CLOAK chain', side, round(u, 2), [tuple(round(x, 3) for x in p) for p in joints[side]])

    def between(angle):
        row = sorted(CHAINS.items(), key=lambda c: c[1])
        for (s, a), (t, b) in zip(row, row[1:]):
            if a <= angle <= b:
                return s, t, smooth(0, 1, (angle - a) / (b - a))
        side = row[0][0] if angle < row[0][1] else row[-1][0]
        return side, side, 0.0

    def weights_at(z, a):
        free = smooth(hinge, hinge - .07, z)
        s, t, k = between(a)
        mine = {}
        for side, share in ((s, 1 - k), (t, k)):
            top, hem = joints[side][0].z, joints[side][4].z
            down = max(0.0, min(3.999, (top - z) / (top - hem) * 4))
            i, f = int(down), down - int(down)
            low_, f = (i, f - .5) if f > .5 else (i - 1, f + .5)
            for j, x in ((low_, 1 - f), (low_ + 1, f)):
                name = f'Cape{side}{max(0, min(3, j))}'
                mine[name] = mine.get(name, 0) + share * x * free
        mine[M + 'Spine2'] = 1 - free
        keep = sorted(mine.items(), key=lambda p: -p[1])[:4]
        total = sum(x for _, x in keep)
        return {g: x / total for g, x in keep if x > 1e-4}

    # One closed sheet: the outer face, the inner face, and the rim round all four sides.
    bm = bmesh.new()
    outer = [[bm.verts.new(p) for p, *_ in col] for col in sheet]
    inner = [[bm.verts.new(q) for _, q, *_ in col] for col in sheet]
    faces = {'outer': [], 'inner': [], 'rim': [], 'band': []}
    band_rows = (band_row, )
    for c in range(COLUMNS):
        for j in range(n_rows - 1):
            f = bm.faces.new((outer[c][j], outer[c][j + 1], outer[c + 1][j + 1], outer[c + 1][j]))
            faces['band' if j in band_rows else 'outer'].append(f)
            faces['inner'].append(bm.faces.new((inner[c][j], inner[c + 1][j], inner[c + 1][j + 1], inner[c][j + 1])))
    ring = [outer[c][0] for c in range(COLUMNS + 1)] + [outer[COLUMNS][j] for j in range(1, n_rows)] + \
           [outer[c][-1] for c in range(COLUMNS - 1, -1, -1)] + [outer[0][j] for j in range(n_rows - 2, 0, -1)]
    twin = {o: i for oc, ic in zip(outer, inner) for o, i in zip(oc, ic)}
    for a, b in zip(ring, ring[1:] + ring[:1]):
        faces['rim'].append(bm.faces.new((b, a, twin[a], twin[b])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    layer = bm.loops.layers.uv.new('UVMap')
    for kind, fs in faces.items():
        for f in fs:
            f.smooth = kind != 'rim'
            for l in f.loops:
                l[layer].uv = uv['gold' if kind == 'band' else 'lining' if kind == 'inner' else 'red']
    for f in faces['rim']:
        for e in f.edges:
            e.smooth = False
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='SHORT_EDGE')
    opened = sum(e.is_boundary for e in bm.edges)
    print('CLOAK', len(bm.verts), 'vertices', len(bm.faces), 'triangles, open edges', opened)
    mesh = bpy.data.meshes.new('Cape')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(body.data.materials[0])
    cape = bpy.data.objects.new('Cape', mesh)
    scene.collection.objects.link(cape)
    cape.parent = keeper
    mod = cape.modifiers.new('Armature', 'ARMATURE')
    mod.object = keeper
    places = [(p, z, a) for col in sheet for p, _, z, a, _ in col]
    places += places                                               # the inner verts follow the outer ones
    # _fold: how the light falls on the cloth, -1 deep in a fold to 1 on a ridge, 0 leaves the texture's red as it is.
    # The inside is the lining: always in shadow. three.js reads it as `_fold`.
    shades = [k for col in sheet for *_, k in col]
    fold_ = mesh.attributes.new('_fold', 'FLOAT', 'POINT')
    for i, k in enumerate(shades + [-1.0] * len(shades)):
        fold_.data[i].value = k
    for i, (_, z, a) in enumerate(places):
        for g, x in weights_at(z, a).items():
            group = cape.vertex_groups.get(g) or cape.vertex_groups.new(name=g)
            group.add([i], x, 'REPLACE')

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
    return cape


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
    """_hair: the white hair and its flames, on the head above the brow. _lava: the bare stone arms below the sleeves,
    never the red cloth (its red would read as a crack and burn in slits)."""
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
        lava.data[v.index].value = float(on_arm > .6 and (skin or r > .7 and g > .35) and not red((r, g, b)))
    print('GLOW hair', sum(d.value for d in hair.data), 'lava', sum(d.value for d in lava.data), 'of', len(body.data.vertices))


cloak_uv, profile_tree = strip_cloth()
glow_attributes(colors_of_body())
cape_mesh = make_cloak(cloak_uv, profile_tree)
print('SPLIT body', len(body.data.polygons), 'cape', len(cape_mesh.data.polygons))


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
    faces = []
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
            f.material_index = mat
            faces.append(f)
    if cap:
        for lp, flip in ((loops[0], True), (loops[-1], False)):
            f = bm.faces.new(lp[::-1] if flip else lp)
            f.material_index = mat
            faces.append(f)
    # The rings wind either way: the faces look outward, as the weapon material draws only front faces.
    bmesh.ops.recalc_face_normals(bm, faces=faces)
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
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))


def make_sword():
    hilt = part('KeeperSword', [GOLD, WOOD], lambda bm: (
        tube(bm, [(-.055, .014), (.045, .013)], mat=1),
        box(bm, (-.012, .045, -.06), (.012, .065, .06), mat=0),              # guard across, the edges lie along X
        tube(bm, [(-.085, .0), (-.078, .02), (-.062, .02), (-.055, .0)], cap=False)))
    blade = part('KeeperBlade', [STEEL], lambda bm: blade_shape(bm, .065, .40, .016, .05))
    # The edge runs where the knuckles face, so the cut leads with them: the blade's width lies along X.
    for v in blade.data.vertices:
        v.co.x, v.co.z = v.co.z * 1.0, v.co.x
    blade.data.flip_normals()             # the swap mirrors the blade: its faces turn back outward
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


HAMMER_HEAD = (.255, .405)          # the stone head along the shaft, from the grip: its middle is what strikes the ground


def make_hammer():
    """A great maul: a stone block three times the old one, bound in gold, cracked with fire on every side."""
    lo, hi = HAMMER_HEAD
    def build(bm):
        tube(bm, [(-.22, .017), (lo + .01, .017)], n=6, mat=0)
        tube(bm, [(-.245, .0), (-.24, .026), (-.215, .026), (-.205, .018)], n=6, mat=1)       # pommel
        for y in (-.15, -.02, .12):
            tube(bm, [(y - .01, .021), (y + .01, .021)], n=6, mat=1)
        tube(bm, [(lo - .035, .024), (lo - .005, .03), (lo + .005, .03)], n=6, mat=1)       # the collar under the head
    shaft = part('KeeperHammer', [WOOD, GOLD], build)
    hx, hz = .125, .07                     # half the head across (X, the striking axis) and its thickness (Z)
    def head(bm):
        r = bmesh.ops.create_cube(bm, size=1)
        for v in r['verts']:
            v.co = Vector((v.co.x * 2 * hx, lo + (hi - lo) * (v.co.y + .5), v.co.z * 2 * hz))
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges], offset=.016, segments=1, affect='EDGES')   # chipped stone edges
        for f in bm.faces:
            f.material_index = 0
        for x in (-.085, .055):                                                    # two gold bands round the block
            box(bm, (x, lo - .006, -hz - .006), (x + .03, hi + .006, hz + .006), mat=1)
        box(bm, (-.024, (lo + hi) / 2 - .024, hz + .004), (.024, (lo + hi) / 2 + .024, hz + .014), mat=1)     # bosses
        box(bm, (-.024, (lo + hi) / 2 - .024, -hz - .014), (.024, (lo + hi) / 2 + .024, -hz - .004), mat=1)
        # Cracks of fire: zigzags across both broad faces, over the top and the two striking faces.
        def stroke(p0, p1, out, w=.011):
            p0, p1, out = Vector(p0) + out * .0015, Vector(p1) + out * .0015, Vector(out)
            n = (p1 - p0).cross(out).normalized() * w
            f = bm.faces.new([bm.verts.new(q) for q in (p0 + n, p1 + n, p1 - n, p0 - n)])
            f.material_index = 2
            f.normal_update()
            if f.normal.dot(out) < 0:
                f.normal_flip()
        def crack(points, at, out):
            for a, b in zip(points, points[1:]):
                stroke(at(*a), at(*b), out)
        m = (lo + hi) / 2
        for s in (1, -1):
            broad = lambda x, y: (x, y, s * hz)
            crack([(-.118, m + .045 * s), (-.07, m + .01 * s), (-.03, m + .035 * s), (.01, m - .02 * s), (.05, m + .005 * s), (.09, m - .03 * s), (.118, m - .01 * s)], broad, Vector((0, 0, s)))
            crack([(-.03, m + .035 * s), (-.012, hi - .004)], broad, Vector((0, 0, s)))
            crack([(.05, m + .005 * s), (.07, lo + .004)], broad, Vector((0, 0, s)))
            end = lambda y, z: (s * hx, m + y, z)
            crack([(-.05, -.03), (.0, .02), (.05, -.01)], end, Vector((s, 0, 0)))
            top = lambda x, z: (x, hi, z)
            crack([(-.1 * s, -.03 * s), (-.02 * s, .02 * s), (.06 * s, -.01 * s)], top, Vector((0, 1, 0)))
    stone = part('KeeperHammerHead', [STONE, GOLD, CRACK], head)
    stone.parent = shaft
    print('HAMMER head', 2 * hx, hi - lo, 2 * hz, 'volume', round(2 * hx * (hi - lo) * 2 * hz, 5), 'was', round(.17 * .10 * .096, 5))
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
    if isinstance(a, tuple) and isinstance(b, tuple) and len(a) == len(b):
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    return b if t > .5 else a


def arc(a, b, t):
    """Between two marks round the shoulder: on a sphere, so a swing goes round, not through the body."""
    a, b = Vector(a), Vector(b)
    if a.length < 1e-6 or b.length < 1e-6:
        return tuple(a.lerp(b, t))
    q = a.normalized().rotation_difference(b.normalized())
    return tuple((Quaternion().slerp(q, t) @ a.normalized()) * (a.length + (b.length - a.length) * t))


TOOL_POINT = {'KeeperSword': .40, 'KeeperSpear': .78, 'KeeperHammer': sum(HAMMER_HEAD) / 2}   # the striking point along +Y


def blow(role, times, keys, base, weapon, parts=None):
    """times: the rule's (wind-up, contact, recovery) ticks. The clip is made one frame a tick, so its own pace is the
    game's and a strip of it shows what a player sees; the table's shares fall on those ticks. keys: [(tick, pose,
    ease into it)]. A pose says, all in the Keeper's own frame at rest (x ahead, y to his left, z up, he is 1 tall):
      frame: the source frame of base (lib, clip) the legs and the rest come from,
      yaw: the whole body turns about the hips (degrees, to his left), lean: the chest bends ahead, twist: the chest
      turns to his left against the hips, drop: the hips sink, shift: the hips move over a foot (x ahead, y left),
      lstep, rstep: a foot set down off its place (x, y, lift, turn in degrees),
      hand: where the right wrist is, from the right shoulder; elbow: which way the elbow bends,
      head: instead of the hand, where the weapon's striking point lands, from the ground under him (body frame),
      way: where the weapon points, face: where its striking face (the knuckles) looks,
      left: a number puts the left hand on the shaft that far from the right; a mark puts its wrist there, from the
      left shoulder; None leaves the left arm to the source.
    parts: (hit, done, end) in ticks where the rule's are not the clip's (the plunge)."""
    lib, clip = base
    src, _ = use(lib, clip)
    full = []
    for k in keys:
        t, p, e = k if len(k) == 3 else (*k, 'both')
        q = dict(full[-1][1]) if full else {}
        q.pop('head', None)
        q.update(p)
        if q.get('head') is not None:
            out = {}
            pose(lib, src, dict(q, tool=TOOL_POINT[weapon]), out)
            print('HEAD', role, t, 'mark', q['head'], 'hand', tuple(round(x, 3) for x in out['hand']), 'miss', round(out['miss'], 4))
            q['hand'] = out['hand']
            del q['head']
        full.append((t, q, e))
    n = full[-1][0]
    frames = []
    for f in range(n + 1):
        i = max(0, min(len(full) - 2, next((k - 1 for k, (tk, _, _) in enumerate(full) if tk > f), len(full) - 2)))
        (t0, a, _), (t1, b, e) = full[i], full[i + 1]
        u = ease(e, max(0.0, min(1.0, (f - t0) / (t1 - t0))))
        p = {k: (arc(a[k], b[k], u) if k in ('hand', 'lhand') and a.get(k) is not None and b.get(k) is not None else mix(a.get(k), b.get(k), u)) for k in b}
        now = pose(lib, src, p)
        frames.append(now)
        if weapon:
            g = grip_now(now)
            tip = g @ Vector((0, TOOL_POINT[weapon], 0))
            print('TIP', role, f, tuple(round(x, 3) for x in tip), 'r', round(Vector((tip.x, tip.y)).length * HEIGHT, 2), 'm',
                  'angle', round(math.degrees(math.atan2(tip.y, tip.x))))
    write(role, frames)
    w, a, r = times
    hit, done, end = parts or (w, w + a, w + a + r)
    TABLE[role] = {'weapon': weapon, 'hit': round(hit / n, 4), 'done': round(done / n, 4), 'end': round(end / n, 4)}


R_SHOULDER, L_SHOULDER = bone_at('RightArm'), bone_at('LeftArm')
CHEST = M + 'Spine2'


def pose(lib, src, p, out=None):
    now = bases(lib, src, p.get('frame', 0))
    fingers_from(now, GRIP_HELD, 'Right')
    hips = M + 'Hips'
    feet = {s: (world(now, M + s + 'Foot').translation.copy(), world(now, M + s + 'Foot').to_quaternion()) for s in ('Left', 'Right')}
    pivot = world(now, hips).translation.copy()
    yaw = Quaternion((0, 0, 1), math.radians(p.get('yaw', 0)))
    turn_world(now, hips, yaw, pivot)
    w = world(now, hips)
    shift = yaw @ Vector((*p.get('shift', (0, 0)), 0))          # the weight carried over one foot: the hips move, the feet stay
    m = Matrix.Translation(shift + Vector((0, 0, -p.get('drop', 0)))) @ w
    base = rest_rel[hips]
    now[hips] = base.inverted() @ m
    ahead, left = yaw @ Vector((1, 0, 0)), yaw @ Vector((0, 1, 0))
    for name, share in (('Spine', .3), ('Spine1', .35), ('Spine2', .35)):
        turn_world(now, M + name, Quaternion(left, math.radians(p.get('lean', 0)) * share))
        turn_world(now, M + name, Quaternion(Vector((0, 0, 1)), math.radians(p.get('twist', 0)) * share))
        turn_world(now, M + name, Quaternion(ahead, math.radians(p.get('tilt', 0)) * share))
    if p.get('look'):
        turn_world(now, M + 'Neck', Quaternion(left, math.radians(p['look'])))
    if p.get('gaze'):
        # The head turns back against a body turned side-on, so the eyes stay on the mark (degrees, to his left).
        turn_world(now, M + 'Neck', Quaternion(Vector((0, 0, 1)), math.radians(p['gaze'])))
    # The feet: where they stood, turned with the body when it spins.
    spin = p.get('spin_feet', True)
    for s in ('Left', 'Right'):
        at, q = feet[s]
        if spin:
            at = pivot + yaw @ (at - pivot)
            q = yaw @ q
        step = p.get(s[0].lower() + 'step')               # lstep, rstep: a foot set down elsewhere (x, y, lift, turn)
        if step:
            at = at + yaw @ Vector(step[:3])
            q = Quaternion((0, 0, 1), math.radians(step[3] if len(step) > 3 else 0)) @ q
        reach(now, M + s + 'UpLeg', M + s + 'Leg', M + s + 'Foot', at)
        hold_turn(now, M + s + 'Foot', q)
    # The arms reach marks given from each shoulder where it is now, in the frame the body is turned and bent to here
    # (not the source stance's own turn of the chest): x ahead, y to his left, z up.
    frame3 = (Quaternion(Vector((0, 0, 1)), math.radians(p.get('twist', 0))) @ yaw @ Quaternion(Vector((0, 1, 0)), math.radians(p.get('lean', 0)))).to_matrix()
    shoulder = lambda side: world(now, M + side + 'Arm').translation
    body3 = yaw.to_matrix()
    pole = frame3 @ Vector(p['elbow']) if p.get('elbow') else None
    if p.get('head') is not None:
        # The weapon's striking point is put on a mark given in the body's frame from the ground under him: the wrist
        # is moved until it lands there (a hammer's head in the ground, a spear's tip on the circle of the rules).
        goal, target = body3 @ Vector(p['head']), shoulder('Right') + frame3 @ Vector(p['hand'])
        for _ in range(6):
            reach(now, M + 'RightArm', M + 'RightForeArm', M + 'RightHand', target, pole)
            aim_tool(now, body3 @ Vector(p['way']), body3 @ Vector(p['face']) if p.get('face') else None)
            got = grip_now(now) @ Vector((0, p['tool'], 0))
            target = target + (goal - got)
        solved = frame3.inverted() @ (world(now, M + 'RightHand').translation - shoulder('Right'))
        if out is not None:
            out['hand'] = tuple(solved)
            out['miss'] = (goal - got).length
    elif p.get('hand') is not None:
        target = shoulder('Right') + frame3 @ Vector(p['hand'])
        reach(now, M + 'RightArm', M + 'RightForeArm', M + 'RightHand', target, pole)
    # The weapon's aim is given in the body's frame (turned with it, not bent with the chest): a slam ends in the ground ahead.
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
READY = dict(frame=0, yaw=0, lean=6, twist=0, drop=.0, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0), hand=(.10, .02, -.20),
             elbow=(-.3, -1, -.4), way=(1, 0, .25), face=None, left=None, look=0)
# The chain is one flow: each blow ends where the next begins, so the weapon that comes out of the fire of the last
# takes the same hand in the same place. Slash ends wound to the left (the backslash's start), the backslash ends with
# the blade trailing low to the right (the whirl's coil), the whirl ends with the spear up at the right shoulder (where
# the hammer is hauled from), the smash hauls out back to the ready stance (the slash's start).
SWORD_READY = dict(READY, way=(1, -.1, .45), face=(0, 1, 0))
LOADED_LEFT = dict(yaw=0, twist=34, hand=(.10, .26, .10), elbow=(0, -.6, -1), way=(-.2, 1, .35), face=(1, -.2, 0), lean=4, drop=.02, shift=(0, .02))
TRAIL_RIGHT = dict(yaw=-15, twist=-30, hand=(-.04, -.27, -.06), elbow=(0, -.2, -1), way=(-.35, -.95, -.05), face=(0, 0, 1), lean=8,
                   drop=.04, shift=(0, -.02), left=(.12, .22, -.08), lelbow=(0, .3, -1))
# Spear up at the right shoulder; the hammer is hauled from here.
SHOULDER = dict(yaw=0, twist=-8, hand=(.06, -.08, .02), elbow=(0, -1, -.3), way=(-.25, -.15, 1), face=(1, 0, 0), lean=4, drop=.02,
                shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0), left=None)

# Slash: the hips open first, the chest follows, the blade comes last, flat from his right to his left; the weight goes
# from the back foot to the front. 5 wind-up, 6 contact, 9 recovery: one clip frame a tick.
blow('Slash', (5, 6, 9), [
    (0, SWORD_READY),
    (5, dict(yaw=-20, twist=-36, hand=(-.04, -.22, .08), elbow=(-.2, -.4, -1), way=(-.35, -1, .35), face=(1, .2, 0), lean=2, drop=.03, shift=(-.03, -.02)), 'out'),
    (7, dict(yaw=2, twist=-12, hand=(.24, -.12, .0), way=(.85, -.5, .0), face=(.3, 1, 0), lean=12, drop=.06, shift=(.03, 0)), 'in'),
    (9, dict(yaw=16, twist=18, hand=(.25, .14, -.04), way=(.6, .8, -.08), face=(-.6, .6, 0), lean=16, drop=.07, shift=(.05, .01)), 'line'),
    (11, dict(yaw=20, twist=34, hand=(.14, .27, -.06), elbow=(0, -.6, -1), way=(-.25, 1, -.12), face=(-1, .2, 0), lean=16, drop=.07, shift=(.05, .02)), 'out'),
    (15, dict(yaw=14, twist=42, hand=(.08, .28, .04), way=(-.45, .9, .15), face=(-.2, -.2, 1), lean=10, drop=.05, shift=(.03, .02)), 'out'),
    (20, LOADED_LEFT, 'both'),
], STANCE, 'KeeperSword')
# Backslash: from the left, the back of the hand leads to his right; the hips turn back first, the blade trails out low.
blow('Backslash', (5, 6, 9), [
    (0, dict(SWORD_READY, **LOADED_LEFT)),
    (5, dict(yaw=16, twist=42, hand=(.08, .27, .14), way=(-.35, 1, .42), lean=2, drop=.03, shift=(-.02, .03)), 'out'),
    (7, dict(yaw=-2, twist=14, hand=(.25, .12, .02), way=(.7, .7, .0), face=(.6, -.7, 0), lean=12, drop=.06, shift=(.03, 0)), 'in'),
    (9, dict(yaw=-16, twist=-16, hand=(.26, -.12, -.02), elbow=(-.2, -.5, -1), way=(.8, -.6, -.06), face=(-.3, -1, 0), lean=14, drop=.07, shift=(.05, -.01)), 'line'),
    (11, dict(yaw=-22, twist=-34, hand=(.04, -.26, -.04), elbow=(-.2, -.4, -1), way=(-.3, -1, -.08), face=(-1, -.2, 0), lean=15, drop=.07, shift=(.05, -.03)), 'out'),
    (15, dict(yaw=-20, twist=-38, hand=(-.03, -.28, -.07), way=(-.4, -.92, -.08), face=(-.5, 0, 1), lean=11, drop=.05, shift=(.02, -.03)), 'out'),
    (20, dict(TRAIL_RIGHT, left=None), 'both'),
], STANCE, 'KeeperSword')

# Whirl: a full turn of the whole body to his left with the spear at arm's length trailing to his right, as a discus is
# thrown: the coil, then the hips lead, the chest follows, the spear head draws the ring. It runs past and a step of the
# right foot catches him. 8 wind-up, 8 contact (one full turn: 45 degrees a tick), 14 recovery. The clip ends facing
# where it began (360 degrees round): the game owns the yaw.
SPEAR_OUT = dict(hand=(-.03, -.31, -.01), elbow=(0, -.1, -1), way=(-.3, -1, .03), face=(0, 0, 1))
blow('Whirl', (8, 8, 14), [
    (0, dict(READY, **TRAIL_RIGHT)),
    (6, dict(SPEAR_OUT, yaw=-48, twist=-34, lean=12, drop=.09, shift=(-.02, -.04), look=6), 'out'),               # the coil, low
    (8, dict(yaw=-40, twist=-40, lean=12, drop=.09, shift=(0, -.02)), 'in'),                                          # the hips start
    (10, dict(yaw=10, twist=-36, drop=.08, lean=10, shift=(0, 0)), 'in'),
    (13, dict(yaw=150, twist=-22, drop=.07, lean=9), 'line'),
    (16, dict(yaw=320, twist=-8, drop=.07, lean=9), 'line'),
    (19, dict(yaw=372, twist=16, drop=.08, lean=12, hand=(.0, -.30, .0), way=(-.1, -1, .1), rstep=(.05, -.05, .05, 25), shift=(.02, -.02)), 'out'),   # runs past
    (22, dict(yaw=368, twist=12, drop=.07, lean=10, rstep=(.06, -.05, 0, 25), shift=(.03, -.03)), 'out'),                                         # the step lands
    (26, dict(yaw=362, twist=0, drop=.04, hand=(.04, -.18, -.02), way=(-.2, -.5, .85), face=(1, 0, 0), rstep=(.03, -.03, 0, 12), shift=(.01, -.01)), 'both'),
    (30, dict(SHOULDER, yaw=360), 'both'),
], STANCE, 'KeeperSpear')

# Smash: the hammer comes up at the right shoulder, is hauled far back over it in both hands as the body leans back
# and coils, then the whole body is thrown after it: the head lands in the ground 1.2 m ahead on the first tick of
# contact. Then the weight settles over it, and the haul out lifts it back. 13 wind-up, 4 contact, 24 recovery.
SMASH_READY = dict(READY, hand=(.10, .02, -.14), way=(.45, -.3, .9), face=(1, 0, 0), left=-.2, lelbow=(0, 1, -.4))    # the shaft clear of his head
blow('Smash', (13, 4, 24), [
    (0, dict(READY, **dict(SHOULDER, left=-.2, lelbow=(0, 1, -.2)))),
    (4, dict(hand=(.0, .02, .18), elbow=(0, -1, .2), way=(-.55, .05, .85), face=(0, 0, 1), lean=-10, twist=-14, shift=(-.03, 0), look=-6, lelbow=(0, 1, .2)), 'out'),
    (8, dict(hand=(-.06, .08, .28), elbow=(0, -1, .4), way=(-.8, .05, .58), lean=-22, twist=-22, drop=.0, shift=(-.05, -.01), look=-10, lelbow=(0, 1, .3)), 'out'),   # the top
    (10, dict(hand=(-.05, .09, .29), way=(-.75, .04, .64), lean=-20, twist=-18, shift=(-.04, -.01)), 'both'),                                                      # hangs there
    (12, dict(hand=(.20, .10, .24), elbow=(-.2, -1, .2), way=(.55, 0, .83), face=(0, 0, -1), lean=12, twist=-4, drop=.06, shift=(.02, 0), look=4, lelbow=(-.2, 1, 0)), 'in'),
    (13, dict(head=(.54, .02, .09), way=(.86, 0, -.5), face=(0, 0, -1), elbow=(-.2, -1, -.2), lean=36, twist=4, drop=.14, shift=(.08, 0), lstep=(.05, 0, 0), look=14, lelbow=(.25, 1, -.3)), 'in'),   # the left elbow ahead, clear of the cloak
    (16, dict(head=(.55, .02, .07), lean=40, drop=.17, shift=(.10, 0), look=12), 'out'),                     # into the stone, the weight follows
    (20, dict(head=(.54, .02, .14), lean=33, drop=.12, shift=(.08, 0), look=8), 'both'),                     # the rebound
    (25, dict(head=(.47, .02, .12), lean=24, drop=.09, shift=(.04, 0), lstep=(.03, 0, 0), look=2, twist=-6, lelbow=(.5, 1, -.3)), 'both'),   # he rises over it
    (31, dict(head=(.40, .0, .30), way=(.55, -.1, -.1), lean=16, drop=.06, shift=(.02, 0), lstep=(.01, 0, 0), twist=-10, lelbow=(.5, 1, -.3)), 'both'),   # the haul out
    (36, dict(hand=(.14, .0, -.08), way=(.5, -.1, .7), face=(1, 0, 0), lean=10, drop=.03, twist=-6, lstep=(0, 0, 0), shift=(0, 0)), 'both'),
    (41, dict(SMASH_READY), 'both'),
], STANCE, 'KeeperHammer')

# Lunge: the spear drawn back, then thrust ahead in both hands as the body dashes: a long stride, the back leg
# trailing and lifting while he flies, then it comes through. 5, 18, 14.
LUNGE_READY = dict(READY, hand=(.08, -.06, -.22), way=(.45, -.15, 1), face=(1, 0, 0), left=.22)    # the shaft clear of his face
blow('Lunge', (5, 18, 14), [
    (0, LUNGE_READY),
    (5, dict(hand=(-.06, -.10, -.18), elbow=(-.4, -1, -.3), way=(1, .35, .12), face=(0, 0, -1), lean=2, drop=.05, twist=-32, shift=(-.04, 0), left=.22, lelbow=(0, 1, -.5)), 'out'),
    (8, dict(hand=(.36, .06, -.10), lean=26, drop=.09, twist=18, way=(1, 0, .02), shift=(.06, 0), lstep=(.12, 0, 0), rstep=(-.08, 0, 0)), 'in'),
    (16, dict(hand=(.38, .06, -.10), lean=30, drop=.10, twist=22, rstep=(-.11, 0, .04)), 'line'),
    (23, dict(hand=(.39, .06, -.11), lean=32, drop=.10, twist=24, rstep=(-.13, 0, .08)), 'line'),
    (28, dict(hand=(.30, .04, -.14), lean=20, drop=.06, twist=10, shift=(.03, 0), lstep=(.08, 0, 0), rstep=(.0, 0, .03)), 'out'),
    (37, LUNGE_READY, 'both'),
], STANCE, 'KeeperSpear')

# Plunge: in the air the hammer goes up high in both hands (the rise, held while he hangs and falls)...
UP_HIGH = dict(hand=(.0, .10, .30), elbow=(0, -1, .4), way=(-.45, 0, .9), face=(0, 0, 1), lean=-14, left=-.2, lelbow=(0, 1, .3), look=6)
blow('PlungeRise', (7, 0, 0), [
    (0, dict(SMASH_READY, frame=0)),
    (2, dict(hand=(.08, -.12, .10), elbow=(0, -1, -.2), way=(-.1, -.3, 1), face=(1, 0, 0), lean=-4, look=4, frame=0), 'out'),
    (4, dict(UP_HIGH, frame=0), 'both'),
    (7, dict(UP_HIGH, frame=0, lean=-17, way=(-.55, 0, .83)), 'both'),
], ('ual1', 'Jump_Loop'), 'KeeperHammer', (7, 7, 7))
# ...and on landing slams it down ahead: the head is in the ground on the landing tick, it digs in over the contact; the weight
# sinks over it, then he hauls it out. 3 contact, 22 recovery (its wind-up is the fall).
blow('PlungeLand', (0, 3, 22), [
    # It lands in the ground on the landing tick: the swing down happened in the fall.
    (0, dict(READY, head=(.52, .02, .09), way=(.82, 0, -.57), face=(0, 0, -1), elbow=(-.2, -1, -.2), lean=30, drop=.06, shift=(.06, 0), look=14, left=-.05, lelbow=(.3, 1, -.6), frame=2), 'in'),   # hands closer: the left stays off his back
    (4, dict(head=(.53, .02, .07), lean=33, drop=.08, shift=(.07, 0), frame=3), 'out'),
    (8, dict(head=(.52, .02, .14), lean=28, drop=.06, shift=(.06, 0), frame=5, lelbow=(.3, 1, .3)), 'both'),                    # the rebound
    (13, dict(head=(.50, .02, .10), lean=22, drop=.05, shift=(.04, 0), frame=7, look=4, lelbow=(.5, 1, .6)), 'both'),
    (18, dict(head=(.40, .0, .30), way=(.55, -.1, -.1), lean=14, drop=.03, shift=(.02, 0), frame=9), 'both'),   # the haul out
    (25, dict(SMASH_READY, frame=10), 'both'),
], ('ual1', 'Jump_Land'), 'KeeperHammer')

# Dawn: he sinks and gathers both hands to the chest, rises with them to the brow, then throws them open wide and
# up: the light. The arms keep opening, then he sinks back. 24, 3, 30.
blow('Dawn', (24, 3, 30), [
    (0, dict(READY)),
    (8, dict(hand=(.16, .12, -.04), elbow=(0, -1, -.6), way=(.3, 0, 1), left=(.16, -.12, -.04), lelbow=(0, 1, -.6), lean=18, drop=.08, look=14), 'out'),   # gathered, bowed
    (18, dict(hand=(.15, .10, .05), elbow=(0, -1, -.5), left=(.15, -.10, .05), lelbow=(0, 1, -.5), lean=10, drop=.06, look=6), 'both'),
    (24, dict(hand=(.12, .08, .14), elbow=(0, -1, -.4), left=(.12, -.08, .14), lelbow=(0, 1, -.4), lean=4, drop=.07, look=0), 'in'),        # pressed to the brow
    (27, dict(hand=(.10, -.28, .10), elbow=(0, 0, -1), way=(0, -.6, 1), left=(.10, .28, .10), lelbow=(0, 0, -1), lean=-9, drop=.01, look=-14), 'in'),   # thrown open
    (33, dict(hand=(.06, -.29, .15), left=(.06, .29, .15), lean=-12, drop=.0, look=-16), 'out'),
    (45, dict(hand=(.08, -.29, .07), left=(.08, .29, .07), lean=-6, drop=.04, look=-8), 'both'),
    (57, dict(READY), 'both'),
], ('ual1', 'Idle_Loop'), None)


# ---------------------------------------------------------------- the holds and the longer chain (design decision 18)
# Each clip is one frame a rule tick, as the blows above: wind-up, contact, recovery. Angles turn to his left; a weapon's
# `way` is in the body's frame turned by `yaw`, so a body turned side-on aims ahead with a `way` turned back by as much.

def turned(way, deg):
    """A way given in the world ahead, put into the frame of a body turned `deg` to his left."""
    a = math.radians(-deg)
    x, y, z = way
    return (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)


# Throw: the spear drawn back over the right shoulder as the body turns side-on, the weight sinks onto the back foot and
# the left arm points at the mark. The rules hold the tick before release while the button stays down (up to .8 s): the
# last frames of the wind-up are one aim pose that barely breathes. On release the hips open first, the chest follows,
# the arm whips through last and the rear foot steps through after it. 10 wind-up, 1 contact, 14 recovery.
AIM_YAW = -42
THROW_AIM = dict(yaw=AIM_YAW, twist=-26, lean=-10, drop=.07, shift=(-.06, -.01), lstep=(.13, .05, 0, 12), rstep=(-.01, -.01, 0, -20),
                 hand=(-.14, -.09, .16), elbow=(-.1, -1, -.3), way=turned((1, 0, .3), AIM_YAW), face=(0, 0, 1),
                 left=(.10, .27, .03), lelbow=(0, .4, -1), look=-2, gaze=46)
blow('Throw', (10, 1, 14), [
    (0, dict(READY, **SHOULDER, gaze=0)),
    (4, dict(yaw=-22, twist=-14, lean=-3, drop=.04, shift=(-.03, 0), lstep=(.07, .03, .02, 6), hand=(-.06, -.10, .10), elbow=(-.1, -1, -.3),
             way=turned((.9, 0, .4), -22), face=(0, 0, 1), left=(.14, .2, -.06), lelbow=(0, .6, -1), gaze=24), 'out'),
    (7, dict(THROW_AIM), 'out'),                                                     # the aim: coiled, still readable
    (9, dict(THROW_AIM, hand=(-.15, -.09, .165), lean=-11, drop=.075, twist=-27), 'both'),   # held here while the button is down
    (10, dict(yaw=-6, twist=6, lean=10, drop=.07, shift=(.03, 0), hand=(.22, -.06, .16), elbow=(0, -1, -.4), way=turned((1, 0, .12), -6),
              left=(-.02, .2, -.18), lelbow=(0, .3, -1), look=4, gaze=8, rstep=(-.01, -.01, .03, -10)), 'in'),   # the release: hips open, the arm whips
    (11, dict(yaw=12, twist=22, lean=24, drop=.08, shift=(.08, 0), hand=(.30, .04, -.02), way=(1, .12, -.04), face=(0, -1, 0),
              left=(-.08, .16, -.22), gaze=-6, rstep=(.02, -.02, .07, 0)), 'out'),
    (14, dict(yaw=16, twist=30, lean=26, drop=.09, shift=(.11, 0), hand=(.22, .12, -.14), way=(.85, .35, .1), lstep=(.13, .05, 0, 12),
              rstep=(.20, -.03, 0, 10), gaze=-10), 'out'),                              # the rear foot steps through
    (19, dict(yaw=8, twist=12, lean=14, drop=.05, shift=(.07, 0), hand=(.12, .04, -.18), way=(.7, .1, .4), face=(1, 0, 0),
              left=(.06, .14, -.22), lstep=(.08, .03, 0, 6), rstep=(.10, -.02, 0, 6), gaze=-2), 'both'),
    (25, dict(SHOULDER, yaw=0, gaze=0, left=None), 'both'),
], STANCE, 'KeeperSpear')

# Crack: heavier than the smash and another shape. The hammer starts low in front, goes round the right side and up in
# one great circle; at its top he leaves the ground arched back; he comes down with a long stride and throws the whole
# body after it, the head into the stone 1.6 m ahead, the hips sunk low over the front knee. 12 wind-up, 4, 22.
blow('Crack', (12, 4, 22), [
    (0, dict(READY, hand=(.12, -.04, -.20), elbow=(-.3, -1, -.4), way=(.7, .15, -.6), face=(1, 0, 0), left=-.2, lelbow=(0, 1, -.4), lean=12, drop=.06, gaze=0)),
    (3, dict(yaw=-28, twist=-34, hand=(.02, -.24, -.02), elbow=(0, -1, -.5), way=(-.1, -.75, .65), face=(0, -.3, 1), lean=4, drop=.09,
             shift=(-.02, -.02), lelbow=(0, 1, -.2)), 'out'),                          # round the right side
    (6, dict(yaw=-18, twist=-28, hand=(-.02, -.10, .26), elbow=(0, -1, .3), way=(-.5, -.3, .8), face=(0, 0, 1), lean=-14, drop=-.02,
             shift=(-.03, -.01), lstep=(.05, .02, .03), rstep=(0, 0, .02), lelbow=(0, 1, .2), look=-6), 'both'),
    (9, dict(yaw=-6, twist=-12, hand=(-.06, .06, .30), elbow=(0, -1, .4), way=(-.85, 0, .5), lean=-27, drop=-.06, shift=(-.04, 0),
             lstep=(.12, .03, .08), rstep=(-.03, 0, .07), look=-12), 'out'),          # the top: off the ground, arched
    (10, dict(hand=(-.06, .07, .31), lean=-28, drop=-.06, lstep=(.15, .03, .07)), 'both'),
    (11, dict(yaw=0, twist=-2, hand=(.22, -.05, .24), elbow=(-.2, -1, .2), way=(.6, -.2, .8), face=(0, 0, -1), lean=14, drop=.05,
              shift=(.04, 0), lstep=(.22, .03, .02), rstep=(-.07, -.01, 0), look=6, lelbow=(-.2, 1, 0)), 'in'),
    (12, dict(head=(.73, .0, .09), way=(.9, 0, -.45), face=(0, 0, -1), elbow=(-.2, -1, -.2), lean=54, twist=4, drop=.12, shift=(.18, 0),
              lstep=(.24, .03, 0), rstep=(-.17, -.01, 0), look=18, lelbow=(.25, 1, -.3)), 'in'),   # into the stone
    (16, dict(head=(.74, .0, .06), lean=57, drop=.14, shift=(.19, 0), look=14), 'out'),
    (21, dict(head=(.72, .0, .14), lean=50, drop=.11, shift=(.17, 0), look=10), 'both'),                    # the rebound
    (27, dict(head=(.62, .0, .12), lean=36, drop=.09, shift=(.13, 0), lstep=(.17, .02, 0), rstep=(-.10, 0, 0), twist=-4, look=4), 'both'),
    (32, dict(head=(.45, .0, .32), way=(.55, -.1, -.1), lean=18, drop=.07, shift=(.04, 0), lstep=(.07, .01, 0), rstep=(-.01, 0, 0), twist=-10, lelbow=(.5, 1, -.3), look=0), 'both'),
    (38, dict(SMASH_READY, lstep=(0, 0, 0), rstep=(0, 0, 0), shift=(0, 0), drop=.02), 'both'),
], STANCE, 'KeeperHammer')

# Thrust: the spear chambered at the right hip in both hands, the rear shoulder drawn back; the hips snap round, and the
# rear hand drives the shaft straight out through the front one. The feet stay: no lunge, the rear heel lifts. 6, 5, 12.
SPEAR_HIP = dict(hand=(-.10, -.07, -.21), elbow=(-.2, -1, -.4), way=(1, .06, .06), face=(0, 0, -1), left=.27, lelbow=(0, 1, -.6))
blow('Thrust', (6, 5, 12), [
    (0, dict(LUNGE_READY, gaze=0)),
    (4, dict(SPEAR_HIP, yaw=-26, twist=-22, lean=4, drop=.07, shift=(-.04, 0), lstep=(.09, .03, 0, 8), way=turned((1, .02, .06), -26), gaze=20), 'out'),
    (6, dict(hand=(-.10, -.10, -.20), twist=-27, yaw=-28, drop=.08, way=turned((1, .02, .05), -28), gaze=22), 'both'),   # coiled
    (7, dict(hand=(.18, -.02, -.15), yaw=-6, twist=6, lean=14, shift=(.04, 0), way=turned((1, 0, .03), -6), gaze=4), 'in'),
    (8, dict(hand=(.35, .05, -.12), yaw=6, twist=20, lean=21, drop=.08, shift=(.08, 0), rstep=(0, 0, .02, 0), way=(1, 0, .02), gaze=-6), 'out'),
    (11, dict(hand=(.37, .06, -.12), yaw=8, twist=24, lean=23, shift=(.09, 0), rstep=(0, 0, .03, 0)), 'line'),   # the rear hand pushes on
    (15, dict(hand=(.16, -.02, -.18), yaw=0, twist=8, lean=12, shift=(.04, 0), rstep=(0, 0, 0, 0), gaze=0), 'out'),
    (23, dict(LUNGE_READY, gaze=0, yaw=0, twist=0, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
], STANCE, 'KeeperSpear')

# Rise: from low at his left, crouched and wound to the left, the blade rises across him to high at his right as the
# legs push him up onto the toes: hips first, then the chest, then the arm. 6, 5, 12.
blow('Rise', (6, 5, 12), [
    (0, dict(SWORD_READY, gaze=0)),
    (5, dict(yaw=22, twist=34, lean=22, drop=.13, shift=(0, .03), lstep=(.05, .02, 0), hand=(.10, .22, -.25), elbow=(0, -.3, -1),
             way=(-.2, .7, -.65), face=(.2, -.4, .8), gaze=-14), 'out'),               # low at the left, coiled
    (6, dict(drop=.14, hand=(.12, .23, -.25), lean=24), 'both'),
    (7, dict(yaw=4, twist=6, lean=10, drop=.06, shift=(.02, 0), hand=(.28, .02, -.06), elbow=(-.2, -.5, -1), way=(.85, -.2, .5), face=(0, -.7, .7), gaze=-2), 'in'),
    (9, dict(yaw=-16, twist=-22, lean=-8, drop=-.02, shift=(.02, -.01), hand=(.14, -.18, .24), elbow=(0, -1, -.2), way=(.2, -.6, .8),
             face=(-.3, -.6, .5), rstep=(0, 0, .03), look=-8, gaze=10), 'line'),
    (11, dict(yaw=-22, twist=-30, lean=-13, drop=-.03, hand=(.05, -.20, .30), way=(-.15, -.5, .85), face=(-.6, -.5, 0), rstep=(0, 0, .04), look=-12, gaze=14), 'out'),
    (15, dict(yaw=-18, twist=-24, lean=-6, drop=0, hand=(.02, -.18, .26), rstep=(0, 0, .01), look=-6, gaze=8), 'out'),
    (23, dict(SWORD_READY, gaze=0, yaw=0, twist=0, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
], STANCE, 'KeeperSword')

# Sweep: out of the roll he stays down, wound to his right, and turns once round to his left with the blade at shin height,
# low on wide knees; it runs on a little past the turn and he rises. 6, 5 (the whole turn: 72 degrees a tick), 14.
LOW_OUT = dict(hand=(.04, -.20, -.26), elbow=(0, -.4, -1), way=(.25, -1, -.32), face=(1, 0, 0))
blow('Sweep', (6, 5, 14), [
    (0, dict(READY, hand=(.06, -.16, -.24), way=(.6, -.6, -.2), face=(1, 0, 0), lean=22, drop=.11, lstep=(.08, .02, 0), rstep=(-.08, -.02, 0), gaze=0)),
    (5, dict(LOW_OUT, yaw=-46, twist=-30, lean=36, drop=.15, shift=(-.02, -.02), lstep=(.15, .03, 0), rstep=(-.14, -.03, 0), left=(.10, .2, -.2), lelbow=(0, 1, -.6), gaze=20), 'out'),
    (6, dict(yaw=-40, drop=.16), 'both'),
    (7, dict(yaw=40, twist=-26, drop=.16, lean=34, shift=(0, 0)), 'line'),
    (8, dict(yaw=125, twist=-24), 'line'),
    (9, dict(yaw=210, twist=-22), 'line'),
    (10, dict(yaw=290, twist=-20), 'line'),
    (11, dict(yaw=340, twist=-14, drop=.15), 'line'),
    (14, dict(yaw=372, twist=8, drop=.13, lean=26, hand=(.10, -.12, -.24), way=(.3, -1, -.1), left=(.12, .24, -.10), gaze=-6), 'out'),   # runs past
    (19, dict(yaw=364, twist=2, drop=.12, lean=18, hand=(.10, -.04, -.22), way=(.8, -.4, .2), lstep=(.05, .03, 0), rstep=(-.03, -.02, 0), gaze=0), 'both'),
    (25, dict(SWORD_READY, yaw=360, twist=0, gaze=0, left=None, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
], STANCE, 'KeeperSword')

# Launch: he sinks deep with the blade low at his right, then the legs fire and the blade rises before him to straight up,
# carrying him off the ground (the rules make him jump on the first tick of contact); in the air the knees tuck and the
# blade comes down to the air guard. 8, 4, 16.
AIR_READY = dict(hand=(.12, -.04, -.05), elbow=(-.3, -1, -.4), way=(1, -.2, .3), face=(0, 1, 0), lean=8, drop=0, yaw=0, twist=0,
                 lstep=(.06, .0, .12), rstep=(-.02, .0, .15), left=None, gaze=0, look=0)
blow('Launch', (8, 4, 16), [
    (0, dict(SWORD_READY, gaze=0)),
    (6, dict(yaw=-18, twist=-30, lean=26, drop=.16, shift=(-.02, -.01), lstep=(.07, .03, 0), hand=(.04, -.20, -.24), elbow=(0, -.5, -1),
             way=(.25, -.75, -.6), face=(0, 0, 1), gaze=16), 'out'),
    (8, dict(drop=.18, lean=28, hand=(.06, -.20, -.25)), 'both'),
    (9, dict(yaw=0, twist=0, lean=6, drop=-.02, shift=(.03, 0), hand=(.30, -.05, .04), elbow=(-.2, -1, -.4), way=(.9, 0, .4), face=(0, 0, 1),
             rstep=(0, 0, .05), lstep=(.07, .03, .02), gaze=0), 'in'),
    (10, dict(lean=-8, drop=-.04, hand=(.20, .0, .25), way=(.35, 0, .95), face=(-1, 0, .2), lstep=(.07, .02, .07), rstep=(-.02, 0, .11), look=-10), 'out'),
    (12, dict(lean=-14, drop=-.04, hand=(.08, .0, .32), way=(-.1, 0, 1), lstep=(.06, 0, .13), rstep=(-.04, 0, .17), look=-14), 'out'),   # straight up, tucked
    (18, dict(lean=0, hand=(.10, -.05, .18), way=(.6, -.2, .7), face=(0, 1, 0), lstep=(.07, 0, .14), rstep=(-.02, 0, .18), look=-4), 'both'),
    (28, dict(AIR_READY), 'both'),
], STANCE, 'KeeperSword')

# The air chain: three cuts while the rules hold him up, the knees tucked and swinging against the cut so the hips lead.
# Air1 flat from his right to his left, Air2 back from the left rising to the right, Air3 overhead straight down. 5, 5, 8.
AIR = ('ual1', 'Jump_Loop')
blow('Air1', (5, 5, 8), [
    (0, dict(AIR_READY, frame=0)),
    (4, dict(yaw=-26, twist=-40, lean=2, hand=(-.03, -.26, .08), elbow=(-.2, -.4, -1), way=(-.4, -1, .15), face=(1, .2, 0),
             lstep=(.10, .02, .10), rstep=(.02, -.02, .13), gaze=14), 'out'),
    (5, dict(twist=-42, hand=(-.04, -.27, .08)), 'both'),
    (7, dict(yaw=4, twist=0, lean=12, hand=(.30, -.04, .02), elbow=(-.2, -1, -.6), way=(.95, -.1, 0), face=(0, 1, 0),
             lstep=(.04, 0, .13), rstep=(-.04, 0, .15), gaze=0), 'in'),
    (10, dict(yaw=26, twist=38, lean=14, hand=(.12, .26, -.02), elbow=(0, -.6, -1), way=(-.3, 1, -.05), face=(-1, .2, 0),
              lstep=(.0, .02, .14), rstep=(-.08, -.02, .12), gaze=-14), 'out'),
    (14, dict(yaw=22, twist=40, lean=10, hand=(.08, .27, .04), way=(-.45, .9, .12), gaze=-12), 'out'),
    (18, dict(AIR_READY, yaw=10, twist=24, hand=(.10, .2, .06), way=(-.2, 1, .3), face=(1, -.2, 0), gaze=-6), 'both'),
], AIR, 'KeeperSword')
blow('Air2', (5, 5, 8), [
    (0, dict(AIR_READY, yaw=10, twist=24, hand=(.10, .2, .06), way=(-.2, 1, .3), face=(1, -.2, 0), gaze=-6, frame=0)),
    (4, dict(yaw=28, twist=46, lean=4, hand=(.05, .27, .02), elbow=(0, -.6, -1), way=(-.4, .9, -.25), face=(1, -.2, .4),
             lstep=(-.02, .03, .14), rstep=(-.06, -.01, .10), gaze=-16), 'out'),
    (5, dict(twist=48, hand=(.05, .28, .01)), 'both'),
    (7, dict(yaw=0, twist=6, lean=12, hand=(.30, .06, .06), elbow=(-.2, -.6, -1), way=(.85, .3, .3), face=(0, -.8, .5),
             lstep=(.06, 0, .12), rstep=(-.02, 0, .15), gaze=0), 'in'),
    (10, dict(yaw=-28, twist=-38, lean=4, hand=(.06, -.25, .16), elbow=(-.2, -1, -.2), way=(-.2, -.8, .6), face=(-.5, -.3, .6),
              lstep=(.10, .02, .10), rstep=(.04, -.02, .14), gaze=16), 'out'),
    (14, dict(yaw=-24, twist=-36, lean=2, hand=(.02, -.24, .20), way=(-.35, -.6, .7), gaze=14), 'out'),
    (18, dict(AIR_READY, yaw=-8, twist=-12, hand=(.06, -.10, .20), way=(-.3, -.3, .9), face=(1, 0, 0), gaze=6), 'both'),
], AIR, 'KeeperSword')
blow('Air3', (5, 5, 8), [
    (0, dict(AIR_READY, yaw=-8, twist=-12, hand=(.06, -.10, .20), way=(-.3, -.3, .9), face=(1, 0, 0), gaze=6, frame=0)),
    (4, dict(yaw=0, twist=-6, lean=-24, hand=(.0, -.05, .32), elbow=(0, -1, .3), way=(-.65, -.05, .75), face=(.75, 0, .65),
             lstep=(.10, .02, .10), rstep=(.06, -.02, .12), look=-10, gaze=0), 'out'),      # high over the head, arched
    (5, dict(lean=-26, hand=(-.01, -.05, .32)), 'both'),
    (7, dict(lean=18, twist=0, hand=(.30, -.02, .14), elbow=(-.2, -1, 0), way=(1, 0, .15), face=(0, 0, -1), lstep=(.04, 0, .08),
             rstep=(-.04, 0, .10), look=6), 'in'),
    (10, dict(lean=36, hand=(.24, .0, -.20), elbow=(-.3, -1, -.4), way=(.45, 0, -.88), face=(-.88, 0, -.45), lstep=(-.04, 0, .03),
              rstep=(-.10, 0, .07), look=14), 'out'),                                    # folded over it, the legs thrown back
    (14, dict(lean=30, hand=(.22, .0, -.20), way=(.5, -.1, -.85), look=10), 'out'),
    (18, dict(AIR_READY, lean=14, hand=(.14, -.04, -.12), way=(1, -.2, -.1)), 'both'),
], AIR, 'KeeperSword')

# Storm: four stabs of the spear from the hip on the spot, one to each window of the rules (6 ticks: out, held, back),
# each to a slightly other height so the four read apart, the hips pumping with each; then the last thrust carries him
# 4 m in the lunge's long stride, and a step catches him. 8 wind-up, 34 contact (4 x 6 stabs, 10 carry), 16 recovery.
STAB_AT = [(.36, .0, -.12, .02), (.35, -.03, -.04, .14), (.35, .04, -.18, -.10), (.37, -.03, -.09, .04)]
storm = [
    (0, dict(LUNGE_READY, gaze=0)),
    (6, dict(SPEAR_HIP, yaw=-26, twist=-22, lean=6, drop=.08, shift=(-.04, 0), lstep=(.10, .03, 0, 8), rstep=(-.02, -.01, 0), way=turned((1, .02, .06), -26), gaze=20), 'out'),
    (8, dict(hand=(-.10, -.10, -.20), twist=-26, yaw=-28, way=turned((1, .02, .05), -28), gaze=22), 'both'),
]
for k, (x, y, z, rise) in enumerate(STAB_AT):
    s = 8 + 6 * k
    storm += [
        (s + 1, dict(hand=(x, y, z), yaw=4, twist=16 + 2 * k, lean=18, drop=.08, shift=(.06, 0), way=(1, 0, rise), rstep=(-.02, -.01, .02), gaze=-4), 'out'),
        (s + 2, dict(hand=(x + .02, y, z), lean=20, shift=(.07, 0)), 'line'),
        (s + 4, dict(hand=(-.03, -.05, -.18), yaw=-18, twist=-14, lean=10, shift=(0, 0), way=turned((1, .02, .05), -18), rstep=(-.02, -.01, 0), gaze=14), 'out'),
    ]
storm += [
    (33, dict(hand=(.36, .06, -.10), yaw=0, twist=18, lean=26, drop=.09, way=(1, 0, .02), shift=(.06, 0), lstep=(.12, 0, 0), rstep=(-.08, 0, 0), gaze=0), 'in'),
    (37, dict(hand=(.38, .06, -.10), lean=30, drop=.10, twist=22, rstep=(-.12, 0, .05)), 'line'),
    (42, dict(hand=(.39, .06, -.11), lean=32, drop=.10, twist=24, rstep=(-.13, 0, .08)), 'line'),
    (46, dict(hand=(.30, .04, -.14), lean=20, drop=.06, twist=10, shift=(.03, 0), lstep=(.08, 0, 0), rstep=(.0, 0, .03)), 'out'),   # the step catches him
    (58, dict(LUNGE_READY, gaze=0, yaw=0, twist=0, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
]
blow('Storm', (8, 34, 16), storm, STANCE, 'KeeperSpear')

# Wheel: the fire wheel. The blade held out flat at his right, the left arm out at the other side, he turns to his left
# a full turn every 12 ticks, six turns over the 72 of contact, stepping foot after foot so he can walk as he turns; the
# chest leads the hips a little. It ends facing where it began (6 x 360 degrees): the game owns the yaw. 8, 72, 14.
WHEEL_OUT = dict(hand=(.03, -.30, -.04), elbow=(0, -.2, -1), way=(-.2, -1, .04), face=(1, 0, 0), left=(.02, .27, -.03), lelbow=(0, .2, -1))
wheel = [
    (0, dict(SWORD_READY, gaze=0)),
    (6, dict(WHEEL_OUT, yaw=-50, twist=-30, lean=10, drop=.10, shift=(0, -.02), lstep=(.03, .02, 0), rstep=(-.02, -.02, 0), gaze=26), 'out'),
    (8, dict(yaw=0, twist=-8, drop=.09, gaze=0), 'in'),
]
for t in range(11, 81, 3):
    phase = (t - 8) % 12
    wheel.append((t, dict(yaw=(t - 8) * 30, twist=12 if t < 80 else 4, lean=9, drop=.09 if phase in (0, 6) else .07,
                          lstep=(.03, .02, .05 if phase == 3 else 0), rstep=(-.02, -.02, .05 if phase == 9 else 0),
                          shift=(0, .02 if phase == 9 else -.02 if phase == 3 else 0)), 'line'))
wheel += [
    (85, dict(yaw=2180, twist=10, drop=.10, lean=12, hand=(.08, -.24, -.10), way=(.3, -1, -.1), lstep=(.05, .03, 0), rstep=(-.03, -.02, 0), shift=(0, 0)), 'out'),
    (89, dict(yaw=2166, twist=4, drop=.06, lean=8, hand=(.10, -.10, -.18), way=(.8, -.4, .2), left=(.08, .18, -.2)), 'both'),
    (94, dict(SWORD_READY, yaw=2160, twist=0, gaze=0, left=None, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
]
blow('Wheel', (8, 72, 14), wheel, STANCE, 'KeeperSword')


# ---------------------------------------------------------------- the weapons' own blows (keeper-weapons)
# The blows each weapon lacked, so every press of every weapon has its own motion: the hammer's heave (its second tap),
# ram (on the run) and upswing (out of a roll), and the spear's dive from the air (its rise and its landing).

# Heave: the hammer coiled far round to his right at the waist in both hands, then swung flat round in front of him to
# his left, the hips leading, the weight going over the left foot; it runs on past and he turns back. 10, 5, 18.
blow('Heave', (10, 5, 18), [
    (0, dict(SMASH_READY, gaze=0)),
    (6, dict(yaw=-40, twist=-30, lean=8, drop=.09, shift=(-.03, -.02), lstep=(.06, .03, 0, 10), hand=(-.02, -.22, -.12), elbow=(0, -1, -.4),
             way=turned((-.55, -.8, .15), -40), face=turned((1, 0, 0), -40), left=-.2, lelbow=(0, 1, -.4), gaze=24), 'out'),
    (9, dict(yaw=-46, twist=-36, hand=(-.04, -.23, -.12), way=turned((-.6, -.78, .15), -46), face=turned((1, 0, 0), -46), gaze=28), 'both'),   # coiled
    (10, dict(yaw=-8, twist=-4, lean=12, drop=.10, shift=(.02, 0), hand=(.26, -.12, -.12), elbow=(-.2, -1, -.4), way=turned((.75, -.65, 0), -8),
              face=turned((.65, .75, 0), -8), gaze=6), 'in'),
    (12, dict(yaw=18, twist=18, lean=16, drop=.11, shift=(.05, 0), hand=(.32, .04, -.12), way=turned((1, .05, 0), 18), face=turned((0, 1, 0), 18), gaze=-6), 'line'),
    (15, dict(yaw=42, twist=36, lean=12, drop=.10, shift=(.04, .02), hand=(.18, .24, -.10), way=turned((.1, 1, .05), 42), face=turned((-1, .1, 0), 42),
              rstep=(.04, -.02, .02, 20), gaze=-20), 'out'),
    (20, dict(yaw=48, twist=36, lean=8, drop=.08, hand=(.14, .24, -.06), way=turned((-.3, .9, .25), 48), gaze=-22), 'out'),    # runs on past
    (26, dict(yaw=22, twist=14, lean=6, drop=.05, hand=(.16, .02, -.14), way=turned((.6, -.2, .6), 22), face=(1, 0, 0), rstep=(0, 0, 0, 0), gaze=-8), 'both'),
    (33, dict(SMASH_READY, yaw=0, twist=0, gaze=0, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
], STANCE, 'KeeperHammer')

# Ram: the hammer's haft across his chest in both hands, the head high at his left, the right shoulder turned ahead; he
# drives through in long low strides (the rules carry him 5 m over the contact), then the recoil and the hammer back. 4, 12, 18.
RAM_HOLD = dict(hand=(.14, -.08, -.14), elbow=(0, -1, -.6), face=turned((1, 0, 0), -38), left=-.3, lelbow=(0, 1, -.5))
blow('Ram', (4, 12, 18), [
    (0, dict(SMASH_READY, gaze=0)),
    (4, dict(RAM_HOLD, yaw=-30, twist=-20, lean=14, drop=.10, shift=(-.04, 0), hand=(.06, -.14, -.18), way=turned((.2, .6, .75), -30),
             lstep=(.10, .02, 0), rstep=(-.08, 0, 0), gaze=20), 'out'),
    (6, dict(RAM_HOLD, yaw=-38, twist=-26, lean=30, drop=.12, shift=(.06, 0), way=turned((.25, .55, .8), -38), lstep=(.14, 0, 0), rstep=(-.14, 0, .06), gaze=30), 'in'),
    (11, dict(lean=32, drop=.13, lstep=(-.10, 0, .08), rstep=(.12, 0, 0)), 'line'),
    (16, dict(lean=32, drop=.12, lstep=(.14, 0, 0), rstep=(-.12, 0, .07)), 'line'),
    (20, dict(yaw=-20, twist=-10, lean=18, drop=.09, shift=(.03, 0), lstep=(.08, 0, 0), rstep=(-.04, 0, 0), gaze=12), 'out'),   # the recoil
    (26, dict(yaw=-6, twist=-4, lean=8, drop=.05, hand=(.12, -.02, -.12), way=(.5, -.1, .8), face=(1, 0, 0), left=-.2, lelbow=(0, 1, -.4), gaze=2), 'both'),
    (34, dict(SMASH_READY, yaw=0, twist=0, gaze=0, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
], STANCE, 'KeeperHammer')

# Dive: in the air the spear's point swings forward and down before him (it never goes over his head), both hands at
# the chest, the body drawn up over it (the rise, held while he hangs and falls)...
DIVE_UP = dict(hand=(.16, -.12, .02), elbow=(-.2, -1, -.2), way=(.6, -.05, -.8), face=(0, 0, -1), lean=-6, left=.2, lelbow=(0, 1, -.2), look=10)
blow('DiveRise', (7, 0, 0), [
    (0, dict(LUNGE_READY, frame=0)),
    (3, dict(hand=(.12, -.10, -.02), elbow=(-.2, -1, -.3), way=(.9, -.08, .4), face=(0, 0, 1), lean=-4, left=.2, frame=0), 'out'),   # the point comes forward
    (7, dict(DIVE_UP, frame=0), 'both'),
], ('ual1', 'Jump_Loop'), 'KeeperSpear', (7, 7, 7))
# ...and on landing drives it down into the ground ahead, the body folded over it; then he draws it out. 3 contact, 18.
blow('DiveLand', (0, 3, 18), [
    (0, dict(READY, hand=(.24, -.13, -.02), way=(.55, -.05, -.83), face=(0, 0, -1), elbow=(-.2, -1, -.2), lean=30, drop=.08, shift=(.05, 0), look=14,
             left=.2, lelbow=(.3, 1, -.6), frame=2), 'in'),                         # the shaft down beside his head, not through it
    (3, dict(hand=(.26, -.13, -.06), lean=33, drop=.10, shift=(.06, 0), frame=3), 'out'),
    (8, dict(hand=(.24, -.13, .0), lean=26, drop=.07, frame=5), 'both'),
    (14, dict(hand=(.12, -.04, -.14), way=(.6, -.1, .5), face=(1, 0, 0), lean=14, drop=.04, shift=(.02, 0), look=4, frame=8), 'both'),   # drawn out
    (21, dict(LUNGE_READY, hand=(.08, -.12, -.22), way=(.45, -.3, 1), frame=10), 'both'),
], ('ual1', 'Jump_Land'), 'KeeperSpear')

# The hammer's chain reads right, round, left: the third smash comes down from over his LEFT shoulder on its own
# diagonal, landing ahead and to his right. 13, 4, 24 (the smash's times).
blow('SmashLeft', (13, 4, 24), [
    (0, dict(SMASH_READY, gaze=0)),
    (4, dict(hand=(.04, .16, .14), elbow=(0, -1, .2), way=(-.4, .5, .75), face=(0, 0, 1), lean=-8, twist=22, yaw=14, shift=(-.03, .01), look=-6, left=.16, lelbow=(.45, 1, -.3)), 'out'),
    (8, dict(hand=(-.02, .26, .24), elbow=(0, -1, .4), way=(-.35, .8, .48), lean=-18, twist=30, yaw=18, shift=(-.05, .02), look=-10, left=.16, lelbow=(.45, 1, .1)), 'out'),   # the top: the head out over the left shoulder
    (10, dict(hand=(-.03, .26, .25), way=(-.33, .8, .5), lean=-17, twist=28, yaw=17), 'both'),
    (12, dict(hand=(.24, .18, .20), elbow=(-.2, -1, .2), way=(.55, .15, .82), face=(0, 0, -1), lean=12, twist=8, yaw=6, drop=.06, shift=(.02, 0), look=4, left=-.2, lelbow=(-.2, 1, 0)), 'in'),
    (13, dict(head=(.52, -.12, .09), way=(.8, -.25, -.5), face=(0, 0, -1), elbow=(-.2, -1, -.2), lean=36, twist=-12, yaw=-8, drop=.14, shift=(.08, -.02),
              lstep=(.05, 0, 0), look=14, lelbow=(.25, 1, -.3)), 'in'),            # down across him, ahead and to his right
    (16, dict(head=(.53, -.13, .07), lean=40, drop=.17, shift=(.10, -.02), look=12), 'out'),
    (20, dict(head=(.52, -.12, .14), lean=33, drop=.12, shift=(.08, -.02), look=8), 'both'),
    (25, dict(head=(.45, -.10, .12), lean=24, drop=.09, shift=(.04, 0), lstep=(.03, 0, 0), twist=-14, look=2, lelbow=(.5, 1, -.3)), 'both'),
    (31, dict(head=(.38, -.05, .30), way=(.55, -.2, -.1), lean=16, drop=.06, shift=(.02, 0), lstep=(.01, 0, 0), twist=-12, lelbow=(.5, 1, -.3)), 'both'),
    (36, dict(hand=(.14, .0, -.08), way=(.5, -.1, .7), face=(1, 0, 0), lean=10, drop=.03, twist=-6, yaw=0, lstep=(0, 0, 0), shift=(0, 0)), 'both'),
    (41, dict(SMASH_READY, twist=0, yaw=0), 'both'),
], STANCE, 'KeeperHammer')

# Earth Breaker (tap tap hold): the hammer goes up over his head in both hands, far back, the back bent and the heels
# up, held there; then the whole body goes down with it, deep over the front knee, the head into the stone; and one
# stagger step of the right foot out of it before he stands. 13, 4, 24 (the smash's times).
blow('Breaker', (13, 4, 24), [
    (0, dict(SMASH_READY, gaze=0)),
    (3, dict(hand=(.06, -.08, .22), elbow=(0, -1, .4), way=(-.1, .6, .8), face=(0, 0, 1), lean=-6, drop=-.02, look=-4, lelbow=(0, 1, .4)), 'out'),
    (7, dict(hand=(.0, -.06, .36), elbow=(0, -1, .6), way=(-.25, .92, .3), face=(0, 0, 1), lean=-28, drop=-.06, lstep=(.06, .02, .04), rstep=(0, 0, .03), look=-14, left=-.24, lelbow=(0, 1, .6)), 'out'),
    (10, dict(hand=(-.02, -.06, .37), way=(-.3, .9, .3), lean=-32, drop=-.07, look=-16), 'both'),          # the top: high over his head and across it, the back bent
    (11, dict(hand=(.12, -.04, .34), elbow=(-.1, -1, .4), way=(-.1, .5, .86), face=(0, 0, -1), lean=-14, drop=-.02, look=-6), 'in'),
    (12, dict(hand=(.24, .0, .26), elbow=(-.2, -1, .2), way=(.6, 0, .8), face=(0, 0, -1), lean=10, drop=.05, lstep=(.10, .02, .02), rstep=(0, 0, 0), look=4, left=-.2, lelbow=(-.2, 1, 0)), 'in'),
    (13, dict(head=(.60, .0, .06), way=(.9, 0, -.45), face=(0, 0, -1), elbow=(-.2, -1, -.2), lean=48, drop=.22, shift=(.12, 0),
              lstep=(.20, .03, 0), rstep=(-.12, -.01, 0), look=18, lelbow=(.25, 1, -.3)), 'in'),   # the body goes down with it
    (16, dict(head=(.61, .0, .04), lean=52, drop=.25, shift=(.13, 0), look=16), 'out'),
    (21, dict(head=(.60, .0, .12), lean=44, drop=.20, shift=(.12, 0), look=12), 'both'),
    (26, dict(head=(.50, .0, .14), lean=30, drop=.14, shift=(.06, .03), rstep=(.02, .06, .06, 18), look=6), 'both'),   # the stagger step
    (31, dict(head=(.42, .0, .30), way=(.55, -.1, -.1), lean=18, drop=.08, shift=(.04, .02), rstep=(.06, .08, 0, 22), lelbow=(.5, 1, -.3)), 'both'),
    (36, dict(hand=(.14, .0, -.08), way=(.5, -.1, .7), face=(1, 0, 0), lean=10, drop=.03, shift=(.01, 0), lstep=(.08, .02, 0), rstep=(.03, .04, 0, 8)), 'both'),
    (41, dict(SMASH_READY, lstep=(0, 0, 0), rstep=(0, 0, 0), shift=(0, 0)), 'both'),
], STANCE, 'KeeperHammer')

# Upswing: out of the roll he is low, the hammer's head down behind him at his right; the legs drive up and the hammer
# comes from under, up in front of him to over his head, onto the toes: the small ones go up with it. 7, 5, 18.
blow('Upswing', (7, 5, 18), [
    (0, dict(SMASH_READY, gaze=0)),
    (5, dict(yaw=-20, twist=-24, lean=30, drop=.15, shift=(-.02, 0), lstep=(.08, .02, 0), rstep=(-.08, -.02, 0), hand=(.02, -.16, -.30), elbow=(0, -.4, -1),
             way=turned((-.5, -.3, -.8), -20), face=turned((1, 0, 0), -20), left=-.2, lelbow=(0, 1, -.6), gaze=16), 'out'),
    (7, dict(drop=.16, lean=32), 'both'),
    (8, dict(yaw=0, twist=0, lean=10, drop=.06, shift=(.02, 0), hand=(.30, -.04, -.10), way=(.85, 0, .3), face=(0, 0, 1), gaze=0), 'in'),
    (10, dict(yaw=6, lean=-6, drop=-.02, hand=(.24, -.02, .16), way=(.55, -.15, .8), face=(-1, 0, .2), rstep=(0, 0, .04)), 'out'),
    (12, dict(lean=-10, drop=-.04, hand=(.26, -.16, .20), way=(.45, -.35, .82), look=-10, rstep=(0, 0, .06), lstep=(.10, .02, .03)), 'out'),   # the top in front, on the toes
    (18, dict(yaw=0, lean=-4, drop=0, hand=(.14, -.04, .12), way=(.4, -.25, .85), face=(1, 0, 0), look=-4, rstep=(0, 0, 0), lstep=(.04, .01, 0)), 'both'),
    (30, dict(SMASH_READY, yaw=0, twist=0, gaze=0, look=0, shift=(0, 0), lstep=(0, 0, 0), rstep=(0, 0, 0)), 'both'),
], STANCE, 'KeeperHammer')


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
if not os.environ.get('KEEPER_RAW'):
    finish_glb(OUT)
print('BLOWS', json.dumps(TABLE))
print('WROTE', OUT)
