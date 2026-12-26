"""Builds public/crab.glb: the Wrecker Crab of the shore, a crab brawler behind half a ship's side: our own Tripo model
of him (no rig: cut here into rigid parts on bones of our own, as the Tusker was), and his shield made here.

Runs inside Blender 5.1, without a window:

  blender -b -P tools/crab.py -- crab-model.glb public/crab.glb

- crab-model.glb: the crab from Tripo Studio (model 01a2b3f4-c753-70e3-a2f7-ed1020c08dfc, made from our own four views
  of the accepted picture of the new foes, without the shield, his great claw raised and open), exported as GLB and
  decoded from Meshopt first: npx @gltf-transform/cli copy crab.meshopt.glb crab-model.glb

He looks down +X, his left is +Y, about 1.8 m to the top of his raised claw. Rigid parts: Body, Claw (his one fat
crescent claw on his right, bigger than his body), SmallClaw (his left, which holds the shield), six legs; the shield
(planks, iron bands, a broken upper edge, a hole at his eye's height one sees his eye through) rides on SmallClaw.
`_eyes` marks his eyes. Motions: Idle, Walk (a sideways scuttle; the game moves him), Guard (the shield up before him),
Smash (the claw lifted over his brow for the whole tell, then down), Snip (a jab of the claw), Bash (a shove with the
shield), Hurt, Thrown and Death. Blow table and height in the scene's extras `crab`.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from castkit import Rigged  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TALL = 1.8
TRIANGLES = 2300

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
for o in list(bpy.data.objects):
    if o.type != 'MESH' or o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o)
body = next(o for o in bpy.data.objects if o.type == 'MESH')
body.data.transform(body.matrix_world)
body.matrix_world.identity()
me = body.data
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bm.to_mesh(me)
bm.free()
mod = body.modifiers.new('Thin', 'DECIMATE')
mod.ratio = TRIANGLES / len(me.polygons)
bpy.context.view_layer.objects.active = body
bpy.ops.object.modifier_apply(modifier='Thin')
P = np.array([v.co for v in me.vertices])
low, high = P[:, 2].min(), P[:, 2].max()
S = TALL / (high - low)
me.transform(Matrix.Scale(S, 4) @ Matrix.Translation((0, 0, -low)))
P = np.array([v.co for v in me.vertices]) / S + (0, 0, low)   # back in the scan's own units for the cuts below
print('TRIANGLES', len(me.polygons))

# Rigid parts by place (in the scan's units, as probed): the great claw up on his right, the small claw on his left,
# six legs below by side and by front, middle, hind.
part = []
for x, y, z in P:
    if (z > .06 and y < .05) or (y < -.3 and z > -.12):
        part.append('Claw')
    elif y > .32 and z > -.2:
        part.append('SmallClaw')
    elif z < -.2 and abs(y) > .15:
        part.append(f'Leg{"F" if x > .1 else "H" if x < -.1 else "M"}{"L" if y > 0 else "R"}')
    else:
        part.append('Body')
for name in sorted(set(part)):
    g = body.vertex_groups.new(name=name)
    g.add([i for i, p in enumerate(part) if p == name], 1.0, 'REPLACE')
print('PARTS', {n: part.count(n) for n in sorted(set(part))})
M = lambda x, y, z: Vector((x * S, y * S, (z - low) * S))   # scan units to his frame in metres

# His texture: from the scan's plum a step toward the sea's slate (the colours of the used texels only).
image = next(n for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE').image
W, H = image.size
px = np.array(image.pixels[:], dtype=np.float32).reshape(H, W, 4)
uvl = me.uv_layers.active.data
lum = px[..., :3] @ np.array([.3, .55, .15], np.float32)
slate = lum[..., None] * np.array([.84, .96, 1.06], np.float32)
px[..., :3] = px[..., :3] * .3 + slate * .7

# Colours for the shield, painted into free squares of his texture.
taken = np.zeros((H, W), bool)
for poly in me.polygons:
    pts = np.array([uvl[i].uv for i in poly.loop_indices]) * (W, H)
    x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - 4, 0)
    x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 4, (W - 1, H - 1))
    taken[y0:y1 + 1, x0:x1 + 1] = True
free = []
for y in range(0, H - 64, 32):
    for x in range(0, W - 64, 32):
        if not taken[y:y + 64, x:x + 64].any() and all(abs(y - a) >= 64 or abs(x - b) >= 64 for a, b in free):
            free.append((y, x))
PATCH = {'wood': (.46, .31, .21), 'wood2': (.38, .25, .17), 'iron': (.25, .25, .28), 'eye': (.62, .36, .98)}
assert len(free) >= len(PATCH), f'only {len(free)} free squares'
spots = {}
for (y, x), (name, rgb) in zip(free, PATCH.items()):
    px[y + 8:y + 56, x + 8:x + 56, :3] = rgb
    spots[name] = ((x + 32) / W, (y + 32) / H)
image.pixels[:] = px.ravel()
image.update()

# The shield: half a ship's side held before him by his small claw, from the ground to his brow; its planks broken
# along the upper edge, and a hole at his eye's height (the two middle planks cut round it) one sees his eye through.
bm = bmesh.new()
bm.from_mesh(me)
uv = bm.loops.layers.uv.active
deform = bm.verts.layers.deform.active
gi = body.vertex_groups.new(name='Shield').index
SH = M(.46, .08, -.49)
facing = Vector((1, -.1, 0)).normalized()
across = Vector((0, 0, 1)).cross(facing).normalized()
rng = np.random.default_rng(5)
eye_z = M(0, 0, -.04).z


def slab(corners, spot):
    """A closed thin slab from four front corners, thickened along -facing."""
    front = [bm.verts.new(c) for c in corners]
    back = [bm.verts.new(c - facing * .06) for c in corners]
    faces = [bm.faces.new(front), bm.faces.new(list(reversed(back)))]
    for i in range(4):
        j = (i + 1) % 4
        faces.append(bm.faces.new((front[i], back[i], back[j], front[j])))
    for f in faces:
        for loop in f.loops:
            loop[uv].uv = spots[spot]
    for v in front + back:
        v[deform][gi] = 1.0


PLANKS = 6
bend = lambda yy: .16 * (1 - (yy / .8) ** 2)
for n in range(PLANKS):
    y0, y1 = -.75 + 1.5 * n / PLANKS + .01, -.75 + 1.5 * (n + 1) / PLANKS - .01
    top = eye_z + .35 + rng.uniform(-.18, .08)            # broken, ragged at the top, up past his brow
    pieces = [(0.0, top)]
    if n in (2, 3):                                      # the hole at his eye
        pieces = [(0.0, eye_z - .1), (eye_z + .14, top)]
    for z0, z1 in pieces:
        corners = [SH + across * y0 + facing * bend(y0) + Vector((0, 0, z0)), SH + across * y1 + facing * bend(y1) + Vector((0, 0, z0)),
                   SH + across * y1 + facing * bend(y1) + Vector((0, 0, z1 - .06 * (n % 2))), SH + across * y0 + facing * bend(y0) + Vector((0, 0, z1))]
        slab(corners, 'wood' if n % 2 else 'wood2')
for z in (.25, eye_z - .25):
    corners = [SH + across * -.78 + facing * .08 + Vector((0, 0, z)), SH + across * .78 + facing * .08 + Vector((0, 0, z)),
               SH + across * .78 + facing * .08 + Vector((0, 0, z + .08)), SH + across * -.78 + facing * .08 + Vector((0, 0, z + .08))]
    slab(corners, 'iron')
# His eyes: two small clean violet domes on stalks' ends low under the brow, the front of his face, seen through the
# shield's hole; marked `_eyes` for the game.
gb = body.vertex_groups['Body'].index
front = [p for p, name in zip(P, part) if name == 'Body' and abs(p[1]) < .1 and -.12 < p[2] < .04]
fx = max(p[0] for p in front)
eye_mark = bm.verts.layers.float.new('_eyes')
for side in (1, -1):
    centre = M(fx - .01, side * .055, -.035)
    made = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.055, matrix=Matrix.Translation(centre))
    for v in made['verts']:
        v.co.z = centre.z + (v.co.z - centre.z) * .85
        v[deform][gb] = 1.0
        v[eye_mark] = 1.0
    for f in {f for v in made['verts'] for f in v.link_faces}:
        for loop in f.loops:
            loop[uv].uv = spots['eye']
print('EYES at', tuple(round(c, 3) for c in M(fx, 0, -.035)))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(me)
bm.free()
print('EYE POINTS', sum(d.value > .5 for d in me.attributes['_eyes'].data))
print('ALL TRIANGLES', len(me.polygons))

# Bones, in the units Rigged gives the body (1 tall).
u = lambda p: tuple(np.array(p, float) / TALL)
C = M(0, 0, -.1)
CLAW_BASE, CLAW_TIP = M(0, -.32, -.02), M(0, -.3, .45)
SMALL, SMALL_TIP = M(.05, .32, -.1), M(.1, .48, -.05)
BONES = [('Root', u((0, 0, 0)), u((0, 0, .2)), None), ('Body', u(C), u(C + Vector((.3, 0, 0))), 'Root'),
         ('Claw', u(CLAW_BASE), u(CLAW_TIP), 'Body'), ('SmallClaw', u(SMALL), u(SMALL_TIP), 'Body'),
         ('Shield', u(SMALL_TIP), u(SH + Vector((0, 0, .5))), 'SmallClaw')]
for leg, x in (('F', .2), ('M', 0), ('H', -.2)):
    for side, s in (('L', 1), ('R', -1)):
        BONES.append((f'Leg{leg}{side}', u(M(x, s * .2, -.18)), u(M(x * 1.2, s * .4, -.48)), 'Body'))
fig = Rigged(body, 'Crab', triangles=99999, bones=BONES, rigid='keep')
TRIPOD = {'LegFL': 0, 'LegMR': 0, 'LegHL': 0, 'LegFR': .5, 'LegML': .5, 'LegHR': .5}


def pose(pitch=0, roll=0, yaw=0, claw=(0, 0, 0), small=(0, 0), legs=None, at=(0, 0, 0), size=1.0):
    """claw: (out to his right, swing in, tip ahead and down) of the great claw; small: (raise, swing in) of the small claw and its shield;
    legs: {leg: (swing, lift)}; at in metres; size: all of him (death)."""
    turns = {'Body': (roll, pitch, yaw), 'Claw': (claw[0], claw[2] if len(claw) > 2 else 0, claw[1]), 'SmallClaw': (0, -small[0], -small[1])}
    for name in TRIPOD:
        sw, lift = (legs or {}).get(name, (0, 0))
        side = 1 if name.endswith('L') else -1
        turns[name] = (side * lift, 0, sw)
    return dict(turns=turns, at=tuple(c / TALL for c in at), scales={'Root': (size,) * 3})


def scuttle(s, stride=12, lift=12):
    return {name: (stride * math.cos(2 * math.pi * ((s + off) % 1)), lift * max(0, math.sin(2 * math.pi * ((s + off) % 1)))) for name, off in TRIPOD.items()}


fig.clip('Idle', 2.0, [(0, pose()), (.5, pose(claw=(4, 0), small=(2, 0), pitch=-2, at=(0, 0, .02)))], loop=True)
fig.clip('Walk', .8, [(s, pose(roll=3 * math.sin(2 * math.pi * s), legs=scuttle(s), at=(0, 0, .02 * abs(math.sin(4 * math.pi * s)))))
                      for s in np.linspace(0, 1, 8, endpoint=False)], loop=True)
fig.clip('Guard', 1.0, [(0, pose()), (.4, pose(small=(16, 20), pitch=6)), (1, pose(small=(17, 22), pitch=6))])
fig.clip('Smash', 1.6, [(0, pose()), (.15, pose(claw=(-24, 0, -8), pitch=-6)), (.5, pose(claw=(-34, 0, -16), pitch=-12, at=(0, 0, .06))),
                        (.62, pose(claw=(-14, 0, 104), pitch=14, at=(.12, 0, -.04))), (.75, pose(claw=(-12, 0, 100), pitch=12)), (1, pose())],
         hit=.62, done=.75, end=.95)
fig.clip('Snip', .9, [(0, pose()), (.3, pose(claw=(10, 25), yaw=12)), (.45, pose(claw=(-6, -30), yaw=-14, at=(.15, 0, 0))), (1, pose())],
         hit=.45, done=.55, end=.9)
fig.clip('Bash', 1.0, [(0, pose()), (.35, pose(small=(6, -8), yaw=10, at=(-.1, 0, 0))), (.5, pose(small=(10, 20), yaw=-12, at=(.25, 0, 0))), (1, pose())])
fig.clip('Hurt', .6, [(0, pose()), (.3, pose(pitch=-12, roll=8, claw=(14, 10), small=(10, 0), at=(-.1, 0, .04))), (1, pose())])
fig.clip('Thrown', 1.2, [(0, pose()), (.4, pose(roll=90, at=(0, -.3, .5))), (.7, pose(roll=160, at=(0, -.6, .4))), (1, pose(roll=180, at=(0, -.7, 1.1)))])
fig.clip('Death', 1.6, [(0, pose()), (.4, pose(pitch=12, claw=(-20, 0), small=(-14, 0), legs={k: (0, -12) for k in TRIPOD}, at=(0, 0, -.2))),
                        (1, pose(pitch=14, size=.1, at=(0, 0, -.25)))])
fig.write(OUT, 'crab', {'tall': TALL}, texture=1024, quality=82, quantize=True)
